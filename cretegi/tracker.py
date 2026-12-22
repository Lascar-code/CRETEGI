"""The editorial tracker: one workbook for all episodes. The user's own columns are never overwritten."""
from openpyxl import Workbook, load_workbook
from openpyxl.formatting.rule import FormulaRule
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter as L
from openpyxl.worksheet.datavalidation import DataValidation

from .common import HIGHLIGHT, QA, Stop, tc, workspace

ROWS, HEAD = 300, 3
SUBTITLE = ["Not started", "Draft", "Checked"]
QUALITY = ["Not checked", "Failed", "Passed"]
PUBLICATION = ["Not ready", "Ready for review", "Approved", "Scheduled", "Published", "Not used"]
STAGES = ["Received", "Transcribed", "Clip list sent", "In production", "Ready for review", "Complete"]
# (header, width, who fills it)
CLIPS = [("Episode ID", 11, "system"), ("Clip ID", 11, "system"), ("Clip category", 15, "system"), ("Topic", 24, "system"),
         ("Interview question", 38, "system"), ("Original start timestamp", 15, "system"),
         ("Original end timestamp", 15, "system"), ("Final duration", 10, "system"), ("Opening sentence", 42, "system"),
         ("Editorial rationale", 46, "system"), ("Export filename", 44, "system"), ("Subtitle status", 13, "system"),
         ("Quality control status", 13, "system"), ("Publication status", 17, "you"), ("Published on", 13, "you"),
         ("LinkedIn link", 26, "you"), ("Notes", 30, "you"), ("Score", 8, "system")]
EPISODES = [("Episode ID", 11, "system"), ("Episode title", 40, "system"), ("Guest", 24, "system"),
            ("Recording length", 13, "system"), ("Stage", 18, "system"), ("Clips planned", 10, "formula"),
            ("Highlights", 11, "formula"), ("Complete Q&A", 11, "formula"), ("Passed quality control", 12, "formula"),
            ("Published", 11, "formula"), ("Left to publish", 11, "formula"), ("Notes", 40, "you")]
COL = {name: i for i, (name, *_) in enumerate(CLIPS, 1)}
FILL = dict(system="1F6F5C", formula="5C6864", you="B7791F")
THIN = Side(style="thin", color="D9DCD6")


def path():
    return workspace() / "CRETEGI_tracker.xlsx"


def header(ws, columns, title):
    ws["A1"] = title
    ws["A1"].font = Font(name="Arial", size=14, bold=True, color="12211D")
    ws["A2"] = "Green and grey columns fill themselves. Gold columns are yours."
    ws["A2"].font = Font(name="Arial", size=10, italic=True, color="5C6864")
    for i, (name, width, who) in enumerate(columns, 1):
        c = ws.cell(HEAD, i, name)
        c.font = Font(name="Arial", size=10, bold=True, color="FFFFFF")
        c.fill = PatternFill("solid", fgColor=FILL[who])
        c.alignment = Alignment(wrap_text=True, vertical="center")
        ws.column_dimensions[L(i)].width = width
    ws.row_dimensions[HEAD].height = 44
    ws.auto_filter.ref = f"A{HEAD}:{L(len(columns))}{HEAD + ROWS}"
    ws.page_setup.orientation, ws.page_setup.fitToWidth, ws.page_setup.fitToHeight = "landscape", 1, 0
    ws.sheet_properties.pageSetUpPr.fitToPage = True
    ws.print_title_rows = f"{HEAD}:{HEAD}"


def body(ws, columns, rows):
    for r in range(HEAD + 1, HEAD + rows + 1):
        for i in range(1, len(columns) + 1):
            c = ws.cell(r, i)
            c.font = Font(name="Arial", size=10)
            c.alignment = Alignment(wrap_text=True, vertical="top")
            c.border = Border(bottom=THIN)


def choices(ws, column, values):
    dv = DataValidation(type="list", formula1='"' + ",".join(values) + '"', allow_blank=True)
    dv.error, dv.errorTitle = "Please pick one of the listed values.", "Not in the list"
    ws.add_data_validation(dv)
    dv.add(f"{L(column)}{HEAD + 1}:{L(column)}{HEAD + ROWS}")


def shade(ws, column, value, fill, ink):
    cell = f"{L(column)}{HEAD + 1}"
    ws.conditional_formatting.add(f"{cell}:{L(column)}{HEAD + ROWS}", FormulaRule(
        formula=[f'${cell}="{value}"'], fill=PatternFill("solid", bgColor=fill), font=Font(color=ink, bold=True)))


