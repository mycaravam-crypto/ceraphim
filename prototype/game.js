/* Ceraphim. Sections: settings, renderer, sky, models, effects, input, audio, rules, loop. */
{
const $ = id => document.getElementById(id);
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), rnd = (a, b) => a + Math.random() * (b - a);
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
let touch = matchMedia('(pointer:coarse)').matches;

function fail(text) { $('start').textContent = 'Cannot start'; $('keys').textContent = text; }
function boot() {

// ---------- Balance: change the feel of the game here ----------
const T = {
  cruise: 700, over: 2400, accel: 2.4,                  // flight assist on, m/s
  free: { acc: 420, overA: 1100, top: 1500, over: 3000 }, // flight assist off
  spec: { acc: 100, overA: 300, top: 10000, over: 50000 }, // architecture doc 2.1; overdrive thrust = 3x is my reading
  regen: 15, drive: 6, shotCost: 2, scanCost: 12,       // energy per second or per use; overdrive costs 3x drive
  mass: .0012, breach: 1700,                            // effective mass for impacts; shield breach speed
  resist: { drone: 1, node: 4, station: 3.5 }, hitCap: { drone: 9, node: 1.2, station: .35 },
  boltSpeed: 3200, boltDamage: 24, fireGap: .13, reserve: .5, // auto-fire never spends the last half: that is overdrive's
  droneHP: 140, nodeHP: 440, stationHP: 2400,
  droneSpeed: 420, enemyBolt: 1100, droneHit: 7, nodeHit: 9, stationHit: 7,
  range: 2600, detect: 4200, bounds: 8500, shieldR: 640
};

// ---------- Settings ----------
const opt = { auto: touch, assist: true, chase: false, spec: false, inv: false, snd: true, sens: 1 };
try { Object.assign(opt, JSON.parse(localStorage.getItem('ceraphim-opt2') || '{}')); } catch (e) {}
const save = () => { try { localStorage.setItem('ceraphim-opt2', JSON.stringify(opt)); } catch (e) {} };
for (const [id, k] of [['oAuto','auto'],['oAssist','assist'],['oSpec','spec'],['oChase','chase'],['oInv','inv'],['oSnd','snd'],['oSens','sens']]) {
  const e = $(id), box = e.type === 'checkbox';
  if (box) e.checked = opt[k]; else e.value = opt[k];
  e.addEventListener('input', () => { opt[k] = box ? e.checked : +e.value; save(); layout(); });
}

// ---------- Renderer ----------
const renderer = new THREE.WebGLRenderer({ antialias: devicePixelRatio < 2, powerPreference: 'high-performance' });
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.1;
$('view').appendChild(renderer.domElement);
renderer.domElement.addEventListener('webglcontextlost', e => { e.preventDefault(); pause(); say('Graphics were reset. Reload the page.', 9); });
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(70, 1, 1, 160000);
let W = 1, H = 1, maxPR = Math.min(devicePixelRatio, 2), pr = maxPR;
function layout() {
  W = innerWidth; H = innerHeight;
  camera.aspect = W / H;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(pr); renderer.setSize(W, H, false);
  $('touch').hidden = !touch; const raw = !opt.assist || opt.spec; for (const id of ['brake', 'rollL', 'rollR']) $(id).hidden = !raw;
  if (!stick.id) homeStick();
}
const sunDir = V(.8, .42, .38).normalize();
const sun = new THREE.DirectionalLight(0xfff0dc, 3.2); sun.position.copy(sunDir); scene.add(sun, new THREE.HemisphereLight(0x5f9fc4, 0x0a1018, .5));

// ---------- Sky: noise is baked once on the GPU, then only sampled ----------
const NOISE = `
float h(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float n(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm(vec3 p){float a=.5,s=0.;for(int i=0;i<6;i++){s+=a*n(p);p=p*2.03+7.1;a*=.5;}return s;}`;
function bake(w, hh, body) {
  const rt = new THREE.WebGLRenderTarget(w, hh, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, depthBuffer: false, wrapS: THREE.RepeatWrapping });
  const m = new THREE.ShaderMaterial({ depthTest: false, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader: `precision highp float;varying vec2 u;${NOISE}void main(){float a=u.x*6.2831853,b=(1.-u.y)*3.1415927;vec3 d=vec3(-cos(a)*sin(b),cos(b),sin(a)*sin(b));${body}}` });
  const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m); q.frustumCulled = false;
  const s = new THREE.Scene(); s.add(q);
  renderer.setRenderTarget(rt); renderer.render(s, new THREE.Camera()); renderer.setRenderTarget(null);
  m.dispose(); return rt.texture;
}
const OUT = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n';
const sky = new THREE.Group(); scene.add(sky);
const nebTex = bake(1024, 512, `float f=fbm(d*2.2+fbm(d*3.)*1.6),g=fbm(d*4.+9.);float k=smoothstep(.42,.85,f);
 vec3 c=mix(vec3(.006,.014,.026),vec3(.016,.075,.10),k)+vec3(.20,.06,.05)*smoothstep(.55,.9,g)*k;gl_FragColor=vec4(sqrt(c),1.);`);
const neb = new THREE.Mesh(new THREE.SphereGeometry(140000, 32, 20), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, depthTest: false, uniforms: { m: { value: nebTex } },
  vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: `uniform sampler2D m;varying vec2 u;void main(){vec3 c=texture2D(m,u).rgb;gl_FragColor=vec4(c*c,1.);${OUT}}` }));
neb.renderOrder = -10; sky.add(neb);
{
  const N = 2600, p = new Float32Array(N * 3), s = new Float32Array(N), c = new Float32Array(N * 3), v = V();
  for (let i = 0; i < N; i++) {
    v.randomDirection().multiplyScalar(130000).toArray(p, i * 3);
    s[i] = 1 + Math.pow(Math.random(), 9) * 3.4;
    const w = Math.random(), b = rnd(.35, 1); c.set([b * (w > .8 ? 1 : .8), b * .9, b * (w > .8 ? .75 : 1)], i * 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('s', new THREE.BufferAttribute(s, 1)); g.setAttribute('c', new THREE.BufferAttribute(c, 3));
  const stars = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, uniforms: { r: { value: pr } },
    vertexShader: 'attribute float s;attribute vec3 c;varying vec3 k;uniform float r;void main(){k=c;gl_PointSize=s*r*1.3;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'varying vec3 k;void main(){float d=length(gl_PointCoord-.5);gl_FragColor=vec4(k,smoothstep(.5,.1,d));}' }));
  stars.frustumCulled = false; stars.renderOrder = -9; sky.add(stars);
}
const PR = 34000, planet = new THREE.Group(); planet.position.set(-21000, -33000, -66000); sky.add(planet);
const planetTex = bake(2048, 1024, `float e=fbm(d*2.4+fbm(d*2.)*.9);float land=smoothstep(.53,.56,e);float r=fbm(d*14.);
 vec3 sea=mix(vec3(.008,.05,.10),vec3(.02,.20,.26),smoothstep(.40,.54,e));vec3 gr=mix(vec3(.20,.13,.07),vec3(.42,.30,.18),r);gr=mix(gr,vec3(.05,.12,.07),smoothstep(.62,.45,r)*(1.-abs(d.y)));
 vec3 c=mix(sea,gr,land);c=mix(c,vec3(.8,.88,.92),smoothstep(.95,1.02,abs(d.y)+r*.14));
 float cl=smoothstep(.55,.85,fbm(d*vec3(3.,6.,3.)+fbm(d*5.)*1.4));c=mix(c,vec3(.62,.70,.74),cl*.85);
 float city=land*smoothstep(.62,.8,n(d*110.))*smoothstep(.5,.62,n(d*13.))*(1.-cl);gl_FragColor=vec4(sqrt(c),city);`);
planetTex.anisotropy = 4;
const PV = 'varying vec2 u;varying vec3 w,e;void main(){u=uv;w=normalize(mat3(modelMatrix)*normal);vec4 p=modelMatrix*vec4(position,1.);e=normalize(cameraPosition-p.xyz);gl_Position=projectionMatrix*viewMatrix*p;}';
const globe = new THREE.Mesh(new THREE.SphereGeometry(PR, 80, 56), new THREE.ShaderMaterial({ uniforms: { m: { value: planetTex }, s: { value: sunDir } }, vertexShader: PV,
  fragmentShader: `uniform sampler2D m;uniform vec3 s;varying vec2 u;varying vec3 w,e;void main(){vec4 t=texture2D(m,u);vec3 c=t.rgb*t.rgb;float l=dot(w,s);float d=smoothstep(-.12,.7,l);
  vec3 o=c*d*1.45+c*vec3(.9,.3,.12)*smoothstep(.22,0.,abs(l))*.5+vec3(1.,.55,.2)*t.a*smoothstep(.08,-.15,l)*1.6;
  float f=pow(1.-max(dot(w,e),0.),3.);o+=vec3(.16,.55,.8)*f*smoothstep(-.3,.5,l)*1.5;gl_FragColor=vec4(o,1.);${OUT}}` }));
globe.rotation.set(1.15, 2.2, .35); planet.add(globe);
planet.add(new THREE.Mesh(new THREE.SphereGeometry(PR * 1.045, 64, 40), new THREE.ShaderMaterial({ side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { s: { value: sunDir } }, vertexShader: PV,
  fragmentShader: `uniform vec3 s;varying vec2 u;varying vec3 w,e;void main(){float f=pow(clamp(-dot(w,e)*3.1,0.,1.),2.2);gl_FragColor=vec4(vec3(.15,.55,.85)*f*smoothstep(-.35,.5,dot(w,s))*1.3,1.);${OUT}}` })));
const pring = new THREE.Mesh(new THREE.TorusGeometry(PR * 1.3, 110, 6, 160), new THREE.MeshBasicMaterial({ color: 0x5cc4dd, transparent: true, opacity: .5, blending: THREE.AdditiveBlending, depthWrite: false }));
pring.rotation.set(1.3, .22, 0); planet.add(pring);

function radial(stops) {
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  stops.forEach(([o, a]) => g.addColorStop(o, `rgba(255,255,255,${a})`)); x.fillStyle = g; x.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c);
}
const glowT = radial([[0, 1], [.18, .7], [.45, .18], [1, 0]]), ringT = radial([[0, 0], [.72, 0], [.86, .9], [.92, .5], [1, 0]]);
const spriteMat = (map, color, o = 1) => new THREE.SpriteMaterial({ map, color, opacity: o, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
const sunS = new THREE.Sprite(spriteMat(glowT, 0xffe6c2)); sunS.position.copy(sunDir).multiplyScalar(120000); sunS.scale.setScalar(46000); sky.add(sunS);

// Reflections, so that metal reads as metal
{
  const s = new THREE.Scene(), pm = new THREE.PMREMGenerator(renderer);
  const add = (c, i, p, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(...z), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(i) })); m.position.set(...p); m.lookAt(0, 0, 0); s.add(m); };
  s.background = new THREE.Color(0x0b1c28);
  add(0xfff0dc, 9, [8, 5, 4], [5, 5, .1]); add(0x4fb4d8, 2.2, [0, -9, 0], [16, 16, .1]); add(0x9fe6ff, 2, [-9, 3, -3], [2, 9, .1]);
  scene.environment = pm.fromScene(s, .03).texture; pm.dispose();
}

