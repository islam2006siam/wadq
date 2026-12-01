# 10_verify.R — independent checks of the results.
# Each check recomputes a published number by a different route (another
# package, a closed formula, or a recount from the tidy tables) and compares.
# Results go to outputs/verification.txt and .csv. A failed check stops the run.
source("R/00_config.R"); source("R/wadq_engine.R", encoding = "UTF-8")

res <- list()
chk <- function(name, ok, detail = "") {
  res[[length(res) + 1]] <<- data.table(check = name, pass = isTRUE(ok), detail = as.character(detail))
}
choice <- fromJSON(file.path(OUT, "index_choice.json"))
YRS    <- SETTLE$years
SRC    <- SETTLE$source; IDXN <- SETTLE$index
am     <- fread(file.path(PROC, "annual_max.csv"))
daily  <- fread(file.path(PROC, "daily_all.csv")); daily[, date := as.IDate(date)]
rl     <- fread(file.path(OUT, "return_levels.csv"))
freq   <- fread(file.path(OUT, "trigger_frequency.csv"))
port   <- fread(file.path(OUT, "portfolio_results.csv"))
burn   <- fromJSON(file.path(OUT, "burn_summary.json"))

# ---- 1. Raw data: every file in the manifest exists and its SHA-256 matches ----
man <- fread(file.path(RAW, "MANIFEST.csv"), colClasses = "character")
okf <- vapply(seq_len(nrow(man)), function(i) {
  f <- file.path(ROOT, man$file[i]); file.exists(f) && digest::digest(file = f, algo = "sha256") == man$sha256[i]
}, logical(1))
chk("Raw files match the download manifest (SHA-256)", all(okf), sprintf("%d of %d files", sum(okf), length(okf)))

# ---- 2. GEV: refit with two other packages and compare the 5-year level ------
gev_q <- function(p, T) p[1] + p[2] / p[3] * ((-log(1 - 1 / T))^(-p[3]) - 1)
g <- rbindlist(lapply(CITIES$city, function(cn) {
  x <- am[source == SRC & index == IDXN & city == cn & year %in% YRS]$am
  a <- ismev::gev.fit(x, show = FALSE)$mle
  b <- as.numeric(evd::fgev(x, std.err = FALSE)$estimate)
  data.table(city = cn, n = length(x), extRemes = rl[source == SRC & index == IDXN & city == cn & T == 5]$est,
             ismev = gev_q(a, 5), evd = gev_q(b, 5),
             extRemes_25 = rl[source == SRC & index == IDXN & city == cn & T == 25]$est, ismev_25 = gev_q(a, 25), evd_25 = gev_q(b, 25))
}))
g[, maxdiff5 := pmax(abs(ismev / extRemes - 1), abs(evd / extRemes - 1))]
g[, maxdiff25 := pmax(abs(ismev_25 / extRemes_25 - 1), abs(evd_25 / extRemes_25 - 1))]
fwrite(g, file.path(OUT, "verify_gev_crosscheck.csv"))
chk("GEV 5-year level: extRemes vs ismev vs evd (tolerance 1%)", all(g$maxdiff5 < 0.01), sprintf("largest difference %.3f%%", 100 * max(g$maxdiff5)))
chk("GEV 25-year level: extRemes vs ismev vs evd (tolerance 2%)", all(g$maxdiff25 < 0.02), sprintf("largest difference %.3f%%", 100 * max(g$maxdiff25)))

# ---- 3. Burn: recount trigger years straight from the hourly table ---------------
hourly <- fread(file.path(PROC, "hourly_power.csv")); hourly[, time := as.POSIXct(time, tz = "UTC")]
rec <- vapply(CITIES$city, function(cn) {
  thr <- rl[source == SRC & index == IDXN & city == cn & T == 5]$est
  h <- hourly[city == cn & !is.na(roll24)]
  h[, .(mx = max(roll24)), by = .(y = as.integer(format(time, "%Y")))][y %in% YRS, sum(mx >= thr)]
}, numeric(1))
chk("Burn: trigger years recounted from the hourly data", all(rec == freq[match(CITIES$city, city)]$trigger_years), paste(sprintf("%s %d", CITIES$city, rec), collapse = ", "))
chk("Burn: population-weighted frequency", abs(sum(rec / length(YRS) * CITIES$weight) - burn$weighted_burn_freq) < 1e-9, sprintf("%.4f", burn$weighted_burn_freq))

