// Nerve: how afraid each formation is, and what fear makes it do. Numbers are in rules.js (T.nerve).
// steady -> shaken (loose ranks, nervous single shots, recoils from every strike) -> broken: it runs, or it turns round for one last run at you.
// Fear comes only from what a formation could see: its own dead, a strike nearby, a structure going down. Holding the probe gives courage back
// to those who see or hear of it. Whoever ran rallies properly only where somebody commands; alone it stays shaken (then survival.js decides).
import * as THREE from 'three';
import { COL } from './config.js';
import { T } from './rules.js';
const a = new THREE.Vector3(), b = new THREE.Vector3(), clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

export function createNerve(g, k) { // k: { hold } from game.js
  const { F, X, A, H, S } = g, C = T.nerve, dead = new Map(); let running = false, up = 0, last = 0, told = 0;
  const N = { shaken: 0, broke: 0, vows: 0, rallied: 0 };
  const calm = f => { f.nerve ??= 1; f.grit ??= (C.grit[f.kind] || 1) * (.8 + Math.random() * .4); return f; };
  const free = f => f.alive > 3 && !f.cut && !(f.subverted > 0) && !f.vow;
  N.reset = () => { dead.clear(); running = false; up = -1; last = told = 0; N.shaken = N.broke = N.vows = N.rallied = 0; };

  // Every ship lost in a strike is remembered until the probe is through; then everybody who saw it reacts at once
  N.loss = (p, f, kind) => { if (!f || f.subverted > 0) return; const d = dead.get(f) || { n: 0, p: new THREE.Vector3() }; d.n++; d.p.copy(p); dead.set(f, d); };
  function witness() {
    if (!dead.size) return; let n = 0; for (const d of dead.values()) n += d.n; const horror = Math.min(1, n / C.massacre); let recoils = 0;
    for (const f of F.formations) {
      if (!f.alive) continue; calm(f); const own = dead.get(f); let near = 1e9; for (const d of dead.values()) near = Math.min(near, d.p.distanceTo(f.center));
      frighten(f, (own ? C.own * own.n / Math.max(1, own.n + f.alive) : 0) + (near < C.sight ? C.seen * horror * (1 - near / C.sight) : 0));
      if (free(f) && !f.fled && f.nerve < C.shaken && f.center.distanceTo(g.pos) < C.recoilFrom) { recoil(f); recoils++; }
    }
    dead.clear(); if (recoils > 1) g.radio('flinch', 50);
  }
  const frighten = (f, n) => { calm(f); f.nerve = clamp(f.nerve - n / f.grit, 0, 1); };
  N.frighten = frighten;
  const release = f => { f.busy = 0; f.engaged = f.shell = f.flank = f.solo = false; };
  const away = (f, d) => a.copy(f.center).sub(f.eye?.p || g.pos).normalize().addScaledVector(b.copy(f.center).normalize(), .6).normalize().multiplyScalar(d).add(f.center);

  function recoil(f) { release(f); f.recoil = C.recoilTime; F.order(f, 'hold', { at: away(f, C.recoil), face: b.copy(g.pos).sub(f.center), shape: f.kind === 'bulwark' ? undefined : 'swarm' }); }
  function snap(f) { // the moment it breaks
    release(f); f.recoil = 0; f.plan = ''; N.broke++; if (g.has('feast')) { g.energy = Math.min(T.energy, g.energy + T.feastEnergy); g.contain = Math.max(0, g.contain - T.feastFree); }
    if (f.sees !== false && F.formations.reduce((n, o) => n + (o.alive && o.vow ? 1 : 0), 0) < C.vowMax && Math.random() < (g.stage === 3 ? C.vowLast : C.vow)) return vow(f); // only at something it can see, and never many at once
    f.fled = C.run; F.order(f, 'scatter', { at: away(f, C.flee) }); g.radio('broke', 40);
    if (f.center.distanceTo(g.pos) < 20000 && g.time - told > C.quiet) { told = g.time; H.say('A formation breaks and runs', 2, 'good'); }
  }
  function vow(f) { f.vow = true; f.fled = 0; f.nerve = 1; N.vows++; F.order(f, 'strike', {}); f.state = 'run'; f.run = b.copy(g.pos).sub(f.center).normalize().clone(); f.sT = 0; g.radio('vow', 35, true); H.say('A formation turns for a last run at you. Cut it down first.', 3, 'danger'); }
  function lastRun(f, dt) { // it does not shoot and does not turn away. Close enough, it blows itself up around the probe
    if (f.alive < 4) { f.vow = false; f.nerve = 0; return; }
    if (f.state === 'break' || f.state === 'gather') { f.state = 'run'; f.sT = 0; }
    if (g.strike.run || g.hidden > 0) return; let n = 0; F.within(g.pos, C.vowReach, (i, p, v, o) => { if ((o || F.formationOf(i)) === f) n++; }); if (n < 3) return;
    let m = 0; F.within(g.pos, C.vowReach * 2, (i, p, v, o) => { if ((o || F.formationOf(i)) === f && m++ < 40) F.kill(i, null, 'wave'); });
    X.shock(g.pos, 1500, .9, COL.danger); A.play('explode', { k: 5 }); g.shake = Math.max(g.shake, .7); k.hold(C.vowHold); H.say('They blew themselves up to hold you', 2.4, 'danger'); f.vow = false; f.nerve = 0; if (f.alive > 3) { f.fled = C.run; F.order(f, 'scatter', { at: away(f, C.flee) }); }
  }
  function rally(f) { f.fled = 0; f.nerve = f.linked === false ? C.alone : C.rallied; N.rallied++; f.last = false; g.net.back(f); }

  N.update = dt => {
    if (g.stage === 0) return;
    if (g.strike.run) running = true; else if (running || dead.size) { running = false; witness(); }
    let n = 0; for (const e of S.all) if (e.alive && e.type !== 'tap') n++;               // a structure went down: everyone sees that light
    if (n < up) for (const f of F.formations) if (f.alive) frighten(f, C.fall * (up - n)); up = n;
    if (g.stage === 3 && last < 3) { let back = 0; for (const f of F.formations) if (f.fled > 0 && free(f)) { rally(f); back++; } if (back) g.radio('return', 0, true); } last = g.stage; // whoever ran comes back for the last stand
    const hope = g.contain > C.hopeAt ? C.hope : 0; N.shaken = 0;
    for (const f of F.formations) {
      if (!f.alive) continue; calm(f); if (f.vow && f.subverted > 0) f.vow = false; if (f.vow) { lastRun(f, dt); continue; } // turned: it no longer wants to die for them
      f.nerve = Math.min(1, f.nerve + ((f.linked !== false || f.sees ? hope : 0) + C.mend * (.3 + .7 * f.coord)) * dt); if (f.nerve < C.shaken) N.shaken++;
      if (!free(f) || g.ig.phase === 'escape') continue;
      if (f.fled > 0) { if ((f.fled -= dt) <= 0) rally(f); continue; }
      if (f.nerve < C.broken) { snap(f); continue; }
      if (f.recoil > 0 && (f.recoil -= dt) <= 0) { f.recoil = 0; f.last = false; g.net.back(f); }
    }
  };
  N.afraid = f => f.fled > 0 || f.vow || f.recoil > 0;
  N.away = f => N.afraid(f) || !!f.plan && f.plan !== 'protect'; // the network cannot give these orders
  N.name = f => f.vow ? 'Last run' : f.fled > 0 ? 'Fleeing' : g.survival.name(f) || ((f.nerve ?? 1) < C.shaken ? 'Shaken formation' : '');
  return N;
}
