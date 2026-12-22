/* The engraved portrait.

   A banknote engraver draws a face with nothing but parallel lines: dark areas get
   thick lines, light areas thin ones, and every line bends around the form beneath it.
   This shader does the same. It reads two small maps (tone and form, see
   portrait-map.js) and draws the lines from them at whatever size the page needs.

   Looking closer (pointer, touch or the button) thickens the lines until they close up
   into the photograph itself.

   Nothing runs when nothing changes: frames are only drawn during the opening, while
   scrolling, and while the pointer is over the portrait. */
(() => {
  "use strict";

  const host = document.getElementById("portrait");
  const button = document.getElementById("photo-toggle");
  if (!host || !window.PORTRAIT_MAP) return;

  const LINES = 222;                       /* lines from the top of the photo to the bottom */
  const PHOTO = "assets/portrait-cutout.webp";
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  const hover = matchMedia("(hover: hover) and (pointer: fine)");

  const VERT = `#version 300 es
    in vec2 at; void main() { gl_Position = vec4(at, 0.0, 1.0); }`;

  const FRAG = `#version 300 es
    precision highp float;
    uniform vec2 size;        /* canvas, device pixels */
    uniform vec4 box;         /* where the photo sits: left, top, width, height */
    uniform vec4 fade;        /* left fade from/to (photo widths), bottom fade from/to (pixels) */
    uniform vec4 field;       /* where the background lines fade in, photo widths: above and below the text line */
    uniform float split;      /* that line, in pixels. Small text keeps a clear ground */
    uniform float lines, start, flatten, leave, whole, clock, ready;
    uniform vec3 lens;        /* pointer x, y, strength */
    uniform float reach;
    uniform vec3 ink;
    uniform sampler2D tone, form, photo;
    out vec4 color;

    float ease(float a, float b, float v) { float t = clamp((v - a) / (b - a), 0.0, 1.0); return t * t * (3.0 - 2.0 * t); }

    void main() {
      vec2 p = vec2(gl_FragCoord.x, size.y - gl_FragCoord.y);
      vec2 uv = (p - box.xy) / box.zw;
      vec2 edge = clamp(uv, 0.0, 1.0);

      /* the current arrives from the left */
      float on = ease(0.0, 1.0, (start * 1.6 - p.x / size.x) / 0.6);
      float live = on * (1.0 - flatten);

      /* form: bend the line. Quadratic sampling keeps the small relief map smooth. */
      vec2 px = 0.5 / vec2(160.0, 200.0);
      float relief = 0.25 * (texture(form, edge + px * vec2(1, 1)).r + texture(form, edge + px * vec2(-1, 1)).r
                           + texture(form, edge + px * vec2(1, -1)).r + texture(form, edge - px).r);
      float pitch = box.w / lines;
      float bend = 0.034 * box.w * relief * ease(-0.35, 0.2, uv.x) * live;
      bend += on * (1.0 - on) * 5.0 * pitch * sin(p.x / size.x * 46.0 - clock * 11.0);

      float phase = (p.y - box.y - bend) / pitch;
      float index = floor(phase);
      float off = abs(phase - index - 0.5);
      float soft = max(fwidth(phase), 0.0001) * 0.85;
      bool major = mod(index, 3.0) < 0.5;

      /* tone: how thick the line is here */
      bool inside = all(equal(uv, edge));
      float shade = inside ? texture(tone, uv).r : 0.0;
      /* as the page scrolls on, the picture lets go from the bottom up */
      float foot = 1.0 - ease(size.y * (1.0 - 0.55 * leave), size.y * (1.01 - 0.02 * leave), p.y);
      float body = ease(fade.x, fade.y, uv.x) * (1.0 - ease(fade.z, fade.w, p.y)) * foot;
      float cover = shade * body * live;

      /* closer: the line thickens into the photograph */
      float near = lens.z * (1.0 - ease(reach * 0.25, reach, distance(p, lens.xy)));
      float close = clamp(max(whole, near), 0.0, 1.0) * ready * live;
      vec4 shot = inside && close > 0.0 ? texture(photo, uv) : vec4(0.0);
      cover = mix(cover, 1.25 * body * step(0.02, shot.a), close * step(0.02, shot.a));

      float hair = major ? 0.075 : 0.0;
      float width = max(cover, hair * (1.0 - close * step(0.02, shade)));
      float mark = clamp((width * 0.5 - off) / soft + 0.5, 0.0, 1.0) * clamp(width * 30.0, 0.0, 1.0);

      vec2 span = mix(field.xy, field.zw, ease(split - 0.06 * size.y, split + 0.02 * size.y, p.y));
      float ground = mix(0.55, ease(span.x, span.y, uv.x) * 0.8, on);
      float seen = max(clamp(cover * 8.0, 0.0, 1.0), major ? ground * foot : 0.0);
      float a = mark * seen;
      a = mix(a, shot.a, ease(0.72, 1.0, close) * ease(0.7, 0.98, body) * step(0.02, shot.a));

      vec3 c = mix(ink, shot.rgb, ease(0.0, 0.5, close) * step(0.02, shot.a));
      color = vec4(c * a, a);
    }`;

  /* If anything here is unavailable the page falls back to a still engraving. */
  const still = () => {
    const img = new Image();
    img.src = "assets/portrait-engraved.webp";
    img.alt = "";
    img.className = "engraved-still";
    host.replaceChildren(img);
    host.classList.add("is-still");
    document.documentElement.classList.add("lit");
  };

  const canvas = document.createElement("canvas");
  const gl = canvas.getContext("webgl2", { alpha: true, premultipliedAlpha: true, antialias: false, powerPreference: "low-power" });
  if (!gl) return still();

  const compile = (type, src) => {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  };

  let program;
  try {
    program = gl.createProgram();
    gl.attachShader(program, compile(gl.VERTEX_SHADER, VERT));
    gl.attachShader(program, compile(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
  } catch (err) {
    console.warn("Portrait engraving unavailable, showing the still version.", err);
    return still();
  }
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(gl.getAttribLocation(program, "at"));
  gl.vertexAttribPointer(gl.getAttribLocation(program, "at"), 2, gl.FLOAT, false, 0, 0);

  const u = {};
  for (const name of ["size", "box", "fade", "field", "split", "lines", "start", "flatten", "leave", "whole", "clock", "ready", "lens", "reach", "ink", "tone", "form", "photo"]) {
    u[name] = gl.getUniformLocation(program, name);
  }
  gl.uniform1i(u.tone, 0);
  gl.uniform1i(u.form, 1);
  gl.uniform1i(u.photo, 2);
  gl.uniform3f(u.ink, 16 / 255, 22 / 255, 29 / 255);

  const texture = (unit, img, alpha) => {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    const f = alpha ? gl.RGBA : gl.RGB;
    gl.texImage2D(gl.TEXTURE_2D, 0, f, f, gl.UNSIGNED_BYTE, img);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, alpha ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    if (alpha) gl.generateMipmap(gl.TEXTURE_2D);
  };
  const load = (src) => new Promise((ok, no) => {
    const img = new Image();
    img.onload = () => ok(img);
    img.onerror = no;
    img.src = src;
  });

  const now = { start: 0, whole: 0, lens: 0, x: 0, y: 0, flatten: 0, leave: 0 };
  const goal = { whole: 0, lens: 0 };
  let ready = 0, began = 0, frame = 0, last = 0, box, dpr = 1, W = 0, H = 0, plain = null;

  const fitPlain = () => {
    if (plain) Object.assign(plain.style, { left: box.x + "px", top: box.y + "px", width: box.w + "px", height: box.h + "px" });
  };

  const layout = () => {
    const r = host.getBoundingClientRect();
    W = r.width;
    H = r.height;
    dpr = Math.min(devicePixelRatio || 1, 3, Math.sqrt(9e6 / (W * H)));
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    gl.viewport(0, 0, canvas.width, canvas.height);

    const beside = W > 900;                /* portrait beside the text, or above it */
    const copyRight = beside ? Math.max(...[...document.querySelectorAll(".hero-lede, .hero-posts")].map((el) => el.getBoundingClientRect().right)) - r.left : 0;
    let h, w, x, y;
    if (beside) {
      h = Math.max(H * 1.19, 620);
      w = h * 0.8;
      /* flush right, but clear of the text, and never so far that the face is cut */
      x = Math.min(Math.max(W - w * 0.985, copyRight - w * 0.03), W - w * 0.735);
      y = Math.min(H * 0.045, 44);
    } else {
      w = Math.min(W * 1.12, H * 1.02);
      h = w * 1.25;
      x = W / 2 - w * 0.455;
      y = Math.max(14, H * 0.035);
    }
    box = { x, y, w, h };
    fitPlain();
    gl.uniform2f(u.size, canvas.width, canvas.height);
    gl.uniform1f(u.lines, Math.round(Math.max(110, Math.min(LINES, h * dpr / 4.2))));
    gl.uniform4f(u.box, x * dpr, y * dpr, w * dpr, h * dpr);
    gl.uniform4f(u.fade, beside ? 0 : -0.2, beside ? 0.2 : -0.1, (beside ? H * 2 : H * 0.7) * dpr, (beside ? H * 3 : H * 0.985) * dpr);
    const text = document.querySelector(".hero-lede");
    const calmFrom = beside && text ? text.getBoundingClientRect().top - r.top : H * 4;
    const right = beside && text ? (text.getBoundingClientRect().right - x) / w : 0;
    gl.uniform4f(u.field, beside ? -0.62 : -2, beside ? 0.2 : -1, right + 0.02, Math.max(0.24, right + 0.2));
    gl.uniform1f(u.split, calmFrom * dpr);
    gl.uniform1f(u.reach, Math.max(120, w * 0.25) * dpr);
  };

  const paint = (time) => {
    gl.uniform1f(u.start, now.start);
    gl.uniform1f(u.flatten, now.flatten);
    gl.uniform1f(u.leave, now.leave);
    gl.uniform1f(u.whole, now.whole);
    gl.uniform1f(u.clock, time / 1000);
    gl.uniform1f(u.ready, ready);
    gl.uniform3f(u.lens, now.x * dpr, now.y * dpr, now.lens);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (plain) {
      const [all, spot] = plain.children;
      const shown = 1 - now.flatten;
      all.style.opacity = now.whole * shown;
      spot.style.opacity = now.lens * shown;
      spot.style.setProperty("--x", now.x - box.x + "px");
      spot.style.setProperty("--y", now.y - box.y + "px");
    }
  };

  const tick = (time) => {
    frame = 0;
    const dt = Math.min(64, time - last || 16);
    last = time;
    let busy = false;
    if (now.start < 1) {
      began ||= time;
      const t = Math.min(1, (time - began) / 2100);
      now.start = 1 - Math.pow(1 - t, 2.4);
      if (t >= 1) now.start = 1;
      busy = true;
    }
    for (const [key, rate] of [["whole", 0.0052], ["lens", 0.007]]) {
      const d = goal[key] - now[key];
      if (Math.abs(d) > 0.002) { now[key] += d * (1 - Math.exp(-rate * dt)); busy = true; }
      else now[key] = goal[key];
    }
    paint(time);
    if (busy) wake();
  };
  const wake = () => { frame ||= requestAnimationFrame(tick); };

  /* As the opening scrolls away the picture lets go from the bottom, then the lines go flat. */
  const onScroll = () => {
    if (calm.matches) return;
    const leave = Math.min(1, Math.max(0, scrollY / (H * 0.3)));
    const flatten = Math.min(1, Math.max(0, (scrollY - H * 0.22) / (H * 0.68)));
    if (leave === now.leave && flatten === now.flatten) return;
    Object.assign(now, { leave, flatten });
    wake();
  };

  /* The photograph is only fetched when the opening has finished or someone reaches for it. */
  let wanted;
  const fetchPhoto = () => wanted ||= load(PHOTO).then((img) => {
    try {
      texture(2, img, true);
      ready = 1;
    } catch (err) {
      /* Opened from disk, browsers will not hand photos to WebGL. Lay the photo over the
         lines instead: one copy for the whole picture, one that follows the pointer. */
      plain = document.createElement("div");
      plain.className = "photo-plain";
      img.alt = "";
      plain.append(img, img.cloneNode());
      host.append(plain);
      fitPlain();
    }
    wake();
  }).catch(() => { button?.remove(); });

  const show = (on) => {
    goal.whole = on ? 1 : 0;
    host.classList.toggle("shows-photo", on);
    if (button) {
      button.setAttribute("aria-pressed", on);
      const [long, short] = button.children;
      long.textContent = on ? "Back to the engraving" : "See the photograph";
      short.textContent = on ? "Engraving" : "Photo";
    }
    if (calm.matches) now.whole = goal.whole;
    fetchPhoto().then(wake);
  };

  Promise.all([load(window.PORTRAIT_MAP.tone), load(window.PORTRAIT_MAP.form)]).then(([tone, form]) => {
    texture(0, tone);
    texture(1, form);
    gl.uniform1i(u.photo, 0);              /* until the photo arrives */
    host.replaceChildren(canvas);
    layout();
    gl.uniform1i(u.photo, 2);
    if (calm.matches || scrollY > innerHeight * 0.6) now.start = 1;
    onScroll();
    wake();
    document.documentElement.classList.add("lit");
    setTimeout(fetchPhoto, 2600);

    if (button) {
      button.hidden = false;
      button.addEventListener("click", () => show(goal.whole === 0));
    }
    const stage = host.parentElement;
    const overFace = (e) => {
      const r = host.getBoundingClientRect();
      const x = e.clientX - r.left, y = e.clientY - r.top;
      now.x = x;
      now.y = y;
      return x > box.x + box.w * 0.08 && y > 0 && y < H;
    };
    if (hover.matches) {
      stage.addEventListener("pointermove", (e) => { goal.lens = overFace(e) ? 1 : 0; wake(); });
      stage.addEventListener("pointerleave", () => { goal.lens = 0; wake(); });
    }
    host.addEventListener("click", (e) => { if (overFace(e)) show(goal.whole === 0); });

    let width = innerWidth;
    new ResizeObserver(() => { layout(); paint(performance.now()); width = innerWidth; }).observe(host);
    addEventListener("scroll", onScroll, { passive: true });
    canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); still(); });
  }).catch(still);

  window.Portrait = { show };
})();
