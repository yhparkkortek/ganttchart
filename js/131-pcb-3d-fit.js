// 🧭 부품 3D 의 방향·자리 자동 맞춤 (2026-12-16 사용자 요청 "커넥터 방향과 자리도 자동으로 맞춰줘")
//   제조사마다 STEP 의 축·원점이 다르다. 모형을 여섯 방향으로 세워 **판에 닿는 쪽을 얇게 잘라** 핀·다리의 자리를 얻고,
//   이 보드의 패드와 맞대어 가장 잘 맞는 방향·자리를 고른다(AI 없음). 높이는 몸통 바닥(뚫는 핀) 또는 발바닥(표면 실장)을 판 면에.
//   앞뒤가 똑같이 맞는 것(핀 한 줄)은 도면 외형의 가운데로 가린다. 둘이 비슷하면 sure=false — 사람이 확인한다.
(function () {
    'use strict';
    var P = window.PCB_3D_FIT = window.PCB_3D_FIT || {
        body: 0.45,        // 전체 길이의 이만큼 넘는 단면 = 몸통
        longLeg: 2.4,      // 이보다 긴 다리는 양 끝도 본다(mm)
        flat: { max: 15, pads: 12, cell: 0.05, at: 0.05, body: [0.7, 0.55, 0.85], cover: 0.35, sure: 0.15 },   // 다리가 몸통 바닥과 한 덩어리인 작은 부품(U.FL) — 크기·패드 수 상한, 칸, 자르는 높이, 몸통으로 볼 네모(바닥 폭의 비율)
        chip: { max: 26, pads: 1300, out: [1, 0.25], ant: 0.7, again: 0.7, enough: 0.5, weak: 4, none: 0.3, fill: 0.12, base: 0.3, touch: 0.12, sure: 0.18 },   // 다리가 없는 상자(코일·수정·칩) — 크기·패드 수 상한, 패드가 이만큼 이하면 다리로 맞춘 것도 바닥으로 다시 따진다, 다리가 안 보인 것의 벌점, 바닥이 찬 비율, 패드가 바닥과 겹쳐야 하는 비율, 바닥이 패드 묶음보다 이만큼(mm, 비율) 더 나오면 도면 외형의 가운데로 · 키 큰 쪽이 패드 쪽에서 먼 벌점(안테나 쪽은 낮다), 다리로 맞춘 점수가 이보다 나쁘면 바닥으로 다시 따진다, 패드가 이만큼 덮이면 다 덮인 것으로(패드는 부품보다 크게 그린다)
        face: { z: 0.12, tall: 0.02, body: 0.7 },   // 바닥과 같은 높이에 붙은 단자(무선 모듈·QFN) — 바닥에서 이만큼 안(mm), 가로·세로 모두 전체의 이 비율을 넘으면 몸통
        heat: { area: 4, via: 2, size: 0.85, smd: 8 },   // 방열 패드 안의 비아 — 패드 넓이가 구멍 둘레의 이 배수를 넘고 이 개수 이상 들었으면 구멍을 뺀다. 그래도 못 맞추면 표면 패드가 smd 개 이상이고 그 안쪽의 size(mm) 이하 구멍을 모두 비아로 보고 한 번 더
        same: { a: 300, b: 12000, near: 0.1, p: 0.97 },          // 다른 방향으로 놓아도 같은 모양인가 — 겉면 점 개수, 부품 크기에 더하는 여유(mm), 이만큼이 가까우면 같다
        maxDrop: 6, longDrop: 26, stand: 5,   // 핀이 몸통 아래로 이만큼까지(mm) — 리드를 안 자른 부품은 성기게 더 본다. stand 보다 길면 띄워 꽂는 것일 수 있어 높이를 확신하지 않는다
        tolAlong: 0.34, tolSide: 1.6,   // 패드와 다리의 어긋남 — 늘어선 방향은 간격의 비율, 옆은 mm
        loose: 0.45,       // 구멍에 들어갈 핀 다섯에 하나가 이보다 어긋나면(mm) 확신하지 않는다 — 줄 간격이 다른 파일일 수 있다
        minHit: 0.6, sure: 0.07, maxIsl: 420,
        w: { miss: 3, off: 0.5, ctr: 0.7, size: 0.5, h: 0.4, extra: 0.35, drop: 0.04, bad: 0.5, turn: 0.002 }
    };
    var UPS = [[0, 0], [1, 0], [2, 0], [3, 0], [0, 1], [0, 3]];
    // 한 높이에서 자른 단면 — 이어진 덩이마다 [가운데x, 가운데y, 폭, 깊이]
    var slice = function (V, I, zlo, zhi, z) {
        var par = [], bx = [], key = {}, find = function (a) { while (par[a] !== a) a = par[a] = par[par[a]]; return a; };
        var node = function (x, y) {
            var i = Math.round(x * 40), j = Math.round(y * 40), n = -1; for (var a = -1; a < 2 && n < 0; a++) for (var b = -1; b < 2; b++) { var k = key[(i + a) * 100003 + j + b]; if (k !== undefined) { n = k; break; } }
            if (n < 0) { n = par.length; par.push(n); bx.push([x, y, x, y]); key[i * 100003 + j] = n; }
            n = find(n); var q = bx[n]; if (x < q[0]) q[0] = x; if (y < q[1]) q[1] = y; if (x > q[2]) q[2] = x; if (y > q[3]) q[3] = y; return n;
        };
        for (var t = 0; t < zlo.length; t++) {
            if (zlo[t] > z || zhi[t] <= z) continue; var p = [];
            for (var e = 0; e < 3; e++) { var a = I[t * 3 + e] * 3, b = I[t * 3 + (e + 1) % 3] * 3, za = V[a + 2], zb = V[b + 2]; if ((za > z) === (zb > z)) continue; var s = (z - za) / (zb - za); p.push(node(V[a] + (V[b] - V[a]) * s, V[a + 1] + (V[b + 1] - V[a + 1]) * s)); }
            if (p.length === 2) { var m = find(p[0]), n = find(p[1]); if (m !== n) { par[n] = m; var u = bx[m], w = bx[n]; bx[m] = [Math.min(u[0], w[0]), Math.min(u[1], w[1]), Math.max(u[2], w[2]), Math.max(u[3], w[3])]; } }
        }
        var out = []; for (var i = 0; i < par.length; i++) if (par[i] === i) out.push([(bx[i][0] + bx[i][2]) / 2, (bx[i][1] + bx[i][3]) / 2, bx[i][2] - bx[i][0], bx[i][3] - bx[i][1]]);
        return out;
    };
    // 한 방향으로 세워 바닥 쪽 다리들을 모은다
    var feet = function (pos, I, M) {
        var n = pos.length / 3, V = new Float32Array(pos.length), b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9];
        for (var i = 0; i < n; i++) for (var k = 0; k < 3; k++) { var v = M[k][0] * pos[i * 3] + M[k][1] * pos[i * 3 + 1] + M[k][2] * pos[i * 3 + 2]; V[i * 3 + k] = v; if (v < b[k]) b[k] = v; if (v > b[k + 3]) b[k + 3] = v; }
        var T = I.length / 3, lo = new Float32Array(T), hi = new Float32Array(T); for (var t = 0; t < T; t++) { var z0 = V[I[t * 3] * 3 + 2], z1 = V[I[t * 3 + 1] * 3 + 2], z2 = V[I[t * 3 + 2] * 3 + 2]; lo[t] = Math.min(z0, z1, z2); hi[t] = Math.max(z0, z1, z2); }
        var W = b[3] - b[0], H = b[4] - b[1], L = Math.max(W, H), zb = null, bg = null, isl = [], z = b[2], steps = [0.03, 0.12, 0.25]; for (var q = 0.4; q <= P.maxDrop; q += 0.15) steps.push(q); for (q = P.maxDrop + 0.5; q <= P.longDrop; q += 0.5) steps.push(q);
        for (i = 0; i < steps.length; i++) {
            if (steps[i] > (b[5] - b[2]) * 0.8 || (zb !== null && z + steps[i] > zb + 0.3)) break;
            var big = false; slice(V, I, lo, hi, z + steps[i]).forEach(function (s) {
                if (Math.max(s[2], s[3]) > L * P.body && Math.max(s[2], s[3]) > 1.5 && Math.min(s[2], s[3]) > 0.8) { big = true; if (zb === null) { var v = [s[0] - s[2] / 2, s[1] - s[3] / 2, s[0] + s[2] / 2, s[1] + s[3] / 2]; bg = bg ? [Math.min(bg[0], v[0]), Math.min(bg[1], v[1]), Math.max(bg[2], v[2]), Math.max(bg[3], v[3])] : v; } return; }
                if (Math.max(s[2], s[3]) < 0.08) return;
                for (var j = 0; j < isl.length; j++) { var o = isl[j]; if (Math.abs(o.x - s[0]) < 0.12 && Math.abs(o.y - s[1]) < 0.12) { if (o.l2 == null || steps[i] - o.z > 0.5) o.l2 = s[2] * s[3]; o.z1 = steps[i]; return; } }
                // 이미 찾은 다리에 붙은 더 작은 조각 — 모형의 면이 벌어져 생긴 부스러기(실측 D-SUB). 핀으로 짚으면 핀 끝 높이가 틀려 받침판을 놓친다
                if (isl.some(function (o) { return steps[i] - o.z > 0.3 && s[2] * s[3] < o.a * 0.6 && Math.abs(o.x - s[0]) < (o.w + s[2]) / 2 + 0.08 && Math.abs(o.y - s[1]) < (o.h + s[3]) / 2 + 0.08; })) return;
                isl.push({ x: s[0], y: s[1], w: s[2], h: s[3], a: s[2] * s[3], z: steps[i], z1: steps[i], l2: null });
            });
            if (big && zb === null) { // 몸통 바닥 — 앞 단면과의 사이를 좁힌다
                var a = i ? z + steps[i - 1] : z, c = z + steps[i]; for (k = 0; k < 6; k++) { var m = (a + c) / 2, hit = slice(V, I, lo, hi, m).some(function (s) { return Math.max(s[2], s[3]) > L * P.body && Math.min(s[2], s[3]) > 0.8; }); if (hit) c = m; else a = m; }
                zb = c;
            }
            if (isl.length > P.maxIsl) break;
        }
        return { b: b, isl: isl, big: bg, zb: zb === null ? null : zb - b[2] };
    };
    // 🟦 다리가 몸통 바닥과 같은 높이에서 한 덩어리인 것(U.FL) — 바닥 단면을 칸으로 채우고, 큰 네모(몸통)가 들어가지 못하는 튀어나온 곳을 다리로 본다
    var flatFeet = function (pos, I, ends, M, want) {
        var n = pos.length / 3, V = new Float32Array(pos.length), b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9], Q = P.flat, i, k;
        for (i = 0; i < n; i++) for (k = 0; k < 3; k++) { var v = M[k][0] * pos[i * 3] + M[k][1] * pos[i * 3 + 1] + M[k][2] * pos[i * 3 + 2]; V[i * 3 + k] = v; if (v < b[k]) b[k] = v; if (v > b[k + 3]) b[k + 3] = v; }
        var w = Math.ceil((b[3] - b[0]) / Q.cell) + 2, h = Math.ceil((b[4] - b[1]) / Q.cell) + 2, g = new Uint8Array(w * h), z = b[2] + Q.at, rows = {}, at = 0, z2 = b[2] + P.chip.base, bs = [1e9, 1e9, -1e9, -1e9];
        ends.forEach(function (end, mi) {   // 덩이마다 따로 채운다(짝수 번 지나면 바깥)
            for (; at < end; at += 3) {
                var p = []; for (var e = 0; e < 3; e++) { var a = I[at + e] * 3, c = I[at + (e + 1) % 3] * 3; if ((V[a + 2] > z2) !== (V[c + 2] > z2)) { var s2 = (z2 - V[a + 2]) / (V[c + 2] - V[a + 2]), X2 = V[a] + (V[c] - V[a]) * s2, Y2 = V[a + 1] + (V[c + 1] - V[a + 1]) * s2; bs = [Math.min(bs[0], X2), Math.min(bs[1], Y2), Math.max(bs[2], X2), Math.max(bs[3], Y2)]; } if ((V[a + 2] > z) === (V[c + 2] > z)) continue; var s = (z - V[a + 2]) / (V[c + 2] - V[a + 2]); p.push([V[a] + (V[c] - V[a]) * s, V[a + 1] + (V[c + 1] - V[a + 1]) * s]); }
                if (p.length !== 2) continue; if (p[0][1] > p[1][1]) p.reverse(); var dy = p[1][1] - p[0][1]; if (dy < 1e-7) continue;
                for (var j = Math.max(0, Math.ceil((p[0][1] - b[1]) / Q.cell - 0.5)); j < h; j++) { var y = b[1] + (j + 0.5) * Q.cell; if (y >= p[1][1]) break; if (y < p[0][1]) continue; var r = rows[mi + ':' + j] = rows[mi + ':' + j] || { j: j, x: [] }; r.x.push(p[0][0] + (p[1][0] - p[0][0]) * (y - p[0][1]) / dy); }
            }
        });
        Object.keys(rows).forEach(function (key) { var r = rows[key], x = r.x.sort(function (a, c) { return a - c; }); for (var q = 0; q + 1 < x.length; q += 2) for (var c = Math.max(0, Math.round((x[q] - b[0]) / Q.cell)); c < Math.min(w, Math.round((x[q + 1] - b[0]) / Q.cell)); c++) g[r.j * w + c] = 1; });
        var x0 = w, y0 = h, x1 = -1, y1 = -1; for (i = 0; i < g.length; i++) if (g[i]) { var cx = i % w, cy = (i / w) | 0; if (cx < x0) x0 = cx; if (cx > x1) x1 = cx; if (cy < y0) y0 = cy; if (cy > y1) y1 = cy; }
        if (x1 < 0) return null;
        var S = new Int32Array((w + 1) * (h + 1)); for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) S[(y + 1) * (w + 1) + x + 1] = g[y * w + x] + S[y * (w + 1) + x + 1] + S[(y + 1) * (w + 1) + x] - S[y * (w + 1) + x];
        var best = null; Q.body.forEach(function (f) {
            var K = Math.round(Math.min(x1 - x0 + 1, y1 - y0 + 1) * f), D = new Int32Array((w + 1) * (h + 1)), any = false; if (K < 6) return;
            for (var y = 0; y + K <= h; y++) for (var x = 0; x + K <= w; x++) if (S[(y + K) * (w + 1) + x + K] - S[y * (w + 1) + x + K] - S[(y + K) * (w + 1) + x] + S[y * (w + 1) + x] >= K * K * 0.995) { any = true; D[y * (w + 1) + x]++; D[(y + K) * (w + 1) + x]--; D[y * (w + 1) + x + K]--; D[(y + K) * (w + 1) + x + K]++; }
            if (!any) return; var left = new Uint8Array(w * h), out = [];
            for (y = 0; y < h; y++) for (x = 0; x < w; x++) { var o = y * (w + 1) + x; D[o] += (x ? D[o - 1] : 0) + (y ? D[o - w - 1] : 0) - (x && y ? D[o - w - 2] : 0); if (g[y * w + x] && !D[o]) left[y * w + x] = 1; }
            for (i = 0; i < left.length; i++) if (left[i]) { var st = [i], c = 0, q = [w, h, -1, -1]; left[i] = 0; while (st.length) { var u = st.pop(), ux = u % w, uy = (u / w) | 0; c++; if (ux < q[0]) q[0] = ux; if (uy < q[1]) q[1] = uy; if (ux > q[2]) q[2] = ux; if (uy > q[3]) q[3] = uy; if (ux && left[u - 1]) { left[u - 1] = 0; st.push(u - 1); } if (ux < w - 1 && left[u + 1]) { left[u + 1] = 0; st.push(u + 1); } if (uy && left[u - w]) { left[u - w] = 0; st.push(u - w); } if (uy < h - 1 && left[u + w]) { left[u + w] = 0; st.push(u + w); } } if (c >= 8 && Math.min(q[2] - q[0], q[3] - q[1]) > 0 && Math.max(q[2] - q[0], q[3] - q[1]) > 4) out.push([b[0] + q[0] * Q.cell, b[1] + q[1] * Q.cell, b[0] + (q[2] + 1) * Q.cell, b[1] + (q[3] + 1) * Q.cell]); }
            if (out.length > 1 && (!best || Math.abs(out.length - want) < Math.abs(best.length - want))) best = out;
        });
        var sum = 0; for (i = 0; i < g.length; i++) sum += g[i];
        var bx = [b[0] + x0 * Q.cell, b[1] + y0 * Q.cell, b[0] + (x1 + 1) * Q.cell, b[1] + (y1 + 1) * Q.cell], clip = function (v, m) { return Math.max(0, Math.min(m, Math.round(v / Q.cell))); };
        // under(네모) = 그 네모 안에 바닥 단면이 차지하는 넓이의 비율(단면 전체에 대해) · base = 조금 위까지 본 바닥 크기(가는 리드 위에 얹힌 받침)
        var under = function (q) { var a = clip(q[0] - b[0], w), c = clip(q[1] - b[1], h), e = clip(q[2] - b[0], w), f = clip(q[3] - b[1], h); return e <= a || f <= c ? 0 : (S[f * (w + 1) + e] - S[c * (w + 1) + e] - S[f * (w + 1) + a] + S[c * (w + 1) + a]) / sum; };
        // top = 윗절반 겉면의 가운데(실드·부품이 선 쪽)
        var ta = 0, tx = 0, ty = 0, zm = (b[2] + b[5]) / 2; for (i = 0; i < I.length; i += 3) { var p0 = I[i] * 3, p1 = I[i + 1] * 3, p2 = I[i + 2] * 3; if (V[p0 + 2] < zm || V[p1 + 2] < zm || V[p2 + 2] < zm) continue; var ar = Math.abs((V[p1] - V[p0]) * (V[p2 + 1] - V[p0 + 1]) - (V[p1 + 1] - V[p0 + 1]) * (V[p2] - V[p0])); ta += ar; tx += ar * (V[p0] + V[p1] + V[p2]) / 3; ty += ar * (V[p0 + 1] + V[p1 + 1] + V[p2 + 1]) / 3; }
        return { b: b, legs: best, top: ta ? [tx / ta, ty / ta] : null, under: under, base: [Math.min(bx[0], bs[0]), Math.min(bx[1], bs[1]), Math.max(bx[2], bs[2]), Math.max(bx[3], bs[3])], fill: sum / ((x1 - x0 + 1) * (y1 - y0 + 1)), box: [b[0] + x0 * Q.cell, b[1] + y0 * Q.cell, b[0] + (x1 + 1) * Q.cell, b[1] + (y1 + 1) * Q.cell] };
    };
    // 📡 바닥과 같은 높이에 따로 붙은 조각 — 무선 모듈의 옆 단자, QFN·LGA 의 바닥 패드. 자른 단면으로는 몸통과 한 덩어리라 안 보인다
    var shells = function (pos, I, ends, raw) {   // 꼭짓점을 공유하는 삼각형 묶음마다 한 번호. raw = 좌표가 아니라 번호로 — STEP 은 면마다 꼭짓점이 따로라, 한 덩어리로 합쳐진 모듈도 바닥의 단자 면이 갈린다
        var par = [], tri = new Int32Array(I.length / 3), at = 0, find = function (a) { while (par[a] !== a) a = par[a] = par[par[a]]; return a; };
        ends.forEach(function (end) { var key = new Map(), id = function (i) { var o = I[i] * 3, k = raw ? I[i] : Math.round(pos[o] * 500) + ',' + Math.round(pos[o + 1] * 500) + ',' + Math.round(pos[o + 2] * 500), v = key.get(k); if (v === undefined) { v = par.length; par.push(v); key.set(k, v); } return v; }; for (; at < end; at += 3) { var a = find(id(at)), b = find(id(at + 1)); par[a] = b; par[b] = find(id(at + 2)); tri[at / 3] = b; } });
        var no = {}, n = 0; for (var t = 0; t < tri.length; t++) { var q = find(tri[t]); tri[t] = no[q] === undefined ? (no[q] = n++) : no[q]; } return { tri: tri, n: n, raw: raw };
    };
    var faceFeet = function (pos, I, sh, M) {
        var b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9], i, k, V = new Float32Array(pos.length); for (i = 0; i < pos.length; i += 3) for (k = 0; k < 3; k++) { var v = M[k][0] * pos[i] + M[k][1] * pos[i + 1] + M[k][2] * pos[i + 2]; V[i + k] = v; if (v < b[k]) b[k] = v; if (v > b[k + 3]) b[k + 3] = v; }
        var B = [], lim = b[2] + P.face.z; for (i = 0; i < I.length; i++) { var o = I[i] * 3, f0 = i - i % 3; if (V[o + 2] > lim || (sh.raw && (V[I[f0] * 3 + 2] > lim || V[I[f0 + 1] * 3 + 2] > lim || V[I[f0 + 2] * 3 + 2] > lim))) continue; var s = sh.tri[(i / 3) | 0], q = B[s] || (B[s] = [1e9, 1e9, -1e9, -1e9]); if (V[o] < q[0]) q[0] = V[o]; if (V[o + 1] < q[1]) q[1] = V[o + 1]; if (V[o] > q[2]) q[2] = V[o]; if (V[o + 1] > q[3]) q[3] = V[o + 1]; }
        var isl = [], W = b[3] - b[0], H = b[4] - b[1]; B.forEach(function (q) { var w = q[2] - q[0], h = q[3] - q[1]; if (Math.max(w, h) < 0.08 || (sh.raw && Math.min(w, h) < 0.02) || (w > W * P.face.body && h > H * P.face.body)) return; var x = (q[0] + q[2]) / 2, y = (q[1] + q[3]) / 2; if (isl.some(function (o) { return Math.abs(o.x - x) < 0.05 && Math.abs(o.y - y) < 0.05; })) return; isl.push({ x: x, y: y, w: w, h: h, a: w * h, z: 0.03, z1: 0.03, l2: null }); });
        return { b: b, isl: isl.length > P.maxIsl ? [] : isl, big: [b[0], b[1], b[3], b[4]], zb: 0.03 };
    };
    // 겹쳐 그린 패드는 하나로, 방열 패드 속 비아는 뺀다 — 전력 IC 는 바닥 패드 하나를 땜·구리·비아 수십 개로 그린다(실측 12핀이 39개)
    var mergePads = function (pads) {
        var area = function (b) { return b[2] * b[3]; }, over = function (a, b) { return Math.min(a[0] + a[2] / 2, b[0] + b[2] / 2) - Math.max(a[0] - a[2] / 2, b[0] - b[2] / 2) > 0.02 && Math.min(a[1] + a[3] / 2, b[1] + b[3] / 2) - Math.max(a[1] - a[3] / 2, b[1] - b[3] / 2) > 0.02; };
        if (!pads.every(function (p) { return p[4]; })) return pads; var via = {};
        pads.forEach(function (p) { if (p[2]) return; var b = p[4], v = []; pads.forEach(function (q, j) { if (q[2] && Math.abs(q[0] - b[0]) < b[2] / 2 && Math.abs(q[1] - b[1]) < b[3] / 2 && area(b) > area(q[4]) * P.heat.area) v.push(j); }); if (v.length >= P.heat.via) v.forEach(function (j) { via[j] = 1; }); });
        var L = pads.filter(function (p, j) { return !via[j]; }), done = []; L.forEach(function (p) {
            if (p[2]) { done.push(p); return; } var b = p[4].slice(), go = true; while (go) { go = false; for (var i = 0; i < done.length; i++) if (!done[i][2] && over(done[i][4], b)) { var c = done[i][4], x0 = Math.min(b[0] - b[2] / 2, c[0] - c[2] / 2), x1 = Math.max(b[0] + b[2] / 2, c[0] + c[2] / 2), y0 = Math.min(b[1] - b[3] / 2, c[1] - c[3] / 2), y1 = Math.max(b[1] + b[3] / 2, c[1] + c[3] / 2); b = [(x0 + x1) / 2, (y0 + y1) / 2, x1 - x0, y1 - y0]; done.splice(i, 1); go = true; p = null; break; } }
            done.push(p || [b[0], b[1], false, 0, b]);
        }); return done.length > 1 ? done : pads;
    };
    // 두 자리(방향 + 밀기)로 놓은 겉면이 같은가 — 겉면에 점을 고르게 뿌려 서로 가까운지, 색도 같은지 본다
    var sameShape = function (pos, I, ends, meshes, ext, a, b) {
        var T = I.length / 3, cum = new Float64Array(T), tot = 0, t, k, Z = P.same, i; for (t = 0; t < T; t++) { var p = [0, 1, 2].map(function (e) { var o = I[t * 3 + e] * 3; return [pos[o], pos[o + 1], pos[o + 2]]; }), u = [0, 1, 2].map(function (x) { return p[1][x] - p[0][x]; }), v = [0, 1, 2].map(function (x) { return p[2][x] - p[0][x]; }); tot += Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]) / 2; cum[t] = tot; }
        if (!tot) return false; var seed = 7, rnd = function () { return (seed = seed * 16807 % 2147483647) / 2147483647; }, tone = function (t) { var m = 0; while (ends[m] <= t * 3) m++; var c = meshes[m].color; return c ? c.map(function (x) { return Math.round(x * 4); }).join() : ''; };
        var cloud = function (N, g) {   // 넓이에 비례해 고르게
            var F = window._pcbM3dFit(ext, g.q), s = F.t.map(function (v, i) { return v + g.off[i]; }), out = [], t = 0; for (var i = 0; i < N; i++) { var w = (i + rnd()) / N * tot; while (t < T - 1 && cum[t] < w) t++; var x = rnd(), y = rnd(); if (x + y > 1) { x = 1 - x; y = 1 - y; } var A = I[t * 3] * 3, B = I[t * 3 + 1] * 3, C = I[t * 3 + 2] * 3, q = [0, 1, 2].map(function (k) { return pos[A + k] + (pos[B + k] - pos[A + k]) * x + (pos[C + k] - pos[A + k]) * y; }); out.push([0, 1, 2].map(function (k) { return F.M[k][0] * q[0] + F.M[k][1] * q[1] + F.M[k][2] * q[2] + s[k]; }).concat(t)); } return out;
        };
        var A = cloud(Z.a, a), B = cloud(Z.b, b), lim = Z.near + 1.35 * Math.sqrt(tot / Z.b), ok = 0, hue = 0;
        A.forEach(function (p) { var m = 1e9, o = null; for (i = 0; i < B.length; i++) { var q = B[i], h = (p[0] - q[0]) * (p[0] - q[0]) + (p[1] - q[1]) * (p[1] - q[1]) + (p[2] - q[2]) * (p[2] - q[2]); if (h < m) { m = h; o = q; } } if (Math.sqrt(m) < lim) ok++; if (tone(p[3]) === tone(o[3])) hue++; });
        return ok >= A.length * Z.p && hue >= A.length * 0.9;
    };
    /** 모형 {meshes:[{pos,idx}]} 를 패드 [[u,v,구멍?]…](부품 좌표 mm, 구멍 true=뚫는 핀 · false=표면 실장 · 없으면 모름. 패드 크기를 알면 [4]=[가운데u, 가운데v, 폭, 깊이])에 맞춘다.
     *  opt: { posts:[[u,v]…] 패드 없는 고정 구멍, ctr:[u,v] 외형 가운데, size:[U,V] 외형 크기, h 높이 } — 아는 것만. → { q, off:[u,v,z], sure, alts, hit, err } | null */
    window._pcbPinFit = function (model, pads, opt) {
        opt = opt || {}; if (pads.length < 2) return null; pads = mergePads(pads).concat((opt.posts || []).map(function (p) { return [p[0], p[1], true, 1]; })); var n = pads.length;
        var np = 0, ni = 0; model.meshes.forEach(function (m) { np += m.pos.length; ni += m.idx.length; }); if (!ni) return null;
        var pos = new Float32Array(np), I = new Uint32Array(ni), at = 0, ai = 0, ends = []; model.meshes.forEach(function (m) { pos.set(m.pos, at); for (var i = 0; i < m.idx.length; i++) I[ai + i] = m.idx[i] + at / 3; at += m.pos.length; ai += m.idx.length; ends.push(ai); });
        // 패드마다 가장 가까운 이웃 — 늘어선 방향과 간격
        var near = function () { return pads.map(function (p, i) { var d = 1e9, v = [1, 0]; pads.forEach(function (q, j) { if (i === j) return; var e = Math.hypot(q[0] - p[0], q[1] - p[1]); if (e > 0.05 && e < d - 0.01) { d = e; v = [(q[0] - p[0]) / e, (q[1] - p[1]) / e]; } }); return { d: d, v: v }; }); }, nb = near();
        var anc = {}; [0, 1].forEach(function (k) { [1, -1].forEach(function (s) { var b = 0; pads.forEach(function (p, i) { if (p[k] * s > pads[b][k] * s + 1e-6) b = i; }); anc[b] = 1; }); }); anc = Object.keys(anc).map(Number).slice(0, 3);
        var test = function (C, t) {
            var sum = 0, hit = [], on = [], du = [], dv = [];
            for (var i = 0; i < n; i++) {
                var b = null; for (var j = 0; j < C.length; j++) { var x = C[j][0] + t[0] - pads[i][0], y = C[j][1] + t[1] - pads[i][1], al = Math.abs(x * nb[i].v[0] + y * nb[i].v[1]), sd = Math.abs(x * nb[i].v[1] - y * nb[i].v[0]); if (al > Math.min(nb[i].d * P.tolAlong, 0.55) || sd > P.tolSide) continue; var e = al + sd * 0.5; if (!b || e < b.e) b = { e: e, j: C[j][2], x: x, y: y }; }
                if (b) { hit.push(b.j); on.push(i); sum += b.e; du.push(b.x); dv.push(b.y); }
            }
            return { n: hit.length, e: hit.length ? sum / hit.length : 9, hit: hit, on: on, du: du, dv: dv };
        };
        var med = function (a) { a = a.slice().sort(function (x, y) { return x - y; }); return a.length ? (a[(a.length - 1) >> 1] + a[a.length >> 1]) / 2 : 0; };
        var found = [], W = P.w, zig = false, feetOf = {};
        var scan = function () { UPS.forEach(function (up) {
            var F = feetOf[up] = feetOf[up] || feet(pos, I, window._pcbM3dRot([up[0], up[1], 0])); if (F.isl.length < Math.max(2, Math.ceil(n * P.minHit))) return;
            for (var z = 0; z < 4; z++) {
                var c = [1, 0, -1, 0][z], s = [0, 1, 0, -1][z], C = [], rot = function (x, y, i) { C.push([x * c - y * s, x * s + y * c, i]); }, q = [up[0], up[1], z], fit = window._pcbM3dFit([F.b[0], F.b[1], F.b[2], F.b[3], F.b[4], F.b[5]], [0, 0, z]), seen = {}, best = null;
                F.isl.forEach(function (o, i) {   // 몸통 밑을 가로지르는 긴 다리(지그재그)는 가운데가 아니라 끝이 패드에 닿는다 — 양 끝도 후보로
                    rot(o.x, o.y, i); var a = Math.max(o.w, o.h), b = Math.min(o.w, o.h), d = a / 2 - 0.5; if (!zig || a < P.longLeg || a < b * 3) return;
                    if (o.w > o.h) { rot(o.x - d, o.y, i); rot(o.x + d, o.y, i); } else { rot(o.x, o.y - d, i); rot(o.x, o.y + d, i); }
                });
                anc.forEach(function (a) {
                    for (var j = 0; j < C.length; j++) {
                        var t = [pads[a][0] - C[j][0], pads[a][1] - C[j][1]], k = Math.round(t[0] * 5) + ',' + Math.round(t[1] * 5); if (seen[k]) continue; seen[k] = 1;
                        var r = test(C, t); if (r.n < n * P.minHit * 0.6) continue;
                        t = [t[0] - med(r.du), t[1] - med(r.dv)]; r = test(C, t); t = [t[0] - med(r.du), t[1] - med(r.dv)]; r = test(C, t);
                        if (r.n < (n <= 3 ? n : n * P.minHit)) continue;
                        var mid = [t[0] - fit.t[0], t[1] - fit.t[1]], L = Math.max(fit.size[0], fit.size[1]), e = W.miss * (1 - r.n / n) + W.off * r.e + W.turn * (up[0] + up[1] + z);   // mid = 모형 가운데가 가는 자리
                        // 다리가 안 보인 표면 실장 패드 — 그 자리에 몸통 바닥이 있으면 한 덩어리로 붙은 고정 다리(FFC), 없으면 반대로 놓은 것이다
                        var un = 0; if (r.n < n && F.big && F.zb < 0.3) { var on = {}; r.on.forEach(function (i) { on[i] = 1; }); pads.forEach(function (p, i) { if (on[i] || p[2]) return; var x = p[0] - t[0], y = p[1] - t[1], ox = x * c + y * s, oy = y * c - x * s; if (ox > F.big[0] - 0.2 && ox < F.big[2] + 0.2 && oy > F.big[1] - 0.2 && oy < F.big[3] + 0.2) un++; }); e -= W.miss * 0.6 * un / n; }
                        if (opt.ctr) e += W.ctr * Math.min(1.5, Math.hypot(mid[0] - opt.ctr[0], mid[1] - opt.ctr[1]) / Math.max(2, L / 2));
                        if (opt.size) e += W.size * Math.min(1.5, Math.abs(fit.size[0] - opt.size[0]) / Math.max(1, opt.size[0]) + Math.abs(fit.size[1] - opt.size[1]) / Math.max(1, opt.size[1]));
                        if (opt.h) e += W.h * Math.min(1.5, Math.abs(F.b[5] - F.b[2] - (F.zb || 0) - opt.h) / opt.h);
                        // 맞은 다리와 같은 크기인데 패드가 없는 것 — 꽂는 쪽 핀이나 다른 핀 수
                        var use = {}; r.hit.forEach(function (x) { use[x] = 1; }); var hs = Object.keys(use).map(function (x) { return F.isl[x]; }), ma = med(hs.map(function (o) { return o.a; })), ex = F.isl.filter(function (o, x) { return !use[x] && o.z < 0.2 && Math.abs(o.a - ma) < ma * 0.25; }).length; e += W.extra * Math.min(1, ex / n);
                        var pz = function (th) { var a = []; r.on.forEach(function (i, x) { if (!pads[i][3] && (th == null || pads[i][2] === th)) a.push(F.isl[r.hit[x]].z); }); return a; };
                        var zs = pz(false), zt = pz(true), zf = med(zs.length ? zs : pz(null)) - 0.03, zu = F.zb === null ? 99 : F.zb;
                        // 판에 앉는 면 — 몸통 바닥이나, 구멍이 없는 자리에 닿는 받침 가운데 가장 낮은 것
                        if (zt.length) F.isl.forEach(function (o, x) { if (use[x] || o.z > zu) return; var cx = o.x * c - o.y * s + t[0], cy = o.x * s + o.y * c + t[1]; if (!pads.some(function (p) { return Math.hypot(p[0] - cx, p[1] - cy) < (p[3] ? 3.2 : 1.1); })) zu = o.z - 0.03; });
                        if (zt.length && !zs.length && zu - zf < 0.8 && F.zb !== null && F.zb - zf > 1 && F.zb - zf < 5.5) zu = F.zb;   // 맞지 않은 것이 핀 끝 높이까지 내려온 것은 받침이 아니다
                        var bad = false, drop = zu === 99 ? 0 : zu - zf, flat = zs.length ? true : zt.length ? false : hs.filter(function (o) { return o.l2 !== null && o.a > o.l2 * 1.5 || o.z1 - o.z < 0.12; }).length > hs.length / 2;   // 발바닥이 위보다 넓거나 얇게 끝나면 표면 실장
                        if (zu === 99) bad = true;
                        // 몸통 바닥보다 위의 한 단면에만 나타난 다리는 바닥이 끊겨 보인 부스러기다
                        if (flat) { if (zf > zu + 0.25 || (zf > zu + 0.05 && med(hs.map(function (o) { return o.z1 - o.z; })) < 0.02)) bad = true; } else { e += W.drop * Math.min(6, Math.abs(drop - 2.5)); if (drop < 0.8) bad = true; }
                        if (bad) e += W.bad;
                        var th = 0, lo = 0; r.on.forEach(function (i, x) { if (!pads[i][2] || pads[i][3]) return; th++; if (Math.hypot(r.du[x], r.dv[x]) > P.loose) lo++; });
                        if (!best || e < best.e - 1e-6) best = { e: e, loose: lo > th * 0.2 || (!flat && drop > P.stand), q: q, mid: mid, z: drop > 0.4 && !flat ? -zu : -zf, hit: (r.n >= 4 ? r.n + un : r.n) / n, err: r.e, bad: bad };
                    }
                });
                if (best) found.push(best);
            }
        }); };
        scan();
        // 🐍 못 맞췄으면 지그재그로 다시 — 이웃 패드가 비스듬히 있어 늘어선 방향을 이웃이 아니라 패드 전체의 긴 쪽으로 보고, 긴 다리는 끝도 본다
        if (found.every(function (g) { return g.bad || g.hit < 0.8; })) {
            var keep = found, ax = [0, 1].map(function (k) { var v = pads.map(function (p) { return p[k]; }).sort(function (a, b) { return a - b; }), g = 99; for (var i = 1; i < v.length; i++) if (v[i] - v[i - 1] > 0.2) g = Math.min(g, v[i] - v[i - 1]); return { len: v[v.length - 1] - v[0], gap: g }; }), k0 = ax[0].len >= ax[1].len ? 0 : 1;
            zig = true; nb = pads.map(function () { return { d: ax[k0].gap, v: k0 ? [0, 1] : [1, 0] }; }); found = []; scan(); found = found.concat(keep);
        }
        // ♨️ 잘게 나눈 방열 패드 사이의 비아 — 다리 구멍이 아니다. 빼고 처음부터 다시
        if (!opt.noVia && found.every(function (g) { return g.bad || g.hit < 0.8; })) {
            var sm = pads.filter(function (p) { return !p[2] && p[4]; }), bb = sm.reduce(function (a, p) { return [Math.min(a[0], p[0]), Math.min(a[1], p[1]), Math.max(a[2], p[0]), Math.max(a[3], p[1])]; }, [1e9, 1e9, -1e9, -1e9]);
            var rest = pads.filter(function (p) { return !p[3] && !(p[2] && p[4] && Math.max(p[4][2], p[4][3]) <= P.heat.size && p[0] > bb[0] && p[0] < bb[2] && p[1] > bb[1] && p[1] < bb[3]); });
            if (sm.length >= P.heat.smd && rest.length < n - (opt.posts || []).length) { var o2 = {}; Object.keys(opt).forEach(function (k) { o2[k] = opt[k]; }); o2.noVia = true; var again = window._pcbPinFit(model, rest, o2); if (again && again.hit >= 0.8) return again; }
        }
        // 📡 바닥과 같은 높이에 붙은 단자로 — 무선 모듈은 상자 모양만으로는 안테나 쪽을 모른다
        if (found.every(function (g) { return g.bad || g.hit < 0.8; }) && n > 3 && !pads.some(function (p) { return p[2] && !p[3]; })) {
            var old = found, fail = function () { return found.every(function (g) { return g.bad || g.hit < 0.8; }); }; zig = false; nb = near(); found = [];
            [false, true].forEach(function (raw) { if (!fail()) return; var sh = shells(pos, I, ends, raw); if (sh.n < 4 || sh.n > I.length / 3 * 0.4) return; feetOf = {}; UPS.forEach(function (up) { feetOf[up] = faceFeet(pos, I, sh, window._pcbM3dRot([up[0], up[1], 0])); }); scan(); }); found = found.concat(old);
        }
        // 🟦 그래도 못 맞췄고 구멍이 없는 작은 부품이면 — 튀어나온 다리와 패드의 겹침으로
        var none = function () { return found.every(function (g) { return g.bad || g.hit < 0.8; }); }, Q = P.flat, ext = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]; for (var ii = 0; ii < pos.length; ii++) { if (pos[ii] < ext[ii % 3]) ext[ii % 3] = pos[ii]; if (pos[ii] > ext[ii % 3 + 3]) ext[ii % 3 + 3] = pos[ii]; }
        var big = Math.max(ext[3] - ext[0], ext[4] - ext[1], ext[5] - ext[2]), weak = (n <= P.chip.weak || found.every(function (g) { return g.bad || g.e > P.chip.again; })) && pads.every(function (p) { return p[4]; });
        if ((none() || weak) && n <= P.chip.pads && big <= P.chip.max && !pads.some(function (p) { return p[2]; })) {
            var sized = pads.every(function (p) { return p[4]; }), R = pads.map(function (p, i) { var a = p[4] || [p[0], p[1], nb[i].d * 0.6, nb[i].d * 0.6]; return [a[0] - a[2] / 2, a[1] - a[3] / 2, a[0] + a[2] / 2, a[1] + a[3] / 2]; }), pb = R.reduce(function (a, r) { return [Math.min(a[0], r[0]), Math.min(a[1], r[1]), Math.max(a[2], r[2]), Math.max(a[3], r[3])]; }), fl = [], flatOf = {}, legsToo = none() && n <= Q.pads && big <= Q.max;
            UPS.forEach(function (up) {
                var F = flatFeet(pos, I, ends, window._pcbM3dRot([up[0], up[1], 0]), n); flatOf[up] = F; if (!legsToo || !F || !F.legs) return;
                for (var z = 0; z < 4; z++) {
                    var c = [1, 0, -1, 0][z], s = [0, 1, 0, -1][z], turn = function (r) { var a = [r[0] * c - r[1] * s, r[0] * s + r[1] * c], d = [r[2] * c - r[3] * s, r[2] * s + r[3] * c]; return [Math.min(a[0], d[0]), Math.min(a[1], d[1]), Math.max(a[0], d[0]), Math.max(a[1], d[1])]; };
                    var B = turn(F.box), t = [(pb[0] + pb[2] - B[0] - B[2]) / 2, (pb[1] + pb[3] - B[1] - B[3]) / 2], cov, off, fit = window._pcbM3dFit(F.b, [0, 0, z]);
                    var lg = F.legs.map(turn), lay = function (dx, dy) { cov = R.map(function () { return 0; }); off = 0; lg.forEach(function (l) { var bi = -1, bv = 0, ar = (l[2] - l[0]) * (l[3] - l[1]); R.forEach(function (r, i) { var v = Math.max(0, Math.min(r[2], l[2] + dx) - Math.max(r[0], l[0] + dx)) * Math.max(0, Math.min(r[3], l[3] + dy) - Math.max(r[1], l[1] + dy)) / ar; if (v > bv) { bv = v; bi = i; } }); if (bv < Q.cover) off++; else cov[bi] = Math.max(cov[bi], bv); }); return cov.reduce(function (a, v) { return a + v; }, 0) / n - off / n; };
                    lay(t[0], t[1]); var low = Math.min.apply(0, cov) < 0.8;
                    if (low) { var bt = t, bs = lay(t[0], t[1]); for (var sx = -8; sx <= 8; sx++) for (var sy = -8; sy <= 8; sy++) { var sc = lay(t[0] + sx / 10, t[1] + sy / 10) - 0.015 * (Math.abs(sx) + Math.abs(sy)); if (sc > bs + 1e-6) { bs = sc; bt = [t[0] + sx / 10, t[1] + sy / 10]; } } t = bt; lay(t[0], t[1]); }   // 몸통이 패드 밖으로 나가는 것은 가운데가 안 맞는다 — 다리가 가장 잘 덮이는 자리로
                    var hit = cov.filter(function (v) { return v > 0; }).length / n, over = Math.max(0, B[2] - B[0] - pb[2] + pb[0]) + Math.max(0, B[3] - B[1] - pb[3] + pb[1]), mid = [t[0] - fit.t[0], t[1] - fit.t[1]];
                    var e = 3 * (1 - hit) + 0.5 * (1 - cov.reduce(function (a, v) { return a + v; }, 0) / n) + off / n + 0.3 * over + W.turn * (up[0] + up[1] + z); if (opt.ctr) e += W.ctr * Math.min(1.5, Math.hypot(mid[0] - opt.ctr[0], mid[1] - opt.ctr[1]) / Math.max(2, (fit.size[0] + fit.size[1]) / 2));
                    if (opt.h) e += W.h * Math.min(1.5, Math.abs(fit.size[2] - opt.h) / opt.h);
                    if (hit === 1 && e < 1.5) fl.push({ e: e, loose: !sized || low || off > 0 || over > 0.6, q: [up[0], up[1], z], mid: mid, z: 0, hit: hit, err: 1 - hit, bad: false, flat: true });
                }
            });
            if (fl.length) found = fl;
            // 📦 다리가 아예 없는 상자(코일·수정 진동자·칩 LED) — 찬 바닥을 패드 묶음 가운데에 놓고, 패드와 가장 많이 겹치고 바닥이 넓은 방향
            if (sized && (none() || (weak && !fl.length))) {
                var ch = []; UPS.forEach(function (up) {
                    var F = flatOf[up]; if (!F || F.fill < P.chip.fill) return;
                    for (var z = 0; z < 4; z++) {
                        var w = F.base[2] - F.base[0], h = F.base[3] - F.base[1], o = z % 2 ? [h, w] : [w, h], cx = (pb[0] + pb[2]) / 2, cy = (pb[1] + pb[3]) / 2, fit = window._pcbM3dFit(F.b, [0, 0, z]), ov = 0, low = 1;
                        var bx = (F.box[0] + F.box[2]) / 2, by = (F.box[1] + F.box[3]) / 2, c = [1, 0, -1, 0][z], s = [0, 1, 0, -1][z];
                        var outX = o[0] > Math.max(pb[2] - pb[0] + P.chip.out[0], (pb[2] - pb[0]) * (1 + P.chip.out[1])), outY = o[1] > Math.max(pb[3] - pb[1] + P.chip.out[0], (pb[3] - pb[1]) * (1 + P.chip.out[1]));
                        if (opt.ctr) { if (outX) cx = opt.ctr[0] + fit.t[0] + bx * c - by * s; if (outY) cy = opt.ctr[1] + fit.t[1] + bx * s + by * c; }   // 안테나처럼 패드 밖으로 나가는 몸통
                        R.forEach(function (r) { var v = Math.max(0, Math.min(r[2], cx + o[0] / 2) - Math.max(r[0], cx - o[0] / 2)) * Math.max(0, Math.min(r[3], cy + o[1] / 2) - Math.max(r[1], cy - o[1] / 2)) / ((r[2] - r[0]) * (r[3] - r[1])); ov += (n > P.chip.weak ? Math.min(1, v / P.chip.enough) : v) / n; low = Math.min(low, v); });
                        if (low < P.chip.touch) continue;
                        var mid = [cx - (bx * c - by * s) - fit.t[0], cy - (bx * s + by * c) - fit.t[1]], H = fit.size[2], S = Math.sqrt(fit.size[0] * fit.size[1]);
                        var e = 1 - ov + 0.45 * Math.min(1.5, H / S) + 0.15 * (Math.max(0, o[0] - pb[2] + pb[0]) + Math.max(0, o[1] - pb[3] + pb[1])) / S + (1 - w * h / (fit.size[0] * fit.size[1])) * 0.6 + W.turn * (up[0] + up[1] + z);
                        // 바닥 단면(다리·방열판)이 패드 밖에 얼마나 나오나 — 앞뒤가 갈린다
                        var dx = cx - (bx * c - by * s), dy = cy - (bx * s + by * c), un = 0; R.forEach(function (r) { var g = [r[0] - dx, r[1] - dy, r[2] - dx, r[3] - dy], p = [g[0] * c + g[1] * s, g[1] * c - g[0] * s], q = [g[2] * c + g[3] * s, g[3] * c - g[2] * s]; un += F.under([Math.min(p[0], q[0]), Math.min(p[1], q[1]), Math.max(p[0], q[0]), Math.max(p[1], q[1])]); }); e += 0.5 * (1 - Math.min(1, un));
                        if (opt.ctr && n > P.chip.weak) e += W.ctr * Math.min(1.5, Math.hypot(mid[0] - opt.ctr[0], mid[1] - opt.ctr[1]) / Math.max(2, (fit.size[0] + fit.size[1]) / 4));
                        if (outX || outY) { var tp = F.top; if (tp) e += P.chip.ant * Math.hypot(tp[0] * c - tp[1] * s + dx - (pb[0] + pb[2]) / 2, tp[0] * s + tp[1] * c + dy - (pb[1] + pb[3]) / 2) / S; }
                        if (opt.size) e += W.size * Math.min(1.5, Math.abs(fit.size[0] - opt.size[0]) / Math.max(1, opt.size[0]) + Math.abs(fit.size[1] - opt.size[1]) / Math.max(1, opt.size[1]));
                        if (opt.h) e += W.h * Math.min(1.5, Math.abs(H - opt.h) / opt.h);
                        ch.push({ e: e, q: [up[0], up[1], z], mid: mid, z: 0, hit: 1, err: 0, bad: false, chip: true });
                    }
                });
                // 패드가 적으면 다리 자리만으로는 옆으로 세운 것도 맞는다 — 다리로 맞춘 결과에 같은 방향의 바닥 점수와 가운데 차이를 더해 함께 겨룬다
                if (ch.length) {
                    if (none()) found = []; found.forEach(function (g) { var k = ch.filter(function (o) { return String(o.q) === String(g.q); })[0]; g.e += k ? k.e + 2 * Math.hypot(k.mid[0] - g.mid[0], k.mid[1] - g.mid[1]) / Math.max(1, Math.min(pb[2] - pb[0], pb[3] - pb[1])) : 1; });
                    ch.forEach(function (o) { o.e += P.chip.none; }); found = found.concat(ch); found.sort(function (a, b) { return a.e - b.e; }); var dup = {}; found = found.filter(function (g) { var k = String(g.q); return dup[k] ? false : dup[k] = true; });
                }
            }
        }
        if (!found.length) return null; found.sort(function (a, b) { return a.e - b.e; });
        var f = found[0], r3 = function (v) { return Math.round(v * 1000) / 1000 || 0; }, pose = function (g) { return { q: g.q, off: [r3(g.mid[0]), r3(g.mid[1]), r3(g.z)] }; };
        // 돌려 놓아도 겉모양(과 색)이 같은 방향은 어느 쪽이든 같은 결과다 — 묻지 않는다
        var tie = f.chip || found.some(function (g) { return g.chip; }) ? P.chip.sure : f.flat ? Q.sure : P.sure * (zig ? 3 : 1), memo = {}, same = function (g) { var k = String(g.q); return k in memo ? memo[k] : memo[k] = sameShape(pos, I, ends, model.meshes, ext, pose(f), pose(g)); };
        var alts = found.filter(function (g) { return g === f || (String(g.q) !== String(f.q) && !g.bad && g.hit >= f.hit - 0.1 && g.e < f.e + 0.8); });
        // alts = 핀이 맞는 다른 방향들(첫째가 고른 것) — 화면의 [다른 방향] 이 차례로 보여 준다
        return { q: f.q, off: pose(f).off, alts: alts.slice(0, 4).map(pose), sure: f.hit >= 0.8 && !f.bad && !f.loose && !found.some(function (g) { return g !== f && String(g.q) !== String(f.q) && g.e - f.e < tie && !same(g); }), hit: f.hit, err: f.err, cost: f.e, next: found[1] ? found[1].e : null };
    };
    /** 3D 화면 m 의 자재 한 줄(row, js/122)에 모형을 맞춘다 → _pcbPinFit 결과 | null(패드 자리를 모르거나 안 맞음) */
    window._pcbM3dAuto = function (m, row, model) {
        var info = m.pcb && m.pcb.parts, L = m.list(), best = null; if (!info) return null;
        row.refs.slice(0, 4).some(function (ref) {
            var p = L.filter(function (x) { return x.ref === ref && !x.mark; })[0], q = info[ref]; if (!p || !q) return false;
            var xy = Object.keys(q.pins || {}).map(function (k) { return q.pins[k]; }).filter(function (z) { return z && z.x != null; }).map(function (z) { return [z.x, z.y, z.b]; }); if (q.padList && q.padList.length > xy.length) xy = q.padList.map(function (d) { return [d[0], d[1], d[2] && d[3] ? d : null]; });
            if (xy.length < 2) return false;
            var R = window._pcbM3dPlace({ x: p.ax, y: p.ay, dir: p.adir, side: p.side }, 0).R, uv = function (x, y) { x -= p.ax; y -= p.ay; return [R[0][0] * x + R[1][0] * y, R[0][1] * x + R[1][1] * y]; };
            var H = m.board.holes || [], at = function (x, y) { return H.filter(function (h) { return Math.hypot(h.x - x, h.y - y) < 0.2; })[0]; };
            var posts = H.filter(function (h) { return h.np && h.ref === ref; }).map(function (h) { return uv(h.x, h.y); }), pads = xy.filter(function (a) { var h = at(a[0], a[1]); return !(h && h.np); }).map(function (a) { var c = uv(a[0], a[1]), b = a[2], q = b && uv(b[0], b[1]), sw = Math.abs(R[0][0]) < 0.5; return [c[0], c[1], H.length ? !!at(a[0], a[1]) : undefined, 0, b ? [q[0], q[1], sw ? b[3] : b[2], sw ? b[2] : b[3]] : null]; });
            if (pads.length < 2) return false; var know = p.conn || !p.padsOnly, sz = p.dirLong === 'v' ? [p.sizeW, p.sizeL] : [p.sizeL, p.sizeW];
            var r = window._pcbPinFit(model, pads, { posts: posts, ctr: know ? p.off0 : null, size: know && !p.m3d ? sz : null, h: p.src !== 'est' && !p.m3d ? p.h : 0 });
            if (r && (!best || r.cost < best.cost - 0.05)) best = r; return !!(r && r.sure);
        });
        return best;
    };
})();
