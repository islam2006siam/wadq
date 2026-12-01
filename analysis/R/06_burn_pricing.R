# 06_burn_pricing.R — historical burn analysis, pricing sensitivity, and what
# the cover would have paid to households (society estimates).
# Runs after 05_portfolio_price.R, which derives the recommended price.
# Trigger logic and payout tiers of the product design:
#   index = rainfall over 24 h in the policyholder's area; trigger when it
#   reaches the city's 5-year return level (annual probability 20%);
#   payout tiers SAR 1,500 / 5,000 / 10,000 after exposure confirmation.
# Pure premium = P(trigger) x affected share x mean payout.
# The burn runs on the settlement index (SETTLE: NASA POWER hourly, rolling
# 24 h, 2001-2025). The long daily record 1981-2025 is burned too, but only to
# show what its inconsistency over time does to the answer.
source("R/00_config.R"); source("R/plot_theme.R")
suppressPackageStartupMessages(library(extRemes))

YRS    <- SETTLE$years
PRICE  <- get_price()
daily  <- fread(file.path(PROC, "daily_all.csv")); daily[, date := as.IDate(date)]
hourly <- fread(file.path(PROC, "hourly_power.csv")); hourly[, time := as.POSIXct(time, tz = "UTC")]
am     <- fread(file.path(PROC, "annual_max.csv"))
rl     <- fread(file.path(OUT, "return_levels.csv"))
pu     <- fread(file.path(OUT, "trigger_p_uncertainty.csv"))
GAP_H  <- 72                                   # hours without a crossing before a new event (engine rule)

thr <- rl[source == SETTLE$source & index == SETTLE$index & T == 5, .(city, threshold = est, thr_lo = lower, thr_hi = upper)]

# ---- Burn on the settlement index ------------------------------------------------
# A year triggers when the rolling 24 h total reaches the threshold at least once.
# Events: runs of hours at or above the threshold; a new event needs 72 h without one.
ev <- rbindlist(lapply(CITIES$city, function(cn) {
  t5 <- thr[city == cn]$threshold
  h  <- hourly[city == cn & !is.na(roll24)][order(time)]
  ab <- which(h$roll24 >= t5)
  if (!length(ab)) return(NULL)
  g <- cumsum(c(1, diff(as.numeric(h$time[ab])) / 3600 > GAP_H))
  data.table(city = cn, time = h$time[ab], r = h$roll24[ab], event = g)[
    , .(date = as.IDate(time[1]), trigger_time = format(time[1], "%Y-%m-%d %H:%M"), peak_mm = max(r)), by = .(city, event)]
}))
yr <- merge(am[source == SETTLE$source & index == SETTLE$index & year %in% YRS, .(city, year, am)], thr[, .(city, threshold)], by = "city")
yr[, triggered := am >= threshold]
yr <- merge(yr, ev[, .(n_events = .N), by = .(city, year = year(date))], by = c("city", "year"), all.x = TRUE)
yr[is.na(n_events), n_events := 0L]
B <- list(events = ev, years = yr[, .(city, year, n_events, peak_mm = am, triggered, source = SETTLE$source)])

# ---- Burn on a daily series (comparison only) -----------------------------------
burn_daily <- function(src, yrs) {
  t5 <- rl[source == src & index == D24 & T == 5, .(city, threshold = est)]
  d  <- merge(daily[source == src & year(date) %in% yrs], t5, by = "city")
  e  <- d[mm > threshold][order(city, date)]
  e[, event := cumsum(c(1, diff(as.integer(date)) > 3)), by = city]
  e  <- e[, .(date = date[which.max(mm)], peak_mm = max(mm)), by = .(city, event)]
  y  <- CJ(city = CITIES$city, year = yrs)
  y  <- merge(y, e[, .(n_events = .N, peak_mm = max(peak_mm)), by = .(city, year = year(date))], all.x = TRUE)
  y[is.na(n_events), n_events := 0L]; y[, triggered := n_events > 0]
  y[, source := src][]
}
B_long <- burn_daily("POWER", EVA_YEARS_POWER)       # long daily record, not time-consistent
B_era  <- burn_daily("ERA5", EVA_YEARS_ERA5)
fwrite(B$events, file.path(OUT, "burn_events.csv"))
fwrite(rbind(B$years, B_long, B_era), file.path(OUT, "burn_years.csv"))

