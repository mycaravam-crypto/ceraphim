// Fleet test: flight, the two ways of running a fleet, and the measurement.
import * as THREE from 'three';
import { WORLD, SUN, QUALITY, calm } from './game/config.js';
import { createPlanet } from './game/planet.js';
import { createPost } from './game/post.js';
import { createFleet } from './game/fleet.js';
import { createFleet as createReal } from './game/fleet-handover.js';
import { createFar, SHAPES } from './far.js';

const $ = i => document.getElementById(i), V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), num = n => Math.round(n).toLocaleString('en-US');
const nextFrame = () => new Promise(r => requestAnimationFrame(() => setTimeout(r, 0)));
// ships: [formations, ships in each]. The game's own code allows 72 formations, so the CPU fleet uses fewer, larger ones
const GPU = { 2560: [40, 64], 10000: [80, 125], 25000: [100, 250], 50000: [125, 400], 100000: [200, 500] }, CPU = { 2560: [40, 64], 10000: [64, 156], 25000: [64, 390] };
const START = { p: V(-9000, 21000, 134000), yaw: -.02, pitch: -.12 };

async function boot() {
  const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' }); renderer.toneMapping = THREE.ACESFilmicToneMapping; $('view').append(renderer.domElement);
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(66, 1, 6, 900000), sun = new THREE.DirectionalLight(0xfff0dc, 3.2); sun.position.copy(SUN); scene.add(sun, new THREE.HemisphereLight(0x5f8fb4, 0x120c0a, .45));
  const ctx = { scene, camera, renderer, q: QUALITY.high }; await nextFrame();
  const planet = createPlanet(ctx); $('load').textContent = 'Building ships'; await nextFrame();
  const far = createFar(ctx), post = createPost(ctx); post.look('battle', 1);
  const PR = Math.min(devicePixelRatio || 1, 1.5), AIM = 1000 / 57; let pr = PR;
  function layout() { const w = innerWidth, h = innerHeight; camera.aspect = w / h; camera.fov = w < h ? 74 : 66; camera.updateProjectionMatrix(); renderer.setPixelRatio(pr); renderer.setSize(w, h, false); post.setSize(w, h, pr); }
  addEventListener('resize', layout); layout();

  // ---------- The fleet ----------
  // About a third stands as one battle line in front of the planet, the rest circles it
  let seed = 1; const rnd = (a = 0, b = 1) => { seed = seed * 16807 % 2147483647; return a + (b - a) * seed / 2147483647; };
  function plan([nf, n]) {
    seed = 4711; const out = [], line = Math.round(nf * .36), cols = Math.ceil(Math.sqrt(line * 2.2)), r = 128 * Math.sqrt(n), gap = Math.max(r * 1.9, 5200);
    for (let i = 0; i < nf; i++) {
      const u = rnd(), kind = u < .74 ? 0 : u < .9 ? 1 : 2, s = KINDR[kind], f = { n, kind, r: r * s, shape: kind === 1 ? 1 : kind === 2 ? 0 : 2 + Math.floor(rnd(0, 6)), phase: rnd(0, 40), next: rnd(6, 26) };
      if (i < line) {
        const x = (i % cols - (cols - 1) / 2) * gap, y = (Math.floor(i / cols) - (line / cols - 1) / 2) * gap + 6000, z = 84000 - Math.abs(x) * .32 + rnd(-1500, 1500), w = rnd(0, 6);
        f.at = V(x, y, z); f.move = (f, t, c, v, d) => { const k = calm ? 0 : 1; c.set(x + 500 * k * Math.sin(t * .11 + w), y + 400 * k * Math.sin(t * .13 + w * 2), z); v.set(55 * k * Math.cos(t * .11 + w), 52 * k * Math.cos(t * .13 + w * 2), 0); d.set(x * .000004, .06, 1).normalize(); };
      } else {
        const R = rnd(56000, 104000), a0 = rnd(0, Math.PI * 2), h = rnd(-22000, 26000), w = rnd(420, 1050) / R * (rnd() < .5 ? -1 : 1), tilt = rnd(-.35, .35);
        f.move = (f, t, c, v, d) => { const a = a0 + w * t, s = Math.sin(a), k = Math.cos(a); c.set(s * R, h + s * R * tilt, k * R); v.set(k, k * tilt, -s).multiplyScalar(R * w); d.copy(v).normalize(); };
        f.at = V(); f.move(f, 1, f.at, V(), V()); f.orbit = { R, h, w };
      } out.push(f);
    } return out;
  }
  const KINDR = [1, .8, 1.05];
  let mode = 'gpu', ships = 50000, old = null, near = null, marked = false; const REAL = 2000, IN = 14000, OUT = 21000;
  const drop = o => { if (o) for (const m of o.meshes) { scene.remove(m); m.geometry.dispose(); m.material.dispose(); } };
  function build() {
    drop(near); near = null;
    drop(old); old = null;
    const gpu = mode === 'gpu', list = plan((gpu ? GPU : CPU)[ships]); far.show(gpu);
    if (gpu) {
      far.build(list); const had = new Set(scene.children), R = createReal({ ...ctx, q: { ships: 2700 } }); R.onKill = () => { far.alive--; far.killed++; }; R.onFormationLost = r => { if (r.far) far.bury(r.far); }; R.mark(marked);
      near = { R, meshes: scene.children.filter(m => !had.has(m)), think: 0, ins: 0, outs: 0 };
      far.update(0); for (const f of far.formations.slice(0, 6)) if (far.promote(f, R)) { R.sync(far.clock()); R.update(0, { pos, vel }); far.demote(f, R); } // first use is slow: spend that now, not in flight
    } else {
      const had = new Set(scene.children), F = createFleet({ ...ctx, q: { ships } }); F.fireRate = 0;
      for (const f of list) F.spawn({ n: f.n, at: f.at, shape: SHAPES[f.shape], kind: ['dart', 'bulwark', 'sapper'][f.kind], order: Math.abs(f.at.z - 84000) < 9000 ? 'hold' : 'patrol', face: V(0, .06, 1) });
      F.total = F.aliveCount; old = { F, meshes: scene.children.filter(m => !had.has(m)) };
    }
    draw();
  }

  // ---------- Handover: which formations are real ----------
  // At most one goes in and one comes back per frame. On a strike, whatever stands on the line comes first
  const toF = V();
  function need(f) { // lower is more urgent
    if (run) { const c = f.real ? f.real.center : f.c; toF.copy(c).sub(pos); const t = toF.dot(run.d), off = Math.sqrt(Math.max(0, toF.lengthSq() - t * t)); if (t > -3000 && t < run.left + 4000 && off < f.r * 2.1 + 800) return t * .3 - 9000; }
    return f.d;
  }
  function handover() {
    const { R } = near, all = far.formations; let real = 0, want = null, wn = IN, worst = null, ln = -1e9;
    for (const f of all) { const u = need(f); if (f.real) { real += f.real.alive; if (u > ln) { ln = u; worst = f; } } else if (u < wn && f.dead < f.cap) { wn = u; want = f; } }
    let changed = false; const size = want ? want.cap - want.dead : 0, full = want && (real + size > REAL || R.room() < size);
    if (worst && (ln > OUT || full && ln > wn * 1.25 + 1500 && far.clock() - worst.real.since > .6)) { far.demote(worst, R); near.outs++; changed = true; }
    else if (want && !full && far.promote(want, R)) { near.ins++; changed = true; const r = want.real, o = want.orbit;
      if (o) { const v = Math.abs(o.w * o.R); R.order(r, 'patrol', { radius: o.R, height: r.center.y, speed: o.w * o.R, shape: r.shape }); r.pA += Math.sign(o.w) * Math.max(v / 1.1, v * v / 286) / o.R; } else R.order(r, 'hold', { at: r.center, face: r.fz, shape: r.shape }); }
    if (changed) R.draw();
  }
  // What real formations do about you: shells close, strike groups run at you, walls stand in the way
  function react(dt) {
    if ((near.think -= dt) > 0) return; near.think = .5; let shells = 0, runs = 0; const list = near.R.formations; for (const r of list) { if (r.order === 'envelop') shells++; if (r.order === 'strike') runs++; }
    for (const r of list) { if (far.clock() - r.since < 1.5 || r.order !== 'hold' && r.order !== 'patrol') continue; const d = r.probeDist; if (d > 11000) continue;
      if (r.kind === 'bulwark') near.R.order(r, 'screen', { guard: r.center.clone().setLength(52000), dist: 26000 }); else if (r.kind === 'dart') { if (shells < 2 && shells <= runs) { near.R.order(r, 'envelop'); shells++; } else if (runs < 3) { near.R.order(r, 'strike'); runs++; } } }
  }
  const probe = { pos: null, vel: null };
  function fleet(dt) { probe.pos = pos; probe.vel = vel; react(dt); far.update(dt, t => { near.R.sync(t - dt); near.R.update(dt, probe); handover(); }); }
  function draw() {
    for (const b of document.querySelectorAll('#ships button')) { b.setAttribute('aria-pressed', +b.value === ships); b.disabled = mode === 'cpu' && !CPU[b.value]; }
    for (const b of document.querySelectorAll('#mode button')) b.setAttribute('aria-pressed', b.value === mode);
    $('trails').setAttribute('aria-pressed', far.trails); $('trails').disabled = $('mark').disabled = mode === 'cpu'; $('mark').setAttribute('aria-pressed', marked);
  }
  $('ships').onclick = e => { const b = e.target.closest('button'); if (b && !b.disabled) { ships = +b.value; build(); } };
  $('mode').onclick = e => { const b = e.target.closest('button'); if (b) { mode = b.value; if (mode === 'cpu' && !CPU[ships]) ships = 25000; build(); } };
  $('trails').onclick = () => { far.trails = !far.trails; draw(); };

  $('mark').onclick = () => { marked = !marked; near?.R.mark(marked); draw(); };

  // ---------- Flight ----------
  const pos = START.p.clone(), vel = V(), dir = V(), old0 = V(), eul = new THREE.Euler(0, 0, 0, 'YXZ'); let yaw = START.yaw, pitch = START.pitch, fly = false, run = null, drag = null; const keys = new Set();
  const home = () => { pos.copy(START.p); vel.set(0, 0, 0); yaw = START.yaw; pitch = START.pitch; run = null; };
  $('view').onpointerdown = e => { drag = { id: e.pointerId, x: e.clientX, y: e.clientY }; $('view').setPointerCapture(e.pointerId); };
  $('view').onpointermove = e => { if (!drag || drag.id !== e.pointerId || test) return; const k = 1.7 / Math.min(innerWidth, innerHeight); yaw += (e.clientX - drag.x) * k; pitch = clamp(pitch + (e.clientY - drag.y) * k, -1.45, 1.45); drag.x = e.clientX; drag.y = e.clientY; };
  $('view').onpointerup = $('view').onpointercancel = () => { drag = null; };
  const hold = $('fly'); hold.onpointerdown = e => { fly = true; hold.setPointerCapture(e.pointerId); }; hold.onpointerup = hold.onpointercancel = () => { fly = false; };
  hold.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { fly = true; e.preventDefault(); } }; hold.onkeyup = hold.onblur = () => { fly = false; };
  addEventListener('keydown', e => { if (e.target.closest?.('button') && e.key === ' ') return; if (e.key === ' ') { strike(); e.preventDefault(); } keys.add(e.key.toLowerCase()); }); addEventListener('keyup', e => keys.delete(e.key.toLowerCase())); addEventListener('blur', () => { keys.clear(); fly = false; });
  $('strike').onclick = strike; $('home').onclick = () => { home(); build(); };
  const spots = () => mode === 'gpu' ? far.formations.map(f => ({ f, c: f.real ? f.real.center : f.c, on: f.real ? f.real.alive : f.dead < f.cap * .97 })) : old.F.formations.map(f => ({ c: f.center, on: f.alive }));
  // Strike: straight through the formation nearest to the middle of the view, and out the far side
  // How far to go so that the run ends behind the target but not in the planet; 0 if there is no way
  const past = (d, l) => { for (const e of [6500, 3500, 1500]) if (!blocked(d, l + e)) return l + e; return 0; };
  function strike() {
    if (run || test) return; camera.getWorldDirection(dir); let best = null, score = 1e9; const d = V();
    for (const s of spots()) { if (!s.on) continue; d.copy(s.c).sub(pos); const l = d.length(); if (l > 110000 || l < 1500) continue; const a = d.divideScalar(l).angleTo(dir), k = a < .3 ? a + l / 900000 : 1 + a * .5 + l / 60000; if (k < score) { const len = past(d, l); if (len) { score = k; best = { d: d.clone(), len, f: s.f }; } } } // nothing ahead: turn to the closest
    if (best) run = { d: best.d, left: best.len, hits: 0, f: best.f }; else if (!blocked(dir, 12000)) run = { d: dir.clone(), left: 12000, hits: 0 }; else say('Nothing in reach');
  }
  // The living ship nearest to the middle of a real formation
  const c1 = V(), c2 = V(); function core(r) { let best = 1e18; c2.copy(r.center); for (let j = 0; j < r.alive; j += 3) if (near.R.get(r.m[j], c1)) { const d = c1.distanceToSquared(r.center); if (d < best) { best = d; c2.copy(c1); } } return c2; }
  // For the heat test: keep striking whatever stands in reach
  function auto() { if (run) return; const l = spots().filter(s => { if (!s.on) return false; const d = V().copy(s.c).sub(pos), n = d.length(); return n > 9000 && n < 70000 && past(d.divideScalar(n), n) > 0; }); if (!l.length) { home(); return; } const s = l[Math.random() * l.length | 0], d = V().copy(s.c).sub(pos), n = d.length(); run = { d: d.divideScalar(n), left: past(d, n), hits: 0, f: s.f }; }
  const blocked = (d, l) => { const t = clamp(-pos.dot(d), 0, l); return V().copy(pos).addScaledVector(d, t).length() < WORLD.shieldR + 600; };
  function move(dt) {
    if (run) {
      if (run.f && run.left > 9500) { if (run.f.real) d1.copy(core(run.f.real)); else far.aim(run.f, d1); d1.sub(pos); const l = d1.length(); const len = l > 1500 ? past(d1.divideScalar(l), l) : 0; if (len) { run.d.copy(d1); run.left = len; } }
      const s = Math.min(run.left, 30000 * dt); old0.copy(pos); pos.addScaledVector(run.d, s); run.left -= s; vel.copy(run.d).multiplyScalar(30000);
      if (mode === 'gpu') { const R = near.R; run.hits += far.sweep(old0, pos, 800) + R.sweep(old0, pos, 760, i => { R.kill(i, d1.copy(run.d).multiplyScalar(500), 'ram'); }); } else { const F = old.F; run.hits += F.sweep(old0, pos, 760, i => { F.kill(i, null, 'ram'); }); }
      const y = Math.atan2(-run.d.x, -run.d.z), p = Math.asin(run.d.y), k = 1 - Math.exp(-10 * dt); yaw += Math.atan2(Math.sin(y - yaw), Math.cos(y - yaw)) * k; pitch += (p - pitch) * k;
      if (run.left <= 0) { vel.setLength(2600); if (!test) say(run.hits ? `${num(run.hits)} ${run.hits > 1 ? 'ships' : 'ship'} destroyed` : 'Nothing hit'); run = null; }
    } else {
      eul.set(pitch, yaw, 0); const z = (fly || keys.has('w') ? 1 : 0) - (keys.has('s') ? 1 : 0), x = (keys.has('d') ? 1 : 0) - (keys.has('a') ? 1 : 0); d1.set(x, 0, -z).applyEuler(eul);
      vel.addScaledVector(d1, 5200 * dt).multiplyScalar(Math.exp(-(z || x ? .75 : 1.3) * dt)); pos.addScaledVector(vel, dt); const h = pos.length(); if (h < WORLD.shieldR + 700) pos.multiplyScalar((WORLD.shieldR + 700) / h); if (h > WORLD.bounds) pos.multiplyScalar(WORLD.bounds / h);
    }
    camera.position.copy(pos); camera.rotation.set(pitch, yaw, 0, 'YXZ'); camera.updateMatrixWorld(); const w = run ? 1 : 0; warp += (w - warp) * Math.min(1, dt * 7); post.warp = warp * .8;
  }
  const d1 = V(); let warp = 0, sayT = 0; const say = t => { $('say').textContent = t; sayT = 2.6; };

  // Keeps the frame rate: trails go first, then resolution. Comes back slowly, so it does not swing
  let gSum = 0, gN = 0, calmT = 0;
  function govern(ms) {
    gSum += ms; if (++gN < 40 && gSum < 1500) return; const av = gSum / gN; gSum = gN = 0;
    if (av > AIM * 1.12) { calmT = -6; if (mode === 'gpu' && far.trails && far.budget > 2000) far.budget = Math.max(2000, far.budget * .6); else if (pr > .75) { pr = Math.max(.75, pr * .88); layout(); } }
    else if (av < AIM * 1.02 && ++calmT > 4) { calmT = 0; if (pr < PR) { pr = Math.min(PR, pr * 1.08); layout(); } else if (far.budget < 12000) far.budget = Math.min(12000, far.budget * 1.25); }
  }
  const full = () => { far.budget = 12000; gSum = gN = calmT = 0; if (pr !== PR) { pr = PR; layout(); } };

  // ---------- Loop and readout ----------
  let last = performance.now(), clock = 0, shown = 0; const ring = [], cost = []; let test = null;
  let paused = false;
  function frame(now) {
    requestAnimationFrame(frame); if (paused) return; const ms = now - last; last = now; const dt = clamp(ms / 1000, 0, .05), t0 = performance.now(); clock += dt;
    move(dt); if (mode === 'gpu') fleet(dt); else old.F.update(dt, { pos, vel });
    const t1 = performance.now(); planet.update(dt, clock); renderer.info.reset(); post.render(dt);
    if (ms > 0 && ms < 1000) { ring.push(ms); cost.push(t1 - t0); if (test) test.take(ms, t1 - t0); if (!test || test.govern) govern(ms); } while (ring.length > 90) { ring.shift(); cost.shift(); }
    if (sayT > 0 && (sayT -= dt) <= 0) $('say').textContent = '';
    if (now - shown > 400 && ring.length > 5) { shown = now; const mean = a => a.reduce((x, y) => x + y, 0) / a.length, alive = mode === 'gpu' ? far.alive : old.F.aliveCount; $('fps').textContent = Math.round(1000 / mean(ring)); $('alive').textContent = num(alive); $('real').textContent = mode === 'gpu' ? `, ${num(near.R.aliveCount)} real` : ''; $('cpu').textContent = mean(cost).toFixed(1); $('auto').textContent = `Resolution ${Math.round(pr / PR * 100)}%, ${mode === 'gpu' ? num(far.trailed) + ' trails' : 'all trails'}`; }
  }
  renderer.info.autoReset = false;

  // ---------- Measurement: same view, each size for four seconds ----------
  const STEPS = [...Object.keys(CPU).map(n => ['cpu', +n]), ...Object.keys(GPU).map(n => ['gpu', +n])], wait = s => new Promise(r => setTimeout(r, s * 1000)); let rows = [];
  $('measure').onclick = async () => {
    if (test) { test.stop = true; return; } const back = [mode, ships]; rows = []; home(); full(); document.body.classList.add('testing'); $('measure').textContent = 'Stop';
    const job = test = { stop: false, take: () => {} };
    for (const [m, n] of STEPS) {
      if (job.stop) break; mode = m; ships = n; build(); say(`${m === 'gpu' ? 'New' : 'Today'}, ${num(n)} ships`); sayT = 9; await wait(1.4); const f = [], c = []; job.take = (a, b) => { f.push(a); c.push(b); }; await wait(2.8); job.take = () => {}; if (job.stop) break;
      if (f.length > 3) { const avg = a => a.reduce((x, y) => x + y, 0) / a.length, s = [...f].sort((x, y) => x - y); rows.push({ m, n, fps: 1000 / avg(f), slow: s[Math.floor(s.length * .95)], cpu: avg(c) }); }
    }
    test = null; [mode, ships] = back; build(); $('say').textContent = ''; document.body.classList.remove('testing'); $('measure').textContent = 'Measure'; if (!job.stop && rows.length) results();
  };
  function results() {
    const top = Math.max(60, ...rows.map(r => r.fps)); $('rows').replaceChildren(...['cpu', 'gpu'].flatMap(m => [Object.assign(document.createElement('h3'), { textContent: m === 'cpu' ? "Today's method: CPU places every ship" : 'New method: GPU places every ship' }), ...rows.filter(r => r.m === m).map(r => line(m, num(r.n), r.fps, top, `slowest ${r.slow.toFixed(0)} ms, code ${r.cpu.toFixed(1)} ms`))]));
    const z = renderer.getDrawingBufferSize(new THREE.Vector2()); copyText = [`Fleet test, ${z.x} x ${z.y} px`, ...rows.map(r => `${r.m === 'gpu' ? 'new' : 'today'} ${r.n}: ${r.fps.toFixed(0)} fps, slow ${r.slow.toFixed(1)} ms, fleet ${r.cpu.toFixed(1)} ms`)].join('\n');
    $('results').showModal();
  }
  // Heat: three minutes of battle, a strike every five seconds, at the chosen size, with the frame rate control on, as in a real game
  $('heat').onclick = async () => {
    if (test) { test.stop = true; return; } home(); full(); build(); document.body.classList.add('testing'); $('heat').textContent = 'Stop'; const job = test = { stop: false, govern: true, take: () => {} }, list = [];
    for (let i = 0; i < 12 && !job.stop; i++) { let sum = 0, k = 0; job.take = ms => { sum += ms; k++; }; for (let s = 15; s > 0 && !job.stop; s--) { say(`Heat test, ${(12 - i - 1) * 15 + s} s left`); if (s % 5 === 0) auto(); await wait(1); } if (k > 3 && !job.stop) list.push({ t: (i + 1) * 15, fps: 1000 * k / sum, res: pr / PR, tr: far.trailed }); }
    test = null; home(); build(); full(); $('say').textContent = ''; document.body.classList.remove('testing'); $('heat').textContent = 'Heat test'; if (list.length) heat(list);
  };
  let copyText = '';
  function heat(list) {
    const top = Math.max(60, ...list.map(r => r.fps)), title = `${num(ships)} ships over ${list.at(-1).t} seconds`; copyText = [title + ' (' + (mode === 'gpu' ? 'new' : 'today') + ')', ...list.map(r => `${r.t} s: ${r.fps.toFixed(0)} fps, resolution ${Math.round(r.res * 100)}%, trails ${r.tr}`)].join('\n');
    $('rows').replaceChildren(Object.assign(document.createElement('h3'), { textContent: title }), ...list.map(r => line(mode, r.t + ' s', r.fps, top, `resolution ${Math.round(r.res * 100)}%` + (mode === 'gpu' ? `, ${num(r.tr)} trails` : '')))); $('results').showModal();
  }
  function line(m, name, fps, top, note) { const d = document.createElement('div'); d.className = 'row ' + m; for (const [c, t] of [['n', name], ['bar', ''], ['f', Math.round(fps) + ' fps'], ['c', note]]) { const s = document.createElement('span'); s.className = c; s.textContent = t; if (c === 'bar') s.style.setProperty('--w', clamp(fps / top, .01, 1) * 100 + '%'); d.append(s); } return d; }
  $('close').onclick = () => $('results').close();
  $('copy').onclick = async () => { let ok = true; try { await navigator.clipboard.writeText(copyText); } catch { ok = false; } $('copy').textContent = ok ? 'Copied' : 'Copying is blocked here'; setTimeout(() => { $('copy').textContent = 'Copy results'; }, 1800); };

  build(); $('load').remove(); document.body.classList.add('ready'); window.lab = { far, camera, renderer, scene, get old() { return old; }, get near() { return near; }, frame(dt) { move(dt); fleet(dt); }, hold(on) { paused = on; }, REAL, pos, strike, get run() { return run; }, set(m, n) { mode = m; ships = n; build(); }, look(y, p) { yaw = y; pitch = p; } };
  requestAnimationFrame(frame);
}
boot().catch(e => { console.error(e); $('load').textContent = 'The 3D view could not start: ' + e.message; });
