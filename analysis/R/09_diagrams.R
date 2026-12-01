# 09_diagrams.R — user journey, architecture and roadmap (Arabic and English),
# and three screen mockups (Arabic only: the app is Arabic; labelled «تصميم مبدئي»).
source("R/00_config.R"); source("R/plot_theme.R")
suppressPackageStartupMessages(library(grid))
PRICE <- get_price()

open_png <- function(name, w, h) agg_png(file.path(fig_dir(), paste0(name, ".png")), width = w, height = h, units = "cm", res = 220, background = "white")
txt <- function(label, x, y, size = 9, col = COL$ink, face = 1, just = "centre", ...)
  grid.text(label, x, y, just = just, gp = gpar(fontfamily = FONT, fontsize = size, col = col, fontface = face), ...)
box <- function(x, y, w, h, fill = "#f4f8fd", border = COL$blue, r = 0.12, lwd = 1)
  grid.roundrect(x, y, w, h, r = unit(r, "snpc"), gp = gpar(fill = fill, col = border, lwd = lwd))
arrow_seg <- function(x0, y0, x1, y1, col = COL$ink2)
  grid.segments(x0, y0, x1, y1, arrow = arrow(length = unit(1.6, "mm"), type = "closed"), gp = gpar(col = col, fill = col, lwd = 1))
# Arabic layouts read right-to-left; English layouts are their mirror image.
mx   <- function(x) if (LANG == "ar") x else 1 - x
side <- function() if (LANG == "ar") "right" else "left"       # the side where reading starts

