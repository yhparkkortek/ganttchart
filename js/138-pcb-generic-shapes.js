// 🧲 인덕터 · 크리스탈 범용 모양 (2026-12-17 사용자 요청 "인덕터, 크리스탈도 범용 자재로 모양 잡아줘")
//   제조사마다 다른 파워 인덕터와 크리스탈은 KiCad 규격 모양(js/129)에 안 걸려 상자로 섰다 → 크기(BOM 내역·품번·도면 외형)에 맞춰 그 종류의 흔한 모양으로 그린다. AI·내려받기 없음.
//   인덕터: drum(네모 페라이트 + 둥근 심) · mold(몰드형, 옆 단자) · wound(작은 칩 권선 — 구리선이 보인다) · multi(공통모드 등 단자 넷 이상)
//   크리스탈: smd(세라믹 + 금속 뚜껑) · can(금속 캔 + 받침, HC-49/SMD)
//   실물 그대로는 아니다 — 크기·종류만 맞춘 대표 모양. 올린 3D 파일(js/124)과 규격 모양(js/129)이 늘 먼저. 조각 모양은 js/121 `_pcbConnGeo` 와 같아 📦 STEP 에도 그대로 들어간다.
(function () {
    'use strict';
    var P = window.PCB_GEN3D = window.PCB_GEN3D || {
        color: { ferrite: '#5d6064', core: '#74777b', groove: '#2c2e31', mold: '#3d4045', wire: '#b8703a', ceramic: '#3a3633', base: '#26282b', metal: '#c9ced4', lid: '#c6cbd1', gold: '#d8b04c' },
        mold: 'SMSA|SPI-|\\bSPM|PCMB|PCMC|IHLP|\\bXAL|\\bXEL|\\bMPL|MOLD|\\bFXL|\\bHCI',   // 몰드형으로 볼 품번·내역
        chipMax: 2.2,                                     // 이보다 작은 것은 칩(비드·적층) — 규격 모양(js/129)에 맡긴다
        woundMax: 4.6,                                    // 긴 쪽이 이보다 작고 네모가 아니면 칩 권선형
        skip: 'BEAD|^\\s*TRANS|TRANSFORMER|TOROID',           // 이 말이 있으면 손대지 않는다
        // SMD 크리스탈 규격 크기 [긴 쪽, 짧은 쪽, 높이] — 높이를 어디서도 못 찾을 때
        xtal: [[1.6, 1.2, 0.35], [2, 1.6, 0.5], [2.5, 2, 0.55], [3.2, 2.5, 0.7], [5, 3.2, 1.1], [6, 3.5, 1.1], [7, 5, 1.3], [11.4, 4.7, 4.2], [12.3, 4.8, 4.2]]
    };
    // 도면 외형(L×W)이 그 크기의 부품인가 — 외형선에 패드까지 든 풋프린트가 많아 긴 쪽은 넉넉히
    var fits = function (L, W, l, w) { return W > w * 0.8 - 0.1 && W < w * 1.25 + 0.2 && L > l * 0.85 && L < l * 1.42 + 0.2; };
    /** BOM 내역에 크기가 없을 때 — 품번의 네 자리(6045 = 6.0×6.0×4.5 · 0620 = 6×6×2.0 · 1280 = 12×12×8.0)나 크리스탈 규격표. 도면 외형과 맞을 때만 → { l, w, h } | null */
    window._pcbGenDims = function (label, txt, w, d) {
        var L = Math.max(w, d), W = Math.min(w, d), hit = null;
        if (label === '크리스털') { P.xtal.forEach(function (x) { if (fits(L, W, x[0], x[1])) { var e = Math.abs(L - x[0]) * 0.5 + Math.abs(W - x[1]); if (!hit || e < hit.e) hit = { l: x[0], w: x[1], h: x[2], e: e }; } }); return hit; }
        if (label !== '트랜스·코일') return null;
        String(txt || '').replace(/([A-Za-z)])[-_]?(\d{2})(\d{2})(?!\d)/g, function (a, p, s, h) {
            var n = +s, size = s[0] === '0' || (n >= 10 && n <= 22) ? n : n / 10, hh = +h / 10; if (hit || !(hh >= 0.6 && hh <= size * 1.2)) return a;
            if (fits(L, W, size, size)) hit = { l: size, w: size, h: hh }; return a;
        });
        return hit;
    };
    var cham = function (u, v, c, z0, z1, col) { return { g: [[-u + c, -v], [u - c, -v], [u, -v + c], [u, v - c], [u - c, v], [-u + c, v], [-u, v - c], [-u, -v + c]], z: [z0, z1], c: col }; };
    var pill = function (u, v, z0, z1, col) {   // 긴 쪽이 u 인 알약(끝이 둥근) 기둥
        var r = v, a = [], k; for (k = 0; k <= 8; k++) { var t = -Math.PI / 2 + k * Math.PI / 8; a.push([u - r + r * Math.cos(t), r * Math.sin(t)]); } for (k = 0; k <= 8; k++) { t = Math.PI / 2 + k * Math.PI / 8; a.push([-u + r + r * Math.cos(t), r * Math.sin(t)]); } return { g: a, z: [z0, z1], c: col };
    };
    var turn = function (S) { return S.map(function (o) { if (o.b) return { b: [-o.b[4], o.b[0], o.b[2], -o.b[1], o.b[3], o.b[5]], c: o.c }; if (o.g) return { g: o.g.map(function (q) { return [-q[1], q[0]]; }), z: o.z, c: o.c }; return { z: [-o.z[1], o.z[0], o.z[2], o.z[3], o.z[4]], c: o.c }; }); };
    /** → { type, shape:[조각…] } | null. c = { label, desc, name, pads:[[u,v]…](부품 가운데 기준) }, sx·sy = 판 위 크기, h = 높이 */
    window._pcbGenShape = function (c, sx, sy, h) {
        var K = P.color, txt = String(c.desc || '').replace(/=\s*/g, '') + ' ' + String(c.name || ''), pads = c.pads || [], L = Math.max(sx, sy), W = Math.min(sx, sy), S = [], type = ''; if (!(L > 0.9 && W > 0.4 && h > 0.2) || new RegExp(P.skip, 'i').test(txt)) return null;
        // 단자가 늘어선 방향 — 패드 둘이면 패드로, 모르면 긴 쪽
        var du = 0, dv = 0; pads.forEach(function (a) { pads.forEach(function (b) { du = Math.max(du, Math.abs(a[0] - b[0])); dv = Math.max(dv, Math.abs(a[1] - b[1])); }); });
        var alongU = pads.length === 2 ? du >= dv : sx >= sy;
        if (c.label === '크리스털') {
            alongU = sx >= sy; var U = L / 2, V = W / 2;
            if (h > 2 && L > 7) {   // 금속 캔 — 플라스틱 받침 + 테두리 + 알약 캔 + 양 끝 리드
                type = 'can'; var bz = Math.min(0.8, h * 0.2), cu = U * 0.93, cv = V * 0.9;
                S.push({ b: [-U, -V, 0.05, U, V, bz], c: K.base }, pill(cu, cv, bz, bz + h * 0.1, K.metal), pill(cu * 0.95, cv * 0.88, bz + h * 0.1, h, K.lid)); [-1, 1].forEach(function (s) { S.push({ b: s < 0 ? [-U - 0.45, -0.3, 0, -U + 0.6, 0.3, 0.18] : [U - 0.6, -0.3, 0, U + 0.45, 0.3, 0.18], c: K.metal }); });
            } else {   // 세라믹 통 + 금속 뚜껑 + 네 귀 단자
                type = 'smd'; var z1 = h * 0.72, m = Math.min(0.22, W * 0.09), t = [L * 0.36, W * 0.36];
                S.push(cham(U, V, Math.min(0.2, W * 0.07), 0.03, z1, K.ceramic), cham(U - m, V - m, Math.min(0.15, W * 0.06), z1, z1 + h * 0.06, K.gold), cham(U - m * 1.5, V - m * 1.5, Math.min(0.15, W * 0.06), z1 + h * 0.06, h, K.lid));
                (pads.length === 2 ? [[-1, 0], [1, 0]] : [[-1, -1], [1, -1], [1, 1], [-1, 1]]).forEach(function (q) { var a = q[0] < 0 ? [-U - 0.02, -U + t[0]] : [U - t[0], U + 0.02], b = !q[1] ? [-V * 0.8, V * 0.8] : q[1] < 0 ? [-V - 0.02, -V + t[1]] : [V - t[1], V + 0.02]; S.push({ b: [a[0], b[0], 0, a[1], b[1], Math.min(0.2, h * 0.28)], c: K.gold }); });
            }
            return { type: type, shape: alongU ? S : turn(S) };
        }
        if (c.label !== '트랜스·코일') return null;
        if (L < P.chipMax) return null;
        // u = 단자 방향으로 놓고 그린 뒤, 세로면 돌린다
        var A = (alongU ? sx : sy) / 2, B = (alongU ? sy : sx) / 2, M = Math.min(A, B);
        if (pads.length > 2) {   // 단자 넷 이상 — 패드 자리마다 작은 단자(돌리지 않고 그대로)
            type = 'multi'; A = sx / 2; B = sy / 2; alongU = true;
            S.push(cham(A, B, M * 0.08, 0.04, h * 0.3, K.ferrite), { b: [-A * 0.8, -B * 0.8, h * 0.3, A * 0.8, B * 0.8, h * 0.72], c: K.wire }, cham(A, B, M * 0.08, h * 0.72, h, K.ferrite));
            pads.forEach(function (p) { var r = Math.min(0.35, M * 0.3), u = Math.max(-A + r, Math.min(A - r, p[0])), v = Math.max(-B + r, Math.min(B - r, p[1])); S.push({ b: [u - r - 0.02, v - r - 0.02, 0, u + r + 0.02, v + r + 0.02, h * 0.31], c: K.metal }); });
        } else if (new RegExp(P.mold, 'i').test(txt)) {
            type = 'mold'; var e = Math.min(0.25, M * 0.08); S.push(cham(A, B, e, 0.08, h - e, K.mold), cham(A - e, B - e, e, h - e, h, K.mold));
            [-1, 1].forEach(function (s) { var b = B * 0.5, g = function (x0, x1, z0, z2) { S.push({ b: s < 0 ? [-x1, -b, z0, -x0, b, z2] : [x0, -b, z0, x1, b, z2], c: K.metal }); }; g(A - 0.02, A + 0.13, 0, h * 0.55); g(A - Math.max(0.6, A * 0.3), A + 0.13, 0, 0.12); });
        } else if (L < P.woundMax && L / W > 1.12) {
            type = 'wound'; S.push(cham(A, B, M * 0.06, 0.02, h * 0.28, K.ferrite), { b: [-A * 0.82, -B * 0.82, h * 0.28, A * 0.82, B * 0.82, h * 0.74], c: K.wire }, cham(A, B, M * 0.06, h * 0.74, h, K.core));
            [-1, 1].forEach(function (s) { S.push({ b: s < 0 ? [-A - 0.03, -B - 0.02, 0, -A * 0.62, B + 0.02, h * 0.3] : [A * 0.62, -B - 0.02, 0, A + 0.03, B + 0.02, h * 0.3], c: K.metal }); });
        } else {   // 네모 페라이트 안에 둥근 심 — 위에서 보면 홈이 둥글게 보인다
            type = 'drum'; var d = Math.max(0.03, h * 0.015), tb = Math.min(0.5, h * 0.2);
            S.push(cham(A, B, M * 0.22, 0.06, h - d * 2, K.ferrite), { z: [0, 0, M * 0.9, h - d * 2, h - d], c: K.groove }, { z: [0, 0, M * 0.78, h - d, h], c: K.core });
            [-1, 1].forEach(function (s) { var b = B * 0.62; S.push({ b: s < 0 ? [-A - 0.05, -b, 0, -A * 0.6, b, 0.1] : [A * 0.6, -b, 0, A + 0.05, b, 0.1], c: K.metal }, { b: s < 0 ? [-A - 0.05, -b, 0, -A + 0.02, b, tb] : [A - 0.02, -b, 0, A + 0.05, b, tb], c: K.metal }); });
        }
        return { type: type, shape: alongU ? S : turn(S) };
    };
})();
