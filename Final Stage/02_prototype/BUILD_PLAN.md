# Plan for the three days (3–5 December 2026)

Everything listed in `README.md` under "State on 1 December 2026" exists before the event.
This file lists what is left for the three days.

`BUILT_AT_EVENT.md` now holds the split of all tasks between before the event and the three days, with the
state of each. The day headings below are the first plan; the tasks themselves are in one list there.

Changed on 3 December: the online water-line reading was taken out of the prototype, so items 1 and 5
below are dropped, and no key is needed from the team.

**Rule.** When an item is finished, mark it done in `BUILT_AT_EVENT.md`: the date, what was done, and
how it was checked. The one-page summary and the pitch quote from that file, so it must say only what
is true. Work done before 3 December is never listed there.

## Day 1, Thursday

1. **Dropped on 3 December.** Run the water-line reading against the real service.
   Type the key in the notes view and read the six test photos.
   - Record: how many of the six agreed with `photos/photos.json`, as a count. Do not state an accuracy.
   - If the wording of the question to the model is changed, record the count before and after.

2. **Try the app on a real phone.**
   Open `dist/wadq.html` on the presenter's phone, take two photos with the camera, and go through to
   the decision.
   - Record: phone model, browser, and anything that failed.

3. **Ask the insurance mentor** whether a 15% platform fee is allowed under the commission rules, and
   what a Sharia review would need. Record the answer and change the business model if needed.

## Day 2, Friday

4. **Five testers from outside the team** go through the driver's journey without help.
   - Record: where each one stopped or asked a question. Fix what stopped two or more of them.

5. **Dropped on 3 December.** A larger photo set.
   Add openly licensed flood photos to `photos/` (with credits), read them with the model, and record
   the agreement count on the larger set.

6. **One new feature chosen with the technical mentor.** Candidates, in order of value:
   - today's rain index for the six cities from an open source, shown beside the replay;
   - the second route for index misses (the nearest station), which the project file prices;
   - a hosted copy of the app for the judges' link.

7. **Freeze at 17:25.** Nothing new after the second checkpoint.

## Day 3, Saturday

8. Rebuild, then run `python -X utf8 "Final Stage/06_review/check_submission.py"`. No new features.

## Not being built

- A trained model for water depth.
- Real plate reading and detection of edited photos: simulated, and labelled so in the app.
- A real bank transfer: the app shows the payment order only.

## Needed from the team

- The link the judges will open: this repository made public, or a hosted copy of the app.
