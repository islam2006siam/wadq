# 00b_config2.R — settings added in the second pass (index comparison, the rule
# for index misses, district work). Sourced at the end of 00_config.R.

# ---- Wider independent reference: NOAA GSOD stations (public domain) ----------
# One long-record airport station per city. Riyadh uses King Khaled International
# (40437): the old-airport station (40438) has long gaps after 2011. Makkah's
# station reports to mid-2018 only.
GSOD <- data.table(city = CITIES$city,
                   usaf = c("41024", "41030", "40437", "40430", "40416", "41112"),
                   gsod_name = c("King Abdulaziz Intl (Jeddah)", "Makkah", "King Khaled Intl (Riyadh)",
                                 "Prince Mohammad bin Abdulaziz (Madinah)", "King Abdulaziz AB (Dhahran)", "Abha"))
GSOD_YEARS <- 2001:2025
REF <- list(heavy_mm = 25,      # a heavy station day (same level as the first pass)
            dry_mm   = 5,       # station "dry" when its wettest day within +/- 1 day is below this
            decluster_days = 3, # heavy days closer than this are one station event
            win_station = 1,    # an index trigger within +/- 1 day of a station event is a hit
            win_doc = 2)        # documented floods: +/- 2 days (press dates are less exact)

# ---- Documented floods, all six cities (press and published sources) ----------
# Each row is a flood reported in the city itself. `ref` is the reference key in
# docx_build/wadq_numbers.py. Dates are the day of the main rainfall as reported.
DOC_EVENTS <- data.table(
  city = c(rep("Jeddah", 6), rep("Makkah", 3), rep("Riyadh", 2), rep("Madinah", 3), rep("Dammam", 2), rep("Abha", 2)),
  date = as.IDate(c("2009-11-25", "2011-01-26", "2015-11-17", "2017-11-21", "2022-11-24", "2025-12-09",
                    "2022-12-23", "2023-08-22", "2025-01-06",
                    "2010-05-03", "2013-11-16",
                    "2005-01-22", "2019-01-28", "2024-04-29",
                    "2017-02-17", "2024-04-16",
                    "2016-04-13", "2017-02-14")),
  ref  = c("wiki_2009", "an_2011", "aj_2015", "aj_2017", "sg_rain", "sg_rain",
           "w_mak2022", "aj_mak2023", "gt_2025",
           "smj_2010", "aj_2013",
           "an_mad2005", "aj_2019", "tn_2024",
           "pen_2017", "gn_2024",
           "aj_2016", "w_2017"))
DOC_EVENTS[, doc_id := sprintf("%s-%s", toupper(substr(city, 1, 3)), format(date, "%Y%m"))]

# ---- CHIRPS v2.0 (0.05 degree daily, satellite + gauges; public domain) --------
# Second, independent rainfall source for the index comparison (daily totals
# only), and the fine grid for the Jeddah district-threshold map.
CHIRPS_YEARS <- 2001:2025
JED_GRID <- CJ(lat = seq(21.325, 21.825, by = 0.05), lon = seq(39.125, 39.325, by = 0.05))   # CHIRPS cell centres over Jeddah

