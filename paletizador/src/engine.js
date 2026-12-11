/* ================== MOTOR DE PALETIZADO ==================
   Milímetros enteros. Programación dinámica guillotina sobre "patrones normales"
   (posiciones alcanzables combinando largo y ancho de la caja) para la mejor capa. */
const mm = v => Math.round(v*10);
function normals(L, a, b){ const s = new Set([0]); for(let i=0; i*a<=L; i++) for(let j=0; i*a+j*b<=L; j++) s.add(i*a+j*b); return [...s].sort((x,y)=>x-y); }
function floorIn(arr, v){ let lo=0, hi=arr.length-1, r=0; while(lo<=hi){ const m=(lo+hi)>>1; if(arr[m]<=v){ r=arr[m]; lo=m+1; } else hi=m-1; } return r; }
function gridRects(x,y,ox,oy,a,b,out){ const nx=Math.floor(x/a), ny=Math.floor(y/b); for(let i=0;i<nx;i++) for(let j=0;j<ny;j++) out.push({x:ox+i*a,y:oy+j*b,w:a,d:b}); }
/* Caché de patrones: los 4 modos y las 2 orientaciones del exceso repiten las mismas medidas. */
const LP_CACHE = new Map();
function layerPattern(X, Y, a, b){
  const key = X+'|'+Y+'|'+a+'|'+b; const hit = LP_CACHE.get(key); if(hit) return hit;
  const res = layerPatternRaw(X, Y, a, b);
  if(LP_CACHE.size > 3000) LP_CACHE.delete(LP_CACHE.keys().next().value);
  LP_CACHE.set(key, res); return res;
}
const MAX_PER_LAYER = 2500;   // más que esto no es una caja real para parihuela: se descarta para no congelar la página
function layerPatternRaw(X, Y, a, b){
  if(a>0 && b>0 && Math.floor((X*Y)/(a*b)) > MAX_PER_LAYER) return { n:0, rects:[], tooSmall:true };
  if(a<=0 || b<=0 || X<Math.min(a,b) || Y<Math.min(a,b)) return { n:0, rects:[] };
  if(Math.floor((X*Y)/(a*b)) > 300) return twoBlock(X,Y,a,b);   // más de 300 cajas por capa: patrón en bloques, rápido
  const NX = normals(X,a,b), NY = normals(Y,a,b);
  if(NX.length*NY.length > 9000) return twoBlock(X,Y,a,b);
  const memo = new Map(), nfx = v => floorIn(NX,v), nfy = v => floorIn(NY,v);
  function f(x,y){
    const key = x*100003+y, hit = memo.get(key); if(hit) return hit;
    const g1 = Math.floor(x/a)*Math.floor(y/b), g2 = Math.floor(x/b)*Math.floor(y/a);
    let best = g1>=g2 ? {n:g1,t:'g',r:0} : {n:g2,t:'g',r:1};
    const ub = Math.floor((x*y)/(a*b));
    if(best.n < ub){
      for(const c of NX){ if(c===0) continue; if(c*2>x) break; const n = f(c,y).n + f(nfx(x-c),y).n; if(n>best.n){ best={n,t:'v',c}; if(n===ub) break; } }
      if(best.n < ub) for(const c of NY){ if(c===0) continue; if(c*2>y) break; const n = f(x,c).n + f(x,nfy(y-c)).n; if(n>best.n){ best={n,t:'h',c}; if(n===ub) break; } }
    }
    memo.set(key,best); return best;
  }
  function place(x,y,ox,oy,out){
    const nd = f(x,y); if(nd.n===0) return;
    if(nd.t==='g') return nd.r ? gridRects(x,y,ox,oy,b,a,out) : gridRects(x,y,ox,oy,a,b,out);
    if(nd.t==='v'){ place(nd.c,y,ox,oy,out); place(nfx(x-nd.c),y,ox+nd.c,oy,out); }
    else { place(x,nd.c,ox,oy,out); place(x,nfy(y-nd.c),ox,oy+nd.c,out); }
  }
  const rects = []; place(nfx(X), nfy(Y), 0, 0, rects);
  return { n: rects.length, rects };
}
function twoBlock(X,Y,a,b){
  // Cuenta cada variante con aritmética y arma los rectángulos solo de la mejor (evita miles de objetos con cajas chicas)
  const g = (x,y,p,q) => Math.floor(x/p)*Math.floor(y/q);
  let best = { n:g(X,Y,a,b), build:o=>gridRects(X,Y,0,0,a,b,o) };
  const consider = (n, build) => { if(n > best.n) best = { n, build }; };
  consider(g(X,Y,b,a), o=>gridRects(X,Y,0,0,b,a,o));
  for(let k=1;k*a<=X;k++) consider(g(k*a,Y,a,b)+g(X-k*a,Y,b,a), o=>{ gridRects(k*a,Y,0,0,a,b,o); gridRects(X-k*a,Y,k*a,0,b,a,o); });
  for(let k=1;k*b<=Y;k++) consider(g(X,k*b,a,b)+g(X,Y-k*b,b,a), o=>{ gridRects(X,k*b,0,0,a,b,o); gridRects(X,Y-k*b,0,k*b,b,a,o); });
  const rects = []; best.build(rects);
  return { n:rects.length, rects };
}
/* Modos de armado: misma caja y parihuela, distinta regla logística.
   max  = llenar hasta alto/peso nominal, acepta capa incompleta y exceso (si Administración lo permite)
   std  = cantidad estándar Ti×Hi: capas completas, nada sobresale, alto y peso nominales
   safe = sin complicaciones: caja en su posición natural, alto y peso con margen, capas completas, sin exceso */
