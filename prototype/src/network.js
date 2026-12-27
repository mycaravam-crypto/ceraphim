// The Compact's mind: what it has seen, what it believes, what it deploys, and where it sends its formations.
// It only ever knows what somebody could observe and pass on: what ships see travels through the relay of their region. Without that relay
// they are cut off. They report nothing, get no orders, know no countermeasures, and look after themselves.
import * as THREE from 'three';
import { WORLD, LAYOUT } from './config.js';
import { T, COUNTERS, OBS } from './rules.js';
const a = new THREE.Vector3(), b = new THREE.Vector3(), ZERO = new THREE.Vector3();

export function createNetwork(g) { // g: the game object, see game.js
  const N = {
    mem: {}, raw: {}, act: {}, used: [], budget: 100, plan: null, planT: 0, evalT: 0, curtT: 0, thinkT: 0, launchT: 0, watched: false, last: null,
    approach: new THREE.Vector3(),
    see(k, n) { if (!N.watched) return; N.mem[k] = Math.min(1, N.mem[k] + n); N.raw[k] = (N.raw[k] || 0) + n; },
    linked: f => !!g.S.relays[f.region]?.alive,                 // can this formation still talk to the others?
    knows: (k, f) => !!N.act[k] && (f ? N.linked(f) : true),   // is this countermeasure in use there? Structures have their own lines
    reach: 1,                                                  // share of the ships that still hear orders
    mult: () => N.act.impact ? .6 : 1,
    lift(k) { if (N.act[k]) { drop(k); g.H.say(`${COUNTERS[k].name} is gone`, 2, 'good'); } },
    rows: () => Object.keys(OBS).map(k => ({ name: OBS[k], v: N.mem[k], counter: N.act[k] ? COUNTERS[k].name : '' }))
  };
  const dress = () => g.F.setLook({ plated: !!N.act.impact });
  const drop = k => { delete N.act[k]; dress(); };

  N.reset = save => {
    N.mem = {}; N.raw = {}; for (const k in OBS) N.mem[k] = (save.mem[k] || 0) * .5;
    N.act = {}; N.used = []; N.plan = N.last = null; N.evalT = 6; N.thinkT = 0; N.launchT = 16; N.wave = 0; N.budget = 85 + save.level * 15; N.approach.set(0, 0, 0); N.watched = N.lane = false; N.reach = 1; N.standT = 0; dress();
  };

  // ---------- Learning ----------
  N.learn = dt => {
    // Somebody has to see it, and has to be able to tell the others
    const sees = p => p.distanceTo(g.pos) < T.sight, voice = g.S.relays.some(r => r.alive); let all = 0, on = 0; for (const f of g.F.formations) { all += f.alive; if (N.linked(f)) on += f.alive; } N.reach = all ? on / all : 1;
    N.watched = g.stage > 0 && voice && (g.F.formations.some(f => f.alive && !(f.subverted > 0) && N.linked(f) && sees(f.center)) || g.S.all.some(e => e.alive && e.type !== 'tap' && (e.type !== 'anchor' || e.linkFrom?.alive) && sees(e.pos)));
    if (!voice) { if (N.plan || Object.keys(N.act).length) { N.act = {}; N.plan = null; dress(); g.H.say('No relay left. Nobody can pass on what works against you.', 3.4, 'good'); } return; }
    const f = Math.exp(-dt / 95); for (const k in N.mem) N.mem[k] *= f;
    for (const k in N.act) {
      const c = N.act[k]; c.t += dt;
      if (N.mem[k] < .12) { drop(k); g.H.say(`${COUNTERS[k].name} withdrawn`, 2); }
      else if (c.t > 55) {
        if (g.pain - c.pain < 14 && N.raw[k] - c.raw > .5) { N.budget += COUNTERS[k].cost * .4; N.mem[k] *= .4; drop(k); g.radio('fail', 40); g.H.say(`${COUNTERS[k].name} failed. They pulled it back.`, 3); }
        else Object.assign(c, { t: 0, pain: g.pain, raw: N.raw[k] });
      }
    }
    if (g.stage < 2) return;
    if (N.plan) {
      if ((N.planT -= dt) > 0) return;
      const ks = Object.keys(N.act); if (ks.length > 1) delete N.act[ks.sort((x, y) => N.mem[x] - N.mem[y])[0]];
      N.act[N.plan] = { t: 0, pain: g.pain, raw: N.raw[N.plan] || 0 }; N.used.push(COUNTERS[N.plan].name);
      g.H.adapt(COUNTERS[N.plan].name, COUNTERS[N.plan].tell); g.A.play('adapt'); N.curtT = 0; N.plan = null; dress(); return;
    }
    if ((N.evalT -= dt) > 0) return; N.evalT = g.S.citadel.alive ? 3 : 9;       // the Citadel runs the adaptation programme
    let top = 0; for (const k in COUNTERS) { const c = COUNTERS[k], u = N.mem[k] * c.value - c.cost / 250; if (N.mem[k] > .5 && !N.act[k] && N.budget >= c.cost && u > top) { top = u; N.plan = k; } }
    if (N.plan) { N.budget -= COUNTERS[N.plan].cost; N.planT = 7; g.radio(N.plan, 1); } else N.budget = Math.min(140, N.budget + 1.2);
  };

  // ---------- Debris curtains, in the straight lane to whatever the probe is heading for ----------
  N.curtains = dt => {
    for (const c of g.clouds) { if (c.life <= 0) { if (c.on) { g.X.cloud(c.id, null); c.on = false; } continue; } c.life -= dt; c.age += dt; c.on = true; g.X.cloud(c.id, { p: c.p, r: c.r * Math.min(1, .2 + c.age / 1.5), alpha: Math.min(1, c.life / 2) }); }
    if (!N.act.over || g.stage > 3 || (N.curtT -= dt) > 0) return; N.curtT = 6;
    const t = g.goal(); if (!t) return; const d = a.copy(g.pos).sub(t.pos).length(); if (d < 9000) return;
    const c = g.clouds.reduce((x, y) => x.life < y.life ? x : y);
    c.p.copy(t.pos).addScaledVector(a.normalize(), Math.min(d * .5, 12000)).add(b.randomDirection().multiplyScalar(500)); c.r = 1700; c.life = 26; c.age = 0;
  };

  // ---------- Deployment ----------
  const nearRelay = p => { let i = 0, m = 1e12; g.S.relays.forEach((r, k) => { const d = r.pos.distanceTo(p); if (d < m) { m = d; i = k; } }); return i; };
  const add = (n, at, shape, tag, order, guard, r, home, kind = 'dart') => { const f = g.F.spawn({ n, at, kind, shape, tag, order, guard, r, region: nearRelay(at) }); if (f) { f.home = home || guard; f.base = order; f.busy = 0; } return f; };
  N.deploy = level => {
    const n = g.unit, S = g.S, dir = WORLD.start.clone().normalize(), side = new THREE.Vector3().crossVectors(dir, new THREE.Vector3(0, 1, 0)).normalize(), up = new THREE.Vector3().crossVectors(side, dir);
    // Vanguard: five formations across the arrival lane
    [[-250, 100, 121000, 'wall'], [300, -150, 117500, 'disc'], [0, 250, 114000, 'ring'], [-200, -200, 110000, 'wall', 'bulwark'], [150, 100, 106000, 'sphere']].forEach(([x, y, d, s, k]) => {
      const f = add(Math.floor(n * 1.5), dir.clone().multiplyScalar(d).addScaledVector(side, x).addScaledVector(up, y), s, 'vanguard', 'hold', null, 860, null, k); if (f) { f.home = f.center.clone(); g.F.order(f, 'hold', { at: f.center.clone(), face: dir }); f.lane = d; } });
    const around = (e, k, shapes, dist, kinds) => { for (let i = 0; i < k; i++) { const ang = i / k * 6.283 + .6; const out = e.pos.clone().normalize(), u = new THREE.Vector3(0, 1, 0).cross(out).lengthSq() > .01 ? new THREE.Vector3(0, 1, 0).cross(out).normalize() : new THREE.Vector3(1, 0, 0), v = out.clone().cross(u); add(n, e.pos.clone().addScaledVector(u, Math.cos(ang) * dist).addScaledVector(v, Math.sin(ang) * dist).addScaledVector(out, dist * .5), shapes[i % shapes.length], e.type, 'screen', e.pos, 760, e.pos, kinds[i % kinds.length]); } };
    S.anchors.forEach(e => around(e, 3, ['wall', 'ring', 'sphere'], 5200, ['bulwark', 'dart', 'sapper'])); S.relays.forEach(e => around(e, 2, ['disc', 'swarm'], 4600, ['dart', 'sapper'])); around(S.citadel, 4, ['ring', 'wall', 'sphere', 'cone'], 10500, ['dart', 'bulwark', 'sapper', 'dart']);
    for (let i = 0; i < 4; i++) { const an = (i / 4 * 360 + 12) * Math.PI / 180, r = WORLD.ringR + 2600; const f = add(n, new THREE.Vector3(Math.sin(an) * r, 1600, Math.cos(an) * r), i % 2 ? 'helix' : 'disc', 'patrol', 'patrol', null, 900); if (f) { g.F.order(f, 'patrol', { radius: r, height: i % 2 ? -1800 : 1800, speed: 700 * (i % 2 ? 1 : -1) }); f.patrol = { radius: r, height: i % 2 ? -1800 : 1800, speed: 700 * (i % 2 ? 1 : -1) }; } }
    // Two wardens watch the outer relays at first; the rest arrive with the alarm
    S.wardens.forEach((w, i) => { w.alive = w.obj.visible = i < 2 + Math.min(2, level - 1); const e = [S.relays[0], S.relays[2], S.anchors[1], S.anchors[2], S.citadel, S.citadel][i]; w.post = e; w.pos.copy(e.pos).addScaledVector(a.copy(e.pos).normalize(), 3600).add(b.set(0, i % 2 ? 900 : -900, 0)); w.vel.set(0, 0, 0); w.obj.lookAt(WORLD.start); });
    S.carriers.forEach((c, i) => { c.alive = c.obj.visible = false; c.pos.set(i ? 26000 : -26000, 9000, 66000); c.vel.set(0, 0, 0); c.obj.lookAt(WORLD.start); });
  };
  N.alarm = () => { g.S.wardens.forEach((w, i) => { if (!w.alive && !w.dead && i < 4) w.alive = w.obj.visible = true; }); g.S.carriers.forEach(c => { if (!c.dead) c.alive = c.obj.visible = true; }); g.radio('carrier'); };

  // ---------- Orders: a few formations fight you at once, the rest hold ground. Nobody chases. ----------
  N.command = dt => {
    const F = g.F, S = g.S; for (const f of F.formations) if (f.busy > 0) f.busy -= dt;
    if (g.stage === 2 || g.stage === 3) {                               // carriers refill the lattice while they live
      if ((N.launchT -= dt) <= 0) { N.launchT = T.launchGap / (1 + .15 * (g.save.level - 1)); for (const c of S.carriers) if (c.alive && F.aliveCount < g.q.ships - g.unit * 2) { const e = g.goal() || S.taps[0]; add(g.unit, c.pos, 'swarm', 'reserve', 'screen', e.pos, 1100, e.pos, ['dart', 'bulwark', 'dart', 'sapper'][N.wave++ % 4]); } }
    }
    if ((N.thinkT -= dt) > 0) return; N.thinkT = .7;
    if (g.stage === 0 || g.ig.phase === 'escape') return;
    if (g.stage === 1 && !N.lane) { N.lane = true; for (const f of F.formations) if (f.lane) F.order(f, 'screen', { guard: ZERO, dist: f.lane }); }
    const near = F.formations.filter(f => f.alive > 3 && !f.subverted && !f.cut && !g.nerve.away(f)).map(f => [f.center.distanceTo(g.pos), f]).sort((x, y) => x[0] - y[0]);
    if (g.stage === 3) {
      N.standT = N.standT || g.time; const seen = g.time - N.standT > T.standDelay; // whoever is cut off hears no call. They see the shield fall and come later
      const tap = g.nearTap(), out = a.copy(tap.pos).normalize(); let i = 0;
      for (const [, f] of near) { if (f.last || !seen && !N.linked(f)) continue; f.last = true; const d = WORLD.shieldR + 1500 + (i % 5) * 1500; F.order(f, 'wall', { at: out.clone().multiplyScalar(d).add(b.randomDirection().multiplyScalar(350 + i * 55)), normal: out.clone(), r: 900 }); i++; }
      if (tap !== N.last) { N.last = tap; for (const [, f] of near) f.last = false; }
    }
    const max = g.stage === 1 ? 2 : g.stage === 3 ? 4 : 2 + Math.min(2, Math.floor((g.lost() + g.save.level) / 2));
    let fighting = near.filter(([, f]) => f.busy > 0 && N.linked(f)).length;
    let alone = near.filter(([, f]) => f.busy > 0 && !N.linked(f)).length;
    for (const [d, f] of near) {
      const cut = !N.linked(f);
      if (f.busy > 0) { if (d > 15000 || f.coord < .35 && !cut) { f.busy = 0; } else continue; }
      if (f.engaged) { f.engaged = false; if (g.stage === 3) f.last = false; else back(f); }
      if (cut) { // nobody sends them. They fight what comes close, each formation for itself, and never close a shell
        if (d < T.selfDefense && alone < 2 && !g.hidden && g.stage > 1) { f.engaged = true; f.shell = false; f.busy = 7; alone++; F.order(f, 'strike', {}); } continue;
      }
      if (d > 13000 || fighting >= max || f.coord < .35 || g.hidden) continue;
      const shell = g.stage > 1 && f.alive > g.unit * .5 && Math.random() < .42 && !near.some(([, o]) => o.busy > 0 && o.shell);
      f.shell = shell; f.engaged = true; f.busy = shell ? 11 : 8; fighting++; F.order(f, shell ? 'envelop' : 'strike', {}); if (shell) g.radio('shell', 50);
    }
    // Massed flank: idle formations gather on the side you usually come from
    if (N.act.vector && N.approach.lengthSq() > .05 && g.stage === 2) { const t = g.goal(); if (t) { let k = 0; const n = b.copy(N.approach).normalize(); for (const [, f] of near) { if (f.busy > 0 || f.flank || !N.linked(f) || f.center.distanceTo(t.pos) > 30000 || k > 4) continue; f.flank = true; k++; F.order(f, 'wall', { at: t.pos.clone().addScaledVector(n, 6000 + k * 700), normal: n.clone(), r: 1500 }); } } }
  };
  function back(f) {
    f.shell = f.flank = false; if (f.patrol) return g.F.order(f, 'patrol', f.patrol);
    const e = f.guard && g.S.all.find(x => x.pos === f.home); if (!N.linked(f)) return e && e.alive ? g.F.order(f, 'screen', { guard: e.pos, dist: 4200 }) : g.F.order(f, 'hold', { at: f.center.clone() }); // no new post: guard what they can see, or stay together where they are
    if (f.tag === 'vanguard') return g.F.order(f, 'screen', { guard: (g.goal() || g.S.citadel).pos, dist: 7000 });
    const to = e && e.alive ? e : g.goal(); if (to) { f.home = to.pos; g.F.order(f, 'screen', { guard: to.pos, dist: to.type === 'citadel' ? 11000 : 5200 }); }
  }
  N.back = back;
  N.rally = () => { for (const f of g.F.formations) if (f.alive && !f.busy && !f.cut && !g.nerve.away(f)) { f.flank = false; const e = g.S.all.find(x => x.pos === f.home); if (e && !e.alive) back(f); } };
  return N;
}
