// Taken unchanged from Ceraphim's fleet.js: tables, hull geometry, shaders and the slot formula. Generated, do not edit.
// Sections: tables, geometry, shaders, state, slots, orders, steering, fire control, queries, drawing.
import * as THREE from 'three';
import { WORLD, SUN, COL, calm } from './config.js';
import { T as RULES } from './rules.js';

const TAU = Math.PI * 2, GOLD = 2.399963229728653, MAXF = 72;
const FLOOR = WORLD.planetR + 700, CLEAR = WORLD.shieldR + 2500;       // members stay above FLOOR, transits go around CLEAR
const TRANSIT = 1100, CEN_ACC = 260, AGILE = 620, ACC = 950;           // m/s, m/s2: what a formation and a member can do
const CHARGE = .8, WAVE = .55, VOLLEY = 3.4;                           // s: the tell, its travel through the ranks, time between volleys
// Three kinds. top, agile, acc: factors on the values above. r: hit radius, m. tight: spacing. share: part in volleys
const KIND = {
  dart: { id: 0, top: 1, agile: 1, acc: 1, r: 40, tight: 1, share: 1, lod: 1 },
  bulwark: { id: 1, top: .62, agile: .62, acc: .7, r: 72, tight: .8, share: .35, lod: .4, only: 'wall' },   // a slow wall of shields
  sapper: { id: 2, top: 1.1, agile: 1.25, acc: 1.3, r: 42, tight: 1.05, share: 0, lod: 1, only: 'swarm' }   // a living mine: never shoots, throws itself at you
};
const LUNGE = { from: 4600, speed: 1550, acc: 1700, max: 9 };          // m, m/s, m/s2, ships of one formation at a time
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, smooth = x => x * x * (3 - 2 * x), rnd = (a, b) => a + Math.random() * (b - a);
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

// Hex spiral: a wall fills from the middle outward and keeps crisp rows
const HEXN = 1024, hexX = new Float32Array(HEXN), hexY = new Float32Array(HEXN);
{
  const D = [[-1, 1], [-1, 0], [0, -1], [1, -1], [1, 0], [0, 1]]; let i = 1;
  for (let k = 1; i < HEXN; k++) { let q = k, r = 0; for (const [dq, dr] of D) for (let s = 0; s < k && i < HEXN; s++) { hexX[i] = q + r * .5; hexY[i++] = r * .8660254; q += dq; r += dr; } }
}

// ---------- Geometry: K 0 hull, 1 eye, 2 engine, 3 armour plate (hidden until deployed). piece: 0-2, what it breaks into ----------
function fuse(parts) {
  const P = [], N = [], C = [], K = [], c = new THREE.Color(), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), box = [0, 1, 2].map(() => new THREE.Box3()), id = [], v = V();
  for (const [g0, col, k, piece = 0, x = 0, y = 0, z = 0, a = 0, b = 0, d = 0] of parts) {
    const g = g0.index ? g0.toNonIndexed() : g0.clone(); g.applyMatrix4(m.compose(V(x, y, z), q.setFromEuler(e.set(a, b, d)), V(1, 1, 1))); g.computeVertexNormals(); c.set(col);
    P.push(...g.attributes.position.array); N.push(...g.attributes.normal.array); for (let i = 0; i < g.attributes.position.count; i++) { C.push(c.r, c.g, c.b); K.push(k); id.push(piece); box[piece].expandByPoint(v.fromBufferAttribute(g.attributes.position, i)); }
  }
  const mid = box.map(b => b.getCenter(V())), W = []; for (const i of id) W.push(mid[i].x, mid[i].y, mid[i].z, i);
  return [['position', new Float32Array(P), 3], ['normal', new Float32Array(N), 3], ['color', new Float32Array(C), 3], ['k', new Float32Array(K), 1], ['pc', new Float32Array(W), 4]];
}
// A swept blade, extruded in y. pts: [x, z]
function blade(pts, h) { const s = new THREE.Shape(); pts.forEach(([x, z], i) => i ? s.lineTo(x, z) : s.moveTo(x, z)); return new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: false }).rotateX(Math.PI / 2).translate(0, h / 2, 0); }
const Box = (x, y, z) => new THREE.BoxGeometry(x, y, z), Cyl = (a, b, h, n, open, t0, tl) => new THREE.CylinderGeometry(a, b, h, n, 1, open, t0, tl), HP = Math.PI / 2, PLATE = 0xc79a58;
const mirror = pts => pts.map(([x, z]) => [-x, z]).reverse(), both = f => [-1, 1].flatMap(f);
const { hullLight: LT, hullMid: MD, hullDark: DK, stripe: ST, ember: EM, gold: GD } = COL;
const tri = (a, b, c) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([...a, ...b, ...c], 3)); return g; };

