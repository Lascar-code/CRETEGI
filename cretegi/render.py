"""Stage 4. Cut approved clips from the original recording and export finished MP4 files."""
import json
import re
import shutil
from fractions import Fraction

from PIL import Image, ImageColor, ImageDraw, ImageFont

from . import subtitles
from .common import CONFIG, FONTS, HIGHLIGHT, REPO, Stop, ffmpeg
from .transcript import words as corrected_words

ORG, EDIT, SUBS = CONFIG["organisation"], CONFIG["edit"], CONFIG["subtitles"]
COLOUR = {k: ImageColor.getrgb(v) for k, v in CONFIG["colours"].items()}
PAGE, WIDE = (1080, 1350), (1920, 1080)


def font(name, size):
    return ImageFont.truetype(str(FONTS / f"IBMPlex{name}.ttf"), int(size))


def two_lines(text, face, width):
    if face.getlength(text) <= width:
        return [text]
    w = text.split()
    pairs = [(" ".join(w[:k]), " ".join(w[k:])) for k in range(1, len(w))] or [(text,)]
    return list(min(pairs, key=lambda p: max(face.getlength(x) for x in p)))


def fitted(text, name, size, smallest, width):
    """Largest size at which the text fits on two lines."""
    while size > smallest and max(font(name, size).getlength(x) for x in two_lines(text, font(name, size), width)) > width:
        size -= 2
    return font(name, size), two_lines(text, font(name, size), width), size


def brand(im, x, y, height, fill, right=False, **kw):
    """The logo if there is one, otherwise the name in type. y is the top edge."""
    if ORG["logo"]:
        logo = Image.open(REPO / ORG["logo"]).convert("RGBA")
        logo = logo.resize((round(logo.width * height / logo.height), height), Image.LANCZOS)
        im.paste(logo, (x - logo.width if right else x, y), logo)
    else:
        ImageDraw.Draw(im).text((x, y), ORG["short_name"], font=font("Sans-Bold", height), fill=fill,
                                anchor="ra" if right else "la", **kw)


def page(title, episode, name, role):
    """Highlights: a 4:5 page. The full picture sits in the middle, uncropped, with the subtitles below it."""
    im = Image.new("RGB", PAGE, COLOUR["paper"])
    d = ImageDraw.Draw(im)
    brand(im, 60, 52, 32, COLOUR["brand"])
    d.text((1020, 54), episode, font=font("Sans-Medium", 28), fill=COLOUR["muted"], anchor="ra")
    face, lines, size = fitted(title, "Serif-SemiBold", 56, 42, 960)
    for i, line in enumerate(lines):
        d.text((60, 112 + round(size * 1.21) * i), line, font=face, fill=COLOUR["ink"])
    d.line([(60, 1212), (1020, 1212)], fill=(206, 208, 200), width=2)
    d.text((60, 1236), name, font=font("Sans-SemiBold", 34), fill=COLOUR["ink"])
    d.text((60, 1280), role, font=fitted(role, "Sans-Regular", 28, 20, 960)[0], fill=COLOUR["muted"])
    return im


def picture_box(width, height):
    """Position of the picture on the 4:5 page, and the centre of the subtitle area below it."""
    scale = min(1080 / width, 810 / height)
    w, h = round(width * scale / 2) * 2, round(height * scale / 2) * 2
    return (1080 - w) // 2, 276, w, h, (276 + h + 1212) // 2 - 12