// ---------- Models ----------
const metal = (color, r = .32, e = 0, i = 1) => new THREE.MeshStandardMaterial({ color, metalness: .88, roughness: r, emissive: e, emissiveIntensity: i });
const hullM = metal(0xdfeaf0, .14), dark = metal(0x3b4d59, .4), plate = metal(0x8fa5b0, .38), redGlow = new THREE.MeshBasicMaterial({ color: 0xff5a38 }), cyGlow = new THREE.MeshBasicMaterial({ color: 0x8ff2ff });
const mesh = (g, m, p, r, parent) => { const o = new THREE.Mesh(g, m); if (p) o.position.set(...p); if (r) o.rotation.set(...r); parent.add(o); return o; };

const probe = new THREE.Group(), probeBody = new THREE.Group(); probe.add(probeBody); scene.add(probe);
{
  const pts = [[0, -5.6], [.18, -5], [.5, -3.8], [.95, -1.8], [1.18, 0], [1.1, 1.5], [.8, 2.7], [.62, 3]].map(([x, y]) => new THREE.Vector2(x, y));
  mesh(new THREE.LatheGeometry(new THREE.SplineCurve(pts).getPoints(36), 36), hullM, null, [Math.PI / 2, 0, 0], probeBody).material.side = THREE.DoubleSide;
  mesh(new THREE.TorusGeometry(1.17, .045, 8, 40), cyGlow, [0, 0, .2], null, probeBody);
  mesh(new THREE.TorusGeometry(.72, .16, 8, 32), dark, [0, 0, 2.95], null, probeBody);
  for (let i = 0; i < 3; i++) {
    const s = new THREE.Shape(); s.moveTo(0, -1.2); s.quadraticCurveTo(1.6, .4, 2.3, 2.6); s.quadraticCurveTo(1.1, 1.9, 0, 1.7);
    const a = new THREE.Group(); a.rotation.z = i * Math.PI * 2 / 3 + Math.PI / 6; probeBody.add(a);
    mesh(new THREE.ExtrudeGeometry(s, { depth: .1, bevelEnabled: true, bevelSize: .05, bevelThickness: .05, bevelSegments: 1 }), hullM, [.9, .05, .6], [Math.PI / 2, 0, 0], a);
  }
}
const flame = new THREE.Sprite(spriteMat(glowT, 0x6fe6ff)); flame.position.z = 3.6; probeBody.add(flame);

const station = new THREE.Group(); station.position.set(300, 120, -4700); scene.add(station);
const stRing = new THREE.Group(), stCore = new THREE.Group(); station.add(stRing, stCore);
{
  const bodyM = metal(0x7d929d, .36);
  mesh(new THREE.CylinderGeometry(70, 118, 150, 10), bodyM, [0, 95, 0], null, stCore); mesh(new THREE.CylinderGeometry(118, 50, 210, 10), bodyM, [0, -85, 0], null, stCore);
  mesh(new THREE.CylinderGeometry(124, 124, 16, 40), redGlow, [0, 20, 0], null, stCore);
  mesh(new THREE.CylinderGeometry(4, 12, 260, 8), plate, [0, 290, 0], null, stCore); mesh(new THREE.SphereGeometry(15, 12, 8), redGlow, [0, 425, 0], null, stCore);
  mesh(new THREE.CylinderGeometry(34, 8, 190, 8), dark, [0, -280, 0], null, stCore);
  mesh(new THREE.TorusGeometry(360, 26, 8, 72), plate, null, [Math.PI / 2, 0, 0], stRing); mesh(new THREE.TorusGeometry(360, 6, 6, 72), redGlow, [0, 27, 0], [Math.PI / 2, 0, 0], stRing);
  for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283; mesh(new THREE.BoxGeometry(74, 62, 92), i % 2 ? dark : bodyM, [Math.cos(a) * 372, 0, Math.sin(a) * 372], [0, -a, 0], stRing); }
  for (let i = 0; i < 4; i++) {
    const a = i / 4 * 6.283; mesh(new THREE.BoxGeometry(270, 22, 30), dark, [Math.cos(a) * 225, 0, Math.sin(a) * 225], [0, -a, 0], stRing);
    mesh(new THREE.CylinderGeometry(20, 34, 46, 8), bodyM, [Math.cos(a) * 372, 52, Math.sin(a) * 372], null, stRing); mesh(new THREE.SphereGeometry(15, 12, 8), redGlow, [Math.cos(a) * 372, 82, Math.sin(a) * 372], null, stRing);
  }
}
const shieldM = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { t: { value: 0 }, hit: { value: 0 }, a: { value: 1 } },
  vertexShader: 'varying vec3 q,w,e;void main(){q=position;w=normalize(normalMatrix*normal);vec4 p=modelViewMatrix*vec4(position,1.);e=normalize(-p.xyz);gl_Position=projectionMatrix*p;}',
  fragmentShader: `uniform float t,hit,a;varying vec3 q,w,e;void main(){float f=pow(1.-abs(dot(w,e)),2.4);float b=smoothstep(.93,1.,sin(q.y*.07-t*1.6));gl_FragColor=vec4(vec3(1.,.28,.14)*(f*.55+b*.07+hit*(.2+f*.6))*a,1.);${OUT}}` });
const shield = new THREE.Mesh(new THREE.SphereGeometry(T.shieldR, 48, 32), shieldM); station.add(shield);

const beamM = new THREE.MeshBasicMaterial({ color: 0xff5230, transparent: true, opacity: .4, blending: THREE.AdditiveBlending, depthWrite: false });
const nodes = [0, 1, 2].map(i => {
  const g = new THREE.Group(), a = i * Math.PI * 2 / 3 + .5; g.position.set(Math.cos(a) * 1350, Math.sin(a) * 760, Math.sin(a * 2) * 620 + 250).add(station.position); scene.add(g);
  const spin = new THREE.Group(); g.add(spin);
  mesh(new THREE.OctahedronGeometry(58, 0), redGlow, null, null, g).scale.y = 1.5;
  for (let k = 0; k < 3; k++) { const b = k / 3 * 6.283, arm = new THREE.Group(); arm.rotation.y = b; spin.add(arm); mesh(new THREE.BoxGeometry(26, 190, 54), k ? plate : dark, [96, 0, 0], [0, 0, .28], arm); mesh(new THREE.BoxGeometry(16, 90, 30), dark, [112, -70, 0], [0, 0, -.5], arm); }
  mesh(new THREE.TorusGeometry(120, 9, 8, 40), plate, null, [Math.PI / 2, 0, 0], spin);
  const gl = new THREE.Sprite(spriteMat(glowT, 0xff5a38, .8)); gl.scale.setScalar(420); g.add(gl);
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(7, 7, 1, 8, 1, true), beamM); const d = station.position.clone().sub(g.position), len = d.length() - T.shieldR;
  beam.scale.y = len; beam.position.copy(g.position).addScaledVector(d.normalize(), len / 2); beam.quaternion.setFromUnitVectors(V(0, 1, 0), d); scene.add(beam);
  return { type: 'node', name: 'Shield node', obj: g, spin, gl, beam, vel: V(), r: 135, size: 130, max: T.nodeHP };
});
const stationE = { type: 'station', name: 'Command station', obj: station, vel: V(), r: 390, size: 380, max: T.stationHP };

const droneBody = new THREE.ConeGeometry(26, 120, 4), wingG = (() => { const s = new THREE.Shape(); s.moveTo(0, 30); s.lineTo(105, -48); s.lineTo(96, -70); s.lineTo(0, -34); return new THREE.ExtrudeGeometry(s, { depth: 7, bevelEnabled: false }); })();
droneBody.rotateX(Math.PI / 2); wingG.rotateX(Math.PI / 2);
const droneM = metal(0xa9b6bc, .3); droneM.flatShading = true;
const platedM = metal(0xe0a050, .45);
const drones = Array.from({ length: 14 }, () => {
  const g = new THREE.Group(), body = new THREE.Group(); g.add(body); scene.add(g);
  mesh(droneBody, droneM, null, null, body).scale.y = .7;
  mesh(wingG, dark, [10, 0, 0], [0, 0, .22], body); const w = mesh(wingG, dark, [-10, 0, 0], [0, 0, -.22], body); w.scale.x = -1; w.material = dark.clone(); w.material.side = THREE.DoubleSide;
  mesh(new THREE.SphereGeometry(9, 10, 8), redGlow, [0, 8, 34], null, body);
  const eye = new THREE.Sprite(spriteMat(glowT, 0xff5030)); eye.position.set(0, 8, 42); eye.scale.setScalar(70); g.add(eye);
  const pl = mesh(new THREE.BoxGeometry(96, 54, 10), platedM, [0, 0, 74], null, body); mesh(new THREE.BoxGeometry(60, 12, 50), platedM, [0, 26, 30], [.2, 0, 0], pl).position.set(0, 24, -34);
  return { type: 'drone', plate: pl, name: 'Interceptor', obj: g, body, eye, vel: V(), r: 62, size: 62, max: T.droneHP, hp: 0, alive: false };
});

// Structural overlay, shown once a target is analyzed; drawn through everything
const wireM = new THREE.LineBasicMaterial({ color: 0x7cecff, transparent: true, opacity: .5, depthTest: false, blending: THREE.AdditiveBlending }), edgeC = new Map();
for (const t of [...drones, ...nodes, stationE]) { t.wires = []; const ms = []; t.obj.traverse(o => { if (o.isMesh && o.material !== redGlow && o.material !== shieldM && o.material !== platedM) ms.push(o); }); for (const o of ms) { if (!edgeC.has(o.geometry)) edgeC.set(o.geometry, new THREE.EdgesGeometry(o.geometry, 28)); const l = new THREE.LineSegments(edgeC.get(o.geometry), wireM); l.visible = false; o.add(l); t.wires.push(l); } }

