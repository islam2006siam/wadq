"""build_offline_kit.py - puts everything needed at the event into one folder that works with no internet, and proves it.

    python -X utf8 "Final Stage/06_review/build_offline_kit.py"

It copies the current files into  Final Stage/OFFLINE_KIT , writes a start page (index.html) that links to all of them,
then opens every page with the network switched off and fails if any of them asks for anything from the internet.
It also packs the folder into  Final Stage/Wadq_Offline_Kit.zip  for a USB stick or a phone.
"""
import html, re, shutil, sys, zipfile
from pathlib import Path
import fitz                                    # PyMuPDF
from docx import Document
from playwright.sync_api import sync_playwright

STAGE = Path(__file__).resolve().parent.parent
KIT = STAGE / "OFFLINE_KIT"
ZIP = STAGE / "Wadq_Offline_Kit.zip"

# (group, where it comes from, name in the kit, what the start page says about it)
ITEMS = [
    ("للعرض أمام اللجنة", "02_prototype/dist/wadq_V2.html", "prototype/wadq_V2.html", "النموذج الأولي", "الملف المرفوع، يعمل دون إنترنت: رحلة السائق، شركة التأمين، الهيئة، الشريك"),
    ("للعرض أمام اللجنة", "02_prototype/dist/wadq.html", "prototype/wadq.html", "النموذج الأولي، النسخة الأولى", "محفوظة للرجوع إليها؛ تختلف في بطاقة أحياء جدة فقط"),
    ("للعرض أمام اللجنة", "07_video/videos/Wadq_Prototype_Demo.mp4", "video/Wadq_Prototype_Demo.mp4", "فيديو النموذج الأولي", "دقيقتان تقريباً، بالعربية"),
    ("للعرض أمام اللجنة", "03_pitch/Wadq_Pitch_Deck_AR.pdf", "pitch/Wadq_Pitch_Deck_AR.pdf", "العرض التقديمي", "تسع شرائح، ملف PDF بخطوطه"),
    ("الوثائق المطلوبة", "04_documents/Wadq_Business_Model_Canvas_AR.pdf", "documents/Wadq_Business_Model_Canvas_AR.pdf", "نموذج العمل", "صفحة واحدة"),
    ("الوثائق المطلوبة", "04_documents/Wadq_One_Page_Summary_AR.pdf", "documents/Wadq_One_Page_Summary_AR.pdf", "الملخص في صفحة", "التحدي والحل والأثر وما بُني"),
    ("للتحضير", "03_pitch/Wadq_Pitch_Script_AR.docx", "pitch/Wadq_Pitch_Script_AR.docx", "نص العرض", "خمس دقائق في خمسة أجزاء"),
    ("للتحضير", "03_pitch/Wadq_Questions_AR.docx", "pitch/Wadq_Questions_AR.docx", "أجوبة الأسئلة المتوقعة", "واحد وثلاثون جواباً"),
    ("للتحضير", "03_pitch/rehearsal_timer.html", "pitch/rehearsal_timer.html", "مؤقّت التدريب", "خمس دقائق بأجزائها"),
    ("للتحضير", "03_pitch/question_drill.html", "pitch/question_drill.html", "تدريب الأسئلة", "سؤال، ثلاثون ثانية، ثم الجواب"),
    ("للتحضير", "05_event/Wadq_Event_Sheets_AR.docx", "event/Wadq_Event_Sheets_AR.docx", "أوراق الأيام الثلاثة", "الخطة ونقاط التحقق وقائمة الرفع"),
    ("للتحضير", "00_facts/FACT_SHEET.md", "facts/FACT_SHEET.md", "ورقة الحقائق", "كل رقم ومصدره (ملف نصي)"),
]

INDEX = """<!doctype html>
<html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>ودق · كل شيء دون إنترنت</title>
<style>
  * { box-sizing: border-box; } html, body { margin: 0; }
  body { font-family: 'Segoe UI', Tahoma, 'Noto Sans Arabic', system-ui, sans-serif; background: #f3f6fa; color: #0b1f3a; line-height: 1.6; padding: 28px 18px 40px; }
  main { max-width: 860px; margin: 0 auto; display: grid; gap: 22px; }
  h1 { margin: 0; font-size: 28px; } h1 small { display: block; font-size: 15px; font-weight: 400; color: #5b6b7f; }
  h2 { margin: 0 0 8px; font-size: 16px; color: #1c5db0; }
  .list { display: grid; gap: 8px; }
  a.item { display: grid; grid-template-columns: 1fr auto; gap: 4px 14px; align-items: center; background: #fff; border: 1px solid #dde5ef; border-radius: 14px; padding: 12px 16px; text-decoration: none; color: inherit; }
  a.item:hover, a.item:focus { border-color: #2a78d6; outline: none; }
  a.item b { font-size: 17px; } a.item span { grid-column: 1; font-size: 13.5px; color: #5b6b7f; }
  a.item i { grid-row: 1 / span 2; grid-column: 2; font-style: normal; font-size: 12px; color: #5b6b7f; direction: ltr; }
  p.note { margin: 0; font-size: 13.5px; color: #5b6b7f; }
</style></head><body><main>
<h1>ودق<small>يهطل المطر… فيصلك التعويض · كل ما يلزم في البرمجان، دون إنترنت</small></h1>
__GROUPS__
<p class="note">كل الملفات في هذا المجلد. لا يحتاج أي منها إلى اتصال. انسخ المجلد كله إلى وحدة USB وإلى الجوال قبل الحضور.</p>
</main></body></html>
"""


