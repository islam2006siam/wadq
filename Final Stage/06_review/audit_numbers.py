"""audit_numbers.py - checks that every number in the final-stage material is a number of the fact sheet.

It reads the deck slides, the business model canvas, the one-page summary, the pitch script, the answers,
the insurance expert's question file and the event sheets, pulls out every number, and lists each one that the fact sheet does not hold.
Dates, clock times, slide numbers and small counts are allowed without being facts.

    python -X utf8 "Final Stage/06_review/audit_numbers.py"

Exit code 1 if any number is unknown, so it can be the last gate before upload.
"""
import json, re, sys
from pathlib import Path
from docx import Document

HERE = Path(__file__).resolve().parent
STAGE = HERE.parent
FACTS = json.loads((STAGE / "00_facts" / "facts.json").read_text(encoding="utf-8"))
NUM = re.compile(r"(?<![\w.])\d[\d,]*(?:\.\d+)?")


def norm(tok):
    return float(tok.replace(",", ""))


# ---------------------------------------------------------------- what the fact sheet holds
allowed = set()


def walk(x):
    if isinstance(x, bool): return
    if isinstance(x, (int, float)): allowed.add(float(x))
    elif isinstance(x, str): allowed.update(norm(t) for t in NUM.findall(x))
    elif isinstance(x, dict): [walk(v) for v in x.values()]
    elif isinstance(x, list): [walk(v) for v in x]


walk(FACTS["numbers"])
for f in FACTS["facts"]:
    walk(f["value"]); walk(f.get("say_ar") or "")
allowed.update(v / 1e6 for v in list(allowed) if v >= 1e6)          # 8,250,000 may be written as 8.25 million
allowed.update({250.0})                                               # "250 ألف وثيقة" = 250,000 policies

# numbers that are not facts: calendar, clock, counting
YEARS = {float(y) for y in range(1981, 2031)}
SMALL = {float(i) for i in range(0, 32)}                              # days of the month, list numbers, slide numbers, small counts


def clean_html(text):
    text = re.sub(r"<style.*?</style>|<svg.*?</svg>|<script.*?</script>", " ", text, flags=re.S)
    text = re.sub(r"<[^>]+>", " ", text)
    return re.sub(r"&\w+;", " ", text)


def docx_text(path):
    d = Document(path); out = [p.text for p in d.paragraphs]
    for t in d.tables:
        for row in t.rows:
            out += [c.text for c in row.cells]
    return "\n".join(out)


SOURCES = []
for f in sorted((STAGE / "03_pitch" / "deck" / "project" / "slides").glob("*.html")):
    SOURCES.append(("deck: " + f.stem, clean_html(f.read_text(encoding="utf-8"))))
for name in ("bmc.html", "summary.html"):
    f = STAGE / "04_documents" / name
    if f.exists(): SOURCES.append((name, clean_html(f.read_text(encoding="utf-8"))))
for f in [STAGE / "03_pitch" / "Wadq_Pitch_Script_AR.docx", STAGE / "03_pitch" / "Wadq_Questions_AR.docx", STAGE / "03_pitch" / "Wadq_Faris_Questions_AR.docx",
          STAGE / "05_event" / "Wadq_Event_Sheets_AR.docx"]:
    if f.exists(): SOURCES.append((f.name, docx_text(f)))

unknown, total = [], 0
for name, text in SOURCES:
    text = re.sub(r"نحو \d+ كلمة", " ", text)                          # word counts printed under each part of the script
    text = re.sub(r"(?m)^\s*\d{1,3}\.\s", " ", text)                  # the number in front of each question
    text = re.sub(r"\d+ (?:سؤالاً|سهلاً|صعباً)", " ", text)            # how many questions a file holds
    text = re.sub(r"\b\d{1,2}:\d{2}\b", " ", text)                    # clock times
    text = re.sub(r"\b\d{1,2}/\d{1,2}\b", " ", text)                  # day/month on the chart axis
    text = re.sub(r"\b\d:\d{2}\s*[–-]\s*\d:\d{2}\b", " ", text)       # timing ranges of the script
    for m in NUM.finditer(text):
        v = norm(m.group(0)); total += 1
        if v in allowed or v in YEARS or v in SMALL: continue
        ctx = re.sub(r"\s+", " ", text[max(0, m.start() - 38): m.end() + 38]).strip()
        unknown.append((name, m.group(0), ctx))

print(f"{total} numbers read in {len(SOURCES)} files; {len(allowed)} numbers in the fact sheet")
if not unknown:
    print("Every number is in the fact sheet.")
for name, tok, ctx in unknown:
    print(f"  NOT IN FACT SHEET  {name}: {tok}   …{ctx}…")
sys.exit(1 if unknown else 0)
