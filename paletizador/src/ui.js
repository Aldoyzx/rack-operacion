
/* ================== PRODUCTO (solo en memoria: es una calculadora) ================== */
const MIN_DIM = 2;
const EMPTY = () => ({ sku:'', H:'', W:'', L:'', kg:'', qty:'', fragile:false, maxStack:'', allowW:true, allowL:true, kit:false, parts:[] });
let P = EMPTY();
function product(){
  const qty = Math.round(num(P.qty, 0));
  const p = { id:'calc', name:'Producto', sku:'', H:num(P.H, NaN), W:num(P.W, NaN), L:num(P.L, NaN), kg:Math.max(0, num(P.kg, 0)),
    qty: qty > 0 ? qty : 1, hasQty: qty > 0, fragile:P.fragile, maxStack:Math.max(0, Math.round(num(P.maxStack, 0))),
    allowW:P.allowW, allowL:P.allowL, upright:!P.allowW && !P.allowL, part1:'Bulto 1',
    parts: P.kit ? P.parts.filter(x => [x.H,x.W,x.L].every(v => v >= MIN_DIM)).map(x => ({ name:x.name, H:x.H, W:x.W, L:x.L, kg:x.kg||0, q:Math.max(1, Math.round(x.q||1)) })) : [] };
  return p;
}
const validDims = p => [p.H, p.W, p.L].every(v => isFinite(v) && v >= MIN_DIM && v <= 1000);

function compute(){
  const p = product();
  if(!validDims(p)) return { p, invalid:true };
  if(isKit(p)){
    const K = kitAnalyse(p, UI.mode);
    const m = (UI.pal !== 'auto' && K.mixed.find(x => x.pal.id === UI.pal && x.n > 0)) || K.bestMixed;
    return { p, kit:true, K, m, pal: m ? m.pal : null, opt: m ? m.opt : null };
  }
  const an = analyse(p, UI.mode);
  let ev = UI.pal === 'auto' ? an.best : an.per.find(e => e.pallet.id === UI.pal);
  if(!ev) ev = an.best || an.per[0] || null;
  let opt = ev ? ev.best : null;
  if(ev && UI.ori){ const o = ev.options.find(x => x.vkey === UI.ori); if(o) opt = o; }
  const res = { p, an, ev, opt, pal: ev ? ev.pallet : null };
  if(UI.edit && opt && opt.units){
    const pal = S.pallets.find(x => x.id === UI.edit.palId) || res.pal;
    res.base = opt; res.pal = pal; res.opt = manualOption(p, pal, UI.edit); res.edited = true;
  } else UI.edit = null;
  return res;
}

/* ================== EDITOR MANUAL DEL ARMADO ==================
   Parte del armado calculado y deja sumar o quitar capas, columnas y filas.
   Las capas se aplican sobre el patrón original; columnas y filas arman una cuadrícula simple. */
