# 00_config.R — shared settings for the Wadq analysis
# All paths are relative to the analysis/ folder (run scripts with the working
# directory set to analysis/, e.g. Rscript R/run_all.R from inside analysis/).

suppressPackageStartupMessages({
  library(jsonlite); library(data.table)
})

ROOT     <- normalizePath(".", winslash = "/")
RAW      <- file.path(ROOT, "data", "raw")
PROC     <- file.path(ROOT, "data", "processed")
OUT      <- file.path(ROOT, "outputs")
FIG      <- file.path(ROOT, "figures")
for (d in c(RAW, PROC, OUT, FIG)) dir.create(d, showWarnings = FALSE, recursive = TRUE)

SEED <- 20261111L          # fixed seed for every random step

# ---- Cities -----------------------------------------------------------------
# Coordinates: city centres (WGS84). Population: GASTAT Saudi Census 2022
# (22 May 2022), as compiled by citypopulation.de/en/saudiarabia/cities/ .
# Meteostat station IDs (WMO): nearest long-record station for each city.
CITIES <- data.table(
  city     = c("Jeddah", "Makkah", "Riyadh", "Madinah", "Dammam", "Abha"),
  city_ar  = c("جدة", "مكة المكرمة", "الرياض", "المدينة المنورة", "الدمام", "أبها"),
  lat      = c(21.5433, 21.4225, 24.7136, 24.4672, 26.4207, 18.2164),
  lon      = c(39.1728, 39.8262, 46.6753, 39.6111, 50.0888, 42.5053),
  pop2022  = c(3712917, 2385509, 6924566, 1411599, 1386166, 334290),
  station  = c("41024", "41030", "40438", "40430", "40416", "41112"),
  station_name = c("Jeddah KAIA airport", "Makkah", "Riyadh (old airport)",
                   "Madinah", "Dhahran", "Abha")
)
CITIES[, weight := pop2022 / sum(pop2022)]

# ---- Points inside Jeddah for the basis-risk comparison ---------------------
JEDDAH_PTS <- data.table(
  point    = c("North (Obhur)", "Airport (KAIA)", "Centre (Al-Balad)",
               "East (Wadi corridor)", "South-east (Quwaizah)", "South (Al-Khumra)"),
  point_ar = c("الشمال (أبحر)", "المطار", "الوسط (البلد)",
               "الشرق", "الجنوب الشرقي (قويزة)", "الجنوب (الخمرة)"),
  lat      = c(21.72, 21.70, 21.485, 21.53, 21.43, 21.36),
  lon      = c(39.10, 39.18, 39.187, 39.27, 39.27, 39.20)
)

# ---- Documented flood events (station figures as cited) ---------------------
EVENTS <- data.table(
  event_id = c("JED-2009", "JED-2011", "JED-2022", "JED-2025"),
  city     = "Jeddah",
  date     = as.IDate(c("2009-11-25", "2011-01-26", "2022-11-24", "2025-12-09")),
  cited_mm = c(70, NA, 179, 135),     # 2011: no millimetre figure in the page opened
  cited_window = c("4 h (more than 70 mm)", "heaviest downpour in 17 years (no mm figure)", "6 h", "event total"),
  cited_source = c(
    "Wikipedia '2009 Jeddah floods' citing AFP and Saudi Gazette, 26 Nov 2009",
    "Arab News, 26 Jan 2011, https://www.arabnews.com/node/366466",
    "Saudi Gazette, 11 Dec 2025 (main file)",
    "Saudi Gazette, 11 Dec 2025 (main file)")
)

# ---- Product parameters of the design (application form) --------------------
TIERS <- data.table(
  tier   = 1:3,
  label  = c("Water line above the door sill", "Water line above the air intake (about bonnet height)",
             "Full submersion or swept away"),
  label_ar = c("خط الماء فوق عتبة الباب",
               "خط الماء فوق مستوى مدخل الهواء (نحو ارتفاع غطاء المحرك)", "غمر كامل أو انجراف"),
  payout = c(1500, 5000, 10000)
)
MAIN_FILE <- list(
  trigger_rp        = 5,       # threshold = 5-year return level  -> p = 20%
  p_trigger         = 0.20,
  affected_share    = 0.03,
  mean_payout       = 4000,
  target_loss_ratio = 0.55,
  price             = 45,      # price written in the application form; the analysis derives its own (PRICING below)
  pure_premium      = 24,
  platform_fee      = 0.15,
  portfolios        = c(prototype = 5000, sandbox = 10000, y2029 = 250000,
                        y2030 = 500000, maturity = 825000)
)

