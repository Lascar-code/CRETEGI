"""Cut a podcast interview into short highlights and complete question-and-answer clips.

  python clips.py listen VIDEO [--terms "names, terms"]    write _work/transcript.txt: every sentence, numbered and timed
  python clips.py look VIDEO 00:01:10 00:02:30 ...         write _work/frames_01.jpg and so on: still frames at these times
  python clips.py cut VIDEO                                cut the clips listed in _work/clips.json, check every file,
                                                           and write the clip list and the report

The video itself is only ever read. Clips are chosen by sentence number; the exact times come from the sound.
"""
import difflib
import hashlib
import json
import os
import re
import subprocess
import sys
from pathlib import Path

import imageio_ffmpeg
import numpy as np

FFMPEG = imageio_ffmpeg.get_ffmpeg_exe()
RATE = 16000
PIECE_S = 300  # Five minutes at a time, each saved as it finishes, so an interruption costs little
MODEL = "large-v3-turbo"
ABBREVIATIONS = set("dr. mr. mrs. ms. prof. st. vs. etc. no. approx. inc. ltd. fig. e.g. i.e.".split())


def ffmpeg(*args, text=True):
    p = subprocess.run([FFMPEG, "-hide_banner", "-nostats", "-nostdin", *map(str, args)], capture_output=True)
    if p.returncode:
        sys.exit("FFmpeg failed:\n" + p.stderr.decode("utf-8", "replace")[-1500:])
    return p.stderr.decode("utf-8", "replace") if text else p.stdout


def read_json(path):
    return json.loads(path.read_text(encoding="utf-8-sig"))


def tc(seconds):
    ms = round(max(0.0, seconds) * 1000)
    return f"{ms // 3600000:02}:{ms // 60000 % 60:02}:{ms // 1000 % 60:02}.{ms % 1000:03}"


def sound(path, start=0.0, length=None):
    """The sound as numbers: one channel, 16,000 a second."""
    window = ["-ss", f"{start:.3f}"] + (["-t", f"{length:.3f}"] if length else [])
    raw = ffmpeg("-v", "error", *window, "-i", path, "-vn", "-af", f"aresample={RATE}:async=1:first_pts=0", "-ac", 1,
                 "-f", "s16le", "-", text=False)
    return np.frombuffer(raw, np.int16).astype(np.float32) / 32768


