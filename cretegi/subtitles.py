"""Turn timed words into subtitles: two lines at most, measured in pixels, broken where the sense allows."""
WEAK = set("""a an the of to and or in on at for with that is are was were be by as if but its their our your my not so
than from it they we i you has have had will would can may this these those how who which when where do does""".split())


def bare(word):
    return word.lower().strip(",.;:?!")


class Lines:
    """Line breaking for one run of words. Widths are summed, not re-measured, so long answers stay quick."""

    def __init__(self, texts, font, width):
        self.texts, self.width, self.space = texts, width, font.getlength(" ")
        self.at = [0.0]
        for t in texts:
            self.at.append(self.at[-1] + font.getlength(t))

    def length(self, i, j):
        return self.at[j] - self.at[i] + self.space * (j - i - 1)

    def split(self, i, j):
        """None if words i to j need more than two lines, otherwise where the second line starts (j: one line)."""
        if self.length(i, j) <= self.width:
            return j
        best = None
        for k in range(i + 1, j):
            a, b = self.length(i, k), self.length(k, j)
            if max(a, b) > self.width:
                continue
            last = self.texts[k - 1]
            cost = abs(a - b) / self.width + 0.35 * (bare(last) in WEAK) - 0.25 * (last[-1] in ",;:")
            if best is None or cost < best[0]:
                best = cost, k
        return best and best[1]


def split_run(run, font, width, longest, shortest):
    """Divide one speaker's words into subtitles at the lowest total cost."""
    n, texts = len(run), [w["w"] for w in run]
    lines = Lines(texts, font, width)

    def cost(i, j):
        last, seconds = texts[j - 1], run[j - 1]["end"] - run[i]["start"]
        letters = sum(len(t) + 1 for t in texts[i:j]) - 1
        shown = (run[j]["start"] - 0.08 if j < n else run[j - 1]["end"] + 0.45) - run[i]["start"]
        c = 0.30 + (0 if last[-1] in ".?!" else 0.12 if last[-1] in ",;:" else 0.55) + 0.6 * (bare(last) in WEAK)
        c += max(0, shortest - seconds) * 1.2 + max(0, 18 - letters) * 0.05
        c += max(0, letters / max(0.1, shown) - 18) * 0.12  # Join a quick phrase to its neighbour, do not flash it up
        return c + 0.35 * any(t[-1] in ".?!" for t in texts[i:j - 1])

    best = [(float("inf"), n)] * n + [(0.0, n)]  # Filled from the end: lowest cost from word i on, and where i's subtitle ends
    for i in range(n - 1, -1, -1):
        for j in range(i + 1, min(n, i + 22) + 1):
            if j > i + 1 and (run[j - 1]["end"] - run[i]["start"] > longest or lines.split(i, j) is None):
                break
            best[i] = min(best[i], (cost(i, j) + best[j][0], j))
    i = 0
    while i < n:
        j = best[i][1]
        k = lines.split(i, j) or j
        text = [" ".join(texts[i:k])] + ([" ".join(texts[k:j])] if k < j else [])
        yield dict(start=run[i]["start"], end=run[j - 1]["end"], voice=run[i]["voice"], lines=text)
        i = j


def cues(words, font, width, until=None, longest=6.0, shortest=1.0, gap=0.08):
    """Words [{w, start, end, voice}] to subtitles that never mix voices, never overlap, and stop by `until`."""
    out, run = [], []
    for w in words + [None]:
        if run and (w is None or w["voice"] != run[-1]["voice"]):
            out += split_run(run, font, width, longest, shortest)
            run = []
        if w:
            run.append(w)
    for a, b in zip(out, out[1:] + [None]):  # Hold each a little longer for reading, up to the next one
        limit = b["start"] - gap if b else a["end"] + 0.6
        if until is not None:
            limit = min(limit, until)
        a["end"] = min(max(a["end"] + 0.45, a["start"] + shortest), limit)
    return out


def stamp(t, comma=True):
    ms = round(max(0, t) * 1000)
    if comma:
        return f"{ms // 3600000:02}:{ms // 60000 % 60:02}:{ms // 1000 % 60:02},{ms % 1000:03}"
    cs = round(ms / 10)
    return f"{cs // 360000}:{cs // 6000 % 60:02}:{cs // 100 % 60:02}.{cs % 100:02}"


def srt(items):
    return "\n".join(f"{i}\n{stamp(c['start'])} --> {stamp(c['end'])}\n" + "\n".join(c["lines"]) + "\n"
                     for i, c in enumerate(items, 1))