const STRATS = {
  max:  { short:'Máxima', name:'Máxima cantidad', tag:'Más cajas', desc:'Llena la parihuela hasta su alto y peso máximos. Acepta la última capa incompleta y, si Administración lo permite, carga que sobresale del borde (siempre con alerta).' },
  std:  { short:'Estándar', name:'Estándar logístico', tag:'Recomendado', desc:'Cantidad estándar por parihuela (Ti×Hi): solo capas completas, nada sobresale del borde y respeta alto y peso nominales. Es la que conviene fijar para recibir, contar y despachar.' },
  struct: { short:'Parejo', name:'Estructurado · parejo', tag:'Más ordenado', desc:'Prioriza un bloque sólido y bien acomodado: filas y columnas parejas, tope plano y lados al ras. Combina cajas echadas y paradas cuando suman la misma altura. Pueden entrar menos cajas que en otros modos, pero la parihuela queda firme, cuadrada y fácil de contar.' },
  safe: { short:'Seguro', name:'Seguro · sin complicaciones', tag:'Más estable', desc:'Entra solo lo necesario para mover sin riesgo: caja en su posición natural, alto y peso con margen de seguridad, capas completas y sin exceso. Menos cajas, pero estable y fácil de manipular.' }
};
const STRAT_KEYS = ['max','std','struct','safe'];
function stratLimits(pal, mode){
  mode = STRATS[mode] ? mode : UI.mode;
  const rH = S.settings.rackH;
  if(mode==='safe') return { mode, hMax:Math.min(pal.maxH, rH, S.settings.safeH), kgMax:palKg(pal)*S.settings.safeKg/100, excess:false, natural:true, whole:true };
  if(mode==='struct') return { mode, hMax:Math.min(pal.maxH, rH), kgMax:palKg(pal), excess:false, natural:false, whole:true, struct:true };
  if(mode==='std')  return { mode, hMax:Math.min(pal.maxH, rH), kgMax:palKg(pal), excess:false, natural:false, whole:true };
  return { mode, hMax:Math.min(pal.maxH, rH), kgMax:palKg(pal), excess:!!S.settings.allowExcess && pal.extra>0, natural:false, whole:false };
}
/* Capa par: girada 180° si el patrón mezcla orientaciones (trabado); igual si es en columna. */
function centerRects(rects, pal){
  if(!rects.length) return [];
  let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;
  rects.forEach(r=>{ x0=Math.min(x0,r.x); y0=Math.min(y0,r.y); x1=Math.max(x1,r.x+r.w); y1=Math.max(y1,r.y+r.d); });
  const ox=(mm(pal.L)-(x1-x0))/2-x0, oy=(mm(pal.W)-(y1-y0))/2-y0;
  return rects.map(r=>({ x:r.x+ox, y:r.y+oy, w:r.w, d:r.d }));
}
function interlock(pal, o){
  if(o._even) return o._even;
  return o.mixed ? { kind:'girada 180°', rects:o.rects.map(r=>mirror(r,pal)), bond:1 } : { kind:'igual', rects:o.rects, bond:0 };
}
/* Armado estructurado (bloque parejo): la base se divide en franjas; cada franja usa una sola orientación de caja
   en cuadrícula (filas × columnas completas) y todas las columnas llegan al mismo alto (±STRUCT_TOL cm).
   Así se pueden combinar cajas echadas y paradas, como 5 echadas junto a 1 parada de igual altura. */
