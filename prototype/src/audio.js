// CERAPHIM audio: everything is synthesised. The probe is quiet; the civilization is not.
// Graph: voices -> world bus -> hush (finale silence) -+-> glue compressor -> soft clip -> out
//        score, comms -> score bus -------^            |
//        finale voices -> deep bus --------------------+
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = a => a[Math.floor(Math.random() * a.length)];
const EPS = 1e-4;

// max: voices of that name at once. gap: s between two starts. pr: priority when voices run out. dur: longest life, s.
const SPEC = {
  bolt: { max: 4, gap: .05, pr: 1, dur: .16 }, boltHit: { max: 3, gap: .04, pr: 1, dur: .12 },
  foe: { max: 5, gap: .035, pr: 0, dur: .3 }, slugHit: { max: 3, gap: .06, pr: 2, dur: .3 },
  ram: { max: 4, gap: .045, pr: 3, dur: .8 }, groan: { max: 1, gap: 1, pr: 4, dur: 3.2 }, crack: { max: 4, gap: .03, pr: 6, dur: 1.6 }, bigRam: { max: 2, gap: .15, pr: 5, dur: 2.4 },
  explode: { max: 5, gap: .05, pr: 2, dur: 3.2 }, anchorDown: { max: 1, gap: .5, pr: 7, dur: 6 },
  relayDown: { max: 1, gap: .5, pr: 7, dur: 3.6 }, shieldHit: { max: 2, gap: .12, pr: 3, dur: 1.3 },
  shieldCollapse: { max: 1, gap: 1, pr: 8, dur: 5.5 }, breach: { max: 1, gap: .5, pr: 7, dur: 2.8 },
  pulse: { max: 1, gap: .2, pr: 5, dur: 1.7 }, over: { max: 1, gap: .25, pr: 4, dur: 1.4 }, overEnd: { max: 1, gap: .25, pr: 3, dur: .9 },
  scan: { max: 1, gap: .2, pr: 4, dur: 1.4 }, scanDone: { max: 1, gap: .2, pr: 4, dur: .8 }, evolve: { max: 1, gap: .3, pr: 6, dur: 3 },
  no: { max: 1, gap: .15, pr: 3, dur: .24 }, lanceCharge: { max: 1, gap: .5, pr: 6, dur: 3.4 }, lance: { max: 1, gap: .3, pr: 8, dur: 2.6 },
  tether: { max: 2, gap: .3, pr: 5, dur: 1.6 }, tetherBreak: { max: 2, gap: .15, pr: 5, dur: .9 }, adapt: { max: 1, gap: .5, pr: 6, dur: 2 },
  radio: { max: 2, gap: .2, pr: 3, dur: .7 }, detected: { max: 1, gap: 1, pr: 7, dur: 3.6 }, contained: { max: 1, gap: 1, pr: 9, dur: 5 },
  gate: { max: 3, gap: .08, pr: 4, dur: .7 }, seed: { max: 1, gap: 1, pr: 9, dur: 4.6, deep: 1 },
  cut: { max: 2, gap: .5, pr: 10, dur: 6.5, deep: 1 }, flat: { max: 1, gap: 2, pr: 11, dur: 15, deep: 1 },
  impactPlanet: { max: 1, gap: 1, pr: 10, dur: 4, deep: 1 }, through: { max: 1, gap: 1, pr: 10, dur: 8, deep: 1 },
  breakup: { max: 1, gap: 1, pr: 10, dur: 34, deep: 1 }, won: { max: 1, gap: 1, pr: 9, dur: 9, deep: 1 }
};
const MAX_VOICES = 22;