def end_card(size):
    w, h = size
    im = Image.new("RGB", size, COLOUR["paper"])
    d = ImageDraw.Draw(im)
    if ORG["logo"]:
        logo = Image.open(REPO / ORG["logo"]).convert("RGBA")
        logo.thumbnail((w // 2, 200))
        im.paste(logo, ((w - logo.width) // 2, h // 2 - 40 - logo.height), logo)
    else:
        d.text((w / 2, h / 2 - 70), ORG["short_name"], font=font("Sans-Bold", 92), fill=COLOUR["brand"], anchor="mm")
    for i, line in enumerate(ORG["full_name"]):
        d.text((w / 2, h / 2 + 22 + 52 * i), line, font=font("Serif-Regular", 38), fill=COLOUR["ink"], anchor="mm")
    return im


def title_card(title, name, role):
    """Q&A: a slim title card for the first seven seconds."""
    im = Image.new("RGBA", WIDE, (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    face, lines, size = fitted(title, "Serif-SemiBold", 44, 34, 1420)
    if len(lines) == 2:  # A slightly smaller single line is calmer than two
        for s in range(size, 33, -2):
            if font("Serif-SemiBold", s).getlength(title) <= 1420:
                face, lines, size = font("Serif-SemiBold", s), [title], s
                break
    step, width = round(size * 1.28), max(face.getlength(x) for x in lines)
    small, who = font("Sans-Medium", 27), f"{name}  ·  {role}" if role else name
    width, h = max(width, small.getlength(who)), 72 + step * len(lines)
    d.rectangle([64, 44, 64 + width + 68, 44 + h], fill=COLOUR["ink"] + (226,))
    d.rectangle([64, 44, 71, 44 + h], fill=COLOUR["accent_on_dark"] + (255,))
    for i, line in enumerate(lines):
        d.text((100, 58 + step * i), line, font=face, fill="white")
    d.text((100, 64 + step * len(lines)), who, font=small, fill=(214, 222, 218, 255))
    return im


def corner_mark():
    im = Image.new("RGBA", WIDE, (0, 0, 0, 0))
    brand(im, 1848, 60, 36, (255, 255, 255, 205), right=True, **({} if ORG["logo"] else
          dict(stroke_width=2, stroke_fill=(0, 0, 0, 70))))
    return im


def ass_file(cues, highlight, centre):
    """Subtitles in the format FFmpeg draws. Sizes are set so that the letters match the fonts measured above."""
    w, h = PAGE if highlight else WIDE
    size = round((SUBS["highlight_px"] if highlight else SUBS["qa_px"]) * 1.146)
    bgr = lambda c, alpha=0: f"&H{alpha:02X}{c[2]:02X}{c[1]:02X}{c[0]:02X}"
    ink, paper, white = bgr(COLOUR["ink"]), bgr(COLOUR["paper"]), "&H00FFFFFF"
    style = (f"{ink},{ink},{paper},{paper},0,0,0,0,100,100,0,0,1,0,0,5,50,50,0,1" if highlight else
             f"{white},{white},&H00000000,{bgr(COLOUR['ink'], 0x38)},0,0,0,0,100,100,0,0,4,0,20,2,140,140,70,1")
    where = f"{{\\pos(540,{centre})}}" if highlight else ""
    head = f"""[Script Info]
ScriptType: v4.00+
PlayResX: {w}
PlayResY: {h}
WrapStyle: 2
ScaledBorderAndShadow: yes
YCbCr Matrix: TV.709

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, \
StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: S,IBM Plex Sans SmBld,{size},{style}

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
"""
    clean = lambda x: x.replace("\\", "/").replace("{", "(").replace("}", ")")
    return head + "".join(f"Dialogue: 0,{subtitles.stamp(c['start'], False)},{subtitles.stamp(c['end'], False)},S,,0,0,0,,"
                          f"{where}" + r"\N".join(clean(x) for x in c["lines"]) + "\n" for c in cues)


def loudness(path, start=None, length=None, track=0, before=""):
    """Integrated loudness (LUFS) and true peak (dBTP)."""
    args = ["-ss", f"{start:.3f}"] if start is not None else []
    args += ["-t", f"{length:.3f}"] if length is not None else []
    err = ffmpeg(*args, "-i", path, "-map", f"0:a:{track}", "-af", f"{before}ebur128=peak=true:framelog=quiet",
                 "-f", "null", "-").stderr
    end = err[err.rfind("Summary:"):]
    level, peak = re.search(r"I:\s+(-?[\d.]+) LUFS", end), re.search(r"Peak:\s+(-?[\d.]+|-inf) dBFS", end)
    return float(level[1]), float(peak[1])


def balance(ep, clip, ws, before):
    """If one voice is clearly quieter, return the volume expression that lifts its turns, and the lift in dB."""
    turns = []
    for w in ws:
        if turns and turns[-1][0] == w["voice"] and w["start"] - turns[-1][2] < 1.5:
            turns[-1][2] = w["end"]
        else:
            turns.append([w["voice"], w["start"], w["end"]])
    level = {}
    for voice in {t[0] for t in turns}:
        own = [t for t in turns if t[0] == voice]
        if sum(b - a for _, a, b in own) < 3:
            continue
        pick = "+".join(f"between(t,{a - clip['start']:.2f},{b - clip['start']:.2f})" for _, a, b in own)
        level[voice] = loudness(ep.original, clip["start"], clip["length"], ep.info["audio_track"],
                                f"{before}aselect='{pick}',")[0]
    if len(level) < 2:
        return "", 0.0
    quiet = min(level, key=level.get)
    gap = max(level.values()) - level[quiet]
    if gap <= EDIT["voice_balance_from_db"]:
        return "", 0.0
    lift = min(gap, EDIT["voice_balance_max_db"])
    # 60 ms ramps at both ends of each turn, so the change is never heard as a jump
    ramps = "+".join(f"clip(min((t-{a - clip['start'] - 0.1:.2f})/0.06,({b - clip['start'] + 0.1:.2f}-t)/0.06),0,1)"
                     for v, a, b in turns if v == quiet)
    return f"volume='1+{10 ** (lift / 20) - 1:.4f}*min(1,{ramps})':eval=frame,", round(lift, 1)


def missing_letters(text):
    """Letters the CRETEGI typefaces cannot draw. They would appear on screen as empty boxes."""
    lost = set()
    for name in ("Sans-SemiBold", "Serif-SemiBold"):
        face = font(name, 40)
        blank = bytes(face.getmask("\uffff"))
        lost |= {ch for ch in text if not ch.isspace() and bytes(face.getmask(ch)) == blank}
    return "".join(sorted(lost))


def cut(ep, clip):
    """Render one approved clip into the work folder. Nothing is delivered until it passes the checks."""
    info, highlight = ep.info, clip["category"] == HIGHLIGHT
    if not info["guest"]:
        raise Stop("Add the guest's name and title first: cretegi guest")
    lost = missing_letters(clip["title"] + info["guest"] + info["role"])
    if lost:
        raise Stop(f"The CRETEGI typeface has no {' '.join(lost)}. Ask the user how to write that name or title without it.")
    fps, start, length, card = Fraction(info["fps"]), clip["start"], clip["length"], EDIT["end_card_s"]
    work = ep.folder("work") / "render" / clip["file"]
    work.mkdir(parents=True, exist_ok=True)
    (work / "fonts").mkdir(exist_ok=True)
    shutil.copy2(FONTS / "IBMPlexSans-SemiBold.ttf", work / "fonts")

    ws = [dict(w, start=w["start"] - start, end=w["end"] - start) for w in corrected_words(ep)
          if w["start"] >= start - 0.02 and w["end"] <= clip["end"] + 0.02]
    px, width = (("highlight_px", "highlight_max_width") if highlight else ("qa_px", "qa_max_width"))
    cues = subtitles.cues(ws, font("Sans-SemiBold", SUBS[px]), SUBS[width], until=length)
    x, y, w, h, centre = picture_box(info["width"], info["height"])
    (work / "clip.srt").write_text(subtitles.srt(cues), encoding="utf-8")
    (work / "clip.ass").write_text(ass_file(cues, highlight, centre), encoding="utf-8")

    fix = "bwdif," if info["interlaced"] else ""
    if info["hdr"]:
        fix += ("zscale=t=linear:npl=203,format=gbrpf32le,zscale=p=bt709,tonemap=mobius:param=0.7:peak=5:desat=0,"
                "zscale=t=bt709:m=bt709:r=tv,format=yuv420p,")
    to709 = "out_color_matrix=bt709:out_range=tv"
    still = ["-loop", 1, "-framerate", fps]
    end_card(PAGE if highlight else WIDE).save(work / "end.png")
    if highlight:
        page(clip["title"], info.get("label", f"Episode {int(ep.id[2:])}"), info["guest"], info["role"]).save(work / "page.png")
        extra = [*still, "-t", f"{length:.3f}", "-i", "page.png", *still, "-t", card, "-i", "end.png"]
        video = (f"[0:v:0]{fix}scale={w}:{h}:flags=lanczos:{to709},setsar=1,fps={fps}[v];"
                 f"[1:v]scale={to709},format=yuv420p[p];[p][v]overlay={x}:{y}:eof_action=repeat[c];")
    else:
        title_card(clip["title"], info["guest"], info["role"]).save(work / "title.png")
        corner_mark().save(work / "mark.png")
        extra = [*still, "-t", 7.2, "-i", "title.png", *still, "-t", card, "-i", "end.png", "-i", "mark.png"]
        video = (f"[0:v:0]{fix}scale=1920:1080:force_original_aspect_ratio=decrease:force_divisible_by=2:flags=lanczos:"
                 f"{to709},pad=1920:1080:-1:-1,setsar=1,fps={fps}[v];"
                 f"[1:v]scale={to709},format=yuva420p,fade=in:st=0.3:d=0.4:alpha=1,fade=out:st=6.6:d=0.4:alpha=1[t];"
                 f"[3:v]scale={to709},format=yuva420p[k];[v][k]overlay=0:0[a];[a][t]overlay=0:0:eof_action=pass[c];")
    video += (f"[c]ass=clip.ass:fontsdir=fonts,trim=duration={length:.3f},setpts=PTS-STARTPTS,format=yuv420p[m];"
              f"[2:v]scale={to709},setsar=1,format=yuv420p[e];[m][e]concat=n=2:v=1:a=0[vo];")

    before = "pan=stereo|c0=0.5*c0+0.5*c1|c1=0.5*c0+0.5*c1," if info["separate_channels"] else \
        "aformat=channel_layouts=stereo,"
    lift_filter, lift = balance(ep, clip, [dict(w, start=w["start"] + start, end=w["end"] + start) for w in ws], before)
    (work / "lift.txt").write_text(before + lift_filter, encoding="utf-8")
    level, peak = loudness(ep.original, start, length, info["audio_track"], before + lift_filter)
    gain = EDIT["loudness_lufs"] - level
    limited = max(0.0, peak + gain - EDIT["peak_dbtp"])
    limiter = (f"aresample=192000,alimiter=limit={10 ** (EDIT['peak_dbtp'] / 20):.4f}:attack=5:release=80:level=disabled,"
               "aresample=48000," if limited else "")
    sound = (f"[0:a:{info['audio_track']}]aresample=48000:async=1:first_pts=0,{before}{lift_filter}volume={gain:.2f}dB,{limiter}"
             f"afade=t=in:d=0.03,afade=t=out:st={length - 0.05:.3f}:d=0.05,apad=whole_dur={length + card:.3f}[ao]")
    (work / "filters.txt").write_text(video + sound, encoding="utf-8")

    p = ffmpeg("-y", "-ss", f"{start:.3f}", "-t", f"{length:.3f}", "-i", ep.original.resolve(), *extra,
               "-filter_complex", video + sound, "-map", "[vo]", "-map", "[ao]",
               "-r", fps, "-c:v", "libx264", "-preset", "medium", "-crf", EDIT["crf"], "-profile:v", "high",
               "-maxrate", f"{EDIT['max_bitrate_mbps']}M", "-bufsize", f"{2 * EDIT['max_bitrate_mbps']}M",
               "-color_primaries", "bt709", "-color_trc", "bt709", "-colorspace", "bt709", "-color_range", "tv",
               "-c:a", "aac", "-b:a", "192k", "-ar", 48000, "-ac", 2, "-movflags", "+faststart",
               "-t", f"{length + card:.3f}", "clip.mp4", cwd=work)
    used = set(re.findall(r"fontselect: .*?-> ([^,\s]+)", p.stderr))
    facts = dict(file=clip["file"], start=start, length=length, source_lufs=level, gain_db=round(gain, 1),
                 limited_db=round(limited, 1), lifted_db=lift, subtitles=len(cues), fonts=sorted(used))
    (work / "render.json").write_text(json.dumps(facts, indent=1), encoding="utf-8")
    return facts
