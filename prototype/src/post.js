// Post chain: HDR scene target -> progressive bloom -> ACES, warp, grade -> screen. Falls back to 8 bit where half float cannot be rendered.
import * as THREE from 'three';
import { calm } from './config.js';

const VS = 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}';
const pass = (uniforms, fragmentShader, extra) => new THREE.ShaderMaterial(Object.assign({ uniforms, vertexShader: VS, fragmentShader: 'precision highp float;varying vec2 u;' + fragmentShader, depthTest: false, depthWrite: false, toneMapped: false }, extra));

export function createPost(ctx) {
  const { renderer, scene, camera, q } = ctx, high = (q?.ships || 0) > 2000, gl = renderer.getContext();
  const ext = n => { try { return !!gl.getExtension(n); } catch (e) { return false; } };
  const hdr = ext('EXT_color_buffer_float') || ext('EXT_color_buffer_half_float'), type = hdr ? THREE.HalfFloatType : THREE.UnsignedByteType;
  if (hdr) ext('OES_texture_half_float_linear');
  const samples = high ? Math.min(4, renderer.capabilities.maxSamples || 0) : 0, LEVELS = high ? 6 : 5;
  const rt = (depth, s) => new THREE.WebGLRenderTarget(4, 4, { type, depthBuffer: depth, stencilBuffer: false, samples: s, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false });
  const main = rt(true, samples), mips = Array.from({ length: LEVELS }, () => rt(false, 0));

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

  const grade = { exposure: 1.1, bloom: .85, saturation: 1.06, contrast: 1.04, vignette: .34, grain: .012, tint: new THREE.Color(1, 1, 1) };
  const final = pass({ m: { value: null }, b: { value: null }, w: { value: 0 }, fl: { value: 0 }, di: { value: 0 }, t: { value: 0 }, asp: { value: 1 },
    ex: { value: 1 }, bl: { value: 1 }, sa: { value: 1 }, co: { value: 1 }, vi: { value: 0 }, gr: { value: 0 }, ti: { value: grade.tint } }, `
uniform sampler2D m,b;uniform float w,fl,di,t,asp,ex,bl,sa,co,vi,gr;uniform vec3 ti;
vec3 aces(vec3 c){const mat3 A=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777),B=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602);
c=A*(c/.6);c=(c*(c+.0245786)-.000090537)/(c*(.983729*c+.4329510)+.238081);return clamp(B*c,0.,1.);}
float hh(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
void main(){vec2 c=u-.5;float r=length(c*vec2(asp,1.)/max(asp,1.)*1.6);vec3 o;float n=hh(gl_FragCoord.xy+fract(t)*97.);
if(w>.004){float k=w*smoothstep(.22,1.,r);vec2 st=c*k*.026;o=vec3(0.);for(int i=0;i<6;i++){float f=(float(i)+n)/6.;vec2 p=u-st*f;float ca=k*.0035;
o+=vec3(texture2D(m,p-c*ca).r,texture2D(m,p).g,texture2D(m,p+c*ca).b);}o/=6.;}else o=texture2D(m,u).rgb;
if(!(o.r+o.g+o.b>=0.))o=vec3(0.);
vec3 bb=texture2D(b,u).rgb;o+=bb*bl/(1.+max(bb.r,max(bb.g,bb.b))*bl*.3);o*=ex*ti*(1.-di)*(1.-vi*smoothstep(.35,1.25,r));o*=1.+fl*.6;o+=vec3(1.,.95,.88)*(fl*fl*.10+pow(fl,6.)*3.);
o=aces(o);float l=dot(o,vec3(.2126,.7152,.0722));o=mix(vec3(l),o,sa);o=clamp((o-.18)*co+.18,0.,1.);
o=mix(1.055*pow(o,vec3(.41666))-.055,o*12.92,vec3(lessThanEqual(o,vec3(.0031308))));gl_FragColor=vec4(o+(n-.5)*(gr+.0039),1.);}`);

  let W = 4, H = 4, flashV = 0, t = 0;
  const size = new THREE.Vector2();
  function setSize(w, h, pr = renderer.getPixelRatio()) {
    W = Math.max(2, Math.floor(w * pr)); H = Math.max(2, Math.floor(h * pr)); main.setSize(W, H); final.uniforms.asp.value = W / H;
    let x = W, y = H; mips.forEach((m, i) => { const f = i || high ? 2 : 4; x = Math.max(2, Math.round(x / f)); y = Math.max(2, Math.round(y / f)); m.setSize(x, y); });
  }
  const api = {
    warp: 0, dim: 0, grade, hdr, target: main, setSize,
    flash(v) { flashV = Math.min(1, Math.max(flashV, v * (calm ? .35 : 1))); },
    render(dt = 0) {
      renderer.getDrawingBufferSize(size); if (size.x !== W || size.y !== H) setSize(size.x, size.y, 1); // survives a missed resize
      t = (t + dt) % 100; flashV *= Math.exp(-7 * dt); if (flashV < .002) flashV = 0;
      renderer.setRenderTarget(main); renderer.render(scene, camera);
      const auto = renderer.autoClear, bloom = !q || q.bloom !== false; renderer.autoClear = false;
      if (bloom) {
        first.uniforms.m.value = main.texture; first.uniforms.d.value.set(1 / W, 1 / H).multiplyScalar(high ? 1 : 1.6); blit(first, mips[0]);
        for (let i = 1; i < LEVELS; i++) { const s = mips[i - 1]; down.uniforms.m.value = s.texture; down.uniforms.d.value.set(1 / s.width, 1 / s.height); blit(down, mips[i]); }
        for (let i = LEVELS - 1; i > 0; i--) { const s = mips[i]; upM.uniforms.m.value = s.texture; upM.uniforms.d.value.set(1 / s.width, 1 / s.height); upM.uniforms.k.value = .62; blit(upM, mips[i - 1]); }
      }
      const U = final.uniforms; U.m.value = main.texture; U.b.value = mips[0].texture; U.w.value = calm ? 0 : Math.min(1, Math.max(0, api.warp)); U.fl.value = flashV; U.di.value = Math.min(1, Math.max(0, api.dim)); U.t.value = t;
      U.ex.value = grade.exposure; U.bl.value = bloom ? grade.bloom * .5 : 0; U.sa.value = grade.saturation; U.co.value = grade.contrast; U.vi.value = grade.vignette; U.gr.value = grade.grain; U.ti.value = grade.tint;
      blit(final, null); renderer.autoClear = auto;
    },
    dispose() { main.dispose(); mips.forEach(m => m.dispose()); }
  };
  renderer.getDrawingBufferSize(size); setSize(size.x, size.y, 1);
  return api;
}
