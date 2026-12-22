"""The transcript as Claude reads it: numbered sentences. Clips are chosen by sentence number, never by typed times."""
import re

from .common import Episode, Stop, tc

ROLES = {"interviewer": "INTERVIEWER", "guest": "GUEST"}


def plain(word):
    return re.sub(r"[^\w%$£€]+", "", word.lower())


def words(ep):
    """Recognised words with Claude's spelling corrections applied. Times never change."""
    data = ep.read("words.json")["words"]
    by_sentence = {}
    for w in data:
        by_sentence.setdefault(w["s"], []).append(w)
    for fix in ep.read("corrections.json", default=[]):
        n = number(fix["sentence"])
        by_sentence[n] = apply_fix(by_sentence.get(n, []), fix)
    return [w for n in sorted(by_sentence) for w in by_sentence[n]]


def apply_fix(ws, fix):
    find, new = [plain(x) for x in fix["find"].split()], fix["replace"].split()
    for i in range(len(ws) - len(find) + 1):
        if find and [plain(w["w"]) for w in ws[i:i + len(find)]] == find:
            old = ws[i:i + len(find)]
            tail = re.search(r"[.,;:?!]*$", old[-1]["w"])[0]
            if new and not re.search(r"[.,;:?!]$", new[-1]):
                new[-1] += tail
            start, span, size = old[0]["start"], old[-1]["end"] - old[0]["start"], sum(len(x) + 1 for x in new)
            made = []
            for x in new:
                end = start + span * (len(x) + 1) / size
                made.append(dict(old[0], w=x, start=round(start, 3), end=round(end, 3), p=1.0))
                start = end
            return ws[:i] + made + ws[i + len(find):]
    raise Stop(f"Correction not applied: \"{fix['find']}\" is not in {fix['sentence']}.")


def number(sentence_id):
    m = re.fullmatch(r"S(\d+)", str(sentence_id).strip())
    if not m:
        raise Stop(f"Sentence numbers look like S0012, not {sentence_id!r}.")
    return int(m[1])


def sentences(ep):
    """Ordered {S0001: {start, end, voice, role, text, words}}"""
    roles = ep.info.get("roles", {})
    out = {}
    for w in words(ep):
        key = f"S{w['s']:04}"
        s = out.setdefault(key, dict(start=w["start"], voice=w["voice"], words=[]))
        s["words"].append(w)
        s["end"] = w["end"]
    for s in out.values():
        s["role"] = roles.get(s["voice"], f"voice {s['voice']}")
        s["text"] = " ".join(w["w"] for w in s["words"])
    return out


def name_voices(ep, interviewer, guest):
    present = {w["voice"] for w in ep.read("words.json")["words"]}
    if {interviewer, guest} - present or interviewer == guest:
        raise Stop(f"The voices found are {', '.join(sorted(present))}. Give a different letter to each role.")
    ep.write("episode.json", dict(ep.info, roles={interviewer: "interviewer", guest: "guest"}))


def relabel(ep, first, last, role):
    """Correct who is speaking in a run of sentences."""
    letters = {r: v for v, r in ep.info.get("roles", {}).items()}
    if role not in letters:
        raise Stop("Name the voices first: cretegi voices")
    data = ep.read("words.json")
    a, b = number(first), number(last)
    for w in data["words"]:
        if a <= w["s"] <= b:
            w["voice"] = letters[role]
    ep.write("words.json", data)


def reading_copy(ep):
    """Write transcript.txt. Words the recogniser was unsure of are marked ‹like this›."""
    data, lines, speaker = ep.read("words.json"), [], None
    S = sentences(ep)
    for key, s in S.items():
        if s["role"] != speaker:
            speaker = s["role"]
            lines += ["", f"{ROLES.get(speaker, speaker.upper())}  {tc(s['start'])}"]
        text = " ".join(f"‹{w['w']}›" if w["p"] < 0.35 else w["w"] for w in s["words"])
        lines.append(f"{key} [{s['end'] - s['start']:.1f}s] {text}")
    last = list(S.values())[-1]["end"]
    head = [f"{ep.info['id']}  {ep.info['title']}",
            f"{len(S)} sentences. Speech runs to {tc(last)} of {tc(data['length'])}.",
            f"Voice separation: {data['voices']}"]
    head += [f"CHECK: sound but no words from {tc(a)} to {tc(b)}" for a, b in data["unheard"]]
    path = ep.folder("work") / "transcript.txt"
    path.write_text("\n".join(head + lines) + "\n", encoding="utf-8")
    return path, head
