// Effects. Everything short-lived is computed on the GPU from its birth state: spawning writes a few floats once, nothing is touched per frame.
// Blasts are built from hard shapes (needle sparks, thin shells, tumbling fragments, filaments), never from soft puffs.
import * as THREE from 'three';
import { COL, SUN, calm } from './config.js';

const OUT = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n', rnd = (a, b) => a + Math.random() * (b - a);
const lin = c => { const k = new THREE.Color(c); return k; };
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), RT = new THREE.Vector3(1, 0, 0);

function noiseTex(n = 256) { // r: fbm, g: ray filaments (1D along x, tiling), b: cells
  const d = new Uint8Array(n * n * 4), lat = {}, layer = f => lat[f] || (lat[f] = Float32Array.from({ length: f * f }, Math.random));
  const val = (x, y, f) => { const L = layer(f), X = x * f, Y = y * f, i = Math.floor(X), j = Math.floor(Y); let u = X - i, v = Y - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); const g = (a, b) => L[(b % f) * f + a % f]; return (g(i, j) * (1 - u) + g(i + 1, j) * u) * (1 - v) + (g(i, j + 1) * (1 - u) + g(i + 1, j + 1) * u) * v; };
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = (y * n + x) * 4, u = x / n, v = y / n; let a = .5, o = 0; for (let k = 0; k < 5; k++) { o += a * val(u, v, 6 << k); a *= .5; }
    d[i] = o * 255; d[i + 1] = (val(u, .2 + v * .03, 32) * .45 + val(u, v * .06, 128) * .55) * 255; d[i + 2] = val(u, v, 48) * 255; d[i + 3] = 255; }
  const t = new THREE.DataTexture(d, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}

// Ring buffer of instances with partial uploads
class Pool {
  constructor(n, sizes, base, mat, scene, order = 0) {
    this.n = n; this.i = 0; this.lo = n; this.hi = -1; this.full = false; this.until = -1; const g = this.g = new THREE.InstancedBufferGeometry(); if (base.index) g.setIndex(base.index); for (const k in base.attributes) g.setAttribute(k, base.attributes[k]);
    this.a = sizes.map(([name, s]) => { const at = new THREE.InstancedBufferAttribute(new Float32Array(n * s), s); at.setUsage(THREE.DynamicDrawUsage); g.setAttribute(name, at); return at; });
    g.instanceCount = n; this.mesh = new THREE.Mesh(g, mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = order; this.mesh.visible = false; scene.add(this.mesh);
  }
  next(end) { const i = this.i; this.i = (i + 1) % this.n; if (i < this.lo) this.lo = i; if (i > this.hi) this.hi = i; if (end > this.until) this.until = end; return i; }
  flush(t) {
    this.mesh.visible = t < this.until; if (this.hi < 0) return;
    for (const a of this.a) { a.clearUpdateRanges(); a.addUpdateRange(this.lo * a.itemSize, (this.hi - this.lo + 1) * a.itemSize); a.needsUpdate = true; } this.lo = this.n; this.hi = -1;
  }
  clear() { this.a[this.a.length - 1].array.fill(-1e6); this.lo = 0; this.hi = this.n - 1; this.until = -1; }
}
// Three columns, so the middle of a tapering ribbon stays straight
const quadG = () => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 0, -1, 0, 1, -1, 0, -1, 1, 0, 0, 1, 0, 1, 1, 0], 3)); g.setIndex([0, 1, 4, 0, 4, 3, 1, 2, 5, 1, 5, 4]); return g; };

// Straight glowing streaks, for rounds. The game moves them; draw() uploads what is alive.
class Tracers {
  constructor(n, scene, U, color, core, width, len) {
    this.n = n; this.live = []; this.free = []; this.len = len;
    const g = new THREE.InstancedBufferGeometry(), b = quadG(); g.setIndex(b.index); g.setAttribute('position', b.attributes.position);
    this.p = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage); this.d = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('p', this.p); g.setAttribute('d', this.d); g.instanceCount = 0;
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { px: U.px, col: { value: lin(color) }, core: { value: lin(core) }, w: { value: width } },
      vertexShader: `attribute vec3 p,d;uniform float w,px;varying vec2 u;varying float k;void main(){u=position.xy;vec3 h=p+d*(u.y*.5-.5);float D=distance(cameraPosition,h),W=max(min(w,D*.006),D*px*1.7);k=clamp(w/W*2.2,.38,1.)*smoothstep(20.,260.,D);
vec3 s=normalize(cross(d,cameraPosition-h)+1e-5);vec3 e=normalize(d)*u.y*W;gl_Position=projectionMatrix*viewMatrix*vec4(h+s*u.x*W+e,1.);}`,
      fragmentShader: `precision highp float;uniform vec3 col,core;varying vec2 u;varying float k;void main(){float x=abs(u.x),y=u.y*.5+.5;float head=pow(y,2.2)*smoothstep(1.,.93,y);float c=smoothstep(.42,.08,x),g=pow(max(0.,1.-x),2.4);gl_FragColor=vec4((core*c*6.*pow(y,3.)+col*g*2.6)*head*k,1.);${OUT}}` });
    this.mesh = new THREE.Mesh(g, m); this.g = g; this.mesh.frustumCulled = false; this.mesh.visible = false; scene.add(this.mesh);
  }
  add(p, v, life = 2.4, dmg = 1) {
    if (this.live.length >= this.n) this.remove(0); const b = this.free.pop() || { p: new THREE.Vector3(), v: new THREE.Vector3(), o: new THREE.Vector3() };
    b.p.copy(p); b.o.copy(p); b.v.copy(v); b.life = life; b.dmg = dmg; b.age = 0; b.mine = false; this.live.push(b); return b;
  }
  remove(i) { const L = this.live, b = L[i]; L[i] = L[L.length - 1]; L.pop(); this.free.push(b); }
  draw() {
    const L = this.live, n = Math.min(L.length, this.n), P = this.p.array, D = this.d.array;
    for (let i = 0, j = 0; i < n; i++, j += 3) { const b = L[i], s = Math.max(b.v.length(), 1), k = this.len / s; P[j] = b.p.x; P[j + 1] = b.p.y; P[j + 2] = b.p.z; D[j] = b.v.x * k; D[j + 1] = b.v.y * k; D[j + 2] = b.v.z * k; }
    this.g.instanceCount = n; this.mesh.visible = n > 0; if (n) for (const a of [this.p, this.d]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * 3); a.needsUpdate = true; }
  }
  clear() { while (this.live.length) this.free.push(this.live.pop()); this.g.instanceCount = 0; this.mesh.visible = false; }
}

