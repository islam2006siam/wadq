"""check_submission.py - the last gate before upload on Saturday 5 December (deadline 12:20).

It checks the five deliverables against the rules of the participant guide, runs the tests and the number audit,
and fills  Final Stage/SUBMIT  with exactly the five things to upload, numbered as in the upload form:

    1_Prototype.html   2_Pitch_Deck.pdf   3_Code_Link.txt   4_Business_Model_Canvas.pdf   5_One_Page_Summary.pdf

File 1 is V2 of the prototype (02_prototype/dist/wadq_V2.html). Version 1 stays in 02_prototype/dist/wadq.html and is
not copied here. One more file is left in the folder untouched: V2_Map_Notes_AR_EN.docx, a note for the team written by
build_v2_map_notes.py. It is not a deliverable.

A file that is not ready carries DRAFT in its name, so it cannot be uploaded by mistake. NOTE.txt in the same folder
says what is ready, what is missing and why; its lower part comes from note_text.txt beside this script.

    python -X utf8 "Final Stage/06_review/check_submission.py"

Exit code 0 only when all five are ready.
"""
import json, re, shutil, subprocess, sys
from datetime import datetime
from pathlib import Path
import fitz  # PyMuPDF

HERE = Path(__file__).resolve().parent
STAGE = HERE.parent
SUBMIT = STAGE / "SUBMIT"
LINK = SUBMIT / "3_Code_Link.txt"                                 # the one file in SUBMIT that is typed by hand
LIMIT_MB = 20
PROTOTYPE_AS = "html"                                             # what goes into the prototype field: "html" (the working file) or "video"
VIDEO_ALSO = False                                                # with "html": copy the video into the folder as well (the team decided on 4 December not to submit a video)
KEEP_VERSION_1 = False                                            # copy version 1 into the folder beside V2: asked for on 4 December and taken out again the same day, at the team lead's word
NOTES = "V2_Map_Notes_AR_EN.docx"                                 # a note for the team (build_v2_map_notes.py); this script leaves it where it is
PLACEHOLDER = re.compile(r'class="[^"]*\btodo\b')                 # a mark left for the team to fill in


def pages(pdf):
    with fitz.open(pdf) as d:
        return d.page_count


def marks(*files):
    return sum(len(PLACEHOLDER.findall(f.read_text(encoding="utf-8"))) for f in files if f.exists())


def waiting():
    """How many three-day tasks the summary states as done while the record still says 'to do'."""
    record = STAGE / "02_prototype" / "BUILT_AT_EVENT.md"
    if not record.exists():
        return 0
    k = 0
    for line in record.read_text(encoding="utf-8").splitlines():
        cells = [c.strip().lower() for c in line.strip().strip("|").split("|")]
        if len(cells) >= 4 and cells[1] == "yes" and cells[2].startswith("to do"):
            k += 1
    return k


def run(cmd, cwd=None):
    r = subprocess.run(cmd, cwd=cwd, capture_output=True, text=True, encoding="utf-8", errors="replace", shell=isinstance(cmd, str))
    return r.returncode, (r.stdout or "") + (r.stderr or "")


def common(file, problems):
    if not Path(file).exists():
        problems.append("file missing"); return False
    if Path(file).stat().st_size > LIMIT_MB * 1048576:
        problems.append(f"larger than {LIMIT_MB} MB")
    return True


# ---- the folder starts clean every time; only the hand-typed link is kept ----
SUBMIT.mkdir(exist_ok=True)
if (SUBMIT / "link.txt").exists() and not LINK.exists():
    (SUBMIT / "link.txt").rename(LINK)                            # the name used by earlier versions of this script
for f in SUBMIT.iterdir():
    if f.is_file() and f != LINK and f.name != NOTES:
        f.unlink()

rows, ready = [], {}


def item(n, what, source, problems, stem, remark=""):
    """Record one deliverable and copy it into SUBMIT, with DRAFT in the name while it is not ready."""
    ok = not problems and source is not None and Path(source).exists()
    name, size = "-", "-"
    if source is not None and Path(source).exists():
        name = f"{n}_{stem}{'' if ok else '_DRAFT'}{Path(source).suffix}"
        shutil.copy2(source, SUBMIT / name); size = f"{Path(source).stat().st_size / 1048576:.2f} MB"
    rows.append((n, what, name, size, ("READY" + (". " + remark if remark else "")) if ok else "NOT READY: " + "; ".join(problems or ["file missing"])))
    ready[n] = ok