// Dart: a forked blade
const WING = [[5, 14], [34, -12], [37, -30], [30, -27], [5, -20]], FORK = [[4, 8], [11, 10], [9.5, 42], [7.4, 40]];
const dartNear = () => fuse([
  [Cyl(3.2, 6.6, 26, 8), LT, 0, 0, 0, 0, 12, HP], [Cyl(6.8, 8.6, 21, 8), LT, 0, 1, 0, 0, -12, HP], [Cyl(8.6, 6, 13, 8), MD, 0, 1, 0, 0, -29, HP], [Cyl(9.3, 9.3, 1.6, 8), DK, 0, 1, 0, 0, -21.5, HP],
  [Box(6.4, 4, 13), DK, 0, 0, 0, 5.4, 6, .16], [Box(7, 5.5, 16), DK, 0, 1, 0, 7, -14], [Box(1.5, 13, 13), LT, 0, 1, 0, 13, -22, -.5], [Box(1.7, 3, 10), ST, 0, 1, 0, 18, -25, -.5], [Box(8, 3, 30), DK, 0, 1, 0, -7, -8],
  [blade(mirror(WING), 2.4), LT, 0, 1], [blade(WING, 2.4), LT, 0, 2], [blade(mirror(FORK), 3), MD, 0, 0], [blade(FORK, 3), MD, 0, 0],
  ...both(s => { const w = s < 0 ? 1 : 2; return [[Box(9, 2.9, 9), ST, 0, w, s * 24, 0, -16, 0, s * .75], [Box(3.2, 6.5, 21), DK, 0, w, s * 35.5, 0, -22], [Box(6, 5.5, 17), MD, 0, 1, s * 9.5, -1.5, -6, 0, s * .12], [Box(4.4, 3.6, .8), 0x0b0e10, 0, 1, s * 9.7, -1.5, 3], [Cyl(.8, 1.1, 24, 5), DK, 0, w, s * 17, -2.6, 8, HP], [Box(12, .9, 1.6), DK, 0, w, s * 20, 1.5, -20, 0, s * .1],
    [Cyl(2.2, 1.6, 4, 6), DK, 0, w, s * 35.5, 0, -33, HP], [Box(3, 3, 1), GD, 2, w, s * 35.5, 0, -35.4]]; }),
  [new THREE.OctahedronGeometry(3.6, 1), EM, 1, 0, 0, 0, 26], [Box(8, 1.2, 1.6), EM, 1, 0, 0, 5.8, 13], [Cyl(6.2, 5.2, 4, 10, true), DK, 0, 1, 0, 0, -36.5, HP], [Cyl(4.8, 4.8, 1, 10), GD, 2, 1, 0, 0, -36, HP],
  [Box(17, 2, 22), PLATE, 3, 0, 0, 14, 12, .5], [Box(17, 2, 22), PLATE, 3, 0, 0, -14, 12, -.5], [Box(2, 15, 24), PLATE, 3, 2, 16, 0, 14, 0, -.34], [Box(2, 15, 24), PLATE, 3, 1, -16, 0, 14, 0, .34]]);
