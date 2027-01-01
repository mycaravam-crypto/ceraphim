// Checks that the large nodes of the evolution tree do what their text says: each one in a small staged fight, with and without it.
// Injected by tools/playtest.py.
window.builds = () => {
  const G = game, g = G.g, F = g.F, S = g.S, s = g.strike, T = G.T, V = g.pos.constructor, H = 1 / 60, bad = [], seen = {}, ok = (v, t) => { if (!v) bad.push(t); };
  const step = (sec, until = () => false) => { for (let i = 0; i < sec * 60 && !until(); i++) G.step(H); };
  // An empty stage far from the planet, with only these nodes taken
  const stage = (...ids) => { g.save.evo = {}; for (const id of ids) g.save.evo[id] = 1; document.getElementById('restart').click(); G.auto = false; F.reset(); g.navy.clear(); g.stage = 2; g.alarmed = true; g.pos.set(0, 0, 150000); g.vel.set(0, 0, 0); for (const e of S.all) if (e.type === 'warden' || e.type === 'carrier') e.alive = false; g.net.launchT = 1e9; g.lanceT = 1e9; g.contain = 0; };
  const put = (x, y, z, n = 60, kind = 'dart', r = 700) => F.spawn({ n, at: new V(x, y, z), shape: 'sphere', order: 'hold', r, kind });
  const row = n => Array.from({ length: n }, (_, i) => put(i % 2 ? 2500 : -2500, 0, 142000 - i * 5000)), pos = t => t.center || t.pos;
  const draw = (targets, power = {}) => { s.hold(); targets.forEach((t, i) => { G.aim(pos(t)); for (let k = 0; k < 20 && !s.chain.some(x => (x.f || x.e) === t); k++) G.step(H); if (power[i]) s.power(power[i]); }); return s.chain.length; };
  const strike = (targets, power) => { const n = draw(targets, power); s.go(); step(6, () => !s.run); return n; };
  const near = (e, d = 9000) => { g.pos.copy(e.pos).setLength(e.pos.length() + d); g.vel.set(0, 0, 0); };
  const hit = (ids, power, det = 0) => { stage(...ids); const a = S.anchors[1]; S.relays.forEach(r => { r.alive = false; }); a.det = det; near(a); const h = a.hp; strike([a], power && { 0: power }); return h - a.hp; };
  const top = (n, ...ids) => { stage(...ids); const fs = row(n); g.energy = 100; strike(fs, Object.fromEntries(fs.map((_, i) => [i, 'slip']))); return g.stats.topV; };
  const kills = (ids, fs = row(2), power) => { const n = g.stats.ships; strike(fs, power); return g.stats.ships - n; };

  // Propulsion
  { const a = top(4, 'phantom'), b = top(4, 'phantom', 'gather'); seen.gather = b / a; ok(b > a * 1.08, 'gather: the line does not get faster'); }
  { const run = (...ids) => { stage('slip', ...ids); S.relays.forEach(r => { r.alive = false; }); const a = S.anchors[1]; near(a, 12000); const f = put(...a.pos.clone().setLength(a.pos.length() + 7000).toArray()), h = a.hp; strike([f, a], { 0: 'slip' }); return h - a.hp; }, a = run(), b = run('ghost'), c = run('phantom'); seen.ghost = b / a; seen.phantom = c / a; ok(a > 0 && b > a * 1.3, 'ghost: no harder after a Slip'); ok(c > a * 1.1, 'phantom: passing does not add force'); }
  { stage('phantom'); const fs = row(3); draw(fs); ok(s.chain.map(x => x.p || '-').join() === 'slip,slip,-', 'phantom: Slip is not on every target but the last'); s.cancel(); ok(T.slipFree === 0, 'phantom: Slip still loosens containment'); }
  { const h = (...ids) => { stage(...ids); S.relays.forEach(r => { r.alive = false; }); const a = S.anchors[1]; near(a, 12000); const f = put(...a.pos.clone().setLength(a.pos.length() + 9000).add(new V(0, 9000, 0)).toArray()), x = a.hp; strike([f, a], {}); return x - a.hp; }, a = h(), b = h('snap'); seen.snap = b / a; ok(a > 0 && b > a * 1.15 && b < a * 1.45, 'snap: a sharp turn does not hit harder'); }
  { const a = (...ids) => { stage(...ids); const a = S.anchors[1]; S.relays.forEach(r => { r.alive = false; }); near(a); const x = a.hp; strike([a]); return x - a.hp; }; ok(Math.abs(a() - a('snap')) < 1, 'snap: a straight strike hits harder'); }
  { const left = (...ids) => { stage(...ids); g.contain = 50; strike(row(3)); return g.contain; }; seen.exit = left() - left('exit'); ok(seen.exit > 10, 'exit: containment does not fall'); }
  // Close together, and busy: otherwise the network gives it a random order, and a shell opens too wide to hit
  { stage('freefall'); const f = put(0, 0, 141000, 60, 'dart', 300); f.busy = 1e9; G.aim(f.center); g.I.release(); dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW' })); step(3); dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyW' })); seen.freefall = g.stats.ships; ok(g.stats.topV > 5000 && g.stats.ships > 30, `freefall: ${g.stats.topV.toFixed(0)} m/s, ${g.stats.ships} ships cut`); }
  { stage('deep', 'bow'); s.run = { cold: false }; const w = s.width(39600); s.run = null; ok(w > 1.5 && w <= 2, 'bow: the path does not widen'); }
  // Material
  { const left = (...ids) => { stage(...ids); const a = S.anchors[1]; a.det = 3; return g.toll(a); }; ok(left('heart') > left() + .1, 'heart: analyzed structures still take speed'); }
  { const n = (...ids) => { stage(...ids); const a = S.anchors[1], c = a.pos.clone(); for (const y of [1700, -1700]) put(c.x, c.y + y, c.z); near(a); step(.1); strike([a]); step(2); return g.stats.ships; }; const a = n(), b = n('spall'); seen.spall = b - a; ok(b > a + 10, `spall: ${b} ships instead of ${a}`); }
  { const e = (...ids) => { stage(...ids); near(S.anchors[1]); T.regen = 0; g.energy = 50; strike([S.anchors[1]]); return g.energy; }; seen.devour = e('devour') - e(); ok(Math.abs(seen.devour - 15) < 2, `devour: gives ${seen.devour.toFixed(1)}`); }
  { const a = hit([]), m = hit(['mass'], 'mass'), n = hit(['neutron']), p = hit(['spear']), q = hit(['puppet']); seen.neutron = n / a; seen.spear = p / a; seen.puppet = q / a; ok(m > a && n > a * 1.3, 'neutron: Mass is not on the target'); ok(p > a * 1.8, 'spear: not harder'); ok(q < a * .7, 'puppet: not softer'); }
  { stage('spear'); ok(draw(row(3)) === 1, 'spear: more than one target'); s.cancel(); stage('hunger'); ok(T.regen < 9 && T.strikeHarvest > .4, 'hunger: rules'); }
  // Physics
  { const hp = (...ids) => { stage(...ids); const a = S.anchors[1], h = a.hp; S.relays.forEach(r => { r.alive = false; }); g.powers.open(a.pos.clone()); step(5); return h - a.hp; }; seen.tidal = hp('tidal'); ok(hp() === 0 && seen.tidal > 100, 'tidal: wells do not tear at structures'); }
  { stage('after'); g.powers.open(new V(0, 0, 140000)); step(T.wellLife + .3); ok(g.powers.wells.length === 1, 'after: no second collapse'); step(T.wellLife * .5 + .3); ok(g.powers.wells.length === 0, 'after: it never ends'); }
  { stage('exhale'); const w = g.wave; let n = 0; const p = g.X.pulse; g.X.pulse = (...a) => { n++; p(...a); }; strike(row(2)); g.X.pulse = p; ok(n === 1, 'exhale: no pulse after a strike'); }
  { stage('wound'); s.hold(); s.go(); ok(g.powers.wells.length === 1, 'wound: a dash leaves no well'); step(1); }
  { stage('standing'); ok(T.pulseCost === 0 && T.strikeCost === 14 && T.pulseGap === 1.5, 'standing: rules'); }
  { // Breaking a damaged ship has the same price in every build. A pulse that breaks nothing stays free under Standing field, and without the energy it breaks nothing
    const net = (type, e0, ...ids) => { stage(...ids); T.regen = 0; const e = (type === 'carrier' ? S.carriers : S.ships).find(x => x.type === type); e.alive = e.obj.visible = true; e.pos.set(0, 0, 148000); e.pierce(e.pos, new V(1, 0, 0)); g.pulseT = 0; g.energy = e0; const c = g.cue(); g.act('pulse'); return { d: g.energy - e0, broke: !!e.doomed, lit: c === 'pulse' }; };
    for (const [type, want] of [['destroyer', -10], ['carrier', -4]]) for (const ids of [[], ['exhale'], ['crush'], ['standing']]) { const r = net(type, 60, ...ids); ok(r.broke && r.lit && Math.abs(r.d - want) < .01, `${ids[0] || 'no node'}: breaking a ${type} changes energy by ${r.d.toFixed(1)}, not ${want}`); }
    const low = net('destroyer', 20, 'standing'); ok(!low.broke && !low.lit && low.d === 0 && g.pulseT > 0, 'standing: a pulse without the energy must go off free and break nothing'); stage('standing'); g.energy = 50; T.regen = 0; g.act('pulse'); ok(g.energy === 50 && g.pulseT > 0, 'standing: a pulse that breaks nothing is not free'); }
  { const cost = (...ids) => { stage(...ids); T.regen = 0; T.strikeHarvest = 0; const f = put(0, 0, 141000); g.powers.open(f.center.clone()); step(.1); const e = g.energy; strike([f]); return e - g.energy; }; ok(cost() > 6 && cost('orbit') < 1, 'orbit: held formations still cost energy'); }
  // Cognition
  { stage('shared'); const a = S.anchors; for (const e of a) e.det = 2; near(a[1]); G.aim(a[1].pos); step(.1); g.act('scan'); step(2); ok(a.every(e => e.det === 3), 'shared: the others are not analyzed'); }
  { const e = (...ids) => { stage(...ids); T.regen = 0; T.strikeHarvest = 0; const fs = row(2); strike([fs[0]]); const x = g.energy; strike([fs[1]]); return x - g.energy; }; const a = e(), b = e('tempo'); seen.tempo = b / a; ok(a > 6 && b < a * .6, `tempo: ${b.toFixed(1)} instead of ${a.toFixed(1)}`); }
  { stage('still'); g.contain = 50; s.hold(); step(2); ok(g.contain < 40, 'still: containment does not fall'); s.cancel(); }
  { stage('instinct'); ok(T.strikeCost < 2.5 && T.crawl > .3, 'instinct: rules'); }
  { stage('endless'); s.hold(); step(10); const on = s.focus, e = g.energy; step(30); ok(on && e < 70, 'endless: thinking ends or is free'); ok(!s.focus, 'endless: it goes on without energy'); step(1); }
  { stage('orders'); const f = put(0, 0, 143000); step(.1); G.aim(f.center); step(.1); g.act('scan'); step(2); ok(f.subverted > 0, 'orders: scanning does not turn'); }
  // Influence
  { stage('mole', 'turn'); const [r] = S.relays, a = S.anchors.find(x => x.linkFrom === r); near(r); const h = r.hp; strike([r], { 0: 'turn' }); ok(r.hp === h && r.sub > 0, 'mole: Turn does not work on a relay'); ok(!a.linked, 'mole: a turned relay still feeds'); step(T.moleTime + 1); ok(a.linked, 'mole: the relay never comes back'); const b = g.breach(); S.anchors[0].sub = 5; ok(g.breach() < b, 'mole: a turned anchor still holds the shield'); }
  { stage('spread'); const f = put(0, 0, 100000), o = put(6000, 0, 100000); step(.1); g.powers.turn(f, 1); step(1.5); ok(o.subverted > 0, 'spread: the thought does not jump'); step(12); ok(g.powers.wells.length === 0, 'spread'); }
  { stage('feast'); const f = put(0, 0, 100000); step(.1); g.contain = 50; g.energy = 20; T.regen = 0; f.nerve = .05; step(.1); ok(g.energy > 30 && g.contain < 41, 'feast: a broken formation gives nothing'); }
  { stage('puppet'); const fs = row(2); strike(fs); ok(fs.every(f => f.subverted > 0) && g.stats.ships < 5, 'puppet: formations are not turned'); }
  { stage('terror'); ok(T.nerve.seen === .75 && T.nerve.sight === 32000 && T.nerve.vowLast === 1, 'terror: rules'); }
  { const n = (...ids) => { stage('slip', ...ids); const [f] = row(1); step(.1); f.grit = 1; strike([f], { 0: 'slip' }); return f.nerve; }; ok(n('spook') < n() - .3, 'spook: a slip frightens nobody'); }
  { stage('echo'); g.act('pulse'); const a = g.echoT; step(12); g.energy = 100; g.act('pulse'); ok(a === T.echoTime && g.echoT <= 0, 'echo: ready again too soon'); }
  g.save.evo = {}; document.getElementById('restart').click(); return { bad, seen };
};