# 1. prototype: the working file itself, or a short video of it (the working file must pass its tests either way)
#    From 4 December the working file is V2, which draws the regulator's districts as squares; each version has its own flow check.
proto = STAGE / "02_prototype" / "dist" / "wadq_V2.html"; first = STAGE / "02_prototype" / "dist" / "wadq.html"; video = STAGE / "07_video" / "videos" / "Wadq_Prototype_Demo.mp4"
p = []
if PROTOTYPE_AS == "video": common(video, p)
if common(proto, p):
    report = json.loads((STAGE / "02_prototype" / "tests" / "parity_report.json").read_text(encoding="utf-8"))
    if report["failed"]: p.append("browser engine no longer matches the R engine")
    code, out = run("node --test tests/engine.test.mjs", cwd=STAGE / "02_prototype")
    if code: p.append("engine unit tests fail")
    code, out = run([sys.executable, "-X", "utf8", "-I", "tools/flow_check_V2.py"], cwd=STAGE / "02_prototype")
    if code: p.append("the flow check of V2 fails: run  python -X utf8 -I tools/flow_check_V2.py  in 02_prototype")
if PROTOTYPE_AS == "html":
    item(1, "Prototype (working file, V2)", proto if proto.exists() else None, p, "Prototype")
    if KEEP_VERSION_1 and first.exists():                         # version 1 stays in the folder, under a name that cannot be taken for file 1
        v = []; common(first, v)
        code, out = run([sys.executable, "-X", "utf8", "-I", "tools/flow_check.py"], cwd=STAGE / "02_prototype")
        if code: v.append("its flow check fails: run  npm run flow  in 02_prototype")
        name = "1_Prototype_version_1" + ("" if not v else "_DRAFT") + ".html"; shutil.copy2(first, SUBMIT / name)
        rows.append(("1b", "Prototype, version 1 (kept)", name, f"{first.stat().st_size / 1048576:.2f} MB",
                     "READY. Kept beside file 1, not a sixth deliverable: file 1 is the one to upload" if not v else "NOT READY: " + "; ".join(v)))
    if VIDEO_ALSO and video.exists():                             # the video goes in too: the same field takes it if the form refuses .html
        v = []; common(video, v)
        name = "1_Prototype_Video" + ("" if not v else "_DRAFT") + ".mp4"; shutil.copy2(video, SUBMIT / name)
        rows.append(("1b", "Prototype (short video, same field)", name, f"{video.stat().st_size / 1048576:.2f} MB", "READY. Upload it instead of the file above if the form refuses .html" if not v else "NOT READY: " + "; ".join(v)))
else:
    item(1, "Prototype (short video)", video if video.exists() else None, p, "Prototype_Video")

# 2. pitch deck: PDF, 8 to 10 slides
deck = STAGE / "03_pitch" / "Wadq_Pitch_Deck_AR.pdf"; p = []
if common(deck, p):
    n = pages(deck)
    if not 8 <= n <= 10: p.append(f"{n} slides (the guide asks for 8 to 10)")
    m = marks(*sorted((STAGE / "03_pitch" / "deck" / "project" / "slides").glob("*.html")))
    if m: p.append(f"{m} gaps still on the slides")
    newest = max(f.stat().st_mtime for f in (STAGE / "03_pitch" / "deck" / "project").rglob("*") if f.is_file())
    if newest > deck.stat().st_mtime + 2: p.append("slides changed after the PDF was built: run build_deck_pdf.py")
item(2, "Pitch deck (PDF, 8-10 slides)", deck, p, "Pitch_Deck")