// Asteroids: three rock shapes, instanced
const a0 = V(0, 0, 1000), rocks = [], rockSets = [];
for (let k = 0; k < 3; k++) {
  const g = new THREE.IcosahedronGeometry(1, 4), p = g.attributes.position, v = V(), a = [V(), V(), V(), V()].map(x => x.randomDirection());
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize(); let s = 1;
    a.forEach((d, j) => { s += Math.sin(v.dot(d) * (2.4 + j * 2.3) + j) * .13 / (1 + j * .5); });
    s += Math.sin(v.x * 17 + v.y * 11) * Math.sin(v.z * 15 - v.y * 7) * .025; v.multiplyScalar(s); p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  const im = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ color: [0x6d6259, 0x59606a, 0x75695b][k], roughness: .95, metalness: .08, flatShading: true }), 26); im.frustumCulled = false; scene.add(im); rockSets.push(im);
}
function scatterRocks() {
  rocks.length = 0; const m = new THREE.Matrix4(), q = new THREE.Quaternion();
  for (const im of rockSets) for (let i = 0; i < 26; i++) {
    const s = 45 + Math.pow(Math.random(), 2.4) * 300, p = V(); let ok, n = 0;
    do { p.set(rnd(-3600, 3600), rnd(-1500, 1500), rnd(-8200, 700)); ok = p.distanceTo(a0) > 420 + s && p.distanceTo(station.position) > T.shieldR + 180 + s && nodes.every(o => o.obj.position.distanceTo(p) > 330 + s) && !(Math.abs(p.x) < 160 + s && Math.abs(p.y) < 120 + s && p.z > -1800); } while (!ok && ++n < 60);
    q.setFromEuler(new THREE.Euler(rnd(0, 6), rnd(0, 6), rnd(0, 6))); m.compose(p, q, V(s, s, s)); im.setMatrixAt(i, m); rocks.push({ p, r: s * 1.05, im, i, gone: false });
  }
  rockSets.forEach(i => { i.instanceMatrix.needsUpdate = true; });
}

// ---------- Effects ----------
class Bolts {
  constructor(n, w, len, core, glow) {
    this.n = n; this.live = [];
    const g = new THREE.SphereGeometry(1, 8, 6); g.scale(w, w, len); const o = new THREE.SphereGeometry(1, 10, 8); o.scale(w * 2.6, w * 2.6, len * 1.25);
    this.a = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ color: core, toneMapped: false }), n);
    this.b = new THREE.InstancedMesh(o, new THREE.MeshBasicMaterial({ color: glow, transparent: true, opacity: .38, blending: THREE.AdditiveBlending, depthWrite: false }), n);
    this.b.instanceMatrix = this.a.instanceMatrix; for (const m of [this.a, this.b]) { m.frustumCulled = false; m.count = 0; scene.add(m); }
  }
  add(p, vel, dmg) { if (this.live.length >= this.n) this.live.shift(); this.live.push({ p: p.clone(), o: p.clone(), v: vel, dmg, life: 2.6, q: new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), vel.clone().normalize()) }); }
  draw() { const m = new THREE.Matrix4(), s = V(1, 1, 1); this.live.forEach((b, i) => this.a.setMatrixAt(i, m.compose(b.p, b.q, s))); this.a.count = this.b.count = this.live.length; this.a.instanceMatrix.needsUpdate = true; }
}
const mine = new Bolts(50, 2.2, 42, 0xe8fdff, 0x35d6ff), foe = new Bolts(90, 8, 20, 0xffe0cc, 0xff4a22);

const PN = 700, P = { p: new Float32Array(PN * 3), c: new Float32Array(PN * 4), v: new Float32Array(PN * 3), l: new Float32Array(PN), m: new Float32Array(PN), s: new Float32Array(PN), k: new Float32Array(PN * 3), i: 0 };
const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(P.p, 3)); pg.setAttribute('c', new THREE.BufferAttribute(P.c, 4));
const pm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { h: { value: 800 } },
  vertexShader: 'attribute vec4 c;varying vec3 k;uniform float h;void main(){k=c.rgb;vec4 p=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*p;gl_PointSize=min(c.a*h/max(1.,-p.z),90.);}',
  fragmentShader: `varying vec3 k;void main(){float d=length(gl_PointCoord-.5)*2.;float a=pow(max(0.,1.-d),1.6);gl_FragColor=vec4(k*a,1.);${OUT}}` });
const pts = new THREE.Points(pg, pm); pts.frustumCulled = false; scene.add(pts);
const tv = V();
function burst(p, n, speed, size, life, col) {
  for (let j = 0; j < n; j++) { const i = P.i = (P.i + 1) % PN; tv.randomDirection().multiplyScalar(speed * Math.pow(Math.random(), .5)).toArray(P.v, i * 3); p.toArray(P.p, i * 3); P.l[i] = P.m[i] = life * rnd(.5, 1); P.s[i] = size * rnd(.4, 1); P.k.set(col, i * 3); }
}
function stepParticles(dt) {
  const f = Math.exp(-1.7 * dt);
  for (let i = 0; i < PN; i++) {
    if (P.l[i] <= 0) { P.c[i * 4 + 3] = 0; continue; }
    P.l[i] -= dt; const a = Math.max(0, P.l[i] / P.m[i]);
    for (let j = 0; j < 3; j++) { P.v[i * 3 + j] *= f; P.p[i * 3 + j] += P.v[i * 3 + j] * dt; P.c[i * 4 + j] = P.k[i * 3 + j] * a * a; }
    P.c[i * 4 + 3] = P.s[i] * (.4 + a * .6);
  }
  pg.attributes.position.needsUpdate = pg.attributes.c.needsUpdate = true;
}
const flashes = Array.from({ length: 22 }, () => { const s = new THREE.Sprite(spriteMat(glowT, 0xffffff)); s.visible = false; scene.add(s); return { s, l: 0, m: 1, z: 1 }; }); let fi = 0;
function flash(p, size, life, color, ring) { const f = flashes[fi = (fi + 1) % flashes.length]; f.s.material.map = ring ? ringT : glowT; f.s.material.color.set(color); f.s.position.copy(p); f.l = f.m = life; f.z = size; f.ring = ring; f.s.visible = true; }
function boom(p, k) {
  burst(p, Math.round(38 * Math.min(k, 2)), 330 * k, 34 * Math.sqrt(k), 1.3, [3, 1.1, .35]); burst(p, 14, 520 * k, 12, .8, [2.5, 2.4, 2.2]);
  flash(p, 420 * k, .4, 0xffd9a8); flash(p, 620 * k, .75, 0xff8a55, true); sfx.boom(k, p.distanceTo(pos));
}
// Speed streaks: dust wraps around the camera in the shader
const DN = calm ? 0 : 220, BOX = 520, dustG = new THREE.BufferGeometry();
{ const p = new Float32Array(DN * 6), e = new Float32Array(DN * 2); for (let i = 0; i < DN; i++) { const a = [rnd(0, BOX), rnd(0, BOX), rnd(0, BOX)]; p.set(a, i * 6); p.set(a, i * 6 + 3); e[i * 2 + 1] = 1; } dustG.setAttribute('position', new THREE.BufferAttribute(p, 3)); dustG.setAttribute('e', new THREE.BufferAttribute(e, 1)); }
const dustM = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { o: { value: V() }, v: { value: V() }, a: { value: 0 } },
  vertexShader: `attribute float e;uniform vec3 o,v;varying float k;void main(){vec3 p=mod(position-o,${BOX}.)-${BOX / 2}.;k=(1.-e)*smoothstep(${BOX / 2}.,80.,length(p))*smoothstep(8.,40.,length(p));gl_Position=projectionMatrix*viewMatrix*vec4(p+o-v*e*.035,1.);}`,
  fragmentShader: 'uniform float a;varying float k;void main(){gl_FragColor=vec4(vec3(.55,.85,1.)*k*a,1.);}' });
const dust = new THREE.LineSegments(dustG, dustM); dust.frustumCulled = false; scene.add(dust);

// ---------- Sound: all synthesised ----------
let ac, master, noiseB, hum, humG;
function audio() {
  if (ac) { ac.resume?.().catch(() => {}); return; }
  try {
    ac = new (window.AudioContext || window.webkitAudioContext)(); master = ac.createDynamicsCompressor(); master.connect(ac.destination);
    noiseB = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = noiseB.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    hum = ac.createOscillator(); hum.type = 'sawtooth'; hum.frequency.value = 45; const f = ac.createBiquadFilter(); f.frequency.value = 170; humG = ac.createGain(); humG.gain.value = 0; hum.connect(f).connect(humG).connect(master); hum.start();
  } catch (e) { ac = null; }
}
function tone(type, f0, f1, t, v) { if (!ac || !opt.snd) return; const n = ac.currentTime, o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f0, n); o.frequency.exponentialRampToValueAtTime(f1, n + t); g.gain.setValueAtTime(v, n); g.gain.exponentialRampToValueAtTime(.0008, n + t); o.connect(g).connect(master); o.start(n); o.stop(n + t); }
function hiss(f0, t, v) { if (!ac || !opt.snd) return; const n = ac.currentTime, s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = noiseB; s.loop = true; f.frequency.setValueAtTime(f0, n); f.frequency.exponentialRampToValueAtTime(50, n + t); g.gain.setValueAtTime(v, n); g.gain.exponentialRampToValueAtTime(.0008, n + t); s.connect(f).connect(g).connect(master); s.start(n); s.stop(n + t); }
const buzz = p => { try { navigator.vibrate?.(p); } catch (e) {} };
const sfx = {
  shot: () => tone('square', 1300, 260, .09, .045), hit: () => tone('triangle', 2100, 1500, .05, .09), foe: v => tone('sawtooth', 420, 120, .16, .05 * v),
  hurt: () => { hiss(900, .25, .4); tone('square', 140, 50, .22, .16); }, boom: (k, d) => hiss(1500, .7 + k * .5, clamp(.75 * k * 900 / (d + 500), .05, .8)),
  scan: () => { tone('sine', 700, 1400, .12, .12); setTimeout(() => tone('sine', 1050, 2100, .16, .12), 110); }, no: () => tone('square', 190, 150, .12, .06),
  ram: k => { hiss(2600, .35 + k * .4, .3 + k * .3); tone('sine', 150, 26, .5 + k * .3, .5); tone('triangle', 900, 90, .18, .16); },
  drop: () => { tone('sawtooth', 700, 40, 1.3, .2); hiss(3000, 1.2, .3); }
};

