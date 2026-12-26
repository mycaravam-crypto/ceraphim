// Turns keys, mouse and thumbs into one small state object. Knows nothing about the game.
import { opt } from './rules.js';
const $ = id => document.getElementById(id), clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function createInput({ onAct, onTouch, playing }) {
  const keys = {}, pad = $('pad'), stickE = $('stick'), knob = stickE.firstElementChild;
  const stick = { id: 0, x: 0, y: 0, ox: 0, oy: 0 }, look = { id: 0, x: 0, y: 0 }, mouse = { x: 0, y: 0 };
  let touch = matchMedia('(pointer:coarse)').matches, locked = false, mouseFire = false, fireId = 0, latch = false;
  const I = {
    dx: 0, dy: 0, slow: 1,                                        // look, in radians, taken and cleared by the game
    get x() { return clamp(k('KeyD', 'ArrowRight') - k('KeyA', 'ArrowLeft') + stick.x, -1, 1); },
    get z() { return clamp(k('KeyW', 'ArrowUp') - k('KeyS', 'ArrowDown') - stick.y, -1, 1); },
    get y() { return k('Space', 'Rise') - k('KeyC', 'Sink'); },
    get roll() { return k('KeyQ') - k('KeyE'); },
    get brake() { return !!keys.KeyX; },
    get fire() { return mouseFire || !!fireId; },
    get boost() { return latch || !!(keys.ShiftLeft || keys.ShiftRight); },
    get touch() { return touch; }, get locked() { return locked; }, get aiming() { return !!(look.id || stick.id); },
    unlatch() { latch = false; },
    // Without pointer lock (refused in some frames) the cursor's offset from the centre steers instead
    frame(dt) { if (!touch && !locked) { const f = v => Math.abs(v) < .07 ? 0 : v; turn(f(mouse.x) * 900 * dt, f(mouse.y) * 700 * dt, .0018); } },
    lock() { if (touch) return; try { pad.requestPointerLock?.()?.catch?.(() => {}); } catch (e) {} },
    release() { for (const c in keys) keys[c] = false; mouseFire = latch = false; fireId = stick.id = look.id = 0; stick.x = stick.y = I.dx = I.dy = 0; home(); $('fire').classList.remove('on'); if (document.pointerLockElement) document.exitPointerLock(); },
    press(code, on) { keys[code] = on; }
  };
  const k = (a, b) => (keys[a] || keys[b] ? 1 : 0);
  function home() { stickE.style.left = stickE.style.top = ''; stickE.classList.add('idle'); if (knob) knob.style.transform = ''; }
  function turn(x, y, g) { g *= opt.sens * I.slow; I.dx -= x * g; I.dy -= y * g * (opt.inv ? -1 : 1); }
  function setTouch(on) { if (touch !== on) { touch = on; onTouch(on); } }

  pad.addEventListener('pointerdown', e => {
    if (!playing()) { onAct('tap'); return; } e.preventDefault();
    if (e.pointerType === 'mouse') { setTouch(false); if (!locked) I.lock(); if (e.button === 0) mouseFire = true; if (e.button === 2) onAct('scan'); return; }
    setTouch(true);
    if (e.clientX < innerWidth * .45 && !stick.id) { stick.id = e.pointerId; stick.ox = clamp(e.clientX, 70, innerWidth); stick.oy = clamp(e.clientY, 70, innerHeight - 70); stickE.classList.remove('idle'); stickE.style.left = stick.ox + 'px'; stickE.style.top = stick.oy + 'px'; }
    else if (!look.id) { look.id = e.pointerId; look.x = e.clientX; look.y = e.clientY; }
  });
  addEventListener('pointermove', e => {
    if (e.pointerType === 'mouse') { mouse.x = e.clientX / innerWidth * 2 - 1; mouse.y = e.clientY / innerHeight * 2 - 1; if (locked && playing()) turn(e.movementX, e.movementY, .0018); return; }
    if (e.pointerId === stick.id) {
      let x = (e.clientX - stick.ox) / 52, y = (e.clientY - stick.oy) / 52; const m = Math.hypot(x, y); if (m > 1) { x /= m; y /= m; }
      stick.x = Math.abs(x) < .12 ? 0 : x; stick.y = Math.abs(y) < .12 ? 0 : y; if (knob) knob.style.transform = `translate(${x * 40}px,${y * 40}px)`;
    } else if (e.pointerId === look.id) { const dx = e.clientX - look.x, dy = e.clientY - look.y, g = .0046 * (1 + Math.min(1, Math.hypot(dx, dy) / 26)); look.x = e.clientX; look.y = e.clientY; if (playing()) turn(dx, dy, g); }
  });
  for (const t of ['pointerup', 'pointercancel']) addEventListener(t, e => {
    if (e.pointerType === 'mouse') { mouseFire = false; return; }
    if (e.pointerId === stick.id) { stick.id = 0; stick.x = stick.y = 0; home(); }
    if (e.pointerId === look.id) look.id = 0;
    if (e.pointerId === fireId) { fireId = 0; $('fire').classList.remove('on'); }
  });
  $('fire').addEventListener('pointerdown', e => { e.preventDefault(); if (e.pointerType === 'mouse') { mouseFire = true; return; } fireId = e.pointerId; if (!look.id) { look.id = e.pointerId; look.x = e.clientX; look.y = e.clientY; } $('fire').classList.add('on'); });
  $('boost').addEventListener('pointerdown', e => { e.preventDefault(); latch = !latch; });
  for (const a of ['scan', 'pulse', 'snap']) $(a).addEventListener('pointerdown', e => { e.preventDefault(); onAct(a); });
  for (const [id, code] of [['rise', 'Rise'], ['sink', 'Sink']]) { $(id).addEventListener('pointerdown', e => { e.preventDefault(); keys[code] = true; }); for (const t of ['pointerup', 'pointercancel', 'pointerleave']) $(id).addEventListener(t, () => { keys[code] = false; }); }
  addEventListener('keydown', e => {
    if (e.code === 'Escape' || e.code === 'KeyP') { if (!e.repeat) onAct(e.code === 'Escape' ? 'escape' : 'pause'); return; }
    if (e.code === 'KeyT' || e.code === 'Tab' && playing()) { e.preventDefault(); if (!e.repeat) onAct('evolve'); return; }
    if (!playing()) { if (e.code === 'Space' || e.code === 'Enter') onAct('skip'); return; }
    if (/^(Space|Arrow)/.test(e.code) || e.ctrlKey) e.preventDefault(); if (e.repeat) return; keys[e.code] = true;
    const a = { KeyF: 'scan', KeyR: 'pulse', KeyX: 'snap', KeyV: 'chase' }[e.code]; if (a) onAct(a);
  });
  addEventListener('keyup', e => { keys[e.code] = false; });
  document.addEventListener('pointerlockchange', () => { const was = locked; locked = document.pointerLockElement === pad; if (was && !locked && playing()) onAct('pause'); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) onAct('hidden'); }); addEventListener('blur', () => onAct('blur'));
  for (const t of ['contextmenu', 'gesturestart', 'dblclick']) document.addEventListener(t, e => e.preventDefault());
  document.addEventListener('touchmove', e => { if (playing()) e.preventDefault(); }, { passive: false });
  home(); return I;
}
