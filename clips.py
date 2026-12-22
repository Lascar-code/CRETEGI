"""Cut a podcast interview into short highlights and complete question-and-answer clips.

  python clips.py listen VIDEO [--terms "names, terms"]    write _work/transcript.txt: every sentence, numbered and timed
  python clips.py look VIDEO 00:01:10 00:02:30 ...         write _work/frames.jpg: still frames at these times
  python clips.py cut VIDEO                                cut the clips listed in _work/clips.json, check every file,
                                                           and write the clip list and the report

The video itself is only ever read. Clips are chosen by sentence number; the exact times come from the sound.
"""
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

def speech_model():
    from faster_whisper import WhisperModel
    return WhisperModel(MODEL, device="cpu", compute_type="int8", cpu_threads=4)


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
    model, edges, words = speech_model(), [0], []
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
        words += json.loads(part.read_text(encoding="utf-8"))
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
    w, h, cols = *tiles[0].size, min(4, len(tiles))
    page = Image.new("RGB", (w * cols, h * -(-len(tiles) // cols)))
    for i, im in enumerate(tiles):
        page.paste(im, (i % cols * w, i // cols * h))
    page.save(work / "frames.jpg", quality=85)
    print("Wrote", work / "frames.jpg")


if __name__ == "__main__":
    import argparse
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("step", choices=["listen", "look", "cut"])
    p.add_argument("video", type=Path)
    p.add_argument("times", nargs="*")
    p.add_argument("--terms", default="")
    o = p.parse_args()
    folder = o.video.absolute().parent / "_work"
    folder.mkdir(exist_ok=True)
    if o.step == "listen":
        listen(o.video, folder, o.terms)
    elif o.step == "look":
        look(o.video, folder, o.times)
