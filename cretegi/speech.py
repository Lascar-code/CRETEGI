"""Stage 1. Listen to the whole recording: words, times, and who is speaking."""
import logging
import os
import re
import warnings
from functools import lru_cache

import numpy as np

from .common import CONFIG, REPO, Stop, tc
from .plan import pause_depth

os.environ.setdefault("PYANNOTE_METRICS_ENABLED", "false")  # This library reports usage by default; switched off

RATE = 16000
PIECE_S = 600  # Work in ten-minute pieces, saved as they finish, so an interruption costs little
ABBREVIATIONS = set("dr. mr. mrs. ms. prof. st. vs. etc. no. approx. inc. ltd. fig. e.g. i.e.".split())


def load_whisperx():
    warnings.filterwarnings("ignore")
    logging.getLogger("whisperx").setLevel(logging.ERROR)
    try:
        import torch
        import whisperx
        import whisperx.alignment
        from nltk.tokenize.punkt import PunktSentenceTokenizer
    except ImportError:
        raise Stop("Speech recognition is not installed. Run: uv sync --extra speech") from None
    # WhisperX would download a sentence-splitting file at this point. mark_sentences() does that job, so none is needed.
    whisperx.alignment.nltk_load = lambda *_: PunktSentenceTokenizer()
    device = "cuda" if torch.cuda.is_available() else "cpu"
    return whisperx, device, "float16" if device == "cuda" else "int8"


def glossary(ep):
    lines = (REPO / "config" / "glossary.txt").read_text(encoding="utf-8").splitlines()
    info = ep.info
    return ([info["guest"]] if info["guest"] else []) + info["terms"] + [
        x.strip() for x in lines if x.strip() and not x.startswith("#")]


def hint(terms):
    """The glossary as full sentences. Given as a bare list, the recogniser copies its style and drops the full stops."""
    parts = [", ".join(terms[i:i + 3]) for i in range(0, len(terms), 3)]
    return " ".join(f"They discuss {p}." for p in parts)


@lru_cache(maxsize=2)
def load_models(model_name, terms):
    """The recogniser and the word aligner, kept in memory so that checking ten clips loads them once."""
    whisperx, device, compute = load_whisperx()
    lang = CONFIG["speech"]["language"]
    model = whisperx.load_model(model_name, device, compute_type=compute, language=lang,
                                asr_options=dict(hotwords=hint(terms)) if terms else {},
                                threads=max(4, (os.cpu_count() or 4) - 1))
    return whisperx, device, lang, model, *whisperx.load_align_model(language_code=lang, device=device)


def recognise(audio, model_name, terms=(), save=None, say=print):
    """Return [{w, start, end, p}] for a 16 kHz mono array. `save` is an Episode for resumable long jobs."""
    whisperx, device, lang, model, aligner, meta = load_models(model_name, tuple(terms))
    words, cuts = [], piece_edges(audio)
    for k, (a, b) in enumerate(zip(cuts, cuts[1:]), 1):
        name = f"heard_{k:03}.json"
        part = save.read(name, default=[]) if save else []
        if not part:
            piece = audio[a:b]
            found = model.transcribe(piece, batch_size=16 if device == "cuda" else 4, language=lang)
            aligned = whisperx.align(found["segments"], aligner, meta, piece, device)
            for seg in aligned["segments"]:
                part += fill_times(seg)
            part = [dict(w, start=round(w["start"] + a / RATE, 3), end=round(w["end"] + a / RATE, 3)) for w in part]
            if save:
                save.write(name, part)
        words += part
        if len(cuts) > 2:
            say(f"  heard up to {tc(b / RATE)} of {tc(len(audio) / RATE)}", flush=True)
    return settle(words, audio)


