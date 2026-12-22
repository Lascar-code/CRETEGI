"""Rules that protect the output. Run with: uv run pytest"""
import numpy as np
import pytest

from cretegi import plan, speech, subtitles, transcript, voices
from cretegi.common import CONFIG, Stop, secs, slug, tc
from cretegi.render import font, missing_letters


def said(text, start=0.0, voice="B", step=0.4):
    return [dict(w=w, start=round(start + i * step, 3), end=round(start + i * step + step * 0.8, 3), p=0.9, voice=voice)
            for i, w in enumerate(text.split())]


def test_time_codes_round_trip():
    for t in (0, 59.9996, 68.1, 3599.999, 7384.125):
        assert abs(secs(tc(t)) - t) < 0.001
    assert tc(59.9996) == "00:01:00.000"
    assert slug("Trade & Energy: what's next?") == "trade-and-energy-what-s-next"


def test_sentences_break_at_voices_and_stops_but_not_abbreviations():
    ws = said("Dr. Moyo spoke in the U.S. today. Then") + said("Why?", 4, "A") + said("because of 3.5 percent", 5)
    numbers = [w["s"] for w in speech.mark_sentences(ws)]
    assert numbers == [1] * 7 + [2] + [3] + [4] * 4


def test_long_unpunctuated_speech_is_divided_at_a_pause():
    ws = said(" ".join(["word"] * 40)) + said(" ".join(["word"] * 40), 17.0)
    assert {w["s"] for w in speech.mark_sentences(ws)} == {1, 2}


def test_words_without_times_are_spread_not_lost():
    seg = dict(start=0, end=4, words=[dict(word="by", start=0.2, end=0.4, score=.9), dict(word="2050"), dict(word="or"),
                                      dict(word="so", start=1.6, end=1.8, score=.9), dict(word="2060")])
    ws = speech.fill_times(seg)
    assert [w["w"] for w in ws] == ["by", "2050", "or", "so", "2060"]
    assert all(a["end"] <= b["start"] + 1e-6 and a["end"] > a["start"] for a, b in zip(ws, ws[1:]))


def test_corrections_keep_times_and_punctuation():
    ws = [dict(w, s=1) for w in said("the sea bam, matters")]
    out = transcript.apply_fix(ws, dict(sentence="S0001", find="sea bam", replace="CBAM"))
    assert [w["w"] for w in out] == ["the", "CBAM,", "matters"]
    assert (out[1]["start"], out[1]["end"]) == (ws[1]["start"], ws[2]["end"])
    with pytest.raises(Stop):
        transcript.apply_fix(ws, dict(sentence="S0001", find="not there", replace="x"))


def test_unheard_speech_at_the_end_is_reported():
    rng = np.random.default_rng(1)
    audio = (rng.normal(0, 0.1, 16000 * 30) * np.repeat([1, 0.001, 1], 16000 * 10)).astype(np.float32)
    gaps = speech.unheard(audio, said(" ".join(["word"] * 25)))
    assert len(gaps) == 1 and gaps[0][0] > 19 and gaps[0][1] > 29


def test_subtitles_follow_the_rules():
    text = ("Small exporters may lose market access because they cannot document their emissions, even when those "
            "emissions are low. The barrier is paperwork, not pollution.")
    ws = said("Why does that matter?", 0, "A") + said(text, 2.0)
    face, width = font("Sans-SemiBold", 49), 970
    cues = subtitles.cues(ws, face, width, until=ws[-1]["end"] + 0.2)
    assert " ".join(" ".join(c["lines"]) for c in cues) == " ".join(w["w"] for w in ws)
    assert all(len(c["lines"]) <= 2 and max(face.getlength(x) for x in c["lines"]) <= width + 2 for c in cues)
    assert all(a["end"] < b["start"] for a, b in zip(cues, cues[1:]))
    assert cues[-1]["end"] <= ws[-1]["end"] + 0.2 and cues[0]["voice"] == "A" and cues[1]["voice"] == "B"


def test_two_voices_are_separated_at_the_right_words():
    ws, truth = [], []
    for turn, (voice, n) in enumerate([("A", 12), ("B", 60), ("A", 9), ("B", 45), ("A", 3), ("B", 30)]):
        ws += said(" ".join(["word"] * (n - 1) + ["end."]), ws[-1]["end"] + 0.3 if ws else 0.5)
        truth += [voice] * n
    rng, centre = np.random.default_rng(3), dict(A=np.eye(32)[0] * 0.6 + 0.2, B=np.eye(32)[1] * 0.6 + 0.2)

    def prints(audio, starts):
        out = []
        for s in starts:
            inside = [centre[v] for w, v in zip(ws, truth) if s <= (w["start"] + w["end"]) / 2 <= s + voices.WINDOW]
            out.append(np.mean(inside or [centre["A"]], 0) + rng.normal(0, 0.12, 32))
        return np.array(out)

    voices.separate(np.zeros(int(16000 * (ws[-1]["end"] + 2)), np.float32), ws, prints)
    assert np.mean([w["voice"] == t for w, t in zip(ws, truth)]) > 0.98


