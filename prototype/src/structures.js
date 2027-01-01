// Megastructures and capital ships: orbital ring, shield anchors, command relays, the Citadel, wardens, carriers, core taps.
// Every entity is one merged mesh. Its parts ("chunks") are moved in the vertex shader, so breaking up costs no extra draw calls.
import * as THREE from 'three';
import { WORLD, LAYOUT, COL } from './config.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const TAU = Math.PI * 2, CH = 16;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, k) => a + (b - a) * k;
let seed = 7; // deterministic, so the world looks the same every time
const R = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const rnd = (a, b) => a + R() * (b - a), pick = a => a[Math.floor(R() * a.length)];

// ---------- Textures ----------
function dataTex(n, fn, srgb) {
  const d = new Uint8Array(n * n * 4); fn(d, n);
  const t = new THREE.DataTexture(d, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t;
}
// Windows: rows of lit cells, whole dark decks, the odd bright strip
const windowTex = () => dataTex(256, (d, n) => {
  for (let y = 0; y < 32; y++) {
    const lit = R() < .28 ? .03 : rnd(.12, .6), strip = R() < .07; let run = 0, on = false;
    for (let x = 0; x < 42; x++) {
      if (--run <= 0) { on = R() < lit; run = 1 + Math.floor(R() * 5); }
      if (!on && !strip) continue;
      const c = pick([[255, 190, 110], [255, 214, 150], [255, 170, 90], [205, 226, 255]]), k = strip ? .8 : rnd(.35, 1);
      for (let j = 0; j < 3; j++) for (let i = 0; i < (strip ? 6 : 3); i++) { const p = ((y * 8 + 3 + j) * n + x * 6 + 1 + i) * 4; for (let q = 0; q < 3; q++) d[p + q] = c[q] * k; }
    }
  }
}, true);
// Plating: r = tone, g = seam, b = roughness, a = noise that drives burn patterns
const plateTex = () => dataTex(256, (d, n) => {
  for (let i = 0; i < n * n; i++) d[i * 4] = 150, d[i * 4 + 2] = 150;
  for (let k = 0; k < 420; k++) {
    const w = 4 << Math.floor(R() * 4), h = 4 << Math.floor(R() * 3), x0 = Math.floor(R() * n / 4) * 4, y0 = Math.floor(R() * n / 4) * 4, t = rnd(118, 178), r = rnd(80, 220);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const p = (((y0 + y) % n) * n + (x0 + x) % n) * 4; d[p] = t; d[p + 1] = x === 0 || y === 0 ? 255 : 0; d[p + 2] = r; }
  }
  const G = 32, g = Array.from({ length: G * G }, R), at = (x, y, f) => { x *= f; y *= f; const m = Math.min(G, f), a = Math.floor(x), b = Math.floor(y), s = x - a, t = y - b, q = (i, j) => g[((b + j) % m) * G + (a + i) % m]; return lerp(lerp(q(0, 0), q(1, 0), s), lerp(q(0, 1), q(1, 1), s), t); };
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) d[(y * n + x) * 4 + 3] = 255 * (at(x / n, y / n, 8) * .5 + at(x / n, y / n, 16) * .3 + at(x / n, y / n, 32) * .2);
});

// ---------- Geometry kit ----------
// aux = (chunk, glow strength, glow kind, material). kind 0 steady, 1 follows `charge`, 2 blinks, 3 engine, 4 running landing light
// material 0 plating, 1 pale ceramic, 2 bare bronze, 3 ribbed radiator
const BP = [], BN = [], BU = []; // unit box: 24 vertices
for (const [n, u, v] of [[[1, 0, 0], [0, 0, -1], [0, 1, 0]], [[-1, 0, 0], [0, 0, 1], [0, 1, 0]], [[0, 1, 0], [1, 0, 0], [0, 0, -1]], [[0, -1, 0], [1, 0, 0], [0, 0, 1]], [[0, 0, 1], [1, 0, 0], [0, 1, 0]], [[0, 0, -1], [-1, 0, 0], [0, 1, 0]]])
  for (const [a, b] of [[-.5, -.5], [.5, -.5], [.5, .5], [-.5, .5]]) { BP.push([0, 1, 2].map(i => n[i] * .5 + u[i] * a + v[i] * b)); BN.push(n); BU.push([u, v, a, b]); }
const c0 = new THREE.Color(), v0 = V(), n0 = V(), e0 = new THREE.Euler(), m0 = new THREE.Matrix4(), q0 = new THREE.Quaternion(), s1 = V(1, 1, 1);
const TONES = [0x8b9296, COL.hullMid, COL.hullMid, 0x5c646a, 0x50585e, 0x454d53, 0x6f6a62];
let DT = 1; // detail: 1 = close range, below .3 = distant version (no ambient occlusion, fewer sides, little cladding)
const DTN = n => Math.max(1, Math.round(n * DT));
class Kit {
  constructor() { this.p = []; this.n = []; this.c = []; this.u = []; this.a = []; this.i = []; this.w = []; this.wc = []; this.m = new THREE.Matrix4(); this.ch = 0; this.solids = []; }
  at(x, y, z, rx, ry, rz, fn) { const o = this.m.clone(); this.m.multiply(new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), s1)); fn(); this.m = o; return this; }
  _m(x, y, z, o) { return m0.compose(v0.set(x, y, z), q0.setFromEuler(e0.set(o.rx || 0, o.ry || 0, o.rz || 0)), s1).premultiply(this.m); }
  _tint(o) { const k = R(); this.mt = o.mat ?? (o.glow || o.solid ? 0 : k < .1 ? 1 : k < .17 ? 2 : k < .25 ? 3 : 0); c0.set(o.col ?? pick(TONES)); if (!o.glow) c0.multiplyScalar(o.tone ?? rnd(.78, 1.1)); return c0; }
  _v(x, y, z, nx, ny, nz, u, v, m, c, o) {
    v0.set(x, y, z).applyMatrix4(m); n0.set(nx, ny, nz).transformDirection(m);
    this.p.push(v0.x, v0.y, v0.z); this.n.push(n0.x, n0.y, n0.z); this.c.push(c.r, c.g, c.b); this.u.push(u, v); this.a.push(o.ch ?? this.ch, o.glow || 0, o.kind || 0, this.mt);
  }
  _line(m, o, ...pts) { for (const p of pts) { v0.set(...p).applyMatrix4(m); this.w.push(v0.x, v0.y, v0.z); this.wc.push(o.ch ?? this.ch); } }
  // o: col, tone, glow, kind, ch, rx, ry, rz, solid, wire, taper (top scale)
  box(w, h, d, x = 0, y = 0, z = 0, o = {}) {
    const m = this._m(x, y, z, o), c = this._tint(o), b = this.p.length / 3, D = [w, h, d], tp = o.taper ?? 1, ou = rnd(0, 900), ov = Math.floor(R() * 40) * 7.5;
    if (o.solid && !o.plain && Math.min(w, h, d) > 50) this._hull(D, m, c, o, tp, ou, ov); else {
    for (let i = 0; i < 24; i++) {
      const p = BP[i], n = BN[i], [u, v, a, bb] = BU[i], k = p[1] > 0 ? tp : 1, ul = Math.abs(u[0]) * w + Math.abs(u[1]) * h + Math.abs(u[2]) * d, vl = Math.abs(v[0]) * w + Math.abs(v[1]) * h + Math.abs(v[2]) * d;
      this._v(p[0] * D[0] * k, p[1] * D[1], p[2] * D[2] * k, n[0], n[1], n[2], (a + .5) * ul + ou, (bb + .5) * vl + ov, m, c, o);
    }
    for (let f = 0; f < 6; f++) { const q = b + f * 4; this.i.push(q, q + 1, q + 2, q, q + 2, q + 3); } }
    if (o.wire) { const P = (i, j, k) => [i * w / 2 * (j > 0 ? tp : 1), j * h / 2, k * d / 2 * (j > 0 ? tp : 1)]; for (const s of [-1, 1]) for (const t of [-1, 1]) this._line(m, o, P(-1, s, t), P(1, s, t), P(s, -1, t), P(s, 1, t), P(s, t, -1), P(s, t, 1)); }
    if (o.solid) this.solids.push({ k: 'b', inv: m.clone().invert(), a: w / 2 * (1 + tp) / 2, b: h / 2, c: d / 2 * (1 + tp) / 2, ch: o.ch ?? this.ch });
    return this;
  }
  // Box with cut edges along its longest axis and drawn-in ends
  _hull(D, m, c, o, tp, ou, ov) {
    const L = D[1] >= D[0] && D[1] >= D[2] ? 1 : D[0] > D[2] ? 0 : 2, A = (L + 1) % 3, B = (L + 2) % 3, a = D[A] / 2, b = D[B] / 2, l = D[L] / 2, k = Math.min(a, b) * .3, e = o.open ? 0 : Math.min(k, l * .3);
    const S = [[a, -b + k], [a, b - k], [a - k, b], [-a + k, b], [-a, b - k], [-a, -b + k], [-a + k, -b], [a - k, -b]], P = V(), Q = [V(), V(), V(), V()], N = V(), T1 = V();
    const at = (i, t, sc, out) => { const s = S[i % 8]; P.setComponent(A, s[0] * sc).setComponent(B, s[1] * sc).setComponent(L, t); const y = tp === 1 ? 1 : lerp(1, tp, P.y / D[1] + .5); return out.set(P.x * y, P.y, P.z * y); };
    const quad = (u0, u1, v0, v1) => { N.copy(Q[1]).sub(Q[0]).cross(T1.copy(Q[3]).sub(Q[0])).normalize(); const q = this.p.length / 3; Q.forEach((p, j) => this._v(p.x, p.y, p.z, N.x, N.y, N.z, (j === 1 || j === 2 ? u1 : u0) + ou, (j > 1 ? v1 : v0) + ov, m, c, o)); this.i.push(q, q + 1, q + 2, q, q + 2, q + 3); };
    const se = 1 - e * .8 / Math.max(a, b), rows = e > 0 ? [[-l, se], [-l + e, 1], [l - e, 1], [l, se]] : [[-l, 1], [l, 1]]; let u = 0;
    for (let i = 0; i < 8; i++) { const s = S[i], n = S[(i + 1) % 8], w = Math.hypot(n[0] - s[0], n[1] - s[1]); for (let r = 0; r < rows.length - 1; r++) { at(i, rows[r][0], rows[r][1], Q[0]); at(i + 1, rows[r][0], rows[r][1], Q[1]); at(i + 1, rows[r + 1][0], rows[r + 1][1], Q[2]); at(i, rows[r + 1][0], rows[r + 1][1], Q[3]); quad(u, u + w, rows[r][0] + l, rows[r + 1][0] + l); } u += w; }
    if (!o.open) for (const t of [-1, 1]) { const q = this.p.length / 3; N.set(0, 0, 0).setComponent(L, t); for (let i = 0; i < 8; i++) { at(i, t * l, se, Q[0]); this._v(Q[0].x, Q[0].y, Q[0].z, N.x, N.y, N.z, S[i][0], S[i][1], m, c, o); } for (let i = 1; i < 7; i++) t > 0 ? this.i.push(q, q + i, q + i + 1) : this.i.push(q, q + i + 1, q + i); }
  }
  cyl(rt, rb, h, seg, x = 0, y = 0, z = 0, o = {}) {
    if (DT < .3) seg = Math.max(5, Math.round(seg * .55));
    const m = this._m(x, y, z, o), c = this._tint(o), b = this.p.length / 3, rr = Math.max(rt, rb), ny = (rb - rt) / h, ou = rnd(0, 900);
    for (let i = 0; i <= seg; i++) { const a = i / seg * TAU, s = Math.sin(a), k = Math.cos(a); for (const t of [0, 1]) this._v(s * (t ? rt : rb), (t - .5) * h, k * (t ? rt : rb), s, ny, k, i / seg * TAU * rr + ou, t * h, m, c, o); }
    for (let i = 0; i < seg; i++) { const q = b + i * 2; this.i.push(q, q + 2, q + 3, q, q + 3, q + 1); }
    if (!o.open) for (const t of [0, 1]) { const r = t ? rt : rb; if (r < 1) continue; const q = this.p.length / 3; for (let i = 0; i < seg; i++) { const a = i / seg * TAU; this._v(Math.sin(a) * r, (t - .5) * h, Math.cos(a) * r, 0, t ? 1 : -1, 0, Math.sin(a) * r, Math.cos(a) * r, m, c, o); } for (let i = 1; i < seg - 1; i++) t ? this.i.push(q, q + i, q + i + 1) : this.i.push(q, q + i + 1, q + i); }
    if (o.wire) for (let i = 0; i < seg; i += Math.max(1, Math.round(seg / 12))) { const j = i + Math.max(1, Math.round(seg / 12)), P = (e, t) => { const a = e / seg * TAU, r = t ? rt : rb; return [Math.sin(a) * r, (t - .5) * h, Math.cos(a) * r]; }; this._line(m, o, P(i, 0), P(j, 0), P(i, 1), P(j, 1), P(i, 0), P(i, 1)); }
    if (o.solid) this.solids.push({ k: 'c', inv: m.clone().invert(), a: rb, b: h / 2, c: rt, ch: o.ch ?? this.ch });
    return this;
  }
  // Torus around local Y with a boxy section (w radial, h axial)
  hoop(r, w, h, seg, x = 0, y = 0, z = 0, o = {}) {
    if (DT < .3) seg = Math.max(12, Math.round(seg * .5)); else if (DT < .7) seg = Math.max(16, Math.round(seg * .75));
    const m = this._m(x, y, z, o), c = this._tint(o).clone(), b = this.p.length / 3, S = [[-1, -1], [1, -1], [1, 1], [-1, 1]], N = [[0, -1], [1, 0], [0, 1], [-1, 0]], ou = rnd(0, 900);
    for (let i = 0; i <= seg; i++) { const a = i / seg * TAU, s = Math.sin(a), k = Math.cos(a); for (let f = 0; f < 4; f++) for (const e of [0, 1]) { const q = S[(f + e) % 4], rr = r + q[0] * w / 2, L = f % 2 ? h : w; this._v(s * rr, q[1] * h / 2, k * rr, s * N[f][0], N[f][1], k * N[f][0], i / seg * TAU * r + ou, e * L, m, c, o); } }
    for (let i = 0; i < seg; i++) for (let f = 0; f < 4; f++) { const q = b + i * 8 + f * 2; this.i.push(q, q + 8, q + 9, q, q + 9, q + 1); }
    if (o.wire) for (let i = 0; i < seg; i += 2) for (const y2 of [-1, 1]) { const P = e => { const a = e / seg * TAU; return [Math.sin(a) * (r + w / 2), y2 * h / 2, Math.cos(a) * (r + w / 2)]; }; this._line(m, o, P(i), P(i + 2)); }
    if (o.solid) this.solids.push({ k: 't', inv: m.clone().invert(), a: r, b: h / 2, c: w / 2, ch: o.ch ?? this.ch });
    return this;
  }
  // Scatter structure over the faces of a box: this density is what makes things read as large
  clad(w, h, d, x, y, z, n, lo, hi, o = {}) {
    const A = [h * d, h * d, w * d, w * d, w * h, w * h], T = A.reduce((a, b) => a + b);
    n = DTN(n); if (DT < .3) lo *= 2; for (let i = 0; i < n; i++) {
      let t = R() * T, f = 0; while ((t -= A[f]) > 0 && f < 5) f++; const s = f % 2 ? -1 : 1, a = Math.pow(R(), 2) * (hi - lo) * .8 + lo * .8, b = a * rnd(.4, 4.2), k = Math.min(a, b) * rnd(.12, .7), u = rnd(-.41, .41), v = rnd(-.41, .41);
      if (f < 2) this.box(k, a, Math.min(b, d * .5), x + s * w / 2, y + u * h, z + v * d, o); else if (f < 4) this.box(a, k, Math.min(b, d * .5), x + u * w, y + s * h / 2, z + v * d, o); else this.box(Math.min(b, w * .5), a, k, x + u * w, y + v * h, z + s * d / 2, o);
    }
    return this;
  }
  cladCyl(rt, rb, h, x, y, z, n, lo, hi, o = {}) {
    n = DTN(n); if (DT < .3) lo *= 2; for (let i = 0; i < n; i++) { const t = R(), a = R() * TAU, r = lerp(rb, rt, t), s = Math.pow(R(), 2) * (hi - lo) + lo; this.box(s * rnd(.4, 1.6), s * rnd(.5, 3), s * rnd(.4, 1.2), x + Math.sin(a) * r, y + (t - .5) * h, z + Math.cos(a) * r, { ...o, ry: a }); }
    return this;
  }
  lamp(s, x, y, z, col = COL.danger, k = 7) { return this.box(s, s, s, x, y, z, { col, glow: k, kind: 2 }); }
  // A row of landing lights that run in sequence from a to b
  strip(n, a, b, s, col = COL.gold, k = 6) { if (DT < .3) return this; for (let i = 0; i < n; i++) { const t = i / (n - 1), q = this.u.length; this.box(s, s * .6, s, lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t), { col, glow: k, kind: 4 }); for (let j = q; j < this.u.length; j++) this.u[j] = t; } return this; }
  // Antenna farm standing on a point, along +Y
  masts(n, x, y, z, spread, lo, hi) { n = DTN(n); for (let i = 0; i < n; i++) { const h = rnd(lo, hi), X = x + rnd(-spread, spread), Z = z + rnd(-spread, spread), w = h * .018 + 1; this.box(w, h, w, X, y + h / 2, Z, { col: 0x9aa2a6, mat: 1, taper: .3 }); if (DT > .3) { if (R() < .6) this.box(h * .22, w * .8, w * .8, X, y + h * rnd(.45, .8), Z, { mat: 1 }); if (R() < .4) this.box(w * .8, w * .8, h * .3, X, y + h * rnd(.4, .9), Z, { mat: 1 }); } if (i % 3 === 0) this.lamp(w * 2.4, X, y + h, Z); } return this; }
  // Ambient occlusion, baked per vertex against the solid parts: grooves, joints and undersides go dark
  occlude(size) {
    const d1 = size * .012, d2 = size * .05, P = V(), S = this.solids.filter(s => s.k !== 'dish').map(s => { const f = s.inv.clone().invert(), c = V().setFromMatrixPosition(f); return { s, c, r: Math.hypot(Math.max(s.a, s.k === 'b' ? 0 : s.c), s.b, s.k === 'b' ? s.c : 0) + (s.k === 't' ? s.c : 0) }; });
    const occ = (i, d) => { P.set(this.p[i] + this.n[i] * d, this.p[i + 1] + this.n[i + 1] * d, this.p[i + 2] + this.n[i + 2] * d); let m = d; for (const q of S) { if (P.distanceTo(q.c) - q.r > m) continue; const x = sdf(q.s, P); if (x < m) m = x; } return clamp(m / d, 0, 1); };
    for (let v = 0; v < this.p.length / 3; v++) { if (this.a[v * 4 + 1] > 0) continue; const k = (.34 + .66 * occ(v * 3, d1)) * (.45 + .55 * occ(v * 3, d2)); for (let j = 0; j < 3; j++) this.c[v * 3 + j] *= k; } return this;
  }
  geo() {
    const g = new THREE.BufferGeometry(), f = (k, a, n) => g.setAttribute(k, new THREE.Float32BufferAttribute(a, n));
    f('position', this.p, 3); f('normal', this.n, 3); f('color', this.c, 3); f('uv', this.u, 2); f('aux', this.a, 4); g.setIndex(this.i); g.computeBoundingSphere(); return g;
  }
  wires() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.w, 3)); g.setAttribute('ch', new THREE.Float32BufferAttribute(this.wc, 1)); return g; }
}

