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
        // 도형 종류 — 기본 모양(첨부 예시의 색)
        kinds: {
            box:  { label: '블록', w: 140, h: 60, fill: '#4472c4', stroke: '#ffffff', color: '#ffffff', bold: true, size: 13, align: 'tl' },
            gray: { label: '회색 블록', w: 110, h: 60, fill: '#aeaaaa', stroke: '#ffffff', color: '#ffffff', bold: true, size: 12, align: 'c' },
            red:  { label: '전원 블록', w: 120, h: 46, fill: '#ff0000', stroke: '#ffffff', color: '#ffffff', bold: true, size: 11, align: 'c' },
            ext:  { label: '외부(점선)', w: 90, h: 24, fill: '#ffffff', stroke: '#555555', color: '#222222', bold: false, size: 12, align: 'c', dash: true, cap: 'Not provided by kortek' },
            text: { label: '글자', w: 90, h: 24, fill: 'none', stroke: 'none', color: '#222222', bold: false, size: 12, align: 'c' },
            zone: { label: '영역(배경)', w: 300, h: 200, fill: '#d9d9d9', stroke: '#c8c8c8', color: '#555555', bold: false, size: 11, align: 'tl', dash: true }
        },
        swatches: ['#4472c4', '#aeaaaa', '#ff0000', '#70ad47', '#ffc000', '#ed7d31', '#7030a0', '#ffffff', '#d9d9d9', '#222222'],
        lineSwatches: ['#000000', '#ff0000', '#4472c4', '#70ad47', '#ed7d31', '#888888'],
        // 앱 정보로 그리기 — 입력 단자 낱말(Customer SPEC 값에서 찾는다)
        videoPorts: [['DP', /\bDP\b|DisplayPort/i], ['HDMI', /HDMI/i], ['DVI', /\bDVI\b/i], ['VGA', /\bVGA\b|D-?SUB|\bRGB\b/i], ['LVDS', /\bLVDS\b/i], ['USB-C', /USB[- ]?C\b|Type[- ]?C/i]]
    };

    var OV = 'bdiag-overlay';
    var ST = null;   // 열린 편집기 상태 { formId, key, idx, m(model), sel, tool, pend, undo[], redo[], ... }

    // ── 모양(JSON) ────────────────────────────────────────────────────
    var uid = function (p) { return (p || 'n') + Math.random().toString(36).slice(2, 8); };
    var emptyModel = function () { return { v: 1, w: BD.canvas.w, h: BD.canvas.h, nodes: [], edges: [] }; };
    var clone = function (o) { return JSON.parse(JSON.stringify(o)); };
    var snap = function (v) { var g = BD.grid || 1; return Math.round(v / g) * g; };
    var nodeById = function (m, id) { for (var i = 0; i < m.nodes.length; i++) if (m.nodes[i].id === id) return m.nodes[i]; return null; };
    var edgeById = function (m, id) { for (var i = 0; i < m.edges.length; i++) if (m.edges[i].id === id) return m.edges[i]; return null; };
    var mkNode = function (kind, x, y, over) {
        var k = BD.kinds[kind] || BD.kinds.box;
        var n = { id: uid('n'), kind: kind, x: x, y: y, w: k.w, h: k.h, text: '', fill: k.fill, stroke: k.stroke,
                  color: k.color, bold: !!k.bold, size: k.size, align: k.align, dash: !!k.dash, cap: k.cap || '' };
        if (over) for (var p in over) n[p] = over[p];
        return n;
    };
    var mkEdge = function (s, t, over) {
        var e = { id: uid('e'), s: s, t: t, color: '#000000', width: 1.6, label: '', arrow: 'end', route: 'auto' };
        if (over) for (var p in over) e[p] = over[p];
        return e;
    };

    // ── 🧭 직각 경로(orthogonal) ───────────────────────────────────────
    //  · 두 블록이 세로로 겹치면 곧은 세로선('v'), 가로로 겹치면 곧은 가로선('h'), 아니면 꺾은선('vh' 세로→가로 · 'hv' 가로→세로).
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
    var route = function (m, e) {
        var S = nodeById(m, e.s), T = nodeById(m, e.t);
        if (!S || !T) return null;
        var mode = routeMode(m, e);
        var scx = S.x + S.w / 2, scy = S.y + S.h / 2, tcx = T.x + T.w / 2, tcy = T.y + T.h / 2;
        var off = e.o != null ? e.o : autoOff(m, e);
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
    // 선 글자 자리 — 가장 긴 토막 가운데, 세로선이면 왼쪽·가로선이면 위
    var labelPos = function (pts, e) {
        var best = 0, bl = -1;
        for (var i = 0; i < pts.length - 1; i++) {
            var l = Math.abs(pts[i + 1][0] - pts[i][0]) + Math.abs(pts[i + 1][1] - pts[i][1]);
            if (l > bl) { bl = l; best = i; }
        }
        var a = pts[best], b = pts[best + 1], vert = Math.abs(b[0] - a[0]) < 1;
        var x = (a[0] + b[0]) / 2, y = (a[1] + b[1]) / 2;
        var d = e.ld || [0, 0];
        return vert ? { x: x - 8 + d[0], y: y + d[1], anchor: 'end' } : { x: x + d[0], y: y - 8 + d[1], anchor: 'middle' };
    };

    // ── 🖌 SVG 그리기(화면·PNG 같은 함수) ───────────────────────────────
    var textLines = function (s) { return String(s == null ? '' : s).split(/\r?\n/); };
    var textSvg = function (lines, x, y, anchor, size, color, bold, lineH, baseline) {
        if (!lines.length || (lines.length === 1 && !lines[0])) return '';
        var h = '<text x="' + x + '" y="' + y + '" text-anchor="' + anchor + '" font-size="' + size + '" fill="' + _esc(color)
              + '" font-family="' + _esc(BD.font) + '"' + (bold ? ' font-weight="bold"' : '')
              + (baseline ? ' dominant-baseline="' + baseline + '"' : '') + '>';
        lines.forEach(function (ln, i) {
            h += '<tspan x="' + x + '" dy="' + (i === 0 ? 0 : lineH) + '">' + _esc(ln || ' ') + '</tspan>';
        });
        return h + '</text>';
    };
    var nodeSvg = function (n, ui) {
        var h = '<g data-bd-n="' + _esc(n.id) + '"' + (ui ? ' style="cursor:move"' : '') + '>';
        var fill = n.fill && n.fill !== 'none' ? n.fill : (ui ? 'rgba(0,0,0,0)' : 'none');
        var stroke = n.stroke && n.stroke !== 'none' ? n.stroke : (ui && n.kind === 'text' ? '#cfd8e3' : 'none');
        var dash = n.dash || (ui && n.kind === 'text') ? ' stroke-dasharray="5 3"' : '';
        h += '<rect x="' + n.x + '" y="' + n.y + '" width="' + n.w + '" height="' + n.h + '" fill="' + _esc(fill) + '" stroke="' + _esc(stroke) + '" stroke-width="' + (n.kind === 'ext' ? 1.2 : 2) + '"' + dash + '/>';
        var sz = +n.size || 12, lh = Math.round(sz * 1.3), lines = textLines(n.text);
        if (n.align === 'tl') {
            h += textSvg(lines, n.x + 10, n.y + 10 + sz, 'start', sz, n.color, n.bold, lh);
        } else {
            var y0 = n.y + n.h / 2 - (lines.length - 1) * lh / 2 + sz * 0.35;
            h += textSvg(lines, n.x + n.w / 2, y0, 'middle', sz, n.color, n.bold, lh);
        }
        if (n.cap) h += textSvg([n.cap], n.x + n.w / 2, n.y - 6, 'middle', 10.5, '#ff0000', false, 13);
        return h + '</g>';
    };
    var edgeSvg = function (m, e, ui) {
        var r = route(m, e);
        if (!r) return '';
        var d = r.pts.map(function (p, i) { return (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1); }).join(' ');
        var col = e.color || '#000', w = +e.width || 1.6, mk = 'bdA' + col.replace(/[^0-9a-z]/gi, '');
        var h = '<g data-bd-e="' + _esc(e.id) + '">';
        if (ui) h += '<path d="' + d + '" fill="none" stroke="rgba(0,0,0,0)" stroke-width="12" style="cursor:pointer"/>';
        h += '<path d="' + d + '" fill="none" stroke="' + _esc(col) + '" stroke-width="' + w + '"'
           + (e.dash ? ' stroke-dasharray="6 4"' : '')
           + (e.arrow === 'end' || e.arrow === 'both' ? ' marker-end="url(#' + mk + ')"' : '')
           + (e.arrow === 'both' ? ' marker-start="url(#' + mk + 's)"' : '') + (ui ? ' style="pointer-events:none"' : '') + '/>';
        if (e.label) {
            var lp = labelPos(r.pts, e), sz = +e.size || 12;
            var lines = textLines(e.label);
            h += '<g data-bd-lbl="' + _esc(e.id) + '"' + (ui ? ' style="cursor:move"' : '') + '>'
               + textSvg(lines, lp.x, lp.y - (lines.length - 1) * sz * 1.3 / 2 + sz * 0.35, lp.anchor, sz, '#222', false, Math.round(sz * 1.3)) + '</g>';
        }
        return h + '</g>';
    };
    var markerDefs = function (m) {
        var cols = {};
        m.edges.forEach(function (e) { cols[e.color || '#000'] = 1; });
        var h = '<defs>';
        Object.keys(cols).forEach(function (c) {
            var id = 'bdA' + c.replace(/[^0-9a-z]/gi, '');
            h += '<marker id="' + id + '" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0 L10 5 L0 10 z" fill="' + _esc(c) + '"/></marker>'
               + '<marker id="' + id + 's" viewBox="0 0 10 10" refX="1" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M10 0 L0 5 L10 10 z" fill="' + _esc(c) + '"/></marker>';
        });
        return h + '</defs>';
    };
    var drawOrder = function (m) {
        return m.nodes.filter(function (n) { return n.kind === 'zone'; }).concat(m.nodes.filter(function (n) { return n.kind !== 'zone'; }));
    };
    // 그림 전체 SVG(PNG 용) — 내용이 있는 범위만 잘라 여백을 둔다
    var contentBox = function (m) {
        var x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity;
        var add = function (a, b, c, d) { x1 = Math.min(x1, a); y1 = Math.min(y1, b); x2 = Math.max(x2, c); y2 = Math.max(y2, d); };
        m.nodes.forEach(function (n) { add(n.x, n.y - (n.cap ? 18 : 0), n.x + n.w, n.y + n.h); });
        m.edges.forEach(function (e) {
            var r = route(m, e); if (!r) return;
            r.pts.forEach(function (p) { add(p[0] - 4, p[1] - 4, p[0] + 4, p[1] + 4); });
            if (e.label) {
                var lp = labelPos(r.pts, e), lines = textLines(e.label), sz = +e.size || 12;
                var wmax = Math.max.apply(null, lines.map(function (l) { return l.length; })) * sz * 0.62;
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
              + b.x + ' ' + b.y + ' ' + b.w + ' ' + b.h + '">' + markerDefs(m)
              + '<rect x="' + b.x + '" y="' + b.y + '" width="' + b.w + '" height="' + b.h + '" fill="#ffffff"/>';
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
             + ' title="' + _esc(_t('블록·점선 외부 장치·화살표로 블록 다이어그램을 그려 이 칸에 그림으로 넣습니다(앱 정보로 기본 배치도 가능).',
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
            if (Array.isArray(o)) { o.forEach(function (x, i) { walk(x, path); }); return; }
            if (o.diagram && o.diagram.nodes && typeof o.at === 'string') out.push({ path: path, a: o });
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k) && k !== 'diagram') walk(o[k], path ? path + ' › ' + k : k);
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
    var PILL = function (on) { return (window._uiPillStyle ? window._uiPillStyle(on) : '') + ' cursor:pointer;'; };
    var ensureStyle = function () {
        if (document.getElementById('bdiag-style')) return;
        var s = document.createElement('style');
        s.id = 'bdiag-style';
        s.textContent = [
            '#bdiag-box .bd-pane{border-left:1px solid var(--ui-cell-line,#e3e8ee); padding:10px 12px; overflow:auto; font-size:12px; color:#333;}',
            '#bdiag-box .bd-pane label{display:block; margin:8px 0 3px; color:#555; font-size:11.5px;}',
            '#bdiag-box .bd-pane input[type=text], #bdiag-box .bd-pane input[type=number], #bdiag-box .bd-pane textarea, #bdiag-box .bd-pane select{width:100%; box-sizing:border-box; border:1px solid var(--ui-cell-line,#cfd8e3); border-radius:6px; padding:4px 7px; font-size:12px; font-family:inherit; color:#333;}',
            '#bdiag-box .bd-sw{display:inline-block; width:18px; height:18px; border-radius:4px; border:1px solid #bbb; margin:0 3px 3px 0; cursor:pointer; vertical-align:middle;}',
            '#bdiag-box .bd-sw.on{outline:2px solid var(--ui-accent,#00707d); outline-offset:1px;}',
            '#bdiag-box .bd-hint{color:#888; font-size:11px; line-height:1.6;}',
            '#bdiag-canvas{flex:1; min-width:0; overflow:auto; background:#f4f6f8; position:relative;}',
            '#bdiag-canvas svg{display:block; background:#fff; margin:16px; box-shadow:0 1px 4px rgba(0,0,0,.12); user-select:none;}',
            '#bdiag-box .bd-tool.on{background:var(--modal-hdr-bg,#e0f5f7) !important; font-weight:bold;}'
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
            + ' width:min(1240px,96vw); height:86vh; display:flex; flex-direction:column; background:#fff; border:1px solid #a3d9e0;'
            + ' border-radius:10px; box-shadow:0 8px 28px rgba(0,0,0,.18); overflow:hidden;">'
            + '<div id="bdiag-drag" style="flex-shrink:0; display:flex; align-items:center; justify-content:space-between; gap:10px;'
            + ' padding:13px 18px; background:#e0f5f7; border-bottom:1px solid #a3d9e0; color:#00707d; font-weight:bold; font-size:15px; cursor:grab;">'
            + '<span id="bdiag-title">🧩 ' + _esc(_t('블록 다이어그램', 'Block diagram')) + '</span>'
            + '<button onclick="window._bdClose()" title="' + _esc(_t('닫기', 'Close')) + '" style="background:var(--modal-icon-bg); border:1px solid var(--modal-icon-border);'
            + ' color:var(--modal-icon-text); border-radius:6px; font-size:16px; cursor:pointer; width:28px; height:28px;">✕</button></div>'
            + '<div id="bdiag-bar" style="flex-shrink:0; display:flex; flex-wrap:wrap; align-items:center; gap:4px; padding:7px 12px; border-bottom:1px solid var(--ui-cell-line,#e3e8ee);"></div>'
            + '<div style="flex:1; min-height:0; display:flex;">'
            + '<div id="bdiag-canvas"></div>'
            + '<div id="bdiag-pane" class="bd-pane" style="width:250px; flex-shrink:0;"></div></div></div>';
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
    var undo = function () {
        if (!ST.undo.length) return;
        ST.redo.push(JSON.stringify(ST.m)); ST.m = JSON.parse(ST.undo.pop()); ST.dirty = true;
        if (ST.sel && !(ST.sel.k === 'n' ? nodeById(ST.m, ST.sel.id) : edgeById(ST.m, ST.sel.id))) ST.sel = null;
        paint(); pane();
    };
    var redo = function () {
        if (!ST.redo.length) return;
        ST.undo.push(JSON.stringify(ST.m)); ST.m = JSON.parse(ST.redo.pop()); ST.dirty = true;
        if (ST.sel && !(ST.sel.k === 'n' ? nodeById(ST.m, ST.sel.id) : edgeById(ST.m, ST.sel.id))) ST.sel = null;
        paint(); pane();
    };

    var TOOLS = [
        ['select', '🖱', '선택·이동', 'Select'], ['box', '▭', '블록', 'Block'], ['gray', '▭', '회색 블록', 'Gray block'],
        ['red', '▭', '전원 블록', 'Power block'], ['ext', '┆', '외부(점선)', 'External'], ['text', 'T', '글자', 'Text'],
        ['zone', '▦', '영역', 'Zone'], ['edge', '↗', '연결(화살표)', 'Connect']
    ];
    var bar = function () {
        var el = document.getElementById('bdiag-bar');
        if (!el) return;
        var h = '';
        TOOLS.forEach(function (t) {
            var k = BD.kinds[t[0]];
            var sw = k && k.fill && k.fill !== 'none' && t[0] !== 'ext' ? '<span style="display:inline-block;width:10px;height:10px;border-radius:2px;background:' + k.fill + ';margin-right:3px;vertical-align:-1px;"></span>' : '';
            h += '<button class="bd-tool' + (ST.tool === t[0] ? ' on' : '') + '" data-bd-tool="' + t[0] + '" style="' + BTN() + '" title="'
               + _esc(_t(t[2], t[3]) + (t[0] === 'edge' ? _t(' — 시작 블록을 누르고 끝 블록을 누릅니다', ' — click source then target') : t[0] === 'select' ? '' : _t(' — 그림에서 놓을 자리를 누릅니다', ' — click on the canvas'))) + '">'
               + sw + _esc(t[1] + ' ' + _t(t[2], t[3])) + '</button>';
        });
        h += '<span style="width:1px;height:20px;background:var(--ui-cell-line,#e3e8ee);margin:0 6px;"></span>'
           + '<button data-bd-act="undo" style="' + BTN() + '" title="Ctrl+Z"' + (ST.undo.length ? '' : ' disabled') + '>↶</button>'
           + '<button data-bd-act="redo" style="' + BTN() + '" title="Ctrl+Y"' + (ST.redo.length ? '' : ' disabled') + '>↷</button>'
           + '<button data-bd-act="del" style="' + BTN('danger') + '" title="Delete"' + (ST.sel ? '' : ' disabled') + '>🗑️</button>'
           + '<span style="width:1px;height:20px;background:var(--ui-cell-line,#e3e8ee);margin:0 6px;"></span>'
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

    // 그림판(SVG) — 선택 표시·손잡이 포함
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
        // 연결 대기(시작 블록)
        if (ST.pend) {
            var pn = nodeById(m, ST.pend);
            if (pn) h += '<rect x="' + (pn.x - 3) + '" y="' + (pn.y - 3) + '" width="' + (pn.w + 6) + '" height="' + (pn.h + 6) + '" fill="none" stroke="#f59f00" stroke-width="2" stroke-dasharray="4 3" pointer-events="none"/>';
        }
        // 선택 표시
        var acc = 'var(--ui-accent,#00707d)';
        if (ST.sel && ST.sel.k === 'n') {
            var n = nodeById(m, ST.sel.id);
            if (n) {
                h += '<rect x="' + (n.x - 3) + '" y="' + (n.y - 3) + '" width="' + (n.w + 6) + '" height="' + (n.h + 6) + '" fill="none" stroke="' + acc + '" stroke-width="1.5" stroke-dasharray="4 3" pointer-events="none"/>';
                [['se', n.x + n.w, n.y + n.h, 'nwse-resize'], ['e', n.x + n.w, n.y + n.h / 2, 'ew-resize'], ['s', n.x + n.w / 2, n.y + n.h, 'ns-resize']].forEach(function (k) {
                    h += '<rect data-bd-rs="' + k[0] + '" x="' + (k[1] - 5) + '" y="' + (k[2] - 5) + '" width="10" height="10" fill="#fff" stroke="' + acc + '" stroke-width="1.5" style="cursor:' + k[3] + '"/>';
                });
            }
        } else if (ST.sel && ST.sel.k === 'e') {
            var e = edgeById(m, ST.sel.id), r = e && route(m, e);
            if (r) {
                var hp = handlePt(r);
                h += '<path d="' + r.pts.map(function (p, i) { return (i ? 'L' : 'M') + p[0] + ' ' + p[1]; }).join(' ') + '" fill="none" stroke="' + acc + '" stroke-width="5" stroke-opacity=".25" pointer-events="none"/>'
                   + '<circle data-bd-eh="1" cx="' + hp[0] + '" cy="' + hp[1] + '" r="6" fill="#ffd43b" stroke="#fff" stroke-width="1.5" style="cursor:move"><title>'
                   + _esc(_t('끌면 선 자리(꺾이는 곳)가 옮겨집니다', 'Drag to move the line / bend')) + '</title></circle>';
            }
        }
        el.innerHTML = h + '</svg>';
        bar();
    };
    var handlePt = function (r) {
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
    var pane = function () {
        var el = document.getElementById('bdiag-pane');
        if (!el || !ST) return;
        var m = ST.m, h = '';
        var sel = ST.sel, n = sel && sel.k === 'n' && nodeById(m, sel.id), e = sel && sel.k === 'e' && edgeById(m, sel.id);
        if (n) {
            h += '<div style="font-weight:bold; color:var(--ui-accent,#00707d);">▭ ' + _esc(_t('블록', 'Block')) + '</div>'
               + '<label>' + _esc(_t('글자 (Enter = 줄바꿈)', 'Text')) + '</label><textarea data-bd-p="text" rows="3">' + _esc(n.text) + '</textarea>'
               + '<label>' + _esc(_t('종류', 'Kind')) + '</label><select data-bd-p="kind">'
               + Object.keys(BD.kinds).map(function (k) { return '<option value="' + k + '"' + (n.kind === k ? ' selected' : '') + '>' + _esc(BD.kinds[k].label) + '</option>'; }).join('') + '</select>'
               + '<label>' + _esc(_t('채움 색', 'Fill')) + '</label>' + sw(BD.swatches, n.fill, 'fill')
               + '<span class="bd-sw' + (n.fill === 'none' ? ' on' : '') + '" data-bd-sw="fill" data-c="none" title="' + _esc(_t('없음', 'none')) + '" style="background:linear-gradient(135deg,#fff 45%,#e03131 45%,#e03131 55%,#fff 55%)"></span>'
               + '<input type="color" data-bd-p="fill" value="' + (/^#[0-9a-f]{6}$/i.test(n.fill) ? n.fill : '#ffffff') + '" style="width:26px;height:20px;padding:0;border:none;vertical-align:middle;">'
               + '<label>' + _esc(_t('글자 색', 'Text color')) + '</label>' + sw(['#ffffff', '#222222', '#ff0000', '#4472c4'], n.color, 'color')
               + '<input type="color" data-bd-p="color" value="' + (/^#[0-9a-f]{6}$/i.test(n.color) ? n.color : '#222222') + '" style="width:26px;height:20px;padding:0;border:none;vertical-align:middle;">'
               + '<label>' + _esc(_t('테두리', 'Border')) + '</label>' + sw(['#ffffff', '#555555', '#000000', '#ff0000'], n.stroke, 'stroke')
               + '<span class="bd-sw' + (n.stroke === 'none' ? ' on' : '') + '" data-bd-sw="stroke" data-c="none" title="' + _esc(_t('없음', 'none')) + '" style="background:linear-gradient(135deg,#fff 45%,#e03131 45%,#e03131 55%,#fff 55%)"></span>'
               + '<label style="display:flex;gap:10px;align-items:center;margin-top:8px;"><span><input type="checkbox" data-bd-p="dash"' + (n.dash ? ' checked' : '') + '> ' + _esc(_t('점선', 'Dashed')) + '</span>'
               + '<span><input type="checkbox" data-bd-p="bold"' + (n.bold ? ' checked' : '') + '> ' + _esc(_t('굵게', 'Bold')) + '</span></label>'
               + '<div style="display:flex; gap:8px;"><div style="flex:1"><label>' + _esc(_t('글자 크기', 'Size')) + '</label><input type="number" min="8" max="40" data-bd-p="size" value="' + (n.size || 12) + '"></div>'
               + '<div style="flex:1"><label>' + _esc(_t('글자 자리', 'Align')) + '</label><select data-bd-p="align"><option value="c"' + (n.align !== 'tl' ? ' selected' : '') + '>' + _esc(_t('가운데', 'Center')) + '</option><option value="tl"' + (n.align === 'tl' ? ' selected' : '') + '>' + _esc(_t('왼쪽 위', 'Top-left')) + '</option></select></div></div>'
               + '<label>' + _esc(_t('위 빨간 글자(예: Not provided by kortek)', 'Caption above')) + '</label><input type="text" data-bd-p="cap" value="' + _esc(n.cap || '') + '">'
               + '<div style="display:flex; gap:8px;">'
               + ['x', 'y', 'w', 'h'].map(function (k) { return '<div style="flex:1"><label>' + k.toUpperCase() + '</label><input type="number" data-bd-p="' + k + '" value="' + Math.round(n[k]) + '"></div>'; }).join('') + '</div>'
               + '<div style="margin-top:10px; display:flex; flex-wrap:wrap; gap:4px;">'
               + '<button data-bd-act="dup" style="' + BTN() + '">⧉ ' + _esc(_t('복제', 'Duplicate')) + ' (Ctrl+D)</button>'
               + '<button data-bd-act="front" style="' + BTN() + '">⬆ ' + _esc(_t('앞으로', 'Front')) + '</button>'
               + '<button data-bd-act="back" style="' + BTN() + '">⬇ ' + _esc(_t('뒤로', 'Back')) + '</button></div>';
        } else if (e) {
            var rm = routeMode(m, e);
            h += '<div style="font-weight:bold; color:var(--ui-accent,#00707d);">↗ ' + _esc(_t('연결선', 'Connector')) + '</div>'
               + '<div class="bd-hint">' + _esc((nodeById(m, e.s) || {}).text || '?').split('\n')[0] + ' → ' + _esc((nodeById(m, e.t) || {}).text || '?').split('\n')[0] + '</div>'
               + '<label>' + _esc(_t('선 글자 (Enter = 줄바꿈)', 'Label')) + '</label><textarea data-bd-p="label" rows="2">' + _esc(e.label || '') + '</textarea>'
               + '<label>' + _esc(_t('선 색', 'Color')) + '</label>' + sw(BD.lineSwatches, e.color || '#000000', 'ecolor')
               + '<div style="display:flex; gap:8px;"><div style="flex:1"><label>' + _esc(_t('굵기', 'Width')) + '</label><input type="number" min="0.5" max="6" step="0.5" data-bd-p="width" value="' + (e.width || 1.6) + '"></div>'
               + '<div style="flex:1"><label>' + _esc(_t('화살표', 'Arrow')) + '</label><select data-bd-p="arrow">'
               + [['end', _t('끝', 'End')], ['both', _t('양쪽', 'Both')], ['none', _t('없음', 'None')]].map(function (a) { return '<option value="' + a[0] + '"' + ((e.arrow || 'end') === a[0] ? ' selected' : '') + '>' + _esc(a[1]) + '</option>'; }).join('') + '</select></div></div>'
               + '<label>' + _esc(_t('경로', 'Route')) + '</label><select data-bd-p="route">'
               + [['auto', _t('자동 (지금: ', 'Auto (now: ') + rm + ')'], ['v', _t('곧은 세로', 'Straight vertical')], ['h', _t('곧은 가로', 'Straight horizontal')], ['vh', _t('세로 → 가로 (ㄴ)', 'Vertical → horizontal')], ['hv', _t('가로 → 세로 (ㄱ)', 'Horizontal → vertical')]]
                    .map(function (a) { return '<option value="' + a[0] + '"' + ((e.route || 'auto') === a[0] ? ' selected' : '') + '>' + _esc(a[1]) + '</option>'; }).join('') + '</select>'
               + '<label style="margin-top:8px;"><input type="checkbox" data-bd-p="edash"' + (e.dash ? ' checked' : '') + '> ' + _esc(_t('점선', 'Dashed')) + '</label>'
               + '<div style="margin-top:10px; display:flex; flex-wrap:wrap; gap:4px;">'
               + '<button data-bd-act="flip" style="' + BTN() + '">⇄ ' + _esc(_t('방향 바꾸기', 'Reverse')) + '</button>'
               + '<button data-bd-act="reset-route" style="' + BTN() + '">↺ ' + _esc(_t('선 자리 자동으로', 'Auto position')) + '</button></div>'
               + '<div class="bd-hint" style="margin-top:8px;">' + _esc(_t('노란 점을 끌면 선 자리(꺾이는 곳)가, 선 글자를 끌면 글자 자리가 옮겨집니다.', 'Drag the yellow dot to move the line; drag the label to move it.')) + '</div>';
        } else {
            h += '<div style="font-weight:bold; color:var(--ui-accent,#00707d);">🧩 ' + _esc(_t('그리는 법', 'How to')) + '</div>'
               + '<div class="bd-hint">'
               + _esc(_t('① 위 도구에서 블록·외부(점선)·글자·영역을 고르고 그림을 눌러 놓습니다.', '① Pick a shape tool and click the canvas.')) + '<br>'
               + _esc(_t('② ↗ 연결 → 시작 블록 → 끝 블록을 누르면 화살표가 생깁니다. 블록을 옮기면 선이 따라갑니다.', '② Connect: click source then target.')) + '<br>'
               + _esc(_t('③ 블록·선을 누르면 여기서 글자·색·점선·경로를 고칩니다. 블록을 두 번 누르면 바로 글자 고치기.', '③ Select to edit text/colors here.')) + '<br>'
               + _esc(_t('④ 📋 앱 정보로 그리기 = 주요자재·Customer SPEC 로 기본 배치(AI 없음).', '④ From app data = starting layout (no AI).')) + '<br>'
               + _esc(_t('⑤ 💾 문서에 넣기 → PNG 로 이 칸에 들어가고(원본저장 워드에도), 나중에 ✏️ 다이어그램 고치기로 다시 엽니다.', '⑤ Insert → PNG in this slot; re-open with Edit diagram.')) + '<br><br>'
               + _esc(_t('단축키: Delete 지우기 · Ctrl+Z/Y 되돌리기 · Ctrl+D 복제 · 화살표 이동(Shift = 1칸 단위) · Esc 취소', 'Keys: Del · Ctrl+Z/Y · Ctrl+D · arrows · Esc')) + '</div>'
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
                if (k.cap && !n.cap) n.cap = k.cap;
            } else if (p === 'dash' || p === 'bold') n[p] = !!input.checked;
            else if (p === 'size' || p === 'x' || p === 'y' || p === 'w' || p === 'h') { var num = +v; if (isFinite(num)) n[p] = (p === 'w' || p === 'h') ? Math.max(10, num) : num; }
            else n[p] = v;
        } else {
            var e = edgeById(m, sel.id); if (!e) return;
            if (p === 'edash') e.dash = !!input.checked;
            else if (p === 'width') e.width = Math.max(0.5, Math.min(6, +v || 1.6));
            else if (p === 'route') { e.route = v; delete e.o; delete e.o2; }
            else e[p] = v;
        }
    };

    // ── 🖱 그림판 조작 ────────────────────────────────────────────────
    var svgPt = function (ev) {
        var svg = document.getElementById('bdiag-svg');
        var r = svg.getBoundingClientRect();
        return [(ev.clientX - r.left) * (ST.m.w / r.width), (ev.clientY - r.top) * (ST.m.h / r.height)];
    };
    var drag = null;
    var wireCanvas = function () {
        var ov = document.getElementById(OV);
        ov.addEventListener('click', function (ev) {
            var t = ev.target.closest('[data-bd-tool],[data-bd-act],[data-bd-sw]');
            if (!t || !ST) return;
            if (t.hasAttribute('data-bd-tool')) { ST.tool = t.getAttribute('data-bd-tool'); ST.pend = null; paint(); return; }
            if (t.hasAttribute('data-bd-sw')) {
                var a = t.getAttribute('data-bd-sw'), c = t.getAttribute('data-c');
                change(function () {
                    if (a === 'ecolor') { var e = edgeById(ST.m, ST.sel.id); if (e) e.color = c; }
                    else { var n = nodeById(ST.m, ST.sel.id); if (n) n[a] = c; }
                });
                pane(); return;
            }
            var act = t.getAttribute('data-bd-act');
            if (act === 'undo') undo();
            else if (act === 'redo') redo();
            else if (act === 'del') delSel();
            else if (act === 'dup') dupSel();
            else if (act === 'front' || act === 'back') change(function () {
                var i = ST.m.nodes.findIndex(function (n) { return n.id === ST.sel.id; });
                if (i < 0) return;
                var n = ST.m.nodes.splice(i, 1)[0];
                if (act === 'front') ST.m.nodes.push(n); else ST.m.nodes.unshift(n);
            });
            else if (act === 'flip') { change(function () { var e = edgeById(ST.m, ST.sel.id); var s = e.s; e.s = e.t; e.t = s; delete e.o; delete e.o2; }); pane(); }
            else if (act === 'reset-route') { change(function () { var e = edgeById(ST.m, ST.sel.id); delete e.o; delete e.o2; delete e.ld; e.route = 'auto'; }); pane(); }
            else if (act === 'app') {
                if (ST.m.nodes.length && !confirm(_t('지금 그림을 앱 정보로 만든 기본 배치로 바꿉니다(Ctrl+Z 로 되돌릴 수 있습니다). 진행할까요?', 'Replace the drawing with a layout from app data? (Ctrl+Z to undo)'))) return;
                change(function () { ST.m = window._bdFromApp(); ST.sel = null; });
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
                change(function () { ST.m = clone(x.a.diagram); ST.sel = null; });
                pane();
                _toast('📂 ' + _t('가져왔습니다 — 고쳐서 💾 넣어 주세요.', 'Copied — edit and insert.'), 'success');
                return;
            }
            var p = t.getAttribute('data-bd-p');
            if (!p) return;
            begin(); applyProp(p, t.value, t); end(); paint();
            if (p === 'kind' || p === 'route' || p === 'cw' || p === 'ch') pane();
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
            end();
            var p = svgPt(ev), tg = ev.target;
            var rs = tg.getAttribute('data-bd-rs');
            var eh = tg.closest('[data-bd-eh]');
            var lbl = tg.closest('[data-bd-lbl]');
            var gn = tg.closest('[data-bd-n]'), ge = tg.closest('[data-bd-e]');
            // 도형 도구 — 빈 곳·영역 위에 놓는다
            if (BD.kinds[ST.tool] && (!gn || nodeById(ST.m, gn.getAttribute('data-bd-n')).kind === 'zone' || ST.tool === 'zone')) {
                var k = BD.kinds[ST.tool];
                var nn = mkNode(ST.tool, snap(p[0] - k.w / 2), snap(p[1] - k.h / 2), {
                    text: ST.tool === 'ext' ? 'cable' : ST.tool === 'text' ? _t('글자', 'Text') : ST.tool === 'zone' ? '' : _t('새 블록', 'Block')
                });
                change(function () { if (ST.tool === 'zone') ST.m.nodes.unshift(nn); else ST.m.nodes.push(nn); });
                ST.sel = { k: 'n', id: nn.id }; ST.tool = 'select';
                paint(); pane();
                setTimeout(function () { var ta = document.querySelector('#bdiag-pane [data-bd-p="text"]'); if (ta) { ta.focus(); ta.select(); } }, 0);
                ev.preventDefault(); return;
            }
            if (ST.tool === 'edge') {
                if (!gn) { ST.pend = null; paint(); return; }
                var id = gn.getAttribute('data-bd-n');
                if (!ST.pend) { ST.pend = id; paint(); return; }
                if (ST.pend === id) { ST.pend = null; paint(); return; }
                var ne = mkEdge(ST.pend, id, {});
                change(function () { ST.m.edges.push(ne); });
                // 선 하나를 이으면 선택 도구로 돌아간다(블록을 놓을 때와 같게 — 바로 끌고 고칠 수 있게)
                ST.pend = null; ST.sel = { k: 'e', id: ne.id }; ST.tool = 'select';
                paint(); pane();
                ev.preventDefault(); return;
            }
            if (rs && ST.sel && ST.sel.k === 'n') {
                var n0 = nodeById(ST.m, ST.sel.id);
                begin(); drag = { t: 'rs', dir: rs, n: n0, w0: n0.w, h0: n0.h, p0: p };
            } else if (eh && ST.sel && ST.sel.k === 'e') {
                var e0 = edgeById(ST.m, ST.sel.id), r0 = route(ST.m, e0);
                begin(); drag = { t: 'eh', e: e0, mode: r0.mode, p0: p, o0: e0.o != null ? e0.o : autoOff(ST.m, e0), o20: e0.o2 || 0, h0: handlePt(r0) };
            } else if (lbl) {
                var el = edgeById(ST.m, lbl.getAttribute('data-bd-lbl'));
                ST.sel = { k: 'e', id: el.id }; pane();
                begin(); drag = { t: 'lbl', e: el, p0: p, d0: (el.ld || [0, 0]).slice() };
            } else if (gn) {
                var n1 = nodeById(ST.m, gn.getAttribute('data-bd-n'));
                if (!ST.sel || ST.sel.k !== 'n' || ST.sel.id !== n1.id) { ST.sel = { k: 'n', id: n1.id }; pane(); }
                begin(); drag = { t: 'mv', n: n1, x0: n1.x, y0: n1.y, p0: p };
            } else if (ge) {
                ST.sel = { k: 'e', id: ge.getAttribute('data-bd-e') }; pane();
            } else {
                ST.sel = null; ST.pend = null; pane();
            }
            paint();
            if (drag) { try { cv.setPointerCapture(ev.pointerId); } catch (e) { /* 끌기는 그대로 */ } ev.preventDefault(); }
        });
        cv.addEventListener('pointermove', function (ev) {
            if (!drag || !ST) return;
            var p = svgPt(ev), dx = p[0] - drag.p0[0], dy = p[1] - drag.p0[1];
            if (drag.t === 'mv') { drag.n.x = snap(drag.x0 + dx); drag.n.y = snap(drag.y0 + dy); }
            else if (drag.t === 'rs') {
                if (drag.dir !== 's') drag.n.w = Math.max(20, snap(drag.w0 + dx));
                if (drag.dir !== 'e') drag.n.h = Math.max(16, snap(drag.h0 + dy));
            } else if (drag.t === 'lbl') { drag.e.ld = [Math.round(drag.d0[0] + dx), Math.round(drag.d0[1] + dy)]; }
            else if (drag.t === 'eh') {
                var e = drag.e, S = nodeById(ST.m, e.s), T = nodeById(ST.m, e.t);
                e.route = drag.mode;
                if (drag.mode === 'v') e.o = Math.round(drag.o0 + dx);
                else if (drag.mode === 'h') e.o = Math.round(drag.o0 + dy);
                else {
                    var cx = drag.h0[0] + dx, cy = drag.h0[1] + dy;
                    if (drag.mode === 'vh') { e.o = Math.round(cx - (S.x + S.w / 2)); e.o2 = Math.round(cy - (T.y + T.h / 2)); }
                    else { e.o = Math.round(cy - (S.y + S.h / 2)); e.o2 = Math.round(cx - (T.x + T.w / 2)); }
                }
            }
            paint();
        });
        var up = function () {
            if (!drag) return;
            drag = null; end(); paint(); pane();
        };
        cv.addEventListener('pointerup', up);
        cv.addEventListener('pointercancel', up);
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
        if (!ST.sel) return;
        var s = ST.sel;
        change(function () {
            if (s.k === 'n') {
                ST.m.nodes = ST.m.nodes.filter(function (n) { return n.id !== s.id; });
                ST.m.edges = ST.m.edges.filter(function (e) { return e.s !== s.id && e.t !== s.id; });
            } else ST.m.edges = ST.m.edges.filter(function (e) { return e.id !== s.id; });
            ST.sel = null;
        });
        pane();
    };
    var dupSel = function () {
        if (!ST.sel || ST.sel.k !== 'n') return;
        var n = nodeById(ST.m, ST.sel.id); if (!n) return;
        var c = clone(n); c.id = uid('n'); c.x += BD.grid * 2; c.y += BD.grid * 2;
        change(function () { ST.m.nodes.push(c); ST.sel = { k: 'n', id: c.id }; });
        pane();
    };
    document.addEventListener('keydown', function (ev) {
        if (!isOpen()) return;
        var tg = ev.target, typing = tg && (tg.tagName === 'INPUT' || tg.tagName === 'TEXTAREA' || tg.tagName === 'SELECT' || tg.isContentEditable);
        var k = ev.key, ctrl = ev.ctrlKey || ev.metaKey;
        var handled = false;
        if (ctrl && !typing && (k === 'z' || k === 'Z') && !ev.shiftKey) { undo(); handled = true; }
        else if (ctrl && !typing && (k === 'y' || k === 'Y' || ((k === 'z' || k === 'Z') && ev.shiftKey))) { redo(); handled = true; }
        else if (ctrl && !typing && (k === 'd' || k === 'D')) { dupSel(); handled = true; }
        else if (!typing && (k === 'Delete' || k === 'Backspace') && ST.sel) { delSel(); handled = true; }
        else if (k === 'Escape' && !typing) { if (ST.pend || ST.tool !== 'select') { ST.pend = null; ST.tool = 'select'; } else { ST.sel = null; pane(); } paint(); handled = true; }
        else if (!typing && ST.sel && ST.sel.k === 'n' && /^Arrow/.test(k)) {
            var st = ev.shiftKey ? BD.grid : 1, n = nodeById(ST.m, ST.sel.id);
            if (n) {
                begin();
                if (k === 'ArrowLeft') n.x -= st; if (k === 'ArrowRight') n.x += st; if (k === 'ArrowUp') n.y -= st; if (k === 'ArrowDown') n.y += st;
                end(); paint(); pane();
            }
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
        ST = { formId: formId, key: key, idx: a ? idx : -1, att: a, m: a && a.diagram ? clone(a.diagram) : emptyModel(),
               sel: null, tool: 'select', pend: null, undo: [], redo: [], dirty: false };
        // 새 그림이면 앱 정보로 기본 배치부터 보여 준다(사람이 고친다 — Ctrl+Z 로 빈 그림)
        if (!a) {
            try { var fm = window._bdFromApp(); if (fm.nodes.length) { ST.undo.push(JSON.stringify(ST.m)); ST.m = fm; } } catch (e) { /* 빈 그림으로 */ }
        }
        var f = (window.DOC_FORMS || []).filter(function (x) { return x.id === formId; })[0];
        var ti = document.getElementById('bdiag-title');
        if (ti) ti.textContent = '🧩 ' + _t('블록 다이어그램', 'Block diagram') + (f ? ' — ' + f.label : '') + (window.mcActiveUnit ? ' · ' + window.mcActiveUnit : '');
        ov.style.display = 'block';
        if (window.bringModalToFront) { try { window.bringModalToFront(OV); } catch (e) { /* 순서만 */ } }
        paint(); pane();
    };
    window._bdClose = function (force) {
        if (!ST) return;
        if (!force && ST.dirty && !confirm(_t('저장하지 않은 그림이 있습니다. 닫을까요?', 'Discard unsaved drawing?'))) return;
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