def piece_edges(audio):
    """Cut points for long recordings, each placed at the quietest moment near a ten-minute mark."""
    edges, size = [0], PIECE_S * RATE
    while len(audio) - edges[-1] > size * 1.25:
        middle = edges[-1] + size
        near = audio[middle - 15 * RATE:middle + 15 * RATE]
        frames = near[:len(near) // 4000 * 4000].reshape(-1, 4000)
        edges.append(middle - 15 * RATE + int((frames ** 2).mean(1).argmin()) * 4000 + 2000)
    return edges + [len(audio)]


def fill_times(seg):
    """Words such as 2050 or 30% come back without times. Spread them over the gap they sit in."""
    ws = [dict(w=w["word"].strip(), start=w.get("start"), end=w.get("end"), p=round(float(w.get("score") or 0), 3))
          for w in seg.get("words", []) if w["word"].strip()]
    i = 0
    while i < len(ws):
        if ws[i]["start"] is not None and ws[i]["end"] is not None:
            i += 1
            continue
        j = i
        while j < len(ws) and (ws[j]["start"] is None or ws[j]["end"] is None):
            j += 1
        left = ws[i - 1]["end"] if i else seg["start"]
        right = ws[j]["start"] if j < len(ws) else max(seg["end"], left)
        if right - left < 0.12 * (j - i) and i:  # No room: share the previous word's time
            i -= 1
            left = ws[i]["start"]
        size = [len(w["w"]) + 1 for w in ws[i:j]]
        t = left
        for w, n in zip(ws[i:j], size):
            step = (right - left) * n / sum(size)
            w["start"], w["end"], t = t, t + step, t + step
        i = j
    return ws


def settle(words, audio):
    """Trim silence off the ends of each word: the aligner sometimes stretches a word across the pause beside it."""
    step = RATE // 100
    x = audio[:len(audio) // step * step].reshape(-1, step)
    level = 20 * np.log10(np.sqrt((x ** 2).mean(1)) + 1e-7)
    loud = level > np.percentile(level, 75) - pause_depth(level) - 5
    steady = np.convolve(loud, np.ones(3), "same") > 2.5  # 30 ms, so that a click does not count
    for w in words:
        a, b = int(w["start"] * 100), int(w["end"] * 100)
        on = np.flatnonzero(steady[a:b + 1])
        if len(on) and on[0] > 10:
            w["start"] = round((a + on[0] - 8) / 100, 3)
        if len(on) and b - a - on[-1] > 10:
            w["end"] = round((a + on[-1] + 8) / 100, 3)
    return words


def mark_sentences(words):
    """Give every word a sentence number. A change of voice always starts a new sentence."""
    def ends(w):
        t = w["w"].rstrip("\"'”’)").lower()
        return t.endswith((".", "?", "!")) and t not in ABBREVIATIONS and not re.fullmatch(r"([a-z]\.)+", t)

    groups, group = [], []
    for w, nxt in zip(words, words[1:] + [None]):
        group.append(w)
        if nxt is None or ends(w) or nxt["voice"] != w["voice"]:
            groups += split_long(group)
            group = []
    for n, g in enumerate(groups, 1):
        for w in g:
            w["s"] = n
    return words


def split_long(group, words=24, seconds=10.0):
    """A long stretch without a full stop is divided at its clearest pause, so that a clip can start or end there."""
    if len(group) <= words and group[-1]["end"] - group[0]["start"] <= seconds:
        return [group]

    def clear(i):
        a, b = group[i - 1], group[i]
        pause = b["start"] - a["end"]
        hints = a["w"].endswith((",", ";", ":")) + bool(b["w"][:1].isupper() and not re.match(r"I\b", b["w"]))
        return pause + 0.15 * hints if pause >= 0.15 else 0.0

    i = max(range(5, len(group) - 4), key=clear, default=0)
    return split_long(group[:i]) + split_long(group[i:]) if i and clear(i) >= 0.3 else [group]


def unheard(audio, words, shortest=2.0):
    """Stretches as loud as speech in which no words were found. Checks the recording to its very end."""
    step = RATE // 20
    x = audio[:len(audio) // step * step].reshape(-1, step)
    level = 20 * np.log10(np.sqrt((x ** 2).mean(1)) + 1e-7)
    covered = np.zeros(len(level), bool)
    for w in words:
        covered[max(0, int((w["start"] - 0.4) * 20)):int((w["end"] + 0.4) * 20) + 1] = True
    if not covered.any():
        return [(0.0, len(audio) / RATE)]
    loud = (level > np.median(level[covered]) - 12) & ~covered
    found, start = [], None
    for i, flag in enumerate(np.append(np.convolve(loud, np.ones(10) / 10, "same") > 0.5, False)):
        if flag and start is None:
            start = i
        elif not flag and start is not None:
            if (i - start) / 20 >= shortest:
                found.append((start / 20, i / 20))
            start = None
    return found


def listen(ep, say=print):
    from . import voices
    from .intake import pcm
    audio = pcm(ep.folder("work") / "audio.wav", RATE)[0]
    say(f"Listening to {tc(len(audio) / RATE)} of sound...", flush=True)
    words = recognise(audio, CONFIG["speech"]["model"], glossary(ep), save=ep, say=say)
    if not words:
        raise Stop("No speech was recognised. Check that the right audio track was used.")
    say("Separating the voices...", flush=True)
    quality = voices.separate(audio, words)
    finish_transcript(ep, audio, words, quality)


def finish_transcript(ep, audio, words, quality):
    mark_sentences(words)
    gaps = unheard(audio, words)
    ep.write("words.json", dict(words=words, voices=quality, unheard=gaps, length=round(len(audio) / RATE, 2)))
