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
        chip: { legs: 6, max: 26, pads: 1300, out: [1, 0.25], ant: 0.7, down: 0.4, again: 0.7, enough: 0.5, weak: 4, none: 0.3, fill: 0.12, base: 0.3, touch: 0.12, sure: 0.18 },   // 다리가 없는 상자(코일·수정·칩) — 크기·패드 수 상한, 패드가 이만큼 이하면 다리로 맞춘 것도 바닥으로 다시 따진다, 다리가 안 보인 것의 벌점, 바닥이 찬 비율, 패드가 바닥과 겹쳐야 하는 비율, 바닥이 패드 묶음보다 이만큼(mm, 비율) 더 나오면 도면 외형의 가운데로 · 키 큰 쪽이 패드 쪽에서 먼 벌점(안테나 쪽은 낮다) · 바닥에 단자가 안 보이는 쪽의 벌점, 다리로 맞춘 점수가 이보다 나쁘면 바닥으로 다시 따진다, 패드가 이만큼 덮이면 다 덮인 것으로(패드는 부품보다 크게 그린다)
        face: { z: 0.12, tall: 0.02, body: 0.7 },   // 바닥과 같은 높이에 붙은 단자(무선 모듈·QFN) — 바닥에서 이만큼 안(mm), 가로·세로 모두 전체의 이 비율을 넘으면 몸통
        mark: { pins: 4, up: 0.9, bend: 0.8, size: [0.015, 0.4], round: 0.5, away: 0.25, tol: 0.12, z: 0.4, win: 0.3, near: 0.3 },   // 1번 핀 표시(윗면의 작은 점·홈) — 패드 수 하한, 위를 보는 면, 한 면으로 잇는 꺾임, 몸통 짧은 변에 대한 크기, 둥근 정도, 가운데에서 떨어진 정도, 돌린 자리에 같은 것이 있다고 볼 거리, 이 높이(비율) 위만, 방향 점수 차이, 맞춘 점수가 이만큼 안이면 함께 겨룬다(LED)
        pole: {   // ＋− 극 — 무엇이 극이 있는 부품인가(BOM 내역·자재그룹·풋프린트 / 부품 번호), 음극으로 볼 네트, 모형의 표시로 볼 조건
            tant: '\\bTAN|TANTAL', cap: '\\bELE\\b|\\bELEC|ALUMIN|E-?CAP|^CAP\\s*>\\s*[A-Z],\\s*POL|CP_|CAP-EL|_16C\\b|_25C\\b', diode: 'DIODE|ZENER|SCHOTTKY|\\bTVS\\b|\\bSOD-?\\d|MELF|\\bSM[ABC]\\b|\\bSS\\d\\d\\b', not: 'BI-?DIR|\\bBIPOLAR|\\bNP\\b|BRIDGE', led: '^LED\\b|\\bLED\\d|^LED[/_>]', pwr: '^\\+|\\+$|VCC|VDD|^\\d+(\\.\\d+)?V',
            gnd: 'GND|^VSS|^0V$', top: 0.35, share: [0.004, 0.45], off: 0.12, cut: 0.04, arrow: 0.08, bulge: 0.1, round: 1.15, tall: 0.75
        },
        led: { pins: [3, 8], cut: 0.06, top: [0.06, 0.35, 1], big: 3, rim: 0.06 },   // 다리 셋~여덟 LED(RGB·제어칩 내장) — 윗면의 깎인 모서리가 몸통 짧은 변의 이 비율 이상, 위에서부터 이 높이(비율)까지 차례로 본다, 이보다 작은 몸통(mm)은 제조사마다 달라 묻는다, 꽂는 LED 의 몸통이 핀 줄 가운데에서 이만큼(mm) 치우치면 테두리가 깎인 것
        sunk: { gap: 0.2, thin: 0.35, cover: 0.45, hole: 0.8, off: 0.3, pit: 0.06, name: 'REVERSE|REV[-_. ]?MOUNT' },   // 보드 구멍에 몸통이 들어가는 부품(뒤집어 다는 LED) — 다리 위아래로 몸통이 이만큼(mm)씩 더 있고, 다리 두께가 전체의 이 비율 아래, 다리가 패드에 이만큼은 얹혀야 한다 · LED 두 패드 가운데의 빛 구멍(지름 하한 mm, 가운데에서 벗어난 정도 = 패드 간격의 비율), 빛이 나오는 오목한 면으로 볼 빈 넓이, 구멍 자료가 없을 때 보는 이름
        heat: { area: 4, via: 2, size: 0.85, smd: 8 },   // 방열 패드 안의 비아 — 패드 넓이가 구멍 둘레의 이 배수를 넘고 이 개수 이상 들었으면 구멍을 뺀다. 그래도 못 맞추면 표면 패드가 smd 개 이상이고 그 안쪽의 size(mm) 이하 구멍을 모두 비아로 보고 한 번 더
        same: { a: 300, b: 12000, near: 0.1, p: 0.97, fine: [40000, 0.03, 0.99] },          // 다른 방향으로 놓아도 같은 모양인가 — 겉면 점 개수, 부품 크기에 더하는 여유(mm), 이만큼이 가까우면 같다 · 패드가 많은 부품은 더 촘촘히(점 개수·여유·비율)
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
    // 🕳 다리가 몸통 중간 높이에서 나오는가(몸통이 보드 구멍에 들어간다) — 바닥에서 잰 [다리 아래, 다리 위] | null
    var midLegs = function (pos, M) {
        var K = P.sunk, b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9], i, k, V = new Float32Array(pos.length), Z = [[9e9, -9e9], [9e9, -9e9], [9e9, -9e9], [9e9, -9e9]]; for (i = 0; i < pos.length; i += 3) for (k = 0; k < 3; k++) { var v = M[k][0] * pos[i] + M[k][1] * pos[i + 1] + M[k][2] * pos[i + 2]; V[i + k] = v; if (v < b[k]) b[k] = v; if (v > b[k + 3]) b[k + 3] = v; }
        for (i = 0; i < V.length; i += 3) [V[i] - b[0], V[i + 1] - b[1], b[3] - V[i], b[4] - V[i + 1]].forEach(function (d, j) { if (d < 0.03) { Z[j][0] = Math.min(Z[j][0], V[i + 2]); Z[j][1] = Math.max(Z[j][1], V[i + 2]); } });
        var H = b[5] - b[2], ok = [0, 1].map(function (j) { var lo = Math.min(Z[j][0], Z[j + 2][0]) - b[2], hi = Math.max(Z[j][1], Z[j + 2][1]) - b[2]; return lo > K.gap && H - hi > K.gap && hi - lo < H * K.thin ? [lo, hi] : null; }); return ok[0] || ok[1];
    };
    var flatFeet = function (pos, I, ends, M, want, lift) {
        var n = pos.length / 3, V = new Float32Array(pos.length), b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9], Q = P.flat, i, k;
        for (i = 0; i < n; i++) for (k = 0; k < 3; k++) { var v = M[k][0] * pos[i * 3] + M[k][1] * pos[i * 3 + 1] + M[k][2] * pos[i * 3 + 2]; V[i * 3 + k] = v; if (v < b[k]) b[k] = v; if (v > b[k + 3]) b[k + 3] = v; }
        var w = Math.ceil((b[3] - b[0]) / Q.cell) + 2, h = Math.ceil((b[4] - b[1]) / Q.cell) + 2, g = new Uint8Array(w * h), z = b[2] + (lift || Q.at), rows = {}, at = 0, z2 = b[2] + P.chip.base, bs = [1e9, 1e9, -1e9, -1e9];
        ends.forEach(function (end, mi) {   // 덩이마다 따로 채운다(짝수 번 지나면 바깥)
            for (; at < end; at += 3) {
                var p = []; for (var e = 0; e < 3; e++) { var a = I[at + e] * 3, c = I[at + (e + 1) % 3] * 3; if ((V[a + 2] > z2) !== (V[c + 2] > z2)) { var s2 = (z2 - V[a + 2]) / (V[c + 2] - V[a + 2]), X2 = V[a] + (V[c] - V[a]) * s2, Y2 = V[a + 1] + (V[c + 1] - V[a + 1]) * s2; bs = [Math.min(bs[0], X2), Math.min(bs[1], Y2), Math.max(bs[2], X2), Math.max(bs[3], Y2)]; } if ((V[a + 2] > z) === (V[c + 2] > z)) continue; var s = (z - V[a + 2]) / (V[c + 2] - V[a + 2]); p.push([V[a] + (V[c] - V[a]) * s, V[a + 1] + (V[c + 1] - V[a + 1]) * s]); }
                if (p.length !== 2) continue; if (p[0][1] > p[1][1]) p.reverse(); var dy = p[1][1] - p[0][1]; if (dy < 1e-7) continue;
                for (var j = Math.max(0, Math.ceil((p[0][1] - b[1]) / Q.cell - 0.5)); j < h; j++) { var y = b[1] + (j + 0.5) * Q.cell; if (y >= p[1][1]) break; if (y < p[0][1]) continue; var r = rows[mi + ':' + j] = rows[mi + ':' + j] || { j: j, x: [] }; r.x.push(p[0][0] + (p[1][0] - p[0][0]) * (y - p[0][1]) / dy); }
            }
        });
        Object.keys(rows).forEach(function (key) { var r = rows[key], x = r.x.sort(function (a, c) { return a - c; }); for (var q = 0; q + 1 < x.length; q += 2) for (var c = Math.max(0, Math.round((x[q] - b[0]) / Q.cell)); c < Math.min(w, Math.round((x[q + 1] - b[0]) / Q.cell)); c++) g[r.j * w + c] = 1; });
        if (lift) {   // 빛이 나오는 구멍(반사컵)은 메운다 — 바깥에서 닿지 않는 빈칸
            var sea = new Uint8Array(g.length), sk = []; for (i = 0; i < g.length; i++) if (!g[i] && (i % w === 0 || i % w === w - 1 || i < w || i >= g.length - w)) { sea[i] = 1; sk.push(i); }
            while (sk.length) { var s0 = sk.pop(), sx0 = s0 % w; [sx0 ? s0 - 1 : -1, sx0 < w - 1 ? s0 + 1 : -1, s0 - w, s0 + w].forEach(function (j) { if (j >= 0 && j < g.length && !g[j] && !sea[j]) { sea[j] = 1; sk.push(j); } }); }
            var pit = 0, all = 0; for (i = 0; i < g.length; i++) if (!sea[i]) { all++; if (!g[i]) pit++; g[i] = 1; } pit = all ? pit / all : 0;
        }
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
        return { b: b, legs: best, pit: pit || 0, top: ta ? [tx / ta, ty / ta] : null, under: under, base: [Math.min(bx[0], bs[0]), Math.min(bx[1], bs[1]), Math.max(bx[2], bs[2]), Math.max(bx[3], bs[3])], fill: sum / ((x1 - x0 + 1) * (y1 - y0 + 1)), box: [b[0] + x0 * Q.cell, b[1] + y0 * Q.cell, b[0] + (x1 + 1) * Q.cell, b[1] + (y1 + 1) * Q.cell] };
    };
    // 📡 바닥과 같은 높이에 따로 붙은 조각 — 무선 모듈의 옆 단자, QFN·LGA 의 바닥 패드. 자른 단면으로는 몸통과 한 덩어리라 안 보인다
    var shells = function (pos, I, ends, raw) {   // 꼭짓점을 공유하는 삼각형 묶음마다 한 번호. raw = 좌표가 아니라 번호로 — STEP 은 면마다 꼭짓점이 따로라, 한 덩어리로 합쳐진 모듈도 바닥의 단자 면이 갈린다
        var par = [], tri = new Int32Array(I.length / 3), at = 0, find = function (a) { while (par[a] !== a) a = par[a] = par[par[a]]; return a; };
        ends.forEach(function (end) { var key = new Map(), id = function (i) { var o = I[i] * 3, k = raw ? I[i] : Math.round(pos[o] * 500) + ',' + Math.round(pos[o + 1] * 500) + ',' + Math.round(pos[o + 2] * 500), v = key.get(k); if (v === undefined) { v = par.length; par.push(v); key.set(k, v); } return v; }; for (; at < end; at += 3) { var a = find(id(at)), b = find(id(at + 1)); par[a] = b; par[b] = find(id(at + 2)); tri[at / 3] = b; } });
        var no = {}, n = 0; for (var t = 0; t < tri.length; t++) { var q = find(tri[t]); tri[t] = no[q] === undefined ? (no[q] = n++) : no[q]; } return { tri: tri, n: n, raw: raw };
    };
    var faceFeet = function (pos, I, sh, M) {
        var b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9], i, k, V = new Float32Array(pos.length); for (i = 0; i < pos.length; i += 3) for (k = 0; k < 3; k++) { var v = M[k][0] * pos[i] + M[k][1] * pos[i + 1] + M[k][2] * pos[i + 2]; V[i + k] = v; if (v < b[k]) b[k] = v; if (v > b[k + 3]) b[k + 3] = v; }
        var B = [], all = [], lim = b[2] + P.face.z; for (i = 0; i < I.length; i++) { var o = I[i] * 3, f0 = i - i % 3; if (!sh.raw) { var a = all[sh.tri[(i / 3) | 0]] || (all[sh.tri[(i / 3) | 0]] = [1e9, 1e9, -1e9, -1e9]); if (V[o] < a[0]) a[0] = V[o]; if (V[o + 1] < a[1]) a[1] = V[o + 1]; if (V[o] > a[2]) a[2] = V[o]; if (V[o + 1] > a[3]) a[3] = V[o + 1]; } if (V[o + 2] > lim || (sh.raw && (V[I[f0] * 3 + 2] > lim || V[I[f0 + 1] * 3 + 2] > lim || V[I[f0 + 2] * 3 + 2] > lim))) continue; var s = sh.tri[(i / 3) | 0], q = B[s] || (B[s] = [1e9, 1e9, -1e9, -1e9]); if (V[o] < q[0]) q[0] = V[o]; if (V[o + 1] < q[1]) q[1] = V[o + 1]; if (V[o] > q[2]) q[2] = V[o]; if (V[o + 1] > q[3]) q[3] = V[o + 1]; }
        var isl = [], W = b[3] - b[0], H = b[4] - b[1]; B.forEach(function (q, no) { var w = q[2] - q[0], h = q[3] - q[1]; if (!sh.raw && Math.max(w, h) < 0.08) { q = all[no]; w = q[2] - q[0]; h = q[3] - q[1]; }   // 공(BGA)은 바닥에 꼭짓점 하나만 닿는다 — 공 전체의 자리로
            if (Math.max(w, h) < 0.08 || (sh.raw && Math.min(w, h) < 0.02) || (w > W * P.face.body && h > H * P.face.body)) return; var x = (q[0] + q[2]) / 2, y = (q[1] + q[3]) / 2; if (isl.some(function (o) { return Math.abs(o.x - x) < 0.05 && Math.abs(o.y - y) < 0.05; })) return; isl.push({ x: x, y: y, w: w, h: h, a: w * h, z: 0.03, z1: 0.03, l2: null }); });
        return { b: b, num: isl.length, isl: isl.length > P.maxIsl ? [] : isl, big: [b[0], b[1], b[3], b[4]], zb: 0.03 };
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
    // ① 1번 핀 표시 — 세운 모형의 윗면에 있는 작고 둥근 면(점·홈 바닥). [가운데x, 가운데y, 크기, 높이] — 자리는 몸통 가운데에서 잰 반폭의 비율
    var topMarks = function (pos, I, ends, M) {
        var K = P.mark, b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9], i, k, V = new Float32Array(pos.length), T = I.length / 3, t; for (i = 0; i < pos.length; i += 3) for (k = 0; k < 3; k++) { var v = M[k][0] * pos[i] + M[k][1] * pos[i + 1] + M[k][2] * pos[i + 2]; V[i + k] = v; if (v < b[k]) b[k] = v; if (v > b[k + 3]) b[k + 3] = v; }
        var zc = b[2] + (b[5] - b[2]) * K.z, N = new Float32Array(T * 3), par = new Int32Array(T), edge = new Map(), m = 0, find = function (a) { while (par[a] !== a) a = par[a] = par[par[a]]; return a; }, key = function (o) { return Math.round(V[o] * 500) + ',' + Math.round(V[o + 1] * 500) + ',' + Math.round(V[o + 2] * 500); };
        for (t = 0; t < T; t++) {
            par[t] = t; while (ends[m] <= t * 3) { m++; edge.clear(); }
            var A = I[t * 3] * 3, B = I[t * 3 + 1] * 3, C = I[t * 3 + 2] * 3; if (V[A + 2] < zc || V[B + 2] < zc || V[C + 2] < zc) { par[t] = -1; continue; }
            var u = [V[B] - V[A], V[B + 1] - V[A + 1], V[B + 2] - V[A + 2]], w = [V[C] - V[A], V[C + 1] - V[A + 1], V[C + 2] - V[A + 2]], n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = Math.hypot(n[0], n[1], n[2]); if (l < 1e-9 || Math.abs(n[2]) / l < K.up) { par[t] = -1; continue; }
            N[t * 3] = n[0] / l; N[t * 3 + 1] = n[1] / l; N[t * 3 + 2] = n[2] / l; var ks = [key(A), key(B), key(C)];
            for (k = 0; k < 3; k++) { var a = ks[k], c = ks[(k + 1) % 3], e = a < c ? a + '|' + c : c + '|' + a, o = edge.get(e); if (o === undefined) edge.set(e, t); else if (Math.abs(N[o * 3] * N[t * 3] + N[o * 3 + 1] * N[t * 3 + 1] + N[o * 3 + 2] * N[t * 3 + 2]) > K.bend) par[find(o)] = find(t); }
        }
        var G = {}; for (t = 0; t < T; t++) { if (par[t] < 0) continue; var g = find(t), q = G[g] || (G[g] = [1e9, 1e9, -1e9, -1e9, 0, 0]); var p = [0, 1, 2].map(function (j) { var o = I[t * 3 + j] * 3; return [V[o], V[o + 1], V[o + 2]]; }); p.forEach(function (x) { q[0] = Math.min(q[0], x[0]); q[1] = Math.min(q[1], x[1]); q[2] = Math.max(q[2], x[0]); q[3] = Math.max(q[3], x[1]); q[5] = x[2]; }); q[4] += Math.abs((p[1][0] - p[0][0]) * (p[2][1] - p[0][1]) - (p[1][1] - p[0][1]) * (p[2][0] - p[0][0])) / 2; }
        var W = b[3] - b[0], H = b[4] - b[1], s = Math.min(W, H), cx = (b[0] + b[3]) / 2, cy = (b[1] + b[4]) / 2, out = []; Object.keys(G).forEach(function (g) { var q = G[g], w = q[2] - q[0], h = q[3] - q[1], d = Math.max(w, h); if (d < s * K.size[0] || d > s * K.size[1] || Math.min(w, h) < d * K.round || q[4] < w * h * 0.45) return; out.push([((q[0] + q[2]) / 2 - cx) / W * 2, ((q[1] + q[3]) / 2 - cy) / H * 2, d, q[5]]); });
        return { m: out, W: W, H: H };
    };
    // ⊖ 극 표시가 어느 쪽인가 — 세운 모형에서 패드 축 ax(단위벡터) 쪽이면 +1, 반대쪽이면 −1, 모르면 0. { mark: 띠·색(다이오드 음극·캔 음극·탄탈 양극), cut: 받침 모서리를 딴 쪽(캔 양극), round: 위가 둥근 캔인가 }
    var poleMark = function (pos, I, ends, meshes, M, ax) {
        var K = P.pole, b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9], i, k, t, V = new Float32Array(pos.length); for (i = 0; i < pos.length; i += 3) for (k = 0; k < 3; k++) { var v = M[k][0] * pos[i] + M[k][1] * pos[i + 1] + M[k][2] * pos[i + 2]; V[i + k] = v; if (v < b[k]) b[k] = v; if (v > b[k + 3]) b[k + 3] = v; }
        var cx = (b[0] + b[3]) / 2, cy = (b[1] + b[4]) / 2, hx = (b[3] - b[0]) / 2, hy = (b[4] - b[1]) / 2, half = Math.abs(ax[0]) * hx + Math.abs(ax[1]) * hy, z0 = b[2] + (b[5] - b[2]) * K.top, m = 0, G = {}, F = {}, U = {}, utot = 0, zu = b[2] + (b[5] - b[2]) * 0.08, tot = 0, ftot = 0, zt = b[5] - (b[5] - b[2]) * 0.06;
        var put = function (o, g, a, u, z, w) { var q = o[g] || (o[g] = { a: 0, u: 0, z: 0, b: [1e9, 1e9, -1e9, -1e9] }); q.a += a; q.u += a * u; q.z += a * z; w.forEach(function (p) { if (p[0] < q.b[0]) q.b[0] = p[0]; if (p[1] < q.b[1]) q.b[1] = p[1]; if (p[0] > q.b[2]) q.b[2] = p[0]; if (p[1] > q.b[3]) q.b[3] = p[1]; }); };
        for (t = 0; t < I.length / 3; t++) {
            while (ends[m] <= t * 3) m++; var w = [0, 1, 2].map(function (e) { var o = I[t * 3 + e] * 3; return [V[o], V[o + 1], V[o + 2]]; }), z = (w[0][2] + w[1][2] + w[2][2]) / 3; if (z < z0 && z > zu) continue;
            var u = w[1].map(function (x, j) { return x - w[0][j]; }), q = w[2].map(function (x, j) { return x - w[0][j]; }), n = [u[1] * q[2] - u[2] * q[1], u[2] * q[0] - u[0] * q[2], u[0] * q[1] - u[1] * q[0]], a = Math.hypot(n[0], n[1], n[2]) / 2; if (a < 1e-9) continue;
            var c = meshes[m].color, al = ((w[0][0] + w[1][0] + w[2][0]) / 3 - cx) * ax[0] + ((w[0][1] + w[1][1] + w[2][1]) / 3 - cy) * ax[1]; if (z <= zu) { if (Math.abs(n[2]) / a / 2 > 0.9) { utot += a; put(U, c ? c.map(function (x) { return Math.round(x * 12); }).join() : 'm' + m, a, al, z, w.map(function (p) { return [(p[0] - cx) * ax[0] + (p[1] - cy) * ax[1], 0]; })); } continue; } tot += a; put(G, c ? c.map(function (x) { return Math.round(x * 12); }).join() : 'm' + m, a, al, z, w);
            if (Math.abs(n[2]) / a / 2 > 0.9 && z > zt) { ftot += a; put(F, c ? c.map(function (x) { return Math.round(x * 12); }).join() : 'm' + m, a, al, z, w); }
        }
        var side = function (o, all) { var best = 0, at = 0; Object.keys(o).forEach(function (g) { var q = o[g], f = q.u / q.a / half, sh = q.a / all; if (sh < K.share[0] || sh > K.share[1] || Math.abs(f) < K.off) return; if (Math.abs(f) > best) { best = Math.abs(f); at = f > 0 ? 1 : -1; } }); return at; };
        var top = side(F, ftot), mark = top || side(G, tot), s0 = 0, s45 = 0; for (i = 0; i < V.length; i += 3) if (V[i + 2] > zt) { var X = V[i] - cx, Y = V[i + 1] - cy; s0 = Math.max(s0, Math.abs(X), Math.abs(Y)); s45 = Math.max(s45, Math.abs(X + Y) / 1.4142, Math.abs(X - Y) / 1.4142); }
        // 바닥의 화살표(칩 LED) — 세모의 넓이 가운데는 밑변 쪽으로 치우친다. 꼭짓점 쪽이 캐소드. 가운데에 있는 작은 조각만 본다
        var arrow = 0; Object.keys(U).forEach(function (g) { var q = U[g], l = q.b[2] - q.b[0], d = q.u / q.a - (q.b[0] + q.b[2]) / 2; if (l > half * 1.4 || l < half * 0.1 || Math.abs(q.b[0] + q.b[2]) / 2 > half * 0.3 || Math.abs(d) < l * K.arrow) return; arrow = d > 0 ? -1 : 1; });
        // 받침 모서리 — 축 앞뒤로 네 모서리가 얼마나 깎였나
        var zl = b[2] + (b[5] - b[2]) * 0.3, sp = [[1, 1], [1, -1], [-1, 1], [-1, -1]], mx = [-1e9, -1e9, -1e9, -1e9], e2 = [-1e9, -1e9]; for (i = 0; i < V.length; i += 3) { if (V[i + 2] > zl) continue; var al2 = (V[i] - cx) * ax[0] + (V[i + 1] - cy) * ax[1], sd = (V[i] - cx) * -ax[1] + (V[i + 1] - cy) * ax[0]; sp.forEach(function (d, j) { mx[j] = Math.max(mx[j], al2 * d[0] * 0.5 + sd * d[1]); }); e2[1] = Math.max(e2[1], Math.abs(sd)); }
        var front = Math.min(mx[0], mx[1]), back = Math.min(mx[2], mx[3]), cut = Math.abs(front - back) < e2[1] * 2 * K.cut ? 0 : front < back ? 1 : -1;
        // 위가 둥근가 — 대각선으로 잰 길이가 변보다 길지 않다
        return { mark: mark, arrow: arrow, top: !!top, cut: cut, round: s45 < s0 * K.round, tall: (b[5] - b[2]) / half / 2 };
    };
    // 💡 다리가 여럿인 LED — 네 모서리 가운데 혼자 깎인 곳(윗면부터, 없으면 다리까지 본 전체). [x부호, y부호] | null
    var cutCorner = function (pos, I, M) {
        var K = P.led, i, k, V = new Float32Array(pos.length), b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9], S = [[1, 1], [1, -1], [-1, 1], [-1, -1]], out = null; for (i = 0; i < pos.length; i += 3) for (k = 0; k < 3; k++) { var v = M[k][0] * pos[i] + M[k][1] * pos[i + 1] + M[k][2] * pos[i + 2]; V[i + k] = v; if (v < b[k]) b[k] = v; if (v > b[k + 3]) b[k + 3] = v; }
        var s = Math.min(b[3] - b[0], b[4] - b[1]); K.top.some(function (t) {
            var z = b[5] - (b[5] - b[2]) * t - 1e-4, c = [-1e9, -1e9, -1e9, -1e9], q = [1e9, 1e9, -1e9, -1e9]; for (i = 0; i < V.length; i += 3) { if (V[i + 2] < z) continue; var x = V[i], y = V[i + 1]; if (x < q[0]) q[0] = x; if (y < q[1]) q[1] = y; if (x > q[2]) q[2] = x; if (y > q[3]) q[3] = y; for (k = 0; k < 4; k++) c[k] = Math.max(c[k], x * S[k][0] + y * S[k][1]); }
            if (Math.min(q[2] - q[0], q[3] - q[1]) < s * 0.5) return false;
            var o = S.map(function (d, k) { return { d: d, v: Math.max(q[2] * d[0], q[0] * d[0]) + Math.max(q[3] * d[1], q[1] * d[1]) - c[k] }; }).sort(function (x, y) { return y.v - x.v; }); if (o[0].v - o[1].v < s * K.cut) return false;
            out = { at: o[0].d, size: s }; return true;
        }); return out;
    };
    // 두 자리(방향 + 밀기)로 놓은 겉면이 같은가 — 겉면에 점을 고르게 뿌려 서로 가까운지, 색도 같은지 본다
    var sameShape = function (pos, I, ends, meshes, ext, a, b, fine) {
        var T = I.length / 3, cum = new Float64Array(T), tot = 0, t, k, Z = P.same, i; for (t = 0; t < T; t++) { var p = [0, 1, 2].map(function (e) { var o = I[t * 3 + e] * 3; return [pos[o], pos[o + 1], pos[o + 2]]; }), u = [0, 1, 2].map(function (x) { return p[1][x] - p[0][x]; }), v = [0, 1, 2].map(function (x) { return p[2][x] - p[0][x]; }); tot += Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]) / 2; cum[t] = tot; }
        if (!tot) return false; var seed = 7, rnd = function () { return (seed = seed * 16807 % 2147483647) / 2147483647; }, tone = function (t) { var m = 0; while (ends[m] <= t * 3) m++; var c = meshes[m].color; return c ? c.map(function (x) { return Math.round(x * 4); }).join() : ''; };
        var cloud = function (N, g) {   // 넓이에 비례해 고르게
            var F = window._pcbM3dFit(ext, g.q), s = F.t.map(function (v, i) { return v + g.off[i]; }), out = [], t = 0; for (var i = 0; i < N; i++) { var w = (i + rnd()) / N * tot; while (t < T - 1 && cum[t] < w) t++; var x = rnd(), y = rnd(); if (x + y > 1) { x = 1 - x; y = 1 - y; } var A = I[t * 3] * 3, B = I[t * 3 + 1] * 3, C = I[t * 3 + 2] * 3, q = [0, 1, 2].map(function (k) { return pos[A + k] + (pos[B + k] - pos[A + k]) * x + (pos[C + k] - pos[A + k]) * y; }); out.push([0, 1, 2].map(function (k) { return F.M[k][0] * q[0] + F.M[k][1] * q[1] + F.M[k][2] * q[2] + s[k]; }).concat(t)); } return out;
        };
        var A = cloud(Z.a, a), B = cloud(fine ? Z.fine[0] : Z.b, b), lim = (fine ? Z.fine[1] : Z.near) + 1.35 * Math.sqrt(tot / B.length), ok = 0, hue = 0;
        A.forEach(function (p) { var m = 1e9, o = null; for (i = 0; i < B.length; i++) { var q = B[i], h = (p[0] - q[0]) * (p[0] - q[0]) + (p[1] - q[1]) * (p[1] - q[1]) + (p[2] - q[2]) * (p[2] - q[2]); if (h < m) { m = h; o = q; if (fine && m < lim * lim / 25) break; } } if (Math.sqrt(m) < lim) ok++; if (tone(p[3]) === tone(o[3])) hue++; });
        return ok >= A.length * (fine ? Z.fine[2] : Z.p) && hue >= A.length * 0.9;
    };
    /** 모형 {meshes:[{pos,idx}]} 를 패드 [[u,v,구멍?]…](부품 좌표 mm, 구멍 true=뚫는 핀 · false=표면 실장 · 없으면 모름. 패드 크기를 알면 [4]=[가운데u, 가운데v, 폭, 깊이])에 맞춘다.
     *  opt: { pin1:[u,v] 1번 패드, posts:[[u,v]…] 패드 없는 고정 구멍, ctr:[u,v] 외형 가운데, size:[U,V] 외형 크기, h 높이 } — 아는 것만. → { q, off:[u,v,z], sure, alts, hit, err, pin1: true 1번 표시로 골랐다 · false 표시는 있는데 못 골랐다 · null 표시 없음 } | null */
    // 표면 실장은 가장 낮은 다리가 판에 닿는다 — 모형에서 신호 다리가 고정 다리보다 조금 떠 있으면(0.3 안) 낮은 쪽(둘 이상)의 높이로 앉힌다
    var seat = function (a) { var lo = Math.min.apply(null, a), l = a.filter(function (z) { return z < lo + 0.05; }); return l.length > 1 && l.length < a.length && a.every(function (z) { return z < lo + 0.3; }) ? l : a; };
    window._pcbPinFit = function (model, pads, opt) {   // 구멍 없는 패드는 앱에서 null 로 온다 — false 로 맞춰 표면 실장으로 본다
        opt = opt || {}; if (pads.length < 2) return null; pads = mergePads(pads.map(function (p) { return p[2] === null || p[2] === undefined ? [p[0], p[1], false].concat(p.slice(3)) : p; })).concat((opt.posts || []).map(function (p) { return [p[0], p[1], true, 1]; })); var n = pads.length;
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
                        var pz = function (th) { var a = []; r.on.forEach(function (i, x) { if (pads[i][3] || !(th == null || pads[i][2] === th)) return; var o = F.isl[r.hit[x]], zm = o.z; if (!pads[i][2]) F.isl.forEach(function (j) { if (j.z < zm && Math.abs(j.x - o.x) < (j.w + o.w) / 2 && Math.abs(j.y - o.y) < (j.h + o.h) / 2) zm = j.z; }); a.push(zm); }); return a; };   // 굽은 다리는 위로 갈수록 가운데가 옮겨 가 윗단면이 패드에 더 가깝게 맞는다 — 높이는 같은 다리의 가장 낮은 단면으로
                        var zs = pz(false), zt = pz(true), zf = med(seat(zs.length ? zs : pz(null))) - 0.03, zu = F.zb === null ? 99 : F.zb;
                        // 판에 앉는 면 — 몸통 바닥이나, 구멍이 없는 자리에 닿는 받침 가운데 가장 낮은 것
                        if (zt.length) F.isl.forEach(function (o, x) { if (use[x] || o.z > zu) return; var cx = o.x * c - o.y * s + t[0], cy = o.x * s + o.y * c + t[1]; if (!pads.some(function (p) { return Math.hypot(p[0] - cx, p[1] - cy) < (p[3] ? 3.2 : 1.1); })) zu = o.z - 0.03; });
                        if (zt.length && !zs.length && zu - zf < 0.8 && F.zb !== null && F.zb - zf > 1 && F.zb - zf < 5.5) zu = F.zb;   // 맞지 않은 것이 핀 끝 높이까지 내려온 것은 받침이 아니다
                        var bad = false, drop = zu === 99 ? 0 : zu - zf, flat = zs.length ? true : zt.length ? false : hs.filter(function (o) { return o.l2 !== null && o.a > o.l2 * 1.5 || o.z1 - o.z < 0.12; }).length > hs.length / 2;   // 발바닥이 위보다 넓거나 얇게 끝나면 표면 실장
                        if (zu === 99) bad = true;
                        // 몸통 바닥보다 위의 한 단면에만 나타난 다리는 바닥이 끊겨 보인 부스러기다
                        if (flat) { if (zf > zu + 0.25 || (zf > zu + 0.05 && med(hs.map(function (o) { return o.z1 - o.z; })) < 0.02)) bad = true; } else { e += W.drop * Math.min(6, Math.abs(drop - 2.5)); if (drop < 0.8) bad = true; }
                        if (flat) e += Math.min(0.3, Math.max(0, zf - zu - 0.05));   // 몸통이 다리보다 먼저 판에 닿는다 — 뒤집힌 것
                        if (bad) e += W.bad;
                        var th = 0, lo = 0; r.on.forEach(function (i, x) { if (!pads[i][2] || pads[i][3]) return; th++; if (Math.hypot(r.du[x], r.dv[x]) > P.loose) lo++; });
                        if (!best || e < best.e - 1e-6) best = { e: e, loose: lo > th * 0.2 || (!flat && drop > P.stand), q: q, mid: mid, z: drop > 0.4 && !flat ? -zu : -zf, hit: (r.n >= 4 ? r.n + un : r.n) / n, err: r.e, bad: bad, on: r.on };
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
        var bits = {};   // 여섯 방향마다 바닥에 닿은 조각 수 — 단자가 많은 쪽이 아래다
        // 📡 바닥과 같은 높이에 붙은 단자로 — 무선 모듈은 상자 모양만으로는 안테나 쪽을 모른다
        if (found.every(function (g) { return g.bad || g.hit < 0.8; }) && n > 2 && !pads.some(function (p) { return p[2] && !p[3]; })) {
            var old = found, fail = function () { return found.every(function (g) { return g.bad || g.hit < 0.8; }); }; zig = false; nb = near(); found = [];
            [false, true].forEach(function (raw) { if (!fail()) return; var sh = shells(pos, I, ends, raw); if (sh.n < 4 || sh.n > I.length / 3 * 0.4) return; feetOf = {}; UPS.forEach(function (up) { feetOf[up] = faceFeet(pos, I, sh, window._pcbM3dRot([up[0], up[1], 0])); bits[up] = Math.max(bits[up] || 0, feetOf[up].num); }); if (n > 3) scan(); });   // 패드 셋은 우연히도 맞는다 — 위아래만 본다
            found = found.concat(old);
        }
        // 🟦 그래도 못 맞췄고 구멍이 없는 작은 부품이면 — 튀어나온 다리와 패드의 겹침으로
        var none = function () { return found.every(function (g) { return g.bad || g.hit < 0.8; }); }, Q = P.flat, ext = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]; for (var ii = 0; ii < pos.length; ii++) { if (pos[ii] < ext[ii % 3]) ext[ii % 3] = pos[ii]; if (pos[ii] > ext[ii % 3 + 3]) ext[ii % 3 + 3] = pos[ii]; }
        var big = Math.max(ext[3] - ext[0], ext[4] - ext[1], ext[5] - ext[2]), weak = (n <= P.chip.weak || found.every(function (g) { return g.bad || g.e > P.chip.again; })) && pads.every(function (p) { return p[4]; });
        if ((none() || weak) && n <= P.chip.pads && big <= P.chip.max && !pads.some(function (p) { return p[2]; })) {
            var sized = pads.every(function (p) { return p[4]; }), R = pads.map(function (p, i) { var a = p[4] || [p[0], p[1], nb[i].d * 0.6, nb[i].d * 0.6]; return [a[0] - a[2] / 2, a[1] - a[3] / 2, a[0] + a[2] / 2, a[1] + a[3] / 2]; }), pb = R.reduce(function (a, r) { return [Math.min(a[0], r[0]), Math.min(a[1], r[1]), Math.max(a[2], r[2]), Math.max(a[3], r[3])]; }), fl = [], flatOf = {}, legsToo = none() && n <= Q.pads && big <= Q.max;
            var legFit = function (up, F, sink) {
                for (var z = 0; z < 4; z++) {
                    var c = [1, 0, -1, 0][z], s = [0, 1, 0, -1][z], turn = function (r) { var a = [r[0] * c - r[1] * s, r[0] * s + r[1] * c], d = [r[2] * c - r[3] * s, r[2] * s + r[3] * c]; return [Math.min(a[0], d[0]), Math.min(a[1], d[1]), Math.max(a[0], d[0]), Math.max(a[1], d[1])]; };
                    var B = turn(F.box), t = [(pb[0] + pb[2] - B[0] - B[2]) / 2, (pb[1] + pb[3] - B[1] - B[3]) / 2], cov, off, fit = window._pcbM3dFit(F.b, [0, 0, z]);
                    var lg = F.legs.map(turn), lay = function (dx, dy) { cov = R.map(function () { return 0; }); off = 0; lg.forEach(function (l) { var bi = -1, bv = 0, ar = (l[2] - l[0]) * (l[3] - l[1]); R.forEach(function (r, i) { var v = Math.max(0, Math.min(r[2], l[2] + dx) - Math.max(r[0], l[0] + dx)) * Math.max(0, Math.min(r[3], l[3] + dy) - Math.max(r[1], l[1] + dy)) / ar; if (v > bv) { bv = v; bi = i; } }); if (bv < Q.cover) off++; else cov[bi] = Math.max(cov[bi], bv); }); return cov.reduce(function (a, v) { return a + v; }, 0) / n - off / n; };
                    lay(t[0], t[1]); var low = Math.min.apply(0, cov) < (sink ? P.sunk.cover : 0.8);
                    if (low) { var bt = t, bs = lay(t[0], t[1]); for (var sx = -8; sx <= 8; sx++) for (var sy = -8; sy <= 8; sy++) { var sc = lay(t[0] + sx / 10, t[1] + sy / 10) - 0.015 * (Math.abs(sx) + Math.abs(sy)); if (sc > bs + 1e-6) { bs = sc; bt = [t[0] + sx / 10, t[1] + sy / 10]; } } t = bt; lay(t[0], t[1]); }   // 몸통이 패드 밖으로 나가는 것은 가운데가 안 맞는다 — 다리가 가장 잘 덮이는 자리로
                    var hit = cov.filter(function (v) { return v > 0; }).length / n, over = Math.max(0, B[2] - B[0] - pb[2] + pb[0]) + Math.max(0, B[3] - B[1] - pb[3] + pb[1]), mid = [t[0] - fit.t[0], t[1] - fit.t[1]];
                    var e = 3 * (1 - hit) + 0.5 * (1 - cov.reduce(function (a, v) { return a + v; }, 0) / n) + off / n + 0.3 * over + W.turn * (up[0] + up[1] + z); if (opt.ctr) e += W.ctr * Math.min(1.5, Math.hypot(mid[0] - opt.ctr[0], mid[1] - opt.ctr[1]) / Math.max(2, (fit.size[0] + fit.size[1]) / 2));
                    if (opt.h) e += W.h * Math.min(1.5, Math.abs(fit.size[2] - (sink || 0) - opt.h) / opt.h);
                    if (hit === 1 && e < 1.5) fl.push({ e: e, loose: !sized || low || off > 0 || (!sink && over > 0.6), q: [up[0], up[1], z], mid: mid, z: -(sink || 0), hit: hit, err: 1 - hit, bad: false, flat: true, sunk: !!sink });
                }
            };
            UPS.forEach(function (up) { var F = flatOf[up] = flatFeet(pos, I, ends, window._pcbM3dRot([up[0], up[1], 0]), n); if (legsToo && F && F.legs) legFit(up, F, 0); });
            // 🕳 뒤집어 다는 LED — 다리 높이에서 자른 모양으로 맞추고, 다리 아랫면을 판 면에(몸통은 구멍 속으로)
            var sinkFit = function () { if (n > Q.pads || big > Q.max) return; var fs = fl; fl = []; UPS.forEach(function (up) { var M = window._pcbM3dRot([up[0], up[1], 0]), ml = midLegs(pos, M), F = ml && flatFeet(pos, I, ends, M, n, (ml[0] + ml[1]) / 2); if (F && F.legs) legFit(up, F, ml[0]); }); if (!fl.length) fl = fs; }; if (opt.led || (opt.pole && opt.pole.kind === 'led' && n === 2)) sinkFit();
            if (fl.length) found = fl;
            // 📦 다리가 아예 없는 상자(코일·수정 진동자·칩 LED) — 찬 바닥을 패드 묶음 가운데에 놓고, 패드와 가장 많이 겹치고 바닥이 넓은 방향
            if (sized && !(fl[0] && fl[0].sunk) && (none() || (weak && (!fl.length || n === 2)))) {
                var ch = [], most = Object.keys(bits).reduce(function (a, k) { return Math.max(a, bits[k]); }, 0); UPS.forEach(function (up) {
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
                        if (most > 2) e += P.chip.down * (1 - bits[up] / most);
                        ch.push({ e: e, q: [up[0], up[1], z], mid: mid, z: 0, hit: 1, err: 0, bad: false, chip: true });
                    }
                });
                // 패드가 적으면 다리 자리만으로는 옆으로 세운 것도 맞는다 — 다리로 맞춘 결과에 같은 방향의 바닥 점수와 가운데 차이를 더해 함께 겨룬다
                if (ch.length) {
                    if (none()) found = []; if (n === 4 && big > P.chip.legs) ch.forEach(function (o) { var g = found.filter(function (x) { return String(x.q) === String(o.q) && !x.bad && x.hit === 1 && x.err < 0.3; })[0]; if (g) { o.mid = g.mid; o.z = g.z; } });   // 2핀 커넥터 — 방향은 바닥으로 고르되 다리가 다 맞은 자리가 있으면 그 자리로
                    found.forEach(function (g) { var k = ch.filter(function (o) { return String(o.q) === String(g.q); })[0]; g.e += k ? k.e + 2 * Math.hypot(k.mid[0] - g.mid[0], k.mid[1] - g.mid[1]) / Math.max(1, Math.min(pb[2] - pb[0], pb[3] - pb[1])) : 1; });
                    ch.forEach(function (o) { o.e += P.chip.none; }); found = found.concat(ch); found.sort(function (a, b) { return a.e - b.e; }); var dup = {}; found = found.filter(function (g) { var k = String(g.q); return dup[k] ? false : dup[k] = true; });
                }
            }
            if (!opt.led && none()) { fl = []; sinkFit(); if (fl.length) found = fl; }   // LED 가 아니면 다른 길이 모두 막혔을 때만
        }
        if (!found.length) return null; found.sort(function (a, b) { return a.e - b.e; });
        var f = found[0], r3 = function (v) { return Math.round(v * 1000) / 1000 || 0; }, pose = function (g) { return { q: g.q, off: [r3(g.mid[0]), r3(g.mid[1]), r3(g.z)] }; };
        // ① 앞뒤(또는 네 방향)가 똑같이 맞으면 1번 핀 표시로 고른다. 표시는 있는데 1번 패드를 모르거나 표시끼리 갈리면 묻는다
        var pin1 = null, near1 = function (g) { return g.q[0] === f.q[0] && g.q[1] === f.q[1] && !g.bad && g.hit >= f.hit - 0.1 && g.e - f.e < P.chip.sure; }, half = function (g) { return g.q[0] === f.q[0] && g.q[1] === f.q[1] && !g.bad && g.hit >= 0.75; }, turns = n >= P.mark.pins ? found.filter(near1) : [], clash = turns.length === 1 && found.filter(half).length > 1; if (clash) turns = found.filter(half);
        // 💡 다리 셋 이상인 LED — 표면 실장은 깎인 모서리, 꽂는 것은 테두리가 깎인 쪽이 가리키는 핀(opt.led.at) 쪽으로
        var led = null, ledUp = false, lo = opt.led; if (lo && n >= P.led.pins[0] && n <= P.led.pins[1]) {
            var pc = pads.reduce(function (a, p) { return [Math.min(a[0], p[0]), Math.min(a[1], p[1]), Math.max(a[2], p[0]), Math.max(a[3], p[1])]; }, [1e9, 1e9, -1e9, -1e9]), px = (pc[0] + pc[2]) / 2, py = (pc[1] + pc[3]) / 2, thru = pads.some(function (p) { return p[2]; }), like = found.filter(function (g) { return !g.bad && g.hit >= f.hit - 0.1 && g.e - f.e < P.mark.near; }), set = function (L) {
                L.sort(function (a, b) { return b.s - a.s; }); if (!lo.at || (L[1] && L[0].s - L[1].s < (thru ? P.led.rim : P.mark.win))) { led = false; return; } led = !!lo.sure; f = L[0].g; found = [f].concat(found.filter(function (g) { return g !== f; })); };
            if (thru) {
                var L1 = like.filter(function (g) { return g.q[0] === f.q[0] && g.q[1] === f.q[1]; }).map(function (g) { var k = pc[2] - pc[0] >= pc[3] - pc[1] ? 0 : 1, a = lo.at ? lo.at[k] - (k ? py : px) : 1; return { g: g, s: (g.mid[k] - (k ? py : px)) * (a > 0 ? -1 : 1) }; });
                if (L1.length > 1 && L1.some(function (o) { return Math.abs(o.s) > P.led.rim; })) set(L1);
            } else if (f.sunk) {   // 앞뒤로 뒤집은 것까지 네 자리 — 깎인 다리가 GND 에 오는 자리는 하나뿐이다
                var L3 = like.map(function (g) { var cc = cutCorner(pos, I, window._pcbM3dRot([g.q[0], g.q[1], 0])), c = [1, 0, -1, 0][g.q[2]], s = [0, 1, 0, -1][g.q[2]], a = lo.at || [px, py]; return { g: g, s: cc ? ((cc.at[0] * c - cc.at[1] * s) * Math.sign(a[0] - px) + (cc.at[0] * s + cc.at[1] * c) * Math.sign(a[1] - py)) / 2 : -9 }; });
                if (L3.some(function (o) { return o.s > -9; })) set(L3);
            } else {
                var ups2 = []; like.forEach(function (g) { var k = g.q[0] + ',' + g.q[1]; if (ups2.indexOf(k) < 0) ups2.push(k); });
                ups2.some(function (k) {
                    var L2 = like.filter(function (g) { return g.q[0] + ',' + g.q[1] === k; }), cc = cutCorner(pos, I, window._pcbM3dRot([L2[0].q[0], L2[0].q[1], 0])); if (!cc) return false;
                    var a = lo.at ? [(lo.at[0] - px) / Math.max(0.3, (pc[2] - pc[0]) / 2), (lo.at[1] - py) / Math.max(0.3, (pc[3] - pc[1]) / 2)] : [0, 0], la = Math.hypot(a[0], a[1]) || 1;
                    set(L2.map(function (g) { var c = [1, 0, -1, 0][g.q[2]], s = [0, 1, 0, -1][g.q[2]]; return { g: g, s: ((cc.at[0] * c - cc.at[1] * s) * a[0] + (cc.at[0] * s + cc.at[1] * c) * a[1]) / la / 1.4142 }; })); ledUp = true; if (led && cc.size < P.led.big && !lo.one) led = false; return true;
                });
            }
        }
        if (turns.length > 1 && led === null) {
            var Z = topMarks(pos, I, ends, window._pcbM3dRot([f.q[0], f.q[1], 0])), spin = function (x, y, z) { var c = [1, 0, -1, 0][z], s = [0, 1, 0, -1][z]; return [x * c - y * s, x * s + y * c]; };
            // 돌린 자리에 같은 것이 또 있으면 1번 표시가 아니다
            var M1 = Z.m.filter(function (a) { return Math.hypot(a[0], a[1]) > P.mark.away && turns.every(function (g) { var k = (g.q[2] - f.q[2] + 4) % 4; if (!k) return true; var v = spin(a[0], a[1], k); return !Z.m.some(function (o) { return o !== a && Math.hypot(o[0] - v[0], o[1] - v[1]) < P.mark.tol && Math.abs(o[2] - a[2]) < a[2] * 0.2; }); }); });
            if (M1.length && M1.length < 5) {
                if (!clash) pin1 = false; var at1 = opt.pin1 && pads.reduce(function (a, p) { return [Math.min(a[0], p[0]), Math.min(a[1], p[1]), Math.max(a[2], p[0]), Math.max(a[3], p[1])]; }, [1e9, 1e9, -1e9, -1e9]);
                if (at1) {
                    var hx = Math.max(0.3, (at1[2] - at1[0]) / 2), hy = Math.max(0.3, (at1[3] - at1[1]) / 2), p1 = [(opt.pin1[0] - (at1[0] + at1[2]) / 2) / hx, (opt.pin1[1] - (at1[1] + at1[3]) / 2) / hy], lp = Math.hypot(p1[0], p1[1]);
                    var pick = M1.map(function (a) { var r = turns.map(function (g) { var v = spin(a[0], a[1], g.q[2]); return { g: g, s: lp ? (v[0] * p1[0] + v[1] * p1[1]) / lp / Math.hypot(v[0], v[1]) : 0 }; }).sort(function (x, y) { return y.s - x.s; }); return r[0].s - r[1].s > P.mark.win ? r[0].g : null; });
                    if (!clash && M1.length > 2) pin1 = null;   // 여럿이면 무늬다
                    if (pick[0] && pick.every(function (g) { return g === pick[0]; })) { if (clash) pin1 = pick[0] === f ? null : false; else { pin1 = true; f = pick[0]; } found = [f].concat(found.filter(function (g) { return g !== f; })); }
                }
            }
        }
        // ⊖ 패드 둘인 극 있는 부품 — 모형의 극 표시를 보드의 ＋− 패드 쪽으로
        var pole = null, poleUp = false, soft = false, po = opt.pole; if (po && n === 2) {
            var ties = found.filter(function (g) { return !g.bad && g.hit >= f.hit - 0.1 && g.e - f.e < (po.kind === 'cap' || po.kind === 'led' ? 0.7 : P.chip.sure); }), ups = [];   // 캔은 옆으로 누운 것까지 보고 둥근 쪽을 위로
             ties.forEach(function (g) { var k = g.q[0] + ',' + g.q[1]; if (ups.indexOf(k) < 0) ups.push(k); });
            var dv = po.plus && po.minus ? [po.plus[0] - po.minus[0], po.plus[1] - po.minus[1]] : [pads[1][0] - pads[0][0], pads[1][1] - pads[0][1]], dl = Math.hypot(dv[0], dv[1]); dv = [dv[0] / dl, dv[1] / dl];
            ups = ups.map(function (k) {
                var g = ties.filter(function (x) { return x.q[0] + ',' + x.q[1] === k; })[0], z = (4 - g.q[2]) % 4, c = [1, 0, -1, 0][z], s = [0, 1, 0, -1][z], mk = poleMark(pos, I, ends, model.meshes, window._pcbM3dRot([g.q[0], g.q[1], 0]), [dv[0] * c - dv[1] * s, dv[0] * s + dv[1] * c]);   // 축을 모형 쪽으로 되돌린다
                if (g.sunk) { var Mu = window._pcbM3dRot([g.q[0], g.q[1], 0]), Md = window._pcbM3dRot(UPS.filter(function (u) { var A = window._pcbM3dRot([u[0], u[1], 0]); return A[2][0] * Mu[2][0] + A[2][1] * Mu[2][1] + A[2][2] * Mu[2][2] < -0.9; })[0].concat(0)), pa = (flatFeet(pos, I, ends, Mu, 2, 0.05) || {}).pit || 0, pz = (flatFeet(pos, I, ends, Md, 2, 0.05) || {}).pit || 0, cq = cutCorner(pos, I, Mu), axm = [dv[0] * c - dv[1] * s, dv[0] * s + dv[1] * c];   // 빛이 나오는 면(오목한 반사컵)이 구멍 쪽 = 아래
                    mk.lens = Math.max(pa, pz) < P.sunk.pit || Math.abs(pa - pz) < P.sunk.pit ? 0 : pa > pz ? 1 : -1; if (!mk.arrow && !mk.cut && cq) mk.cut = cq.at[0] * axm[0] + cq.at[1] * axm[1] > 0 ? 1 : -1; if (mk.arrow || mk.cut) mk.mark = 0; return { g: g, mk: mk, n: mk.lens * 4 }; }
                return { g: g, mk: mk, n: (po.kind === 'cap' && mk.round || po.kind === 'led' && mk.arrow ? 2 : 0) + (mk.top ? 1 : 0) };
            }).filter(function (o) { return o.g.e - f.e < P.chip.sure || o.n > 1; }).sort(function (a, b) { return b.n - a.n || a.g.e - b.g.e; });
            ups.some(function (o) {   // 표시가 윗면에 보이는 쪽(캔은 둥근 쪽)이 위다
                var g = o.g, mk = o.mk; if (po.kind === 'diode' && mk.tall > P.pole.tall) { pole = false; return true; }   // 세워 꽂은 다이오드는 띠의 위아래로 갈린다 — 묻는다
                var can = po.kind === 'cap' && mk.round, plus = mk.mark * (po.kind === 'diode' || can ? -1 : 1), cp = can ? mk.cut : 0;
                if (po.kind === 'led') {   // 리드형은 테두리가 깎인 쪽(패드 가운데에서 몸통이 덜 나온 쪽)이 캐소드, 칩형은 바닥 화살표·딴 모서리·띠 쪽이 캐소드
                    var bu = (g.mid[0] - (pads[0][0] + pads[1][0]) / 2) * dv[0] + (g.mid[1] - (pads[0][1] + pads[1][1]) / 2) * dv[1], tht = (pads[0][2] || (pads[0][2] == null && g.z < -0.8)) && !g.chip && !g.flat;
                    plus = tht ? (Math.abs(bu) > P.pole.bulge ? (bu > 0 ? 1 : -1) : 0) : -(mk.arrow || mk.cut); cp = tht ? 0 : -mk.mark; if (!plus && cp) soft = true;
                }
                if (!plus && !cp) return false;
                if (plus && cp && plus !== cp) { pole = false; return true; } plus = plus || cp; pole = !!(po.plus && po.minus);
                if (pole) { var q = plus > 0 ? g.q : [g.q[0], g.q[1], (g.q[2] + 2) % 4], h = found.filter(function (x) { return String(x.q) === String(q); })[0]; if (!h || h.bad || h.hit < f.hit - 0.1) { pole = false; return true; } f = h; poleUp = mk.top || (po.kind === 'led' && !!mk.arrow); if (f.sunk) poleUp = mk.lens > 0; }
                return true;
            });
        }
        // 돌려 놓아도 겉모양(과 색)이 같은 방향은 어느 쪽이든 같은 결과다 — 묻지 않는다
        var tie = f.chip || found.some(function (g) { return g.chip; }) ? P.chip.sure : f.flat ? Q.sure : P.sure * (zig ? 3 : 1), memo = {}, same = function (g) { var k = String(g.q); return k in memo ? memo[k] : memo[k] = sameShape(pos, I, ends, model.meshes, ext, pose(f), pose(g), n > P.chip.weak || n === 3 || !!opt.led || (!!opt.pole && pole === null)); };
        var alts = found.filter(function (g) { return g === f || (String(g.q) !== String(f.q) && !g.bad && g.hit >= f.hit - 0.1 && g.e < f.e + 0.8); });
        var rival = function (g) { if (g === f || String(g.q) === String(f.q)) return false; if (f.sunk && led) return false; if (led !== null && g.q[0] === f.q[0] && g.q[1] === f.q[1]) return !led; if (led !== null && ledUp) return g.e - f.e < tie && cutCorner(pos, I, window._pcbM3dRot([g.q[0], g.q[1], 0])) && !same(g); if (pole !== null && (g.q[2] - f.q[2] + 4) % 4 === 2 && g.q[0] === f.q[0] && g.q[1] === f.q[1]) return !pole || !po.sure || soft; if (poleUp && pole && g.q[0] % 2 === f.q[0] % 2 && g.q[1] % 2 === f.q[1] % 2 && g.q[0] + g.q[1] !== f.q[0] + f.q[1]) return false;   // 표시가 윗면에 보인다 — 뒤집힌 것은 아니다
            if (pin1 !== null && turns.indexOf(g) >= 0) return !pin1 || n <= P.chip.weak;   // 네 발 부품은 표시가 1번이 아닌 것도 있다(LED·수정) — 고르되 묻는다
             return g.e - f.e < tie && !same(g); };
        // alts = 핀이 맞는 다른 방향들(첫째가 고른 것) — 화면의 [다른 방향] 이 차례로 보여 준다
        var out = { q: f.q, off: pose(f).off, alts: alts.slice(0, 4).map(function (g) { var v = pose(g); v.e = g.e; return v; }), sure: f.hit >= 0.8 && !(f.sunk && !led && !(pole && poleUp)) && !f.bad && !f.loose && !(po && n === 2 && pole === null) && !found.some(rival), pin1: led === null ? pin1 : led, led: led, sunk: !!f.sunk, pole: pole, polar: !!po, hit: f.hit, miss: f.on ? pads.filter(function (p, i) { return f.on.indexOf(i) < 0; }) : null, pads: pads, n: n, err: f.err, cost: f.e, next: found[1] ? found[1].e : null };
        // 🕳 두 발 LED 의 두 패드 사이에 빛 구멍이 있다 — 렌즈를 아래(구멍 속)로 뒤집는다. 패드 축을 중심으로 돌리면 ＋− 는 그대로다. 단자의 렌즈 쪽 면이 판에 닿는다
        if (opt.hole && n === 2 && !f.sunk && po && po.kind === 'led') {
            var kx = Math.abs(pads[1][0] - pads[0][0]) >= Math.abs(pads[1][1] - pads[0][1]) ? 0 : 1, ko = 1 - kx, pm = (pads[0][ko] + pads[1][ko]) / 2, sg = [-1, -1, -1]; sg[kx] = 1;
            var rest2 = function (M) {   // 놓인 자세에서 패드 쪽 양 끝이 바닥에서 얼마나 떠 있나
                var lo = 1e9, hi = -1e9, zb = 1e9, e = [1e9, 1e9], t, al, z; for (t = 0; t < pos.length; t += 3) { al = M[kx][0] * pos[t] + M[kx][1] * pos[t + 1] + M[kx][2] * pos[t + 2]; z = M[2][0] * pos[t] + M[2][1] * pos[t + 1] + M[2][2] * pos[t + 2]; if (al < lo) lo = al; if (al > hi) hi = al; if (z < zb) zb = z; }
                for (t = 0; t < pos.length; t += 3) { al = M[kx][0] * pos[t] + M[kx][1] * pos[t + 1] + M[kx][2] * pos[t + 2]; z = M[2][0] * pos[t] + M[2][1] * pos[t + 1] + M[2][2] * pos[t + 2]; if (al < lo + (hi - lo) * 0.05) e[0] = Math.min(e[0], z); if (al > hi - (hi - lo) * 0.05) e[1] = Math.min(e[1], z); } return Math.min(e[0], e[1]) - zb; };
            var flipQ = function (q) { var A = window._pcbM3dRot(q), B = A.map(function (r, i) { return r.map(function (v) { return v * sg[i]; }); }), hit = null; UPS.some(function (u) { for (var z = 0; z < 4; z++) { var C = window._pcbM3dRot([u[0], u[1], z]); if (C.every(function (r, i) { return r.every(function (v, j) { return Math.abs(v - B[i][j]) < 0.01; }); })) { hit = [u[0], u[1], z]; return true; } } return false; }); return hit; };
            var turnOver = function (a) { var q = flipQ(a.q), z = q ? rest2(window._pcbM3dRot(q)) : 0; if (!q || z < P.sunk.gap) return null; var o = a.off.slice(); o[ko] = r3(2 * pm - o[ko]); o[2] = r3(-z); return { q: q, off: o, e: a.e }; };
            var T2 = turnOver(out), z0 = rest2(window._pcbM3dRot(out.q)); out.sunk = true;
            if (T2 && z0 < P.sunk.gap) { out.alts = out.alts.map(turnOver).filter(Boolean).concat([{ q: out.q, off: out.off }]).slice(0, 4); out.q = T2.q; out.off = T2.off; if (opt.hole === 'name') out.sure = false; }
            else if (z0 >= P.sunk.gap && !T2) { out.off = [out.off[0], out.off[1], r3(-z0)]; out.alts[0] = { q: out.q, off: out.off }; } else { out.sunk = false; out.sure = false; }   // 렌즈가 튀어나온 쪽을 모르면 묻는다
        }
        return out;
    };
    var isLed = window._pcbIsLed = function (p) { return p.kind === 'LED' || (p.kind !== 'IC' && [p.desc, p.name].some(function (x) { return x && new RegExp(P.pole.led, 'i').test(x); })); };
    /** 💡 다리 셋~여덟인 LED — 모형의 깎인 모서리(테두리)가 가리킬 핀. → { pin: 핀 이름|null, sure, one } | null
     *  공개 부호·도면 실측: 전원과 GND 를 다 가진 네 발 LED(WS2812B·SK6812·IN-PI554FCH …)는 번호 매김이 제각각이어도 깎인 모서리가 늘 GND, 여섯 발과 꽂는 LED 는 1번. 제어칩이 없는 네 발 RGB 는 제조사마다 달라(3번인 것도 있다) 1번으로 놓고 묻는다 */
    window._pcbLedOf = function (parts, info, thru) {
        if (!isLed(parts[0])) return null; var K = P.pole, vote = {}, names = null, off = false; parts.forEach(function (p) {
            var pins = (info[p.ref] || {}).pins || {}, k = Object.keys(pins); if (k.length < P.led.pins[0] || k.length > P.led.pins[1]) return; names = names || k;
            var g = k.filter(function (x) { return new RegExp(K.gnd, 'i').test(pins[x].net || ''); }), w = k.filter(function (x) { return g.indexOf(x) < 0 && new RegExp(K.pwr, 'i').test(pins[x].net || ''); });
            if (k.length === 4 && g.length === 1 && w.length === 1) vote[g[0]] = (vote[g[0]] || 0) + 1;
            if (k.length === 4 && g.length + w.length === 1 && (g[0] || w[0]) !== '2') off = true;   // 꽂는 네 발 RGB 는 둘째 다리가 공통이다 — 아니면 번호를 거꾸로 매긴 것일 수 있다
        });
        if (!names) return null; var one = ['1', 'A1', '01', 'P1', 'PIN1'].filter(function (k) { return names.indexOf(k) >= 0; })[0] || null, v = Object.keys(vote); if (thru) return { pin: one, sure: !!one && !off, one: true };
        if (names.length === 4) return v.length === 1 ? { pin: v[0], sure: true, one: false } : { pin: one, sure: false, one: true }; return { pin: one, sure: !!one && names.length >= 6, one: true };
    };
    /** ⊖ 이 자재가 극이 있는 부품인가, 보드의 어느 핀이 ＋ 인가 — row 의 부품들(L) 전부의 네트로 정한다. → { kind, plus: 핀 이름|null, minus, sure } | null
     *  다이오드: plus = 애노드, minus = 캐소드. 핀 이름(A·K·＋·−)이 먼저, 다음은 GND 에 물린 핀(콘덴서·LED 는 −, 다이오드는 애노드), LED 는 전원에 물린 핀(＋). 다이오드는 1번이 풋프린트마다 애노드·캐소드로 갈린다(실측) — 번호로 정하지 않는다 */
    window._pcbPoleOf = function (parts, info) {
        var K = P.pole, p0 = parts[0], txt = [p0.desc, p0.name, (info[p0.ref] || {}).type, (info[p0.ref] || {}).decal].filter(Boolean).join(' | '), is = function (r) { return new RegExp(r, 'i').test(txt); };
        if (is(K.not)) return null; var kind = isLed(p0) ? 'led' : is(K.tant) ? 'tant' : p0.kind === '전해 커패시터' || is(K.cap) ? 'cap' : p0.kind === '다이오드' || is(K.diode) ? 'diode' : null; if (!kind) return null;
        var vote = {}, names = null; parts.forEach(function (p) {
            var pins = (info[p.ref] || {}).pins || {}, k = Object.keys(pins); if (k.length !== 2) return; names = names || k;
            var plus = k.filter(function (x) { return /^(A|ANODE|\+|P|POS)$/i.test(x); })[0], minus = k.filter(function (x) { return /^(K|C|CATHODE|-|N|NEG)$/i.test(x); })[0]; if (plus && minus) { vote[plus] = (vote[plus] || 0) + 100; return; }
            var g = k.filter(function (x) { return new RegExp(K.gnd, 'i').test(pins[x].net || ''); }); if (g.length !== 1) { if (kind !== 'led') return; var w = k.filter(function (x) { return new RegExp(K.pwr, 'i').test(pins[x].net || ''); }); if (w.length === 1) vote[w[0]] = (vote[w[0]] || 0) + 1; return; }   // LED 는 전원에 물린 핀이 애노드
            var o = k[0] === g[0] ? k[1] : k[0], v = kind === 'diode' ? g[0] : o; vote[v] = (vote[v] || 0) + 1;
        });
        if (!names) return { kind: kind, plus: null, minus: null, sure: false };
        var a = vote[names[0]] || 0, b = vote[names[1]] || 0, hi = Math.max(a, b), lo = Math.min(a, b);
        if (hi && lo < hi * 0.34) { var pl = a > b ? names[0] : names[1]; return { kind: kind, plus: pl, minus: pl === names[0] ? names[1] : names[0], sure: !lo }; }
        if (!hi && kind !== 'diode' && names.indexOf('1') >= 0) return { kind: kind, plus: '1', minus: names[0] === '1' ? names[1] : names[0], sure: false };   // 콘덴서·LED 는 1번이 ＋ 인 것이 관례(사내 보드 세 개 모두) — 그래도 묻는다
        return { kind: kind, plus: null, minus: null, sure: false };
    };
    /** 3D 화면 m 의 자재 한 줄(row, js/122)에 모형을 맞춘다 → _pcbPinFit 결과 | null(패드 자리를 모르거나 안 맞음) */
    window._pcbM3dAuto = function (m, row, model) {
        var info = m.pcb && m.pcb.parts, L = m.list(), best = null; if (!info) return null; var mine = L.filter(function (x) { return row.refs.indexOf(x.ref) >= 0 && !x.mark; }), pol = mine.length ? window._pcbPoleOf(mine, info) : null;
        row.refs.slice(0, 4).some(function (ref) {
            var p = L.filter(function (x) { return x.ref === ref && !x.mark; })[0], q = info[ref]; if (!p || !q) return false;
            var xy = Object.keys(q.pins || {}).map(function (k) { return q.pins[k]; }).filter(function (z) { return z && z.x != null; }).map(function (z) { return [z.x, z.y, z.b]; }); if (q.padList && q.padList.length > xy.length) xy = q.padList.map(function (d) { return [d[0], d[1], d[2] && d[3] ? d : null]; });
            if (xy.length < 2) return false;
            var R = window._pcbM3dPlace({ x: p.ax, y: p.ay, dir: p.adir, side: p.side }, 0).R, uv = function (x, y) { x -= p.ax; y -= p.ay; return [R[0][0] * x + R[1][0] * y, R[0][1] * x + R[1][1] * y]; };
            var H = m.board.holes || [], at = function (x, y) { return H.filter(function (h) { return Math.hypot(h.x - x, h.y - y) < 0.2; })[0]; };
            var posts = H.filter(function (h) { return h.np && h.ref === ref; }).map(function (h) { return uv(h.x, h.y); }), pads = xy.filter(function (a) { var h = at(a[0], a[1]); return !(h && h.np); }).map(function (a) { var c = uv(a[0], a[1]), b = a[2], q = b && uv(b[0], b[1]), sw = Math.abs(R[0][0]) < 0.5; return [c[0], c[1], H.length ? !!at(a[0], a[1]) : undefined, 0, b ? [q[0], q[1], sw ? b[3] : b[2], sw ? b[2] : b[3]] : null]; });
            var one = q.pins && ['1', 'A1', '01', 'P1', 'PIN1'].map(function (k) { return q.pins[k]; }).filter(function (z) { return z && z.x != null; })[0];
            if (pads.length < 2) return false; var know = p.conn || !p.padsOnly, lw = p.m3d ? p.draw : [p.sizeL, p.sizeW], sz = !lw ? null : p.dirLong === 'v' ? [lw[1], lw[0]] : lw;   // 이미 3D 를 등록한 부품의 크기는 그 모형에서 온 것 — 도면 외형으로 본다
            var at2 = function (k) { var z = k && q.pins && q.pins[k]; return z && z.x != null ? uv(z.x, z.y) : null; };
            var hole = null; if (isLed(p) && pads.length <= P.led.pins[1]) {   // 빛 구멍은 고정 구멍이 아니다
                var pb2 = pads.reduce(function (a, q) { return [Math.min(a[0], q[0]), Math.min(a[1], q[1]), Math.max(a[2], q[0]), Math.max(a[3], q[1])]; }, [1e9, 1e9, -1e9, -1e9]), hm = [(pb2[0] + pb2[2]) / 2, (pb2[1] + pb2[3]) / 2], hs = Math.max(pb2[2] - pb2[0], pb2[3] - pb2[1]), mid2 = function (a) { return Math.hypot(a[0] - hm[0], a[1] - hm[1]) < hs * P.sunk.off; };
                hole = H.concat(m.board.cuts || []).some(function (h) { return h.d >= P.sunk.hole && mid2(uv(h.x, h.y)); }) ? true : new RegExp(P.sunk.name, 'i').test([p.desc, p.name, q.decal, q.type, q.foot].join(' ')) ? 'name' : null; if (hole === true) posts = posts.filter(function (a) { return !mid2(a); });
            }
            var led = window._pcbLedOf(mine, info, pads.some(function (a) { return a[2]; }));
            var r = window._pcbPinFit(model, pads, { posts: posts, hole: hole, pole: pol && pads.length === 2 ? { kind: pol.kind, sure: pol.sure, plus: at2(pol.plus), minus: at2(pol.minus) } : null, pin1: one ? uv(one.x, one.y) : null, led: led ? { at: at2(led.pin), sure: led.sure, one: led.one } : null, ctr: know ? p.off0 : null, size: know ? sz : null, h: p.src !== 'est' && !p.m3d ? p.h : 0 });
            if (r && (!best || r.cost < best.cost - 0.05)) best = r; return !!(r && r.sure);
        });
        return best;
    };
})();
