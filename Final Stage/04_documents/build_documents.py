"""build_documents.py - prints two of the five final deliverables as PDF, in Arabic:

    Wadq_Business_Model_Canvas_AR.pdf     A4 landscape, one page
    Wadq_One_Page_Summary_AR.pdf          A4 portrait, one page

Each page is an HTML template in this folder with {{tokens}}; every number is filled in from
../00_facts/facts.json. Text in yellow is for the team to complete before upload.

    python -X utf8 "Final Stage/04_documents/build_documents.py"

Needs Google Chrome (used through Playwright to print the pages).
"""
import base64, json, re, sys
from datetime import date
from pathlib import Path
from playwright.sync_api import sync_playwright

HERE = Path(__file__).resolve().parent
STAGE = HERE.parent
N = json.loads((STAGE / "00_facts" / "facts.json").read_text(encoding="utf-8"))["numbers"]
FONT_DIR = STAGE / "02_prototype" / "app" / "fonts"
MONTHS = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"]
ARABIC = "U+0600-06FF, U+0750-077F, U+0870-088E, U+0890-0891, U+0897-08E1, U+08E3-08FF, U+200C-200E, U+2010-2011, U+204F, U+2E41, U+FB50-FDFF, U+FE70-FE74, U+FE76-FEFC"
LATIN = "U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD"


def n(x, d=0):
    return f"{x:,.{d}f}"


def fonts_css():
    """The typeface placed inside the page, so the PDF carries it."""
    out = []
    for w in (400, 500, 600, 700):
        for sub, rng in (("arabic", ARABIC), ("latin", LATIN)):
            b64 = base64.b64encode((FONT_DIR / f"ibm-plex-sans-arabic-{sub}-{w}-normal.woff2").read_bytes()).decode()
            out.append(f"@font-face{{font-family:'IBM Plex Sans Arabic';font-weight:{w};src:url(data:font/woff2;base64,{b64}) format('woff2');unicode-range:{rng}}}")
    return "\n".join(out)


LOGO = ('<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M20 3.5c5.2 6.4 11 12.3 11 19.3A11 11 0 0 1 20 34 11 11 0 0 1 9 22.8c0-7 5.8-12.9 11-19.3z" fill="#2a78d6"/>'
        '<path d="M14.8 22.6l3.7 3.7 7-7.4" fill="none" stroke="#fff" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/><circle cx="31.5" cy="8.5" r="3.2" fill="#d6336c"/></svg>')


def rain_chart():
    """Jeddah, 24 Nov 2022, from the same data file the prototype carries: hourly rain, rolling 24 h total, threshold, trigger."""
    text = (STAGE / "02_prototype" / "app" / "js" / "data.js").read_text(encoding="utf-8")
    data = json.loads(text[text.index("window.WADQ_DATA = ") + len("window.WADQ_DATA = "):].rstrip().rstrip(";"))
    ev = next(e for e in data["events"] if e["id"] == "JED-2022")
    thr = next(c for c in data["cities"] if c["id"] == "Jeddah")["threshold"]
    mm = ev["mm"]; roll = [round(sum(mm[max(0, i - 23): i + 1]), 6) for i in range(len(mm))]
    first, last, W, H, top = 48, 167, 1000, 170, 70.0
    x = lambda i: W - (i - first) / (last - first) * W           # time runs right to left, as the page reads
    y = lambda v: H - v / top * H
    trig = next(i for i in range(len(roll)) if roll[i] >= thr)
    assert round(max(roll), 1) == N["jeddah_mm"]["JED-2022"] and trig == 83, (max(roll), trig)      # 62.2 mm, trigger at 11:00 on the event day
    bars = "".join(f"M{x(i) - 2.6:.1f} {H}v-{mm[i] / top * H:.1f}h5.2v{mm[i] / top * H:.1f}z" for i in range(first, last + 1) if mm[i] > 0.05)
    line = "".join(f"{'M' if i == first else 'L'}{x(i):.1f} {y(roll[i]):.1f}" for i in range(first, last + 1))
    return (f'<svg viewBox="0 0 {W} {H}" preserveAspectRatio="none" aria-label="المطر بالساعة في جدة، 23 إلى 27 نوفمبر 2022">'
            f'<rect x="0" y="0" width="{W}" height="{y(thr):.1f}" fill="#d6336c" opacity="0.12"/>'
            f'<line x1="0" y1="{y(thr):.1f}" x2="{W}" y2="{y(thr):.1f}" stroke="#ff7aa5" stroke-width="1.6" stroke-dasharray="8 6" vector-effect="non-scaling-stroke"/>'
            f'<path d="{bars}" fill="#35d29b"/><path d="{line}" fill="none" stroke="#6fb1ff" stroke-width="2.4" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>'
            f'<line x1="{x(trig):.1f}" y1="0" x2="{x(trig):.1f}" y2="{H}" stroke="#fff" stroke-width="1.4" vector-effect="non-scaling-stroke"/>'
            f'<line x1="0" y1="{H}" x2="{W}" y2="{H}" stroke="#33496b" stroke-width="1.4" vector-effect="non-scaling-stroke"/></svg>')