const STRUCT_TOL = 3, SQ = 5;   // tolerancia del tope (cm) y paso del cálculo (mm)
function structOption(p, pal, lim, free){
  const loadMax = lim.hMax - pal.H; if(loadMax <= 0) return null;
  const layersS = p.fragile ? Math.max(0,Math.floor(p.maxStack))+1 : Infinity;
  const capU = p.kg>0 ? Math.floor(Math.max(0, lim.kgMax - pal.tare)/p.kg) : Infinity;
  const oris = orientations(p, false), Ts = new Set();
  if(free) Ts.add(loadMax);
  else oris.forEach(o => { for(let k=1; k*o.h <= loadMax+1e-6 && k <= layersS; k++) Ts.add(Math.round(k*o.h*10)/10); });
  const X = mm(pal.L), Y = mm(pal.W);
  let best = null;
  for(const T of Ts){
    const types = [];
    oris.forEach(o => {
      const k = Math.min(layersS, Math.floor((T+1e-6)/o.h));
      if(k < 1 || (!free && T - k*o.h > STRUCT_TOL + 1e-6)) return;
      types.push({ o, k, a:mm(o.base[0]), b:mm(o.base[1]), rot:0 });
      if(Math.abs(o.base[0]-o.base[1]) > 1e-6) types.push({ o, k, a:mm(o.base[1]), b:mm(o.base[0]), rot:1 });
    });
    if(!types.length) continue;
    for(const axis of [0,1]){
      const Wlen = axis ? Y : X, Dlen = axis ? X : Y;
      const ts = types.map(t => { const sw = axis ? t.b : t.a, sd = axis ? t.a : t.b, n = Math.floor(Dlen/sd); return { ...t, sw, sd, n, val:n*t.k, cov:sw*n*sd, q:Math.ceil(sw/SQ) }; }).filter(t => t.n>0 && t.sw <= Wlen);
      if(!ts.length) continue;
      const Wq = Math.floor(Wlen/SQ), U = new Float64Array(Wq+1), C = new Float64Array(Wq+1), pick = new Int16Array(Wq+1).fill(-1);
      for(let w=1; w<=Wq; w++){
        U[w] = U[w-1]; C[w] = C[w-1]; pick[w] = -1;
        for(let i=0;i<ts.length;i++){ const t = ts[i]; if(t.q > w) continue;
          const u = U[w-t.q] + t.val, c = C[w-t.q] + t.cov;
          if(u > U[w] || (u === U[w] && c > C[w] + 1e-6)){ U[w] = u; C[w] = c; pick[w] = i; } }
      }
      let units = U[Wq]; if(!units || (!free && units > capU)) continue;
      const cols = []; for(let w=Wq; w>0; ){ const i = pick[w]; if(i<0){ w--; continue; } cols.push(i); w -= ts[i].q; }
      cols.sort((a,b)=>a-b);                                     // columnas del mismo tipo juntas = franjas limpias
      const kinds = new Set(cols).size;
      const cover = C[Wq];
      const better = !best || units > best.units || (units === best.units && (cover > best.cover + 1e-6 || (Math.abs(cover-best.cover)<1e-6 && kinds < best.kinds)));
      if(better) best = { units, cover, kinds, cols, ts, axis, T };
    }
  }
  if(!best) return null;
  // construir columnas
  const raw = []; let cur = 0;
  best.cols.forEach(i => { const t = best.ts[i];
    for(let j=0;j<t.n;j++){ const r = best.axis ? { x:j*t.sd, y:cur, w:t.sd, d:t.sw } : { x:cur, y:j*t.sd, w:t.sw, d:t.sd };
      raw.push({ ...r, k:t.k, hh:t.o.h, ori:t.o.key, rot:t.rot }); }
    cur += t.sw; });
  const rects = centerRects(raw, pal).map((r,i)=>({ ...r, k:raw[i].k, hh:raw[i].hh, ori:raw[i].ori, rot:raw[i].rot }));
  let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity; rects.forEach(r=>{ x0=Math.min(x0,r.x); y0=Math.min(y0,r.y); x1=Math.max(x1,r.x+r.w); y1=Math.max(y1,r.y+r.d); });
  const tops = rects.map(r=>r.k*r.hh), Ht = Math.max(...tops), flat = Ht - Math.min(...tops), maxK = Math.max(...rects.map(r=>r.k));
  const byOri = {}; rects.forEach(r=>{ byOri[r.ori] = (byOri[r.ori]||0) + r.k; });
  const ORI_TXT = { H:'en posición normal', W:'echadas de costado', L:'paradas de punta' };
  const mix = Object.entries(byOri).map(([k,v])=>`${v} ${ORI_TXT[k]}`).join(' + ');
  const units = Math.min(best.units, capU), footprint = [(x1-x0)/10, (y1-y0)/10], loadNom = pal.maxH - pal.H;
  if(free && Object.keys(byOri).length < 2) return null;          // sin mezcla no aporta nada frente al armado normal
  const o = { key:free?'M':'S', label: free ? 'Mixto: paradas y echadas' : Object.keys(byOri).length>1 ? ORIENT_LABEL.S : 'Bloque parejo', free:!!free, drawCap:units, base:[p.L,p.W], h:Ht/maxK, perLayer:Math.ceil(units/maxK), layers:maxK, maxLayers:maxK, units, limit: free ? (best.units > capU ? 'peso' : 'altura') : 'estructura', rects, mixed:false,
    footprint, excess:[0,0], excessMax:0, usesExcess:false, area:[pal.L,pal.W], loadH:Ht, totalH:pal.H+Ht, weight:units*p.kg+pal.tare,
    areaUtil: best.cover/(X*Y), volUtil: loadNom>0 ? units*p.L*p.W*p.H/(pal.L*pal.W*loadNom) : 0, ti:rects.length, hi:maxK,
    palletsNeeded: units>0 ? Math.ceil(p.qty/units) : Infinity, struct:{ flat, mix, strips:new Set(best.cols).size, cols:rects.length } };
  o._even = { kind:'igual (columnas parejas)', rects, bond:0 };
  return o;
}
/* Máxima cantidad: si sobra alto encima del armado, se rellena con capas de la caja en otra posición. */
const tagOri = (rects, key) => { const w0 = rects[0] ? rects[0].w : 0; return rects.map(r=>({ ...r, ori:key, rot:r.w!==w0 })); };
function topUpOption(p, pal, lim, base){
  if(!base || !base.perLayer || base.usesExcess || base.key==='M') return null;
  const loadMax = lim.hMax - pal.H, rest = loadMax - base.layers*base.h;
  const capU = p.kg>0 ? Math.floor(Math.max(0, lim.kgMax - pal.tare)/p.kg) : Infinity;
  if(base.units < base.perLayer*base.layers || base.units >= capU) return null;   // ya limitado por peso o capa incompleta
  const layersS = p.fragile ? Math.max(0,Math.floor(p.maxStack))+1 : Infinity;
  let best = null;
  orientations(p, false).forEach(o2 => {
    if(o2.key===base.key || o2.h > rest + 1e-6) return;
    const pat = layerPattern(mm(pal.L), mm(pal.W), mm(o2.base[0]), mm(o2.base[1])); if(!pat.n) return;
    const l2 = Math.min(Math.floor((rest+1e-6)/o2.h), Math.max(0, layersS - base.layers));
    const add = Math.min(pat.n*l2, capU - base.units); if(add <= 0) return;
    if(!best || add > best.add) best = { o2, pat, l2:Math.ceil(add/pat.n), add };
  });
  if(!best) return null;
  const rects2 = centerRects(best.pat.rects, pal), units = base.units + best.add, loadH = base.layers*base.h + best.l2*best.o2.h, loadNom = pal.maxH - pal.H;
  const totalLayers = base.layers + best.l2;
  return { ...base, key:'V', vkey:'V', label:`${base.label} + encima ${ORIENT_LABEL[best.o2.key].toLowerCase()}`, units, perLayer:Math.ceil(units/totalLayers), layers:totalLayers, h:loadH/totalLayers,
    loadH, totalH:pal.H+loadH, weight:units*p.kg+pal.tare, volUtil: loadNom>0 ? units*p.L*p.W*p.H/(pal.L*pal.W*loadNom) : 0, palletsNeeded: Math.ceil(p.qty/units), hi:totalLayers, _even:null,
    blocks:[ { i:0, cv:base.key==='H'?'--box-a':'--box-c', name:`Base · ${base.label.toLowerCase()}`, rects:tagOri(base.rects, base.key), h:base.h, layers:base.layers, units:base.units, perLayer:base.perLayer, last:base.perLayer },
             { i:2, cv:best.o2.key==='H'?'--box-a':'--box-c', name:`Encima · ${ORIENT_LABEL[best.o2.key].toLowerCase()}`, rects:tagOri(rects2, best.o2.key), h:best.o2.h, layers:best.l2, units:best.add, perLayer:best.pat.n, last:best.add-(best.l2-1)*best.pat.n } ],
    topUp:{ label:ORIENT_LABEL[best.o2.key], layers:best.l2, add:best.add } };
}
/* ================== JUEGOS (un SKU en varios bultos) ==================
   stock y venta se cuentan en juegos; cada bulto tiene su medida, peso y cantidad por juego.
   Dos formas de armar: por bulto (parihuelas de un solo bulto) o por juego (parihuela mixta con juegos completos). */