# ---- 4. Simulation mean against the closed formula p x share x mean payout ------
pg <- port[copula == "gauss"]; pg[, analytic := MAIN_FILE$p_trigger * share * MAIN_FILE$mean_payout]
chk("Simulation: expected loss per policy vs 0.20 x share x 4,000 (tolerance 3%)", all(abs(pg$el_pp / pg$analytic - 1) < 0.03),
    sprintf("largest gap %.2f%% over %d runs", 100 * max(abs(pg$el_pp / pg$analytic - 1)), nrow(pg)))
ph <- port[copula == "hist" & portfolio != "sandbox"]; ph[, analytic := burn$weighted_burn_freq * share * MAIN_FILE$mean_payout]
chk("Simulation (historical-year resample): expected loss vs burn frequency x share x 4,000 (tolerance 3%)", all(abs(ph$el_pp / ph$analytic - 1) < 0.03),
    sprintf("largest gap %.2f%% over %d runs", 100 * max(abs(ph$el_pp / ph$analytic - 1)), nrow(ph)))

# ---- 5. Stop-loss and cap arithmetic -----------------------------------------------
a <- ASSUME$sl_attach_lr; x <- ASSUME$sl_exit_lr
port[, net_formula := fifelse(var200 <= a * premium, var200, fifelse(var200 <= x * premium, a * premium, var200 - (x - a) * premium))]
chk("Stop-loss: net 1-in-200 equals the layer formula applied to the gross 1-in-200", all(abs(port$var200_net_sl / port$net_formula - 1) < 0.002),
    sprintf("largest gap %.4f%%", 100 * max(abs(port$var200_net_sl / port$net_formula - 1))))
chk("Stop-loss: cost = loading x expected recovery, and net mean = gross mean - recovery",
    all(abs(port$sl_cost - ASSUME$sl_loading * port$sl_expected_recovery) < 1e-6 * port$premium) &&
      all(abs(port$el_net_sl - (port$el - port$sl_expected_recovery)) < 1e-6 * port$premium))
chk("Cap and stop-loss never increase the 1-in-200 loss", all(port$var200_capped <= port$var200 * (1 + 1e-9)) && all(port$var200_net_sl <= port$var200 * (1 + 1e-9)))
y29 <- port[portfolio == "y2029" & scenario == "base" & copula == "gauss"]
pc  <- (y29$el_net_sl + y29$sl_cost + ASSUME$coc * (y29$var200_net_sl - y29$el_net_sl)) / y29$policies / MAIN_FILE$target_loss_ratio
chk("Capital-loaded price recomputed from its parts", abs(pc - y29$price_capital_net) < 1e-6, sprintf("SAR %.2f", pc))

# ---- 6. Engine against an independent calculation, every hour of 2001-2025 ------
bt <- fread(file.path(OUT, "engine_backtest.csv"))
e6 <- rbindlist(lapply(CITIES$city, function(cn) {
  thr <- bt[city == cn]$threshold_24h
  h <- hourly[city == cn][order(time)]
  above <- which(!is.na(h$roll24) & h$roll24 >= thr)        # frollsum from 02_process.R, not the engine's code
  data.table(city = cn, hours_above = length(above),
             events = if (length(above)) 1L + sum(diff(as.numeric(h$time[above])) / 3600 > WADQ_EVENT_GAP_HOURS) else 0L)
}))
chk("Engine backtest: hours above threshold match an independent rolling sum", all(e6$hours_above == bt[match(e6$city, city)]$hours_above),
    sprintf("%s hours checked", format(sum(bt$hours), big.mark = ",")))
