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
  // Probe. Everything the enemy flies is at least four times slower than its cruise speed.
  cruise: 1600, over: 9000, accel: 4.5, overAccel: 1.5,       // flight assist on, m/s
  free: { acc: 900, overA: 5000, top: 5000, over: 14000 },    // flight assist off
  spec: { acc: 100, overA: 300, top: 10000, over: 50000 },    // architecture doc 2.1; overdrive thrust = 3x is my reading
  regen: 11, drive: 3, shotCost: 1.6, scanCost: 10, pulseCost: 30, // energy per second or per use; overdrive costs 3x drive
  reserve: .5,                                                // auto-fire never spends the last half: that is overdrive's
  mass: 2000, breach: 5500, breachWeak: 3600, breachTime: 20,                   // kg; m/s through the shield; s it stays open
  pierce: 2500,                                               // above this the probe goes through what it hits
  // Structure, in tonnes of TNT. A 2 t probe carries 0.6 t at cruise speed and 19 t at 9,000 m/s.
  hp: { drone: .42, lead: 1.4, turret: 2.6, node: 30, frigate: 30, station: 260 }, cap: { drone: 99, turret: 99, node: 1, frigate: 1, station: .16 },
  selfHurt: { drone: .5, turret: 2, node: 3, frigate: 5, station: 6 }, // energy, not health: the droplet does not dent
  boltSpeed: 10000, boltDamage: .085, fireGap: .11, gun: 6000, // m
  // Network. Slow hulls, fast rounds. track: fastest crossing a gun can follow, in rad/s
  wingSpeed: 420, wingHit: 2.2, droneSpeed: 380, droneAccel: 90, frigateSpeed: 150, slug: 3800, reach: 7000,
  track: { drone: .5, node: .34, turret: .3, lance: .11 }, droneHit: 3.5, nodeHit: 5, turretHit: 5, lanceHit: 20, missileHit: 9,
  missile: 2600, missileTurn: .85, missileLife: 10,
  // Nothing here kills the probe. Hits drain energy; without energy, hits and fields build up containment.
  containHit: 1.5, containField: 4.5, sphereTime: 5, release: 9,
  // The strike: seconds of thought, energy per ship, m/s along the line
  press: 11, pressMax: 22, harden: 1.6, focus: 5, crawl: .035, strikeCost: 8, strikeV: 26000, curtain: 14,
  // Warships: they turn slowly, and plating makes them slower still. spreadFire: chance that a burning ship takes a neighbour with it
  shipSpeed: 130, turn: .11, turnPlated: .045, spreadFire: .12,
  detect: 45000, bounds: 52000, shieldR: 2600
};
const STR = 5, NR = 420; // station scale, shield node radius
const tnt = v => .5 * T.mass * v * v / 4.184e9;

// ---------- Settings ----------
const opt = { auto: touch, assist: true, chase: false, spec: false, inv: false, snd: true, sens: 1 };
try { Object.assign(opt, JSON.parse(localStorage.getItem('ceraphim-opt2') || '{}')); } catch (e) {}
const save = () => { try { localStorage.setItem('ceraphim-opt2', JSON.stringify(opt)); } catch (e) {} };
for (const [id, k] of [['oAssist','assist'],['oChase','chase'],['oInv','inv'],['oSnd','snd'],['oSens','sens']]) {
  const e = $(id), box = e.type === 'checkbox';
  if (box) e.checked = opt[k]; else e.value = opt[k];
  e.addEventListener('input', () => { opt[k] = box ? e.checked : +e.value; save(); layout(); });
}

// ---------- Renderer ----------
const renderer = new THREE.WebGLRenderer({ antialias: devicePixelRatio < 2, powerPreference: 'high-performance' });
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.1;
$('view').appendChild(renderer.domElement);
renderer.domElement.addEventListener('webglcontextlost', e => { e.preventDefault(); pause(); say('Graphics were reset. Reload the page.', 9); });
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(70, 1, 4, 170000);
let W = 1, H = 1, maxPR = Math.min(devicePixelRatio, 2), pr = maxPR;
function layout() {
  W = innerWidth; H = innerHeight;
  camera.aspect = W / H;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(pr); renderer.setSize(W, H, false);
  $('touch').hidden = !touch; opt.spec = false; const raw = !opt.assist || opt.spec; for (const id of ['brake', 'rollL', 'rollR', 'rise', 'sink']) $(id).hidden = !raw;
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
  const stars = new THREE.Points(g, new THREE.ShaderMaterial({ depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, uniforms: { r: { value: pr } },
    vertexShader: 'attribute float s;attribute vec3 c;varying vec3 k;uniform float r;void main(){k=c;gl_PointSize=s*r*1.3;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'varying vec3 k;void main(){float d=length(gl_PointCoord-.5);gl_FragColor=vec4(k,smoothstep(.5,.1,d));}' }));
  stars.frustumCulled = false; stars.renderOrder = -9; sky.add(stars);
}
const PR = 34000, planet = new THREE.Group(); planet.position.set(-21000, -33000, -66000); sky.add(planet);
const planetTex = bake(2048, 1024, `float e=fbm(d*2.4+fbm(d*2.)*.9);float land=smoothstep(.53,.56,e);float r=fbm(d*14.);
 vec3 sea=mix(vec3(.008,.05,.10),vec3(.02,.20,.26),smoothstep(.40,.54,e));vec3 gr=mix(vec3(.20,.13,.07),vec3(.42,.30,.18),r);gr=mix(gr,vec3(.05,.12,.07),smoothstep(.62,.45,r)*(1.-abs(d.y)));
 vec3 c=mix(sea,gr,land);c=mix(c,vec3(.8,.88,.92),smoothstep(1.03,1.09,abs(d.y)+r*.14));
 float cl=smoothstep(.55,.85,fbm(d*vec3(3.,6.,3.)+fbm(d*5.)*1.4));c=mix(c,vec3(.40,.48,.53),cl*.85);
 float city=land*smoothstep(.62,.8,n(d*110.))*smoothstep(.5,.62,n(d*13.))*(1.-cl);gl_FragColor=vec4(sqrt(c),city);`);
planetTex.anisotropy = 4;
const PV = 'varying vec2 u;varying vec3 w,e;void main(){u=uv;w=normalize(mat3(modelMatrix)*normal);vec4 p=modelMatrix*vec4(position,1.);e=normalize(cameraPosition-p.xyz);gl_Position=projectionMatrix*viewMatrix*p;}';
const globe = new THREE.Mesh(new THREE.SphereGeometry(PR, 80, 56), new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { m: { value: planetTex }, s: { value: sunDir } }, vertexShader: PV,
  fragmentShader: `uniform sampler2D m;uniform vec3 s;varying vec2 u;varying vec3 w,e;void main(){vec4 t=texture2D(m,u);vec3 c=t.rgb*t.rgb;float l=dot(w,s);float d=smoothstep(-.12,.7,l);
  vec3 o=c*d*1.45+c*vec3(.9,.3,.12)*smoothstep(.22,0.,abs(l))*.5+vec3(1.,.55,.2)*t.a*smoothstep(.08,-.15,l)*1.6;
  float f=pow(1.-max(dot(w,e),0.),3.);o+=vec3(.16,.55,.8)*f*smoothstep(-.3,.5,l)*1.5;gl_FragColor=vec4(o,1.);${OUT}}` }));
globe.rotation.set(1.15, 2.2, .35); planet.add(globe); globe.renderOrder = -7;
const air = new THREE.Mesh(new THREE.SphereGeometry(PR * 1.045, 64, 40), new THREE.ShaderMaterial({ side: THREE.BackSide, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { s: { value: sunDir } }, vertexShader: PV,
  fragmentShader: `uniform vec3 s;varying vec2 u;varying vec3 w,e;void main(){float f=pow(clamp(-dot(w,e)*3.1,0.,1.),2.2);gl_FragColor=vec4(vec3(.15,.55,.85)*f*smoothstep(-.35,.5,dot(w,s))*1.3,1.);${OUT}}` })); air.renderOrder = -8; planet.add(air);
function radial(stops) {
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  stops.forEach(([o, a]) => g.addColorStop(o, `rgba(255,255,255,${a})`)); x.fillStyle = g; x.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c);
}
const glowT = radial([[0, 1], [.18, .7], [.45, .18], [1, 0]]), ringT = radial([[0, 0], [.72, 0], [.86, .9], [.92, .5], [1, 0]]);
const spriteMat = (map, color, o = 1) => new THREE.SpriteMaterial({ map, color, opacity: o, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
const sunS = new THREE.Sprite(spriteMat(glowT, 0xffe6c2)); sunS.position.copy(sunDir).multiplyScalar(120000); sunS.scale.setScalar(46000); sunS.material.transparent = false; sunS.material.depthTest = false; sunS.renderOrder = -8; sky.add(sunS);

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
  const pts = [];  for (let i = 0; i <= 90; i++) { const a = i / 90 * Math.PI; pts.push(new THREE.Vector2(Math.max(0, 1.75 * Math.sin(a) * Math.pow(Math.sin(a / 2), 1.7)), 4.3 * Math.cos(a) + 1)); }
  const skin = new THREE.MeshStandardMaterial({ color: 0xf4f8fa, metalness: 1, roughness: .035, side: THREE.DoubleSide, envMapIntensity: 1.1 });
  { const e = new THREE.Scene(), pm = new THREE.PMREMGenerator(renderer), box = (c, i, p, z) => { const o = new THREE.Mesh(new THREE.BoxGeometry(...z), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(i) })); o.position.set(...p); o.lookAt(0, 0, 0); e.add(o); }; e.background = new THREE.Color(0x40606e); box(0xfff4e6, 11, [8, 6, 5], [5, 4, .1]); box(0xe8f6ff, 1.5, [0, 10, 0], [16, 16, .1]); box(0x2f8fc0, 1.1, [0, -9, 0], [18, 18, .1]); box(0x0a141c, 1, [-3, 1, 9], [22, 2.5, .1]); skin.envMap = pm.fromScene(e, .02).texture; pm.dispose(); }
  mesh(new THREE.LatheGeometry(pts, 96), skin, null, [Math.PI / 2, 0, 0], probeBody);
}
const flame = new THREE.Sprite(spriteMat(glowT, 0x6fe6ff)); // never added: the droplet has no visible drive

// Windows: tiny lights are the only honest clue to how large these things are
const sheet = (w, h, draw, srgb = true) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d')); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
const winT = sheet(1024, 512, x => { x.fillStyle = '#000'; x.fillRect(0, 0, 1024, 512); for (let r = 0; r < 34; r++) { if (Math.random() < .42) continue; const a = rnd(.15, .6); for (let i = 0; i < 170; i++) if (Math.random() < a) { x.fillStyle = ['#ffd9a0', '#ffe9c8', '#bfe4ff'][Math.floor(Math.random() * 3)]; x.globalAlpha = rnd(.3, 1); x.fillRect(i * 6 + 2, r * 15 + 6, 2, 2); } } });
const panT = sheet(1024, 512, x => { x.fillStyle = '#c4c8cb'; x.fillRect(0, 0, 1024, 512); for (let i = 0; i < 420; i++) { const g = Math.floor(rnd(120, 235)); x.fillStyle = `rgb(${g},${g + 3},${g + 6})`; x.globalAlpha = .75; const w = Math.pow(2, Math.floor(rnd(3, 8))), h = Math.pow(2, Math.floor(rnd(2, 6))); x.fillRect(Math.floor(rnd(0, 1024) / 8) * 8, Math.floor(rnd(0, 512) / 8) * 8, w, h); } x.globalAlpha = .55; x.fillStyle = '#23282c'; for (let i = 0; i < 120; i++) Math.random() < .5 ? x.fillRect(Math.floor(rnd(0, 128)) * 8, Math.floor(rnd(0, 64)) * 8, rnd(40, 320), 1.5) : x.fillRect(Math.floor(rnd(0, 128)) * 8, Math.floor(rnd(0, 64)) * 8, 1.5, rnd(20, 140)); });
const windows = (color, u, v, r = .4) => { const m = metal(color, r, 0xffffff, 1.5), t = winT.clone(); t.repeat.set(u, v); t.needsUpdate = true; m.emissiveMap = t; const p = panT.clone(); p.repeat.set(u, v); p.needsUpdate = true; m.map = p; return m; };
// Many boxes, one draw call. parts: [geometry, colour, x, y, z, rx, ry, rz]
function fuse(parts) {
  const P = [], N = [], C = [], U = [], c = new THREE.Color();
  for (const [g0, col, x = 0, y = 0, z = 0, a = 0, b = 0, d = 0] of parts) {
    const g = g0.index ? g0.toNonIndexed() : g0.clone(); g.applyMatrix4(new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(a, b, d)), V(1, 1, 1))); g.computeVertexNormals(); c.set(col);
    P.push(...g.attributes.position.array); N.push(...g.attributes.normal.array); U.push(...g.attributes.uv.array); for (let i = 0; i < g.attributes.position.count; i++) C.push(c.r, c.g, c.b);
  }
  const g = new THREE.BufferGeometry(); for (const [k, v, n] of [['position', P, 3], ['normal', N, 3], ['color', C, 3], ['uv', U, 2]]) g.setAttribute(k, new THREE.Float32BufferAttribute(v, n)); return g;
}
const Box = (x, y, z) => new THREE.BoxGeometry(x, y, z);

// Command station: 3.7 km across
const station = new THREE.Group(); station.scale.setScalar(STR); scene.add(station);
const stRing = new THREE.Group(), stCore = new THREE.Group(), stParts = []; station.add(stRing, stCore);
{
  const bodyM = windows(0x7d929d, 7, 2), modM = windows(0x71868f, 1, 1), modD = windows(0x3b4d59, 1, 1);
  mesh(new THREE.CylinderGeometry(70, 118, 150, 14), bodyM, [0, 95, 0], null, stCore); mesh(new THREE.CylinderGeometry(118, 50, 210, 14), bodyM, [0, -85, 0], null, stCore);
  mesh(new THREE.CylinderGeometry(122, 122, 10, 48), redGlow, [0, 20, 0], null, stCore); for (const y of [60, 105, 150]) mesh(new THREE.CylinderGeometry(112 - (y - 20) * .3, 116 - (y - 20) * .3, 5, 40), dark, [0, y, 0], null, stCore);
  mesh(new THREE.CylinderGeometry(3, 11, 260, 8), plate, [0, 290, 0], null, stCore); mesh(new THREE.SphereGeometry(13, 14, 10), redGlow, [0, 425, 0], null, stCore);
  mesh(new THREE.CylinderGeometry(34, 8, 190, 10), dark, [0, -280, 0], null, stCore);
  for (let i = 0; i < 4; i++) { const a = i * 1.571 + .78; stParts.push(mesh(Box(150, 4, 62), dark, [Math.cos(a) * 118, -215, Math.sin(a) * 118], [0, -a, .12], stCore)); }
  mesh(new THREE.TorusGeometry(360, 24, 10, 96), plate, null, [Math.PI / 2, 0, 0], stRing); mesh(new THREE.TorusGeometry(360, 4, 6, 96), redGlow, [0, 25, 0], [Math.PI / 2, 0, 0], stRing);
  for (let i = 0; i < 24; i++) { const a = i / 24 * 6.283, big = i % 4 === 0; stParts.push(mesh(Box(big ? 84 : 58, big ? 74 : rnd(34, 58), 64), i % 3 ? modM : modD, [Math.cos(a) * 372, 0, Math.sin(a) * 372], [0, -a, 0], stRing)); }
  for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283; mesh(Box(262, 16, 22), i % 2 ? dark : plate, [Math.cos(a) * 228, 0, Math.sin(a) * 228], [0, -a, 0], stRing); }
}
const shieldM = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { t: { value: 0 }, hit: { value: 0 }, a: { value: 1 }, hp: { value: V(0, 0, 1) } },
  vertexShader: 'varying vec3 q,w,e;varying float z;void main(){q=normalize(position);w=normalize(normalMatrix*normal);vec4 p=modelViewMatrix*vec4(position,1.);z=length(p.xyz);e=normalize(-p.xyz);gl_Position=projectionMatrix*p;}',
  fragmentShader: `uniform float t,hit,a;uniform vec3 hp;varying vec3 q,w,e;varying float z;void main(){float f=pow(1.-abs(dot(w,e)),2.6);float b=smoothstep(.95,1.,sin(q.y*70.-t*1.6));float d=distance(q,hp);float r=hit*smoothstep(.5,0.,abs(d-(1.-hit)*1.4))*.9;gl_FragColor=vec4(vec3(1.,.28,.14)*(f*.42+b*.05+r)*a*(.12+.88*smoothstep(300.,5200.,z)),1.);${OUT}}` });
const shield = new THREE.Mesh(new THREE.SphereGeometry(T.shieldR / STR, 64, 40), shieldM); station.add(shield);
const stationE = { type: 'station', name: 'Command station', obj: station, vel: V(), r: 600, size: 1900 };
// Distance to the station's solid parts: a spindle and a ring, so shots and rams go through the gaps
const ringD = p => Math.hypot(Math.hypot(p.x, p.z) - 1840, p.y) - 190, coreD = p => { const y = clamp(p.y, -1250, 800); return Math.hypot(p.x, p.y - y, p.z) - (y > -300 ? 520 : 300); };
function march(o, p, r, dist, at) { tv.copy(p).sub(o); const L = tv.length(); if (!L) return dist(o) < r ? a2.copy(o) : null; tv.divideScalar(L); let s = 0; for (let i = 0; i < 40 && s <= L; i++) { a2.copy(o).addScaledVector(tv, s); const d = dist(at ? a4.copy(a2).sub(at) : a2) - r; if (d < 2) return a2; s += d; } return null; }
const tv = V(), a4 = V();

