# 11_index_compare.R — is there a better settlement index than the current one?
# Every candidate is judged by the same rule, in all six cities, against a
# reference that does not depend on any candidate:
#   (A) heavy days at the city's NOAA GSOD station (>= 25 mm, quality-controlled);
#   (B) documented floods (DOC_EVENTS, press and published sources).
# Candidates (each with its own 5-year threshold, GEV on its 2001-2025 annual maxima):
#   P24   NASA POWER hourly, rolling 24 h total      (the current index)
#   P6    NASA POWER hourly, rolling 6 h total
#   P3    NASA POWER hourly, rolling 3 h total
#   P6+24 NASA POWER: either the 6 h or the 24 h threshold is reached
#   ERA5  ERA5 calendar-day total
#   CHIRPS CHIRPS v2.0 calendar-day total (satellite + gauges, 0.05 degree)
# No window, source or threshold is tuned on the reference: the only rule is
# "own 5-year level", so the comparison cannot be fitted to the flood dates.
# Station quality control (declared before looking at any candidate):
#   - 99.99 = missing; totals above 250 mm removed (same rule as the first pass);
#   - a total of 10 mm or more is kept only when the same day's weather report
#     shows rain, drizzle or thunder (GSOD FRSHTT); otherwise it is treated as a
#     coding error (repeated values such as 59.9 or 70.1 mm on days with no
#     rain report) and set to missing;
#   - a zero with a "no report" flag on a day whose weather report shows rain
#     is unknown, not zero.
source("R/00_config.R"); source("R/plot_theme.R")
suppressPackageStartupMessages(library(extRemes))

YRS <- SETTLE$years
# ---- Station reference -----------------------------------------------------------
gs <- rbindlist(lapply(seq_len(nrow(GSOD)), function(i) rbindlist(lapply(GSOD_YEARS, function(y) {
  f <- file.path(RAW, "gsod", sprintf("gsod_%s_%d.csv", GSOD$usaf[i], y))
  if (!file.exists(f)) return(NULL)
  d <- fread(file = f, colClasses = "character")
  data.table(city = GSOD$city[i], date = as.IDate(d$DATE), prcp_in = as.numeric(d$PRCP), flag = trimws(d$PRCP_ATTRIBUTES), frshtt = d$FRSHTT)
}))))
gs[, frshtt := formatC(frshtt, width = 6, flag = "0")]
gs[, rain_report := substr(frshtt, 2, 2) == "1" | substr(frshtt, 5, 5) == "1"]
gs[, mm := ifelse(prcp_in > 99, NA_real_, round(prcp_in * 25.4, 1))]
gs[, qc := fifelse(is.na(mm), "missing",
            fifelse(mm > 250, "above 250 mm",
            fifelse(mm >= 10 & !rain_report, "10 mm or more without a rain report",
            fifelse(mm == 0 & flag %in% c("H", "I") & rain_report, "rain reported, amount not reported", "ok"))))]
fwrite(gs[!qc %in% c("ok", "missing"), .(city, date, mm, flag, frshtt, qc)], file.path(OUT, "gsod_qc_removed.csv"))
gs[qc != "ok", mm := NA_real_]
fwrite(gs[, .(city, date, mm, flag, rain_report)], file.path(PROC, "station_gsod.csv"))
cover <- gs[, .(days = sum(!is.na(mm))), by = .(city, year = year(date))]
cover[, dense := days >= 300]
# station events: heavy days, declustered
sh <- gs[!is.na(mm) & mm >= REF$heavy_mm][order(city, date)]
sh[, g := cumsum(c(1, diff(as.integer(date)) > REF$decluster_days)), by = city]
st_ev <- sh[, .(first = min(date), last = max(date), date = date[which.max(mm)], station_mm = max(mm)), by = .(city, g)]
fwrite(st_ev, file.path(OUT, "ref_station_events.csv"))
st_max <- function(cn, d, w = 1) { v <- gs[city == cn & date >= d - w & date <= d + w]$mm; if (all(is.na(v))) NA_real_ else max(v, na.rm = TRUE) }

