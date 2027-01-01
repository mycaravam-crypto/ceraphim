// Checks the navy (src/navy.js): what a strike does to a warship, and how the squadrons defend. Injected by tools/playtest.py.
window.navy = () => {
  const G = game, g = G.g, F = g.F, S = g.S, N = g.navy, V = g.pos.constructor, T = G.T, bad = [], ok = (v, t) => { if (!v) bad.push(t); };
  const step = (s, each) => { for (let i = 0; i < s * 60; i++) { g.contain = 0; g.energy = 100; G.step(1 / 60); each?.(); } };
  const bow = e => new V(0, 0, 1).applyQuaternion(e.obj.quaternion), start = () => { document.getElementById('restart').click(); G.auto = false; F.reset(); g.stage = 1; g.met = 0; g.decoded = true; for (const w of S.wardens) w.alive = false; }, P = () => N.squads[0], count = s => s.ships.filter(N.up).length;
  // From `from`, a strike through the given ships, in order
  const strike = (from, ...list) => { g.pos.copy(from); g.vel.set(0, 0, 0); g.strike.wake = null; g.strike.hold(); g.strike.chain = list.map(e => ({ e, p: null })); g.strike.go(); let n = 0; while (g.strike.run && n++ < 900) { g.contain = 0; G.step(1 / 60); } };
  const beside = (e, d) => { const b = bow(e); return e.pos.clone().addScaledVector(new V(0, 1, 0).cross(b).normalize(), d); }, off = new V(0, 20000, 170000);

  start(); g.pos.copy(off); g.vel.set(0, 0, 0); step(1); { const s = P(), D = s.ships.filter(e => e.type === 'destroyer');
    ok(s.ships.length === 6 && D.length === 2, 'the picket is not two destroyers and four corvettes'); ok(S.ships.filter(e => e.alive).length === 14, 'the carriers\' escorts are not waiting for the alarm');
    const way = g.pos.clone().sub(s.center).normalize(); ok(s.ships.every(e => Math.abs(bow(e).dot(way)) < .5), 'the battle line does not show its side');
    const d = D[0]; strike(beside(d, 9000), d); ok(d.alive && !d.doomed && d.lame, 'a strike from the side must cripple a destroyer'); step(4); ok(d.alive && count(s) === 6, 'a crippled destroyer sank by itself');
    ok(s.ships.some(e => e.tactic === 'Standing by'), 'nobody stands by the crippled ship'); strike(beside(d, 9000), d); ok(d.doomed, 'a second strike must finish a crippled ship'); }

  // Along the line: everything in one strike, and it burns only after the probe is through
  start(); g.pos.copy(off); step(1); { const s = P(), l = s.ships, e = l[0], z = l[5], from = e.pos.clone().sub(z.pos).setLength(9000).add(e.pos); strike(from, e, z); const hit = l.filter(x => x.doomed).length, early = l.filter(x => !x.alive).length;
    ok(hit >= 5, `a strike along the line took only ${hit} of 6`); ok(!early, 'ships went up before the probe was through'); ok(N.best >= 5, 'the strike was not counted'); const order = []; step(6, () => { for (const x of l) if (!x.alive && !order.includes(x)) order.push(x); }); ok(order.length >= 5, 'they did not go up'); ok(order.indexOf(e) < order.indexOf(z) || !order.includes(z), 'they went up in the wrong order'); ok(N.open, 'they learned nothing from a raked line'); }

  // Open order: the next line no longer fits one strike
  { const s = N.squads[1]; s.believed.copy(g.pos); step(40); const l = s.ships.filter(N.able), a = l[0].pos, b = l[l.length - 1].pos, dir = b.clone().sub(a).normalize(), wide = Math.max(...l.map(e => e.pos.clone().sub(a).cross(dir).length())); ok(l.length > 2 && wide > 900, `open order is still a line, ${wide.toFixed(0)} m wide`); }

  // Scanned: the strike finds the reactor from any side
  start(); g.pos.copy(off); step(1); { const d = P().ships.find(e => e.type === 'destroyer'); d.det = 3; strike(beside(d, 9000), d); ok(d.doomed, 'a scanned destroyer must die from the side'); }

  // A salvo is fired together, hurts, and breaks off when one of them is hit
  const salvo = cut => { start(); const s = P(); for (const o of N.squads) if (o !== s) o.cd = 999; g.pos.copy(s.center).addScaledVector(s.axis, 9000); g.vel.set(0, 0, 0); s.believed.copy(g.pos); for (const e of s.ships) e.cd = 999; s.cd = 0; let joint = 0, fired = 0, t = 0; const at = g.pos.clone(), n = g.X.foe.live;
    while (t++ < 300) { g.pos.copy(at); g.vel.set(0, 0, 0); g.contain = 0; G.step(1 / 60); const c = s.ships.filter(e => e.charge > 0).length; joint = Math.max(joint, c); if (cut && c > 1 && t > 40) { g.navy.sink(s.firing[0]); cut = false; } fired = Math.max(fired, n.length); } return { joint, fired }; };
  { const a = salvo(false), b = salvo(true); ok(a.joint === 2, `${a.joint} destroyers charged together`); ok(a.fired >= 4, `a salvo put ${a.fired} rounds in the air`); ok(b.fired === 0, 'a broken salvo was fired anyway'); }

  // Half the picket gone: fall back behind a rear guard, to the next line
  start(); g.pos.copy(off); step(1); { const s = P(), r0 = s.center.length(); for (const e of s.ships.slice(0, 3)) N.sink(e); step(2); ok(s.mode === 'withdraw' && s.cover, 'the picket did not fall back'); ok(s.cover && s.cover.slot.distanceTo(off) < s.ships.filter(e => N.able(e) && e !== s.cover)[0].slot.distanceTo(off), 'nobody covers the withdrawal'); step(40); ok(s.center.length() < r0 - 6000, `it only went ${(r0 - s.center.length()).toFixed(0)} m back`); }

  // Carriers: escorted, shielded, and they keep their distance
  start(); g.stage = 2; g.alarmed = true; g.pos.set(0, 30000, 150000); g.net.alarm(); step(12); { const s = N.squads[3], c = s.carrier, d = s.ships.find(e => e.type === 'destroyer'); ok(S.ships.every(e => e.alive), 'the escorts did not come with the carriers');
    const to = g.pos.clone().sub(c.pos).normalize(); ok(d.pos.clone().sub(c.pos).normalize().dot(to) > .6, 'the destroyer is not between the carrier and the probe'); ok(F.formations.some(f => f.guard === c.pos), 'no fighters over the carrier');
    g.pos.copy(c.pos).addScaledVector(to, 9000); g.vel.set(0, 0, 0); const d0 = c.pos.distanceTo(g.pos), at = g.pos.clone(); step(10, () => { g.pos.copy(at); g.vel.set(0, 0, 0); }); ok(c.pos.distanceTo(at) > d0 + 3000, 'the carrier does not keep its distance'); }

  // The reactor takes whoever is alongside
  start(); g.pos.copy(off); step(1); { const s = P(), d = s.ships.find(e => e.type === 'destroyer'), k = s.ships[0]; k.pos.copy(d.pos); k.pos.y += 700; N.sink(d); step(2); ok(!N.up(k), 'a ship beside a reactor survived it'); }
  // Damage that does not kill stays: holes where the probe went in and out, another for every hit, and nothing heals
  start(); g.pos.copy(off); step(1); { const d = P().ships.find(e => e.type === 'destroyer'); strike(beside(d, 9000), d); const w = d.wounds[0], n = d.wounds.length; ok(n === 1, `one strike left ${n} wounds`);
    ok(w && Math.sign(w.a.x) !== Math.sign(w.b.x) && w.a.distanceTo(w.b) > 60, 'the hole does not go in on one side and out on the other'); step(75); ok(d.alive && d.wounds.length === 1 && d.mesh.material.userData.wounds()[0] > 0 && d.lame, 'the damage did not last'); }

  // Carriers: three strikes from the side, each to be seen, or one along the length. Crippled, it launches nothing
  const deck = () => { start(); g.stage = 2; g.alarmed = true; g.pos.set(0, 30000, 150000); g.net.alarm(); g.net.launchT = 1e9; step(2); for (const s of N.squads) for (const e of s.ships) e.pos.y += 30000; return S.carriers[0]; }, rest = () => { g.strike.wake = null; };
  { const c = deck(); let hp = c.hp; strike(beside(c, 9000), c); rest(); ok(c.alive && !c.doomed && !c.lame && c.wounds.length === 1 && c.hp < hp, 'the first strike must wound a carrier, no more'); hp = c.hp; step(2); strike(beside(c, 9000), c); rest(); ok(c.lame && !c.doomed && c.wounds.length === 2 && c.hp < hp, 'the second strike must cripple it'); ok(c.wounds.length === 2 && Math.abs(c.wounds[0].b.z - c.wounds[1].b.z) > 60, 'two hits left one hole');
    const at = c.pos.clone(), n = F.formations.length; S.carriers[1].alive = false; g.net.launchT = 0; step(3); ok(F.formations.length === n, 'a crippled carrier launched'); ok(c.pos.distanceTo(at) < 400, 'a crippled carrier still sails'); const pts = g.save.points; strike(beside(c, 9000), c); ok(c.doomed && c.alive, 'the third strike must sink it, after the probe is through'); step(4); ok(c.dead && !c.alive && g.save.points === pts + T.gain.carrier, 'its end did not count'); }
  { const c = deck(), b = bow(c); strike(c.pos.clone().addScaledVector(b, 9000), c); ok(c.doomed, 'a strike along its length must break a carrier'); step(4); ok(!c.alive, 'it did not break up'); }
  { const c = deck(); c.det = 3; strike(beside(c, 9000), c); rest(); ok(c.lame && !c.doomed, 'a scanned carrier must be crippled by one strike'); step(2); strike(beside(c, 9000), c); ok(c.doomed, 'and sunk by the second'); }

  // A pulse close to a damaged ship breaks it. Not an intact one, not from afar, one at a time, and not the free half pulse of Shock front
  const by = (e, d) => { g.strike.wake = null; g.strike.glide = 0; g.pos.copy(beside(e, d)); g.vel.set(0, 0, 0); g.pulseT = 0; g.energy = 100; };
  start(); g.pos.copy(off); step(1); { const [d, o] = P().ships.filter(e => e.type === 'destroyer'); o.pos.copy(d.pos).add(new V(0, 2200, 0)); by(d, 1500); ok(!N.ripe(T.pulseR) && g.cue() !== 'pulse', 'Pulse is offered on an intact ship'); g.act('pulse'); step(3); ok(N.up(d) && !d.lame, 'a pulse hurt an intact ship');
    strike(beside(d, 9000), d); strike(beside(o, 9000), o); ok(d.lame && o.lame, 'not crippled'); d.pos.copy(off); o.pos.copy(off).add(new V(0, 2200, 0)); by(d, 9000); g.act('pulse'); ok(N.up(d), 'a pulse reached too far'); by(d, 1500); ok(N.ripe(T.pulseR) === d && g.cue() === 'pulse', 'Pulse does not light up'); g.wave(T.pulseR * T.exhale); ok(N.up(d), 'the free pulse broke a ship');
    const e = g.energy; g.act('pulse'); ok(d.doomed && N.up(o) && Math.abs(g.energy - e + T.pulseCost - T.navy.feed.destroyer) < .01, 'a pulse must break one damaged ship, for its price'); step(3); ok(!d.alive, 'it did not go up'); }
  { const c = deck(); by(c, 2500); g.act('pulse'); ok(N.up(c), 'a pulse broke an intact carrier'); strike(beside(c, 9000), c); by(c, 2500); const p = g.save.points; g.act('pulse'); ok(c.doomed, 'a pulse must break a wounded carrier'); step(4); ok(c.dead && g.save.points === p + T.gain.carrier, 'a carrier broken by a pulse did not count'); }

  // After a strike that it survived, the probe stops beside the ship, in reach of a pulse for a while
  for (const [e, t] of (() => { const c = deck(); return [[c, 'carrier'], [N.squads[1].ships.find(x => x.type === 'destroyer'), 'destroyer']]; })()) { strike(beside(e, 9000), e); step(2.5); ok(N.ripe(T.pulseR) === e, `after a strike the ${t} is out of a pulse's reach`); }

  // Rounds sent back hit warships: first a hole, then the end
  const back = e => { const p = beside(e, 400), v = e.pos.clone().sub(p).setLength(T.slug).add(e.vel); g.X.foe.add(p, v, 2, 1); const l = g.X.foe.live; l[l.length - 1].mine = true; step(.4); };
  start(); g.pos.copy(off); step(1); { const s = P(); for (const o of N.squads) o.cd = 999; for (const e of s.ships) e.cd = 999; const d = s.ships.find(e => e.type === 'destroyer'), k = s.ships.find(e => e.type === 'corvette'); g.pos.set(0, 90000, 170000); const h = d.hp; back(d); ok(d.hp < h && !d.lame, 'a returned round does nothing to a destroyer'); for (let i = 0; i < 7 && !d.lame; i++) back(d); ok(d.lame && d.wounds.length === 1 && N.up(d), 'returned rounds do not cripple it');
    for (let i = 0; i < 6 && N.up(k); i++) back(k); ok(!N.up(k), 'returned rounds do not kill a corvette'); }

  // A strike or a dash breaks the lock of the lance
  start(); g.stage = 2; g.pos.copy(off); g.lance = 2; g.act('hold'); step(.05); ok(g.lance > 0, 'thinking alone broke the lock'); g.act('go'); ok(g.lance <= 0 && g.lanceT > 5, 'a dash does not break the lock'); step(2);

  // Old saves: the node is still there, and does its new work
  g.save.evo = { snap: 1 }; start(); ok(g.has('snap') && g.evolution().find(n => n.id === 'snap').state === 'owned', 'a save with Vector snap is lost'); g.save.evo = {};
  start(); ok([...S.ships, ...S.carriers].every(e => !e.wounds.length && !e.lame && e.mesh.material.userData.wounds().every(r => r === 0)), 'a new run still shows old damage');
  start(); ok(!N.open && S.ships.every(e => !e.doomed && !e.lame) && g.stats.warships === 0, 'a new run does not start clean'); N.clear();
  return { bad };
};
