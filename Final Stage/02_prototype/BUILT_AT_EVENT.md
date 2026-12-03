# All tasks: before the event, and in the three days

The organisers accept work built before the event (the team lead's report, 3 December) and ask for the
work to be shown in two parts: what was done before, and what is done in the three days. This file is that
split. The one-page summary, the script and the answers quote from it.

The summary, the script and the answers already carry the three-day tasks in the wording they are meant
to have at submission, on the assumption that every task is delivered. So each task below must be
finished before the files are uploaded. When one is finished, change its state to `done` with the date
and write how it was checked. If one is dropped, remove its line from the summary, the script and the
answers. `check_submission.py` keeps the summary marked DRAFT while a task that the summary states is
still `to do` here.

A task built before 3 December stays in the first list; the commit history carries its date.

## Before the event (done before 3 December 2026)

| Task | Where |
|---|---|
| The problem and its evidence: market figures, flood records, drivers' public posts | `Final Stage/00_facts` |
| Rain data: 25 years of hourly rain for six cities; the five-year threshold of each city | `analysis/` |
| Price and portfolio simulation | `analysis/outputs/price.json` |
| Trigger engine in R with 24 automated tests; replay of four documented Jeddah floods; run over every hour of the record | `analysis/R/wadq_engine.R` |
| Browser version of the engine, identical to the R engine in 73 comparisons | `engine/`, `tests/` |
| Prototype: driver's journey, photo check, insurer's event desk, district view, partner checkout | `app/`, `dist/wadq.html` |
| Demo video | `Final Stage/07_video` |
| Fact sheet and number audit | `Final Stage/00_facts`, `Final Stage/06_review` |
| First versions of the slides, the canvas, the summary, the script and the answers | `Final Stage/03_pitch`, `04_documents` |

## The three days (3 to 5 December 2026)

| Task | In the summary | State | How it is checked |
|---|---|---|---|
| The guide's five roles divided between the two team members and written on slide 9, in the canvas, the script and the answers | yes | done 3 Dec | `check_submission.py`: no gaps left on the slides or the canvas; page 9 of the PDF read |
| Every deliverable checked against the guide: its instructions and its seven judging criteria; the analysis README corrected to the SAR 75 price | yes | done 3 Dec | flow check 38 of 38; number audit: every number is in the fact sheet |
| The driver's journey on a real phone, with two photos from its camera | yes | to do | phone model, browser, and anything that failed |
| Testers from outside the team go through the journey without help; their remarks taken into the prototype | yes | to do | how many testers, where each one stopped, what was changed |
| Water-line reading by a vision model on the six test photos (needs a key and a connection) | yes | to do | how many of the six agree with `photos/photos.json`, as a count |
| Insurance and business assumptions put to the mentors (the 15% platform fee, the Sharia review); the canvas updated with their advice | yes | to do | the mentor's answer, and the lines of the canvas that changed |
| The whole pitch rehearsed with a mentor against the clock | yes | to do | the time on the clock; the target is 4:45 |
| What else the organisers or mentors ask for | no | to do | written here when it is asked |
| Scope frozen at the second checkpoint, Friday 17:25 | no | to do | nothing new after it |
| Final check, then upload of the five deliverables before 12:00 on Saturday (deadline 12:20) | no | to do | `check_submission.py` says 5 of 5 |
