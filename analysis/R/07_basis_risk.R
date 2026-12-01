# 07_basis_risk.R — how much rainfall varies inside one city, and how often a
# single station and the grid index disagree about a heavy-rain event.
#  A. Six points inside Jeddah, ECMWF IFS 9 km (2017-2026): daily totals on the
#     documented event days; co-occurrence of heavy days (>= 20 mm) between points.
#  B. Station against the settlement index, event by event, in the years when
#     the station reported on at least half of the days (2001-2025; in practice
#     2022-2025, and 2021-2025 for Abha; Makkah has no such year):
#       - index trigger events: what did the station record within one day?
#       - heavy station days (>= 25 mm): did the index trigger within one day?
#     The station is one point; the index is a 0.5-degree cell. Disagreement
#     between them is basis risk seen from both sides.
source("R/00_config.R"); source("R/plot_theme.R")

ifs <- fread(file.path(PROC, "ifs_jeddah_points.csv")); ifs[, date := as.IDate(date)]
am  <- fread(file.path(PROC, "annual_max.csv"))
rl  <- fread(file.path(OUT, "return_levels.csv"))
daily  <- fread(file.path(PROC, "daily_all.csv")); daily[, date := as.IDate(date)]
hourly <- fread(file.path(PROC, "hourly_power.csv")); hourly[, time := as.POSIXct(time, tz = "UTC")]
ev  <- fread(file.path(OUT, "burn_events.csv")); ev[, date := as.IDate(date)]

# ---- A. Points inside Jeddah ---------------------------------------------------
ev_days <- as.IDate(c("2022-11-24", "2025-12-09"))
pt_ev <- ifs[date %in% ev_days, .(point, date, mm, grid_lat, grid_lon)]
pt_ev <- merge(pt_ev, JEDDAH_PTS[, .(point, point_ar, lat, lon)], by = "point")
fwrite(pt_ev, file.path(OUT, "basis_points_events.csv"))
spread <- pt_ev[, .(min_mm = min(mm), max_mm = max(mm), ratio = max(mm) / pmax(min(mm), 0.1),
                    distinct_cells = uniqueN(paste(grid_lat, grid_lon))), by = date]
fwrite(spread, file.path(OUT, "basis_points_spread.csv"))

heavy <- 20
H <- dcast(ifs[year(date) <= 2025], date ~ point, value.var = "mm")
pts <- JEDDAH_PTS$point
co <- outer(pts, pts, Vectorize(function(a, b) {
  A <- H[[a]] >= heavy; if (sum(A, na.rm = TRUE) == 0) return(NA_real_)
  mean(H[[b]][A] >= heavy, na.rm = TRUE)
}))
dimnames(co) <- list(pts, pts)
n_heavy <- sapply(pts, function(a) sum(H[[a]] >= heavy, na.rm = TRUE))
any_heavy <- sum(apply(H[, ..pts] >= heavy, 1, any), na.rm = TRUE)
all_heavy <- sum(apply(H[, ..pts] >= heavy, 1, all), na.rm = TRUE)
fwrite(data.table(point = pts, n_heavy_days = n_heavy, round(co, 2)), file.path(OUT, "basis_cooccurrence.csv"))
wet <- H[apply(H[, ..pts], 1, function(r) any(r >= 1))]
cor_w <- cor(as.matrix(wet[, ..pts]), use = "pairwise.complete.obs")
fwrite(data.table(point = pts, round(cor_w, 2)), file.path(OUT, "basis_point_correlation.csv"))

