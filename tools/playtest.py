"""Headless playtest: two scripted pilots (ram, shoot) fly one sector each, then a frame-rate check.

    pip install playwright && playwright install chromium
    python tools/playtest.py

Set THREE_JS to a local three.min.js (r160) to run without network access.
"""
import functools, http.server, os, pathlib, threading
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent / "prototype"
THREE_JS = os.environ.get("THREE_JS")

BOT="""([n,style])=>{for(let i=0;i<n&&game.s.state=='play';i++){const s=game.s;const V=game.station.obj.position,me=V.clone().fromArray(s.pos);
 let ds=game.drones.filter(d=>d.alive&&d.awake).sort((a,b)=>a.obj.position.distanceTo(me)-b.obj.position.distanceTo(me));
 let t=(s.stage<2||ds.length>3)&&ds[0]||game.nodes.find(x=>x.alive)||game.station;const d=t.obj.position.distanceTo(me);
 const p=t.obj.position.clone().addScaledVector(t.vel,style=='ram'?d/Math.max(600,s.v):0);const e=(style=='ram'?.02:.045)*d;window.k=(window.k||0)+.0166;p.x+=Math.sin(k*1.7)*e;p.y+=Math.cos(k*2.3)*e;game.aim(p);
 const K={KeyW:style=='ram'||d>700,KeyD:style!='ram'&&Math.sin(k*.7)>0,KeyA:style!='ram'&&Math.sin(k*.7)<=0,ShiftLeft:style=='ram'&&(s.energy>45||(window.od&&s.energy>4))};window.od=K.ShiftLeft;
 for(const c in K)dispatchEvent(new KeyboardEvent(K[c]?'keydown':'keyup',{code:c}));if(i%300==0)document.getElementById('scan').dispatchEvent(new PointerEvent('pointerdown'));game.step(.0166)}return game.s}"""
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

        for style in ("ram", "shoot"):
            pg = page()
            pg.tap("#start")
            for _ in range(60):
                s = pg.evaluate(BOT, [300, style])
                if s["state"] != "play":
                    break
            print(f"{style}: {'cleared' if s['boss'] <= 0 else 'lost'} in {s['time']:.0f} s, hull {s['hull']:.0f}, kills {s['kills']}, impacts {s['rams']}, countered by {s['used']}")
            assert s["used"], "the network never adapted"
        ends = page().evaluate(FPS)
        drift = max(abs(a - c) for e in ends for a, c in zip(e, ends[0]))
        print(f"position drift between 30, 60 and 144 fps after 1 s: {drift:.2f} m")
        assert drift < 5
        b.close()
    assert not errors, errors
    print("ok")


if __name__ == "__main__":
    main()
