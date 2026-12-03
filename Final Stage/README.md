# Final stage: where everything is

Insurance Hackathon 2026, pitch stage, 3–5 December. Five deliverables are due on Saturday 5 December at 12:20,
each 20 MB at most.

| Deliverable | File | Made by |
|---|---|---|
| 1. Prototype (working file) | `02_prototype/dist/wadq_V2.html`, the second version, file 1 from 4 December; the first version, `02_prototype/dist/wadq.html`, goes into `SUBMIT` beside it. No video is submitted | `02_prototype/README.md` |
| 2. Pitch deck | `03_pitch/Wadq_Pitch_Deck_AR.pdf` | `03_pitch/deck/build_deck_pdf.py` |
| 3. Code or demo link | written into `SUBMIT/3_Code_Link.txt` | the repository on GitHub |
| 4. Business model canvas | `04_documents/Wadq_Business_Model_Canvas_AR.pdf` | `04_documents/build_documents.py` |
| 5. One-page summary | `04_documents/Wadq_One_Page_Summary_AR.pdf` | `04_documents/build_documents.py` |

## Folders

| Folder | What it holds |
|---|---|
| `00_facts` | The fact sheet. Every number in every deliverable comes from `facts.json`. |
| `01_outreach` | Messages to possible team members, the organisers and mentors. |
| `02_prototype` | The prototype, its engine, its tests, and the plan for the three days (`BUILD_PLAN.md`). |
| `03_pitch` | The script, the answers to likely questions, the timer, the question drill, the slides, and the insurance expert's question file (`build_faris_pack.py`). |
| `04_documents` | The business model canvas and the one-page summary. |
| `05_event` | The three-day plan, the checkpoint sheets and the upload checklist. |
| `06_review` | The number audit and the submission checker. |
| `07_video` | The demo video. |

## On Saturday morning

```
python -X utf8 "Final Stage/06_review/check_submission.py"
```

It checks the five deliverables against the rules, runs the tests and the number audit, and fills `SUBMIT` with
exactly the five things to upload, numbered as in the form. A file that is not ready has DRAFT in its name.
`SUBMIT/NOTE.txt` says what is finished, what is still to be completed, and why.

## What was built when

The analysis, the engine, the prototype and the demo video were all made before 3 December. The dates are in the
repository's history. Work done during the three days is recorded in `02_prototype/BUILT_AT_EVENT.md`, and only
that file may be quoted as "built in the three days".
