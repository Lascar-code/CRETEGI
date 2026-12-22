"""The one command, `cretegi`. Each stage is a sub-command; `cretegi status EP01` says what comes next."""
import argparse
import platform
import shutil
import sys
from concurrent.futures import ThreadPoolExecutor
from datetime import date

from . import tracker
from .common import FONTS, Episode, Stop, run, secs, workspace


def check(_):
    """Is this computer ready?"""
    good = True

    def line(ok, text, fix=""):
        nonlocal good
        good &= bool(ok)
        print(f"{'ok  ' if ok else 'FIX '} {text}" + (f"\n       {fix}" if not ok and fix else ""))

    print(f"     {platform.system()} {platform.release()}, {platform.machine()}, Python {platform.python_version()}")
    for tool in ("ffmpeg", "ffprobe"):
        line(shutil.which(tool), tool, "Install FFmpeg. Mac: brew install ffmpeg-full. Windows: winget install Gyan.FFmpeg")
    if shutil.which("ffmpeg"):
        have = run(["ffmpeg", "-hide_banner", "-filters"]).stdout + run(["ffmpeg", "-hide_banner", "-encoders"]).stdout
        for name, use in (("ass", "draws subtitles"), ("ebur128", "measures loudness"), ("alimiter", "limits peaks"),
                          ("libx264", "writes MP4"), ("zscale", "converts HDR footage")):
            line(f" {name} " in have, f"FFmpeg {name}: {use}", "This FFmpeg build is too small; use the build named above.")
    line(len(list(FONTS.glob("*.ttf"))) >= 6, "CRETEGI typefaces")
    free = shutil.disk_usage(workspace()).free / 1e9
    line(free > 30, f"{free:.0f} GB free in {workspace()}", "Free at least 30 GB, plus the size of the recording.")
    if (sys.platform, platform.machine()) in (("darwin", "x86_64"), ("win32", "ARM64")):
        line(False, "Speech recognition cannot be installed on this type of computer",
             "PyTorch 2.8 is not published for Intel Macs or Windows on ARM. Tell the user before going further.")
    else:
        try:
            from importlib.metadata import version

            import torch
            line(True, f"WhisperX {version('whisperx')} on {'the NVIDIA graphics card' if torch.cuda.is_available() else 'the processor'}")
        except ImportError:
            line(False, "Speech recognition", "Run: uv sync --extra speech")
    print("Ready." if good else "Not ready yet.")


def new(a):
    from .intake import create, summary
    print(summary(create(a.episode, a.title, a.video, a.guest, a.role, a.terms, a.in_place, a.audio_track)))
    ep = Episode(a.episode)
    tracker.put(ep, [], "Received")
    print("Next: cretegi listen", ep.id)


def guest(a):
    ep = Episode(a.episode)
    ep.write("episode.json", dict(ep.info, guest=a.name, role=a.role))
    print(f"{a.name}, {a.role}")


def listen(a):
    from .speech import listen as go
    from .transcript import reading_copy
    ep = Episode(a.episode)
    work = ep.folder("work")
    if a.again:
        for f in [*work.glob("heard_*.json"), work / "words.json"]:
            f.unlink(missing_ok=True)
    elif (work / "words.json").exists():
        raise Stop(f"{ep.id} is already transcribed. Adding --again starts over, which renumbers every sentence.")
    go(ep)
    path, head = reading_copy(ep)
    tracker.put(ep, [], "Transcribed")
    print("\n".join(head), f"\nRead {path}, then: cretegi voices {ep.id} --interviewer A --guest B")


def voices(a):
    from .transcript import name_voices, reading_copy
    ep = Episode(a.episode)
    name_voices(ep, a.interviewer.upper(), a.guest.upper())
    print("\n".join(reading_copy(ep)[1]))


def speaker(a):
    from .transcript import reading_copy, relabel
    ep = Episode(a.episode)
    relabel(ep, a.first, a.last or a.first, a.role)
    reading_copy(ep)
    print(f"{a.first} to {a.last or a.first}: {a.role}")


