"""Headless playtest: scripted pilots fly the whole encounter in parallel, then a frame-rate check.

    pip install playwright && playwright install chromium
    python tools/playtest.py            # all checks, about a minute
    python tools/playtest.py siege      # one job: siege breach thumb deep naive fps steer phone sideways tablet nerve tree network survival counters builds attack guide led navy axiom
    python tools/playtest.py bench           # what a frame costs in high quality; bench20480 does it with that many ships. Never part of a full run

Set CHROME to a Chromium binary to use that one. The pilots live in tools/pilots.js.
"""
import concurrent.futures, functools, http.server, os, pathlib, sys, threading
from playwright.sync_api import sync_playwright

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parent / "prototype"
LIMIT = {"siege": 900, "breach": 900, "thumb": 900, "deep": 900, "naive": 300}  # game seconds before a run is stopped
# Flight with keys, then a strike without a target (a dash and its glide), each at three frame rates
FPS = """()=>{const fly=(h,t)=>{for(let i=0;i<Math.round(t/h);i++)game.step(h)},key=(c,d)=>dispatchEvent(new KeyboardEvent(d?'keydown':'keyup',{code:c})),out={flight:[],strike:[]};
 for(const h of[1/30,1/60,1/144]){document.getElementById('restart').click();game.auto=false;key('KeyW',1);key('KeyD',1);fly(h,2);key('KeyW',0);key('KeyD',0);out.flight.push(game.s.pos);
  document.getElementById('restart').click();game.auto=false;fly(h,.5);key('ShiftLeft',1);game.g.strike.hold();fly(h,.5);game.g.strike.chain=[];game.g.strike.go();key('ShiftLeft',0);fly(h,2.5);out.strike.push(game.s.pos)}return out}"""