# ---- B. Station against the settlement index, event by event -------------------
ST_WET <- 10; ST_DRY <- 5; ST_HEAVY <- 25          # mm in a day at the station (analysis choices)
dense <- am[source == "Station" & index == D24 & n_obs >= 183 & year %in% SETTLE$years, .(city, year)]
st <- merge(daily[source == "Station" & !is.na(mm), .(city, date, mm, year = year(date))], dense, by = c("city", "year"))
thr <- rl[source == SETTLE$source & index == SETTLE$index & T == 5, .(city, thr = est)]
dmax <- hourly[!is.na(roll24), .(idx = max(roll24)), by = .(city, date = as.IDate(time))]
# index events in dense station years, with the station's wettest day within +/- 1 day
ie <- merge(ev[, .(city, date, peak_mm, year = year(date))], dense, by = c("city", "year"))
ie[, station_mm := mapply(function(cn, d) { v <- st[city == cn & date %in% (d + (-1:1))]$mm; if (length(v) < 3) NA_real_ else max(v) }, city, date)]
ie <- ie[!is.na(station_mm)]
# heavy station days in dense years, declustered (> 3 days apart = new event), with the index within +/- 1 day
sh <- st[mm >= ST_HEAVY][order(city, date)]
sh[, g := cumsum(c(1, diff(as.integer(date)) > 3)), by = city]
sh <- sh[, .(date = date[which.max(mm)], station_mm = max(mm)), by = .(city, g)]
sh <- merge(sh, thr, by = "city")
sh[, index_mm := mapply(function(cn, d) max(dmax[city == cn & date %in% (d + (-1:1))]$idx), city, date)]
sh[, index_triggered := index_mm >= thr]
fwrite(ie[, .(city, date, index_peak_mm = round(peak_mm, 1), station_mm)], file.path(OUT, "basis_index_events_vs_station.csv"))
fwrite(sh[, .(city, date, station_mm, index_mm = round(index_mm, 1), threshold_mm = round(thr, 1), index_triggered)], file.path(OUT, "basis_station_heavy_vs_index.csv"))
agree <- merge(
  merge(dense[, .(dense_years = .N, first = min(year), last = max(year)), by = city],
        ie[, .(index_events = .N, station_wet = sum(station_mm >= ST_WET), station_dry = sum(station_mm < ST_DRY)), by = city], by = "city", all.x = TRUE),
  sh[, .(station_heavy_events = .N, index_also = sum(index_triggered)), by = city], by = "city", all.x = TRUE)
for (v in c("index_events", "station_wet", "station_dry", "station_heavy_events", "index_also")) agree[is.na(get(v)), (v) := 0L]
agree <- agree[match(CITIES$city, city)][!is.na(city)]
fwrite(agree, file.path(OUT, "basis_station_vs_index.csv"))

summ <- list(heavy_threshold_mm = heavy, ifs_days = nrow(H), days_any_point_heavy = any_heavy,
             days_all_points_heavy = all_heavy, share_all_given_any = all_heavy / max(any_heavy, 1),
             mean_cooccurrence_offdiag = mean(co[row(co) != col(co)], na.rm = TRUE),
             station_wet_mm = ST_WET, station_dry_mm = ST_DRY, station_heavy_mm = ST_HEAVY,
             station_index_total = as.list(agree[, lapply(.SD, sum), .SDcols = c("dense_years", "index_events", "station_wet", "station_dry", "station_heavy_events", "index_also")]),
             stations_with_dense_years = nrow(agree))
save_json(summ, file.path(OUT, "basis_summary.json"))

# ---- Figure: rainfall at six points inside Jeddah on the two event days ----
for (LANG in LANGS) {
  d <- copy(pt_ev)
  evl <- date_lab(ev_days)
  d[, ev := factor(date_lab(date), levels = ord_levels(evl, 2))]
  if (LANG == "ar") d[, pl := factor(point_ar, levels = rev(JEDDAH_PTS$point_ar))] else d[, pl := factor(point, levels = rev(JEDDAH_PTS$point))]
  p <- ggplot(d, aes(mm, pl)) +
    geom_col(fill = COL$blue, width = 0.65) +
    geom_text(aes(label = sprintf("%.1f", mm)), hjust = -0.2, size = 2.9, family = FONT, colour = COL$ink2) +
    scale_x_continuous(expand = expansion(mult = c(0, 0.2))) +
    facet_wrap(~ev, ncol = 2) +
    labs(title = tx("المطر يختلف داخل المدينة الواحدة: ست نقاط في جدة في يومَي السيول", "Rain differs inside one city: six points in Jeddah on the two flood days"),
         subtitle = tx("مجموع اليوم بالملم من نموذج بدقة 9 كم. النقاط تبعد عن بعضها 5–40 كم", "Daily total in mm from a 9 km model. The points are 5–40 km apart"),
         x = tx("ملم في اليوم", "mm per day"), y = NULL,
         caption = caption_src(tx("ECMWF IFS عبر Open-Meteo", "ECMWF IFS via Open-Meteo"), tx("يوما الحدثين", "the two event days"), "modelled")) +
    theme_wadq(9)
  save_fig(p, "fig_basis_points", 17, 8)
}
LANG <- "ar"

print(pt_ev[order(date, -mm), .(date, point, mm)]); print(spread); print(round(co, 2)); print(n_heavy)
cat("\nIndex events against the station:\n"); print(ie); cat("\nHeavy station days against the index:\n"); print(sh); print(agree); str(summ)