for (LANG in LANGS) {
  # ---- 1. User journey: ten steps in two rows ---------------------------------
  steps <- tx(c("العرض", "التحقق", "التسعير", "الإصدار", "الوقاية", "التفعيل", "التأكيد", "الدفع", "الشفافية", "بعد الحدث"),
              c("Offer", "Identity", "Price", "Issue", "Prevention", "Trigger", "Confirmation", "Payment", "Transparency", "After the event"))
  detail <- tx(c("خيار «حماية المطر» عند شراء وثيقة ضد الغير", "النفاذ الوطني وجلب بيانات المركبة والعنوان",
                 "سعر فوري بحسب الحي", "ملحق رقمي ورمز استجابة سريعة وتسجيل الآيبان",
                 "مراقبة المطر كل 15 دقيقة وتنبيه قبل العاصفة",
                 "رسالة: تحقق المحفّز في حيّك", "صورتان خلال 72 ساعة وتحقق آلي",
                 "تحويل فوري، المستهدف أقل من 60 دقيقة", "سجل علني لقراءات المؤشر وقرارات التفعيل",
                 "تحديث لوحة الشركة والهيئة وعرض الترقية"),
               c("“Rain cover” option when buying a third-party policy", "National single sign-on; vehicle and address fetched",
                 "Instant price by district", "Digital add-on with QR code; bank account registered",
                 "Rain checked every 15 minutes; alert before the storm",
                 "Message: the trigger is met in your district", "Two photos within 72 hours, checked automatically",
                 "Instant transfer; target under 60 minutes", "Public ledger of index readings and trigger decisions",
                 "Insurer and regulator dashboards updated; upgrade offered"))
  open_png("fig_journey", 17, 8.2)
  txt(tx("رحلة العميل في عشر خطوات: من الشراء إلى التعويض", "The customer journey in ten steps: from purchase to payout"), mx(0.98), 0.95, 12, face = 2, just = side())
  xs <- mx(seq(0.885, 0.115, length.out = 5)); ys <- c(0.66, 0.24); dx <- if (LANG == "ar") -1 else 1
  for (i in 1:10) {
    r <- (i - 1) %/% 5 + 1; k <- (i - 1) %% 5 + 1
    x <- if (r == 1) xs[k] else xs[6 - k]           # the second row snakes back
    hl <- i %in% c(6, 7, 8)
    box(x, ys[r], 0.17, 0.3, fill = if (hl) "#fbe6ee" else "#f4f8fd", border = if (hl) COL$accent else COL$blue)
    txt(sprintf("%d. %s", i, steps[i]), x, ys[r] + 0.085, if (LANG == "ar") 9.5 else 8.8, face = 2)
    grid.text(paste(strwrap(detail[i], if (LANG == "ar") 26 else 24), collapse = "\n"), x, ys[r] - 0.04,
              gp = gpar(fontfamily = FONT, fontsize = 7.3, col = COL$ink2, lineheight = 1.05))
    if (i < 10 && i != 5) {
      x2 <- if (r == 1) xs[k + 1] else xs[6 - k - 1]
      s <- if (r == 1) dx else -dx
      arrow_seg(x + s * 0.087, ys[r], x2 - s * 0.087, ys[r])
    }
  }
  arrow_seg(xs[5], ys[1] - 0.152, xs[5], ys[2] + 0.152)
  txt(tx("الخطوات المظللة هي المحفّز المزدوج: مؤشر موضوعي ثم تأكيد التعرّض ثم الصرف",
         "The highlighted steps are the double trigger: an objective index, then exposure confirmation, then payment"), mx(0.98), 0.035, 7.5, COL$ink2, just = side())
  dev.off()

  # ---- 2. Architecture: six layers and national integrations ------------------
  open_png("fig_architecture", 17, 10.5)
  txt(tx("البنية التقنية: ست طبقات وتكاملات وطنية", "Architecture: six layers and national integrations"), mx(0.98), 0.955, 12, face = 2, just = side())
  layers <- tx(list(
    c("واجهة العميل", "تطبيق ويب عربي للجوال، تنبيهات واتساب"),
    c("محرك المؤشر", "قراءة المطر كل 15 دقيقة ومقارنتها بعتبة الحي"),
    c("المحرك الاكتواري", "عتبات فترة العودة، التسعير، محاكاة التراكم (R)"),
    c("التحقق بالذكاء الاصطناعي", "قراءة اللوحة، تصنيف الشريحة، فحص الوقت والموقع"),
    c("الدفع والسجل", "أمر الصرف، سجل متسلسل ببصمات SHA-256"),
    c("لوحات المتابعة", "لوحة شركة التأمين ولوحة الجهة التنظيمية")),
    list(
    c("Customer interface", "Arabic mobile web app; WhatsApp alerts"),
    c("Index engine", "Reads rainfall every 15 minutes; compares with the district threshold"),
    c("Actuarial engine", "Return-level thresholds, pricing, accumulation simulation (R)"),
    c("AI verification", "Plate reading, damage tier, time and location checks"),
    c("Payment and ledger", "Payment order; ledger chained with SHA-256 hashes"),
    c("Dashboards", "Insurer dashboard and regulator dashboard")))
  yl <- seq(0.8, 0.17, length.out = 6)
  for (i in seq_along(layers)) {
    box(mx(0.66), yl[i], 0.5, 0.1, fill = if (i == 2 || i == 3) "#eaf3ec" else "#f4f8fd", border = if (i == 2 || i == 3) COL$aqua else COL$blue)
    txt(layers[[i]][1], mx(0.895), yl[i] + 0.018, 9.5, face = 2, just = side())
    txt(layers[[i]][2], mx(0.895), yl[i] - 0.024, 7.5, COL$ink2, just = side())
    if (i < 6) arrow_seg(mx(0.66), yl[i] - 0.05, mx(0.66), yl[i + 1] + 0.05)
  }
  ints <- tx(list(c("النفاذ الوطني", 1), c("يقين (علم) ونجم", 1), c("العنوان الوطني", 2),
                  c("المركز الوطني للأرصاد", 2), c("بيانات تاريخية: ERA5 وNASA POWER", 3), c("نظام المدفوعات الفورية", 5)),
             list(c("National single sign-on (Nafath)", 1), c("Yakeen (Elm) and Najm", 1), c("National Address", 2),
                  c("National Center for Meteorology", 2), c("Historical data: ERA5, NASA POWER", 3), c("Instant payment system", 5)))
  yi <- seq(0.8, 0.17, length.out = length(ints))
  for (i in seq_along(ints)) {
    box(mx(0.17), yi[i], 0.27, 0.075, fill = "#f6f6f4", border = COL$muted)
    txt(ints[[i]][1], mx(0.17), yi[i], if (LANG == "ar") 8 else 7.4)
    L <- as.integer(ints[[i]][2])
    grid.segments(mx(0.305), yi[i], mx(0.41), yl[L], gp = gpar(col = COL$muted, lty = 2, lwd = 0.8))
  }
  txt(tx("الجهات الخارجية (محاكاة في النموذج الأولي)", "External systems (mocked)"), mx(0.17), 0.885, 8, COL$ink2, face = 2)
  txt(tx("الطبقتان باللون الأخضر تعملان فعلياً على بيانات مطر حقيقية", "The two green layers already run on real rainfall data"), mx(0.98), 0.045, 7.5, COL$ink2, just = side())
  dev.off()

  # ---- 3. Roadmap Gantt ---------------------------------------------------------
  ph <- data.table(
    phase = tx(c("البرمجان", "مؤتمر InGate", "الاحتضان", "التقديم للبيئة التجريبية", "التهيئة", "الاختبار الحي", "التخرّج", "الإطلاق الوطني", "التوسع"),
               c("Hackathon", "InGate conference", "Incubation", "Sandbox application", "Onboarding", "Live test", "Graduation", "National launch", "Expansion")),
    start = as.Date(c("2026-11-12", "2026-11-16", "2026-12-01", "2027-03-01", "2027-04-01", "2027-09-01", "2028-10-01", "2029-01-01", "2030-01-01")),
    end   = as.Date(c("2026-11-14", "2026-11-16", "2027-02-28", "2027-03-31", "2027-08-31", "2028-08-31", "2028-12-31", "2029-12-31", "2030-12-31")),
    gate  = tx(c("رحلة كاملة أمام اللجنة", "خطاب اهتمام", "مذكرة تفاهم", "موافقة مبدئية", "ترخيص مؤقت", "تقارير دورية", "ترخيص نهائي", "250 ألف وثيقة", "500 ألف وثيقة"),
               c("Full journey shown to the jury", "Letter of interest", "Memorandum of understanding", "Initial approval", "Temporary licence", "Periodic reports", "Final licence", "250,000 policies", "500,000 policies")))
  ph[, end := pmax(end, start + 12)]
  ph[, phase := factor(phase, levels = rev(phase))]
  p <- ggplot(ph) +
    geom_segment(aes(x = start, xend = end, y = phase, yend = phase), linewidth = 4.2, colour = COL$blue, lineend = "butt") +
    geom_text(aes(x = end + 25, y = phase, label = gate), hjust = 0, size = 2.7, family = FONT, colour = COL$ink2) +
    scale_x_date(date_breaks = "6 months", date_labels = "%m/%Y", limits = as.Date(c("2026-10-01", "2032-03-31")), expand = c(0, 0)) +
    labs(title = tx("خارطة الطريق: من البرمجان إلى الإطلاق الوطني", "Roadmap: from the hackathon to national launch"),
         subtitle = tx("المراحل وبوابات العبور. التواريخ بعد البرمجان تقديرية وتتبع مواعيد هيئة التأمين",
                       "Phases and gates. Dates after the hackathon are estimates that follow the regulator's calendar"),
         x = NULL, y = NULL) + theme_wadq(9) + theme(panel.grid.major.y = element_blank())
  save_fig(p, "fig_gantt", 17, 8)
}
LANG <- "ar"

