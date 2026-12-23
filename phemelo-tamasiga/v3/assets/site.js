/* Everything that moves on the page. The page itself reads completely without this file. */
(function () {
  'use strict';
  var $ = function (s, e) { return (e || document).querySelector(s); }, $$ = function (s, e) { return Array.prototype.slice.call((e || document).querySelectorAll(s)); };
  var root = document.documentElement, calm = matchMedia('(prefers-reduced-motion: reduce)'), dark = matchMedia('(prefers-color-scheme: dark)');
  var clamp = function (v, a, b) { return v < a ? a : v > b ? b : v; }, ease = function (t) { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }, mix = function (a, b, t) { return a + (b - a) * t; };
  var hash = function (i) { var s = Math.sin(i * 12.9898 + 4.1) * 43758.5453; return s - Math.floor(s); };

  /* ---------- the pieces, read from the library in the page. Everything else follows from this list ---------- */
  var items = $$('.w').map(function (el) {
    var d = el.dataset;
    return { el: el, id: el.id.slice(2), i: d.i ? +d.i : 1e6, when: d.y === 'progress' ? 9999 : +d.y, y: d.y, k: d.k, F: d.f, G: d.g, M: d.m, P: d.p, t: $('.w-t', el).textContent, s: $('.w-t b', el).textContent, v: $('.w-v', el).textContent, say: $('.w-say', el).textContent, a: $('.w-a', el).textContent };
  }).sort(function (a, b) { return a.when - b.when || a.i - b.i; }); // oldest first, which is also how a cable is packed: core first
  var N = items.length, byId = {}; items.forEach(function (x, n) { x.i = n; byId[x.id] = x; });
  var name = { F: {}, G: {}, M: {}, P: {} };
  $$('.side button').forEach(function (b) { name[b.dataset.side][b.dataset.key] = $('b', b).textContent.replace(/\u00ad/g, ''); }); // without the hint where a long word may be divided name.F = Object.assign({}, name.G, name.F); name.G = name.F;
  var KIND = { article: 'Journal article', chapter: 'Book chapter', paper: 'Working paper', review: 'Under review', policy: 'Policy piece' };
  var tipOf = function (x) { return x.k === 'policy' ? 'v' : x.k === 'review' ? 'r' : 'c'; };
  var yearText = function (x) { return x.y === 'progress' ? 'under review' : x.y; };
  var esc = function (s) { return s.replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };

  /* ---------- the numbers in the text ---------- */
  var ONES = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' '), TENS = 'twenty thirty forty fifty sixty seventy eighty ninety'.split(' ');
  var word = function (n) { return n < 20 ? ONES[n] : n < 100 ? TENS[Math.floor(n / 10) - 2] + (n % 10 ? '-' + ONES[n % 10] : '') : String(n); };
  var count = function (f) { return items.filter(f).length; };
  var sums = { all: N, policy: count(function (x) { return x.k === 'policy'; }), research: count(function (x) { return x.k !== 'policy'; }), articles: count(function (x) { return x.k === 'article'; }),
    lead: count(function (x) { return x.k !== 'policy' && /^Tamasiga/.test(x.a.trim()); }), joined: count(function (x) { return x.F !== x.G; }) };
  $$('[data-n]').forEach(function (e) { var n = sums[e.dataset.n], as = e.dataset.as; e.textContent = !as ? n : as === 'word' ? word(n) : word(n).charAt(0).toUpperCase() + word(n).slice(1); });
  $$('[data-nf]').forEach(function (e) { e.textContent = count(function (x) { return x.F === e.dataset.nf || x.G === e.dataset.nf; }); });
  $$('.side li').forEach(function (li) { var b = $('button', li), n = count(function (x) { return x[b.dataset.side] === b.dataset.key; }); li.hidden = !n; $('span', b).firstChild.data = n; });

  /* ---------- where each piece joins the career. Those under review or dated later join at the newest year ---------- */
  var years = $$('.year').filter(function (r) { return !r.hasAttribute('data-mute'); });
  items.forEach(function (x) { x.at = years.reduce(function (r, o) { return +o.dataset.at <= x.when ? o.dataset.at : r; }, years[0].dataset.at); });
  years.forEach(function (r) {
    var mine = items.filter(function (x) { return x.at === r.dataset.at; }), p = $('.joins', r); if (!mine.length) { if (p) p.remove(); return; }
    if (!p) { p = document.createElement('p'); p.className = 'joins'; $('.year-in', r).appendChild(p); }
    p.textContent = mine.length + (mine.length === 1 ? ' strand joins' : ' strands join') + (mine.some(function (x) { return x.y !== x.at; }) ? ', counting those under review or dated later' : '');
  });

  /* ---------- the drawing of the cable cut through ---------- */
  (function () {
    var cut = $('.cut'); if (!window.Poses || ($$('circle', cut).length === N && items.every(function (x) { return $('[data-id="' + x.id + '"]', cut); }))) return;
    var far = 0, seats = Poses.rings(N); cut.innerHTML = items.map(function (x, n) { var r = seats[n]; far = Math.max(far, r.R); return '<circle class="' + tipOf(x) + '" data-id="' + x.id + '" cx="' + (r.R * Math.cos(r.th)).toFixed(3) + '" cy="' + (r.R * Math.sin(r.th)).toFixed(3) + '" r=".47"><title>' + esc(x.s) + ', ' + yearText(x) + '</title></circle>'; }).join('');
    far += .73; cut.setAttribute('viewBox', [-far, -far, 2 * far, 2 * far].join(' '));
  })();

  /* ================================================================== the cable */
  var W = innerWidth, H = innerHeight, small = W < 761, touch = matchMedia('(any-pointer: coarse)').matches, canvas = $('#cable'), room = $('.room'), S = small ? 176 : 236, cab = wire();
  function wire() { try { return window.Cable && Cable(canvas, { n: N, s: S, k: 16 }) || null; } catch (e) { return null; } }
  root.classList.add(cab ? 'gl' : 'no-gl');

  var shape = {}, rings = cab ? Poses.rings(N) : [], half = cab ? Poses.rings(Math.ceil(N / 2)) : [];
  var lift = new Float32Array(N), dim = new Float32Array(N), wantLift = new Float32Array(N), wantDim = new Float32Array(N);
  var hover = -1, chosen = null, pointer = { x: 0, y: 0, on: 0, want: 0, gx: 0, gy: 0 }, scene = '', opened = calm.matches ? 1 : 0, closed = 0, pulse = -1, lamp = 0, lit = -1, ratio = 1, most = 3, full = 1, tired = false, later1 = 0, crawl = 0, raf = 0, then = 0, slow = 0, frames = 0, clock = 0, woke = 0, over = 0, rode = -1;
  var place = {};                                  // page positions of what the strands are tied to

  function blank() { return { p: new Float32Array(N * S * 4), a: new Float32Array(N * S * 4) }; }
  function set(q, i, j, x, y, z, r, ox, oy, oz, b) { var k = (i * S + j) * 4; q.p[k] = x; q.p[k + 1] = y; q.p[k + 2] = z; q.p[k + 3] = r; q.a[k] = ox; q.a[k + 1] = oy; q.a[k + 2] = oz; q.a[k + 3] = b; }
  function page(el) { var r = el.getBoundingClientRect(); return { l: r.left - W / 2, r: r.right - W / 2, t: r.top + scrollY, b: r.bottom + scrollY, w: r.width, h: r.height }; }

  /* 1. The opening: a cable that passes behind him and opens at the right */
  function fan(q, open) {
    var tall = small || W < H * .98, m = page($('.him')), t = small ? .42 : .5, d = tall ? W * .0175 : clamp(W * .0104, 9, 19), top = page($('#top')).t;
    var U = function (u, v, z) { return [m.l + u * m.w, m.t + v * m.h, z || 0]; };
    var c = tall ? [[-W * .62, m.t + m.h * .60, 20], U(-.06, .70, 40), U(.30, .62, -60), U(.70, .545, -20)]
                  : [[-W * .58, m.t + m.h * .555, 30], [-W * .30, m.t + m.h * .73, 50], U(.36, .75, -80), U(1.0, .625, -20)];
    var edge = W / 2 + 70, y1 = tall ? m.t + m.h * .06 : top + H * .235, y2 = tall ? m.t + m.h * .64 : top + H * .80;
    var e = Poses.bez(c, 1), f = Poses.bez(c, .97), dx = e[0] - f[0], dy = e[1] - f[1], n = Math.hypot(dx, dy), ux = dx / n, uy = dy / n, run = edge - e[0];
    var ax = Poses.axis(function (s) { var u = s / t; if (u <= 1) return Poses.bez(c, u); u = (s - t) / (1 - t); return [e[0] + ux * run * 1.05 * u, e[1] + uy * run * u + (u * u) * ((y1 + y2) / 2 - e[1] - uy * run) , e[2]]; }, S);
    var jf = Math.round(t * (S - 1)), L = ax[jf].l, turns = (small ? 2.1 : 2.7);
    var off = function (i, j) {
      var r = rings[i], dir = r.ring % 2 ? 1 : -1, u = ax[j].l / L, q0 = .62, w = u < q0 ? u : u < 1 ? q0 + (1 - q0) * (1 - Math.pow(1 - (u - q0) / (1 - q0), 2)) / 2 : q0 + (1 - q0) / 2 + (u - 1) * .55 * (1 - open);
      var th = r.th + dir * w * turns * 6.2832, k = Math.cos(th) * r.R * d, s = Math.sin(th) * r.R * d, a = ax[j]; return [a.n[0] * k + a.b[0] * s, a.n[1] * k + a.b[1] * s, a.n[2] * k + a.b[2] * s];
    };
    var rank = [], i, j; rings.map(function (r, i) { return { i: i, v: off(i, jf)[1] }; }).sort(function (a, b) { return a.v - b.v; }).forEach(function (x, k) { rank[x.i] = k / (N - 1); });
    for (i = 0; i < N; i++) {
      var f0 = off(i, jf), f1 = off(i, jf - 1), a0 = ax[jf].p, a1 = ax[jf - 1].p, p0 = [a0[0] + f0[0], a0[1] + f0[1], a0[2] + f0[2]], tw = [p0[0] - a1[0] - f1[0], p0[1] - a1[1] - f1[1], p0[2] - a1[2] - f1[2]], tm = Math.hypot(tw[0], tw[1], tw[2]) || 1;
      var v = rank[i], h = hash(i), l1 = run * (.40 + .12 * h), E = [edge, y1 + (y2 - y1) * v + (h - .5) * H * .012, f0[2] * 4 + (h - .5) * 120], ph = mix(tall ? .95 : .92, -.12, v), el = run * .55;
      var B = [p0, [p0[0] + tw[0] / tm * l1, p0[1] + tw[1] / tm * l1, p0[2] + tw[2] / tm * l1], [E[0] - Math.cos(ph) * el, E[1] + Math.sin(ph) * el, E[2]], E], m0 = Math.hypot(f0[0], f0[1], f0[2]) || 1;
      for (j = 0; j < S; j++) {
        var o = off(i, j), a = ax[j].p, mo = Math.hypot(o[0], o[1], o[2]) || 1;
        if (j <= jf || !open) set(q, i, j, a[0] + o[0], a[1] + o[1], a[2] + o[2], d / 2, o[0] / mo, -o[1] / mo, o[2] / mo, 1);
        else { var u = (j - jf) / (S - 1 - jf), p = Poses.bez(B, u); set(q, i, j, p[0], p[1], p[2], d / 2, f0[0] / m0, -f0[1] / m0, f0[2] / m0, Math.max(0, 1 - u * 3)); }
      }
    }
    q.free = jf / (S - 1);
  }

  /* 2. Beside the text: the loose strands fall and hang as a ribbon that turns once (a slim cable on phones).
        Up to the point where the cable opens they stay where they are in the opening */
  function harp(q, A) {
    var jf = Math.round(A.free * (S - 1)), top = page($('#for')).t + (small ? 40 : -H * .02), end = page($('#connects')).t + (small ? 10 : H * .02), i, j, k;
    var gap = clamp(W * .0063, 6, 11), d = 4.3;
    function hang(i, y) {
      var u = (y - top) / (end - top);
      if (small) { var r = rings[i], th = r.th + (r.ring % 2 ? 1 : -1) * (y - top) / 640 * 6.2832, c = Math.cos(th), s = Math.sin(th); return [W / 2 - 27 + Math.sin(u * 7) * 5 + c * r.R * d, y, s * r.R * d, d / 2, c, 0, s, 1]; }
      var w = (i - (N - 1) / 2) * gap, f = mix(-.35, 2.95, ease(u * 1.1 - .05)), xc = W * .305 + Math.sin(u * 5.2 + .6) * W * .018;
      return [xc + w * Math.cos(f), y, w * Math.sin(f) * .95, gap * .44, -Math.sin(f), 0, Math.cos(f), .35 * Math.abs(Math.sin(f))];
    }
    for (i = 0; i < N; i++) {
      for (j = 0; j <= jf; j++) { k = (i * S + j) * 4; set(q, i, j, A.p[k], A.p[k + 1], A.p[k + 2], A.p[k + 3], A.a[k], A.a[k + 1], A.a[k + 2], A.a[k + 3]); }
      k = (i * S + jf) * 4; var p0 = [A.p[k], A.p[k + 1], A.p[k + 2]], h0 = hang(i, top), t = [p0[0] - A.p[k - 4], p0[1] - A.p[k - 3], p0[2] - A.p[k - 2]], m = Math.hypot(t[0], t[1], t[2]) || 1, l = small ? 60 : W * .10;
      var c = [p0, [p0[0] + t[0] / m * l, p0[1] + t[1] / m * l, p0[2] + t[2] / m * l], [h0[0], h0[1] - (small ? 180 : H * .24), h0[2]], h0];
      var n = S - 1 - jf, bendn = clamp(Math.round(n * .26), 12, n - 10), r0 = A.p[k + 3], b0 = A.a[k + 3];
      for (j = 1; j <= n; j++) {
        if (j <= bendn) { var u = j / bendn, p = Poses.bez(c, u), e = ease(u); set(q, i, jf + j, p[0], p[1], p[2], mix(r0, h0[3], e), mix(A.a[k], h0[4], e), mix(A.a[k + 1], h0[5], e), mix(A.a[k + 2], h0[6], e), mix(b0, h0[7], e) * (1 - Math.sin(u * 3.1416) * .8)); }
        else { var g = hang(i, top + (end - top) * (j - bendn) / (n - bendn)); set(q, i, jf + j, g[0], g[1], g[2], g[3], g[4], g[5], g[6], g[7]); }
      }
    }
    q.free = A.free;
  }

  /* 3. The switchboard. Pieces that make the same connection run as one cable, from the contact of their main subject to the contact of what they connect with.
        The cables are twisted once in twelve diameters and bent no tighter than real ones. How they move is worked out the way it happens in copper: a wire is a slender beam
        that resists bending, has weight, and stops swinging slowly in long waves and quickly in short ones (Euler and Bernoulli, solved implicitly, so that it stays calm at any number of pictures a second) */
  var K = 25, DT = 1 / 120, wires = [], cables = [], live = cab ? blank() : null, awake = false, seatOf = {}, sel = { a: null, b: null, first: '' }, spark = 0, flip = 0;
  var smooth = function (t) { return t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t); };

  /* a wire is known at K points. A cubic spline through them gives every sample */
  var spline = (function () {
    var g = [0], k; for (k = 1; k < K - 1; k++) g[k] = 1 / (4 - g[k - 1]);
    function table(n) { var t = [], j; for (j = 0; j < n; j++) { var x = j / (n - 1) * (K - 1), i = Math.min(K - 2, x | 0), f = x - i, h = 1 - f; t.push([i, h * h * h / 6, (3 * f * f * f - 6 * f * f + 4) / 6, (-3 * f * f * f + 3 * f * f + 3 * f + 1) / 6, f * f * f / 6, -h * h / 2, (3 * f * f - 4 * f) / 2, (-3 * f * f + 2 * f + 1) / 2, f * f / 2]); } return t; }
    /* the control points for one coordinate (o is 0 for x and 1 for y), kept one place to the right to make room for one before the first */
    function through(v, o, c) { c[1] = v[o]; c[K] = v[(K - 1) * 2 + o]; for (k = 1; k < K - 1; k++) c[k + 1] = (6 * v[k * 2 + o] - c[k]) * g[k]; for (k = K - 2; k > 0; k--) c[k + 1] -= g[k] * c[k + 2]; c[0] = 2 * c[1] - c[2]; c[K + 1] = 2 * c[K] - c[K - 1]; return c; }
    return { table: table, through: through };
  })();
  var fine = cab ? spline.table(S) : null, rough = cab ? spline.table(cab.R) : null, cx = new Float64Array(K + 2), cy = new Float64Array(K + 2);

  /* the shape in which a wire lies still between two contacts: it leaves both of them straight. D: thickness of its cable, sag: how far it hangs */
  var cumX = new Float64Array(49), cumY = new Float64Array(49), cumL = new Float64Array(49);
  function course(ax, ay, bx, by, D, sag, out) {
    var L = bx - ax, h = by - ay, k = clamp(Math.sqrt(.667 * Math.abs(h) * D * 5), .44 * L, .96 * L), j, n = 48;
    for (j = 0; j <= n; j++) {
      var t = j / n, u = 1 - t; cumX[j] = ax + 3 * u * u * t * k + 3 * u * t * t * (L - k) + t * t * t * L; cumY[j] = ay + h * t * t * (3 - 2 * t) + sag * 16 * t * t * u * u;
      cumL[j] = j ? cumL[j - 1] + Math.hypot(cumX[j] - cumX[j - 1], cumY[j] - cumY[j - 1]) : 0;
    }
    if (out) { var g = 0; for (j = 0; j < K; j++) { var s = j / (K - 1) * cumL[n]; while (g < n - 1 && cumL[g + 1] < s) g++; var f = (s - cumL[g]) / (cumL[g + 1] - cumL[g] || 1); out[j * 2] = mix(cumX[g], cumX[g + 1], f); out[j * 2 + 1] = mix(cumY[g], cumY[g + 1], f); } }
    return cumL[n];
  }

  /* the beam: (mass + damping + stiffness) times the new deviation = momentum + forces. The matrix has five diagonals and is prepared once for each stiffness */
  function beam(hz, held, grip) { // held: where a hand holds it, if one does
    var kb = Math.pow(hz * 6.2832 / .0462, 2), cm = 5.5, cb = kb * .0024, B = kb + cb / DT, a0 = 1 / (DT * DT) + cm / DT + 6 * B, a1 = -4 * B, n = K - 4, D = [], l1 = [], l2 = [], i;
    for (i = 0; i < n; i++) { l2[i] = i > 1 ? B / D[i - 2] : 0; l1[i] = i ? (a1 - (i > 1 ? l2[i] * D[i - 2] * l1[i - 1] : 0)) / D[i - 1] : 0; D[i] = a0 + (i === held ? grip : 0) - (i ? l1[i] * l1[i] * D[i - 1] : 0) - (i > 1 ? l2[i] * l2[i] * D[i - 2] : 0); }
    return { hz: hz, cm: cm, cb: cb, D: D, l1: l1, l2: l2, n: n };
  }
  var beams = [2.05, 2.25, 2.5, 2.75, 3].map(function (hz) { return beam(hz); }), GRIP = 60000, dev = new Float64Array(K), rhs = new Float64Array(K);
  function step(w, h) {
    var b = h ? h.beam : w.beam, n = b.n, o, i, k, fast = 0;
    for (o = 0; o < 2; o++) {
      for (k = 0; k < K; k++) dev[k] = k < 2 || k > K - 3 ? 0 : w.P[k * 2 + o] - w.G[k * 2 + o];
      for (i = 0; i < n; i++) { k = i + 2; rhs[i] = (dev[k] + w.V[k * 2 + o] * DT) / (DT * DT) + b.cm * dev[k] / DT + b.cb / DT * (dev[k - 2] - 4 * dev[k - 1] + 6 * dev[k] - 4 * dev[k + 1] + dev[k + 2]) + (h && h.k === k ? GRIP * (h.to[o] - w.G[k * 2 + o]) : 0); }
      for (i = 0; i < n; i++) rhs[i] -= (i ? b.l1[i] * rhs[i - 1] : 0) + (i > 1 ? b.l2[i] * rhs[i - 2] : 0);
      for (i = 0; i < n; i++) rhs[i] /= b.D[i];
      for (i = n - 1; i >= 0; i--) rhs[i] -= (i < n - 1 ? b.l1[i + 1] * rhs[i + 1] : 0) + (i < n - 2 ? b.l2[i + 2] * rhs[i + 2] : 0);
      for (k = 0; k < K; k++) { var q = k * 2 + o, to = w.G[q] + (k < 2 || k > K - 3 ? 0 : rhs[k - 2]), v = (to - w.P[q]) / DT; w.V[q] = k < 2 || k > K - 3 ? 0 : v; w.P[q] = to; if (v > fast) fast = v; else if (-v > fast) fast = -v; }
    }
    return fast;
  }

  /* how much light the neighbours take from a strand. One on its own keeps all of it, up to the contact */
  function crowd(n) { return [0, 0, .5, .65][n] || (n > 3 ? .8 : 0); }

  /* who sits where: contacts, cables, and the place of every strand in both */
  function board(q, of, move) {
    var L = $('.side.left'), R = $$('.side.right').filter(function (x) { return x.dataset.of === of; })[0], inside = small ? 7 : 15, X1 = page(L).r - inside, X2 = page(R).l + inside, at = { a: {}, b: {} }, room = 1e9, pairs = {}, i;
    function col(ul, side, key) { var l = $$('li', ul).filter(function (li) { return !li.hidden; }); l.forEach(function (li) { var r = page(li), k = $('button', li).dataset.key; at[side][k] = { li: li, y: (r.t + r.b) / 2, all: items.filter(function (x) { return x[key] === k; }) }; }); for (var k in at[side]) room = Math.min(room, page(at[side][k].li).h * .84 / (2 * Poses.pack(at[side][k].all.length).R + 1)); }
    col(L, 'a', 'F'); col(R, 'b', of); var d = Math.min(room, small ? 6.6 : clamp(W * .0072, 8, 11));
    items.forEach(function (x) { var k = x.F + '|' + x[of]; (pairs[k] = pairs[k] || { a: x.F, b: x[of], l: [] }).l.push(x); });
    cables = Object.keys(pairs).map(function (k) { var c = pairs[k], y1 = at.a[c.a].y, y2 = at.b[c.b].y; c.pack = Poses.pack(c.l.length); c.D = (2 * c.pack.R + 1) * d; c.y1 = y1; c.y2 = y2; c.len = course(X1, y1, X2, y2, c.D, 0); return c; });
    cables.forEach(function (c, n) { c.turn = c.pack.length > 1 ? 6.2832 * c.len / (c.D * 12) * (n % 2 ? 1 : -1) : 0; });
    cables.sort(function (a, b) { return b.len - a.len || b.l.length - a.l.length; }).forEach(function (c, n) { c.layer = n + 1; }); // the longest ways lie at the bottom, the straight ones on top
    /* in a contact, strands that leave upwards sit at the top */
    function seats(side, far) {
      for (var k in at[side]) (function (c) {
        var l = cables.filter(function (z) { return z[side] === k; }).sort(function (p, q) { return p[far] - q[far]; }), pk = Poses.pack(c.all.length), s = pk.map(function (r) { return [r.R * Math.cos(r.th) * d, r.R * Math.sin(r.th) * d]; }).sort(function (p, q) { return p[0] - q[0]; }), n = 0;
        c.li.style.setProperty('--r', ((pk.R + .5) * d).toFixed(1) + 'px'); l.forEach(function (z) { z.l.map(function (x, m) { return { i: x.i, y: z.pack[m].R * Math.cos(z.pack[m].th + (side === 'b' ? z.turn : 0)) }; }).sort(function (p, q) { return p.y - q.y; }).forEach(function (x) { (seatOf[x.i] = seatOf[x.i] || {})[side] = s[n++]; }); }); // and inside a cable the strands keep their order, so that none has to pass through another
      })(at[side][k]);
    }
    seats('a', 'y2'); seats('b', 'y1');
    cables.forEach(function (c, n) {
      c.l.forEach(function (x, m) {
        i = x.i; var w = wires[i] || (wires[i] = { i: i, P: new Float64Array(K * 2), V: new Float64Array(K * 2), G: new Float64Array(K * 2), sag: 0, ca: 0, cb: 0, m: 1 }), h = hash(n + 11), sl = seatOf[i];
        var now = { x1: X1, x2: X2, y1: c.y1, y2: c.y2, D: c.D, rad: d / 2, R: c.pack[m].R * d, th: c.pack[m].th, turn: c.turn, len: c.len, a0: sl.a[0], a1: sl.a[1], b0: sl.b[0], b1: sl.b[1], slack: small ? 2 + 3 * h : 5 + 9 * h, z: (small ? 6 : 14) * (h - .3),
          tight: crowd(c.l.length), ta: crowd(at.a[c.a].all.length), tb: crowd(at.b[c.b].all.length) };
        w.old = move && w.to ? w.now : null; w.to = now; w.now = w.old || now; w.cable = c; w.layer = c.layer; w.beam = beams[Math.min(4, (h * 3 | 0) + (c.pack.length > 3 ? 2 : c.pack.length > 1 ? 1 : 0))]; w.fall = small ? 5 : 20 + 12 * h;
        if (w.old) { w.m = 0; w.t = 0; w.wait = .02 + .26 * hash(i + 31) * (chosen && !chosen[i] ? 1 : .6); w.T = .62 + .0005 * Math.abs(now.y2 - w.old.y2) + .14 * hash(i + 5); }
        else { w.m = 1; w.sag = now.slack; w.ca = w.cb = 0; course(X1, c.y1, X2, c.y2, c.D, w.sag, w.G); w.P.set(w.G); w.V.fill(0); wind(q, w); q !== live && copyWire(live, q, i); }
        if (move) { var P = w.P, keep = [w.sag, w.ca, w.cb]; /* the shape at rest, for the way through the page */ w.P = new Float64Array(K * 2); course(X1, c.y1, X2, c.y2, c.D, now.slack, w.P); var was = w.now; w.now = now; w.ca = w.cb = 0; wind(q, w); w.now = was; w.P = P; w.sag = keep[0]; w.ca = keep[1]; w.cb = keep[2]; }
      });
    });
    q.free = 0; awake = true; shadows();
  }
  function copyWire(to, from, i) { to.p.set(from.p.subarray(i * S * 4, (i + 1) * S * 4), i * S * 4); to.a.set(from.a.subarray(i * S * 4, (i + 1) * S * 4), i * S * 4); }

  /* lays the strand of one wire around the middle of its cable. At both ends it takes its seat in the contact. Sample 0 is on the right */
  function wind(q, w) {
    var L = w.now, i = w.i, j, X = spline.through(w.P, 0, cx), Y = spline.through(w.P, 1, cy), r = L.rad, near = lift[i] * 22 + L.z, e0 = small ? 8 : 16, e1 = Math.min(small ? 74 : 150, L.len * .3);
    var c = Math.cos(L.th), s = Math.sin(L.th), dc = Math.cos(L.turn / (S - 1)), ds = Math.sin(L.turn / (S - 1)), cE = Math.cos(L.th + L.turn), sE = Math.sin(L.th + L.turn), a0 = mix(L.a0, L.R * c, w.ca), a1 = mix(L.a1, L.R * s, w.ca), b0 = mix(L.b0, L.R * cE, w.cb), b1 = mix(L.b1, L.R * sE, w.cb), ta = mix(L.ta, L.tight, w.ca), tb = mix(L.tb, L.tight, w.cb);
    var za = mix(Math.abs(L.a1) + r * .35, L.R * s, w.ca), zb = mix(Math.abs(L.b1) + r * .35, L.R * sE, w.cb); // for the light: in a contact it is the upper cable that is seen, wherever its strands sit
    for (j = 0; j < S; j++) {
      var t = fine[j], n = t[0], x = X[n] * t[1] + X[n + 1] * t[2] + X[n + 2] * t[3] + X[n + 3] * t[4], y = Y[n] * t[1] + Y[n + 1] * t[2] + Y[n + 2] * t[3] + Y[n + 3] * t[4], tx = X[n] * t[5] + X[n + 1] * t[6] + X[n + 2] * t[7] + X[n + 3] * t[8], ty = Y[n] * t[5] + Y[n + 1] * t[6] + Y[n + 2] * t[7] + Y[n + 3] * t[8], m = Math.sqrt(tx * tx + ty * ty) || 1;
      tx /= m; ty /= m; var u = j / (S - 1), at = u * L.len, wa = 1 - smooth((at - e0) / (e1 - e0)), wb = 1 - smooth((L.len - at - e0) / (e1 - e0)), k = 1 - wa - wb, on = L.R * c * k + a0 * wa + b0 * wb, oz = L.R * s * k + a1 * wa + b1 * wb, lz = L.R * s * k + za * wa + zb * wb, mo = Math.sqrt(on * on + lz * lz) || 1, o = (i * S + S - 1 - j) * 4;
      q.p[o] = x - ty * on; q.p[o + 1] = y + tx * on; q.p[o + 2] = oz + near * 4 * u * (1 - u); q.p[o + 3] = r; q.a[o] = -ty * on / mo; q.a[o + 1] = -tx * on / mo; q.a[o + 2] = lz / mo; q.a[o + 3] = ta * wa + tb * wb + L.tight * k;
      m = c * dc - s * ds; s = s * dc + c * ds; c = m;
    }
  }

  /* the middle line of every cable, for its shadow */
  function shadows() {
    var n = cab.R + 1, j; cab.row.fill(0);
    cables.forEach(function (c, z) {
      var w = wires[c.l[0].i], X = spline.through(w.P, 0, cx), Y = spline.through(w.P, 1, cy), o = z * n * 4, here = 1, on = 0; c.l.forEach(function (x) { here = Math.min(here, wires[x.i].m); on = Math.max(on, 1 - .92 * smooth(dim[x.i] * 2 - 1)); });
      for (j = 0; j < cab.R; j++) { var t = rough[j], k = t[0], q = o + j * 4; cab.row[q] = X[k] * t[1] + X[k + 1] * t[2] + X[k + 2] * t[3] + X[k + 3] * t[4]; cab.row[q + 1] = Y[k] * t[1] + Y[k + 1] * t[2] + Y[k + 2] * t[3] + Y[k + 3] * t[4]; }
      j = o + cab.R * 4; cab.row[j] = c.layer + (chosen && chosen[c.l[0].i] ? 64 : 0) + (c === upper ? 32 : 0); cab.row[j + 1] = .62 * on * smooth(here * 4 - 3); cab.row[j + 2] = small ? 7 : 11; cab.row[j + 3] = c.D / 2 * .92;
    });
    cab.fresh = true;
  }

  /* A cable can be taken hold of and pulled. It bends as far as a stiff wire would, resists more and more, and swings back when it is let go */
  var grab = null, upper = null;                // upper: the cable that was pulled last. It lies on top
  function takeHold(i, x, y) { // x and y on the page
    var c = wires[i].cable, w = wires[c.l[0].i], best = 1e9, at = 0, k; for (k = 3; k < K - 3; k++) { var d = Math.hypot(w.P[k * 2] - x, w.P[k * 2 + 1] - y); if (d < best) { best = d; at = k; } }
    grab = { on: false, i: i, cable: c, k: at, x: x, y: y, px: w.P[at * 2], py: w.P[at * 2 + 1], to: [w.P[at * 2], w.P[at * 2 + 1]], beam: beam(w.beam.hz, at - 2, GRIP) };
    var tx = w.G[at * 2 + 2] - w.G[at * 2 - 2], ty = w.G[at * 2 + 3] - w.G[at * 2 - 1], m = Math.hypot(tx, ty) || 1; grab.nx = -ty / m; grab.ny = tx / m;
  }
  function pull(x, y) {
    var dx = x - grab.x, dy = y - grab.y, n = dx * grab.nx + dy * grab.ny, most = small ? 58 : 120, far = most * (1 - Math.exp(-Math.abs(n) / most)) * (n < 0 ? -1 : 1), along = clamp((dx * grab.ny - dy * grab.nx) * .22, -18, 18);
    grab.to[0] = grab.px + far * grab.nx + along * grab.ny; grab.to[1] = grab.py + far * grab.ny - along * grab.nx; awake = true; need();
  }
  function letGo() { if (grab) { grab = null; awake = true; document.body.style.cursor = ''; need(); } }
  /* a mouse that brushes across the cables makes them quiver like strings */
  function brush(x0, y0, x1, y1, sec) {
    var vx = clamp((x1 - x0) / sec, -2600, 2600), vy = clamp((y1 - y0) / sec, -2600, 2600), hit = false;
    cables.forEach(function (c) {
      var P = wires[c.l[0].i].P, k, j; if (chosen && !chosen[c.l[0].i]) return;
      for (k = 2; k < K - 3; k++) {
        var ax = P[k * 2], ay = P[k * 2 + 1], bx = P[k * 2 + 2] - ax, by = P[k * 2 + 3] - ay, u = (x0 - ax) * by - (y0 - ay) * bx, v = (x1 - ax) * by - (y1 - ay) * bx; if (u * v >= 0) continue;
        var f = u / (u - v), m = bx * bx + by * by, at = ((x0 + (x1 - x0) * f - ax) * bx + (y0 + (y1 - y0) * f - ay) * by) / m; if (at < 0 || at > 1) continue;
        var l = Math.sqrt(m), nx = -by / l, ny = bx / l, kick = (vx * nx + vy * ny) * .24; hit = true;
        c.l.forEach(function (x) { for (j = 2; j < K - 2; j++) { var g = kick * Math.exp(-Math.pow((j - k - at) / 2.6, 2)); wires[x.i].V[j * 2] += nx * g; wires[x.i].V[j * 2 + 1] += ny * g; } }); return;
      }
    });
    if (hit) { awake = true; need(); }
  }

  /* moves all wires on by dt seconds. Returns false when everything lies still */
  function swing(dt) {
    var steps = calm.matches ? 0 : clamp(Math.round(dt / DT), 1, 6), any = false;
    wires.forEach(function (w) {
      var i = w.i, turned = false, k;
      if (w.m < 1) { // the end is pulled out of one contact, carried to the other as a hand would carry it, and pushed in
        w.t += calm.matches ? 9 : dt; var q = clamp((w.t - w.wait) / w.T, 0, 1), o = w.old, z = w.to; w.m = q; turned = true;
        var e = clamp((q - .10) / .80, 0, 1); e = e * e * e * (10 + e * (6 * e - 15)); var out = smooth(q / .22) * smooth((1 - q) / .22) * (small ? 16 : 74), now = {}; for (k in z) now[k] = mix(o[k], z[k], e); now.x2 = z.x2 - out; now.R *= 1 - .92 * Math.sin(q * Math.PI); w.now = now; // on its way a strand is on its own; it winds in when it arrives
        if (q >= 1) { w.now = z; w.old = null; }
      }
      var L = w.now, on = !chosen || chosen[i], want = L.slack + (chosen ? on ? -L.slack * .8 : w.fall : 0) + (w.m < 1 ? (small ? 6 : 26) * Math.sin(w.m * 3.1416) : 0), f = calm.matches ? 1 : 1 - Math.exp(-dt * 11);
      if (Math.abs(want - w.sag) > .04) { w.sag += (want - w.sag) * f; turned = true; }
      var ca = sel.b && on ? 1 : 0, cb = sel.a && on ? 1 : 0; // alone in a contact, the chosen strands move to its middle
      if (chosen && !on) { ca = w.ca; cb = w.cb; }
      if (Math.abs(ca - w.ca) > .002) { w.ca += (ca - w.ca) * f; turned = true; } if (Math.abs(cb - w.cb) > .002) { w.cb += (cb - w.cb) * f; turned = true; }
      if (turned) course(L.x1, L.y1, L.x2, L.y2, L.D, w.sag, w.G);
      if (!steps) { w.P.set(w.G); w.V.fill(0); } else {
        var h = grab && grab.on && w.cable === grab.cable ? grab : null; for (k = 0; k < steps; k++) if (step(w, h) > 1.2) turned = true; if (h) turned = true;
      }
      if (turned) any = true; w.stir = turned;
    });
    return any;
  }

  /* From the ribbon to the switchboard every strand slides along its own way: down, round, and through to the left.
     So nothing sweeps across the text. A way is a table of points at equal distances */
  var M = 560, way = null, from = null, to = null, turnOf = [];
  function feed(B, C) {
    if (!way) { way = blank2(); from = new Float32Array(N * S); to = new Float32Array(N * S); }
    var pts = [], i, j, k, bt = page($('.board')), n1 = 28;
    for (i = 0; i < N; i++) {
      pts.length = 0; for (j = 0; j < S; j++) { k = (i * S + j) * 4; pts.push([B.p[k], B.p[k + 1], B.p[k + 2], B.p[k + 3], B.a[k], B.a[k + 1], B.a[k + 2], B.a[k + 3]]); }
      var e = pts[S - 1], c0 = i * S * 4, P3 = [C.p[c0], C.p[c0 + 1], C.p[c0 + 2]], c = [[e[0], e[1], e[2]], [e[0], mix(e[1], P3[1], .6), e[2] * .6], [P3[0] + (small ? 26 : W * .15), P3[1], P3[2]], P3];
      for (j = 1; j < n1; j++) { var u = j / n1, p = Poses.bez(c, u); pts.push([p[0], p[1], p[2], mix(e[3], C.p[c0 + 3], u), mix(e[4], 0, u), 0, mix(e[6], 1, u), e[7] * (1 - u)]); }
      for (j = 0; j < S; j += 2) { k = (i * S + j) * 4; pts.push([C.p[k], C.p[k + 1], C.p[k + 2], C.p[k + 3], 0, 0, 1, 0]); }
      k = (i * S + S - 1) * 4; pts.push([C.p[k], C.p[k + 1], C.p[k + 2], C.p[k + 3], 0, 0, 1, 0]);
      var cum = [0]; for (j = 1; j < pts.length; j++) cum[j] = cum[j - 1] + Math.hypot(pts[j][0] - pts[j - 1][0], pts[j][1] - pts[j - 1][1], pts[j][2] - pts[j - 1][2]);
      var L = cum[pts.length - 1], b0 = cum[S - 1 + n1], g = 0;
      for (j = 0; j < M; j++) { var s = j / (M - 1) * L; while (g < pts.length - 2 && cum[g + 1] < s) g++; var f = cum[g + 1] > cum[g] ? clamp((s - cum[g]) / (cum[g + 1] - cum[g]), 0, 1) : 0, a = pts[g], b = pts[g + 1]; for (k = 0; k < 4; k++) { way.p[(i * M + j) * 4 + k] = mix(a[k], b[k], f); way.a[(i * M + j) * 4 + k] = mix(a[k + 4], b[k + 4], f); } }
      for (j = 0; j < S; j++) { from[i * S + j] = cum[j] / L * (M - 1); to[i * S + j] = mix(b0, L, j / (S - 1)) / L * (M - 1); }
      turnOf[i] = clamp((P3[1] - bt.t) / bt.h, 0, 1);
    }
  }
  function blank2() { return { p: new Float32Array(N * M * 4), a: new Float32Array(N * M * 4) }; }

  /* 4. The career: the trunk runs down the page and each piece joins at its year */
  function trunk(q) {
    var x0 = page($('.trunk')).l, sec = page($('#career')), rows = $$('.year'), at = {}, i, j, k;
    rows.forEach(function (r, n) { if (r.hasAttribute('data-mute')) return; var p = page(r), nx = rows[n + 1] ? page(rows[n + 1]).t : p.b; at[r.dataset.at] = [p.t + 26, Math.max(p.b, Math.min(nx, p.b + 60))]; });
    var d = small ? 4.5 : clamp(W * .0092, 8, 15), end = sec.b + 60, groups = {};
    items.forEach(function (x) { (groups[x.at] = groups[x.at] || []).push(x.i); });
    var join = []; for (k in groups) { var g = groups[k], s = at[k] || [sec.t + 300, sec.t + 400]; g.forEach(function (i, n) { join[i] = s[0] + (n + .35) / g.length * Math.max(40, s[1] - s[0] - 30); }); }
    for (i = 0; i < N; i++) {
      var r = rings[i], y = join[i], back = small ? 120 : 190 + 80 * hash(i), dir = r.ring % 2 ? 1 : -1, wind = small ? 420 : 760, foot = y + (small ? 90 : 170);
      var th = function (Y) { return r.th + dir * (Y - sec.t) / wind * 6.2832; }, seat = [x0 + Math.cos(th(foot)) * r.R * d, foot, Math.sin(th(foot)) * r.R * d];
      var X0 = -W / 2 - 50, c = [[X0, y - back + 40 * hash(i + 3), 40 * (hash(i + 5) - .5)], [mix(X0, x0, .62), y - back + 40 * hash(i + 3), 30], [seat[0] + Math.sin(th(foot)) * dir * 6.2832 / wind * r.R * d * back * .62, foot - back * .62, seat[2] - Math.cos(th(foot)) * dir * 6.2832 / wind * r.R * d * back * .62], seat];
      var arc = Math.hypot(x0 - X0, back) * 1.1, rest = Math.max(end - foot, 1), cutj = clamp(Math.round((S - 1) * arc / (arc + rest)), 24, S - 20);
      for (j = 0; j < S; j++) {
        if (j <= cutj) { var u = j / cutj, p = Poses.bez(c, u), b = ease((u - .72) / .28); set(q, i, j, p[0], p[1], p[2], d / 2, Math.cos(th(foot)), 0, Math.sin(th(foot)), b * (r.ring > 1 ? 1 : .8)); }
        else { var Y = foot + (end - foot) * (j - cutj) / (S - 1 - cutj), co = Math.cos(th(Y)), si = Math.sin(th(Y)); set(q, i, j, x0 + co * r.R * d, Y, si * r.R * d, d / 2, co, 0, si, r.ring > 1 ? 1 : .8); }
      }
    }
    q.free = 0;
  }

  /* 5. Contact: a cable cut in two. When c goes to 1 the ends meet. Like meets like: green to green, copper to copper */
  var seat = [], sideOf = [];
  (function () {
    var kinds = [[], [], []], pairs = [], rest = []; items.forEach(function (x) { kinds[x.k === 'policy' ? 1 : x.k === 'review' ? 2 : 0].push(x.i); });
    kinds.forEach(function (l) { while (l.length > 1) pairs.push([l.shift(), l.shift()]); rest = rest.concat(l); }); while (rest.length) pairs.push(rest.splice(0, 2));
    pairs.sort(function (a, b) { return hash(a[0] + 77) - hash(b[0] + 77); }).forEach(function (p, n) { p.forEach(function (i, s) { seat[i] = n; sideOf[i] = s; }); });
  })();
  function gap(q, c) {
    var m = page($('.gapbox')), y0 = (m.t + m.b) / 2, d = small ? 11.5 : clamp(W * .0135, 14, 24), g = mix(small ? 74 : 150, 0, c), bend = 1 - c, i, j;
    for (var side = 0; side < 2; side++) {
      var sg = side ? 1 : -1, far = sg * (W / 2 + 90), near = sg * g / 2;
      var ax = Poses.axis(function (t) { var u = side ? 1 - t : t, z = bend * Math.pow(u, 3) * (small ? 90 : 200); return [mix(far, near, u) - sg * bend * u * u * 10, y0 + Math.sin(u * 3.1416) * (small ? 10 : 22) * (side ? -1 : 1) * (.4 + .6 * bend) + bend * u * u * (side ? -14 : 14), z]; }, S), L = ax[S - 1].l;
      for (i = 0; i < N; i++) {
        if (sideOf[i] !== side) continue;
        var r = half[seat[i]], dir = r.ring % 2 ? 1 : -1;
        for (j = 0; j < S; j++) {
          var a = ax[j], w = (side ? a.l : a.l - L) / (small ? 330 : 720) * 6.2832 * dir, th = r.th + w, co = Math.cos(th) * r.R * d, si = Math.sin(th) * r.R * d, n = a.n, b = a.b;
          var ox = n[0] * co + b[0] * si, oy = n[1] * co + b[1] * si, oz = n[2] * co + b[2] * si, mo = Math.hypot(ox, oy, oz) || 1;
          set(q, i, j, a.p[0] + ox, a.p[1] + oy, a.p[2] + oz, d / 2, ox / mo, -oy / mo, oz / mo, 1);
        }
      }
    }
    q.free = 0;
  }

  function build() {
    if (!cab) return;
    if (!shape.A0) ['A0', 'A', 'B', 'C', 'D', 'E'].forEach(function (k) { shape[k] = blank(); });
    fan(shape.A0, 0); fan(shape.A, 1); harp(shape.B, shape.A); board(shape.C, side); feed(shape.B, shape.C); trunk(shape.D); gap(shape.E, closed);
    measure(); need();
  }
  function measure() { var t = function (s) { return page($(s)); }; place = { top: t('#top'), who: t('#for'), con: t('#connects'), board: t('.board'), car: t('#career'), cont: t('#contact'), end: document.body.offsetHeight }; }

  function sceneNow(m) { // m: how far beyond the window counts. Strands begin early, so that they are there before the reader is
    var y = scrollY, see = function (p) { return p.b > y - m && p.t < y + H + m; };
    if (y - m < place.con.b) return 'work'; if (see(place.car)) return 'career'; if (see(place.cont)) return 'contact'; return '';
  }
  var side = 'G', t2 = 0, calmPos = new Float32Array(N * S * 4); // where the strands lie before the hand moves them

  /* how far the strands have come on their way to the switchboard */
  function arrived() {
    if (scene !== 'work') return 0;
    var bt = place.board.t, y2 = Math.min(bt - H * (small ? .5 : .42), place.con.t - 8), y1 = Math.min(bt - H * 1.12, y2 - H * .5), t = clamp((scrollY - y1) / (y2 - y1), 0, 1); return calm.matches ? (t < .5 ? 0 : 1) : t; // all in place when the heading reaches the top, however low the window
  }
  function compose(now) {
    var y = scrollY, P0 = cab.pos, A0 = cab.aux, i, j, k, src, mid = H / 2 + y, sway = calm.matches ? 0 : 1;
    if (scene === 'work') {
      var t1 = clamp((y - H * .10) / (H * .80), 0, 1); if (calm.matches) t1 = t1 < .5 ? 0 : 1;
      lamp = mix(1, .42, t1);
      for (i = 0; i < N; i++) {
        var h = hash(i * 3 + 1), m0 = ease(opened * 1.45 - .45 * h), m1 = ease(t1 * 1.4 - .4 * h), m2 = ease(t2 * 1.45 - .45 * (turnOf[i] * .75 + .25 * hash(i + 40)));
        for (j = 0; j < S; j++) {
          k = (i * S + j) * 4; var x, Y, z, r, ox, oy, oz, b, u = j / (S - 1), q = shape.A;
          if (m2 > 0) q = null;
          if (q) {
            if (m1 < 1) {
              if (m0 < 1) { var z0 = shape.A0; x = mix(z0.p[k], q.p[k], m0); Y = mix(z0.p[k + 1], q.p[k + 1], m0); z = mix(z0.p[k + 2], q.p[k + 2], m0); b = mix(z0.a[k + 3], q.a[k + 3], m0); ox = mix(z0.a[k], q.a[k], m0); oy = mix(z0.a[k + 1], q.a[k + 1], m0); oz = mix(z0.a[k + 2], q.a[k + 2], m0); }
              else { x = q.p[k]; Y = q.p[k + 1]; z = q.p[k + 2]; ox = q.a[k]; oy = q.a[k + 1]; oz = q.a[k + 2]; b = q.a[k + 3]; }
              r = q.p[k + 3];
              if (sway && u > q.free) { var f = (u - q.free) / (1 - q.free); Y += Math.sin(now * .0006 + i * .53) * 7 * f * f * m0; z += Math.cos(now * .0005 + i * .9) * 10 * f * m0; }
            }
            if (m1 > 0) {
              src = shape.B; var bx = src.p[k], by = src.p[k + 1], bz = src.p[k + 2], br = src.p[k + 3];
              if (m1 < 1) { x = mix(x, bx, m1); Y = mix(Y, by, m1); z = mix(z, bz, m1); r = mix(r, br, m1); ox = mix(ox, src.a[k], m1); oy = mix(oy, src.a[k + 1], m1); oz = mix(oz, src.a[k + 2], m1); b = mix(b, src.a[k + 3], m1); }
              else { x = bx; Y = by; z = bz; r = br; ox = src.a[k]; oy = src.a[k + 1]; oz = src.a[k + 2]; b = src.a[k + 3]; }
            }
          }
          if (m2 >= 1) {
            src = live; x = src.p[k]; Y = src.p[k + 1]; z = src.p[k + 2]; r = src.p[k + 3]; ox = src.a[k]; oy = src.a[k + 1]; oz = src.a[k + 2]; b = src.a[k + 3];
          } else if (m2 > 0) {
            var at = mix(from[i * S + j], to[i * S + j], m2), i0 = Math.min(M - 2, at | 0), fr = at - i0, w0 = (i * M + i0) * 4, wp = way.p, wa = way.a;
            x = mix(wp[w0], wp[w0 + 4], fr); Y = mix(wp[w0 + 1], wp[w0 + 5], fr); z = mix(wp[w0 + 2], wp[w0 + 6], fr); r = mix(wp[w0 + 3], wp[w0 + 7], fr);
            ox = mix(wa[w0], wa[w0 + 4], fr); oy = mix(wa[w0 + 1], wa[w0 + 5], fr); oz = mix(wa[w0 + 2], wa[w0 + 6], fr); b = mix(wa[w0 + 3], wa[w0 + 7], fr);
            if (m2 > .9) { var last = (m2 - .9) * 10; src = shape.C; x += (live.p[k] - src.p[k]) * last; Y += (live.p[k + 1] - src.p[k + 1]) * last; z += (live.p[k + 2] - src.p[k + 2]) * last; } // onto the wires as they hang now
          }
          P0[k] = x; P0[k + 1] = mid - Y; P0[k + 2] = z; P0[k + 3] = r; A0[k] = ox; A0[k + 1] = oy; A0[k + 2] = oz; A0[k + 3] = b;
        }
      }
    } else {
      src = scene === 'career' ? shape.D : shape.E; lamp = .5;
      for (k = 0; k < P0.length; k += 4) { P0[k] = src.p[k]; P0[k + 1] = mid - src.p[k + 1]; P0[k + 2] = src.p[k + 2]; P0[k + 3] = src.p[k + 3]; }
      A0.set(src.a);
    }
    calmPos.set(P0);
    // the strands give way to the hand
    if (pointer.on > .01 && scene !== 'contact' && !(scene === 'work' && t2 >= 1)) { // on the switchboard they bend by themselves
      var px = pointer.x - W / 2, py = H / 2 - pointer.y, R = small ? 60 : 95, R2 = R * R, a = (scene === 'career' ? 5 : 15) * pointer.on;
      for (k = 0; k < P0.length; k += 4) { var dx = P0[k] - px, dy = P0[k + 1] - py, q2 = dx * dx + dy * dy; if (q2 < R2) { var w = 1 - q2 / R2, len = Math.sqrt(q2), g = a * w * w / (len + 10); P0[k] += dx * g; P0[k + 1] += dy * g; } }
    }
    var on = scene === 'work' && t2 >= 1; // on the switchboard cables lie over each other in order, and what was not chosen fades to a trace
    for (i = 0; i < N; i++) {
      k = i * 8; cab.strand[k] = items[i].k === 'policy' ? 1 : items[i].k === 'review' ? 2 : 0; cab.strand[k + 1] = lift[i]; cab.strand[k + 2] = dim[i]; cab.strand[k + 3] = hash(i) + (scene === 'contact' && sideOf[i] ? 2 : 0);
      cab.strand[k + 4] = on ? wires[i].layer + (chosen && chosen[i] ? 64 : 0) + (wires[i].cable === upper ? 32 : 0) : 0; cab.strand[k + 5] = on ? 1 - .90 * smooth(dim[i] * 2 - 1) : 1; cab.strand[k + 6] = scene !== 'work' || !chosen || chosen[i] ? 1 : 0;
    }
  }

  function wants() {
    var by = hover >= 0 && scene === 'work' && t2 >= 1 ? wires[hover].cable : null, only = scene === 'work' ? chosen : null; // a choice counts where it was made, not in the career or at the end of the page
    for (var i = 0; i < N; i++) { var on = !only || only[i], kin = by && wires[i].cable === by; wantLift[i] = hover === i ? 1 : kin ? .45 : only && on ? .3 : 0; wantDim[i] = on ? (hover >= 0 && hover !== i && !kin && !only ? .42 : 0) : hover === i ? 0 : 1; }
    awake = true; need();
  }

  function need() { if (cab && !raf) raf = requestAnimationFrame(tick); }
  /* The picture lies in the page and travels with it. On a phone the page moves first and the drawing follows a moment later:
     this way the strands stay with the words and the portrait, and reach under the browser's own bars */
  function ride(at) { if (at !== rode) { rode = at; canvas.style.transform = 'translateY(' + at + 'px)'; } }
  function tick(now) {
    raf = 0; if (!cab) return; var gapT = Math.max(0, now - then), dt = Math.min(.05, gapT / 1000 || .016), y = scrollY; then = now; clock += dt * 1000;
    var s = sceneNow(over), busy = false, i;
    if (s !== scene) { scene = s; if (s) root.setAttribute('data-scene', s); hover = -1; label(); wants(); if (!s) { cab.clear(); ride(0); } }
    if (!scene) return;
    var f = 1 - Math.exp(-dt * (calm.matches ? 60 : 11));
    for (i = 0; i < N; i++) { var a = wantLift[i] - lift[i], b = wantDim[i] - dim[i]; if (Math.abs(a) > .004 || Math.abs(b) > .004) busy = true; lift[i] += a * f; dim[i] += b * f; }
    if (Math.abs(pointer.want - pointer.on) > .01) busy = true; pointer.on += (pointer.want - pointer.on) * f; pointer.gx += (pointer.x / W - .5 - pointer.gx) * f * .4; pointer.gy += (pointer.y / H - .5 - pointer.gy) * f * .4;
    if (opened < 1) { opened = Math.min(1, opened + dt / 1.9); busy = true; }
    if (busy2()) busy = true;
    t2 = arrived();
    if (t2 > .85 && (awake || busy)) { awake = swing(dt); wires.forEach(function (w) { if (w.stir || busy) wind(live, w); }); shadows(); if (awake) busy = true; }
    if (spark) { pulse = calm.matches ? 9 : now < spark ? -1 : (now - spark) / 620 * 1.3 - .15 + 1e-6; if (pulse > 1.2) { pulse = -1; spark = 0; theBoard.classList.remove('is-running'); } busy = true; }
    // the gentle movement rests on very slow machines, and on phones when nobody has touched the page for a while
    var idle = !tired && !calm.matches && (!touch || now - woke < 45000) && (scene === 'contact' || (scene === 'work' && y < H * .95));
    // a slow machine draws less finely while things move. Thirty pictures a second is not slow: Safari does that to save power, and always inside a frame
    if (idle || busy) {
      frames++; if (gapT > 45 && gapT < 200) slow++; crawl = gapT > 120 && gapT < 1500 ? crawl + 1 : 0;
      if (crawl > 5) { tired = true; most = 1; } else if (frames > 45) { if (slow > 28) { if (ratio > 1) most = Math.max(1, ratio - .35); else tired = true; } frames = slow = 0; }
      if (ratio > most) { ratio = most; cab.size(W, H, ratio, over); }
    } else if (ratio < full) { clearTimeout(later1); later1 = setTimeout(function () { if (raf || !cab || !scene) return; ratio = full; cab.size(W, H, ratio, over); paint(scrollY); }, 180); } // at rest every machine shows the wires at full sharpness
    paint(y);
    if (idle || busy) need();
  }
  function paint(y) {
    var tt = calm.matches ? 0 : clock * .00022; compose(clock);
    var l = +(lamp * ease(opened * 1.6)).toFixed(3); if (l !== lit) { lit = l; room.style.setProperty('--lamp', l); }
    var light = scene === 'career' && !dark.matches ? 1 : 0, sec = scene === 'work' ? place.con : scene === 'career' ? place.car : place.cont, at = clamp(Math.round(y) - over, 0, Math.max(0, place.end - H - 2 * over)); ride(at);
    cab.draw({ light: light, pulse: pulse, flip: scene === 'work' ? flip : 0, fade: 1, split: scene === 'contact' ? 1 : 0, shift: y - at - over, mid: H / 2 + y, shades: scene === 'work' && t2 >= 1 ? cables.length : 0,
      from: scene === 'work' ? 0 : sec.t - at - 1, to: sec.b - at + 1, // it ends with its section and leaves no trace behind the next
      key: [-.35 + .22 * Math.sin(tt * 1.7) + pointer.gx * .5, .80, .49 + .12 * Math.cos(tt) - pointer.gy * .3],
      ground: light ? [.72, .73, .71] : [.010, .019, .078] });
  }
  /* the ends of the cable meet, and light runs through */
  var meet = null;
  function busy2() {
    if (!meet) { if (scene === 'contact') pulse = -1; return false; }
    var t = (performance.now() - meet) / 1000; if (calm.matches) t = 9;
    var c = ease(t / .75); if (c !== closed) { closed = c; gap(shape.E, closed); }
    pulse = t > .7 && t < 2.1 ? (t - .7) / 1.4 * 2.3 - .15 : -1;
    if (t > 2.2) { meet = null; pulse = -1; return false; } return true;
  }

  /* what is under the pointer */
  function pick(x, y, near) {
    if (!cab || !scene || scene === 'contact') return -1;
    var px = x - W / 2, py = H / 2 - y, D = cab.dist, best = near || (hand === 'mouse' ? 13 : 19), hit = -1, P0 = calmPos;
    var lie = scene === 'work' && t2 >= 1, top = -1, over = function (w) { return w.layer + (w.cable === upper ? 32 : 0); }; // on the switchboard the upper cable counts where two cross
    for (var i = 0; i < N; i++) {
      if (chosen && scene === 'work' && !chosen[i]) continue;
      for (var j = 0; j < S; j++) {
        var k = (i * S + j) * 4, w = D / (D - P0[k + 2]), dx = P0[k] * w - px, dy = P0[k + 1] * w - py; if (dx > 24 || dx < -24 || dy > 24 || dy < -24) continue;
        var q = Math.sqrt(dx * dx + dy * dy) - P0[k + 2] * .03; if (lie && q < P0[k + 3] + 2.5) { var o = over(wires[i]); if (o > top || (o === top && q < best)) { top = o; best = q; hit = i; } } else if (top < 0 && q < best) { best = q; hit = i; }
      }
    }
    return hit;
  }
  var tag = $('#tag'), touchTag = false;
  function label() {
    if (hover < 0) { tag.hidden = true; document.body.style.cursor = ''; return; }
    var x = items[hover]; tag.innerHTML = '<b>' + esc(x.s) + '</b><span>' + KIND[x.k] + (x.y === 'progress' ? '' : ', ' + x.y) + '</span>' + (scene === 'work' && t2 >= 1 ? '<span>' + (side === 'G' && x.F === x.G ? 'Within ' + name.F[x.F] : name.F[x.F] + ' with ' + name[side][x[side]]) + '</span>' : '') + (touchTag ? '<a href="#w-' + x.id + '">Open in the library</a>' : '');
    tag.hidden = false; tag.classList.toggle('is-docked', touchTag); if (touchTag) { tag.style.transform = ''; return; } document.body.style.cursor = scene === 'work' && t2 >= 1 && !calm.matches ? 'grab' : 'pointer';
    var w = tag.offsetWidth, h = tag.offsetHeight; tag.style.transform = 'translate(' + clamp(pointer.x + 18, 10, W - w - 10) + 'px,' + (pointer.y + h + 34 > H ? pointer.y - h - 18 : pointer.y + 20) + 'px)';
  }
  var free = function (t) { return t && t.closest && !t.closest('a,button,input,select,label,summary,dialog,.tag,p,h1,h2,h3,dl,li'); };
  var hand = 'mouse', down = null, felt = -1e9;     // what the reader points with, where a finger came down, and when
  addEventListener('pointerdown', function (e) {
    hand = e.pointerType || 'mouse'; if (hand === 'touch') { felt = performance.now(); root.setAttribute('data-hand', 'touch'); } else root.removeAttribute('data-hand');
    down = hand !== 'mouse' && e.isPrimary !== false ? { x: e.clientX, y: e.clientY, at: performance.now() } : null; woke = performance.now(); need();
    clearTimeout(holding); pulled = false;
    if (onBoard(e) && !calm.matches && e.isPrimary !== false && !e.button) { // a mouse pulls at once; a finger rests for a moment first, so that a swipe still scrolls the page
      var i = pick(e.clientX, e.clientY, 12); if (i >= 0 && wires[i].m >= 1) { takeHold(i, e.clientX - W / 2, e.clientY + scrollY); if (hand !== 'mouse') holding = setTimeout(function () { if (grab && down) startPull(); }, 260); }
    }
  }, { passive: true, capture: true });
  var holding = 0, pulled = false, last0 = null;
  function startPull() { grab.on = pulled = true; upper = grab.cable; var x = items[grab.i]; if (hand === 'mouse') document.body.style.cursor = 'grabbing'; if (!chosen || !chosen[grab.i]) { sel.a = x.F; sel.b = x[side]; sel.first = 'a'; choose('a'); } awake = true; need(); }
  addEventListener('pointercancel', function () { down = null; clearTimeout(holding); letGo(); }, { passive: true });
  $('.board').addEventListener('touchmove', function (e) { if (grab && grab.on && e.cancelable) e.preventDefault(); }, { passive: false }); // while a cable is pulled the page stays where it is
  function onBoard(e) { if (!cab || scene !== 'work' || t2 < 1 || !e.target.closest || !e.target.closest('.board') || e.target.closest('button')) return false; return true; }
  addEventListener('keydown', function () { hand = 'mouse'; root.removeAttribute('data-hand'); });
  if (cab) {
    addEventListener('pointermove', function (e) {
      if (grab) {
        if (!grab.on && e.pointerType === 'mouse' && Math.hypot(e.clientX - W / 2 - grab.x, e.clientY + scrollY - grab.y) > 4) startPull();
        if (!grab.on && e.pointerType !== 'mouse' && Math.hypot(e.clientX - W / 2 - grab.x, e.clientY + scrollY - grab.y) > 9) { clearTimeout(holding); letGo(); }
        if (grab && grab.on) { pull(e.clientX - W / 2, e.clientY + scrollY); tag.hidden = true; return; }
      }
      if (e.pointerType === 'touch') return;
      if (performance.now() - felt < 1000) return; // some phones send the movement of a mouse after a tap
      if (onBoard(e) && !calm.matches && last0 && e.timeStamp > last0.at && e.timeStamp - last0.at < 90) brush(last0.x - W / 2, last0.y + scrollY, e.clientX - W / 2, e.clientY + scrollY, Math.max(.004, (e.timeStamp - last0.at) / 1000)); last0 = { x: e.clientX, y: e.clientY, at: e.timeStamp };
      woke = performance.now(); pointer.x = e.clientX; pointer.y = e.clientY; pointer.want = scene && !document.querySelector('dialog[open]') ? 1 : 0;
      var h = free(e.target) ? pick(e.clientX, e.clientY) : -1; touchTag = false; if (h !== hover) { hover = h; wants(); } label(); need();
    }, { passive: true });
    document.addEventListener('pointerleave', function (e) { if (e.pointerType === 'touch') return; pointer.want = 0; if (hover >= 0) { hover = -1; wants(); label(); } need(); });
    /* A tap is told from the finger itself. iPhones send no click for a place where nothing in the page can be clicked, and between the words there are only strands */
    addEventListener('pointerup', function (e) {
      var d = down, t = e.target; down = null; clearTimeout(holding); letGo(); if (pulled) return; if (!d || performance.now() - d.at > 500 || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 12 || !t.closest || t.closest('.tag')) return;
      var h = t.closest('a,button,input,select,label,summary,dialog') ? -1 : pick(e.clientX, e.clientY); if (onBoard(e)) { touchCable(h); return; } if (h < 0 && hover < 0) return;
      setTimeout(function () { touchTag = true; hover = h; wants(); label(); }, 40); // not before the click that may follow, or that would land on the link in the label
    }, { passive: true });
    addEventListener('click', function (e) { if (hand !== 'mouse' || pulled) return; if (onBoard(e)) touchCable(hover); else if (hover >= 0 && free(e.target)) go(items[hover].id); });
  }

  /* ================================================================== bar, menu, sections */
  var bar = $('.bar'), menu = $('.menu'), was = 0, stops = [], last = 0, here = '', theme = $('meta[name="theme-color"]'), skin = '';
  function tones() {
    last = document.body.offsetHeight - innerHeight; stops = $$('main > section').filter(function (s) { return s.id !== 'fronts'; }).map(function (s) { var r = page(s); return { t: r.t, tone: s.classList.contains('table') ? 'verd' : s.classList.contains('night') ? 'night' : 'salt', id: s.id }; });
  }
  var LINK = { connects: 'connects', library: 'library', career: 'career', table: 'table', contact: 'contact' };
  function onBar() {
    var y = clamp(scrollY, 0, Math.max(last, 1)), cur = stops[0], cur2 = stops[0]; stops.forEach(function (s) { if (s.t <= y + 34) cur = s; if (s.t <= y + H * .45) cur2 = s; }); // clamped, because a phone pulls the page past its ends
    if (y < 70 && cur.id === 'top') bar.removeAttribute('data-tone'); else if (bar.dataset.tone !== cur.tone) bar.dataset.tone = cur.tone;
    if (!bar.classList.contains('is-open')) bar.classList.toggle('is-away', y > 70 && (y > was + 2 || (bar.classList.contains('is-away') && y > was - 2)));
    was = y; ground(cur2);
    if (here !== cur2.id) { here = cur2.id; $$('nav a', bar).forEach(function (a) { if (LINK[here] && a.getAttribute('href') === '#' + here) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current'); }); }
  }
  /* The colour behind the page. A phone shows it under its own bars and when the page is pulled past its end, so it follows the section */
  function ground(s) {
    var sc = cab ? sceneNow(90) : '', c = home && small ? 'paper' : bar.classList.contains('is-open') ? 'night' : sc === 'career' || (!sc && s.id === 'career') ? 'stage' : sc ? 'night' : s.tone;
    if (c !== skin) { skin = c; root.setAttribute('data-ground', c); if (theme) theme.content = getComputedStyle(document.body).backgroundColor; }
  }
  /* what covers the whole screen of a phone: the page behind it neither scrolls nor shines through */
  function cover(what) { if (what) root.setAttribute('data-over', what); else root.removeAttribute('data-over'); document.body.style.overflow = what === 'menu' || (what && touch) ? 'hidden' : ''; if (stops.length) onBar(); }
  function shut() { bar.classList.remove('is-open'); menu.setAttribute('aria-expanded', 'false'); menu.textContent = 'Menu'; cover(''); }
  menu.addEventListener('click', function () { var o = bar.classList.toggle('is-open'); menu.setAttribute('aria-expanded', String(o)); menu.textContent = o ? 'Close' : 'Menu'; cover(o ? 'menu' : ''); });
  $$('nav a', bar).forEach(function (a) { a.addEventListener('click', function () { if (bar.classList.contains('is-open')) shut(); }); });
  addEventListener('keydown', function (e) { if (e.key === 'Escape' && bar.classList.contains('is-open')) { shut(); menu.focus(); } });
  addEventListener('scroll', function () { woke = performance.now(); onBar(); if (hover >= 0) { hover = -1; wants(); label(); } need(); }, { passive: true });

  /* ================================================================== the switchboard */
  var readout = $('#readout'), theBoard = $('.board');
  function listOf(list) { return '<ul>' + list.slice().sort(function (a, b) { return b.i - a.i; }).map(function (x) { return '<li><i class="tip ' + tipOf(x) + '"></i><a href="#w-' + x.id + '">' + esc(x.s) + '</a></li>'; }).join('') + '</ul>'; }
  var pieces = function (n) { return n + (n === 1 ? ' piece' : ' pieces'); };
  var LOW = /^(Evidence|Policy a|Economic|Econometrics|Interviews|Worldwide|Developing)/, soft = function (t) { return t.replace(LOW, function (m) { return m.charAt(0).toLowerCase() + m.slice(1); }); };
  function rest() {
    var pairs = {}, top; items.forEach(function (x) { if (side !== 'G' || x.F !== x.G) { var k = side === 'G' ? [x.F, x.G].sort().join('|') : x.F + '|' + x[side]; pairs[k] = (pairs[k] || 0) + 1; } });
    top = Object.keys(pairs).sort(function (a, b) { return pairs[b] - pairs[a]; })[0].split('|');
    readout.innerHTML = '<p>The busiest connection: <b>' + name.F[top[0]] + '</b> with <b>' + soft(name[side][top[1]]) + '</b>, ' + pieces(pairs[top.join('|')]) + '.</p>';
  }
  /* A choice is a contact on either side, or one of each: then it is a single connection */
  function choose(from, later) {
    var a = sel.a, b = sel.b, any = a || b, list = items.filter(function (x) { return (!a || x.F === a) && (!b || x[side] === b); });
    chosen = any ? items.map(function (x) { return list.indexOf(x) >= 0; }) : null; theBoard.classList.toggle('is-chosen', !!any); theBoard.classList.toggle('is-running', !!(any && cab && !later && !calm.matches && t2 >= 1));
    $$('.side button').forEach(function (u) {
      var s = u.dataset.side, k = u.dataset.key, mine = s === 'F' ? a : b, n = list.filter(function (x) { return x[s] === k; }).length, end = !!any && mine !== k && n > 0 && (s === 'F' || s === side), num = $('span', u).firstChild;
      u.setAttribute('aria-pressed', String(mine === k && (s === 'F' || s === side))); u.classList.toggle('is-end', end); num.data = end || (mine === k && (s === 'F' || s === side)) ? n : items.filter(function (x) { return x[s] === k; }).length;
      num.nextSibling.textContent = +num.data === 1 ? ' piece' : ' pieces'; // read out by screen readers
    });
    $$('.flat path').forEach(function (e) { e.classList.toggle('is-off', !!((a && e.dataset.a !== a) || (b && e.dataset.b !== b))); });
    if (!any) rest();
    else if (a && b) readout.innerHTML = '<h3>' + (side === 'G' && a === b ? name.F[a] + ', within the field' : name.F[a] + ' with ' + soft(name[side][b])) + ', ' + pieces(list.length) + '</h3>' + listOf(list);
    else {
      var far = a ? side : 'F', groups = {}; list.forEach(function (x) { (groups[x[far]] = groups[x[far]] || []).push(x); });
      readout.innerHTML = '<h3>' + (a ? name.F[a] : name[side][b]) + ', ' + pieces(list.length) + '</h3><div class="to">' + Object.keys(groups).sort(function (p, q) { return groups[q].length - groups[p].length; }).map(function (k) {
        return '<section><h4><span>' + groups[k].length + '</span>' + (side === 'G' && k === (a || b) ? 'Within the field' : name[far][k]) + '</h4>' + listOf(groups[k]) + '</section>'; }).join('') + '</div>';
    }
    if (any && cab) { // the chosen wires are drawn tight and quiver, and light runs through them from the contact that was touched
      flip = from === 'b' ? 0 : 1; spark = t2 >= 1 ? performance.now() + (later || 0) : 0; if (!calm.matches && !later) wires.forEach(function (w) { if (!chosen[w.i]) return; var v = (hash(w.cable.layer + 3) < .5 ? -1 : 1) * (small ? 60 : 135); for (var k = 2; k < K - 2; k++) { var u = k / (K - 1); w.V[k * 2 + 1] += v * 16 * u * u * (1 - u) * (1 - u); } });
    } else spark = 0;
    wants();
  }
  /* a cable was touched: choose its connection. Next to the cables: let go */
  function touchCable(i) { if (i < 0) { if (sel.a || sel.b) { sel.a = sel.b = null; sel.first = ''; choose(); } return; } var x = items[i], same = sel.a === x.F && sel.b === x[side]; sel.a = same ? null : x.F; sel.b = same ? null : x[side]; sel.first = same ? '' : 'a'; choose('a'); }
  function press(at, k) {
    var ot = at === 'a' ? 'b' : 'a', join = function () { return items.some(function (x) { return at === 'a' ? x.F === k && x[side] === sel.b : x[side] === k && x.F === sel.a; }); };
    if (sel[at] === k) { sel[at] = null; sel.first = sel[ot] ? ot : ''; } else if (sel.first === ot && join()) sel[at] = k; else { sel[at] = k; sel[ot] = null; sel.first = at; }
    choose(at);
  }
  $$('.side button').forEach(function (b) { b.addEventListener('click', function () { press(b.dataset.side === 'F' ? 'a' : 'b', b.dataset.key); }); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && (sel.a || sel.b) && !sheet.open) { sel.a = sel.b = null; sel.first = ''; choose(); } });
  $$('.plug button').forEach(function (b) {
    b.addEventListener('click', function () {
      if (side === b.dataset.of) return; side = b.dataset.of; sel.b = null; sel.first = sel.a ? 'a' : '';
      $$('.plug button').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); }); $$('.side.right').forEach(function (u) { u.hidden = u.dataset.of !== side; });
      if (cab) { hover = -1; label(); board(shape.C, side, t2 >= 1); feed(shape.B, shape.C); }
      choose('a', 950); if (!cab) flat();
    });
  });
  /* without WebGL: the same connections as flat lines */
  function flat() {
    var g = $('.flat'), key = function (ul) { return $$('li', ul).filter(function (l) { return !l.hidden; }).map(function (l) { return $('button', l).dataset.key; }); }, L = key($('.side.left')), R = key($$('.side.right').filter(function (u) { return u.dataset.of === side; })[0]), pairs = {};
    items.forEach(function (x) { var k = x.F + '|' + x[side]; (pairs[k] = pairs[k] || []).push(x); });
    g.innerHTML = Object.keys(pairs).sort(function (a, b) { return pairs[b].length - pairs[a].length; }).map(function (k) { var p = k.split('|'), l = pairs[k], a = (L.indexOf(p[0]) + .5) / L.length * 100, b = (R.indexOf(p[1]) + .5) / R.length * 100, v = l.filter(function (x) { return x.k === 'policy'; }).length; return '<path class="' + (v * 2 > l.length ? 'v' : l.every(function (x) { return x.k === 'review'; }) ? 'r' : 'c') + '" data-a="' + p[0] + '" data-b="' + p[1] + '" stroke-width="' + (2.4 + 2.3 * Math.pow(l.length - 1, .8)).toFixed(1) + '" d="M0 ' + a.toFixed(2) + 'C42 ' + a.toFixed(2) + ' 58 ' + b.toFixed(2) + ' 100 ' + b.toFixed(2) + '"/>'; }).join('');
    choose();
  }

  /* ================================================================== addresses. The back button leads back to where the reader was */
  function path(h) { return location.pathname + location.search + h; }
  function visit(h, stay) { if (stay || location.hash === h) history.replaceState(null, '', path(h)); else history.pushState(null, '', path(h)); } // always before scrolling, so that the old position is remembered
  addEventListener('popstate', function () {
    var h = location.hash, x = /^#w-/.test(h) && byId[h.slice(3)];
    if (home && !/^#for-/.test(h)) leave('back'); else if (/^#for-/.test(h)) front(h.slice(5), null, true); else if (x && (x.el.hidden || !$('details', x.el).open)) go(x.id, true);
  });

  /* ================================================================== who is reading */
  var sheet = $('#sheet'), inner = $('.sheet-in'), back = null, home = null;
  var FOR = { universities: function (x) { return x.k === 'article'; }, partners: function (x) { return x.k === 'review' || +x.y >= 2026; }, governments: function (x) { return x.k === 'policy'; }, funders: function (x) { return x.F === 'finance' || x.G === 'finance'; }, students: null };
  function lightFor(k) { var fn = FOR[k]; if (!fn) { var ids = $$('#for-' + k + ' .refs a').map(function (a) { return a.hash.slice(3); }); fn = function (x) { return ids.indexOf(x.id) >= 0; }; } chosen = k ? items.map(fn) : null; wants(); }
  $$('.who a').forEach(function (a) {
    var on = function (e) { if (e.pointerType !== 'touch' && !(e.type === 'focus' && hand === 'touch')) lightFor(a.dataset.who); }, off = function () { if (!sheet.open && chosen) { chosen = null; wants(); } }; // a finger that only scrolls past lights nothing
    a.addEventListener('pointerenter', on); a.addEventListener('focus', on); a.addEventListener('pointerleave', off); a.addEventListener('blur', off);
    a.addEventListener('click', function (e) { if (!sheet.showModal) return; e.preventDefault(); front(a.dataset.who, a); });
  });
  /* The five pages open in a dialogue. Its article is taken from the end of the document and put back when it closes.
     stay: the address is already right, so no new step is added for the back button */
  function front(k, from, stay) {
    var art = $('#for-' + k), h; if (!art || !sheet.showModal || home) return false;
    back = from || null; home = document.createComment('front'); art.replaceWith(home); inner.appendChild(art); cover('sheet');
    sheet.setAttribute('aria-label', $('.front-for', art).textContent); sheet.showModal(); h = $('h3', art); h.tabIndex = -1; h.focus({ preventScroll: true }); sheet.scrollTop = 0;
    if (stay) history.replaceState(history.state, '', path('#for-' + k)); else history.pushState({ sheet: 1 }, '', path('#for-' + k)); return true;
  }
  /* why: 'link' when one inside the page was followed, 'back' for the back button, 'print', or nothing when it was closed by hand */
  function leave(why) {
    if (!home) return; home.replaceWith(inner.firstElementChild); home = null; if (sheet.open) sheet.close(); cover(''); chosen = null; wants();
    if (!why) { if (history.state && history.state.sheet) history.back(); else history.replaceState(null, '', path('')); }
    if (back && why !== 'link' && why !== 'print') back.focus({ preventScroll: true });
  }
  sheet.addEventListener('close', function () { if (!sheet.open) leave(); }); // the Escape key. The event comes late: by then printing may have opened the page again
  sheet.addEventListener('click', function (e) { if (e.target === sheet) leave(); });
  $('.close').addEventListener('click', function () { leave(); });
  $$('[data-print]').forEach(function (b) {
    b.addEventListener('click', function () {
      var a = b.closest('.front'), from = back, over = false; leave('print'); a.classList.add('is-print'); root.classList.add('print-front');
      var done = function () { if (over) return; over = true; a.classList.remove('is-print'); root.classList.remove('print-front'); front(a.id.slice(4), from, true); };
      addEventListener('afterprint', done, { once: true }); print(); setTimeout(function () { addEventListener('pointerdown', done, { once: true }); }, 1500); // in case a browser does not say when it has finished
    });
  });
  $$('[data-print-cv]').forEach(function (b) { b.addEventListener('click', function () { print(); }); });
  addEventListener('beforeprint', function () { if (!root.classList.contains('print-front')) $$('.w details').forEach(function (d) { d.dataset.was = d.open ? 1 : ''; d.open = true; }); });
  addEventListener('afterprint', function () { $$('.w details').forEach(function (d) { if ('was' in d.dataset) { d.open = !!d.dataset.was; delete d.dataset.was; } }); });

  function say(b, text) { if (!b.dataset.was) b.dataset.was = b.textContent; b.textContent = text; b.classList.add('is-done'); clearTimeout(b.t); b.t = setTimeout(function () { b.textContent = b.dataset.was; b.classList.remove('is-done'); }, 3200); }
  function copy(text, yes, no) { if (navigator.clipboard && isSecureContext) navigator.clipboard.writeText(text).then(yes, old); else old(); function old() { var t = document.createElement('textarea'), host = sheet.open ? sheet : document.body; t.value = text; t.readOnly = true; t.style.cssText = 'position:fixed;top:0;left:0;opacity:0;font-size:16px'; host.appendChild(t); t.select(); t.setSelectionRange(0, text.length); var ok = false; try { ok = document.execCommand('copy'); } catch (e) { } t.remove(); (ok ? yes : no)(); } }
  $$('[data-link]').forEach(function (b) { b.addEventListener('click', function () { copy(location.href.split('#')[0] + b.dataset.link, function () { say(b, 'Link copied'); }, function () { say(b, 'Please copy it from the address bar'); }); }); });
  $$('[data-copy-mail]').forEach(function (b) {
    b.addEventListener('click', function () {
      var a = ['phemelo', 'tamasiga'].join('.') + String.fromCharCode(64) + ['gmail', 'com'].join('.'), here = !!b.closest('.contact'), told = $('#told');
      copy(a, function () { say(b, here ? 'Address copied' : 'Copied'); if (here) { told.textContent = 'Paste it into your email. I look forward to hearing from you.'; if (cab && closed < 1) { meet = performance.now(); need(); } } },
        function () { if (here) told.textContent = a; else say(b, a); });
    });
  });

  /* ================================================================== the library */
  var form = $('#find'), q = $('#q'), picks = $$('[data-filter]'), total = $('#count'), more = $('#more'), none = $('#none'), clear = $('#clear'), all = false, FIRST = small ? 6 : 12, dots = {};
  $$('.cut circle').forEach(function (c) { dots[c.dataset.id] = c; });
  var plain = function (s) { return s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’']/g, ''); };
  var shelfOrder = $$('.w').map(function (el) { return byId[el.id.slice(2)]; });
  var ALSO = { just: 'jobs workers coal mining towns skills justice', finance: 'money loans debt guarantees risk investment banks', energy: 'electricity power solar wind grid hydrogen', minerals: 'copper cobalt lithium mining mines beneficiation', climate: 'carbon emissions paris agreement adaptation', trade: 'exports industry manufacturing value chains afcfta', food: 'hunger agriculture farming health nutrition' };
  items.forEach(function (x) { x.text = plain([ALSO[x.F], ALSO[x.G], x.t, x.v, x.a, x.say, name.F[x.F], name.G[x.G], name.M[x.M], name.P[x.P], KIND[x.k], yearText(x)].join(' ')); });
  function filter() {
    var words = plain(q.value).split(/\s+/).filter(Boolean), f = {}; picks.forEach(function (p) { f[p.dataset.filter] = p.value; });
    var on = words.length || Object.keys(f).some(function (k) { return f[k]; }), hits = 0, shown = 0;
    shelfOrder.forEach(function (x) {
      var ok = words.every(function (w) { return x.text.indexOf(w) >= 0; }) && (!f.f || x.F === f.f || x.G === f.f) && (!f.k || x.k === f.k) && (!f.p || x.P === f.p) && (!f.m || x.M === f.m);
      x.hit = ok; if (ok) hits++; var see = ok && (on || all || shown < FIRST); if (see) shown++; x.el.hidden = !see; dots[x.id].classList.toggle('is-off', !ok);
    });
    $$('.yr').forEach(function (y) { y.hidden = !$$('.w', y).some(function (w) { return !w.hidden; }); });
    total.textContent = on ? hits + ' of ' + N + ' pieces' : 'All ' + N + ' pieces'; clear.hidden = !on; none.hidden = hits > 0; more.hidden = !(hits > shown); more.textContent = 'Show the other ' + (hits - shown);
    later();
  }
  form.addEventListener('input', function () { filter(); var t = $('.shelf').getBoundingClientRect().top; if (W > 860 && t < 60) scrollBy(0, t - 92); }); form.addEventListener('submit', function (e) { e.preventDefault(); if (W > 860) return; q.blur(); setTimeout(function () { scrollTo({ top: $('.shelf').getBoundingClientRect().top + scrollY - 76, behavior: calm.matches ? 'auto' : 'smooth' }); }, 60); }); form.addEventListener('reset', function () { setTimeout(filter); });
  more.addEventListener('click', function () { all = true; var first = shelfOrder.filter(function (x) { return x.hit && x.el.hidden; })[0]; filter(); if (first) $('summary', first.el).focus({ preventScroll: true }); });
  function related(x) {
    var s = items.filter(function (o) { return o !== x; }).map(function (o) { var n = (o.F === x.F) * 3 + (o.G === x.G) * 2 + (o.F === x.G) * 2 + (o.G === x.F) * 2 + (o.P === x.P && ['ww', 'af', 'dev'].indexOf(x.P) < 0) * 4 + (o.M === x.M) * .5 + (o.P === x.P) * .5 + (o.i / 200); return { o: o, n: n }; }).sort(function (a, b) { return b.n - a.n; }).slice(0, 3);
    return '<h4>On neighbouring strands</h4><ul>' + s.map(function (r) { return '<li><a href="#w-' + r.o.id + '">' + esc(r.o.s) + '</a>, ' + yearText(r.o) + '</li>'; }).join('') + '</ul>';
  }
  items.forEach(function (x) {
    var d = $('details', x.el), c = $('.cite', x.el), dot = dots[x.id];
    d.addEventListener('toggle', function () { var r = $('.w-rel', x.el); if (d.open && !r.firstChild) r.innerHTML = related(x); later(); });
    c.addEventListener('click', function () { copy(x.el.dataset.cite, function () { say(c, 'Citation copied'); }, function () { say(c, 'Copying is blocked here'); }); });
    x.el.addEventListener('pointerenter', function (e) { if (e.pointerType !== 'touch') dot.classList.add('is-lit'); }); x.el.addEventListener('pointerleave', function () { dot.classList.remove('is-lit'); });
    x.el.addEventListener('focusin', function () { dot.classList.add('is-lit'); }); x.el.addEventListener('focusout', function () { dot.classList.remove('is-lit'); });
    dot.addEventListener('click', function () { go(x.id); });
  });
  function go(id, stay) {
    var x = byId[id], inside = !!home; if (!x) return; if (inside) leave('link'); visit('#w-' + id, stay || inside);
    if (x.el.hidden) { if (!x.hit) form.reset(); picks.forEach(function (p) { if (!x.hit) p.value = ''; }); if (!x.hit) q.value = ''; all = true; filter(); }
    $('details', x.el).open = true;
    $$('.is-here').forEach(function (e) { e.classList.remove('is-here'); }); x.el.classList.add('is-here');
    var y = x.el.getBoundingClientRect().top + scrollY - (W < 861 ? 76 : 96); scrollTo({ top: y, behavior: Math.abs(y - scrollY) < H * 3 && !calm.matches ? 'smooth' : 'auto' }); $('summary', x.el).focus({ preventScroll: true });
  }
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[href^="#"]'); if (!a) return; var h = a.getAttribute('href');
    if (h.indexOf('#w-') === 0) { e.preventDefault(); tag.hidden = true; go(h.slice(3)); return; }
    if (a.dataset.find || a.dataset.kind) { form.reset(); picks.forEach(function (p) { p.value = p.dataset.filter === 'f' ? a.dataset.find || '' : p.dataset.filter === 'k' ? a.dataset.kind || '' : ''; }); q.value = ''; e.preventDefault(); visit('#library'); filter(); scrollTo({ top: $('.desk').getBoundingClientRect().top + scrollY - 90 }); return; }
    if (home && a.closest('.sheet')) { e.preventDefault(); leave('link'); jump(h, true); return; }
    if (h.length > 1 && $(h) && !a.closest('.who')) { e.preventDefault(); jump(h); }
  });
  function jump(h, stay) { var t = $(h); if (!t) return; visit(h === '#top' ? '' : h, stay); var pad = h === '#top' ? 0 : h === '#connects' ? -Math.round(H * .02) : h === '#contact' ? 0 : -24, y = h === '#top' ? 0 : t.getBoundingClientRect().top + scrollY - pad; scrollTo({ top: Math.max(0, y), behavior: Math.abs(y - scrollY) < H * 2.2 && !calm.matches ? 'smooth' : 'auto' }); t.setAttribute('tabindex', '-1'); t.focus({ preventScroll: true }); }

  /* ================================================================== four questions, map */
  var tabs = $$('[role="tab"]');
  function tab(t, focus) { tabs.forEach(function (x) { var on = x === t; x.setAttribute('aria-selected', String(on)); x.tabIndex = on ? 0 : -1; $('#' + x.getAttribute('aria-controls')).classList.toggle('is-on', on); }); if (focus) t.focus(); later(); }
  tabs.forEach(function (t, n) { t.addEventListener('click', function () { tab(t); }); t.addEventListener('keydown', function (e) { var d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (d) { e.preventDefault(); tab(tabs[(n + d + tabs.length) % tabs.length], true); } }); });
  if (tabs[0]) tab(tabs[0]);

  var lands = $$('[data-land]');
  function land(k) { var now = $('.lands .is-on'), off = now && now.dataset.land === k; lands.forEach(function (x) { var on = !off && x.dataset.land === k; x.classList.toggle('is-on', on); var b = x.tagName === 'LI' && $('button', x); if (b) b.setAttribute('aria-expanded', String(on)); }); later(); }
  lands.forEach(function (x) { if (x.tagName === 'LI') $('button', x).addEventListener('click', function () { land(x.dataset.land); }); else x.addEventListener('click', function () { land(x.dataset.land); }); });
  land('BW');

  /* ================================================================== phones: shorter lists that open on request */
  var fuller = $('.fuller'); if (fuller) fuller.addEventListener('click', function () { var o = $('#career').classList.toggle('is-full'); fuller.setAttribute('aria-expanded', String(o)); fuller.textContent = o ? 'Show less' : 'Show what I did in each post'; later(); });
  $$('.rec section').forEach(function (s, n) {
    var h = $('h3', s), b = document.createElement('button'); b.type = 'button'; b.className = 'fold'; b.textContent = h.textContent; b.setAttribute('aria-expanded', 'false'); h.textContent = ''; h.appendChild(b);
    b.addEventListener('click', function () { if (!small) return; var o = s.classList.toggle('is-open'); b.setAttribute('aria-expanded', String(o)); later(); });
  });
  function folds() { $$('.fold').forEach(function (b) { b.tabIndex = small ? 0 : -1; if (small) b.setAttribute('aria-expanded', String(b.closest('section').classList.contains('is-open'))); else b.removeAttribute('aria-expanded'); }); }

  /* ================================================================== keep positions true */
  var wait = 0; function later() { clearTimeout(wait); wait = setTimeout(function () { tones(); onBar(); if (cab) { trunk(shape.D); gap(shape.E, closed); measure(); need(); } }, 90); }
  function resize() {
    W = root.clientWidth; H = Math.round(innerHeight * Math.max(1, W / innerWidth)); /* also right while a phone's page is zoomed in */ small = W < 761; over = touch ? (small ? 220 : 180) : 110; folds();
    if (cab) {
      full = Math.min(3, Math.max(1.5, devicePixelRatio || 1), Math.sqrt((touch ? 6.6e6 : 12e6) / (W * (H + 2 * over)))); ratio = Math.min(most, full); // every point of the screen, and on ordinary screens a little more
      canvas.style.height = H + 2 * over + 'px'; cab.size(W, H, ratio, over); build();
    }
    tones(); onBar(); if (cab) { cancelAnimationFrame(raf); tick(performance.now()); } // at once, so that the picture is never empty
  }
  /* A phone's address bar comes and goes while the reader scrolls. That is no new size: the picture reaches past the window and simply stays. After a turn of the phone the height may arrive late */
  var lastW = 0, rs = 0, turned = 0;
  addEventListener('resize', function () {
    clearTimeout(rs); rs = setTimeout(function () {
      var w = root.clientWidth; if (touch && w === lastW && Math.abs(innerHeight - H) < 140 && performance.now() - turned > 1500) { tones(); return; }
      if (w !== lastW) turned = performance.now(); lastW = w; resize();
    }, 120);
  });
  lastW = root.clientWidth; rest(); filter(); resize(); if (!cab) flat();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(resize); addEventListener('load', resize);
  dark.addEventListener && dark.addEventListener('change', function () { skin = ''; onBar(); need(); });
  if (window.ResizeObserver) { var hh = 0; new ResizeObserver(function () { var h = document.documentElement.scrollHeight; if (Math.abs(h - hh) > 3) { hh = h; later(); } }).observe($('main')); }
  /* A phone may take the graphics away while the reader is in another app. Until they come back, the still pictures stand in */
  canvas.addEventListener('webglcontextlost', function (e) { e.preventDefault(); root.classList.remove('gl'); root.classList.add('no-gl'); cab = null; hover = -1; label(); flat(); onBar(); });
  canvas.addEventListener('webglcontextrestored', function () { cab = wire(); if (!cab) return; root.classList.remove('no-gl'); root.classList.add('gl'); scene = ''; rode = -1; opened = 1; resize(); wants(); });
  document.addEventListener('visibilitychange', function () { if (!document.hidden) { woke = performance.now(); need(); } }); addEventListener('pageshow', function () { need(); });

  // a link that points into the page
  var h0 = location.hash; if (/^#for-/.test(h0)) front(h0.slice(5), null, true); else if (/^#w-/.test(h0)) setTimeout(function () { go(h0.slice(3), true); }, 60);
  root.classList.add('ready');
  window.__cable = { go: function (sec) { var n = Math.max(1, Math.round(sec * 60)), real = cab.draw, now = performance.now, t = now.call(performance); cab.draw = function () { }; performance.now = function () { return t; }; for (; n-- > 0;) { t += 1000 / 60; if (!n) cab.draw = real; tick(t); } delete performance.now; if (performance.now !== now) performance.now = now; if (window.__skip) window.__skip(sec * 1000); then = t; },
    step: function (sec) { this.go(sec); }, get cab() { return cab; }, get scene() { return scene; }, still: function (o) { if (o && o.ratio) { most = ratio = full = o.ratio; cab.size(W, H, ratio, over); } opened = 1; if (o && o.closed != null) { closed = o.closed; gap(shape.E, closed); } tick(performance.now()); } };
})();
