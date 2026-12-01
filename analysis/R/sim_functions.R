# sim_functions.R — loss simulation and price functions shared by 05_portfolio_price.R.
# They use the globals NS (simulated years), nc (cities), LR_T (target loss ratio), ASSUME and TIERS.
beta_ab <- function(m, cv) { v <- (cv * m)^2; k <- m * (1 - m) / v - 1; c(a = m * k, b = (1 - m) * k) }

# Gross losses by city (NS x cities) for one portfolio. Independent of the price.
losses <- function(N, trig, share, cities_w, cv = ASSUME$share_cv) {
  w  <- cities_w / sum(cities_w); Nc <- round(N * w)
  ab <- beta_ab(share, cv)
  S  <- matrix(rbeta(NS * nc, ab["a"], ab["b"]), NS, nc)
  K  <- matrix(rbinom(NS * nc, rep(Nc, each = NS), S), NS, nc) * (trig > 0)
  m  <- ASSUME$tier_mix
  n1 <- matrix(rbinom(length(K), K, m[1]), NS)
  n2 <- matrix(rbinom(length(K), K - n1, m[2] / (1 - m[1])), NS)
  n3 <- K - n1 - n2
  # trig is TRUE/FALSE (first pass) or a payout level in [0, 1] (0.5 = half the tier amount)
  list(L = (n1 * TIERS$payout[1] + n2 * TIERS$payout[2] + n3 * TIERS$payout[3]) * trig, Nc = Nc)
}
stoploss <- function(L, P) {
  a <- ASSUME$sl_attach_lr * P; x <- ASSUME$sl_exit_lr * P
  rec <- pmin(pmax(L - a, 0), x - a); list(net = L - rec, rec = rec)
}
var_q <- function(x, q = 0.995) as.numeric(quantile(x, q, type = 7))
tvar  <- function(x, q = 0.995) mean(x[x >= var_q(x, q)])

# ---- Technical price ----------------------------------------------------------
# g: gross annual losses of a portfolio of N policies; price: annual price per policy
price_parts <- function(g, N, price) {
  P <- N * price; sl <- stoploss(g, P)
  el <- mean(g) / N; rec <- mean(sl$rec) / N
  cap <- (var_q(sl$net) - mean(sl$net)) / N
  list(expected_claims = el, expected_recovery = rec, reinsurance_premium = ASSUME$sl_loading * rec,
       reinsurance_net_cost = (ASSUME$sl_loading - 1) * rec, capital = cap, capital_cost = ASSUME$coc * cap,
       risk_cost = el + (ASSUME$sl_loading - 1) * rec + ASSUME$coc * cap,
       technical_price = (el + (ASSUME$sl_loading - 1) * rec + ASSUME$coc * cap) / LR_T)
}
solve_price <- function(g, N) uniroot(function(p) price_parts(g, N, p)$technical_price - p, c(5, 500), tol = 1e-6)$root
