"""build_v2_map_notes.py - writes  Final Stage/SUBMIT/V2_Map_Notes_AR_EN.docx : three questions the team lead asked
about the squares map of prototype V2 on 4 December 2026, with their answers, in Arabic and then in English.

It is a note for the team, not one of the five files to upload. check_submission.py leaves it in the folder.

    python -X utf8 "Final Stage/06_review/build_v2_map_notes.py"

The figures in the table were measured on 02_prototype/dist/wadq_V2.html on 4 December 2026, with the network off:
each of the 47 storms in the menu was chosen, and the red squares were counted at every hour of its replay.
"""
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
STAGE = HERE.parent
sys.path.insert(0, str(STAGE.parent / "docx_build"))
import rtl_lib as R  # noqa: E402
from docx import Document  # noqa: E402
from docx.oxml.ns import qn  # noqa: E402
from docx.shared import Cm  # noqa: E402

OUT = STAGE / "SUBMIT" / "V2_Map_Notes_AR_EN.docx"
BLUE, PINK, GREY = "1C5DB0", "A61E4D", "66768A"
BODY, HEAD = 12, 15                                               # Arabic
BODY_EN, HEAD_EN = 11, 14                                         # English: Latin letters read larger than Arabic ones at the same size, and the half fits one page
SETTINGS = "analysis/R/00b_config2.R"
NBSP = " "

# Jeddah's storms in the menu: date (Arabic, English), peak of the 24-hour total in mm, most red squares at any hour (of 49)
STORMS = [("24 نوفمبر 2022", "24 November 2022", "62.2", 49), ("9 ديسمبر 2025", "9 December 2025", "48.8", 49), ("10 نوفمبر 2003", "10 November 2003", "47.3", 49),
          ("28 أبريل 2005", "28 April 2005", "41.1", 49), ("30 ديسمبر 2010", "30 December 2010", "39.1", 49), ("30 ديسمبر 2022", "30 December 2022", "37.4", 47),
          ("25 نوفمبر 2009", "25 November 2009", "37.2", 47), ("30 نوفمبر 2002", "30 November 2002", "32.5", 33), ("26 يناير 2011", "26 January 2011", "6.4", 0)]
SQUARES, MENU, ELSEWHERE = 49, 47, 38
FLOOD_2009 = [("النسيم", "Al-Nasim"), ("الجامعة", "Al-Jamiah"), ("غليل", "Ghulail"), ("المحجر", "Al-Mahjar"), ("قويزة", "Quwaizah"), ("كيلو 14", "Kilo 14"),
              ("الحرازات", "Al-Harazat"), ("الأمير فواز", "Prince Fawaz"), ("السنابل", "Al-Sanabel")]
FLOOD_2011 = [("النخيل", "Al-Nakheel"), ("السامر", "Al-Samer"), ("الأجواد", "Al-Ajwad"), ("الرحاب", "Al-Rehab"), ("بني مالك", "Bani Malik"), ("الشرفية", "Al-Sharafiyah")]
assert len(FLOOD_2009) == 9 and len(FLOOD_2011) == 6 and len(STORMS) == MENU - ELSEWHERE


def ar(doc, parts, size=BODY, bold=False, color=R.INK, before=0, after=5, keep=False, page_break=False):
    """A right-to-left paragraph. parts: a string, or a list of strings and (string, {bold, color}) pairs."""
    p = doc.add_paragraph()
    R.para_rtl(p, space_after=after, space_before=before, line=1.15, keep_next=keep, page_break_before=page_break)
    if isinstance(parts, str):
        R.add_text(p, parts, size=size, bold=bold, color=color)
    else:
        R.rich(p, parts, size=size, color=color)
    return p


def en(doc, parts, size=BODY_EN, bold=False, color=R.INK, before=0, after=5, keep=False, page_break=False):
    """A left-to-right paragraph. parts: a string, or a list of strings and (string, {bold, color, rtl}) pairs; rtl marks an Arabic phrase."""
    p = doc.add_paragraph(); ppr = p._p.get_or_add_pPr()
    if keep:
        ppr.append(R._el("w:keepNext"))
    ppr.append(R._el("w:keepLines"))
    if page_break:
        ppr.append(R._el("w:pageBreakBefore"))
    ppr.append(R._el("w:spacing", **{"w:before": int(before * 20), "w:after": int(after * 20), "w:line": int(1.15 * 240), "w:lineRule": "auto"}))
    ppr.append(R._el("w:jc", **{"w:val": "left"}))
    for part in ([parts] if isinstance(parts, str) else parts):
        t, o = (part, {}) if isinstance(part, str) else part
        R._run(p, t, size, o.get("bold", bold), o.get("color", color), o.get("rtl", False), None, False)
    return p


