// CERAPHIM - the fleet. Every ship is real: typed arrays, CPU steering, instanced drawing, all of them can be hit.
// Models, shaders and slots are in look.js. Sections: tables, state, orders, steering, fire control, queries, drawing.
import * as THREE from 'three';
import { WORLD, SUN } from './config.js';
import { T as RULES } from './rules.js';
import { KIND, HEXN, slotAt, dartNear, dartMid, bulNear, bulMid, sapNear, sapMid, HULL_V, HULL_F, LIGHT_V, LIGHT_F, RIB_V, RIB_F } from './look.js';

const FLOOR = WORLD.planetR + 700, CLEAR = WORLD.shieldR + 2500;       // members stay above FLOOR, transits go around CLEAR
const TRANSIT = 1100, CEN_ACC = 260, AGILE = 620, ACC = 950;           // m/s, m/s2: what a formation and a member can do
const FAR = 30000, SLOW = 1 / 15;                                      // m from the probe, s: where and how often distant formations are steered
const CHARGE = .8, WAVE = .55, VOLLEY = 3.4;                           // s: the tell, its travel through the ranks, time between volleys
const LUNGE = { from: 4600, speed: 1550, acc: 1700, max: 9 };          // m, m/s, m/s2, ships of one formation at a time
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, smooth = x => x * x * (3 - 2 * x), rnd = (a, b) => a + Math.random() * (b - a);
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

