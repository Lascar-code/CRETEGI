"""Stage 5. Measure every finished file. A clip passes only if every check ran and every check passed."""
import difflib
import json
import re

import numpy as np

from . import frames, subtitles
from .common import CONFIG, HIGHLIGHT, Stop, run, tc
from .intake import pcm, probe
from .plan import pause_depth
from .render import loudness
from .transcript import plain, words as corrected_words

EDIT, LIM = CONFIG["edit"], CONFIG["limits"]
REVIEW = dict(complete="Complete thought, or full question and full answer",
              faithful="True to the guest's meaning in context",
              framing="Framing, title and subtitles look right in the frame sheet",
              subtitles="Subtitle text read through against the transcript")


def read_srt(path):
    out = []
    for block in re.split(r"\n\s*\n", path.read_text(encoding="utf-8").strip()):
        rows = block.split("\n")
        a, b = [int(h) * 3600 + int(m) * 60 + int(s) + int(ms) / 1000
                for h, m, s, ms in re.findall(r"(\d+):(\d+):(\d+),(\d+)", rows[1])]
        out.append((a, b, rows[2:]))
    return out


def measure(clip, work):
    """Checks that need only the file itself. Returns [name, PASS|FAIL, detail] rows."""
    rows, mp4, card = [], work / "clip.mp4", EDIT["end_card_s"]

    def check(name, good, detail):
        rows.append([name, "PASS" if good else "FAIL", str(detail)])

    j = probe(mp4)
    v = next((s for s in j["streams"] if s["codec_type"] == "video"), None)
    a = next((s for s in j["streams"] if s["codec_type"] == "audio"), None)
    if not v or not a:
        return [["File opens with picture and sound", "FAIL", "a stream is missing"]], 0.0
    total = float(j["format"]["duration"])
    speech = total - card
    size = (1080, 1350) if clip["category"] == HIGHLIGHT else (1920, 1080)
    check("Format is H.264 and AAC at the planned size",
          (v["codec_name"], v["pix_fmt"], a["codec_name"], a["sample_rate"], v["width"], v["height"])
          == ("h264", "yuv420p", "aac", "48000", *size), f"{v['width']}x{v['height']}, {v['codec_name']}, {a['codec_name']}")
    if clip["category"] == HIGHLIGHT:
        check(f"Length is {LIM['highlight_min_s']} to {LIM['highlight_max_s']} seconds",
              LIM["highlight_min_s"] <= total <= LIM["highlight_max_s"], f"{total:.2f} s")
    check("Length matches the approved cut", abs(total - clip["total"]) < 0.1, f"{total:.2f} s, planned {clip['total']:.2f} s")
    gap = float(v["duration"]) - float(a["duration"])
    check("Sound and picture are the same length", abs(gap) < 0.12, f"{gap:+.3f} s")
    p = run(["ffmpeg", "-v", "error", "-xerror", "-i", mp4, "-f", "null", "-"], check=False)
    check("File plays from start to end without errors", p.returncode == 0 and not p.stderr.strip(),
          p.stderr.strip()[:80] or "no errors")
    head = mp4.read_bytes()[:4 << 20]
    check("File starts playing while loading", 0 < head.find(b"moov") and
          (head.find(b"mdat") < 0 or head.find(b"moov") < head.find(b"mdat")), "index is at the front")
    level, peak = loudness(mp4, 0, speech)
    check(f"Loudness is {EDIT['loudness_lufs']:.0f} LUFS, within {EDIT['loudness_tolerance']:.0f}, and peaks stay under -1 dB",
          abs(level - EDIT["loudness_lufs"]) <= EDIT["loudness_tolerance"] and peak <= -1.0, f"{level} LUFS, {peak} dBTP")
    x = pcm(mp4, 16000, 1, 0, speech)[0]
    level = 20 * np.log10(np.sqrt((x[:len(x) // 160 * 160].reshape(-1, 160) ** 2).mean(1)) + 1e-7)  # every 10 ms
    voice, needed = np.percentile(level, 75), pause_depth(level)
    # Just inside the short fades at each end: a cut through a word would still be at full level there
    for name, edge in (("Starts in a pause, not mid-word", level[3:7]), ("Ends in a pause, not mid-word", level[-9:-5])):
        check(name, voice - edge.max() >= needed, f"{voice - edge.max():.0f} dB below speech, {needed:.0f} needed")
    err = run(["ffmpeg", "-hide_banner", "-nostats", "-t", f"{speech:.3f}", "-i", mp4, "-an", "-vf",
               "blackdetect=d=0.2:pix_th=0.08", "-f", "null", "-"]).stderr
    black = re.findall(r"black_start:([\d.]+)", err)
    check("No black frames", not black, f"at {', '.join(black)} s" if black else "none")
    cues = read_srt(work / "clip.srt")
    speeds = [len(" ".join(rows_)) / (b - a_) for a_, b, rows_ in cues]
    overlaps = sum(q[0] < p_[1] - 0.001 for p_, q in zip(cues, cues[1:]))
    check("Subtitles: two lines at most, never overlapping", not overlaps and max(len(c[2]) for c in cues) <= 2,
          f"{len(cues)} subtitles")
    usual, most = CONFIG["subtitles"]["max_chars_per_s"], CONFIG["subtitles"]["burst_chars_per_s"]
    fast = sum(v > usual for v in speeds)
    check("Subtitles are readable", max(speeds) <= most and fast <= max(1, len(speeds) * 0.15),
          f"fastest {max(speeds):.0f} characters a second; {fast} of {len(speeds)} above {usual}")
    check("Subtitles end with the speech", cues[-1][1] <= speech + 0.05, f"last ends at {cues[-1][1]:.2f} of {speech:.2f} s")
    facts = json.loads((work / "render.json").read_text(encoding="utf-8"))
    check("Subtitles use the CRETEGI typeface", facts["fonts"] and all("Plex" in f for f in facts["fonts"]),
          ", ".join(facts["fonts"]) or "unknown")
    return rows, total


def listen_again(ep, clip, work, hear=None):
    """A different speech model hears the finished file. Tests that the words match and the subtitles are in time."""
    if hear is None:
        try:
            from .speech import load_whisperx, recognise
            load_whisperx()
        except Stop:
            return [["A second listener agrees with the subtitles", "NOT RUN", "speech recognition is not installed"]], []
        hear = lambda audio: recognise(audio, CONFIG["speech"]["second_opinion"])
    length = clip["length"]
    heard = hear(pcm(work / "clip.mp4", 16000, 1, 0, length)[0])
    ours = [w for w in corrected_words(ep) if w["start"] >= clip["start"] - 0.02 and w["end"] <= clip["end"] + 0.02]
    a, b = [plain(w["w"]) for w in ours], [plain(w["w"]) for w in heard]
    same, offsets, differ = 0, [], []
    for tag, i1, i2, j1, j2 in difflib.SequenceMatcher(None, a, b, autojunk=False).get_opcodes():
        if tag == "equal":
            same += i2 - i1
            offsets += [heard[j]["start"] - (ours[i]["start"] - clip["start"]) for i, j in zip(range(i1, i2), range(j1, j2))]
        else:
            t = (ours[min(i1, len(ours) - 1)]["start"] - clip["start"])
            differ.append(dict(at=tc(t), ours=" ".join(w["w"] for w in ours[i1:i2]), heard=" ".join(w["w"] for w in heard[j1:j2])))
    agree = same / max(1, len(a))
    cues, starts = read_srt(work / "clip.srt"), {round(w["start"] - clip["start"], 2): i for i, w in enumerate(ours)}
    late = float(np.percentile(np.abs(offsets), 95)) if offsets else 9.9
    rows = [["A second listener hears the same words", "PASS" if agree >= 0.90 else "FAIL",
             f"{agree:.0%} of {len(a)} words; {len(differ)} places to check"],
            ["Subtitles are in time with the voice", "PASS" if late <= 0.30 else "FAIL",
             f"95% of words within {late:.2f} s, {len(cues)} subtitles"],
            ["First and last words are present", "PASS" if a[:1] == b[:1] and a[-1:] == b[-1:] else "FAIL",
             f"starts \"{' '.join(w['w'] for w in heard[:3])}\", ends \"{' '.join(w['w'] for w in heard[-3:])}\""]]
    return rows, differ


def verify(ep, clip, hear=None):
    """Run every automatic check and make the frame sheet for Claude's own review."""
    work = ep.folder("work") / "render" / clip["file"]
    if not (work / "clip.mp4").exists():
        raise Stop(f"{clip['id']} has not been cut yet.")
    rows, total = measure(clip, work)
    more, differ = listen_again(ep, clip, work, hear)
    speech = clip["length"]
    times = [0.0, 1.0] + [speech * k / 8 for k in range(1, 8)] + [speech - 0.1, speech + 1.0]
    frames.sheet(work / "clip.mp4", times, work / "frames.jpg", columns=4, width=400 if clip["category"] == HIGHLIGHT else 480)
    result = dict(id=clip["id"], file=clip["file"], length=round(total, 2), checks=rows + more, differences=differ)
    (work / "quality.json").write_text(json.dumps(result, indent=1, ensure_ascii=False), encoding="utf-8")
    return result


def verdict(ep, clip):
    """Automatic checks plus Claude's recorded review. Returns (passed, all rows, reasons it is not finished)."""
    f = ep.folder("work") / "render" / clip["file"] / "quality.json"
    if not f.exists():
        return False, [], ["not checked yet"]
    result = json.loads(f.read_text(encoding="utf-8"))
    review = ep.read("reviews.json", default={}).get(clip["id"], {})
    rows = list(result["checks"])
    for key, name in REVIEW.items():
        note = str(review.get(key, "")).strip()
        state = "PASS" if note.lower().startswith("pass") else "FAIL" if note else "NOT RUN"
        rows.append([f"Reviewed: {name}", state, note or "Claude has not recorded this yet"])
    open_items = [f"{name}: {state.lower()} ({detail})" for name, state, detail in rows if state != "PASS"]
    return not open_items, rows, open_items