// ---------- Save: versioned, so the format can change later ----------
const SAVE_V = 1, fresh = () => ({ v: SAVE_V, sector: 1, cleared: 0, bestTime: 0, res: { matter: 0, energy: 0, intel: 0 }, up: { accel: 0, cap: 0, lead: 0 }, mem: { impact: 0, bolt: 0, over: 0, strafe: 0 } });
let S = fresh();
try { const o = JSON.parse(localStorage.getItem('ceraphim-save') || 'null'); if (o && o.v === SAVE_V) S = Object.assign(fresh(), o); } catch (e) {}
const store = () => { try { localStorage.setItem('ceraphim-save', JSON.stringify(S)); } catch (e) {} };

// ---------- Evolution: upgrade definitions are data ----------
const UPS = [
  { id: 'accel', name: 'Acceleration', domain: 'Propulsion', max: 3, pay: 'matter', cost: l => 60 * (l + 1), text: '+30% thrust, +12% cruise speed' },
  { id: 'cap', name: 'Energy capacity', domain: 'Material', max: 3, pay: 'energy', cost: l => 50 * (l + 1), text: '+35 capacity' },
  { id: 'lead', name: 'Predictive targeting', domain: 'Cognition', max: 1, pay: 'intel', cost: () => 60, need: ['cap', 1], text: 'Shots lead moving targets' }
];
const RES = { matter: 'Matter', energy: 'Energy', intel: 'Intelligence' };
const Emax = () => 100 + 35 * S.up.cap;
let got = { matter: 0, energy: 0, intel: 0 };
const gain = (k, n) => { S.res[k] += n; got[k] += n; };

// ---------- Threat memory and adaptation ----------
// Observations raise confidence, confidence decays, the best-value counter is bought from a finite budget,
// takes time to deploy, and opens a weakness somewhere else.
const COUNTERS = {
  impact: { name: 'Reactive plating', cost: 35, value: 1.15, tell: 'Impacts weaker, bolts stronger' },
  bolt: { name: 'Ablative coating', cost: 30, value: 1, tell: 'Bolts weaker, impacts stronger' },
  over: { name: 'Interception wall', cost: 30, value: 1.05, tell: 'They mass ahead of you, but fire less' },
  strafe: { name: 'Predictive fire', cost: 25, value: .8, tell: 'They lead your path, but fire slower' }
};
const OBS = { impact: 'Kinetic impacts', bolt: 'Energy weapon use', over: 'Overdrive approaches', strafe: 'Lateral evasion' };
let mem, act = {}, budget = 100, plan = null, planT = 0, evalT = 0, used = [];
const see = (k, n) => { mem[k] = Math.min(1, mem[k] + n); };
function network(dt) {
  const f = Math.exp(-dt / 75); for (const k in mem) mem[k] *= f;
  for (const k in act) if (mem[k] < .12) { delete act[k]; dress(); say(`${COUNTERS[k].name} withdrawn`, 2); }
  if (stage < 1) return;
  if (plan) { planT -= dt; if (planT <= 0) { const ks = Object.keys(act); if (ks.length > 1) delete act[ks.sort((a, b) => mem[a] - mem[b])[0]]; act[plan] = true; used.push(COUNTERS[plan].name); say(`Network adapted: ${COUNTERS[plan].name}. ${COUNTERS[plan].tell}.`, 4.5); sfx.scan(); plan = null; dress(); } return; }
  if ((evalT -= dt) > 0) return; evalT = 3;
  let top = 0; for (const k in COUNTERS) { const c = COUNTERS[k], u = mem[k] * c.value - c.cost / 250; if (mem[k] > .5 && !act[k] && budget >= c.cost && u > top) { top = u; plan = k; } }
  if (plan) { budget -= COUNTERS[plan].cost; planT = 7; say('The network is studying you', 2); }
}
function dress() { droneM.color.set(act.impact ? 0xd9a15a : act.bolt ? 0x6fa8ff : 0xa9b6bc); drones.forEach(d => { d.plate.visible = !!act.impact; }); }
const mult = k => (act.impact ? (k === 'impact' ? .4 : 1.4) : 1) * (act.bolt ? (k === 'bolt' ? .5 : 1.4) : 1);

// ---------- Game state ----------
let state = 'intro', stage = 0, stageT = 0, time = 0, hull = 100, energy = 100, shots = 0, hits = 0, kills = 0, rams = 0, topHit = 0, outro = 0, won = false, warnT = 0, breachT = 0, volleyT = 4, slowT = 0;
let bank = 0, tiltP = 0, fireCD = 0, shake = 0, hurtA = 0, hitA = 0, msgT = 0, boosting = false, latch = false, flat = false, sel = null, selAng = 9, locked = false, clockT = 0, mode = 'Inertial', scanE = null, scanP = 0, planetKnown = false;
const pos = V(), old = V(), vel = V(), fwd = V(0, 0, -1), right = V(1), up = V(0, 1), q = new THREE.Quaternion(), dq = new THREE.Quaternion(), eul = new THREE.Euler(0, 0, 0, 'YXZ'), a1 = V(), a2 = V(), a3 = V(), lead = V(), nrm = V(), want = { x: 0, y: 0 };
const targets = () => { const a = drones.filter(d => d.alive); nodes.forEach(n => n.alive && a.push(n)); if (stationE.alive) a.push(stationE); return a; };
const nodesUp = () => nodes.filter(n => n.alive).length, shieldUp = () => nodesUp() > 0 && breachT <= 0;
const inside = () => pos.distanceTo(station.position) < T.shieldR, open = () => !shieldUp() || inside();

function say(t, s = 2.4) { $('msg').textContent = t; $('msg').style.opacity = 1; msgT = s; }
function launch(d, p, home) { Object.assign(d, { alive: true, hp: d.max, det: droneKnown ? 2 : 0, id: 0, home, awake: !home, ph: rnd(0, 6.28), cd: rnd(2, 4), rad: rnd(380, 640), imp: 0 }); d.obj.visible = true; d.obj.position.copy(p); d.vel.set(0, 0, 0); wire(d, false); }
let droneKnown = false;
function spawn(n, from, home) { for (const d of drones) { if (!n) return; if (d.alive) continue; launch(d, a1.randomDirection().multiplyScalar(home ? 380 : 760).add(from).clone(), home); n--; } }
function setup() {
  const s = S.sector; pos.set(0, 0, 1000); vel.set(0, 0, -300); q.setFromEuler(eul.set(.02, -.05, 0)); want.x = want.y = 0; hull = 100; energy = Emax(); time = shots = hits = kills = rams = topHit = outro = stage = stageT = breachT = slowT = 0; volleyT = 4; won = false; latch = boosting = flat = droneKnown = planetKnown = false; sel = scanE = null; mine.live.length = foe.live.length = 0; P.l.fill(0); got = { matter: 0, energy: 0, intel: 0 };
  mem = {}; for (const k in OBS) mem[k] = (S.mem[k] || 0) * .5; act = {}; used = []; plan = null; evalT = 6; budget = 85 + s * 15; dress();
  drones.forEach(d => { d.alive = d.obj.visible = false; });
  nodes.forEach(n => { Object.assign(n, { alive: true, max: T.nodeHP * (1 + (s - 1) * .15), det: 0, id: 0, cd: rnd(2, 4), imp: 0 }); n.hp = n.max; n.obj.visible = n.beam.visible = true; wire(n, false); });
  Object.assign(stationE, { alive: true, max: T.stationHP * (1 + (s - 1) * .2), det: 0, id: 0, cd: 2, imp: 0 }); stationE.hp = stationE.max; station.visible = shield.visible = true; shieldM.uniforms.a.value = 1; wire(stationE, false);
  scatterRocks(); nodes.forEach(n => spawn(s > 2 ? 2 : 1, n.obj.position, n)); objective();
}
function objective() {
  const n = nodesUp(), pips = `<em>${nodes.map(x => `<i class="${x.alive ? '' : 'off'}"></i>`).join('')}</em>`;
  $('obj').innerHTML = stage === 0 ? 'Approach the unknown structure' : stage === 1 ? 'Survive the interception' : n ? `Drop the shield nodes, or breach in overdrive${pips}` : `Destroy the command station`;
}
function setStage(n) { stage = n; stageT = 0; objective(); }
function flow(dt) { // encounter manager: owns stages and deployment, never single drones
  stageT += dt;
  if (stage === 0 && pos.distanceTo(station.position) < 4300) { setStage(1); spawn(Math.min(3 + S.sector, 7), a3.copy(station.position).lerp(pos, .45).clone()); say('You have been detected. Interceptors inbound.', 3); }
  if (stage === 1 && (stageT > 28 || (stageT > 2 && !drones.some(d => d.alive && !d.home)))) { setStage(2); hull = Math.min(100, hull + 10); say('Interception survived', 2.5); }
}
function show(s) {
  state = s; for (const [id, on] of [['intro', s === 'intro'], ['menu', s === 'pause'], ['end', s === 'end'], ['hud', s === 'play']]) $(id).hidden = !on;
  if (s !== 'play') { for (const k in keys) keys[k] = false; firing = false; releaseTouch(); if (document.pointerLockElement) document.exitPointerLock(); if (humG) humG.gain.value = 0; } else last = performance.now();
}
function pause() { if (state !== 'play') return; $('mem').innerHTML = Object.keys(OBS).map(k => `<div class="res">${OBS[k]}${act[k] ? `, countered by ${COUNTERS[k].name.toLowerCase()}` : ''}<b>${mem[k] > .6 ? 'Observed' : mem[k] > .2 ? 'Assumed' : 'No data'} ${Math.round(mem[k] * 100)}%</b></div>`).join(''); show('pause'); }
function play() { audio(); show('play'); if (!touch) lock(); }
function lock() { try { pad.requestPointerLock?.()?.catch?.(() => {}); } catch (e) {} }
function shop() {
  $('bank').textContent = Object.keys(RES).map(k => `${RES[k]} ${S.res[k]}`).join('   ');
  $('ups').innerHTML = UPS.map(u => { const l = S.up[u.id], full = l >= u.max, lack = u.need && S.up[u.need[0]] < u.need[1], c = u.cost(l); return `<button class="up" id="up-${u.id}" ${full || lack || S.res[u.pay] < c ? 'disabled' : ''}><span><b>${u.name}${u.max > 1 ? ` ${l}/${u.max}` : ''}</b>${u.text}</span><i>${full ? 'Installed' : lack ? 'Needs energy capacity' : `${c} ${RES[u.pay].toLowerCase()}`}</i></button>`; }).join('');
}
$('ups').addEventListener('click', e => { const b = e.target.closest('button'); if (!b || b.disabled) return; const u = UPS.find(x => 'up-' + x.id === b.id), c = u.cost(S.up[u.id]); if (S.res[u.pay] < c) return; S.res[u.pay] -= c; S.up[u.id]++; store(); sfx.scan(); shop(); });
function finish() {
  for (const k in OBS) S.mem[k] = mem[k];
  const sec = S.sector; if (won) { S.cleared++; S.sector++; if (!S.bestTime || time < S.bestTime) S.bestTime = time; } store();
  const mm = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
  $('endH').textContent = won ? `Sector ${sec} cleared` : 'Probe lost';
  $('endP').textContent = used.length ? `The network countered you with ${[...new Set(used)].join(' and ').toLowerCase()}. It remembers part of this next time.` : won ? 'You finished before the network could adapt.' : 'You keep what you gathered. Upgrade and go again.';
  $('endR').innerHTML = [['Time', mm(time)], ['Best clear', S.bestTime ? mm(S.bestTime) : 'None yet'], ['Impacts landed', rams], ['Fastest impact', Math.round(topHit).toLocaleString('en-US') + ' m/s'], ['Bolt accuracy', shots ? Math.round(hits / shots * 100) + '%' : 'No shots'], ['Gathered', `${got.matter} / ${got.energy} / ${got.intel}`]].map(([a, b]) => `<div class="res">${a}<b>${b}</b></div>`).join('');
  shop(); $('next').textContent = won ? `Enter sector ${S.sector}` : 'Try again'; show('end'); $('end').scrollTop = 0;
}

