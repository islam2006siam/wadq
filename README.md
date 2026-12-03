# Wadq · ودق

**«يهطل المطر… فيصلك التعويض»**

Wadq is a rain add-on for third-party motor policies in Saudi Arabia. It pays a fixed amount when two
conditions are met together:

1. heavy rain in the policyholder's area, measured by a neutral index (rainfall over a rolling 24 hours
   reaches the area's five-year level);
2. two photos of the car, taken in the app within 72 hours, that confirm the damage.

The amount is set in advance by the visible water line: SAR 1,500, 5,000 or 10,000. A licensed insurer
carries the risk; Wadq is the engine behind it that measures, prices, verifies and orders the payment.

Insurance Hackathon 2026 (Insurance Authority), track 3: embedded and on-demand insurance.

## What is in this repository

| Folder | What it holds |
|---|---|
| `analysis/` | The R analysis: data download and processing, extreme-value thresholds, pricing, portfolio simulation, basis risk, index comparison, and the trigger engine (`R/wadq_engine.R`) with its tests. See `analysis/README.md`. |
| `Final Stage/00_facts/` | The fact sheet: every figure used in the pitch material, with its kind and source, built from the analysis outputs. |
| `Final Stage/02_prototype/` | The browser prototype and the browser version of the engine, checked against the R engine. See its README. |
| `Final Stage/03_pitch/` | The pitch: the builder of the script and the answers, the slides and their PDF, the rehearsal timer and the question drill. |
| `Final Stage/04_documents/` | The business model canvas and the one-page summary, with their templates and builder. |
| `Final Stage/05_event/` | The three-day plan, checkpoint sheets and upload checklist. |
| `Final Stage/06_review/` | The number audit, the submission checker, and the builder of the offline kit. |
| `Final Stage/07_video/` | The demo video and what makes it. See its README. |
| `docx_build/` | Three modules the document builders use: the analysis numbers, right-to-left Word helpers, and the Word export check. |

`Final Stage/README.md` says which file is which deliverable.

## Works with no internet

Nothing shown at the event needs a connection. `python -X utf8 "Final Stage/06_review/build_offline_kit.py"` copies the
prototype, the video, the slides, the documents and the rehearsal pages into `Final Stage/OFFLINE_KIT`, opens every page
with the network switched off, and fails if any of them asks for anything from the internet. No part of the prototype needs
a connection: the water line of its test photos is a reading prepared by eye, and the screen says so.

## Try it

- **Prototype:** open `Final Stage/02_prototype/dist/wadq_V2.html` in a browser. One file, no internet needed.
  It is the second version, the one submitted; the first version is `dist/wadq.html` beside it.
- **Engine tests (browser version):** in `Final Stage/02_prototype`, run `npm test` and `npm run check`.
- **Engine tests (R):** in `analysis`, run `Rscript -e "testthat::test_file('tests/test_engine.R')"`.
- **Whole analysis:** in `analysis`, run `Rscript R/run_all.R` (about two minutes on the saved data).

## What the evidence says

All figures below are in `Final Stage/00_facts/FACT_SHEET.md` with their sources.

- 25 years of hourly rainfall (2001–2025) for six cities that hold half of the Kingdom's population.
- The engine ran over all 1,314,864 hours: 46 trigger events.
- Four documented Jeddah floods replayed: the trigger fired in three (2009, 2022, 2025) and missed one (2011).
- Across the six cities the free index caught 7 of 18 documented floods. It is the best of six free
  candidates tested, and it is not good enough for live operation. The live index needs the radar and
  stations of the National Center for Meteorology.
- Proposed price: about SAR 75 a year (estimate), with an expected loss ratio of 41% under the stated
  assumptions.

## What is real and what is simulated

Rainfall, thresholds, the trigger rules and the ledger are real and run as shown. Policies and claims
in the prototype are test inputs with no personal data. The photo check measures sharpness and
brightness and fingerprints each photo; the water line is read by a vision model when online, and
offline the six test cases carry a reading made by eye. Plate match, place and the bank transfer are
simulated. The prototype's README has the full table.

## Data

NASA POWER (NASA Langley Research Center), NOAA GSOD, CHIRPS (Climate Hazards Center), ERA5 and IFS
through Open-Meteo (Copernicus Climate Change Service information), Meteostat and its data providers
(CC BY 4.0), Copernicus DEM, and the
Saudi Census 2022. Each raw file is logged in `analysis/data/raw/MANIFEST.csv`.
