// The Axiom: a civilization whose defence is geometry. It has no fleet and fires nothing. Numbers are in rules.js (T.axiom).
//   Corners hang round a heart. Between them stand planes, and a plane turns away whatever comes, however fast.
//   A plane stands only while all its corners do. Break one and its planes go out at once, also for the rest of the same strike.
//   After a moment the corners that are left close a new figure, and the lost corner grows back out of the heart.
//   Inside a closed figure the probe is held. Every wound in the heart makes it restate itself with more corners.
// So the order of a line decides, not its force: first what opens the way, then what lies behind it.
import * as THREE from 'three';
import { WORLD, SUN, COL, calm } from './config.js';
import { T } from './rules.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v)), a = V(), b = V(), c = V(), d = V(), q = new THREE.Quaternion();
// A third part follows the last wound: twelve corners round its world. There it is the player who hangs planes, by the same rule (see the foil below).
const P = (1 + Math.sqrt(5)) / 2, signs = [-1, 1];
const FORMS = { // where the corners stand, by how many there are
  4: [[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]],
  6: [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]],
  8: signs.flatMap(x => signs.flatMap(y => signs.map(z => [x, y, z]))),
  world: signs.flatMap(x => signs.flatMap(y => [[x, y, 0], [x, 0, y], [0, x, y]])), // four planes through the middle, six corners on each
  12: signs.flatMap(x => signs.flatMap(y => [[0, x, y * P], [x, y * P, 0], [y * P, 0, x]]))
};
// The planes round a set of points: every flat side of their hull, as a list of corners in order. One that runs through the heart is left out: there the figure stays open
export function hull(pts, least) {
  const out = [], seen = new Set(), n = V(), m = V(), u = V(), w = V(); let open = pts.length < 4;
  for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) for (let k = j + 1; k < pts.length; k++) {
    n.copy(pts[j]).sub(pts[i]).cross(m.copy(pts[k]).sub(pts[i])); if (n.lengthSq() < 1e-6) continue; n.normalize(); let h = n.dot(pts[i]); const side = pts.map(p => n.dot(p) - h), e = 1e-3 * pts[i].length();
    if (side.some(s => s > e) && side.some(s => s < -e)) continue; if (side.some(s => s > e)) { n.negate(); h = -h; } const on = pts.map((_, x) => x).filter(x => Math.abs(side[x]) <= e), key = on.join(); if (seen.has(key)) continue; seen.add(key);
    if (on.length === pts.length || h < least) { open = true; continue; } // flat, or through the heart
    m.set(0, 0, 0); on.forEach(x => m.add(pts[x])); m.divideScalar(on.length); u.copy(pts[on[0]]).sub(m).normalize(); w.crossVectors(n, u); const at = x => { const r = V().copy(pts[x]).sub(m); return Math.atan2(r.dot(w), r.dot(u)); };
    out.push(on.map(x => [x, at(x)]).sort((x, y) => x[1] - y[1]).map(x => x[0]));
  }
  return { faces: out, open };
}

