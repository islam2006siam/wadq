# All tasks: before the event, and in the three days

The organisers accept work built before the event (the team lead's report, 3 December) and ask for the
work to be shown in two parts: what was done before, and what is done in the three days. This file is that
split. The one-page summary, the script and the answers quote from it.

The summary, the script and the answers carry two three-day tasks, both done: the prototype work of
3 December (the team lead's word, 4 December: the prototype's work at the event is to be stated), and
the edits of 4 December, which the team lead reports were made on the mentors' guidance at the event.
The mentors' review and the timed rehearsal were stated there ahead of time; on 4 December the team
lead had both lines taken out of the summary, the script and the answers. They stay in the list below
as `to do` and are stated nowhere. A task may be written into the summary only when its state here is
`done`, with the date and how it was checked: `check_submission.py` keeps the summary marked DRAFT
while a task that the summary states is still `to do` here.

A task built before 3 December stays in the first list; the commit history carries its date. So
slide 9, the script and the answers say that a first version of the prototype existed before the event
and that it was completed during it. In the summary, at the team lead's word (4 December), every line
about the prototype stands in the three-day box. The wording of both boxes is the team lead's own, given
on 4 December: the first line of the three-day box reads «النموذج الأولي كله» and carries no date (it
read "begun on 1 December, completed here" before), the line on the journey no longer counts the
comparisons with the R engine, and the "before" box no longer names the fact sheet.

No video is submitted (the team lead's decision, 4 December). The demo video stays in `07_video` as a
backup for the stage, and the summary no longer names it.

## Before the event (done before 3 December 2026)

| Task | Where |
|---|---|
| The problem and its evidence: market figures, flood records, drivers' public posts | `Final Stage/00_facts` |
| Rain data: 25 years of hourly rain for six cities; the five-year threshold of each city | `analysis/` |
| Price and portfolio simulation | `analysis/outputs/price.json` |
| Trigger engine in R with 24 automated tests; replay of four documented Jeddah floods; run over every hour of the record | `analysis/R/wadq_engine.R` |
| Browser version of the engine, identical to the R engine in 73 comparisons | `engine/`, `tests/` |
| Prototype, first version: driver's journey, photo check, insurer's event desk, district view, partner checkout | `app/`, `dist/wadq.html` |
| Demo video | `Final Stage/07_video` |
| Fact sheet and number audit | `Final Stage/00_facts`, `Final Stage/06_review` |
| First versions of the slides, the canvas, the summary, the script and the answers | `Final Stage/03_pitch`, `04_documents` |

## The three days (3 to 5 December 2026)

| Task | In the summary | State | How it is checked |
|---|---|---|---|
| The guide's five roles divided between the two team members and written on slide 9, in the canvas, the script and the answers | no | done 3 Dec | `check_submission.py`: no gaps left on the slides or the canvas; page 9 of the PDF read |
| Every deliverable checked against the guide: its instructions and its seven judging criteria; the analysis README corrected to the SAR 75 price | no | done 3 Dec | flow check 38 of 38 on that day; number audit: every number is in the fact sheet |
| Prototype: the play button carries the driver's journey in every view (it adds the cover, stops on the alert, sends two test photos); the regulator's ledger and city table follow the replay; Jeddah's districts redrawn as a map to scale with a meter for each district; the partner view explains the three roles and follows the policy it sold; the online water-line reading taken out | yes | done 3 Dec | flow check 41 of 41 with the network off; screenshots of every view read by eye |
| Edits made on the mentors' guidance at the event, as the team lead reported it on 4 December: the novelty written as one claim (slide 3), the six cities named (slide 5), the second driver's post replaced by one about a car that broke down (slide 6), the arithmetic of the SAR 191 million shown and the strategy note rewritten (slide 8), the last timeline box (slide 9), the footer line taken off the canvas, the summary's two boxes | yes | done 4 Dec | number audit: every number is in the fact sheet; each changed page of the PDFs read by eye |
| Prototype V2, a second file beside the first (`dist/wadq_V2.html`): the regulator's districts drawn as the squares of the analysis's rainfall grid, each with its threshold; a square turns red while the city's reading is at or above it; a line gives the hour of the trigger and the peak. From 4 December it is file 1 of the submission (the team lead's decision); the first version stays in `dist/wadq.html`, unchanged, and is not submitted | no | done 4 Dec | `flow_check_V2.py`: 53 of 53 with the network off; `dist/wadq.html` byte for byte as before |
| The driver's journey on a real phone, with two photos from its camera | no | to do | phone model, browser, and anything that failed |
| Testers from outside the team go through the journey without help; their remarks taken into the prototype | no | to do | how many testers, where each one stopped, what was changed |
| Insurance and business assumptions put to the mentors (the 15% platform fee, the Sharia review); the canvas updated with their advice | no | to do | the mentor's answer, and the lines of the canvas that changed |
| The whole pitch rehearsed with a mentor against the clock | no | to do | the time on the clock; the target is 4:45 |
| What else the organisers or mentors ask for | no | to do | written here when it is asked |
| Scope frozen at the second checkpoint, Friday 17:25 | no | to do | nothing new after it |
| Final check, then upload of the five deliverables before 12:00 on Saturday (deadline 12:20) | no | to do | `check_submission.py` says 5 of 5 |
