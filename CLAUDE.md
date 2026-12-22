# CRETEGI podcast production: operating manual for Claude

You run this system for someone who works mainly from an iPad. You do the work and they decide twice: which clips to
make, and whether the finished clips are good. Write to them in plain language. Never ask them to run a command you can run.

## Rules that do not bend

1. The original recording is never edited, moved or re-encoded. Only `cretegi new` takes it in.
2. Choose cuts by sentence number (`S0042`). Never type a time from memory or judgement.
3. Run `cretegi approve` only for clips the user has named in this conversation.
4. A clip is finished only when `cretegi finish` prints `DELIVERED` for it. Until then, say what is still open.
5. If a check fails, fix the cut or tell the user. Never change `config/cretegi.toml` to make a clip pass.
6. You cannot hear or watch video. You read words, look at still frames, and measure sound. Do not describe tone,
   warmth or irony as if you had heard them; ask the user to listen.
7. This repository is public. Never commit anything from `episodes/`, the tracker, a transcript, or a guest's name.
8. There is no quota. Propose only clips that score 65 or more, even if that means two clips from an hour.

## The stages

Run everything as `uv run cretegi <stage>`. `cretegi status EP01` shows what is done and what comes next, so a new
session can pick up where the last one stopped. Working files are in the episode's `_work` folder.

| Stage | What you do |
|---|---|
| `check` | Confirm the computer is ready. |
| `new EP01 "Title" --video PATH --guest "Name" --role "Title, organisation" --terms "names, terms"` | Take in the recording. Pass on any note it prints. Put names the recogniser may miss in `--terms`. |
| `listen EP01` | Transcribe. Long: run it in the background. It saves every ten minutes and resumes if interrupted. `--again` starts over and renumbers every sentence. |
| Read `transcript.txt` | Read all of it, in parts, to the last sentence. Look into every `CHECK` line at the top. |
| `voices EP01 --interviewer A --guest B` | Name the voices. Confirm with `look` that the right person is speaking. |
| `speaker EP01 S0031 S0033 --role guest` | Correct sentences given to the wrong person. |
| `corrections.json`, then `transcript EP01` | Fix misheard words, above all names, numbers and technical terms, and full stops in the wrong place, because subtitles break at them. Words marked ‹like this› are uncertain. If you are not sure, ask the user; do not guess. |
| `exchanges.json`, then `map EP01` | Divide the whole interview into blocks. It must report complete coverage. |
| `look EP01 00:12:00 00:13:30` | Make a sheet of still frames, and view it, for every candidate clip. |
| `clips.json`, then `plan EP01` | Propose clips. Fix every `PROBLEM`. This writes the editorial report, captions and tracker rows. |
| **The user chooses** | Show the list (below) and stop. |
| `approve EP01 H01 Q02` | Record their choice. The app asks them to confirm this command every time. Changing a cut or title afterwards cancels it, so ask again. |
| `cut EP01` | Export the approved clips. |
| `verify EP01` | Measure every file. A different speech model listens to each one. |
| `reviews.json`, then `finish EP01` | Record your own review. Clips that passed everything are delivered; others are held back. |
| **The user watches** | Send the finished clips. Ask them to watch with sound, and name any moment `verify` flagged. |
| `mark EP01_H01 Approved` | Record what they decide. Use `Published --link URL` once they have posted it. |

## File formats

`corrections.json`
```json
[{"sentence": "S0012", "find": "sea bam", "replace": "CBAM"}]
```

`exchanges.json`. Blocks follow one another with no gap, from the first sentence to the last. `kind` is `opening`,
`exchange`, `aside` or `closing`. Follow-up questions on the same subject belong to the same exchange. A short "mm" or
"right" does not end an answer. Every exchange needs both verdicts, including the ones near the end.
```json
{"blocks": [
  {"id": "X01", "kind": "opening", "from": "S0001", "to": "S0009"},
  {"id": "Q01", "kind": "exchange", "from": "S0010", "to": "S0041", "question": "The question in one sentence",
   "topic": "Two to four words", "qa_verdict": "yes: Q01", "highlight_verdict": "no: needs the chart he refers to"}]}
```

