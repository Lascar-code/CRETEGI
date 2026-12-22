"""Stages 2 and 3. Check Claude's map of the interview, then turn chosen sentences into exact, checked cuts."""
import hashlib
from datetime import datetime
from fractions import Fraction

import numpy as np

from .common import CONFIG, HIGHLIGHT, QA, Stop, mmss, slug, tc
from .transcript import sentences

KINDS = ("exchange", "opening", "closing", "aside")
RATE = 16000


def check_map(ep):
    """The blocks in exchanges.json must cover every sentence once, first to last, and judge every exchange."""
    S = sentences(ep)
    order, problems, at = list(S), [], 0
    place = {k: i for i, k in enumerate(order)}
    blocks = ep.read("exchanges.json")["blocks"]
    for b in blocks:
        name = b.get("id", "?")
        if b.get("from") not in place or b.get("to") not in place or place[b["from"]] > place[b["to"]]:
            problems.append(f"{name}: from/to must be existing sentences in order.")
            continue
        i, j = place[b["from"]], place[b["to"]]
        if i != at:
            what = "skips" if i > at else "goes back over"
            problems.append(f"{name}: {what} sentences between {order[min(i, at)]} and {order[max(i, at) - 1]}.")
        at = j + 1
        if b.get("kind") not in KINDS:
            problems.append(f"{name}: kind must be one of {', '.join(KINDS)}.")
        if b.get("kind") == "exchange":
            roles = [S[k]["role"] for k in order[i:at]]
            if roles[0] != "interviewer" or "guest" not in roles:
                problems.append(f"{name}: an exchange starts with the interviewer and contains an answer.")
            problems += [f"{name}: {field} is empty." for field in ("question", "topic", "qa_verdict", "highlight_verdict")
                         if not str(b.get(field, "")).strip()]
    if at < len(order):
        problems.append(f"Not covered: {order[at]} to {order[-1]}, the last {len(order) - at} sentences.")
    exchanges = [b for b in blocks if b.get("kind") == "exchange"]
    return problems, f"{len(order)} sentences, {len(blocks)} blocks, {len(exchanges)} exchanges"


def pause_depth(level):
    """How far below speech a pause must fall: 15 dB, or less when the room itself is noisy."""
    return float(np.clip(np.percentile(level, 75) - np.percentile(level, 5) - 6, 6, 15))


class Sound:
    """Finds a clean place to cut near a sentence edge."""

    def __init__(self, audio):
        n = len(audio) // 160
        x = np.concatenate([np.zeros(160, np.float32), audio[:n * 160], np.zeros(320, np.float32)])
        power = np.convolve(x ** 2, np.ones(480) / 480, "valid")[::160][:n]
        self.level = 10 * np.log10(power + 1e-10)  # one value per 10 ms
        self.speech = float(np.percentile(self.level, 75))
        self.needed = pause_depth(self.level)

    def cut(self, low, high, wish, opening):
        """Best moment to cut between low and high, close to `wish`, with 80 ms of quiet on the clip's side of it.

        Returns (time, how many dB below speech that quiet is).
        """
        last = len(self.level) - 9
        first, stop = int(round(max(0.0, low) * 100)), int(round(high * 100))
        grid = np.clip(np.arange(first, max(first, stop) + 1), 0, last)
        side = 0 if opening else -8
        loudest = np.array([self.level[max(0, g + side):g + side + 9].max() for g in grid])
        i = int((np.maximum(loudest, self.speech - self.needed - 10) + 20 * np.abs(grid / 100 - wish)).argmin())
        return grid[i] / 100, self.speech - float(loudest[i])


def score(clip):
    weights = CONFIG["scoring"]["highlight" if clip["category"] == HIGHLIGHT else "qa"]
    ratings = clip.get("ratings", {})
    bad = [k for k in weights if ratings.get(k) not in (1, 2, 3, 4, 5)]
    if bad:
        raise Stop(f"{clip['id']}: needs a rating from 1 to 5 for {', '.join(bad)}.")
    return round(sum(w * ratings[k] for k, w in weights.items()) / 5)


def snap(seconds, fps):
    """Whole frames only."""
    return float(Fraction(round(seconds * fps)) / fps)


