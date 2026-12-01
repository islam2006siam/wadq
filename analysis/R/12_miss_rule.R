# 12_miss_rule.R — the declared rule for index misses, and what it costs.
# The first pass promised "two data sources with a declared fallback rule"
# without defining it. The rule defined and tested here has three routes:
#   Route 1  index, full:      index >= T                    -> 100% of the tier amount
#   Route 2  index, near miss: 80% of T <= index < T         ->  50% of the tier amount
#   Route 3  station:          the official station of the area records a daily
#                              total at or above its own 5-year level -> 100%,
#                              whatever the index says
# T is the city's 5-year threshold on the settlement index. One payout per policy
# per year: the highest level reached in the year is paid (if a later event in
# the same year reaches a higher level, the difference is paid).
# Backtest 2001-2025, six cities. The station route is tested with the NOAA GSOD
# stations (11_index_compare.R); in the live product it is the National Center
# for Meteorology station of the district. Station years with fewer than 300
# valid days cannot trigger route 3 (so its frequency is understated there).
source("R/00_config.R"); source("R/plot_theme.R")

RULE <- list(near_from = 0.80, near_pay = 0.50, station_rp = 5, station_pay = 1.00)
YRS  <- SETTLE$years
rl   <- fread(file.path(OUT, "return_levels.csv"))[source == SETTLE$source & index == SETTLE$index & T == 5, .(city, thr = est)]
hourly <- fread(file.path(PROC, "hourly_power.csv")); hourly[, time := as.POSIXct(time, tz = "UTC")]
idx  <- hourly[!is.na(roll24), .(idx = max(roll24)), by = .(city, date = as.IDate(time))]
idx  <- merge(idx, rl, by = "city")
gs   <- fread(file.path(PROC, "station_gsod.csv")); gs[, date := as.IDate(date)]

# ---- Station thresholds: the station's own 5-year level ---------------------------
cover <- gs[, .(days = sum(!is.na(mm)), am = if (all(is.na(mm))) NA_real_ else max(mm, na.rm = TRUE)), by = .(city, year = year(date))]
cover <- cover[year %in% YRS & days >= 300]
# Empirical 80th percentile of the station's annual maxima (dense years). A GEV fit
# is not used here: several station years have a maximum of zero or a few
# millimetres, and the maximum-likelihood fit does not converge to a usable level.
st_thr <- cover[, .(station_thr = as.numeric(quantile(am, 1 - 1 / RULE$station_rp, type = 7)), station_years = .N,
                    first = min(year), last = max(year), years_reaching = sum(am >= quantile(am, 1 - 1 / RULE$station_rp, type = 7))), by = city]
fwrite(st_thr, file.path(OUT, "miss_rule_station_thresholds.csv"))

# ---- Level reached in each city-year -----------------------------------------------
yr <- idx[year(date) %in% YRS, .(idx_max = max(idx), thr = thr[1]), by = .(city, year = year(date))]
yr[, `:=`(full = idx_max >= thr, near = idx_max >= RULE$near_from * thr & idx_max < thr)]
st <- merge(gs[!is.na(mm)], st_thr[, .(city, station_thr)], by = "city")
st <- merge(st[, .(st_max = max(mm), station_thr = station_thr[1]), by = .(city, year = year(date))], cover[, .(city, year)], by = c("city", "year"))
yr <- merge(yr, st, by = c("city", "year"), all.x = TRUE)
yr[, station := !is.na(st_max) & st_max >= station_thr]
yr[, level := fifelse(full | station, 1, fifelse(near, RULE$near_pay, 0))]
yr[, route := fifelse(full, "index", fifelse(station, "station", fifelse(near, "near miss", "none")))]
fwrite(yr[order(city, year)], file.path(OUT, "miss_rule_years.csv"))
LEV <- dcast(yr, year ~ city, value.var = "level")[, c("year", CITIES$city), with = FALSE]
fwrite(LEV, file.path(OUT, "miss_rule_levels.csv"))        # read by 05_portfolio_price.R

w <- CITIES[, setNames(weight, city)]
wf <- function(x, cities) sum(tapply(x, cities, mean)[names(w)] * w)
freq <- list(index_full = wf(yr$full, yr$city), near_only = wf(yr$near & !yr$station, yr$city),
             station_only = wf(yr$station & !yr$full, yr$city), any_full = wf(yr$level == 1, yr$city),
             effective = wf(yr$level, yr$city))
