# 09b_engine_flow.R — one diagram of the trigger engine: what goes in, what it
# does (six steps, in order), and what comes out. Arabic and English.
# It mirrors wadq_engine.R step by step:
#   wadq_monitor (steps 1-2) -> wadq_alerts (3) -> wadq_settle (4-5) -> ledger (6).
# The window, the confirmation deadline and the tier amounts are read from the
# engine, and the Jeddah threshold from outputs/return_levels.csv.
source("R/00_config.R"); source("R/plot_theme.R"); source("R/wadq_engine.R", encoding = "UTF-8")
suppressPackageStartupMessages(library(grid))

rl  <- fread(file.path(OUT, "return_levels.csv"))
T24 <- rl[source == SETTLE$source & index == SETTLE$index & city == "Jeddah" & T == 5]$est
stopifnot(length(T24) == 1, SETTLE$index == "24h rolling", nrow(WADQ_TIERS) == 3)
HRS <- WADQ_CONFIRM_HOURS
PAY <- formatC(WADQ_TIERS$payout, format = "d", big.mark = ",")

# Same drawing helpers as 09_diagrams.R.
open_png <- function(name, w, h) agg_png(file.path(fig_dir(), paste0(name, ".png")), width = w, height = h, units = "cm", res = 220, background = "white")
txt <- function(label, x, y, size = 9, col = COL$ink, face = 1, just = "centre", ...)
  grid.text(label, x, y, just = just, gp = gpar(fontfamily = FONT, fontsize = size, col = col, fontface = face), ...)
box <- function(x, y, w, h, fill = "#f4f8fd", border = COL$blue, r = 0.12, lwd = 1)
  grid.roundrect(x, y, w, h, r = unit(r, "snpc"), gp = gpar(fill = fill, col = border, lwd = lwd))
arrow_seg <- function(x0, y0, x1, y1, col = COL$ink2)
  grid.segments(x0, y0, x1, y1, arrow = arrow(length = unit(1.6, "mm"), type = "closed"), gp = gpar(col = col, fill = col, lwd = 1))
mx   <- function(x) if (LANG == "ar") x else 1 - x            # Arabic reads right to left; English is the mirror image
side <- function() if (LANG == "ar") "right" else "left"

