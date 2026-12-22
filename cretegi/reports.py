"""Stage 6. The editorial report, the quality report, the LinkedIn texts, and delivery of clips that passed."""
import json
import shutil
from datetime import date

from docx import Document
from docx.enum.section import WD_ORIENT
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Cm, Pt, RGBColor

from . import tracker
from .common import CONFIG, HIGHLIGHT, Stop, mmss, tc
from .intake import fingerprint
from .quality import verdict
from .transcript import sentences

GREEN = "1F6F5C"


def document(title, subtitle):
    doc = Document()
    s = doc.sections[0]
    s.orientation, s.page_width, s.page_height = WD_ORIENT.LANDSCAPE, Cm(29.7), Cm(21.0)
    s.left_margin = s.right_margin = s.top_margin = s.bottom_margin = Cm(1.8)
    for name, size in (("Normal", 10), ("Title", 22), ("Heading 1", 15), ("Heading 2", 12)):
        style = doc.styles[name]
        style.font.name, style.font.size, style.font.color.rgb = "Arial", Pt(size), RGBColor.from_string("12211D")
        fonts = style.element.get_or_add_rPr().get_or_add_rFonts()
        for a in ("w:asciiTheme", "w:hAnsiTheme", "w:eastAsiaTheme", "w:cstheme"):
            fonts.attrib.pop(qn(a), None)
        fonts.set(qn("w:hAnsi"), "Arial")
    doc.add_paragraph(title, style="Title")
    doc.add_paragraph(subtitle)
    return doc


def grid(doc, head, rows, widths):
    t = doc.add_table(rows=1, cols=len(head), style="Table Grid")
    t.autofit = False
    for cells, values, bold in [(t.rows[0].cells, head, True)] + [(t.add_row().cells, r, False) for r in rows]:
        for cell, value, width in zip(cells, values, widths):
            cell.width = Cm(width)
            run = cell.paragraphs[0].add_run(str(value))
            run.font.size, run.bold = Pt(9), bold
            if bold:
                run.font.color.rgb = RGBColor(255, 255, 255)
                fill = OxmlElement("w:shd")
                fill.set(qn("w:val"), "clear")
                fill.set(qn("w:fill"), GREEN)
                cell._tc.get_or_add_tcPr().append(fill)
            elif value == "FAIL":
                run.bold, run.font.color.rgb = True, RGBColor.from_string("8C2318")
    for column, width in zip(t.columns, widths):
        column.width = Cm(width)
    repeat = OxmlElement("w:tblHeader")
    repeat.set(qn("w:val"), "true")
    t.rows[0]._tr.get_or_add_trPr().append(repeat)
    for row in t.rows:
        keep = OxmlElement("w:cantSplit")
        row._tr.get_or_add_trPr().append(keep)
    doc.add_paragraph()
    return t


def editorial(ep, plan):
    """The complete record: what was chosen, what was not, and why."""
    S, info = sentences(ep), ep.info
    order = list(S)
    blocks = ep.read("exchanges.json")["blocks"]
    exchanges = [b for b in blocks if b["kind"] == "exchange"]
    approvals = ep.read("approvals.json", default={})
    doc = document(f"{ep.id} editorial report", f"{info['title']}. {info['guest']}. {date.today():%d %B %Y}.")
    doc.add_paragraph(f"The whole recording was read: {len(S)} sentences, from {tc(S[order[0]]['start'])[:8]} to "
                      f"{tc(S[order[-1]]['end'])[:8]}. It contains {len(exchanges)} question-and-answer exchanges, and each "
                      f"was considered for both kinds of clip. {len(plan)} clips are proposed.")
    doc.add_heading("Proposed clips, strongest first", 1)
    for c in plan:
        kind = "highlight" if c["category"] == HIGHLIGHT else "qa"
        weights = CONFIG["scoring"][kind]
        doc.add_heading(f"{c['id']}. {c['title']}", 2)
        rows = [("Category", c["category"]), ("Topic", c["topic"]), ("Interview question", c["question"]),
                ("In the original", f"{tc(c['start'])} to {tc(c['end'])}"),
                ("Finished length", f"{mmss(c['total'])} ({c['total']:.1f} seconds, end card included)"),
                ("Opening sentence", c["opening"]), ("Closing sentence", c["closing"]), ("Why this clip", c["rationale"]),
                ("Context check", c["context_check"]),
                ("Score", f"{c['score']} of 100. " + ", ".join(
                    f"{k.replace('_', ' ')} {c['ratings'][k]}/5" for k in weights)),
                ("Decision", "Approved by you" if c["id"] in approvals else "Waiting for your decision")]
        rows += [("Note", n) for n in c["notes"]]
        grid(doc, ("Item", "Detail"), rows, (4.2, 21.8))
    doc.add_heading("Every exchange in the interview", 1)
    grid(doc, ("Exchange", "Time", "Question", "As a complete Q&A", "As a short highlight"),
         [(b["id"], f"{tc(S[b['from']]['start'])[:8]} to {tc(S[b['to']]['end'])[:8]}", b["question"], b["qa_verdict"],
           b["highlight_verdict"]) for b in exchanges], (2.0, 3.6, 7.4, 6.5, 6.5))
    path = ep.folder("report") / f"{ep.id}_editorial_report.docx"
    doc.save(path)
    return path


