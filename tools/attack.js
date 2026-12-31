// Checks that a formation ordered to strike really reaches the probe (command() in src/fleet.js), on an empty stage with fixed dice. Injected by tools/playtest.py.
window.attack = () => {
  const G = game, g = G.g, F = g.F, V = g.pos.constructor, dice = Math.random; let sd = 1;
  document.getElementById('restart').click(); G.auto = false; F.reset(); F.fireRate = 0; Math.random = () => (sd = sd * 16807 % 2147483647) / 2147483647;
  const probe = { pos: new V(0, 0, 90000), vel: new V() }, f = F.spawn({ n: 60, at: new V(12000, 0, 90000), shape: 'cone', order: 'strike' }), states = []; let closest = 1e9, farthest = 0;
  for (let i = 0; i < 40 * 60; i++) { F.update(1 / 60, probe); const d = f.center.distanceTo(probe.pos); closest = Math.min(closest, d); farthest = Math.max(farthest, d); if (states.at(-1) !== f.state) states.push(f.state); }
  Math.random = dice; return { closest, farthest, states };
};
