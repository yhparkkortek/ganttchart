// 🟩 STEP 에 배선·비아·실크까지 (2026-12-18 사용자 요청 "STEP 으로 변경했는데 왜 똑같이 안나오고 부품만 — 패턴·VIA 등 모든 정보가 나와야")
//   STEP(AP214)은 그림을 못 담는다 → 도면의 동박·실크를 얇은 솔리드로 세우고, 구멍(비아·핀 구멍)은 판에 진짜로 뚫는다.
//   📦 STEP 저장의 '배선·비아·실크 포함'(js/94)일 때만 — 기구 검토용 기본 STEP 은 예전처럼 판·부품만(파일이 몇 배 커진다).
//   동박·실크는 두께 없는 면(STEP 의 면 모델)으로 — 0.035 mm 옆면까지 세우면 꼭짓점마다 4배라 보드 하나가 90~125 MB 였다(실측).
//   보이는 면만: 윗면·아랫면 동박(마스크 덮인 배선·면 = 연두, 패드 = 금색), 실크(흰색), 구멍. 안쪽 동박·마스크·페이스트는 안 넣는다.
//   층마다 그림으로 그린 뒤(화면과 같은 규칙 — 거버 지우기·매크로까지) 칠한 곳의 윤곽을 다각형으로 — 선마다 세우면 7만 조각·수백 MB 였다(실측). 윤곽은 tolPx 칸 안에서 다듬는다.
//   두께·색·상한은 PCB_STEP_CU(데이터). 그리는 곳 js/122 _pcbStepOfMount(look 'cu'), 자료는 js/115 의 도면 층(info._layers).
(function () {
    'use strict';
    var P = window.PCB_STEP_CU = window.PCB_STEP_CU || {
        cu: 0.035, silk: 0.015,                                  // 두께(mm)
        rgb: { trace: [0.29, 0.62, 0.3], pad: [0.86, 0.69, 0.32], silk: [0.96, 0.96, 0.94] },
        minHole: 0.1, viaDrill: 0.5,                             // 판에 뚫는 가장 작은 구멍 · 비아 구멍 = 비아 지름 × viaDrill(구멍 크기를 모를 때)
        pxPerMm: 25, maxPx: 16e6, tolPx: 1.2, minArea: 0.003       // 층을 그리는 해상도(mm 당 칸·최대 칸 수) · 윤곽을 줄이는 허용(칸) · 이보다 작은 조각(mm²)은 버림
    };
    var KIND = { tcu: ['cu', 't'], bcu: ['cu', 'b'], tsilk: ['silk', 't'], bsilk: ['silk', 'b'] };
    var classOf = function (l) {   // → [종류, 면] | null
        if (l.neg) return null;
        if (KIND[l.kind]) return KIND[l.kind];
        if (l.role === 'via') return ['via', ''];
        if ((l.role === 'cu' || l.role === 'pour' || l.role === 'pad') && (l.side === 't' || l.side === 'b')) return [l.role === 'pad' ? 'pad' : 'cu', l.side];
        if (l.role === 'silk' && (l.side === 't' || l.side === 'b')) return ['silk', l.side];
        return null;
    };
    var inPoly = function (x, y, O) { var c = false; for (var i = 0, j = O.length - 1; i < O.length; j = i++) if ((O[i][1] > y) !== (O[j][1] > y) && x < (O[j][0] - O[i][0]) * (y - O[i][1]) / (O[j][1] - O[i][1]) + O[i][0]) c = !c; return c; };
    var segD = function (x, y, a, b) { var dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy, t = L ? Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / L)) : 0; return Math.hypot(x - a[0] - t * dx, y - a[1] - t * dy); };
    var strokes = function (txt, x, y, h, mir) {   // 획 글꼴(js/120 PCB_STROKE_FONT) → 선 목록, 가운데 맞춤
        var F = window.PCB_STROKE_FONT || {}, k = h / 20, adv = 13 * k, s = String(txt || '').toUpperCase(), w = s.length * adv - 3 * k, out = [];
        for (var i = 0; i < s.length; i++) { var g = F[s[i]]; if (!g) continue; g.split('|').forEach(function (st) { var pts = st.trim().split(/\s+/).map(function (q) { var v = q.split(','), u = -w / 2 + i * adv + (+v[0]) * k; return [x + (mir ? -u : u), y - h / 2 + (+v[1]) * k]; }); if (pts.length > 1) out.push(pts); }); }
        return out;
    };
    // 층 하나를 그림으로 그린 뒤(지우기·매크로까지 화면과 같이) 칠한 곳의 윤곽을 따라 다각형으로 — 겹친 선·패드가 한 덩어리가 되어 조각·꼭짓점이 크게 준다
    var paint = function (g, p, X, Y, k) {
        var ring = function (r) { r.forEach(function (q, i) { if (i) g.lineTo(X(q[0]), Y(q[1])); else g.moveTo(X(q[0]), Y(q[1])); }); g.closePath(); };
        g.globalCompositeOperation = p.clear ? 'destination-out' : 'source-over';
        if (p.t === 'path') { var w = Math.max(p.w || 0, 0) * k; if (w < 0.6) w = 0.6; g.lineWidth = w; g.lineCap = p.sq ? 'square' : 'round'; g.lineJoin = 'round'; g.beginPath(); p.pts.forEach(function (q, i) { if (i) g.lineTo(X(q[0]), Y(q[1])); else g.moveTo(X(q[0]), Y(q[1])); }); if (p.pts.length === 1) g.lineTo(X(p.pts[0][0]) + 0.01, Y(p.pts[0][1])); g.stroke(); }
        else if (p.t === 'fill') { g.beginPath(); ring(p.pts); (p.holes || []).forEach(ring); g.fill('evenodd'); if (p.pour && p.w) { g.lineWidth = p.w * k; g.lineJoin = 'round'; g.stroke(); } }
        else if (p.t === 'flash') {
            var a = p.a || {}, q = a.p || [0.5], w2 = q[0] * k, h2 = (q[1] || q[0]) * k, x = X(p.x), y = Y(p.y); g.beginPath();
            if (a.t === 'R') g.rect(x - w2 / 2, y - h2 / 2, w2, h2);
            else if (a.t === 'O') { var r = Math.min(w2, h2) / 2; g.lineWidth = r * 2; g.lineCap = 'round'; g.moveTo(x - w2 / 2 + r, y - h2 / 2 + r); g.lineTo(x + w2 / 2 - r, y + h2 / 2 - r + 1e-3); g.stroke(); return; }
            else if (a.t === 'P') { var nv = Math.max(3, q[1] | 0); for (var j = 0; j < nv; j++) { var an = ((q[2] || 0) + j * 360 / nv) * Math.PI / 180; g[j ? 'lineTo' : 'moveTo'](x + w2 / 2 * Math.cos(an), y - w2 / 2 * Math.sin(an)); } g.closePath(); }
            else if (a.t === 'M') { (a._sh || []).forEach(function (s) { if (!s.clear) ring(s.pts.map(function (v) { return [p.x + v[0], p.y + v[1]]; })); }); }
            else g.arc(x, y, w2 / 2, 0, Math.PI * 2);
            g.fill();
        }
    };
    // 칠한 칸(알파 > 127)의 경계 → 고리들(격자 좌표, y 는 위가 +). 바깥 = 반시계, 구멍 = 시계
    var trace = function (A, W, H) {
        var V = W + 1, on = function (x, y) { return x >= 0 && y >= 0 && x < W && y < H && A[((H - 1 - y) * W + x) * 4 + 3] > 127; };   // y = 아래에서 위
        var o1 = new Int32Array(V * (H + 1)).fill(-1), o2 = new Int32Array(V * (H + 1)).fill(-1), add = function (a, b) { if (o1[a] < 0) o1[a] = b; else o2[a] = b; }, x, y;
        for (y = 0; y < H; y++) for (x = 0; x < W; x++) {
            if (!on(x, y)) continue; var v = y * V + x;
            if (!on(x, y - 1)) add(v, v + 1); if (!on(x + 1, y)) add(v + 1, v + 1 + V); if (!on(x, y + 1)) add(v + V + 1, v + V); if (!on(x - 1, y)) add(v + V, v);
        }
        var loops = [];
        for (var s = 0; s < o1.length; s++) {
            while (o1[s] >= 0) {
                var L = [], a = s, pd = -1, guard = 0;
                do {
                    var c1 = o1[a], c2 = o2[a], nx;
                    if (c2 >= 0 && pd >= 0) {   // 갈림길(대각선으로 닿은 칸) — 왼쪽으로 돈다(칸끼리 이어 본다)
                        var d1 = c1 - a, lt = { 1: V, [V]: -1, [-1]: -V, [-V]: 1 }[pd]; nx = d1 === lt ? c1 : c2;
                    } else nx = c1;
                    if (nx === c1) { o1[a] = o2[a]; o2[a] = -1; } else o2[a] = -1;
                    L.push(a); pd = nx - a; a = nx;
                } while (a !== s && ++guard < 5e6);
                loops.push(L);
            }
        }
        return loops.map(function (L) { return L.map(function (v) { return [v % V, Math.floor(v / V)]; }); });
    };
    var simplify = function (P, tol) {   // 꺾인 점만 남기고 → 허용 거리 안에서 줄임(닫힌 고리)
        var Q = P.filter(function (q, i) { var a = P[(i + P.length - 1) % P.length], c = P[(i + 1) % P.length]; return (q[0] - a[0]) * (c[1] - q[1]) - (q[1] - a[1]) * (c[0] - q[0]) !== 0; });
        if (Q.length < 4) return Q;
        var keep = new Uint8Array(Q.length), st = [], dp = function (i0, j0) {
            st.push(i0, j0);
            while (st.length) {
                var j = st.pop(), i = st.pop(), a = Q[i], b = Q[j % Q.length], dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1, mx = -1, mi = -1;
                for (var k2 = i + 1; k2 < j; k2++) { var q = Q[k2 % Q.length], d = Math.abs((q[0] - a[0]) * dy - (q[1] - a[1]) * dx) / L; if (d > mx) { mx = d; mi = k2; } }
                if (mx > tol) { keep[mi % Q.length] = 1; st.push(i, mi, mi, j); }
            }
        };
        var far = 0, d0 = 0; Q.forEach(function (q, i) { var d = Math.hypot(q[0] - Q[0][0], q[1] - Q[0][1]); if (d > d0) { d0 = d; far = i; } });
        keep[0] = keep[far] = 1; dp(0, far); dp(far, Q.length);
        return Q.filter(function (q, i) { return keep[i]; });
    };
    var sarea = function (p) { var s = 0; for (var i = 0, j = p.length - 1; i < p.length; j = i++) s += (p[j][0] - p[i][0]) * (p[j][1] + p[i][1]); return s / 2; };
    /** 3D 화면(m) → { solids:[…](도면 좌표 mm), holes:[{x,y,r}](판에 뚫을 것), n } — js/122 가 원점을 옮긴다 */
    window._pcbStepCopper = function (m) {
        var info = m.pcb || m.stepInfo, ls = info && info._layers, b = m.board, th = b.th, O = b.outline, n = { trace: 0, pad: 0, silk: 0, via: 0, hole: 0, pts: 0, cut: [] }, out = [];
        if (!ls) return null;
        // 1) 구멍 — 판 안·가장자리와 안 닿고·서로 안 겹치는 것만(겹치면 STEP 판이 깨진다)
        var cand = (b.holes || []).map(function (h) { return { x: h.x, y: h.y, r: h.d / 2 }; });
        ls.forEach(function (l) { if (l.role === 'via') l.prims.forEach(function (p) { if (p.t === 'flash' && p.a && p.a.p) cand.push({ x: p.x, y: p.y, r: p.a.p[0] * P.viaDrill / 2, via: 1 }); }); });
        var G = {}, cell = 2, key = function (x, y) { return Math.floor(x / cell) + ',' + Math.floor(y / cell); }, holes = [];
        cand.sort(function (p, q) { return q.r - p.r; }).forEach(function (h) {
            if (!(h.r * 2 >= P.minHole) || !inPoly(h.x, h.y, O)) return;
            for (var i = 0, j = O.length - 1; i < O.length; j = i++) if (segD(h.x, h.y, O[j], O[i]) < h.r + 0.05) return;
            var cx = Math.floor(h.x / cell), cy = Math.floor(h.y / cell), hit = false;
            for (var a = -2; a <= 2 && !hit; a++) for (var c = -2; c <= 2 && !hit; c++) (G[(cx + a) + ',' + (cy + c)] || []).forEach(function (o) { if (Math.hypot(o.x - h.x, o.y - h.y) < o.r + h.r + 0.02) hit = true; });
            if (hit) return; (G[key(h.x, h.y)] = G[key(h.x, h.y)] || []).push(h); holes.push(h); if (h.via) n.via++;
        });
        n.hole = holes.length;
        // 2) 묶음 — 면 × (배선·면 / 패드 / 실크). 거버 동박 층의 점(flash)은 패드, 선·면은 배선
        var grp = {}, g2 = function (k) { return grp[k] = grp[k] || []; };
        ls.forEach(function (l) {
            var c = classOf(l); if (!c) return;
            (c[0] === 'via' ? ['t', 'b'] : [c[1]]).forEach(function (side) {
                l.prims.forEach(function (p) {
                    if (p.hidden || p.t === 'mark') return;
                    if (c[0] === 'silk') { if (p.t === 'text') { if (p.txt) strokes(p.txt, p.x, p.y, p.h || 1, side === 'b').forEach(function (s) { g2('silk' + side).push({ t: 'path', pts: s, w: Math.max(0.12, (p.h || 1) * 0.12) }); }); } else g2('silk' + side).push(p); return; }
                    if (p.t === 'text') return;
                    if (p.clear) { g2('trace' + side).push(p); g2('pad' + side).push(p); return; }
                    g2((c[0] === 'pad' || (p.t === 'flash' && c[0] !== 'via') ? 'pad' : 'trace') + side).push(p);
                });
            });
        });
        // 3) 그림 → 윤곽 → 솔리드
        var bb = b.bbox, mg = 0.5, x0 = bb[0] - mg, y0 = bb[1] - mg, wmm = bb[2] - bb[0] + mg * 2, hmm = bb[3] - bb[1] + mg * 2;
        var k = Math.min(P.pxPerMm, Math.sqrt(P.maxPx / (wmm * hmm)), 16000 / Math.max(wmm, hmm)), W = Math.ceil(wmm * k), H = Math.ceil(hmm * k);
        var cv = document.createElement('canvas'); cv.width = W; cv.height = H; var g = cv.getContext('2d', { willReadFrequently: true });
        var X = function (x) { return (x - x0) * k; }, Y = function (y) { return (y0 + hmm - y) * k; }, tol = P.tolPx;
        ['trace', 'pad', 'silk'].forEach(function (kind) {
            ['t', 'b'].forEach(function (side) {
                var list = grp[kind + side]; if (!list || !list.length) return;
                g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, W, H); g.fillStyle = g.strokeStyle = '#000';
                list.forEach(function (p) { paint(g, p, X, Y, k); });
                if (kind !== 'silk') { g.globalCompositeOperation = 'destination-out'; g.beginPath(); holes.forEach(function (h) { g.moveTo(X(h.x) + h.r * k, Y(h.y)); g.arc(X(h.x), Y(h.y), h.r * k, 0, Math.PI * 2); }); g.fill(); }
                g.globalCompositeOperation = 'destination-in'; g.beginPath(); O.forEach(function (q, i) { g[i ? 'lineTo' : 'moveTo'](X(q[0]), Y(q[1])); }); g.closePath(); g.fill();   // 판 밖(도면 틀)은 버린다
                var loops = trace(g.getImageData(0, 0, W, H).data, W, H).map(function (L) { return simplify(L, tol).map(function (q) { return [x0 + q[0] / k, y0 + hmm - (H - q[1]) / k]; }); }).filter(function (L) { return L.length >= 3 && Math.abs(sarea(L)) > P.minArea; });
                var outs = loops.filter(function (L) { return sarea(L) > 0; }).map(function (L) { var bx = L.reduce(function (a, q) { return [Math.min(a[0], q[0]), Math.min(a[1], q[1]), Math.max(a[2], q[0]), Math.max(a[3], q[1])]; }, [1e18, 1e18, -1e18, -1e18]); return { pts: L, bx: bx, a: sarea(L), hs: [] }; });
                outs.sort(function (p, q) { return p.a - q.a; });   // 작은 바깥부터 — 구멍은 그것을 감싼 가장 작은 바깥에
                loops.forEach(function (L) {
                    if (sarea(L) > 0) return; var q = L[0];
                    for (var i = 0; i < outs.length; i++) { var o = outs[i]; if (q[0] >= o.bx[0] && q[0] <= o.bx[2] && q[1] >= o.bx[1] && q[1] <= o.bx[3] && inPoly(q[0] + 1e-4, q[1] + 1e-4, o.pts)) { o.hs.push(L); return; } }
                });
                var z = zOf(kind, side), rgb = P.rgb[kind];
                outs.forEach(function (o) { out.push({ name: kind.toUpperCase() + ' ' + side.toUpperCase(), rgb: rgb, pts: o.pts, pholes: o.hs.length ? o.hs : null, z0: z[0], z1: z[1], down: side === 'b' }); n[kind]++; n.pts += o.pts.length + o.hs.reduce(function (s, h) { return s + h.length; }, 0); });
            });
        });
        cv.width = cv.height = 1;
        return { solids: out, holes: holes, n: n };
        function zOf(kind, side) { var t = kind === 'silk' ? P.silk : kind === 'pad' ? P.cu + 0.005 : P.cu, base = kind === 'silk' ? P.cu : 0; return side === 'b' ? [-base - t, -base] : [th + base, th + base + t]; }
    };
})();
