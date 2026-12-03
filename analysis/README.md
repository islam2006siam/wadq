# Wadq analysis — how to reproduce

This folder holds every script, raw data file, figure and output behind the two
project files: `Wadq_Project_File.docx` (Arabic) and
`Wadq_Project_File_EN.tex` / `.pdf` (English). Both documents read their
numbers from `../docx_build/wadq_numbers.py`, which reads `outputs/`.

## Run it

```
cd analysis
Rscript R/run_all.R          # about 2 minutes; reuses the saved raw data
```

On this machine R is not on the PATH; use
`"C:\Program Files\R\R-4.3.3\bin\Rscript.exe" R/run_all.R`.

To re-download the raw data first (results will then change a little as the
sources update), set `REFRESH=TRUE` in the environment before running.

Then, from the project folder, rebuild the two documents:

```
python docx_build/build_docx.py
python docx_build/word_export.py Wadq_Project_File.docx docx_build/Wadq_Project_File.pdf docx_build/pages 100
python latex_build/build_tex.py
```

`word_export.py` needs Microsoft Word on Windows (it updates the page
references and exports the PDF) and Ghostscript for the page images (MiKTeX's
`mgs.exe`). `build_tex.py` writes the `.tex` file and compiles it with XeLaTeX.
The `.tex` file must stay in the project folder: it reads the charts from
`analysis/figures/en/`.

## Requirements

- R 4.3.3 with data.table, jsonlite, httr, digest, extRemes (2.2-1), ismev,
  evd, mvtnorm, Matrix, ggplot2, ragg, textshaping (1.0.5 or later; 1.0.0
  cannot draw mixed Arabic/Latin text), patchwork, scales, testthat. Exact
  versions are in `outputs/session_info.txt`.
- Python 3.12 with python-docx, lxml and pywin32.
- XeLaTeX (MiKTeX) with fontspec, tabularx, longtable, colortbl, float,
  titlesec, enumitem, fancyhdr, caption, xurl, needspace, hyperref.

## The one index behind every result

Thresholds, burn, pricing, dependence between cities and the engine all use
the same **settlement index**: NASA POWER hourly rainfall, rolling 24-hour
total, calibrated on **2001–2025** (25 years). It is defined once, as `SETTLE`
in `R/00_config.R`.

The daily NASA POWER record goes back to 1981 but is **not consistent over
time**, so it is not used for calibration (`R/03b_homogeneity.R`):

- On days when a station recorded 10 mm or more, NASA POWER recorded a median
  of 2% of the station amount before 2001 (116 days) and 42% since (54 days).
- Thresholds fitted on 1981–2025 would have fired in 16% of years before 2001
  and 29% of years since.

## The price

The recommended price is derived in `R/05_portfolio_price.R` and saved to
`outputs/price.json`:

    risk cost       = expected payouts + net cost of stop-loss reinsurance + cost of capital
    technical price = risk cost / 55%          (SAR 70.7)
    recommended     = technical price rounded up to the next SAR 5   (SAR 75)

The price is set on the observed trigger frequency, 25.5% of years, by
resampling the 25 historical years, with the five-year thresholds and the
index as the only route to payment. At SAR 75 the expected loss ratio is 41%.

A first pass on the design probability of 20% gave SAR 57.7, rounded up to
SAR 60. It sat below the historical technical price, so it is not the
recommended price; `price.json` keeps it as `first_pass_price`.
`outputs/price_options.csv` prices the other designs: raised thresholds
(SAR 60), the station route (SAR 95), half payment near the threshold
(SAR 85), and both together (SAR 100).
The application form's SAR 45 is kept in `00_config.R` only as a record.

## Steps

