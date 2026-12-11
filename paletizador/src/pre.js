(function(){
'use strict';
/* ================== BASE ================== */
const ORIENT_LABEL = { H:'Como se midió', W:'Echada de costado', L:'Parada de punta', S:'Bloque parejo (mixto)', M:'Mixto: paradas y echadas', V:'Con capa de relleno' };
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt = (n, d=1) => { if(!isFinite(n)) return '—'; const r = Math.round(n*10**d)/10**d; return r.toLocaleString('es-PE',{maximumFractionDigits:d}); };
const pct = n => isFinite(n) ? Math.round(n*100)+'%' : '—';
const num = (v, def=0) => { const n = parseFloat(String(v ?? '').replace(',', '.')); return isFinite(n) ? n : def; };
const css = v => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
const $ = id => document.getElementById(id);
const clampN = (v, d, min=0, max=1e6) => Math.min(max, Math.max(min, num(v, d)));
let toastT = 0;
function toast(msg){ const t = $('toast'); t.textContent = msg; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(()=>{ t.hidden = true; }, 2600); }

/* Estándar del almacén (parihuelas en uso y hueco del rack). Solo vive en esta sesión. */
const DEF_PALLETS = () => [
  { id:'am', name:'Americana', L:220, W:120, H:15, maxH:130, maxKg:1000, tare:10, extra:10, on:true },
  { id:'in', name:'Industrial', L:120, W:100, H:15, maxH:130, maxKg:300, tare:1, extra:10, on:true },
  { id:'eu', name:'Europea', L:120, W:80, H:14.4, maxH:130, maxKg:1000, tare:25, extra:10, on:false }
];
const DEF_SETTINGS = { allowExcess:1, safeH:130, safeKg:80, rackH:130, rackL:238, rackD:120, rackDMax:125, rackGap:5, rackKg:800, rackBars:0 };
const S = { pallets:DEF_PALLETS(), settings:{ ...DEF_SETTINGS } };
/* Peso bruto máximo efectivo: el menor entre la parihuela y el límite en rack sin travesaños (la parihuela trabaja a flexión entre vigas). */
const rackKgOn = () => !S.settings.rackBars && S.settings.rackKg > 0;
const palKg = pal => rackKgOn() ? Math.min(pal.maxKg, S.settings.rackKg) : pal.maxKg;

/* Valores de referencia para la validación logística (cada uno con su fuente en SOURCES). */
const REFS = {
  manual: { general:25, protegido:15, entrenado:40, lado:60 },                       // R.M. 375-2008-TR, anexo 1 (Perú)
  pallets: [                                                                          // capacidad por medida (madera, carga repartida)
    { name:'EUR / EPAL 1', L:120, W:80, swl:1500, uneven:1000, stack:5500, src:'epal1' },
    { name:'EPAL 2 · ISO 1200×1000', L:120, W:100, swl:1250, stack:4250, src:'epal2' },
    { name:'GMA 48×40 (1219×1016)', L:121.9, W:101.6, swl:900, swlMax:1270, stack:1100, src:'gma' }
  ],
  containers: [                                                                       // medidas interiores mínimas (cm)
    { name:"Contenedor 20'", L:586.7, W:233, H:235, payload:28230 },
    { name:"Contenedor 40' HC", L:1199.8, W:233, H:265.5, payload:0 }
  ],
  volumetric: { aereo:6000, terrestre:3000, maritimo:1000 },                          // cm³ por kg cobrable
  stability: { frenado:0.8, lateral:0.5 },                                            // g que debe resistir la sujeción
  label: { min:40, max:80 }                                                            // cm sobre la base de la parihuela
};
const SOURCES = {
  rm375:  { t:'R.M. 375-2008-TR · Norma Básica de Ergonomía y de Procedimiento de Evaluación de Riesgo Disergonómico (Perú)', d:'Peso máximo de carga manual: 25 kg en general, 15 kg con mayor protección (mujeres, adolescentes), 40 kg entrenados y esporádico; reducir cargas de más de 60×60 cm.', u:'https://busquedas.elperuano.pe/dispositivo/NL/284764-3' },
  epal1:  { t:'EPAL · Euro pallet EPAL 1 (1200×800): ficha técnica', d:'Carga de trabajo segura 1 500 kg; apilada en piso firme, la de abajo soporta máx. 5 500 kg.', u:'https://epal-pallets.org/eu-en/epal-euro-pallet-qr' },
  epal2:  { t:'EPAL · EPAL 2 (1200×1000): ficha técnica', d:'Carga de trabajo segura 1 250 kg; apilada, la de abajo soporta máx. 4 250 kg.', u:'https://epal-pallets.org/eu-en/load-carriers/epal-2-pallet' },
  gma:    { t:'Interlake Mecalux · Capacidad de la parihuela GMA 48×40', d:'Madera estándar: 900–1 270 kg en carga dinámica y 1 100–2 100 kg estática.', u:'https://www.interlakemecalux.com/blog/gma-pallet' },
  iso6780:{ t:'ISO 6780:2003 · Parihuelas planas para manipulación intercontinental: medidas y tolerancias', d:'Define las seis medidas de parihuela reconocidas internacionalmente (vigente, revisada en 2020).', u:'https://www.iso.org/standard/30524.html' },
  iso8611:{ t:'ISO 8611-1/-2/-3 · Parihuelas planas: ensayos, carga nominal y carga máxima de trabajo', d:'Carga nominal de parihuelas nuevas por ensayo (incluido en rack). Para la 220×120 sin travesaños se pide al proveedor ≥ 1 000 kg ensayada con la luz real del rack; operación hasta 800 kg brutos.', u:'https://committee.iso.org/standard/87544.html' },
  interno:{ t:'Estándar interno del almacén', d:'Rack 238 × 120–125 × 130 cm, parihuelas en uso y umbrales de aprovechamiento (configurables en “Parihuelas y rack”).', u:'' }
};
const SRC_TAG = { rm375:'R.M. 375', epal1:'EPAL', epal2:'EPAL', gma:'GMA', iso6780:'ISO 6780', iso8611:'ISO 8611', dhlcont:'Contenedor', dhlvol:'Peso vol.', eumos:'EUMOS', gs1:'GS1', nimf15:'NIMF 15', rnv:'MTC', interno:'Interno' };
const UI = { mode:'std', viewSel:{}, pal:'auto', sec:'calc', kitView:'all' };