chk("Engine backtest: event count matches an independent 72 h clustering", all(e6$events == bt[match(e6$city, city)]$events),
    paste(sprintf("%s %d", e6$city, e6$events), collapse = ", "))
chk("Engine backtest and burn analysis agree on thresholds, events and trigger years",
    all(abs(bt$threshold_24h - freq[match(bt$city, city)]$threshold) < 1e-9) &&
      all(bt$trigger_years == freq[match(bt$city, city)]$trigger_years) &&
      nrow(fread(file.path(OUT, "burn_events.csv"))) == sum(bt$events),
    sprintf("%d events, %d trigger years", sum(bt$events), sum(bt$trigger_years)))

# ---- 7. Saved ledgers still verify after a write/read round trip ------------------
led <- list.files(OUT, pattern = "^replay_ledger_.*\\.csv$", full.names = TRUE)
okl <- vapply(led, function(f) wadq_ledger_verify(wadq_ledger_read(f)), logical(1))
nrec <- sum(vapply(led, function(f) nrow(wadq_ledger_read(f)), integer(1)))
tam <- wadq_ledger_read(led[which.max(file.size(led))])
d0 <- as.integer(regmatches(tam$payload[1], regexpr("[0-9]", tam$payload[1])))
tam$payload[1] <- sub("[0-9]", (d0 + 1L) %% 10L, tam$payload[1])        # change one digit of the first record
chk("Saved ledgers verify when read back from disk (SHA-256 chain)", length(led) == nrow(EVENTS) && all(okl) && nrec > 0,
    sprintf("%d ledgers, %d records", length(led), nrec))
chk("A ledger with one altered digit fails verification", !wadq_ledger_verify(tam))

# ---- 8. Reality check and index choice --------------------------------------------
rc <- fread(file.path(OUT, "reality_check.csv"))
chk("Reality check: share of the cited figure recomputed", all(abs(rc[!is.na(cited_mm) & !is.na(value_mm), value_mm / cited_mm - share_of_cited]) < 2e-3))
hits <- rc[metric == choice$chosen_metric & source == choice$chosen, sum(rp_own_record >= MAIN_FILE$trigger_rp, na.rm = TRUE)]
chk("Index choice: documented events at or above 5 years on the chosen index", hits == choice$scores$hits[choice$scores$source == choice$chosen],
    sprintf("%d of %d events", hits, nrow(EVENTS)))

# ---- 9. Return levels: increasing in T and inside their intervals -----------------
mono <- rl[order(source, index, city, T), .(ok = all(diff(est) > 0)), by = .(source, index, city)]
chk("Return levels increase with the return period and lie inside their 95% intervals",
    all(mono$ok) && rl[!is.na(lower), all(lower <= est & est <= upper)], sprintf("%d fits", nrow(mono)))

# ---- 9b. Homogeneity numbers recomputed from the tidy tables -----------------------
hs <- fromJSON(file.path(OUT, "homogeneity_summary.json"))
t5l <- rl[source == "POWER" & index == D24 & T == 5, .(city, thr = est)]
hl <- merge(am[source == "POWER" & index == D24 & year %in% 1981:2025], t5l, by = "city")[
  , .(f = mean(am > thr)), by = .(city, late = year >= 2001)]
hl <- merge(hl, CITIES[, .(city, weight)], by = "city")[, .(wf = sum(f * weight)), by = late]
chk("Homogeneity: long-record thresholds, weighted trigger frequency before and since 2001",
    abs(hl[late == FALSE]$wf - hs$long_threshold_freq_before_2001) < 1e-9 && abs(hl[late == TRUE]$wf - hs$long_threshold_freq_since_2001) < 1e-9,
    sprintf("%.3f before, %.3f since", hl[late == FALSE]$wf, hl[late == TRUE]$wf))