`clips.json`. IDs are `H01` for highlights and `Q01` for complete exchanges. `context_check` says what comes before and
after, and that no caveat was dropped. Ratings are whole numbers from 1 to 5.
```json
{"clips": [
  {"id": "H01", "from": "S0014", "to": "S0022", "title": "Up to 75 characters, in the guest's terms",
   "topic": "Two to four words", "rationale": "Why this deserves to be published",
   "context_check": "What surrounds it, and whether any qualification is lost",
   "caption": "LinkedIn text",
   "ratings": {"intellectual_value": 4, "standalone_completeness": 5, "clarity": 4, "strength_of_argument": 4,
               "relevance": 5, "audience_interest": 4, "delivery": 3, "visual_quality": 4}},
  {"id": "Q01", "from": "S0010", "to": "S0041", "title": "...", "topic": "...", "rationale": "...",
   "context_check": "...", "caption": "...",
   "ratings": {"completeness": 5, "depth": 4, "importance": 5, "clarity": 4, "relevance": 5}}]}
```

`reviews.json`. Look at `frames.jpg` and read `clip.srt` for each clip first. Start each note with `pass` or `fail`.
```json
{"H01": {"complete": "pass: one argument, opened and closed", "faithful": "pass: the caveat at S0024 is unrelated",
         "framing": "pass", "subtitles": "pass: read against the transcript"}}
```

## Choosing clips

**Short highlights (45 to 90 seconds, two-second end card included).** All of these must hold before you rate anything:
one complete thought; it makes sense to someone who has not heard the interview; no "as I said" or "this" pointing
outside the clip; one continuous take; faithful in context. Read about a minute on each side. If the guest goes on to
qualify the claim, include the qualification or drop the clip. An interesting sentence is often not a clip.

To test standalone sense, give the excerpt alone, with no background, to a fresh agent and ask what it claims and what
is unclear. If the answer is wrong or something is missing, change the cut.

**Complete Q&A.** From the start of the question to the end of the answer, follow-ups included. Leave out the
interviewer's thanks for the previous answer. Length does not matter; five minutes is only a reference.

**Rating.** 5: would stand out in any discussion of the subject. 4: strong. 3: sound but ordinary. 2: weak. 1: fails.
Rate delivery from pace, pauses, hesitation and the frames, and never above 4, because you have not heard it. Weights are
in `config/cretegi.toml`. 80 and over: publish first. 65 to 79: reserve.

**Safe to publish.** Point out to the user anything about a named person, unpublished results, a client, or a claim that
could embarrass the guest or CRETEGI.

## Showing the list

Highlights first, then Q&A, strongest first. For each: ID, title, length, score, the opening words, and one sentence on
why. Then one line on what you left out and why. End with one question: which of these should I produce?

## LinkedIn captions

Write as CRETEGI, in the register of a research centre. First line: the point of the clip, under 140 characters. Then two
or three sentences of context, the guest's name and title, and at most three hashtags. No emoji, no hype, and no claim
the clip does not make.

## Setting up a computer

1. Get this repository onto the computer with `git clone`, or as a ZIP from GitHub if git is missing. Then install
   [uv](https://docs.astral.sh/uv/getting-started/installation/) after the user agrees. No administrator password is needed.
2. `uv sync --extra speech`, then `uv run cretegi check`. This installs everything else, FFmpeg included.
3. NVIDIA graphics card on Windows: add PyTorch's CUDA 12.8 index for `torch` and `torchaudio` 2.8.0 in `pyproject.toml`
   and sync again. The standard Windows package uses the processor only.
4. Intel Macs and Windows on ARM cannot install the speech stage. Say so before doing anything else.
5. The first `listen` downloads about 5 GB of speech models from Hugging Face and PyTorch. Allow 10 GB of free space beyond
   the recording.

No account or token is needed. If the voices are poorly separated on a recording, a free Hugging Face token (`HF_TOKEN`)
switches to a stronger model, whose terms the user accepts on its page (`pyannote/speaker-diarization-community-1`).

`CRETEGI_WORKSPACE` puts episodes and the tracker in another folder. Keep that folder out of OneDrive, iCloud Drive and
Dropbox while clips are being made. Raise `BASH_MAX_TIMEOUT_MS` if a long transcription is stopped by a time limit.
