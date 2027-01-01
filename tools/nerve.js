// Checks what fear makes formations do (src/nerve.js), on an empty stage with fixed dice. Injected by tools/playtest.py.
window.nerve = () => {
  const G = game, g = G.g, F = g.F, V = g.pos.constructor, H = 1 / 60, dice = Math.random, r = {}, C = G.T.nerve;
  const step = (s, until = () => false) => { let i = 0; for (; i < s * 60 && !until(); i++) { g.contain = Math.min(g.contain, 40); G.step(H); } return i / 60; };
  const stage = () => { Math.random = dice; document.getElementById('restart').click(); G.auto = false; F.reset(); g.navy.clear(); g.stage = 2; g.pos.set(0, 0, 90000); g.vel.set(0, 0, 0); for (const e of g.S.all) if (e.type === 'warden' || e.type === 'carrier') e.alive = false; g.net.launchT = 1e9; };
  const put = (x, y, z, n = 60) => F.spawn({ n, at: new V(x, y, z), shape: 'sphere', order: 'hold', r: 700 });
  const cut = (f, n) => { for (let i = 0; i < n; i++) F.kill(f.m[i], null, 'ram'); };
  stage(); const hit = put(0, 0, 84000), near = put(5000, 0, 84000), far = put(0, 60000, 60000); step(.1); near.grit = far.grit = 1; const n0 = near.nerve, f0 = far.nerve; cut(hit, 45); step(.05); r.near = n0 - near.nerve; r.far = f0 - far.nerve;
  stage(); { const f = put(0, 0, 84000), w = put(3000, 0, 84000); step(.1); w.grit = 1; w.nerve = .6; const d = w.center.distanceTo(g.pos); cut(f, 45); step(4.5); r.recoil = w.center.distanceTo(g.pos) - d; }
  stage(); { const f = put(0, 0, 84000); step(.1); const d = f.center.distanceTo(g.pos); f.nerve = .1; Math.random = () => .99; step(.05); Math.random = dice; step(15); r.ran = f.center.distanceTo(g.pos) - d; r.back = 15 + step(60, () => !f.fled); }
  const vow = first => { stage(); const f = put(0, 0, 84000); step(.1); f.nerve = .1; Math.random = () => 0; step(.05); Math.random = dice; if (!f.vow) return -1; const p = g.pain; F.fireRate = 0; if (first) cut(f, f.alive - 2); const o = F.onFire; F.onFire = () => {}; step(15, () => !f.vow); F.onFire = o; return g.pain - p; };
  r.vowHold = vow(false); r.vowCut = vow(true);
  stage(); { const f = put(0, 0, 84000); step(.1); f.nerve = .1; Math.random = () => .99; step(.05); Math.random = dice; const ran = f.fled > 0; g.stage = 3; step(.05); r.last = ran && !f.fled; }
  stage(); document.getElementById('restart').click(); r.reset = g.nerve.broke === 0 && F.formations.every(f => (f.nerve ?? 1) === 1);
  return r;
};
