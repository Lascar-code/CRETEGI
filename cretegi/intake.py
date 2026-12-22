"""Stage 0. Take in the original recording, protect it, and describe it."""
import hashlib
import re
import shutil
import stat
import subprocess
import sys
import tempfile
from fractions import Fraction
from pathlib import Path

import av
import numpy as np
from av.stream import Disposition
from PIL import Image

from .common import FFMPEG, Episode, Stop, ffmpeg, slug, tc, workspace

RATES = [Fraction(24000, 1001), Fraction(24), Fraction(25), Fraction(30000, 1001), Fraction(30),
         Fraction(50), Fraction(60000, 1001), Fraction(60)]


HDR_CURVES = {16, 18}  # PQ and HLG


def probe(path):
    """What the file says about itself."""
    def length(s):
        return float(s.duration * s.time_base) if s.duration else 0.0

    try:
        with av.open(str(path)) as f:
            video = [dict(codec=c.name, width=c.width, height=c.height, pixels=c.pix_fmt, average=s.average_rate,
                          nominal=s.base_rate, curve=c.color_trc, duration=length(s))
                     for s in f.streams.video if not s.disposition & Disposition.attached_pic for c in [s.codec_context]]
            audio = [dict(codec=c.name, rate=c.sample_rate, channels=c.channels, duration=length(s))
                     for s in f.streams.audio for c in [s.codec_context]]
            return dict(duration=(f.duration or 0) / 1e6, video=video, audio=audio)
    except (av.FFmpegError, OSError) as e:
        raise Stop(f"{Path(path).name} cannot be opened as a video: {e}") from None


def one_frame(path, seconds):
    with av.open(str(path)) as f:
        f.seek(int(seconds * 1e6))
        return next(f.decode(next(s for s in f.streams.video if not s.disposition & Disposition.attached_pic)))


def fingerprint(path):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        while block := f.read(8 << 20):
            h.update(block)
    return h.hexdigest()


def pcm(path, rate=16000, channels=1, start=None, length=None, track=0):
    """Decode sound to a float array, one row per channel."""
    args = [FFMPEG, "-v", "error"] + (["-ss", f"{start:.3f}"] if start is not None else [])
    args += (["-t", f"{length:.3f}"] if length is not None else []) + ["-i", str(path), "-map", f"0:a:{track}",
             "-ac", str(channels), "-ar", str(rate), "-f", "f32le", "-"]
    raw = subprocess.run(args, capture_output=True, check=True).stdout
    return np.frombuffer(raw, dtype=np.float32).reshape(-1, channels).T


def voices_on_separate_channels(path, duration, track):
    """True when each voice sits in one ear only, as when two clip-on mics feed one camera."""
    left, right = pcm(path, 8000, 2, start=max(0, duration / 2 - 150), length=min(300, duration), track=track)
    n = len(left) // 8000
    level = [20 * np.log10(np.sqrt((x[:n * 8000].reshape(n, 8000) ** 2).mean(1)) + 1e-6) for x in (left, right)]
    loud = np.maximum(*level) > np.percentile(np.maximum(*level), 75) - 20
    return bool(np.mean(np.abs(level[0] - level[1])[loud] > 10) > 0.25)


def describe(path, track=0):
    """Everything later stages need to know about the recording."""
    file = probe(path)
    video, audio, duration = next(iter(file["video"]), None), file["audio"], file["duration"]
    if not video or not audio:
        raise Stop(f"{Path(path).name} has no {'picture' if not video else 'sound'}.")
    if track >= len(audio):
        raise Stop(f"There is no audio track {track}; the file has {len(audio)}, numbered from 0.")
    average = Fraction(video["average"] or video["nominal"])
    nominal = Fraction(video["nominal"] or average)
    nearest = min(RATES, key=lambda r: abs(r - average))
    variable = abs(average - nominal) / nominal > 0.01
    rate = nearest if variable or abs(nearest - average) / average < 0.02 or not 10 <= average <= 60 else average
    with tempfile.TemporaryDirectory() as d:  # One decoded frame gives the true size: rotation and pixel shape applied
        ffmpeg("-v", "error", "-ss", f"{duration / 2:.2f}", "-i", path, "-frames:v", 1, "-vf",
               "scale=trunc(iw*sar/2)*2:ih,setsar=1", f"{d}/f.png")
        width, height = Image.open(f"{d}/f.png").size
    middle, channels = one_frame(path, duration / 2), audio[track]["channels"]
    return dict(duration=duration, width=width, height=height, codec=video["codec"],
                fps=f"{rate.numerator}/{rate.denominator}", variable_frame_rate=variable,
                hdr=bool({video["curve"], middle.color_trc} & HDR_CURVES), interlaced=bool(middle.interlaced_frame),
                audio_track=track, audio_tracks=len(audio), channels=channels,
                separate_channels=channels == 2 and voices_on_separate_channels(path, duration, track))