by_city <- yr[, .(years = .N, index_full = sum(full), near_only = sum(near & !station), station_only = sum(station & !full),
                  station_years = sum(!is.na(st_max)), effective_freq = mean(level)), by = city][match(CITIES$city, city)]
by_city <- merge(by_city, st_thr[, .(city, station_thr)], by = "city", all.x = TRUE)[match(CITIES$city, city)]
fwrite(by_city, file.path(OUT, "miss_rule_by_city.csv"))

# ---- Pure premium under each design -------------------------------------------------
mp <- MAIN_FILE$mean_payout; s <- ASSUME$share_scen[["base"]]
designs <- data.table(
  design = c("Index only (first pass)", "Index + near-miss 50%", "Index + station route", "Index + near-miss 50% + station route"),
  design_ar = c("المؤشر وحده (الصيغة الأولى)", "المؤشر + نصف المبلغ عند الاقتراب", "المؤشر + مسار المحطة", "المؤشر + نصف المبلغ + مسار المحطة"),
  freq_full = c(freq$index_full, freq$index_full, freq$any_full, freq$any_full),
  freq_half = c(0, wf(yr$near, yr$city), 0, freq$near_only))
designs[, `:=`(effective_freq = freq_full + RULE$near_pay * freq_half)]
designs[, `:=`(pure_premium = effective_freq * s * mp)]

# ---- What the rule does to the misses ------------------------------------------------
# Documented floods (independent of both the index and the stations): which route catches each?
dmax <- function(cn, d, w) { v <- idx[city == cn & date >= d - w & date <= d + w]; if (!nrow(v)) NA_real_ else max(v$idx) }
smax <- function(cn, d, w) { v <- gs[city == cn & date >= d - w & date <= d + w]$mm; if (all(is.na(v))) NA_real_ else max(v, na.rm = TRUE) }
dc <- merge(DOC_EVENTS[year(date) %in% YRS], rl, by = "city")
dc <- merge(dc, st_thr[, .(city, station_thr)], by = "city", all.x = TRUE)
dc[, idx_mm := mapply(dmax, city, date, REF$win_doc)]
dc[, station_mm := mapply(smax, city, date, REF$win_doc)]
dc[, ratio := idx_mm / thr]
dc[, route := fifelse(ratio >= 1, "index", fifelse(!is.na(station_mm) & station_mm >= station_thr, "station",
                fifelse(ratio >= RULE$near_from, "near miss", "none")))]
dc[, paid := fifelse(route %in% c("index", "station"), 1, fifelse(route == "near miss", RULE$near_pay, 0))]
fwrite(dc[order(city, date), .(doc_id, city, date, ref, idx_mm = round(idx_mm, 1), thr = round(thr, 1), ratio = round(ratio, 2),
                               station_mm, station_thr = round(station_thr, 1), route, paid)], file.path(OUT, "miss_rule_documented.csv"))
# Heavy station days: the near-miss route only (the station route would be circular here)
se <- fread(file.path(OUT, "ref_station_events.csv")); se[, `:=`(first = as.IDate(first), last = as.IDate(last), date = as.IDate(date))]
se <- merge(se[year(date) %in% YRS], rl, by = "city")
se[, idx_mm := mapply(function(cn, a, b) max(idx[city == cn & date >= a - 1 & date <= b + 1]$idx), city, first, last)]
se[, ratio := idx_mm / thr]
miss <- list(doc_events = nrow(dc), doc_index = sum(dc$route == "index"), doc_station = sum(dc$route == "station"),
             doc_near = sum(dc$route == "near miss"), doc_none = sum(dc$route == "none"),
             doc_miss_rate_before = mean(dc$route != "index"), doc_miss_rate_after = mean(dc$route == "none"),
             doc_paid_share_after = mean(dc$paid),
             station_events = nrow(se), station_index = sum(se$ratio >= 1), station_near = sum(se$ratio >= RULE$near_from & se$ratio < 1),
             station_none = sum(se$ratio < RULE$near_from),
             station_miss_rate_before = mean(se$ratio < 1), station_miss_rate_after_near = mean(se$ratio < RULE$near_from))
designs[, doc_miss_rate := c(miss$doc_miss_rate_before, mean(!dc$route %in% c("index") & dc$ratio < RULE$near_from),
                             mean(!dc$route %in% c("index", "station")), miss$doc_miss_rate_after)]
