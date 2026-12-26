// Checks the rules of Core Ignition one by one, with the shield already gone. Injected by tools/playtest.py.
window.ignite = () => {
  const G = game, g = G.g, N = g.ign, H = 1 / 60, r = {}, key = (c, on) => dispatchEvent(new KeyboardEvent(on ? 'keydown' : 'keyup', { code: c }));
  const step = (sec, until = () => false, safe = true) => { let i = 0; for (; i < sec * 60 && G.state === 'play' && !until(); i++) { if (safe) g.contain = 0; G.step(H); } return i / 60; };
  const start = () => { key('ShiftLeft', false); document.getElementById('restart').click(); G.auto = false; G.opt.auto = false; g.S.anchors.forEach(e => { e.alive = false; }); g.S.wardens.forEach(e => { e.alive = false; e.dead = true; }); g.S.citadel.alive = false; g.P.shield.set(0); g.stage = 3; };
  const dive = (i, over = true) => { const t = g.S.taps[i]; g.cam = null; g.pos.copy(t.pos).setLength(t.pos.length() + 9000); G.aim(t.pos); g.vel.copy(g.fwd).multiplyScalar(over ? 8900 : 2000); g.energy = 100; key('ShiftLeft', over); step(4, () => N.sites[i].lit); key('ShiftLeft', false); g.cam = null; };
  const away = () => { g.pos.set(0, -90000, 0); g.vel.set(0, 0, 0); };
  start(); dive(0, false); r.slow = N.state;                                                     // too slow: nothing
  start(); dive(0); r.seeded = [N.state, G.state, g.pos.length() > 41000, g.vel.dot(g.fwd) > 3000]; // burns, the run goes on, thrown clear and facing the way out
  away(); r.lost = { after: step(90, () => !N.sites[0].lit), deepest: N.depth }; step(1); r.cooled = step(80, () => N.state === 'idle'); // nobody defends it: quenched, then cold
  // Defended: whenever a crew works, it dies. How long one, two and three seeds take
  const defended = n => { start(); for (let i = 0; i < n; i++) dive(i); away(); return step(120, () => { for (const s of N.sites) if (s.working && s.choke > .25) g.F.within(s.crew.center, 3000, j => g.F.kill(j, null, 'wave')); return N.state === 'gone'; }); };
  r.burn = [1, 2, 3].map(defended);
  r.hold = (() => { const e = g.end; for (let i = 0; i < 30; i++) { g.contain = 99; G.step(H); } return [e, g.end, g.contain < 100]; })(); // past stopping: cannot be contained
  r.end = [step(20, () => false, false), g.end, G.state]; for (let i = 0; i < 44 * 60 && G.state === 'cine'; i++) G.step(H); r.finale = G.state;
  start(); r.reset = [N.state, N.depth, N.sites.some(s => s.lit || s.crew)];
  return r;
};
