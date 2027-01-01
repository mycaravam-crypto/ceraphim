// Checks what the Compact can know and command once relays are gone (src/network.js), on an empty stage. Injected by tools/playtest.py.
window.network = () => {
  const G = game, g = G.g, F = g.F, V = g.pos.constructor, H = 1 / 60, bad = [], ok = (v, t) => { if (!v) bad.push(t); }, N = g.net, dice = Math.random;
  const step = s => { for (let i = 0; i < s * 60; i++) { g.contain = 0; g.energy = 100; G.step(H); } };
  // An empty sky: three relays that only carry words, nothing else within sight
  const stage = (dead = []) => { document.getElementById('restart').click(); G.auto = false; F.reset(); g.navy.clear(); g.stage = 2; g.pos.set(0, 0, 160000); g.vel.set(0, 0, 0); for (const e of g.S.all) if (e.type === 'warden' || e.type === 'carrier') e.alive = false; for (const i of dead) g.S.relays[i].alive = false; N.launchT = 1e9; };
  const put = (z, region, n = 60) => F.spawn({ n, at: new V(0, 0, z), shape: 'sphere', order: 'hold', r: 700, region });
  const habit = () => { N.mem.impact = 0; step(.1); N.see('impact', .4); return N.mem.impact > .3; };

  // 1. Evidence needs a witness who can report it
  stage(); put(150000, 0); ok(habit(), 'a formation with a relay did not report');
  stage([0]); put(150000, 0); ok(!habit(), 'a formation without a relay reported');
  stage([0]); put(150000, 0); put(150000, 1); ok(habit(), 'a formation with another relay did not report');
  stage(); ok(!habit(), 'they learned something nobody saw');

  // 2. A countermeasure is only in use where its order arrived
  stage([0]); { const lost = put(150000, 0), told = put(150000, 1); N.act.impact = { t: 0, pain: 0, raw: 0 }; N.mem.impact = 1; ok(N.knows('impact', told) && !N.knows('impact', lost), 'a cut off formation uses a countermeasure it never heard of');
    g.S.relays[1].alive = false; ok(!N.knows('impact', told), 'an order outlives its relay'); step(.1); ok(N.act.impact, 'the last relay did not keep the countermeasure'); g.S.relays[2].alive = false; step(.1); ok(!Object.keys(N.act).length, 'countermeasures survive without any relay'); }
  stage([0, 1, 2]); { put(150000, 0); N.mem.impact = 1; N.budget = 140; N.evalT = 0; step(12); ok(!Object.keys(N.act).length && !N.plan, 'they planned a countermeasure without a relay'); }

  // 3. Orders: with a relay a formation is sent at 11 km; without one it waits until the probe is close, and never closes a shell
  const sent = (region, d) => { stage([0]); Math.random = () => .1; const f = put(160000 - d, region); f.home = f.center.clone(); F.setCoord(0, .1); f.coord = region ? 1 : .1; let shell = false, went = false; for (let i = 0; i < 90; i++) { step(1 / 60); went ||= f.engaged; shell ||= f.engaged && f.shell; } Math.random = dice; return { went, shell }; };
  ok(sent(1, 11000).went, 'a formation with a relay was not sent'); ok(!sent(0, 11000).went, 'a cut off formation attacked something far away'); { const r = sent(0, 6000); ok(r.went, 'a cut off formation does not defend itself'); ok(!r.shell, 'a cut off formation closed a shell'); }

  // 4. No new post without a relay; the last stand reaches the others first
  stage([0]); { const f = put(150000, 0), o = put(150000, 1); f.home = o.home = new V(1, 2, 3); N.back(f); N.back(o); ok(f.order === 'hold', 'a cut off formation got a new post'); ok(o.order === 'screen', 'a formation with a relay got no new post'); }
  stage([0]); { const f = put(120000, 0), o = put(120000, 1); g.stage = 3; step(1.5); ok(o.last, 'the call for the last stand did not arrive'); ok(!f.last, 'a cut off formation heard the call'); step(G.T.standDelay); ok(f.last, 'a cut off formation never saw the shield fall'); }
  stage(); ok(N.cut === 0 && !Object.keys(N.act).length, 'a new run does not start clean');
  return { bad };
};
