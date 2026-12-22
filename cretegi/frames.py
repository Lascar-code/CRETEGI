"""Still frames for Claude to look at. Each is labelled with the exact time it was taken from."""
import subprocess
from concurrent.futures import ThreadPoolExecutor
from io import BytesIO

from PIL import Image, ImageDraw, ImageFont

from .common import FFMPEG, FONTS, Stop, tc


def grab(path, t, width=480):
    p = subprocess.run([FFMPEG, "-v", "error", "-ss", f"{t:.3f}", "-i", str(path), "-frames:v", "1", "-vf",
                        f"scale={width}:-2", "-f", "image2pipe", "-c:v", "png", "-"], capture_output=True)
    return Image.open(BytesIO(p.stdout)).convert("RGB") if p.stdout else None


def sheet(path, times, out, columns=4, width=480):
    """One picture holding up to 24 labelled frames."""
    times = times[:24]
    with ThreadPoolExecutor(4) as pool:
        pictures = list(pool.map(lambda t: grab(path, t, width), times))
    if not any(pictures):
        raise Stop("No frames could be read there.")
    height = next(p.height for p in pictures if p)
    font = ImageFont.truetype(str(FONTS / "IBMPlexSans-SemiBold.ttf"), 20)
    rows = -(-len(times) // columns)
    page = Image.new("RGB", (columns * (width + 8), rows * (height + 34)), "white")
    draw = ImageDraw.Draw(page)
    for i, (t, p) in enumerate(zip(times, pictures)):
        x, y = i % columns * (width + 8), i // columns * (height + 34)
        draw.text((x + 4, y + 4), tc(t) + ("" if p else "  no frame"), font=font, fill="black")
        if p:
            page.paste(p, (x, y + 30))
    page.save(out, quality=88)
    return out


def look(ep, start, end, count=12):
    count = max(2, min(24, count))
    end = min(end, ep.info["duration"] - 0.1)
    times = [start + (end - start) * i / (count - 1) for i in range(count)]
    out = ep.folder("work") / f"look_{tc(start)[:8].replace(':', '-')}_{tc(end)[:8].replace(':', '-')}.jpg"
    return sheet(ep.original, times, out)