const isKit = p => !!(p && p.parts && p.parts.length);
function kitParts(p){
  return [{ name:p.part1||'Bulto 1', L:p.L, W:p.W, H:p.H, kg:p.kg, q:1 }].concat((p.parts||[]).map((x,i)=>({ name:x.name||`Bulto ${i+2}`, L:x.L, W:x.W, H:x.H, kg:x.kg, q:x.q })));
}
function kitPart(p, i){ const x = kitParts(p)[i]; return { ...p, id:`${p.id}#b${i}`, name:`${p.name} · ${x.name}`, L:x.L, W:x.W, H:x.H, kg:x.kg, qty:Math.max(1, p.qty*x.q), parts:[] }; }
function kitMixed(p, pal, mode){
  const lim = stratLimits(pal, mode), loadMax = lim.hMax - pal.H, capKg = Math.max(0, lim.kgMax - pal.tare);
  // Cada bulto puede ir en cualquiera de sus posiciones permitidas: se prueba la combinación que da más juegos.
  const parts = kitParts(p).map((x,i)=>{
    const ev = evaluate(kitPart(p,i), pal, mode==='max' ? 'std' : mode==='struct' ? 'std' : mode);
    const opts = ev.options.filter(z=>!z.usesExcess && z.perLayer>0 && !z.blocks && !z.struct);
    return { ...x, i, opts, o:opts[0] || null };
  });
  if(parts.some(x=>!x.opts.length)) return { pal, n:0, fail:parts.filter(x=>!x.opts.length).map(x=>x.name) };
  const countFor = sel => { const fit = n => { let H=0, W=0; parts.forEach((x,j)=>{ H += Math.ceil(n*x.q/sel[j].perLayer)*sel[j].h; W += n*x.q*x.kg; }); return { H, W }; };
    let n = 0; while(n < 500){ const t = fit(n+1); if(t.H > loadMax + 1e-6 || t.W > capKg + 1e-6) break; n++; } return n; };
  let bestSel = parts.map(x => x.opts.reduce((a,b)=> b.h/b.perLayer < a.h/a.perLayer ? b : a)), bestN = countFor(bestSel);
  const combos = parts.reduce((s,x)=>s*x.opts.length, 1);
  if(combos <= 729){
    const idx = parts.map(()=>0);
    for(let c=0; c<combos; c++){
      const sel = parts.map((x,j)=>x.opts[idx[j]]), n = countFor(sel);
      if(n > bestN || (n === bestN && sel.reduce((s,o)=>s+o.h,0) < bestSel.reduce((s,o)=>s+o.h,0))){ bestN = n; bestSel = sel; }
      for(let j=0;j<idx.length;j++){ if(++idx[j] < parts[j].opts.length) break; idx[j] = 0; }
    }
  }
  parts.forEach((x,j)=>{ x.o = bestSel[j]; });
  // lo grande y pesado abajo
  const order = [...parts].sort((a,b)=> (b.kg*b.q - a.kg*a.q) || (b.o.base[0]*b.o.base[1] - a.o.base[0]*a.o.base[1]));
  const fit = n => { let H=0, W=0; order.forEach(x=>{ H += Math.ceil(n*x.q/x.o.perLayer)*x.o.h; W += n*x.q*x.kg; }); return { H, W }; };
  const n = bestN;
  if(!n) return { pal, n:0, fail:[], tooTall:true };
  const t = fit(n);
  const blocks = order.map(x=>{ const units = n*x.q, layers = Math.ceil(units/x.o.perLayer); return { name:x.name, i:x.i, units, layers, h:x.o.h, perLayer:x.o.perLayer, rects:x.o.rects, last: units - (layers-1)*x.o.perLayer, label:x.o.label }; });
  const fp = [Math.max(...order.map(x=>x.o.footprint[0])), Math.max(...order.map(x=>x.o.footprint[1]))];
  const opt = { key:'KIT', vkey:'KIT', label:'Juego mixto', blocks, units:n*parts.reduce((s,x)=>s+x.q,0), sets:n, rects:[].concat(...blocks.map(b=>b.rects)), h:t.H, layers:blocks.reduce((s,b)=>s+b.layers,0),
    footprint:fp, loadH:t.H, totalH:pal.H+t.H, weight:t.W+pal.tare, usesExcess:false, excess:[0,0], excessMax:0, palletsNeeded:Math.ceil(p.qty/n) };
  opt.rack = rackFit(pal, opt);
  return { pal, n, opt, parts };
}
function kitAnalyse(p, mode){
  const parts = kitParts(p).map((x,i)=>{ const pp = kitPart(p,i), an = analyse(pp, mode); return { ...x, i, pp, best: an.best }; });
  const sepTotal = parts.every(x=>x.best) ? parts.reduce((s,x)=>s+x.best.best.palletsNeeded,0) : Infinity;
  const mixed = activePallets().map(pal=>kitMixed(p, pal, mode));
  const okMixed = mixed.filter(m=>m.n>0).sort((a,b)=> a.opt.palletsNeeded-b.opt.palletsNeeded || b.n-a.n);
  return { parts, sepTotal, mixed, bestMixed: okMixed[0] || null };
}
/* Hueco de rack estándar: largo (frente de la viga) × fondo × alto. Fondo estándar = ok, hasta fondo máx. = alerta, más = no entra. */
function rackFit(pal, o){
  const st = S.settings, gap = st.rackGap;
  const env = [Math.max(pal.L, o.footprint[0]||0), Math.max(pal.W, o.footprint[1]||0)];
  const tries = [[env[0], env[1]], [env[1], env[0]]].map(([front, depth]) => {
    const perBay = front + 2*gap <= st.rackL + 1e-6 ? Math.max(1, Math.floor((st.rackL - gap + 1e-6)/(front + gap))) : 0;
    const status = !perBay || depth > st.rackDMax + 1e-6 ? 'bad' : depth > st.rackD + 1e-6 ? 'warn' : 'ok';
    return { front, depth, perBay, status };
  });
  const rank = r => (r.status==='bad'?0:r.status==='warn'?1:2)*100 + r.perBay;
  const best = tries.sort((a,b)=>rank(b)-rank(a))[0];
  const h = o.totalH, hStatus = h > st.rackH + 1e-6 ? 'bad' : h > st.rackH - 5 ? 'warn' : 'ok';
  const status = best.status==='bad' || hStatus==='bad' ? 'bad' : best.status==='warn' || hStatus==='warn' ? 'warn' : 'ok';
  return { ...best, h, hStatus, status, env };
}
function rackTxt(r){ return r.perBay ? `${r.perBay} por hueco · frente ${fmt(r.front)} · fondo ${fmt(r.depth)} · alto ${fmt(r.h,0)} cm` : `No entra en el hueco (${fmt(r.env[0])}×${fmt(r.env[1])} cm)`; }
function rackTag(r){ return r.status==='ok' ? `<span class="tag ok">Rack ✓ ${r.perBay}/hueco</span>` : r.status==='warn' ? `<span class="tag warn">⚠ Rack al límite</span>` : `<span class="tag bad">✕ No entra en rack</span>`; }
function rackAlert(r){
  const st = S.settings, cls = r.status==='ok' ? 'note' : r.status==='warn' ? 'note warn' : 'note bad';
  const msgs = [];
  if(r.depth > st.rackDMax + 1e-6) msgs.push(`el fondo de la carga (${fmt(r.depth)} cm) supera el máximo del rack (${fmt(st.rackDMax,0)} cm)`);
  else if(r.depth > st.rackD + 1e-6) msgs.push(`el fondo (${fmt(r.depth)} cm) pasa el estándar de ${fmt(st.rackD,0)} cm; se acepta hasta ${fmt(st.rackDMax,0)} cm, centra la parihuela y revisa que no roce el fondo`);
  if(!r.perBay) msgs.push(`el frente (${fmt(r.front)} cm + holguras) no cabe en los ${fmt(st.rackL,0)} cm de la viga`);
  if(r.hStatus==='bad') msgs.push(`el alto (${fmt(r.h,0)} cm) supera los ${fmt(st.rackH,0)} cm del hueco`);
  else if(r.hStatus==='warn') msgs.push(`el alto (${fmt(r.h,0)} cm) queda a menos de 5 cm de la viga superior (${fmt(st.rackH,0)} cm): sube y baja con cuidado`);
  return `<div class="${cls}"><b>${r.status==='ok'?'Rack estándar ✓':r.status==='warn'?'⚠ Rack al límite':'✕ No entra en el rack'}</b> · hueco ${fmt(st.rackL,0)} largo × ${fmt(st.rackD,0)}–${fmt(st.rackDMax,0)} fondo × ${fmt(st.rackH,0)} alto cm. Esta carga: ${esc(rackTxt(r))}.${msgs.length?' Atención: '+msgs.join('; ')+'.':''}</div>`;
}
function stratRules(mode){
  const st = S.settings;
  if(mode==='safe') return [`Alto total ≤ ${fmt(Math.min(st.safeH, st.rackH),0)} cm`, `Peso ≤ ${fmt(st.safeKg,0)} % del nominal`, 'Caja sin voltear', 'Capas completas', 'Sin exceso'];
  if(mode==='struct') return [`Alto ≤ ${fmt(st.rackH,0)} cm (rack)`, `Tope parejo (±${STRUCT_TOL} cm)`, 'Filas y columnas completas', 'Echadas y paradas si suman igual', 'Sin exceso'];
  if(mode==='std') return [`Alto ≤ ${fmt(st.rackH,0)} cm (rack)`, 'Capas completas', 'Sin exceso', 'Permite acostar la caja si el producto lo admite'];
  return [`Alto ≤ ${fmt(st.rackH,0)} cm (rack)`, 'Última capa incompleta', st.allowExcess ? 'Exceso con alerta' : 'Exceso desactivado en Administración'];
}
function orientations(p, natural){
  const list = [{ key:'H', base:[p.L,p.W], h:p.H }];
  if(!p.upright && !natural){ if(p.allowW!==false) list.push({ key:'W', base:[p.L,p.H], h:p.W }); if(p.allowL!==false) list.push({ key:'L', base:[p.W,p.H], h:p.L }); }
  return list;
}
const evalCache = new Map(); // productId -> Map(palletId -> {sig,res})
function evaluate(p, pal, mode){
  const lim = stratLimits(pal, mode), allowEx = lim.excess, ck = pal.id+'|'+lim.mode;
  const sig = [p.L,p.W,p.H,p.kg,p.qty,p.upright,p.allowW,p.allowL,p.fragile,p.maxStack,pal.L,pal.W,pal.H,pal.maxH,pal.maxKg,pal.tare,pal.extra,allowEx,lim.hMax,lim.kgMax,lim.natural,lim.whole,!!lim.struct].join('|');
  let pm = evalCache.get(p.id); if(!pm){ pm = new Map(); evalCache.set(p.id, pm); }
  const c = pm.get(ck); if(c && c.sig===sig) return c.res;
  const loadMax = lim.hMax - pal.H, loadNom = pal.maxH - pal.H;
  const hCut = lim.hMax < pal.maxH, kgCut = lim.kgMax < palKg(pal), rackCut = hCut && lim.hMax >= S.settings.rackH - 1e-6;
  // Armado estricto (dentro de la parihuela) y, si se permite, con el exceso máximo configurado.
  const build = (o, X, Y) => {
    const pat = layerPattern(mm(X), mm(Y), mm(o.base[0]), mm(o.base[1]));
    const perLayer = pat.n;
    const layersH = Math.max(0, Math.floor((loadMax+1e-6)/o.h));
    const layersS = p.fragile ? Math.max(0,Math.floor(p.maxStack))+1 : Infinity;   // capas que aguanta la caja de abajo
    const layers = Math.min(layersH, layersS);
    const byWeight = p.kg>0 ? Math.floor(Math.max(0, lim.kgMax - pal.tare)/p.kg) : Infinity;
    let units = Math.max(0, Math.min(perLayer*layers, byWeight));
    if(lim.whole && perLayer>0) units = Math.floor(units/perLayer)*perLayer;   // Ti×Hi: solo capas completas
    const hLim = rackCut ? 'altura_rack' : hCut ? 'altura_seg' : 'altura';
    let limit = hLim;
    if(perLayer===0) limit='base'; else if(layersH===0) limit=hLim; else if(units < perLayer*layers) limit=kgCut?'peso_seg':'peso'; else if(layersS < layersH) limit='apilamiento';
    const usedLayers = perLayer ? Math.ceil(units/perLayer) : 0;
    let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity;
    pat.rects.forEach(r=>{ minX=Math.min(minX,r.x); minY=Math.min(minY,r.y); maxX=Math.max(maxX,r.x+r.w); maxY=Math.max(maxY,r.y+r.d); });
    const offX = pat.rects.length ? (mm(pal.L)-(maxX-minX))/2 - minX : 0, offY = pat.rects.length ? (mm(pal.W)-(maxY-minY))/2 - minY : 0;
    const rects = pat.rects.map(r=>({ x:r.x+offX, y:r.y+offY, w:r.w, d:r.d }));
    const footprint = rects.length ? [(maxX-minX)/10,(maxY-minY)/10] : [0,0];
    const excess = [Math.max(0, Math.round((footprint[0]-pal.L)*10)/10), Math.max(0, Math.round((footprint[1]-pal.W)*10)/10)];
    return { key:o.key, label:ORIENT_LABEL[o.key], base:o.base, h:o.h, perLayer, layers:usedLayers, maxLayers:layers, units, limit, rects,
      mixed: rects.some(r => r.w !== rects[0].w), footprint, excess, excessMax: Math.max(excess[0], excess[1]), usesExcess: excess[0]>0.05 || excess[1]>0.05,
      area:[X,Y], loadH: usedLayers*o.h, totalH: pal.H + usedLayers*o.h, weight: units*p.kg + pal.tare,
      areaUtil: perLayer*o.base[0]*o.base[1]/(pal.L*pal.W), volUtil: loadNom>0 ? units*p.L*p.W*p.H/(pal.L*pal.W*loadNom) : 0, ti:perLayer, hi:usedLayers,
      palletsNeeded: units>0 ? Math.ceil(p.qty/units) : Infinity };
  };
  const options = [];
  orientations(p, lim.natural).forEach(o => {
    const strict = build(o, pal.L, pal.W);
    options.push(strict);
    if(allowEx){ const ext = build(o, pal.L + pal.extra, pal.W + pal.extra); if(ext.units > strict.units) options.push(ext); }
  });
  if(lim.struct){ const so = structOption(p, pal, lim); options.length = 0; if(so) options.push(so); }
  if(lim.mode==='max'){   // paradas y echadas combinadas, solo si suman más cajas
    const top = options.filter(o=>!o.usesExcess).reduce((a,b)=>(!a||b.units>a.units)?b:a, null);
    const extra = [structOption(p, pal, lim, true), ...options.filter(o=>!o.usesExcess).map(o=>topUpOption(p, pal, lim, o))].filter(Boolean);
    extra.forEach(o=>{ if(!top || o.units > top.units) options.push(o); });
  }
  options.forEach(o => { o.rack = rackFit(pal, o); });
  for(let i=options.length-1;i>=0;i--) if(options[i].usesExcess && options[i].rack.status==='bad') options.splice(i,1);
  const isMix = o => o.key==='M' || o.key==='V' ? 1 : 0;
  if(!lim.struct) options.sort((x,y)=> y.units-x.units || (x.usesExcess-y.usesExcess) || (isMix(x)-isMix(y)) || y.areaUtil-x.areaUtil || (x.key==='H'?-1:y.key==='H'?1:0));
  options.forEach((o,i)=>{ o.vkey = o.key + (o.usesExcess ? '+' : '') + (o.key==='V' ? '-'+i : ''); });
  if(!options.length) options.push({ key:'H', label:ORIENT_LABEL.H, base:[p.L,p.W], h:p.H, perLayer:0, layers:0, maxLayers:0, units:0, limit:'base', rects:[], mixed:false, footprint:[0,0], excess:[0,0], excessMax:0, usesExcess:false, loadH:0, totalH:pal.H, weight:pal.tare, areaUtil:0, volUtil:0, ti:0, hi:0, palletsNeeded:Infinity });
  const res = { pallet:pal, options, best:options[0], lim };
  pm.set(ck, { sig, res });
  return res;
}
const activePallets = () => S.pallets.filter(pl=>pl.on!==false && pl.L>0 && pl.W>0 && pl.maxH>pl.H);
function analyse(p, mode){
  const per = activePallets().map(pl=>evaluate(p,pl,mode));
  const ranked = [...per].sort((a,b)=> a.best.palletsNeeded-b.best.palletsNeeded || b.best.volUtil-a.best.volUtil);
  return { per, best: ranked[0] && ranked[0].best.units>0 ? ranked[0] : null };
}
function chosen(p, an){
  const sel = UI.viewSel[p.id];
  let ev = sel && an.per.find(e=>e.pallet.id===sel.palletId);
  if(!ev) ev = an.best || an.per[0];
  if(!ev) return null;
  const opt = (sel && sel.palletId===ev.pallet.id && ev.options.find(o=>o.vkey===sel.orientKey)) || ev.best;
  return { ev, opt };
}

