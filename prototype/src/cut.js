// The Cut: planes hung through the world, and the world taken apart along them. The rule of when one hangs is in axiom.js; this is only the picture.
// Nothing burns and nothing bursts. Two planes pass through, and what was one body is four, with faces as smooth as the probe.
import * as THREE from 'three';
const V = () => new THREE.Vector3(), ramp = (t, a, b) => { const x = Math.max(0, Math.min(1, (t - a) / (b - a))); return x * x * (3 - 2 * x); };

export function createCut({ group, U, SURF, OUT, R, globe, air, hide, hi }) {
  const C = { t: -1 }, x = V(), y = V(), z = V(), q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), M = new THREE.Matrix4();
  const world = 'varying vec3 o,p;varying vec2 u;void main(){o=position;u=uv;vec4 w=modelMatrix*vec4(position,1.);p=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}', light = { transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, vertexShader: world };
  // A plane: a sheet of light from corner to corner, and the line it draws where it enters the ground
  const sheetG = new THREE.CircleGeometry(1, 6), lineG = new THREE.CylinderGeometry(1, 1, .034, 192, 1, true), foils = [0, 1, 2].map(() => {
    const u = { k: { value: 0 }, a: { value: 1 }, c: { value: new THREE.Color() }, t: U.t }, sheet = new THREE.Mesh(sheetG, new THREE.ShaderMaterial({ ...light, uniforms: u, fragmentShader: `precision highp float;varying vec3 o,p;uniform float k,a,t;uniform vec3 c;void main(){vec2 h=abs(o.xy);float e=1.-max(h.y/.8660254,(h.x*.8660254+h.y*.5)/.8660254),g=fwidth(e);
      float line=smoothstep(g*2.5+.002,0.,e)*1.6+exp(-e*26.)*.35,rows=smoothstep(.9,1.,abs(fract(e*14.-t*.12)*2.-1.))*.10;gl_FragColor=vec4(c*(line+rows+.075)*smoothstep(0.,.25,k)*a,1.);${OUT}}` }));
    const line = new THREE.Mesh(lineG, new THREE.ShaderMaterial({ ...light, uniforms: u, fragmentShader: `precision highp float;varying vec2 u;uniform float k,a,t;uniform vec3 c;void main(){float d=abs(u.x-.5)*2.,s=1.-d,v=abs(u.y-.5)*2.;float on=step(s,k),tip=exp(-abs(s-k)*60.)*step(k,.999);gl_FragColor=vec4((mix(c,vec3(1.),.45)*exp(-v*v*60.)*2.4+c*exp(-v*4.)*.5+vec3(3.)*tip*exp(-v*v*9.))*on*a*smoothstep(1.,.7,v),1.);${OUT}}` }));
    for (const m of [sheet, line]) { m.frustumCulled = false; m.visible = false; m.renderOrder = 42; group.add(m); } return { u, sheet, line };
  });
  // n: which way it faces, from: a corner it hangs from, r: how far it reaches, k: how much of it is there, a: how bright, off: how far past the middle of the world it runs
  C.foil = (i, n, from, r, k = 1, a = 1, color = 0x4fb0ff, off = 0) => {
    const f = foils[i]; f.sheet.visible = !!n; f.line.visible = !!n && off < R * .99; if (!n) return; z.copy(n).normalize(); x.copy(from).addScaledVector(z, -from.dot(z)).normalize(); y.crossVectors(z, x); f.u.k.value = k; f.u.a.value = a; f.u.c.value.set(color);
    f.sheet.quaternion.setFromRotationMatrix(M.makeBasis(x, y, z)); f.sheet.scale.setScalar(r); f.sheet.position.copy(z).multiplyScalar(off); const s = Math.sqrt(Math.max(1, R * R - off * off)) * 1.011; f.line.quaternion.setFromRotationMatrix(M.makeBasis(y, z, x.negate())); f.line.scale.set(s, R, s); f.line.position.copy(f.sheet.position);
  };

  // The four pieces: the same ground as the whole globe, kept on one side of both planes, and two flat faces each
  const n1 = { value: V() }, n2 = { value: V() }, ct = { value: 0 }, discG = new THREE.CircleGeometry(R, hi ? 160 : 96), pieces = [[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([a, b]) => {
    const g = new THREE.Group(), s = { value: new THREE.Vector2(a, b) }, uniforms = { ...U, n1, n2, ct, s }, keep = 'uniform vec3 n1,n2;uniform vec2 s;uniform float ct;'; g.visible = false; group.add(g);
    const skin = new THREE.Mesh(globe.geometry, new THREE.ShaderMaterial({ uniforms, vertexShader: 'varying vec3 d,p,m;void main(){d=position;m=mat3(modelMatrix)*position;vec4 w=modelMatrix*vec4(position,1.);p=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}',
      fragmentShader: `precision highp float;varying vec3 d,p,m;${SURF}${keep}void main(){vec3 n=normalize(d);float a=dot(n,n1)*s.x,b=dot(n,n2)*s.y;if(a<0.||b<0.)discard;vec3 v=cameraPosition-p;float L=length(v);vec3 c=surface(n,normalize(m),v/L,L);c+=vec3(.5,.8,1.)*exp(-min(a,b)*220.)*1.6*exp(-ct*.16);gl_FragColor=vec4(c,1.);${OUT}}` })); skin.renderOrder = 40; g.add(skin);
    const faces = [0, 1].map(() => { const m = new THREE.Mesh(discG, new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms, vertexShader: world,
      fragmentShader: `precision highp float;varying vec3 o,p;${SURF}uniform float ct;
      void main(){if(o.y<0.)discard;float r=length(o)/${R}.;if(r>1.)discard;vec2 w=o.xy/${R}.;vec3 a=texture2D(det,w*1.3).rgb,b=texture2D(det,w*5.+a.xy*.2).rgb;float f=r+(a.x-.5)*.035;
      float core=smoothstep(.56,.50,f),inner=smoothstep(.235,.20,f),skinn=smoothstep(.965,.985,r),band=.5+.5*sin(f*62.+a.y*5.);
      vec3 c=hot(mix(.20,.50,smoothstep(.98,.54,f))*(.72+.4*a.z+.16*band));c=mix(c,hot(.84+.18*b.x+.06*band),core);c=mix(c,vec3(3.1,2.5,1.7)*(.85+.2*b.y),inner);c=mix(c,vec3(.10,.07,.055)*(.6+b.z),skinn);c+=vec3(.25,.6,1.)*smoothstep(.992,1.,r)*.9;
      float seam=exp(-o.y/${R}.*90.);c+=vec3(.5,.8,1.)*(seam+smoothstep(.985,1.,r)*.4)*exp(-ct*.16);c*=mix(1.,.62,smoothstep(8.,40.,ct));
      vec3 v=normalize(cameraPosition-p),n=normalize(cross(dFdx(p),dFdy(p)));if(dot(n,v)<0.)n=-n;c+=vec3(1.,.92,.8)*pow(max(dot(reflect(-v,n),sun),0.),90.)*1.4+vec3(.35,.5,.7)*pow(1.-max(dot(n,v),0.),4.)*.5;gl_FragColor=vec4(c,1.);${OUT}}` })); m.renderOrder = 40; g.add(m); return m; });
    return { g, a, b, faces };
  }), axis = V(), dir = V(), mid = V();

  C.sever = (a, b) => {
    n1.value.copy(a).normalize(); n2.value.copy(b).normalize(); axis.crossVectors(n1.value, n2.value).normalize(); C.t = 0;
    for (const p of pieces) p.faces.forEach((m, i) => { const n = i ? n2.value : n1.value, o = i ? n1.value : n2.value, side = i ? p.a : p.b; x.copy(o).addScaledVector(n, -o.dot(n)).normalize().multiplyScalar(side); m.quaternion.setFromRotationMatrix(M.makeBasis(z.crossVectors(x, n), x, n)); }); // +y of a face points into its own piece
  };
  C.reset = () => { C.t = -1; U.cut.value = 0; for (const p of pieces) p.g.visible = false; for (let i = 0; i < 3; i++) C.foil(i, null); };
  // First a slip of a few kilometres along each plane, so small that it looks like an error. Then the quarters part
  C.update = dt => {
    if (C.t < 0) return false; const t = ct.value = C.t += dt, on = t > 4; for (const p of pieces) p.g.visible = on; if (!on) return false; hide(); globe.visible = false; air.visible = t < 12; U.cut.value = ramp(t, 6, 11);
    const s1 = ramp(t, 4, 5.4) * .035, s2 = ramp(t, 6.2, 7.6) * .035, far = t < 8.5 ? 0 : .66 * (1 - Math.exp(-((t - 8.5) ** 2) / (60 + 14 * (t - 8.5))));
    for (const p of pieces) { dir.copy(n1.value).multiplyScalar(p.a).addScaledVector(n2.value, p.b).normalize(); mid.copy(dir).multiplyScalar(R * .5); z.crossVectors(dir, axis).normalize(); q.setFromAxisAngle(z, far * .55 * p.a).multiply(q2.setFromAxisAngle(axis, far * .32 * p.b));
      p.g.quaternion.copy(q); p.g.position.copy(mid).sub(x.copy(mid).applyQuaternion(q)).addScaledVector(dir, far * R).addScaledVector(axis, R * (s1 * p.a + s2 * p.b) + far * R * .22 * p.a * p.b).addScaledVector(n1.value, p.a * s1 * R * .22).addScaledVector(n2.value, p.b * s2 * R * .22); }
    return t > 8;
  };
  C.warm = on => { for (const p of pieces) p.g.visible = on; for (const f of foils) f.sheet.visible = f.line.visible = on; }; // compiled while loading, or the first plane would stutter
  C.reset(); return C;
}