def transcript(a):
    from .transcript import reading_copy
    path, head = reading_copy(Episode(a.episode))
    print("\n".join(head), f"\n{path}")


def map_(a):
    from .plan import check_map
    problems, size = check_map(Episode(a.episode))
    print(size)
    print("\n".join(problems) if problems else "Complete: every sentence is covered once, first to last.")
    return bool(problems)


def look(a):
    from .frames import look as go
    print(go(Episode(a.episode), secs(a.start), secs(a.end), a.count))


def plan(a):
    from . import plan as p
    from .reports import editorial, tracker_rows
    ep = Episode(a.episode)
    made = p.build(ep)
    print(p.table(made))
    bad = [c["id"] for c in made if c["problems"]]
    if bad:
        print(f"\nFix these before showing the list: {', '.join(bad)}")
        return 1
    tracker.put(ep, tracker_rows(ep, made), "Clip list sent")
    print(f"\n{editorial(ep, made)}\nShow the user the list and wait. Cutting needs their approval.")


def approve(a):
    from .plan import approve as go
    from .reports import editorial
    ep = Episode(a.episode)
    go(ep, [c.upper() for c in a.clips])
    editorial(ep, ep.read("plan.json"))
    print("Approved:", ", ".join(c.upper() for c in a.clips))


def cut(a):
    from .plan import approved
    from .render import cut as go
    ep = Episode(a.episode)
    clips = approved(ep, [c.upper() for c in a.clips])
    ep.original  # Stops early if the recording is missing
    for clip in clips:  # Checks and reviews of an earlier cut say nothing about the new one
        (ep.folder("work") / "render" / clip["file"] / "quality.json").unlink(missing_ok=True)
    ids = {c["id"] for c in clips}
    ep.write("reviews.json", {k: v for k, v in ep.read("reviews.json", default={}).items() if k not in ids})
    with ThreadPoolExecutor(2) as pool:
        for clip, facts in zip(clips, pool.map(lambda c: go(ep, c), clips)):
            extra = [f"gain {facts['gain_db']:+} dB"]
            extra += [f"peaks limited by {facts['limited_db']} dB"] * bool(facts["limited_db"])
            extra += [f"quieter voice lifted by {facts['lifted_db']} dB"] * bool(facts["lifted_db"])
            print(f"{clip['id']} cut: {clip['total']:.1f} s, {facts['subtitles']} subtitles, {', '.join(extra)}", flush=True)
    tracker.put(ep, [{"Clip ID": f"{ep.id}_{c['id']}", "Subtitle status": "Draft", "Quality control status": "Not checked",
                      "Publication status": "Not ready"} for c in clips], "In production")
    print("Next: cretegi verify", ep.id)


def verify(a):
    from .plan import approved
    from .quality import REVIEW, verify as go
    ep = Episode(a.episode)
    failed = False
    for clip in approved(ep, [c.upper() for c in a.clips]):
        r = go(ep, clip)
        print(f"\n{clip['id']}  {clip['title']}")
        for name, state, detail in r["checks"]:
            failed |= state != "PASS"
            print(f"  {state:7} {name}: {detail}")
        for d in r["differences"]:
            print(f"  check at {d['at']}: subtitle \"{d['ours']}\", heard \"{d['heard']}\"")
        print(f"  Look at {ep.folder('work') / 'render' / clip['file'] / 'frames.jpg'}")
    print("\nThen record your review in _work/reviews.json for each clip:", ", ".join(REVIEW))
    return failed


def finish(a):
    from .plan import approved
    from .reports import finish as go
    ep = Episode(a.episode)
    delivered, held = go(ep, approved(ep))
    for c in delivered:
        print(f"DELIVERED  {c['id']}  {ep.out_folder(c['category']) / (c['file'] + '.mp4')}")
    for c, reasons in held:
        print(f"HELD BACK  {c['id']}\n  " + "\n  ".join(reasons))
    return bool(held)


