// What the player is told: the next target, the button that helps now, why a line is stopped, and that every way into the tree leads back.
window.guide = () => {
  const G = game, g = G.g, s = g.strike, S = g.S, $ = id => document.getElementById(id), bad = [], ok = (v, text) => { if (!v) bad.push(text); };
  const start = () => { $('restart').click(); G.auto = false; };
  start(); ok(g.cue() === 'scan', 'arrival does not point at Scan');
  g.stage = 1; ok(g.cue() === 'strike', 'interception does not point at Strike');
  g.stage = 2; g.tethers = 1; ok(g.cue() === 'pulse', 'a tether does not point at Pulse'); g.energy = 5; ok(g.cue() !== 'pulse', 'Pulse is suggested without the energy for it'); g.energy = 100; g.tethers = 0;

  // A fed anchor is not the next target, its relay is
  const t = g.lead(), a = g.goal(); ok(a.linked && t === a.linkFrom, 'a fed anchor is named before its relay'); ok(g.objective()[0].includes(t.name.toLowerCase()), 'the objective names something else than the marked target');
  t.alive = false; g.link(); ok(g.lead() === g.goal(), 'with its relay gone the anchor must be next'); ok(g.objective()[0].toLowerCase().includes(g.lead().name.toLowerCase()), 'the objective does not follow');

  // Every stop has a reason
  const why = (x, want, prepare) => { start(); prepare?.(); s.hold(); s.chain = [x()]; s.think(1 / 60); ok(s.path[0]?.state === 'stop' && s.why.includes(want), `stopped by "${want}", told "${s.why}" (${s.path[0]?.state})`); s.cancel(); };
  const tap = () => ({ e: S.taps[0] });
  why(tap, 'shield breaks at', () => { g.stage = 2; g.energy = 100; });
  const open = () => { g.stage = 3; g.inside = true; g.breached = true; for (const w of S.wardens) w.alive = false; };
  why(tap, 'Unread shaft', open);
  why(tap, 'Aegis holds', () => { open(); S.taps[0].det = 3; for (const w of S.wardens) w.alive = true; });
  why(() => { const f = g.F.formations.find(o => o.alive > 3); f.kind = 'bulwark'; f.act = null; f.fz.copy(g.pos).sub(f.center).normalize(); return { f }; }, 'Shield wall');

  // The tree closes to where it was opened
  start(); $('pause').click(); ok(G.state === 'pause', 'pause does not pause'); $('menuEvo').click(); ok(G.state === 'evolve', 'the pause menu does not open the tree'); $('evoClose').click(); ok(G.state === 'pause', `the tree closes to ${G.state} instead of the pause menu`); $('resume').click(); G.auto = false;
  $('evolve').click(); $('evoClose').click(); G.auto = false; ok(G.state === 'play', `the tree closes to ${G.state} instead of the battle`);
  g.end = 'contained'; for (let i = 0; i < 1500 && G.state !== 'end'; i++) G.step(1 / 60);
  ok(G.state === 'end', 'a lost run does not reach the results'); ok(!$('endEvo').hidden, 'points are left, but the results do not offer them'); $('endEvo').click(); ok(G.state === 'evolve', 'the results do not open the tree'); $('evoClose').click(); ok(G.state === 'end' && document.body.dataset.screen === 'end', `the tree closes to ${G.state} instead of the results`);
  $('next').click(); G.auto = false; ok(G.state === 'play' && !g.end, 'no new run after spending points'); return { bad };
};