const EDIT_MAX_OVER = 60, EDIT_MAX_H = 300, EDIT_MAX_UNITS = 6000;
function oriDims(p, ori){ return { H:[p.L, p.W, p.H], W:[p.L, p.H, p.W], L:[p.W, p.H, p.L] }[ori]; }
function editBase(p, E){ const [a, b, h] = oriDims(p, E.ori); return E.rot ? [b, a, h] : [a, b, h]; }
function allowedOris(p){ return ['H', ...(p.upright ? [] : [p.allowW ? 'W' : null, p.allowL ? 'L' : null].filter(Boolean))]; }
function gridOf(rects){
  if(!rects.length) return null;
  const w = rects[0].w, d = rects[0].d;
  if(rects.some(r => r.w !== w || r.d !== d)) return null;
  const xs = new Set(rects.map(r => Math.round(r.x))), ys = new Set(rects.map(r => Math.round(r.y)));
  return xs.size * ys.size === rects.length ? { cols:xs.size, rows:ys.size, w, d } : null;
}
function fitGrid(E, p, pal, forceRot){
  const [a, b] = oriDims(p, E.ori);
  const n0 = Math.floor(pal.L / a) * Math.floor(pal.W / b), n1 = Math.floor(pal.L / b) * Math.floor(pal.W / a);
  E.rot = forceRot != null ? forceRot : n1 > n0;
  const [x, y] = editBase(p, E);
  E.cols = Math.max(1, Math.floor(pal.L / x)); E.rows = Math.max(1, Math.floor(pal.W / y)); E.orig = null;
}
function editLimits(p, pal, E){
  const [a, b, h] = editBase(p, E);
  const per = E.orig ? E.orig.perLayer : E.cols * E.rows;
  return {
    cols: Math.max(1, Math.floor((pal.L + EDIT_MAX_OVER) / a)), rows: Math.max(1, Math.floor((pal.W + EDIT_MAX_OVER) / b)),
    layers: Math.max(1, Math.min(Math.floor(EDIT_MAX_H / h), Math.floor(EDIT_MAX_UNITS / Math.max(1, per)))),
    fitLayers: Math.max(1, Math.floor((pal.maxH - pal.H + 1e-6) / h))
  };
}
function manualOption(p, pal, E){
  const [a, b, h] = editBase(p, E);
  let rects, perLayer, mixed = false, even = null;
  if(E.orig){ rects = E.orig.rects; perLayer = E.orig.perLayer; mixed = E.orig.mixed; even = E.orig._even || null; }
  else {
    const raw = [];
    for(let i = 0; i < E.cols; i++) for(let j = 0; j < E.rows; j++) raw.push({ x:i * mm(a), y:j * mm(b), w:mm(a), d:mm(b) });
    rects = centerRects(raw, pal); perLayer = raw.length;
  }
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  rects.forEach(r => { x0 = Math.min(x0, r.x); y0 = Math.min(y0, r.y); x1 = Math.max(x1, r.x + r.w); y1 = Math.max(y1, r.y + r.d); });
  const footprint = rects.length ? [(x1 - x0) / 10, (y1 - y0) / 10] : [0, 0];
  const excess = [Math.max(0, Math.round((footprint[0] - pal.L) * 10) / 10), Math.max(0, Math.round((footprint[1] - pal.W) * 10) / 10)];
  const units = perLayer * E.layers, loadH = E.layers * h, loadNom = pal.maxH - pal.H;
  const o = { key:'E', vkey:`E|${E.ori}|${E.rot ? 1 : 0}|${E.orig ? 'o' : E.cols + 'x' + E.rows}|${E.layers}`, edited:true,
    label:`Editado · ${ORIENT_LABEL[E.ori].toLowerCase()}`, base:[a, b], h, perLayer, layers:E.layers, maxLayers:E.layers, units, limit:'manual',
    rects, mixed, _even:even, footprint, excess, excessMax:Math.max(excess[0], excess[1]), usesExcess:excess[0] > 0.05 || excess[1] > 0.05,
    area:[pal.L, pal.W], loadH, totalH:pal.H + loadH, weight:units * p.kg + pal.tare,
    areaUtil:perLayer * a * b / (pal.L * pal.W), volUtil:loadNom > 0 ? units * p.L * p.W * p.H / (pal.L * pal.W * loadNom) : 0,
    ti:perLayer, hi:E.layers, palletsNeeded:units > 0 ? Math.ceil(p.qty / units) : Infinity };
  o.rack = rackFit(pal, o);
  return o;
}
function enterEdit(){
  if(!R || R.invalid || R.kit || !R.opt || !R.opt.units) return;
  const o = R.opt, p = R.p, pal = R.pal, simple = ['H', 'W', 'L'].includes(o.key) && !o.blocks && !o.struct;
  const E = { ori: simple ? o.key : 'H', rot:false, cols:1, rows:1, layers:1, orig:null, palId:pal.id, mode:UI.mode, units0:o.units };
  if(simple && o.rects.length){
    const g = gridOf(o.rects);
    if(g){ E.cols = g.cols; E.rows = g.rows; E.rot = g.w !== mm(oriDims(p, E.ori)[0]); }
    else E.orig = { rects:o.rects, perLayer:o.perLayer, mixed:o.mixed, _even:o._even };
    E.layers = Math.max(1, o.layers);
  } else { fitGrid(E, p, pal); E.layers = editLimits(p, pal, E).fitLayers; }
  UI.pal = pal.id; UI.edit = E; UI.ori = null;
  renderAll();
  $('editCard').scrollIntoView({ behavior:'smooth', block:'start' });
}
function exitEdit(msg){
  if(!UI.edit) return;
  UI.edit = null; renderAll();
  if(msg) toast(msg);
}
function stepEdit(k, d){
  const E = UI.edit; if(!E || !R || R.invalid) return;
  const p = R.p, pal = R.pal;
  if(k !== 'layers' && E.orig) fitGrid(E, p, pal, E.rot);
  const lim = editLimits(p, pal, E);
  const next = Math.min(lim[k], Math.max(1, E[k] + d));
  if(next === E[k]){ toast(d > 0 ? 'Llegaste al máximo que se puede probar' : 'Mínimo 1'); return; }
  E[k] = next;
  const lim2 = editLimits(p, pal, E); E.layers = Math.min(E.layers, lim2.layers);
  renderAll();
}
function setEditOri(ori){
  const E = UI.edit; if(!E || E.ori === ori) return;
  E.ori = ori; fitGrid(E, R.p, R.pal); E.layers = editLimits(R.p, R.pal, E).fitLayers; renderAll();
}
function rotateEdit(){
  const E = UI.edit; if(!E) return;
  fitGrid(E, R.p, R.pal, !E.rot); E.layers = Math.min(E.layers, editLimits(R.p, R.pal, E).layers); renderAll();
}
function editAlerts(p, pal, o){
  const A = [], st = S.settings, net = o.weight - pal.tare;
  if(o.totalH > st.rackH + 1e-6) A.push(['bad', `Alto ${fmt(o.totalH, 0)} cm: no entra en el rack (${fmt(st.rackH, 0)} cm)`]);
  else if(o.totalH > pal.maxH + 1e-6) A.push(['warn', `Alto ${fmt(o.totalH, 0)} cm: pasa el alto máximo de la parihuela (${fmt(pal.maxH, 0)} cm)`]);
  const cap = palKg(pal), capTxt = rackKgOn() && cap < pal.maxKg ? 'límite en rack sin travesaños' : 'parihuela';
  if(p.kg > 0 && o.weight > cap + 1e-6) A.push(['bad', `Peso bruto ${kg(o.weight)}: supera los ${kg(cap)} (${capTxt})`]);
  else if(p.kg > 0 && o.weight > cap * 0.9) A.push(['warn', `Peso bruto ${kg(o.weight)}: al límite de ${kg(cap)} (${capTxt})`]);
  if(o.excessMax > pal.extra + 1e-6) A.push(['bad', `Sobresale ${fmt(o.excessMax)} cm: más de los ${fmt(pal.extra, 0)} cm permitidos`]);
  else if(o.usesExcess) A.push(['warn', `Sobresale ${fmt(o.excessMax)} cm (permitido ${fmt(pal.extra, 0)} cm)`]);
  if(o.rack.status !== 'ok' && o.totalH <= st.rackH + 1e-6) A.push([o.rack.status, o.rack.status === 'bad' ? `No entra en el hueco del rack: la carga mide ${fmt(o.rack.env[0])} × ${fmt(o.rack.env[1])} cm` : `Fondo ${fmt(o.rack.depth)} cm: pasa el estándar de ${fmt(st.rackD, 0)} cm (máx. ${fmt(st.rackDMax, 0)})`]);
  if(p.fragile && o.layers > p.maxStack + 1) A.push(['bad', `Frágil: ${o.layers - 1} cajas encima de la de abajo (máx. ${p.maxStack})`]);
  if(!(p.kg > 0)) A.push(['warn', 'Sin peso: no se valida la carga']);
  if(!A.length) A.push(['ok', 'Dentro de los límites de parihuela y rack']);
  return A;
}
function renderEdit(){
  const card = $('editCard'), btn = $('btnEdit'), hint = $('editHint');
  const can = R && !R.invalid && !R.kit && R.opt && R.opt.units;
  btn.disabled = !can; btn.hidden = !!R.edited;
  hint.textContent = R && R.kit ? 'El editor es para productos de un solo bulto.' : can ? 'Suma o quita capas, columnas y filas para probar tu propio criterio.' : 'Ingresa las medidas para poder editar.';
  card.hidden = !R.edited;
  if(!R.edited) return;
  const E = UI.edit, p = R.p, pal = R.pal, o = R.opt, b = R.base, lim = editLimits(p, pal, E), [a, bb, h] = editBase(p, E);
  $('backName').textContent = STRATS[E.mode].short;
  $('vLayers').textContent = E.layers; $('vCols').textContent = E.orig ? '—' : E.cols; $('vRows').textContent = E.orig ? '—' : E.rows;
  $('sLayers').textContent = `${fmt(o.loadH, 0)} cm de carga · caben ${lim.fitLayers}`;
  $('sCols').textContent = E.orig ? 'patrón original' : `a lo largo · ${fmt(o.footprint[0])}/${fmt(pal.L, 0)} cm`;
  $('sRows').textContent = E.orig ? 'patrón original' : `a lo ancho · ${fmt(o.footprint[1])}/${fmt(pal.W, 0)} cm`;
  card.querySelectorAll('[data-st]').forEach(x => {
    const k = x.dataset.st, d = +x.dataset.d, v = k === 'layers' ? E.layers : E[k];
    x.disabled = !E.orig || k === 'layers' ? (d < 0 ? v <= 1 : v >= lim[k]) : false;
  });
  $('editNote').textContent = E.orig ? 'Las capas usan el patrón calculado. Al tocar columnas, filas, posición o girar, se arma una cuadrícula simple.' : `Caja de ${fmt(a)} × ${fmt(bb)} cm de base y ${fmt(h)} cm de alto. Más allá de la parihuela, las cajas se ven en rojo.`;
  const oris = allowedOris(p);
  $('editOri').innerHTML = ['H', 'W', 'L'].map(k => `<button type="button" class="pill" data-eori="${k}" aria-pressed="${E.ori === k}" ${oris.includes(k) ? '' : 'disabled title="No permitida para este producto"'}>${esc(ORIENT_LABEL[k])}</button>`).join('');
  const dl = (x, y, inv) => { const d = y - x; if(!isFinite(d) || Math.abs(d) < 0.05) return '<td class="n">=</td>'; const good = inv ? d < 0 : d > 0; return `<td class="n ${good ? 'up' : 'down'}">${d > 0 ? '+' : ''}${fmt(d, 0)}</td>`; };
  const pn = x => p.hasQty && isFinite(x.palletsNeeded) ? x.palletsNeeded : NaN;
  $('editCmp').innerHTML = `<thead><tr><th></th><th class="n">${esc(STRATS[E.mode].short)}</th><th class="n">Editado</th><th class="n">Dif.</th></tr></thead><tbody>
    <tr><td>Und por parihuela</td><td class="n">${b.units}</td><td class="n"><b>${o.units}</b></td>${dl(b.units, o.units)}</tr>
    <tr><td>Capa × capas</td><td class="n">${esc(shortBase(b))}</td><td class="n">${o.perLayer}×${o.layers}</td><td class="n"></td></tr>
    <tr><td>Alto total (cm)</td><td class="n">${fmt(b.totalH, 0)}</td><td class="n">${fmt(o.totalH, 0)}</td>${dl(b.totalH, o.totalH, true)}</tr>
    <tr><td>Peso bruto (kg)</td><td class="n">${p.kg > 0 ? fmt(b.weight, 0) : '—'}</td><td class="n">${p.kg > 0 ? fmt(o.weight, 0) : '—'}</td>${p.kg > 0 ? dl(b.weight, o.weight, true) : '<td></td>'}</tr>
    <tr><td>Parihuelas</td><td class="n">${isFinite(pn(b)) ? pn(b) : '—'}</td><td class="n">${isFinite(pn(o)) ? pn(o) : '—'}</td>${isFinite(pn(o)) ? dl(pn(b), pn(o), true) : '<td></td>'}</tr></tbody>`;
  $('editAlerts').innerHTML = editAlerts(p, pal, o).map(([st, t]) => `<li><span class="st ${st}"></span><div><b>${t}</b></div><span></span></li>`).join('');
}
function baseTxt(o){
  if(o.blocks) return o.blocks.map((b, i) => `${i ? 'encima ' : 'base '}${b.perLayer} por capa × ${b.layers}`).join(' + ');
  if(o.struct) return `${o.ti} columnas de hasta ${o.hi} cajas · tope ${fmt(o.loadH, 0)} cm`;
  const last = o.units - (o.layers - 1) * o.perLayer;
  return `${o.perLayer} por capa × ${o.layers} capa${o.layers > 1 ? 's' : ''} de alto${o.perLayer && last < o.perLayer ? ` · última con ${last}` : ''}`;
}
function shortBase(o){ return o.blocks ? o.blocks.map(b => `${b.perLayer}×${b.layers}`).join(' + ') : o.struct ? `${o.ti} col.` : `${o.perLayer}×${o.layers}`; }
function lastTxt(p, o){
  const n = o.palletsNeeded, rest = p.qty % o.units;
  if(!isFinite(n)) return '';
  if(n === 1) return `1 parihuela con ${p.qty} und`;
  return rest ? `${n - 1} llenas + 1 con ${rest} und` : `${n} llenas`;
}

