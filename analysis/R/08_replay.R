# 08_replay.R — replay the trigger engine on real historical rainfall.
# Input: NASA POWER hourly rainfall for the Jeddah grid cell (real, modelled
# data) around each documented flood. Threshold: the 5-year return level of
# the rolling 24 h index (GEV on POWER hourly annual maxima 2001-2025).
# Policies and claims below are SYNTHETIC TEST INPUTS (no personal data): three
# demo policies, with scripted photo confirmations, to exercise every rule.
source("R/00_config.R"); source("R/plot_theme.R"); source("R/wadq_engine.R", encoding = "UTF-8")

hourly <- fread(file.path(PROC, "hourly_power.csv")); hourly[, time := as.POSIXct(time, tz = "UTC")]
rl <- fread(file.path(OUT, "return_levels.csv"))
T24 <- rl[source == SETTLE$source & index == SETTLE$index & city == "Jeddah" & T == 5]$est
T6  <- rl[source == "POWER-hourly" & index == "6h rolling"  & city == "Jeddah" & T == 5]$est

policies <- data.table(policy_id = c("DEMO-001", "DEMO-002", "DEMO-003"), area = "Jeddah",
                       active_from = as.POSIXct("2000-01-01", tz = "UTC"), active_to = as.POSIXct("2030-12-31", tz = "UTC"))

all_log <- list(); all_read <- list(); summary_rows <- list()
for (j in seq_len(nrow(EVENTS))) {
  e <- EVENTS[j]
  s <- hourly[city == "Jeddah" & time >= as.POSIXct(e$date - 3) & time < as.POSIXct(e$date + 3), .(time, mm)]
  t_run <- system.time({
    m  <- wadq_monitor(s, c(`24` = T24), "Jeddah")
    m6 <- wadq_monitor(s, c(`24` = T24, `6` = T6), "Jeddah")      # optional 6 h variant, for comparison
    al <- wadq_alerts(m$events, policies)
    L  <- wadq_ledger_new()
    if (nrow(m$events)) {
      ev <- m$events[1]
      L <- wadq_ledger_append(L, "trigger", list(event_id = ev$event_id, index_mm = round(ev$index_mm, 2),
                                                threshold_mm = round(ev$threshold_mm, 2), window_h = ev$window_h), ev$trigger_time)
      for (k in seq_len(nrow(al))) L <- wadq_ledger_append(L, "alert", list(policy_id = al$policy_id[k], event_id = al$event_id[k]), al$trigger_time[k])
      # scripted confirmations (test inputs): tier 2 after 2 h; tier 1 after 30 h;
      # a confirmation after 80 h (late); and a duplicate of the first claim
      claims <- data.table(policy_id = c("DEMO-001", "DEMO-002", "DEMO-003", "DEMO-001"), event_id = ev$event_id,
                           confirm_time = ev$trigger_time + 3600 * c(2, 30, 80, 3), tier = c(2L, 1L, 1L, 2L),
                           plate_match = TRUE, photo_in_area = TRUE)
      st <- wadq_settle(claims, m$events, policies)
      for (k in seq_len(nrow(st))) L <- wadq_ledger_append(L, ifelse(st$decision[k] == "approved", "payout", "rejection"),
                                                          list(policy_id = st$policy_id[k], tier = st$tier[k], amount = st$payout[k]), st$confirm_time[k])
    } else st <- data.table()
  })
  ok <- wadq_ledger_verify(L)
  wadq_ledger_write(L, file.path(OUT, sprintf("replay_ledger_%s.csv", e$event_id)))
  # human-readable log (UTF-8)
  lines <- c(sprintf("وضع الإعادة: %s | بيانات: NASA POWER بالساعة لخلية جدة (بيانات نموذجية حقيقية)", e$event_id),
             sprintf("العتبة (فترة عودة 5 سنوات، مجموع 24 ساعة متحرك): %.1f ملم | عتبة 6 ساعات للمقارنة: %.1f ملم", T24, T6))
  if (nrow(m$events)) {
    ev <- m$events[1]
    lines <- c(lines, sprintf("[%s] تحقق المحفّز: مجموع 24 ساعة = %.1f ملم (%.0f%% من العتبة)، ذروة الحدث %.1f ملم",
                              format(ev$trigger_time, "%Y-%m-%d %H:%M"), ev$index_mm, 100 * ev$index_mm / ev$threshold_mm, ev$peak_mm))
    for (k in seq_len(nrow(al))) lines <- c(lines, sprintf("[%s] تنبيه إلى %s: %s", format(al$trigger_time[k], "%Y-%m-%d %H:%M"), al$policy_id[k], al$message[k]))
    for (k in seq_len(nrow(st))) lines <- c(lines, sprintf("[%s] %s | %s | %s", format(st$confirm_time[k], "%Y-%m-%d %H:%M"), st$policy_id[k],
                                                           ifelse(st$decision[k] == "approved", "مقبول", "مرفوض"), st$message[k]))
  } else lines <- c(lines, "لم يتحقق المحفّز في هذه النافذة على هذا المؤشر.")
  lines <- c(lines, sprintf("السجل: %d قيود، سلسلة البصمات SHA-256 %s. زمن المعالجة الحاسوبية: %.2f ثانية (من القراءة إلى أمر الصرف).",
                            nrow(L), ifelse(ok, "سليمة", "غير سليمة"), t_run[["elapsed"]]))
  writeLines(lines, file.path(OUT, sprintf("replay_log_%s.txt", e$event_id)), useBytes = TRUE)
  all_log[[e$event_id]] <- lines
  m$readings[, event_id := e$event_id]; all_read[[e$event_id]] <- m$readings
  summary_rows[[e$event_id]] <- data.table(event_id = e$event_id, date = e$date, threshold_24h = T24, threshold_6h = T6,
    max_roll24 = max(m$readings$roll24), max_roll6 = max(cumsum(s$mm) - shift(cumsum(s$mm), 6, fill = 0)),
    triggered_24h = nrow(m$events) > 0, triggered_24h_or_6h = nrow(m6$events) > 0,
    trigger_time = if (nrow(m$events)) format(m$events$trigger_time[1], "%Y-%m-%d %H:%M") else NA_character_,
    approved = if (nrow(st)) sum(st$decision == "approved") else 0L, paid = if (nrow(st)) sum(st$payout) else 0,
    ledger_ok = ok, compute_seconds = t_run[["elapsed"]])
}
rs <- rbindlist(summary_rows); fwrite(rs, file.path(OUT, "replay_summary.csv"))
writeLines(unlist(lapply(all_log, function(x) c(x, ""))), file.path(OUT, "replay_log_all.txt"), useBytes = TRUE)

