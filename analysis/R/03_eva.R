# 03_eva.R — extreme value analysis of annual maximum rainfall per city.
#  * GEV by maximum likelihood (extRemes::fevd) for each source/index/city
#  * return levels for 2/5/10/25/50/100 years with 95% delta-method intervals
#  * likelihood-ratio test for a linear trend in the GEV location
#  * peaks-over-threshold (GP) cross-check of the 5- and 25-year levels
#  * parametric bootstrap: true annual trigger probability of a threshold set
#    at the estimated 5-year level (parameter uncertainty in the trigger)
#  * diagnostic plots (return-level and QQ)
# The settlement index (SETTLE in 00_config.R: NASA POWER hourly, rolling 24 h,
# 2001-2025) is the one used for triggers and pricing. ERA5 and the daily
# NASA POWER record are fitted too, for comparison only.
source("R/00_config.R"); source("R/plot_theme.R")
suppressPackageStartupMessages(library(extRemes))
set.seed(SEED)

am     <- fread(file.path(PROC, "annual_max.csv"))
daily  <- fread(file.path(PROC, "daily_all.csv")); daily[, date := as.IDate(date)]
hourly <- fread(file.path(PROC, "hourly_power.csv")); hourly[, time := as.POSIXct(time, tz = "UTC")]
RP     <- c(2, 5, 10, 25, 50, 100)

SETS <- data.table(
  source = c("ERA5", "POWER", "POWER-hourly", "POWER-hourly", "Station"),
  index  = c(D24, D24, "24h rolling", "6h rolling", D24),
  y0 = c(1940, 1981, 2001, 2001, 1940), y1 = c(2025, 2025, 2025, 2025, 2025))
# sets that get the POT check, the bootstrap and the diagnostic figures
MAIN <- data.table(tag = c("SETTLE", "ERA5", "POWER"),
                   source = c(SETTLE$source, "ERA5", "POWER"), index = c(SETTLE$index, D24, D24),
                   y0 = c(min(SETTLE$years), 1940, 1981), y1 = 2025,
                   dataset = c("NASA POWER بالساعة (MERRA-2)، مجموع 24 ساعة متحرك", "ERA5 (Open-Meteo)، مجموع اليوم", "NASA POWER اليومي (MERRA-2)"),
                   dataset_en = c("NASA POWER hourly (MERRA-2), rolling 24-hour total", "ERA5 (Open-Meteo), daily total", "NASA POWER daily (MERRA-2)"))

fit_gev <- function(x) {
  f <- try(fevd(x, type = "GEV", method = "MLE"), silent = TRUE)
  ok <- !inherits(f, "try-error") && is.finite(f$results$value) && all(is.finite(f$results$par))
  if (ok) {
    se <- try(sqrt(diag(parcov.fevd(f))), silent = TRUE)
    if (inherits(se, "try-error") || any(!is.finite(se))) ok <- FALSE
  }
  if (!ok) f <- fevd(x, type = "GEV", method = "Lmoments")
  f
}
safe_ci <- function(f, T) {
  if (f$method != "MLE") return(NULL)
  r <- try(suppressWarnings(ci(f, alpha = 0.05, return.period = T, method = "normal")), silent = TRUE)
  if (inherits(r, "try-error") || any(!is.finite(r[, 2]))) NULL else r
}
gev_par <- function(f) { p <- distill(f)[c("location", "scale", "shape")]; setNames(as.numeric(p), c("loc", "scale", "shape")) }
q_gev <- function(T, p) qevd(1 - 1 / T, loc = p["loc"], scale = p["scale"], shape = p["shape"], type = "GEV")
p_gev <- function(x, p) pevd(x, loc = p["loc"], scale = p["scale"], shape = p["shape"], type = "GEV")
fkey  <- function(src, idx, cn) paste(src, idx, cn, sep = "|")

