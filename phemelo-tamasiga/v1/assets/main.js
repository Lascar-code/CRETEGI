/* Behaviour for the page. No dependencies, no build step.

   All content lives in index.html and is readable without this file. What follows only
   adds to it, and everything it needs (counts, dates, citations) is read from the markup. */
(() => {
  "use strict";

  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const make = (tag, props = {}, ...kids) => {
    const el = Object.assign(document.createElement(tag), props);
    el.append(...kids);
    return el;
  };
  const svg = (tag, attrs = {}, ...kids) => {
    const el = document.createElementNS("http://www.w3.org/2000/svg", tag);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
    el.append(...kids);
    return el;
  };
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  const smoothly = () => (calm.matches ? "auto" : "smooth");

  /* One scroll loop for the whole page. */
  const watchers = [];
  let queued = false;
  const run = () => { queued = false; watchers.forEach((fn) => fn()); };
  const queue = () => { if (!queued) { queued = true; requestAnimationFrame(run); } };
  addEventListener("scroll", queue, { passive: true });
  addEventListener("resize", queue);
  addEventListener("load", queue);

  /* --- Header: the line reaches each word as its section begins ---------------- */
  {
    const bar = $("#bar");
    const links = $$("#nav a");
    const sections = links.map((a) => $(a.hash));
    const tones = $$("main > section, .foot");

    watchers.push(() => {
      const y = scrollY;
      const edge = bar.offsetHeight;
      const end = document.documentElement.scrollHeight - innerHeight;
      const wide = links[0].offsetWidth > 0;

      const stops = [[0, 0]];
      if (wide) {
        links.forEach((a, i) => {
          const r = a.getBoundingClientRect();
          const at = Math.min(end - 1, sections[i].getBoundingClientRect().top + y - edge - 24);
          stops.push([Math.max(at, stops.at(-1)[0] + 1), (r.left + r.width) / innerWidth]);
        });
      }
      stops.push([Math.max(end, stops.at(-1)[0] + 1), 1]);
      const k = Math.max(1, stops.findIndex(([at]) => at >= y));
      const [a, b] = [stops[k - 1], stops[k]];
      bar.style.setProperty("--at", (a[1] + (b[1] - a[1]) * clamp((y - a[0]) / (b[0] - a[0]))).toFixed(4));

      let here = -1;
      sections.forEach((s, i) => { if (s.getBoundingClientRect().top <= innerHeight * 0.4) here = i; });
      links.forEach((l, i) => (i === here ? l.setAttribute("aria-current", "true") : l.removeAttribute("aria-current")));

      bar.classList.toggle("is-past", y > innerHeight * 0.55);
      const under = tones.find((s) => { const r = s.getBoundingClientRect(); return r.top <= edge / 2 && r.bottom > edge / 2; });
      bar.dataset.over = under?.classList.contains("night") ? "ink" : under?.id === "policy" ? "manila" : "paper";
    });

    const menu = $("#menu");
    $("#menu-open").addEventListener("click", () => menu.showModal());
    $(".menu-close").addEventListener("click", () => menu.close());
    menu.addEventListener("click", (e) => { if (e.target.closest("a")) menu.close(); });
    matchMedia("(min-width: 901px)").addEventListener("change", (e) => { if (e.matches) menu.close(); });
  }

  /* --- About: margin notes, wired to the words they explain --------------------- */
  {
    const essay = $(".essay");
    const wide = matchMedia("(min-width: 1120px)");
    const wire = svg("svg", { class: "wire", "aria-hidden": "true" }, svg("path", { pathLength: 1 }));
    essay.append(wire);

    const trace = (ref, note) => {
      const base = essay.getBoundingClientRect();
      const line = [...ref.getClientRects()].at(-1);
      const n = note.getBoundingClientRect();
      const x0 = line.left - base.left, x1 = line.right - base.left, y0 = line.bottom - base.top - 1;
      const x3 = n.left - base.left - 14, y3 = n.top - base.top + 11;
      const x2 = Math.max(base.width + 22, x1 + 8);
      wire.firstChild.setAttribute("d", `M${x0} ${y0}H${x2}V${y3}H${x3}`);
      requestAnimationFrame(() => wire.classList.add("on"));
      note.classList.add("is-lit");
    };

    $$(".ref", essay).forEach((ref) => {
      const note = $(ref.hash);
      const on = () => { if (wide.matches) trace(ref, note); };
      const off = () => { wire.classList.remove("on"); note.classList.remove("is-lit"); };
      ref.addEventListener("pointerenter", on);
      ref.addEventListener("pointerleave", off);
      ref.addEventListener("focus", on);
      ref.addEventListener("blur", off);
      ref.setAttribute("aria-expanded", "false");
      ref.addEventListener("click", (e) => {
        e.preventDefault();
        if (wide.matches) return;
        const open = note.classList.toggle("is-open");
        ref.setAttribute("aria-expanded", open);
      });
    });
  }

  /* --- Research: the lines redraw themselves for each question ------------------- */
  const { Plate } = window.LineFigures;
  {
    const plate = $("#plate");
    const steps = $$(".step");
    const names = ["ruled", ...steps.map((s) => s.dataset.figure)];
    const caption = $("figcaption", plate);
    const view = new Plate($("canvas", plate));
    let shown = -1, target = 0, turn = 0, busy = false;

    const paint = () => {
      const i = Math.min(names.length - 1, Math.floor(shown));
      view.draw(names[i], names[Math.min(names.length - 1, i + 1)], shown - i, { turn });
      const k = Math.round(shown);
      caption.style.opacity = k ? clamp(1 - Math.abs(shown - k) * 3.2) : 0;
      if (k && caption.textContent !== steps[k - 1].dataset.caption) caption.textContent = steps[k - 1].dataset.caption;
    };
    const settle = () => {
      const d = target - shown;
      busy = Math.abs(d) > 0.0015;
      shown = busy ? shown + d * 0.13 : target;
      paint();
      if (busy) requestAnimationFrame(settle);
    };
    const measure = () => {
      const r = plate.getBoundingClientRect();
      if (r.bottom < -40 || r.top > innerHeight + 40) return;
      const stacked = r.width > innerWidth * 0.8;
      const [from, over] = stacked ? [1.02, 0.42] : [0.98, 0.74];
      const sum = steps.reduce((p, s) => p + clamp((innerHeight * from - s.getBoundingClientRect().top) / (innerHeight * over)), 0);
      target = calm.matches ? Math.round(sum) : sum;
      turn = calm.matches ? 0 : (scrollY - plate.offsetTop) * 0.00022;
      if (shown < 0 || calm.matches) shown = target;
      if (!busy) settle();
    };
    watchers.push(measure);
    new ResizeObserver(() => { view.resize(); if (shown >= 0) paint(); }).observe(plate);
  }

  /* --- Contact: every line arrives at the address --------------------------------- */
  {
    const canvas = $("#arrive");
    const contact = $("#contact");
    const mail = $(".mail-to");
    const view = new Plate(canvas, { fit: "fill" });
    let seen = -1;
    const place = () => {
      const top = contact.getBoundingClientRect().top;
      const r = mail.getBoundingClientRect();
      const beside = innerWidth > 900;
      const y0 = beside ? 0 : $(".mail .lead").getBoundingClientRect().bottom - top + 30;
      const y1 = beside ? r.bottom - top : r.top - top;
      canvas.style.top = y0 + "px";
      canvas.style.height = Math.max(120, y1 - y0) + "px";
      view.resize();
      view.canvas.dataset.reach = beside ? "near" : "far";
      seen = -1;
    };
    const paint = () => {
      const r = canvas.getBoundingClientRect();
      if (r.bottom < 0 || r.top > innerHeight) return;
      const t = calm.matches ? 1 : clamp((innerHeight - r.top) / Math.min(innerHeight * 0.95, r.height + innerHeight * 0.2));
      if (Math.abs(t - seen) < 0.002) return;
      seen = t;
      view.draw("level", innerWidth > 900 ? "arrive" : "arriveFar", t, { alpha: 0.72 });
    };
    new ResizeObserver(() => { place(); paint(); }).observe(contact);
    document.fonts?.ready.then(() => { place(); paint(); });
    watchers.push(paint);
  }

  /* --- Publications ------------------------------------------------------------------ */
  const works = $$(".layer").flatMap((layer) =>
    $$(".work", layer).map((el) => {
      const link = $(".work-title a", el);
      const sub = $(".work-title .sub", el)?.textContent ?? "";
      const full = $(".work-title", el).textContent.replace(/\s+/g, " ").trim();
      return {
        el, layer, sub, full,
        title: full.slice(0, full.length - sub.length).replace(/[:\s]+$/, ""),
        year: layer.dataset.year,
        field: el.dataset.field,
        kind: el.dataset.kind,
        by: $(".work-by", el).textContent.trim(),
        where: $(".work-in", el).textContent.trim(),
        journal: $(".work-in cite", el)?.textContent ?? "",
        url: link?.href ?? ""
      };
    })
  );

  const plain = (s) => s.replace(/[’‘]/g, "'").replace(/[“”]/g, '"');
  const cite = (w) => {
    const year = w.kind === "review" ? "in review" : w.year;
    const where = w.kind === "review" ? "Manuscript " + w.where.toLowerCase().replace(w.journal.toLowerCase(), w.journal) : w.where.replace(/^Chapter in/, "In");
    return plain(`${w.by.replace(/\.$/, ".")} (${year}). ${w.full.replace(/[.?]$/, (m) => (m === "?" ? "?" : ""))}${/\?$/.test(w.full) ? "" : "."} ${where}.${w.url ? " " + w.url : ""}`);
  };
  const bibtex = (w) => {
    const tex = (s) => plain(s).replace(/&/g, "\\&");
    const people = /,\s*[A-Z]\./.test(w.by)
      ? [...w.by.matchAll(/([\p{L}' -]+),\s*((?:\p{Lu}\.[ -]?)+)/gu)].map((m) => `${m[1].replace(/^[\s&]+/, "").trim()}, ${m[2].trim()}`)
      : w.by.split(/,\s*|\s+and\s+/);
    if (/et al/.test(w.by)) people.push("others");
    const type = { article: "article", chapter: "incollection", paper: "techreport", review: "unpublished" }[w.kind];
    const first = (people[0].split(",")[0] || "work").toLowerCase().replace(/[^a-z]/g, "");
    const word = w.title.toLowerCase().split(/\W+/).find((x) => x.length > 3 && !["from", "with", "this", "that"].includes(x)) || "work";
    const rows = [["author", people.map(tex).join(" and ")], ["title", `{${tex(w.full)}}`]];
    if (w.kind === "article") rows.push(["journal", tex(w.journal)]);
    if (w.kind === "chapter") rows.push(["booktitle", tex(w.journal)]);
    if (w.kind === "paper") rows.push(["institution", tex(w.where.replace(/^Working paper[^,]*,\s*/, ""))]);
    if (w.kind === "review") rows.push(["note", tex(w.where)]);
    else rows.push(["year", w.year]);
    if (w.url.includes("doi.org/")) rows.push(["doi", w.url.split("doi.org/")[1]]);
    return `@${type}{${first}${w.kind === "review" ? "inreview" : w.year}${word},\n${rows.map(([k, v]) => `  ${k} = {${v}}`).join(",\n")}\n}`;
  };

  /* Actions under each title */
  for (const w of works) {
    const acts = make("div", { className: "work-acts" });
    if (w.url) acts.append(make("a", { className: "act", href: w.url, textContent: "Read" }));
    else if (w.kind !== "review") acts.append(make("a", { className: "act", href: "https://scholar.google.com/scholar?q=" + encodeURIComponent(`"${plain(w.title)}" Tamasiga`), textContent: "Find on Google Scholar" }));
    const c = make("button", { className: "act", type: "button", textContent: "Copy citation" });
    const b = make("button", { className: "act", type: "button", textContent: "Copy BibTeX" });
    c.addEventListener("click", () => copy(cite(w), "Citation copied"));
    b.addEventListener("click", () => copy(bibtex(w), "BibTeX entry copied"));
    acts.append(c, b);
    for (const a of acts.children) a.append(make("span", { className: "sr", textContent: `: ${w.title}` }));
    w.el.append(acts);
    /* long titles step down a little so the scale stays even */
    if (w.title.length > 62) w.el.style.setProperty("--fit", w.title.length > 95 ? 0.72 : 0.84);
  }

  /* The sentence under the heading counts for itself */
  {
    const small = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
    const tens = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];
    const say = (n) => (n < 20 ? small[n] : n < 100 ? tens[Math.floor(n / 10)] + (n % 10 ? "-" + small[n % 10] : "") : String(n));
    const n = (k) => works.filter((w) => w.kind === k).length;
    const s = (k, one, many) => `${say(n(k))} ${n(k) === 1 ? one : many}`;
    const text = `${s("article", "journal article", "journal articles")}, ${s("chapter", "book chapter", "book chapters")} and ${s("paper", "working paper", "working papers")}${n("review") ? `, with ${say(n("review"))} more under review` : ""}.`;
    $("#tally").textContent = text[0].toUpperCase() + text.slice(1);
    $$("[data-count=works]").forEach((el) => (el.textContent = `${works.length} works`));
    $$("[data-count=briefs]").forEach((el) => (el.textContent = `${$$(".sheet").length} briefs`));
  }

  /* Fields are told apart by hatching, as rock types are on a geological log. */
  const HATCH = {
    energy: () => [svg("path", { d: "M0 1H6M0 4H6", stroke: "currentColor", "stroke-width": 1.55 })],
    trade: () => [svg("path", { d: "M-1.5 1.5L1.5 -1.5M0 6L6 0M4.5 7.5L7.5 4.5", stroke: "currentColor", "stroke-width": 0.95 })],
    food: () => [svg("circle", { cx: 1.5, cy: 1.5, r: 0.95, fill: "currentColor" }), svg("circle", { cx: 4.5, cy: 4.5, r: 0.95, fill: "currentColor" })]
  };
  const patterns = (id) => svg("defs", {}, ...Object.entries(HATCH).map(([k, draw]) =>
    svg("pattern", { id: `${id}-${k}`, width: 6, height: 6, patternUnits: "userSpaceOnUse" }, ...draw())));

  const LABEL = { all: "All", energy: "Energy and climate", trade: "Trade and value chains", food: "Food systems and health", review: "In review" };
  const state = { show: "all", find: "", deep: false };
  const SURFACE = 3;                      /* layers shown before "Show earlier works" */
  const layers = $$(".layer");
  const deeper = make("button", { className: "act deeper", type: "button" });
  const none = $("#none");
  const fold = (s) => plain(s).normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  works.forEach((w) => (w.text = fold([w.full, w.by, w.where, w.year].join(" "))));

  const matches = (w) => (state.show === "all" || (state.show === "review" ? w.kind === "review" : w.field === state.show))
    && fold(state.find).split(/\s+/).every((t) => w.text.includes(t));

  const refresh = () => {
    const narrowed = state.show !== "all" || state.find.trim() !== "";
    const hits = works.filter(matches);
    works.forEach((w) => {
      const hit = matches(w);
      w.el.hidden = !hit;
      w.band?.classList.toggle("is-out", !hit);
    });
    layers.forEach((l, i) => (l.hidden = !works.some((w) => w.layer === l && !w.el.hidden) || (!narrowed && !state.deep && i >= SURFACE)));
    const under = works.filter((w) => layers.indexOf(w.layer) >= SURFACE).length;
    deeper.hidden = narrowed || state.deep || !under;
    deeper.textContent = `Show ${under} earlier works`;
    none.hidden = hits.length > 0;
    none.textContent = hits.length ? "" : `Nothing here matches “${state.find.trim()}”. Try a co-author’s surname, a journal or a single word from the title.`;
    $$(".field").forEach((b) => b.setAttribute("aria-pressed", b.dataset.show === state.show));
    queue();
  };

  {
    const box = $("#fields");
    for (const [key, label] of Object.entries(LABEL)) {
      const n = works.filter((w) => key === "all" || (key === "review" ? w.kind === "review" : w.field === key)).length;
      if (!n) continue;
      const b = make("button", { className: "field", type: "button" });
      b.dataset.show = key;
      if (key !== "all") {
        const loose = key === "review";
        b.append(svg("svg", { viewBox: "0 0 26 16", "aria-hidden": "true" }, ...(loose ? [] : [patterns("sw-" + key)]),
          svg("rect", { x: 0.5, y: 0.5, width: 25, height: 15, fill: loose ? "none" : `url(#sw-${key}-${key})`, stroke: "currentColor", ...(loose ? { "stroke-dasharray": "2.5 2.5" } : {}) })));
      }
      b.append(make("span", { className: "field-name", textContent: label }), make("small", { textContent: n }));
      b.addEventListener("click", () => { state.show = state.show === key ? "all" : key; refresh(); });
      box.append(b);
    }
    $("#index-tools").hidden = false;
    let wait;
    $("#find").addEventListener("input", (e) => {
      clearTimeout(wait);
      wait = setTimeout(() => { state.find = e.target.value; refresh(); }, 90);
    });
    $("#layers").append(deeper);
    deeper.addEventListener("click", () => {
      state.deep = true;
      refresh();
      layers[SURFACE].querySelector("a, button")?.focus({ preventScroll: true });
    });
  }

  const goTo = (w, focus = true) => {
    if (!matches(w)) { state.show = "all"; state.find = ""; $("#find").value = ""; }
    if (layers.indexOf(w.layer) >= SURFACE) state.deep = true;
    refresh();
    w.el.scrollIntoView({ block: "center", behavior: smoothly() });
    w.el.classList.remove("is-found");
    void w.el.offsetWidth;
    w.el.classList.add("is-found");
    if (focus) $("a, button", w.el)?.focus({ preventScroll: true });
  };
  document.addEventListener("click", (e) => {
    const a = e.target.closest('a[href^="#"]');
    const w = a && works.find((x) => "#" + x.el.id === a.getAttribute("href"));
    if (w) { e.preventDefault(); history.replaceState(null, "", a.hash); goTo(w); }
  });

  /* The core sample: every work is one band, newest at the surface. */
  {
    const core = $("#core");
    const tip = make("div", { className: "core-tip" });
    let bands = [], marker, across = false;

    /* a repeatable wobble, so the layers look laid down rather than ruled */
    const noise = (n) => { const s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s) - 0.5; };
    const seam = (at, length, k, amp) => {
      const pts = [];
      for (let j = 0; j <= 6; j++) pts.push([length * j / 6, at + noise(k * 7 + j) * amp]);
      return pts;
    };
    const curve = (pts) => pts.slice(1).map((p, i) => {
      const a = pts[i], m = (a[0] + p[0]) / 2;
      return across ? `C${a[1]} ${m} ${p[1]} ${m} ${p[1]} ${p[0]}` : `C${m} ${a[1]} ${m} ${p[1]} ${p[0]} ${p[1]}`;
    }).join("");
    const pt = (p) => (across ? `${p[1]} ${p[0]}` : `${p[0]} ${p[1]}`);

    const draw = () => {
      const W = core.clientWidth, H = core.clientHeight;
      if (!W || !H) return;
      across = W > H * 1.4;
      const long = across ? W : H;
      const x0 = across ? 0 : 13;
      const wide = across ? H - 22 : Math.min(W - x0 - 66, 132);
      const n = works.length;
      const weight = works.map((_, i) => 1 - (across ? 0 : 0.56) * (i / (n - 1)));
      const unit = (long - 4) / weight.reduce((a, b) => a + b, 0);
      const root = svg("svg", { viewBox: `0 0 ${W} ${H}` }, patterns("core"));
      const group = svg("g", across ? {} : { transform: `translate(${x0} 0)` });
      let y = 2;
      bands = works.map((w, i) => {
        const h = weight[i] * unit;
        const amp = across ? 1.6 : Math.min(3.4, h * 0.2);
        const top = seam(y + (i ? 1 : 0), wide, i, i ? amp : 0);
        const end = seam(y + h - 1, wide, i + 1, i < n - 1 ? amp : 0).reverse();
        const d = `M${pt(top[0])}${curve(top)}L${pt(end[0])}${curve(end)}Z`;
        const loose = w.kind === "review";
        const g = svg("g", { class: "band" },
          svg("path", { d, fill: loose ? "transparent" : `url(#core-${w.field})`, stroke: "currentColor", "stroke-width": loose ? 1 : 0.9, ...(loose ? { "stroke-dasharray": "3 3" } : {}) }));
        group.append(g);
        w.band = g;
        const b = { w, g, y, h };
        y += h;
        return b;
      });
      root.append(group);

      if (!across) {
        /* year labels, nudged apart where thin layers crowd them */
        const labels = layers.map((l) => ({ text: l.dataset.year, at: bands.find((b) => b.w.layer === l).y }));
        labels.forEach((l, i) => (l.y = Math.max(l.at + 11, i ? labels[i - 1].y + 16 : 0)));
        for (let i = labels.length - 1, lim = H - 1; i >= 0; i--, lim -= 16) labels[i].y = Math.min(labels[i].y, lim);
        const x = x0 + wide;
        for (const l of labels) {
          root.append(svg("path", { class: "tick", fill: "none", d: `M${x + 4} ${l.at + 1}H${x + 8}L${x + 14} ${l.y - 4.5}H${x + 18}` }),
            svg("text", { x: x + 22, y: l.y }, l.text));
        }
        marker = svg("rect", { class: "span", x: 0, width: 2, y: 0, height: 0 });
        root.append(marker);
      } else {
        marker = null;
        root.append(svg("text", { x: 0, y: H - 2 }, "Newest"), svg("text", { x: W, y: H - 2, "text-anchor": "end" }, works.at(-1).year));
      }
      core.replaceChildren(root, tip);
      core.dataset.across = across;
      refresh();
    };

    const at = (e) => {
      const r = core.getBoundingClientRect();
      const p = across ? e.clientX - r.left : e.clientY - r.top;
      return bands.find((b) => p >= b.y && p < b.y + b.h) || (p < 2 ? bands[0] : bands.at(-1));
    };
    let up = null;
    const lift = (b) => {
      if (up === b) return;
      up?.g.classList.remove("is-up");
      up = b;
      b?.g.classList.add("is-up");
      tip.classList.toggle("on", !!b);
      if (!b) return;
      tip.replaceChildren(b.w.title, make("span", { textContent: `${b.w.year}, ${LABEL[b.w.field].toLowerCase()}` }));
      if (!across) tip.style.top = clamp(b.y + b.h / 2, 46, core.clientHeight - 46) + "px";
    };
    let pressed = false;
    core.addEventListener("pointermove", (e) => { if (e.pointerType === "mouse" || pressed) lift(at(e)); });
    core.addEventListener("pointerdown", (e) => { pressed = true; lift(at(e)); });
    core.addEventListener("pointerleave", () => { pressed = false; lift(null); });
    core.addEventListener("pointercancel", () => { pressed = false; lift(null); });
    core.addEventListener("click", (e) => { const b = at(e); pressed = false; goTo(b.w, false); setTimeout(() => lift(null), 900); });

    for (const w of works) {
      w.el.addEventListener("pointerenter", () => w.band?.classList.add("is-up"));
      w.el.addEventListener("pointerleave", () => w.band?.classList.remove("is-up"));
      w.el.addEventListener("focusin", () => w.band?.classList.add("is-up"));
      w.el.addEventListener("focusout", () => w.band?.classList.remove("is-up"));
    }

    /* A thin mark beside the core shows how deep you have read. */
    watchers.push(() => {
      if (!marker) return;
      let a = Infinity, z = -Infinity;
      for (const b of bands) {
        if (b.w.el.hidden || b.w.layer.hidden) continue;
        const r = b.w.el.getBoundingClientRect();
        if (r.bottom < 140 || r.top > innerHeight - 60) continue;
        a = Math.min(a, b.y);
        z = Math.max(z, b.y + b.h);
      }
      marker.setAttribute("y", z > a ? a : 0);
      marker.setAttribute("height", z > a ? z - a : 0);
    });

    let timer;
    new ResizeObserver(() => { clearTimeout(timer); timer = setTimeout(draw, 60); }).observe(core);
    draw();
  }
  refresh();

  /* --- Policy: a drawer of files, the front ones nearer --------------------------------- */
  {
    const sheets = $$(".sheet");
    sheets.forEach((s, i) => s.style.setProperty("--p", (sheets.length > 1 ? i / (sheets.length - 1) : 1).toFixed(3)));
  }

  /* --- Career: lines drawn to scale ------------------------------------------------------- */
  {
    const chart = $("#chart");
    const FIRST = 2006, YEARS = 24;
    const d = new Date();
    const today = d.getFullYear() + (d.getMonth() + d.getDate() / 31) / 12;
    const read = (s, end) => {
      if (s === "now") return today;
      const [y, m] = s.split("-").map(Number);
      return m ? y + (end ? m : m - 1) / 12 : null;
    };
    chart.style.setProperty("--first", FIRST);
    chart.style.setProperty("--years", YEARS);
    chart.style.setProperty("--now", today.toFixed(3));

    for (const post of $$(".post", chart)) {
      const { from: f, to: t } = post.dataset;
      let from = read(f), to = read(t, true);
      if (from === null) {                         /* only the year is known */
        from = f === t ? +f : +f + 0.5;
        to = f === t ? +t + 1 : +t + 0.5;
        post.classList.add("is-loose");
      }
      if (t === "now" || (from <= today && to > today)) post.classList.add("is-now");
      const edge = Math.min(to, today);
      const start = (from - FIRST) / YEARS < 0.42;
      post.classList.add(start ? "from-start" : "from-end");
      if (!start && (edge - FIRST) / YEARS < 0.7) post.classList.add("has-room-after");
      const more = $(".post-more", post);
      if (more) {                                  /* small screens: details on request */
        const b = make("button", { className: "post-toggle", type: "button" }, make("span", { textContent: "Details" }), make("span", { className: "sr", textContent: ` of the post ${$("h3", post).textContent}` }));
        b.setAttribute("aria-expanded", "false");
        b.addEventListener("click", () => {
          const open = post.classList.toggle("is-open");
          b.setAttribute("aria-expanded", open);
          b.firstChild.textContent = open ? "Less" : "Details";
        });
        more.before(b);
      }
      const line = make("span", { className: "span" });
      if (to > today + 0.05) line.append(Object.assign(make("i"), { style: `width:${((to - today) / (to - from)) * 100}%` }));
      line.setAttribute("aria-hidden", "true");
      for (const [k, v] of Object.entries({ from, to, edge })) post.style.setProperty("--" + k, v.toFixed(3));
      post.append(line);
    }

    const axis = make("div", { className: "axis" });
    axis.setAttribute("aria-hidden", "true");
    for (const y of [2006, 2010, 2014, 2018, 2022]) {
      const s = make("span", { textContent: y });
      s.style.setProperty("--y", y);
      axis.append(s);
    }
    const mark = make("span", { className: "today", textContent: "Today" });
    mark.style.setProperty("--y", today.toFixed(3));
    axis.append(mark);
    chart.prepend(axis);
    new ResizeObserver(() => axis.style.setProperty("--tall", chart.offsetHeight + "px")).observe(chart);

    if (!calm.matches) {
      const rows = $$(".post", chart);
      const eye = new IntersectionObserver((seen) => seen.forEach((e) => {
        if (!e.isIntersecting) return;
        e.target.style.setProperty("--drawn", 1);
        eye.unobserve(e.target);
      }), { rootMargin: "0px 0px -8% 0px" });
      rows.forEach((r) => { r.style.setProperty("--drawn", 0); eye.observe(r); });
    }
  }

  /* --- Copy, clock, print ------------------------------------------------------------------- */
  const toast = $("#toast");
  let toastTimer;
  const say = (msg) => {
    toast.textContent = msg;
    toast.classList.add("on");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove("on"), 2200);
  };
  async function copy(text, done) {
    try {
      await navigator.clipboard.writeText(text);
      say(done);
    } catch {
      const box = make("textarea", { value: text });
      box.style.cssText = "position:fixed;opacity:0";
      document.body.append(box);
      box.select();
      let ok = false;
      try { ok = document.execCommand("copy"); } catch { /* handled below */ }
      box.remove();
      say(ok ? done : "Copying is blocked here. Select the text and copy it by hand.");
    }
  }
  $$("[data-copy], [data-copy-from]").forEach((b) => b.addEventListener("click", () => {
    copy(plain(b.dataset.copy ?? $("#" + b.dataset.copyFrom).textContent.trim()), b.dataset.done);
  }));

  {
    const clock = $("#clock");
    const time = (zone) => new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: zone }).format(new Date());
    const tick = () => {
      const g = time("Africa/Gaborone"), b = time("Europe/Berlin");
      clock.textContent = g === b ? `It is ${g} in Gaborone and in Bonn.` : `It is ${g} in Gaborone and ${b} in Bonn.`;
    };
    try { tick(); setInterval(tick, 20000); } catch { /* keep the written cities */ }
    $("#year").textContent = new Date().getFullYear();
  }

  {
    const button = $("#print-cv");
    button.hidden = false;
    button.addEventListener("click", () => print());
    const kit = $(".kit");
    let before = null;
    addEventListener("beforeprint", () => {
      before = { open: kit.open, state: { ...state } };
      kit.open = true;
      Object.assign(state, { show: "all", find: "", deep: true });
      refresh();
    });
    addEventListener("afterprint", () => {
      if (!before) return;
      kit.open = before.open;
      Object.assign(state, before.state);
      before = null;
      refresh();
    });
  }

  queue();
  const landing = works.find((w) => "#" + w.el.id === location.hash);
  if (landing) goTo(landing, false);
})();
