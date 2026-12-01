# Unit tests for the Wadq trigger engine. Run from analysis/:
#   Rscript -e "testthat::test_file('tests/test_engine.R')"
library(testthat)
source(if (file.exists("R/wadq_engine.R")) "R/wadq_engine.R" else "../R/wadq_engine.R", encoding = "UTF-8")

mk_series <- function(mm, start = as.POSIXct("2022-11-24 00:00", tz = "UTC"))
  data.table(time = start + 3600 * (seq_along(mm) - 1), mm = mm)
pol <- data.table(policy_id = c("T-1", "T-2", "T-3"), area = c("A", "A", "B"),
                  active_from = as.POSIXct("2022-01-01", tz = "UTC"), active_to = as.POSIXct("2022-12-31", tz = "UTC"))

test_that("no trigger below the threshold", {
  m <- wadq_monitor(mk_series(rep(1, 48)), c(`24` = 30), "A")
  expect_equal(nrow(m$events), 0)
  expect_equal(max(m$readings$roll24, na.rm = TRUE), 24)
})

test_that("trigger fires at the first hour the 24 h total reaches the threshold", {
  mm <- c(rep(0, 10), rep(5, 10), rep(0, 20))       # 6 x 5 mm = 30 mm reached at hour index 15
  m <- wadq_monitor(mk_series(mm), c(`24` = 30), "A")
  expect_equal(nrow(m$events), 1)
  expect_equal(m$events$trigger_time, as.POSIXct("2022-11-24 15:00", tz = "UTC"))
  expect_equal(m$events$index_mm, 30)
})

test_that("6 h window can trigger on its own when configured", {
  mm <- c(rep(0, 5), rep(6, 4), rep(0, 30))
  m1 <- wadq_monitor(mk_series(mm), c(`24` = 30), "A")
  m2 <- wadq_monitor(mk_series(mm), c(`24` = 30, `6` = 20), "A")
  expect_equal(nrow(m1$events), 0); expect_equal(nrow(m2$events), 1); expect_equal(m2$events$window_h, 6L)
})

test_that("crossings within 72 h form one event; after a 72 h gap a new event starts", {
  mm <- c(rep(10, 4), rep(0, 40), rep(10, 4), rep(0, 100), rep(10, 4))
  m <- wadq_monitor(mk_series(mm), c(`24` = 30), "A")
  expect_equal(nrow(m$events), 2)
})

test_that("bad input is rejected", {
  s <- mk_series(c(1, NA, 1)); expect_error(wadq_monitor(s, c(`24` = 10), "A"))
  s <- mk_series(1:5)[-3];     expect_error(wadq_monitor(s, c(`24` = 10), "A"))
})

ev <- wadq_monitor(mk_series(c(rep(10, 4), rep(0, 30))), c(`24` = 30), "A")$events
t0 <- ev$trigger_time

test_that("alerts go only to active policies in the triggered area", {
  a <- wadq_alerts(ev, pol)
  expect_setequal(a$policy_id, c("T-1", "T-2"))
  expect_true(all(grepl("تحقق المحفّز في حيّك", a$message)))
})

test_that("tiers pay the main-file amounts and the message states the amount", {
  cl <- data.table(policy_id = c("T-1", "T-2"), event_id = ev$event_id, confirm_time = t0 + 3600,
                   tier = c(2L, 3L), plate_match = TRUE, photo_in_area = TRUE)
  s <- wadq_settle(cl, ev, pol)
  expect_equal(s$payout, c(5000, 10000))
  expect_true(grepl("5,000 ريال", s$message[1]))
})

test_that("late, duplicate, out-of-area and unverified claims are not paid", {
  cl <- data.table(policy_id = c("T-1", "T-1", "T-2", "T-3", "T-2"), event_id = ev$event_id,
                   confirm_time = t0 + 3600 * c(1, 2, 80, 1, 1), tier = c(1L, 1L, 1L, 1L, 2L),
                   plate_match = c(TRUE, TRUE, TRUE, TRUE, FALSE), photo_in_area = TRUE)
  s <- wadq_settle(cl, ev, pol)
  expect_equal(s$decision, c("approved", "rejected", "rejected", "rejected", "rejected"))
  expect_equal(sum(s$payout), 1500)
})

test_that("ledger hash chain verifies and detects tampering", {
  L <- wadq_ledger_new()
  L <- wadq_ledger_append(L, "trigger", list(event = "x", mm = 31.2), t0)
  L <- wadq_ledger_append(L, "payout", list(policy = "T-1", amount = 5000), t0 + 60)
  expect_true(wadq_ledger_verify(L))
  L2 <- copy(L); L2$payload[1] <- sub("31.2", "29.0", L2$payload[1])
  expect_false(wadq_ledger_verify(L2))
})

test_that("a saved ledger still verifies after it is read back from disk", {
  L <- wadq_ledger_new()
  L <- wadq_ledger_append(L, "trigger", list(event = "x", mm = 31.2), t0)
  L <- wadq_ledger_append(L, "payout", list(policy = "T-1", amount = 5000), t0 + 60)
  f <- tempfile(fileext = ".csv"); wadq_ledger_write(L, f)
  R <- wadq_ledger_read(f)
  expect_identical(R$payload, L$payload)
  expect_identical(R$hash, L$hash)
  expect_true(wadq_ledger_verify(R))
  # an empty ledger (no trigger) also survives the round trip
  f0 <- tempfile(fileext = ".csv"); wadq_ledger_write(wadq_ledger_new(), f0)
  expect_equal(nrow(wadq_ledger_read(f0)), 0)
  expect_true(wadq_ledger_verify(wadq_ledger_read(f0)))
})