def build(ep):
    """Read clips.json, check every rule, and write plan.json with exact times."""
    from .intake import pcm
    problems, _ = check_map(ep)
    if problems:
        raise Stop("The map of the interview is not complete yet:\n  " + "\n  ".join(problems))
    S, sound = sentences(ep), Sound(pcm(ep.folder("work") / "audio.wav")[0])
    order = list(S)
    place = {k: i for i, k in enumerate(order)}
    exchanges = [b for b in ep.read("exchanges.json")["blocks"] if b["kind"] == "exchange"]
    fps, lim, card = Fraction(ep.info["fps"]), CONFIG["limits"], CONFIG["edit"]["end_card_s"]
    plan, seen = [], set()
    for c in ep.read("clips.json")["clips"]:
        cid, problems = c.get("id", ""), []
        if cid[:1] not in "HQ" or not cid[1:].isdigit() or cid in seen:
            raise Stop(f"Clip IDs are H01, H02... or Q01, Q02..., each used once. Problem: {cid!r}")
        seen.add(cid)
        c["category"] = HIGHLIGHT if cid[0] == "H" else QA
        if c.get("from") not in place or c.get("to") not in place or place[c["from"]] > place[c["to"]]:
            raise Stop(f"{cid}: from/to must be existing sentences in order.")
        i, j = place[c["from"]], place[c["to"]]
        home = next((b for b in exchanges if place[b["from"]] <= i and j <= place[b["to"]]), None)
        if not home:
            raise Stop(f"{cid}: a clip must stay inside one exchange.")
        needed = ["title", "topic", "rationale", "context_check"]
        problems += [f"{field} is empty" for field in needed if not str(c.get(field, "")).strip()]
        if len(c.get("title", "")) > 75:
            problems.append("title is longer than 75 characters")
        block = order[place[home["from"]]:place[home["to"]] + 1]
        if c["category"] == QA:
            if S[c["from"]]["role"] != "interviewer":
                problems.append("must start with the interviewer's question")
            if any(S[k]["role"] == "guest" for k in block[:block.index(c["from"])]):
                problems.append("starts after the guest has begun answering")
            last = [k for k in block if S[k]["role"] == "guest"][-1]
            if j < place[last]:
                problems.append(f"the answer runs on to {last}")
        first, final = S[c["from"]], S[c["to"]]
        before = S[order[i - 1]]["end"] if i else 0.0
        after = S[order[j + 1]]["start"] if j + 1 < len(order) else ep.info["duration"]
        start, quiet_in = sound.cut(max(before, first["start"] - 0.40), first["start"] - 0.05, first["start"] - 0.20, True)
        end, quiet_out = sound.cut(final["end"] + 0.04, min(after - 0.03, final["end"] + 0.80), final["end"] + 0.45, False)
        length = snap(end - start, fps)
        total = length + card
        if c["category"] == HIGHLIGHT and not lim["highlight_min_s"] <= total <= lim["highlight_max_s"]:
            problems.append(f"finished length would be {total:.1f} s; highlights run "
                            f"{lim['highlight_min_s']} to {lim['highlight_max_s']} s")
        for quiet, where in ((quiet_in, "before the first word"), (quiet_out, "after the last word")):
            if quiet < sound.needed:
                problems.append(f"no clean pause {where} (only {quiet:.0f} dB below speech)")
        notes = ["longer than 10 minutes: post it from a computer to a personal profile"] * (total > lim["posting_limit_s"])
        plan.append(dict(c, start=round(start, 3), length=length, end=round(start + length, 3), total=round(total, 2),
                         score=score(c), question=c.get("question") or home["question"], opening=first["text"],
                         closing=final["text"], file=f"{ep.id}_{cid}_{slug(c['title'])}", problems=problems, notes=notes))
    plan.sort(key=lambda c: (c["category"] != HIGHLIGHT, -c["score"]))
    ep.write("plan.json", plan)
    return plan


def stamp_of(c):
    """Changes whenever the cut, the title or the source sentences change, which cancels an earlier approval."""
    return hashlib.sha256(f"{c['id']}|{c['from']}|{c['to']}|{c['title']}".encode()).hexdigest()[:12]


def approve(ep, ids):
    """Record the user's decision. Only to be run after the user has named these clips in the conversation."""
    plan, approvals = {c["id"]: c for c in ep.read("plan.json")}, ep.read("approvals.json", default={})
    for cid in ids:
        if cid not in plan:
            raise Stop(f"{cid} is not in the plan.")
        if plan[cid]["problems"]:
            raise Stop(f"{cid} still has a problem: {'; '.join(plan[cid]['problems'])}.")
        approvals[cid] = dict(stamp=stamp_of(plan[cid]), at=datetime.now().isoformat(timespec="minutes"))
    ep.write("approvals.json", approvals)


def approved(ep, ids=()):
    """Planned clips that the user approved in exactly this form."""
    approvals = ep.read("approvals.json", default={})
    ready = {c["id"]: c for c in ep.read("plan.json") if approvals.get(c["id"], {}).get("stamp") == stamp_of(c)}
    missing = [i for i in ids if i not in ready]
    if missing or not ready:
        raise Stop(f"Not approved in its present form: {', '.join(missing) or 'any clip'}. The user approves the list first.")
    return [ready[i] for i in ids] if ids else list(ready.values())


def table(plan):
    lines = []
    for c in plan:
        lines.append(f"{c['id']}  {c['score']:3}  {mmss(c['total']):>5}  {tc(c['start'])}-{tc(c['end'])}  {c['title']}")
        lines += [f"      PROBLEM: {p}" for p in c["problems"]] + [f"      Note: {n}" for n in c["notes"]]
    return "\n".join(lines)
