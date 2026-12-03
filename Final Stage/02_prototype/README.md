# Wadq prototype

Wadq («ودق») is a rain add-on for third-party motor policies. It pays a fixed amount when two
conditions are met together: heavy rain in the policyholder's area, measured by a neutral index, and
two photos of the car that confirm the damage.

This folder holds the browser prototype and the browser version of the trigger engine.

## Open it

Double-click `dist/wadq_V2.html`, the version submitted. It is one file, about 1.3 MB, and needs no internet.
It works on a laptop and on a phone. `dist/wadq.html` is the first version; the two differ only in the district
card of the regulator's view (see "V2: the districts as squares" below).

## Try the driver's journey

The short way: press play, in any view. The driver adds the cover, the storm of 24 November 2022 runs hour
by hour and stops on the alert; press play again and two test photos are sent, checked and paid. In the
views with no phone on screen (insurer, regulator, partner) one press runs the whole storm.

By hand, step by step:

1. On the phone in the live view, switch the add-on on and pay. The policy is written to the ledger.
2. Press play. The replay stops when the trigger fires and the alert appears.
3. Choose a test case (a wide shot and a close-up), or take two photos with the camera.
4. Run the check, then confirm. The engine pays or refuses, and writes the decision to the ledger.
5. Open the insurer, regulator and partner views: they follow the same storm and the same hour.
   "From the start" clears the journey and takes the storm back to its first hour.

## What is in the folder

| Path | What it is |
|---|---|
| `engine/wadq_engine.js` | The trigger engine: rolling 24-hour rain total, threshold, events, alerts, settlement rules, and a ledger chained with SHA-256. A port of `analysis/R/wadq_engine.R`, which stays the reference. |
| `tests/engine.test.mjs` | The unit tests of the R engine, one for one. |
| `tests/check_against_r.mjs` | Compares this engine with the outputs of the R engine on real rainfall. |
| `tests/parity_report.json` | The result of the last comparison. |
| `tools/build_data.mjs` | Writes `app/js/data.js` from the analysis outputs and the fact sheet. |
| `tools/build_app.mjs` | Packs the app into `dist/wadq.html`. |
| `tools/build_photos.py` | Writes `app/js/photos.js`: the six test cases, each as a wide shot and a close-up, with credits. |
| `tools/flow_check.py` | Walks the driver's flow and the other views with the network off and checks 41 outcomes, the last ten by pressing play in each view. |
| `tools/shots.py` | Opens the packed app with the network off, walks the flow and every view, and saves screenshots. Fails on any console error or network request. |
| `app/` | The page: styles, fonts, screens, chart, replay. |
| `photos/` | Six openly licensed test photos for the photo check, with `photos.json` (what each shows, and the tier read by eye) and `CREDITS.md`. |

## Commands

Run them from this folder. Node 18 or later; Python with Playwright for the screenshots.

```
npm test            # 11 unit tests
npm run check       # browser engine against the R engine
npm run data        # rebuild app/js/data.js
npm run photos      # rebuild app/js/photos.js
npm run build       # rebuild dist/wadq.html
npm run flow        # 41 checks of the flow, offline
npm run build:v2    # rebuild app/js/data_V2.js and dist/wadq_V2.html
npm run flow:v2     # 53 checks of V2, offline
python -I tools/shots.py <folder>   # offline check and screenshots
```

## V2: the districts as squares

`dist/wadq_V2.html` is a second version of the prototype, built on 4 December 2026 beside the first, whose files it
does not change. From that day it is the file submitted (file 1 in `SUBMIT`); the first version stays here as
`dist/wadq.html` and is not submitted. It differs in one place, the regulator's district card: Jeddah is drawn as the squares of the
rainfall grid of the analysis (CHIRPS cells of 0.05 degree, the grid of the figure of cell thresholds), each square
with its own threshold. A square turns red while the city's reading is at or above its threshold, the list beside the
map gives each district the threshold of its square, and a line above the map says when the city's reading reached
the city threshold and what its peak was. Nothing is computed for it: the squares are copied from
`analysis/outputs/district_threshold_grid.csv` and `district_thresholds.csv`.

