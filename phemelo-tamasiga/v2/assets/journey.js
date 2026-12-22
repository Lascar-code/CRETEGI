/* The journey: what the lines are at every point of the page.

   The page scrolls as any page does. Captions in index.html carry a data-cue. Each cue names
   a view in VIEWS below, and between two captions the view is blended. To move a stop, move
   its caption; to change what is seen there, change its view.

   Opening: the page starts in a power cut. Holding the button brings the current back, and
   so does scrolling, waiting a few seconds, or simply asking for reduced motion. */
(() => {
  "use strict";

  const root = document.documentElement;
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const canvas = $("#field"), G = window.FIELD_GEO;
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const mix = (a, b, t) => a + (b - a) * t;
  const ease = (t) => t * t * (3 - 2 * t);
  const KM = 1 / 40 / 111.32;             /* one kilometre in map units */

  const light = () => { root.classList.remove("dark"); root.classList.add("lit"); };
  const giveUp = () => { light(); root.classList.add("still"); canvas?.remove(); };
  if (!canvas || !window.LineField || !G) return giveUp();
  const { make, lookFrom, project } = window.LineField;

  /* ---- the route ----------------------------------------------------------------- */

  const along = (km) => {
    const f = clamp(km / G.total) * 511, a = Math.min(510, Math.floor(f)), q = f - a, A = G.track[a], B = G.track[a + 1];
    const [x, y, dx, dy] = A.map((v, i) => mix(v, B[i], q)), l = Math.hypot(dx, dy);
    return { x, y, dx: dx / l, dy: dy / l };
  };
  const read = (list, km) => {
    const f = clamp(km / 10, 0, list.length - 1.001), a = Math.floor(f);
    return mix(list[a], list[a + 1], f - a);
  };
  const hill = (km, from, to) => { let s = 0, n = 0; for (let d = from; d <= to; d += 15) { s += read(G.shown, km + d); n++; } return s / n; };
  const lonlat = ([x, y]) => [20 + x * 40 / Math.cos(y * 40 * Math.PI / 180), y * 40];
  const world = (lon, lat) => [(lon - 20) * Math.cos(lat * Math.PI / 180) / 40, lat / 40];
  const KOLWEZI = G.stops.Kolwezi;
  /* the first stretch is known to be 1,700 km long; the drawn curve is a little shorter */
  const told = (km) => (km < KOLWEZI ? km * 1700 / KOLWEZI : 1700 + km - KOLWEZI);
  const PIT = world(25.78, -10.42);

  /* ---- views ----------------------------------------------------------------------- */

  let W = 1, H = 1, dpr = 1, beside = true;

  const map = (wide, tall) => () => {
    const v = { scene: 1, x: .03, y: .12, pitch: 1.12, heading: 0, fov: .66, up: 40, rings: [0, 0], path: [0, 0], wires: 0, sky: 0, towers: 0, pit: 0, sun: [.2, .4, 0], ...(beside ? wide : tall) };
    v.far = (v.span ?? 1.9) / (2 * Math.tan(v.fov / 2) * (beside ? 1 : W / H));
    return v;
  };
  const fly = (o, tall) => () => ({ scene: 2, off: 9, far: 58, pitch: .17, yaw: 0, lift: 19, fov: beside ? .95 : 1.08, up: 24, rings: [1, 1], path: [1, 0], wires: 1, sky: 1, towers: 0, pit: 0, sun: [.2, .4, 0], shift: [0, 0], ...o, ...(beside ? {} : { off: (o.off ?? 9) * .45, ...tall }) });

  const VIEWS = {
    face: () => ({ scene: 0 }),
    dusk: () => ({ scene: 0 }),
    continent: map({ span: 2.3, shift: [.42, -.06] }, { span: 1.92, y: .16, shift: [0, .32] }),
    people: map({ span: 2.02, x: .05, y: 0, shift: [.38, 0], rings: [1, 0] }, { span: 1.84, y: .02, shift: [0, .34], rings: [1, 0] }),
    line: map({ span: 1.22, x: .08, y: -.40, pitch: 1.0, shift: [.34, 0], rings: [.4, 0], path: [1, 1] }, { span: 1.0, x: .1, y: -.42, pitch: 1.08, shift: [0, .46], rings: [.4, 0], path: [1, 1] }),
    inga: fly({ km: 40, off: 10, up: 22 }),
    debt: fly({ km: 500, off: 7, far: 48, pitch: .13, lift: 16, up: 30 }),
    kasai: fly({ km: 1010, off: -9, far: 60, pitch: .2, lift: 17, up: 28 }),
    kolwezi: fly({ km: 1560, off: -22, far: 215, pitch: .56, yaw: .28, lift: 10, fov: .8, up: 20, pit: 1, rings: [1, .999], shift: [.26, .1] }, { off: -20, far: 330, fov: .86, shift: [.04, .3] }),
    copperbelt: fly({ km: 1930, off: -9, far: 56, pitch: .16, lift: 17 }),
    lusaka: fly({ km: 2225, off: 10, far: 60, pitch: .18, lift: 18 }),
    kariba: fly({ km: 2392, off: -11, far: 66, pitch: .17, lift: 21, up: 22 }),
    dawn: fly({ km: 3004, off: 9, far: 56, pitch: .12, lift: 16, sun: [.45, .42, .125] }, { sun: [.36, .4, .125] }),
    noon: fly({ km: 3052, off: 9, far: 58, pitch: .14, lift: 17, sun: [.45, .3, 2.3] }),
    matimba: fly({ km: 3227, off: -9, far: 60, pitch: .16, lift: 17, sun: [.84, .32, .86] }, { sun: [.9, .3, .8] }),
    coal: fly({ km: 3520, off: -6, far: 150, pitch: .2, lift: 17, yaw: -.1, fov: .8, up: 15, towers: 1, sun: [.7, .43, .125] }, { far: 205, fov: .9, sun: [.74, .36, .11] }),
    home: fly({ km: 3075, off: 60, far: 52, pitch: .05, lift: 9, up: 12, wires: 0, rings: [0, 1], fov: .9, shift: [0, -.3] })
  };

  const LOG = ["far", "lift"], PLAIN = ["km", "off", "pitch", "yaw", "fov", "up", "wires", "sky", "towers", "pit", "x", "y", "heading"], LISTS = ["rings", "path", "shift"];
  const blend = (a, b, t) => {
    const v = { scene: a.scene };
    for (const k of PLAIN) if (k in a && k in b) v[k] = mix(a[k], b[k], t);
    for (const k of LOG) if (k in a && k in b) v[k] = Math.exp(mix(Math.log(a[k]), Math.log(b[k]), t));
    for (const k of LISTS) if (a[k] && b[k]) v[k] = a[k].map((x, i) => mix(x, b[k][i], t));
    return v;
  };

  /* ---- setting up -------------------------------------------------------------------- */

  const hero = $("#top"), night = $("#research"), contact = $("#contact"), art = $("#portrait");
  const cues = $$("[data-cue]").map((el) => ({ el, name: el.dataset.cue, at: 0 })).filter((c) => VIEWS[c.name]);
  const sheets = $$(".paper"), about = $("#about");
  let solid = sheets;                     /* what covers the picture completely */
  const box = { x: 0, y: 0, w: 1, h: 1 }, near = { ...box };
  let foot = [0, 0, 0, 0], field, ids, view = {}, flying = false, nightTop = 0, contactTop = 0, heroH = 1, menuH = 64, homeY = 0;

  const load = (src) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });

  /* Where the portrait sits: beside the text, or above it. */
  const frame = () => {
    const bar = menuH = $("#bar").offsetHeight;
    if (beside) {
      const text = Math.max(0, ...$$(".hero-lede, .hero-posts").map((e) => e.getBoundingClientRect().right));
      const h = Math.max(H * 1.12, 640), w = h * .8;
      Object.assign(box, { w, h, x: Math.min(Math.max(W - w * .985, text - w * .03), W - w * .735), y: bar * .55 });
      const clear = Math.max(text, $(".essay").getBoundingClientRect().right);
      foot = [H * 2, H * 3, clear - 10, clear + 150];
    } else {
      const tall = innerHeight < 480 ? innerHeight * .52 : clamp(Math.min(.56 * innerHeight, 1.12 * W), 330, 720), w = Math.min(W * 1.12, tall * 1.02);
      root.style.setProperty("--art", tall.toFixed(0) + "px");
      Object.assign(box, { w, h: w * 1.25, x: W / 2 - w * .455, y: bar * .7 + tall * .02 });
      foot = [box.y + tall * .68, box.y + tall * .97, -9e3, -8e3];
      const big = Math.max(W * 1.42, H * .74);
      Object.assign(near, { w: big, h: big * 1.25, x: W / 2 - big * .455, y: H * .1 });
    }
    for (const k of ["x", "y", "w", "h"]) root.style.setProperty("--p" + k, box[k].toFixed(1) + "px");
  };

  let sharp = 1;                          /* lowered if the device cannot keep up */
  const measure = () => {
    W = root.clientWidth;
    H = canvas.clientHeight || innerHeight;
    beside = W > 900;
    dpr = Math.min(devicePixelRatio || 1, 2, Math.sqrt(5.2e6 / (W * H))) * sharp;
    const w = Math.round(W * dpr), h = Math.round(H * dpr);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    frame();
    solid = beside ? sheets : [about, ...sheets];
    const y = scrollY;
    nightTop = night.getBoundingClientRect().top + y;
    contactTop = contact.getBoundingClientRect().top + y;
    heroH = hero.offsetHeight;
    const hut = $(".hut").getBoundingClientRect();
    homeY = hut.top + y + hut.height * 330 / 360;      /* the ground the last house stands on */
    for (const c of cues) {
      const say = $(".say", c.el) || c.el, r = say.getBoundingClientRect();
      /* a view is reached when its caption is mid-screen, or on small screens at the bottom */
      c.at = beside || !$(".say", c.el) ? r.top + y + r.height / 2 - innerHeight * .52 : r.bottom + y - innerHeight * .955;
      if (c.name === "face") c.at = 0;
      if (c.name === "dusk") c.at = nightTop;
      if (c.name === "home") c.at = contactTop - innerHeight;
    }
    for (let i = 1; i < cues.length; i++) cues[i].at = Math.max(cues[i].at, cues[i - 1].at + 1);
  };

  /* ---- power ----------------------------------------------------------------------------- */

  const hold = $("#hold"), hertz = $("#hertz"), trace = $("#hold path");
  const power = { level: root.classList.contains("dark") ? 0 : 1, lit: !root.classList.contains("dark"), held: false, alone: false };
  const flood = { x: 0, y: 0, r: 0, from: 0, to: 0, began: -1, day: power.lit ? 1 : 0 };
  const touch = { x: 0, y: 0, on: 0, want: 0, moved: 0 };
  const turn = { x: 0, y: 0, wx: 0, wy: 0 };
  let photo = false;

  const flips = (list, x, y, speed) => list.forEach((el) => {
    const r = el.getBoundingClientRect();
    el.style.setProperty("--d", Math.round(Math.hypot(r.left + Math.min(r.width, 300) / 2 - x, r.top + r.height / 2 - y) / speed) + "ms");
  });
  const spread = (x, y, now) => {
    flood.x = x; flood.y = y; flood.began = now;
    flood.to = Math.hypot(Math.max(x, W - x), Math.max(y, H - y)) + 20;
    return flood.to / 1000;               /* px per ms */
  };

  const ignite = (now) => {
    if (power.lit) return;
    power.lit = true;
    power.level = 1;
    const r = (hold.offsetParent ? hold : hero).getBoundingClientRect();
    const speed = spread(r.left + r.width / 2, clamp(r.top + r.height / 2, 0, H), now);
    flips([...$$(".hero-under, #photo-toggle"), $("#bar")], flood.x, flood.y, speed);
    /* an ink copy of the name, uncovered exactly as far as the light has reached */
    const name = $("#name");
    flood.twin = name.cloneNode(true);
    flood.twin.removeAttribute("id");
    flood.twin.setAttribute("aria-hidden", "true");
    flood.twin.className = "twin";
    name.after(flood.twin);
    const n = name.getBoundingClientRect();
    flood.dx = flood.x - n.left; flood.dy = flood.y - n.top;
    light();
    try { sessionStorage.setItem("power", "on"); } catch { /* private windows */ }
    if (power.held) navigator.vibrate?.(16);
  };
  if (hold) {
    const down = (e) => { if (e.button) return; power.held = true; hold.classList.add("is-held"); hold.setPointerCapture?.(e.pointerId); wake(); };
    const up = () => { power.held = false; hold.classList.remove("is-held"); };
    hold.addEventListener("pointerdown", down);
    for (const e of ["pointerup", "pointercancel", "lostpointercapture"]) hold.addEventListener(e, up);
    hold.addEventListener("contextmenu", (e) => e.preventDefault());
    hold.addEventListener("keydown", (e) => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); power.held = true; hold.classList.add("is-held"); wake(); } });
    hold.addEventListener("keyup", up);
    hold.addEventListener("blur", up);
    /* screen readers press buttons without holding them */
    hold.addEventListener("click", (e) => { if (e.detail === 0 && !power.held) { power.alone = true; wake(); } });
  }

  /* ---- the photograph ------------------------------------------------------------------------ */

  const toggle = $("#photo-toggle");
  let shot;
  const develop = async (on) => {
    photo = on;
    if (!shot) {                           /* fetched only when someone asks for it */
      shot = new Image();
      shot.className = "hero-shot";
      shot.alt = "";
      shot.src = "assets/portrait-cutout.webp";
      art.append(shot);
      try { await shot.decode(); } catch { /* it appears when it can */ }
      void shot.offsetWidth;
    }
    root.classList.toggle("shows-photo", photo);
    toggle.setAttribute("aria-pressed", on);
    const [long, short] = toggle.children;
    long.textContent = on ? "Back to the engraving" : "See the photograph";
    short.textContent = on ? "Engraving" : "Photo";
    wake();
  };
  toggle?.addEventListener("click", () => develop(!photo));

  /* ---- pointer ---------------------------------------------------------------------------------- */

  const fine = matchMedia("(hover: hover) and (pointer: fine)");
  addEventListener("pointermove", (e) => {
    touch.x = e.clientX; touch.y = e.clientY; touch.want = 1; touch.moved = performance.now();
    if (e.pointerType === "mouse") { turn.wx = (e.clientX / W - .5) * .17; turn.wy = (e.clientY / H - .5) * .05; }
    if (picking() && e.pointerType === "mouse") pick(e.clientX, e.clientY, e.target);
    wake();
  }, { passive: true });
  document.addEventListener("pointerleave", () => { touch.want = 0; });

  /* ---- a country's numbers ------------------------------------------------------------------------- */

  const chooser = $("#country"), told_ = $("#country-told");
  let picked = 0;
  const said = told_?.innerHTML;
  const picking = () => view.scene === 1 && view.next !== 0 && view.rings?.[0] > .3 && view.path[1] < .5;
  const choose = (k, from) => {
    if (k === picked) return;
    picked = k;
    if (chooser && from !== "list") chooser.value = k || "";
    if (!k) told_.innerHTML = said;
    else {
      const [name, share, off] = G.countries[k - 1];
      const some = off >= .1 ? `${off.toLocaleString("en", { minimumFractionDigits: 1 })} million people do not.` : "Fewer than 100,000 people do not.";
      told_.innerHTML = `<b>${name}</b> ${share >= 99.5 ? "Practically everyone has electricity." : `${share.toLocaleString("en", { maximumFractionDigits: 1 })}% have electricity. ${some}`}`;
    }
    wake();
  };
  const pick = (cx, cy, target) => {
    if (!ids || target?.closest?.(".say, .bar, a, button, select")) return;
    const p = view.look?.ground(cx / W * 2 - 1, 1 - cy / H * 2);
    if (!p) return choose(0);
    const [lon, lat] = lonlat(p), x = Math.floor((lon + 26) * 4), y = Math.floor((60 - lat) * 4);
    choose(x >= 0 && x < 336 && y >= 0 && y < 392 ? ids[(y * 336 + x) * 4] : 0);
  };
  night.addEventListener("click", (e) => { if (picking()) pick(e.clientX, e.clientY, e.target); });
  chooser?.addEventListener("change", () => choose(+chooser.value, "list"));

  /* ---- what is seen now ------------------------------------------------------------------------------- */

  let at = 0, first = true;
  const where = () => {
    const y = scrollY;
    let k = 0;
    while (k < cues.length - 2 && cues[k + 1].at <= y) k++;
    const t = clamp((y - cues[k].at) / (cues[k + 1].at - cues[k].at));
    return k + mix(t, ease(t), .6);
  };

  const flyCam = (v) => {
    const p = along(v.km), up = .001 * v.up, back = v.far * Math.cos(v.pitch);
    let z = hill(v.km, -60, 90) * up + v.lift;
    const eye = z + v.far * Math.sin(v.pitch), under = Math.max(read(G.shown, v.km - back), read(G.shown, v.km - back + 14)) * up;
    z += Math.max(0, under + 8 - eye);
    return { x: p.x + p.dy * v.off * KM, y: p.y - p.dx * v.off * KM, z: z * KM, far: v.far * KM, pitch: v.pitch, heading: Math.atan2(p.dx, p.dy) + v.yaw, fov: v.fov, shift: v.shift };
  };

  const compose = (now, dt) => {
    const goal = calm.matches ? Math.round(where()) : where();
    at = first || calm.matches || Math.abs(goal - at) > 1.7 ? goal : at + (goal - at) * (1 - Math.exp(-dt * 7.5));
    if (Math.abs(goal - at) < .0004) at = goal;
    first = false;
    const k = Math.min(cues.length - 2, Math.floor(at)), t = at - k;
    const A = VIEWS[cues[k].name](), B = VIEWS[cues[k + 1].name]();
    const same = A.scene === B.scene;
    let v, cam;
    if (A.scene === 0 && B.scene === 0) v = { scene: 0 };
    else if (A.scene === 0) { v = { ...B, scene: 0 }; cam = B; }
    else if (same) { v = blend(A, B, t); cam = v.scene === 2 ? flyCam(v) : v; }
    else {                                  /* the dive: pan and zoom arrive together */
      v = blend(A, B, t);
      v.km = B.km;
      v.off = B.off;
      const b = flyCam(B), far = Math.exp(mix(Math.log(A.far), Math.log(b.far), t)), w = (far - b.far) / (A.far - b.far);
      cam = { x: mix(b.x, A.x, w), y: mix(b.y, A.y, w), z: b.z * (1 - w), far, pitch: mix(A.pitch, b.pitch, ease(t)), heading: mix(0, b.heading, ease(t)), fov: mix(A.fov, b.fov, t), shift: A.shift.map((s) => s * (1 - ease(t))) };
      v.wires = clamp((t - .86) / .14);
      v.path = [1, 1 - clamp((t - .55) / .35)];
      v.rings = [mix(A.rings[0], B.rings[0], t), clamp((t - .5) / .4)];
      v.sky = clamp((t - .6) / .4);
    }
    v.next = B.scene;
    v.t = t;
    const look = cam ? lookFrom(cam, W / H) : null;
    v.look = look;

    /* daylight: a boundary in the page, and a disc of sun */
    const y = scrollY, edge = nightTop - y;
    let sun = [flood.x, flood.y, flood.r, 1];
    if (A.sun && B.sun && !flood.r) {
      const [ra, rb] = [A.sun[2], B.sun[2]], g = rb > ra * 4 ? t * t : ra > rb * 4 ? 1 - (1 - t) * (1 - t) : t;
      sun = [mix(A.sun[0], B.sun[0], t) * W, mix(A.sun[1], B.sun[1], t) * H, mix(ra, rb, g) * Math.max(W, H), 1];
    }
    const past = y > contactTop - H;
    const base = past ? [-9, 0, homeDay, .5] : edge > -2 ? [edge * dpr, flood.day, 0, .5] : [-9, 0, 0, .5];
    v.day = (px, py) => Math.max(py * dpr < base[0] ? base[1] : base[2], Math.hypot(px - sun[0], py - sun[1]) < sun[2] ? 1 : 0);

    /* on small screens the picture scrolls away with the opening, then waits for the night */
    const again = !beside && y >= heroH, rise = !beside && !again ? -y : 0, b = again ? near : box, f = again ? [H * 2, H * 3, foot[2], foot[3]] : foot;
    const s = {
      uView: [canvas.width, canvas.height], uPx: dpr, uTime: calm.matches ? 0 : (now / 1000) % 1000,
      uA: A.scene, uB: B.scene, uT: same ? 0 : A.scene === 0 ? clamp(t * 1.04) : clamp((t - .28) / .68),
      uBox: [b.x * dpr, (b.y + rise) * dpr, b.w * dpr, b.h * dpr],
      uFoot: [(f[0] + rise) * dpr, (f[1] + rise) * dpr, f[2] * dpr, f[3] * dpr],
      uTurn: [turn.x, turn.y], uPower: power.level, uShape: 1,
      uTouch: [touch.x * dpr, touch.y * dpr, touch.on * (1 - clamp(power.level * 3))],
      uEdge: base, uSun: [sun[0] * dpr, sun[1] * dpr, sun[2] * dpr, 1],
      uVP: look ? look.m : new Float32Array(16),
      uUp: v.up ?? 20, uMapUp: v.up ?? 40, uMapSeen: 1, uPick: picking() ? picked : 0, uGlow: 1,
      uFrom: 0, uSide: 1, uWide: 20, uNear: .0003, uClose: .0125, uLift: 1,
      uPit: [PIT[0], PIT[1], .0165, .0078 * (v.pit ? ease(clamp(v.pit)) : 0)],
      uSky: [past ? (homeY - y) * dpr : look ? (1 - look.horizon) / 2 * canvas.height : 0, v.sky ?? 0],
      uRing: [beside ? 7.5 : 5.2, v.rings?.[0] >= 1 ? 1 : ease(v.rings?.[0] ?? 0), v.rings?.[1] ?? 0, A.scene === 0 ? 0 : Math.min(1, .25 + (v.rings?.[0] ?? 0))],
      uTop: A.scene === 0 ? [menuH * .6 * dpr, menuH * .96 * dpr] : [-2, -1],
      /* the contact page keeps a clear ground behind its words */
      uClear: past ? (beside ? [canvas.width * .52, canvas.width * .74] : [1e6, 2e6]) : [-2, -1],
      uOrigin: [.1, -.12], uGrow: 1, uGap: 46, uTall: .0031, uSwitch: KOLWEZI, uFlow: calm.matches ? 0 : 1,
      lines: past ? 0 : 1, wires: v.wires ?? 0, towers: v.towers ?? 0,
      paths: { route: { drawn: v.path?.[0] ?? 0, seen: (v.path?.[1] ?? 0) * (A.scene === 0 ? 0 : 1), thick: beside ? 2.4 : 2, flow: 1 } }
    };
    if (v.towers) s.uGrow = ease(clamp(v.towers));
    if (cam && B.scene === 2) {
      const tall = cam.z + cam.far * Math.sin(cam.pitch), ground = v.km != null ? hill(v.km, -60, 60) * .001 * KM * (v.up ?? 20) : 0;
      const low = Math.min(1.5, cam.pitch + cam.fov / 2 - (cam.shift[1] || 0) * .4), ahead = (tall - ground) / Math.tan(low) / KM, spread_ = Math.tan(cam.fov / 2) * W / H;
      const start = Math.max(1, ahead * .8 - 8);
      s.uFrom = v.km - cam.far * Math.cos(cam.pitch) / KM + start;
      s.uSide = spread_ * 1.5 + .12;
      s.uWide = Math.hypot(start, tall / KM) * spread_ * 1.35 + 26 + Math.abs(v.off) * 1.2;
      s.uNear = look.near * 1.05;
    }
    view = v;
    return s;
  };

  /* ---- things in the page that follow the picture ------------------------------------------------------- */

  const bar = $("#bar"), hud = $("#hud"), pins = $$("#pins > *").map((el) => ({ el, p: along(G.stops[el.dataset.at]) }));
  const out = { km: $("#hud-km"), place: $("#hud-place"), high: $("#hud-high"), dot: $("#hud-dot") };
  let was = {};
  const once = (key, value, fn) => { if (was[key] !== value) { was[key] = value; fn(value); } };

  const follow = () => {
    if (photo && scrollY > nightTop - innerHeight * (beside ? .9 : 1.6)) develop(false);
    const over = solid.find((el) => { const r = el.getBoundingClientRect(); return r.top <= 30 && r.bottom > 30; });
    once("bar", over ? "paper" : view.day(W * .8, 30) ? "sky" : "ink", (v) => { bar.dataset.over = v; });
    flying = (view.scene === 2 || (view.next === 2 && view.t > .93)) && scrollY < contactTop - innerHeight;
    const covered = solid.some((el) => { const r = el.getBoundingClientRect(); return r.top < innerHeight * .5 && r.bottom > 90; });
    once("hud", flying && !covered, (v) => hud.classList.toggle("on", v));
    if (flying) {
      const p = along(view.km), place = G.places.findLast((q) => q[0] <= view.km) || G.places[0];
      once("km", Math.round(told(view.km) / 5) * 5, (v) => { out.km.textContent = v.toLocaleString("en"); });
      once("place", place[1] + ", " + place[2], (v) => { out.place.textContent = v; });
      once("high", Math.round(read(G.profile, view.km) / 50) * 50, (v) => { out.high.textContent = v.toLocaleString("en") + " m above sea level"; });
      out.dot.setAttribute("transform", `translate(${(p.x * 100).toFixed(2)} ${(-p.y * 100).toFixed(2)})`);
      once("tone", view.day(beside ? W - 90 : W * .25, 120), (v) => { hud.dataset.over = v ? "sky" : "ink"; });
    }
    const seen = view.scene === 1 && view.path ? clamp((view.path[0] * view.path[1] - .55) / .4) * (view.next === 2 ? clamp(1 - view.t * 3) : 1) : 0;
    once("pins", seen > .01, (v) => { $("#pins").classList.toggle("on", v); });
    if (seen > .01) for (const { el, p } of pins) {
      const [x, y] = project(view.look.m, [p.x, p.y, 0]);
      el.style.transform = `translate(${((x + 1) / 2 * W).toFixed(1)}px, ${((1 - y) / 2 * H).toFixed(1)}px)`;
      el.style.opacity = seen;
    }
  };

  /* ---- the last house ------------------------------------------------------------------------------------------- */

  const lamp = $("#lamp");
  let homeDay = 0;
  lamp?.addEventListener("click", () => {
    const on = !lamp.classList.contains("is-on");
    lamp.classList.toggle("is-on", on);
    $("span", lamp).textContent = on ? "Switch off the light" : "Switch on the light";
    const r = $("#window").getBoundingClientRect(), now = performance.now();
    const speed = spread(r.left + r.width / 2, r.top + r.height / 2, now);
    flips($$("#contact .flip, .foot, #bar"), flood.x, flood.y, speed);
    contact.classList.toggle("is-lit", on);
    $(".foot").classList.toggle("is-lit", on);
    flood.home = on ? 1 : -1;
    if (calm.matches) { homeDay = on ? 1 : 0; flood.began = -1; flood.r = 0; }
    navigator.vibrate?.(8);
    wake();
  });

  /* ---- the loop --------------------------------------------------------------------------------------------------- */

  let queued = 0, last = 0, quiet = 0, slow = 0, frames = 0, skip = false;
  const wake = () => { quiet = performance.now(); queued ||= requestAnimationFrame(tick); };

  function tick(now) {
    queued = 0;
    if (!field) return;
    /* nothing to show behind a full page of paper */
    if (solid.some((el) => { const r = el.getBoundingClientRect(); return r.top <= 0 && r.bottom >= innerHeight; })) {
      follow();
      last = 0;
      first = true;                        /* no catching up when the picture returns */
      return;
    }
    const idle = now - quiet > 1600 && power.lit && flood.began < 0;
    skip = idle && !skip;
    if (skip) { queued = requestAnimationFrame(tick); return; }
    const dt = Math.min(.06, (now - last) / 1000 || .016);
    if (last && now - last < 200 && !idle) {
      slow = slow * .92 + (now - last) * .08;
      if (++frames > 50 && slow > 30 && sharp > .56 && !window.KEEP_SHARP) { sharp *= .8; frames = 0; slow = 16; field.detail(sharp < .7 ? 280 : 340); measure(); }
    }
    last = now;

    if (!power.lit) {
      const rate = power.alone ? 1 / 1.15 : power.held ? 1 / 1.75 : -1 / 2.1;
      power.level = clamp(power.level + rate * dt);
      once("hz", (50 * (1 - Math.pow(1 - power.level, 1.7))).toFixed(2), (v) => { hertz.textContent = v + " Hz"; });
      const a = 13 * Math.sin(Math.PI * clamp(power.level * .85 + .02));
      let d = "";
      for (let x = 0; x <= 60; x += 3) d += (x ? "L" : "M") + x + " " + (30 + a * Math.sin(x / 60 * Math.PI * 4 - now / 70) * Math.sin(x / 60 * Math.PI)).toFixed(1);
      trace?.setAttribute("d", d);
      hold.style.setProperty("--level", power.level.toFixed(3));
      if (power.level >= 1) ignite(now);
    }
    if (flood.began >= 0) {
      const t = clamp((now - flood.began) / 1000), e = t;
      const closing = flood.home === -1;
      flood.r = closing ? flood.to * (1 - e) : flood.to * e;
      if (closing) homeDay = 0;
      if (flood.twin) flood.twin.style.clipPath = `circle(${flood.r}px at ${flood.dx}px ${flood.dy}px)`;
      if (t >= 1 && flood.twin) { flood.twin.remove(); flood.twin = null; root.classList.add("day"); }
      if (t >= 1) { if (flood.home) homeDay = closing ? 0 : 1; else flood.day = 1; flood.began = -1; flood.r = 0; }
    }
    touch.on += ((performance.now() - touch.moved < 1400 ? touch.want : 0) - touch.on) * (1 - Math.exp(-dt * 6));
    const sway = calm.matches || photo ? 0 : 1, scrolled = clamp(scrollY / (H * 1.6));
    const tx = sway * ((fine.matches && touch.moved ? turn.wx : Math.sin(now / 1900) * .055) + scrolled * .05), ty = sway * (fine.matches ? turn.wy : 0);
    turn.x += (tx - turn.x) * (1 - Math.exp(-dt * 4));
    turn.y += (ty - turn.y) * (1 - Math.exp(-dt * 4));

    field.draw(compose(now, dt));
    follow();
    if (!calm.matches) queued = requestAnimationFrame(tick);
  }

  /* ---- begin ------------------------------------------------------------------------------------------------------------ */

  (async () => {
    const maps = {};
    await Promise.all(Object.entries(window.FIELD_MAPS).map(async ([k, src]) => { maps[k] = await load(src); }));
    const c = document.createElement("canvas");
    Object.assign(c, { width: 336, height: 392 });
    const cx = c.getContext("2d", { willReadFrequently: true });
    cx.imageSmoothingEnabled = false;
    cx.drawImage(maps.ids, 0, 0);
    ids = cx.getImageData(0, 0, 336, 392).data;

    const seg = [];
    for (let i = 0; i < 511; i++) seg.push(G.track[i][0], G.track[i][1], 0, i / 511, G.track[i + 1][0], G.track[i + 1][1], 0, (i + 1) / 511);
    const towers = G.stations.flatMap(([, mw, x, y], i) => [x, y, 15 * Math.sqrt(mw / 4800) * KM, i / 12]);
    field = make(canvas, maps, { track: new Float32Array(G.track.flat()), total: G.total, people: new Float32Array(G.people.flat()), paths: { route: new Float32Array(seg) } }, new Float32Array(towers));
    if (!field) return giveUp();
    if (chooser) {
      G.countries.map((q, i) => [q[0], i + 1]).sort((a, b) => a[0].localeCompare(b[0])).forEach(([name, k]) => chooser.append(new Option(name, k)));
    }
    canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); giveUp(); });

    measure();
    if (!power.lit && (calm.matches || scrollY > H * .4)) { power.lit = true; power.level = 1; flood.day = 1; light(); }
    if (power.lit) root.classList.add("day");
    document.fonts?.ready.then(() => { measure(); wake(); });
    let width = innerWidth;
    new ResizeObserver(() => { measure(); wake(); }).observe($("#main"));
    addEventListener("resize", () => { if (innerWidth !== width || beside) { width = innerWidth; } measure(); wake(); });
    addEventListener("scroll", () => { if (!power.lit && scrollY > 24) power.alone = true; wake(); }, { passive: true });
    calm.addEventListener("change", () => { first = true; wake(); });
    document.addEventListener("visibilitychange", () => { last = 0; if (!document.hidden) wake(); });
    root.classList.add("drawn");
    wake();
    if (!power.lit) setTimeout(() => { power.alone = true; wake(); }, 9000);
    window.journey = { wake, measure, get view() { return view; }, get at() { return at; } };
  })().catch((err) => { console.warn("The line field is unavailable, showing still pictures.", err); giveUp(); });
})();