const LIMIT_TXT = { altura:'la altura máxima de la parihuela', peso:'el peso máximo permitido (parihuela o límite del rack sin travesaños)', altura_seg:'el alto seguro del modo “Seguro”', altura_rack:'el alto máximo del rack', estructura:'el armado parejo (tope plano y columnas completas)', peso_seg:'el margen de peso del modo “Seguro”', apilamiento:'el máximo de cajas apiladas (frágil)', base:'la base: la caja no entra en la parihuela' };
const KIT_COLORS = ['--box-a','--box-b','--box-c','--cls-b','--event','--cls-a','--cls-c','--warn','--ok'];
function excessTxt(o){ return `+${fmt(o.excess[0])} cm largo · +${fmt(o.excess[1])} cm ancho`; }
function excessTag(o){ return o.usesExcess ? ` <span class="tag warn" title="La carga sobresale de la parihuela">⚠ +${fmt(o.excessMax)} cm</span>` : ''; }
function excessAlert(o, pal, ev){
  if(!o.usesExcess) return '';
  const strict = ev.options.filter(x=>!x.usesExcess).reduce((a,b)=>(!a||b.units>a.units)?b:a, null);
  const gain = strict ? o.units - strict.units : o.units;
  return `<div class="note warn"><b>⚠ Armado con exceso:</b> la carga mide ${fmt(o.footprint[0])}×${fmt(o.footprint[1])} cm sobre una parihuela de ${fmt(pal.L,0)}×${fmt(pal.W,0)} (${excessTxt(o)}, ≈${fmt(o.excess[0]/2)} y ${fmt(o.excess[1]/2)} cm por lado).
    Ganas ${gain} und por parihuela frente al armado sin exceso${strict&&strict.units?` (${strict.units} und)`:''}. Úsalo solo en zonas que lo admitan (piso o bloque) y ten en cuenta que las cajas que sobresalen pierden resistencia: asegura con stretch film, esquineros y no coloques carga pesada encima del borde.</div>`;
}
function mirror(r, pal){ return { x: mm(pal.L)-r.x-r.w, y: mm(pal.W)-r.y-r.d, w:r.w, d:r.d }; }
function topSVG(pal, rects, title){
  const ex = (stratLimits(pal).excess ? pal.extra||0 : 0)/2, m = 6+ex, boards = 7, bw = pal.L/(boards*1.6);
  let s = `<svg viewBox="${-m} ${-m} ${pal.L+2*m} ${pal.W+2*m}" role="img" aria-label="${esc(title)}">`;
  if(ex>0) s += `<rect x="${-ex}" y="${-ex}" width="${pal.L+2*ex}" height="${pal.W+2*ex}" fill="none" stroke="var(--warn)" stroke-width="0.4" stroke-dasharray="1.5 1.2"/>`;
  s += `<rect x="0" y="0" width="${pal.L}" height="${pal.W}" fill="var(--surface-2)" stroke="var(--wood)" stroke-width="0.6"/>`;
  for(let i=0;i<boards;i++) s += `<rect x="${i*(pal.L-bw)/(boards-1)}" y="0" width="${bw}" height="${pal.W}" fill="var(--wood)" opacity="0.55"/>`;
  const w0 = rects[0] ? rects[0].w : 0;
  rects.forEach((r,i)=>{
    const out = r.x < -0.5 || r.y < -0.5 || r.x+r.w > mm(pal.L)+0.5 || r.y+r.d > mm(pal.W)+0.5;
    s += `<rect x="${r.x/10+0.4}" y="${r.y/10+0.4}" width="${r.w/10-0.8}" height="${r.d/10-0.8}" fill="${out?'var(--box-out)':boxFill(r, w0)}" stroke="${out?'var(--bad)':'var(--ink)'}" stroke-width="${out?0.9:0.35}" rx="0.6"/>`;
    if(r.w>=120 && r.d>=80) s += `<text x="${r.x/10+r.w/20}" y="${r.y/10+r.d/20}" font-size="${Math.min(r.w,r.d)/40}" text-anchor="middle" dominant-baseline="central" fill="#2A1E10" font-family="IBM Plex Mono, monospace">${r.k?'×'+r.k:i+1}</text>`;
  });
  s += `<text x="${pal.L/2}" y="${-m/2+0.5}" font-size="3.4" text-anchor="middle" fill="var(--muted)" font-family="IBM Plex Mono, monospace">${fmt(pal.L,0)} cm</text>`;
  s += `<text x="${-m/2+0.5}" y="${pal.W/2}" font-size="3.4" text-anchor="middle" fill="var(--muted)" font-family="IBM Plex Mono, monospace" transform="rotate(-90 ${-m/2+0.5} ${pal.W/2})">${fmt(pal.W,0)} cm</text>`;
  return s + '</svg>';
}
/* Colores de caja: ámbar = posición normal, azul = girada 90° en la capa, violeta = parada o de costado, rojo = sobresale */
const BOX_VAR = { H:'--box-a', W:'--box-c', L:'--box-c' };
function boxVar(r, w0){ return r.ori ? (r.ori!=='H' ? '--box-c' : r.rot ? '--box-b' : '--box-a') : (r.w===w0 ? '--box-a' : '--box-b'); }
function boxFill(r, w0){ return `var(${boxVar(r, w0)})`; }
function frontSVG(pal, opt){
  // Vista de frente del bloque parejo: la fila de columnas más cercana, con sus cajas apiladas
  const front = opt.rects.filter(r => r.y <= Math.min(...opt.rects.map(q=>q.y)) + 1).sort((a,b)=>a.x-b.x);
  const H = opt.loadH + pal.H, m = 6;
  let s = `<svg viewBox="${-m} ${-m} ${pal.L+2*m} ${H+2*m}" role="img" aria-label="Vista de frente del bloque">`;
  s += `<rect x="0" y="${H-pal.H}" width="${pal.L}" height="${pal.H}" fill="var(--wood)"/>`;
  front.forEach(r => { for(let i=0;i<r.k;i++){ const y = H - pal.H - (i+1)*r.hh;
    s += `<rect x="${r.x/10+0.3}" y="${y+0.3}" width="${r.w/10-0.6}" height="${r.hh-0.6}" fill="${boxFill(r)}" stroke="var(--ink)" stroke-width="0.35" rx="0.5"/>`; } });
  s += `<line x1="0" x2="${pal.L}" y1="${H-pal.H-opt.loadH}" y2="${H-pal.H-opt.loadH}" stroke="var(--ok)" stroke-width="0.6" stroke-dasharray="2 1.5"/>`;
  s += `<text x="${pal.L/2}" y="${-m/2+0.5}" font-size="3.4" text-anchor="middle" fill="var(--muted)" font-family="IBM Plex Mono, monospace">tope ${fmt(opt.totalH,0)} cm</text>`;
  return s + '</svg>';
}
function renderTops(pal, opt){
  if(opt.blocks){ $('tops').innerHTML = opt.blocks.map(b=>`<figure><figcaption><i class="kdot" style="background:var(${b.cv || KIT_COLORS[b.i%KIT_COLORS.length]})"></i>${esc(b.name)} · ${b.perLayer} por capa × ${b.layers}</figcaption>${topSVG(pal, b.rects, b.name)}</figure>`).join(''); return; }
  if(opt.struct){ $('tops').innerHTML = `<figure><figcaption>Planta · ×N = cajas por columna</figcaption>${topSVG(pal,opt.rects,'Planta del bloque')}</figure><figure><figcaption>Frente${opt.free?'':' · tope parejo'}</figcaption>${frontSVG(pal,opt)}</figure>`; return; }
  const il = interlock(pal, opt), even = il.rects;
  $('tops').innerHTML = `<figure><figcaption>Capas impares (1, 3, 5…)</figcaption>${topSVG(pal,opt.rects,'Capa impar')}</figure><figure><figcaption>Capas pares${opt.mixed?' · girada 180°':' · igual'}</figcaption>${topSVG(pal,even,'Capa par')}</figure>`;
}

