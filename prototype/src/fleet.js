// CERAPHIM - the fleet. Every ship is real: typed arrays, CPU steering, instanced drawing, all of them can be hit.
// Sections: tables, geometry, shaders, state, slots, orders, steering, fire control, queries, drawing.
import * as THREE from 'three';
import { WORLD, SUN, COL } from './config.js';

const TAU = Math.PI * 2, GOLD = 2.399963229728653, MAXF = 72, SHIP_R = 40;
const FLOOR = WORLD.planetR + 700, CLEAR = WORLD.shieldR + 2500;       // members stay above FLOOR, transits go around CLEAR
const TRANSIT = 1100, CEN_ACC = 260, AGILE = 620, ACC = 950;           // m/s, m/s2: what a formation and a member can do
const CHARGE = .8, WAVE = .55, VOLLEY = 3.4;                           // s: the tell, its travel through the ranks, time between volleys
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, smooth = x => x * x * (3 - 2 * x), rnd = (a, b) => a + Math.random() * (b - a);
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

// Hex spiral: a wall fills from the middle outward and keeps crisp rows
const HEXN = 1024, hexX = new Float32Array(HEXN), hexY = new Float32Array(HEXN);
{
  const D = [[-1, 1], [-1, 0], [0, -1], [1, -1], [1, 0], [0, 1]]; let i = 1;
  for (let k = 1; i < HEXN; k++) { let q = k, r = 0; for (const [dq, dr] of D) for (let s = 0; s < k && i < HEXN; s++) { hexX[i] = q + r * .5; hexY[i++] = r * .8660254; q += dq; r += dr; } }
}

// ---------- Geometry: K 0 hull, 1 eye, 2 engine, 3 armour plate (hidden until deployed) ----------
function fuse(parts) {
  const P = [], N = [], C = [], K = [], c = new THREE.Color(), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  for (const [g0, col, k, x = 0, y = 0, z = 0, a = 0, b = 0, d = 0] of parts) {
    const g = g0.index ? g0.toNonIndexed() : g0.clone(); g.applyMatrix4(m.compose(V(x, y, z), q.setFromEuler(e.set(a, b, d)), V(1, 1, 1))); g.computeVertexNormals(); c.set(col);
    P.push(...g.attributes.position.array); N.push(...g.attributes.normal.array); for (let i = 0; i < g.attributes.position.count; i++) { C.push(c.r, c.g, c.b); K.push(k); }
  }
  return { P: new Float32Array(P), N: new Float32Array(N), C: new Float32Array(C), K: new Float32Array(K) };
}
// A swept blade, extruded in y. pts: [x, z]
function blade(pts, h) { const s = new THREE.Shape(); pts.forEach(([x, z], i) => i ? s.lineTo(x, z) : s.moveTo(x, z)); return new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: false }).rotateX(Math.PI / 2).translate(0, h / 2, 0); }
const Box = (x, y, z) => new THREE.BoxGeometry(x, y, z), HP = Math.PI / 2;
const mirror = pts => pts.map(([x, z]) => [-x, z]).reverse();
const WING = [[5, 14], [34, -12], [37, -30], [30, -27], [5, -20]], FORK = [[4, 8], [11, 10], [9.5, 40], [7, 40]];
function nearGeo() {
  const L = COL.hullLight, M = COL.hullMid, K = COL.hullDark, S = COL.stripe;
  return fuse([
    [new THREE.CylinderGeometry(3.2, 8.5, 46, 6), L, 0, 0, 0, 1, HP], [new THREE.CylinderGeometry(8.5, 6, 14, 6), M, 0, 0, 0, -29, -HP, 0, 0],
    [Box(7, 5, 26), K, 0, 0, 6.5, -10], [Box(3, 9, 12), M, 0, 0, 11, -20], [Box(9, 3, 30), K, 0, 0, -6.5, -8],
    [blade(WING, 2.4), L, 0], [blade(mirror(WING), 2.4), L, 0], [blade(FORK, 3), M, 0], [blade(mirror(FORK), 3), M, 0],
    [Box(9, 2.9, 9), S, 0, 24, 0, -16, 0, .75], [Box(9, 2.9, 9), S, 0, -24, 0, -16, 0, -.75], [Box(3, 6, 20), K, 0, 35.5, 0, -22], [Box(3, 6, 20), K, 0, -35.5, 0, -22],
    [new THREE.OctahedronGeometry(3.6, 1), COL.ember, 1, 0, 0, 25], [Box(8, 1.2, 1.6), COL.ember, 1, 0, 4.6, 14],
    [new THREE.CylinderGeometry(4.6, 4.6, 1.5, 8), COL.gold, 2, 0, 0, -36.5, HP], [Box(3, 3, 1.5), COL.gold, 2, 35.5, 0, -32.5], [Box(3, 3, 1.5), COL.gold, 2, -35.5, 0, -32.5],
    [Box(17, 2, 22), 0xc79a58, 3, 0, 14, 12, .5], [Box(17, 2, 22), 0xc79a58, 3, 0, -14, 12, -.5], [Box(2, 15, 24), 0xc79a58, 3, 16, 0, 14, 0, -.34], [Box(2, 15, 24), 0xc79a58, 3, -16, 0, 14, 0, .34]
  ]);
}
function midGeo() { // a dart: ten triangles for the hull, four for the wings
  const L = COL.hullLight, tri = (a, b, c) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([...a, ...b, ...c], 3)); return g; };
  const W = [[4, 0, 14], [37, 0, -28], [4, 0, -20]], w2 = W.map(([x, y, z]) => [-x, y, z]);
  return fuse([[new THREE.ConeGeometry(9, 72, 4, 1, true), L, 0, 0, 0, 2, HP], [new THREE.CircleGeometry(8, 4), COL.gold, 2, 0, 0, -34, 0, Math.PI],
    [tri(...W), L, 0, 0, 1], [tri(W[0], W[2], W[1]), COL.hullMid, 0, 0, -1], [tri(w2[0], w2[2], w2[1]), L, 0, 0, 1], [tri(...w2), COL.hullMid, 0, 0, -1],
    [new THREE.OctahedronGeometry(4.5, 0), COL.ember, 1, 0, 0, 25], [Box(34, 26, 3), 0xc79a58, 3, 0, 0, 26]]);
}

