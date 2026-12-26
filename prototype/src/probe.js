// The droplet: one flawless mirror surface, no parts. It carries no light of its own; everything seen on it is a reflection, traced
// analytically (planet, atmosphere, ring, sun, nearby blasts), which stays razor sharp at any distance.
import * as THREE from 'three';
import { SUN, WORLD, calm } from './config.js';

const LEN = 7, RAD = 1.32, M = 1.55;
function dropGeometry(rings = 120, seg = 88) {
  // Teardrop curve: x = cos a, y = sin a * sin^M(a/2). Blunt end leads (-Z), the tail closes to a point (+Z).
  let top = 0; const f = a => Math.sin(a) * Math.pow(Math.sin(a / 2), M); for (let i = 0; i <= 400; i++) top = Math.max(top, f(i / 400 * Math.PI));
  const P = [], N = [], I = [], e = 1e-4, Z = a => Math.cos(a) * LEN / 2, R = a => Math.max(0, f(a)) / top * RAD;
  for (let i = 0; i <= rings; i++) {
    const k = i / rings, a = Math.PI * (1 - k), dz = Z(a - e) - Z(a + e), dr = R(Math.max(0, a - e)) - R(Math.min(Math.PI, a + e));
    let nr = dz, nz = -dr; const l = Math.hypot(nr, nz) || 1; nr /= l; nz /= l; if (i === 0) { nr = 0; nz = -1; } if (i === rings) { nr = 0; nz = 1; }
    for (let j = 0; j <= seg; j++) { const b = j / seg * Math.PI * 2, c = Math.cos(b), s = Math.sin(b); P.push(c * R(a), s * R(a), Z(a)); N.push(c * nr, s * nr, nz); }
  }
  for (let i = 0; i < rings; i++) for (let j = 0; j < seg; j++) { const a = i * (seg + 1) + j, b = a + seg + 1; I.push(a, a + 1, b, a + 1, b + 1, b); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setIndex(I); return g;
}
function noiseTex(n = 256) { // tiling fbm: r clouds, g continents, b fine
  const d = new Uint8Array(n * n * 4), lat = {}; let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const layer = f => lat[f] || (lat[f] = Float32Array.from({ length: f * f }, rnd));
  const val = (x, y, f) => { const L = layer(f), X = x * f, Y = y * f, i = Math.floor(X), j = Math.floor(Y); let u = X - i, v = Y - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); const g = (a, b) => L[(b % f) * f + a % f]; return (g(i, j) * (1 - u) + g(i + 1, j) * u) * (1 - v) + (g(i, j + 1) * (1 - u) + g(i + 1, j + 1) * u) * v; };
  const fbm = (x, y, f) => { let a = .5, o = 0; for (let i = 0; i < 5; i++) { o += a * val(x, y, f << i); a *= .5; } return o; };
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = (y * n + x) * 4, u = x / n, v = y / n; d[i] = fbm(u, v, 5) * 255; d[i + 1] = fbm(v, u, 3) * 255; d[i + 2] = val(u, v, 64) * 255; d[i + 3] = 255; }
  const t = new THREE.DataTexture(d, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}
const OUT = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n';
const GL = 4;

