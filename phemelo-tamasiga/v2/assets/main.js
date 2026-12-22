/* Behaviour for the reading parts of the page. No dependencies, no build step.

   All content lives in index.html and is readable without this file. What follows only adds
   to it, and everything it needs (counts, dates, places, citations) is read from the markup. */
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
  const mix = (a, b, t) => a + (b - a) * t;
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  const smoothly = () => (calm.matches ? "auto" : "smooth");

  /* One scroll loop for everything in this file. */
  const watchers = [];
  let queued = false;
  const run = () => { queued = false; watchers.forEach((fn) => fn()); };
  const queue = () => { if (!queued) { queued = true; requestAnimationFrame(run); } };
  addEventListener("scroll", queue, { passive: true });
  addEventListener("resize", queue);
  addEventListener("load", queue);

  /* --- Header: the line reaches each word as its section begins ---------------------------- */
  {
    const bar = $("#bar"), links = $$("#nav a"), sections = links.map((a) => $(a.hash));
    watchers.push(() => {
      const y = scrollY, edge = bar.offsetHeight, end = document.documentElement.scrollHeight - innerHeight;
      const stops = [[0, 0]];
      if (links[0].offsetWidth > 0) {
        links.forEach((a, i) => {
          const r = a.getBoundingClientRect(), at = Math.min(end - 1, sections[i].getBoundingClientRect().top + y - edge - 24);
          stops.push([Math.max(at, stops.at(-1)[0] + 1), r.right / innerWidth]);
        });
      }
      stops.push([Math.max(end, stops.at(-1)[0] + 1), 1]);
      const k = Math.max(1, stops.findIndex(([at]) => at >= y)), [a, b] = [stops[k - 1], stops[k]];
      bar.style.setProperty("--at", (a[1] + (b[1] - a[1]) * clamp((y - a[0]) / (b[0] - a[0]))).toFixed(4));
      let here = -1;
      sections.forEach((s, i) => { if (s.getBoundingClientRect().top <= innerHeight * 0.4) here = i; });
      links.forEach((l, i) => (i === here ? l.setAttribute("aria-current", "true") : l.removeAttribute("aria-current")));
      bar.classList.toggle("is-moving", y > 12);
      bar.classList.toggle("is-past", y > innerHeight * 0.55);
    });
    const menu = $("#menu");
    $("#menu-open").addEventListener("click", () => menu.showModal());
    $(".menu-close").addEventListener("click", () => menu.close());
    menu.addEventListener("click", (e) => { if (e.target.closest("a")) menu.close(); });
    matchMedia("(min-width: 901px)").addEventListener("change", (e) => { if (e.matches) menu.close(); });
  }

  /* --- About: a marked word opens its note in place --------------------------------------------- */
  $$(".essay .ref").forEach((ref) => {
    const note = $(ref.hash);
    ref.setAttribute("aria-expanded", "false");
    ref.addEventListener("click", (e) => {
      e.preventDefault();
      ref.setAttribute("aria-expanded", note.classList.toggle("is-open"));
    });
  });

  /* --- Publications -------------------------------------------------------------------------------- */
  const layers = $$(".year");
  const works = layers.flatMap((layer) =>
    $$(".work", layer).map((el) => {
      const link = $(".work-title a", el), sub = $(".work-title .sub", el)?.textContent ?? "";
      const full = $(".work-title", el).textContent.replace(/\s+/g, " ").trim();
      return {
        el, layer, sub, full,
        title: full.slice(0, full.length - sub.length).replace(/[:\s]+$/, ""),
        year: layer.dataset.year, field: el.dataset.field, kind: el.dataset.kind,
        by: $(".work-by", el).textContent.trim(), where: $(".work-in", el).textContent.trim(),
        journal: $(".work-in cite", el)?.textContent ?? "", url: link?.href ?? ""
      };
    })
  );

  const plain = (s) => s.replace(/[’‘]/g, "'").replace(/[“”]/g, '"');
  const cite = (w) => {
    const year = w.kind === "review" ? "in review" : w.year;
    const where = w.kind === "review" ? "Manuscript " + w.where.toLowerCase().replace(w.journal.toLowerCase(), w.journal) : w.where.replace(/^Chapter in/, "In").replace(/^Chapter 8 in/, "Chapter 8 in");
    return plain(`${w.by} (${year}). ${w.full.replace(/\.$/, "")}${/\?$/.test(w.full) ? "" : "."} ${where}.${w.url ? " " + w.url : ""}`);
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
  }

  /* The sentence under the heading counts for itself. */
  {
    const small = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
    const tens = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];
    const say = (n) => (n < 20 ? small[n] : n < 100 ? tens[Math.floor(n / 10)] + (n % 10 ? "-" + small[n % 10] : "") : String(n));
    const n = (k) => works.filter((w) => w.kind === k).length;
    const s = (k, one, many) => `${say(n(k))} ${n(k) === 1 ? one : many}`;
    const text = `${s("article", "journal article", "journal articles")}, ${s("chapter", "book chapter", "book chapters")} and ${s("paper", "working paper", "working papers")}${n("review") ? `, with ${say(n("review"))} more under review` : ""}.`;
    $("#tally").textContent = text[0].toUpperCase() + text.slice(1);
    $$("[data-count=works]").forEach((el) => (el.textContent = `${works.length} works`));
    $$("[data-count=briefs]").forEach((el) => (el.textContent = `${$$(".print").length} briefs`));
  }

  /* Three wires, one field each. A work under review is not connected yet, so its lead is broken. */
  const FIELDS = { food: "Food systems and health", trade: "Trade and value chains", energy: "Energy and climate" };
  const state = { on: new Set(Object.keys(FIELDS)), find: "", deep: false };
  const SURFACE = 3;                      /* years shown before "Show earlier works" */
  const index = $("#index"), wires = $("#wires"), none = $("#none");
  const deeper = make("button", { className: "act deeper", type: "button" });
  const fold = (s) => plain(s).normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  works.forEach((w) => (w.text = fold([w.full, w.by, w.where, w.year].join(" "))));
  const matches = (w) => state.on.has(w.field) && fold(state.find).split(/\s+/).every((t) => w.text.includes(t));

  let live, reached = -1;
  const string = () => {
    const box = index.getBoundingClientRect(), gutter = parseFloat(getComputedStyle(index).paddingLeft), H = box.height;
    if (!gutter || !H) return;
    const step = gutter > 90 ? 26 : 11.5, x = Object.fromEntries(Object.keys(FIELDS).map((k, i) => [k, (gutter > 90 ? 12 : 5) + i * step]));
    const top = (el) => el.getBoundingClientRect().top - box.top;
    const shown = layers.filter((l) => !l.hidden), poles = [0, ...shown.map((l) => top($(".year-name", l)) + (gutter > 90 ? 34 : 24))];
    const seen = works.filter((w) => !w.el.hidden && !w.layer.hidden);
    const cut = !deeper.hidden;
    const bow = (y) => {                    /* the wire hangs a little between two years */
      const i = poles.findLastIndex((p) => p <= y), a = poles[i], b = poles[i + 1] ?? H, t = clamp((y - a) / Math.max(1, b - a));
      return 4 * t * (1 - t) * Math.min(step * .32, (b - a) / 90);
    };
    const path = (k, to) => {
      let d = "";
      for (let y = 0; y <= to; y += 14) d += (y ? "L" : "M") + (x[k] - bow(y)).toFixed(1) + " " + y;
      return d + `L${(x[k] - bow(to)).toFixed(1)} ${to}`;
    };
    const level = (w) => Math.round(top($(".work-title", w.el)) + parseFloat(getComputedStyle($(".work-title", w.el)).lineHeight) * .54) + .5;
    const base = svg("g", { class: "wires-base" }), hot = svg("g", { class: "wires-hot", "clip-path": "url(#reach)" }), leads = svg("g", {});
    for (const k in FIELDS) {
      const mine = seen.filter((w) => w.field === k), end = mine.length ? (cut ? H - 20 : level(mine.at(-1))) : H * .2;
      const d = path(k, end);
      base.append(svg("path", { d, class: state.on.has(k) ? "" : "is-off" }));
      if (state.on.has(k)) hot.append(svg("path", { d }));
    }
    const reachTo = gutter - (gutter > 90 ? 16 : 7);
    for (const w of seen) {
      const y = level(w);
      const from = x[w.field] - bow(y);
      let d = `M${from.toFixed(1)} ${y}`;
      const hop = gutter > 90 ? 4.5 : 3;
      for (const k of Object.keys(FIELDS)) { const at = x[k] - bow(y); if (at > from + 1 && state.on.has(k)) d += `H${(at - hop).toFixed(1)}a${hop} ${hop} 0 0 1 ${hop * 2} 0`; }
      d += `H${reachTo}`;
      w.lead = svg("g", { class: "lead-in" + (w.kind === "review" ? " is-open" : "") }, svg("path", { d }), svg("circle", { cx: from.toFixed(1), cy: y, r: gutter > 90 ? 4 : 3 }));
      w.y = y;
      leads.append(w.lead);
    }
    const arms = svg("g", { class: "arms" }), first = x.food, last = x.energy;
    for (const p of poles.slice(1)) arms.append(svg("path", { d: `M${first - 8} ${p.toFixed(1)}H${last + 8}` }), ...Object.values(x).map((v) => svg("path", { d: `M${v} ${(p - 4).toFixed(1)}v8`, class: "cup" })));
    live = svg("rect", { x: 0, y: 0, width: gutter, height: 0 });
    wires.setAttribute("viewBox", `0 0 ${gutter} ${H}`);
    wires.style.width = gutter + "px";
    wires.style.height = H + "px";
    wires.replaceChildren(svg("defs", {}, svg("clipPath", { id: "reach" }, live)), arms, base, hot, leads);
    reached = -1;
    flow();
  };
  /* The current follows you down the page. */
  const flow = () => {
    if (!live) return;
    const r = index.getBoundingClientRect(), y = Math.round(clamp(innerHeight * .56 - r.top, 0, r.height));
    if (y === reached) return;
    reached = y;
    live.setAttribute("height", y);
    for (const w of works) if (w.lead) w.lead.classList.toggle("is-on", w.y <= y);
  };
  watchers.push(flow);

  const refresh = () => {
    const narrowed = state.on.size < 3 || state.find.trim() !== "";
    works.forEach((w) => { w.el.hidden = !matches(w); w.lead = null; });
    layers.forEach((l, i) => (l.hidden = !works.some((w) => w.layer === l && !w.el.hidden) || (!narrowed && !state.deep && i >= SURFACE)));
    const under = works.filter((w) => layers.indexOf(w.layer) >= SURFACE).length, hits = works.filter(matches).length;
    deeper.hidden = narrowed || state.deep || !under;
    deeper.textContent = `Show ${under} earlier works`;
    none.hidden = hits > 0;
    none.textContent = hits ? "" : `Nothing here matches “${state.find.trim()}”. Try a co-author’s surname, a journal or a single word from the title.`;
    $$(".breaker").forEach((b) => b.setAttribute("aria-pressed", state.on.has(b.dataset.field)));
    string();
    queue();
  };
  {
    const box = $("#breakers");
    for (const [key, label] of Object.entries(FIELDS).reverse()) {
      const b = make("button", { className: "breaker", type: "button" });
      b.dataset.field = key;
      b.append(make("i"), make("span", { textContent: label }), make("small", { textContent: works.filter((w) => w.field === key).length }));
      b.addEventListener("click", () => {
        if (state.on.has(key)) state.on.delete(key); else state.on.add(key);
        if (!state.on.size) state.on = new Set(Object.keys(FIELDS));
        refresh();
      });
      box.append(b);
    }
    $("#index-tools").hidden = false;
    let wait;
    $("#find").addEventListener("input", (e) => { clearTimeout(wait); wait = setTimeout(() => { state.find = e.target.value; refresh(); }, 90); });
    index.append(deeper);
    deeper.addEventListener("click", () => {
      state.deep = true;
      refresh();
      layers[SURFACE].querySelector("a, button")?.focus({ preventScroll: true });
    });
    for (const w of works) {
      for (const e of ["pointerenter", "focusin"]) w.el.addEventListener(e, () => w.lead?.classList.add("is-up"));
      for (const e of ["pointerleave", "focusout"]) w.el.addEventListener(e, () => w.lead?.classList.remove("is-up"));
    }
    let timer, size = "";
    new ResizeObserver(() => {
      const now = index.offsetWidth + "x" + index.offsetHeight;
      if (now === size) return;
      size = now;
      clearTimeout(timer);
      timer = setTimeout(string, 60);
    }).observe(index);
    refresh();
  }
  const goTo = (w, focus = true) => {
    if (!matches(w)) { state.on = new Set(Object.keys(FIELDS)); state.find = ""; $("#find").value = ""; }
    if (layers.indexOf(w.layer) >= SURFACE) state.deep = true;
    refresh();
    w.el.scrollIntoView({ block: "center", behavior: smoothly() });
    w.el.classList.remove("is-found");
    void w.el.offsetWidth;
    w.el.classList.add("is-found");
    if (focus) $("a, button", w.el)?.focus({ preventScroll: true });
  };
  document.addEventListener("click", (e) => {
    const a = e.target.closest('a[href^="#"]'), w = a && works.find((x) => "#" + x.el.id === a.getAttribute("href"));
    if (w) { e.preventDefault(); history.replaceState(null, "", a.hash); goTo(w); }
  });

  /* --- Ground: small landscapes drawn in lines from the terrain map ------------------------------------ */
  const WIDE = 956, TALL = 1115;
  let terrain;
  const ground = () => terrain ||= (async () => {
    const read = async (src) => {
      const img = new Image();
      img.src = src;
      await img.decode();
      const c = make("canvas", { width: WIDE, height: TALL }), x = c.getContext("2d", { willReadFrequently: true });
      x.drawImage(img, 0, 0);
      const d = x.getImageData(0, 0, WIDE, TALL).data, out = new Uint8Array(WIDE * TALL);
      for (let i = 0; i < out.length; i++) out[i] = d[i * 4];
      return out;
    };
    const [height, land] = await Promise.all([read(window.FIELD_MAPS.height), read(window.FIELD_MAPS.land)]);
    const at = (a, lon, lat) => {
      const x = clamp((lon + 26) / 84 * WIDE - .5, 0, WIDE - 1.01), y = clamp((60 - lat) / 98 * TALL - .5, 0, TALL - 1.01), i = x | 0, j = y | 0, u = x - i, v = y - j, k = j * WIDE + i;
      return (a[k] * (1 - u) + a[k + 1] * u) * (1 - v) + (a[k + WIDE] * (1 - u) + a[k + WIDE + 1] * u) * v;
    };
    return { height: (lon, lat) => at(height, lon, lat) * 6000 / 255, land: (lon, lat) => at(land, lon, lat) / 255 };
  })();

  /* rows of lines from the back to the front, each hiding what lies behind it */
  const drawGround = (c, W, H, geo, { toLonLat, rows, raise, paper, ink = "#10161d", weight = 1 }) => {
    c.lineJoin = "round";
    const points = Math.round(W / 2.6);
    for (let j = 0; j < rows; j++) {
      const y = (j + .5) / rows * H;
      let run = [];
      const flush = () => {
        if (run.length > 2) {
          c.beginPath();
          run.forEach(([px, py], i) => (i ? c.lineTo(px, py) : c.moveTo(px, py)));
          c.lineTo(run.at(-1)[0], y + H / rows * 1.6);
          c.lineTo(run[0][0], y + H / rows * 1.6);
          c.fillStyle = paper;
          c.fill();
          c.strokeStyle = ink;
          for (let i = 1; i < run.length; i += 3) {
            const b = Math.min(run.length - 1, i + 3), rise = run[Math.max(0, i - 1)][1] - run[b][1];
            c.lineWidth = clamp(.62 + rise * .17, .35, 1.7) * weight;
            c.beginPath();
            c.moveTo(run[i - 1][0], run[i - 1][1]);
            for (let k = i; k <= b; k++) c.lineTo(run[k][0], run[k][1]);
            c.stroke();
          }
        }
        run = [];
      };
      for (let i = 0; i <= points; i++) {
        const x = i / points * W, p = toLonLat(x, y);
        if (p[0] < -26 || p[0] > 58 || p[1] > 60 || p[1] < -38 || geo.land(p[0], p[1]) < .5) { flush(); continue; }
        run.push([x, y - geo.height(p[0], p[1]) * raise]);
      }
      flush();
    }
  };

  /* --- Policy: prints on a line. They swing when the line is pulled -------------------------------------- */
  {
    const rack = $("#rack"), prints = $$(".print");
    const swing = prints.map((el, i) => ({ el, a: 0, v: 0, rest: ((i * 53) % 7 - 3) * .16 }));
    let last = rack.scrollLeft, busy = false, then = 0;
    const settle = (t) => {
      const dt = Math.min(.04, (t - then) / 1000 || .016);
      then = t;
      busy = false;
      for (const s of swing) {
        s.v += (-46 * s.a - 3.1 * s.v) * dt;
        s.a += s.v * dt;
        if (Math.abs(s.a) > .02 || Math.abs(s.v) > .05) busy = true;
        s.el.style.setProperty("--tilt", (s.rest + s.a).toFixed(3) + "deg");
      }
      if (busy) requestAnimationFrame(settle);
    };
    const push = (force) => {
      if (calm.matches) return;
      swing.forEach((s, i) => { s.v = clamp(s.v + force * (.8 + (i * 29 % 5) * .1), -34, 34); });
      if (!busy) { busy = true; then = performance.now(); requestAnimationFrame(settle); }
    };
    swing.forEach((s) => s.el.style.setProperty("--tilt", s.rest + "deg"));
    rack.addEventListener("scroll", () => { const d = rack.scrollLeft - last; last = rack.scrollLeft; push(clamp(d, -30, 30) * .42); mark(); }, { passive: true });
    prints.forEach((el, i) => el.addEventListener("pointerenter", (e) => { if (e.pointerType === "mouse" && !calm.matches) { swing[i].v += 9; push(0); } }));

    /* drag with the mouse; phones scroll by themselves */
    let from = null;
    rack.addEventListener("pointerdown", (e) => { if (e.pointerType === "mouse" && !e.button) from = { x: e.clientX, at: rack.scrollLeft, moved: false }; });
    addEventListener("pointermove", (e) => {
      if (!from) return;
      const d = e.clientX - from.x;
      if (Math.abs(d) > 4) { from.moved = true; rack.classList.add("is-dragged"); }
      if (from.moved) rack.scrollLeft = from.at - d;
    });
    addEventListener("pointerup", () => { if (from?.moved) setTimeout(() => rack.classList.remove("is-dragged"), 0); from = null; });
    rack.addEventListener("click", (e) => { if (rack.classList.contains("is-dragged")) e.preventDefault(); }, true);
    rack.addEventListener("dragstart", (e) => e.preventDefault());

    const back = $("#rack-back"), on = $("#rack-on");
    $(".rack-more").hidden = false;
    const go = (k) => rack.scrollBy({ left: k * rack.clientWidth * .8, behavior: smoothly() });
    back.addEventListener("click", () => go(-1));
    on.addEventListener("click", () => go(1));
    const mark = () => { back.disabled = rack.scrollLeft < 8; on.disabled = rack.scrollLeft > rack.scrollWidth - rack.clientWidth - 8; };
    new ResizeObserver(mark).observe(rack);

    const eye = new IntersectionObserver((seen) => seen.forEach((e) => {
      if (!e.isIntersecting) return;
      eye.unobserve(e.target);
      ground().then((geo) => {
        const el = e.target, [w, x, s, n] = el.dataset.ground.split(" ").map(Number), art = make("canvas", { className: "print-art" });
        art.setAttribute("aria-hidden", "true");
        $("article", el).prepend(art);
        const W = art.clientWidth, H = art.clientHeight, k = Math.min(devicePixelRatio || 1, 2.5);
        art.width = W * k; art.height = H * k;
        const c = art.getContext("2d"), squash = Math.cos((s + n) / 2 * Math.PI / 180);
        const scale = Math.min(W / ((x - w) * squash), (H - 14) / (n - s)), cx = (w + x) / 2, cy = (s + n) / 2;
        c.scale(k, k);
        drawGround(c, W, H, geo, { toLonLat: (px, py) => [cx + (px - W / 2) / scale / squash, cy - (py - H / 2 - 5) / scale], rows: 46, raise: .0052, paper: "#f8f6f0", weight: 1.05 });
      }).catch(() => {});
    }), { rootMargin: "300px 600px" });
    prints.forEach((p) => eye.observe(p));
  }

  /* --- Career: a circuit through the places where the institutions sit ------------------------------------- */
  {
    const loop = $("#loop"), canvas = $("canvas", loop), over = $("svg", loop), posts = $$(".post");
    const time = (s) => { const [y, m = 6] = s.split("-").map(Number); return y + (m - 1) / 12; };
    const world = (lon, lat) => [(lon - 20) * Math.cos(lat * Math.PI / 180), lat];
    const list = posts.map((el, i) => {
      const [, name, lon, lat] = (el.dataset.place || "").match(/^(.*) (-?[\d.]+) (-?[\d.]+)$/) || [];
      return { el, i, name, p: name && world(+lon, +lat), from: time(el.dataset.from), side: "side" in el.dataset, now: el.dataset.to === "now" || time(el.dataset.to) > new Date().getFullYear() + new Date().getMonth() / 12 };
    });
    posts.forEach((el, i) => el.classList.toggle("is-now", list[i].now));
    const order = [...list].filter((p) => p.p).sort((a, b) => a.from - b.from || (a.el.classList.contains("is-degree") ? -1 : 1));
    /* each main post follows the one before; side posts branch off the main post of their time */
    const arcs = [];
    let base = null;
    for (const p of order) {
      if (base && base.name !== p.name) arcs.push({ a: base, b: p, from: p.from, side: p.side });
      p.base = p.side ? base : p;
      if (!p.side) base = p;
    }
    let W = 0, H = 0, view = null, goal = null, geo = null, frame = 0, here = null;
    const fit = (pts, least) => {
      const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]), pad = 1.5;
      const w = Math.max((Math.max(...xs) - Math.min(...xs)) * pad, least * Math.min(1, W / H)), h = Math.max((Math.max(...ys) - Math.min(...ys)) * pad, least);
      return { x: (Math.max(...xs) + Math.min(...xs)) / 2, y: (Math.max(...ys) + Math.min(...ys)) / 2, k: Math.min(W / w, H / h) };
    };
    const spot = ([x, y]) => [W / 2 + (x - view.x) * view.k, H / 2 - (y - view.y) * view.k];
    const paint = () => {
      const c = canvas.getContext("2d"), k = canvas.width / W;
      c.setTransform(k, 0, 0, k, 0, 0);
      c.clearRect(0, 0, W, H);
      if (geo) {
        c.globalAlpha = .5;
        drawGround(c, W, H, geo, { toLonLat: (px, py) => { const lat = view.y - (py - H / 2) / view.k; return [20 + (view.x + (px - W / 2) / view.k) / Math.max(.2, Math.cos(lat * Math.PI / 180)), lat]; }, rows: Math.round(H / 7), raise: .0011 * Math.min(4.5, Math.sqrt(view.k)), paper: "#eeebe2", weight: .85 });
        c.globalAlpha = 1;
      }
      const kids = [];
      for (const { a, b, from, side } of arcs) {
        if (from > here.from + .001) continue;
        const [x0, y0] = spot(a.p), [x1, y1] = spot(b.p), l = Math.hypot(x1 - x0, y1 - y0), bend = side ? .16 : .22;
        kids.push(svg("path", { d: `M${x0} ${y0}Q${(x0 + x1) / 2 + (y0 - y1) * bend} ${(y0 + y1) / 2 + (x1 - x0) * bend - l * .04} ${x1} ${y1}`, class: (b === here ? "is-here" : "") + (side ? " is-side" : "") }));
      }
      const named = new Set();
      for (const p of order) {
        if (p.from > here.from + .001 || named.has(p.name)) continue;
        named.add(p.name);
        const [x, y] = spot(p.p), main = p.name === here.name;
        kids.push(svg("circle", { cx: x, cy: y, r: main ? 5.5 : 2.6, class: main ? "is-here" : "" }));
      }
      for (const p of new Set([here, here.base].filter(Boolean))) {
        const [x, y] = spot(p.p), left = x > W * .68;
        if (p !== here && (p.name === here.name || Math.hypot(x - spot(here.p)[0], y - spot(here.p)[1]) < 84)) continue;
        kids.push(svg("text", { x: x + (left ? -12 : 12), y: y + 5, "text-anchor": left ? "end" : "start", class: p === here ? "is-here" : "" }, p.name));
      }
      over.setAttribute("viewBox", `0 0 ${W} ${H}`);
      over.replaceChildren(...kids);
    };
    const step = () => {
      frame = 0;
      const f = calm.matches ? 1 : .13;
      const far = Math.abs(goal.x - view.x) * view.k + Math.abs(goal.y - view.y) * view.k + Math.abs(goal.k / view.k - 1) * 200;
      view = far < .6 ? { ...goal } : { x: mix(view.x, goal.x, f), y: mix(view.y, goal.y, f), k: Math.exp(mix(Math.log(view.k), Math.log(goal.k), f)) };
      paint();
      if (far >= .6) frame = requestAnimationFrame(step);
    };
    const choose = () => {
      const r = loop.getBoundingClientRect();
      if (r.bottom < -200 || r.top > innerHeight + 200 || !W) return;
      const stacked = r.width > innerWidth * .7, line = stacked ? r.bottom + 90 : innerHeight * .46;
      let best = null, gap = Infinity;
      for (const p of list) {
        const q = p.el.getBoundingClientRect(), d = q.top > line ? q.top - line : q.bottom < line ? line - q.bottom : 0;
        if (d < gap && p.p) { gap = d; best = p; }
      }
      if (best === here && goal) return;
      here = best;
      posts.forEach((el) => el.classList.toggle("is-here", el === here.el));
      const recent = here.from > 2023.7, around = recent ? order.filter((p) => p.now && p.from <= here.from + .001).map((p) => p.p) : [here.p, here.base.p];
      const past = arcs.filter((a) => a.b === here).map((a) => a.a.p);
      goal = fit([here.p, ...around, ...(recent ? [] : past)], recent ? 30 : 9);
      if (!view) view = { ...goal };
      if (!frame) frame = requestAnimationFrame(step);
    };
    new ResizeObserver(() => {
      const r = canvas.getBoundingClientRect(), k = Math.min(devicePixelRatio || 1, 2);
      if (!r.width || (Math.abs(r.width - W) < 1 && Math.abs(r.height - H) < 1)) return;
      W = r.width; H = r.height;
      canvas.width = Math.round(W * k); canvas.height = Math.round(H * k);
      goal = view = null;
      choose();
    }).observe(canvas);
    watchers.push(choose);
    new IntersectionObserver((e, eye) => { if (e[0].isIntersecting) { eye.disconnect(); ground().then((g) => { geo = g; if (view) paint(); }).catch(() => {}); } }, { rootMargin: "900px" }).observe(loop);
  }

  /* --- The last house: its walls are hatched, its meter runs --------------------------------------------------- */
  {
    const roof = $(".hut-roof"), wall = $(".hut-wall");
    const line = (x0, x1, y, w) => svg("path", { d: `M${x0} ${y}H${x1}`, "stroke-width": w });
    for (let y = 98; y < 188; y += 5) { const h = (y - 92) * 1.245; roof.append(line((372 - h).toFixed(1), (372 + h).toFixed(1), y, (.7 + (y % 3) * .1).toFixed(2))); }
    for (let y = 197; y < 329; y += 6) for (const [a, b, w] of [[272, 330, 1.7], [374, 472, .8]]) {
      if (a === 374 && y > 233 && y < 281) { wall.append(line(374, 399, y, w), line(449, 472, y, w)); continue; }
      wall.append(line(a, y < 233 ? 472 : b, y, w));
      if (y < 233) break;
    }
    const meter = $("#meter"), rows = $$("#meter [data-year]"), most = Math.max(...rows.map((r) => +r.dataset.year));
    rows.forEach((r) => r.style.setProperty("--share", r.dataset.year / most));
    meter.hidden = false;
    const began = Date.now();
    const count = () => {
      const s = Math.max(1, Math.round((Date.now() - began) / 1000)), m = Math.floor(s / 60);
      const words = m ? `${m} minute${m > 1 ? "s" : ""}${s % 60 ? ` and ${s % 60} second${s % 60 > 1 ? "s" : ""}` : ""}` : `${s} second${s > 1 ? "s" : ""}`;
      $("#meter-time").textContent = words;
      rows.forEach((r) => { const wh = r.dataset.year * 1000 / 31557600 * s; $("dd", r).textContent = (wh < 1 ? wh.toFixed(2) : wh < 10 ? wh.toFixed(1) : Math.round(wh).toLocaleString("en")) + " Wh"; });
    };
    let timer = 0;
    new IntersectionObserver((e) => { clearInterval(timer); if (e[0].isIntersecting) { count(); timer = setInterval(count, 1000); } }).observe(meter);
    count();
  }

  /* --- Copy, clock, print ------------------------------------------------------------------------------------------ */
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
    const button = $("#print-cv"), kits = $$(".kit");
    button.hidden = false;
    button.addEventListener("click", () => print());
    let before = null;
    addEventListener("beforeprint", () => {
      before = { open: kits.map((k) => k.open), on: state.on, find: state.find, deep: state.deep };
      kits[0].open = true;
      Object.assign(state, { on: new Set(Object.keys(FIELDS)), find: "", deep: true });
      refresh();
    });
    addEventListener("afterprint", () => {
      if (!before) return;
      kits.forEach((k, i) => { k.open = before.open[i]; });
      Object.assign(state, { on: before.on, find: before.find, deep: before.deep });
      before = null;
      refresh();
    });
  }

  queue();
  const landing = works.find((w) => "#" + w.el.id === location.hash);
  if (landing) goTo(landing, false);
})();