/* ================== 1. CALCULAR ================== */
let R = null;
function renderModes(){
  const p = R.p, ok = !R.invalid;
  $('modes').innerHTML = STRAT_KEYS.map(k => {
    let u = '—', unit = '';
    if(ok){
      if(R.kit){ const K = kitAnalyse(p, k), m = (UI.pal !== 'auto' && K.mixed.find(x => x.pal.id === UI.pal && x.n > 0)) || K.bestMixed; u = m ? m.n : 0; unit = 'juegos'; }
      else { const an = analyse(p, k), ev = UI.pal === 'auto' ? an.best : an.per.find(e => e.pallet.id === UI.pal); u = ev && ev.best.units ? ev.best.units : 0; unit = 'und'; }
    }
    return `<button type="button" class="mode" role="radio" aria-checked="${UI.mode === k}" data-mode="${k}"><b>${esc(STRATS[k].short)}</b><span class="u">${u}${unit ? ` <small>${unit}</small>` : ''}</span></button>`;
  }).join('');
  $('modeHint').textContent = STRATS[UI.mode].tag;
}
function renderPalSel(){
  const opts = `<option value="auto">La mejor automáticamente</option>` + activePallets().map(pl => `<option value="${esc(pl.id)}">${esc(pl.name)} ${fmt(pl.L, 0)}×${fmt(pl.W, 0)}</option>`).join('');
  const sel = $('palSel'); if(sel.innerHTML !== opts) sel.innerHTML = opts;
  if(UI.pal !== 'auto' && !activePallets().some(pl => pl.id === UI.pal)) UI.pal = 'auto';
  sel.value = UI.pal;
}
function renderResult(){
  const box = $('resCard'), p = R.p;
  if(R.invalid){
    const typed = [P.H, P.W, P.L].some(v => String(v).trim() !== '');
    box.innerHTML = `<div class="empty">${typed ? `Completa alto, ancho y largo (mínimo ${MIN_DIM} cm).` : 'Ingresa alto, ancho y largo para ver el resultado.'}</div>`;
    $('sumbar').hidden = true; draw3D(null); $('v3dCap').textContent = ''; return;
  }
  const o = R.opt, pal = R.pal;
  if(!o || !o.units || (R.kit && !R.m)){
    box.innerHTML = `<div class="empty"><b>No entra en ninguna parihuela</b><br>Revisa las medidas, otra parihuela o el tipo de armado.</div>`;
    $('sumbar').hidden = true; draw3D(null); $('v3dCap').textContent = ''; return;
  }
  R.L = logistics();
  const chips = [R.edited ? '<span class="chip">✎ editado a mano</span>' : '', o.rack ? rackChip(o.rack) : '', o.usesExcess ? `<span class="chip warn">⚠ sobresale ${fmt(o.excessMax)} cm</span>` : '', chipsFrom(R.L), p.fragile ? `<span class="chip">frágil · máx. ${p.maxStack} encima</span>` : ''].join('');
  if(R.kit){
    const m = R.m, parts = kitParts(p);
    box.innerHTML = `<div class="big"><b>${m.n}</b><span>juego${m.n > 1 ? 's' : ''} por parihuela</span></div>
      <div class="line">${o.blocks.map(b => `${esc(b.name)}: ${b.units}`).join(' · ')}</div>
      <div class="sub">${parts.length} bultos por juego · parihuela ${esc(pal.name)} ${fmt(pal.L, 0)}×${fmt(pal.W, 0)} · ${esc(STRATS[UI.mode].short)}</div>
      <div class="facts"><div><small>Parihuelas</small><b>${p.hasQty ? o.palletsNeeded : '—'}</b></div><div><small>Alto total</small><b>${fmt(o.totalH, 0)} cm</b></div><div><small>Peso</small><b>${parts.every(x => x.kg > 0) ? fmt(o.weight, 0) + ' kg' : '—'}</b></div><div><small>Manipulación</small><b>${crewFact()}</b></div></div>
      ${p.hasQty ? `<div class="line">Para ${fmt(p.qty, 0)} juegos: ${o.palletsNeeded} parihuela${o.palletsNeeded > 1 ? 's' : ''}${isFinite(R.K.sepTotal) ? ` (por bulto separado serían ${R.K.sepTotal})` : ''}</div>` : '<div class="sub">Pon la cantidad para saber cuántas parihuelas necesitas.</div>'}
      <div class="chips">${chips}</div>
      <button class="btn sm copy" type="button" data-copy>⧉ Copiar ficha</button>`;
    setSum(`<b>${m.n}</b> juegos/parihuela${p.hasQty ? ` · <b>${o.palletsNeeded}</b> parih.` : ''}`, `${parts.length} bultos · ${fmt(o.totalH, 0)} cm de alto`);
  } else {
    box.innerHTML = `<div class="big"><b>${o.units}</b><span>und por parihuela</span></div>
      <div class="line">Base: ${baseTxt(o)}</div>
      <div class="sub">Parihuela ${esc(pal.name)} ${fmt(pal.L, 0)}×${fmt(pal.W, 0)} · ${esc(o.label.toLowerCase())} · ${R.edited ? `base ${esc(STRATS[UI.mode].short)}: ${R.base.units} und (${o.units - R.base.units >= 0 ? '+' : ''}${o.units - R.base.units})` : esc(STRATS[UI.mode].short)}</div>
      <div class="facts"><div><small>Parihuelas</small><b>${p.hasQty ? o.palletsNeeded : '—'}</b></div><div><small>Alto total</small><b>${fmt(o.totalH, 0)} cm</b></div><div><small>Peso</small><b>${p.kg > 0 ? fmt(o.weight, 0) + ' kg' : '—'}</b></div><div><small>Manipulación</small><b>${crewFact()}</b></div></div>
      ${p.hasQty ? `<div class="line">Para ${fmt(p.qty, 0)} und: ${lastTxt(p, o)}</div>` : '<div class="sub">Pon la cantidad para saber cuántas parihuelas necesitas.</div>'}
      <div class="chips">${chips}</div>
      <button class="btn sm copy" type="button" data-copy>⧉ Copiar ficha</button>`;
    setSum(`<b>${o.units}</b> und/parihuela${p.hasQty ? ` · <b>${o.palletsNeeded}</b> parih.` : ''}`, `${baseTxt(o)} · ${fmt(o.totalH, 0)} cm`);
  }
  $('v3dCap').textContent = R.kit ? `${R.m.n} juegos · cada color es un bulto` : `${o.units} cajas`;
  if(!T.ok && !T.loading && !T.tried){ T.tried = true; enable3D().then(() => { $('zoomBox').hidden = !T.ok; }); }
  draw3D({ pal, opt:o });
}
function crewFact(){ const c = crew(heaviestPart().kg); return c ? (c.equip ? 'equipo' : c.n === 1 ? '1 pers.' : c.n + ' pers.') : '—'; }
const plain = h => new DOMParser().parseFromString(String(h), 'text/html').body.textContent;
/* Ficha en texto plano para pegar en WhatsApp o Excel. No se guarda nada. */
function buildFicha(){
  const p = R.p, o = R.opt, pal = R.pal, L = R.L || logistics(), hv = heaviestPart(), c = crew(hv.kg);
  const parts = R.kit ? kitParts(p) : null, dims = x => `${fmt(x.H)}×${fmt(x.W)}×${fmt(x.L)} cm`;
  const out = [`PALETIZADO${P.sku && P.sku.trim() ? ' · ' + P.sku.trim() : ''}`];
  if(R.kit) parts.forEach(x => out.push(`${x.name}: ${dims(x)} · ${x.kg > 0 ? fmt(x.kg) + ' kg' : 'sin peso'} · ×${x.q}`));
  else out.push(`Caja (al×an×la): ${dims(p)} · ${p.kg > 0 ? fmt(p.kg) + ' kg' : 'sin peso'}`);
  out.push(`Armado: ${R.edited ? 'editado a mano (base ' + STRATS[UI.edit.mode].short + ')' : STRATS[UI.mode].short} · ${pal.name} ${fmt(pal.L, 0)}×${fmt(pal.W, 0)}`);
  out.push(R.kit ? `${R.m.n} juegos por parihuela (${o.blocks.map(b => `${b.name}: ${b.units}`).join(', ')})` : `${o.units} und por parihuela · ${baseTxt(o)}`);
  out.push(`Alto total ${fmt(o.totalH, 0)} cm · peso bruto ${o.weight > pal.tare ? fmt(o.weight, 0) + ' kg' : '—'} (máx. ${fmt(palKg(pal), 0)} kg)`);
  if(p.hasQty) out.push(`Cantidad ${fmt(p.qty, 0)} ${R.kit ? 'juegos' : 'und'} → ${o.palletsNeeded} parihuela${o.palletsNeeded > 1 ? 's' : ''}${R.kit ? '' : ' (' + lastTxt(p, o) + ')'}`);
  if(c) out.push(`Manipulación: ${c.txt}${c.n > 1 && !c.equip ? ` (≈${fmt(c.each, 0)} kg c/u)` : ''}`);
  out.push(`Rack: ${o.rack.status === 'ok' ? `entra ✓ ${o.rack.perBay} por hueco` : o.rack.status === 'warn' ? 'al límite' : 'NO entra'}`);
  const al = L.checks.filter(x => x.st === 'bad' || x.st === 'warn').sort((x, y) => ST_RANK[y.st] - ST_RANK[x.st]);
  out.push(al.length ? 'Alertas:' : 'Sin alertas.');
  al.forEach(x => out.push(`${x.st === 'bad' ? '✕' : '⚠'} ${plain(x.t)}`));
  return out.join('\n');
}
function copyFicha(){
  const txt = buildFicha();
  copyText('Ficha para copiar', txt, 'Ficha copiada: pégala en WhatsApp o Excel');
}
function rackChip(r){ return r.status === 'ok' ? `<span class="chip ok">Rack ✓ ${r.perBay} por hueco</span>` : r.status === 'warn' ? '<span class="chip warn">⚠ rack al límite</span>' : '<span class="chip bad">✕ no entra en el rack</span>'; }
function setSum(main, sub){ $('sumTxt').innerHTML = `${main}<small>${esc(sub)}</small>`; $('sumbar').hidden = UI.sec !== 'calc'; }

/* ================== PERSONAS PARA MOVER UN BULTO ==================
   Referencia R.M. 375-2008-TR: 25 kg por persona. Más de 100 kg o más de 4 personas: solo con equipo. */
function crew(kgv){
  if(!(kgv > 0)) return null;
  const n = Math.max(1, Math.ceil(kgv / REFS.manual.general)), equip = kgv > 100 || n > 4;
  return { n, equip, txt: equip ? 'solo con equipo' : n === 1 ? '1 persona' : `${n} personas`, each: kgv / n };
}
function heaviestPart(){ const parts = R.kit ? kitParts(R.p) : [{ name:'Caja', kg:R.p.kg }]; return parts.reduce((a, x) => (x.kg || 0) > (a.kg || 0) ? x : a, parts[0]); }

/* ================== VALIDACIÓN LOGÍSTICA ================== */
const ST_RANK = { ok:0, info:0, warn:1, bad:2 };
const worst = list => list.reduce((w, c) => ST_RANK[c.st] > ST_RANK[w] ? c.st : w, 'ok');
const m3 = v => isFinite(v) ? `${fmt(v, v < 1 ? 3 : 2)} m³` : '—';
const kg = v => v > 0 ? `${fmt(v, v < 100 ? 1 : 0)} kg` : '—';
const STAGES = [['ingreso','Ingreso y recepción'],['paletizado','Paletizado'],['almacen','Almacenaje en rack'],['despacho','Despacho al cliente']];

