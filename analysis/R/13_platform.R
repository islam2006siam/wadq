# 13_platform.R — break-even of the platform.
# Revenue: the platform fee (15% of premium). Costs: assumptions in PLATFORM
# (00b_config2.R): a fixed annual cost by stage, a cost per policy in force and
# a cost per paid claim. Paid claims per policy = observed trigger frequency x
# base affected share. Nothing here is a measured cost.
source("R/00_config.R")

PRICE <- get_price(); fee <- MAIN_FILE$platform_fee
burn  <- fromJSON(file.path(OUT, "burn_summary.json"))
claims_pp <- burn$weighted_burn_freq * ASSUME$share_scen[["base"]]          # paid claims per policy a year
var_pp <- PLATFORM$var_per_policy + PLATFORM$var_per_claim * claims_pp
contrib <- fee * PRICE - var_pp                                              # contribution per policy
pol <- MAIN_FILE$portfolios[PLATFORM$stages]
tab <- data.table(stage = PLATFORM$stages, policies = as.numeric(pol), premium = pol * PRICE, revenue = fee * pol * PRICE,
                  variable_cost = var_pp * pol, fixed_cost = PLATFORM$fixed_cost[PLATFORM$stages])
tab[, `:=`(result = revenue - variable_cost - fixed_cost, breakeven_policies = fixed_cost / contrib)]
tab[, `:=`(result_fixed_low = revenue - variable_cost - PLATFORM$fixed_low * fixed_cost,
           result_fixed_high = revenue - variable_cost - PLATFORM$fixed_high * fixed_cost,
           breakeven_low = PLATFORM$fixed_low * fixed_cost / contrib, breakeven_high = PLATFORM$fixed_high * fixed_cost / contrib)]
fwrite(tab, file.path(OUT, "platform_breakeven.csv"))
# break-even fee: the share of premium at which each stage covers its costs
tab[, breakeven_fee := (fixed_cost + variable_cost) / premium]
summ <- list(price = PRICE, fee = fee, fee_per_policy = fee * PRICE, variable_cost_per_policy = var_pp, contribution_per_policy = contrib,
             claims_per_policy = claims_pp, first_stage_in_profit = tab[result > 0]$stage[1],
             breakeven_policies_at_2029_cost = tab[stage == "y2029"]$breakeven_policies,
             breakeven_policies_at_2030_cost = tab[stage == "y2030"]$breakeven_policies,
             tpl_share_at_breakeven_2030 = tab[stage == "y2030"]$breakeven_policies / 8.25e6,
             cumulative_result_to_2030 = sum(tab[stage %in% c("sandbox", "y2029", "y2030")]$result))
save_json(summ, file.path(OUT, "platform.json"))
fwrite(tab, file.path(OUT, "platform_breakeven.csv"))
print(tab[, .(stage, policies, revenue = round(revenue / 1e6, 2), variable = round(variable_cost / 1e6, 2), fixed = round(fixed_cost / 1e6, 2),
              result = round(result / 1e6, 2), breakeven = round(breakeven_policies), breakeven_fee = round(breakeven_fee, 3))]); str(summ)
