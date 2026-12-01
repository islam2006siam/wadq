"""word_export.py - open a .docx in Microsoft Word, update all fields (page
references, page numbers), save it, export to PDF, and render pages to PNG."""
import sys, os, pathlib
import win32com.client as win32


def export(docx_path, pdf_path, png_dir=None, dpi=80):
    docx_path = str(pathlib.Path(docx_path).resolve()); pdf_path = str(pathlib.Path(pdf_path).resolve())
    word = win32.DispatchEx("Word.Application")
    word.Visible = False; word.DisplayAlerts = 0
    try:
        doc = word.Documents.Open(docx_path, ReadOnly=False, AddToRecentFiles=False)
        word.Options.Pagination = True  # background layout must finish before PAGEREF is read,
        for _ in range(2):              # otherwise every reference is saved as the TOC's own page (3)
            doc.Repaginate()            # twice: page refs can shift after the first update
            doc.Fields.Update()
            for s in doc.StoryRanges:
                s.Fields.Update()
        doc.Save()
        doc.ExportAsFixedFormat(pdf_path, 17, OpenAfterExport=False, OptimizeFor=0, CreateBookmarks=1)
        n = doc.ComputeStatistics(2)
        doc.Close(False)
    finally:
        word.Quit()
    if png_dir:
        # Page previews with Ghostscript (MiKTeX's mgs.exe). MiKTeX's pdftoppm and PyMuPDF
        # were both seen to draw Arabic unshaped on some pages at some resolutions,
        # although the PDF is correct (Ghostscript and pdftoppm at 60 dpi agree).
        import subprocess, glob
        os.makedirs(png_dir, exist_ok=True)
        for f in pathlib.Path(png_dir).glob("page-*.png"):
            f.unlink()
        exe = "C:/Program Files/MiKTeX/miktex/bin/x64/mgs.exe"
        subprocess.run([exe, "-q", "-dNOPAUSE", "-dBATCH", "-sDEVICE=png16m", f"-r{dpi}", "-dTextAlphaBits=4", "-dGraphicsAlphaBits=4",
                        "-sOutputFile=" + os.path.join(png_dir, "page-%02d.png"), pdf_path], check=True)
        print(f"{len(glob.glob(os.path.join(png_dir, 'page-*.png')))} pages rendered to {png_dir}")
    return n


if __name__ == "__main__":
    print("pages:", export(sys.argv[1], sys.argv[2], sys.argv[3] if len(sys.argv) > 3 else None,
                           int(sys.argv[4]) if len(sys.argv) > 4 else 80))
