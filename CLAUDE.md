# Making podcast clips

One script, `clips.py`, runs on the user's Windows laptop beside the video. Keep it that simple: no extra features, formats,
documents or services unless the user asks for them.

## What the user wants, and nothing more

- `1 Short highlights`: 45 to 90 seconds. The guest answering a question or discussing one issue. One complete thought that starts
  and ends naturally.
- `2 Complete questions and answers`: for each worthwhile question, from the moment the interviewer begins asking to the moment
  the guest finishes answering. No limit on length. Never shorten an answer.
- `Clip list.docx`: every clip with its start and end time and what it covers.
- `Report.docx`: brief. That the whole interview was reviewed, and how the clips were checked.

## Steps

1. Tools, once per computer, inside `_work` next to the video: `python -m venv _work\tools`, then with that Python
   `pip install faster-whisper==1.2.1 imageio-ffmpeg==0.8.2 pillow python-docx numpy`. The first `listen` downloads a 1.6 GB
   speech model into `_work\model`. Tell the user before downloading. If Windows reports a missing DLL, add `msvc-runtime` the
   same way. If memory runs out, `--model small.en` needs a third of it and is less accurate.
2. `clips.py listen VIDEO --terms "names, terms"` writes `_work\transcript.txt`. Run it in the background; it resumes if stopped.
3. Read the whole transcript, first sentence to last. Look into every `CHECK` line. List every question the interviewer asks.
4. Write `_work\clips.json`: `[{"id": "H01", "from": "S0014", "to": "S0022", "title": "...", "about": "..."}]`. `H` is a
   highlight, `Q` a complete exchange, numbered in the order of the interview. Choose by sentence number, never by typed time.
   To cut inside a long sentence, add `"starts_with": "a few words"` or `"ends_with": "a few words"`.
5. `clips.py look VIDEO 00:12:00 ...` makes `_work\frames_01.jpg` and so on, twelve frames to a sheet. Ask for all times at once.
   Look at the start, middle and end of every clip.
6. Write `_work\report.json`: `{"sections": [["Heading", "text or list"]], "questions": [["00:01:10", "Question", "Q01, H02"]]}`.
   Include every question, also those not used, with the reason.
7. `clips.py cut VIDEO` cuts, checks every file and writes both documents. `clips.py cut VIDEO H03` redoes one clip.

## Rules

- Many episodes open with a teaser made of later moments. Take clips from the interview itself, not from the teaser.
- Read a minute on each side of every clip. If the guest goes on to qualify the point, include that or drop the clip.
- A clip is finished when every check says it passed. If one fails, fix the cut or tell the user.
- You cannot hear or watch video. Say so plainly, and ask the user to watch each clip with sound.
- Never use made-up footage in place of the real recording, and never edit, move or rename the recording.
- This repository is public. Never commit a recording, transcript, clip, document or guest's name.