// ---------- Shaders ----------
const BASIS = `attribute vec3 iPos,iDir,iUp;attribute vec4 iS;
mat3 basis(){vec3 z=normalize(iDir),x=normalize(cross(iUp,z)+vec3(1e-5,0.,0.)),y=cross(z,x);return mat3(x,y,z);}
float lit(vec3 p,vec3 s){float b=dot(p,s);return b>0.?1.:smoothstep(${WORLD.planetR}.*.985,${WORLD.planetR}.*1.02,length(p-s*b));}`;
const HULL_V = `${BASIS}
attribute vec3 color;attribute float k;uniform float t,plated;uniform vec3 sun;varying vec3 vN,vC,vW;varying vec4 vS;varying float vK,vL;
void main(){mat3 B=basis();vec3 p=position;float seed=fract(iS.w);p*=iS.w>=2.?1.75:1.12;vec3 n=normal;
 if(k>2.5)p*=plated;
 if(iS.y>0.){float a=iS.y*(4.+seed*9.)*3.,c=cos(a),s=sin(a);mat3 r=mat3(c,s,0.,-s,c,0.,0.,0.,1.);float d=a*(.3+seed*.7),c2=cos(d),s2=sin(d);mat3 r2=mat3(1.,0.,0.,0.,c2,s2,0.,-s2,c2);p=r2*r*p;n=r2*r*n;p*=1.-smoothstep(.72,1.,iS.y);p+=n*iS.y*sin(seed*91.+position.z)*7.;}
 if(k>.5&&k<1.5)p+=normal*(iS.x*4.);
 vec3 w=B*p+iPos;vN=B*n;vC=color;vK=k;vS=vec4(iS.xyz,seed);vW=w;vL=lit(iPos,sun);gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`;
const HULL_F = `uniform float t,coated;uniform vec3 sun;varying vec3 vN,vC,vW;varying vec4 vS;varying float vK,vL;
void main(){vec3 n=normalize(vN),e=normalize(cameraPosition-vW);if(!gl_FrontFacing)n=-n;
 vec3 toP=normalize(-vW);vec3 alb=mix(vC,vec3(.13,.24,.46),coated*.75);alb=mix(alb,vec3(.42,.62,.72),vS.z*.7);
 float d=max(dot(n,sun),0.),sp=pow(max(dot(n,normalize(sun+e)),0.),42.),f=pow(1.-max(dot(n,e),0.),3.);
 vec3 c=alb*(d*1.75*vL*vec3(1.,.93,.84)+vec3(.05,.065,.085)+vec3(.05,.15,.21)*max(dot(n,toP),0.)*(.3+vL));
 c+=sp*vL*mix(vec3(1.3,1.15,.95),vec3(.6,1.2,2.6),coated)+f*vL*mix(vec3(.16,.2,.24),vec3(.1,.45,1.2),coated);
 vec3 eye=mix(vec3(1.7,.36,.09),vec3(.5,1.4,2.),vS.z);
 if(vK>.5&&vK<1.5)c=eye*(1.+vS.x*vS.x*9.);else if(vK>1.5&&vK<2.5)c=mix(vec3(3.2,1.7,.7),vec3(1.,2.2,3.2),vS.z);else c+=eye*vS.x*vS.x*.35;
 if(vS.y>0.){float h=1.-vS.y;float fl=.65+.35*sin(t*31.+vS.w*60.+vW.x*.2);c=c*(.35+.3*h)+vec3(3.2,.85,.18)*h*h*fl*(.4+f);}
 gl_FragColor=vec4(c,1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`;
// Two quads per ship: a glint that never gets smaller than a pixel or two, and an engine trail that shows motion
const LIGHT_V = `${BASIS}
attribute vec3 q;uniform float px,t;varying vec2 u;varying vec3 vC;varying float vT;
void main(){float seed=fract(iS.w),lead=step(2.,iS.w),dead=iS.y;vec3 z=normalize(iDir);vec3 e=iPos-z*39.*(1.+lead*.7);u=q.xy;vT=q.z;
 vec3 warm=mix(vec3(1.,.5,.17),vec3(1.,.66,.36),seed);warm=mix(warm,vec3(1.,.8,.5),lead*.6);warm=mix(warm,vec3(.35,.85,1.2),iS.z);
 vec4 c=viewMatrix*vec4(e,1.);float dist=max(1.,-c.z),pix=dist*px;
 if(q.z<.5){ // glint
  vec4 g=mix(c,viewMatrix*vec4(iPos+z*30.,1.),step(.02,iS.x)*.999);float ch=iS.x*iS.x;
  float w=(11.+ch*36.+lead*8.),mn=pix*(1.9+lead*1.1+ch*2.4);float s=max(w,mn);float hold=clamp(w/mn,0.,1.);
  if(dead>0.){s=max(60.*(1.-dead),pix*2.);g=viewMatrix*vec4(iPos,1.);vC=vec3(3.4,1.1,.25)*(1.-dead)*(1.-dead)*(.7+.3*sin(t*40.+seed*50.));}
  else vC=warm*mix(.5,1.5,hold)+mix(vec3(3.6,.75,.18),vec3(.5,1.8,3.),iS.z)*ch;
  g.xy+=q.xy*s;gl_Position=projectionMatrix*g;
 }else{ // trail. iUp carries the velocity here
  float sp=length(iUp);vec3 bk=e-iUp/max(sp,1.)*min(sp*.42,520.)*(dead>0.?.5:1.);vec4 b=viewMatrix*vec4(bk,1.);vec4 p=mix(c,b,q.y);
  vec2 dir=b.xy/max(1.,-b.z)-c.xy/max(1.,-c.z);float l=length(dir);dir=l>1e-6?dir/l:vec2(1.,0.);float w=6.5+lead*4.,ww=max(w,-p.z*px*.75);
  p.xy+=vec2(-dir.y,dir.x)*q.x*ww;vC=(dead>0.?vec3(1.6,.5,.12)*(1.-dead):warm*.85)*pow(clamp(w/ww,0.,1.),.45)*smoothstep(40.,500.,sp);gl_Position=projectionMatrix*p;
 }}`;
const LIGHT_F = `varying vec2 u;varying vec3 vC;varying float vT;
void main(){float a;if(vT<.5){float d=length(u);a=max(0.,1.-d);a=a*a*(1.+2.*a*a);}else{float x=1.-abs(u.x);a=x*x*(1.-u.y)*(1.-u.y);}
 gl_FragColor=vec4(vC*a,1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`;

