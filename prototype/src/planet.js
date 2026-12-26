// Hespera: sky, globe, atmosphere, planetary shield and the breakup finale.
// All noise is baked once into two cube maps (surface colour + cities; clouds, plates, fractures), then only sampled.
import * as THREE from 'three';
import { WORLD, SUN, LAYOUT, calm } from './config.js';

const R = WORLD.planetR, SR = WORLD.shieldR;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smooth = (a, b, v) => { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); };
const OUT = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n';
export const BREAKUP = { crack: 3, split: 10, core: 16, end: 40 };

// Seeded, so the world is the same authored planet every time
let seed = 20731;
const rand = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
const randDir = o => { const z = rand() * 2 - 1, a = rand() * 6.2831853, r = Math.sqrt(1 - z * z); return o.set(r * Math.cos(a), z, r * Math.sin(a)); };

const PLATES = 64;
const plateSeeds = (() => { // best-candidate sampling: uneven but never clumped
  const s = [], c = V();
  for (let i = 0; i < PLATES; i++) { let best = null, bd = -1; for (let k = 0; k < 2; k++) { randDir(c); let d = 9; for (const o of s) d = Math.min(d, o.distanceTo(c)); if (d > bd) { bd = d; best = c.clone(); } } s.push(best); }
  return s;
})();
// The same warp exists in GLSL below: the glowing cracks and the pieces that later separate must agree
function warp(d, o) {
  return o.set(d.x + .07 * Math.sin(d.y * 7 + 1.3) + .035 * Math.sin(d.z * 17 + d.y * 5) + .016 * Math.sin(d.y * 41 + d.x * 13),
    d.y + .07 * Math.sin(d.z * 6 + 2.1) + .035 * Math.sin(d.x * 19 + d.z * 4) + .016 * Math.sin(d.z * 37 + d.y * 11),
    d.z + .07 * Math.sin(d.x * 8 + .4) + .035 * Math.sin(d.y * 15 + d.x * 6) + .016 * Math.sin(d.x * 43 + d.z * 17));
}

const NOISE = `
float h1(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
vec3 h3(vec3 p){return fract(sin(vec3(dot(p,vec3(127.1,311.7,74.7)),dot(p,vec3(269.5,183.3,246.1)),dot(p,vec3(113.5,271.9,124.6))))*43758.5453);}
float n3(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
return mix(mix(mix(h1(i),h1(i+vec3(1,0,0)),f.x),mix(h1(i+vec3(0,1,0)),h1(i+vec3(1,1,0)),f.x),f.y),mix(mix(h1(i+vec3(0,0,1)),h1(i+vec3(1,0,1)),f.x),mix(h1(i+vec3(0,1,1)),h1(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm(vec3 p,int o){float a=.5,s=0.;for(int i=0;i<8;i++){if(i>=o)break;s+=a*n3(p);p=p*2.03+7.1;a*=.5;}return s;}
float ridge(vec3 p,int o){float a=.5,s=0.;for(int i=0;i<8;i++){if(i>=o)break;s+=a*(1.-abs(n3(p)*2.-1.));p=p*2.07+3.7;a*=.5;}return s;}
vec2 cell(vec3 x){vec3 i=floor(x),f=fract(x);float a=9.,b=9.;for(int z=-1;z<=1;z++)for(int y=-1;y<=1;y++)for(int q=-1;q<=1;q++){vec3 g=vec3(float(q),float(y),float(z));vec3 r=g+h3(i+g)-f;float d=dot(r,r);if(d<a){b=a;a=d;}else if(d<b)b=d;}return sqrt(vec2(a,b));}`;

const QUADV = 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}';
function baker(renderer) {
  const s = new THREE.Scene(), cam = new THREE.Camera(), q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); q.frustumCulled = false; s.add(q);
  const run = (rt, mat, face) => { q.material = mat; const old = renderer.getRenderTarget(), x = renderer.xr.enabled; renderer.xr.enabled = false; renderer.setRenderTarget(rt, face); renderer.render(s, cam); renderer.setRenderTarget(old); renderer.xr.enabled = x; };
  const mat = (body, uniforms = {}) => new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms, vertexShader: QUADV, fragmentShader: `precision highp float;varying vec2 u;uniform int face;${NOISE}${body}` });
  return {
    flat(w, h, body, o = {}) {
      const rt = new THREE.WebGLRenderTarget(w, h, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, depthBuffer: false, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, ...o });
      const m = mat(body); run(rt, m); m.dispose(); return rt.texture;
    },
    cube(size, body, uniforms) {
      const rt = new THREE.WebGLCubeRenderTarget(size, { generateMipmaps: false, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false });
      const m = mat(`vec3 dirOf(){vec2 p=u*2.-1.;vec3 d=face==0?vec3(1.,-p.y,-p.x):face==1?vec3(-1.,-p.y,p.x):face==2?vec3(p.x,1.,p.y):face==3?vec3(p.x,-1.,-p.y):face==4?vec3(p.x,-p.y,1.):vec3(-p.x,-p.y,-1.);return normalize(d);}${body}`, { ...uniforms, face: { value: 0 } });
      for (let f = 0; f < 6; f++) { m.uniforms.face.value = f; rt.texture.generateMipmaps = f === 5; run(rt, m, f); }
      m.dispose(); return rt.texture;
    },
    done() { q.geometry.dispose(); }
  };
}