// ---------- Shared hull material ----------
const CHUNK = `uniform vec4 uQ[${CH}];uniform vec4 uP[${CH}];uniform vec4 uO[${CH}];
vec3 qrot(vec4 q,vec3 v){return v+2.*cross(q.xyz,cross(q.xyz,v)+q.w*v);}\n`;
const SEG = 96, SL = TAU * WORLD.ringR / SEG; // ring segments and their arc length
const RINGV = `attribute vec3 iBr;
vec4 rq(float id){vec3 a=normalize(fract(sin(vec3(id*12.98+iBr.z*7.1,id*78.2+iBr.z*3.7,id*37.7+iBr.z*9.2))*43758.5)-.5);float t=iBr.x*(.5+fract(id*.618+iBr.z*.31)*1.6);return vec4(a*sin(t*.5),cos(t*.5));}
vec3 rc(float id){return vec3((mod(id,4.)-1.5)*${(SL / 4).toFixed(1)},0.,id<4.?-800.:800.);}
vec3 qrot(vec4 q,vec3 v){return v+2.*cross(q.xyz,cross(q.xyz,v)+q.w*v);}\n`;
// Where the probe went through: a ragged tunnel cut out of everything near the line a-b, in the ship's own space. uHA: a, radius (0: none). uHB: b, heat
const WN = 4, HOLES = `uniform vec4 uHA[${WN}],uHB[${WN}];float hd,hot;
void holes(){hd=9.;hot=0.;float n=texture2D(tP,(vO.xy+vO.zz*vec2(.7,-.4))/190.).a*.6+texture2D(tP,(vO.zy+vO.xx*.3)/70.).a*.4;
 for(int i=0;i<${WN};i++){if(uHA[i].w<=0.)continue;vec3 pa=vO-uHA[i].xyz,ba=uHB[i].xyz-uHA[i].xyz;float d=length(pa-ba*clamp(dot(pa,ba)/max(1.,dot(ba,ba)),0.,1.))/uHA[i].w+(n-.5)*.9;if(d<hd){hd=d;hot=uHB[i].w;}}}\n`;