# ---- Timeline figure (Arabic and English) ----------------------------------------
for (LANG in LANGS) {
  rd <- rbindlist(all_read)
  evl <- paste0(tx("جدة، ", "Jeddah, "), date_lab(EVENTS$date))
  rd[, ev := factor(evl[match(event_id, EVENTS$event_id)], levels = ord_levels(evl, 2))]
  trg <- merge(rs[, .(event_id, trigger_time)], unique(rd[, .(event_id, ev)]), by = "event_id")[!is.na(trigger_time)]
  trg[, tt := as.POSIXct(trigger_time, tz = "UTC")]
  # events where the index stayed below the threshold: say so on the panel
  ntr <- rd[event_id %in% rs[triggered_24h == FALSE]$event_id, .(time = time[which.max(roll24)], peak = max(roll24)), by = .(event_id, ev)]
  ntr[, lab := sprintf(tx("لم يتحقق المحفّز: الذروة %.1f ملم", "Trigger not met: peak %.1f mm"), peak)]
  p <- ggplot(rd, aes(time)) +
    geom_label(data = ntr, aes(x = time, y = T24 * 1.3, label = lab), family = FONT, size = 2.7,
               label.size = 0, fill = "white", colour = COL$accent) +
    geom_col(aes(y = mm), fill = COL$aqua, colour = NA, width = 3000) +
    geom_line(aes(y = roll24), colour = COL$blue, linewidth = 0.8) +
    geom_hline(yintercept = T24, colour = COL$accent, linetype = "22", linewidth = 0.5) +
    geom_vline(data = trg, aes(xintercept = tt), colour = COL$ink, linewidth = 0.4) +
    geom_label(data = trg, aes(x = tt, y = T24 * 1.25, label = tx("تحقق المحفّز", "Trigger met")), family = FONT, size = 2.7,
               label.size = 0, fill = "white", colour = COL$ink, hjust = 1.05) +
    facet_wrap(~ev, ncol = 2, scales = "free_x") +
    scale_x_datetime(date_labels = "%d/%m", date_breaks = "1 day") +
    labs(title = tx("إعادة تشغيل المحرك على أمطار حقيقية في جدة", "The engine replayed on real rainfall in Jeddah"),
         subtitle = sprintf(tx("بالملم. الخط الأزرق: مجموع 24 ساعة متحرك. الأعمدة: المطر في كل ساعة. المتقطع: العتبة %.1f ملم (فترة عودة 5 سنوات)",
                               "mm. Blue: rolling 24-hour total. Bars: hourly rain. Dashed: threshold %.1f mm (5-year return level)"), T24),
         x = tx("التاريخ (التوقيت الشمسي المحلي)", "Date (local solar time)"), y = NULL,
         caption = caption_src(tx("NASA POWER بالساعة (MERRA-2)", "NASA POWER hourly (MERRA-2)"), tx("أيام الأحداث الأربعة", "the four event windows"), "modelled")) +
    theme_wadq(9)
  save_fig(p, "fig_replay_timeline", 17, 10.5)
}
LANG <- "ar"

# ---- Full-record backtest --------------------------------------------------------
# The same engine function over every hour of 2001-2025 for each city, with that
# city's own 5-year threshold on the rolling 24 h index. This is the engine run
# as it would run in production (one long series), not only on chosen events.
bt_ev <- list()
bt <- rbindlist(lapply(CITIES$city, function(cn) {
  thr <- rl[source == SETTLE$source & index == SETTLE$index & city == cn & T == 5]$est
  s <- hourly[city == cn, .(time, mm)]
  tm <- system.time(m <- wadq_monitor(s, c(`24` = thr), cn))[["elapsed"]]
  ev <- m$events
  bt_ev[[cn]] <<- ev[, .(city = cn, trigger_time = format(trigger_time, "%Y-%m-%d %H:%M"), index_mm = round(index_mm, 2), peak_mm = round(peak_mm, 2))]
  data.table(city = cn, threshold_24h = thr, hours = nrow(s), years = length(POWERH_YEARS), events = nrow(ev),
             trigger_years = uniqueN(format(ev$trigger_time, "%Y")), hours_above = sum(m$readings$above),
             max_index_mm = max(m$readings$roll24), seconds = tm)
}))
fwrite(bt, file.path(OUT, "engine_backtest.csv")); fwrite(rbindlist(bt_ev), file.path(OUT, "engine_backtest_events.csv"))

print(rs); cat(unlist(all_log), sep = "\n"); print(bt)
