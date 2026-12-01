# 05_portfolio_price.R — Monte Carlo of annual portfolio losses, and the price.
# Dependence between cities: Gaussian copula fitted to the normal scores of the
# cities' annual maxima on the settlement index (SETTLE: NASA POWER hourly,
# rolling 24 h, 2001-2025). A t-copula (4 df) is a tail-dependence check, and a
# resample of the 25 historical years is a model-free check.
# A city triggers in a simulated year when its uniform score exceeds 1 - p
# (p = 20%, the design probability of a 5-year threshold). Given a trigger, the
# share of that city's policyholders who confirm damage is Beta-distributed
# with mean s (scenario: 1.5% / 3% / 6%) and CV 1; each confirmed vehicle gets
# a tier (1,500 / 5,000 / 10,000) with the mix 50/35/15 (mean SAR 4,000).
# Policies are spread over the six cities in proportion to 2022 census
# population (assumption). One payout per policy per year.
#
# PRICE. The recommended annual price is derived here, not assumed:
#   risk cost  = expected claims + net cost of stop-loss reinsurance
#                + cost of capital on the retained 1-in-200 loss
#   technical price = risk cost / target loss ratio (55%)
#   recommended price = technical price rounded up to the next SAR 5.
# The stop-loss layer is defined as a multiple of premium, so the technical
# price is the fixed point of that calculation. Basis: design probability 20%,
# base affected share 3%, 250,000 policies. The same calculation on a resample
# of the historical years is reported as the upper reference.
source("R/00_config.R"); source("R/plot_theme.R")
suppressPackageStartupMessages(library(mvtnorm))
set.seed(SEED)

YRS <- SETTLE$years
am  <- fread(file.path(PROC, "annual_max.csv"))[source == SETTLE$source & index == SETTLE$index & year %in% YRS]
W   <- dcast(am, year ~ city, value.var = "am")[, c("year", CITIES$city), with = FALSE]
U   <- apply(as.matrix(W[, -1]), 2, function(x) rank(x, ties.method = "average") / (length(x) + 1))
Z   <- qnorm(U)
R   <- cor(Z); R <- as.matrix(Matrix::nearPD(R, corr = TRUE)$mat); dimnames(R) <- list(CITIES$city, CITIES$city)
fwrite(data.table(city = CITIES$city, round(R, 3)), file.path(OUT, "copula_correlation.csv"))
tau <- cor(as.matrix(W[, -1]), method = "kendall")
fwrite(data.table(city = CITIES$city, round(tau, 3)), file.path(OUT, "kendall_tau.csv"))

NS <- ASSUME$n_sim; p_trig <- MAIN_FILE$p_trigger; nc <- nrow(CITIES); LR_T <- MAIN_FILE$target_loss_ratio
sim_u <- function(type) {
  if (type == "gauss") pnorm(rmvnorm(NS, sigma = R))
  else { nu <- 4; pt(rmvt(NS, sigma = R, df = nu), df = nu) }
}
U_g <- sim_u("gauss"); U_t <- sim_u("t")
# historical resample: draw whole years (keeps the observed joint pattern)
hist_trig <- sweep(as.matrix(W[, -1]), 2,
                   fread(file.path(OUT, "return_levels.csv"))[source == SETTLE$source & index == SETTLE$index & T == 5][match(CITIES$city, city)]$est, ">=")
ii_h <- sample.int(nrow(hist_trig), NS, replace = TRUE)      # the resampled historical years, reused by the price options
T_h <- hist_trig[ii_h, , drop = FALSE]
TRIG <- list(gauss = U_g > (1 - p_trig), t = U_t > (1 - p_trig), hist = T_h)

source("R/sim_functions.R")

N_REF <- MAIN_FILE$portfolios[["y2029"]]; S_REF <- ASSUME$share_scen[["base"]]
g_design <- rowSums(losses(N_REF, TRIG$gauss, S_REF, CITIES$weight)$L)
seed_hist <- .Random.seed                                    # stream position of the historical-basis losses
g_hist   <- rowSums(losses(N_REF, TRIG$hist,  S_REF, CITIES$weight)$L)
tp_design <- solve_price(g_design, N_REF); tp_hist <- solve_price(g_hist, N_REF)