# ---- Frequencies by city -------------------------------------------------------
freq <- B$years[, .(years = .N, trigger_years = sum(triggered), burn_freq = mean(triggered),
                    events_per_year = sum(n_events) / .N), by = city]
freq <- merge(merge(freq, thr, by = "city"), pu[set == "SETTLE", .(city, p_q05, p_median, p_q95)], by = "city")
freq <- merge(freq, CITIES[, .(city, weight)], by = "city")

# ---- How sure is the burn frequency? ------------------------------------------
# (a) Sampling error. Resample whole years with replacement (this keeps the
#     dependence between cities), thresholds held fixed: a 95% interval for the
#     population-weighted trigger frequency.
# (b) In-sample bias. The thresholds were fitted on the same years they are
#     tested on. Leave-one-year-out: refit the GEV without year y, then ask
#     whether year y reaches that threshold (an out-of-sample hit rate).
set.seed(SEED)
TM <- as.matrix(dcast(B$years, year ~ city, value.var = "triggered")[, CITIES$city, with = FALSE]) * 1
bs <- replicate(5000, sum(colMeans(TM[sample.int(nrow(TM), replace = TRUE), , drop = FALSE]) * CITIES$weight))
burn_ci <- as.numeric(quantile(bs, c(0.025, 0.975)))
loo <- rbindlist(lapply(CITIES$city, function(cn) {
  d <- am[source == SETTLE$source & index == SETTLE$index & city == cn & year %in% YRS][order(year)]
  hit <- sapply(seq_len(nrow(d)), function(i) {
    f <- try(fevd(d$am[-i], type = "GEV", method = "MLE"), silent = TRUE)
    if (inherits(f, "try-error")) return(NA)
    p <- f$results$par
    d$am[i] >= qevd(1 - 1 / MAIN_FILE$trigger_rp, loc = p["location"], scale = p["scale"], shape = p["shape"], type = "GEV")
  })
  data.table(city = cn, year = d$year, loo_trig = hit)
}))
fwrite(loo, file.path(OUT, "burn_leave_one_out.csv"))
freq <- merge(freq, loo[, .(loo_trigger_years = sum(loo_trig, na.rm = TRUE), loo_freq = mean(loo_trig, na.rm = TRUE),
                            loo_failed_fits = sum(is.na(loo_trig))), by = city], by = "city")
fwrite(freq, file.path(OUT, "trigger_frequency.csv"))

