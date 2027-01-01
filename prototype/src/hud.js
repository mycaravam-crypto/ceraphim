// The probe's perception, drawn as DOM plus two small canvases. Knows nothing about the simulation:
// it only reads the snapshot passed to update(). Text is refreshed at 10 Hz, positions every frame.
import { calm, FEED } from './config.js';

const $ = id => document.getElementById(id);
const TAU = Math.PI * 2, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ICE = '#e4f5ff', DIM = '#9db4c0', AMBER = '#ffb067', RED = '#ff5a3c';
const NODE_DEG = { anchors: [-95, -34, 34, 95], relays: [[-66, -1], [0, 1], [66, -1]] };
// Lattice links as the game applies them: an anchor by the relay that feeds it (0-3), the citadel by all three while two or more live (4-6)
const LINK = FEED.concat(0, 1, 2);
const SHIP = { dart: { name: 'Fighters' }, bulwark: { name: 'Bulwarks', hint: 'Shielded in front. Come from behind.' }, sapper: { name: 'Sappers', hint: 'Volatile. Set it off with a pulse.' } };
const num = n => Math.round(n).toLocaleString('en-US');
const dist = m => m < 1000 ? Math.round(m / 10) * 10 + ' m' : m < 10000 ? (m / 1000).toFixed(1) + ' km' : Math.round(m / 1000) + ' km';
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