# 3. code or working demo link: typed by hand into SUBMIT/3_Code_Link.txt
p = []
link = LINK.read_text(encoding="utf-8-sig").strip() if LINK.exists() else ""
if not re.match(r"https://\S+$", link): p.append("write the link into SUBMIT/3_Code_Link.txt")
private = False
if not p and "github.com/" in link:                       # is the repository private? (asks GitHub; skipped when offline)
    code, out = run(["gh", "repo", "view", link.split("github.com/")[1].strip("/"), "--json", "visibility", "-q", ".visibility"])
    private = code == 0 and out.strip().upper() == "PRIVATE"
rows.append((3, "Code or demo link", LINK.name if LINK.exists() else "-", "-",
             ("READY. The repository is private: the judges cannot open it until you give them access" if private else "READY") if not p else "NOT READY: " + "; ".join(p)))
ready[3] = not p

# 4. business model canvas and 5. one-page summary: one page each
for n, what, pdf, src, stem, gaps in ((4, "Business model canvas (PDF)", "Wadq_Business_Model_Canvas_AR.pdf", "bmc.html", "Business_Model_Canvas", "marked in yellow"),
                                      (5, "One-page summary (PDF)", "Wadq_One_Page_Summary_AR.pdf", "summary.html", "One_Page_Summary", "what was done in the three days")):
    f = STAGE / "04_documents" / pdf; p = []
    if common(f, p):
        if pages(f) != 1: p.append(f"{pages(f)} pages, must be one")
        m = marks(STAGE / "04_documents" / src)
        if m: p.append(f"{m} gaps still to fill ({gaps})")
        if n == 5 and waiting():                                  # the box is written as it should read at submission
            p.append(f"{waiting()} tasks that the three-day box states are still 'to do' in 02_prototype/BUILT_AT_EVENT.md")
    item(n, what, f, p, stem)

# every number against the fact sheet
code, out = run([sys.executable, "-X", "utf8", str(HERE / "audit_numbers.py")])
audit_ok = code == 0
audit = out.strip().splitlines()[-1] if out.strip() else "no output"

# ---- the report, on screen and as NOTE.txt in the folder ----
lines = ["WADQ - FILES TO SUBMIT",
         "Insurance Hackathon 2026, pitch stage. Deadline: Saturday 5 December 2026, 12:20. Upload before 12:00.",
         f"This note was written by the checker on {datetime.now():%d %B %Y at %H:%M}. Run it again after any change.",
         "", "THE FILES IN THIS FOLDER", "------------------------"]
for n, what, name, size, status in rows:
    lines += [f" {n}. {what}", f"      file:   {name}" + (f"   ({size})" if size != "-" else ""), f"      state:  {status}"]
lines += ["", f" Ready to upload: {sum(ready.values())} of 5.",
          f" Numbers: {'every number in every file is in the fact sheet.' if audit_ok else 'PROBLEM - run audit_numbers.py and read its list.'}",
          " In the upload form, write the team name exactly as in the registration form. Each file is far below the 20 MB limit."]
if (SUBMIT / NOTES).exists():
    lines += [f" Also in this folder: {NOTES}. Three questions about the squares map of V2 and their answers, in Arabic and",
              "   English. It is a note for the team, not a file to upload."]
lines += ["", ""]
static = HERE / "note_text.txt"
note = "\n".join(lines) + (static.read_text(encoding="utf-8") if static.exists() else "")
(SUBMIT / "NOTE.txt").write_text(note, encoding="utf-8-sig")

print("Submission check, deadline Saturday 5 December 12:20 (upload by 12:00)\n")
for n, what, name, size, status in rows:
    print(f" {str(n) + ".":4s}{what:36s} {name:36s} {size:>8s}  {status}")
print(f"\n Numbers: {'OK - ' + audit if audit_ok else 'PROBLEM - run audit_numbers.py and read its list'}")
print(f" Ready: {sum(ready.values())} of 5. The folder Final Stage/SUBMIT holds the five files and NOTE.txt{', and a note for the team (' + NOTES + ')' if (SUBMIT / NOTES).exists() else ''}; a file named DRAFT is not ready.")
if not (STAGE / "02_prototype" / "BUILT_AT_EVENT.md").exists():
    print(" Note: 02_prototype/BUILT_AT_EVENT.md does not exist yet. The summary's three-day box must quote only what that file records.")
sys.exit(0 if all(ready.values()) and audit_ok else 1)