export function createFleet(ctx) {
  const { scene, camera, renderer, q: Q } = ctx, N = Q?.ships || 1536;

  // ---------- State ----------
  const pos = new Float32Array(N * 3), vel = new Float32Array(N * 3), dir = new Float32Array(N * 3), tgt = new Float32Array(N * 3), acc = new Float32Array(N * 3);
  const st = new Uint8Array(N);                               // 0 free, 1 flying, 2 wreck
  const seed = new Float32Array(N), slot = new Float32Array(N), chg = new Float32Array(N), wait = new Float32Array(N), stun = new Float32Array(N), death = new Float32Array(N), span = new Float32Array(N), fresh = new Uint8Array(N);
  const owner = new Array(N).fill(null), free = new Int32Array(N); let nFree = 0, clock = 0, ids = 0, tokens = 0, inReach = 1;
  const coordOf = new Map(), formations = [], w1 = V(), w2 = V(), w3 = V(), look = { plated: 0, coated: 0, pT: 0, cT: 0 };
  let sx = 0, sy = 0, sz = 0;                                 // result of slotAt

  // ---------- Slots: where ship i of n belongs, in the formation's frame (+z is where it faces) ----------
  function slotAt(shape, i, n, R, sd, T) {
    if (shape === 'swarm') { const a = sd * 97; sx = R * .62 * (Math.sin(T * .31 + a) + .45 * Math.sin(T * .73 + a * 2.1)); sy = R * .5 * (Math.sin(T * .27 + a * 3.3) + .45 * Math.cos(T * .61 + a * 1.7)); sz = R * .62 * (Math.cos(T * .23 + a * 5.1) + .45 * Math.sin(T * .67 + a * 2.9)); return; }
    if (i === 0 && shape !== 'wall') { sx = sy = 0; sz = shape === 'cone' ? R : shape === 'helix' ? R * 1.9 : shape === 'shell' ? R * 1.3 : 0; return; } // the leader; in a shell it holds one of the two gaps
    const f = i / n; let a, r, k;
    switch (shape) {
      case 'wall': { k = R / Math.sqrt(n * .2757 + .5); sx = hexX[i] * k; sy = hexY[i] * k; r = (sx * sx + sy * sy) / (R * R); sz = R * (.3 * r + .045 * Math.sin(Math.sqrt(r) * 7 - T * 1.5)); return; }
      case 'cone': r = Math.sqrt(f); a = (i % 8) / 8 * TAU + r * 2.1 + T * .3; sx = Math.cos(a) * r * R * .62; sy = Math.sin(a) * r * R * .62; sz = R * (.86 - 1.9 * r); return;
      case 'sphere': k = 1 - 2 * f; r = Math.sqrt(Math.max(0, 1 - k * k)) * R; a = i * GOLD + T * .16; sx = Math.cos(a) * r; sz = Math.sin(a) * r; sy = k * R; return;
      case 'shell': { // latitude bands, neighbours turn against each other; both poles stay open: the way out
        const m = Math.max(3, Math.round(Math.sqrt(n) * .6)), b = i % m, per = n / m; k = (b + .5) / m * 1.64 - .82; r = Math.sqrt(1 - k * k) * R; a = ((i / m) | 0) / per * TAU + (b & 1 ? .17 : -.17) * T + b * .7; sx = Math.cos(a) * r; sy = Math.sin(a) * r; sz = k * R; return; }
      case 'helix': k = f * 2 - 1; a = (i % 3) / 3 * TAU + k * 5.2 + T * .45; r = R * .44 * (1 - k * .28); sx = Math.cos(a) * r; sy = Math.sin(a) * r; sz = -k * R * 1.8; return;
      case 'ring': k = i % 3; a = f * TAU + (k === 1 ? -.2 : .2) * T; r = R * (k === 1 ? .84 : 1); sx = Math.cos(a) * r; sy = Math.sin(a) * r; sz = (k - 1) * R * .1 + Math.sin(a * 3 + T * .5) * R * .06; return;
      default: r = Math.sqrt(f); a = (i % 5) / 5 * TAU + r * 3.6 + T * .14; sx = Math.cos(a) * r * R; sy = Math.sin(a) * r * R; sz = -R * .22 * r * r; // disc: five spiral arms
    }
  }

  // ---------- Formations and orders ----------
  const SHAPE = { patrol: 'helix', screen: 'wall', strike: 'cone', envelop: 'shell', wall: 'wall', scatter: 'swarm' };
  function morph(f, shape, r) {
    if (r) f.rGoal = r; if (f.shape === shape) return;
    // Interrupted morphs start from where the ships really are: steering hides the jump
    f.from = f.shape; f.shape = shape; f.mT = 0;
  }
  function order(f, name, o = {}) {
    if (!f) return f; const same = f.order === name;
    f.order = name; if (o.at) f.at.copy(o.at); else if (!same && name === 'hold') f.at.copy(f.center);
    const n = o.normal || o.face; if (n) { f.face.copy(n).normalize(); f.hasFace = true; } else if (!same) f.hasFace = false;
    if (o.guard) f.guard = o.guard; if (o.dist) f.dist = o.dist;
    if (name === 'patrol') { f.pR = o.radius || f.pR || WORLD.ringR; f.pH = o.height ?? f.pH ?? 0; f.pS = o.speed ?? f.pS ?? 420; if (!same) f.pA = Math.atan2(f.center.x, f.center.z); }
    if (!same) { f.state = name === 'strike' ? 'gather' : name === 'envelop' ? 'chase' : name; f.sT = 0; if (name === 'envelop') f.shell = o.r || 2700; }
    const s = o.shape || (same && f.shape) || SHAPE[name]; if (s) morph(f, s, o.r); else if (o.r) f.rGoal = o.r; if (!same && !o.r && name !== 'hold') f.rGoal = f.baseR * (name === 'scatter' ? 1.7 : 1);
    return f;
  }
  function spawn({ n = 64, at, shape = 'sphere', tag = '', region = 0, order: ord, guard = null, r, from = null, face = null } = {}) {
    n = Math.min(n | 0, nFree, HEXN - 2); if (n < 1 || formations.length >= MAXF) return null;
    const f = { id: ++ids, tag, alive: n, size: n, center: V().copy(from || at), vel: V(), radius: r || 128 * Math.sqrt(n), extent: 0, shape, from: shape, mT: 9, region, order: 'hold', guard, dist: 6000, coord: coordOf.get(region) ?? 1, subverted: 0, state: 'hold', analyzed: false, detected: false,
      at: V().copy(at), face: V(), hasFace: false, fx: V(1, 0, 0), fy: V(0, 1, 0), fz: V(0, 0, 1), m: new Int32Array(n), slots: n, cd: rnd(1, VOLLEY), sT: 0, reT: 0, dirty: false, leader: -1, headless: 0, probeDist: 1e9, closure: 0, shell: 2700, rGoal: 0, baseR: 0, pR: 0, pH: undefined, pS: undefined, pA: 0, phase: Math.random() * 40, foeT: 0, prey: null, charging: 0, speed: 0 };
    f.baseR = f.rGoal = f.radius; f.fz.copy(face || (at.lengthSq() ? at : w1.set(0, 0, 1))).normalize(); square(f, w1.set(0, 1, 0));
    for (let j = 0; j < n; j++) {
      const i = free[--nFree], k = i * 3; f.m[j] = i; owner[i] = f; st[i] = 1; seed[i] = Math.random(); slot[i] = j; chg[i] = stun[i] = death[i] = 0; wait[i] = -1; fresh[i] = 1; vel.fill(0, k, k + 3); acc.fill(0, k, k + 3);
      if (from) { w1.randomDirection().multiplyScalar(60 + j * 5); } else { slotAt(shape, j, n, f.radius, seed[i], clock + f.phase); w1.set(0, 0, 0).addScaledVector(f.fx, sx).addScaledVector(f.fy, sy).addScaledVector(f.fz, sz); }
      w1.add(f.center).toArray(pos, k); w1.toArray(tgt, k); f.fz.toArray(dir, k);
    }
    f.leader = f.m[0]; f.extent = f.radius * 2; formations.push(f); if (ord || guard) order(f, ord || 'screen', { guard, at, shape: ord && ord !== 'hold' ? undefined : shape, r }); return f;
  }
  function square(f, up) { f.fx.crossVectors(up, f.fz); if (f.fx.lengthSq() < 1e-4) f.fx.set(1, 0, 0).addScaledVector(f.fz, -f.fz.x); if (f.fx.lengthSq() < 1e-4) f.fx.set(0, 0, 1); f.fx.normalize(); f.fy.crossVectors(f.fz, f.fx).normalize(); }

  // The formation as a single mind: where should its centre be, where should it look
  const goal = V(), gaze = V(), pp = V(), pv = V(), away = V(); let pSpeed = 0;
  function command(f, dt) {
    f.sT += dt; const c = f.center; away.copy(c).sub(pp); const d = f.probeDist = away.length(); if (d > 1) away.divideScalar(d); else away.set(0, 1, 0);
    let top = TRANSIT, slew = .9; const watch = d < 24000; gaze.copy(watch ? away : c).multiplyScalar(watch ? -1 : 1);
    if (f.subverted > 0) { f.subverted = Math.max(0, f.subverted - dt); turncoat(f, dt); if (f.prey) { goal.copy(f.prey.center); gaze.copy(goal).sub(c); if (gaze.length() < 2200) goal.copy(c); slew = 1.6; return drive(f, dt, top, slew); } }
    switch (f.order) {
      case 'patrol': f.pA += f.pS / f.pR * dt; goal.set(Math.sin(f.pA) * f.pR, f.pH, Math.cos(f.pA) * f.pR); gaze.set(Math.cos(f.pA), 0, -Math.sin(f.pA)).multiplyScalar(f.pS < 0 ? -1 : 1); top = Math.max(TRANSIT, Math.abs(f.pS) * 1.3); break;
      case 'screen': { const g = f.guard || f.at; goal.copy(pp).sub(g); const l = goal.length(); goal.multiplyScalar(Math.min(f.dist, Math.max(f.radius * .9, l * .72)) / Math.max(l, 1)).add(g); break; }
      case 'strike': {
        const eta = clamp(d / 1500, 0, 9);
        if (f.state === 'gather') { goal.copy(pp).addScaledVector(pv, 2).addScaledVector(away, 6500); if (d < 9500 && f.mT > 2.2 && f.sT > 2.5) { f.state = 'run'; f.sT = 0; f.run = f.run || V(); f.run.copy(away).negate(); } }
        if (f.state === 'run') { // commit to a heading, correct it a little, go straight through
          goal.copy(pp).addScaledVector(pv, eta).sub(c).normalize(); f.run.lerp(goal, 1 - Math.exp(-(d > 2200 ? 1.1 : .05) * dt)).normalize(); gaze.copy(f.run); goal.copy(c).addScaledVector(f.run, 6000); slew = 2.4; top = TRANSIT * 1.12;
          if (d < 750 || f.sT > 16 || (f.sT > 2 && away.dot(f.run) > .25)) { f.state = 'break'; f.sT = 0; morph(f, 'swarm', f.baseR * 2.1); }
        }
        if (f.state === 'break') { goal.copy(c).addScaledVector(f.run || gaze, 4000); if (f.sT > 4.5) { f.state = 'gather'; f.sT = 0; morph(f, 'cone', f.baseR); } } break; }
      case 'envelop': {
        const eta = clamp((d - f.radius) / TRANSIT, 0, 12); goal.copy(pp).addScaledVector(pv, pSpeed < TRANSIT * 1.25 ? Math.min(eta, .7) : eta); top = TRANSIT * 1.3; const has = d < f.radius * .8 + 250;
        f.shell = has ? Math.max(850, f.shell - 145 * dt * f.coord) : Math.min(2700, f.shell + 700 * dt); f.rGoal = f.shell * (1 + .2 * (f.id % 3)); f.closure = has ? clamp((2700 - f.shell) / 1850, 0, 1) : 0; f.state = !has ? 'chase' : f.shell > 900 ? 'closing' : 'closed';
        const a = clock * .09 + f.id * 2.1; gaze.set(Math.cos(a), .5 * Math.sin(a * 1.7 + f.id), Math.sin(a)); slew = .7; break; }
      case 'wall': goal.copy(f.at); if (f.hasFace) gaze.copy(f.face); break;
      default: goal.copy(f.at); if (f.hasFace) gaze.copy(f.face);
    }
    drive(f, dt, top, slew);
  }
  function drive(f, dt, top, slew) {
    const c = f.center; w1.copy(goal).sub(c); let L = w1.length();
    if (L > 1500) { // around the planet, never through it
      w2.copy(w1).divideScalar(L); const t = -c.dot(w2); if (t > 0 && t < L) { w3.copy(c).addScaledVector(w2, t); const m = w3.length(); if (m < CLEAR) { if (m < 1) w3.set(0, 1, 0); else w3.divideScalar(m); w1.copy(w3).multiplyScalar(CLEAR + 5000).sub(c); L = Math.max(w1.length(), 3000); w1.setLength(L); } }
    }
    const eager = f.order === 'envelop' && f.state !== 'chase', want = Math.min(top, eager ? L * 1.2 : Math.sqrt(L * CEN_ACC * 1.1), L * 1.1); if (L > .01) w1.multiplyScalar(want / L);
    if (eager) { w1.add(pv); if (w1.length() > top) w1.setLength(top); }
    w1.sub(f.vel); const a = w1.length(), lim = (eager ? 900 : CEN_ACC) * dt; if (a > lim) w1.multiplyScalar(lim / a); f.vel.add(w1);
    for (const o of formations) if (o !== f && o.order === f.order && o.order !== 'envelop') { // brothers keep apart
      const x = c.x - o.center.x, y = c.y - o.center.y, z = c.z - o.center.z, s = f.radius + o.radius, l2 = x * x + y * y + z * z; if (l2 < s * s && l2 > 1) { const l = Math.sqrt(l2), k = (1 - l / s) * 420 * dt / l; f.vel.x += x * k; f.vel.y += y * k; f.vel.z += z * k; } }
    c.addScaledVector(f.vel, dt); const h = c.length(); if (h < FLOOR + 300) c.multiplyScalar((FLOOR + 300) / Math.max(h, 1)); f.speed = f.vel.length();
    const g = gaze.length(); if (g > 1e-3) { gaze.divideScalar(g); if (gaze.dot(f.fz) < -.98) gaze.addScaledVector(f.fx, .35); f.fz.lerp(gaze, 1 - Math.exp(-slew * dt)); if (f.fz.lengthSq() < 1e-4) f.fz.copy(gaze); f.fz.normalize(); w2.copy(f.fy); square(f, w2); }
    f.radius += (f.rGoal - f.radius) * (1 - Math.exp(-.9 * dt)); f.mT += dt;
  }

  // Influence: a subverted formation hunts its neighbours
  function turncoat(f, dt) {
    if (!f.prey || !f.prey.alive || f.prey.subverted > 0) { f.prey = null; let b = 3e4 * 3e4; for (const o of formations) { if (o === f || !o.alive || o.subverted > 0) continue; const d = o.center.distanceToSquared(f.center); if (d < b) { b = d; f.prey = o; } } }
    const o = f.prey; if (!o || !f.alive || o.center.distanceTo(f.center) > 7000 || (f.foeT -= dt) > 0) return; f.foeT = .16;
    const a = f.m[Math.random() * f.alive | 0], b = o.m[Math.random() * o.alive | 0]; if (st[a] !== 1 || st[b] !== 1) return; chg[a] = .7; w1.fromArray(pos, a * 3); w2.fromArray(pos, b * 3); F.onSubFire(w1, w2, f);
    w3.copy(w2).sub(w1).setLength(180); if (Math.random() < .55) kill(b, w3, 'sub'); if (Math.random() < .16) kill(a, w3.negate(), 'sub');
  }

  // Survivors keep their slots, only the outermost ships move up into the holes; the new leader takes the head
  const taken = new Uint8Array(N);
  function closeRanks(f, n) {
    const m = f.m; f.slots = n; taken.fill(0, 0, n); for (let j = 0; j < n; j++) if (slot[m[j]] < n) taken[slot[m[j]]] = 1;
    let h = 0; for (let j = 0; j < n; j++) if (slot[m[j]] >= n) { while (taken[h]) h++; slot[m[j]] = h; taken[h] = 1; }
    if (f.leader >= 0 && slot[f.leader]) for (let j = 0; j < n; j++) if (!slot[m[j]]) { slot[m[j]] = slot[f.leader]; slot[f.leader] = 0; break; }
  }

  // ---------- Steering, one pass over every ship ----------
  function fly(f, dt) {
    const m = f.m, n0 = f.alive; let n = 0; for (let j = 0; j < n0; j++) if (owner[m[j]] === f && st[m[j]] === 1) m[n++] = m[j]; // close the list, keep the order
    if (n !== n0) { f.alive = n; f.reT = 2.4; f.dirty = true; } if (!n) return;
    if (owner[f.leader] !== f || st[f.leader] !== 1) { if (f.headless <= 0) { f.headless = 9; f.leader = -1; F.onLeaderLost(f); } if ((f.headless -= dt) <= 0) { f.leader = m[0]; f.dirty = true; f.reT = 0; } }
    if (f.dirty && (f.reT -= dt) <= 0) { f.dirty = false; closeRanks(f, n); }
    const ragged = 1 - f.coord, co = (coordOf.get(f.region) ?? 1) * (f.leader < 0 ? .35 : 1) * (f.order === 'scatter' ? .15 : 1); f.coord += (co - f.coord) * (1 - Math.exp(-1.1 * dt));
    const T = clock + f.phase, R = f.radius, cx = f.center.x, cy = f.center.y, cz = f.center.z, vx = f.vel.x, vy = f.vel.y, vz = f.vel.z, fx = f.fx, fy = f.fy, fz = f.fz;
    const N1 = f.slots, morphing = f.mT < 4, sameA = f.shape === f.from, idt = 1 / Math.max(dt, 1e-3), engaged = f.probeDist < F.reach * 1.5 && f.state !== 'break' && f.order !== 'scatter' && f.order !== 'patrol';
    const close = f.probeDist < f.extent + 1000, fast = pSpeed > 2600, gain = 1.15 * (1 - .62 * ragged), agile = AGILE * (f.state === 'break' ? 1.35 : 1), am = ACC * dt, turn = 1 - Math.exp(-3.4 * dt), damp = 1 - Math.exp(-6 * dt); let ext = 0;
    for (let j = 0; j < n; j++) {
      const i = m[j], k = i * 3, sd = seed[i];
      const s = slot[i]; slotAt(f.shape, s, N1, R, sd, T); let lx = sx, ly = sy, lz = sz;
      if (morphing && !sameA) { let b = clamp((f.mT - s / N1 * 1.5) / 2.3, 0, 1); if (b < 1) { b = smooth(b); slotAt(f.from, s, N1, R, sd, T); lx = sx + (lx - sx) * b; ly = sy + (ly - sy) * b; lz = sz + (lz - sz) * b; } } // the change runs through the ranks
      if (ragged > .02) { const a = sd * 77, g = ragged * 520; lx += Math.sin(T * .5 + a) * g; ly += Math.sin(T * .43 + a * 2.3) * g; lz += Math.cos(T * .37 + a * 3.1) * g; }
      const tx = cx + fx.x * lx + fy.x * ly + fz.x * lz, ty = cy + fx.y * lx + fy.y * ly + fz.y * lz, tz = cz + fx.z * lx + fy.z * ly + fz.z * lz;
      let x = pos[k], y = pos[k + 1], z = pos[k + 2], ux = vel[k], uy = vel[k + 1], uz = vel[k + 2];
      if (stun[i] > 0) { stun[i] -= dt; const q = Math.exp(-.35 * dt); ux *= q; uy *= q; uz *= q; }
      else {
        // follow the moving slot: its own velocity plus the error, within what a ship can do
        let ax = fresh[i] ? 0 : (tx - tgt[k]) * idt - vx, ay = fresh[i] ? 0 : (ty - tgt[k + 1]) * idt - vy, az = fresh[i] ? 0 : (tz - tgt[k + 2]) * idt - vz, l = ax * ax + ay * ay + az * az; if (l > 250000) { l = 500 / Math.sqrt(l); ax *= l; ay *= l; az *= l; }
        const g = gain * (.8 + sd * .4); ax += (tx - x) * g; ay += (ty - y) * g; az += (tz - z) * g; l = ax * ax + ay * ay + az * az; if (l > agile * agile) { l = agile / Math.sqrt(l); ax *= l; ay *= l; az *= l; }
        ax += vx - ux; ay += vy - uy; az += vz - uz; l = Math.sqrt(ax * ax + ay * ay + az * az); const q = l > am ? am / l : 1; ax *= q; ay *= q; az *= q; ux += ax; uy += ay; uz += az;
        const e = idt * damp; acc[k] += ax * e - acc[k] * damp; acc[k + 1] += ay * e - acc[k + 1] * damp; acc[k + 2] += az * e - acc[k + 2] * damp;
      }
      fresh[i] = 0; tgt[k] = tx; tgt[k + 1] = ty; tgt[k + 2] = tz;
      const dx = pp.x - x, dy = pp.y - y, dz = pp.z - z;
      if (close && fast) { const d2 = dx * dx + dy * dy + dz * dz; if (d2 < 360000) { // the ranks burst open around it, sideways from its path
        const a = (dx * pv.x + dy * pv.y + dz * pv.z) / (pSpeed * pSpeed), ox = a * pv.x - dx, oy = a * pv.y - dy, oz = a * pv.z - dz, l = Math.sqrt(ox * ox + oy * oy + oz * oz) + 1, h = (1 - Math.sqrt(d2) / 600) * 14000 * dt / l; ux += ox * h; uy += oy * h; uz += oz * h; if (h * l > 40) { chg[i] = 0; wait[i] = -1; } } }
      x += ux * dt; y += uy * dt; z += uz * dt; const h2 = x * x + y * y + z * z; if (h2 < FLOOR * FLOOR) { const h = FLOOR / Math.sqrt(h2 + 1); x *= h; y *= h; z *= h; }
      pos[k] = x; pos[k + 1] = y; pos[k + 2] = z; vel[k] = ux; vel[k + 1] = uy; vel[k + 2] = uz;
      const ex = x - f.center.x, ey = y - f.center.y, ez = z - f.center.z, e2 = ex * ex + ey * ey + ez * ez; if (e2 > ext) ext = e2;
      // nose: at the probe in a fight, along the flight path otherwise
      let hx, hy, hz; const v2 = ux * ux + uy * uy + uz * uz; if (engaged || chg[i] > 0) { hx = dx; hy = dy; hz = dz; } else if (v2 > 6400) { hx = ux; hy = uy; hz = uz; } else { hx = fz.x; hy = fz.y; hz = fz.z; }
      const hl = 1 / (Math.sqrt(hx * hx + hy * hy + hz * hz) + 1e-6); let gx = dir[k] + (hx * hl - dir[k]) * turn, gy = dir[k + 1] + (hy * hl - dir[k + 1]) * turn, gz = dir[k + 2] + (hz * hl - dir[k + 2]) * turn; let gl = gx * gx + gy * gy + gz * gz; if (gl < 1e-3) { gx = fx.x; gy = fx.y; gz = fx.z; gl = 1; } gl = 1 / Math.sqrt(gl); dir[k] = gx * gl; dir[k + 1] = gy * gl; dir[k + 2] = gz * gl;
      // the tell, then the shot
      if (wait[i] >= 0 && (wait[i] -= dt) < 0) { wait[i] = -1; chg[i] = .001; }
      if (chg[i] > 0) { chg[i] += dt / CHARGE; if (chg[i] >= 1) { chg[i] = 0; if (tokens >= 1 && f.subverted <= 0 && F.fireRate > 0) { tokens--; w1.set(x + dir[k] * 34, y + dir[k + 1] * 34, z + dir[k + 2] * 34); F.onFire(w1, f, f.coord); } } }
    }
    f.extent = Math.sqrt(ext);
  }

  // ---------- Fire control: synchronised volleys while the lattice holds, single nervous shots when it does not ----------
  function fire(f, dt) {
    if (F.fireRate <= 0 || f.subverted > 0 || !f.alive || f.probeDist > F.reach + f.extent * .5 || f.order === 'scatter' && f.coord < .05) return false;
    if ((f.cd -= dt * F.fireRate) > 0) return true; const sync = f.coord > .5, share = F.budget * VOLLEY / F.fireRate / Math.max(inReach, 1) * .9;
    if (sync) { const n = Math.min(f.alive, Math.max(3, Math.min(share, 46))), step = f.alive / n, off = Math.random() * step; let any = false;
      for (let j = off; j < f.alive; j += step) { const i = f.m[j | 0], k = i * 3; if (stun[i] > 0 || chg[i] > 0) continue; const x = pos[k] - pp.x, y = pos[k + 1] - pp.y, z = pos[k + 2] - pp.z; if (x * x + y * y + z * z > F.reach * F.reach) continue; wait[i] = slot[i] / f.slots * WAVE; any = true; }
      f.cd = VOLLEY * rnd(.92, 1.1); if (any) { f.charging = CHARGE + WAVE; F.onCharge(f); }
    } else { const i = f.m[Math.random() * f.alive | 0]; if (stun[i] <= 0 && chg[i] <= 0) wait[i] = 0; f.cd = rnd(.4, 1.1) / Math.max(.3, f.coord + .3); }
    return true;
  }

  // ---------- Queries and consequences ----------
  const hitP = V(), hitV = V(), found = { i: -1, pos: V(), vel: V(), dist: 0, ang: 0, formation: null, leader: false };
  function sweep(o, p, rad, cb) {
    const ax = p.x - o.x, ay = p.y - o.y, az = p.z - o.z, L = ax * ax + ay * ay + az * az, iL = L > 0 ? 1 / L : 0, r = rad + SHIP_R; let hits = 0;
    for (let a = 0; a < formations.length; a++) { const f = formations[a]; if (!f.alive) continue; const c = f.center, B = f.extent + r + 60; let x = c.x - o.x, y = c.y - o.y, z = c.z - o.z, t = clamp((x * ax + y * ay + z * az) * iL, 0, 1); x -= ax * t; y -= ay * t; z -= az * t; if (x * x + y * y + z * z > B * B) continue;
      for (let j = 0, m = f.m, n = f.alive; j < n; j++) { const i = m[j]; if (st[i] !== 1 || owner[i] !== f) continue; const k = i * 3, X = pos[k] - o.x, Y = pos[k + 1] - o.y, Z = pos[k + 2] - o.z; t = clamp((X * ax + Y * ay + Z * az) * iL, 0, 1); x = X - ax * t; y = Y - ay * t; z = Z - az * t; const rr = i === f.leader ? r + 25 : r; if (x * x + y * y + z * z > rr * rr) continue;
        hits++; hitP.fromArray(pos, k); hitV.fromArray(vel, k); if (cb(i, hitP, hitV, f) === false) return hits; } }
    return hits;
  }
  function kill(i, imp, kind = 'bolt') {
    if (st[i] !== 1) return false; const k = i * 3, f = owner[i]; st[i] = 2; death[i] = .001; span[i] = rnd(2.2, 3.8); chg[i] = 0; wait[i] = -1; vel[k] *= .7; vel[k + 1] *= .7; vel[k + 2] *= .7; if (imp) { vel[k] += imp.x; vel[k + 1] += imp.y; vel[k + 2] += imp.z; }
    F.aliveCount--; F.killed++; killV.fromArray(pos, k); killW.fromArray(vel, k); F.onKill(killV, killW, f, kind); return true;
  }
  const killV = V(), killW = V();
  function pick(p, d, maxDist, cone) {
    let best = 1e9; found.i = -1;
    for (const f of formations) { if (!f.alive || f.subverted > 0) continue; const c = f.center; let x = c.x - p.x, y = c.y - p.y, z = c.z - p.z, l = Math.sqrt(x * x + y * y + z * z); if (l - f.extent > maxDist || l > f.extent && Math.acos(clamp((x * d.x + y * d.y + z * d.z) / l, -1, 1)) - Math.asin(f.extent / l) > cone) continue;
      for (let j = 0; j < f.alive; j++) { const i = f.m[j]; if (st[i] !== 1 || owner[i] !== f) continue; const k = i * 3; x = pos[k] - p.x; y = pos[k + 1] - p.y; z = pos[k + 2] - p.z; l = Math.sqrt(x * x + y * y + z * z); if (l > maxDist || l < 1) continue; const cs = (x * d.x + y * d.y + z * d.z) / l; if (cs < .3) continue; const an = Math.acos(Math.min(1, cs)); if (an > cone) continue; const w = an + l / maxDist * cone * .5 - (i === f.leader && f.analyzed ? cone * .6 : 0); if (w < best) { best = w; found.i = i; found.dist = l; found.ang = an; found.formation = f; } } }
    if (found.i < 0) return null; found.pos.fromArray(pos, found.i * 3); found.vel.fromArray(vel, found.i * 3); found.leader = found.formation.leader === found.i; return found;
  }
  function within(p, r, cb) {
    let n = 0; for (let a = 0; a < formations.length; a++) { const f = formations[a]; if (f.center.distanceTo(p) > r + f.extent) continue; for (let j = 0, c = f.alive; j < c; j++) { const i = f.m[j], k = i * 3; if (st[i] !== 1 || owner[i] !== f) continue; const x = pos[k] - p.x, y = pos[k + 1] - p.y, z = pos[k + 2] - p.z; if (x * x + y * y + z * z > r * r) continue; n++; if (cb) { hitP.fromArray(pos, k); hitV.fromArray(vel, k); cb(i, hitP, hitV, f); } } } return n;
  }
  const pushAt = V(); let pushR = 0, pushS = 0, pushT = 0;
  const shove = (i, p) => { const k = i * 3, x = p.x - pushAt.x, y = p.y - pushAt.y, z = p.z - pushAt.z, l = Math.sqrt(x * x + y * y + z * z) + 1, s = pushS * (1 - .7 * l / pushR) / l; vel[k] += x * s; vel[k + 1] += y * s; vel[k + 2] += z * s; stun[i] = Math.max(stun[i], pushT * (1 - .5 * l / pushR)); chg[i] = 0; wait[i] = -1; };

  // ---------- Drawing: two hull meshes by distance, one pass of lights for every ship ----------
  const STRIDE = 13, U = { t: { value: 0 }, sun: { value: SUN }, plated: { value: 0 }, coated: { value: 0 }, px: { value: .002 } };
  function layer(geo, mat, order) {
    const buf = new THREE.InstancedInterleavedBuffer(new Float32Array(N * STRIDE), STRIDE, 1); buf.setUsage(THREE.DynamicDrawUsage); const g = new THREE.InstancedBufferGeometry();
    for (const [n, a, s] of geo) g.setAttribute(n, new THREE.BufferAttribute(a, s)); g.setAttribute('iPos', new THREE.InterleavedBufferAttribute(buf, 3, 0)); g.setAttribute('iDir', new THREE.InterleavedBufferAttribute(buf, 3, 3)); g.setAttribute('iUp', new THREE.InterleavedBufferAttribute(buf, 3, 6)); g.setAttribute('iS', new THREE.InterleavedBufferAttribute(buf, 4, 9));
    g.instanceCount = 0; const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.renderOrder = order; m.matrixAutoUpdate = false; scene.add(m); return { m, g, buf, a: buf.array, n: 0, range: { start: 0, count: 0 } };
  }
  const hullM = new THREE.ShaderMaterial({ vertexShader: HULL_V, fragmentShader: HULL_F, uniforms: U, side: THREE.DoubleSide });
  const lightM = new THREE.ShaderMaterial({ vertexShader: LIGHT_V, fragmentShader: LIGHT_F, uniforms: U, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  const hull = g => [['position', g.P, 3], ['normal', g.N, 3], ['color', g.C, 3], ['k', g.K, 1]];
  const quad = new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, -1, 0, 1, 1, 0, -1, 1, 0, -1, 0, 1, 1, 0, 1, 1, 1, 1, -1, 0, 1, 1, 1, 1, -1, 1, 1]);
  const nearL = layer(hull(nearGeo()), hullM, 0), midL = layer(hull(midGeo()), hullM, 0), lights = layer([['position', new Float32Array(36), 3], ['q', quad, 3]], lightM, 5), size = new THREE.Vector2();
  const NEAR2 = 3200 ** 2, MID2 = 15000 ** 2, NEAR_MAX = N > 2000 ? 700 : 300;
  function put(L, k, ux, uy, uz, c, d, t, w) { const a = L.a; let o = L.n++ * STRIDE; a[o++] = pos[k]; a[o++] = pos[k + 1]; a[o++] = pos[k + 2]; a[o++] = dir[k]; a[o++] = dir[k + 1]; a[o++] = dir[k + 2]; a[o++] = ux; a[o++] = uy; a[o++] = uz; a[o++] = c; a[o++] = d; a[o++] = t; a[o] = w; }
  function draw() {
    nearL.n = midL.n = lights.n = 0; const c = camera.position, e = camera.matrixWorld.elements, bx = e[8], by = e[9], bz = e[10];
    renderer.getDrawingBufferSize(size); U.px.value = 2 * Math.tan(camera.fov * Math.PI / 360) / Math.max(size.y, 1) * Math.max(1, size.y / 900); U.t.value = clock % 1000;
    for (let i = 0; i < N; i++) {
      if (!st[i]) continue; const k = i * 3, f = owner[i], dead = st[i] === 2 ? death[i] : 0, sub = f && f.subverted > 0 ? Math.min(1, f.subverted) : 0, w = seed[i] * .999 + (f && f.leader === i ? 2 : 0); let ch = chg[i];
      if (!dead && f) { const s = Math.sin(clock * 2.1 - slot[i] / f.slots * 8 + f.phase); if (s > .8) { const p = (s - .8) * 1.5 * f.coord; if (p > ch) ch = p; } } // one pulse of light travelling through all of them
      const x = pos[k] - c.x, y = pos[k + 1] - c.y, z = pos[k + 2] - c.z, d2 = x * x + y * y + z * z, behind = x * bx + y * by + z * bz; if (behind > 700 || dead && d2 < 25600) continue;
      put(lights, k, vel[k], vel[k + 1], vel[k + 2], ch, dead, sub, w); if (d2 > MID2) continue;
      const a = f ? f.fy : THREE.Object3D.DEFAULT_UP, g = 1 / 520; put(d2 < NEAR2 && nearL.n < NEAR_MAX ? nearL : midL, k, a.x + acc[k] * g, a.y + acc[k + 1] * g, a.z + acc[k + 2] * g, ch, dead, sub, w);
    }
    for (const L of layers) { L.g.instanceCount = L.n; L.m.visible = L.n > 0; L.range.count = L.n * STRIDE; const r = L.buf.updateRanges; if (r) { r.length = 0; r[0] = L.range; } L.buf.needsUpdate = true; }
  }
  const layers = [nearL, midL, lights], ZERO = V();

  function reset() {
    nFree = 0; for (let i = N - 1; i >= 0; i--) { free[nFree++] = i; st[i] = 0; owner[i] = null; } formations.length = 0; coordOf.clear(); F.aliveCount = F.killed = 0; tokens = 0; F.fireRate = 1; look.pT = look.cT = 0; for (const L of layers) L.g.instanceCount = 0;
  }
  function update(dt, probe) {
    if (!(dt > 0)) { draw(); return; } dt = Math.min(dt, .1); clock += dt; pp.copy(probe.pos); pv.copy(probe.vel || ZERO); pSpeed = pv.length(); tokens = Math.min(F.budget * .3, tokens + F.budget * dt);
    look.plated += (look.pT - look.plated) * Math.min(1, dt * 1.2); look.coated += (look.cT - look.coated) * Math.min(1, dt * 1.2); U.plated.value = look.plated < .01 ? 0 : look.plated; U.coated.value = look.coated;
    let near = 0;
    for (let a = formations.length - 1; a >= 0; a--) { const f = formations[a]; if (f.charging > 0) f.charging -= dt; command(f, dt); fly(f, dt); if (!f.alive) { formations.splice(a, 1); F.onFormationLost(f); continue; } if (fire(f, dt)) near++; }
    inReach = near; F.charging = 0; for (const f of formations) if (f.charging > 0) F.charging++;
    for (let i = 0; i < N; i++) if (st[i] === 2) { const k = i * 3; death[i] += dt / span[i]; if (death[i] >= 1) { st[i] = 0; owner[i] = null; free[nFree++] = i; continue; } pos[k] += vel[k] * dt; pos[k + 1] += vel[k + 1] * dt; pos[k + 2] += vel[k + 2] * dt; }
    draw();
  }

  const nop = () => {};
  const F = {
    formations, aliveCount: 0, killed: 0, capacity: N, charging: 0, reach: 9000, fireRate: 1, budget: 90,
    onFire: nop, onKill: nop, onCharge: nop, onSubFire: nop, onLeaderLost: nop, onFormationLost: nop,
    spawn(o) { const f = spawn(o); if (f) F.aliveCount += f.size; return f; }, order, update, sweep, kill, pick, within, reset, draw,
    get(i, p, v) { p?.fromArray(pos, i * 3); v?.fromArray(vel, i * 3); return st[i] === 1; }, isLeader: i => owner[i]?.leader === i, formationOf: i => st[i] === 1 ? owner[i] : null,
    push(p, r, speed, s = 2) { pushAt.copy(p); pushR = r; pushS = speed; pushT = s; return within(p, r, shove); },
    subvert(f, s) { if (f) { f.subverted = s; f.prey = null; f.foeT = 0; } }, setCoord(region, v) { coordOf.set(region, clamp(v, 0, 1)); },
    setLook({ plated, coated } = {}) { if (plated !== undefined) look.pT = plated ? 1 : 0; if (coated !== undefined) look.cT = coated ? 1 : 0; }, _pos: pos, _vel: vel, _state: st
  };
  reset(); return F;
}