# ---- Price options (second pass) ------------------------------------------------
# The burn frequency (25.5%) is above the design probability (20%), so the first
# pass's price of SAR 60 sat below the historical technical price. Two fixes, and
# the declared rule for index misses (12_miss_rule.R), are priced here on the
# same portfolio, the same resampled years and the same random draws of affected
# shares and tiers as the first pass's historical basis (so option B reproduces
# its technical price exactly). The main random stream is restored afterwards,
# so every simulation result of the first pass is unchanged.
#   A  raise each city's threshold until 5 of its 25 years trigger (frequency 20% by construction)
#   B  keep the 5-year GEV thresholds and price at the observed frequency
#   +station   add route 3 (station at or above its own 5-year level pays in full)
#   +near      add route 2 (index at 80-100% of the threshold pays half)
MR  <- fread(file.path(OUT, "miss_rule_years.csv"))
mat <- function(v) as.matrix(dcast(MR, year ~ city, value.var = v)[, CITIES$city, with = FALSE])
IDX <- mat("idx_max"); THR_B <- mat("thr")[1, ]; ST <- mat("station") * 1; ST[is.na(ST)] <- 0
THR_A <- apply(IDX, 2, function(x) { o <- sort(x, decreasing = TRUE); k <- round(length(x) * p_trig); mean(o[k:(k + 1)]) })
lev <- function(thr, station = FALSE, near = FALSE) {
  full <- sweep(IDX, 2, thr, ">=") * 1
  if (station) full <- pmax(full, ST)
  if (near) pmax(full, ASSUME$near_pay * (sweep(IDX, 2, ASSUME$near_from * thr, ">=") * 1)) else full
}
OPT <- list(B_index = lev(THR_B), A_index = lev(THR_A), B_station = lev(THR_B, TRUE), A_station = lev(THR_A, TRUE),
            B_station_near = lev(THR_B, TRUE, TRUE), B_near = lev(THR_B, FALSE, TRUE))
OPT_LAB <- c(B_index = "B: 5-year thresholds, index only", A_index = "A: raised thresholds, index only",
             B_station = "B + station route", A_station = "A + station route",
             B_station_near = "B + station route + near-miss 50%", B_near = "B + near-miss 50%")
stopifnot(all(OPT$B_index == hist_trig * 1))
main_seed <- .Random.seed
G_OPT <- list()
opt <- rbindlist(lapply(names(OPT), function(o) {
  assign(".Random.seed", seed_hist, envir = globalenv())
  g  <- rowSums(losses(N_REF, OPT[[o]][ii_h, , drop = FALSE], S_REF, CITIES$weight)$L)
  G_OPT[[o]] <<- g
  tp <- solve_price(g, N_REF); pr <- ceiling(tp / ASSUME$price_round) * ASSUME$price_round; q <- price_parts(g, N_REF, pr)
  data.table(option = o, label = OPT_LAB[[o]], freq_full = sum(colMeans(OPT[[o]] == 1) * CITIES$weight),
             freq_half = sum(colMeans(OPT[[o]] > 0 & OPT[[o]] < 1) * CITIES$weight), effective_freq = sum(colMeans(OPT[[o]]) * CITIES$weight),
             expected_claims = q$expected_claims, technical_price = tp, price = pr, loss_ratio_at_price = q$expected_claims / pr,
             var200_lr_gross = var_q(g) / (N_REF * pr), reinsurance_net_cost = q$reinsurance_net_cost, capital_cost = q$capital_cost)
}))
assign(".Random.seed", main_seed, envir = globalenv())
stopifnot(isTRUE(all.equal(G_OPT$B_index, g_hist)))
fwrite(data.table(city = CITIES$city, thr_gev5 = THR_B, thr_raised = THR_A, raise_pct = THR_A / THR_B - 1), file.path(OUT, "price_fix_thresholds.csv"))
# documented floods caught under the raised thresholds (fix A) against the 5-year thresholds (fix B)
DM <- fread(file.path(OUT, "miss_rule_documented.csv"))
opt[, doc_floods_paid_in_full := c(sum(DM$ratio >= 1), sum(DM$idx_mm >= THR_A[DM$city]), sum(DM$route %in% c("index", "station")),
                                   sum(DM$idx_mm >= THR_A[DM$city] | (!is.na(DM$station_mm) & DM$station_mm >= DM$station_thr)),
                                   sum(DM$route %in% c("index", "station")), sum(DM$ratio >= 1))]
