// The far tier: the CPU moves formations, the GPU places every ship in them.
// Each ship is six numbers written once. A small texture holds the formations and is all that is sent per frame.
import * as THREE from 'three';
import { WORLD, SUN } from './game/config.js';
import { slot, KIND, hexX, hexY, dartNear, dartMid, bulNear, bulMid, sapNear, sapMid, HULL_V, HULL_F, LIGHT_V, LIGHT_F, RIB_V, RIB_F, BASIS } from './game/look.js';

export const SHAPES = ['swarm', 'wall', 'cone', 'sphere', 'shell', 'helix', 'ring', 'disc'];
const KINDS = ['dart', 'bulwark', 'sapper'], TEX = 8, MAXF = 256, STRIDE = 9, MAX = 102400;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), smooth = x => x * x * (3 - 2 * x);

// slotAt() from fleet.js, in GLSL. Same numbers in, same place out.
const PLACE = `attribute vec3 sA,sB,sR;uniform highp sampler2D ft;vec4 g0,g1,g2,g3,g4,g5,g6;vec3 iPos,iDir,iUp;vec4 iS;
const float TAU=6.283185307;
vec3 slotAt(float sh,float i,float n,float R,float sd,float T){
 if(sh<.5){float a=sd*97.;return R*vec3(.62*(sin(T*.31+a)+.45*sin(T*.73+a*2.1)),.5*(sin(T*.27+a*3.3)+.45*cos(T*.61+a*1.7)),.62*(cos(T*.23+a*5.1)+.45*sin(T*.67+a*2.9)));}
 if(sh<1.5){vec2 p=sB.xy*R/sqrt(n*.2757+.5);float r=dot(p,p)/(R*R);return vec3(p,R*(.3*r+.045*sin(sqrt(r)*7.-T*1.5)));}
 if(i<.5)return vec3(0.,0.,sh<2.5?R:sh>4.5&&sh<5.5?R*1.9:sh>3.5&&sh<4.5?R*1.3:0.);
 float f=i/n,a,r,k;
 if(sh<2.5){r=sqrt(f);a=mod(i,8.)/8.*TAU+r*2.1+T*.3;return R*vec3(vec2(cos(a),sin(a))*r*.62,.86-1.9*r);}
 if(sh<3.5){k=1.-2.*f;r=sqrt(max(0.,1.-k*k))*R;a=mod(i*2.399963229728653,TAU)+T*.16;return vec3(cos(a)*r,k*R,sin(a)*r);}
 if(sh<4.5){float m=max(3.,floor(sqrt(n)*.6+.5)),b=mod(i,m),per=n/m;k=(b+.5)/m*1.64-.82;r=sqrt(1.-k*k)*R;a=floor(i/m+1e-4)/per*TAU+(mod(b,2.)>.5?.17:-.17)*T+b*.7;return vec3(cos(a)*r,sin(a)*r,k*R);}
 if(sh<5.5){k=f*2.-1.;a=mod(i,3.)/3.*TAU+k*5.2+T*.45;r=R*.44*(1.-k*.28);return vec3(cos(a)*r,sin(a)*r,-k*R*1.8);}
 if(sh<6.5){k=mod(i,3.);bool o=k>.5&&k<1.5;a=f*TAU+(o?-.2:.2)*T;r=R*(o?.84:1.);return vec3(cos(a)*r,sin(a)*r,(k-1.)*R*.1+sin(a*3.+T*.5)*R*.06);}
 r=sqrt(f);a=mod(i,5.)/5.*TAU+r*3.6+T*.14;return vec3(cos(a)*r*R,sin(a)*r*R,-R*.22*r*r);}
vec4 fq(int x){return texelFetch(ft,ivec2(x,int(sA.x+.5)),0);}
// g5.z: 0 formation out of view, 1 lights only, 2 lights and trails. Read first, so hidden ships cost one lookup per corner
bool skip(float need){g5=fq(5);if(g5.z<need){gl_Position=vec4(2.,2.,2.,1.);return true;}g0=fq(0);g1=fq(1);g2=fq(2);g3=fq(3);g4=fq(4);g6=fq(6);return false;}
vec3 at_(float back){vec4 c=g0,x=g1,y=g2,z=g3,v=g4,e=g5;float T=e.x-back,s=sA.y;
 vec3 l=slotAt(x.w,s,v.w,c.w,sA.z,T);float b=clamp((z.w-back-s/v.w*1.5)/2.3,0.,1.);
 if(b<1.&&x.w!=y.w){b=b*b*(3.-2.*b);l=mix(slotAt(y.w,s,v.w,c.w,sA.z,T),l,b);}
 return c.xyz-v.xyz*back+sR*g6.x+x.xyz*l.x+y.xyz*l.y+z.xyz*l.z;}
// Many lights on the same few pixels would add up to white: share the brightness when ships crowd on screen
float crowd(float px){vec4 c=g0,v=g4;float gap=c.w*1.7/sqrt(v.w)/max(1.,distance(c.xyz,cameraPosition)*px);return clamp(gap/9.,.07,1.);}
void place(){vec4 e=g5;iPos=at_(0.);iDir=g3.xyz;iUp=g2.xyz;
 float dead=sB.z>0.?clamp((e.w-sB.z)/(2.8+1.6*sA.z),0.,1.):0.,p=sin(e.w*2.1+e.x-e.w-sA.y/g4.w*8.);
 iS=vec4(e.y<.5&&dead==0.?max(0.,(p-.8)*1.5):0.,dead,e.y*2.,sA.z*.999+(sA.y<.5?2.:0.));}
`;
const own = `attribute vec3 iPos,iDir,iUp;attribute vec4 iS;`, GONE = `if(iS.y>=1.){gl_Position=vec4(2.,2.,2.,1.);return;}`;
if (!BASIS.includes(own)) throw Error('fleet.js changed: its instance attributes no longer match');
const dim = src => { const i = src.lastIndexOf('}'); return src.slice(0, i) + 'vC*=crowd(px);}'; };
const vert = (src, extra, need = .5) => src.replace(own, PLACE).replace('void main(){', `void main(){if(skip(${need.toFixed(1)}))return;place();${GONE}${extra}`);