def size_text(f):
    n = f.stat().st_size
    return f"{n / 1048576:.1f} MB" if n >= 1048576 else f"{n / 1024:.0f} KB"


def build():
    if KIT.exists():
        shutil.rmtree(KIT)
    missing = [src for _, src, *_ in ITEMS if not (STAGE / src).exists()]
    if missing:
        sys.exit("cannot build the kit, these files do not exist yet: " + ", ".join(missing))
    groups = {}
    for group, src, dst, title, about in ITEMS:
        (KIT / dst).parent.mkdir(parents=True, exist_ok=True); shutil.copy2(STAGE / src, KIT / dst)
        groups.setdefault(group, []).append((dst, title, about))
    blocks = []
    for group, rows in groups.items():
        links = "".join(f'<a class="item" href="{html.escape(dst)}"><b>{html.escape(title)}</b><i>{dst.rsplit(".", 1)[1].upper()} · {size_text(KIT / dst)}</i><span>{html.escape(about)}</span></a>' for dst, title, about in rows)
        blocks.append(f'<section><h2>{html.escape(group)}</h2><div class="list">{links}</div></section>')
    (KIT / "index.html").write_text(INDEX.replace("__GROUPS__", "\n".join(blocks)), encoding="utf-8")


def check():
    problems, lines = [], []
    files = sorted(f for f in KIT.rglob("*") if f.is_file())
    # 1. nothing in a page may be fetched from the internet (links a person may choose to follow do not count)
    fetch = re.compile(r'''<(?:script|img|link|iframe|video|audio|source)\b[^>]*\b(?:src|href)\s*=\s*["']?(https?:)?//''', re.I)
    for f in files:
        # the text inside <script> is code and sample text, not tags: the browser test below is what proves those parts
        if f.suffix == ".html" and fetch.search(re.sub(r"<script[^>]*>.*?</script>", "", f.read_text(encoding="utf-8", errors="replace"), flags=re.S | re.I)):
            problems.append(f"{f.relative_to(KIT)}: loads something from the internet")
    # 2. every page opens and works with the network off
    with sync_playwright() as p:
        browser = p.chromium.launch(channel="chrome", headless=True)
        ctx = browser.new_context(viewport={"width": 1280, "height": 800}, offline=True)
        for f in files:
            if f.suffix != ".html":
                continue
            page = ctx.new_page(); seen = []
            page.on("request", lambda r, seen=seen: seen.append(r.url) if not r.url.startswith(("file:", "data:", "blob:")) else None)
            page.on("pageerror", lambda e, f=f: problems.append(f"{f.relative_to(KIT)}: page error: {e}"))
            page.goto(f.as_uri()); page.wait_for_timeout(700)
            if seen:
                problems.append(f"{f.relative_to(KIT)}: asked the network for {seen[0][:70]}")
            if f.name == "index.html":
                for href in page.eval_on_selector_all("a.item", "els => els.map(e => e.getAttribute('href'))"):
                    if not (KIT / href).exists():
                        problems.append(f"index.html links to a missing file: {href}")
            if f.name in ("wadq.html", "wadq_V2.html"):
                page.wait_for_function("window.WadqApp && document.fonts.status === 'loaded'")
                page.click("#view-stage .screen .toggle"); page.click("#view-stage .screen .cta")
                if page.evaluate("document.querySelector('#view-stage .screen').dataset.screen") != "home":
                    problems.append("prototype: buying the add-on did not work offline")
            lines.append(f"   page    {str(f.relative_to(KIT)):46s} opens offline, {len(seen)} network requests")
            page.close()
        video = next((f for f in files if f.suffix == ".mp4"), None)
        if video:
            page = ctx.new_page(); page.goto(video.as_uri())                 # Chrome opens a video file in its own player page
            try:
                page.wait_for_function("document.querySelector('video') && document.querySelector('video').readyState >= 1", timeout=20000)
                d = page.evaluate("document.querySelector('video').duration")
                lines.append(f"   video   {str(video.relative_to(KIT)):46s} plays offline, {d:.0f} seconds, {size_text(video)}")
            except Exception:
                problems.append("the video does not open in the browser")
        browser.close()
    # 3. the documents open
    for f in files:
        if f.suffix == ".pdf":
            with fitz.open(f) as d:
                fonts = {x[3] for pg in d for x in pg.get_fonts()}
                lines.append(f"   pdf     {str(f.relative_to(KIT)):46s} {d.page_count} page(s), {len(fonts)} fonts inside the file")
        elif f.suffix == ".docx":
            n = len(Document(str(f)).paragraphs)
            lines.append(f"   docx    {str(f.relative_to(KIT)):46s} opens, {n} paragraphs")
    return problems, lines


if __name__ == "__main__":
    build()
    problems, lines = check()
    if ZIP.exists():
        ZIP.unlink()
    if not problems:
        with zipfile.ZipFile(ZIP, "w", zipfile.ZIP_DEFLATED) as z:
            for f in sorted(KIT.rglob("*")):
                if f.is_file():
                    z.write(f, Path("Wadq_Offline_Kit") / f.relative_to(KIT))
    total = sum(f.stat().st_size for f in KIT.rglob("*") if f.is_file())
    print(f"Offline kit: {sum(1 for f in KIT.rglob('*') if f.is_file())} files, {total / 1048576:.1f} MB, in {KIT}")
    print("\n".join(lines))
    for line in problems:
        print("PROBLEM", line)
    print("Everything in the kit works with no internet." + (f" Packed: {ZIP.name}, {ZIP.stat().st_size / 1048576:.1f} MB." if not problems else "") if not problems else f"{len(problems)} problem(s): the kit is not ready.")
    sys.exit(1 if problems else 0)