opt[, doc_floods := nrow(DM)]
fwrite(opt, file.path(OUT, "price_options.csv"))
# The price follows the option named in ASSUME$price_option (00b_config2.R).
PRICE <- opt[option == ASSUME$price_option]$price
LEV_FINAL <- OPT[[ASSUME$price_option]]
g_price <- G_OPT[[ASSUME$price_option]]                      # the losses the price is built on
pp <- price_parts(g_price, N_REF, PRICE); pd <- price_parts(g_design, N_REF, PRICE); ph <- price_parts(g_hist, N_REF, PRICE)
price <- list(
  price_recommended = PRICE, rule = sprintf("technical price of option %s on the resampled historical years, rounded up to the next SAR %d", ASSUME$price_option, ASSUME$price_round),
  price_option = ASSUME$price_option, price_option_label = OPT_LAB[[ASSUME$price_option]],
  technical_price_option = opt[option == ASSUME$price_option]$technical_price, first_pass_price = 60,
  technical_price_design_basis = tp_design, technical_price_historical_basis = tp_hist,
  form_price = MAIN_FILE$price, target_loss_ratio = LR_T, platform_fee = MAIN_FILE$platform_fee,
  basis = list(policies = N_REF, affected_share = S_REF, p_trigger = p_trig, share_cv = ASSUME$share_cv),
  at_recommended_price = c(pp, list(
    expected_loss_ratio = pp$expected_claims / PRICE,
    platform_fee_sar = MAIN_FILE$platform_fee * PRICE,
    # what is left for the insurer's expenses, commission and margin after claims net of
    # recoveries, the reinsurance premium, the cost of capital and the platform fee
    insurer_remainder = PRICE - (pp$expected_claims - pp$expected_recovery) - pp$reinsurance_premium - pp$capital_cost - MAIN_FILE$platform_fee * PRICE)),
  historical_basis_at_recommended_price = list(expected_claims = ph$expected_claims, expected_loss_ratio = ph$expected_claims / PRICE,
                                               risk_cost = ph$risk_cost, risk_cost_ratio = ph$risk_cost / PRICE),
  design_basis_at_recommended_price = list(expected_claims = pd$expected_claims, expected_loss_ratio = pd$expected_claims / PRICE,
                                           risk_cost = pd$risk_cost, risk_cost_ratio = pd$risk_cost / PRICE),
  price_basis_risk_cost_ratio = pp$risk_cost / PRICE)
save_json(price, file.path(OUT, "price.json"))

# ---- Results by portfolio, scenario and dependence model, at the recommended price
ports <- MAIN_FILE$portfolios
res <- list(); curves <- list()
for (pn in names(ports)) for (sc in names(ASSUME$share_scen)) for (cop in names(TRIG)) {
  N <- ports[[pn]]
  wts <- CITIES$weight
  if (pn == "sandbox") wts <- ifelse(CITIES$city %in% c("Jeddah", "Makkah", "Riyadh"), CITIES$pop2022, 0)   # sandbox test in Jeddah, Makkah, Riyadh
  r <- losses(N, TRIG[[cop]], ASSUME$share_scen[[sc]], wts)
  P <- N * PRICE
  cap <- ASSUME$city_cap_mult * r$Nc * PRICE
  gross <- rowSums(r$L); capped <- rowSums(sweep(r$L, 2, cap, pmin)); binds <- rowSums(sweep(r$L, 2, cap, ">")) > 0
  sl <- stoploss(gross, P); sl_c <- stoploss(capped, P)
  res[[length(res) + 1]] <- data.table(
    portfolio = pn, policies = N, scenario = sc, share = ASSUME$share_scen[[sc]], copula = cop, price = PRICE, premium = P,
    p_any_trigger = mean(rowSums(TRIG[[cop]]) > 0),
    el = mean(gross), el_pp = mean(gross) / N, lr = mean(gross) / P,
    p_lr_gt_100 = mean(gross > P),
    var200 = var_q(gross), tvar200 = tvar(gross), var200_lr = var_q(gross) / P,
    el_capped = mean(capped), var200_capped = var_q(capped), p_cap_binds = mean(binds),
    el_net_sl = mean(sl$net), var200_net_sl = var_q(sl$net), sl_expected_recovery = mean(sl$rec), sl_cost = ASSUME$sl_loading * mean(sl$rec),
    var200_net_cap_sl = var_q(sl_c$net),
    capital_gross = var_q(gross) - mean(gross),
    capital_net = var_q(sl$net) - mean(sl$net))
  if (sc == "base" && cop == "gauss" && pn %in% c("y2029", "sandbox")) {
    rp <- c(2, 5, 10, 20, 50, 100, 200, 500)
    curves[[pn]] <- rbind(
      data.table(portfolio = pn, measure = "gross", rp = rp, loss = sapply(rp, function(t) var_q(gross, 1 - 1 / t))),
      data.table(portfolio = pn, measure = "cap", rp = rp, loss = sapply(rp, function(t) var_q(capped, 1 - 1 / t))),
      data.table(portfolio = pn, measure = "stoploss", rp = rp, loss = sapply(rp, function(t) var_q(sl$net, 1 - 1 / t))))
    curves[[pn]][, lr := loss / P]
  }
}
res <- rbindlist(res); curves <- rbindlist(curves)
# technical price (per policy) implied by each run at the recommended price level
res[, price_capital_gross := (el_pp + ASSUME$coc * capital_gross / policies) / LR_T]
res[, price_capital_net   := (el_net_sl / policies + sl_cost / policies + ASSUME$coc * capital_net / policies) / LR_T]
fwrite(res, file.path(OUT, "portfolio_results.csv")); fwrite(curves, file.path(OUT, "portfolio_ep_curves.csv"))

