"""Headless playtest: three scripted pilots each take on one world, then a frame-rate check.

    pip install playwright && playwright install chromium
    python tools/playtest.py

Set THREE_JS to a local three.min.js (r160) to run without network access.
"""
import functools, http.server, os, pathlib, threading
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent / "prototype"
THREE_JS = os.environ.get("THREE_JS")

# Pilots: fleet cuts through the lines first, careless ignores plated bows, network goes straight for the
# installations. "pause" is the number of frames a pilot waits between strikes; 200 is roughly a person.
BOT = """([n,style,pause])=>{window.slow=pause;return ((n,style)=>{const V3=game.station.obj.position;
 for(let i=0;i<n&&game.s.state=='play';i++){const s=game.s,me=V3.clone().fromArray(s.pos);window.k=(window.k||0)+1;
  if(s.cine||s.run){game.step(.0166);continue}
  if(s.stage==4){game.hold();game.step(.0166);continue}
  if(s.focus){const P=window.plan||[];if(!P.length||game.chain.length>=game.reach()){window.hold=(window.hold||0)+1;if(window.hold>6){game.letGo();window.hold=0}}
   else{const t=P[0];game.aim(t.p||t.obj.position);window.dw=(window.dw||0)+1;if(window.dw>5){P.shift();window.dw=0}}
   game.step(.0166);continue}
  if(style=='idle'){game.step(.0166);continue}
  if((s.energy>=60||s.energy>=26&&(s.contain>5||s.taken>(window.lt||0)+15))&&s.wakeT<=0&&k%(window.slow||30)==0){const L=game.ships.filter(x=>x.alive&&x.line.turned<=0&&x.p.distanceTo(me)<20000);
    let P=[];const f0=game.ships.filter(x=>x.flag&&x.alive&&x.line.turned<=0&&x.p.distanceTo(me)<24000)[0];const nd=game.nodes.filter(x=>x.alive).sort((a,b)=>a.obj.position.distanceTo(me)-b.obj.position.distanceTo(me))[0];
    if(style=='network'||L.length<20||s.stage>=3&&s.slain>80||(window.turnN=(window.turnN||0)+1)%3==0){P=[nd||game.station]; if(!nd&&game.open())P=[...game.turrets.filter(t=>t.alive).slice(0,3),game.station]}
    else{let c=f0&&Math.random()<.6?f0:L[Math.floor(Math.random()*L.length)];const u=[...L];let at=c;P=[c];for(let j=0;j<8;j++){u.splice(u.indexOf(at),1);u.sort((a,b)=>a.p.distanceTo(at.p)-b.p.distanceTo(at.p));if(!u.length)break;at=style=='careless'?u[0]:(u.slice(0,5).find(x=>!x.bow)||u[0]);P.push(at)}}
    window.plan=P;window.lt=s.taken;window.dw=0;window.hold=0;game.hold()}
  game.step(.0166)}return game.s})(n,style)}"""
FPS = """()=>{const o=[];for(const h of[1/30,1/60,1/144]){document.getElementById('start').click();
 for(const c of['KeyW','KeyD'])dispatchEvent(new KeyboardEvent('keydown',{code:c}));for(let i=0;i<Math.round(1/h);i++)game.step(h);
 for(const c of['KeyW','KeyD'])dispatchEvent(new KeyboardEvent('keyup',{code:c}));o.push(game.s.pos)}return o}"""


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def main():
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=str(ROOT)))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    errors = []
    with sync_playwright() as p:
        b = p.chromium.launch(args=["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"])

        def page():
            pg = b.new_context(viewport={"width": 390, "height": 760}, has_touch=True, is_mobile=True).new_page()
            pg.on("pageerror", lambda e: errors.append(str(e)))
            if THREE_JS:
                pg.route("**/three.min.js", lambda r: r.fulfill(path=THREE_JS, content_type="text/javascript"))
                pg.route("**/fonts.googleapis.com/**", lambda r: r.abort())
            pg.goto(f"http://127.0.0.1:{srv.server_port}/")
            pg.wait_for_function("!document.getElementById('start').disabled", timeout=60000)
            pg.evaluate("game.auto=false")
            return pg

        for style, pause in (("fleet", 200), ("careless", 200), ("network", 30)):
            pg = page()
            pg.tap("#start")
            for _ in range(700):
                s = pg.evaluate(BOT, [60, style, pause])
                if s["state"] != "play":
                    break
            print(f"{style}: {'planet destroyed' if s['won'] else 'contained'} in {s['time']:.0f} s, warships {s['slain']}, small craft {s['raked']}, "
                  f"longest strike {s['bestChain']}, energy lost to hits {s['taken']:.0f}, countered by {sorted(set(s['used']))}")
            assert s["won"], "every one of these ways to play must be able to destroy the planet"
            assert style == "network" or s["used"], "the network never adapted"
        ends = page().evaluate(FPS)
        drift = max(abs(a - c) for e in ends for a, c in zip(e, ends[0]))
        print(f"position drift between 30, 60 and 144 fps after 1 s: {drift:.2f} m")
        assert drift < 15
        b.close()
    assert not errors, errors
    print("ok")


if __name__ == "__main__":
    main()