DRIFT = {"flight": 10, "strike": 200}  # m allowed between frame rates; a strike covers about 18 km, 500 m of it per frame
SCREEN = {"phone": (390, 760), "sideways": (760, 390), "tablet": (1024, 768)}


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
        pg = b.new_page(viewport=dict(zip(("width", "height"), SCREEN.get(job, SCREEN["phone"] if job == "thumb" else (1280, 720) if job.startswith("bench") else (640, 360)))), has_touch=job == "thumb" or job in SCREEN)
        pg.on("pageerror", lambda e: errors.append(str(e)))
        pg.on("console", lambda m: errors.append(m.text[:400]) if "Shader Error" in m.text else None)
        pg.add_init_script("localStorage.setItem('ceraphim-opt4', JSON.stringify({low:%s}))" % ("false" if job.startswith("bench") else "true"))
        pg.route("**/fonts.*/**", lambda r: r.abort())
        if job.startswith("bench") and job[5:]:  # a larger fleet than the game has
            swap = lambda file, a, b: pg.route(f"**/src/{file}", lambda rt: rt.fulfill(content_type="text/javascript", body=(ROOT / "src" / file).read_text().replace(a, b)))
            swap("config.js", "ships: 2560", f"ships: {int(job[5:])}")
            swap("fleet.js", "MAXF = 72", "MAXF = 4000")
        pg.goto(f"http://127.0.0.1:{port}/")
        pg.wait_for_function("window.game && game.state === 'intro'", timeout=60000)
        pg.evaluate((HERE / "pilots.js").read_text())
        if job.startswith("bench"):  # with a large fleet the live picture is too slow to press a button in
            pg.evaluate("game.auto = false")
        pg.click("#start")
        pg.evaluate("game.auto = false")
        if job == "fps":
            result = pg.evaluate(FPS)
        elif job.startswith("bench"):
            pg.evaluate((HERE / "bench.js").read_text())
            result = pg.evaluate("fill => bench(fill)", len(job) > 5)
        elif job in ("steer", "nerve", "tree", "network", "survival", "counters", "builds", "attack", "guide", "led", "navy", "axiom"):
            pg.evaluate((HERE / f"{job}.js").read_text())
            result = pg.evaluate(f"{job}()")
        elif job in SCREEN:
            pg.evaluate((HERE / "touch.js").read_text())
            result = pg.evaluate("touchCheck()")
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
    jobs = sys.argv[1:] or ["siege", "breach", "thumb", "deep", "naive", "fps", "steer", "phone", "sideways", "tablet", "nerve", "tree", "network", "survival", "counters", "builds", "attack", "guide", "led", "navy", "axiom"]
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=str(ROOT)))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    failed = []

    def check(ok, text):
        if not ok:
            failed.append(text)

    with concurrent.futures.ThreadPoolExecutor(max_workers=min(4, os.cpu_count() or 2)) as pool:
        def attempt(job):  # a pilot can lose by bad luck: one lost run is repeated once, and said so
            out = session(srv.server_port, job)
            if job in ("siege", "breach", "thumb") and not out[2] and out[1]["end"] != "won":
                print(f"{job}: lost once ({out[1]['end'] or 'out of time'} after {out[1]['time']:.0f} s), trying again")
                out = session(srv.server_port, job)
            return out

        for job, r, errors in pool.map(attempt, jobs):
            check(not errors, f"{job}: page errors {errors[:2]}")
            if job == "fps":
                for what, runs in r.items():
                    drift = max(sum((a - c) ** 2 for a, c in zip(e, runs[-1])) ** .5 for e in runs)
                    print(f"{what}: position drift between 30, 60 and 144 fps {drift:.1f} m, {DRIFT[what]} allowed")
                    check(drift <= DRIFT[what], f"{what}: movement depends on the frame rate")
                continue
            if job in SCREEN:
                print(f"{job}: stick {r['side']:.0f} m/s, second thumb turns {r['turned']:.0f} deg, {len(r['bad'])} problems")
                for text in r["bad"]:
                    check(False, f"{job}: {text}")
                continue
            if job == "steer":
                print(f"steer: swipe {r['swipe60'][0]:.0f} deg, flick {r['swipe60'][1]:.0f}, 120 Hz {r['swipe120'][1]:.0f}, held {r['held'][1]:.0f}; away from a target {r['away']['got']:.1f} of {r['away']['asked']:.1f} deg")
                check(abs(r["swipe60"][1] - r["swipe120"][1]) < 5, "steer: the screen's event rate changes the look speed")
                check(r["away"]["sel"] and r["away"]["got"] > .6 * r["away"]["asked"], "steer: aim assist fights the player")
                continue
            if job.startswith("bench"):
                for name, v in r.items():
                    print(f"{job} {name}: " + ", ".join(f"{k} {x}" for k, x in v.items()))
                continue
            if job == "attack":
                print(f"attack: a strike formation starts 12 km away and comes within {r['closest']:.0f} m, {' > '.join(r['states'][:4])}")
                check(r["closest"] < 750 and r["farthest"] < 20000, "attack: a strike formation must reach the probe")
                check(r["states"][:4] == ["gather", "run", "break", "gather"], "attack: a strike must gather, run, break and gather again")
                continue
            if job == "led":
                print(f"led: {r['end'] or 'not finished'} after {r['t']} s by doing what the screen says, {r['clean']} gates clean, {r['hits']} hit, {r['lost']} shafts lost")
                check(r["end"] == "won", f"led: whoever does what the screen says must win, last said: {r['log'][-4:]}")
                check(r["longest"] < 2, f"led: nothing said for {r['longest']} s in {r['where']}")
                continue
            if job in ("network", "guide", "navy"):
                print(f"{job}: {len(r['bad'])} problems" + (f"; led by the numbers, the first anchor falls after {min(x['t'] for x in r['led'])} to {max(x['t'] for x in r['led'])} s" if 'led' in r else ''))
                for b in r["bad"]:
                    check(False, f"{job}: {b}")
                continue
            if job == "axiom":
                print(f"axiom: read, it falls in {r['wise']['t']:.0f} s and {r['wise']['lines']} strikes; rushed, the probe is {r['blunt']['end'] or 'still free'} after {r['blunt']['t']:.0f} s; led by the numbers {max(x['t'] for x in r['led'])} s at most; the plan was wrong for {r['lies']} of {r['lines']} lines, {len(r['bad'])} problems")
                for b in r["bad"]:
                    check(False, "axiom: " + b)
                continue
            if job == "tree":
                print(f"tree: {r['nodes']} nodes, {r['minor']} passive, the farthest is {r['far']} points away, a full run pays {r['world']}, {len(r['bad'])} problems")
                for b in r["bad"]:
                    check(False, "tree: " + b)
                continue
            if job == "builds":
                print("builds: " + ", ".join(f"{k} {v:.2f}" for k, v in r["seen"].items()) + f", {len(r['bad'])} problems")
                for b in r["bad"]:
                    check(False, "builds: " + b)
                continue
            if job == "nerve":
                print(f"nerve: a strike takes {r['near']:.2f} from a formation that sees it, {r['far']:.2f} from one far away; shaken ones back off {r['recoil']:.0f} m, "
                      f"broken ones run {r['ran']:.0f} m and are back after {r['back']:.0f} s; a last run costs {r['vowHold']:.0f} containment, {r['vowCut']:.0f} if cut down first")
                check(r["near"] > .1 and r["far"] < .02, "nerve: only those who see a strike may be frightened")
                check(r["recoil"] > 1000 and r["ran"] > 8000 and r["back"] < 60, "nerve: recoil, flight and return")
                check(r["vowHold"] > 5 and r["vowCut"] < 1, "nerve: a last run must hurt, and cutting it down must prevent that")
                check(r["last"], "nerve: whoever ran must come back for the last stand")
                check(r["reset"], "nerve: a new run must start steady")
                continue
            if job == "counters":
                print(f"counters: {len(r['ok'])} rules hold, {len(r['bad'])} broken; answered against not: Slip {r['slip']}, Mass {r['mass']}, Well {r['well']}, Turn {r['turn']}")
                for text in r["bad"]:
                    check(False, f"counters: {text}")
                continue
            if job == "survival":
                print(f"survival: {len(r['ok'])} rules hold, {len(r['bad'])} broken; with plating a formation fires {r['plated']:.0%} of its usual shots")
                for text in r["bad"]:
                    check(False, f"survival: {text}")
                continue
            print(f"{job}: {r['end'] or 'still flying'} after {r['time']:.0f} s, stage {r['stage']}, anchors left {r['anchors']}, ships destroyed {r['killed']}, "
                  f"longest strike {r['strikes']}, containment caused {r['pain']:.0f}, countered by {sorted(set(r['used']))}")
            if job in ("siege", "breach", "thumb", "deep"):
                check(r["end"] == "won" and r.get("finale") == "end", f"{job}: the planet must fall")
                check(r["used"], f"{job}: the Compact never adapted")
            if job == "naive":
                check(r["end"] != "won", "flying straight in must not work")
    print("FAILED\n  " + "\n  ".join(failed) if failed else "ok")
    sys.exit(bool(failed))


if __name__ == "__main__":
    main()