def create(target):
    wb = Workbook()
    ws = wb.active
    ws.title = "Clips"
    header(ws, CLIPS, "CRETEGI podcast clips")
    body(ws, CLIPS, ROWS)
    ws.freeze_panes = f"C{HEAD + 1}"
    for r in range(HEAD + 1, HEAD + ROWS + 1):
        ws.cell(r, COL["Final duration"]).alignment = Alignment(horizontal="center", vertical="top")
        ws.cell(r, COL["Published on"]).number_format = "yyyy-mm-dd"
    choices(ws, COL["Clip category"], [HIGHLIGHT, QA])
    choices(ws, COL["Subtitle status"], SUBTITLE)
    choices(ws, COL["Quality control status"], QUALITY)
    choices(ws, COL["Publication status"], PUBLICATION)
    good, warn, bad, blue = ("DDEFE6", "17573F"), ("FBEBC8", "7A4B00"), ("F8DAD5", "8C2318"), ("DCE8F5", "1D4B7A")
    for col, value, tone in [("Quality control status", "Passed", good), ("Quality control status", "Failed", bad),
                             ("Subtitle status", "Checked", good),
                             ("Publication status", "Ready for review", warn), ("Publication status", "Approved", blue),
                             ("Publication status", "Scheduled", blue), ("Publication status", "Published", good)]:
        shade(ws, COL[col], value, *tone)

    es = wb.create_sheet("Episodes")
    header(es, EPISODES, "CRETEGI podcast episodes")
    body(es, EPISODES, 60)
    es.freeze_panes = f"C{HEAD + 1}"
    es.auto_filter.ref = f"A{HEAD}:{L(len(EPISODES))}{HEAD + 60}"
    rng = lambda name: f"Clips!${L(COL[name])}${HEAD + 1}:${L(COL[name])}${HEAD + ROWS}"
    for r in range(HEAD + 1, HEAD + 61):
        count = lambda *extra: f'=IF($A{r}="","",COUNTIFS({",".join([rng("Episode ID"), f"$A{r}", *extra])}))'
        es.cell(r, 6, count())
        es.cell(r, 7, count(rng("Clip category"), f'"{HIGHLIGHT}"'))
        es.cell(r, 8, count(rng("Clip category"), f'"{QA}"'))
        es.cell(r, 9, count(rng("Quality control status"), '"Passed"'))
        es.cell(r, 10, count(rng("Publication status"), '"Published"'))
        es.cell(r, 11, f'=IF($A{r}="","",F{r}-J{r}-COUNTIFS({rng("Episode ID")},$A{r},{rng("Publication status")},"Not used"))')
        for i in range(6, 12):
            es.cell(r, i).number_format = "0"
    dv = DataValidation(type="list", formula1='"' + ",".join(STAGES) + '"', allow_blank=True)
    es.add_data_validation(dv)
    dv.add(f"E{HEAD + 1}:E{HEAD + 60}")

    hs = wb.create_sheet("How to use")
    hs.column_dimensions["A"].width, hs.column_dimensions["B"].width = 26, 96
    for r, row in enumerate([
            ("How to use this tracker", ""),
            ("You fill in", "Gold columns only: Publication status, Published on, LinkedIn link and Notes."),
            ("The system fills in", "Green columns. Claude updates them as clips are planned, cut and checked."),
            ("Calculated", "Grey columns on the Episodes sheet. They count the clips for you; leave the formulas in place."),
            ("Several episodes", "Every episode goes in the same two sheets. Filter by Episode ID to see one."),
            ("Timestamps", "Position in the original recording, as hours:minutes:seconds.thousandths."),
            ("Final duration", "Minutes:seconds. Planned at first, then measured on the finished file, two-second end card included."),
            ("Publication status", "The system sets Ready for review once every check has passed. Only you approve and publish."),
            ("Score", "Out of 100. From 80: publish first. 65 to 79: reserve. Lower scores are not proposed.")], 1):
        for i, value in enumerate(row, 1):
            c = hs.cell(r, i, value or None)
            c.font = Font(name="Arial", size=14 if r == 1 else 10, bold=i == 1)
            c.alignment = Alignment(wrap_text=True, vertical="top")
    wb.save(target)


def open_book():
    p = path()
    if not p.exists():
        create(p)
    return load_workbook(p)


def save(wb):
    try:
        wb.save(path())
    except PermissionError:
        raise Stop("The tracker is open in another program. Close it there and run this again.") from None


def row_for(ws, column, key):
    """The row that holds this ID, or the first empty one."""
    for r in range(HEAD + 1, ws.max_row + 1):
        value = ws.cell(r, column).value
        if value == key:
            return r, False
        if value in (None, ""):
            return r, True
    raise Stop("The tracker is full. Ask Claude to add more rows.")


def put(ep, clips, stage=None, recut=False):
    """Write the system's columns for these clips. `clips` is a list of {column name: value}."""
    open_states = [None, "Not ready", "Ready for review"] + ["Approved", "Scheduled"] * recut  # A new cut needs a new look
    wb = open_book()
    ws, es = wb["Clips"], wb["Episodes"]
    for clip in clips:
        r, new = row_for(ws, COL["Clip ID"], clip["Clip ID"])
        if new:
            clip = {"Subtitle status": "Not started", "Quality control status": "Not checked",
                    "Publication status": "Not ready", **clip}
        for name, value in clip.items():
            mine = dict((n, w) for n, _, w in CLIPS)[name] == "you"
            now = ws.cell(r, COL[name]).value
            if mine and not new and not (name == "Publication status" and now in open_states):
                continue  # Anything the user has typed or decided stays
            ws.cell(r, COL[name]).value = value
    r, _ = row_for(es, 1, ep.id)
    info = ep.info
    for i, value in enumerate([ep.id, info["title"], info["guest"], tc(info["duration"])[:8], stage or es.cell(r, 5).value], 1):
        es.cell(r, i).value = value
    save(wb)
    return path()


def mark(clip_id, status, link=None, date=None):
    """Record the user's own decision about a clip, when they ask Claude to."""
    if status not in PUBLICATION:
        raise Stop(f"Publication status is one of: {', '.join(PUBLICATION)}.")
    wb = open_book()
    ws = wb["Clips"]
    r, new = row_for(ws, COL["Clip ID"], clip_id)
    if new:
        raise Stop(f"{clip_id} is not in the tracker.")
    ws.cell(r, COL["Publication status"]).value = status
    if link:
        ws.cell(r, COL["LinkedIn link"]).value = link
    if date:
        ws.cell(r, COL["Published on"]).value = date
    save(wb)