function dartMid() {
  const W = [[4, 0, 14], [37, 0, -28], [4, 0, -20]], w2 = W.map(([x, y, z]) => [-x, y, z]);
  return fuse([[new THREE.ConeGeometry(8, 34, 4, 1, true), LT, 0, 0, 0, 0, 21, HP], [Cyl(8, 9, 36, 4, true), LT, 0, 1, 0, 0, -14, HP], [new THREE.CircleGeometry(8, 4), GD, 2, 1, 0, 0, -32, 0, Math.PI],
    [tri(...W), LT, 0, 2, 0, 1], [tri(W[0], W[2], W[1]), MD, 0, 2, 0, -1], [tri(w2[0], w2[2], w2[1]), LT, 0, 1, 0, 1], [tri(...w2), MD, 0, 1, 0, -1], [new THREE.OctahedronGeometry(4.5, 0), EM, 1, 0, 0, 0, 25], [Box(34, 26, 3), PLATE, 3, 0, 0, 0, 40]]);
}
// Bulwark: a hexagonal shield with a tug behind it. The shield splits in three
const PALE = 0xcdb787, PALED = 0x8c7a55, third = i => [0, i * TAU / 3, TAU / 3];
const bulNear = () => fuse([
  ...[0, 1, 2].flatMap(i => { const [, t, l] = third(i); return [[Cyl(58, 66, 7, 2, false, t, l), PALE, 0, i, 0, 0, 34, HP], [Cyl(36, 47, 5, 2, false, t, l), PALED, 0, i, 0, 0, 40, HP], [Cyl(20, 27, 4, 2, false, t, l), PALE, 0, i, 0, 0, 44.4, HP], [Cyl(69, 69, 2.4, 2, true, t, l), DK, 0, i, 0, 0, 32, HP]]; }),
  ...Array.from({ length: 6 }, (_, i) => { const a = i / 6 * TAU, x = Math.sin(a), y = -Math.cos(a), w = i >> 1; return [[Box(5, 5, 8), GD, 1, w, x * 61, y * 61, 36], [Box(4, 52, 5), DK, 0, w, x * 33, y * 33, 27, 0, 0, a], [Box(3, 3, 34), MD, 0, w, x * 24, y * 24, 10, 0, 0, a]]; }).flat(),
  [Cyl(7, 7, 2, 6), GD, 1, 0, 0, 0, 46.6, HP], [Box(26, 22, 58), MD, 0, 0, 0, 0, 0], [Box(34, 12, 40), DK, 0, 0, 0, 0, -8], [Box(14, 34, 30), LT, 0, 0, 0, 0, -10], [Box(27, 4, 12), ST, 0, 0, 0, 9.6, 8],
  ...both(s => [[Box(12, 12, 38), LT, 0, s < 0 ? 1 : 2, s * 27, 0, -18], [Cyl(6.8, 5.6, 6, 8, true), DK, 0, s < 0 ? 1 : 2, s * 27, 0, -39, HP], [Cyl(5.4, 5.4, 1, 8), GD, 2, s < 0 ? 1 : 2, s * 27, 0, -38, HP]]),
  [Cyl(8, 6.5, 6, 8, true), DK, 0, 0, 0, 0, -31, HP], [Cyl(6.2, 6.2, 1, 8), GD, 2, 0, 0, 0, -30, HP],
  ...[0, 1, 2].map(i => [Cyl(50, 52, 4, 2, false, third(i)[1] + TAU / 12, TAU / 3), PLATE, 3, i, 0, 0, 54, HP])]);
const bulMid = () => fuse([...[0, 1, 2].map(i => [Cyl(46, 66, 10, 2, false, third(i)[1], TAU / 3), PALE, 0, i, 0, 0, 36, HP]), [Cyl(11, 11, 3, 6), GD, 1, 0, 0, 0, 42, HP], [Box(60, 14, 60), MD, 0, 0, 0, 0, 0], [Box(62, 9, 1), GD, 2, 0, 0, 0, -31.5], [Cyl(40, 40, 3, 6), PLATE, 3, 0, 0, 0, 52, HP]]);
// Sapper: a burning core in a cage of spikes
const SP = 0x4a3230, SPD = 0x241a1c, spikes = n => Array.from({ length: n }, (_, i) => { const y = 1 - 2 * (i + .5) / n, q = Math.sqrt(1 - y * y), a = i * GOLD; return V(Math.cos(a) * q, y, Math.sin(a) * q); });
const spike = (d, r0, r1, w, n) => { const g = new THREE.ConeGeometry(w, r1 - r0, n, 1, true); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d)); return g.translate(d.x * (r0 + r1) / 2, d.y * (r0 + r1) / 2, d.z * (r0 + r1) / 2); };
const part = d => d.z > .25 ? 0 : d.x < 0 ? 1 : 2;
const sapNear = () => fuse([[new THREE.IcosahedronGeometry(12.5, 1), EM, 1, 0], ...spikes(18).flatMap((d, i) => [[spike(d, 18, i % 3 ? 37 : 50, 2.7, 5), i % 3 ? SP : DK, 0, part(d)], [Box(5, 5, 5).translate(d.x * 19, d.y * 19, d.z * 19), SPD, 0, part(d)]]),
  [new THREE.TorusGeometry(20, 1.7, 5, 18), SP, 0, 0], [new THREE.TorusGeometry(20, 1.7, 5, 18), SP, 0, 1, 0, 0, 0, HP], [new THREE.TorusGeometry(20, 1.7, 5, 18), SPD, 0, 2, 0, 0, 0, 0, HP], [Cyl(5, 7, 10, 8, true), DK, 0, 1, 0, 0, -25, HP], [Cyl(4.6, 4.6, 1, 8), EM, 2, 1, 0, 0, -27, HP],
  ...spikes(6).map(d => [Box(20, 20, 3).lookAt(d).translate(d.x * 29, d.y * 29, d.z * 29), PLATE, 3, part(d)])]);