def copy(source, target):
    """Copy the recording. On a Mac this is instant and takes no extra space."""
    if sys.platform == "darwin" and subprocess.run(["cp", "-c", source, target], capture_output=True).returncode == 0:
        return
    shutil.copy2(source, target)


def create(episode_id, title, video, guest="", role="", terms="", in_place=False, track=0):
    episode_id = episode_id.upper()
    if not re.fullmatch(r"EP\d{2,3}", episode_id):
        raise Stop("Episode IDs look like EP01, EP02 and so on.")
    base = workspace() / "episodes"
    base.mkdir(parents=True, exist_ok=True)
    if list(base.glob(f"{episode_id}_*")):
        raise Stop(f"{episode_id} already exists. Nothing was changed.")
    source = Path(video).expanduser().resolve()
    if not source.is_file():
        raise Stop(f"There is no file at {source}")
    facts, size = describe(source, track), source.stat().st_size
    if not in_place and shutil.disk_usage(base).free < size + 10e9:
        raise Stop(f"Copying needs {size / 1e9:.0f} GB plus 10 GB of working space, and only "
                   f"{shutil.disk_usage(base).free / 1e9:.0f} GB is free. Use --in-place to leave the file where it is.")
    root = base / f"{episode_id}_{slug(title)}"
    for name in Episode.FOLDERS.values():
        (root / name).mkdir(parents=True)
    try:
        digest = fingerprint(source)
        if in_place:
            original = str(source)
        else:
            target = root / "A_original" / source.name
            copy(source, target)
            if fingerprint(target) != digest:
                raise Stop("The copy does not match the original, so I stopped. Your file is untouched.")
            target.chmod(stat.S_IREAD | stat.S_IRGRP | stat.S_IROTH)
            original = str(target.relative_to(root))
        ep = Episode(episode_id)
        ep.write("episode.json", dict(id=episode_id, title=title, guest=guest, role=role,
                                      terms=[t.strip() for t in terms.split(",") if t.strip()],
                                      original=original, size=size, sha256=digest, **facts))
        # The filter fills a late start or any gap in the sound with silence, so its clock matches the picture's
        ffmpeg("-v", "error", "-y", "-i", ep.original, "-map", f"0:a:{track}", "-af",
               "aresample=16000:async=1:first_pts=0", "-ac", 1, "-c:a", "pcm_s16le", ep.folder("work") / "audio.wav")
    except BaseException:
        for p in root.rglob("*"):  # Only this new, unfinished episode folder is removed
            p.chmod(stat.S_IWRITE | stat.S_IREAD | (stat.S_IEXEC if p.is_dir() else 0))
        shutil.rmtree(root)
        raise
    return ep


def summary(ep):
    i = ep.info
    lines = [f"{i['id']}  {i['title']}", f"  Length {tc(i['duration'])}, {i['width']}x{i['height']}, "
             f"{float(Fraction(i['fps'])):.2f} fps, {i['codec']}, {i['size'] / 1e9:.2f} GB", f"  Folder {ep.root}"]
    notes = [("variable_frame_rate", "Frame rate varies (typical of phones and Zoom). Clips are exported at a steady rate."),
             ("hdr", "Picture is HDR. Clips are converted to standard colour; check skin tones on the first one."),
             ("interlaced", "Picture is interlaced. Clips are de-interlaced."),
             ("separate_channels", "Each voice is in one ear only. Clips carry both voices in both ears.")]
    lines += [f"  Note: {text}" for key, text in notes if i[key]]
    if i["audio_tracks"] > 1:
        lines.append(f"  Note: the file has {i['audio_tracks']} audio tracks and I am using track {i['audio_track']}.")
    return "\n".join(lines)
