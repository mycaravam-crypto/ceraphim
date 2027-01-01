// The Compact's navy: destroyers and corvettes in squadrons, and the carriers they protect. Numbers are in rules.js (T.navy).
// They defend in depth, the way a fleet does at home:
//   picket    the outer line, across the way in. It warns the others, and falls back once it is half gone
//   home      two squadrons on interior lines: they go to whichever anchor, later core tap, is under threat
//   carrier   the escort. The destroyer stands between you and the carrier, the corvettes cover its sides
// A squadron fights as a battle line, broadside to you, so every gun bears and they fire together. Its weakness is its end:
// along the line, one strike goes bow to stern through all of them. Across it you only cripple one.
// After a line has been raked, whoever still gets orders opens the interval and staggers the line. Then they can no longer fire as one.
import * as THREE from 'three';
import { WORLD, COL, SUN, calm } from './config.js';
import { T } from './rules.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), a = V(), b = V(), c = V(), q = new THREE.Quaternion(), m4 = new THREE.Matrix4(), O = V();
const SQUADS = [['picket', 2, 4], ['home', 2, 2], ['home', 2, 2], ['carrier', 1, 2], ['carrier', 1, 2]]; // role, destroyers, corvettes

export function createNavy(g, k) { // k: { shot, feed } from game.js
  const { S, F, X, A, H } = g, C = T.navy, doom = [], squads = [];
  const marks = [], late = []; const N = { squads, line: 0, best: 0, sunk: 0, open: false, doom }; let raked = 0, thinkT = 0, told = {};
  { let d = 0, v = 0; for (const [role, nd, nc] of SQUADS) { const D = S.destroyers.slice(d, d += nd), K = S.corvettes.slice(v, v += nc), h = K.length >> 1, s = { role, ships: [...K.slice(0, h), ...D, ...K.slice(h)], center: V(), axis: V(0, 0, 1), region: 0 }; s.ships.forEach(e => { e.squad = s; }); squads.push(s); } }
  const up = e => e.alive && !e.doomed, able = e => up(e) && !e.lame, big = e => e.type !== 'corvette', flat = e => e.type === 'carrier';
  const bow = (e, out) => out.set(0, 0, 1).applyQuaternion(e.obj.quaternion), linked = s => g.net.linked(s), say = (key, text, kind, every = 30) => { if (g.time - (told[key] ?? -99) < every) return; told[key] = g.time; H.say(text, 3, kind); };
  const nearRelay = p => S.relays.reduce((x, y) => x.pos.distanceTo(p) <= y.pos.distanceTo(p) ? x : y).index;
  const seen = s => s.believed;

  // ---------- Where they stand when the run begins ----------
  N.reset = () => {
    for (const e of S.carriers) Object.assign(e, { doomed: false, lame: false, list: 0, wob: V(), tactic: '' }); marks.length = late.length = 0;
    doom.length = 0; N.line = N.best = N.sunk = raked = 0; N.open = false; thinkT = 0; told = {}; const dir = WORLD.start.clone().normalize(); let homes = 0, groups = 0;
    for (const s of squads) {
      Object.assign(s, { mode: 'line', guard: null, cd: 4 + Math.random() * 5, chg: 0, believed: WORLD.start.clone(), coverT: 0, cover: null, paid: false, on: true, size: s.ships.length });
      if (s.role === 'picket') s.at = dir.clone().multiplyScalar(C.picketAt).add(V(900, 700, 0)); else if (s.role === 'home') { s.guard = S.anchors[1 + homes++]; s.at = null; } else { s.carrier = S.carriers[groups++]; s.on = false; }
      for (const e of s.ships) { Object.assign(e, { doomed: false, lame: false, chg: 0, burst: 0, bt: 0, cd: 2 + Math.random() * 4, charge: 0, tactic: '', slot: V(), wob: V().randomDirection().multiplyScalar(.03) }); e.alive = e.obj.visible = s.on; }
      if (s.on) { s.axis.copy(WORLD.start).sub(post(s, c)).normalize(); place(s); muster(s); }
    }
  };
  function muster(s) { for (const e of s.ships) if (up(e)) { e.pos.copy(e.slot); e.vel.set(0, 0, 0); face(e, 1); } center(s); s.region = nearRelay(s.center); }
  // The alarm brings the carriers out from behind the planet, and their escorts with them
  N.alarm = () => { for (const s of squads) if (s.carrier && !s.on && s.carrier.alive) { s.on = true; for (const e of s.ships) e.alive = e.obj.visible = true; s.axis.copy(g.pos).sub(s.carrier.pos).normalize(); place(s); muster(s); } };
  const center = s => { let n = 0; s.center.set(0, 0, 0); for (const e of s.ships) if (able(e)) { s.center.add(e.pos); n++; } if (n) s.center.divideScalar(n); return n; };

  // ---------- Stations ----------
  function post(s, out) { // where the squadron makes its stand
    if (s.carrier?.alive) return out.copy(s.carrier.pos); if (s.at) return out.copy(s.at);
    const t = s.guard?.alive ? s.guard : g.net.target(s.center); out.copy(t.pos); if (t.type === 'tap') return out.setLength(WORLD.shieldR + 7000); return out.addScaledVector(s.axis, C.standOff);
  }
  function place(s) {
    const p = post(s, a), x = s.axis, side = b.crossVectors(x, UP); if (side.lengthSq() < .01) side.set(1, 0, 0); side.normalize(); const list = s.ships.filter(able), n = list.length, guard = s.carrier?.alive, gap = C.gap * (N.open && s.told ? C.openGap : 1);
    list.forEach((e, i) => {
      e.tactic = s.mode === 'withdraw' ? 'Falling back' : s.mode === 'flee' ? 'Taking people off' : guard ? 'Carrier escort' : 'Battle line'; e.way = null;
      if (s.mode === 'flee') e.slot.copy(e.pos).setLength(150000);
      else if (e === s.cover) { e.tactic = 'Rear guard'; e.slot.copy(s.center).addScaledVector(x, 4200); }
      else if (guard) { if (big(e)) { e.slot.copy(p).addScaledVector(x, 2600); e.tactic = 'Shielding the carrier'; } else e.slot.copy(p).addScaledVector(side, (i ? 1 : -1) * 2100).addScaledVector(x, 900); }
      else { e.slot.copy(p).addScaledVector(side, (i - (n - 1) / 2) * gap); if (N.open && s.told) { e.slot.addScaledVector(x, (i % 2 ? 1 : -1) * C.stagger).y += i % 3 * 500 - 500; e.tactic = 'Open order'; } }
      e.way = V().copy(side); if (bow(e, c).dot(side) < 0) e.way.negate(); // whichever end is nearer
    });
    // Somebody stands by a cripple. It is a kindness, and it puts two ships in one blast
    if (s.mode !== 'flee') for (const w of s.ships) if (up(w) && w.lame) { const h = list.find(e => !big(e) && e !== s.cover && e.tactic !== 'Standing by'); if (h) { h.slot.copy(w.pos).addScaledVector(side, 620).y += 260; h.tactic = 'Standing by'; } }
  }

  // ---------- Command, a little more than once a second ----------
  function command(s) {
    const n = center(s); if (!n) return; s.told = linked(s); const close = s.center.distanceTo(g.pos) < T.sight && !(g.hidden > 0); if (close) s.believed.copy(g.pos); else if (s.told) s.believed.copy(g.net.contact.p);
    if (g.ig.phase === 'escape' || g.survival.evacuating && s.carrier) s.mode = 'flee';
    if (s.mode === 'line' && !s.carrier && s.told && n <= s.size / 2 && g.stage < 3) { // half of it is gone: the next line, while one holds the way
      s.mode = 'withdraw'; s.size = n; s.at = null; s.guard = null; s.cover = s.ships.find(e => able(e) && !big(e)) || null; s.coverT = C.coverTime; g.radio('fallback', 40); say('back', s.cover ? 'They fall back. One corvette stays to cover them' : 'They fall back to the next line', 'good', 20);
    }
    if (s.carrier && !s.carrier.alive && s.mode === 'line') s.guard = null;
    if (s.told && s.role === 'home' || s.mode === 'withdraw') { const t = g.net.target(); if (s.guard !== t) { s.guard = t; s.at = null; } } // interior lines: they have the short way
    if (g.stage === 3 && s.told) s.at = null;
    if (s.mode === 'withdraw' && (s.coverT <= 0 || !s.cover || !able(s.cover)) && s.center.distanceTo(post(s, a)) < 6000) { s.mode = 'line'; s.cover = null; } else if (s.coverT <= 0) s.cover = null;
    c.copy(seen(s)).sub(s.carrier?.alive ? s.carrier.pos : s.guard ? s.guard.pos : s.at || s.center); if (c.lengthSq() > 1e6) s.axis.copy(c).normalize(); place(s);
  }

  // ---------- Fire: a squadron charges together and fires together. Lose one ship and the salvo is off ----------
  function guns(s, dt) {
    if (!g.stage || g.end || g.hidden > 0) { if (s.chg > 0) hush(s); return; } const near = s.center.distanceTo(g.pos);
    if (s.chg > 0) {
      const gone = s.firing.some(e => !able(e)); if (gone) { hush(s); s.cd = C.salvoGap; if (s.firing.length > 1) say('broken', 'Salvo broken', 'good', 4); }
      else { s.chg -= dt; g.tracked += s.firing.length; for (const e of s.firing) e.charge = 1 - Math.max(0, s.chg) / C.charge; if (s.chg <= 0) { for (const e of s.firing) { e.burst = C.rounds; e.bt = 0; e.charge = 0; } s.cd = C.salvoGap * (g.net.knows('strafe', s) ? 1.45 : 1); } }
    } else if ((s.cd -= dt) <= 0) {
      const D = s.ships.filter(e => able(e) && big(e) && !(e.sub > 0) && e.pos.distanceTo(g.pos) < C.reach && !g.hiddenByPlanet(e.pos, e.pos.distanceTo(g.pos)));
      if (!D.length || squads.some(o => o.chg > 0)) s.cd = .6; else { s.firing = s.told && !N.open ? D : [D[Math.random() * D.length | 0]]; s.chg = C.charge; if (s.firing.length > 1) { A.play('lanceCharge', { k: .4, dist: near }); g.radio('salvo', 60); say('salvo', 'Salvo charging. Cut one of them to break it', 'danger', 45); } }
    }
    for (const e of s.ships) {
      if (!able(e) || e.sub > 0) { e.burst = 0; continue; } const d = e.pos.distanceTo(g.pos);
      if (!big(e) && (e.cd -= dt) <= 0) { e.cd = C.corvetteGap * (.8 + Math.random() * .5); if (d < C.corvetteReach) { e.burst = 3; e.bt = 0; } }
      if (e.burst > 0 && (e.bt -= dt) <= 0) { e.burst--; e.bt = .11; bow(e, a).multiplyScalar(e.size * (.2 - .12 * e.burst)); k.shot(c.copy(e.pos).add(a).clone(), big(e) ? 1.2 : .8, T.spread * .8, T.track.gun, s); A.play('foe', { dist: d }); }
    }
  }
  const hush = s => { s.chg = 0; for (const e of s.ships) e.charge = 0; };

  // ---------- Movement ----------
  function face(e, r) { const t = e.tactic; a.copy(e.vel).lengthSq() > 2e5 && e.pos.distanceToSquared(e.slot) > 9e6 ? a.normalize() : a.copy(e.way || bow(e, b)); if (t === 'Rear guard') a.copy(g.pos).sub(e.pos).normalize(); q.setFromRotationMatrix(m4.lookAt(a, O, Math.abs(a.y) > .95 ? b.set(1, 0, 0) : UP)); e.obj.quaternion.slerp(q, r); }
  function sail(e, dt) {
    if (e.imp > 0) e.imp -= dt; if (e.sub > 0) e.sub -= dt; if (!e.alive) return;
    if (e.doomed || e.lame) { e.vel.multiplyScalar(Math.exp(-.12 * dt)); e.pos.addScaledVector(e.vel, dt); q.setFromAxisAngle(a.copy(e.wob).normalize(), e.wob.length() * dt); e.obj.quaternion.premultiply(q); return; }
    const far = e.pos.distanceTo(g.pos) > 18000, top = C.speed[e.type] * (far ? 3 : 1); a.copy(e.slot).sub(e.pos); const l = a.length(); a.multiplyScalar(Math.min(top, l * .35) / Math.max(l, 1)).sub(e.vel); const lim = C.accel[e.type] * (far ? 3 : 1) * dt; if (a.length() > lim) a.setLength(lim); e.vel.add(a); e.pos.addScaledVector(e.vel, dt);
    const r = e.pos.length(); if (r < WORLD.shieldR + 2600) e.pos.setLength(WORLD.shieldR + 2600); const h = Math.hypot(e.pos.x, e.pos.z) - WORLD.ringR; if (Math.abs(h) < 1900 && Math.abs(e.pos.y) < 1100) e.pos.y += (e.pos.y < 0 ? -1 : 1) * 500 * dt; // around the ring, not through it
    face(e, 1 - Math.exp(-C.turn[e.type] * dt));
  }

  // ---------- Hits ----------
  // The reactor runs along the spine. Bow to stern a strike always finds it; from the side only if you have scanned the ship first
  const bite = (e, heavy) => heavy || e.det === 3 ? .67 : .34; // of a carrier, by one strike from the side: three do it, two if scanned
  N.rakes = (e, d) => Math.abs(bow(e, a).dot(d)) > C.rake;
  N.kills = (e, d, heavy) => flat(e) ? N.rakes(e, d) || e.hp / e.max < bite(e, heavy) + .02 : !big(e) || e.lame || heavy || e.det === 3 || N.rakes(e, d);
  N.struck = (e, at, v, heavy) => {
    const d = g.vel.clone().normalize(), along = N.rakes(e, d), kill = N.kills(e, d, heavy), w = e.pierce(at, d), thick = w.a.distanceTo(w.b), hold = C.hold[e.type]; N.line++; N.best = Math.max(N.best, N.line);
    // Time catches at the plate, not before it, and lets go at the far side: every hull takes the same moment, however thick it is
    g.strike.meet(w.a); if (!calm) { g.slow = hold; g.slowK = Math.min(.25, Math.max(.008, (thick + e.size * .12) / Math.max(v * hold, 1))); }
    X.pierce(w.a, d, flat(e) ? 4.6 : big(e) ? 3.2 : 2.2); X.burst(w.b, { n: flat(e) ? 90 : 55, dir: d, spread: .3, speed: e.size * 3.2, size: 9 + e.size * .012, life: 1.5, color: COL.gold, gain: 5, drag: 1.1 }); X.flash(w.b, e.size * .22, .5, COL.ice, 3);
    A.play('crack', { k: Math.min(1, (flat(e) ? .6 : .25) + N.line * .15) }); H.hit('ram'); g.shake = Math.min(1, (flat(e) ? .7 : .35) + N.line * .1); if (g.I.touch && !calm) try { navigator.vibrate?.(flat(e) ? 45 : big(e) ? 28 : 15); } catch (x) {}
    g.vel.multiplyScalar(flat(e) ? g.toll(e, heavy) : T.toll[e.type]); k.feed(C.feed[e.type]); g.contain = Math.max(0, g.contain - C.relief[e.type]); g.chain += C.chain; g.chainT = T.chainTime; g.stats.bestChain = Math.max(g.stats.bestChain, g.chain); e.vel.addScaledVector(d, flat(e) ? 25 : 45);
    if (kill) { if (along && big(e)) raked++; return sink(e, d); } if (flat(e)) return maul(e, d, heavy); cripple(e, d); say('across', 'Crippled, not dead. Strike again, or pulse close to it', '', 25);
  };
  // Still flying, or what passes for it. What the hit did stays to be seen: the hole, the fire in it, dead lights, parts missing, a list
  function maul(e, d, heavy) {
    e.hp = Math.max(1, e.hp - e.max * bite(e, heavy)); e.setDamage(e.hp / e.max); e.list += .16; e.wob.copy(bow(e, a)).multiplyScalar(d.dot(UP) < 0 ? -.05 : .05); marks.push(e);
    if (e.hp / e.max > .4) return say('deck', 'Through the carrier, and it still flies. Strike along the hull, or pulse close to the wound', '', 20); e.lame = true; e.charge = 0; H.say('Flight deck gone. It launches nothing more', 3, 'good'); g.radio('deck', 50);
  }
  function cripple(e, d) { marks.push(e); e.lame = true; e.charge = 0; e.burst = 0; e.hp = e.max * .4; e.setDamage(.45); e.tactic = 'Crippled'; e.vel.addScaledVector(d, 60); e.wob.randomDirection().multiplyScalar(.06); g.radio('crippled', 50); }
  function sink(e, d, t = 99) { if (!up(e)) return; e.doomed = true; e.charge = 0; e.burst = 0; e.tactic = ''; e.hp = 0; e.chg = 0; g.stats.warships++; N.sunk++; e.vel.addScaledVector(d, 50); doom.push({ e, d: d.clone(), t, b: 0, n: 0 }); if (g.scanE === e) g.scanE = null; }
  N.sink = (e, d) => sink(e, d || b.set(0, 0, 1), .3); // by anything but a strike: a gravity well, say
  // Ships the last strike went through and that have not gone up yet, for the camera that looks back
  N.wake = out => { let n = 0; out.set(0, 0, 0); if (marks.length && !doom.some(o => o.t > 90)) { out.copy(marks[marks.length - 1].pos); return 1; } for (const o of doom) if (o.t > 90) { out.add(o.e.pos); n++; } if (n) out.divideScalar(n); return n; };

  // A place to watch them from: beside the line and past its end, so that they stand one behind the other. Null for a single small ship
  function look(e) { // one ship that lives: close, at the side where the light falls on the wound
    const w = e.wounds[e.wounds.length - 1]; if (!w) return null; const A = e.world(w.a), B = e.world(w.b), out = B.clone().sub(A).normalize(); if (out.dot(SUN) < -.1) out.negate(); const p = (out.dot(c.copy(B).sub(A)) > 0 ? B : A).clone(), L = e.size;
    const pos = p.clone().addScaledVector(out, L * .62).addScaledVector(bow(e, V()), L * .42).addScaledVector(UP, L * .2); return pos.length() < WORLD.planetR + 2000 ? null : { pos, look: p.lerp(e.pos, .35), mark: true };
  }
  N.shot = () => {
    const l = doom.filter(o => o.t > 90).map(o => o.e); if (!l.length && marks.length) return look(marks[marks.length - 1]); if (!l.length || l.length < 2 && !big(l[0])) return null; const p = l[0].pos, z = l[l.length - 1].pos, mid = p.clone().add(z).multiplyScalar(.5), way = z.clone().sub(p), L = Math.max(way.length(), 1100, ...l.map(e => e.size * 2.4));
    if (way.length() < 300) bow(l[0], way); way.normalize(); const side = way.clone().cross(UP); if (side.lengthSq() < .05) side.set(1, 0, 0); side.normalize(); const best = [1, -1].map(s => z.clone().addScaledVector(way, L * .16 + 500).addScaledVector(side, s * (L * .22 + 750)).addScaledVector(UP, L * .06 + 220)).sort((x, y) => y.dot(SUN) - x.dot(SUN))[0];
    return best.length() < WORLD.planetR + 2000 ? null : { pos: best, look: mid.lerp(z, .45), deck: l.some(flat) };
  };
  // First the silence, then light runs along the hull, then it breaks in two. In the order you hit them
  function burn(dt) {
    if (g.strike.run) return; let i = 0, t = C.fuse; for (const o of doom) if (o.t > 90) { if (flat(o.e)) t += C.deckFuse; o.t = t; t += C.gap2; i++; }
    if (marks.length) { A.play('groan', { dist: marks[0].pos.distanceTo(g.pos) }); marks.length = 0; if (!i) N.line = 0; }
    for (let j = late.length - 1; j >= 0; j--) { const o = late[j]; if ((o.t -= dt) > 0) continue; late.splice(j, 1); X.explosion(o.p, o.k, { ring: o.k > 5, debris: true }); A.play('explode', { k: 1.6, dist: o.p.distanceTo(g.pos) }); }
    if (i) { if (i > 1) H.say(`${i} warships in one strike`, 2.6, 'good'); N.line = 0; }
    for (let j = 0; j < doom.length; j++) {
      const o = doom[j], e = o.e, run = flat(e) ? C.run + C.deckFuse : C.run; o.t -= dt; if (o.t < run && (o.b -= dt) <= 0) { o.b = run / 7; const s = o.n++ / 6 - .5; e.flare(s); }
      if (o.t > 0) continue; doom.splice(j--, 1); blow(o);
    }
    if (!doom.length && raked > 1 && !N.open && g.relaysUp()) { N.open = true; g.radio('interval', 0, true); H.say('They open the interval. No more neat lines, but no more joint salvoes', 3.6); } if (!doom.length) raked = 0;
  }
  function blow(o) {
    const e = o.e, p = e.pos, D = big(e), d = p.distanceTo(g.pos); if (flat(e)) { // a carrier dies from one end to the other
      e.dead = true; e.destroy(o.d); k.fallen(e, d < 20000); const f = bow(e, V()); for (let j = 0; j < 6; j++) late.push({ t: .12 + j * .2, k: j === 5 ? 7 : 3.5, p: p.clone().addScaledVector(f, (j / 5 - .5) * e.size * .8).add(V().randomDirection().multiplyScalar(120)) });
    } else { e.destroy(o.d); X.explosion(p, D ? 5.5 : 3.2, { ring: true, debris: true }); X.shock(p, D ? C.blast : C.blast * .5, 1.3, COL.gold); A.play('explode', { k: D ? 2.2 : 1.3, dist: d }); if (d < 9000) g.shake = Math.max(g.shake, D ? .45 : .25); }
    F.within(p, C.blast * (D ? .8 : .45), i => F.kill(i, a.randomDirection().multiplyScalar(900), 'wave')); for (const f of F.formations) if (f.alive && f.center.distanceTo(p) < T.nerve.sight) g.nerve.frighten(f, D ? C.fear : C.fear * .5);
    if (D) for (const s of squads) for (const n of s.ships) if (up(n) && n !== e && n.pos.distanceTo(p) < C.blast * (flat(e) ? 1.7 : 1)) { b.copy(n.pos).sub(p).normalize(); if (big(n) && !n.lame) { n.pierce(n.pos, b); cripple(n, b); } else sink(n, b, .35); raked++; } // the reactor takes whoever is alongside
    const s = e.squad; if (!s) return; if (!s.paid && !s.ships.some(up)) { s.paid = true; g.save.points += T.gain.squadron; H.say('Squadron destroyed', 2.6, 'good'); } g.radio(D ? 'dd' : 'hull', 60);
  }

  // Gas and fire out of the holes, as long as somebody is near enough to see it
  let ventT = 0; function vent(dt) {
    if ((ventT -= dt) > 0) return; ventT = .09; for (const e of hurt) { if (!e.alive || !e.wounds.length || e.pos.distanceTo(g.pos) > 16000) continue;
      const w = e.wounds[Math.random() * e.wounds.length | 0], out = Math.random() < .35, p = e.world(out ? w.a : w.b), d = e.world(out ? w.b : w.a).sub(p).negate().normalize(); X.burst(p, { n: w.t < 6 ? 5 : 2, dir: d, spread: .3, speed: e.size * (w.t < 6 ? .5 : .24), size: e.size * .012, life: 1.5, gain: w.t < 6 ? 3.4 : 1.8, drag: .6, color: w.t < 6 ? COL.gold : COL.ember }); }
  }
  // What a pulse of reach R would break: the nearest big ship with a hole in it. One at a time, so a line is still best struck along its length
  N.ripe = R => { let best = null, m = R; for (const e of hurt) { if (!up(e) || !e.wounds.length || !big(e)) continue; const d = e.pos.distanceTo(g.pos) - e.size * .5; if (d < m) { m = d; best = e; } } return best; };
  N.finish = R => { const e = N.ripe(R); if (!e) return null; e.tear(); sink(e, e.pos.clone().sub(g.pos).normalize(), flat(e) ? C.tear + C.deckFuse : C.tear); k.feed(C.feed[e.type]); g.contain = Math.max(0, g.contain - C.relief[e.type]); A.play('groan', { dist: e.pos.distanceTo(g.pos) }); H.say('The wound tears open', 1.8, 'good'); return e; };
  // A round that a pulse sent back. Enough of them do what a strike from the side does: a hole, and the ship is crippled
  N.returned = o => {
    for (const e of hurt) {
      if (!up(e) || e.pos.distanceTo(o.p) > e.size * .7 + 100) continue; const at = e.touch(o.o, o.p, 20); if (!at) continue; const d = o.v.clone().normalize(); X.burst(at, { n: 6, dir: d.clone().negate(), spread: .6, speed: 600, size: 12, life: .5, color: COL.gold });
      e.hp -= T.returned * (o.dmg || 1); const h = e.hp / e.max; if (h <= 0) { sink(e, d, .35); return true; } e.setDamage(h); if (!big(e)) return true;
      if (e.wounds.length < (flat(e) ? h < .4 ? 2 : h < .67 ? 1 : 0 : h < .45 ? 1 : 0)) e.pierce(at, d); if (flat(e) ? h < .4 && !e.lame : h < .45 && !e.lame) { if (flat(e)) { e.lame = true; e.charge = 0; e.list += .16; g.radio('deck', 50); } else cripple(e, d); }
      return true;
    } return false;
  };
  const hurt = [...S.carriers, ...S.ships];
  N.update = dt => {
    burn(dt); vent(dt);
    for (const e of S.carriers) if (e.alive) { if (e.list > 0) { const r = Math.min(e.list, dt * .05); e.list -= r; e.obj.quaternion.premultiply(q.setFromAxisAngle(bow(e, a), r)); } if (e.lame || e.doomed) { e.vel.multiplyScalar(Math.exp(-.12 * dt)); e.pos.addScaledVector(e.vel, dt); } } // it leans over, and stays that way
    const think = (thinkT -= dt) <= 0; if (think) thinkT = .7;
    for (const s of squads) { if (!s.on) continue; if (s.coverT > 0) s.coverT -= dt; if (think) command(s); guns(s, dt); for (const e of s.ships) sail(e, dt); if (s.mode === 'line' && !s.carrier && g.stage && s.center.distanceTo(g.pos) < 22000 && s.ships.filter(able).length > 2) { if (!N.open) say('line', 'Battle line. Strike it from the end, bow to stern', '', 999); } }
  };
  // A carrier keeps its distance: writes the way into out if the probe is too close, and returns whether it does
  N.standoff = (e, out) => { if (e.role !== 'reinforce' || g.hidden > 0 || e.pos.distanceTo(g.pos) > C.standoff) return false; out.copy(e.pos).sub(g.pos).normalize().addScaledVector(b.copy(e.pos).normalize(), .4).multiplyScalar(20000); return true; };
  N.clear = () => { doom.length = 0; for (const s of squads) { s.on = false; for (const e of s.ships) e.alive = e.obj.visible = false; } }; // no navy: for tests of everything else
  N.up = up; N.able = able; return N;
}
