"""Settings, folders, time codes and helpers shared by every stage."""
import json
import os
import re
import subprocess
import tomllib
from pathlib import Path

import imageio_ffmpeg

REPO = Path(__file__).resolve().parents[1]
CONFIG = tomllib.loads((REPO / "config" / "cretegi.toml").read_text(encoding="utf-8"))
FONTS = REPO / "assets" / "fonts"
FFMPEG = imageio_ffmpeg.get_ffmpeg_exe()  # Installed with this system, so that every computer uses the same version
HIGHLIGHT, QA = "Short highlight", "Complete Q&A"


class Stop(Exception):
    """A problem that needs a decision. The command line shows it as a plain sentence."""


def ffmpeg(*args, check=True, **kw):
    """Run FFmpeg and return the result; stop with its own message if it fails."""
    p = subprocess.run([FFMPEG, "-hide_banner", "-nostats", *map(str, args)], capture_output=True, text=True,
                       encoding="utf-8", errors="replace", **kw)
    if check and p.returncode:
        raise Stop(f"FFmpeg failed:\n{p.stderr.strip()[-1500:]}")
    return p


def tc(seconds):
    """68.1 -> 00:01:08.100"""
    ms = round(max(0.0, seconds) * 1000)
    return f"{ms // 3600000:02}:{ms // 60000 % 60:02}:{ms // 1000 % 60:02}.{ms % 1000:03}"


def secs(text):
    """00:01:08.100, 1:08.1 or 68.1 -> 68.1"""
    total = 0.0
    for part in str(text).split(":"):
        total = total * 60 + float(part)
    return total


def mmss(seconds):
    return f"{int(seconds) // 60}:{int(seconds) % 60:02}"


def slug(text, words=7):
    parts = re.sub(r"[^a-z0-9]+", " ", text.lower().replace("&", " and ")).split()
    return "-".join(parts[:words]) or "untitled"


def workspace():
    """Where episodes and the tracker live: this folder, unless CRETEGI_WORKSPACE says otherwise."""
    return Path(os.environ.get("CRETEGI_WORKSPACE") or REPO).expanduser().resolve()


class Episode:
    FOLDERS = dict(original="A_original", highlights="B_short_highlights", qa="C_complete_qa",
                   subtitles="D_subtitles", report="E_editorial_report", linkedin="F_linkedin_content",
                   quality="G_quality_control", work="_work")

    def __init__(self, episode_id):
        self.id = episode_id.upper()
        found = sorted((workspace() / "episodes").glob(f"{self.id}_*"))
        if not found:
            raise Stop(f"There is no episode {self.id} in {workspace() / 'episodes'}. Create it with: cretegi new")
        self.root = found[0]

    def folder(self, key):
        p = self.root / self.FOLDERS[key]
        p.mkdir(exist_ok=True)
        return p

    def read(self, name, default=None):
        p = self.folder("work") / name
        if not p.exists():
            if default is not None:
                return default
            raise Stop(f"{self.id} has no {name} yet. Earlier step missing: see the order in CLAUDE.md.")
        try:
            return json.loads(p.read_text(encoding="utf-8"))
        except json.JSONDecodeError as e:
            raise Stop(f"{name} is not valid JSON: {e}") from None

    def write(self, name, data):
        p = self.folder("work") / name
        p.write_text(json.dumps(data, indent=1, ensure_ascii=False), encoding="utf-8")
        return p

    @property
    def info(self):
        return self.read("episode.json")

    @property
    def original(self):
        p = Path(self.info["original"])
        p = p if p.is_absolute() else self.root / p
        if not p.exists():
            raise Stop(f"The original recording is missing: {p}")
        return p

    def out_folder(self, category):
        return self.folder("highlights" if category == HIGHLIGHT else "qa")