# ---- 9c. Price, society and coverage numbers ----------------------------------------
pj <- fromJSON(file.path(OUT, "price.json")); ap <- pj$at_recommended_price
chk("Price: recommended price is the technical price rounded up to the next SAR 5",
    pj$price_recommended == ceiling(pj$technical_price_option / ASSUME$price_round) * ASSUME$price_round &&
      pj$technical_price_historical_basis > pj$technical_price_design_basis,
    sprintf("option %s: technical %.2f -> SAR %d; design basis %.2f", pj$price_option, pj$technical_price_option, pj$price_recommended, pj$technical_price_design_basis))
chk("Price: risk cost = expected claims + net reinsurance cost + cost of capital; technical price = risk cost / 55%",
    abs(ap$risk_cost - (ap$expected_claims + ap$reinsurance_net_cost + ap$capital_cost)) < 1e-9 &&
      abs(ap$technical_price - ap$risk_cost / MAIN_FILE$target_loss_ratio) < 1e-9 &&
      abs(ap$reinsurance_premium - ASSUME$sl_loading * ap$expected_recovery) < 1e-9 &&
      abs(ap$insurer_remainder - (pj$price_recommended - (ap$expected_claims - ap$expected_recovery) - ap$reinsurance_premium - ap$capital_cost - MAIN_FILE$platform_fee * pj$price_recommended)) < 1e-9,
    sprintf("risk cost SAR %.2f per policy", ap$risk_cost))
chk("Price: every table uses the recommended price",
    all(port$price == pj$price_recommended) && all(fread(file.path(OUT, "pricing.csv"))$price == pj$price_recommended) && burn$price == pj$price_recommended)
pr <- fread(file.path(OUT, "pricing.csv"))
chk("Pricing table: pure premium = p x share x 4,000 and loss ratio = pure premium / price",
    all(abs(pr$pure - pr$p * pr$share * MAIN_FILE$mean_payout) < 1e-9) && all(abs(pr$lr_at_price - pr$pure / pr$price) < 1e-9))
so <- fromJSON(file.path(OUT, "society.json")); by <- fread(file.path(OUT, "burn_by_year_250k.csv"))
chk("Society: payouts over the record and the 2009 scenario recomputed",
    abs(so$payouts_total - sum(by$payout)) < 1e-6 && abs(so$vehicles_paid_total - sum(by$payout) / MAIN_FILE$mean_payout) < 1e-6 &&
      so$payout_if_all_covered_2009 == VEHICLES_COUNTED_2009 * MAIN_FILE$mean_payout,
    sprintf("SAR %.1fM over %d years; SAR %.1fM for the 2009 count", so$payouts_total / 1e6, so$years, so$payout_if_all_covered_2009 / 1e6))
cv <- fromJSON(file.path(OUT, "coverage.json")); cen <- fread(file.path(PROC, "census_cities_2022.csv"))
chk("Coverage: cities of 100,000 or more and the study cities recounted from the census table",
    cv$cities_100k == sum(cen$pop2022 >= 1e5) && abs(cv$study_share - sum(CITIES$pop2022) / cv$national_population) < 1e-12 &&
      abs(cv$cities_100k_share - sum(cen[pop2022 >= 1e5]$pop2022) / cv$national_population) < 1e-12,
    sprintf("%d cities, %.1f%% of the population; study cities %.1f%%", cv$cities_100k, 100 * cv$cities_100k_share, 100 * cv$study_share))

# ---- 9d. Second pass: index comparison, miss rule, price options, platform, districts ----
ic <- fread(file.path(OUT, "index_compare.csv")); ie <- fread(file.path(OUT, "index_compare_events.csv")); dec <- fromJSON(file.path(OUT, "index_decision.json"))
chk("Index comparison: hits per candidate recounted from the event table; the current index is kept",
    all(sapply(ic$cand, function(k) sum(ie[ref == "station"][[k]]) == ic[cand == k]$station_hits && sum(ie[ref == "documented"][[k]]) == ic[cand == k]$doc_hits)) &&
      dec$winner == "P24" && nrow(ie[ref == "documented"]) == nrow(DOC_EVENTS),
    sprintf("current index: %d of %d station days, %d of %d documented floods", ic[cand == "P24"]$station_hits, ic[cand == "P24"]$station_events, ic[cand == "P24"]$doc_hits, ic[cand == "P24"]$doc_events))
