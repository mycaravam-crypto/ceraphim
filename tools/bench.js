// What a frame costs, in fixed views with fixed dice: CPU time per part, and what is handed to the graphics card. Injected by tools/playtest.py, only when asked for.
// Frame times come from whatever draws here (usually software), so compare them only between two versions on the same machine.
window.bench = fill => {
  const G = game, g = G.g, V = g.pos.constructor, gl = G.renderer.getContext(), px = new Uint8Array(4), out = {}, cost = {}, info = G.renderer.info; let sd = 1;
  Math.random = () => (sd = sd * 16807 % 2147483647) / 2147483647; document.getElementById('restart').click(); G.auto = false;
  for (let i = 0, f = fill; f; i++) { const a = i * 2.4; f = g.F.spawn({ n: 60, at: new V(Math.sin(a) * (62000 + i % 7 * 900), (i % 11 - 5) * 900, Math.cos(a) * (62000 + i % 5 * 900)), shape: ['sphere', 'helix', 'ring', 'cone'][i % 4], kind: ['dart', 'dart', 'bulwark', 'sapper'][i % 4], order: 'patrol' }); }
  for (const [k, m] of [['F', 'update'], ['F', 'draw'], ['S', 'update']]) { const f = g[k][m]; g[k][m] = function (...a) { const t = performance.now(), r = f.apply(this, a); cost[k] = (cost[k] || 0) + performance.now() - t; return r; }; }
  let up = 0; const sub = gl.bufferSubData; gl.bufferSubData = function (t, o, a, s, l) { up += l ? l * a.BYTES_PER_ELEMENT : a.byteLength; return sub.apply(gl, arguments); };
  const calm = n => { for (let i = 0; i < n; i++) { g.contain = 0; g.energy = 100; G.step(1 / 60); } }, at = (p, to) => { g.pos.copy(p); g.vel.set(0, 0, 0); G.aim(to); };
  const view = (name, set) => {
    set(); calm(60); set(); const n = 200; for (const k in cost) cost[k] = 0; const ts = []; for (let i = 0; i < n; i++) { const t = performance.now(); calm(1); ts.push(performance.now() - t); }
    set(); calm(1); const ms = []; for (let i = 0; i < 6; i++) { const t = performance.now(); G.render(.016); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); if (i) ms.push(performance.now() - t); }
    calm(1); info.autoReset = false; info.reset(); up = 0; G.render(.016); info.autoReset = true; let verts = 0; G.scene.traverseVisible(m => { const q = m.geometry; if (q?.attributes.position) { const c = q.isInstancedBufferGeometry ? q.instanceCount : m.isInstancedMesh ? m.count : 1; verts += isFinite(c) ? q.attributes.position.count * c : 0; } });
    const r = v => +v.toFixed(2); out[name] = { step: r(ts.reduce((a, b) => a + b) / n), p95: r(ts.sort((a, b) => a - b)[n * .95 | 0]), fleet: r(cost.F / n), structures: r(cost.S / n), ships: g.F.aliveCount, calls: info.render.calls, triangles: info.render.triangles, vertices: verts, uploadKB: Math.round(up / 1024), draw: Math.round(ms.sort((a, b) => a - b)[2]) };
  };
  const zero = new V(), big = [...g.F.formations].sort((a, b) => b.alive - a.alive)[0], side = new V(1, 0, 0);
  view('arrival', () => at(new V(0, 9000, 150000), zero)); view('planet', () => at(new V(0, 20000, 95000), zero)); view('formation', () => at(big.center.clone().addScaledVector(side, 1500), big.center)); view('ring', () => at(new V(0, 1500, 66000), new V(60000, 0, 20000)));
  return out;
};
