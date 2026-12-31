// Draws the evolution tree and lets you move around in it: drag, pinch or scroll, tap a node to see it and the way there.
import { POWERS } from './rules.js';
import { NODES, AREAS, ways, closed, node } from './tree.js';
const NS = 'http://www.w3.org/2000/svg', $ = id => document.getElementById(id), clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const svg = (tag, at, into) => { const e = document.createElementNS(NS, tag); for (const k in at) e.setAttribute(k, at[k]); into?.append(e); return e; };
const SIZE = { minor: 8, major: 21, power: 24, key: 24 }, REACH = 770;
// One line drawing per large node, 24 units wide
const SIGN = {
  slip: 'M2 12h6M16 12h6M12 5v3M12 10.500v3M12 16v3', snap: 'M4 19V8h13M13 4l4 4-4 4', deep: 'M3 12h17M14 6l6 6-6 6M8 8v8', mass: 'M12 5a7 7 0 1 0 .01 0M12 9a3 3 0 1 0 .01 0', chain: 'M5 12h4M15 12h4M12 5v4M12 15v4M12 10a2 2 0 1 0 .01 0', skin: 'M12 3l8 4.500v9L12 21l-8-4.500v-9z',
  well: 'M12 9.500a2.500 2.500 0 1 0 .01 0M4 12a8 8 0 0 1 8-8M20 12a8 8 0 0 1-8 8', wake: 'M3 7c6 0 6 5 18 5M3 17c6 0 6-5 18-5', crush: 'M4 4l5 5M20 4l-5 5M4 20l5-5M20 20l-5-5M12 11a1 1 0 1 0 .01 0', recur: 'M19 12a7 7 0 1 1-3-5.700M19 3v5h-5', multi: 'M4 12h5M9 12l9-7M9 12h10M9 12l9 7', insight: 'M2 12c5-8 15-8 20 0c-5 8-15 8-20 0M12 9.500a2.500 2.500 0 1 0 .01 0',
  gather: 'M3 12h3M8 12h4M14 12h7M17 8l4 4-4 4', ghost: 'M3 7h9a4 4 0 0 1 0 9H7M10 12l-4 4 4 4', exit: 'M9 4H4v16h5M10 12h11M17 8l4 4-4 4', phantom: 'M2 12h3M7.500 12h3M13 12h3M20 8.500a3.500 3.500 0 1 0 .01 0', freefall: 'M12 3v15M6 12l6 6 6-6M5 21h14', bow: 'M5 12h14M12 4c5 2 8 5 8 8s-3 6-8 8',
  heart: 'M12 20C2 13 4 5 9 5c2 0 3 2 3 3 0-1 1-3 3-3 5 0 7 8-3 15zM2 12h20', spall: 'M4 12h6M12 12l7-7M12 12l8 0M12 12l7 7M12 12l1-9M12 12l1 9', devour: 'M19 6a8.500 8.500 0 1 0 0 12l-7-6z', neutron: 'M12 4a8 8 0 1 0 .01 0M12 7a5 5 0 1 0 .01 0M12 10a2 2 0 1 0 .01 0', spear: 'M12 2v20M12 2L8 9h8zM5 16h14', hunger: 'M4 5l3 6 2.500-6L12 11l2.500-6L17 11l3-6M4 19l3-5 2.500 5 2.500-5 2.500 5 2.500-5 3 5',
  tidal: 'M3 8c3-4 6 4 9 0s6 4 9 0M3 16c3-4 6 4 9 0s6 4 9 0', after: 'M8 7a5 5 0 1 0 .01 0M17 10a2.500 2.500 0 1 0 .01 0', exhale: 'M3 12h7M13 7a7 7 0 0 1 0 10M17 4a11 11 0 0 1 0 16', wound: 'M12 3c-5 6-5 12 0 18 5-6 5-12 0-18zM12 9v6', standing: 'M12 9.500a2.500 2.500 0 1 0 .01 0M12 5.500a6.500 6.500 0 1 0 .01 0M12 2a10 10 0 1 0 .01 0', orbit: 'M12 10a2 2 0 1 0 .01 0M2 12c0-6 20-6 20 0s-20 6-20 0',
  shared: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z', tempo: 'M4 5l7 7-7 7M12 5l7 7-7 7', still: 'M9 5v14M15 5v14', instinct: 'M13 2L5 13h6l-1 9 9-12h-7z', endless: 'M12 12c-3-5-9-5-9 0s6 5 9 0 9-5 9 0-6 5-9 0', orders: 'M4 5h16v11H11l-5 4v-4H4zM8 9h8M8 12h5',
  mole: 'M3 20V9l9-6 9 6v11M9 20v-6h6v6', spread: 'M6 9.500a2.500 2.500 0 1 0 .01 0M18 3.500a2.500 2.500 0 1 0 .01 0M18 15.500a2.500 2.500 0 1 0 .01 0M8.500 11l7-4M8.500 13l7 4', feast: 'M4 12c4 7 12 7 16 0zM8 8V4M12 8V3M16 8V4', puppet: 'M5 3h14M7 3v8M12 3v5M17 3v8M12 8a3 3 0 1 0 .01 0M12 14v7', terror: 'M2 9l5 4 5-9 5 9 5-4-4 11H6z', spook: 'M6 21V10a6 6 0 0 1 12 0v11l-3-2.500-3 2.500-3-2.500zM10 10v1M14 10v1',
  turn: 'M6 20V10a5 5 0 0 1 10 0v7M12 13l4 4 4-4', dread: 'M12 3v18M7 6v12M17 6v12M3 10v4M21 10v4', echo: 'M8 7a5 5 0 1 0 .01 0M15 7a5 5 0 1 1 0 10'
};