def table_en(doc, header, rows, widths_cm, size):
    """The project's table, turned left to right: the first column sits on the left."""
    t = R.table(doc, header, rows, widths_cm, size=size, keep_together=True)
    for x in t._tbl.tblPr.findall(qn("w:bidiVisual")):
        t._tbl.tblPr.remove(x)
    for x in t._tbl.iter(qn("w:bidi")):
        x.getparent().remove(x)
    return t


def build():
    doc = Document(); sec = doc.sections[0]
    sec.page_width, sec.page_height = Cm(21), Cm(29.7)
    sec.left_margin = sec.right_margin = Cm(2.0); sec.top_margin = Cm(1.8); sec.bottom_margin = Cm(1.7)
    B = {"bold": True}

    # ------------------------------------------------------------------ Arabic
    ar(doc, "خريطة المربعات في النموذج الأولي V2: ثلاثة أسئلة وأجوبتها", size=19, bold=True, color=BLUE, after=2)
    ar(doc, "مشروع ودق · 4 ديسمبر 2026 · العربية أولاً، ثم الإنجليزية في الصفحة التالية", size=11, color=GREY, after=10)

    ar(doc, "1. هل تتفاعل المربعات مع عواصف جدة فقط؟", size=HEAD, bold=True, color=BLUE, before=4, after=3, keep=True)
    ar(doc, f"نعم. جُرّبت العواصف كلها في القائمة، وعددها {MENU}. في عواصف المدن الخمس الأخرى، وعددها {ELSEWHERE}، لا يصير أي مربع أحمر في أي ساعة، "
            "والسطر فوق الخريطة يقول إن العاصفة في مدينة أخرى.")

    ar(doc, "2. هل تصير المربعات كلها حمراء مهما كان الاختيار؟ ولماذا؟", size=HEAD, bold=True, color=BLUE, before=10, after=3, keep=True)
    ar(doc, "يصح ذلك في معظم عواصف جدة، لا في كل اختيار. عند اختيار عاصفة تبدأ الإعادة من ساعتها الأولى ولا مربع أحمر. وما يحدث بعد ذلك يتبع ذروة العاصفة:", after=6, keep=True)
    R.table(doc, ["عاصفة جدة", "الذروة (ملم)", "أكثر عدد من المربعات الحمراء"],
            [[a, peak, f"{n} من {SQUARES}"] for a, _, peak, n in STORMS], [6.0, 4.0, 7.0], size=11)
    ar(doc, "للسبب شقّان:", before=8, after=3, keep=True)
    ar(doc, ["•  ", ("قراءة واحدة للمدينة كلها. ", B), "المؤشر المجاني يعطي رقماً واحداً لجدة، وكل مربع يُقاس على هذا الرقم نفسه. لا تختلف المربعات إلا في عتباتها، وهي من 25.7 إلى 38.9 ملم. "
             "فإذا تجاوزت قراءة المدينة 38.9 ملم صارت المربعات كلها حمراء في وقت واحد."], after=3)
    ar(doc, ["•  ", ("القائمة تضم عواصف شديدة. ", B), "اختير أغلب ما فيها لأنه تجاوز عتبة المدينة، وهي 31.0 ملم، فهو يتجاوز أغلب عتبات المربعات أيضاً."], after=6)
    ar(doc, "فالخريطة لا تبيّن أين كان المطر أشد. تبيّن المربعات التي كانت قراءة المدينة ستحقق المحفّز فيها، والفرق الوحيد بينها هو الساعة التي يصير فيها كل مربع أحمر "
            "(من 08:00 إلى 14:00 في عاصفة 2022). الفروق الحقيقية بين المربعات تحتاج قراءة لكل مربع، ولهذا نطلب الرادار. والملاحظة تحت البطاقة تقول ذلك.")

    ar(doc, "3. من أين جاءت علامات سيل 2009 وسيل 2011 للأحياء؟", size=HEAD, bold=True, color=BLUE, before=10, after=3, keep=True)
    ar(doc, f"كُتبت باليد في ملف إعدادات التحليل {SETTINGS}، بنعم أو لا لكل حي:", after=3, keep=True)
    ar(doc, ["•  ", ("2009: ", B), "تسعة أحياء في الجنوب والشرق: " + "، ".join(a for a, _ in FLOOD_2009) + "."], after=3)
    ar(doc, ["•  ", ("2011: ", B), "ستة أحياء في الوسط وقرب سد أم الخير: " + "، ".join(a for a, _ in FLOOD_2011) + "."], after=6)
    ar(doc, "ملف الإعدادات نفسه يصفها بأنها افتراضات مأخوذة من مصادر منشورة، تحل محلها خرائط السيول لدى أمانة جدة. ولا يُذكر تقرير أو رابط لأي حي، "
            "لا في ذلك الملف ولا في ورقة الحقائق ولا في ملف المشروع.")
    ar(doc, [("نقطة ضعف: ", {"bold": True, "color": PINK}), "عنوان العمود في النموذج الأولي «سيل موثق»، وهو يقول أكثر مما يقوله التحليل. ",
             ("التوصية: ", B), "تغيير العنوان في V2 إلى مثل «سيل 2009 أو 2011 (افتراض)». لم يُغيَّر بعد، لأنه تغيير في الملف رقم 1."], before=2)

    # ------------------------------------------------------------------ English
    en(doc, "The squares map in prototype V2: three questions and answers", size=15, bold=True, color=BLUE, after=2, page_break=True)
    en(doc, "Wadq project · 4 December 2026", size=10.5, color=GREY, after=10)

    en(doc, "1. Do the squares react to Jeddah's storms only?", size=HEAD_EN, bold=True, color=BLUE, before=4, after=3, keep=True)
    en(doc, f"Yes. All {MENU} storms in the menu were tried. For the {ELSEWHERE} storms in the other five cities, no square turns red at any hour, "
            "and the line above the map says the storm is in another city.")

    en(doc, "2. Do all the squares turn red whatever is chosen, and why?", size=HEAD_EN, bold=True, color=BLUE, before=8, after=3, keep=True)
    en(doc, "That is true for most of Jeddah's storms, not for every choice. When a storm is chosen, the replay starts at its first hour with no red square. "
            "What happens after that depends on the storm's peak:", after=6, keep=True)
    table_en(doc, ["Jeddah storm", "Peak (mm)", "Most red squares"], [[e, peak, f"{n} of {SQUARES}"] for _, e, peak, n in STORMS], [6.0, 4.0, 7.0], size=10.5)
    en(doc, "The reason has two parts:", before=8, after=3, keep=True)
    en(doc, ["•  ", ("One reading for the whole city. ", B), "The free index gives a single number for Jeddah, and every square is compared with that same number. "
             "The squares differ only in their thresholds, which run from 25.7 to 38.9 mm. Once the city's reading passes 38.9 mm, every square is red at once."], after=3)
    en(doc, ["•  ", ("The menu holds strong storms. ", B), "Almost every storm in it was chosen because it passed the city threshold of 31.0 mm, so most of them pass most square thresholds too."], after=6)
    en(doc, "So the map does not show where it rained more. It shows which squares the city's reading would have triggered, and the only difference between them is the hour "
            "each one turns red (08:00 to 14:00 in the storm of 2022). Real differences between squares need a reading for each square, which is what the radar request is for. "
            "The note under the card says this.")

    en(doc, "3. Where do the marks of the 2009 and 2011 floods come from?", size=HEAD_EN, bold=True, color=BLUE, before=8, after=3, keep=True)
    en(doc, f"They are typed by hand in the analysis settings file, {SETTINGS}, as a yes or a no for each neighbourhood:", after=3, keep=True)
    en(doc, ["•  ", ("2009: ", B), "nine neighbourhoods in the south and east: " + ", ".join(e for _, e in FLOOD_2009) + "."], after=3)
    en(doc, ["•  ", ("2011: ", B), "six in the centre and near the Umm Al-Khair dam: " + ", ".join(e for _, e in FLOOD_2011) + "."], after=6)
    en(doc, "The settings file itself calls them \"assumptions drawn from published accounts, to be replaced by the flood maps of the Jeddah municipality\". "
            "No report or link is named for any neighbourhood, in that file, in the fact sheet or in the project file.")
    # the Arabic phrases carry no-break spaces, so a line never ends in the middle of one
    en(doc, [("A weak point: ", {"bold": True, "color": PINK}), "the prototype's column is headed ", ("«سيل موثق»".replace(" ", NBSP), {"rtl": True}), " (documented flood), which says more than the analysis does. ",
             ("Recommended: ", B), "change the heading in V2 to something like ", ("«سيل 2009 أو 2011 (افتراض)»".replace(" ", NBSP), {"rtl": True}),
             " (flood of 2009 or 2011, an assumption). It is not changed yet, because that changes file 1."], before=2)

    OUT.parent.mkdir(exist_ok=True)
    doc.save(OUT)
    return OUT


if __name__ == "__main__":
    out = build()
    print(f"{out.name}: {out.stat().st_size / 1024:.0f} KB, in {out.parent}")
