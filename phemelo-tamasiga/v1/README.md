# Version 1: the engraving

Personal academic website. Plain HTML, CSS and JavaScript: no framework, no build step, nothing to install. GitHub Pages serves the files exactly as they are.

Its address once GitHub Pages is switched on: https://lascar-code.github.io/CRETEGI/phemelo-tamasiga/v1/

## Files

```
index.html                    all content, as ordinary readable HTML
favicon.svg
assets/
  style.css                   design, responsive rules and the print version (the CV)
  main.js                     menu, margin notes, publication index, career chart, copy buttons
  engraving.js                draws the portrait in lines
  figures.js                  the line figures in Research and Contact
  portrait-map.js             data the engraving is drawn from
  portrait-cutout.webp        the photograph that appears under the engraving
  portrait-engraved.webp      still version, for browsers that cannot run the engraving
  portrait.jpg                original photograph, offered as a download
  share.jpg                   preview image when the link is shared
  touch-icon.png
  fonts/                      Literata and Schibsted Grotesk, self-hosted (SIL Open Font License)
```

## Publish

This folder is a complete website. To make it the main site, copy everything in it to the root of a repository that GitHub Pages serves, and change the address as described below.

To look at it on your own computer, open `index.html`.

## Edit

Everything visible is in `index.html`. Counts, filters, citations, the core sample and the career lines are worked out from it, so there is nothing else to update.

**Add a publication.** Copy an `<li class="work">` block into the right year, newest year first, and change the text.

```html
<li class="work" id="short-name" data-field="energy" data-kind="article">
  <h4 class="work-title"><a href="https://doi.org/10.xxxx/xxxxx">Main title<span class="sr">: </span><span class="sub">Subtitle</span></a></h4>
  <p class="work-by"><b>Tamasiga, P.</b>, &amp; Coauthor, A.</p>
  <p class="work-in"><cite>Journal</cite></p>
</li>
```

- `data-field`: `energy`, `trade` or `food`
- `data-kind`: `article`, `chapter`, `paper` (working paper) or `review`
- For a new year, copy a whole `<section class="layer" data-year="2027">` block above the others.

**Add a policy brief.** Copy an `<li class="sheet">` block to the top of the list.

**Add a post.** Copy an `<li class="post">` block. `data-from` and `data-to` take a month (`2023-11`), a year (`2019`) or `now`; the line draws itself to length.

**Add profile links.** ORCID, Google Scholar and LinkedIn are waiting in comments in the Contact section.

**Change the address.** If the site moves to another repository or a custom domain, replace `https://lascar-code.github.io/CRETEGI/phemelo-tamasiga/v1/` in `index.html`.

**Change the portrait.** The engraving is made from the photograph by a one-off process, so a new photo needs five new files: `portrait-map.js`, `portrait-cutout.webp`, `portrait-engraved.webp`, `portrait.jpg` and `share.jpg`.

**Change colours or type.** All of them are at the top of `assets/style.css`.

## Good to know

- Printing the page, or saving it as a PDF, produces a CV.
- The site sets no cookies and loads nothing from other servers.
- It works without JavaScript, and calms itself for visitors who ask for reduced motion.
