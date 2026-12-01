# Wadq prototype

Wadq («ودق») is a rain add-on for third-party motor policies. It pays a fixed amount when two
conditions are met together: heavy rain in the policyholder's area, measured by a neutral index, and
two photos of the car that confirm the damage.

This folder holds the browser prototype and the browser version of the trigger engine.

## Open it

Double-click `dist/wadq.html`. It is one file, about 0.5 MB, and needs no internet.
It works on a laptop and on a phone.

## What is in the folder

| Path | What it is |
|---|---|
| `engine/wadq_engine.js` | The trigger engine: rolling 24-hour rain total, threshold, events, alerts, settlement rules, and a ledger chained with SHA-256. A port of `analysis/R/wadq_engine.R`, which stays the reference. |
| `tests/engine.test.mjs` | The unit tests of the R engine, one for one. |
| `tests/check_against_r.mjs` | Compares this engine with the outputs of the R engine on real rainfall. |
| `tests/parity_report.json` | The result of the last comparison. |
| `tools/build_data.mjs` | Writes `app/js/data.js` from the analysis outputs and the fact sheet. |
| `tools/build_app.mjs` | Packs the app into `dist/wadq.html`. |
| `tools/shots.py` | Opens the packed app with the network off, visits every view and saves screenshots. Fails on any console error or network request. |
| `app/` | The page: styles, fonts, screens, chart, replay. |
| `photos/` | Six openly licensed test photos for the photo check, with `photos.json` (what each shows, and the tier read by eye) and `CREDITS.md`. |

## Commands

Run them from this folder. Node 18 or later; Python with Playwright for the screenshots.

```
npm test            # 11 unit tests
npm run check       # browser engine against the R engine
npm run data        # rebuild app/js/data.js
npm run build       # rebuild dist/wadq.html
python -I tools/shots.py <folder>   # offline check and screenshots
```

## Does the browser engine equal the R engine?

Yes, on everything compared. `npm run check` reads what the R analysis wrote and compares:

- the four documented Jeddah floods: trigger decision, trigger time, highest 24-hour total, approved
  claims, amount paid, customer messages, and every ledger record and hash;
- every hour of 2001–2025 for six cities (1,314,864 hours): 46 events, each with the same time,
  index and peak.

Last run: 73 of 73 checks passed.

## What is real and what is simulated

| Part | Real | Simulated |
|---|---|---|
| Rainfall | NASA POWER hourly data, 2001–2025 (modelled data) | A live feed from the National Center for Meteorology |
| Thresholds and price | Computed in the analysis from the same data | Claims data, replaced by stated assumptions |
| Trigger, settlement rules, ledger | Run in the page | — |
| Policies and claims | — | Three test policies with scripted confirmations; no personal data |
| Photo check | — | Not built yet |
| Bank transfer | — | Not built; the page shows the payment order only |

## State on 1 December 2026

Prepared before the hackathon (3–5 December 2026): the engine port and its tests, the data file, the
design, the layout of every screen, the rainfall replay with the ledger check.

To build during the hackathon: joining the driver's screens into one flow tied to the replay, the
photo check, the insurer's event desk, the district view for the regulator, and the partner checkout.

## Numbers

Every figure shown comes from `../00_facts/facts.json`, which is built from the analysis outputs.
Do not type a number into a screen by hand.

## Data and licences

- Rainfall: NASA Langley Research Center, POWER Project (MERRA-2).
- Font: IBM Plex Sans Arabic, SIL Open Font License 1.1 (`app/fonts/LICENSE-IBM-Plex-Sans-Arabic.txt`).
- Test photos: Wikimedia Commons, each under its own open licence; see `photos/CREDITS.md`.
