# 03b_homogeneity.R — is the NASA POWER rainfall record consistent over time?
# A return-period trigger assumes the index behaves the same way in every year
# of the calibration record. Three checks:
#  A. Mean annual maximum of each source by period.
#  B. On days when a station recorded 10 mm or more (dense station years only),
#     how much did NASA POWER record on the same day, before and after 2001?
#  C. Thresholds fitted on the whole daily record 1981-2025: how often would
#     they have fired before 2001, and how often since?
#  D. Inside 2001-2025 (the calibration period actually used): trigger years in
#     each half, per city, on the settlement index.
# Result: the daily record before 2001 reads far too little rain, so thresholds
# are calibrated on 2001-2025 only (SETTLE in 00_config.R).
source("R/00_config.R")

daily <- fread(file.path(PROC, "daily_all.csv")); daily[, date := as.IDate(date)]
am    <- fread(file.path(PROC, "annual_max.csv"))
rl    <- fread(file.path(OUT, "return_levels.csv"))
per2  <- function(y) ifelse(y <= 2000, "1981-2000", "2001-2025")

# ---- A. mean annual maximum by period --------------------------------------------
A <- am[index == D24 & source %in% c("POWER", "ERA5") & year %in% 1981:2025,
        .(mean_annual_max = mean(am), years = .N), by = .(source, city, period = per2(year))]
A <- dcast(A, source + city ~ period, value.var = "mean_annual_max")
A[, ratio_late_to_early := `2001-2025` / `1981-2000`]

# ---- B. NASA POWER against the station on wet station days ----------------------
# Dense station years only (at least 90% of days present).
dense <- am[source == "Station" & index == D24 & complete == TRUE & year %in% 1981:2025, .(city, year)]
w <- dcast(daily[year(date) %in% 1981:2025], city + date ~ source, value.var = "mm")
w[, year := year(date)]
w <- merge(w, dense, by = c("city", "year"))
wet <- w[!is.na(Station) & Station >= 10 & !is.na(POWER)]
wet[, `:=`(period = per2(year), share_power = POWER / Station, share_era5 = ERA5 / Station)]
Bc <- wet[, .(wet_station_days = .N, median_power_share = median(share_power), median_era5_share = median(share_era5),
              power_below_1mm = mean(POWER < 1)), by = .(city, period)]
Bp <- wet[, .(city = "All cities", wet_station_days = .N, median_power_share = median(share_power), median_era5_share = median(share_era5),
              power_below_1mm = mean(POWER < 1)), by = period]
B <- rbind(Bc, Bp[, names(Bc), with = FALSE])[order(city, period)]

# ---- C. long-record thresholds: trigger frequency by period -----------------------
t5 <- rl[source == "POWER" & index == D24 & T == 5, .(city, thr = est)]
C <- merge(am[source == "POWER" & index == D24 & year %in% 1981:2025], t5, by = "city")
C <- C[, .(trigger_years = sum(am > thr), years = .N, freq = mean(am > thr)), by = .(city, period = per2(year))]
C <- merge(C, CITIES[, .(city, weight)], by = "city")
Cw <- C[, .(weighted_freq = sum(freq * weight)), by = period]

# ---- D. inside the calibration period ---------------------------------------------
ts <- rl[source == SETTLE$source & index == SETTLE$index & T == 5, .(city, thr = est)]
D <- merge(am[source == SETTLE$source & index == SETTLE$index & year %in% SETTLE$years], ts, by = "city")
D[, half := ifelse(year <= 2012, "2001-2012", "2013-2025")]
D <- D[, .(trigger_years = sum(am >= thr), years = .N, mean_annual_max = mean(am)), by = .(city, half)]

fwrite(A, file.path(OUT, "homogeneity_annual_max.csv"))
fwrite(B, file.path(OUT, "homogeneity_station_share.csv"))
fwrite(C, file.path(OUT, "homogeneity_long_thresholds.csv"))
fwrite(D, file.path(OUT, "homogeneity_within_period.csv"))
g <- function(p, col) Bp[period == p][[col]]
summ <- list(
  pooled_power_share_before_2001 = g("1981-2000", "median_power_share"),
  pooled_power_share_since_2001  = g("2001-2025", "median_power_share"),
  pooled_wet_days_before_2001    = g("1981-2000", "wet_station_days"),
  pooled_wet_days_since_2001     = g("2001-2025", "wet_station_days"),
  pooled_power_below_1mm_before_2001 = g("1981-2000", "power_below_1mm"),
  pooled_power_below_1mm_since_2001  = g("2001-2025", "power_below_1mm"),
  long_threshold_freq_before_2001 = Cw[period == "1981-2000"]$weighted_freq,
  long_threshold_freq_since_2001  = Cw[period == "2001-2025"]$weighted_freq,
  jeddah_mean_annual_max = as.list(A[source == "POWER" & city == "Jeddah", .(`1981-2000`, `2001-2025`)]),
  makkah_mean_annual_max = as.list(A[source == "POWER" & city == "Makkah", .(`1981-2000`, `2001-2025`)]),
  dense_station_years = dense[, .N, by = .(city, period = per2(year))])
save_json(summ, file.path(OUT, "homogeneity_summary.json"))

cat("\nA. mean annual maximum by period:\n"); print(A)
cat("\nB. NASA POWER share of the station amount on wet station days:\n"); print(B)
cat("\nC. long-record thresholds, trigger frequency by period:\n"); print(C); print(Cw)
cat("\nD. settlement index, trigger years in each half of 2001-2025:\n"); print(dcast(D, city ~ half, value.var = "trigger_years"))
