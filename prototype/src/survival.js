// Survival: what formations and carriers do when the war goes wrong. Numbers are in rules.js (T.net).
// Fear itself is in nerve.js and who hears whom in network.js; this module turns both into one plan per formation (f.plan):
//   ''         fights as the network says
//   protect    cut off, but steady and with something left to guard: it stays there and sees only with its own eyes
//   regroup    cut off with nothing to guard, or too weak: it makes for the nearest relay, carrier or Citadel, and is linked again there
//   refit      linked but nearly wiped out: it falls back to a carrier, which fills it up instead of launching a new formation
//   evacuate   leaves with a carrier. It does not come back
// Carriers (c.role): reinforce -> rescue (goes to meet those who regroup on it, launches nothing) -> evacuate, once the planet is lost.
import * as THREE from 'three';
import { WORLD } from './config.js';
import { T } from './rules.js';
const a = new THREE.Vector3(), b = new THREE.Vector3();

export function createSurvival(g) {
  const { F, S, H } = g, C = T.net, M = { regrouped: 0, refitted: 0, evacuating: false }; let standT = 0;
  const nearest = (list, p, max = 1e9) => { let o = null, m = max; for (const e of list) { const d = e.pos.distanceTo(p); if (d < m) { m = d; o = e; } } return o; };
  const release = f => { f.busy = 0; f.engaged = f.shell = f.flank = f.solo = f.last = false; };
  const count = (plan, flag) => F.formations.reduce((n, f) => n + (f.alive && f.plan === plan && f.flag === flag ? 1 : 0), 0);
  M.reset = () => { M.regrouped = M.refitted = 0; M.evacuating = false; standT = 0; for (const c of S.carriers) c.role = 'reinforce'; };

  // Linked again, by arriving somewhere or because a carrier came close. f.flag: whom it was making for
  M.joined = f => {
    const to = f.plan === 'regroup' && f.flag?.alive ? f.flag : null; f.plan = ''; f.flag = null; release(f); f.nerve = Math.min(1, (f.nerve ?? 1) + C.relief);
    if (!to) return g.net.back(f); M.regrouped++; f.tag = 'reserve'; f.patrol = null; f.home = to.pos; F.order(f, 'screen', { guard: to.pos, dist: 5200 });
    g.radio('rejoin', 40); if (M.regrouped === 1) H.say(`Cut-off ships have found ${to.type === 'relay' ? 'another relay' : to.type === 'carrier' ? 'a carrier' : 'the Citadel'} to fight under`, 3);
  };

  function alone(f) {
    if (f.solo && f.busy > 0) return; if (!f.plan || f.solo) { release(f); f.plan = ''; }
    if (f.sees && g.stage > 1 && f.center.distanceTo(g.pos) < T.selfDefense && !(g.hidden > 0) && F.formations.reduce((n, o) => n + (o.alive && o.solo ? 1 : 0), 0) < 2) { f.solo = f.engaged = true; f.shell = false; f.busy = 7; F.order(f, 'strike', {}); return; } // nobody sends them: each defends itself, and never closes a shell
    if (g.stage === 3 && g.time - standT > T.standDelay) { // nobody called them, but by now they have seen the shield fall. Each covers the tap nearest to itself, not the one the probe is near
      const tap = g.net.target(f.center); if (f.plan === 'protect' && f.flag === tap) return; f.plan = 'protect'; f.flag = tap; f.last = true; a.copy(tap.pos).normalize();
      F.order(f, 'wall', { at: b.randomDirection().multiplyScalar(1200).addScaledVector(a, WORLD.shieldR + 3000), normal: a.clone(), r: 900 }); return;
    }
    const home = S.all.find(e => e.alive && e.pos === f.home), sturdy = (f.nerve ?? 1) >= T.nerve.shaken && f.alive >= f.size * C.sturdy, node = nearest(g.net.nodes, f.center, C.reach);
    if (node && !(home && sturdy)) {
      if (f.plan !== 'regroup') g.radio('regroup', 60); f.plan = 'regroup'; f.flag = node; F.order(f, 'hold', { at: a.copy(f.center).sub(node.pos).setLength(C.local * .6).add(node.pos) }); return;
    }
    const keep = home || nearest(S.all.filter(e => e.alive && e.type !== 'tap'), f.center); if (f.plan !== 'protect' || f.flag !== keep) { f.plan = 'protect'; f.flag = keep; if (keep) F.order(f, 'screen', { guard: keep.pos, dist: 3500 }); else F.order(f, 'hold', {}); }
  }

  function linked(f) {
    if (f.plan === 'refit') { if (!f.flag.alive || f.flag.role === 'evacuate' || f.alive >= f.size * .7 || g.stage !== 2) { f.plan = ''; f.flag = null; g.net.back(f); } return; }
    if (f.plan) { f.plan = ''; f.flag = null; return g.net.back(f); }
    if (g.stage !== 2 || f.busy > 0 || f.alive > f.size * C.battered) return;
    const c = nearest(S.carriers.filter(c => c.alive && !c.lame && c.role !== 'evacuate' && count('refit', c) < 2), f.center, C.reach); if (c) { release(f); f.plan = 'refit'; f.flag = c; F.order(f, 'screen', { guard: c.pos, dist: 4000 }); }
  }

  // Lost for good: the seed is in the core, or the shield is down and nobody is left to give orders
  const lost = () => g.net.alert > 4 && (g.ig.planted || !g.relaysUp() && !S.citadel.alive);
  function carriers() {
    const over = lost(); for (const c of S.carriers) {
      if (!c.alive || c.role === 'evacuate') continue;
      if (!over) { c.role = count('regroup', c) ? 'rescue' : 'reinforce'; continue; }
      c.role = 'evacuate'; if (!M.evacuating) { M.evacuating = true; g.radio('evac', 0, true); H.say('Carriers have stopped launching. They are taking people off.', 3.4); }
      const near = F.formations.filter(f => f.alive > 3 && !f.cut && !f.plan && !(f.subverted > 0) && !g.nerve.afraid(f) && f.center.distanceTo(c.pos) < 45000).sort((x, y) => x.nerve - y.nerve); // the most frightened go, the others stay
      for (const f of near.slice(0, C.escort)) { release(f); f.plan = 'evacuate'; f.flag = c; F.order(f, 'screen', { guard: c.pos, dist: 3500 }); }
    }
  }
  M.think = () => {
    if (g.stage === 3) standT ||= g.time;
    carriers();
    for (const f of F.formations) {
      if (f.alive < 4 || f.cut || f.subverted > 0 || g.nerve.afraid(f)) continue;
      if (f.plan === 'evacuate') { if (!f.flag.alive) { f.plan = ''; f.flag = null; if (f.linked) g.net.back(f); } continue; }
      if (f.linked) linked(f); else alone(f);
    }
  };
  // Where a carrier flies: writes the way into out, returns its speed
  M.course = (c, out) => {
    if (c.role === 'evacuate') { out.copy(c.pos).setLength(130000).sub(c.pos); return C.hurry; }
    if (c.role === 'rescue') { let n = 0; out.set(0, 0, 0); for (const f of F.formations) if (f.alive && f.plan === 'regroup' && f.flag === c) { out.add(f.center); n++; } if (n) { out.divideScalar(n); if (out.length() < WORLD.ringR + 8000) out.setLength(WORLD.ringR + 8000); out.sub(c.pos); return C.hurry; } }
    out.copy(g.net.target().pos).setLength(WORLD.ringR + 12000).sub(c.pos); return 260;
  };
  // Its turn to launch: true if it filled up a formation beside it instead
  M.refit = c => { const f = F.formations.find(f => f.alive && f.plan === 'refit' && f.flag === c && f.center.distanceTo(c.pos) < C.local); if (!f) return false; F.refill(f, Math.ceil(f.size * .8), c.pos); f.nerve = Math.max(f.nerve ?? 1, T.nerve.rallied); M.refitted++; return true; };
  M.name = f => f.plan === 'regroup' ? 'Regrouping' : f.plan === 'refit' ? 'Falling back' : f.plan === 'evacuate' ? 'Evacuating' : '';
  return M;
}
