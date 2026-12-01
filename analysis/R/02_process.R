# 02_process.R — turn raw downloads into tidy tables and annual maxima.
# Output (data/processed/):
#   daily_all.csv      source, city, date, mm          (ERA5, POWER, station)
#   hourly_power.csv   city, time (LST), mm, roll6, roll24
#   ifs_jeddah_points.csv, era5_jeddah_points.csv
#   annual_max.csv     source, index, city, year, am, date_max, n_obs, complete
source("R/00_config.R")

read_om_daily <- function(f) {
  x <- fromJSON(f)
  data.table(date = as.IDate(x$daily$time), mm = as.numeric(x$daily$precipitation_sum),
             grid_lat = x$latitude, grid_lon = x$longitude)
}
read_power <- function(f) {
  x <- fromJSON(f, simplifyVector = FALSE)
  v <- unlist(x$properties$parameter$PRECTOTCORR)
  v[v == -999] <- NA
  data.table(k = names(v), mm = as.numeric(v))
}

# ---- ERA5 daily ---------------------------------------------------------------
era5 <- rbindlist(lapply(CITIES$city, function(cn) {
  d <- read_om_daily(file.path(RAW, "era5", sprintf("era5_daily_%s.json", cn)))
  d[, `:=`(source = "ERA5", city = cn)]
}))
grid_info <- unique(era5[, .(city, grid_lat, grid_lon)])
fwrite(grid_info, file.path(PROC, "era5_grid_cells.csv"))

# ---- NASA POWER daily --------------------------------------------------------
power <- rbindlist(lapply(CITIES$city, function(cn) {
  d <- read_power(file.path(RAW, "power_daily", sprintf("power_daily_%s.json", cn)))
  d[, .(date = as.IDate(k, "%Y%m%d"), mm, source = "POWER", city = cn)]
}))

# ---- Meteostat station daily ---------------------------------------------------
# Columns: date,tavg,tmin,tmax,prcp,snow,wdir,wspd,wpgt,pres,tsun (no header)
stn <- rbindlist(lapply(seq_len(nrow(CITIES)), function(i) {
  f <- file.path(RAW, "meteostat", sprintf("meteostat_daily_%s.csv.gz", CITIES$station[i]))
  m <- fread(cmd = sprintf('gzip -dc "%s"', f), header = FALSE, fill = TRUE)
  data.table(date = as.IDate(m$V1), mm = as.numeric(m$V5), source = "Station", city = CITIES$city[i])
}))
# Quality control: daily totals above 250 mm are physically implausible for
# these stations (Jeddah's highest cited reading is 179 mm in 6 h) and are
# treated as data errors. Every removed value is logged.
QC_MAX <- 250
qc <- stn[mm > QC_MAX]
fwrite(qc, file.path(OUT, "station_qc_removed.csv"))
stn[mm > QC_MAX, mm := NA]

daily <- rbind(era5[, .(source, city, date, mm)], power[, .(source, city, date, mm)], stn)
fwrite(daily, file.path(PROC, "daily_all.csv"))

# ---- NASA POWER hourly, rolling 6 h and 24 h totals ---------------------------
hourly <- rbindlist(lapply(CITIES$city, function(cn) {
  rbindlist(lapply(POWERH_YEARS, function(y) {
    d <- read_power(file.path(RAW, "power_hourly", sprintf("power_hourly_%s_%d.json", cn, y)))
    d[, .(time = as.POSIXct(k, format = "%Y%m%d%H", tz = "UTC"), mm, city = cn)]
  }))
}))
setorder(hourly, city, time)
hourly[, `:=`(roll6  = frollsum(mm, 6,  align = "right", na.rm = FALSE),
              roll24 = frollsum(mm, 24, align = "right", na.rm = FALSE)), by = city]
fwrite(hourly, file.path(PROC, "hourly_power.csv"))

# ---- Points inside Jeddah (IFS 9 km and ERA5) ---------------------------------
pts <- function(prefix, src, folder) rbindlist(lapply(seq_len(nrow(JEDDAH_PTS)), function(k) {
  tag <- gsub("[^A-Za-z]", "", JEDDAH_PTS$point[k])
  d <- read_om_daily(file.path(RAW, folder, sprintf("%s_%s.json", prefix, tag)))
  d[, `:=`(source = src, point = JEDDAH_PTS$point[k])]
}))
fwrite(pts("ifs_daily", "IFS", "ifs"), file.path(PROC, "ifs_jeddah_points.csv"))
fwrite(pts("era5_daily_JEDpt", "ERA5", "era5"), file.path(PROC, "era5_jeddah_points.csv"))

# ---- Annual maxima -------------------------------------------------------------
# A year counts as complete when >= 90% of its days have a value (station data
# have gaps; reanalysis and POWER are gap-free).
am_daily <- daily[, .(am = if (all(is.na(mm))) NA_real_ else max(mm, na.rm = TRUE),
                      date_max = if (all(is.na(mm))) as.IDate(NA) else date[which.max(mm)],
                      n_obs = sum(!is.na(mm)),
                      n_days = as.integer(as.IDate(sprintf("%d-12-31", year(date[1]))) - as.IDate(sprintf("%d-01-01", year(date[1]))) + 1)),
                  by = .(source, city, year = year(date))]
am_daily[, `:=`(complete = n_obs >= 0.9 * n_days, index = "24h (calendar day)")]
am_daily[, n_days := NULL]

hourly[, year := as.integer(format(time, "%Y"))]
am_roll <- rbind(
  hourly[, .(am = max(roll6, na.rm = TRUE), date_max = as.IDate(time[which.max(roll6)]), n_obs = sum(!is.na(mm))),
         by = .(city, year)][, index := "6h rolling"],
  hourly[, .(am = max(roll24, na.rm = TRUE), date_max = as.IDate(time[which.max(roll24)]), n_obs = sum(!is.na(mm))),
         by = .(city, year)][, index := "24h rolling"])
am_roll[, `:=`(source = "POWER-hourly", complete = n_obs >= 0.9 * 8760)]

am <- rbind(am_daily, am_roll[, names(am_daily), with = FALSE])
fwrite(am, file.path(PROC, "annual_max.csv"))

cat("Processed rows: daily", nrow(daily), "| hourly", nrow(hourly), "| annual maxima", nrow(am), "\n")
print(am[complete == TRUE, .(years = .N, first = min(year), last = max(year), median_am = median(am)),
         by = .(source, index, city)])
