// Checks who knows what, what cut-off formations and carriers do, and how the emergency grows (src/network.js, src/survival.js). What a cut-off formation may know and command is in network.js here.
// Empty stage, fixed dice, so every run is the same. Injected by tools/playtest.py.
window.survival = () => {
  const G = game, g = G.g, F = g.F, S = g.S, N = g.net, C = G.T.net, V = g.pos.constructor, H = 1 / 60, dice = Math.random, ok = [], bad = [];
  const check = (yes, text) => (yes ? ok : bad).push(text), seed = () => { let s = 7; Math.random = () => (s = (s * 16807) % 2147483647) / 2147483647; };
  let said = []; const radio = g.H.radio; g.H.radio = (who, text, ...o) => { said.push([who, text]); radio(who, text, ...o); };
  const at = p => { g.pos.copy(p); g.vel.set(0, 0, 0); g.old.copy(p); };
  // pin: hold the probe there. Containment and the lance stay out of it
  const step = (s, pin, until = () => false) => { let i = 0; for (; i < s * 60 && !until(); i++) { if (pin) at(pin); g.contain = 0; g.lanceT = 99; G.step(H); } return i / 60; };
  const stage = (n = 2) => { seed(); document.getElementById('restart').click(); G.auto = false; F.reset(); g.navy.clear(); said = []; g.stage = n; for (const e of S.all) if (e.type === 'warden' || e.type === 'carrier') e.alive = false; N.launchT = 1e9; g.alarmed = true; };
  const put = (p, region, o = {}) => { const f = F.spawn({ n: 60, at: p, shape: 'sphere', order: 'hold', r: 700, region, ...o }); f.home = o.guard || null; return f; };
  const lose = (f, n) => { f.grit = 1e9; for (let i = 0; i < n; i++) F.kill(f.m[i], null, 'sub'); };   // losses without the fear: that is tested in nerve.js
  const down = e => { e.alive = false; e.dead = true; if (e.type === 'relay') F.setCoord(e.index, .1); };
  const [r0, r1, r2] = S.relays, off = (e, d) => e.pos.clone().setLength(e.pos.length() + d), FAR = new V(0, -30000, -150000), carrier = p => { const c = S.carriers[0]; c.alive = true; c.dead = false; c.pos.copy(p); return c; };

  // ---------- Who hears whom ----------
  stage(); { // two formations out of sight of the probe; one loses its relay, then the probe moves
    const A = put(off(r0, 30000), 0, { order: 'screen', guard: S.anchors[0].pos }), B = put(off(r2, 30000), 2, { order: 'screen', guard: S.anchors[3].pos }), p1 = new V(0, 0, 100000), p2 = new V(0, 60000, 90000); step(.5, p1);
    check(A.linked && B.linked && !A.sees && A.eye.p.distanceTo(p1) < 1, 'linked formations share one contact they cannot see themselves');
    down(r0); step(1.5, p2); check(!A.linked && B.linked, 'losing a relay cuts off its own region only'); check(A.eye.p.distanceTo(p1) < 1 && B.eye.p.distanceTo(p2) < 1, 'a cut-off formation keeps the last contact, the others get the new one');
    check(A.coord < .35 && B.coord > .9, 'only the cut-off formation loses its cohesion'); N.act.impact = { t: 0, pain: 0, raw: 0 }; N.mem.impact = 1; step(.1, p2); check(!A.act.impact && B.act.impact, 'a new counter does not reach a cut-off formation');
    at(A.center.clone().add(new V(0, 9000, 0))); step(.1, g.pos.clone()); check(A.sees && !A.eye, 'it still uses its own eyes'); }
  stage(); { // plating is given out, then the relay dies
    const A = put(off(r0, 30000), 0, { guard: S.anchors[0].pos }); N.act.impact = { t: 0, pain: 0, raw: 0 }; N.mem.impact = 1; step(.1, FAR); down(r0); step(.1, FAR); check(!A.act.impact && N.act.impact, 'a cut-off formation loses the counters it had'); }
  stage(); { const p = new V(0, 0, 110000); step(.2, p); const t = N.target(); g.sel = S.anchors.find(e => e !== t); check(N.target() === t, 'they cannot see what the player has selected'); }
  stage(); { // only a cut-off formation watches; the notes arrive when it is linked again
    down(r0); const A = put(new V(0, 0, -90000), 0), p = new V(0, 0, -100000); step(.2, p); const m0 = N.mem.impact; N.see('impact', .4); check(N.mem.impact === m0 && A.notes?.impact === .4, 'what only a cut-off formation saw stays with it');
    carrier(new V(0, 6000, -95000)); step(.1, p); check(A.linked && N.mem.impact > .35 && !A.notes, 'it reports once somebody commands it again'); }
  stage(); { for (const e of [...S.relays, S.citadel]) down(e); for (const k in N.mem) N.mem[k] = .9; N.evalT = 0; step(12, FAR); check(!N.plan && !N.used.length, 'with no command left nothing new is deployed'); }
  stage(); { for (const e of S.relays) down(e); N.mem.chain = 1; N.evalT = 0; step(12, FAR); check(!N.used.includes('Interdiction'), 'interdiction needs a relay'); }

  // ---------- What they do about it ----------
  stage(); { // steady with an anchor to guard: stays. Battered: goes for the next relay and is linked again
    const g0 = S.anchors[0], A = put(off(g0, 6000), 0, { guard: g0.pos }), B = put(off(g0, 9000), 0, { guard: g0.pos }); step(.2, FAR); lose(B, 35); down(r0); step(2, FAR);
    check(A.plan === 'protect' && A.guard === g0.pos, 'cut off but steady: it stays with its anchor'); check(B.plan === 'regroup' && B.flag.alive, 'cut off and battered: it makes for whoever still commands'); const t = step(110, FAR, () => B.linked); check(B.linked && B.plan === '' && B.home, `it is linked again on arrival (${t.toFixed(0)} s)`); }
  stage(); { // a carrier goes to meet them and launches nothing meanwhile
    for (const e of [...S.relays, S.citadel]) down(e); const c = carrier(new V(0, 0, -80000)), A = put(new V(60000, 0, -70000), 0), d = c.pos.distanceTo(A.center); step(1, FAR); check(c.role === 'rescue' && A.plan === 'regroup', 'a carrier turns to those who regroup on it'); N.launchT = 0; step(.2, FAR); check(F.formations.length === 1, 'and launches nothing meanwhile');
    step(90, FAR, () => A.linked); step(1.5, FAR); check(A.linked && A.home === c.pos && A.coord > .3, `the carrier commands them (linked ${A.linked}, coordination ${A.coord.toFixed(2)})`); step(1, FAR); check(c.role === 'reinforce', 'then it goes back to launching'); down(c); step(1.5, FAR); check(!A.linked, 'and destroying it cuts them off again'); }
  stage(); { const c = carrier(new V(0, 0, 80000)), A = put(new V(0, 9000, 86000), 1); step(.2, FAR); lose(A, 45); step(6, FAR); const plan = A.plan, n = A.alive; N.launchT = 0; step(1.5, FAR); check(plan === 'refit' && n === 15 && A.alive === 48 && F.formations.length === 1, `a carrier fills up a battered formation instead of launching a new one (${plan}, ${n} to ${A.alive})`); let left = 0; for (let i = 0; i < F._state.length; i++) if (F._state[i] === 1) left++; check(left === F.aliveCount && left === 48, 'no ship is counted twice after a refit'); }
  stage(); { // running with and without somebody to rally to
    const A = put(new V(0, 0, -90000), 0), run = f => { f.nerve = .1; const d = Math.random; Math.random = () => .99; step(.05, FAR); Math.random = d; const ran = f.fled > 0; f.fled = .01; step(.1, FAR); return ran; }; step(.1, FAR); check(run(A) && A.nerve > .65, 'who runs from a commanded region rallies');
    for (const e of [...S.relays, S.citadel]) down(e); step(.1, FAR); check(run(A) && A.nerve < .55, 'alone it stays shaken'); }
  stage(); { const p = new V(0, 0, -100000), fs = [0, 1, 2, 3, 4].map(i => put(new V(i * 3000 - 6000, 0, -90000), 0)); step(.1, p); Math.random = () => 0; for (const f of fs) f.nerve = .1; step(.05, p); seed(); check(fs.filter(f => f.vow).length === G.T.nerve.vowMax, 'never more than a few last runs at once'); }

  // ---------- Escalation ----------
  stage(0); { g.stage = 0; at(g.pos.clone().setLength(200000)); const seen = [], p = g.pos.clone(), mark = () => { if (seen.at(-1) !== N.alert) seen.push(N.alert); };
    step(.1, p); mark(); step(5, p); mark(); check(!said.some(x => /changed course/.test(x[1])), 'no talk of a turn before there is one'); g.stage = 2; step(.1, FAR); mark(); S.anchors[0].hp *= .9; step(.1, FAR); mark(); down(S.citadel); step(.1, FAR); mark(); g.stage = 3; step(.1, FAR); mark(); check(seen.join() === '0,1,2,3,4,5', `each step of the emergency follows from an event (${seen})`); step(60, FAR); check(N.alert === 5, 'it does not go down again'); }
  stage(); { for (const e of [...S.relays, S.citadel]) down(e); step(.1, FAR); said = []; g.radio('low', 0, true); g.radio('impact', 0, true); g.radio('last', 0, true); check(said.length === 1 && said[0][0] === 'Squadron lead', 'the dead do not talk; somebody else gives the last call'); g.radio('last', 0, true); check(said.length === 1, 'and says it once'); }
  stage(3); { g.ig.planted = true; step(8, FAR); check(!said.some(x => /Does it know/.test(x[1])), 'nobody wonders whether it knows the taps once the seed is in the core'); }
  stage(3); { const c = carrier(new V(0, 0, -90000)), fs = [0, 1, 2, 3].map(i => put(new V(i * 4000, 5000, -92000), 0)); step(1, FAR); check(c.role === 'reinforce', 'no evacuation while somebody commands'); for (const e of [...S.relays, S.citadel]) down(e); step(1, FAR); const d = c.pos.length(); N.launchT = 0; step(10, FAR);
    check(c.role === 'evacuate' && c.pos.length() > d + 5000, 'once the planet is lost the carriers leave'); check(fs.filter(f => f.plan === 'evacuate').length === C.escort && F.formations.length === 4, 'with a few of the frightened, and launch nothing more'); }
  stage(3); { const t = S.taps, A = put(t[0].pos.clone().setLength(60000), 0), B = put(t[2].pos.clone().setLength(60000), 2), p = t[2].pos.clone().setLength(62000); step(.1, p); down(r0); step(1.5, p); check(!A.last, 'the cut-off do not hear the call for the last stand'); step(G.T.standDelay, p); const near = A.flag; check(A.plan === 'protect' && near === t[0] && N.target() === t[2] && !B.plan, 'in the last stand the cut-off cover the tap next to them, not the one under attack'); }

  // ---------- The price of plating ----------
  const volley = plated => { stage(); const p = new V(0, 0, 84000), f = put(new V(0, 0, 90000), 1); if (plated) { N.act.impact = { t: 0, pain: 0, raw: 0 }; N.mem.impact = 1; } let n = 0; const o = F.onFire; F.onFire = () => n++; N.thinkT = 1e9; step(40, p); F.onFire = o; return n; };
  const bare = volley(false), plated = volley(true) / bare; check(bare > 50 && plated < .85, 'plated ships fire less');

  stage(); document.getElementById('restart').click(); step(.05); check(N.alert === 0 && N.cut === 0 && !g.survival.evacuating && F.formations.every(f => f.linked && !f.plan) && S.carriers.every(c => c.role === 'reinforce'), 'a new run starts with everyone linked');
  g.H.radio = radio; Math.random = dice; return { ok, bad, plated };
};
