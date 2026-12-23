/* Four small models a visitor can move.

   Each is a few lines of arithmetic and a set of strokes, and every stroke stands for
   something that can be counted: a hundred dollars, a tenth of a cent, a miner's job.
   The assumptions are written on the page next to each one. Change them here:

     COPPER  what it costs to bring a tonne of copper to market
     SOLAR   price of a solar park, its life, its upkeep, and the sunshine in both places
     LINKS   how strong each of the five links is to begin with (in index.html)            */
(() => {
  "use strict";

  const COPPER = { cost: 6000 };
  const SOLAR = { price: 691, years: 25, upkeep: 0.02, munich: 1185.2, botswana: 5.16 * 365, europe: 0.038 };

  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  const usd = (v) => (v < 0 ? "−" : "") + "$" + Math.abs(Math.round(v / 10) * 10).toLocaleString("en");
  const KEYS = { ink: "--ink", soft: "--ink-2", copper: "--copper", verd: "--verd", varnish: "--varnish" };
  const colours = (el) => { const st = getComputedStyle(el), o = {}; for (const k in KEYS) o[k] = st.getPropertyValue(KEYS[k]).trim() || "#1b2028"; return o; };

  /* A set of strokes that move to where they are told, each at its own pace. */
  const Strokes = (canvas, layout) => {
    const c = canvas.getContext("2d");
    let W = 0, H = 0, now = [], goal = [], frame = 0, last = 0, seen = false;
    const paint = () => {
      const k = canvas.width / W;
      c.setTransform(k, 0, 0, k, 0, 0);
      c.clearRect(0, 0, W, H);
      const col = colours(canvas);
      for (const s of now) {
        if (s.a < .01) continue;
        c.strokeStyle = c.fillStyle = col[s.c] || col.ink;
        c.globalAlpha = s.a;
        c.lineWidth = s.w;
        c.setLineDash(s.dash || []);
        c.beginPath();
        c.moveTo(s.x0, s.y0);
        c.lineTo(s.x1, s.y1);
        c.stroke();
        if (s.knot) { c.beginPath(); c.arc(s.x1, s.y1, 1.7, 0, 7); c.fill(); }
      }
      c.globalAlpha = 1;
    };
    const tick = (t) => {
      frame = 0;
      const dt = Math.min(.05, (t - last) / 1000 || .016);
      last = t;
      let busy = false;
      now.forEach((s, i) => {
        const g = goal[i], f = calm.matches ? 1 : 1 - Math.exp(-dt * (7 + (i * 37 % 11) * .7));
        for (const k of ["x0", "y0", "x1", "y1", "w", "a"]) {
          const d = g[k] - s[k];
          if (Math.abs(d) > .02) { s[k] += d * f; busy = true; } else s[k] = g[k];
        }
        s.dash = g.dash;
        s.c = g.c;
        s.knot = g.knot;
      });
      paint();
      if (busy) frame = requestAnimationFrame(tick);
    };
    const update = () => {
      if (!W) return;
      goal = layout(W, H);
      if (now.length !== goal.length) now = goal.map((g) => ({ ...g, ...(g.from || {}) }));
      if (seen && !frame) { last = performance.now(); frame = requestAnimationFrame(tick); }
    };
    new ResizeObserver(() => {
      const r = canvas.getBoundingClientRect(), k = Math.min(devicePixelRatio || 1, 3);
      if (!r.width || (r.width === W && r.height === H)) return;
      W = r.width; H = r.height;
      canvas.width = Math.round(W * k); canvas.height = Math.round(H * k);
      now = [];
      update();
    }).observe(canvas);
    new IntersectionObserver((e) => { if (e[0].isIntersecting && !seen) { seen = true; update(); } }, { rootMargin: "0px 0px -12% 0px" }).observe(canvas);
    matchMedia("(prefers-color-scheme: dark)").addEventListener?.("change", () => { if (W) paint(); });
    return { update };
  };

  const slider = (el, show) => {
    const fill = () => el.style.setProperty("--at", (el.value - el.min) / (el.max - el.min));
    el.addEventListener("input", () => { fill(); show(); });
    fill();
    return fill;
  };

  /* ---- Who gains? A tonne of copper, one line for every hundred dollars ------------------- */
  {
    const box = $("#play-gains"), price = $("#g-price"), roy = $("#g-royalty"), tax = $("#g-tax"), share = $("#g-share"), away = $("#g-away");
    const split = (P, r = roy.value / 100, t = tax.value / 100, s = share.value / 100, moved = away.checked) => {
      const royalty = r * P, profit = P - COPPER.cost - royalty;
      if (profit <= 0) return { P, state: royalty, company: profit, royalty };
      const booked = profit * (moved ? .5 : 1), due = t * booked, part = s * (booked - due);
      return { P, state: royalty + due + part, company: profit - due - part, royalty };
    };
    const N = 140;
    const art = Strokes($("canvas", box), (W, H) => {
      const d = split(+price.value), total = Math.round(d.P / 100);
      const state = Math.min(total, Math.round(d.state / 100)), cost = Math.min(COPPER.cost / 100, total - state);
      const gap = Math.min(34, W * .06), wide = (W - 2 * gap) / 3, pitch = Math.min(6, (H - 4) / 82);
      return Array.from({ length: N }, (_, k) => {
        const col = k < cost ? 0 : k < cost + state ? 1 : 2, up = col === 0 ? k : col === 1 ? k - cost : k - cost - state;
        const x = col * (wide + gap), y = Math.round((H - 2 - up * pitch) * 2) / 2, on = k < total;
        return { x0: x, x1: x + wide, y0: on ? y : -20, y1: on ? y : -20, w: [1, 3, 1.8][col], c: ["soft", "copper", "ink"][col], a: on ? [.7, 1, .9][col] : 0, from: { x0: x + wide * .5, x1: x + wide * .5, a: 0, y0: H, y1: H } };
      });
    });
    const out = { state: $("#g-state"), company: $("#g-company"), cost: $("#g-cost"), say: $("#g-say") };
    const show = () => {
      const P = +price.value, d = split(P), left = P - COPPER.cost;
      $("#g-price-out").textContent = usd(P);
      $("#g-royalty-out").textContent = (+roy.value).toLocaleString("en") + "%";
      $("#g-tax-out").textContent = tax.value + "%";
      $("#g-share-out").textContent = share.value + "%";
      out.cost.textContent = usd(Math.min(COPPER.cost, P - Math.min(P, d.state)));
      out.state.textContent = usd(d.state);
      out.company.textContent = usd(d.company);
      let text;
      if (d.company < 0) {
        text = `At this price the mine loses ${usd(-d.company)} on every tonne${d.royalty > 0 ? ", because the royalty is due even in a bad year" : ""}. If it closes, nobody gets anything.`;
      } else if (away.checked) {
        const lost = split(P, undefined, undefined, undefined, false).state - d.state;
        text = lost > 5 ? `Booking half the profit abroad costs the state ${usd(lost)} a tonne. The royalty is the part it cannot lose this way.` : "With no tax or share on profit, moving profit abroad changes nothing. A royalty is hard to dodge.";
      } else {
        const more = split(P + 1000).state - d.state;
        text = `After costs there is ${usd(left)} to share. The state gets ${Math.round(d.state / left * 100)}% of it. If the price rises by $1,000, ${usd(more)} of that goes to the state.`;
      }
      out.say.textContent = text;
      $$("[data-rules]", box).forEach((b) => b.setAttribute("aria-pressed", b.dataset.rules === [roy.value, tax.value, share.value].join(" ")));
      art.update();
    };
    const fills = [price, roy, tax, share].map((el) => slider(el, show));
    away.addEventListener("change", show);
    $$("[data-rules]", box).forEach((b) => b.addEventListener("click", () => {
      [roy.value, tax.value, share.value] = b.dataset.rules.split(" ");
      fills.forEach((f) => f());
      show();
    }));
    show();
  }

  /* ---- Who pays? The same solar panel, one line for every tenth of a cent -------------------- */
  {
    const box = $("#play-pays"), rate = $("#p-rate");
    const cost = (yearly, r) => {
      const n = SOLAR.years, year = r ? r / (1 - Math.pow(1 + r, -n)) : 1 / n;
      const panel = SOLAR.price / n / yearly * 100, upkeep = SOLAR.price * SOLAR.upkeep / yearly * 100, interest = SOLAR.price * year / yearly * 100 - panel;
      return { panel, upkeep, interest, all: panel + upkeep + interest };
    };
    const munich = cost(SOLAR.munich, SOLAR.europe);
    const even = (() => { let a = 0.01, b = 0.3; for (let i = 0; i < 50; i++) { const m = (a + b) / 2; if (cost(SOLAR.botswana, m).all < munich.all) a = m; else b = m; } return a; })();
    const N = 76, cents = (v) => v.toFixed(1), canvasBox = $(".stage", box);
    let told = box.classList.contains("is-told");
    const art = Strokes($("canvas", box), (W, H) => {
      const b = cost(SOLAR.botswana, rate.value / 100), pitch = Math.min(6, (H - 4) / 72);
      const wide = W * .24, at = [0, W * .5];
      canvasBox.style.setProperty("--pitch", pitch + "px");
      return [munich, b].flatMap((d, side) => Array.from({ length: N }, (_, k) => {
        const p = Math.round(d.panel * 10), u = Math.round((d.panel + d.upkeep) * 10), all = told ? Math.round(d.all * 10) : u;
        const kind = k < p ? 0 : k < u ? 1 : 2, on = k < all, y = Math.round((H - 2 - k * pitch) * 2) / 2, x = at[side];
        return { x0: x, x1: x + wide, y0: on ? y : y - 26, y1: on ? y : y - 26, w: [2.4, 1, 2.4][kind], c: ["ink", "soft", "copper"][kind], a: on ? [1, .7, 1][kind] : 0, dash: kind === 2 ? [7, 3] : null };
      }));
    });
    const place = (side, d) => {
      const el = $(`.pile[data-pile=${side}]`, box), at = { panel: d.panel / 2, upkeep: d.panel + d.upkeep / 2, interest: d.panel + d.upkeep + (told ? d.interest / 2 : .45) };
      for (const k in at) {
        const s = $(`[data-part=${k}]`, el);
        s.style.setProperty("--up", at[k].toFixed(3));
        $("b", s).textContent = k === "interest" && !told ? "?" : cents(d[k]); // the visitor guesses first
      }
      $(`figcaption [data-pile=${side}] output`, box).textContent = told ? cents(d.all) : "?";
    };
    const show = () => {
      const r = rate.value / 100, d = cost(SOLAR.botswana, r), diff = d.all / munich.all - 1;
      $("#p-rate-out").textContent = (+rate.value).toFixed(1) + "%";
      $$("[data-rate]", box).forEach((b) => b.setAttribute("aria-pressed", String(+b.dataset.rate === +rate.value)));
      place("munich", munich);
      place("botswana", d);
      $("#p-say").textContent = Math.abs(diff) < .005
        ? `Here the two are level. The extra sun and the extra interest cancel out.`
        : diff > 0
          ? `Botswana has 59% more sun and still pays ${Math.round(diff * 100)}% more. Interest is ${Math.round(d.interest / d.all * 100)}% of the price.`
          : `Now Botswana is ${Math.round(-diff * 100)}% cheaper. Below ${(even * 100).toFixed(1)}% interest, the sun wins.`;
      art.update();
    };
    slider(rate, show);
    const tell = (guess) => {
      told = true;
      box.classList.add("is-told");
      $("#p-verdict").textContent = guess === "botswana"
        ? "It would be fair, but no. Near Munich it costs 4.8 cents, in Botswana 5.4."
        : guess === "munich" ? "Yes, although the sun says otherwise. Near Munich it costs 4.8 cents, in Botswana 5.4." : "";
      $$("[data-guess]", box).forEach((b) => b.setAttribute("aria-pressed", b.dataset.guess === guess));
      show();
    };
    $$("[data-guess]", box).forEach((b) => b.addEventListener("click", () => tell(b.dataset.guess)));
    $$("[data-rate]", box).forEach((b) => b.addEventListener("click", () => { rate.value = b.dataset.rate; rate.dispatchEvent(new Event("input")); }));
    show();
  }

  /* ---- Who works? Five links in a chain, one line for every hundredth job ----------------------- */
  {
    const box = $("#play-works"), rows = $$(".link", box).map((el) => ({ el, input: $("input", el), out: $("output", el), gain: $(".link-gain", el) }));
    const N = 100, luck = rows.map((_, g) => Array.from({ length: N }, (_, i) => { const s = Math.sin((i + 1) * 12.9898 + (g + 1) * 78.233) * 43758.5453; return s - Math.floor(s); }));
    const strength = () => rows.map((r) => r.input.value / 100);
    const run = (q) => {                       /* where each line stops: gate 0 to 4, or 5 for the far side */
      const end = new Array(N).fill(5);
      let left = Array.from({ length: N }, (_, i) => i), share = 1;
      q.forEach((s, g) => {
        share *= s;
        const keep = Math.round(share * N), order = [...left].sort((a, b) => luck[g][a] - luck[g][b]);
        order.slice(keep).forEach((i) => { end[i] = g; });
        left = order.slice(0, keep);
      });
      return { end, arrive: left.length };
    };
    const art = Strokes($("canvas", box), (W, H) => {
      const { end } = run(strength()), pitch = H / N;
      const lines = end.map((e, i) => {
        const y = (i + .5) * pitch, x = e === 5 ? W : W * (e + 1) / 6;
        return { x0: 0, x1: x, y0: y, y1: y, w: e === 5 ? 2 : 1, c: e === 5 ? "copper" : "soft", a: e === 5 ? 1 : .55, knot: e < 5, from: { x1: 0 } };
      });
      const gates = rows.map((_, g) => ({ x0: W * (g + 1) / 6, x1: W * (g + 1) / 6, y0: 0, y1: H, w: 1, c: "ink", a: .4 }));
      return [...lines, ...gates];
    });
    const show = () => {
      const q = strength(), all = q.reduce((a, b) => a * b, 1);
      const gains = q.map((s) => all / s * Math.min(1, s + .1) - all), best = Math.max(...gains);
      rows.forEach((r, g) => {
        r.out.textContent = r.input.value + "%";
        const n = gains[g] * 100;
        r.gain.textContent = n < .05 ? "as strong as it gets" : `+${n.toFixed(1)} lines for ten more points`;
        r.el.classList.toggle("is-best", gains[g] === best && best > 0 && gains.filter((x) => Math.abs(x - best) < 1e-9).length === 1);
      });
      const n = run(q).arrive, weak = rows[gains.indexOf(best)];
      $("#w-arrive").textContent = n;
      const level = q.every((s) => s === q[0]);
      $("#w-say").textContent = level
        ? (q[0] === .9 ? "Nine out of ten, five times over, is six out of ten. No single link looks broken, and still four in ten are lost." : `Every link holds ${Math.round(q[0] * 100)}%, and together they carry ${Math.round(all * 100)}%.`)
        : `The next ten points do most good in ${$(".link-name", weak.el).textContent.toLowerCase()}, the weakest link. Spending them on the strongest does least.`;
      art.update();
    };
    const fills = rows.map((r) => slider(r.input, show));
    $("#w-level").addEventListener("click", () => { rows.forEach((r) => { r.input.value = 90; }); fills.forEach((f) => f()); show(); });
    $("#w-reset").addEventListener("click", () => { rows.forEach((r) => { r.input.value = r.input.defaultValue; }); fills.forEach((f) => f()); show(); });
    show();
  }

  /* ---- How I find out: one day of electricity, one line for every gigawatt-hour ------------------- */
  {
    const box = $("#play-lights"), coal = $("#l-coal"), sun = $("#l-sun"), store = $("#l-store");
    const NEED = [23, 22, 21.5, 21.5, 22.5, 25.5, 29.5, 31, 30.5, 29.5, 28.5, 27.5, 27, 26.5, 26.5, 27.5, 30, 33, 33.5, 32.5, 30.5, 28, 26, 24.5];
    const SKY = [0, 0, 0, 0, 0, 0, 0, .12, .36, .58, .72, .8, .82, .78, .68, .5, .26, .05, 0, 0, 0, 0, 0, 0];
    const DAY = NEED.reduce((a, b) => a + b, 0), MOST = 36;
    const live = (C, S, E) => {
      let full = 0, day;
      for (let n = 0; n < 4; n++) {            /* a few days in a row, so the batteries start as they end */
        day = NEED.map((need, h) => {
          const light = Math.min(need, S * SKY[h]), left = need - light;
          let burn = Math.min(left, C);
          let spare = S * SKY[h] - light + (Math.min(C, Math.max(burn, C * .4)) - burn), back = 0;
          let gap = left - burn;
          if (gap > 0) { back = Math.min(gap, full, E / 4); full -= back; gap -= back; }
          else {
            const room = Math.min((E - full) / .9, E / 4), from = Math.min(room, spare);
            const more = Math.min(room - from, C - Math.max(burn, C * .4));   /* fill up at night from coal */
            full += (from + Math.max(0, more)) * .9;
            burn += Math.max(0, more);
          }
          return { light, burn: Math.max(burn, C * .4), shown: left - gap - back, back, gap };
        });
      }
      return day;
    };
    const parts = (d) => {
      const a = Math.round(d.shown), b = Math.round(d.shown + d.light), c = Math.round(d.shown + d.light + d.back), e = Math.round(d.shown + d.light + d.back + d.gap);
      return [a, b, c, e];
    };
    const now = () => live(+coal.value, +sun.value, +store.value);
    const art = Strokes($("canvas", box), (W, H) => {
      const wide = W / 24, pitch = (H - 4) / MOST;
      return now().flatMap((d, h) => {
        const [a, b, c, e] = parts(d);
        return Array.from({ length: MOST }, (_, k) => {
          const kind = k < a ? 0 : k < b ? 1 : k < c ? 2 : 3, on = k < e, y = H - 2 - (k + .5) * pitch;
          return { x0: h * wide + 1, x1: (h + 1) * wide - 1, y0: y, y1: y, w: [2.6, 2, 2.4, pitch + .6][kind], c: ["ink", "copper", "verd", "varnish"][kind], a: on ? 1 : 0, dash: kind === 2 ? [3, 2] : null, from: { a: 0 } };
        });
      });
    });
    let best = 1;
    const show = () => {
      const day = now(), dark = day.filter((d) => d.gap > .3).length, share = day.reduce((s, d) => s + d.burn, 0) / DAY;
      $("#l-coal-out").textContent = coal.value + " GW";
      $("#l-sun-out").textContent = sun.value + " GW";
      $("#l-store-out").textContent = store.value + " GWh";
      $("#l-dark").textContent = dark || Math.round(share * 100) + "%";
      $("#l-dark-unit").textContent = dark ? (dark === 1 ? "hour in the dark" : "hours in the dark") : "of the day’s power still from coal";
      const evening = day.slice(17, 23).filter((d) => d.gap > .3).length;
      let text;
      if (dark) {
        text = +sun.value > 40 && +store.value < 40 ? "Plenty of sun at noon, and none of it left by evening. It has to be stored somewhere."
          : +store.value > 60 && +sun.value < 30 ? "Large batteries, and too little to fill them with."
          : +store.value >= 60 && day.slice(0, 9).filter((d) => d.gap > .3).length >= dark / 2 ? "The batteries carry the evening and run empty before the sun comes back."
          : evening >= dark / 2 ? "Most of the dark hours come after sunset, when everyone is home and the panels are not."
          : "There is not enough of anything. Add sun, storage or coal.";
      } else {
        const record = share < best - .004;
        if (record) best = share;
        text = `The lights stay on. ${record && best < .9 ? "That is your lowest share of coal so far." : best < share - .004 ? `Your best is ${Math.round(best * 100)}%.` : ""} Now try it with less coal.`.replace(/\s+/g, " ");
      }
      $("#l-say").textContent = text;
      art.update();
    };
    [coal, sun, store].forEach((el) => slider(el, show));
    show();
  }
})();
