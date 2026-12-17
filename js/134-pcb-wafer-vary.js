// 🧬 대표 커넥터 3D 하나 → 핀 수가 다른 모델 자동 생성 (2026-12-17 사용자 요청 "대표 wafer 만 등록하면 알아서 핀 수가 다른 모델은 자동으로 생성되어야 하는 거 아닌가")
//   ① 모형에서 간격마다 되풀이되는 핀 줄을 찾고 ② 핀과 핀 사이를 잘라 한 칸씩 빼거나(줄이기) 되풀이해 넣는다(늘리기). 잘린 두 면의 단면이 같을 때만 — 다르면 만들지 않는다.
//   ③ 만든 것은 그 보드의 패드에 맞대 보고(js/131) 핀이 다 맞을 때만 등록한다. AI 없음. 등록은 js/124 한 길이라 📦 STEP·되돌리기도 그대로 된다.
//   같은 계열 = 품번에서 핀 수 자리만 다르고 간격·줄 수·방향이 같은 것. `m3d.from` = 만든 근거(대표 파일·핀 수). 사람이 풀었거나 되돌리면 `novary` 를 남겨 다시 만들지 않는다. 끄기 gantt_pcb_vary_off=1
(function () {
    'use strict';
    var P = window.PCB_VARY = window.PCB_VARY || {
        tol: 0.03,                                  // 되풀이·단면이 같다고 보는 오차(mm)
        minVerts: 8,                                // 핀 하나의 점이 이보다 적으면 핀 줄로 안 본다
        cut: [0.5, 0.42, 0.58, 0.35, 0.65],         // 핀 사이 어디를 자를까(간격의 몇 배)
        pitches: [0.5, 0.8, 1, 1.25, 1.5, 2, 2.5, 2.54, 3, 3.5, 3.96, 4.2, 5, 5.08],   // BOM 에 간격이 없을 때
        flip: 0.003,                                // 계열 대표(FAM:)는 이 풋프린트로 맞춘 적이 없다 — 반대쪽이 외형에 이만큼이라도 더 맞으면 그쪽으로
        spare: 0.06,                                // 신호 핀이 다 맞으면 고정 패드는 이 비율까지 달라도 된다(다른 회사의 호환 커넥터 모형을 올린 것)
        maxPins: 100, kinds: { wafer: 1, hdr: 1, ffc: 1 }
    };
    var _t = function (ko, en) { return window._currentLang === 'en' ? en : ko; };
    var norm = function (s) { return String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); };
    // 품번 비교용 — 연호 FFC 의 무할로겐 표시 H(05002HR-H30J05 = 05002HR-30J05)와 끝의 도금 표시 (G) 는 같은 모양
    var pnOf = function (s) { return norm(String(s || '').replace(/\([^)]*\)\s*$/, '')).replace(/(\d{5}H[RS])H(?=\d\d)/, '$1'); };
    var off = function () { try { return localStorage.getItem('gantt_pcb_vary_off') === '1'; } catch (e) { return false; } };
    var sub = function (p, q) { return [p[0] - q[0], p[1] - q[1], p[2] - q[2]]; }, cross = function (x, y) { return [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]]; }, dot = function (x, y) { return x[0] * y[0] + x[1] * y[1] + x[2] * y[2]; }, len3 = function (v) { return Math.hypot(v[0], v[1], v[2]); };
    var lerp = function (p, q, t) { return [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t]; };

    // ── 핀 줄 찾기 → { a: 축, p: 간격, k: 핀 수(한 줄), x0: 첫 핀 가운데 } | null ──
    var points = function (model) {
        var seen = {}, out = [];
        model.meshes.forEach(function (m) { for (var i = 0; i < m.pos.length; i += 3) { var v = [m.pos[i], m.pos[i + 1], m.pos[i + 2]], k = v.map(function (x) { return Math.round(x * 500); }).join(); if (!seen[k]) { seen[k] = 1; out.push(v); } } });
        return out;
    };
    var finder = function (V) {   // 그 자리(±tol)에 점이 있나
        var c = 0.1, G = {}; V.forEach(function (v, i) { var k = Math.floor(v[0] / c) + ',' + Math.floor(v[1] / c) + ',' + Math.floor(v[2] / c); (G[k] = G[k] || []).push(i); });
        return function (x, y, z) {
            var t = P.tol, a = [x, y, z].map(function (q) { return [Math.floor((q - t) / c), Math.floor((q + t) / c)]; });
            for (var i = a[0][0]; i <= a[0][1]; i++) for (var j = a[1][0]; j <= a[1][1]; j++) for (var k = a[2][0]; k <= a[2][1]; k++) {
                var g = G[i + ',' + j + ',' + k]; if (!g) continue;
                for (var n = 0; n < g.length; n++) { var v = V[g[n]]; if (Math.abs(v[0] - x) < t && Math.abs(v[1] - y) < t && Math.abs(v[2] - z) < t) return true; }
            }
            return false;
        };
    };
    var columns = window._pcbPinColumns = function (model, pitch) {
        var V = points(model), best = null; if (V.length > 60000) return null; var at = finder(V);
        (pitch ? [pitch] : P.pitches).forEach(function (p) {
            for (var a = 0; a < 3; a++) {
                var by = {}, go = function (v, n) { var q = v.slice(); q[a] += p * n; return at(q[0], q[1], q[2]); };
                V.forEach(function (v) { if (go(v, -1)) return; var n = 1; while (n < P.maxPins + 2 && go(v, n)) n++; if (n > 1) (by[n] = by[n] || []).push(v[a]); });
                Object.keys(by).forEach(function (n) {
                    n = +n; var x = by[n]; if (x.length < P.minVerts) return;
                    var lo = Math.min.apply(null, x), hi = Math.max.apply(null, x), s = x.length * n; if (hi - lo > p * 1.02) return;
                    if (!best || s > best.s) best = { s: s, a: a, p: p, k: n, x0: (lo + hi) / 2 };
                });
            }
        });
        return best;
    };

    // ── 자르기 ── 삼각형 { v:[점×3], n:[법선×3]|null, m: mesh 번호, s: 덩어리 번호, i: 어느 조각 }
    var tris = function (model) {
        var out = []; model.meshes.forEach(function (m, j) {
            var g = function (A, i) { return [A[i * 3], A[i * 3 + 1], A[i * 3 + 2]]; };
            for (var i = 0; i < m.idx.length; i += 3) { var t = [m.idx[i], m.idx[i + 1], m.idx[i + 2]]; out.push({ v: t.map(function (q) { return g(m.pos, q); }), n: m.nrm ? t.map(function (q) { return g(m.nrm, q); }) : null, m: j, s: m.sid == null ? j : m.sid }); }
        });
        return out;
    };
    var half = function (T, a, c, up) {   // 면 한쪽만 남긴다
        var out = []; T.forEach(function (t) {
            var d = t.v.map(function (v) { var x = (v[a] - c) * (up ? 1 : -1); return Math.abs(x) < 1e-6 ? 0 : x; }), hi = Math.max(d[0], d[1], d[2]), lo = Math.min(d[0], d[1], d[2]);
            if (hi <= 0) return; if (lo >= 0) { out.push(t); return; }
            var v = [], n = [];
            for (var i = 0; i < 3; i++) {
                var j = (i + 1) % 3; if (d[i] >= 0) { v.push(t.v[i]); if (t.n) n.push(t.n[i]); }
                if ((d[i] > 0 && d[j] < 0) || (d[i] < 0 && d[j] > 0)) { var f = d[i] / (d[i] - d[j]), x = lerp(t.v[i], t.v[j], f); x[a] = c; v.push(x); if (t.n) n.push(lerp(t.n[i], t.n[j], f)); }
            }
            for (i = 1; i < v.length - 1; i++) out.push({ v: [v[0], v[i], v[i + 1]], n: t.n ? [n[0], n[i], n[i + 1]] : null, m: t.m, s: t.s });
        });
        return out;
    };
    var move = function (T, a, d, tag) { return T.map(function (t) { return { v: t.v.map(function (v) { var q = v.slice(); q[a] += d; return q; }), n: t.n, m: t.m, s: t.s, i: tag }; }); };
    var section = function (T, a, c) {   // 단면 선분 — 축을 뺀 두 좌표
        var b = (a + 1) % 3, e = (a + 2) % 3, out = [];
        T.forEach(function (t) {
            var p = []; for (var i = 0; i < 3; i++) { var j = (i + 1) % 3, di = t.v[i][a] - c, dj = t.v[j][a] - c; if ((di >= 0) !== (dj >= 0)) { var x = lerp(t.v[i], t.v[j], di / (di - dj)); p.push([x[b], x[e]]); } }
            if (p.length === 2 && Math.hypot(p[0][0] - p[1][0], p[0][1] - p[1][1]) > 1e-6) out.push({ p: p[0], q: p[1], t: t });
        });
        return out;
    };
    var flat = function (T, a, c) { return T.some(function (t) { return t.v.every(function (v) { return Math.abs(v[a] - c) < 0.01; }); }); };   // 자르는 자리에 이미 면이 있다(두 토막이 맞닿은 곳)
    var same = function (A, B, tol) {
        var len = function (S) { return S.reduce(function (s, x) { return s + Math.hypot(x.p[0] - x.q[0], x.p[1] - x.q[1]); }, 0); }, la = len(A), lb = len(B); if (!A.length || !B.length || Math.abs(la - lb) > Math.max(0.05, la * 0.01)) return false;
        var near = function (x, y, S) { return S.some(function (s) { var ux = s.q[0] - s.p[0], uy = s.q[1] - s.p[1], t = Math.max(0, Math.min(1, ((x - s.p[0]) * ux + (y - s.p[1]) * uy) / (ux * ux + uy * uy))); return Math.hypot(s.p[0] + ux * t - x, s.p[1] + uy * t - y) < (tol || P.tol); }); };
        var all = function (S, R) { return S.every(function (s) { return [0, 0.5, 1].every(function (f) { return near(s.p[0] + (s.q[0] - s.p[0]) * f, s.p[1] + (s.q[1] - s.p[1]) * f, R); }); }); };
        return all(A, B) && all(B, A);
    };
    // 핀보다 넓은 간격으로 되풀이되는 것(접지 스프링·창) → [{ m: 핀 몇 칸마다, g: 몇 개, x0: 첫 자리 }…]. 핀 줄과 같은 가운데에 있는 것만
    var wide = function (model, C) {
        var V = points(model), at = finder(V), a = C.a, p = C.p, all = [], mid = C.x0 + (C.k - 1) * p / 2, go = function (v, d) { var q = v.slice(); q[a] += d; return at(q[0], q[1], q[2]); };
        var O = V.filter(function (v) { return !go(v, p) && !go(v, -p); }); if (O.length < P.minVerts * 3 || O.length > 20000) return all; at = finder(O);
        for (var m = 2; m <= C.k / 2; m++) {
            var by = {}; O.forEach(function (v) { if (go(v, -m * p)) return; var n = 1; while (n < C.k && go(v, n * m * p)) n++; if (n > 2 && Math.abs(v[a] + (n - 1) * m * p / 2 - mid) < p * 2) (by[n] = by[n] || []).push(v[a]); });
            Object.keys(by).forEach(function (n) { var x = by[n]; n = +n; if (x.length < P.minVerts) return; var lo = Math.min.apply(null, x), hi = Math.max.apply(null, x), s = x.length * n; if ((n - 1) * m > C.k + 1 || hi - lo > m * p) return; all.push({ s: s, m: m, g: n, x0: (lo + hi) / 2 }); });
        }
        return all.sort(function (x, y) { return y.s - x.s; });
    };
    // 넓은 간격마다 똑같이 늘리거나 줄이는 방법들(많이 되풀이되는 것부터) — 41핀의 스프링 6개(4mm 간격) → 51핀도 6개(5mm 간격)
    var spread = function (model, C, n) {
        var d = n - C.k; if (!d || n < 2 || n > P.maxPins) return []; return wide(model, C).filter(function (W) { return !(d % (W.g - 1)); }).sort(function (x, y) { return y.g - x.g || y.s - x.s; }).slice(0, 4).map(function (W) { return function () { return spreadBy(model, C, d, W); }; });
    };
    var spreadBy = function (model, C, d, W) {
        var T = tris(model), a = C.a, p = C.p, per = d / (W.g - 1), w = Math.abs(per) * p, secs = {}, V = points(model), look = finder(V), sec = function (c) { var k = c.toFixed(4); return secs[k] || (secs[k] = flat(T, a, c) ? [] : section(T, a, c)); }; if (per < 0 && -per >= W.m - 1) return null;
        var odd = function (c0, c1) { var o = 0; V.forEach(function (v) { if (v[a] <= c0 || v[a] >= c1) return; var u = v.slice(), q = v.slice(); u[a] += p; q[a] -= p; if (!look(u[0], u[1], u[2]) && !look(q[0], q[1], q[2])) o++; }); return o; };
        var J = [], step = per < 0 ? w : p; for (var i = 0; i < W.g - 1; i++) {
            var A = W.x0 + i * W.m * p, B = A + W.m * p, L = [], pick = null;
            for (var j = 0; j < C.k; j++) P.cut.forEach(function (f) { var c = C.x0 + (j + f) * p; if (c > A && c + step < B) L.push([c, Math.abs(c + step / 2 - (A + B) / 2)]); });
            L.sort(function (x, y) { return x[1] - y[1]; }).some(function (x) { if (!same(sec(x[0]), sec(x[0] + step))) return false; var o = odd(x[0], x[0] + step) + (same(sec(x[0]), sec(x[0] + step), 0.0015) ? 0 : 1000); if (!pick || o < pick.o) pick = { c: x[0], o: o }; return !o; });
            if (!pick) return null; J.push(pick.c);
        }
        var out = [], cuts = [], sh = 0, lo = null; J.concat([null]).forEach(function (c, i) {
            var t = lo === null ? T : half(T, a, lo, true); if (c !== null) t = half(t, a, c, false); out = out.concat(move(t, a, sh, 'W' + i)); if (c === null) return; cuts.push(c + sh);
            if (per < 0) { lo = c + w; sh -= w; return; }
            var slab = half(half(T, a, c, true), a, c + p, false); for (var q = 0; q < per; q++) { out = out.concat(move(slab, a, sh + q * p, 'S' + i + '_' + q)); cuts.push(c + sh + (q + 1) * p); } lo = c; sh += per * p;
        });
        return { tris: out, meshes: model.meshes, cuts: cuts, a: a, how: 'spread' };
    };
    /** 대표 모형(핀 줄 C) → 한 줄 n 핀짜리. 만들 수 없으면 null. 반환 { tris, meshes, cuts:[이어 붙인 자리], a, how } */
    var vary = function (model, C, n) {
        var T = tris(model), a = C.a, p = C.p, k = C.k, d = n - k, at = function (j, f) { return C.x0 + (j + f) * p; }, secs = {}, best = null, L = [], i, j, f, out; if (!d || n < 2 || n > P.maxPins) return null;
        var sec = function (c) { var key = c.toFixed(4); return secs[key] || (secs[key] = flat(T, a, c) ? [] : section(T, a, c)); };
        // 핀이 따로 된 덩어리인가 — 핀 줄의 자리마다 같은 수의 덩어리
        var box = {}; T.forEach(function (t) { var b = box[t.s] = box[t.s] || [1e9, -1e9]; t.v.forEach(function (v) { b[0] = Math.min(b[0], v[a]); b[1] = Math.max(b[1], v[a]); }); });
        var pin = function (q) { var x = C.x0 + q * p; return Object.keys(box).filter(function (s) { return box[s][1] - box[s][0] < p * 0.95 && Math.abs((box[s][0] + box[s][1]) / 2 - x) < p * 0.45; }); }, jm = Math.max(0, Math.floor(k / 2) - 1), mine = pin(jm), sep = mine.length > 0; for (i = 0; i < k; i++) if (pin(i).length !== mine.length) sep = false;
        // 되풀이되지 않는 점의 수 — 늘릴 칸에 한 번뿐인 모양(가운데 이음매·홈)이 있으면 그 칸은 피한다
        var V = d > 0 ? points(model) : null, look = V && finder(V), odd = function (c0, c1) {
            var n0 = 0; V.forEach(function (v) { if (v[a] <= c0 || v[a] >= c1) return; var u = v.slice(), w = v.slice(); u[a] += p; w[a] -= p; if (!look(u[0], u[1], u[2]) && !look(w[0], w[1], w[2])) n0++; }); return n0;
        };
        var step = d < 0 ? -d : 1; for (f = 0; f < P.cut.length; f++) for (j = 0; j + step <= k - 2; j++) L.push([j, P.cut[f], Math.abs(j * 2 + step - (k - 2)) + f * 0.1]);
        L.sort(function (x, y) { return x[2] - y[2]; }).some(function (x) { var c0 = at(x[0], x[1]), c1 = at(x[0] + step, x[1]); if (!same(sec(c0), sec(c1))) return false; var o = d > 0 ? odd(c0, c1) : 0; if (!best || o < best.o) best = { c0: c0, c1: c1, o: o }; return !o; });
        if (best && (!best.o || !sep)) {
            var cuts = [best.c0]; out = move(half(T, a, best.c0, false), a, 0, 'L');
            if (d < 0) out = out.concat(move(half(T, a, best.c1, true), a, best.c0 - best.c1, 'R'));
            else { var slab = half(half(T, a, best.c0, true), a, best.c1, false); for (i = 0; i <= d; i++) { out = out.concat(move(slab, a, i * p, 'S' + i)); cuts.push(best.c0 + (i + 1) * p); } out = out.concat(move(half(T, a, best.c1, true), a, d * p, 'R')); }
            return { tris: out, meshes: model.meshes, cuts: cuts, a: a, how: d < 0 ? 'cut' : 'repeat' };
        }
        // 두 핀짜리 — 되풀이할 칸이 없으니 핀의 안쪽 절반을 거울처럼 접어 가운데 칸을 만든다(핀 하나의 양옆은 대칭)
        if (d > 0 && k === 2 && !flat(T, a, at(0, 0.5))) {
            var c2 = at(0, 0.5), px = at(1, 0), H = half(half(T, a, c2, true), a, px, false), cs = [c2], M = H.map(function (t) { var fl = function (v, w) { var q = v.slice(); q[a] = w - q[a]; return q; }; return { v: [t.v[0], t.v[2], t.v[1]].map(function (v) { return fl(v, 2 * px); }), n: t.n ? [t.n[0], t.n[2], t.n[1]].map(function (v) { return fl(v, 0); }) : null, m: t.m, s: t.s }; }), cellT = H.concat(M);
            out = move(half(T, a, c2, false), a, 0, 'L'); for (i = 0; i < d; i++) { out = out.concat(move(cellT, a, i * p, 'S' + i)); cs.push(c2 + (i + 0.5) * p, c2 + (i + 1) * p); }
            return { tris: out.concat(move(half(T, a, c2, true), a, d * p, 'R')), meshes: model.meshes, cuts: cs, a: a, how: 'mirror' };
        }
        if (d < 0 || !sep) return null;
        // 되풀이할 칸이 없다(두 핀짜리 등) — 몸체는 그 단면 그대로 늘이고 핀만 복사한다
        var b = (a + 1) % 3, e = (a + 2) % 3, P3 = function (q, x) { var r = [0, 0, 0]; r[a] = x; r[b] = q[0]; r[e] = q[1]; return r; };
        for (f = 0; f < P.cut.length; f++) {
            var c = at(jm, P.cut[f]), S = sec(c); if (!S.length || S.some(function (x) { return mine.indexOf(String(x.t.s)) >= 0; })) continue;
            out = move(half(T, a, c, false), a, 0, 'L').concat(move(half(T, a, c, true), a, d * p, 'R'));
            S.forEach(function (s) {
                var A = P3(s.p, c), B = P3(s.q, c), A2 = P3(s.p, c + d * p), B2 = P3(s.q, c + d * p), N0 = cross(sub(s.t.v[1], s.t.v[0]), sub(s.t.v[2], s.t.v[0])), q = cross(sub(B, A), sub(B2, A)), g = dot(N0, q) < 0 ? -1 : 1, l = len3(q) || 1, N = q.map(function (v) { return v / l * g; });
                (g < 0 ? [[A, B2, B], [A, A2, B2]] : [[A, B, B2], [A, B2, A2]]).forEach(function (v) { out.push({ v: v, n: s.t.n ? [N, N, N] : null, m: s.t.m, s: s.t.s, i: 'S' }); });
            });
            var one = T.filter(function (t) { return mine.indexOf(String(t.s)) >= 0; }); for (i = 1; i <= d; i++) out = out.concat(move(one, a, i * p, 'P' + i));
            return { tris: out, meshes: model.meshes, cuts: [c, c + d * p], a: a, how: 'stretch' };
        }
        return null;
    };
    var toModel = function (r) {
        return { meshes: r.meshes.map(function (m, j) {
            var T = r.tris.filter(function (t) { return t.m === j; }), pos = new Float32Array(T.length * 9), nrm = m.nrm ? new Float32Array(T.length * 9) : null, idx = new Uint32Array(T.length * 3);
            T.forEach(function (t, i) { for (var q = 0; q < 3; q++) { idx[i * 3 + q] = i * 3 + q; for (var c = 0; c < 3; c++) { pos[i * 9 + q * 3 + c] = t.v[q][c]; if (nrm) nrm[i * 9 + q * 3 + c] = t.n[q][c]; } } });
            return { name: m.name, color: m.color, pos: pos, nrm: nrm, idx: idx, sid: m.sid };
        }).filter(function (m) { return m.idx.length; }) };
    };

    // ── STEP 쓰기 — 같은 평면의 삼각형은 한 면으로 합쳐 입체(MANIFOLD_SOLID_BREP)로. 다 닫히지 않은 덩어리는 면 묶음으로 ──
    window._pcbVaryStep = function (title, r) {   // 같은 점으로 볼 거리는 모형마다 다르다 — 다 닫히는 것을 쓴다
        var best = null; (r.tris.length > 20000 ? [0.002, 0.001] : [0.002, 0.005, 0.0035, 0.001]).some(function (c) { var x = writeStep(title, r, c); if (!best || x.open < best.open) best = x; return !x.open; }); return best;
    };
    var writeStep = function (title, r, cell) {
        var a = r.a, G = new Map(), K = function (x, y, z) { return (x * 200000 + y) * 200000 + z; }, V = [], vid = function (v) {
            var q = v.map(function (x) { return Math.round(x / cell); });
            for (var i = -1; i <= 1; i++) for (var j = -1; j <= 1; j++) for (var k = -1; k <= 1; k++) { var g = G.get(K(q[0] + i, q[1] + j, q[2] + k)); if (g !== undefined && len3(sub(V[g], v)) < cell) return g; }
            G.set(K(q[0], q[1], q[2]), V.length); V.push(v.slice()); return V.length - 1;
        };
        // 잘라 이어 붙인 덩어리들은 한 몸, 나머지는 원래 덩어리마다
        var onC = {}; r.tris.forEach(function (t) { if (t.v.some(function (v) { return r.cuts.some(function (c) { return Math.abs(v[a] - c) < 1e-4; }); })) onC[t.s + '|' + t.i] = 1; });
        var groups = {}; r.tris.forEach(function (t) { var g = onC[t.s + '|' + t.i] ? 'body' : t.s + '|' + t.i, v = t.v.map(vid); if (v[0] !== v[1] && v[1] !== v[2] && v[0] !== v[2]) (groups[g] = groups[g] || []).push({ v: v, m: t.m }); });
        var seam = r.cuts.map(function (c) { var o = {}; V.forEach(function (v, i) { if (Math.abs(v[a] - c) < cell) o[i] = 1; }); return o; });
        var out = [], id = 0, put = function (s) { out.push('#' + (++id) + '=' + s + ';'); return '#' + id; }, F = function (p) { return p.map(function (v) { return (Math.abs(v) < 1e-9 ? 0 : v).toFixed(6).replace(/0+$/, ''); }).join(','); }, nm = String(title).replace(/[^\x20-\x7e]/g, '').replace(/'/g, '') || 'PART';
        var pt = {}, vt = {}, dr = {}, cp = function (i) { return pt[i] || (pt[i] = put("CARTESIAN_POINT('',(" + F(V[i]) + '))')); }, vp = function (i) { return vt[i] || (vt[i] = put("VERTEX_POINT(''," + cp(i) + ')')); }, dir = function (d) { var l = len3(d) || 1, k = F(d.map(function (x) { return x / l; })); return dr[k] || (dr[k] = put("DIRECTION('',(" + k + '))')); };
        var solids = [], opens = [], styles = [];
        Object.keys(groups).forEach(function (g) {
            var T = groups[g].map(function (t) {   // 이어 붙인 자리의 변에 맞은편 점을 넣어 서로 맞물리게
                var v = []; for (var i = 0; i < 3; i++) {
                    var p = t.v[i], q = t.v[(i + 1) % 3]; v.push(p);
                    seam.forEach(function (o) {
                        if (!o[p] || !o[q]) return; var u = sub(V[q], V[p]), l = dot(u, u);
                        Object.keys(o).map(function (x) { var w = sub(V[x], V[p]), s = dot(w, u) / l; return [+x, s, len3(sub(w, [u[0] * s, u[1] * s, u[2] * s]))]; }).filter(function (x) { return x[0] !== p && x[0] !== q && x[1] > 0 && x[1] < 1 && x[2] < cell; }).sort(function (x, y) { return x[1] - y[1]; }).forEach(function (x) { v.push(x[0]); });
                    });
                }
                var n = cross(sub(V[t.v[1]], V[t.v[0]]), sub(V[t.v[2]], V[t.v[0]])), A = len3(n) || 1e-12; return { v: v, m: t.m, n: n.map(function (x) { return x / A; }), A: A, f: -1 };
            });
            var E = {}; T.forEach(function (t, i) { t.v.forEach(function (p, j) { var k = p + '_' + t.v[(j + 1) % t.v.length]; (E[k] = E[k] || []).push(i); }); });
            var mate = function (p, q) { return E[q + '_' + p] || []; }, faces = [];
            T.map(function (t, i) { return i; }).sort(function (x, y) { return T[y].A - T[x].A; }).forEach(function (s) {
                if (T[s].f >= 0) return; var fi = faces.length, n = T[s].n, o = V[T[s].v[0]], L = [], st = [s]; T[s].f = fi;
                while (st.length) {
                    var i = st.pop(); L.push(i);
                    T[i].v.forEach(function (p, j) { mate(p, T[i].v[(j + 1) % T[i].v.length]).forEach(function (u) { var t = T[u]; if (t.f >= 0 || t.m !== T[s].m || (t.A > 1e-5 && dot(t.n, n) < 0.9999) || !t.v.every(function (w) { return Math.abs(dot(sub(V[w], o), n)) < cell; })) return; t.f = fi; st.push(u); }); });
                }
                faces.push({ L: L, n: n, m: T[s].m });
            });
            var bad = {}, up = faces.map(function (_, i) { return i; }), root = function (x) { while (up[x] !== x) x = up[x] = up[up[x]]; return x; };
            faces.forEach(function (f, fi) {
                var edge = {}; f.L.forEach(function (i) { T[i].v.forEach(function (p, j) { var q = T[i].v[(j + 1) % T[i].v.length], k = p + '_' + q, o = q + '_' + p; if (edge[o]) { if (!--edge[o]) delete edge[o]; } else edge[k] = (edge[k] || 0) + 1; }); });
                var nx = {}; Object.keys(edge).forEach(function (k) { var x = k.split('_').map(Number), c = mate(x[0], x[1]); (nx[x[0]] = nx[x[0]] || []).push(x[1]); if (!c.length) bad[fi] = 1; c.forEach(function (u) { up[root(T[u].f)] = root(fi); }); });
                f.loops = []; Object.keys(nx).forEach(function (s) {
                    s = +s; while (nx[s].length) {
                        var L = [s], p = s, q = nx[s].pop(), guard = 0;
                        while (q !== s && guard++ < 1e5) {
                            L.push(q); var c = nx[q]; if (!c || !c.length) { bad[fi] = 1; break; } var pick = 0;
                            if (c.length > 1) { var d0 = sub(V[q], V[p]), lo = 1e9; c.forEach(function (w, i) { var d1 = sub(V[w], V[q]), ang = Math.atan2(dot(cross(d0, d1), f.n), dot(d0, d1)); if (ang < lo) { lo = ang; pick = i; } }); }
                            p = q; q = c.splice(pick, 1)[0];
                        }
                        if (L.length > 2) f.loops.push(L);
                    }
                });
                f.loops = f.loops.map(function (L) { var N = [0, 0, 0]; for (var i = 1; i < L.length - 1; i++) { var c = cross(sub(V[L[i]], V[L[0]]), sub(V[L[i + 1]], V[L[0]])); N = [N[0] + c[0], N[1] + c[1], N[2] + c[2]]; } return { L: L, A: dot(N, f.n) }; }).sort(function (x, y) { return y.A - x.A; });
            });
            var shells = {}, open = {}, ec = {}; faces.forEach(function (f, i) { var k = root(i); if (f.loops.length) (shells[k] = shells[k] || []).push(f); if (bad[i]) open[k] = 1; });
            var oe = function (p, q) { var x = Math.min(p, q), y = Math.max(p, q), k = x + '_' + y; if (!ec[k]) ec[k] = put("EDGE_CURVE(''," + vp(x) + ',' + vp(y) + ',' + put("LINE(''," + cp(x) + ',' + put("VECTOR(''," + dir(sub(V[y], V[x])) + ',1.)') + ')') + ',.T.)'); return put("ORIENTED_EDGE('',*,*," + ec[k] + ',' + (p < q ? '.T.' : '.F.') + ')'); };
            Object.keys(shells).forEach(function (k) {
                var ids = shells[k].map(function (f) {
                    var o = f.loops[0].L, pl = put("PLANE(''," + put("AXIS2_PLACEMENT_3D(''," + cp(o[0]) + ',' + dir(f.n) + ',' + dir(sub(V[o[1]], V[o[0]])) + ')') + ')');
                    var af = put("ADVANCED_FACE('',(" + f.loops.map(function (L, i) { return put((i ? 'FACE_BOUND' : 'FACE_OUTER_BOUND') + "(''," + put("EDGE_LOOP('',(" + L.L.map(function (p, j) { return oe(p, L.L[(j + 1) % L.L.length]); }).join(',') + '))') + ',.T.)'); }).join(',') + '),' + pl + ',.T.)');
                    styles.push([af, r.meshes[f.m].color]); return af;
                });
                if (open[k]) opens.push(put("OPEN_SHELL('',(" + ids.join(',') + '))')); else solids.push(put("MANIFOLD_SOLID_BREP(''," + put("CLOSED_SHELL('',(" + ids.join(',') + '))') + ')'));
            });
        });
        var app = put("APPLICATION_CONTEXT('core data for automotive mechanical design processes')"); put("APPLICATION_PROTOCOL_DEFINITION('international standard','automotive_design',2000," + app + ')');
        var pr = put("PRODUCT('" + nm + "','" + nm + "','',(" + put("PRODUCT_CONTEXT(''," + app + ",'mechanical')") + '))'); put("PRODUCT_RELATED_PRODUCT_CATEGORY('part',$,(" + pr + '))');
        var pds = put("PRODUCT_DEFINITION_SHAPE('',''," + put("PRODUCT_DEFINITION('design',''," + put("PRODUCT_DEFINITION_FORMATION('',''," + pr + ')') + ',' + put("PRODUCT_DEFINITION_CONTEXT('part definition'," + app + ",'design')") + ')') + ')');
        var ul = put('(LENGTH_UNIT()NAMED_UNIT(*)SI_UNIT(.MILLI.,.METRE.))'), ua = put('(NAMED_UNIT(*)PLANE_ANGLE_UNIT()SI_UNIT($,.RADIAN.))'), us = put('(NAMED_UNIT(*)SI_UNIT($,.STERADIAN.)SOLID_ANGLE_UNIT())');
        var ctx = put('(GEOMETRIC_REPRESENTATION_CONTEXT(3)GLOBAL_UNCERTAINTY_ASSIGNED_CONTEXT((' + put("UNCERTAINTY_MEASURE_WITH_UNIT(LENGTH_MEASURE(1.E-03)," + ul + ",'distance_accuracy_value','')") + '))GLOBAL_UNIT_ASSIGNED_CONTEXT((' + ul + ',' + ua + ',' + us + "))REPRESENTATION_CONTEXT('',''))");
        // 📦 보드 STEP 합치기(js/124)가 형상의 기준 축을 여기에 끼워 넣으므로 입체와 같은 표현 하나로 쓴다
        var items = solids.concat(opens.length ? [put("SHELL_BASED_SURFACE_MODEL('',(" + opens.join(',') + '))')] : []);
        var ax = put("AXIS2_PLACEMENT_3D(''," + put("CARTESIAN_POINT('',(0.,0.,0.))") + ',' + dir([0, 0, 1]) + ',' + dir([1, 0, 0]) + ')'), rep = put((opens.length ? solids.length ? 'SHAPE_REPRESENTATION' : 'MANIFOLD_SURFACE_SHAPE_REPRESENTATION' : 'ADVANCED_BREP_SHAPE_REPRESENTATION') + "('" + nm + "',(" + [ax].concat(items).join(',') + '),' + ctx + ')');
        put('SHAPE_DEFINITION_REPRESENTATION(' + pds + ',' + rep + ')');
        var psa = {}, st = styles.filter(function (s) { return s[1]; }).map(function (s) { var k = s[1].map(function (v) { return v.toFixed(4); }).join(); if (!psa[k]) psa[k] = put('PRESENTATION_STYLE_ASSIGNMENT((' + put('SURFACE_STYLE_USAGE(.BOTH.,' + put("SURFACE_SIDE_STYLE('',(" + put('SURFACE_STYLE_FILL_AREA(' + put("FILL_AREA_STYLE('',(" + put("FILL_AREA_STYLE_COLOUR(''," + put("COLOUR_RGB(''," + k + ')') + ')') + '))') + ')') + '))') + ')') + '))'); return put("STYLED_ITEM('',(" + psa[k] + '),' + s[0] + ')'); });
        if (st.length) put("MECHANICAL_DESIGN_GEOMETRIC_PRESENTATION_REPRESENTATION('',(" + st.join(',') + '),' + ctx + ')');
        return { solids: solids.length, open: opens.length, text: "ISO-10303-21;\nHEADER;\nFILE_DESCRIPTION((''),'2;1');\nFILE_NAME('" + nm + ".stp','" + new Date().toISOString().slice(0, 19) + "',(''),(''),'','KORTEK PM','');\nFILE_SCHEMA(('AUTOMOTIVE_DESIGN { 1 0 10303 214 1 1 1 1 }'));\nENDSEC;\nDATA;\n" + out.join('\n') + '\nENDSEC;\nEND-ISO-10303-21;\n' };
    };
    /** 대표 모형 → 핀 수가 다른 모형. o = { pins, rows, pitch, have: 대표의 핀 수(알면), accept(모형) → 보드에 맞나(없으면 첫 번째) } → { model, from, how, step(title) } | null */
    window._pcbVaryModel = function (model, o) {
        var rows = o.rows || 1; if (o.pins % rows || (o.have && o.have % rows)) return null;
        var C = columns(model, o.pitch); if (!C || C.k * rows === o.pins || (o.have && C.k * rows !== o.have)) return null;   // 파일 이름·BOM 의 핀 수와 모형의 핀 수가 다르면 믿지 않는다
        var n = o.pins / rows, res = null, way = spread(model, C, n), one = function () { return vary(model, C, n); }; way = o.accept ? way.concat([one]) : [one].concat(way);   // 보드가 없으면 한 곳에서, 있으면 고르게부터 대 본다
        way.some(function (f) { var r = f(); if (!r) return false; var md = toModel(r), x = { model: md, from: C.k * rows, how: r.how, step: function (t) { return window._pcbVaryStep(t, r); } }; if (o.accept && !o.accept(md)) return false; res = x; return true; });
        return res;
    };

    // ── 같은 계열 ──
    var specOf = function (desc) { var s = desc && window._pcbConnSpec ? window._pcbConnSpec({}, { desc: desc }) : null; return s && s.src === 'bom' && P.kinds[s.kind] && s.pn && s.pins >= 2 ? s : null; };
    var pad = function (n, w) { n = String(n); while (n.length < w) n = '0' + n; return n; };
    // 품번에서 핀 수 자리를 # 로 — 20037WR-10A00 → 20037WR#A00 · 5023520500 → 502352#00 · S5B-PH-K → S#BPHK. 후보가 여럿일 수 있다
    var forms = function (S) {
        var a = pnOf(S.pn), o = {}, put = function (i, w) { if (a.length - w >= 5) o[a.slice(0, i) + '#' + a.slice(i + w)] = [a.slice(0, i), a.slice(i + w)]; };
        [2, 3].forEach(function (w) { var x = pad(S.pins, w); if (x.length === w) for (var i = 1; i + w <= a.length; i++) if (a.substr(i, w) === x) put(i, w); });
        if (S.pins < 10) a.replace(/\d+/g, function (x, i) { if (i && x === String(S.pins)) put(i, 1); return x; });
        return o;
    };
    window._pcbSameFamily = function (A, B, same) {   // same = 핀 수가 같아도 된다(계열 대표로만 올려 둔 것)
        if (!A || !B || (!same && A.pins === B.pins) || A.rows !== B.rows || A.right !== B.right || (A.male !== B.male && A.kind !== 'ffc') || A.kind !== B.kind || Math.abs(A.pitch - B.pitch) > 0.001) return false;
        var b = forms(B); return Object.keys(forms(A)).some(function (k) { return b[k]; });
    };
    // 파일 이름이 그 품번의 다른 핀 수인가 → 파일의 핀 수 | 0  (User Library-20037WR_10.STEP ↔ 20037WR-04A00 → 10). 앞부분이 짧은 품번은 뒤까지 맞아야 한다
    window._pcbFamilyFile = function (name, S) {
        if (!S) return 0; var N = pnOf(String(name).replace(/\.[^.]+$/, '')), f = forms(S), hit = 0;
        Object.keys(f).forEach(function (k) { var m = new RegExp(f[k][0] + (f[k][0].length >= 5 ? '(\\d\\d)' : '(\\d{1,2})' + f[k][1])).exec(N); if (!hit && m && +m[1] >= 2 && +m[1] <= P.maxPins && +m[1] !== S.pins) hit = +m[1]; });
        return hit;
    };
    window._pcbVarySpec = function (row) { return row && row.p ? specOf(row.p.desc) : null; };
    // 이 줄에 올린 파일이 핀 수가 다른 대표인가 — 이름으로, 이름에 없으면 모형의 핀을 센다. 반환 = 파일의 핀 수 | 0
    window._pcbVaryCount = function (row, model, name) {
        var S = window._pcbVarySpec(row), n = S && window._pcbFamilyFile(name, S); if (!S || n) return n || 0;
        var C = columns(model, S.pitch); return C && C.k * S.rows !== S.pins ? C.k * S.rows : 0;
    };
    var key24 = function (q) { return String(window._pcbM3dRot(q).map(function (r) { return r.map(function (v) { return v + 0 || 0; }); })); };
    // 안 맞은 패드가 고정 패드 몇 개뿐인가 — 핀 간격으로 늘어선 패드는 하나도 빠지면 안 된다
    var signal = function (r, S) {
        if (!r.miss || !r.n || r.miss.length > r.n * P.spare) return false; var w = r.pads || [];
        return !r.miss.some(function (p) { return w.some(function (q) { return q !== p && Math.abs(Math.hypot(q[0] - p[0], q[1] - p[1]) - S.pitch) < 0.03; }); });
    };
    /** 이 줄에 맞는 핀 수로 바꿔 본다 — 패드에 핀이 다 맞을 때만. like = 대표를 등록한 방향 → { model, pose, buf, from } | null */
    var fitRow = window._pcbVaryFor = function (m, row, model, have, like, raw, fam) {   // raw = 대표 원본 바이트 — 그 핀 수가 바로 이 부품이면 원본 그대로
        var S = specOf(row.p.desc); if (!S || off() || !window._pcbM3dAuto) return null;
        var r = null, good = function (x) { return !!x && (x.hit >= 1 || signal(x, S)); }, fits = function (md) { r = window._pcbM3dAuto(m, row, md); return good(r); };
        var v = raw && have === S.pins ? (fits(model) ? { model: model, from: have } : null) : window._pcbVaryModel(model, { pins: S.pins, rows: S.rows, pitch: S.pitch, have: have, accept: fits }); if (!v) return null;
        if (!r.sure && like) { var b = (r.alts || []).filter(function (x) { return key24(x.q) === key24(like); })[0]; if (b && fam && b.e - r.alts[0].e > P.flip) b = r.alts[0]; if (b) r = { q: b.q, off: b.off, sure: true, hit: r.hit, alts: r.alts }; }   // 앞뒤가 똑같이 맞으면 대표와 같은 쪽
        if (!v.step) return { model: model, pose: r, buf: raw.slice(0), from: have };
        var s = v.step(S.pn); return { model: v.model, pose: r, buf: new TextEncoder().encode(s.text).buffer, from: v.from, solids: s.solids, open: s.open };
    };
    window._pcbVaryTitle = function (orig, pins) { return String(orig || '').replace(/ → \d+핀$/, '') + ' → ' + pins + '핀'; };

    /** 이 보드에서 아직 3D 가 없는 커넥터를 팀이 등록한 대표로 채운다 → { done:[[자재, 핀 수]…], miss:[자재…] } */
    var parsed = {}, missed = {}, busy = false;
    window._pcbVaryFill = async function (m, group) {
        var res = { done: [], miss: [] }; if (busy || off() || !window._pcbDimsRows || !window._pcbM3dSave) return res; busy = true;
        try {
            var items = await window._pcbDimsLoad() || {}, src = [];   // 자재코드가 아닌 'FAM:<품번>' 항목 = 보드 없이 올려 둔 계열 대표
            Object.keys(items).forEach(function (k) { var d = items[k].m3d, s = d && !d.sub && specOf(items[k].name); if (s && !/\.ig/i.test(d.file)) src.push({ key: k, d: d, s: s, file: d.from ? d.from.file : d.file, n: d.from ? d.from.n : s.pins }); });
            if (!src.length) return res;
            var rows = window._pcbDimsRows(m).filter(function (r) { return !r.ghost && /^\d{6}$/.test(r.key) && !(r.p.fix && (r.p.fix.m3d || r.p.fix.novary)); }), spot = JSON.stringify(m.board.bbox); group = group || {};
            for (var i = 0; i < rows.length; i++) {
                var row = rows[i], S = specOf(row.p.desc); if (!S) continue;
                var c = src.filter(function (x) { return window._pcbSameFamily(x.s, S, /^FAM:/.test(x.key)); }).sort(function (a, b) { return ((b.n === S.pins) - (a.n === S.pins)) || (!!a.d.from - !!b.d.from) || ((b.n > 2 * S.rows) - (a.n > 2 * S.rows)) || Math.abs(a.n - S.pins) - Math.abs(b.n - S.pins); })[0]; if (!c) continue;
                var tag = row.key + spot + c.file; if (missed[tag]) continue;   // 이 보드에서 이미 안 맞은 짝
                await new Promise(function (ok) { setTimeout(ok, 0); });
                try {
                    var md = parsed[c.file]; if (!md) { var f = await fetch(window._pcbM3dUrl(c.file)); if (!f.ok) throw new Error('HTTP ' + f.status); var bf = await f.arrayBuffer(); md = parsed[c.file] = await window._bp3dParse(bf.slice(0), false); md.raw = bf; }
                    var v = fitRow(m, row, md, c.n, c.d.q, md.raw, /^FAM:/.test(c.key)); if (!v || !v.pose.sure) { missed[tag] = 1; res.miss.push(row.key); continue; }
                    if (await window._pcbM3dSave(row, row.p, { model: v.model, buf: v.buf, orig: c.n === S.pins ? String(c.d.orig || '').replace(/ → \d+핀$/, '') : window._pcbVaryTitle(c.d.orig, S.pins), pose: v.pose, group: group, from: { file: c.file, n: c.n, key: c.key } })) res.done.push([row.key, S.pins]);
                } catch (e) { missed[tag] = 1; res.miss.push(row.key); if (window._issueLog) { try { window._issueLog({ kind: 'pcb-vary', msg: row.key + ' ' + ((e && e.message) || e) }); } catch (e2) { /* 무시 */ } } }
            }
        } finally { busy = false; }
        return res;
    };
    // 대표 원본을 NAS 에 남긴다 — 다른 보드·다음에 나올 핀 수는 이 파일에서 만든다. 반환 = m3d.from
    window._pcbVaryKeep = async function (orig, buf, n) {
        var nm = 'FAMILY_' + String(orig).replace(/ → \d+핀$/, '').replace(/\.[^.]+$/, '').replace(/[^\w\-가-힣]+/g, '_').slice(0, 60) + '_' + buf.byteLength + '.stp';   // 크기를 이름에 — 같은 파일은 한 번만, 다른 파일은 안 덮는다
        var u = await window._dsPut(window.PCB_M3D.folder, new File([buf], nm, { type: 'application/octet-stream' }), true); if (u && u.ok === false) throw new Error(u.error || 'NAS');
        return { file: nm, n: n };
    };
    // 3D 를 열 때·부품 하나를 등록한 뒤 — 그 사이 3D 를 닫았으면 화면은 안 건드린다
    window._pcbVaryRun = async function (m) {
        try { var r = await window._pcbVaryFill(m), s = window._bp3dState && window._bp3dState(); if (r.done.length) { if (s && s.mount === m) m.redo(); window._pcbVaryToast(r); } return r; }
        catch (e) { if (window._issueLog) { try { window._issueLog({ kind: 'pcb-vary', msg: String((e && e.message) || e) }); } catch (e2) { /* 무시 */ } } return null; }
    };
    var refit = window._pcbM3dRefit; if (refit) window._pcbM3dRefit = async function (m) { var r = await refit(m); if (r && r.done.length) m.redo(); await window._pcbVaryRun(m); return r; };   // js/115 가 등록된 3D 를 다 읽은 뒤 부른다
    window._pcbVaryToast = function (r) { if (r && r.done.length && window.showToast) window.showToast('🧬 ' + _t('대표 3D 로 핀 수가 다른 커넥터 ' + r.done.length + '종을 만들었습니다 — ' + r.done.slice(0, 6).map(function (x) { return x[0] + '(' + x[1] + '핀)'; }).join(', ') + (r.done.length > 6 ? ' …' : '') + ' · 되돌리기 Ctrl+Z', 'Generated ' + r.done.length + ' connector model(s) with other pin counts (Ctrl+Z to undo)'), 'success', 9000); };
})();
