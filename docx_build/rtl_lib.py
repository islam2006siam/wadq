"""rtl_lib.py - helpers for right-to-left Arabic Word documents with python-docx.

Every paragraph gets <w:bidi/>; Arabic runs get <w:rtl/>; Latin runs are left
unmarked so Word lays them out left-to-right inside the RTL paragraph; tables
get <w:bidiVisual/> so the first logical column sits on the right. The font is
Arial for Latin and complex scripts (installed on every Windows/Mac machine).
"""
import re
from docx import Document
from docx.shared import Pt, Cm, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_BREAK
from docx.enum.section import WD_SECTION
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.opc.constants import RELATIONSHIP_TYPE as RT

FONT = "Arial"
INK, INK2, BLUE, ORANGE, LIGHT = "0B0B0B", "52514E", "2A78D6", "D6336C", "F4F8FD"

# Left-to-right chunks: Latin words (a following word must start with a letter,
# so "SAR 1,500" does not swallow the number) and numbers carrying a % sign
# (Word would otherwise draw "31%" as "%31" inside an Arabic run).
LATIN = re.compile(r"[A-Za-z][A-Za-z0-9\-\.\_/&'’:+]*(?:[  ][A-Za-z][A-Za-z0-9\-\.\_/&'’:+]*)*"
                   r"|\d[\d,\.]*(?:\s?[–-]\s?\d[\d,\.]*)?\s?%")


def _el(tag, **attrs):
    e = OxmlElement(tag)
    for k, v in attrs.items():
        e.set(qn(k), str(v))
    return e


def set_fonts(rpr, size=None, bold=None, color=None, rtl=False, highlight=None, italic=None):
    fonts = rpr.find(qn("w:rFonts"))
    if fonts is None:
        fonts = _el("w:rFonts"); rpr.insert(0, fonts)
    for a in ("w:ascii", "w:hAnsi", "w:cs", "w:eastAsia"):
        fonts.set(qn(a), FONT)
    if bold:
        rpr.append(_el("w:b")); rpr.append(_el("w:bCs"))
    if italic:
        rpr.append(_el("w:i")); rpr.append(_el("w:iCs"))
    if color:
        rpr.append(_el("w:color", **{"w:val": color}))
    if size:
        rpr.append(_el("w:sz", **{"w:val": int(size * 2)})); rpr.append(_el("w:szCs", **{"w:val": int(size * 2)}))
    if highlight:
        rpr.append(_el("w:highlight", **{"w:val": highlight}))
    if rtl:
        rpr.append(_el("w:rtl"))
    if True:
        rpr.append(_el("w:lang", **{"w:val": "en-US", "w:bidi": "ar-SA"}))


def para_rtl(p, align="right", keep_next=False, space_before=0, space_after=4, line=1.15, indent_start=None, page_break_before=False, keep_lines=True):
    ppr = p._p.get_or_add_pPr()
    if keep_next:
        ppr.append(_el("w:keepNext"))
    if keep_lines:
        ppr.append(_el("w:keepLines"))
    if page_break_before:
        ppr.append(_el("w:pageBreakBefore"))
    ppr.append(_el("w:bidi"))
    ppr.append(_el("w:spacing", **{"w:before": int(space_before * 20), "w:after": int(space_after * 20),
                                   "w:line": int(line * 240), "w:lineRule": "auto"}))
    if indent_start is not None:
        ppr.append(_el("w:ind", **{"w:start": int(indent_start * 567), "w:right": int(indent_start * 567)}))
    # In a bidi paragraph Word reads jc as logical: "left" = start (right edge).
    jc = {"right": "left", "left": "right", "center": "center", "both": "both"}[align]
    ppr.append(_el("w:jc", **{"w:val": jc}))
    return p


ARABIC = re.compile(r"[؀-ۿ]")


def add_text(p, text, size=10.5, bold=False, color=INK, highlight=None, italic=False):
    """Append text, splitting Latin chunks into LTR runs and the rest into RTL runs.
    Text with no Arabic letter at all becomes one LTR run (keeps commas in place)."""
    if not ARABIC.search(text) and re.search(r"[A-Za-z]", text):
        _run(p, text, size, bold, color, False, highlight, italic); return p
    pos = 0
    for m in LATIN.finditer(text):
        if m.start() > pos:
            _run(p, text[pos:m.start()], size, bold, color, True, highlight, italic)
        _run(p, m.group(0), size, bold, color, False, highlight, italic)
        pos = m.end()
    if pos < len(text):
        _run(p, text[pos:], size, bold, color, True, highlight, italic)
    return p


def _run(p, t, size, bold, color, rtl, highlight, italic):
    r = p.add_run(t)
    rpr = r._r.get_or_add_rPr()
    set_fonts(rpr, size=size, bold=bold, color=color, rtl=rtl, highlight=highlight, italic=italic)
    return r


def rich(p, parts, size=10.5, color=INK):
    """parts: list of str or (str, dict(bold=..., color=..., link=url, highlight=...))."""
    for part in parts:
        if isinstance(part, str):
            add_text(p, part, size=size, color=color)
        else:
            t, o = part
            if o.get("link"):
                add_link(p, t, o["link"], size=o.get("size", size))
            else:
                add_text(p, t, size=o.get("size", size), bold=o.get("bold", False), color=o.get("color", color),
                         highlight=o.get("highlight"), italic=o.get("italic", False))
    return p


