"""shots.py - opens the packed app with no network, clicks through every view and saves screenshots.

    python -I tools/shots.py <output folder>

It fails (exit code 1) if the page writes any error to the console or asks for anything from the network,
so it doubles as the offline check.
"""
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

PROTO = Path(__file__).resolve().parent.parent
PAGE = (PROTO / "dist" / "wadq.html").as_uri()
OUT = Path(sys.argv[1]) if len(sys.argv) > 1 else PROTO / "tests" / "shots"
OUT.mkdir(parents=True, exist_ok=True)
VIEWS = ["stage", "driver", "insurer", "regulator", "partner", "about"]
problems = []

with sync_playwright() as p:
    browser = p.chromium.launch(channel="chrome", headless=True)
    for name, size, scale in (("desk", {"width": 1600, "height": 900}, 1), ("phone", {"width": 390, "height": 844}, 2)):
        ctx = browser.new_context(viewport=size, device_scale_factor=scale, offline=True)
        page = ctx.new_page()
        page.on("console", lambda m: problems.append(f"{name}: console {m.type}: {m.text}") if m.type in ("error", "warning") else None)
        page.on("pageerror", lambda e: problems.append(f"{name}: page error: {e}"))
        page.on("request", lambda r: problems.append(f"{name}: network request: {r.url[:80]}") if not r.url.startswith(("file:", "data:")) else None)
        page.goto(PAGE)
        page.wait_for_function("window.WadqApp && document.fonts.status === 'loaded'")
        if name == "desk":
            page.screenshot(path=str(OUT / "desk_stage_start.png"))
            rp = page.evaluate("(() => { const r = WadqApp.replay(); return { trig: r.trigIndex, n: r.n }; })()")
            page.evaluate(f"WadqApp.seek({rp['trig'] + 4})")
            for i, screen in enumerate(["alert", "check", "paid"]):
                page.click(f"#view-stage .step[data-screen={screen}]")
                page.screenshot(path=str(OUT / f"desk_stage_{i + 1}_{screen}.png"))
            page.evaluate(f"WadqApp.seek({rp['n'] - 1})")
            page.click("#view-stage .btn.danger"); page.click("#view-stage .controls .btn:has-text('تحقق من السجل')")
            page.screenshot(path=str(OUT / "desk_stage_tamper.png"), full_page=True)
            page.evaluate("WadqApp.load('JED-2011'); WadqApp.seek(WadqApp.replay().n - 1)")
            page.screenshot(path=str(OUT / "desk_stage_2011_miss.png"))
            page.evaluate("WadqApp.load('JED-2022')")
        for v in VIEWS:
            page.click(f"#tab-{v}")
            page.screenshot(path=str(OUT / f"{name}_{v}.png"), full_page=True)
        ctx.close()
    browser.close()

for line in problems:
    print("PROBLEM", line)
print(f"{len(list(OUT.glob('*.png')))} screenshots in {OUT}; problems: {len(problems)}")
sys.exit(1 if problems else 0)
