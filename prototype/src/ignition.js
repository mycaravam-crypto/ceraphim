// Core Ignition, the first way to end a world. A seed driven down a core tap burns towards the core; crews come to quench it.
// idle -> burning -> gone (cannot be stopped) -> the finale in main.js. Losing every seed lets the core cool and leads back to idle.
import * as THREE from 'three';
import { COL, calm } from './config.js';
import { T } from './rules.js';
const V = () => new THREE.Vector3(), a = V(), b = V(), up = V(), M = new THREE.Matrix4(), clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

export function createIgnition(g) { // g: the game object, see game.js
  const { S, F, X, P, A, H, I } = g, C = T.ignite;
  const sites = S.taps.map((tap, i) => ({ tap, i, lit: false, choke: 0, reach: 0, crew: null, working: false, cd: 0 }));
  const live = () => sites.filter(s => s.lit), siteOf = tap => sites[tap.index];
  const N = { state: 'idle', depth: 0, seeds: 0, sites, first: null, crewT: 0, beatT: 0, goneT: 0, half: false };
  const free = s => { const f = s.crew; s.crew = null; s.working = false; X.beam('q' + s.i, null); if (f) { f.crew = false; f.last = false; f.busy = 0; } };

  N.reset = () => { for (const s of sites) { free(s); s.lit = false; s.choke = s.reach = s.cd = 0; } Object.assign(N, { state: 'idle', depth: 0, seeds: 0, first: null, crewT: 0, beatT: 0, goneT: 0, half: false }); show(); };

  // ---------- Your side ----------
  // Called when the probe goes into an open tap fast enough
  N.strike = tap => {
    if (N.state === 'gone') return rebound(tap, .9);
    const s = siteOf(tap), fresh = !s.lit; if (s.cd > 0 && !fresh) return rebound(tap, 0); s.cd = 2;
    X.explosion(tap.pos, 12, { color: COL.magma, ring: true, debris: true }); A.play('seed'); g.shake = 1; g.energy = T.energy; g.starved = false; g.contain = Math.max(0, g.contain - 25);
    if (fresh) {
      s.lit = true; s.choke = 0; N.seeds++; N.first ||= tap; g.net.see('impact', .1);
      if (N.state === 'idle') { N.state = 'burning'; N.crewT = C.firstCrew; H.title('Core ignition', 'The seed is burning down. Keep the crews off it.', 4); g.radio('seed', 0, true); }
      else H.title('Second front', 'More seeds burn faster', 3);
    } else { s.choke = Math.max(0, s.choke - C.restrike); H.say('Seed driven deeper', 1.8, 'good'); }
    rebound(tap, fresh ? 1.9 : .8);
  };
  // Out of the shaft again, fast and low, already looking where it is going
  function rebound(tap, look) {
    up.copy(tap.pos).normalize(); const v = g.vel.length(); a.copy(g.vel).addScaledVector(up, -g.vel.dot(up)); if (a.length() < v * .05) a.copy(g.up).addScaledVector(up, -g.up.dot(up)); if (a.lengthSq() < 1e-6) a.set(up.z, 0, -up.x);
    a.normalize().multiplyScalar(.7).addScaledVector(up, .72).normalize(); g.pos.copy(tap.pos).addScaledVector(up, 2800); g.old.copy(g.pos); g.vel.copy(a).multiplyScalar(Math.max(v * .75, 4500)); g.acc.set(0, 0, 0);
    g.quat.setFromRotationMatrix(M.lookAt(g.pos, b.copy(g.pos).add(a), up)); I.dx = I.dy = 0; if (look && !calm) g.cam = { t: 0, life: look, p: tap.pos.clone(), dir: a.clone(), side: b.crossVectors(a, up).normalize().clone(), size: 12 };
  }

  // ---------- Their side ----------
  function sendCrew() {
    const s = live().filter(x => !x.crew && x.cd <= 0).sort((x, y) => x.choke - y.choke)[0]; if (!s) return;
    let f = null, m = C.crewFrom; for (const x of F.formations) { if (x.crew || x.subverted > 0 || x.alive < g.unit * .5) continue; const d = x.center.distanceTo(s.tap.pos); if (d < m) { m = d; f = x; } }
    up.copy(s.tap.pos).normalize(); if (!f) { a.randomDirection().addScaledVector(up, -a.dot(up)).normalize().multiplyScalar(6500).addScaledVector(up, 5000).add(s.tap.pos); f = F.spawn({ n: g.unit, at: a.clone(), kind: N.seeds > 1 && Math.random() < .5 ? 'bulwark' : 'dart', shape: 'swarm', tag: 'crew', order: 'hold', r: 800 }); }
    if (!f) return; Object.assign(f, { crew: true, shell: false, engaged: false, busy: 0, need: Math.max(4, Math.floor(f.alive * C.crewBreak)) }); s.crew = f;
    F.order(f, 'wall', { at: s.tap.pos.clone().addScaledVector(up, 1900), normal: up.clone(), r: 800 }); g.radio('crew', 25);
  }
  function crews(dt) {
    if ((N.crewT -= dt) <= 0) { N.crewT = C.crewGap / (1 + .12 * (g.save.level - 1)); sendCrew(); }
    for (const s of sites) {
      const f = s.crew; if (!f) { s.choke = Math.max(0, s.choke - C.recover * dt); continue; }
      if (f.alive < f.need || f.subverted > 0) { free(s); if (s.lit) { g.contain = Math.max(0, g.contain - C.relief); g.energy = Math.min(T.energy, g.energy + C.refund); H.say('Quench crew broken. It burns again.', 2, 'good'); A.play('tetherBreak'); } continue; }
      s.working = s.lit && f.center.distanceTo(s.tap.pos) < C.crewReach; if (!s.working) { X.beam('q' + s.i, null); continue; }
      if (s.choke === 0) { H.say(`Crews are quenching tap ${s.i + 1}`, 2.4, 'danger'); A.play('quench', { dist: s.tap.pos.distanceTo(g.pos) }); }
      s.choke += dt / C.chokeTime; X.beam('q' + s.i, { from: f.center, to: s.tap.pos, width: 90 + 60 * s.choke, color: COL.ice, alpha: .35 + .5 * s.choke });
      if (s.choke >= 1) { s.lit = false; s.choke = 0; free(s); X.explosion(s.tap.pos, 7, { color: COL.ice, ring: true }); A.play('no'); H.say(live().length ? 'Seed quenched. The others still burn.' : 'Seed quenched. The core is cooling: strike again.', 3.2, 'danger'); g.radio('snuffed', 20, true); }
    }
  }

  // ---------- The reaction ----------
  function commit() {
    N.state = 'gone'; N.depth = 1; N.goneT = C.goneTime; for (const s of sites) free(s); P.groundLights(1); A.play('ignite'); g.shake = 1; X.shock(g.pos, 5000, 1.6, COL.magma);
    H.title('Past stopping', 'Hespera is burning from the inside', 5); g.radio('gone', 0, true); for (const f of F.formations) F.order(f, 'scatter', {});
  }
  const show = () => P.burn?.(sites.map(s => ({ dir: s.tap.pos, reach: s.reach })), N.depth);
  N.update = dt => {
    for (const s of sites) { s.cd -= dt; s.tap.imp -= dt; }
    if (N.state === 'idle') return;
    if (N.state === 'gone') { g.shake = Math.max(g.shake, .25 + .45 * (1 - N.goneT / C.goneTime)); for (const s of sites) s.reach += dt * .3; if ((N.goneT -= dt) <= 0) { g.tap = N.first; g.entry = g.tap.pos.clone().normalize(); g.end = 'won'; } }
    else {
      crews(dt); let n = 0, k = 0; for (const s of sites) if (s.lit) { n++; if (!s.working) k += s.tap.det === 3 ? C.surveyed : 1; }
      N.depth = clamp(N.depth + (k ? k * C.rate * (1 - C.share * (n - 1)) : n ? 0 : -C.cool) * dt, 0, 1); if (!n && !N.depth) N.state = 'idle';
      for (const s of sites) { const to = s.lit ? .25 + 1.35 * N.depth : 0; s.reach += clamp(to - s.reach, -dt * .12, dt * .3); }
      if (N.depth > .5 && !N.half) { N.half = true; P.groundLights(.6); g.radio('half', 0, true); }
      if (N.depth >= 1) commit();
    }
    if ((N.beatT -= dt) <= 0) { N.beatT = 1.7 - 1.2 * N.depth; A.play('beat', { k: .3 + N.depth }); } show();
  };

  // ---------- What the rest of the game asks ----------
  N.goal = () => { if (N.state !== 'burning') return null; const near = l => l.length ? l.reduce((x, y) => x.tap.pos.distanceTo(g.pos) < y.tap.pos.distanceTo(g.pos) ? x : y).tap : null; const w = sites.filter(s => s.lit && s.working).sort((x, y) => y.choke - x.choke)[0]; return w ? w.tap : near(sites.filter(s => !s.lit)) || near(live().filter(s => s.crew)) || near(sites); };
  N.info = tap => { const s = siteOf(tap); return !s.lit ? '' : s.working ? `Being quenched, ${Math.round(s.choke * 100)}%` : 'Seed burning'; };
  N.alarm = tap => siteOf(tap).working;
  N.objective = () => {
    if (N.state === 'gone') return ['Get clear', 'Nothing can stop it now'];
    const w = sites.find(s => s.working), n = live().length; if (w) return [`Break the crew at tap ${w.i + 1}`, 'Ram them, or pulse close by'];
    if (!n) return ['Seed a core tap again', 'The core is cooling']; return ['Protect the seed' + (n > 1 ? 's' : ''), n < 3 ? 'Another tap burns faster' : 'All taps burn'];
  };
  return N;
}
