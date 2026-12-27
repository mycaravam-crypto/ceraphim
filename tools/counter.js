// Checks how the Compact answers the powers (src/network.js, src/powers.js): only after repeated use it could see, announced before it works,
// weaker but never useless, and always with an opening. Injected by tools/playtest.py.
window.counter = () => {
  const G = game, g = G.g, F = g.F, S = g.S, N = g.net, T = G.T, V = g.pos.constructor, H = 1 / 60, bad = [], ok = (v, t) => { if (!v) bad.push(t); }, out = {}, all = ['well', 'turn', 'mass', 'slip'];
  const step = s => { for (let i = 0; i < s * 60; i++) { g.contain = 0; g.energy = 100; G.step(H); } };
  const stage = () => { g.devolve(); for (const k of all) g.save.evo[k] = 1; document.getElementById('restart').click(); G.auto = false; F.reset(); g.stage = 2; g.pos.set(0, 0, 160000); g.vel.set(0, 0, 0); for (const e of S.all) if (e.type === 'warden' || e.type === 'carrier') e.alive = false; for (const k in N.mem) N.mem[k] = 0; N.launchT = 1e9; };
  const put = (z, n = 60, kind = 'dart', shape = 'sphere') => F.spawn({ n, at: new V(0, 0, z), shape, kind, order: 'hold', r: 700, region: 1 });
  const on = k => { N.act[k] = { t: 0, pain: 0, raw: 0 }; N.mem[k] = 1; N.evalT = 1e9; }, use = (k, f) => g.powers.fire({ p: k, f, e: f ? undefined : S.anchors[0] }, f ? f.center.clone() : g.pos.clone());

  // Learning: once is not a habit, unseen is not known, and there is a warning
  for (const k of all) {
    const f0 = () => { stage(); return put(150000, 60); }; let f = f0(); step(.1); use(k, k === 'turn' || k === 'well' ? f : null); N.evalT = 0; step(.1); ok(!N.plan, `${k}: answered after one use`);
    f = f0(); put(148000); step(.1); for (let i = 0; i < 3; i++) use(k, k === 'turn' || k === 'well' ? f : null); N.evalT = 0; step(.1); ok(N.plan === k, `${k}: never answered`); ok(!N.act[k] && N.planT > 5, `${k}: no warning before it works`); step(8); ok(N.act[k], `${k}: planned but never used`);
    stage(); step(.1); for (let i = 0; i < 3; i++) use(k, null === f ? f : k === 'turn' ? put(20000) : null); ok(N.mem[k] < .01, `${k}: learned without a witness`); g.powers.reset();
  }
  // Well: catches less, still catches; opens walls
  const caught = c => { stage(); if (c) on('well'); const f = put(120000, 60), far = put(126500, 60); step(2); const p = f.center.clone().add(new V(1000, 0, 0)); g.powers.fire({ p: 'well', f }, p); const k = g.stats.ships; step(T.wellLife + 1); return g.stats.ships - k; };
  out.well = [caught(false), caught(true)]; ok(out.well[1] < out.well[0] * .85, 'well: loose order does not help them'); ok(out.well[1] > 0, 'well: useless against loose order');
  const walled = c => { stage(); if (c) on('well'); const f = put(120000, 60, 'bulwark', 'wall'); step(.5); return !!g.strike.wall(f.center.clone().addScaledVector(f.fz, 6000), f.center); }; ok(walled(false), 'a shield wall does not stop a strike'); ok(!walled(true), 'well: loose order keeps its walls');
  // Turn: shorter, still there; slower fire
  const turned = c => { stage(); if (c) on('turn'); const f = put(150000); step(.1); use('turn', f); return [f.subverted, f.rate]; }; out.turn = [turned(false)[0], turned(true)[0]]; ok(out.turn[1] < out.turn[0] && out.turn[1] > 5, 'turn: not shorter, or useless'); ok(turned(true)[1] < turned(false)[1], 'turn: challenge codes cost them nothing');
  // Mass: between a plain hit and a full one; slower guns
  const hit = (p, c) => { stage(); if (c) on('mass'); const e = S.anchors.find(e => e.alive); S.relays.forEach(r => { r.alive = r.index === 1; }); e.linked = false; e.linkFrom = null; const o = e.pos.clone().normalize().cross(new V(0, 1, 0)).normalize(); g.pos.copy(e.pos).addScaledVector(o, 9000); g.old.copy(g.pos); G.aim(e.pos); const s = g.strike; s.hold(); s.chain.push({ e, p }); s.go(); for (let i = 0; i < 90 && s.run; i++) G.step(H); return e.max - e.hp; };
  out.mass = [hit(null, false), hit('mass', true), hit('mass', false)].map(Math.round); ok(out.mass[0] < out.mass[1] && out.mass[1] < out.mass[2], 'mass: bracing is not between a plain and a full heavy hit');
  // Slip: walls and mines stay harmless, containment still falls, tethers hold but reach less far
  const slip = c => { stage(); if (c) on('slip'); const w = S.wardens[0]; w.alive = true; w.tether = true; g.contain = 50; use('slip', null); return [w.tether, g.contain]; }; { const a = slip(false), b = slip(true); out.slip = [50 - a[1], 50 - b[1]]; ok(!a[0] && b[0], 'slip: tethers wrong'); ok(b[1] > a[1] && b[1] < 50, 'slip: containment wrong'); }
  const reach = c => { stage(); if (c) on('slip'); const w = S.wardens[0]; w.alive = true; w.tether = false; w.wind = 0; w.stun = 0; w.pos.copy(g.pos).add(new V(0, 5500, 0)); w.vel.set(0, 0, 0); for (let i = 0; i < 90; i++) { w.pos.copy(g.pos).add(new V(0, 5500, 0)); step(H); } return w.tether; }; ok(reach(false), 'slip: a warden at 5.5 km does not hold'); ok(!reach(true), 'slip: woven tethers reach as far as before');
  // Never without a relay, never more than two at once
  stage(); on('well'); S.relays.forEach(r => { r.alive = false; }); step(.1); ok(!N.knows('well'), 'an answer survives without any relay');
  stage(); g.devolve(); for (const k of ['impact', 'well']) on(k); N.plan = 'turn'; N.planT = 0; N.mem.turn = 1; put(150000); step(.1); ok(Object.keys(N.act).length <= 2, 'more than two countermeasures');
  g.save.points = T.gain.start; g.save.evo = {}; G.apply({});
  return { bad, out };
};
