# 01b_download2.R — downloads added in the second pass. Same conventions as
# 01_download.R: every file is saved unmodified under data/raw/<source>/ and
# logged in data/raw/MANIFEST.csv; existing files are reused unless REFRESH=TRUE.
#  6. NOAA Global Summary of the Day (GSOD), station daily, public domain
#     https://www.ncei.noaa.gov/data/global-summary-of-the-day/access/<year>/<id>.csv
#  7. CHIRPS v2.0 daily rainfall (0.05 degree; Climate Hazards Center, public
#     domain) through the SERVIR ClimateSERV API, as point time series
#  8. Elevation: Copernicus DEM GLO-90 through the Open-Meteo elevation API
source("R/00_config.R")
suppressPackageStartupMessages(library(httr))

REFRESH  <- isTRUE(as.logical(Sys.getenv("REFRESH", "FALSE")))
MANIFEST <- file.path(RAW, "MANIFEST.csv")
UA       <- user_agent("wadq-hackathon-analysis (R httr; non-commercial research)")
log_file <- function(f, src, url) {
  row <- data.table(file = sub(paste0(ROOT, "/"), "", f), source = src, url = url,
                    downloaded_utc = format(Sys.time(), tz = "UTC", "%Y-%m-%dT%H:%M:%SZ"),
                    bytes = file.size(f), sha256 = digest::digest(file = f, algo = "sha256"))
  for (k in 1:20) {                                   # retried: several sessions may share a first download
    ok <- try({
      old <- if (file.exists(MANIFEST)) fread(MANIFEST, colClasses = "character") else NULL
      if (!is.null(old)) old <- old[file != row$file]
      fwrite(rbind(old, row[, lapply(.SD, as.character)]), MANIFEST)
    }, silent = TRUE)
    if (!inherits(ok, "try-error")) break
    Sys.sleep(runif(1, 0.5, 2))
  }
}
get_retry <- function(u, tries = 5, to = 120) {
  for (i in seq_len(tries)) {
    r <- try(GET(u, UA, timeout(to)), silent = TRUE)
    if (!inherits(r, "try-error") && status_code(r) %in% c(200, 404)) return(r)
    Sys.sleep(5 * i)
  }
  stop("Download failed after retries: ", u)
}

# ---- 6. NOAA GSOD station daily, one file per station-year ---------------------
message("NOAA GSOD stations ...")
dir.create(file.path(RAW, "gsod"), showWarnings = FALSE)
for (i in seq_len(nrow(GSOD))) for (y in GSOD_YEARS) {
  f <- file.path(RAW, "gsod", sprintf("gsod_%s_%d.csv", GSOD$usaf[i], y))
  if (file.exists(f) && !REFRESH) next
  u <- sprintf("https://www.ncei.noaa.gov/data/global-summary-of-the-day/access/%d/%s099999.csv", y, GSOD$usaf[i])
  r <- get_retry(u)
  if (status_code(r) == 404) next                    # the station did not report that year
  writeBin(content(r, "raw"), f); log_file(f, "NOAA GSOD daily", u)
}

