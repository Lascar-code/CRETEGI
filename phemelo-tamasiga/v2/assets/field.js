/* The line field.

   Everything drawn on this site is drawn by one set of 222 lines. They are his face, then
   the African continent at night, then the ground under a power line. This file knows how
   to draw them; journey.js decides what they are at any moment.

   Ribbons are built in the vertex shader from two numbers (which line, how far along it),
   so there is no geometry to download and nothing to update when a shape changes. */
(() => {
  "use strict";

  const LINES = 222;
  const INK = [16, 22, 29], PAPER = [238, 235, 226], LIGHT = [237, 234, 225], LAMP = [255, 222, 160];
  const rgb = (c) => c.map((v) => v / 255);

  const COMMON = `#version 300 es
  precision highp float;
  precision highp int;
  precision highp sampler2D;
  uniform vec2 uView;      /* canvas, device pixels */
  uniform float uPx;       /* device pixels per CSS pixel */
  uniform float uTime;
  uniform vec4 uEdge;      /* night and day: boundary y, day above, day below, softness */
  uniform vec4 uSun;       /* a disc of daylight: x, y, radius, strength */
  uniform vec2 uClear;     /* no lines to the left of here */

  float ease(float a, float b, float v) { float t = clamp((v - a) / (b - a), 0.0, 1.0); return t * t * (3.0 - 2.0 * t); }
  /* 0 is night (ink ground, light lines), 1 is day (paper ground, ink lines) */
  float ground(vec2 p) {
    float g = mix(uEdge.y, uEdge.z, smoothstep(uEdge.x - uEdge.w, uEdge.x + uEdge.w, p.y));
    float s = uSun.z > 0.0 ? clamp(uSun.z - distance(p, uSun.xy) + 0.5, 0.0, 1.0) * uSun.w : 0.0;
    return max(g, s);
  }`;

  const WORLD = `
  uniform sampler2D tHeight, tLand, tLights, tRoute;
  uniform mat4 uVP;
  uniform float uTotal, uUp;    /* length of the route in km; how far the relief is raised */
  uniform vec4 uPit;            /* open pit: x, y, radius, depth */
  const float KM = 1.0 / 40.0 / 111.32;

  /* Equal-area (sinusoidal) map: one unit is 40 degrees. */
  vec2 geo(vec2 w) {
    float lat = w.y * 40.0;
    return vec2((20.0 + w.x * 40.0 / max(cos(radians(lat)), 0.2) + 26.0) / 84.0, (60.0 - lat) / 98.0);
  }
  float on(vec2 uv) { return step(0.0, uv.x) * step(uv.x, 1.0) * step(0.0, uv.y) * step(uv.y, 1.0); }
  float soft(sampler2D t, vec2 uv) {   /* cubic, in four taps, so magnified hills stay round */
    const vec2 size = vec2(956.0, 1115.0);
    vec2 st = uv * size - 0.5, i = floor(st), f = st - i, g = 1.0 - f;
    vec2 w0 = g * g * g / 6.0, w1 = (4.0 - 6.0 * f * f + 3.0 * f * f * f) / 6.0;
    vec2 w2 = (4.0 - 6.0 * g * g + 3.0 * g * g * g) / 6.0, w3 = f * f * f / 6.0;
    vec2 a = w0 + w1, b = w2 + w3;
    vec2 p = (i + w1 / a - 0.5) / size, q = (i + 1.0 + w3 / b + 0.5) / size;
    return a.y * (a.x * textureLod(t, p, 0.0).r + b.x * textureLod(t, vec2(q.x, p.y), 0.0).r)
         + b.y * (a.x * textureLod(t, vec2(p.x, q.y), 0.0).r + b.x * textureLod(t, q, 0.0).r);
  }
  float metres(vec2 w) { vec2 uv = geo(w); return soft(tHeight, uv) * 6000.0 * on(uv); }
  float ups(vec2 w) {            /* height of the drawn ground, in map units */
    float z = metres(w) * 0.001 * KM * uUp;
    if (uPit.z > 0.0) {
      float r = distance(w, uPit.xy) / uPit.z;
      if (r < 1.35) {
        float steps = 7.0, d = clamp((1.0 - r) * 1.25, 0.0, 1.0) * steps;
        float bench = (floor(d) + smoothstep(0.62, 1.0, fract(d))) / steps;
        float heap = ease(1.35, 1.1, r) * ease(0.98, 1.08, r) * 0.13;
        z += (heap - bench) * uPit.w;
      }
    }
    return z;
  }
  vec4 route(float km) {         /* position and direction at a distance along the line */
    float f = clamp(km / uTotal, 0.0, 1.0) * 511.0;
    int a = int(f);
    vec4 r = mix(texelFetch(tRoute, ivec2(a, 0), 0), texelFetch(tRoute, ivec2(min(a + 1, 511), 0), 0), fract(f));
    r.zw = normalize(r.zw);
    r.xy += r.zw * (km - clamp(km, 0.0, uTotal)) * KM;
    return r;
  }`;

  const SHAPES = `
  uniform sampler2D tTone, tGlow, tForm;
  uniform int uA, uB;           /* which figure, and which one it is turning into */
  uniform float uT;
  uniform vec4 uBox;            /* the portrait: left, top, width, height */
  uniform vec4 uFoot;           /* it fades out between these heights; lines clear the text left of these widths */
  uniform vec2 uTurn;           /* how far the head is turned */
  uniform float uPower, uShape; /* the current arriving; how much of the face stands up */
  uniform vec3 uTouch;
  uniform float uMapUp, uMapSeen, uPick;
  uniform float uFrom;          /* first visible kilometre of the flight */
  uniform float uSide, uWide;   /* half width of the view: per km of distance, and to begin with */
  const float N = ${LINES}.0;

  struct Pt { vec4 at; float wide; float seen; float lamp; vec2 world; float row; };

  Pt portrait(float u, int i) {
    float n = float(i), pitch = uBox.w / N, line = N - 1.0 - n;
    float y0 = uBox.y + (line + 0.5) * pitch;
    float a = -40.0 * uPx, d = uView.x + 40.0 * uPx, b = max(uBox.x, a + 1.0), c = min(uBox.x + uBox.z, d - 1.0);
    float x = u < 0.08 ? mix(a, b, u / 0.08) : u > 0.92 ? mix(c, d, (u - 0.92) / 0.08) : mix(b, c, (u - 0.08) / 0.84);
    bool major = mod(line, 3.0) < 0.5;

    /* the current climbs from the thumb to the eyes */
    float foot = clamp((uView.y - y0) / uView.y, 0.0, 1.0);
    float live = ease(0.0, 1.0, (uPower * 1.55 - foot) / 0.55);
    float near = uTouch.z * (1.0 - ease(0.0, 0.24 * max(uView.x, uView.y), distance(vec2(x, y0), uTouch.xy)));
    live = max(live, near * 0.62);

    vec2 uv = vec2((x - uBox.x) / uBox.z, (y0 - uBox.y) / uBox.w);
    vec2 e = clamp(uv, 0.0, 1.0), px = 0.5 / vec2(240.0, 300.0);
    float form = 0.25 * (textureLod(tForm, e + px, 0.0).r + textureLod(tForm, e - px, 0.0).r
                       + textureLod(tForm, e + vec2(px.x, -px.y), 0.0).r + textureLod(tForm, e + vec2(-px.x, px.y), 0.0).r);
    form *= ease(-0.3, 0.02, uv.x) * (1.0 - ease(0.98, 1.3, uv.x));
    float stand = live * uShape;
    float y = y0 + 0.034 * uBox.z * form * stand;
    float stir = live * (1.0 - live) * 4.0;
    y += stir * 3.4 * pitch * sin(x / uView.x * 40.0 + n * 0.11 - uTime * 15.0);

    vec2 at = vec2((x - uBox.x) / uBox.z, (y - uBox.y) / uBox.w);
    float in1 = step(0.0, at.x) * step(at.x, 1.0) * step(0.0, at.y) * step(at.y, 1.0);
    float tone = textureLod(tTone, at, 0.0).r, glow = textureLod(tGlow, at, 0.0).r;
    float day = ground(vec2(x, y));
    float fall = 1.0 - ease(uFoot.x, uFoot.y, y);
    float cover = mix(glow * 0.94, tone, day) * in1 * stand * fall;

    x += form * uTurn.x * uBox.z * stand;
    y += form * uTurn.y * uBox.z * stand;

    float clear = ease(uFoot.z, uFoot.w, x);
    float hair = major ? mix(0.26, mix(0.34, 0.5, day) * clear, ease(0.0, 0.6, uPower)) * mix(1.0, fall, day) : 0.0;
    Pt p;
    p.wide = max(cover * pitch, major ? 0.8 * uPx : 0.0);
    p.seen = max(clamp(cover * 7.0, 0.0, 1.0), hair);
    p.at = vec4(x / uView.x * 2.0 - 1.0, 1.0 - y / uView.y * 2.0, 0.0, 1.0);
    p.lamp = stir * 0.75 * (1.0 - day);
    p.world = vec2(9.0);
    p.row = 0.0;
    return p;
  }

  Pt continent(float u, int i) {
    vec2 w = vec2(mix(-1.16, 1.02, u), mix(-0.915, 1.36, (float(i) + 0.5) / N));
    vec2 uv = geo(w);
    float land = textureLod(tLand, uv, 0.0).r * on(uv);
    float h = metres(w), slope = metres(w + vec2(0.004, 0.008)) - h;
    Pt p;
    p.at = uVP * vec4(w, h * 0.001 * KM * uMapUp, 1.0);
    p.at /= p.at.w;
    p.seen = smoothstep(0.3, 0.7, land) * uMapSeen * (1.0 - ease(1.18, 1.34, w.y));
    if (on(uv) < 0.5) w = vec2(9.0);
    p.wide = (0.62 + 0.85 * ease(-120.0, 420.0, -slope) + 0.4 * ease(0.0, 2600.0, h)) * uPx;
    p.seen *= 0.30 + 0.45 * ease(-60.0, 420.0, -slope) + 0.22 * ease(300.0, 2600.0, h);
    p.lamp = -1.0;
    p.world = w;
    p.row = 0.0103;
    return p;
  }

  /* The ground from the air. Rows lie across the direction of flight and are nailed to the
     ground, close together nearby and further apart towards the horizon. */
  vec2 rowAt(int i) {
    const float d0 = 1.5; const int n0 = 96, n1 = 66;
    float k0 = floor(uFrom / d0), s, seen = 1.0;
    if (i < n0) {
      s = (k0 + float(i)) * d0;
      if (mod(k0 + float(i), 4.0) > 0.5) seen = 1.0 - ease(0.45, 0.94, (s - uFrom) / (float(n0) * d0));
      return vec2(s, seen);
    }
    float k1 = ceil((k0 + float(n0)) / 4.0);
    if (i < n0 + n1) {
      float j = float(i - n0);
      s = (k1 + j) * 4.0 * d0;
      if (mod(k1 + j, 4.0) > 0.5) seen = 1.0 - ease(0.35, 0.94, j / float(n1));
      return vec2(s, seen);
    }
    float k2 = ceil((k1 + float(n1)) / 4.0);
    return vec2((k2 + float(i - n0 - n1)) * 16.0 * d0, 1.0);
  }

  Pt corridor(float u, int i) {
    vec2 r = rowAt(i);
    float ahead = r.x - uFrom;
    vec4 way = route(r.x);
    vec2 side = vec2(way.w, -way.z);
    float c = u * 2.0 - 1.0;
    c = sign(c) * (0.35 * abs(c) + 0.65 * c * c) * (uWide + ahead * uSide);
    vec2 w = way.xy + side * c * KM;
    float z = ups(w), rise = (ups(w + way.zw * 5.0 * KM) - z) / (5.0 * KM);
    Pt p;
    p.at = uVP * vec4(w, z, 1.0);
    p.at /= max(p.at.w, 0.00001);
    float far = ease(60.0, 1500.0, ahead);
    float land = smoothstep(0.35, 0.65, textureLod(tLand, geo(w), 0.0).r);
    float lit = clamp(0.42 + rise * 1.15, 0.0, 1.0);
    p.wide = mix(1.9, 0.75, ease(0.0, 420.0, ahead)) * mix(0.5, 1.7, lit) * uPx;
    p.seen = r.y * mix(0.9, 0.24, far) * mix(0.3, 1.0, lit) * mix(0.16, 1.0, land);
    p.lamp = -1.0;
    p.world = w;
    p.row = 0.0;
    return p;
  }

  Pt figure(int id, float u, int i) {
    if (id == 1) return continent(u, i);
    if (id == 2) return corridor(u, i);
    return portrait(u, i);
  }

  /* From the map to the ground. The rows of the map go out one by one, and each of them
     comes back on the ground, drawn outwards from the power line. */
  Pt dive(float u, int i) {
    float late = fract(float(i) * 0.381966), turn = 0.40 + 0.22 * late;
    if (uT < turn) {
      Pt a = continent(u, i);
      a.seen *= 1.0 - ease(turn - 0.3, turn, uT);
      return a;
    }
    Pt b = corridor(u, i);
    float reach = ease(turn, turn + 0.38, uT) * 1.12;
    b.seen *= 1.0 - smoothstep(reach - 0.12, reach, abs(u * 2.0 - 1.0));
    return b;
  }

  Pt place(float u, int i) {
    if (uT <= 0.0 || uA == uB) return figure(uA, u, i);
    if (uT >= 1.0) return figure(uB, u, i);
    if (uA == 1 && uB == 2) return dive(u, i);
    Pt a = figure(uA, u, i), b = figure(uB, u, i);
    /* lines let go one after another, not all at once */
    float late = fract(float(i) * 0.381966) * 0.22 + (1.0 - float(i) / N) * 0.2;
    float t = ease(0.0, 1.0, (uT * 1.42 - late) / 1.0);
    Pt p;
    p.at = mix(a.at, b.at, t);
    p.wide = mix(a.wide, b.wide, t);
    p.seen = mix(a.seen, b.seen, t);
    p.lamp = t > 0.6 ? b.lamp : a.lamp;
    p.world = b.world;
    p.row = b.row;
    return p;
  }`;

  const LINE_V = COMMON + WORLD + SHAPES + `
  uniform float uSteps;
  out float vSide, vWide, vSeen, vLamp;
  out vec2 vWorld;
  flat out float vRow;
  void main() {
    float u = float(gl_VertexID >> 1) / (uSteps - 1.0);
    float side = float(gl_VertexID & 1) * 2.0 - 1.0;
    float du = 1.0 / (uSteps - 1.0);
    bool last = u > 1.0 - 0.5 * du;
    Pt p = place(u, gl_InstanceID);
    Pt q = place(last ? u - du : u + du, gl_InstanceID);
    vec2 run = (q.at.xy - p.at.xy) * uView * (last ? -1.0 : 1.0);
    vec2 n = length(run) > 0.0001 ? normalize(vec2(-run.y, run.x)) : vec2(0.0, 1.0);
    float half_ = max(p.wide, 1.0) * 0.5 + 1.0;
    vSide = side * half_;
    vWide = p.wide; vSeen = p.seen; vLamp = p.lamp; vWorld = p.world; vRow = p.row;
    gl_Position = p.at;
    gl_Position.xy += n * side * half_ * 2.0 / uView;
    gl_Position.z -= 0.00004;
  }`;

  const LINE_F = COMMON + `
  uniform sampler2D tLights, tIds;
  uniform vec3 uInk, uLight, uLamp;
  uniform float uPick, uGlow;
  uniform vec2 uTop;             /* lines stop short of the menu */
  in float vSide, vWide, vSeen, vLamp;
  in vec2 vWorld;
  flat in float vRow;
  out vec4 color;
  vec2 geo(vec2 w) {
    float lat = w.y * 40.0;
    return vec2((20.0 + w.x * 40.0 / max(cos(radians(lat)), 0.2) + 26.0) / 84.0, (60.0 - lat) / 98.0);
  }
  void main() {
    float day = ground(vec2(gl_FragCoord.x, uView.y - gl_FragCoord.y));
    float lamp = max(vLamp, 0.0), wide = vWide, seen = vSeen;
    if (vLamp < -0.5) {
      vec2 uv = geo(vWorld);
      float here = step(0.0, uv.x) * step(uv.x, 1.0) * step(0.0, uv.y) * step(uv.y, 1.0);
      lamp = texture(tLights, uv).r * here;
      if (vRow > 0.0) {
        float up = vRow / 98.0 * 40.0 * 0.33;
        lamp = max(lamp, max(texture(tLights, uv + vec2(0.0, up)).r, texture(tLights, uv - vec2(0.0, up)).r));
      }
      lamp = smoothstep(0.05, 0.6, lamp) * uGlow * (1.0 - day) * here;
      if (uPick > 0.5) {
        float id = floor(texture(tIds, uv).r * 255.0 + 0.5);
        seen *= abs(id - uPick) < 0.5 ? 1.9 : 0.5;
      }
      wide += lamp * 1.5 * uPx;
      seen = min(1.0, seen + lamp);
    }
    float d = abs(vSide), a = wide >= 1.0 ? clamp(wide * 0.5 + 0.5 - d, 0.0, 1.0) : clamp(1.0 - d, 0.0, 1.0) * wide;
    a *= clamp(seen, 0.0, 1.0) * ease(uClear.x, uClear.y, gl_FragCoord.x) * ease(uTop.x, uTop.y, uView.y - gl_FragCoord.y);
    vec3 c = mix(mix(uLight, uLamp, clamp(lamp, 0.0, 1.0)), uInk, day);
    color = vec4(c * a, a);
  }`;

  /* The same surface, filled with the colour of the ground, hides whatever lies behind a hill. */
  const FILL_V = COMMON + WORLD + SHAPES + `
  uniform float uSteps;
  void main() {
    float u = float(gl_VertexID >> 1) / (uSteps - 1.0);
    Pt p = place(u, gl_InstanceID + (gl_VertexID & 1));
    gl_Position = p.at;
    gl_Position.y -= 2.4 * uPx / uView.y;   /* a hair lower than the lines, so crests stay whole */
    gl_Position.z += 0.00002;
  }`;
  const FILL_F = COMMON + `
  uniform vec3 uInk, uPaper;
  out vec4 color;
  void main() { color = vec4(mix(uInk, uPaper, ground(vec2(gl_FragCoord.x, uView.y - gl_FragCoord.y))), 1.0); }`;

  /* Ground, and an engraver's sky: level lines, closer together towards the horizon. */
  const BACK_V = `#version 300 es
  void main() { vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2)); gl_Position = vec4(p * 2.0 - 1.0, 0.9999, 1.0); }`;
  const BACK_F = COMMON + `
  uniform vec3 uInk, uPaper, uLight;
  uniform vec2 uSky;      /* horizon y, strength */
  out vec4 color;
  void main() {
    vec2 p = vec2(gl_FragCoord.x, uView.y - gl_FragCoord.y);
    float day = ground(p);
    vec3 c = mix(uInk, uPaper, day);
    float h = (uSky.x - p.y) / uPx;
    if (uSky.y > 0.0 && h > 0.0) {
      float k = pow(h / 3.4, 0.78), off = abs(fract(k) - 0.5) / max(fwidth(k), 0.0001);
      float a = clamp(1.0 - off, 0.0, 1.0) * uSky.y * mix(0.30, 0.035, ease(0.0, 300.0, h)) * ease(uClear.x, uClear.y, p.x);
      c = mix(c, mix(uLight, uInk, day), a);
    }
    color = vec4(c, 1.0);
  }`;

  /* Straight pieces: pylons, wires, the house. Every instance is one segment. */
  const WIRE_V = COMMON + WORLD + `
  uniform int uMode;            /* 0 pylons, 1 wires */
  uniform vec4 uModel[40];      /* pylon as segments x0 z0 x1 z1, in pylon heights */
  uniform int uParts;
  uniform float uFirst, uGap, uTall, uSeen, uSwitch;  /* first pylon, distance between them (km), height (map units), km where 2 wires become 3 */
  uniform vec4 uHang;           /* where the wires hang: half width for two, for three, height, sag */
  uniform float uClose, uNear;
  out float vSide, vWide, vSeen, vRun;
  vec3 foot(float km, out vec2 side) { vec4 r = route(km); side = vec2(r.w, -r.z); return vec3(r.xy, ups(r.xy)); }
  void main() {
    vec3 A, B;
    float run = 0.0, seen = uSeen, wide = 1.0;
    if (uMode == 0) {
      int k = gl_InstanceID / uParts, j = gl_InstanceID % uParts;
      vec2 side; vec3 f = foot((uFirst + float(k)) * uGap, side);
      vec4 m = uModel[j];
      A = f + vec3(side * m.x, m.y) * uTall;
      B = f + vec3(side * m.z, m.w) * uTall;
      if ((uFirst + float(k)) * uGap < -0.5 * uGap || (uFirst + float(k)) * uGap > uTotal + 0.5 * uGap) seen = 0.0;
      wide = j < 6 ? 1.25 : 0.8;
    } else {
      const int cuts = 14;
      int k = gl_InstanceID / (3 * cuts), w = (gl_InstanceID / cuts) % 3, c = gl_InstanceID % cuts;
      float k0 = uFirst + float(k), km0 = k0 * uGap, km1 = km0 + uGap;
      if (km0 < -0.5 * uGap || km1 > uTotal + 0.5 * uGap) seen = 0.0;
      bool two = km0 < uSwitch - 0.01;
      if (two && w == 1) seen = 0.0;
      float off = float(w - 1) * (two ? uHang.x : uHang.y);
      vec2 s0, s1; vec3 f0 = foot(km0, s0), f1 = foot(km1, s1);
      vec3 P = f0 + vec3(s0 * off, uHang.z) * uTall, Q = f1 + vec3(s1 * off, uHang.z) * uTall;
      float t0 = float(c) / float(cuts), t1 = float(c + 1) / float(cuts);
      A = mix(P, Q, t0); A.z -= 4.0 * t0 * (1.0 - t0) * uHang.w * uTall;
      B = mix(P, Q, t1); B.z -= 4.0 * t1 * (1.0 - t1) * uHang.w * uTall;
      run = km0 + (float(gl_VertexID >> 1) > 0.5 ? t1 : t0) * uGap;
      wide = 1.15;
    }
    vec4 a = uVP * vec4(A, 1.0), b = uVP * vec4(B, 1.0);
    float nearW = uNear;
    if (a.w < nearW && b.w < nearW) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
    if (a.w < nearW) a = mix(a, b, (nearW - a.w) / (b.w - a.w));
    if (b.w < nearW) b = mix(b, a, (nearW - b.w) / (a.w - b.w));
    vec2 pa = a.xy / a.w, pb = b.xy / b.w, dir = (pb - pa) * uView;
    dir = length(dir) > 0.0001 ? normalize(dir) : vec2(1.0, 0.0);
    vec4 at = (gl_VertexID >> 1) == 0 ? a : b;
    float side = float(gl_VertexID & 1) * 2.0 - 1.0;
    float closeness = clamp(uClose / at.w, 0.0, 6.0);
    vWide = clamp(wide * sqrt(closeness) * 1.25, 0.35, 3.4) * uPx;
    float half_ = max(vWide, 1.0) * 0.5 + 1.0;
    vSide = side * half_;
    vSeen = seen * ease(0.03, 0.2, closeness);
    vRun = uMode == 0 ? -1.0 : run;
    at.xy += vec2(-dir.y, dir.x) * side * half_ * 2.0 / uView * at.w;
    at.z -= 0.00004 * at.w;
    gl_Position = at;
  }`;
  const WIRE_F = COMMON + `
  uniform vec3 uInk, uLight, uLamp;
  uniform float uFlow;
  in float vSide, vWide, vSeen, vRun;
  out vec4 color;
  void main() {
    float day = ground(vec2(gl_FragCoord.x, uView.y - gl_FragCoord.y));
    float a = vWide >= 1.0 ? clamp(vWide * 0.5 + 0.5 - abs(vSide), 0.0, 1.0) : clamp(1.0 - abs(vSide), 0.0, 1.0) * vWide;
    float now = vRun < 0.0 ? 0.0 : pow(fract(vRun / 74.0 - uTime * 0.55), 7.0) * uFlow;
    vec3 c = mix(mix(uLight, uLamp, min(1.0, 0.25 * step(0.0, vRun) + now)), uInk, day);
    a *= vSeen * (vRun < 0.0 ? 0.9 : 0.62 + 0.38 * now);
    color = vec4(c * a, a);
  }`;

  /* People without power: one mark for a million. A ring on the map, an unlit house from the air. */
  const DOT_V = COMMON + WORLD + `
  layout(location = 0) in vec4 at;       /* x, y, country, order */
  uniform vec4 uRing;                     /* size in px, reveal 0..1, house 0..1, strength */
  uniform vec2 uOrigin;
  uniform float uPick, uClose, uLift;
  out float vSeen; out float vSize;
  void main() {
    vec4 c = uVP * vec4(at.xy, ups(at.xy) * uLift, 1.0);
    float near = clamp(uClose / max(c.w, 0.0001), 0.0, 8.0);
    float size = mix(uRing.x, clamp(54.0 * near, 7.0, 104.0), uRing.z) * uPx;
    float reach = distance(at.xy, uOrigin) / 2.3 * 0.75 + at.w * 0.25;
    float pop = ease(0.0, 0.12, uRing.y * 1.12 - reach);
    vSeen = pop * uRing.w * mix(1.0, ease(0.05, 0.3, near), uRing.z);
    if (uPick > 0.5) vSeen *= abs(at.z - uPick) < 0.5 ? 1.0 : 0.28;
    gl_Position = c;
    gl_Position.y += uRing.z * size / uView.y * 0.86 * c.w;
    gl_Position.z -= 0.0001 * c.w;
    size *= mix(1.0 + 1.3 * (1.0 - pop), 1.0, uRing.z);
    vSize = size;
    gl_PointSize = size + 2.0;
    if (vSeen < 0.01 || c.w <= 0.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  }`;
  const DOT_F = COMMON + `
  uniform vec3 uInk, uLight, uPaper;
  uniform vec4 uRing;
  in float vSeen; in float vSize;
  out vec4 color;
  float seg(vec2 p, vec2 a, vec2 b) { vec2 d = b - a; return length(p - a - d * clamp(dot(p - a, d) / dot(d, d), 0.0, 1.0)); }
  void main() {
    float day = ground(vec2(gl_FragCoord.x, uView.y - gl_FragCoord.y));
    vec2 p = (gl_PointCoord - 0.5) * (vSize + 2.0) / vSize * 2.0;
    float px = 2.0 / vSize, w = max(0.55 * uPx * px, 0.05);
    float ring = clamp((w - abs(length(p) - 0.8)) / px + 0.5, 0.0, 1.0);
    float hut = min(min(seg(p, vec2(-0.6, 0.92), vec2(-0.6, -0.08)), seg(p, vec2(0.6, 0.92), vec2(0.6, -0.08))),
                min(min(seg(p, vec2(-0.82, 0.06), vec2(0.0, -0.8)), seg(p, vec2(0.82, 0.06), vec2(0.0, -0.8))), seg(p, vec2(-0.6, 0.92), vec2(0.6, 0.92))));
    float house = clamp((w - hut) / px + 0.5, 0.0, 1.0);
    float body = step(abs(p.x), 0.6) * step(p.y, 0.92) * step(abs(p.x) * 1.05 - 0.8, p.y);
    float a = mix(ring, house, uRing.z) * vSeen;
    float fill = uRing.z * body * vSeen * 0.94;
    vec3 back = mix(uInk, uPaper, day), c = mix(uLight, uInk, day);
    float all = max(a, fill);
    color = vec4(mix(back, c, all > 0.0 ? a / all : 0.0) * all, all);
  }`;

  /* Cooling towers: rings stacked into the curve every coal station has. */
  const TOWER_V = COMMON + WORLD + `
  layout(location = 0) in vec4 at;       /* x, y, height, order */
  uniform float uSeen, uGrow, uClose;
  uniform int uFill;
  out float vSide, vWide, vSeen;
  const int RINGS = 26, CUTS = 18;
  float girth(float h) { return mix(0.40, 0.235, ease(0.0, 0.76, h)) + 0.05 * ease(0.74, 1.0, h); }
  void main() {
    vec3 base = vec3(at.xy, ups(at.xy));
    float tall = at.z * uGrow;
    vec4 mid = uVP * vec4(base, 1.0);
    /* directions across and towards the viewer, on the ground */
    vec3 eye = normalize(vec3(uVP[0][3], uVP[1][3], 0.0));
    vec2 across = vec2(eye.y, -eye.x);
    float closeness = clamp(uClose / max(mid.w, 0.0001), 0.0, 6.0);
    vSeen = uSeen * ease(0.05, 0.25, closeness) * step(0.001, tall);
    if (uFill == 1) {
      float h = float(gl_VertexID >> 1) / float(RINGS - 1), s = float(gl_VertexID & 1) * 2.0 - 1.0;
      vec4 c = uVP * vec4(base + vec3(across * s * girth(h) * tall, h * tall), 1.0);
      c.z += 0.00001 * c.w;
      gl_Position = vSeen < 0.01 ? vec4(2.0, 2.0, 2.0, 1.0) : c;
      return;
    }
    int ring = gl_InstanceID % RINGS;
    float h = float(ring) / float(RINGS - 1), r = girth(h) * tall;
    float t = float(gl_VertexID >> 1) / float(CUTS), side = float(gl_VertexID & 1) * 2.0 - 1.0;
    float full = ring == RINGS - 1 ? 6.2831853 : 3.1415927;
    float g = t * full;
    vec3 p = base + vec3((across * cos(g) - eye.xy * sin(g)) * r, h * tall);
    vec4 c = uVP * vec4(p, 1.0);
    float light = 0.5 - 0.5 * cos(g);             /* lit from one side, like everything else here */
    vWide = clamp(mix(2.5, 0.55, light) * sqrt(closeness), 0.4, 3.6) * uPx;
    float half_ = max(vWide, 1.0) * 0.5 + 1.0;
    vSide = side * half_;
    c.y += side * half_ * 2.0 / uView.y * c.w;
    c.z -= 0.00004 * c.w;
    gl_Position = vSeen < 0.01 ? vec4(2.0, 2.0, 2.0, 1.0) : c;
  }`;
  const TOWER_F = COMMON + `
  uniform vec3 uInk, uLight, uPaper;
  uniform int uFill;
  in float vSide, vWide, vSeen;
  out vec4 color;
  void main() {
    float day = ground(vec2(gl_FragCoord.x, uView.y - gl_FragCoord.y));
    if (uFill == 1) { color = vec4(mix(uInk, uPaper, day), 1.0); return; }
    float a = vWide >= 1.0 ? clamp(vWide * 0.5 + 0.5 - abs(vSide), 0.0, 1.0) : clamp(1.0 - abs(vSide), 0.0, 1.0) * vWide;
    a *= vSeen;
    color = vec4(mix(uLight, uInk, day) * a, a);
  }`;

  /* A line across the map: the route, or the places he has lived. */
  const PATH_V = COMMON + WORLD + `
  layout(location = 0) in vec4 a;        /* x, y, z, distance 0..1 */
  layout(location = 1) in vec4 b;
  uniform vec2 uDrawn;                    /* how much of it is drawn; strength */
  uniform float uThick;
  out float vSide, vWide, vRun;
  void main() {
    bool end = (gl_VertexID >> 1) == 1;
    vec4 A = uVP * vec4(a.xy, a.z + ups(a.xy) * 0.6, 1.0), B = uVP * vec4(b.xy, b.z + ups(b.xy) * 0.6, 1.0);
    if (A.w < 0.0005 || B.w < 0.0005) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
    vec2 dir = normalize((B.xy / B.w - A.xy / A.w) * uView + vec2(0.00001, 0.0));
    float side = float(gl_VertexID & 1) * 2.0 - 1.0;
    vWide = uThick * uPx;
    float half_ = max(vWide, 1.0) * 0.5 + 1.0;
    vSide = side * half_;
    vRun = end ? b.w : a.w;
    vec4 at = end ? B : A;
    at.xy += (vec2(-dir.y, dir.x) * side + dir * (end ? 0.4 : -0.4)) * half_ * 2.0 / uView * at.w;
    at.z -= 0.0004 * at.w;
    gl_Position = at;
  }`;
  const PATH_F = COMMON + `
  uniform vec3 uInk, uLight, uLamp;
  uniform vec2 uDrawn;
  uniform float uFlow;
  in float vSide, vWide, vRun;
  out vec4 color;
  void main() {
    if (vRun > uDrawn.x) discard;
    float day = ground(vec2(gl_FragCoord.x, uView.y - gl_FragCoord.y));
    float head = ease(0.05, 0.0, uDrawn.x - vRun) * step(uDrawn.x, 0.999);
    float now = pow(fract(vRun * 5.0 - uTime * 0.35), 8.0) * uFlow;
    float a = clamp(vWide * 0.5 + 0.5 - abs(vSide), 0.0, 1.0) * uDrawn.y * (0.78 + 0.22 * max(head, now));
    color = vec4(mix(mix(uLamp, uLight, max(head, now)), uInk, day) * a, a);
  }`;

  /* ---- plumbing ------------------------------------------------------------------ */

  const make = (canvas, maps, geo, stations) => {
    const gl = canvas.getContext("webgl2", { alpha: false, antialias: false, depth: true, stencil: false, powerPreference: "high-performance" });
    if (!gl) return null;
    if (gl.getParameter(gl.MAX_VERTEX_TEXTURE_IMAGE_UNITS) < 8) return null;

    const compile = (type, src) => {
      const s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      return s;
    };
    const program = (v, f) => {
      const p = gl.createProgram(), a = compile(gl.VERTEX_SHADER, v), b = compile(gl.FRAGMENT_SHADER, f);
      gl.attachShader(p, a);
      gl.attachShader(p, b);
      gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
        throw new Error(gl.getShaderInfoLog(a) || gl.getShaderInfoLog(b) || gl.getProgramInfoLog(p));
      }
      const spots = {}, count = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
      for (let i = 0; i < count; i++) {
        const { name, type, size } = gl.getActiveUniform(p, i), key = name.replace(/\[0\]$/, "");
        spots[key] = { at: gl.getUniformLocation(p, name), type, size };
      }
      return { p, spots };
    };
    const all = {
      back: program(BACK_V, BACK_F), fill: program(FILL_V, FILL_F), line: program(LINE_V, LINE_F),
      wire: program(WIRE_V, WIRE_F), dot: program(DOT_V, DOT_F), tower: program(TOWER_V, TOWER_F), path: program(PATH_V, PATH_F)
    };
    const set = (prog, values) => {
      for (const key in values) {
        const s = prog.spots[key];
        if (!s) continue;
        const v = values[key];
        switch (s.type) {
          case gl.FLOAT: gl.uniform1f(s.at, v); break;
          case gl.INT: case gl.SAMPLER_2D: gl.uniform1i(s.at, v); break;
          case gl.FLOAT_VEC2: gl.uniform2fv(s.at, v); break;
          case gl.FLOAT_VEC3: gl.uniform3fv(s.at, v); break;
          case gl.FLOAT_VEC4: gl.uniform4fv(s.at, v); break;
          case gl.FLOAT_MAT4: gl.uniformMatrix4fv(s.at, false, v); break;
        }
      }
    };

    /* textures */
    const units = { tTone: 0, tGlow: 1, tForm: 2, tHeight: 3, tLand: 4, tLights: 5, tRoute: 6, tIds: 7 };
    /* Kept as half floats although the pictures have 8 bits: some chips blend 8-bit pictures in
       8 bits, and then hills come out in steps. */
    const picture = (unit, img, near) => {
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
      gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      if (!near) gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, gl.RED, gl.HALF_FLOAT, img);
      if (near || gl.getError()) gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, img);
      const f = near ? gl.NEAREST : gl.LINEAR;
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, f);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, f);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    };
    for (const [name, key] of [["tTone", "tone"], ["tGlow", "glow"], ["tForm", "form"], ["tHeight", "height"], ["tLand", "land"], ["tLights", "lights"]]) picture(units[name], maps[key]);
    picture(units.tIds, maps.ids, true);
    gl.activeTexture(gl.TEXTURE0 + units.tRoute);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, 512, 1, 0, gl.RGBA, gl.FLOAT, geo.track);
    for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST);
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);

    /* buffers */
    const empty = gl.createVertexArray();
    const buffer = (data, divisor, pairs) => {
      const vao = gl.createVertexArray();
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      for (let k = 0; k < (pairs ? 2 : 1); k++) {
        gl.enableVertexAttribArray(k);
        gl.vertexAttribPointer(k, 4, gl.FLOAT, false, pairs ? 32 : 16, k * 16);
        gl.vertexAttribDivisor(k, divisor);
      }
      gl.bindVertexArray(null);
      return { vao, n: data.length / 4 };
    };
    const people = buffer(geo.people, 0);
    const towers = buffer(stations, 0);
    const towerRings = (() => {        /* one instance per ring */
      const out = [];
      for (let k = 0; k < stations.length / 4; k++) for (let r = 0; r < 26; r++) out.push(...stations.slice(k * 4, k * 4 + 4));
      return buffer(new Float32Array(out), 1);
    })();
    const paths = {};
    for (const key in geo.paths) paths[key] = buffer(geo.paths[key], 1, true);

    /* a lattice pylon, seen along the line; widths and heights in pylon heights */
    const model = [
      [-.15, 0, -.042, .6], [.15, 0, .042, .6], [-.042, .6, -.042, .92], [.042, .6, .042, .92], [-.042, .92, 0, 1], [.042, .92, 0, 1],
      [-.36, .8, .36, .8], [-.36, .8, -.042, .9], [.36, .8, .042, .9],
      [-.15, 0, .114, .2], [.15, 0, -.114, .2], [-.114, .2, .114, .2], [-.114, .2, .079, .4], [.114, .2, -.079, .4], [-.079, .4, .079, .4],
      [-.079, .4, .042, .6], [.079, .4, -.042, .6], [-.042, .6, .042, .6], [-.042, .6, .042, .8], [.042, .6, -.042, .8],
      [-.36, .8, -.36, .755], [.36, .8, .36, .755], [-.2, .8, -.2, .85], [.2, .8, .2, .85]
    ];
    const flat = new Float32Array(160);
    model.forEach((m, i) => flat.set(m, i * 4));

    const colours = { uInk: rgb(INK), uPaper: rgb(PAPER), uLight: rgb(LIGHT), uLamp: rgb(LAMP) };
    for (const key in all) {
      gl.useProgram(all[key].p);
      set(all[key], units);
      set(all[key], colours);
      set(all[key], { uTotal: geo.total });
    }

    let steps = 420;
    const draw = (s) => {
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.disable(gl.BLEND);
      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LEQUAL);
      gl.depthMask(true);
      gl.clearDepth(1);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      const use = (key, extra) => { gl.useProgram(all[key].p); set(all[key], s); if (extra) set(all[key], extra); };

      gl.bindVertexArray(empty);
      gl.depthMask(false);
      use("back");
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.depthMask(true);

      const solid = s.lines !== 0 && ((s.uB === 2 && s.uT > .985) || (s.uA === 2 && s.uT < .015));
      if (solid) {
        const n = 300;
        use("fill", { uSteps: n });
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, n * 2, LINES - 1);
      }
      if (s.towers > 0) {
        use("tower", { uFill: 1, uSeen: s.towers });
        gl.bindVertexArray(towers.vao);
        gl.vertexAttribDivisor(0, 1);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 52, towers.n);
        gl.bindVertexArray(empty);
      }

      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(false);

      if (s.lines !== 0) {
        use("line", { uSteps: steps });
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, steps * 2, LINES);
      }
      if (s.towers > 0) {
        use("tower", { uFill: 0, uSeen: s.towers });
        gl.bindVertexArray(towerRings.vao);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 38, towerRings.n);
        gl.bindVertexArray(empty);
      }
      if (s.uRing[3] > 0 && s.uRing[1] > 0) {
        use("dot");
        gl.bindVertexArray(people.vao);
        gl.drawArrays(gl.POINTS, 0, people.n);
        gl.bindVertexArray(empty);
      }
      for (const key in s.paths) {
        const p = s.paths[key];
        if (!paths[key] || !(p.seen > 0) || !(p.drawn > 0)) continue;
        gl.disable(gl.DEPTH_TEST);
        use("path", { uDrawn: [p.drawn, p.seen], uThick: p.thick || 1.8, uFlow: p.flow || 0 });
        gl.bindVertexArray(paths[key].vao);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, paths[key].n / 2);
        gl.bindVertexArray(empty);
        gl.enable(gl.DEPTH_TEST);
      }
      if (s.wires > 0) {
        const gap = s.uGap, first = Math.floor(s.uFrom / gap) - 1, seen = 26;
        const shared = { uFirst: first, uSeen: s.wires, uModel: flat, uParts: model.length, uHang: [.36, .36, .755, .075] };
        use("wire", { ...shared, uMode: 1 });
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, seen * 3 * 14);
        set(all.wire, { uMode: 0 });
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, seen * model.length);
      }
    };

    return { gl, draw, detail: (n) => { steps = n; }, lines: LINES };
  };

  /* small matrix helpers, column-major */
  const lookFrom = ({ x, y, z = 0, far, pitch, heading, fov = .66, shift = [0, 0] }, aspect) => {
    const f = [Math.sin(heading), Math.cos(heading)], c = Math.cos(pitch), n = Math.sin(pitch);
    const eye = [x - f[0] * far * c, y - f[1] * far * c, z + far * n];
    const dir = [f[0] * c, f[1] * c, -n], up = [f[0] * n, f[1] * n, c], right = [f[1], -f[0], 0];
    const near = far * .02, end = far * 60 + 4, t = 1 / Math.tan(fov / 2);
    const A = -(end + near) / (end - near), B = -2 * end * near / (end - near);
    const d = (v) => v[0] * eye[0] + v[1] * eye[1] + v[2] * eye[2];
    const back = [-dir[0], -dir[1], -dir[2]];
    const X = t / aspect, [sx, sy] = shift;
    /* projection times view, with the picture moved sideways by "shift" */
    const row = (k) => k < 3
      ? [X * right[k] + sx * dir[k], t * up[k] + sy * dir[k], A * back[k], dir[k]]
      : [-X * d(right) - sx * d(dir), -t * d(up) - sy * d(dir), -A * d(back) + B, -d(dir)];
    /* where a point on the screen meets the ground */
    const ground = (nx, ny) => {
      const v = [0, 1, 2].map((k) => dir[k] + right[k] * (nx - sx) / X + up[k] * (ny - sy) / t);
      if (v[2] >= -1e-6) return null;
      const l = -eye[2] / v[2];
      return [eye[0] + v[0] * l, eye[1] + v[1] * l];
    };
    return { m: new Float32Array([...row(0), ...row(1), ...row(2), ...row(3)]), eye, ground, near, horizon: sy + t * Math.tan(pitch) };
  };
  const project = (m, [x, y, z]) => {
    const w = m[3] * x + m[7] * y + m[11] * z + m[15];
    return [(m[0] * x + m[4] * y + m[8] * z + m[12]) / w, (m[1] * x + m[5] * y + m[9] * z + m[13]) / w, w];
  };

  window.LineField = { make, lookFrom, project, LINES };
})();