function hullMat(T, shared, u, ring, hq, holes) {
  const m = new THREE.MeshStandardMaterial({ side: holes ? THREE.DoubleSide : THREE.FrontSide, color: 0xffffff, metalness: .55, roughness: .58, vertexColors: true });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, shared, u, { tW: { value: T.win }, tP: { value: T.plate } });
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute vec4 aux;varying vec4 vA;varying vec2 vU,vS;varying vec3 vO,vN;\n${ring ? RINGV : CHUNK}`)
      .replace('#include <beginnormal_vertex>', ring ? 'vec4 cq=rq(aux.x);vec3 objectNormal=qrot(cq,normal);vO=position;vN=normal;' : 'int ci=int(aux.x+.5);vec3 objectNormal=qrot(uQ[ci],normal);vO=position;vN=normal;')
      .replace('#include <begin_vertex>', ring ? 'vec3 cc=rc(aux.x);vec3 transformed=qrot(cq,position-cc)+cc*(1.+iBr.x*.55)+vec3(0.,sin(aux.x*2.4+iBr.z)*iBr.x*420.,0.);vA=aux;vU=uv;vS=vec2(iBr.y,1.-iBr.y);'
        : 'vec3 transformed=qrot(uQ[ci],position-uP[ci].xyz)+uP[ci].xyz+uO[ci].xyz;vA=aux;vU=uv;vS=vec2(uP[ci].w,uO[ci].w);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
uniform sampler2D tW,tP;uniform float uT,uCharge,uCalm,uLink;varying vec4 vA;varying vec2 vU,vS;varying vec3 vO,vN;vec4 pl;float gl,rib,cer,brz,rad;
${holes ? HOLES : ''}float hexEdge(vec2 p){const vec2 s=vec2(1.,1.7320508);vec4 h=floor(vec4(p,p-vec2(.5,1.))/s.xyxy)+.5;vec4 q=vec4(p-h.xy*s,p-(h.zw+.5)*s);vec2 a=dot(q.xy,q.xy)<dot(q.zw,q.zw)?q.xy:q.zw;a=abs(a);return .5-max(dot(a,s*.5),a.x);}`)
      .replace('#include <color_fragment>', `${holes ? 'holes();if(hd<1.)discard;' : ''}gl=step(.001,vA.y);float dv=length(vViewPosition);pl=texture2D(tP,vU/310.);vec4 p2=texture2D(tP,vU/2300.+.37);
 cer=step(.5,vA.w)*step(vA.w,1.5);brz=step(1.5,vA.w)*step(vA.w,2.5);rad=step(2.5,vA.w);
 float plate=step(.80,texture2D(tP,vU/1240.+.11).b)*(1.-step(.5,vA.w)); // single plates of another alloy
 rib=.5+.5*sin(vU.y*.42);rib=mix(1.,rib,smoothstep(9000.,2500.,dv));
 vec3 b0=vColor*(.4+pl.r)*(.35+p2.r*1.1);b0=mix(b0,vec3(dot(vColor,vec3(.4)))*vec3(1.55,1.5,1.4)*(.8+pl.r*.4),cer);b0=mix(b0,vColor*vec3(1.25,.80,.48)*(.6+pl.r*.7),max(brz,plate*.7));b0=mix(b0,vColor*vec3(.35,.38,.42)*(.25+rib),rad);
 float grime=smoothstep(.62,.3,texture2D(tP,vec2(vU.x/190.,vU.y/1500.)).a);b0*=1.-grime*.35;
 diffuseColor.rgb=b0*(1.-pl.g*.5*(1.-rad))*(1.-gl);diffuseColor.rgb*=1.-.75*smoothstep(.0,.8,vS.x);${holes ? 'diffuseColor.rgb*=.1+.9*smoothstep(1.1,4.2,hd);if(!gl_FrontFacing)diffuseColor.rgb*=.18;' : ''}`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(mix(mix(roughness*(.45+pl.b*.95),.42,cer),.36,brz),.2,1.);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=mix(mix(metalness,.05,cer),.9,brz);')
      .replace('#include <normal_fragment_maps>', hq ? `{ // recessed seams and radiator ribs, faded out before they alias
 float f=smoothstep(7000.,1200.,dv)*(1.-gl);if(f>.01){const float hp=1./200.;vec2 pu=vU/310.;vec4 pa=texture2D(tP,pu+vec2(hp,0.)),pb=texture2D(tP,pu+vec2(0.,hp)),pc=texture2D(tP,pu-vec2(hp,0.)),pd=texture2D(tP,pu-vec2(0.,hp));vec2 gh=vec2(pa.r-pc.r,pb.r-pd.r)*.5-vec2(pa.g-pc.g,pb.g-pd.g)*.5;gh=mix(gh*f*.75,vec2(0.,cos(vU.y*.42))*f*.55,rad);vec3 sx=dFdx(-vViewPosition),sy=dFdy(-vViewPosition),r1=cross(sy,normal),r2=cross(normal,sx);float dt=dot(sx,r1);normal=normalize(abs(dt)*normal-sign(dt)*(dot(gh,dFdx(vU))*r1+dot(gh,dFdy(vU))*r2));}}` : '')
      .replace('#include <emissivemap_fragment>', `{
 vec3 w=texture2D(tW,vU/340.).rgb*1.5+texture2D(tW,vU/2100.+.13).rgb*.32;w*=1.-max(cer,max(rad,brz))*.85;
 float dead=step(vS.y,texture2D(tP,vU/900.).a*1.15-.1);totalEmissiveRadiance+=w*(1.-gl)*(1.-dead)*(.55+.75*smoothstep(2500.,40000.,dv));
 totalEmissiveRadiance+=vec3(.20,.035,.008)*rad*rib*rib*vS.y*smoothstep(.45,.75,p2.a+.12);
 float k=vA.z<.5?1.:vA.z<1.5?.35+uCharge*2.6:vA.z<2.5?mix(.12,1.4,mix(step(.72,fract(uT*.55+vU.x*.013+vU.y*.007)),.5,uCalm)):vA.z<3.5?.9+.1*sin(uT*9.*(1.-uCalm)+vU.x):.16+1.5*mix(smoothstep(.80,1.,fract(uT*.45-vU.x)),.3,uCalm);
 totalEmissiveRadiance+=pow(vColor,vec3(1.35))*vA.y*(vA.z<.5?.42:.8)*k*gl*(.04+.96*vS.y);
 if(uLink>.004){ // the lattice holds the hull: hexagonal sheen, strongest at grazing angles, a slow wave through it
  vec3 an=abs(vN);vec2 hp=an.x>an.y&&an.x>an.z?vO.zy:an.y>an.z?vO.xz:vO.xy;float sc=dv>14000.?620.:210.;float ed=hexEdge(hp/sc);float aa=fwidth(hp.x/sc)+fwidth(hp.y/sc);
  float ln=smoothstep(.026+aa,.0,ed)*(1.-smoothstep(.25,.9,aa));float wv=pow(.5+.5*sin(length(vO)*.0035-uT*1.7),6.);float fr=pow(1.-abs(dot(normal,normalize(vViewPosition))),2.5);
  totalEmissiveRadiance+=vec3(1.,.70,.32)*uLink*(1.-gl)*vS.y*(ln*(.045+.6*wv+fr*.35)+fr*.07+wv*.02);}
 float b=texture2D(tP,vU/260.+vec2(0.,uT*.003)).a*.45+texture2D(tP,vU/1100.).a*.55;float x=min(vS.x,1.);float e=smoothstep(.74-x*.26,.90-x*.22,b)*step(.01,x);
 float seam=pl.g*smoothstep(.35,.62,b+x*.12);totalEmissiveRadiance+=(mix(vec3(.55,.055,.006),vec3(2.9,.85,.16),e*e*x)*e+vec3(1.5,.24,.03)*seam*.8)*x*(1.-gl);}${holes ? `
 { // torn edges glow and cool, soot and dead lights around them; seen from inside, the hull is a dark room lit by the wound
 float near=smoothstep(1.3,3.6,hd);totalEmissiveRadiance*=.06+.94*near;if(!gl_FrontFacing)totalEmissiveRadiance*=.25;
 float rim=smoothstep(1.75,1.,hd);totalEmissiveRadiance+=mix(vec3(1.1,.16,.02),vec3(5.,2.1,.6),rim*hot)*rim*rim*(.3+1.9*hot)*(1.+2.*smoothstep(2000.,8000.,dv))+vec3(1.,.2,.035)*pow(smoothstep(4.2,1.,hd),2.)*(gl_FrontFacing?.07+.22*hot:.3+.8*hot);}` : ''}`);
  };
  m.customProgramCacheKey = () => (ring ? 'cer-ring' : 'cer-hull') + (holes ? 'h' : '') + (hq ? 1 : 0); return m;
}
const END = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n';
// Energy column: open cylinder, unit length along +Y from the origin
const beamGeo = new THREE.CylinderGeometry(1, 1, 1, 20, 12, true).translate(0, .5, 0);
const beamMat = (shared, tP, col, k, len) => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uT: shared.uT, tP: { value: tP }, c: { value: new THREE.Color(col).multiplyScalar(k) }, a: { value: 1 }, L: { value: len / 5000 } },
  vertexShader: 'varying vec2 u;varying vec3 n,e;void main(){u=uv;vec4 p=modelViewMatrix*vec4(position,1.);n=normalize(normalMatrix*vec3(position.x,0.,position.z));e=normalize(-p.xyz);gl_Position=projectionMatrix*p;}',
  fragmentShader: `uniform float uT,a,L;uniform sampler2D tP;uniform vec3 c;varying vec2 u;varying vec3 n,e;void main(){float f=pow(abs(dot(normalize(n),e)),2.);float s=texture2D(tP,vec2(u.x*2.,u.y*L-uT*.22)).a;float t=texture2D(tP,vec2(u.x,u.y*L*.4-uT*.5)).a;
  gl_FragColor=vec4(c*a*(f*(.35+.9*smoothstep(.45,.75,s))+pow(f,6.)*(1.+t))*smoothstep(0.,.02,u.y)*smoothstep(1.,.86,u.y),1.);${END}}`
});
// Energy conduit from a relay to what it protects. Keeps a minimum width on screen.
const linkMat = shared => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uT: shared.uT, a: { value: 0 }, A: { value: V() }, B: { value: V() } },
  vertexShader: 'uniform vec3 A,B;varying vec2 u;varying float f,L;void main(){u=uv;vec3 d=B-A;L=length(d);d/=L;vec3 x=normalize(cross(d,abs(d.y)>.9?vec3(1.,0.,0.):vec3(0.,1.,0.))),y=cross(d,x);float t=position.y;vec3 c=mix(A,B,t);float w=max(46.,distance(c,cameraPosition)*.0011);vec3 n=x*position.x+y*position.z;vec3 p=c+n*w;f=abs(dot(n,normalize(cameraPosition-p)));gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}',
  fragmentShader: `uniform float uT,a;varying vec2 u;varying float f,L;void main(){float s=u.y*L/5200.-uT*.55;float q=fract(s);float pk=smoothstep(.0,.06,q)*smoothstep(.34,.10,q);float br=.5+.5*sin(u.y*L*.02-uT*7.);
  gl_FragColor=vec4((vec3(.62,.36,.13)*(.45+.25*br)+vec3(2.6,1.7,.75)*pk)*a*f*f*smoothstep(0.,.03,u.y)*smoothstep(1.,.98,u.y),1.);${END}}`
});
// Aegis: a geodesic dome of separate panels. As its strength drops, panels lose their hold, glow at the edges and fall out.
const DOME = 3200;
function domeGeo() {
  const s = new THREE.IcosahedronGeometry(DOME, 7), p = s.attributes.position, P = [], C = [], B = [];
  for (let i = 0; i < p.count; i += 3) { const y = (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3; if (y < -420) continue; const x = (p.getX(i) + p.getX(i + 1) + p.getX(i + 2)) / 3, z = (p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2)) / 3, k = R(); for (let j = 0; j < 3; j++) { P.push(p.getX(i + j), p.getY(i + j), p.getZ(i + j)); C.push(x, y, z, k); B.push(j === 0 ? 1 : 0, j === 1 ? 1 : 0, j === 2 ? 1 : 0); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('c', new THREE.Float32BufferAttribute(C, 4)); g.setAttribute('b', new THREE.Float32BufferAttribute(B, 3)); s.dispose(); return g;
}
const domeMat = shared => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uT: shared.uT, uCalm: shared.uCalm, v: { value: 0 }, hp: { value: V(0, 1, 0) }, ht: { value: 9 } },
  vertexShader: `attribute vec4 c;attribute vec3 b;uniform float v,uT;varying vec3 B,n,e;varying vec2 q;varying float loose,hh;void main(){B=b;float hold=smoothstep(0.,.16,v-c.w*.86);loose=1.-hold;vec3 r=normalize(c.xyz);float dr=loose*loose;
  vec3 p=mix(c.xyz,position,1.-dr*.55)+r*dr*(260.+420.*fract(c.w*7.))*sign(fract(c.w*13.)-.35);q=vec2(c.w,length(c.xyz-position));hh=dot(r,vec3(0.,1.,0.));n=normalize(normalMatrix*r);vec4 m=modelViewMatrix*vec4(p,1.);e=normalize(-m.xyz);gl_Position=projectionMatrix*m;q.y=distance(r,vec3(0.,1.,0.));}`,
  fragmentShader: `uniform float uT,v,uCalm,ht;uniform vec3 hp;varying vec3 B,n,e;varying vec2 q;varying float loose,hh;void main(){float d=min(B.x,min(B.y,B.z));float w=fwidth(d);float ln=smoothstep(.010+w,.002,d);float fr=pow(1.-abs(dot(normalize(n),e)),2.2);
  float wave=pow(.5+.5*sin(q.y*9.-uT*1.6),10.);float fl=mix(step(.35,fract(uT*(3.+q.x*5.)+q.x*17.)),.7,uCalm);float on=(1.-loose)+loose*fl*step(loose,.97);
  float strain=(1.-v)*smoothstep(.10,.0,d)*step(.45,fract(q.x*29.));
  vec3 c=vec3(1.,.56,.20)*(ln*(.26+1.3*wave+fr*.4)+fr*.16+.016+.07*wave)+vec3(1.9,.30,.05)*(loose*(smoothstep(.12,0.,d)*1.6+.18)+strain*.6);
  c+=vec3(3.,1.9,.9)*exp(-ht*2.2)*(ln+.12);
  gl_FragColor=vec4(c*on*smoothstep(-.14,.02,hh)*smoothstep(0.,.05,v),1.);${END}}`
});
const wireMat = () => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, uniforms: { uQ: null, uP: null, uO: null, a: { value: 0 } },
  vertexShader: `attribute float ch;${CHUNK}varying float k;void main(){int c=int(ch+.5);k=uO[c].w;gl_Position=projectionMatrix*modelViewMatrix*vec4(qrot(uQ[c],position-uP[c].xyz)+uP[c].xyz+uO[c].xyz,1.);}`,
  fragmentShader: `uniform float a;varying float k;void main(){gl_FragColor=vec4(vec3(.45,.82,1.)*.17*a*k,1.);${END}}`
});

// ---------- Collision: signed distance to the solid parts, sphere-traced along the segment ----------
const p0 = V(), l0 = V(), dv = V(), im = new THREE.Matrix4(), out = V();
function sdf(s, p) {
  l0.copy(p).applyMatrix4(s.inv); let x, y;
  if (s.k === 'b') { x = Math.abs(l0.x) - s.a; y = Math.abs(l0.y) - s.b; const z = Math.abs(l0.z) - s.c; return Math.hypot(Math.max(x, 0), Math.max(y, 0), Math.max(z, 0)) + Math.min(Math.max(x, y, z), 0); }
  const h = Math.hypot(l0.x, l0.z); y = Math.abs(l0.y) - s.b;
  if (s.k === 't') x = Math.abs(h - s.a) - s.c; else { const t = clamp((l0.y / s.b + 1) / 2, 0, 1), sl = (s.a - s.c) / (2 * s.b); x = (h - lerp(s.a, s.c, t)) / Math.sqrt(1 + sl * sl); }
  return Math.hypot(Math.max(x, 0), Math.max(y, 0)) + Math.min(Math.max(x, y), 0);
}
function trace(a, b, rad, dist) { // a, b in local space; result in `out`
  dv.copy(b).sub(a); const L = dv.length(); if (L > 1e-6) dv.divideScalar(L);
  for (let s = 0, i = 0; i < 160; i++) { p0.copy(a).addScaledVector(dv, s); const d = dist(p0) - rad; if (d <= 1) return out.copy(p0); if (s >= L) return null; s = Math.min(L, s + Math.max(d, 2)); }
  return null;
}
const segDist2 = (o, p, c) => { dv.copy(p).sub(o); const l = dv.lengthSq(), k = l ? clamp(p0.copy(c).sub(o).dot(dv) / l, 0, 1) : 0; return p0.copy(o).addScaledVector(dv, k).distanceToSquared(c); };

