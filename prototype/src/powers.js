// What the probe can do to a target besides hitting it. A power is placed on the strike's line while time stands still
// and takes effect when the probe gets there. strike.js decides when, this module does it.
import * as THREE from 'three';
import { COL, calm } from './config.js';
import { T, POWERS, ANSWER } from './rules.js';

const V = () => new THREE.Vector3(), a = V(), b = V(), clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

export function createPowers(g, scene) {
  const { F, X, A, H } = g, wells = [], crush = [], minds = []; // minds: formations we turned that may pass the thought on
  const N = g.powers = {
    owned: () => Object.keys(POWERS).filter(id => g.has(id)),
    // Why a power cannot go on a target; '' if it can
    refuse(id, x) { if (g.axiom.on) return g.axiom.refuse(id, x); return x.e?.type === 'tap' ? 'Not on a core tap' : POWERS[id].only === 'fleet' && !x.f && !g.has('mole') ? 'Only on a formation' : ''; },
    reset() { for (const w of wells) scene.remove(w.m); wells.length = crush.length = minds.length = 0; },
    turn(f, time, jumps = T.spreadMax) { F.subvert(f, time); X.shock(f.center, f.radius * 1.4, 1.2, COL.probe); if (g.has('spread') && jumps > 0) minds.push({ f, time, jumps }); },
    held: f => wells.some(w => w.p.distanceTo(f.center) < T.wellR),
    shred(p, r, max) { let n = 0; F.within(p, r, i => { if (n++ < max) crush.push({ i, p: p.clone() }); }); },
    open: (p, life) => open(p, life),
    fire(x, p) {
      const met = g.net.answered(x.p, x); g.net.see(ANSWER[x.p], T.answer.seen);
      if (x.p === 'well') open(p);
      else if (x.p === 'turn' && x.e) { x.e.sub = T.moleTime; x.e.chg = x.e.burst = x.e.charge = 0; g.link(); X.shock(p, x.e.r * 2, 1.2, COL.probe); A.play('scanDone'); H.say(`${x.e.name || 'It'} is yours for ${T.moleTime} seconds`, 2.4, 'good'); }
      else if (x.p === 'turn') { N.turn(x.f, T.turnTime * (met ? T.answer.codes : 1)); A.play('scanDone'); g.radio('turned', 20, true); }
      else if (x.p === 'slip') { // out of reach for a moment: whatever held the probe holds nothing
        for (const w of g.S.wardens) if (w.tether) { w.tether = false; A.play('tetherBreak'); }
        if (met) { const n = Math.max(0, Math.min(T.answer.netHold, T.answer.netMax - g.contain)); g.contain += n; g.pain += n; H.say('Nets. Slip through a station, or a formation that is cut off', 2.6, 'danger'); } else g.contain = Math.max(0, g.contain - T.slipFree);
        X.shock(p, 700, .7, met ? COL.amber : COL.probe); A.play('gate'); if (x.f && g.has('spook')) g.nerve.frighten(x.f, T.spookFear); }
      else if (x.p === 'mass') { X.shock(p, 3200, 1.1, COL.ember); A.play('bigRam', { k: 1.3 }); g.shake = 1; }
    },
    update(dt) {
      for (let i = minds.length - 1; i >= 0; i--) { // the thought is over: it jumps to whoever is nearest
        const o = minds[i]; if (o.f.subverted > 0 && o.f.alive) continue; minds.splice(i, 1); let best = null, m = T.spreadR;
        for (const f of F.formations) if (f !== o.f && f.alive > 3 && !(f.subverted > 0)) { const d = f.center.distanceTo(o.f.center); if (d < m) { m = d; best = f; } } if (best) N.turn(best, o.time, o.jumps - 1);
      }
      for (let i = wells.length - 1; i >= 0; i--) {
        const w = wells[i]; w.t += dt; const u = w.t / w.life, grow = Math.min(1, w.t / .5);
        if (u >= 1) { collapse(w); scene.remove(w.m); wells.splice(i, 1); continue; }
        F.pull(w.p, T.wellR * grow, T.wellSpeed, dt); const U = w.m.material.uniforms; U.t.value = w.t; U.k.value = grow * (1 - Math.max(0, u - .94) / .06);
        for (const s of X.foe.live) { const l = a.copy(w.p).sub(s.p).length(); if (l < T.wellR * .6) { const v = s.v.length(); s.v.addScaledVector(a.divideScalar(l + 1), v * 2.2 * dt).setLength(v); if (l < 260) s.life = 0; } }
        if (g.has('tidal')) for (const e of g.solid) if (e.alive && e.pos.distanceTo(w.p) < T.wellR * T.tideR) g.damage(e, { amount: T.tide * dt, type: 'well', point: e.pos });
        for (const o of g.S.wardens) if (o.tether && o.pos.distanceTo(w.p) < T.wellR) { o.tether = false; A.play('tetherBreak'); }
      }
      for (let n = calm ? 6 : 14; n-- && crush.length;) { const c = crush.pop(); if (F.get(c.i, a, b)) F.kill(c.i, a.sub(c.p).multiplyScalar(4).clampLength(0, 2600), 'wave'); }
    }
  };
  const geo = new THREE.PlaneGeometry(2, 2);
  // Always faces the camera. Black middle, a thin ring of trapped light, streaks that wind inward
  const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { t: { value: 0 }, k: { value: 0 }, R: { value: T.wellLook } },
      vertexShader: 'varying vec2 q;uniform float R,k;void main(){q=position.xy;vec4 c=modelViewMatrix*vec4(0.,0.,0.,1.);c.xy+=position.xy*R*(.35+.65*k);gl_Position=projectionMatrix*c;}',
      fragmentShader: `varying vec2 q;uniform float t,k;
        float h(float n){return fract(sin(n)*43758.5453);}float s(float x,float n){float i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(h(mod(i,n)),h(mod(i+1.,n)),f);}
        void main(){float r=length(q);if(r>1.)discard;float a=atan(q.y,q.x)/6.2831853+.5,w=a+.55*log(r+.02)+t*.35;
          float st=s(w*24.,24.)*s(w*57.+3.,57.);float fall=smoothstep(1.,.2,r);float hole=1.-smoothstep(.150,.162,r);
          float ring=exp(-pow((r-.172)/.010,2.))*2.4+exp(-pow((r-.2)/.035,2.))*.55;
          vec3 c=vec3(.78,.92,1.)*ring+mix(vec3(1.,.52,.22),vec3(.7,.88,1.),smoothstep(.75,.2,r))*pow(st,1.6)*fall*1.5;
          c*=(1.-hole)*k;gl_FragColor=vec4(c,max(hole,fall*fall*.55)*k);}` });
  const look = () => new THREE.Mesh(geo, mat.clone());
  function open(p, life = T.wellLife, last = false) {
    const m = look();
    m.position.copy(p); m.frustumCulled = false; m.renderOrder = 8; scene.add(m); wells.push({ p: p.clone(), t: 0, m, life, last }); A.play('shieldCollapse'); g.radio('well', 20, true);
  }
  function collapse(w) {
    let n = 0; F.within(w.p, T.wellCore, i => { crush.push({ i, p: w.p }); n++; }); X.shock(w.p, 5200, 1.5, COL.probe); X.explosion(w.p, 9, { ring: true, debris: true }); A.play('anchorDown', { dist: w.p.distanceTo(g.pos) }); g.shake = Math.max(g.shake, .5);
    if (n > 5) H.say(`${n} ships crushed`, 2.2, 'good'); if (g.has('after') && !w.last) open(w.p, w.life * T.again, true);
  }
  { const warm = look(); warm.visible = false; scene.add(warm); } // compiled with everything else, so the first well does not stutter
  N.wells = wells; return N;
}
