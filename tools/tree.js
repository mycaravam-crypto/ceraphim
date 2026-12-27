// Checks the evolution tree: every node can be reached, passive nodes change exactly what they say, taking everything back restores the rules.
// Injected by tools/playtest.py.
window.tree = () => {
  const G = game, g = G.g, bad = [], ok = (v, t) => { if (!v) bad.push(t); }, rules = () => JSON.stringify(G.T), all = () => g.evolution(); g.devolve(); const clean = rules(); g.save.points = 0;
  ok(!g.evolve('slip'), 'a node was free'); let far = 0, minor = 0;
  for (const n of all()) { ok(n.cost > 0, `${n.id} cannot be reached`); far = Math.max(far, n.cost); }
  for (const n of all()) { // one at a time: the way there, then the node itself
    g.devolve(); g.save.points = 99; const way = n.cost; ok(g.evolve(n.id), `${n.id} cannot be taken`); ok(g.save.points === 99 - way, `${n.id} costs ${99 - g.save.points}, not ${way}`); ok(g.has(n.id), `${n.id} was not taken`);
    if (n.kind === 'minor') { minor++; const on = rules() + JSON.stringify(G.POWERS); const o = { ...g.save.evo }; delete o[n.id]; G.apply(o); ok(on !== rules() + JSON.stringify(G.POWERS), `${n.id} changes nothing`); }
  }
  g.devolve(); ok(rules() === clean, 'taking everything back does not restore the rules');
  g.save.points = 99; for (const n of all()) if (!g.has(n.id)) g.evolve(n.id); ok(g.save.points === 59, 'the whole tree does not cost 40'); g.devolve(); g.save.points = G.T.gain.start;
  return { bad, nodes: all().length, minor, far };
};
