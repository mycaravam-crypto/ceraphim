// A newcomer who does only what the screen says, from the fall to the end of Hespera. Injected by tools/playtest.py.
window.led = (limit = 900) => {
  const G = game, g = G.g, s = g.strike, H = 1 / 60, key = c => { for (const k of ['keydown', 'keyup']) dispatchEvent(new KeyboardEvent(k, { code: c })); };
  g.save.level = 1; document.getElementById('restart').click(); G.auto = false; const drift = g.I.frame; g.I.frame = () => {}; let t = 0, wait = 0, mute = 0, longest = 0, where = ''; const at = {}, texts = {}, log = [];
  for (; t < limit && !g.end; t += H) {
    const w = g.way.guide(), ig = g.ig, k = g.stage < 3 ? 'stage ' + g.stage : g.aegis() ? 'wardens' : ig.phase; at[k] = (at[k] || 0) + H; if (w) texts[w.text] = (texts[w.text] || 0) + H; mute = w || s.run || s.wake || ig.phase === 'seed' ? 0 : mute + H; if (mute > longest) { longest = mute; where = k; }
    if (ig.phase === 'dive') { const q = ig.way(), lim = .7 / 60, cl = v => Math.max(-lim, Math.min(lim, v)); g.I.dx = -cl((q.x - ig.tx) / G.T.ign.look); g.I.dy = cl((q.y - ig.ty) / G.T.ign.look); }
    else if (w && !s.run && !s.focus && !s.wake && (wait -= H) <= 0) {
      wait = .9; const m = w.marks[0]; log.push(`${t.toFixed(0)} ${k} | ${w.text} | ${m ? (m.e?.name || m.e?.tag || m.e?.kind || '') + ' ' + (m.p.distanceTo(g.pos) / 1000).toFixed(0) + ' km' : ''} | r ${(g.pos.length() / 1000).toFixed(0)} E ${g.energy.toFixed(0)} C ${g.contain.toFixed(0)}`);
      if (/Pulse|Press R/.test(w.text)) key('KeyR'); else if (/Scan|press F/.test(w.text)) { G.aim(m ? m.p.clone() : g.pos.clone().set(0, 0, 0)); G.step(H); key('KeyF'); }
      else if (m) { G.aim(m.p.clone()); s.hold(); G.step(H); if (s.focus) { s.chain = w.marks.filter(m => m.e).map(m => m.e.center ? { f: m.e, p: null } : { e: m.e, p: null }); s.go(); } }
    } G.step(H);
  }
  g.I.frame = drift; for (const k in at) at[k] = Math.round(at[k]); return { end: g.end, t: Math.round(t), at, longest: +longest.toFixed(1), where, clear: g.ig.clear, clean: g.ig.clean, hits: g.ig.hits, lost: g.ig.lost, texts, log };
};
