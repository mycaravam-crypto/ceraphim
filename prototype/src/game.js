// The encounter: flight, energy, containment, impacts, fire control, stages. Visuals live in the other modules.
import * as THREE from 'three';
import { WORLD, COL, FEED, calm } from './config.js';
import { T, POWERS, GIVES, tnt, STAGES, LINES, LAST_WORDS, load, store, fresh, opt } from './rules.js';
import { NODES, node, path, ways, closed, apply } from './tree.js';
import { createNetwork } from './network.js';
import { createNerve } from './nerve.js';
import { createNavy } from './navy.js';
import { createWay } from './way.js';
import { createSurvival } from './survival.js';
import { createIgnition } from './ignition.js';
import { createStrike } from './strike.js';
import { createPowers } from './powers.js';
import { createAxiom } from './axiom.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), rnd = (a, b) => a + Math.random() * (b - a);
const a1 = V(), a2 = V(), a3 = V(), a4 = V(), nrm = V(), hitP = V(), aim = V(), dq = new THREE.Quaternion(), dq2 = new THREE.Quaternion(), eul = new THREE.Euler(0, 0, 0, 'YXZ');
const NAMES = ['A', 'B', 'C', 'D'];

export function createGame(ctx, m) { // m: { P, S, F, X, post, A, H, I }
  const { P, S, F, X, post, A, H, I } = m;
  const g = {
    ...m, q: ctx.q, save: load(), unit: Math.floor(ctx.q.ships / 40),
    pos: V(), old: V(), vel: V(), acc: V(), quat: new THREE.Quaternion(), fwd: V(0, 0, -1), right: V(1), up: V(0, 1),
    over: false, stage: 0, time: 0, energy: 1, contain: 0, starved: false, boosting: false, pain: 0, freeT: 0, slow: 0, shake: 0, bank: 0, yawV: 0, pitchV: 0,
    sel: null, selAng: 9, selDist: 0, tethers: 0, tracked: 0, breachT: 0, inside: false, decoded: false, hidden: 0, echo: V(), echoT: 0,
    pulseT: 0, scanE: null, scanP: 0, lance: 0, lanceT: 0, lanceF: 0, lanceAt: V(), clouds: Array.from({ length: 5 }, (_, i) => ({ id: 'c' + i, p: V(), r: 0, life: 0, age: 0, on: false })),
    stats: null, end: null, cam: null, msgSpeed: 0
  };
  const net = g.net = createNetwork(g), probeView = { pos: g.pos, vel: g.vel, acc: g.acc, fwd: g.fwd, boosting: false }, echoView = { pos: g.echo, vel: V(), acc: V(), fwd: V(0, 0, 1), boosting: false };
  const has = id => axiom.on && id in POWERS || !!g.save.evo[id] || !!GIVES[id] && !!g.save.evo[GIVES[id]], strategic = [...S.anchors, ...S.relays, S.citadel], solid = [...strategic, ...S.wardens, ...S.carriers, ...S.ships];
  S.anchors.forEach((e, i) => { e.name = 'Shield anchor ' + NAMES[i]; }); S.relays.forEach((e, i) => { e.name = 'Command relay ' + (i + 1); }); S.taps.forEach((e, i) => { e.name = 'Core tap ' + (i + 1); });
  g.anchorsUp = () => S.anchors.reduce((n, e) => n + (e.alive ? 1 : 0), 0); g.relaysUp = () => S.relays.reduce((n, e) => n + (e.alive ? 1 : 0), 0);
  g.lost = () => strategic.length - strategic.reduce((n, e) => n + (e.alive ? 1 : 0), 0);
  g.breach = () => T.breach[Math.max(1, S.anchors.reduce((n, e) => n + (e.alive && !(e.sub > 0) ? 1 : 0), 0))]; // m/s; an anchor that listens to you holds nothing
  g.toll = (e, mass) => { const t = mass ? T.massToll : T.toll[e.type] || .85; return has('heart') && e.det === 3 ? 1 - (1 - t) * T.heartToll : t; }; // speed left after going through
  g.shieldUp = () => g.anchorsUp() > 0; const sealed = e => e.type === 'tap' && g.shieldUp() && !g.inside, tapsOpen = () => g.decoded || !g.shieldUp();
  g.nearTap = () => (S.taps.some(t => t.alive) ? S.taps.filter(t => t.alive) : S.taps).reduce((x, y) => x.pos.distanceTo(g.pos) < y.pos.distanceTo(g.pos) ? x : y);
  g.goal = () => { if (g.stage > 2) { if (ig.phase === 'hold' || ig.phase === 'escape') return ig.tap; if (!g.aegis()) return g.nearTap(); return S.wardens.filter(w => w.alive).reduce((x, y) => x.pos.distanceTo(g.pos) < y.pos.distanceTo(g.pos) ? x : y); } let best = null, md = 1e12; for (const e of S.anchors) if (e.alive) { const d = e.pos.distanceTo(g.pos) * (g.sel === e ? .3 : 1); if (d < md) { md = d; best = e; } } return best; };
  const bonus = () => Math.min(T.chainMax, g.chain * T.chainStep), topOver = (n = g.chain) => T.over * (has('deep') ? 1.32 : 1) * (1 + Math.min(T.chainMax, n * T.chainStep));
  // Relays feed what they protect. The front relay carries two anchors, any two relays carry the Citadel.
  const feeds = r => r.alive && !(r.sub > 0), linked = e => e.type === 'anchor' ? feeds(S.relays[FEED[e.index]]) : e.type === 'citadel' ? S.relays.filter(feeds).length > 1 : false;
  const link = g.link = () => { S.anchors.forEach(e => { e.linkFrom = S.relays[FEED[e.index]]; }); S.citadel.linkFrom = S.relays.find(r => r.alive) || null; for (const e of [...S.anchors, S.citadel]) e.linked = e.alive && linked(e) ? 1 : 0; };
  g.wardensUp = () => S.wardens.reduce((n, w) => n + (w.alive ? 1 : 0), 0); g.aegis = () => g.stage === 3 && !ig.planted && g.wardensUp() >= T.aegisMin; g.bonus = bonus;

  // ---------- Radio ----------
  const heard = {}; let radT = 0;
  const speaks = { 'Lattice Control': () => g.relaysUp() > 0, 'Defense analysis': () => g.relaysUp() > 0, 'Compact Fleet': () => net.nodes.length > 0, 'Warden Second': () => g.wardensUp() > 0, Citadel: () => S.citadel.alive };
  g.radio = (k, every, force) => { if (axiom.on) return; // the dead do not talk: somebody else says it, or nobody
    if (speaks[LINES[k][0]]?.() === false && !LAST_WORDS.includes(k)) { if (!LINES[k += '_']) return; } if (heard[k] && (!every || g.time - heard[k] < every)) return; if (radT > 2 && !force) return; heard[k] = g.time || .01; radT = 5.5; const [who, text] = LINES[k]; H.radio(who, text, 5, !g.decoded && g.stage < 2 && who !== 'Survey lead'); A.play('radio'); };

  const ig = g.ig = createIgnition(ctx, g, { hold: (n, q) => hold(n, q), drain: n => drain(n), feed: n => feed(n), axes: () => axes(), setEnd: e => { g.end = e; } });

  // ---------- Start of a run ----------
  g.reset = () => {
    axiom.leave(); ig.reset(); g.sealed3 = false; const s = g.save; apply(s.evo); P.reset(); S.reset(); F.reset(); X.reset(); X.mine.clear(); X.foe.clear(); for (const h in heard) delete heard[h]; for (let i = 0; i < 6; i++) X.beam('t' + i, null); X.beam('lance', null);
    g.pos.copy(WORLD.start); g.old.copy(g.pos); g.quat.setFromRotationMatrix(new THREE.Matrix4().lookAt(g.pos, a1.set(0, 9000, 0), a2.set(0, 1, 0))); axes(); g.vel.copy(g.fwd).multiplyScalar(1900); g.acc.set(0, 0, 0);
    Object.assign(g, { stage: 0, time: 0, energy: T.energy, contain: 0, starved: false, boosting: false, pain: 0, freeT: 9, slow: 0, slowK: 0, shake: 0, bank: 0, yawV: 0, pitchV: 0, sel: null, tethers: 0, tracked: 0, breachT: 0, inside: false, decoded: false, hidden: 0, shieldAt: -9, ringT: 0, holdRoom: T.holdBurst, breached: false, turned: false, chain: 0, chainT: 0, sapT: 0, aegisOn: false, echoT: 0, echoCd: 0, pulseT: 0, scanE: null, lance: 0, lanceT: 20, lanceF: 0, end: null, cam: null });
    g.fall = true; g.met = 0; g.stats = { ships: 0, warships: 0, rams: 0, topHit: 0, topV: 0, missed: 0, bestPass: 0, bestChain: 0, pass: 0, passT: 0, objects: 0 }; radT = 0;
    const k = 1 + (s.level - 1) * .15; for (const e of solid) Object.assign(e, { hp: T.hp[e.type] * k, max: T.hp[e.type] * k, det: 0, imp: 0, cd: rnd(1, 4), chg: 0, burst: 0, dead: false, tether: false, sub: 0 }); for (const e of S.taps) Object.assign(e, { alive: true, det: 0, hp: 1, max: 1, imp: 0 });
    for (const c of g.clouds) c.life = 0; blasts.length = 0; strike.reset(); powers.reset(); nerve.reset(); survival.reset(); way.reset(); link(); for (const e of S.taps) e.aegis = 0; F.fireRate = 1; F.budget = 70 + 12 * Math.min(4, s.level); P.shield.set(4); net.reset(s); net.deploy(s.level); navy.reset();
    I.release(); H.title(STAGES[0][0], STAGES[0][1], 4.5); if (g.world === 'axiom') { axiom.begin(); axes(); }
  };
  // The survey flight to strike next, once it is time: still ahead, and either near or all there is left to look at
  g.survey = () => { if (g.stage > 0 || axiom.on) return null; let best = null, m = 1e12; for (const f of F.formations) if (f.tag === 'survey' && f.alive > 3 && f.center.lengthSq() < g.pos.lengthSq()) { const d = f.center.distanceTo(g.pos); if (d < m) { m = d; best = f; } } return best && (g.decoded || m < T.survey.hail) ? best : null; };
  function setStage(n) { if (n <= g.stage) return; g.stage = n; for (const f of F.formations) f.calm = false; if (STAGES[n][0]) H.title(STAGES[n][0], STAGES[n][1], 3.6); if (n > 1) g.decoded = g.decoded || n > 2; }
  function flow() {
    const d = g.pos.length(); if (g.stage === 0) { if (g.time > 3) g.radio(g.save.level > 1 ? 'again' : 'far');
      if (g.save.level < 2) for (const f of F.formations) if (f.tag === 'survey' && f.alive > 3) { const near = f.center.distanceTo(g.pos); if (near < 7000) g.radio('near'); if (near < 2200) g.radio('mirror', 0, true); if (heard.mirror && near < 4000 && g.time - heard.mirror > 5) g.radio('odd', 0, true); }
       if (g.vel.length() > 200 && a1.copy(WORLD.start).negate().angleTo(g.vel) > .5) g.turned = true; if (g.turned && g.time > 6) g.radio('turn'); if (d < WORLD.detect || g.stats.ships > 0) { const cut = F.formations.some(f => f.tag === 'survey' && f.alive < f.size * .7) || g.stats.ships > 0; setStage(1); g.met = g.time; A.play('detected'); g.radio(cut ? 'lost' : 'seen', 0, true); } }
    if (g.stage === 1 && g.time - g.met > 5.5) g.radio('seen', 0, true);
    if (g.stage === 1 && (d < 90000 || !F.formations.some(f => f.tag === 'vanguard' && f.alive > 3) || g.lost())) { setStage(2); if (F.formations.some(f => f.tag === 'vanguard' && f.alive > 3)) g.radio('picket', 0, true); }
    if (g.stage === 2 && g.lost() >= 2 && !g.alarmed) { g.alarmed = true; net.alarm(); } if (g.stage < 2) g.alarmed = false;
    if (g.stage === 2 && (!g.shieldUp() || g.inside)) { setStage(3); A.play('detected'); g.radio('last', 0, true); S.wardens.forEach(w => { if (!w.dead) w.alive = w.obj.visible = true; }); if (g.aegis()) { g.aegisOn = true; H.title('Last stand', 'Wardens hold an Aegis over the core taps', 4); g.radio('aegis', 0, true); } }
    if (g.stage === 3 && !ig.planted) g.radio('taps', 45);
  }
  // What to go for next, for the HUD: the goal, or the relay that feeds it. Keeps to its choice until another is clearly nearer
  let led = null;
  g.lead = () => {
    if (axiom.on) return axiom.lead();
    const t = g.goal(); if (g.stage !== 2 || !t) return led = t; if (!led?.alive || led.type !== 'anchor' || t.pos.distanceTo(g.pos) < led.pos.distanceTo(g.pos) * .75 || g.sel === t) led = t;
    return led.linked && led.linkFrom?.alive ? led.linkFrom : led;
  };
  // What the player should press now, if one button stands out
  g.cue = () => axiom.on ? '' : g.end || ig.inside || strike.focus || strike.run ? '' : (g.tethers || g.shellOn || g.ripe()) && g.pulseT <= 0 && g.energy >= T.pulseCost ? 'pulse' : g.survey() ? 'strike' : !g.scanE && (g.stage === 0 && !g.decoded || g.stage === 3 && ig.phase === 'ready' && !g.aegis() && !S.taps.some(t => t.alive && t.det === 3)) ? 'scan' : g.stage === 1 ? 'strike' : '';
  g.objective = () => {
    if (axiom.on) return axiom.objective();
    if (g.survey()) return [g.save.level > 1 ? 'Go through the pickets' : 'They take you for debris', I.touch ? 'Hold Strike, sweep, let go' : 'Hold left mouse, sweep, let go'];
    if (g.stage === 0) return g.decoded ? ['Close on the planet', I.touch ? 'Tap Strike to dash' : 'Click to dash, W to fly'] : ['Scan the planet, or go in blind', I.touch ? 'Aim at it and tap Scan' : 'F, or right mouse'];
    if (g.stage === 1) return ['Go through the vanguard', I.touch ? 'Hold Strike, sweep, let go' : 'Hold left mouse, sweep, let go'];
    if (g.stage === 2) { const n = g.anchorsUp(); const e = g.lead(); if (!e) return ['', '']; return [`Destroy ${e.name.toLowerCase().replace(/ \w$/, x => x.toUpperCase())}`, n < 3 ? `Or breach the shield at ${g.breach().toLocaleString('en-US')} m/s` : e.type === 'relay' ? `It feeds ${led.name.toLowerCase().replace(/ \w$/, x => x.toUpperCase())}` : `${n} anchors hold the shield`]; }
    if (ig.phase !== 'ready') return ig.objective();
    if (g.aegis()) { const n = g.wardensUp() - T.aegisMin + 1; return [`Destroy ${n} more ${n > 1 ? 'wardens' : 'warden'} to break the Aegis`, `Or strike a tap above ${T.aegisBreak.toLocaleString('en-US')} m/s`]; }
    return ig.objective();
  };

  // ---------- Costs. Nothing kills the probe; things hold it. ----------
  function hold(n, quiet) { if (g.end || strike.run || strike.wake) return; n = Math.min(n, g.holdRoom); g.holdRoom -= n; g.contain = clamp(g.contain + n, 0, 100); g.pain += n; g.freeT = 0; if (!quiet) { g.shake = Math.min(1, g.shake + n / 26); H.hurt(clamp(n / 18, .1, 1)); } if (g.contain > 60) g.radio('low', 30); if (g.contain >= 100) { if (ig.safe) g.contain = 99; else g.end = 'contained'; } }
  function drain(n) { g.energy = Math.max(0, g.energy - n); if (g.energy <= 0 && !g.starved) { g.starved = true; H.say('Energy gone. Drift clear and recover.', 2.6, 'danger'); A.play('no'); } }
  const feed = n => { g.energy = Math.min(T.energy, g.energy + n); };

  // ---------- Flight ----------
  function axes() { g.fwd.set(0, 0, -1).applyQuaternion(g.quat); g.right.set(1, 0, 0).applyQuaternion(g.quat); g.up.set(0, 1, 0).applyQuaternion(g.quat); }
  const spin = (x, y, z) => g.quat.multiply(dq.setFromEuler(eul.set(x, y, z))).normalize();
  function fly(dt) {
    const mz = I.z, ix = I.x, my = I.y, per = 1 / Math.max(dt, .001);
    // Near a target the look slows down for fine aim, but not while you are swinging through
    I.slow = g.sel && g.selAng < .1 ? clamp(.65 + (Math.hypot(g.yawV, g.pitchV) - .5) * .35, .65, 1) : 1;
    const e = 1 - Math.exp(-30 * dt), lim = T.turnMax * dt, lx = clamp(I.dx * e, -lim, lim), ty = clamp(I.dy * e, -lim, lim); I.dx = clamp(I.dx - lx, -1, 1); I.dy = clamp(I.dy - ty, -1, 1);
    const mx = ix, tx = lx;
    g.yawV = tx * per; g.pitchV = ty * per; const roll = I.roll; spin(ty, tx, roll * 1.9 * dt); axes();
    if (g.sel && g.sel.det && !sealed(g.sel) && g.selAng < .07 && I.touch && I.aiming) { // the pull lets go as soon as you steer away from the target
      a1.copy(aim).sub(g.pos).normalize(); const px = a1.dot(g.right), py = a1.dot(g.up), toward = (py * g.pitchV - px * g.yawV) / Math.max(Math.hypot(px, py), .004), pull = clamp(1 + toward / .15, 0, 1);
      dq.setFromUnitVectors(g.fwd, a1); g.quat.premultiply(dq2.identity().slerp(dq, Math.min(1, dt * 1.4 * pull))); axes();
    }
    if (opt.assist && !roll && Math.abs(g.fwd.y) < .94) { spin(0, 0, -g.right.y * Math.min(1, 2.2 * dt)); axes(); }
    g.boosting = false;
    a1.set(0, 0, 0).addScaledVector(g.fwd, mz * (mz < 0 ? .6 : 1)).addScaledVector(g.right, mx * .8).addScaledVector(g.up, my * .8); if (a1.lengthSq() > 1) a1.normalize(); const push = a1.length(); if (push || g.tethers || g.stage > 1) g.fall = false; // until the player acts it falls like the debris they take it for
    a4.copy(g.vel); const dragK = Math.pow(T.tetherDrag, g.tethers), weak = (g.starved ? .5 : 1) * dragK;
    if (opt.assist) {
      const v0 = g.vel.length(), k = 1 - Math.exp(-T.accel * (push ? 1 : .4) * dt), top = T.cruise * weak * push, cos = push && v0 > 200 ? g.vel.dot(a1) / v0 / push : -1;
      const turn = clamp((cos + .5) / .5, 0, 1); // 1: swing the path round at full speed. 0: thrust against it, which costs speed
      if (turn > 0) { a2.copy(g.vel).divideScalar(v0); a3.copy(a1).divideScalar(push); dq.setFromUnitVectors(a2, a3); a2.applyQuaternion(dq2.identity().slerp(dq, 1 - Math.exp(-T.grip * dragK * dt))).multiplyScalar(v0 + (top - v0) * k); }
      if (!g.fall) g.vel.lerp(a1.multiplyScalar(top / (push || 1)), k); if (turn > 0) g.vel.lerp(a2, turn);
    }
    else { g.vel.addScaledVector(a1, T.free.acc * weak * dt); const cap = T.free.top * dragK; if (g.vel.length() > cap) g.vel.setLength(Math.max(cap, g.vel.length() * (1 - 1.2 * dt))); if (I.brake) g.vel.multiplyScalar(Math.exp(-2.5 * dt)); }
    feed(T.regen * dt); if (g.starved && g.energy > T.restart) g.starved = false;
    if (g.stage > 1 && Math.abs(ix) > .5) net.see('strafe', dt * .03);
    a2.copy(g.vel).sub(a4).divideScalar(Math.max(dt, .001)); g.acc.lerp(a2, 1 - Math.exp(-3 * dt));
    g.old.copy(g.pos); g.pos.addScaledVector(g.vel, dt); const v = g.vel.length(); g.stats.topV = Math.max(g.stats.topV, v); collide(dt, v);
    const far = g.pos.length(); if (far > WORLD.bounds) { g.vel.addScaledVector(g.pos, -(far - WORLD.bounds) / far * 1.5 * dt); if (g.time - g.msgSpeed > 4) { g.msgSpeed = g.time; H.say(axiom.on ? 'The figure is behind you. Turn back.' : 'Hespera is behind you. Turn back.', 2.4); } }
    g.bank += (clamp(g.yawV * .55 - mx * .3, -1, 1) - g.bank) * (1 - Math.exp(-6 * dt));
  }

  // ---------- Contact ----------
  function ground() { if (P.flat.t > 3 || g.pos.length() > WORLD.shieldR) return; g.pos.setLength(WORLD.shieldR + 60); nrm.copy(g.pos).normalize(); const s = g.vel.dot(nrm); if (s < 0) g.vel.addScaledVector(nrm, -1.5 * s); } // the world behind the Axiom is not a target yet
  // Fraction along old->pos where the path crosses a sphere of radius r around the origin, or -1
  function crossSphere(r) { a1.copy(g.pos).sub(g.old); const A2 = a1.lengthSq(); if (!A2) return -1; const B = g.old.dot(a1), C = g.old.lengthSq() - r * r, D = B * B - A2 * C; if (D < 0) return -1; const s = Math.sqrt(D), t0 = (-B - s) / A2, t1 = (-B + s) / A2; return t0 >= 0 && t0 <= 1 ? t0 : t1 >= 0 && t1 <= 1 ? t1 : -1; }
  const blasts = []; // sappers going off one after another
  function detonate(p, q) { X.sapper ? X.sapper(p) : X.explosion(p, 2, { color: COL.danger, ring: true }); A.play('explode', { k: .8, dist: p.distanceTo(g.pos) }); let n = 0; F.within(p, T.sapR, (j, jp, jv, jf) => { const o = jf || F.formationOf(j); if (n++ < 7) { if (o?.kind === 'sapper') blasts.push({ i: j, t: .07 + Math.random() * .1, q: q + 1 }); else F.kill(j, a2.randomDirection().multiplyScalar(600), 'wave'); } }); }
  function chainReact(dt) { for (let k = blasts.length - 1; k >= 0; k--) { const b = blasts[k]; if ((b.t -= dt) > 0) continue; blasts[k] = blasts[blasts.length - 1]; blasts.pop(); const f = F.formationOf(b.i); if (!f || f.kind !== 'sapper' || b.q > 9) continue; F.get(b.i, hitP, a3); const at = hitP.clone(); F.kill(b.i, a3.multiplyScalar(.2), 'wave'); detonate(at, b.q); } }
  function ramShip(i, p, v, f) {
    if (g.end) return; const sp = g.vel.length(), run = strike.run; if (run && f?.subverted > 0 || run && run.x.p === 'turn' && run.x.f === f) return;
    if (f?.kind === 'sapper') { const at = p.clone(); F.kill(i, a2.copy(g.vel).multiplyScalar(.1), 'wave'); if (g.sapT <= 0 && !run?.sap) { if (run) run.sap = true; g.sapT = T.sapGap; X.sapper ? X.sapper(at) : X.explosion(at, 2, { color: COL.danger, ring: true }); hold(T.sapHold); drain(T.sapDrain); A.play('explode', { k: 1 }); if (g.time - g.msgSpeed > 6) { g.msgSpeed = g.time; H.say('Sappers. Set them off with a pulse, do not go through them.', 2.4, 'danger'); } g.radio('sapper', 60); } return; } if (sp < T.ramShip) { if (a1.copy(g.vel).sub(v).length() < 700) { a2.copy(p).sub(g.pos).normalize().multiplyScalar(500); F.kill(i, a2, 'bolt'); hold(1.6); return; } }
    a2.copy(g.vel).multiplyScalar(.35).clampLength(0, 3400).add(a3.randomDirection().multiplyScalar(500)); hitP.copy(p); F.kill(i, a2, 'ram'); g.stats.rams++; g.stats.pass++; g.chain += f?.kind === 'bulwark' ? 2 : 1; g.chainT = T.chainTime; g.stats.bestChain = Math.max(g.stats.bestChain, g.chain); if (g.chain > 30) g.radio('streak', 90); if (run) g.vel.multiplyScalar(f?.kind === 'bulwark' ? .998 : .9995); else if (f?.kind === 'bulwark' && !has('skin')) g.vel.multiplyScalar(.99); g.stats.passT = 1.2; g.stats.topHit = Math.max(g.stats.topHit, sp); net.see('impact', run ? .006 : .018); if (g.stage > 0) g.radio('hit');
    if (net.knows('impact', f) && !has('skin')) { drain(run ? .35 : 1.4); g.vel.multiplyScalar(run ? .998 : .988); } else feed(run ? T.strikeHarvest : T.harvest);
    if (run) { if (g.stats.pass % 6 === 1) { X.pierce(hitP, run.dir, 1); A.play('ram', { k: .5 }); } if (has('chain') && g.stats.pass % 3 === 0) { let n = 0; F.within(hitP, 520, j => { if (n++ < 5) F.kill(j, a2, 'ram'); }); } return; }
    g.shake = Math.min(.8, g.shake + .16); if (!calm && g.slow <= 0 && g.stats.pass < 3) g.slow = .03; A.play('ram', { k: clamp(sp / 9000, .2, 1) }); H.hit('ram');
    X.pierce(hitP, a3.copy(g.vel).normalize(), 1); if (has('chain')) { let n = 0; F.within(hitP, 520, j => { if (n++ < 5) { F.kill(j, a2, 'wave'); } }); }
  }
  function collide(dt, v) {
    if (axiom.on) { axiom.collide(strike.run?.x, v); ground(); return; }
    const x = strike.run?.x, slip = x?.p === 'slip', mass = x?.p === 'mass'; // slipping, only the shield and the ground are real
    if (!slip && !(g.fall && !g.stage)) F.sweep(g.old, g.pos, strike.run ? T.strikeShock * (mass ? T.massShock : 1) * strike.width(v) : has('freefall') ? 260 : 60, ramShip); if (g.end) return;
    if (g.boosting && has('wake') && v > 4000) F.within(g.old, 1000, i => { if (Math.random() < dt * 53) { a2.copy(g.vel).multiplyScalar(.3).clampLength(0, 3000).add(a3.randomDirection().multiplyScalar(900)); F.kill(i, a2, 'wave'); } });
    if (!slip) for (const e of solid) { if (!e.alive || e.doomed || e.imp > 0 || x?.p === 'turn' && x.e === e || e.pos.distanceTo(g.pos) > e.r + v * dt + 100) continue; const at = e.touch(g.old, g.pos, strike.run && v > T.pierce ? strike.run.x?.e === e ? T.strikeGrip : T.shock : 14); if (at) impact(e, at, v); if (g.end) return; }
    const rr = Math.hypot(g.pos.x, g.pos.z); if (!slip && Math.abs(rr - WORLD.ringR) < 1800 + v * dt && Math.abs(g.pos.y) < 1800 + v * dt && g.ringT <= 0) { const at = S.ring.touch(g.old, g.pos, 12); if (at) { g.ringT = .5; if (v > T.pierce) { X.pierce(at, a3.copy(g.vel).normalize(), 5); A.play('bigRam', { k: .6 }); g.shake = .7; g.vel.multiplyScalar(.9); net.see('impact', .05); } else bounce(at, 2); } }
    if (!slip) for (const c of g.clouds) if (c.life > .5 && c.age > 1.4 && c.p.distanceTo(g.pos) < c.r) { const k = Math.min((v / 5000) ** 2, v * .00036); hold(T.debrisHold * k * dt * 4, true); drain(16 * k * dt); H.hurt(.15 * k); g.shake = Math.max(g.shake, .25 * Math.min(1, k)); if (Math.random() < dt * 40) X.burst(g.pos, { n: 3, speed: 500, size: 14, life: .3, color: COL.gold }); if (g.time - g.msgSpeed > 2) { g.msgSpeed = g.time; H.say('Debris. Slow down or pulse.', 1.4, 'danger'); } }
    // The shield
    const wasIn = g.inside; if (g.shieldUp() && !wasIn && g.pos.length() < WORLD.shieldR) {
      const t = crossSphere(WORLD.shieldR); hitP.copy(g.old).lerp(g.pos, t < 0 ? 0 : t); const need = g.breach();
      if (g.breached) { g.inside = true; P.shield.open(a3.copy(hitP).normalize(), 6); P.shield.hit(hitP, .5); }
      else if (g.boosting && v > need) { g.inside = g.breached = true; a3.copy(hitP).normalize(); P.shield.open(a3, 14); P.shield.hit(hitP, 1); A.play('breach'); g.shake = 1; X.shock(hitP, 9000, 1.4, COL.ember); H.say('Shield breached', 2.4, 'good'); g.radio('breach', 0, true); g.slow = calm ? 0 : .16; }
      else { g.pos.copy(hitP).setLength(WORLD.shieldR + 30); nrm.copy(hitP).normalize(); const s = g.vel.dot(nrm); if (s < 0) g.vel.addScaledVector(nrm, -1.6 * s); P.shield.hit(hitP, .8); if (g.time - g.shieldAt < 2.5) return; g.shieldAt = g.time; A.play('shieldHit'); hold(9); drain(8); H.say(`Shield holds. It breaks above ${need.toLocaleString('en-US')} m/s. You had ${Math.round(v).toLocaleString('en-US')}.`, 3, 'danger'); }
    } else if (wasIn && g.pos.length() > WORLD.shieldR + 200) { g.inside = false; }
    // The ground
    if (g.pos.length() < WORLD.planetR + 40) {
      const tap = g.nearTap(), t = crossSphere(WORLD.planetR + 40); hitP.copy(g.old).lerp(g.pos, t < 0 ? 0 : t);
      const near = hitP.distanceTo(tap.pos) < 2600; if (near && tap.alive && g.boosting && v > T.tap && pierces(v) && ig.canPrepare(tap)) return enter(tap);
      nrm.copy(hitP).normalize(); g.pos.copy(nrm).multiplyScalar(WORLD.planetR + 260); const s = g.vel.dot(nrm); if (s < 0) g.vel.addScaledVector(nrm, -1.5 * s);
      P.scar(nrm.clone(), clamp(v / 40000, .15, .8)); X.explosion(hitP, clamp(v / 2300, 2, 12), { color: COL.magma, ring: true, debris: true }); A.play('bigRam', { k: 1 }); hold(7); if (ig.phase === 'ready') H.say(near && v > T.tap ? pierces(v) ? UNREAD : AEGIS : v > T.tap ? 'The crust holds here. The way in is a core tap.' : `Too slow. Enter a core tap above ${T.tap.toLocaleString('en-US')} m/s.`, 3, 'danger');
    }
    if (g.aegis()) for (const e of S.taps) { // the dome stops you at its surface, from outside only
      const R = e.aegisR; if (e.aegis < .2 || g.pos.distanceTo(e.pos) > R || g.old.distanceTo(e.pos) <= R) continue;
      const at = a1.copy(g.old).sub(e.pos).setLength(R).add(e.pos).clone(); e.aegisHit?.(at); g.shake = 1; X.shock(at, 2600, 1, COL.gold);
      if (pierces(v) && g.boosting) { X.pierce(at, a3.copy(g.vel).normalize(), 7); A.play('shieldCollapse'); H.say('Through the Aegis', 1.6, 'good'); } else { g.pos.copy(at).addScaledVector(a1.copy(at).sub(e.pos).normalize(), 40); bounce(at, 5); A.play('shieldHit'); H.say(AEGIS, 2.8, 'danger'); return; }
    }
    for (const e of S.taps) { if (g.inside || !g.shieldUp()) { if (e.pos.distanceTo(g.pos) < e.r + v * dt + 200) { const at = e.touch(g.old, g.pos, 30); if (at) { if (g.boosting && v > T.tap && pierces(v) && ig.canPrepare(e)) return enter(e); const held = v > T.tap && !pierces(v); bounce(at, e.imp <= 0 ? 5 : 0); if (e.imp <= 0) { e.imp = 1; if (held) { X.shock(e.pos, 3400, 1.2, COL.gold); A.play('shieldHit'); } if (ig.phase === 'ready') H.say(held ? AEGIS : v > T.tap ? UNREAD : 'Too slow. Strike it.', 2.8, 'danger'); } } } } }
  }
  function bounce(at, n) { nrm.copy(g.old).sub(at); if (nrm.lengthSq() < 1) nrm.copy(g.vel).negate(); nrm.normalize(); g.pos.copy(at).addScaledVector(nrm, 40); const c = -g.vel.dot(nrm); if (c > 0) g.vel.addScaledVector(nrm, c * 1.4); hold(n); A.play('ram', { k: .5 }); }
  const AEGIS = `The Aegis holds. Destroy wardens, or strike above ${T.aegisBreak.toLocaleString('en-US')} m/s.`, pierces = v => !g.aegis() || v > T.aegisBreak;
  const UNREAD = 'The shaft is shut. Scan the tap to find the way in.';
  function enter(tap) { if (ig.phase !== 'ready') return; strike.abort(); ig.begin(tap); g.stats.topHit = Math.max(g.stats.topHit, g.vel.length()); }

  function weakHit(e, p) { return e.det === 3 && e.weak && e.weak.some(w => w.distanceTo(p) < T.weakR * (e.type === 'warden' ? .4 : 1)); }
  // Every hit on a structure. info: { amount (t of TNT), type, point }
  g.solid = solid; g.damage = damage;
  function damage(e, info) { // info.alone: relays do not help it
    const ram = info.type === 'impact', h0 = e.hp / e.max, weak = weakHit(e, info.point); e.hp -= info.amount * (linked(e) && !info.alone ? T.linked : 1) * net.mult() * (e.det === 3 ? T.analyzedMul : 1) * (weak ? T.weakMul * (has('insight') ? 1.5 : 1) : 1);
    if (e.hp > 0) { const h = e.hp / e.max; e.setDamage(h); if (Math.floor(h0 * 4) > Math.floor(h * 4)) X.explosion(info.point, ram ? 7 : 3, { ring: ram, debris: true }); return false; }
    if (e.naval) { navy.sink(e, a3.copy(g.vel).normalize().clone()); return true; } e.dead = true; g.stats.objects++; e.destroy(a3.copy(g.vel).normalize()); fallen(e, ram); return true;
  }
  function fallen(e, ram) {
    const p = e.pos, d = p.distanceTo(g.pos), size = { anchor: 14, relay: 11, citadel: 30, warden: 6, carrier: 10 }[e.type]; X.explosion(p, size, { ring: true, debris: true }); X.shock(p, size * 900, 1.8, COL.gold); post.flash(ram ? .5 : .2); g.shake = 1; g.energy = T.energy; g.starved = false; g.contain = Math.max(0, g.contain - 25);
    F.within(p, size * 170, i => { a2.randomDirection().multiplyScalar(900); F.kill(i, a2, 'wave'); });
    if (e.type === 'anchor') { g.save.points += T.gain.anchor; const n = g.anchorsUp(); S.ring.breakAt(ringAngle(p)); P.shield.set(n); A.play('anchorDown', { dist: d }); H.title(n ? `${n} ${n > 1 ? 'anchors' : 'anchor'} left` : 'The shield is down', n && n < 3 ? `The shield now breaks at ${T.breach[n].toLocaleString('en-US')} m/s` : n ? 'The ring is open to space' : 'Hespera has nothing in front of it', 3.2); g.radio(['open', 'anchor3', 'anchor2', 'anchor'][n], 0, true); if (!n) { P.shield.collapse(a3.copy(p).normalize().clone()); A.play('shieldCollapse'); S.taps.forEach(t => { t.det = Math.max(2, t.det); }); } }
    if (e.type === 'relay') { net.lift('chain'); g.save.points += T.gain.relay; F.setCoord(e.index, .1); A.play('relayDown', { dist: d }); const n = g.relaysUp(); H.title('Relay destroyed', n ? 'What it fed is exposed. Its formations are cut off: no orders, no warnings' : 'Nobody is coordinating them now', 3); g.radio(n ? 'relay' : 'relays', 0, true); }
    if (e.type === 'citadel') { g.save.points += T.gain.citadel; g.lance = 0; A.play('anchorDown', { k: 1.4, dist: d }); H.title('The Citadel falls', g.relaysUp() ? 'No lance, and they learn much more slowly now.' : 'No lance.', 3.6); g.radio('citadel', 0, true); }
    if (e.type === 'warden') { g.save.points += T.gain.warden; A.play('explode', { k: 1.4, dist: d }); H.say('Warden destroyed. Tether gone.', 2.2, 'good'); g.radio('wdown', 60); }
    if (e.type === 'carrier') { g.save.points += T.gain.carrier; A.play('explode', { k: 1.8, dist: d }); H.say('Carrier destroyed. Fewer reinforcements.', 2.6, 'good'); g.radio('cdown', 0, true); }
    if (['anchor', 'relay', 'citadel'].includes(e.type)) { store(g.save); if (ram && !strike.run && !calm && d < 6000) g.cam = { t: 0, life: 1.9, p: p.clone(), dir: g.vel.clone().normalize(), side: g.right.clone(), size }; }
    link(); if (g.aegisOn && !g.aegis()) { g.aegisOn = false; H.title('The Aegis breaks', 'The core taps are open', 3.2); A.play('shieldCollapse'); g.radio('aegis0', 0, true); }
    if (g.chain) g.chainT = T.chainTime; net.rally();
  }
  const ringAngle = p => Math.atan2(p.x, p.z) * 180 / Math.PI;
  function impact(e, at, v) {
    hitP.copy(at); a4.copy(g.vel).normalize(); const heavy = strike.run?.x?.p === 'mass' && strike.run.x.e === e, more = strike.force(e), E = tnt(v) * (heavy ? T.massHit : 1) * more.hit; e.imp = v > T.pierce ? 1.5 : .6;
    if (v > 400) { g.stats.rams++; g.stats.topHit = Math.max(g.stats.topHit, v); net.see('impact', .22); a3.copy(a4).negate(); net.see('vector', net.approach.lengthSq() > .1 && a3.dot(net.approach) > .6 * net.approach.length() ? .4 : .1); net.from(a3); } if (e.naval && v > T.pierce) { if (has('devour')) feed(T.devour); if (has('spall')) powers.shred(e.pos, T.spallR + e.r, T.spallMax); return navy.struck(e, hitP, v, heavy || more.hit > 1.4); }
    const relay = heavy && !more.alone && net.answered('mass', { e }) ? e.linkFrom : null, load = Math.min(E, e.max * Math.min(1, T.cap[e.type] * (heavy ? T.massCap : 1) * more.cap)), dead = damage(e, { amount: load * (relay ? 1 - T.answer.brace : 1), alone: more.alone, type: 'impact', point: hitP });
    if (relay?.alive) { const q = relay.pos.clone().setLength(relay.pos.length() + relay.r); X.shock(q, 2600, 1.2, COL.gold); X.explosion(q, 5, { debris: true }); damage(relay, { amount: Math.min(load * T.answer.brace, relay.max * T.cap.relay), type: 'brace', point: q }); } if (v > 400) { g.slow = calm ? 0 : dead ? .2 : .11; g.shake = 1; X.pierce(hitP, a4, dead ? 8 : 5); A.play('bigRam', { k: clamp(E / 165, .3, 1.3) }); H.hit('ram'); post.flash(.25); }
    if (v > T.pierce) { g.vel.multiplyScalar(g.toll(e, heavy)); if (has('devour')) feed(T.devour); if (has('spall')) powers.shred(e.pos, T.spallR + e.r, T.spallMax); if (!dead) H.say(relay ? relay.alive ? `Braced. ${relay.name} took half of it` : `Braced. It cost them ${relay.name.toLowerCase()}` : linked(e) ? 'A relay is feeding it. Cut the relay, or keep hitting.' : weakHit(e, hitP) ? 'Weak point hit' : e.det === 3 ? 'Through. Aim for the marked weak point.' : 'Through. It is still standing: scan it for weak points.', 2.2); }
    else if (!dead) { bounce(hitP, 4); if (g.time - g.msgSpeed > 2) { g.msgSpeed = g.time; H.say('Too slow to go through. Strike it.', 2, 'danger'); } }
  }

  // ---------- Sensors ----------
  const formT = new Map(); let scanAsk = null;
  const mat = { anchor: 'hollow column, exposed conduit', relay: 'thin lattice', citadel: 'layered composite, open reactor throat', warden: 'tether coils under light armour', carrier: 'full hangars', destroyer: 'gun hull, reactor amidships', corvette: 'light hull, all engine', tap: 'open shaft to the mantle' };
  function targets() { // entities worth pointing at, in one shape for selection, scanning and the HUD
    if (axiom.on) return axiom.targets(); const out = []; for (const e of strategic) if (e.alive) out.push(e); for (const e of S.wardens) if (e.alive) out.push(e); for (const e of S.carriers) if (e.alive && !e.doomed) out.push(e); for (const e of S.ships) if (e.alive && !e.doomed && e.pos.distanceTo(g.pos) < T.strikeReach) out.push(e); if (tapsOpen()) for (const e of S.taps) if (e.alive) out.push(e); return out;
  }
  const planetAng = () => { a1.copy(g.pos).negate(); const d = a1.length(); return Math.max(0, a1.angleTo(g.fwd) - Math.asin(Math.min(1, WORLD.planetR / d))); };
  function sense(dt) {
    for (const e of targets()) { const d = e.pos.distanceTo(g.pos); if (!e.det) e.det = 1; if (e.det === 1) { a1.copy(e.pos).sub(g.pos); e.id = (e.id || 0) + dt * ((a1.angleTo(g.fwd) < .12 ? 1 : 0) + (d < 60000 ? .5 : 0)); if (e.id > 1 || g.decoded) e.det = 2; } if (has('insight') && e.det === 2 && d < 45000) { e.det = 3; e.setAnalyzed(true); } }
    const e = g.scanE; if (!e) return; const gone = e.center ? !e.alive : e !== 'planet' && !e.alive && e.type !== 'tap'; if (gone) { g.scanE = null; return; }
    const an = e === 'planet' ? planetAng() : a1.copy(e.center || e.pos).sub(g.pos).angleTo(g.fwd); if (an > .6) { g.scanE = null; H.say('Scan lost', 1.4); A.play('no'); return; }
    if ((g.scanP += dt / 1.1) < 1) return; g.scanE = null; A.play('scanDone');
    if (e === 'planet') { g.decoded = true; S.taps.forEach(t => { t.det = 2; }); H.say('Traffic decoded. Four anchors hold the shield. Three core taps reach the mantle.', 4.5, 'good'); radT = 0; return; }
    if (e.center) { e.analyzed = true; if (has('orders') && !(e.subverted > 0)) { powers.turn(e, T.turnTime * T.orders); g.radio('turned', 20, true); H.say('They listen to you now', 2.4, 'good'); return; } H.say('Formation analyzed. Its shots are easier to read.', 2.4); return; }
    e.det = 3; e.setAnalyzed(true); if (has('shared')) for (const o of [...S.all, ...S.ships]) if (o.type === e.type && o.alive && o.det < 3) { o.det = 3; o.setAnalyzed(true); } H.say(e.type === 'tap' ? ig.describe(e) : `${e.name}: ${mat[e.type]}. Weak points marked.`, e.type === 'tap' ? 4.5 : 3, 'good');
  }
  function scan() {
    if (ig.inside) return;
    if (g.end || g.scanE) return; let b = g.sel && g.sel.det < 3 ? g.sel : null; if (!b && g.selForm && !g.selForm.analyzed) b = g.selForm;
    if (g.stage > 2 && ig.phase === 'ready' && !g.aegis() && !S.taps.some(e => e.alive && e.det === 3)) { let mn = .2; for (const e of S.taps) { if (!e.alive || hiddenByPlanet(e.pos, e.pos.distanceTo(g.pos))) continue; const an = a1.copy(e.pos).sub(g.pos).angleTo(g.fwd); if (an < mn) { mn = an; b = e; } } } // a shaft is what has to be read now, whatever flies in front of it
    if (!b) { let mn = .3; for (const e of targets()) { if (e.det > 2 || !e.det) continue; const an = a1.copy(e.pos).sub(g.pos).angleTo(g.fwd); if (an < mn) { mn = an; b = e; } } }
    if (!g.decoded && planetAng() < .1 && (g.stage === 0 || !b)) b = 'planet'; if (!b) { H.say('Nothing new to scan ahead', 1.4); A.play('no'); return; } if (g.energy < T.scanCost) { A.play('no'); return; }
    drain(T.scanCost); g.scanE = b; g.scanP = 0; A.play('scan');
  }
  function select() {
    g.sel = null; g.selForm = null; g.selAng = 9; let best = 9; const cone = I.touch ? .15 : .1;
    for (const e of targets()) { a1.copy(e.pos).sub(g.pos); const d = a1.length(), raw = a1.angleTo(g.fwd), ang = Math.max(0, raw - Math.atan(e.r / d) * .6); if (hiddenByPlanet(e.pos, d)) continue; const w = ang + d * 4e-7; if (ang < cone && w < best) { best = w; g.sel = e; g.selAng = ang; g.selDist = d; } }
    const s = g.sel; if (s) { aim.copy(s.pos); if (s.det === 3 && s.weak && s.weak.length) { let mn = 1e12; for (const w of s.weak) { const d = w.distanceTo(g.pos); if (d < mn) { mn = d; aim.copy(w); } } } }
    let bf = .09; for (const f of F.formations) { if (f.alive < 3) continue; a1.copy(f.center).sub(g.pos); const d = a1.length(); if (d > 40000) continue; const an = Math.max(0, a1.angleTo(g.fwd) - Math.atan(f.radius / d) * .5); if (an < bf) { bf = an; g.selForm = f; } }
  }
  function hiddenByPlanet(p, d) { a2.copy(p).sub(g.pos).divideScalar(d || 1); const b = -g.pos.dot(a2); if (b < 0 || b > d) return false; return g.pos.lengthSq() - b * b < (WORLD.planetR * .985) ** 2; }

  // ---------- What the probe does ----------
  g.ripe = () => g.energy >= T.finishCost ? navy.ripe(T.pulseR) : null; // the ship a pulse would break now. That has its price even where the pulse itself is free
  function pulse() {
    if (g.end || ig.inside || g.pulseT > 0) return; if (g.energy < T.pulseCost) { H.say('Not enough energy for a pulse', 1.4); A.play('no'); return; } const ship = g.ripe(); drain(ship ? T.finishCost : T.pulseCost); g.pulseT = T.pulseGap; wave(T.pulseR); if (ship) navy.finish(T.pulseR); // only the real one: what Shock front gives away is too weak for that
    if (has('echo') && g.echoCd <= 0) { g.echoT = g.hidden = T.echoTime; g.echoCd = T.echoGap; g.echo.copy(g.pos); echoView.vel.copy(g.vel).multiplyScalar(.5); echoView.fwd.copy(g.fwd); g.radio('echo', 20, true); }
  }
  g.wave = wave;
  function wave(R) { // the pulse itself, wherever it comes from
    X.pulse(g.pos, R); A.play('pulse'); m.probe.pulse(); F.within(g.pos, R, (i, p, v, f) => { if (f?.kind === 'sapper') blasts.push({ i, t: .05 + Math.random() * .5, q: 5 }); }); g.shake = Math.max(g.shake, .35);
    if (has('crush')) F.within(g.pos, R * .75, i => { F.get(i, a2, a3); a2.sub(g.pos).multiplyScalar(-.8); F.kill(i, a2, 'wave'); }); F.push(g.pos, R, 1000, 2.5);
    for (const b of X.foe.live) if (b.p.distanceTo(g.pos) < R) { b.v.copy(b.p).sub(g.pos).setLength(T.slug); b.mine = true; } for (const c of g.clouds) if (c.life > .5 && c.p.distanceTo(g.pos) < R + c.r) c.life = .5;
    for (const w of S.wardens) if (w.tether) { w.tether = false; w.stun = 5; A.play('tetherBreak'); } g.contain = Math.max(0, g.contain - 12);
  }
  // The Citadel aims at where you are going. A strike or a dash is somewhere else before it can fire
  g.unlock = () => { if (g.lance <= 0) return; g.lance = 0; S.citadel.charge = 0; g.lanceT = T.lanceGap * .6; g.stats.missed++; H.say('Lance lock broken', 1.8, 'good'); };
  g.act = a => { if (ig.inside) return; if (a === 'hold') strike.hold(); else if (a === 'go') strike.go(); else if (a === 'cancel') strike.cancel(); else if (a.startsWith('p:')) strike.power(a.slice(2)); else if (a === 'scan') scan(); else if (a === 'pulse') pulse(); };

  // ---------- What the Compact does ----------
  const canTrack = (from, lim) => { a1.copy(g.pos).sub(from); return a2.crossVectors(g.vel, a1).length() / a1.lengthSq() < lim; };
  function shot(from, dmgK, spread, lim, by) { // guns lead you; a gun that cannot turn fast enough lags behind you
    const tgt = g.hidden > 0 ? g.echo : g.pos, vel = g.hidden > 0 ? echoView.vel : g.vel; const ok = g.hidden <= 0 && canTrack(from, lim); if (!ok && g.hidden <= 0) { g.stats.missed++; g.radio('miss', 50); }
    let t = from.distanceTo(tgt) / T.slug; for (let i = 0; i < 2; i++) { a3.copy(tgt).addScaledVector(vel, t * (ok ? 1 : .55)); if (ok && net.knows('strafe', by)) a3.addScaledVector(g.acc, .4 * t * t); t = Math.min(3.2, from.distanceTo(a3) / T.slug); }
    a3.sub(from).normalize(); a2.randomDirection().multiplyScalar(spread * (ok ? 1 : 3)); a3.add(a2).normalize(); X.foe.add(from, a3.clone().multiplyScalar(T.slug), 3.4, dmgK);
  }
  F.onFire = (from, f) => { if (g.end || g.stage === 0 || ig.inside) return; if (f.subverted) return; g.tracked++; shot(from, f.analyzed ? .8 : 1, T.spread, T.track.ship, f); if (Math.random() < .2) A.play('foe', { dist: from.distanceTo(g.pos) }); };
  F.onKill = (p, v, f, kind) => { g.stats.ships++; nerve.loss(p, f, kind); if (kind === 'ram' && strike.later(p, v)) return; X.explosion(p, 1, { ring: kind === 'bolt', debris: true }); if (Math.random() < .5) A.play('explode', { k: .3, dist: p.distanceTo(g.pos) }); };
  F.onSubFire = (from, to) => { a3.copy(to).sub(from).normalize().multiplyScalar(T.slug); X.foe.add(from, a3.clone(), 1.6, 0); const b = X.foe.live[X.foe.live.length - 1]; if (b) b.mine = true; };
  F.onLeaderLost = f => { if (f.engaged) H.say('Formation leader down. They are scattering.', 2, 'good'); };
  function guns(dt) {
    const slowGun = net.knows('strafe') ? 1.45 : 1; F.fireRate = (.75 + .1 * Math.min(4, g.save.level) + (g.stage === 3 ? .15 : 0));
    for (const e of [...strategic, ...S.carriers]) { if (!e.alive) continue; e.imp -= dt; if (e.lame || e.doomed) { e.charge = e.burst = e.chg = 0; continue; } if (e.sub > 0) { if ((e.sub -= dt) <= 0) link(); continue; } if (g.stage === 0 || g.end) continue; const d = e.pos.distanceTo(g.pos); e.cd -= dt; if (e.burst > 0 && (e.bt -= dt) <= 0) { e.burst--; e.bt = .1; a4.copy(g.pos).sub(e.pos).normalize().multiplyScalar(e.r * .5).add(e.pos); shot(a4.clone(), 1.2, T.spread * .8, T.track.gun); A.play('foe', { dist: d }); }
      if (e.chg > 0) { e.chg -= dt; g.tracked++; if (e !== S.citadel || g.lance <= 0) e.charge = 1 - e.chg; if (e.chg <= 0) { e.burst = 6; e.bt = 0; e.charge = 0; } } if (e.cd <= 0) { e.cd = T.gunGap * slowGun; if (d < T.gunReach + e.r) e.chg = .9; } }
    // Wardens: slow, but whoever comes near is held
    g.tethers = 0; S.wardens.forEach((w, i) => {
      if (!w.alive) { if (w.tether) w.tether = false; X.beam('t' + i, null); return; } w.imp -= dt; if (w.stun > 0) w.stun -= dt; if (w.sub > 0) w.sub -= dt; const d = w.pos.distanceTo(g.pos);
      const post_ = g.stage === 3 || !w.post?.alive ? net.target() : w.post; a1.copy(d < 16000 && !g.hidden ? g.pos : post_.pos); if (g.stage === 3 && d >= 16000) a1.setLength(WORLD.shieldR + 5000 + i * 700); a1.sub(w.pos); const l = a1.length(), keep = d < 16000 ? 3000 : g.stage === 3 ? 1500 : 4500; a1.multiplyScalar(l > keep ? T.wardenSpeed * (g.stage === 3 && d > 16000 ? 4 : 1) / l : 0).sub(w.vel); if (a1.length() > 90 * dt) a1.setLength(90 * dt); w.vel.add(a1); w.pos.addScaledVector(w.vel, dt); const alt = w.pos.length(); if (alt < WORLD.shieldR + 2500) w.pos.setLength(WORLD.shieldR + 2500);
      if (d < 40000) { a2.copy(g.pos).sub(w.pos).normalize(); dq.setFromUnitVectors(a3.set(0, 0, 1), a2); w.obj.quaternion.slerp(dq, Math.min(1, dt * .35)); }
      const on = d < (w.tether ? T.tetherBreak : T.tetherReach) && !g.end && g.stage > 0 && !(w.stun > 0 || w.sub > 0) && !g.hidden; if (on && !w.tether) { w.wind = (w.wind || 0) + dt; w.charge = Math.min(1, w.wind); if (w.wind > 1) { w.tether = true; A.play('tether'); H.say('Tethered. Kill the warden, pulse, or outrun it.', 2.6, 'danger'); g.radio('warden', 40); } } else if (!on) { if (w.tether) A.play('tetherBreak'); w.tether = false; w.wind = 0; w.charge = 0; }
      if (w.tether) { g.tethers++; hold(T.tetherHold * dt, true); X.beam('t' + i, { from: w.muzzle || w.pos, to: a4.copy(g.pos).addScaledVector(g.up, -8).clone(), width: 12, color: COL.amber, alpha: .75 }); } else if (w.wind > 0) X.beam('t' + i, { from: w.muzzle || w.pos, to: a4.copy(g.pos).addScaledVector(g.up, -8).clone(), width: 3, color: COL.danger, alpha: .3 * w.wind }); else X.beam('t' + i, null);
    });
    for (const c of S.carriers) if (c.alive && !c.lame && !c.doomed) { const v = navy.standoff(c, a1) ? T.navy.flight * (c.wounds.length ? .4 : 1) : survival.course(c, a1); if (a1.length() > 6000) c.pos.addScaledVector(a1.normalize(), v * dt); }
    // A closed shell holds the probe too
    let shell = false; for (const f of F.formations) if (f.shell && f.alive > g.unit * .4 && f.state === 'closed' && f.center.distanceTo(g.pos) < f.radius) shell = true; g.shellOn = shell; if (shell) hold(T.shellHold * dt, true);
    lanceStep(dt, slowGun);
  }
  const top = V(); function lanceStep(dt, slowGun) {
    const C = S.citadel; if (!C.alive || C.sub > 0 || g.end || g.stage < 2) { X.beam('lance', null); g.lance = 0; return; } top.copy(C.muzzle || C.pos); g.lanceT -= dt; const d = top.distanceTo(g.pos), blind = hiddenFrom(top) || g.hidden > 0;
    if (g.lance <= 0 && g.lanceT <= 0) { if (d < T.lanceReach && d > 5000 && !blind) { g.lance = T.lanceCharge; g.radio('lance', 70); H.say('Lance charging. Strike or dash to break its lock.', 3, 'danger'); A.play('lanceCharge'); } g.lanceT = T.lanceGap * slowGun * (g.stage === 3 ? .75 : 1); }
    if (g.lance > 0) { g.lance -= dt; g.tracked++; C.charge = 1 - g.lance / T.lanceCharge; X.beam('lance', { from: top, to: a4.copy(g.pos).addScaledVector(g.up, -14).clone(), width: 6 + 18 * C.charge, color: COL.danger, alpha: .15 + .35 * C.charge });
      if (g.lance <= 0) { C.charge = 0; g.lanceF = .5; const miss = !canTrack(top, T.track.lance) || g.vel.length() > 6000 && d < 60000 && a2.crossVectors(g.vel, a1).length() / (g.vel.length() * a1.length()) > .5; g.lanceAt.copy(g.pos); if (miss || blind) { g.lanceAt.addScaledVector(g.vel, -.3); g.stats.missed++; H.say('Lance missed', 1.8, 'good'); } else { hold(T.lanceHold); drain(T.lanceDrain); post.flash(.8); H.say('Lance hit', 1.6, 'danger'); } A.play('lance', { k: miss ? .6 : 1 }); } return; }
    if (g.lanceF > 0) { g.lanceF -= dt; a4.copy(g.lanceAt).sub(top).multiplyScalar(1.4).add(top); X.beam('lance', { from: top, to: a4.clone(), width: 260 * Math.max(0, g.lanceF) / .5, color: 0xffc9a8, alpha: 1 }); } else X.beam('lance', null);
  }
  function hiddenFrom(p) { a3.copy(g.pos).sub(p); const d = a3.length(); a3.divideScalar(d); const b = -p.dot(a3); return b > 0 && b < d && p.lengthSq() - b * b < WORLD.planetR ** 2; }

  // ---------- Rounds in flight ----------
  function rounds(dt) { // a pulse sends rounds back: those are 'mine'
    const M = X.foe.live, v = g.vel; for (let i = M.length - 1; i >= 0; i--) { const b = M[i]; b.o.copy(b.p); b.p.addScaledVector(b.v, dt); b.life -= dt; let gone = b.life <= 0;
      if (!gone && b.mine) { let h = false; F.sweep(b.o, b.p, 80, j => { if (!h) { h = true; F.kill(j, a2.copy(b.v).multiplyScalar(.1), 'bolt'); } }); gone = h || navy.returned(b); }
      else if (!gone && !g.end) { // in the probe's own frame, so fast passes count
        a1.copy(b.o).addScaledVector(v, dt); a2.copy(b.p).sub(a1); a3.copy(g.pos).sub(a1); const l = a2.lengthSq(), k = l ? clamp(a3.dot(a2) / l, 0, 1) : 0; a2.multiplyScalar(k).add(a1); if (a2.distanceToSquared(g.pos) < 26 * 26) { gone = true; X.burst(g.pos, { n: 4, speed: 500, size: 6, life: .25, color: COL.gold }); A.play('slugHit'); hold((g.starved ? T.starvedHold : T.slugHold) * b.dmg * (1 + (g.save.level - 1) * .08)); if (!has('skin')) drain(T.slugDrain * b.dmg); } }
      if (gone) X.foe.remove(i); }
  }

  // ---------- One frame ----------
  const tv = { pos: V(), vel: V(), acc: V(), fwd: V(0, 0, 1), boosting: false }, tapView = () => { tv.pos.copy(ig.tap.pos).multiplyScalar(1.05); return tv; };
  g.ringT = 0;
  g.step = dt => {
    if (ig.inside) { g.time += dt; radT -= dt; g.tracked = g.trackedNow = g.smooth = 0; g.holdRoom = Math.min(T.holdBurst, g.holdRoom + T.holdRate * dt); g.contain = Math.max(0, g.contain - T.release * .5 * dt); g.stats.pass = 0; ig.step(dt); F.update(dt, tapView()); return; }
    g.time += dt; g.pulseT -= dt; g.echoCd -= dt; g.ringT -= dt; g.holdRoom = Math.min(T.holdBurst, g.holdRoom + T.holdRate * dt); g.sapT -= dt; if (g.chainT > 0 && (g.chainT -= dt) <= 0) g.chain = 0; chainReact(dt); radT -= dt; if (g.stats.passT > 0 && (g.stats.passT -= dt) <= 0) { g.stats.bestPass = Math.max(g.stats.bestPass, g.stats.pass); if (g.stats.pass >= 12) H.say(`${g.stats.pass} ships in one pass`, 2, 'good'); g.stats.pass = 0; }
    const n = Math.max(1, Math.ceil(dt * 65)), h = dt / n; g.trackedNow = g.tracked; g.tracked = 0; select();
    for (let i = 0; i < n && !g.end && !ig.inside; i++) { strike.coast(h); if (strike.run) strike.step(h); else if (strike.focus || strike.wake) { g.old.copy(g.pos); g.pos.addScaledVector(g.vel, h); collide(h, g.vel.length()); } else fly(h); if (g.end || ig.inside) break; rounds(h); }
    strike.after(dt); powers.update(dt);
    if (axiom.on) { axiom.update(dt); F.update(dt, probeView); g.freeT += dt; if (axiom.held) g.freeT = 0; if (g.freeT > T.releaseAfter) g.contain = Math.max(0, g.contain - T.release * dt); g.smooth = 0; return; }
    if (g.echoT > 0) { g.echoT -= dt; g.echo.addScaledVector(echoView.vel, dt); if (Math.random() < dt * 20) X.burst(g.echo, { n: 2, speed: 120, size: 20, life: .8, color: COL.probe }); } g.hidden = Math.max(0, g.echoT);
    probeView.boosting = g.boosting; F.update(dt, g.hidden > 0 ? echoView : probeView); if (ig.inside) return; guns(dt); navy.update(dt); if (!g.end) { ig.tick(dt); sense(dt); net.sync(dt); net.learn(dt); net.curtains(dt); net.command(dt); nerve.update(dt); flow(); }
    { const k = g.aegis() ? g.wardensUp() / S.wardens.length : 0; for (const t of S.taps) t.aegis += (k - t.aegis) * Math.min(1, dt * 1.5); }
    X.chain?.(bonus() / T.chainMax); X.entry?.(clamp((46500 - g.pos.length()) / 4500, 0, 1) * clamp((g.vel.length() - 2500) / 5000, 0, 1));
    g.freeT += dt; if (g.tethers || g.shellOn) g.freeT = 0; if (g.freeT > T.releaseAfter) g.contain = Math.max(0, g.contain - T.release * dt);
    if (g.stage > 1 && g.vel.length() > 6000) g.radio('fast'); g.aliveFrac = F.aliveCount / ctx.q.ships;
    g.smooth = (g.smooth || 0) + ((g.trackedNow ? Math.min(6, g.trackedNow) : 0) - (g.smooth || 0)) * Math.min(1, dt * 4);
  };
  const axiom = g.axiom = createAxiom(g, ctx, { hold: (n, q) => hold(n, q), drain: n => drain(n) }); g.has = has; const powers = createPowers(g, ctx.scene), strike = createStrike(g, { collide, spin, axes, drain, targets, speed: topOver }), nerve = g.nerve = createNerve(g, { hold }), survival = g.survival = createSurvival(g), navy = g.navy = createNavy(g, { shot, feed, fallen }), way = g.way = createWay(g);
  g.targets = targets; g.sealed = sealed; g.has = has; g.hiddenByPlanet = hiddenByPlanet; g.planetAng = planetAng;
  g.threat = () => net.alert;

  // ---------- Evolution ----------
  // What the tree holds, for the screens and the pilots. cost: points to get there, the way included
  g.evolution = () => { const way = ways(g.save.evo); return NODES.map(n => ({ id: n.id, domain: n.domain, name: n.name, kind: n.kind, foe: n.foe, mod: n.mod, state: g.save.evo[n.id] ? 'owned' : closed(g.save.evo, n.id) ? 'closed' : 'open', cost: way(n.id).length })); };
  const grown = () => { apply(g.save.evo); g.energy = Math.min(g.energy, T.energy); store(g.save); };
  g.evolve = id => { const way = node(id) ? path(g.save.evo, id) : []; if (!way.length || way.length > g.save.points) { A.play('no'); return false; } g.save.points -= way.length; for (const k of way) g.save.evo[k] = 1; grown(); A.play('evolve'); return true; };
  g.devolve = () => { g.save.points += Object.keys(g.save.evo).length; g.save.evo = {}; grown(); A.play('gate'); };
  g.finish = won => { const s = g.save; for (const k in net.mem) s.mem[k] = net.mem[k]; if (won) { s.worlds++; s.level++; if (!s.best || g.time < s.best) s.best = g.time; } store(s); };
  g.wipe = () => { g.save = fresh(); store(g.save); };
  return g;
}
