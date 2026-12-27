// Turns keys, mouse and thumbs into one small state object. Knows nothing about the game.
import { opt } from './rules.js';
const $ = id => document.getElementById(id), clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function createInput({ onAct, onTouch, playing }) {
  const keys = {}, pad = $('pad'), stickE = $('stick'), knob = stickE.firstElementChild;
  const stick = { id: 0, x: 0, y: 0, ox: 0, oy: 0 }, look = { id: 0, x: 0, y: 0, t: 0, vx: 0, vy: 0 }, coast = { x: 0, y: 0 }, mouse = { x: 0, y: 0 };
  let touch = matchMedia('(pointer:coarse)').matches, locked = false, mouseHold = false, holdId = 0;
  const I = {
    dx: 0, dy: 0, slow: 1,                                        // look, in radians, taken and cleared by the game
    get x() { return clamp(k('KeyD', 'ArrowRight') - k('KeyA', 'ArrowLeft') + stick.x, -1, 1); },
    get z() { return clamp(k('KeyW', 'ArrowUp') - k('KeyS', 'ArrowDown') - stick.y, -1, 1); },
    get y() { return k('Space', 'Rise') - k('KeyC', 'Sink'); },
    get roll() { return k('KeyQ') - k('KeyE'); },
    get push() { return mouseHold || !!holdId || !!(keys.ShiftLeft || keys.ShiftRight); }, // Strike held: inside a shaft it means full speed
    get brake() { return !!keys.KeyX; },
    get touch() { return touch; }, get locked() { return locked; }, get aiming() { return !!(look.id || stick.id); },
    // Without pointer lock (refused in some frames) the cursor's offset from the centre steers instead
    frame(dt) {
      if (coast.x || coast.y) { turn(coast.x * dt, coast.y * dt, 1); const k = Math.exp(-5 * dt); coast.x *= k; coast.y *= k; if (Math.hypot(coast.x, coast.y) < .05) coast.x = coast.y = 0; } // a flick carries the view on
      if (!touch && !locked) { const f = v => Math.abs(v) < .07 ? 0 : v; turn(f(mouse.x) * 900 * dt, f(mouse.y) * 700 * dt, .0018); }
    },
    lock() { if (touch) return; try { pad.requestPointerLock?.()?.catch?.(() => {}); } catch (e) {} },
    release() { for (const c in keys) keys[c] = false; mouseHold = false; holdId = stick.id = look.id = 0; stick.x = stick.y = I.dx = I.dy = coast.x = coast.y = 0; home(); $('strike').classList.remove('on'); if (document.pointerLockElement) document.exitPointerLock(); },
    press(code, on) { keys[code] = on; }
  };
  const k = (a, b) => (keys[a] || keys[b] ? 1 : 0);
  function home() { stickE.style.left = stickE.style.top = ''; stickE.classList.add('idle'); if (knob) knob.style.transform = ''; }
  function turn(x, y, g) { g *= opt.sens * I.slow; I.dx -= x * g; I.dy -= y * g * (opt.inv ? -1 : 1); }
  function grab(e) { look.id = e.pointerId; look.x = e.clientX; look.y = e.clientY; look.t = e.timeStamp; look.vx = look.vy = coast.x = coast.y = 0; }
  // Gain follows the finger's speed in px/ms, not the distance per event, so 60 and 120 Hz screens feel the same
  function drag(e) {
    const dx = e.clientX - look.x, dy = e.clientY - look.y, ms = clamp(e.timeStamp - look.t, 1, 50), g = .0046 * (1 + Math.min(1, Math.hypot(dx, dy) / ms / 1.4)), k = 1 - Math.exp(-ms / 30);
    look.x = e.clientX; look.y = e.clientY; look.t = e.timeStamp; look.vx += (dx * g / ms * 1000 - look.vx) * k; look.vy += (dy * g / ms * 1000 - look.vy) * k; if (playing()) turn(dx, dy, g);
  }
  function letGo(e, flick) { look.id = 0; const v = Math.hypot(look.vx, look.vy); if (!flick || !playing() || v < 3 || e.timeStamp - look.t > 60) return; const k = Math.min(v - 3, 3.2) / v; coast.x = look.vx * k; coast.y = look.vy * k; }
  function setTouch(on) { if (touch !== on) { touch = on; onTouch(on); } }

  pad.addEventListener('pointerdown', e => {
    if (!playing()) { onAct('tap'); return; } e.preventDefault();
    if (e.pointerType === 'mouse') { setTouch(false); if (!locked) I.lock(); if (e.button === 0) { mouseHold = true; onAct('hold'); } if (e.button === 2) onAct('scan'); return; }
    setTouch(true);
    if (e.clientX < innerWidth * .45 && !stick.id) { stick.id = e.pointerId; stick.ox = clamp(e.clientX, 70, innerWidth); stick.oy = clamp(e.clientY, 70, innerHeight - 70); stickE.classList.remove('idle'); stickE.style.left = stick.ox + 'px'; stickE.style.top = stick.oy + 'px'; }
    else if (!look.id) grab(e);
  });
  addEventListener('pointermove', e => {
    if (e.pointerType === 'mouse') { mouse.x = e.clientX / innerWidth * 2 - 1; mouse.y = e.clientY / innerHeight * 2 - 1; if (locked && playing()) turn(e.movementX, e.movementY, .0018); return; }
    if (e.pointerId === stick.id) {
      let x = (e.clientX - stick.ox) / 52, y = (e.clientY - stick.oy) / 52; const m = Math.hypot(x, y); if (m > 1) { x /= m; y /= m; }
      const c = v => Math.abs(v) < .12 ? 0 : Math.sign(v) * ((Math.abs(v) - .12) / .88) ** 1.3; stick.x = c(x); stick.y = c(y); if (knob) knob.style.transform = `translate(${x * 40}px,${y * 40}px)`;
    } else if (e.pointerId === look.id) drag(e);
  });
  for (const t of ['pointerup', 'pointercancel']) addEventListener(t, e => {
    if (e.pointerType === 'mouse') { if (mouseHold && (e.button === 0 || t === 'pointercancel')) { mouseHold = false; onAct(t === 'pointerup' ? 'go' : 'cancel'); } return; }
    if (e.pointerId === stick.id) { stick.id = 0; stick.x = stick.y = 0; home(); }
    if (e.pointerId === look.id) letGo(e, t === 'pointerup' && e.pointerId !== holdId);
    if (e.pointerId === holdId) { holdId = 0; $('strike').classList.remove('on'); onAct(t === 'pointerup' ? 'go' : 'cancel'); }
  });
  // The thumb that holds Strike also sweeps: the same drag moves the view
  $('strike').addEventListener('pointerdown', e => { e.preventDefault(); if (e.pointerType === 'mouse') { mouseHold = true; onAct('hold'); return; } holdId = e.pointerId; if (!look.id) grab(e); $('strike').classList.add('on'); onAct('hold'); });
  for (const a of ['scan', 'pulse', 'snap']) $(a).addEventListener('pointerdown', e => { e.preventDefault(); onAct(a); });
  for (const b of $('powers').children) b.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); onAct('p:' + b.dataset.p); });
  for (const [id, code] of [['rise', 'Rise'], ['sink', 'Sink']]) { $(id).addEventListener('pointerdown', e => { e.preventDefault(); keys[code] = true; }); for (const t of ['pointerup', 'pointercancel', 'pointerleave']) $(id).addEventListener(t, () => { keys[code] = false; }); }
  addEventListener('keydown', e => {
    if (e.code === 'Escape' || e.code === 'KeyP') { if (!e.repeat) onAct(e.code === 'Escape' ? 'escape' : 'pause'); return; }
    if (e.code === 'KeyT' || e.code === 'Tab' && playing()) { e.preventDefault(); if (!e.repeat) onAct('evolve'); return; }
    if (!playing()) { if (e.code === 'Space' || e.code === 'Enter') onAct('skip'); return; }
    if (/^(Space|Arrow)/.test(e.code) || e.ctrlKey) e.preventDefault(); if (e.repeat) return; keys[e.code] = true;
    const a = { KeyF: 'scan', KeyR: 'pulse', KeyX: 'snap', KeyV: 'chase', Digit1: 'p:slip', Digit2: 'p:mass', Digit3: 'p:well', Digit4: 'p:turn' }[e.code]; if (a) onAct(a);
  });
  addEventListener('keyup', e => { keys[e.code] = false; });
  document.addEventListener('pointerlockchange', () => { const was = locked; locked = document.pointerLockElement === pad; if (was && !locked && playing()) onAct('pause'); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) onAct('hidden'); }); addEventListener('blur', () => onAct('blur'));
  for (const t of ['contextmenu', 'gesturestart', 'dblclick']) document.addEventListener(t, e => e.preventDefault());
  document.addEventListener('touchmove', e => { if (playing()) e.preventDefault(); }, { passive: false });
  home(); return I;
}