const beamM = new THREE.MeshBasicMaterial({ color: 0xff5230, transparent: true, opacity: .4, blending: THREE.AdditiveBlending, depthWrite: false });
const NODE_AT = [[10500, 2600, 5200], [6200, -3600, -9800], [-9800, -1800, 6800], [-7600, 4600, -7800]];
// The defense network. Each installation does something the battle notices when it is gone.
const ROLES = [
  { id: 'track', name: 'Tracking array', color: 0x5fd0ff, feeds: false, lost: 'Tracking array gone. Their guns turn at half speed.' },
  { id: 'command', name: 'Command relay', color: 0xffd060, feeds: false, lost: 'Command relay gone. They cannot adapt or close formations.' },
  { id: 'power', name: 'Power plant', color: 0xff5a38, feeds: true, lost: 'Power plant gone. No lance, slow batteries, weaker shield.' },
  { id: 'shield', name: 'Shield emitter', color: 0xff5a38, feeds: true, lost: 'Shield emitter gone. The shield is weaker.' }
];
const nodes = NODE_AT.map((at, i) => {
  const g = new THREE.Group(); g.position.set(...at); g.scale.setScalar(3.2); scene.add(g);
  const spin = new THREE.Group(), heart = new THREE.Group(); g.add(spin, heart); const parts = [], w1 = windows(0x8fa5b0, .5, 2), w2 = windows(0x3b4d59, .5, 2);
  mesh(new THREE.OctahedronGeometry(58, 0), redGlow, null, null, heart).scale.y = 1.5; mesh(new THREE.TorusGeometry(74, 5, 6, 32), dark, null, [Math.PI / 2, 0, 0], heart);
  for (let k = 0; k < 4; k++) { const arm = new THREE.Group(); arm.rotation.y = k / 4 * 6.283 + .3; spin.add(arm); const b = new THREE.Group(); arm.add(b); parts.push(b); mesh(Box(22, 210, 50), k % 2 ? w1 : w2, [98, 0, 0], [0, 0, .24], b); mesh(Box(14, 90, 30), dark, [112, -84, 0], [0, 0, -.5], b); mesh(Box(4, 70, 96), plate, [128, 40, 0], [0, 0, .24], b); }
  mesh(new THREE.TorusGeometry(120, 7, 8, 48), plate, null, [Math.PI / 2, 0, 0], spin);
  const gl = new THREE.Sprite(spriteMat(glowT, 0xff5a38, .7)); gl.scale.setScalar(420); g.add(gl);
  const d = g.position.clone().negate(), len = d.length() - T.shieldR, beam = new THREE.Mesh(new THREE.CylinderGeometry(16, 16, 1, 8, 1, true), beamM); d.normalize(); beam.scale.y = len; beam.position.copy(g.position).addScaledVector(d, len / 2); beam.quaternion.setFromUnitVectors(V(0, 1, 0), d); scene.add(beam);
  const R = ROLES[i], ex = { track: () => { mesh(new THREE.SphereGeometry(92, 24, 10, 0, 6.283, 0, 1.05), plate, [0, 118, 0], [Math.PI, 0, 0], heart).material.side = THREE.DoubleSide; mesh(new THREE.CylinderGeometry(3, 3, 90, 6), dark, [0, 170, 0], null, heart); }, command: () => { for (let k = 0; k < 5; k++) mesh(new THREE.CylinderGeometry(2, 5, 190 - k * 22, 6), plate, [Math.cos(k * 1.26) * 34, 160 - k * 6, Math.sin(k * 1.26) * 34], null, heart); }, power: () => { for (const y of [-150, 150]) mesh(new THREE.SphereGeometry(48, 20, 14), redGlow, [0, y, 0], null, heart); }, shield: () => { for (const y of [-130, 130]) mesh(new THREE.TorusGeometry(70, 9, 8, 32), redGlow, [0, y, 0], [Math.PI / 2, 0, 0], heart); } }; ex[R.id]();
  gl.material.color.set(R.color); beam.visible = R.feeds;
  return { type: 'node', name: R.name, role: R.id, feeds: R.feeds, obj: g, spin, heart, gl, beam, parts, vel: V(), r: NR, size: 420 };
});
const turrets = Array.from({ length: 6 }, (_, i) => {
  const g = new THREE.Group(), head = new THREE.Group(); g.scale.setScalar(4.4); scene.add(g); g.add(head);
  mesh(new THREE.CylinderGeometry(24, 36, 26, 10), dark, null, null, g); mesh(Box(38, 24, 44), plate, [0, 24, 0], null, head); for (const x of [-10, 10]) mesh(new THREE.CylinderGeometry(3.4, 4.6, 78, 8), dark, [x, 26, 50], [Math.PI / 2, 0, 0], head); mesh(new THREE.SphereGeometry(7, 10, 8), redGlow, [0, 38, 8], null, head);
  return { type: 'turret', name: 'Ring battery', obj: g, head, a: (i + .5) / 6 * 6.283, vel: V(), r: 190, size: 190 };
});

// Interceptors: instanced, so whole squadrons cost three draw calls
const DM = 44, W1 = 0xa9b6bc, W2 = 0x3b4d59, W3 = 0xc4472e;
const droneG = fuse([[new THREE.CylinderGeometry(5, 13, 84, 6), W1, 0, 0, 18, Math.PI / 2], [Box(22, 16, 54), W2, 0, -2, -26], [Box(128, 3.4, 26), W1, 0, 0, -18], [Box(20, 3.8, 27), W3, 44, 0, -18], [Box(20, 3.8, 27), W3, -44, 0, -18], [Box(9, 10, 62), W2, 64, 0, -10], [Box(9, 10, 62), W2, -64, 0, -10], [Box(3, 34, 20), W1, 0, 16, -38], [new THREE.CylinderGeometry(2, 2, 40, 5), W2, 64, 0, 38, Math.PI / 2], [new THREE.CylinderGeometry(2, 2, 40, 5), W2, -64, 0, 38, Math.PI / 2]]);
const droneM = metal(0xffffff, .36); droneM.vertexColors = true; const platedM = metal(0xe0a050, .45);
const inst = (g, m, n) => { const i = new THREE.InstancedMesh(g, m, n); i.frustumCulled = false; i.count = 0; scene.add(i); return i; };
const droneI = inst(droneG, droneM, DM), plateI = inst(fuse([[Box(74, 40, 5), 0xffffff, 0, 0, 66], [Box(44, 5, 60), 0xffffff, 0, 18, 20], [Box(44, 5, 60), 0xffffff, 0, -18, 20]]), platedM, DM);
const eyeI = inst(new THREE.SphereGeometry(7, 10, 8).translate(0, 7, 56), redGlow, DM), engI = inst(new THREE.SphereGeometry(8, 8, 6).scale(1, .8, 2.2).translate(0, -2, -58), new THREE.MeshBasicMaterial({ color: 0xffb27a }), DM);
const drones = Array.from({ length: DM }, () => ({ type: 'drone', name: 'Interceptor', obj: new THREE.Object3D(), vel: V(), r: 75, size: 75, hp: 0, alive: false }));

// Frigates: 900 m, slow, carry the missiles
const frigG = fuse([[Box(90, 80, 520), W1, 0, 0, 0], [Box(60, 60, 220), W2, 0, 0, 350], [Box(130, 110, 150), W2, 0, 0, -270], [Box(46, 70, 90), W1, 0, 70, -150], [Box(16, 90, 16), W2, 0, 130, -150], [Box(330, 8, 130), W2, 0, 0, -180], [Box(22, 40, 210), W3, 56, 0, 40], [Box(22, 40, 210), W3, -56, 0, 40], ...[-1, 1].flatMap(s => [0, 1, 2].map(i => [Box(26, 26, 60), W2, s * 30, 50, 60 + i * 80]))]);
const frigates = [0, 1].map(() => { const m = windows(0xffffff, 3, 2, .42); m.vertexColors = true; const g = new THREE.Group(); mesh(frigG, m, null, null, g); const e = new THREE.Sprite(spriteMat(glowT, 0xffa060)); e.position.z = -370; e.scale.setScalar(420); g.add(e); scene.add(g); return { type: 'frigate', name: 'Carrier', obj: g, vel: V(), r: 230, size: 380 }; });

// Missiles, debris curtains, aiming lines, the station's lance
const missI = inst(new THREE.ConeGeometry(9, 60, 6).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffd0b0 }), 16), missiles = [];
const cloudG = new THREE.BufferGeometry(); { const p = new Float32Array(420 * 3), v = V(); for (let i = 0; i < 420; i++) v.randomDirection().multiplyScalar(Math.cbrt(Math.random())).toArray(p, i * 3); cloudG.setAttribute('position', new THREE.BufferAttribute(p, 3)); }
const clouds = Array.from({ length: 5 }, () => { const g = new THREE.Group(); g.add(new THREE.Points(cloudG, new THREE.PointsMaterial({ map: glowT, color: 0xffa25c, size: 34, transparent: true, opacity: .9, depthWrite: false, blending: THREE.AdditiveBlending }))); const s = new THREE.Sprite(spriteMat(glowT, 0xff6a30, .22)); s.scale.setScalar(2.7); g.add(s); g.visible = false; scene.add(g); return { g, r: 0, life: 0, p: g.position }; });
const LN = 40, aimP = new Float32Array(LN * 6), aimG = new THREE.BufferGeometry(); aimG.setAttribute('position', new THREE.BufferAttribute(aimP, 3));
const aimL = new THREE.LineSegments(aimG, new THREE.LineBasicMaterial({ color: 0xff5a3a, transparent: true, opacity: .75, blending: THREE.AdditiveBlending, depthWrite: false })); aimL.frustumCulled = false; scene.add(aimL);
const lanceB = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 8, 1, true), new THREE.MeshBasicMaterial({ color: 0xff8a5c, transparent: true, opacity: .5, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); lanceB.frustumCulled = false; lanceB.visible = false; scene.add(lanceB);
const TOP = V(0, 425 * STR, 0);

// Structural overlay, shown once a target is analyzed; drawn through everything
const wireM = new THREE.LineBasicMaterial({ color: 0x7cecff, transparent: true, opacity: .17, depthTest: false, blending: THREE.AdditiveBlending }), edgeC = new Map();
const edges = g => { if (!edgeC.has(g)) edgeC.set(g, new THREE.EdgesGeometry(g, 28)); return edgeC.get(g); };
for (const t of [...nodes, ...turrets, ...frigates, stationE]) { t.wires = []; const ms = []; t.obj.traverse(o => { if (o.isMesh && o.material !== redGlow && o.material !== shieldM) ms.push(o); }); for (const o of ms) { const l = new THREE.LineSegments(edges(o.geometry), wireM); l.visible = false; o.add(l); t.wires.push(l); } }
const droneW = new THREE.LineSegments(edges(droneG), wireM); droneW.visible = false; droneW.frustumCulled = false; scene.add(droneW);

// Broken parts drift away and are put back for the next run
const loose = [];
function tear(o, speed) { if (loose.some(l => l.o === o)) return; loose.push({ o, p: o.position.clone(), r: o.rotation.clone(), v: (o.position.lengthSq() ? o.position.clone().normalize() : V(1, 0, 0)).add(V().randomDirection().multiplyScalar(.5)).multiplyScalar(speed), w: V().randomDirection().multiplyScalar(rnd(.3, 1.2)) }); }
const mend = () => { for (const l of loose) { l.o.position.copy(l.p); l.o.rotation.copy(l.r); } loose.length = 0; };

// Asteroids: landmarks and cover, instanced
const RK = 20, rocks = [], rockSets = [];
for (let k = 0; k < 3; k++) {
  const g = new THREE.IcosahedronGeometry(1, 5), p = g.attributes.position, v = V(), a = [V(), V(), V(), V()].map(x => x.randomDirection());
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize(); let s = 1;
    a.forEach((d, j) => { s += Math.sin(v.dot(d) * (2.4 + j * 2.3) + j) * .13 / (1 + j * .5); });
    s += Math.sin(v.x * 17 + v.y * 11) * Math.sin(v.z * 15 - v.y * 7) * .025; v.multiplyScalar(s); p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  const im = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ color: [0x6d6259, 0x59606a, 0x75695b][k], roughness: .95, metalness: .08, flatShading: true }), RK); im.frustumCulled = false; scene.add(im); rockSets.push(im);
}
const START = V(0, 900, 33500);
function scatterRocks() {
  rocks.length = 0; const m = new THREE.Matrix4(), q = new THREE.Quaternion(), O = V();
  for (const im of rockSets) for (let i = 0; i < RK; i++) {
    const s = i < 5 ? rnd(600, 1300) : 70 + Math.pow(Math.random(), 2) * 330, p = V(); let ok, n = 0;
    // Big rocks keep out of the straight lanes, small ones break
    do { p.set(rnd(-19000, 19000), rnd(-7000, 7000), i % 4 ? rnd(-17000, 13000) : rnd(13000, 24000)); const lane = s > 380 ? s + 700 : s + 60; ok = p.distanceTo(START) > 2500 + s && p.distanceTo(SHOT) > 4500 + s && p.length() > 4200 + s && nodes.every(o => o.obj.position.distanceTo(p) > 1700 + s && !sweep(START, o.obj.position, p, lane) && !sweep(O, o.obj.position, p, lane)) && !sweep(START, O, p, lane); } while (!ok && ++n < 80);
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
  add(p, vel, dmg, fx) { if (this.live.length >= this.n) this.live.shift(); this.live.push({ p: p.clone(), o: p.clone(), v: vel, dmg, fx, life: 2.4, q: new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), vel.clone().normalize()) }); }
  draw() { const m = new THREE.Matrix4(), s = V(1, 1, 1); this.live.forEach((b, i) => this.a.setMatrixAt(i, m.compose(b.p, b.q, s))); this.a.count = this.b.count = this.live.length; this.a.instanceMatrix.needsUpdate = true; }
}
const mine = new Bolts(60, 4, 150, 0xe8fdff, 0x35d6ff), foe = new Bolts(340, 9, 110, 0xffe0cc, 0xff4a22);

const PN = 700, P = { p: new Float32Array(PN * 3), c: new Float32Array(PN * 4), v: new Float32Array(PN * 3), l: new Float32Array(PN), m: new Float32Array(PN), s: new Float32Array(PN), k: new Float32Array(PN * 3), i: 0 };
const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(P.p, 3)); pg.setAttribute('c', new THREE.BufferAttribute(P.c, 4));
const pm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { h: { value: 800 } },
  vertexShader: 'attribute vec4 c;varying vec3 k;uniform float h;void main(){k=c.rgb;vec4 p=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*p;gl_PointSize=min(c.a*h/max(1.,-p.z),90.);}',
  fragmentShader: `varying vec3 k;void main(){float d=length(gl_PointCoord-.5)*2.;float a=pow(max(0.,1.-d),1.6);gl_FragColor=vec4(k*a,1.);${OUT}}` });
const pts = new THREE.Points(pg, pm); pts.frustumCulled = false; scene.add(pts);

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
const flashes = Array.from({ length: 34 }, () => { const s = new THREE.Sprite(spriteMat(glowT, 0xffffff)); s.visible = false; scene.add(s); return { s, l: 0, m: 1, z: 1 }; }); let fi = 0;
function flash(p, size, life, color, ring) { const f = flashes[fi = (fi + 1) % flashes.length]; f.s.material.map = ring ? ringT : glowT; f.s.material.color.set(color); f.s.position.copy(p); f.l = f.m = life; f.z = size; f.ring = ring; f.s.visible = true; }
function boom(p, k) {
  const z = Math.sqrt(k); burst(p, Math.round(30 * Math.min(k, 2)), 330 * k, 46 * k / z * z, 1.5, [3, 1.1, .35]); burst(p, 14, 620 * k, 18 * z, .8, [2.5, 2.4, 2.2]);
  flash(p, 460 * k, .45, 0xffd9a8); flash(p, 700 * k, .8, 0xff8a55, true); sfx.boom(Math.min(k, 3), p.distanceTo(pos) / z);
}
// Speed streaks: dust wraps around the camera in the shader
const DN = calm ? 0 : 300, BOX = 1000, dustG = new THREE.BufferGeometry();
{ const p = new Float32Array(DN * 6), e = new Float32Array(DN * 2); for (let i = 0; i < DN; i++) { const a = [rnd(0, BOX), rnd(0, BOX), rnd(0, BOX)]; p.set(a, i * 6); p.set(a, i * 6 + 3); e[i * 2 + 1] = 1; } dustG.setAttribute('position', new THREE.BufferAttribute(p, 3)); dustG.setAttribute('e', new THREE.BufferAttribute(e, 1)); }
const dustM = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { o: { value: V() }, v: { value: V() }, a: { value: 0 } },
  vertexShader: `attribute float e;uniform vec3 o,v;varying float k;void main(){vec3 p=mod(position-o,${BOX}.)-${BOX / 2}.;k=(1.-e)*smoothstep(${BOX / 2}.,80.,length(p))*smoothstep(8.,40.,length(p));gl_Position=projectionMatrix*viewMatrix*vec4(p+o-v*e*.035,1.);}`,
  fragmentShader: 'uniform float a;varying float k;void main(){gl_FragColor=vec4(vec3(.55,.85,1.)*k*a,1.);}' });
const dust = new THREE.LineSegments(dustG, dustM); dust.frustumCulled = false; scene.add(dust);