# empirical vs model joint trigger frequency, Jeddah-Makkah
jm <- data.table(source = c("historical years", "Gaussian copula", "t copula (4 df)"),
                 p_both = c(mean(hist_trig[, "Jeddah"] & hist_trig[, "Makkah"]),
                            mean(U_g[, 1] > 0.8 & U_g[, 2] > 0.8), mean(U_t[, 1] > 0.8 & U_t[, 2] > 0.8)),
                 p_independent = p_trig^2)
fwrite(jm, file.path(OUT, "jeddah_makkah_joint.csv"))

# ---- Sensitivity: event-to-event variability of the affected share ------------
# The coefficient of variation (CV) of the affected share is an assumption with
# no data behind it, and it drives the tail. Same triggers (Gaussian copula),
# 250k portfolio, base share 3%.
cv_sens <- rbindlist(lapply(c(0.5, 1.0, 1.5), function(cv_) {
  P <- N_REF * PRICE
  g <- rowSums(losses(N_REF, TRIG$gauss, S_REF, CITIES$weight, cv = cv_)$L)
  sl <- stoploss(g, P)
  data.table(cv = cv_, el = mean(g), lr = mean(g) / P, p_lr_gt_100 = mean(g > P),
             var200 = var_q(g), var200_lr = var_q(g) / P,
             var200_net_sl = var_q(sl$net), sl_cost = ASSUME$sl_loading * mean(sl$rec),
             technical_price = solve_price(g, N_REF))
}))
fwrite(cv_sens, file.path(OUT, "portfolio_cv_sensitivity.csv"))

# ---- Figure: exceedance curve, 250k portfolio --------------------------------
for (LANG in LANGS) {
  cv <- curves[portfolio == "y2029"]
  cv[, measure := factor(measure, levels = c("gross", "cap", "stoploss"),
                         labels = tx(c("إجمالي دون حماية", "مع سقف لكل مدينة", "صافٍ بعد إعادة تأمين وقف الخسارة"),
                                     c("Gross, no protection", "With a cap per city", "Net of stop-loss reinsurance")))]
  p <- ggplot(cv, aes(rp, lr * 100, colour = measure)) +
    geom_hline(yintercept = 100, colour = COL$muted, linewidth = 0.4) +
    geom_vline(xintercept = 200, colour = COL$muted, linewidth = 0.4, linetype = "22") +
    geom_line(linewidth = 0.8) + geom_point(size = 1.8) +
    scale_colour_manual(values = c(COL$accent, COL$aqua, COL$blue)) +
    scale_x_log10(breaks = c(2, 5, 10, 20, 50, 100, 200, 500)) +
    scale_y_continuous(labels = function(x) paste0(x, "%")) +
    labs(title = tx("معدل الخسارة السنوي لمحفظة 250 ألف وثيقة عند فترات عودة مختلفة", "Annual loss ratio of a 250,000-policy portfolio at different return periods"),
         subtitle = tx(sprintf("سعر %d ريالاً، نسبة متضررين أساسية 3%%. الخط المتقطع: حدث مرة كل 200 سنة", PRICE),
                       sprintf("Price SAR %d, base affected share 3%%. Dashed line: the 1-in-200-year loss", PRICE)),
         x = tx("فترة العودة (سنوات، مقياس لوغاريتمي)", "Return period (years, log scale)"), y = tx("معدل الخسارة", "Loss ratio"),
         caption = tx(sprintf("نتائج محاكاة مونت كارلو: %s سنة محاكاة، بذرة ثابتة %d، اعتماد بين المدن من NASA POWER %d–%d", format(NS, big.mark = ","), SEED, min(YRS), max(YRS)),
                      sprintf("Monte Carlo simulation: %s simulated years, fixed seed %d, dependence between cities from NASA POWER %d–%d", format(NS, big.mark = ","), SEED, min(YRS), max(YRS)))) +
    theme_wadq(9)
  save_fig(p, "fig_portfolio_ep", 17, 9.5)
}
LANG <- "ar"

cat("Copula correlation (normal scores):\n"); print(round(R, 2)); print(jm)
cat(sprintf("\nTechnical price: design basis %.2f | historical basis %.2f | recommended %d\n", tp_design, tp_hist, PRICE)); str(price$at_recommended_price)
print(res[scenario == "base" & copula == "gauss", .(portfolio, policies, el_pp = round(el_pp, 1), lr = round(lr, 3), var200 = round(var200 / 1e6, 2), var200_lr = round(var200_lr, 2), p_cap_binds = round(p_cap_binds, 3), var200_net_sl = round(var200_net_sl / 1e6, 2), sl_cost = round(sl_cost / 1e6, 2), price_capital_net = round(price_capital_net, 1))])
print(cv_sens)