/* Parihuela de referencia (ISO 6780 / EPAL / GMA) con la misma medida, en cualquier sentido, ±3 cm. */
function stdPallet(pal){
  const near = (a, b) => Math.abs(a - b) <= 3;
  return REFS.pallets.find(r => (near(r.L, pal.L) && near(r.W, pal.W)) || (near(r.L, pal.W) && near(r.W, pal.L))) || null;
}
function areaUse(o, pal){
  const rects = o.blocks ? o.blocks[0].rects : o.rects;
  if(!rects || !rects.length) return NaN;
  return rects.reduce((s, r) => s + r.w * r.d, 0) / (mm(pal.L) * mm(pal.W));
}
function logistics(){
  const p = R.p, o = R.opt, pal = R.pal, st = S.settings, rk = o.rack;
  const parts = R.kit ? kitParts(p) : [{ name:'Caja', H:p.H, W:p.W, L:p.L, kg:p.kg, q:1 }];
  const uName = R.kit ? 'juego' : 'caja', uPl = R.kit ? 'juegos' : 'und';
  const perPal = R.kit ? R.m.n : o.units;
  const volUnit = parts.reduce((s, x) => s + x.L * x.W * x.H * x.q, 0) / 1e6;
  const hasKg = parts.every(x => x.kg > 0);
  const kgUnit = hasKg ? parts.reduce((s, x) => s + x.kg * x.q, 0) : 0;
  const heavy = parts.reduce((a, x) => (x.kg || 0) > (a.kg || 0) ? x : a, parts[0]);
  const bigSide = Math.max(...parts.map(x => Math.max(x.L, x.W, x.H)));
  const bigFace = Math.max(...parts.map(x => [x.L, x.W, x.H].sort((m, n) => n - m)[1]));   // 2.º lado mayor: la cara supera 60×60 si este pasa 60
  const dens = hasKg ? kgUnit / volUnit : NaN;
  const net = hasKg ? o.weight - pal.tare : 0, gross = hasKg ? o.weight : 0;
  const envL = Math.max(pal.L, o.footprint[0] || 0), envW = Math.max(pal.W, o.footprint[1] || 0);
  const palVol = envL * envW * o.totalH / 1e6, loadVol = perPal * volUnit;
  const cube = loadVol / (pal.L * pal.W * Math.max(1, pal.maxH - pal.H) / 1e6);
  const area = areaUse(o, pal);
  const cap = palKg(pal), rackCap = rackKgOn() && cap < pal.maxKg, capName = rackCap ? 'límite en rack sin travesaños' : 'capacidad de la parihuela';
  const capPct = cap > 0 && hasKg ? gross / cap : NaN;
  const n = p.hasQty ? o.palletsNeeded : 0, bays = n && rk.perBay ? Math.ceil(n / rk.perBay) : 0;
  const totVol = p.hasQty ? p.qty * volUnit : NaN, totKg = p.hasQty && hasKg ? p.qty * kgUnit + n * pal.tare : NaN;
  const sp = stdPallet(pal), cw = crew(heavy.kg);
  const C = [], add = (stage, st, t, d, src, chip) => C.push({ stage, st, t, d, src, chip });
  const M = REFS.manual;

  /* 1 · Ingreso */
  if(!hasKg) add('ingreso', 'warn', 'Falta el peso', `Sin peso no se valida la carga de la parihuela, la ergonomía ni el flete.${R.kit ? ' Completa el peso de todos los bultos.' : ''}`, 'interno', 'sin peso');
  else {
    const hk = heavy.kg, unit = R.kit ? `bulto (${esc(heavy.name)})` : 'caja';
    if(cw.equip) add('ingreso', 'bad', `${fmt(hk)} kg por ${unit}: solo con equipo`, `Repartido a ${M.general} kg por persona harían falta ${cw.n}: más de 4 personas o más de 100 kg ya no se mueve a mano. Usa montacargas, apilador o traspaleta.`, 'rm375', `✕ ${fmt(hk)} kg: solo con equipo`);
    else if(cw.n > 1) add('ingreso', 'warn', `${fmt(hk)} kg por ${unit}: ${cw.n} personas`, `Supera los ${M.general} kg de referencia por persona: levantar entre ${cw.n} (≈${fmt(cw.each, 0)} kg cada uno), coordinado, o con ayuda mecánica.`, 'rm375', `👥 ${cw.n} personas por bulto`);
    else if(hk > M.protegido) add('ingreso', 'warn', `${fmt(hk)} kg por ${unit}: 1 persona (varón)`, `Entre ${M.protegido} y ${M.general} kg: manual para varones. Para mujeres y adolescentes la referencia es ${M.protegido} kg.`, 'rm375');
    else add('ingreso', 'ok', `${fmt(hk)} kg por ${unit}: 1 persona`, `Dentro de los ${M.protegido} kg de mayor protección: la puede mover cualquier trabajador.`, 'rm375');
  }
  if(bigFace > M.lado) add('ingreso', 'warn', `Cara mayor a ${M.lado}×${M.lado} cm: carga voluminosa`, `Dos lados pasan los ${M.lado} cm. La norma pide reducir estas cargas o moverlas entre dos o con equipo; cuida la visibilidad al cargarla.`, 'rm375', '⚠ caja voluminosa');
  else add('ingreso', 'ok', `Lado mayor ${fmt(bigSide)} cm`, `Ninguna cara pasa ${M.lado}×${M.lado} cm, el tamaño que la norma pide no superar al mover a mano.`, 'rm375');

  /* 2 · Paletizado */
  if(hasKg){
    const s = capPct > 1 ? 'bad' : capPct >= 0.9 ? 'warn' : 'ok';
    add('paletizado', s, `Peso bruto ${kg(gross)} de ${kg(cap)} (${pct(capPct)})`, `${s === 'ok' ? 'Dentro del' : s === 'warn' ? 'Al límite del' : 'Supera el'} ${capName}${rackCap ? ` (la parihuela admite ${kg(pal.maxKg)} en piso)` : ''}.${s === 'warn' ? ' Revisa el estado de la parihuela y reparte la carga en toda la superficie.' : s === 'bad' ? ' Baja capas o usa otra parihuela.' : ''}`, rackCap ? 'iso8611' : 'interno', s === 'ok' ? '' : `${s === 'bad' ? '✕' : '⚠'} carga ${pct(capPct)}`);
  }
  if(sp){
    let s = 'ok', d = `Referencia ${sp.name}: ${fmt(sp.swl, 0)} kg de carga segura repartida.`;
    if(hasKg && net > sp.swl){ s = 'bad'; d = `La carga supera los ${fmt(sp.swl, 0)} kg de referencia de una ${sp.name}.`; }
    else if(hasKg && sp.uneven && net > sp.uneven){ s = 'warn'; d = `Pasa los ${fmt(sp.uneven, 0)} kg permitidos si la carga no está repartida: debe cubrir toda la superficie de forma pareja.`; }
    if(pal.maxKg > sp.swl){ s = s === 'bad' ? 'bad' : 'warn'; d += ` La capacidad configurada (${fmt(pal.maxKg, 0)} kg) es mayor que la de referencia.`; }
    add('paletizado', s, `Medida estándar ${fmt(pal.L, 0)}×${fmt(pal.W, 0)} (${sp.name})`, d, sp.src, s === 'ok' ? '' : '⚠ capacidad de referencia');
  }
  const cs = cube >= 0.75 ? 'ok' : cube >= 0.5 ? 'info' : 'warn';
  add('paletizado', cs, `Aprovechamiento del volumen ${pct(cube)}`, cs === 'ok' ? 'Buen uso del espacio útil de la parihuela.' : cs === 'info' ? 'Uso medio: compara con otra parihuela o tipo de armado.' : 'Mucho aire: prueba otra parihuela, otra posición de la caja o “Máxima cantidad”.', 'interno', cs === 'warn' ? `⚠ volumen ${pct(cube)}` : '');
  if(o.edited && o.totalH > pal.maxH + 1e-6) add('paletizado', o.totalH > st.rackH + 1e-6 ? 'bad' : 'warn', `Alto ${fmt(o.totalH, 0)} cm: pasa el máximo de la parihuela (${fmt(pal.maxH, 0)} cm)`, 'El armado editado sube más de lo configurado: más inestable y riesgo con la viga del rack.', 'interno', '⚠ alto sobre el máximo');
  if(o.edited && p.fragile && o.layers > p.maxStack + 1) add('paletizado', 'bad', `Frágil: ${o.layers - 1} cajas encima`, `La caja de abajo admite máx. ${p.maxStack} encima.`, 'interno', '✕ frágil sobrecargada');
  if(o.usesExcess) add('paletizado', o.edited && o.excessMax > pal.extra + 1e-6 ? 'bad' : 'warn', `Sobresale ${fmt(o.excessMax)} cm`, 'La carga que sobresale se golpea con el montacargas y en el rack: protege las esquinas.', 'interno');

  /* 3 · Almacenaje */
  add('almacen', rk.status, rk.status === 'ok' ? `Entra en el rack: ${rk.perBay} por hueco` : rk.status === 'warn' ? 'Rack al límite' : 'No entra en el rack', `${esc(rackTxt(rk))}. Hueco ${fmt(st.rackL, 0)} × ${fmt(st.rackD, 0)}–${fmt(st.rackDMax, 0)} × ${fmt(st.rackH, 0)} cm.`, 'interno');
  if(p.fragile) add('almacen', 'warn', 'Frágil: no apilar en piso', 'Guárdala solo en rack o en una sola altura sobre el piso.', 'interno');
  else if(sp && hasKg){
    const lv = 1 + Math.floor(sp.stack / gross);
    add('almacen', 'info', `Apilado en piso: hasta ${lv} niveles por peso`, `La parihuela de abajo soporta máx. ${fmt(sp.stack, 0)} kg encima en piso firme y parejo. La resistencia de la caja puede limitar antes: verifica que no se aplaste.`, sp.src);
  }

  /* 4 · Despacho */
  if(cw){
    const st = cw.n === 1 ? 'ok' : 'bad';
    add('despacho', st, cw.n === 1 ? 'Picking: 1 auxiliar puede solo' : cw.equip ? 'Picking: solo con equipo' : 'Picking: 1 auxiliar no puede solo', cw.n === 1 ? `Bulto de ${kg(heavy.kg)}: lo mueve una persona al armar el pedido.` : cw.equip ? `Bulto de ${kg(heavy.kg)}: despachar moviendo la parihuela completa o con equipo, no a mano.` : `Bulto de ${kg(heavy.kg)}: necesita ${cw.n} personas. Programa apoyo en picking o despacha la parihuela completa para no retrasar el pedido.`, 'rm375', st === 'ok' ? '' : cw.equip ? '✕ picking con equipo' : `✕ picking: ${cw.n} personas`);
  }

  /* Datos por etapa (tabla clave: valor) */
  const rows = {
    ingreso: [
      [`Medidas (al × an × la)`, R.kit ? `${parts.length} bultos` : `${fmt(p.H)} × ${fmt(p.W)} × ${fmt(p.L)} cm`],
      [`Volumen por ${uName}`, m3(volUnit)],
      [`Peso por ${uName}`, kg(kgUnit)],
      ['Bulto más pesado', hasKg ? `${R.kit ? esc(heavy.name) + ' · ' : ''}${kg(heavy.kg)}` : '—'],
      ['Lado mayor', `${fmt(bigSide)} cm`],
      ['Densidad', hasKg ? `${fmt(dens, 0)} kg/m³` : '—'],
      ['Personas para moverlo', cw ? (cw.equip ? 'solo con equipo' : `${cw.txt}${cw.n > 1 ? ` (≈${fmt(cw.each, 0)} kg c/u)` : ''}`) : '—'],
      ['Posiciones permitidas', ['Como se midió', p.allowW ? 'de costado' : '', p.allowL ? 'de punta' : ''].filter(Boolean).join(' · ')]
    ],
    paletizado: [
      ['Parihuela', `${esc(pal.name)} ${fmt(pal.L, 0)} × ${fmt(pal.W, 0)} × ${fmt(pal.H)} cm`],
      ['Armado', R.kit ? `${o.blocks.length} bloques` : esc(shortBase(o))],
      [`${R.kit ? 'Juegos' : 'Unidades'} por parihuela`, `${perPal}`],
      ['Alto de carga / total', `${fmt(o.loadH, 0)} / ${fmt(o.totalH, 0)} cm`],
      ['Peso neto / bruto', hasKg ? `${kg(net)} / ${kg(gross)}` : '—'],
      ['Capacidad usada (bruto)', hasKg ? `${pct(capPct)} de ${kg(cap)}` : '—'],
      ['Límite en rack sin travesaños', rackKgOn() ? kg(S.settings.rackKg) : 'no aplica (con travesaños)'],
      ['Volumen de la carga', m3(loadVol)],
      ['Aprovechamiento área / volumen', `${isFinite(area) ? pct(Math.min(1, area)) : '—'} / ${pct(cube)}`],
      ['Densidad de la parihuela', hasKg ? `${fmt(gross / palVol, 0)} kg/m³` : '—']
    ],
    almacen: [
      ['Hueco de rack', `${fmt(st.rackL, 0)} × ${fmt(st.rackD, 0)}–${fmt(st.rackDMax, 0)} × ${fmt(st.rackH, 0)} cm`],
      ['Frente × fondo de la carga', `${fmt(rk.front)} × ${fmt(rk.depth)} cm`],
      ['Alto total vs rack', `${fmt(o.totalH, 0)} / ${fmt(st.rackH, 0)} cm`],
      ['Parihuelas por hueco', rk.perBay ? `${rk.perBay}` : 'no entra'],
      ['Cantidad del pedido', p.hasQty ? `${fmt(p.qty, 0)} ${uPl}` : '—'],
      ['Parihuelas / huecos', p.hasQty ? `${n} / ${bays || '—'}` : '—'],
      ['Volumen / peso del pedido', p.hasQty ? `${m3(totVol)} / ${hasKg ? kg(totKg) : '—'}` : '—']
    ],
    despacho: [
      ['Bajada a picking', 'parihuela completa a nivel 1 (trilateral)'],
      [`${R.kit ? 'Bultos' : 'Cajas'} por parihuela`, `${R.kit ? perPal * parts.reduce((t, x) => t + x.q, 0) : perPal}`],
      ['Peso del bulto más pesado', hasKg ? kg(heavy.kg) : '—'],
      ['Personas en picking', cw ? cw.txt : '—'],
      ['Volumen exterior de la parihuela', m3(palVol)]
    ]
  };

  const capSt = !hasKg ? 'warn' : capPct > 1 ? 'bad' : capPct >= 0.9 ? 'warn' : 'ok';
  const ergo = C.find(c => c.src === 'rm375' && c.stage === 'ingreso' && /kg/.test(c.t));
  const kpis = [
    [R.kit ? 'Juegos por parihuela' : 'Und por parihuela', `${perPal}`, R.kit ? `${parts.length} bultos por juego` : esc(baseTxt(o)), 'info'],
    ['Parihuelas', p.hasQty ? `${n}` : '—', p.hasQty ? `${bays || '—'} hueco${bays === 1 ? '' : 's'} de rack` : 'ingresa la cantidad', 'info'],
    ['Alto total', `${fmt(o.totalH, 0)} cm`, `rack ${fmt(st.rackH, 0)} cm`, rk.hStatus],
    ['Peso bruto', hasKg ? kg(gross) : '—', hasKg ? `${pct(capPct)} de ${kg(cap)}${rackCap ? ' (rack)' : ''}` : 'falta el peso', capSt],
    ['Volumen usado', pct(cube), `${m3(loadVol)} de carga`, cs],
    [R.kit ? 'Bulto más pesado' : 'Peso por caja', hasKg ? kg(heavy.kg) : '—', cw ? (cw.equip ? 'solo con equipo' : cw.txt + ' para moverlo') : 'falta el peso', ergo ? ergo.st : 'warn'],
    [`Volumen por ${uName}`, m3(volUnit), p.hasQty ? `pedido ${m3(totVol)}` : `densidad ${hasKg ? fmt(dens, 0) + ' kg/m³' : '—'}`, 'info'],
    ['Rack', rk.status === 'ok' ? 'Entra ✓' : rk.status === 'warn' ? 'Al límite' : 'No entra', rk.perBay ? `${rk.perBay} por hueco · fondo ${fmt(rk.depth, 0)} cm` : 'revisa medidas', rk.status]
  ];
  return { checks:C, rows, kpis, verdict: worst(C) };
}
function chipsFrom(L){
  return L.checks.filter(c => c.chip && (c.st === 'warn' || c.st === 'bad')).slice(0, 3).map(c => `<span class="chip ${c.st}">${esc(c.chip)}</span>`).join('');
}
function renderReport(L){
  const bad = L.checks.filter(c => c.st === 'bad').length, warn = L.checks.filter(c => c.st === 'warn').length;
  const v = L.verdict, msg = v === 'ok' ? 'Todo dentro de norma' : v === 'warn' ? `${warn} alerta${warn > 1 ? 's' : ''} por revisar` : `${bad} punto${bad > 1 ? 's' : ''} no cumple${bad > 1 ? 'n' : ''}`;
  const sub = v === 'ok' ? 'Puedes armar así.' : v === 'warn' ? 'Se puede armar con las precauciones indicadas.' : 'Corrígelo antes de armar.';
  $('verdict').innerHTML = `<div class="verdict ${v}"><i></i><div>${msg}<br><span>${sub}</span></div></div>`;
  $('sumCap').textContent = `${R.pal.name} · ${STRATS[UI.mode].short}`;
  $('kpis').innerHTML = L.kpis.map(([t, val, s, cls]) => `<div class="kpi ${cls}"><small>${esc(t)}</small><b>${val}</b><span>${s}</span></div>`).join('');
  const order = Object.fromEntries(STAGES.map(([k], i) => [k, i]));
  const list = [...L.checks].sort((a, b) => ST_RANK[b.st] - ST_RANK[a.st] || order[a.stage] - order[b.stage]);
  $('checks').innerHTML = list.map(c => `<li><span class="st ${c.st}"></span><div><b>${c.t}</b><p>${c.d}</p></div><button type="button" class="src" data-src="${c.src}">${esc(SRC_TAG[c.src])}</button></li>`).join('');
  $('flow').innerHTML = STAGES.map(([k, t], i) => {
    const cs = L.checks.filter(c => c.stage === k), w = worst(cs);
    return `<details class="stage"${i === 0 ? ' open' : ''}><summary><span class="step">${i + 1}</span>${t}<span class="cnt"><span class="st ${w}" title="${w === 'ok' ? 'sin alertas' : 'con alertas'}"></span></span></summary><div class="body"><table class="kv">${L.rows[k].map(([a, b]) => `<tr><th>${a}</th><td>${b}</td></tr>`).join('')}</table></div></details>`;
  }).join('');
}
/* ================== REPORTE (texto para copiar y CSV para Excel) ================== */
function reportData(){
  const L = R.L || logistics(), p = R.p, pal = R.pal;
  const head = [['SKU / descripción', P.sku && P.sku.trim() ? P.sku.trim() : '—'], ['Fecha', new Date().toLocaleString('es-PE')],
    ['Tipo de armado', R.edited ? `editado a mano (base ${STRATS[UI.edit.mode].short})` : STRATS[UI.mode].short], ['Parihuela', `${pal.name} ${fmt(pal.L, 0)}×${fmt(pal.W, 0)}`],
    ['Resultado', L.verdict === 'ok' ? 'Todo dentro de norma' : L.verdict === 'warn' ? 'Con alertas por revisar' : 'Hay puntos que no cumplen']];
  const kpis = L.kpis.map(([t, v, sub]) => [plain(t), plain(v), plain(sub)]);
  const stages = STAGES.map(([k, t]) => ({ t, rows: L.rows[k].map(([a, b]) => [plain(a), plain(b)]) }));
  const alerts = L.checks.filter(x => x.st === 'bad' || x.st === 'warn').sort((x, y) => ST_RANK[y.st] - ST_RANK[x.st]).map(x => [x.st === 'bad' ? 'No cumple' : 'Alerta', plain(x.t), plain(x.d)]);
  return { head, kpis, stages, alerts };
}
function reportText(){
  const d = reportData(), out = ['REPORTE DE PALETIZADO', ...d.head.map(([a, b]) => `${a}: ${b}`), '', 'RESUMEN', ...d.kpis.map(([t, v, s]) => `• ${t}: ${v} · ${s}`)];
  d.stages.forEach((st, i) => { out.push('', `${i + 1}. ${st.t.toUpperCase()}`); st.rows.forEach(([a, b]) => out.push(`• ${a}: ${b}`)); });
  out.push('', 'ALERTAS'); if(!d.alerts.length) out.push('Sin alertas.');
  d.alerts.forEach(([st, t]) => out.push(`${st === 'No cumple' ? '✕' : '⚠'} ${t}`));
  return out.join('\n');
}
function reportCSV(){
  const d = reportData(), q = v => `"${String(v).replace(/"/g, '""')}"`, rows = [['Sección', 'Dato', 'Valor', 'Detalle']];
  d.head.forEach(([a, b]) => rows.push(['General', a, b, '']));
  d.kpis.forEach(([t, v, s]) => rows.push(['Resumen', t, v, s]));
  d.stages.forEach(st => st.rows.forEach(([a, b]) => rows.push([st.t, a, b, ''])));
  d.alerts.forEach(([st, t, det]) => rows.push(['Alertas', st, t, det]));
  return '\uFEFF' + rows.map(r => r.map(q).join(';')).join('\r\n');   // ; y BOM: Excel en español lo abre en columnas y con tildes
}
function showCopyBox(title, txt){ $('copyTitle').textContent = title; $('copyTxt').value = txt; $('copyBox').hidden = false; $('copyTxt').focus(); $('copyTxt').select(); $('copyBox').scrollIntoView({ behavior:'smooth', block:'center' }); }
function copyText(title, txt, okMsg){
  try { navigator.clipboard.writeText(txt).then(() => { $('copyBox').hidden = true; toast(okMsg); }, () => showCopyBox(title, txt)); } catch(e){ showCopyBox(title, txt); }
}
let DL = null;
async function downloadCSV(){
  const name = `reporte-paletizado-${(P.sku || 'producto').trim().replace(/[^\w-]+/g, '_').slice(0, 40) || 'producto'}.csv`;
  try {
    if(DL === null) DL = window.claude && window.claude.use ? await window.claude.use('downloads') : false;
    if(!DL){   // fuera de Claude (GitHub Pages o archivo local): descarga directa del navegador
      try {
        const url = URL.createObjectURL(new Blob([reportCSV()], { type:'text/csv;charset=utf-8' })), a = document.createElement('a');
        a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 2000);
      } catch(e){ showCopyBox('Reporte (CSV)', reportCSV()); toast('Descarga no disponible aquí: copia el texto'); }
      return;
    }
    await DL.save({ filename:name, data:reportCSV() });
  } catch(e){ toast('No se descargó el reporte'); }
}
function renderSources(){
  $('srcs').innerHTML = Object.entries(SOURCES).map(([k, s]) => `<li id="src-${k}">${s.u ? `<a href="${esc(s.u)}" target="_blank" rel="noopener noreferrer">${esc(s.t)}</a>` : `<b>${esc(s.t)}</b>`}<small>${esc(s.d)}</small></li>`).join('');
}

