"""make_shots.py - takes the pictures the demo video is made of, from the packed prototype itself.

    python -I tools/make_shots.py          (run from Final Stage/07_video)

It opens ../02_prototype/dist/wadq.html with the network off, goes through the driver's journey on the storm of
24 November 2022 exactly as a presenter would, and saves each step to shots/. Nothing in the pictures is drawn by hand.
shots/shots.json records the size of every picture and where the parts the narration points at are on it.
"""
import json, sys
from pathlib import Path
from playwright.sync_api import sync_playwright

HERE = Path(__file__).resolve().parent.parent
PAGE = (HERE.parent / "02_prototype" / "dist" / "wadq.html").as_uri()
OUT = HERE / "shots"; OUT.mkdir(exist_ok=True)
meta, problems = {}, []
PHONE, DESK = "#view-stage .phone", "#view-stage .desk"

with sync_playwright() as p:
    browser = p.chromium.launch(channel="chrome", headless=True)
    ctx = browser.new_context(viewport={"width": 1600, "height": 986}, device_scale_factor=2, offline=True)
    page = ctx.new_page()
    page.on("pageerror", lambda e: problems.append(str(e)))
    page.on("request", lambda r: problems.append("network: " + r.url[:80]) if not r.url.startswith(("file:", "data:")) else None)
    page.goto(PAGE); page.wait_for_function("window.WadqApp && document.fonts.status === 'loaded'")

    def rel(outer, inner):
        """Where `inner` sits inside `outer`, as shares of its width and height."""
        a, b = page.locator(outer).first.bounding_box(), page.locator(inner).first.bounding_box()
        return [round((b["x"] - a["x"]) / a["width"], 4), round((b["y"] - a["y"]) / a["height"], 4), round(b["width"] / a["width"], 4), round(b["height"] / a["height"], 4)]

    def shot(name, selector=None, boxes=None, clip_h=None):
        file = OUT / f"{name}.jpg"
        if selector:
            box = page.locator(selector).first.bounding_box()
            page.locator(selector).first.screenshot(path=str(file), type="jpeg", quality=84)
            w, h = box["width"], box["height"]
        else:
            page.screenshot(path=str(file), type="jpeg", quality=84); w, h = 1600, 986
        meta[name] = {"file": f"shots/{name}.jpg", "w": round(w), "h": round(h),
                      "boxes": {k: (rel(selector, v) if selector else None) for k, v in (boxes or {}).items()}}

    S = "#view-stage .screen"
    bar = page.add_style_tag(content="header.top { position: static !important; }")      # the top bar must not lie over a tall element while it is photographed
    trig = page.evaluate("WadqApp.replay().trigIndex")
    # 1. the add-on, switched on, before paying
    page.click(f"{S} .toggle")
    shot("phone_add", PHONE, {"price": ".screen .price", "switch": ".screen .toggle"}); shot("desk_start", DESK, {"tiles": ".grid.g4", "chart": ".chart-wrap"})
    # 2. cover active, rain building up
    page.click(f"{S} .cta"); page.evaluate(f"WadqApp.seek({trig - 2})")
    shot("phone_home", PHONE, {"meter": ".screen .hero"}); shot("desk_rise", DESK, {"tiles": ".grid.g4", "chart": ".chart-wrap"})
    # 3. the trigger fires
    page.evaluate(f"WadqApp.seek({trig})")
    shot("phone_alert", PHONE, {"hero": ".screen .hero"}); shot("desk_trig", DESK, {"state": ".tile.alert", "chart": ".chart-wrap", "tiles": ".grid.g4"})
    # 4. two photos
    page.click(f"{S} .cta"); page.click(f"{S} .thumb[data-case=bonnet]")
    shot("phone_photos", PHONE, {"shots": ".screen .shots"})
    # 5. the check
    page.click(f"{S} .cta"); page.wait_for_selector(f"{S} .tier.on")
    shot("phone_check", PHONE, {"checks": ".screen .checks", "tier": ".screen .tier.on"})
    # 6. paid, and the ledger
    page.click(f"{S} .cta")
    shot("phone_paid", PHONE, {"amount": ".screen .hero"})
    shot("desk_paid", DESK, {"feed": ".feed .item.payout", "ledger": ".ledger", "paid": ".tile.ok"})
    # 7. one record changed, and caught
    page.click("#view-stage .btn.danger"); page.click("#view-stage .controls .btn:has-text('تحقق من السجل')")
    shot("desk_tamper", DESK, {"verdict": ".verdict", "ledger": ".ledger"})
    page.click("#view-stage .controls .btn:has-text('أعد السجل')")
    # 8. the other views, thirty hours after the trigger
    page.evaluate(f"WadqApp.seek({trig + 30})")
    bar.evaluate("e => e.remove()")
    page.evaluate("WadqApp.show('insurer')"); shot("wide_insurer")
    page.evaluate("WadqApp.show('regulator')")
    page.evaluate("(() => { const c = [...document.querySelectorAll('#view-regulator .card')].find(x => x.querySelector('.districts')); window.scrollTo(0, c.getBoundingClientRect().top + scrollY - document.querySelector('header.top').offsetHeight - 10); })()")
    page.wait_for_timeout(200); shot("wide_districts")
    page.evaluate("WadqApp.show('partner')"); shot("wide_partner")
    # 9. the flood the index missed
    page.add_style_tag(content="header.top { position: static !important; }")
    page.evaluate("WadqApp.show('stage'); WadqApp.load('JED-2011'); WadqApp.act.toggle(); WadqApp.act.buy(); WadqApp.seek(WadqApp.replay().n - 1)")
    shot("phone_miss", PHONE, {"note": ".screen .p-card.warn"}); shot("desk_miss", DESK, {"chart": ".chart-wrap", "tiles": ".grid.g4"})
    facts = page.evaluate("""(() => { WadqApp.load('JED-2022'); const r = WadqApp.replay();
        return { trigger_time: Wadq.fmtMinute(r.trigger.trigger_time), index_mm: r.trigger.index_mm, threshold_mm: r.threshold, peak_2011: WadqReplay.create('JED-2011').peak }; })()""")
    ctx.close(); browser.close()

(OUT / "shots.json").write_text(json.dumps({"page": "02_prototype/dist/wadq.html", "seen_in_page": facts, "shots": meta}, ensure_ascii=False, indent=1), encoding="utf-8")
for line in problems:
    print("PROBLEM", line)
total = sum((OUT / f"{n}.jpg").stat().st_size for n in meta)
print(f"{len(meta)} pictures, {total / 1024:.0f} KB; page says: {facts}")
sys.exit(1 if problems else 0)
