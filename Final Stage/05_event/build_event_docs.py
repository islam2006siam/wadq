"""build_event_docs.py - writes the sheets to carry during the three days, in Arabic:

    Wadq_Event_Sheets_AR.docx     the plan of the three days, one sheet for each of the four mentor
                                  checkpoints, and the final upload checklist

Times and rules come from the participant guide; numbers from ../00_facts/facts.json.
    python -X utf8 "Final Stage/05_event/build_event_docs.py"
"""
import json, sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
V2 = HERE.parent.parent
sys.path.insert(0, str(V2 / "docx_build"))
import rtl_lib as R  # noqa: E402
from docx import Document  # noqa: E402
from docx.shared import Cm  # noqa: E402

R.FONT = "Sakkal Majalla"
N = json.loads((HERE.parent / "00_facts" / "facts.json").read_text(encoding="utf-8"))["numbers"]
BLUE, PINK, GREY = "1C5DB0", "A61E4D", "66768A"
tpl = f"{N['tpl_vehicles'] / 1e6:,.2f}"
sandbox = f"{N['sandbox_policies']:,}"
LINE = "…" * 60


def para(doc, text, size=14, bold=False, color=R.INK, after=4, before=0, keep=False, page_break=False):
    p = doc.add_paragraph()
    R.para_rtl(p, space_after=after, space_before=before, line=1.1, keep_next=keep, page_break_before=page_break)
    R.add_text(p, text, size=size, bold=bold, color=color)
    return p


doc = Document(); sec = doc.sections[0]
sec.page_width, sec.page_height = Cm(21), Cm(29.7)
sec.left_margin = sec.right_margin = Cm(1.8); sec.top_margin = Cm(1.6); sec.bottom_margin = Cm(1.5)

# ------------------------------------------------------------------ the three days
para(doc, "«ودق» · أوراق أيام البرمجان الثلاثة", size=22, bold=True, color=BLUE, after=2)
para(doc, "3 إلى 5 ديسمبر 2026. الأوقات من دليل المشارك، وتُراجع مع الجدول المعلن في الموقع.", size=13, color=GREY, after=8)
R.table(doc, ["اليوم", "المخرَج المطلوب", "ما نفعله", "نقطة التحقق"], [
    ["الخميس 3 ديسمبر",
     "تحدٍّ مؤطَّر وفكرة متفق عليها",
     "الحضور قبل 09:00 وإتمام التسجيل. كتابة الأدوار. تشغيل قراءة خط الماء بنموذج الرؤية على صور الاختبار وتسجيل العدد. تجربة النموذج على جوال حقيقي. سؤال مرشد التأمين عن رسوم المنصة.",
     "17:25 · التحدي والمستفيد"],
    ["الجمعة 4 ديسمبر",
     "نموذج أولي يعمل ونموذج عمل أولي",
     "خمسة مجرّبين من خارج الفريق وإصلاح ما أوقفهم. مجموعة صور أكبر وقراءتها. إضافة واحدة يُتفق عليها مع المرشد التقني. نموذج العمل والجدوى قبل 15:05. سؤال خبراء الشركات وخطاب الاهتمام.",
     "17:25 · نطاق مجمَّد لا يتغير"],
    ["السبت 5 ديسمبر",
     "عرض مُدرَّب عليه ونموذج أولي يعمل",
     "ورشة مهارات العرض 09:00. تدريب كامل مع مرشد 10:30. المراجعة النهائية ورفع الملفات الخمسة قبل 12:00. العرض من 13:30. البقاء حتى إعلان النتائج 17:30.",
     "10:30 · تدريب العرض — 12:20 · التسليم"],
], [3.0, 3.6, 7.6, 3.2], size=12)
para(doc, "قاعدتان من الدليل: لا يُغيَّر النطاق مساء اليوم الثاني ولا في اليوم الثالث، ولا ينتقل الفريق إلى اليوم التالي قبل اجتياز نقطة التحقق.", size=13, color=GREY, before=8)
para(doc, "جلسة المرشد 15 دقيقة: دقيقتان للتحدي، ثلاث لما بُني، دقيقتان للسؤال، خمس للاستماع والتدوين، ثلاث للاتفاق على إجراء واحد. لا ندافع عن الفكرة في الجلسة.", size=13, color=GREY)