# ---- Candidate series: one value per city and day --------------------------------
hourly <- fread(file.path(PROC, "hourly_power.csv")); hourly[, time := as.POSIXct(time, tz = "UTC")]
setorder(hourly, city, time)
hourly[, roll3 := frollsum(mm, 3, align = "right"), by = city]
hd <- hourly[, .(P24 = max(roll24, na.rm = TRUE), P6 = max(roll6, na.rm = TRUE), P3 = max(roll3, na.rm = TRUE)), by = .(city, date = as.IDate(time))]
daily <- fread(file.path(PROC, "daily_all.csv")); daily[, date := as.IDate(date)]
ch <- rbindlist(lapply(CITIES$city, function(cn) fread(file = file.path(RAW, "chirps", sprintf("chirps_city_%s.csv", cn)))[, .(city = cn, date = as.IDate(date), mm)]))
fwrite(ch, file.path(PROC, "chirps_cities.csv"))
S <- rbind(melt(hd, id.vars = c("city", "date"), variable.name = "cand", value.name = "v"),
           daily[source == "ERA5", .(city, date, cand = "ERA5", v = mm)],
           ch[, .(city, date, cand = "CHIRPS", v = mm)])
S <- S[year(date) %in% YRS & is.finite(v)]
S[, cand := as.character(cand)]

fit_gev <- function(x) {
  f <- try(fevd(x, type = "GEV", method = "MLE"), silent = TRUE)
  ok <- !inherits(f, "try-error") && is.finite(f$results$value) && all(is.finite(f$results$par))
  if (!ok) f <- fevd(x, type = "GEV", method = "Lmoments")
  p <- distill(f)[c("location", "scale", "shape")]
  list(method = f$method, t5 = as.numeric(qevd(0.8, loc = p[1], scale = p[2], shape = p[3], type = "GEV")), shape = as.numeric(p[3]))
}
AM <- S[, .(am = max(v)), by = .(cand, city, year = year(date))]
THR <- AM[, { f <- fit_gev(am); .(thr = f$t5, shape = f$shape, method = f$method, n = .N, zero_years = sum(am == 0)) }, by = .(cand, city)]
fwrite(THR, file.path(OUT, "index_candidates_thresholds.csv"))
# the current index must reproduce the thresholds of 03_eva.R
rl <- fread(file.path(OUT, "return_levels.csv"))[source == SETTLE$source & index == SETTLE$index & T == 5]
stopifnot(max(abs(THR[cand == "P24"][match(rl$city, city)]$thr - rl$est)) < 1e-6)

S <- merge(S, THR[, .(cand, city, thr)], by = c("cand", "city"))
S[, trig := v >= thr]
TD <- S[trig == TRUE, .(cand, city, date)]
TD <- rbind(TD, unique(TD[cand %in% c("P6", "P24"), .(cand = "P6+24", city, date)]))
CANDS <- c("P24", "P6", "P3", "P6+24", "ERA5", "CHIRPS")
LABS  <- c(P24 = "NASA POWER, 24 h (current)", P6 = "NASA POWER, 6 h", P3 = "NASA POWER, 3 h", `P6+24` = "NASA POWER, 6 h or 24 h",
           ERA5 = "ERA5, daily", CHIRPS = "CHIRPS, daily")
LABS_AR <- c(P24 = "NASA POWER، 24 ساعة (الحالي)", P6 = "NASA POWER، 6 ساعات", P3 = "NASA POWER، 3 ساعات", `P6+24` = "NASA POWER، 6 أو 24 ساعة",
             ERA5 = "ERA5، يومي", CHIRPS = "CHIRPS، يومي")
setorder(TD, cand, city, date)
TD[, g := cumsum(c(1, diff(as.integer(date)) > REF$decluster_days)), by = .(cand, city)]
EV <- TD[, .(date = date[1], last = date[.N]), by = .(cand, city, g)]
hit <- function(cd, cn, d0, d1, w) nrow(TD[cand == cd & city == cn & date >= d0 - w & date <= d1 + w]) > 0