// ---------- Input ----------
const keys = {}; let firing = false;
const stick = { id: 0, x: 0, y: 0, ox: 0, oy: 0 }, look = { id: 0, x: 0, y: 0 }, mouse = { x: 0, y: 0 };
function homeStick() { const s = $('stick'); s.style.left = `calc(var(--l) + 78px)`; s.style.top = `calc(100% - var(--b) - 86px)`; s.className = 'idle'; s.firstElementChild.style.transform = ''; }
const HOLD = { brake: 'KeyX', rise: 'Space', sink: 'KeyC', rollL: 'KeyQ', rollR: 'KeyE' };
function releaseTouch() { stick.id = look.id = 0; stick.x = stick.y = 0; homeStick(); $('fire').classList.remove('on'); for (const id in HOLD) { $(id).classList.remove('on'); keys[HOLD[id]] = false; } }
function turn(dx, dy, k) { const near = sel && selAng < .11 ? .62 : 1; k *= opt.sens * near; want.x -= dx * k; want.y -= dy * k * (opt.inv ? -1 : 1); }
const pad = $('pad');
pad.addEventListener('pointerdown', e => {
  if (state !== 'play') return; e.preventDefault();
  if (e.pointerType === 'mouse') { if (touch) { touch = false; layout(); } if (!locked) lock(); if (e.button === 0) firing = true; if (e.button === 2) scan(); return; }
  if (!touch) { touch = true; layout(); }
  if (e.clientX < W * .45 && !stick.id) { stick.id = e.pointerId; stick.ox = clamp(e.clientX, 70, W); stick.oy = clamp(e.clientY, 70, H - 70); const s = $('stick'); s.className = ''; s.style.left = stick.ox + 'px'; s.style.top = stick.oy + 'px'; }
  else if (!look.id) { look.id = e.pointerId; look.x = e.clientX; look.y = e.clientY; }
});
addEventListener('pointermove', e => {
  if (e.pointerType === 'mouse') { mouse.x = e.clientX / W * 2 - 1; mouse.y = e.clientY / H * 2 - 1; if (locked && state === 'play') turn(e.movementX, e.movementY, .0018); return; }
  if (e.pointerId === stick.id) {
    let x = (e.clientX - stick.ox) / 52, y = (e.clientY - stick.oy) / 52; const m = Math.hypot(x, y); if (m > 1) { x /= m; y /= m; }
    stick.x = Math.abs(x) < .12 ? 0 : x; stick.y = Math.abs(y) < .12 ? 0 : y; $('stick').firstElementChild.style.transform = `translate(${x * 52}px,${y * 52}px)`;
  } else if (e.pointerId === look.id) { const dx = e.clientX - look.x, dy = e.clientY - look.y, g = .0046 * (1 + Math.min(1, Math.hypot(dx, dy) / 26)); look.x = e.clientX; look.y = e.clientY; if (state === 'play') turn(dx, dy, g); }
});
let fireId = 0;
for (const t of ['pointerup', 'pointercancel']) addEventListener(t, e => {
  if (e.pointerType === 'mouse') { firing = false; return; }
  if (e.pointerId === stick.id) { stick.id = 0; stick.x = stick.y = 0; homeStick(); }
  if (e.pointerId === look.id) look.id = 0;
  if (e.pointerId === fireId) { fireId = 0; firing = false; $('fire').classList.remove('on'); }
});
$('fire').addEventListener('pointerdown', e => { e.preventDefault(); if (e.pointerType !== 'mouse') { e.target.releasePointerCapture?.(e.pointerId); fireId = e.pointerId; if (!look.id) { look.id = e.pointerId; look.x = e.clientX; look.y = e.clientY; } } firing = true; $('fire').classList.add('on'); });
$('boost').addEventListener('pointerdown', e => { e.preventDefault(); latch = !latch; });
$('scan').addEventListener('pointerdown', e => { e.preventDefault(); scan(); });
for (const id in HOLD) { $(id).addEventListener('pointerdown', e => { e.preventDefault(); keys[HOLD[id]] = true; $(id).classList.add('on'); }); for (const t of ['pointerup', 'pointercancel']) $(id).addEventListener(t, () => { keys[HOLD[id]] = false; $(id).classList.remove('on'); }); }
addEventListener('keydown', e => {
  if (e.code === 'Escape' || e.code === 'KeyP') { if (state === 'play') pause(); else if (state === 'pause' && e.code === 'KeyP') play(); return; }
  if (state !== 'play') return; if (/^(Space|Arrow|Tab)/.test(e.code) || e.ctrlKey) e.preventDefault(); if (e.repeat) return; keys[e.code] = true;
  if (e.code === 'KeyV') { opt.chase = !opt.chase; $('oChase').checked = opt.chase; save(); } if (e.code === 'KeyF') scan();
});
addEventListener('keyup', e => { keys[e.code] = false; });
document.addEventListener('pointerlockchange', () => { const was = locked; locked = document.pointerLockElement === pad; if (was && !locked && state === 'play') pause(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) { pause(); ac?.suspend?.(); } }); addEventListener('blur', pause);
for (const t of ['contextmenu', 'gesturestart', 'dblclick']) document.addEventListener(t, e => e.preventDefault());
document.addEventListener('touchmove', e => { if (state === 'play') e.preventDefault(); }, { passive: false });
addEventListener('resize', layout);
$('pause').addEventListener('click', pause); $('resume').addEventListener('click', play);
$('start').addEventListener('click', () => { setup(); play(); say(touch ? 'Left thumb flies. Right thumb aims.' : 'Unknown structure ahead', 3.5); });
$('restart').addEventListener('click', () => { setup(); play(); });
$('next').addEventListener('click', () => { setup(); play(); say(`Sector ${S.sector}`, 2.5); });
let wipeT = 0; $('wipe').addEventListener('click', () => { if (performance.now() - wipeT > 4000) { wipeT = performance.now(); $('wipe').textContent = 'Tap again to erase upgrades and sectors'; return; } S = fresh(); store(); $('wipe').textContent = 'Erase progress'; setup(); play(); });
if (document.fullscreenEnabled) { $('full').hidden = false; $('full').addEventListener('click', () => { const p = document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen(); p?.catch?.(() => { $('full').textContent = 'Full screen is blocked here'; }); }); }

// ---------- Sensors: distance and attention only, never what is drawn ----------
const MAT = { drone: 'light alloy', node: 'armour', station: 'layered composite' };
function wire(t, on) { t.wires.forEach(w => { w.visible = on; }); }
function sense(dt) {
  for (const t of targets()) {
    const d = t.obj.position.distanceTo(pos); if (t.det === 0 && d < T.detect) t.det = 1;
    if (t.det === 1) { const an = a1.copy(t.obj.position).sub(pos).angleTo(fwd); t.id += dt * (an < .16 ? 1.3 : d < 1500 ? .5 : 0); if (t.id > 1) { t.det = 2; if (t.type === 'drone') droneKnown = true; } }
  }
  if (!scanE) return;
  const pl = scanE === 'planet'; if (!pl && !scanE.alive) { scanE = null; return; }
  const an = pl ? planetAng() : a1.copy(scanE.obj.position).sub(pos).angleTo(fwd); if (an > .55) { scanE = null; say('Scan lost. Keep the target in view.', 1.6); sfx.no(); return; }
  scanP += dt / 1.3; if (scanP < 1) return; const t = scanE; scanE = null; sfx.scan(); buzz(15);
  if (pl) { planetKnown = true; gain('intel', 15); nodes.forEach(n => { n.det = Math.max(n.det, 2); }); stationE.det = Math.max(stationE.det, 2); say('Planet analyzed: three nodes power the station shield', 4); return; }
  t.det = 3; wire(t, true); gain('intel', { drone: 6, node: 12, station: 25 }[t.type]); if (t.type === 'drone') { droneKnown = true; drones.forEach(d => { d.det = Math.max(d.det, 2); }); }
  say(`${t.name}: ${MAT[t.type]}, weak points exposed`, 2.4);
}
const planetAng = () => Math.max(0, a1.copy(planet.position).angleTo(fwd) - .42);
function scan() {
  if (state !== 'play' || outro || scanE) return; let b = sel && sel.det < 3 ? sel : null, m = .45;
  if (!b) for (const t of targets()) { if (!t.det || t.det > 2) continue; const an = a1.copy(t.obj.position).sub(pos).angleTo(fwd); if (an < m) { m = an; b = t; } }
  if (!b && !planetKnown && planetAng() === 0) b = 'planet';
  if (!b) { say('Nothing new to scan ahead', 1.4); sfx.no(); return; } if (energy < T.scanCost) { say('Not enough energy to scan', 1.4); sfx.no(); return; }
  energy -= T.scanCost; scanE = b; scanP = 0; tone('sine', 500, 900, 1.2, .05);
}

