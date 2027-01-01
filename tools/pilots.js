// Scripted pilots for the headless playtest. Injected into the page; they strike the way a person does: hold, sweep, let go.
// siege: comes at shield walls from behind, avoids sappers, takes structures in order. breach: kills two anchors, then goes through the shield.
// naive: strikes whatever is in front of it, again and again, head on. thumb: siege, but through touch events on the Strike button.
// deep: siege, but evolves the powers first and places them: a well in the first formation, mass on structures, turn on shield walls, slip when held.
window.pilot = (frames, style) => {
  const G = game, g = G.g, s = g.strike, H = 1 / 60, F = g.F, P = window.P ||= { wait: 0, plan: null, k: 0, x: 0, y: 0, away: 0 }, V = g.pos.constructor, thumb = style === 'thumb';
  const key = c => { for (const t of ['keydown', 'keyup']) dispatchEvent(new KeyboardEvent(t, { code: c })); }, btn = document.getElementById('strike');
  const ev = (type, on) => { const e = new PointerEvent(type, { pointerId: 5, pointerType: thumb ? 'touch' : 'mouse', button: 0, clientX: P.x, clientY: P.y, bubbles: true, cancelable: true }); Object.defineProperty(e, 'timeStamp', { value: P.clock = (P.clock || 1000) + 16 }); on.dispatchEvent(e); };
  const press = () => { P.x = innerWidth * .9; P.y = innerHeight * .8; ev('pointerdown', btn); }, letGo = () => ev('pointerup', window);
  const c = new V(), wall = (f, from) => s.wall(from, f.center);
  // What a thoughtful player would draw: the way round Hespera, then formations worth cutting, then the structure
  function think() {
    let t = g.goal(); const w = g.S.wardens.find(x => x.alive && x.tether), n = g.anchorsUp(); if (style === 'breach' && !g.aegis() && n <= 2 && g.stage === 2) t = g.nearTap(); if (t?.linked && t.linkFrom?.alive && style !== 'naive') t = t.linkFrom; if (w && style !== 'naive') t = w;
    if (g.ig.phase === 'hold') { const cs = g.ig.crews.slice().sort((a, b) => (b.cutting ? 1 : 0) - (a.cutting ? 1 : 0)); t = cs[0] || null; if (cs[1]) return cs.slice(0, 3); if (!t) return []; }
    const max = s.reach(), o = [], from = g.pos.clone(), fs = F.formations.filter(f => f.alive > 3 && !(f.subverted > 0));
    const clear = (p, tap) => { const L = p.clone().sub(from), l = L.length(); L.normalize(); const b = -from.dot(L); return tap ? from.clone().sub(p).dot(p) > 0 : b <= 0 || b >= l || from.clone().addScaledVector(L, b).length() > 43500; };
    while (o.length < max - (t ? 1 : 0)) { let best = null, m = style === 'naive' ? 40000 : 16000; for (const f of fs) { if (o.includes(f)) continue; const d = f.center.distanceTo(from); if (d > m || !clear(f.center)) continue; if (style !== 'naive' && (f.kind === 'sapper' || wall(f, from) && !(style === 'deep' && g.has('turn')))) continue; if (style !== 'naive' && t && (t.pos || t.center).distanceTo(f.center) > (t.pos || t.center).distanceTo(g.pos) + 4000) continue; m = d; best = f; } if (!best) break; o.push(best); from.copy(best.center); if (o.length >= 3) break; }
    if (style !== 'naive' && o.length < max - 1 && g.stage) { const w = g.S.ships.filter(e => g.navy.up(e) && !(t?.pos === e.pos) && e.pos.distanceTo(from) < 14000 && clear(e.pos)).sort((x, y) => x.pos.distanceTo(from) - y.pos.distanceTo(from))[0]; if (w) { o.push(w); from.copy(w.pos); } } // a warship on the way
    if (t?.center) { if (!o.includes(t)) o.push(t); } else if (t && !(t.type === 'tap' && t.det < 3) && t.pos.distanceTo(g.pos) < 84000 && clear(t.pos, t.type === 'tap')) o.push(t); else if (t) P.away = 1; return o;
  }
  for (let i = 0; i < frames && G.state === 'play'; i++) {
    P.k += H; const evo = P.points !== g.save.points && (P.points = g.save.points, P.tree = g.evolution(), 1) && (style === 'deep' ? ['well', 'mass', 'turn', 'slip', 'recur', 'multi', 'chain', 'dread', 'wake', 'snap', 'deep', 'skin'] : ['chain', 'multi', 'wake', 'skin', 'snap', 'deep', 'crush', 'insight', 'dread']).find(id => !g.has(id) && P.tree.some(e => e.id === id && e.state === 'open' && e.cost <= g.save.points)); if (evo && style !== 'naive') g.evolve(evo);
    const ig = g.ig; if (ig.inside) { // down the shaft: line up with the widest part of the next opening. breach holds Strike and smashes through
      const o = ig.gates.find(x => x.on && !x.gone && x.d > ig.s); let bx = 0, by = 0, bo = -1e9; if (o) { const eta = (o.d - ig.s) / Math.max(800, ig.v), k = { kind: o.kind, a: o.a + o.w * eta }; for (let r = 0; r < 340; r += 60) for (let q = 0; q < 24; q++) { const x = Math.cos(q / 24 * 6.283) * r, y = Math.sin(q / 24 * 6.283) * r, m = Math.min(G.gateOpen(k, x, y), 120) - Math.hypot(x - ig.tx, y - ig.ty) * .05; if (m > bo) { bo = m; bx = x; by = y; } } }
      const lim = .7 / 60, cl = v => Math.max(-lim, Math.min(lim, v)); if (style !== 'breach') { g.I.dx = -cl((bx - ig.tx) / G.T.ign.look); g.I.dy = cl((by - ig.ty) / G.T.ign.look); } else if (!g.I.push) press();
      G.step(H); continue;
    } else if (g.I.push && !s.focus) letGo();
    if (ig.phase === 'escape') { if (s.focus) letGo(); else if (!s.run) { G.aim(g.pos.clone().multiplyScalar(3)); press(); } G.step(H); continue; }
    if (s.focus) {
      const next = P.plan[P.at]; if (next && s.chain.some(x => (x.f || x.e) === next)) { P.at++; P.stuck = 0; if (style === 'deep') { const x = s.last(), id = x.e ? 'mass' : x.f.kind === 'bulwark' ? 'turn' : g.contain > 40 ? 'slip' : P.at === 1 ? 'well' : 'turn', n = ['slip', 'mass', 'well', 'turn'].indexOf(id) + 1; if (g.has(id)) { key('Digit' + n); if (x.p) (P.used ||= {})[id] = (P.used[id] || 0) + 1; } } } const q = P.plan[P.at];
      if (!q || (P.stuck = (P.stuck || 0) + 1) > 70 || s.chain.length >= s.reach()) letGo();
      else { const p = (q.center || q.pos).clone().sub(g.pos).normalize(), x = p.dot(g.right), y = p.dot(g.up), z = Math.max(.05, p.dot(g.fwd)), k = .09; const dx = Math.max(-k, Math.min(k, Math.atan2(x, z) * .4)), dy = Math.max(-k, Math.min(k, y * .4)); if (p.dot(g.fwd) < 0) { G.g.quat.setFromRotationMatrix(G.camera.matrixWorld.clone().lookAt(g.pos, (q.center || q.pos), new V(0, 1, 0))); } else if (thumb) { P.x += dx / .0046; P.y -= dy / .0046; ev('pointermove', window); } else { G.look(dx, dy); } }
    } else if (!s.run && !s.wake) {
      if ((g.tethers || g.contain > 45 || g.shellOn || g.navy.ripe(G.T.pulseR)) && g.energy > 32 && P.k > (P.pulse || 0) && style !== 'naive') { key('KeyR'); P.pulse = P.k + 2; }
      if (P.k > (P.scan || 0) && style !== 'naive') { P.scan = P.k + 2.5; const t = g.goal(); if (!g.decoded || t && t.det < 3) { if (t) G.aim(t.pos); if (!g.scanE && g.energy > 60) key('KeyF'); } }
      if ((P.wait -= H) <= 0 && (g.energy > (style === 'naive' ? 10 : 45) || g.contain > 45 && (g.energy > 8 || s.dashT <= 0) && style !== 'naive')) { P.away = 0; P.plan = think(); if (g.contain > 45 && g.energy < 45 && style !== 'naive') { P.plan = []; G.aim(g.pos.clone().multiplyScalar(2)); } else if (!P.plan.length || P.away && P.plan.length < 2) { const t = g.ig.phase === 'hold' ? null : g.goal(); if (t) { const L = t.pos.clone().sub(g.pos), l = L.length(); L.normalize(); const b = -g.pos.dot(L), q = g.pos.clone().addScaledVector(L, b); G.aim(b > 0 && b < l && q.length() < 46000 ? q.setLength(64000) : t.pos); } P.plan = []; } P.at = P.stuck = 0; press(); P.wait = style === 'naive' ? .2 : .8; }
    }
    const drift = !s.focus && !s.run && !s.wake && g.stage > 1 && style !== 'naive'; if (drift !== P.drift) { P.drift = drift; dispatchEvent(new KeyboardEvent(drift ? 'keydown' : 'keyup', { code: 'KeyD' })); }
    G.step(H);
  }
  return G.s;
};