// ---------- Models. Each returns { kit, weak:[[x,y,z,chunk]], order:[[chunks at .75],[.5],[.25]], spin, ... } ----------
const G = COL.amber, E = COL.ember;
function anchorModel() { // C-clamp on the ring, twin spires, focusing rings toward the planet (-Z)
  const k = new Kit(), S = { solid: 1, wire: 1 };
  k.ch = 0; k.box(620, 900, 900, 0, 0, 1650, { ...S, col: COL.hullMid }).clad(620, 900, 900, 0, 0, 1650, 260, 20, 130);
  k.box(380, 380, 2500, 0, 520, 300, { ...S, col: COL.hullDark }).clad(380, 380, 2500, 0, 520, 300, 240, 18, 110); k.box(380, 380, 2500, 0, -520, 300, { ...S, col: COL.hullDark }).clad(380, 380, 2500, 0, -520, 300, 240, 18, 110);
  for (const s of [-1, 1]) for (const e of [-1, 1]) k.box(24, 26, 2300, s * 196, e * 520, 300, { col: G, glow: 4 });
  k.cyl(330, 330, 420, 20, 0, 0, -1050, { ...S, rx: Math.PI / 2, col: COL.hullLight }).cyl(210, 210, 60, 20, 0, 0, -1290, { rx: Math.PI / 2, col: E, glow: 9, kind: 1 });
  k.box(300, 1200, 260, 0, 0, -960, { ...S, col: COL.hullDark });
  for (const s of [1, -1]) { // spires
    k.ch = s > 0 ? 1 : 2;
    k.box(430, 760, 560, 0, s * 1060, 1250, { ...S, col: COL.hullLight, taper: s > 0 ? .72 : 1 }).clad(400, 760, 500, 0, s * 1060, 1250, 170, 16, 90); k.at(0, s * 1400, 1250, s > 0 ? 0 : Math.PI, 0, 0, () => { k.box(250, 900, 300, 0, 380, 0, { ...S, col: COL.hullMid, taper: .25 }).clad(180, 700, 220, 0, 300, 0, 90, 12, 60).box(18, 800, 18, 0, 420, 125, { col: G, glow: 6 }); k.cyl(3, 14, 520, 6, 0, 1000, 0, { col: COL.hullDark }).lamp(26, 0, 1270, 0); for (let i = 0; i < 5; i++) k.box(420 - i * 60, 14, 420 - i * 60, 0, 100 + i * 130, 0, { col: COL.hullDark }); });
  }
  for (const s of [-1, 1]) { k.ch = s > 0 ? 3 : 4; k.box(240, 1500, 620, s * 640, 0, 1500, { ...S, col: COL.hullMid }).clad(240, 1500, 620, s * 640, 0, 1500, 220, 16, 100); k.box(420, 160, 300, s * 420, 500, 1500, { solid: 1 }).box(420, 160, 300, s * 420, -500, 1500, { solid: 1 }).box(20, 1300, 60, s * 765, 0, 1500, { col: G, glow: 4 }).lamp(24, s * 760, 770, 1500); k.box(620, 30, 500, s * 1050, 330, 1500, { col: COL.hullDark, wire: 1 }).box(620, 30, 500, s * 1050, -330, 1500, { col: COL.hullDark, wire: 1 }); for (let i = 0; i < 9; i++) for (const y of [330, -330]) k.box(8, 6, 480, s * (790 + i * 66), y + 18, 1500, { col: E, glow: 2.2 }); }
  [[620, -1500], [500, -1950], [370, -2350]].forEach(([r, z], i) => { // focusing rings
    k.ch = 5 + i; k.at(0, 0, z, Math.PI / 2, 0, 0, () => { k.hoop(r, 110, 150, 40, 0, 0, 0, { ...S, col: COL.hullLight }).hoop(r - 62, 14, 60, 40, 0, 0, 0, { col: E, glow: 8, kind: 1 }); for (let j = 0, m = DTN(40); j < m; j++) { const a = j / m * TAU; k.box(rnd(40, 100), rnd(120, 210), rnd(30, 70), Math.sin(a) * (r + 50), 0, Math.cos(a) * (r + 50), { ry: a }); } for (let j = 0; j < 4; j++) { const a = j * TAU / 4 + .78; k.box(34, 460, 34, Math.sin(a) * r, 190, Math.cos(a) * r, { col: COL.hullDark }); } });
  });
  k.ch = 0; k.strip(14, [0, 720, -880], [0, 720, 1180], 16).strip(14, [90, 720, -880], [90, 720, 1180], 16).masts(12, 0, 450, 1950, 200, 120, 420); k.at(0, -450, 1950, Math.PI, 0, 0, () => k.masts(8, 0, 0, 0, 200, 90, 300));
  for (const s of [-1, 1]) { k.ch = s > 0 ? 3 : 4; k.masts(7, s * 640, 750, 1650, 90, 80, 330); for (const e of [-1, 1]) k.box(10, 1380, 10, s * 764, 0, 1500 + e * 230, { col: G, glow: 3 }); for (let i = 0; i < DTN(10); i++) k.cyl(26, 26, 210, 8, s * 690, -600 + i * 130, 1840, { rx: Math.PI / 2, mat: i % 3 ? 0 : 2 }); }
  for (const s of [1, -1]) { k.ch = s > 0 ? 1 : 2; for (const e of [-1, 1]) k.box(12, 620, 12, e * 190, s * 1060, 1536, { col: G, glow: 4 }); k.cyl(300, 300, 60, 10, 0, s * 1420, 1250, { col: COL.hullLight }); }
  return { kit: k, name: 'Shield anchor', size: 3000, r: 2700, weak: [[0, 0, -1300, 0], [0, 1700, 1250, 1], [0, -1700, 1250, 2]], order: [[7, 1], [3, 6], [2, 4]], beam: { from: V(0, 0, -1300), len: WORLD.ringR - WORLD.shieldR - 1300, w: 190, rx: -Math.PI / 2, col: E, k: 1.6 } };
}
function relayModel() { // a flower of lattice dishes on a needle mast; the big dish turns
  const k = new Kit(), S = { solid: 1, wire: 1 };
  const dish = (r, dep, ribs, hoops, th) => { const f = t => dep * t * t; if (DT < .3) { ribs /= 2; hoops = Math.ceil(hoops / 2); th *= 1.35; } const nj = DT < .3 ? 3 : 6; for (let i = 0; i < ribs; i++) { const a = i / ribs * TAU; for (let j = 0; j < nj; j++) { const t0 = .08 + j / nj * .92, t1 = t0 + .92 / nj, x = (t0 + t1) / 2 * r, y = (f(t0) + f(t1)) / 2, L = Math.hypot((t1 - t0) * r, f(t1) - f(t0)); k.at(0, 0, 0, 0, a, 0, () => k.box(L, th, th * .7, x, y, 0, { rz: Math.atan2(f(t1) - f(t0), (t1 - t0) * r), col: j % 2 ? COL.hullLight : COL.hullMid })); } } for (let j = 1; j <= hoops; j++) { const t = j / hoops; k.hoop(r * t, th * .8, th * (j === hoops ? 2.4 : .8), 48, 0, f(t), 0, { col: COL.hullLight, wire: j % 2 === 0 }); } k.hoop(r + th * 1.4, th * .4, th * .6, 48, 0, dep, 0, { col: G, glow: 4 }); };
  k.ch = 0; k.cyl(46, 70, 1900, 10, 0, 0, 0, { ...S, col: COL.hullDark }).cladCyl(52, 66, 1800, 0, 0, 0, 260, 10, 60); k.cyl(210, 150, 260, 14, 0, -120, 0, { ...S, col: COL.hullMid }).cladCyl(205, 155, 240, 0, -120, 0, 150, 14, 70).hoop(216, 10, 30, 40, 0, -60, 0, { col: G, glow: 4 });
  for (const y of [-560, -760]) k.cyl(120, 90, 90, 10, 0, y, 0, { ...S }).cladCyl(118, 92, 90, 0, y, 0, 50, 10, 46);
  for (let i = 0; i < 7; i++) { const a = i / 7 * TAU, r = i % 2 ? 60 : 105, h = rnd(300, 620); k.cyl(2, 6, h, 5, Math.sin(a) * r, 900 + h / 2, Math.cos(a) * r, { col: COL.hullLight }).lamp(14, Math.sin(a) * r, 905 + h, Math.cos(a) * r); }
  k.cyl(3, 8, 700, 5, 0, -1290, 0, { col: COL.hullLight }).lamp(20, 0, -1640, 0);
  k.ch = 0; k.strip(12, [0, -240, 185], [0, 160, 130], 10).strip(10, [0, -1290, 8], [0, -960, 12], 12, COL.gold, 7).masts(9, 0, -20, 0, 170, 50, 210);
  k.ch = 1; k.at(0, 300, 260, 1.18, 0, 0, () => { dish(860, 330, 24, 7, 20); k.cyl(24, 60, 330, 8, 0, 120, 0, { ...S, col: COL.hullDark }).cyl(62, 62, 80, 14, 0, 470, 0, { ...S, col: G, glow: 9, kind: 1 }); for (let i = 0; i < 3; i++) { const a = i / 3 * TAU; k.at(0, 0, 0, 0, a, 0, () => k.box(10, 640, 10, 270, 380, 0, { rz: 1.02, col: COL.hullLight })); } k.solids.push({ k: 'dish', inv: k.m.clone().invert(), a: 860, b: 330, ch: 1 }); });
  for (let i = 0; i < 4; i++) { k.ch = 2 + i; const a = i / 4 * TAU + .78; k.at(0, i % 2 ? -430 : -330, 0, 0, a, 0, () => { k.box(40, 40, 620, 0, 0, 420, { ...S, col: COL.hullDark }).clad(50, 50, 600, 0, 0, 420, 50, 8, 40); k.at(0, 40, 790, -.6 + i * .25, 0, 0, () => { dish(270, 110, 12, 4, 10); k.cyl(20, 20, 30, 10, 0, 150, 0, { col: G, glow: 7, kind: 1 }); k.solids.push({ k: 'dish', inv: k.m.clone().invert(), a: 270, b: 110, ch: 2 + i }); }); }); }
  return { kit: k, name: 'Command relay', size: 1900, r: 1700, weak: [[0, 478, 695, 1], [0, -120, 200, 0]], order: [[2, 4], [3, 5], [1]], spin: [{ ch: 1, y: .05, center: [0, 0, 0] }], near: true };
}
function citadelModel() { // inverted mountain under a crowned spire
  const k = new Kit(), S = { solid: 1, wire: 1 };
  const decks = [[-3900, 180, 620], [-3000, 620, 1000], [-1900, 1000, 1500], [-700, 1500, 1950]]; // y centre, r bottom, r top
  k.ch = 0; k.cyl(1750, 1950, 620, 28, 0, 230, 0, { ...S, col: COL.hullMid }).cladCyl(1760, 1950, 600, 0, 230, 0, 520, 40, 210);
  k.cyl(2150, 2250, 130, 48, 0, -60, 0, { ...S, col: COL.hullLight }).cladCyl(2170, 2240, 120, 0, -60, 0, 260, 30, 130).hoop(2262, 16, 34, 72, 0, -60, 0, { col: G, glow: 5 });
  decks.forEach(([y, b, t], i) => { k.ch = i === 3 ? 0 : i === 2 ? 1 : 2; const h = i === 0 ? 1100 : 1080; k.cyl(t, b, h, 20 - i, 0, y, 0, { ...S, col: i % 2 ? COL.hullMid : COL.hullDark }).cladCyl(t, b, h, 0, y, 0, 190 + i * 90, 30, 190).hoop(t + 18, 40, 46, 48, 0, y + h / 2 - 40, 0, { col: COL.hullLight }).hoop(t + 42, 8, 20, 48, 0, y + h / 2 - 40, 0, { col: G, glow: 3.5 }); });
  k.ch = 2; k.cyl(150, 8, 1100, 10, 0, -5000, 0, { ...S, col: COL.hullDark }).lamp(44, 0, -5580, 0);
  // city of towers on the deck
  k.ch = 0; for (let i = 0, m = DTN(340); i < m; i++) { const a = R() * TAU, r = rnd(620, 1700), h = Math.pow(1 - r / 1900, 1.3) * 1500 * rnd(.35, 1) + 90, w = rnd(38, 120); k.box(w, h, w * rnd(.6, 1.5), Math.sin(a) * r, 540 + h / 2, Math.cos(a) * r, { ry: a, taper: rnd(.6, 1) }); if (i % 9 === 0) k.lamp(16, Math.sin(a) * r, 550 + h, Math.cos(a) * r); }
  for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; k.at(0, 0, 0, 0, a, 0, () => { k.strip(9, [0, 20, 2230], [0, 20, 1950], 26).box(300, 60, 460, 0, -20, 2440, { col: COL.hullMid }).box(260, 8, 12, 0, 16, 2668, { col: G, glow: 5 }).strip(6, [-140, 16, 2640], [140, 16, 2640], 20, COL.danger, 5); k.box(120, 2700, 90, 0, -1500, 1500, { rx: -.36, mat: 0, col: COL.hullDark }).box(18, 2500, 10, 0, -1500, 1552, { rx: -.36, col: G, glow: 3 }); }); }
  // spire
  k.ch = 3; k.cyl(330, 620, 1700, 16, 0, 1380, 0, { ...S, col: COL.hullLight }).cladCyl(330, 610, 1660, 0, 1380, 0, 420, 24, 140); for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; k.at(0, 0, 0, 0, a, 0, () => k.box(70, 1900, 200, 0, 1350, 520, { rx: -.17, col: COL.hullDark }).box(12, 1700, 14, 0, 1380, 626, { rx: -.17, col: G, glow: 4 })); }
  k.ch = 4; k.cyl(120, 330, 1500, 12, 0, 2980, 0, { ...S, col: COL.hullMid }).cladCyl(130, 320, 1450, 0, 2980, 0, 240, 16, 90); for (let i = 0; i < 6; i++) k.hoop(370 - i * 38, 26, 30, 28, 0, 2360 + i * 220, 0, { col: COL.hullLight });
  k.ch = 5; k.cyl(36, 118, 1500, 8, 0, 4480, 0, { ...S, col: COL.hullDark }).cyl(26, 26, 400, 8, 0, 5400, 0, { col: E, glow: 10, kind: 1 }); for (let i = 0; i < 4; i++) k.hoop(210 - i * 34, 18, 26, 24, 0, 4300 + i * 330, 0, { col: E, glow: 5, kind: 1 });
  // the crown: eight blades rising round the spire
  for (let i = 0; i < 8; i++) { k.ch = 6 + i; const a = (i + .5) / 8 * TAU, H = i % 2 ? .82 : 1; k.at(0, 0, 0, 0, a, 0, () => { k.box(420, 420, 620, 0, -30, 2380, { ...S, col: COL.hullDark }).clad(420, 420, 620, 0, -30, 2380, 50, 30, 130); k.at(0, 160, 2600, .16, 0, 0, () => k.box(360, 1300 * H, 260, 0, 620 * H, 0, { ...S, col: COL.hullLight, taper: .84 }).clad(330, 1200 * H, 240, 0, 620 * H, 0, 80, 24, 110).box(26, 1150 * H, 12, 0, 620 * H, -138, { col: G, glow: 4 })); k.at(0, 160 + 1270 * H, 2600 + 200 * H, -.2, 0, 0, () => k.box(300, 1500 * H, 210, 0, 700 * H, 0, { ...S, col: COL.hullMid, taper: .2 }).clad(200, 1200 * H, 150, 0, 560 * H, 0, 60, 18, 80).box(16, 1300 * H, 10, 0, 680 * H, -90, { col: G, glow: 5 }).lamp(34, 0, 1470 * H, 0)); }); }
  k.ch = 3; k.masts(16, 0, 2180, 0, 260, 120, 520); k.ch = 4; k.strip(14, [0, 2300, 330], [0, 3650, 140], 22, COL.danger, 6);
  // slow halo
  k.ch = 14; k.hoop(3500, 150, 120, 90, 0, -900, 0, { ...S, col: COL.hullLight }).hoop(3420, 10, 40, 90, 0, -900, 0, { col: G, glow: 4 }); for (let i = 0, m = DT < .3 ? 30 : 90; i < m; i++) { const a = i / m * TAU; k.box(rnd(90, 200), rnd(90, 260), rnd(70, 170), Math.sin(a) * 3520, -900, Math.cos(a) * 3520, { ry: a }); }
  for (let i = 0; i < 3; i++) { const a = i / 3 * TAU; k.box(60, 60, 1500, Math.sin(a) * 2700, -900, Math.cos(a) * 2700, { ry: a, col: COL.hullDark }); }
  return { kit: k, name: 'Citadel', size: 11000, r: 6200, weak: [[0, 5400, 0, 5], [0, 2360, 0, 4], [0, -900, 1550, 0], [0, -4300, 0, 2]], order: [[6, 9, 12], [14, 7, 10, 2], [5, 8, 11, 13]], spin: [{ ch: 14, y: .02, center: [0, -900, 0] }], muzzle: [0, 5600, 0, 5] };
}
function wardenModel() { // tuning fork: two prongs hold the tether emitter
  const k = new Kit(), S = { solid: 1, wire: 1 };
  k.ch = 0; k.box(250, 170, 360, 0, 0, -190, { ...S, col: COL.hullMid }).clad(250, 170, 360, 0, 0, -190, 200, 8, 46).box(120, 90, 190, 0, 110, -230, { ...S, col: COL.hullDark }).clad(120, 90, 190, 0, 110, -230, 60, 6, 30).cyl(3, 5, 130, 5, 0, 215, -260, {}).lamp(10, 0, 282, -260);
  k.cyl(70, 90, 80, 14, 0, 0, 25, { ...S, rx: Math.PI / 2, col: COL.hullDark }).cyl(44, 44, 24, 14, 0, 0, 72, { rx: Math.PI / 2, col: E, glow: 10, kind: 1 });
  for (const x of [-75, 0, 75]) k.cyl(30, 40, 60, 12, x, -10, -395, { rx: -Math.PI / 2, col: COL.hullDark }).cyl(26, 26, 12, 12, x, -10, -428, { rx: -Math.PI / 2, col: G, glow: 9, kind: 3 });
  for (const s of [-1, 1]) { k.ch = s > 0 ? 1 : 2; k.box(150, 80, 150, s * 175, 0, -40, { ...S, col: COL.hullDark }); k.at(s * 240, 0, 170, 0, -s * .1, 0, () => { k.box(76, 120, 560, 0, 0, 0, { ...S, col: COL.hullLight }).clad(76, 120, 560, 0, 0, 0, 140, 6, 34).box(6, 24, 480, -s * 41, 0, 10, { col: E, glow: 5, kind: 1 }).box(80, 20, 200, 0, 40, -80, { col: COL.stripe, tone: 1 }).lamp(9, s * 40, 62, 270); }); k.ch = s > 0 ? 3 : 4; k.box(16, 330, 150, s * 120, 0, -290, { ...S, rz: -s * .35, col: COL.hullMid }).box(18, 300, 8, s * 122, 0, -210, { rz: -s * .35, col: G, glow: 2.5 }); }
  k.ch = 0; k.masts(9, 0, 82, -60, 90, 30, 110).strip(8, [-60, 90, 0], [-60, 90, -130], 5).strip(8, [60, 90, 0], [60, 90, -130], 5); for (const x of [-1, 1]) for (let i = 0; i < 4; i++) k.box(10, 90, 40, x * 128, 0, -60 - i * 62, { mat: 3 }); k.cyl(96, 110, 40, 12, 0, 0, -30, { rx: Math.PI / 2, mat: 2 });
  return { kit: k, name: 'Warden', size: 900, r: 520, weak: [[0, 0, 80, 0], [0, -10, -400, 0]], order: [[3], [1], [4, 2]], muzzle: [0, 0, 100, 0], near: true };
}
function carrierModel() { // long slab, open lit bays, offset tower
  const k = new Kit(), S = { solid: 1, wire: 1 };
  for (const s of [0, 1]) { k.ch = s ? 6 : 0; k.box(330, 250, 850, 0, 0, s ? 425 : -425, { ...S, col: COL.hullMid }).clad(330, 250, 850, 0, 0, s ? 425 : -425, 210, 12, 90); } // two halves, so its back can break
  k.ch = 5; k.box(560, 150, 360, 0, 20, 980, { ...S, col: COL.hullLight }).clad(560, 150, 360, 0, 20, 980, 130, 12, 70).box(420, 60, 20, 0, 20, 1165, { col: G, glow: 3 }).lamp(20, 270, 100, 1150).lamp(20, -270, 100, 1150);
  k.ch = 4; k.box(480, 330, 300, 0, 0, -960, { ...S, col: COL.hullDark }).clad(480, 330, 300, 0, 0, -960, 130, 14, 80); for (const x of [-150, 0, 150]) for (const y of [-80, 80]) k.cyl(56, 64, 70, 12, x, y, -1130, { rx: -Math.PI / 2, col: COL.hullDark }).cyl(48, 48, 12, 12, x, y, -1168, { rx: -Math.PI / 2, col: G, glow: 9, kind: 3 });
  k.ch = 1; k.box(110, 260, 300, 90, 250, -420, { ...S, col: COL.hullLight, taper: .7 }).clad(100, 240, 280, 90, 250, -420, 110, 8, 44).box(170, 40, 200, 90, 395, -400, { col: COL.hullMid }).cyl(3, 7, 260, 5, 90, 540, -420, {}).lamp(16, 90, 672, -420);
  for (const s of [-1, 1]) { k.ch = s > 0 ? 2 : 3; k.box(260, 26, 1360, s * 330, 105, -10, { ...S, col: COL.hullLight }).clad(260, 26, 1360, s * 330, 105, -10, 110, 10, 60).box(260, 26, 1360, s * 330, -105, -10, { ...S, col: COL.hullLight }).clad(260, 26, 1360, s * 330, -105, -10, 80, 10, 60); for (let i = 0; i < 9; i++) { const z = -690 + i * 170; k.box(262, 190, 22, s * 330, 0, z, { solid: 1, col: COL.hullDark }); if (i < 8) k.box(8, 130, 120, s * 206, 0, z + 85, { col: G, glow: 5 }).box(200, 5, 8, s * 340, -88, z + 40, { col: G, glow: 3 }).box(200, 5, 8, s * 340, -88, z + 130, { col: G, glow: 3 }).box(rnd(30, 60), 24, 60, s * rnd(290, 400), -74, z + 85, { col: COL.stripe }); } k.box(10, 30, 1340, s * 462, 105, -10, { col: COL.stripe, tone: 1 }); }
  for (const x of [-60, 20]) { k.ch = 0; k.strip(11, [x, 132, -800], [x, 132, -40], 9); k.ch = 6; k.strip(11, [x, 132, 30], [x, 132, 760], 9); } k.masts(8, -110, 125, 600, 60, 40, 170); k.at(0, -125, 200, Math.PI, 0, 0, () => k.masts(12, 0, 0, 0, 130, 50, 260)); for (let i = 0; i < 7; i++) { k.ch = i < 3 ? 0 : 6; k.box(90, 14, 150, -110, 130, -640 + i * 190, { mat: 3 }); }
  k.ch = 5; k.strip(10, [-240, 100, 830], [-240, 100, 1130], 9).strip(10, [240, 100, 830], [240, 100, 1130], 9); for (const s of [-1, 1]) { k.ch = s > 0 ? 2 : 3; k.box(12, 10, 1300, s * 462, 122, -10, { col: G, glow: 3 }).strip(16, [s * 300, 121, -660], [s * 300, 121, 640], 8); }
  return { kit: k, name: 'Carrier', size: 2400, r: 1300, weak: [[90, 300, -420, 1], [0, 0, -1170, 4]], order: [[1], [2], [3, 5]], near: true };
}
function destroyerModel() { // a long gun hull in two halves round the reactor, so it can break there
  const k = new Kit(), S = { solid: 1, wire: 1 }, Z = { rx: Math.PI / 2 };
  k.ch = 0; k.box(120, 104, 330, 0, 0, -185, { ...S, col: COL.hullMid }).clad(120, 104, 330, 0, 0, -185, 170, 7, 42).box(160, 130, 90, 0, 0, -330, { ...S, col: COL.hullDark }).clad(160, 130, 90, 0, 0, -330, 50, 8, 34);
  for (const x of [-46, 46]) for (const y of [-32, 32]) k.cyl(24, 32, 50, 12, x, y, -396, { rx: -Math.PI / 2, col: COL.hullDark }).cyl(20, 20, 10, 12, x, y, -424, { rx: -Math.PI / 2, col: G, glow: 9, kind: 3 });
  k.cyl(52, 52, 60, 16, 0, 0, 6, { ...S, ...Z, col: COL.hullDark }).hoop(60, 10, 12, 24, 0, 0, -8, { ...Z, col: E, glow: 8, kind: 1 }).hoop(60, 10, 12, 24, 0, 0, 20, { ...Z, col: E, glow: 8, kind: 1 });
  k.ch = 1; k.box(108, 86, 260, 0, 0, 165, { ...S, col: COL.hullLight }).clad(108, 86, 260, 0, 0, 165, 130, 7, 38).box(70, 56, 130, 0, -4, 352, { ...S, col: COL.hullMid }).clad(70, 56, 130, 0, -4, 352, 50, 5, 24).box(26, 20, 90, 0, -4, 452, { col: COL.hullDark }).lamp(9, 0, 12, 496).box(112, 12, 200, 0, 0, 165, { col: COL.stripe, tone: 1 });
  const gun = (y, z, d) => k.cyl(24, 28, 22, 12, 0, y, z, { col: COL.hullDark }).box(40, 18, 50, 0, y * 1.16, z, { col: COL.hullLight }).box(6, 6, 96, -9, y * 1.18, z + d * 60, { mat: 1 }).box(6, 6, 96, 9, y * 1.18, z + d * 60, { mat: 1 });
  gun(54, 240, 1); gun(-54, 240, 1); gun(54, 130, 1); k.ch = 0; gun(66, -270, -1); gun(-64, -150, -1);
  k.ch = 2; k.box(64, 84, 96, 0, 92, -80, { ...S, col: COL.hullLight, taper: .7 }).clad(58, 78, 90, 0, 92, -80, 50, 5, 20).box(84, 12, 50, 0, 126, -66, { col: COL.hullMid }).box(70, 6, 4, 0, 120, -40, { col: G, glow: 5 }).masts(5, 0, 132, -84, 26, 30, 90);
  for (const s of [-1, 1]) { k.ch = s > 0 ? 3 : 4; k.box(120, 8, 150, s * 120, 0, -215, { ...S, rz: s * .22, col: COL.hullMid }).box(110, 3, 6, s * 120, 7, -142, { rz: s * .22, col: G, glow: 4 }).lamp(8, s * 180, 14, -215); }
  k.ch = 1; k.strip(9, [-30, 46, 60], [-30, 46, 280], 4).strip(9, [30, 46, 60], [30, 46, 280], 4);
  return { kit: k, name: 'Destroyer', size: 920, r: 480, weak: [[0, 0, 6, 0]], order: [[4], [3], [2]], near: true };
}
function corvetteModel() { // a cockpit and a gun between two engines
  const k = new Kit(), S = { solid: 1, wire: 1 };
  k.ch = 0; k.box(44, 40, 190, 0, 0, -20, { ...S, col: COL.hullDark }).clad(44, 40, 190, 0, 0, -20, 70, 4, 18).box(8, 8, 120, 0, -24, 110, { mat: 1 }).cyl(18, 18, 20, 12, 0, 0, -20, { rx: Math.PI / 2, col: E, glow: 6, kind: 1 });
  k.ch = 1; k.box(32, 28, 100, 0, 2, 124, { ...S, col: COL.hullMid }).clad(32, 28, 100, 0, 2, 124, 30, 3, 12).box(20, 4, 14, 0, 18, 148, { col: G, glow: 5 }).box(34, 6, 60, 0, 2, 124, { col: COL.stripe, tone: 1 }).lamp(5, 0, 2, 178);
  for (const s of [-1, 1]) { k.ch = s > 0 ? 2 : 3; k.box(60, 8, 60, s * 46, 0, -70, { ...S, col: COL.hullDark }).box(34, 38, 150, s * 82, 0, -80, { ...S, col: COL.hullMid }).clad(34, 38, 150, s * 82, 0, -80, 36, 4, 15).cyl(14, 18, 24, 12, s * 82, 0, -166, { rx: -Math.PI / 2, col: COL.hullDark }).cyl(13, 13, 6, 12, s * 82, 0, -181, { rx: -Math.PI / 2, col: G, glow: 9, kind: 3 }); }
  k.ch = 0; k.masts(3, 0, 20, -50, 12, 18, 44);
  return { kit: k, name: 'Corvette', size: 370, r: 200, weak: [[0, 0, -20, 0]], order: [[2], [3], [1]], near: true };
}
function tapModel() { // +Y = away from the planet
  const k = new Kit(), S = { solid: 1, wire: 1 };
  k.ch = 0; k.cyl(900, 1300, 1000, 28, 0, -330, 0, { ...S, col: COL.hullDark }).cladCyl(910, 1100, 700, 0, -60, 0, 260, 26, 150); k.hoop(700, 380, 60, 48, 0, 190, 0, { col: COL.hullMid, solid: 1 }).hoop(500, 26, 40, 48, 0, 226, 0, { col: E, glow: 7 }).cyl(470, 470, 20, 32, 0, 180, 0, { col: COL.magma, glow: 8, kind: 0 });
  k.ch = 1; k.cyl(150, 260, 1500, 14, 0, 940, 0, { ...S, col: COL.hullMid }).cladCyl(155, 255, 1450, 0, 940, 0, 230, 14, 76); for (let i = 0; i < 6; i++) k.hoop(275 - i * 20, 22, 60, 24, 0, 400 + i * 220, 0, { col: E, glow: 6, kind: 1 });
  k.ch = 2; k.cyl(20, 145, 900, 10, 0, 2140, 0, { ...S, col: COL.hullLight }).cladCyl(30, 140, 850, 0, 2140, 0, 90, 10, 46).lamp(34, 0, 2610, 0);
  for (let i = 0; i < 3; i++) { k.ch = 3 + i; k.at(0, 0, 0, 0, i / 3 * TAU, 0, () => { k.box(210, 1900, 300, 0, 900, 640, { ...S, rx: -.42, col: COL.hullLight, taper: .5 }); k.at(0, 900, 640, -.42, 0, 0, () => k.clad(170, 1800, 240, 0, 0, 0, 130, 14, 80).box(20, 1700, 10, 0, 0, 142, { col: G, glow: 4 })); k.box(320, 420, 420, 0, 60, 1040, { solid: 1, col: COL.hullDark }).clad(320, 420, 420, 0, 60, 1040, 60, 16, 90); }); }
  k.ch = 0; const drop = r => -r * r / (2 * WORLD.planetR);
  for (const [r0, r1, h] of [[1290, 1950, 60], [1940, 2700, 34]]) k.cyl(r0 + 60, r1, h, 40, 0, drop(r1) + h * .8, 0, { mat: 0, col: COL.hullDark, tone: .8 }).cyl(r1, r1 + 60, 420, 40, 0, drop(r1) - 180 + h * .3, 0, { mat: 0, col: COL.hullDark, tone: .6 }); // terraces
  for (let i = 0, m = DTN(760); i < m; i++) { const sec = Math.floor(R() * 9), f = R(), r = 1330 + Math.pow(R(), 1.3) * 1500, a = (sec + .09 + f * .82) / 9 * TAU + .2, h = Math.pow(R(), 2.2) * 420 * (1.35 - r / 3000) + 40, w = rnd(22, 74) * (DT < .3 ? 2 : 1); k.box(w, h + 160, w * rnd(.6, 2), Math.sin(a) * r, drop(r) + h / 2 - 20, Math.cos(a) * r, { ry: a, taper: rnd(.7, 1) }); }
  for (let i = 0; i < 9; i++) { const a = i / 9 * TAU + .2; for (let j = 0; j < 5; j++) { const r = 1500 + j * 300; k.box(10, 14, 290, Math.sin(a) * r, drop(r) + 78 - j * 6, Math.cos(a) * r, { ry: a, rx: r / WORLD.planetR, col: G, glow: 2.4 }); } }
  k.ch = 0; for (const [q, y] of [[1320, 60], [1950, 40], [2680, 4]]) k.hoop(q, 8, 10, 60, 0, drop(q) + y + 40, 0, { col: G, glow: 3 }); k.ch = 1; k.masts(10, 0, 1690, 0, 120, 80, 260);
  return { kit: k, name: 'Core tap', size: 2600, r: 2700, weak: [[0, 200, 0, 0]], order: [[2], [3, 1], [4, 5]], beam: { from: V(0, 200, 0), len: 7500, w: 330, rx: 0, col: COL.magma, k: 1.1 } };
}
// Ring segment. Local frame: X along the ring, Z outward, origin on the ring line. Long parts are split so they follow the arc.
function ringSegment(lv) {
  const near = lv > 1, k = new Kit(); DT = near ? (lv > 2 ? 1 : .5) : .2;
  const run = (w, h, y, z, o, n = lv ? 4 : 2) => { for (let i = 0; i < n; i++) { const x = (i + .5) / n * SL - SL / 2; k.ch = (z < 0 ? 0 : 4) + Math.min(3, Math.floor(i / n * 4)); k.box(SL / n + 4, h, w, x, y, z, o); } };
  for (const s of [-1, 1]) { run(430, 380, 0, s * 800, { col: COL.hullMid, tone: 1, solid: lv > 0, open: 1 }); if (lv) run(240, 470, 0, s * 800, { col: COL.hullLight, tone: .8 }); run(14, 20, 60, s * 1022, { col: G, glow: 3.4 }); if (near) { run(8, 10, 243, s * 684, { col: G, glow: 3 }); run(8, 10, -243, s * 684, { col: G, glow: 3 }); } }
  run(230, 90, 0, 0, { col: COL.hullDark, tone: 1 }); run(34, 12, 52, 0, { col: G, glow: 5 }); if (lv) run(34, 12, -52, 0, { col: G, glow: 3 });
  const X = (c, u) => (c - 1.5 + u - .5) * SL / 4;
  for (let c = 0; c < 4; c++) for (const s of [-1, 1]) {
    k.ch = c + (s < 0 ? 0 : 4); if (!lv && (c + (s > 0 ? 1 : 0)) % 2) continue;
    for (let i = 0; i < (near ? 3 : 1); i++) { const x = X(c, (i + .5) / (near ? 3 : 1)); k.box(near ? 60 : 120, near ? 70 : 60, 620, x, 0, s * 380, { col: COL.hullDark }); if (near) { k.box(18, 24, 660, x + 90, 0, s * 380, { ry: s * .5, mat: 2 }).box(18, 24, 660, x - 90, 0, s * 380, { ry: -s * .5, mat: 2 }); k.box(16, 412, 456, x, 0, s * 800, { col: COL.hullLight }); } }
    if (near) {
      k.clad(SL / 4 - 30, 380, 430, X(c, .5), 0, s * 800, 80, 16, 110); for (let i = 0; i < 5; i++) { const h = rnd(80, 420), d = R() < .6 ? 1 : -1; k.box(rnd(30, 90), h, rnd(40, 120), X(c, rnd(.05, .95)), d * (235 + h / 2), s * rnd(720, 880), { taper: d > 0 ? rnd(.4, .9) : 1 }); }
      const bx = X(c, rnd(.25, .75)), by = rnd(-60, 60); k.box(rnd(200, 420), 130, 160, bx, by, s * 1080, { col: COL.hullLight }).strip(8, [bx - 90, by + 70, s * 1130], [bx + 90, by + 70, s * 1130], 9).box(150, 60, 8, bx, by, s * 1162, { col: G, glow: 4 }); k.masts(4, X(c, .3), 235, s * 800, 100, 60, 260);
      const gx = X(c, rnd(.3, .7)); if (c % 2) k.at(gx, 0, s * 800, 0, 0, Math.PI / 2, () => k.hoop(330, 40, 70, 28, 0, 0, 0, { col: COL.hullLight }).hoop(352, 6, 20, 28, 0, 0, 0, { col: G, glow: 3 })); // docking collar around the tube
    } else for (let i = 0; i < 2; i++) { const h = rnd(150, 430); k.box(rnd(70, 160), h, 130, X(c, rnd(.1, .9)), (i ? 1 : -1) * (200 + h / 2), s * 800, {}); }
    if (c % 2 === (s > 0 ? 1 : 0)) k.lamp(near ? 34 : 60, X(c, .5), 300, s * 800);
  }
  if (near) k.occlude(5200); DT = 1;
  const Ro = WORLD.ringR; for (let i = 0; i < k.p.length; i += 3) { const a = k.p[i] / Ro, r = Ro + k.p[i + 2]; k.p[i] = Math.sin(a) * r; k.p[i + 2] = Math.cos(a) * r - Ro; } // bend
  return k.geo();
}