def levels(audio):
    """Loudness in dB, one value per 10 ms."""
    x = audio[:len(audio) // 160 * 160].reshape(-1, 160)
    return 20 * np.log10(np.sqrt((x ** 2).mean(1)) + 1e-7)


def pause_depth(level):
    """How far below speech a pause must fall: 15 dB, or less when the room itself is noisy."""
    return float(np.clip(np.percentile(level, 75) - np.percentile(level, 5) - 6, 6, 15))


def fingerprint(path):
    """Changes if a single byte of the file changes."""
    with open(path, "rb") as f:
        return hashlib.file_digest(f, "sha256").hexdigest()


def awake():
    """Stop Windows from going to sleep while this runs. It ends with the program."""
    if os.name == "nt":
        import ctypes
        ctypes.windll.kernel32.SetThreadExecutionState(0x80000001)


# ---------------------------------------------------------------- listen

def speech_model(work):
    os.environ.update(HF_HUB_DISABLE_TELEMETRY="1", HF_HUB_DISABLE_PROGRESS_BARS="1")
    from faster_whisper import WhisperModel
    return WhisperModel(MODEL, device="cpu", compute_type="int8", cpu_threads=4, download_root=str(work / "model"))


def hear(model, audio, terms=""):
    names = [t.strip() for t in terms.split(",") if t.strip()]
    hint = " ".join(f"They discuss {', '.join(names[i:i + 3])}." for i in range(0, len(names), 3)) or None
    found, _ = model.transcribe(audio, language="en", word_timestamps=True, vad_filter=True, hotwords=hint,
                                condition_on_previous_text=False)
    return [dict(w=w.word.strip(), start=round(float(w.start), 3), end=round(float(w.end), 3), p=round(float(w.probability), 2))
            for s in found for w in s.words if w.word.strip()]


def listen(video, work, terms):
    awake()
    if not (work / "original.txt").exists():  # Proof, later on, that the recording was not altered
        (work / "original.txt").write_text(fingerprint(video), encoding="utf-8")
    audio = sound(video)
    print(f"{len(audio) / RATE:.0f} seconds of sound. Loading the speech model (first time: a 1.6 GB download)...", flush=True)
    model, edges, words = speech_model(work), [0], []
    while len(audio) - edges[-1] > PIECE_S * RATE * 1.25:  # Divide at the quietest moment near each five-minute mark
        a = edges[-1] + (PIECE_S - 15) * RATE
        near = audio[a:a + 30 * RATE].reshape(-1, 4000)
        edges.append(a + int((near ** 2).mean(1).argmin()) * 4000 + 2000)
    edges.append(len(audio))
    for k, (a, b) in enumerate(zip(edges, edges[1:]), 1):
        part = work / f"heard_{k:02}.json"
        if not part.exists():
            found = hear(model, audio[a:b], terms)
            for w in found:
                w["start"], w["end"] = round(w["start"] + a / RATE, 3), round(w["end"] + a / RATE, 3)
            part.write_text(json.dumps(found), encoding="utf-8")
        words += read_json(part)
        print(f"heard up to {tc(b / RATE)} of {tc(len(audio) / RATE)}", flush=True)
    number_sentences(words)
    (work / "words.json").write_text(json.dumps(words), encoding="utf-8")
    write_transcript(words, audio, work)


def number_sentences(words):
    def ends(w):
        t = w["w"].rstrip("\"'”’)").lower()
        return t.endswith((".", "?", "!")) and t not in ABBREVIATIONS and not re.fullmatch(r"([a-z]\.)+", t)

    n = 1
    for w, after in zip(words, words[1:] + [None]):
        w["s"] = n
        if after and (ends(w) or after["start"] - w["end"] > 1.5):
            n += 1


def sentences(words):
    out = {}
    for w in words:
        s = out.setdefault(f"S{w['s']:04}", dict(start=w["start"], words=[]))
        s["words"].append(w["w"])
        s["end"] = w["end"]
    return out


def write_transcript(words, audio, work):
    S, level, lines = sentences(words), levels(audio), []
    covered = np.zeros(len(level), bool)
    for w in words:
        covered[max(0, int(w["start"] * 100) - 40):int(w["end"] * 100) + 41] = True
    loud = np.convolve((level > np.median(level[covered]) - 12) & ~covered, np.ones(50) / 50, "same") > 0.5
    edges = np.flatnonzero(np.diff(np.concatenate([[0], loud, [0]])))
    lines += [f"CHECK: sound but no words from {tc(a / 100)} to {tc(b / 100)}" for a, b in edges.reshape(-1, 2) if b - a >= 200]
    before = 0.0
    for key, s in S.items():
        gap = s["start"] - before
        lines.append(f"{key} {tc(s['start'])[3:-1]} {'(pause %.1f) ' % gap if gap >= 0.8 else ''}{' '.join(s['words'])}")
        before = s["end"]
    head = f"{len(S)} sentences, {len(words)} words. Speech runs from {tc(words[0]['start'])} to {tc(before)} of {tc(len(audio) / RATE)}."
    (work / "transcript.txt").write_text(head + "\n" + "\n".join(lines) + "\n", encoding="utf-8")
    print(head, flush=True)


# ---------------------------------------------------------------- look

def look(video, work, times):
    from PIL import Image, ImageDraw
    tiles = []
    for t in times:
        s = sum(float(x) * 60 ** i for i, x in enumerate(reversed(t.split(":"))))
        ffmpeg("-v", "error", "-y", "-ss", f"{s:.3f}", "-i", video, "-frames:v", 1, "-vf", "scale=480:-2", work / "frame.png")
        im = Image.open(work / "frame.png").convert("RGB")
        ImageDraw.Draw(im).text((6, 4), t, fill="white", stroke_width=3, stroke_fill="black", font_size=20)
        tiles.append(im)
    (work / "frame.png").unlink()
    w, h = tiles[0].size
    for k in range(0, len(tiles), 12):  # Twelve to a sheet
        page = Image.new("RGB", (w * 4, h * -(-len(tiles[k:k + 12]) // 4)))
        for i, im in enumerate(tiles[k:k + 12]):
            page.paste(im, (i % 4 * w, i // 4 * h))
        page.save(work / f"frames_{k // 12 + 1:02}.jpg", quality=85)
        print(f"frames_{k // 12 + 1:02}.jpg: {' '.join(times[k:k + 12])}", flush=True)


# ---------------------------------------------------------------- cut

SHORT, FULL = "1 Short highlights", "2 Complete questions and answers"


def quiet_gap(level, low, high):
    """The longest silence between two moments: (start, end, how many dB below speech it is)."""
    a, b = max(0, int(low * 100)), min(len(level), int(high * 100) + 1)
    speech, needed = np.percentile(level, 75), pause_depth(level)
    smooth = np.convolve(level[a:b], np.ones(3) / 3, "same")
    edges = np.flatnonzero(np.diff(np.concatenate([[0], smooth < speech - needed, [0]])))
    runs = sorted(edges.reshape(-1, 2), key=lambda r: r[0] - r[1])
    if runs and runs[0][1] - runs[0][0] >= 6:
        i, j = runs[0]
        return (a + i) / 100, (a + j) / 100, float(speech - level[a + i:a + j].mean())
    i = int(smooth.argmin())  # No silence at all: the quietest moment, reported as a problem
    return (a + i) / 100, (a + i) / 100, float(speech - smooth[i])


def find(words, sentence, phrase, first):
    """Position of a clip's first or last word: a whole sentence, or the point inside it where a phrase begins or ends."""
    at = [i for i, w in enumerate(words) if f"S{w['s']:04}" == sentence]
    if not at:
        sys.exit(f"There is no sentence {sentence}.")
    if not phrase:
        return at[0] if first else at[-1]
    want = [plain(x) for x in phrase.split()]
    for i in at[:len(at) - len(want) + 1]:
        if [plain(w["w"]) for w in words[i:i + len(want)]] == want:
            return i if first else i + len(want) - 1
    sys.exit(f"\"{phrase}\" is not in {sentence}.")


def plan(video, work):
    """Turn the chosen sentences into exact times, each in the silence between two sentences."""
    words, info, out = read_json(work / "words.json"), probe(video), []
    level = levels(sound(video))
    for c in read_json(work / "clips.json"):
        i, j = find(words, c["from"], c.get("starts_with"), first=True), find(words, c["to"], c.get("ends_with"), first=False)
        before = words[i - 1]["end"] if i else 0.0
        after = words[j + 1]["start"] if j + 1 < len(words) else info["length"]
        a, b, clear_in = quiet_gap(level, before - 0.1, words[i]["start"] + 0.1)
        start = max(a, b - 0.20)
        a, b, clear_out = quiet_gap(level, words[j]["end"] - 0.1, after + 0.1)
        end = min(a + 0.45, max(a, b - 0.06))
        start, length = round(start * info["fps"]) / info["fps"], round((end - start) * info["fps"]) / info["fps"]
        text = " ".join(w["w"] for w in words[i:j + 1])
        problems = [] if j > i else ["ends before it starts"]
        if c["id"][0] == "H" and not 45 <= length <= 90:
            problems.append(f"{length:.1f} s long; a highlight must run 45 to 90 s")
        for clear, where in ((clear_in, "before the first word"), (clear_out, "after the last word")):
            if clear < pause_depth(level):
                problems.append(f"no clear silence {where} ({clear:.0f} dB)")
        name = re.sub(r'[<>:"/\\|?*]', "", c["title"]).strip(" .")
        out.append(dict(c, start=start, length=length, end=start + length, text=text, problems=problems,
                        file=f"{SHORT if c['id'][0] == 'H' else FULL}/{c['id']} {name}.mp4"))
    return out, info


def probe(path):
    """Length, picture and sound of a file, as FFmpeg reports them."""
    import av
    with av.open(str(path)) as f:
        v, a = f.streams.video[0], f.streams.audio[0]
        return dict(length=f.duration / 1e6, width=v.codec_context.width, height=v.codec_context.height,
                    fps=float(v.average_rate), video=v.codec_context.name, audio=a.codec_context.name,
                    picture_s=float((v.duration or 0) * v.time_base), sound_s=float((a.duration or 0) * a.time_base))


def cut(video, work, only):
    """Cut every chosen clip, check each finished file against the original, then write the list and the report."""
    awake()
    clips, info = plan(video, work)
    for c in clips:
        print(f"{c['id']}  {tc(c['start'])} to {tc(c['end'])}  {c['length']:6.1f} s  {'; '.join(c['problems'])}", flush=True)
    if any("must run" in x or "before it starts" in x for c in clips for x in c["problems"]):
        sys.exit("Nothing was cut: change the sentences chosen for the clips marked above.")
    if not (work / "report.json").exists():
        sys.exit("Nothing was cut: write _work/report.json first.")
    root, model, original = work.parent, speech_model(work), sound(video)
    done = read_json(work / "checks.json") if (work / "checks.json").exists() else {}
    for c in clips:
        out, key = root / c["file"], [c["file"], c["start"], c["length"]]
        if (only and c["id"] not in only) or (not only and out.exists() and done.get(c["id"], {}).get("key") == key):
            continue
        for old in root.glob(f"[12] */{c['id']} *.mp4"):  # An earlier cut of the same clip, made by this program
            old.unlink()
        out.parent.mkdir(exist_ok=True)
        ffmpeg("-v", "error", "-y", "-ss", f"{c['start']:.3f}", "-i", video, "-t", f"{c['length']:.3f}", "-map", "0:v:0",
               "-map", "0:a:0", "-map_metadata", -1, "-c:v", "libx264", "-preset", "medium", "-crf", 18, "-pix_fmt", "yuv420p",
               "-af", f"afade=t=in:d=0.03,afade=t=out:st={c['length'] - 0.05:.3f}:d=0.05", "-c:a", "aac", "-b:a", "192k",
               "-movflags", "+faststart", work / "part.mp4")
        (work / "part.mp4").replace(out)
        done[c["id"]] = dict(key=key, checks=check(video, original, info, c, out, model))
        (work / "checks.json").write_text(json.dumps(done, indent=1), encoding="utf-8")
        failed = [f"{name}: {detail}" for name, good, detail in done[c["id"]]["checks"] if not good]
        print(f"{c['id']} cut and checked: {'ALL PASSED' if not failed else 'FAILED ' + '; '.join(failed)}", flush=True)
    same = fingerprint(video) == (work / "original.txt").read_text(encoding="utf-8")
    print("The original recording is unchanged." if same else "WARNING: the original recording has changed.", flush=True)
    write_documents(video, work, clips, info, done, same)


def check(video, original, info, c, out, model):
    """Each row: what was checked, whether it passed, and what was measured."""
    f, rows = probe(out), []
    limit = 45 <= f["length"] <= 90 if c["id"][0] == "H" else True
    rows.append(["Right length", limit and abs(f["length"] - c["length"]) < 0.1, f"{f['length']:.2f} s"])
    rows.append(["Same picture size and speed as the original, playable everywhere",
                 (f["video"], f["audio"], f["width"], f["height"], round(f["fps"], 2))
                 == ("h264", "aac", info["width"], info["height"], round(info["fps"], 2)), f"{f['width']}x{f['height']}, {f['fps']:.0f} fps"])
    p = subprocess.run([FFMPEG, "-v", "error", "-xerror", "-nostdin", "-i", str(out), "-f", "null", "-"], capture_output=True)
    rows.append(["Plays from start to end without errors", p.returncode == 0 and not p.stderr.strip(),
                 p.stderr.decode("utf-8", "replace").strip()[:100] or "no errors"])
    rows.append(["Sound and picture are the same length", abs(f["picture_s"] - f["sound_s"]) < 0.12,
                 f"{f['picture_s'] - f['sound_s']:+.2f} s"])
    ours, a = sound(out), int(round(c["start"] * RATE))
    theirs = original[a:a + len(ours)]
    n = min(len(ours), len(theirs))
    size = 2 ** int(np.ceil(np.log2(2 * n)))
    match = np.fft.irfft(np.fft.rfft(ours[:n], size) * np.conj(np.fft.rfft(theirs[:n], size)), size)
    shift = int(match.argmax())
    shift = shift - size if shift > size // 2 else shift
    alike = float(match.max() / (np.linalg.norm(ours[:n]) * np.linalg.norm(theirs[:n]) + 1e-9))
    rows.append(["Sound is the original's, at the listed times", abs(shift) / RATE <= 0.02 and alike > 0.97,
                 f"{alike:.1%} alike, {shift / RATE * 1000:+.0f} ms apart"])
    apart = [float(np.abs(still(out, t) - still(video, c["start"] + t)).mean()) for t in
             (0.0, c["length"] * 0.25, c["length"] * 0.5, c["length"] * 0.75, c["length"] - 0.2)]
    rows.append(["Picture is the original's, at the listed times", max(apart) < 4, f"largest difference {max(apart) / 2.55:.1f}%"])
    level, whole = levels(ours), levels(original)
    speech, needed = np.percentile(whole, 75), pause_depth(whole)
    rows.append(["Starts and ends in silence, not inside a word", speech - max(level[3:7].max(), level[-9:-5].max()) >= needed,
                 f"{speech - level[3:7].max():.0f} and {speech - level[-9:-5].max():.0f} dB below speech"])
    said, first, last = [plain(w) for w in c["text"].split()], hear(model, ours[:12 * RATE]), hear(model, ours[-12 * RATE:])
    first, last = [plain(w["w"]) for w in first][:4], [plain(w["w"]) for w in last][-4:]
    good = [difflib.SequenceMatcher(None, " ".join(x), " ".join(y)).ratio() > 0.75 for x, y in ((first, said[:4]), (last, said[-4:]))]
    rows.append(["Heard again: first and last words are complete", all(good), f"\"{' '.join(first)} ... {' '.join(last)}\""])
    return [[name, bool(ok), detail] for name, ok, detail in rows]


def plain(word):
    return re.sub(r"[^\w%]+", "", word.lower())


def still(path, t):
    """One small grey picture from the video."""
    raw = ffmpeg("-v", "error", "-ss", f"{t:.3f}", "-i", path, "-frames:v", 1, "-vf", "scale=160:90,format=gray", "-f", "rawvideo", "-",
                 text=False)
    return np.frombuffer(raw, np.uint8).astype(np.float32)


# ---------------------------------------------------------------- the list and the report

def save(document, path):
    try:
        document.save(path)
    except PermissionError:
        sys.exit(f"{path.name} is open in Word. Close it, then run the same command again; finished clips are kept.")


def write_documents(video, work, clips, info, done, same):
    from docx import Document
    from docx.enum.section import WD_ORIENT
    from docx.shared import Cm, Pt

    def new(title):
        d = Document()
        page = d.sections[0]
        page.orientation, page.page_width, page.page_height = WD_ORIENT.LANDSCAPE, Cm(29.7), Cm(21)
        page.left_margin = page.right_margin = page.top_margin = page.bottom_margin = Cm(1.8)
        d.styles["Normal"].font.name, d.styles["Normal"].font.size = "Calibri", Pt(11)
        d.add_heading(title, 0)
        return d

    def table(d, head, rows, widths):
        t = d.add_table(1, len(head), style="Light Grid Accent 1")
        t.autofit = False
        for column, width in zip(t.columns, widths):
            column.width = Cm(width)
        for cells, row in [(t.rows[0].cells, head)] + [(t.add_row().cells, x) for x in rows]:
            for cell, text, width in zip(cells, row, widths):
                cell.width, cell.text = Cm(width), str(text)
        d.add_paragraph()

    def minutes(s):
        return f"{int(round(s)) // 60}:{int(round(s)) % 60:02}"

    short, full = [c for c in clips if c["id"][0] == "H"], [c for c in clips if c["id"][0] == "Q"]
    d = new("Clip list")
    d.add_paragraph(f"Times are positions in the original recording: {video.name} ({minutes(info['length'])}).")
    for name, group in ((f"Short highlights ({len(short)})", short), (f"Complete questions and answers ({len(full)})", full)):
        d.add_heading(name, 1)
        table(d, ["Clip", "Start", "End", "Length", "Title", "What it covers"],
              [[c["id"], tc(c["start"])[:-1], tc(c["end"])[:-1], minutes(c["length"]), c["title"], c["about"]] for c in group],
              [1.4, 2.7, 2.7, 1.7, 6.5, 11.1])
    save(d, work.parent / "Clip list.docx")

    notes = read_json(work / "report.json")
    d = new("Review and checks")
    for heading, text in notes["sections"]:
        d.add_heading(heading, 1)
        for line in text if isinstance(text, list) else [text]:
            d.add_paragraph(line, style="List Bullet" if isinstance(text, list) else None)
    d.add_heading("Every question in the interview", 1)
    table(d, ["Asked at", "Question", "Result"], notes["questions"], [2.4, 13.7, 10])
    d.add_heading("Checks on the finished files", 1)
    d.add_paragraph("The original recording was not changed: its digital fingerprint is the same before and after." if same else
                    "WARNING: the original recording's digital fingerprint changed during the work.")
    names = [row[0] for row in done[clips[0]["id"]]["checks"]]
    results = {c["id"]: {n: ok for n, ok, _ in done[c["id"]]["checks"]} for c in clips}
    table(d, ["Check", "Passed", "Not passed"], [[n, f"{sum(r[n] for r in results.values())} of {len(clips)}",
                                                 ", ".join(i for i, r in results.items() if not r[n]) or "none"] for n in names], [15, 3, 8.1])
    save(d, work.parent / "Report.docx")
    print("Wrote Clip list.docx and Report.docx", flush=True)


if __name__ == "__main__":
    import argparse
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("step", choices=["listen", "look", "cut"])
    p.add_argument("video", type=Path)
    p.add_argument("times", nargs="*", help="look: moments in the video. cut: only these clips, for example H01 Q03")
    p.add_argument("--terms", default="")
    p.add_argument("--model", default=MODEL, help="small.en needs a third of the memory and is less accurate")
    o = p.parse_args()
    MODEL = o.model
    folder = o.video.absolute().parent / "_work"
    folder.mkdir(exist_ok=True)
    if o.step == "listen":
        listen(o.video, folder, o.terms)
    elif o.step == "look":
        look(o.video, folder, o.times)
    else:
        cut(o.video, folder, o.times)