const MAXF = 40, MAXV = MAXF * 9, MAXC = 18;
export function createAxiom(g, ctx, k) { // k: { hold, drain } from game.js
  const { X, A, H, S } = g, C = T.axiom, root = new THREE.Group(); root.visible = false; ctx.scene.add(root);
  const N = { on: false, center: V(), home: V(), proof: 0, shells: [], heart: null, corners: [], held: 0, closed: false, turned: 0, broken: 0, restateT: 0, end: 0, told: {}, world: false, foils: [], line: [], hung: 0 }; let owed = 0;
  const say = (key, text, kind, sec = 3.4, every = 20) => { if (g.time - (N.told[key] ?? -99) < every) return; N.told[key] = g.time; H.say(text, sec, kind); };

  // ---------- The picture: dark slabs, a heart that keeps its wounds, planes of light ----------
  const body = `float l=max(dot(n,sun),0.);vec3 r=reflect(-e,n);float f=pow(1.-max(dot(n,e),0.),3.);`, head = 'precision highp float;uniform vec3 sun,warm;varying vec3 p,bc;varying vec3 w,ce;';
  const vert = `attribute vec3 bary;varying vec3 p,bc,w,ce;void main(){p=position;bc=bary;vec4 o=modelMatrix*vec4(position,1.);w=o.xyz;ce=cameraPosition;gl_Position=projectionMatrix*viewMatrix*o;}`;
  const split = geo => { const o = geo.toNonIndexed(), n = o.attributes.position.count, B = new Float32Array(n * 3); for (let i = 0; i < n; i++) B[i * 3 + i % 3] = 1; o.setAttribute('bary', new THREE.BufferAttribute(B, 3)); return o; };
  const slabG = split(new THREE.OctahedronGeometry(1, 0)), heartG = split(new THREE.IcosahedronGeometry(1, 1)), shared = { sun: { value: SUN }, warm: { value: new THREE.Color(COL.gold) } };
  const slabM = () => new THREE.ShaderMaterial({ uniforms: { ...shared, k: { value: 1 }, mine: { value: 0 } }, vertexShader: vert, fragmentShader: `${head}uniform float k,mine;
    void main(){vec3 n=normalize(cross(dFdx(w),dFdy(w))),e=normalize(ce-w);if(dot(n,e)<0.)n=-n;${body}
    float d=min(bc.x,min(bc.y,bc.z)),x=1.-smoothstep(0.,fwidth(d)*1.6+.012,d),s=smoothstep(.06,0.,abs(fract(p.y*7.)-.5)*step(abs(p.y),.5));
    vec3 g=mix(warm,vec3(.35,.72,1.),mine);gl_FragColor=vec4(vec3(.035,.04,.05)+vec3(1.,.93,.84)*l*.34+vec3(.3,.42,.6)*f*.5+g*(x*1.7+s*.5)*k,1.);}` });
  const wounds = [0, 1, 2].map(() => new THREE.Vector4(0, 0, 0, 0)), ways = [0, 1, 2].map(() => new THREE.Vector4(0, 0, 1, 0)); // where the probe went through: a point, its age; the way, how wide
  const heartM = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { ...shared, t: { value: 0 }, hurt: { value: 0 }, wo: { value: wounds }, wa: { value: ways } }, vertexShader: vert, fragmentShader: `${head}uniform float t,hurt;uniform vec4 wo[3],wa[3];
    void main(){vec3 n=normalize(cross(dFdx(w),dFdy(w))),e=normalize(ce-w);if(dot(n,e)<0.)n=-n;${body}float hot=0.;
    for(int i=0;i<3;i++)if(wa[i].w>0.){vec3 o=p-wo[i].xyz;float q=length(o-wa[i].xyz*dot(o,wa[i].xyz)),j=wa[i].w*(1.+.22*sin(atan(o.y,o.x)*5.+p.z*9.));if(q<j)discard;hot=max(hot,smoothstep(j*3.2,j,q)*(.45+1.6*exp(-wo[i].w*.16)));}
    float d=min(bc.x,min(bc.y,bc.z)),x=1.-smoothstep(0.,fwidth(d)*1.6+.01,d);
    vec3 c=vec3(.05,.045,.045)+vec3(1.,.9,.78)*l*.3+warm*(f*.5+x*.42)*(1.-.5*hurt);if(!gl_FrontFacing)c=vec3(1.,.3,.07)*(.42+.14*sin(t*3.));gl_FragColor=vec4(c+vec3(1.,.28,.06)*hot*1.5,1.);}` });
  const heartMesh = new THREE.Mesh(heartG, heartM); root.add(heartMesh);
  const meshes = Array.from({ length: MAXC }, () => { const m = new THREE.Mesh(slabG, slabM()); m.visible = false; root.add(m); return m; });
  const geo = new THREE.BufferGeometry(), pos = new THREE.BufferAttribute(new Float32Array(MAXV * 3), 3), edge = new THREE.BufferAttribute(new Float32Array(MAXV * 2), 2), lit = new THREE.BufferAttribute(new Float32Array(MAXV * 2), 2);
  for (const x of [pos, edge, lit]) x.setUsage(THREE.DynamicDrawUsage); geo.setAttribute('position', pos); geo.setAttribute('edge', edge); geo.setAttribute('lit', lit);
  const hitAt = { value: V() }, hitT = { value: 9 }, planeM = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { ...shared, t: { value: 0 }, hitAt, hitT },
    vertexShader: 'attribute vec2 edge,lit;varying vec2 E,L;varying vec3 w,ce;void main(){E=edge;L=lit;w=(modelMatrix*vec4(position,1.)).xyz;ce=cameraPosition;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}',
    fragmentShader: `precision highp float;uniform vec3 warm;uniform float t,hitT;uniform vec3 hitAt;varying vec2 E,L;varying vec3 w,ce;
    void main(){vec3 n=normalize(cross(dFdx(w),dFdy(w))),e=normalize(ce-w);float f=1.-abs(dot(n,e)),k=L.x,x=E.x,near=smoothstep(200.,2600.,length(ce-w));
    float line=exp(-x/60.)*.9+exp(-x/420.)*.22,rows=smoothstep(.94,1.,abs(fract(x/900.-t*.06)*2.-1.));
    float r=length(w-hitAt),wave=exp(-pow((r-hitT*9000.)/500.,2.))*exp(-hitT*1.8)*3.+exp(-r/900.)*exp(-hitT*3.)*2.;
    float body=.035+.16*f*f+rows*.05,on=smoothstep(0.,1.,k);if(k<.999)body*=.25+.75*step(fract(x/260.-t*1.5),k);
    gl_FragColor=vec4(mix(warm,vec3(1.,.3,.12),L.y*.8)*((body*near+line)*on+wave*step(.999,k)*smoothstep(0.,4000.,length(ce-w))),1.);}` });
  const planes = new THREE.Mesh(geo, planeM); planes.frustumCulled = false; planes.renderOrder = 7; root.add(planes);

  // ---------- Bodies ----------
  const near = (p, o, n, r) => { a.copy(n).sub(o); const l = a.lengthSq(), t = l ? clamp(b.copy(p).sub(o).dot(a) / l, 0, 1) : 0; return a.multiplyScalar(t).add(o).distanceTo(p) < r ? a.clone() : null; };
  const thing = (type, r, name) => ({ type, r, name, index: 0, pos: V(), vel: V(), alive: true, det: 3, hp: 1, max: 1, imp: 0, sub: 0, charge: 0, wounds: [], weak: null, obj: null, linked: 0, touch(o, n, pad) { return near(this.pos, o, n, r + pad); }, setAnalyzed() {}, setDamage() {} });
  const heart = N.heart = thing('heart', C.heartR, 'The heart');
  const solid = (s, f) => f.k >= 1 && f.at.every(e => e.alive && !(e.sub > 0) && e.grown >= 1), member = e => e.alive && !(e.sub > 0) && e.grown >= 1;
  function shell(n, R, spin, tag) {
    const s = { R, faces: [], open: true, wait: 0, axis: V(.3, 1, .2).normalize(), spin, turn: new THREE.Quaternion() };
    s.corners = FORMS[n].map((p, i) => { const e = thing('corner', C.cornerR, `${tag} ${'ABCDEFGHIJKL'[i]}`); e.index = N.corners.length; e.shell = s; e.wait = 0; e.base = V(...p).normalize(); e.grown = 0; e.back = 0; N.corners.push(e); return e; }); return s;
  }
  function place() { for (const s of N.shells) for (const e of s.corners) { c.copy(e.pos); e.pos.copy(e.base).applyQuaternion(s.turn).multiplyScalar(s.R * (e.grown < 1 ? .12 + .88 * e.grown * (2 - e.grown) : 1)); if (!N.world) e.pos.add(N.center); } heart.pos.copy(N.center); }
  function close(s, k0 = 0) { // the figure the corners that are left make
    const on = s.corners.filter(member), h = hull(on.map(e => e.base.clone().multiplyScalar(s.R)), C.heartR * 1.15), old = new Map(s.faces.map(f => [f.key, f])); s.open = h.open; s.wait = 0;
    s.faces = h.faces.map(l => { const at = l.map(i => on[i]), key = at.map(e => e.index).sort((x, y) => x - y).join(); return old.get(key) || { key, at, k: k0, hit: 0, n: V() }; });
  }
  function state(i) { // the i-th statement of the figure
    N.proof = i; N.corners = []; const [n, m] = C.proofs[i]; N.shells = [shell(n, C.outer, C.spin * (1 + i * .25), 'Corner')]; if (m) N.shells.push(shell(m, C.inner, -C.spin * (1.5 + i * .25), 'Inner corner')); place();
  }

  // ---------- The foil ----------
  // Three corners struck one after another span a plane. If it runs through the world it hangs there, and holds as long as its corners are kept. Hung long enough it wakes, and the world falls into it
  const W = C.world, tint = { on: 0x4fb0ff, off: 0xff4a2a }, span = l => a.copy(l[1].base).sub(l[0].base).cross(b.copy(l[2].base).sub(l[0].base)).normalize(), off = l => Math.abs(span(l).dot(l[0].base)), through = l => off(l) < .2;
  N.misses = (chain, i, e) => { if (!N.world || i < 2) return false; const l = chain.slice(0, i).map(x => x.e), m = l.length; if (l.some(x => !x)) return false; return !(m > 2 && through(l.slice(-3))) && !through([l[m - 2], l[m - 1], e]); };
  function encircle() {
    N.world = true; N.restateT = 0; N.corners = []; N.foils = []; N.line = []; N.shells = [shell('world', W.r, 0, 'Corner')]; const s = N.shells[0]; s.turn.setFromUnitVectors(s.corners[0].base, a.copy(g.pos).normalize()); for (const e of s.corners) { e.r = W.corner; e.far = W.far; } place();
    g.P.groundLights(1); A.play('detected'); H.title('Flatten the planet', 'Strike three corners in one straight line', 4.6);
  }
  const flat = g.P.flat, high = p => p.dot(flat.n);
  function mark(e, x) { // a corner of the world figure is not broken. It is used
    if (x?.p === 'slip') return; const run = g.strike.run; if (N.lineOf !== run) { N.lineOf = run; N.line = []; } N.line.push(e); e.lit = 1; for (const f of N.foils) if (f.on.includes(e)) f.left = f.hold; if (x?.p === 'turn') e.sub = T.moleTime * 2; X.flash(e.pos.clone(), 5200, .5, tint.on, 1.6);
    const l = N.line.slice(-3); if (l.length < 3 || flat.t >= 0) return; if (!through(l)) { if (N.misses(N.line.map(e => ({ e })), N.line.length - 1, e)) say('miss', 'That line missed the planet. Go straight across', 'danger', 2.6, 3); return; }
    const m = span(l).clone(), n = m.clone().applyQuaternion(e.shell.turn), on = N.line.filter(e => Math.abs(e.base.dot(m)) < .01), hold = (W.hold + W.more * (on.length - 3)) * (on.some(e => e.sub > 0) ? 2 : 1), old = N.foils[0];
    if (old && Math.abs(old.n.dot(n)) > .99) { old.on = [...new Set([...old.on, ...on])]; old.left = old.hold = Math.max(old.hold, hold); return; }
    N.foils = [{ n, on, k: 0, age: 0, left: hold, hold, from: l[0].pos.clone() }]; N.hung++; A.play('cut'); g.shake = 1; X.shock(e.pos.clone(), 9000, 1.4, tint.on); H.title('The foil is up', `Keep it up for ${W.wake} seconds`, 3.8);
  }
  function foils(dt) { // the world pulls at what hangs through it
    for (const e of N.corners) e.lit = Math.max(0, (e.lit || 0) - dt * .7); const f = N.foils[0]; N.held = 0; if (!f) return; f.k = Math.min(1, f.k + dt / 2.6); if (flat.t >= 0) return awake(dt, f);
    f.left -= dt; f.age += dt; N.held = 1; if (!g.strike.run) k.hold(W.pull * dt, true); if (f.left < 6) say('keep', 'The foil is letting go', 'danger', 3, 9);
    if (f.age >= W.wake) { N.held = 0; flat.wake(f.n, f.from); A.play('flat'); g.contain = 0; H.title('It is awake', 'The planet falls into it. So will you. Get away', 4.4); } else if (f.left <= 0) { N.foils = []; N.held = 0; A.play('tetherBreak'); A.play('groan'); k.hold(W.slip); H.say('The foil fell. Put it up again', 3.2, 'danger'); }
  }
  function awake(dt, f) { // space runs down towards the plane, and everything in it
    const z = high(g.pos), t = flat.t, flatR = Math.sqrt(Math.max(0, g.pos.lengthSq() - z * z)); if (t < 3) return; if (!g.strike.run) g.pos.addScaledVector(f.n, -Math.sign(z || 1) * Math.min(Math.abs(z), W.drag * (t - 3) * dt)); g.shake = Math.max(g.shake, .12);
    if (flatR < flat.radius && Math.min(Math.abs(z), Math.sign(z) !== Math.sign(N.wasZ || z) ? 0 : 1e9) < W.thick) { N.caught = true; } N.wasZ = z; if (N.caught || Math.abs(z) > W.clear || t > 24) { N.end = .01; g.end = 'won'; H.title('', '', 0); }
  }
  function show() { // what hangs, and what the line being planned would hang
    const C2 = g.P.cut; const f = N.foils[0], up = flat.t; C2.foil(0, up > 4.5 ? null : f?.n, f?.from, W.r, f?.k, f ? (up >= 0 ? 1 + up * .5 : f.left > 6 ? 1 : .45 + .55 * Math.abs(Math.sin(f.left * 4))) * (up > 3 ? Math.max(0, 1 - (up - 3) / 1.5) : 1) : 0, up > 0 ? 0xbfe4ff : tint.on);
    const l = N.world && g.strike.focus ? g.strike.chain.map(x => x.e).slice(-3) : []; if (l.length < 3 || l.some(e => !e) || flat.t >= 0) return C2.foil(2, null); const d = off(l), n = span(l).clone(); if (n.dot(l[0].base) < 0) n.negate(); C2.foil(2, n.applyQuaternion(l[0].shell.turn), l[0].pos, W.r * Math.sqrt(1 - d * d), 1, .55, d < .2 ? tint.on : tint.off, d < .2 ? 0 : d * W.r);
  }

  // ---------- The rule ----------
  // Where the way from p to n first meets a plane that stands, or null. gone: corners that will be broken by then. Within reach of a corner its planes do not count: you hit the corner
  function meet(p, n, gone) {
    let best = null, m = 1; d.copy(n).sub(p);
    for (const s of N.shells) for (const f of s.faces) {
      if (!solid(s, f) || gone && f.at.some(e => gone.has(e))) continue; const A0 = f.at[0].pos; a.copy(f.at[1].pos).sub(A0).cross(b.copy(f.at[2].pos).sub(A0)).normalize(); const v = a.dot(d); if (Math.abs(v) < 1e-6) continue; const t = b.copy(A0).sub(p).dot(a) / v; if (t < 0 || t > m) continue;
      c.copy(p).addScaledVector(d, t); let inside = true, sign = 0; for (let i = 0; i < f.at.length && inside; i++) { const u = f.at[i].pos, w = f.at[(i + 1) % f.at.length].pos, z = b.copy(w).sub(u).cross(q0.copy(c).sub(u)).dot(a); if (sign && z * sign < 0) inside = false; sign ||= Math.sign(z); }
      if (!inside || f.at.some(e => e.pos.distanceTo(c) < C.cornerR)) continue; m = t; best = { f, t, at: c.clone(), n: a.clone() };
    }
    return best;
  }
  const q0 = V(), a1 = V(), mate = (e, dead) => e.shell.corners.filter(o => o !== e && member(o) && !dead?.has(o)).sort((x, y) => x.pos.distanceTo(e.pos) - y.pos.distanceTo(e.pos))[0]; // the corner that a heavy hit throws this one into
  N.meet = meet; N.mate = mate; N.member = member;
  // A line is judged once, leg by leg, and flown as it was judged. The figure turns all the while: judged again on the way, a plane seen edge-on would catch the probe beside the very corner it aims at
  const ahead = () => ({ p: g.pos.clone(), gone: new Set(), dead: new Set(), open: false }); // where the probe will be by then, what holds no plane any more, what is broken, and whether the heart was hit
  function judge(st, x, to) { // the plane in the way of the next leg, or null. undefined: its target will be gone, the leg is left out
    if (x?.e && st.dead.has(x.e)) return undefined; const p = st.p, L = p.distanceTo(to); st.p = to.clone(); if (x?.p === 'slip' || st.open) return null; let m = null;
    const pass = N.targets().filter(e => e !== x?.e && !st.dead.has(e) && !(e.imp > 0)).map(e => { const o = e.touch(p, to, 14); return o && { e, d: o.distanceTo(p) - Math.sqrt(Math.max(0, (e.r + 14) ** 2 - o.distanceToSquared(e.pos))) }; }).filter(Boolean); // what it runs into on the way breaks as well
    for (;;) { m = meet(p, to, st.gone); const o = pass.find(o => !st.dead.has(o.e) && (!m || o.d < m.t * L)); if (!o) break; if (o.e === heart) { st.open = true; return null; } st.dead.add(o.e); st.gone.add(o.e); }
    if (m) return Object.assign(m, { d: m.t * L }); if (!x?.e) return null; if (x.e === heart) { st.open = true; return null; }
    const o = x.p === 'mass' ? mate(x.e, st.dead) : null; for (const e of o ? [x.e, o] : [x.e]) { st.gone.add(e); if (x.p !== 'turn') st.dead.add(e); } return null;
  }
  // For a line that is being planned: the plane in the way of the i-th leg, given everything before it
  N.stops = (chain, i, p, to) => { if (!N.on || N.world) return null; const st = ahead(); for (let j = 0; j < i; j++) if (chain[j].e) judge(st, chain[j], chain[j].e.pos); return judge(st, chain[i], to) || null; };
  // For a line that is let go: the same for all its legs
  N.walls = list => { if (!N.on || N.world || !list[0]?.e) return null; const st = ahead(); return list.map(x => { const from = st.p, m = judge(st, x, x.e.pos); return m === undefined ? null : { from, m }; }); };
  // How far the probe can run on from p before a plane, so that it never glides into one the player did not draw a line through
  N.room = (p, way, far, e) => { const m = N.on && meet(p, a1.copy(p).addScaledVector(way, far), e && new Set([e])); return m ? m.t * far : far; };
  N.targets = () => [...N.corners.filter(e => e.alive && e.grown >= 1), ...(heart.alive ? [heart] : [])];
  N.refuse = (id, x) => N.world ? id === 'turn' ? '' : 'Nothing here to use it on' : x.e !== heart ? '' : id === 'mass' ? 'Force is not what it lacks' : id === 'turn' ? 'It listens to nothing' : '';

  // ---------- Contact ----------
  const turned = () => { N.turned++; say('rule', N.turned < 2 ? 'A wall threw you back. Break one of its corners and it falls' : 'A wall. Break one of its corners first', 'danger', 3.6, 6); };
  N.collide = (x, v) => { // every step of the probe's way. x: the target of this leg
    const r = g.strike.run, fast = !!r, w = r?.walls?.[r.i], set = w && w.from.distanceTo(r.from) < 2500, wall = set ? w.m : null; // set: this leg was judged when it was let go, and starts where it was meant to
    const m = x?.p === 'slip' ? null : !set ? meet(g.old, g.pos) : wall && r.from.distanceTo(g.pos) >= wall.d ? Object.assign(wall, { at: r.from.clone().addScaledVector(r.dir, wall.d) }) : null;
    for (const e of N.targets()) { if (x?.p === 'slip' || e.imp > 0 || x?.p === 'turn' && x.e === e || !e.alive || wall && x.e === e) continue; const at = e.touch(g.old, g.pos, fast && x?.e === e ? 250 : 14); if (!at || m && at.distanceTo(g.old) > m.at.distanceTo(g.old) + C.cornerR) continue; if (v > T.pierce) hit(e, at, x); else { push(at, c.copy(at).sub(e.pos).normalize(), v); say('slow', 'Too slow to go through. Strike it', 'danger', 2, 3); } return; }
    if (!m) return; m.f.hit = 1; hitAt.value.copy(m.at); hitT.value = 0; const n = m.n; if (n.dot(a.copy(g.vel)) > 0) n.negate(); push(m.at, n, v); X.deflect?.(m.at, n); X.shock(m.at, 2600, 1, COL.gold); A.play('shieldHit', { k: 1.3 }); H.hurt(.5); g.shake = Math.max(g.shake, fast ? .9 : .4); owed += fast ? C.hold : C.hold * .25; if (fast) k.drain(C.drain); turned();
  };
  function push(at, n, v) { const s = g.vel.dot(n); if (s < 0) g.vel.addScaledVector(n, -2 * s); g.vel.setLength(Math.min(v, 5000)); g.pos.copy(at).addScaledVector(n, 90); }
  function hit(e, at, x) {
    const way = c.copy(g.vel).normalize().clone(); e.imp = 1.2; g.stats.rams++; g.stats.topHit = Math.max(g.stats.topHit, g.vel.length()); if (!N.world) g.vel.multiplyScalar(C.toll); H.hit('ram'); X.pierce(at, way, e === heart ? 8 : 4); A.play('crack', { k: e === heart ? 1 : .5 }); g.shake = 1; if (!calm) { g.slow = e === heart ? .2 : .07; g.slowK = e === heart ? .05 : .1; }
    if (e === heart) return wound(at, way); if (N.world) return mark(e, x); const o = x?.e === e && x.p === 'mass' ? mate(e) : null; crack(e, way);
    if (o) { const w = c.copy(o.pos).sub(e.pos).normalize().clone(); X.pierce(o.pos.clone(), w, 5); crack(o, w); say('two', 'One corner thrown into the next', 'good', 2.4, 4); }
  }
  function crack(e, way) { // a corner goes, and every plane that hung from it with it
    if (!e.alive) return; e.alive = false; e.grown = 0; e.back = C.back; N.broken++; g.stats.objects++; const s = e.shell, lost = s.faces.filter(f => f.at.includes(e)); s.faces = s.faces.filter(f => !lost.includes(f)); s.open = true; s.wait = C.reform;
    for (let i = 0; i < 4; i++) { const p = e.pos.clone().addScaledVector(a.randomDirection(), C.cornerR * .6), v = way.clone().multiplyScalar(1500).add(b.randomDirection().multiplyScalar(500)); if (!g.strike.later(p, v)) X.explosion(p, 3, { ring: !i, debris: true }); }
    for (const f of lost) { a.set(0, 0, 0); for (const o of f.at) a.add(o.pos); X.flash(a.divideScalar(f.at.length).clone(), 1500, .4, COL.gold, 1.5); } if (lost.length) A.play('shieldCollapse'); say('falls', `${lost.length} ${lost.length === 1 ? 'wall' : 'walls'} down`, 'good', 1.8, 8);
  }
  function wound(at, way) {
    const i = N.proof, size = C.heartR, inv = q.copy(heartMesh.quaternion).invert(), o = wounds[i], w = ways[i]; a.copy(at).sub(heart.pos).divideScalar(size).applyQuaternion(inv); o.set(a.x, a.y, a.z, 0); a.copy(way).applyQuaternion(inv); w.set(a.x, a.y, a.z, .25);
    heart.wounds.push(1); heart.hp = heart.max - heart.wounds.length; heartM.uniforms.hurt.value = heart.wounds.length / heart.max; A.play('bigRam', { k: 1.3 }); A.play('groan'); X.explosion(at.clone().addScaledVector(way, size * 2), 7, { ring: true, debris: true }); X.shock(heart.pos.clone(), C.outer, 1.6, COL.ember); g.post.flash(calm ? .1 : .3); g.energy = T.energy; g.starved = false; g.contain = Math.max(0, g.contain - C.relief); owed = 0;
    for (const s of N.shells) { s.faces = []; s.open = true; }
    if (heart.hp > 0) { N.restateT = C.restate; H.title(['The figure fails', 'It fails again'][i], ['Two more hits. It returns with more corners', 'One more hit. It returns with more corners'][i], 3.6); A.play('anchorDown'); return; }
    heart.alive = false; N.fallT = .01; H.title('The heart is broken', 'Now destroy its planet', 4);
  }

  // ---------- Time ----------
  N.begin = () => {
    N.on = true; g.stage = 2; g.decoded = true; g.fall = false; S.root.visible = false; for (const e of [...S.all, ...S.ships]) e.alive = false; g.F.reset(); g.navy.clear(); g.net.act = {}; g.net.used = []; g.P.shield.set(0); g.P.shield.visible = false; g.link();
    N.home.copy(WORLD.start).setLength(C.at); N.center.copy(N.home); N.told = {}; Object.assign(N, { held: 0, closed: false, turned: 0, broken: 0, restateT: 0, end: 0, world: false, foils: [], line: [], lineOf: null, hung: 0, fallT: 0, gone: false, caught: false, wasZ: 0 }); owed = 0; Object.assign(heart, { alive: true, hp: C.proofs.length, max: C.proofs.length, imp: 0, sub: 0 }); heart.wounds.length = 0; heartM.uniforms.hurt.value = 0; ways.forEach(w => { w.w = 0; }); hitT.value = 9;
    state(0); for (const e of N.corners) e.grown = 1; place(); for (const s of N.shells) close(s, 1);
    g.pos.copy(N.home).setLength(C.at + C.from).add(a.set(6000, 2500, 0)); g.old.copy(g.pos); g.quat.setFromRotationMatrix(new THREE.Matrix4().lookAt(g.pos, N.center, a.set(0, 1, 0))); g.vel.copy(N.center).sub(g.pos).setLength(900); root.visible = true; H.title('The Axiom', 'No fleet. No guns. It does not think you can exist', 4.6); draw(0);
  };
  N.lead = () => heart.alive ? heart : null;
  N.leave = () => { N.on = N.world = false; N.foils = []; root.visible = false; S.root.visible = true; };
  N.inside = () => N.shells.filter(s => !s.open && s.faces.length && s.faces.every(f => { if (!solid(s, f)) return false; const o = f.at[0].pos; a.copy(f.at[1].pos).sub(o).cross(b.copy(f.at[2].pos).sub(o)); return a.dot(b.copy(g.pos).sub(o)) * a.dot(c.copy(N.center).sub(o)) > 0; })).length;
  N.update = dt => {
    if (owed && !g.strike.run && !g.strike.wake) { k.hold(owed); owed = 0; } heart.imp -= dt; const well = g.powers.wells.some(w => w.p.distanceTo(N.center) < C.outer + T.wellR); // a well holds the corners where they are: nothing closes, nothing grows
    for (const o of wounds) o.w += dt; if (N.fallT && !N.world) { N.fallT += dt; fall(N.fallT); if (N.fallT > 6) encircle(); else { place(); N.held = 0; return; } }
    if (N.restateT > 0 && !g.end) { if ((N.restateT -= dt) <= 0) { state(heart.wounds.length); A.play('detected'); H.title(['', 'Hit it again', 'The last hit'][N.proof], 'Two layers of walls now. Break a corner of each', 3.4); } }
    if (!g.end && !N.world) { a.copy(g.pos).sub(N.center); const l = a.length(); if (!well && l > C.outer * 1.2 && N.center.distanceTo(N.home) < C.leash) N.center.addScaledVector(a, C.advance * dt / l); else if (N.center.distanceTo(N.home) >= C.leash) N.center.lerp(N.home, .02 * dt); } // it comes to close round you
    for (const s of N.shells) {
      if (!well) s.turn.premultiply(q.setFromAxisAngle(s.axis, s.spin * dt)); let fresh = false;
      for (const e of s.corners) { e.imp -= dt; if (e.sub > 0) { if (e.was !== 1) { e.was = 1; s.faces = s.faces.filter(f => !f.at.includes(e)); s.open = true; s.wait = C.reform; } if ((e.sub -= dt) <= 0) { e.was = 0; fresh = true; } continue; }
        if (well || N.restateT > 0 || g.end) continue; if (!e.alive) { if ((e.back -= dt) <= 0) { e.alive = true; e.grown = 0; } } else if (e.grown < 1 && (e.grown = Math.min(1, e.grown + dt / C.grow)) >= 1) fresh = true; }
      if (N.world) continue; if (fresh && s.corners.every(e => !e.alive || e.grown >= 1)) { if (!s.wait) close(s); } if (s.wait > 0 && !well && N.restateT <= 0 && (s.wait -= dt) <= 0) close(s); if (!well) for (const f of s.faces) f.k = Math.min(1, f.k + dt / C.fade);
    }
    place(); if (N.world) { if (!g.end) foils(dt); return; } const n = g.end ? 0 : N.inside(); if (n && !N.held) { say('shut', 'The walls closed around you. Break a corner', 'danger', 3.4, 5); A.play('tether'); } N.held = n; if (n && !g.strike.run) k.hold(C.cage[n - 1] * dt, true);
  };
  // The last wound: the corners let go one after another, the heart last
  const fall = t => { for (const s of N.shells) s.faces = []; N.corners.forEach((e, i) => { if (e.alive && t > .8 + i * .16) { e.alive = false; X.explosion(e.pos.clone(), 5, { ring: true, debris: true }); A.play('explode', { k: 1.2, dist: e.pos.distanceTo(g.pos) }); } }); if (!N.gone && t > 4.4) { N.gone = true; X.explosion(heart.pos.clone(), 16, { ring: true, debris: true }); X.shock(heart.pos.clone(), 16000, 2.4, COL.gold); A.play('anchorDown', { k: 1.4 }); g.post.flash(calm ? .1 : .4); } };
  function draw(t) {
    heartMesh.visible = !N.gone; heartMesh.position.copy(heart.pos); heartMesh.scale.setScalar(C.heartR); heartMesh.quaternion.setFromAxisAngle(a.set(.2, 1, .1).normalize(), t * .05); heartM.uniforms.t.value = planeM.uniforms.t.value = t;
    meshes.forEach((m, i) => { const e = N.corners[i]; m.visible = !!e?.alive && e.grown > 0 && !(flat.t > 15); if (!m.visible) return; m.position.copy(e.pos); if (flat.t > 3) m.position.addScaledVector(flat.n, -high(e.pos) * Math.min(1, ((flat.t - 3) / 12) ** 2)); m.quaternion.setFromUnitVectors(a.set(0, 1, 0), b.copy(e.pos).sub(N.world ? c.set(0, 0, 0) : N.center).normalize()); const z = e.r * (.25 + .75 * e.grown); m.scale.set(z * .42, z * 1.5, z * .42); m.material.uniforms.k.value = .3 + .7 * e.grown; m.material.uniforms.mine.value = N.world ? Math.max(e.lit || 0, ...N.foils.filter(f => f.on.includes(e)).map(f => f.left > 6 || flat.t >= 0 ? 1 : Math.abs(Math.sin(f.left * 4)))) : e.sub > 0 ? 1 : 0; }); show();
    let i = 0; for (const s of N.shells) for (const f of s.faces) { // a fan from the middle, so that every point knows how far its edge is
      f.hit = Math.max(0, f.hit - .016); a.set(0, 0, 0); for (const e of f.at) a.add(e.pos); a.divideScalar(f.at.length);
      for (let j = 0; j < f.at.length && i < MAXV - 2; j++) { const u = f.at[j].pos, w = f.at[(j + 1) % f.at.length].pos; b.copy(w).sub(u).normalize(); c.copy(a).sub(u); const h = c.addScaledVector(b, -c.dot(b)).length(); for (const [p, x] of [[a, h], [u, 0], [w, 0]]) { pos.setXYZ(i, p.x, p.y, p.z); edge.setXY(i, x, 0); lit.setXY(i++, f.k, f.hit); } } }
    geo.setDrawRange(0, i); planes.visible = i > 0; for (const x of [pos, edge, lit]) x.needsUpdate = true;
  }
  N.draw = (dt, t) => { if (!N.on) return; hitT.value += dt; draw(t); };
  // ---------- What to do now: the next strike, marked on the targets themselves, and one plain sentence ----------
  let way = [], wayT = 0; const clear = (p, q) => near(a1.set(0, 0, 0), p, q, WORLD.planetR + 1600) === null, chainOf = l => l.map(e => ({ e })), free = l => l.every((e, i) => e.alive && !N.stops(chainOf(l), i, i ? l[i - 1].pos : g.pos, e.pos));
  const turnTo = e => c.copy(e.pos).sub(g.pos).angleTo(d.copy(heart.pos).sub(g.pos)), dist = e => e.pos.distanceTo(g.pos);
  function route() { // the shortest line that opens the way to the heart
    const l = N.shells.map(s => s.corners.filter(member)), by = new Map(N.corners.map(e => [e, turnTo(e) + dist(e) * 4e-6])), sorted = x => x.slice().sort((p, q) => by.get(p) - by.get(q)); if (!l[0]?.length) return []; const one = sorted(l[0]); for (const e of one) if (free([e, heart])) return [e, heart];
    if (l[1]) for (const e of one.slice(0, 7)) for (const o of sorted(l[1])) if (free([e, o, heart])) return [e, o, heart]; return [];
  }
  const straight = l => l.every((e, i) => e.alive && clear(i ? l[i - 1].pos : g.pos, e.pos));
  function ring() { // three in a straight line that can be seen from here
    let best = [], m = 1e9; for (const q of N.corners) for (const o of N.corners) { if (Math.abs(q.base.dot(o.base) - .5) > .01) continue; const z = N.corners.find(e => e.base.distanceTo(c.copy(q.base).sub(o.base)) < .01), l = [o, q, z]; if (!straight(l)) continue; let n = 0; for (const e of l) n += dist(e) + (clear(g.pos, e.pos) ? 0 : 3e5); if (n < m - 1) { m = n; best = l; } } return best;
  }
  N.guide = () => {
    if (!N.on || g.end) return null; const hold = g.I.touch ? 'Hold Strike' : 'Hold the left button', f = N.foils[0], busy = g.strike.focus || g.strike.run, fresh = (ok, make) => { if (busy && way.length) return way; if (!way.length || !ok(way) || g.time - wayT > 12) { way = make(); wayT = g.time; } return way; };
    const num = l => l.map((e, i) => ({ p: e.pos, e, n: String(i + 1) })), tired = n => g.energy < n * T.strikeCost && !busy;
    if (N.world && flat.t >= 0) { const z = high(g.pos), up = Math.sign(z) || 1, e = N.corners.filter(e => e.alive && high(e.pos) * up > 30000 && clear(g.pos, e.pos)).sort((p, q) => dist(p) - dist(q))[0]; way = [];
      if (Math.abs(z) < 32000 && e && flat.t < 12) return { marks: [{ p: e.pos, e, n: '!' }], text: 'Get out! Strike the marked corner' }; return { marks: [{ p: flat.n.clone().multiplyScalar(up * 90000).add(g.pos), n: '!' }], text: 'Get out! Aim at the marker, then tap ' + (g.I.touch ? 'Strike' : 'the left button') }; }
    if (N.world && N.corners.some(e => e.grown < 1) || N.fallT && !N.world) return null;
    if (f) { const need = Math.ceil(W.wake - f.age); if (f.left >= W.wake - f.age) { way = []; return { marks: [], text: `The foil holds. It wakes in ${need} s` }; } const l = fresh(l => l.length === 1 && f.on.includes(l[0]) && straight(l), () => f.on.filter(e => straight([e])).sort((p, q) => dist(p) - dist(q)).slice(0, 1)); return { marks: l.map(e => ({ p: e.pos, e, n: `${Math.max(0, Math.ceil(f.left))}` })), text: f.left < 10 ? 'Strike the marked corner, or the foil falls' : `Keep the foil up for ${need} s more` }; }
    if (N.world) { const l = fresh(l => l.length === 3 && straight(l), ring); return tired(3) ? { marks: num(l), text: 'Wait a moment, your energy is refilling' } : { marks: num(l), text: `${hold}, sweep over 1, 2, 3, let go` }; }
    if (N.restateT > 0) { way = []; return { marks: [], text: 'Stay back. It returns with more corners' }; }
    if (N.held) { const l = fresh(l => l.length === 1 && free(l), () => N.shells[N.held - 1 && N.shells.length - 1].corners.filter(e => member(e) && free([e])).sort((p, q) => dist(p) - dist(q)).slice(0, 1)); return { marks: num(l).map(m => ({ ...m, n: '!' })), text: 'You are locked in. Strike this corner' }; }
    if (N.shells.some(s => s.wait > 0) && !free([heart])) { way = []; return null; }
    const l = fresh(l => l[l.length - 1] === heart && l.slice(0, -1).every(member) && free(l), route); if (!l.length) return null; return { marks: num(l), text: tired(l.length) ? 'Wait a moment, your energy is refilling' : `${hold}, sweep over ${l.map((_, i) => i + 1).join(', ')}, let go` };
  };
  N.objective = () => N.world ? flat.t >= 0 ? ['Get away from the foil', `${Math.round(Math.abs(high(g.pos)) / 1000)} of ${W.clear / 1000} km`] : N.foils.length ? N.foils[0].left < W.wake - N.foils[0].age ? ['Keep the foil up', `It lets go in ${Math.max(0, Math.ceil(N.foils[0].left))} s`] : ['The foil holds', `It wakes in ${Math.ceil(W.wake - N.foils[0].age)} s`] : ['Flatten the planet', 'Three corners in one line'] : N.fallT ? ['The heart is destroyed', 'Now its planet'] : N.restateT > 0 ? ['Stay back', 'It returns with more corners'] : N.held ? ['You are locked in', 'Any corner lets you out'] : ['Destroy the heart', 'Break a corner, its walls fall'];
  return N;
}