params <- list(); rls <- list(); trends <- list(); fits <- list()
for (s in seq_len(nrow(SETS))) for (cn in CITIES$city) {
  S <- SETS[s]
  d <- am[source == S$source & index == S$index & city == cn & complete == TRUE & year >= S$y0 & year <= S$y1]
  if (nrow(d) < 15) next
  f <- fit_gev(d$am); p <- gev_par(f)
  key <- fkey(S$source, S$index, cn); fits[[key]] <- list(fit = f, par = p, data = d)
  ci_m <- safe_ci(f, RP)
  est  <- q_gev(RP, p)
  rls[[key]] <- data.table(source = S$source, index = S$index, city = cn, T = RP, est = est,
                           lower = if (is.null(ci_m)) NA_real_ else pmax(0, ci_m[, 1]),
                           upper = if (is.null(ci_m)) NA_real_ else ci_m[, 3])
  params[[key]] <- data.table(source = S$source, index = S$index, city = cn, n_years = nrow(d),
                              first = min(d$year), last = max(d$year), method = f$method,
                              loc = p["loc"], scale = p["scale"], shape = p["shape"],
                              max_am = max(d$am), year_max = d$year[which.max(d$am)])
  # trend in location (MLE fits with at least 25 years)
  if (f$method == "MLE" && nrow(d) >= 25) {
    dd <- data.frame(x = d$am, t = (d$year - mean(d$year)) / 10)
    f1 <- try(fevd(x, data = dd, location.fun = ~t, type = "GEV", method = "MLE"), silent = TRUE)
    if (!inherits(f1, "try-error")) {
      lr <- try(lr.test(f, f1), silent = TRUE)
      # annual probability in 2026 of exceeding the STATIONARY 5-year level,
      # if the fitted location trend continues (non-stationarity check)
      b <- f1$results$par; t26 <- (2026 - mean(d$year)) / 10
      p26 <- 1 - pevd(q_gev(5, p), loc = b["mu0"] + b["mu1"] * t26, scale = b["scale"], shape = b["shape"], type = "GEV")
      trends[[key]] <- data.table(source = S$source, index = S$index, city = cn, n_years = nrow(d),
                                  trend_mm_per_decade = unname(b["mu1"]),
                                  p_value = if (inherits(lr, "try-error")) NA_real_ else unname(lr$p.value),
                                  p_trigger_2026_if_trend = unname(p26))
    }
  }
}
params <- rbindlist(params); rls <- rbindlist(rls); trends <- rbindlist(trends)
fwrite(params, file.path(OUT, "gev_params.csv")); fwrite(rls, file.path(OUT, "return_levels.csv"))
fwrite(trends, file.path(OUT, "trend_tests.csv"))
saveRDS(fits, file.path(OUT, "gev_fits.rds"))

# ---- POT cross-check ------------------------------------------------------------
# Daily series for ERA5 and the daily NASA POWER record. For the settlement
# index the daily series is the highest rolling 24 h total reached on each day.
# Threshold: a high quantile of the series; exceedances closer than 4 days are
# one cluster and only the cluster maximum is kept.
day_series <- function(M, cn) {
  if (M$tag == "SETTLE") {
    h <- hourly[city == cn & !is.na(roll24)]
    h[, .(mm = max(roll24)), by = .(date = as.IDate(time))][year(date) >= M$y0 & year(date) <= M$y1][order(date)]
  } else daily[source == M$source & city == cn & year(date) >= M$y0 & year(date) <= M$y1, .(date, mm)][order(date)]
}
pot <- list()
for (i in seq_len(nrow(MAIN))) for (cn in CITIES$city) {
  M <- MAIN[i]; x <- day_series(M, cn); nyr <- M$y1 - M$y0 + 1
  # about 3 exceedance days a year for daily totals; 5 for the rolling index,
  # where one storm usually sits above the threshold on two successive days
  u <- as.numeric(quantile(x$mm, 1 - ifelse(M$tag == "SETTLE", 5, 3) / 365.25, na.rm = TRUE))
  exc <- which(x$mm > u)
  if (length(exc) < 30) next
  cl <- cumsum(c(1, diff(as.integer(x$date[exc])) > 3))
  cmax <- tapply(x$mm[exc], cl, max)
  lam <- length(cmax) / nyr
  g <- try(fevd(as.numeric(cmax), threshold = u, type = "GP", method = "MLE"), silent = TRUE)
  if (inherits(g, "try-error")) next
  sc <- g$results$par["scale"]; sh <- g$results$par["shape"]
  rl <- function(T) { k <- lam / (-log(1 - 1 / T)); if (abs(sh) < 1e-6) u + sc * log(k) else u + sc / sh * (k^sh - 1) }
  gp <- fits[[fkey(M$source, M$index, cn)]]$par
  pot[[paste(M$tag, cn)]] <- data.table(set = M$tag, source = M$source, index = M$index, city = cn, threshold_mm = u,
                                        clusters = length(cmax), clusters_per_year = lam, gp_scale = sc, gp_shape = sh,
                                        rl5_pot = rl(5), rl5_gev = q_gev(5, gp), rl25_pot = rl(25), rl25_gev = q_gev(25, gp))
}
pot <- rbindlist(pot)
fwrite(pot, file.path(OUT, "pot_check.csv"))