# ---- Pricing -------------------------------------------------------------------
mp <- MAIN_FILE$mean_payout; lr_t <- MAIN_FILE$target_loss_ratio; P0 <- PRICE
wsum   <- function(x, cities) sum(x * CITIES$weight[match(cities, CITIES$city)])
w_burn <- wsum(freq$burn_freq, freq$city)                    # population-weighted burn frequency
w_ev   <- wsum(freq$events_per_year, freq$city)              # if every event paid (multi-event years)
w_p95  <- wsum(freq$p_q95, freq$city); w_p05 <- wsum(freq$p_q05, freq$city)
w_loo  <- wsum(freq$loo_freq, freq$city)                     # out-of-sample (leave-one-year-out)
fl     <- B_long[, .(f = mean(triggered)), by = city]
w_long <- wsum(fl$f, fl$city)                                # long daily record, whole period
flr    <- B_long[year >= min(YRS), .(f = mean(triggered)), by = city]
w_long_recent <- wsum(flr$f, flr$city)                       # long-record thresholds, years since 2001 only
fle    <- B_long[year < min(YRS), .(f = mean(triggered)), by = city]
w_long_early <- wsum(fle$f, fle$city)
BASIS_BURN <- sprintf("Historical burn, settlement index %d-%d", min(YRS), max(YRS))
pricing <- rbindlist(lapply(names(ASSUME$share_scen), function(sc) {
  s <- ASSUME$share_scen[[sc]]
  rbindlist(list(
    data.table(basis = "Design p = 20%", p = MAIN_FILE$p_trigger),
    data.table(basis = BASIS_BURN, p = w_burn),
    data.table(basis = "Burn 95% interval, lower", p = burn_ci[1]),
    data.table(basis = "Burn 95% interval, upper", p = burn_ci[2]),
    data.table(basis = "Out-of-sample burn (leave-one-year-out)", p = w_loo),
    data.table(basis = "Every trigger event pays (events per year)", p = w_ev),
    data.table(basis = "Parameter uncertainty, 5th pct", p = w_p05),
    data.table(basis = "Parameter uncertainty, 95th pct", p = w_p95),
    data.table(basis = "Caution: long daily record 1981-2025, own thresholds", p = w_long),
    data.table(basis = "Caution: long-record thresholds, years 2001-2025 only", p = w_long_recent)))[
      , `:=`(scenario = sc, share = s, pure = p * s * mp)]
}))
pricing[, `:=`(price_at_target_lr = pure / lr_t, lr_at_price = pure / P0, price = P0)]
fwrite(pricing, file.path(OUT, "pricing.csv"))

# ---- Burn by year for the 2029 portfolio (250k policies, base share) ---------
N <- MAIN_FILE$portfolios[["y2029"]]
by <- merge(B$years, CITIES[, .(city, weight)], by = "city")
by[, payout := triggered * N * weight * ASSUME$share_scen[["base"]] * mp]
burn_year <- by[, .(cities_triggered = sum(triggered), payout = sum(payout),
                    which = paste(city[triggered], collapse = ", ")), by = year][order(year)]
burn_year[, loss_ratio_at_price := payout / (N * P0)]
fwrite(burn_year, file.path(OUT, "burn_by_year_250k.csv"))

summ <- list(
  index = SETTLE$label, years = c(min(YRS), max(YRS)), n_years = length(YRS),
  weighted_burn_freq = w_burn, weighted_events_per_year = w_ev,
  burn_ci95_lower = burn_ci[1], burn_ci95_upper = burn_ci[2],
  design_p_inside_ci = MAIN_FILE$p_trigger >= burn_ci[1] && MAIN_FILE$p_trigger <= burn_ci[2],
  weighted_loo_freq = w_loo, loo_failed_fits = sum(freq$loo_failed_fits),
  pure_base_design = MAIN_FILE$p_trigger * ASSUME$share_scen[["base"]] * mp,
  pure_base_burn   = w_burn * ASSUME$share_scen[["base"]] * mp,
  price_base_burn  = w_burn * ASSUME$share_scen[["base"]] * mp / lr_t,
  price = P0, burn_250k_premium = N * P0,
  burn_250k_mean_payout = mean(burn_year$payout), burn_250k_mean_lr = mean(burn_year$loss_ratio_at_price),
  burn_250k_max_lr = max(burn_year$loss_ratio_at_price), burn_250k_years_lr_gt_100 = sum(burn_year$loss_ratio_at_price > 1),
  burn_250k_max_payout = max(burn_year$payout), burn_250k_max_year = burn_year$year[which.max(burn_year$payout)],
  years_with_any_trigger = sum(burn_year$cities_triggered > 0),
  years_no_trigger = sum(burn_year$cities_triggered == 0),
  events_total = nrow(B$events),
  long_record_freq_1981_2025 = w_long, long_record_freq_1981_2000 = w_long_early, long_record_freq_2001_2025 = w_long_recent)
save_json(summ, file.path(OUT, "burn_summary.json"))

