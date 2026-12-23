# Version 3: the conductor

Personal website of Phemelo Tamasiga. Plain HTML, CSS and JavaScript: no framework, no build step, nothing to install.

One copper cable runs through the page, with one strand for every paper and policy piece in the library. Copper strands are research, green ones are policy work, dark ones are under review. The cable passes behind his photograph and opens into a switchboard, where each strand connects two of his fields. In the career it becomes a trunk that every piece joins at its year. At the end it is cut in two, and copying his email address closes the gap. No strand is ever drawn over the photograph.

## Files

```
index.html               all content, as ordinary readable HTML
assets/
  style.css              design, responsive rules and the print version (the CV)
  site.js                where the strands go, switchboard, library, five front pages, menu
  cable.js               draws the strands on the graphics card (WebGL 2)
  models.js              the four small models
  phemelo.webp           the photograph without its background, and phemelo-800.webp for phones
  still-*.webp           pictures of the cable, for browsers without WebGL 2
  touch-icon.png         icon on a phone's home screen
  fonts/                 Roboto Serif and Commissioner, self-hosted (SIL Open Font License)
404.html                 page for broken addresses, for when this folder is a site of its own
favicon.svg              the mark: seven wires of a cable
share.jpg                preview image when the link is shared
SOURCES.md               where the figures, the map and the coding of the pieces come from
```

## Edit

Everything visible is in `index.html`. The strands, the numbers in the text, the switchboard, the search, the strand counts in the career and the drawing of the cut cable are worked out from the library when the page opens.

**Add a paper or a policy piece.** Copy an `<li class="w">` block into the right year, change the text, and set:

| Attribute | What it says | Values |
|---|---|---|
| `id` | a short name of its own | `w-` and the name |
| `data-y` | year | `2027`, or `progress` while under review |
| `data-k` | kind | `article`, `chapter`, `paper` (working paper), `review`, `policy` |
| `data-f`, `data-g` | main subject, and what it connects with. The same in both if it stays within one field | `just`, `finance`, `energy`, `minerals`, `climate`, `trade`, `food` |
| `data-m` | method | `review`, `policy`, `theory`, `econ`, `voices` |
| `data-p` | place | `za`, `bw`, `zm`, `ke`, `ng`, `af`, `dev`, `ww` |
| `data-cite` | full citation, for the copy button and the printed CV | text |

Leave out `data-i`. The small ball before the title is `tip c` (copper), `tip v` (green) or `tip r` (dark). For a new year, copy a whole `<li class="yr">`.

**When a paper under review is accepted.** Move its block to its year and change `data-y`, `data-k` and the ball.

**Change what is recommended.** "Five to start with", "Newest policy pieces" and the reading lists on the five front pages are chosen by hand. Each entry is a link to `#w-` and the name of a piece.

**Add a post.** Copy a `<div class="post">` block into the right year of the career. For a new year, copy an `<li class="year">` and set its `data-at`.

**Change a front page.** They are the five `<article class="front">` blocks near the end of `index.html`. Each has an address of its own, for example `#for-funders`.

**Change an assumption in a model.** They are at the top of `assets/models.js` and written out on the page under "How this is worked out". Change both.

**Change the photograph.** Replace `assets/phemelo.webp` (1200 by 1500 pixels, transparent background) and `assets/phemelo-800.webp` (800 by 1000).

**Change the colours.** They are at the top of `assets/style.css`. The copper itself is in `assets/cable.js`.

**Change the address.** Replace `https://lascar-code.github.io/CRETEGI/phemelo-tamasiga/v3/` in the head of `index.html`.

## Good to know

- Without WebGL 2 the page shows still pictures of the cable; without JavaScript it is a plain, complete page; with reduced motion the strands keep still.
- Printing the page (or saving it as a PDF) gives a CV. Each front page prints on one sheet.
- Light and dark follow the device.
- The back button returns to where the reader was, and closes an open front page.
- The email address is not written anywhere on the page. The button puts it together when it is pressed.
- No cookies, no tracking, no requests to other servers.
- It has been tried with 150 pieces. More strands make thinner wires, not a crowded picture.

## The switchboard

Pieces that make the same connection run as one cable from the contact of their main subject to the contact of what they connect with. The number in a contact is the number of its strands. Choosing a contact brings its cables forward, sends light through them to the contacts at the other end and shows there how many arrive. Choosing one of those narrows it to a single connection. A second choice, Escape or a touch beside the cables lets go.

How the cables look and move follows real copper (see `SOURCES.md`). In `assets/site.js`, part 3:

- `course` is the shape of a wire at rest. It leaves both contacts straight and bends no tighter than five times the thickness of its cable.
- `beam` and `step` are the movement: a slender elastic beam, solved so that it stays calm whether a screen shows 30 or 120 pictures a second. The numbers `2.05` to `3` are how often it swings in a second, `5.5` is how fast it comes to rest.
- `takeHold` and `pull` are the hand. A mouse pulls at once. A finger rests for a quarter of a second first, so that a swipe still scrolls the page.

## On phones and tablets

- The picture of the cable lies in the page and travels with it, reaches under the browser's own bars, and does not change when the address bar comes and goes.
- It is drawn with every point of the screen, up to three for each point of the layout. A slow device draws less finely while things move and at full sharpness as soon as they rest.
- Safari shows only 30 pictures a second in low power mode and inside frames. That counts as normal speed.
- When a phone takes the graphics away while another app is open, still pictures stand in until they are back.
- The colour behind the page follows the section, because phones show it under their own bars.
