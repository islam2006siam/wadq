"""shots_V2.py - three pictures of the V2 district view on the storm of 24 November 2022, with the network off.

    python -I tools/shots_V2.py <output folder>          (default: tests/shots/V2)

    1_before_the_storm.png     the first hour of the replay: no square has reached its threshold
    2_trigger_11h.png          the hour the city's reading reaches the city threshold
    3_peak_20h.png             the hour of the peak

Each picture shows the bar of the storm (date, hour, reading) above the district card.
It fails (exit code 1) if the page writes any error to the console or asks for anything from the network.
"""
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

PROTO = Path(__file__).resolve().parent.parent
PAGE = (PROTO / "dist" / "wadq_V2.html").as_uri()
OUT = Path(sys.argv[1]) if len(sys.argv) > 1 else PROTO / "tests" / "shots" / "V2"
OUT.mkdir(parents=True, exist_ok=True)
problems = []
UNDER_THE_BAR = """(() => { const card = document.querySelector('#view-regulator .districts').closest('.card'), bar = document.querySelector('#view-regulator .card.sticky');
    window.scrollTo(0, card.getBoundingClientRect().top + window.scrollY - (62 + bar.offsetHeight + 12)); })()"""

with sync_playwright() as p:
    browser = p.chromium.launch(channel="chrome", headless=True)
    ctx = browser.new_context(viewport={"width": 1600, "height": 1290}, device_scale_factor=1.5, offline=True)
    page = ctx.new_page()
    page.on("console", lambda m: problems.append(f"console {m.type}: {m.text}") if m.type in ("error", "warning") else None)
    page.on("pageerror", lambda e: problems.append(f"page error: {e}"))
    page.on("request", lambda r: problems.append(f"network request: {r.url[:80]}") if not r.url.startswith(("file:", "data:")) else None)
    page.goto(PAGE)
    page.wait_for_function("window.WadqApp && document.fonts.status === 'loaded'")
    page.evaluate("WadqApp.load('JED-2022'); WadqApp.act.toggle(); WadqApp.act.buy(); WadqApp.show('regulator')")        # the driver has the cover, as in the journey
    for name, index in (("1_before_the_storm", "WadqApp.replay().startIndex"), ("2_trigger_11h", "WadqApp.replay().trigIndex"), ("3_peak_20h", "WadqApp.replay().peakAt")):
        page.evaluate(f"WadqApp.seek({index})"); page.evaluate(UNDER_THE_BAR); page.wait_for_timeout(500)       # the squares take 0.3 s to change colour
        page.screenshot(path=str(OUT / f"{name}.png"))
        print(f"{name}.png   {page.inner_text('#view-regulator .clock')}   squares past their threshold: {page.get_attribute('#view-regulator .districts.v2 >> xpath=..', 'data-squares-over')}")
    ctx.close(); browser.close()

for line in problems:
    print("PROBLEM", line)
print(f"3 screenshots in {OUT}; problems: {len(problems)}")
sys.exit(1 if problems else 0)