const sapMid = () => fuse([[new THREE.OctahedronGeometry(14, 0), EM, 1, 0], ...spikes(9).map((d, i) => [spike(d, 10, i % 3 ? 38 : 50, 5, 3), SP, 0, part(d)]), [Box(26, 26, 3), PLATE, 3, 0, 0, 0, 30]]);

// ---------- Shaders ----------
const BASIS = `attribute vec3 iPos,iDir,iUp;attribute vec4 iS;
mat3 basis(){vec3 z=normalize(iDir),x=normalize(cross(iUp,z)+vec3(1e-5,0.,0.)),y=cross(z,x);return mat3(x,y,z);}
float lit(vec3 p,vec3 s){float b=dot(p,s);return b>0.?1.:smoothstep(${WORLD.planetR}.*.985,${WORLD.planetR}.*1.02,length(p-s*b));}`;
const KINDS = `float kindOf(float z){return floor(z*.5+.0005);}
vec3 lampOf(float kd,float sub){vec3 c=kd<.5?vec3(1.7,.42,.1):kd<1.5?vec3(1.7,1.25,.58):vec3(2.3,.1,.05);return mix(c,vec3(.5,1.4,2.),sub);}
float beat(float t,float seed){float p=.5+.5*sin(t*7.+seed*1.6);return ${calm ? '.75+.25*p' : 'p*p*p'};}`;
const HULL_V = `${BASIS}${KINDS}
attribute vec3 color;attribute float k;attribute vec4 pc;uniform float t,plated;uniform vec3 sun;varying vec3 vN,vC,vW,vO,vM;varying vec4 vS;varying float vK,vL,vD;
mat3 spin(vec3 a,float x){float c=cos(x),s=sin(x),o=1.-c;return mat3(o*a.x*a.x+c,o*a.x*a.y+a.z*s,o*a.x*a.z-a.y*s,o*a.x*a.y-a.z*s,o*a.y*a.y+c,o*a.y*a.z+a.x*s,o*a.x*a.z+a.y*s,o*a.y*a.z-a.x*s,o*a.z*a.z+c);}
void main(){mat3 B=basis();vec3 p=position,n=normal;float seed=fract(iS.w),kd=kindOf(iS.z);vO=position;vM=normal;
 if(k>2.5)p*=plated*step(4.,iS.w);
 if(iS.y>0.){ // three pieces, each with its own way to go; the torn edges glow
  float a=iS.y*3.8,s2=fract(seed*17.3+pc.w*.37);vec3 ax=normalize(vec3(sin(seed*40.+pc.w*2.),cos(seed*71.+pc.w*3.),sin(seed*97.+pc.w)));
  vec3 out3=normalize(pc.xyz+vec3(sin(seed*31.+pc.w*2.1),cos(seed*53.+pc.w*4.2),sin(seed*13.+pc.w*1.3))*9.+1e-3);mat3 r=spin(ax,a*(1.2+s2*4.5));
  p=r*(p-pc.xyz)*(1.-smoothstep(.8,1.,iS.y))+pc.xyz+out3*a*(26.+s2*60.);n=r*n;if(kd>1.5&&k>.5&&k<1.5)p*=0.;}
 if(k>.5&&k<1.5)p+=normal*(iS.x*4.+(kd>1.5?beat(t,seed)*3.5:0.));
 p*=mod(iS.w,4.)>=2.?(kd<.5?1.75:1.4):1.12;
 vec3 w=B*p+iPos;vN=B*n;vC=color;vK=k;vS=vec4(iS.xy,iS.z-2.*kd,seed);vD=kd;vW=w;vL=lit(iPos,sun);gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`;
