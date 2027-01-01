// The foil: a plane in which space has one dimension less. What touches it is not destroyed. It is drawn into the plane, every layer of it, and the plane grows by what it takes in.
// Only the picture; when a plane hangs, wakes and who gets caught is decided in axiom.js.
import * as THREE from 'three';
const V = () => new THREE.Vector3(), clamp = x => Math.max(0, Math.min(1, x)), ease = x => { x = clamp(x); return x * x * (3 - 2 * x); };
const START = 3, SINK = 20, GROW = 25, WIDE = 4.6; // s until it takes the first of it, until the last is in, until the picture stops growing; its final size in planet radii

export function createFlat({ group, U, SURF, OUT, R, globe, air, hide }) {
  const n = { value: V() }, bx = { value: V() }, by = { value: V() }, f = { value: 0 }, F = { t: -1, radius: 0, n: n.value, sunk: 0 }, M = new THREE.Matrix4();
  // Both halves of the world sink towards the plane, and flare out where they meet it
  const ball = new THREE.SphereGeometry(R, 144, 128), turn = { value: new THREE.Matrix3() }, caps = [1, -1].map(s => { const m = new THREE.Mesh(ball, new THREE.ShaderMaterial({ uniforms: { ...U, n, f, turn, s: { value: s } }, // its rows lie along the plane, so that the edge is smooth
    vertexShader: `uniform vec3 n;uniform float f,s;uniform mat3 turn;varying vec3 d,p;varying float h;void main(){d=turn*position;h=position.y*s/${R}.-f;vec3 q=d-n*dot(d,n);float x=exp(-max(h,0.)/.10)*smoothstep(0.,.06,f);p=q*(1.+.27*x)+n*s*${R}.*max(h,-.02)*(1.-.35*f);gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,
    fragmentShader: `precision highp float;varying vec3 d,p;varying float h;uniform float f;${SURF}void main(){if(h<0.)discard;vec3 m=normalize(d),v=cameraPosition-p;float L=length(v);vec3 c=surface(m,m,v/L,L);float e=exp(-h*42.)*smoothstep(0.,.03,f);gl_FragColor=vec4(mix(c,c*.55+vec3(.55,.8,1.)*.5,e)+vec3(.6,.85,1.)*exp(-h*260.)*1.5*smoothstep(0.,.02,f),1.);${OUT}}` }));
    m.frustumCulled = false; m.visible = false; m.renderOrder = 40; group.add(m); return m; });
  // The picture. From the middle out: core, mantle, crust, then the whole ground from pole to pole, then sea and air as ice. Nothing is left out
  const sheet = new THREE.Mesh(new THREE.CircleGeometry(1, 160), new THREE.ShaderMaterial({ transparent: true, side: THREE.DoubleSide, uniforms: { ...U, n, bx, by, f }, vertexShader: 'varying vec2 o;void main(){o=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `precision highp float;varying vec2 o;uniform samplerCube surf,aux;uniform sampler2D det;uniform vec3 n,bx,by;uniform float t,f;float sq(float x){return x*x;}vec3 hot(float h){return vec3(2.6*h,.95*h*h,.34*h*h*h*h)*(.35+h);}
    void main(){float l=length(o);if(l>1.)discard;float r=l*${WIDE.toFixed(1)};vec3 a=texture2D(det,o*1.05+.13).rgb,b=texture2D(det,o*3.4+(a.xy-.5)*.35).rgb,g=texture2D(det,o*11.+(b.xy-.5)*.2).rgb;
      float q=r+((a.x-.5)*.55+(b.y-.5)*.16)*smoothstep(.1,1.1,r),w=((a.y-.5)*1.1+(b.z-.5)*.35)/max(r,.5);vec2 e=o/max(l,1e-4);e=mat2(cos(w),sin(w),-sin(w),cos(w))*e;
      float rings=.5+.5*sin(q*64.+a.z*9.+b.x*4.),fine=.5+.5*sin(q*210.+b.y*14.);
      vec3 c=mix(vec3(1.7,1.2,.62),hot(.62+.16*rings),smoothstep(.07,.17,q));c=mix(c,hot(mix(.54,.13,smoothstep(.3,1.25,q))*(.42+.78*rings+.3*(g.x-.5))),smoothstep(.34,.42,q));
      c=mix(c,vec3(.055,.042,.036)*(.5+rings),smoothstep(1.22,1.27,q)*(1.-smoothstep(1.34,1.40,q)));
      float lat=mix(-1.0,1.12,clamp((q-1.36)/2.3,0.,1.));vec3 d=(bx*e.x+by*e.y)*cos(lat)+n*sin(lat);vec4 s=textureCube(surf,d);float k=textureCube(aux,d).r;
      vec3 land=mix(s.rgb*s.rgb*1.5,vec3(.72,.78,.84),k*.36)+vec3(1.,.62,.26)*s.a*.5;land*=.74+.30*rings+.16*(fine-.5);c=mix(c,land,smoothstep(1.34,1.42,q));
      float ridge=pow(1.-abs(2.*b.x-1.),5.)+.7*pow(1.-abs(2.*g.y-1.),7.),out1=smoothstep(3.52,3.74,q);vec3 ice=mix(vec3(.05,.15,.27),vec3(.70,.88,1.),clamp(ridge*.75+.12*rings,0.,1.));c=mix(c,ice,out1);
      float edge=1.-smoothstep(3.75,4.5,q+(b.x-.5)*.5-ridge*.45);c+=vec3(.45,.75,1.)*exp(-sq((l-.985)/.012))*.5*(1.-smoothstep(.9,1.,f));
      float al=max(1.-out1,max(edge,ridge*.5*(1.-smoothstep(.9,1.,l))));gl_FragColor=vec4(c,al);if(al<.02)discard;${OUT}}` }));
  sheet.frustumCulled = false; sheet.visible = false; sheet.renderOrder = 41; group.add(sheet);

  F.wake = (dir, from) => { n.value.copy(dir).normalize(); bx.value.copy(from).addScaledVector(n.value, -from.dot(n.value)).normalize(); by.value.crossVectors(n.value, bx.value); turn.value.set(bx.value.x, n.value.x, -by.value.x, bx.value.y, n.value.y, -by.value.y, bx.value.z, n.value.z, -by.value.z); sheet.quaternion.setFromRotationMatrix(M.makeBasis(bx.value, by.value, n.value)); F.t = 0; F.radius = 0; };
  F.reset = () => { F.t = -1; F.radius = F.sunk = f.value = 0; sheet.visible = false; for (const m of caps) m.visible = false; };
  F.update = dt => {
    if (F.t < 0) return false; const t = F.t += dt; if (t < START) return false; hide(); const x = clamp((t - START) / SINK); F.sunk = f.value = Math.pow(x, 1.5); F.radius = R * WIDE * (.29 + .71 * ease((t - START) / GROW));
    globe.visible = false; air.visible = t < START + 1.4; U.cut.value = ease((t - START) / 1.4); for (const m of caps) m.visible = x < 1; sheet.visible = true; sheet.scale.setScalar(F.radius); return t > START + 2;
  };
  F.warm = on => { sheet.visible = on; for (const m of caps) m.visible = on; }; F.reset(); return F;
}
