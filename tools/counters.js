// Checks the counters to the four powers: earned by repetition, announced, fair, and with an opening that really exists (T.answer in src/rules.js).
// Empty stage, fixed dice. Real strikes, with the power on the line. Injected by tools/playtest.py.
window.counters = () => {
  const G = game, g = G.g, F = g.F, S = g.S, N = g.net, s = g.strike, C = G.T.answer, V = g.pos.constructor, H = 1 / 60, dice = Math.random, ok = [], bad = [], r = {};
  const check = (yes, text) => (yes ? ok : bad).push(text), step = (t, each) => { for (let i = 0; i < t * 60; i++) { g.lanceT = 99; g.energy = 100; each?.(i); G.step(H); } };
  const stage = () => { let k = 7; Math.random = () => (k = (k * 16807) % 2147483647) / 2147483647; document.getElementById('restart').click(); G.auto = false; F.reset(); g.navy.clear(); g.stage = 2; for (const id of ['slip', 'mass', 'well', 'turn']) g.save.evo[id] = 1; for (const e of S.all) if (e.type === 'warden' || e.type === 'carrier') e.alive = false; N.launchT = 1e9; N.thinkT = 1e9; g.alarmed = true; for (const k in N.mem) N.mem[k] = 0; };
  const at = (x, y, z) => { g.pos.set(x, y, z); g.old.copy(g.pos); g.vel.set(0, 0, 0); g.breached = false; }, on = k => { N.act[k] = { t: 0, pain: 0, raw: 0 }; N.mem[k] = 1; };
  const put = (z, region = 1, o = {}) => F.spawn({ n: 60, at: new V(0, 0, z), shape: 'sphere', order: 'hold', r: 700, region, ...o }), cut = i => { S.relays[i].alive = false; F.setCoord(i, .1); };
  const strike = (x, p) => { g.energy = 100; s.hold(); s.chain = [{ ...x, p }]; s.go(); for (let i = 0; i < 240 && s.run; i++) G.step(H); };
  const use = (p, z = 100000) => { at(0, 0, z + 6000); const f = put(z); step(.05); strike({ f }, p); for (let i = 0; i < f.alive; i++) F.kill(f.m[i], null, 'sub'); step(.1); };

  // ---------- Earned and announced ----------
  stage(); { N.mem.nets = .5; use('slip'); N.evalT = 0; step(.1); check(!N.plan, 'one use is never enough, whatever they remember from the last run'); N.evalT = 1e9; use('slip'); const said = [], radio = g.H.radio; g.H.radio = (w, t) => said.push(t); N.evalT = 0; step(.1); g.H.radio = radio; check(N.plan === 'nets' && !N.act.nets && said.some(t => /nets/.test(t)), 'a repeated power is answered, and they say so first'); let t = 0; for (; t < 600 && !N.act.nets; t++) step(H); check(N.act.nets && t > 300, `the counter comes seconds after the warning (${(t / 60).toFixed(1)} s)`); }
  stage(); { cut(0); cut(1); cut(2); for (let i = 0; i < 4; i++) use('slip'); N.evalT = 0; step(8); check(!N.used.length && N.mem.nets === 0, 'nobody answers what nobody could report'); }

  // ---------- Slip: nets ----------
  const slip = (net, region, station) => { stage(); if (region === 0) cut(0); if (net) on('nets'); const e = S.anchors[1], far = e.pos.clone().setLength(e.pos.length() + 7000); if (station) at(far.x, far.y, far.z); else at(0, 0, 106000); const f = station ? null : put(100000, region); step(.05); g.contain = 50; const n = f?.alive, d = g.pos.clone(); strike(f ? { f } : { e }, 'slip'); return { c: g.contain, lost: f ? n - f.alive : 0, moved: d.distanceTo(g.pos) }; };
  { const a = slip(false, 1), b = slip(true, 1), c = slip(true, 0), d = slip(true, 1, true); r.slip = `${b.c.toFixed(0)} against ${a.c.toFixed(0)} containment from 50`; check(a.c < 30 && b.c > 55 && b.c < 65, 'nets hold a probe that slips through'); check(b.moved > 6000, 'but it still gets through'); check(c.c < 30 && d.c < 30, 'cut-off formations have no nets, and stations none either'); }
  { stage(); on('nets'); at(0, 0, 106000); const f = put(100000); step(.05); g.contain = 94; strike({ f }, 'slip'); check(!g.end && g.contain <= C.netMax, 'nets alone never end a run'); }
  const shells = net => { stage(); if (net) on('nets'); let n = 0; for (let i = 0; i < 40; i++) { F.reset(); at(0, 0, 106000); const f = put(100000); G.step(H); N.thinkT = 0; G.step(H); if (f.order === 'envelop') n++; } return n; }; { const a = shells(false), b = shells(true); check(a > 5 && b === 0, `no shells while the nets are out (${a} of 40 without, ${b} with)`); }

  // ---------- Mass: bracing ----------
  const mass = (brace, power, fed = true) => { stage(); const e = S.anchors[0], q = e.linkFrom; if (brace) on('brace'); if (!fed) { q.alive = false; e.linked = 0; } const p = e.pos.clone().setLength(e.pos.length() + 9000); at(p.x, p.y, p.z); step(.05); const h = e.hp, k = q.hp; strike({ e }, power); return { hit: h - Math.max(0, e.hp), relay: k - Math.max(0, q.hp) }; };
  { const a = mass(false, 'mass'), b = mass(true, 'mass'), n = mass(true, null), c = mass(true, 'mass', false); r.mass = `${b.hit.toFixed(0)} against ${a.hit.toFixed(0)} t, and ${b.relay.toFixed(0)} t on the relay`; check(b.hit < a.hit * .6 && b.hit > n.hit, 'bracing halves a Mass hit, which still beats a plain one'); check(a.relay === 0 && b.relay > 50, 'the relay pays for it'); check(n.relay === 0, 'a plain strike is not passed on'); check(c.hit > a.hit, 'without its relay a station cannot brace'); }

  // ---------- Well: open order ----------
  const well = (spread, region) => { stage(); if (region === 0) cut(0); if (spread) on('spread'); at(0, 0, 106000); const f = put(100000, region), o = [2500, -2500].map(x => F.spawn({ n: 60, at: new V(x, 0, 100000), shape: 'sphere', order: 'hold', r: 700, region })); step(4, () => at(0, 0, 106000)); const n = F.aliveCount; strike({ f }, 'well'); for (let i = 0; i < 1800 && g.powers.wells.length; i++) step(H); step(3); return n - F.aliveCount; };
  { const a = well(false, 1), b = well(true, 1), c = well(true, 0); r.well = `${b} against ${a} of 180 ships`; check(b < a * .8 && b > 15, `open order saves ships from a well, but not all (${b} against ${a})`); check(c > b, `the cut-off fall as before (${c})`); }
  const wall = (spread, region) => { stage(); if (region === 0) cut(0); if (spread) on('spread'); const p = [0, 0, 106000]; at(...p); const f = put(100000, region, { kind: 'bulwark', n: 80, face: new V(0, 0, 1) }); step(4, () => at(...p)); return !!s.wall(g.pos, f.center.clone().add(new V(0, 0, -3000)), null); };
  check(wall(false, 1) && !wall(true, 1), 'shield walls have gaps in open order'); check(wall(true, 0), 'cut-off walls still hold');

  // ---------- Turn: codes ----------
  const turned = (codes, region) => { stage(); if (region === 0) cut(0); if (codes) on('codes'); at(0, 0, 106000); const f = put(100000, region); step(.05); strike({ f }, 'turn'); return f.subverted; };
  { const a = turned(false, 1), b = turned(true, 1), c = turned(true, 0); r.turn = `${b.toFixed(0)} against ${a.toFixed(0)} s`; check(b < a * .5 && b > 8, 'codes find turned ships out sooner, not at once'); check(c > a * .9, 'the cut-off have no codes'); }
  const shots = codes => { stage(); if (codes) on('codes'); at(0, 0, 84000); put(90000); let n = 0; const o = F.onFire; F.onFire = () => n++; step(40, () => { at(0, 0, 84000); g.contain = 0; }); F.onFire = o; return n; }; { const a = shots(false), b = shots(true); check(b < a * .8 && b > 0, `everyone fires less while they check (${b} against ${a} shots)`); }

  g.save.evo = {}; G.apply({}); document.getElementById('restart').click(); Math.random = dice; return { ok, bad, ...r };
};