/* ================== 2. POR QUÉ ================== */
function notesFor(){
  const p = R.p, o = R.opt, pal = R.pal, out = [];
  const N = (html, cls='') => out.push(`<div class="note ${cls}">${html}</div>`);
  N(`<b>${esc(STRATS[UI.mode].name)}:</b> ${esc(STRATS[UI.mode].desc)}`);
  if(R.kit){
    const m = R.m;
    N(`Orden de armado, de abajo hacia arriba: ${o.blocks.map((b, j) => `<b>${j + 1}. ${esc(b.name)}</b> ${b.units} und en ${b.layers} capa${b.layers > 1 ? 's' : ''} de ${b.perLayer}${b.last < b.perLayer ? ` (última con ${b.last})` : ''}`).join(' → ')}. Lo más pesado y grande va abajo; etiqueta cada bulto con “1/${kitParts(p).length}, 2/${kitParts(p).length}…” y el número de juego.`);
    if(o.blocks.some(b => b.last < b.perLayer)) N('<b>⚠ Capas incompletas:</b> rellena hacia el centro y pon una lámina de cartón antes del siguiente bloque.', 'warn');
    const K = R.K, sep = K.parts.map(x => x.best ? `${esc(x.name)}: ${x.best.best.units} und/parih. → ${x.best.best.palletsNeeded}` : `${esc(x.name)}: no entra`).join(' · ');
    N(`Si armas cada bulto por separado: ${sep}${isFinite(K.sepTotal) ? ` · total ${K.sepTotal} parihuelas` : ''}.${isFinite(K.sepTotal) ? (o.palletsNeeded < K.sepTotal ? ' Conviene <b>por juego</b>: menos parihuelas y cada una sale lista para despachar.' : o.palletsNeeded > K.sepTotal ? ' Conviene <b>por bulto</b> para almacenar; arma por juego al despachar.' : ' Ambas usan las mismas parihuelas; por juego facilita el despacho.') : ''}`);
    const noKg = kitParts(p).filter(x => !(x.kg > 0)).map(x => x.name);
    if(noKg.length) N(`<b>⚠ Falta el peso de:</b> ${esc(noKg.join(', '))}. Sin peso no se limita por carga.`, 'warn');
    out.push(rackAlert(o.rack));
    return out.join('');
  }
  const an = R.an, ev = R.ev;
  if(R.edited){ const E = UI.edit, d = o.units - R.base.units;
    N(`<b>Armado editado a mano:</b> ${o.perLayer} por capa${E.orig ? ' (patrón calculado)' : ` (${E.cols} columnas × ${E.rows} filas)`} × ${o.layers} capa${o.layers > 1 ? 's' : ''}, caja ${esc(o.label.replace('Editado · ', ''))}. “${esc(STRATS[E.mode].short)}” daba ${R.base.units} und; ahora ${o.units} (${d >= 0 ? '+' : ''}${d}). Las alertas de abajo validan este armado.`, editAlerts(p, pal, o).some(x => x[0] === 'bad') ? 'bad' : ''); }
  N(`${o.struct ? `${o.ti} columnas de hasta ${o.hi} cajas.` : o.blocks ? `${o.blocks.map(b => `${b.perLayer}×${b.layers}`).join(' + ')} (base + relleno).` : `Ti×Hi = ${o.ti}×${o.hi}: ${o.ti} cajas por capa y ${o.hi} capas.`} El límite lo pone ${LIMIT_TXT[o.limit] || 'la medida de la parihuela'}.`);
  if(an.best && (an.best.pallet.id !== pal.id || an.best.best.vkey !== o.vkey)) N(`Para este tipo de armado conviene la parihuela <b>${esc(an.best.pallet.name)}</b> con ${an.best.best.units} und.`);
  if(UI.mode !== 'max'){ const mx = analyse(p, 'max').best; if(mx && mx.best.units > o.units) N(`En “Máxima cantidad” entrarían ${mx.best.units} und (${mx.best.units - o.units} más), pero ${mx.best.usesExcess ? 'con carga que sobresale' : mx.best.key === 'M' || mx.best.key === 'V' ? 'mezclando cajas paradas y echadas' : 'con capa incompleta o al límite de alto y peso'}.`); }
  const n = o.palletsNeeded, rest = p.qty % o.units;
  if(p.hasQty && n > 1 && rest && rest < o.units * 0.5 && o.perLayer){ const each = Math.ceil(p.qty / n), lay = Math.ceil(each / o.perLayer);
    N(`Reparto parejo: en vez de ${n - 1} llenas + 1 con ${rest} und, arma ${n} parihuelas de ≈${each} und (${lay} capa${lay > 1 ? 's' : ''}). Mismo número de parihuelas, más bajas y sin una casi vacía.`); }
  if(o.free) N(`Armado mixto para llenar al máximo: ${o.struct.cols} columnas en ${o.struct.strips} franjas (${o.struct.mix}). Las columnas no llegan todas al mismo alto: arma cada franja completa, deja las más altas al centro y asegura con stretch film y esquineros.`);
  else if(o.topUp) N(`Relleno superior: sobre ${o.blocks[0].layers} capa${o.blocks[0].layers > 1 ? 's' : ''} de ${o.blocks[0].perLayer} van ${o.topUp.layers} capa${o.topUp.layers > 1 ? 's' : ''} con la caja ${String(o.topUp.label).toLowerCase()} (${o.topUp.add} und más). Pon una lámina de cartón entre ambos bloques.`);
  else if(o.struct) N(`Bloque parejo: ${o.struct.cols} columnas en ${o.struct.strips} franja${o.struct.strips > 1 ? 's' : ''} (${o.struct.mix}). Tope plano${o.struct.flat > 0.05 ? ` (diferencia máx. ${fmt(o.struct.flat)} cm)` : ''}, filas y columnas completas y lados al ras.`);
  else N(o.mixed ? 'Patrón trabado: la capa par se arma girada 180° respecto a la impar, así las cajas se amarran entre capas.' : 'Patrón en columna: cajas alineadas de capa a capa, con la mayor resistencia a compresión. Asegúralo con stretch film y esquineros.');
  if(p.fragile && o.mixed) N('Producto frágil con patrón trabado: las esquinas no apoyan sobre esquinas. Usa separadores de cartón entre capas.');
  if(['W','L'].includes(o.key)) N(`La caja va <b>${esc(o.label.toLowerCase())}</b>. Si el producto no lo permite, quítalo en “Posiciones permitidas”.`);
  if(!(p.kg > 0)) N('<b>⚠ Sin peso:</b> el cálculo no limita por carga ni da el peso de la parihuela.', 'warn');
  out.push(rackAlert(o.rack));
  if(o.usesExcess) out.push(excessAlert(o, pal, ev));
  return out.join('');
}
function renderInfo(){
  const ok = !R.invalid && R.opt && R.opt.units && (!R.kit || R.m);
  $('infoEmpty').hidden = ok; ['cSum','cChecks','cNotes','cTops','cFlow','cModes','cPal','cOri'].forEach(id => $(id).hidden = !ok);
  renderCfg(); renderSources();
  if(!ok) return;
  const p = R.p, o = R.opt, pal = R.pal;
  renderReport(R.L || (R.L = logistics()));
  $('notes').innerHTML = notesFor();
  if(R.kit) $('tops').innerHTML = o.blocks.map(b => `<figure><figcaption><i class="kdot" style="background:var(${KIT_COLORS[b.i % KIT_COLORS.length]})"></i>${esc(b.name)} · ${b.perLayer} por capa × ${b.layers}</figcaption>${topSVG(pal, b.rects, b.name)}</figure>`).join('');
  else renderTops(pal, o);
  // comparación por tipo de armado
  $('tblModes').innerHTML = `<thead><tr><th>Tipo</th><th class="n">${R.kit ? 'Juegos' : 'Und'}</th><th class="n">Capa×capas</th><th class="n">Alto</th><th class="n">Parih.</th><th>Rack</th></tr></thead><tbody>${STRAT_KEYS.map(k => {
    let x = null;
    if(R.kit){ const K = kitAnalyse(p, k), m = (UI.pal !== 'auto' && K.mixed.find(z => z.pal.id === UI.pal && z.n > 0)) || K.bestMixed; x = m ? { u:m.n, o:m.opt } : null; }
    else { const an = analyse(p, k), ev = UI.pal === 'auto' ? an.best : an.per.find(e => e.pallet.id === UI.pal); x = ev && ev.best.units ? { u:ev.best.units, o:ev.best } : null; }
    return `<tr class="clk${k === UI.mode ? ' sel' : ''}" data-mode="${k}"><td><b>${esc(STRATS[k].short)}</b></td><td class="n"><b>${x ? x.u : '—'}</b></td><td class="n">${x ? esc(shortBase(x.o)) : 'no entra'}</td><td class="n">${x ? fmt(x.o.totalH, 0) : '—'}</td><td class="n">${x && p.hasQty ? x.o.palletsNeeded : '—'}</td><td>${x ? rackTag(x.o.rack) : ''}</td></tr>`;
  }).join('')}</tbody>`;
  $('rules').innerHTML = stratRules(UI.mode).map(t => `<i>${esc(t)}</i>`).join('') + `<i>Rack: alto ${fmt(S.settings.rackH, 0)} · fondo ${fmt(S.settings.rackD, 0)}–${fmt(S.settings.rackDMax, 0)} · largo ${fmt(S.settings.rackL, 0)} cm${rackKgOn() ? ` · máx. ${fmt(S.settings.rackKg, 0)} kg sin travesaños` : ''}</i>`;
  // comparación por parihuela
  if(R.kit){
    $('tblPallets').innerHTML = `<thead><tr><th>Parihuela</th><th class="n">Medida</th><th class="n">Juegos</th><th class="n">Parih.</th><th class="n">Alto</th><th>Rack</th></tr></thead><tbody>${R.K.mixed.map(x => x.n
      ? `<tr class="clk${x.pal.id === pal.id ? ' sel' : ''}" data-pal="${esc(x.pal.id)}"><td><b>${esc(x.pal.name)}</b> ${x === R.K.bestMixed ? '<span class="tag">Mejor</span>' : ''}</td><td class="n">${fmt(x.pal.L, 0)}×${fmt(x.pal.W, 0)}</td><td class="n"><b>${x.n}</b></td><td class="n">${p.hasQty ? x.opt.palletsNeeded : '—'}</td><td class="n">${fmt(x.opt.totalH, 0)}</td><td>${rackTag(x.opt.rack)}</td></tr>`
      : `<tr><td><b>${esc(x.pal.name)}</b> <span class="tag bad">No entra un juego</span></td><td class="n">${fmt(x.pal.L, 0)}×${fmt(x.pal.W, 0)}</td><td colspan="4"></td></tr>`).join('')}</tbody>`;
    $('oriTitle').textContent = 'Bultos del juego'; $('orientCap').textContent = 'cada bulto armado por separado';
    $('tblOrient').innerHTML = `<thead><tr><th>Bulto</th><th class="n">Al×An×La</th><th class="n">×juego</th><th class="n">Peso</th><th>Parihuela</th><th class="n">Und/parih.</th><th class="n">Parih.</th></tr></thead><tbody>${R.K.parts.map(x => `<tr><td><i class="kdot" style="background:var(${KIT_COLORS[x.i % KIT_COLORS.length]})"></i><b>${esc(x.name)}</b></td><td class="n">${fmt(x.H)}×${fmt(x.W)}×${fmt(x.L)}</td><td class="n">${x.q}</td><td class="n">${x.kg > 0 ? fmt(x.kg) + ' kg' : '<span class="tag pend">falta</span>'}</td><td>${x.best ? esc(x.best.pallet.name) : '<span class="tag bad">No cabe</span>'}</td><td class="n">${x.best ? x.best.best.units : '—'}</td><td class="n">${x.best && p.hasQty ? x.best.best.palletsNeeded : '—'}</td></tr>`).join('')}</tbody>`;
    return;
  }
  const an = R.an, bestId = an.best ? an.best.pallet.id : null;
  $('tblPallets').innerHTML = `<thead><tr><th>Parihuela</th><th class="n">Medida</th><th class="n">Und</th><th class="n">Capa×capas</th><th class="n">Parih.</th><th class="n">Alto</th><th class="n">Peso</th><th>Rack</th></tr></thead><tbody>${an.per.map(e => { const x = e.best;
    return `<tr class="clk${e.pallet.id === pal.id ? ' sel' : ''}" data-pal="${esc(e.pallet.id)}"><td><b>${esc(e.pallet.name)}</b> ${e.pallet.id === bestId ? '<span class="tag">Mejor</span>' : ''}${x.units ? '' : ' <span class="tag bad">No cabe</span>'}</td><td class="n">${fmt(e.pallet.L, 0)}×${fmt(e.pallet.W, 0)}</td><td class="n"><b>${x.units}</b></td><td class="n">${x.units ? esc(shortBase(x)) : '—'}</td><td class="n">${x.units && p.hasQty ? x.palletsNeeded : '—'}</td><td class="n">${fmt(x.totalH, 0)}</td><td class="n">${p.kg > 0 ? fmt(x.weight, 0) : '—'}</td><td>${x.units ? rackTag(x.rack) : ''}</td></tr>`; }).join('')}</tbody>`;
  $('oriTitle').textContent = 'Posiciones de la caja'; $('orientCap').textContent = `en parihuela ${pal.name} · toca para usarla`;
  $('tblOrient').innerHTML = `<thead><tr><th>Posición</th><th class="n">Base</th><th class="n">Alto</th><th class="n">Und</th><th class="n">Capa×capas</th><th>Exceso</th></tr></thead><tbody>${R.ev.options.map(x => `<tr class="clk${x.vkey === o.vkey ? ' sel' : ''}" data-ori="${esc(x.vkey)}"><td><b>${esc(x.label)}</b> ${x === R.ev.best ? '<span class="tag out">mejor</span>' : ''}</td><td class="n">${fmt(x.base[0])}×${fmt(x.base[1])}</td><td class="n">${fmt(x.h)}</td><td class="n"><b>${x.units}</b></td><td class="n">${x.units ? esc(shortBase(x)) : '—'}</td><td>${x.usesExcess ? `<span class="tag warn">⚠ ${excessTxt(x)}</span>` : '<span class="hint">dentro</span>'}</td></tr>`).join('')}</tbody>`;
}
function renderCfg(){
  if($('cCfg').contains(document.activeElement)) return;
  const pf = [['name','Nombre','text'],['L','Largo'],['W','Ancho'],['H','Alto parih.'],['maxH','Alto máx.'],['maxKg','Carga kg'],['tare','Tara kg'],['extra','Exceso cm']];
  $('cfgPal').innerHTML = `<thead><tr><th>Usar</th>${pf.map(f => `<th>${f[1]}</th>`).join('')}</tr></thead><tbody>${S.pallets.map(pl => `<tr><td><input type="checkbox" data-pl="${esc(pl.id)}" data-k="on" ${pl.on !== false ? 'checked' : ''} aria-label="Usar ${esc(pl.name)}"></td>${pf.map(f => `<td><input type="${f[2] || 'number'}" ${f[2] ? '' : 'inputmode="decimal"'} data-pl="${esc(pl.id)}" data-k="${f[0]}" value="${esc(pl[f[0]])}" aria-label="${f[1]} ${esc(pl.name)}"></td>`).join('')}</tr>`).join('')}</tbody>`;
  const sf = [['rackH','Rack: alto máx. (cm)'],['rackD','Rack: fondo estándar (cm)'],['rackDMax','Rack: fondo máx. con alerta (cm)'],['rackL','Rack: largo de viga (cm)'],['rackGap','Rack: holgura (cm)'],['rackKg','Rack sin travesaños: peso bruto máx. (kg)'],['safeH','Modo seguro: alto máx. (cm)'],['safeKg','Modo seguro: % del peso']];
  $('cfgSet').innerHTML = sf.map(([k, l]) => `<div class="fld"><label for="st-${k}">${l}</label><input id="st-${k}" data-s="${k}" inputmode="decimal" value="${esc(S.settings[k])}"></div>`).join('')
    + `<label class="sw" style="grid-column:1/-1"><span>El rack tiene travesaños<small>con travesaños no se aplica el límite de peso sin travesaños</small></span><input type="checkbox" data-s="rackBars" ${S.settings.rackBars ? 'checked' : ''}></label>`
    + `<label class="sw" style="grid-column:1/-1"><span>Permitir exceso sobre la parihuela<small>solo en “Máxima”, siempre con alerta y dentro del rack</small></span><input type="checkbox" data-s="allowExcess" ${S.settings.allowExcess ? 'checked' : ''}></label>`
    + `<button class="btn sm danger" type="button" id="cfgReset" style="grid-column:1/-1;justify-self:start">Volver al estándar</button>`;
}

