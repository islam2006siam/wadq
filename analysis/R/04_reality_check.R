# 04_reality_check.R — what each data source records on the documented Jeddah
# flood dates, next to the cited station figures; and the return period of each
# event on the source's OWN record (the quantity a return-period trigger uses).
# Also chooses the settlement index by a stated rule:
#   pick the candidate whose 5-year trigger fires on the most documented events;
#   ties go to the longer record.
# Candidates: ERA5 daily total (record 1940-2025) and NASA POWER rolling 24 h
# total (record 2001-2025; the daily NASA POWER record before 2001 is not
# consistent over time, see 03b_homogeneity.R, so it is not a candidate).
source("R/00_config.R"); source("R/plot_theme.R")
suppressPackageStartupMessages(library(extRemes))

daily  <- fread(file.path(PROC, "daily_all.csv")); daily[, date := as.IDate(date)]
hourly <- fread(file.path(PROC, "hourly_power.csv")); hourly[, time := as.POSIXct(time, tz = "UTC")]
ifs    <- fread(file.path(PROC, "ifs_jeddah_points.csv")); ifs[, date := as.IDate(date)]
am     <- fread(file.path(PROC, "annual_max.csv"))
fits   <- readRDS(file.path(OUT, "gev_fits.rds"))
K_ERA5   <- paste("ERA5", D24, "Jeddah", sep = "|")
K_SETTLE <- paste(SETTLE$source, SETTLE$index, "Jeddah", sep = "|")
K_STN    <- paste("Station", D24, "Jeddah", sep = "|")

rp_of <- function(x, key) {
  F0 <- fits[[key]]; if (is.null(F0) || !is.finite(x)) return(NA_real_)
  p <- F0$par; Fx <- pevd(x, loc = p["loc"], scale = p["scale"], shape = p["shape"], type = "GEV")
  1 / (1 - Fx)
}
read_era5_hourly <- function(id) {
  x <- fromJSON(file.path(RAW, "era5", sprintf("era5_hourly_%s.json", id)))
  d <- data.table(time = as.POSIXct(x$hourly$time, format = "%Y-%m-%dT%H:%M", tz = "UTC"), mm = x$hourly$precipitation)
  d[, `:=`(roll6 = frollsum(mm, 6), roll24 = frollsum(mm, 24))]; d
}

rows <- list()
for (j in seq_len(nrow(EVENTS))) {
  e <- EVENTS[j]; win <- e$date + (-1:1)
  get_d <- function(src) daily[source == src & city == "Jeddah" & date %in% win]
  dayv <- function(d) { v <- d[date == e$date]$mm; if (length(v) == 0) NA_real_ else v }
  era <- get_d("ERA5"); pw <- get_d("POWER"); st <- get_d("Station")
  eh  <- read_era5_hourly(e$event_id)
  ph  <- hourly[city == "Jeddah" & as.IDate(time) %in% win]
  iv  <- ifs[date == e$date]
  add <- function(src, nature, metric, v, key = NA_character_) {
    rows[[length(rows) + 1]] <<- data.table(event_id = e$event_id, date = e$date, cited_mm = e$cited_mm,
      cited_window = e$cited_window, source = src, nature = nature, metric = metric, value_mm = round(v, 1),
      share_of_cited = round(v / e$cited_mm, 3),
      rp_own_record = if (is.na(key)) NA_real_ else round(rp_of(v, key), 1))
  }
  add("ERA5 grid (0.25°)", "modelled", "calendar-day total", dayv(era), K_ERA5)
  add("ERA5 grid (0.25°)", "modelled", "max 24 h rolling", max(eh$roll24, na.rm = TRUE))
  add("ERA5 grid (0.25°)", "modelled", "max 6 h rolling", max(eh$roll6, na.rm = TRUE))
  add("NASA POWER (0.5°)", "modelled", "calendar-day total", dayv(pw))       # no return period: the daily record is not time-consistent
  add("NASA POWER (0.5°)", "modelled", "max 24 h rolling", max(ph$roll24, na.rm = TRUE), K_SETTLE)
  add("NASA POWER (0.5°)", "modelled", "max 6 h rolling", max(ph$roll6, na.rm = TRUE), paste(SETTLE$source, "6h rolling", "Jeddah", sep = "|"))
  add("Station KAIA (Meteostat)", "observed", "calendar-day total", dayv(st), K_STN)
  if (nrow(iv) > 0) {
    add("ECMWF IFS 9 km, city centre", "modelled", "calendar-day total", iv[point == "Centre (Al-Balad)"]$mm)
    add("ECMWF IFS 9 km, wettest of 6 points", "modelled", "calendar-day total", max(iv$mm))
  }
}
rc <- rbindlist(rows)
rc[, triggered_5y := !is.na(rp_own_record) & rp_own_record >= MAIN_FILE$trigger_rp]
fwrite(rc, file.path(OUT, "reality_check.csv"))