# ------------------------------------------------------------------ the four checkpoints
SHEETS = [
    ("نقطة التحقق 1 · التحدي والمستفيد", "اليوم الأول، 17:25 · مع خبير تأمين أو تنظيم", [
        ("اشرح (دقيقتان)", f"نحو {tpl} مليون مركبة مؤمَّنة ضد الغير فقط، ووثيقتها لا تغطي أضرار المطر. المستفيد صاحب المركبة، ومن يدفع لنا شركة التأمين."),
        ("اعرض (3 دقائق)", "العرض الحي: مطر جدة يوم 24 نوفمبر 2022 حتى رسالة الصرف، ثم السجل العلني."),
        ("اسأل (دقيقتان)", "ملحق على وثيقة ضد الغير يصرف مبلغاً ثابتاً بشرطين: مؤشر مطر محايد، وصورتان تؤكدان الضرر. ما أول اعتراض تنظيمي أو شرعي تتوقعونه؟ وما الذي يُسقطه؟"),
        ("سؤال احتياطي", f"هل رسوم منصة {N['fee_share']}% من القسط مقبولة نظاماً بوصفها رسوم خدمة تقنية، لا عمولة وساطة؟"),
    ]),
    ("نقطة التحقق 2 · نطاق النموذج الأولي والجدوى", "اليوم الثاني، 17:25 · مع مرشد أعمال أو مرشد تقني", [
        ("اشرح (دقيقتان)", "ما بُني منذ الأمس، وما جُمِّد فلا يتغير بعد اليوم."),
        ("اعرض (3 دقائق)", "رحلة السائق كاملة من الإضافة إلى الصرف، وفحص الصورتين، ونموذج العمل في صفحة واحدة."),
        ("اسأل مرشد الأعمال", f"قناتنا الأولى صفحة الدفع في منصة تأمين رقمية، ورسومنا {N['fee_share']}% من القسط. ما الذي تحتاج المنصة أو شركة التأمين أن تراه لتقبل تجربة بسقف {sandbox} وثيقة؟"),
        ("أو اسأل المرشد التقني", "ما أقصر طريق إلى بيانات الرادار والمحطات من المركز الوطني للأرصاد لأغراض الاختبار؟"),
    ]),
    ("نقطة التحقق 3 · تدريب العرض", "اليوم الثالث، 10:30 · مع مرشد ريادة أعمال", [
        ("بدل الشرح والعرض", "العرض كاملاً كما سيُقدَّم للجنة، موقوتاً بساعة: خمس دقائق، ومعه العرض الحي."),
        ("اسأل (دقيقتان)", "ما الجملة التي لم تُفهم؟ وما الذي نحذفه لننتهي عند 4:45؟"),
        ("ثم", "ثلاثة أسئلة من ورقة الأسئلة يطرحها المرشد، ويُجاب عن كل منها في أقل من نصف دقيقة."),
    ]),
]
for title, when, rows in SHEETS:
    para(doc, title, size=20, bold=True, color=BLUE, after=2, page_break=True)
    para(doc, when, size=13, color=GREY, after=8)
    for head, text in rows:
        para(doc, head, size=14, bold=True, color=PINK, after=1, keep=True)
        para(doc, text, size=15, after=7)
    para(doc, "ما قاله المرشد (5 دقائق: نستمع وندوّن)", size=14, bold=True, color=PINK, before=6, after=2, keep=True)
    for _ in range(6):
        para(doc, LINE, size=12, color="BFBFBF", after=6)
    para(doc, "الإجراء الواحد المتفق عليه قبل نقطة التحقق التالية (3 دقائق)", size=14, bold=True, color=PINK, before=4, after=2, keep=True)
    for _ in range(2):
        para(doc, LINE, size=12, color="BFBFBF", after=6)

# ------------------------------------------------------------------ the upload checklist
para(doc, "نقطة التحقق 4 · جاهزية التسليم", size=20, bold=True, color=BLUE, after=2, page_break=True)
para(doc, "اليوم الثالث. آخر موعد للرفع 12:20، ولا تُقبل الملفات المتأخرة. نرفع قبل 12:00.", size=13, color=GREY, after=8)
R.table(doc, ["✓", "الملف", "الصيغة", "ما نتأكد منه"], [
    ["☐", "النموذج الأولي", "ملف HTML أو فيديو قصير", "يعمل دون إنترنت، ويُفتح على جهاز آخر"],
    ["☐", "العرض", "PDF، من 8 إلى 10 شرائح", "تسع شرائح، والخط العربي ظاهر كما هو، ولا مربع وردي باقٍ"],
    ["☐", "رابط الشفرة أو العرض الحي", "رابط", "يُفتح من متصفح لم يُسجَّل فيه الدخول"],
    ["☐", "نموذج العمل", "PDF، صفحة واحدة", "محدَّث بما بُني فعلاً، ولا مربع أصفر باقٍ"],
    ["☐", "الملخص في صفحة", "PDF، صفحة واحدة", "قسم «في أيام البرمجان الثلاثة» مكتوب بما بُني فعلاً"],
], [1.0, 4.4, 4.4, 7.6], size=12.5)
for text in [
    "كل ملف 20 ميغابايت على الأكثر.",
    "اسم الفريق كما كُتب في نموذج التسجيل، بالحرف.",
    "كل رقم في الملفات الخمسة مطابق لورقة الحقائق.",
    "نسخة من العرض والنموذج الأولي على ذاكرة USB وعلى الجوال.",
    "كل عضو يعرف دوره في العرض وفي الأسئلة.",
    "العرض مُدرَّب عليه كاملاً وينتهي عند 4:45.",
]:
    para(doc, "☐  " + text, size=14.5, before=3, after=2)

doc.save(HERE / "Wadq_Event_Sheets_AR.docx")
print("Wadq_Event_Sheets_AR.docx written:", len(SHEETS), "checkpoint sheets, the three-day plan and the upload checklist")
