# 01_download.R — download raw rainfall data from free public sources.
# Every file is saved unmodified under data/raw/<source>/ and logged in
# data/raw/MANIFEST.csv with its URL, UTC download time, size and SHA-256.
# Re-running skips files that already exist unless REFRESH=TRUE.
#
# Sources
#  1. Open-Meteo Historical Weather API (ERA5 reanalysis, 0.25 deg, 1940-)
#     https://archive-api.open-meteo.com/v1/archive   (docs: open-meteo.com/en/docs/historical-weather-api)
#  2. Open-Meteo, model ecmwf_ifs (9 km, 2017-) for points inside Jeddah
#  3. NASA POWER daily and hourly API, PRECTOTCORR (MERRA-2 corrected, 0.5 x 0.625 deg)
#     https://power.larc.nasa.gov/api/temporal/{daily,hourly}/point
#  4. Meteostat bulk station data (daily), https://bulk.meteostat.net/v2/daily/<id>.csv.gz

source("R/00_config.R")
suppressPackageStartupMessages(library(httr))

REFRESH  <- isTRUE(as.logical(Sys.getenv("REFRESH", "FALSE")))
MANIFEST <- file.path(RAW, "MANIFEST.csv")
UA       <- user_agent("wadq-hackathon-analysis (R httr; non-commercial research)")

log_file <- function(f, src, url) {
  row <- data.table(file = sub(paste0(ROOT, "/"), "", f), source = src, url = url,
                    downloaded_utc = format(Sys.time(), tz = "UTC", "%Y-%m-%dT%H:%M:%SZ"),
                    bytes = file.size(f), sha256 = digest::digest(file = f, algo = "sha256"))
  old <- if (file.exists(MANIFEST)) fread(MANIFEST, colClasses = "character") else NULL
  if (!is.null(old)) old <- old[file != row$file]
  fwrite(rbind(old, row[, lapply(.SD, as.character)]), MANIFEST)
}

fetch <- function(url, f, src, tries = 5) {
  if (file.exists(f) && !REFRESH) return(invisible(f))
  for (i in seq_len(tries)) {
    r <- try(GET(url, UA, timeout(300)), silent = TRUE)
    if (!inherits(r, "try-error") && status_code(r) == 200) {
      writeBin(content(r, "raw"), f); log_file(f, src, url); Sys.sleep(1); return(invisible(f))
    }
    msg <- if (inherits(r, "try-error")) as.character(r) else paste(status_code(r), substr(content(r, "text", encoding = "UTF-8"), 1, 200))
    message(sprintf("  retry %d/%d for %s : %s", i, tries, basename(f), msg))
    Sys.sleep(10 * i)
  }
  stop("Download failed after retries: ", url)
}

om_url <- function(lat, lon, start, end, var, model, step = "daily") {
  sprintf(paste0("https://archive-api.open-meteo.com/v1/archive?latitude=%s&longitude=%s",
                 "&start_date=%s&end_date=%s&%s=%s&models=%s&timezone=Asia%%2FRiyadh"),
          lat, lon, start, end, step, var, model)
}

# ---- 1. ERA5 daily, 1940 -> latest, six cities --------------------------------
message("ERA5 daily ...")
for (i in seq_len(nrow(CITIES))) {
  c <- CITIES[i]
  fetch(om_url(c$lat, c$lon, ERA5_START, ERA5_END, "precipitation_sum", "era5"),
        file.path(RAW, "era5", sprintf("era5_daily_%s.json", c$city)), "Open-Meteo ERA5 daily")
}
# ERA5 hourly around each documented Jeddah event (event day +/- 2 days)
for (j in seq_len(nrow(EVENTS))) {
  e <- EVENTS[j]; c <- CITIES[city == e$city]
  fetch(om_url(c$lat, c$lon, as.character(e$date - 2), as.character(e$date + 2), "precipitation", "era5", "hourly"),
        file.path(RAW, "era5", sprintf("era5_hourly_%s.json", e$event_id)), "Open-Meteo ERA5 hourly")
}

# ---- 2. ECMWF IFS 9 km, points inside Jeddah ---------------------------------
message("ECMWF IFS points in Jeddah ...")
for (k in seq_len(nrow(JEDDAH_PTS))) {
  p <- JEDDAH_PTS[k]; tag <- gsub("[^A-Za-z]", "", p$point)
  fetch(om_url(p$lat, p$lon, IFS_START, IFS_END, "precipitation_sum", "ecmwf_ifs"),
        file.path(RAW, "ifs", sprintf("ifs_daily_%s.json", tag)), "Open-Meteo ECMWF IFS daily")
  fetch(om_url(p$lat, p$lon, ERA5_START, ERA5_END, "precipitation_sum", "era5"),
        file.path(RAW, "era5", sprintf("era5_daily_JEDpt_%s.json", tag)), "Open-Meteo ERA5 daily")
}

# ---- 3. NASA POWER daily 1981-2025 and hourly 2001-2025 ----------------------
pw_url <- function(lat, lon, start, end, step = "daily") {
  sprintf(paste0("https://power.larc.nasa.gov/api/temporal/%s/point?parameters=PRECTOTCORR",
                 "&community=AG&longitude=%s&latitude=%s&start=%s&end=%s&format=JSON&time-standard=LST"),
          step, lon, lat, gsub("-", "", start), gsub("-", "", end))
}
message("NASA POWER daily ...")
for (i in seq_len(nrow(CITIES))) {
  c <- CITIES[i]
  fetch(pw_url(c$lat, c$lon, POWER_START, POWER_END),
        file.path(RAW, "power_daily", sprintf("power_daily_%s.json", c$city)), "NASA POWER daily")
}
message("NASA POWER hourly (one file per city-year) ...")
for (i in seq_len(nrow(CITIES))) for (y in POWERH_YEARS) {
  c <- CITIES[i]
  fetch(pw_url(c$lat, c$lon, sprintf("%d-01-01", y), sprintf("%d-12-31", y), "hourly"),
        file.path(RAW, "power_hourly", sprintf("power_hourly_%s_%d.json", c$city, y)), "NASA POWER hourly")
}

# ---- 4. Meteostat station daily ----------------------------------------------
message("Meteostat stations ...")
for (i in seq_len(nrow(CITIES))) {
  s <- CITIES$station[i]
  fetch(sprintf("https://bulk.meteostat.net/v2/daily/%s.csv.gz", s),
        file.path(RAW, "meteostat", sprintf("meteostat_daily_%s.csv.gz", s)), "Meteostat bulk daily")
}

# ---- 5. Census 2022 city populations (page saved as downloaded) ---------------
message("Census city table ...")
dir.create(dirname(CENSUS_FILE), showWarnings = FALSE, recursive = TRUE)
fetch(CENSUS_URL, CENSUS_FILE, "citypopulation.de (GASTAT census 2022)")
message("Downloads complete. Manifest: ", MANIFEST)