for (LANG in LANGS) {
  # row = the engine step the item belongs to
  inputs <- tx(list(
    list(1, "المطر بالساعة", "قراءة لكل منطقة، كل ساعة"),
    list(2, "عتبة المنطقة", sprintf("فترة عودة 5 سنوات؛ جدة %.1f ملم", T24)),
    list(3, "الوثائق السارية", "المنطقة ومدة السريان"),
    list(4, "تأكيد العميل", "صورتان ونتيجة فحصهما")),
    list(
    list(1, "Hourly rainfall", "One reading per area, every hour"),
    list(2, "Area threshold", sprintf("5-year return level; Jeddah %.1f mm", T24)),
    list(3, "Active policies", "Area and cover period"),
    list(4, "Customer confirmation", "Two photos and their check result")))
  steps <- tx(list(
    c("1. يجمع", "مطر آخر 24 ساعة في المنطقة، ويعيد الحساب كل ساعة"),
    c("2. يقارن", "أول ساعة يبلغ فيها المجموع العتبة تُسجَّل «حدثاً»، ودونها لا يحدث شيء"),
    c("3. ينبّه", sprintf("كل وثيقة سارية في المنطقة، مع مهلة %d ساعة للتأكيد", HRS)),
    c("4. يفحص", "الوثيقة والمنطقة والمهلة واللوحة ومكان الصورة ووقتها والشريحة والتكرار"),
    c("5. يصرف", "مبلغ الشريحة الثابت، إذا نجحت الفحوص كلها"),
    c("6. يسجّل", "كل قرار قيدٌ في سجل متسلسل ببصمات SHA-256")),
    list(
    c("1. Adds up", "Rain over the last 24 hours in the area, recalculated every hour"),
    c("2. Compares", "Total reaches the threshold: an “event” starts. Below it: nothing"),
    c("3. Alerts", sprintf("Every active policy in the area, with %d hours to confirm", HRS)),
    c("4. Checks", "Policy, area, deadline, plate, photo location, tier, duplicate"),
    c("5. Pays", "The fixed tier amount, if every check passes"),
    c("6. Records", "Every decision goes into a ledger chained with SHA-256 hashes")))
  outputs <- tx(list(
    list(3, "تنبيه للعميل", "«تحقق المحفّز في حيّك»"),
    list(4, "رفض مع السبب", "أو إحالة إلى مراجع بشري"),
    list(5, "تعويض ورسالة", sprintf("%s أو %s أو %s ريال", PAY[1], PAY[2], PAY[3])),
    list(6, "سجل علني", "يستطيع أي طرف التحقق منه")),
    list(
    list(3, "Customer alert", "“The trigger is met in your district”"),
    list(4, "Rejection with the reason", "or referral to human review"),
    list(5, "Payout and message", sprintf("SAR %s, %s or %s", PAY[1], PAY[2], PAY[3])),
    list(6, "Public ledger", "Anyone can re-verify it")))

  open_png("fig_engine_flow", 17, 10.5)
  txt(tx("المحرك في صورة واحدة: ما يدخل، وما يفعله، وما يخرج", "The engine in one picture: what goes in, what it does, what comes out"),
      mx(0.98), 0.955, 12, face = 2, just = side())
  yr <- seq(0.775, 0.165, length.out = 6); bh <- 0.1
  xi <- 0.865; xe <- 0.5; xo <- 0.135; ws <- 0.23; we <- 0.40
  txt(tx("المدخلات", "Inputs"), mx(xi), 0.872, 9.5, COL$ink2, face = 2)
  txt(tx("المحرك: ست خطوات بالترتيب", "The engine: six steps, in order"), mx(xe), 0.872, 9.5, COL$ink2, face = 2)
  txt(tx("المخرجات", "Outputs"), mx(xo), 0.872, 9.5, COL$ink2, face = 2)

  for (i in seq_along(steps)) {
    box(mx(xe), yr[i], we, bh, fill = "#eaf3ec", border = COL$aqua)
    txt(steps[[i]][1], mx(xe + we / 2 - 0.015), yr[i] + 0.02, 9.5, face = 2, just = side())
    txt(steps[[i]][2], mx(xe + we / 2 - 0.015), yr[i] - 0.022, if (LANG == "ar") 7.3 else 6.4, COL$ink2, just = side())
    if (i < 6) arrow_seg(mx(xe), yr[i] - bh / 2, mx(xe), yr[i + 1] + bh / 2)
  }
  side_box <- function(it, x, fill, border) {
    y <- yr[it[[1]]]
    box(mx(x), y, ws, bh, fill = fill, border = border)
    txt(it[[2]], mx(x), y + 0.02, if (LANG == "ar") 9 else 8.2, face = 2)
    txt(it[[3]], mx(x), y - 0.022, if (LANG == "ar") 7.3 else 6.4, COL$ink2)
    y
  }
  for (it in inputs)  { y <- side_box(it, xi, "#f4f8fd", COL$blue);   arrow_seg(mx(xi - ws / 2), y, mx(xe + we / 2), y) }
  for (it in outputs) { y <- side_box(it, xo, "#fbe6ee", COL$accent); arrow_seg(mx(xe - we / 2), y, mx(xo + ws / 2), y) }

  txt(tx("الخطوات 1 إلى 3 هي الشرط الأول (المطر)، والخطوتان 4 و5 هما الشرط الثاني (تأكيد الضرر). لا يُصرف شيء إلا بالشرطين معاً",
         "Steps 1 to 3 are the first condition (rain); steps 4 and 5 are the second (damage confirmed). Nothing is paid without both"),
      mx(0.98), 0.062, 7.5, COL$ink2, just = side())
  txt(tx("في إعادة التشغيل الحالية: المطر من NASA POWER بالساعة (بيانات نموذجية)، والوثائق والتأكيدات بيانات اختبار",
         "In the current replay: rainfall is NASA POWER hourly (modelled data); policies and confirmations are test inputs"),
      mx(0.98), 0.026, 7.5, COL$ink2, just = side())
  dev.off()
}
LANG <- "ar"
cat("Engine flow diagram written.\n")