# ---- Analysis assumptions (labelled «افتراض» in the document) --------------
ASSUME <- list(
  # tier mix chosen so that the mean payout equals the main file's SAR 4,000
  tier_mix          = c(0.50, 0.35, 0.15),
  # affected-share scenarios around the main file's 3%
  share_scen        = c(low = 0.015, base = 0.03, high = 0.06),
  # event-to-event variability of the affected share (coefficient of variation)
  share_cv          = 1.0,
  n_sim             = 100000L,
  city_cap_mult     = 10,     # city annual payout cap = 10 x city gross premium
  sl_attach_lr      = 0.80,   # stop-loss attaches at 80% loss ratio ...
  sl_exit_lr        = 5.00,   # ... and exhausts at 500%
  sl_loading        = 1.5,    # reinsurance price = 1.5 x expected recovery
  coc               = 0.10,   # cost of capital for the capital-loaded price
  price_round       = 5       # the recommended price is the technical price rounded up to the next SAR 5
)
stopifnot(abs(sum(ASSUME$tier_mix * TIERS$payout) - MAIN_FILE$mean_payout) < 1e-9)

# ---- Data windows -----------------------------------------------------------
ERA5_START  <- "1940-01-01"; ERA5_END  <- "2026-11-04"
POWER_START <- "1981-01-01"; POWER_END <- "2025-12-31"
POWERH_YEARS <- 2001:2025
IFS_START   <- "2017-01-01"; IFS_END   <- "2026-11-04"
EVA_YEARS_ERA5  <- 1940:2025
EVA_YEARS_POWER <- 1981:2025

# ---- Settlement index used in every section -----------------------------------
# NASA POWER hourly rainfall, rolling 24 h total, 2001-2025. It is chosen in
# 04_reality_check.R by a stated rule, and thresholds, burn, dependence and the
# engine all rest on it: one index, one period, one threshold per city.
# The daily NASA POWER record 1981-2025 is NOT used for calibration because it
# is not consistent over time (03b_homogeneity.R); it is shown as a caution.
SETTLE <- list(source = "POWER-hourly", index = "24h rolling", years = 2001:2025,
               label = "NASA POWER hourly, rolling 24 h, 2001-2025")
D24 <- "24h (calendar day)"
# Station data: Meteostat years with fewer than this share of days are sparse
# (a few reports a year, some of them repeated coded values) and are not used.
STATION_DENSE <- 0.90

# ---- Recommended price ---------------------------------------------------------
# Derived in 05_portfolio_price.R and saved to outputs/price.json: expected
# claims at the design trigger probability + net cost of stop-loss reinsurance
# + cost of capital, divided by the target loss ratio, rounded up to SAR 5.
get_price <- function() fromJSON(file.path(OUT, "price.json"))$price_recommended

# ---- Census 2022 city table (GASTAT, as compiled by citypopulation.de) --------
CENSUS_URL  <- "https://www.citypopulation.de/en/saudiarabia/cities/"
CENSUS_FILE <- file.path(RAW, "census", "citypopulation_saudiarabia_cities.html")
# Damaged vehicles counted by Civil Defense two weeks after the Jeddah flood of
# 25 Nov 2009 (Al-Eqtisadiah, 10 Dec 2009, https://www.aleqt.com/2009/12/10/article_314149.html)
VEHICLES_COUNTED_2009 <- 8888

# ---- Helpers ----------------------------------------------------------------
save_json <- function(x, f) writeLines(toJSON(x, auto_unbox = TRUE, digits = NA, pretty = TRUE), f, useBytes = TRUE)
fmt <- function(x, d = 0) formatC(x, format = "f", digits = d, big.mark = ",")

# ---- Second-pass settings ----------------------------------------------------
source("R/00b_config2.R", encoding = "UTF-8")