// ---------- One audio graph on any BaseAudioContext, so it can also be rendered offline ----------
function createGraph(ac) {
  const G = (v, to) => { const g = ac.createGain(); g.gain.value = v; if (to) g.connect(to); return g; };
  const F = (type, f, q, to) => { const n = ac.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = q; if (to) n.connect(to); return n; };
  const O = (type, f, to) => { const o = ac.createOscillator(); o.type = type; o.frequency.value = f; o.connect(to); o.start(); return o; };

  // Output chain
  const clip = ac.createWaveShaper(), N = 2049, curve = new Float32Array(N);
  for (let i = 0; i < N; i++) { const x = i / (N - 1) * 2 - 1, a = Math.abs(x); curve[i] = Math.sign(x) * (a < .6 ? a : .6 + .33 * Math.tanh((a - .6) / .33)); } // tops out at .93
  clip.curve = curve; clip.connect(ac.destination);
  const master = G(1, clip), comp = ac.createDynamicsCompressor(); comp.connect(master);
  comp.threshold.value = -15; comp.knee.value = 10; comp.ratio.value = 7; comp.attack.value = .003; comp.release.value = .22;
  // Tone: lows stay weight, not mud. Their harmonics are rebuilt in the mids, so a phone speaker still tells the story.
  const hp = F('highpass', 24, .6, comp), body = F('peaking', 480, .6, hp), shelf = F('lowshelf', 130, .7, body), sum = G(.72, shelf);
  body.gain.value = 5; shelf.gain.value = -8;
  const drive = ac.createWaveShaper(), dc = new Float32Array(N); for (let i = 0; i < N; i++) { const x = i / (N - 1) * 2 - 1; dc[i] = Math.tanh(x * 4) * .7 + (x * x * .5) * (1 - Math.abs(x) * .5); } drive.curve = dc;
  sum.connect(F('lowpass', 150, .5, drive)); drive.connect(F('highpass', 190, .7, F('lowpass', 900, .5, G(.62, comp))));
  const hush = G(1, sum), silence = G(1, hush), world = G(1, silence), duck = G(1, silence), score = G(.6, duck), deep = G(1, sum);

  // Noise and a dark, long room: scale without brightness
  const buf = (sec, ch, fn) => { const n = Math.floor(sec * ac.sampleRate), b = ac.createBuffer(ch, n, ac.sampleRate); for (let c = 0; c < ch; c++) fn(b.getChannelData(c), n); return b; };
  const white = buf(2, 1, (d, n) => { for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1; });
  const brown = buf(5, 1, (d, n) => {
    let y = 0; for (let i = 0; i < n; i++) { y = y * .995 + (Math.random() * 2 - 1) * .07; d[i] = y; }
    const m = Math.floor(ac.sampleRate * .2); for (let i = 0; i < m; i++) { const k = i / m; d[i] = d[i] * k + d[n - m + i] * (1 - k); } // crossfaded, so it loops cleanly
  }); const brownLen = 4.8;
  const room = ac.createConvolver(); room.normalize = true;
  room.buffer = buf(2.6, 2, (d, n) => { let y = 0; for (let i = 0; i < n; i++) { const k = i / n, a = .5 - .43 * k; y += ((Math.random() * 2 - 1) - y) * a; d[i] = y * Math.pow(1 - k, 3) * Math.min(1, i / 400); } });
  const wet = G(.55, silence); room.connect(wet); const send = G(1, room);

  // ---------- Voices ----------
  const live = []; const lastAt = {}; let started = 0, refused = 0;
  function release(v, fade) { // fade out quickly instead of cutting
    const t = ac.currentTime; v.dead = true; v.end = Math.min(v.end, t + fade); v.out.gain.cancelScheduledValues(t); v.out.gain.setTargetAtTime(0, t, fade / 5);
    for (const s of v.src) try { s.stop(t + fade * 1.4); } catch (e) {}
  }
  function sweep(t) {
    for (let i = live.length - 1; i >= 0; i--) if (live[i].end < t) { const v = live[i]; for (const n of v.nodes) n.disconnect(); live.splice(i, 1); }
  }
  function voice(name, o) {
    const s = SPEC[name], t = ac.currentTime; sweep(t);
    if (lastAt[name] !== undefined && t - lastAt[name] < s.gap) { refused++; return null; }
    let same = 0; for (const v of live) if (v.name === name && !v.dead) same++;
    if (same >= s.max) { refused++; return null; }
    let n = 0, low = null; for (const v of live) if (!v.dead) { n++; if (!low || v.pr < low.pr || v.pr === low.pr && v.t < low.t) low = v; }
    if (n >= MAX_VOICES) { if (low.pr >= s.pr) { refused++; return null; } release(low, .03); }
    lastAt[name] = t; started++;
    const d = Math.max(0, o.dist || 0), near = 1 / (1 + d / 5200), out = G(near, null), v = { name, pr: s.pr, t: t + .004, end: t + s.dur + .3, out, src: [], nodes: [out], dead: false };
    let tail = out; if (d > 800) { tail = F('lowpass', clamp(17000 * Math.pow(near, 1.7), 260, 17000), .3); out.connect(tail); v.nodes.push(tail); }
    if (o.pan && ac.createStereoPanner) { const p = ac.createStereoPanner(); p.pan.value = clamp(o.pan, -1, 1) * .8; tail.connect(p); tail = p; v.nodes.push(p); }
    tail.connect(s.deep ? deep : world);
    v.room = k => { const g = G(k, send); tail.connect(g); v.nodes.push(g); }; v.tail = tail; live.push(v); return v;
  }
  // Envelope: linear in, exponential out, then a true zero
  function env(p, t, a, dur, g, hold = 0) { p.setValueAtTime(0, t); p.linearRampToValueAtTime(g, t + a); if (hold) p.setValueAtTime(g, t + a + hold); p.exponentialRampToValueAtTime(Math.max(EPS, g * .001), t + dur); p.linearRampToValueAtTime(0, t + dur + .012); }
  function osc(v, type, f0, f1, dur, g, { at = 0, a = .003, hold = 0, det = 0, to = v.out, lp = 0, curveT = dur } = {}) {
    const t = v.t + at, o = ac.createOscillator(), e = G(0); let head = e; o.type = type; o.detune.value = det; o.frequency.setValueAtTime(f0, t); if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + curveT);
    if (lp) { head = F('lowpass', lp, .5, e); v.nodes.push(head); } o.connect(head); e.connect(to); env(e.gain, t, a, dur, g, hold); o.start(t); o.stop(t + dur + .03); v.src.push(o); v.nodes.push(e); return o;
  }
  function noise(v, type, f0, f1, q, dur, g, { at = 0, a = .003, hold = 0, dark = false, to = v.out } = {}) {
    const t = v.t + at, s = ac.createBufferSource(), f = F(type, f0, q), e = G(0); s.buffer = dark ? brown : white; s.loop = true; if (dark) s.loopEnd = brownLen;
    f.frequency.setValueAtTime(f0, t); if (f1 !== f0) f.frequency.exponentialRampToValueAtTime(f1, t + dur); s.connect(f); f.connect(e); e.connect(to); env(e.gain, t, a, dur, g, hold);
    s.start(t, Math.random() * (dark ? 4 : 1.5)); s.stop(t + dur + .03); v.src.push(s); v.nodes.push(f, e);
  }
  // A blow with weight on big speakers and an audible body on a phone
  function thud(v, f, dur, g, at = 0) { osc(v, 'sine', f * 2.6, f, dur, g, { at, a: .004, curveT: Math.min(.16, dur * .4) }); osc(v, 'triangle', f * 4.5, f * 1.9, dur * .45, g * .32, { at, a: .003, curveT: .12 }); }
  function dip(depth, hold, back) { const p = duck.gain, t = ac.currentTime; p.cancelScheduledValues(t); p.setTargetAtTime(depth, t, .03); p.setTargetAtTime(1, t + hold, back); }
  let hushEnd = 0;
  function quiet(level, hold, back) { const p = hush.gain, t = ac.currentTime; p.cancelScheduledValues(t); p.setTargetAtTime(level, t, .05); p.setTargetAtTime(1, t + hold, back); hushEnd = t + hold; }

  const EV = {
    // Probe: short, clean, controlled
    bolt(v, k) { const d = rnd(.95, 1.05); osc(v, 'sine', 1250 * d, 330, .12, .13 * k, { a: .002 }); osc(v, 'triangle', 2500 * d, 700, .05, .045 * k, { a: .002 }); },
    boltHit(v, k) { osc(v, 'sine', rnd(1500, 1800), 1150, .08, .1 * k); noise(v, 'bandpass', 2600, 1400, 1.5, .05, .1 * k); },
    pulse(v, k) { osc(v, 'sine', 48, 170, .5, .4 * k, { a: .16 }); noise(v, 'bandpass', 180, 900, .9, .45, .32 * k, { a: .2 }); thud(v, 38, 1.1, .5 * k, .3); noise(v, 'lowpass', 900, 90, .4, .95, .5 * k, { at: .3, dark: true }); v.room(.35); dip(.55, .3, .5); },
    over(v) { osc(v, 'sine', 44, 112, 1.25, .34, { a: .35 }); osc(v, 'triangle', 88, 226, 1.1, .1, { a: .4 }); noise(v, 'bandpass', 160, 1100, .8, 1.2, .34, { a: .4 }); v.room(.15); },
    overEnd(v) { osc(v, 'sine', 118, 46, .8, .26, { a: .03 }); noise(v, 'bandpass', 800, 140, .8, .75, .2, { a: .03 }); },
    scan(v) { osc(v, 'sine', 620, 940, 1.25, .055, { a: .25 }); osc(v, 'sine', 934, 1416, 1.25, .03, { a: .3 }); for (let i = 0; i < 6; i++) osc(v, 'sine', 1870, 1870, .05, .03, { at: .1 + i * .19 }); v.room(.3); },
    scanDone(v) { [784, 1175].forEach((f, i) => osc(v, 'sine', f, f, .5, .1, { at: i * .11, a: .004 })); v.room(.35); },
    evolve(v) { [146.8, 220, 329.6, 493.9, 740].forEach((f, i) => { osc(v, 'sine', f * .995, f, 2.5 - i * .24, .1, { at: i * .1, a: .16 }); osc(v, 'triangle', f, f, 1.6 - i * .15, .025, { at: i * .1, a: .3, det: 7 }); }); osc(v, 'sine', 55, 73.4, 2.2, .24, { a: .5 }); v.room(.6); dip(.5, 1.2, .8); },
    no(v) { osc(v, 'triangle', 165, 150, .1, .15, { a: .005 }); osc(v, 'triangle', 139, 124, .12, .13, { at: .09, a: .005 }); },
    ram(v, k) { const s = Math.sqrt(k); thud(v, 52 / Math.max(.8, s) * rnd(.92, 1.1), .42 * s, .52 * Math.min(1.2, s)); noise(v, 'bandpass', 2300, 300, .8, .16, .42 * s); noise(v, 'lowpass', 1100, 120, .4, .5, .55 * s, { dark: true }); v.room(.12); },
    groan(v) { [61, 92, 137].forEach((f, i) => osc(v, 'sawtooth', f * 1.12, f * .8, 2.8 - i * .4, .09 - i * .02, { at: .05 + i * .22, a: .5 })); noise(v, 'bandpass', 420, 130, 2.2, 2.6, .22, { dark: true, a: .4 }); v.room(.5); }, // a hull that holds, just
    crack(v, k) { const f = 1 - k * .62; noise(v, 'highpass', 5200, 1800, .7, .07, .7); noise(v, 'bandpass', 2600 * f, 340 * f, 1.1, .2, .6); thud(v, 74 * f, .7 + k * .6, .8); osc(v, 'triangle', 330 * f, 322 * f, .9, .07, { at: .01, a: .004 }); osc(v, 'triangle', 517 * f, 505 * f, .7, .045, { at: .01, a: .004 }); v.room(.2); }, // one hard blow through a hull; each ship in a line sounds deeper
    bigRam(v, k) { const s = clamp(Math.sqrt(k), .7, 1.6); noise(v, 'bandpass', 3000, 260, .7, .22, .55); thud(v, 34, 1.5, .85 * s); noise(v, 'lowpass', 1400, 60, .4, 2, .9 * s, { dark: true }); [211, 317, 463].forEach((f, i) => osc(v, 'triangle', f, f * .985, .95 - i * .2, .05, { at: .015, a: .006 })); v.room(.35); dip(.4, .5, .7); },
    // Civilization: weapons and structures
    foe(v, k) { const f = rnd(330, 420); osc(v, 'sawtooth', f, f * .32, .2, .085 * k, { lp: 1400, a: .003 }); noise(v, 'bandpass', 900, 350, 1.2, .1, .11 * k); },
    slugHit(v, k) { osc(v, 'triangle', 1040 * rnd(.94, 1.06), 980, .2, .07 * k); osc(v, 'sine', 210, 84, .16, .2 * k); noise(v, 'bandpass', 1800, 700, 1, .06, .15 * k); },
    explode(v, k) { const s = clamp(Math.sqrt(k), .6, 4), d = clamp(.55 + s * .55, .7, 2.9); noise(v, 'lowpass', 2400 / s, 70, .5, d, .85 * Math.min(1.4, .6 + s * .25), { dark: true, a: .006 }); noise(v, 'bandpass', 1500, 260, .7, .18, .24); thud(v, 58 / (1 + s * .22), d * .7, .42 * Math.min(1.5, .7 + s * .25)); if (s > 2) noise(v, 'lowpass', 700, 60, .5, d * .8, .55, { at: .22, dark: true, a: .02 }); v.room(clamp(s * .12, .08, .4)); },
    anchorDown(v) { thud(v, 30, 3, .95); noise(v, 'lowpass', 1600, 50, .4, 4.2, 1, { dark: true, a: .01 }); [.55, 1.15, 1.9].forEach((at, i) => { thud(v, 36 - i * 3, 1.5, .5 - i * .08, at); noise(v, 'lowpass', 1000, 70, .4, 1.6, .55, { at, dark: true }); }); osc(v, 'sawtooth', 146, 49, 4.6, .11, { at: .2, a: .5, lp: 520 }); osc(v, 'sawtooth', 153, 46, 5, .1, { at: .2, a: .7, lp: 460, det: 9 }); v.room(.5); dip(.2, 2, 1.4); },
    relayDown(v) { for (let i = 0; i < 9; i++) osc(v, 'square', 1500 * Math.pow(.8, i) * rnd(.93, 1.07), 1100 * Math.pow(.8, i), .1, .035, { at: .05 + i * .1, lp: 2200 }); thud(v, 42, 1.8, .7); noise(v, 'lowpass', 1700, 70, .4, 2.2, .8, { dark: true }); osc(v, 'triangle', 880, 58, 2.6, .1, { a: .02 }); v.room(.45); dip(.25, 1.1, 1); },
    shieldHit(v, k) { [174, 261, 392].forEach((f, i) => osc(v, 'sine', f * 1.02, f * .97, 1.1 - i * .25, .13 * Math.min(1.5, k), { a: .005 })); noise(v, 'bandpass', 700, 220, 2, .5, .4 * Math.min(1.5, k)); v.room(.4); },
    shieldCollapse(v) { osc(v, 'sine', 523, 33, 3.6, .24, { a: .06 }); osc(v, 'triangle', 784, 41, 3.8, .09, { a: .1, det: -11 }); noise(v, 'bandpass', 1900, 80, .8, 3.6, .6, { a: .1 }); thud(v, 29, 2.8, .95, 1.5); noise(v, 'lowpass', 900, 45, .4, 3.6, 1, { at: 1.5, dark: true }); v.room(.6); dip(.12, 3, 1.6); },
    breach(v) { noise(v, 'bandpass', 420, 2400, 1, .36, .4, { a: .25 }); thud(v, 34, 1.8, .85, .3); noise(v, 'lowpass', 2000, 60, .4, 2.1, .85, { at: .3, dark: true }); [277, 415, 587].forEach(f => osc(v, 'triangle', f, f * .5, 1.3, .07, { at: .3 })); v.room(.45); dip(.3, .9, .9); },
    lanceCharge(v) { osc(v, 'sawtooth', 55, 220, 3.2, .16, { a: 2.7, lp: 900 }); osc(v, 'sine', 110, 659, 3.2, .1, { a: 2.7 }); osc(v, 'sine', 111.5, 676, 3.2, .1, { a: 2.7 }); for (let i = 0, at = .1, g = .42; at < 3.05; i++) { osc(v, 'triangle', 440, 415, .07, .07, { at }); at += g; g = Math.max(.07, g * .84); } v.room(.2); },
    lance(v) { osc(v, 'sawtooth', 740, 52, .9, .3, { a: .003, lp: 2200 }); noise(v, 'bandpass', 2600, 240, .6, .75, .75); thud(v, 32, 2, .9); noise(v, 'lowpass', 1200, 50, .4, 2.3, .8, { at: .04, dark: true }); v.room(.5); dip(.3, .7, .8); },
    tether(v) { osc(v, 'sawtooth', 73.4, 77.8, 1.5, .15, { a: .3, lp: 620 }); osc(v, 'sawtooth', 77.8, 73.4, 1.5, .14, { a: .4, lp: 560 }); osc(v, 'sine', 466, 440, 1.3, .06, { a: .25 }); noise(v, 'bandpass', 320, 520, 4, 1.4, .4, { a: .3 }); },
    tetherBreak(v) { osc(v, 'triangle', 980, 90, .3, .22, { a: .002 }); noise(v, 'highpass', 2400, 900, .5, .12, .16); osc(v, 'sine', 130, 55, .6, .3); v.room(.3); },
    adapt(v) { [0, .22, .44].forEach((at, i) => { osc(v, 'square', [311, 311, 220][i], [311, 311, 220][i], i > 1 ? .8 : .15, .075, { at, a: .006, lp: 1100, hold: .06 }); osc(v, 'square', [329.6, 329.6, 233][i], [329.6, 329.6, 233][i], i > 1 ? .8 : .15, .06, { at, a: .006, lp: 950, hold: .06 }); }); thud(v, 45, 1.1, .4, .44); v.room(.4); },
    radio(v) { noise(v, 'bandpass', 1700, 1500, 2.5, .08, .22); osc(v, 'sine', 1320, 1320, .05, .055, { at: .07 }); babble(v, .13, .42, .1); },
    detected(v) { [0, 1.1].forEach(at => { osc(v, 'sawtooth', 146.8, 196, .95, .15, { at, a: .22, hold: .3, lp: 760 }); osc(v, 'sawtooth', 148.3, 198.5, .95, .13, { at, a: .22, hold: .3, lp: 700 }); }); osc(v, 'sine', 36.7, 36.7, 3.3, .5, { a: .5 }); osc(v, 'triangle', 73.4, 73.4, 3, .13, { a: .6 }); v.room(.6); },
    contained(v) { [146.8, 155.6, 220].forEach((f, i) => osc(v, 'sawtooth', f, f * .5, 4.4, .1, { a: .05 + i * .06, lp: 640 })); noise(v, 'bandpass', 900, 70, 1, 3, .5, { a: .02 }); thud(v, 31, 3.2, .9, .15); thud(v, 31, 1.6, .55, 1.3); osc(v, 'sine', 55, 27, 4.6, .4, { a: .3 }); v.room(.6); dip(.08, 4, 2); },
    // Core Ignition: a gate passed clean climbs a scale; the seed is one falling note into the core
    gate(v, k) { const f = 330 * Math.pow(2, clamp(k - .5, 0, .6) * 2); noise(v, 'bandpass', 500, 2600, .8, .26, .3, { a: .05 }); osc(v, 'sine', f, f, .55, .13); osc(v, 'triangle', f * 1.5, f * 1.5, .4, .04); v.room(.3); },
    seed(v) { osc(v, 'sine', 880, 55, 2, .16, { a: .3 }); osc(v, 'sine', 1318, 82, 2, .05, { a: .4 }); osc(v, 'sine', 41, 41, 2.6, .5, { at: 1.9, a: .4, hold: .6 }); noise(v, 'lowpass', 120, 700, .6, 2, .25, { a: 1.6, dark: true }); dip(.25, 2, 1.2); },
    // The Cut: one clean high note drawn across the world, and a floor that drops a little
    cut(v) { [1318, 1322, 1976].forEach((f, i) => osc(v, 'sine', f, f * .5, 5.5 - i * .6, .06 - i * .012, { at: i * .05, a: .25 })); noise(v, 'bandpass', 6200, 2400, 9, 3.4, .16, { a: .3 }); osc(v, 'sine', 49, 31, 4.6, .5, { at: 2.6, a: .08 }); v.room(.7); dip(.1, 3.5, 2); },
    // The foil: every tone of the world slides down into one, and that one goes out
    flat(v) { [98, 147, 196, 294, 392, 587].forEach((f, i) => osc(v, 'sine', f, 36.7, 13 - i * .5, .1 - i * .012, { at: i * .12, a: 1.4, curveT: 11 })); noise(v, 'bandpass', 2400, 60, 2.5, 12, .3, { a: 2.5, dark: true }); osc(v, 'sine', 2637, 2637, 7, .012, { a: 2 }); v.room(.8); dip(.06, 9, 3); },
    // Finale: these run on the deep bus, outside the silence
    impactPlanet(v) { noise(v, 'bandpass', 2600, 200, .6, .3, .7); thud(v, 27, 3.4, 1.1); noise(v, 'lowpass', 1500, 36, .4, 3.7, 1.3, { dark: true }); osc(v, 'sine', 61, 28, 3, .4, { at: .1, a: .05 }); dip(0, 3, 2); },
    through(v) { // the other end of every sound: nothing, then one note
      for (const x of live) if (x !== v && !x.dead) release(x, .12);
      quiet(.012, 7, 2.5); osc(v, 'sine', 36.7, 36.7, 6, .5, { at: 1.6, a: 1.8, hold: .8 }); osc(v, 'sine', 73.4, 73.4, 5.4, .16, { at: 1.8, a: 2 }); osc(v, 'sine', 110.2, 110.2, 4.6, .035, { at: 2.2, a: 1.8 });
    },
    breakup(v) {
      quiet(.05, 30, 3); osc(v, 'sine', 32.7, 27.5, 31, .3, { a: 3, hold: 17 }); osc(v, 'triangle', 65.4, 55, 30, .06, { a: 5, hold: 14 });
      [[0, 1.1, 5], [4.6, .8, 4.5], [8.2, .95, 5], [10.4, .5, 3], [12.6, 1.25, 8], [18.2, .8, 6], [22.4, .62, 6], [27, .45, 5.5]].forEach(([at, g, d]) => {
        osc(v, 'sine', 58, 26 + rnd(0, 4), d * .8, .62 * g, { at, a: .05, curveT: .7 }); osc(v, 'triangle', 116, 61, d * .4, .13 * g, { at, a: .04, curveT: .5 }); noise(v, 'lowpass', 380, 38, .5, d, .95 * g, { at, a: .09, dark: true });
      });
      noise(v, 'lowpass', 90, 140, .6, 30, .32, { a: 8, hold: 10, dark: true });
    },
    won(v) { [[73.4, 0], [110, .4], [146.8, .9], [220, 1.5], [293.7, 2.2], [329.6, 3]].forEach(([f, at], i) => { osc(v, 'sine', f, f, 8.2 - at, .15 - i * .015, { at, a: 1.4 }); osc(v, 'triangle', f, f, 7.6 - at, .022, { at, a: 1.8, det: i % 2 ? 6 : -6 }); }); osc(v, 'sine', 36.7, 36.7, 8, .3, { a: 1.6 }); }
  };
  // Speech-like syllables: voices you can hear but not understand
  function babble(v, at, len, g) {
    let t = at; const base = rnd(105, 175), f1 = F('bandpass', 700, 5, v.out); v.nodes.push(f1); const f2 = F('bandpass', 1700, 7, v.out); v.nodes.push(f2);
    while (t < at + len) { const d = rnd(.05, .13), a = v.t + t; f1.frequency.setTargetAtTime(rnd(380, 900), a, .012); f2.frequency.setTargetAtTime(rnd(1100, 2300), a, .012); const f = base * rnd(.9, 1.15); osc(v, 'sawtooth', f, f * .93, d, g, { at: t, a: .012, to: f1 }); osc(v, 'sawtooth', f, f * .93, d, g * .8, { at: t, a: .012, to: f2 }); t += d + rnd(.01, .07); }
  }

  // ---------- Probe: a restrained hum that only tells you your own state ----------
  const humG = G(0, silence), humL = F('lowpass', 240, .4, humG), h1 = O('sine', 48, humL), hg = G(.28, humL), h2 = O('triangle', 96.4, hg);
  const loop = (b, end) => { const s = ac.createBufferSource(); s.buffer = b; s.loop = true; if (end) s.loopEnd = end; s.start(); return s; };
  const airG = G(0, silence), airF = F('bandpass', 300, .7, airG); loop(brown, brownLen).connect(airF);                      // speed, and hulls going past
  const conG = G(0, silence), conF = F('lowpass', 420, 1, conG); O('sawtooth', 73.4, conF); const c2 = O('sawtooth', 74.2, conF); // containment: two notes grinding together
  // ---------- Score beds ----------
  const padG = G(0, score), padF = F('lowpass', 160, .8, padG), pads = [[1, 0, .5], [1, 9, .4], [1.5, -6, .3], [2, 4, .22]].map(([m, det, g]) => { const o = O('sawtooth', 36.7 * m, G(g, padF)); o.detune.value = det; return { o, m }; });
  const strG = G(0, score), strF = F('bandpass', 900, .6, strG), strs = [[8, 0], [8.02, 5], [8.48, -4], [12, 3]].map(([m, det]) => { const o = O('sawtooth', 36.7 * m, G(.16, strF)); o.detune.value = det; return { o, m }; });
  const trem = G(0, strG.gain); O('sine', 6.2, trem); padG.connect(G(.25, send)); strG.connect(G(.5, send));
  const bedNodes = { padG, strG, humG };

  // Sequenced notes, light and separately capped by the sequencer itself
  const seqBus = G(1, score); seqBus.connect(G(.22, send));
  function note(t, type, f0, f1, dur, g, lp, a = .004) { const o = ac.createOscillator(), e = G(0, seqBus), f = F('lowpass', lp, 1.2, e); o.type = type; o.frequency.setValueAtTime(f0, t); if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + Math.min(dur, .12)); o.connect(f); env(e.gain, t, a, dur, g); o.start(t); o.stop(t + dur + .03); o.onended = () => { f.disconnect(); e.disconnect(); }; }
  function tick(t, f, dur, g, q = 1.2) { const s = ac.createBufferSource(), b = F('bandpass', f, q), e = G(0, seqBus); s.buffer = white; s.connect(b); b.connect(e); env(e.gain, t, .002, dur, g); s.start(t, Math.random() * 1.7); s.stop(t + dur + .03); s.onended = () => { b.disconnect(); e.disconnect(); }; }

  const ROOTS = [0, 0, -4, -2, 0, 0, 1, -2], OST = [0, 0, 12, 0, 7, 0, 12, 1, 0, 0, 12, 0, 8, 7, 3, 1], DR = 36.708;
  const st = { stage: 0, intensity: 0, speed: 0, boosting: false, energy: 1, contain: 0, near: 0, silence: 0 };
  let nextT = 0, stepN = 0, heat = 0, ctl = 0, comms = 2, lastStage = 0, alarm = 0;
  const to = (p, v, tc) => p.setTargetAtTime(v, ac.currentTime, tc);
  const semi = n => DR * Math.pow(2, n / 12);
  function seqStep(t, sp) {
    const s = stepN % 16, bar = Math.floor(stepN / 16), root = ROOTS[Math.floor(bar / 2) % ROOTS.length], sg = st.stage, h = heat; stepN++;
    if (s === 0 && bar % 2 === 0) { for (const { o, m } of pads) o.frequency.setTargetAtTime(semi(root) * m, t, .25); for (const { o, m } of strs) o.frequency.setTargetAtTime(semi(root) * m, t, .4); }
    if (sg < 1) { if (s === 0 && bar % 2 === 0) note(t, 'sine', semi(24 + pick([0, 7, 1])), semi(24), 3, .05, 900, .5); return; }
    if (sg > 3) return;
    // Low motor: the machine waking up
    const dens = sg === 1 ? (s % 4 === 0 || (h > .45 && s % 2 === 0)) : (s % 2 === 0 || h > .4);
    if (dens) note(t, 'sawtooth', semi(root + OST[s] + 12), semi(root + OST[s] + 12), sp * 1.5, (s % 4 ? .1 : .16) * (.6 + h * .6), 260 + h * 620 + (s % 4 ? 0 : 180));
    // Drums
    if (sg >= 1 && (s === 0 || (sg > 1 && s === 10) || (sg > 2 && (s === 6 || s === 14)))) { note(t, 'sine', 118, 44, .42, .34 + .16 * h, 600); note(t, 'triangle', 200, 82, .16, .1 + .06 * h, 900); }
    if (sg > 1 && (s === 4 || s === 12)) tick(t, 420, .2, .22 + .12 * h);
    if (sg > 1 && h > .3 && s % 2) tick(t, 3600, .035, .035 + .03 * h, 2);
    if (sg > 2 && s % 4 === 3) tick(t, 700, .09, .13 + .06 * h);
    if (sg > 1 && h > .55 && bar % 2 && s === 0) for (const n of [24, 31, 25]) note(t, 'sawtooth', semi(root + n), semi(root + n), 1.6, .035 + .02 * sg, 700 + h * 500, .25);
  }
  function chatter() { // enemy traffic, quiet and off to one side
    const t = ac.currentTime + .02, k = .4 + .6 * heat;
    if (Math.random() < .5) { const f = pick([1175, 1397, 1568, 988]); for (let i = 0, a = 0; i < 2 + Math.random() * 5; i++) { const d = pick([.03, .03, .08]); note(t + a, 'sine', f, f, d, .022 * k, 4000); a += d + .045; } }
    else { const f = rnd(130, 190); for (let i = 0, a = 0; i < 4 + Math.random() * 6; i++) { const d = rnd(.05, .12), g = f * rnd(.88, 1.15); note(t + a, 'sawtooth', g, g, d, .03 * k, rnd(700, 1600), .012); a += d + rnd(.01, .05); } }
  }
  function update(dt, s) {
    if (s) for (const k in st) if (s[k] !== undefined && s[k] === s[k]) st[k] = s[k];
    const t = ac.currentTime, sg = st.stage;
    if (sg < lastStage) { for (const v of live) if (!v.dead) release(v, .2); for (const p of [hush.gain, duck.gain]) { p.cancelScheduledValues(t); p.setTargetAtTime(1, t, .2); } stepN = 0; }
    lastStage = sg; heat += (clamp(st.intensity, 0, 1) - heat) * (1 - Math.exp(-dt * (st.intensity > heat ? 1.6 : .35)));
    if ((ctl -= dt) <= 0) { // parameters at 20 Hz are enough and keep the automation lists short
      ctl = .05; const v = clamp(st.speed / 9000, 0, 1.3), od = st.boosting ? 1 : 0, low = st.energy < .2 ? 1 : 0, c = clamp(st.contain, 0, 1), i = heat;
      to(silence.gain, Math.pow(1 - clamp(st.silence, 0, 1), 2) * .995 + .005, .12);
      to(humG.gain, .05 + v * .07 + od * .04, .2); to(h1.frequency, 46 + v * 34 + low * rnd(-3, 3), .15); to(h2.frequency, 92.6 + v * 69, .15); to(humL.frequency, 180 + v * 260, .2);
      to(airG.gain, Math.min(.42, v * v * .16 + od * .06 + st.near * .2 * Math.min(1, v * 3)), .12); to(airF.frequency, 220 + v * 620 + st.near * 300, .15);
      to(conG.gain, c * c * .17, .2); to(c2.frequency, 74 + c * 4.6, .3); to(conF.frequency, 240 + c * 560, .3);
      const pg = [.13, .17, .2, .25, 0][sg] ?? 0; to(padG.gain, pg * (.8 + i * .35), 1.2); to(padF.frequency, [110, 170, 230, 300, 90][sg] + i * 260, .8);
      const sgv = [0, 0, .05, .15, 0][sg] * (.35 + .65 * i); to(strG.gain, sgv, 1.4); to(trem.gain, sgv * .45, 1.4); to(strF.frequency, 700 + i * 800, 1);
    }
    const sp = 60 / [76, 92, 104, 118, 70][sg] / 4; if (nextT < t) nextT = t + .03;
    for (let n = 0; nextT < t + .14 && n < 4; n++) { seqStep(nextT, sp); nextT += sp; }
    if (sg > 0 && sg < 4 && st.silence < .5 && (comms -= dt) <= 0) { chatter(); comms = rnd(.6, 1.5) * [9, 4.6, 2.6, 1.4][sg] * (1.25 - heat * .6); }
    if (sg === 3 && st.silence < .5 && (alarm -= dt) <= 0) { alarm = 4.6; for (let i = 0; i < 2; i++) { note(t + .03 + i * .62, 'sawtooth', 293.7, 293.7, .5, .035, 900, .05); note(t + .03 + i * .62 + .29, 'sawtooth', 233, 233, .5, .035, 800, .05); } }
    sweep(t);
  }
  function play(name, o = {}) { const v = SPEC[name] && voice(name, o); if (v) EV[name](v, clamp(o.k ?? 1, .05, 40)); return !!v; }
  return { ac, master, update, play, beds: bedNodes, stats: () => ({ live: live.filter(v => !v.dead).length, started, refused }), stop() { for (const v of live) if (!v.dead) release(v, .1); } };
}

export function createAudio() {
  let g = null, on = true;
  const safe = fn => { try { return fn(); } catch (e) { console.warn('audio', e); } };
  const A = {
    events: Object.keys(SPEC), graph: createGraph,
    unlock() {
      if (g) { A.resume(); return; }
      safe(() => { const C = globalThis.AudioContext || globalThis.webkitAudioContext; if (!C) return; const ac = new C({ latencyHint: 'interactive' }); g = createGraph(ac); g.master.gain.value = on ? 1 : 0; ac.resume?.()?.catch?.(() => {}); });
    },
    get enabled() { return on; },
    set enabled(v) { on = !!v; if (g) g.master.gain.setTargetAtTime(on ? 1 : 0, g.ac.currentTime, .04); },
    suspend() { g?.ac.suspend?.()?.catch?.(() => {}); },
    resume() { if (g && g.ac.state !== 'running') g.ac.resume?.()?.catch?.(() => {}); },
    update(dt, s) { if (g && on && g.ac.state === 'running') safe(() => g.update(dt, s)); },
    play(name, o) { return !!(g && on && g.ac.state === 'running' && safe(() => g.play(name, o))); },
    stop() { if (g) safe(() => g.stop()); }
  };
  return A;
}