def add_link(p, text, url, size=10.5):
    part = p.part
    rid = part.relate_to(url, RT.HYPERLINK, is_external=True)
    h = _el("w:hyperlink", **{"r:id": rid})
    pos = 0
    chunks = []
    if not ARABIC.search(text):
        chunks, text = [(text, False)], ""
    for m in LATIN.finditer(text):
        if m.start() > pos:
            chunks.append((text[pos:m.start()], True))
        chunks.append((m.group(0), False)); pos = m.end()
    if pos < len(text):
        chunks.append((text[pos:], True))
    for t, rtl in chunks:
        r = _el("w:r"); rpr = _el("w:rPr"); r.append(rpr)
        set_fonts(rpr, size=size, color=BLUE, rtl=rtl)
        rpr.append(_el("w:u", **{"w:val": "single"}))
        tt = _el("w:t"); tt.text = t; tt.set(qn("xml:space"), "preserve"); r.append(tt)
        h.append(r)
    p._p.append(h)


def bookmark(p, name, bid):
    s = _el("w:bookmarkStart", **{"w:id": bid, "w:name": name}); e = _el("w:bookmarkEnd", **{"w:id": bid})
    p._p.insert(1 if p._p.pPr is not None else 0, s); p._p.append(e)


def field(p, instr, placeholder="1", size=10.5, color=INK, rtl=False):
    def r_with(child):
        r = _el("w:r"); rpr = _el("w:rPr"); r.append(rpr); set_fonts(rpr, size=size, color=color, rtl=rtl); r.append(child); return r
    p._p.append(r_with(_el("w:fldChar", **{"w:fldCharType": "begin"})))
    it = _el("w:instrText"); it.text = f" {instr} "; it.set(qn("xml:space"), "preserve")
    p._p.append(r_with(it))
    p._p.append(r_with(_el("w:fldChar", **{"w:fldCharType": "separate"})))
    t = _el("w:t"); t.text = placeholder
    p._p.append(r_with(t))
    p._p.append(r_with(_el("w:fldChar", **{"w:fldCharType": "end"})))


def shade(cell, fill):
    tcpr = cell._tc.get_or_add_tcPr()
    tcpr.append(_el("w:shd", **{"w:val": "clear", "w:color": "auto", "w:fill": fill}))


def cell_margins(tbl, top=50, bottom=50, start=90, end=90):
    tblpr = tbl._tbl.tblPr
    m = _el("w:tblCellMar")
    for side, v in (("top", top), ("start", start), ("bottom", bottom), ("end", end)):
        m.append(_el(f"w:{side}", **{"w:w": v, "w:type": "dxa"}))
    tblpr.append(m)


def table(doc, header, rows, widths_cm, size=9, header_fill="1F4E79", zebra="F4F8FD", bold_first_col=False, align=None, keep_together=True):
    """RTL table. header/rows are lists in LOGICAL order (first item = rightmost column).
    Cells may be str or list of parts for rich()."""
    ncol = len(header)
    t = doc.add_table(rows=1 + len(rows), cols=ncol)
    tblpr = t._tbl.tblPr
    tblpr.append(_el("w:bidiVisual"))
    tw = int(sum(widths_cm) * 567)
    for old in tblpr.findall(qn("w:tblW")):
        tblpr.remove(old)
    tblpr.append(_el("w:tblW", **{"w:w": tw, "w:type": "dxa"}))
    tblpr.append(_el("w:jc", **{"w:val": "center"}))
    tblpr.append(_el("w:tblLayout", **{"w:type": "fixed"}))
    borders = _el("w:tblBorders")
    for side in ("top", "bottom", "insideH"):
        borders.append(_el(f"w:{side}", **{"w:val": "single", "w:sz": 4, "w:color": "BFBFBF"}))
    for side in ("left", "right", "insideV", "start", "end"):
        borders.append(_el(f"w:{side}", **{"w:val": "nil"}))
    tblpr.append(borders)
    cell_margins(t)
    grid = t._tbl.tblGrid
    for i, gc in enumerate(grid.findall(qn("w:gridCol"))):
        gc.set(qn("w:w"), str(int(widths_cm[i] * 567)))
    align = align or ["right"] * ncol
    for r_i in range(1 + len(rows)):
        row = t.rows[r_i]
        trpr = row._tr.get_or_add_trPr()
        trpr.append(_el("w:cantSplit"))
        if r_i == 0:
            trpr.append(_el("w:tblHeader"))
        vals = header if r_i == 0 else rows[r_i - 1]
        for c_i in range(ncol):
            cell = row.cells[c_i]
            tcpr = cell._tc.get_or_add_tcPr()
            tcpr.append(_el("w:tcW", **{"w:w": int(widths_cm[c_i] * 567), "w:type": "dxa"}))
            p = cell.paragraphs[0]
            para_rtl(p, align=align[c_i], space_after=0, line=1.05, keep_next=(r_i == 0 or (keep_together and r_i < len(rows))))
            v = vals[c_i]
            if r_i == 0:
                add_text(p, v, size=size, bold=True, color="FFFFFF"); shade(cell, header_fill)
            else:
                if isinstance(v, list):
                    rich(p, v, size=size)
                else:
                    add_text(p, str(v), size=size, bold=(bold_first_col and c_i == 0))
                if zebra and r_i % 2 == 0:
                    shade(cell, zebra)
    return t