# ---- Trigger-probability uncertainty (parametric bootstrap) --------------------
# A threshold estimated from n years is itself uncertain. Simulate n-year samples
# from the fitted GEV, re-estimate the 5-year level each time, and record the
# TRUE annual probability of exceeding that re-estimated threshold.
B <- 500
boot <- list()
for (i in seq_len(nrow(MAIN))) for (cn in CITIES$city) {
  M <- MAIN[i]; F0 <- fits[[fkey(M$source, M$index, cn)]]; p0 <- F0$par; n <- nrow(F0$data)
  pr <- replicate(B, {
    xs <- revd(n, loc = p0["loc"], scale = p0["scale"], shape = p0["shape"], type = "GEV")
    fb <- try(fevd(xs, type = "GEV", method = "MLE"), silent = TRUE)
    if (inherits(fb, "try-error")) return(NA_real_)
    pb <- gev_par(fb); thr <- q_gev(5, pb)
    1 - p_gev(thr, p0)
  })
  boot[[paste(M$tag, cn)]] <- data.table(set = M$tag, source = M$source, index = M$index, city = cn, n_years = n, B_ok = sum(is.finite(pr)),
                                         p_q05 = quantile(pr, .05, na.rm = TRUE), p_median = median(pr, na.rm = TRUE),
                                         p_q95 = quantile(pr, .95, na.rm = TRUE))
}
boot <- rbindlist(boot)
fwrite(boot, file.path(OUT, "trigger_p_uncertainty.csv"))

