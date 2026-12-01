# wadq_demo.R - every number the demo video says or shows, taken from the project's own outputs and re-checked.
# Sources: ../00_facts/facts.json (the fact sheet), the engine's event table, the hourly rain file, and
# shots/shots.json (what the packed prototype itself displayed when the pictures were taken).
# The script stops, and the build with it, if any check fails.
suppressMessages(library(jsonlite))

verify <- list()
chk <- function(name, what, err, tol)
  verify[[length(verify) + 1]] <<- list(name = name, what = what, err = max(abs(err)), tol = tol)

num   <- fromJSON("../00_facts/facts.json")$numbers
shots <- fromJSON("shots/shots.json", simplifyVector = FALSE)
seen  <- shots$seen_in_page
ev    <- read.csv("../../analysis/outputs/engine_backtest_events.csv", stringsAsFactors = FALSE)

# hourly rain of Jeddah (NASA POWER), only the two windows the video shows
lines <- readLines("../../analysis/data/processed/hourly_power.csv")
keep  <- grepl(",Jeddah,", lines, fixed = TRUE) & grepl("^(2022-11-2|2011-01-2|2011-01-3)", lines)
rain  <- read.csv(text = c(lines[1], lines[keep]), stringsAsFactors = FALSE)
rain$t <- as.POSIXct(rain$time, format = "%Y-%m-%dT%H:%M:%SZ", tz = "UTC")
rain  <- rain[order(rain$t), ]
total24 <- function(at) sum(rain$mm[rain$t > at - 24 * 3600 & rain$t <= at])      # the 24 hours that end at `at`

# ---- the storm of 24 November 2022 ----
e22  <- ev[ev$city == "Jeddah" & substr(ev$trigger_time, 1, 10) == "2022-11-24", ]
stopifnot(nrow(e22) == 1)
t22  <- as.POSIXct(e22$trigger_time, format = "%Y-%m-%d %H:%M", tz = "UTC")
thr  <- seen$threshold_mm                         # the city's five-year level, unrounded
idx  <- total24(t22)
chk("index_recomputed", "24-hour rain total at 11:00 on 24 Nov 2022, summed again from the hourly file, equals the engine's reading (31.97 mm)", idx - e22$index_mm, 0.006)
chk("first_crossing", "the total is below the threshold at 10:00 and at or above it at 11:00", as.numeric(!(total24(t22 - 3600) < thr && idx >= thr)), 0)
chk("page_reading", "the packed prototype showed the same reading and the same hour as the R engine",
    c(seen$index_mm - e22$index_mm, as.numeric(seen$trigger_time != e22$trigger_time)), 0.006)
chk("threshold_31", "Jeddah's threshold rounds to the 31.0 mm of the fact sheet", round(thr, 1) - num$thresholds$Jeddah, 1e-9)

# ---- the flood of 26 January 2011, which the index missed ----
w11   <- rain$t >= as.POSIXct("2011-01-25", tz = "UTC") & rain$t < as.POSIXct("2011-01-31", tz = "UTC")
peak11 <- max(sapply(rain$t[w11], total24))
chk("miss_2011", "highest 24-hour total around 26 Jan 2011 equals what the prototype showed (6.37 mm), below the threshold",
    c(peak11 - seen$peak_2011, as.numeric(!(peak11 < thr))), 0.006)
chk("no_event_2011", "the engine's event table has no Jeddah event in January 2011", sum(ev$city == "Jeddah" & substr(ev$trigger_time, 1, 7) == "2011-01"), 0)

# ---- product figures, as in the fact sheet ----
chk("price_75", "the add-on costs SAR 75 a year", num$price - 75, 0)
chk("tier_two", "the second tier pays SAR 5,000", num$tiers[2] - 5000, 0)
chk("deadline_72", "the photos are due within 72 hours", num$confirm_hours - 72, 0)
chk("portfolio", "the pricing portfolio holds 250,000 policies", num$portfolio$policies - 250000, 0)
chk("floods_7_of_18", "the free index caught 7 of 18 documented floods", c(num$index$doc_hits - 7, num$index$doc_events - 18), 0)

# ---- the pictures ----
files <- vapply(shots$shots, function(s) s$file, "")
chk("pictures", "every picture the video shows is in the folder", sum(!file.exists(files)), 0)

for (vv in verify) if (!(vv$err <= vv$tol)) stop(sprintf("check failed: %s (%s): error %g, tolerance %g", vv$name, vv$what, vv$err, vv$tol))

F <- list(price = num$price, tier2 = num$tiers[2], thr = num$thresholds$Jeddah, idx = round(e22$index_mm, 1), idx_raw = e22$index_mm,
          hours = num$confirm_hours, policies = num$portfolio$policies, hits = num$index$doc_hits, floods = num$index$doc_events,
          peak2011 = round(peak11, 2), trigger_time = e22$trigger_time)
meta <- list(script = "wadq_demo.R", r_version = R.version.string, data = "fact sheet, engine event table, NASA POWER hourly rain for Jeddah")
out  <- list(meta = meta, verify = verify, F = F, shots = shots$shots)
writeLines(toJSON(out, auto_unbox = TRUE, digits = 12), "lesson_data.json")
cat(sprintf("lesson_data.json written: %d checks passed; index %.2f mm at %s, threshold %.4f mm, 2011 peak %.2f mm\n", length(verify), idx, e22$trigger_time, thr, peak11))
