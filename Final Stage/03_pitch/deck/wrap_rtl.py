"""wrap_rtl.py - puts right-to-left marks around every text of every slide.

The Slides page lays text out left to right even for Arabic, so a closing full stop or bracket lands on
the wrong side. Wrapping each text in U+202B ... U+202C fixes that. Run this after any change to the
slide files; it is safe to run twice (old marks are removed first).

    python -X utf8 "Final Stage/03_pitch/deck/wrap_rtl.py"
"""
import re
from pathlib import Path

RLE, PDF = "‫", "‬"
SLIDES = Path(__file__).resolve().parent / "project" / "slides"
count = 0


def wrap(m):
    global count
    if not m.group(3).strip():
        return m.group(0)
    count += 1
    return f"<{m.group(1)}{m.group(2)}>{RLE}{m.group(3)}{PDF}</{m.group(1)}>"


for f in sorted(SLIDES.glob("*.html")):
    s = f.read_text(encoding="utf-8")
    for ch in (RLE, PDF, "⁧", "⁩"):
        s = s.replace(ch, "")
    s = re.sub(r"<(p|h1|h2|h3|td|th)((?:\s[^>]*)?)>(.*?)</\1>", wrap, s, flags=re.S)
    assert s.count(RLE) == s.count(PDF), f.name
    f.write_text(s, encoding="utf-8")
print(f"{count} texts wrapped in {len(list(SLIDES.glob('*.html')))} slides")