today = date(2026, 12, 5)                                        # the documents carry the day they are submitted
T = {
    "fonts": fonts_css(), "logo": LOGO, "chart": rain_chart(), "date": f"{today.day} {MONTHS[today.month - 1]} {today.year}",
    "voice_quote": N["voices"]["voice_tpl"]["quote"], "voice_date": N["voices"]["voice_tpl"]["date_ar"],
    "price": N["price"], "tier1": n(N["tiers"][0]), "tier2": n(N["tiers"][1]), "tier3": n(N["tiers"][2]), "confirm_hours": N["confirm_hours"],
    "tpl_m": n(N["tpl_vehicles"] / 1e6, 2), "hours": n(N["hours"]), "years": N["years"], "events": N["events"], "tests": N["tests"],
    "fee_share": N["fee_share"], "fee": n(N["fee_per_policy"], 2), "target_2029": n(N["targets"]["y2029"]), "revenue_2029": n(N["revenue_m"]["y2029"], 2),
    "fixed_sandbox": n(N["fixed_cost_m"]["sandbox"], 1), "fixed_2029": n(N["fixed_cost_m"]["y2029"], 1), "variable": n(N["variable_cost_per_policy"], 1),
    "be_policies": n(N["break_even"]["policies"]), "be_share": N["break_even"]["share_of_tpl"], "be_year": N["break_even"]["year"],
    "loss_ratio": N["loss_ratio"], "var200": n(N["portfolio"]["var200_m"], 1), "var200_net": n(N["portfolio"]["var200_net_m"], 1),
    "sandbox_policies": n(N["sandbox_policies"]), "vehicles_2009": n(N["vehicles_2009"]), "paid_total": N["paid_total_m"], "vehicles_paid": n(N["vehicles_paid"]),
    "market": N["market_m"], "complaints_target": N["complaints_target"], "complaints_motor": N["complaints_motor"],
    "thr_jeddah": n(N["thresholds"]["Jeddah"], 1), "peak_2022": n(N["jeddah_mm"]["JED-2022"], 1), "doc_hits": N["index"]["doc_hits"], "doc_events": N["index"]["doc_events"],
    "parity": json.loads((STAGE / "02_prototype" / "tests" / "parity_report.json").read_text(encoding="utf-8"))["checks"],
}


def fill(name):
    html = (HERE / f"{name}.template.html").read_text(encoding="utf-8")
    html = re.sub(r"\{\{(\w+)\}\}", lambda m: str(T[m.group(1)]), html)          # an unknown token stops the build
    out = HERE / f"{name}.html"; out.write_text(html, encoding="utf-8")
    return out


PAGES = [("bmc", "Wadq_Business_Model_Canvas_AR.pdf", 297, 210), ("summary", "Wadq_One_Page_Summary_AR.pdf", 210, 297)]
with sync_playwright() as p:
    browser = p.chromium.launch(channel="chrome", headless=True)
    for name, pdf, w, h in PAGES:
        src = fill(name)
        page = browser.new_page(viewport={"width": round(w * 96 / 25.4), "height": round(h * 96 / 25.4)}, device_scale_factor=2)
        page.goto(src.as_uri()); page.wait_for_function("document.fonts.status === 'loaded'")
        # nothing may run past the page, and no block may hide part of its text
        over = page.evaluate("""() => { const pg = document.querySelector('.page').getBoundingClientRect(); const bad = [];
            for (const e of document.querySelectorAll('.b, .card, .tile, .d, .limit, .ask, .chart, .body')) {
              if (e.scrollHeight > e.clientHeight + 1) bad.push((e.className || e.tagName) + ' is cut by ' + (e.scrollHeight - e.clientHeight) + 'px');
              const r = e.getBoundingClientRect(); if (r.bottom > pg.bottom + 1 || r.right > pg.right + 1 || r.left < pg.left - 1) bad.push((e.className || e.tagName) + ' runs past the page'); }
            return bad; }""")
        page.screenshot(path=str(HERE / f"{name}_preview.png"))
        page.pdf(path=str(HERE / pdf), width=f"{w}mm", height=f"{h}mm", print_background=True, prefer_css_page_size=True)
        kb = (HERE / pdf).stat().st_size / 1024
        print(f"{pdf}: {kb:.0f} KB{'  PROBLEMS: ' + '; '.join(over) if over else '  (nothing cut, nothing past the page)'}")
        page.close()
    browser.close()
