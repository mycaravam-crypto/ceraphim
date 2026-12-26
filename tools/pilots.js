// Scripted pilots for the headless playtest. Injected into the page; they use the same keys a person has.
// siege: scans, dives through anchors in overdrive, recovers, then rams a core tap. Uses the pulse when held.
// breach: kills two anchors, then goes through the shield at speed. bolts: never uses overdrive until the end. naive: flies straight in, no tactics.
window.pilot = (frames, style) => {
  const G = game, g = G.g, key = (c, on) => dispatchEvent(new KeyboardEvent(on ? 'keydown' : 'keyup', { code: c })), P = window.P ||= { k: 0, run: true, last: null, t: 0 };
  const V = g.pos.constructor, dist = e => e.pos.distanceTo(g.pos);
  for (let i = 0; i < frames && G.state === 'play'; i++) {
    P.k += 1 / 60; const evo = ['snap', 'chain', 'wake', 'skin', 'deep', 'multi', 'crush'].find(id => !g.has(id) && g.evolution().some(e => e.id === id && e.state === 'open' && e.cost <= g.save.points)); if (evo && style !== 'naive') g.evolve(evo);
    const ig = g.ig; if (ig.inside) { // down the shaft: line up with the widest part of the next opening
      const o = ig.gates.find(x => x.on && !x.gone && x.d > ig.s); let bx = 0, by = 0, bo = -1e9; if (o) { const eta = (o.d - ig.s) / Math.max(800, ig.v), k = { kind: o.kind, a: o.a + o.w * eta }; for (let r = 0; r < 340; r += 60) for (let q = 0; q < 24; q++) { const x = Math.cos(q / 24 * 6.283) * r, y = Math.sin(q / 24 * 6.283) * r, m = Math.min(G.gateOpen(k, x, y), 120) - Math.hypot(x - ig.tx, y - ig.ty) * .05; if (m > bo) { bo = m; bx = x; by = y; } } }
      const lim = .7 / 60, cl = v => Math.max(-lim, Math.min(lim, v)); if (style !== 'breach') { g.I.dx = -cl((bx - ig.tx) / G.T.ign.look); g.I.dy = cl((by - ig.ty) / G.T.ign.look); }
      key('KeyW', false); key('ShiftLeft', style === 'breach'); P.run = true; P.pass = false; G.step(1 / 60); continue; }
    if (ig.phase === 'escape') { G.aim(g.pos.clone().multiplyScalar(3)); key('KeyW', true); key('ShiftLeft', true); if (g.tethers && i % 20 === 0) { key('KeyR', true); key('KeyR', false); } G.step(1 / 60); continue; }
    let t = g.goal(); if (ig.phase === 'hold' && ig.crews.length) { const f = ig.crews.reduce((x, y) => (y.cutting ? 0 : 9000) + y.center.distanceTo(g.pos) < (x.cutting ? 0 : 9000) + x.center.distanceTo(g.pos) ? y : x); t = f.asT ||= { pos: f.center, det: 2, type: 'crew' }; }
    const w = g.S.wardens.find(x => x.alive && x.tether); if (w && style !== 'naive') t = w; const n = g.anchorsUp();
    if (t && t.linked && t.linkFrom?.alive && style !== 'naive') t = t.linkFrom;
    if (style === 'breach' && !g.aegis() && n <= 2 && g.stage === 2) t = g.nearTap(); if (!t) break;
    const p = (t.det === 3 && t.weak?.length ? t.weak[0] : t.pos).clone(), d = dist(t), e = g.energy; let od = false, aim = p;
    // Hespera in the way: go around it
    const L = p.clone().sub(g.pos), len = L.length(); L.normalize(); const b = -g.pos.dot(L); if (b > 0 && b < len) { const q = g.pos.clone().addScaledVector(L, b); if (q.length() < 48000 && !(g.stage === 3 && q.length() > 39000 && p.length() < 45000)) aim = q.setLength(62000); }
    if (style === 'naive') od = e > 5; else {
      if (P.run) { od = style !== 'bolts' || g.stage === 3; if (g.starved || e < 3) P.run = false; if (P.last === t && d < 1500) P.pass = true; if (P.pass && d > (style === 'bolts' ? 3200 : 7000)) { P.run = false; P.pass = false; } } else { if (e > 92) P.run = true; const a = g.pos.clone().sub(p).normalize(); if (style !== 'bolts') aim = g.pos.clone().add(new V(-a.z, .4 * Math.sin(P.k * .5), a.x).multiplyScalar(1000)).addScaledVector(a, d < 14000 ? 900 : -500); }
      if (P.pass) aim = g.pos.clone().add(g.vel); P.last = t; if ((g.tethers || g.contain > 55 || g.shellOn) && e > 28 && i % 20 === 0) { key('KeyR', true); key('KeyR', false); }
      if (i % 150 === 10 && !P.pass && (t.det < 3 || !g.decoded)) { key('KeyF', true); key('KeyF', false); }
    }
    if (t.type === 'tap' && (t.det < 3 || ig.phase === 'hold')) od = false;
    const err = .012 * len * (d < 9000 ? .35 : 1); aim = aim.clone(); aim.x += Math.sin(P.k * 1.7) * err; aim.y += Math.cos(P.k * 2.3) * err; if (i % 3 === 0) G.aim(aim);
    key('ShiftLeft', od); key('KeyW', true); key('KeyD', style === 'bolts' && Math.sin(P.k * .9) > 0); key('KeyA', style === 'bolts' && Math.sin(P.k * .9) <= 0); G.opt.auto = true; G.step(1 / 60);
  }
  return G.s;
};
