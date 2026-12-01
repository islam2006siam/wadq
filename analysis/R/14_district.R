# 14_district.R — Jeddah by district: price relativities, adverse selection, and
# a district-level threshold map.
#  A. Relativities (assumptions, DISTRICT in 00b_config2.R). Two signals:
#       - flood history: the district is named among the areas flooded in 2009 or 2011;
#       - local relief: the elevation of the district centre against the mean of
#         a 2 km neighbourhood (Copernicus DEM GLO-90). A centre well below its
#         surroundings collects water; one well above sheds it.
#     relativity = flood-history factor x relief factor, capped, then scaled so
#     that the mean over the districts is 1 (equal weights: vehicle counts by
#     district are not available). It multiplies the affected share and the price.
#  B. Adverse selection: what the loss ratio becomes at ONE price for the whole
#     city when buyers come mostly from the high-relativity districts.
#  C. District thresholds: 5-year level of the annual maximum daily rainfall in
#     each CHIRPS cell (0.05 degree, 2001-2025) over Jeddah, expressed relative to
#     the mean of the cells and applied to the city threshold of the settlement
#     index. CHIRPS is satellite-derived and smooth in arid coastal areas: this
#     is a proof of method, not the live district index.
source("R/00_config.R"); source("R/plot_theme.R")
suppressPackageStartupMessages(library(extRemes))

PRICE <- get_price(); pj <- fromJSON(file.path(OUT, "price.json"))
elev  <- function(f) as.numeric(fromJSON(file.path(RAW, "elevation", f))$elevation)

# ---- A. Relativities -------------------------------------------------------------
D  <- copy(JED_DISTRICTS)
D[, elev_m := elev("elevation_jeddah_districts.json")]
NB <- fread(file = file.path(RAW, "elevation", "elevation_jeddah_nb_points.csv"))
NB[, elev_m := unlist(lapply(sort(unique(chunk)), function(k) elev(sprintf("elevation_jeddah_nb_%d.json", k))))]
D  <- merge(D, NB[, .(nb_mean = mean(elev_m), nb_min = min(elev_m), nb_max = max(elev_m)), by = district], by = "district", sort = FALSE)
D[, relief_m := elev_m - nb_mean]
D[, flood := flood09 | flood11]
D[, f_flood := ifelse(flood, DISTRICT$rel_flood_history, 1)]
D[, f_relief := fifelse(relief_m <= DISTRICT$low_m, DISTRICT$rel_low, fifelse(relief_m >= DISTRICT$high_m, DISTRICT$rel_high, 1))]
D[, raw := pmin(pmax(f_flood * f_relief, DISTRICT$rel_cap[1]), DISTRICT$rel_cap[2])]
D[, rel := raw / mean(raw)]
base_share <- ASSUME$share_scen[["base"]]
D[, `:=`(affected_share = base_share * rel, price_district = round(PRICE * rel / 5) * 5)]
D[, band := fifelse(rel >= 1.25, "high", fifelse(rel <= 0.8, "low", "medium"))]
fwrite(D[, .(district, district_ar, lat, lon, elev_m, nb_mean = round(nb_mean, 1), relief_m = round(relief_m, 1), flood09, flood11,
             f_flood, f_relief, rel = round(rel, 3), affected_share = round(affected_share, 4), price_district, band)],
       file.path(OUT, "district_relativities.csv"))

# ---- B. Adverse selection ---------------------------------------------------------
# Expected claims per policy are proportional to the affected share, so the loss
# ratio at one city price scales with the mean relativity of the buyers.
lr0 <- pj$at_recommended_price$expected_loss_ratio
mixes <- list("Buyers spread evenly over the districts (as priced)" = rep(1, nrow(D)),
              "Take-up proportional to the relativity" = D$rel,
              "Take-up proportional to the relativity squared" = D$rel^2,
              "Buyers only in districts with a flood history" = as.numeric(D$flood))
mix_ar <- c("المشترون موزعون بالتساوي على الأحياء (أساس التسعير)", "الإقبال متناسب مع معامل الحي", "الإقبال متناسب مع مربع معامل الحي", "المشترون من الأحياء التي غمرتها السيول فقط")
adv <- rbindlist(lapply(seq_along(mixes), function(i) {
  w <- mixes[[i]] / sum(mixes[[i]]); m <- sum(w * D$rel)
  data.table(mix = names(mixes)[i], mix_ar = mix_ar[i], mean_rel = m, affected_share = base_share * m,
             lr_one_price = lr0 * m, lr_district_price = lr0 * m / sum(w * D$price_district / PRICE),
             share_buyers_flood_history = sum(w[D$flood]), price_needed_one_price = PRICE * m)
}))
fwrite(adv, file.path(OUT, "district_adverse_selection.csv"))