// ---------- Combat ----------
function pickTarget() {
  sel = null; selAng = 9; let bestS = 9; const cone = touch ? .17 : .11;
  for (const t of targets()) {
    if (!t.det || (t.type === 'station' && !open())) continue;
    a1.copy(t.obj.position).sub(pos); const d = a1.length(); if (d > T.range + t.r) continue;
    if (S.up.lead) a1.addScaledVector(t.vel, d / T.boltSpeed); const raw = a1.angleTo(fwd), ang = Math.max(0, raw - Math.atan(t.r / d) * .7);
    if (ang < cone && ang + d * 2e-5 < bestS) { bestS = ang + d * 2e-5; sel = t; selAng = ang; lead.copy(a1).add(pos); }
  }
}
function shoot() {
  if (fireCD > 0) return; if (flat || energy < T.shotCost) { if (firing) { sfx.no(); fireCD = .3; } return; }
  energy -= T.shotCost; fireCD = T.fireGap; shots++;
  a2.copy(pos).addScaledVector(fwd, opt.chase ? 8 : 75).addScaledVector(up, opt.chase ? 0 : -9);
  if (sel && selAng < (touch ? .075 : .04)) a1.copy(lead).sub(a2).normalize(); else a1.copy(camera.position).addScaledVector(fwd, 1700).sub(a2).normalize();
  mine.add(a2, a1.clone().multiplyScalar(T.boltSpeed), T.boltDamage); sfx.shot();
}
// Every hit goes through here. info: { amount, type: 'bolt' | 'impact', point }
function applyDamage(t, info) {
  t.awake = true; burst(info.point, info.type === 'impact' ? 26 : 5, info.type === 'impact' ? 420 : 160, info.type === 'impact' ? 16 : 9, .5, info.type === 'impact' ? [3, 2, 1] : [1, 2.4, 3]);
  t.hp -= info.amount * mult(info.type) * (t.det === 3 ? 1.6 : 1); if (t.hp > 0) return false;
  t.alive = false; const ram = info.type === 'impact';
  if (t.type === 'drone') { t.obj.visible = false; kills++; hull = Math.min(100, hull + 4); gain('matter', ram ? 12 : 5); gain('energy', ram ? 3 : 7); boom(t.obj.position, .8); buzz(20); }
  if (t.type === 'node') {
    t.obj.visible = t.beam.visible = false; hull = Math.min(100, hull + 15); gain('matter', 20); gain('energy', 25); boom(t.obj.position, 1.9); shake = 1; buzz([30, 30, 50]); if (stage < 2) setStage(2); else objective();
    if (nodesUp()) { spawn(Math.min(1 + S.sector, 4), station.position); say(`Node down, ${nodesUp()} to go`); } else { say('Shield down. Hit the station!', 3.5); sfx.drop(); flash(station.position, 2600, 1, 0xff6a40, true); }
  }
  if (t.type === 'station') { won = true; outro = 3.6; gain('matter', 60); gain('energy', 40); foe.live.length = 0; drones.forEach(d => { if (d.alive) { d.alive = d.obj.visible = false; boom(d.obj.position, .7); } }); say('Command station destroyed', 4); buzz([60, 40, 120]); }
  return true;
}
function hurt(n) {
  if (outro) return; hull -= n; hurtA = Math.min(1, hurtA + n / 8); shake = Math.min(1, shake + n / 16); if (n > 3) { sfx.hurt(); buzz(40); }
  if (hull <= 0) { hull = 0; won = false; outro = 2.2; boom(pos, .5); probe.visible = false; }
}
// Kinetic energy from relative velocity; effective mass and resistance are tuning values
function impact(t, R) {
  a1.copy(vel).sub(t.vel); const v = a1.length(), E = .5 * T.mass * v * v; nrm.copy(old).sub(t.obj.position).normalize(); const close = -a1.dot(nrm);
  if (close < 90 || t.imp > 0) { if (pos.distanceTo(t.obj.position) < R) { pos.copy(t.obj.position).addScaledVector(nrm, R + 1); if (close > 0) vel.addScaledVector(nrm, close); } return; }
  t.imp = .35; rams++; topHit = Math.max(topHit, v); see('impact', t.type === 'drone' ? .2 : .26); a2.copy(t.obj.position).addScaledVector(nrm, R);
  const heavy = clamp(v / 1600, .3, 1.5), dead = applyDamage(t, { amount: Math.min(E / T.resist[t.type], t.max * T.hitCap[t.type]), type: 'impact', point: a2.clone() });
  slowT = calm ? 0 : .07 + heavy * .07; shake = Math.min(1.2, shake + .5 * heavy); sfx.ram(heavy); flash(a2, 260 * heavy + 120, .3, 0xffffff); buzz(30);
  if (act.over && boosting) energy = Math.max(0, energy - 25);
  hurt({ drone: 2, node: 7, station: 8 }[t.type] * (dead ? .5 : 1) * (boosting ? .7 : 1) * (act.impact ? 1.5 : 1));
  if (dead) vel.multiplyScalar(.85); else { pos.copy(t.obj.position).addScaledVector(nrm, R + 4); vel.addScaledVector(nrm, close * 1.3); if (t.type === 'drone') t.vel.addScaledVector(nrm, -close * 1.1); }
}
function foeShot(from, dmg, spread) {
  a1.copy(pos).sub(from); const d = a1.length(), v = T.enemyBolt * (1 + (S.sector - 1) * .06); if (act.strafe) spread *= .4; a1.addScaledVector(vel, d / v * (act.strafe ? 1 : rnd(.25, 1))).normalize(); a2.randomDirection().multiplyScalar(spread); a1.add(a2).normalize();
  foe.add(from, a1.clone().multiplyScalar(v), dmg); sfx.foe(clamp(700 / (d + 200), .1, 1));
}
// Bolts and the probe move far per frame, so test the whole segment, not just the end point
function sweep(o, p, c, r) { a2.copy(p).sub(o); a3.copy(c).sub(o); const l = a2.lengthSq(), k = l ? clamp(a3.dot(a2) / l, 0, 1) : 0; a2.multiplyScalar(k).add(o); return a2.distanceToSquared(c) < r * r; }

// ---------- Flight: orientation and velocity are independent, all six axes ----------
function spin(x, y, z) { q.multiply(dq.setFromEuler(eul.set(x, y, z))).normalize(); }
function fly(dt) {
  if (!touch && !locked) { const f = v => Math.abs(v) < .06 ? 0 : v; turn(f(mouse.x) * 900 * dt, f(mouse.y) * 700 * dt, .0018); }
  const e = 1 - Math.exp(-24 * dt), lim = Math.PI * dt, tx = clamp(want.x * e, -lim, lim), ty = clamp(want.y * e, -lim, lim); want.x = clamp(want.x - tx, -.6, .6); want.y = clamp(want.y - ty, -.6, .6);
  const k = (a, b) => (keys[a] || keys[b] ? 1 : 0), roll = k('KeyQ') - k('KeyE'), assist = opt.assist && !opt.spec;
  spin(ty, tx, roll * 1.9 * dt);
  if (touch && sel && selAng < .09 && (look.id || stick.id)) { a1.copy(lead).sub(pos).normalize(); fwd.set(0, 0, -1).applyQuaternion(q); dq.setFromUnitVectors(fwd, a1); a2.set(0, 0, 0); q.premultiply(new THREE.Quaternion().slerp(dq, Math.min(1, dt * 1.6))); }
  fwd.set(0, 0, -1).applyQuaternion(q); right.set(1, 0, 0).applyQuaternion(q);
  if (assist && !roll && Math.abs(fwd.y) < .93) { spin(0, 0, -right.y * Math.min(1, 2.2 * dt)); right.set(1, 0, 0).applyQuaternion(q); }
  up.set(0, 1, 0).applyQuaternion(q);
  let mz = clamp(k('KeyW', 'ArrowUp') - k('KeyS', 'ArrowDown') - stick.y, -1, 1); const mx = clamp(k('KeyD', 'ArrowRight') - k('KeyA', 'ArrowLeft') + stick.x, -1, 1), my = k('Space') - k('ControlLeft', 'KeyC');
  if (energy <= 0 && !flat) { flat = true; latch = false; say('Overload: weapons offline, thrust cut', 2); sfx.no(); } if (flat && energy > 25) flat = false;
  boosting = !!(latch || keys.ShiftLeft || keys.ShiftRight) && !flat; if (boosting && mz >= 0) mz = 1;
  a1.set(0, 0, 0).addScaledVector(fwd, mz * (mz < 0 ? .6 : 1)).addScaledVector(right, mx * .8).addScaledVector(up, my * .8); if (a1.lengthSq() > 1) a1.normalize();
  const push = a1.length(), A = Math.pow(1.3, S.up.accel), weak = flat ? .4 : 1; mode = flat ? 'Overload' : boosting ? 'Overdrive' : push > .05 ? 'Powered' : 'Inertial';
  if (assist) vel.lerp(a1.multiplyScalar((boosting ? T.over : T.cruise) * (1 + .12 * S.up.accel) * weak), 1 - Math.exp(-(boosting ? 1.5 : T.accel) * A * (push ? 1 : .5) * dt));
  else { const F = opt.spec ? T.spec : T.free; vel.addScaledVector(a1, (boosting ? F.overA : F.acc) * A * weak * dt); const cap = boosting ? F.over : F.top; if (vel.length() > cap) vel.setLength(Math.max(cap, vel.length() * (1 - dt))); }
  if (keys.KeyX) vel.multiplyScalar(Math.exp(-2.5 * dt));
  energy = clamp(energy + ((boosting ? 0 : fireCD > 0 ? T.regen * .55 : T.regen) - (boosting ? T.drive * 3 : push * T.drive)) * dt, 0, Emax());
  if (boosting) see('over', dt * .13); if (stage && Math.abs(mx) + Math.abs(my) > .5) see('strafe', dt * .045);
  old.copy(pos); pos.addScaledVector(vel, dt); collide();
  a1.copy(pos).sub(station.position); const far = a1.length(); if (far > T.bounds) { vel.addScaledVector(a1.normalize(), -(far - T.bounds) * 1.4 * dt); warnT -= dt; if (warnT <= 0) { say('Leaving the sector. Turn back.', 2); warnT = 3; } }
  bank += (clamp(tx / Math.max(dt, .001) * .5 - mx * .35, -.9, .9) - bank) * Math.min(1, dt * 7); tiltP += (clamp(ty / Math.max(dt, .001) * .1, -.2, .2) - tiltP) * Math.min(1, dt * 7);
  probe.position.copy(pos); probe.quaternion.slerp(q, 1 - Math.exp(-13 * dt)); probeBody.rotation.set(tiltP, 0, bank);
}
function collide() {
  for (const r of rocks) { if (r.gone || !sweep(old, pos, r.p, r.r + 9)) continue; const v = vel.length();
    if (.5 * T.mass * v * v > r.r * 9) { r.gone = true; r.im.setMatrixAt(r.i, new THREE.Matrix4().makeScale(0, 0, 0)); r.im.instanceMatrix.needsUpdate = true; gain('matter', Math.max(1, Math.round(r.r / 40))); burst(r.p, 40, 380, r.r * .35, 1.2, [.9, .7, .5]); flash(r.p, r.r * 4, .3, 0xffe2b8); sfx.ram(.7); vel.multiplyScalar(.88); slowT = calm ? 0 : .06; shake = Math.min(1, shake + .4); hurt(r.r / 45); continue; }
    nrm.copy(old).sub(r.p).normalize(); pos.copy(r.p).addScaledVector(nrm, r.r + 10); const s = vel.dot(nrm); if (s < 0) { vel.addScaledVector(nrm, -1.5 * s); if (s < -160) { hurt(12 * clamp(-s / 600, .3, 1.6)); burst(pos, 14, 120, 8, .5, [2, 1.6, 1]); } } }
  const c = station.position;
  if (shieldUp() && old.distanceTo(c) >= T.shieldR && sweep(old, pos, c, T.shieldR)) {
    const v = vel.length();
    if (boosting && v > T.breach) { breachT = 12; hurt(16); see('over', .3); flash(pos, 1500, .8, 0xff8a60, true); sfx.drop(); sfx.ram(1.4); shake = 1; vel.multiplyScalar(.7); say('Shield breached. 12 seconds.', 2.6); if (stage < 2) setStage(2); }
    else { nrm.copy(old).sub(c).normalize(); pos.copy(c).addScaledVector(nrm, T.shieldR + 4); const s = vel.dot(nrm); if (s < 0) vel.addScaledVector(nrm, -1.5 * s); shieldM.uniforms.hit.value = .28; if (s < -160) hurt(5); say(`Shield holds. Breach needs overdrive above ${T.breach} m/s.`, 2.4); }
  }
  for (const t of targets()) { const R = t.type === 'station' ? 215 : t.type === 'node' ? 130 : 80; if (sweep(old, pos, t.obj.position, R)) impact(t, R); if (outro) break; }
}