| Path | What it is |
|---|---|
| `tools/build_data_V2.mjs` | Writes `app/js/data_V2.js`: the squares and the square of each district. Stops if a district's threshold differs from its square's. |
| `app/js/districts_V2.js`, `app/css/districts_V2.css` | The district card of V2. It answers to the same call as `app/js/districts.js`, so every other file of the app is shared. |
| `app/index_V2.html`, `tools/build_app_V2.mjs` | The V2 page and its packing into `dist/wadq_V2.html`. |
| `tools/flow_check_V2.py` | The checks of `flow_check.py` on V2, with the check of the district rings replaced by the checks of the squares: 53 in all. |
| `tools/shots_V2.py` | Three pictures of the district card on 24 November 2022: before the storm, at 11:00, and at the peak at 20:00. |

```
node tools/build_data_V2.mjs && node tools/build_app_V2.mjs     # rebuild dist/wadq_V2.html
python -X utf8 -I tools/flow_check_V2.py                        # 53 checks, offline
python -X utf8 -I tools/shots_V2.py <folder>                    # the three pictures
```

## Does the browser engine equal the R engine?

Yes, on everything compared. `npm run check` reads what the R analysis wrote and compares:

- the four documented Jeddah floods: trigger decision, trigger time, highest 24-hour total, approved
  claims, amount paid, customer messages, and every ledger record and hash;
- every hour of 2001–2025 for six cities (1,314,864 hours): 46 events, each with the same time,
  index and peak.

Last run: 73 of 73 checks passed.

## What is real and what is simulated

| Part | Real | Simulated or not built |
|---|---|---|
| Rainfall | NASA POWER hourly data, 2001–2025 (modelled data) | A live feed from the National Center for Meteorology |
| Thresholds and price | Computed in the analysis from the same data | Claims data, replaced by stated assumptions |
| Trigger, settlement rules, ledger | Run in the page | — |
| Purchase | The phone and the partner's checkout issue the policy and write it to the ledger | Identity check, Najm, payment |
| Policies and claims | The driver's own policy and confirmations go through the engine | Two more test policies with scripted confirmations; no personal data |
| Photo check: quality | Sharpness and brightness measured from the pixels; a blurred or dark photo is refused | — |
| Photo check: fingerprint | SHA-256 of the reduced picture, kept in the ledger; identical photos and photos already paid for are refused | Detection of edited or generated photos |
| Photo check: water line | — | Not read from the picture: the six test cases carry the team's own reading by eye, and any other photo goes to human review |
| Photo check: plate and place | — | Two switches on the check screen |
| Insurer's event desk | The engine's decisions on the test policies | Portfolio counts are estimates from the pricing assumptions |
| District view | Thresholds and price bands proposed in the analysis, drawn at their longitude and latitude to one scale | A rainfall reading per district (needs the radar); no coastline or boundary is drawn |
| Bank transfer | — | Not built; the page shows the payment order only |

The page asks nothing of the network: it has no online part.

## State on 1 December 2026

Everything in this folder was built before the hackathon (3–5 December 2026): the engine port and its
tests, the data file, the design, the rainfall replay with the ledger check, the driver's flow tied to
the replay, the photo check, the insurer's event desk, the district view and the partner checkout.
The commit history carries the dates.

Work done during the three days is listed in `BUILT_AT_EVENT.md`. On 3 December the play button was made to
carry the journey in every view, the district view was redrawn, the partner view was extended, and the
online water-line reading was taken out.
`BUILD_PLAN.md` says what is planned for those days.

## Numbers

Every figure shown comes from `../00_facts/facts.json`, which is built from the analysis outputs.
Do not type a number into a screen by hand.

## Data and licences

- Rainfall: NASA Langley Research Center, POWER Project (MERRA-2).
- Font: IBM Plex Sans Arabic, SIL Open Font License 1.1 (`app/fonts/LICENSE-IBM-Plex-Sans-Arabic.txt`).
- Test photos: Wikimedia Commons, each under its own open licence; see `photos/CREDITS.md`.
