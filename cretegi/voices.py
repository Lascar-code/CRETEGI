"""Tell two voices apart.

With a Hugging Face token (HF_TOKEN) this uses pyannote's community-1 model. Without one it needs no account:
it takes a voice print every half second, sorts the prints into two groups, and labels each word accordingly.
"""
import os

import numpy as np

RATE = 16000
WINDOW, HOP = 1.5, 0.5


def separate(audio, words, embed=None):
    """Adds voice "A" or "B" to every word (A speaks first). Returns figures on how clear the split is."""
    token = os.environ.get("HF_TOKEN")
    if token and embed is None:
        return with_pyannote(audio, words, token)
    starts = np.arange(0, max(HOP, len(audio) / RATE - WINDOW), HOP)
    spoken = np.zeros(int(len(audio) / RATE * 100) + 200)
    for w in words:
        spoken[int(w["start"] * 100):int(w["end"] * 100) + 1] = 1
    share = np.array([spoken[int(s * 100):int((s + WINDOW) * 100)].mean() for s in starts])
    starts = starts[share > 0.5]
    prints = (embed or wespeaker())(audio, starts)
    prints = prints / np.linalg.norm(prints, axis=1, keepdims=True)
    centres = two_groups(prints)
    lean = prints @ centres[0] - prints @ centres[1]  # Above 0: first group. Below 0: second group.
    label_words(words, starts + WINDOW / 2, lean / (np.abs(lean).mean() + 1e-9))
    if words[0]["voice"] == "B":
        for w in words:
            w["voice"] = "A" if w["voice"] == "B" else "B"
    alike = float(centres[0] @ centres[1])
    return dict(method="built-in", similarity=round(alike, 2),
                unsure=round(float((np.abs(lean) < 0.25 * np.abs(lean).mean()).mean()), 3))


def two_groups(prints, rounds=50):
    """Spherical k-means with two groups, started from the main axis of variation."""
    axis = np.linalg.svd(prints - prints.mean(0), full_matrices=False)[2][0]
    side = prints @ axis
    member = side > np.median(side) if np.ptp(side) == 0 else side > (side.min() + side.max()) / 2
    centres = None
    for _ in range(rounds):
        if member.all() or not member.any():
            break
        centres = np.stack([prints[member].mean(0), prints[~member].mean(0)])
        centres /= np.linalg.norm(centres, axis=1, keepdims=True)
        new = prints @ centres[0] > prints @ centres[1]
        if (new == member).all():
            break
        member = new
    return centres if centres is not None else np.stack([prints.mean(0)] * 2)


def label_words(words, times, lean):
    """Best single path through the words: changing voice is cheap at a pause or sentence end, costly inside one."""
    evidence = []
    for w in words:
        near = np.exp(-(((times - (w["start"] + w["end"]) / 2) / 0.45) ** 2))
        evidence.append(float((near * lean).sum() / (near.sum() + 0.05)))
    score, back = np.array([evidence[0], -evidence[0]]), []
    for a, b, e in zip(words, words[1:], evidence[1:]):
        gap = b["start"] - a["end"]
        cost = 0.8 if a["w"][-1:] in ".?!" else 5.0
        cost = max(0.5, cost - 4.0 * min(gap, 1.0))
        stay, change = score, score[::-1] - cost
        back.append(change > stay)
        score = np.maximum(stay, change) + np.array([e, -e])
    state = int(score.argmax())
    states = [state]
    for changed in reversed(back):
        state = 1 - state if changed[state] else state
        states.append(state)
    for w, s in zip(words, reversed(states)):
        w["voice"] = "AB"[s]


def wespeaker():
    """Voice prints from an openly downloadable model; no account or token needed."""
    import torch
    from pyannote.audio.pipelines.speaker_verification import PretrainedSpeakerEmbedding
    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    model = PretrainedSpeakerEmbedding("pyannote/wespeaker-voxceleb-resnet34-LM", device=device)

    def embed(audio, starts, batch=32):
        n, out = int(WINDOW * RATE), []
        for i in range(0, len(starts), batch):
            clips = np.stack([np.resize(audio[int(s * RATE):int(s * RATE) + n], n) for s in starts[i:i + batch]])
            out.append(model(torch.from_numpy(clips.copy())[:, None]))
        return np.nan_to_num(np.concatenate(out))
    return embed


def with_pyannote(audio, words, token):
    import torch
    from whisperx.diarize import DiarizationPipeline
    device = "cuda" if torch.cuda.is_available() else "cpu"
    turns = DiarizationPipeline(token=token, device=device)(audio, min_speakers=2, max_speakers=2)
    names = {}
    for w in words:
        middle = (w["start"] + w["end"]) / 2
        overlap = (np.minimum(turns["end"], w["end"]) - np.maximum(turns["start"], w["start"])).clip(lower=0)
        if overlap.max() > 0:
            who = turns.loc[overlap.idxmax(), "speaker"]
        else:
            away = np.maximum(turns["start"] - middle, middle - turns["end"])
            who = turns.loc[away.idxmin(), "speaker"]
        w["voice"] = names.setdefault(who, "ABCDEFGH"[len(names)])
    return dict(method="pyannote community-1", voices=len(names))
