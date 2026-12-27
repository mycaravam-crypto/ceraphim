// Checks a phone-sized screen through real touch events: buttons can be reached, the stick flies, two thumbs work at once, a cancelled
// strike does nothing. Injected by tools/playtest.py, which sets the viewport.
window.touchCheck = () => {
  const G = game, g = G.g, H = 1 / 60, $ = id => document.getElementById(id), W = innerWidth, h = innerHeight, bad = []; let clock = 5000;
  const step = n => { for (let i = 0; i < n; i++) { g.energy = 100; g.contain = 0; G.step(H); clock += H * 1000; } }, start = () => { $('restart').click(); G.auto = false; G.opt.auto = false; step(5); };
  const touch = (type, id, x, y, on) => { const e = new PointerEvent(type, { pointerId: id, pointerType: 'touch', clientX: x, clientY: y, bubbles: true, cancelable: true }); Object.defineProperty(e, 'timeStamp', { value: clock }); (on || (type === 'pointerdown' ? document.elementFromPoint(x, y) : window)).dispatchEvent(e); };
  const ok = (v, text) => { if (!v) bad.push(text); };

  // Layout: every control on screen, big enough for a thumb, on top, and clear of the others
  start(); touch('pointerdown', 1, W * .8, h * .3, $('pad')); touch('pointerup', 1, W * .8, h * .3); G.render(.016);
  const box = ['strike', 'pulse', 'scan', 'rise', 'sink', 'pause'].map(id => ({ id, r: $(id).getBoundingClientRect() }));
  for (const { id, r } of box) {
    ok(r.width >= 44 && r.height >= 44, `${id} is only ${r.width.toFixed(0)}x${r.height.toFixed(0)}`); ok(r.left >= 0 && r.top >= 0 && r.right <= W && r.bottom <= h, `${id} leaves the screen`);
    const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); ok(top && $(id).contains(top), `${id} is covered by ${top?.id || top?.tagName}`);
  }
  for (let i = 0; i < box.length; i++) for (let j = 0; j < i; j++) { const a = box[i].r, b = box[j].r, d = Math.hypot(a.left + a.width / 2 - b.left - b.width / 2, a.top + a.height / 2 - b.top - b.height / 2); ok(d >= (Math.min(a.width, a.height) + Math.min(b.width, b.height)) / 2 - 1, `${box[i].id} overlaps ${box[j].id}`); }

  // The stick: push it sideways, the probe goes sideways; let go, it is centred again
  start(); const right = g.right.clone(), fwd = g.fwd.clone(), sx = W * .2, sy = h * .75; touch('pointerdown', 2, sx, sy, $('pad')); touch('pointermove', 2, sx + 60, sy); step(90); const side = g.vel.dot(right);
  ok(side > 300, `stick right gives ${side.toFixed(0)} m/s sideways`);
  // A second thumb looks around while the first still flies
  let x = W * .9; touch('pointerdown', 3, x, h * .35, $('pad')); for (let i = 0; i < 20; i++) { x -= 5; step(1); touch('pointermove', 3, x, h * .35); } step(5); const turned = g.fwd.angleTo(fwd) * 180 / Math.PI, both = g.I.x;
  ok(turned > 10, `looking with the second thumb turned ${turned.toFixed(0)} degrees`); ok(both > .9, 'the second thumb took over the stick'); touch('pointerup', 3, x, h * .35); touch('pointerup', 2, sx + 60, sy); ok(g.I.x === 0, 'the stick did not centre');
  // Strike button: holding slows time, letting go strikes, a cancelled touch (a call, a system gesture) must not strike
  const b = $('strike').getBoundingClientRect(), bx = b.left + b.width / 2, by = b.top + b.height / 2;
  start(); touch('pointerdown', 4, bx, by); step(10); ok(g.strike.focus, 'holding Strike does not slow time'); touch('pointercancel', 4, bx, by); step(2); ok(!g.strike.focus && !g.strike.run, 'a cancelled touch still strikes');
  touch('pointerdown', 4, bx, by); step(10); touch('pointerup', 4, bx, by); step(2); ok(g.strike.run || g.strike.glide || g.stats.topV > 15000, 'letting go of Strike does nothing');
  return { bad, side, turned };
};