# ---- Scores ---------------------------------------------------------------------
ref_st <- st_ev[year(date) %in% YRS]
ref_dc <- DOC_EVENTS[year(date) %in% YRS]
ev_tab <- rbind(
  rbindlist(lapply(CANDS, function(cd) ref_st[, .(ref = "station", cand = cd, city, date, station_mm, hit = mapply(function(cn, a, b) hit(cd, cn, a, b, REF$win_station), city, first, last))])),
  rbindlist(lapply(CANDS, function(cd) ref_dc[, .(ref = "documented", cand = cd, city, date, station_mm = mapply(st_max, city, date, 1),
                                                    hit = mapply(function(cn, d) hit(cd, cn, d, d, REF$win_doc), city, date))])))
fwrite(dcast(ev_tab, ref + city + date + station_mm ~ cand, value.var = "hit")[, c("ref", "city", "date", "station_mm", CANDS), with = FALSE], file.path(OUT, "index_compare_events.csv"))
# candidate events against the station: confirmed (>= heavy), wet (between), dry (< dry_mm), no station data
EV[, station_mm := mapply(function(cn, a, b) { v <- gs[city == cn & date >= a - 1 & date <= b + 1]$mm; if (sum(!is.na(v)) < 2) NA_real_ else max(v, na.rm = TRUE) }, city, date, last)]
EV[, cls := fifelse(is.na(station_mm), "no station data", fifelse(station_mm >= REF$heavy_mm, "heavy", fifelse(station_mm >= REF$dry_mm, "wet", "dry")))]
fwrite(EV[, .(cand, city, date, station_mm, cls)], file.path(OUT, "index_compare_candidate_events.csv"))
yrfreq <- unique(TD[, .(cand, city, year = year(date))])[, .(trigger_years = .N), by = .(cand, city)]
yrfreq <- merge(CJ(cand = CANDS, city = CITIES$city), yrfreq, by = c("cand", "city"), all.x = TRUE)[is.na(trigger_years), trigger_years := 0L]
yrfreq <- merge(yrfreq, CITIES[, .(city, weight)], by = "city")
score <- rbindlist(lapply(CANDS, function(cd) {
  a <- ev_tab[cand == cd & ref == "station"]; b <- ev_tab[cand == cd & ref == "documented"]; e <- EV[cand == cd & cls != "no station data"]
  data.table(cand = cd, label = LABS[[cd]], label_ar = LABS_AR[[cd]],
             station_events = nrow(a), station_hits = sum(a$hit), station_misses = sum(!a$hit),
             doc_events = nrow(b), doc_hits = sum(b$hit), doc_misses = sum(!b$hit),
             cand_events = nrow(EV[cand == cd]), cand_events_with_station = nrow(e),
             confirmed_heavy = sum(e$cls == "heavy"), station_wet = sum(e$cls == "wet"), false_alarms = sum(e$cls == "dry"),
             trigger_freq_weighted = yrfreq[cand == cd, sum(trigger_years / length(YRS) * weight)])
}))
score[, `:=`(pod_station = station_hits / station_events, pod_doc = doc_hits / doc_events,
             far = false_alarms / cand_events_with_station,
             csi_station = station_hits / (station_hits + station_misses + false_alarms))]
fwrite(score, file.path(OUT, "index_compare.csv"))
by_city <- ev_tab[, .(events = .N, hits = sum(hit)), by = .(ref, cand, city)]
fwrite(by_city, file.path(OUT, "index_compare_by_city.csv"))

# paired comparison with the current index: events only one of the two catches
pair <- rbindlist(lapply(setdiff(CANDS, "P24"), function(cd) {
  w <- dcast(ev_tab[cand %in% c("P24", cd)], ref + city + date ~ cand, value.var = "hit")
  data.table(cand = cd, only_candidate = sum(w[[cd]] & !w$P24), only_current = sum(w$P24 & !w[[cd]]), both = sum(w[[cd]] & w$P24), neither = sum(!w[[cd]] & !w$P24))
}))
pair[, p_sign_test := mapply(function(a, b) if (a + b == 0) 1 else binom.test(a, a + b, 0.5)$p.value, only_candidate, only_current)]
fwrite(pair, file.path(OUT, "index_compare_paired.csv"))

