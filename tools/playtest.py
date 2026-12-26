"""Headless playtest: scripted pilots fly the whole encounter in parallel, then a frame-rate check.

    pip install playwright && playwright install chromium
    python tools/playtest.py            # all checks, about a minute
    python tools/playtest.py siege      # one pilot

Set CHROME to a Chromium binary to use that one. The pilots live in tools/pilots.js.
"""
import concurrent.futures, functools, http.server, os, pathlib, sys, threading
from playwright.sync_api import sync_playwright

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parent / "prototype"
LIMIT = {"siege": 900, "breach": 900, "bolts": 420, "naive": 300}  # game seconds before a run is stopped
FPS = """()=>{const o=[];for(const h of[1/30,1/60,1/144]){document.getElementById('restart').click();game.auto=false;
 for(const c of['KeyW','KeyD'])dispatchEvent(new KeyboardEvent('keydown',{code:c}));for(let i=0;i<Math.round(2/h);i++)game.step(h);
 for(const c of['KeyW','KeyD'])dispatchEvent(new KeyboardEvent('keyup',{code:c}));o.push(game.s.pos)}return o}"""


class Quiet(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, ".js": "text/javascript"}

    def log_message(self, *args):
        pass


def session(port, job):
    """Runs one job in its own browser and returns (job, result, errors)."""
    errors = []
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path=os.environ.get("CHROME"),
                              args=["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"])
        pg = b.new_page(viewport={"width": 640, "height": 360})
        pg.on("pageerror", lambda e: errors.append(str(e)))
        pg.add_init_script("localStorage.setItem('ceraphim-opt4', JSON.stringify({low:true}))")
        pg.route("**/fonts.*/**", lambda r: r.abort())
        pg.goto(f"http://127.0.0.1:{port}/")
        pg.wait_for_function("window.game && game.state === 'intro'", timeout=60000)
        pg.evaluate((HERE / "pilots.js").read_text())
        pg.click("#start")
        pg.evaluate("game.auto = false")
        if job == "fps":
            result = pg.evaluate(FPS)
        elif job in ("steer", "ignite"):
            pg.evaluate((HERE / f"{job}.js").read_text())
            result = pg.evaluate(f"{job}()")
        else:
            for _ in range(LIMIT[job] // 5):
                result = pg.evaluate("s => pilot(300, s)", job)
                if result["state"] != "play":
                    break
            if result["end"] == "won":  # let the planet come apart, up to the results screen
                pg.evaluate("for (let i = 0; i < 46 * 60 && game.state === 'cine'; i++) game.step(1 / 60)")
                result["finale"] = pg.evaluate("game.state")
        b.close()
    return job, result, errors


def main():
    jobs = sys.argv[1:] or ["siege", "breach", "bolts", "naive", "fps", "steer", "ignite"]
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=str(ROOT)))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    failed = []

    def check(ok, text):
        if not ok:
            failed.append(text)

    with concurrent.futures.ThreadPoolExecutor(max_workers=min(4, os.cpu_count() or 2)) as pool:
        for job, r, errors in pool.map(lambda j: session(srv.server_port, j), jobs):
            check(not errors, f"{job}: page errors {errors[:2]}")
            if job == "fps":
                drift = max(abs(a - c) for e in r for a, c in zip(e, r[0]))
                print(f"position drift between 30, 60 and 144 fps after 2 s: {drift:.1f} m")
                check(drift < 60, "movement depends on the frame rate")
                continue
            if job == "steer":
                q, side = r["quarter"], r["side"]
                print(f"steer: quarter turn in overdrive settles in {q['settle']:.2f} s, keeps {q['kept']:.0%} speed, slides {q['slide']:.0f} m; "
                      f"sideways input turns {side['nose']:.0f} deg in 2 s; swipe {r['swipe60'][0]:.0f} deg, flick {r['swipe60'][1]:.0f}, 120 Hz {r['swipe120'][1]:.0f}, held {r['held'][1]:.0f}; "
                      f"energy {r['cost']['straight']:.1f}/s straight, {r['cost']['turning']:.1f}/s turning; away from a target {r['away']['got']:.1f} of {r['away']['asked']:.1f} deg")
                check(q["settle"] < .8 and q["kept"] > .9, "steer: an overdrive turn must not bleed speed or slide")
                check(side["nose"] > 90 and side["slip"] < 25, "steer: sideways input must turn the probe in overdrive")
                check(abs(r["swipe60"][1] - r["swipe120"][1]) < 5, "steer: the screen's event rate changes the look speed")
                check(r["away"]["sel"] and r["away"]["got"] > .6 * r["away"]["asked"], "steer: aim assist fights the player")
                continue
            if job == "ignite":
                one, two, three = r["burn"]
                print(f"ignite: undefended seed quenched after {r['lost']['after']:.0f} s at {r['lost']['deepest']:.0%}, core cold {r['cooled']:.0f} s later; "
                      f"defended, one seed takes {one:.0f} s, two {two:.0f} s, three {three:.0f} s")
                check(r["slow"] == "idle", "ignite: a slow hit must not plant a seed")
                check(r["seeded"] == ["burning", "play", True, True], f"ignite: seeding {r['seeded']}")
                check(r["lost"]["after"] < 60 and r["lost"]["deepest"] < 1, "ignite: an undefended seed must be lost")
                check(r["cooled"] < 80, "ignite: the core must cool without a seed")
                check(one > two > three > 10, "ignite: more seeds must burn faster")
                check(r["hold"][1] != "contained" and r["hold"][2], "ignite: nothing may stop it past the threshold")
                check(r["end"][1] == "won" and r["finale"] == "end", f"ignite: the finale {r['end']} {r['finale']}")
                check(r["reset"] == ["idle", 0, False], f"ignite: reset leaves {r['reset']}")
                continue
            print(f"{job}: {r['end'] or 'still flying'} after {r['time']:.0f} s, stage {r['stage']}, anchors left {r['anchors']}, ships destroyed {r['killed']}, "
                  f"best pass {r['best']}, containment caused {r['pain']:.0f}, countered by {sorted(set(r['used']))}")
            if job in ("siege", "breach"):
                check(r["end"] == "won" and r.get("finale") == "end", f"{job}: the planet must fall")
                check(r["used"], f"{job}: the Compact never adapted")
            if job == "naive":
                check(r["end"] != "won", "flying straight in must not work")
    print("FAILED\n  " + "\n  ".join(failed) if failed else "ok")
    sys.exit(bool(failed))


if __name__ == "__main__":
    main()
