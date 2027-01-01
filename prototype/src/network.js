// The Compact's mind: what it has seen, what it believes, what it deploys, and where it sends its formations.
// It only ever knows what somebody could observe, and only what still reaches it. A formation is linked while the relay of its region lives,
// or while it is close to any living relay, carrier or the Citadel (N.nodes). Linked formations share one contact, one memory and the counters.
// A formation that is cut off sees with its own eyes, keeps only the last contact it was given, knows no countermeasures, and carries what it
// learns (f.notes) until it is linked again. What it does then is in survival.js. Learning and countermeasures need a living relay.
import * as THREE from 'three';
import { WORLD } from './config.js';
import { T, COUNTERS, ANSWER, OBS } from './rules.js';
const a = new THREE.Vector3(), b = new THREE.Vector3(), ZERO = new THREE.Vector3();

export function createNetwork(g) { // g: the game object, see game.js
  const N = {
    mem: {}, raw: {}, act: {}, used: [], budget: 100, plan: null, planT: 0, evalT: 0, curtT: 0, thinkT: 0, launchT: 0, last: null, informed: false, nodes: [], cut: 0, alert: 0,
    contact: { p: new THREE.Vector3(), v: new THREE.Vector3(), age: 0 }, approach: new THREE.Vector3(),
    see(k, n) {
      n *= T.learn;
      if (N.informed) { N.mem[k] = Math.min(1, N.mem[k] + n); N.raw[k] = (N.raw[k] || 0) + n; return; }
      for (const f of g.F.formations) if (witness(f) && !f.linked) { f.notes ||= {}; f.notes[k] = Math.min(1, (f.notes[k] || 0) + n); }
    },
    from(d) { if (N.informed) N.approach.lerp(d, .5); },
    // Can this formation still talk to the others? By its own relay, or by whoever commands close by
    linked: f => !!g.S.relays[f.region]?.alive || N.nodes.some(e => e.alive && e.pos.distanceTo(f.center) < T.net.local),
    knows: (k, f) => !!N.act[k] && (f ? N.linked(f) : true),   // is this countermeasure in use there? Structures have their own lines
    // Does the counter to this power work on this target? x: { f } or { e }, as on the strike's line. Bracing needs a relay that feeds the station
    answered(p, x) { const k = ANSWER[p]; return !!N.act[k] && (p === 'mass' ? !!x.e?.linked : !!x.f && N.linked(x.f)); },
    mult: () => N.act.impact ? .6 : 1,
    lift(k) { if (N.act[k]) { drop(k); g.H.say(`${COUNTERS[k].name} is gone`, 2, 'good'); } },
    rows: () => Object.keys(OBS).filter(k => !COUNTERS[k].power || N.mem[k] > .02).map(k => ({ name: OBS[k], v: N.mem[k], counter: N.act[k] ? COUNTERS[k].name : '' }))
  };
  const dress = () => g.F.setLook({ plated: !!N.act.impact });
  const witness = f => f.alive && f.sees && !(f.subverted > 0), sees = (p, r) => { const d = p.distanceTo(g.pos); return d < r && !g.hiddenByPlanet(p, d); };
  const closest = (list, p) => list.reduce((x, y) => x.pos.distanceTo(p) <= y.pos.distanceTo(p) ? x : y);
  // What needs guarding most, as far as they know: the anchor, later the core tap, nearest to where they believe the probe is
  N.target = (p = N.contact.p) => { const ig = g.ig, S = g.S; if (g.stage > 2 && (ig.phase === 'hold' || ig.phase === 'escape')) return ig.tap; const up = g.stage > 2 ? [] : S.anchors.filter(e => e.alive), taps = S.taps.filter(e => e.alive); return closest(up.length ? up : taps.length ? taps : S.taps, p); };
  const drop = k => { delete N.act[k]; dress(); };

  N.reset = save => {
    N.mem = {}; N.raw = {}; for (const k in OBS) N.mem[k] = (save.mem[k] || 0) * .5;
    N.act = {}; N.used = []; N.plan = N.last = null; N.evalT = 6; N.thinkT = 0; N.launchT = 16; N.wave = 0; N.budget = 85 + save.level * 15; N.approach.set(0, 0, 0); N.informed = N.lane = false; N.cut = N.alert = 0; N.contact.p.copy(WORLD.start); N.contact.v.set(0, 0, 0); N.contact.age = 0;
    count(); dress();
  };

  // ---------- Who hears whom ----------
  const count = () => { const S = g.S; N.nodes.length = 0; for (const e of [...S.relays, S.citadel, ...S.carriers]) if (e.alive) N.nodes.push(e); };
  function reach(f) { // linked or not. Close to a living relay it changes over to that relay's region
    f.local = 0; if (g.S.relays[f.region]?.alive) return true; if (!N.linked(f)) return false;
    const e = N.nodes.find(e => e.pos.distanceTo(f.center) < T.net.local); if (e.type === 'relay') f.region = e.index; else f.local = T.net.flagship; return true;
  }
  const NONE = {};
  N.sync = dt => {
    const S = g.S, F = g.F, C = T.net, c = N.contact, p = g.hidden > 0 ? g.echo : g.pos; count(); c.age += dt; N.cut = 0;
    let seen = S.relays.some(e => e.alive && sees(e.pos, C.relaySight)) || S.citadel.alive && sees(S.citadel.pos, C.citadelSight), close = S.all.some(e => e.alive && e.type !== 'tap' && (e.type !== 'anchor' || e.linked) && sees(e.pos, T.sight)) || S.ships.some(e => e.alive && !e.doomed && N.linked(e.squad) && sees(e.pos, T.sight));
    for (const f of F.formations) { if (!f.alive) continue; f.was = f.linked; f.linked = reach(f); f.sees = sees(f.center, T.sight); if (f.linked && witness(f)) close = true; }
    N.informed = g.stage > 0 && close && g.relaysUp() > 0; if (N.nodes.length && (seen || close)) { c.p.copy(p); c.v.copy(g.vel); c.age = 0; }
    const fade = Math.exp(-dt / 95);
    for (const f of F.formations) {
      if (!f.alive) continue; const m = f.memo ||= { p: c.p.clone(), v: new THREE.Vector3() }; if (f.sees) { m.p.copy(p); m.v.copy(g.vel); } else if (f.linked) { m.p.copy(c.p); m.v.copy(c.v); } f.eye = f.sees ? null : m;
      f.act = f.linked ? N.act : NONE; if (f.linked) { if (f.was === false && !(f.subverted > 0)) { if (g.relaysUp()) deliver(f); g.survival.joined(f); } } else { N.cut++; if (f.notes) for (const k in f.notes) f.notes[k] *= fade; }
      f.rate = (f.act.strafe ? 1 / 1.45 : 1) * (f.act.impact ? .7 : 1) * (f.act.codes ? T.answer.slow : 1);
    }
    escalate();
  };
  // Several formations may have watched the same thing, so reports do not add up: the surest one counts
  function deliver(f) { for (const k in f.notes || {}) { const d = f.notes[k] - N.mem[k]; if (d > 0) { N.mem[k] += d; N.raw[k] = (N.raw[k] || 0) + d; } } f.notes = null; }

  // ---------- How bad they think it is: 0 nothing, 1 unknown contact, 2 hostile, 3 the lattice is under attack, 4 command is lost, 5 the planet is ----------
  function escalate() {
    const S = g.S, hurt = g.lost() > 0 || g.breached || [...S.anchors, ...S.relays, S.citadel].some(e => e.hp < e.max);
    const n = g.stage > 2 ? 5 : !g.relaysUp() || !S.citadel.alive ? 4 : hurt ? 3 : g.stage > 1 || g.stats.ships > 0 ? 2 : g.stage > 0 || g.time > 4 ? 1 : 0;
    N.alert = Math.max(N.alert, n); if (N.alert === 3) g.radio('siege');
  }

  // ---------- Learning ----------
  N.learn = dt => {
    if (!g.relaysUp()) { if (N.plan || Object.keys(N.act).length) { N.act = {}; N.plan = null; dress(); g.H.say('No relay left. Nobody can pass on what works against you.', 3.4, 'good'); } return; }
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
    let top = 0; for (const k in COUNTERS) { const c = COUNTERS[k], u = N.mem[k] * c.value - c.cost / 250; if (c.power && !(N.raw[k] > T.answer.repeat)) continue; if (N.mem[k] > .5 && !N.act[k] && N.budget >= c.cost && u > top) { top = u; N.plan = k; } }
    if (N.plan) { N.budget -= COUNTERS[N.plan].cost; N.planT = 7; g.radio(N.plan, 1, true); } else N.budget = Math.min(140, N.budget + 1.2);
  };

  // ---------- Debris curtains, in the straight lane to whatever the probe is heading for ----------
  N.curtains = dt => {
    for (const c of g.clouds) { if (c.life <= 0) { if (c.on) { g.X.cloud(c.id, null); c.on = false; } continue; } c.life -= dt; c.age += dt; c.on = true; g.X.cloud(c.id, { p: c.p, r: c.r * Math.min(1, .2 + c.age / 1.5), alpha: Math.min(1, c.life / 2) }); }
    if (!N.act.over || g.stage > 3 || N.contact.age > 4 || (N.curtT -= dt) > 0) return; N.curtT = 6;
    const t = N.target(), d = a.copy(N.contact.p).sub(t.pos).length(); if (d < 9000) return;
    const c = g.clouds.reduce((x, y) => x.life < y.life ? x : y);
    c.p.copy(t.pos).addScaledVector(a.normalize(), Math.min(d * .5, 12000)).add(b.randomDirection().multiplyScalar(500)); c.r = 1700; c.life = 26; c.age = 0;
  };

  // ---------- Deployment ----------
  const nearRelay = p => { let i = 0, m = 1e12; g.S.relays.forEach((r, k) => { const d = r.pos.distanceTo(p); if (d < m) { m = d; i = k; } }); return i; };
  const add = (n, at, shape, tag, order, guard, r, home, kind = 'dart') => { const f = g.F.spawn({ n, at, kind, shape, tag, order, guard, r, region: nearRelay(at) }); if (f) { f.home = home || guard; f.base = order; f.busy = 0; } return f; };
  N.deploy = level => {
    const n = g.unit, S = g.S, dir = WORLD.start.clone().normalize(), side = new THREE.Vector3().crossVectors(dir, new THREE.Vector3(0, 1, 0)).normalize(), up = new THREE.Vector3().crossVectors(side, dir);
    // Vanguard: four formations; the picket squadron stands behind them (navy.js).  across the arrival lane
    [[-250, 100, 121000, 'wall'], [300, -150, 117500, 'disc'], [0, 250, 114000, 'ring'], [-200, -200, 110000, 'wall', 'bulwark']].forEach(([x, y, d, s, k]) => {
      const f = add(Math.floor(n * 1.5), dir.clone().multiplyScalar(d).addScaledVector(side, x).addScaledVector(up, y), s, 'vanguard', 'hold', null, 860, null, k); if (f) { f.home = f.center.clone(); g.F.order(f, 'hold', { at: f.center.clone(), face: dir }); f.lane = d; } });
    // Survey flights, coming out to see what is falling towards them. The first ring forms round its path. Who has met the probe before sends them armed
    const C = T.survey, lane = new THREE.Vector3(0, 9000, 0).sub(WORLD.start).normalize(), across = new THREE.Vector3().crossVectors(lane, new THREE.Vector3(0, 1, 0)).normalize();
    C.ahead.forEach((d, i) => { const at = WORLD.start.clone().addScaledVector(lane, d).addScaledVector(across, C.aside[i]).add(new THREE.Vector3(0, i * 500, 0)), f = add(C.ships, at.clone().addScaledVector(lane, C.from), 'ring', 'survey', 'hold', null, C.r); if (f) { f.home = at; f.calm = level < 2; g.F.order(f, 'hold', { at, face: lane.clone().negate() }); } });
    const around = (e, k, shapes, dist, kinds) => { for (let i = 0; i < k; i++) { const ang = i / k * 6.283 + .6; const out = e.pos.clone().normalize(), u = new THREE.Vector3(0, 1, 0).cross(out).lengthSq() > .01 ? new THREE.Vector3(0, 1, 0).cross(out).normalize() : new THREE.Vector3(1, 0, 0), v = out.clone().cross(u); add(n, e.pos.clone().addScaledVector(u, Math.cos(ang) * dist).addScaledVector(v, Math.sin(ang) * dist).addScaledVector(out, dist * .5), shapes[i % shapes.length], e.type, 'screen', e.pos, 760, e.pos, kinds[i % kinds.length]); } };
    S.anchors.forEach((e, i) => around(e, 2, ['wall', i % 2 ? 'ring' : 'sphere'], 5200, ['bulwark', i % 2 ? 'dart' : 'sapper'])); S.relays.forEach(e => around(e, 2, ['disc', 'swarm'], 4600, ['dart', 'sapper'])); around(S.citadel, 3, ['ring', 'wall', 'sphere'], 10500, ['dart', 'bulwark', 'sapper']);
    for (let i = 0; i < 4; i++) { const an = (i / 4 * 360 + 12) * Math.PI / 180, r = WORLD.ringR + 2600; const f = add(n, new THREE.Vector3(Math.sin(an) * r, 1600, Math.cos(an) * r), i % 2 ? 'helix' : 'disc', 'patrol', 'patrol', null, 900); if (f) { g.F.order(f, 'patrol', { radius: r, height: i % 2 ? -1800 : 1800, speed: 700 * (i % 2 ? 1 : -1) }); f.patrol = { radius: r, height: i % 2 ? -1800 : 1800, speed: 700 * (i % 2 ? 1 : -1) }; } }
    // Two wardens watch the outer relays at first; the rest arrive with the alarm
    S.wardens.forEach((w, i) => { w.alive = w.obj.visible = i < 2 + Math.min(2, level - 1); const e = [S.relays[0], S.relays[2], S.anchors[1], S.anchors[2], S.citadel, S.citadel][i]; w.post = e; w.pos.copy(e.pos).addScaledVector(a.copy(e.pos).normalize(), 3600).add(b.set(0, i % 2 ? 900 : -900, 0)); w.vel.set(0, 0, 0); w.obj.lookAt(WORLD.start); });
    S.carriers.forEach((c, i) => { c.alive = c.obj.visible = false; c.pos.set(i ? 26000 : -26000, 9000, 66000); c.vel.set(0, 0, 0); c.obj.lookAt(WORLD.start); });
  };
  N.alarm = () => { g.S.wardens.forEach((w, i) => { if (!w.alive && !w.dead && i < 4) w.alive = w.obj.visible = true; }); g.S.carriers.forEach(c => { if (!c.dead) c.alive = c.obj.visible = true; }); g.navy.alarm(); g.S.carriers.forEach(c => { if (c.alive) add(g.unit, c.pos.clone().multiplyScalar(1.05), 'disc', 'reserve', 'screen', c.pos, 800, c.pos); }); g.radio('carrier'); };  // each with a wing on patrol over it

  // ---------- Orders: a few formations fight you at once, the rest hold ground. Nobody chases. ----------
  N.command = dt => {
    const F = g.F, S = g.S; for (const f of F.formations) if (f.busy > 0) f.busy -= dt;
    if (g.stage === 2 || g.stage === 3) {                               // carriers refill the lattice while they live
      if ((N.launchT -= dt) <= 0) { N.launchT = T.launchGap / (1 + .15 * (g.save.level - 1)); for (const c of S.carriers) if (c.alive && !c.lame && !c.doomed && c.role === 'reinforce' && !(c.sub > 0) && F.aliveCount < g.q.ships - g.unit * 2) { if (g.survival.refit(c)) continue; const e = N.target(); add(g.unit, c.pos, 'swarm', 'reserve', 'screen', e.pos, 1100, e.pos, ['dart', 'bulwark', 'dart', 'sapper'][N.wave++ % 4]); } }
    }
    if ((N.thinkT -= dt) > 0) return; N.thinkT = .7;
    if (g.stage === 0 || g.ig.phase === 'escape') return;
    if (g.stage === 1 && !N.lane) { N.lane = true; for (const f of F.formations) if (f.lane) F.order(f, 'screen', { guard: ZERO, dist: f.lane }); }
    g.survival.think();
    const near = F.formations.filter(f => f.alive > 3 && f.linked && !f.plan && !f.subverted && !f.cut && !g.nerve.away(f)).map(f => [f.center.distanceTo(g.pos), f]).sort((x, y) => x[0] - y[0]);
    if (g.stage === 3) {
      const tap = N.target(), out = a.copy(tap.pos).normalize(); let i = 0;
      for (const [, f] of near) { if (f.last) continue; f.last = true; const d = WORLD.shieldR + 1500 + (i % 5) * 1500; F.order(f, 'wall', { at: out.clone().multiplyScalar(d).add(b.randomDirection().multiplyScalar(350 + i * 55)), normal: out.clone(), r: 900 }); i++; }
      if (tap !== N.last) { N.last = tap; for (const [, f] of near) f.last = false; }
    }
    const max = g.stage === 1 ? 2 : g.stage === 3 ? 4 : 2 + Math.min(2, Math.floor((g.lost() + g.save.level) / 2));
    let fighting = F.formations.filter(f => f.alive && f.busy > 0 && !f.solo).length;
    for (const [d, f] of near) {
      if (f.busy > 0) { if (d > 15000 || f.coord < .35) { f.busy = 0; } else continue; }
      if (f.engaged) { f.engaged = false; if (g.stage === 3) f.last = false; else back(f); }
      if (d > 13000 || fighting >= max || f.coord < .35 || g.hidden) continue;
      const shell = g.stage > 1 && !N.act.nets && f.alive > g.unit * .5 && Math.random() < .42 && !near.some(([, o]) => o.busy > 0 && o.shell);
      f.shell = shell; f.engaged = true; f.busy = shell ? 11 : 8; fighting++; F.order(f, shell ? 'envelop' : 'strike', {}); if (shell) g.radio('shell', 50);
    }
    // Massed flank: idle formations gather on the side you usually come from
    if (N.act.vector && N.approach.lengthSq() > .05 && g.stage === 2) { const t = N.target(); { let k = 0; const n = b.copy(N.approach).normalize(); for (const [, f] of near) { if (f.busy > 0 || f.flank || f.center.distanceTo(t.pos) > 30000 || k > 4) continue; f.flank = true; k++; F.order(f, 'wall', { at: t.pos.clone().addScaledVector(n, 6000 + k * 700), normal: n.clone(), r: 1500 }); } } }
  };
  function back(f) {
    f.shell = f.flank = false; if (!N.linked(f)) { f.plan = ''; const e = g.S.all.find(x => x.alive && x.pos === f.home); return e ? g.F.order(f, 'screen', { guard: e.pos, dist: 4200 }) : g.F.order(f, 'hold', { at: f.center.clone() }); } // no new post from here: survival.js decides
    if (f.patrol) return g.F.order(f, 'patrol', f.patrol);
    const e = f.guard && g.S.all.find(x => x.pos === f.home); if (f.tag === 'vanguard') return g.F.order(f, 'screen', { guard: N.target().pos, dist: 7000 });
    const to = e && e.alive ? e : N.target(); { f.home = to.pos; g.F.order(f, 'screen', { guard: to.pos, dist: to.type === 'citadel' ? 11000 : 5200 }); }
  }
  N.back = back;
  N.rally = () => { for (const f of g.F.formations) if (f.alive && !f.busy && !f.cut && !g.nerve.away(f)) { f.flank = false; const e = g.S.all.find(x => x.pos === f.home); if (e && !e.alive) back(f); } };
  return N;
}