# ---- 7. CHIRPS v2.0 daily via the ClimateSERV API ------------------------------
# The API allows at most 20 years per request, so each point is fetched in two
# parts and saved as one file.
CS <- "https://climateserv.servirglobal.net/api/"
cs_json <- function(u, to = 120) fromJSON(content(get_retry(u, to = to), "text", encoding = "UTF-8"))
chirps_part <- function(lon, lat, a, b) {
  g <- URLencode(sprintf('{"type":"Point","coordinates":[%s,%s]}', lon, lat), reserved = TRUE)
  u <- sprintf("%ssubmitDataRequest/?datatype=0&begintime=%s&endtime=%s&intervaltype=0&operationtype=5&dateType_Category=default&isZip_CurrentDataType=false&geometry=%s", CS, a, b, g)
  id <- cs_json(u)[1]
  if (!grepl("^[0-9a-f-]{36}$", id)) stop("ClimateSERV submit failed: ", id)
  for (k in 1:400) {
    p <- as.numeric(cs_json(paste0(CS, "getDataRequestProgress/?id=", id))[1])
    if (is.finite(p) && p >= 100) break
    if (is.finite(p) && p < 0) stop("ClimateSERV job failed: ", id)
    Sys.sleep(3)
  }
  d <- cs_json(paste0(CS, "getDataFromRequest/?id=", id), to = 300)$data
  list(url = u, d = data.table(date = sprintf("%04d-%02d-%02d", d$year, d$month, d$day), mm = d$value$avg))
}
chirps_point <- function(lon, lat, f) {
  if (file.exists(f) && !REFRESH) return(invisible(f))
  y0 <- min(CHIRPS_YEARS); y1 <- max(CHIRPS_YEARS); ym <- y0 + 12
  a <- chirps_part(lon, lat, sprintf("01/01/%d", y0), sprintf("12/31/%d", ym))
  b <- chirps_part(lon, lat, sprintf("01/01/%d", ym + 1), sprintf("12/31/%d", y1))
  d <- rbind(a$d, b$d)
  stopifnot(nrow(d) > 9000, !anyDuplicated(d$date))
  fwrite(d, f); log_file(f, "CHIRPS v2.0 daily via ClimateSERV", a$url); invisible(f)
}
message("CHIRPS daily: six cities and the Jeddah grid (about one minute per point on first download) ...")
dir.create(file.path(RAW, "chirps"), showWarnings = FALSE)
PTS <- rbind(CITIES[, .(lon, lat, f = sprintf("chirps_city_%s.csv", city))],
             JED_GRID[, .(lon, lat, f = sprintf("chirps_jed_%.3f_%.3f.csv", lat, lon))])
# optional split so that several R sessions can share a first download: CHIRPS_PART=k/n
part <- as.integer(strsplit(Sys.getenv("CHIRPS_PART", "1/1"), "/")[[1]])
for (i in seq_len(nrow(PTS))) if ((i - 1) %% part[2] == part[1] - 1)
  chirps_point(PTS$lon[i], PTS$lat[i], file.path(RAW, "chirps", PTS$f[i]))

# ---- 8. Elevation ---------------------------------------------------------------
elev_fetch <- function(d, f) {
  if (file.exists(f) && !REFRESH) return(invisible(f))
  u <- sprintf("https://api.open-meteo.com/v1/elevation?latitude=%s&longitude=%s", paste(d$lat, collapse = ","), paste(d$lon, collapse = ","))
  r <- get_retry(u); stopifnot(status_code(r) == 200)
  writeBin(content(r, "raw"), f); log_file(f, "Open-Meteo elevation API (Copernicus DEM GLO-90)", u); Sys.sleep(1)
}
dir.create(file.path(RAW, "elevation"), showWarnings = FALSE)
elev_fetch(JED_DISTRICTS, file.path(RAW, "elevation", "elevation_jeddah_districts.json"))
elev_fetch(JED_GRID, file.path(RAW, "elevation", "elevation_jeddah_grid.json"))
# a 5 x 5 neighbourhood (about 500 m spacing, 2 km across) around each district
# centre: how low the district sits in its local terrain
NB <- JED_DISTRICTS[, CJ(dlat = seq(-0.01, 0.01, 0.005), dlon = seq(-0.01, 0.01, 0.005)), by = district]
NB <- merge(NB, JED_DISTRICTS[, .(district, lat0 = lat, lon0 = lon)], by = "district")
NB[, `:=`(lat = round(lat0 + dlat, 4), lon = round(lon0 + dlon, 4))]
setorder(NB, district, dlat, dlon)
NB[, chunk := (seq_len(.N) - 1) %/% 100 + 1]
fwrite(NB[, .(district, lat, lon, chunk)], file.path(RAW, "elevation", "elevation_jeddah_nb_points.csv"))
for (k in unique(NB$chunk)) elev_fetch(NB[chunk == k], file.path(RAW, "elevation", sprintf("elevation_jeddah_nb_%d.json", k)))
# every saved CHIRPS file must be in the manifest (a shared first download can drop a row)
man <- fread(MANIFEST, colClasses = "character")
for (i in seq_len(nrow(PTS))) {
  f <- file.path(RAW, "chirps", PTS$f[i])
  if (file.exists(f) && !sub(paste0(ROOT, "/"), "", f) %in% man$file)
    log_file(f, "CHIRPS v2.0 daily via ClimateSERV", sprintf("%ssubmitDataRequest/ (CHIRPS daily, point %s,%s)", CS, PTS$lon[i], PTS$lat[i]))
}
message("Second-pass downloads complete.")