# ---- Diagnostic figures (Arabic and English) --------------------------------------
for (LANG in LANGS) for (i in seq_len(nrow(MAIN))) {
  M <- MAIN[i]; yrs <- sprintf("%d–%d", M$y0, M$y1); ds <- tx(M$dataset, M$dataset_en)
  ylab <- if (M$tag == "SETTLE") tx("ملم في 24 ساعة", "mm in 24 hours") else tx("ملم في اليوم", "mm per day")
  ttl  <- if (M$tag == "SETTLE") tx("منحنيات فترة العودة لأعلى مجموع 24 ساعة في السنة", "Return-level curves of the annual maximum 24-hour total") else
          tx("منحنيات فترة العودة لأعلى هطول يومي في السنة", "Return-level curves of the annual maximum daily rainfall")
  F <- function(cn) fits[[fkey(M$source, M$index, cn)]]
  cn_lab <- city_names(); lev <- ord_levels(unname(cn_lab[CITIES$city]), 3)
  # the curve is drawn up to twice the record length (at most 200 years):
  # beyond that the fit is extrapolation and is not used anywhere
  TMAX <- min(200, 2 * (M$y1 - M$y0 + 1))
  curve <- rbindlist(lapply(CITIES$city, function(cn) {
    F0 <- F(cn)
    Tg <- exp(seq(log(1.05), log(TMAX), length.out = 80))
    cc <- safe_ci(F0$fit, Tg)
    if (!is.null(cc)) {
      data.table(city = cn, T = Tg, est = cc[, 2], lo = pmax(0, cc[, 1]), hi = cc[, 3])
    } else data.table(city = cn, T = Tg, est = q_gev(Tg, F0$par), lo = NA, hi = NA)
  }))
  pts <- rbindlist(lapply(CITIES$city, function(cn) {
    d <- F(cn)$data
    n <- nrow(d); o <- order(d$am)
    data.table(city = cn, am = d$am[o], T = 1 / (1 - (seq_len(n) - 0.44) / (n + 0.12)), year = d$year[o])
  }))
  curve[, lab := factor(cn_lab[city], levels = lev)]
  pts[, lab := factor(cn_lab[city], levels = lev)]
  p <- ggplot(curve, aes(T, est)) +
    geom_ribbon(aes(ymin = lo, ymax = hi), fill = COL$band, alpha = 0.8) +
    geom_line(colour = COL$blue, linewidth = 0.7) +
    geom_point(data = pts, aes(T, am), colour = COL$ink, size = 1.1, alpha = 0.75) +
    geom_vline(xintercept = 5, colour = COL$accent, linewidth = 0.5, linetype = "22") +
    scale_x_log10(breaks = c(2, 5, 10, 25, 50, 100)[c(2, 5, 10, 25, 50, 100) <= TMAX]) +
    facet_wrap(~lab, scales = "free_y", ncol = 3) +
    labs(title = ttl,
         subtitle = tx("الخط: توزيع القيم المتطرفة المعمَّم، والظل: فترة ثقة 95%، والنقاط: القيم السنوية، والخط المتقطع: عتبة السنوات الخمس",
                       "Line: fitted GEV. Band: 95% confidence interval. Points: annual values. Dashed line: the 5-year threshold"),
         x = tx("فترة العودة (سنوات، مقياس لوغاريتمي)", "Return period (years, log scale)"), y = ylab,
         caption = caption_src(ds, yrs, "modelled")) + theme_wadq(9)
  save_fig(p, sprintf("fig_eva_rl_%s", M$tag), 17, 11)

  qq <- rbindlist(lapply(CITIES$city, function(cn) {
    F0 <- F(cn); d <- sort(F0$data$am); n <- length(d)
    data.table(city = cn, emp = d, mod = q_gev(1 / (1 - (seq_len(n) - 0.44) / (n + 0.12)), F0$par))
  }))
  qq[, lab := factor(cn_lab[city], levels = lev)]
  p2 <- ggplot(qq, aes(mod, emp)) + geom_abline(colour = COL$muted, linewidth = 0.4) +
    geom_point(colour = COL$blue, size = 1.2) + facet_wrap(~lab, scales = "free", ncol = 3) +
    labs(title = tx("مخطط التطابق: كميات السلسلة السنوية مقابل كميات التوزيع المطابَق", "Quantile plot: annual series against the fitted distribution"),
         x = tx("كميات النموذج (ملم)", "Model quantiles (mm)"), y = tx("كميات السلسلة (ملم)", "Series quantiles (mm)"),
         caption = caption_src(ds, yrs, "modelled")) + theme_wadq(9)
  save_fig(p2, sprintf("fig_eva_qq_%s", M$tag), 17, 11)
}
LANG <- "ar"

cat("\nGEV parameters:\n"); print(params[, .(source, index, city, n_years, method, loc = round(loc, 2), scale = round(scale, 2), shape = round(shape, 3), max_am, year_max)])
cat("\n5- and 25-year levels:\n"); print(dcast(rls[T %in% c(5, 25)], source + index + city ~ T, value.var = "est"))
cat("\nPOT check:\n"); print(pot)
cat("\nTrend tests:\n"); print(trends)
cat("\nTrigger p uncertainty:\n"); print(boot)