# ---- Jeddah districts: approximate centres (assumption) ------------------------
# flood09 / flood11: district named among the areas flooded in the documented
# floods of 2009 (south and east: the outlets of wadi Qus and wadi Ghulail, the
# university area) and 2011 (the Umm Al-Khair dam area and the centre). The
# flags are assumptions drawn from published accounts, to be replaced by the
# flood maps of the Jeddah municipality.
JED_DISTRICTS <- data.table(
  district = c("Obhur North", "Al-Hamdaniyah", "Al-Shati", "Al-Naeem", "Al-Salamah", "Al-Rawdah", "Al-Safa", "Al-Marwah",
               "Al-Nakheel", "Al-Samer", "Al-Ajwad", "Al-Rehab", "Bani Malik", "Al-Sharafiyah", "Al-Balad", "Al-Nasim",
               "Al-Jamiah", "Ghulail", "Al-Mahjar", "Quwaizah", "Kilo 14", "Al-Harazat", "Prince Fawaz", "Al-Sanabel", "Al-Khumrah"),
  district_ar = c("أبحر الشمالية", "الحمدانية", "الشاطئ", "النعيم", "السلامة", "الروضة", "الصفا", "المروة",
                  "النخيل", "السامر", "الأجواد", "الرحاب", "بني مالك", "الشرفية", "البلد", "النسيم",
                  "الجامعة", "غليل", "المحجر", "قويزة", "كيلو 14", "الحرازات", "الأمير فواز", "السنابل", "الخمرة"),
  lat = c(21.78, 21.76, 21.60, 21.63, 21.59, 21.57, 21.585, 21.62,
          21.632, 21.60, 21.61, 21.55, 21.535, 21.52, 21.485, 21.511,
          21.49, 21.45, 21.43, 21.45, 21.45, 21.47, 21.424, 21.39, 21.36),
  lon = c(39.10, 39.20, 39.11, 39.15, 39.15, 39.15, 39.21, 39.20,
          39.216, 39.24, 39.27, 39.22, 39.21, 39.19, 39.187, 39.234,
          39.25, 39.21, 39.22, 39.28, 39.31, 39.33, 39.285, 39.27, 39.22),
  flood09 = c(FALSE, FALSE, FALSE, FALSE, FALSE, FALSE, FALSE, FALSE,  FALSE, FALSE, FALSE, FALSE, FALSE, FALSE, FALSE, TRUE,  TRUE, TRUE, TRUE, TRUE, TRUE, TRUE, TRUE, TRUE, FALSE),
  flood11 = c(FALSE, FALSE, FALSE, FALSE, FALSE, FALSE, FALSE, FALSE,  TRUE, TRUE, TRUE, TRUE, TRUE, TRUE, FALSE, FALSE,  FALSE, FALSE, FALSE, FALSE, FALSE, FALSE, FALSE, FALSE, FALSE))
stopifnot(nrow(JED_DISTRICTS) == 25, !anyDuplicated(JED_DISTRICTS$district))

# ---- Platform economics (every cost figure is an assumption) --------------------
# Revenue is the platform fee on premium (MAIN_FILE$platform_fee). Costs: a fixed
# annual cost that grows with the stage, a cost per policy in force (identity and
# vehicle checks, messages, cloud), and a cost per paid claim (photo checks,
# payment, human review of a sample).
PLATFORM <- list(
  stages      = c("sandbox", "y2029", "y2030", "maturity"),
  fixed_cost  = c(sandbox = 2.4e6, y2029 = 3.6e6, y2030 = 4.5e6, maturity = 5.5e6),   # SAR a year: team, cloud and data, compliance and audit
  var_per_policy = 1.5,       # SAR per policy a year
  var_per_claim  = 10,        # SAR per paid claim
  fixed_low  = 0.75, fixed_high = 1.25)                                                 # sensitivity on the fixed cost

# ---- District pricing for Jeddah (every relativity is an assumption) -------------
DISTRICT <- list(
  rel_flood_history = 2.0,    # district named among the flooded areas of 2009 or 2011
  rel_low  = 1.3,             # centre at least 1 m below the mean of its 2 km surroundings
  rel_high = 0.7,             # centre at least 3 m above the mean of its 2 km surroundings
  low_m = -1, high_m = 3,
  rel_cap = c(0.6, 2.5))      # floor and ceiling on the price relativity

# ---- Rule for index misses and the price basis (second pass) ---------------------
ASSUME$near_from <- 0.80          # near-miss band starts at 80% of the threshold ...
ASSUME$near_pay  <- 0.50          # ... and pays half the tier amount
# Which option of 05_portfolio_price.R sets the recommended price:
#   "B_index"  5-year GEV thresholds, index only, priced at the observed frequency
#   "A_index"  thresholds raised to a 20% historical frequency
#   "B_station" / "A_station" / "B_station_near" / "B_near": with the miss-rule routes
ASSUME$price_option <- "B_index"