fwrite(designs, file.path(OUT, "miss_rule_designs.csv"))
# sensitivity (not a selection): where the near-miss band starts
band <- rbindlist(lapply(c(0.9, 0.8, 0.7, 0.6), function(b) {
  nr <- yr$idx_max >= b * yr$thr & yr$idx_max < yr$thr
  data.table(near_from = b, freq_half_only = wf(nr & !yr$station, yr$city),
             effective_freq = freq$any_full + RULE$near_pay * wf(nr & !yr$station, yr$city),
             doc_near = sum(dc$ratio >= b & dc$ratio < 1 & dc$route != "station"), doc_none = sum(dc$ratio < b & dc$route != "station"),
             station_near = sum(se$ratio >= b & se$ratio < 1))
}))
band[, pure_premium := effective_freq * s * mp]
fwrite(band, file.path(OUT, "miss_rule_band_sensitivity.csv"))
save_json(list(rule = RULE, freq = freq, miss = miss, base_share = s, mean_payout = mp,
               station_route_note = "tested with NOAA GSOD stations; years with fewer than 300 valid days cannot trigger"),
          file.path(OUT, "miss_rule.json"))

# ---- Figure: index as a share of the threshold on the documented floods ---------------
for (LANG in LANGS) {
  cn <- city_names()
  d <- copy(dc)[order(date)]
  d[, lab := sprintf("%s، %s", cn[city], date_lab(date))]
  if (LANG == "en") d[, lab := sprintf("%s, %s", cn[city], date_lab(date))]
  d[, lab := factor(lab, levels = rev(lab))]
  rt <- c(index = tx("المؤشر: المبلغ كاملاً", "Index: full amount"), station = tx("مسار المحطة: المبلغ كاملاً", "Station route: full amount"),
          `near miss` = tx("اقتراب من العتبة: نصف المبلغ", "Near miss: half the amount"), none = tx("لا صرف", "No payout"))
  d[, r := factor(rt[route], levels = rt)]
  p <- ggplot(d, aes(pmin(ratio, 2.5), lab, fill = r)) + geom_col(width = 0.65, show.legend = TRUE) +
    geom_vline(xintercept = 1, colour = COL$ink, linewidth = 0.4) +
    geom_vline(xintercept = RULE$near_from, colour = COL$ink2, linewidth = 0.4, linetype = "22") +
    scale_fill_manual(values = setNames(c(COL$blue, COL$aqua, COL$accent, "#c9c8c3"), rt), drop = FALSE) +
    scale_x_continuous(labels = percent, expand = expansion(mult = c(0, 0.03))) +
    labs(title = tx("السيول الموثقة: قراءة المؤشر نسبةً إلى العتبة، والمسار الذي يصرف", "Documented floods: the index as a share of the threshold, and the route that pays"),
         subtitle = tx("الخط المتصل: العتبة (100%). الخط المتقطع: 80% من العتبة. القيم فوق 250% مقصوصة", "Solid line: the threshold (100%). Dashed line: 80% of the threshold. Values above 250% are clipped"),
         x = tx("المؤشر ÷ العتبة", "Index ÷ threshold"), y = NULL,
         caption = caption_src(tx("NASA POWER بالساعة (نموذجية)، ومحطات NOAA GSOD (مرصودة)، والسيول من المصادر المنشورة", "NASA POWER hourly (modelled); NOAA GSOD stations (observed); floods from published sources"),
                               sprintf("%d–%d", min(YRS), max(YRS)), "modelled")) + theme_wadq(9) +
    theme(plot.title.position = "plot", plot.caption.position = "plot") + guides(fill = guide_legend(nrow = 2))
  save_fig(p, "fig_miss_rule", 17, 10.5)
}
LANG <- "ar"
print(st_thr); print(by_city); print(band); print(designs[, .(design, freq_full = round(freq_full, 3), freq_half = round(freq_half, 3), effective_freq = round(effective_freq, 3), pure_premium = round(pure_premium, 1), doc_miss_rate = round(doc_miss_rate, 2))])
print(dc[order(city, date), .(doc_id, idx_mm = round(idx_mm, 1), thr = round(thr, 1), ratio = round(ratio, 2), station_mm, station_thr = round(station_thr, 1), route)]); str(miss)
