"""build_deck_pdf.py - prints the nine slides to one PDF on this computer: Wadq_Pitch_Deck_AR.pdf

The slides are the same files that are published to the Slides page (project/deck.css and
project/slides/*.html). The PDF carries its own fonts, so it looks the same on any screen and needs no
internet. Use it as the stage copy and as the upload if the Slides export is not at hand.

    python -X utf8 "Final Stage/03_pitch/deck/build_deck_pdf.py"

Needs Google Chrome (used through Playwright).
"""
import base64, json
from pathlib import Path
from playwright.sync_api import sync_playwright

HERE = Path(__file__).resolve().parent
PITCH = HERE.parent
FONTS = PITCH.parent / "02_prototype" / "app" / "fonts"
OUT = PITCH / "Wadq_Pitch_Deck_AR.pdf"
ARABIC = "U+0600-06FF, U+0750-077F, U+0870-088E, U+0890-0891, U+0897-08E1, U+08E3-08FF, U+200C-200E, U+2010-2011, U+204F, U+2E41, U+FB50-FDFF, U+FE70-FE74, U+FE76-FEFC"
LATIN = "U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD"
# the Slides page's own starting rules, so this print matches what the page shows
BASE = """
@page { size: 1920px 1080px; margin: 0 }
* { margin: 0 }
html, body { -webkit-print-color-adjust: exact; print-color-adjust: exact }
body { font: 32px/1.2 sans-serif }
body > section { width: 1920px !important; height: 1080px !important; overflow: hidden !important; box-sizing: border-box !important; position: relative; isolation: isolate; break-after: page }
aside { display: none !important }
h1 { font-size: 96px; font-weight: 600 } h2 { font-size: 64px; font-weight: 600 } h3 { font-size: 44px; font-weight: 600 }
p, li, h1, h2, h3, td, th { overflow-wrap: break-word; text-wrap: pretty }
table { width: 100%; border-collapse: separate; border-spacing: 0; border: solid #0003; border-width: 2px 0 0 2px }
th, td { padding: .35em .6em; text-align: left; border: solid #0003; border-width: 0 2px 2px 0 }
.rain { z-index: -1 }
"""

index = json.loads((HERE / "project" / "deck.json").read_text(encoding="utf-8"))
faces = "".join(
    f"@font-face{{font-family:'IBM Plex Sans Arabic';font-weight:{w};src:url(data:font/woff2;base64,"
    f"{base64.b64encode((FONTS / f'ibm-plex-sans-arabic-{sub}-{w}-normal.woff2').read_bytes()).decode()}) format('woff2');unicode-range:{rng}}}"
    for w in (400, 500, 600, 700) for sub, rng in (("arabic", ARABIC), ("latin", LATIN)))
css = (HERE / "project" / "deck.css").read_text(encoding="utf-8")
slides = "".join((HERE / "project" / "slides" / f"{sid}.html").read_text(encoding="utf-8") for sid in index["order"])
html = f"<!doctype html><html><head><meta charset='utf-8'><title>Wadq pitch deck</title><style>{BASE}{faces}{css}</style></head><body>{slides}</body></html>"
page_file = HERE / "deck_print.html"
page_file.write_text(html, encoding="utf-8")

with sync_playwright() as p:
    browser = p.chromium.launch(channel="chrome", headless=True)
    page = browser.new_page(viewport={"width": 1920, "height": 1080})
    page.set_default_timeout(30000)
    page.goto(page_file.as_uri()); page.wait_for_function("document.fonts.status === 'loaded'")
    todo = page.evaluate("[...document.querySelectorAll('.todo')].map(e => e.closest('section').id)")
    page.pdf(path=str(OUT), width="1920px", height="1080px", print_background=True, prefer_css_page_size=True)
    browser.close()
page_file.unlink()
print(f"{OUT.name}: {len(index['order'])} slides, {OUT.stat().st_size / 1024:.0f} KB; placeholders still to fill on: {sorted(set(todo)) or 'none'}")
