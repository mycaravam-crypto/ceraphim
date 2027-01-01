// What to do now, for whoever meets Hespera for the first time: the next strike, marked on its targets, and one plain sentence.
// On the first threat level, from the fall to the last second of the escape.
import * as THREE from 'three';
import { T } from './rules.js';

export function createWay(g) {
  const { F, I, S } = g, s = g.strike, c = new THREE.Vector3(), d = new THREE.Vector3(); let way = [], wayT = 0, out = false, led = null, said = null, saidT = -1, was = -1;
  const body = x => x.f || x.e, at = x => x.f ? x.f.center : x.e.pos, far = p => p.distanceTo(g.pos), turn = p => c.copy(p).sub(g.pos).angleTo(g.fwd);
  // Up to n formations in a row, each the next easy one from where the last ends. No shield walls, no sappers
  function row(l, n) {
    const o = []; let from = g.pos; l = l.filter(f => f.alive > 3 && f.kind !== 'sapper' && !(f.subverted > 0));
    while (o.length < n) { const q = l.filter(f => !o.some(x => x.f === f)).map(f => ({ f, k: f.center.distanceTo(from) + (o.length ? 0 : turn(f.center) * 9000) })).filter(x => x.k < (o.length ? 16000 : T.strikeReach)).sort((x, y) => x.k - y.k).find(x => s.clean([...o, { f: x.f }])); if (!q) break; o.push({ f: q.f }); from = q.f.center; }
    return o;
  }
  const more = o => { if (o[0].e.type === 'warden') for (const e of S.wardens) if (e.alive && e !== o[0].e && o.length < 3 && e.pos.distanceTo(at(o[o.length - 1])) < 16000 && s.clean([...o, { e }])) o.push({ e }); return o; }; // wardens stand together
  const faster = x => { const o = row(F.formations, 2); return o.length && s.clean([...o, x]) ? [...o, x] : []; }; // ships on the way in give the speed a shaft needs
  // Nothing can be struck from here: a point to dash at, round the planet and round a shield wall if they are in the way
  function past(p) {
    c.copy(p).sub(g.pos); const l = c.length(); c.normalize(); const b = -g.pos.dot(c); d.copy(g.pos).addScaledVector(c, b); if (p.lengthSq() > 1 && b > 0 && b < l && d.length() < 46000) p = d.setLength(64000).clone();
    const w = s.wall(g.pos, p); if (!w) return p; const dir = p.clone().sub(g.pos).normalize(), a = dir.clone().cross(g.up).normalize(), u = a.clone().cross(dir), near = Math.max(6000, far(w.center)); let first = null;
    for (const r of [2, 5, 9]) for (let k = 0; k < 8; k++) { const q = w.center.clone().addScaledVector(a, Math.cos(k * .7854) * w.radius * r).addScaledVector(u, Math.sin(k * .7854) * w.radius * r).addScaledVector(dir, near * .5); if (q.length() < 47000 || s.wall(g.pos, q)) continue; if (!s.wall(q, p)) return q; first ||= q; } return first || p;
  }
  const reset = () => { way = []; out = false; led = null; said = null; saidT = -1; };
  // Planned ten times a second; the marks follow their targets by themselves
  const guide = () => { if (g.axiom.on) return g.axiom.guide(); if (g.ig.inside) { reset(); return under(); } const busy = `${!!(s.focus || s.run)} ${g.anchorsUp()} ${g.stage} ${g.ig.phase} ${g.aegis()}`; if (busy !== was || g.time < saidT || g.time - saidT >= .1) { was = busy; said = plan(); saidT = g.time; } return said; };
  // Down the shaft the marker sits in the next opening
  const under = () => { const w = g.save.level > 1 || g.end ? null : g.ig.way(); return w && { marks: [{ p: w.p, n: '+' }], text: w.last ? 'Straight on, the core is ahead' : `${I.touch ? 'Drag' : 'Move the mouse'} to steer at the marker` }; };
  function plan() {
    if (g.save.level > 1 || g.end) { reset(); return null; } const ig = g.ig, hold = ig.phase === 'hold';
    const touch = I.touch, busy = s.focus || s.run, tap = touch ? 'tap Strike' : 'click', most = Math.min(3, s.reach() + s.chain.length);
    const go = (p, text) => ({ marks: [{ p, n: '!' }], text }), list = make => { if (!(busy && way.length) && (!way.length || !s.clean(way) || g.time - wayT > 8)) { way = make(); wayT = g.time; } return way; };
    const show = l => l.length ? { marks: l.map((x, i) => ({ p: at(x), e: body(x), n: String(i + 1) })), text: `${touch ? 'Hold Strike' : 'Hold the left button'}, sweep over ${l.map((_, i) => i + 1).join(', ')}, let go` } : null;
    if (ig.phase === 'escape') { way = []; return ig.clear ? { marks: [], text: 'You are clear. Look back' } : go(c.copy(g.pos).multiplyScalar(2).clone(), `Get out! ${touch ? 'Tap Strike' : 'Click'} at the marker`); }
    if (!busy) { // what comes before any strike
      if (g.cue() === 'pulse') return { marks: [], text: `${touch ? 'Tap Pulse' : 'Press R'} ${g.tethers ? 'to tear the tethers off' : g.shellOn ? 'to break the shell around you' : 'to finish the damaged ship'}` };
      out = g.contain > (out ? 30 : 60); if (out) { way = []; return go(c.copy(g.pos).multiplyScalar(2).clone(), `Get out! ${touch ? 'Tap Strike' : 'Click'} at the marker`); }
      if (g.stage && g.energy < T.strikeCost * 2) { way = []; return { marks: [], text: 'Keep moving, your energy is refilling' }; }
    }
    if (g.stage === 0) { const f = g.survey(); if (f || busy && way.length) { const w = show(list(() => row(F.formations.filter(f => f.tag === 'survey' && f.center.lengthSq() < g.pos.lengthSq()), most))); if (w) return w; }
      if (!g.decoded) return { marks: [], text: g.scanE ? 'Reading the planet' : `Aim at the planet and ${touch ? 'tap Scan' : 'press F'}` }; return go(past(c.set(0, 0, 0).clone()), `Aim at the marker, then ${tap}`); }
    if (g.stage === 1) { const w = show(list(() => row(F.formations.filter(f => f.tag === 'vanguard'), most))); if (w) return w; return go(past(c.set(0, 0, 0).clone()), `Aim at the marker, then ${tap}`); }
    if (hold) { // the crews above the shaft, those already cutting first
      const l = ig.crews.slice().sort((a, b) => (b.cutting ? 1 : 0) - (a.cutting ? 1 : 0) || far(a.center) - far(b.center)); if (!l.length && !(busy && way.length)) { way = []; return far(ig.tap.pos) > 30000 ? go(past(c.copy(ig.tap.pos).setLength(52000).clone()), `Back to the shaft. Aim at the marker, then ${tap}`) : { marks: [], text: 'Stay here. Crews are coming to close the shaft' }; }
      return show(list(() => { const o = []; for (const f of l) if (o.length < most && far(f.center) < T.strikeReach && s.clean([...o, { f }])) o.push({ f }); return o; })) || (l.length ? go(past(l[0].center), `Aim at the marker, then ${tap}`) : null);
    }
    let t = g.lead(); if (!t) return null;
    if (g.stage > 2 && !g.aegis()) { // a shaft to read, then to dive into
      const read = S.taps.filter(e => e.alive && e.det === 3).sort((a, b) => far(a.pos) - far(b.pos))[0]; if (read) t = read;
      else if (!busy) { way = []; if (g.hiddenByPlanet(t.pos, far(t.pos)) || far(t.pos) > 70000) return go(past(t.pos), `Aim at the marker, then ${tap}`); return { marks: [{ p: t.pos, n: '!' }], text: g.scanE ? 'Keep the marker in view' : `Aim at the marker and ${touch ? 'tap Scan' : 'press F'}` }; }
    } if (t !== led && !busy) { led = t; way = []; }
    return show(list(() => { const x = { e: t }; return far(t.pos) < T.strikeReach * 1.3 && s.clean([x]) ? more([x]) : t.type === 'tap' && far(t.pos) < T.strikeReach * 1.3 ? faster(x) : []; })) || go(past(t.pos), `Aim at the marker, then ${tap}`);
  }
  return { guide, reset };
}