export function createProbe(ctx) {
  const { scene } = ctx, glints = ctx.glints || (ctx.glints = []);
  const U = { nz: { value: noiseTex() }, sun: { value: SUN }, t: { value: 0 }, boost: { value: 0 }, rip: { value: 9 }, glow: { value: 0 }, vd: { value: new THREE.Vector3(0, 0, -1) }, run: { value: 0 }, inn: { value: new THREE.Vector4(0, -1, 0, 0) }, lit: { value: 0 },
    gd: { value: Array.from({ length: GL }, () => new THREE.Vector3(0, 1, 0)) }, gc: { value: Array.from({ length: GL }, () => new THREE.Vector4()) } };
  const mat = new THREE.ShaderMaterial({ uniforms: U, vertexShader: `uniform float rip;varying vec3 w,n;varying float z;void main(){z=position.z;vec4 p=modelMatrix*vec4(position,1.);w=p.xyz;
float d=(position.z+3.5)-rip*9.;n=normalize(mat3(modelMatrix)*(normal+vec3(0.,0.,cos(d*7.)*exp(-d*d*1.6)*.35*exp(-rip*2.))));gl_Position=projectionMatrix*viewMatrix*p;}`,
  fragmentShader: `precision highp float;uniform sampler2D nz;uniform vec3 sun,vd;uniform float t,boost,glow,run,lit;uniform vec4 inn;uniform vec3 gd[${GL}];uniform vec4 gc[${GL}];varying vec3 w,n;varying float z;
const float PR=${WORLD.planetR.toFixed(1)};
vec4 tx(vec3 d,float s){vec3 a=abs(d);a/=a.x+a.y+a.z;return texture2D(nz,d.yz*s)*a.x+texture2D(nz,d.zx*s)*a.y+texture2D(nz,d.xy*s)*a.z;}
// Inside a planet: rock walls banded with light, darkness above, the core below
vec3 under(vec3 rd){float a=dot(rd,inn.xyz);vec4 k=tx(rd,.6);float band=smoothstep(.75,.95,sin(a/max(sqrt(1.-a*a),.05)*5.+t*2.)*.5+.5)*(1.-a*a);
 vec3 warm=mix(vec3(1.5,.52,.12),vec3(.75,1.05,1.7),lit);vec3 c=vec3(.03,.022,.02)*(.5+k.b)+warm*(smoothstep(-.7,1.,a)*.10+smoothstep(.62,.80,a)*(.35+.6*k.g)+band*.16*(1.-lit)+smoothstep(.12,.02,abs(k.g-.5))*.22);return c;}
vec3 env(vec3 ro,vec3 rd){if(inn.w>.5)return under(rd);float sd=dot(rd,sun);
 // Deep sky, simplified the way polished metal shows it: a dark field, one luminous galactic band, a wide sun halo
 float g0=dot(rd,vec3(.36,.80,-.48))+(tx(rd,.22).g-.5)*.10,bd=exp(-g0*g0*34.),be=smoothstep(-.015,.015,g0);float hi=smoothstep(0.,.95,g0);vec3 c=mix(vec3(.004,.006,.010)+vec3(.03,.045,.06)*smoothstep(-.35,-1.,g0),mix(vec3(.34,.37,.41),vec3(.035,.045,.06),sqrt(hi)),be);
 c+=mix(vec3(.30,.40,.50),vec3(.80,.84,.88),bd)*bd*(.18+.95*be);c+=vec3(1.,.88,.74)*(pow(max(sd,0.),5.)*.34+pow(max(sd,0.),90.)*2.2);
 float b=dot(ro,rd),q=dot(ro,ro)-1.,h=b*b-q,miss=sqrt(max(dot(ro,ro)-b*b,0.));float pt=1e6;
 if(h>0.&&-b-sqrt(h)>0.){pt=-b-sqrt(h);vec3 p=ro+rd*pt;float l=dot(p,sun),dl=smoothstep(-.1,.75,l);vec4 a=tx(p,1.3),k=tx(p+.37,2.6);float land=smoothstep(.5,.54,a.g);
  vec3 g=mix(mix(vec3(.012,.07,.13),vec3(.03,.20,.26),smoothstep(.35,.5,a.g)),mix(vec3(.16,.13,.08),vec3(.34,.27,.18),k.b),land);float cl=smoothstep(.5,.72,k.r);g=mix(g,vec3(.74,.8,.86),cl*.85);
  c=g*dl*2.1+vec3(.9,.35,.12)*g*smoothstep(.25,0.,abs(l))*.7;c+=vec3(1.,.55,.2)*land*smoothstep(.6,.8,k.b)*(1.-cl)*smoothstep(.08,-.15,l)*1.4;
  float f=pow(1.-max(dot(p,-rd),0.),3.);c+=vec3(.18,.52,.95)*f*smoothstep(-.3,.5,l)*1.9;}
 else if(b<0.){vec3 p=normalize(ro-rd*b);c+=vec3(.16,.5,.95)*exp(-(miss-1.)*24.)*smoothstep(-.35,.5,dot(p,sun))*1.5;}
 if(abs(rd.y)>1e-5){float k=-ro.y/rd.y;if(k>0.&&k<pt){vec3 p=ro+rd*k;float e=abs(length(p.xz)-${(WORLD.ringR / WORLD.planetR).toFixed(3)}),fw=max(fwidth(length(p.xz)),.003);float v=smoothstep(.012+fw,.012,e)*min(1.,.012/fw*1.5);c+=mix(vec3(.5,.52,.55),vec3(1.4,.75,.35),step(.6,fract(atan(p.x,p.z)*60.)))*v*.9*smoothstep(.16,.03,fw);}}
 if(pt>1e5)c+=vec3(1.,.93,.82)*(smoothstep(.9985,.9995,sd)*38.);
 for(int i=0;i<${GL};i++){float g=max(dot(rd,gd[i].xyz),0.);c+=gc[i].rgb*(pow(g,gc[i].w)*3.+pow(g,gc[i].w*.12)*.10);}
 if(run>.01){float a=dot(rd,vd),r=atan(dot(rd,normalize(cross(vd,vec3(.31,.9,.2)))),dot(rd,normalize(cross(cross(vd,vec3(.31,.9,.2)),vd))));
  float s=texture2D(nz,vec2(r*.95,a*.05-t*.9)).b;c+=vec3(.55,.8,1.)*smoothstep(.72,1.,s)*(1.-a*a)*run*(.35+boost*.9);}
 return c;}
void main(){vec3 N=normalize(n),V=normalize(w-cameraPosition);float nv=max(dot(N,-V),0.);vec3 r=reflect(V,N);vec3 c=env(w/PR,r);float F=pow(1.-nv,5.);
 c*=mix(vec3(.93,.96,1.),vec3(1.04),F);c+=vec3(.6,.82,1.)*F*(.05+glow*.5+boost*.12);gl_FragColor=vec4(c,1.);${OUT}}` });
  const obj = new THREE.Group(), body = new THREE.Mesh(dropGeometry(), mat); body.frustumCulled = false; obj.add(body); scene.add(obj);

  // Overdrive: a thin compressed sheet ahead of the nose, not a light on the hull
  const sheetM = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { a: { value: 0 }, t: U.t, nz: U.nz },
    vertexShader: 'varying vec3 q,n,e;void main(){q=position;n=normalize(normalMatrix*normal);vec4 p=modelViewMatrix*vec4(position,1.);e=normalize(-p.xyz);gl_Position=projectionMatrix*p;}',
    fragmentShader: `precision highp float;uniform float a,t;uniform sampler2D nz;varying vec3 q,n,e;void main(){float f=pow(1.-abs(dot(n,e)),3.);float s=texture2D(nz,vec2(atan(q.x,q.y)*.95,q.z*.03-t*1.7)).b;
gl_FragColor=vec4(vec3(.5,.82,1.)*f*(.35+s*1.1)*smoothstep(6.,-3.,q.z)*a,1.);${OUT}}` });
  const pr = []; for (let i = 0; i <= 26; i++) { const r = i / 26 * 3.6; pr.push(new THREE.Vector2(r, r * r * .8)); }
  const sheet = new THREE.Mesh(new THREE.LatheGeometry(pr, 56), sheetM); sheet.geometry.rotateX(Math.PI / 2).translate(0, 0, -4.3); sheet.frustumCulled = false; sheet.visible = false; obj.add(sheet);

  const d = new THREE.Vector3();
  return {
    obj, body, glow: 0,
    setChase(on) { obj.visible = !!on; },
    /** Reflect a shaft instead of open space. down: towards the core, or null outside. */
    inside(down, lit = 0) { U.inn.value.w = down ? 1 : 0; if (down) { U.inn.value.x = down.x; U.inn.value.y = down.y; U.inn.value.z = down.z; U.lit.value = lit; } },
    pulse() { U.rip.value = 0; },
    update(dt, s) {
      if (s.pos) obj.position.copy(s.pos); if (s.quat) obj.quaternion.copy(s.quat);
      U.t.value = (U.t.value + dt) % 1000; U.rip.value = Math.min(9, U.rip.value + dt); U.glow.value = this.glow;
      const v = s.vel ? s.vel.length() : 0; if (v > 1) U.vd.value.copy(s.vel).divideScalar(v);
      const k = 1 - Math.exp(-5 * dt); U.boost.value += ((s.boosting ? 1 : 0) - U.boost.value) * k; U.run.value += ((calm ? 0 : Math.min(1, v / 7000)) - U.run.value) * k;
      sheetM.uniforms.a.value = U.boost.value * .75; sheet.visible = U.boost.value > .02;
      // Blasts light up on the mirror. fx.js leaves them in ctx.glints: { p, r, c:Color, i, t, life }
      const best = U.gc.value; for (const g of best) g.set(0, 0, 0, 40);
      for (let i = glints.length - 1, n = 0; i >= 0 && n < GL; i--) { const g = glints[i], a = 1 - g.t / g.life; if (a <= 0) continue; d.copy(g.p).sub(obj.position); const L = Math.max(d.length(), 1), vis = Math.min(1, g.r * 9 / L); if (vis < .02) continue;
        U.gd.value[n].copy(d).divideScalar(L); const p = Math.min(1, vis) * a * a * g.i; best[n].set(g.c.r * p, g.c.g * p, g.c.b * p, Math.min(900, Math.max(6, 3 * (L / g.r) ** 2))); n++; }
    }
  };
}
