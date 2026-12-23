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
  $$('.side button').forEach(function (b) { name[b.dataset.side][b.dataset.key] = $('b', b).textContent; }); name.F = Object.assign({}, name.G, name.F); name.G = name.F;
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
  $$('.side li').forEach(function (li) { var b = $('button', li), n = count(function (x) { return x[b.dataset.side] === b.dataset.key; }); li.style.setProperty('--n', n); li.hidden = !n; $('span', b).firstChild.data = n; });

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
  var W = innerWidth, H = innerHeight, small = W < 761, canvas = $('#cable'), cab = null;
  try { cab = window.Cable && Cable(canvas, { n: N, s: small ? 176 : 236, k: 12 }); } catch (e) { cab = null; }
  root.classList.add(cab ? 'gl' : 'no-gl');

  var S = cab ? cab.S : 0, shape = {}, rings = cab ? Poses.rings(N) : [], half = cab ? Poses.rings(Math.ceil(N / 2)) : [];
  var lift = new Float32Array(N), dim = new Float32Array(N), wantLift = new Float32Array(N), wantDim = new Float32Array(N);
  var hover = -1, chosen = null, pointer = { x: 0, y: 0, on: 0, want: 0, gx: 0, gy: 0 }, scene = '', opened = calm.matches ? 1 : 0, closed = 0, pulse = -1, plug = 1, lamp = 0, ratio = 1, most = 2, tired = false, crawl = 0, lastScroll = -1, raf = 0, then = 0, slow = 0, frames = 0;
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
      var arc = Math.hypot(h0[0] - p0[0], h0[1] - p0[1]) * 1.15, n = S - 1 - jf, bendn = clamp(Math.round(n * .26), 12, n - 10), r0 = A.p[k + 3], b0 = A.a[k + 3];
      for (j = 1; j <= n; j++) {
        if (j <= bendn) { var u = j / bendn, p = Poses.bez(c, u), e = ease(u); set(q, i, jf + j, p[0], p[1], p[2], mix(r0, h0[3], e), mix(A.a[k], h0[4], e), mix(A.a[k + 1], h0[5], e), mix(A.a[k + 2], h0[6], e), mix(b0, h0[7], e) * (1 - Math.sin(u * 3.1416) * .8)); }
        else { var g = hang(i, top + (end - top) * (j - bendn) / (n - bendn)); set(q, i, jf + j, g[0], g[1], g[2], g[3], g[4], g[5], g[6], g[7]); }
      }
    }
    q.free = A.free;
  }

  /* 3. The switchboard: each strand runs from its main subject to what it connects with */
  function board(q, of) {
    var L = $('.side.left'), R = $$('.side.right').filter(function (x) { return x.dataset.of === of; })[0], ends = {}, i;
    function seats(ul, key, other) {
      var ord = {}, out = {}, keys = $$('button', ul).map(function (b) { return b.dataset.key; });
      other.forEach(function (k, n) { ord[k] = n; });
      $$('li', ul).forEach(function (li, n) {
        var r = page(li), mine = items.filter(function (x) { return x[key] === keys[n]; }).sort(function (a, b) { return (ord[a[key === 'F' ? of : 'F']] - ord[b[key === 'F' ? of : 'F']]) || a.i - b.i; });
        mine.forEach(function (x, k) { out[x.i] = { y: r.t + (k + .5) / mine.length * r.h, u: r.h / mine.length, n: n }; });
      });
      return out;
    }
    var kl = $$('button', L).map(function (b) { return b.dataset.key; }), kr = $$('button', R).map(function (b) { return b.dataset.key; });
    ends.l = seats(L, 'F', kr); ends.r = seats(R, of, kl);
    var x1 = page(L).r + (small ? 5 : 12), x2 = page(R).l - (small ? 5 : 12), unit = 1e9; for (i = 0; i < N; i++) unit = Math.min(unit, ends.l[i].u, ends.r[i].u);
    var rad = Math.min(unit * .43, 5.6);
    for (i = 0; i < N; i++) {
      var A = ends.l[i].y, B = ends.r[i].y, h = hash(i + 9), z = (h - .5) * (small ? 60 : 130);
      for (var j = 0; j < S; j++) { var u = j / (S - 1), v = ease((u - .06) / .88), e = v * v * (3 - 2 * v); e = mix(v, e, .35); set(q, i, S - 1 - j, mix(x1, x2, u), mix(A, B, e), Math.sin(u * Math.PI) * z, rad, 0, 0, 1, 0); }
    }
    q.free = 0;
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
    var d = small ? 4.5 : clamp(W * .0092, 8, 15), end = sec.b + 60, groups = {}, first = null;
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
    if (!shape.A0) ['A0', 'A', 'B', 'C', 'Cw', 'D', 'E'].forEach(function (k) { shape[k] = blank(); });
    fan(shape.A0, 0); fan(shape.A, 1); harp(shape.B, shape.A); board(shape.C, side); feed(shape.B, shape.C); shape.Cw.p.set(shape.C.p); shape.Cw.a.set(shape.C.a); plug = 1; trunk(shape.D); gap(shape.E, closed);
    measure(); need();
  }
  function measure() { var t = function (s) { return page($(s)); }; place = { top: t('#top'), who: t('#for'), con: t('#connects'), board: t('.board'), car: t('#career'), cont: t('#contact') }; }

  function sceneNow() {
    var y = scrollY, see = function (p) { return p.b > y - 4 && p.t < y + H + 4; };
    if (y + 1 < place.con.b) return 'work'; if (see(place.car)) return 'career'; if (see(place.cont)) return 'contact'; return '';
  }
  var side = 'G', calmPos = new Float32Array(N * S * 4); // where the strands lie before the hand moves them

  function compose(now) {
    var y = scrollY, P0 = cab.pos, A0 = cab.aux, i, j, k, src, mid = H / 2 + y, sway = calm.matches ? 0 : 1;
    if (scene === 'work') {
      var t1 = clamp((y - H * .10) / (H * .80), 0, 1), bt = place.board.t, t2 = clamp((y - (bt - H * 1.12)) / (H * (small ? .62 : .70)), 0, 1);
      if (calm.matches) { t1 = t1 < .5 ? 0 : 1; t2 = t2 < .5 ? 0 : 1; }
      lamp = mix(1, .42, t1);
      for (i = 0; i < N; i++) {
        var h = hash(i * 3 + 1), m0 = ease(opened * 1.45 - .45 * h), m1 = ease(t1 * 1.4 - .4 * h), m2 = ease(t2 * 1.45 - .45 * (turnOf[i] * .75 + .25 * hash(i + 40))), m3 = plug >= 1 ? 1 : ease(plug * 1.6 - .6 * h);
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
            src = shape.C; x = src.p[k]; Y = m3 >= 1 ? src.p[k + 1] : mix(shape.Cw.p[k + 1], src.p[k + 1], m3); z = src.p[k + 2] + (m3 < 1 ? Math.sin(m3 * Math.PI) * 60 * (h - .5) : 0); r = src.p[k + 3]; ox = 0; oy = 0; oz = 1; b = 0;
          } else if (m2 > 0) {
            var at = mix(from[i * S + j], to[i * S + j], m2), i0 = Math.min(M - 2, at | 0), fr = at - i0, w0 = (i * M + i0) * 4, wp = way.p, wa = way.a;
            x = mix(wp[w0], wp[w0 + 4], fr); Y = mix(wp[w0 + 1], wp[w0 + 5], fr); z = mix(wp[w0 + 2], wp[w0 + 6], fr); r = mix(wp[w0 + 3], wp[w0 + 7], fr);
            ox = mix(wa[w0], wa[w0 + 4], fr); oy = mix(wa[w0 + 1], wa[w0 + 5], fr); oz = mix(wa[w0 + 2], wa[w0 + 6], fr); b = mix(wa[w0 + 3], wa[w0 + 7], fr);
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
    if (pointer.on > .01 && scene !== 'contact') {
      var px = pointer.x - W / 2, py = H / 2 - pointer.y, R = small ? 60 : 95, R2 = R * R, a = (scene === 'career' ? 5 : 15) * pointer.on;
      for (k = 0; k < P0.length; k += 4) { var dx = P0[k] - px, dy = P0[k + 1] - py, q2 = dx * dx + dy * dy; if (q2 < R2) { var w = 1 - q2 / R2, len = Math.sqrt(q2), g = a * w * w / (len + 10); P0[k] += dx * g; P0[k + 1] += dy * g; } }
    }
    for (i = 0; i < N; i++) { k = i * 4; cab.strand[k] = items[i].k === 'policy' ? 1 : items[i].k === 'review' ? 2 : 0; cab.strand[k + 1] = lift[i]; cab.strand[k + 2] = dim[i]; cab.strand[k + 3] = hash(i) + (scene === 'contact' && sideOf[i] ? 2 : 0); }
  }

  function wants() {
    for (var i = 0; i < N; i++) { var on = !chosen || chosen[i]; wantLift[i] = hover === i ? 1 : chosen && on ? .3 : 0; wantDim[i] = on ? (hover >= 0 && hover !== i && !chosen ? .42 : 0) : hover === i ? 0 : 1; }
    need();
  }

  function need() { if (cab && !raf) raf = requestAnimationFrame(tick); }
  function tick(now) {
    raf = 0; if (!cab) return; var dt = Math.min(.05, (now - then) / 1000 || .016), gapT = now - then; then = now;
    var s = sceneNow(), busy = false, i;
    if (s !== scene) { scene = s; if (s) root.setAttribute('data-scene', s); hover = -1; label(); if (!s) { cab.clear(); return; } }
    if (!scene) return;
    var f = 1 - Math.exp(-dt * (calm.matches ? 60 : 11));
    for (i = 0; i < N; i++) { var a = wantLift[i] - lift[i], b = wantDim[i] - dim[i]; if (Math.abs(a) > .004 || Math.abs(b) > .004) busy = true; lift[i] += a * f; dim[i] += b * f; }
    if (Math.abs(pointer.want - pointer.on) > .01) busy = true; pointer.on += (pointer.want - pointer.on) * f; pointer.gx += (pointer.x / W - .5 - pointer.gx) * f * .4; pointer.gy += (pointer.y / H - .5 - pointer.gy) * f * .4;
    if (opened < 1) { opened = Math.min(1, opened + dt / 1.9); busy = true; }
    if (plug < 1) { plug = Math.min(1, plug + dt / (calm.matches ? .01 : 1.05)); busy = true; }
    if (busy2()) busy = true;
    compose(now);
    root.style.setProperty('--lamp', (lamp * ease(opened * 1.6)).toFixed(3));
    var idle = !tired && !calm.matches && (scene === 'contact' || (scene === 'work' && scrollY < H * .95)), tt = calm.matches ? 0 : now * .00022;
    var dk = dark.matches, light = scene === 'career' && !dk ? 1 : 0;
    cab.draw({ light: light, pulse: pulse, fade: 1, split: scene === 'contact' ? 1 : 0,
      key: [-.35 + .22 * Math.sin(tt * 1.7) + pointer.gx * .5, .80, .49 + .12 * Math.cos(tt) - pointer.gy * .3],
      ground: light ? [.72, .73, .71] : [.010, .019, .078] });
    // a slow machine draws less finely; a very slow one stops the gentle movement and only follows the reader
    if (idle || busy) {
      frames++; if (gapT > 30 && gapT < 200) slow++; crawl = gapT > 120 && gapT < 1500 ? crawl + 1 : 0;
      if (crawl > 5) { tired = true; most = 1; } else if (frames > 45) { if (slow > 28) { if (ratio > 1) most = Math.max(1, ratio - .35); else tired = true; } frames = slow = 0; }
      if (ratio > most) { ratio = most; cab.size(W, H, ratio); busy = true; }
    }
    if (idle || busy) need();
    else lastScroll = scrollY;
  }
  /* the ends of the cable meet, and light runs through */
  var meet = null;
  function busy2() {
    if (!meet) return false;
    var t = (performance.now() - meet) / 1000; if (calm.matches) t = 9;
    var c = ease(t / .75); if (c !== closed) { closed = c; gap(shape.E, closed); }
    pulse = t > .7 && t < 2.1 ? (t - .7) / 1.4 * 2.3 - .15 : -1;
    if (t > 2.2) { meet = null; pulse = -1; return false; } return true;
  }

  /* what is under the pointer */
  function pick(x, y) {
    if (!cab || !scene || scene === 'contact') return -1;
    var px = x - W / 2, py = H / 2 - y, D = cab.dist, best = small ? 18 : 13, hit = -1, P0 = calmPos;
    for (var i = 0; i < N; i++) { if (chosen && !chosen[i]) continue; for (var j = 0; j < S; j += 1) { var k = (i * S + j) * 4, w = D / (D - P0[k + 2]), dx = P0[k] * w - px, dy = P0[k + 1] * w - py; if (dx > 24 || dx < -24 || dy > 24 || dy < -24) continue; var q = Math.sqrt(dx * dx + dy * dy) - P0[k + 2] * .03; if (q < best) { best = q; hit = i; } } }
    return hit;
  }
  var tag = $('#tag'), touchTag = false;
  function label() {
    if (hover < 0) { tag.hidden = true; document.body.style.cursor = ''; return; }
    var x = items[hover]; tag.innerHTML = '<b>' + esc(x.s) + '</b><span>' + KIND[x.k] + (x.y === 'progress' ? '' : ', ' + x.y) + '</span>' + (touchTag ? '<a href="#w-' + x.id + '">Open in the library</a>' : '');
    tag.hidden = false; tag.classList.toggle('is-docked', touchTag); if (touchTag) { tag.style.transform = ''; return; } document.body.style.cursor = 'pointer';
    var w = tag.offsetWidth, h = tag.offsetHeight; tag.style.transform = 'translate(' + clamp(pointer.x + 18, 10, W - w - 10) + 'px,' + (pointer.y + h + 34 > H ? pointer.y - h - 18 : pointer.y + 20) + 'px)';
  }
  var free = function (t) { return t && t.closest && !t.closest('a,button,input,select,label,summary,dialog,.tag,p,h1,h2,h3,dl,li'); };
  if (cab) {
    addEventListener('pointermove', function (e) {
      if (e.pointerType === 'touch') return;
      pointer.x = e.clientX; pointer.y = e.clientY; pointer.want = scene && !document.querySelector('dialog[open]') ? 1 : 0;
      var h = free(e.target) ? pick(e.clientX, e.clientY) : -1; touchTag = false; if (h !== hover) { hover = h; wants(); } label(); need();
    }, { passive: true });
    document.addEventListener('pointerleave', function (e) { if (e.pointerType === 'touch') return; pointer.want = 0; if (hover >= 0) { hover = -1; wants(); label(); } need(); });
    addEventListener('click', function (e) {
      if (e.target.closest && e.target.closest('.tag')) return;
      if (e.pointerType === 'touch' || e.pointerType === 'pen') {
        pointer.x = e.clientX; pointer.y = e.clientY; var h = e.target.closest('a,button,input,select,label,summary,dialog') ? -1 : pick(e.clientX, e.clientY);
        touchTag = true; hover = h; wants(); label(); return;
      }
      if (hover >= 0 && free(e.target)) go(items[hover].id);
    });
  }

  /* ================================================================== bar, menu, sections */
  var bar = $('.bar'), menu = $('.menu'), was = 0, stops = [];
  function tones() {
    stops = $$('main > section').filter(function (s) { return s.id !== 'fronts'; }).map(function (s) { var r = page(s); return { t: r.t, tone: s.classList.contains('table') ? 'verd' : s.classList.contains('night') ? 'night' : 'salt', id: s.id }; });
  }
  var LINK = { connects: 'connects', library: 'library', career: 'career', table: 'table', contact: 'contact' };
  function onBar() {
    var y = scrollY, cur = stops[0], cur2 = stops[0]; stops.forEach(function (s) { if (s.t <= y + 34) cur = s; if (s.t <= y + H * .45) cur2 = s; });
    if (y < 70 && cur.id === 'top') bar.removeAttribute('data-tone'); else bar.dataset.tone = cur.tone;
    if (!bar.classList.contains('is-open')) bar.classList.toggle('is-away', y > 70 && (y > was + 2 || (bar.classList.contains('is-away') && y > was - 2)));
    was = y;
    $$('nav a', bar).forEach(function (a) { var on = LINK[cur2.id] && a.getAttribute('href') === '#' + cur2.id; if (on) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current'); });
  }
  function shut() { bar.classList.remove('is-open'); menu.setAttribute('aria-expanded', 'false'); menu.textContent = 'Menu'; document.body.style.overflow = ''; }
  menu.addEventListener('click', function () { var o = bar.classList.toggle('is-open'); menu.setAttribute('aria-expanded', String(o)); menu.textContent = o ? 'Close' : 'Menu'; document.body.style.overflow = o ? 'hidden' : ''; });
  $$('nav a', bar).forEach(function (a) { a.addEventListener('click', shut); });
  addEventListener('keydown', function (e) { if (e.key === 'Escape' && bar.classList.contains('is-open')) { shut(); menu.focus(); } });
  addEventListener('scroll', function () { onBar(); if (hover >= 0) { hover = -1; wants(); label(); } need(); }, { passive: true });

  /* ================================================================== the switchboard */
  var readout = $('#readout'), pressed = null;
  function names(list, title, line) {
    readout.innerHTML = '<h3>' + title + '</h3>' + (line ? '<p>' + line + '</p>' : '') + '<ul>' + list.slice().sort(function (a, b) { return b.i - a.i; }).map(function (x) { return '<li><i class="tip ' + tipOf(x) + '"></i><a href="#w-' + x.id + '">' + esc(x.s) + '</a></li>'; }).join('') + '</ul>';
  }
  function rest() {
    var pairs = {}, top; items.forEach(function (x) { if (x.F !== x.G) { var k = [x.F, x.G].sort().join('|'); pairs[k] = (pairs[k] || 0) + 1; } });
    top = Object.keys(pairs).sort(function (a, b) { return pairs[b] - pairs[a]; })[0].split('|');
    readout.innerHTML = '<p>The busiest connection: <b>' + name.F[top[0]] + '</b> with <b>' + name.F[top[1]] + '</b>, ' + pairs[top.join('|')] + ' pieces.</p>';
  }
  function press(b) {
    $$('.side button').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); }); pressed = b;
    if (!b) { chosen = null; wants(); rest(); return; }
    var s = b.dataset.side, k = b.dataset.key, list = items.filter(function (x) { return x[s] === k; }), other = {}, of = s === 'F' ? side : 'F';
    chosen = items.map(function (x) { return x[s] === k; }); wants();
    list.forEach(function (x) { other[x[of]] = (other[x[of]] || 0) + 1; });
    var parts = Object.keys(other).sort(function (a, b) { return other[b] - other[a]; }).map(function (o) { return (o === k && of !== 'M' && of !== 'P' ? 'stays within the field' : name[of][o]) + ' ' + other[o]; });
    names(list, name[s][k] + ', ' + list.length + (list.length === 1 ? ' piece' : ' pieces'), (s === 'F' ? 'Runs to: ' : 'Comes from: ') + parts.join(', ') + '.');
  }
  $$('.side button').forEach(function (b) { b.addEventListener('click', function () { press(b === pressed ? null : b); }); });
  $$('.plug button').forEach(function (b) {
    b.addEventListener('click', function () {
      if (side === b.dataset.of) return; side = b.dataset.of;
      $$('.plug button').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); }); $$('.side.right').forEach(function (u) { u.hidden = u.dataset.of !== side; });
      press(null);
      if (cab) { shape.Cw.p.set(shape.C.p); board(shape.C, side); feed(shape.B, shape.C); plug = 0; need(); } else flat();
    });
  });
  function flat() { var g = $('.flat'); if (g) g.style.visibility = side === 'G' ? '' : 'hidden'; }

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
    var on = function () { lightFor(a.dataset.who); }, off = function () { if (!sheet.open) { chosen = null; wants(); } };
    a.addEventListener('pointerenter', on); a.addEventListener('focus', on); a.addEventListener('pointerleave', off); a.addEventListener('blur', off);
    a.addEventListener('click', function (e) { if (!sheet.showModal) return; e.preventDefault(); front(a.dataset.who, a); });
  });
  /* The five pages open in a dialogue. Its article is taken from the end of the document and put back when it closes.
     stay: the address is already right, so no new step is added for the back button */
  function front(k, from, stay) {
    var art = $('#for-' + k), h; if (!art || !sheet.showModal || home) return false;
    back = from || null; home = document.createComment('front'); art.replaceWith(home); inner.appendChild(art);
    sheet.setAttribute('aria-label', $('.front-for', art).textContent); sheet.showModal(); h = $('h3', art); h.tabIndex = -1; h.focus({ preventScroll: true }); sheet.scrollTop = 0;
    if (stay) history.replaceState(history.state, '', path('#for-' + k)); else history.pushState({ sheet: 1 }, '', path('#for-' + k)); return true;
  }
  /* why: 'link' when one inside the page was followed, 'back' for the back button, 'print', or nothing when it was closed by hand */
  function leave(why) {
    if (!home) return; home.replaceWith(inner.firstElementChild); home = null; if (sheet.open) sheet.close(); chosen = null; wants();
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
  function copy(text, yes, no) { if (navigator.clipboard && isSecureContext) navigator.clipboard.writeText(text).then(yes, old); else old(); function old() { var t = document.createElement('textarea'), host = sheet.open ? sheet : document.body; t.value = text; t.style.cssText = 'position:fixed;opacity:0'; host.appendChild(t); t.select(); var ok = false; try { ok = document.execCommand('copy'); } catch (e) { } t.remove(); (ok ? yes : no)(); } }
  $$('[data-link]').forEach(function (b) { b.addEventListener('click', function () { copy(location.href.split('#')[0] + b.dataset.link, function () { say(b, 'Link copied'); }, function () { say(b, 'Please copy it from the address bar'); }); }); });
  $$('[data-copy-mail]').forEach(function (b) {
    b.addEventListener('click', function () {
      var a = ['phemelo', 'tamasiga'].join('.') + String.fromCharCode(64) + ['gmail', 'com'].join('.'), here = !!b.closest('.contact'), told = $('#told');
      copy(a, function () { say(b, here ? 'Address copied' : 'Copied'); if (here) { told.textContent = 'Paste it into your email. I look forward to hearing from you.'; if (cab && closed < 1) { meet = performance.now(); need(); } } },
        function () { if (here) told.textContent = a; else say(b, a); });
    });
  });

  /* ================================================================== the library */
  var form = $('#find'), q = $('#q'), picks = $$('[data-filter]'), count = $('#count'), more = $('#more'), none = $('#none'), clear = $('#clear'), all = false, FIRST = small ? 6 : 12, dots = {};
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
    count.textContent = on ? hits + ' of ' + N + ' pieces' : 'All ' + N + ' pieces'; clear.hidden = !on; none.hidden = hits > 0; more.hidden = !(hits > shown); more.textContent = 'Show the other ' + (hits - shown);
    later();
  }
  form.addEventListener('input', function () { filter(); var t = $('.shelf').getBoundingClientRect().top; if (W > 860 && t < 60) scrollBy(0, t - 92); }); form.addEventListener('submit', function (e) { e.preventDefault(); }); form.addEventListener('reset', function () { setTimeout(filter); });
  more.addEventListener('click', function () { all = true; var first = shelfOrder.filter(function (x) { return x.hit && x.el.hidden; })[0]; filter(); if (first) $('summary', first.el).focus({ preventScroll: true }); });
  function related(x) {
    var s = items.filter(function (o) { return o !== x; }).map(function (o) { var n = (o.F === x.F) * 3 + (o.G === x.G) * 2 + (o.F === x.G) * 2 + (o.G === x.F) * 2 + (o.P === x.P && ['ww', 'af', 'dev'].indexOf(x.P) < 0) * 4 + (o.M === x.M) * .5 + (o.P === x.P) * .5 + (o.i / 200); return { o: o, n: n }; }).sort(function (a, b) { return b.n - a.n; }).slice(0, 3);
    return '<h4>On neighbouring strands</h4><ul>' + s.map(function (r) { return '<li><a href="#w-' + r.o.id + '">' + esc(r.o.s) + '</a>, ' + yearText(r.o) + '</li>'; }).join('') + '</ul>';
  }
  items.forEach(function (x) {
    var d = $('details', x.el), c = $('.cite', x.el), dot = dots[x.id];
    d.addEventListener('toggle', function () { var r = $('.w-rel', x.el); if (d.open && !r.firstChild) r.innerHTML = related(x); later(); });
    c.addEventListener('click', function () { copy(x.el.dataset.cite, function () { say(c, 'Citation copied'); }, function () { say(c, 'Copying is blocked here'); }); });
    x.el.addEventListener('pointerenter', function () { dot.classList.add('is-lit'); }); x.el.addEventListener('pointerleave', function () { dot.classList.remove('is-lit'); });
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
  function resize() { W = document.documentElement.clientWidth; H = innerHeight; small = W < 761; folds(); if (cab) { ratio = Math.min(most, Math.max(1.5, devicePixelRatio || 1)); cab.size(W, H, ratio); /* finer than an ordinary screen, so the strands stay smooth; a slow machine steps down by itself */ build(); } tones(); onBar(); }
  var lastW = 0, rs = 0; addEventListener('resize', function () { clearTimeout(rs); rs = setTimeout(function () { if (small && innerWidth === lastW && Math.abs(innerHeight - H) < 140) return; lastW = innerWidth; resize(); }, 120); });
  lastW = innerWidth; rest(); filter(); resize(); if (!cab) flat();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(resize); addEventListener('load', resize);
  dark.addEventListener && dark.addEventListener('change', need);
  if (window.ResizeObserver) { var hh = 0; new ResizeObserver(function () { var h = document.documentElement.scrollHeight; if (Math.abs(h - hh) > 3) { hh = h; later(); } }).observe($('main')); }
  if (canvas) canvas.addEventListener('webglcontextlost', function (e) { e.preventDefault(); root.classList.remove('gl'); root.classList.add('no-gl'); cab = null; hover = -1; label(); flat(); });

  // a link that points into the page
  var h0 = location.hash; if (/^#for-/.test(h0)) front(h0.slice(5), null, true); else if (/^#w-/.test(h0)) setTimeout(function () { go(h0.slice(3), true); }, 60);
  root.classList.add('ready');
  window.__cable = { get cab() { return cab; }, get scene() { return scene; }, still: function (o) { if (o && o.ratio) { most = ratio = o.ratio; cab.size(W, H, ratio); } opened = 1; if (o && o.closed != null) { closed = o.closed; gap(shape.E, closed); } tick(performance.now()); } };
})();