export function createTree(onTake, onReset) {
  const root = $('tree'), world = svg('g', {}, root), lines = svg('g', { class: 'lines' }, world), dots = svg('g', {}, world), at = new Map([['core', { x: 0, y: 0 }]]), edges = [], marks = new Map();
  let owned = {}, route = () => [], points = 0, picked = null, way = [], view = null;
  for (const n of NODES) at.set(n.id, n);
  for (const A of AREAS) { const w = A.mid * Math.PI / 180, t = svg('text', { class: 'area', x: Math.cos(w) * 716, y: Math.sin(w) * 716 + 6 }, dots); t.textContent = A.name; }
  for (const n of NODES) for (const l of n.links) { if (l !== 'core' && l < n.id) continue; const o = at.get(l); edges.push({ a: l, b: n.id, e: svg('line', { x1: o.x, y1: o.y, x2: n.x, y2: n.y }, lines) }); }
  svg('path', { class: 'core', d: 'M0-26C9-10 15-3 15 6a15 15 0 0 1-30 0C-15-3-9-10 0-26z' }, dots);
  for (const n of NODES) {
    const g = svg('g', { transform: `translate(${n.x.toFixed(1)} ${n.y.toFixed(1)})`, role: 'button', tabindex: 0 }, dots); svg('circle', { class: 'ring', r: SIZE[n.kind] + 7 }, g); svg('circle', { class: 'body', r: SIZE[n.kind] }, g);
    if (n.kind === 'key') svg('path', { class: 'spikes', d: 'M0-37L6-29H-6zM0 37L6 29H-6zM-37 0L-29-6V6zM37 0L29-6V6z' }, g);
    if (SIGN[n.id]) svg('path', { class: 'sign', d: SIGN[n.id], transform: 'translate(-12 -12)' }, g);
    if (n.kind !== 'minor') { const w = n.name.split(' '), rows = w.length > 1 ? [w.slice(0, -1).join(' '), w[w.length - 1]] : w; rows.forEach((r, i) => { svg('text', { y: SIZE[n.kind] + 20 + i * 15 }, g).textContent = r; }); }
    g.addEventListener('focus', () => { if (g.matches(':focus-visible')) pick(n.id); }); g.addEventListener('keydown', e => { if (e.code === 'Enter' || e.code === 'Space') { e.preventDefault(); e.stopPropagation(); if (picked === n.id) take(); else pick(n.id); } }); marks.set(n.id, g);
  }

  // Nothing picked: the four powers are the shortest way in, one tap each
  const start = Object.keys(POWERS).map(id => { const b = document.createElement('button'), s = svg('svg', { viewBox: '0 0 24 24', 'aria-hidden': true }, b); svg('path', { d: SIGN[id] }, s); b.append(POWERS[id].name); b.addEventListener('click', () => pick(id)); $('evoStart').append(b); return [id, b]; });

  function pick(id) { picked = id; way = id ? route(id) : []; draw(); }
  function take() { if (picked && way.length && way.length <= points) onTake(picked); }
  function draw() {
    const on = id => id === 'core' || owned[id], steps = new Set(way);
    for (const n of NODES) { const g = marks.get(n.id), s = on(n.id) ? 'own' : closed(owned, n.id) ? 'shut' : n.links.some(on) ? 'near' : 'far'; g.setAttribute('class', `node ${n.kind} ${s}${steps.has(n.id) ? ' way' : ''}${picked === n.id ? ' pick' : ''}`); g.setAttribute('aria-label', `${n.name}. ${n.text}. ${s === 'own' ? 'Active' : s === 'shut' ? 'Closed' : `${route(n.id).length} points away`}`); }
    for (const { a, b, e } of edges) e.setAttribute('class', on(a) && on(b) ? 'own' : (steps.has(a) || on(a)) && (steps.has(b) || on(b)) && (steps.has(a) || steps.has(b)) ? 'way' : '');
    $('evoPts').textContent = points === 1 ? '1 point to spend' : `${points} points to spend`; $('evoBack').disabled = !Object.keys(owned).length;
    const n = picked && at.get(picked), shut = n && closed(owned, n.id), foe = n && n.foe && node(n.foe).name, short = way.length - points, b = $('evoTake'); $('evoCard').dataset.empty = n ? 0 : 1;
    let left = 0; for (const [id, b2] of start) { b2.hidden = !!owned[id]; if (!owned[id]) left++; } $('evoStart').hidden = !!n || !left;
    $('evoKind').textContent = n ? `${n.domain}${n.kind === 'key' ? `, keystone. ${shut ? `${foe} closes it` : on(n.id) ? `Closes ${foe}` : `Would close ${foe}`}` : n.kind === 'power' ? ', a power for your strike' : n.kind === 'minor' ? ', passive' : ''}` : ''; $('evoName').textContent = n ? n.name : left ? start.some(([id]) => owned[id]) ? 'Take another power' : 'Start with a power' : 'Choose what you become'; $('evoText').textContent = n ? n.text + (n.kind === 'minor' ? '.' : '') : left ? 'You place it on a target while time stands still. Or tap any node to see the way there.' : 'Tap any node to see the way there. The spiked keystones at the rim shape a whole build.';
    b.hidden = !n; if (n) { b.disabled = !way.length || short > 0; b.textContent = shut ? 'Closed' : !way.length ? 'Active' : short > 0 ? `${short} more ${short > 1 ? 'points' : 'point'} needed` : way.length > 1 ? `Take path, ${way.length} points` : 'Take, 1 point'; }
  }

  // ---------- Moving around ----------
  const put = () => { const { width: w, height: h } = view; const lim = REACH * view.k; view.x = clamp(view.x, w / 2 - lim, w / 2 + lim); view.y = clamp(view.y, h / 2 - lim, h / 2 + lim); world.setAttribute('transform', `translate(${view.x.toFixed(1)} ${view.y.toFixed(1)}) scale(${view.k.toFixed(3)})`); root.classList.toggle('small', view.k < .62); };
  const fit = () => Math.min(view.width, view.height) / (REACH * 2 + 40);
  function measure() { const r = root.getBoundingClientRect(); if (!r.width) return; const old = view; view = { width: r.width, height: r.height, left: r.left, top: r.top, k: 1, x: r.width / 2, y: r.height / 2 }; view.k = old ? old.k : clamp(Math.min(r.width, r.height) / 500, .7, 1.5); if (old) { view.x += old.x - old.width / 2; view.y += old.y - old.height / 2; } put(); }
  const zoom = (k, x, y) => { k = clamp(k, Math.min(.5, fit()), 2.2); view.x = x - (x - view.x) * k / view.k; view.y = y - (y - view.y) * k / view.k; view.k = k; put(); };
  const fingers = new Map(); let moved = 0;
  root.addEventListener('pointerdown', e => { e.preventDefault(); if (!fingers.size) moved = 0; fingers.set(e.pointerId, { x: e.clientX, y: e.clientY }); try { root.setPointerCapture(e.pointerId); } catch (_) {} });
  root.addEventListener('pointermove', e => {
    const f = fingers.get(e.pointerId); if (!f || !view) return; const dx = e.clientX - f.x, dy = e.clientY - f.y;
    if (fingers.size > 1) { const o = [...fingers].find(([id]) => id !== e.pointerId)[1], was = Math.hypot(f.x - o.x, f.y - o.y), now = Math.hypot(e.clientX - o.x, e.clientY - o.y); view.x += dx / 2; view.y += dy / 2; if (was > 10) zoom(view.k * now / was, (e.clientX + o.x) / 2 - view.left, (e.clientY + o.y) / 2 - view.top); moved = 99; }
    else { moved += Math.hypot(dx, dy); if (moved > 9) { view.x += dx; view.y += dy; put(); } } f.x = e.clientX; f.y = e.clientY;
  });
  const up = e => {
    if (!fingers.delete(e.pointerId) || e.type !== 'pointerup' || moved > 9 || !view) return; const x = (e.clientX - view.left - view.x) / view.k, y = (e.clientY - view.top - view.y) / view.k; let best = null, m = 1e9;
    for (const n of NODES) { const d = Math.hypot(n.x - x, n.y - y) - SIZE[n.kind]; if (d < m) { m = d; best = n; } } pick(m * view.k < 24 ? best.id : null); // a finger is wider than a small node
  };
  root.addEventListener('pointerup', up); root.addEventListener('pointercancel', up);
  root.addEventListener('wheel', e => { e.preventDefault(); if (view) zoom(view.k * Math.exp(-e.deltaY * .0015), e.clientX - view.left, e.clientY - view.top); }, { passive: false });
  addEventListener('resize', () => { if (document.body.dataset.screen === 'evolve') measure(); });
  $('evoTake').addEventListener('click', take); $('evoBack').addEventListener('click', onReset);
  return { show(save) { owned = save.evo; points = save.points; route = ways(owned); way = picked ? route(picked) : []; draw(); measure(); }, pick };
}
