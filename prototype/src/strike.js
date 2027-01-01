// The strike: the probe's one weapon. Hold and the battle almost stops, sweep across targets, let go and the probe has been through them.
// This module plans the line and moves the probe along it. What a hit does is decided in game.js: every leg goes through its collide().
import * as THREE from 'three';
import { WORLD, COL, calm } from './config.js';
import { T, POWERS, GIVES, COUNTERS, ANSWER } from './rules.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), UP = V(0, 1, 0);
const a = V(), b = V(), c = V(), dir = V(), from = V(), to = V(), turn = new THREE.Quaternion(), part = new THREE.Quaternion(), look = new THREE.Matrix4();

export function createStrike(g, k) { // k: { collide, spin, axes, drain, targets, speed } from game.js
  const { F, X, H, A, I, P } = g;
  const s = g.strike = { focus: false, focusT: 0, focusMax: T.focus, chain: [], run: null, wake: null, glide: 0, nose: new THREE.Quaternion(), path: [], best: 0, dashT: 0, free: false, tempoT: 0, note: '', noteT: 0 }; let pickT = 0, doom = [];
  const alive = x => x.f ? x.f.alive > 0 && !(x.f.subverted > 0) : x.e.alive && !x.e.doomed;
  const at = (x, out) => out.copy(x.f ? x.f.center : x.e.pos);
  s.reach = () => Math.min(g.has('spear') ? 1 : T.strikeMax + (g.has('multi') ? 3 : 0), s.chain.length + Math.floor((g.energy - spent()) / Math.max(.001, unit())));
  // What a target costs, and a power on it. Keystones lay their own power on every target, free of charge
  const unit = x => s.free || x?.f && g.has('orbit') && g.powers.held(x.f) ? 0 : T.strikeCost * (s.tempoT > 0 ? T.tempoCost : 1), price = id => id && !g.has(GIVES[id]) ? POWERS[id].cost : 0, spent = () => s.chain.reduce((n, x) => n + unit(x) + price(x.p), 0);
  function lay(x) {
    const last = s.chain[s.chain.length - 1]; if (last && g.has('phantom') && last.p !== 'turn' && (!last.p || last.auto) && !g.powers.refuse('slip', last)) { last.p = 'slip'; last.auto = true; }
    x.p = x.f && g.has('puppet') ? 'turn' : g.has('neutron') && !g.powers.refuse('mass', x) ? 'mass' : null; x.auto = !!x.p; s.chain.push(x);
  }
  // How the line so far changes the next hit. r: { i, passed, cold }. passed: targets slipped through under Ghost line, cold: the one before was a Slip
  const pace = i => g.has('gather') ? 1 + T.gather * i : 1, touches = x => x.p !== 'slip' && x.p !== 'turn';
  const count = (r, x) => { r.cold = x.p === 'slip' && g.has('ghost'); if (x.p === 'slip' && g.has('phantom')) r.passed++; };
  s.width = v => { const r = s.run; return (g.has('bow') ? clamp((v / T.bowFrom) ** 2, 1, T.bowMax) : 1) * (r.cold ? T.coldWide : 1) * (1 + T.snapWide * (r.bend || 0)); };
  s.force = e => { const r = s.run, aimed = r?.x?.e === e, spear = aimed && g.has('spear'), n = aimed ? r.passed : 0, cold = aimed && r.cold, bend = 1 + T.snapHit * (aimed && r.bend || 0); return { hit: bend * (1 + T.passHit * n) * (cold ? T.coldHit : 1) * (spear ? T.spearHit : 1) * (g.has('puppet') ? T.puppetHit : 1), cap: bend * (1 + T.passCap * n) * (cold ? T.coldCap : 1) * (spear ? T.spearCap : 1), alone: spear }; };
  const tell = t => { s.note = t; s.noteT = 1.1; }
  s.abort = () => { s.run = s.wake = null; s.glide = 0; doom = []; g.boosting = false; };
  s.reset = () => { s.focus = s.halt = false; s.run = s.wake = null; s.glide = 0; s.chain = []; s.path = []; s.best = s.dashT = s.tempoT = 0; s.free = false; doom = []; };

  // ---------- What a leg runs into ----------
  function near(p, q, m, r) { a.copy(q).sub(p); const l = a.lengthSq(); b.copy(m).sub(p); const t = l ? clamp(b.dot(a) / l, 0, 1) : 0; return a.multiplyScalar(t).add(p).distanceToSquared(m) < r * r; }
  const ORIGIN = V(), crosses = (p, q, r) => near(p, q, ORIGIN, r);
  const headOn = (f, d) => f.kind === 'bulwark' && !g.has('skin') && f.fz.dot(d) < -.35;
  // A shield wall in the way, asked for or not. Only its middle holds; the rim can be cut like any other ship
  s.wall = (p, q, x) => { if (x?.p === 'slip') return null; c.copy(q).sub(p).normalize(); for (const f of F.formations) if (f.alive > 3 && !(x?.p === 'turn' && x.f === f) && f.order !== 'envelop' && !f.act?.spread && !(f.subverted > 0) && headOn(f, c) && p.distanceToSquared(f.center) > (f.radius * .5) ** 2 && near(p, q, f.center, f.radius * .5)) return f; return null; };
  // '' free, 'cost' it will cost energy, 'stop' the strike ends here. v: speed the probe is expected to have by then
  // why: the same in words, for the player
  let why = ''; const no = (state, text) => { why = text; return state; }, num = v => v.toLocaleString('en-US');
  function judge(x, p, q, v, i) {
    why = ''; if (g.axiom.misses(s.chain, i, x.e)) return no('cost', 'This line misses the planet'); if (g.axiom.stops(s.chain, i, p, q)) return no('stop', 'A wall is in the way'); if (s.wall(p, q, x)) return no('stop', 'Shield wall. Come at it from behind');
    if (g.shieldUp() && !g.inside && !g.breached && crosses(p, q, WORLD.shieldR) && v < g.breach()) return no('stop', `The planet's shield breaks at ${num(g.breach())} m/s`);
    if (x.e?.type === 'tap' && !g.ig.canPrepare(x.e) && v < T.aegisBreak) return no('stop', 'Unread shaft. Scan it first');
    if (x.e?.type === 'tap' && v < (g.aegis() ? T.aegisBreak : T.tap)) return no('stop', g.aegis() ? `The Aegis holds below ${num(T.aegisBreak)} m/s` : `Too slow. The shaft needs ${num(T.tap)} m/s`);
    if (x.p === 'slip') return ''; if (x.f?.kind === 'sapper' && x.p !== 'turn') return no('cost', 'Sappers drain energy. Slip, or pulse first'); return g.clouds.some(o => o.life > .5 && near(p, q, o.p, o.r)) ? no('cost', 'Debris on the way drains energy') : '';
  }

  s.clean = list => { let p = g.pos, i = 0; for (const x of list) { const q = at(x, V()); if (!alive(x) || x.f && x.f.alive < 4 || (x.e?.type === 'tap' ? c.copy(p).sub(q).dot(q) < 0 : crosses(p, q, WORLD.planetR + 1200)) || judge(x, p, q, k.speed(g.chain), i++) === 'stop') return false; p = q; } return list.length > 0; }; // could this line be flown from here

  // ---------- Hold: thinking happens in real time ----------
  s.hold = () => {
    if (g.end || s.focus || s.run || g.cam) return; s.wake = null;
    if (g.energy < unit() && s.dashT > 0) { A.play('no'); H.say('Not enough energy', 1.4); return; } // even empty, there is one dash to get clear
    s.focus = true; s.focusMax = s.focusT = T.focus * (g.net.act.chain ? T.interdict : 1); s.chain = []; pickT = 0; A.play('scan');
  };
  // A power goes on the target crossed last; the same button takes it off again
  s.power = id => {
    const x = s.chain[s.chain.length - 1]; if (!s.focus || !g.has(id)) return; if (!x) { tell('Cross a target first'); A.play('no'); return; } if (x.p === id) { x.p = null; x.auto = false; return; }
    const why = g.powers.refuse(id, x) || (g.energy - spent() + price(x.p) < price(id) ? 'Not enough energy' : ''); if (why) { tell(why); A.play('no'); return; } x.p = id; x.auto = false; s.note = ''; A.play('scanDone');
  };
  s.last = () => s.chain[s.chain.length - 1]; s.afford = id => g.energy - spent() >= price(id);
  s.cost = spent; s.cancel = () => { s.focus = false; s.chain = []; s.path = []; };
  s.think = dt => {
    const e = 1 - Math.exp(-30 * dt), lim = T.turnMax * dt, x = clamp(I.dx * e, -lim, lim), y = clamp(I.dy * e, -lim, lim); I.dx -= x; I.dy -= y; k.spin(y, x, 0); k.axes(); if (Math.abs(g.fwd.y) < .94) { k.spin(0, 0, -g.right.y * Math.min(1, 2.2 * dt)); k.axes(); }
    if ((pickT -= dt) <= 0 && s.chain.length < s.reach()) { const x2 = pick(); if (x2) { lay(x2); pickT = .06; A.play('boltHit'); } }
    if ((s.noteT -= dt) <= 0) s.note = ''; plan();
    if (g.has('still')) g.contain = Math.max(0, g.contain - T.release * dt);
    if (g.has('endless')) { const n = T.thinkCost * dt / (g.net.act.chain ? T.interdict : 1); s.focusMax = 1; s.focusT = g.energy / T.energy; if (g.energy - spent() <= n) s.go(); else k.drain(n); } else if ((s.focusT -= dt) <= 0) s.go();
  };
  // Everything in reach that is not on the line yet, for the HUD to mark: cb(position, state)
  s.offer = cb => {
    if (g.axiom.on) { const n = s.chain.length, p = n ? s.chain[n - 1].e.pos : g.pos; for (const e of g.axiom.targets()) if (!s.chain.some(o => o.e === e) && !crosses(p, e.pos, WORLD.planetR + 1200)) cb(e.pos, g.axiom.stops(s.chain, n, p, e.pos) || g.axiom.misses(s.chain, n, e) ? 'stop' : ''); return; }
    const last = s.chain[s.chain.length - 1], p = last ? at(last, V()) : g.pos;
    for (const f of F.formations) if (f.alive > 2 && !(f.subverted > 0) && f.center.distanceTo(g.pos) < T.strikeReach && !s.chain.some(o => o.f === f) && !crosses(p, f.center, WORLD.planetR + 1200)) cb(f.center, s.wall(p, f.center) ? 'stop' : f.kind === 'sapper' ? 'cost' : '');
    for (const e of g.S.ships) if (g.navy.up(e) && e.pos.distanceTo(g.pos) < T.strikeReach * .5 && !s.chain.some(o => o.e === e) && !crosses(p, e.pos, WORLD.planetR + 1200)) cb(e.pos, '');
  };
  function pick() {
    let best = null, m = 1; const last = s.chain[s.chain.length - 1]; if (last) at(last, from); else from.copy(g.pos); const cone = I.touch ? .065 : .04;
    const test = (x, p, r, reach, w) => {
      a.copy(p).sub(g.pos); const d = a.length(); if (d > reach || d < 300) return; const an = Math.max(0, a.angleTo(g.fwd) - Math.atan(r * .5 / d)) * w, rank = an + d * 4e-7; if (an > cone || rank > m) return;
      if (s.chain.some(o => o.f ? o.f === x.f : o.e === x.e)) return; if (x.e?.type === 'tap' ? c.copy(from).sub(p).dot(p) < 0 : crosses(from, p, WORLD.planetR + 1200)) return; m = rank; best = x;
    };
    for (const f of F.formations) if (f.alive > 2 && !(f.subverted > 0)) test({ f }, f.center, f.radius, T.strikeReach, 1);
    for (const e of k.targets()) if (e.type !== 'tap' || g.ig.phase === 'ready' && e.alive) test({ e }, e.pos, e.r, T.strikeReach * (e.far || (e.ship ? 1 : 1.4)), e.type === 'warden' ? .8 : 1);
    return best;
  }
  function plan() { // the line as the HUD draws it
    from.copy(g.pos); let n = 0, i = 0, dead = false, left = 1; s.path.length = 0; s.why = '';
    for (const x of s.chain) { at(x, to); const v = k.speed(g.chain + n) * left * pace(i++), j = judge(x, from, to, v, s.path.length); if (!dead && why && (j === 'stop' || !s.why)) s.why = why; s.path.push({ p: to.clone(), state: dead ? 'dead' : j, power: x.p ? POWERS[x.p].name + (g.net.answered(x.p, x) ? `: ${COUNTERS[ANSWER[x.p]].mark}` : '') : '' }); if (j === 'stop') dead = true; if (x.f) n += !touches(x) ? 0 : Math.min(12, x.f.alive * .25); else if (touches(x)) left *= g.toll(x.e, x.p === 'mass'); from.copy(to); }
  }

  // ---------- Let go ----------
  s.go = () => {
    if (!s.focus) return; const list = s.chain; s.cancel(); g.fall = false; g.unlock(); if (!list.length) list.push({ dash: g.pos.clone().addScaledVector(g.fwd, T.dash) }); else { g.net.see('chain', .03 * list.length); s.best = Math.max(s.best, list.length); }
    s.run = { list, walls: g.axiom.walls(list), i: -1, blocked: null, left: 1, cuts: 0, passed: 0, cold: false }; for (const x of list) x.unit = x.dash ? T.strikeCost : unit(x); if (!list[0].dash) s.tempoT = 0; else if (g.has('wound') && g.energy > T.woundCost + T.strikeCost) { k.drain(T.woundCost); g.powers.open(g.pos.clone()); } g.net.see('over', .05); g.sel = null; s.glide = 0; if (!list[0].dash) s.free = false; A.play('over'); leg();
  };
  const over = (x, r) => { const l = (x.f ? x.f.radius : x.e.r) * 1.2 + 300; return g.axiom.on ? Math.max(30, g.axiom.room(r.to, r.dir, l + 200, x.e) - 200) : l; };
  function leg() {
    const r = s.run, was = r.x, x = r.list[++r.i], old = r.dir; if (was && !was.dash && !was.done) { was.done = true; count(r, was); } if (!x) return stop(); if (!x.dash && !alive(x)) return leg();
    if (x.dash) s.dashT = T.dashGap; else if (g.energy < x.unit) return stop(); { const p = price(x.p), need = x.unit + p; if (g.energy > need) k.drain(need); else if (p) x.p = null; } r.x = x; r.from = g.pos.clone(); r.to = x.dash ? x.dash.clone() : at(x, V());
    if (x.e?.type === 'tap') r.to.multiplyScalar(.97); r.dir = r.to.clone().sub(r.from).normalize(); r.bend = old && g.has('snap') ? Math.min(1, old.angleTo(r.dir) / (Math.PI / 2)) : 0; // Vector snap: a right angle counts in full
    if (r.i === r.list.length - 1 && !x.dash && x.e?.type !== 'tap') r.to.addScaledVector(r.dir, over(x, r)); // come out on the far side; the glide carries on from there
    r.u = r.seen = 0; r.len = Math.max(1, r.to.distanceTo(r.from)); r.cut = r.sap = r.fired = false; s.nose.setFromUnitVectors(a.set(0, 0, -1), r.dir);
  }
  s.step = h => {
    const r = s.run; if (!r) return; r.seen = r.u; const v = k.speed(g.chain) * r.left * pace(r.i), n = r.list[r.i + 1]; r.u = Math.min(1, r.u + v * h / r.len); g.old.copy(g.pos); g.pos.lerpVectors(r.from, r.to, r.u); g.vel.copy(r.dir).multiplyScalar(v); g.boosting = true; g.stats.topV = Math.max(g.stats.topV, v);
    if (n && !n.dash && r.u > .55) a.copy(at(n, b)).sub(r.to).normalize(); else a.copy(r.dir); turn.setFromUnitVectors(g.fwd, a); part.identity().slerp(turn, 1 - Math.exp(-12 * h)); g.quat.premultiply(part).normalize(); k.axes();
    r.blocked = s.wall(g.old, g.pos, r.x); c.copy(g.pos); if (!r.blocked) k.collide(g.pos.distanceTo(g.old) / v, v); if (g.end || !s.run) return;
    if (r.blocked) { const f = r.blocked; k.drain(T.wallCost); F.push(f.center, f.radius + 700, 420, 2.5); g.pos.copy(f.center).addScaledVector(f.fz, f.radius * .5 + 900); g.vel.copy(r.dir).multiplyScalar(-1500); X.shock(g.pos, 1500, .8, COL.gold); A.play('shieldHit'); g.shake = .8; H.say('A wall of shields. Come at it from behind.', 2.6, 'danger'); return stop(); }
    if (c.distanceTo(g.pos) > 25) return stop(); // the shield, the Aegis or the ground held
    r.left *= Math.min(1, g.vel.length() / v); // what the hits took
    if (!r.fired && !r.x.dash && r.u > .3 && (r.u >= 1 || near(g.old, g.pos, at(r.x, b).clone(), 600))) { r.fired = true; if (r.x.p) g.powers.fire(r.x, at(r.x, V())); if (r.x.f && touches(r.x) && ++r.cuts === T.recur && g.has('recur')) { s.free = true; H.say('Recursion. The next strike is free.', 2.6, 'good'); } }
    const f = touches(r.x) ? r.x.f : null; if (f && !r.cut && r.u > .5 && near(g.old, g.pos, f.center, 600)) { r.cut = true; if (f.leader >= 0 && F._state[f.leader] === 1) F.kill(f.leader, a.copy(r.dir).multiplyScalar(500), 'ram'); }
    if (r.u >= 1) leg();
  };
  // A hull in the way: carry on from its plate, so that what follows happens inside it. Never back past where the picture last was
  s.meet = p => { const r = s.run; if (r) r.u = clamp((a.copy(p).sub(r.from).dot(r.dir) - 20) / r.len, r.seen ?? 0, 1); };
  // Kills made on the way burn only once the probe is past: first silence, then all of it
  s.later = (p, v) => { if (!s.run) return false; if (doom.length < 70) doom.push({ p: p.clone(), v: v.clone(), t: 99, age: 0 }); return true; };
  // Out on the far side. The probe keeps its momentum and sheds it over about a second, harder if something solid is ahead
  function room() {
    const v = g.vel.length(); dir.copy(g.vel).divideScalar(v || 1); let m = 1e9; const B = g.pos.dot(dir), solid = R => { const D = B * B - g.pos.lengthSq() + R * R; if (D > 0 && -B - Math.sqrt(D) > 0) m = Math.min(m, -B - Math.sqrt(D)); };
    solid(WORLD.planetR + 600); if (g.shieldUp() && !g.inside && !g.breached) solid(WORLD.shieldR + 150); if (g.axiom.on) m = Math.min(m, g.axiom.room(g.pos, dir, 20000)); return Math.max(m, 50);
  }
  s.coast = h => { if (!s.glide) return; g.vel.multiplyScalar(Math.exp(-s.glide * h)); if (g.vel.length() < (s.halt ? 40 : T.cruise * .4)) { s.glide = 0; s.halt = false; } };
  function stop() { // the droplet does not look back; the player does. Beside a big ship that lives it stops dead, where a pulse reaches the wound
    const r = s.run; if (!r.list[0].dash) { if (g.has('exit')) g.contain = Math.max(0, g.contain - T.exitFree * r.i); if (g.has('tempo')) s.tempoT = T.tempo; }
    s.run = null; if (!r.list[0].dash && g.has('exhale')) g.wave(T.pulseR * T.exhale);
    g.boosting = false; s.glide = Math.max(T.glide, g.vel.length() / (room() * .8)); s.halt = !!r.x?.e && g.navy.ripe(T.pulseR) === r.x.e; if (s.halt) s.glide = Math.max(s.glide, g.vel.length() / T.halt); g.acc.set(0, 0, 0); A.play('overEnd'); const n = doom.filter(d => d.t > 90), gap = Math.min(.09, 1.5 / Math.max(1, n.length)); n.forEach((d, i) => { d.t = .3 + i * gap; });
    const shot = g.navy.shot(), ships = shot ? g.navy.wake(c) : 0; if (n.length < 6 && !ships || g.cam) return; if (!ships) { c.set(0, 0, 0); n.forEach(d => c.add(d.p)); c.divideScalar(n.length); } if (c.distanceTo(g.pos) < 400) return; I.dx = I.dy = 0; g.quat.setFromRotationMatrix(look.lookAt(g.pos, c, UP)); k.axes(); if (!calm) s.wake = { t: 0, shot, life: shot?.mark ? 1 : ships ? T.navy.fuse + Math.min(6, ships) * T.navy.gap2 + .6 + (shot.deck ? T.navy.deckFuse + 1 : 0) : 1 + n.length * gap };
  }
  s.after = dt => {
    s.dashT -= dt; s.tempoT -= dt;
    if (s.wake && ((s.wake.t += dt) > s.wake.life || Math.hypot(I.dx, I.dy) > .03 || g.end)) s.wake = null; if (s.run) return;
    for (let i = doom.length - 1; i >= 0; i--) { const d = doom[i]; d.age += dt; if ((d.t -= dt) > 0) continue; doom.splice(i, 1); d.p.addScaledVector(d.v, Math.min(d.age, 2) * .8); const big = i % 7 === 0; X.explosion(d.p, big ? 4.5 : 1.6, { ring: big, debris: big }); if (big || Math.random() < .3) A.play('explode', { k: big ? 1.6 : .5, dist: d.p.distanceTo(g.pos) }); }
  };
  return s;
}
