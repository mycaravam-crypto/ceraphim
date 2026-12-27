// Measures how steering responds, through the same pointer and key events a person causes. Injected by tools/playtest.py.
window.steer = () => {
  const G = game, g = G.g, H = 1 / 60, deg = 180 / Math.PI, r = {};
  let clock = 1000; const start = () => { document.getElementById('restart').click(); G.auto = false; };
  const step = n => { for (let i = 0; i < n; i++) { g.energy = 100; g.contain = 0; G.step(H); clock += H * 1000; } };
  const touch = (type, x, y) => { const e = new PointerEvent(type, { pointerId: 7, pointerType: 'touch', clientX: x, clientY: y, bubbles: true, cancelable: true }); Object.defineProperty(e, 'timeStamp', { value: clock }); (type === 'pointerdown' ? document.getElementById('pad') : window).dispatchEvent(e); };
  // A swipe of px pixels in t seconds with n move events per frame; returns degrees turned while down, and 1 s after letting go
  const swipe = (px, t, n, rest = 0) => { start(); step(10); const f = g.fwd.clone(), k = Math.round(t / H), x0 = innerWidth * .95; touch('pointerdown', x0, 150); for (let i = 1; i <= k; i++) { for (let j = 1; j <= n; j++) { clock += H * 1000 / n; touch('pointermove', x0 - px * (i - 1 + j / n) / k, 150); } clock -= H * 1000; step(1); } step(rest); const down = g.fwd.angleTo(f) * deg; touch('pointerup', x0 - px, 150); step(60); return [down, g.fwd.angleTo(f) * deg]; };
  r.swipe60 = swipe(150, .2, 1); r.swipe120 = swipe(150, .2, 2); r.held = swipe(150, .2, 1, 20);
  // Slowly steering away from a target the assist has caught
  start(); step(5); { const t = g.S.anchors[1]; t.det = 2; G.aim(t.pos.clone()); step(2); const f = g.fwd.clone(); touch('pointerdown', innerWidth * .9, 150); let x = innerWidth * .9; for (let i = 0; i < 60; i++) { x -= .7; touch('pointermove', x, 150); step(1); } r.away = { asked: 60 * .7 * .0046 * deg, got: g.fwd.angleTo(f) * deg, sel: !!g.sel }; touch('pointerup', x, 150); }
  return r;
};