export function createFleet(ctx) {
  const { scene, camera, renderer, q: Q } = ctx, N = Q.pool, MAXF = Q.formations, hi = Q.ships > 2000; // N: ships that can be real at once, wrecks included

  // ---------- State ----------
  const pos = new Float32Array(N * 3), vel = new Float32Array(N * 3), dir = new Float32Array(N * 3), tgt = new Float32Array(N * 3), acc = new Float32Array(N * 3), t1 = new Float32Array(N * 3), t2 = new Float32Array(N * 3), lun = new Float32Array(N); // t1, t2: the ribbon's older points. lun: > 0 lunging, < 0 catching breath
  const st = new Uint8Array(N);                               // 0 free, 1 flying, 2 wreck
  const seed = new Float32Array(N), slot = new Float32Array(N), chg = new Float32Array(N), wait = new Float32Array(N), stun = new Float32Array(N), death = new Float32Array(N), span = new Float32Array(N), fresh = new Uint8Array(N);
  const owner = new Array(N).fill(null), free = new Int32Array(N); let nFree = 0, clock = 0, ids = 0, roster = 0, tokens = 0, inReach = 1;
  const coordOf = new Map(), formations = [], w1 = V(), w2 = V(), w3 = V(), look = { plated: 0, coated: 0, pT: 0, cT: 0 };
  const place = { x: 0, y: 0, z: 0 };                         // result of slotAt

  // ---------- Formations and orders ----------
  const SHAPE = { patrol: 'helix', screen: 'wall', strike: 'cone', envelop: 'shell', wall: 'wall', scatter: 'swarm' };
  function morph(f, shape, r) {
    const K = f.spec; if (r) f.rGoal = (K.id === 1 ? Math.min(r, f.baseR) : r) * K.tight; if (K.only && shape !== 'shell') shape = K.only; if (f.shape === shape) return;
    // Interrupted morphs start from where the ships really are: steering hides the jump
    f.from = f.shape; f.shape = shape; f.mT = 0;
  }
  function order(f, name, o = {}) {
    if (!f) return f; const same = f.order === name;
    f.order = name; if (o.at) f.at.copy(o.at); else if (!same && name === 'hold') f.at.copy(f.center);
    const n = o.normal || o.face; if (n) { f.face.copy(n).normalize(); f.hasFace = true; } else if (!same) f.hasFace = false;
    if (o.guard) f.guard = o.guard; if (o.dist) f.dist = o.dist;
    if (name === 'patrol') { f.pR = o.radius || f.pR || WORLD.ringR; f.pH = o.height ?? f.pH ?? 0; f.pS = o.speed ?? f.pS ?? 420; if (!same) f.pA = Math.atan2(f.center.x, f.center.z); }
    if (!same) { f.state = name === 'strike' ? 'gather' : name === 'envelop' ? 'chase' : name; f.sT = 0; if (name === 'envelop') f.shell = o.r || 2700; }
    const s = o.shape || (same && f.shape) || SHAPE[name]; if (s) morph(f, s, o.r); else if (o.r) f.rGoal = o.r * f.spec.tight; if (!same && !o.r && name !== 'hold') f.rGoal = f.baseR * f.spec.tight * (name === 'scatter' && f.kind !== 'bulwark' ? 1.7 : 1);
    return f;
  }
  function spawn({ n = 64, at, shape = 'sphere', tag = '', region = 0, order: ord, guard = null, r, from = null, face = null, kind = 'dart' } = {}) {
    const spec = KIND[kind] || KIND.dart; if (spec === KIND.dart) kind = 'dart'; if (spec.only && shape !== 'shell') shape = spec.only;
    n = Math.min(n | 0, nFree, HEXN - 2); if (n < 1 || formations.length >= MAXF) return null;
    const f = { id: ++ids, tag, kind, spec, lunging: 0, alive: n, size: n, center: V().copy(from || at), vel: V(), radius: r || 128 * Math.sqrt(n), extent: 0, shape, from: shape, mT: 9, region, order: 'hold', guard, dist: 6000, coord: coordOf.get(region) ?? 1, subverted: 0, state: 'hold', analyzed: false, detected: false,
      at: V().copy(at), face: V(), hasFace: false, fx: V(1, 0, 0), fy: V(0, 1, 0), fz: V(0, 0, 1), m: new Int32Array(n), slots: n, cd: rnd(1, VOLLEY), sT: 0, reT: 0, dirty: false, leader: -1, headless: 0, probeDist: 1e9, closure: 0, shell: 2700, rGoal: 0, baseR: 0, pR: 0, pH: undefined, pS: undefined, pA: 0, phase: Math.random() * 40, foeT: 0, prey: null, charging: 0, speed: 0, lag: 0, beat: -1, lookT: 0, known: -1, near: null };
    f.baseR = f.radius; f.rGoal = f.radius *= spec.tight; f.fz.copy(face || (at.lengthSq() ? at : w1.set(0, 0, 1))).normalize(); square(f, w1.set(0, 1, 0));
    for (let j = 0; j < n; j++) {
      const i = free[--nFree], k = i * 3; f.m[j] = i; owner[i] = f; st[i] = 1; seed[i] = Math.random(); slot[i] = j; chg[i] = stun[i] = death[i] = 0; wait[i] = -1; fresh[i] = 1; vel.fill(0, k, k + 3); acc.fill(0, k, k + 3);
      if (from) { w1.randomDirection().multiplyScalar(60 + j * 5); } else { slotAt(shape, j, n, f.radius, seed[i], clock + f.phase, place); w1.set(0, 0, 0).addScaledVector(f.fx, place.x).addScaledVector(f.fy, place.y).addScaledVector(f.fz, place.z); }
      w1.add(f.center).toArray(pos, k); w1.toArray(tgt, k); w1.toArray(t1, k); w1.toArray(t2, k); lun[i] = 0; f.fz.toArray(dir, k);
    }
    f.leader = f.m[0]; f.extent = f.radius * 2; formations.push(f); roster++; if (ord || guard) order(f, ord || 'screen', { guard, at, shape: ord && ord !== 'hold' ? undefined : shape, r }); return f;
  }
  // New ships from p take the empty places, up to n in all
  function refill(f, n, p) {
    let k = 0; for (let j = 0; j < f.alive; j++) if (owner[f.m[j]] === f && st[f.m[j]] === 1) f.m[k++] = f.m[j]; n = Math.min(n, f.m.length, k + nFree);
    for (; k < n; k++) { const i = free[--nFree], q = i * 3; f.m[k] = i; owner[i] = f; st[i] = 1; seed[i] = Math.random(); slot[i] = f.m.length + k; chg[i] = stun[i] = death[i] = lun[i] = 0; wait[i] = -1; fresh[i] = 1; vel.fill(0, q, q + 3); acc.fill(0, q, q + 3); w1.randomDirection().multiplyScalar(60 + k * 5).add(p); for (const t of [pos, tgt, t1, t2]) w1.toArray(t, q); f.fz.toArray(dir, q); F.aliveCount++; }
    f.alive = k; closeRanks(f, k);
  }
  function square(f, up) { f.fx.crossVectors(up, f.fz); if (f.fx.lengthSq() < 1e-4) f.fx.set(1, 0, 0).addScaledVector(f.fz, -f.fz.x); if (f.fx.lengthSq() < 1e-4) f.fx.set(0, 0, 1); f.fx.normalize(); f.fy.crossVectors(f.fz, f.fx).normalize(); }

  // The formation as a single mind: where should its centre be, where should it look
  const goal = V(), gaze = V(), pp = V(), pv = V(), away = V(), seenP = pp, seenV = pv; let pSpeed = 0;
  function command(f, dt) {
    f.sT += dt; const c = f.center, pp = f.eye ? f.eye.p : seenP, pv = f.eye ? f.eye.v : seenV, pSpeed = pv.length(); f.probeDist = c.distanceTo(seenP); away.copy(c).sub(pp); const d = away.length(); // f.eye: where it believes the probe is, if it cannot see it
    if (d > 1) away.divideScalar(d); else away.set(0, 1, 0);
    let top = TRANSIT, slew = .9; const watch = d < 24000; gaze.copy(watch ? away : c).multiplyScalar(watch ? -1 : 1);
    if (f.subverted > 0) { f.subverted = Math.max(0, f.subverted - dt); turncoat(f, dt); if (f.prey) { goal.copy(f.prey.center); gaze.copy(goal).sub(c); if (gaze.length() < 2200) goal.copy(c); slew = 1.6; return drive(f, dt, top, slew); } }
    switch (f.order) {
      case 'patrol': f.pA += f.pS / f.pR * dt; goal.set(Math.sin(f.pA) * f.pR, f.pH, Math.cos(f.pA) * f.pR); gaze.set(Math.cos(f.pA), 0, -Math.sin(f.pA)).multiplyScalar(f.pS < 0 ? -1 : 1); top = Math.max(TRANSIT, Math.abs(f.pS) * 1.3); break;
      case 'screen': { const g = f.guard || f.at; goal.copy(pp).sub(g); const l = goal.length(); goal.multiplyScalar(Math.min(f.dist, Math.max(f.radius * .9, l * .72)) / Math.max(l, 1)).add(g); break; }
      case 'strike': {
        const eta = clamp(d / 1500, 0, 9);
        if (f.state === 'gather') { goal.copy(pp).addScaledVector(pv, 2).addScaledVector(away, 6500); if (d < 9500 && f.mT > 2.2 && f.sT > 2.5) { f.state = 'run'; f.sT = 0; f.run = f.run || V(); f.run.copy(away).negate(); } }
        if (f.state === 'run') { // commit to a heading, correct it a little, go straight through
          goal.copy(pp).addScaledVector(pv, eta).sub(c).normalize(); f.run.lerp(goal, 1 - Math.exp(-(d > 2200 ? 1.1 : .05) * dt)).normalize(); gaze.copy(f.run); goal.copy(c).addScaledVector(f.run, 6000); slew = 2.4; top = TRANSIT * 1.12;
          if (d < 750 || f.sT > 16 || (f.sT > 2 && away.dot(f.run) > .25)) { f.state = 'break'; f.sT = 0; morph(f, 'swarm', f.baseR * 2.1); }
        }
        if (f.state === 'break') { goal.copy(c).addScaledVector(f.run || gaze, 4000); if (f.sT > 4.5) { f.state = 'gather'; f.sT = 0; morph(f, 'cone', f.baseR); } } break; }
      case 'envelop': {
        const eta = clamp((d - f.radius) / TRANSIT, 0, 12); goal.copy(pp).addScaledVector(pv, pSpeed < TRANSIT * 1.25 ? Math.min(eta, .7) : eta); top = TRANSIT * 1.3; const has = d < f.radius * .8 + 250;
        f.shell = has ? Math.max(850, f.shell - 145 * dt * f.coord) : Math.min(2700, f.shell + 700 * dt); f.rGoal = f.shell * (1 + .2 * (f.id % 3)); f.closure = has ? clamp((2700 - f.shell) / 1850, 0, 1) : 0; f.state = !has ? 'chase' : f.shell > 900 ? 'closing' : 'closed';
        const a = clock * .09 + f.id * 2.1; gaze.set(Math.cos(a), .5 * Math.sin(a * 1.7 + f.id), Math.sin(a)); slew = .7; break; }
      case 'wall': goal.copy(f.at); if (f.hasFace) gaze.copy(f.face); break;
      default: goal.copy(f.at); if (f.hasFace) gaze.copy(f.face);
    }
    drive(f, dt, top, slew);
  }
  // Whom a formation could bump into. With many formations the list is made four times a second, with room for what moves until then
  const CROWD = 100, REACH = 5000;
  function neighbours(f) {
    if (formations.length <= CROWD) return formations; if (clock < f.lookT && f.known === roster) return f.near;
    f.lookT = clock + .25 * (f.near ? 1 : f.id * .618 % 1); f.known = roster; f.near = formations.filter(o => o !== f && o.center.distanceTo(f.center) < f.radius + o.radius + REACH); return f.near;
  }
  function drive(f, dt, top, slew) {
    top *= f.spec.top; const pv = f.eye ? f.eye.v : seenV;
    const c = f.center; w1.copy(goal).sub(c); let L = w1.length();
    if (L > 1500) { // around the planet, never through it
      w2.copy(w1).divideScalar(L); const t = -c.dot(w2); if (t > 0 && t < L) { w3.copy(c).addScaledVector(w2, t); const m = w3.length(); if (m < CLEAR) { if (m < 1) w3.set(0, 1, 0); else w3.divideScalar(m); w1.copy(w3).multiplyScalar(CLEAR + 5000).sub(c); L = Math.max(w1.length(), 3000); w1.setLength(L); } }
    }
    const eager = f.order === 'envelop' && f.state !== 'chase', want = Math.min(top, eager ? L * 1.2 : Math.sqrt(L * CEN_ACC * 1.1), L * 1.1); if (L > .01) w1.multiplyScalar(want / L);
    if (eager) { w1.add(pv); if (w1.length() > top) w1.setLength(top); }
    w1.sub(f.vel); const a = w1.length(), lim = (eager ? 900 : CEN_ACC) * dt; if (a > lim) w1.multiplyScalar(lim / a); f.vel.add(w1);
    for (const o of neighbours(f)) if (o !== f && o.order === f.order && o.order !== 'envelop') { // brothers keep apart
      const x = c.x - o.center.x, y = c.y - o.center.y, z = c.z - o.center.z, s = f.radius + o.radius, l2 = x * x + y * y + z * z; if (l2 < s * s && l2 > 1) { const l = Math.sqrt(l2), k = (1 - l / s) * 420 * dt / l; f.vel.x += x * k; f.vel.y += y * k; f.vel.z += z * k; } }
    c.addScaledVector(f.vel, dt); const h = c.length(); if (h < FLOOR + 300) c.multiplyScalar((FLOOR + 300) / Math.max(h, 1)); f.speed = f.vel.length();
    const g = gaze.length(); if (g > 1e-3) { gaze.divideScalar(g); if (gaze.dot(f.fz) < -.98) gaze.addScaledVector(f.fx, .35); f.fz.lerp(gaze, 1 - Math.exp(-slew * dt)); if (f.fz.lengthSq() < 1e-4) f.fz.copy(gaze); f.fz.normalize(); w2.copy(f.fy); square(f, w2); }
    f.radius += (f.rGoal * (f.act?.spread && f.order !== 'envelop' ? RULES.answer.spread : 1) - f.radius) * (1 - Math.exp(-.9 * dt)); f.mT += dt;
  }

  // Influence: a subverted formation hunts its neighbours
  function turncoat(f, dt) {
    if (!f.prey || !f.prey.alive || f.prey.subverted > 0) { f.prey = null; let b = 3e4 * 3e4; for (const o of formations) { if (o === f || !o.alive || o.subverted > 0) continue; const d = o.center.distanceToSquared(f.center); if (d < b) { b = d; f.prey = o; } } }
    const o = f.prey; if (!o || !f.alive || o.center.distanceTo(f.center) > 7000 || (f.foeT -= dt) > 0) return; f.foeT = .16;
    const a = f.m[Math.random() * f.alive | 0], b = o.m[Math.random() * o.alive | 0]; if (st[a] !== 1 || st[b] !== 1) return; chg[a] = .7; w1.fromArray(pos, a * 3); w2.fromArray(pos, b * 3); F.onSubFire(w1, w2, f);
    w3.copy(w2).sub(w1).setLength(180); if (Math.random() < .55) kill(b, w3, 'sub'); if (Math.random() < .16) kill(a, w3.negate(), 'sub');
  }

  // Survivors keep their slots, only the outermost ships move up into the holes; the new leader takes the head
  const taken = new Uint8Array(N);
  function closeRanks(f, n) {
    const m = f.m; f.slots = n; taken.fill(0, 0, n); for (let j = 0; j < n; j++) if (slot[m[j]] < n) taken[slot[m[j]]] = 1;
    let h = 0; for (let j = 0; j < n; j++) if (slot[m[j]] >= n) { while (taken[h]) h++; slot[m[j]] = h; taken[h] = 1; }
    if (f.leader >= 0 && slot[f.leader]) for (let j = 0; j < n; j++) if (!slot[m[j]]) { slot[m[j]] = slot[f.leader]; slot[f.leader] = 0; break; }
  }

  // ---------- Steering, one pass over every ship ----------
  // What a formation knows about itself: who is left, who leads, how well it holds together. Needs no steering
  function muster(f, dt) {
    const m = f.m, n0 = f.alive; let n = 0; for (let j = 0; j < n0; j++) if (owner[m[j]] === f && st[m[j]] === 1) m[n++] = m[j]; // close the list, keep the order
    if (n !== n0) { f.alive = n; f.reT = 2.4; f.dirty = true; } if (!n) return 0;
    if (owner[f.leader] !== f || st[f.leader] !== 1) { if (f.headless <= 0) { f.headless = 9; f.leader = -1; F.onLeaderLost(f); } if ((f.headless -= dt) <= 0) { f.leader = m[0]; f.dirty = true; f.reT = 0; } }
    if (f.dirty && (f.reT -= dt) <= 0) { f.dirty = false; closeRanks(f, n); }
    const co = Math.max(coordOf.get(f.region) ?? 1, f.local || 0) * (f.leader < 0 ? .35 : 1) * (f.order === 'scatter' ? .15 : 1) * ((f.nerve ?? 1) < RULES.nerve.shaken ? .6 : 1); f.coord += (co - f.coord) * (1 - Math.exp(-1.1 * dt)); return n;
  }
  function fly(f, dt, move = dt) { // move: how far to carry the ships, if they already coasted part of dt
    const m = f.m, ragged = 1 - f.coord, n = muster(f, dt); if (!n) return;
    const T = clock + f.phase, R = f.radius, cx = f.center.x, cy = f.center.y, cz = f.center.z, vx = f.vel.x, vy = f.vel.y, vz = f.vel.z, fx = f.fx, fy = f.fy, fz = f.fz;
    const N1 = f.slots, morphing = f.mT < 4, sameA = f.shape === f.from, idt = 1 / Math.max(dt, 1e-3), engaged = f.probeDist < F.reach * 1.5 && f.state !== 'break' && f.order !== 'scatter' && f.order !== 'patrol';
    const close = f.probeDist < f.extent + 1000, fast = pSpeed > 2600, gain = 1.15 * (1 - .62 * ragged), K = f.spec, agile = AGILE * K.agile * (f.state === 'break' ? 1.35 : 1), am = ACC * K.acc * dt, bomb = K.id === 2 && f.subverted <= 0 && F.fireRate > 0 && f.probeDist < f.extent + LUNGE.from, turn = 1 - Math.exp(-3.4 * dt), damp = 1 - Math.exp(-6 * dt); let ext = 0, diving = 0;
    for (let j = 0; j < n; j++) {
      const i = m[j], k = i * 3, sd = seed[i];
      const s = slot[i]; slotAt(f.shape, s, N1, R, sd, T, place); let lx = place.x, ly = place.y, lz = place.z;
      if (morphing && !sameA) { let b = clamp((f.mT - s / N1 * 1.5) / 2.3, 0, 1); if (b < 1) { b = smooth(b); slotAt(f.from, s, N1, R, sd, T, place); lx = place.x + (lx - place.x) * b; ly = place.y + (ly - place.y) * b; lz = place.z + (lz - place.z) * b; } } // the change runs through the ranks
      if (ragged > .02) { const a = sd * 77, g = ragged * 520; lx += Math.sin(T * .5 + a) * g; ly += Math.sin(T * .43 + a * 2.3) * g; lz += Math.cos(T * .37 + a * 3.1) * g; }
      const tx = cx + fx.x * lx + fy.x * ly + fz.x * lz, ty = cy + fx.y * lx + fy.y * ly + fz.y * lz, tz = cz + fx.z * lx + fy.z * ly + fz.z * lz;
      let x = pos[k], y = pos[k + 1], z = pos[k + 2], ux = vel[k], uy = vel[k + 1], uz = vel[k + 2];
      if (stun[i] > 0) { stun[i] -= dt; const q = Math.exp(-.35 * dt); ux *= q; uy *= q; uz *= q; lun[i] = Math.min(lun[i], 0); }
      else if (lun[i] > 0) { // straight at where the probe will be, all it has
        const X = pp.x - x, Y = pp.y - y, Z = pp.z - z, eta = Math.min(1.6, Math.sqrt(X * X + Y * Y + Z * Z) / LUNGE.speed); let ax = X + pv.x * eta, ay = Y + pv.y * eta, az = Z + pv.z * eta, l = LUNGE.speed / (Math.sqrt(ax * ax + ay * ay + az * az) + 1);
        ax = ax * l - ux; ay = ay * l - uy; az = az * l - uz; l = Math.sqrt(ax * ax + ay * ay + az * az); const q = Math.min(1, LUNGE.acc * dt / (l + 1e-6)); ux += ax * q; uy += ay * q; uz += az * q; if ((lun[i] -= dt) <= 0) lun[i] = -rnd(2, 5); else diving++;
      }
      else {
        // follow the moving slot: its own velocity plus the error, within what a ship can do
        let ax = fresh[i] ? 0 : (tx - tgt[k]) * idt - vx, ay = fresh[i] ? 0 : (ty - tgt[k + 1]) * idt - vy, az = fresh[i] ? 0 : (tz - tgt[k + 2]) * idt - vz, l = ax * ax + ay * ay + az * az; if (l > 250000) { l = 500 / Math.sqrt(l); ax *= l; ay *= l; az *= l; }
        const g = gain * (.8 + sd * .4); ax += (tx - x) * g; ay += (ty - y) * g; az += (tz - z) * g; l = ax * ax + ay * ay + az * az; if (l > agile * agile) { l = agile / Math.sqrt(l); ax *= l; ay *= l; az *= l; }
        ax += vx - ux; ay += vy - uy; az += vz - uz; l = Math.sqrt(ax * ax + ay * ay + az * az); const q = l > am ? am / l : 1; ax *= q; ay *= q; az *= q; ux += ax; uy += ay; uz += az;
        const e = idt * damp; acc[k] += ax * e - acc[k] * damp; acc[k + 1] += ay * e - acc[k + 1] * damp; acc[k + 2] += az * e - acc[k + 2] * damp;
      }
      if (lun[i] < 0) lun[i] = Math.min(0, lun[i] + dt);
      fresh[i] = 0; tgt[k] = tx; tgt[k + 1] = ty; tgt[k + 2] = tz;
      const dx = pp.x - x, dy = pp.y - y, dz = pp.z - z;
      if (bomb && lun[i] === 0 && f.lunging + diving < LUNGE.max * 2 && diving < LUNGE.max && dx * dx + dy * dy + dz * dz < LUNGE.from * LUNGE.from && Math.random() < dt * .35) { lun[i] = rnd(2.2, 3.4); diving++; if (!f.lunging) F.onLunge(f); }
      if (close && fast) { const d2 = dx * dx + dy * dy + dz * dz; if (d2 < 360000) { // the ranks burst open around it, sideways from its path
        const a = (dx * pv.x + dy * pv.y + dz * pv.z) / (pSpeed * pSpeed), ox = a * pv.x - dx, oy = a * pv.y - dy, oz = a * pv.z - dz, l = Math.sqrt(ox * ox + oy * oy + oz * oz) + 1, h = (1 - Math.sqrt(d2) / 600) * 14000 * dt / l; ux += ox * h; uy += oy * h; uz += oz * h; if (h * l > 40) { chg[i] = 0; wait[i] = -1; } } }
      x += ux * move; y += uy * move; z += uz * move; const h2 = x * x + y * y + z * z; if (h2 < FLOOR * FLOOR) { const h = FLOOR / Math.sqrt(h2 + 1); x *= h; y *= h; z *= h; }
      pos[k] = x; pos[k + 1] = y; pos[k + 2] = z; vel[k] = ux; vel[k + 1] = uy; vel[k + 2] = uz; trail(k, dt);
      const ex = x - f.center.x, ey = y - f.center.y, ez = z - f.center.z, e2 = ex * ex + ey * ey + ez * ez; if (e2 > ext) ext = e2;
      // nose: at the probe in a fight, along the flight path otherwise
      let hx, hy, hz; const v2 = ux * ux + uy * uy + uz * uz; if (engaged || chg[i] > 0) { hx = dx; hy = dy; hz = dz; } else if (v2 > 6400) { hx = ux; hy = uy; hz = uz; } else { hx = fz.x; hy = fz.y; hz = fz.z; }
      const hl = 1 / (Math.sqrt(hx * hx + hy * hy + hz * hz) + 1e-6); let gx = dir[k] + (hx * hl - dir[k]) * turn, gy = dir[k + 1] + (hy * hl - dir[k + 1]) * turn, gz = dir[k + 2] + (hz * hl - dir[k + 2]) * turn; let gl = gx * gx + gy * gy + gz * gz; if (gl < 1e-3) { gx = fx.x; gy = fx.y; gz = fx.z; gl = 1; } gl = 1 / Math.sqrt(gl); dir[k] = gx * gl; dir[k + 1] = gy * gl; dir[k + 2] = gz * gl;
      // the tell, then the shot
      if (wait[i] >= 0 && (wait[i] -= dt) < 0) { wait[i] = -1; chg[i] = .001; }
      if (chg[i] > 0) { chg[i] += dt / CHARGE; if (chg[i] >= 1) { chg[i] = 0; if (tokens >= 1 && f.subverted <= 0 && F.fireRate > 0) { tokens--; w1.set(x + dir[k] * 34, y + dir[k + 1] * 34, z + dir[k + 2] * 34); F.onFire(w1, f, f.coord); } } }
    }
    f.extent = Math.sqrt(ext); f.lunging = diving;
  }
  // Far from the probe a formation in good order is steered 15 times a second; in between its ships coast. Turns are spread over the frames
  function steer(f, dt) {
    const beat = Math.floor(clock / SLOW + f.id * .618); f.lag += dt;
    if (beat === f.beat && f.probeDist > FAR && !f.dirty && f.leader >= 0 && f.subverted <= 0 && f.charging <= 0 && (f.mT > 4 || f.shape === f.from)) {
      for (let j = 0, m = f.m; j < f.alive; j++) { const i = m[j], k = i * 3; if (st[i] !== 1 || owner[i] !== f) continue; pos[k] += vel[k] * dt; pos[k + 1] += vel[k + 1] * dt; pos[k + 2] += vel[k + 2] * dt; } return; }
    const lag = f.lag; f.beat = beat; f.lag = 0; fly(f, lag, dt);
  }
  // Two points that follow the ship with a delay. Hard turns stretch the ribbon
  function trail(k, dt) {
    const a = Math.sqrt(acc[k] * acc[k] + acc[k + 1] * acc[k + 1] + acc[k + 2] * acc[k + 2]), g = 1 - Math.exp(-dt / (.42 + .5 * Math.min(1, a / 260)));
    for (let j = k; j < k + 3; j++) { t1[j] += (pos[j] - t1[j]) * g; t2[j] += (t1[j] - t2[j]) * g; }
  }

  // ---------- Fire control: synchronised volleys while the lattice holds, single nervous shots when it does not ----------
  function fire(f, dt) {
    if (F.fireRate <= 0 || !f.spec.share || f.subverted > 0 || !f.alive || f.probeDist > F.reach + f.extent * .5 || f.order === 'scatter' && f.coord < .05) return false;
    if ((f.cd -= dt * F.fireRate * (f.rate || 1)) > 0) return true; const sync = f.coord > .5, share = F.budget * VOLLEY / F.fireRate / Math.max(inReach, 1) * .9 * f.spec.share;
    if (sync) { const n = Math.min(f.alive, Math.max(3, Math.min(share, 46))), step = f.alive / n, off = Math.random() * step; let any = false;
      for (let j = off; j < f.alive; j += step) { const i = f.m[j | 0], k = i * 3; if (stun[i] > 0 || chg[i] > 0) continue; const x = pos[k] - pp.x, y = pos[k + 1] - pp.y, z = pos[k + 2] - pp.z; if (x * x + y * y + z * z > F.reach * F.reach) continue; wait[i] = slot[i] / f.slots * WAVE; any = true; }
      f.cd = VOLLEY * rnd(.92, 1.1); if (any) { f.charging = CHARGE + WAVE; F.onCharge(f); }
    } else { const i = f.m[Math.random() * f.alive | 0]; if (stun[i] <= 0 && chg[i] <= 0) wait[i] = 0; f.cd = rnd(.4, 1.1) / Math.max(.3, f.coord + .3); }
    return true;
  }

  // ---------- Queries and consequences ----------
  const hitP = V(), hitV = V(), found = { i: -1, pos: V(), vel: V(), dist: 0, ang: 0, formation: null, leader: false };
  function sweep(o, p, rad, cb) {
    const ax = p.x - o.x, ay = p.y - o.y, az = p.z - o.z, L = ax * ax + ay * ay + az * az, iL = L > 0 ? 1 / L : 0, iK = rad; let hits = 0;
    for (let a = 0; a < formations.length; a++) { const f = formations[a]; if (!f.alive) continue; const r = iK + f.spec.r, c = f.center, B = f.extent + r + 60; let x = c.x - o.x, y = c.y - o.y, z = c.z - o.z, t = clamp((x * ax + y * ay + z * az) * iL, 0, 1); x -= ax * t; y -= ay * t; z -= az * t; if (x * x + y * y + z * z > B * B) continue;
      for (let j = 0, m = f.m, n = f.alive; j < n; j++) { const i = m[j]; if (st[i] !== 1 || owner[i] !== f) continue; const k = i * 3, X = pos[k] - o.x, Y = pos[k + 1] - o.y, Z = pos[k + 2] - o.z; t = clamp((X * ax + Y * ay + Z * az) * iL, 0, 1); x = X - ax * t; y = Y - ay * t; z = Z - az * t; const rr = i === f.leader ? r + 25 : r; if (x * x + y * y + z * z > rr * rr) continue;
        hits++; hitP.fromArray(pos, k); hitV.fromArray(vel, k); if (cb(i, hitP, hitV, f) === false) return hits; } }
    return hits;
  }
  function kill(i, imp, kind = 'bolt') {
    if (st[i] !== 1) return false; const k = i * 3, f = owner[i]; st[i] = 2; death[i] = .001; span[i] = rnd(2.8, 4.4); lun[i] = 0; chg[i] = 0; wait[i] = -1; vel[k] *= .7; vel[k + 1] *= .7; vel[k + 2] *= .7; if (imp) { vel[k] += imp.x; vel[k + 1] += imp.y; vel[k + 2] += imp.z; }
    F.aliveCount--; F.killed++; killV.fromArray(pos, k); killW.fromArray(vel, k); F.onKill(killV, killW, f, kind); return true;
  }
  const killV = V(), killW = V();
  function pick(p, d, maxDist, cone) {
    let best = 1e9; found.i = -1;
    for (const f of formations) { if (!f.alive || f.subverted > 0) continue; const c = f.center; let x = c.x - p.x, y = c.y - p.y, z = c.z - p.z, l = Math.sqrt(x * x + y * y + z * z); if (l - f.extent > maxDist || l > f.extent && Math.acos(clamp((x * d.x + y * d.y + z * d.z) / l, -1, 1)) - Math.asin(f.extent / l) > cone) continue;
      for (let j = 0; j < f.alive; j++) { const i = f.m[j]; if (st[i] !== 1 || owner[i] !== f) continue; const k = i * 3; x = pos[k] - p.x; y = pos[k + 1] - p.y; z = pos[k + 2] - p.z; l = Math.sqrt(x * x + y * y + z * z); if (l > maxDist || l < 1) continue; const cs = (x * d.x + y * d.y + z * d.z) / l; if (cs < .3) continue; const an = Math.acos(Math.min(1, cs)); if (an > cone) continue; const w = an + l / maxDist * cone * .5 - (i === f.leader && f.analyzed ? cone * .6 : 0); if (w < best) { best = w; found.i = i; found.dist = l; found.ang = an; found.formation = f; } } }
    if (found.i < 0) return null; found.pos.fromArray(pos, found.i * 3); found.vel.fromArray(vel, found.i * 3); found.leader = found.formation.leader === found.i; return found;
  }
  function within(p, r, cb) {
    let n = 0; for (let a = 0; a < formations.length; a++) { const f = formations[a]; if (f.center.distanceTo(p) > r + f.extent) continue; for (let j = 0, c = f.alive; j < c; j++) { const i = f.m[j], k = i * 3; if (st[i] !== 1 || owner[i] !== f) continue; const x = pos[k] - p.x, y = pos[k + 1] - p.y, z = pos[k + 2] - p.z; if (x * x + y * y + z * z > r * r) continue; n++; if (cb) { hitP.fromArray(pos, k); hitV.fromArray(vel, k); cb(i, hitP, hitV, f); } } } return n;
  }
  const pushAt = V(); let pushR = 0, pushS = 0, pushT = 0;
  const shove = (i, p) => { const k = i * 3, x = p.x - pushAt.x, y = p.y - pushAt.y, z = p.z - pushAt.z, l = Math.sqrt(x * x + y * y + z * z) + 1, s = pushS * (1 - .7 * l / pushR) / l; vel[k] += x * s; vel[k + 1] += y * s; vel[k + 2] += z * s; stun[i] = Math.max(stun[i], pushT * (1 - .5 * l / pushR)); chg[i] = 0; wait[i] = -1; };

  // ---------- Drawing: per kind two hull meshes by distance; one pass of lights for every ship, two of ribbons (fewer bends far away). 9 calls at most ----------
  const STRIDE = 13, U = { t: { value: 0 }, sun: { value: SUN }, plated: { value: 0 }, coated: { value: 0 }, px: { value: .002 } };
  function layer(geo, mat, order, index) {
    const buf = new THREE.InstancedInterleavedBuffer(new Float32Array(N * STRIDE), STRIDE, 1); buf.setUsage(THREE.DynamicDrawUsage); const g = new THREE.InstancedBufferGeometry();
    for (const [n, a, s] of geo) g.setAttribute(n, new THREE.BufferAttribute(a, s)); g.setAttribute('iPos', new THREE.InterleavedBufferAttribute(buf, 3, 0)); g.setAttribute('iDir', new THREE.InterleavedBufferAttribute(buf, 3, 3)); g.setAttribute('iUp', new THREE.InterleavedBufferAttribute(buf, 3, 6)); g.setAttribute('iS', new THREE.InterleavedBufferAttribute(buf, 4, 9));
    if (index) g.setIndex(index); g.instanceCount = 0; const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.renderOrder = order; m.matrixAutoUpdate = false; scene.add(m); return { m, g, buf, a: buf.array, n: 0, range: { start: 0, count: 0 } };
  }
  const hullM = new THREE.ShaderMaterial({ vertexShader: HULL_V, fragmentShader: HULL_F, uniforms: U, side: THREE.DoubleSide });
  const lightM = new THREE.ShaderMaterial({ vertexShader: LIGHT_V, fragmentShader: LIGHT_F, uniforms: U, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  const ribM = new THREE.ShaderMaterial({ vertexShader: RIB_V, fragmentShader: RIB_F, uniforms: U, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  const strip = n => { const q = [], ix = []; for (let i = 0; i <= n; i++) { q.push(-1, i / n, 1, i / n); if (i < n) ix.push(2 * i, 2 * i + 1, 2 * i + 3, 2 * i, 2 * i + 3, 2 * i + 2); } return [flat(q), ribM, 5, ix]; };
  const flat = a => [['position', new Float32Array(a.length / 2 * 3), 3], ['q', new Float32Array(a), 2]], size = new THREE.Vector2();
  const nearL = [dartNear, bulNear, sapNear].map(g => layer(g(), hullM, 0)), midL = [dartMid, bulMid, sapMid].map(g => layer(g(), hullM, 0)), lights = layer(flat([-1, -1, 1, -1, 1, 1, -1, -1, 1, 1, -1, 1]), lightM, 6), ribs = layer(...strip(hi ? 10 : 6)), ribsFar = layer(...strip(3));
  const layers = [...nearL, ...midL, lights, ribs, ribsFar], NEAR2 = 3000 ** 2, MID2 = 15000 ** 2, NEAR_MAX = hi ? 420 : 160;
  function put(L, k, ux, uy, uz, c, d, t, w) { const a = L.a; let o = L.n++ * STRIDE; a[o++] = pos[k]; a[o++] = pos[k + 1]; a[o++] = pos[k + 2]; a[o++] = dir[k]; a[o++] = dir[k + 1]; a[o++] = dir[k + 2]; a[o++] = ux; a[o++] = uy; a[o++] = uz; a[o++] = c; a[o++] = d; a[o++] = t; a[o] = w; }
  function ribbon(L, k, c, d, t, w) { const a = L.a; let o = L.n++ * STRIDE; a[o++] = pos[k]; a[o++] = pos[k + 1]; a[o++] = pos[k + 2]; a[o++] = t1[k]; a[o++] = t1[k + 1]; a[o++] = t1[k + 2]; a[o++] = t2[k]; a[o++] = t2[k + 1]; a[o++] = t2[k + 2]; a[o++] = c; a[o++] = d; a[o++] = t; a[o] = w; }
  function draw() { // once a frame, after the camera has moved: it decides what is seen
    for (const L of layers) L.n = 0; let close = 0; const c = camera.position, e = camera.matrixWorld.elements, bx = e[8], by = e[9], bz = e[10];
    renderer.getDrawingBufferSize(size); U.px.value = 2 * Math.tan(camera.fov * Math.PI / 360) / Math.max(size.y, 1) * Math.max(1, size.y / 900); U.t.value = clock % 1000;
    for (let i = 0; i < N; i++) {
      if (!st[i]) continue; const k = i * 3, f = owner[i], dead = st[i] === 2 ? death[i] : 0, K = f ? f.spec : KIND.dart, sub = K.id * 2 + (f && f.subverted > 0 ? Math.min(1, f.subverted) : 0), w = seed[i] * .999 + (f && f.leader === i ? 2 : 0) + (f?.act?.impact ? 4 : 0); let ch = lun[i] > 0 ? .95 : chg[i];
      if (!dead && f && !K.id) { const s = Math.sin(clock * 2.1 - slot[i] / f.slots * 8 + f.phase); if (s > .8) { const p = (s - .8) * 1.5 * f.coord; if (p > ch) ch = p; } } // one pulse of light travelling through all of them
      const x = pos[k] - c.x, y = pos[k + 1] - c.y, z = pos[k + 2] - c.z, d2 = x * x + y * y + z * z, behind = x * bx + y * by + z * bz; if (behind > 700 || dead && d2 < 25600) continue;
      put(lights, k, f ? f.fy.x : 0, f ? f.fy.y : 1, f ? f.fy.z : 0, ch, dead, sub, w); ribbon(d2 < MID2 ? ribs : ribsFar, k, ch, dead, sub, w); const dl = d2 * K.lod; if (dl > MID2) continue;
      const a = f ? f.fy : THREE.Object3D.DEFAULT_UP, g = 1 / 520; put(dl < NEAR2 && close < NEAR_MAX && ++close ? nearL[K.id] : midL[K.id], k, a.x + acc[k] * g, a.y + acc[k + 1] * g, a.z + acc[k + 2] * g, ch, dead, sub, w);
    }
    for (const L of layers) { L.g.instanceCount = L.n; L.m.visible = L.n > 0; L.range.count = L.n * STRIDE; const r = L.buf.updateRanges; if (r) { r.length = 0; r[0] = L.range; } L.buf.needsUpdate = true; }
  }
  const ZERO = V();

  function reset() {
    nFree = 0; for (let i = N - 1; i >= 0; i--) { free[nFree++] = i; st[i] = 0; owner[i] = null; } formations.length = 0; coordOf.clear(); F.aliveCount = F.killed = 0; tokens = 0; F.fireRate = 1; look.pT = look.cT = 0; for (const L of layers) L.g.instanceCount = 0;
  }
  function update(dt, probe) {
    if (!(dt > 0)) return; dt = Math.min(dt, .1); clock += dt; pp.copy(probe.pos); pv.copy(probe.vel || ZERO); pSpeed = pv.length(); tokens = Math.min(F.budget * .3, tokens + F.budget * dt);
    look.plated += (look.pT - look.plated) * Math.min(1, dt * 1.2); look.coated += (look.cT - look.coated) * Math.min(1, dt * 1.2); U.plated.value = look.plated < .01 ? 0 : look.plated; U.coated.value = look.coated;
    let near = 0;
    for (let a = formations.length - 1; a >= 0; a--) { const f = formations[a]; if (f.charging > 0) f.charging -= dt; command(f, dt); steer(f, dt); if (!f.alive) { formations.splice(a, 1); F.onFormationLost(f); continue; } if (fire(f, dt)) near++; }
    inReach = near; F.charging = 0; for (const f of formations) if (f.charging > 0) F.charging++;
    for (let i = 0; i < N; i++) if (st[i] === 2) { const k = i * 3; death[i] += dt / span[i]; if (death[i] >= 1) { st[i] = 0; owner[i] = null; free[nFree++] = i; continue; } pos[k] += vel[k] * dt; pos[k + 1] += vel[k + 1] * dt; pos[k + 2] += vel[k + 2] * dt; trail(k, dt); }
  }

  const nop = () => {};
  const F = {
    formations, aliveCount: 0, killed: 0, capacity: N, charging: 0, reach: 9000, fireRate: 1, budget: 90,
    onFire: nop, onKill: nop, onCharge: nop, onSubFire: nop, onLunge: nop, onLeaderLost: nop, onFormationLost: nop,
    spawn(o) { const f = spawn(o); if (f) F.aliveCount += f.size; return f; }, order, update, sweep, kill, pick, within, reset, draw,
    get(i, p, v) { p?.fromArray(pos, i * 3); v?.fromArray(vel, i * 3); return st[i] === 1; }, isLeader: i => owner[i]?.leader === i, lunging: i => st[i] === 1 && lun[i] > 0, formationOf: i => st[i] === 1 ? owner[i] : null,
    push(p, r, speed, s = 2) { pushAt.copy(p); pushR = r; pushS = speed; pushT = s; return within(p, r, shove); },
    // Everything falls towards p, winding round it. Ships caught cannot steer, and their formation's place goes with them
    pull(p, r, speed, dt) {
      const k1 = 1 - Math.exp(-2.6 * dt); within(p, r, i => { const k = i * 3, x = p.x - pos[k], y = p.y - pos[k + 1], z = p.z - pos[k + 2], l = Math.sqrt(x * x + y * y + z * z) + 1, s = Math.min(speed, l * 1.6) / l * (owner[i]?.act?.spread ? RULES.answer.resist : 1), w = .5 * s; stun[i] = Math.max(stun[i], .3); chg[i] = 0; wait[i] = -1; vel[k] += (x * s + z * w - vel[k]) * k1; vel[k + 1] += (y * s - vel[k + 1]) * k1; vel[k + 2] += (z * s - x * w - vel[k + 2]) * k1; });
      for (const f of formations) if (f.center.distanceTo(p) < r) { f.center.lerp(p, 1 - Math.exp(-.9 * (f.act?.spread ? RULES.answer.resist : 1) * dt)); f.vel.multiplyScalar(Math.exp(-2 * dt)); }
    },
    subvert(f, s) { if (f) { f.subverted = s; f.prey = null; f.foeT = 0; } }, refill, setCoord(region, v) { coordOf.set(region, clamp(v, 0, 1)); },
    setLook({ plated, coated } = {}) { if (plated !== undefined) look.pT = plated ? 1 : 0; if (coated !== undefined) look.cT = coated ? 1 : 0; }, _pos: pos, _vel: vel, _state: st
  };
  reset(); return F;
}