export function createHud() {
  const body = document.body, seen = new Map();
  // Touch the DOM only when a value really changed
  const text = (e, v) => { if (seen.get(e) !== v) { seen.set(e, v); e.textContent = v; } };
  const flag = (e, c, v) => { v = !!v; const k = e['_' + c]; if (k !== v) { e['_' + c] = v; e.classList.toggle(c, v); } };
  const iris = $('iris'), ig = iris.getContext('2d'), net = $('net'), ng = net.getContext('2d');
  let W = 1, H = 1, R = 78, size = 1, dpr = 1, clock = 0, slowT = 0, sayT = 0, titleT = 0, radioT = 0, hurtA = 0, hitA = 0, touch = false;
  let eShown = 1, cShown = 0, lock = 0, chainN = 0, kick = 0, chainA = 0; const cut = Array(7).fill(9), was = Array(7).fill(false);

  function measure() {
    W = innerWidth; H = innerHeight; upright = H >= W; wide = W >= 900 && H >= 500; body.classList.toggle('wide', wide); dpr = Math.min(devicePixelRatio || 1, 2);
    R = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--R')) || 78;
    size = (R + 34) * 2; iris.width = iris.height = Math.round(size * dpr); iris.style.width = iris.style.height = size + 'px';
    const side = H < 500, foot = touch ? side ? H - 165 : H - 215 : H - 60; // where labels must not go
    zones = [[0, 0, side ? 270 : 340, side ? 130 : 170], [W / 2 - 125, H / 2 + R + 26, W / 2 + 125, H / 2 + R + 80], [W / 2 - 170, H / 2 - R - 150, W / 2 + 170, H / 2 - R - 30], [W - 150, 0, W, 112], ...(touch ? [[0, foot, W, H]] : [[0, H - 80, 430, H], [W - 260, foot, W, H]])];
    net.width = Math.round(net.clientWidth * dpr); net.height = Math.round(net.clientHeight * dpr);
  }
  addEventListener('resize', measure);

  // ---------- The iris: energy is the light held in the lower half of the eye, containment is a cage closing round it ----------
  function drawIris(s, dt) {
    const k = 1 - Math.exp(-14 * dt); eShown += (clamp(s.energy, 0, 1) - eShown) * k; cShown += (clamp(s.contain, 0, 1) - cShown) * k;
    lock += ((s.reticle?.locked ? 1 : 0) - lock) * (1 - Math.exp(-18 * dt));
    const g = ig, c = size / 2, low = eShown < .2, beat = calm ? 1 : .84 + .16 * Math.sin(clock * 9);
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, size, size); g.translate(c, c); g.lineCap = 'butt';
    const span = 1.36, mid = Math.PI / 2;
    // A dark bed, so light reads against daylight and explosions
    g.strokeStyle = '#04070b66'; g.lineWidth = 15; g.beginPath(); g.arc(0, 0, R, mid - span - .04, mid + span + .04); g.stroke();
    if (cShown > .02) { g.lineWidth = 34; g.strokeStyle = '#04070b55'; g.beginPath(); g.arc(0, 0, R + 21, -mid - Math.PI * cShown, -mid + Math.PI * cShown); g.stroke(); }
    // Energy. Drains evenly from both ends towards the bottom.
    g.lineWidth = 1; g.strokeStyle = '#cfeaff40'; g.beginPath(); g.arc(0, 0, R, mid - span, mid + span); g.stroke();
    const a = span * eShown;
    const keep = s.plan ? span * clamp(eShown - s.plan.cost, 0, 1) : a; // what the line would leave
    if (a > .004) {
      const col = low ? AMBER : ICE;
      g.strokeStyle = col; g.globalAlpha = .2; g.lineWidth = 11; g.beginPath(); g.arc(0, 0, R, mid - a, mid + a); g.stroke();
      g.globalAlpha = low ? beat : 1; g.lineWidth = s.boosting ? 5 : 3.5; if (keep > .004) { g.beginPath(); g.arc(0, 0, R, mid - keep, mid + keep); g.stroke(); } g.globalAlpha = 1;
    }
    // The ram chain closes the circle: the upper half burns while the chain lives, and drains towards the top
    const ch = s.chain && s.chain.n > 0 ? s.chain : null; chainA = ch ? 1 : Math.max(0, chainA - dt * 4);
    if (ch) {
      const q = span * clamp(ch.t, 0, 1), heat = clamp((ch.bonus || 0) / .3, 0, 1), full = heat >= .99, col = full ? '#ffffff' : ICE, wide = 2.5 + 3.5 * heat + 3 * kick;
      g.strokeStyle = '#04070b66'; g.lineWidth = 15; g.beginPath(); g.arc(0, 0, R, -mid - span, -mid + span); g.stroke();
      g.strokeStyle = col; g.globalAlpha = .16 + .2 * heat + .3 * kick; g.lineWidth = wide + 9; g.beginPath(); g.arc(0, 0, R, -mid - q, -mid + q); g.stroke();
      g.globalAlpha = 1; g.lineWidth = wide; g.beginPath(); g.arc(0, 0, R, -mid - q, -mid + q); g.stroke();
    }
    // Containment. Bars grow down both sides from the top and press inward; at 100 the cage is shut.
    const N = 30, lit = cShown * (N + 1), hot = cShown > .66;
    g.lineWidth = 1; g.strokeStyle = '#cfeaff30'; g.beginPath();
    for (let i = 0; i <= N; i++) if (i >= lit && (i % 5 === 0)) for (const d of [-1, 1]) { const q = -mid + d * i / N * Math.PI, x = Math.cos(q), y = Math.sin(q); g.moveTo(x * (R + 27), y * (R + 27)); g.lineTo(x * (R + 31), y * (R + 31)); }
    g.stroke();
    if (cShown > .004) {
      g.strokeStyle = hot ? RED : AMBER; g.globalAlpha = hot ? beat : .95; g.lineWidth = hot ? 3 : 2; g.beginPath();
      const press = 7 + 14 * cShown;
      for (let i = 0; i <= N && i < lit; i++) { const f = Math.min(1, lit - i); for (const d of i === 0 || i === N ? [1] : [-1, 1]) { const q = -mid + d * i / N * Math.PI, x = Math.cos(q), y = Math.sin(q), r1 = R + 31, r0 = r1 - 4 - press * f; g.moveTo(x * r0, y * r0); g.lineTo(x * r1, y * r1); } }
      g.stroke(); g.globalAlpha = 1;
    }
    // Aim point, closing when it holds a target
    {
      g.fillStyle = '#04070b90'; g.beginPath(); g.arc(0, 0, 3.4, 0, TAU); g.fill(); g.fillStyle = ICE; g.beginPath(); g.arc(0, 0, 1.7, 0, TAU); g.fill();
      const r = 17 - 6 * lock; g.beginPath();
      for (let i = 0; i < 3; i++) { const q = mid + i * TAU / 3 + lock * TAU / 6; g.moveTo(Math.cos(q - .3) * r, Math.sin(q - .3) * r); g.arc(0, 0, r, q - .3, q + .3); }
      g.strokeStyle = '#04070b90'; g.lineWidth = 4 + lock; g.stroke(); g.strokeStyle = ICE; g.lineWidth = 1.2 + lock; g.globalAlpha = .7 + .3 * lock; g.stroke(); g.globalAlpha = 1;
    }
    if (s.scanP != null) { g.strokeStyle = ICE; g.lineWidth = 2; g.beginPath(); g.arc(0, 0, 30, -mid, -mid + TAU * clamp(s.scanP, 0, 1)); g.stroke(); }
    // Words sit inside the eye, on the thing they describe
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.shadowColor = '#000'; g.shadowBlur = 5; g.fontStretch = 'condensed';
    g.fillStyle = '#04070b99'; g.beginPath(); g.ellipse(0, R - 17, 38, 10, 0, 0, TAU); if (cShown > .03) { g.moveTo(48, -R + 17); g.ellipse(0, -R + 17, 48, 10, 0, 0, TAU); } g.fill();
    g.font = '600 13px Archivo,"Arial Narrow",sans-serif'; g.fillStyle = low ? AMBER : ICE; g.fillText('Energy ' + Math.round(eShown * 100), 0, R - 17);
    if (cShown > .03) { g.fillStyle = hot ? '#ff8468' : AMBER; g.fillText('Containment ' + Math.round(cShown * 100), 0, -R + 17); }
    g.shadowBlur = 0;
  }

  // ---------- The network: one small living picture of the world and what still holds it up ----------
  function drawNet(s) {
    const g = ng, w = net.width / dpr, h = net.height / dpr, u = Math.min(w / 116, h / 104), cx = w / 2, cy = h * .56, pr = 21 * u, rx = 46 * u, ry = 15 * u;
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h); g.lineCap = 'round';
    const sh = clamp(s.shield || 0, 0, 1), an = s.anchors || [], rl = s.relays || [];
    const at = (deg, k = 1) => { const a = deg * Math.PI / 180; return [cx + Math.sin(a) * rx * k, cy + Math.cos(a) * ry * k]; };
    const alive = v => v ? AMBER : '#cfeaff55';
    // Lattice links: relay to what it protects. A cut link flares once and is gone.
    const cty = cy - pr - 20 * u, up = rl.filter(Boolean).length;
    const link = i => {
      const r = LINK[i], on = !!rl[r] && !!(i < 4 ? an[i] : s.citadel && up > 1); if (was[i] && !on) cut[i] = 0; cut[i] += .1; was[i] = on; if (!on && cut[i] > .9) return;
      const [deg, dir] = NODE_DEG.relays[r], [x, y0] = at(deg, 1.04), y = y0 + dir * 17 * u, [ax, ay] = i < 4 ? at(NODE_DEG.anchors[i]) : [cx, cty];
      g.strokeStyle = on ? '#ffe0a8' : '#ffffff'; g.globalAlpha = on ? .9 : 1 - cut[i] / .9; g.lineWidth = on ? 1.3 : 2.4; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo((x + ax) / 2 + (x - cx) * .1, Math.min(y, ay) + Math.abs(y - ay) * .35, ax, ay); g.stroke(); g.globalAlpha = 1;
    };
    link(5); // runs behind the world
    // Far half of the ring, planet, near half
    g.lineWidth = 1; g.strokeStyle = '#ffb06770'; g.beginPath(); g.ellipse(cx, cy, rx, ry, 0, Math.PI, TAU); g.stroke();
    const f = g.createLinearGradient(cx - pr, cy, cx + pr, cy); f.addColorStop(0, '#0d1c26'); f.addColorStop(1, '#6f93a6'); g.fillStyle = f; g.beginPath(); g.arc(cx, cy, pr, 0, TAU); g.fill();
    if (sh > 0) { g.strokeStyle = AMBER; g.globalAlpha = .35 + .65 * sh; g.lineWidth = 1 + 1.6 * sh; g.beginPath(); g.arc(cx, cy, pr + 5 * u, 0, TAU); g.stroke(); g.globalAlpha = 1; }
    // Feeds pulse inward while an anchor lives
    an.forEach((v, i) => { if (!v) return; const [x, y] = at(NODE_DEG.anchors[i]), d = Math.hypot(x - cx, y - cy) || 1, k = (pr + 5 * u) / d; g.strokeStyle = AMBER; g.lineWidth = 1; g.setLineDash([2, 3]); g.lineDashOffset = calm ? 0 : -clock * 9; if (k < 1) { g.beginPath(); g.moveTo(x, y); g.lineTo(cx + (x - cx) * k, cy + (y - cy) * k); g.stroke(); } });
    g.setLineDash([]); g.lineDashOffset = 0;
    g.strokeStyle = '#ffb067b0'; g.lineWidth = 1.2; g.beginPath(); g.ellipse(cx, cy, rx, ry, 0, 0, Math.PI); g.stroke();
    const dead = (x, y, r) => { g.strokeStyle = '#e4f5ffa0'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(x - r, y - r); g.lineTo(x + r, y + r); g.moveTo(x + r, y - r); g.lineTo(x - r, y + r); g.stroke(); };
    rl.forEach((v, i) => { const [deg, dir] = NODE_DEG.relays[i], [x, y0] = at(deg, 1.04), y = y0 + dir * 17 * u + (i === 1 ? 2 : 0), r = 3.4 * u; if (!v) return dead(x, y, 2.4 * u); g.strokeStyle = alive(1); g.lineWidth = 1; g.globalAlpha = .5; g.beginPath(); g.moveTo(x, y); g.lineTo(x, y0); g.stroke(); g.globalAlpha = 1; g.lineWidth = 1.5; g.beginPath(); g.arc(x, y, r, Math.PI * .1, Math.PI * .9); g.stroke(); });
    an.forEach((v, i) => { const [x, y] = at(NODE_DEG.anchors[i]), r = 4.2 * u; if (!v) { g.clearRect(x - r, y - r, r * 2, r * 2); return dead(x, y, 2.8 * u); } g.fillStyle = AMBER; g.beginPath(); g.moveTo(x, y - r * 1.3); g.lineTo(x + r * .8, y); g.lineTo(x, y + r * 1.3); g.lineTo(x - r * .8, y); g.fill(); });
    for (const i of [0, 1, 2, 3, 4, 6]) link(i);
    // Aegis: a shell over the near face, one plate per warden that still holds it
    if (s.aegis > 2) { g.strokeStyle = AMBER; g.lineWidth = 3; for (let i = 0; i < 6; i++) { g.globalAlpha = i < s.aegis ? 1 : .18; const q = Math.PI * (.93 - i * .147); g.beginPath(); g.arc(cx, cy, pr + 6 * u, q - .4, q); g.stroke(); } g.globalAlpha = 1; }
    const ty = cty; if (s.citadel) { g.fillStyle = AMBER; g.beginPath(); g.moveTo(cx, ty - 12 * u); g.lineTo(cx + 3.4 * u, ty); g.lineTo(cx, ty + 11 * u); g.lineTo(cx - 3.4 * u, ty); g.fill(); g.fillRect(cx - 8 * u, ty - .8, 16 * u, 1.6); } else dead(cx, ty, 3 * u);
    // Response level: marks above the world
    const lv = s.threatLevel || 0; for (let i = 0; i < 5; i++) { g.fillStyle = i < lv ? (lv > 3 ? RED : AMBER) : '#cfeaff30'; g.fillRect(2, h * .06 + i * 6 * u, 9 * u, 2); }
  }

  // ---------- Contacts ----------
  const marks = new Map(), pool = [], boxes = [];
  function marker(t) {
    let m = marks.get(t.key); if (m) return m;
    m = pool.pop(); if (!m) { const e = el('div', 'mk'); e.innerHTML = '<em></em><svg><use></use></svg><i></i><span></span>'; const [ring, svg, arrow, label] = e.children; m = { e, ring, svg, use: svg.firstChild, arrow, label, cls: '', kind: '', w: 0 }; $('marks').append(e); }
    m.e.hidden = false; marks.set(t.key, m); return m;
  }
  // Keep off-screen arrows out of the lines above and below the eye; the arrow itself still points true
  const spread = a => { const s = Math.sin(a), c = Math.cos(a), lim = .62; if (chainA > 0 && c > 0 && Math.abs(s) < .56) return (s < 0 ? -1 : 1) * .6; return Math.abs(s) > lim ? Math.atan2(Math.sign(s) * lim, (c < 0 ? -1 : 1) * Math.sqrt(1 - lim * lim)) : a; };
  let zones = [];
  const rank = t => (t.focus ? 8 : 0) + (t.primary ? 4 : 0) + (t.threat ? 2 : 0) + (t.on ? 1 : 0);
  function drawTargets(list, slow) {
    if (slow) { // choose labels: most important first, none on top of another or on the eye
      boxes.length = 0;
      for (const t of [...list].sort((a, b) => rank(b) - rank(a))) {
        const m = marker(t); let show = !t.focus && t.on && (t.primary || t.threat || t.kind !== 'formation') && t.kind !== 'planet', left = false;
        if (show) {
          const s = `${t.name}, ${dist(t.dist)}`, w = s.length * 6.4 + 18; left = t.x + w > W - 8; const x = left ? t.x - w : t.x, y = t.y - 10;
          const dx = clamp(W / 2, x, x + w) - W / 2, dy = clamp(H / 2, y, y + 20) - H / 2;
          show = Math.hypot(dx, dy) > R + 36 && !boxes.some(b => x < b[0] + b[2] && x + w > b[0] && y < b[1] + 20 && y + 20 > b[1]) && !zones.some(z => x < z[2] && x + w > z[0] && y < z[3] && y + 20 > z[1]);
          if (show) { boxes.push([x, y, w]); text(m.label, s); }
        } else if (!t.on && t.primary) { show = true; left = Math.cos(t.ang) < 0; text(m.label, dist(t.dist)); const lx = W / 2 + Math.cos(spread(t.ang)) * (R + 47); if (left ? lx < 75 : lx > W - 75) show = false; }
        m.show = show; m.left = left; m.showOn = t.on;
      }
    }
    for (const m of marks.values()) m.live = false;
    for (const t of list) {
      const m = marker(t); m.live = true;
      const gl = SHIP[t.ship] ? t.ship : t.kind; if (m.kind !== gl) { m.kind = gl; m.use.setAttribute('href', '#g-' + gl); }
      const cls = `mk k-${t.kind} d${t.det}${t.focus ? ' f' : ''}${t.primary ? ' p' : ''}${t.threat ? ' th' : ''}${m.left ? ' left' : ''}`; if (m.cls !== cls) m.e.className = m.cls = cls;
      const hideEdge = !t.on && !t.primary && !t.threat && !t.focus; const mode = hideEdge ? 0 : t.on ? 1 : 2;
      if (m.mode !== mode) { m.mode = mode; m.e.style.visibility = mode ? '' : 'hidden'; m.svg.style.display = mode === 1 ? '' : 'none'; m.arrow.style.display = mode === 2 ? '' : 'none'; }
      const ring = t.on && (t.focus || t.primary && t.size > 40); if (m.ringOn !== ring) { m.ringOn = ring; m.ring.style.display = ring ? '' : 'none'; }
      if (ring) { const z = Math.round(clamp(t.size, 28, Math.min(W, H) * .5)); if (m.z !== z) { m.z = z; m.ring.style.width = m.ring.style.height = z + 'px'; } }
      const lab = !!m.show && m.showOn === t.on; if (m.lab !== lab) { m.lab = lab; m.label.style.display = lab ? '' : 'none'; }
      if (mode === 1) m.e.style.transform = `translate(${t.x.toFixed(1)}px,${t.y.toFixed(1)}px)`;
      else if (mode === 2) { // off-screen contacts orbit the eye, so attention never has to leave the centre
        const q = R + 47 + 0, p = spread(t.ang), x = W / 2 + Math.cos(p) * q, y = H / 2 + Math.sin(p) * q; m.e.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`; const d = Math.round(t.ang * 57.3); if (m.rot !== d) { m.rot = d; m.arrow.style.transform = `rotate(${d}deg)`; }
      }
    }
    for (const [k, m] of marks) if (!m.live) { m.e.hidden = true; m.show = false; marks.delete(k); pool.push(m); }
  }

  // ---------- The strike: the line you are drawing, and the time left to draw it ----------
  const line = $('path'), TONE = { '': ICE, cost: AMBER, stop: RED, dead: '#7d919c' }; let drawn = false;
  // The next strike, shown on the targets: numbers to sweep over in order, a dot that does it, and an arrow at the edge for what is out of view
  const wayE = $('way'), wayN = [0, 1, 2].map(() => { wayE.insertAdjacentHTML('beforeend', '<g><path d="M24 -7l9 7l-9 7"/><circle r="17"/><text y="6" text-anchor="middle"></text></g>'); const e = wayE.lastElementChild; return { e, arrow: e.children[0], t: e.children[2] }; }), wayL = wayE.children[0], wayD = wayE.children[1];
  function drawWay(way) {
    const e = $('how'); if (e.hidden !== !way) { e.hidden = !way; wayE.style.display = way ? '' : 'none'; } if (!way) return; text(e, way.text); flag(e, 'danger', way.text.startsWith('Get out')); const l = way.pts, n = v => v.toFixed(1), vis = (x, on) => { if (x._on !== on) { x._on = on; x.style.display = on ? '' : 'none'; } }; let o = '', sum = 0; const seg = [];
    for (let i = 1; i < l.length; i++) { const a = l[i - 1], b = l[i]; if (!a.front || !b.front) continue; o += `M${n(a.x)} ${n(a.y)}L${n(b.x)} ${n(b.y)}`; const q = Math.hypot(b.x - a.x, b.y - a.y); seg.push([a, b, q]); sum += q; }
    vis(wayL, !!o); if (o) wayL.setAttribute('d', o); let dot = false; if (sum && !calm) { let t = clock / 2.2 % 1.25 * sum; for (const [a, b, q] of seg) { if (t <= q) { const k = t / q; wayD.setAttribute('transform', `translate(${n(a.x + (b.x - a.x) * k)} ${n(a.y + (b.y - a.y) * k)})`); dot = true; break; } t -= q; } } vis(wayD, dot);
    wayN.forEach((m, i) => { const a = l[i]; vis(m.e, !!a && !a.done); if (!a || a.done) return; let { x, y } = a; vis(m.arrow, !a.on); if (!a.on) { const c = Math.cos(a.ang), s = Math.sin(a.ang), k = Math.min((W / 2 - 34) / Math.max(1e-3, Math.abs(c)), (H / 2 - (s < 0 ? 130 : 40)) / Math.max(1e-3, Math.abs(s)), Math.max(R + 90, Math.min(W, H) * .42)); x = W / 2 + c * k; y = H / 2 + s * k; m.arrow.setAttribute('transform', `rotate(${n(a.ang * 57.3)})`); } m.e.setAttribute('transform', `translate(${n(x)} ${n(y)})`); text(m.t, a.n); });
  }
  function drawPlan(p, way) {
    if (p) for (const b of $('powers').children) { const v = p.powers[b.dataset.p]; if (b.dataset.v !== String(v)) { b.dataset.v = v; b.hidden = !v; b.setAttribute('aria-pressed', v === 3); } }
    drawWay(way); if (!p) { if (drawn) { line.innerHTML = ''; drawn = false; } return; } drawn = true; let o = '', last = null; const q = 2 * Math.PI * (R + 14), n = v => v.toFixed(1);
    for (const a of p.offer) o += `<path d="M${n(a.x)} ${n(a.y - 6)}l6 6l-6 6l-6 -6z" stroke="${TONE[a.state]}" stroke-width="1.4"/>`;
    for (const a of p.pts) { if (!a.front) { last = null; continue; } const c = TONE[a.state]; if (last) o += `<path d="M${n(last.x)} ${n(last.y)}L${n(a.x)} ${n(a.y)}" stroke="${c}"/>`; o += `<circle cx="${n(a.x)}" cy="${n(a.y)}" r="${a.state === 'stop' ? 13 : 9}" stroke="${c}"/>`; if (a.state === 'stop') o += `<path d="M${n(a.x - 6)} ${n(a.y - 6)}l12 12m0-12l-12 12" stroke="${c}"/>`; if (a.power) o += `<circle cx="${n(a.x)}" cy="${n(a.y)}" r="4" fill="${ICE}" stroke="none"/><text x="${n(a.x + 16)}" y="${n(a.y + 5)}">${a.power}</text>`; last = a; }
    // Under the eye: what the line ends on, or why it is not white, and its price
    const k = p.pts.length, bad = p.why && p.pts.some(a => a.state === 'stop'), say = (y, t, c, big) => { o += `<text class="${big ? 'big' : ''}" x="${W / 2}" y="${n(H / 2 + R + y)}" text-anchor="middle" style="fill:${c}">${t}</text>`; };
    say(44, p.note || p.why || p.name || 'Sweep across a target', p.note ? ICE : bad ? '#ff9a84' : p.why ? AMBER : ICE, 1);
    say(64, !k ? 'or let go to dash ahead' : `${k} ${k > 1 ? 'targets' : 'target'}, ${p.free ? 'free' : Math.round(p.cost * 100) + ' energy'}`, '#c3d5de');
    o += `<circle cx="${W / 2}" cy="${H / 2}" r="${R + 14}" stroke="${ICE}" stroke-dasharray="${n(q * p.t)} ${n(q)}" transform="rotate(-90 ${W / 2} ${H / 2})"/>`;
    for (let i = 0; i < p.max; i++) o += `<rect x="${n(W / 2 - p.max * 6 + i * 12 + 2)}" y="${n(H / 2 + 34)}" width="8" height="5" stroke="none" fill="${i < p.pts.length ? ICE : '#cfeaff40'}"/>`; line.innerHTML = o;
  }

  // ---------- Frame ----------
  const cd = { pulse: [$('pulse')], scan: [$('scan')] };
  for (const e of $('abilities').children) cd[e.dataset.c].push(e, e.querySelector('i'));
  const cues = { pulse: cd.pulse, scan: cd.scan, strike: [$('strike')] }, steps = [...$('steps').children];
  let counterKey = '', hintT = 0;
  function slowPart(s) {
    steps.forEach((e, i) => { const v = (s.steps?.[i] || 0).toFixed(2); if (e._v !== v) { e._v = v; e.style.setProperty('--v', v); } flag(e, 'done', +v >= 1); flag(e, 'now', i === s.step); if (i === s.step) e.setAttribute('aria-current', 'step'); else e.removeAttribute('aria-current'); });
    for (const k in cues) for (const e of cues[k].slice(0, 2)) flag(e, 'cue', s.cue === k);
    text($('objective'), s.objective || ''); const hi = $('hint'), hs = s.hint || ''; if (seen.get(hi) !== hs) { text(hi, hs); hintT = clock; flag(hi, 'long', hs.length > 30); } flag(hi, 'old', hs.length > 30 && clock - hintT > 14);
    text($('count'), s.ships ? num(s.ships) + ' ships' + (s.cutOff ? `, ${s.cutOff} ${s.cutOff > 1 ? 'formations' : 'formation'} cut off` : '') : '');
    text($('spd'), num(s.speed) + ' m/s'); text($('mode'), s.mode || ''); flag($('motion'), 'fast', s.boosting);
    const st = $('status'); text(st, s.tethers ? `${s.tethers} ${s.tethers > 1 ? 'tethers hold' : 'tether holds'} you` : s.boosting && s.shield > 0 && s.breachSpeed && titleT <= 0 && !(s.hint || '').includes(num(s.breachSpeed)) ? `Shield breaks at ${num(s.breachSpeed)} m/s` : s.tracked ? `${num(s.tracked)} tracking you` : ''); flag(st, 'danger', s.tethers);
    const ck = (s.counters || []).map(c => c.name).join('|'); if (ck !== counterKey) { counterKey = ck; $('counters').replaceChildren(...(s.counters || []).map(c => el('span', '', c.name))); }
    const ie = $('ignite'), iv = s.ignite; if (ie.hidden !== !iv) ie.hidden = !iv;
    if (iv) { const [r1, r2] = ie.children, put = (r, l, v, bad) => { const on = v != null; if (r.hidden === on) r.hidden = !on; if (!on) return; text(r.firstElementChild, l); const w = v.toFixed(3); if (r._v !== w) { r._v = w; r.lastElementChild.style.setProperty('--v', w); } flag(r, 'bad', bad); };
      put(r1, iv.depth != null ? 'Depth' : iv.left != null ? `${Math.ceil(iv.left)} s` : `Seed ${Math.floor(iv.v * 100)}%`, iv.depth ?? (iv.left != null ? iv.left / 14 : iv.v), iv.left != null); put(r2, 'Shaft', iv.w ?? null, iv.cut); }
    const ev = $('evolve'), pts = s.evoPoints || 0; if (ev.hidden === pts > 0) ev.hidden = !pts; text(ev.firstElementChild, String(pts)); ev.ariaLabel = `Evolve, ${pts} ready`;
    const f = (s.targets || []).find(t => t.focus), ro = $('readout'); focused = !!f;
    if (f) { text(ro.firstElementChild, f.det < 2 && f.kind !== 'planet' ? 'Unclassified contact' : f.name === 'Formation' && SHIP[f.ship] ? SHIP[f.ship].name : f.name); text(ro.lastElementChild, dist(f.dist) + (f.det > 2 && f.hp != null && f.hp < 1 ? `, ${Math.ceil(clamp(f.hp, 0, 1) * 100)}% intact` : '') + (f.linked ? (f.kind === 'citadel' ? '\nLinked. Cut its relays first.' : '\nLinked. Cut its relay first.') : f.info ? (SHIP[f.ship]?.hint ? ', ' : '\n') + f.info : '') + (SHIP[f.ship]?.hint ? '\n' + SHIP[f.ship].hint : '')); }
    for (const k in cd) { // cooldown: 0 ready .. 1 just used; null = ability not available
      const v = s.cooldowns?.[k], [btn, key, bar] = cd[k], off = v === null; if (btn.hidden !== off) btn.hidden = key.hidden = off; if (off) continue;
      const c = clamp(v || 0, 0, 1).toFixed(2); if (btn._c === c) continue; btn._c = c; btn.style.setProperty('--cd', 1 - c); bar.style.transform = `scaleX(${1 - c})`; flag(btn, 'wait', c > 0); flag(key, 'wait', c > 0);
    }
    drawNet(s);
  }
  function update(dt, s) {
    clock += dt; const slow = (slowT -= dt) <= 0; if (slow) slowT = .1;
    band(dt);
    if (body.dataset.screen !== 'play' || !s) { drawPlan(null); return; } drawPlan(s.plan, s.quiet ? null : s.way); flag(body, 'thinking', s.plan); flag(body, 'quiet', s.quiet);
    const c = s.chain && s.chain.n > 0 ? s.chain : null, ce = $('chain'); flag(ce, 'on', c); kick = Math.max(0, kick - dt * 5);
    if (c) {
      if (c.n > chainN) kick = 1; if (c.n !== chainN) { chainN = c.n; text(ce.firstElementChild, String(c.n)); text(ce.lastElementChild, c.bonus >= .005 ? `+${Math.round(c.bonus * 100)}% speed` : 'in a row'); }
      const z = (.62 + .5 * clamp((c.bonus || 0) / .3, 0, 1) + (calm ? 0 : .22 * kick)).toFixed(3); if (ce._z !== z) { ce._z = z; ce.firstElementChild.style.transform = `scale(${z})`; }
    } else chainN = 0;
    drawIris(s, dt); drawTargets(s.targets || [], slow);
    const p = s.prograde, pe = $('prograde'); if (pe._on !== !!p) { pe._on = !!p; pe.style.display = p ? '' : 'none'; } if (p) pe.style.transform = `translate(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px)`;
    hurtA = Math.max(0, hurtA - dt * 1.8); hitA = Math.max(0, hitA - dt * 5);
    const press = Math.max(0, s.contain - .6) * 1.5, hv = Math.max(hurtA, press).toFixed(2); if (hv !== seen.get('hurt')) { seen.set('hurt', hv); $('hurt').style.opacity = hv; }
    const ha = hitA.toFixed(2); if (ha !== seen.get('hit')) { seen.set('hit', ha); $('hitmark').style.opacity = ha; }
    if (slow) slowPart(s);
  }

  // ---------- Messages ----------
  // One group in the centre at a time: warnings, then stage titles, then notices, then intercepted traffic. Whoever waits keeps their time.
  // On wide screens traffic has its own corner.
  let cineTimer = 0, focused = false, wide = true, upright = false;
  function band(dt) {
    const cine = body.dataset.screen === 'cine', a = cine ? '' : titleT > 0 ? 'title' : sayT > 0 ? 'say' : '', r = radioT > 0 && (cine || wide || !a);
    fade('titleCard', a === 'title'); fade('say', a === 'say'); fade('radio', r); flag($('readout'), 'on', focused && !(upright && a));
    if (a === 'title') titleT -= dt; else if (a === 'say') sayT -= dt; if (r) radioT -= dt;
  }
  const fade = (id, on) => { if (seen.get(id) !== on) { seen.set(id, on); $(id).style.opacity = on ? 1 : 0; } };
  function say(t, sec = 2.4, tone = '', small = '') {
    const e = $('say'); e.className = tone || ''; e.textContent = t; if (small) e.append(el('small', '', small)); sayT = sec; if (tone === 'danger' || tone === 'adapt') titleT = 0; band(0);
  }
  const GLYPH = '/\\|-_:.+=~';
  function radio(who, t, sec = 5.5, encrypted = false) {
    const e = $('radio'); e.className = encrypted ? 'enc' : ''; e.firstElementChild.textContent = encrypted ? 'Encrypted traffic' : who;
    e.lastElementChild.textContent = encrypted ? t.replace(/[a-z0-9]/gi, () => GLYPH[Math.floor(Math.random() * GLYPH.length)]) : t; radioT = sec; band(0); clearTimeout(cineTimer);
    if (body.dataset.screen === 'cine') cineTimer = setTimeout(() => { radioT = 0; band(0); }, sec * 1000); // no frames are sent during the finale
  }
  function title(big, small = '', sec = 3.5) { const e = $('titleCard'); e.firstElementChild.textContent = big; e.lastElementChild.textContent = small; titleT = big ? sec : 0; band(0); }

  // ---------- Screens ----------
  // The start screen teaches the one verb. Everything else is in the pause menu, and asked for when it is needed
  const VERB = [['Hold', 'Time almost stops', 'M20 6a14 14 0 1 0 .01 0M20 12v8l5 4'], ['Sweep', 'Draw a line through them', 'M7 23l5-5 5 5-5 5zM23 13l5-5 5 5-5 5zM16 20l8-5'], ['Let go', 'You have been through', 'M4 20h17M8 13h8M8 27h8M36 20c-3 5-6 7-9 7a7 7 0 0 1 0-14c3 0 6 2 9 7z']];
  const KEYS = {
    touch: [['Strike', 'hold, sweep, let go. A tap dashes'], ['Powers', 'tap one while holding Strike'], ['Left thumb', 'fly'], ['Right thumb', 'look'], ['Scan', 'read what is ahead'], ['Pulse', 'throw them off, break damaged ships']],
    desk: [['Left button', 'hold, sweep, let go. A click dashes'], ['1 to 4', 'powers, while holding'], ['Mouse', 'look'], ['W A S D, Space, C', 'fly'], ['F, right button', 'scan'], ['R', 'pulse: throw them off, break damaged ships'], ['T', 'evolve'], ['V', 'outside view'], ['P, Esc', 'pause']]
  };
  const pairs = rows => rows.map(([k, v]) => { const d = el('div'); d.append(el('dt', '', k), el('dd', '', v)); return d; });
  $('verb').replaceChildren(...VERB.map(([k, v, d]) => { const li = el('li'); li.innerHTML = `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="${d}"/></svg>`; li.append(el('b', '', k), el('span', '', v)); return li; }));
  function setTouch(on) {
    touch = !!on; body.classList.toggle('touch', touch); $('touch').hidden = !touch; $('keys').replaceChildren(...pairs(KEYS[touch ? 'touch' : 'desk']));
    $('verbHow').textContent = touch ? 'All with your right thumb, on Strike.' : 'All with the left mouse button.';
  }
  function points(n) { for (const id of ['menuEvo', 'endEvo']) { const b = $(id); b.hidden = id === 'endEvo' && !n; b.textContent = n ? `Evolve, ${n} ${n > 1 ? 'points' : 'point'}` : 'Evolve'; } }
  const FOCUS = { intro: 'start', pause: 'resume', evolve: 'evoClose', end: 'next' };
  function show(name) {
    body.dataset.screen = name; if (name === 'play') measure(); for (const id of ['menu', 'evo', 'end']) if (name !== 'play') $(id).scrollTop = 0;
    if (document.activeElement && document.activeElement !== body) document.activeElement.blur();
    if (!touch && FOCUS[name]) $(FOCUS[name]).focus({ preventScroll: true });
  }
  function memory(rows) { // [{ name, v 0..1, counter? }] or [name, v, counter?]
    $('memory').replaceChildren(...rows.map(r => { const [name, v, counter] = Array.isArray(r) ? r : [r.name, r.v, r.counter]; const d = el('div', 'row'), l = el('div', '', name), i = el('i'); if (counter) l.append(el('span', '', `Answered with ${counter.toLowerCase()}`)); i.style.setProperty('--v', Math.round(clamp(v, 0, 1) * 100) + '%'); i.setAttribute('role', 'img'); i.setAttribute('aria-label', Math.round(v * 100) + '% certain'); d.append(l, i); return d; }));
  }
  function results(r) {
    $('end').dataset.won = r.won ? 1 : 0; $('endH').textContent = r.title; $('endP').textContent = r.text; $('next').textContent = r.next || 'Again';
    $('endR').replaceChildren(...pairs(r.rows || [])); $('endM').replaceChildren(...pairs(r.more || []));
  }
  function cine(t) { const p = $('cine').firstElementChild; if (t) p.textContent = t; p.className = t ? 'on' : ''; }

  setTouch(matchMedia('(pointer:coarse)').matches); measure();
  return {
    show, setTouch, update, say, radio, title, memory, results, points, cine,
    ready(label) { const b = $('start'); b.disabled = false; b.textContent = label || 'Begin'; $('axiom').disabled = false; if (!touch) b.focus({ preventScroll: true, focusVisible: false }); },
    fail(t) { const b = $('start'); b.disabled = true; b.dataset.failed = 1; b.textContent = 'Cannot start'; document.querySelector('#intro .lead').textContent = t; show('intro'); },
    hit(kind) { hitA = 1; $('hitmark').style.color = kind === 'kill' || kind === 'ram' ? '#fff' : kind === 'blocked' ? AMBER : ICE; },
    hurt(v = .5) { hurtA = Math.min(1, hurtA + v); },
    adapt(name, tell) { say(`They adapted: ${name}`, 5.5, 'adapt', tell); }
  };
}
