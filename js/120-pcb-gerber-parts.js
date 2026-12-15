// 🔩 거버만 있는 보드의 부품 번호·자리 (2026-12-15 사용자 요청 "거버만 있는 보드도 매칭되게 해줘")
//   거버엔 부품 정보가 없다. 두 길로 채워 js/115 의 info.parts(좌표 파일·PADS 와 같은 모양)를 만든다 — 그 뒤(설치지점 매칭·핀·3D)는 그대로.
//   ① 사내 거버 묶음에 같이 들어 있는 부품 좌표 엑셀(`…좌표.xls/xlsx`, PADS 부품 목록) — 원점이 거버와 달라 패드에 맞춰 옮긴다.
//   ② 엑셀이 없으면 실크(마킹) 글자를 읽는다 — PADS·Altium 획 글꼴은 글자 하나 = 이어진 선 하나. AI 없음. 자리는 가장 가까운 부품 몸체라 근사.
//   수치·어휘는 PCB_GERBER_PARTS, 글자 틀은 PCB_STROKE_FONT(데이터). 끄기 localStorage gantt_pcb_silk_off=1 (②만)
(function () {
    'use strict';
    var P = window.PCB_GERBER_PARTS = window.PCB_GERBER_PARTS || {
        // 엑셀 머리글(빈칸·점·대소문자 무시) → 열
        cols: {
            ref: /^(refdes|ref|designator|name|부품번호|위치번호|location)$/i, type: /^(parttype|type|comment|value)$/i, decal: /^(partdecal|pcbdecal|decal|footprint|package)$/i,
            pins: /^(pins|pincount)$/i, layer: /^(layer|layername|side|tb)$/i, rot: /^(orient|orientation|rot|rotation|angle)$/i, x: /^(x|positionx|midx|centerx|posx)(\(?mm\)?)?$/i, y: /^(y|positiony|midy|centery|posy)(\(?mm\)?)?$/i, val: /^(value|comment)$/i
        },
        skipRef: /^(FM|FID|MH|TP|HOLE|M)\d*$/i,        // 부품이 아닌 것(기준 표시·구멍·시험점) — 매칭 개수에는 안 넣지 않고 그대로 두되 자리 맞춤 투표에서만 뺀다
        prefixes: 'R|C|L|D|Q|U|J|CN|CON|JP|P|F|FS|X|Y|XT|SW|S|K|T|TP|LED|LD|ZD|RA|RN|AR|CA|EC|BC|TC|FB|BD|BP|B|VR|IC|JS|TH|NTC|RT|RV|M|MH|H|FM|FID|ESD|TVS|TR|RS|RC|RB|PC|BZ|E|G|A|W|N|V|PT|PS|EMI|LF|CM|OP|REG|USB|HDMI|DP|JK|JACK|SL|PL|CP|CE|RL|RY|SO',
        h: [0.45, 3.2],            // 글자 높이(mm)
        err: 0.052,                // 글자 하나의 모양 차이 한계(글자 높이 = 1)
        tokenErr: 0.036,           // 번호 하나의 평균 한계
        gap: 0.75, size: 0.14, base: 0.12,   // 글자 사이 · 높이 차 · 밑줄 차(글자 높이 = 1)
        bodyDist: 3.0,             // 번호 ↔ 몸체 최대 거리(mm)
        minRefs: 4                 // 이보다 적게 읽히면 글자를 못 읽은 것으로 본다
    };
    // 획 글꼴 — 높이 20, 'x,y x,y|x,y …'. PADS 기본 획 글꼴에서(없는 글자는 같은 모양으로 그림)
    var FONT = window.PCB_STROKE_FONT = window.PCB_STROKE_FONT || {
        '0': '6,0 8,1 9,4 10,9 10,11 9,16 8,19 6,20 4,20 2,19 1,16 0,11 0,9 1,4 2,1 4,0 6,0', '1': '0,16 1,17 3,20 3,0', '2': '1,15 1,18 2,19 3,20 6,20 8,19 9,16 9,14 8,12 7,10 0,0 10,0',
        '3': '1,20 9,20 5,12 7,12 8,11 9,10 10,8 10,6 9,3 8,1 6,0 3,0 1,1 1,2 0,4', '4': '7,20 0,7 10,7|7,20 7,0', '5': '9,20 2,20 1,11 2,12 4,13 6,13 8,12 10,10 10,8 10,6 9,3 8,1 6,0 3,0 1,1 1,2 0,4',
        '6': '0,7 1,10 2,11 4,12 5,12 7,11 8,10 9,7 9,6 8,3 7,1 5,0 4,0 2,1 1,3 0,7 0,11 1,16 2,19 4,20 6,20 8,19 8,17', '7': '10,20 3,0|0,20 10,20',
        '8': '3,20 1,19 1,15 1,13 3,12 6,11 8,10 9,9 10,7 10,4 9,2 8,1 6,0 3,0 1,1 1,2 0,4 0,7 1,9 2,10 4,11 7,12 8,13 9,15 9,17 8,19 6,20 3,20', '9': '9,13 8,10 7,9 5,8 4,8 2,9 1,10 0,13 0,14 1,17 2,19 4,20 5,20 7,19 8,17 9,13 9,9 8,4 7,1 5,0 3,0 1,1 1,3',
        A: '6,20 0,0|6,20 11,0|2,7 9,7', B: '0,0 0,20|0,0 6,0 8,1 9,2 10,4 10,6 9,8 8,9 6,10 0,10|6,10 8,11 9,13 9,17 8,19 6,20 0,20', C: '10,15 10,17 8,19 7,20 4,20 3,19 1,17 1,15 0,12 0,8 1,5 1,3 3,1 4,0 7,0 8,1 10,3 10,5',
        D: '0,20 0,0 5,0 7,1 8,3 9,5 10,8 10,12 9,15 8,17 7,19 5,20 0,20', E: '9,0 0,0 0,20 9,20|0,10 6,10', F: '0,0 0,20 9,20|0,10 6,10', G: '10,15 10,17 8,19 7,20 4,20 3,19 1,17 1,15 0,12 0,8 1,5 1,3 3,1 4,0 7,0 8,1 10,3 10,8 7,8',
        H: '0,0 0,20|10,0 10,20|0,10 10,10', I: '0,0 0,20', J: '7,20 7,5 6,1 4,0 3,0 1,1 0,5 0,7', K: '0,0 0,20|10,20 0,7|3,11 10,0', L: '0,20 0,0 8,0', M: '0,0 0,20 6,0 11,20 11,0', N: '0,0 0,20 10,0 10,20',
        O: '6,0 8,1 9,3 10,8 10,12 9,17 8,19 6,20 4,20 2,19 1,17 0,12 0,8 1,3 2,1 4,0 6,0', P: '0,0 0,20 6,20 8,19 9,18 10,16 10,13 9,11 8,10 6,10 0,10', Q: '4,20 3,19 1,17 0,13 0,9 1,4 3,3 4,2 6,2 8,3 9,4 10,9 10,13 9,17 8,19 6,20 4,20|6,5 9,0',
        R: '0,0 0,20 6,20 8,19 9,18 10,16 10,14 9,12 8,11 6,10 0,10|5,10 10,0', S: '10,17 8,19 6,20 4,20 2,19 0,17 0,15 1,13 2,12 8,9 9,8 10,6 10,3 8,1 6,0 4,0 2,1 0,3', T: '5,20 5,0|0,20 10,20', U: '0,20 0,6 1,3 2,1 4,0 6,0 8,1 9,3 10,6 10,20',
        V: '0,20 6,0 11,20', W: '0,20 3,0 6,14 9,0 12,20', X: '0,0 10,20|0,20 10,0', Y: '0,20 5,10 10,20|5,10 5,0', Z: '0,20 10,20 0,0 10,0'
    };
    // Altium Designer 기본 획 글꼴 — 모서리를 딴 각진 글자(2026-12-15 사용자 LED 보드에서 뽑음. B F G H I K M N Q W X Y 는 같은 모양으로 그림)
    var FONT2 = window.PCB_STROKE_FONT_ALTIUM = window.PCB_STROKE_FONT_ALTIUM || {
        '0': '0,16.7 3.3,20 10,20 13.3,16.7 13.3,3.3 10,0 3.3,0 0,3.3 0,16.7', '1': '0,0 6.7,0 3.3,0 3.3,20 0,16.7', '2': '13.3,0 0,0 13.3,13.3 13.3,16.7 10,20 3.3,20 0,16.7',
        '3': '0,16.7 3.3,20 10,20 13.3,16.7 13.3,13.3 10,10 6.7,10 10,10 13.3,6.7 13.3,3.3 10,0 3.3,0 0,3.3', '4': '10,0 10,20 0,10 13.3,10', '5': '13.3,20 0,20 0,10 6.7,13.3 10,13.3 13.3,10 13.3,3.3 10,0 3.3,0 0,3.3',
        '6': '13.3,20 6.7,16.7 0,10 0,3.3 3.3,0 10,0 13.3,3.3 13.3,6.7 10,10 0,10', '7': '0,20 13.3,20 13.3,16.7 0,3.3 0,0', '8': '0,16.7 3.3,20 10,20 13.3,16.7 13.3,13.3 10,10 13.3,6.7 13.3,3.3 10,0 3.3,0 0,3.3 0,6.7 3.3,10 0,13.3 0,16.7|3.3,10 10,10',
        '9': '0,3.3 3.3,0 10,0 13.3,3.3 13.3,16.7 10,20 3.3,20 0,16.7 0,13.3 3.3,10 13.3,10',
        A: '0,0 0,13.3 6.7,20 13.3,13.3 13.3,0 13.3,10 0,10', B: '0,0 0,20 10,20 13.3,16.7 13.3,13.3 10,10 0,10 10,10 13.3,6.7 13.3,3.3 10,0 0,0', C: '13.3,16.7 10,20 3.3,20 0,16.7 0,3.3 3.3,0 10,0 13.3,3.3', D: '0,20 0,0 10,0 13.3,3.3 13.3,16.7 10,20 0,20',
        E: '0,10 6.7,10|13.3,20 0,20 0,0 13.3,0', F: '0,10 6.7,10|13.3,20 0,20 0,0', G: '13.3,16.7 10,20 3.3,20 0,16.7 0,3.3 3.3,0 10,0 13.3,3.3 13.3,10 6.7,10', H: '0,20 0,0|13.3,20 13.3,0|0,10 13.3,10', I: '0,0 6.7,0 3.3,0 3.3,20 0,20 6.7,20',
        J: '13.3,20 6.6,20 10,20 10,3.3 6.6,0 3.3,0 0,3.3', K: '0,0 0,20|13.3,20 0,6.7|3.3,10 13.3,0', L: '0,20 0,0 13.3,0', M: '0,0 0,20 6.7,13.3 13.3,20 13.3,0', N: '0,0 0,20 13.3,0 13.3,20', O: '10,20 3.4,20 0,16.6 0,3.3 3.4,0 10,0 13.3,3.3 13.3,16.6 10,20',
        P: '0,0 0,20 10,20 13.3,16.7 13.3,10 10,6.7 0,6.7', Q: '10,20 3.3,20 0,16.7 0,3.3 3.3,0 6.7,0 13.3,6.7 13.3,16.7 10,20|6.7,6.7 13.3,0', R: '0,0 0,20 10,20 13.3,16.6 13.3,10 10,6.7 0,6.7|6.7,6.7 13.3,0', S: '13.3,16.6 10,20 3.3,20 0,16.6 0,13.3 3.3,10 10,10 13.3,6.7 13.3,3.3 10,0 3.3,0 0,3.3',
        T: '0,20 13.3,20 6.7,20 6.7,0', U: '0,20 0,3.4 3.4,0 10,0 13.3,3.4 13.3,20', V: '0,20 0,6.7 6.7,0 13.3,6.7 13.3,20', W: '0,20 0,0 6.7,6.7 13.3,0 13.3,20', X: '0,0 13.3,20|0,20 13.3,0', Y: '0,20 0,16.7 6.7,10 13.3,16.7 13.3,20|6.7,10 6.7,0', Z: '0,20 13.3,20 0,0 13.3,0'
    };
    var _t = function (ko, en) { return window._currentLang === 'en' ? en : ko; };

    // ───────── 엑셀 좌표 ─────────
    window._pcbIsXls = function (name) { return /\.xlsx?$/i.test(String(name || '')); };
    // 엑셀 바이트 → {parts} · 좌표 표가 아니면 null
    window._pcbParseXlsPnp = function (u8) {
        var X = window.XLSX; if (!X) return null;
        var wb = X.read(u8, { type: 'array' }), best = null;
        wb.SheetNames.forEach(function (sn) {
            var rows = X.utils.sheet_to_json(wb.Sheets[sn], { header: 1, raw: true }), hi = -1, ix = null;
            for (var i = 0; i < Math.min(rows.length, 30) && hi < 0; i++) {
                var m = {}; (rows[i] || []).forEach(function (c, k) {
                    var s = String(c == null ? '' : c).replace(/[\s._-]/g, '');
                    Object.keys(P.cols).forEach(function (n) { if (m[n] === undefined && P.cols[n].test(s)) m[n] = k; });
                });
                if (m.ref !== undefined && m.x !== undefined && m.y !== undefined) { hi = i; ix = m; }
            }
            if (hi < 0) return;
            var parts = {}, n = 0;
            for (var j = hi + 1; j < rows.length; j++) {
                var r = rows[j] || [], ref = String(r[ix.ref] == null ? '' : r[ix.ref]).trim(), x = parseFloat(r[ix.x]), y = parseFloat(r[ix.y]);
                if (!ref || !isFinite(x) || !isFinite(y)) continue;
                var g = function (k) { return ix[k] === undefined || r[ix[k]] == null ? '' : String(r[ix[k]]).trim(); };
                parts[ref] = { ref: ref, x: x, y: y, ori: parseFloat(g('rot')) || 0, side: /^b/i.test(g('layer')) ? 'bottom' : 'top', foot: g('decal'), val: g('val') || g('type'), type: g('type'), npin: parseInt(g('pins'), 10) || 0, pins: {} };
                n++;
            }
            if (n && (!best || n > best.n)) best = { parts: parts, n: n, src: 'xls' };
        });
        return best;
    };

    // ───────── 패드 ─────────
    var boxOf = function (pts, r) { var b = [1e18, 1e18, -1e18, -1e18]; pts.forEach(function (q) { b[0] = Math.min(b[0], q[0] - r); b[1] = Math.min(b[1], q[1] - r); b[2] = Math.max(b[2], q[0] + r); b[3] = Math.max(b[3], q[1] + r); }); return b; };
    // 그 면의 패드 — 솔더마스크 열린 곳이 가장 정확하다(비아·배선이 빠진다). 없으면 동박의 찍은 모양.
    var padsOf = function (layers, side) {
        var pick = layers.filter(function (l) { return l.kind === (side === 'b' ? 'bmask' : 'tmask'); });
        if (!pick.length || pick.every(function (l) { return l.prims.length < 4; })) pick = layers.filter(function (l) { return l.kind === (side === 'b' ? 'bcu' : 'tcu'); });
        var out = [], seen = {};
        pick.forEach(function (l) {
            l.prims.forEach(function (p) {
                var b = null;
                if (p.t === 'flash') {
                    var a = p.a || {}, q = a.p || [1];
                    if (a._sh && a._sh.length) { var all = []; a._sh.forEach(function (s) { (s.pts || []).forEach(function (z) { all.push([p.x + z[0], p.y + z[1]]); }); }); if (all.length) b = boxOf(all, 0); }
                    if (!b) { var w = q[0] || 0.5, h = a.t === 'C' || a.t === 'P' ? w : (q[1] || w); b = [p.x - w / 2, p.y - h / 2, p.x + w / 2, p.y + h / 2]; }
                } else if (p.pts && p.pts.length > 1) b = boxOf(p.pts, (p.t === 'path' ? (p.w || 0) : 0) / 2);
                if (!b || b[2] - b[0] > 14 || b[3] - b[1] > 14 || b[2] - b[0] < 0.12 || b[3] - b[1] < 0.12) return;
                var k = Math.round((b[0] + b[2]) * 20) + ',' + Math.round((b[1] + b[3]) * 20); if (seen[k]) return; seen[k] = 1;
                out.push({ x: (b[0] + b[2]) / 2, y: (b[1] + b[3]) / 2, w: b[2] - b[0], h: b[3] - b[1] });
            });
        });
        return out;
    };
    var grid = function (list, cell) {
        var G = new Map();
        list.forEach(function (q) { var k = Math.floor(q.x / cell) + ',' + Math.floor(q.y / cell), a = G.get(k); if (!a) G.set(k, a = []); a.push(q); });
        return function (x, y, r) {
            var out = [];
            for (var gx = Math.floor((x - r) / cell); gx <= Math.floor((x + r) / cell); gx++) for (var gy = Math.floor((y - r) / cell); gy <= Math.floor((y + r) / cell); gy++) { var a = G.get(gx + ',' + gy); if (a) out.push.apply(out, a); }
            return out;
        };
    };
    // 같은 크기의 패드 둘(칩 부품) → 가운데
    var chipPairs = function (pads) {
        var near = grid(pads, 2), out = [];
        pads.forEach(function (p, i) { p.i = i; });
        pads.forEach(function (p) {
            near(p.x, p.y, 8).forEach(function (q) {
                if (q.i <= p.i) return;
                var dx = Math.abs(p.x - q.x), dy = Math.abs(p.y - q.y), d = Math.hypot(dx, dy);
                if (d > 8 || d < 0.4 || Math.min(dx, dy) > 0.06 || Math.abs(p.w - q.w) > 0.06 || Math.abs(p.h - q.h) > 0.06) return;
                out.push({ x: (p.x + q.x) / 2, y: (p.y + q.y) / 2, a: p, b: q, d: d, v: dy > dx });
            });
        });
        return out;
    };

    // 납작한 패드(1.25배 이상)가 짧은 쪽으로 같은 간격 3개 이상 늘어선 줄 — 칩을 나란히 놓은 것은 긴 쪽으로 늘어서서 안 걸린다
    var padRows = function (pads) {
        var out = [], near = grid(pads, 3), done = {};
        pads.forEach(function (p, i) { p.ri = i; });
        pads.slice().sort(function (a, b) { return (a.x + a.y) - (b.x + b.y); }).forEach(function (p) {
            if (done[p.ri]) return; var v = p.w > p.h * 1.25; if (!v && !(p.h > p.w * 1.25)) return;
            var sh = v ? p.h : p.w, ps = [p], pitch = 0, guard = 0;
            for (; guard++ < 200;) {
                var t = ps[ps.length - 1], nx = null;
                near(t.x, t.y, sh * 4 + 0.6).forEach(function (q) { if (done[q.ri] || Math.abs(q.w - p.w) > 0.06 || Math.abs(q.h - p.h) > 0.06 || Math.abs(v ? q.x - t.x : q.y - t.y) > 0.06) return; var d = v ? q.y - t.y : q.x - t.x; if (d < sh * 1.05 || d > sh * 4 || (pitch && Math.abs(d - pitch) > 0.06)) return; if (!nx || d < nx.d) nx = { d: d, q: q }; });
                if (!nx) break; pitch = nx.d; ps.push(nx.q);
            }
            if (ps.length < 3) return;
            ps.forEach(function (q) { done[q.ri] = 1; }); var z = ps[ps.length - 1];
            out.push({ v: v, ps: ps, x: (p.x + z.x) / 2, y: (p.y + z.y) / 2, len: Math.hypot(z.x - p.x, z.y - p.y) });
        });
        return out;
    };

    // 좌표 원점 맞추기 — 2핀 부품의 가운데 ↔ 같은 크기 패드 둘의 가운데를 투표(드릴 voteDrill 과 같은 생각). 맞은 비율을 돌려준다.
    window._pcbAlignParts = function (parts, layers) {
        var refs = Object.keys(parts), use = refs.filter(function (r) { var q = parts[r]; return (q.npin === 2 || (!q.npin && /^[RCLD]\d/i.test(r))) && !P.skipRef.test(r); });
        if (use.length < 3) return { ok: false, hit: 0, n: use.length };
        var pr = { top: chipPairs(padsOf(layers, 't')), bottom: chipPairs(padsOf(layers, 'b')) };
        var nearF = { top: grid(pr.top, 1), bottom: grid(pr.bottom, 1) };
        var score = function (k, dx, dy) {
            var n = 0; use.forEach(function (r) { var q = parts[r], x = q.x * k + dx, y = q.y * k + dy; if (nearF[q.side](x, y, 0.15).some(function (z) { return Math.hypot(z.x - x, z.y - y) <= 0.15; })) n++; });
            return n;
        };
        var best = { hit: score(1, 0, 0), k: 1, dx: 0, dy: 0 };
        if (best.hit < use.length * 0.6) [1, 0.0254, 25.4].forEach(function (k) {
            if (best.hit >= use.length * 0.6) return;
            var votes = new Map(), st = Math.max(1, Math.floor(use.length / 120));
            for (var i = 0; i < use.length; i += st) {
                var q = parts[use[i]];
                pr[q.side].forEach(function (z) { var key = Math.round((z.x - q.x * k) * 10) + ',' + Math.round((z.y - q.y * k) * 10); votes.set(key, (votes.get(key) || 0) + 1); });
            }
            var c = []; votes.forEach(function (v, key) { c.push([v, key]); }); c.sort(function (a, b) { return b[0] - a[0]; });
            c.slice(0, 12).forEach(function (o) { var d = o[1].split(',').map(function (v) { return +v / 10; }), s = score(k, d[0], d[1]); if (s > best.hit) best = { hit: s, k: k, dx: d[0], dy: d[1] }; });
        });
        // 투표 칸(0.1) 반올림을 맞은 것들의 평균으로 다듬는다
        var sx = 0, sy = 0, sn = 0;
        use.forEach(function (r) { var q = parts[r], x = q.x * best.k + best.dx, y = q.y * best.k + best.dy, b = null, bd = 0.15; nearF[q.side](x, y, 0.15).forEach(function (z) { var d = Math.hypot(z.x - x, z.y - y); if (d < bd) { bd = d; b = z; } }); if (b) { sx += b.x - x; sy += b.y - y; sn++; } });
        if (sn) { best.dx += sx / sn; best.dy += sy / sn; }
        best.n = use.length; best.ok = best.hit >= Math.max(3, use.length * 0.6);   // 실측 98~100%. 낮추면 작은 다른 보드가 우연히 맞는다
        if (best.ok) refs.forEach(function (r) { var q = parts[r]; q.x = q.x * best.k + best.dx; q.y = q.y * best.k + best.dy; });
        return best;
    };

    // 부품마다 제 패드 찾기 → q.box(패드 범위)·q.pads(개수). 2핀 칩 먼저 차지, 남은 패드에서 큰 부품이 같은 크기·간격으로 이어진 패드를 모은다.
    window._pcbClaimPads = function (parts, layers) {
        ['top', 'bottom'].forEach(function (side) {
            var pads = padsOf(layers, side === 'top' ? 't' : 'b'), pairs = chipPairs(pads), nearP = grid(pads, 2), nearC = grid(pairs, 1);
            var list = Object.keys(parts).map(function (r) { return parts[r]; }).filter(function (q) { return q.side === side; });
            var setBox = function (q, ps) { var b = [1e18, 1e18, -1e18, -1e18]; ps.forEach(function (p) { p.used = q.ref; b[0] = Math.min(b[0], p.x - p.w / 2); b[1] = Math.min(b[1], p.y - p.h / 2); b[2] = Math.max(b[2], p.x + p.w / 2); b[3] = Math.max(b[3], p.y + p.h / 2); }); q.box = b; q.pads = ps.length; q.padList = ps.map(function (p) { return [p.x, p.y, p.w, p.h]; }); };
            list.filter(function (q) { return q.npin === 2 || (!q.npin && q.approx !== 'text'); }).forEach(function (q) {
                var c = null, bd = 0.2; nearC(q.x, q.y, 0.2).forEach(function (z) { var d = Math.hypot(z.x - q.x, z.y - q.y); if (d < bd && !z.a.used && !z.b.used) { if (!c || z.d < c.d || d < bd - 0.05) { bd = Math.max(d, 0.05); c = z; } } });
                if (c) { setBox(q, [c.a, c.b]); return; }
                // 큰 2핀(코일·전해·크리스털)이나 두 패드 크기가 다른 것 — 가운데를 두고 마주 보는 가장 가까운 패드 둘
                var m = null, fr = nearP(q.x, q.y, 14).filter(function (p) { return !p.used; });
                fr.forEach(function (p) { var d = Math.hypot(p.x - q.x, p.y - q.y); if (d < 0.2 || d > 14 || (m && d >= m.d)) return; fr.forEach(function (z) { if (z !== p && Math.hypot(p.x + z.x - 2 * q.x, p.y + z.y - 2 * q.y) < 0.3 && (!m || d < m.d)) m = { d: d, a: p, b: z }; }); });
                if (m) setBox(q, [m.a, m.b]);
            });
            list.filter(function (q) { return !q.box && q.npin > 2; }).sort(function (a, b) { return a.npin - b.npin; }).forEach(function (q) {
                var R = Math.min(45, 4 + q.npin * 1.3), free = nearP(q.x, q.y, R).filter(function (p) { return !p.used; });
                if (!free.length) return;
                free.forEach(function (p) { p._d = Math.max(Math.abs(p.x - q.x), Math.abs(p.y - q.y)); });
                free.sort(function (a, b) { return a._d - b._d; });
                // IC 는 좌표가 가운데 → 가운데를 두고 맞은편에도 같은 크기 패드가 있는 것만(이웃 칩의 패드가 안 섞인다)
                if (q.npin >= 4) {
                    var sym = free.filter(function (p) { return nearP(2 * q.x - p.x, 2 * q.y - p.y, 0.2).some(function (z) { return !z.used && Math.hypot(z.x + p.x - 2 * q.x, z.y + p.y - 2 * q.y) < 0.15 && Math.abs(z.w - p.w) < 0.08 && Math.abs(z.h - p.h) < 0.08; }); });
                    if (sym.length >= q.npin - 3 && sym.length >= 4) { setBox(q, sym.slice(0, q.npin)); return; }
                }
                // 가장 가까운 패드에서 이어 간다 — 다음 패드는 이미 모은 것과 가장 가까운 것(부품 하나의 패드는 다른 부품보다 서로 가깝다)
                var got = free.slice(0, 1), rest = free.slice(1), dist = rest.map(function (p) { return Math.hypot(p.x - got[0].x, p.y - got[0].y) + p._d * 0.35; });
                while (got.length < q.npin && rest.length) {
                    var bi = 0; for (var i = 1; i < rest.length; i++) if (dist[i] < dist[bi]) bi = i;
                    var n = rest.splice(bi, 1)[0]; dist.splice(bi, 1); got.push(n);
                    for (var j = 0; j < rest.length; j++) dist[j] = Math.min(dist[j], Math.hypot(rest[j].x - n.x, rest[j].y - n.y) + rest[j]._d * 0.35);
                }
                setBox(q, got);
            });
        });
        return parts;
    };

    // ───────── 실크 글자 ─────────
    var segD = function (x, y, a, b) { var dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy, t = L ? ((x - a[0]) * dx + (y - a[1]) * dy) / L : 0; t = Math.max(0, Math.min(1, t)); return Math.hypot(x - a[0] - t * dx, y - a[1] - t * dy); };
    var polyD = function (x, y, lines) { var m = 1e9; for (var i = 0; i < lines.length; i++) for (var j = 1; j < lines[i].length; j++) { var d = segD(x, y, lines[i][j - 1], lines[i][j]); if (d < m) m = d; } return m; };
    var sample = function (lines, step) {
        var out = [];
        lines.forEach(function (l) { for (var j = 1; j < l.length; j++) { var a = l[j - 1], b = l[j], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(L / step)); for (var k = j === 1 ? 0 : 1; k <= n; k++) out.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]); } });
        return out;
    };
    var _tpl = null, tpls = function () {
        if (_tpl) return _tpl;
        _tpl = []; [FONT, FONT2].forEach(function (F) { Object.keys(F).forEach(function (ch) {
            var ls = F[ch].split('|').map(function (s) { return s.split(' ').map(function (q) { var v = q.split(','); return [+v[0] / 20, +v[1] / 20]; }); }), w = 0;
            ls.forEach(function (l) { l.forEach(function (q) { w = Math.max(w, q[0]); }); });
            _tpl.push({ ch: ch, ls: ls, w: w, pts: sample(ls, 0.09), digit: /\d/.test(ch) });
        }); });
        return _tpl;
    };
    // 닿은 선끼리 묶기(글자 후보)
    var comps = function (prims, max, maxPts) {
        var A = [];
        prims.forEach(function (p) { if (p.t !== 'path' || !p.pts || p.pts.length < 2 || p.pts.length > (maxPts || 1e9)) return; var b = boxOf(p.pts, 0); if (b[2] - b[0] <= max && b[3] - b[1] <= max) A.push({ pts: p.pts, w: p.w || 0.1, b: b }); });
        var par = A.map(function (_, i) { return i; }), find = function (i) { while (par[i] !== i) i = par[i] = par[par[i]]; return i; }, G = new Map();
        A.forEach(function (o, i) { for (var x = Math.floor(o.b[0] - 0.05); x <= Math.floor(o.b[2] + 0.05); x++) for (var y = Math.floor(o.b[1] - 0.05); y <= Math.floor(o.b[3] + 0.05); y++) { var k = x + ',' + y, a = G.get(k); if (!a) G.set(k, a = []); a.push(i); } });
        var touch = function (a, b) {
            var tol = Math.min(a.w, b.w) * 0.35, f = function (u, v) { for (var i = 0; i < u.pts.length; i++) if (u.pts[i][0] >= v.b[0] - tol && u.pts[i][0] <= v.b[2] + tol && u.pts[i][1] >= v.b[1] - tol && u.pts[i][1] <= v.b[3] + tol) for (var j = 1; j < v.pts.length; j++) if (segD(u.pts[i][0], u.pts[i][1], v.pts[j - 1], v.pts[j]) <= tol) return true; return false; };
            if (f(a, b) || f(b, a)) return true;
            if (a.pts.length > 12 || b.pts.length > 12) return false;
            var cr = function (p, q, r) { return (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]); };   // X 처럼 가운데서 엇갈리는 선
            for (var i = 1; i < a.pts.length; i++) for (var j = 1; j < b.pts.length; j++) { var p = a.pts[i - 1], q = a.pts[i], u = b.pts[j - 1], v = b.pts[j]; if (cr(p, q, u) * cr(p, q, v) < 0 && cr(u, v, p) * cr(u, v, q) < 0) return true; }
            return false;
        };
        G.forEach(function (a) { for (var i = 0; i < a.length; i++) for (var j = i + 1; j < a.length; j++) { var I = a[i], J = a[j]; if (find(I) === find(J)) continue; var p = A[I].b, q = A[J].b; if (p[0] > q[2] + 0.05 || q[0] > p[2] + 0.05 || p[1] > q[3] + 0.05 || q[1] > p[3] + 0.05) continue; if (touch(A[I], A[J])) par[find(I)] = find(J); } });
        var R = new Map();
        A.forEach(function (o, i) { var r = find(i), c = R.get(r); if (!c) R.set(r, c = { ls: [], b: [1e18, 1e18, -1e18, -1e18], w: o.w }); c.ls.push(o.pts); c.b = [Math.min(c.b[0], o.b[0]), Math.min(c.b[1], o.b[1]), Math.max(c.b[2], o.b[2]), Math.max(c.b[3], o.b[3])]; });
        var out = []; R.forEach(function (c) { out.push(c); });
        return out;
    };
    // 글자 하나를 틀과 맞대기 → { D:[글자,차이], L:[글자,차이] } (숫자 · 영문 따로 — 0/O·1/I 는 자리로 가른다)
    var readGlyph = function (ls, cache) {
        var b = [1e18, 1e18, -1e18, -1e18]; ls.forEach(function (l) { l.forEach(function (q) { b[0] = Math.min(b[0], q[0]); b[1] = Math.min(b[1], q[1]); b[2] = Math.max(b[2], q[0]); b[3] = Math.max(b[3], q[1]); }); });
        var h = b[3] - b[1], w = (b[2] - b[0]) / h;
        var key = ls.map(function (l) { return l.map(function (q) { return Math.round((q[0] - b[0]) / h * 14) + ',' + Math.round((q[1] - b[1]) / h * 14); }).join(' '); }).sort().join('|');
        if (cache[key]) return cache[key];
        var n = ls.map(function (l) { return l.map(function (q) { return [(q[0] - b[0]) / h, (q[1] - b[1]) / h]; }); }), pts = sample(n, 0.09), res = { D: ['', 1], L: ['', 1], w: w };
        // 안 맞는 틀은 앞의 몇 점에서 떨어지게 점 차례를 흩는다(글자 하나 × 틀 36개)
        var mix = function (a) { var o = [], m = Math.max(1, Math.floor(a.length / 6)); for (var s0 = 0; s0 < m; s0++) for (var k = s0; k < a.length; k += m) o.push(a[k]); return o; }; pts = mix(pts);
        if (pts.length <= 400) tpls().forEach(function (t) {
            var sx = t.w > 0.2 ? w / t.w : 1; if (t.w > 0.2 ? (sx < 0.62 || sx > 1.6) : w > 0.32) return;
            if (t.w <= 0.2 && w > 0.02 && t.w > 0.02) sx = w / t.w;
            if (t.w <= 0.02 && w > 0.06) return;
            if (t.w > 0.1 && t.w <= 0.2 && w < 0.02) sx = 0;
            var T = t.ls.map(function (l) { return l.map(function (q) { return [q[0] * sx, q[1]]; }); }), s1 = 0, s2 = 0, mx = 0, i, d, lim = 0.2;
            for (i = 0; i < pts.length; i++) { d = polyD(pts[i][0], pts[i][1], T); s1 += d; if (d > mx) mx = d; if (d > lim) return; }
            for (i = 0; i < t.pts.length; i++) { d = polyD(t.pts[i][0] * sx, t.pts[i][1], n); s2 += d; if (d > mx) mx = d; if (d > lim) return; }
            var e = (s1 / pts.length + s2 / t.pts.length) / 2 + mx * 0.12, slot = t.digit ? res.D : res.L;
            if (e < slot[1]) { slot[0] = t.ch; slot[1] = e; }
        });
        if (res.D[0] === '' && w <= 0.06) res.D = ['1', 0.03];   // 막대 하나뿐인 1
        return (cache[key] = res);
    };
    // 실크 레이어들 → [{ ref, x, y, h, rot, box, err, side }]
    window._pcbSilkRefs = function (layers) {
        var out = [], preRe = new RegExp('^(' + P.prefixes + ')$');
        ['t', 'b'].forEach(function (side) {
            var prims = []; layers.forEach(function (l) { if (l.kind === (side === 't' ? 'tsilk' : 'bsilk')) prims = prims.concat(l.prims); });
            if (!prims.length) return;
            var C = comps(prims, P.h[1], 60).filter(function (c) { return Math.max(c.b[2] - c.b[0], c.b[3] - c.b[1]) >= P.h[0]; }), cache = {}, cand = [];
            var mir = side === 'b' ? -1 : 1;   // 아랫면 글자는 위에서 보면 좌우가 뒤집혀 있다
            [0, 90, 180, 270].forEach(function (rot) {
                var rc = Math.round(Math.cos(rot * Math.PI / 180)), rs = Math.round(Math.sin(rot * Math.PI / 180));
                var tf = function (q) { var x = q[0] * mir, y = q[1]; return [x * rc + y * rs, -x * rs + y * rc]; };
                var L = [];
                C.forEach(function (c, ci) {
                    var a = tf([c.b[0], c.b[1]]), z = tf([c.b[2], c.b[3]]), b = [Math.min(a[0], z[0]), Math.min(a[1], z[1]), Math.max(a[0], z[0]), Math.max(a[1], z[1])], h = b[3] - b[1];
                    if (h < P.h[0] || h > P.h[1] || (b[2] - b[0]) > h * 1.1) return;
                    var g = readGlyph(c.ls.map(function (l) { return l.map(tf); }), cache);
                    if (Math.min(g.D[1], g.L[1]) > P.err) return;
                    L.push({ ci: ci, b: b, h: h, g: g });
                });
                L.sort(function (a, b) { return a.b[0] - b.b[0]; });
                var rows = new Map(); L.forEach(function (o) { var k = Math.round(o.b[1]); [k - 1, k, k + 1].forEach(function (q) { var a = rows.get(q); if (!a) rows.set(q, a = []); a.push(o); }); });
                var next = function (o) {
                    var best = null, a = rows.get(Math.round(o.b[1])) || [];
                    for (var i = 0; i < a.length; i++) { var n = a[i]; if (n === o || n.b[0] <= o.b[0]) continue; var gp = n.b[0] - o.b[2]; if (gp < -0.1 * o.h) continue; if (gp > P.gap * o.h) break; if (Math.abs(n.h - o.h) > P.size * o.h || Math.abs(n.b[1] - o.b[1]) > P.base * o.h) continue; if (!best || n.b[0] < best.b[0]) best = n; }
                    return best;
                };
                var hasPrev = new Set(); L.forEach(function (o) { o.n = next(o); if (o.n) hasPrev.add(o.n); });
                L.forEach(function (o) {
                    if (hasPrev.has(o)) return;
                    var ch = [], q = o, guard = 0; while (q && guard++ < 12) { ch.push(q); q = q.n; }
                    if (ch.length < 2 || ch.length > 8) return;
                    // 앞 k 글자 = 영문, 나머지 = 숫자(끝 한 글자 영문 허용)
                    var best = null;
                    for (var k = 1; k <= Math.min(5, ch.length - 1); k++) [0, 1].forEach(function (tail) {
                        if (tail && ch.length - k < 2) return;
                        var pre = '', num = '', e = 0, ok = true;
                        ch.forEach(function (z, i) { var s = i < k || (tail && i === ch.length - 1) ? z.g.L : z.g.D; if (!s[0] || s[1] > P.err) ok = false; e += s[1]; if (i < k) pre += s[0]; else num += s[0]; });
                        if (!ok || !preRe.test(pre) || num[0] === '0' || num.length > 5) return;   // 0 으로 시작하는 번호는 글자 조각
                        e = e / ch.length + (tail ? 0.012 : 0);
                        if (e <= P.tokenErr && (!best || e < best.err)) best = { ref: pre + num, err: e };
                    });
                    if (!best) return;
                    var B = [1e18, 1e18, -1e18, -1e18], ids = ch.map(function (z) { var b = C[z.ci].b; B[0] = Math.min(B[0], b[0]); B[1] = Math.min(B[1], b[1]); B[2] = Math.max(B[2], b[2]); B[3] = Math.max(B[3], b[3]); return z.ci; });
                    cand.push({ ref: best.ref, err: best.err, n: ch.length, ids: ids, box: B, x: (B[0] + B[2]) / 2, y: (B[1] + B[3]) / 2, h: o.h, rot: rot, side: side });
                });
            });
            // 같은 글자를 두 방향으로 읽었으면(69 ↔ 69) 더 긴 것 → 차이가 작은 것 → 바로 선 것
            cand.sort(function (a, b) { return b.n - a.n || (a.err + (a.rot > 90 ? 0.004 : 0)) - (b.err + (b.rot > 90 ? 0.004 : 0)); });
            var used = {}; cand.forEach(function (c) { if (c.ids.some(function (i) { return used[i]; })) return; c.ids.forEach(function (i) { used[i] = 1; }); delete c.ids; out.push(c); });
        });
        return out;
    };
    // 실크 번호 → 부품 자리. 몸체 = 안에 패드가 있는 실크 외형 + (외형이 없는 칩) 같은 크기 패드 둘. 번호마다 가장 가까운 몸체를 하나씩(안정 짝짓기).
    //   번호가 몸체에서 떨어져 모여 있는 보드가 있어(실측 UGA3.0) 자리는 근사다 — 몸체를 못 정하면 글자 자리(approx:'text').
    window._pcbPartsFromSilk = function (layers) {
        var refs = window._pcbSilkRefs(layers), parts = {}, seen = {};
        refs = refs.filter(function (r) { if (seen[r.ref]) { seen[r.ref].dup = true; return false; } seen[r.ref] = r; return true; });
        if (refs.filter(function (r) { return !P.skipRef.test(r.ref); }).length < P.minRefs) return null;
        ['t', 'b'].forEach(function (side) {
            var T = refs.filter(function (r) { return r.side === side; }); if (!T.length) return;
            var prims = []; layers.forEach(function (l) { if (l.kind === (side === 't' ? 'tsilk' : 'bsilk')) prims = prims.concat(l.prims); });
            var pads = padsOf(layers, side), nearP = grid(pads, 4);
            var inText = grid(T, 4);
            // 실크에 그린 판 테두리 조각(L 자 보드의 끝 36×64) — 큰 네모가 외곽선과 두 변 이상 겹치면 몸체가 아니다
            var ox = [], oy = []; layers.forEach(function (l) { if (l.kind === 'outline') l.prims.forEach(function (p) { (p.pts || []).forEach(function (q) { ox.push(q[0]); oy.push(q[1]); }); }); });
            var on = function (v, a) { return a.some(function (x) { return Math.abs(x - v) < 0.35; }) ? 1 : 0; }, frame = function (o) { return Math.min(o.w, o.h) > 25 && on(o.b[0], ox) + on(o.b[2], ox) + on(o.b[1], oy) + on(o.b[3], oy) >= 2; };
            var B = comps(prims, 70).map(function (c) { return { b: c.b, w: c.b[2] - c.b[0], h: c.b[3] - c.b[1] }; }).filter(function (o) {
                if (Math.max(o.w, o.h) < 0.6 || Math.max(o.w, o.h) > 70 || frame(o)) return false;   // 이어져서 커진 것(실크에 그린 판 외곽선)은 몸체가 아니다
                var x = (o.b[0] + o.b[2]) / 2, y = (o.b[1] + o.b[3]) / 2;
                return !inText(x, y, 4).some(function (t) { return o.b[0] >= t.box[0] - 0.01 && o.b[2] <= t.box[2] + 0.01 && o.b[1] >= t.box[1] - 0.01 && o.b[3] <= t.box[3] + 0.01; });
            });
            B.sort(function (a, b) { return a.w * a.h - b.w * b.h; });
            // 작은 외형(칩)이 안쪽 패드를 먼저 차지하고, 큰 외형(IC·SOT)은 남은 패드를 외형 **밖** 1.8 mm 까지 — PADS 의 IC 외형은 다리 안쪽에 그린다
            B.forEach(function (o) {
                var x = (o.b[0] + o.b[2]) / 2, y = (o.b[1] + o.b[3]) / 2, m = Math.min(0.35, Math.min(o.w, o.h) * 0.3);
                o.pads = nearP(x, y, Math.max(o.w, o.h) / 2 + 1).filter(function (p) { return p.x >= o.b[0] - m && p.x <= o.b[2] + m && p.y >= o.b[1] - m && p.y <= o.b[3] + m; });
                if (o.pads.length === 2 && Math.max(o.w, o.h) < 9) o.pads.forEach(function (p) { p.own = o; });
            });
            B.forEach(function (o) {
                if (Math.min(o.w, o.h) < 1 || Math.max(o.w, o.h) > 45 || (o.pads.length === 2 && o.pads[0].own === o)) return;
                var ex = nearP((o.b[0] + o.b[2]) / 2, (o.b[1] + o.b[3]) / 2, Math.max(o.w, o.h) / 2 + 2).filter(function (p) { return !p.own && o.pads.indexOf(p) < 0 && p.x >= o.b[0] - 1.8 && p.x <= o.b[2] + 1.8 && p.y >= o.b[1] - 1.8 && p.y <= o.b[3] + 1.8; });
                if (ex.length >= 2 && ex.length >= o.pads.length) { o.pads = o.pads.concat(ex); ex.forEach(function (p) { p.own = o; }); }
            });
            B = B.filter(function (o) { return o.pads.length; });
            // 패드가 같은 외형끼리는 하나로(외형 + 안쪽 기호), 다른 외형을 여럿 품은 큰 틀은 뺀다
            var keep = [];
            B.forEach(function (o) {
                var sub = keep.filter(function (k) { return k.b[0] >= o.b[0] - 0.05 && k.b[2] <= o.b[2] + 0.05 && k.b[1] >= o.b[1] - 0.05 && k.b[3] <= o.b[3] + 0.05; });
                if (sub.length) { var n = 0; sub.forEach(function (k) { n += k.pads.length; }); if (sub.length > 2 && n > o.pads.length * 0.6) return; keep = keep.filter(function (k) { return sub.indexOf(k) < 0; }); }
                keep.push(o);
            });
            var taken = {}; keep.forEach(function (o) { o.pads.forEach(function (p) { taken[Math.round(p.x * 100) + ',' + Math.round(p.y * 100)] = 1; }); });
            var freeP = pads.filter(function (p) { return !taken[Math.round(p.x * 100) + ',' + Math.round(p.y * 100)]; });
            var unite = function (ps) { var b = [1e18, 1e18, -1e18, -1e18]; ps.forEach(function (p) { p.pu = 1; b = [Math.min(b[0], p.x - p.w / 2), Math.min(b[1], p.y - p.h / 2), Math.max(b[2], p.x + p.w / 2), Math.max(b[3], p.y + p.h / 2)]; }); keep.push({ b: b, w: b[2] - b[0], h: b[3] - b[1], pads: ps }); };
            // 외형을 안 그린 여러 다리 부품(LED·커넥터) — 납작한 패드가 짧은 쪽으로 같은 간격 3개 이상 늘어선 줄, 마주 보는 같은 줄이 있으면 둘이 한 몸
            var rows = padRows(freeP);
            rows.forEach(function (a) {
                if (a.used) return; var m = null;
                rows.forEach(function (c) { if (c === a || c.used || c.v !== a.v || c.ps.length !== a.ps.length || Math.abs(c.len - a.len) > 0.1 || Math.abs(c.ps[0].w - a.ps[0].w) > 0.06) return; var al = Math.abs(a.v ? c.y - a.y : c.x - a.x), ac = Math.abs(a.v ? c.x - a.x : c.y - a.y); if (al < 0.15 && ac > 0.5 && ac < 14 && (!m || ac < m.d)) m = { d: ac, r: c }; });
                a.used = 1; if (m) m.r.used = 1;
                // 실크 외형이 다리 줄과 나란히 떨어져 있는 커넥터(가장자리 핀 헤더) — 몸체는 외형, 다리는 이 줄
                var ol = null; if (!m) keep.forEach(function (o) { var L = a.v ? o.h : o.w, B = a.v ? o.w : o.h, cx = (o.b[0] + o.b[2]) / 2, cy = (o.b[1] + o.b[3]) / 2, al = Math.abs(a.v ? cy - a.y : cx - a.x), pe = Math.abs(a.v ? cx - a.x : cy - a.y) - B / 2 - (a.v ? a.ps[0].w : a.ps[0].h) / 2; if (o.pads.length <= 2 && !o.row && L > a.len * 0.8 && L < a.len * 1.5 + 3 && al < 0.5 && pe > -0.5 && pe < 4 && (!ol || pe < ol.d)) ol = { d: pe, o: o }; });
                if (ol) { a.ps.forEach(function (p) { p.pu = 1; }); ol.o.pads = ol.o.pads.concat(a.ps); ol.o.row = [a.x, a.y]; return; }
                var small = keep.filter(function (o) { return o.pads.length === 1; }), cand = freeP.concat(small.map(function (o) { return o.pads[0]; }));   // 고정 패드 하나에만 실크 괄호를 그린 커넥터가 있다
                var ex = null; if (!m) cand.forEach(function (p) {   // 표면실장 커넥터의 고정 패드 — 줄 가운데를 두고 양옆에 같은 크기 하나씩
                    var al = a.v ? p.y - a.y : p.x - a.x, pe = a.v ? p.x - a.x : p.y - a.y; if (p.pu || a.ps.indexOf(p) >= 0 || al <= a.len / 2 || al > a.len / 2 + 5 || Math.abs(pe) > 7) return;
                    var q = cand.filter(function (z) { return !z.pu && Math.abs(z.w - p.w) < 0.06 && Math.abs(z.h - p.h) < 0.06 && Math.abs((a.v ? z.y - a.y : z.x - a.x) + al) < 0.1 && Math.abs((a.v ? z.x - a.x : z.y - a.y) - pe) < 0.1; })[0];
                    if (q && p.w * p.h > a.ps[0].w * a.ps[0].h * 1.1 && (!ex || al < ex.d)) ex = { d: al, ps: [p, q] };
                });
                // 방열판이 달린 부품(SOT-223) — 다리 줄 맞은편 가운데에 훨씬 큰 패드 하나
                if (!m && !ex && a.ps.length <= 5) { var tab = null; cand.forEach(function (p) {
                    var al = Math.abs(a.v ? p.y - a.y : p.x - a.x), pe = Math.abs(a.v ? p.x - a.x : p.y - a.y), L = a.v ? p.h : p.w; if (p.pu || a.ps.indexOf(p) >= 0 || al > 0.15 || pe < 3 || pe > 9 || L < (a.v ? a.ps[0].h : a.ps[0].w) * 1.8 || L > a.len * 1.6 + 1) return;
                    if (!tab || pe < tab.d) tab = { d: pe, ps: [p] };
                }); ex = tab; }
                if (ex) keep = keep.filter(function (o) { return !(o.pads.length === 1 && ex.ps.indexOf(o.pads[0]) >= 0); });
                unite(a.ps.concat(m ? m.r.ps : ex ? ex.ps : []));
            });
            // 칩은 패드 사이에 실크 표시를 긋는 보드가 많다 — 세로로 이어 놓은 칩에서 옆 칩 패드와 짝짓지 않게 먼저 본다
            var marks = grid(prims.filter(function (p) { return p.pts && p.pts.length <= 12; }).map(function (p) { var q = boxOf(p.pts, 0); return { x: (q[0] + q[2]) / 2, y: (q[1] + q[3]) / 2, s: Math.max(q[2] - q[0], q[3] - q[1]) }; }).filter(function (q) { return q.s < 3; }), 2);
            var marked = function (z) { var ac = (z.v ? z.a.w : z.a.h) / 2 + 0.35; return marks(z.x, z.y, ac).some(function (q) { var al = Math.abs(z.v ? q.y - z.y : q.x - z.x), pe = Math.abs(z.v ? q.x - z.x : q.y - z.y); return al < z.d * 0.18 && pe < ac; }); };
            chipPairs(freeP.filter(function (p) { return !p.pu; })).map(function (z) { z.k = z.d - (marked(z) ? 2 : 0); return z; }).sort(function (a, b) { return a.k - b.k; }).forEach(function (z) {
                if (z.d > 4.5 || z.a.pu || z.b.pu || z.d > Math.max(z.v ? z.a.h : z.a.w, 0.2) * 3.2 + 0.6) return;
                z.a.pu = z.b.pu = 1;
                var b = [Math.min(z.a.x - z.a.w / 2, z.b.x - z.b.w / 2), Math.min(z.a.y - z.a.h / 2, z.b.y - z.b.h / 2), Math.max(z.a.x + z.a.w / 2, z.b.x + z.b.w / 2), Math.max(z.a.y + z.a.h / 2, z.b.y + z.b.h / 2)];
                keep.push({ b: b, w: b[2] - b[0], h: b[3] - b[1], pads: [z.a, z.b] });
            });
            keep.forEach(function (o, i) { o.i = i; });
            var E = [];
            T.forEach(function (t) {
                var pre = t.ref.replace(/\d.*$/, ''), chip = /^(R|C|L|FB|BP|BD|F|RS|RT|EC|BC|TC)$/.test(pre), ic = /^(U|IC|J|CN|CON|RA|RN|AR|CA)$/.test(pre);
                keep.forEach(function (o) {
                    var dx = Math.max(0, o.b[0] - t.box[2], t.box[0] - o.b[2]), dy = Math.max(0, o.b[1] - t.box[3], t.box[1] - o.b[3]); if (dx > P.bodyDist || dy > P.bodyDist) return;
                    var d = Math.hypot(dx, dy); if (d > P.bodyDist) return;
                    var n = o.pads.length, pen = (chip && n !== 2 ? 2 : 0) + (ic && n < 3 ? 2 : 0);
                    // 글자 가운데와 몸체 가운데가 나란할수록 제 것
                    var off = Math.min(Math.abs(t.x - (o.b[0] + o.b[2]) / 2) / Math.max(o.w, 0.5), Math.abs(t.y - (o.b[1] + o.b[3]) / 2) / Math.max(o.h, 0.5));
                    E.push({ t: t, o: o, c: d + pen + Math.min(off, 2) * 0.5 });
                });
            });
            var pair = function () { T.forEach(function (t) { t.body = null; }); keep.forEach(function (o) { o.ref = ''; }); E.sort(function (a, b) { return a.c - b.c; }); E.forEach(function (e) { if (!e.t.body && !e.o.ref) { e.t.body = e.o; e.o.ref = e.t.ref; e.t.cost = e.c; } }); };
            pair();
            // 같은 종류(LED1~15)는 다리 수가 같다 — 열에 일곱이 같으면 다른 다리 수의 몸체를 멀리하고 다시 짝짓는다
            var cnt = {}, mode = {}; T.forEach(function (t) { if (!t.body) return; var k = t.ref.replace(/\d.*$/, ''), c = cnt[k] = cnt[k] || { n: 0 }; c.n++; c[t.body.pads.length] = (c[t.body.pads.length] || 0) + 1; });
            Object.keys(cnt).forEach(function (k) { Object.keys(cnt[k]).forEach(function (n) { if (n !== 'n' && cnt[k].n >= 4 && cnt[k][n] >= cnt[k].n * 0.7 && cnt[k][n] < cnt[k].n) mode[k] = +n; }); });
            if (Object.keys(mode).length) { E.forEach(function (e) { var n = mode[e.t.ref.replace(/\d.*$/, '')]; if (n && e.o.pads.length !== n) e.c += 2; }); pair(); }
            T.forEach(function (t) {
                var o = t.body, q = { ref: t.ref, ori: 0, side: side === 't' ? 'top' : 'bottom', foot: '', val: '', pins: {}, npin: 0, label: t.box };
                if (o) { q.x = (o.b[0] + o.b[2]) / 2; q.y = (o.b[1] + o.b[3]) / 2; q.box = o.b; q.npin = o.pads.length; q.pads = o.pads.length; q.padList = o.pads.map(function (p) { return [p.x, p.y, p.w, p.h]; }); q.approx = 'body'; q.cost = t.cost; if (o.row) q.pinC = o.row; }
                else { q.x = t.x; q.y = t.y; q.approx = 'text'; }
                parts[t.ref] = q;
            });
        });
        return { parts: parts, n: Object.keys(parts).length, src: 'silk' };
    };
    // 거버 묶음에 부품을 붙인다 — js/115 가 부른다. sheets = 엑셀 좌표 후보 [{name, parts}]. 반환 { parts, src, note, layers:[…] } · 없으면 null
    // ───────── ODB++ 부품 파일(steps/…/layers/comp_+_top/components) ─────────
    //   Altium 이 거버와 같은 zip 에 넣는 일이 많다 — 부품 자리·회전각·핀마다 자리와 넷이 정확히 적혀 있다(실크로 짐작할 필요가 없다).
    //   CMP <모양> x y 회전 거울 번호 값 ;속성  ·  TOP <핀> x y 회전 거울 <넷> <..> 핀이름.  회전은 **시계 방향**이라 뒤집는다.
    window._pcbIsOdb = function (text) { return /^CMP \d+ [-\d.]+ [-\d.]+ [-\d.]+ [NM] \S+/m.test(String(text || '').slice(0, 20000)) && /^TOP \d+ [-\d.]+ [-\d.]+/m.test(text); };
    window._pcbParseOdb = function (text, path) {
        var k = /^\s*UNITS\s*=\s*MM/im.test(text) ? 1 : 25.4, parts = {}, cur = null, side = /bot/i.test(String(path || '')) ? 'bottom' : /top/i.test(String(path || '')) ? 'top' : '';
        String(text).split(/\r?\n/).forEach(function (l) {
            var f = l.split(/\s+/);
            if (f[0] === 'CMP') cur = parts[f[6]] = { ref: f[6], x: +f[2] * k, y: +f[3] * k, ori: (360 - (+f[4] || 0)) % 360, side: side, foot: '', val: (f[7] || '').replace(/^;.*/, ''), pins: {}, toes: [], npin: 0 };
            else if (f[0] === 'TOP' && cur) { cur.toes.push([+f[2] * k, +f[3] * k]); cur.npin++; }
        });
        return Object.keys(parts).length ? { parts: parts, n: Object.keys(parts).length, side: side } : null;
    };
    // 핀 자리마다 거버의 패드 — 면을 모르면 패드가 더 많이 맞는 면
    var odbPads = function (layers, list) {
        var P2 = { top: grid(padsOf(layers, 't'), 2), bottom: grid(padsOf(layers, 'b'), 2) }, all = {}, hit = 0, toes = 0;
        var at = function (sd, t) { var b = null; P2[sd](t[0], t[1], 0.5).forEach(function (p) { var d = Math.hypot(p.x - t[0], p.y - t[1]); if (d < 0.4 && (!b || d < b.d)) b = { d: d, p: p }; }); return b && b.p; };
        list.forEach(function (o) {
            var rs = Object.keys(o.parts), n = { top: 0, bottom: 0 }; if (!o.side) { rs.forEach(function (r) { o.parts[r].toes.forEach(function (t) { ['top', 'bottom'].forEach(function (s) { if (at(s, t)) n[s]++; }); }); }); o.side = n.bottom > n.top ? 'bottom' : 'top'; }
            rs.forEach(function (r) {
                var q = o.parts[r], ps = []; q.side = o.side; q.toes.forEach(function (t) { toes++; var p = at(q.side, t); if (p) { hit++; if (ps.indexOf(p) < 0) ps.push(p); } }); delete q.toes;
                if (ps.length) { var b = [1e18, 1e18, -1e18, -1e18]; ps.forEach(function (p) { b = [Math.min(b[0], p.x - p.w / 2), Math.min(b[1], p.y - p.h / 2), Math.max(b[2], p.x + p.w / 2), Math.max(b[3], p.y + p.h / 2)]; }); q.box = b; q.pads = ps.length; q.padList = ps.map(function (p) { return [p.x, p.y, p.w, p.h]; }); }
                all[r] = q;
            });
        });
        return toes && hit >= toes * 0.6 ? { parts: all, hit: hit, n: toes } : null;   // 다른 보드·다른 원점이면 쓰지 않는다
    };
    window._pcbGerberParts = function (layers, sheets, odb) {
        var got = null, note = '';
        if (odb && odb.length) { var od = odbPads(layers, odb); if (od) got = { parts: od.parts, src: 'odb', hit: od.hit, n: od.n, file: 'ODB++' }; else note = _t('ODB++ 부품 좌표가 이 거버와 안 맞아 쓰지 않음', 'ODB++ placement does not fit'); }
        if (!got) (sheets || []).sort(function (a, b) { return b.n - a.n; }).some(function (x) {
            var al = window._pcbAlignParts(x.parts, layers);
            if (!al.ok) { note = _t('좌표 엑셀이 이 거버와 안 맞아 쓰지 않음(', 'Placement sheet does not fit (') + al.hit + '/' + al.n + ')'; return false; }
            window._pcbClaimPads(x.parts, layers);
            got = { parts: x.parts, src: 'xls', hit: al.hit, n: al.n, file: x.name }; return true;
        });
        var off = false; try { off = localStorage.getItem('gantt_pcb_silk_off') === '1'; } catch (e) { /* 켠 채 */ }
        if (!got && !off) { var s = window._pcbPartsFromSilk(layers); if (s) got = { parts: s.parts, src: 'silk', near: Object.keys(s.parts).filter(function (r) { return s.parts[r].approx === 'text'; }).length }; }
        if (!got) return note ? { note: note } : null;
        got.note = note; got.layers = [];
        ['top', 'bottom'].forEach(function (sd) {
            var L = { name: (got.src !== 'silk' ? _t('부품(좌표 파일) ', 'Parts (placement) ') : _t('부품(실크에서 읽음) ', 'Parts (from silk) ')) + (sd === 'top' ? _t('윗면', 'top') : _t('아랫면', 'bottom')), color: sd === 'top' ? '#ffd43b' : '#74c0fc', op: 0.95, prims: [], bbox: null, z: 11, off: sd === 'bottom', side: sd === 'top' ? 't' : 'b' };
            var mn = [1e18, 1e18, -1e18, -1e18], ex = function (b) { mn = [Math.min(mn[0], b[0]), Math.min(mn[1], b[1]), Math.max(mn[2], b[2]), Math.max(mn[3], b[3])]; };
            Object.keys(got.parts).forEach(function (r) {
                var q = got.parts[r]; if (q.side !== sd) return;
                var b = q.box || q.label;
                if (b) {
                    var ring = [[b[0], b[1]], [b[2], b[1]], [b[2], b[3]], [b[0], b[3]], [b[0], b[1]]];
                    L.prims.push({ t: 'path', pts: ring, w: 0.08, ref: r, label: !q.box });
                    L.prims.push({ t: 'fill', pts: ring, ref: r, hidden: true });   // 안쪽을 눌러도 그 부품 — 그리지는 않는다
                    ex(b);
                }
                if (got.src !== 'silk') { L.prims.push({ t: 'mark', x: q.x, y: q.y, txt: q.box && Math.max(b[2] - b[0], b[3] - b[1]) < 1.2 ? '' : r, ref: r }); ex([q.x, q.y, q.x, q.y]); }
            });
            if (L.prims.length) { L.bbox = mn; got.layers.push(L); }
        });
        return got;
    };
    window._pcbStrokeComps = comps;
    window._pcbPadsOf = padsOf; window._pcbChipPairs = chipPairs;
})();