// ---------- Enemies: patrol, intercept from shared slots, fire in volleys ----------
function enemies(dt) {
  const awake = drones.filter(d => d.alive && d.awake), v = vel.length(); if (v > 1) a3.copy(vel).divideScalar(v); else a3.copy(fwd); const dir = a3.clone();
  volleyT -= dt; if (volleyT <= 0 && !outro) { awake.filter(d => d.obj.position.distanceTo(pos) < 1700).sort((a, b) => a.cd - b.cd).slice(0, 2 + Math.min(S.sector, 3)).forEach(d => { d.cd = .5; }); volleyT = act.over || act.strafe ? 6 : 4.4; }
  for (const d of drones) {
    if (!d.alive) continue; const o = d.obj; d.imp -= dt; a1.copy(pos).sub(o.position); const dist = a1.length(); if (!d.awake && dist < 1700) d.awake = true;
    d.ph += dt * .6; const i = awake.indexOf(d), n = Math.max(1, awake.length);
    if (i >= 0 && act.over) { const a = i / n * 6.283 + clockT * .3; a2.copy(right).multiplyScalar(Math.cos(a) * 150).addScaledVector(up, Math.sin(a) * 150).addScaledVector(dir, 620 + v * .35).add(pos); }
    else if (i >= 0) { const a = i / n * 6.283 + clockT * .35; a2.copy(right).multiplyScalar(Math.cos(a) * d.rad).addScaledVector(up, Math.sin(a) * d.rad * .6).addScaledVector(fwd, 520).addScaledVector(vel, .5).add(pos); }
    else a2.set(Math.cos(d.ph) * 330, Math.sin(d.ph * .7 + d.rad) * 165, Math.sin(d.ph) * 330).add(d.home.obj.position);
    a2.sub(o.position); const sp = Math.min(a2.length() * .9, T.droneSpeed * (dist > 1400 && d.awake ? 2.2 : 1 + S.sector * .05)); a2.normalize().multiplyScalar(sp);
    if (dist < 300) a2.addScaledVector(a1, -3 * (300 - dist) / Math.max(dist, 1) - .6); // never cling to the probe
    for (const e of drones) if (e !== d && e.alive) { a3.copy(o.position).sub(e.obj.position); const l = a3.length(); if (l < 200) a2.addScaledVector(a3, 1.6 * (200 - l) / Math.max(l, 1)); }
    for (const k of rocks) { if (k.gone) continue; a3.copy(o.position).sub(k.p); const l = a3.length(); if (l < k.r + 130) a2.addScaledVector(a3, 340 / l); }
    if (shieldUp()) { a3.copy(o.position).sub(station.position); const l = a3.length(); if (l < T.shieldR + 110) { a2.addScaledVector(a3, 900 / l); if (l < T.shieldR + 40) o.position.copy(station.position).addScaledVector(a3, (T.shieldR + 40) / l); } }
    d.vel.lerp(a2, 1 - Math.exp(-1.8 * dt)); o.position.addScaledVector(d.vel, dt); o.lookAt(d.awake ? pos : a2.add(o.position)); d.body.rotation.z += (clamp(-d.vel.dot(right) / 260, -.8, .8) - d.body.rotation.z) * dt * 3;
    d.cd -= dt; d.eye.scale.setScalar(d.cd < .5 && dist < 1700 && d.awake ? 70 + (1 - d.cd / .5) * 160 : 70);
    if (d.cd <= 0) { if (dist < 1700 && d.awake && !outro) foeShot(a3.copy(o.position), T.droneHit, .035); d.cd = rnd(4, 7) * (act.strafe ? 1.35 : 1); }
  }
  for (const n of nodes) { if (!n.alive) continue; n.imp -= dt; n.spin.rotation.y += dt * .6; n.cd -= dt; n.gl.scale.setScalar(400 + (n.cd < .5 ? (1 - n.cd / .5) * 260 : 0)); if (n.cd <= 0) { if (n.obj.position.distanceTo(pos) < 1700 && !outro) foeShot(a3.copy(n.obj.position), T.nodeHit, .02); n.cd = 2.1; } }
  stRing.rotation.y += dt * .12; stationE.imp -= dt; if (breachT > 0) { breachT -= dt; if (breachT <= 0 && nodesUp()) say('Shield restored', 1.8); }
  const u = shieldM.uniforms; u.t.value += dt; u.hit.value *= Math.exp(-5 * dt); u.a.value = clamp(u.a.value + (shieldUp() ? dt : -dt * 1.4), 0, 1); shield.visible = u.a.value > 0;
  if (open() && stationE.alive) { stationE.cd -= dt; if (stationE.cd <= 0) { if (station.position.distanceTo(pos) < 2400 && !outro) { const a = Math.floor(rnd(0, 4)) / 4 * 6.283 - stRing.rotation.y; foeShot(a3.set(Math.cos(a) * 372, 82, Math.sin(a) * 372).add(station.position), T.stationHit, .035); } stationE.cd = stationE.hp < stationE.max / 2 ? .55 : .8; } }
}
function bolts(dt) {
  const ts = targets(), sh = shieldUp();
  for (const L of [mine, foe]) for (let i = L.live.length - 1; i >= 0; i--) {
    const b = L.live[i]; b.o.copy(b.p); b.p.addScaledVector(b.v, dt); b.life -= dt; let gone = b.life <= 0;
    if (!gone && L === mine) {
      if (sh && b.o.distanceTo(station.position) > T.shieldR && sweep(b.o, b.p, station.position, T.shieldR)) { gone = true; shieldM.uniforms.hit.value = .28; if (msgT <= 0) say('Shielded: drop the nodes or breach it', 1.6); }
      if (!gone) for (const t of ts) if (t.alive && sweep(b.o, b.p, t.obj.position, t.r)) { hits++; hitA = 1; sfx.hit(); see('bolt', .013); applyDamage(t, { amount: b.dmg, type: 'bolt', point: a2.clone() }); gone = true; break; } }
    if (!gone && L === foe && !outro && sweep(b.o, b.p, pos, 17)) { hurt(b.dmg); gone = true; }
    if (!gone) for (const r of rocks) if (!r.gone && sweep(b.o, b.p, r.p, r.r)) { burst(a2, 6, 90, 14, .6, [.9, .75, .6]); gone = true; break; }
    if (gone) L.live.splice(i, 1);
  }
  mine.draw(); foe.draw();
}