md <- fread(file.path(OUT, "miss_rule_designs.csv")); my <- fread(file.path(OUT, "miss_rule_years.csv"))
wfq <- function(x) sum(tapply(x, my$city, mean)[CITIES$city] * CITIES$weight)
chk("Miss rule: frequencies recomputed from the city-year table; pure premium = effective frequency x 3% x 4,000",
    abs(wfq(my$full) - md$freq_full[1]) < 1e-9 && abs(wfq(my$level) - md$effective_freq[4]) < 1e-9 &&
      all(abs(md$pure_premium - md$effective_freq * ASSUME$share_scen[["base"]] * MAIN_FILE$mean_payout) < 1e-9) &&
      abs(md$freq_full[1] - burn$weighted_burn_freq) < 1e-9,
    sprintf("effective frequency %.3f -> %.3f", md$effective_freq[1], md$effective_freq[4]))
po <- fread(file.path(OUT, "price_options.csv"))
chk("Price options: option B reproduces the historical-basis technical price; option A has a 20% frequency",
    abs(po[option == "B_index"]$technical_price - pj$technical_price_historical_basis) < 1e-6 && abs(po[option == "A_index"]$effective_freq - MAIN_FILE$p_trigger) < 1e-9 &&
      all(po$price == ceiling(po$technical_price / ASSUME$price_round) * ASSUME$price_round),
    sprintf("A %.2f, B %.2f", po[option == "A_index"]$technical_price, po[option == "B_index"]$technical_price))
pb <- fread(file.path(OUT, "platform_breakeven.csv"))
chk("Platform: revenue = 15% x policies x price; result = revenue - variable - fixed",
    all(abs(pb$revenue - MAIN_FILE$platform_fee * pb$policies * pj$price_recommended) < 1e-6) && all(abs(pb$result - (pb$revenue - pb$variable_cost - pb$fixed_cost)) < 1e-6))
dr <- fread(file.path(OUT, "district_relativities.csv")); dg <- fread(file.path(OUT, "district_threshold_grid.csv"))
chk("Districts: relativities average 1; cell factors average 1 over land cells",
    abs(mean(dr$rel) - 1) < 2e-3 && abs(mean(dg[land == TRUE]$factor) - 1) < 2e-3, sprintf("%d districts, %d land cells", nrow(dr), sum(dg$land)))

# ---- 10. Inputs --------------------------------------------------------------------
chk("Tier mix reproduces the design mean payout of SAR 4,000", abs(sum(ASSUME$tier_mix * TIERS$payout) - MAIN_FILE$mean_payout) < 1e-9)
chk("Design pure premium: 0.20 x 0.03 x 4,000 = 24", abs(MAIN_FILE$p_trigger * MAIN_FILE$affected_share * MAIN_FILE$mean_payout - MAIN_FILE$pure_premium) < 1e-9)
chk("City weights sum to 1", abs(sum(CITIES$weight) - 1) < 1e-12)

# ---- 11. Engine unit tests --------------------------------------------------------
tr <- readLines(file.path(OUT, "tests_result.txt"))[1]
chk("Engine unit tests passed in this run", grepl(" 0 failed", tr, fixed = TRUE), sub(", run .*", "", tr))

V <- rbindlist(res)
fwrite(V, file.path(OUT, "verification.csv"))
writeLines(c(sprintf("%s  %s%s", ifelse(V$pass, "PASS", "FAIL"), V$check, ifelse(nzchar(V$detail), paste0("  [", V$detail, "]"), "")),
             sprintf("%d of %d checks passed", sum(V$pass), nrow(V))), file.path(OUT, "verification.txt"))
cat(readLines(file.path(OUT, "verification.txt")), sep = "\n")
if (!all(V$pass)) stop("verification failed: ", paste(V[pass == FALSE]$check, collapse = "; "))
