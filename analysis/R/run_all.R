# run_all.R — reproduce every number and figure from scratch.
# From the analysis/ folder:   Rscript R/run_all.R
# Set REFRESH=TRUE in the environment to re-download raw data (otherwise the
# saved raw files in data/raw are reused, so results are exactly reproducible).
steps <- c("R/01_download.R", "R/01b_download2.R", "R/02_process.R", "R/02b_census.R", "R/03_eva.R", "R/03b_homogeneity.R", "R/04_reality_check.R",
           "R/11_index_compare.R", "R/12_miss_rule.R",           # second pass: index comparison and the rule for index misses (the price needs them)
           "R/05_portfolio_price.R", "R/06_burn_pricing.R", "R/07_basis_risk.R", "R/08_replay.R", "R/09_diagrams.R", "R/09b_engine_flow.R",
           "R/13_platform.R", "R/14_district.R")
for (s in steps) {
  message("\n==== ", s, " ====")
  t <- system.time(source(s, encoding = "UTF-8", echo = FALSE))
  message(sprintf("done in %.1f s", t[["elapsed"]]))
}
message("\n==== tests ====")
res <- testthat::test_file("tests/test_engine.R", reporter = "summary")
df <- as.data.frame(res)
if (sum(df$failed) > 0 || any(df$error)) stop("engine tests failed")
writeLines(sprintf("Engine tests: %d expectations, %d failed, run %s", sum(df$nb), sum(df$failed), format(Sys.time())),
           "outputs/tests_result.txt")
message("\n==== R/10_verify.R (independent checks) ====")
source("R/10_verify.R", encoding = "UTF-8")
message("All steps complete.")
