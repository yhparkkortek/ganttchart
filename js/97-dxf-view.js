// =========================================================
// 📐 DXF 2D 도면 → SVG (2026-12-07 사용자 요청 "부품배치에 2D 파일도 가져와서 보기")
//   · 외부 라이브러리 없이 DXF(글자 형식) 그룹코드를 직접 읽는다 — 번들러가 없는 앱이라 가볍게, 결과를 검증할 수 있게.
//   · 그리는 것: LINE · LWPOLYLINE · POLYLINE/VERTEX · CIRCLE · ARC · ELLIPSE · SPLINE(조정점 근사) · POINT · SOLID ·
//     TEXT · MTEXT · INSERT(블록, 위치·배율·회전, 중첩 6단계까지). 모르는 엔티티는 세어서 `skipped` 로 알린다(조용히 버리지 않음).
//   · 이진 DXF·DWG 는 못 읽는다 — DWG 는 CAD 에서 DXF/PDF 로 내보내야 한다(js/94 가 안내).
//   · 결과 SVG 는 Y 를 뒤집어(도면 좌표는 위가 +) 흰 바탕·검은 선으로. js/94 는 이걸 그림처럼 보여 주고 그 위에 핀을 찍는다.
// =========================================================
(function () {
    'use strict';
    var P = window.DXF_VIEW_POLICY = window.DXF_VIEW_POLICY || {
        maxPx: 2400,          // SVG 긴 변(px) — 핀 좌표는 비율이라 크기는 보기 품질만 정한다
        margin: 0.02,         // 바깥 여백(도면 크기 비율)
        stroke: 1.2,          // 선 굵기(그림 px) — 그림을 키우면 같이 굵어진다(그림 저장용)
        strokeScreen: 0.8,    // 화면에서 선 굵기(화면 px) — 확대해도 그대로(js/94 cadBlobApply 가 non-scaling-stroke 로)
        maxDepth: 6,          // 블록 안 블록 최대 깊이
        arcSeg: 48,           // 원호 한 바퀴를 몇 조각으로(타원·회전 블록용)
        snapMax: 400000,      // 📏 치수 재기 스냅 점(선 꼭짓점) 최대 개수 — 넘으면 앞에서부터만
        circleMax: 50000,     // 📏 반지름 재기용 원·호 최대 개수
        closedMax: 20000,     // 📏 면적 재기용 닫힌 도형 최대 개수
        closedPtsMax: 5000    //    도형 하나의 꼭짓점이 이보다 많으면 면적 고르기에서 뺀다
    };
    // $INSUNITS → 단위 이름(모르면 '' — 숫자만 보여 준다)
    var UNITS = { 1: 'in', 2: 'ft', 4: 'mm', 5: 'cm', 6: 'm', 8: 'µin', 9: 'mil', 10: 'yd', 13: 'µm', 14: 'dm'
    };
    var ACI = { 1: '#e03131', 2: '#e0a800', 3: '#2b8a3e', 4: '#0c8599', 5: '#1c56c9', 6: '#ae3ec9' };   // 흰 바탕에서 7(흰/검)은 검정

    var parsePairs = function (text) {
        var lines = String(text || '').split(/\r\n|\r|\n/), out = [];
        for (var i = 0; i + 1 < lines.length; i += 2) {
            var c = parseInt(lines[i], 10);
            if (isNaN(c)) { i -= 1; continue; }   // 어긋난 줄 하나는 건너뛰고 다시 맞춘다
            out.push([c, lines[i + 1]]);
        }
        return out;
    };
    // 엔티티 목록으로 묶기 — 0 코드가 나올 때마다 새 레코드
    var records = function (pairs, from, to) {
        var recs = [], cur = null;
        for (var i = from; i < to; i++) {
            var p = pairs[i];
            if (p[0] === 0) { cur = { type: String(p[1]).trim(), g: [] }; recs.push(cur); }
            else if (cur) cur.g.push(p);
        }
        return recs;
    };
    var num = function (v) { var n = parseFloat(v); return isFinite(n) ? n : 0; };
    var get = function (r, c, d) { for (var i = 0; i < r.g.length; i++) if (r.g[i][0] === c) return r.g[i][1]; return d; };
    var all = function (r, c) { var o = []; r.g.forEach(function (p) { if (p[0] === c) o.push(p[1]); }); return o; };

    // 🔩 [2026-12-15 사용자 요청 "부품 로케이션 정보가 있는데 매칭이 불가능한가"] DXF·DWG 에서 부품 번호(R103·U302…)와 자리를 읽는다.
    //    PADS 가 내보낸 DXF 는 부품 하나 = 블록(INSERT) 하나, 그 안의 PART_NAME_* 글자가 번호다. 이름 규칙이 다른 CAD 는 글자 모양으로(R·C 가 같이, 대부분 번호, 겹침 없음).
    window.DXF_PART_POLICY = window.DXF_PART_POLICY || {
        ref: /^[A-Z]{1,6}\d{1,4}[A-Z]?$/,                       // 부품 번호 모양
        nameLayer: /PART_?NAME|REF_?DES|DESIGNATOR/i,          // 번호 레이어 이름
        notLayer: /SYM_|TYPE|VALUE/i,                          // 번호처럼 보이지만 종류·심볼 이름인 레이어(R1005 …)
        typeLayer: /PART_?TYPE/i,
        minN: 10, share: 0.7                                   // 이름으로 못 찾을 때 — 이만큼 많고, 이 비율이 번호여야
    };
    var findParts = function (texts, polys, layers) {
        var D = window.DXF_PART_POLICY, pick = {}, byName = false;
        layers.forEach(function (L, i) { if (D.nameLayer.test(L.name) && !D.notLayer.test(L.name)) { pick[i] = 1; } });
        byName = texts.some(function (t) { return pick[t.l] && D.ref.test(t.t); });
        if (!byName) {
            pick = {};
            layers.forEach(function (L, i) {
                if (D.notLayer.test(L.name)) return;
                var tl = texts.filter(function (t) { return t.l === i; }), u = {}, R = 0, C = 0;
                tl.forEach(function (t) { if (D.ref.test(t.t)) { u[t.t] = 1; if (/^R\d/.test(t.t)) R = 1; if (/^C\d/.test(t.t)) C = 1; } });
                var n = Object.keys(u).length;
                if (R && C && n >= D.minN && n >= tl.length * D.share) pick[i] = 1;
            });
        }
        var parts = {}, owner = {}, n = 0;
        texts.forEach(function (t) {
            if (!pick[t.l] || !D.ref.test(t.t) || parts[t.t]) return;
            parts[t.t] = { x: t.x, y: t.y, type: '', side: /BOT/i.test(layers[t.l].name) ? 'bottom' : 'top', bb: null }; n++;
            if (t.i) { if (!owner[t.i]) owner[t.i] = t.t; else owner[t.i] = '*'; }   // 한 블록에 번호가 둘 = 부품 블록이 아니라 도면 전체 블록
            t.r = t.t;
        });
        if (!n) return null;
        polys.forEach(function (o) {
            var r = o.i && owner[o.i]; if (!r || r === '*') return;
            o.r = r;
            var p = parts[r], b = p.bb || (p.bb = [1e18, 1e18, -1e18, -1e18]);
            o.p.forEach(function (q) { if (q[0] < b[0]) b[0] = q[0]; if (q[1] < b[1]) b[1] = q[1]; if (q[0] > b[2]) b[2] = q[0]; if (q[1] > b[3]) b[3] = q[1]; });
        });
        texts.forEach(function (t) { var r = t.i && owner[t.i]; if (r && r !== '*' && D.typeLayer.test(layers[t.l].name) && !D.nameLayer.test(layers[t.l].name)) parts[r].type = t.t; });
        Object.keys(parts).forEach(function (r) { var p = parts[r]; if (p.bb) { p.x = (p.bb[0] + p.bb[2]) / 2; p.y = (p.bb[1] + p.bb[3]) / 2; } });
        return { parts: parts, fromDxf: true, pick: function (x, y, tol) {   // 누른 자리 = 감싸는 가장 작은 부품, 없으면 가까운 번호 글자
            var best = '', ba = 1e300;
            Object.keys(parts).forEach(function (r) {
                var p = parts[r], b = p.bb || [p.x, p.y, p.x, p.y], a = (b[2] - b[0] + tol) * (b[3] - b[1] + tol);
                if (x >= b[0] - tol && x <= b[2] + tol && y >= b[1] - tol && y <= b[3] + tol && a < ba) { ba = a; best = r; }
            });
            return best ? { ref: best, net: '', pin: '' } : null;
        } };
    };
    window._dxfToSvg = function (text) {
        var pairs = parsePairs(text);
        if (!pairs.length || /^AutoCAD Binary DXF/.test(String(text).slice(0, 22))) throw new Error('이진 DXF 는 읽을 수 없습니다 — CAD 에서 글자(ASCII) DXF 로 저장하세요');
        // 구역 찾기
        var secs = {}, i, name = '';
        for (i = 0; i < pairs.length; i++) {
            if (pairs[i][0] === 0 && String(pairs[i][1]).trim() === 'SECTION' && pairs[i + 1] && pairs[i + 1][0] === 2) { name = String(pairs[i + 1][1]).trim(); secs[name] = { from: i + 2 }; }
            else if (pairs[i][0] === 0 && String(pairs[i][1]).trim() === 'ENDSEC' && name) { secs[name].to = i; name = ''; }
        }
        var ent = secs.ENTITIES ? records(pairs, secs.ENTITIES.from, secs.ENTITIES.to || pairs.length) : records(pairs, 0, pairs.length);
        // 블록
        var blocks = {};
        if (secs.BLOCKS) {
            var br = records(pairs, secs.BLOCKS.from, secs.BLOCKS.to || pairs.length), cb = null;
            br.forEach(function (r) {
                if (r.type === 'BLOCK') { cb = { name: String(get(r, 2, '')).trim(), bx: num(get(r, 10, 0)), by: num(get(r, 20, 0)), ents: [] }; blocks[cb.name] = cb; }
                else if (r.type === 'ENDBLK') cb = null;
                else if (cb) cb.ents.push(r);
            });
        }
        // 선 모으기 — 모든 좌표는 변환을 거친 뒤 도면 좌표로 모은다
        var polys = [], texts = [], circles = [], skipped = {}, minX = 1e18, minY = 1e18, maxX = -1e18, maxY = -1e18;
        var ext = function (x, y) { if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y; };
        // 🗂 레이어 표(TABLES ▸ LAYER) — 색(62, 음수 = 꺼짐)·얼림(70 &1). 엔티티 색이 BYLAYER(256·없음)면 레이어 색
        var LT = {};
        if (secs.TABLES) records(pairs, secs.TABLES.from, secs.TABLES.to || pairs.length).forEach(function (r) {
            if (r.type !== 'LAYER') return;
            var nm = String(get(r, 2, '')).trim(); if (!nm) return;
            var c62 = parseInt(get(r, 62, '7'), 10) || 7;
            LT[nm] = { c: Math.abs(c62), off: c62 < 0 || (parseInt(get(r, 70, '0'), 10) & 1) === 1 };
        });
        var LI = {}, layers = [];   // 이름 → 번호(그린 순서), [{ name, n, color, off }]
        var layerIdx = function (nm) {
            if (LI[nm] == null) { LI[nm] = layers.length; layers.push({ name: nm, n: 0, color: LT[nm] ? (ACI[LT[nm].c] || '#222') : '#222', off: !!(LT[nm] && LT[nm].off) }); }
            return LI[nm];
        };
        var colorOf = function (r, inh, ln) {
            var c = parseInt(get(r, 62, ''), 10);
            if (c === 0) return inh || '#222';                                    // BYBLOCK
            if (!c || c === 256) return (LT[ln] ? ACI[LT[ln].c] : '') || inh || '#222';   // BYLAYER
            return ACI[Math.abs(c)] || '#222';
        };
        var curIns = 0, insN = 0;   // 맨 바깥 INSERT 번호 — 부품 하나 = 블록 하나(부품 번호 ↔ 그 부품의 선)
        var walk = function (list, T, depth, inh, inhL) {
            list.forEach(function (r) {
                var ln = String(get(r, 8, '0')).trim() || '0';
                if (ln === '0' && inhL) ln = inhL;   // 블록 안 0 레이어 = 넣은(INSERT) 레이어를 따른다
                var col = colorOf(r, inh, ln), li = layerIdx(ln), pts, k;
                var push = function (arr, closed) { if (arr.length < 2) return; var o = arr.map(function (q) { return T(q[0], q[1]); }); o.forEach(function (q) { ext(q[0], q[1]); }); polys.push({ p: o, c: closed, col: col, l: li, i: depth ? curIns : 0 }); layers[li].n++; };
                var arc = function (cx, cy, rr, a0, a1, rx2, rot) {   // a0~a1 도(반시계), rx2 = 단축 비율(타원), rot = 장축 각도(라디안)
                    if (a1 < a0) a1 += 360;
                    var n = Math.max(6, Math.ceil(P.arcSeg * (a1 - a0) / 360)), o = [];
                    for (var s = 0; s <= n; s++) {
                        var t = (a0 + (a1 - a0) * s / n) * Math.PI / 180, ex = rr * Math.cos(t), ey = rr * (rx2 == null ? 1 : rx2) * Math.sin(t);
                        var cr = Math.cos(rot || 0), sr = Math.sin(rot || 0);
                        o.push([cx + ex * cr - ey * sr, cy + ex * sr + ey * cr]);
                    }
                    return o;
                };
                switch (r.type) {
                    case 'LINE': push([[num(get(r, 10)), num(get(r, 20))], [num(get(r, 11)), num(get(r, 21))]]); break;
                    case 'LWPOLYLINE': {
                        var xs = all(r, 10), ys = all(r, 20);
                        pts = xs.map(function (x, j) { return [num(x), num(ys[j])]; });
                        push(pts, (parseInt(get(r, 70, '0'), 10) & 1) === 1); break;
                    }
                    case 'CIRCLE': case 'ARC': {
                        var ccx = num(get(r, 10)), ccy = num(get(r, 20)), cr = num(get(r, 40));
                        if (r.type === 'CIRCLE') push(arc(ccx, ccy, cr, 0, 360), true); else push(arc(ccx, ccy, cr, num(get(r, 50)), num(get(r, 51))));
                        // 📏 반지름·지름 재기용 — 블록 배율이 가로·세로 같을 때만(다르면 타원이라 반지름이 하나가 아니다)
                        var c0 = T(ccx, ccy), c1 = T(ccx + cr, ccy), c2 = T(ccx, ccy + cr);
                        var r1 = Math.hypot(c1[0] - c0[0], c1[1] - c0[1]), r2 = Math.hypot(c2[0] - c0[0], c2[1] - c0[1]);
                        if (cr > 0 && Math.abs(r1 - r2) <= 1e-9 * Math.max(1, r1) && circles.length < P.circleMax) circles.push({ x: c0[0], y: c0[1], r: r1, arc: r.type === 'ARC', l: li });
                        break;
                    }
                    case 'ELLIPSE': {
                        var mx = num(get(r, 11)), my = num(get(r, 21)), ra = Math.sqrt(mx * mx + my * my);
                        var t0 = num(get(r, 41, 0)) * 180 / Math.PI, t1 = num(get(r, 42, 2 * Math.PI)) * 180 / Math.PI;
                        push(arc(num(get(r, 10)), num(get(r, 20)), ra, t0, t1, num(get(r, 40, 1)), Math.atan2(my, mx))); break;
                    }
                    case 'SPLINE': {   // 맞춤점이 있으면 그것, 없으면 조정점을 이어 근사
                        var fx = all(r, 11), fy = all(r, 21), cx2 = all(r, 10), cy2 = all(r, 20);
                        pts = (fx.length > 1 ? fx.map(function (x, j) { return [num(x), num(fy[j])]; }) : cx2.map(function (x, j) { return [num(x), num(cy2[j])]; }));
                        push(pts); break;
                    }
                    case 'POLYLINE': r._poly = { pts: [], closed: (parseInt(get(r, 70, '0'), 10) & 1) === 1, col: col }; walk._open = r._poly; break;
                    case 'VERTEX': if (walk._open) walk._open.pts.push([num(get(r, 10)), num(get(r, 20))]); break;
                    case 'SEQEND': if (walk._open) { var op = walk._open; walk._open = null; push(op.pts, op.closed); } break;
                    case 'POINT': { var px = num(get(r, 10)), py = num(get(r, 20)); push([[px, py], [px + 1e-6, py]]); break; }
                    case 'SOLID': case '3DFACE': {
                        var q4 = [[num(get(r, 10)), num(get(r, 20))], [num(get(r, 11)), num(get(r, 21))], [num(get(r, 13, get(r, 12))), num(get(r, 23, get(r, 22)))], [num(get(r, 12)), num(get(r, 22))]];
                        push(q4, true); break;
                    }
                    case 'TEXT': case 'MTEXT': case 'ATTRIB': {
                        var tx = String(get(r, 1, '') + all(r, 3).join('')).replace(/\\P/g, ' ').replace(/\\[A-Za-z][^;]*;/g, '').replace(/[{}]/g, '').trim();
                        if (!tx) break;
                        var tp = T(num(get(r, 10)), num(get(r, 20))), tq = T(num(get(r, 10)) + num(get(r, 40, 1)), num(get(r, 20)));
                        ext(tp[0], tp[1]);
                        texts.push({ x: tp[0], y: tp[1], h: Math.max(1e-9, Math.hypot(tq[0] - tp[0], tq[1] - tp[1])), t: tx, col: col, l: li, i: depth || r.type === 'ATTRIB' ? curIns : 0 }); layers[li].n++;
                        break;
                    }
                    case 'INSERT': {
                        var b = blocks[String(get(r, 2, '')).trim()];
                        if (!b || depth >= P.maxDepth) { skipped.INSERT = (skipped.INSERT || 0) + 1; break; }
                        var ix = num(get(r, 10)), iy = num(get(r, 20)), sx = num(get(r, 41, 1)) || 1, sy = num(get(r, 42, 1)) || 1, ang = num(get(r, 50, 0)) * Math.PI / 180;
                        var ca = Math.cos(ang), sa = Math.sin(ang);
                        var T2 = function (x, y) { var lx = (x - b.bx) * sx, ly = (y - b.by) * sy; return T(ix + lx * ca - ly * sa, iy + lx * sa + ly * ca); };
                        if (!depth) curIns = ++insN;
                        walk(b.ents, T2, depth + 1, col === '#222' ? inh : col, ln);
                        break;
                    }
                    case 'LEADER': {   // 지시선 — 꼭짓점(10/20)을 잇는다(화살촉은 생략)
                        var lx2 = all(r, 10), ly2 = all(r, 20);
                        push(lx2.map(function (x, j) { return [num(x), num(ly2[j])]; })); break;
                    }
                    case 'ATTDEF': case 'VIEWPORT': break;   // 블록 속성 정의·배치 뷰포트 틀 — 원래 화면에 안 그리는 것(생략으로 세지 않음)
                    case 'HATCH': case 'DIMENSION': case 'MLEADER': case 'IMAGE': case 'WIPEOUT': case 'OLE2FRAME':
                    default:
                        skipped[r.type] = (skipped[r.type] || 0) + 1;
                }
            });
        };
        walk(ent, function (x, y) { return [x, y]; }, 0, '', '');
        // DIMENSION 은 보통 익명 블록(*D…)으로 그려져 있다 — 블록을 그려 준다
        ent.forEach(function (r) {
            if (r.type !== 'DIMENSION') return;
            var b = blocks[String(get(r, 2, '')).trim()];
            if (b) { walk(b.ents, function (x, y) { return [x, y]; }, 1, '', String(get(r, 8, '0')).trim()); skipped.DIMENSION--; if (!skipped.DIMENSION) delete skipped.DIMENSION; }
        });
        if (!polys.length && !texts.length) throw new Error('그릴 선이 없습니다(모르는 엔티티: ' + Object.keys(skipped).join(', ') + ')');
        var w = maxX - minX, h = maxY - minY, sz = Math.max(w, h) || 1, mg = sz * P.margin;
        minX -= mg; minY -= mg; w += mg * 2; h += mg * 2;
        var sc = P.maxPx / Math.max(w, h), W = Math.max(1, Math.round(w * sc)), H = Math.max(1, Math.round(h * sc));
        var X = function (x) { return ((x - minX) * sc).toFixed(2); }, Y = function (y) { return ((minY + h - y) * sc).toFixed(2); };   // 0.1 이면 크게 확대한 작은 패드가 뭉개진다
        var esc = function (s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); };
        var pinfo = null; try { pinfo = findParts(texts, polys, layers); } catch (e) { pinfo = null; }   // 부품을 못 찾아도 그림은 그대로
        var dr = function (o) { return o.r ? ' data-r="' + esc(o.r) + '"' : ''; };
        // 레이어마다 묶음(<g data-l="번호">) — js/94 가 <style> 한 줄로 켜고 끈다(다시 그리지 않음)
        var byL = layers.map(function () { return ''; }), tbL = layers.map(function () { return ''; });
        polys.forEach(function (o) {
            var d = o.p.map(function (q, j) { return (j ? 'L' : 'M') + X(q[0]) + ' ' + Y(q[1]); }).join('') + (o.c ? 'Z' : '');
            byL[o.l] += '<path d="' + d + '" stroke="' + o.col + '"' + dr(o) + '/>';
        });
        texts.forEach(function (t) { tbL[t.l] += '<text x="' + X(t.x) + '" y="' + Y(t.y) + '" font-size="' + (t.h * sc).toFixed(2) + '" fill="' + t.col + '"' + dr(t) + '>' + esc(t.t) + '</text>'; });
        var body = byL.map(function (b0, li) { return b0 ? '<g data-l="' + li + '">' + b0 + '</g>' : ''; }).join('');
        var tb = tbL.map(function (b0, li) { return b0 ? '<g data-l="' + li + '">' + b0 + '</g>' : ''; }).join('');
        var svg = '<svg xmlns="http://www.w3.org/2000/svg" width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '">'
            + '<style>/*LAYER-OFF*/</style><rect width="100%" height="100%" fill="#fff"/>'
            + '<g fill="none" stroke-width="' + P.stroke + '" stroke-linecap="round" stroke-linejoin="round">' + body + '</g>'
            + '<g font-family="Arial, sans-serif">' + tb + '</g></svg>';
        // 📏 치수 재기용 — 그림 비율(0~1) ↔ 도면 좌표 변환값 + 스냅할 꼭짓점(도면 좌표, [x0,y0,x1,y1,…])
        var units = '';
        if (secs.HEADER) for (i = secs.HEADER.from; i < (secs.HEADER.to || pairs.length) - 1; i++) {
            if (pairs[i][0] === 9 && String(pairs[i][1]).trim() === '$INSUNITS') { units = UNITS[parseInt(pairs[i + 1][1], 10)] || ''; break; }
        }
        // 📏 면적 재기용 닫힌 도형(닫힌 폴리선·원·SOLID, 또는 첫 점 = 끝 점) — [x0,y0,x1,y1,…]
        var closedOf = function () {
            var out = [];
            for (var ci = 0; ci < polys.length && out.length < P.closedMax; ci++) {
                var o = polys[ci], q = o.p, n = q.length;
                if (n < 3 || n > P.closedPtsMax) continue;
                var shut = o.c || (q[0][0] === q[n - 1][0] && q[0][1] === q[n - 1][1]);
                if (!shut) continue;
                var fa = new Float64Array(n * 2);
                for (var cj = 0; cj < n; cj++) { fa[cj * 2] = q[cj][0]; fa[cj * 2 + 1] = q[cj][1]; }
                fa.l = o.l; out.push(fa);
            }
            return out;
        };
        var cnt = 0; polys.forEach(function (o) { cnt += o.p.length; });
        var snap = new Float64Array(Math.min(cnt, P.snapMax) * 2), snapL = new Uint16Array(snap.length / 2), si = 0;
        for (var pi = 0; pi < polys.length && si < snap.length; pi++) {
            var pp = polys[pi].p;
            for (var qi = 0; qi < pp.length && si < snap.length; qi++) { snapL[si / 2] = polys[pi].l; snap[si++] = pp[qi][0]; snap[si++] = pp[qi][1]; }
        }
        return { svg: svg, n: polys.length + texts.length, skipped: skipped, w: W, h: H,
            geo: { minX: minX, minY: minY, w: w, h: h, units: units }, snap: snap, snapL: snapL, circles: circles, closed: closedOf(), layers: layers, pcb: pinfo,
            texts: texts.map(function (t) { return { t: t.t, x: t.x, y: t.y, h: t.h, l: t.l }; }) };   // 🔍 문자 찾기용(도면 좌표, 글자 아래 왼쪽 기준)
    };
})();