const HULL_F = `${KINDS}uniform float t,coated;uniform vec3 sun;varying vec3 vN,vC,vW,vO,vM;varying vec4 vS;varying float vK,vL,vD;
float h2(vec2 p){p=fract(p*vec2(.1031,.1130)+.17);p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x*43.);}
void main(){vec3 n=normalize(vN),e=normalize(cameraPosition-vW);if(!gl_FrontFacing)n=-n;
 vec3 lamp=lampOf(vD,vS.z),toP=normalize(-vW),alb=mix(vC,vec3(.13,.24,.46),coated*.75);alb=mix(alb,vec3(.42,.62,.72),vS.z*.7);
 // panel lines and plate tones in object space; they dissolve before they can shimmer
 vec3 m=abs(vM);vec2 uv=(m.x>m.y&&m.x>m.z?vO.zy:m.y>m.z?vO.zx:vO.xy*vec2(.8,.4))/vec2(15.,6.5)+vS.w*7.;uv.x+=h2(vec2(floor(uv.y),3.))*5.;vec2 fw=fwidth(uv)+1e-4;float fine=1.-smoothstep(.12,.45,max(fw.x,fw.y));
 float gloss=.5,seam=0.,cell=0.;if(fine>0.){vec2 g=min(fract(uv),1.-fract(uv))/fw;seam=(1.-smoothstep(.3,1.3,min(g.x,g.y)))*fine;float c=h2(floor(uv));alb*=1.+(c-.5)*.24*fine;gloss=mix(.5,fract(c*7.3),fine);cell=step(.86,fract(c*13.7));}
 alb*=1.-seam*.4;
 float d=max(dot(n,sun),0.),ndh=max(dot(n,normalize(sun+e)),0.),sp=pow(ndh,mix(24.,90.,gloss))*mix(.7,1.7,gloss),f=pow(1.-max(dot(n,e),0.),4.);
 vec3 r=reflect(-e,n);float pl=smoothstep(.35,.85,dot(r,toP)),day=.25+.75*smoothstep(-.2,.4,dot(-toP,sun)); // the world below, mirrored in the hull
 vec3 c=alb*(d*1.85*vL*vec3(1.,.93,.84)+vec3(.035,.045,.062)+vec3(.06,.17,.24)*max(dot(n,toP),0.)*day);
 c+=sp*vL*(1.-seam)*mix(vec3(1.3,1.15,.95),vec3(.6,1.2,2.6),coated);c+=pl*day*vec3(.05,.13,.18)*(.35+gloss*.5+f*2.);c+=f*vL*mix(vec3(.2,.24,.28),vec3(.1,.45,1.2),coated);
 float live=1.-step(1e-4,vS.y);c+=alb*lamp*live*(smoothstep(-16.,-42.,vO.z)*.5+vS.x*vS.x*.6*smoothstep(-10.,34.,vO.z)); // engine and eye light on its own skin
 if(vD>1.5)c+=lamp*live*(.12+.5*beat(t,vS.w))*alb*smoothstep(46.,12.,length(vO))*3.;
 if(vK>.5&&vK<1.5)c=(vD>1.5?lamp*(.5+1.5*beat(t,vS.w)+vS.x*vS.x*4.):lamp*(1.+vS.x*vS.x*9.))*live;else if(vK>1.5&&vK<2.5)c=(lamp*1.5+.35)*live;
 if(live<.5){float h=1.-vS.y;h*=h;float r0=vD>.5&&vD<1.5?.045:.1,hot=exp(-length(vO)*r0)*.8;hot+=seam*.3+cell*fine*.3; // charred, with glowing tears and seams
  c=c*(.22+.3*h)+vec3(5.,1.15,.18)*hot*h*(.8+.2*sin(t*23.+vS.w*60.));}
 gl_FragColor=vec4(c,1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`;