def test_cut_lands_in_the_pause():
    rng, audio = np.random.default_rng(2), None
    audio = rng.normal(0, 0.1, 16000 * 6).astype(np.float32)
    audio[int(2.0 * 16000):int(2.5 * 16000)] *= 0.001
    sound = plan.Sound(audio)
    t, depth = sound.cut(2.05, 2.45, 2.3, True)
    assert 2.0 <= t <= 2.42 and depth > 30
    assert sound.cut(4.0, 4.3, 4.1, True)[1] < 3  # No pause there, and it says so


def test_weights_add_up_to_100():
    assert all(sum(CONFIG["scoring"][k].values()) == 100 for k in ("highlight", "qa"))


def test_word_times_are_trimmed_to_the_sound():
    rng = np.random.default_rng(1)
    audio = (rng.normal(0, 0.0005, 16000 * 6)).astype(np.float32)
    for a, b in ((1.0, 2.0), (3.5, 5.5)):
        audio[int(a * 16000):int(b * 16000)] += (0.1 * np.sin(np.arange(int((b - a) * 16000)) * 0.1)).astype(np.float32)
    ws = [dict(w="stretched", start=0.3, end=2.7), dict(w="exact", start=3.5, end=5.5)]
    speech.settle(ws, audio)
    assert abs(ws[0]["start"] - 1.0) < 0.1 and abs(ws[0]["end"] - 2.0) < 0.1
    assert (ws[1]["start"], ws[1]["end"]) == (3.5, 5.5)


def test_run_on_sentences_are_divided_at_the_clearest_pause():
    first, rest = said("so the difference matters a great deal,", 0), said("if a country only installs panels", 3.2)
    more = said("But it has not changed its industry and that is the point I am making here today", 6.2)
    parts = speech.split_long(first + rest + more)
    assert [p[0]["w"] for p in parts][-1] == "But" and sum(parts, []) == first + rest + more
    assert len(speech.split_long(said("short enough to stay whole, and it does", 0))) == 1


def test_changing_the_cut_or_the_title_cancels_approval():
    c = dict(id="H01", start=10.0, length=50.0, title="One")
    assert plan.stamp_of(c) == plan.stamp_of(dict(c))
    assert len({plan.stamp_of(x) for x in (c, dict(c, start=10.04), dict(c, length=49.0), dict(c, title="Two"))}) == 4


def test_the_tracker_keeps_progress_and_your_columns(tmp_path, monkeypatch):
    from types import SimpleNamespace

    from cretegi import tracker
    monkeypatch.setattr(tracker, "workspace", lambda: tmp_path)
    ep = SimpleNamespace(id="EP01", info=dict(title="T", guest="G", duration=60.0))
    row = {"Episode ID": "EP01", "Clip ID": "EP01_H01", "Topic": "Trade"}

    def cell(name):
        return tracker.load_workbook(tracker.path())["Clips"].cell(tracker.HEAD + 1, tracker.COL[name]).value

    tracker.put(ep, [row], "Clip list sent")
    assert cell("Quality control status") == "Not checked" and cell("Publication status") == "Not ready"
    tracker.put(ep, [{"Clip ID": "EP01_H01", "Quality control status": "Passed", "Publication status": "Ready for review"}])
    tracker.mark("EP01_H01", "Approved")
    tracker.put(ep, [{"Clip ID": "EP01_H01", "Publication status": "Ready for review"}])
    assert cell("Publication status") == "Approved"
    tracker.put(ep, [{"Clip ID": "EP01_H01", "Publication status": "Not ready"}], recut=True)
    assert cell("Publication status") == "Not ready"
    tracker.mark("EP01_H01", "Published", link="https://example.com")
    tracker.put(ep, [{"Clip ID": "EP01_H01", "Publication status": "Not ready"}], recut=True)
    tracker.put(ep, [dict(row, Topic="Energy")], "Clip list sent")
    assert (cell("Topic"), cell("Quality control status"), cell("Publication status")) == ("Energy", "Passed", "Published")


def test_letters_the_typeface_cannot_draw_are_caught():
    assert missing_letters("Dr. Zoë Müller-Nkosi, Université d’Abidjan (€ & £)") == ""
    assert missing_letters("Adéṣínà Ọlá Ɓala") == "Ɓ"