export function createPlanet(ctx) {
  const { scene, camera, renderer, q: Q } = ctx, hi = Q.planetTex >= 2048;
  const group = new THREE.Group(); scene.add(group);
  const B = baker(renderer), size = hi ? 1024 : 512;

  // ---------- Bakes ----------
  // Land is pulled up around the core taps, so they always stand on a continent with cities
  const TERRAIN = `uniform vec3 tap[3];
  float elev(vec3 d){vec3 w=vec3(fbm(d*1.7+3.,4),fbm(d*1.7+11.,4),fbm(d*1.7+23.,4))-.5;float e=fbm(d*1.9+w*1.5+5.2,7);
    for(int i=0;i<3;i++){float a=dot(d,tap[i]);e+=.12*smoothstep(.93,.995,a);}return e+.018;}
  float relief(vec3 d,float e){float l=smoothstep(.5,.62,e);return e*1.4+l*ridge(d*9.+e*2.,6)*.42+l*fbm(d*46.,4)*.07;}`;
  const tapU = { tap: { value: LAYOUT.taps.map(t => t.at.clone().normalize()) } };
  const surfT = B.cube(size, `uniform vec3 sun;${TERRAIN}
  void main(){vec3 d=dirOf();float e=elev(d);float land=smoothstep(.505,.517,e);
    vec3 t1=normalize(cross(d,vec3(.13,.97,.2))),t2=cross(d,t1);float k=.0035,r0=relief(d,e);
    float gx=relief(normalize(d+t1*k),elev(normalize(d+t1*k)))-r0,gy=relief(normalize(d+t2*k),elev(normalize(d+t2*k)))-r0;
    vec3 nb=normalize(d-(t1*gx+t2*gy)/k*.055*land);
    float m=ridge(d*9.+e*2.,6),dry=fbm(d*3.1+17.,5),fine=fbm(d*60.,4),lat=abs(d.y);
    vec3 deep=vec3(.004,.030,.062),shelf=vec3(.014,.150,.185);
    vec3 sea=mix(deep,shelf,pow(smoothstep(.36,.51,e),2.2));sea+=vec3(.01,.035,.035)*smoothstep(.55,.8,fbm(d*7.+e*3.,5));
    vec3 desert=mix(vec3(.34,.17,.075),vec3(.50,.32,.17),fine),green=mix(vec3(.030,.075,.035),vec3(.085,.12,.045),fine),rock=mix(vec3(.10,.075,.065),vec3(.24,.19,.16),fine);
    vec3 g=mix(green,desert,smoothstep(.40,.60,dry+(.32-abs(lat-.32))*.45));g=mix(g,rock,smoothstep(.60,.78,m+e*.35-.1));
    g=mix(g,vec3(.44,.40,.28),smoothstep(.535,.512,e)*.6);
    vec3 c=mix(sea,g,land);
    float ice=smoothstep(.80,.88,lat+fbm(d*6.,5)*.16-.05);float snow=land*smoothstep(.84,.97,m+lat*.35-.06);
    c=mix(c,vec3(.72,.80,.86)*(.75+.35*fine),max(ice,snow));
    float rel=dot(nb,sun)-dot(d,sun);c*=clamp(1.+rel*2.6,.25,2.2);
    float pop=smoothstep(.34,.60,fbm(d*5.+31.,4)*1.15);for(int i=0;i<3;i++)pop=max(pop,smoothstep(.965,.996,dot(d,tap[i]))*1.1);
    vec2 w1=cell(d*15.+fbm(d*20.,3)*.6),w2=cell(d*48.);float road=smoothstep(.06,.0,w1.y-w1.x)*.55,street=smoothstep(.12,.0,w2.y-w2.x)*.5;
    float town=smoothstep(.34,.02,w1.x)*smoothstep(.35,.75,n3(d*160.))*1.1;
    float coast=smoothstep(.57,.515,e)*.9;
    float city=land*(1.-max(ice,snow))*clamp(pop*(town+road*(.4+n3(d*210.))+street*n3(d*130.)*.8)+pop*coast*n3(d*180.)*.8,0.,1.);
    gl_FragColor=vec4(sqrt(clamp(c,0.,1.)),city);}`, { ...tapU, sun: { value: SUN } });
  // r clouds, g water, b distance to a plate boundary, a fine fractures
  const auxT = B.cube(size, `uniform vec3 seeds[${PLATES}];${TERRAIN}
  vec3 warp(vec3 d){return d+.07*sin(vec3(d.y*7.+1.3,d.z*6.+2.1,d.x*8.+.4))+.035*sin(vec3(d.z*17.+d.y*5.,d.x*19.+d.z*4.,d.y*15.+d.x*6.))+.016*sin(vec3(d.y*41.+d.x*13.,d.z*37.+d.y*11.,d.x*43.+d.z*17.));}
  void main(){vec3 d=dirOf();float e=elev(d);
    vec3 s=d*vec3(2.1,3.4,2.1);vec3 cw=vec3(fbm(s+1.,5),fbm(s+9.,5),fbm(s+19.,5))-.5;float c=fbm(d*vec3(3.,4.6,3.)+cw*2.6,7);
    float band=.06*sin(d.y*9.+cw.x*3.);float cl=smoothstep(.52,.84,c+band+(ridge(d*17.+cw*6.,5)-.62)*.42)*(.30+1.25*fbm(d*38.+cw*7.,5));
    for(int i=0;i<4;i++){vec3 a=normalize(vec3(sin(float(i)*2.4+.6),i<2?.42:-.38,cos(float(i)*2.4+.6)));float r=acos(clamp(dot(d,a),-1.,1.))/.21;vec3 x=normalize(cross(a,vec3(0,1,0))),y=cross(a,x);float th=atan(dot(d,y),dot(d,x));
      float arm=.5+.5*cos(th*2.+log(r+.03)*5.2*(i<2?1.:-1.)+fbm(d*18.,4)*3.);float st=smoothstep(1.,.25,r)*smoothstep(.03,.075,r)*mix(1.,arm,smoothstep(.12,.6,r));cl=max(cl*smoothstep(.3,1.1,r),st*(.65+.5*fbm(d*40.,4)));}
    vec3 w=warp(d);float a=9.,b=9.;for(int i=0;i<${PLATES};i++){float q=distance(w,seeds[i]);if(q<a){b=a;a=q;}else if(q<b)b=q;}
    float edge=clamp((b-a+(fbm(d*50.,4)-.5)*.03)*4.,0.,1.);
    vec2 f1=cell(d*9.+cw*1.5),f2=cell(d*26.+cw*2.);float fine=max(smoothstep(.10,.0,f1.y-f1.x),smoothstep(.13,.0,f2.y-f2.x)*.6);
    gl_FragColor=vec4(clamp(cl,0.,1.),1.-smoothstep(.505,.517,e),edge,fine);}`, { ...tapU, seeds: { value: plateSeeds } });
  const detT = B.flat(256, 256, `float ph(vec2 i,float p){i=mod(i,p);return h1(vec3(i,p*.37));}float pn(vec2 x,float p){vec2 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(ph(i,p),ph(i+vec2(1,0),p),f.x),mix(ph(i+vec2(0,1),p),ph(i+vec2(1,1),p),f.x),f.y);}
    float pf(vec2 x,float p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*pn(x*p,p);p*=2.;a*=.5;}return s;}
    void main(){float a=pf(u,6.),b=1.-abs(pf(u+.37,8.)*2.-1.),c=pf(u+vec2(a,b)*.12,16.);gl_FragColor=vec4(a,b,c,1.);}`);
  const skyT = B.flat(hi ? 2048 : 1024, hi ? 1024 : 512, `void main(){float a=u.x*6.2831853,b=(1.-u.y)*3.1415927;vec3 d=vec3(-cos(a)*sin(b),cos(b),sin(a)*sin(b));
    vec3 ax=normalize(vec3(.35,.80,-.48));vec3 w=vec3(fbm(d*2.5,5),fbm(d*2.5+7.,5),fbm(d*2.5+13.,5))-.5;float h=dot(normalize(d+w*.22),ax);
    float band=exp(-h*h*26.),wide=exp(-h*h*5.);float dust=smoothstep(.40,.74,fbm(d*4.4+w*2.2+3.,7));float core=pow(max(dot(d,normalize(vec3(-.72,.42,-.55)-ax*dot(vec3(-.72,.42,-.55),ax))),0.),3.);
    vec3 c=vec3(.0011,.0018,.0030)+wide*vec3(.0024,.0045,.0074);c+=band*(1.-dust*.88)*mix(vec3(.018,.028,.042),vec3(.075,.052,.036),core)*(.55+core*1.1);
    c+=band*pow(n3(d*420.),14.)*(1.-dust)*.22*vec3(.9,.95,1.);float neb=smoothstep(.52,.86,fbm(d*2.1+w*2.8+31.,6));c+=neb*vec3(.0030,.0125,.0165)*(1.-band*.6)+neb*neb*wide*vec3(.026,.009,.006);
    gl_FragColor=vec4(c,1.);}`, { type: THREE.HalfFloatType });
  const puffT = B.flat(256, 256, `void main(){vec2 p=u*2.-1.;float r=length(p);float f=fbm(vec3(p*2.1,4.)+fbm(vec3(p*3.,9.),5)*1.3,6);float a=smoothstep(1.,.15,r)*smoothstep(.28,.72,f+.30*(1.-r));gl_FragColor=vec4(vec3(f),a);}`);
  B.done();

  // ---------- Shared state ----------
  const U = {
    surf: { value: surfT }, aux: { value: auxT }, det: { value: detT }, sun: { value: SUN }, t: { value: 0 }, bt: { value: -1 },
    ed: { value: V(0, 0, 1) }, xd: { value: V(0, 0, -1) }, panic: { value: 0 }, px: { value: 900 },
    scars: { value: Array.from({ length: 8 }, () => new THREE.Vector4(0, 1, 0, 0)) }, heat: { value: new Float32Array(8) }, day: { value: 1 }
  };
  const HOT = 'float sq(float x){return x*x;}vec3 hot(float h){h=max(h,0.);return vec3(2.6*h,.95*h*h,.34*h*h*h*h)*(.35+h);}';
  // d: direction on the unbroken planet, n: current world normal, e: to the viewer
  const SURF = `uniform samplerCube surf,aux;uniform sampler2D det;uniform vec3 sun,ed,xd;uniform float t,bt,panic,day;uniform vec4 scars[8];uniform float heat[8];${HOT}
  float ang(vec3 a,vec3 b){return acos(clamp(dot(a,b),-1.,1.));}
  vec3 surface(vec3 d,vec3 n,vec3 e,float dist){
    vec4 s=textureCube(surf,d),x=textureCube(aux,d);vec3 c=s.rgb*s.rgb;float city=s.a,water=x.g;
    float near=smoothstep(60000.,6000.,dist);
    float ds=bt<0.?26.:6.1;
    ${hi ? 'vec3 bw=abs(d);bw=bw*bw*bw*bw;bw/=bw.x+bw.y+bw.z;vec3 dt=texture2D(det,d.yz*ds).rgb*bw.x+texture2D(det,d.zx*ds).rgb*bw.y+texture2D(det,d.xy*ds).rgb*bw.z;' : 'vec3 dt=texture2D(det,(abs(d.y)>.6?d.xz:vec2(atan(d.z,d.x)*.8,d.y))*ds).rgb;'}
    c*=1.+near*(1.-water*.8)*((dt.x*.7+dt.y*.9+dt.z*.6)-1.02)*1.5;
    // cloud deck, shifted by the view angle so that it floats above the ground
    float ne=max(dot(n,e),.12);vec3 cd=normalize(d+(n-e/ne)*-.0085*step(bt,9.9));float ca=t*.0009;mat2 cr=mat2(cos(ca),-sin(ca),sin(ca),cos(ca));cd.xz=cr*cd.xz;
    float cl=textureCube(aux,cd).r;vec3 sd=normalize(d+sun*.014);sd.xz=cr*sd.xz;float sh=textureCube(aux,sd).r;
    cl=clamp(cl+(dt.z*.6+dt.y*.7+dt.x*.3-.86)*mix(.35,1.1,near)*smoothstep(0.,.25,cl),0.,1.);cl=smoothstep(.08,1.22,cl);
    float dead=0.,burn=0.;vec3 glow=vec3(0.);
    float l=dot(n,sun);
    if(bt>=0.){
      float aE=ang(d,ed),aX=ang(d,xd),nz=(dt.x-.5);
      float rs=bt*1.02;float band=exp(-sq((aE-rs)/(.028+.02*bt)))*smoothstep(3.4,.4,bt);
      float swept=smoothstep(rs+.05,rs-.10,aE);cl*=1.-swept*smoothstep(0.,.35,bt);sh*=1.-swept;
      glow+=vec3(4.2,2.5,1.3)*band*(1.+nz);
      float haze=swept*exp(-max(rs-aE,0.)*6.);glow+=vec3(.42,.12,.028)*haze*smoothstep(4.2,1.,bt)*(.1+dt.y*dt.y*1.2);
      city*=1.-smoothstep(-.06,.05,(bt-.7)*.62-aE+nz*.3);
      // wounds
      float w1=.045+.20*smoothstep(0.,9.,bt),w2=.035+.22*smoothstep(2.,10.,bt);
      float h1=exp(-sq(aE/w1)*1.6)*smoothstep(-.05,.12,bt),h2=exp(-sq(aX/w2)*1.6)*smoothstep(1.9,2.3,bt);
      float wh=max(h1,h2)*mix(1.,.72,smoothstep(3.,14.,bt))*(1.-.72*smoothstep(15.,32.,bt));
      glow+=hot(wh*(1.25+(dt.y-.55)*2.2))*(1.+4.*exp(-bt*1.6)*h1);
      // fractures run out from both wounds
      float arr=2.4+min(aE*2.5,.5+aX*2.5)+nz*1.6;float on=smoothstep(0.,1.5,bt-arr);
      float cool=1.-.93*smoothstep(12.,30.,bt);float gw=mix(.025,.13,smoothstep(3.,14.,bt))*(.55+dt.y*.9)*on+1e-4;
      float ck=smoothstep(gw,0.,x.b)*on,halo=exp(-x.b/(gw*1.3+.02))*on;
      float f2=x.a*smoothstep(1.,3.6,bt-arr);
      float pulse=.88+.12*sin(t*2.3+d.x*9.+d.y*7.);
      glow+=(hot(ck*1.35)+vec3(.50,.085,.012)*halo*.55+hot(f2*(.50+nz*.9))*(.25+.75*halo))*cool*pulse;
      dead=smoothstep(arr-.4,arr+4.5,bt+nz*2.);burn=dead*(1.-.88*smoothstep(15.,30.,bt));
      glow+=hot(.7*smoothstep(.56,1.0,dt.y*.55+dt.x*.6))*burn*.42;
    }
    cl*=1.-dead;
    float dl=smoothstep(-.10,.55,l);dl=mix(dl,max(l,0.)+.03,.45);
    c=mix(c,c*vec3(.20,.14,.12)*(1.-water*.5)*(.5+dt.y)+vec3(.010,.007,.006)*(.4+dt.x),dead);
    vec3 o=c*dl*1.75*day*(1.-.62*sh*(1.-cl));
    vec3 hv=normalize(sun+e);float sp=pow(max(dot(n,hv),0.),mix(70.,240.,dt.x));o+=vec3(1.,.86,.66)*sp*water*(1.-cl)*(1.-dead)*1.5*smoothstep(0.,.25,l);
    vec3 cc=mix(vec3(.98,.60,.36),vec3(.93,.96,1.),smoothstep(.02,.42,l));o=mix(o,cc*(dl*.74*day+.003)*(.62+.62*cl)*(.86+.28*dt.x),min(cl*1.12,.96));
    float dusk=smoothstep(.30,.0,abs(l-.03));o+=c*vec3(.9,.28,.09)*dusk*.5*(1.-dead);
    float night=smoothstep(.10,-.12,l);float fl=1.+panic*(.55*sin(t*(5.+dt.y*14.)+dt.x*40.));
    o+=mix(vec3(1.,.50,.17),vec3(1.,.78,.45),city)*city*city*night*fl*(1.-cl*.8)*(5.2+panic*2.);
    // in front of the disc: scattered light thickens to the limb
    float f=1.-max(dot(n,e),0.);float f3=f*f*f;float ig=bt<0.?0.:smoothstep(2.,7.,bt)*(1.-smoothstep(11.,17.,bt));float thin=1.-smoothstep(9.,14.,bt);
    vec3 ray=mix(vec3(.95,.36,.13),vec3(.17,.47,.86),smoothstep(-.02,.34,l));
    o=mix(o,o*.72,f3*thin);o+=ray*(f3*.62+.014)*smoothstep(-.20,.35,l)*thin*(1.-ig);
    o+=vec3(.95,.24,.04)*ig*(f3*1.0+.006);
    for(int i=0;i<8;i++){if(scars[i].w<=0.)continue;float a=ang(d,scars[i].xyz)/scars[i].w;if(a>2.6)continue;float rg=a+(dt.y-.55)*.7;float h=smoothstep(1.,.05,rg);o=mix(o,o*.18,smoothstep(1.9,.7,rg)*.85);glow+=hot(h*(.35+1.25*heat[i]))*(.15+heat[i])+vec3(.9,.3,.08)*exp(-a*2.2)*heat[i]*.7;}
    return o+glow;}`;

  // ---------- Sky ----------
  const skyV = 'varying vec2 u;varying vec3 d;void main(){u=uv;d=position;vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);gl_Position=p.xyww;}';
  const mkSky = extra => new THREE.Mesh(new THREE.SphereGeometry(1000, 48, 24), new THREE.ShaderMaterial({ side: THREE.BackSide, depthTest: false, depthWrite: false, uniforms: { m: { value: skyT }, s: { value: SUN }, dimS: { value: 1 } }, vertexShader: extra || skyV,
    fragmentShader: `uniform sampler2D m;uniform vec3 s;uniform float dimS;varying vec2 u;varying vec3 d;void main(){vec3 c=texture2D(m,u).rgb*dimS;float a=dot(normalize(d),s);float x=max(1.-a,0.);c+=vec3(26.,23.,19.)*smoothstep(.00012,.00007,x)+vec3(1.,.82,.6)*(.55*exp(-x*2600.)+.075*exp(-x*180.)+.012*exp(-x*14.));gl_FragColor=vec4(c,1.);${OUT}}` }));
  const sky = mkSky(); sky.frustumCulled = false; sky.renderOrder = -20; group.add(sky);
  {
    const N = hi ? 5200 : 2600, p = new Float32Array(N * 3), a = new Float32Array(N * 4), v = V(), ax = V(.35, .8, -.48).normalize();
    for (let i = 0; i < N; i++) {
      randDir(v); if (i % 2) v.addScaledVector(ax, -v.dot(ax) * (.6 + .35 * rand())).normalize(); v.multiplyScalar(1000).toArray(p, i * 3);
      const b = Math.pow(rand(), 7), w = rand(), hot = w > .82, br = .10 + b * 3.2; a.set([br * (hot ? 1 : .74), br * (hot ? .74 : .87), br * (hot ? .48 : 1), 1.1 + b * 2.1], i * 4);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('a', new THREE.BufferAttribute(a, 4));
    const m = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { px: U.px },
      vertexShader: 'attribute vec4 a;varying vec3 k;uniform float px;void main(){k=a.rgb;gl_Position=(projectionMatrix*vec4(mat3(viewMatrix)*position,1.)).xyww;gl_PointSize=a.w*max(1.,px/760.);}',
      fragmentShader: `varying vec3 k;void main(){float d=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(k*smoothstep(1.,.1,d),1.);${OUT}}` }));
    m.frustumCulled = false; m.renderOrder = -19; group.add(m);
  }
  // Glare: over everything, fades when the planet covers the sun
  const glare = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { s: U.sun, k: { value: 1 } },
    vertexShader: 'uniform vec3 s;varying vec2 u;void main(){u=position.xy;vec4 c=projectionMatrix*vec4(mat3(viewMatrix)*s*1000.,1.);if(c.w<=0.){gl_Position=vec4(2.,2.,2.,1.);return;}vec2 r=vec2(projectionMatrix[0][0],projectionMatrix[1][1]);gl_Position=vec4(c.xy/c.w+position.xy*r*.62,0.,1.);}',
    fragmentShader: `uniform float k;varying vec2 u;void main(){float r=length(u);float g=exp(-r*7.)*.34+exp(-r*26.)*.8;float st=exp(-abs(u.y)*150.)*exp(-abs(u.x)*4.5)*.22;gl_FragColor=vec4(vec3(1.,.83,.62)*(g+st)*smoothstep(1.,.55,r)*k,1.);${OUT}}` }));
  glare.frustumCulled = false; glare.renderOrder = 60; group.add(glare);

  // ---------- Globe and atmosphere ----------
  const globeM = new THREE.ShaderMaterial({ uniforms: U, vertexShader: 'varying vec3 d,p;void main(){d=position;vec4 w=modelMatrix*vec4(position,1.);p=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}',
    fragmentShader: `precision highp float;varying vec3 d,p;${SURF}void main(){vec3 n=normalize(d),v=cameraPosition-p;float L=length(v);gl_FragColor=vec4(surface(n,n,v/L,L),1.);${OUT}}` });
  const globe = new THREE.Mesh(new THREE.SphereGeometry(R, hi ? 144 : 96, hi ? 96 : 64), globeM); group.add(globe); globe.renderOrder = -10;

  const AR = R * 1.075;
  const airM = new THREE.ShaderMaterial({ side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { sun: U.sun, bt: U.bt, ed: U.ed },
    vertexShader: 'varying vec3 p;void main(){vec4 w=modelMatrix*vec4(position,1.);p=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}',
    fragmentShader: `precision highp float;float sq(float x){return x*x;}varying vec3 p;uniform vec3 sun,ed;uniform float bt;void main(){vec3 r=normalize(p-cameraPosition);float k=max(dot(-cameraPosition,r),0.);vec3 c=cameraPosition+r*k;float b=length(c);vec3 n=c/b;float h=max(b-${R}.,0.);
      float ig=bt<0.?0.:smoothstep(1.5,8.,bt)*(1.-smoothstep(12.,20.,bt));float blow=bt<0.?1.:1.+2.2*smoothstep(1.,12.,bt);
      float edge=smoothstep(${(AR - R).toFixed(1)},${((AR - R) * .55).toFixed(1)},h);float a=(exp(-h/(330.*blow))*.95+exp(-h/(950.*blow))*.26)*edge;float l=dot(n,sun);
      vec3 col=mix(vec3(1.05,.36,.12),vec3(.20,.56,1.),smoothstep(-.02,.30,l))*smoothstep(-.24,.32,l)*1.5;
      col=mix(col,vec3(1.35,.32,.05)*(.75+.35*sin(n.x*21.+bt*2.)*sin(n.y*17.-bt)),ig);col*=1.-smoothstep(11.,19.,bt);
      if(bt>=0.){float aE=acos(clamp(dot(n,ed),-1.,1.));col+=vec3(4.,2.3,1.2)*exp(-sq((aE-bt*1.02)/.07))*smoothstep(3.4,.3,bt);}
      gl_FragColor=vec4(col*a,1.);${OUT}}` });
  const air = new THREE.Mesh(new THREE.SphereGeometry(AR, 96, 64), airM); air.renderOrder = 5; group.add(air);

  // Launch trails: panic made visible
  const LT = 90, launch = (() => {
    const p = new Float32Array(LT * 6), a = new Float32Array(LT * 6), v = V(), w = V();
    for (let i = 0; i < LT; i++) { const c = LAYOUT.taps[i % 3].at; do { v.copy(c).normalize().addScaledVector(randDir(w), .5).normalize(); } while (v.dot(c) < 0); randDir(w); const ph = rand(), sp = .05 + rand() * .06, ln = rand(); for (let e = 0; e < 2; e++) { v.toArray(p, i * 6 + e * 3); a.set([ph, sp + Math.floor(ln * 9), e], i * 6 + e * 3); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('a', new THREE.BufferAttribute(a, 3));
    const m = new THREE.LineSegments(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { t: U.t, panic: U.panic },
      vertexShader: `attribute vec3 a;uniform float t;varying float k;void main(){float s=fract(a.y),b=floor(a.y);float x=fract(a.x+t*s);float y=max(x-a.z*.10,0.);k=(1.-a.z)*smoothstep(1.,.6,x)*smoothstep(0.,.03,x);vec3 d=normalize(position);vec3 q=normalize(cross(d,vec3(sin(b),.3,cos(b))));vec3 w=normalize(d+q*y*y*.16)*(${R}.+y*7000.);gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`,
      fragmentShader: `uniform float panic;varying float k;void main(){gl_FragColor=vec4(vec3(2.4,1.25,.5)*k*panic,1.);${OUT}}` }));
    m.frustumCulled = false; m.visible = false; group.add(m); return m;
  })();

  // ---------- Shield: a geodesic lattice, one hairline per strut ----------
  const HITS = 6, SU = { t: U.t, a: { value: 1 }, lvl: { value: 1 }, hd: { value: Array.from({ length: HITS }, () => new THREE.Vector4(0, 1, 0, 99)) }, hs: { value: new Float32Array(HITS) }, cd: { value: V(0, 0, 1) }, ct: { value: -1 }, od: { value: V(0, 0, 1) }, oa: { value: 0 } };
  const shieldMesh = (() => {
    const g = new THREE.IcosahedronGeometry(1, hi ? 22 : 16), n = g.attributes.position.count, b = new Float32Array(n * 3), c = new Float32Array(n * 4), P = g.attributes.position, v = V();
    for (let i = 0; i < n; i += 3) { v.set(0, 0, 0); for (let k = 0; k < 3; k++) { b[(i + k) * 3 + k] = 1; v.x += P.getX(i + k) / 3; v.y += P.getY(i + k) / 3; v.z += P.getZ(i + k) / 3; } const r = rand(); for (let k = 0; k < 3; k++) c.set([v.x, v.y, v.z, r], (i + k) * 4); }
    g.setAttribute('b', new THREE.BufferAttribute(b, 3)); g.setAttribute('c', new THREE.BufferAttribute(c, 4)); g.deleteAttribute('uv'); g.deleteAttribute('normal');
    return new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: SU,
      vertexShader: `attribute vec3 b;attribute vec4 c;uniform vec3 cd;uniform float ct;varying vec3 q,p,d;varying float z,rn,fall;
      void main(){q=b;rn=c.w;d=normalize(position);vec3 w=d*${SR}.;fall=0.;if(ct>=0.){float ar=acos(clamp(dot(normalize(c.xyz),cd),-1.,1.))*.72+c.w*.45;float k=max(ct-ar,0.);fall=k;vec3 m=normalize(c.xyz)*${SR}.;w=m+(w-m)*max(1.-k*.75,0.);w-=normalize(c.xyz)*k*k*900.;w+=(fract(c.w*vec3(17.,31.,53.))-.5)*k*1600.;}
      p=w;vec4 v=viewMatrix*vec4(w,1.);z=length(v.xyz);gl_Position=projectionMatrix*v;}`,
      fragmentShader: `precision highp float;float sq(float x){return x*x;}uniform float t,a,lvl,ct,oa;uniform vec4 hd[${HITS}];uniform float hs[${HITS}];uniform vec3 cd,od;varying vec3 q,p,d;varying float z,rn,fall;
      void main(){vec3 n=normalize(d),e=normalize(cameraPosition-p);float f=1.-abs(dot(n,e));f*=f*f;
        vec3 w=fwidth(q)+1e-4;vec3 s=smoothstep(w*1.25,w*.2,q);float px=max(w.x,max(w.y,w.z));float ln=max(s.x,max(s.y,s.z))*smoothstep(.42,.08,px)*(1.-.85*f*f);
        float ax=max(max(exp(-q.x*16.),exp(-q.y*16.)),exp(-q.z*16.));
        float wv=pow(.5+.5*sin(n.y*11.+sin(n.x*4.+t*.21)*2.-t*.55),6.);
        float fk=lvl<.99?mix(1.,.55+.45*step(.35,fract(rn*7.+floor(t*7.+rn*9.)*.37)),(1.-lvl)*.8):1.;
        float base=(.030+.13*wv)*ln+f*(.085+.16*ln)*smoothstep(1.,.86,f)*1.2+.003;float r=0.;
        for(int i=0;i<${HITS};i++){if(hs[i]<=0.)continue;float x=acos(clamp(dot(n,hd[i].xyz),-1.,1.)),T=hd[i].w,g=T*.30;float env=exp(-T*1.25)*hs[i];r+=env*(exp(-sq((x-g)/(.018+.02*T)))*(.18+2.6*ln+ax*.7)+exp(-x*(11.-4.*hs[i]))*(ln*2.2+ax*.5+.05)*exp(-T*1.5)*1.3);}
        vec3 c=vec3(1.,.47,.16)*base*(.45+.55*lvl)*fk+vec3(1.9,.85,.32)*r;
        if(oa>0.){float x=acos(clamp(dot(n,od),-1.,1.)),h=.15*oa;float rim=exp(-abs(x-h)*95.)*(1.+rn*1.5);c*=smoothstep(h*.92,h,x);c+=vec3(2.2,.75,.2)*rim*(.35+ln*1.6+ax)*smoothstep(0.,.3,oa)*step(h*.86,x);}
        if(ct>=0.){float ar=acos(clamp(dot(n,cd),-1.,1.))*.72;float fr=exp(-sq((ct-ar-.12)/.13));c+=vec3(2.2,.95,.36)*fr*(ln+ax*.6+.02);c+=vec3(1.6,.55,.16)*step(.001,fall)*(ax*.55+.12)*exp(-fall*1.9)*(1.-f*.7);c*=smoothstep(2.1,.9,fall);}
        float close=.18+.82*smoothstep(300.,5000.,z);gl_FragColor=vec4(min(c,vec3(3.4))*a*close*smoothstep(1.,.93,f),1.);${OUT}}` }));
  })(); shieldMesh.frustumCulled = false; shieldMesh.renderOrder = 6; group.add(shieldMesh);
  let hitI = 0, openT = 0, openD = 1, level = 4, up = true;
  const shield = {
    mesh: shieldMesh,
    get visible() { return up; }, set visible(v) { up = v; if (v) SU.ct.value = -1; shieldMesh.visible = v; },
    set(l) { level = l; if (l > 0 && !up && SU.ct.value < 0) shield.visible = true; },
    hit(p, s = .5) { SU.hd.value[hitI].set(p.x, p.y, p.z, 0).normalize(); const h = SU.hd.value[hitI], L = Math.hypot(p.x, p.y, p.z) || 1; h.set(p.x / L, p.y / L, p.z / L, 0); SU.hs.value[hitI] = clamp(s, .05, 2); hitI = (hitI + 1) % HITS; },
    collapse(dir) { if (!up) return; up = false; SU.cd.value.copy(dir).normalize(); SU.ct.value = 0; SU.oa.value = openT = 0; shieldMesh.visible = true; },
    open(dir, sec) { SU.od.value.copy(dir).normalize(); openT = openD = Math.max(sec, .1); shield.hit(dir, 1.6); }
  };

  // ---------- Finale geometry ----------
  // Every plate is a real solid: crust on top, broken walls down through the mantle, a rough underside. One draw call.
  const MOVE = `attribute vec3 c;attribute vec4 k;uniform float bt;
  vec3 rot(vec3 v,vec3 a,float g){float s=sin(g),q=cos(g);return v*q+cross(a,v)*s+a*dot(a,v)*(1.-q);}
  float gone(float v){float s=max(bt-9.4,0.);return ${R}.*v*(.105*smoothstep(0.,7.,s)+1.55*(1.-exp(-max(s-5.8,0.)/21.)));}
  vec3 place(vec3 p,inout vec3 n){float s=max(bt-9.4,0.);float g=(k.w-.5)*(.05*smoothstep(0.,6.,s)+.075*max(s-5.8,0.));vec3 a=normalize(k.xyz);n=rot(n,a,g);return rot(p-c,a,g)+c+normalize(c)*gone(length(k.xyz));}`;
  function buildChunks() {
    const g0 = new THREE.IcosahedronGeometry(1, hi ? 40 : 28), P0 = g0.attributes.position, nT = P0.count / 3, ids = new Int32Array(P0.count), key = new Map(), pts = [], w = V(), v = V();
    for (let i = 0; i < P0.count; i++) { v.fromBufferAttribute(P0, i); const h = Math.round(v.x * 4e4) * 1e10 + Math.round(v.y * 4e4) * 1e5 + Math.round(v.z * 4e4); let id = key.get(h); if (id === undefined) { id = pts.length; key.set(h, id); pts.push(v.clone().normalize()); } ids[i] = id; }
    const own = new Uint8Array(nT), edge = new Map(), cen = plateSeeds.map(() => V()), cnt = new Uint16Array(PLATES);
    for (let i = 0; i < nT; i++) { v.copy(pts[ids[i * 3]]).add(pts[ids[i * 3 + 1]]).add(pts[ids[i * 3 + 2]]).normalize(); warp(v, w); let b = 0, m = 9; for (let s = 0; s < PLATES; s++) { const d = w.distanceToSquared(plateSeeds[s]); if (d < m) { m = d; b = s; } } own[i] = b; cen[b].add(v); cnt[b]++; for (let e = 0; e < 3; e++) { const a = ids[i * 3 + e], c = ids[i * 3 + (e + 1) % 3], h = Math.min(a, c) * 1e6 + Math.max(a, c); const o = edge.get(h); if (o) o.push(i, a, c); else edge.set(h, [i, a, c]); } }
    { // relax the outlines, or they would show the sawtooth of the triangles they were cut from
      const nb = new Map(), add = (x, y) => { const q = nb.get(x); if (q) q.push(y); else nb.set(x, [y]); };
      for (const e of edge.values()) if (e.length >= 6 && own[e[0]] !== own[e[3]]) { add(e[1], e[2]); add(e[2], e[1]); }
      for (let k = 0; k < 5; k++) { const next = []; for (const [i, l] of nb) if (l.length === 2) next.push([i, pts[i].clone().multiplyScalar(.7).add(v.copy(pts[l[0]]).add(pts[l[1]]).multiplyScalar(.65)).normalize()]); for (const [i, p] of next) pts[i] = p; }
    }
    cen.forEach(c => c.normalize());
    const depth = cen.map(() => .17 + .25 * rand()), attr = cen.map(c => { const a = randDir(V()); return [a, .42 + .95 * Math.pow(rand(), 1.6), rand()]; });
    const wall = [], pos = [], nor = [], C = [], K = [], D = [], LAY = [0, .03, .10, .24, .46, .72, 1], a = V(), b = V(), n = V();
    // Deeper vertices lean to the plate's own axis, so pieces read as wedges torn from a sphere
    const at = (o, s, q) => { const p = pts[o], j = Math.sin(o * 12.9898 + s * 3.1) * .5, tp = Math.min(1, q * 1.2) * .20 + j * .13 * Math.min(1, q * 6), r = 1 - q * depth[s] * (1 + j * .28); return V(p.x + (cen[s].x - p.x) * tp, p.y + (cen[s].y - p.y) * tp, p.z + (cen[s].z - p.z) * tp).normalize().multiplyScalar(r * R); };
    const put = (x, s, q, o, m) => { pos.push(x.x, x.y, x.z); nor.push(m.x, m.y, m.z); C.push(cen[s].x * R * .82, cen[s].y * R * .82, cen[s].z * R * .82); const [ax, sp, ro] = attr[s]; K.push(ax.x * sp, ax.y * sp, ax.z * sp, ro); D.push(pts[o].x, pts[o].y, pts[o].z, q); };
    const tri = (x, y, z, s, qx, qy, qz, ox, oy, oz) => { n.crossVectors(a.copy(y).sub(x), b.copy(z).sub(x)).normalize(); put(x, s, qx, ox, n); put(y, s, qy, oy, n); put(z, s, qz, oz, n); };
    for (let i = 0; i < nT; i++) { const s = own[i], i0 = ids[i * 3], i1 = ids[i * 3 + 1], i2 = ids[i * 3 + 2]; for (const o of [i0, i1, i2]) put(v.copy(pts[o]).multiplyScalar(R), s, 0, o, pts[o]); tri(at(i0, s, 1), at(i2, s, 1), at(i1, s, 1), s, 1, 1, 1, i0, i2, i1); }
    for (const e of edge.values()) { if (e.length < 6 || own[e[0]] === own[e[3]]) continue; for (let h = 0; h < 2; h++) { const s = own[e[h * 3]], x = e[h * 3 + 1], y = e[h * 3 + 2]; for (let l = 0; l < 6; l++) { const q0 = LAY[l], q1 = LAY[l + 1], A = at(x, s, q0), B2 = at(y, s, q0), C1 = at(x, s, q1), D1 = at(y, s, q1); const i0 = pos.length / 3; tri(A, C1, B2, s, q0, q1, q0, x, x, y); tri(B2, C1, D1, s, q0, q1, q1, y, x, y); wall.push(i0, x, l, x, l + 1, y, l, y, l, x, l + 1, y, l + 1, s); } } }
    { // smooth normals around each wall, otherwise it reads as folded paper
      const sum = new Map(), kk = (o, l, s) => (o * 8 + l) * PLATES + s;
      for (let pass = 0; pass < 2; pass++) for (let i = 0; i < wall.length; i += 14) { const s = wall[i + 13]; for (let j = 0; j < 6; j++) { const h = kk(wall[i + 1 + j * 2], wall[i + 2 + j * 2], s), o = (wall[i] + j) * 3; let m = sum.get(h); if (!pass) { if (!m) sum.set(h, m = V()); m.x += nor[o]; m.y += nor[o + 1]; m.z += nor[o + 2]; } else { v.copy(m).normalize(); nor[o] = v.x; nor[o + 1] = v.y; nor[o + 2] = v.z; } } }
    }
    const g = new THREE.BufferGeometry(); for (const [nm, arr, z] of [['position', pos, 3], ['normal', nor, 3], ['c', C, 3], ['k', K, 4], ['dq', D, 4]]) g.setAttribute(nm, new THREE.BufferAttribute(new Float32Array(arr), z)); g0.dispose(); return g;
  }
  const chunkM = new THREE.ShaderMaterial({ uniforms: U, side: THREE.DoubleSide,
    vertexShader: `${MOVE}attribute vec4 dq;varying vec4 q;varying vec3 nn,p,o;void main(){q=dq;nn=normal;o=position;p=place(position,nn);gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,
    fragmentShader: `precision highp float;varying vec4 q;varying vec3 nn,p,o;${SURF}
    void main(){vec3 n=normalize(nn),v=cameraPosition-p;float L=length(v);v/=L;if(q.w<.0005){gl_FragColor=vec4(surface(normalize(q.xyz),n,v,L),1.);}
      else{if(dot(n,v)<0.)n=-n;vec3 d=normalize(q.xyz),w=o/${R}.;vec3 bw=abs(normalize(o));bw*=bw;bw/=bw.x+bw.y+bw.z;vec3 a=texture2D(det,w.yz*2.6).rgb*bw.x+texture2D(det,w.zx*2.6).rgb*bw.y+texture2D(det,w.xy*2.6).rgb*bw.z;vec3 b=texture2D(det,w.yz*11.+w.x*3.).rgb*bw.x+texture2D(det,w.zx*11.+w.y*3.).rgb*bw.y+texture2D(det,w.xy*11.+w.z*3.).rgb*bw.z;
        n=normalize(n+(a-.5)*1.5+(b.zxy-.5)*1.3);float cool=smoothstep(11.,32.,bt),m=a.y*.62+b.y*.38+(a.x-.5)*.5;float dp=smoothstep(.0,.16,q.w);
        float crust=smoothstep(mix(.40,.70,cool)+.10*(1.-dp),mix(.72,.98,cool)+.12*(1.-dp),m);
        float strata=.5+.5*sin(q.w*19.+a.x*15.+b.y*7.+d.x*30.);float h=mix(.22,1.0,pow(q.w,.6))*(1.-.45*cool)*(.86+.2*strata);h*=mix(mix(.22,.05,cool),1.,crust)*(1.-.25*b.z)*(1.-.5*smoothstep(.06,0.,q.w));
        vec3 rock=mix(vec3(.050,.034,.028),vec3(.17,.105,.075),a.z*b.x*1.6)*(max(dot(n,sun),0.)*1.45+.012)*(.45+a.z*b.y*1.5+.18*strata);
        float inner=max(dot(n,-normalize(p)),0.);rock+=vec3(.6,.15,.025)*inner*(1.-cool*.85)*.4;
        gl_FragColor=vec4(rock+hot(h)*(.9+.25*sin(t*1.3+d.x*8.)),1.);}
      ${OUT}}` });
  let chunks = null;

  // Molten core, later the fireball and its ember cloud
  const coreM = new THREE.ShaderMaterial({ uniforms: U, vertexShader: `uniform float bt;varying vec3 d,p,n;void main(){d=position;n=normal;float s=mix(.60,.66,smoothstep(10.,15.6,bt))+.06*smoothstep(15.6,16.2,bt);s*=1.-smoothstep(15.8,18.6,bt)*.99;vec4 w=vec4(position*s*${R}.,1.);p=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`,
    fragmentShader: `precision highp float;varying vec3 d,p,n;uniform sampler2D det;uniform samplerCube aux;uniform float bt,t;${HOT}void main(){vec3 v=normalize(cameraPosition-p),k=normalize(d);float a=textureCube(aux,k).r,b=texture2D(det,k.xy*2.+t*.012).y,c=texture2D(det,k.zy*3.1-t*.015).y;float f=max(dot(normalize(n),v),0.);float h=.62+.75*(b*c)*1.3+.35*f+.2*a;h*=1.+.75*smoothstep(13.,16.,bt)-.75*smoothstep(17.,27.,bt);gl_FragColor=vec4(hot(h),1.);${OUT}}` });
  const core = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), coreM); core.frustumCulled = false; group.add(core);

  // Rubble: hundreds of mountains, instanced
  const RN = hi ? 2200 : 800;
  const rubble = (() => {
    const b = new THREE.IcosahedronGeometry(1, 1), p = b.attributes.position, v = V(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const s = 1 + .30 * Math.sin(v.x * 5 + v.y * 3) + .22 * Math.sin(v.z * 7 - v.y * 4); p.setXYZ(i, v.x * s * 1.25, v.y * s * .85, v.z * s); } b.computeVertexNormals();
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', p); g.setAttribute('normal', b.attributes.normal); g.instanceCount = RN;
    const A = new Float32Array(RN * 4), C = new Float32Array(RN * 4); for (let i = 0; i < RN; i++) { randDir(v); A.set([v.x, v.y, v.z, 70 + 1500 * Math.pow(rand(), 6)], i * 4); randDir(v).multiplyScalar(.5 + 1.6 * rand()); C.set([v.x, v.y, v.z, .12 + 1.7 * rand() * rand()], i * 4); }
    g.setAttribute('a', new THREE.InstancedBufferAttribute(A, 4)); g.setAttribute('r', new THREE.InstancedBufferAttribute(C, 4));
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: U, vertexShader: `attribute vec4 a,r;uniform float bt;varying vec3 n,q;varying float w;vec3 rot(vec3 v,vec3 x,float g){float s=sin(g),c=cos(g);return v*c+cross(x,v)*s+x*dot(x,v)*(1.-c);}
      void main(){vec3 x=normalize(r.xyz);float s=max(bt-10.6-fract(a.w)*3.,0.);float g=s*length(r.xyz)*.32;n=rot(normal,x,g);q=position;w=fract(a.w*7.3);float d=${R}.*(.80+r.w*(.10*smoothstep(0.,5.,s)+1.9*(1.-exp(-max(bt-15.2,0.)/17.))));vec3 p=(normalize(a.xyz+r.xyz*.12)*d)+rot(position,x,g)*a.w*smoothstep(0.,2.5,s);gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,
      fragmentShader: `precision highp float;varying vec3 n,q;varying float w;uniform sampler2D det;uniform vec3 sun;uniform float bt;${HOT}void main(){float m=texture2D(det,q.xy*.4+q.z*.3+w).y;float c=smoothstep(12.,34.,bt);float h=smoothstep(.45+c*.3,.95,m+(1.-c)*.25)*(.85-c*.5)*(.4+w*.6);gl_FragColor=vec4(vec3(.13,.09,.07)*(max(dot(normalize(n),sun),0.)*2.3+.04)*(.5+m)+hot(h)*.7,1.);${OUT}}` }));
    m.frustumCulled = false; group.add(m); return m;
  })();

  // Embers, plume and dust: kind 0 shell, 1 exit plume, 2 entry ejecta, 3 the disc
  const PN = hi ? 16000 : 6000;
  const embers = (() => {
    const p = new Float32Array(PN * 3), a = new Float32Array(PN * 4), v = V(); for (let i = 0; i < PN; i++) { randDir(v).toArray(p, i * 3); const x = rand(), k = x < .40 ? 0 : x < .60 ? 1 : x < .72 ? 2 : 3; a.set([k, rand(), rand(), rand()], i * 4); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('a', new THREE.BufferAttribute(a, 4));
    const m = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: U, vertexShader: `attribute vec4 a;uniform float bt,px;uniform vec3 ed,xd;varying vec3 k;void main(){vec3 d=position,p;float h,s=70.+420.*a.w*a.w*a.w;
      vec3 ax=normalize(xd-ed);
      if(a.x<.5){float T=max(bt-10.-a.y*5.,0.);p=d*${R}.*(.92+(.12*smoothstep(0.,5.,T)+(.7+2.6*a.z*a.z)*(1.-exp(-max(bt-15.5,0.)/19.))));h=step(.001,T)*(1.25-.95*smoothstep(12.,36.,bt));}
      else if(a.x<2.5){bool x=a.x<1.5;vec3 o=x?xd:ed;float st=(x?2.:.05)+a.y*a.y*(x?6.:3.5),T=max(bt-st,0.);float sp=(x?15000.:7500.)*(.25+a.z);float cone=(x?.26:.75)*(.25+a.w);vec3 u=normalize(o+(d-o*dot(d,o))*cone);p=o*${R}.+u*sp*13.*(1.-exp(-T/13.));h=step(.001,T)*(x?1.7:1.35)*exp(-T*.15);s*=.8+T*.05;}
      else{vec3 q=normalize(d-ax*dot(d,ax));float T=max(bt-15.9,0.);p=q*${R}.*(.7+(1.2+3.4*sqrt(a.z))*(1.-exp(-T/15.)))+ax*(a.y-.5)*2600.*(1.+T*.12);h=step(.001,T)*(1.3-1.0*smoothstep(1.,20.,T))*(.4+a.w);s*=.75;}
      k=vec3(2.3*h,.85*h*h,.30*h*h*h);vec4 v=viewMatrix*vec4(p,1.);gl_Position=projectionMatrix*v;float z=s*px*projectionMatrix[1][1]*.5/max(-v.z,1.);k*=min(z*z,1.)*.9+.1*step(.001,h);gl_PointSize=clamp(z,1.3,6.);if(h<=0.)gl_Position=vec4(2.,2.,2.,1.);}`,
      fragmentShader: `varying vec3 k;void main(){float d=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(k*pow(max(1.-d,0.),1.5),1.);${OUT}}` }));
    m.frustumCulled = false; m.renderOrder = 12; group.add(m); return m;
  })();

  // Dust halo: big soft billboards, lit by the sun on one side and by the core from inside
  const DN = hi ? 46 : 24;
  const halo = (() => {
    const b = new THREE.PlaneGeometry(2, 2), g = new THREE.InstancedBufferGeometry(); g.index = b.index; g.setAttribute('position', b.attributes.position); g.setAttribute('uv', b.attributes.uv); g.instanceCount = DN;
    const A = new Float32Array(DN * 4), v = V(); for (let i = 0; i < DN; i++) { randDir(v); A.set([v.x, v.y, v.z, rand()], i * 4); } g.setAttribute('a', new THREE.InstancedBufferAttribute(A, 4));
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { ...U, m: { value: puffT } },
      vertexShader: `attribute vec4 a;uniform float bt;uniform vec3 sun;varying vec2 u;varying float f,h,l;void main(){float T=max(bt-9.6-a.w*2.5,0.);float e=1.-exp(-max(bt-15.4,0.)/20.);float r=${R}.*(.78+.14*smoothstep(0.,6.,T)+(1.1+1.1*a.w)*e);vec3 p=a.xyz*r;float s=${R}.*(.30+.05*T*exp(-T*.05)+.55*e)*(.75+.6*fract(a.w*9.));float g=a.w*40.+bt*.012*(a.w-.5);vec2 c=mat2(cos(g),-sin(g),sin(g),cos(g))*position.xy;u=uv;vec4 v=viewMatrix*vec4(p,1.);v.xy+=c*s;l=.5+.5*dot(a.xyz,sun);h=(1.-smoothstep(13.,30.,bt))*(1.-.5*e);f=smoothstep(0.,3.5,T)*(1.-smoothstep(26.,60.,bt)*.7)*(.10+.17*fract(a.w*5.));f*=smoothstep(4000.,40000.,-v.z);gl_Position=projectionMatrix*v;}`,
      fragmentShader: `uniform sampler2D m;varying vec2 u;varying float f,h,l;void main(){vec4 x=texture2D(m,u);float a=x.a*f;vec3 c=vec3(.17,.10,.070)*l*l*l*1.4*(.5+x.r)+vec3(.8,.19,.03)*h*(.10+x.r*x.r*1.5);gl_FragColor=vec4(c*a,a*.85);${OUT}}` }));
    m.frustumCulled = false; m.renderOrder = 10; group.add(m); return m;
  })();

  // Shock disc and flash
  const discM = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: U, vertexShader: 'varying vec2 u;varying vec3 p;void main(){u=position.xy;vec4 w=modelMatrix*vec4(position,1.);p=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}',
    fragmentShader: `precision highp float;float sq(float x){return x*x;}uniform sampler2D det;uniform float bt;varying vec2 u;varying vec3 p;void main(){float r=length(u),a=atan(u.y,u.x),T=bt-15.8;float n=texture2D(det,vec2(a*.95493,r*.35)).x,n2=texture2D(det,vec2(a*3.8197,r*1.2-T*.01)).y;float x=r+(n-.5)*.012;
      float front=exp(-sq((x-.95)/.006))*1.3+smoothstep(.45,.95,x)*smoothstep(.965,.95,x)*.07*n2*n2*2.;float k=front*exp(-T*.16)*smoothstep(0.,.25,T);gl_FragColor=vec4(mix(vec3(1.1,.30,.07),vec3(2.2,1.35,.7),exp(-T*.35))*k,1.);${OUT}}` });
  const disc = new THREE.Mesh(new THREE.RingGeometry(.3, 1, 256, 2), discM); disc.frustumCulled = false; disc.renderOrder = 13; group.add(disc);
  // Camera-facing glows: entry, exit, core
  const glowM = c => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { k: { value: 0 }, s: { value: 1 }, o: { value: V() }, c: { value: new THREE.Color(...c) } }, vertexShader: 'uniform vec3 o;uniform float s;varying vec2 u;void main(){u=position.xy;vec4 v=viewMatrix*vec4(o,1.);v.xy+=position.xy*s;v.z+=min(s*.35,max(-v.z-50.,0.));gl_Position=projectionMatrix*v;}',
    fragmentShader: `uniform vec3 c;uniform float k;varying vec2 u;void main(){float r=length(u);gl_FragColor=vec4(c*k*(exp(-r*r*7.)*.6+exp(-r*16.)*2.6)*smoothstep(1.,.6,r),1.);${OUT}}` });
  const glows = [[1.5, 1.1, .8], [1.5, .8, .42], [1.5, .62, .22]].map(c => { const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), glowM(c)); m.frustumCulled = false; m.renderOrder = 14; group.add(m); return m; });
  // The exit plume: a column of mantle thrown into space
  const plumeG = new THREE.CylinderGeometry(1, .12, 1, 48, 12, true); plumeG.translate(0, .5, 0);
  const plume = new THREE.Mesh(plumeG, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: U, vertexShader: 'varying vec2 u;varying vec3 n,p;void main(){u=uv;n=mat3(modelMatrix)*vec3(position.x,0.,position.z);vec4 w=modelMatrix*vec4(position,1.);p=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}',
    fragmentShader: `precision highp float;uniform sampler2D det;uniform float bt;varying vec2 u;varying vec3 n,p;${HOT}void main(){float T=bt-2.;float f=pow(abs(dot(normalize(n),normalize(cameraPosition-p))),1.6);float a=texture2D(det,vec2(u.x*3.,u.y*.7-T*.16)).y,b=texture2D(det,vec2(u.x*7.,u.y*1.7-T*.3)).x;float h=pow(1.-u.y,1.2)*smoothstep(.30,.75,a*.8+b*.4)*(.45+f)*1.35;h*=smoothstep(0.,.3,T)*exp(-T*.16);gl_FragColor=vec4(hot(h*1.2)*.8,1.);${OUT}}` }));
  plume.frustumCulled = false; plume.renderOrder = 11; group.add(plume);
  const finale = [core, rubble, embers, halo, disc, plume, ...glows];

  // ---------- Reflections: what a mirror sees on arrival ----------
  {
    const s = new THREE.Scene(), pm = new THREE.PMREMGenerator(renderer), k = mkSky('varying vec2 u;varying vec3 d;void main(){u=uv;d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}'); k.material.uniforms.dimS.value = 2.2; k.scale.setScalar(.05); s.add(k);
    const to = WORLD.start.clone().negate().normalize(), pl = new THREE.Mesh(new THREE.SphereGeometry(7, 40, 28), new THREE.ShaderMaterial({ uniforms: { sun: U.sun, m: { value: surfT }, x: { value: auxT } }, vertexShader: 'varying vec3 n,p;void main(){n=normal;p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `uniform vec3 sun;uniform samplerCube m,x;varying vec3 n,p;void main(){vec3 d=normalize(n);vec4 c=textureCube(m,d);float l=dot(d,sun),k=textureCube(x,d).r;vec3 o=mix(c.rgb*c.rgb,vec3(.9),k*.9)*max(l,0.)*2.6+vec3(1.,.6,.25)*c.a*smoothstep(.1,-.1,l)*2.+vec3(.05,.16,.3)*smoothstep(-.2,.5,l)*.6;gl_FragColor=vec4(o,1.);}` }));
    pl.position.copy(to).multiplyScalar(17); s.add(pl);
    const su = new THREE.Mesh(new THREE.SphereGeometry(1.5, 16, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color(46, 41, 34) })); su.position.copy(SUN).multiplyScalar(30); s.add(su);
    scene.environment = pm.fromScene(s, 0, .1, 100).texture; pm.dispose(); k.geometry.dispose(); k.material.dispose(); pl.geometry.dispose(); pl.material.dispose(); su.geometry.dispose(); su.material.dispose();
  }

  // ---------- API ----------
  let scarI = 0, panicTo = 0; const size2 = new THREE.Vector2(), tmp = V(), Y = V(0, 1, 0), Z = V(0, 0, 1);
  const P = {
    group, globe, shield, breakupT: -1,
    scar(d, s = .5) { const L = d.length() || 1; U.scars.value[scarI].set(d.x / L, d.y / L, d.z / L, .012 + .075 * s); U.heat.value[scarI] = 1.2; scarI = (scarI + 1) % 8; },
    groundLights(v) { panicTo = clamp(v, 0, 1); },
    prepare() { if (!chunks) { chunks = new THREE.Mesh(buildChunks(), chunkM); chunks.frustumCulled = false; chunks.visible = false; chunks.renderOrder = -10; group.add(chunks); } }, // ~0.1-0.3 s: call while loading
    breakup(entry, exit) {
      P.prepare(); U.ed.value.copy(entry).normalize(); U.xd.value.copy(exit).normalize(); P.breakupT = U.bt.value = 0; if (up) shield.collapse(entry); panicTo = 1;
      glows[0].material.uniforms.o.value.copy(U.ed.value).multiplyScalar(R * 1.004); glows[1].material.uniforms.o.value.copy(U.xd.value).multiplyScalar(R * 1.004); glows[2].material.uniforms.o.value.set(0, 0, 0);
      tmp.copy(U.xd.value).sub(U.ed.value).normalize(); disc.quaternion.setFromUnitVectors(Z, tmp); plume.quaternion.setFromUnitVectors(Y, U.xd.value); plume.position.copy(U.xd.value).multiplyScalar(R * .985);
    },
    reset() {
      P.breakupT = U.bt.value = -1; panicTo = U.panic.value = 0; launch.visible = false; for (const s of U.scars.value) s.w = 0; U.heat.value.fill(0); SU.hs.value.fill(0); SU.ct.value = -1; SU.oa.value = openT = 0; level = 4; SU.lvl.value = 1; shield.visible = true;
      globe.visible = air.visible = true; if (chunks) chunks.visible = false; for (const o of finale) o.visible = false;
    },
    update(dt, t) {
      U.t.value = t; renderer.getDrawingBufferSize(size2); U.px.value = size2.y;
      U.panic.value += (panicTo - U.panic.value) * Math.min(1, dt * .8); launch.visible = U.panic.value > .02 && P.breakupT < 1.5;
      for (let i = 0; i < 8; i++) U.heat.value[i] *= Math.exp(-dt * .045);
      for (let i = 0; i < HITS; i++) { SU.hd.value[i].w += dt; if (SU.hd.value[i].w > 5) SU.hs.value[i] = 0; }
      SU.lvl.value += (level / 4 - SU.lvl.value) * Math.min(1, dt * 1.5); SU.a.value = .62 + .38 * SU.lvl.value;
      if (openT > 0) { openT -= dt; SU.oa.value = Math.min(1, (openD - openT) * 3.5, Math.max(openT, 0) * .9); }
      if (SU.ct.value >= 0) { SU.ct.value += dt; if (SU.ct.value > 5) { SU.ct.value = -1; shieldMesh.visible = false; } }
      // sun behind the globe?
      const c = camera.position, k = -c.dot(SUN); let vis = 1; if (P.breakupT < 14 && k > 0) { const b = Math.sqrt(Math.max(0, c.lengthSq() - k * k)); vis = smooth(R * .992, R * 1.02, b); } glare.material.uniforms.k.value = vis; glare.visible = vis > .01;
      if (P.breakupT < 0) return;
      const T = P.breakupT = U.bt.value = P.breakupT + dt, split = T > 9.4;
      globe.visible = !split; chunks.visible = split; air.visible = T < 19; core.visible = split && T < 18.6; rubble.visible = T > 10.6; embers.visible = true; halo.visible = T > 9.6;
      disc.visible = T > 15.8 && T < 44; if (disc.visible) disc.scale.setScalar(R * (.6 + 6.2 * (1 - Math.exp(-(T - 15.8) / 11))));
      plume.visible = T > 2 && T < 19; if (plume.visible) { const e = 1 - Math.exp(-(T - 2) / 5); plume.scale.set(R * (.10 + .50 * e), R * (.15 + 2.0 * e), R * (.10 + .50 * e)); }
      const soft = calm ? .45 : 1, g = (m, kk, s) => { m.visible = kk > .004; m.material.uniforms.k.value = kk; m.material.uniforms.s.value = s; };
      g(glows[0], soft * (3.0 * Math.exp(-T * 3) + .30 * Math.exp(-T * .22)) * Math.min(1, T * 9 + .3), R * (.32 + .8 * Math.exp(-T * 1.6)));
      const X = T - 2; g(glows[1], X < 0 ? 0 : soft * (1.5 * Math.exp(-X * 1.1) + .4 * Math.exp(-X * .2)) * Math.min(1, X * 9), R * (.4 + .7 * Math.exp(-X * .7)));
      const K = T - 15.6; g(glows[2], (K < 0 ? .30 * smooth(9.6, 15.6, T) : soft * (1.55 * Math.exp(-K * .95) + .24 * Math.exp(-K * .12)) * Math.min(1, .15 + K * 3)), R * (K < 0 ? 2 : 2 + 2.4 * (1 - Math.exp(-K * .6))));
    }
  };
  P.reset(); return P;
}