// One glint per ship, never smaller than a pixel or two. Dart: an amber point. Bulwark: a pale gold bar. Sapper: a red heartbeat
const LIGHT_V = `${BASIS}${KINDS}
attribute vec2 q;uniform float px,t;varying vec2 u;varying vec3 vC;
void main(){float kd=kindOf(iS.z),sub=iS.z-2.*kd,seed=fract(iS.w),lead=step(2.,mod(iS.w,4.)),dead=iS.y,ch=iS.x*iS.x,bar=kd>.5&&kd<1.5?1.:0.;vec3 z=normalize(iDir);u=q;
 vec4 g=viewMatrix*vec4(kd>1.5?iPos:iPos+z*(iS.x>.02?31.:-39.*(1.+lead*.7)),1.);float pix=max(1.,-g.z)*px;vec3 col=lampOf(kd,sub);float b=beat(t,seed);
 float w=kd>1.5?15.+20.*b+ch*12.:bar>.5?15.+ch*20.:11.+ch*36.;w+=lead*8.;float mn=pix*(kd>1.5?1.7+1.9*b:1.8+bar*.3)+pix*(lead*1.1+ch*2.4);float s=max(w,mn),hold=clamp(w/mn,0.,1.);
 if(dead>0.){s=max(26.*(1.-dead),pix*1.8);g=viewMatrix*vec4(iPos,1.);vC=vec3(3.,.95,.22)*(1.-dead)*(1.-dead)*(.8+.2*sin(t*30.+seed*50.));bar=0.;}
 else{vC=col*mix(.42,.95,hold)*(1.+lead*.5);if(kd>1.5)vC*=.45+1.3*b;vC+=mix(vec3(3.6,.75,.18),vec3(.5,1.8,3.),sub)*ch*(kd>.5?.5:1.);}
 vec2 o=q*s;if(bar>.5){vec2 x=(viewMatrix*vec4(basis()[0],0.)).xy;float l=length(x);x=l>.05?x/l:vec2(1.,0.);o=x*q.x*s*3.4+vec2(-x.y,x.x)*q.y*s*.75;}
 g.xy+=o;gl_Position=projectionMatrix*g;}`;
const LIGHT_F = `varying vec2 u;varying vec3 vC;
void main(){float a=max(0.,1.-length(u));gl_FragColor=vec4(vC*a*a*(1.+2.*a*a),1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`;
// Engine ribbon: a curve through where the ship is, was, and was before that. iDir and iUp carry the two older points
const RIB_V = `${BASIS}${KINDS}
attribute vec2 q;uniform float px,t;varying vec2 u;varying vec3 vC;
vec3 at(float s){return iPos*(2.*s*s-3.*s+1.)+iDir*(4.*s-4.*s*s)+iUp*(2.*s*s-s);}
void main(){float kd=kindOf(iS.z),sub=iS.z-2.*kd,seed=fract(iS.w),lead=step(2.,mod(iS.w,4.)),dead=iS.y,s=q.y;float len=length(iPos-iUp);u=q;
 float s0=min(.6,42./max(len,1.))*step(0.,-dead);s=s0+(1.-s0)*s;vec3 a=at(s),b=at(s+.04);
 if(kd>1.5)a+=normalize(cross(iPos-iUp,vec3(.3,1.,.2))+1e-3)*sin(s*15.-t*8.+seed*40.)*s*22.;
 vec4 c=viewMatrix*vec4(a,1.),d=viewMatrix*vec4(b,1.);vec2 v=d.xy/max(1.,-d.z)-c.xy/max(1.,-c.z);float l=length(v);v=l>1e-7?v/l:vec2(1.,0.);
 float w=(kd<.5?6.5:kd<1.5?12.:5.)*(1.+lead*.7)*(1.-.75*s),ww=max(w,-c.z*px*.8);c.xy+=vec2(-v.y,v.x)*q.x*ww;
 vC=(dead>0.?vec3(1.7,.5,.12)*(1.-dead):lampOf(kd,sub)*.46)*pow(clamp(w/ww,0.,1.),.4)*smoothstep(50.,420.,len)*smoothstep(80.,900.,-c.z)*(1.-s)*(1.-s*.55);gl_Position=projectionMatrix*c;}`;
const RIB_F = `varying vec2 u;varying vec3 vC;void main(){float x=1.-abs(u.x);gl_FragColor=vec4(vC*x*x,1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`;

let sx = 0, sy = 0, sz = 0;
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
export const slot = (shape, i, n, R, sd, T, out) => { slotAt(shape, i, n, R, sd, T); return out.set(sx, sy, sz); };
export { KIND, hexX, hexY, dartNear, dartMid, bulNear, bulMid, sapNear, sapMid, HULL_V, HULL_F, LIGHT_V, LIGHT_F, RIB_V, RIB_F, BASIS };