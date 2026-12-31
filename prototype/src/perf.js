// Measuring, only with ?perf in the address: frame, CPU and GPU time on screen. GPU time needs a browser that offers EXT_disjoint_timer_query_webgl2.
const ON = new URLSearchParams(location.search).has('perf');

export function createPerf(renderer) {
  if (!ON) return null;
  const gl = renderer.getContext(), ext = gl.getExtension('EXT_disjoint_timer_query_webgl2'), wait = [], sum = {}, last = {};
  const box = document.createElement('pre'); box.style.cssText = 'position:fixed;left:8px;top:40%;z-index:99;margin:0;padding:6px 8px;font:12px/1.4 monospace;color:#fff;background:#000a;pointer-events:none'; document.body.appendChild(box);
  const add = (k, ms) => { const s = sum[k] ||= { ms: 0, n: 0 }; s.ms += ms; s.n++; };
  let open = null, t0 = performance.now();
  return {
    add, last, gpu: !!ext,
    // Only one query can run at a time: begin ends the one before it
    begin(name) { this.end(); if (!ext || wait.length > 40) return; open = { name, q: gl.createQuery() }; gl.beginQuery(ext.TIME_ELAPSED_EXT, open.q); },
    end() { if (!open) return; gl.endQuery(ext.TIME_ELAPSED_EXT); wait.push(open); open = null; },
    frame(text) {
      if (ext && wait.length) { const bad = gl.getParameter(ext.GPU_DISJOINT_EXT); while (wait.length && (bad || gl.getQueryParameter(wait[0].q, gl.QUERY_RESULT_AVAILABLE))) { const { name, q } = wait.shift(); if (!bad) add('gpu ' + name, gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6); gl.deleteQuery(q); } }
      const now = performance.now(); if (now - t0 < 1000) return; t0 = now;
      for (const k in sum) { last[k] = sum[k].ms / sum[k].n; delete sum[k]; }
      box.textContent = Object.entries(last).map(([k, v]) => `${k.padEnd(12)}${v.toFixed(2).padStart(8)} ms`).join('\n') + (ext ? '' : '\nno GPU timer here') + '\n' + text();
    }
  };
}
