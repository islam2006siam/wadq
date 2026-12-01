"""check_submission.py - the last gate before upload on Saturday 5 December (deadline 12:20).

It checks the five deliverables against the rules of the participant guide, runs the number audit and the
engine tests, and copies the files that are ready into  Final Stage/SUBMIT  under their upload names.

    python -X utf8 "Final Stage/06_review/check_submission.py"

Exit code 0 only when all five are ready.
"""
import json, re, shutil, subprocess, sys
from pathlib import Path
import fitz  # PyMuPDF

HERE = Path(__file__).resolve().parent
STAGE = HERE.parent
SUBMIT = STAGE / "SUBMIT"
LIMIT_MB = 20
PLACEHOLDER = re.compile(r'class="[^"]*\btodo\b')                 # a mark left for the team to fill in


def pages(pdf):
    with fitz.open(pdf) as d:
        return d.page_count


def marks(*files):
    return sum(len(PLACEHOLDER.findall(f.read_text(encoding="utf-8"))) for f in files if f.exists())


def run(cmd, cwd=None):
    r = subprocess.run(cmd, cwd=cwd, capture_output=True, text=True, encoding="utf-8", errors="replace", shell=isinstance(cmd, str))
    return r.returncode, (r.stdout or "") + (r.stderr or "")


rows, ready = [], {}


def item(n, name, file, problems, upload_name=None):
    ok = not problems and file is not None and Path(file).exists()
    size = f"{Path(file).stat().st_size / 1048576:.2f} MB" if file and Path(file).exists() else "-"
    rows.append((n, name, Path(file).name if file else "-", size, "READY" if ok else "NOT READY: " + "; ".join(problems or ["file missing"])))
    ready[n] = ok
    if ok and upload_name:
        SUBMIT.mkdir(exist_ok=True); shutil.copy2(file, SUBMIT / upload_name)


def common(file, problems):
    if not Path(file).exists():
        problems.append("file missing"); return False
    if Path(file).stat().st_size > LIMIT_MB * 1048576:
        problems.append(f"larger than {LIMIT_MB} MB")
    return True


# 1. prototype: the one-file app, or a short video of it
proto = STAGE / "02_prototype" / "dist" / "wadq.html"; video = STAGE / "07_video" / "videos" / "Wadq_Prototype_Demo.mp4"
video = video if video.exists() else None
p = []
if video: common(video, p)
if common(proto, p):
    report = json.loads((STAGE / "02_prototype" / "tests" / "parity_report.json").read_text(encoding="utf-8"))
    if report["failed"]: p.append("browser engine no longer matches the R engine")
    code, out = run("node --test tests/engine.test.mjs", cwd=STAGE / "02_prototype")
    if code: p.append("engine unit tests fail")
    code, out = run([sys.executable, "-X", "utf8", "-I", "tools/flow_check.py"], cwd=STAGE / "02_prototype")
    if code: p.append("the flow check fails: run  npm run flow  in 02_prototype")
item(1, "Prototype (short video)" if video else "Prototype (file)", video or proto, p, ("Wadq_Prototype_Demo.mp4" if video else "Wadq_Prototype.html"))
if video and not p:
    shutil.copy2(proto, SUBMIT / "Wadq_Prototype.html")                    # the working file travels with the video, for the offline demo on stage

# 2. pitch deck: PDF, 8 to 10 slides
deck = STAGE / "03_pitch" / "Wadq_Pitch_Deck_AR.pdf"; p = []
if common(deck, p):
    n = pages(deck)
    if not 8 <= n <= 10: p.append(f"{n} slides (the guide asks for 8 to 10)")
    m = marks(*sorted((STAGE / "03_pitch" / "deck" / "project" / "slides").glob("*.html")))
    if m: p.append(f"{m} placeholders still on the slides (team name, names)")
    newest = max(f.stat().st_mtime for f in (STAGE / "03_pitch" / "deck" / "project").rglob("*") if f.is_file())
    if newest > deck.stat().st_mtime + 2: p.append("slides changed after the PDF was built: run build_deck_pdf.py")
item(2, "Pitch deck (PDF, 8-10 slides)", deck, p, "Wadq_Pitch_Deck.pdf")

# 3. code or working demo link
link_file = STAGE / "SUBMIT" / "link.txt"; p = []
link = link_file.read_text(encoding="utf-8").strip() if link_file.exists() else ""
if not re.match(r"https://\S+$", link): p.append("write the link into SUBMIT/link.txt")
private = False
if not p and "github.com/" in link:                       # is the repository private? (asks GitHub; skipped when offline)
    code, out = run(["gh", "repo", "view", link.split("github.com/")[1].strip("/"), "--json", "visibility", "-q", ".visibility"])
    private = code == 0 and out.strip().upper() == "PRIVATE"
rows.append((3, "Code or demo link", "link.txt", "-", ("READY (private repository: the judges need to be given access)" if private else "READY") if not p else "NOT READY: " + "; ".join(p))); ready[3] = not p

# 4. business model canvas and 5. one-page summary: one page each
for n, name, pdf, src, up in ((4, "Business model canvas (PDF)", "Wadq_Business_Model_Canvas_AR.pdf", "bmc.html", "Wadq_Business_Model_Canvas.pdf"),
                              (5, "One-page summary (PDF)", "Wadq_One_Page_Summary_AR.pdf", "summary.html", "Wadq_One_Page_Summary.pdf")):
    f = STAGE / "04_documents" / pdf; p = []
    if common(f, p):
        if pages(f) != 1: p.append(f"{pages(f)} pages, must be one")
        m = marks(STAGE / "04_documents" / src)
        if m: p.append(f"{m} placeholders still to fill")
    item(n, name, f, p, up)

# every number against the fact sheet
code, out = run([sys.executable, "-X", "utf8", str(HERE / "audit_numbers.py")])
audit = out.strip().splitlines()[-1] if out.strip() else "no output"

print("Submission check, deadline Saturday 5 December 12:20 (upload by 12:00)\n")
for n, name, file, size, status in rows:
    print(f" {n}. {name:34s} {file:38s} {size:>9s}  {status}")
print(f"\n Numbers: {'OK - ' + audit if code == 0 else 'PROBLEM - run audit_numbers.py and read its list'}")
print(f" Ready: {sum(ready.values())} of 5." + ("  Files copied to Final Stage/SUBMIT." if any(ready.values()) else ""))
if not (STAGE / "02_prototype" / "BUILT_AT_EVENT.md").exists():
    print(" Note: 02_prototype/BUILT_AT_EVENT.md does not exist yet. The summary's three-day box must quote only what that file records.")
print(" Still by hand: team name exactly as registered; open each file on a second device; copy on USB and phone.")
sys.exit(0 if all(ready.values()) and code == 0 else 1)