// ---------- Sound: all synthesised ----------
let ac, lowp, master2, master, noiseB, hum, humG;
function audio() {
  if (ac) { ac.resume?.().catch(() => {}); return; }
  try {
    ac = new (window.AudioContext || window.webkitAudioContext)(); master = ac.createDynamicsCompressor(); master2 = ac.createGain(); lowp = ac.createBiquadFilter(); lowp.frequency.value = 20000; master.connect(lowp).connect(master2).connect(ac.destination);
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
  pulse: () => { tone('sine', 60, 420, .5, .4); hiss(500, .5, .25); }, over: () => { tone('sawtooth', 60, 240, .7, .14); hiss(1800, .8, .18); }, miss: () => tone('sawtooth', 300, 900, .4, .06), charge: () => tone('sawtooth', 90, 760, 3.2, .07), lance: () => { tone('sawtooth', 1400, 60, .7, .22); hiss(3500, .5, .3); },
  muffle: on => { if (ac) lowp.frequency.setTargetAtTime(on ? 260 : 20000, ac.currentTime, on ? .04 : .02); if (on) tone('sine', 72, 46, .5, .5); },
  go: () => tone('sine', 40, 90, .18, .5), cut: () => { tone('sine', 190, 62, .12, .34); tone('triangle', 2600, 1500, .05, .05); }, clang: () => { tone('square', 320, 180, .5, .16); tone('sine', 90, 40, .5, .5); },
  quiet: v => { if (ac) master2.gain.setTargetAtTime(v, ac.currentTime, .05); },
  ram: k => { hiss(2600, .35 + k * .4, .3 + k * .3); tone('sine', 150, 26, .5 + k * .3, .5); tone('triangle', 900, 90, .18, .16); },
  drop: () => { tone('sawtooth', 700, 40, 1.3, .2); hiss(3000, 1.2, .3); }
};

// ---------- Save: versioned, so the format can change later ----------
const SAVE_V = 3, fresh = () => ({ v: SAVE_V, sector: 1, cleared: 0, bestTime: 0, res: { matter: 0, energy: 0, intel: 0 }, up: { mind: 0, cap: 0, grav: 0, whisper: 0 }, mem: { impact: 0, chain: 0, over: 0, vector: 0 } });
let S = fresh();
try { const o = JSON.parse(localStorage.getItem('ceraphim-save') || 'null'); if (o && o.v <= SAVE_V) { S = Object.assign(fresh(), o, { v: SAVE_V, mem: Object.assign(fresh().mem, o.mem) }); if (o.v < 3) { const u = o.up || {}, sum = n => n * (n + 1) / 2; S.up = fresh().up; S.res.matter += 90 * sum(u.accel || 0); S.res.energy += 80 * sum(u.cap || 0); S.res.intel += 90 * (u.lead || 0); S.bestTime = 0; const m = fresh().mem; for (const k in m) m[k] = (o.mem || {})[k] || 0; S.mem = m; } } } catch (e) {}
const store = () => { try { localStorage.setItem('ceraphim-save', JSON.stringify(S)); } catch (e) {} };

// ---------- Evolution: upgrade definitions are data ----------
const UPS = [
  { id: 'mind', name: 'Parallel thought', domain: 'Cognition', max: 3, pay: 'intel', cost: l => 60 * (l + 1), text: 'Two more ships in every strike' },
  { id: 'whisper', name: 'Whisper', domain: 'Influence', max: 1, pay: 'intel', cost: () => 130, need: ['mind', 1], text: 'Strike a command ship to turn its line against the others' },
  { id: 'grav', name: 'Collapse', domain: 'Physics', max: 1, pay: 'matter', cost: () => 150, text: 'The pulse crushes warships around you' },
  { id: 'cap', name: 'Deeper core', domain: 'Material', max: 3, pay: 'energy', cost: l => 90 * (l + 1), text: '+35 energy' }
];
const RES = { matter: 'Matter', energy: 'Energy', intel: 'Intelligence' };
const Emax = () => 100 + 35 * S.up.cap;
let got = { matter: 0, energy: 0, intel: 0 };
const gain = (k, n) => { S.res[k] += n; got[k] += n; };

// ---------- Intercepted traffic: how the other side sees you ----------
const LINES = {
  far: ['Orbital Control', 'Unscheduled object, two tonnes. Probably debris.'], turn: ['Orbital Control', 'It changed course. Debris does not do that.'],
  seen: ['Orbital Control', 'All pickets: engage the object.'], picket: ['Picket lead', 'It is through. We never got a second shot.'], fast: ['Picket lead', 'We cannot chase that. Hold position and lead it.'],
  hit: ['Orbital Control', 'That was not a weapon. It flew through them.'],  frig: ['Fleet', 'Both carriers are out. Every wing we have left.'], fdown: ['Fleet', 'We lost a carrier to something the size of a car.'], englobe: ['Wing command', 'Close the sphere. Hold it inside.'], leadless: ['Wing pilot', 'Command is gone. Who has the wing? Anyone?'], held: ['Containment', 'Fields holding. It is slowing.'],
  ntrack: ['Gunnery', 'We are blind. Firing on estimates.'], ncommand: ['Fleet', 'All wings, act on your own judgement.'], npower: ['Station', 'Main power is gone. The lance is dead.'], nshield: ['Station', 'Emitter lost. The shield is thinning.'],
  world: ['Orbital Control', 'Nothing is left between it and us.'], dive: ['Surface', 'It is turning toward the planet.'], dive2: ['Surface', 'Launch everything. It does not matter what.'], dive3: ['Surface', 'Please. Whatever you are.'], gone: ['No carrier', '...'],
  breach: ['Station', 'It is inside the shield. Inside!'], open: ['Station', 'Shield is down. All batteries, fill the sky.'], half: ['Station', 'Ring section four is open to space.'], last: ['Orbital Control', 'Evacuate the station. Get everyone off.'], lance: ['Station', 'Lance charging. Hold it steady.'],
  miss: ['Gunnery', 'No solution. It crosses faster than we can turn.'], low: ['Orbital Control', 'It has stopped shining. Now. Everything, now.'],
  impact: ['Defense analysis', 'It cuts them bow to stern. Plate the bows.'], over: ['Defense analysis', 'It comes from far out, in one line. Fill the lines with debris.'], chain: ['Defense analysis', 'It plans. For a second, it plans. Take the second away.'], vector: ['Defense analysis', 'Same direction every time. Mass the fleet there.'],
  wave: ['Surface', 'Everything that can fly, fly.'], flag: ['Second line', 'Flag is gone. Both halves of it.'], fleet: ['Fleet', 'Thirty ships. It has not fired a shot.'], cut: ['Fleet', 'They are still answering. They do not know yet.'], turned: ['Third line', 'Flag, you are firing on us! Flag!'],
  fail: ['Defense analysis', 'It is not working. Pull it back.']
};
const heard = {}; let radT = 0;
function radio(k, every) {
  if (outro && k !== 'last') return; if (heard[k] && (!every || time - heard[k] < every)) return; if (radT > 2.2 && !COUNTERS[k]) return; heard[k] = time || .01; radT = 5.5; const [who, text] = LINES[k];
  const mask = s => decoded ? s : s.replace(/[a-z0-9]/gi, () => '/\\|-_:.+'[Math.floor(Math.random() * 8)]);
  $('radW').textContent = decoded ? who : 'Encrypted traffic'; $('radL').textContent = mask(text); $('rad').style.opacity = 1; tone('square', 1900, 1700, .04, .025);
}

// ---------- Threat memory and adaptation ----------
// Observations raise confidence, confidence decays. The best-value counter is bought from a finite budget, takes time
// to deploy, opens a weakness somewhere else, and is withdrawn when it does not work.
const COUNTERS = {
  impact: { name: 'Plated bows', cost: 30, value: 1.05, tell: 'Half the ships are plated in front. Come from behind.' },
  over: { name: 'Debris curtains', cost: 25, value: .95, tell: 'Long straight strikes cost energy. Go around.' },
  chain: { name: 'Interdiction', cost: 30, value: 1, tell: 'Less time to think. Any flagship down ends it.' },
  vector: { name: 'Massed flank', cost: 20, value: .95, tell: 'The fleet gathers on your usual side.' }
};
const OBS = { impact: 'How you kill', chain: 'How you plan', over: 'How far you strike', vector: 'Where you come from' };
let mem, raw = {}, act = {}, budget = 100, plan = null, planT = 0, evalT = 0, curtT = 0, used = [], taken = 0, broken = 0; const appr = V();
const see = (k, n) => { mem[k] = Math.min(1, mem[k] + n); raw[k] = (raw[k] || 0) + n; };
const drop = k => { delete act[k]; dress(); };
function network(dt) {
  const f = Math.exp(-dt / 90); for (const k in mem) mem[k] *= f;
  for (const k in act) { const a = act[k]; a.t += dt; if (mem[k] < .12) { drop(k); say(`${COUNTERS[k].name} withdrawn`, 2); } else if (a.t > 50) { if (taken - a.taken < 9 && raw[k] - a.raw > .5) { budget += COUNTERS[k].cost * .4; mem[k] *= .4; drop(k); radio('fail', 40); say(`${COUNTERS[k].name} failed. They pulled it back.`, 3); } else Object.assign(a, { t: 0, taken, raw: raw[k] }); } }
  if (act.over && (curtT -= dt) <= 0) { curtT = 7; const g = goal(); if (g) { const c = clouds.reduce((a, b) => a.life < b.life ? a : b); a1.copy(pos).sub(g.obj.position); const d = a1.length(); if (d > 6500) { c.p.copy(g.obj.position).addScaledVector(a1.normalize(), Math.min(d * .5, 5200)); a2.randomDirection().multiplyScalar(260); c.p.add(a2); c.r = 850; c.life = 26; c.age = 0; c.g.visible = true; } } }
  if (stage < 1 || stage > 3 || !roleUp('command')) return;
  if (plan) { planT -= dt; if (planT <= 0) { const ks = Object.keys(act); if (ks.length > 1) delete act[ks.sort((a, b) => mem[a] - mem[b])[0]]; if (plan === 'impact') ships.forEach(x => { if (x.alive && !x.flag && Math.random() < .5) x.bow = true; }); act[plan] = { t: 0, taken, raw: raw[plan] || 0 }; used.push(COUNTERS[plan].name); say(`Network adapted: ${COUNTERS[plan].name}. ${COUNTERS[plan].tell}`, 5); sfx.scan(); curtT = 0; plan = null; dress(); } return; }
  if ((evalT -= dt) > 0) return; evalT = 2;
  let top = 0; for (const k in COUNTERS) { const c = COUNTERS[k], u = mem[k] * c.value - c.cost / 250; if (mem[k] > .5 && !act[k] && budget >= c.cost && u > top) { top = u; plan = k; } }
  if (plan) { budget -= COUNTERS[plan].cost; planT = 6; radio(plan, 1); }
}
function dress() {  }
const mult = () => 1;

// ---------- Game state ----------
let state = 'intro', stage = 0, stageT = 0, time = 0, contain = 0, energy = 100, shots = 0, hits = 0, kills = 0, rams = 0, topHit = 0, topV = 0, outro = 0, won = false, warnT = 0, calmT = 0, breachT = 0, volleyT = 4, slowT = 0, lance = 0, lanceT = 12, lanceF = 0, pulseT = 0, tracking = 0, salvoT = 0, burnT = 0, called = false;
let bank = 0, tiltP = 0, fireCD = 0, shake = 0, hurtA = 0, hitA = 0, msgT = 0, boosting = false, latch = false, flat = false, sel = null, selAng = 9, selD = 0, locked = false, clockT = 0, mode = 'Inertial', scanE = null, scanP = 0, decoded = false, droneKnown = 0;
const pos = START.clone(), old = V(), vel = V(), oldV = V(), accV = V(), fwd = V(0, 0, -1), right = V(1), up = V(0, 1), q = new THREE.Quaternion(), dq = new THREE.Quaternion(), dq2 = new THREE.Quaternion(), eul = new THREE.Euler(0, 0, 0, 'YXZ'), a1 = V(), a2 = V(), a3 = V(), lead = V(), nrm = V(), want = { x: 0, y: 0 };
let squads = [];
const big = [...nodes, ...frigates, ...turrets, stationE], targets = () => { const a = drones.filter(d => d.alive); big.forEach(n => n.alive && a.push(n)); return a; };
const nodesUp = () => nodes.filter(n => n.alive).length, feedsUp = () => nodes.filter(n => n.alive && n.feeds).length, shieldUp = () => feedsUp() > 0 && breachT <= 0;
const roleUp = id => nodes.some(n => n.alive && n.role === id), eyes = () => roleUp('track') ? 1 : .5, breachV = () => feedsUp() > 1 ? T.breach : T.breachWeak;
const inside = () => pos.length() < T.shieldR, open = () => !shieldUp() || inside(), sealed = t => (t.type === 'station' || t.type === 'turret') && !open();
const goal = () => { let b = null, m = 1e9; for (const n of nodes) if (n.alive) { const d = n.obj.position.distanceTo(pos) * (sel === n ? .3 : 1); if (d < m) { m = d; b = n; } } return b || (stationE.alive ? stationE : null); };

function say(t, s = 2.4) { $('msg').textContent = t; $('msg').style.opacity = 1; msgT = s; }
// A squadron holds ground between you and what it guards. It is far too slow to do anything else.
function squad(n, from, guard, hold) {
  const free = drones.filter(d => !d.alive).slice(0, n); if (!free.length) return; const s = { m: free, guard, hold, slot: V() }; squads.push(s);
  free.forEach((d, i) => { Object.assign(d, { alive: true, hp: T.hp.drone, max: T.hp.drone, det: droneKnown, id: 0, squad: s, i, cd: 0, burst: 0, chg: 0, imp: 0, stun: 0, wing: null, name: 'Interceptor' }); d.obj.position.copy(from).add(a2.randomDirection().multiplyScalar(420)); d.vel.set(0, 0, 0); d.obj.lookAt(START); });
}
const wire = (t, on) => t.wires?.forEach(w => { w.visible = on; });
function setup() {
  const s = S.sector, k = 1 + (s - 1) * .5; pos.copy(START); vel.set(0, 0, -1500); oldV.copy(vel); accV.set(0, 0, 0); q.setFromEuler(eul.set(-.03, 0, 0)); want.x = want.y = 0; energy = Emax();
  time = contain = raked = shots = hits = kills = rams = topHit = topV = outro = stage = stageT = breachT = slowT = lance = lanceF = pulseT = salvoT = taken = broken = droneKnown = radT = 0; volleyT = 4; lanceT = 14; won = latch = boosting = flat = decoded = called = false; sel = scanE = null; mine.live.length = foe.live.length = missiles.length = 0; P.l.fill(0); got = { matter: 0, energy: 0, intel: 0 }; squads = []; for (const h in heard) delete heard[h];
  mem = {}; raw = {}; for (const o in OBS) mem[o] = (S.mem[o] || 0) * .5; act = {}; used = []; plan = null; evalT = 6; budget = 85 + s * 15; appr.set(0, 0, 0); dress(); mend();
  drones.forEach(d => { d.alive = false; }); clouds.forEach(c => { c.life = 0; c.g.visible = false; });
  big.forEach(t => { const m = T.hp[t.type] * k; Object.assign(t, { alive: t.type !== 'frigate', hp: m, max: m, det: 0, id: 0, cd: rnd(2, 4), chg: 0, imp: 0 }); t.obj.visible = t.alive; wire(t, false); });
  nodes.forEach(n => { n.beam.visible = n.feeds; n.heart.visible = n.gl.visible = true; }); shield.visible = true; shieldM.uniforms.a.value = 1;
  wings.forEach(w => { w.n = 0; w.g.visible = false; w.lead = null; }); worldReset(); $('hud').classList.remove('cine');
  scatterRocks(); 
  ships.forEach(x => { x.alive = false; }); lineUp.forEach(L => { L.n = 0; }); doom.length = 0; wrecks.length = 0; wi = 0; slain = bestChain = 0; run = null; wakeT = 0; diving = false; waveT = 25; waves = 0; if (focus) endFocus();
  muster(0, a1.set(0, 500, 21500).clone(), s > 1 ? 30 : 0); muster(1, a1.set(-7200, 2600, 16500).clone(), 18); muster(2, a1.set(7400, -1600, 15500).clone(), 18); if (s > 1) muster(3, a1.set(0, 5200, 12000).clone(), 40);
  raise(a1.set(-5200, -900, 23500).clone(), 21500); raise(a1.set(5000, 2300, 22500).clone(), 20500); nodes.forEach(n => raise(a1.copy(n.obj.position).multiplyScalar(1.16).clone(), 0, n)); raise(a1.set(-3800, -1500, 6500).clone(), 6500); if (s > 1) raise(a1.set(0, -2600, 14500).clone(), 14000); objective();
}
function objective() {
  const fl = flagsUp(), soft = fl ? `<br><small>${fl} ${fl > 1 ? 'flagships harden' : 'flagship hardens'} it</small>` : '', pips = `<em>${nodes.map(x => `<i class="${x.alive ? '' : 'off'}"></i>`).join('')}</em>`;
  $('obj').innerHTML = stage === 0 ? (decoded ? 'Hold Strike. Sweep across their ships. Let go.' : 'Hold Strike. Sweep across their ships. Let go.') : stage === 1 ? 'Cut through the fleet' : stage === 4 ? touch ? 'Press Strike. End it.' : 'Click. End it.' : feedsUp() ? `Break their network, or strike the shield${soft}${pips}` : `Break the command station${soft}`;
}
function setStage(n) { if (n <= stage) return; stage = n; stageT = 0; objective(); }
function flow(dt) { // encounter manager: owns stages and deployment, never single ships
  stageT += dt; if (stage === 0 && time > 3) radio('far'); if (stage === 0 && accV.length() > 900 && time > 8) radio('turn');
  if (stage === 0 && (pos.length() < 29500 || slain || time > 14)) { setStage(1); say('They see you now', 2.4); radio('seen'); }
  if (stage === 1 && (slain >= 24 || pos.length() < 13500 || nodesUp() < 4)) { setStage(2); say(slain >= 24 ? 'Their line is broken' : 'You are past the line', 2.4); radio('picket'); }
  reinforce(dt);
  if (stage > 1 && !called && (nodesUp() < 3 || breachT > 0 || !feedsUp())) { called = true; radio('frig'); if (!lineUp[3].n) muster(3, a1.set(0, -4200, -9000).clone(), 40); frigates.forEach((f, i) => { f.alive = f.obj.visible = true; f.obj.position.set(i ? 3600 : -3600, i ? -900 : 1200, -3200); f.vel.set(0, 0, 0); f.cd = 6 + i * 4; raise(f.obj.position.clone(), 0); }); }
  if (stage === 2 && !feedsUp()) setStage(3); if (stage === 4) fall(dt);
}
function show(s) {
  state = s; for (const [id, on] of [['intro', s === 'intro'], ['menu', s === 'pause'], ['end', s === 'end'], ['hud', s === 'play']]) $(id).hidden = !on;
  if (s !== 'play') { for (const k in keys) keys[k] = false; firing = false; if (focus) endFocus(); releaseTouch(); if (document.pointerLockElement) document.exitPointerLock(); if (humG) humG.gain.value = 0; } else last = performance.now();
}
function pause() { if (state !== 'play') return; $('mem').innerHTML = Object.keys(OBS).map(k => `<div class="res">${OBS[k]}${act[k] ? `, countered by ${COUNTERS[k].name.toLowerCase()}` : ''}<b>${mem[k] > .6 ? 'Observed' : mem[k] > .2 ? 'Assumed' : 'No data'} ${Math.round(mem[k] * 100)}%</b></div>`).join(''); show('pause'); }
function play() { audio(); show('play'); if (!touch) lock(); }
function lock() { try { pad.requestPointerLock?.()?.catch?.(() => {}); } catch (e) {} }
function shop() {
  $('bank').textContent = Object.keys(RES).map(k => `${RES[k]} ${S.res[k]}`).join('   ');
  $('ups').innerHTML = UPS.map(u => { const l = S.up[u.id], full = l >= u.max, lack = u.need && S.up[u.need[0]] < u.need[1], c = u.cost(l); return `<button class="up" id="up-${u.id}" ${full || lack || S.res[u.pay] < c ? 'disabled' : ''}><span><b>${u.name}${u.max > 1 ? ` ${l}/${u.max}` : ''}</b>${u.text}</span><i>${full ? 'Installed' : lack ? 'Needs parallel thought' : `${c} ${RES[u.pay].toLowerCase()}`}</i></button>`; }).join('');
}
$('ups').addEventListener('click', e => { const b = e.target.closest('button'); if (!b || b.disabled) return; const u = UPS.find(x => 'up-' + x.id === b.id), c = u.cost(S.up[u.id]); if (S.res[u.pay] < c) return; S.res[u.pay] -= c; S.up[u.id]++; store(); sfx.scan(); shop(); });
function finish() {
  for (const k in OBS) S.mem[k] = mem[k];
  const sec = S.sector; if (won) { S.cleared++; S.sector++; if (!S.bestTime || time < S.bestTime) S.bestTime = time; } store();
  const mm = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`, t1 = tnt(topHit);
  $('endH').textContent = won ? `World ${sec} is gone` : 'Contained';
  $('endP').textContent = used.length ? `The network answered with ${[...new Set(used)].join(', ').toLowerCase()}. It remembers part of this next time.` : won ? 'They never understood what you were.' : 'They held you without energy until you stopped. You keep what you gathered.';
  $('endR').innerHTML = [['Time', mm(time)], ['Fastest world', S.bestTime ? mm(S.bestTime) : 'None yet'], ['Warships destroyed', slain], ['Longest strike', bestChain], ['Small craft swept away', raked], ['Hardest impact', rams ? `${t1 < 10 ? t1.toFixed(1) : Math.round(t1)} t of TNT` : 'None'], ['Top speed', Math.round(topV).toLocaleString('en-US') + ' m/s'], ['Gathered', `${got.matter} / ${got.energy} / ${got.intel}`]].map(([a, b]) => `<div class="res">${a}<b>${b}</b></div>`).join('');
  shop(); $('next').textContent = won ? `Next world` : 'Try again'; show('end'); $('end').scrollTop = 0;
}

// ---------- Input ----------
const keys = {}; let firing = false;
const stick = { id: 0, x: 0, y: 0, ox: 0, oy: 0 }, look = { id: 0, x: 0, y: 0 }, mouse = { x: 0, y: 0 };
function homeStick() { const s = $('stick'); s.style.left = `calc(var(--l) + 78px)`; s.style.top = `calc(100% - var(--b) - 86px)`; s.className = 'idle'; s.firstElementChild.style.transform = ''; }
const HOLD = { brake: 'KeyX', rise: 'Space', sink: 'KeyC', rollL: 'KeyQ', rollR: 'KeyE' };
function releaseTouch() { stick.id = look.id = 0; stick.x = stick.y = 0; homeStick(); $('fire').classList.remove('on'); for (const id in HOLD) { $(id).classList.remove('on'); keys[HOLD[id]] = false; } }
function turn(dx, dy, k) { if (wakeT > 0 && Math.abs(dx) + Math.abs(dy) > 3) wakeT = 0; k *= opt.sens * (focus ? .8 : 1); want.x -= dx * k; want.y -= dy * k * (opt.inv ? -1 : 1); }
const pad = $('pad');
pad.addEventListener('pointerdown', e => {
  if (state !== 'play') return; e.preventDefault();
  if (e.pointerType === 'mouse') { if (touch) { touch = false; layout(); } if (!locked) lock(); if (e.button === 0) hold(); if (e.button === 2) pulse(); return; }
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
  if (e.pointerType === 'mouse') { if (e.button === 0) letGo(); return; }
  if (e.pointerId === stick.id) { stick.id = 0; stick.x = stick.y = 0; homeStick(); }
  if (e.pointerId === look.id) look.id = 0;
  if (e.pointerId === fireId) { fireId = 0; letGo(e.type === 'pointercancel'); }
});
$('fire').addEventListener('pointerdown', e => { e.preventDefault(); if (e.pointerType !== 'mouse') { e.target.releasePointerCapture?.(e.pointerId); fireId = e.pointerId; if (!look.id) { look.id = e.pointerId; look.x = e.clientX; look.y = e.clientY; } } hold(); });
$('pulse').addEventListener('pointerdown', e => { e.preventDefault(); pulse(); });
for (const id in HOLD) { $(id).addEventListener('pointerdown', e => { e.preventDefault(); keys[HOLD[id]] = true; $(id).classList.add('on'); }); for (const t of ['pointerup', 'pointercancel']) $(id).addEventListener(t, () => { keys[HOLD[id]] = false; $(id).classList.remove('on'); }); }
addEventListener('keydown', e => {
  if (e.code === 'Escape' || e.code === 'KeyP') { if (state === 'play') pause(); else if (state === 'pause' && e.code === 'KeyP') play(); return; }
  if (state !== 'play') return; if (/^(Space|Arrow|Tab)/.test(e.code) || e.ctrlKey) e.preventDefault(); if (e.repeat) return; keys[e.code] = true;
  if (e.code === 'KeyV') { opt.chase = !opt.chase; $('oChase').checked = opt.chase; save(); } if (e.code === 'KeyF') hold(); if (e.code === 'KeyR') pulse();
});
addEventListener('keyup', e => { keys[e.code] = false; if (e.code === 'KeyF') letGo(); });
document.addEventListener('pointerlockchange', () => { const was = locked; locked = document.pointerLockElement === pad; if (was && !locked && state === 'play') pause(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) { pause(); ac?.suspend?.(); } }); addEventListener('blur', pause);
for (const t of ['contextmenu', 'gesturestart', 'dblclick']) document.addEventListener(t, e => e.preventDefault());
document.addEventListener('touchmove', e => { if (state === 'play') e.preventDefault(); }, { passive: false });
addEventListener('resize', layout);
$('pause').addEventListener('click', pause); $('resume').addEventListener('click', play);
$('start').addEventListener('click', () => { setup(); play();  });
$('restart').addEventListener('click', () => { setup(); play(); });
$('next').addEventListener('click', () => { setup(); play(); say(`World ${S.sector}`, 2.5); });
let wipeT = 0; $('wipe').addEventListener('click', () => { if (performance.now() - wipeT > 4000) { wipeT = performance.now(); $('wipe').textContent = 'Tap again to erase upgrades and sectors'; return; } S = fresh(); store(); $('wipe').textContent = 'Erase progress'; setup(); play(); });
if (document.fullscreenEnabled) { $('full').hidden = false; $('full').addEventListener('click', () => { const p = document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen(); p?.catch?.(() => { $('full').textContent = 'Full screen is blocked here'; }); }); }

// ---------- The end of a world: an authored sequence, not a simulation ----------
const PLANET0 = planet.position.clone(), PDIR = PLANET0.clone().normalize();
const crust = (() => {
  const g = new THREE.IcosahedronGeometry(PR, 42), p = g.attributes.position, n = p.count, cd = new Float32Array(n * 3), ed = new Float32Array(n), rn = new Float32Array(n), S2 = Array.from({ length: 44 }, () => [V().randomDirection(), Math.random()]), c = V(), v = V(), fix = x => { v.copy(x).normalize(); v.x += Math.sin(v.y * 19 + v.z * 7) * .035; v.y += Math.sin(v.z * 23 + v.x * 9) * .035; v.z += Math.sin(v.x * 21 + v.y * 5) * .035; return v; };
  const near = x => { fix(x); let a = 9, b = 9, k = 0; S2.forEach(([s], i) => { const d = v.distanceTo(s); if (d < a) { b = a; a = d; k = i; } else if (d < b) b = d; }); return [k, b - a]; };
  for (let i = 0; i < n; i += 3) { c.set(0, 0, 0); for (let j = 0; j < 3; j++) c.add(tv.fromBufferAttribute(p, i + j)); const [k] = near(c); for (let j = 0; j < 3; j++) { S2[k][0].toArray(cd, (i + j) * 3); rn[i + j] = S2[k][1]; ed[i + j] = near(tv.fromBufferAttribute(p, i + j))[1]; } }
  g.setAttribute('cd', new THREE.BufferAttribute(cd, 3)); g.setAttribute('ed', new THREE.BufferAttribute(ed, 1)); g.setAttribute('rn', new THREE.BufferAttribute(rn, 1));
  const m = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { m: { value: planetTex }, s: { value: sunDir }, ip: { value: V(0, 0, 1) }, wave: { value: 0 }, heat: { value: 0 }, sep: { value: 0 }, fade: { value: 1 } },
    vertexShader: `attribute vec3 cd;attribute float ed,rn;uniform float sep;varying vec3 d,w,e;varying float k,z;
     vec3 rot(vec3 p,vec3 a,float t){return p*cos(t)+cross(a,p)*sin(t)+a*dot(a,p)*(1.-cos(t));}
     void main(){d=normalize(position);k=ed;z=rn;vec3 c=cd*${PR}.;float t=sep*(rn-.5)*1.7;vec3 ax=normalize(cross(cd,vec3(rn,.7,.3)));vec3 q=rot(position-c,ax,t)*(1.-sep*.12)+c+cd*sep*${PR}.*(.35+rn*.75);
     w=normalize(mat3(modelMatrix)*rot(d,ax,t));vec4 P=modelMatrix*vec4(q,1.);e=normalize(cameraPosition-P.xyz);gl_Position=projectionMatrix*viewMatrix*P;}`,
    fragmentShader: `uniform sampler2D m;uniform vec3 s,ip;uniform float wave,heat,sep;varying vec3 d,w,e;varying float k,z;${NOISE}
     void main(){vec2 u=vec2(fract(atan(d.z,-d.x)/6.2831853),1.-acos(clamp(d.y,-1.,1.))/3.1415927);vec4 t=textureLod(m,u,0.);vec3 c=t.rgb*t.rgb;float l=dot(w,s),a=acos(clamp(dot(d,ip),-1.,1.));
     float r=smoothstep(wave,wave-.5,a),n0=fbm(d*9.),front=smoothstep(.16,0.,abs(a-wave))*step(.01,wave)*(1.-heat);
     float crack=smoothstep(.075+heat*.05,0.,k+(n0-.5)*.05)*r;c=mix(c,vec3(.035,.025,.022)+c*.12,r*(.35+.65*heat));
     vec3 o=c*smoothstep(-.12,.7,l)*1.5+vec3(1.,.55,.2)*t.a*smoothstep(.08,-.15,l)*1.6*(1.-r);
     float melt=smoothstep(.66-heat*.1,.86-heat*.1,n0)*r*heat;vec3 lava=vec3(2.3,.42,.045);o+=lava*(crack*1.25+melt*.55)+vec3(3.,2.1,1.3)*front*1.3;
     o+=vec3(6.,4.5,3.)*smoothstep(.34,0.,a)*exp(-heat*3.)*step(.01,wave);float f=pow(1.-max(dot(w,e),0.),3.);o+=mix(vec3(.16,.55,.8),vec3(1.5,.42,.12),r)*f*(.35+smoothstep(-.3,.5,l))*(1.-sep*.6);
     if(!gl_FrontFacing)o=lava*(.05+.3*n0)*(1.-sep*.45);gl_FragColor=vec4(o,1.);${OUT}}` });
  const x = new THREE.Mesh(g, m); x.visible = false; x.frustumCulled = false; planet.add(x); return x;
})();
const heart = new THREE.Mesh(new THREE.SphereGeometry(PR * .86, 48, 32), new THREE.ShaderMaterial({ uniforms: { t: { value: 0 }, k: { value: 1 } }, vertexShader: 'varying vec3 d,nn;void main(){d=normalize(position);nn=normalize(normalMatrix*normal);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: `uniform float t,k;varying vec3 d,nn;${NOISE}void main(){float f=fbm(d*5.+t*.12);vec3 c=mix(vec3(.7,.07,.01),vec3(3.2,1.1,.2),smoothstep(.35,.75,f))*(.35+.9*nn.z)*k;gl_FragColor=vec4(c,1.);${OUT}}` })); heart.visible = false; planet.add(heart);
const halo = new THREE.Sprite(spriteMat(glowT, 0xff8a48, 0)), blast = new THREE.Sprite(spriteMat(ringT, 0xffd2a6, 0)); for (const x of [halo, blast]) { x.visible = false; planet.add(x); }
let dive = 0, cine = '', cineT = 0;
function worldReset() { dive = 0; cine = ''; cineT = 0; planet.position.copy(PLANET0); planet.scale.setScalar(1); globe.visible = air.visible = true; crust.visible = heart.visible = halo.visible = blast.visible = false; sfx.quiet(1); }
function fall(dt) { // stage 4: nothing left can stop you. The world only gets larger.
  energy = Emax(); flat = false; const an = PDIR.angleTo(fwd); dive = clamp(dive + (diving ? dt / 7.5 : 0), 0, 1); const e = dive * dive * (3 - 2 * dive); planet.position.copy(PDIR).multiplyScalar(77000 - 40200 * e);
  if (diving) { boosting = true; dq.setFromUnitVectors(fwd, PDIR); q.premultiply(dq2.identity().slerp(dq, Math.min(1, dt * 1.6))); }
  if (dive > .04) radio('dive'); if (dive > .4) { radio('dive2'); } if (dive > .72) radio('dive3');
  if ((lastT -= dt) <= 0) { lastT = .28 - dive * .16; a4.copy(PDIR).multiplyScalar(8000).add(a2.randomDirection().multiplyScalar(5200)).add(pos).addScaledVector(vel, .8); slug(a4.clone(), 0, .03, true, Math.random() < .3); }
  if (dive >= 1) { cine = 'planet'; cineT = 0; foe.live.length = missiles.length = mine.live.length = 0; sfx.quiet(0); buzz([80, 60, 200]); $('hud').classList.add('cine'); $('msg').style.opacity = 0; $('rad').style.opacity = 0; }
}
let lastT = 0;
function endWorld(dt) {
  const u = crust.material.uniforms, t0 = cineT; cineT += dt; const t = cineT, at = x => t0 < x && t >= x, sm = (a, b) => { const k = clamp((t - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
  if (!crust.visible) { crust.visible = true; globe.visible = air.visible = false; crust.rotation.copy(globe.rotation); u.ip.value.set(.28, .12, 1).normalize().applyEuler(new THREE.Euler()).applyQuaternion(globe.quaternion.clone().invert()); }
  u.wave.value = .02 + sm(.6, 7.5) * 3.6; u.heat.value = sm(3, 9); u.sep.value = sm(6.8, 17) * .62; heart.visible = t > 5; heart.material.uniforms.t.value = t; heart.material.uniforms.k.value = 1 + sm(6, 8) * .7 - sm(10, 17) * 1.1; heart.scale.setScalar(1 - sm(8, 17) * .35);
  halo.visible = true; halo.scale.setScalar(PR * (2.6 + sm(5, 12) * 2.2)); halo.material.opacity = sm(2, 8) * .5 - sm(10, 17) * .25; blast.visible = t > 6.8; blast.scale.setScalar(PR * (2 + (t - 6.8) * 1.5)); blast.material.opacity = Math.max(0, .85 - (t - 6.8) * .16);
  if (at(.7)) sfx.quiet(1), tone('sine', 34, 24, 5, .5); if (at(3)) hiss(160, 5, .5); if (at(6.8)) { tone('sine', 48, 18, 7, .7); hiss(260, 7, .6); buzz([200, 80, 300]); } if (at(9.5)) { decoded = true; radT = 0; radio('gone'); }
  if (t > 15.5) { won = true; finish(); }
}

// ---------- Wings: hundreds of craft at formation level ----------
// Mid tier: one brain per wing, members only hold a slot. The command craft coordinates; without it a wing falls apart.
const WN = 14, WM = 60, wingG0 = fuse([[new THREE.ConeGeometry(11, 92, 4), W1, 0, 0, 16, Math.PI / 2], [Box(104, 3, 26), W2, 0, 0, -20], [Box(14, 12, 30), W3, 0, 0, -36]]);
const SHAPES = {
  wall: i => { const x = (i % 10) - 4.5, y = Math.floor(i / 10) - 2.5; return [x * 185 + (y % 1 ? 0 : 0) + (Math.floor(i / 10) % 2) * 92, y * 175, -(x * x + y * y * 3) * 22 + ((i * 7) % 5) * 36]; },
  shell: i => { const y = 1 - (i + .5) / WM * 2, r = Math.sqrt(1 - y * y), a = i * 2.39996; return [Math.cos(a) * r * 1500, y * 1500, Math.sin(a) * r * 1500]; },
  spear: i => { const k = Math.floor(Math.sqrt(i)), a = i * 2.39996; return [Math.cos(a) * k * 95, Math.sin(a) * k * 95, 900 - k * 240]; },
  lost: i => { const a = i * 2.39996, r = 900 + (i * 137 % 1700); return [Math.cos(a) * r, Math.sin(i * 1.7) * r, Math.sin(a) * r]; }
};
const wingM = metal(0xffffff, .4); wingM.vertexColors = true;
const wings = Array.from({ length: WN }, () => {
  const g = new THREE.Group(), im = new THREE.InstancedMesh(wingG0, wingM, WM), pp = new Float32Array(WM * 3), pg2 = new THREE.BufferGeometry(); pg2.setAttribute('position', new THREE.BufferAttribute(pp, 3)); im.frustumCulled = false;
  const lights = new THREE.Points(pg2, new THREE.PointsMaterial({ color: 0xb06a48, size: 1.5 * pr, sizeAttenuation: false, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); lights.frustumCulled = false; g.add(im, lights); g.visible = false; scene.add(g);
  return { g, im, lights, pp, off: Array.from({ length: WM }, () => V()), up: new Uint8Array(WM), n: 0, v: V(), shape: 'wall', cd: 0, morph: 1, lead: null, post: 0 };
});
function drawWing(w) { const m = new THREE.Matrix4(), id = new THREE.Quaternion(), s = V(1.5, 1.5, 1.5), z = V(); for (let i = 0; i < WM; i++) { if (w.up[i]) { w.im.setMatrixAt(i, m.compose(w.off[i], id, s)); w.off[i].toArray(w.pp, i * 3); } else { w.im.setMatrixAt(i, m.compose(z, id, z)); w.pp[i * 3] = 1e7; } } w.im.instanceMatrix.needsUpdate = true; w.lights.geometry.attributes.position.needsUpdate = true; }
function raise(at, post, home) {
  const w = wings.find(x => !x.n); if (!w) return; const d = drones.find(x => !x.alive); w.g.visible = true; w.g.position.copy(at); w.v.set(0, 0, 0); w.up.fill(1); w.n = WM; w.turned = 0; w.shape = 'wall'; w.morph = 1; w.cd = rnd(1, 3); w.post = post; w.home = home || null; for (let i = 0; i < WM; i++) w.off[i].set(...SHAPES.wall(i)); w.g.lookAt(pos); drawWing(w); w.lead = null;
  if (d) { Object.assign(d, { alive: true, hp: T.hp.lead, max: T.hp.lead, det: Math.max(droneKnown, 0), id: 0, wing: w, squad: null, i: 0, cd: 0, burst: 0, chg: 0, imp: 0, stun: 0, name: 'Wing command' }); d.obj.position.copy(at); d.vel.set(0, 0, 0); w.lead = d; }
}
function loseMember(w, i, fx) { w.up[i] = 0; w.n--; kills++; w.morph = Math.max(w.morph, .05); if (fx) { a4.copy(w.off[i]).applyQuaternion(w.g.quaternion).add(w.g.position); burst(a4, 5, 520, 60, .9, [3, 1.2, .4]); if (Math.random() < .3) flash(a4, 520, .35, 0xffc090); } if (kills % 6 === 0) gain('matter', 1); energy = Math.min(Emax(), energy + .5); if (!w.n) { w.g.visible = false; } }
const inv = new THREE.Quaternion(), l0 = V(), l1 = V();
function toWing(w, a, b) { inv.copy(w.g.quaternion).invert(); l0.copy(a).sub(w.g.position).applyQuaternion(inv); l1.copy(b).sub(w.g.position).applyQuaternion(inv); }
function rake() { // the probe's wake grows with speed: a fast pass opens a lane through a formation
  const v = vel.length(), R = run ? 520 : v > 900 ? 75 + v * .045 : 45; let hit = 0;
  for (const w of wings) { if (!w.n || w.g.position.distanceTo(pos) > 3800 + v * .05) continue; toWing(w, old, pos); for (let i = 0; i < WM; i++) if (w.up[i] && sweep(l0, l1, w.off[i], R)) { if (v > 900) { loseMember(w, i, hit < 7); hit++; } else { hurt(1.5, true); loseMember(w, i, true); } } }
  if (hit) { raked += hit; topHit = Math.max(topHit, v); sfx.ram(Math.min(.9, .25 + hit * .05)); buzz(15); if (hit > 3) radio('hit'); }
}
let press = 20, field = 0, closing = false, raked = 0;
function moveWings(dt) {
  field = 0; closing = false; const cmd = roleUp('command'), g0 = goal(), live = wings.filter(w => w.n);
  live.forEach((w, k) => {
    if (w.home && !w.home.alive) w.home = null; const g = w.home || g0, c = w.g.position, ld = w.lead?.alive ? w.lead : null, dist = c.distanceTo(pos), ang = k * 2.4;
    if (!ld) w.want = 'lost'; else if (stage < 1) w.want = 'wall'; else w.want = cmd && dist < 5200 ? 'shell' : k % 3 === 2 && dist < 9000 ? 'spear' : 'wall';
    if (w.want !== w.shape) { w.shape = w.want; w.morph = 1; if (w.shape === 'shell') radio('englobe', 70); }
    // Where to be: between the probe and what it wants, fanned out. Close by, close the sphere around it.
    if (w.shape === 'shell') a1.copy(pos).addScaledVector(vel, .6); else if (w.shape === 'lost' || !g) a1.copy(c).addScaledVector(w.v, 4); else { a2.copy(pos).sub(g.obj.position); const far = a2.length(); a2.normalize(); if (act.vector && appr.lengthSq() > .05) a2.copy(appr).normalize(); a3.set(0, 1, 0).cross(a2).normalize(); a4.crossVectors(a2, a3); const sp = w.home ? 0 : act.vector ? 1100 : 2100; a1.copy(g.obj.position).addScaledVector(a2, stage < 2 && w.post ? w.post : w.home ? 1700 : Math.min(far * .5, 3400)).addScaledVector(a3, Math.cos(ang) * sp).addScaledVector(a4, Math.sin(ang) * sp * .6); }
    a1.sub(c); const l = a1.length(); a1.multiplyScalar(Math.min(T.wingSpeed, l * .3) / Math.max(1, l)).sub(w.v); const dv = a1.length(), mx = T.droneAccel * dt; if (dv > mx) a1.multiplyScalar(mx / dv); w.v.add(a1); c.addScaledVector(w.v, dt);
    if (shieldUp() && c.length() < T.shieldR + 1500) { a3.copy(c).normalize(); c.addScaledVector(a3, dt * 500); }
    a3.copy(pos).sub(c).normalize(); dq.setFromUnitVectors(tv.set(0, 0, 1), a3); w.g.quaternion.slerp(dq, Math.min(1, dt * .8));
    if (w.morph > 0) { const e = 1 - Math.exp(-(w.shape === 'lost' ? .5 : .8) * dt); w.morph -= dt * .12; for (let i = 0; i < WM; i++) if (w.up[i]) w.off[i].lerp(tv.set(...SHAPES[w.shape](i)), e); drawWing(w); }
    if (ld) { a3.set(0, 0, -260).applyQuaternion(w.g.quaternion); ld.obj.position.copy(c).add(a3); ld.vel.copy(w.v); ld.obj.quaternion.copy(w.g.quaternion); ld.imp -= dt;
      if (w.shape === 'shell' && dist < 2300 && w.n > 14) { w.hold = (w.hold || 0) + dt; if (w.hold < T.sphereTime) closing = true; else field = Math.min(2, field + 1); } else w.hold = Math.max(0, (w.hold || 0) - dt * 2); }
    if (w.turned > 0) { w.turned -= dt; field = 0; if ((w.tc = (w.tc || 0) - dt) <= 0) { w.tc = .8; betray({ c: w.g.position, ships: [{ alive: true, p: c }] }); } if (w.turned <= 0 && ld) { ld.alive = false; w.lead = null; } }
    w.cd -= dt; if (!(w.turned > 0) && stage && ld && !outro && !cine && w.cd <= 0) { w.cd = (cmd ? 2.6 : 4.5) * (act.strafe ? 1.4 : 1); if (dist < 9500) volley(w, canTrack(c, T.track.drone * eyes())); }
  });
}
function volley(w, aimed) { // few rounds are aimed, the rest shape the space around you
  let s = 0; for (let n = 0; n < 40 && s < 16; n++) { const i = Math.floor(Math.random() * WM); if (!w.up[i]) continue; a4.copy(w.off[i]).applyQuaternion(w.g.quaternion).add(w.g.position); const real = aimed && s < 4; slug(a4.clone(), real ? T.wingHit : 0, real ? .006 : .05, !real, s % 4 === 0); s++; } if (aimed) tracking++; else { broken++; radio('miss', 45); }
}

// ---------- The fleet: warships in lines of battle ----------
// Individually targetable, but one brain per line. The flagship coordinates it. Bows can carry plating: strike those from behind.
const LN2 = 4, SL = 66, SN = LN2 * SL, shipS = 1.05;
const shipG = fuse([[Box(80, 70, 430), W1], [Box(48, 50, 220), W2, 0, -4, 310], [Box(118, 96, 130), W2, 0, 0, -230], [Box(34, 70, 90), W1, 0, 66, -120], [Box(8, 110, 8), W2, 0, 140, -120], [Box(260, 7, 110), W2, 0, 0, -150], [Box(14, 60, 150), W3, 128, 0, -140], [Box(14, 60, 150), W3, -128, 0, -140], [Box(26, 24, 90), W2, 0, 46, 90], [Box(26, 24, 90), W2, 0, 46, 190], [Box(84, 16, 200), W2, 0, -40, 20]]);
const foreG = fuse([[Box(80, 70, 210), W1, 0, 0, 110], [Box(48, 50, 220), W2, 0, -4, 310], [Box(26, 24, 90), W2, 0, 46, 90], [Box(26, 24, 90), W2, 0, 46, 190], [Box(66, 56, 12), 0xffffff, 0, 0, 2]]), aftG = fuse([[Box(80, 70, 210), W1, 0, 0, -110], [Box(118, 96, 130), W2, 0, 0, -230], [Box(34, 70, 90), W1, 0, 66, -120], [Box(260, 7, 110), W2, 0, 0, -150], [Box(14, 60, 150), W3, 128, 0, -140], [Box(14, 60, 150), W3, -128, 0, -140], [Box(66, 56, 12), 0xffffff, 0, 0, -2]]);
const shipM = windows(0xffffff, 2, 1, .55); shipM.metalness = .55; shipM.vertexColors = true;
const shipI = inst(shipG, shipM, SN), bowI = inst(fuse([[new THREE.ConeGeometry(150, 120, 4, 1, true), 0xffffff, 0, 0, 440, Math.PI / 2, 0, 0]]), new THREE.MeshBasicMaterial({ color: 0xffa030, transparent: true, opacity: .55, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }), SN);
const HN = 90, foreI = inst(foreG, shipM, HN), aftI = inst(aftG, shipM, HN), wrecks = []; let wi = 0;
const shipP = new Float32Array(SN * 6), shipL = new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial({ color: 0xffa060, size: 4.6 * pr, sizeAttenuation: false, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, map: glowT })); shipL.geometry.setAttribute('position', new THREE.BufferAttribute(shipP, 3)); shipL.frustumCulled = false; scene.add(shipL);
const ships = Array.from({ length: SN }, (_, i) => ({ i, p: V(), q: new THREE.Quaternion(), slot: V(), alive: false, bow: false, flag: i % SL === 0, line: null }));
const lineUp = Array.from({ length: LN2 }, (_, k) => ({ k, c: V(), v: V(), q: new THREE.Quaternion(), n: 0, lead: null, ships: ships.slice(k * SL, (k + 1) * SL), cd: 0, turned: 0, spread: 1, gone: 0 }));
ships.forEach((s, i) => { s.line = lineUp[Math.floor(i / SL)]; const j = i % SL; if (!j) { s.slot.set(0, 0, 500); return; } const c = (j - 1) % 13 - 6, r = Math.floor((j - 1) / 13) - 2; s.slot.set(c * 980 + (r % 2) * 480, r * 700, -c * c * 60 - r * r * 90 + ((i * 7) % 5) * 60); });
function muster(k, at, plated) { const L = lineUp[k]; L.c.copy(at); L.v.set(0, 0, 0); L.q.setFromUnitVectors(V(0, 0, 1), a1.copy(pos).sub(at).normalize()); L.n = SL; L.spread = 1; L.turned = L.gone = 0; L.cd = rnd(1, 3); L.lead = L.ships[0]; L.ships.forEach((s, j) => { s.alive = true; s.bow = j > 0 && (j * 37 % 100) < plated; s.q.copy(L.q); s.p.copy(s.slot).applyQuaternion(L.q).add(at); }); }
let slain = 0; const doom = [];
function wreck(s, dir) { for (const e of [1, -1]) { const w = wrecks[wi] || (wrecks[wi] = { p: V(), q: new THREE.Quaternion(), v: V(), w: V() }); wi = (wi + 1) % (HN * 2); w.fore = e > 0; w.p.copy(s.p); w.q.copy(s.q); w.k = s.flag ? 1.7 : 1; w.v.set(0, 0, e * rnd(30, 70)).applyQuaternion(s.q).addScaledVector(dir, rnd(20, 90)).add(a4.randomDirection().multiplyScalar(18)); w.w.randomDirection().multiplyScalar(rnd(.1, .5)); w.life = 11; } }
function slay(s, dir, delay, own) { // cut in two now, burn later
  if (!s.alive) return; const L = s.line; s.alive = false; L.n--; slain++; kills++; wreck(s, dir); doom.push({ p: s.p.clone(), t: delay, k: s.flag ? 7 : 3.4, L });
  if (own) { gain('matter', s.flag ? 14 : 2); gain('energy', s.flag ? 10 : 1); } if (own) energy = Math.min(Emax(), energy + (s.flag ? 16 : 1));
  if (s.flag) { L.lead = null; gain('intel', 20); radT = 0; radio('flag', 1); say(flagsUp() ? `Flagship cut in half. ${flagsUp()} still harden their defenses.` : 'No flagships left. Their defenses are soft now.', 2.6); objective(); if (act.chain) { drop('chain'); say('Flagship down. Interdiction gone.', 2.4); } } else if (slain > 30) radio('fleet');
}
function fleet(dt) {
  const g = goal(); let rows = 0, plates = 0; const m = new THREE.Matrix4(), sc = V();
  for (const L of lineUp) {
    if (!L.n) continue; a1.copy(pos).sub(L.c); const dist = a1.length(); a1.normalize(); const led = L.lead?.alive;
    if (led || L.turned > 0) { dq.setFromUnitVectors(tv.set(0, 0, 1).applyQuaternion(L.q), a1); const an = 2 * Math.acos(clamp(Math.abs(dq.w), 0, 1)); if (an > .001) L.q.premultiply(dq2.identity().slerp(dq, Math.min(1, (act.impact ? T.turnPlated : T.turn) * dt / an))); }
    if (g && led && stage) { a2.copy(pos).sub(g.obj.position); const far = a2.length(); a2.normalize(); if (act.vector && appr.lengthSq() > .05) a2.copy(appr).normalize(); a3.set(0, 1, 0).cross(a2).normalize(); a4.crossVectors(a2, a3); const s = (L.k % 2 ? 1 : -1) * Math.ceil(L.k / 2); a2.multiplyScalar(clamp(far * .55, 6500, 11000)).addScaledVector(a3, s * (act.vector ? 2600 : 6200)).addScaledVector(a4, (L.k % 3 - 1) * 2400).add(g.obj.position).sub(L.c); const l = a2.length(); a2.multiplyScalar(Math.min(T.shipSpeed, l * .1) / Math.max(1, l)).sub(L.v); if (a2.length() > 30 * dt) a2.setLength(30 * dt); L.v.add(a2); }
    if (!led) L.spread = Math.min(1.7, L.spread + dt * .02); L.c.addScaledVector(L.v, dt);
    for (const s of L.ships) { if (!s.alive) continue; a2.copy(s.slot).multiplyScalar(L.spread).applyQuaternion(L.q).add(L.c); s.p.lerp(a2, Math.min(1, dt * 1.5)); if (led) s.q.slerp(L.q, Math.min(1, dt * .8)); else s.q.multiply(dq.setFromEuler(eul.set(0, (s.i % 5 - 2) * .012 * dt, 0))); }
    if (L.turned > 0) { L.turned -= dt; if ((L.tc = (L.tc || 0) - dt) <= 0) { L.tc = 1.1; betray(L); } if (L.turned <= 0) { L.lead = null; say('The turned line has gone dark', 2); } }
    else if (stage && !outro && !cine && (L.cd -= dt) <= 0) { L.cd = led ? 2.1 : 4.2; if (dist < 13000) salvo(L); }
  }
  let n = 0; for (const s of ships) { const o = s.i * 6; if (!s.alive) { shipP[o] = shipP[o + 3] = 1e7; continue; } const k = shipS * (s.flag ? 1.8 : 1); m.compose(s.p, s.q, sc.setScalar(k)); shipI.setMatrixAt(n++, m); if (s.bow) bowI.setMatrixAt(plates++, m); a2.set(0, 0, -310 * k).applyQuaternion(s.q).add(s.p).toArray(shipP, o); a2.set(0, 20, 420 * k).applyQuaternion(s.q).add(s.p).toArray(shipP, o + 3); }
  shipI.count = n; bowI.count = plates; shipL.geometry.attributes.position.needsUpdate = shipI.instanceMatrix.needsUpdate = bowI.instanceMatrix.needsUpdate = true;
  let fo = 0, af = 0; for (const w of wrecks) { if (!w || w.life <= 0) continue; w.life -= dt; w.p.addScaledVector(w.v, dt); a4.copy(w.w).multiplyScalar(dt); w.q.multiply(dq.setFromEuler(eul.set(a4.x, a4.y, a4.z))); m.compose(w.p, w.q, sc.setScalar(shipS * w.k * Math.min(1, w.life))); if (w.fore ? fo < HN : af < HN) (w.fore ? foreI : aftI).setMatrixAt(w.fore ? fo++ : af++, m); }
  foreI.count = fo; aftI.count = af; foreI.instanceMatrix.needsUpdate = aftI.instanceMatrix.needsUpdate = true;
}
let waveT = 0, waves = 0;
const flagsUp = () => lineUp.filter(L => L.n && L.lead?.alive && L.turned <= 0).length; // every commanding flagship hardens the installations and the station
function reinforce(dt) { // while the world has ships it sends them, better plated each time
  if (stage < 2 || stage > 3 || waves >= 3 + S.sector || (waveT -= dt) > 0) return; const L = lineUp.find(l => l.n < 14); if (!L) return; waveT = 40; waves++; for (const s of L.ships) if (s.alive) slay(s, V(0, 1, 0), rnd(.2, 2)); const g = goal(); if (!g) return;
  a1.copy(g.obj.position).setLength(g === stationE ? 0 : 9000); muster(L.k, V(rnd(-5000, 5000), -8500, -11000).add(a1), 25 + waves * 12); radT = 0; radio('wave', 1); say('Another line rises from the planet', 2.4); objective(); }
function burn(dt) { // detonations run on their own clock: silence first, then all of it
  for (let i = doom.length - 1; i >= 0; i--) { const d = doom[i]; if (d.t > 90 || (d.t -= dt) > 0) continue; doom.splice(i, 1); boom(d.p, d.k); flash(d.p, 2600, .9, 0xff9a60, true); if (!calm) shake = Math.max(shake, .22); buzz(12);
    if (d.L.spread < 1.3) for (const s of d.L.ships) if (s.alive && !s.bow && !s.flag && s.p.distanceTo(d.p) < 1150 && Math.random() < T.spreadFire) slay(s, a3.copy(s.p).sub(d.p).normalize().clone(), rnd(.3, .6)); }
}
function salvo(L) { const aimed = canTrack(L.c, T.track.node * eyes()); let s = 0; for (let n = 0; n < 40 && s < 14; n++) { const x = L.ships[Math.floor(Math.random() * SL)]; if (!x.alive) continue; const real = aimed && s < (L.lead ? 4 : 1); slug(a4.set(0, 30, 400 * shipS).applyQuaternion(x.q).add(x.p).clone(), real ? T.nodeHit : 0, real ? .004 : .035, !real, s % 5 === 0); s++; } if (aimed) tracking++; else broken++; }
function betray(L) { let b = null, m = 16000; for (const s of ships) if (s.alive && s.line !== L && s.line.turned <= 0) { const d = s.p.distanceTo(L.c) * rnd(.6, 1); if (d < m) { m = d; b = s; } } if (!b) return; const f = L.ships.find(s => s.alive && Math.random() < .2) || L.ships.find(s => s.alive); if (f) for (let i = 0; i < 3; i++) foe.add(f.p, a1.copy(b.p).sub(f.p).normalize().multiplyScalar(9000).clone(), 0, true); slay(b, a1.normalize().clone(), .4); }

// ---------- The strike: one verb ----------
// Hold: thought outruns the battle, time almost stops. Sweep: every ship you cross joins the line. Release: it already happened.
let focus = 0, focusT = 0, chain = [], run = null, wakeT = 0, pickT = 0, bestChain = 0, taught = false, diving = false; const wakeAt = V();
const reach = () => Math.min(7 + 2 * S.up.mind, Math.floor(energy / T.strikeCost));
const spot = (x, out) => { if (x.ship) return out.copy(x.ship.p); if (x.t === stationE && !open()) return out.copy(x.from || pos).normalize().multiplyScalar(T.shieldR); return x.t ? out.copy(x.t.obj.position) : out.copy(x.p); };
const known = x => chain.some(c => (x.ship && c.ship === x.ship) || (x.t && c.t === x.t));
function hold() {
  if (state !== 'play' || focus || run || outro || cine) return; if (stage === 4) { diving = true; say('', 0); return; }
  if (flat || energy < T.strikeCost) { sfx.no(); say('No energy', 1); return; } wakeT = 0; focus = 1; focusT = act.chain ? 2.2 : T.focus; chain = []; pickT = 0; sfx.muffle(1); $('fire').classList.add('on'); $('hud').classList.add('focus');
}
function endFocus() { focus = 0; sfx.muffle(0); $('fire').classList.remove('on'); $('hud').classList.remove('focus'); $('path').innerHTML = ''; }
function letGo(cancel) {
  if (!focus) return; const c = chain; endFocus(); chain = []; if (cancel) return;
  if (!c.length) c.push({ p: pos.clone().addScaledVector(fwd, 7000) }); else { if (taught && !decoded) mapNetwork(); taught = true; bestChain = Math.max(bestChain, c.length); see('chain', .025 * c.length); a3.copy(spot(c[0], a4)).sub(pos).normalize().negate(); see('vector', appr.lengthSq() > .1 && a3.dot(appr) > .6 * appr.length() ? .16 : .04); appr.lerp(a3, .35); }
  run = { c, i: -1, hit: [] }; sfx.go(); nextLeg();
}
function nextLeg() {
  run.i++; const x = run.c[run.i]; if (!x || (x.ship && !x.ship.alive && run.i < run.c.length - 1)) { if (x) return nextLeg(); return stopRun(); }
  if (x.p || energy >= T.strikeCost) energy -= T.strikeCost; else return stopRun();
  x.from = pos.clone(); run.from = pos.clone(); run.to = spot(x, V()); const d = run.to.distanceTo(run.from); run.u = 0; run.dur = clamp(d / T.strikeV, .13, .85); run.dir = run.to.clone().sub(run.from).normalize(); vel.copy(run.dir).multiplyScalar(d / run.dur); topV = Math.max(topV, vel.length()); if (d > 7000) see('over', .09);
  for (const c of clouds) if (c.life > .6 && c.age > 1.5 && sweep(run.from, run.to, c.p, c.r)) { energy = Math.max(0, energy - T.curtain); burst(c.p, 30, 900, 60, .8, [3, 1.8, .8]); say('Through debris. It cost you.', 1.4); }
}
const headOn = (s, dir) => s.bow && a4.set(0, 0, 1).applyQuaternion(s.q).dot(dir) < -.3;
function arrive() {
  const x = run.c[run.i], v = vel.length(); pos.copy(run.to); rams++; topHit = Math.max(topHit, Math.min(v, 16000)); const E = tnt(clamp(v, 6000, 16000));
  if (x.ship) { const s = x.ship; if (s.alive) {
    if (headOn(s, run.dir)) { s.bow = false; flash(pos, 1500, .3, 0xffd9a0); burst(pos, 40, 900, 40, .9, [3, 2, .8]); sfx.clang(); energy = Math.max(0, energy - 14); shake = calm ? 0 : .6; vel.copy(run.dir).multiplyScalar(-900); pos.addScaledVector(run.dir, -1700); say('Plated bow. The plate is gone, the line is broken. Come from behind.', 2.6); return stopRun(true); }
    if (s.flag && S.up.whisper && !s.line.turned) { s.line.turned = 22; say('The flagship is yours. Its line turns on the others.', 3); radT = 0; radio('turned', 1); sfx.scan(); } else { slay(s, run.dir, 99, true); run.hit.push(doom[doom.length - 1]); see('impact', .055); }
    flash(pos, 700, .16, 0xffffff); sfx.cut(); slowT = calm ? 0 : .05; } }
  else if (x.t === stationE && !open()) { breachT = T.breachTime * (feedsUp() > 1 ? 1 : 2); energy = Math.max(0, energy - (feedsUp() > 1 ? 30 : 12)); shieldM.uniforms.hp.value.copy(run.to).normalize(); shieldM.uniforms.hit.value = 1; flash(pos, 5200, .9, 0xff8a60, true); sfx.drop(); shake = calm ? 0 : .6; radT = 0; radio('breach', 1); say(`Shield breached for ${breachT} seconds`, 2.6); setStage(2); pos.setLength(T.shieldR - 500); }
  else if (x.t) { const t = x.t; if (t.alive) { t.det = 3; const wing = t.wing; if (wing && S.up.whisper) { wing.turned = 18; say('The wing is yours', 2); sfx.scan(); } else applyDamage(t, { amount: Math.min(E, t.max * T.cap[t.type]), type: 'impact', point: run.to.clone() }); if (cine) { run = null; return; } run.big = !wing; flash(pos, wing ? 700 : 2600, .3, 0xffffff); wing ? sfx.cut() : sfx.ram(1.4); if (!wing && E > 4) flash(pos, 4200, .8, 0xbfefff, true); slowT = calm ? 0 : wing ? .05 : .16; shake = calm ? 0 : Math.max(shake, wing ? .1 : .5); } }
  buzz(18); nextLeg();
}
function stopRun(broken) { // dead stop. The droplet does not look back; you do.
  if (!run) return; const h = run.hit; if (!broken && h.length) pos.addScaledVector(run.dir, 1500); run = null; if (!broken) vel.set(0, 0, 0); h.forEach((d, i) => { d.t = .35 + i * .15; }); if (!h.length || cine) return;
  wakeAt.set(0, 0, 0); h.forEach(d => wakeAt.add(d.p)); wakeAt.divideScalar(h.length); const back = pos.distanceTo(wakeAt) < 900 ? a1.copy(pos).sub(vel.lengthSq() ? vel : fwd) : wakeAt; probe.quaternion.copy(q); q.setFromRotationMatrix(new THREE.Matrix4().lookAt(pos, back, tv.set(0, 1, 0))); want.x = want.y = 0; if (h.length > 1 && !calm) wakeT = 1.1 + h.length * .15; if (h.length >= 4) radio('cut', 30);
}
function stepRun(dt) {
  if (!run) return; const o = pos.clone(); run.u += dt / run.dur; old.copy(o); pos.lerpVectors(run.from, run.to, Math.min(1, run.u)); rake(); const n = run.c[run.i + 1], look = run.u > .55 && n ? a1.copy(spot(n, a4)).sub(run.to).normalize() : a1.copy(run.dir); dq.setFromUnitVectors(tv.set(0, 0, -1).applyQuaternion(q), look); q.premultiply(dq2.identity().slerp(dq, 1 - Math.exp(-13 * dt))); axes(); probe.position.copy(pos); probe.quaternion.setFromUnitVectors(tv.set(0, 0, -1), run.dir); probeBody.rotation.set(0, 0, 0);
  for (const r of rocks) if (!r.gone && r.r < 450 && sweep(o, pos, r.p, r.r)) { r.gone = true; r.im.setMatrixAt(r.i, new THREE.Matrix4().makeScale(0, 0, 0)); r.im.instanceMatrix.needsUpdate = true; burst(r.p, 40, 1100, r.r * .5, 1.4, [.9, .7, .5]); flash(r.p, r.r * 5, .3, 0xffe2b8); gain('matter', 1); }
  if (run && run.u >= 1) arrive();
}
function axes() { fwd.set(0, 0, -1).applyQuaternion(q); right.set(1, 0, 0).applyQuaternion(q); up.set(0, 1, 0).applyQuaternion(q); }
function swivel(dt) { const e = 1 - Math.exp(-24 * dt), lim = Math.PI * dt, tx = clamp(want.x * e, -lim, lim), ty = clamp(want.y * e, -lim, lim); want.x -= tx; want.y -= ty; spin(ty, tx, 0); axes(); if (Math.abs(fwd.y) < .93) { spin(0, 0, -right.y * Math.min(1, 2.2 * dt)); axes(); } }
function think(dt) { // runs in real time while the battle crawls
  if (!touch && !locked) { const f = v => Math.abs(v) < .06 ? 0 : v; turn(f(mouse.x) * 900 * dt, f(mouse.y) * 700 * dt, .0018); }
  swivel(dt); focusT -= dt; pickT -= dt; if (!decoded && planetAng() < .25 && focusT < T.focus - .7) mapNetwork();
  if (chain.length < reach() && pickT <= 0) { let b = null, m = 1; const cone = touch ? .05 : .036; const test = (x, p, r, w) => { a1.copy(p).sub(pos); const d = a1.length(); if (d < 260 || d > (r > 200 ? 46000 : 24000)) return; const an = Math.max(0, a1.angleTo(fwd) - Math.atan(r / d) * .8) * w; if (an < cone && an + d * 1.6e-6 < m && !known(x)) { m = an + d * 1.6e-6; b = x; } };
    for (const s of ships) if (s.alive && s.line.turned <= 0) test({ ship: s }, s.p, 150, s.flag ? .6 : 1); for (const t of targets()) if ((t.det || t.type === 'drone') && !(t.type === 'drone' && (!t.wing || t.wing.turned > 0)) && !(t.type === 'turret' && !open()) && !(t === stationE && !open() && (chain.length || stage < 1)) && (chain.length === 0 || t.obj.position.distanceTo(chain[chain.length - 1].at || pos) < 15000)) test({ t }, t.obj.position, t === stationE ? 520 : t.r, t.wing ? .6 : .8);
    if (b) { b.at = spot(Object.assign(b, { from: pos }), V()); chain.push(b); pickT = .055; tone('sine', 420 + chain.length * 90, 440 + chain.length * 90, .07, .09); buzz(8); if (b.t) b.t.det = Math.max(2, b.t.det); } }
  drawPath(); if (focusT <= 0) letGo();
}
function drawPath() { // red: a plated bow will stop you. amber: debris on the way.
  let s = '', px = null, bad = false; const from = V().copy(pos), to = V(), dir = V(); chain.forEach((x, i) => { x.from = from; spot(x, to); dir.copy(to).sub(from).normalize(); const stop = x.ship && headOn(x.ship, dir), dirt = clouds.some(c => c.life > .6 && sweep(from, to, c.p, c.r)); const on = project(to) || scr.z > 1, X = W / 2 + scr.x, Y = H / 2 + scr.y, col = bad ? '#7f98a3' : stop ? '#ff5236' : dirt ? '#ffb44a' : '#aef3ff';
    if (on) { if (px) s += `<path d="M${px[0].toFixed(1)} ${px[1].toFixed(1)}L${X.toFixed(1)} ${Y.toFixed(1)}" stroke="${col}"/>`; s += `<circle cx="${X.toFixed(1)}" cy="${Y.toFixed(1)}" r="${stop ? 13 : 9}" stroke="${col}"/>`; if (stop && !bad) s += `<path d="M${X - 6} ${Y - 6}l12 12m0 -12l-12 12" stroke="${col}"/>`; px = [X, Y]; } if (stop) bad = true; from.copy(to); });
  const n = reach(), k = clamp(focusT / (act.chain ? 2.2 : T.focus), 0, 1); s += `<circle cx="${W / 2}" cy="${H / 2}" r="46" stroke="#aef3ff" stroke-opacity=".9" pathLength="1" stroke-dasharray="${k} 1" transform="rotate(-90 ${W / 2} ${H / 2})"/>`; for (let i = 0; i < n; i++) s += `<rect x="${W / 2 - n * 5.5 + i * 11 + 1}" y="${H / 2 + 58}" width="8" height="5" fill="${i < chain.length ? '#aef3ff' : '#aef3ff44'}" stroke="none"/>`; $('path').innerHTML = s;
}
function mapNetwork() { decoded = true; gain('intel', 20); [...nodes, stationE].forEach(n => { n.det = Math.max(n.det, 2); }); objective(); radT = 0; sfx.scan(); say('You understand their network now', 2.6); }

// ---------- Sensors: distance and attention only, never what is drawn ----------
const MAT = { drone: 'light alloy', node: 'armoured, hollow core', lead: 'command craft', station: 'layered composite', turret: 'exposed mount', frigate: 'thin hull, full magazines' };
function sense(dt) {
  for (const t of targets()) {
    const d = t.obj.position.distanceTo(pos); if (t.det === 0 && d < T.detect) t.det = 1;
    if (t.det === 1) { const an = a1.copy(t.obj.position).sub(pos).angleTo(fwd); t.id += dt * (an < .14 ? 1 : 0) + dt * (d < 7000 ? .5 : 0); if (t.id > 1) { t.det = 2; if (t.type === 'drone') { droneKnown = Math.max(droneKnown, 2); drones.forEach(x => { x.det = Math.max(x.det, 2); }); } } }
  }
}
const planetAng = () => Math.max(0, a1.copy(planet.position).angleTo(fwd) - .42);
// Gravity pulse: throws rounds, missiles, debris and small craft away from the probe
function pulse() {
  if (state !== 'play' || outro || pulseT > 0) return; if (energy < T.pulseCost) { say('Not enough energy for a pulse', 1.4); sfx.no(); return; }
  energy -= T.pulseCost; pulseT = 1.2; const R = 2200; flash(pos, R * 2, .7, 0x7cecff, true); sfx.pulse(); buzz(25); if (!calm) shake = Math.max(shake, .35);
  for (const b of foe.live) { a1.copy(b.p).sub(pos); if (a1.length() < R) { b.v.copy(a1.normalize()).multiplyScalar(T.slug); b.mine = true; b.q.setFromUnitVectors(V(0, 0, 1), a1); } }
  for (const m of missiles) if (m.p.distanceTo(pos) < R) m.life = 0; for (const c of clouds) if (c.life > 0 && c.p.distanceTo(pos) < R + c.r) c.life = Math.min(c.life, .6);
  for (const w of wings) { if (!w.n || w.g.position.distanceTo(pos) > 4200) continue; toWing(w, pos, pos); let n = 0; for (let i = 0; i < WM; i++) if (w.up[i] && w.off[i].distanceTo(l0) < 1700 && Math.random() < .45) loseMember(w, i, n++ < 8); w.hold = -4; w.v.addScaledVector(a1.copy(w.g.position).sub(pos).normalize(), 700); }
  if (S.up.grav) { let k = 0; for (const x of ships) if (x.alive && !x.flag && x.p.distanceTo(pos) < 3000 && k < 16) { x.p.lerp(pos, .35); slay(x, a1.copy(pos).sub(x.p).normalize().clone(), .3 + k++ * .07); } }
  for (const d of drones) { if (!d.alive) continue; a1.copy(d.obj.position).sub(pos); const l = a1.length(); if (l < R) { d.vel.addScaledVector(a1.normalize(), 900 * (1 - l / R) + 200); d.chg = 0; d.stun = 3; } }
}

// ---------- Combat ----------
function pickTarget() { sel = null; }
// Where does the segment o-p first touch this target? Every shape goes through here.
function touchT(t, o, p, r) { if (t.type === 'station') { return march(o, p, r, coreD) || march(o, p, r, ringD); } if (t.type === 'frigate') { a3.set(0, 0, 1).applyQuaternion(t.obj.quaternion); const ax = a3.clone(); return march(o, p, r, x => { const k = clamp(x.dot(ax), -380, 420); return Math.sqrt(Math.max(0, x.lengthSq() - 2 * k * x.dot(ax) + k * k)) - 85; }, t.obj.position); } return sweep(o, p, t.obj.position, t.r + r) ? a2 : null; }
// Every hit goes through here. info: { amount in t of TNT, type: 'bolt' | 'impact', point }
function applyDamage(t, info) {
  const ram = info.type === 'impact', h0 = t.hp / t.max; burst(info.point, ram ? 34 : 5, ram ? 1500 : 260, ram ? 60 : 16, ram ? .9 : .5, ram ? [3, 2, 1] : [1, 2.4, 3]);
  const hard = t.type === 'node' || t.type === 'station' ? 1 + T.harden * flagsUp() : 1; t.hp -= info.amount / hard; const h1 = t.hp / t.max;
  if (t.hp > 0) {
    if (t.type === 'station') { for (const lim of [.8, .6, .4, .2]) if (h0 > lim && h1 <= lim) { stParts.filter(x => !loose.some(l => l.o === x)).sort(() => Math.random() - .5).slice(0, 5).forEach(x => { tear(x, rnd(6, 20)); boom(x.getWorldPosition(V()), 4); }); shake = 1; } if (h0 > .6 && h1 <= .6) radio('half'); if (h0 > .3 && h1 <= .3) { radT = 0; radio('last'); squads.forEach(s => { s.guard = stationE; s.hold = 3600; }); } }
    if (t.type === 'node' && h0 > .5 && h1 <= .5) { tear(t.parts[0], 40); tear(t.parts[2], 50); boom(info.point, 3); } return false;
  }
  t.alive = false; const p = t.obj.position; wire(t, false);
  if (t.type === 'drone') { kills++; energy = Math.min(Emax(), energy + (ram ? 6 : 3)); if (t.wing) { t.wing.lead = null; t.wing.v.multiplyScalar(.3); radio('leadless', 25); say('Wing command destroyed. The formation breaks.', 2); gain('intel', 6); } gain('matter', ram ? 6 : 3); gain('energy', ram ? 2 : 4); boom(p, 1.3); buzz(20); }
  if (t.type === 'turret') { t.obj.visible = false; gain('matter', 10); boom(p, 3); }
  if (t.type === 'frigate') { t.obj.visible = false; gain('matter', 35); gain('energy', 25); energy = Emax(); for (let i = -3; i < 4; i++) boom(a3.set(0, 0, i * 120).applyQuaternion(t.obj.quaternion).add(p).clone(), 2.6); flash(p, 5200, .9, 0xffa070, true); shake = 1; radio('fdown'); say('Carrier destroyed', 2); }
  if (t.type === 'node') {
    t.beam.visible = t.heart.visible = t.gl.visible = false; t.parts.forEach(x => tear(x, rnd(50, 110))); energy = Emax(); contain = 0; gain('matter', 25); gain('energy', 30); boom(p, 6); flash(p, 4200, 1, 0xff9a60, true); shake = 1; buzz([30, 30, 50]); setStage(2); objective(); radT = 0; radio('n' + t.role);
    if (t.role === 'command') { act = {}; plan = null; dress(); } raise(a4.set(0, -3400, 0).clone(), 0); if (feedsUp() || !t.feeds) say(ROLES.find(x => x.id === t.role).lost, 3.4); else { radT = 0; radio('open'); say('Shield down. Break the station.', 3.5); sfx.drop(); flash(station.position, 9000, 1.2, 0xff6a40, true); }
  }
  if (t.type === 'station') { cine = 'station'; cineT = 5; contain = 0; energy = Emax(); gain('matter', 90); gain('energy', 60); foe.live.length = missiles.length = 0; stParts.forEach(x => tear(x, rnd(20, 70))); drones.forEach(d => { if (d.alive) d.chg = 0; }); say('Command station destroyed', 5); buzz([60, 40, 120]); }
  return true;
}
function hurt(n, quiet) {
  if (outro || cine || stage > 3 || run || wakeT > 0) return; n = Math.min(n, press); if (n <= 0) return; press -= n; taken += n; if (n > .5) calmT = 0; hurtA = Math.min(1, hurtA + n / 16); if (n > 3) { sfx.hurt(); buzz(40); if (!quiet) shake = Math.min(.8, shake + n / 30); }
  vel.multiplyScalar(1 - Math.min(.2, n * .008)); if (!flat && energy > n) { energy -= n; return; } if (!flat) energy = 0; contain += n * T.containHit; if (contain > 30) radio('low');
  if (contain >= 100) { contain = 100; won = false; outro = 2.6; sfx.drop(); say('Contained', 3); }
}
// Kinetic energy from relative velocity. Fast enough, and the probe goes straight through.
function impact(t, at) {
  a1.copy(vel).sub(t.vel); const v = a1.length(), E = tnt(v), hitP = at.clone(); if (t.imp > 0) return; nrm.copy(old).sub(hitP); if (nrm.lengthSq() < 1) nrm.copy(vel).negate(); nrm.normalize();
  t.imp = v > T.pierce ? 1.4 : .5; if (v > 300) { rams++; topHit = Math.max(topHit, v); see('impact', t.type === 'drone' ? .07 : .24);
    if (t.type !== 'drone') { a3.copy(vel).normalize().negate(); see('vector', appr.lengthSq() > .1 && a3.dot(appr) > .6 * appr.length() ? .4 : .12); appr.lerp(a3, .5); } }
  const heavy = clamp(v / 5000, .3, 1.6), dead = applyDamage(t, { amount: Math.min(E, t.max * T.cap[t.type]), type: 'impact', point: hitP });
  if (v > 300) { slowT = calm ? 0 : (t.type === 'drone' ? .03 : .1) + heavy * .05; shake = Math.min(1.2, shake + .5 * heavy); sfx.ram(heavy); flash(hitP, (t.type === 'drone' ? 500 : 2200) * heavy, .35, 0xffffff); buzz(30); if (E > 4) { flash(hitP, 3600 * heavy, .7, 0xbfefff, true); for (const d of drones) if (d.alive && d !== t && d.obj.position.distanceTo(hitP) < 750) applyDamage(d, { amount: E * .06, type: 'impact', point: d.obj.position.clone() }); if (t.type === 'drone') radio('hit'); } }
  hurt(T.selfHurt[t.type] * (dead ? .6 : 1) * (boosting ? .5 : 1.2) * (act.impact ? 1.7 : 1) * clamp(v / 1500, .05, 1), true); if (outro && !won) return;
  if (dead || (v > T.pierce && !(act.impact && t.type !== 'drone'))) vel.multiplyScalar(t.type === 'drone' ? .985 : .84);
  else { pos.copy(hitP).addScaledVector(nrm, 30); const c = -vel.dot(nrm); if (c > 0) vel.addScaledVector(nrm, c * 1.35); if (t.type === 'drone') t.vel.addScaledVector(nrm, -Math.min(600, c)); if (act.impact && v > T.pierce) say('Plating held. Try bolts.', 1.8); }
}
function sweep(o, p, c, r) { a2.copy(p).sub(o); a3.copy(c).sub(o); const l = a2.lengthSq(), k = l ? clamp(a3.dot(a2) / l, 0, 1) : 0; a2.multiplyScalar(k).add(o); return a2.distanceToSquared(c) < r * r; }

// ---------- Flight: orientation and velocity are independent, all six axes ----------
function spin(x, y, z) { q.multiply(dq.setFromEuler(eul.set(x, y, z))).normalize(); }
function fly(dt) {
  if (!touch && !locked) { const f = v => Math.abs(v) < .06 ? 0 : v; turn(f(mouse.x) * 900 * dt, f(mouse.y) * 700 * dt, .0018); }
  const e = 1 - Math.exp(-24 * dt), lim = Math.PI * dt, tx = clamp(want.x * e, -lim, lim), ty = clamp(want.y * e, -lim, lim); want.x = clamp(want.x - tx, -.6, .6); want.y = clamp(want.y - ty, -.6, .6);
  const k = (a, b) => (keys[a] || keys[b] ? 1 : 0), roll = k('KeyQ') - k('KeyE'), assist = opt.assist && !opt.spec;
  spin(ty, tx, roll * 1.9 * dt);
  if ((touch || boosting) && sel && selAng < .08 && !sealed(sel) && (look.id || stick.id || boosting)) { a1.copy(lead).sub(pos).normalize(); fwd.set(0, 0, -1).applyQuaternion(q); dq.setFromUnitVectors(fwd, a1); q.premultiply(dq2.identity().slerp(dq, Math.min(1, dt * (boosting ? 2.6 : 1.5)))); }
  fwd.set(0, 0, -1).applyQuaternion(q); right.set(1, 0, 0).applyQuaternion(q);
  if (assist && !roll && Math.abs(fwd.y) < .93) { spin(0, 0, -right.y * Math.min(1, 2.2 * dt)); right.set(1, 0, 0).applyQuaternion(q); }
  up.set(0, 1, 0).applyQuaternion(q);
  let mz = clamp(k('KeyW', 'ArrowUp') - k('KeyS', 'ArrowDown') - stick.y, -1, 1); const mx = clamp(k('KeyD', 'ArrowRight') - k('KeyA', 'ArrowLeft') + stick.x, -1, 1), my = k('Space') - k('ControlLeft', 'KeyC');
  if (energy <= 0 && !flat) { flat = true; latch = false; say('No energy. Hits will hold you now.', 2); sfx.no(); } if (flat && energy > 25) flat = false;
  const was = boosting; boosting = !!(latch || keys.ShiftLeft || keys.ShiftRight) && !flat; if (boosting && mz >= 0) mz = 1; if (boosting && !was) { sfx.over(); }
  a1.set(0, 0, 0).addScaledVector(fwd, mz * (mz < 0 ? .6 : 1)).addScaledVector(right, mx * .8).addScaledVector(up, my * .8); if (a1.lengthSq() > 1) a1.normalize();
  const push = a1.length(), A = 1, weak = (flat ? .4 : 1) * (field && !boosting ? .45 : 1); mode = flat ? 'Overload' : boosting ? 'Overdrive' : push > .05 ? 'Powered' : 'Inertial'; oldV.copy(vel);
  if (assist) vel.lerp(a1.multiplyScalar((boosting ? T.over : T.cruise) * weak), 1 - Math.exp(-(boosting ? T.overAccel : T.accel) * A * (push ? 1 : .45) * dt));
  else { const F = opt.spec ? T.spec : T.free; vel.addScaledVector(a1, (boosting ? F.overA : F.acc) * A * weak * dt); const cap = boosting ? F.over : F.top; if (vel.length() > cap) vel.setLength(Math.max(cap, vel.length() * (1 - dt))); }
  if (keys.KeyX) vel.multiplyScalar(Math.exp(-2.5 * dt));
  energy = clamp(energy + ((boosting ? 0 : field ? T.regen * .4 : fireCD > 0 ? T.regen * .55 : T.regen) - (boosting ? T.drive * 3 : push * T.drive)) * dt, 0, Emax());
  topV = Math.max(topV, vel.length());
  a2.copy(vel).sub(oldV).divideScalar(Math.max(dt, .001)); accV.lerp(a2, 1 - Math.exp(-3 * dt));
  old.copy(pos); pos.addScaledVector(vel, dt); collide();
  const far = pos.length(); if (far > T.bounds && stage < 4) { vel.addScaledVector(pos, -(far - T.bounds) / far * 1.2 * dt); warnT -= dt; if (warnT <= 0) { say('Leaving the sector. Turn back.', 2); warnT = 3; } }
  bank += (clamp(tx / Math.max(dt, .001) * .5 - mx * .35, -.9, .9) - bank) * Math.min(1, dt * 7); tiltP += (clamp(ty / Math.max(dt, .001) * .1, -.2, .2) - tiltP) * Math.min(1, dt * 7);
  probe.position.copy(pos); probe.quaternion.slerp(q, 1 - Math.exp(-13 * dt)); probeBody.rotation.set(tiltP, 0, bank);
}
function collide() {
  const v = vel.length(); rake();
  for (const r of rocks) { if (r.gone || !sweep(old, pos, r.p, r.r + 9)) continue;
    if (tnt(v) > (r.r / 100) ** 2 * .3) { r.gone = true; r.im.setMatrixAt(r.i, new THREE.Matrix4().makeScale(0, 0, 0)); r.im.instanceMatrix.needsUpdate = true; gain('matter', Math.max(1, Math.round(r.r / 60))); burst(r.p, 50, 1100, r.r * .5, 1.4, [.9, .7, .5]); flash(r.p, r.r * 5, .3, 0xffe2b8); sfx.ram(.7); vel.multiplyScalar(.93); shake = Math.min(1, shake + .4); hurt(r.r / 130, true); continue; }
    nrm.copy(old).sub(r.p).normalize(); pos.copy(r.p).addScaledVector(nrm, r.r + 12); const s = vel.dot(nrm); if (s < 0) { vel.addScaledVector(nrm, -1.4 * s); if (s < -250) { hurt(clamp(-s / 220, 4, 26)); burst(pos, 14, 220, 14, .5, [2, 1.6, 1]); } } }
  for (const c of clouds) if (c.life > .6 && c.age > 1.5 && sweep(old, pos, c.p, c.r)) { const dt = old.distanceTo(pos) / Math.max(v, 1); hurt((v / 1000) ** 2 * dt * 1.5, true); burst(pos, 2, 300, 22, .4, [3, 1.8, .8]); shake = Math.max(shake, .3); if (msgT <= 0) say('Debris. Slow down or pulse.', 1.2); }
  if (shieldUp() && old.length() >= T.shieldR && sweep(old, pos, station.position, T.shieldR)) {
    nrm.copy(old).normalize(); shieldM.uniforms.hp.value.copy(nrm); shieldM.uniforms.hit.value = 1;
    if (boosting && v > breachV()) { breachT = T.breachTime * (feedsUp() > 1 ? 1 : 2); hurt(16); see('over', .3); flash(pos, 5200, .9, 0xff8a60, true); sfx.drop(); sfx.ram(1.4); shake = 1; vel.multiplyScalar(.9); radT = 0; radio('breach', 1); say(`Shield breached for ${Math.round(breachT)} seconds`, 2.6); setStage(2); objective(); }
    else { pos.copy(nrm).multiplyScalar(T.shieldR + 8); const s = vel.dot(nrm); if (s < 0) vel.addScaledVector(nrm, -1.5 * s); if (s < -250) hurt(5); say(`Shield holds at ${Math.round(v).toLocaleString('en-US')} m/s. It breaks at ${breachV().toLocaleString('en-US')} in overdrive.`, 2.6); }
  }
  for (const x of ships) if (x.alive && sweep(old, pos, x.p, x.flag ? 210 : 120)) { if (v > T.pierce) { slay(x, a1.copy(vel).normalize().clone(), .4); vel.multiplyScalar(.96); } else { nrm.copy(old).sub(x.p).normalize(); pos.copy(x.p).addScaledVector(nrm, 230); vel.reflect(nrm).multiplyScalar(.3); } }
  for (const t of targets()) { if (t.imp > 0 || t.type === 'turret' && !open()) continue; const at = touchT(t, old, pos, t.type === 'drone' ? 25 : 10); if (at) impact(t, at); if (outro) break; }
}

// ---------- Network fire control: guns are fast, turning them is not ----------
const canTrack = (p, lim) => { a1.copy(pos).sub(p); const d2 = a1.lengthSq(); return a2.crossVectors(vel, a1).length() / d2 < lim; };
function predict(from, out) { // first order: straight on. Pattern fire adds your current turn.
  let t = from.distanceTo(pos) / T.slug; for (let i = 0; i < 3; i++) { out.copy(pos).addScaledVector(vel, t); if (act.strafe) out.addScaledVector(accV, .4 * t * t); t = Math.min(3, from.distanceTo(out) / T.slug); } return out;
}
let lines = 0;
function aimLine(from, k) { if (lines >= LN) return; predict(from, a3); from.toArray(aimP, lines * 6); a3.sub(from).multiplyScalar(k).add(from).toArray(aimP, lines * 6 + 3); lines++; }
function slug(from, dmg, spread, fx, loud = true) { predict(from, a3); a1.copy(a3).sub(from).normalize(); a2.randomDirection().multiplyScalar(spread); a1.add(a2).normalize(); foe.add(from, a1.clone().multiplyScalar(T.slug), dmg * (1 + (S.sector - 1) * .08), fx); if (loud) sfx.foe(clamp(1500 / (pos.distanceTo(from) + 400), .1, 1)); }
// One gun's cycle: charge while tracking, lose the solution if you cross too fast, else fire a burst
function gun(t, dt, lim, from, dmg, n, spread) {
  if (t.chg > 0) { const ok = canTrack(from, lim * eyes()); if (!ok) { t.chg = 0; broken++; radio('miss', 45); return; } tracking++; t.chg -= dt; aimLine(from, 1 - t.chg / .8); if (t.chg <= 0) { t.burst = n; t.bt = 0; } }
  if (t.burst > 0 && (t.bt -= dt) <= 0) { t.burst--; t.bt = .13; slug(from, dmg, spread); }
}
function enemies(dt) {
  lines = 0; tracking = 0; if (outro || cine) { aimG.setDrawRange(0, 0); lanceB.visible = false; } const slowGun = act.strafe ? 1.45 : 1; moveWings(dt); fleet(dt); if (stage > 3 || cine) { for (const l of loose) { l.o.position.addScaledVector(l.v, dt); l.o.rotation.x += l.w.x * dt; } lanceB.visible = shield.visible = false; aimG.setDrawRange(0, 0); radT -= dt; if (radT <= 0) $('rad').style.opacity = 0; return; }
  for (const s of squads) {
    if (!s.guard.alive) { const g = goal(); if (g) { s.guard = g; s.hold = 2100; } }
    const g = s.guard.obj.position; a1.copy(pos).sub(g); const far = a1.length(); a1.normalize(); if (act.vector && appr.lengthSq() > .05 && s.hold < 6000) a1.copy(appr).normalize();
    s.slot.copy(g).addScaledVector(a1, Math.min(s.hold, Math.max(1500, far))); s.dir = a1.clone(); s.x = V().crossVectors(a1, Math.abs(a1.y) > .9 ? V(1, 0, 0) : V(0, 1, 0)).normalize(); s.y = V().crossVectors(s.x, a1);
  }
  const ready = [];
  for (const d of drones) {
    if (!d.alive || d.wing) continue; const o = d.obj.position, s = d.squad; d.imp -= dt; if (d.stun > 0) d.stun -= dt; const gap = act.vector ? 260 : 360;
    a2.copy(s.slot).addScaledVector(s.x, ((d.i % 2) * 2 - 1) * gap * (.5 + (d.i >> 1))).addScaledVector(s.y, (d.i >> 1) * gap * .6 - gap * .3).addScaledVector(s.dir, -(d.i >> 1) * 200).sub(o);
    const l = a2.length(); a2.multiplyScalar(Math.min(T.droneSpeed, l * .35) / Math.max(l, 1)).sub(d.vel); const dv = a2.length(), mx = T.droneAccel * dt * (d.stun > 0 ? .2 : 1); if (dv > mx) a2.multiplyScalar(mx / dv); d.vel.add(a2); o.addScaledVector(d.vel, dt);
    for (const k of rocks) if (!k.gone && o.distanceTo(k.p) < k.r + 90) { a3.copy(o).sub(k.p).normalize(); o.copy(k.p).addScaledVector(a3, k.r + 90); }
    if (shieldUp() && o.length() < T.shieldR + 120 && !s.fromDock) { a3.copy(o).normalize(); o.addScaledVector(a3, dt * 300); }
    const dist = o.distanceTo(pos); if (dist < 12000) { a3.copy(pos).sub(o).normalize(); dq.setFromUnitVectors(tv.set(0, 0, 1), a3); d.obj.quaternion.slerp(dq, Math.min(1, dt * 1.4)); }
    if (stage && !outro) { gun(d, dt, T.track.drone, o, T.droneHit, 2, .0035); if (dist < T.reach && d.chg <= 0 && !d.burst && !(d.stun > 0)) ready.push([dist, d]); }
  }
  volleyT -= dt; if (volleyT <= 0 && ready.length && !outro) { ready.filter(([, d]) => canTrack(d.obj.position, T.track.drone)).sort((a, b) => a[0] - b[0]).slice(0, 3 + Math.min(S.sector, 4)).forEach(([, d], i) => { d.chg = .8 + i * .07; }); volleyT = 3 * slowGun; if (vel.length() > 5000) radio('fast'); }
  for (const n of nodes) { n.spin.rotation.y += dt * .25; if (!n.alive) continue; n.imp -= dt; n.cd -= dt; n.gl.scale.setScalar(420 + (n.chg > 0 ? (1 - n.chg / .8) * 260 : 0)); if (!stage || outro) continue; gun(n, dt, T.track.node, n.obj.position, T.nodeHit, 3, .003); if (n.cd <= 0) { if (n.obj.position.distanceTo(pos) < T.reach && canTrack(n.obj.position, T.track.node)) n.chg = .8; n.cd = 3 * slowGun; } }
  stRing.rotation.y += dt * .035; const rs = open() && stage > 1;
  turrets.forEach((t, i) => { const a = t.a - stRing.rotation.y; t.obj.position.set(Math.cos(a) * 372 * STR, 60 * STR, Math.sin(a) * 372 * STR); if (!t.alive) return; t.imp -= dt; t.head.lookAt(pos); t.cd -= dt; if (!rs || outro) return; gun(t, dt, T.track.turret, t.obj.position, T.turretHit, 3, .004); if (t.cd <= 0) { if (t.obj.position.distanceTo(pos) < 9000 && canTrack(t.obj.position, T.track.turret)) t.chg = .8; t.cd = (2.6 + i * .15) * slowGun * (roleUp('power') ? 1 : 1.9); } });
  for (const f of frigates) { if (!f.alive) continue; f.imp -= dt; const g = goal(); if (!g) continue; const o = f.obj.position; a1.copy(g.obj.position).sub(o); a2.copy(pos).sub(o); const near = a1.length() < 4200; a1.normalize().multiplyScalar(near ? T.frigateSpeed * .3 : T.frigateSpeed).sub(f.vel); if (a1.length() > 25 * dt) a1.setLength(25 * dt); f.vel.add(a1); o.addScaledVector(f.vel, dt); a2.normalize(); a2.y *= .4; a2.normalize(); dq.setFromUnitVectors(tv.set(0, 0, 1), a2); f.obj.quaternion.slerp(dq, dt * .12);
    f.cd -= dt; if (f.cd <= 0 && !outro) { f.cd = 11 * slowGun; if ((f.launch = (f.launch || 0) + 1) % 3 === 0) raise(o.clone(), 0); if (o.distanceTo(pos) < 16000) { for (let i = 0; i < 4 && missiles.length < 16; i++) missiles.push({ p: o.clone().add(V(i % 2 ? 60 : -60, 90, 0)), v: V(rnd(-1, 1), 1.4, rnd(-1, 1)).normalize().multiplyScalar(500), life: T.missileLife + i * .3, age: -i * .25 }); say('Missiles', 1.4); sfx.miss(); } } }
  // Missiles: faster than your cruise, slower than overdrive, and they turn badly
  for (let i = missiles.length - 1; i >= 0; i--) { const m = missiles[i]; m.age += dt; m.life -= dt; const o = m.p.clone(); if (m.age > .5) { predict(m.p, a3); a1.copy(m.p.distanceTo(pos) < 1500 ? pos : a3).sub(m.p).normalize(); a2.copy(m.v).normalize(); const an = a2.angleTo(a1); if (an > 0) a2.lerp(a1, Math.min(1, T.missileTurn * dt / an)).normalize(); m.v.copy(a2).multiplyScalar(Math.min(T.missile, m.v.length() + 1400 * dt)); } m.p.addScaledVector(m.v, dt); if (Math.random() < dt * 40) burst(m.p, 1, 20, 26, .7, [1.6, 1, .6]);
    let gone = m.life <= 0; if (!gone && !outro && sweep(o, m.p, pos, 55)) { hurt(T.missileHit); gone = true; } if (!gone) for (const r of rocks) if (!r.gone && sweep(o, m.p, r.p, r.r)) { gone = true; break; } if (gone) { boom(m.p, .7); missiles.splice(i, 1); } }
  // The lance: a beam cannot be dodged after it fires, so break its aim or put a rock in between
  if (stage > 1 && !outro && stationE.alive && (roleUp('power') || lance > 0)) { const LT = 3.2; lanceT -= dt; const cover = () => rocks.some(r => !r.gone && sweep(TOP, pos, r.p, r.r));
    if (lance <= 0 && lanceT <= 0) { if (pos.length() < 17000 && pos.length() > 3200) { lance = LT; radio('lance', 60); say('Lance charging. Cross its aim or take cover.', 2.6); sfx.charge(); } lanceT = 17 * slowGun; }
    if (lance > 0) { lance -= dt; tracking++; if (lance <= 0) { lanceF = .35; const miss = !canTrack(TOP, T.track.lance), cov = cover(); if (miss || cov) { broken++; say(cov ? 'The rock took it' : 'Lance missed', 1.6); a1.copy(pos).addScaledVector(vel, cov ? 0 : -.25); } else { hurt(T.lanceHit); a1.copy(pos); } lanceB.userData.at = a1.clone(); sfx.lance(); } } }
  lanceF -= dt; lanceB.visible = !outro && (lance > 0 || lanceF > 0); if (lanceB.visible) { a1.copy(lanceF > 0 ? lanceB.userData.at : pos); if (lance > 0) a1.addScaledVector(up, -45); a2.copy(a1).sub(TOP); const L = a2.length() + (lanceF > 0 ? 9000 : 0); a2.normalize(); const w = lanceF > 0 ? 26 * lanceF / .35 : 1.1; lanceB.scale.set(w, L, w); lanceB.position.copy(TOP).addScaledVector(a2, L / 2); lanceB.quaternion.setFromUnitVectors(tv.set(0, 1, 0), a2); lanceB.material.opacity = lanceF > 0 ? .9 : .35; }
  aimG.setDrawRange(0, lines * 2); aimG.attributes.position.needsUpdate = true;
  press = Math.min(T.pressMax, press + T.press * (.85 + .15 * S.sector) * dt); // however many fire, only so much gets through
  calmT += dt; if (closing && msgT <= 0 && !outro) say('A sphere is closing on you. Strike out of it.', 1.6); if (field && !outro) { radio('held', 40); if (energy < 30 || flat) contain += field * T.containField * dt; else energy = Math.max(0, energy - field * 3 * dt); if (contain >= 100) hurt(.6, true); } else if (calmT > 1.2 && !outro) contain = Math.max(0, contain - T.release * dt);
  stationE.imp -= dt; if (breachT > 0) { breachT -= dt; if (breachT <= 0 && feedsUp()) say('Shield restored', 1.8); }
  const u = shieldM.uniforms; u.t.value += dt; u.hit.value *= Math.exp(-1.8 * dt); u.a.value = clamp(u.a.value + (shieldUp() ? dt : -dt * 1.4), 0, 1); shield.visible = u.a.value > 0;
  if (stationE.alive && stationE.hp < stationE.max * .8 && (burnT -= dt) <= 0) { burnT = .05 + .2 * stationE.hp / stationE.max; const a = rnd(0, 6.28); burst(a1.set(Math.cos(a) * rnd(500, 1900), rnd(-500, 500), Math.sin(a) * rnd(500, 1900)), 1, 90, 260, 2.2, [2, .8, .3]); }
  for (const c of clouds) { if (c.life <= 0) { c.g.visible = false; continue; } c.life -= dt; c.age += dt; c.g.scale.setScalar(c.r * Math.min(1, .15 + c.age / 1.5)); c.g.children[0].material.opacity = Math.min(.9, c.life); c.g.rotation.y += dt * .05; }
  for (const l of loose) { l.o.position.addScaledVector(l.v, dt); l.o.rotation.x += l.w.x * dt; l.o.rotation.z += l.w.z * dt; }
  pulseT -= dt; radT -= dt; if (radT <= 0) $('rad').style.opacity = 0;
}
function drawFleet() {
  let n = 0; const m = new THREE.Matrix4(), s = V(); droneW.visible = false;
  for (const d of drones) { if (!d.alive) continue; const z = d.wing ? 2.3 : 1.25; m.compose(d.obj.position, d.obj.quaternion, s.setScalar(z)); droneI.setMatrixAt(n, m); plateI.setMatrixAt(n, m); engI.setMatrixAt(n, m); eyeI.setMatrixAt(n, m.compose(d.obj.position, d.obj.quaternion, s.setScalar(z + (d.chg > 0 ? (1 - d.chg / .8) * 1.6 : 0)))); n++; if (d === sel && d.det === 3) { droneW.visible = true; droneW.position.copy(d.obj.position); droneW.quaternion.copy(d.obj.quaternion); droneW.scale.setScalar(1.27); } }
  for (const i of [droneI, eyeI, engI]) { i.count = n; i.instanceMatrix.needsUpdate = true; } plateI.count = act.impact ? n : 0; plateI.instanceMatrix.needsUpdate = true;
  missiles.forEach((x, i) => { dq.setFromUnitVectors(tv.set(0, 0, 1), a1.copy(x.v).normalize()); missI.setMatrixAt(i, m.compose(x.p, dq, s.setScalar(1.4))); }); missI.count = missiles.length; missI.instanceMatrix.needsUpdate = true;
}
function bolts(dt) {
  const ts = targets(), sh = shieldUp();
  for (const L of [mine, foe]) for (let i = L.live.length - 1; i >= 0; i--) {
    const b = L.live[i]; b.o.copy(b.p); b.p.addScaledVector(b.v, dt); b.life -= dt; let gone = b.life <= 0;
    if (!gone && L === mine) for (let k = missiles.length - 1; k >= 0; k--) if (sweep(b.o, b.p, missiles[k].p, 70)) { missiles[k].life = 0; gone = true; hits++; hitA = 1; break; }
    if (!gone && L === mine) {
      if (sh && b.o.length() > T.shieldR && sweep(b.o, b.p, station.position, T.shieldR)) { gone = true; shieldM.uniforms.hp.value.copy(a2).normalize(); shieldM.uniforms.hit.value = .5; }
      if (!gone) for (const t of ts) if (t.alive) { const at = touchT(t, b.o, b.p, t.type === 'drone' ? 12 : 0); if (at) { hits++; hitA = 1; sfx.hit(); applyDamage(t, { amount: b.dmg, type: 'bolt', point: at.clone() }); gone = true; break; } } }
    if (b.fx) { if (gone) L.live.splice(i, 1); continue; }
    if (!gone && L === mine) for (const w of wings) { if (!w.n || b.p.distanceTo(w.g.position) > 3200) continue; toWing(w, b.o, b.p); for (let k = 0; k < WM; k++) if (w.up[k] && sweep(l0, l1, w.off[k], 95)) { loseMember(w, k, true); hits++; hitA = 1; gone = true; break; } if (gone) break; }
    if (!gone && L === foe && b.mine) for (const d of drones) if (d.alive && sweep(b.o, b.p, d.obj.position, 90)) { applyDamage(d, { amount: .3, type: 'impact', point: b.p.clone() }); gone = true; break; }
    if (!gone && L === foe && !b.mine && !outro) { a4.copy(b.o).addScaledVector(vel, dt); if (sweep(a4, b.p, pos, 20)) { hurt(b.dmg); gone = true; } } // in the probe's frame, so fast passes count
    if (!gone) for (const r of rocks) if (!r.gone && sweep(b.o, b.p, r.p, r.r)) { burst(a2, 6, 160, 26, .6, [.9, .75, .6]); gone = true; break; }
    if (gone) L.live.splice(i, 1);
  }
  mine.draw(); foe.draw();
}

// ---------- Camera and HUD ----------
let fovK = 0; const SHOT = V(-1500, -500, 17500);
function view(dt, t) {
  if (state === 'intro') { // poster shot: probe large above the planet
    const p = H > W, s = Math.sin(t * .25) * .25; probe.visible = true; probe.position.set(p ? -.9 : 3.5, p ? 4.4 : 1.6, 0).add(SHOT); probe.quaternion.setFromEuler(eul.set(.12, .62 + s, .25)); flame.scale.setScalar(4.5);
    camera.position.set(p ? 1.2 : -4, p ? 2.2 : 2, p ? 17 : 13).add(SHOT); camera.rotation.set(p ? -.22 : -.12, p ? 0 : .02, 0); camera.fov = 58;
  } else {
    shake = Math.max(0, shake - dt * 1.7); hurtA = Math.max(0, hurtA - dt * 2); fovK += ((run || (boosting && !outro) ? 1 : focus ? -.35 : 0) - fovK) * Math.min(1, dt * 4);
    camera.position.copy(pos); if (opt.chase) camera.position.addScaledVector(fwd, -21 - fovK * 8).addScaledVector(up, 6.2); probe.visible = (opt.chase || wakeT > 0) && !(outro && !won); if (wakeT > 0) camera.position.addScaledVector(fwd, opt.chase ? 0 : -27).addScaledVector(up, opt.chase ? 0 : 3.4);
    camera.quaternion.copy(q); if (!calm) { const s = shake * shake * .014; camera.rotateX(rnd(-s, s)); camera.rotateY(rnd(-s, s)); camera.rotateZ(rnd(-s, s) - (opt.chase || run ? 0 : bank * -.12)); }
    camera.fov = (W < H ? 78 : 66) + (calm ? 0 : fovK * 20); if (cine === 'station') { a1.copy(pos).normalize(); camera.position.copy(a1).multiplyScalar(10500 - cineT * 300); camera.position.y += 2600; camera.lookAt(station.position); } // step back and watch it go
    flame.scale.setScalar((2.4 + Math.min(vel.length(), 5000) / 900 + (boosting ? 3 : 0)) * rnd(.9, 1.1));
  }
  if (cine === 'planet') { // the defining image: one droplet, one world
    const t = cineT; camera.position.set(0, 90000, 0); camera.rotation.set(-.02, 0, 0); camera.fov = W < H ? 74 : 50; planet.position.set(0, -4000, -118000); camera.quaternion.setFromEuler(eul.set(-.03, 0, 0));
    probe.visible = true; const x = W < H ? 21 : 46; probe.position.set(-x + t * x * .13, 90000 + (W < H ? 7 : 5) - t * .5, -90); probe.quaternion.setFromEuler(eul.set(.05, -1.25, 0)); probeBody.rotation.set(0, 0, 0); vel.set(0, 0, 0); }
  camera.updateProjectionMatrix(); camera.updateMatrixWorld(); sky.position.copy(camera.position); globe.rotation.y += dt * .004;
  dustM.uniforms.o.value.copy(camera.position); dustM.uniforms.v.value.copy(vel).clampLength(0, 9000); dustM.uniforms.a.value = state === 'intro' ? 0 : clamp(vel.length() / 2200, 0, 1); pm.uniforms.h.value = H * pr / Math.tan(camera.fov * Math.PI / 360) / 2;
  if (humG) { humG.gain.value = opt.snd && state === 'play' ? .006 + Math.min(vel.length(), 9000) / 300000 : 0; hum.frequency.value = 42 + Math.min(vel.length(), 9000) / 45; }
}
const marks = []; let hudT = 0;
function mark(i) { while (marks.length <= i) { const e = document.createElement('div'); e.className = 'mk'; e.innerHTML = '<b></b><u></u><span></span>'; $('marks').appendChild(e); const [b, u, t] = e.children; marks.push({ e, b, u, t }); } return marks[i]; }
const scr = { x: 0, y: 0, z: 0 };
function project(p) { a1.copy(p).applyMatrix4(camera.matrixWorldInverse); const k = H / 2 / Math.tan(camera.fov * Math.PI / 360); scr.z = -a1.z; scr.k = k; scr.x = a1.x / scr.z * k; scr.y = -a1.y / scr.z * k; return scr.z > 1 && Math.abs(scr.x) < W / 2 - 14 && Math.abs(scr.y) < H / 2 - 14; }
const km = d => d < 1000 ? Math.round(d / 10) * 10 + ' m' : (d / 1000).toFixed(1) + ' km';
function info(t) { const d = km(t.obj.position.distanceTo(pos)); return t.hp < t.max ? `${t.name}, ${d}\n${Math.ceil(Math.max(0, t.hp / t.max) * 100)}% intact${flagsUp() ? `, hardened by ${flagsUp()} flagships` : ''}` : `${t.name}, ${d}${flagsUp() ? `\nHardened by ${flagsUp()} flagships` : ''}`; }
function hud(dt) {
  let i = 0; const slow = (hudT -= dt) <= 0; if (slow) hudT = .1; let known = stage ? wings.reduce((a, w) => a + w.n, 0) : 0, unk = stage ? 0 : 1;
  known += lineUp.reduce((a, L) => a + L.n, 0); const flags = lineUp.filter(L => L.n && L.lead?.alive && L.turned <= 0).map(L => ({ type: 'flag', name: 'Flagship', det: 2, wing: 1, size: 420, vel: L.v, obj: { position: L.lead.p } }));
  if (stage < 4 && !run && !(wakeT > 0)) for (const t of [...flags, ...targets()]) {
    const far = t.obj.position.distanceTo(pos); if (t.type === 'drone' && (!t.wing || t.wing.turned > 0 || far > 12000)) continue; if (t.type === 'turret' && (!open() || far > 9000)) continue; if (t.type !== 'flag' && t.type !== 'drone' && !decoded && stage < 2) continue;
    const m = mark(i++), on = project(t.obj.position), foc = on && (t.type === 'node' || t === stationE) && Math.hypot(scr.x, scr.y) < 70 && !focus; m.e.style.display = ''; m.e.className = 'mk d' + t.det + (foc ? ' foc' : '') + (t.wing ? ' cmd' : '');
    m.u.hidden = on || !(t.type === 'node' || (t === stationE && open())); m.b.hidden = !on; m.t.hidden = !foc;
    if (on) { const s = t.det < 2 ? 12 : Math.min(clamp(t.size / scr.z * scr.k * 2.3, 20, 240), W * .6); m.e.style.transform = `translate(${W / 2 + scr.x}px,${H / 2 + scr.y}px)`; m.b.style.width = m.b.style.height = s + 'px'; if (foc) { m.t.style.top = s / 2 + 8 + 'px'; if (slow || !m.t.textContent) m.t.textContent = info(t); } }
    else { const an = Math.atan2(-a1.y, a1.x); m.e.style.transform = `translate(${W / 2 + Math.cos(an) * W * .4}px,${H / 2 + Math.sin(an) * H * .29}px) rotate(${an}rad)`; }
  }
  for (; i < marks.length; i++) marks[i].e.style.display = 'none';
  const sp = vel.length(); let vis = sp > 40; if (vis) { a2.copy(vel).multiplyScalar(5000 / sp).add(camera.position); vis = project(a2); } $('pro').hidden = !vis; if (vis) $('pro').style.transform = `translate(${W / 2 + scr.x}px,${H / 2 + scr.y}px)`;
  $('ret').hidden = $('marks').hidden = !!cine; $('ret').className = ''; hitA = Math.max(0, hitA - dt * 6); $('hit').style.opacity = hitA; $('hurt').style.opacity = Math.max(hurtA * .5, contain / 130);
  $('enB').style.transform = `scaleX(${energy / Emax()})`; $('enB').style.background = flat ? 'var(--red)' : ''; $('hullB').style.transform = `scaleX(${contain / 100})`; $('hullW').hidden = contain < 1; $('hud').classList.toggle('still', wakeT > 0); $('pulse').classList.toggle('low', energy < T.pulseCost); $('fire').classList.toggle('low', energy < T.strikeCost || flat);
  if (slow) { $('hullT').textContent = Math.ceil(contain) + '%'; $('enT').textContent = Math.round(energy); $('spd').textContent = Math.round(sp).toLocaleString('en-US') + ' m/s'; $('mode').textContent = run ? 'Strike' : focus ? 'Thinking' : mode; $('sens').textContent = field ? 'Held in a containment field' : breachT > 0 && feedsUp() ? `Breach closes in ${Math.ceil(breachT)} s` : tracking ? `${tracking} ${tracking > 1 ? 'guns' : 'gun'} tracking you` : known ? `${known} contacts${unk ? `, ${unk} unknown` : ''}` : `${unk} unknown signals`; $('sens').className = 'ln' + (tracking ? ' hot' : ''); $('cnt').textContent = Object.keys(act).map(k => COUNTERS[k].name).join(', '); }
  if (msgT > 0 && (msgT -= dt) <= 0) $('msg').style.opacity = 0;
}

// ---------- Loop: long frames are split into equal substeps, so physics match at any frame rate ----------
function step(dt) {
  clockT += dt;
  if (state === 'play') {
    if (wakeT > 0) wakeT -= dt; let g = outro || cine ? dt * .45 : focus ? dt * T.crawl : wakeT > 0 ? dt * .5 : dt; if (slowT > 0) { slowT -= dt; g *= .15; } if (!outro && !cine) time += focus ? 0 : dt; if (focus) think(dt); if (!focus && !cine) burn(dt); else if (cine === 'station') burn(dt);
    if (cine === 'planet') endWorld(dt);
    else {
      const n = Math.max(1, Math.ceil(g * 65)), h = g / n, free = !outro && !cine;
      for (let i = 0; i < n; i++) { fireCD -= h; if (!cine && !(outro && !won)) { if (run) stepRun(h); else if (focus) { old.copy(pos); pos.addScaledVector(vel, h); } else fly(h); } if (cine === 'planet') break; enemies(h); bolts(h); if (state !== 'play') break; }
      drawFleet(); if (free) { sense(dt); network(dt); flow(dt); }
      if (cine === 'station') { // the station goes, then the way down is open
        cineT -= dt; if (Math.random() < dt * 9) boom(a3.randomDirection().multiplyScalar(1500).clone(), rnd(3, 7));
        if (cineT < 2.4 && station.visible) { station.visible = false; turrets.forEach(t => { t.alive = t.obj.visible = false; }); boom(station.position, 18); flash(station.position, 22000, 2, 0xffc79a, true); flash(station.position, 26000, .8, 0xffffff); shake = .8; }
        if (cineT <= 0) { cine = ''; lance = lanceF = 0; setStage(4); if (pos.length() < 4500) pos.setLength(4500); vel.set(0, 0, 0); q.setFromUnitVectors(tv.set(0, 0, -1), a1.set(.35, .2, -1).normalize()); say('The world is open', 3.5); radT = 0; radio('world'); } }
      if (outro) outro -= dt; }
  }
  if (state !== 'pause') { const pd = focus ? dt * T.crawl : dt; stepParticles(pd); for (const f of flashes) { if (f.l <= 0) { f.s.visible = false; continue; } f.l -= pd; const k = Math.max(0, f.l / f.m); f.s.material.opacity = k; f.s.scale.setScalar(f.z * (f.ring ? 1.15 - k : .5 + k * .5)); } }
  if (state !== 'pause') view(dt, clockT); if (state === 'play') { hud(dt); if (outro < 0) finish(); }
}
// Drops resolution when the phone cannot hold the frame rate, raises it again when it can
let last = performance.now(), acc = 0, cnt = 0, good = 0;
function tune(ms) { acc += ms; if (++cnt < 50) return; const m = acc / cnt; acc = cnt = 0; const o = pr; if (m > 22 && pr > .8) { pr = Math.max(.8, pr * .85); good = -6; } else if (m < 17.5 && pr < maxPR && ++good > 4) { pr = Math.min(maxPR, pr * 1.1); good = 0; } if (o !== pr) { renderer.setPixelRatio(pr); renderer.setSize(W, H, false); } }
function frame(now) { if (!nv.auto) return; requestAnimationFrame(frame); const ms = now - last; last = now; if (ms > 0 && ms < 200 && state === 'play') tune(ms); if (state === 'pause') return; step(clamp(ms / 1000, 0, .05)); renderer.render(scene, camera); }
const nv = window.game = { auto: true, T, step, render: () => renderer.render(scene, camera), get s() { return { state, stage, energy, time, shots, hits, kills, rams, topHit, topV, broken, nodes: nodesUp(), boss: stationE.hp, frig: frigates.filter(f => f.alive).length, breachT, mode, lance, tracking, sel: sel?.type, det: sel?.det, mem: { ...mem }, act: Object.keys(act), used, budget, pos: pos.toArray(), v: vel.length(), q: q.toArray(), res: S.res, up: S.up, sector: S.sector, won, taken, slain, bestChain, focus, run: !!run, wakeT, decoded, dooms: doom.length, contain, field, dive, cine, raked, craft: wings.reduce((a, w) => a + w.n, 0), msg: $('msg').textContent, calls: renderer.info.render.calls, tris: renderer.info.render.triangles }; },
  aim(p) { const m = new THREE.Matrix4().lookAt(pos, p, V(0, 1, 0)); q.setFromRotationMatrix(m); want.x = want.y = 0; }, nodes, drones, frigates, turrets, clouds, ships, lineUp, hold, letGo, reach, get chain() { return chain; }, station: stationE, open, wings, pdir: PDIR };

$('keys').innerHTML = (touch ? [['Hold Strike', 'time stops, and you think'], ['Sweep', 'each ship you cross joins the line'], ['Let go', 'you are already behind them'], ['Left thumb', 'drift, right thumb looks']] : [['Hold click', 'time stops, and you think'], ['Sweep', 'each ship you cross joins the line'], ['Let go', 'you are already behind them'], ['WASD, R', 'drift, gravity pulse']]).map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('');
homeStick(); layout(); setup(); renderer.compile(scene, camera); $('start').disabled = false; $('start').textContent = S.cleared || S.sector > 1 ? `Continue, world ${S.sector}` : 'Launch probe';
requestAnimationFrame(frame);
}
if (!window.THREE) fail('The 3D library did not load. Check the connection and reload.');
else try { boot(); } catch (e) { console.error(e); fail('This browser could not start WebGL. Try another browser, or turn off low power mode.'); }
}
