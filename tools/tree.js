// Checks the evolution tree: every node can be reached, passive nodes change a rule, a keystone closes its opposite and is never on the way
// to something else, one world does not pay for much of it, and taking everything back restores the rules. Injected by tools/playtest.py.
window.tree = () => {
  const G = game, g = G.g, bad = [], ok = (v, t) => { if (!v) bad.push(t); }, rules = () => JSON.stringify(G.T) + JSON.stringify(G.POWERS), all = () => g.evolution(); g.devolve(); const clean = rules(), nodes = all(), n = nodes.length; g.save.points = 0;
  ok(!g.evolve('slip'), 'a node was free'); let far = 0, minor = 0;
  for (const n of nodes) { // one at a time: the way there, then the node itself
    ok(n.cost > 0, `${n.id} cannot be reached`); far = Math.max(far, n.cost); g.devolve(); g.save.points = 99; const way = n.cost; ok(g.evolve(n.id), `${n.id} cannot be taken`); ok(g.save.points === 99 - way, `${n.id} costs ${99 - g.save.points}, not ${way}`); ok(g.has(n.id), `${n.id} was not taken`);
    ok(nodes.every(o => o.kind !== 'key' || o.id === n.id || !g.save.evo[o.id]), `a keystone was taken on the way to ${n.id}`);
    if (n.mod) { const on = rules(), o = { ...g.save.evo }; delete o[n.id]; G.apply(o); ok(on !== rules(), `${n.id} changes nothing`); } if (n.kind === 'minor') { minor++; ok(n.mod, `${n.id} has no effect`); }
    if (n.foe) { const p = g.save.points; ok(all().find(o => o.id === n.foe).state === 'closed' && !g.evolve(n.foe) && g.save.points === p, `${n.id} does not close ${n.foe}`); }
  }
  g.devolve(); ok(rules() === clean, 'taking everything back does not restore the rules');
  g.save.points = 999; for (const o of nodes) if (!g.save.evo[o.id]) g.evolve(o.id); ok(g.save.points === 999 - (n - 5), 'the whole tree must cost one point a node, five keystones left out');
  ok(Object.values(G.T).every(v => typeof v !== 'number' || v >= 0 && isFinite(v)) && Object.values(G.POWERS).every(p => p.cost > 0), 'a rule fell below zero with the whole tree taken');
  const w = G.T.gain, world = w.anchor * 4 + w.relay * 3 + w.citadel + w.warden * 6 + w.carrier * 2 + w.squadron * 5 + w.clear; ok(world < n / 5, `one world pays ${world} of ${n} nodes`); g.devolve(); g.save.points = G.T.gain.start;
  return { bad, nodes: n, minor, far, world };
};