export function createStructures(ctx) {
  const low = !!ctx.q && ctx.q.ships < 2200, hq = !low; seed = 7; const { scene, camera, renderer } = ctx;
  const T = { win: windowTex(), plate: plateTex() }, calmQ = matchMedia('(prefers-reduced-motion:reduce)').matches;
  const shared = { uT: { value: 0 }, uCalm: { value: calmQ ? 1 : 0 } };
  const root = new THREE.Group(); scene.add(root);

  // ---------- Fires: one additive point cloud for all burning wounds ----------
  const FN = 128, fires = [], fP = new Float32Array(FN * 3), fS = new Float32Array(FN * 2), fG = new THREE.BufferGeometry();
  fG.setAttribute('position', new THREE.BufferAttribute(fP, 3)); fG.setAttribute('s', new THREE.BufferAttribute(fS, 2));
  const pxU = { value: 800 };
  const fM = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { h: pxU },
    vertexShader: 'attribute vec2 s;varying float k;uniform float h;void main(){vec4 p=modelViewMatrix*vec4(position,1.);k=s.y;gl_Position=projectionMatrix*p;gl_PointSize=clamp(s.x*h/max(1.,-p.z),0.,420.);if(s.y<=0.)gl_Position=vec4(2.,2.,2.,1.);}',
    fragmentShader: `varying float k;void main(){float d=length(gl_PointCoord-.5)*2.;float a=max(0.,1.-d);gl_FragColor=vec4((vec3(1.4,.34,.06)*a*a+vec3(3.,1.7,.7)*pow(a,7.))*k,1.);${END}}` });
  const fPts = new THREE.Points(fG, fM); fPts.frustumCulled = false; root.add(fPts);
  function fire(e, x, y, z, ch, size, life, k = 1, keep = false) { if (fires.length >= FN) fires.splice(Math.max(0, fires.findIndex(f => !f.keep)), 1); fires.push({ keep, e, l: V(x, y, z), ch, size, life, t: 0, k, ph: R() * 9 }); }

  // ---------- Entities ----------
  const qa = new THREE.Quaternion(), ax = V(), wv = V();
  function entity(type, model, geo, far, wires, index, name) {
    const uQ = { value: Array.from({ length: CH }, () => new THREE.Vector4(0, 0, 0, 1)) }, uP = { value: Array.from({ length: CH }, () => new THREE.Vector4()) }, uO = { value: Array.from({ length: CH }, () => new THREE.Vector4(0, 0, 0, 1)) }, uCharge = { value: 0 }, uLink = { value: 0 }, naval = type === 'carrier' || type === 'destroyer' || type === 'corvette', v4 = () => ({ value: Array.from({ length: WN }, () => new THREE.Vector4()) }), uHA = v4(), uHB = v4();
    const obj = new THREE.Group(), mat = hullMat(T, shared, { uQ, uP, uO, uCharge, uLink, uHA, uHB }, false, hq, naval), mesh = new THREE.Mesh(geo, mat); obj.add(mesh); mat.userData.wounds = () => uHA.value.map(o => o.w); root.add(obj); mesh.frustumCulled = true;
    const wm = wireMat(); Object.assign(wm.uniforms, { uQ, uP, uO }); const wire = new THREE.LineSegments(wires, wm); wire.visible = false; wire.renderOrder = 6; wire.frustumCulled = false; obj.add(wire);
    let beam = null; if (model.beam) { const b = model.beam; beam = new THREE.Mesh(beamGeo, beamMat(shared, T.plate, b.col, b.k, b.len)); beam.scale.set(b.w, b.len, b.w); beam.position.copy(b.from); beam.rotation.x = b.rx; beam.renderOrder = 4; obj.add(beam); }
    const n = Math.max(...model.kit.solids.map(s => s.ch), ...model.kit.a.filter((_, i) => i % 4 === 0).reduce((s, c) => s.add(c), new Set())) + 1;
    const ch = Array.from({ length: CH }, () => ({ off: false, t: 0, delay: 0, v: V(), w: V(), q: new THREE.Quaternion(), burn: 0, power: 1 }));
    let h = 1, dieT = 0, wireA = 0, analyzed = false; const inv = new THREE.Matrix4();
    let link = null, dome = null, hitT = 9; const farAt = model.size * (low ? 7 : 13);
    if (type === 'anchor' || type === 'citadel') { link = new THREE.Mesh(linkGeo, linkMat(shared)); link.frustumCulled = false; link.visible = false; link.renderOrder = 4; root.add(link); }
    if (type === 'tap') { dome = new THREE.Mesh(domeG ||= domeGeo(), domeMat(shared)); dome.visible = false; dome.renderOrder = 5; obj.add(dome); }
    const e = {
      linked: 0, linkFrom: null, aegis: 0, aegisR: DOME, aegisHit(p) { if (dome) { hitT = 0; } },
      type, name, index, obj, pos: obj.position, vel: V(), r: model.r, size: model.size, alive: true, charge: 0, mesh, near: !!model.near,
      weak: model.weak.map(() => V()), muzzle: model.muzzle ? V() : null,
      touch(o, p, rad = 0) {
        if (!e.alive || segDist2(o, p, obj.position) > (e.r + rad) ** 2) return null; // whole swept path misses the bounds
        inv.compose(obj.position, obj.quaternion, s1).invert(); wv.copy(o).applyMatrix4(inv); ax.copy(p).applyMatrix4(inv);
        const hit = trace(wv, ax, rad, q => { let d = 1e9; for (const s of model.kit.solids) { if (ch[s.ch].off) continue; const x = s.k === 'dish' ? dishD(s, q) : sdf(s, q); if (x < d) d = x; } return d; });
        return hit ? hit.applyQuaternion(obj.quaternion).add(obj.position) : null;
      },
      setDamage(x) { if (!e.alive) return; const o = h; h = x; [.75, .5, .25].forEach((lim, i) => { if (o > lim && x <= lim) model.order[i]?.forEach((c, j) => tear(c, j * .35, .05)); }); },
      destroy(dir) {
        if (!e.alive) return; e.alive = false; dieT = .001; for (const f of fires) if (f.e === e && f.keep) { f.keep = false; f.t = 1; f.life = rnd(8, 18); } h = 0; if (beam) beam.userData.off = true;
        for (let c = 0; c < n; c++) tear(c, .1 + c / n * 1.1, .055, dir); fire(e, 0, 0, 0, 0, model.size * 1.5, 2.6, 2.2); for (let i = 0; i < 7; i++) { const c = Math.floor(R() * n), p = piv[c]; fire(e, p.x * rnd(.6, 1.1), p.y * rnd(.6, 1.1), p.z * rnd(.6, 1.1), c, model.size * rnd(.12, .3), rnd(6, 16)); }
      },
      setAnalyzed(b) { analyzed = !!b; },
      reset() { e.wounds.length = 0; e.lame = false; uHA.value.forEach(o => o.set(0, 0, 0, 0)); h = 1; dieT = 0; wireA = 0; analyzed = false; e.alive = true; e.charge = 0; e.linked = e.aegis = uLink.value = 0; if (dome) dome.material.uniforms.v.value = 0; e.vel.set(0, 0, 0); obj.visible = true; for (let i = fires.length - 1; i >= 0; i--) if (fires[i].e === e) fires.splice(i, 1); ch.forEach(c => { c.off = false; c.t = c.delay = c.burn = 0; c.power = 1; c.v.set(0, 0, 0); c.q.identity(); }); uO.value.forEach(o => o.set(0, 0, 0, 1)); uQ.value.forEach(o => o.set(0, 0, 0, 1)); uP.value.forEach((o, i) => { const p = piv[i]; o.set(p.x, p.y, p.z, 0); }); if (beam) { beam.userData.off = false; beam.material.uniforms.a.value = 1; } step(0, 0); },
      /** visual strength of the link, eased */ get linkGlow() { return uLink.value; },
      get wrecked() { return dieT > 0; }, naval, wounds: [], lame: false,
      // The probe went through at p (world), flying along d. Cuts the hole from the plate it entered by to the plate it left by, and returns both, in the world
      pierce(p, d) {
        const L = model.size, qi = obj.quaternion.clone().invert(), D = d.clone().applyQuaternion(qi), m = p.clone().sub(obj.position).applyQuaternion(qi); m.addScaledVector(D, -m.dot(D)); // closest to the middle
        m.set(clamp(m.x, -L * .05, L * .05), clamp(m.y, -L * .03, L * .03), clamp(m.z, -L * .3, L * .3)); const size = L * (type === 'carrier' ? .034 : .042), along = Math.abs(D.z) > .8;
        if (!along) for (let i = 0; i < 6 && e.wounds.some(w => Math.abs((w.a.z + w.b.z) / 2 - m.z) < L * .11); i++) m.z = rnd(-.32, .32) * L; // never the same place twice
        let a = null, b = null; const w0 = V(); for (let s = -L * .7; s <= L * .7; s += 6) { w0.copy(m).addScaledVector(D, s); let in_ = false; for (const q of model.kit.solids) if (sdf(q, w0) < 3) { in_ = true; break; } if (in_) { a ||= w0.clone(); b = w0.clone(); } }
        a ||= m.clone().addScaledVector(D, -size); b ||= m.clone().addScaledVector(D, size); const i = e.wounds.length % WN, w = { a: a.clone(), b: b.clone(), t: 0, i, size }; a.addScaledVector(D, -size); b.addScaledVector(D, size); e.wounds.push(w); uHA.value[i].set(a.x, a.y, a.z, size); uHB.value[i].set(b.x, b.y, b.z, 1);
        fire(e, w.a.x, w.a.y, w.a.z, 0, L * .1, 1e9, .8, true); fire(e, w.b.x, w.b.y, w.b.z, 0, L * .17, 1e9, 1.1, true); return { a: e.world(w.a), b: e.world(w.b) };
      },
      tear() { for (const w of e.wounds) { w.torn = true; w.t = 0; } }, // the holes open up until the hull gives way
      world: l => l.clone().applyQuaternion(obj.quaternion).add(obj.position),
      flare: s => fire(e, rnd(-.03, .03) * model.size, rnd(-.03, .03) * model.size, s * model.size * .85, 0, model.size * .3, .9, 2.4)
    };
    // chunk pivots: mean vertex position, or a given spin centre
    const piv = Array.from({ length: CH }, () => V()), cn = new Array(CH).fill(0); { const { p, a } = model.kit; for (let i = 0; i < p.length; i += 3) { const c = a[i / 3 * 4]; piv[c].x += p[i]; piv[c].y += p[i + 1]; piv[c].z += p[i + 2]; cn[c]++; } piv.forEach((v, i) => cn[i] && v.divideScalar(cn[i])); }
    const spin = new Map((model.spin || []).map(s => [s.ch, s])); for (const s of spin.values()) piv[s.ch].set(...s.center);
    function tear(c, delay, k, dir) {
      const o = ch[c]; if (o.off && !dir) return; const p = piv[c], first = !o.off; o.off = true; if (first) { o.t = 0; o.delay = delay; }
      v0.copy(p).setLength(p.lengthSq() > 1 ? 1 : 0); v0.x += rnd(-.5, .5); v0.y += rnd(-.5, .5); v0.z += rnd(-.5, .5); o.v.addScaledVector(v0, model.size * k * rnd(.6, 1.3)); if (dir) o.v.addScaledVector(ax.copy(dir).applyQuaternion(qa.copy(obj.quaternion).invert()).normalize(), model.size * .05);
      if (first) o.w.set(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).multiplyScalar(.34 * Math.min(1, 1500 / model.size + .25));
      if (!dir) for (let i = 0; i < 2; i++) fire(e, p.x * rnd(.5, .9), p.y * rnd(.6, .95), p.z * rnd(.5, .9), 0, model.size * rnd(.05, .12), rnd(14, 30));
    }
    function step(dt, t) {
      uCharge.value += (clamp(e.charge, 0, 1) - uCharge.value) * Math.min(1, dt * 14); if (dieT > 0) dieT += dt;
      for (let c = 0; c < n; c++) {
        const o = ch[c], O = uO.value[c], Q = uQ.value[c], P = uP.value[c];
        if (o.off && (o.delay -= dt) <= 0) {
          o.t += dt; const f = Math.exp(-.045 * dt); o.v.multiplyScalar(f); O.x += o.v.x * dt; O.y += o.v.y * dt; O.z += o.v.z * dt;
          const a = o.w.length() * dt; if (a > 0) { qa.setFromAxisAngle(ax.copy(o.w).normalize(), a); o.q.premultiply(qa); Q.set(o.q.x, o.q.y, o.q.z, o.q.w); }
          o.burn = Math.min(1, o.t * 3) * (.2 + .8 * Math.exp(-o.t / 6)); o.power = Math.max(0, 1 - o.t * 1.6);
        } else if (!o.off) { o.burn = h < .98 ? (1 - h) * .5 : 0; o.power = e.lame ? calmQ ? .1 : Math.sin(t * 23 + c * 5) * Math.sin(t * 3.1 + c * 2 + index) > .72 ? .55 : .05 : h > .8 ? 1 : .35 + h * .8; const s = spin.get(c); if (s) { qa.setFromAxisAngle(ax.set(0, 1, 0), s.y * t); o.q.copy(qa); Q.set(qa.x, qa.y, qa.z, qa.w); } }
        P.w = o.burn; O.w = o.power;
      }
      for (const w of e.wounds) { w.t += dt; if (w.torn) uHA.value[w.i].w = Math.min(w.size * 2.6, uHA.value[w.i].w + w.size * 2.2 * dt); if (w.t < 60) uHB.value[w.i].w = .2 + .8 * Math.exp(-w.t / 7); }
      wireA += ((analyzed && e.alive ? 1 : 0) - wireA) * Math.min(1, dt * 3); wire.visible = wireA > .02; wm.uniforms.a.value = wireA;
      if (beam) { const a = beam.material.uniforms.a; if (beam.userData.off) a.value = Math.max(0, a.value - dt * 1.4); beam.visible = a.value > .01; }
      const d2 = obj.position.distanceToSquared(camera.position), f = mesh.geometry === far; if (f ? d2 < (farAt * .92) ** 2 : d2 > farAt * farAt) mesh.geometry = f ? geo : far;
      if (link) { const on = e.alive ? clamp(e.linked, 0, 1) : 0; uLink.value += (on - uLink.value) * Math.min(1, dt * (on ? 1.2 : 2.6)); if (uLink.value < .004) uLink.value = 0; const u = link.material.uniforms; if (e.linkFrom) { u.A.value.copy(e.linkFrom.pos); u.B.value.copy(obj.position); } link.visible = uLink.value > .004 && !!e.linkFrom; u.a.value = uLink.value * (on ? 1 : calmQ ? .6 : .45 + .55 * Math.sin(t * 31)); }
      if (dome) { const u = dome.material.uniforms, on = e.alive ? clamp(e.aegis, 0, 1) : 0; u.v.value += clamp(on - u.v.value, -dt * .9, dt * .45); hitT += dt; u.ht.value = hitT; dome.visible = u.v.value > .004; }
      model.weak.forEach((w, i) => local(w, e.weak[i])); if (e.muzzle) local(model.muzzle, e.muzzle);
    }
    function local(w, out) { const c = w[3], Q = uQ.value[c], O = uO.value[c], p = piv[c]; out.set(w[0], w[1], w[2]).sub(p).applyQuaternion(qa.set(Q.x, Q.y, Q.z, Q.w)).add(p); out.x += O.x; out.y += O.y; out.z += O.z; return out.applyQuaternion(obj.quaternion).add(obj.position); }
    e._step = step; e._chunk = local; e._piv = piv; return e;
  }
  const dishD = (s, p) => { l0.copy(p).applyMatrix4(s.inv); const h = Math.hypot(l0.x, l0.z), t = Math.min(h / s.a, 1), sl = 2 * s.b * t / s.a, y = (Math.abs(l0.y - s.b * t * t) - 14) / Math.sqrt(1 + sl * sl); return h > s.a ? Math.hypot(h - s.a, Math.max(0, Math.abs(l0.y - s.b) - 14)) : y; }; // thin paraboloid shell
  const linkGeo = new THREE.CylinderGeometry(1, 1, 1, 10, 24, true).translate(0, .5, 0); let domeG = null;
  const make = (type, build, count, names) => {
    const s0 = seed; DT = low ? .5 : 1; const model = build(); model.kit.occlude(model.size); const g = model.kit.geo(), w = model.kit.wires();
    seed = s0; DT = .13; const far = build().kit.geo(); DT = 1; g.boundingSphere.radius *= 3; far.boundingSphere.copy(g.boundingSphere);
    model.kit.i = model.kit.n = model.kit.u = null; return Array.from({ length: count }, (_, i) => entity(type, model, g, far, w, i, names ? names(i) : model.name));
  };
  const L = 'ABCDEF', anchors = make('anchor', anchorModel, 4, i => 'Shield anchor ' + L[i]), relays = make('relay', relayModel, 3, i => 'Command relay ' + (i + 1)), [citadel] = make('citadel', citadelModel, 1, () => 'The Citadel');
  const wardens = make('warden', wardenModel, 6, i => 'Warden ' + (i + 1)), carriers = make('carrier', carrierModel, 2, i => 'Carrier ' + (i + 1)), taps = make('tap', tapModel, 3, i => 'Core tap ' + (i + 1));
  const destroyers = make('destroyer', destroyerModel, 8, i => 'Destroyer ' + (i + 1)), corvettes = make('corvette', corvetteModel, 12, i => 'Corvette ' + (i + 1)), ships = [...destroyers, ...corvettes]; // the navy moves them; they are not in `all`, which is what stays and gets guarded
  for (const e of ships) { e.ship = true; }
  const all = [...anchors, ...relays, citadel, ...wardens, ...carriers, ...taps];

  // ---------- The ring ----------
  const NN = low ? 5 : 12, gN = ringSegment(low ? 2 : 3), gF = ringSegment(low ? 0 : 1), rm = hullMat(T, shared, { uCharge: { value: 0 }, uLink: { value: 0 } }, true, hq);
  const inst = (g, n) => { const im = new THREE.InstancedMesh(g, rm, n); im.frustumCulled = false; g.setAttribute('iBr', new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3)); im.count = 0; root.add(im); return im; };
  const iN = inst(gN, NN), iF = inst(gF, SEG);
  const segs = Array.from({ length: SEG }, (_, i) => { const a = i / SEG * TAU; return { a, home: V(Math.sin(a) * WORLD.ringR, 0, Math.cos(a) * WORLD.ringR), p: V(), q: new THREE.Quaternion(), qh: new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), a), v: V(), w: V(), br: 0, brV: 0, burn: 0, sag: 0, sagT: 0, burnT: 0, gone: false, delay: 0, d: 0 }; });
  let ringLive = false, collapsing = false, colT = 0; const near = new Set(), seen = new Uint8Array(SEG), cone = new THREE.Frustum(), cm = new THREE.Matrix4(), ball = new THREE.Sphere();
  // Can the camera see this segment, or is it outside the view or behind the planet? Broken ones spread out. Returns whether any answer changed
  function look() {
    const c = camera.position, R2 = (WORLD.planetR - 400) ** 2; let ch = false; cone.setFromProjectionMatrix(cm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    for (let i = 0; i < SEG; i++) {
      const s = segs[i], r = ball.radius = 3000 + s.br * 2400; ball.center.copy(s.p); let v = cone.intersectsSphere(ball);
      if (v && ctx.solid) { v0.copy(s.p).sub(c); const L = v0.length(), t = -c.dot(v0) / L; if (t > 0 && t < L - r) { const m = Math.sqrt(Math.max(0, c.lengthSq() - t * t)) + r; if (m * m < R2) v = false; } }
      if (seen[i] !== +v) { seen[i] = +v; ch = true; }
    }
    return ch;
  }
  function drawRing(force) {
    let ch = look() || force; for (const s of segs) s.d = s.p.distanceToSquared(camera.position);
    const ord = drawRing.o ||= segs.map((_, i) => i); ord.sort((a, b) => segs[a].d - segs[b].d); const lim = segs[ord[0]].d < (low ? 22000 : 45000) ** 2 ? NN : 0;
    for (let i = 0; i < NN; i++) if (i < lim !== near.has(ord[i])) { ch = true; break; } if (!ch) return;
    near.clear(); for (let i = 0; i < lim; i++) near.add(ord[i]); let a = 0, b = 0; const A = iN.geometry.attributes.iBr, B = iF.geometry.attributes.iBr;
    segs.forEach((s, i) => { if (!seen[i]) return; m0.compose(s.p, s.q, s1); if (near.has(i)) { A.setXYZ(a, s.br, s.burn, i); iN.setMatrixAt(a++, m0); } else { B.setXYZ(b, s.br, s.burn, i); iF.setMatrixAt(b++, m0); } });
    iN.count = a; iF.count = b; iN.instanceMatrix.needsUpdate = iF.instanceMatrix.needsUpdate = A.needsUpdate = B.needsUpdate = true;
  }
  const ringD = p => { // two habitat tubes and the central rail; broken segments are holes
    const h = Math.hypot(p.x, p.z), i = ((Math.round(Math.atan2(p.x, p.z) / TAU * SEG) % SEG) + SEG) % SEG, y = Math.abs(p.y), d = Math.abs(h - WORLD.ringR);
    const bx = (a, b) => Math.hypot(Math.max(a, 0), Math.max(b, 0)) + Math.min(Math.max(a, b), 0), f = Math.min(bx(Math.abs(d - 800) - 215, y - 180), bx(d - 115, y - 45));
    return segs[i].gone ? Math.max(f, 400) : f; // step across the hole
  };
  const ring = {
    segments: segs,
    touch(o, p, rad = 0) { if (collapsing) return null; const lim = 700 + rad; if (Math.min(o.y, p.y) > lim || Math.max(o.y, p.y) < -lim) return null; const hit = trace(o, p, rad, ringD); return hit; },
    breakAt(deg) {
      ringLive = true; const c = Math.round(deg / 360 * SEG); for (let j = -14; j <= 14; j++) { const s = segs[((c + j) % SEG + SEG) % SEG], k = Math.abs(j); if (k <= 2) { s.gone = true; s.brV = rnd(.10, .17) * (1 - k * .15); s.delay = k * .35 + .1; s.v.copy(s.home).normalize().multiplyScalar(rnd(-60, 40)); s.v.y = rnd(-40, 40); s.burnT = 1; s.w.set(rnd(-1, 1), rnd(-.4, .4), rnd(-1, 1)).multiplyScalar(.05); } else if (!s.gone) { s.delay = k * .3; s.sagT = Math.max(s.sagT, ((15 - k) / 12) ** 2 * 1100); s.sagS ??= deg; s.burnT = Math.max(s.burnT, k < 9 ? (9 - k) / 9 * .85 : 0); } }
    },
    collapse() { if (collapsing) return; collapsing = ringLive = true; colT = 0; for (const s of segs) { s.delay = rnd(0, 7) + Math.abs(Math.sin(s.a * 1.5)) * 5; const n1 = Math.sin(s.a * 3 + 1.3) * .6 + Math.sin(s.a * 7 + .4) * .5, n2 = Math.sin(s.a * 5 + 2.1) * .6 + Math.sin(s.a * 11) * .4; /* neighbours move alike, so long arcs hold together */ s.vT = V(rnd(-1, 1), rnd(-1, 1) + n2 * 6, rnd(-1, 1)).multiplyScalar(55).addScaledVector(s.home, (n1 - .35) * 750 / WORLD.ringR).add(V(s.home.z, 0, -s.home.x).multiplyScalar(.003 + n2 * .003)); s.wT = V(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).multiplyScalar(R() < .3 ? .16 : .045); s.burnT = Math.max(s.burnT, rnd(.4, .9)); s.brT = R() < .3 ? rnd(.05, .11) : rnd(.006, .03); } }
  };
  function stepRing(dt) {
    if (!ringLive) return drawRing(false); if (collapsing) colT += dt;
    for (const s of segs) {
      if ((s.delay -= dt) > 0) continue;
      if (collapsing && !s.gone2) { s.gone2 = s.gone = true; s.v.add(s.vT); s.w.add(s.wT); s.brV = Math.max(s.brV, s.brT); }
      s.burn += (s.burnT - s.burn) * Math.min(1, dt * 1.2); if (s.gone) s.burnT += (.25 - s.burnT) * Math.min(1, dt * .09); s.sag += (s.sagT - s.sag) * Math.min(1, dt * .16);
      if (s.gone) { s.br += s.brV * dt; s.brV *= Math.exp(-.03 * dt); s.home.addScaledVector(s.v, dt); const a = s.w.length() * dt; if (a > 0) s.qh.premultiply(qa.setFromAxisAngle(ax.copy(s.w).normalize(), a)); }
      s.p.copy(s.home); s.q.copy(s.qh); if (s.sag > .5) { const k = 1 - s.sag / WORLD.ringR; s.p.x *= k; s.p.z *= k; s.p.y -= s.sag * .55; s.q.multiply(qa.setFromAxisAngle(ax.set(1, 0, 0), s.sag * .00022)); }
    }
    drawRing(true);
  }

  // ---------- Lights: traffic on the ring, around the Citadel and the anchors; elevator lines down to the surface ----------
  const lU = { uT: shared.uT, r: { value: 1 }, al: { value: new Float32Array(8).fill(1) } };
  {
    const N = ctx.q && ctx.q.ships < 2000 ? 700 : 1200, C = [], A = [], K = [], c = new THREE.Color(), put = (x, y, z, r, h, ph, w, col, k, g) => { C.push(x, y, z); A.push(r, h, ph, w); c.set(col).multiplyScalar(k); K.push(c.r, c.g, c.b, g); };
    for (let i = 0; i < N; i++) { const f = i / N;
      if (f < .62) put(0, 0, 0, WORLD.ringR + pick([-1250, -300, 300, 1250, 1500]) + rnd(-60, 60), rnd(-260, 260), rnd(0, TAU), (R() < .5 ? -1 : 1) * rnd(250, 900) / WORLD.ringR, pick([G, COL.gold, 0xffffff, COL.danger]), rnd(.7, 2.4), 0);
      else if (f < .84) put(citadel0.x, citadel0.y, citadel0.z, rnd(2600, 7200), (R() + R() + R() - 1.5) * 4200 - 600, rnd(0, TAU), (R() < .5 ? -1 : 1) * rnd(120, 420) / 5000, pick([G, COL.gold, 0xffffff]), rnd(.7, 2.2), 1);
      else { const j = i % 4, p = LAYOUT.anchors[j].at; put(p.x, p.y, p.z, rnd(1700, 4200), rnd(-1500, 1500), rnd(0, TAU), (R() < .5 ? -1 : 1) * rnd(100, 260) / 2500, pick([G, 0xffffff]), rnd(.7, 2), 2 + j); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('a', new THREE.Float32BufferAttribute(A, 4)); g.setAttribute('k', new THREE.Float32BufferAttribute(K, 4));
    const pts = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { ...lU, h: pxU },
      vertexShader: 'attribute vec4 a,k;uniform float uT,r,h,al[8];varying vec3 c;void main(){float t=a.z+a.w*uT;vec4 p=modelViewMatrix*vec4(position+vec3(sin(t)*a.x,a.y+sin(t*3.+a.z*9.)*60.,cos(t)*a.x),1.);float d=-p.z;gl_Position=projectionMatrix*p;gl_PointSize=clamp(30.*h/max(1.,d),1.3*r,9.*r);c=k.rgb*al[int(k.w+.5)]*(.16+.84*smoothstep(110000.,15000.,d));}',
      fragmentShader: `varying vec3 c;void main(){float d=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(c*max(0.,1.-d*d),1.);${END}}` })); pts.frustumCulled = false; root.add(pts);
    const P = [], U = []; for (let i = 0; i < 24; i++) { const a = (i + .5) / 24 * TAU, o = [Math.sin(a), Math.cos(a)]; for (let j = 0; j < 8; j++) for (const e of [j, j + 1]) { const r = lerp(WORLD.ringR - 1000, WORLD.planetR, e / 8); P.push(o[0] * r, 0, o[1] * r); U.push(e / 8, i * .37); } }
    const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); lg.setAttribute('u', new THREE.Float32BufferAttribute(U, 2));
    const spokes = new THREE.LineSegments(lg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: lU, vertexShader: 'attribute vec2 u;varying vec2 v;varying float d;void main(){v=u;vec4 p=modelViewMatrix*vec4(position,1.);d=-p.z;gl_Position=projectionMatrix*p;}',
      fragmentShader: `uniform float uT,al[8];varying vec2 v;varying float d;void main(){float f=fract(v.x*2.-uT*.05+v.y);float g=fract(v.x*3.+uT*.04+v.y*3.);gl_FragColor=vec4((vec3(.5,.26,.1)*.32+vec3(2.2,1.3,.6)*(smoothstep(.96,1.,f)+smoothstep(.97,1.,g)))*al[0]*smoothstep(230000.,20000.,d),1.);${END}}` })); spokes.frustumCulled = false; root.add(spokes);
  }

  function place() {
    anchors.forEach((e, i) => { const l = LAYOUT.anchors[i]; e.obj.position.copy(l.at); e.obj.rotation.set(0, l.a * Math.PI / 180, 0); });
    relays.forEach((e, i) => { const l = LAYOUT.relays[i]; e.obj.position.copy(l.at); e.obj.rotation.set(0, l.a * Math.PI / 180, 0); });
    citadel.obj.position.copy(LAYOUT.citadel.at); citadel.obj.rotation.set(0, 0, 0);
    taps.forEach((e, i) => { const p = LAYOUT.taps[i].at; e.obj.position.copy(p); e.obj.quaternion.setFromUnitVectors(V(0, 1, 0), V().copy(p).normalize()); });
    wardens.forEach((e, i) => { const a = (i / 6 * 360 - 150) * Math.PI / 180, r = 66000; e.obj.position.set(Math.sin(a) * r, (i % 2 ? 1 : -1) * 5000, Math.cos(a) * r); e.obj.rotation.set(0, a, 0); });
    carriers.forEach((e, i) => { const a = (i ? 48 : -48) * Math.PI / 180; e.obj.position.set(Math.sin(a) * 65000, -4500, Math.cos(a) * 65000); e.obj.rotation.set(0, a + 1.3, 0); });
  }
  const S = {
    ring, anchors, relays, citadel, wardens, carriers, taps, destroyers, corvettes, ships, all, root,
    update(dt, t) {
      shared.uT.value = t; renderer.getDrawingBufferSize(S._sz ||= new THREE.Vector2()); pxU.value = S._sz.y / (2 * Math.tan(camera.fov * Math.PI / 360)); lU.r.value = renderer.getPixelRatio();
      for (const e of all) if (e.obj.visible) e._step(dt, t); for (const e of ships) if (e.obj.visible) e._step(dt, t); stepRing(dt);
      const al = lU.al.value, ease = (i, on) => { al[i] += ((on ? 1 : 0) - al[i]) * Math.min(1, dt * .7); }; ease(0, !collapsing); ease(1, citadel.alive); anchors.forEach((a, i) => ease(2 + i, a.alive));
      for (let i = fires.length - 1; i >= 0; i--) { const f = fires[i]; f.t += dt; if (f.t > f.life) fires.splice(i, 1); }
      for (let i = 0; i < FN; i++) { const f = fires[i]; if (!f || !f.e.obj.visible) { fS[i * 2 + 1] = 0; continue; } f.e._chunk([f.l.x, f.l.y, f.l.z, f.ch], wv).toArray(fP, i * 3); const k = f.t / f.life, fl = calmQ ? 1 : .82 + .18 * Math.sin(t * 13 + f.ph) * Math.sin(t * 7.3 + f.ph * 2); fS[i * 2] = f.size * (.6 + .4 * Math.min(1, f.t * 4)) * fl; fS[i * 2 + 1] = f.k * (f.keep ? .62 + .38 * Math.exp(-f.t / 6) : 1 - k) * Math.min(1, f.t * 8); }
      fG.attributes.position.needsUpdate = fG.attributes.s.needsUpdate = true;
    },
    reset() {
      place(); fires.length = 0; for (const e of all) e.reset(); for (const e of ships) e.reset(); collapsing = ringLive = false; lU.al.value.fill(1);
      segs.forEach(s => { s.home.set(Math.sin(s.a) * WORLD.ringR, 0, Math.cos(s.a) * WORLD.ringR); s.qh.setFromAxisAngle(ax.set(0, 1, 0), s.a); s.p.copy(s.home); s.q.copy(s.qh); s.v.set(0, 0, 0); s.w.set(0, 0, 0); s.br = s.brV = s.burn = s.burnT = s.sag = s.sagT = s.delay = 0; s.gone = s.gone2 = false; }); drawRing(true);
    }
  };
  S.reset(); return S;
}
const citadel0 = LAYOUT.citadel.at;