export function createFar({ scene, camera, renderer }) {
  const tex = new THREE.DataTexture(new Float32Array(TEX * MAXF * 4), TEX, MAXF, THREE.RGBAFormat, THREE.FloatType); tex.needsUpdate = true;
  const U = { t: { value: 0 }, sun: { value: SUN }, plated: { value: 0 }, coated: { value: 0 }, px: { value: .002 }, ft: { value: tex } }, size = new THREE.Vector2();
  const all = new Float32Array(MAX * STRIDE), F = { formations: [], alive: 0, killed: 0, trails: true, hulls: 0, budget: 12000, trailed: 0, seen: 0 };
  let clock = 1, whole = true; F.real = null; F.ready = 0;
  // Ship data is written once. Later changes send only the formation that changed
  const shared = new THREE.InstancedInterleavedBuffer(all, STRIDE, 1); shared.setUsage(THREE.DynamicDrawUsage); shared.onUpload(() => { whole = false; });
  const touch = f => { if (!whole) shared.updateRanges.push({ start: f.start, count: f.cap * STRIDE }); shared.needsUpdate = true; for (const L of [...mids, ...nears]) L.key = ''; };

  function layer(geo, vs, fs, order, add, cap = 0) {
    const own = cap ? new Float32Array(cap * STRIDE) : all, buf = cap ? new THREE.InstancedInterleavedBuffer(own, STRIDE, 1) : shared; buf.setUsage(THREE.DynamicDrawUsage);
    const g = new THREE.InstancedBufferGeometry(); for (const [n, a, s] of geo) g.setAttribute(n, new THREE.BufferAttribute(a, s));
    g.setAttribute('sA', new THREE.InterleavedBufferAttribute(buf, 3, 0)); g.setAttribute('sB', new THREE.InterleavedBufferAttribute(buf, 3, 3)); g.setAttribute('sR', new THREE.InterleavedBufferAttribute(buf, 3, 6)); g.instanceCount = 0;
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: vs, fragmentShader: fs, uniforms: U, side: THREE.DoubleSide, ...(add ? { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending } : {}) }));
    m.frustumCulled = false; m.renderOrder = order; m.matrixAutoUpdate = false; scene.add(m); return { m, g, buf, a: own, cap, key: '' };
  }
  const flat = a => [['position', new Float32Array(a.length / 2 * 3), 3], ['q', new Float32Array(a), 2]], strip = [];
  for (let i = 0; i < 4; i++) { const a = i / 4, b = (i + 1) / 4; strip.push(-1, a, 1, a, 1, b, -1, a, 1, b, -1, b); }
  const lights = layer(flat([-1, -1, 1, -1, 1, 1, -1, -1, 1, 1, -1, 1]), vert(dim(LIGHT_V), ''), LIGHT_F, 6, true);
  const ribs = layer(flat(strip), vert(dim(RIB_V), 'iDir=at_(.42);iUp=at_(.84);', 1.5), RIB_F, 5, true);
  // Hulls only for formations close by. Near and mid models split at 3 km, ship by ship
  const cut = near => `if(distance(iPos,cameraPosition)${near ? '>=' : '<'}NEARD){gl_Position=vec4(2.,2.,2.,1.);return;}`;
  const HV = near => '#define NEARD 3000.\n' + vert(HULL_V, cut(near));
  const mids = [dartMid, bulMid, sapMid].map(g => layer(g(), HV(false), HULL_F, 0, false, 4096)), nears = [dartNear, bulNear, sapNear].map(g => layer(g(), HV(true), HULL_F, 0, false, 512));
  const dirty = L => { L.buf.needsUpdate = true; };

  F.build = plan => {
    F.formations.length = 0; F.alive = F.killed = 0; let o = 0;
    plan.forEach((p, id) => {
      const f = { ...p, id, from: p.shape, mT: 9, spec: KIND[KINDS[p.kind]], start: o, c: V(), v: V(), x: V(), y: V(), z: V(), r: p.r, r0: p.r, cap: p.n, dead: 0, d: 0, real: null, off: null, offV: V(), offT: 0, zr: V() };
      for (let i = 0; i < p.n; i++, o += STRIDE) { all[o] = id; all[o + 1] = i; all[o + 2] = Math.random(); all[o + 3] = hexX[i]; all[o + 4] = hexY[i]; all[o + 5] = all[o + 6] = all[o + 7] = all[o + 8] = 0; }
      F.formations.push(f); F.alive += p.n;
    });
    F.total = F.alive; lights.g.instanceCount = ribs.g.instanceCount = F.total; whole = true; shared.updateRanges.length = 0; shared.needsUpdate = true; for (const L of [...mids, ...nears]) L.key = '';
  };
  F.show = on => { for (const L of [lights, ribs, ...mids, ...nears]) L.m.visible = on; };

  const p1 = V(), p2 = V(), UP = V(0, 1, 0);
  // Where ship i is right now, worked out only when something needs to hit it
  // j: which ship, back: seconds ago, bare: without what is left of its own drift
  function where(f, j, out, back = 0, bare = false) {
    const o = f.start + j * STRIDE, i = all[o + 1], sd = all[o + 2], T = clock + f.phase - back, w = bare ? 0 : left(f); slot(SHAPES[f.shape], i, f.n, f.r, sd, T, p1);
    let b = Math.max(0, Math.min(1, (f.mT - back - i / f.n * 1.5) / 2.3)); if (b < 1 && f.from !== f.shape) { slot(SHAPES[f.from], i, f.n, f.r, sd, T, p2); p1.lerpVectors(p2, p1, smooth(b)); }
    out.copy(f.c).addScaledVector(f.v, -back); if (w > .001) { out.x += all[o + 6] * w; out.y += all[o + 7] * w; out.z += all[o + 8] * w; }
    return out.addScaledVector(f.x, p1.x).addScaledVector(f.y, p1.y).addScaledVector(f.z, p1.z);
  }
  F.where = where;
  // A living ship near the middle of a formation: what a strike aims at, since many shapes are hollow
  F.aim = (f, out) => { let best = 1e18; for (let i = 0; i < f.cap; i += 3) if (!all[f.start + i * STRIDE + 5]) { const d = where(f, i, hit).distanceToSquared(f.c); if (d < best) { best = d; out.copy(hit); } } return out; };
  const hit = V(), seg = V(), rel = V();
  F.sweep = (a, b, rad) => {
    seg.copy(b).sub(a); const L = Math.max(seg.lengthSq(), 1e-6); let n = 0;
    const off = p => { rel.copy(p).sub(a); const t = Math.max(0, Math.min(1, rel.dot(seg) / L)); return rel.addScaledVector(seg, -t).lengthSq(); };
    for (const f of F.formations) {
      if (f.real) continue; const R = f.r * 2.2 + rad; if (off(f.c) > R * R) continue; let k = 0;
      for (let i = 0; i < f.cap; i++) { const o = f.start + i * STRIDE; if (all[o + 5] || off(where(f, i, hit)) > rad * rad) continue; all[o + 5] = clock; k++; }
      if (k) { n += k; f.dead += k; touch(f); }
    }
    if (n) { F.alive -= n; F.killed += n; } return n;
  };

  function hulls(L, list) {
    let n = 0; const use = []; for (const f of list) { if (n + f.cap > L.cap) break; use.push(f); n += f.cap; }
    const key = use.map(f => f.id).join(); if (key !== L.key || !key) { L.key = key; let o = 0; for (const f of use) { L.a.set(all.subarray(f.start, f.start + f.cap * STRIDE), o); o += f.cap * STRIDE; } if (n) dirty(L); }
    L.g.instanceCount = n; F.hulls += n;
  }
  // Which formations are in view, and which of those get trails: the nearest ones, up to F.budget ships
  const ball = new THREE.Sphere(), fr = new THREE.Frustum(), pm = new THREE.Matrix4(), order = [];
  function sight() {
    fr.setFromProjectionMatrix(pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)); order.length = 0; F.trailed = F.seen = 0;
    for (const f of F.formations) { if (f.real) { f.show = 0; continue; } ball.center.copy(f.c); ball.radius = f.r * 2.3 + 1200; f.show = fr.intersectsSphere(ball) ? 1 : 0; if (f.show) { order.push(f); F.seen += f.cap; } }
    if (F.trails) { order.sort((a, b) => a.d - b.d); for (const f of order) { if (F.trailed + f.cap > F.budget) break; F.trailed += f.cap; f.show = 2; } }
  }
  // ---------- Handover ----------
  const left = f => f.off ? Math.exp(-(clock - f.offT) / 2.2) : 0;                      // how much of its drift a returned ship still has
  const q1 = V(), q2 = V(), oc = V(), ov = V();
  // Where a formation is on its path. One that came back joins its path again, smoothly, from where it was let go
  function path(f) {
    f.move(f, clock, f.c, f.v, f.z); if (!f.off) return; const t = clock - f.offT, K = .16, e = Math.exp(-K * t); if (t > 45) { f.off = null; return; }
    oc.copy(f.offV).addScaledVector(f.off, K); ov.copy(oc).multiplyScalar(t).add(f.off); f.c.addScaledVector(ov, e); f.v.addScaledVector(oc, e).addScaledVector(ov, -K * e);
    const b = Math.min(1, t / 7); if (b < 1) f.z.lerpVectors(f.zr, f.z, smooth(b)).normalize();
  }
  function axes(f) { f.x.crossVectors(UP, f.z); if (f.x.lengthSq() < 1e-4) f.x.set(1, 0, 0); f.x.normalize(); f.y.crossVectors(f.z, f.x); }
  F.promote = (f, R) => {
    const live = []; for (let j = 0; j < f.cap; j++) if (!all[f.start + j * STRIDE + 5]) live.push(j); if (!live.length || live.length > R.room()) return false;
    const h = .02, r = R.adopt({ n: live.length, slots: f.n, center: f.c, vel: f.v, x: f.x, y: f.y, z: f.z, r: f.r, baseR: f.r0 / f.spec.tight, shape: SHAPES[f.shape], from: SHAPES[f.from], mT: f.mT, phase: f.phase, kind: KINDS[f.kind] }, (n, o) => {
      const j = live[n], a = f.start + j * STRIDE; where(f, j, o.p); where(f, j, o.v, h).sub(o.p).multiplyScalar(-1 / h); where(f, j, o.a, .42); where(f, j, o.b, .84); where(f, j, o.t, 0, true); o.seed = all[a + 2]; o.slot = all[a + 1]; o.id = j; });
    if (!r) return false; f.real = r; r.far = f; r.since = clock; return true;
  };
  F.demote = (f, R) => {
    const r = f.real, got = []; R.letGo(r, (j, p, s) => got.push(j, p.x, p.y, p.z, s)); f.real = null; f.n = r.slots; f.shape = SHAPES.indexOf(r.shape); f.from = SHAPES.indexOf(r.from); f.mT = r.mT; f.r = r.radius; f.next = 8 + Math.random() * 12;
    f.off = null; path(f); f.off = r.center.clone().sub(f.c); f.offV.copy(r.vel).sub(f.v); f.offT = clock; f.zr.copy(r.fz); path(f); axes(f);
    for (let j = 0; j < f.cap; j++) all[f.start + j * STRIDE + 5] = .0001;
    for (let k = 0; k < got.length; k += 5) { const o = f.start + got[k] * STRIDE, s = got[k + 4]; all[o + 1] = s; all[o + 3] = hexX[s]; all[o + 4] = hexY[s]; all[o + 5] = 0; where(f, got[k], q1, 0, true); q2.set(got[k + 1], got[k + 2], got[k + 3]).sub(q1); all[o + 6] = q2.x; all[o + 7] = q2.y; all[o + 8] = q2.z; }
    f.dead = f.cap - got.length / 5; touch(f);
  };
  F.bury = f => { f.real = null; f.dead = f.cap; for (let j = 0; j < f.cap; j++) all[f.start + j * STRIDE + 5] = .0001; touch(f); };
  F.clock = () => clock;

  // between(): runs once the formations have moved and before anything is drawn. The handover happens there
  F.update = (dt, between) => {
    clock += dt; const D = tex.image.data;
    for (const f of F.formations) {
      if (f.real) { f.d = f.real.center.distanceTo(camera.position) - f.real.radius * 1.4; continue; }
      path(f); axes(f); f.r += (f.r0 - f.r) * (1 - Math.exp(-dt / 5));
      f.mT += dt; if ((f.next -= dt) < 0) { f.next = 14 + Math.random() * 16; const s = f.kind === 0 ? 2 + Math.random() * 6 | 0 : f.shape; if (s !== f.shape) { f.from = f.shape; f.shape = s; f.mT = 0; } }
      f.d = f.c.distanceTo(camera.position) - f.r * 1.9;
    }
    between?.(clock); sight();
    for (const f of F.formations) D.set([f.c.x, f.c.y, f.c.z, f.r, f.x.x, f.x.y, f.x.z, f.shape, f.y.x, f.y.y, f.y.z, f.from, f.z.x, f.z.y, f.z.z, f.mT, f.v.x, f.v.y, f.v.z, f.n, clock + f.phase, f.kind, f.show, clock, left(f), 0, 0, 0], f.id * TEX * 4);
    tex.needsUpdate = true; F.hulls = 0; ribs.m.visible = F.trailed > 0;
    const near = F.formations.filter(f => f.d < 15000 / Math.sqrt(f.spec.lod) && f.show).sort((a, b) => a.d - b.d);
    for (let k = 0; k < 3; k++) { const l = near.filter(f => f.kind === k); hulls(mids[k], l); hulls(nears[k], l.filter(f => f.d < 3000)); }
    renderer.getDrawingBufferSize(size); U.px.value = 2 * Math.tan(camera.fov * Math.PI / 360) / Math.max(size.y, 1) * Math.max(1, size.y / 900); U.t.value = clock % 1000;
  };
  return F;
}