# ---- C. District thresholds from the CHIRPS grid ------------------------------------
G <- copy(JED_GRID); G[, elev_m := elev("elevation_jeddah_grid.json")]
YRS <- CHIRPS_YEARS
cell <- rbindlist(lapply(seq_len(nrow(G)), function(i) {
  d <- fread(file = file.path(RAW, "chirps", sprintf("chirps_jed_%.3f_%.3f.csv", G$lat[i], G$lon[i])))
  d[, date := as.IDate(date)]
  am <- d[year(date) %in% YRS, .(am = max(mm, na.rm = TRUE)), by = .(year = year(date))]$am
  if (!all(is.finite(am)) || sum(am > 0) < 15) return(data.table(lat = G$lat[i], lon = G$lon[i], rl5 = NA_real_, mean_am = NA_real_, method = "no data"))
  f <- try(fevd(am, type = "GEV", method = "MLE"), silent = TRUE)
  ok <- !inherits(f, "try-error") && all(is.finite(f$results$par))
  if (!ok) f <- fevd(am, type = "GEV", method = "Lmoments")
  p <- distill(f)[c("location", "scale", "shape")]
  data.table(lat = G$lat[i], lon = G$lon[i], rl5 = as.numeric(qevd(0.8, loc = p[1], scale = p[2], shape = p[3], type = "GEV")), mean_am = mean(am), method = f$method)
}))
G <- merge(G, cell, by = c("lat", "lon"))
G[, land := elev_m > 0 & is.finite(rl5)]
T_city <- fread(file.path(OUT, "return_levels.csv"))[source == SETTLE$source & index == SETTLE$index & T == 5 & city == "Jeddah"]$est
G[land == TRUE, `:=`(factor = rl5 / mean(rl5))]
G[, thr_settle := T_city * factor]                    # district threshold on the scale of the settlement index (estimate)
fwrite(G[, .(lat, lon, elev_m, chirps_rl5 = round(rl5, 1), method, land, factor = round(factor, 3), thr_settle = round(thr_settle, 1))], file.path(OUT, "district_threshold_grid.csv"))
nearest <- function(la, lo) { g <- G[land == TRUE]; g[which.min((lat - la)^2 + (lon - lo)^2)] }
DT <- D[, { g <- nearest(lat, lon); .(cell_lat = g$lat, cell_lon = g$lon, chirps_rl5 = g$rl5, factor = g$factor, thr_settle = g$thr_settle) }, by = .(district, district_ar, lat, lon)]
fwrite(DT[, .(district, district_ar, lat, lon, cell_lat, cell_lon, chirps_rl5 = round(chirps_rl5, 1), factor = round(factor, 3), thr_settle = round(thr_settle, 1))],
       file.path(OUT, "district_thresholds.csv"))
summ <- list(city_threshold = T_city, cells = nrow(G), land_cells = sum(G$land), districts = nrow(D),
             thr_min = min(DT$thr_settle), thr_max = max(DT$thr_settle), thr_spread = max(DT$thr_settle) / min(DT$thr_settle) - 1,
             factor_min = min(G[land == TRUE]$factor), factor_max = max(G[land == TRUE]$factor),
             chirps_rl5_min = min(G[land == TRUE]$rl5), chirps_rl5_max = max(G[land == TRUE]$rl5),
             district_min = DT[which.min(thr_settle)]$district, district_max = DT[which.max(thr_settle)]$district,
             rel_min = min(D$rel), rel_max = max(D$rel), n_flood_districts = sum(D$flood), n_low = sum(D$f_relief > 1), n_high = sum(D$f_relief < 1),
             price_min = min(D$price_district), price_max = max(D$price_district), lr_one_price_evenly = adv$lr_one_price[1],
             lr_one_price_flood_only = adv$lr_one_price[4], lr_one_price_proportional = adv$lr_one_price[2])
save_json(summ, file.path(OUT, "district.json"))