/* ================== 3D ================== */
/* Librerías pesadas bajo demanda: el visor 3D (~600 KB) y el lector de Excel (~900 KB) se descargan solo al usarlos. */
const LIB_URL = { three:'https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js', xlsx:'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js' };
const LIB_READY = { three:()=>typeof THREE!=='undefined', xlsx:()=>typeof XLSX!=='undefined' };
const libP = {};
function loadLib(key){
  if(LIB_READY[key]()) return Promise.resolve();
  if(!libP[key]) libP[key] = new Promise((res, rej) => {
    const s = document.createElement('script'); s.src = LIB_URL[key]; s.async = true;
    s.onload = () => LIB_READY[key]() ? res() : rej(new Error(key));
    s.onerror = () => { delete libP[key]; s.remove(); rej(new Error(key)); };
    document.head.appendChild(s);
  });
  return libP[key];
}
const T = { ok:false, inited:false, loading:false, pending:null };
async function enable3D(){
  if(T.ok || T.loading) return;
  T.loading = true; const b = $('btn3D'); b.disabled = true; b.textContent = 'Cargando 3D…';
  try{
    await loadLib('three');
    T.ok = true;
    $('v3dOff').hidden = true; $('c3d').hidden = false; $('v3dTip').hidden = false; $('btn3Doff').hidden = false; $('threeWrap').classList.remove('off');
    if(!T.inited){ init3D(); T.inited = true; }
    last3D = null; draw3D(T.pending); resize3D();
  }catch(e){ b.textContent = 'Reintentar 3D'; toast('No se pudo cargar el visor 3D. Revisa tu conexión.'); }
  finally{ T.loading = false; b.disabled = false; if(!T.ok) b.textContent = 'Reintentar 3D'; else b.textContent = 'Ver en 3D'; }
}
function disable3D(){
  T.ok = false;
  $('c3d').hidden = true; $('v3dTip').hidden = true; $('btn3Doff').hidden = true; $('v3dOff').hidden = false; $('threeWrap').classList.add('off');
}
function init3D(){
  if(!T.ok){ $('threeWrap').innerHTML = '<div class="three-fallback">No se pudo cargar el visor 3D. El patrón por capa sigue disponible.</div>'; return; }
  const cv = $('c3d');
  T.renderer = new THREE.WebGLRenderer({ canvas:cv, antialias:true });
  T.renderer.setPixelRatio(Math.min(window.devicePixelRatio||1, 2));
  T.scene = new THREE.Scene(); T.group = new THREE.Group(); T.scene.add(T.group);
  T.camera = new THREE.PerspectiveCamera(38, 1, 0.01, 100);
  T.scene.add(new THREE.AmbientLight(0xffffff, 0.62));
  const d1 = new THREE.DirectionalLight(0xffffff, 0.65); d1.position.set(3,5,4); T.scene.add(d1);
  const d2 = new THREE.DirectionalLight(0xffffff, 0.25); d2.position.set(-4,2,-3); T.scene.add(d2);
  T.ay=0.8; T.ax=0.5; T.dist=3.2; T.target=new THREE.Vector3();
  let drag=false, lx=0, ly=0;
  cv.addEventListener('pointerdown', e=>{ drag=true; lx=e.clientX; ly=e.clientY; cv.setPointerCapture(e.pointerId); });
  const end = ()=>{ drag=false; }; cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);
  cv.addEventListener('pointermove', e=>{ if(!drag) return; T.ay -= (e.clientX-lx)*0.007; T.ax = Math.max(0.05, Math.min(1.45, T.ax+(e.clientY-ly)*0.007)); lx=e.clientX; ly=e.clientY; cam(); });
  cv.addEventListener('wheel', e=>{ e.preventDefault(); T.dist = Math.max(0.6, Math.min(12, T.dist*(1+e.deltaY*0.0012))); cam(); }, { passive:false });
  new ResizeObserver(resize3D).observe($('threeWrap'));
}
function resize3D(){ if(!T.ok) return; const w=$('threeWrap').clientWidth, h=$('threeWrap').clientHeight; if(!w||!h) return; T.renderer.setSize(w,h,false); T.camera.aspect=w/h; T.camera.updateProjectionMatrix(); render3D(); }
function cam(){ const c=T.camera,t=T.target; c.position.set(t.x+T.dist*Math.sin(T.ay)*Math.cos(T.ax), t.y+T.dist*Math.sin(T.ax), t.z+T.dist*Math.cos(T.ay)*Math.cos(T.ax)); c.lookAt(t); render3D(); }
let raf=0; function render3D(){ if(!T.ok||raf) return; raf=requestAnimationFrame(()=>{ raf=0; T.renderer.render(T.scene,T.camera); }); }
let last3D = null;
function draw3D(data){
  T.pending = data;
  if(!T.ok) return;
  const sig = data ? JSON.stringify([UI.mode, data.opt.sets||0, data.opt.blocks?data.opt.blocks.map(b=>b.units+':'+b.layers):0, data.pal, data.opt.vkey, data.opt.units, data.opt.rects.length, data.opt.h, css('--surface-2')]) : 'none';
  if(sig===last3D) return; last3D = sig;
  T.renderer.setClearColor(new THREE.Color(css('--surface-2')||'#EEF1EF'), 1);
  while(T.group.children.length){ const o=T.group.children.pop(); o.traverse(n=>{ if(n.geometry) n.geometry.dispose(); if(n.material) n.material.dispose(); }); }
  if(!data){ render3D(); return; }
  const { pal, opt } = data, L = pal.L/100, W = pal.W/100, PH = pal.H/100;
  const wood = new THREE.Color(css('--wood')||'#9C6B3D');
  const nBoxes = opt.blocks ? opt.blocks.reduce((s,b)=>s+b.units,0) : opt.struct ? opt.rects.reduce((s,r)=>s+r.k,0) : opt.units;
  if(nBoxes > 6000){ $('v3dCap').textContent = `${fmt(nBoxes,0)} cajas: demasiadas para dibujar en 3D; revisa las medidas`; render3D(); return; }
  const edges = nBoxes <= 900, gC = new Map(), mC = new Map(), eMat = new THREE.LineBasicMaterial({color:0x2a1e10});
  const mkBox = (w,h,d,color) => {
    const gk = `${w.toFixed(4)}|${h.toFixed(4)}|${d.toFixed(4)}`; let g = gC.get(gk); if(!g){ g = { box:new THREE.BoxGeometry(w,h,d) }; gC.set(gk, g); }
    const ck = color.getHexString(); let mat = mC.get(ck); if(!mat){ mat = new THREE.MeshStandardMaterial({color, roughness:0.85}); mC.set(ck, mat); }
    const m = new THREE.Mesh(g.box, mat);
    if(edges){ if(!g.edge) g.edge = new THREE.EdgesGeometry(g.box); m.add(new THREE.LineSegments(g.edge, eMat)); }
    return m; };
  const runH = PH*0.62, deckH = PH-runH;
  [-1,0,1].forEach(i=>{ const r=mkBox(L,runH,W*0.12,wood); r.position.set(0,runH/2,i*(W/2-W*0.06)); T.group.add(r); });
  const boards=7, bw=L/(boards*1.6);
  for(let i=0;i<boards;i++){ const b=mkBox(bw,deckH,W,wood); b.position.set(-L/2+bw/2+i*(L-bw)/(boards-1), runH+deckH/2, 0); T.group.add(b); }
  const kA = new THREE.Color(css('--box-a')||'#F2A93B'), kB = new THREE.Color(css('--box-b')||'#2F8FD8'), kC = new THREE.Color(css('--box-c')||'#8E5BD9');
  const kOut = new THREE.Color(css('--box-out')||'#E5484D');
  const shade = (c, i) => i%2 ? c.clone().multiplyScalar(0.86) : c;   // capas alternas un poco más oscuras para contarlas
  const w0 = opt.rects[0] ? opt.rects[0].w : 0, hBox = opt.h/100; let placed=0;
  let drawn = 0;
  if(opt.struct) opt.rects.forEach(r => { for(let i=0;i<r.k && drawn < (opt.drawCap||Infinity);i++, drawn++){
      const hh = r.hh/100, b = mkBox(r.w/1000-0.004, hh-0.004, r.d/1000-0.004, shade(r.ori!=='H'?kC:r.rot?kB:kA, i));
      b.position.set(r.x/1000 - L/2 + r.w/2000, PH + i*hh + hh/2, r.y/1000 - W/2 + r.d/2000); T.group.add(b); } });
  if(opt.blocks){ let y0 = PH;
    opt.blocks.forEach(bk => { const col = new THREE.Color(css(bk.cv || KIT_COLORS[bk.i%KIT_COLORS.length])||'#F2A93B'), hb = bk.h/100; let left = bk.units;
      for(let ly=0; ly<bk.layers; ly++){ const rs = ly%2 && bk.rects.some(r=>r.w!==bk.rects[0].w) ? bk.rects.map(r=>mirror(r,pal)) : bk.rects;
        for(const r of rs){ if(left<=0) break; const c0 = r.ori ? new THREE.Color(css(boxVar(r))) : col; const b = mkBox(r.w/1000-0.004, hb-0.004, r.d/1000-0.004, ly%2 ? c0.clone().multiplyScalar(0.86) : c0);
          b.position.set(r.x/1000 - L/2 + r.w/2000, y0 + ly*hb + hb/2, r.y/1000 - W/2 + r.d/2000); T.group.add(b); left--; }
        }
      y0 += bk.layers*hb; }); }
  for(let ly=0; !opt.struct && !opt.blocks && ly<opt.layers && placed<opt.units; ly++){
    const rs = ly%2===1 ? interlock(pal, opt).rects : opt.rects;
    for(const r of rs){ if(placed>=opt.units) break;
      const out = r.x < -0.5 || r.y < -0.5 || r.x+r.w > mm(pal.L)+0.5 || r.y+r.d > mm(pal.W)+0.5;
      const b = mkBox(r.w/1000-0.004, hBox-0.004, r.d/1000-0.004, out ? kOut : shade(r.w===w0?kA:kB, ly));
      b.position.set(r.x/1000 - L/2 + r.w/2000, PH + ly*hBox + hBox/2, r.y/1000 - W/2 + r.d/2000); T.group.add(b); placed++; }
  }
  const gc = new THREE.Color(css('--line')||'#CBD2CD'); const grid = new THREE.GridHelper(Math.max(L,W)*3, 18, gc, gc); grid.position.y=-0.001; T.group.add(grid);
  const H = PH + opt.loadH/100; T.target.set(0, H*0.45, 0); T.dist = Math.max(L,W,H)*2.3;
  resize3D(); cam();
}