# ---- What the cover would have paid to households (estimates) ------------------
# (a) Burn: a 250,000-policy portfolio over 2001-2025, base affected share 3%,
#     mean payout SAR 4,000.
# (b) One documented event: the vehicles counted by Civil Defense two weeks
#     after the Jeddah flood of 25 Nov 2009, each at the mean payout.
soc <- list(
  policies = N, years = length(YRS), price = P0,
  payouts_total = sum(burn_year$payout), payouts_per_year = mean(burn_year$payout),
  vehicles_paid_total = sum(burn_year$payout) / mp, vehicles_paid_per_year = mean(burn_year$payout) / mp,
  premiums_total = N * P0 * length(YRS), payout_per_premium_riyal = sum(burn_year$payout) / (N * P0 * length(YRS)),
  tier_payouts = TIERS$payout, tier_multiple_of_price = TIERS$payout / P0,
  vehicles_counted_2009 = VEHICLES_COUNTED_2009, payout_if_all_covered_2009 = VEHICLES_COUNTED_2009 * mp,
  payout_at_10pct_takeup_2009 = 0.10 * VEHICLES_COUNTED_2009 * mp)
save_json(soc, file.path(OUT, "society.json"))

# ---- Figure: burn heat-strip and annual payouts -------------------------------
suppressPackageStartupMessages(library(patchwork))
for (LANG in LANGS) {
  cn <- city_names()
  hy <- copy(B$years); hy[, lab := factor(cn[city], levels = rev(unname(cn)))]
  doc <- data.table(lab = factor(cn[["Jeddah"]], levels = levels(hy$lab)), year = year(EVENTS$date))
  brk <- seq(min(YRS), max(YRS), 3)
  pA <- ggplot(hy, aes(year, lab)) +
    geom_tile(aes(fill = triggered), colour = "white", linewidth = 0.6, height = 0.8) +
    geom_point(data = doc, aes(year, lab), shape = 21, size = 3.2, stroke = 0.9, colour = COL$accent, fill = NA) +
    scale_fill_manual(values = c(`TRUE` = COL$blue, `FALSE` = "#efeeea"),
                      labels = c(`TRUE` = tx("تحقق المحفّز", "Trigger met"), `FALSE` = tx("لم يتحقق", "Not met"))) +
    scale_x_continuous(breaks = brk, expand = c(0, 0)) +
    labs(title = tx("تحليل الحرق التاريخي: السنوات التي كان المحفّز سيتحقق فيها", "Historical burn analysis: the years in which the trigger would have been met"),
         subtitle = tx("عتبة فترة عودة 5 سنوات لكل مدينة على المؤشر نفسه. الدوائر: سيول جدة الموثقة",
                       "5-year return-level threshold for each city on the index itself. Circles: documented Jeddah floods"),
         x = NULL, y = NULL) + theme_wadq(9)
  by2 <- copy(burn_year)[, M := payout / 1e6]
  pB <- ggplot(by2, aes(year, M)) + geom_col(fill = COL$blue, width = 0.7) +
    geom_hline(yintercept = N * P0 / 1e6, colour = COL$accent, linetype = "22", linewidth = 0.5) +
    scale_x_continuous(breaks = brk, limits = c(min(YRS) - 0.5, max(YRS) + 0.5), expand = c(0, 0)) +
    labs(subtitle = tx(sprintf("التعويضات التي كانت ستُدفع لمحفظة 250 ألف وثيقة، عند نسبة متضررين 3 في المئة. الخط المتقطع: أقساط المحفظة بسعر %d ريالاً", P0),
                       sprintf("Payouts for 250,000 policies at a 3%% affected share. Dashed line: premium at SAR %d", P0)),
         x = NULL, y = tx("مليون ريال", "SAR million"),
         caption = caption_src(tx("NASA POWER بالساعة (MERRA-2)، مجموع 24 ساعة متحرك", "NASA POWER hourly (MERRA-2), rolling 24-hour total"), sprintf("%d–%d", min(YRS), max(YRS)), "modelled")) +
    theme_wadq(9)
  save_fig(pA / pB + plot_layout(heights = c(1, 1.1)), "fig_burn", 17, 12)
}
LANG <- "ar"

cat("Index:", SETTLE$label, "| price", P0, "\n"); print(freq); print(pricing[scenario == "base"]); str(summ); str(soc)