# ---- Figures --------------------------------------------------------------------------
for (LANG in LANGS) {
  d <- copy(D); d[, lab := if (LANG == "ar") district_ar else district]
  d[, lab := factor(lab, levels = lab[order(rel)])]
  d[, k := factor(fifelse(flood, tx("ورد ضمن المناطق المغمورة في 2009 أو 2011", "Named among the areas flooded in 2009 or 2011"), tx("لم يرد", "Not named")),
                  levels = c(tx("ورد ضمن المناطق المغمورة في 2009 أو 2011", "Named among the areas flooded in 2009 or 2011"), tx("لم يرد", "Not named")))]
  p <- ggplot(d, aes(rel, lab, fill = k)) + geom_col(width = 0.7) +
    geom_vline(xintercept = 1, colour = COL$ink2, linewidth = 0.4, linetype = "22") +
    geom_text(aes(label = sprintf(tx("%d ريالاً", "SAR %d"), price_district)), hjust = -0.15, size = 2.6, family = FONT, colour = COL$ink2) +
    scale_fill_manual(values = c(COL$accent, COL$blue)) + scale_x_continuous(expand = expansion(mult = c(0, 0.12))) +
    labs(title = tx("معامل السعر لكل حي في جدة (افتراض)", "Price relativity of each Jeddah district (assumption)"),
         subtitle = tx(sprintf("1 = متوسط المدينة. الرقم بجانب كل عمود: سعر الحي إذا كان سعر المدينة %d ريالاً", PRICE),
                       sprintf("1 = city average. The figure beside each bar: the district price when the city price is SAR %d", PRICE)),
         x = tx("المعامل", "Relativity"), y = NULL,
         caption = tx("الارتفاعات من نموذج Copernicus DEM GLO-90 (مرصودة)، وتاريخ السيول من المصادر المنشورة. المعاملات افتراضات تُستبدل بمطالبات فعلية وخرائط الأمانة",
                      "Elevation: Copernicus DEM GLO-90 (observed). Flood history: published accounts. The relativities are assumptions, to be replaced by claims and municipal flood maps")) +
    theme_wadq(9)
  save_fig(p, "fig_district_rel", 17, 12)

  g <- G[land == TRUE]
  dl <- copy(DT); dl[, lab := if (LANG == "ar") district_ar else district]
  p2 <- ggplot(g, aes(lon, lat)) + geom_tile(aes(fill = thr_settle), colour = "white", linewidth = 0.4) +
    geom_text(aes(label = sprintf("%.0f", thr_settle)), size = 2.3, family = FONT, colour = COL$ink, vjust = 1.9, alpha = 0.75) +
    geom_point(data = dl, colour = COL$ink, size = 0.9) +
    geom_text(data = dl, aes(label = lab), size = 2.25, family = FONT, colour = COL$ink, vjust = -0.7, check_overlap = TRUE) +
    scale_fill_gradient(low = "#e8f1fd", high = COL$blue, name = NULL) +
    coord_fixed(ratio = 1 / cos(21.55 * pi / 180), expand = FALSE) +
    labs(title = tx("عتبة السنوات الخمس لكل خلية في جدة (تقدير)", "Five-year threshold by cell, Jeddah (estimate)"),
         subtitle = tx(sprintf("ملم في 24 ساعة. عتبة المدينة على مؤشر التسوية (%.1f ملم) مضروبة في معامل الخلية
من شبكة CHIRPS بدقة 5 كم. النقاط: مراكز الأحياء (تقريبية)", T_city),
                       sprintf("mm in 24 hours. The city threshold on the settlement index (%.1f mm) times the cell factor
from the 5 km CHIRPS grid. Points: district centres (approximate)", T_city)),
         x = tx("خط الطول", "Longitude"), y = tx("خط العرض", "Latitude"),
         caption = caption_src(tx("CHIRPS v2.0 اليومي (مشتق من الأقمار والمحطات) وNASA POWER", "CHIRPS v2.0 daily (satellite and gauges) and NASA POWER"), sprintf("%d–%d", min(YRS), max(YRS)), "modelled")) +
    theme_wadq(9) + theme(legend.position = "right", panel.grid.major = element_blank())
  save_fig(p2, "fig_district_thresholds", 15, 15.5)
}
LANG <- "ar"
print(D[order(-rel), .(district, elev_m, relief_m = round(relief_m, 1), flood, f_relief, rel = round(rel, 2), price_district)]); print(adv[, .(mix, mean_rel = round(mean_rel, 2), lr_one_price = round(lr_one_price, 2), lr_district_price = round(lr_district_price, 2))])
print(dcast(G, lat ~ lon, value.var = "thr_settle")[order(-lat)]); str(summ)
