// 🧩 블록 다이어그램 그리기 (2026-12-08 사용자 요청 — "설계입력기준서 # 2.1.1 Monitor Block Diagram 을 간단하게 그릴 수 있는 기능")
//
//  · 문서의 그림 칸(설계입력기준서 2.1.1 `att_di_block` · PRODUCT SPEC Block Diagram `img_block` — 목록은 데이터
//    `BLOCK_DIAGRAM_SLOTS`) 아래에 [🧩 블록 다이어그램 그리기] 를 단다. 그린 결과는 PNG 로 **그 칸의 첨부**가 된다
//    — 그래서 미리보기·📍 표시·NAS 저장·원본저장(.docx 그림 자리)이 **기존 사진 칸 길을 그대로** 탄다(새 저장 경로 0).
//  · 다이어그램 모양(JSON)은 그 첨부 기록에 `diagram` 으로 같이 둔다 → 나중에 [✏️ 다이어그램 고치기] 로 다시 연다.
//    두 문서(PRODUCT SPEC ↔ 설계입력기준서)·다른 모델 문서에 그린 것은 [📂 다른 문서 것] 으로 가져와 고쳐 쓴다.
//  · 모양 규칙은 draw.io(mxGraph)·JointJS 같은 오픈소스 다이어그램 편집기의 기본 모델을 따랐다 —
//    도형(vertex) + 연결선(edge, 도형에 붙어 따라다님) + 직각 꺾은선(orthogonal/elbow) + 선 위 글자 + 격자 맞춤.
//    라이브러리는 안 쓴다(번들러 없음·외부 서비스에 회사 도면을 보내지 않는다) — SVG 하나로 그린다.
//  · 🔷 (2026-12-08 2차 사용자 요청 "사각형 말고도 일반적인 도형 모두 — PPT 도형 그리기처럼") 도형 갤러리
//    `BLOCK_DIAGRAM_SHAPES`(모양 계산)·`BLOCK_DIAGRAM_GALLERY`(묶음: 선·사각형·기본 도형·블록 화살표·순서도·별·설명선, 데이터)
//    — 끌어서 크기대로 만들기(Shift = 정비율·선은 45°), 손잡이 8개·회전 손잡이·노란 조절점(모서리 둥글기·화살촉 길이…)·
//    설명선 꼬리, 채우기·투명도·윤곽선 굵기·선 종류·그림자·회전·대칭, 글자 굵게·기울임·밑줄·가로/세로 맞춤·자동 줄바꿈,
//    빠른 스타일, 서식 복사, 여러 개 고르기(Shift+클릭·끌어서 사각형)·맞춤·분배·같은 크기, Ctrl+C/X/V/A,
//    연결선 직선·곡선·화살촉 모양. 옛 그림(shape 없음 = 사각형)은 그대로 그려진다.
//  · [📋 앱 정보로 그리기] = AI 0회: 주요자재(AD BOARD·CONVERTER·TOUCH CTRL·TSP/GLASS·PANEL)·Customer SPEC(Input voltage·
//    Touch Voltage·입력 단자)·인치로 첨부 예시와 같은 기본 배치를 만든다. 사람이 고친다.
//  · 끄기: localStorage `gantt_block_diagram_off=1`
(function () {
    'use strict';
    if (window._bdLoaded) return;
    window._bdLoaded = true;

    var OFF = function () { try { return localStorage.getItem('gantt_block_diagram_off') === '1'; } catch (e) { return false; } };
    var _t = function (ko, en) { return window._t ? window._t(ko, en) : ko; };
    var _esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
    var _toast = function (m, k) { if (window.showToast) window.showToast(m, k || 'info'); };

    // ── 📚 데이터 ─────────────────────────────────────────────────────
    // 이 그리기 단추를 다는 문서 그림 칸(첨부 열쇠). 새 문서에 붙이려면 한 줄.
    window.BLOCK_DIAGRAM_SLOTS = window.BLOCK_DIAGRAM_SLOTS || ['att_di_block', 'img_block'];
    var BD = window.BLOCK_DIAGRAM_POLICY = window.BLOCK_DIAGRAM_POLICY || {
        grid: 10,                       // 격자 맞춤(그림 좌표)
        canvas: { w: 900, h: 440 },     // 새 그림 기본 크기
        exportScale: 2,                 // PNG 배율(문서에 들어갈 때 선명하게)
        exportMargin: 14,
        font: "'Malgun Gothic','맑은 고딕','Apple SD Gothic Neo',sans-serif",
        undoMax: 80,
        parallelGap: 26,                // 같은 두 블록 사이 선이 여럿일 때 간격
        recentMax: 8,                   // 갤러리 '최근 사용한 도형'
        // 도형 종류(빠른 서식) — 기본 모양(첨부 예시의 색). shape·line 은 갤러리 도형의 기본(PPT 기본 파랑).
        kinds: {
            box:   { label: '블록', w: 140, h: 60, fill: '#4472c4', stroke: '#ffffff', color: '#ffffff', bold: true, size: 13, align: 'tl' },
            gray:  { label: '회색 블록', w: 110, h: 60, fill: '#aeaaaa', stroke: '#ffffff', color: '#ffffff', bold: true, size: 12, align: 'c' },
            red:   { label: '전원 블록', w: 120, h: 46, fill: '#ff0000', stroke: '#ffffff', color: '#ffffff', bold: true, size: 11, align: 'c' },
            ext:   { label: '외부(점선)', w: 90, h: 24, fill: '#ffffff', stroke: '#555555', color: '#222222', bold: false, size: 12, align: 'c', dash: true, cap: 'Not provided by kortek' },
            text:  { label: '글자', w: 90, h: 24, fill: 'none', stroke: 'none', color: '#222222', bold: false, size: 12, align: 'c' },
            zone:  { label: '영역(배경)', w: 300, h: 200, fill: '#d9d9d9', stroke: '#c8c8c8', color: '#555555', bold: false, size: 11, align: 'tl', dash: true },
            shape: { label: '도형(기본)', w: 110, h: 70, fill: '#4472c4', stroke: '#2f528f', color: '#ffffff', bold: false, size: 12, align: 'c', sw: 1.5 },
            line:  { label: '선', w: 120, h: 0, fill: 'none', stroke: '#000000', color: '#222222', bold: false, size: 12, align: 'c', sw: 1.6 }
        },
        swatches: ['#4472c4', '#5b9bd5', '#2f528f', '#aeaaaa', '#d9d9d9', '#ff0000', '#c00000', '#ed7d31', '#ffc000', '#70ad47', '#00b050', '#7030a0', '#ffffff', '#222222'],
        lineSwatches: ['#000000', '#ff0000', '#4472c4', '#2f528f', '#70ad47', '#ed7d31', '#888888', '#ffffff'],
        // PPT '도형 스타일' 과 같은 빠른 스타일 — 채움·테두리·글자색 한 벌
        quickStyles: [
            { f: '#4472c4', s: '#2f528f', c: '#ffffff' }, { f: '#5b9bd5', s: '#41719c', c: '#ffffff' }, { f: '#ed7d31', s: '#ae5a21', c: '#ffffff' },
            { f: '#a5a5a5', s: '#787878', c: '#ffffff' }, { f: '#ffc000', s: '#bc8c00', c: '#222222' }, { f: '#70ad47', s: '#507e32', c: '#ffffff' },
            { f: '#ff0000', s: '#c00000', c: '#ffffff' }, { f: '#ffffff', s: '#4472c4', c: '#2f528f' }, { f: '#ffffff', s: '#222222', c: '#222222' },
            { f: 'none', s: '#222222', c: '#222222' }
        ],
        // 선 종류(윤곽선·연결선 공용)
        dashes: { solid: '', dash: '6 4', dot: '2 3', dashDot: '8 3 2 3', longDash: '12 5' },
        // 앱 정보로 그리기 — 입력 단자 낱말(Customer SPEC 값에서 찾는다)
        videoPorts: [['DP', /\bDP\b|DisplayPort/i], ['HDMI', /HDMI/i], ['DVI', /\bDVI\b/i], ['VGA', /\bVGA\b|D-?SUB|\bRGB\b/i], ['LVDS', /\bLVDS\b/i], ['USB-C', /USB[- ]?C\b|Type[- ]?C/i]]
    };

    // ── 🔷 도형 모양(로컬 좌표 0..w × 0..h) ────────────────────────────
    //  d(w, h, a, n) → 경로 글자 또는 [{d, f:'dk'|'lt'|'none'}] (입체 면은 채움을 어둡게/밝게, 'none' 은 윤곽선만)
    //  adj = 노란 조절점(PPT 와 같은 한 개): {def, min, max, ax:'x'|'y', from:'l'|'r'|'t'|'b', of:'w'|'h'|'min', at}
    //        또는 {def, h(w,h,a)→[x,y], s(w,h,x,y)→a}. tb(w,h,a) = 글자 상자. conn = 연결선 끝 자리('ellipse'|'diamond').
    var R = function (v) { return Math.round(v * 10) / 10; };
    var P = function (pts) { return 'M' + pts.map(function (p) { return R(p[0]) + ' ' + R(p[1]); }).join(' L') + ' Z'; };
    var NP = function (pts, w, h) { return P(pts.map(function (p) { return [p[0] * w, p[1] * h]; })); };
    var ellD = function (cx, cy, rx, ry) {
        rx = Math.max(rx, 0.1); ry = Math.max(ry, 0.1);
        return 'M' + R(cx - rx) + ' ' + R(cy) + ' A' + R(rx) + ' ' + R(ry) + ' 0 1 0 ' + R(cx + rx) + ' ' + R(cy)
             + ' A' + R(rx) + ' ' + R(ry) + ' 0 1 0 ' + R(cx - rx) + ' ' + R(cy) + ' Z';
    };
    var fitPts = function (pts, w, h) {   // 단위 좌표 점들을 상자에 꽉 맞춘다(별·다각형 — PPT 처럼 늘어난다)
        var x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity;
        pts.forEach(function (p) { x1 = Math.min(x1, p[0]); y1 = Math.min(y1, p[1]); x2 = Math.max(x2, p[0]); y2 = Math.max(y2, p[1]); });
        return pts.map(function (p) { return [(p[0] - x1) / (x2 - x1 || 1) * w, (p[1] - y1) / (y2 - y1 || 1) * h]; });
    };
    var starD = function (w, h, n, inner) {
        var pts = [];
        for (var i = 0; i < n * 2; i++) {
            var ang = -Math.PI / 2 + i * Math.PI / n, r = i % 2 ? inner : 1;
            pts.push([Math.cos(ang) * r, Math.sin(ang) * r]);
        }
        return P(n % 2 ? fitPts(pts, w, h) : pts.map(function (p) { return [(p[0] + 1) * w / 2, (p[1] + 1) * h / 2]; }));
    };
    var regD = function (w, h, n) {
        var pts = [];
        for (var i = 0; i < n; i++) { var ang = -Math.PI / 2 + i * 2 * Math.PI / n; pts.push([Math.cos(ang), Math.sin(ang)]); }
        return P(fitPts(pts, w, h));
    };
    // 둥근(또는 각진) 사각형 + 꼬리(설명선) — 꼬리는 끝점에 가장 가까운 변에 붙는다
    var calloutBoxD = function (w, h, r, tip) {
        r = Math.max(0, Math.min(r, w / 2, h / 2));
        var tx = tip[0], ty = tip[1], side = '';
        if (tx < 0 || tx > w || ty < 0 || ty > h) {
            var ndx = (tx - w / 2) / (w || 1), ndy = (ty - h / 2) / (h || 1);
            side = Math.abs(ndy) >= Math.abs(ndx) ? (ndy > 0 ? 'b' : 't') : (ndx > 0 ? 'r' : 'l');
        }
        var bw = Math.min(w, h) * 0.14;
        var bx = Math.max(r + bw, Math.min(w - r - bw, tx)), by = Math.max(r + bw, Math.min(h - r - bw, ty));
        var s = 'M' + R(r) + ' 0';
        var arc = function (x, y) { return r ? ' A' + R(r) + ' ' + R(r) + ' 0 0 1 ' + R(x) + ' ' + R(y) : ''; };
        var L = function (x, y) { return ' L' + R(x) + ' ' + R(y); };
        if (side === 't') s += L(bx - bw, 0) + L(tx, ty) + L(bx + bw, 0);
        s += L(w - r, 0) + arc(w, r);
        if (side === 'r') s += L(w, by - bw) + L(tx, ty) + L(w, by + bw);
        s += L(w, h - r) + arc(w - r, h);
        if (side === 'b') s += L(bx + bw, h) + L(tx, ty) + L(bx - bw, h);
        s += L(r, h) + arc(0, h - r);
        if (side === 'l') s += L(0, by + bw) + L(tx, ty) + L(0, by - bw);
        s += L(0, r) + arc(r, 0) + ' Z';
        return s;
    };
    var cloudD = function (w, h) {
        var n = 10, cx = w / 2, cy = h / 2, rx = w / 2 * 0.84, ry = h / 2 * 0.8, pts = [];
        for (var i = 0; i < n; i++) { var a = -Math.PI / 2 + i * 2 * Math.PI / n + 0.15; pts.push([cx + rx * Math.cos(a), cy + ry * Math.sin(a)]); }
        var s = 'M' + R(pts[0][0]) + ' ' + R(pts[0][1]);
        for (var j = 1; j <= n; j++) {
            var p = pts[j % n], q = pts[j - 1], c = Math.hypot(p[0] - q[0], p[1] - q[1]) * 0.62;
            s += ' A' + R(c) + ' ' + R(c) + ' 0 0 1 ' + R(p[0]) + ' ' + R(p[1]);
        }
        return s + ' Z';
    };
    var docD = function (x, y, w, h) {
        return 'M' + R(x) + ' ' + R(y) + ' L' + R(x + w) + ' ' + R(y) + ' L' + R(x + w) + ' ' + R(y + h * 0.82)
             + ' C' + R(x + w * 0.65) + ' ' + R(y + h * 0.62) + ' ' + R(x + w * 0.35) + ' ' + R(y + h * 1.05) + ' ' + R(x) + ' ' + R(y + h * 0.88) + ' Z';
    };
    var tipOf = function (n, S) { var t = n.tip || (S && S.tip) || [0.25, 1.45]; return [t[0] * n.w, t[1] * n.h]; };
    var minWH = function (w, h) { return Math.min(w, h); };

    var SH = window.BLOCK_DIAGRAM_SHAPES = window.BLOCK_DIAGRAM_SHAPES || {
        // ── 선(선 도형 — 도형에 붙지 않는 자유 선. 도형끼리 잇는 건 ↗ 연결선)
        line:        { ko: '선', en: 'Line', line: true, ah: 'none', d: function (w, h) { return 'M0 0 L' + R(w) + ' ' + R(h); } },
        arrowLine:   { ko: '화살표', en: 'Arrow', line: true, as: 'line', ah: 'end', d: function (w, h) { return 'M0 0 L' + R(w) + ' ' + R(h); } },
        dblArrowLine:{ ko: '양쪽 화살표', en: 'Double arrow', line: true, as: 'line', ah: 'both', d: function (w, h) { return 'M0 0 L' + R(w) + ' ' + R(h); } },
        elbowLine:   { ko: '꺾인 화살표', en: 'Elbow arrow', line: true, ah: 'end', d: function (w, h, a) { var m = a * w; return 'M0 0 L' + R(m) + ' 0 L' + R(m) + ' ' + R(h) + ' L' + R(w) + ' ' + R(h); },
                       adj: { def: 0.5, min: 0, max: 1, ax: 'x', from: 'l', of: 'w', at: 0.5 } },
        curveLine:   { ko: '곡선 화살표', en: 'Curved arrow', line: true, ah: 'end', d: function (w, h) { return 'M0 0 C' + R(w * 0.5) + ' 0 ' + R(w * 0.5) + ' ' + R(h) + ' ' + R(w) + ' ' + R(h); } },
        // ── 사각형
        rect:        { ko: '사각형', en: 'Rectangle', d: function (w, h) { return P([[0, 0], [w, 0], [w, h], [0, h]]); } },
        roundRect:   { ko: '모서리가 둥근 사각형', en: 'Rounded rectangle', d: function (w, h, a) { return calloutBoxD(w, h, a * minWH(w, h), [w / 2, h / 2]); },
                       adj: { def: 0.16, max: 0.5, ax: 'x', from: 'l', of: 'min', at: 0 } },
        snipRect:    { ko: '한쪽 모서리가 잘린 사각형', en: 'Snip corner', d: function (w, h, a) { var c = a * minWH(w, h); return P([[0, 0], [w - c, 0], [w, c], [w, h], [0, h]]); },
                       adj: { def: 0.18, max: 0.5, ax: 'x', from: 'r', of: 'min', at: 0 } },
        frame:       { ko: '액자', en: 'Frame', d: function (w, h, a) { var t = a * minWH(w, h); return P([[0, 0], [w, 0], [w, h], [0, h]]) + ' ' + P([[t, t], [t, h - t], [w - t, h - t], [w - t, t]]); },
                       adj: { def: 0.12, max: 0.5, ax: 'x', from: 'l', of: 'min', at: 0 }, tb: function (w, h, a) { var t = a * minWH(w, h); return [t, t, w - 2 * t, h - 2 * t]; } },
        bevel:       { ko: '빗면', en: 'Bevel', d: function (w, h, a) {
                           var b = a * minWH(w, h);
                           return [{ d: P([[0, 0], [w, 0], [w, h], [0, h]]) }, { d: P([[0, 0], [w, 0], [w - b, b], [b, b]]), f: 'lt' }, { d: P([[0, 0], [b, b], [b, h - b], [0, h]]), f: 'lt' },
                                   { d: P([[w, 0], [w, h], [w - b, h - b], [w - b, b]]), f: 'dk' }, { d: P([[0, h], [b, h - b], [w - b, h - b], [w, h]]), f: 'dk' }];
                       }, adj: { def: 0.12, max: 0.4, ax: 'x', from: 'l', of: 'min', at: 0 }, tb: function (w, h, a) { var t = a * minWH(w, h); return [t, t, w - 2 * t, h - 2 * t]; } },
        foldedCorner:{ ko: '접힌 모서리', en: 'Folded corner', d: function (w, h, a) {
                           var c = a * minWH(w, h);
                           return [{ d: P([[0, 0], [w, 0], [w, h - c], [w - c, h], [0, h]]) }, { d: P([[w, h - c], [w - c, h], [w - c * 0.8, h - c * 0.8]]), f: 'dk' }];
                       }, adj: { def: 0.18, max: 0.5, ax: 'y', from: 'b', of: 'min', at: 1 } },
        // ── 기본 도형
        ellipse:     { ko: '타원', en: 'Oval', conn: 'ellipse', d: function (w, h) { return ellD(w / 2, h / 2, w / 2, h / 2); }, tb: function (w, h) { return [w * 0.15, h * 0.15, w * 0.7, h * 0.7]; } },
        triangle:    { ko: '이등변 삼각형', en: 'Triangle', d: function (w, h, a) { return P([[a * w, 0], [w, h], [0, h]]); },
                       adj: { def: 0.5, min: 0, max: 1, ax: 'x', from: 'l', of: 'w', at: 0 }, tb: function (w, h) { return [w * 0.22, h * 0.45, w * 0.56, h * 0.52]; } },
        rtTriangle:  { ko: '직각 삼각형', en: 'Right triangle', d: function (w, h) { return P([[0, 0], [w, h], [0, h]]); }, tb: function (w, h) { return [w * 0.05, h * 0.5, w * 0.55, h * 0.47]; } },
        parallelogram:{ ko: '평행 사변형', en: 'Parallelogram', d: function (w, h, a) { var s = a * w; return P([[s, 0], [w, 0], [w - s, h], [0, h]]); },
                       adj: { def: 0.22, max: 0.9, ax: 'x', from: 'l', of: 'w', at: 0 }, tb: function (w, h, a) { return [a * w * 0.7, 0, w - a * w * 1.4, h]; } },
        trapezoid:   { ko: '사다리꼴', en: 'Trapezoid', d: function (w, h, a) { var s = a * w; return P([[s, 0], [w - s, 0], [w, h], [0, h]]); },
                       adj: { def: 0.2, max: 0.5, ax: 'x', from: 'l', of: 'w', at: 0 }, tb: function (w, h, a) { return [a * w * 0.6, 0, w - a * w * 1.2, h]; } },
        diamond:     { ko: '다이아몬드', en: 'Diamond', conn: 'diamond', d: function (w, h) { return P([[w / 2, 0], [w, h / 2], [w / 2, h], [0, h / 2]]); }, tb: function (w, h) { return [w * 0.22, h * 0.22, w * 0.56, h * 0.56]; } },
        pentagon:    { ko: '오각형', en: 'Pentagon', d: function (w, h) { return regD(w, h, 5); }, tb: function (w, h) { return [w * 0.18, h * 0.22, w * 0.64, h * 0.66]; } },
        hexagon:     { ko: '육각형', en: 'Hexagon', d: function (w, h, a) { var s = a * w; return P([[s, 0], [w - s, 0], [w, h / 2], [w - s, h], [s, h], [0, h / 2]]); },
                       adj: { def: 0.25, max: 0.5, ax: 'x', from: 'l', of: 'w', at: 0 }, tb: function (w, h, a) { return [a * w * 0.6, 0, w - a * w * 1.2, h]; } },
        octagon:     { ko: '팔각형', en: 'Octagon', d: function (w, h, a) { var c = a * minWH(w, h); return P([[c, 0], [w - c, 0], [w, c], [w, h - c], [w - c, h], [c, h], [0, h - c], [0, c]]); },
                       adj: { def: 0.29, max: 0.5, ax: 'x', from: 'l', of: 'min', at: 0 } },
        plus:        { ko: '십자형', en: 'Cross', d: function (w, h, a) {
                           var c = a * minWH(w, h);
                           return P([[c, 0], [w - c, 0], [w - c, c], [w, c], [w, h - c], [w - c, h - c], [w - c, h], [c, h], [c, h - c], [0, h - c], [0, c], [c, c]]);
                       }, adj: { def: 0.3, max: 0.5, ax: 'x', from: 'l', of: 'min', at: 0 } },
        donut:       { ko: '도넛', en: 'Donut', conn: 'ellipse', d: function (w, h, a) { var t = a * minWH(w, h); return ellD(w / 2, h / 2, w / 2, h / 2) + ' ' + ellD(w / 2, h / 2, w / 2 - t, h / 2 - t); },
                       adj: { def: 0.25, max: 0.5, ax: 'x', from: 'l', of: 'min', at: 0.5 } },
        can:         { ko: '원통', en: 'Can', d: function (w, h, a) {
                           var e = a * h, ry = e / 2;
                           var body = 'M0 ' + R(ry) + ' L0 ' + R(h - ry) + ' A' + R(w / 2) + ' ' + R(ry) + ' 0 0 0 ' + R(w) + ' ' + R(h - ry)
                                    + ' L' + R(w) + ' ' + R(ry) + ' A' + R(w / 2) + ' ' + R(ry) + ' 0 0 0 0 ' + R(ry) + ' Z';
                           return [{ d: body }, { d: ellD(w / 2, ry, w / 2, ry), f: 'lt' }];
                       }, adj: { def: 0.22, max: 0.5, ax: 'y', from: 't', of: 'h', at: 0.5 }, tb: function (w, h, a) { return [0, a * h, w, h - a * h]; } },
        cube:        { ko: '정육면체', en: 'Cube', d: function (w, h, a) {
                           var d = a * minWH(w, h);
                           return [{ d: P([[0, d], [w - d, d], [w - d, h], [0, h]]) }, { d: P([[0, d], [d, 0], [w, 0], [w - d, d]]), f: 'lt' }, { d: P([[w - d, d], [w, 0], [w, h - d], [w - d, h]]), f: 'dk' }];
                       }, adj: { def: 0.25, max: 0.6, ax: 'y', from: 't', of: 'min', at: 0 }, tb: function (w, h, a) { var d = a * minWH(w, h); return [0, d, w - d, h - d]; } },
        corner:      { ko: 'L 도형', en: 'L-shape', d: function (w, h, a) { var t = a * minWH(w, h); return P([[0, 0], [t, 0], [t, h - t], [w, h - t], [w, h], [0, h]]); },
                       adj: { def: 0.35, max: 1, ax: 'x', from: 'l', of: 'min', at: 0 }, tb: function (w, h, a) { var t = a * minWH(w, h); return [0, h - t, w, t]; } },
        heart:       { ko: '하트', en: 'Heart', d: function (w, h) {
                           var X = function (v) { return R(v * w); }, Y = function (v) { return R(v * h); };
                           return 'M' + X(0.5) + ' ' + Y(0.25) + ' C' + X(0.5) + ' ' + Y(0.05) + ' ' + X(0.25) + ' 0 ' + X(0.12) + ' ' + Y(0.08)
                                + ' C0 ' + Y(0.17) + ' 0 ' + Y(0.42) + ' ' + X(0.15) + ' ' + Y(0.6) + ' L' + X(0.5) + ' ' + Y(1) + ' L' + X(0.85) + ' ' + Y(0.6)
                                + ' C' + X(1) + ' ' + Y(0.42) + ' ' + X(1) + ' ' + Y(0.17) + ' ' + X(0.88) + ' ' + Y(0.08)
                                + ' C' + X(0.75) + ' 0 ' + X(0.5) + ' ' + Y(0.05) + ' ' + X(0.5) + ' ' + Y(0.25) + ' Z';
                       }, tb: function (w, h) { return [w * 0.2, h * 0.2, w * 0.6, h * 0.45]; } },
        lightning:   { ko: '번개', en: 'Lightning', d: function (w, h) { return NP([[0.38, 0], [0.64, 0], [0.5, 0.38], [0.8, 0.38], [0.28, 1], [0.42, 0.56], [0.18, 0.56]], w, h); } },
        cloud:       { ko: '구름', en: 'Cloud', conn: 'ellipse', d: function (w, h) { return cloudD(w, h); }, tb: function (w, h) { return [w * 0.18, h * 0.2, w * 0.64, h * 0.6]; } },
        // ── 블록 화살표
        rightArrow:  { ko: '오른쪽 화살표', en: 'Right arrow', d: function (w, h, a) { var l = a * w; return P([[0, h * 0.25], [w - l, h * 0.25], [w - l, 0], [w, h / 2], [w - l, h], [w - l, h * 0.75], [0, h * 0.75]]); },
                       adj: { def: 0.35, max: 0.95, ax: 'x', from: 'r', of: 'w', at: 0 }, tb: function (w, h, a) { return [0, h * 0.25, w - a * w / 2, h * 0.5]; } },
        leftArrow:   { ko: '왼쪽 화살표', en: 'Left arrow', d: function (w, h, a) { var l = a * w; return P([[w, h * 0.25], [l, h * 0.25], [l, 0], [0, h / 2], [l, h], [l, h * 0.75], [w, h * 0.75]]); },
                       adj: { def: 0.35, max: 0.95, ax: 'x', from: 'l', of: 'w', at: 0 }, tb: function (w, h, a) { return [a * w / 2, h * 0.25, w - a * w / 2, h * 0.5]; } },
        upArrow:     { ko: '위쪽 화살표', en: 'Up arrow', w: 60, h: 110, d: function (w, h, a) { var l = a * h; return P([[w * 0.25, h], [w * 0.25, l], [0, l], [w / 2, 0], [w, l], [w * 0.75, l], [w * 0.75, h]]); },
                       adj: { def: 0.35, max: 0.95, ax: 'y', from: 't', of: 'h', at: 0 }, tb: function (w, h, a) { return [w * 0.25, a * h, w * 0.5, h - a * h]; } },
        downArrow:   { ko: '아래쪽 화살표', en: 'Down arrow', w: 60, h: 110, d: function (w, h, a) { var l = a * h; return P([[w * 0.25, 0], [w * 0.75, 0], [w * 0.75, h - l], [w, h - l], [w / 2, h], [0, h - l], [w * 0.25, h - l]]); },
                       adj: { def: 0.35, max: 0.95, ax: 'y', from: 'b', of: 'h', at: 0 }, tb: function (w, h, a) { return [w * 0.25, 0, w * 0.5, h - a * h]; } },
        leftRightArrow:{ ko: '왼쪽/오른쪽 화살표', en: 'Left-right arrow', d: function (w, h, a) {
                           var l = a * w;
                           return P([[0, h / 2], [l, 0], [l, h * 0.25], [w - l, h * 0.25], [w - l, 0], [w, h / 2], [w - l, h], [w - l, h * 0.75], [l, h * 0.75], [l, h]]);
                       }, adj: { def: 0.22, max: 0.5, ax: 'x', from: 'l', of: 'w', at: 0 }, tb: function (w, h, a) { return [a * w / 2, h * 0.25, w - a * w, h * 0.5]; } },
        upDownArrow: { ko: '위쪽/아래쪽 화살표', en: 'Up-down arrow', w: 60, h: 120, d: function (w, h, a) {
                           var l = a * h;
                           return P([[w / 2, 0], [w, l], [w * 0.75, l], [w * 0.75, h - l], [w, h - l], [w / 2, h], [0, h - l], [w * 0.25, h - l], [w * 0.25, l], [0, l]]);
                       }, adj: { def: 0.22, max: 0.5, ax: 'y', from: 't', of: 'h', at: 0 }, tb: function (w, h, a) { return [w * 0.25, a * h, w * 0.5, h - 2 * a * h]; } },
        quadArrow:   { ko: '네 방향 화살표', en: 'Quad arrow', w: 110, h: 110, d: function (w, h, a) {
                           var m = minWH(w, h), l = a * m, t = m * 0.1, hw = m * 0.2, cx = w / 2, cy = h / 2;
                           return P([[cx, 0], [cx + hw, l], [cx + t, l], [cx + t, cy - t], [w - l, cy - t], [w - l, cy - hw], [w, cy], [w - l, cy + hw], [w - l, cy + t], [cx + t, cy + t],
                                     [cx + t, h - l], [cx + hw, h - l], [cx, h], [cx - hw, h - l], [cx - t, h - l], [cx - t, cy + t], [l, cy + t], [l, cy + hw], [0, cy], [l, cy - hw],
                                     [l, cy - t], [cx - t, cy - t], [cx - t, l], [cx - hw, l]]);
                       }, adj: { def: 0.22, max: 0.45, ax: 'x', from: 'l', of: 'min', at: 0.5 } },
        notchedRightArrow:{ ko: '톱니 모양의 오른쪽 화살표', en: 'Notched right arrow', d: function (w, h, a) {
                           var l = a * w;
                           return P([[0, h * 0.25], [w - l, h * 0.25], [w - l, 0], [w, h / 2], [w - l, h], [w - l, h * 0.75], [0, h * 0.75], [h * 0.25, h / 2]]);
                       }, adj: { def: 0.35, max: 0.9, ax: 'x', from: 'r', of: 'w', at: 0 }, tb: function (w, h, a) { return [h * 0.25, h * 0.25, w - a * w / 2 - h * 0.25, h * 0.5]; } },
        chevron:     { ko: '갈매기형 수장', en: 'Chevron', d: function (w, h, a) { var d = Math.min(a * minWH(w, h), w * 0.95); return P([[0, 0], [w - d, 0], [w, h / 2], [w - d, h], [0, h], [d, h / 2]]); },
                       adj: { def: 0.5, max: 1, ax: 'x', from: 'r', of: 'min', at: 0 }, tb: function (w, h, a) { var d = a * minWH(w, h); return [d / 2, 0, Math.max(10, w - d), h]; } },
        homePlate:   { ko: '오각형(화살표)', en: 'Pentagon arrow', d: function (w, h, a) { var d = Math.min(a * minWH(w, h), w); return P([[0, 0], [w - d, 0], [w, h / 2], [w - d, h], [0, h]]); },
                       adj: { def: 0.5, max: 1, ax: 'x', from: 'r', of: 'min', at: 0 }, tb: function (w, h, a) { return [0, 0, w - a * minWH(w, h) / 2, h]; } },
        // ── 순서도(나머지는 사각형·다이아몬드 등을 이름만 바꿔 쓴다 — 갤러리 데이터)
        flowPredefined:{ ko: '순서도: 미리 정의된 처리', en: 'Predefined process', d: function (w, h) {
                           return [{ d: P([[0, 0], [w, 0], [w, h], [0, h]]) }, { d: 'M' + R(w * 0.1) + ' 0 L' + R(w * 0.1) + ' ' + R(h) + ' M' + R(w * 0.9) + ' 0 L' + R(w * 0.9) + ' ' + R(h), f: 'none' }];
                       }, tb: function (w, h) { return [w * 0.1, 0, w * 0.8, h]; } },
        flowInternalStorage:{ ko: '순서도: 내부 저장소', en: 'Internal storage', d: function (w, h) {
                           return [{ d: P([[0, 0], [w, 0], [w, h], [0, h]]) }, { d: 'M' + R(w * 0.12) + ' 0 L' + R(w * 0.12) + ' ' + R(h) + ' M0 ' + R(h * 0.18) + ' L' + R(w) + ' ' + R(h * 0.18), f: 'none' }];
                       }, tb: function (w, h) { return [w * 0.12, h * 0.18, w * 0.88, h * 0.82]; } },
        flowDocument:{ ko: '순서도: 문서', en: 'Document', d: function (w, h) { return docD(0, 0, w, h); }, tb: function (w, h) { return [0, 0, w, h * 0.78]; } },
        flowMultidoc:{ ko: '순서도: 다중 문서', en: 'Multidocument', d: function (w, h) {
                           var o = minWH(w, h) * 0.1;
                           return [{ d: docD(2 * o, 0, w - 2 * o, h - 2 * o) }, { d: docD(o, o, w - 2 * o, h - 2 * o) }, { d: docD(0, 2 * o, w - 2 * o, h - 2 * o) }];
                       }, tb: function (w, h) { var o = minWH(w, h) * 0.1; return [0, 2 * o, w - 2 * o, (h - 2 * o) * 0.78]; } },
        flowTerminator:{ ko: '순서도: 수행의 시작/종료', en: 'Terminator', d: function (w, h) { return calloutBoxD(w, h, h / 2, [w / 2, h / 2]); } },
        flowManualInput:{ ko: '순서도: 수동 입력', en: 'Manual input', d: function (w, h) { return P([[0, h * 0.2], [w, 0], [w, h], [0, h]]); }, tb: function (w, h) { return [0, h * 0.2, w, h * 0.8]; } },
        flowManualOp:{ ko: '순서도: 수동 연산', en: 'Manual operation', d: function (w, h) { return P([[0, 0], [w, 0], [w * 0.8, h], [w * 0.2, h]]); }, tb: function (w, h) { return [w * 0.15, 0, w * 0.7, h]; } },
        flowOffpage: { ko: '순서도: 페이지 외부 연결자', en: 'Off-page connector', d: function (w, h) { return P([[0, 0], [w, 0], [w, h * 0.8], [w / 2, h], [0, h * 0.8]]); }, tb: function (w, h) { return [0, 0, w, h * 0.8]; } },
        flowCard:    { ko: '순서도: 카드', en: 'Card', d: function (w, h) { return P([[w * 0.2, 0], [w, 0], [w, h], [0, h], [0, h * 0.2]]); } },
        flowPunchedTape:{ ko: '순서도: 천공 테이프', en: 'Punched tape', d: function (w, h) {
                           var y = function (v) { return R(v * h); }, x = function (v) { return R(v * w); };
                           return 'M0 ' + y(0.1) + ' C' + x(0.17) + ' ' + y(0.22) + ' ' + x(0.33) + ' ' + y(0.22) + ' ' + x(0.5) + ' ' + y(0.1)
                                + ' C' + x(0.67) + ' ' + y(-0.02) + ' ' + x(0.83) + ' ' + y(-0.02) + ' ' + x(1) + ' ' + y(0.1)
                                + ' L' + x(1) + ' ' + y(0.9) + ' C' + x(0.83) + ' ' + y(0.78) + ' ' + x(0.67) + ' ' + y(0.78) + ' ' + x(0.5) + ' ' + y(0.9)
                                + ' C' + x(0.33) + ' ' + y(1.02) + ' ' + x(0.17) + ' ' + y(1.02) + ' 0 ' + y(0.9) + ' Z';
                       }, tb: function (w, h) { return [0, h * 0.2, w, h * 0.6]; } },
        flowMerge:   { ko: '순서도: 병합', en: 'Merge', d: function (w, h) { return P([[0, 0], [w, 0], [w / 2, h]]); }, tb: function (w, h) { return [w * 0.2, 0, w * 0.6, h * 0.55]; } },
        flowDelay:   { ko: '순서도: 지연', en: 'Delay', d: function (w, h) {
                           return 'M0 0 L' + R(w / 2) + ' 0 A' + R(w / 2) + ' ' + R(h / 2) + ' 0 0 1 ' + R(w / 2) + ' ' + R(h) + ' L0 ' + R(h) + ' Z';
                       } },
        flowDisplay: { ko: '순서도: 표시', en: 'Display', d: function (w, h) {
                           return 'M0 ' + R(h / 2) + ' L' + R(w * 0.17) + ' 0 L' + R(w * 0.83) + ' 0 A' + R(w * 0.17) + ' ' + R(h / 2) + ' 0 0 1 ' + R(w * 0.83) + ' ' + R(h)
                                + ' L' + R(w * 0.17) + ' ' + R(h) + ' Z';
                       }, tb: function (w, h) { return [w * 0.17, 0, w * 0.66, h]; } },
        // ── 별 및 현수막(노란 점 = 안쪽 반지름)
        explosion:   { ko: '폭발', en: 'Explosion', d: function (w, h) {
                           var rr = [1, 0.62, 0.92, 0.55, 1, 0.6, 0.86, 0.52, 0.98, 0.6, 0.9, 0.55, 1, 0.62, 0.88, 0.5], pts = [];
                           for (var i = 0; i < rr.length; i++) { var a = -Math.PI / 2 + i * 2 * Math.PI / rr.length + (i % 3 ? 0.06 : -0.05); pts.push([Math.cos(a) * rr[i], Math.sin(a) * rr[i]]); }
                           return P(fitPts(pts, w, h));
                       }, tb: function (w, h) { return [w * 0.25, h * 0.3, w * 0.5, h * 0.4]; } }
    };
    // 별 — 꼭짓점 수만 다르다(데이터)
    [[4, 0.3], [5, 0.4], [6, 0.55], [8, 0.7], [12, 0.75], [16, 0.8]].forEach(function (s) {
        var id = 'star' + s[0];
        if (SH[id]) return;
        SH[id] = { ko: '포인트가 ' + s[0] + '개인 별', en: s[0] + '-point star', w: 90, h: 90,
            d: function (w, h, a) { return starD(w, h, s[0], a); },
            adj: { def: s[1], h: function (w, h, a) { return [w / 2, h / 2 - a * h / 2]; }, s: function (w, h, x, y) { return Math.max(0.1, Math.min(0.95, (h / 2 - y) / (h / 2 || 1))); } },
            tb: function (w, h, a) { var k = Math.max(a, 0.5); return [w * (0.5 - k * 0.36), h * (0.5 - k * 0.36), w * k * 0.72, h * k * 0.72]; } };
    });
    if (!SH.wave) SH.wave = { ko: '물결', en: 'Wave', w: 130, h: 70, d: function (w, h) {
        var y = function (v) { return R(v * h); }, x = function (v) { return R(v * w); };
        return 'M0 ' + y(0.1) + ' C' + x(0.33) + ' ' + y(0.35) + ' ' + x(0.67) + ' ' + y(-0.15) + ' ' + x(1) + ' ' + y(0.1)
             + ' L' + x(1) + ' ' + y(0.9) + ' C' + x(0.67) + ' ' + y(0.65) + ' ' + x(0.33) + ' ' + y(1.15) + ' 0 ' + y(0.9) + ' Z';
    }, tb: function (w, h) { return [0, h * 0.2, w, h * 0.6]; } };
    // ── 설명선(꼬리 끝 = 노란 점, n.tip = 상자 비율)
    if (!SH.wedgeRect) {
        SH.wedgeRect = { ko: '설명선: 사각형', en: 'Rectangular callout', call: true, w: 140, h: 70, d: function (w, h, a, n) { return calloutBoxD(w, h, 0, tipOf(n, SH.wedgeRect)); } };
        SH.wedgeRoundRect = { ko: '설명선: 모서리가 둥근 사각형', en: 'Rounded callout', call: true, w: 140, h: 70, d: function (w, h, a, n) { return calloutBoxD(w, h, minWH(w, h) * 0.16, tipOf(n, SH.wedgeRoundRect)); } };
        SH.wedgeEllipse = { ko: '설명선: 타원', en: 'Oval callout', call: true, conn: 'ellipse', w: 140, h: 70, d: function (w, h, a, n) {
            var cx = w / 2, cy = h / 2, rx = w / 2, ry = h / 2, t = tipOf(n, SH.wedgeEllipse);
            var dx = (t[0] - cx) / rx, dy = (t[1] - cy) / ry;
            if (dx * dx + dy * dy <= 1) return ellD(cx, cy, rx, ry);
            var th = Math.atan2(dy, dx), dl = 0.2;
            var p1 = [cx + rx * Math.cos(th - dl), cy + ry * Math.sin(th - dl)], p2 = [cx + rx * Math.cos(th + dl), cy + ry * Math.sin(th + dl)];
            return 'M' + R(p1[0]) + ' ' + R(p1[1]) + ' L' + R(t[0]) + ' ' + R(t[1]) + ' L' + R(p2[0]) + ' ' + R(p2[1])
                 + ' A' + R(rx) + ' ' + R(ry) + ' 0 1 1 ' + R(p1[0]) + ' ' + R(p1[1]) + ' Z';
        }, tb: function (w, h) { return [w * 0.15, h * 0.15, w * 0.7, h * 0.7]; } };
        SH.cloudCallout = { ko: '설명선: 구름', en: 'Cloud callout', call: true, conn: 'ellipse', w: 140, h: 80, d: function (w, h, a, n) {
            var t = tipOf(n, SH.cloudCallout), cx = w / 2, cy = h / 2, m = minWH(w, h), out = [{ d: cloudD(w, h) }];
            [[0.62, 0.09], [0.8, 0.065], [0.95, 0.04]].forEach(function (k) {
                out.push({ d: ellD(cx + (t[0] - cx) * k[0], cy + (t[1] - cy) * k[0], m * k[1] * 1.2, m * k[1]) });
            });
            return out;
        }, tb: function (w, h) { return [w * 0.18, h * 0.2, w * 0.64, h * 0.6]; } };
        SH.lineCallout = { ko: '설명선: 선', en: 'Line callout', call: true, w: 140, h: 60, tip: [-0.3, 1.5], d: function (w, h, a, n) {
            var t = tipOf(n, SH.lineCallout), cx = w / 2, cy = h / 2;
            var ndx = (t[0] - cx) / (w || 1), ndy = (t[1] - cy) / (h || 1);
            var s = Math.abs(ndy) >= Math.abs(ndx) ? [Math.max(0, Math.min(w, t[0])), ndy > 0 ? h : 0] : [ndx > 0 ? w : 0, Math.max(0, Math.min(h, t[1]))];
            return [{ d: P([[0, 0], [w, 0], [w, h], [0, h]]) }, { d: 'M' + R(s[0]) + ' ' + R(s[1]) + ' L' + R(t[0]) + ' ' + R(t[1]), f: 'none' }];
        } };
    }
    // 갤러리(묶음·순서·이름 — 데이터). 항목 = 도형 id 또는 [id, 한글 이름, 영어 이름](같은 모양을 순서도 이름으로 쓸 때)
    var GAL = window.BLOCK_DIAGRAM_GALLERY = window.BLOCK_DIAGRAM_GALLERY || [
        { ko: '선', en: 'Lines', items: ['line', 'arrowLine', 'dblArrowLine', 'elbowLine', 'curveLine'] },
        { ko: '사각형', en: 'Rectangles', w: 120, h: 70, items: ['rect', 'roundRect', 'snipRect', 'frame', 'bevel', 'foldedCorner'] },
        { ko: '기본 도형', en: 'Basic shapes', w: 100, h: 80, items: ['ellipse', 'triangle', 'rtTriangle', 'parallelogram', 'trapezoid', 'diamond', 'pentagon', 'hexagon', 'octagon',
            'plus', 'donut', 'can', 'cube', 'corner', 'heart', 'lightning', 'cloud'] },
        { ko: '블록 화살표', en: 'Block arrows', w: 120, h: 60, items: ['rightArrow', 'leftArrow', 'upArrow', 'downArrow', 'leftRightArrow', 'upDownArrow', 'quadArrow', 'notchedRightArrow', 'chevron', 'homePlate'] },
        { ko: '순서도', en: 'Flowchart', w: 120, h: 70, items: [['rect', '순서도: 처리', 'Process'], ['roundRect', '순서도: 대체 처리', 'Alternate process'], ['diamond', '순서도: 판단', 'Decision'],
            ['parallelogram', '순서도: 데이터', 'Data'], 'flowPredefined', 'flowInternalStorage', 'flowDocument', 'flowMultidoc', 'flowTerminator', ['hexagon', '순서도: 준비', 'Preparation'],
            'flowManualInput', 'flowManualOp', ['ellipse', '순서도: 연결자', 'Connector'], 'flowOffpage', 'flowCard', 'flowPunchedTape', 'flowMerge', 'flowDelay',
            ['can', '순서도: 자기 디스크', 'Magnetic disk'], 'flowDisplay'] },
        { ko: '별 및 현수막', en: 'Stars and banners', w: 90, h: 90, items: ['explosion', 'star4', 'star5', 'star6', 'star8', 'star12', 'star16', 'wave'] },
        { ko: '설명선', en: 'Callouts', w: 140, h: 70, items: ['wedgeRect', 'wedgeRoundRect', 'wedgeEllipse', 'cloudCallout', 'lineCallout'] }
    ];
    var galItem = function (it) { return typeof it === 'string' ? { id: it } : { id: it[0], ko: it[1], en: it[2] }; };
    var shapeName = function (id) { var S = SH[id]; return S ? _t(S.ko, S.en) : id; };
    var defSize = function (id) {
        var S = SH[id] || {};
        if (S.w && S.h) return [S.w, S.h];
        for (var i = 0; i < GAL.length; i++) {
            if (GAL[i].items.some(function (it) { return galItem(it).id === id; }) && GAL[i].w) return [GAL[i].w, GAL[i].h];
        }
        return [BD.kinds.shape.w, BD.kinds.shape.h];
    };

    var OV = 'bdiag-overlay';
    var ST = null;   // 열린 편집기 상태 { formId, key, idx, m(model), sel, ids[], tool, pend, undo[], redo[], ... }
    var CLIP = null; // Ctrl+C 로 담은 도형(창을 닫아도 남는다 — 다른 문서 그림에 붙여 넣기)

    // ── 모양(JSON) ────────────────────────────────────────────────────
    var uid = function (p) { return (p || 'n') + Math.random().toString(36).slice(2, 8); };
    var emptyModel = function () { return { v: 1, w: BD.canvas.w, h: BD.canvas.h, nodes: [], edges: [] }; };
    var clone = function (o) { return JSON.parse(JSON.stringify(o)); };
    var snap = function (v) { var g = BD.grid || 1; return Math.round(v / g) * g; };
    var nodeById = function (m, id) { for (var i = 0; i < m.nodes.length; i++) if (m.nodes[i].id === id) return m.nodes[i]; return null; };
    var edgeById = function (m, id) { for (var i = 0; i < m.edges.length; i++) if (m.edges[i].id === id) return m.edges[i]; return null; };
    var shapeOf = function (n) { return SH[n.shape || 'rect'] || SH.rect; };
    var isLine = function (n) { return !!(n && shapeOf(n).line); };
    var mkNode = function (kind, x, y, over) {
        var k = BD.kinds[kind] || BD.kinds.box;
        var n = { id: uid('n'), kind: kind, x: x, y: y, w: k.w, h: k.h, text: '', fill: k.fill, stroke: k.stroke,
                  color: k.color, bold: !!k.bold, size: k.size, align: k.align, dash: !!k.dash, cap: k.cap || '' };
        if (k.sw) n.sw = k.sw;
        if (over) for (var p in over) n[p] = over[p];
        return n;
    };
    var mkEdge = function (s, t, over) {
        var e = { id: uid('e'), s: s, t: t, color: '#000000', width: 1.6, label: '', arrow: 'end', route: 'auto' };
        if (over) for (var p in over) e[p] = over[p];
        return e;
    };
    // 노란 조절점 값
    var adjOf = function (n, S) { return n.adj != null ? +n.adj : (S.adj ? S.adj.def : 0); };
    var adjBase = function (A, w, h) { return A.of === 'w' ? w : A.of === 'h' ? h : Math.min(w, h); };
    var adjHandle = function (S, w, h, a) {
        var A = S.adj;
        if (A.h) return A.h(w, h, a);
        var d = a * adjBase(A, w, h);
        return A.ax === 'x' ? [A.from === 'r' ? w - d : d, (A.at || 0) * h] : [(A.at || 0) * w, A.from === 'b' ? h - d : d];
    };
    var adjSet = function (S, w, h, lx, ly) {
        var A = S.adj;
        if (A.s) return A.s(w, h, lx, ly);
        var dist = A.ax === 'x' ? (A.from === 'r' ? w - lx : lx) : (A.from === 'b' ? h - ly : ly);
        var v = dist / (adjBase(A, w, h) || 1);
        return Math.round(Math.max(A.min || 0, Math.min(A.max != null ? A.max : 1, v)) * 1000) / 1000;
    };
    // 도형 안 좌표 ↔ 그림 좌표(회전·대칭)
    var toGlobal = function (n, lx, ly, flip) {
        if (flip) { if (n.fh) lx = n.w - lx; if (n.fv) ly = n.h - ly; }
        var r = (n.rot || 0) * Math.PI / 180;
        if (r) { var cx = n.w / 2, cy = n.h / 2, dx = lx - cx, dy = ly - cy, c = Math.cos(r), s = Math.sin(r); lx = cx + dx * c - dy * s; ly = cy + dx * s + dy * c; }
        return [n.x + lx, n.y + ly];
    };
    var toLocal = function (n, gx, gy, flip) {
        var lx = gx - n.x, ly = gy - n.y, r = -(n.rot || 0) * Math.PI / 180;
        if (r) { var cx = n.w / 2, cy = n.h / 2, dx = lx - cx, dy = ly - cy, c = Math.cos(r), s = Math.sin(r); lx = cx + dx * c - dy * s; ly = cy + dx * s + dy * c; }
        if (flip) { if (n.fh) lx = n.w - lx; if (n.fv) ly = n.h - ly; }
        return [lx, ly];
    };
    var lineEnds = function (n) { return [toGlobal(n, 0, 0, true), toGlobal(n, n.w, n.h, true)]; };
    var setLineEnds = function (n, a, b) {
        n.x = Math.min(a[0], b[0]); n.y = Math.min(a[1], b[1]); n.w = Math.abs(b[0] - a[0]); n.h = Math.abs(b[1] - a[1]);
        n.fh = b[0] < a[0]; n.fv = b[1] < a[1]; n.rot = 0;
    };
    var nodeCorners = function (n) {
        var y0 = n.cap ? -18 : 0, out = [[0, y0], [n.w, y0], [n.w, n.h], [0, n.h]].map(function (p) { return toGlobal(n, p[0], p[1]); });
        var S = shapeOf(n);
        if (S.call) { var t = tipOf(n, S); out.push(toGlobal(n, t[0], t[1], true)); }
        return out;
    };

    // ── 🧭 직각 경로(orthogonal) ───────────────────────────────────────
    //  · 두 블록이 세로로 겹치면 곧은 세로선('v'), 가로로 겹치면 곧은 가로선('h'), 아니면 꺾은선('vh' 세로→가로 · 'hv' 가로→세로).
    //  · 'straight' = 두 도형 가운데를 잇는 직선, 'curve' = 휘어진 선(노란 점 = 휘는 정도) — 끝은 도형 모양(타원·마름모)에 붙는다.
    //  · 같은 두 블록 사이 선이 여럿이면 나란히 벌린다(직접 옮긴 선은 그 자리 — `o`).
    var ov1 = function (a1, a2, b1, b2) { var a = Math.max(a1, b1), b = Math.min(a2, b2); return { a: a, b: b, len: b - a, mid: (a + b) / 2 }; };
    var clamp = function (v, a, b) { return a > b ? (a + b) / 2 : Math.max(a, Math.min(b, v)); };
    var autoOff = function (m, e) {
        var key = [e.s, e.t].sort().join('|'), grp = [];
        m.edges.forEach(function (x) { if ([x.s, x.t].sort().join('|') === key && x.o == null) grp.push(x.id); });
        var i = grp.indexOf(e.id);
        return i < 0 ? 0 : (i - (grp.length - 1) / 2) * (BD.parallelGap || 26);
    };
    var routeMode = function (m, e) {
        var S = nodeById(m, e.s), T = nodeById(m, e.t);
        if (!S || !T) return null;
        if (e.route && e.route !== 'auto') return e.route;
        if (ov1(S.x, S.x + S.w, T.x, T.x + T.w).len >= 16) return 'v';
        if (ov1(S.y, S.y + S.h, T.y, T.y + T.h).len >= 16) return 'h';
        return 'vh';
    };
    var clipOut = function (n, to) {
        var cx = n.x + n.w / 2, cy = n.y + n.h / 2, dx = to[0] - cx, dy = to[1] - cy, hw = n.w / 2 || 1, hh = n.h / 2 || 1, t;
        if (!dx && !dy) return [cx, cy];
        var cn = shapeOf(n).conn;
        if (cn === 'ellipse') t = 1 / Math.sqrt(dx * dx / (hw * hw) + dy * dy / (hh * hh));
        else if (cn === 'diamond') t = 1 / (Math.abs(dx) / hw + Math.abs(dy) / hh);
        else t = Math.min(dx ? hw / Math.abs(dx) : Infinity, dy ? hh / Math.abs(dy) : Infinity);
        return [cx + dx * t, cy + dy * t];
    };
    var curveFrame = function (S, T) {
        var a = [S.x + S.w / 2, S.y + S.h / 2], b = [T.x + T.w / 2, T.y + T.h / 2];
        var dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy) || 1;
        return { m: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], nx: -dy / len, ny: dx / len, len: len };
    };
    var route = function (m, e) {
        var S = nodeById(m, e.s), T = nodeById(m, e.t);
        if (!S || !T) return null;
        var mode = routeMode(m, e);
        var scx = S.x + S.w / 2, scy = S.y + S.h / 2, tcx = T.x + T.w / 2, tcy = T.y + T.h / 2;
        var off = e.o != null ? e.o : autoOff(m, e);
        if (mode === 'straight') return { mode: mode, pts: [clipOut(S, [tcx, tcy]), clipOut(T, [scx, scy])] };
        if (mode === 'curve') {
            var f = curveFrame(S, T), o = e.o != null ? e.o : f.len * 0.25;
            var cp = [f.m[0] + f.nx * o, f.m[1] + f.ny * o], b0 = clipOut(S, cp), b1 = clipOut(T, cp);
            return { mode: mode, pts: [b0, b1], c: cp, q: [(b0[0] + 2 * cp[0] + b1[0]) / 4, (b0[1] + 2 * cp[1] + b1[1]) / 4] };
        }
        if (mode === 'v') {
            var xo = ov1(S.x, S.x + S.w, T.x, T.x + T.w);
            var x = xo.len > 8 ? clamp(xo.mid + off, xo.a + 4, xo.b - 4) : (scx + tcx) / 2;
            var down = tcy >= scy;
            return { mode: mode, pts: [[x, down ? S.y + S.h : S.y], [x, down ? T.y : T.y + T.h]] };
        }
        if (mode === 'h') {
            var yo = ov1(S.y, S.y + S.h, T.y, T.y + T.h);
            var y = yo.len > 8 ? clamp(yo.mid + off, yo.a + 4, yo.b - 4) : (scy + tcy) / 2;
            var right = tcx >= scx;
            return { mode: mode, pts: [[right ? S.x + S.w : S.x, y], [right ? T.x : T.x + T.w, y]] };
        }
        if (mode === 'hv') {
            var sy = clamp(scy + (e.o || 0), S.y + 4, S.y + S.h - 4);
            var ex = clamp(tcx + (e.o2 || 0), T.x + 4, T.x + T.w - 4);
            var sx = ex >= scx ? S.x + S.w : S.x;
            var ey = sy <= tcy ? T.y : T.y + T.h;
            return { mode: mode, pts: [[sx, sy], [ex, sy], [ex, ey]] };
        }
        // 'vh'
        var sx2 = clamp(scx + (e.o || 0), S.x + 4, S.x + S.w - 4);
        var ey2 = clamp(tcy + (e.o2 || 0), T.y + 4, T.y + T.h - 4);
        var sy2 = ey2 >= scy ? S.y + S.h : S.y;
        var ex2 = sx2 <= tcx ? T.x : T.x + T.w;
        return { mode: 'vh', pts: [[sx2, sy2], [sx2, ey2], [ex2, ey2]] };
    };
    // 선 글자 자리 — 가장 긴 토막 가운데, 세로선이면 왼쪽·가로선이면 위(곡선은 곡선 한가운데)
    var labelPos = function (r, e) {
        var d = e.ld || [0, 0];
        if (r.q) return { x: r.q[0] + d[0], y: r.q[1] - 8 + d[1], anchor: 'middle' };
        var pts = r.pts, best = 0, bl = -1;
        for (var i = 0; i < pts.length - 1; i++) {
            var l = Math.abs(pts[i + 1][0] - pts[i][0]) + Math.abs(pts[i + 1][1] - pts[i][1]);
            if (l > bl) { bl = l; best = i; }
        }
        var a = pts[best], b = pts[best + 1], vert = Math.abs(b[0] - a[0]) < 1;
        var x = (a[0] + b[0]) / 2, y = (a[1] + b[1]) / 2;
        return vert ? { x: x - 8 + d[0], y: y + d[1], anchor: 'end' } : { x: x + d[0], y: y - 8 + d[1], anchor: 'middle' };
    };
    var edgePathD = function (r) {
        if (r.c) return 'M' + R(r.pts[0][0]) + ' ' + R(r.pts[0][1]) + ' Q' + R(r.c[0]) + ' ' + R(r.c[1]) + ' ' + R(r.pts[1][0]) + ' ' + R(r.pts[1][1]);
        return r.pts.map(function (p, i) { return (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1); }).join(' ');
    };

    // ── 🖌 SVG 그리기(화면·PNG 같은 함수) ───────────────────────────────
    var textLines = function (s) { return String(s == null ? '' : s).split(/\r?\n/); };
    var charW = function (ch, sz) { return /[ᄀ-ᇿ⺀-鿿가-힯＀-￯]/.test(ch) ? sz * 0.95 : /[A-Z0-9]/.test(ch) ? sz * 0.62 : sz * 0.53; };
    var measure = function (s, sz, bold) { var w = 0; for (var i = 0; i < s.length; i++) w += charW(s[i], sz); return w * (bold ? 1.06 : 1); };
    // 자동 줄바꿈(도형 글자 상자 폭) — 낱말 단위, 한 낱말이 너무 길면 글자 단위
    var wrapText = function (text, maxW, sz, bold) {
        var out = [];
        textLines(text).forEach(function (line) {
            if (measure(line, sz, bold) <= maxW) { out.push(line); return; }
            var cur = '', words = line.match(/\S+\s*|\s+/g) || [''];
            words.forEach(function (wd) {
                if (measure(cur + wd.replace(/\s+$/, ''), sz, bold) <= maxW) { cur += wd; return; }
                if (cur) { out.push(cur.replace(/\s+$/, '')); cur = ''; }
                if (measure(wd.replace(/\s+$/, ''), sz, bold) <= maxW) { cur = wd; return; }
                for (var i = 0; i < wd.length; i++) {
                    if (cur && measure(cur + wd[i], sz, bold) > maxW) { out.push(cur); cur = ''; }
                    cur += wd[i];
                }
            });
            if (cur.replace(/\s+$/, '') || !out.length) out.push(cur.replace(/\s+$/, ''));
        });
        return out;
    };
    var textSvg = function (lines, x, y, anchor, size, color, bold, lineH, extra) {
        if (!lines.length || (lines.length === 1 && !lines[0])) return '';
        var h = '<text x="' + R(x) + '" y="' + R(y) + '" text-anchor="' + anchor + '" font-size="' + size + '" fill="' + _esc(color)
              + '" font-family="' + _esc(BD.font) + '"' + (bold ? ' font-weight="bold"' : '') + (extra || '') + '>';
        lines.forEach(function (ln, i) {
            h += '<tspan x="' + R(x) + '" dy="' + (i === 0 ? 0 : lineH) + '">' + _esc(ln || ' ') + '</tspan>';
        });
        return h + '</text>';
    };
    var textAlign = function (n) {
        var ha = n.ha || (n.align === 'tl' ? 'l' : 'c'), va = n.va || (n.align === 'tl' ? 't' : 'm');
        return { ha: ha, va: va };
    };
    var dashOf = function (dt, legacy, legacyVal) {
        if (dt && BD.dashes[dt]) return ' stroke-dasharray="' + BD.dashes[dt] + '"';
        if (dt === 'solid') return '';
        return legacy ? ' stroke-dasharray="' + legacyVal + '"' : '';
    };
    var shade = function (c, f) {
        var m = /^#([0-9a-f]{6})$/i.exec(c || '');
        if (!m || !f) return c;
        var v = parseInt(m[1], 16), k = f === 'dk' ? -0.25 : 0.35;
        var mix = function (x) { return Math.round(k < 0 ? x * (1 + k) : x + (255 - x) * k); };
        return '#' + ((1 << 24) + (mix(v >> 16 & 255) << 16) + (mix(v >> 8 & 255) << 8) + mix(v & 255)).toString(16).slice(1);
    };
    var mkId = function (head, col) { return 'bdA' + (head || 'tri') + String(col || '#000').replace(/[^0-9a-z]/gi, ''); };
    var markerAttr = function (arrow, head, col) {
        var id = mkId(head, col), s = '';
        if (arrow === 'end' || arrow === 'both') s += ' marker-end="url(#' + id + ')"';
        if (arrow === 'start' || arrow === 'both') s += ' marker-start="url(#' + id + ')"';
        return s;
    };
    var flipAttr = function (n) {
        if (!n.fh && !n.fv) return '';
        return ' transform="translate(' + (n.fh ? R(n.w) : 0) + ' ' + (n.fv ? R(n.h) : 0) + ') scale(' + (n.fh ? -1 : 1) + ' ' + (n.fv ? -1 : 1) + ')"';
    };
    var nodeSvg = function (n, ui) {
        var S = shapeOf(n), w = n.w, h = n.h, a = adjOf(n, S);
        var tr = 'translate(' + R(n.x) + ' ' + R(n.y) + ')' + (n.rot ? ' rotate(' + R(n.rot) + ' ' + R(w / 2) + ' ' + R(h / 2) + ')' : '');
        var out = '<g data-bd-n="' + _esc(n.id) + '" transform="' + tr + '"' + (ui ? ' style="cursor:move"' : '') + '>';
        var shadow = n.shadow ? ' filter="url(#bdSh)"' : '';
        if (S.line) {
            var col = n.stroke && n.stroke !== 'none' ? n.stroke : '#000000', d0 = S.d(w, h, a, n);
            out += '<g' + flipAttr(n) + shadow + '>';
            if (ui) out += '<path d="' + d0 + '" fill="none" stroke="rgba(0,0,0,0)" stroke-width="12"/>';
            out += '<path d="' + d0 + '" fill="none" stroke="' + _esc(col) + '" stroke-width="' + (+n.sw || 1.6) + '" stroke-linecap="round" stroke-linejoin="round"'
                 + dashOf(n.dt, n.dash, '6 4') + markerAttr(n.ah || 'none', n.head, col) + (ui ? ' style="pointer-events:none"' : '') + '/></g>';
            return out + '</g>';
        }
        var fill = n.fill && n.fill !== 'none' ? n.fill : 'none';
        var stroke = n.stroke && n.stroke !== 'none' ? n.stroke : (ui && n.kind === 'text' ? '#cfd8e3' : 'none');
        var sw = n.sw != null && n.sw !== '' ? +n.sw : (n.kind === 'ext' ? 1.2 : 2);
        var dash = dashOf(n.dt, n.dash || (ui && n.kind === 'text' && stroke === '#cfd8e3'), '5 3');
        var op = n.op ? ' fill-opacity="' + R(1 - n.op / 100) + '"' : '';
        var parts = S.d(w, h, a, n);
        if (typeof parts === 'string') parts = [{ d: parts }];
        out += '<g' + flipAttr(n) + shadow + '>';
        parts.forEach(function (p, i) {
            var pf = p.f === 'none' ? 'none' : (fill === 'none' ? (ui && i === 0 ? 'rgba(0,0,0,0)' : 'none') : shade(fill, p.f));
            out += '<path d="' + p.d + '" fill="' + _esc(pf) + '"' + (pf !== 'none' && fill !== 'none' ? op : '') + ' fill-rule="evenodd" stroke="' + _esc(stroke)
                 + '" stroke-width="' + sw + '"' + dash + ' stroke-linejoin="round"/>';
        });
        out += '</g>';
        // 글자(대칭은 글자에 안 걸린다 — PPT 와 같다)
        var tb = S.tb ? S.tb(w, h, a, n) : [0, 0, w, h];
        var sz = +n.size || 12, lh = Math.round(sz * 1.3), al = textAlign(n), padX = n.align === 'tl' && !n.ha ? 10 : 6, padY = n.align === 'tl' && !n.va ? 10 : 6;
        var lines = n.wrap ? wrapText(n.text, Math.max(10, tb[2] - padX * 2), sz, n.bold) : textLines(n.text);
        var tx = al.ha === 'l' ? tb[0] + padX : al.ha === 'r' ? tb[0] + tb[2] - padX : tb[0] + tb[2] / 2;
        var ty = al.va === 't' ? tb[1] + padY + sz : al.va === 'b' ? tb[1] + tb[3] - padY - (lines.length - 1) * lh - sz * 0.25 : tb[1] + tb[3] / 2 - (lines.length - 1) * lh / 2 + sz * 0.35;
        var extra = (n.it ? ' font-style="italic"' : '') + (n.ul ? ' text-decoration="underline"' : '') + (ui ? ' style="pointer-events:none"' : '');
        out += textSvg(lines, tx, ty, al.ha === 'l' ? 'start' : al.ha === 'r' ? 'end' : 'middle', sz, n.color, n.bold, lh, extra);
        if (n.cap) out += textSvg([n.cap], w / 2, -6, 'middle', 10.5, '#ff0000', false, 13);
        return out + '</g>';
    };
    var edgeSvg = function (m, e, ui) {
        var r = route(m, e);
        if (!r) return '';
        var d = edgePathD(r);
        var col = e.color || '#000', w = +e.width || 1.6;
        var h = '<g data-bd-e="' + _esc(e.id) + '">';
        if (ui) h += '<path d="' + d + '" fill="none" stroke="rgba(0,0,0,0)" stroke-width="12" style="cursor:pointer"/>';
        h += '<path d="' + d + '" fill="none" stroke="' + _esc(col) + '" stroke-width="' + w + '"'
           + dashOf(e.dt, e.dash, '6 4') + markerAttr(e.arrow || 'end', e.head, col) + (ui ? ' style="pointer-events:none"' : '') + '/>';
        if (e.label) {
            var lp = labelPos(r, e), sz = +e.size || 12;
            var lines = textLines(e.label);
            h += '<g data-bd-lbl="' + _esc(e.id) + '"' + (ui ? ' style="cursor:move"' : '') + '>'
               + textSvg(lines, lp.x, lp.y - (lines.length - 1) * sz * 1.3 / 2 + sz * 0.35, lp.anchor, sz, e.lcolor || '#222', !!e.lbold, Math.round(sz * 1.3)) + '</g>';
        }
        return h + '</g>';
    };
    var HEADS = {
        tri:     { ref: 9, d: function (c) { return '<path d="M0 0 L10 5 L0 10 z" fill="' + c + '"/>'; } },
        open:    { ref: 9, d: function (c) { return '<path d="M1 1 L9 5 L1 9" fill="none" stroke="' + c + '" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"/>'; } },
        stealth: { ref: 9, d: function (c) { return '<path d="M0 0 L10 5 L0 10 L3 5 z" fill="' + c + '"/>'; } },
        oval:    { ref: 5, d: function (c) { return '<circle cx="5" cy="5" r="4" fill="' + c + '"/>'; } },
        diamond: { ref: 5, d: function (c) { return '<path d="M0 5 L5 0 L10 5 L5 10 z" fill="' + c + '"/>'; } }
    };
    var markerDefs = function (m) {
        var seen = {}, h = '<defs><filter id="bdSh" x="-20%" y="-20%" width="150%" height="150%"><feDropShadow dx="2.5" dy="2.5" stdDeviation="2" flood-color="#000" flood-opacity=".3"/></filter>';
        var add = function (head, col) {
            head = HEADS[head] ? head : 'tri'; col = col || '#000';
            var id = mkId(head, col);
            if (seen[id]) return; seen[id] = 1;
            h += '<marker id="' + id + '" viewBox="0 0 10 10" refX="' + HEADS[head].ref + '" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">' + HEADS[head].d(_esc(col)) + '</marker>';
        };
        m.edges.forEach(function (e) { add(e.head, e.color || '#000'); });
        m.nodes.forEach(function (n) { if (isLine(n)) add(n.head, n.stroke && n.stroke !== 'none' ? n.stroke : '#000000'); });
        return h + '</defs>';
    };
    var drawOrder = function (m) {
        return m.nodes.filter(function (n) { return n.kind === 'zone'; }).concat(m.nodes.filter(function (n) { return n.kind !== 'zone'; }));
    };
    // 그림 전체 SVG(PNG 용) — 내용이 있는 범위만 잘라 여백을 둔다
    var contentBox = function (m) {
        var x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity;
        var add = function (a, b, c, d) { x1 = Math.min(x1, a); y1 = Math.min(y1, b); x2 = Math.max(x2, c); y2 = Math.max(y2, d); };
        m.nodes.forEach(function (n) {
            var g = n.shadow ? 5 : 0;
            nodeCorners(n).forEach(function (p) { add(p[0] - 2, p[1] - 2, p[0] + 2 + g, p[1] + 2 + g); });
        });
        m.edges.forEach(function (e) {
            var r = route(m, e); if (!r) return;
            r.pts.concat(r.c ? [r.c] : []).forEach(function (p) { add(p[0] - 4, p[1] - 4, p[0] + 4, p[1] + 4); });
            if (e.label) {
                var lp = labelPos(r, e), lines = textLines(e.label), sz = +e.size || 12;
                var wmax = Math.max.apply(null, lines.map(function (l) { return measure(l, sz); }));
                var hh = lines.length * sz * 1.3;
                var lx = lp.anchor === 'end' ? lp.x - wmax : lp.anchor === 'middle' ? lp.x - wmax / 2 : lp.x;
                add(lx, lp.y - hh / 2 - sz, lx + wmax, lp.y + hh / 2 + 4);
            }
        });
        if (!isFinite(x1)) return null;
        var g = BD.exportMargin || 14;
        return { x: x1 - g, y: y1 - g, w: x2 - x1 + g * 2, h: y2 - y1 + g * 2 };
    };
    var exportSvg = function (m) {
        var b = contentBox(m);
        if (!b) return null;
        var h = '<svg xmlns="http://www.w3.org/2000/svg" width="' + Math.ceil(b.w) + '" height="' + Math.ceil(b.h) + '" viewBox="'
              + R(b.x) + ' ' + R(b.y) + ' ' + R(b.w) + ' ' + R(b.h) + '">' + markerDefs(m)
              + '<rect x="' + R(b.x) + '" y="' + R(b.y) + '" width="' + R(b.w) + '" height="' + R(b.h) + '" fill="#ffffff"/>';
        drawOrder(m).forEach(function (n) { if (n.kind === 'zone') h += nodeSvg(n, false); });
        m.edges.forEach(function (e) { h += edgeSvg(m, e, false); });
        drawOrder(m).forEach(function (n) { if (n.kind !== 'zone') h += nodeSvg(n, false); });
        return { svg: h + '</svg>', w: b.w, h: b.h };
    };
    var toPngBlob = function (m) {
        return new Promise(function (resolve, reject) {
            var ex = exportSvg(m);
            if (!ex) { reject(new Error(_t('그린 것이 없습니다', 'Nothing drawn'))); return; }
            var sc = BD.exportScale || 2;
            var img = new Image();
            var url = URL.createObjectURL(new Blob([ex.svg], { type: 'image/svg+xml;charset=utf-8' }));
            img.onload = function () {
                try {
                    var cv = document.createElement('canvas');
                    cv.width = Math.ceil(ex.w * sc); cv.height = Math.ceil(ex.h * sc);
                    var cx = cv.getContext('2d');
                    cx.fillStyle = '#fff'; cx.fillRect(0, 0, cv.width, cv.height);
                    cx.drawImage(img, 0, 0, cv.width, cv.height);
                    URL.revokeObjectURL(url);
                    cv.toBlob(function (bl) { bl ? resolve(bl) : reject(new Error('toBlob')); }, 'image/png');
                } catch (e) { reject(e); }
            };
            img.onerror = function () { URL.revokeObjectURL(url); reject(new Error(_t('그림 변환 실패', 'SVG render failed'))); };
            img.src = url;
        });
    };
    window._bdToPngBlob = toPngBlob;
    window._bdExportSvg = function (m) { var x = exportSvg(m); return x && x.svg; };
    window._bdRoute = route;
    window._bdState = function () { return ST ? clone(ST.m) : null; };   // 하네스·진단용(읽기만)
    window._bdSel = function () { return ST ? { sel: ST.sel ? clone(ST.sel) : null, ids: ST.ids.slice(), tool: ST.tool } : null; };
    window._bdSetModel = function (m) { if (!ST) return; begin(); ST.m = clone(m); end(); clearSel(); paint(); pane(); };   // 하네스(모든 도형 그려 보기)

    // ── 📋 앱 정보로 그리기(AI 0회) ────────────────────────────────────
    var shortOf = function (desc) {
        var s = String(desc || '').trim();
        if (!s) return '';
        var parts = s.split(/\s*[>|]\s*/).filter(Boolean);
        var pick = parts.length > 1 ? parts[1] : parts[0];
        return pick.length > 26 ? pick.slice(0, 25) + '…' : pick;
    };
    var specVal = function (ctx, re) {
        for (var i = 0; i < (ctx.spec || []).length; i++) {
            var r = ctx.spec[i];
            if (re.test(r.label || '') && String(r.value || '').trim() && String(r.value).trim() !== '-') return String(r.value).trim();
        }
        return '';
    };
    window._bdFromApp = function (ctxIn) {
        var ctx = ctxIn || (window._dgCollect ? window._dgCollect() : { meta: {}, spec: [], materials: [] });
        var mat = {};
        (ctx.materials || []).forEach(function (x) { mat[x.cat] = x; });
        var m = emptyModel();
        // 입력 전원 — Customer SPEC 'Input voltage' (예: DC 24V 2A = 48W / Molex 39-01-2061)
        var pin = specVal(ctx, /^input\s*voltage/i);
        var volt = ((pin.match(/(\d+(?:\.\d+)?)\s*V(?![a-z])/i) || [])[1] || '');
        volt = volt ? volt + 'V' : '';
        var pinLines = pin ? pin.split(/\s*[\/=]\s*/).filter(Boolean).slice(0, 3) : [_t('전원 입력', 'Power input')];
        var tv = specVal(ctx, /^touch\s*voltage/i);
        var tvolt = ((tv.match(/(\d+(?:\.\d+)?)\s*V/i) || [])[1] || '5') + 'V';
        // 입력 단자 — 입력·인터페이스 줄 값에서 찾는다(없으면 DP)
        var ports = [];
        (ctx.spec || []).forEach(function (r) {
            var lab = String(r.label || '') + ' ' + String(r.group || '');
            if (!/input|interface|signal|connector|video|입력/i.test(lab) || /voltage|touch|power/i.test(lab)) return;
            (BD.videoPorts || []).forEach(function (p) { if (p[1].test(String(r.value || '')) && ports.indexOf(p[0]) < 0) ports.push(p[0]); });
        });
        if (!ports.length) ports = ['DP'];
        ports = ports.slice(0, 3);
        var hasTouch = !!(mat['TOUCH CTRL'] || mat['TSP/GLASS']);
        var hasConv = !!mat['CONVERTER'];
        var inch = String((ctx.meta || {}).인치 || '').trim();
        var cap = BD.kinds.ext.cap;
        // 배경 영역
        m.nodes.push(mkNode('zone', 10, 60, { w: 880, h: 370 }));
        // 전원
        var pc = mkNode('ext', 350, 20, { w: 100, text: 'Power Cable', cap: cap });
        var pw = mkNode('red', 340, 62, { w: 120, h: 50, text: pinLines.join('\n') });
        m.nodes.push(pc, pw);
        // 표시부
        var lcd = mkNode('box', 520, 82, { w: 160, h: 62, text: (inch ? inch.replace(/["”″]?$/, '″') + ' ' : '') + 'LCD' + (mat.PANEL ? '\n' + shortOf(mat.PANEL.desc) : '') });
        var ad = mkNode('box', 520, 300, { w: 160, h: 110, text: 'AD Board' + (mat['AD BOARD'] ? ' (' + shortOf(mat['AD BOARD'].desc) + ')' : '') });
        m.nodes.push(lcd, ad);
        m.edges.push(mkEdge(pc.id, pw.id, {}));
        m.edges.push(mkEdge(pw.id, ad.id, { color: '#ff0000', label: volt, route: 'vh', o2: -25 }));
        if (hasConv) {
            var led = mkNode('box', 520, 196, { w: 110, h: 50, text: 'LED DRIVER' + '\n' + shortOf(mat.CONVERTER.desc), size: 12 });
            m.nodes.push(led);
            m.edges.push(mkEdge(ad.id, led.id, { color: '#ff0000', label: volt, o: -35 }));
            m.edges.push(mkEdge(ad.id, led.id, { color: '#ff0000', label: 'ON/OFF\nDIM', o: -15, ld: [70, 0] }));
            m.edges.push(mkEdge(led.id, lcd.id, { color: '#ff0000', label: 'B/L', o: -35 }));
        } else {
            m.edges.push(mkEdge(ad.id, lcd.id, { color: '#ff0000', label: 'B/L', o: -50 }));
        }
        m.edges.push(mkEdge(ad.id, lcd.id, { label: 'LVDS / 5V', o: 55, ld: [80, 0] }));   // 글자는 선 오른쪽(왼쪽엔 LED DRIVER)
        // 영상 입력 — 오른쪽으로 늘어선다(여럿이면 그림판·영역을 넓힌다)
        if (ports.length > 1) { m.w += (ports.length - 1) * 100; m.nodes[0].w += (ports.length - 1) * 100; }
        ports.forEach(function (p, i) {
            var c = mkNode('ext', 730 + i * 100, 20, { w: 90, text: p + ' cable', cap: i === 0 ? cap : '' });
            m.nodes.push(c);
            m.edges.push(mkEdge(c.id, ad.id, { route: 'vh', o2: 20 + i * 22 }));
        });
        // 터치
        if (hasTouch) {
            var usb = mkNode('ext', 70, 20, { w: 100, text: 'USB cable', cap: cap });
            var tc = mkNode('gray', 60, 180, { w: 120, h: 64, text: 'Touch controller' + (mat['TOUCH CTRL'] ? '\n' + shortOf(mat['TOUCH CTRL'].desc) : '') });
            var tg = mkNode('gray', 60, 350, { w: 120, h: 40, text: 'Touch glass' });
            m.nodes.push(usb, tc, tg);
            m.edges.push(mkEdge(usb.id, tc.id, { label: tvolt, ld: [44, 0] }));
            m.edges.push(mkEdge(tc.id, tg.id, {}));
        }
        return m;
    };

    // ── 🔗 첨부 연결 ─────────────────────────────────────────────────
    var isSlot = function (key) { return (window.BLOCK_DIAGRAM_SLOTS || []).indexOf(key) >= 0; };
    var docData = function (formId) { return window._docDataOf ? window._docDataOf(formId) : null; };
    // js/67 사진·첨부 칸이 부른다: 칸 아래 단추
    window._bdSlotBtnHtml = function (formId, key) {
        if (OFF() || !isSlot(key)) return '';
        return '<button onclick="window._bdOpen(\'' + _esc(formId) + '\',\'' + _esc(key) + '\',-1)"'
             + ' title="' + _esc(_t('블록·도형(PPT 와 같은 도형 갤러리)·점선 외부 장치·화살표로 블록 다이어그램을 그려 이 칸에 그림으로 넣습니다(앱 정보로 기본 배치도 가능).',
                                 'Draw a block diagram and put it in this slot as an image.')) + '"'
             + ' style="margin-left:6px; padding:4px 10px; font-size:11.5px; cursor:pointer; border:1px solid #a3d9e0;'
             + ' background:#fff; color:#00707d; border-radius:5px; font-weight:bold;">🧩 '
             + _esc(_t('블록 다이어그램 그리기', 'Draw block diagram')) + '</button>';
    };
    // 첨부 하나 아래: 그린 그림이면 [✏️ 다이어그램 고치기]
    window._bdEditLinkHtml = function (formId, key, idx, a) {
        if (OFF() || !a || !a.diagram) return '';
        return '<a href="#" onclick="window._bdOpen(\'' + _esc(formId) + '\',\'' + _esc(key) + '\',' + idx + ');return false;"'
             + ' style="font-size:10px; color:var(--ui-accent, #00707d); margin-right:8px;">✏️ ' + _esc(_t('다이어그램 고치기', 'Edit diagram')) + '</a>';
    };
    // 이 프로젝트 문서에 그려 둔 다이어그램 전부(다른 문서·모델·리비전에서 가져오기용)
    var allDiagrams = function () {
        var out = [], seen = [];
        var walk = function (o, path) {
            if (!o || typeof o !== 'object' || seen.indexOf(o) >= 0) return;
            seen.push(o);
            if (Array.isArray(o)) { o.forEach(function (x) { walk(x, path); }); return; }
            if (o.diagram && o.diagram.nodes && typeof o.at === 'string') out.push({ path: path, a: o });
            for (var k in o) {
                if (!Object.prototype.hasOwnProperty.call(o, k) || k === 'diagram') continue;
                if (o._revMoved && k !== 'revisions') continue;   // 리비전으로 옮겨 간 옛 칸(js/67 `_docContainer`) — 같은 그림이 R1 에 있다
                walk(o[k], path ? path + ' › ' + k : k);
            }
        };
        walk((window.tabData || {}).documents, '');
        return out;
    };
    var docLabel = function (path) {
        // 'design-input#MVD › revisions › R1 › att › att_di_block' → 'design-input#MVD · R1'
        var p = String(path || '').split(' › ');
        var doc = p[0] || '', rev = '';
        p.forEach(function (x) { if (/^R\d+$/.test(x)) rev = x; });
        var forms = window.DOC_FORMS || [];
        var fid = doc.split(/[@#]/)[0];
        var f = forms.filter(function (x) { return x.id === fid; })[0];
        return (f ? f.label : fid) + doc.slice(fid.length).replace(/^#/, ' · ').replace(/@/, ' · ') + (rev ? ' · ' + rev : '');
    };

    // ── 🪟 편집기 창 ──────────────────────────────────────────────────
    var BTN = function (kind) { return (window._uiBtnStyle ? window._uiBtnStyle(kind) : 'border:1px solid #cfd8e3; background:#fff; color:#00707d; border-radius:6px;') + ' height:26px; padding:0 9px; cursor:pointer; font-size:12px; white-space:nowrap;'; };
    var SBTN = function (on) { return BTN() + ' height:24px; padding:0 7px; min-width:26px;' + (on ? ' background:var(--modal-hdr-bg,#e0f5f7) !important; font-weight:bold;' : ''); };
    var ensureStyle = function () {
        if (document.getElementById('bdiag-style')) return;
        var s = document.createElement('style');
        s.id = 'bdiag-style';
        s.textContent = [
            '#bdiag-box .bd-pane{border-left:1px solid var(--ui-cell-line,#e3e8ee); padding:10px 12px; overflow:auto; font-size:12px; color:#333;}',
            '#bdiag-box .bd-pane label{display:block; margin:8px 0 3px; color:#555; font-size:11.5px;}',
            '#bdiag-box .bd-pane .bd-sec{margin-top:10px; padding-top:6px; border-top:1px solid var(--ui-cell-line,#e3e8ee); color:var(--ui-accent,#00707d); font-weight:bold; font-size:11.5px;}',
            '#bdiag-box .bd-pane input[type=text], #bdiag-box .bd-pane input[type=number], #bdiag-box .bd-pane textarea, #bdiag-box .bd-pane select{width:100%; box-sizing:border-box; border:1px solid var(--ui-cell-line,#cfd8e3); border-radius:6px; padding:4px 7px; font-size:12px; font-family:inherit; color:#333;}',
            '#bdiag-box .bd-pane input[type=range]{width:100%;}',
            '#bdiag-box .bd-row{display:flex; gap:6px; align-items:center; flex-wrap:wrap;}',
            '#bdiag-box .bd-row > div{flex:1; min-width:0;}',
            '#bdiag-box .bd-sw{display:inline-block; width:18px; height:18px; border-radius:4px; border:1px solid #bbb; margin:0 3px 3px 0; cursor:pointer; vertical-align:middle;}',
            '#bdiag-box .bd-sw.on{outline:2px solid var(--ui-accent,#00707d); outline-offset:1px;}',
            '#bdiag-box .bd-qs{display:inline-flex; align-items:center; justify-content:center; width:26px; height:20px; border-radius:4px; margin:0 3px 3px 0; cursor:pointer; font-size:11px; font-weight:bold; box-sizing:border-box;}',
            '#bdiag-box .bd-hint{color:#888; font-size:11px; line-height:1.6;}',
            '#bdiag-canvas{flex:1; min-width:0; overflow:auto; background:#f4f6f8; position:relative;}',
            '#bdiag-canvas svg{display:block; background:#fff; margin:16px; box-shadow:0 1px 4px rgba(0,0,0,.12); user-select:none;}',
            '#bdiag-box .bd-tool.on{background:var(--modal-hdr-bg,#e0f5f7) !important; font-weight:bold;}',
            '#bdiag-gal{position:absolute; z-index:5; background:#fff; border:1px solid #ced4da; border-radius:8px; box-shadow:0 6px 20px rgba(0,0,0,.15); padding:8px 10px; width:430px; max-height:70%; overflow:auto;}',
            '#bdiag-gal .bd-gh{font-size:11.5px; font-weight:bold; color:#555; margin:6px 0 3px;}',
            '#bdiag-gal .bd-gi{display:inline-flex; align-items:center; justify-content:center; width:34px; height:28px; border:1px solid transparent; border-radius:4px; cursor:pointer; background:#fff; padding:0;}',
            '#bdiag-gal .bd-gi:hover{border-color:var(--ui-accent,#00707d); background:var(--modal-hdr-bg,#e0f5f7);}',
            '#bdiag-gal .bd-gi svg{pointer-events:none;}'
        ].join('\n');
        document.head.appendChild(s);
    };
    var ensureModal = function () {
        var ov = document.getElementById(OV);
        if (ov) return ov;
        ensureStyle();
        ov = document.createElement('div');
        ov.id = OV;
        ov.style.cssText = 'display:none; position:fixed; inset:0; z-index:9600; pointer-events:none;';
        ov.innerHTML = '<div id="bdiag-box" style="pointer-events:all; position:fixed; left:50%; top:5%; transform:translateX(-50%);'
            + ' width:min(1280px,96vw); height:86vh; display:flex; flex-direction:column; background:#fff; border:1px solid #a3d9e0;'
            + ' border-radius:10px; box-shadow:0 8px 28px rgba(0,0,0,.18); overflow:hidden;">'
            + '<div id="bdiag-drag" style="flex-shrink:0; display:flex; align-items:center; justify-content:space-between; gap:10px;'
            + ' padding:13px 18px; background:#e0f5f7; border-bottom:1px solid #a3d9e0; color:#00707d; font-weight:bold; font-size:15px; cursor:grab;">'
            + '<span id="bdiag-title">🧩 ' + _esc(_t('블록 다이어그램', 'Block diagram')) + '</span>'
            + '<button onclick="window._bdClose()" title="' + _esc(_t('닫기', 'Close')) + '" style="background:var(--modal-icon-bg); border:1px solid var(--modal-icon-border);'
            + ' color:var(--modal-icon-text); border-radius:6px; font-size:16px; cursor:pointer; width:28px; height:28px;">✕</button></div>'
            + '<div id="bdiag-bar" style="flex-shrink:0; display:flex; flex-wrap:wrap; align-items:center; gap:4px; padding:7px 12px; border-bottom:1px solid var(--ui-cell-line,#e3e8ee);"></div>'
            + '<div style="flex:1; min-height:0; display:flex;">'
            + '<div id="bdiag-canvas"></div>'
            + '<div id="bdiag-pane" class="bd-pane" style="width:268px; flex-shrink:0;"></div></div>'
            + '<div id="bdiag-gal" style="display:none;"></div></div>';
        document.body.appendChild(ov);
        if (window._makeDraggable) { try { window._makeDraggable('bdiag-box', 'bdiag-drag'); } catch (e) { /* 틀 실패가 기능을 막지 않게 */ } }
        if (window._bindClickToFront) { try { window._bindClickToFront(OV); } catch (e) { /* 〃 */ } }
        wireCanvas();
        return ov;
    };
    var isOpen = function () { var o = document.getElementById(OV); return !!(o && o.style.display !== 'none' && ST); };

    // 되돌리기 — 바꾸기 시작할 때의 모습을 쌓는다
    var _pre = null;
    var begin = function () { if (_pre == null) _pre = JSON.stringify(ST.m); };
    var end = function () {
        if (_pre == null) return;
        var now = JSON.stringify(ST.m);
        if (now !== _pre) { ST.undo.push(_pre); if (ST.undo.length > BD.undoMax) ST.undo.shift(); ST.redo = []; ST.dirty = true; }
        _pre = null;
    };
    var change = function (fn) { begin(); fn(); end(); paint(); };
    var fixSel = function () {
        ST.ids = ST.ids.filter(function (id) { return !!nodeById(ST.m, id); });
        if (ST.sel && !(ST.sel.k === 'n' ? nodeById(ST.m, ST.sel.id) : edgeById(ST.m, ST.sel.id))) ST.sel = ST.ids.length ? { k: 'n', id: ST.ids[ST.ids.length - 1] } : null;
    };
    var undo = function () {
        if (!ST.undo.length) return;
        ST.redo.push(JSON.stringify(ST.m)); ST.m = JSON.parse(ST.undo.pop()); ST.dirty = true;
        fixSel(); paint(); pane();
    };
    var redo = function () {
        if (!ST.redo.length) return;
        ST.undo.push(JSON.stringify(ST.m)); ST.m = JSON.parse(ST.redo.pop()); ST.dirty = true;
        fixSel(); paint(); pane();
    };
    // 고르기 — ST.ids = 고른 도형들, ST.sel = 주인공(속성 칸) 하나
    var selectNode = function (id, toggle) {
        if (toggle) {
            var i = ST.ids.indexOf(id);
            if (i >= 0) ST.ids.splice(i, 1); else ST.ids.push(id);
            ST.sel = ST.ids.length ? { k: 'n', id: ST.ids[ST.ids.length - 1] } : null;
        } else { ST.ids = [id]; ST.sel = { k: 'n', id: id }; }
    };
    var selectEdge = function (id) { ST.ids = []; ST.sel = { k: 'e', id: id }; };
    var clearSel = function () { ST.ids = []; ST.sel = null; };
    var selNodes = function () { return ST.ids.map(function (id) { return nodeById(ST.m, id); }).filter(Boolean); };

    var TOOLS = [
        ['select', '🖱', '선택·이동', 'Select'], ['box', '▭', '블록', 'Block'], ['gray', '▭', '회색 블록', 'Gray block'],
        ['red', '▭', '전원 블록', 'Power block'], ['ext', '┆', '외부(점선)', 'External'], ['text', 'T', '글자', 'Text'],
        ['zone', '▦', '영역', 'Zone'], ['edge', '↗', '연결선', 'Connector']
    ];
    var isShapeTool = function (t) { return !!t && (t.indexOf('shape:') === 0 || (!!BD.kinds[t] && t !== 'shape' && t !== 'line')); };
    var sep = '<span style="width:1px;height:20px;background:var(--ui-cell-line,#e3e8ee);margin:0 6px;"></span>';
    var bar = function () {
        var el = document.getElementById('bdiag-bar');
        if (!el) return;
        var h = '';
        TOOLS.forEach(function (t, ti) {
            var k = BD.kinds[t[0]];
            var swc = k && k.fill && k.fill !== 'none' && t[0] !== 'ext' ? '<span style="display:inline-block;width:10px;height:10px;border-radius:2px;background:' + k.fill + ';margin-right:3px;vertical-align:-1px;"></span>' : '';
            h += '<button class="bd-tool' + (ST.tool === t[0] ? ' on' : '') + '" data-bd-tool="' + t[0] + '" style="' + BTN() + '" title="'
               + _esc(_t(t[2], t[3]) + (t[0] === 'edge' ? _t(' — 시작 도형을 누르고 끝 도형을 누릅니다(도형을 옮기면 따라갑니다)', ' — click source then target') : t[0] === 'select' ? '' : _t(' — 그림을 누르거나 끌어서 놓습니다', ' — click or drag on the canvas'))) + '">'
               + swc + _esc(t[1] + ' ' + _t(t[2], t[3])) + '</button>';
            if (ti === 0) {   // 선택 바로 뒤 = PPT '도형' 갤러리
                var cur = ST.tool && ST.tool.indexOf('shape:') === 0 ? ST.tool.slice(6) : '';
                h += '<button class="bd-tool' + (cur || ST.galOpen ? ' on' : '') + '" data-bd-act="gal" style="' + BTN() + '" title="'
                   + _esc(_t('PPT 와 같은 도형 — 선·사각형·기본 도형·블록 화살표·순서도·별·설명선', 'Shapes gallery')) + '">🔷 '
                   + _esc(cur ? shapeName(cur) : _t('도형', 'Shapes')) + ' ▾</button>';
            }
        });
        var nSel = ST.ids.length || (ST.sel ? 1 : 0);
        h += sep
           + '<button data-bd-act="undo" style="' + BTN() + '" title="Ctrl+Z"' + (ST.undo.length ? '' : ' disabled') + '>↶</button>'
           + '<button data-bd-act="redo" style="' + BTN() + '" title="Ctrl+Y"' + (ST.redo.length ? '' : ' disabled') + '>↷</button>'
           + '<button data-bd-act="del" style="' + BTN('danger') + '" title="Delete"' + (nSel ? '' : ' disabled') + '>🗑️</button>'
           + '<button data-bd-act="fmt" class="bd-tool' + (ST.fmt ? ' on' : '') + '" style="' + BTN() + '" title="' + _esc(_t('서식 복사 — 고른 도형의 색·선·글꼴을 다음에 누르는 도형에 입힙니다', 'Format painter')) + '"'
           + (ST.sel && ST.sel.k === 'n' ? '' : ' disabled') + '>🖌 ' + _esc(_t('서식 복사', 'Format')) + '</button>'
           + '<button data-bd-act="snap" class="bd-tool' + (ST.snapOn ? ' on' : '') + '" style="' + BTN() + '" title="' + _esc(_t('격자 맞춤(끄면 1px 단위 — 끌 때 Alt 를 누르고 있어도 잠깐 꺼짐)', 'Snap to grid (hold Alt to bypass)')) + '"># ' + _esc(_t('격자', 'Grid')) + '</button>'
           + sep
           + '<button data-bd-act="app" style="' + BTN() + '" title="' + _esc(_t('주요자재·Customer SPEC·인치로 기본 배치를 만듭니다(지금 그림을 바꿉니다 — Ctrl+Z 로 되돌림)', 'Build a starting layout from app data')) + '">📋 ' + _esc(_t('앱 정보로 그리기', 'From app data')) + '</button>';
        var others = allDiagrams().filter(function (x) { return !(ST.idx >= 0 && x.a === ST.att); });
        if (others.length) {
            h += '<select data-bd-act="import" style="' + (window._uiSelectStyle ? window._uiSelectStyle(false) : '') + ' height:26px; max-width:230px;" title="'
               + _esc(_t('이 프로젝트의 다른 문서(PRODUCT SPEC·설계입력기준서·다른 모델)에 그린 다이어그램을 가져와 고칩니다', 'Copy a diagram drawn in another document')) + '">'
               + '<option value="">📂 ' + _esc(_t('다른 문서 것 가져오기', 'Copy from another doc')) + '</option>';
            others.forEach(function (x, i) { h += '<option value="' + i + '">' + _esc(docLabel(x.path) + ' — ' + String(x.a.at || '').slice(0, 10)) + '</option>'; });
            h += '</select>';
            ST._others = others;
        }
        h += '<span style="flex:1"></span>'
           + '<button data-bd-act="save" style="' + BTN('accent') + ' font-weight:bold;">💾 ' + _esc(ST.idx >= 0 ? _t('고친 그림으로 바꾸기', 'Replace image') : _t('문서에 넣기', 'Insert into document')) + '</button>';
        el.innerHTML = h;
    };

    // 🔷 도형 갤러리
    var galIcon = function (id) {
        var S = SH[id];
        if (!S) return '';
        var w = 24, h = 18, col = '#2f528f';
        if (S.w && S.h && S.h > S.w) { w = 12; h = 22; }
        if (S.call) { h = 12; }
        var n = { id: 'g', shape: id, x: 0, y: 0, w: w, h: h, fill: S.line ? 'none' : '#dce6f2', stroke: col, sw: 1.1, ah: S.ah, head: 'tri', tip: S.call ? [0.2, 1.6] : null };
        if (S.line) { n.h = id === 'line' || id === 'arrowLine' || id === 'dblArrowLine' ? 14 : 16; n.w = 24; }
        var body = nodeSvg(n, false).replace(/<text[\s\S]*?<\/text>/g, '').replace(/url\(#bdA[^)]*\)/g, 'url(#bdGalA)').replace(/ filter="[^"]*"/g, '');
        return '<svg width="30" height="26" viewBox="-3 -3 ' + (w + 6) + ' ' + (Math.max(h, S.call ? 20 : h) + 6) + '" xmlns="http://www.w3.org/2000/svg">'
             + '<defs><marker id="bdGalA" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="' + col + '"/></marker></defs>'
             + body + '</svg>';
    };
    var recentShapes = function () { try { return JSON.parse(localStorage.getItem('gantt_bd_recent_shapes') || '[]').filter(function (id) { return !!SH[id]; }); } catch (e) { return []; } };
    var pushRecent = function (id) {
        if (!id) return;
        try { var r = recentShapes().filter(function (x) { return x !== id; }); r.unshift(id); localStorage.setItem('gantt_bd_recent_shapes', JSON.stringify(r.slice(0, BD.recentMax || 8))); } catch (e) { /* 기억만 */ }
    };
    var openGallery = function (btn) {
        var g = document.getElementById('bdiag-gal'), box = document.getElementById('bdiag-box');
        if (!g || !box) return;
        var item = function (id, ko, en) { return '<button class="bd-gi" data-bd-shape="' + id + '" title="' + _esc(ko ? _t(ko, en) : shapeName(id)) + '">' + galIcon(id) + '</button>'; };
        var h = '', rec = recentShapes();
        if (rec.length) h += '<div class="bd-gh">' + _esc(_t('최근에 사용한 도형', 'Recently used')) + '</div>' + rec.map(function (id) { return item(id); }).join('');
        GAL.forEach(function (grp) {
            h += '<div class="bd-gh">' + _esc(_t(grp.ko, grp.en)) + '</div>'
               + grp.items.map(function (it) { var x = galItem(it); return SH[x.id] ? item(x.id, x.ko, x.en) : ''; }).join('');
        });
        h += '<div class="bd-hint" style="margin-top:8px;">' + _esc(_t('고른 뒤 그림을 끌면 그 크기로(Shift = 정비율·선은 45° 단위), 누르기만 하면 기본 크기로 놓입니다. 도형끼리 이어 따라다니는 선은 ↗ 연결선.',
            'Pick, then drag on the canvas (Shift = keep ratio) or click for default size.')) + '</div>';
        g.innerHTML = h;
        var br = btn.getBoundingClientRect(), bb = box.getBoundingClientRect();
        g.style.left = Math.max(6, br.left - bb.left) + 'px';
        g.style.top = (br.bottom - bb.top + 4) + 'px';
        g.style.display = 'block';
        ST.galOpen = true;
    };
    var closeGallery = function () { var g = document.getElementById('bdiag-gal'); if (g) g.style.display = 'none'; if (ST) ST.galOpen = false; };

    // 그림판(SVG) — 선택 표시·손잡이 포함
    var acc = 'var(--ui-accent,#00707d)';
    var polyAttr = function (pts) { return pts.map(function (p) { return R(p[0]) + ',' + R(p[1]); }).join(' '); };
    var handleRect = function (attr, p, cur, fill) {
        return '<rect ' + attr + ' x="' + R(p[0] - 5) + '" y="' + R(p[1] - 5) + '" width="10" height="10" fill="' + (fill || '#fff') + '" stroke="' + acc + '" stroke-width="1.5" style="cursor:' + cur + '"/>';
    };
    var RS_DIRS = [['nw', 0, 0, 'nwse-resize'], ['n', 0.5, 0, 'ns-resize'], ['ne', 1, 0, 'nesw-resize'], ['e', 1, 0.5, 'ew-resize'],
                   ['se', 1, 1, 'nwse-resize'], ['s', 0.5, 1, 'ns-resize'], ['sw', 0, 1, 'nesw-resize'], ['w', 0, 0.5, 'ew-resize']];
    var paint = function () {
        var el = document.getElementById('bdiag-canvas');
        if (!el || !ST) return;
        var m = ST.m, g = BD.grid;
        var h = '<svg id="bdiag-svg" width="' + m.w + '" height="' + m.h + '" viewBox="0 0 ' + m.w + ' ' + m.h + '" xmlns="http://www.w3.org/2000/svg">'
              + markerDefs(m)
              + '<defs><pattern id="bdGrid" width="' + g * 2 + '" height="' + g * 2 + '" patternUnits="userSpaceOnUse"><path d="M ' + g * 2 + ' 0 L 0 0 0 ' + g * 2 + '" fill="none" stroke="#eef1f4" stroke-width="1"/></pattern></defs>'
              + '<rect data-bd-bg="1" x="0" y="0" width="' + m.w + '" height="' + m.h + '" fill="url(#bdGrid)"/>';
        drawOrder(m).forEach(function (n) { if (n.kind === 'zone') h += nodeSvg(n, true); });
        m.edges.forEach(function (e) { h += edgeSvg(m, e, true); });
        drawOrder(m).forEach(function (n) { if (n.kind !== 'zone') h += nodeSvg(n, true); });
        // 연결 대기(시작 도형)
        if (ST.pend) {
            var pn = nodeById(m, ST.pend);
            if (pn) h += '<polygon points="' + polyAttr(nodeCorners(pn).slice(0, 4)) + '" fill="none" stroke="#f59f00" stroke-width="2" stroke-dasharray="4 3" pointer-events="none"/>';
        }
        // 만드는 중(끌기 미리보기)
        if (ST.ghost) h += '<g opacity=".55" pointer-events="none">' + nodeSvg(ST.ghost, false) + '</g>';
        if (ST.band) h += '<rect x="' + R(ST.band.x) + '" y="' + R(ST.band.y) + '" width="' + R(ST.band.w) + '" height="' + R(ST.band.h) + '" fill="rgba(0,112,125,.08)" stroke="' + acc + '" stroke-dasharray="4 3" pointer-events="none"/>';
        // 선택 표시
        var nodes = selNodes();
        if (nodes.length > 1 || (nodes.length === 1 && ST.tool === 'edge')) {
            nodes.forEach(function (n) {
                h += isLine(n) ? '<line x1="' + R(lineEnds(n)[0][0]) + '" y1="' + R(lineEnds(n)[0][1]) + '" x2="' + R(lineEnds(n)[1][0]) + '" y2="' + R(lineEnds(n)[1][1]) + '" stroke="' + acc + '" stroke-width="5" stroke-opacity=".3" pointer-events="none"/>'
                     : '<polygon points="' + polyAttr(nodeCorners(n).slice(0, 4)) + '" fill="none" stroke="' + acc + '" stroke-width="1.5" stroke-dasharray="4 3" pointer-events="none"/>';
            });
        } else if (nodes.length === 1) {
            var n = nodes[0], S = shapeOf(n);
            if (S.line) {
                var le = lineEnds(n);
                h += handleRect('data-bd-rs="p1"', le[0], 'move') + handleRect('data-bd-rs="p2"', le[1], 'move');
            } else {
                var c4 = [[0, 0], [n.w, 0], [n.w, n.h], [0, n.h]].map(function (p) { return toGlobal(n, p[0], p[1]); });
                h += '<polygon points="' + polyAttr(c4) + '" fill="none" stroke="' + acc + '" stroke-width="1.5" stroke-dasharray="4 3" pointer-events="none"/>';
                var top = toGlobal(n, n.w / 2, 0), rh = toGlobal(n, n.w / 2, -24);
                h += '<line x1="' + R(top[0]) + '" y1="' + R(top[1]) + '" x2="' + R(rh[0]) + '" y2="' + R(rh[1]) + '" stroke="' + acc + '" stroke-width="1" pointer-events="none"/>'
                   + '<circle data-bd-rot="1" cx="' + R(rh[0]) + '" cy="' + R(rh[1]) + '" r="6" fill="#fff" stroke="' + acc + '" stroke-width="1.5" style="cursor:alias"><title>'
                   + _esc(_t('끌면 회전(Shift = 15° 단위)', 'Drag to rotate (Shift = 15°)')) + '</title></circle>';
                RS_DIRS.forEach(function (k) { h += handleRect('data-bd-rs="' + k[0] + '"', toGlobal(n, k[1] * n.w, k[2] * n.h), n.rot ? 'pointer' : k[3]); });
            }
            if (S.adj) {
                var ap = adjHandle(S, n.w, n.h, adjOf(n, S)), ag = toGlobal(n, ap[0], ap[1], true);
                h += '<path data-bd-adj="1" d="M' + R(ag[0]) + ' ' + R(ag[1] - 6) + ' L' + R(ag[0] + 6) + ' ' + R(ag[1]) + ' L' + R(ag[0]) + ' ' + R(ag[1] + 6) + ' L' + R(ag[0] - 6) + ' ' + R(ag[1]) + ' Z" fill="#ffd43b" stroke="#a07800" stroke-width="1" style="cursor:pointer"><title>'
                   + _esc(_t('노란 점 — 모양 조절(모서리 둥글기·화살촉 길이 등)', 'Adjust shape')) + '</title></path>';
            }
            if (S.call) {
                var tp = tipOf(n, S), tg = toGlobal(n, tp[0], tp[1], true);
                h += '<circle data-bd-tip="1" cx="' + R(tg[0]) + '" cy="' + R(tg[1]) + '" r="6" fill="#ffd43b" stroke="#a07800" stroke-width="1" style="cursor:move"><title>'
                   + _esc(_t('끌면 설명선 꼬리 끝이 옮겨집니다', 'Drag the callout pointer')) + '</title></circle>';
            }
        } else if (ST.sel && ST.sel.k === 'e') {
            var e = edgeById(m, ST.sel.id), r = e && route(m, e);
            if (r) {
                var hp = handlePt(r);
                h += '<path d="' + edgePathD(r) + '" fill="none" stroke="' + acc + '" stroke-width="5" stroke-opacity=".25" pointer-events="none"/>';
                if (r.mode !== 'straight') h += '<circle data-bd-eh="1" cx="' + R(hp[0]) + '" cy="' + R(hp[1]) + '" r="6" fill="#ffd43b" stroke="#fff" stroke-width="1.5" style="cursor:move"><title>'
                   + _esc(_t('끌면 선 자리(꺾이는 곳·휘는 정도)가 옮겨집니다', 'Drag to move the line / bend')) + '</title></circle>';
            }
        }
        el.innerHTML = h + '</svg>';
        bar();
    };
    var handlePt = function (r) {
        if (r.q) return r.q;
        var p = r.pts;
        if (p.length === 3) return p[1];
        return [(p[0][0] + p[1][0]) / 2, (p[0][1] + p[1][1]) / 2];
    };

    // 오른쪽 속성 칸
    var sw = function (list, cur, attr) {
        return list.map(function (c) {
            return '<span class="bd-sw' + (String(cur).toLowerCase() === c.toLowerCase() ? ' on' : '') + '" data-bd-sw="' + attr + '" data-c="' + c + '" style="background:' + c + '" title="' + c + '"></span>';
        }).join('');
    };
    var noneSw = function (cur, attr) {
        return '<span class="bd-sw' + (cur === 'none' ? ' on' : '') + '" data-bd-sw="' + attr + '" data-c="none" title="' + _esc(_t('없음', 'none'))
             + '" style="background:linear-gradient(135deg,#fff 45%,#e03131 45%,#e03131 55%,#fff 55%)"></span>';
    };
    var colorIn = function (p, v, def) { return '<input type="color" data-bd-p="' + p + '" value="' + (/^#[0-9a-f]{6}$/i.test(v || '') ? v : def) + '" style="width:26px;height:20px;padding:0;border:none;vertical-align:middle;">'; };
    var optList = function (list, cur) { return list.map(function (a) { return '<option value="' + a[0] + '"' + (cur === a[0] ? ' selected' : '') + '>' + _esc(a[1]) + '</option>'; }).join(''); };
    var DT_OPTS = function () { return [['solid', _t('실선', 'Solid')], ['dash', _t('파선', 'Dash')], ['dot', _t('점선', 'Dot')], ['dashDot', _t('일점 쇄선', 'Dash-dot')], ['longDash', _t('긴 파선', 'Long dash')]]; };
    var HEAD_OPTS = function () { return [['tri', _t('삼각형', 'Triangle')], ['open', _t('열린 화살촉', 'Open')], ['stealth', _t('뾰족한 화살촉', 'Stealth')], ['oval', _t('원', 'Oval')], ['diamond', _t('다이아몬드', 'Diamond')]]; };
    var AH_OPTS = function () { return [['end', _t('끝', 'End')], ['start', _t('시작', 'Start')], ['both', _t('양쪽', 'Both')], ['none', _t('없음', 'None')]]; };
    var dtOf = function (x) { return x.dt || (x.dash ? 'dash' : 'solid'); };
    var shapeSelect = function (n) {
        var lines = isLine(n), h = '<select data-bd-p="shape">', seen = {};
        GAL.forEach(function (grp) {
            var opts = '';
            grp.items.forEach(function (it) {
                var x = galItem(it), S = SH[x.id];
                if (!S || seen[x.id] || !!S.line !== lines || S.as) return;
                seen[x.id] = 1;
                opts += '<option value="' + x.id + '"' + ((n.shape || 'rect') === x.id ? ' selected' : '') + '>' + _esc(shapeName(x.id)) + '</option>';
            });
            if (opts) h += '<optgroup label="' + _esc(_t(grp.ko, grp.en)) + '">' + opts + '</optgroup>';
        });
        return h + '</select>';
    };
    var pane = function () {
        var el = document.getElementById('bdiag-pane');
        if (!el || !ST) return;
        var m = ST.m, h = '';
        var sel = ST.sel, nodes = selNodes(), n = nodes.length === 1 ? nodes[0] : null, e = sel && sel.k === 'e' && edgeById(m, sel.id);
        if (nodes.length > 1) {
            var abtn = function (act, ic, ko, en) { return '<button data-bd-act="' + act + '" style="' + SBTN() + '" title="' + _esc(_t(ko, en)) + '">' + ic + '</button>'; };
            h += '<div style="font-weight:bold; color:var(--ui-accent,#00707d);">▣ ' + _esc(_t('도형 ' + nodes.length + '개 선택', nodes.length + ' shapes')) + '</div>'
               + '<div class="bd-sec">' + _esc(_t('맞춤', 'Align')) + '</div><div class="bd-row" style="margin-top:4px;">'
               + abtn('al-l', '⇤', '왼쪽 맞춤', 'Align left') + abtn('al-c', '↔', '가운데 맞춤', 'Align center') + abtn('al-r', '⇥', '오른쪽 맞춤', 'Align right')
               + abtn('al-t', '⤒', '위쪽 맞춤', 'Align top') + abtn('al-m', '↕', '중간 맞춤', 'Align middle') + abtn('al-b', '⤓', '아래쪽 맞춤', 'Align bottom') + '</div>'
               + '<div class="bd-row" style="margin-top:4px;">'
               + abtn('dist-h', '⋯ ' + _esc(_t('가로 간격 동일', 'Distribute H')), '가로 간격을 똑같이', 'Distribute horizontally')
               + abtn('dist-v', '⋮ ' + _esc(_t('세로 간격 동일', 'Distribute V')), '세로 간격을 똑같이', 'Distribute vertically') + '</div>'
               + '<div class="bd-row" style="margin-top:4px;">'
               + abtn('same-w', '⟷ ' + _esc(_t('너비 같게', 'Same width')), '마지막에 고른 도형 너비로', 'Same width as the last selected')
               + abtn('same-h', '⟷ ' + _esc(_t('높이 같게', 'Same height')), '마지막에 고른 도형 높이로', 'Same height as the last selected') + '</div>'
               + '<div class="bd-sec">' + _esc(_t('한꺼번에 바꾸기', 'Apply to all')) + '</div>'
               + '<label>' + _esc(_t('채우기', 'Fill')) + '</label>' + sw(BD.swatches, '', 'fill') + noneSw('', 'fill')
               + '<label>' + _esc(_t('윤곽선', 'Outline')) + '</label>' + sw(BD.lineSwatches, '', 'stroke') + noneSw('', 'stroke')
               + '<label>' + _esc(_t('글자 색', 'Text color')) + '</label>' + sw(['#ffffff', '#222222', '#ff0000', '#4472c4'], '', 'color')
               + '<div class="bd-row" style="margin-top:10px;">'
               + '<button data-bd-act="dup" style="' + BTN() + '">⧉ ' + _esc(_t('복제', 'Duplicate')) + '</button>'
               + '<button data-bd-act="front" style="' + BTN() + '">⬆ ' + _esc(_t('맨 앞으로', 'To front')) + '</button>'
               + '<button data-bd-act="back" style="' + BTN() + '">⬇ ' + _esc(_t('맨 뒤로', 'To back')) + '</button></div>'
               + '<div class="bd-hint" style="margin-top:8px;">' + _esc(_t('Shift·Ctrl+클릭 = 더하기/빼기 · 빈 곳을 끌면 사각형 안 도형을 고릅니다 · 끌면 같이 옮겨집니다.', 'Shift/Ctrl+click to add · drag on empty area to box-select.')) + '</div>';
        } else if (n && isLine(n)) {
            h += '<div style="font-weight:bold; color:var(--ui-accent,#00707d);">╱ ' + _esc(_t('선', 'Line')) + '</div>'
               + '<label>' + _esc(_t('모양', 'Shape')) + '</label>' + shapeSelect(n)
               + '<label>' + _esc(_t('선 색', 'Color')) + '</label>' + sw(BD.lineSwatches, n.stroke || '#000000', 'stroke') + colorIn('stroke', n.stroke, '#000000')
               + '<div class="bd-row"><div><label>' + _esc(_t('굵기', 'Width')) + '</label><input type="number" min="0.5" max="12" step="0.5" data-bd-p="sw" value="' + (n.sw || 1.6) + '"></div>'
               + '<div><label>' + _esc(_t('선 종류', 'Dash')) + '</label><select data-bd-p="dt">' + optList(DT_OPTS(), dtOf(n)) + '</select></div></div>'
               + '<div class="bd-row"><div><label>' + _esc(_t('화살표', 'Arrow')) + '</label><select data-bd-p="ah">' + optList(AH_OPTS(), n.ah || 'none') + '</select></div>'
               + '<div><label>' + _esc(_t('화살촉 모양', 'Head')) + '</label><select data-bd-p="head">' + optList(HEAD_OPTS(), n.head || 'tri') + '</select></div></div>'
               + '<label style="margin-top:8px;"><input type="checkbox" data-bd-p="shadow"' + (n.shadow ? ' checked' : '') + '> ' + _esc(_t('그림자', 'Shadow')) + '</label>'
               + '<div class="bd-row" style="margin-top:10px;">'
               + '<button data-bd-act="dup" style="' + BTN() + '">⧉ ' + _esc(_t('복제', 'Duplicate')) + '</button>'
               + '<button data-bd-act="front" style="' + BTN() + '">⬆ ' + _esc(_t('맨 앞', 'Front')) + '</button>'
               + '<button data-bd-act="back" style="' + BTN() + '">⬇ ' + _esc(_t('맨 뒤', 'Back')) + '</button></div>'
               + '<div class="bd-hint" style="margin-top:8px;">' + _esc(_t('끝점 네모를 끌면 길이·방향이 바뀝니다(Shift = 45° 단위). 도형에 붙어 따라다니는 선이 필요하면 ↗ 연결선.', 'Drag the end handles (Shift = 45°).')) + '</div>';
        } else if (n) {
            var al = textAlign(n);
            var tbtn = function (p, v, on, label, tip) { return '<button data-bd-act="' + p + ':' + v + '" style="' + SBTN(on) + '" title="' + _esc(tip) + '">' + label + '</button>'; };
            h += '<div style="font-weight:bold; color:var(--ui-accent,#00707d);">▭ ' + _esc(_t('도형', 'Shape')) + '</div>'
               + '<label>' + _esc(_t('모양', 'Shape')) + '</label>' + shapeSelect(n)
               + '<label>' + _esc(_t('글자 (Enter = 줄바꿈)', 'Text')) + '</label><textarea data-bd-p="text" rows="3">' + _esc(n.text) + '</textarea>'
               + '<div class="bd-row" style="margin-top:4px;">'
               + tbtn('tg', 'bold', n.bold, '<b>B</b>', _t('굵게', 'Bold')) + tbtn('tg', 'it', n.it, '<i>I</i>', _t('기울임', 'Italic')) + tbtn('tg', 'ul', n.ul, '<u>U</u>', _t('밑줄', 'Underline'))
               + '<span style="width:6px"></span>'
               + tbtn('ha', 'l', al.ha === 'l', '⯇', _t('왼쪽 맞춤', 'Left')) + tbtn('ha', 'c', al.ha === 'c', '≡', _t('가운데 맞춤', 'Center')) + tbtn('ha', 'r', al.ha === 'r', '⯈', _t('오른쪽 맞춤', 'Right'))
               + '</div><div class="bd-row" style="margin-top:4px;">'
               + tbtn('va', 't', al.va === 't', '⤒', _t('위쪽', 'Top')) + tbtn('va', 'm', al.va === 'm', '↕', _t('중간', 'Middle')) + tbtn('va', 'b', al.va === 'b', '⤓', _t('아래쪽', 'Bottom'))
               + '<span style="flex:1"></span><span><input type="number" min="6" max="60" data-bd-p="size" value="' + (n.size || 12) + '" style="width:54px" title="' + _esc(_t('글자 크기', 'Font size')) + '"> pt</span></div>'
               + '<label style="margin-top:6px;"><input type="checkbox" data-bd-p="wrap"' + (n.wrap ? ' checked' : '') + '> ' + _esc(_t('도형 폭에 맞춰 자동 줄바꿈', 'Wrap text in shape')) + '</label>'
               + '<label>' + _esc(_t('글자 색', 'Text color')) + '</label>' + sw(['#ffffff', '#222222', '#ff0000', '#4472c4', '#2f528f'], n.color, 'color') + colorIn('color', n.color, '#222222')
               + '<div class="bd-sec">' + _esc(_t('빠른 스타일', 'Quick styles')) + '</div><div style="margin-top:4px;">'
               + BD.quickStyles.map(function (q, i) {
                     return '<span class="bd-qs" data-bd-act="qs:' + i + '" title="' + _esc(_t('빠른 스타일', 'Quick style') + ' ' + (i + 1)) + '" style="background:' + (q.f === 'none' ? '#fff' : q.f) + '; border:2px solid ' + q.s + '; color:' + q.c + ';">가</span>';
                 }).join('') + '</div>'
               + '<div class="bd-sec">' + _esc(_t('채우기', 'Fill')) + '</div>' + sw(BD.swatches, n.fill, 'fill') + noneSw(n.fill, 'fill') + colorIn('fill', n.fill, '#ffffff')
               + '<label>' + _esc(_t('투명도', 'Transparency')) + ' <span id="bd-opv">' + (n.op || 0) + '%</span></label><input type="range" min="0" max="100" step="5" data-bd-p="op" value="' + (n.op || 0) + '">'
               + '<div class="bd-sec">' + _esc(_t('윤곽선', 'Outline')) + '</div>' + sw(BD.lineSwatches, n.stroke, 'stroke') + noneSw(n.stroke, 'stroke') + colorIn('stroke', n.stroke, '#000000')
               + '<div class="bd-row"><div><label>' + _esc(_t('굵기', 'Width')) + '</label><input type="number" min="0" max="12" step="0.5" data-bd-p="sw" value="' + (n.sw != null && n.sw !== '' ? n.sw : (n.kind === 'ext' ? 1.2 : 2)) + '"></div>'
               + '<div><label>' + _esc(_t('선 종류', 'Dash')) + '</label><select data-bd-p="dt">' + optList(DT_OPTS(), dtOf(n)) + '</select></div></div>'
               + '<label style="margin-top:8px;"><input type="checkbox" data-bd-p="shadow"' + (n.shadow ? ' checked' : '') + '> ' + _esc(_t('그림자', 'Shadow')) + '</label>'
               + '<div class="bd-sec">' + _esc(_t('회전 · 대칭', 'Rotate · flip')) + '</div><div class="bd-row" style="margin-top:4px;">'
               + '<span><input type="number" min="-360" max="360" step="1" data-bd-p="rot" value="' + Math.round(n.rot || 0) + '" style="width:60px"> °</span>'
               + '<button data-bd-act="rot-l" style="' + SBTN() + '" title="' + _esc(_t('왼쪽으로 90° 회전', 'Rotate left 90°')) + '">⟲</button>'
               + '<button data-bd-act="rot-r" style="' + SBTN() + '" title="' + _esc(_t('오른쪽으로 90° 회전', 'Rotate right 90°')) + '">⟳</button>'
               + '<button data-bd-act="flip-h" style="' + SBTN(n.fh) + '" title="' + _esc(_t('좌우 대칭', 'Flip horizontal')) + '">⇋</button>'
               + '<button data-bd-act="flip-v" style="' + SBTN(n.fv) + '" title="' + _esc(_t('상하 대칭', 'Flip vertical')) + '">⇵</button></div>'
               + '<div class="bd-sec">' + _esc(_t('기타', 'More')) + '</div>'
               + '<label>' + _esc(_t('빠른 서식(블록 종류)', 'Preset')) + '</label><select data-bd-p="kind">'
               + Object.keys(BD.kinds).filter(function (k) { return k !== 'line'; }).map(function (k) { return '<option value="' + k + '"' + (n.kind === k ? ' selected' : '') + '>' + _esc(BD.kinds[k].label) + '</option>'; }).join('') + '</select>'
               + '<label>' + _esc(_t('위 빨간 글자(예: Not provided by kortek)', 'Caption above')) + '</label><input type="text" data-bd-p="cap" value="' + _esc(n.cap || '') + '">'
               + '<div class="bd-row">'
               + ['x', 'y', 'w', 'h'].map(function (k) { return '<div><label>' + k.toUpperCase() + '</label><input type="number" data-bd-p="' + k + '" value="' + Math.round(n[k]) + '"></div>'; }).join('') + '</div>'
               + '<div class="bd-row" style="margin-top:10px;">'
               + '<button data-bd-act="dup" style="' + BTN() + '">⧉ ' + _esc(_t('복제', 'Duplicate')) + ' (Ctrl+D)</button>'
               + '<button data-bd-act="front" style="' + BTN() + '" title="' + _esc(_t('맨 앞으로 가져오기', 'Bring to front')) + '">⬆⬆</button>'
               + '<button data-bd-act="fwd" style="' + BTN() + '" title="' + _esc(_t('앞으로 가져오기', 'Bring forward')) + '">⬆</button>'
               + '<button data-bd-act="bwd" style="' + BTN() + '" title="' + _esc(_t('뒤로 보내기', 'Send backward')) + '">⬇</button>'
               + '<button data-bd-act="back" style="' + BTN() + '" title="' + _esc(_t('맨 뒤로 보내기', 'Send to back')) + '">⬇⬇</button></div>';
        } else if (e) {
            var rm = routeMode(m, e);
            h += '<div style="font-weight:bold; color:var(--ui-accent,#00707d);">↗ ' + _esc(_t('연결선', 'Connector')) + '</div>'
               + '<div class="bd-hint">' + _esc((nodeById(m, e.s) || {}).text || '?').split('\n')[0] + ' → ' + _esc((nodeById(m, e.t) || {}).text || '?').split('\n')[0] + '</div>'
               + '<label>' + _esc(_t('선 글자 (Enter = 줄바꿈)', 'Label')) + '</label><textarea data-bd-p="label" rows="2">' + _esc(e.label || '') + '</textarea>'
               + '<div class="bd-row"><div><label>' + _esc(_t('글자 크기', 'Size')) + '</label><input type="number" min="6" max="40" data-bd-p="esize" value="' + (e.size || 12) + '"></div>'
               + '<div><label>' + _esc(_t('글자', 'Label')) + '</label><label style="margin:0;"><input type="checkbox" data-bd-p="lbold"' + (e.lbold ? ' checked' : '') + '> ' + _esc(_t('굵게', 'Bold')) + '</label></div></div>'
               + '<label>' + _esc(_t('선 색', 'Color')) + '</label>' + sw(BD.lineSwatches, e.color || '#000000', 'ecolor') + colorIn('ecolor', e.color, '#000000')
               + '<div class="bd-row"><div><label>' + _esc(_t('굵기', 'Width')) + '</label><input type="number" min="0.5" max="12" step="0.5" data-bd-p="width" value="' + (e.width || 1.6) + '"></div>'
               + '<div><label>' + _esc(_t('선 종류', 'Dash')) + '</label><select data-bd-p="edt">' + optList(DT_OPTS(), dtOf(e)) + '</select></div></div>'
               + '<div class="bd-row"><div><label>' + _esc(_t('화살표', 'Arrow')) + '</label><select data-bd-p="arrow">' + optList(AH_OPTS(), e.arrow || 'end') + '</select></div>'
               + '<div><label>' + _esc(_t('화살촉 모양', 'Head')) + '</label><select data-bd-p="ehead">' + optList(HEAD_OPTS(), e.head || 'tri') + '</select></div></div>'
               + '<label>' + _esc(_t('경로', 'Route')) + '</label><select data-bd-p="route">'
               + optList([['auto', _t('자동 (지금: ', 'Auto (now: ') + rm + ')'], ['v', _t('곧은 세로', 'Straight vertical')], ['h', _t('곧은 가로', 'Straight horizontal')],
                          ['vh', _t('세로 → 가로 (ㄴ)', 'Vertical → horizontal')], ['hv', _t('가로 → 세로 (ㄱ)', 'Horizontal → vertical')],
                          ['straight', _t('직선(가운데끼리)', 'Straight (center to center)')], ['curve', _t('곡선', 'Curved')]], e.route || 'auto') + '</select>'
               + '<div class="bd-row" style="margin-top:10px;">'
               + '<button data-bd-act="flip" style="' + BTN() + '">⇄ ' + _esc(_t('방향 바꾸기', 'Reverse')) + '</button>'
               + '<button data-bd-act="reset-route" style="' + BTN() + '">↺ ' + _esc(_t('선 자리 자동으로', 'Auto position')) + '</button></div>'
               + '<div class="bd-hint" style="margin-top:8px;">' + _esc(_t('노란 점을 끌면 선 자리(꺾이는 곳·휘는 정도)가, 선 글자를 끌면 글자 자리가 옮겨집니다.', 'Drag the yellow dot to move the line; drag the label to move it.')) + '</div>';
        } else {
            h += '<div style="font-weight:bold; color:var(--ui-accent,#00707d);">🧩 ' + _esc(_t('그리는 법', 'How to')) + '</div>'
               + '<div class="bd-hint">'
               + _esc(_t('① 🔷 도형 ▾ 에서 PPT 와 같은 도형(선·사각형·타원·화살표·순서도·별·설명선)을, 또는 블록·외부(점선)·글자·영역을 고르고 그림을 끌어(또는 눌러) 놓습니다.', '① Pick a shape and drag on the canvas.')) + '<br>'
               + _esc(_t('② ↗ 연결선 → 시작 도형 → 끝 도형. 도형을 옮기면 선이 따라갑니다(직각·직선·곡선).', '② Connector: click source then target.')) + '<br>'
               + _esc(_t('③ 고르면 네모 8개 = 크기(Shift = 정비율), 위 동그라미 = 회전, 노란 점 = 모양 조절·설명선 꼬리.', '③ Handles: resize · rotate · adjust.')) + '<br>'
               + _esc(_t('④ 여기서 글자·채우기·투명도·윤곽선·그림자·회전·대칭을 고칩니다. 두 번 누르면 바로 글자 고치기.', '④ Edit text and format here.')) + '<br>'
               + _esc(_t('⑤ 여러 개: Shift+클릭 또는 빈 곳을 끌어 사각형 — 맞춤·간격 동일·같은 크기.', '⑤ Multi-select: Shift+click or box-select.')) + '<br>'
               + _esc(_t('⑥ 📋 앱 정보로 그리기 = 주요자재·Customer SPEC 로 기본 배치(AI 없음). 💾 문서에 넣기 → PNG 로 이 칸에.', '⑥ From app data · Insert as PNG.')) + '<br><br>'
               + _esc(_t('단축키: Delete 지우기 · Ctrl+Z/Y 되돌리기 · Ctrl+C/X/V 복사·잘라내기·붙여넣기 · Ctrl+D 복제 · Ctrl+A 모두 · 화살표 이동(Shift = 1칸) · 끌 때 Alt = 격자 끄기 · Esc 취소',
                    'Keys: Del · Ctrl+Z/Y · Ctrl+C/X/V · Ctrl+D · Ctrl+A · arrows · Alt = no snap · Esc')) + '</div>'
               + '<label>' + _esc(_t('그림판 크기 (W × H)', 'Canvas size')) + '</label><div style="display:flex; gap:8px;">'
               + '<input type="number" min="300" max="3000" step="10" data-bd-p="cw" value="' + m.w + '"><input type="number" min="200" max="3000" step="10" data-bd-p="ch" value="' + m.h + '"></div>'
               + '<div class="bd-hint" style="margin-top:6px;">' + _esc(_t('문서에 넣을 땐 그린 부분만 잘라 넣습니다(빈 여백 없음).', 'Only the drawn area is exported.')) + '</div>';
        }
        el.innerHTML = h;
    };

    var applyProp = function (p, v, input) {
        var m = ST.m, sel = ST.sel;
        if (!sel) {
            if (p === 'cw') m.w = Math.max(300, Math.min(3000, +v || m.w));
            if (p === 'ch') m.h = Math.max(200, Math.min(3000, +v || m.h));
            return;
        }
        if (sel.k === 'n') {
            var n = nodeById(m, sel.id); if (!n) return;
            if (p === 'kind') {
                var k = BD.kinds[v] || BD.kinds.box;
                n.kind = v; n.fill = k.fill; n.stroke = k.stroke; n.color = k.color; n.bold = !!k.bold; n.dash = !!k.dash; n.align = k.align;
                delete n.dt; delete n.ha; delete n.va; delete n.sw; if (k.sw) n.sw = k.sw;
                if (k.cap && !n.cap) n.cap = k.cap;
            } else if (p === 'shape') {
                n.shape = v; delete n.adj;
                if (SH[v] && SH[v].call && !n.tip) n.tip = (SH[v].tip || [0.25, 1.45]).slice();
            } else if (p === 'dash' || p === 'bold' || p === 'wrap' || p === 'shadow') n[p] = !!input.checked;
            else if (p === 'dt') { n.dt = v; n.dash = v !== 'solid'; }
            else if (p === 'op') { n.op = Math.max(0, Math.min(100, +v || 0)); var ov = document.getElementById('bd-opv'); if (ov) ov.textContent = n.op + '%'; }
            else if (p === 'sw') { var s = +v; if (isFinite(s)) n.sw = Math.max(0, Math.min(12, s)); }
            else if (p === 'rot') { var r = +v; if (isFinite(r)) n.rot = ((Math.round(r) % 360) + 360) % 360; }
            else if (p === 'size' || p === 'x' || p === 'y' || p === 'w' || p === 'h') { var num = +v; if (isFinite(num)) n[p] = (p === 'w' || p === 'h') ? Math.max(isLine(n) ? 0 : 10, num) : num; }
            else n[p] = v;
        } else {
            var e = edgeById(m, sel.id); if (!e) return;
            if (p === 'edt') { e.dt = v; e.dash = v !== 'solid'; }
            else if (p === 'width') e.width = Math.max(0.5, Math.min(12, +v || 1.6));
            else if (p === 'esize') e.size = Math.max(6, Math.min(40, +v || 12));
            else if (p === 'lbold') e.lbold = !!input.checked;
            else if (p === 'ehead') e.head = v;
            else if (p === 'ecolor') e.color = v;
            else if (p === 'route') { e.route = v; delete e.o; delete e.o2; }
            else e[p] = v;
        }
    };
    // 서식 복사 — 모양·글자·자리는 빼고 꾸밈만
    var FMT_KEYS = ['fill', 'stroke', 'color', 'bold', 'it', 'ul', 'size', 'ha', 'va', 'align', 'dash', 'dt', 'sw', 'op', 'shadow', 'wrap', 'head', 'ah'];
    var pickFmt = function (n) { var f = {}; FMT_KEYS.forEach(function (k) { if (n[k] !== undefined) f[k] = n[k]; }); f._line = isLine(n); return f; };
    var applyFmt = function (n, f) {
        FMT_KEYS.forEach(function (k) {
            if ((k === 'head' || k === 'ah') && !isLine(n)) return;
            if ((k === 'fill' || k === 'color' || k === 'size' || k === 'ha' || k === 'va' || k === 'align' || k === 'wrap') && isLine(n)) return;
            if (f[k] === undefined) delete n[k]; else n[k] = f[k];
        });
    };

    // 맞춤·분배(여러 개)
    var bboxOf = function (n) {
        var c = isLine(n) ? lineEnds(n) : [[0, 0], [n.w, 0], [n.w, n.h], [0, n.h]].map(function (p) { return toGlobal(n, p[0], p[1]); });
        var xs = c.map(function (p) { return p[0]; }), ys = c.map(function (p) { return p[1]; });
        return { x: Math.min.apply(null, xs), y: Math.min.apply(null, ys), x2: Math.max.apply(null, xs), y2: Math.max.apply(null, ys) };
    };
    var moveBy = function (n, dx, dy) { n.x = Math.round((n.x + dx) * 10) / 10; n.y = Math.round((n.y + dy) * 10) / 10; };
    var alignSel = function (how) {
        var ns = selNodes(); if (ns.length < 2) return;
        var bs = ns.map(bboxOf), X1 = Math.min.apply(null, bs.map(function (b) { return b.x; })), X2 = Math.max.apply(null, bs.map(function (b) { return b.x2; }));
        var Y1 = Math.min.apply(null, bs.map(function (b) { return b.y; })), Y2 = Math.max.apply(null, bs.map(function (b) { return b.y2; }));
        change(function () {
            ns.forEach(function (n, i) {
                var b = bs[i];
                if (how === 'l') moveBy(n, X1 - b.x, 0);
                if (how === 'r') moveBy(n, X2 - b.x2, 0);
                if (how === 'c') moveBy(n, (X1 + X2) / 2 - (b.x + b.x2) / 2, 0);
                if (how === 't') moveBy(n, 0, Y1 - b.y);
                if (how === 'b') moveBy(n, 0, Y2 - b.y2);
                if (how === 'm') moveBy(n, 0, (Y1 + Y2) / 2 - (b.y + b.y2) / 2);
            });
        });
    };
    var distSel = function (axis) {
        var ns = selNodes(); if (ns.length < 3) { _toast(_t('간격을 맞추려면 도형을 3개 이상 고르세요.', 'Select 3 or more shapes.'), 'info'); return; }
        var items = ns.map(function (n) { return { n: n, b: bboxOf(n) }; });
        var lo = axis === 'h' ? 'x' : 'y', hi = axis === 'h' ? 'x2' : 'y2';
        items.sort(function (a, b) { return (a.b[lo] + a.b[hi]) - (b.b[lo] + b.b[hi]); });
        var total = items.reduce(function (s, it) { return s + it.b[hi] - it.b[lo]; }, 0);
        var span = items[items.length - 1].b[hi] - items[0].b[lo], gap = (span - total) / (items.length - 1), pos = items[0].b[lo];
        change(function () {
            items.forEach(function (it) {
                var d = pos - it.b[lo];
                if (axis === 'h') moveBy(it.n, d, 0); else moveBy(it.n, 0, d);
                pos += it.b[hi] - it.b[lo] + gap;
            });
        });
    };
    var sameSize = function (dim) {
        var ns = selNodes(), ref = nodeById(ST.m, ST.sel && ST.sel.id); if (ns.length < 2 || !ref) return;
        change(function () { ns.forEach(function (n) { if (!isLine(n)) n[dim] = ref[dim]; }); });
    };
    var zOrder = function (act) {
        var ids = ST.ids.slice(); if (!ids.length) return;
        change(function () {
            var nodes = ST.m.nodes;
            if (act === 'front' || act === 'back') {
                var picked = nodes.filter(function (n) { return ids.indexOf(n.id) >= 0; }), rest = nodes.filter(function (n) { return ids.indexOf(n.id) < 0; });
                ST.m.nodes = act === 'front' ? rest.concat(picked) : picked.concat(rest);
            } else {
                var i = nodes.findIndex(function (n) { return n.id === ids[ids.length - 1]; }), j = act === 'fwd' ? i + 1 : i - 1;
                if (i < 0 || j < 0 || j >= nodes.length) return;
                var t = nodes[i]; nodes[i] = nodes[j]; nodes[j] = t;
            }
        });
    };
    // 복사·붙여넣기(고른 도형 + 그 사이 연결선)
    var copySel = function () {
        var ns = selNodes(); if (!ns.length) return false;
        var ids = ns.map(function (n) { return n.id; });
        CLIP = { nodes: clone(ns), edges: clone(ST.m.edges.filter(function (e) { return ids.indexOf(e.s) >= 0 && ids.indexOf(e.t) >= 0; })), k: 0 };
        return true;
    };
    var pasteClip = function (src, off) {
        if (!src || !src.nodes.length) return;
        var map = {}, nn = src.nodes.map(function (n) { var c = clone(n); map[n.id] = c.id = uid('n'); c.x += off; c.y += off; return c; });
        var ee = src.edges.map(function (e) { var c = clone(e); c.id = uid('e'); c.s = map[e.s]; c.t = map[e.t]; return c; });
        change(function () { ST.m.nodes = ST.m.nodes.concat(nn); ST.m.edges = ST.m.edges.concat(ee); ST.ids = nn.map(function (n) { return n.id; }); ST.sel = { k: 'n', id: nn[nn.length - 1].id }; });
        pane();
    };

    // ── 🖱 그림판 조작 ────────────────────────────────────────────────
    var svgPt = function (ev) {
        var svg = document.getElementById('bdiag-svg');
        var r = svg.getBoundingClientRect();
        return [(ev.clientX - r.left) * (ST.m.w / r.width), (ev.clientY - r.top) * (ST.m.h / r.height)];
    };
    var snapFn = function (ev) { return (ev && ev.altKey) || !ST.snapOn ? function (v) { return Math.round(v); } : snap; };
    var angSnap = function (a, b) {   // Shift — 0/45/90° 로
        var dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy), an = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * (Math.PI / 4);
        return [a[0] + Math.round(Math.cos(an) * len), a[1] + Math.round(Math.sin(an) * len)];
    };
    // 만들기(끌기) — 도구에 맞는 새 도형
    var toolNode = function (tool) {
        var sid = tool.indexOf('shape:') === 0 ? tool.slice(6) : null, S = sid ? SH[sid] : null;
        var kind = S ? (S.line ? 'line' : 'shape') : tool, k = BD.kinds[kind] || BD.kinds.box;
        var sz = S ? defSize(sid) : [k.w, k.h];
        var over = { w: sz[0], h: sz[1] };
        if (S) {
            over.shape = S.as || sid;
            if (S.line) { over.ah = S.ah || 'none'; over.head = 'tri'; }
            else { over.wrap = true; if (S.call) over.tip = (S.tip || [0.25, 1.45]).slice(); }
        } else over.text = tool === 'ext' ? 'cable' : tool === 'text' ? _t('글자', 'Text') : tool === 'zone' ? '' : _t('새 블록', 'Block');
        return { kind: kind, S: S, sid: sid, over: over };
    };
    var ghostFor = function (drag, p, ev) {
        var sn = snapFn(ev), info = toolNode(drag.tool), a = [sn(drag.p0[0]), sn(drag.p0[1])], b = [sn(p[0]), sn(p[1])];
        var n = mkNode(info.kind, 0, 0, info.over);
        if (info.S && info.S.line) { if (ev && ev.shiftKey) b = angSnap(a, b); setLineEnds(n, a, b); return n; }
        var w = Math.abs(b[0] - a[0]), h = Math.abs(b[1] - a[1]);
        if (ev && ev.shiftKey) { var s = Math.max(w, h); w = h = s; b = [a[0] + (b[0] < a[0] ? -s : s), a[1] + (b[1] < a[1] ? -s : s)]; }
        n.x = Math.min(a[0], b[0]); n.y = Math.min(a[1], b[1]); n.w = Math.max(6, w); n.h = Math.max(6, h);
        return n;
    };
    var finishNew = function (drag, p, ev) {
        var moved = Math.abs(p[0] - drag.p0[0]) + Math.abs(p[1] - drag.p0[1]) > 5;
        var info = toolNode(drag.tool), nn;
        if (moved) nn = ghostFor(drag, p, ev);
        else {
            var sn = snapFn(ev);
            nn = mkNode(info.kind, 0, 0, info.over);
            if (info.S && info.S.line) setLineEnds(nn, [sn(drag.p0[0]), sn(drag.p0[1])], [sn(drag.p0[0]) + info.over.w, sn(drag.p0[1])]);
            else { nn.x = sn(drag.p0[0] - nn.w / 2); nn.y = sn(drag.p0[1] - nn.h / 2); }
        }
        nn.id = uid('n');
        change(function () { if (drag.tool === 'zone') ST.m.nodes.unshift(nn); else ST.m.nodes.push(nn); });
        selectNode(nn.id); ST.tool = 'select'; ST.ghost = null;
        if (info.sid) pushRecent(info.sid);
        paint(); pane();
        if (!(info.S && info.S.line)) setTimeout(function () { var ta = document.querySelector('#bdiag-pane [data-bd-p="text"]'); if (ta) { ta.focus(); ta.select(); } }, 0);
    };
    var drag = null;
    var wireCanvas = function () {
        var ov = document.getElementById(OV);
        ov.addEventListener('click', function (ev) {
            if (!ST) return;
            var gi = ev.target.closest('[data-bd-shape]');
            if (gi) { ST.tool = 'shape:' + gi.getAttribute('data-bd-shape'); ST.pend = null; ST.fmt = null; closeGallery(); paint(); return; }
            var t = ev.target.closest('[data-bd-tool],[data-bd-act],[data-bd-sw]');
            if (!t) { if (ST.galOpen && !ev.target.closest('#bdiag-gal')) { closeGallery(); bar(); } return; }
            if (t.tagName === 'SELECT') return;
            if (t.getAttribute('data-bd-act') !== 'gal') closeGallery();
            if (t.hasAttribute('data-bd-tool')) { ST.tool = t.getAttribute('data-bd-tool'); ST.pend = null; ST.fmt = null; paint(); return; }
            if (t.hasAttribute('data-bd-sw')) {
                var a = t.getAttribute('data-bd-sw'), c = t.getAttribute('data-c');
                change(function () {
                    if (a === 'ecolor') { var e = edgeById(ST.m, ST.sel.id); if (e) e.color = c; return; }
                    selNodes().forEach(function (n) { if (a === 'fill' && isLine(n)) return; n[a] = c; });
                });
                pane(); return;
            }
            var act = t.getAttribute('data-bd-act'), n0 = ST.sel && ST.sel.k === 'n' ? nodeById(ST.m, ST.sel.id) : null;
            if (act === 'gal') { if (ST.galOpen) { closeGallery(); bar(); } else { openGallery(t); bar(); } }
            else if (act === 'undo') undo();
            else if (act === 'redo') redo();
            else if (act === 'del') delSel();
            else if (act === 'dup') dupSel();
            else if (act === 'snap') { ST.snapOn = !ST.snapOn; try { localStorage.setItem('gantt_bd_snap_off', ST.snapOn ? '0' : '1'); } catch (e) { /* 기억만 */ } bar(); }
            else if (act === 'fmt') { if (n0) { ST.fmt = ST.fmt ? null : pickFmt(n0); if (ST.fmt) _toast('🖌 ' + _t('서식을 입힐 도형을 누르세요(Esc = 취소).', 'Click a shape to apply the format.'), 'info'); bar(); } }
            else if (act === 'front' || act === 'back' || act === 'fwd' || act === 'bwd') zOrder(act);
            else if (/^al-/.test(act)) alignSel(act.slice(3));
            else if (act === 'dist-h' || act === 'dist-v') distSel(act.slice(5));
            else if (act === 'same-w' || act === 'same-h') sameSize(act === 'same-w' ? 'w' : 'h');
            else if (act === 'rot-l' || act === 'rot-r') { if (n0) { change(function () { n0.rot = (((n0.rot || 0) + (act === 'rot-r' ? 90 : -90)) % 360 + 360) % 360; }); pane(); } }
            else if (act === 'flip-h' || act === 'flip-v') { if (n0) { change(function () { var k = act === 'flip-h' ? 'fh' : 'fv'; n0[k] = !n0[k]; }); pane(); } }
            else if (/^(tg|ha|va):/.test(act)) {
                var kv = act.split(':');
                if (n0) { change(function () { if (kv[0] === 'tg') n0[kv[1]] = !n0[kv[1]]; else { var al = textAlign(n0); n0.ha = al.ha; n0.va = al.va; n0[kv[0]] = kv[1]; } }); pane(); }
            }
            else if (/^qs:/.test(act)) {
                var q = BD.quickStyles[+act.slice(3)];
                if (q) { change(function () { selNodes().forEach(function (n) { if (!isLine(n)) n.fill = q.f; n.stroke = q.s; if (!isLine(n)) n.color = q.c; }); }); pane(); }
            }
            else if (act === 'flip') { change(function () { var e = edgeById(ST.m, ST.sel.id); var s = e.s; e.s = e.t; e.t = s; delete e.o; delete e.o2; }); pane(); }
            else if (act === 'reset-route') { change(function () { var e = edgeById(ST.m, ST.sel.id); delete e.o; delete e.o2; delete e.ld; e.route = 'auto'; }); pane(); }
            else if (act === 'app') {
                if (ST.m.nodes.length && !confirm(_t('지금 그림을 앱 정보로 만든 기본 배치로 바꿉니다(Ctrl+Z 로 되돌릴 수 있습니다). 진행할까요?', 'Replace the drawing with a layout from app data? (Ctrl+Z to undo)'))) return;
                change(function () { ST.m = window._bdFromApp(); clearSel(); });
                pane();
                _toast('📋 ' + _t('앱 정보로 기본 배치를 만들었습니다 — 글자·자리를 고쳐 주세요.', 'Layout built from app data.'), 'success');
            }
            else if (act === 'save') save();
        });
        ov.addEventListener('change', function (ev) {
            var t = ev.target;
            if (!ST) return;
            if (t.getAttribute('data-bd-act') === 'import') {
                var x = ST._others && ST._others[+t.value];
                if (!x) return;
                change(function () { ST.m = clone(x.a.diagram); clearSel(); });
                pane();
                _toast('📂 ' + _t('가져왔습니다 — 고쳐서 💾 넣어 주세요.', 'Copied — edit and insert.'), 'success');
                return;
            }
            var p = t.getAttribute('data-bd-p');
            if (!p) return;
            begin(); applyProp(p, t.value, t); end(); paint();
            if (p === 'kind' || p === 'route' || p === 'cw' || p === 'ch' || p === 'shape' || p === 'dt') pane();
        });
        ov.addEventListener('input', function (ev) {
            var t = ev.target, p = t.getAttribute && t.getAttribute('data-bd-p');
            if (!p || !ST || t.type === 'checkbox' || t.tagName === 'SELECT') return;
            begin(); applyProp(p, t.value, t); paint();   // end 는 change(칸을 떠날 때) — 글자 하나마다 되돌리기 줄이 생기지 않게
        });
        ov.addEventListener('focusout', function (ev) { if (ev.target.getAttribute && ev.target.getAttribute('data-bd-p')) end(); });

        var cv = document.getElementById('bdiag-canvas');
        cv.addEventListener('pointerdown', function (ev) {
            if (!ST || ev.button !== 0 || !ev.target.closest('#bdiag-svg')) return;
            if (ST.galOpen) { closeGallery(); bar(); }
            end();
            var p = svgPt(ev), tg = ev.target;
            var rs = tg.getAttribute('data-bd-rs');
            var rotH = tg.hasAttribute('data-bd-rot'), adjH = tg.hasAttribute('data-bd-adj'), tipH = tg.hasAttribute('data-bd-tip');
            var eh = tg.closest('[data-bd-eh]');
            var lbl = tg.closest('[data-bd-lbl]');
            var gn = tg.closest('[data-bd-n]'), ge = tg.closest('[data-bd-e]');
            var gnN = gn ? nodeById(ST.m, gn.getAttribute('data-bd-n')) : null;
            var multi = ev.shiftKey || ev.ctrlKey || ev.metaKey;
            var one = ST.ids.length === 1 ? nodeById(ST.m, ST.ids[0]) : null;
            // 서식 복사 — 다음에 누른 도형에 입힌다
            if (ST.fmt) {
                if (gnN) { var f = ST.fmt; change(function () { applyFmt(gnN, f); }); selectNode(gnN.id); }
                ST.fmt = null; paint(); pane(); ev.preventDefault(); return;
            }
            // 도형 도구 — 빈 곳·영역 위에서 끌어(또는 눌러) 만든다
            if (isShapeTool(ST.tool) && (!gnN || gnN.kind === 'zone' || ST.tool === 'zone')) {
                drag = { t: 'new', tool: ST.tool, p0: p };
                try { cv.setPointerCapture(ev.pointerId); } catch (e) { /* 그대로 */ }
                ev.preventDefault(); return;
            }
            if (ST.tool === 'edge') {
                if (!gnN || isLine(gnN)) { ST.pend = null; paint(); return; }
                var id = gnN.id;
                if (!ST.pend) { ST.pend = id; paint(); return; }
                if (ST.pend === id) { ST.pend = null; paint(); return; }
                var ne = mkEdge(ST.pend, id, {});
                change(function () { ST.m.edges.push(ne); });
                // 선 하나를 이으면 선택 도구로 돌아간다(블록을 놓을 때와 같게 — 바로 끌고 고칠 수 있게)
                ST.pend = null; selectEdge(ne.id); ST.tool = 'select';
                paint(); pane();
                ev.preventDefault(); return;
            }
            if (rs && one) {
                begin(); drag = { t: 'rs', dir: rs, n: one, o: { x: one.x, y: one.y, w: one.w, h: one.h, rot: one.rot || 0 }, p0: p, ends: isLine(one) ? lineEnds(one) : null };
            } else if (rotH && one) {
                begin(); drag = { t: 'rot', n: one, p0: p };
            } else if (adjH && one) {
                begin(); drag = { t: 'adj', n: one, p0: p };
            } else if (tipH && one) {
                begin(); drag = { t: 'tip', n: one, p0: p };
            } else if (eh && ST.sel && ST.sel.k === 'e') {
                var e0 = edgeById(ST.m, ST.sel.id), r0 = route(ST.m, e0);
                if (r0.mode !== 'straight') { begin(); drag = { t: 'eh', e: e0, mode: r0.mode, p0: p, o0: e0.o != null ? e0.o : autoOff(ST.m, e0), o20: e0.o2 || 0, h0: handlePt(r0) }; }
            } else if (lbl) {
                var el = edgeById(ST.m, lbl.getAttribute('data-bd-lbl'));
                selectEdge(el.id); pane();
                begin(); drag = { t: 'lbl', e: el, p0: p, d0: (el.ld || [0, 0]).slice() };
            } else if (gnN) {
                if (multi) { selectNode(gnN.id, true); paint(); pane(); ev.preventDefault(); return; }
                if (ST.ids.indexOf(gnN.id) < 0) { selectNode(gnN.id); pane(); }
                else if (!ST.sel || ST.sel.id !== gnN.id) { ST.sel = { k: 'n', id: gnN.id }; pane(); }
                begin();
                drag = { t: 'mv', prim: gnN, x0: gnN.x, y0: gnN.y, p0: p, list: selNodes().map(function (n) { return { n: n, x0: n.x, y0: n.y }; }) };
            } else if (ge) {
                selectEdge(ge.getAttribute('data-bd-e')); pane();
            } else {
                if (!multi) { clearSel(); ST.pend = null; pane(); }
                drag = { t: 'band', p0: p, base: multi ? ST.ids.slice() : [] };
            }
            paint();
            if (drag) { try { cv.setPointerCapture(ev.pointerId); } catch (e) { /* 끌기는 그대로 */ } ev.preventDefault(); }
        });
        cv.addEventListener('pointermove', function (ev) {
            if (!drag || !ST) return;
            var p = svgPt(ev), dx = p[0] - drag.p0[0], dy = p[1] - drag.p0[1], sn = snapFn(ev);
            if (drag.t === 'new') { ST.ghost = ghostFor(drag, p, ev); paint(); return; }
            if (drag.t === 'band') {
                ST.band = { x: Math.min(p[0], drag.p0[0]), y: Math.min(p[1], drag.p0[1]), w: Math.abs(dx), h: Math.abs(dy) };
                paint(); return;
            }
            if (drag.t === 'mv') {
                var ddx = sn(drag.x0 + dx) - drag.x0, ddy = sn(drag.y0 + dy) - drag.y0;
                drag.list.forEach(function (it) { it.n.x = it.x0 + ddx; it.n.y = it.y0 + ddy; });
            } else if (drag.t === 'rs') {
                var n = drag.n, o = drag.o;
                if (drag.ends) {   // 선 끝점
                    var q = [sn(p[0]), sn(p[1])], a = drag.ends[0], b = drag.ends[1];
                    if (drag.dir === 'p1') { if (ev.shiftKey) q = angSnap(b, q); a = q; } else { if (ev.shiftKey) q = angSnap(a, q); b = q; }
                    setLineEnds(n, a, b);
                } else {
                    var r = o.rot * Math.PI / 180, c = Math.cos(r), s = Math.sin(r);
                    var lx = dx * c + dy * s, ly = -dx * s + dy * c;
                    var L = 0, T = 0, Rr = o.w, B = o.h, dir = drag.dir;
                    if (/w/.test(dir)) L += lx; if (/e/.test(dir)) Rr += lx; if (/n/.test(dir)) T += ly; if (/s/.test(dir)) B += ly;
                    if (!o.rot && !ev.shiftKey) {
                        if (/w/.test(dir)) L = sn(o.x + L) - o.x; if (/e/.test(dir)) Rr = sn(o.x + Rr) - o.x;
                        if (/n/.test(dir)) T = sn(o.y + T) - o.y; if (/s/.test(dir)) B = sn(o.y + B) - o.y;
                    }
                    if (ev.shiftKey && dir.length === 2) {
                        var ratio = o.w / (o.h || 1), nw = Rr - L, nh = B - T;
                        if (nw / (nh || 1) > ratio) nh = nw / ratio; else nw = nh * ratio;
                        if (/w/.test(dir)) L = Rr - nw; else Rr = L + nw;
                        if (/n/.test(dir)) T = B - nh; else B = T + nh;
                    }
                    if (Rr - L < 8) { if (/w/.test(dir)) L = Rr - 8; else Rr = L + 8; }
                    if (B - T < 8) { if (/n/.test(dir)) T = B - 8; else B = T + 8; }
                    var nw2 = Rr - L, nh2 = B - T, gc = toGlobal(o, (L + Rr) / 2, (T + B) / 2);
                    n.w = Math.round(nw2); n.h = Math.round(nh2); n.x = Math.round(gc[0] - nw2 / 2); n.y = Math.round(gc[1] - nh2 / 2);
                }
            } else if (drag.t === 'rot') {
                var nn = drag.n, cc = toGlobal(nn, nn.w / 2, nn.h / 2);
                var ang = Math.atan2(p[1] - cc[1], p[0] - cc[0]) * 180 / Math.PI + 90;
                ang = ev.shiftKey ? Math.round(ang / 15) * 15 : Math.round(ang);
                ang = ((ang % 360) + 360) % 360;
                if (!ev.shiftKey) [0, 90, 180, 270, 360].forEach(function (k) { if (Math.abs(ang - k) <= 3) ang = k % 360; });
                nn.rot = ang;
            } else if (drag.t === 'adj') {
                var na = drag.n, lp = toLocal(na, p[0], p[1], true);
                na.adj = adjSet(shapeOf(na), na.w, na.h, lp[0], lp[1]);
            } else if (drag.t === 'tip') {
                var nt = drag.n, lt = toLocal(nt, p[0], p[1], true);
                nt.tip = [Math.round(lt[0] / (nt.w || 1) * 1000) / 1000, Math.round(lt[1] / (nt.h || 1) * 1000) / 1000];
            } else if (drag.t === 'lbl') { drag.e.ld = [Math.round(drag.d0[0] + dx), Math.round(drag.d0[1] + dy)]; }
            else if (drag.t === 'eh') {
                var e = drag.e, S = nodeById(ST.m, e.s), T2 = nodeById(ST.m, e.t);
                e.route = drag.mode;
                if (drag.mode === 'curve') { var f = curveFrame(S, T2); e.o = Math.round(2 * ((p[0] - f.m[0]) * f.nx + (p[1] - f.m[1]) * f.ny)); }
                else if (drag.mode === 'v') e.o = Math.round(drag.o0 + dx);
                else if (drag.mode === 'h') e.o = Math.round(drag.o0 + dy);
                else {
                    var cx = drag.h0[0] + dx, cy = drag.h0[1] + dy;
                    if (drag.mode === 'vh') { e.o = Math.round(cx - (S.x + S.w / 2)); e.o2 = Math.round(cy - (T2.y + T2.h / 2)); }
                    else { e.o = Math.round(cy - (S.y + S.h / 2)); e.o2 = Math.round(cx - (T2.x + T2.w / 2)); }
                }
            }
            paint();
        });
        var up = function (ev) {
            if (!drag) return;
            var d = drag; drag = null;
            if (d.t === 'new') { finishNew(d, ST ? svgPt(ev) : d.p0, ev); return; }
            if (d.t === 'band') {
                var b = ST.band; ST.band = null;
                if (b && b.w + b.h > 4) {
                    var ids = d.base.slice();
                    ST.m.nodes.forEach(function (n) {
                        var bb = bboxOf(n);
                        if (bb.x >= b.x && bb.y >= b.y && bb.x2 <= b.x + b.w && bb.y2 <= b.y + b.h && ids.indexOf(n.id) < 0) ids.push(n.id);
                    });
                    ST.ids = ids; ST.sel = ids.length ? { k: 'n', id: ids[ids.length - 1] } : null;
                }
                paint(); pane(); return;
            }
            end(); paint(); pane();
        };
        cv.addEventListener('pointerup', up);
        cv.addEventListener('pointercancel', function () { drag = null; if (ST) { ST.ghost = null; ST.band = null; end(); paint(); } });
        cv.addEventListener('dblclick', function (ev) {
            var gn = ev.target.closest && ev.target.closest('[data-bd-n]'), lb = ev.target.closest && ev.target.closest('[data-bd-lbl],[data-bd-e]');
            if (!gn && !lb) return;
            setTimeout(function () {
                var ta = document.querySelector('#bdiag-pane [data-bd-p="text"], #bdiag-pane [data-bd-p="label"]');
                if (ta) { ta.focus(); ta.select(); }
            }, 0);
        });
    };
    var delSel = function () {
        if (!ST.sel && !ST.ids.length) return;
        var ids = ST.ids.slice(), s = ST.sel;
        change(function () {
            if (ids.length) {
                ST.m.nodes = ST.m.nodes.filter(function (n) { return ids.indexOf(n.id) < 0; });
                ST.m.edges = ST.m.edges.filter(function (e) { return ids.indexOf(e.s) < 0 && ids.indexOf(e.t) < 0; });
            } else if (s && s.k === 'e') ST.m.edges = ST.m.edges.filter(function (e) { return e.id !== s.id; });
            clearSel();
        });
        pane();
    };
    var dupSel = function () {
        var ns = selNodes(); if (!ns.length) return;
        var ids = ns.map(function (n) { return n.id; });
        pasteClip({ nodes: clone(ns), edges: clone(ST.m.edges.filter(function (e) { return ids.indexOf(e.s) >= 0 && ids.indexOf(e.t) >= 0; })) }, BD.grid * 2);
    };
    document.addEventListener('keydown', function (ev) {
        if (!isOpen()) return;
        var tg = ev.target, typing = tg && (tg.tagName === 'INPUT' || tg.tagName === 'TEXTAREA' || tg.tagName === 'SELECT' || tg.isContentEditable);
        var k = ev.key, ctrl = ev.ctrlKey || ev.metaKey;
        var handled = false;
        if (ctrl && !typing && (k === 'z' || k === 'Z') && !ev.shiftKey) { undo(); handled = true; }
        else if (ctrl && !typing && (k === 'y' || k === 'Y' || ((k === 'z' || k === 'Z') && ev.shiftKey))) { redo(); handled = true; }
        else if (ctrl && !typing && (k === 'd' || k === 'D')) { dupSel(); handled = true; }
        else if (ctrl && !typing && (k === 'c' || k === 'C')) { handled = copySel(); }
        else if (ctrl && !typing && (k === 'x' || k === 'X')) { if (copySel()) { delSel(); handled = true; } }
        else if (ctrl && !typing && (k === 'v' || k === 'V') && CLIP) { CLIP.k = (CLIP.k || 0) + 1; pasteClip(CLIP, BD.grid * 2 * CLIP.k); handled = true; }
        else if (ctrl && !typing && (k === 'a' || k === 'A')) { ST.ids = ST.m.nodes.map(function (n) { return n.id; }); ST.sel = ST.ids.length ? { k: 'n', id: ST.ids[ST.ids.length - 1] } : null; paint(); pane(); handled = true; }
        else if (!typing && (k === 'Delete' || k === 'Backspace') && (ST.sel || ST.ids.length)) { delSel(); handled = true; }
        else if (k === 'Escape' && !typing) {
            if (ST.galOpen) closeGallery();
            else if (ST.fmt) ST.fmt = null;
            else if (ST.pend || ST.tool !== 'select') { ST.pend = null; ST.tool = 'select'; }
            else { clearSel(); pane(); }
            paint(); handled = true;
        }
        else if (!typing && ST.ids.length && /^Arrow/.test(k)) {
            var st = ev.shiftKey ? BD.grid : 1;
            begin();
            selNodes().forEach(function (n) {
                if (k === 'ArrowLeft') n.x -= st; if (k === 'ArrowRight') n.x += st; if (k === 'ArrowUp') n.y -= st; if (k === 'ArrowDown') n.y += st;
            });
            end(); paint(); pane();
            handled = true;
        }
        if (handled) { ev.preventDefault(); ev.stopImmediatePropagation(); }
    }, true);

    // ── 열기·닫기·저장 ───────────────────────────────────────────────
    window._bdOpen = function (formId, key, idx) {
        if (OFF()) return;
        var d = docData(formId);
        var a = d && d.att && d.att[key] && idx >= 0 ? d.att[key][idx] : null;
        var ov = ensureModal();
        var snapOff = false;
        try { snapOff = localStorage.getItem('gantt_bd_snap_off') === '1'; } catch (e) { /* 기본 켬 */ }
        ST = { formId: formId, key: key, idx: a ? idx : -1, att: a, m: a && a.diagram ? clone(a.diagram) : emptyModel(),
               sel: null, ids: [], tool: 'select', pend: null, undo: [], redo: [], dirty: false, snapOn: !snapOff, fmt: null, ghost: null, band: null, galOpen: false };
        // 새 그림이면 앱 정보로 기본 배치부터 보여 준다(사람이 고친다 — Ctrl+Z 로 빈 그림)
        if (!a) {
            try { var fm = window._bdFromApp(); if (fm.nodes.length) { ST.undo.push(JSON.stringify(ST.m)); ST.m = fm; } } catch (e) { /* 빈 그림으로 */ }
        }
        var f = (window.DOC_FORMS || []).filter(function (x) { return x.id === formId; })[0];
        var ti = document.getElementById('bdiag-title');
        if (ti) ti.textContent = '🧩 ' + _t('블록 다이어그램', 'Block diagram') + (f ? ' — ' + f.label : '') + (window.mcActiveUnit ? ' · ' + window.mcActiveUnit : '');
        closeGallery(); ST.galOpen = false;
        ov.style.display = 'block';
        if (window.bringModalToFront) { try { window.bringModalToFront(OV); } catch (e) { /* 순서만 */ } }
        paint(); pane();
    };
    window._bdClose = function (force) {
        if (!ST) return;
        if (!force && ST.dirty && !confirm(_t('저장하지 않은 그림이 있습니다. 닫을까요?', 'Discard unsaved drawing?'))) return;
        closeGallery();
        var ov = document.getElementById(OV);
        if (ov) ov.style.display = 'none';
        ST = null;
    };
    var save = async function () {
        if (!ST) return;
        end();
        if (!ST.m.nodes.length) { _toast('⚠️ ' + _t('그린 블록이 없습니다.', 'Nothing drawn.'), 'warning'); return; }
        var blob;
        try { blob = await toPngBlob(ST.m); }
        catch (e) { _toast('⚠️ ' + _t('그림으로 바꾸지 못했습니다: ', 'Export failed: ') + (e.message || e), 'error'); return; }
        // 이름에 시각을 붙인다 — 같은 날 다시 고쳐 넣어도 NAS 덮어쓰기 확인창이 안 뜨게(옛 파일은 바꿔 넣을 때 지운다)
        var now = new Date(), pad = function (v) { return ('0' + v).slice(-2); };
        var file = new File([blob], 'block_diagram_' + pad(now.getHours()) + pad(now.getMinutes()) + pad(now.getSeconds()) + '.png', { type: 'image/png' });
        if (!window._docAttachAdd) { _toast('⚠️ ' + _t('문서 첨부 기능을 찾지 못했습니다.', 'Attach unavailable.'), 'error'); return; }
        var stt = ST;
        var ok = await window._docAttachAdd(stt.formId, stt.key, [file], { extra: { diagram: clone(stt.m) }, replace: stt.idx });
        if (ok === false) return;   // 올리기 실패는 _docAttachAdd 가 이미 말했다
        _toast('🧩 ' + _t('블록 다이어그램을 문서에 넣었습니다.', 'Diagram inserted.'), 'success');
        window._bdClose(true);
    };

    // 모달 규칙 등록(데이터 목록 — js/19 여백 맞춤 · js/82 페이지 주차)
    if (window.PAGE_PARK_MODALS && window.PAGE_PARK_MODALS.indexOf(OV) < 0) window.PAGE_PARK_MODALS.push(OV);
})();