/* ================== ORQUESTACIÓN ================== */
function renderAll(){
  R = compute();
  renderModes(); renderPalSel(); renderResult(); renderEdit();
  $('infoDot').hidden = !(R.L && R.L.verdict !== 'ok');
  if(UI.sec === 'info') renderInfo();
}
let rT = 0;
function later(ms = 300){ clearTimeout(rT); rT = setTimeout(renderAll, ms); }
function setSec(sec){
  UI.sec = sec;
  $('tabCalc').setAttribute('aria-selected', String(sec === 'calc')); $('tabInfo').setAttribute('aria-selected', String(sec === 'info'));
  $('s-calc').hidden = sec !== 'calc'; $('s-info').hidden = sec !== 'info';
  if(sec === 'info'){ renderInfo(); $('sumbar').hidden = true; } else { renderAll(); setTimeout(resize3D, 0); }
  const h = sec === 'info' ? '#porque' : '#calcular'; if(location.hash !== h) history.replaceState(null, '', h);
  window.scrollTo({ top:0 });
}
function fillInputs(){
  document.querySelectorAll('#s-calc [data-k]').forEach(el => { el.value = P[el.dataset.k]; el.classList.remove('bad'); });
  $('iSku').value = P.sku || ''; $('copyBox').hidden = true;
  $('iFrag').checked = P.fragile; $('stackBox').hidden = !P.fragile;
  $('iKit').checked = P.kit; $('kitBox').hidden = !P.kit; $('qtyU').textContent = P.kit ? 'juegos' : 'und';
  $('pW').setAttribute('aria-pressed', String(P.allowW)); $('pL').setAttribute('aria-pressed', String(P.allowL));
  renderKitList();
}
function renderKitList(){
  if($('kitList').contains(document.activeElement)) return;
  $('kitList').innerHTML = P.parts.map((x, i) => `<div class="kitrow"><span class="nm">Bulto ${i + 2}</span>
    ${[['H','Alto'],['W','Ancho'],['L','Largo'],['kg','Peso'],['q','× juego']].map(([k, l]) => `<div><div class="k">${l}</div><input data-ki="${i}" data-kk="${k}" inputmode="decimal" value="${x[k] ?? ''}" aria-label="${l} del bulto ${i + 2}"></div>`).join('')}
    <button class="btn sm danger del" type="button" data-kdel="${i}" aria-label="Quitar bulto ${i + 2}">✕</button></div>`).join('');
}
function wire(){
  $('tabCalc').addEventListener('click', () => setSec('calc'));
  $('tabInfo').addEventListener('click', () => setSec('info'));
  $('goInfo').addEventListener('click', () => setSec('info'));
  $('sumGo').addEventListener('click', () => setSec('info'));
  window.addEventListener('hashchange', () => { const s = location.hash === '#porque' ? 'info' : 'calc'; if(s !== UI.sec) setSec(s); });
  $('s-calc').addEventListener('input', e => {
    const el = e.target, k = el.dataset.k; if(!k) return;
    P[k] = el.value.replace(',', '.').slice(0, 12); UI.ori = null;
    if(['H','W','L'].includes(k) && UI.edit){ UI.edit = null; toast('Cambiaron las medidas: se volvió al armado calculado'); }
    if(['H','W','L'].includes(k)){ const v = num(P[k], NaN); el.classList.toggle('bad', String(P[k]).trim() !== '' && !(v >= MIN_DIM)); }
    $('err').textContent = '';
    later();
  });
  $('iFrag').addEventListener('change', e => { P.fragile = e.target.checked; $('stackBox').hidden = !P.fragile; later(0); });
  $('iKit').addEventListener('change', e => { P.kit = e.target.checked; $('kitBox').hidden = !P.kit; $('qtyU').textContent = P.kit ? 'juegos' : 'und'; if(P.kit && !P.parts.length) P.parts.push({ H:'', W:'', L:'', kg:'', q:1 }); renderKitList(); later(0); });
  [['pW','allowW'],['pL','allowL']].forEach(([id, k]) => $(id).addEventListener('click', () => { P[k] = !P[k]; $(id).setAttribute('aria-pressed', String(P[k])); UI.ori = null; UI.edit = null; later(0); }));
  $('kitAdd').addEventListener('click', () => { if(P.parts.length >= 8){ toast('Máximo 9 bultos por juego'); return; } P.parts.push({ H:'', W:'', L:'', kg:'', q:1 }); renderKitList(); const f = $('kitList').querySelector(`[data-ki="${P.parts.length - 1}"][data-kk="H"]`); if(f) f.focus(); });
  $('kitList').addEventListener('input', e => { const i = e.target.dataset.ki, k = e.target.dataset.kk; if(i == null || !P.parts[+i]) return; const v = num(e.target.value, NaN); P.parts[+i][k] = isFinite(v) ? v : ''; later(); });
  $('kitList').addEventListener('click', e => { const d = e.target.closest('[data-kdel]'); if(!d) return; P.parts.splice(+d.dataset.kdel, 1); renderKitList(); later(0); });
  $('modes').addEventListener('click', e => { const b = e.target.closest('[data-mode]'); if(!b || b.dataset.mode === UI.mode) return; UI.mode = b.dataset.mode; UI.ori = null; UI.edit = null; renderAll(); });
  $('palSel').addEventListener('change', e => { UI.pal = e.target.value; UI.ori = null; UI.edit = null; renderAll(); });
  $('btnEdit').addEventListener('click', enterEdit);
  $('iSku').addEventListener('input', e => { P.sku = e.target.value.slice(0, 60); });
  $('resCard').addEventListener('click', e => { if(e.target.closest('[data-copy]')) copyFicha(); });
  $('copyClose').addEventListener('click', () => { $('copyBox').hidden = true; });
  $('btnBack').addEventListener('click', () => exitEdit('Volviste al armado calculado'));
  $('btnRot').addEventListener('click', rotateEdit);
  $('editCard').addEventListener('click', e => {
    const s = e.target.closest('[data-st]'); if(s && !s.disabled){ stepEdit(s.dataset.st, +s.dataset.d); return; }
    const o = e.target.closest('[data-eori]'); if(o && !o.disabled) setEditOri(o.dataset.eori);
  });
  $('btnSample').addEventListener('click', () => { P = { ...EMPTY(), H:'22', W:'46', L:'62', kg:'6.8', qty:'480' }; UI.ori = null; UI.edit = null; fillInputs(); renderAll(); });
  $('btnClear').addEventListener('click', () => { P = EMPTY(); UI.ori = null; UI.edit = null; fillInputs(); renderAll(); $('iH').focus(); });
  // Por qué: tocar filas
  $('s-info').addEventListener('click', e => {
    const m = e.target.closest('tr[data-mode]'), pl = e.target.closest('tr[data-pal]'), or = e.target.closest('tr[data-ori]');
    if(m){ UI.mode = m.dataset.mode; UI.ori = null; UI.edit = null; renderAll(); return; }
    if(pl){ UI.pal = pl.dataset.pal; UI.ori = null; UI.edit = null; renderAll(); toast(`Parihuela: ${pl.querySelector('b').textContent}`); return; }
    if(or){ UI.ori = or.dataset.ori; UI.edit = null; renderAll(); return; }
    if(e.target.closest('#repCopy')){ copyText('Reporte', reportText(), 'Reporte copiado'); return; }
    if(e.target.closest('#repCsv')){ downloadCSV(); return; }
    const sb = e.target.closest('[data-src]');
    if(sb){ const li = $('src-' + sb.dataset.src); if(li){ li.scrollIntoView({ behavior:'smooth', block:'center' }); li.style.transition = 'background .3s'; li.style.background = 'var(--blue-soft)'; setTimeout(() => { li.style.background = ''; }, 1400); } return; }
    if(e.target.id === 'cfgReset'){ S.pallets = DEF_PALLETS(); S.settings = { ...DEF_SETTINGS }; evalCache.clear(); renderAll(); renderCfg(); toast('Estándar restaurado'); }
  });
  $('cCfg').addEventListener('input', e => {
    const el = e.target;
    if(el.dataset.pl){ const pl = S.pallets.find(x => x.id === el.dataset.pl); if(!pl) return; const k = el.dataset.k;
      if(el.type === 'checkbox') pl[k] = el.checked; else if(el.type === 'text') pl[k] = el.value.slice(0, 40) || 'Parihuela';
      else { const v = num(el.value, NaN); if(!isFinite(v) || v < 0) return; pl[k] = k === 'extra' ? Math.min(30, v) : v; } }
    else if(el.dataset.s){ const k = el.dataset.s;
      if(el.type === 'checkbox') S.settings[k] = el.checked ? 1 : 0;
      else { const v = num(el.value, NaN); if(!isFinite(v) || v <= 0) return; S.settings[k] = k === 'safeKg' ? Math.min(100, v) : v; }
      if(S.settings.rackDMax < S.settings.rackD) S.settings.rackDMax = S.settings.rackD; }
    else return;
    evalCache.clear(); later(350);
  });
  $('cCfg').addEventListener('change', () => { if(!$('cCfg').contains(document.activeElement)) renderCfg(); });
  $('btn3D').addEventListener('click', () => enable3D().then(() => { $('zoomBox').hidden = !T.ok; }));
  $('zIn').addEventListener('click', () => { if(T.ok){ T.dist = Math.max(0.6, T.dist * 0.82); cam(); } });
  $('zOut').addEventListener('click', () => { if(T.ok){ T.dist = Math.min(14, T.dist * 1.22); cam(); } });
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { last3D = null; renderAll(); });
}

wire(); fillInputs();
setSec(location.hash === '#porque' ? 'info' : 'calc');
})();
