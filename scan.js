/* Turns a photo of a paper into a page that looks scanned: finds the edges, straightens, removes shadows. All on the device. */
window.Scan = (function () {
  function canvas(w, h) { var c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; }
  function small(src, max) {
    var k = Math.min(1, max / Math.max(src.width, src.height)), c = src, w = src.width, h = src.height;
    // halving step by step keeps the picture smooth
    while (w * 0.5 > src.width * k) { w = Math.round(w / 2); h = Math.round(h / 2); var n = canvas(w, h); n.getContext('2d').drawImage(c, 0, 0, w, h); c = n; }
    var o = canvas(src.width * k, src.height * k), x = o.getContext('2d', { willReadFrequently: true }); x.drawImage(c, 0, 0, o.width, o.height); return o;
  }
  function box(a, w, h, r) {
    var t = new Float32Array(a.length), o = new Float32Array(a.length), x, y, s, n;
    for (y = 0; y < h; y++) { s = 0; n = 0; for (x = 0; x < Math.min(r, w); x++) { s += a[y * w + x]; n++; } for (x = 0; x < w; x++) { if (x + r < w) { s += a[y * w + x + r]; n++; } if (x - r - 1 >= 0) { s -= a[y * w + x - r - 1]; n--; } t[y * w + x] = s / n; } }
    for (x = 0; x < w; x++) { s = 0; n = 0; for (y = 0; y < Math.min(r, h); y++) { s += t[y * w + x]; n++; } for (y = 0; y < h; y++) { if (y + r < h) { s += t[(y + r) * w + x]; n++; } if (y - r - 1 >= 0) { s -= t[(y - r - 1) * w + x]; n--; } o[y * w + x] = s / n; } }
    return o;
  }
  function extreme(a, w, h, r, max) {
    var pass = function (a, w, h, dx, dy) {
      var o = new Float32Array(a.length);
      for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) {
        var b = a[y * w + x];
        for (var k = -r; k <= r; k++) { var X = x + k * dx, Y = y + k * dy; if (X < 0 || Y < 0 || X >= w || Y >= h) continue; var v = a[Y * w + X]; if (max ? v > b : v < b) b = v; }
        o[y * w + x] = b;
      }
      return o;
    };
    return pass(pass(a, w, h, 1, 0), w, h, 0, 1);
  }
  /* The connected area of 1s that covers most of the middle of the picture, with its holes filled. */
  function blob(m, w, h) {
    var id = new Int32Array(w * h), st = [], n = 0, best = 0, bs = 0;
    for (var i = 0; i < m.length; i++) if (m[i] && !id[i]) {
      n++; id[i] = n; st.push(i); var s = 0;
      while (st.length) { var p = st.pop(), x = p % w, y = (p / w) | 0, dx = x / w - 0.5, dy = y / h - 0.5; s += 1.3 - Math.sqrt(dx * dx + dy * dy);
        if (x > 0 && m[p - 1] && !id[p - 1]) { id[p - 1] = n; st.push(p - 1); } if (x < w - 1 && m[p + 1] && !id[p + 1]) { id[p + 1] = n; st.push(p + 1); }
        if (y > 0 && m[p - w] && !id[p - w]) { id[p - w] = n; st.push(p - w); } if (y < h - 1 && m[p + w] && !id[p + w]) { id[p + w] = n; st.push(p + w); } }
      if (s > bs) { bs = s; best = n; }
    }
    if (!best) return null;
    var out = new Uint8Array(w * h).fill(1), push = function (p) { if (out[p] && id[p] !== best) { out[p] = 0; st.push(p); } };
    for (var x = 0; x < w; x++) { push(x); push((h - 1) * w + x); } for (var y = 0; y < h; y++) { push(y * w); push(y * w + w - 1); }
    while (st.length) { var p = st.pop(), px = p % w, py = (p / w) | 0; if (px > 0) push(p - 1); if (px < w - 1) push(p + 1); if (py > 0) push(p - w); if (py < h - 1) push(p + w); }
    return out;
  }
  function area(q) { for (var s = 0, i = 0; i < q.length; i++) { var a = q[i], b = q[(i + 1) % q.length]; s += a[0] * b[1] - b[0] * a[1]; } return Math.abs(s) / 2; }
  function hull(m, w, h) {
    var p = [], x, y;
    for (y = 0; y < h; y++) { for (x = 0; x < w && !m[y * w + x]; x++); if (x === w) continue; p.push([x, y], [x, y + 1]); for (x = w - 1; !m[y * w + x]; x--); p.push([x + 1, y], [x + 1, y + 1]); }
    p.sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; });
    var half = function (l) { var o = []; l.forEach(function (c) { while (o.length > 1) { var a = o[o.length - 2], b = o[o.length - 1]; if ((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) > 0) break; o.pop(); } o.push(c); }); o.pop(); return o; };
    return half(p).concat(half(p.reverse()));
  }
  /* Smallest four-sided shape around the hull: drop the side whose neighbours, made longer, add the least area. */
  function quad(p) {
    p = p.slice(); if (p.length < 4) return null;
    while (p.length > 4) {
      var n = p.length, bi = -1, ba = 1e18, bp;
      for (var i = 0; i < n; i++) {
        var a = p[(i + n - 1) % n], b = p[i], c = p[(i + 1) % n], d = p[(i + 2) % n];
        var ux = b[0] - a[0], uy = b[1] - a[1], vx = c[0] - d[0], vy = c[1] - d[1], den = ux * vy - uy * vx; if (Math.abs(den) < 1e-9) continue;
        var t = ((d[0] - b[0]) * vy - (d[1] - b[1]) * vx) / den; if (t < 0) continue;
        var s = ((d[0] - b[0]) * uy - (d[1] - b[1]) * ux) / den; if (s < 0) continue;
        var q = [b[0] + ux * t, b[1] + uy * t], ar = area([b, q, c]); if (ar < ba) { ba = ar; bi = i; bp = q; }
      }
      if (bi < 0) return null;
      if (bi === n - 1) { p[n - 1] = bp; p.shift(); } else p.splice(bi, 2, bp);
    }
    return order(p);
  }
  function order(p) {
    var cx = 0, cy = 0; p.forEach(function (a) { cx += a[0] / 4; cy += a[1] / 4; });
    p = p.slice().sort(function (a, b) { return Math.atan2(a[1] - cy, a[0] - cx) - Math.atan2(b[1] - cy, b[0] - cx); });
    var k = 0, b = 1e18; p.forEach(function (a, i) { if (a[0] + a[1] < b) { b = a[0] + a[1]; k = i; } });
    return p.slice(k).concat(p.slice(0, k));
  }
  function morph(m, w, h, r) { // opening: cuts thin bridges to other light things on the table
    var f = box(Float32Array.from(m), w, h, r), o = new Float32Array(m.length), i; for (i = 0; i < f.length; i++) o[i] = f[i] > 0.995 ? 1 : 0;
    f = box(o, w, h, r); o = new Uint8Array(m.length); for (i = 0; i < f.length; i++) o[i] = f[i] > 0.001 ? 1 : 0; return o;
  }
  /* Straight edges in the picture, strongest first: [angle, distance]. */
  function lines(lg, w, h) {
    var n = w * h, mag = new Float32Array(n), ang = new Float32Array(n), x, y, i, c, A = 180, R = Math.ceil(Math.hypot(w, h)), acc = new Float32Array(A * (2 * R + 1)), cs = [], sn = [];
    for (i = 0; i < A; i++) { cs.push(Math.cos(i * Math.PI / A)); sn.push(Math.sin(i * Math.PI / A)); }
    for (y = 1; y < h - 1; y++) for (x = 1; x < w - 1; x++) { i = y * w + x; for (c = 0; c < 3; c++) { var f = lg[c], gx = f[i + 1] - f[i - 1] + (f[i + 1 - w] - f[i - 1 - w] + f[i + 1 + w] - f[i - 1 + w]) / 2, gy = f[i + w] - f[i - w] + (f[i + w - 1] - f[i - w - 1] + f[i + w + 1] - f[i - w + 1]) / 2, g = Math.hypot(gx, gy); if (g > mag[i]) { mag[i] = g; ang[i] = Math.atan2(gy, gx); } } }
    for (y = 2; y < h - 2; y++) for (x = 2; x < w - 2; x++) {
      i = y * w + x; var m = mag[i]; if (m < 0.05) continue;
      var ox = Math.round(Math.cos(ang[i])), oy = Math.round(Math.sin(ang[i])); if (mag[i + oy * w + ox] > m || mag[i - oy * w - ox] > m) continue;
      var a0 = Math.round(ang[i] * A / Math.PI), v = Math.min(m, 0.25);
      for (var da = -5; da <= 5; da++) { var a = ((a0 + da) % A + A) % A; acc[a * (2 * R + 1) + Math.round(x * cs[a] + y * sn[a]) + R] += v; }
    }
    var out = [], N = 2 * R + 1;
    for (var k = 0; k < 44; k++) {
      var bi = 0, bv = 0; for (i = 1; i < acc.length - 1; i++) { var s = acc[i] + 0.6 * (acc[i - 1] + acc[i + 1]); if (s > bv) { bv = s; bi = i; } }
      if (bv < 3) break; var ba = (bi / N) | 0, br = bi % N - R; out.push([ba * Math.PI / A, br]);
      for (da = -4; da <= 4; da++) { var aa = ba + da, rr = br; if (aa < 0) { aa += A; rr = -rr; } if (aa >= A) { aa -= A; rr = -rr; } var mid = Math.round(((w / 2) * (cs[aa] - 0) + (h / 2) * sn[aa]) - ((w / 2) * cs[ba] + (h / 2) * sn[ba]) * (rr === br ? 1 : -1)) + rr; for (var dr = -5; dr <= 5; dr++) { var q = mid + dr + R; if (q >= 0 && q < N) acc[aa * N + q] = 0; } }
    }
    return out;
  }
  /* Corners (0 to 1) and shape of the paper, or null when there is no clear edge. */
  function find(src) {
    var c = small(src, 400), w = c.width, h = c.height, d = c.getContext('2d').getImageData(0, 0, w, h).data, n = w * h, i, k;
    var lo = new Float32Array(n), lu = new Float32Array(n), lg = [new Float32Array(n), new Float32Array(n), new Float32Array(n)];
    for (i = 0; i < n; i++) { var r = d[i * 4], g = d[i * 4 + 1], b = d[i * 4 + 2]; lo[i] = Math.min(r, g, b); lu[i] = 0.3 * r + 0.59 * g + 0.11 * b; for (k = 0; k < 3; k++) lg[k][i] = Math.log(d[i * 4 + k] + 12); }
    lg = lg.map(function (f) { return box(f, w, h, 1); });
    var masks = [], quads = [];
    // colours that are common along the frame are the table
    var key = new Uint16Array(n), hb = new Float32Array(4096), hf = new Float32Array(4096), tb = 0, tf = 0, bd = Math.round(Math.min(w, h) * 0.05), sd;
    sd = [0, 1, 2].map(function (c) { var f = new Float32Array(n); for (var i = 0; i < n; i++) f[i] = d[i * 4 + c]; return box(f, w, h, 1); });
    for (i = 0; i < n; i++) { var R = sd[0][i], G = sd[1][i], Bl = sd[2][i], Lm = (R + 2 * G + Bl) / 4 + 6; key[i] = (Math.min(15, Math.log(Lm) / Math.LN2 * 3.2 - 9 | 0) & 15) << 8 | Math.max(0, Math.min(15, Math.round((R - Bl) / Lm * 9 + 6))) << 4 | Math.max(0, Math.min(15, Math.round((2 * G - R - Bl) / Lm * 9 + 7))); var X = i % w, Y = (i / w) | 0; if (X < bd || Y < bd || X >= w - bd || Y >= h - bd) { hb[key[i]]++; tb++; } else if (Math.abs(X / w - 0.5) < 0.3 && Math.abs(Y / h - 0.5) < 0.35) { hf[key[i]]++; tf++; } }
    var smear = function (H) { var o = new Float32Array(4096); for (var i = 0; i < 4096; i++) if (H[i]) for (var a = -1; a < 2; a++) for (var b = -1; b < 2; b++) for (var c = -1; c < 2; c++) { var l = (i >> 8) + a, u = (i >> 4 & 15) + b, v = (i & 15) + c; if (l < 0 || u < 0 || v < 0 || l > 15 || u > 15 || v > 15) continue; o[l << 8 | u << 4 | v] += H[i] / (1 + Math.abs(a) + Math.abs(b) + Math.abs(c)); } return o; };
    hb = smear(hb); hf = smear(hf); var fg = new Float32Array(n); for (i = 0; i < n; i++) { var pb = hb[key[i]] / tb + 1e-4, pf = hf[key[i]] / tf + 1e-4; fg[i] = 255 * pf / (pf + pb); }
    [lo, lu, fg].forEach(function (f) {
      f = box(extreme(extreme(f, w, h, 4, true), w, h, 4, false), w, h, 1);
      for (var t = 40; t < 246; t += 9) {
        var m = new Uint8Array(n), on = 0; for (i = 0; i < n; i++) if (f[i] > t) { m[i] = 1; on++; }
        if (on < n * 0.04 || on > n * 0.985) continue;
        m = blob(morph(m, w, h, 3), w, h); if (!m) continue;
        var a = 0; for (i = 0; i < n; i++) a += m[i]; if (a < n * 0.04) continue;
        var q = quad(hull(m, w, h)); if (!q) continue;
        masks.push({ m: m, a: a, q: q }); if (a / area(q) > 0.8) quads.push(q);
      }
    });
    // water rising from the middle and from the frame meets at the strongest closed edge: the outline of the paper
    var cl = [0, 1, 2].map(function (c) { return box(extreme(extreme(lg[c], w, h, 4, true), w, h, 4, false), w, h, 1); }), gr = new Uint8Array(n);
    for (var y = 1; y < h - 1; y++) for (var x = 1; x < w - 1; x++) { i = y * w + x; var gm = 0; for (k = 0; k < 3; k++) { var f = cl[k]; gm = Math.max(gm, Math.hypot(f[i + 1] - f[i - 1], f[i + w] - f[i - w])); } gr[i] = Math.min(255, gm * 320); }
    [[0.5, 0.5], [0.5, 0.3], [0.5, 0.7], [0.38, 0.5], [0.62, 0.5]].forEach(function (sd) {
      var lab = new Uint8Array(n), Bk = [], lv = 0; for (var b = 0; b < 256; b++) Bk.push([]);
      var put = function (p, l, from) { if (lab[p]) return; lab[p] = l; Bk[Math.max(from, gr[p])].push(p); };
      for (var x = 0; x < w; x++) { put(x, 1, 0); put((h - 1) * w + x, 1, 0); } for (var y = 0; y < h; y++) { put(y * w, 1, 0); put(y * w + w - 1, 1, 0); }
      for (y = -9; y <= 9; y++) for (x = -9; x <= 9; x++) put(Math.round(sd[1] * h + y) * w + Math.round(sd[0] * w + x), 2, 0);
      for (; lv < 256; lv++) for (var z = 0; z < Bk[lv].length; z++) { var p = Bk[lv][z], l = lab[p], px = p % w, py = (p / w) | 0; if (px > 0) put(p - 1, l, lv); if (px < w - 1) put(p + 1, l, lv); if (py > 0) put(p - w, l, lv); if (py < h - 1) put(p + w, l, lv); }
      var m = new Uint8Array(n); for (var i = 0; i < n; i++) m[i] = lab[i] === 2 ? 1 : 0;
      m = blob(morph(m, w, h, 3), w, h); if (!m) return; var a = 0; for (i = 0; i < n; i++) a += m[i]; if (a < n * 0.04) return;
      var q = quad(hull(m, w, h)); if (!q) return; masks.push({ m: m, a: a, q: q, ws: 1 }); if (a / area(q) > 0.8) quads.push(q);
    });
    var ls = lines(lg, w, h), pairs = [], z = ls.length;
    ls.push([0, 0], [0, w - 1], [Math.PI / 2, 0], [Math.PI / 2, h - 1]);
    var tilt = function (a, b) { var t = Math.abs(a - b) % Math.PI; return Math.min(t, Math.PI - t); }, midAt = function (l) { return l[1] - w / 2 * Math.cos(l[0]) - h / 2 * Math.sin(l[0]); };
    for (i = 0; i < ls.length; i++) for (k = i + 1; k < ls.length; k++) { if (i >= z && k >= z) continue; var dt = tilt(ls[i][0], ls[k][0]); if (dt > 0.3) continue; var flip = Math.abs(ls[i][0] - ls[k][0]) > Math.PI / 2 ? -1 : 1; if (Math.abs(midAt(ls[i]) - flip * midAt(ls[k])) < Math.min(w, h) * 0.13) continue; pairs.push([ls[i], ls[k]]); }
    var cut = function (a, b) { var ca = Math.cos(a[0]), sa = Math.sin(a[0]), cb = Math.cos(b[0]), sb = Math.sin(b[0]), e = ca * sb - sa * cb; return [(a[1] * sb - sa * b[1]) / e, (ca * b[1] - a[1] * cb) / e]; };
    for (i = 0; i < pairs.length; i++) for (k = i + 1; k < pairs.length; k++) {
      var P = pairs[i], Q = pairs[k]; if (tilt(P[0][0], Q[0][0]) < 1.05 || tilt(P[1][0], Q[1][0]) < 1.05 || tilt(P[0][0], Q[1][0]) < 1.05 || tilt(P[1][0], Q[0][0]) < 1.05) continue;
      quads.push(order([cut(P[0], Q[0]), cut(P[0], Q[1]), cut(P[1], Q[1]), cut(P[1], Q[0])]));
    }
    // how much of each side is a real step from table (outside) to lighter paper (inside)
    var at = function (x, y) { return ((y + 0.5) | 0) * w + ((x + 0.5) | 0); };
    var side = function (A, B, cx, cy, any) {
      var L = Math.hypot(B[0] - A[0], B[1] - A[1]); if (!any && L < Math.min(w, h) * 0.12) return -1;
      var nx = -(B[1] - A[1]) / L, ny = (B[0] - A[0]) / L; if ((cx - A[0]) * nx + (cy - A[1]) * ny < 0) { nx = -nx; ny = -ny; }
      var ok = 0, all = 0, off = 0, st = any ? 2 : Math.max(3, L / 32);
      for (var s = st; s < L - st / 2; s += st) {
        var x = A[0] + (B[0] - A[0]) * s / L, y = A[1] + (B[1] - A[1]) * s / L, bst = 0; all++;
        if (x < 5 || y < 5 || x > w - 6 || y > h - 6) { off++; continue; }
        for (var o = -1.5; o <= 1.6; o += 1.5) { var p = at(x + nx * (o + 2), y + ny * (o + 2)), u = at(x + nx * (o - 2), y + ny * (o - 2)), v = 0; for (var c = 0; c < 3; c++) v = Math.max(v, Math.min(lg[c][p] - lg[c][u], 2)); var y1 = lg[1][p] - lg[1][u]; if (y1 > -0.02 && v > bst) bst = v; }
        ok += Math.max(0, Math.min(1, (bst - 0.02) / 0.05));
      }
      return any ? (all && !off ? ok / all : 0) : all ? (ok + off * 0.45) / all : -1;
    };
    var runs = function (q, cx, cy) {
      // at a real corner both edges stop. When they run on, the side is a fold, a shadow or a printed line.
      var run = 0;
      for (var j = 0; j < 4; j++) { // side j to j+1: do its two neighbours go on past it?
        var A = q[j], B = q[(j + 1) % 4], Z = q[(j + 3) % 4], C = q[(j + 2) % 4], past = function (from, to) { var L = Math.hypot(to[0] - from[0], to[1] - from[1]), ux = (to[0] - from[0]) / L, uy = (to[1] - from[1]) / L; return side([to[0] + ux * 5, to[1] + uy * 5], [to[0] + ux * 27, to[1] + uy * 27], cx + ux * L, cy + uy * L, true); };
        var p1 = past(Z, A), p2 = past(C, B); run += Math.max(0, Math.min(p1, p2) - 0.25) + 0.3 * Math.max(0, (p1 + p2) / 2 - 0.3);
      }
      return run;
    };
    var best = null;
    quads.forEach(function (q) {
      if (q.some(function (p) { return !(p[0] > -w * 0.06 && p[1] > -h * 0.06 && p[0] < w * 1.06 && p[1] < h * 1.06); })) return;
      var a = area(q) / n; if (a < 0.05 || a > 0.97) return;
      var cx = (q[0][0] + q[1][0] + q[2][0] + q[3][0]) / 4, cy = (q[0][1] + q[1][1] + q[2][1] + q[3][1]) / 4; if (Math.abs(cx / w - 0.5) > 0.3 || Math.abs(cy / h - 0.5) > 0.3) return;
      var s = [0, 0, 0, 0], sum = 0, min = 1;
      for (var j = 0; j < 4; j++) { s[j] = side(q[j], q[(j + 1) % 4], cx, cy); if (s[j] < 0.25) return; sum += s[j]; min = Math.min(min, s[j]); }
      // opposite sides of a real page are about as long
      var e = [0, 1, 2, 3].map(function (j) { return Math.hypot(q[j][0] - q[(j + 1) % 4][0], q[j][1] - q[(j + 1) % 4][1]); }), sk = Math.abs(Math.log(e[0] / e[2])) + Math.abs(Math.log(e[1] / e[3]));
      var score = sum / 4 + min * 0.7 + 0.75 * Math.sqrt(a) - sk * 0.35;
      if (best && score <= best.score) return;
      score -= runs(q, cx, cy) * 0.9;
      if (!best || score > best.score) best = { score: score, q: q, min: min, sup: s };
    });
    // a paper with bent sides fits no four straight lines: judge the outline itself
    masks.forEach(function (o) {
      var q = o.q, m = o.m, a = o.a / n, fill = o.a / area(q); if (fill < 0.86 || a > 0.95 || q.some(function (p) { return !(p[0] > -w * 0.08 && p[1] > -h * 0.08 && p[0] < w * 1.08 && p[1] < h * 1.08); })) return;
      var ok = [0, 0, 0, 0], all = [0, 0, 0, 0], sx = 0, sy = 0, i, j;
      for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) {
        i = y * w + x; if (!m[i]) continue; sx += x; sy += y;
        var l = x > 0 && m[i - 1], r = x < w - 1 && m[i + 1], u = y > 0 && m[i - w], b = y < h - 1 && m[i + w]; if (l && r && u && b) continue;
        var nr = 0, nd = 1e9; for (j = 0; j < 4; j++) { var A = q[j], B = q[(j + 1) % 4], D = Math.abs((B[0] - A[0]) * (y - A[1]) - (B[1] - A[1]) * (x - A[0])) / (Math.hypot(B[0] - A[0], B[1] - A[1]) || 1); if (D < nd) { nd = D; nr = j; } }
        all[nr]++; if (x < 4 || y < 4 || x > w - 5 || y > h - 5) { ok[nr] += 0.4; continue; }
        var gx = 0, gy = 0; for (var e = -3; e <= 3; e++) for (var g = -3; g <= 3; g++) if (m[(y + e) * w + x + g]) { gx += g; gy += e; }
        var L = Math.hypot(gx, gy) || 1, v = -9, y1 = -9; for (var o2 = -1; o2 <= 2; o2++) { var p = at(Math.max(0, Math.min(w - 1, x + gx / L * (o2 + 2))), Math.max(0, Math.min(h - 1, y + gy / L * (o2 + 2)))), z = at(Math.max(0, Math.min(w - 1, x + gx / L * (o2 - 3))), Math.max(0, Math.min(h - 1, y + gy / L * (o2 - 3)))), s1 = lg[1][p] - lg[1][z]; if (s1 > -0.02) for (var c = 0; c < 3; c++) v = Math.max(v, lg[c][p] - lg[c][z]); }
        ok[nr] += Math.max(0, Math.min(1, (v - 0.04) / 0.1));
      }
      if (Math.abs(sx / o.a / w - 0.5) > 0.3 || Math.abs(sy / o.a / h - 0.5) > 0.3) return;
      var s = ok.map(function (k, j) { return all[j] ? k / all[j] : 0; }), min = Math.min.apply(0, s), sum = s[0] + s[1] + s[2] + s[3];
      var e2 = [0, 1, 2, 3].map(function (j) { return Math.hypot(q[j][0] - q[(j + 1) % 4][0], q[j][1] - q[(j + 1) % 4][1]); }), sk = Math.abs(Math.log(e2[0] / e2[2])) + Math.abs(Math.log(e2[1] / e2[3]));
      var score = sum / 4 + min * 0.7 + 0.75 * Math.sqrt(a) - sk * 0.35 - (1 - fill) * 1.2;
      if (best && score <= best.score) return; score -= runs(q, (q[0][0] + q[1][0] + q[2][0] + q[3][0]) / 4, (q[0][1] + q[1][1] + q[2][1] + q[3][1]) / 4) * 0.9;
      if (min >= 0.4 && (!best || score > best.score)) best = { score: score, q: q, min: min, sup: s, own: o };
    });
    if (!best || best.min < 0.4) return null;
    var q = best.q, mk = null, bi = 0, QA = area(q);
    masks.forEach(function (m) { if (m.a > QA * 1.06 || m.a < QA * 0.88) return; var inn = 0; for (var y = 0; y < h; y += 2) for (var x = 0; x < w; x += 2) if (m.m[y * w + x]) { for (var j = 0, ok = 1, sg = 0; j < 4 && ok; j++) { var A = q[j], B = q[(j + 1) % 4], z = (B[0] - A[0]) * (y - A[1]) - (B[1] - A[1]) * (x - A[0]); if (!sg) sg = z > 0 ? 1 : -1; else if (z * sg < 0) ok = 0; } inn += ok * 4; } var iou = inn / (QA + m.a - inn); if (iou > bi) { bi = iou; mk = m; } });
    if (bi < 0.93) mk = null; if (best.own) mk = best.own;
    // a hair wider, so that print at the very edge stays
    var mx = (q[0][0] + q[1][0] + q[2][0] + q[3][0]) / 4, my = (q[0][1] + q[1][1] + q[2][1] + q[3][1]) / 4; q = q.map(function (p) { return [p[0] + (p[0] - mx) * 0.03, p[1] + (p[1] - my) * 0.012]; });
    return { corners: q.map(function (p) { return [Math.max(0, Math.min(1, p[0] / w)), Math.max(0, Math.min(1, p[1] / h))]; }), mask: mk && mk.m, w: w, h: h, score: best.score, sure: best.score > 1.84, sup: best.sup };
  }
  /* Maps the unit square to the four corners. */
  function homography(q) {
    var dx1 = q[1][0] - q[2][0], dx2 = q[3][0] - q[2][0], dx3 = q[0][0] - q[1][0] + q[2][0] - q[3][0], dy1 = q[1][1] - q[2][1], dy2 = q[3][1] - q[2][1], dy3 = q[0][1] - q[1][1] + q[2][1] - q[3][1];
    var den = dx1 * dy2 - dx2 * dy1, g = (dx3 * dy2 - dx2 * dy3) / den, h = (dx1 * dy3 - dx3 * dy1) / den;
    return [q[1][0] - q[0][0] + g * q[1][0], q[3][0] - q[0][0] + h * q[3][0], q[0][0], q[1][1] - q[0][1] + g * q[1][1], q[3][1] - q[0][1] + h * q[3][1], q[0][1], g, h];
  }
  var WHOLE = [[0, 0], [1, 0], [1, 1], [0, 1]];
  /* o: corners, mask (optional, from find), turn (quarter turns), max (longest side) */
  function render(src, o) {
    var W = src.width, H = src.height, q = o.corners.map(function (p) { return [p[0] * W, p[1] * H]; });
    var len = function (a, b) { return Math.hypot(a[0] - b[0], a[1] - b[1]); };
    var w = Math.max(len(q[0], q[1]), len(q[3], q[2])), h = Math.max(len(q[0], q[3]), len(q[1], q[2])), k = Math.min(1, (o.max || 2400) / Math.max(w, h));
    w = Math.max(40, Math.round(w * k)); h = Math.max(40, Math.round(h * k));
    // when the page gets smaller, start from a smaller photo, so that thin letters stay whole
    if (k < 0.75) { src = small(src, Math.max(W, H) * k * 1.25); q = o.corners.map(function (p) { return [p[0] * src.width, p[1] * src.height]; }); W = src.width; H = src.height; }
    var S = src.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, W, H).data, M = homography(q), n = w * h, rgb = [new Float32Array(n), new Float32Array(n), new Float32Array(n)], x, y, i, c;
    var mk = o.mask && o.mask.mask ? o.mask : null, soft = mk ? box(Float32Array.from(mk.mask), mk.w, mk.h, 3) : null, inside = soft ? new Uint8Array(n) : null, rim = soft ? new Uint8Array(n) : null;
    for (y = 0, i = 0; y < h; y++) for (x = 0; x < w; x++, i++) {
      var u = (x + 0.5) / w, v = (y + 0.5) / h, z = M[6] * u + M[7] * v + 1, sx = (M[0] * u + M[1] * v + M[2]) / z - 0.5, sy = (M[3] * u + M[4] * v + M[5]) / z - 0.5;
      if (soft) {
        var mx = Math.min(mk.w - 1.001, Math.max(0, sx / W * mk.w - 0.5)), my = Math.min(mk.h - 1.001, Math.max(0, sy / H * mk.h - 0.5)), m0 = mx | 0, n0 = my | 0, mf = mx - m0, nf = my - n0, mp = n0 * mk.w + m0;
        var mv = (soft[mp] * (1 - mf) + soft[mp + 1] * mf) * (1 - nf) + (soft[mp + mk.w] * (1 - mf) + soft[mp + mk.w + 1] * mf) * nf; // 0.5 is the outline itself
        inside[i] = mv > 0.12 ? 1 : 0; rim[i] = mv < 0.5 ? 2 : 0;
      }
      sx = sx < 0 ? 0 : sx > W - 1.001 ? W - 1.001 : sx; sy = sy < 0 ? 0 : sy > H - 1.001 ? H - 1.001 : sy;
      var X = sx | 0, Y = sy | 0, fx = sx - X, fy = sy - Y, p = (Y * W + X) * 4, r = p + W * 4;
      for (c = 0; c < 3; c++) rgb[c][i] = (S[p + c] * (1 - fx) + S[p + 4 + c] * fx) * (1 - fy) + (S[r + c] * (1 - fx) + S[r + 4 + c] * fx) * fy;
    }
    // colour of the empty paper around every point: a light value of each small square, spread over dark print
    var B = Math.max(6, Math.round(Math.min(w, h) / 70)), bw = Math.ceil(w / B), bh = Math.ceil(h / B), bg = [];
    for (c = 0; c < 3; c++) {
      var g = new Float32Array(bw * bh), hist = new Int32Array(256);
      for (var by = 0; by < bh; by++) for (var bx = 0; bx < bw; bx++) {
        hist.fill(0); var cnt = 0;
        for (y = by * B; y < Math.min(h, by * B + B); y++) for (x = bx * B; x < Math.min(w, bx * B + B); x++) { i = y * w + x; if (inside && !inside[i]) continue; hist[rgb[c][i] | 0]++; cnt++; }
        if (!cnt) continue; var left = cnt * 0.2, val = 255; while (val > 0 && (left -= hist[val]) > 0) val--; g[by * bw + bx] = val;
      }
      g = box(box(extreme(extreme(g, bw, bh, 5, true), bw, bh, 4, false), bw, bh, 1), bw, bh, 1); bg.push(g);
    }
    var out = canvas(w, h), ctx = out.getContext('2d'), I = ctx.createImageData(w, h), D = I.data;
    for (y = 0, i = 0; y < h; y++) {
      var gy = Math.max(0, Math.min(bh - 1.001, (y + 0.5) / B - 0.5)), Y0 = gy | 0, fy2 = gy - Y0; if (bh < 2) { Y0 = 0; fy2 = 0; }
      for (x = 0; x < w; x++, i++) {
        var j = i * 4; D[j + 3] = 255; if (inside && !inside[i]) { D[j] = D[j + 1] = D[j + 2] = 255; continue; }
        var gx2 = Math.max(0, Math.min(bw - 1.001, (x + 0.5) / B - 0.5)), X0 = gx2 | 0, fx2 = gx2 - X0, a = Y0 * bw + X0, R = [0, 0, 0];
        for (c = 0; c < 3; c++) { var G = bg[c], b0 = (G[a] * (1 - fx2) + G[a + 1] * fx2) * (1 - fy2) + (G[a + bw] * (1 - fx2) + G[a + bw + 1] * fx2) * fy2; R[c] = Math.min(1.1, rgb[c][i] / Math.max(60, b0)); }
        var l = (R[0] + 2 * R[1] + R[2]) / 4, t = (l - 0.3) / 0.58; t = t < 0 ? 0 : t > 1 ? 1 : t; t = Math.pow(t, 1.15);
        // little colour is only a cast of the light, strong colour is print
        var sat = Math.max(R[0], R[1], R[2]) - Math.min(R[0], R[1], R[2]), s2 = sat < 0.1 ? 0 : Math.min(1.2, (sat - 0.1) * 8);
        for (c = 0; c < 3; c++) D[j + c] = Math.max(0, Math.min(255, 255 * (t + (R[c] - l) * s2)));
      }
    }
    // strips of table left along the edges: only dark parts that touch the edge, only in a narrow band
    if (o.trim) {
      // print is thin and the table is wide, so only thick dark areas count
      var bx2 = Math.round(w * 0.055), by2 = Math.round(h * 0.03), r = Math.max(3, Math.round(Math.min(w, h) / 110)), dk = new Float32Array(n), st = [], got = new Float32Array(n);
      for (i = 0; i < n; i++) dk[i] = inside && !inside[i] || D[i * 4] + D[i * 4 + 1] + D[i * 4 + 2] < 610 || (rim && rim[i] === 2 && Math.min(D[i * 4], D[i * 4 + 2]) < 225) ? 1 : 0;
      var th = box(dk, w, h, r); for (i = 0; i < n; i++) th[i] = th[i] > 0.93 ? 1 : 0; th = box(th, w, h, r);
      var hit = function (x, y) { if (x < 0 || y < 0 || x >= w || y >= h || (rim ? !rim[y * w + x] : x > bx2 && y > by2 && x < w - bx2 && y < h - by2)) return; var p = y * w + x; if (!got[p] && th[p] > 0.001) { got[p] = 1; st.push(p); } };
      for (x = 0; x < w; x++) { hit(x, 0); hit(x, h - 1); } for (y = 0; y < h; y++) { hit(0, y); hit(w - 1, y); }
      if (inside) for (i = 0; i < n; i++) if (!inside[i]) { got[i] = 1; if (i % w && inside[i - 1] || (i + 1) % w && inside[i + 1] || i >= w && inside[i - w] || i + w < n && inside[i + w]) st.push(i); }
      while (st.length) { var pp = st.pop(), ax = pp % w, ay = (pp / w) | 0; hit(ax - 1, ay); hit(ax + 1, ay); hit(ax, ay - 1); hit(ax, ay + 1); }
      got = box(got, w, h, 1); for (i = 0; i < n; i++) if (got[i] > 0.001) D[i * 4] = D[i * 4 + 1] = D[i * 4 + 2] = 255;
    }
    ctx.putImageData(I, 0, 0);
    var turn = ((o.turn || 0) % 4 + 4) % 4; if (!turn) return out;
    var T = turn % 2 ? canvas(h, w) : canvas(w, h), tx = T.getContext('2d'); tx.translate(T.width / 2, T.height / 2); tx.rotate(turn * Math.PI / 2); tx.drawImage(out, -w / 2, -h / 2); return T;
  }
  /* One-page PDF around a JPEG, no longer than an A4 page. */
  function pdf(cv) {
    return new Promise(function (ok, no) { cv.toBlob(function (b) { b ? b.arrayBuffer().then(ok, no) : no(new Error('jpeg')); }, 'image/jpeg', 0.82); }).then(function (jpg) {
      var k = Math.min(842 / Math.max(cv.width, cv.height), 595 / Math.min(cv.width, cv.height)), W = (cv.width * k).toFixed(2), H = (cv.height * k).toFixed(2), parts = [], at = 0, off = [];
      var put = function (x) { parts.push(x); at += x.byteLength || x.length; }, obj = function (s) { off.push(at); put(off.length + ' 0 obj\n' + s); };
      put('%PDF-1.4\n%\u0001\u0002\n'); obj('<</Type/Catalog/Pages 2 0 R>>\nendobj\n'); obj('<</Type/Pages/Kids[3 0 R]/Count 1>>\nendobj\n');
      obj('<</Type/Page/Parent 2 0 R/MediaBox[0 0 ' + W + ' ' + H + ']/Resources<</XObject<</I 5 0 R>>>>/Contents 4 0 R>>\nendobj\n');
      var s = 'q ' + W + ' 0 0 ' + H + ' 0 0 cm /I Do Q'; obj('<</Length ' + s.length + '>>stream\n' + s + '\nendstream\nendobj\n');
      obj('<</Type/XObject/Subtype/Image/Width ' + cv.width + '/Height ' + cv.height + '/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ' + jpg.byteLength + '>>stream\n'); put(jpg); put('\nendstream\nendobj\n');
      var x = at; put('xref\n0 6\n0000000000 65535 f \n' + off.map(function (o) { return ('000000000' + o).slice(-10) + ' 00000 n \n'; }).join('') + 'trailer<</Size 6/Root 1 0 R>>\nstartxref\n' + x + '\n%%EOF\n');
      return new Blob(parts, { type: 'application/pdf' });
    });
  }
  return { find: find, render: render, pdf: pdf, order: order, WHOLE: WHOLE };
})();