def captions(ep, plan):
    for c in plan:
        text = str(c.get("caption", "")).strip()
        if text:
            (ep.folder("linkedin") / f"{c['file']}.txt").write_text(text + "\n", encoding="utf-8")


def tracker_rows(ep, plan):
    return [{"Episode ID": ep.id, "Clip ID": f"{ep.id}_{c['id']}", "Clip category": c["category"], "Topic": c["topic"],
             "Interview question": c["question"], "Original start timestamp": tc(c["start"]),
             "Original end timestamp": tc(c["end"]), "Final duration": mmss(c["total"]), "Opening sentence": c["opening"],
             "Editorial rationale": c["rationale"], "Export filename": f"{c['file']}.mp4", "Score": c["score"],
             "Subtitle status": "Not started", "Quality control status": "Not checked", "Publication status": "Not ready"}
            for c in plan]


def set_aside_old(ep, clip):
    """A clip re-cut under a new title replaces its old files; the old ones are kept in _work/replaced."""
    for key in ("highlights", "qa", "subtitles", "linkedin"):
        for old in ep.folder(key).glob(f"{ep.id}_{clip['id']}_*"):
            if old.stem != clip["file"]:
                away = ep.folder("work") / "replaced"
                away.mkdir(exist_ok=True)
                shutil.move(old, away / old.name)


def finish(ep, clips):
    """Deliver the clips that passed everything. Returns (delivered, held back with reasons)."""
    info = ep.info
    if fingerprint(ep.original) != info["sha256"]:
        raise Stop("The original recording has changed since it was taken in. Nothing was delivered; please tell the user.")
    delivered, held, rows, updates = [], [], [], []
    doc = document(f"{ep.id} quality control report", f"{info['title']}. {date.today():%d %B %Y}.")
    doc.add_paragraph("Every figure below was measured on the exported file. A clip is delivered only when all checks pass.")
    for c in clips:
        good, checks, open_items = verdict(ep, c)
        work = ep.folder("work") / "render" / c["file"]
        update = {"Clip ID": f"{ep.id}_{c['id']}"}
        if checks:
            result = json.loads((work / "quality.json").read_text(encoding="utf-8"))
            update["Final duration"] = mmss(result["length"])
            doc.add_heading(f"{c['id']}. {c['title']} ({'passed' if good else 'not passed'})", 1)
            grid(doc, ("Check", "Result", "Measured"), checks, (12.0, 2.2, 11.8))
            if result["differences"]:
                doc.add_paragraph("Places where the second listener heard something different. Worth a listen:")
                grid(doc, ("Time in clip", "Subtitle says", "Second listener heard"),
                     [(d["at"][3:-2], d["ours"] or "(nothing)", d["heard"] or "(nothing)") for d in result["differences"]],
                     (3.0, 11.5, 11.5))
        if good:
            set_aside_old(ep, c)
            shutil.copy2(work / "clip.mp4", ep.out_folder(c["category"]) / f"{c['file']}.mp4")
            shutil.copy2(work / "clip.srt", ep.folder("subtitles") / f"{c['file']}.srt")
            delivered.append(c)
            update.update({"Subtitle status": "Checked", "Quality control status": "Passed",
                           "Publication status": "Ready for review"})
        else:
            held.append((c, open_items))
            update.update({"Subtitle status": "Draft" if checks else "Not started",
                           "Quality control status": "Failed" if checks else "Not checked"})
        updates.append(update)
    captions(ep, delivered)
    doc.add_paragraph(f"Original recording unchanged. SHA-256 fingerprint: {info['sha256']}")
    doc.save(ep.folder("quality") / f"{ep.id}_quality_report.docx")
    tracker.put(ep, updates, "Ready for review" if delivered and not held else "In production")
    return delivered, held
