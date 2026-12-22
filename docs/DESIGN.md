# Design

## The recommendation

Claude Code runs on the laptop, beside the recording, and is steered from the iPad. It uses two free programs: WhisperX
turns speech into timed words, and FFmpeg cuts and exports. The scripts in this repository join them up.

```
 iPad (Claude app)                  Laptop (Claude desktop app, left open)

 "Analyse this episode"   ------>   1  Take in the recording and lock the original
                                    2  Listen: every word, its time, and who said it    WhisperX
                                    3  Claude reads it all and maps every exchange
                                    4  Claude looks at frames, scores and proposes       FFmpeg
 You choose the clips     <------      Clip list
                          ------>   5  Cut, add subtitles, export MP4                    FFmpeg
                                    6  Measure every file and hold back failures
 You watch with sound     <------      Finished clips
 You post to LinkedIn
```

Claude makes the editorial decisions. Scripts do whatever needs precision. Measurements decide whether a file is finished.

## What Claude can and cannot do

"Requires external software" means a free program that Claude Code installs and runs for you.

| Question | Answer | How it works here |
|---|---|---|
| 1. Receive an MP4? | Requires external software | Claude Code works on the file where it is, through FFmpeg. Claude itself cannot open video. |
| 2. Watch and listen to a whole podcast? | **Not currently supported** | Claude models take [text and images](https://platform.claude.com/docs/en/models/overview), not sound or video. Every spoken word is read as text; the picture is sampled. |
| 3. Analyse the picture? | Supported directly, for still frames | FFmpeg takes the frames. Movement between them is not seen. |
| 4. Tell interviewer from guest? | Requires external software | Voice prints separate the voices. Claude works out who is who and checks it against frames. |
| 5. Understand the whole conversation? | Supported directly, for meaning. **Not currently supported**, for tone | Argument, context and follow-ups: yes. Irony, warmth and atmosphere: no. |
| 6. Judge what is said and how? | What: supported directly. How: **not currently supported** | Pace, pauses, loudness and faces give hints only, so delivery counts for 5% of the score. You are the judge of it. |
| 7. Precise timestamps? | Requires external software | WhisperX times each word. Claude picks sentences by number and a script looks up the time. |
| 8. Cut video? | Requires external software | FFmpeg, exact to the frame. |
| 9. Synchronised subtitles? | Requires external software | Built from the word times, then checked by a second speech model. |
| 10. Export MP4? | Requires external software | FFmpeg. |
| 11. Verify durations? | Requires external software | Measured on the exported file, never assumed. |

Online editors such as Descript offer some of this *through an integration*. See the comparison below.

## Which Claude product does what

| Product | Part it plays | Limit that matters |
|---|---|---|
| Claude app on the iPad | Your control panel | Cannot store or edit the footage |
| Claude Code on the laptop | Does all the work: files, programs, frames, exports | The laptop must be on and awake |
| [Remote Control](https://code.claude.com/docs/en/remote-control) | Links the two | Stops when the app is closed |
| Chat and Projects | Not needed | Built for documents and images, not video |
| Claude Code in the cloud | Built and tested this system | A temporary machine; footage would have to be uploaded |
| Connectors and MCP | Not used | Claude Code runs the programs directly, so a connector would only add cost or a part that can fail |

## Why this one

The closest alternative is an online editor that Claude controls through a connector, such as Descript.

| | This system | Online editor |
|---|---|---|
| Laptop | Mac with Apple chip, or Windows PC with Intel or AMD. Not Intel Macs or Windows on ARM. | Any |
| Works with Claude | Directly | Through a connector; finished files come back as web links |
| Accuracy | Strong open model, your glossary, Claude's corrections, then a second model as a check | Cannot be measured from outside |
| Picture quality | Cut from the original in one step | Depends on the plan |
| Speed | See the tests below | The whole recording has to be uploaded first |
| Cost beyond Claude | None | Roughly $16 to $35 a month; published prices differ |
| Installation | Claude does it after one approval | None |
| Automation | All but your two decisions and the posting | Partial |
| Reliability | Same steps and same checks every time | Depends on the service |

If your laptop turns out to be one of the two unsupported types, the online editor becomes the sensible route.

## What is automatic

| Your workflow | Who does it |
|---|---|
| 1. Provide the podcast | You: put the file in the folder |
| 2. Analyse the whole recording | Automatic. A script confirms that every sentence, to the last one, was read and placed. |
| 3. Identify and rank clips | Automatic |
| 4. Prepare the editing plan | Automatic, then **you choose the clips** |
| 5. Make the approved cuts | Automatic, in FFmpeg. Unapproved clips are refused. |
| 6. Generate subtitles | Automatic, from WhisperX |
| 7. Export the videos | Automatic, in FFmpeg |
| 8. Quality control | Automatic, then **you watch with sound** |
| 9. Organise the deliverables | Automatic |
| Post to LinkedIn | You |

Nothing here is irreversible: the original is locked, and a clip that is re-cut keeps its old version in `_work/replaced`.

## Formats

| | Short highlight | Complete Q&A |
|---|---|---|
| Shape | 4:5, 1080 x 1350 | 16:9, 1920 x 1080 |
| Picture | The whole frame, uncropped, on a quiet page with the title above and subtitles below | The whole frame, with a title for the first seven seconds |
| Reason | Fills more of a phone screen, and subtitles are about 18 points high there instead of 11 | Keeps both speakers large for longer viewing |

I found no measured evidence that 4:5 performs better on LinkedIn, only vendors' opinions. It was chosen for legibility.
LinkedIn accepts both shapes, MP4 files up to 5 GB, and 15 minutes from a computer or 10 from the mobile app or a Page
([LinkedIn Help](https://www.linkedin.com/help/linkedin/answer/a548372), read through search results because the site is
blocked where this was built).

**Identity.** IBM Plex Serif for titles and IBM Plex Sans for subtitles; deep green on warm white; the CRETEGI name in a
corner; two seconds at the end with the full name of the centre. No music, animation, zooms or transitions. Your logo and
colours go in `config/cretegi.toml`.

**Sound.** The original sound is kept: no noise removal and no internal cuts. The level is set to -16 LUFS, which is
[Apple's recommendation for podcasts](https://podcasters.apple.com/support/893-audio-requirements); LinkedIn publishes no
target. If one speaker is clearly quieter, that voice is lifted by up to 8 dB, and the amount is reported.

## Scoring

Ratings run from 1 to 5, weighted to a score out of 100. From 80: publish first. From 65: reserve. Below that a clip is not
proposed. A clip must first be a complete thought, make sense alone, be faithful in context, and fit the length.

| Short highlight | | Complete Q&A | |
|---|---|---|---|
| Intellectual value | 20 | Completeness of the exchange | 30 |
| Standalone completeness | 20 | Depth of the answer | 25 |
| Clarity | 15 | Importance of the question | 20 |
| Strength of argument | 15 | Clarity of explanation | 15 |
| Relevance | 10 | Relevance to CRETEGI's research | 10 |
| Audience interest | 10 | | |
| Delivery | 5 | | |
| Visual quality | 5 | | |

## Quality control

A clip reaches its folder only when every check has run and passed: format, length, length against plan, sound and picture
in step, full playback, loudness and peaks, clean start and end, black frames, subtitle layout, reading speed and typeface,
the same words heard by a second model, subtitle timing, and first and last words. Claude then reviews meaning, context,
framing and subtitle text, and records the result. A check that could not run counts as not passed.

## Cost

[Claude Pro](https://claude.com/pricing), $20 a month or $200 a year. The free plan does not include Claude Code. A long
episode may reach Pro's usage limit; work then resumes when the limit resets. Everything else is free. You do not need
Descript, Riverside, CapCut or Adobe for this.

## What was tested

Everything ran on a four-core Linux machine without a graphics card, on the same FFmpeg release your laptop will use. The
main test was a made-up 3.6-minute interview with computer voices and a known script, so results could be compared with the
truth.

| Test | Result |
|---|---|
| Words | All 605 recognised; the only differences were spellings such as "40" for "forty" |
| Who is speaking | Test interview: every word right. Five real conversations between two people: 99.5% of 3,521 words, leaving out moments when both talk at once |
| Timing of the first word in each turn | Typically 0.05 s from the truth, 0.11 s at worst |
| Transcription stopped halfway | Resumed from the last saved part, with the same result |
| Whole line, start to finish | Four clips cut, passed all 66 checks, and were delivered and tracked |
| Things it must refuse | A cut without approval, an answer cut short, a highlight that is too short, sentences left unread: all refused |
| A clip re-cut after its checks | Held back until checked again |
| Six deliberate faults: cut mid-word, too quiet, black flash, sound missing, damaged file, end cut off | All six refused; the undamaged clip passed |
| HDR, varying frame rate, interlaced, 4:3, upright phone, one voice per channel | Recognised and cut correctly; sound within 1 ms, picture on the right frame |
| An hour-long recording | All 10,268 words with the right person; a 3-minute answer cut from 58 minutes in passed every check |

**Speed there.** Transcription took about 70% of the recording's length, so roughly 45 minutes for an hour. Cutting took about
12 seconds a clip and checking 26. Expect a recent laptop to be in the same range.

**Not tested yet:** your own recording; how well it recognises real speech with your accents, names and terms; Mac and
Windows; and how LinkedIn's own compression treats the clips. The first episode will show these, and nothing is cut until you
have seen the clip list.