# decision rule, written before the result: replace the current index only if a
# candidate catches more reference events in total (station + documented) and
# has no more false alarms, and the paired difference is unlikely to be chance
# (sign test p < 0.10). Otherwise the current index stays.
score[, total_hits := station_hits + doc_hits]
cur <- score[cand == "P24"]
better <- merge(score[cand != "P24"], pair, by = "cand")[total_hits > cur$total_hits & false_alarms <= cur$false_alarms & p_sign_test < 0.10]
decision <- list(rule = "replace only if more reference events caught, no more false alarms, and sign test p < 0.10",
                 current = "P24", winner = if (nrow(better)) better[order(-total_hits)]$cand[1] else "P24",
                 current_total_hits = cur$total_hits, reference_events = cur$station_events + cur$doc_events,
                 best_total_hits = max(score$total_hits), best_by_hits = score[order(-total_hits, false_alarms)]$cand[1],
                 station_years_dense = as.list(cover[dense == TRUE & year %in% YRS, .N, by = city][match(CITIES$city, city), setNames(N, city)]),
                 station_events = nrow(ref_st), doc_events = nrow(ref_dc),
                 qc_removed = as.list(table(gs[!qc %in% c("ok", "missing")]$qc)))
save_json(decision, file.path(OUT, "index_decision.json"))

# ---- Figure -----------------------------------------------------------------------
for (LANG in LANGS) {
  d <- rbind(score[, .(cand, k = tx("أيام مطر غزير في المحطات", "Heavy station days"), hits = station_hits, n = station_events)],
             score[, .(cand, k = tx("سيول موثقة", "Documented floods"), hits = doc_hits, n = doc_events)])
  d[, lab := factor(if (LANG == "ar") LABS_AR[cand] else LABS[cand], levels = rev(if (LANG == "ar") LABS_AR[CANDS] else LABS[CANDS]))]
  d[, k := factor(k, levels = ord_levels(unique(k), 2))]
  d[, cur := cand == "P24"]
  p <- ggplot(d, aes(hits / n, lab, fill = cur)) + geom_col(width = 0.65) +
    geom_text(aes(label = sprintf(tx("%d من %d", "%d of %d"), hits, n)), hjust = -0.12, size = 2.9, family = FONT, colour = COL$ink2) +
    scale_fill_manual(values = c(`TRUE` = COL$accent, `FALSE` = COL$blue), guide = "none") +
    scale_x_continuous(labels = percent, limits = c(0, 1), expand = expansion(mult = c(0, 0.02))) +
    facet_wrap(~k, ncol = 2) +
    labs(title = tx("كم حدثاً مرجعياً يلتقطه كل مؤشر مرشح؟", "How many reference events does each candidate index catch?"),
         subtitle = tx("كل مرشح بعتبة السنوات الخمس على سجله نفسه، في المدن الست. المرجع مستقل عن المرشحين: محطات NOAA وسيول موثقة",
                       "Each candidate at its own 5-year threshold, six cities. The reference is independent of the candidates: NOAA stations and documented floods"),
         x = tx("نسبة الأحداث الملتقطة", "Share of events caught"), y = NULL,
         caption = caption_src(tx("NASA POWER وERA5 وCHIRPS (نموذجية أو مشتقة من الأقمار)، ومحطات NOAA GSOD (مرصودة)", "NASA POWER, ERA5, CHIRPS (modelled or satellite-derived); NOAA GSOD stations (observed)"),
                               sprintf("%d–%d", min(YRS), max(YRS)), "modelled")) + theme_wadq(9)
  save_fig(p, "fig_index_compare", 17, 8.5)
}
LANG <- "ar"

cat("Station cover (dense years):\n"); print(dcast(cover[year %in% YRS], city ~ dense, value.var = "days", fun.aggregate = length))
cat("\nThresholds:\n"); print(dcast(THR, city ~ cand, value.var = "thr")[, lapply(.SD, function(x) if (is.numeric(x)) round(x, 1) else x)])
print(score[, .(cand, station_hits, station_events, doc_hits, doc_events, cand_events, cand_events_with_station, confirmed_heavy, station_wet, false_alarms, far = round(far, 2), freq = round(trigger_freq_weighted, 3))])
print(pair); str(decision[c("winner", "best_by_hits", "current_total_hits", "best_total_hits", "reference_events")])
print(dcast(ev_tab[ref == "documented"], city + date + station_mm ~ cand, value.var = "hit"))
