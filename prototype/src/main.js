// Boot, screens, camera direction and the frame loop.
import * as THREE from 'three';
import { createTree } from './treeview.js';
import { apply } from './tree.js';
import { WORLD, SUN, QUALITY, COL, calm } from './config.js';
import { LINES, COUNTERS, POWERS, T, tnt, opt, storeOpt } from './rules.js';
import { createPlanet } from './planet.js';
import { createStructures } from './structures.js';
import { createFleet } from './fleet.js';
import { createFx } from './fx.js';
import { createProbe } from './probe.js';
import { createPerf } from './perf.js';
import { createPost } from './post.js';
import { createAudio } from './audio.js';
import { createHud } from './hud.js';
import { createInput } from './input.js';
import { createGame } from './game.js';
import { gateOpen } from './ignition.js';

const $ = id => document.getElementById(id), V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), ease = x => x * x * (3 - 2 * x);
const nextFrame = () => new Promise(r => { const t = setTimeout(r, 120); requestAnimationFrame(() => { clearTimeout(t); setTimeout(r, 0); }); });
let state = 'boot';

async function boot() {
  const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' }); renderer.toneMapping = THREE.ACESFilmicToneMapping;
  $('view').appendChild(renderer.domElement);
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(66, 1, 6, 900000);
  const sun = new THREE.DirectionalLight(0xfff0dc, 3.2); sun.position.copy(SUN); scene.add(sun, new THREE.HemisphereLight(0x5f8fb4, 0x120c0a, .45));
  const perf = createPerf(renderer), ctx = { scene, camera, renderer, perf, q: opt.low ? QUALITY.low : QUALITY.high, touch: matchMedia('(pointer:coarse)').matches };
  const H = createHud(ctx); H.show('boot'); await nextFrame();
  const P = createPlanet(ctx); await nextFrame();
  P.prepare(); await nextFrame();
  const S = createStructures(ctx); await nextFrame();
  const F = createFleet(ctx), X = createFx(ctx), probe = createProbe(ctx), post = createPost(ctx), A = createAudio(); await nextFrame();
  const I = createInput({ playing: () => state === 'play', onTouch: on => H.setTouch(on), onAct: act }); H.setTouch(I.touch);
  const g = createGame(ctx, { P, S, F, X, post, A, H, I, probe });

  // ---------- Settings ----------
  for (const [id, k] of [['oAssist', 'assist'], ['oChase', 'chase'], ['oInv', 'inv'], ['oSnd', 'snd'], ['oSens', 'sens'], ['oLow', 'low']]) {
    const e = $(id), box = e.type === 'checkbox'; if (box) e.checked = opt[k]; else e.value = opt[k];
    e.addEventListener('input', () => { opt[k] = box ? e.checked : +e.value; storeOpt(); if (k === 'snd') A.enabled = opt.snd; if (k === 'low') location.reload(); });
  }
  A.enabled = opt.snd;
  let W = 1, Hh = 1, maxPR = Math.min(devicePixelRatio || 1, opt.low ? 1.5 : 2), pr = Math.min(maxPR, 1.5);
  function layout() { W = innerWidth; Hh = innerHeight; camera.aspect = W / Hh; camera.updateProjectionMatrix(); renderer.setPixelRatio(pr); renderer.setSize(W, Hh, false); post.setSize(W, Hh, pr); }
  addEventListener('resize', layout);

  // ---------- Screens ----------
  function show(s) { state = s; H.show(s === 'over' ? 'end' : s); if (s !== 'play') { I.release(); g.strike.cancel(); } }
  function play() { A.unlock(); A.resume(); show('play'); I.lock(); last = performance.now(); }
  function start() { cine = null; post.dim = 0; document.body.classList.toggle('axiom', g.world === 'axiom'); for (const b of document.querySelectorAll('.swap')) b.textContent = g.world === 'axiom' ? 'Go to Hespera' : 'Trial: the Axiom'; g.reset(); play(); }
  const go = world => { g.world = world; start(); }, OTHER = { axiom: 'hespera', hespera: 'axiom' }; g.world = 'hespera';
  function pause() { if (state !== 'play') return; H.points(g.save.points); H.memory(g.net.rows()); show('pause'); A.suspend(); }
  const tree = createTree(id => { g.evolve(id); openEvo(); }, () => { g.devolve(); openEvo(); }), openEvo = () => tree.show(g.save);
  // The tree opens from the battle, the pause menu and the results, and closes to where it was opened
  let from = 'play'; const evolve = () => { from = state; show('evolve'); openEvo(); }, back = () => { if (from === 'play') return play(); H.points(g.save.points); show(from === 'end' ? 'over' : from); if (from === 'end') state = 'end'; };
  function act(a) {
    if (a === 'hidden' || a === 'blur') { if (state === 'play') pause(); if (a === 'hidden') A.suspend(); return; }
    if (a === 'escape' || a === 'pause') { if (state === 'play') pause(); else if (state === 'evolve') back(); else if (state === 'pause' && a === 'pause') play(); return; }
    if (a === 'evolve') { if (state === 'evolve') back(); else if (['play', 'pause', 'end'].includes(state)) evolve(); return; }
    if (a === 'skip' || a === 'tap') { if (state === 'evolve' && a === 'skip') return; if (state === 'cine' && cine && cine.t > (cine.won ? cine.t0 + 7 : 2)) finish(); return; }
    if (a === 'chase') { opt.chase = !opt.chase; $('oChase').checked = opt.chase; storeOpt(); return; }
    if (state === 'play') g.act(a);
  }
  $('start').addEventListener('click', () => go('hespera')); $('axiom').addEventListener('click', () => go('axiom')); for (const b of document.querySelectorAll('.swap')) b.addEventListener('click', () => go(OTHER[g.world])); $('restart').addEventListener('click', start); $('next').addEventListener('click', start);
  $('resume').addEventListener('click', play); $('pause').addEventListener('click', pause); for (const b of ['evolve', 'menuEvo', 'endEvo']) $(b).addEventListener('click', evolve); $('evoClose').addEventListener('click', back);
  let wipeT = 0; const wipeL = $('wipe').textContent; $('wipe').addEventListener('click', () => { if (performance.now() - wipeT > 4000) { wipeT = performance.now(); $('wipe').textContent = 'Press again to erase everything'; setTimeout(() => { $('wipe').textContent = wipeL; }, 4000); return; } g.wipe(); $('wipe').textContent = wipeL; start(); });
  if (document.fullscreenEnabled) { $('full').hidden = false; $('full').addEventListener('click', () => { (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen())?.catch?.(() => {}); }); } else $('full').hidden = true;
  renderer.domElement.addEventListener('webglcontextlost', e => { e.preventDefault(); H.fail('Graphics were reset. Reload the page.'); });

  // ---------- The end of a run ----------
  let cine = null; const c1 = V(), c2 = V(), c3 = V(), c4 = V(), cq = new THREE.Quaternion(), UP = V(0, 1, 0);
  function begin(won) {
    cine = { won, t: 0, t0: 0, done: {} }; g.ig.leave(); show('cine'); H.cine(''); for (let i = 0; i < 6; i++) X.beam('t' + i, null); X.beam('lance', null); for (const c of g.clouds) X.cloud(c.id, null); X.mine.clear();
    if (!won) { A.play('contained'); return; } if (g.world === 'axiom') { g.strike.abort(); return; }
    // The breakup is already running; the finale takes over its clock
    cine.exit = g.entry.clone(); cine.side = c1.crossVectors(cine.exit, Math.abs(cine.exit.y) > .9 ? c2.set(1, 0, 0) : UP).normalize().clone(); cine.t = cine.t0 = P.breakupT; P.rate = 1; post.dim = 0; post.flash(calm ? .3 : .7); X.reset(); X.foe.clear(); probe.setChase(true);
    for (const f of F.formations) F.order(f, 'scatter', {});
  }
  const once = (k, at, fn) => { if (cine.t >= at && !cine.done[k]) { cine.done[k] = 1; fn(); } };
  function direct(dt) {
    const c = cine; c.t += dt; const t = c.t;
    if (c.won && g.world === 'axiom') { // seen from the edge it is nothing, a line. Then the view climbs, and there is the whole world, as a picture
      const x = g.axiom, n = P.flat.n, tall = W < Hh; if (!c.look) { P.flat.t = Math.min(P.flat.t, 10); c.up = c1.copy(n).multiplyScalar(n.dot(SUN) < 0 ? -1 : 1).clone(); c1.copy(g.pos).addScaledVector(n, -g.pos.dot(n)); if (c1.length() < 2000) c1.copy(x.foils[0].from); c.look = c1.addScaledVector(n, -c1.dot(n)).normalize().clone(); } // right above the middle there is no side to look from: take a corner's
      const k = ease(clamp((t - 3) / 15, 0, 1)), el = .13 + k * (tall ? 1.15 : .92), far = (tall ? 250000 : 170000) + k * (tall ? 360000 : 300000); camera.up.copy(c.up); camera.fov = tall ? 62 : 50; c1.copy(c.look).applyAxisAngle(c.up, t * .018).multiplyScalar(Math.cos(el)).addScaledVector(c.up, Math.sin(el)); camera.position.copy(c1).multiplyScalar(far); camera.lookAt(0, 0, 0); camera.rotateX(-.05 * k); camera.updateMatrixWorld();
      c3.set(1, 0, 0).applyQuaternion(camera.quaternion); c4.set(0, 1, 0).applyQuaternion(camera.quaternion); g.pos.copy(camera.position).addScaledVector(c1, x.caught ? 400 : -28).addScaledVector(c3, tall ? 3 : 9).addScaledVector(c4, tall ? -11 : -7.5); g.vel.set(0, 0, 0); probe.setChase(true);
      once('w', 12, () => H.cine('Nothing is missing')); once('w2', 16.5, () => H.cine(x.caught ? 'Not even you' : 'Only the depth')); once('w3', 21, () => H.cine(null)); if (t > 25 && !c.held) finish(); return;
    }
    if (!c.won) { // held: the whole lattice closes, and the light goes out
      g.vel.multiplyScalar(Math.exp(-2 * dt)); g.pos.addScaledVector(g.vel, dt); post.dim = clamp((t - 2.6) / 1.6, 0, .92); X.foe.clear();
      for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283; X.beam('t' + i, { from: c1.copy(g.pos).addScaledVector(g.right, Math.cos(a) * 3000).addScaledVector(g.up, Math.sin(a) * 3000).addScaledVector(g.fwd, 1400 * (i % 2 ? 1 : -.4)).clone(), to: g.pos.clone(), width: 3, color: COL.amber, alpha: .8 }); }
      const an = .5 + t * .1; camera.position.copy(g.pos).addScaledVector(g.fwd, -26 * Math.cos(an)).addScaledVector(g.right, 26 * Math.sin(an)).addScaledVector(g.up, 5); camera.up.copy(g.up); camera.lookAt(g.pos); camera.fov = 58; probe.setChase(true);
      once('a', .4, () => H.cine(g.sealed3 ? 'Every shaft is closed' : 'Contained')); once('b', 1.4, () => g.world === 'axiom' || H.radio(...(g.sealed3 ? LINES.buried : ['Lattice Control', 'We have it. We have it. Do not let go.']), 4)); if (t > 5) finish(); return;
    }
    const k = Math.max(0, t - 2.2); post.dim = 0;
    once('ring', 9.5, () => S.ring.collapse()); S.all.forEach((e, i) => { if (e.alive && e.type !== 'tap') once('e' + i, 8.5 + i * 1.1, () => { e.destroy(c1.copy(e.pos).normalize().clone()); X.explosion(e.pos, 9, { ring: true, debris: true }); }); });
    once('r3', 13, () => H.radio(...LINES.end3, 3.4)); once('c1', 21, () => H.cine('Hespera')); once('c2', 25, () => H.cine('Population at arrival: 6.2 billion')); once('c3', 32, () => H.cine(null));
    // The droplet leaves, unhurried, and the world comes apart behind it
    const far = WORLD.planetR * (1.6 + 4.2 * ease(clamp(k / 34, 0, 1))) + k * 300; c1.copy(c.exit).addScaledVector(c.side, .16 + k * .006).addScaledVector(UP, .1).normalize(); g.pos.copy(c1).multiplyScalar(far); g.vel.copy(c1).multiplyScalar(3600);
    camera.up.copy(UP); if (Math.abs(c1.y) > .9) camera.up.copy(c.side); camera.position.copy(g.pos).addScaledVector(c1, 24); camera.lookAt(c2.copy(c1).multiplyScalar(-WORLD.planetR * .2)); camera.fov = W < Hh ? 72 : 52;
    camera.updateMatrixWorld(); c3.set(1, 0, 0).applyQuaternion(camera.quaternion); c4.set(0, 1, 0).applyQuaternion(camera.quaternion); g.pos.addScaledVector(c3, (W < Hh ? 1.5 : 6.2) + Math.sin(k * .2) * .6).addScaledVector(c4, W < Hh ? -7.5 : -4.6);
    g.quat.setFromRotationMatrix(new THREE.Matrix4().lookAt(c2.set(0, 0, 0), c1, camera.up)); g.quat.multiply(cq.setFromAxisAngle(c2.set(0, 1, 0), -1.02)); if (t > 44) finish();
  }
  const mm = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
  function finish() {
    const won = cine.won, s = g.stats, x = g.axiom;
    if (g.world === 'axiom') { // a trial: it neither pays points nor changes what Hespera knows
      H.cine(null); post.dim = won ? .68 : .85; cine.held = true; H.results({ won, title: won ? x.caught ? 'In the picture' : 'The Axiom is flat' : 'Contained', text: won ? x.caught ? 'The planet fell into the foil, and you were too close. You are in there somewhere.' : 'It hid behind walls. You turned its planet into one.' : 'The figure closed and did not open again.', rows: [['Time', mm(g.time)], ['Wounds in the heart', `${x.heart.wounds.length} of ${x.heart.max}`], ['Corners broken', String(x.broken)], won ? ['The foil', x.caught ? 'caught you' : 'got clear'] : ['Planes hung', String(x.hung)]], more: [['Longest strike', String(g.strike.best)], ['Turned away', String(x.turned)], ['Top speed', `${Math.round(s.topV).toLocaleString('en-US')} m/s`]], next: 'Again' });
      H.points(g.save.points); show('end'); return;
    }
    const hit = tnt(s.topHit), used = [...new Set(g.net.used)], n = v => Math.round(v).toLocaleString('en-US'); post.dim = won ? .35 : .85; H.cine(null); g.finish(won); cine.held = true;
    H.results({ won, title: won ? 'Hespera is gone' : g.sealed3 ? 'No way in' : 'Contained', text: used.length ? `The Compact answered with ${used.join(', ').toLowerCase()}. ${won ? 'Someone was listening. Your next approach starts against half of what they learned.' : 'It keeps half of what it learned about you.'}` : won ? 'It ended before they understood what you were.' : 'You never let them learn anything. Take more room next time.',
      rows: [['Time', mm(g.time)], ['Ships destroyed', n(s.ships)], ['Structures destroyed', n(s.objects)], ['Top speed', `${n(s.topV)} m/s`]],
      more: [['Fastest win', g.save.best ? mm(g.save.best) : 'none yet'], ['Ignition', won ? g.ig.clear ? 'got clear' : 'caught' : g.ig.k > .01 ? `${Math.round(g.ig.k * 100)}% grown` : 'not planted'], ['Most ships in one pass', n(Math.max(s.bestPass, s.pass))], ['Warships', n(s.warships)], ['Most warships in one strike', n(g.navy.best)], ['Longest strike', n(g.strike.best)], ['Longest chain', n(s.bestChain)], ['Hardest impact', `${hit < 10 ? hit.toFixed(1) : n(hit)} t of TNT`], ['Shots that missed', n(s.missed)]], next: won ? `Again, threat level ${g.save.level}` : 'Arrive again' });
    H.points(g.save.points); show('end');
  }

  // ---------- Camera ----------
  let fovK = 0, t0 = 0; const shot = V();
  function view(dt, t) {
    camera.up.set(0, 1, 0);
    if (state === 'boot' || state === 'intro') { // poster: the droplet, and the world it came for
      const tall = W < Hh, d = shot.copy(WORLD.start).normalize(), s = Math.sin(t * .13) * .06; camera.position.copy(WORLD.start); camera.lookAt(0, tall ? -14000 : -6000, 0); camera.fov = tall ? 62 : 44; camera.updateMatrixWorld(); c3.set(1, 0, 0).applyQuaternion(camera.quaternion); c4.set(0, 1, 0).applyQuaternion(camera.quaternion);
      g.pos.copy(camera.position).addScaledVector(d, -17).addScaledVector(c3, tall ? 0 : -1.4).addScaledVector(c4, (tall ? 5 : 3.5) + s * 3); if (!tall) { camera.rotateY(.3); camera.rotateX(-.02); }
      g.quat.copy(camera.quaternion).multiply(cq.setFromEuler(new THREE.Euler(.06 + s, .95 + s, .1))); probe.setChase(true); g.vel.set(0, 0, 0); return;
    }
    g.shake = Math.max(0, g.shake - dt * 1.8); fovK += ((g.boosting ? 1 : g.strike.focus ? -.35 : 0) - fovK) * Math.min(1, dt * (g.strike.focus || g.strike.run ? 9 : 3.5)); post.warp = calm ? 0 : Math.max(0, fovK) * clamp(g.vel.length() / (g.ig.inside ? 4200 : 9000), 0, 1);
    const ic = g.ig.cam; if (ic) { probe.setChase(true); camera.position.copy(ic.pos); camera.up.copy(ic.up); camera.lookAt(ic.look); camera.fov = W < Hh ? 74 : 56; return; }
    if (g.strike.wake?.shot) { const o = g.strike.wake.shot; probe.setChase(true); camera.position.copy(o.pos).addScaledVector(c1.copy(o.look).sub(o.pos).normalize(), g.strike.wake.t * 60); camera.lookAt(o.look); camera.fov = W < Hh ? 82 : 58; return; } // warships: from the side, hull after hull
    if (g.strike.wake) { probe.setChase(true); camera.quaternion.copy(g.quat); camera.position.copy(g.pos).addScaledVector(g.fwd, -27).addScaledVector(g.up, 3.6); camera.fov = W < Hh ? 78 : 60; return; } // in front of the droplet, the wake burning behind it
    const kc = g.cam; if (kc && state === 'play' && !g.strike.run) { // a second outside: how small it is, and what it just did
      if ((kc.t += dt) > kc.life || g.end) { g.cam = null; } else { const r = kc.size; probe.setChase(true); camera.position.copy(g.pos).addScaledVector(kc.dir, 34).addScaledVector(kc.side, 13 - kc.t * 3).addScaledVector(UP, 5); camera.lookAt(c1.copy(kc.p).lerp(g.pos, .15)); camera.fov = 62; return; }
    }
    const out = opt.chase || g.ig.inside; probe.setChase(out); camera.position.copy(g.pos); if (out) camera.position.addScaledVector(g.fwd, -25 - fovK * 9).addScaledVector(g.up, 6.4);
    camera.quaternion.copy(g.quat); if (!calm) { const s = g.shake * g.shake * .02; camera.rotateX(Math.sin(t * 71) * s); camera.rotateY(Math.sin(t * 57 + 1) * s); camera.rotateZ(g.bank * (opt.chase ? .04 : .11 + fovK * .1)); }
    camera.fov = (W < Hh ? 80 : 68) + (calm ? 0 : fovK * 18);
  }

  // ---------- What the HUD sees ----------
  const v3 = V(), scr = { x: 0, y: 0, z: 0, k: 1, on: false, ang: 0 }, list = [], pool = new Map();
  function project(p) { v3.copy(p).applyMatrix4(camera.matrixWorldInverse); const k = Hh / 2 / Math.tan(camera.fov * Math.PI / 360); scr.k = k; scr.z = -v3.z; const z = Math.max(1, scr.z); scr.x = W / 2 + v3.x / z * k; scr.y = Hh / 2 - v3.y / z * k; scr.on = scr.z > 1 && scr.x > 16 && scr.x < W - 16 && scr.y > 16 && scr.y < Hh - 16; scr.ang = Math.atan2(-v3.y, v3.x); }
  const item = key => { let o = pool.get(key); if (!o) pool.set(key, o = { key }); list.push(o); return o; };
  const fill = (o, p, r) => { project(p); o.x = scr.x; o.y = scr.y; o.on = scr.on; o.ang = scr.ang; o.dist = p.distanceTo(g.pos); o.size = clamp(r * 2 / Math.max(1, scr.z) * scr.k, 14, 260); };
  const snap = { cooldowns: {}, reticle: {}, targets: list, anchors: [0, 0, 0, 0], relays: [0, 0, 0] }, pro = { x: 0, y: 0 }, planetV = V(), chainS = { n: 0, t: 0, bonus: 0 }, planS = { t: 1, max: 0, pts: [], offer: [], note: '', why: '', name: '', cost: 0, free: false, powers: { slip: 0, mass: 0, well: 0, turn: 0 } };
  function hudFrame(dt) {
    list.length = 0; const goal = g.stage > 0 ? g.lead() : null, scout = g.survey(), s = snap, ig = g.ig, ripe = g.ripe(), under = ig.inside;
    s.ignite = ig.phase === 'hold' ? { v: ig.k, w: ig.shaft, cut: ig.cutting } : ig.phase === 'escape' ? { v: 1, left: Math.max(0, ig.left) } : ig.phase === 'dive' ? { depth: clamp(ig.s / ig.def.depth, 0, 1) } : null;
    for (const e of under ? [] : g.targets()) {
      const d = e.pos.distanceTo(g.pos), main = e === goal; if (e.type === 'tap' && (g.sealed(e) && !main && g.sel !== e || g.hiddenByPlanet(e.pos, d))) continue; if ((e.type === 'warden') && !main && d > 30000 && e !== g.sel) continue; if (e.ship && d > 24000 && e !== g.sel && e !== g.scanE) continue; if (e.type === 'relay' && d > 90000 && !main && e !== g.sel) continue;
      const o = item(e.type + e.index); fill(o, e.det === 3 && e.weak?.[0] && e === g.sel ? e.weak.reduce((x, y) => x.distanceTo(g.pos) < y.distanceTo(g.pos) ? x : y) : e.pos, e.r); if (!o.on && !main && e !== g.sel && !(e.type === 'warden' && e.tether)) { list.pop(); continue; }
      o.kind = e.type; o.name = e.name; o.det = e.det; o.focus = e === g.sel || e === g.scanE; o.hp = e.hp / e.max; o.linked = !!e.linked; o.primary = main; if (e.type === 'corner' && e !== g.sel) { list.pop(); continue; } o.threat = !!e.tether || e.ship && e.charge > 0 || e === S.citadel && g.lance > 0; o.info = g.hiddenByPlanet(e.pos, d) ? 'Behind Hespera' : e === ripe ? 'A pulse breaks it' : e.type === 'carrier' && e.wounds.length ? e.lame ? 'Crippled, launches nothing' : 'Damaged, still launching' : e.det === 3 && e.weak?.length && e.type !== 'tap' ? 'Weak point marked' : e.ship && e.charge > 0 ? 'Salvo charging' : e.sub > 0 ? 'Listens to you' : e.ship ? e.wounds.length && !e.lame ? 'Damaged' : e.tactic : e.tether ? 'Tether attached' : e.type === 'carrier' && e.role !== 'reinforce' ? e.role === 'rescue' ? 'Going to meet cut-off ships' : 'Taking people off' : '';
    }
    let k = 0; const fs = under ? [] : F.formations; for (const f of fs) { if (f.alive < 4 || f.calm && !scout) continue; const d = f.center.distanceTo(g.pos), foc = f === g.selForm && !g.sel || f === g.scanE; if (!foc && !f.cut && !f.vow && f !== scout && (d > 22000 || k > 4)) continue; k++; const o = item('f' + f.id); fill(o, f.center, f.radius); if (!o.on && !foc && !f.engaged && !f.cut && !f.vow && f !== scout) { list.pop(); k--; continue; }
      o.kind = 'formation'; o.name = f.calm ? 'Survey flight' : f.cut ? 'Cutting crew' : f.subverted ? 'Subverted' : g.nerve.name(f) || { envelop: 'Closing shell', strike: 'Strike formation' }[f.engaged ? f.shell ? 'envelop' : 'strike' : ''] || (g.net.linked(f) ? 'Formation' : 'Cut off'); o.det = f.analyzed ? 3 : 2; o.ship = f.kind || 'dart'; o.focus = foc; o.hp = f.alive / f.size; o.primary = f === scout; o.threat = !!f.engaged || !!f.cut || !!f.vow; o.info = `${f.alive} ships`; }
    if (g.stage === 0 && !g.decoded && !scout || g.scanE === 'planet') { const o = item('planet'); fill(o, planetV, WORLD.planetR); o.kind = 'planet'; o.name = 'Hespera'; o.det = g.decoded ? 3 : 1; o.focus = true; o.hp = 1; o.primary = true; o.threat = false; o.info = g.scanE === 'planet' ? 'Reading traffic' : 'Unread'; }
    { let w = g.way.guide(); if (w) w = { ...w }; s.way = w; document.body.classList.toggle('led', !!w); if (w) { const on = new Set(g.strike.chain.map(x => x.f || x.e)); w.pts = w.marks.map(m => { project(m.p); return { x: scr.x, y: scr.y, front: scr.z > 1, on: scr.on, ang: scr.ang, n: m.n, done: !!m.e && on.has(m.e) }; }); if (g.strike.focus && w.pts.length && w.pts.every(m => m.done)) w.text = 'Let go!'; } }
    const [ob, hint] = g.objective(); s.speed = g.vel.length(); s.mode = g.starved ? 'Recovering' : g.fall ? 'Falling' : opt.assist ? '' : 'Inertial'; s.cue = g.cue(); // only what the player cannot see otherwise
    s.energy = g.energy / T.energy; s.contain = g.contain / 100; s.tethers = g.tethers; s.tracked = Math.round(g.smooth || 0); s.stage = g.stage; document.body.classList.toggle('still', ig.phase === 'seed'); document.body.classList.toggle('under', under); { const up = g.wardensUp(), past = g.stage > 2, gone = past && !g.aegis(), st = s.steps ||= [0, 0, 0]; if (!past) s.wall = 0; else if (up > (s.wall || 0)) s.wall = up; st[0] = past ? 1 : 1 - g.anchorsUp() / 4; st[1] = gone ? 1 : past ? clamp((s.wall - up) / Math.max(1, s.wall - T.aegisMin + 1), 0, .99) : 0; st[2] = !gone ? 0 : ig.phase === 'escape' ? 1 : ig.phase === 'hold' ? ig.k : 0; s.step = !past ? 0 : gone ? 2 : 1; } s.objective = ob; s.hint = s.way && hint.includes('let go') ? '' : hint; s.ships = under ? 0 : F.aliveCount; s.cutOff = g.net.cut; s.killed = g.stats.ships; s.contacts = list.length;
    S.anchors.forEach((e, i) => { s.anchors[i] = e.alive ? 1 : 0; }); S.relays.forEach((e, i) => { s.relays[i] = e.alive ? 1 : 0; }); s.citadel = S.citadel.alive ? 1 : 0; s.shield = g.inside ? 0 : g.anchorsUp() / 4; s.breachSpeed = g.breach();
    s.counters = Object.keys(g.net.act).map(c => COUNTERS[c]); s.threatLevel = g.threat(); s.evoPoints = g.save.points; s.cooldowns.pulse = clamp(g.pulseT / T.pulseGap, 0, 1); s.cooldowns.scan = g.scanE ? 1 : 0; 
    s.chain = g.chain > 2 ? chainS : null; chainS.n = g.chain; chainS.t = clamp(g.chainT / T.chainTime, 0, 1); chainS.bonus = g.bonus(); s.aegis = g.aegis() ? g.wardensUp() : 0;
    s.scanP = g.scanE ? clamp(g.scanP, 0, 1) : null; s.reticle.on = !!g.sel || !!g.selForm; s.reticle.locked = !!g.sel && g.selAng < .05; s.boosting = g.boosting; s.prograde = null; { const k = g.strike; s.quiet = !!(k.wake || k.run); s.plan = k.focus ? planS : null; if (k.focus) { planS.t = clamp(k.focusT / k.focusMax, 0, 1); planS.max = k.reach(); planS.pts.length = 0; for (const o of k.path) { project(o.p); planS.pts.push({ x: scr.x, y: scr.y, front: scr.z > 1, state: o.state, power: o.power }); } { const x = k.last(); planS.note = k.note; planS.why = k.why || ''; planS.name = x ? x.e ? x.e.name : { bulwark: 'Bulwarks', sapper: 'Sappers' }[x.f.kind] || 'Fighters' : ''; planS.cost = k.cost() / T.energy; } planS.free = k.free; planS.offer.length = 0; const at = k.last(); for (const id in planS.powers) { planS.powers[id] = !g.has(id) ? 0 : at?.p === id ? 3 : at && !g.powers.refuse(id, at) && k.afford(id) ? 2 : 1; } k.offer((p, state) => { project(p); if (scr.on) planS.offer.push({ x: scr.x, y: scr.y, state }); }); } }
    if (s.speed > 80) { project(c1.copy(g.vel).multiplyScalar(5000 / s.speed).add(camera.position)); if (scr.on) { pro.x = scr.x; pro.y = scr.y; s.prograde = pro; } } H.update(dt, s);
  }

  // ---------- Loop ----------
  let clock = 0; const mix = {}, leanQ = new THREE.Quaternion(), leanE = new THREE.Euler(0, 0, 0, 'YXZ'); let leanX = 0, leanY = 0;
  // Seen from outside, the droplet noses into the turn and rolls with it. Only the picture leans; the aim does not.
  function lean(dt) { if (state !== 'play' || g.cam || calm) return g.quat; const k = 1 - Math.exp(-9 * dt); leanX += (clamp(g.pitchV * .14, -.3, .3) - leanX) * k; leanY += (clamp(g.yawV * .16, -.35, .35) - leanY) * k; return leanQ.setFromEuler(leanE.set(leanX, leanY, g.bank * .7)).premultiply(g.quat); }
  function step(dt) {
    let d = dt; clock += dt;
    if (state === 'play') {
      if (g.strike.focus) d *= T.crawl; else if (g.strike.wake) d *= g.strike.wake.shot ? .7 : .5; else if (g.cam && !g.strike.run) d *= .22; else if (g.slow > 0) { g.slow -= dt; d *= g.slowK || .1; if (g.slow <= 0) g.slowK = 0; }
      I.frame(dt); if (g.strike.focus) g.strike.think(dt); g.step(d); if (g.end && state === 'play') begin(g.end === 'won');
    } else if (state === 'cine') { if (!cine.won) d *= .5; direct(dt); F.update(d, { pos: g.pos, vel: g.vel, acc: g.acc, fwd: g.fwd, boosting: false }); }
    else if (state === 'intro' || state === 'boot') F.update(dt, { pos: WORLD.start, vel: V(), acc: V(), fwd: V(0, 0, 1), boosting: false });
    else if (state === 'end') { if (cine?.won && g.world !== 'axiom') { cine.t = Math.min(cine.t, 43); direct(dt * .5); } }
    if (state === 'pause' || state === 'evolve') return;
    if (state !== 'cine' && !(state === 'end')) view(dt, clock);
    camera.updateProjectionMatrix(); camera.updateMatrixWorld();
    F.draw(); g.axiom.draw(d, clock); P.update(d, clock); S.update(d, clock, g.pos); X.update(d, camera.position, g.vel); probe.inside(g.ig.inside && state === 'play' ? g.ig.down : null, g.ig.heat); probe.update(d, { pos: g.pos, quat: g.strike.run || g.strike.wake ? g.strike.nose : lean(dt), vel: g.vel, boosting: g.boosting && state === 'play', t: clock });
    mix.stage = state === 'cine' || state === 'end' ? 4 : g.stage; mix.intensity = clamp((g.smooth || 0) / 6 * .5 + g.contain / 100 * .4 + (g.lance > 0 ? .3 : 0) + g.stage * .06, 0, 1); mix.speed = g.vel.length(); mix.boosting = g.boosting; mix.energy = g.energy / T.energy; mix.contain = g.contain / 100; mix.near = clamp((WORLD.ringR * 1.6 - g.pos.length()) / WORLD.ringR, 0, 1); mix.silence = state === 'play' && g.strike.focus ? .7 : state === 'cine' && cine.won ? (cine.t < 2.2 ? 1 : .6) : state === 'intro' ? .5 : 0; A.update(dt, mix);
    if (post.look) { const k = state === 'cine' || state === 'end' ? 'aftermath' : g.stage === 3 ? 'laststand' : g.stage > 0 && state === 'play' ? 'battle' : 'calm'; post.look(k, 1); }
    if (state !== 'play') { X.chain(0); X.entry(0); } // the encounter no longer updates these
    if (state === 'play') hudFrame(dt);
  }
  // Trades edge smoothing and resolution for frame rate when the graphics card cannot keep up, and takes them back when it can. If the CPU is the limit, fewer pixels do not help
  let last = performance.now(), acc = 0, cpu = 0, cnt = 0, good = 0;
  function worse() { if (post.samples > 2) post.samples = 2; else if (pr > 1) pr = Math.max(1, pr * .85); else if (post.samples) post.samples = 0; else if (pr > .7) pr = Math.max(.7, pr * .85); }
  function better() { const top = Math.min(1, maxPR); if (pr < top) pr = Math.min(top, pr * 1.12); else if (post.samples < Math.min(2, post.maxSamples)) post.samples = 2; else if (pr < maxPR) pr = Math.min(maxPR, pr * 1.12); else post.samples = post.maxSamples; }
  function tune(ms, busy) {
    acc += Math.min(ms, 250); cpu += busy; if (++cnt < 45 && (acc < 1500 || cnt < 8)) return; const av = acc / cnt, own = cpu / cnt, o = pr; acc = cpu = cnt = 0;
    if (av > 21 && own < av * .7) { worse(); good = -6; } else if (av < 17.5 && ++good > 3) { better(); good = 0; } if (o !== pr) layout();
  }
  let busy = 0;
  function frame(now) {
    if (!api.auto) return; requestAnimationFrame(frame); const ms = now - last; last = now; if (ms > 0 && ms < 1000 && state === 'play') tune(ms, busy); if (state === 'pause' || state === 'evolve') return;
    const dt = clamp(ms / 1000, 0, .05), t = performance.now(); step(dt); busy = performance.now() - t; post.render(dt);
    if (perf) { perf.add('frame', ms); perf.add('cpu step', busy); perf.add('cpu draw', performance.now() - t - busy); perf.frame(() => `${W}x${Hh} at ${pr.toFixed(2)}, ${post.samples}x smoothing\n${F.aliveCount} ships, ${F.formations.length} formations`); }
  }
  // For tools/playtest.py and the console
  const api = window.game = { auto: true, perf, tune, get quality() { return { pr, samples: post.samples }; }, g, T, POWERS, apply, gateOpen, step, render: (dt = .016) => post.render(dt), get state() { return state; }, get cine() { return cine; }, scene, camera, renderer, opt, layout,
    get s() { return { state, stage: g.stage, time: g.time, energy: g.energy, contain: g.contain, anchors: g.anchorsUp(), relays: g.relaysUp(), citadel: S.citadel.alive, ships: F.aliveCount, killed: g.stats.ships, rams: g.stats.rams, best: g.stats.bestPass, topV: g.stats.topV, missed: g.stats.missed, tethers: g.tethers, tracked: g.trackedNow, inside: g.inside, v: g.vel.length(), pos: g.pos.toArray(), act: Object.keys(g.net.act), used: g.net.used, points: g.save.points, end: g.end, level: g.save.level, pain: g.pain, strikes: g.strike.best, focus: g.strike.focus, run: !!g.strike.run, wake: !!g.strike.wake, lance: g.lance, calls: renderer.info.render.calls, tris: renderer.info.render.triangles }; },
    aim(p) { g.quat.setFromRotationMatrix(new THREE.Matrix4().lookAt(g.pos, p, UP)); I.dx = I.dy = 0; }, look(x, y) { I.dx -= x; I.dy += y; } };

  layout(); g.reset(); H.title('', '', 0); state = 'intro'; view(0, 0); camera.updateProjectionMatrix(); camera.updateMatrixWorld(); step(.016); g.ig.warm(); P.cut.warm(true); P.flat.warm(true); renderer.compile(scene, camera); P.cut.warm(false); P.flat.warm(false); P.warm(true); post.render(.016); P.warm(false); g.ig.cool();
  H.show('intro'); H.ready(g.save.level > 1 ? `Continue, threat level ${g.save.level}` : 'Begin approach'); requestAnimationFrame(frame);
}
boot().catch(e => {
  console.error(e); const m = 'This browser could not start the 3D view. Try another browser, or turn off low power mode.';
  try { const H = createHud({}); H.show('intro'); H.fail(m); } catch (_) { const s = $('start'); if (s) { s.disabled = true; s.textContent = m; } }
});
