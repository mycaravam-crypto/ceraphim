// Post chain: HDR scene target -> progressive bloom -> ACES, warp, grade -> screen. Falls back to 8 bit where half float cannot be rendered.
import * as THREE from 'three';
import { calm, SUN } from './config.js';

const VS = 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}';
const pass = (uniforms, fragmentShader, extra) => new THREE.ShaderMaterial(Object.assign({ uniforms, vertexShader: VS, fragmentShader: 'precision highp float;varying vec2 u;' + fragmentShader, depthTest: false, depthWrite: false, toneMapped: false }, extra));

export function createPost(ctx) {
  const { renderer, scene, camera, q, perf } = ctx, high = (q?.ships || 0) > 2000, gl = renderer.getContext();
  const ext = n => { try { return !!gl.getExtension(n); } catch (e) { return false; } };
  const hdr = ext('EXT_color_buffer_float') || ext('EXT_color_buffer_half_float'), type = hdr ? THREE.HalfFloatType : THREE.UnsignedByteType;
  if (hdr) ext('OES_texture_half_float_linear');
  const samples = high ? Math.min(4, renderer.capabilities.maxSamples || 0) : 0, LEVELS = high ? 6 : 5;
  const rt = (depth, s) => new THREE.WebGLRenderTarget(4, 4, { type, depthBuffer: depth, stencilBuffer: false, samples: s, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false });
  const main = rt(true, samples), rays = rt(false, 0), eye = rt(false, 0); main.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType); main.depthTexture.format = THREE.DepthFormat; eye.setSize(1, 1);
  const mips = Array.from({ length: LEVELS }, () => rt(false, 0));

  const quad = new THREE.Mesh(new THREE.BufferGeometry(), null), cam = new THREE.Camera(); quad.frustumCulled = false;
  quad.geometry.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  quad.geometry.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
  const blit = (m, to) => { quad.material = m; renderer.setRenderTarget(to); renderer.render(quad, cam); };

  // First step: soft threshold and a brightness-weighted average, so single hot pixels do not flicker
  const first = pass({ m: { value: null }, d: { value: new THREE.Vector2() }, th: { value: hdr ? 1 : .8 } }, `uniform sampler2D m;uniform vec2 d;uniform float th;
vec4 s(vec2 o){vec3 c=min(texture2D(m,u+o*d).rgb,vec3(60.));if(!(c.r+c.g+c.b>=0.))c=vec3(0.);float b=max(c.r,max(c.g,c.b)),k=clamp(b-th+.35,0.,.7);k=k*k/1.4;c*=max(k,b-th)/max(b,1e-4);return vec4(c,1.)/(1.+b);}
void main(){vec4 c=s(vec2(-1.,-1.))+s(vec2(1.,-1.))+s(vec2(-1.,1.))+s(vec2(1.,1.))+s(vec2(0.))*1.5;gl_FragColor=vec4(c.rgb/c.a,1.);}`);
  const down = pass({ m: { value: null }, d: { value: new THREE.Vector2() } }, `uniform sampler2D m;uniform vec2 d;
void main(){vec3 c=texture2D(m,u).rgb*.5;c+=(texture2D(m,u+d*vec2(-1.,-1.)).rgb+texture2D(m,u+d*vec2(1.,-1.)).rgb+texture2D(m,u+d*vec2(-1.,1.)).rgb+texture2D(m,u+d).rgb)*.125;gl_FragColor=vec4(c,1.);}`);
  const upM = pass({ m: { value: null }, d: { value: new THREE.Vector2() }, k: { value: 1 } }, `uniform sampler2D m;uniform vec2 d;uniform float k;
void main(){vec3 c=texture2D(m,u+vec2(-d.x,0.)).rgb+texture2D(m,u+vec2(d.x,0.)).rgb+texture2D(m,u+vec2(0.,d.y)).rgb+texture2D(m,u-vec2(0.,d.y)).rgb;
c=c/6.+(texture2D(m,u+d*.5).rgb+texture2D(m,u-d*.5).rgb+texture2D(m,u+d*vec2(.5,-.5)).rgb+texture2D(m,u+d*vec2(-.5,.5)).rgb)/12.;gl_FragColor=vec4(c*k,1.);}`,
  { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendEquation: THREE.AddEquation, transparent: true });

  // Sun response. Only empty sky lets light through: the depth buffer is the mask, so the planet and every structure cut it.
  // eye: one pixel, how much of the sun (r) and of its wider surround (g) is open; shafts need something to cut them, open space stays clean. Eased over a few frames. rays: light shafts plus a thin anamorphic line, small target
  const MASK = 'uniform highp sampler2D z;uniform vec2 s;uniform float asp;float sky(vec2 p){return step(.999999,texture2D(z,p).r)*step(0.,p.x)*step(p.x,1.)*step(0.,p.y)*step(p.y,1.);}';
  const eyeM = pass({ z: { value: null }, s: { value: new THREE.Vector2() }, asp: { value: 1 }, k: { value: 1 } }, MASK + `uniform float k;void main(){float v=0.,g=0.;for(int i=0;i<24;i++){float f=float(i),r=sqrt((f+.5)/24.),a=f*2.39996;vec2 o=vec2(cos(a)/asp,sin(a))*r;v+=sky(clamp(s+o*.022,.001,.999));g+=sky(clamp(s+o*.30,.001,.999));}gl_FragColor=vec4(v/24.,g/24.,0.,k);}`,
    { transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
  ctx.sunEye = eye.texture; // others may sample .r to dim their own sun glow
  const RAYS = high ? 20 : 10, raysM = pass({ z: { value: null }, e: { value: null }, s: { value: new THREE.Vector2() }, asp: { value: 1 }, fade: { value: 0 } }, MASK + `uniform sampler2D e;uniform float fade;
void main(){vec2 d=s-u,q=(u-s)*vec2(asp,1.);float r=length(q),j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))),L=0.,W=0.;
for(int i=0;i<${RAYS};i++){float f=(float(i)+j)/${RAYS}.;vec2 p=u+d*f;float w=.35+f,b=length((p-s)*vec2(asp,1.));L+=sky(p)*exp(-b*b*26.)*w;W+=w;}L/=W;
vec2 E=texture2D(e,vec2(.5)).rg;float open=E.r,shaft=L*exp(-r*2.8)*smoothstep(.0,.14,r)*(.10+.90*smoothstep(.03,.35,1.-E.g));
float line=(exp(-abs(q.y)*210.)+.28*exp(-abs(q.y)*46.))*exp(-abs(q.x)*2.6)*open;vec2 g=u-.5+(s-.5)*.62;float gh=smoothstep(.075,.068,length(g*vec2(asp*.55,1.)))*(.35+smoothstep(.03,.075,length(g*vec2(asp*.55,1.))))*open;
gl_FragColor=vec4((vec3(1.,.76,.48)*shaft*.32+vec3(.52,.74,1.)*line*.20+vec3(.45,.62,.80)*gh*.012)*fade,1.);}`);

  const grade = { exposure: 1.1, bloom: .85, saturation: 1.06, contrast: 1.04, vignette: .34, grain: .012, tint: new THREE.Color(1, 1, 1) };
  const final = pass({ m: { value: null }, b: { value: null }, w: { value: 0 }, fl: { value: 0 }, di: { value: 0 }, t: { value: 0 }, asp: { value: 1 },
    ex: { value: 1 }, bl: { value: 1 }, sa: { value: 1 }, co: { value: 1 }, vi: { value: 0 }, gr: { value: 0 }, ti: { value: new THREE.Color(1, 1, 1) }, ry: { value: null }, rk: { value: 0 }, sh: { value: new THREE.Vector3() }, hi: { value: new THREE.Vector3() } }, `
uniform sampler2D m,b,ry;uniform vec3 sh,hi;uniform float rk,w,fl,di,t,asp,ex,bl,sa,co,vi,gr;uniform vec3 ti;
vec3 aces(vec3 c){const mat3 A=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777),B=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602);
c=A*(c/.6);c=(c*(c+.0245786)-.000090537)/(c*(.983729*c+.4329510)+.238081);return clamp(B*c,0.,1.);}
float hh(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
void main(){vec2 c=u-.5;float r=length(c*vec2(asp,1.)/max(asp,1.)*1.6);vec3 o;float n=hh(gl_FragCoord.xy+fract(t)*97.);
if(w>.004){float k=w*smoothstep(.22,1.,r);vec2 st=c*k*.026;o=vec3(0.);for(int i=0;i<6;i++){float f=(float(i)+n)/6.;vec2 p=u-st*f;float ca=k*.0035;
o+=vec3(texture2D(m,p-c*ca).r,texture2D(m,p).g,texture2D(m,p+c*ca).b);}o/=6.;}else o=texture2D(m,u).rgb;
if(!(o.r+o.g+o.b>=0.))o=vec3(0.);
vec3 bb=texture2D(b,u).rgb;o+=bb*bl/(1.+max(bb.r,max(bb.g,bb.b))*bl*.3);if(rk>0.){vec2 e=.8/vec2(textureSize(ry,0));o+=(texture2D(ry,u+e).rgb+texture2D(ry,u-e).rgb+texture2D(ry,u+vec2(e.x,-e.y)).rgb+texture2D(ry,u+vec2(-e.x,e.y)).rgb)*rk*.25;}o*=ex*ti*(1.-di)*(1.-vi*smoothstep(.35,1.25,r));o*=1.+fl*.6;o+=vec3(1.,.95,.88)*(fl*fl*.10+pow(fl,6.)*3.);
o=aces(o);float l=dot(o,vec3(.2126,.7152,.0722));o=mix(vec3(l),o,sa);float s1=(1.-l)*(1.-l);o+=sh*s1*sqrt(l)+hi*l*l;o=clamp((o-.18)*co+.18,0.,1.);
o=mix(1.055*pow(o,vec3(.41666))-.055,o*12.92,vec3(lessThanEqual(o,vec3(.0031308))));gl_FragColor=vec4(o+(n-.5)*(gr+.0039),1.);}`);

  // Graded looks: offsets from the base grade. sh / hi push colour into the shadows and the highlights
  const LOOKS = {
    calm: { exposure: 0, bloom: 0, saturation: -.04, contrast: -.02, vignette: -.06, sh: [-.006, .004, .016], hi: [0, .004, .012] },
    battle: { exposure: .02, bloom: .04, saturation: .05, contrast: .07, vignette: .05, sh: [-.014, .006, .018], hi: [.035, .010, -.030] },
    laststand: { exposure: -.05, bloom: .10, saturation: -.03, contrast: .13, vignette: .20, sh: [.040, -.004, -.016], hi: [.050, .000, -.050] },
    aftermath: { exposure: -.04, bloom: .16, saturation: -.30, contrast: -.05, vignette: .10, sh: [.010, .010, .020], hi: [.020, .008, -.016] }
  }, KEYS = ['exposure', 'bloom', 'saturation', 'contrast', 'vignette'], names = Object.keys(LOOKS), want = {}, have = {}, eff = {}; names.forEach(n => { want[n] = have[n] = 0; });
  function applyLooks(dt) {
    let sum = 0; for (const n of names) { have[n] += (want[n] - have[n]) * (1 - Math.exp(-dt * 1.8)); sum += have[n]; } const f = sum > 1 ? 1 / sum : 1, U = final.uniforms;
    for (const k of KEYS) eff[k] = grade[k]; U.sh.value.set(0, 0, 0); U.hi.value.set(0, 0, 0);
    for (const n of names) { const a = have[n] * f, L = LOOKS[n]; if (a < .001) continue; for (const k of KEYS) eff[k] += L[k] * a; U.sh.value.x += L.sh[0] * a; U.sh.value.y += L.sh[1] * a; U.sh.value.z += L.sh[2] * a; U.hi.value.x += L.hi[0] * a; U.hi.value.y += L.hi[1] * a; U.hi.value.z += L.hi[2] * a; }
  }
  const sunV = new THREE.Vector3(); let sunSeen = false;
  function sunRays() { // returns strength 0..1; costs nothing while the sun is well outside the view
    sunV.copy(SUN).transformDirection(camera.matrixWorldInverse); if (sunV.z > -.12) return 0; const P = camera.projectionMatrix.elements, x = -sunV.x / sunV.z * P[0], y = -sunV.y / sunV.z * P[5], o = Math.max(Math.abs(x), Math.abs(y));
    const k = Math.max(0, Math.min(1, (1.45 - o) / .5)); if (k > 0) for (const m of [eyeM, raysM]) { m.uniforms.s.value.set(x * .5 + .5, y * .5 + .5); m.uniforms.asp.value = W / H; m.uniforms.z.value = main.depthTexture; } return k;
  }

  let W = 4, H = 4, flashV = 0, t = 0;
  const size = new THREE.Vector2();
  function setSize(w, h, pr = renderer.getPixelRatio()) {
    W = Math.max(2, Math.floor(w * pr)); H = Math.max(2, Math.floor(h * pr)); main.setSize(W, H); { const f = high ? 3 : 5; rays.setSize(Math.max(2, Math.round(W / f)), Math.max(2, Math.round(H / f))); } final.uniforms.asp.value = W / H;
    let x = W, y = H; mips.forEach((m, i) => { const f = i || high ? 2 : 4; x = Math.max(2, Math.round(x / f)); y = Math.max(2, Math.round(y / f)); m.setSize(x, y); });
  }
  const api = {
    maxSamples: samples, get samples() { return main.samples; }, set samples(n) { n = Math.min(n, samples); if (n === main.samples) return; main.samples = n; main.dispose(); },
    warp: 0, dim: 0, sun: 1, grade, hdr, target: main, setSize,
    // look('battle') or look('battle', 1) crosses over to that look; an amount below 1 sets only that weight, so several can be mixed. Changes ease over about a second
    look(name, amount) { if (!(name in LOOKS)) { if (name == null) names.forEach(n => { want[n] = 0; }); return; } if (amount === undefined || amount >= 1) names.forEach(n => { want[n] = n === name ? 1 : 0; }); else want[name] = Math.max(0, Math.min(1, amount)); },
    flash(v) { flashV = Math.min(1, Math.max(flashV, v * (calm ? .35 : 1))); },
    render(dt = 0) {
      renderer.getDrawingBufferSize(size); if (size.x !== W || size.y !== H) setSize(size.x, size.y, 1); // survives a missed resize
      t = (t + dt) % 100; flashV *= Math.exp(-7 * dt); if (flashV < .002) flashV = 0;
      perf?.begin('scene'); renderer.setRenderTarget(main); renderer.render(scene, camera); perf?.begin('post');
      const auto = renderer.autoClear, bloom = !q || q.bloom !== false; renderer.autoClear = false;
      if (bloom) {
        first.uniforms.m.value = main.texture; first.uniforms.d.value.set(1 / W, 1 / H).multiplyScalar(high ? 1 : 1.6); blit(first, mips[0]);
        for (let i = 1; i < LEVELS; i++) { const s = mips[i - 1]; down.uniforms.m.value = s.texture; down.uniforms.d.value.set(1 / s.width, 1 / s.height); blit(down, mips[i]); }
        for (let i = LEVELS - 1; i > 0; i--) { const s = mips[i]; upM.uniforms.m.value = s.texture; upM.uniforms.d.value.set(1 / s.width, 1 / s.height); upM.uniforms.k.value = .62; blit(upM, mips[i - 1]); }
      }
      const rk = api.sun > 0 ? sunRays() * api.sun : 0;
      if (rk > 0) { eyeM.uniforms.k.value = sunSeen ? 1 - Math.exp(-14 * dt) : 1; sunSeen = true; blit(eyeM, eye); raysM.uniforms.e.value = eye.texture; raysM.uniforms.fade.value = rk; blit(raysM, rays); } else sunSeen = false;
      applyLooks(dt); const U = final.uniforms; U.ry.value = rays.texture; U.rk.value = rk > 0 ? 1 : 0; U.ti.value.copy(grade.tint); U.m.value = main.texture; U.b.value = mips[0].texture; U.w.value = calm ? 0 : Math.min(1, Math.max(0, api.warp)); U.fl.value = flashV; U.di.value = Math.min(1, Math.max(0, api.dim)); U.t.value = t;
      U.ex.value = eff.exposure; U.bl.value = bloom ? eff.bloom * .5 : 0; U.sa.value = eff.saturation; U.co.value = eff.contrast; U.vi.value = eff.vignette; U.gr.value = grade.grain;
      blit(final, null); renderer.autoClear = auto; perf?.end();
    },
    dispose() { main.dispose(); main.depthTexture.dispose(); rays.dispose(); eye.dispose(); mips.forEach(m => m.dispose()); }
  };
  renderer.getDrawingBufferSize(size); setSize(size.x, size.y, 1);
  return api;
}
