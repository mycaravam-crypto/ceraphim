"""Headless playtest: three scripted pilots each take on one world, then a frame-rate check.

    pip install playwright && playwright install chromium
    python tools/playtest.py

Set THREE_JS to a local three.min.js (r160) to run without network access.
"""
import functools, http.server, os, pathlib, threading
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent / "prototype"
THREE_JS = os.environ.get("THREE_JS")

# Pilots: ram dives in overdrive and withdraws to recharge, shoot weaves at cruise speed, naive parks at the first target.
BOT="""([n,style])=>{const D=(c,on)=>dispatchEvent(new KeyboardEvent(on?'keydown':'keyup',{code:c}));const V3=game.station.obj.position;
 for(let i=0;i<n&&game.s.state=='play';i++){const s=game.s,me=V3.clone().fromArray(s.pos);window.k=(window.k||0)+.0166;const D2=t=>t.obj.position.distanceTo(me);
 if(s.stage==4||s.cine){D('KeyD',false);D('KeyA',false);if(!s.cine){game.aim(me.clone().add(game.pdir.clone().multiplyScalar(1000)));D('ShiftLeft',style!='shoot'||s.time%20>3)}game.step(.0166);continue}
 const act=s.act;let t=game.nodes.filter(x=>x.alive).sort((a,b)=>D2(a)-D2(b))[0]||game.station;const f=game.frigates.find(x=>x.alive&&D2(x)<9000);if(f&&style!='naive')t=f;
 if(style=='shoot'){const d=game.drones.filter(x=>x.alive&&D2(x)<4500).sort((a,b)=>D2(a)-D2(b))[0];if(d)t=d}
 const d=D2(t),p=t.obj.position.clone();
 let od=false,aim=p;if(style=='shoot'&&s.contain>25&&s.energy>15){od=true;aim=me.clone().multiplyScalar(2)}
 if(style=='ram'){ if(window.run){od=true; if(window.pass&&d>5000||s.energy<4||s.mode=='Overload'){window.run=false} if(d<900)window.pass=true;} else if(s.energy>=95&&d>3500){window.run=true;window.pass=false}
   if(!window.run){ const a=me.clone().sub(p).normalize();aim=me.clone().add(new a.constructor(-a.z,.25*Math.sin(k*.6),a.x).multiplyScalar(1000)).addScaledVector(a,d<11000?2500:-500)} else if(window.pass)aim=me.clone().multiplyScalar(2).sub(p);}
 if(style=='naive')od=d>9000&&s.energy>40;
 const e=style=='ram'?.01*d:.02*d;aim=aim.clone();aim.x+=Math.sin(k*1.7)*e;aim.y+=Math.cos(k*2.3)*e;
 if(i%2==0)game.aim(aim);
 D('ShiftLeft',od);D('KeyW',style!='shoot'||d>3000);D('KeyD',style=='shoot'&&Math.sin(k*.9)>0);D('KeyA',style=='shoot'&&Math.sin(k*.9)<=0);
 if(i%200==20){D('KeyF',true)} if(style!='naive'&&s.energy>45&&((s.msg=='Missiles'||s.field>0||s.msg.startsWith('Sphere'))&&i%60==0)){D('KeyR',true)}else D('KeyR',false);
 game.step(.0166)}return game.s}"""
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

        result = {}
        for style in ("ram", "shoot", "naive"):
            pg = page()
            pg.tap("#start")
            for _ in range(200):
                s = pg.evaluate(BOT, [200, style])
                if s["state"] != "play":
                    break
            result[style] = s
            print(f"{style}: {'cleared' if s['won'] else 'lost'} in {s['time']:.0f} s, energy lost to hits {s['taken']:.0f}, craft {s['kills']} ({s['raked']} in formation), rams {s['rams']}, "
                  f"top speed {s['topV']:.0f} m/s, solutions broken {s['broken']}, countered by {sorted(set(s['used']))}")
        assert result["ram"]["used"] and result["shoot"]["used"], "the network never adapted"
        assert result["ram"]["won"] and result["shoot"]["won"], "both ways to play must be able to destroy the planet"
        assert not result["naive"]["won"], "sitting still must not work"
        ends = page().evaluate(FPS)
        drift = max(abs(a - c) for e in ends for a, c in zip(e, ends[0]))
        print(f"position drift between 30, 60 and 144 fps after 1 s: {drift:.2f} m")
        assert drift < 15
        b.close()
    assert not errors, errors
    print("ok")


if __name__ == "__main__":
    main()