const _q = new THREE.Quaternion(), _v2 = new THREE.Vector2();
export function createFx(ctx) {
  const { scene, camera, renderer, q } = ctx, glints = ctx.glints || (ctx.glints = []), PN = q?.particles || 1400, rich = PN > 2000;
  const U = { t: { value: 0 }, px: { value: .001 }, nz: { value: noiseTex() }, sun: { value: SUN } }, size = new THREE.Vector2(); let T = 0;

  // ---- Sparks: needles stretched along their own motion ----
  const sparkM = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: U,
    vertexShader: `attribute vec3 p,v,c;attribute vec4 l;uniform float t,px;varying vec2 u;varying vec3 k;
void main(){u=position.xy;float a=t-l.x,m=a/l.y;if(a<0.||m>=1.){gl_Position=vec4(2.,2.,2.,1.);return;}
float dr=l.w,e=exp(-dr*a);vec3 h=p+v*(1.-e)/dr,vv=v*e;float D=distance(cameraPosition,h),W=max(l.z/(1.+l.z/(D*.012)),D*px*.8);float sp=length(vv);vec3 d=sp>1.?vv/sp:vec3(0.,1.,0.);
float L=min(sp*.075,min(sp*a,l.z*46.))+W;float f=1.-m;k=c*f*sqrt(f)*clamp(l.z/W*2.,.3,1.)*smoothstep(6.,90.,D);
vec3 e2=h+d*(u.y-1.)*L*.5;float D2=distance(cameraPosition,e2);W=max(l.z/(1.+l.z/(D2*.005)),D2*px*.8);k*=smoothstep(40.,min(900.,l.z*60.+100.),D2);vec3 s=normalize(cross(d,cameraPosition-h)+1e-5);gl_Position=projectionMatrix*viewMatrix*vec4(e2+s*u.x*W*(.4+.6*f),1.);}`,
    fragmentShader: `precision highp float;varying vec2 u;varying vec3 k;void main(){float x=abs(u.x),y=u.y*.5+.5;float g=pow(max(0.,1.-x),1.6)*y*smoothstep(1.,.86,y);gl_FragColor=vec4(k*g*(1.+2.*smoothstep(.5,0.,x)*y),1.);${OUT}}` });
  const sparks = new Pool(PN, [['p', 3], ['v', 3], ['c', 3], ['l', 4]], quadG(), sparkM, scene, 3);
  function spark(p, vx, vy, vz, col, k, birth, life, w, drag) { const i = sparks.next(T + birth + life), [P, VV, C, L] = sparks.a; P.setXYZ(i, p.x, p.y, p.z); VV.setXYZ(i, vx, vy, vz); C.setXYZ(i, col.r * k, col.g * k, col.b * k); L.setXYZW(i, T + birth, life, w, drag); }

  // ---- Shapes: 0 flash, 1 thin shell (sphere limb), 2 flat ring with normal n, 3 filament burst, 4 lens line along n, 5 hexagon with normal n ----
  const shapeM = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: U,
    vertexShader: `attribute vec3 p,n,c;attribute vec2 s;attribute vec4 l;uniform float t,px;varying vec2 u;varying vec3 k;varying vec3 z;
void main(){u=position.xy;float a=t-l.x,m=a/l.y;if(a<0.||m>=1.){gl_Position=vec4(2.,2.,2.,1.);return;}
float R=l.z,q=l.w;float D=distance(cameraPosition,p);z=vec3(q,m,s.x);k=c;float g=1.;if(q<.5)g=.55+.45*sqrt(m);else if(q<3.5||q>4.5)g=mix(s.y,1.,1.-pow(1.-m,2.6));
float r=R*g;if(q<.5)r=r/(1.+r/(D*.75));else if(q>2.5&&q<3.5)r=r/(1.+r/(D*1.5));k*=q<.5?smoothstep(.1,.8,D/(R*g)):q>2.5?smoothstep(.12,.9,D/(R*g)):smoothstep(.25,1.,D/r)*.85+.15*step(1.5,q);vec4 o;
if(q>4.5||q>1.5&&q<2.5){vec3 x=normalize(cross(n,abs(n.y)>.9?vec3(1.,0.,0.):vec3(0.,1.,0.))),y=cross(n,x);o=viewMatrix*vec4(p+(x*u.x+y*u.y)*r,1.);gl_Position=projectionMatrix*o;}
else if(q>3.5){vec3 h=p+n*u.y*R;float D2=distance(cameraPosition,h),W0=s.y*R*(1.-m),W=max(W0/(1.+W0/(D2*.02)),D2*px*1.2);k*=smoothstep(50.,1200.,D2);vec3 sd=normalize(cross(n,cameraPosition-h)+1e-5);gl_Position=projectionMatrix*viewMatrix*vec4(h+sd*u.x*W,1.);}
else{o=viewMatrix*vec4(p,1.);float an=q>2.5?s.x*6.28:0.;vec2 v=mat2(cos(an),sin(an),-sin(an),cos(an))*u;r=max(r,D*px*1.5);vec4 f=projectionMatrix*(o+vec4(v*r,0.,0.));
vec4 b=projectionMatrix*vec4(o.xy,min(o.z+r*.6,-10.),1.);f.z=b.z/b.w*f.w;gl_Position=f;}}`,
    fragmentShader: `precision highp float;uniform sampler2D nz;varying vec2 u;varying vec3 k,z;void main(){float r=length(u),m=z.y,f=1.-m,q=z.x,a=0.;vec3 c=k;
if(q>4.5){vec2 w=abs(u);float h=max(w.x*.866+w.y*.5,w.y)/.87;vec2 g=abs(fract(u*vec2(2.6,1.5)+vec2(0.,.5))-.5);float e=smoothstep(.12,0.,abs(h-.90))*1.6+smoothstep(1.,.2,h)*.22+exp(-dot(u,u)*18.)*1.8;gl_FragColor=vec4(c*e*step(h,1.05)*f*f,1.);}else if(q>3.5){float x=abs(u.x);a=(pow(max(0.,1.-x),3.)+2.*smoothstep(.3,0.,x))*(1.-u.y*u.y)*f*f;gl_FragColor=vec4(c*a,1.);}else{
if(r>1.)discard;float an=atan(u.y,u.x)*.159155;
if(q<.5){float core=exp(-r*r*110.)*4.,h=pow(1.-r,4.)*.55;float ra=texture2D(nz,vec2(an*1.+z.z,.3+z.z)).g;float ray=smoothstep(.45,.95,ra)*pow(1.-r,2.5)*.55;a=(core+h+ray)*f*f;c=mix(c,vec3(dot(c,vec3(.4))*1.6),clamp(core*.4,0.,1.)*f)*mix(vec3(1.),vec3(1.,.40,.14),smoothstep(.15,.8,m));}
else if(q<1.5){float fw=fwidth(r),t=.006+.022*f;float br=texture2D(nz,vec2(an*2.+z.z,m*.12+z.z)).r,ra=texture2D(nz,vec2(an*3.+z.z,.4)).g;float e=smoothstep(1.,1.-fw*1.5,r)*(smoothstep(1.-t*2.6-fw,1.-t*.4,r)*1.1+pow(r,9.)*(.05+.30*smoothstep(.4,.9,ra)));a=e*smoothstep(m*.5+.18,m*.5+.42,br+.06)*f*f*1.25;}
else if(q<2.5){float fw=fwidth(r),t=.004+.014*f;float e=smoothstep(1.,1.-fw*1.5,r)*smoothstep(1.-t*2.-fw,1.-t*.3,r);float ra=texture2D(nz,vec2(an*3.+z.z,.5)).g;a=(e*(.7+1.3*ra)+smoothstep(.4,.95,ra)*pow(r,4.)*.34)*f*f;}
else{float ra=texture2D(nz,vec2(an*1.+z.z,r*.03+z.z)).g,rb=texture2D(nz,vec2(an*3.+z.z*2.,.7)).g,b=texture2D(nz,u*.6+z.z).r;ra=mix(ra,rb,.45);float q2=smoothstep(.28,.78,ra),reach=mix(.20,1.,q2*q2);float s=smoothstep(reach,reach*.72,r);
float hole=smoothstep(m*1.15-.18,m*1.15+.12,r/reach);float fi=smoothstep(.24+m*.40+r*.16,.44+m*.38+r*.16,b*.5+ra*.52);a=s*hole*fi*f*1.7;float heat=clamp(1.25-r/reach-m*.9,0.,1.);c=mix(k*vec3(1.,.42,.22),k*1.35+dot(k,vec3(.22)),heat*heat*heat);}
gl_FragColor=vec4(c*a,1.);}${OUT}}` });
  const shapes = new Pool(rich ? 260 : 170, [['p', 3], ['n', 3], ['c', 3], ['s', 2], ['l', 4]], quadG(), shapeM, scene, 2);
  function shape(kind, p, R, life, col, k = 1, birth = 0, n = UP, start = .12) { const i = shapes.next(T + birth + life), [P, N, C, S, L] = shapes.a; P.setXYZ(i, p.x, p.y, p.z); N.setXYZ(i, n.x, n.y, n.z); C.setXYZ(i, col.r * k, col.g * k, col.b * k); S.setXY(i, Math.random(), start); L.setXYZW(i, T + birth, life, R, kind); }

  // ---- Fragments: lit metal that tumbles, edges still hot ----
  const cg = new THREE.TetrahedronGeometry(1, 1), cp = cg.attributes.position; for (let i = 0; i < cp.count; i++) { const h = Math.sin(cp.getX(i) * 12.9 + cp.getY(i) * 78.2 + cp.getZ(i) * 37.7) * 43758.5, f = h - Math.floor(h); cp.setXYZ(i, cp.getX(i) * (.5 + f * .7), cp.getY(i) * (.18 + f * .3), cp.getZ(i) * (.7 + f * .9)); } cg.computeVertexNormals(); cg.deleteAttribute('uv');
  const chunkM = new THREE.ShaderMaterial({ uniforms: U, side: THREE.DoubleSide, vertexShader: `attribute vec3 p,v;attribute vec4 w,l;uniform float t,px;varying vec3 n;varying float h,e;
vec3 rot(vec3 x,vec3 a,float g){float c=cos(g),s=sin(g);return x*c+cross(a,x)*s+a*dot(a,x)*(1.-c);}
void main(){float a=t-l.x,m=a/l.y;if(a<0.||m>=1.){gl_Position=vec4(2.,2.,2.,1.);return;}float E=exp(-l.w*a);vec3 q=p+v*(1.-E)/l.w;vec3 ax=normalize(w.xyz);float g=w.w*a;
float CD=distance(cameraPosition,q),S=max(l.z/(1.+l.z/(CD*.035)),CD*px*.55)*smoothstep(1.,.8,m);n=rot(normal,ax,g);h=exp(-a*1.5/max(l.y*.22,.1));e=length(position)*.6;gl_Position=projectionMatrix*viewMatrix*vec4(q+rot(position,ax,g)*S,1.);}`,
    fragmentShader: `precision highp float;uniform vec3 sun;varying vec3 n;varying float h,e;void main(){vec3 N=normalize(n);if(!gl_FrontFacing)N=-N;float d=max(dot(N,sun),0.);vec3 c=vec3(.30,.31,.33)*d*1.5+vec3(.02,.03,.04);c+=vec3(3.4,.9,.22)*h*h*smoothstep(.2,.8,e);gl_FragColor=vec4(c,1.);${OUT}}` });
  const chunks = new Pool(rich ? 420 : 220, [['p', 3], ['v', 3], ['w', 4], ['l', 4]], cg, chunkM, scene, 0);
  function chunk(p, vx, vy, vz, sz, birth, life, drag) { const i = chunks.next(T + birth + life), [P, VV, W, L] = chunks.a; P.setXYZ(i, p.x, p.y, p.z); VV.setXYZ(i, vx, vy, vz); W.setXYZW(i, rnd(-1, 1), rnd(-1, 1), rnd(-1, 1) + .01, rnd(1, 7) / Math.sqrt(Math.max(sz / 12, 1))); L.setXYZW(i, T + birth, life, sz, drag); }

  // ---- Beams ----
  const BN = 24, beams = new Map(), bg = new THREE.InstancedBufferGeometry(); { const p = [], ix = [], S = 28; for (let i = 0; i <= S; i++) { const s = i / S, y = s < .5 ? .5 * (2 * s) ** 4 : 1 - .5 * (2 - 2 * s) ** 4; p.push(-1, y, 0, 0, y, 0, 1, y, 0); } for (let i = 0; i < S; i++) { const a = i * 3; ix.push(a, a + 1, a + 4, a, a + 4, a + 3, a + 1, a + 2, a + 5, a + 1, a + 5, a + 4); } bg.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); bg.setIndex(ix); }
  const bA = [['p', 3], ['e', 3], ['c', 3], ['w', 2]].map(([n, s]) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(BN * s), s).setUsage(THREE.DynamicDrawUsage); bg.setAttribute(n, a); return a; }); bg.instanceCount = 0;
  const beamMesh = new THREE.Mesh(bg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: U,
    vertexShader: `attribute vec3 p,e,c;attribute vec2 w;uniform float px;varying vec2 u;varying vec3 k;varying float L;void main(){u=position.xy;vec3 h=mix(p,e,u.y),d=e-p;L=length(d);float D=distance(cameraPosition,h),R=w.x*2.6/(1.+w.x*2.6/(D*.03)),W=max(R,D*px*1.6);k=c*w.y*clamp(R/W*1.6,.4,1.)*smoothstep(3.,40.,D);
vec3 s=normalize(cross(d,cameraPosition-h)+1e-5);gl_Position=projectionMatrix*viewMatrix*vec4(h+s*u.x*W,1.);}`,
    fragmentShader: `precision highp float;uniform float t;uniform sampler2D nz;varying vec2 u;varying vec3 k;varying float L;void main(){float x=abs(u.x);float f=texture2D(nz,vec2(u.y*L*.00022-t*.9,.4)).b;float c=smoothstep(.34,.10,x),g=pow(max(0.,1.-x),2.6);
gl_FragColor=vec4(k*(g*(.45+.9*f)+c*(.7+1.8*f))+dot(k,vec3(.5))*c*.7,1.);${OUT}}` })); beamMesh.frustumCulled = false; beamMesh.renderOrder = 2; scene.add(beamMesh);

  // ---- Debris curtains: glittering shards in a clear sphere, with a faint edge so the volume can be read ----
  const CN = 6, SN = rich ? 520 : 300, cl = Array.from({ length: CN }, () => new THREE.Vector4()), ca = new Float32Array(CN), cid = new Array(CN).fill(null), cloudG = new THREE.BufferGeometry();
  { const p = new Float32Array(CN * SN * 3), s = new Float32Array(CN * SN * 2); for (let i = 0; i < CN * SN; i++) { _a.randomDirection().multiplyScalar(i % 4 ? Math.cbrt(Math.random()) : rnd(.96, 1)).toArray(p, i * 3); s[i * 2] = Math.floor(i / SN); s[i * 2 + 1] = Math.random(); } cloudG.setAttribute('position', new THREE.BufferAttribute(p, 3)); cloudG.setAttribute('s', new THREE.BufferAttribute(s, 2)); }
  const cloud = new THREE.Points(cloudG, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { t: U.t, px: U.px, C: { value: cl }, A: { value: ca } },
    vertexShader: `attribute vec2 s;uniform float t,px;uniform vec4 C[${CN}];uniform float A[${CN}];varying vec3 k;varying float g;void main(){int i=int(s.x+.5);vec4 q=C[i];float a=A[i];if(a<=.001||q.w<=0.){gl_Position=vec4(2.,2.,2.,1.);gl_PointSize=0.;return;}
float an=t*.05*(1.+s.y);vec3 p=position;p.xz=mat2(cos(an),sin(an),-sin(an),cos(an))*p.xz;p=q.xyz+p*q.w;float D=distance(cameraPosition,p);g=0.;float R=mix(7.,34.,pow(fract(s.y*37.),2.));gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
float z=R*2./(D*px*2.);gl_PointSize=clamp(z,2.2,40.);float tw=pow(.5+.5*sin(t*(2.+9.*fract(s.y*91.))+s.y*600.),10.);k=mix(vec3(.95,.40,.13),vec3(1.8,1.5,1.1),tw)*(.6+3.4*tw)*a*clamp(z,.55,1.)*smoothstep(10.,80.,D);}`,
    fragmentShader: `precision highp float;varying vec3 k;varying float g;void main(){vec2 u=gl_PointCoord*2.-1.;float r=length(u);if(r>1.)discard;float a=smoothstep(1.,.5,abs(u.x)+abs(u.y));gl_FragColor=vec4(k*a,1.);${OUT}}` })); cloud.frustumCulled = false; cloud.visible = false; scene.add(cloud);
  const rimG = new THREE.SphereGeometry(1, 72, 48), rims = cl.map((_, i) => { const m = new THREE.Mesh(rimG, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { a: { value: 0 }, nz: U.nz, t: U.t },
    vertexShader: 'varying vec3 q,n,e;varying float d;void main(){q=position;vec4 p=modelViewMatrix*vec4(position,1.);n=normalize(normalMatrix*position);d=length(p.xyz);e=-p.xyz/d;gl_Position=projectionMatrix*p;}',
    fragmentShader: `precision highp float;uniform float a,t;uniform sampler2D nz;varying vec3 q,n,e;varying float d;void main(){float x=abs(dot(normalize(n),e)),f=pow(1.-x,2.5)*smoothstep(0.,.3,x)*1.6;vec3 b=abs(normalize(q));b/=b.x+b.y+b.z;float w=texture2D(nz,q.yz*.8+t*.004).r*b.x+texture2D(nz,q.zx*.8).r*b.y+texture2D(nz,q.xy*.8).r*b.z;gl_FragColor=vec4(vec3(.62,.24,.07)*(f*.55+.035)*smoothstep(.36,.62,w)*a*smoothstep(40.,500.,d),1.);${OUT}}` })); m.visible = false; m.frustumCulled = false; scene.add(m); return m; });

  // ---- Gravity pulse: a lensing-like wavefront, seen from inside and outside ----
  const pulses = Array.from({ length: 2 }, () => { const m = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { m: { value: 1 }, nz: U.nz },
    vertexShader: 'varying vec3 q,n,e;void main(){q=position;n=normalize(normalMatrix*normal);vec4 p=modelViewMatrix*vec4(position,1.);e=normalize(-p.xyz);gl_Position=projectionMatrix*p;}',
    fragmentShader: `precision highp float;uniform float m;uniform sampler2D nz;varying vec3 q,n,e;void main(){float f=1.-m;// Ripples run outward from the middle of the view; from outside only the limb shows
vec3 fw=-vec3(viewMatrix[0][2],viewMatrix[1][2],viewMatrix[2][2]);float an=acos(clamp(dot(normalize(q),fw),-1.,1.)),w=an-m*2.4;float v=exp(-w*w*24000.)*1.8+exp(-(w+.06)*(w+.06)*12000.)*.35+exp(-(w+.15)*(w+.15)*5000.)*.12;v+=exp(w*7.)*step(w,0.)*.09;float r=pow(1.-abs(dot(n,e)),5.);gl_FragColor=vec4(vec3(.42,.78,1.)*(v*(gl_FrontFacing?.25:1.)+r*1.3)*f*f,1.);${OUT}}` }));
    m.frustumCulled = false; m.visible = false; scene.add(m); return { m, t: 1, R: 1 }; }); let pi = 0;
  const PT = .75;

  // ---- Speed: dust that wraps around the camera, and at overdrive thin sheets streaming past the edge of view ----
  const DN = calm ? 0 : q?.dust || 160, BOX = 1400, dg = new THREE.InstancedBufferGeometry(); { const b = quadG(), p = new Float32Array(Math.max(DN, 1) * 3).map(() => Math.random() * BOX); dg.setIndex(b.index); dg.setAttribute('position', b.attributes.position); dg.setAttribute('p', new THREE.InstancedBufferAttribute(p, 3)); dg.instanceCount = DN; }
  const dU = { o: { value: new THREE.Vector3() }, m: { value: new THREE.Vector3() }, v: { value: new THREE.Vector3() }, a: { value: 0 }, px: U.px };
  const dust = new THREE.Mesh(dg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: dU,
    vertexShader: `attribute vec3 p;uniform vec3 o,m,v;uniform float px;varying vec2 u;varying float k;void main(){u=position.xy;vec3 r=mod(p-m,${BOX}.)-${BOX / 2}.;float D=length(r);k=smoothstep(${BOX / 2}.,200.,D)*smoothstep(25.,90.,D);vec3 h=r-v*(u.y*.5+.5);
vec3 s=normalize(cross(v+1e-4,-h)+1e-5);gl_Position=projectionMatrix*viewMatrix*vec4(o+h+s*u.x*max(min(.12,length(h)*px*1.1),length(h)*px*.7),1.);}`,
    fragmentShader: `precision highp float;uniform float a;varying vec2 u;varying float k;void main(){float y=u.y*.5+.5;gl_FragColor=vec4(vec3(.55,.78,1.)*k*a*(1.-abs(u.x))*(1.-y)*smoothstep(0.,.06,y),1.);${OUT}}` })); dust.frustumCulled = false; dust.visible = false; scene.add(dust);
  // The front that destroys ships beside the probe: a sheet 270 m out, its leading edge ahead of the lens
  const sheetG = (() => { const p = []; for (let i = 0; i <= 14; i++) { const x = i / 14; p.push(new THREE.Vector2(270 * Math.pow(x, .5) * (1 + .12 * x), -460 + 900 * x * x)); } return new THREE.LatheGeometry(p, 72).rotateX(Math.PI / 2); })(), sheetU = { a: { value: 0 }, t: U.t, nz: U.nz };
  const sheet = new THREE.Mesh(sheetG, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: sheetU, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `precision highp float;uniform float a,t;uniform sampler2D nz;varying vec2 u;void main(){float y=u.y,s=texture2D(nz,vec2(u.x*4.,y*.05-t*1.3)).g,b=texture2D(nz,vec2(u.x*2.,y*.4-t*2.1)).r;float rim=exp(-pow((y-.5)*7.,2.));float st=smoothstep(.6,.95,s)*smoothstep(.2,.65,y)*smoothstep(1.,.75,y);
gl_FragColor=vec4(vec3(.42,.72,1.)*(rim*(.015+.10*smoothstep(.30,.75,b))+st*.03)*a,1.);${OUT}}` })); sheet.frustumCulled = false; sheet.visible = false; scene.add(sheet);

  // What speed does to the edge of the view: silver slipstream (ram chain) and entry plasma. A frame-shaped mesh, so the centre is never touched
  const edgeU = { t: U.t, nz: U.nz, c: { value: new THREE.Vector2() }, asp: { value: 1 }, ch: { value: 0 }, en: { value: 0 } }, edgeG = (() => {
    const g = new THREE.BufferGeometry(), p = [], ix = [], n = 48; for (let i = 0; i <= n; i++) { const a = i / n * Math.PI * 2, x = Math.cos(a), y = Math.sin(a), m = 1 / Math.max(Math.abs(x), Math.abs(y)); p.push(x * .52, y * .52, 0, x * m, y * m, 0); if (i < n) { const j = i * 2; ix.push(j, j + 1, j + 3, j, j + 3, j + 2); } }
    for (const [x, y] of [[1, 1], [-1, 1], [-1, -1], [1, -1]]) p.push(x, y, 0); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); return g; })();
  const edge = new THREE.Mesh(edgeG, new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: edgeU, vertexShader: 'varying vec2 u;void main(){u=position.xy;gl_Position=vec4(u,0.,1.);}',
    fragmentShader: `precision highp float;uniform float t,asp,ch,en;uniform vec2 c;uniform sampler2D nz;varying vec2 u;
float h1(float n){return fract(sin(n*127.1)*43758.5453);}
void main(){vec2 d=(u-c)*(asp>1.?vec2(1.,1./asp):vec2(asp,1.));float r=length(d),an=atan(d.y,d.x)*.1591549,e=length(u);vec3 o=vec3(0.);
if(ch>.004){for(int i=0;i<2;i++){float N=i==0?34.:56.,q=(an+.5)*N+(texture2D(nz,vec2(an*2.,r*.35-t*.22+float(i)*.4)).r-.5)*.3,id=floor(q),x=abs(fract(q)-.5),k=h1(id+float(i)*91.);
float w=fwidth(q)*.9,on=smoothstep(1.-ch*.45,1.02-ch*.37,k),run=fract(r*.55-t*(1.1+k)+h1(id+7.)),b=smoothstep(0.,.55,run)*smoothstep(1.,.8,run);o+=vec3(.70,.78,.86)*smoothstep(w*1.4,0.,x)*on*b*(i==0?.55:.30);}
o*=smoothstep(.72-.12*ch,1.25,e)*ch;}
if(en>.004){float a2=(an+.5)*2.,n=texture2D(nz,vec2(a2,r*.55-t*1.5)).r*.6+texture2D(nz,vec2(a2*2.,r*.8-t*2.7)).g*.4;float body=smoothstep(.80-.10*en,1.50,e+(n-.5)*.45);float hot=body*body*smoothstep(.35,.75,n);
o+=(vec3(.95,.22,.07)*body*.34+vec3(1.5,.62,.34)*hot*.55+vec3(.55,.16,.42)*body*(1.-n)*.12)*en;}
gl_FragColor=vec4(o,1.);${OUT}}` })); edge.frustumCulled = false; edge.visible = false; edge.renderOrder = 58; scene.add(edge);
  let chainT = 0, entryT = 0;

  const HOT = lin(0xfff1dc), AMB = lin(COL.amber), EMB = lin(COL.ember), ICE = lin(COL.probe), tint = new THREE.Color();
  const glint = (p, r, c, i, life) => { let g = glints.length >= 12 ? glints.shift() : { p: new THREE.Vector3(), c: new THREE.Color() }; g.p.copy(p); g.c.copy(c); g.r = r; g.i = i; g.t = 0; g.life = life; glints.push(g); };
  let load = 0, front = 0, fast = 0; const cam = new THREE.Vector3();
  // How much light one more blast may add: less when it is close, less when many are burning already
  const share = (p, R, k) => { const D = Math.max(p.distanceTo(cam), 1), big = Math.min(1, k / 12), a = Math.min(1, R / D), g = Math.max(.22 + .4 * big, 1 / (1 + load * .55)); load = Math.min(12, load + .25 + a * 1.5); return g * (1 - .45 * a) * (fast > 3000 && D < 900 && k < 3 ? .6 : 1); };
  const N = n => Math.max(1, Math.round(n * (rich ? 1 : .5)));
  function frame(dir) { _c.copy(dir).normalize(); _a.crossVectors(_c, Math.abs(_c.y) > .9 ? RT : UP).normalize(); _b.crossVectors(_c, _a); } // _c forward, _a/_b across

  const X = {
    glints,
    burst(p, { n = 12, speed = 300, size = 6, life = .7, color = COL.amber, dir = null, spread = .5, gain = 3, drag = 1.6 } = {}) {
      tint.set(color); if (dir) frame(dir);
      for (let j = N(n); j--;) { const s = speed * (.25 + .75 * Math.random()); if (dir) { const an = rnd(0, 6.283), r = Math.sqrt(Math.random()) * spread; _d.copy(_c).addScaledVector(_a, Math.cos(an) * r).addScaledVector(_b, Math.sin(an) * r).normalize(); } else _d.randomDirection(); spark(p, _d.x * s, _d.y * s, _d.z * s, tint, gain, 0, life * rnd(.45, 1), size * rnd(.4, 1), drag); }
    },
    // k: 1 interceptor, 6 warden, 14 anchor, 30 citadel
    explosion(p, k = 1, { color = COL.amber, ring = true, debris = true, vel = null } = {}) {
      const R = 190 * Math.pow(k, .95), L = .62 * Math.pow(k, .42); tint.set(color); const c = tint.clone(), g = share(p, R, k); if (k < 3 && fast > 3000 && p.distanceTo(cam) < 500) front = Math.min(1, front + .3);
      shape(0, p, R * (k > 3 ? 1.4 : .95), .10 + L * .16, HOT, (k > 3 ? 4 : 2.6) * g); shape(3, p, R * 1.25, L * 1.1, c, 1.9 * (.35 + .65 * g), 0, UP, .3); if (k > 3) shape(3, p, R * .9, L * 1.5, EMB, 1.5 * g, L * .12, UP, .4); glint(p, R, c, 2.2, L);
      if (ring) { _d.randomDirection(); _d.y = Math.abs(_d.y) + .4; _d.normalize(); shape(2, p, R * 2.1, L * .85, HOT, .8 * g, .02, _d, .08); if (k > 3) { shape(1, p, R * 1.9, L * 1.2, c, g, .05, UP, .2); _d.randomDirection(); shape(2, p, R * 3.4, L * 1.5, HOT, .45, .1, _d, .05); } }
      const vx = vel ? vel.x * .5 : 0, vy = vel ? vel.y * .5 : 0, vz = vel ? vel.z * .5 : 0, ns = N(k > 3 ? 60 + k * 4 : 18);
      for (let j = ns; j--;) { _d.randomDirection(); const f = Math.random(), s = R * (2 + 4.5 * f * f) / Math.sqrt(L); spark(p, _d.x * s + vx, _d.y * s + vy, _d.z * s + vz, f > .55 ? HOT : c, f > .55 ? 5 : 3.4, 0, L * rnd(.5, 1.35), Math.min(3 + R * .008, 34) * rnd(.6, 1.2), 1.7 / Math.sqrt(L)); }
      if (debris) for (let j = N(k > 3 ? 14 + k * 2 : 4); j--;) { _d.randomDirection(); const s = R * rnd(.3, 1.6); chunk(p, _d.x * s + vx, _d.y * s + vy, _d.z * s + vz, (5 + R * .022) * rnd(.4, 1.5), 0, L * rnd(2, 4.5), .35); }
      if (k > 3) { // big structures die in a chain, not in one ball
        const m = Math.round(2 + Math.sqrt(k) * 1.6); for (let j = 0; j < m; j++) { const at = .1 + j / m * L * .75; _d.randomDirection().multiplyScalar(R * rnd(.25, .75)).add(p); const r = R * rnd(.22, .5); shape(0, _d, r * 1.3, .14 + L * .08, HOT, 3 * g, at); shape(3, _d, r, L * .6, j % 3 ? c : EMB, 1.6 * (.3 + .7 * g), at, UP, .3);  _a.copy(_d); for (let i = N(9); i--;) { _d.randomDirection(); const s = r * rnd(2, 6); spark(_a, _d.x * s, _d.y * s, _d.z * s, HOT, 4, at, L * rnd(.4, .9), Math.min(3 + r * .012, 24), 1.8); } }
      }
    },
    // Through and through: crown of sparks where it enters, a white-hot lance of ejecta where it leaves, then the target goes
    pierce(p, dir, k = 1) {
      const R = 190 * Math.pow(k, .95), L = .55 * Math.pow(k, .4); frame(dir); const f = _c.clone(), a = _a.clone(), b = _b.clone(), out = p.clone().addScaledVector(f, R * .35), one = k < 2, g = one ? .5 : share(p, R, k); // single ships also get an explosion() from the game
      shape(4, out.clone().addScaledVector(f, R * 1.6), R * 2.6, .32 + L * .3, ICE, 2.6 * g, 0, f, .02); if (!one) { shape(0, p, R * .8, .10 + L * .08, HOT, 3.6 * g); shape(2, p, R * 1.3, L * .8, ICE, 1.2 * g, 0, f, .05); } shape(2, out, R * 2.2, L * 1.2, HOT, .8 * g, .05, f, .05); glint(p, R, HOT, 3, .5);
      for (let j = N(12 + k * 2); j--;) { const an = rnd(0, 6.283), s = R * rnd(1.5, 5); _d.copy(a).multiplyScalar(Math.cos(an)).addScaledVector(b, Math.sin(an)).addScaledVector(f, -rnd(.2, .9)).normalize(); spark(p, _d.x * s, _d.y * s, _d.z * s, HOT, 4, 0, L * rnd(.3, .8), Math.min(2.5 + R * .006, 22), 2); }
      for (let j = N(one ? 12 : 26 + k * 5); j--;) { const an = rnd(0, 6.283), r = Math.pow(Math.random(), 1.5) * .42, s = R * rnd(3, 15) * (1 - r); _d.copy(f).addScaledVector(a, Math.cos(an) * r).addScaledVector(b, Math.sin(an) * r).normalize(); spark(p, _d.x * s, _d.y * s, _d.z * s, Math.random() < .6 ? HOT : AMB, 6, 0, L * rnd(.4, 1.3), Math.min(3 + R * .009, 34) * rnd(.6, 1.1), 1.9); }
      if (one) return; const at = .1 + L * .18; _d.copy(p).addScaledVector(f, R * .2); shape(0, _d, R * .9, .14 + L * .1, HOT, 3 * g, at); shape(3, _d, R * .85, L * .9, AMB, 1.6 * (.3 + .7 * g), at, UP, .3); shape(1, _d, R * 1.5, L * .9, AMB, .8, at);
      for (let j = N(5 + k); j--;) { _a.randomDirection().addScaledVector(f, 1.1).normalize(); const s = R * rnd(.5, 2.6); chunk(p, _a.x * s, _a.y * s, _a.z * s, (5 + R * .02) * rnd(.4, 1.4), at * .5, L * rnd(2, 4), .4); }
    },
    shock(p, radius, life = 1, color = COL.gold) { tint.set(color); shape(1, p, radius, life, tint, 1.5, 0, UP, .05); _d.set(rnd(-.3, .3), 1, rnd(-.3, .3)).normalize(); shape(2, p, radius * 1.15, life * .9, tint, 1.2, 0, _d, .05); },
    // A volatile ship: light falls inward for a moment, then the core lets go. Use it in place of explosion()
    sapper(p, k = 1) {
      const R = 230 * k, at = .2, g = share(p, R, 2), D = p.distanceTo(cam), w = Math.max(3.5, Math.min(9, D * .003)); tint.set(0xff1a10); const c = tint.clone();
      shape(1, p, R * .12, at * 1.6, c, 5 * (.4 + .6 * g), 0, UP, 9); // a shell that closes instead of opening
      for (let j = N(30); j--;) { _d.randomDirection(); _a.copy(p).addScaledVector(_d, R * rnd(.7, 1.15)); const s = -R * rnd(3.6, 5); spark(_a, _d.x * s, _d.y * s, _d.z * s, c, 11 * (.4 + .6 * g), 0, at * rnd(1.1, 1.5), w * 1.3, .6); }
      shape(0, p, R * .6, at * 1.8, c, 6 * g); shape(0, p, R * .9, .24, HOT, 2.4 * g, at); shape(3, p, R * 1.5, .75, c, 2.4 * (.35 + .65 * g), at, UP, .25); shape(1, p, R * 2.2, .7, c, 1.5 * g, at, UP, .12);
      for (let j = N(20); j--;) { _d.randomDirection(); const f = Math.random(), s = R * (2.5 + 5 * f * f); spark(p, _d.x * s, _d.y * s, _d.z * s, f > .7 ? HOT : c, 3.6, at, rnd(.35, .95), w * rnd(.6, 1.1), 2); }
      for (let j = N(3); j--;) { _d.randomDirection(); const s = R * rnd(.4, 1.6); chunk(p, _d.x * s, _d.y * s, _d.z * s, 9 * rnd(.5, 1.4), at, rnd(1.2, 2.6), .35); } glint(p, R, c, 2, .8);
    },
    // A bolt bouncing off a bulwark: dir is the way the bolt was travelling
    deflect(p, dir) {
      frame(dir); const f = _c.clone(), a = _a.clone(), b = _b.clone(), D = p.distanceTo(cam), R = Math.min(110, Math.max(32, D * .009)); tint.set(0xffdf9a); const c = tint.clone();
      shape(5, p, R, .32, c, 1.3, 0, _d.copy(f).negate(), .55); const an = rnd(0, 6.283), s = R * 16;
      for (let j = N(6); j--;) { const q = an + rnd(-.5, .5), l = rnd(.35, 1); spark(p, (a.x * Math.cos(q) + b.x * Math.sin(q) - f.x * .55) * s * l, (a.y * Math.cos(q) + b.y * Math.sin(q) - f.y * .55) * s * l, (a.z * Math.cos(q) + b.z * Math.sin(q) - f.z * .55) * s * l, j % 2 ? c : HOT, 3.4, 0, rnd(.16, .4), Math.max(2, R * .045), 3); }
    },
    // Levels 0..1, set as often as you like; they ease on their own
    chain(level) { chainT = Math.max(0, Math.min(1, level || 0)); },
    entry(level) { entryT = Math.max(0, Math.min(1, level || 0)); },
    flash(p, radius, life = .3, color = 0xffffff, gain = 4) { tint.set(color); shape(0, p, radius, life, tint, gain); glint(p, radius, tint, 2, life); },
    pulse(p, radius = 2200) { const s = pulses[pi = (pi + 1) % 2]; s.m.position.copy(p); s.t = 0; s.R = radius; s.m.visible = true; for (let j = N(40); j--;) { _d.randomDirection(); const v = radius * rnd(1.5, 3); spark(p, _d.x * v, _d.y * v, _d.z * v, ICE, 2.4, 0, PT * rnd(.5, 1), 3, 1.2); } },
    mine: new Tracers(120, scene, U, 0x63bdf0, 0xe8f8ff, 5, 420), foe: new Tracers(640, scene, U, 0xff4a18, 0xffe0b8, 9, 340),
    beam(id, o) { if (!o) { beams.delete(id); return; } let b = beams.get(id); if (!b) { if (beams.size >= BN) return; b = { from: new THREE.Vector3(), to: new THREE.Vector3(), c: new THREE.Color(), hex: -1 }; beams.set(id, b); } b.from.copy(o.from); b.to.copy(o.to); b.w = o.width ?? 6; b.a = o.alpha ?? 1; const h = o.color ?? COL.ember; if (h !== b.hex) { b.c.set(h); b.hex = h; } },
    cloud(id, o) { let i = cid.indexOf(id); if (!o) { if (i >= 0) { cid[i] = null; ca[i] = 0; } return; } if (i < 0) { i = cid.indexOf(null); if (i < 0) return; cid[i] = id; } cl[i].set(o.p.x, o.p.y, o.p.z, o.r); ca[i] = o.alpha ?? 1; },
    wreckTrail(p, v) { spark(p, (v?.x || 0) * .25 + rnd(-14, 14), (v?.y || 0) * .25 + rnd(-14, 14), (v?.z || 0) * .25 + rnd(-14, 14), Math.random() < .3 ? HOT : EMB, 2.6, 0, rnd(.5, 1.1), rnd(3, 7), 1); },
    update(dt, camPos, vel) {
      T += dt; U.t.value = T; load *= Math.exp(-4 * dt); if (camPos) cam.copy(camPos); fast = vel ? vel.length() : 0; renderer.getDrawingBufferSize(size); U.px.value = 1 / (camera.projectionMatrix.elements[5] * size.y * .5);
      sparks.flush(T); shapes.flush(T); chunks.flush(T); this.mine.draw(); this.foe.draw();
      for (let i = glints.length - 1; i >= 0; i--) if ((glints[i].t += dt) >= glints[i].life) glints.splice(i, 1);
      let n = 0; const [P, E, C, W] = bA; for (const b of beams.values()) { P.setXYZ(n, b.from.x, b.from.y, b.from.z); E.setXYZ(n, b.to.x, b.to.y, b.to.z); C.setXYZ(n, b.c.r * 1.6, b.c.g * 1.6, b.c.b * 1.6); W.setXY(n, b.w, b.a); n++; } bg.instanceCount = n; beamMesh.visible = n > 0; if (n) for (const a of bA) a.needsUpdate = true;
      cloud.visible = false; for (let i = 0; i < CN; i++) { const on = ca[i] > .001, m = rims[i]; m.visible = on; if (on) { cloud.visible = true; m.position.set(cl[i].x, cl[i].y, cl[i].z); m.scale.setScalar(cl[i].w); m.material.uniforms.a.value = ca[i]; } }
      for (const s of pulses) { if (s.t >= 1) { s.m.visible = false; continue; } s.t = Math.min(1, s.t + dt / PT); s.m.material.uniforms.m.value = s.t; s.m.scale.setScalar(s.R * (.03 + .97 * (1 - (1 - s.t) ** 2.2))); }
      const v = vel ? vel.length() : 0, k = Math.min(1, v / 9000); dust.visible = DN > 0 && v > 60;
      if (camPos) { dU.o.value.copy(camPos); const w = x => ((x % BOX) + BOX) % BOX; dU.m.value.set(w(camPos.x), w(camPos.y), w(camPos.z)); }
      if (dust.visible) { dU.v.value.copy(vel).multiplyScalar(Math.min(.05, 330 / v)); dU.a.value = Math.min(1, v / 1500) * (.40 + .15 * k); }
      const Q = edgeU, ez = (u, to, up, dn) => { u.value += (to - u.value) * (1 - Math.exp(-dt * (to > u.value ? up : dn))); if (u.value < .002 && to === 0) u.value = 0; }; ez(Q.ch, calm ? chainT * .3 : chainT, 5, 2.2); ez(Q.en, calm ? entryT * .4 : entryT, 3.5, 2.5);
      edge.visible = Q.ch.value > .004 || Q.en.value > .004; if (edge.visible) { Q.asp.value = camera.aspect; let x = 0, y = 0; if (vel && v > 200) { _a.copy(vel).applyQuaternion(_q.copy(camera.quaternion).invert()); if (_a.z < 0) { const P0 = camera.projectionMatrix.elements; x = Math.max(-.35, Math.min(.35, -_a.x / _a.z * P0[0])); y = Math.max(-.35, Math.min(.35, -_a.y / _a.z * P0[5])); } } Q.c.value.lerp(_v2.set(x, y), Math.min(1, dt * 6)); }
      const sa = calm ? 0 : Math.max(0, Math.min(1, (v - 4200) / 4200)) ; sheetU.a.value = sa * (.22 + front); front *= Math.exp(-9 * dt); sheet.visible = sa > .01; if (sheet.visible && camPos) { _a.copy(vel).divideScalar(-v); sheet.position.copy(camPos); sheet.quaternion.setFromUnitVectors(_b.set(0, 0, 1), _a); }
    },
    reset() { for (const s of [sparks, shapes, chunks]) s.clear(); this.mine.clear(); this.foe.clear(); beams.clear(); cid.fill(null); ca.fill(0); pulses.forEach(s => { s.t = 1; }); glints.length = 0; T = load = front = chainT = entryT = edgeU.ch.value = edgeU.en.value = 0; edge.visible = false; }
  };
  for (const s of [sparks, shapes, chunks]) s.clear();
  return X;
}