// ---------- Camera and HUD ----------
let fovK = 0;
function view(dt, t) {
  if (state === 'intro') { // poster shot: probe large above the planet
    const p = H > W, s = Math.sin(t * .25) * .25; probe.visible = true; probe.position.set(p ? -.9 : 3.5, p ? 4.4 : 1.6, 0); probe.quaternion.setFromEuler(eul.set(.12, .62 + s, .25)); flame.scale.setScalar(4.5);
    camera.position.set(p ? 1.2 : -4, p ? 2.2 : 2, p ? 17 : 13); camera.rotation.set(p ? -.22 : -.12, p ? 0 : .02, 0); camera.fov = 58;
  } else {
    shake = Math.max(0, shake - dt * 1.7); hurtA = Math.max(0, hurtA - dt * 2); fovK += ((boosting && !outro ? 1 : 0) - fovK) * Math.min(1, dt * 4);
    camera.position.copy(pos); if (opt.chase) camera.position.addScaledVector(fwd, -21 - fovK * 5).addScaledVector(up, 6.2); probe.visible = opt.chase && !(outro && !won);
    camera.quaternion.copy(q); if (!calm) { const s = shake * shake * .035; camera.rotateX(rnd(-s, s)); camera.rotateY(rnd(-s, s)); camera.rotateZ(rnd(-s, s) - (opt.chase ? 0 : bank * -.12)); }
    camera.fov = (W < H ? 78 : 66) + (calm ? 0 : fovK * 15); flame.scale.setScalar((2.4 + vel.length() / 400 + (boosting ? 3 : 0)) * rnd(.9, 1.1));
  }
  camera.updateProjectionMatrix(); camera.updateMatrixWorld(); sky.position.copy(camera.position); globe.rotation.y += dt * .004;
  dustM.uniforms.o.value.copy(camera.position); dustM.uniforms.v.value.copy(vel).clampLength(0, 5000); dustM.uniforms.a.value = state === 'intro' ? 0 : clamp(vel.length() / 800, 0, 1); pm.uniforms.h.value = H * pr / Math.tan(camera.fov * Math.PI / 360) / 2;
  if (humG) { humG.gain.value = opt.snd && state === 'play' ? .02 + Math.min(vel.length(), 3000) / 18000 : 0; hum.frequency.value = 42 + Math.min(vel.length(), 4000) / 22; }
}
const marks = []; let hudT = 0;
function mark(i) { while (marks.length <= i) { const e = document.createElement('div'); e.className = 'mk'; e.innerHTML = '<b></b><u></u><span></span>'; $('marks').appendChild(e); const [b, u, t] = e.children; marks.push({ e, b, u, t }); } return marks[i]; }
const scr = { x: 0, y: 0, z: 0 };
function project(p) { a1.copy(p).applyMatrix4(camera.matrixWorldInverse); const k = H / 2 / Math.tan(camera.fov * Math.PI / 360); scr.z = -a1.z; scr.k = k; scr.x = a1.x / scr.z * k; scr.y = -a1.y / scr.z * k; return scr.z > 1 && Math.abs(scr.x) < W / 2 - 14 && Math.abs(scr.y) < H / 2 - 14; }
const km = d => d < 1000 ? Math.round(d / 10) * 10 + ' m' : (d / 1000).toFixed(1) + ' km';
function info(t) { const d = km(t.obj.position.distanceTo(pos)); if (t.det < 2) return t.det ? `Contact, ${d}` : `Unknown signal, ${d}`; const c = Math.round(a3.copy(vel).sub(t.vel).dot(a2.copy(t.obj.position).sub(pos).normalize())); return t.det === 2 ? `${t.name}, ${d}` : `${t.name}, ${d}\nIntegrity ${Math.ceil(Math.max(0, t.hp / t.max) * 100)}%, closing ${c} m/s`; }
function hud(dt) {
  let i = 0; const slow = (hudT -= dt) <= 0; if (slow) hudT = .1; let known = 0, unk = 0;
  for (const t of targets()) {
    t.det ? known++ : unk++; if (t.type === 'drone' && !t.det) continue;
    const m = mark(i++), on = project(t.obj.position), foc = on && (t === sel || t === scanE || (stage === 0 && t === stationE)); m.e.style.display = ''; m.e.className = 'mk d' + t.det + (foc ? ' foc' : '');
    m.u.hidden = on || (t.type === 'drone' && !t.awake); m.b.hidden = !on; m.t.hidden = !foc;
    if (on) { const s = t.det < 2 ? 12 : Math.min(clamp(t.size / scr.z * scr.k * 2.3, 20, 240), W * .6); m.e.style.transform = `translate(${W / 2 + scr.x}px,${H / 2 + scr.y}px)`; m.b.style.width = m.b.style.height = s + 'px'; if (foc) { m.t.style.top = s / 2 + 8 + 'px'; if (slow || !m.t.textContent) m.t.textContent = info(t); } }
    else { const an = Math.atan2(-a1.y, a1.x); m.e.style.transform = `translate(${W / 2 + Math.cos(an) * W * .4}px,${H / 2 + Math.sin(an) * H * .29}px) rotate(${an}rad)`; }
  }
  for (; i < marks.length; i++) marks[i].e.style.display = 'none';
  const sp = vel.length(); let vis = sp > 40; if (vis) { a2.copy(vel).multiplyScalar(5000 / sp).add(camera.position); vis = project(a2); } $('pro').hidden = !vis; if (vis) $('pro').style.transform = `translate(${W / 2 + scr.x}px,${H / 2 + scr.y}px)`;
  $('ret').className = sel && selAng < .075 ? 'on' : ''; hitA = Math.max(0, hitA - dt * 6); $('hit').style.opacity = hitA; $('hurt').style.opacity = Math.max(hurtA * .8, hull < 30 ? .28 + Math.sin(clockT * 5) * .12 : 0);
  $('enB').style.transform = `scaleX(${energy / Emax()})`; $('enB').style.background = flat ? 'var(--red)' : ''; $('hullB').style.transform = `scaleX(${hull / 100})`; $('boost').classList.toggle('on', boosting); $('scan').classList.toggle('on', !!scanE); $('sweep').hidden = !scanE; if (scanE) $('sweep').style.setProperty('--p', scanP * 360 + 'deg');
  if (slow) { $('hullT').textContent = Math.ceil(hull); $('enT').textContent = Math.round(energy); $('spd').textContent = Math.round(sp).toLocaleString('en-US') + ' m/s'; $('mode').textContent = mode; $('sens').textContent = breachT > 0 && nodesUp() ? `Breach closes in ${Math.ceil(breachT)} s` : known ? `${known} contacts${unk ? `, ${unk} unknown` : ''}` : `${unk} unknown signals`; $('cnt').textContent = Object.keys(act).map(k => COUNTERS[k].name).join(', '); }
  if (msgT > 0 && (msgT -= dt) <= 0) $('msg').style.opacity = 0;
}

// ---------- Loop: long frames are split into equal substeps, so physics match at any frame rate ----------
function step(dt) {
  clockT += dt;
  if (state === 'play') {
    let g = outro ? dt * .45 : dt; if (slowT > 0) { slowT -= dt; g *= .12; } if (!outro) time += dt;
    const n = Math.max(1, Math.ceil(g * 75)), h = g / n;
    for (let i = 0; i < n; i++) { fireCD -= h; if (!(outro && !won)) fly(h); pickTarget(); if (!outro && (firing || (opt.auto && sel && sel.det > 1 && selAng < .06 && !flat && !boosting && energy > Emax() * T.reserve))) shoot(); enemies(h); bolts(h); if (state !== 'play') break; }
    if (!outro) { sense(dt); network(dt); flow(dt); }
    if (outro) { outro -= dt; if (won && Math.random() < dt * 9) boom(a3.randomDirection().multiplyScalar(300).add(station.position).clone(), rnd(.8, 1.5)); if (won && outro < 1.6 && station.visible) { station.visible = false; boom(station.position, 4); flash(station.position, 4200, 1.4, 0xffc79a, true); shake = 1; } }
  }
  if (state !== 'pause') { stepParticles(dt); for (const f of flashes) { if (f.l <= 0) { f.s.visible = false; continue; } f.l -= dt; const k = Math.max(0, f.l / f.m); f.s.material.opacity = k; f.s.scale.setScalar(f.z * (f.ring ? 1.15 - k : .5 + k * .5)); } }
  if (state !== 'pause') view(dt, clockT); if (state === 'play') { hud(dt); if (outro < 0) finish(); }
}
// Drops resolution when the phone cannot hold the frame rate, raises it again when it can
let last = performance.now(), acc = 0, cnt = 0, good = 0;
function tune(ms) { acc += ms; if (++cnt < 50) return; const m = acc / cnt; acc = cnt = 0; const o = pr; if (m > 22 && pr > .8) { pr = Math.max(.8, pr * .85); good = -6; } else if (m < 17.5 && pr < maxPR && ++good > 4) { pr = Math.min(maxPR, pr * 1.1); good = 0; } if (o !== pr) { renderer.setPixelRatio(pr); renderer.setSize(W, H, false); } }
function frame(now) { if (!nv.auto) return; requestAnimationFrame(frame); const ms = now - last; last = now; if (ms > 0 && ms < 200 && state === 'play') tune(ms); if (state === 'pause') return; step(clamp(ms / 1000, 0, .05)); renderer.render(scene, camera); }
const nv = window.game = { auto: true, T, step, render: () => renderer.render(scene, camera), get s() { return { state, stage, hull, energy, time, shots, hits, kills, rams, topHit, nodes: nodesUp(), boss: stationE.hp, breachT, mode, sel: sel?.type, det: sel?.det, mem: { ...mem }, act: Object.keys(act), used, budget, pos: pos.toArray(), v: vel.length(), q: q.toArray(), res: S.res, up: S.up, sector: S.sector, msg: $('msg').textContent, calls: renderer.info.render.calls }; },
  aim(p) { const m = new THREE.Matrix4().lookAt(pos, p, V(0, 1, 0)); q.setFromRotationMatrix(m); want.x = want.y = 0; }, nodes, drones, station: stationE };

$('keys').innerHTML = (touch ? [['Left thumb', 'fly and strafe'], ['Right thumb', 'aim, fires on its own when on target'], ['Overdrive', 'ram things. Impact force grows with speed squared'], ['Scan', 'reveals weak points, earns intelligence']] : [['WASD', 'fly and strafe, Space and C up and down, Q and E roll'], ['Mouse', 'aim, left fires, right scans for weak points'], ['Shift', 'overdrive: ram things, force grows with speed squared'], ['V, P', 'chase view, pause']]).map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('');
homeStick(); layout(); setup(); renderer.compile(scene, camera); $('start').disabled = false; $('start').textContent = S.cleared || S.sector > 1 ? `Continue, sector ${S.sector}` : 'Launch probe';
requestAnimationFrame(frame);
}
if (!window.THREE) fail('The 3D library did not load. Check the connection and reload.');
else try { boot(); } catch (e) { console.error(e); fail('This browser could not start WebGL. Try another browser, or turn off low power mode.'); }
}
