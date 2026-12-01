# wadq_engine.R — Wadq trigger engine (prototype).
#
#   rainfall series + thresholds -> trigger events -> customer alert
#   exposure confirmation (tier from the photo check) -> payout -> customer message
#   every decision -> append-only ledger chained with SHA-256
#
# Product rules implemented exactly as written in the main application file:
#   * index: rainfall over a rolling window (24 h by default; 6 h optional) in
#     the policyholder's area; trigger when it reaches the area threshold,
#     set at the 5-year return level;
#   * double trigger: payment needs an exposure confirmation (two photos) within
#     72 hours of the trigger; the photo check returns the damage tier;
#   * fixed tiers: 1 = SAR 1,500, 2 = SAR 5,000, 3 = SAR 10,000;
#   * alert text: «تحقق المحفّز في حيّك. هل تضررت مركبتك؟»
# Engineering choices (not product rules): a new event in the same area needs
# 72 h without a threshold crossing; one payout per policy per event.

suppressPackageStartupMessages({ library(data.table); library(digest); library(jsonlite) })

WADQ_TIERS <- data.table(tier = 1:3, payout = c(1500, 5000, 10000),
                         label_ar = c("خط الماء فوق عتبة الباب",
                                      "خط الماء فوق مستوى مدخل الهواء", "غمر كامل أو انجراف"))
WADQ_CONFIRM_HOURS <- 72
WADQ_EVENT_GAP_HOURS <- 72

sar <- function(x) paste0(formatC(x, format = "d", big.mark = ","), " ريال")

#' Rolling totals and threshold status for one area.
#' @param series data.table(time = POSIXct hourly, mm = numeric)
#' @param thresholds named numeric, e.g. c(`24` = 58.2) or c(`24` = 58.2, `6` = 31.0)
wadq_monitor <- function(series, thresholds, area) {
  stopifnot(all(c("time", "mm") %in% names(series)), length(thresholds) >= 1, !is.null(names(thresholds)))
  s <- copy(series)[order(time)]
  if (any(diff(as.numeric(s$time)) != 3600)) stop("series must be hourly and gap-free")
  if (any(is.na(s$mm)) || any(s$mm < 0)) stop("series has missing or negative values")
  s[, area := area]
  for (w in names(thresholds)) {
    h <- as.integer(w)
    cs <- cumsum(s$mm)                                   # partial windows at the start of the series
    s[, (paste0("roll", w)) := round(cs - shift(cs, h, fill = 0), 6)]
    s[, (paste0("ratio", w)) := get(paste0("roll", w)) / thresholds[[w]]]
  }
  rcols <- paste0("ratio", names(thresholds))
  s[, max_ratio := do.call(pmax, c(.SD, na.rm = TRUE)), .SDcols = rcols]
  s[is.na(max_ratio), max_ratio := 0]
  s[, above := max_ratio >= 1]
  # events: first crossing starts an event; a new one needs a 72 h quiet gap
  ev <- list(); last <- NULL
  for (i in which(s$above)) {
    t <- s$time[i]
    if (is.null(last) || as.numeric(difftime(t, last, units = "hours")) > WADQ_EVENT_GAP_HOURS) {
      win <- names(thresholds)[which.max(unlist(s[i, ..rcols]))]
      ev[[length(ev) + 1]] <- data.table(event_id = sprintf("%s-%s", area, format(t, "%Y%m%d%H")), area = area,
                                         trigger_time = t, window_h = as.integer(win),
                                         index_mm = s[[paste0("roll", win)]][i], threshold_mm = thresholds[[win]])
    }
    last <- t
  }
  events <- if (length(ev)) rbindlist(ev) else data.table(event_id = character(), area = character(), trigger_time = as.POSIXct(character()),
                                                          window_h = integer(), index_mm = numeric(), threshold_mm = numeric())
  if (nrow(events)) {   # event peak within 72 h after the trigger
    events[, peak_mm := sapply(trigger_time, function(t) max(s[time >= t & time <= t + WADQ_EVENT_GAP_HOURS * 3600][[paste0("roll", window_h[1])]], na.rm = TRUE))]
  }
  list(readings = s, events = events)
}

#' Alert every active policy in a triggered area.
wadq_alerts <- function(events, policies) {
  if (!nrow(events)) return(data.table())
  a <- merge(events[, .(event_id, area, trigger_time)], policies, by = "area", allow.cartesian = TRUE)
  a <- a[active_from <= trigger_time & active_to >= trigger_time]
  a[, `:=`(message = "تحقق المحفّز في حيّك. هل تضررت مركبتك؟ صوّر مركبتك صورتين من داخل التطبيق خلال 72 ساعة.",
           deadline = trigger_time + WADQ_CONFIRM_HOURS * 3600)]
  a[, .(event_id, policy_id, area, trigger_time, deadline, message)]
}

