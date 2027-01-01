// Core Ignition: the first planetary deletion method, from reading a shaft to getting clear.
//   ready -> dive -> seed -> hold -> escape -> done, and hold -> ready again when the shaft is lost.
// It owns its own rules, the shaft you fly through and what the defenders do about it. Numbers are in rules.js (T.ign), text in LINES.
import * as THREE from 'three';
import { WORLD, COL, calm } from './config.js';
import { T, LINES } from './rules.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), ease = x => x * x * (3 - 2 * x), TAU = Math.PI * 2;
const C = T.ign, R = C.radius, UP = V(0, 1, 0), GATES = 9;

// What a gate leaves open, in metres from its edge: above 0 is open. The shader below holds the same four shapes.
export function gateOpen(k, x, y) {
  const c = Math.cos(k.a), s = Math.sin(k.a), u = x * c + y * s;
  return k.kind === 0 ? u + 40 : k.kind === 1 ? 185 - Math.hypot(x - 175 * c, y - 175 * s) : k.kind === 2 ? Math.abs(u) - 120 : 125 - Math.abs(u - 130);
}

export function createIgnition(ctx, g, api) { // api: { hold, drain, feed, axes, setEnd }
  const { P, S, F, X, post, A, H, I } = g, { scene } = ctx;
  const q1 = new THREE.Quaternion(), m1 = new THREE.Matrix4(), a = V(), b = V(), c = V();

  // ---------- The shaft ----------
  const OUT = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n';
  const HOT = 'vec3 hot(float h){h=max(h,0.);return vec3(2.6*h,.95*h*h,.34*h*h*h*h)*(.35+h);}';
  const U = { t: { value: 0 }, det: P.det, depth: { value: 1 }, core: { value: 0 }, px: { value: 1 } };
  const root = new THREE.Group(); root.visible = false; scene.add(root);
  const tubeG = new THREE.CylinderGeometry(R, R, 1, 64, 1, true).translate(0, -.5, 0);
  const tube = new THREE.Mesh(tubeG, new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: U,
    vertexShader: 'varying vec2 u;varying vec3 p;uniform float depth;void main(){u=vec2(uv.x,-position.y*depth);vec4 w=modelMatrix*vec4(position.x,position.y*depth,position.z,1.);p=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}',
    fragmentShader: `precision highp float;uniform sampler2D det;uniform float t,depth,core;varying vec2 u;varying vec3 p;${HOT}
    float h1(vec2 v){return fract(sin(dot(v,vec2(41.3,289.1)))*43758.5);}
    float line(float x,float w){float f=fwidth(x);return (1.-smoothstep(w,w+f*1.5,abs(fract(x-.5)-.5)))*clamp(w*4./max(f,1e-5),0.,1.);}
    void main(){float y=u.y,L=distance(cameraPosition,p),k=y/depth;vec3 n1=texture2D(det,vec2(u.x*3.,y/2400.)).rgb,n2=texture2D(det,vec2(u.x*12.,y/520.)).rgb;
      float rock=smoothstep(.20,.34,k+(n1.x-.5)*.16);
      // the bored part: plating, ribs, lamps
      vec2 g=vec2(u.x*36.,y/110.),id=floor(g);float tone=mix(h1(id),.5,smoothstep(.3,1.2,fwidth(g.y))),seam=max(line(g.x,.03),line(g.y,.035));
      vec3 steel=vec3(.045,.052,.058)*(.5+tone*.9+n2.x*.4)*(1.-.7*seam);
      float rib=line(y/660.,.035);steel=mix(steel,vec3(.10,.09,.08),rib);
      float lamp=line(u.x*6.,.012)*step(.35,fract(y/165.));float run=exp(-6.*fract(y/3300.-t*.9));
      steel+=vec3(1.25,.55,.17)*(lamp*(.55+2.2*run)+rib*line(u.x*48.,.18)*.6);
      // the melted part: glassy walls, magma in the cracks
      float cr=abs(n1.y-.5)*2.,cr2=abs(n2.y-.5)*2.;float heat=smoothstep(.16,.0,cr)*.75+smoothstep(.13,.0,cr2)*.35;
      vec3 stone=vec3(.055,.036,.03)*(.4+n2.z*1.3)*(.6+n1.z)+hot(heat*(.35+.95*k)*(.75+.25*sin(t*2.+n1.x*20.)));
      float ring=line(y/1650.,.012);stone+=vec3(1.3,.5,.14)*ring*.8;
      vec3 col=mix(steel,stone,rock);col*=.25+.75*exp(-L/2600.);
      vec3 glow=mix(hot(.42+.45*k),vec3(1.5,1.9,2.5),core);
      col+=glow*(1.-exp(-max(L-900.,0.)/mix(26000.,7000.,k)))*(.35+.65*k);
      gl_FragColor=vec4(col,1.);${OUT}}` }));
  tube.frustumCulled = false; root.add(tube);
  // The far end: the core itself
  const CORE = 1500, coreM = new THREE.ShaderMaterial({ uniforms: U, vertexShader: 'varying vec3 d,p,n;void main(){d=position;n=normalize(mat3(modelMatrix)*normal);vec4 w=modelMatrix*vec4(position,1.);p=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}',
    fragmentShader: `precision highp float;uniform sampler2D det;uniform float t,core;varying vec3 d,p,n;${HOT}void main(){vec3 k=normalize(d);float a=texture2D(det,k.xz*.9+t*.012).y,b=texture2D(det,k.zy*1.7-t*.02).x,f=max(dot(normalize(n),normalize(cameraPosition-p)),0.);float h=.12+1.5*a*b+.18*f;vec3 c=mix(hot(h)*.75,vec3(.34,.62,1.15)*(.25+1.6*h*h),core);c+=mix(vec3(1.1,.36,.08),vec3(.5,1.,2.),core)*pow(1.-f,3.);gl_FragColor=vec4(c,1.);${OUT}}` });
  const core = new THREE.Mesh(new THREE.SphereGeometry(CORE, 48, 32), coreM); core.frustumCulled = false; root.add(core);
  const cave = new THREE.Mesh(new THREE.SphereGeometry(4600, 48, 32), new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: U, vertexShader: coreM.vertexShader,
    fragmentShader: `precision highp float;uniform sampler2D det;uniform float t,core;varying vec3 d,p,n;${HOT}void main(){vec3 k=normalize(d);vec3 a=texture2D(det,k.xy*1.3+k.z).rgb,b=texture2D(det,k.zy*4.+k.x*2.).rgb;float cr=smoothstep(.2,0.,abs(a.y-.5)*2.);vec3 c=vec3(.07,.04,.03)*(.3+b.z)+hot(cr*.8+.22*b.x);c+=mix(vec3(.35,.10,.02),vec3(.3,.55,.95),core)*(.35+.65*a.x);gl_FragColor=vec4(c,1.);${OUT}}` }));
  cave.frustumCulled = false; root.add(cave);
  // Gates: a plate with a hole, three skins deep so its edge has thickness
  const plateG = new THREE.CircleGeometry(R, 40).rotateX(-Math.PI / 2), gateV = 'varying vec2 u;varying vec3 p;void main(){u=vec2(position.x,-position.z);vec4 w=modelMatrix*vec4(position,1.);p=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}';
  const gateF = `precision highp float;uniform float kind,an,skin,heat;varying vec2 u;varying vec3 p;float h1(vec2 v){return fract(sin(dot(v,vec2(41.3,289.1)))*43758.5);}
    void main(){float c=cos(an),s=sin(an),q=u.x*c+u.y*s;float o=kind<.5?q+40.:kind<1.5?185.-length(u-175.*vec2(c,s)):kind<2.5?abs(q)-120.:125.-abs(q-130.);if(o>0.)discard;
      vec2 r=vec2(q,-u.x*s+u.y*c);vec2 id=floor(r/52.),f=abs(fract(r/52.)-.5);float seam=smoothstep(.47,.49,max(f.x,f.y));float L=distance(cameraPosition,p);
      vec3 col=vec3(.075,.08,.085)*(.45+.8*h1(id))*(1.-.7*seam)*(1.+1.6*exp(-L/500.));float edge=exp(o/7.),band=smoothstep(-46.,-40.,o)*smoothstep(-16.,-20.,o)*step(.5,fract((r.x+r.y)/44.));
      col=mix(col,vec3(.42,.17,.05),band*.8);col+=mix(vec3(2.3,1.05,.32),vec3(2.6,.5,.15),heat)*edge*(skin<.5?1.7:.8)*(1.+L/2500.);col*=skin<.5?1.:.55;gl_FragColor=vec4(col,1.);${OUT}}`;
  const gates = Array.from({ length: GATES }, () => {
    const m = [0, 1, 2].map(i => { const x = new THREE.Mesh(plateG, new THREE.ShaderMaterial({ uniforms: { kind: { value: 0 }, an: { value: 0 }, skin: { value: i }, heat: { value: 0 } }, vertexShader: gateV, fragmentShader: gateF })); x.frustumCulled = false; root.add(x); return x; });
    return { m, on: false, d: 0, kind: 0, a: 0, w: 0, gone: false };
  });
  // The seed: a point nothing reflects from, with light bent round it
  const seedM = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { k: { value: 1 } },
    vertexShader: 'varying vec2 u;void main(){u=position.xy;vec4 v=modelViewMatrix*vec4(0.,0.,0.,1.);v.xy+=position.xy*length(modelMatrix[0].xyz);gl_Position=projectionMatrix*v;}',
    fragmentShader: `uniform float k;varying vec2 u;void main(){float r=length(u);if(r>1.)discard;float d=smoothstep(.27,.24,r),g=exp(-pow((r-.29)/.03,2.))*2.6+exp(-r*5.)*.5*smoothstep(1.,.5,r);gl_FragColor=vec4(vec3(.75,.95,1.25)*g*k*(1.-d),d);${OUT}}` }));
  seedM.frustumCulled = false; seedM.renderOrder = 20; seedM.visible = false; root.add(seedM);

  // ---------- State ----------
  const ig = {
    phase: 'ready', t: 0, k: 0, shaft: 1, tap: null, def: null, s: 0, x: 0, y: 0, tx: 0, ty: 0, v: 0, armed: false, clean: 0, hits: 0, crews: [], crewT: 0, left: 0, clear: false, cam: null, gates, lost: 0, planted: false, said: {},
    down: V(0, -1, 0), get heat() { return U.core.value; }, get inside() { return ig.phase === 'dive' || ig.phase === 'seed'; }, get safe() { return ig.inside || ig.phase === 'escape'; }, // nothing can end the run here
    traits: tap => C.taps[tap.index]
  };
  const n = V(), ex = V(), ez = V(), once = (k, f) => { if (!ig.said[k]) { ig.said[k] = 1; f(); } };
  const place = (s, x, y, out) => out.copy(ig.tap.pos).addScaledVector(n, -s).addScaledVector(ex, x).addScaledVector(ez, -y);
  function away() { for (let i = 0; i < 4; i++) X.beam('cut' + i, null); for (const f of ig.crews) f.cut = false; ig.crews.length = 0; }
  function show(on) { root.visible = on; P.group.visible = !on; if (ig.tap) ig.tap.obj.visible = !on; post.sun = on ? 0 : 1; X.chain(0); X.entry(0); }

  ig.reset = () => { away(); if (ig.tap) show(false); Object.assign(ig, { phase: 'ready', t: 0, k: 0, shaft: 1, tap: null, def: null, crewT: 0, left: 0, clear: false, cam: null, clean: 0, hits: 0, lost: 0, planted: false, said: {} }); seedM.visible = false; U.core.value = 0; P.rate = 1; S.taps.forEach(t => { t.obj.visible = true; }); };
  ig.describe = tap => { const d = C.taps[tap.index]; return `${tap.name}: ${d.name.toLowerCase()}, ${d.gates} gates. The seed needs ${d.hold} seconds.`; };

  // ---------- Dive ----------
  ig.canPrepare = tap => tap.alive && tap.det === 3;
  ig.begin = tap => {
    ig.tap = tap; ig.def = C.taps[tap.index]; ig.phase = 'dive'; ig.t = 0; ig.s = 60; ig.v = C.fast; ig.x = ig.y = ig.tx = ig.ty = 0; ig.armed = I.z < .3; ig.clean = ig.hits = 0;
    n.copy(tap.pos).normalize(); ig.down.copy(n).negate(); q1.setFromUnitVectors(UP, n); ex.set(1, 0, 0).applyQuaternion(q1); ez.set(0, 0, 1).applyQuaternion(q1); root.position.copy(tap.pos); root.quaternion.copy(q1);
    const D = ig.def.depth; U.depth.value = D; U.core.value = 0; core.position.set(0, -D - 3400, 0); cave.position.set(0, -D - 3900, 0);
    const N = Math.min(GATES, ig.def.gates), first = 4600, gap = (D - first - 2600) / Math.max(1, N - 1); let kind = -1;
    gates.forEach((o, i) => { o.on = i < N; o.gone = false; o.d = first + i * gap; do { o.kind = Math.floor(Math.random() * 4); } while (o.kind === kind); kind = o.kind; if (i === 0) o.kind = 0; o.a = Math.random() * TAU; o.w = i < 2 ? 0 : (Math.random() < .5 ? -1 : 1) * (.15 + .3 * i / N) * ig.def.spin; o.m.forEach((m, j) => { m.visible = o.on; m.position.y = -o.d - j * 26; m.material.uniforms.kind.value = o.kind; m.material.uniforms.heat.value = i / N; }); });
    g.tethers = 0; g.shellOn = false; g.cam = null; g.lance = 0; g.sel = g.selForm = g.scanE = null; X.mine.clear(); X.foe.clear(); for (const cl of g.clouds) { cl.life = 0; X.cloud(cl.id, null); cl.on = false; } for (let i = 0; i < 6; i++) X.beam('t' + i, null); X.beam('lance', null);
    show(true); I.dx = I.dy = 0; post.flash(.7); g.shake = 1; A.play('breach'); H.title('The shaft', 'Steer through the openings. Holding Strike breaks gates, at a price', 3.4); g.radio('dive', 0, true);
  };
  function dive(dt) {
    const D = ig.def.depth, want = I.push && !g.starved; g.boosting = want; if (want) api.drain(C.burn * dt); else api.feed(T.regen * .8 * dt); if (g.starved && g.energy > T.restart) g.starved = false;
    ig.v += ((want ? C.fast : C.slow) - ig.v) * (1 - Math.exp(-2.2 * dt));
    // Look moves you across the shaft; so does the stick. Forward counts as up only once it has been let go after the plunge.
    if (I.z < .3) ig.armed = true; const lx = I.dx, ly = I.dy; I.dx = I.dy = 0; ig.tx += -lx * C.look + I.x * C.side * dt; ig.ty += ly * C.look + clamp(I.y + (ig.armed ? I.z : 0), -1, 1) * C.side * dt;
    const l = Math.hypot(ig.tx, ig.ty), lim = R - 38; if (l > lim) { ig.tx *= lim / l; ig.ty *= lim / l; }
    const k = 1 - Math.exp(-10 * dt), ox = ig.x, oy = ig.y; ig.x += (ig.tx - ig.x) * k; ig.y += (ig.ty - ig.y) * k; const s0 = ig.s; ig.s += ig.v * dt;
    if (Math.hypot(ig.x, ig.y) > lim - 6 && ig.v > 0) { api.drain(4 * dt); if (Math.random() < dt * 40) X.burst(place(ig.s + 30, ig.x * 1.08, ig.y * 1.08, a), { n: 2, speed: 260, size: 3, life: .3, color: COL.gold }); }
    for (const o of gates) { if (!o.on) continue; o.a += o.w * dt; for (const m of o.m) m.material.uniforms.an.value = o.a; if (o.gone || s0 > o.d || ig.s < o.d) continue;
      if (gateOpen(o, ig.x, ig.y) > -14) { o.gone = true; ig.clean++; api.feed(C.clean); A.play('gate', { k: .5 + ig.clean / 16 }); H.hit('bolt'); continue; }
      place(o.d, ig.x, ig.y, a); ig.hits++;
      if (want) { o.gone = true; for (const m of o.m) m.visible = false; api.drain(C.smash); api.hold(3); ig.v *= .62; X.explosion(a, 2.2, { color: COL.ember, ring: false, debris: true }); A.play('bigRam', { k: .8 }); g.shake = 1; post.flash(.25); H.say('Straight through. That cost you.', 1.4, 'danger'); }
      else { ig.s = o.d - 50; ig.v = -C.slow * .55; api.hold(4); A.play('ram', { k: .8 }); g.shake = .7; X.burst(a, { n: 14, speed: 500, size: 6, life: .5, color: COL.gold }); H.say('Blocked. Line up with the opening, or hold Strike to break through.', 2, 'danger'); }
    }
    const vx = (ig.x - ox) / Math.max(dt, .001), vy = (ig.y - oy) / Math.max(dt, .001); aimDown(vx, vy, dt); g.bank += (clamp(-vx / 900, -.6, .6) - g.bank) * (1 - Math.exp(-6 * dt)); place(ig.s, ig.x, ig.y, g.pos); g.old.copy(g.pos); g.vel.copy(n).multiplyScalar(-ig.v).addScaledVector(ex, vx).addScaledVector(ez, -vy);
    if (ig.s > D * .55) once('half', () => g.radio('deep', 0, true));
    if (ig.s >= D) { ig.phase = 'seed'; ig.t = 0; g.boosting = false; H.title('', '', 0); }
  }
  function aimDown(vx, vy, dt) { a.copy(n).multiplyScalar(-1).addScaledVector(ex, clamp(vx / 3800, -.22, .22)).addScaledVector(ez, clamp(-vy / 3800, -.22, .22)); m1.lookAt(b.set(0, 0, 0), a, c.copy(ez).negate()); q1.setFromRotationMatrix(m1); g.quat.slerp(q1, 1 - Math.exp(-14 * dt)); api.axes(); }

  // ---------- The seed ----------
  function seed(dt) {
    const D = ig.def.depth, t = ig.t; I.dx = I.dy = 0; g.vel.copy(n).multiplyScalar(-Math.max(0, 1500 * (1 - t / 1.2))); ig.s += g.vel.length() * dt; ig.x *= Math.exp(-3 * dt); ig.y *= Math.exp(-3 * dt); place(ig.s, ig.x, ig.y, g.pos); g.old.copy(g.pos); aimDown(0, 0, dt);
    // Watched from beside: a mirror the size of a truck, and the heart of a world
    const w = .35 + t * .16; ig.cam ||= { pos: V(), look: V(), up: V() }; ig.cam.up.copy(n); ig.cam.pos.copy(g.pos).addScaledVector(n, 13).addScaledVector(ex, 17 * Math.cos(w)).addScaledVector(ez, 17 * Math.sin(w)); ig.cam.look.copy(g.pos).addScaledVector(n, -7);
    const fall = clamp((t - 1) / 1.7, 0, 1); seedM.visible = t > .8 && fall < 1; place(ig.s + 9 + (D + 1900 - ig.s) * fall ** 3, ig.x, ig.y, a); root.worldToLocal(seedM.position.copy(a)); seedM.scale.setScalar(2.4 + 420 * fall ** 3);
    if (t > .8) once('seed' + ig.tap.index, () => { A.play('seed'); }); if (fall >= 1) once('lit' + ig.tap.index, () => { A.play('impactPlanet'); post.flash(calm ? .2 : .4); g.shake = 1; H.title('The core is lit', '', 1.6); }); U.core.value += ((fall >= 1 ? 1 : 0) - U.core.value) * (1 - Math.exp(-3.4 * dt));
    post.dim = clamp((t - 3.9) / .5, 0, 1); if (t > 4.5) surface();
  }
  function surface() { // out the way it came, with the ground lit from below
    ig.phase = 'hold'; ig.t = 0; ig.cam = null; ig.shaft = 1; ig.crewT = 2.5 / (1 + ig.lost); ig.planted = true; seedM.visible = false; show(false); post.dim = 0; post.flash(calm ? .25 : .5);
    g.pos.copy(ig.tap.pos).addScaledVector(n, 2700); g.old.copy(g.pos); g.vel.copy(n).multiplyScalar(5200); g.acc.set(0, 0, 0); m1.lookAt(b.set(0, 0, 0), n, c.copy(ez).negate()); g.quat.setFromRotationMatrix(m1); api.axes(); g.inside = g.breached = true; g.energy = T.energy; g.starved = false; g.contain = Math.min(g.contain, 40); g.shake = 1; g.chain = 0; g.yawV = g.pitchV = 0;
    P.ignite(ig.k * C.glow, n); X.explosion(a.copy(ig.tap.pos).addScaledVector(n, 200), 3.5, { color: COL.magma, ring: true, debris: true }); A.play('breach'); H.title('Hold the shaft open', 'Cutting crews are coming to collapse it', 4); g.radio('seeded', 0, true);
  }

  // ---------- Hold: the shaft is the only thing feeding the seed, and they know it ----------
  const slot = (i, out) => { const w = i * 2.1 + .6; return out.copy(ig.tap.pos).addScaledVector(n, 3300 + i * 650).addScaledVector(ex, Math.cos(w) * 1500).addScaledVector(ez, Math.sin(w) * 1500); };
  function callCrew() {
    const used = ig.crews.map(f => f.cutSlot), i = [0, 1, 2, 3].find(k => !used.includes(k)), at = slot(i, V()); let best = null, bd = 15000;
    for (const f of F.formations) { if (f.cut || f.kind === 'sapper' || f.subverted > 0 || f.busy > 0 || g.nerve?.away(f) || f.alive < g.unit * .4) continue; const d = f.center.distanceTo(at); if (d > 6000 && d < bd) { bd = d; best = f; } }
    if (!best) { const w = Math.random() * TAU; best = F.spawn({ n: Math.floor(g.unit * .8), at: a.copy(ig.tap.pos).addScaledVector(n, 5000).addScaledVector(ex, Math.cos(w) * 7500).addScaledVector(ez, Math.sin(w) * 7500).clone(), shape: 'disc', kind: Math.random() < .3 ? 'bulwark' : 'dart', tag: 'crew', order: 'hold' }); }
    if (!best) return; Object.assign(best, { cut: true, cutSlot: i, cutN: best.alive, engaged: false, shell: false, busy: 0, flank: false, solo: false, plan: '' }); F.order(best, 'hold', { at, face: n, r: 620 }); ig.crews.push(best);
    once('crew', () => { H.say('A cutting crew is on its way to the shaft. Break it up.', 3.4, 'danger'); }); g.radio('crew', 30);
  }
  function holdOpen(dt) {
    const D = ig.def, was = ig.k; ig.k = Math.min(1, ig.k + dt / D.hold); P.ignite(ig.k * C.glow, n);
    if ((ig.crewT -= dt) <= 0) { ig.crewT = C.crewGap / (1 + .5 * ig.lost) / (1 + .12 * (g.save.level - 1)); if (ig.crews.length < Math.min(4, C.crews + ig.lost + (g.save.level > 2 ? 1 : 0))) callCrew(); }
    let cut = 0; for (let i = ig.crews.length - 1; i >= 0; i--) { const f = ig.crews[i];
      if (f.alive < Math.max(3, f.cutN * C.rout) || f.subverted > 0) { f.cut = false; X.beam('cut' + f.cutSlot, null); ig.crews.splice(i, 1); if (f.alive && !(f.subverted > 0)) F.order(f, 'scatter', {}); g.energy = Math.min(T.energy, g.energy + 25); H.say('Crew broken', 1.8, 'good'); continue; }
      const on = f.center.distanceTo(slot(f.cutSlot, a)) < 1500; f.cutting = on; if (on) { cut += C.cut * f.alive / f.cutN; X.beam('cut' + f.cutSlot, { from: f.center, to: c.copy(ig.tap.pos).addScaledVector(n, 150), width: 34, color: COL.danger, alpha: .8 }); } else X.beam('cut' + f.cutSlot, null); }
    ig.cutting = cut > 0; ig.shaft = clamp(ig.shaft + (cut ? -cut * D.weak * (1 + C.bold * ig.lost) : C.mend) * dt / 100, 0, 1); ig.tap.setDamage(.3 + .7 * ig.shaft);
    if (cut) once('cut', () => { H.say('They are cutting the shaft. Kill the crews above it.', 3.4, 'danger'); }); if (ig.shaft < .35) once('weak' + ig.lost, () => { H.say('The shaft is failing', 2.4, 'danger'); A.play('adapt'); });
    [.25, .5, .75].forEach((m, i) => { if (was < m && ig.k >= m) { tremor(); H.title(['The mantle is turning over', 'Continents are moving', 'The crust is opening'][i], '', 2.6); g.radio('grow' + (i + 1), 0, true); } });
    if (ig.shaft <= 0) return interrupt(); if (ig.k >= 1) commit();
  }
  function tremor() { A.play('impactPlanet'); g.shake = Math.max(g.shake, .8); post.flash(.15); for (let i = 0; i < 2; i++) { a.randomDirection().multiplyScalar(.5).add(n).normalize(); P.scar(a.clone(), .6 + ig.k * .4); X.explosion(b.copy(a).multiplyScalar(WORLD.planetR + 300), 10, { color: COL.magma, ring: true, debris: true }); } F.within(b.copy(n).multiplyScalar(WORLD.planetR + 1500), 1400, i => F.kill(i, a.copy(n).multiplyScalar(900), 'wave')); }
  function interrupt() { // the shaft is gone, but part of what the seed became stays down there
    away(); ig.phase = 'ready'; ig.lost++; ig.k *= C.keep; ig.tap.destroy(n); X.explosion(ig.tap.pos, 14, { color: COL.magma, ring: true, debris: true }); A.play('anchorDown'); g.shake = 1; const open = S.taps.filter(t => t.alive).length; P.ignite(ig.k * C.glow, n);
    if (!open) { api.setEnd('contained'); g.sealed3 = true; return; } H.title('The shaft collapsed', `The seed sleeps. ${open} ${open > 1 ? 'taps' : 'tap'} left to reach it`, 4.4); g.radio('sealed', 0, true); ig.said.cut = 0;
  }

  // ---------- Point of no return ----------
  function commit() {
    away(); ig.phase = 'escape'; ig.left = C.escape; ig.clear = false; ig.tap.destroy(n); P.rate = C.escapeRate; P.breakup(n.clone(), n.clone(), C.glow); g.energy = T.energy; g.starved = false; post.flash(calm ? .4 : 1); g.shake = 1; A.play('impactPlanet'); X.shock(ig.tap.pos, 11000, 1.6, COL.magma);
    H.title('Point of no return', 'Look away from Hespera. Hold Strike, let go, again', 4); g.radio('noreturn', 0, true); for (const f of F.formations) F.order(f, 'scatter', {}); S.wardens.forEach(w => { w.stun = Math.max(w.stun || 0, 3); });
  }
  function escape(dt) {
    const l0 = ig.left; ig.left -= dt; const d = g.pos.length(); g.shake = Math.max(g.shake, calm ? 0 : .22 + .25 * (1 - ig.left / C.escape));
    if (l0 > 5.8 && ig.left <= 5.8) A.play('breakup'); // its blow lands when the crust lets go
    if (l0 > 7 && ig.left <= 7) g.radio('families', 0, true);
    if (!ig.clear && d > C.clear) { ig.clear = true; g.save.points += T.gain.clear; H.say(`Clear. ${T.gain.clear} evolution points.`, 3, 'good'); A.play('evolve'); }
    if (ig.left <= 0) { g.entry = n.clone(); api.setEnd('won'); }
  }

  /** Where to steer: the nearest point with room in the next opening, as it will stand when the probe gets there. p in the world, x and y across the shaft */
  const M = 70, goal = { x: 0, y: 0, p: V(), last: false };
  ig.way = () => {
    if (ig.phase !== 'dive') return null; let o = null; for (const q of gates) if (q.on && !q.gone && q.d > ig.s && (!o || q.d < o.d)) o = q; goal.last = !o; if (!o) { goal.x = goal.y = 0; place(ig.def.depth, 0, 0, goal.p); return goal; }
    const an = o.a + o.w * (o.d - ig.s) / Math.max(800, ig.v), cs = Math.cos(an), sn = Math.sin(an); let u = ig.tx * cs + ig.ty * sn, v = -ig.tx * sn + ig.ty * cs;
    if (o.kind === 0) u = Math.max(u, M - 40); else if (o.kind === 1) { const l = Math.hypot(u - 175, v), k = l > 185 - M ? (185 - M) / l : 1; u = 175 + (u - 175) * k; v *= k; } else if (o.kind === 2) u = (u < 0 ? -1 : 1) * Math.max(Math.abs(u), 120 + M); else u = clamp(u, 130 - 125 + M, 130 + 125 - M);
    const lim = R - 60; u = clamp(u, -lim, lim); const w = Math.sqrt(lim * lim - u * u); v = clamp(v, -w, w); goal.x = u * cs - v * sn; goal.y = u * sn + v * cs; place(o.d, goal.x, goal.y, goal.p); return goal;
  };
  /** While inside the planet the encounter outside stands still for you. Returns true when it has taken the frame. */
  ig.step = dt => { if (!ig.inside) return false; ig.t += dt; U.t.value += dt; (ig.phase === 'dive' ? dive : seed)(dt); return true; };
  ig.tick = dt => { ig.t += dt; if (ig.phase === 'hold') holdOpen(dt); else if (ig.phase === 'escape') escape(dt); };
  ig.leave = () => { if (root.visible) show(false); away(); ig.cam = null; };
  ig.objective = () => {
    if (ig.phase === 'dive') return ['Reach the core', `${Math.max(0, (ig.def.depth - ig.s) / 1000).toFixed(0)} km to go`]; if (ig.phase === 'seed') return ['', ''];
    if (ig.phase === 'hold') { const k = ig.crews.length; return ['Keep the shaft open', k ? `Destroy the cutting ${k > 1 ? 'crews' : 'crew'} above it` : 'The seed is growing']; }
    if (ig.phase === 'escape') return ig.clear ? ['Clear. Look back', ''] : ['Get clear of Hespera', `${Math.max(0, Math.ceil((C.clear - g.pos.length()) / 1000))} km more, ${Math.max(0, Math.ceil(ig.left))} seconds`];
    const best = S.taps.some(t => t.alive && t.det === 3); return best ? ['Dive into the core tap', 'Strike it'] : ['Scan a core tap to read its shaft', I.touch ? 'Aim at it and tap Scan' : 'F, or right mouse'];
  };
  ig.warm = () => { root.visible = true; for (const o of gates) o.m[0].visible = true; }; ig.cool = () => { root.visible = false; };
  return ig;
}
