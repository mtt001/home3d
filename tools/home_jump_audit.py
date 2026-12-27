#!/usr/bin/env python3
"""Run one fixed-step episode with the local page and approved shot runner.

Pass --spec '{"commands":["看電視","澆花"],"firstScenes":["tv"],
"secondScenes":["balcony"],"stopSeconds":20}' and local --three, --shot,
--port and --out paths. Every threshold crossing is printed and saved in JSON.
"""
import argparse
import json
import shutil
import subprocess
import tempfile
from pathlib import Path


def main():
    p = argparse.ArgumentParser()
    mode = p.add_mutually_exclusive_group(required=True)
    mode.add_argument("--spec", help="JSON episode specification")
    checks = {"clothing": ("clothing", "checkLastGarment"), "tv": ("tv", "checkBedroomTV"),
              "carry": ("carry", "checkSquatCarry"), "wash-carry": ("carry", "checkWashCarry"),
              "vacuum": ("vacuum", "checkVacuumSoles"), "bed": ("bed", "checkBedLanding"),
              "sleep": ("sleep", "checkSleepExit"),
              "pickup": ("release_pickup", "checkPickup"), "wash-pickup": ("release_pickup", "checkWashPickup"),
              "tv-exit": ("release_tv", "checkTVExit"), "window": ("release_window", "checkWindow")}
    mode.add_argument("--check", choices=checks, help="Run a drawn-bone regression")
    p.add_argument("--three", required=True, help="local three package directory")
    p.add_argument("--shot", required=True, help="approved shot.py path")
    p.add_argument("--port", type=int, default=9850)
    p.add_argument("--out", required=True, help="result JSON file")
    a = p.parse_args()
    if not 9850 <= a.port <= 9890:
        p.error("port must be in 9850–9890")
    spec = json.loads(a.spec) if a.spec else None
    root = Path(__file__).resolve().parents[1]
    with tempfile.TemporaryDirectory(prefix="home3d-jumps-") as tmp:
        page = Path(tmp)
        shutil.copytree(root / "docs", page / "docs")
        for name, target in [("three", Path(a.three).resolve()),
                             ("tools", root / "tools"), ("tests", root / "tests")]:
            (page / name).symlink_to(target, target_is_directory=True)
        index = page / "docs/index.html"
        html = index.read_text().replace("https://unpkg.com/three@0.160.0/", "/three/")
        anchor = "renderer.setAnimationLoop(loop);"
        hook = ("\nglobalThis.__dbg={THREE,scene,renderer,camera,groups,loop,cx,cy,"
                "brain:()=>dogBrain,fpv,dogRigs,care:()=>care};")
        assert html.count(anchor) == 1
        index.write_text(html.replace(anchor, anchor + hook))
        commands = page / "docs/nl_command.js"
        source = commands.read_text()
        # Drive the page's own plan clock at its normal 200 ms cadence.
        plan = "const plans=createPlans(ctx,{card:planCard(ctx.stage,t=>interpret(t))});"
        assert source.count(plan) == 1
        source = source.replace(plan, "const plans=createPlans(ctx,{card:planCard(ctx.stage,t=>interpret(t)),"
                                "every:()=>0,stopEvery:()=>{}});globalThis.__plans=plans;")
        submit = "cancel=plans.go(result.steps,cancel);"
        assert source.count(submit) == 1
        commands.write_text(source.replace(submit, submit + "globalThis.__jumpTicket=cancel?.ticket;"))
        script = page / "episode.js"
        wait = "for(let i=0;i<100&&(!window.__dbg||!window.__heard);i++)await w(100);"
        if a.check:
            file, fn = checks[a.check]
            suffix = "" if file.startswith("release_") else "_jump"
            script.write_text(wait + f"const {{{fn}}}=await import('/tests/home_{file}{suffix}.browser.mjs');"
                              f"let result;try{{result={{pass:true,...await {fn}(window.__dbg)}}}}"
                              "catch(e){result={pass:false,error:String(e)}}"
                              "await fetch('/__data',{method:'POST',body:JSON.stringify(result)});return {};")
        else:
            script.write_text(wait +
                "const {auditHomeCase}=await import('/tools/home_jump_case.mjs');"
                "const result=await auditHomeCase(window.__dbg," + json.dumps(spec) + ");"
                "await fetch('/__data',{method:'POST',body:JSON.stringify(result)});return {ok:true};")
        out = page / "episode.png"
        subprocess.run(["python3", a.shot, str(a.port), str(page), "/docs/index.html",
                        str(script), str(out)], check=True)
        result = Path(str(out) + ".json")
        if not result.exists():
            raise SystemExit("Episode did not finish within the page runner limit")
        dest = Path(a.out)
        dest.parent.mkdir(parents=True, exist_ok=True)
        data = json.loads(result.read_text())
        if a.check:
            dest = Path(a.out)
            dest.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(result, dest)
            print(json.dumps(data, ensure_ascii=False))
            if not data.get("pass"):
                raise SystemExit(1)
            return
        if not data.get("finished"):
            shutil.copyfile(result, dest.with_suffix(".partial.json"))
            raise SystemExit("Episode exceeded the page runner limit; partial progress saved")
        shutil.copyfile(result, dest)
        print("Commands:", " → ".join(data["commands"]))
        for jump in data["jumps"]:
            print("frame {frame} {activity} {phase} body={body} cm turn={turn}° wrist={wrist} cm".format(**jump))
        print("Peaks [cm, degrees, cm]:", data["peaks"])


if __name__ == "__main__":
    main()
