# Version 2: the line

Personal website of Phemelo Tamasiga. Plain HTML, CSS and JavaScript: no framework, no build step, nothing to install.

The page opens in a power cut, with his photograph in half-light and 222 lines lying level behind him like wires. Holding the button brings the light back. As you scroll, the lines become Africa and Europe at night, then the ground under one real power line, from the Inga dam in the DR Congo to the coalfields of Mpumalanga. No line is ever drawn over the photograph. Each stop is one of his three research questions, with a small model to play with.

## Files

```
index.html               all content, as ordinary readable HTML
assets/
  style.css              design, responsive rules and the print version (the CV)
  journey.js             the opening, the flight and every camera position
  field.js               draws the lines on the graphics card (WebGL 2)
  models.js              the four playable models
  main.js                menu, publications, policy prints, career circuit, meter, copy buttons
  maps.js                terrain, night lights and route as data (generated)
  portrait-cutout.webp   the photograph without its background
  portrait.jpg           original photograph, offered as a download
  share.jpg              preview image when the link is shared
  fonts/                 Literata and Schibsted Grotesk, self-hosted (SIL Open Font License)
SOURCES.md               where every figure and data set comes from
```

## Edit

Everything visible is in `index.html`. Counts, wires, filters and citations are worked out from it.

**Add a publication.** Copy an `<li class="work">` block into the right year, newest year first, and change the text. `data-field` is `energy`, `trade` or `food`; `data-kind` is `article`, `chapter`, `paper` (working paper) or `review`. For a new year, copy a whole `<section class="year">`.

**Add a policy piece.** Copy an `<li class="print">` block to the front of the list. `data-ground` is the piece of land drawn on it: west, east, south and north in degrees.

**Add a post.** Copy an `<li class="post">` block. `data-from` and `data-to` take a month (`2023-11`), a year (`2019`) or `now`. `data-place` is the city, its longitude and its latitude. Add `data-side` if the post is held beside a main one.

**Change a caption on the journey.** Captions are the `<div class="cue">` blocks in Research. Each `data-cue` names a view in `VIEWS` at the top of `assets/journey.js`: which kilometre of the line, how high, looking where, day or night. Move a caption and its stop moves with it.

**Change an assumption in a model.** They are at the top of `assets/models.js` and written out on the page under "How this is worked out". Change both.

**Change the photograph.** Replace `assets/portrait-cutout.webp` (4:5, transparent background) and `assets/portrait.jpg` (the download). How dim it is during the power cut is set by `.dark .shot` in `assets/style.css`.

**Add profile links.** ORCID, Google Scholar and LinkedIn are waiting in comments in the Contact section.

**Change the address.** Replace `https://lascar-code.github.io/CRETEGI/phemelo-tamasiga/v2/` in the head of `index.html`.

## Good to know

- Without WebGL 2 the landscapes are left out; without JavaScript it is a plain, complete page; with reduced motion there is no flight and no power cut.
- Printing the page (or saving it as a PDF) gives a CV.
- No cookies, no tracking, no requests to other servers. One entry in the browser's session storage remembers that the power is already on.