def mark(a):
    when = date.fromisoformat(a.date) if a.date else date.today() if a.status == "Published" else None
    tracker.mark(a.clip.upper(), a.status, a.link, when)
    print(f"{a.clip.upper()}: {a.status}")


def status(a):
    ep = Episode(a.episode)
    work, info = ep.folder("work"), ep.info
    steps = [("Recording taken in", True, ""), ("Transcribed", (work / "words.json").exists(), f"cretegi listen {ep.id}"),
             ("Voices named", bool(info.get("roles")), f"cretegi voices {ep.id} --interviewer A --guest B"),
             ("Interview mapped", (work / "exchanges.json").exists(), "write _work/exchanges.json, then cretegi map"),
             ("Clip list made", (work / "plan.json").exists(), "write _work/clips.json, then cretegi plan"),
             ("Clips approved by the user", bool(ep.read("approvals.json", default={})), "show the list and wait for the user"),
             ("Clips cut", any(work.glob("render/*/clip.mp4")), f"cretegi cut {ep.id}"),
             ("Clips checked", any(work.glob("render/*/quality.json")), f"cretegi verify {ep.id}"),
             ("Clips delivered", any(ep.folder("highlights").glob("*.mp4")) or any(ep.folder("qa").glob("*.mp4")),
              f"cretegi finish {ep.id}")]
    print(f"{ep.id}  {info['title']}")
    for name, done, _ in steps:
        print(f"  {'done' if done else '    '}  {name}")
    print("Next:", next((todo for _, done, todo in steps if not done), "ask the user to watch the delivered clips"))


def main():
    for stream in (sys.stdout, sys.stderr):  # Windows consoles are not always UTF-8
        stream.reconfigure(encoding="utf-8", errors="replace")
    top = argparse.ArgumentParser(prog="cretegi", description=__doc__)
    sub = top.add_subparsers(required=True, metavar="stage")

    def add(name, go, *args, episode=True, clips=False):
        p = sub.add_parser(name, help=go.__doc__)
        if episode:
            p.add_argument("episode")
        if clips:
            p.add_argument("clips", nargs="*")
        for flags, kw in args:
            p.add_argument(*flags.split(), **kw)
        p.set_defaults(go=go)

    add("check", check, episode=False)
    add("new", new, ("title", {}), ("--video", dict(required=True)), ("--guest", dict(default="")),
        ("--role", dict(default="")), ("--terms", dict(default="", help="names and terms, separated by commas")),
        ("--in-place", dict(action="store_true", help="leave the recording where it is")),
        ("--audio-track", dict(type=int, default=0)))
    add("guest", guest, ("name", {}), ("role", {}))
    add("listen", listen, ("--again", dict(action="store_true", help="discard the transcript and start over")))
    add("voices", voices, ("--interviewer", dict(required=True)), ("--guest", dict(required=True)))
    add("speaker", speaker, ("first", {}), ("last", dict(nargs="?")), ("--role", dict(required=True, choices=["interviewer", "guest"])))
    add("transcript", transcript)
    add("map", map_)
    add("look", look, ("start", {}), ("end", {}), ("--count", dict(type=int, default=12)))
    add("plan", plan)
    add("approve", approve, ("clips", dict(nargs="+")))
    add("cut", cut, clips=True)
    add("verify", verify, clips=True)
    add("finish", finish)
    add("mark", mark, ("clip", dict(help="for example EP01_H01")), ("status", dict(choices=tracker.PUBLICATION)),
        ("--link", {}), ("--date", dict(help="YYYY-MM-DD")), episode=False)
    add("status", status)
    a = top.parse_args()
    try:
        sys.exit(int(a.go(a) or 0))
    except Stop as e:
        sys.exit(f"STOPPED: {e}")


if __name__ == "__main__":
    main()