# ---- 4. Three screen mockups (Arabic only) -------------------------------------
open_png("fig_mockups", 17, 11.5)
phone <- function(cx, title, body_fun) {
  box(cx, 0.47, 0.28, 0.86, fill = "white", border = COL$ink2, r = 0.06, lwd = 1.3)
  grid.rect(cx, 0.865, 0.28, 0.07, gp = gpar(fill = COL$blue, col = NA))
  txt(title, cx, 0.865, 9, "white", face = 2)
  body_fun(cx)
  box(cx, 0.075, 0.2, 0.04, fill = "#fbe6ee", border = COL$accent, r = 0.3)
  txt("تصميم مبدئي", cx, 0.075, 7.5, COL$accent, face = 2)
}
btn <- function(cx, y, label, fill = COL$blue) { box(cx, y, 0.22, 0.06, fill = fill, border = fill, r = 0.25); txt(label, cx, y, 8.5, "white", face = 2) }
line <- function(cx, y, a, b, sz = 8, col = COL$ink) { txt(a, cx + 0.12, y, sz, col, just = "right"); txt(b, cx - 0.12, y, sz, col, just = "left") }
phone(0.83, "إضافة حماية المطر", function(cx) {
  txt("وثيقة ضد الغير: سارية", cx + 0.12, 0.78, 8, COL$ink2, just = "right")
  line(cx, 0.72, "المركبة", "رقم اللوحة")
  line(cx, 0.67, "الحي", "يُجلب من العنوان الوطني")
  grid.segments(cx - 0.12, 0.635, cx + 0.12, 0.635, gp = gpar(col = COL$grid))
  txt("حماية المطر", cx + 0.12, 0.59, 10, face = 2, just = "right")
  txt("1,500 أو 5,000 أو 10,000 ريال", cx + 0.12, 0.54, 8, just = "right")
  txt("بحسب مستوى الماء الظاهر على المركبة", cx + 0.12, 0.505, 7.5, COL$ink2, just = "right")
  txt("عند مطر شديد في حيّك وتأكيد الضرر", cx + 0.12, 0.47, 7.5, COL$ink2, just = "right")
  box(cx, 0.37, 0.24, 0.1, fill = "#f4f8fd", border = COL$blue)
  txt(sprintf("%d ريالاً في السنة", PRICE), cx, 0.385, 11, COL$blue, face = 2)
  txt("سعر تقديري", cx, 0.345, 7, COL$ink2)
  btn(cx, 0.22, "أضف إلى وثيقتي")
})
phone(0.5, "تنبيه", function(cx) {
  box(cx, 0.72, 0.24, 0.14, fill = "#fbe6ee", border = COL$accent)
  txt("تحقق المحفّز في حيّك.", cx, 0.745, 9, face = 2)
  txt("هل تضررت مركبتك؟", cx, 0.7, 9, face = 2)
  txt("قراءة المؤشر وسبب التفعيل في السجل العلني", cx, 0.6, 7, COL$ink2)
  for (k in 1:2) { box(cx + c(0.06, -0.06)[k], 0.47, 0.1, 0.12, fill = "#f6f6f4", border = COL$muted, r = 0.08)
                   txt(c("الصورة 1", "الصورة 2")[k], cx + c(0.06, -0.06)[k], 0.47, 7.5, COL$ink2) }
  txt("التقاط من داخل التطبيق فقط", cx, 0.385, 7.5, COL$ink2)
  txt("المهلة: 72 ساعة", cx, 0.345, 8, face = 2)
  btn(cx, 0.22, "أرسل الصور")
})
phone(0.17, "تم الصرف", function(cx) {
  grid.circle(cx, 0.71, 0.05, gp = gpar(fill = "#eaf3ec", col = COL$aqua, lwd = 1.5))
  grid.lines(c(cx - 0.02, cx - 0.004, cx + 0.024), c(0.71, 0.69, 0.735), gp = gpar(col = COL$aqua, lwd = 2.5))
  txt("تم تحويل 5,000 ريال", cx, 0.6, 11, face = 2)
  txt("الشريحة 2: خط الماء فوق مستوى مدخل الهواء", cx, 0.54, 7.3, COL$ink2)
  line(cx, 0.46, "إلى", "الحساب المسجّل", 7.5)
  line(cx, 0.42, "رقم المرجع", "في السجل العلني", 7.5)
  txt("هل تودّ الترقية إلى التأمين الشامل؟", cx, 0.33, 7.5, COL$ink2)
  btn(cx, 0.22, "عرض الترقية", COL$aqua)
})
dev.off()
cat("Diagrams written.\n")