#' Settle exposure confirmations.
#' @param claims data.table(policy_id, event_id, confirm_time, tier, plate_match, photo_in_area)
#'   tier comes from the photo classifier (1-3).
wadq_settle <- function(claims, events, policies) {
  out <- vector("list", nrow(claims)); paid <- character()
  for (i in seq_len(nrow(claims))) {
    c <- claims[i]; e <- events[event_id == c$event_id]; p <- policies[policy_id == c$policy_id]
    reason <- NULL
    if (!nrow(e)) reason <- "لا يوجد حدث محفّز بهذا المرجع."
    else if (!nrow(p)) reason <- "الوثيقة غير موجودة."
    else if (p$area != e$area) reason <- "الوثيقة خارج المنطقة التي تحقق فيها المحفّز."
    else if (!(p$active_from <= e$trigger_time && p$active_to >= e$trigger_time)) reason <- "الملحق لم يكن سارياً وقت الحدث."
    else if (c$confirm_time < e$trigger_time) reason <- "التأكيد سابق لوقت تحقق المحفّز."
    else if (as.numeric(difftime(c$confirm_time, e$trigger_time, units = "hours")) > WADQ_CONFIRM_HOURS) reason <- "انتهت مهلة تأكيد التعرّض (72 ساعة)."
    else if (!isTRUE(c$plate_match)) reason <- "لم تتطابق اللوحة في الصورة مع الوثيقة؛ أُحيل الطلب إلى مراجعة بشرية."
    else if (!isTRUE(c$photo_in_area)) reason <- "موقع الصورة أو وقتها خارج نطاق الحدث؛ أُحيل الطلب إلى مراجعة بشرية."
    else if (!(c$tier %in% WADQ_TIERS$tier)) reason <- "تعذّر تحديد شريحة الضرر؛ أُحيل الطلب إلى مراجعة بشرية."
    else if (paste(c$policy_id, c$event_id) %in% paid) reason <- "صُرف تعويض لهذه الوثيقة عن الحدث نفسه من قبل."
    if (is.null(reason)) {
      t <- WADQ_TIERS[tier == c$tier]; paid <- c(paid, paste(c$policy_id, c$event_id))
      out[[i]] <- data.table(policy_id = c$policy_id, event_id = c$event_id, confirm_time = c$confirm_time,
                             decision = "approved", tier = c$tier, payout = t$payout,
                             message = sprintf("تم تحويل %s إلى حسابك المسجّل. الشريحة %d: %s.", sar(t$payout), t$tier, t$label_ar))
    } else {
      out[[i]] <- data.table(policy_id = c$policy_id, event_id = c$event_id, confirm_time = c$confirm_time,
                             decision = "rejected", tier = NA_integer_, payout = 0, message = reason)
    }
  }
  rbindlist(out)
}

#' Append-only ledger: each record carries the SHA-256 of (previous hash + record).
wadq_ledger_new <- function() data.table(seq = integer(), time = character(), type = character(), payload = character(), prev_hash = character(), hash = character())
wadq_ledger_append <- function(ledger, type, payload, time) {
  prev <- if (nrow(ledger)) ledger$hash[nrow(ledger)] else strrep("0", 64)
  js <- as.character(toJSON(payload, auto_unbox = TRUE, digits = NA, POSIXt = "ISO8601"))
  tt <- format(time, "%Y-%m-%dT%H:%M:%S")
  h <- digest(paste(prev, nrow(ledger) + 1L, tt, type, js, sep = "|"), algo = "sha256", serialize = FALSE)
  rbind(ledger, data.table(seq = nrow(ledger) + 1L, time = tt, type = type, payload = js, prev_hash = prev, hash = h))
}
#' Save and load a ledger so that anyone can re-verify it later. Base R's CSV
#' writer and reader are used on purpose: they escape and un-escape the quotes
#' inside the JSON payload symmetrically (data.table::fread leaves doubled
#' quotes as they are, which would change the payload and break the hashes).
wadq_ledger_write <- function(ledger, file) {
  write.csv(as.data.frame(ledger), file, row.names = FALSE, fileEncoding = "UTF-8")
  invisible(file)
}
wadq_ledger_read <- function(file) {
  L <- as.data.table(read.csv(file, colClasses = "character", encoding = "UTF-8", check.names = FALSE))
  L[, seq := as.integer(seq)]
  L[]
}
wadq_ledger_verify <- function(ledger) {
  prev <- strrep("0", 64)
  for (i in seq_len(nrow(ledger))) {
    r <- ledger[i]
    h <- digest(paste(prev, r$seq, r$time, r$type, r$payload, sep = "|"), algo = "sha256", serialize = FALSE)
    if (r$prev_hash != prev || r$hash != h) return(FALSE)
    prev <- r$hash
  }
  TRUE
}
