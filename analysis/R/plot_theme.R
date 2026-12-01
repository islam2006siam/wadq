# plot_theme.R — one look for every figure, in two languages.
# Every figure is drawn twice: Arabic (figures/) and English (figures/en/).
# Arabic text is shaped by HarfBuzz through the ragg device (textshaping), with
# Arial, which ships with Windows and macOS. Colours: validated reference
# palette (slots 1-3), neutral ink.
suppressPackageStartupMessages({ library(ggplot2); library(ragg); library(scales) })

COL <- list(blue = "#2a78d6", accent = "#d6336c", aqua = "#1baf7a",
            ink = "#0b0b0b", ink2 = "#52514e", muted = "#8a8984",
            grid = "#e6e5e1", band = "#cde2fb", surface = "#ffffff")
FONT <- "Arial"

# ---- language switch ----------------------------------------------------------
LANGS <- c("ar", "en")
LANG  <- "ar"                                   # set inside `for (LANG in LANGS)` loops
tx    <- function(ar, en) if (LANG == "ar") ar else en
fig_dir <- function() { d <- if (LANG == "ar") FIG else file.path(FIG, "en"); dir.create(d, showWarnings = FALSE, recursive = TRUE); d }

theme_wadq <- function(base = 10) {
  hj <- if (LANG == "ar") 1 else 0
  theme_minimal(base_size = base, base_family = FONT) %+replace%
    theme(
      plot.title    = element_text(face = "bold", size = base + 2, hjust = hj, colour = COL$ink, margin = margin(b = 4)),
      plot.subtitle = element_text(size = base, hjust = hj, colour = COL$ink2, margin = margin(b = 6)),
      plot.caption  = element_text(size = base - 2, hjust = hj, colour = COL$ink2, margin = margin(t = 6)),
      axis.title    = element_text(size = base, colour = COL$ink2),
      axis.text     = element_text(size = base - 1, colour = COL$ink2),
      strip.text    = element_text(size = base, face = "bold", colour = COL$ink),
      panel.grid.minor = element_blank(),
      panel.grid.major = element_line(colour = COL$grid, linewidth = 0.3),
      legend.position = "top", legend.justification = if (LANG == "ar") "right" else "left",
      legend.text   = element_text(size = base - 1, colour = COL$ink2),
      legend.title  = element_blank(),
      plot.background = element_rect(fill = COL$surface, colour = NA),
      plot.margin = margin(8, 10, 6, 10)
    )
}

save_fig <- function(p, name, w = 16, h = 9.5) {
  f <- file.path(fig_dir(), paste0(name, ".png"))
  ggsave(f, p, device = agg_png, width = w, height = h, units = "cm", dpi = 220, bg = COL$surface)
  invisible(f)
}

# Dates. Arabic: "24 نوفمبر 2022" (hyphenated numeric dates are reordered by the
# bidi algorithm inside Arabic text, so month names are used). English: "24 November 2022".
MONTHS_AR <- c("يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر")
MONTHS_EN <- c("January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December")
date_ar  <- function(d) { d <- as.Date(d); sprintf("%d %s %d", as.integer(format(d, "%d")), MONTHS_AR[as.integer(format(d, "%m"))], as.integer(format(d, "%Y"))) }
date_lab <- function(d) { d <- as.Date(d); sprintf("%d %s %d", as.integer(format(d, "%d")), (if (LANG == "ar") MONTHS_AR else MONTHS_EN)[as.integer(format(d, "%m"))], as.integer(format(d, "%Y"))) }
# Facet levels: right-to-left reading in Arabic (first item at the top right), natural order in English.
rtl_levels <- function(x, ncol) unname(unlist(lapply(split(x, ceiling(seq_along(x) / ncol)), rev)))
ord_levels <- function(x, ncol) if (LANG == "ar") rtl_levels(x, ncol) else x
city_names <- function() setNames(if (LANG == "ar") CITIES$city_ar else CITIES$city, CITIES$city)

# Label used on every chart: dataset, period, and data nature.
caption_src <- function(dataset, period, nature) {
  nat <- if (LANG == "ar") c(observed = "بيانات مرصودة", modelled = "بيانات نموذجية", simulated = "نتائج محاكاة")
         else c(observed = "observed data", modelled = "modelled data", simulated = "simulation results")
  if (LANG == "ar") sprintf("المصدر: %s  |  الفترة: %s  |  %s", dataset, period, nat[[nature]])
  else sprintf("Source: %s  |  Period: %s  |  %s", dataset, period, nat[[nature]])
}
