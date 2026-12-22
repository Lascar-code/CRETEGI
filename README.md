# CRETEGI podcast production system

You give it a full podcast recording. It gives you finished LinkedIn videos with subtitles, a caption for each, an
editorial report, a quality report and an updated tracker. You decide twice: which clips to make, and whether the
finished clips are good.

Claude does the work on your laptop, where the recording is. You steer it from the Claude app on your iPad.

## Set up once

On the laptop:

1. Install the Claude desktop app from [claude.ai/download](https://claude.ai/download) and sign in with the account you
   use on the iPad. You need a paid Claude plan; Pro is enough to start.
2. Open Settings, then Claude Code, then Remote Control. Choose "Continue and start new sessions" and add the folder that
   holds your recording. Use a folder that is not inside OneDrive, iCloud Drive or Dropbox.
3. Keep the app open, the laptop plugged in, and sleep switched off while it works.

Then tell Claude, on the iPad:

> The laptop is connected. Set up the CRETEGI podcast system from github.com/Lascar-code/CRETEGI in that folder, and tell
> me what you need to install.

Claude checks the laptop, asks once before installing anything, and does the rest. Everything it adds is free. Allow about
10 GB of space, plus room for the recordings.

## For each episode

**Start**
> New episode: [file name]. The interviewer is [name]. The guest is [name, title, organisation]. Analyse the whole
> recording and show me the clip list. Do not cut anything yet.

**Choose**
> Produce H01, H03 and Q02. Leave out H04.

The app then asks you to confirm those clips. Nothing can be cut before you do.

**Approve**, after watching with sound
> H01 and Q02 are approved. In H03 the last sentence feels cut short; please fix it.

**Record**
> I posted H01 today: [link].

**Pick up again at any time**
> Where are we with episode 1? Carry on from there.

## What you get

Each episode has its own folder inside `episodes`:

| Folder | Contents |
|---|---|
| `A_original` | Your recording, locked against changes |
| `B_short_highlights` | Clips of 45 to 90 seconds, 4:5 |
| `C_complete_qa` | Full questions and answers, 16:9 |
| `D_subtitles` | A subtitle file for every clip |
| `E_editorial_report` | What was chosen, what was not, and why (Word) |
| `F_linkedin_content` | A caption for every clip |
| `G_quality_control` | Every check and its measured result (Word) |

Files are named by subject, for example `EP01_H03_what-green-industrialization-means.mp4`. `CRETEGI_tracker.xlsx` covers
all episodes; its gold columns are yours.

## Worth knowing

- **Claude cannot hear.** It reads every word and looks at still frames. It cannot judge tone or warmth, so watch each
  clip with sound before you post it.
- **Subtitles are already in the picture.** Do not add the subtitle file or LinkedIn's automatic captions as well, or they
  will appear twice. The files are there for your archive and for translation.
- **Posting is up to you.** Claude does not post to LinkedIn. LinkedIn takes videos of up to 10 minutes from the mobile app
  or a Page, and 15 minutes from a computer. Longer clips are flagged before they are made.
- **Privacy.** The recording stays on the laptop. The transcript text, still frames, and any clip shown to you in the app
  pass through Anthropic, as in any Claude conversation. This repository is public, so recordings, transcripts, clips and
  the tracker are kept out of it.

[How the system is designed, what was tested, and what Claude can and cannot do](docs/DESIGN.md)