| Script | What it does | Main outputs |
|---|---|---|
| `R/00_config.R` | Cities, coordinates, census weights, documented events, product parameters, labelled assumptions, the settlement index, seed | — |
| `R/01_download.R` | Downloads raw data and logs the URL, UTC time, size and SHA-256 of each file | `data/raw/*`, `data/raw/MANIFEST.csv` |
| `R/02_process.R` | Tidy daily and hourly tables, rolling 6 h and 24 h totals, annual maxima, station quality control (values above 250 mm/day removed and logged) | `data/processed/*`, `outputs/station_qc_removed.csv` |
| `R/02b_census.R` | Parses the saved 2022 census page: every city of about 20,000 or more; cities of 100,000 or more; share of the population in the study cities | `data/processed/census_cities_2022.csv`, `outputs/coverage.json` |
| `R/03_eva.R` | GEV by maximum likelihood per source, index and city; return levels with 95% intervals; peaks-over-threshold check; trend test; bootstrap of the true trigger probability | `outputs/gev_params.csv`, `return_levels.csv`, `pot_check.csv`, `trend_tests.csv`, `trigger_p_uncertainty.csv`, `fig_eva_*` |
| `R/03b_homogeneity.R` | Is the NASA POWER record consistent over time? | `outputs/homogeneity_*` |
| `R/04_reality_check.R` | Each source on the documented Jeddah flood days against the cited figures; return period on the source's own record; picks the settlement index by a stated rule | `outputs/reality_check.csv`, `index_choice.json`, `fig_reality_check`, `fig_jeddah_annual_max` |
| `R/05_portfolio_price.R` | Monte Carlo (100,000 years, seed 20261111) with a Gaussian copula, a t-copula check and a historical-year resample; **derives the price**; city cap; stop-loss; sensitivity to the variability of the affected share | `outputs/price.json`, `portfolio_results.csv`, `portfolio_ep_curves.csv`, `portfolio_cv_sensitivity.csv`, `copula_correlation.csv`, `fig_portfolio_ep` |
| `R/06_burn_pricing.R` | Historical burn on the settlement index, bootstrap interval, leave-one-year-out check, loss-ratio sensitivity at the recommended price, and what the cover would have paid to households | `outputs/burn_*`, `pricing.csv`, `trigger_frequency.csv`, `society.json`, `fig_burn` |
| `R/07_basis_risk.R` | Six points inside Jeddah (ECMWF IFS 9 km); station against the index, event by event | `outputs/basis_*`, `fig_basis_points` |
| `R/wadq_engine.R` | The trigger engine: rainfall series + threshold → event → alerts → confirmation (tier) → payout → message; SHA-256 chained ledger | — |
| `tests/test_engine.R` | 24 unit-test expectations for the engine | `outputs/tests_result.txt` |
| `R/08_replay.R` | Replays the engine on real hourly rainfall for the four documented events (synthetic demo policies and claims); then runs it over every hour of 2001–2025 for the six cities | `outputs/replay_*`, `engine_backtest*.csv`, `fig_replay_timeline` |
| `R/09_diagrams.R` | User journey, architecture, roadmap (Arabic and English); three app screens (Arabic only) | `fig_journey`, `fig_architecture`, `fig_gantt`, `fig_mockups` |
| `R/09b_engine_flow.R` | The trigger engine in one diagram: inputs, six steps, outputs (Arabic and English). Window, deadline and tier amounts are read from `wadq_engine.R`, the Jeddah threshold from `return_levels.csv` | `fig_engine_flow` |
| `R/10_verify.R` | 30 independent checks: raw-file hashes, GEV refitted with two other packages, burn recounted from the hourly table, simulation mean against the closed formula, stop-loss and price arithmetic, engine against an independent calculation, ledger round trip, census counts | `outputs/verification.txt` |
| `R/run_all.R` | Runs everything in order, then the tests, then the checks | — |

Every chart is drawn twice: Arabic in `figures/`, English in `figures/en/`
(`R/plot_theme.R` holds the language switch).

## Data

| Source | Resolution and period | Nature | Licence or terms |
|---|---|---|---|
| NASA POWER hourly API, `PRECTOTCORR` (MERRA-2, observation-corrected) | 0.5° × 0.625°, hourly 2001–2025 | modelled | No licence stated; cite the POWER reference, data version and access date |
| NASA POWER daily API, `PRECTOTCORR` | 0.5° × 0.625°, daily 1981–2025; comparison only | modelled | as above |
| Open-Meteo Historical Weather API, model `era5` | 0.25°, daily 1940-01-01 to 2026-11-04; hourly around the event days | modelled (reanalysis) | Free API for non-commercial use; data CC BY 4.0. "Generated using Copernicus Climate Change Service information" |
| Open-Meteo, model `ecmwf_ifs` | 9 km, daily 2017–2026, six points in Jeddah | modelled | as above |
| Meteostat bulk daily station data (stations 41024, 41030, 40438, 40430, 40416, 41112) | point stations; dense before 2001 and from 2022 | observed | CC BY 4.0, credit Meteostat and its data providers |
| GASTAT Saudi Census 2022, as compiled by citypopulation.de (page saved in `data/raw/census/`) | population of 113 cities and of the Kingdom | — | public figures |

All raw files were downloaded on 11 November 2026 (UTC). `data/raw/MANIFEST.csv`
lists each file with its URL, download time and SHA-256.

## Things to know before defending the numbers

- ERA5 misses all four documented Jeddah floods. The settlement index ranks
  three of them at 7–19 years but misses 26 January 2011 (6.4 mm against a
  31.0 mm threshold). The live index should be National Center for Meteorology
  stations and radar.
- Twenty-five years is a short record. The burn frequency is 25.5% with a 95%
  interval of 15%–37%, not statistically different from the design 20%.
- The peaks-over-threshold method agrees with the GEV 5-year level within 5%
  in four cities; in Madinah and Abha it is 14% and 18% higher.
- In Abha all six trigger years fall after 2012 (portfolio weight 2%).
- Meteostat station data between 2001 and 2021 are sparse; only dense years
  are used.
- The 1-in-200-year loss depends on an assumption with no data behind it, the
  event-to-event variability of the affected share: 2.0 times premium at a
  coefficient of variation of 0.5, 3.0 at 1.0, 4.2 at 1.5 (at SAR 75, on the
  design probability of 20%; `outputs/portfolio_cv_sensitivity.csv`).
- The demo policies and claims in the replay are synthetic test inputs. No
  personal data is used anywhere.
