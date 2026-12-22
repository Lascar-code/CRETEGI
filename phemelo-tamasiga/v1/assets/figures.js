/* Line figures.

   One fixed set of lines, redrawn. Every figure below is the same COUNT lines of
   POINTS points each, so any figure can turn into any other by moving points.

     ruled     a blank ruled sheet
     rosette   a guilloche, the interlaced ornament engraved on banknotes   (who pays)
     seam      a coal seam that thins out                                   (who works)
     pit       an open pit with benches and a haul road, seen from above    (who gains)
     fan       one past, many scenarios                                     (how I find out)
     level, arrive   the lines that end at the email address

   Coordinates run from -1 to 1 on the shorter side of the canvas. */
(() => {
  "use strict";

  const COUNT = 56;
  const POINTS = 361;
  const TAU = Math.PI * 2;

  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };

  /* Build a figure once: fn(line 0..1, point 0..1, line index) returns [x, y]. */
  const build = (fn) => {
    const out = new Float32Array(COUNT * POINTS * 2);
    let k = 0;
    for (let i = 0; i < COUNT; i++) {
      for (let j = 0; j < POINTS; j++) {
        const [x, y] = fn(i / (COUNT - 1), j / (POINTS - 1), i);
        out[k++] = x;
        out[k++] = y;
      }
    }
    return out;
  };

  const FIGURES = {
    ruled: () => build((t, s) => [(s * 2 - 1) * 2.4, (t * 2 - 1) * 1.25]),

    rosette: () => build((t, s, i) => {
      const a = s * TAU;
      const half = COUNT / 2;
      const ring = i < half ? 0 : 1;
      const phase = ((i % half) / half) * TAU;
      const r = ring === 0
        ? 0.755 + 0.165 * Math.sin(12 * a + phase) + 0.035 * Math.sin(24 * a)
        : 0.375 + 0.19 * Math.sin(8 * a - phase) + 0.03 * Math.sin(16 * a);
      return [r * Math.cos(a), r * Math.sin(a)];
    }),

    seam: () => build((t, s) => {
      const x = (s * 2 - 1) * 1.7;
      const fold = 0.13 * Math.sin(1.55 * x + 0.5) + 0.045 * Math.sin(3.6 * x + 1.4);
      const lo = 0.36, hi = 0.68;                       /* share of the lines that are coal */
      const thick = 0.34 * (1 - smooth(-1.25, 0.95, x)) + 0.006;
      const mid = -0.02;
      let y;
      if (t < lo) y = -1.02 + (mid - thick / 2 + 1.02) * Math.pow(t / lo, 0.86);
      else if (t > hi) y = mid + thick / 2 + (1.02 - mid - thick / 2) * Math.pow((t - hi) / (1 - hi), 1.16);
      else y = mid - thick / 2 + thick * ((t - lo) / (hi - lo));
      return [x, y + fold * (1 - 0.35 * Math.abs(y))];
    }),

    pit: () => build((t, s) => {
      const a = s * TAU + 0.6;
      const bench = t + 0.0105 * Math.sin(TAU * t * 9);  /* steep faces, flat benches */
      const scale = 0.94 * (1 - bench * 0.92);
      const road = -1.9 + bench * 6.6;                   /* the haul road winds down */
      let d = ((a - road) % TAU + TAU) % TAU;
      if (d > Math.PI) d -= TAU;
      const r = 1
        + 0.07 * Math.sin(2 * a + 0.7)
        + 0.075 * Math.sin(3 * a + 2.2) * (1 - 0.35 * t)
        + 0.028 * Math.sin(5 * a + 0.4) * (1 - 0.6 * t)
        + 0.014 * Math.sin(8 * a + 1.9) * (1 - 0.8 * t)
        - 0.03 * Math.exp(-((d / 0.34) ** 2));
      return [scale * r * Math.cos(a) * 1.06 + 0.05 * bench, scale * r * Math.sin(a) * 0.8 + 0.3 * bench - 0.06];
    }),

    fan: () => build((t, s, i) => {
      const x = (s * 2 - 1) * 1.6;
      const now = -0.55;
      const past = 0.05 * Math.sin(4.2 * x + 0.4) + 0.025 * Math.sin(9 * x) + 0.16 * (x + 0.55);
      const u = Math.max(0, x - now);
      const lean = t * 2 - 1;
      const spread = Math.sign(lean) * Math.pow(Math.abs(lean), 1.25);
      const wobble = 0.017 * Math.sin(5 * u + i * 2.4) * Math.min(1, u * 1.4) + 0.007 * Math.sin(13 * u + i * 5.1) * Math.min(1, u);
      const future = 0.16 * (now + 0.55) + spread * 0.62 * Math.pow(u, 1.32) - 0.1 * u;
      return [x, u > 0 ? past * Math.exp(-u * 3) + future + wobble + 0.01 * lean : past + 0.01 * lean];
    }),

    /* Where the page ends: level lines, then every line arriving at the same one.
       These three use the canvas edges (0 to 1) instead of -1 to 1. */
    level: () => build((t, s) => [s, t]),
    arrive: () => build((t, s) => [s, 1 - (1 - t) * Math.pow(1 - smooth(-0.05, 0.34, s), 1.5)]),
    arriveFar: () => build((t, s) => [s, 1 - (1 - t) * Math.pow(1 - smooth(-0.05, 0.86, s), 1.5)])
  };

  const cache = {};
  const figure = (name) => (cache[name] ||= FIGURES[name]());

  /* A plate is one canvas that can show any figure, or any point between two. */
  class Plate {
    constructor(canvas, { color = "237,234,225", fit = "contain" } = {}) {
      this.canvas = canvas;
      this.ctx = canvas.getContext("2d");
      this.color = color;
      this.fit = fit;
      this.resize();
    }

    resize() {
      const box = this.canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.w = Math.max(1, box.width);
      this.h = Math.max(1, box.height);
      this.dpr = dpr;
      this.canvas.width = Math.round(this.w * dpr);
      this.canvas.height = Math.round(this.h * dpr);
    }

    /* t runs 0..1 from figure a to figure b. Lines move one after another, not all at once. */
    draw(a, b = a, t = 0, { turn = 0, alpha = 0.8 } = {}) {
      const { ctx, w, h, dpr } = this;
      const A = figure(a), B = figure(b);
      const stretch = this.fit === "fill";
      const unit = stretch ? 1 : Math.min(w, h) / 2 * 0.94;
      const ox = stretch ? 0 : w / 2, oy = stretch ? 0 : h / 2;
      const sx = stretch ? w : unit, sy = stretch ? h : unit;
      const lag = 0.45;
      const ca = Math.cos(turn), sa = Math.sin(turn);
      const step = w < 520 ? 2 : 1;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      ctx.lineJoin = "round";
      ctx.lineWidth = 1;
      ctx.strokeStyle = `rgba(${this.color},${alpha})`;

      const spinA = a === "rosette" ? 1 : 0, spinB = b === "rosette" ? 1 : 0;
      for (let i = 0; i < COUNT; i++) {
        const own = clamp(t * (1 + lag) - lag * (i / (COUNT - 1)));
        const e = own * own * (3 - 2 * own);
        const dir = i < COUNT / 2 ? 1 : -1;
        let k = i * POINTS * 2;
        ctx.beginPath();
        for (let j = 0; j < POINTS; j += step) {
          const q = k + j * 2;
          let ax = A[q], ay = A[q + 1], bx = B[q], by = B[q + 1];
          if (spinA) { const x = ax * ca - ay * sa * dir; ay = ax * sa * dir + ay * ca; ax = x; }
          if (spinB) { const x = bx * ca - by * sa * dir; by = bx * sa * dir + by * ca; bx = x; }
          const x = ox + (ax + (bx - ax) * e) * sx;
          const y = oy + (ay + (by - ay) * e) * sy;
          j ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
        }
        ctx.stroke();
      }
    }
  }

  window.LineFigures = { Plate, clamp, smooth };
})();