# ---- Settlement-index choice --------------------------------------------------
cand <- rbind(rc[source == "ERA5 grid (0.25°)" & metric == "calendar-day total"],
              rc[source == "NASA POWER (0.5°)" & metric == "max 24 h rolling"])
score <- cand[, .(hits = sum(triggered_5y), events = .N, median_share = median(share_of_cited, na.rm = TRUE)), by = .(source, metric)]
score[, record_years := ifelse(grepl("ERA5", source), length(EVA_YEARS_ERA5), length(SETTLE$years))]
setorder(score, -hits, -record_years)
choice <- list(rule = "Most documented events triggered at the 5-year level on own record; ties -> longer record",
               chosen = score$source[1], chosen_metric = score$metric[1],
               chosen_code = ifelse(grepl("ERA5", score$source[1]), "ERA5", "POWER"),
               scores = score)
save_json(choice, file.path(OUT, "index_choice.json"))
# every later script uses SETTLE; stop here if the rule ever picks something else
stopifnot(choice$chosen_code == "POWER", choice$chosen_metric == "max 24 h rolling")

# ---- Figures (Arabic and English) --------------------------------------------------
rlv <- fread(file.path(OUT, "return_levels.csv"))[T == 5 & city == "Jeddah"]
for (LANG in LANGS) {
  # (1) reality check bars: calendar-day totals, like for like
  CITED <- tx("الرقم المعلن", "Cited figure"); STN_L <- tx("محطة المطار", "Airport station")
  lab_src <- c("ERA5 grid (0.25°)" = "ERA5", "NASA POWER (0.5°)" = "NASA POWER", "Station KAIA (Meteostat)" = STN_L,
               "ECMWF IFS 9 km, city centre" = tx("IFS وسط المدينة", "IFS, city centre"),
               "ECMWF IFS 9 km, wettest of 6 points" = tx("IFS أعلى نقطة", "IFS, wettest point"))
  fig <- rc[metric == "calendar-day total"]
  fig[, src := lab_src[source]]
  cited <- unique(rc[, .(event_id, date, cited_mm)])[, src := CITED]
  fig <- rbind(fig[, .(event_id, date, src, value_mm)], cited[, .(event_id, date, src, value_mm = cited_mm)])
  evl <- paste0(tx("جدة، ", ""), date_lab(EVENTS$date))          # four narrow panels: the English label is the date only
  fig[, ev := factor(paste0(tx("جدة، ", ""), date_lab(date)), levels = ord_levels(evl, 4))]
  fig[, kind := ifelse(src == CITED, "cited", ifelse(src == STN_L, "station", "grid"))]
  fig[, src := factor(src, levels = rev(c(CITED, STN_L, "NASA POWER", lab_src[[5]], lab_src[[4]], "ERA5")))]
  p <- ggplot(fig[!is.na(value_mm)], aes(value_mm, src, fill = kind)) +
    geom_col(width = 0.65) +
    geom_text(aes(label = sprintf("%.1f", value_mm)), hjust = -0.15, size = 2.8, family = FONT, colour = COL$ink2) +
    scale_fill_manual(values = c(cited = COL$accent, station = COL$aqua, grid = COL$blue), guide = "none") +
    scale_x_continuous(limits = c(0, 230), expand = expansion(mult = c(0, 0))) +
    facet_wrap(~ev, ncol = 4) +
    labs(title = tx("ما يسجله كل مصدر في أيام السيول الموثقة بجدة", "What each source records on the documented Jeddah flood days"),
         subtitle = tx("مجموع اليوم بالملم. الرقم المعلن: 2009 أكثر من 70 ملم في 4 ساعات، 2011 لا رقم في المصدر، 2022: 179 ملم في 6 ساعات، 2025: 135 ملم",
                       "Daily totals, mm. Cited: 2009 over 70 mm in 4 h; 2011 none; 2022 179 mm in 6 h; 2025 135 mm"),
         x = tx("ملم", "mm"), y = NULL,
         caption = tx("بيانات ERA5 وIFS عبر Open-Meteo وNASA POWER نموذجية، ومحطة مطار جدة عبر Meteostat مرصودة. الأرقام المعلنة من المصادر الصحفية في قائمة المراجع",
                      "ERA5, IFS (Open-Meteo), NASA POWER: modelled. Airport station (Meteostat): observed. Cited figures: press sources")) +
    theme_wadq(9)
  save_fig(p, "fig_reality_check", 17.5, 8.5)

  # (2) Jeddah annual maxima over time with the documented floods
  # (Arabic labels start with an Arabic word so that the whole label is laid out right-to-left)
  L_PW <- tx("مؤشر NASA POWER (24 ساعة)، منذ 2001", "NASA POWER index (24 h), from 2001"); L_ER <- tx("مجموع اليوم في ERA5، منذ 1940", "ERA5 daily total, from 1940")
  L_ST <- tx("محطة المطار (سنوات مكتملة)", "Airport station (complete years)")
  ser <- rbind(
    am[source == "ERA5" & city == "Jeddah" & index == D24 & year %in% EVA_YEARS_ERA5, .(year, am, s = L_ER)],
    am[source == SETTLE$source & city == "Jeddah" & index == SETTLE$index & year %in% SETTLE$years, .(year, am, s = L_PW)],
    am[source == "Station" & city == "Jeddah" & complete == TRUE & year <= 2025, .(year, am, s = L_ST)])
  thr <- rbind(rlv[source == "ERA5" & index == D24, .(est, s = L_ER, x0 = 1940, x1 = 2025)],
               rlv[source == SETTLE$source & index == SETTLE$index, .(est, s = L_PW, x0 = min(SETTLE$years), x1 = 2025)])
  fl <- rc[source == "NASA POWER (0.5°)" & metric == "max 24 h rolling", .(year = year(date), am = value_mm, lab = as.character(year(date)))]
  ser[, s := factor(s, levels = c(L_PW, L_ER, L_ST))]; thr[, s := factor(s, levels = levels(ser$s))]
  p2 <- ggplot(ser, aes(year, am, colour = s)) +
    geom_segment(data = thr, aes(x = x0, xend = x1, y = est, yend = est, colour = s), linetype = "22", linewidth = 0.4, show.legend = FALSE) +
    geom_line(data = ser[s != L_ST], linewidth = 0.45) + geom_point(size = 1.1) +
    geom_point(data = fl, aes(year, am), inherit.aes = FALSE, shape = 21, size = 4, stroke = 0.9, colour = COL$accent) +
    geom_text(data = fl, aes(year, am, label = lab), inherit.aes = FALSE, vjust = -1.2, size = 3, family = FONT, colour = COL$ink) +
    scale_colour_manual(values = setNames(c(COL$blue, COL$muted, COL$aqua), levels(ser$s))) +
    scale_x_continuous(breaks = seq(1940, 2025, 10)) +
    scale_y_continuous(expand = expansion(mult = c(0.02, 0.15))) +
    labs(title = tx("أعلى هطول في كل سنة بجدة، مع السيول الموثقة", "Highest rainfall of each year in Jeddah, with the documented floods"),
         subtitle = tx("الدوائر: مؤشر NASA POWER (مجموع 24 ساعة متحرك) في سيول 2009 و2011 و2022 و2025. الخطوط المتقطعة: عتبة 5 سنوات لكل مصدر",
                       "Circles: the NASA POWER index in the floods of 2009, 2011, 2022 and 2025. Dashed: 5-year thresholds"),
         x = NULL, y = tx("ملم", "mm"),
         caption = tx("بيانات ERA5 وNASA POWER نموذجية (إعادة تحليل)، وبيانات المحطة مرصودة عبر Meteostat وتظهر نقاطاً للسنوات المكتملة فقط",
                      "ERA5 and NASA POWER are modelled data (reanalysis); station data are observed (via Meteostat) and shown for complete years only")) +
    theme_wadq(9)
  save_fig(p2, "fig_jeddah_annual_max", 17, 9)
}
LANG <- "ar"

print(rc[, .(event_id, source, metric, value_mm, share_of_cited, rp_own_record, triggered_5y)])
print(score)
