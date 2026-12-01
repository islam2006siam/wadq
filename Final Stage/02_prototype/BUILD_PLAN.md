# Build plan for the three days (3–5 December 2026)

What exists before the event is listed in `README.md` under "State on 1 December 2026".
Everything below is built during the event.

**Rule.** When a feature is finished, add one line to `BUILT_AT_EVENT.md`: the date, what was built,
and how it was checked. The one-page summary and the pitch quote from that file, so it must say only
what is true.

## Day 1, Thursday

1. **The driver's flow, joined to the replay.**
   Add the cover → cover active → the alert appears when the replay passes the trigger → two photos →
   check → paid. The driver's claim goes into the same ledger as the replay, and the live view follows.
   - Check: replaying 24 November 2022 ends with the driver's payout in the ledger, and the ledger still
     verifies. Replaying 26 January 2011 never offers the claim step.
   - Check: `python -I tools/shots.py` still passes with the network off.

2. **The photo step, offline path.**
   Choose one of the six test photos, or take one with the camera. The quality gate measures sharpness
   and brightness in the browser. For the test photos the tier comes from `photos/photos.json`.
   - Check: each of the six photos gives its expected outcome: tiers 1, 2 and 3, the swept-away case
     sent to the record route, and the below-the-sill photo refused.
   - Check: a blurred copy of a photo is refused by the quality gate.

## Day 2, Friday

3. **The photo step, online path.**
   One call to an existing vision model that reads the water line against the door sill, the air
   intake and the windows. The key is typed in at run time and is never stored in the repository or
   in the packed page.
   - Check: run it on the six photos and write in `BUILT_AT_EVENT.md` how many agreed with
     `photos.json`, as a count. Do not state an accuracy.

4. **The insurer's event desk.**
   For the storm being replayed: policies in the area, alerts sent, claims, amount paid and the loss
   ratio of the event, for a portfolio spread over the six cities by population. Numbers from
   `facts.json` only.

5. **The regulator's district view.**
   Jeddah's districts with their thresholds, marked as assumptions, beside the protection-gap tiles
   and the public ledger that already exists.

6. **The partner checkout.**
   A neutral platform's payment page with the add-on as one tick box, beside the connection guide
   that is already laid out. No company's name or logo.

7. **Five testers from outside the team.** Fix what stops them.

8. **Freeze at 17:25.** Nothing new after the second checkpoint.

## Day 3, Saturday

9. Record the demo video (under 20 MB), rebuild, and run
   `python -X utf8 "Final Stage/06_review/check_submission.py"`. No new features.

## Not being built

- A trained model for water depth.
- Real plate reading and detection of forged photos: simulated, and labelled so in the app.
- A real bank transfer: the app shows the payment order only.
- Routes 2 and 3 of the rule for index misses: analysed in the project file, not in the engine.

## Needed from the team

- A key for a vision model, on the team's own account.
- The link the judges will open: this repository made public, or a hosted copy of the app.
