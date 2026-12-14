// =========================================================
// 🔌 회로·PCB 파일 뷰어 (2026-12-14 사용자 요청 "주요부품(AD BD) 에 DXF·PADS·거버 뷰어" → 같은 날 "CONV, TOUCH CTRL 도 동일하게")
//   · 거버(RS-274X) · Excellon 드릴 · PADS ASCII(.asc) 는 **외부 라이브러리 없이** 이 파일이 직접 읽어 SVG 로 그린다
//     (js/97 DXF 와 같은 원칙 — 번들러 없는 앱이라 가볍게, 결과를 하네스로 검증할 수 있게). DXF 는 js/97 을 그대로 쓴다.
//   · 거버는 한 부품의 거버·드릴 파일(·zip 안 파일)을 **한 장에 겹쳐** 그리고 레이어마다 색·켜고 끄기.
//   · 브라우저가 못 읽는 원본(PADS 바이너리 .pcb/.sch · Altium · Allegro …)은 "🖥 연결 프로그램으로 열기"(js/48 `_dsOpenNative`).
//   · 파일 바이트는 PARTS 추가 창이 올린 그 자리(NAS `PARTS/<구분>/PHOTOS`, 라이브러리 항목 `files[]`) — 이 파일은 **읽기만** 한다.
//   · 모양은 BOM 부품배치(도면뷰어, js/94) 를 따른다: 여백 맞춤 창 · 왼쪽 목록 · 도구 줄(－ % ＋ 맞춤 · 🗂 · ◐ · 🖼 · 🖥) ·
//     휠 = 커서 자리 확대 · 끌기 = 이동 · 가운데 버튼 두 번 = 맞춤.
//   · 입구: 비교표 Picture 칸의 파일 옆 🔍(`_pcbvLinkHtml`, js/22e) · 헤더 `🔌 회로·PCB` 단추(PCB_VIEWER.types 구분만).
//   · 끄기 `gantt_pcbv_off=1`.
// =========================================================
(function () {
    'use strict';
    var P = window.PCB_VIEWER = window.PCB_VIEWER || {
        types: ['adbd', 'convbd', 'touchctrl'],   // 헤더 단추를 다는 구분(보드류)
        maxPx: 2400,                               // SVG 긴 변(px)
        arcSeg: 64,                                // 원호 한 바퀴 조각 수
        zoomMax: 40
    };
    // 거버 레이어 종류 — 파일 이름(확장자·KiCad/Altium 이름) 또는 X2 FileFunction 으로 정한다. 색은 PCB 뷰어 관례(검은 바탕).
    var LAYER_KINDS = window.PCB_LAYER_KINDS = window.PCB_LAYER_KINDS || [
        { k: 'outline', ko: '외곽',          en: 'Outline',        c: '#f2f2f2', re: /\.(gko|gm1|gml|gm|gbr_outline)$|edge[_.-]?cuts|outline|board[_-]?outline|\.gm\d+$/i, ff: /^Profile/i, z: 9 },
        { k: 'drill',   ko: '드릴',          en: 'Drill',          c: '#e8e8e8', re: /\.(drl|xln|exc|drd|nc|tap)$|drill/i, ff: /^(Plated|NonPlated)/i, z: 10 },
        { k: 'tsilk',   ko: '윗면 실크',     en: 'Top silk',       c: '#f5f5f5', re: /\.gto$|f[_.]silks?|top[_ ]?silk|silk[_ ]?top/i, ff: /^Legend,Top/i, z: 8 },
        { k: 'bsilk',   ko: '아랫면 실크',   en: 'Bottom silk',    c: '#d0c060', re: /\.gbo$|b[_.]silks?|bot(tom)?[_ ]?silk|silk[_ ]?bot/i, ff: /^Legend,Bot/i, z: 2 },
        { k: 'tmask',   ko: '윗면 솔더마스크', en: 'Top mask',      c: '#2fa84f', re: /\.gts$|f[_.]mask|top[_ ]?mask|mask[_ ]?top/i, ff: /^Soldermask,Top/i, z: 6, op: .35 },
        { k: 'bmask',   ko: '아랫면 솔더마스크', en: 'Bottom mask',  c: '#2f7fa8', re: /\.gbs$|b[_.]mask|bot(tom)?[_ ]?mask|mask[_ ]?bot/i, ff: /^Soldermask,Bot/i, z: 1, op: .35 },
        { k: 'tpaste',  ko: '윗면 페이스트', en: 'Top paste',      c: '#9aa0a6', re: /\.gtp$|f[_.]paste|top[_ ]?paste/i, ff: /^Paste,Top/i, z: 7, op: .6, off: true },
        { k: 'bpaste',  ko: '아랫면 페이스트', en: 'Bottom paste',  c: '#7a8088', re: /\.gbp$|b[_.]paste|bot(tom)?[_ ]?paste/i, ff: /^Paste,Bot/i, z: 1, op: .6, off: true },
        { k: 'tcu',     ko: '윗면 동박',     en: 'Top copper',     c: '#d9534f', re: /\.gtl$|f[_.]cu|top[_ ]?(copper|layer)|copper[_ ]?top|\.cmp$/i, ff: /^Copper,L1,Top/i, z: 5 },
        { k: 'bcu',     ko: '아랫면 동박',   en: 'Bottom copper',  c: '#4a7fd6', re: /\.gbl$|b[_.]cu|bot(tom)?[_ ]?(copper|layer)|copper[_ ]?bot|\.sol$/i, ff: /^Copper,L\d+,Bot/i, z: 3 },
        { k: 'inner',   ko: '안쪽 동박',     en: 'Inner copper',   c: '#c9a227', re: /\.(g\d+|gp\d+|g\d+l)$|in\d+[_.]cu|inner/i, ff: /^Copper,L\d+,Inr/i, z: 4, op: .8 },
        { k: 'padmst',  ko: '패드 마스터', en: 'Pad master', c: '#8a8f96', re: /\.(gpt|gpb)$/i, ff: /^Pads/i, z: 1, op: .6, off: true },
        { k: 'other',   ko: '기타 거버',     en: 'Other gerber',   c: '#b07cd8', re: /\.(gbr|ger|pho|art|gtm|gbm)$/i, ff: /./, z: 4 }
    ];
    var GERBER_EXT = /\.(gbr|ger|pho|art|gtl|gbl|gto|gbo|gts|gbs|gtp|gbp|gko|gml|gm\d*|g\d+|gp\d+|gpt|gpb|gtm|gbm|cmp|sol)$/i;
    var DRILL_EXT = /\.(drl|xln|exc|drd|nc|tap)$/i;
    var NATIVE_ONLY = /\.(pcb|sch|pcbdoc|schdoc|prjpcb|brd|dsn|kicad_pcb|kicad_sch|max|opj|olb|dra|psm|cce)$/i;   // 브라우저가 못 읽는 원본
    var VIEW_EXT = /\.(dxf|asc|zip|gbr|ger|pho|art|gtl|gbl|gto|gbo|gts|gbs|gtp|gbp|gko|gml|gm\d*|g\d+|gp\d+|gpt|gpb|gtm|gbm|cmp|sol|drl|xln|exc|drd|nc|tap)$/i;

    var _t = function (ko, en) { return window._currentLang === 'en' ? en : ko; };
    var _esc = function (s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); };
    var f4 = function (v) { return (Math.round(v * 1e4) / 1e4).toString(); };

    // ───────────────────────── 거버 (RS-274X) ─────────────────────────
    // 결과: { prims:[{t:'path'|'fill'|'flash', ...}], bbox, fn(X2 FileFunction), skipped:{} } — 좌표는 mm.
    var evalExpr = function (expr, vars) {
        var s = String(expr).replace(/\$(\d+)/g, function (_, n) { return '(' + (vars[n] || 0) + ')'; }).replace(/[xX]/g, '*');
        if (!/^[0-9.+\-*\/() ]*$/.test(s) || !s.trim()) return 0;
        try { var v = Function('return (' + s + ');')(); return isFinite(v) ? v : 0; } catch (e) { return 0; }
    };
    var rot = function (x, y, deg) { if (!deg) return [x, y]; var a = deg * Math.PI / 180, c = Math.cos(a), s = Math.sin(a); return [x * c - y * s, x * s + y * c]; };
    var arcPts = function (sx, sy, ex, ey, cx, cy, cw, full) {
        var r = Math.hypot(sx - cx, sy - cy), a0 = Math.atan2(sy - cy, sx - cx), a1 = Math.atan2(ey - cy, ex - cx), d = a1 - a0;
        if (cw) { if (d >= 0) d -= Math.PI * 2; } else { if (d <= 0) d += Math.PI * 2; }
        if (full) d = cw ? -Math.PI * 2 : Math.PI * 2;
        var n = Math.max(2, Math.ceil(Math.abs(d) / (Math.PI * 2) * P.arcSeg)), o = [];
        for (var i = 1; i <= n; i++) { var a = a0 + d * i / n; o.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); }
        return o;
    };
    window._pcbParseGerber = function (text) {
        var src = String(text || ''), i = 0, L = src.length;
        var fmt = { lead: true, xi: 2, xd: 4, yi: 2, yd: 4, inc: false }, scale = 1;   // mm 기준 배율(인치면 25.4)
        var aps = {}, macros = {}, prims = [], skipped = {}, fn = '';
        var st = { x: 0, y: 0, mode: 1, multi: true, region: false, ap: null, clear: false, regPts: null, path: null, lastD: 2 };
        var minX = 1e18, minY = 1e18, maxX = -1e18, maxY = -1e18;
        var ext = function (x, y, r) { r = r || 0; if (x - r < minX) minX = x - r; if (x + r > maxX) maxX = x + r; if (y - r < minY) minY = y - r; if (y + r > maxY) maxY = y + r; };
        var skip = function (k) { skipped[k] = (skipped[k] || 0) + 1; };
        var coord = function (s, intD, decD) {
            if (s == null || s === '') return null;
            if (s.indexOf('.') >= 0) return parseFloat(s) * scale;
            var neg = s[0] === '-'; s = s.replace(/^[+-]/, '');
            if (!fmt.lead) { while (s.length < intD + decD) s += '0'; }
            var v = parseInt(s, 10) / Math.pow(10, decD);
            return (neg ? -v : v) * scale;
        };
        var flushPath = function () { if (st.path && st.path.pts.length > 1) prims.push(st.path); st.path = null; };
        var flushRegion = function () { if (st.regPts && st.regPts.length > 2) { prims.push({ t: 'fill', pts: st.regPts, clear: st.clear }); } st.regPts = null; };
        var apSize = function (a) { if (!a) return 0.1; if (a.t === 'C') return a.p[0]; if (a.t === 'R' || a.t === 'O') return Math.min(a.p[0], a.p[1]); if (a.t === 'P') return a.p[0]; return 0.2; };
        var ext1 = function (cmd) {
            var c = cmd.trim(); if (!c) return;
            var m;
            if ((m = /^FS([LTD])?([AI])?X(\d)(\d)Y(\d)(\d)/.exec(c))) { fmt.lead = m[1] !== 'T'; fmt.inc = m[2] === 'I'; fmt.xi = +m[3]; fmt.xd = +m[4]; fmt.yi = +m[5]; fmt.yd = +m[6]; return; }
            if (c === 'MOIN') { scale = 25.4; return; }
            if (c === 'MOMM') { scale = 1; return; }
            if ((m = /^LP([DC])/.exec(c))) { flushPath(); st.clear = m[1] === 'C'; return; }
            if ((m = /^TF\.FileFunction,(.*)$/.exec(c))) { fn = m[1]; return; }
            if ((m = /^ADD(\d+)([^,]+),?(.*)$/.exec(c))) {
                var t = m[2], ps = m[3] ? m[3].split('X').map(function (v) { return parseFloat(v) * scale; }) : [];
                if (t === 'C' || t === 'R' || t === 'O') aps[m[1]] = { t: t, p: ps };
                else if (t === 'P') { var raw = m[3].split('X'); aps[m[1]] = { t: 'P', p: [parseFloat(raw[0]) * scale, parseFloat(raw[1]) || 4, parseFloat(raw[2]) || 0] }; }
                else aps[m[1]] = { t: 'M', name: t, args: m[3] ? m[3].split('X').map(parseFloat) : [] };
                return;
            }
            if (/^(OF|SF|IP|IN|LN|AS|MI|IR|TA|TO|TD|TF|LM|LR|LS)/.test(c)) return;   // 표시에 영향 적은 것 — 그대로 지난다
            skip('%' + c.slice(0, 2));
        };
        var macro = function (body) {   // %AMname*prim*prim*%
            var parts = body.split('*'), name = parts.shift().slice(2).trim();
            macros[name] = parts.map(function (p) { return p.trim(); }).filter(function (p) { return p && p[0] !== '0'; });
        };
        var flash = function (x, y) {
            var a = aps[st.ap]; if (!a) { skip('D?'); return; }
            prims.push({ t: 'flash', x: x, y: y, a: a, clear: st.clear });
            var r = a.t === 'C' ? a.p[0] / 2 : a.t === 'P' ? a.p[0] / 2 : a.t === 'M' ? 0 : Math.hypot(a.p[0], a.p[1]) / 2;
            if (a.t === 'M') { var sh = macroShapes(a); sh.forEach(function (s) { s.pts.forEach(function (q) { ext(x + q[0], y + q[1]); }); }); a._sh = sh; }
            else ext(x, y, r);
        };
        var macroShapes = function (a) {   // → [{pts:[[x,y]], clear}] (매크로 좌표는 이미 단위 그대로 — 배율 적용)
            if (a._sh) return a._sh;
            var defs = macros[a.name] || [], vars = {}, out = [];
            (a.args || []).forEach(function (v, k) { vars[k + 1] = v; });
            defs.forEach(function (d) {
                var mv = /^\$(\d+)=(.*)$/.exec(d); if (mv) { vars[mv[1]] = evalExpr(mv[2], vars); return; }
                var f = d.split(',').map(function (e) { return evalExpr(e, vars); }), code = f[0], expo = f[1] !== 0, S = scale, pts = [], k;
                if (code === 1) { var r = f[2] * S / 2, c = rot(f[3] * S, f[4] * S, f[5] || 0); for (k = 0; k < 32; k++) pts.push([c[0] + r * Math.cos(k / 16 * Math.PI), c[1] + r * Math.sin(k / 16 * Math.PI)]); }
                else if (code === 20 || code === 2) {
                    var w = f[2] * S / 2, x1 = f[3] * S, y1 = f[4] * S, x2 = f[5] * S, y2 = f[6] * S, len = Math.hypot(x2 - x1, y2 - y1) || 1, nx = -(y2 - y1) / len * w, ny = (x2 - x1) / len * w;
                    pts = [[x1 + nx, y1 + ny], [x2 + nx, y2 + ny], [x2 - nx, y2 - ny], [x1 - nx, y1 - ny]].map(function (q) { return rot(q[0], q[1], f[7] || 0); });
                } else if (code === 21) {
                    var hw = f[2] * S / 2, hh = f[3] * S / 2, cx = f[4] * S, cy = f[5] * S;
                    pts = [[cx - hw, cy - hh], [cx + hw, cy - hh], [cx + hw, cy + hh], [cx - hw, cy + hh]].map(function (q) { return rot(q[0], q[1], f[6] || 0); });
                } else if (code === 4) {
                    var n = f[2]; for (k = 0; k <= n; k++) pts.push([f[3 + k * 2] * S, f[4 + k * 2] * S]);
                    var rr = f[3 + (n + 1) * 2] || 0; pts = pts.map(function (q) { return rot(q[0], q[1], rr); });
                } else if (code === 5) {
                    var nv = f[2], pr = f[5] * S / 2; for (k = 0; k < nv; k++) { var an = (f[6] || 0) * Math.PI / 180 + k / nv * Math.PI * 2; pts.push(rot(f[3] * S + pr * Math.cos(an), f[4] * S + pr * Math.sin(an), 0)); }
                } else if (code === 7) {   // 서멀 — 바깥 원으로 근사
                    var ro = f[3] * S / 2; for (k = 0; k < 24; k++) pts.push([f[1] * S + ro * Math.cos(k / 12 * Math.PI), f[2] * S + ro * Math.sin(k / 12 * Math.PI)]); expo = true;
                } else { skip('AM' + code); return; }
                out.push({ pts: pts, clear: !expo });
            });
            a._sh = out; return out;
        };
        var word = function (w) {
            w = w.trim(); if (!w) return;
            if (/^G0?4/.test(w)) return;            // 주석
            if (/^M0?2/.test(w)) return;
            var m, g = w.match(/G(\d+)/g) || [];
            g.forEach(function (gc) {
                var n = parseInt(gc.slice(1), 10);
                if (n === 1 || n === 2 || n === 3) st.mode = n;
                else if (n === 74) st.multi = false; else if (n === 75) st.multi = true;
                else if (n === 36) { flushPath(); st.region = true; st.regPts = null; }
                else if (n === 37) { flushRegion(); st.region = false; }
                else if (n === 70) scale = 25.4; else if (n === 71) scale = 1;
                else if (n === 90 || n === 91 || n === 54 || n === 55) { /* 지난다 */ }
            });
            var gx = /X([+-]?[\d.]+)/.exec(w), gy = /Y([+-]?[\d.]+)/.exec(w), gi = /I([+-]?[\d.]+)/.exec(w), gj = /J([+-]?[\d.]+)/.exec(w), gd = /D(\d+)/.exec(w);
            var d = gd ? parseInt(gd[1], 10) : null;
            if (d != null && d >= 10) { flushPath(); st.ap = String(d); return; }
            if (!gx && !gy && d == null) return;
            if (d == null) d = st.lastD; else st.lastD = d;
            var nx = gx ? coord(gx[1], fmt.xi, fmt.xd) : st.x, ny = gy ? coord(gy[1], fmt.yi, fmt.yd) : st.y;
            if (fmt.inc) { if (gx) nx = st.x + nx; if (gy) ny = st.y + ny; }
            if (d === 1) {
                var seg = [[nx, ny]];
                if (st.mode !== 1) {
                    var I = gi ? coord(gi[1], fmt.xi, fmt.xd) : 0, J = gj ? coord(gj[1], fmt.yi, fmt.yd) : 0, cx, cy;
                    if (st.multi) { cx = st.x + I; cy = st.y + J; }
                    else {   // 한 사분면 — 부호 넷 중 반지름이 맞고 90° 안인 것
                        var best = null;
                        [[1, 1], [1, -1], [-1, 1], [-1, -1]].forEach(function (sg) {
                            var ccx = st.x + sg[0] * Math.abs(I), ccy = st.y + sg[1] * Math.abs(J), e = Math.abs(Math.hypot(nx - ccx, ny - ccy) - Math.hypot(st.x - ccx, st.y - ccy));
                            if (!best || e < best.e) best = { e: e, cx: ccx, cy: ccy };
                        });
                        cx = best.cx; cy = best.cy;
                    }
                    seg = arcPts(st.x, st.y, nx, ny, cx, cy, st.mode === 2, st.multi && Math.abs(nx - st.x) < 1e-9 && Math.abs(ny - st.y) < 1e-9);
                }
                if (st.region) {
                    if (!st.regPts) st.regPts = [[st.x, st.y]];
                    seg.forEach(function (q) { st.regPts.push(q); ext(q[0], q[1]); });
                } else {
                    var a = aps[st.ap], w = apSize(a);
                    if (!st.path || st.path.ap !== st.ap || st.path.clear !== st.clear) { flushPath(); st.path = { t: 'path', pts: [[st.x, st.y]], w: w, sq: !!(a && a.t === 'R'), ap: st.ap, clear: st.clear }; ext(st.x, st.y, w / 2); }
                    seg.forEach(function (q) { st.path.pts.push(q); ext(q[0], q[1], w / 2); });
                }
            } else if (d === 2) {
                if (st.region) { flushRegion(); } else flushPath();
            } else if (d === 3) { flushPath(); flash(nx, ny); }
            st.x = nx; st.y = ny;
        };
        while (i < L) {
            var ch = src[i];
            if (ch === '\r' || ch === '\n' || ch === ' ' || ch === '\t') { i++; continue; }
            if (ch === '%') {
                var e = src.indexOf('%', i + 1); if (e < 0) break;
                var body = src.slice(i + 1, e).replace(/[\r\n]/g, '');
                if (/^AM/.test(body)) macro(body); else body.split('*').forEach(ext1);
                i = e + 1; continue;
            }
            var s2 = src.indexOf('*', i); if (s2 < 0) break;
            word(src.slice(i, s2).replace(/[\r\n\s]/g, ''));
            i = s2 + 1;
        }
        flushPath(); flushRegion();
        if (!prims.length && !/%FS|%MO|G0?4|D0?[123]\*/.test(src.slice(0, 4000))) throw new Error(_t('거버 파일이 아닌 것 같습니다', 'Does not look like a Gerber file'));
        return { prims: prims, bbox: minX < 1e17 ? [minX, minY, maxX, maxY] : null, fn: fn, skipped: skipped };
    };

    // ───────────────────────── Excellon 드릴 ─────────────────────────
    window._pcbParseDrill = function (text) {
        var lines = String(text || '').split(/\r\n|\r|\n/), tools = {}, cur = null, inch = false, lz = false, idig = null, ddig = null, x = 0, y = 0, header = true;
        var prims = [], minX = 1e18, minY = 1e18, maxX = -1e18, maxY = -1e18, m;
        var num = function (s, isX) {
            if (s.indexOf('.') >= 0) return parseFloat(s) * (inch ? 25.4 : 1);
            var neg = s[0] === '-'; s = s.replace(/^[+-]/, '');
            var I = idig != null ? idig : (inch ? 2 : 3), Dd = ddig != null ? ddig : (inch ? 4 : 3);
            if (lz) { while (s.length < I + Dd) s += '0'; }
            var v = parseInt(s, 10) / Math.pow(10, Dd);
            return (neg ? -v : v) * (inch ? 25.4 : 1);
        };
        lines.forEach(function (ln) {
            ln = ln.trim(); if (!ln) return;
            if ((m = /FILE_FORMAT\s*=\s*(\d+):(\d+)/i.exec(ln))) { idig = +m[1]; ddig = +m[2]; return; }
            if (ln[0] === ';') return;
            if (/^(INCH|METRIC)/.test(ln)) { inch = /^INCH/.test(ln); lz = /,LZ/.test(ln); if ((m = /,(0+)\.(0+)/.exec(ln))) { idig = m[1].length; ddig = m[2].length; } return; }
            if (ln === 'M72') { inch = true; return; } if (ln === 'M71') { inch = false; return; }
            if ((m = /^T(\d+)(?:F\d+)?(?:S\d+)?C([\d.]+)/.exec(ln))) { tools[+m[1]] = parseFloat(m[2]) * (inch ? 25.4 : 1); if (!header) cur = +m[1]; return; }
            if (ln === '%' || ln === 'M95') { header = false; return; }
            if ((m = /^T(\d+)$/.exec(ln))) { cur = +m[1]; header = false; return; }
            if (/^(M30|M00)/.test(ln)) return;
            var sl = /^(.*)G85(.*)$/.exec(ln), pa = sl ? sl[1] : ln;
            var mx = /X([+-]?[\d.]+)/.exec(pa), my = /Y([+-]?[\d.]+)/.exec(pa);
            if (!mx && !my) return;
            header = false;
            if (mx) x = num(mx[1], true); if (my) y = num(my[1], false);
            var d = tools[cur] || 0.8, r = d / 2;
            if (sl) {
                var x0 = x, y0 = y, ex = /X([+-]?[\d.]+)/.exec(sl[2]), ey = /Y([+-]?[\d.]+)/.exec(sl[2]);
                if (ex) x = num(ex[1], true); if (ey) y = num(ey[1], false);
                prims.push({ t: 'path', pts: [[x0, y0], [x, y]], w: d });
                [[x0, y0], [x, y]].forEach(function (q) { minX = Math.min(minX, q[0] - r); maxX = Math.max(maxX, q[0] + r); minY = Math.min(minY, q[1] - r); maxY = Math.max(maxY, q[1] + r); });
            } else {
                prims.push({ t: 'flash', x: x, y: y, a: { t: 'C', p: [d] } });
                minX = Math.min(minX, x - r); maxX = Math.max(maxX, x + r); minY = Math.min(minY, y - r); maxY = Math.max(maxY, y + r);
            }
        });
        if (!prims.length) throw new Error(_t('드릴 구멍을 하나도 못 읽었습니다', 'No drill holes found'));
        return { prims: prims, bbox: [minX, minY, maxX, maxY], fn: 'Plated', skipped: {}, tools: Object.keys(tools).length };
    };

    // ───────────────────────── PADS ASCII ─────────────────────────
    // PADS Layout(PowerPCB) ASCII 내보내기 — *LINES*(보드 외곽·2D 선·동박) · *ROUTE*(배선·비아) · *PART*(부품 위치·이름) · *TEXT*.
    // PADS Logic ASCII(회로도) 는 *LINES* · *TEXT* · *PART* 위치만(심볼 모양·연결선은 아직 안 그림 — 화면에 알린다).
    // ⚠️ 부품 모양(*PARTDECAL*)은 그리지 않는다 — 위치에 + 표시와 이름만.
    window._pcbParsePads = function (text) {
        var lines = String(text || '').split(/\r\n|\r|\n/), head = lines[0] || '';
        if (!/^!PADS-/i.test(head)) throw new Error(_t('PADS ASCII 파일이 아닙니다(첫 줄이 !PADS- 로 시작해야 함)', 'Not a PADS ASCII file'));
        var logic = /LOGIC/i.test(head);
        // BASIC = 1/38100 mil (실제 PADS 2005 파일 실측: 보드 211,500,000 = 141 mm)
        var u = /-MILS/i.test(head) ? 0.0254 : /-METRIC/i.test(head) ? 1 : /-INCHES/i.test(head) ? 25.4 : /-BASIC/i.test(head) ? 0.0254 / 38100 : 0.0254;
        var layers = {}, order = [], skipped = {}, minX = 1e18, minY = 1e18, maxX = -1e18, maxY = -1e18;
        var L = function (key, ko, en) { if (!layers[key]) { layers[key] = { key: key, ko: ko, en: en, prims: [] }; order.push(key); } return layers[key]; };
        var ext = function (x, y, r) { r = r || 0; minX = Math.min(minX, x - r); maxX = Math.max(maxX, x + r); minY = Math.min(minY, y - r); maxY = Math.max(maxY, y + r); };
        var sec = '', i = 1, m, viaSize = {};
        // *VIA* 정의의 패드 지름(첫 레벨 줄) — 배선의 비아 이름으로 찾는다
        (function () {
            var s = -1; for (var q = 0; q < lines.length; q++) if (/^\*VIA\*/.test(lines[q])) { s = q; break; }
            if (s < 0) return;
            for (var q2 = s + 1; q2 < lines.length && !/^\*[A-Z]+\*\s+ITEMS/.test(lines[q2]) || q2 === s + 1; q2++) {
                var mm = /^(\S+)\s+(\d+)\s+(\d+)\s*$/.exec(lines[q2].trim());
                if (mm && isNaN(+mm[1])) { var lv = /^-?\d+\s+(\d+)/.exec((lines[q2 + 1] || '').trim()); if (lv) viaSize[mm[1].toUpperCase()] = +lv[1] * u; }
                if (q2 > s + 1 && /^\*[A-Z]+\*/.test(lines[q2]) && !/^\*REMARK/.test(lines[q2])) break;
            }
        })();
        var viaD = function (name, w) { return viaSize[String(name || '').toUpperCase()] || Math.max(w * 2, 0.5); };
        var isPieceHead = function (s) { return /^(OPEN|CLOSED|CIRCLE|COPOPN|COPCLS|COPCIR|CIRCUR|COPCUT|BRDOPN|BRDCLS|BRDCIR|KPTOPN|KPTCLS|KPTCIR|LINES|TAG)\b/.test(s); };
        while (i < lines.length) {
            var ln = lines[i].trim();
            if ((m = /^\*([A-Z]+)\*/.exec(ln)) && m[1] !== 'REMARK' && m[1] !== 'SIGNAL') { sec = m[1]; i++; continue; }
            if (!ln || /^\*REMARK\*/.test(ln)) { i++; continue; }
            if (sec === 'LINES' || (logic && sec === 'LINES')) {
                // 항목 머리: name type x y pieces flags ...
                var hp = ln.split(/\s+/);
                if (hp.length >= 5 && !isNaN(+hp[2]) && !isNaN(+hp[3]) && !isNaN(+hp[4]) && isNaN(+hp[0])) {
                    var bx = +hp[2] * u, by = +hp[3] * u, np = +hp[4], typ = String(hp[1]).toUpperCase(), j = i + 1;
                    for (var pc = 0; pc < np && j < lines.length; pc++) {
                        var ph = lines[j].trim().split(/\s+/);
                        if (!isPieceHead(ph[0])) break;
                        var nc = +ph[1] || 0, wid = (+ph[2] || 0) * u, lev = ph[4] != null ? ph[4] : '0', pts = [];
                        for (var c = 0; c < nc && j + 1 + c < lines.length; c++) {
                            var cp = lines[j + 1 + c].trim().split(/\s+/).map(Number);
                            pts.push([bx + cp[0] * u, by + cp[1] * u]);
                        }
                        j += 1 + nc;
                        var lay = typ === 'BOARD' ? L('board', '보드 외곽', 'Board outline') : L('l' + lev, (logic ? '선' : '레이어 ') + lev, (logic ? 'Lines ' : 'Layer ') + lev);
                        if (/CIR/.test(ph[0]) || ph[0] === 'CIRCLE') {
                            if (pts.length >= 2) { var cx = (pts[0][0] + pts[1][0]) / 2, cy = (pts[0][1] + pts[1][1]) / 2, r = Math.hypot(pts[1][0] - pts[0][0], pts[1][1] - pts[0][1]) / 2, cc = [];
                                for (var k = 0; k <= 48; k++) cc.push([cx + r * Math.cos(k / 24 * Math.PI), cy + r * Math.sin(k / 24 * Math.PI)]);
                                lay.prims.push({ t: 'path', pts: cc, w: wid || 0.1 }); ext(cx, cy, r); }
                        } else if (pts.length > 1) {
                            if (/CLS|CLOSED/.test(ph[0])) pts.push(pts[0]);
                            lay.prims.push({ t: /^COP/.test(ph[0]) && /CLS/.test(ph[0]) ? 'fill' : 'path', pts: pts, w: wid || 0.1 });
                            pts.forEach(function (q) { ext(q[0], q[1], wid / 2); });
                        }
                    }
                    i = j; continue;
                }
                i++; continue;
            }
            if (sec === 'ROUTE' && !logic) {
                // *SIGNAL* 이름 → 핀쌍 줄 → 좌표 줄들(x y layer width flags ...)
                var rp = ln.split(/\s+/);
                if (/^\*SIGNAL\*/.test(ln)) { i++; continue; }
                if (rp.length >= 4 && !isNaN(+rp[0]) && !isNaN(+rp[1]) && !isNaN(+rp[2])) {
                    var run = [];
                    while (i < lines.length) {
                        var q = lines[i].trim().split(/\s+/);
                        if (!(q.length >= 4 && !isNaN(+q[0]) && !isNaN(+q[1]) && !isNaN(+q[2]))) break;
                        run.push({ x: +q[0] * u, y: +q[1] * u, l: +q[2], w: (+q[3] || 0) * u, via: q.slice(5).filter(function (t) { return /VIA/i.test(t); })[0] });
                        i++;
                    }
                    for (var s = 0; s + 1 < run.length; s++) {
                        var a = run[s], b = run[s + 1];
                        if (a.via) { L('via', '비아', 'Vias').prims.push({ t: 'flash', x: a.x, y: a.y, a: { t: 'C', p: [viaD(a.via, a.w)] } }); }
                        if (!a.w || !a.l) continue;   // 폭 0 = 안 그은 연결선
                        var ly = L('l' + a.l, '레이어 ' + a.l, 'Layer ' + a.l), last = ly.prims[ly.prims.length - 1];
                        if (last && last.t === 'path' && last.w === a.w && last._end === s - 1 + ':' + run.length + ':' + run[0].x) { last.pts.push([b.x, b.y]); last._end = s + ':' + run.length + ':' + run[0].x; }
                        else ly.prims.push({ t: 'path', pts: [[a.x, a.y], [b.x, b.y]], w: a.w, _end: s + ':' + run.length + ':' + run[0].x });
                        ext(a.x, a.y, a.w); ext(b.x, b.y, b.w);
                    }
                    var lastP = run[run.length - 1]; if (lastP && lastP.via) L('via', '비아', 'Vias').prims.push({ t: 'flash', x: lastP.x, y: lastP.y, a: { t: 'C', p: [viaD(lastP.via, lastP.w)] } });
                    continue;
                }
                i++; continue;
            }
            if (sec === 'PART') {
                // REFDES DECAL X Y ORI GLUE MIRROR ...
                if ((m = /^(\S+)\s+(\S+)\s+(-?[\d.]+)\s+(-?[\d.]+)\s+(-?[\d.]+)\s+[UGL]?\s*[NM]\b/.exec(ln)) || (logic && (m = /^(\S+)\s+(\S+)\s+(-?[\d.]+)\s+(-?[\d.]+)\s+(-?[\d.]+)\s/.exec(ln)))) {
                    var px = +m[3] * u, py = +m[4] * u;
                    L('parts', '부품 위치', 'Part positions').prims.push({ t: 'mark', x: px, y: py, txt: m[1] });
                    ext(px, py, 1);
                }
                i++; continue;
            }
            if (sec === 'TEXT') {
                var tp = ln.split(/\s+/);
                if (tp.length >= 6 && !isNaN(+tp[0]) && !isNaN(+tp[1]) && i + 1 < lines.length) {
                    var tx = +tp[0] * u, ty = +tp[1] * u, th = Math.max((+tp[4] || 50) * u, 0.3), tj = i + 1;
                    if (/^\S+\s*<[^>]*>\s*$/.test(lines[tj].trim()) && tj + 1 < lines.length) tj++;   // 새 판은 글꼴 줄("Regular <PADS Stroke Font>") 다음이 글자
                    L('text', '글자', 'Text').prims.push({ t: 'text', x: tx, y: ty, h: th, txt: lines[tj].trim() });
                    ext(tx, ty, th); i = tj + 1; continue;
                }
                i++; continue;
            }
            if (sec && sec !== 'PCB' && sec !== 'END' && sec !== 'LINES' && sec !== 'ROUTE' && sec !== 'PART' && sec !== 'TEXT' && sec !== 'SCH' && sec !== 'MISC') skipped[sec] = (skipped[sec] || 0) + 1;
            i++;
        }
        Object.keys(skipped).forEach(function (k) { skipped[k] = 1; });
        if (!order.length) throw new Error(_t('PADS 파일에서 그릴 것을 못 찾았습니다', 'Nothing drawable found in the PADS file'));
        return { logic: logic, layers: order.map(function (k) { return layers[k]; }), bbox: [minX, minY, maxX, maxY], skipped: skipped };
    };

    // ───────────────────────── SVG 만들기 ─────────────────────────
    var PALETTE = ['#d9534f', '#4a7fd6', '#c9a227', '#2fa84f', '#b07cd8', '#e8843c', '#3cb4c4', '#e0e0e0'];
    var primSvg = function (p, Y) {
        var cl = p.clear ? ' class="pcbv-clear"' : '';
        if (p.t === 'path') {
            var d = p.pts.map(function (q, j) { return (j ? 'L' : 'M') + f4(q[0]) + ' ' + f4(Y(q[1])); }).join('');
            return '<path' + cl + ' d="' + d + '" fill="none" stroke-width="' + f4(Math.max(p.w, 0.02)) + '" stroke-linecap="' + (p.sq ? 'square' : 'round') + '" stroke-linejoin="round"/>';
        }
        if (p.t === 'fill') return '<path' + cl + ' d="' + p.pts.map(function (q, j) { return (j ? 'L' : 'M') + f4(q[0]) + ' ' + f4(Y(q[1])); }).join('') + 'Z" stroke="none"/>';
        if (p.t === 'flash') {
            var a = p.a, x = p.x, y = Y(p.y);
            if (a.t === 'C') return '<circle' + cl + ' cx="' + f4(x) + '" cy="' + f4(y) + '" r="' + f4(a.p[0] / 2) + '" stroke="none"/>';
            if (a.t === 'R' || a.t === 'O') { var w = a.p[0], h = a.p[1] || a.p[0]; return '<rect' + cl + ' x="' + f4(x - w / 2) + '" y="' + f4(y - h / 2) + '" width="' + f4(w) + '" height="' + f4(h) + '"' + (a.t === 'O' ? ' rx="' + f4(Math.min(w, h) / 2) + '"' : '') + ' stroke="none"/>'; }
            if (a.t === 'P') { var n = a.p[1] || 4, r = a.p[0] / 2, pts = []; for (var k = 0; k < n; k++) { var an = (a.p[2] || 0) * Math.PI / 180 + k / n * Math.PI * 2; pts.push(f4(x + r * Math.cos(an)) + ',' + f4(y - r * Math.sin(an))); } return '<polygon' + cl + ' points="' + pts.join(' ') + '" stroke="none"/>'; }
            if (a.t === 'M') return (a._sh || []).map(function (s) { return '<polygon' + (s.clear || p.clear ? ' class="pcbv-clear"' : '') + ' points="' + s.pts.map(function (q) { return f4(x + q[0]) + ',' + f4(y - q[1]); }).join(' ') + '" stroke="none"/>'; }).join('');
        }
        if (p.t === 'mark') { var mx = f4(p.x), my = f4(Y(p.y)); return '<path d="M' + f4(p.x - .8) + ' ' + my + 'h1.6M' + mx + ' ' + f4(Y(p.y) - .8) + 'v1.6" fill="none" stroke-width="0.15"/><text x="' + f4(p.x + .9) + '" y="' + f4(Y(p.y) - .6) + '" font-size="1.4" stroke="none">' + _esc(p.txt) + '</text>'; }
        if (p.t === 'text') return '<text x="' + f4(p.x) + '" y="' + f4(Y(p.y)) + '" font-size="' + f4(p.h) + '" stroke="none">' + _esc(p.txt) + '</text>';
        return '';
    };
    // layers: [{name, color, op, prims}] → { svg, w, h, geo }
    var buildSvg = function (layers) {
        var minX = 1e18, minY = 1e18, maxX = -1e18, maxY = -1e18;
        layers.forEach(function (l) { var b = l.bbox; if (!b) return; minX = Math.min(minX, b[0]); minY = Math.min(minY, b[1]); maxX = Math.max(maxX, b[2]); maxY = Math.max(maxY, b[3]); });
        if (!(minX < 1e17)) { minX = 0; minY = 0; maxX = 10; maxY = 10; }
        var w = Math.max(maxX - minX, 1e-3), h = Math.max(maxY - minY, 1e-3), pad = Math.max(w, h) * 0.03;
        minX -= pad; minY -= pad; w += pad * 2; h += pad * 2;
        var sc = P.maxPx / Math.max(w, h), W = Math.round(w * sc), H = Math.round(h * sc);
        var Y = function (y) { return -y; };
        var body = layers.map(function (l, li) {
            return '<g data-l="' + li + '" fill="' + l.color + '" stroke="' + l.color + '" opacity="' + (l.op || 0.85) + '">' + l.prims.map(function (p) { return primSvg(p, Y); }).join('') + '</g>';
        }).join('');
        var svg = '<svg xmlns="http://www.w3.org/2000/svg" width="' + W + '" height="' + H + '" viewBox="' + f4(minX) + ' ' + f4(-(minY + h)) + ' ' + f4(w) + ' ' + f4(h) + '">' + body + '</svg>';
        return { svg: svg, w: W, h: H, geo: { minX: minX, minY: minY, w: w, h: h, units: 'mm' } };
    };
    window._pcbBuildSvg = buildSvg;

    // ───────────────────────── 파일 → 시트 ─────────────────────────
    var sniff = function (name, text) {
        var head = String(text || '').slice(0, 4000);
        if (/^!PADS-/i.test(head)) return 'pads';
        if (/^\s*0\s*\r?\n\s*SECTION/.test(head) || /\.dxf$/i.test(name)) return 'dxf';
        if (/(^|\n)\s*M48\b/.test(head) || DRILL_EXT.test(name) && /(^|\n)\s*(T\d+C|M48|METRIC|INCH)/.test(head)) return 'drill';
        if (/%FS[LTD]?[AI]?X\d\d|%MO(IN|MM)\*%/.test(head) || (GERBER_EXT.test(name) && /D0?[123]\*/.test(head))) return 'gerber';
        return '';
    };
    var looksBinary = function (u8) { var n = Math.min(u8.length, 2000), bad = 0; for (var i = 0; i < n; i++) { var c = u8[i]; if (c === 0) return true; if (c < 9 || (c > 13 && c < 32)) bad++; } return bad > n * 0.1; };
    var layerKindOf = function (name, fn, kind) {
        if (kind === 'drill') return LAYER_KINDS.filter(function (k) { return k.k === 'drill'; })[0];
        if (fn) { var hit = LAYER_KINDS.filter(function (k) { return k.k !== 'other' && k.ff.test(fn); })[0]; if (hit) return hit; }
        return LAYER_KINDS.filter(function (k) { return k.re.test(name); })[0] || LAYER_KINDS[LAYER_KINDS.length - 1];
    };
    var getZip = async function () {
        if (window.JSZip) return window.JSZip;
        var m = await import('https://esm.sh/jszip@3.10.1'); return m.default || m;
    };
    // files: [{name, url?|blob?, nasFolder?, nasName?, part?}] → 풀어서 [{name, u8, src}]
    var expand = async function (files) {
        var out = [];
        for (var i = 0; i < files.length; i++) {
            var f = files[i], u8 = null, err = '';
            try {
                if (f.u8) u8 = f.u8;
                else if (f.blob) u8 = new Uint8Array(await f.blob.arrayBuffer());
                else if (f.url) { var r = await fetch(f.url); if (!r.ok) throw new Error('HTTP ' + r.status); u8 = new Uint8Array(await r.arrayBuffer()); }
            } catch (e) { err = e.message || String(e); }
            if (!u8) { out.push({ name: f.name, src: f, err: err || _t('받지 못함', 'not loaded') }); continue; }
            if (u8[0] === 0x50 && u8[1] === 0x4b) {   // zip
                try {
                    var JZ = await getZip(), z = await JZ.loadAsync(u8), names = Object.keys(z.files).filter(function (n) { return !z.files[n].dir; });
                    for (var k = 0; k < names.length; k++) out.push({ name: names[k].split('/').pop(), inZip: f.name, u8: await z.files[names[k]].async('uint8array'), src: f });
                } catch (e) { out.push({ name: f.name, src: f, err: _t('zip 을 못 풀었습니다: ', 'Could not unzip: ') + (e.message || e) }); }
                continue;
            }
            out.push({ name: f.name, u8: u8, src: f });
        }
        return out;
    };
    var dec = function (u8) { return new TextDecoder('utf-8').decode(u8); };
    // 펼친 파일들 → 시트 목록 [{id, title, kind:'gerber'|'dxf'|'pads'|'native', layers, note, src}]
    var buildSheets = function (items, partLabel) {
        var sheets = [], gerb = [], natives = [];
        items.forEach(function (it) {
            if (it.err) { natives.push({ name: it.name, src: it.src, why: it.err }); return; }
            if (NATIVE_ONLY.test(it.name) || looksBinary(it.u8)) {
                if (VIEW_EXT.test(it.name) || NATIVE_ONLY.test(it.name)) natives.push({ name: it.name, src: it.src, why: _t('브라우저가 읽을 수 없는 원본 형식(이진)', 'Binary source format the browser cannot read') });
                return;
            }
            var text = dec(it.u8), kind = sniff(it.name, text);
            if (kind === 'gerber' || kind === 'drill') { gerb.push({ it: it, text: text, kind: kind }); return; }
            if (kind === 'dxf' && window._dxfToSvg) {
                try { var r = window._dxfToSvg(text); sheets.push({ id: 'dxf:' + it.name, title: '📐 ' + it.name, kind: 'dxf', svg: r.svg, w: r.w, h: r.h, geo: r.geo, src: it.src,
                    layers: (r.layers || []).map(function (L, li) { return { name: L.name, color: L.color, n: L.n, off: L.off, li: li }; }),
                    note: Object.keys(r.skipped || {}).length ? _t('그리지 못한 요소: ', 'Skipped: ') + Object.keys(r.skipped).join(', ') : '' }); }
                catch (e) { natives.push({ name: it.name, src: it.src, why: e.message }); }
                return;
            }
            if (kind === 'pads') {
                try {
                    var pr = window._pcbParsePads(text);
                    var ls = pr.layers.map(function (L, li) { return { name: _t(L.ko, L.en), color: L.key === 'board' ? '#f2f2f2' : L.key === 'parts' || L.key === 'text' ? '#f5f5f5' : L.key === 'via' ? '#c9a227' : PALETTE[li % PALETTE.length], prims: L.prims, bbox: pr.bbox, op: 0.9 }; });
                    var b = buildSvg(ls);
                    sheets.push({ id: 'pads:' + it.name, title: (pr.logic ? '📝 ' : '🟩 ') + it.name, kind: 'pads', svg: b.svg, w: b.w, h: b.h, geo: b.geo, src: it.src,
                        layers: ls.map(function (L, li) { return { name: L.name, color: L.color, n: L.prims.length, li: li }; }),
                        note: (pr.logic ? _t('회로도는 선·글자·부품 위치만 그립니다(심볼 모양·연결선은 아직)', 'Schematic: lines, text and part positions only') : _t('부품 모양(DECAL)은 그리지 않고 위치·이름만', 'Part decals not drawn — positions and names only'))
                            + (Object.keys(pr.skipped).length ? ' · ' + _t('건너뛴 구역: ', 'Skipped: ') + Object.keys(pr.skipped).join(', ') : '') });
                } catch (e) { natives.push({ name: it.name, src: it.src, why: e.message }); }
                return;
            }
            if (VIEW_EXT.test(it.name) && !/\.zip$/i.test(it.name)) natives.push({ name: it.name, src: it.src, why: _t('형식을 알아보지 못했습니다', 'Unknown format') });
        });
        if (gerb.length) {
            var ls2 = [], notes = [];
            gerb.forEach(function (g) {
                try {
                    var r = g.kind === 'drill' ? window._pcbParseDrill(g.text) : window._pcbParseGerber(g.text), lk = layerKindOf(g.it.name, r.fn, g.kind);
                    if (!r.prims.length) return;   // 조리개 목록(.APR_LIB) 같은 그릴 것 없는 거버
                    ls2.push({ name: g.it.name, kind: lk, color: lk.c, op: lk.op || 0.85, prims: r.prims, bbox: r.bbox, z: lk.z });
                    if (Object.keys(r.skipped || {}).length) notes.push(g.it.name + ': ' + Object.keys(r.skipped).join(','));
                } catch (e) { natives.push({ name: g.it.name, src: g.it.src, why: e.message }); }
            });
            ls2.sort(function (a, b) { return a.z - b.z; });   // 아래층부터 그린다(윗면이 위)
            if (ls2.length) {
                var bb = buildSvg(ls2);
                sheets.unshift({ id: 'gerber:' + (partLabel || ''), title: '🟢 ' + _t('거버 ', 'Gerber ') + ls2.length + _t('층', ' layers'), kind: 'gerber', svg: bb.svg, w: bb.w, h: bb.h, geo: bb.geo, dark: true,
                    layers: ls2.map(function (L, li) { return { name: L.name, sub: _t(L.kind.ko, L.kind.en), color: L.color, n: L.prims.length, li: li, off: !!L.kind.off, outline: L.kind.k === 'outline' }; }),
                    note: notes.length ? _t('일부 명령 생략 — ', 'Some commands skipped — ') + notes.join(' / ') : '' });
            }
        }
        if (natives.length) sheets.push({ id: 'native', title: '🖥 ' + _t('연결 프로그램으로 ', 'Open externally ') + natives.length, kind: 'native', natives: natives });
        return sheets;
    };

    // ───────────────────────── 창 ─────────────────────────
    var OV = 'pcbv-overlay';
    var ST = window._pcbvState = { sheets: [], cur: 0, off: {}, dark: true, s: 1, tx: 0, ty: 0, title: '' };
    var BTN = function (kind) { return window._uiBtnStyle ? window._uiBtnStyle(kind) : 'padding:0 9px; height:22px; border:1px solid #cfd8e3; border-radius:6px; background:#fff; cursor:pointer;'; };
    var PILL = function (on) { return window._uiPillStyle ? window._uiPillStyle(on) : ''; };
    var ensureStyle = function () {
        if (document.getElementById('pcbv-style')) return;
        var s = document.createElement('style'); s.id = 'pcbv-style';
        s.textContent = [
            '#pcbv-canvas{position:relative;flex:1;min-height:0;overflow:hidden;cursor:grab;background:#fff;}',
            '#pcbv-canvas.dark{background:#111;}',
            '#pcbv-canvas.grabbing{cursor:grabbing;}',
            '#pcbv-stage{position:absolute;left:0;top:0;transform-origin:0 0;}',
            '#pcbv-stage svg{display:block;}',
            '#pcbv-canvas .pcbv-clear{fill:#fff !important;stroke:#fff !important;}',
            '#pcbv-canvas.dark .pcbv-clear{fill:#111 !important;stroke:#111 !important;}',
            '#pcbv-canvas:not(.dark) [data-kind="dxf"] g[data-l]{}',
            '#pcbv-box .pcbv-lay{display:flex;align-items:center;gap:6px;padding:4px 10px;font-size:12px;cursor:pointer;border-bottom:1px solid var(--ui-cell-line,#eef1f4);}',
            '#pcbv-box .pcbv-lay.off{opacity:.45;}',
            '#pcbv-box .pcbv-lay .sw{width:12px;height:12px;border-radius:3px;flex-shrink:0;border:1px solid rgba(0,0,0,.25);}',
            '#pcbv-box .pcbv-lay .nm{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}',
            '#pcbv-box .pcbv-lay .ct{color:#888;font-size:11px;}',
            '#pcbv-box .pcbv-drop{border:2px dashed var(--ui-cell-line,#cfd8e3);border-radius:8px;padding:28px 16px;text-align:center;color:#888;font-size:12.5px;line-height:1.8;margin:18px;}',
            '#pcbv-box .pcbv-nat{padding:8px 12px;border-bottom:1px solid var(--ui-cell-line,#e3e8ee);font-size:12.5px;display:flex;gap:8px;align-items:center;}'
        ].join('\n');
        document.head.appendChild(s);
    };
    var ensureModal = function () {
        var ov = document.getElementById(OV); if (ov) return ov;
        ensureStyle();
        ov = document.createElement('div'); ov.id = OV;
        ov.style.cssText = 'display:none; position:fixed; inset:0; z-index:9500; pointer-events:none; background:none;';
        var ib = 'background:var(--modal-icon-bg); border:1px solid var(--modal-icon-border); color:var(--modal-icon-text); border-radius:6px; cursor:pointer; width:28px; height:28px;';
        ov.innerHTML = '<div id="pcbv-box" style="pointer-events:all; position:fixed; left:50%; top:6%; transform:translateX(-50%); width:min(1200px,96vw); height:84vh; display:flex; flex-direction:column; background:#fff; border:1px solid #a3d9e0; border-radius:10px; box-shadow:0 8px 28px rgba(0,0,0,.18); overflow:hidden;">'
            + '<div id="pcbv-drag" style="flex-shrink:0; display:flex; align-items:center; justify-content:space-between; gap:10px; padding:13px 18px; background:#e0f5f7; border-bottom:1px solid #a3d9e0; color:#00707d; font-weight:bold; font-size:15px; cursor:grab;">'
            + '<span id="pcbv-title" style="white-space:nowrap; overflow:hidden; text-overflow:ellipsis;"></span>'
            + '<span style="display:flex; gap:6px; flex-shrink:0;">'
            + '<button onclick="document.getElementById(\'pcbv-file\').click()" title="' + _esc(_t('이 PC 의 파일을 골라 보기만 (저장 안 됨 — 저장은 ➕ 추가 창의 파일 올리기)', 'View local files only (not saved)')) + '" style="' + ib + ' width:auto; padding:0 10px; font-size:12.5px; font-weight:600;">📂 ' + _esc(_t('파일 보기', 'View file')) + '</button>'
            + '<button onclick="window.pcbViewerClose()" title="' + _esc(_t('닫기', 'Close')) + '" style="' + ib + ' font-size:16px;">✕</button></span></div>'
            + '<div style="flex:1; min-height:0; display:flex;">'
            + '<div id="pcbv-left" style="width:clamp(190px, 28%, 270px); flex-shrink:0; display:flex; flex-direction:column; border-right:1px solid var(--ui-cell-line,#e3e8ee); min-height:0; overflow:auto;"></div>'
            + '<div id="pcbv-right" style="flex:1; min-width:0; display:flex; flex-direction:column; min-height:0;"></div>'
            + '</div><input type="file" id="pcbv-file" multiple style="display:none"></div>';
        document.body.appendChild(ov);
        var fi = ov.querySelector('#pcbv-file');
        fi.addEventListener('change', function () { var fs = Array.prototype.slice.call(fi.files || []); fi.value = ''; if (fs.length) addLocal(fs); });
        var box = ov.querySelector('#pcbv-box');
        box.addEventListener('dragover', function (e) { e.preventDefault(); e.stopPropagation(); });
        box.addEventListener('drop', function (e) { e.preventDefault(); e.stopPropagation(); var fs = Array.prototype.slice.call((e.dataTransfer && e.dataTransfer.files) || []); if (fs.length) addLocal(fs); });
        if (window._makeDraggable) { try { window._makeDraggable('pcbv-box', 'pcbv-drag'); } catch (e) { /* 틀 실패가 기능을 막지 않게 */ } }
        if (window._bindClickToFront) { try { window._bindClickToFront(OV); } catch (e) { /* 〃 */ } }
        return ov;
    };
    var addLocal = async function (fs) {
        var items = await expand(fs.map(function (f) { return { name: f.name, blob: f, local: true }; }));
        var sh = buildSheets(items, 'local');
        sh.forEach(function (s) { s.id += ':local'; s.title += ' · ' + _t('이 PC', 'local'); });
        ST.sheets = ST.sheets.concat(sh); ST.cur = Math.max(0, ST.sheets.length - sh.length); ST.off = {};
        renderAll(true);
    };
    var cur = function () { return ST.sheets[ST.cur]; };
    var offOf = function (sh) {   // 처음 볼 때는 파일이 꺼 둔 레이어(DXF)·기본으로 끄는 종류(페이스트·패드 마스터)를 끈 채로
        if (!sh) return {};
        if (!ST.off[sh.id]) { var o = {}; (sh.layers || []).forEach(function (L) { if (L.off) o[L.li] = true; }); ST.off[sh.id] = o; }
        return ST.off[sh.id];
    };
    var applyLayers = function () {
        var sh = cur(), st = document.getElementById('pcbv-laystyle'); if (!st) return;
        var off = offOf(sh);
        st.textContent = Object.keys(off).filter(function (k) { return off[k]; }).map(function (k) { return '#pcbv-stage g[data-l="' + k + '"]{display:none;}'; }).join('');
    };
    var applyXf = function () {
        var stg = document.getElementById('pcbv-stage'); if (stg) stg.style.transform = 'translate(' + ST.tx + 'px,' + ST.ty + 'px) scale(' + ST.s + ')';
        var lb = document.getElementById('pcbv-zoom'); if (lb && cur() && cur().w) lb.textContent = Math.round(ST.s * 100) + '%';
    };
    // 맞춤 = **지금 보이는 것**에 — 실제 파일 실측: Altium 거버는 네 귀퉁이에 맞춤 십자(보드 밖 25mm)를, DXF 는 꺼 둔 레이어에
    //   먼 글자를 둬서 그림 전체에 맞추면 보드가 점만 했다. 거버는 외곽 레이어가 켜져 있으면 그 테두리에 맞춘다.
    var visibleBox = function (sh) {
        var svg = document.querySelector('#pcbv-stage svg'); if (!svg || !svg.getBBox) return null;
        var vb = (svg.getAttribute('viewBox') || '').split(/\s+/).map(Number); if (vb.length !== 4) return null;
        // ⚠️ 루트 svg 의 getBBox 는 쓰지 않는다 — DXF 그림엔 전체 크기 흰 바탕 사각형이 있다(실측). 켜진 레이어 묶음만 합친다.
        var off = offOf(sh), b = null;
        var boxOf = function (g) { try { var r = g.getBBox(); return (r.width || r.height) ? { x: r.x, y: r.y, x2: r.x + r.width, y2: r.y + r.height, a: r.width * r.height } : null; } catch (e) { return null; } };
        var join = function (r) { if (!r) return; b = b ? { x: Math.min(b.x, r.x), y: Math.min(b.y, r.y), x2: Math.max(b.x2, r.x2), y2: Math.max(b.y2, r.y2) } : r; };
        if (sh.kind === 'gerber') {   // 외곽 레이어가 여럿이면(GM·GM1) 가장 작은 것 — 기구 레이어엔 맞춤 십자가 같이 있다
            var best = null;
            (sh.layers || []).forEach(function (L) { if (!L.outline || off[L.li]) return; var g = svg.querySelector('g[data-l="' + L.li + '"]'), r = g && boxOf(g); if (r && (!best || r.a < best.a)) best = r; });
            join(best);
        }
        if (!b) (sh.layers || []).forEach(function (L) { if (off[L.li]) return; var g = svg.querySelector('g[data-l="' + L.li + '"]'); if (g) join(boxOf(g)); });
        if (!b) return null;
        var k = sh.w / vb[2], pad = Math.max(b.x2 - b.x, b.y2 - b.y) * 0.03;
        return { x: (b.x - pad - vb[0]) * k, y: (b.y - pad - vb[1]) * k, w: (b.x2 - b.x + pad * 2) * k, h: (b.y2 - b.y + pad * 2) * k };
    };
    var fit = function () {
        var sh = cur(), cv = document.getElementById('pcbv-canvas'); if (!sh || !sh.w || !cv) return;
        var cw = cv.clientWidth || 800, ch = cv.clientHeight || 500, bx = visibleBox(sh) || { x: 0, y: 0, w: sh.w, h: sh.h };
        ST.s = Math.min(P.zoomMax, Math.min(cw / Math.max(bx.w, 1e-6), ch / Math.max(bx.h, 1e-6)) * 0.96);
        ST.tx = (cw - bx.w * ST.s) / 2 - bx.x * ST.s; ST.ty = (ch - bx.h * ST.s) / 2 - bx.y * ST.s; applyXf();
    };
    var zoomAt = function (k, cx, cy) {
        var ns = Math.max(0.02, Math.min(P.zoomMax, ST.s * k)); k = ns / ST.s;
        ST.tx = cx - (cx - ST.tx) * k; ST.ty = cy - (cy - ST.ty) * k; ST.s = ns; applyXf();
    };
    var renderLeft = function () {
        var el = document.getElementById('pcbv-left'), sh = cur(); if (!el) return;
        var h = '';
        if (ST.sheets.length > 1) h += '<div style="padding:8px 10px; display:flex; flex-wrap:wrap; gap:4px; border-bottom:1px solid var(--ui-cell-line,#e3e8ee);">' + ST.sheets.map(function (s, i) {
            return '<button data-pcbv-sheet="' + i + '" title="' + _esc(s.title) + '" style="' + PILL(i === ST.cur) + ' max-width:100%; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">' + _esc(s.title) + '</button>';
        }).join('') + '</div>';
        if (sh && sh.layers && sh.layers.length) {
            var off = offOf(sh);
            h += '<div style="padding:6px 10px; font-size:11.5px; color:#888; display:flex; gap:6px; align-items:center;">🗂 ' + _esc(_t('레이어 ', 'Layers ')) + (sh.layers.length - Object.keys(off).filter(function (k) { return off[k]; }).length) + '/' + sh.layers.length
                + '<span style="flex:1"></span><a href="javascript:void(0)" data-pcbv-all="1">' + _esc(_t('전체 켜기', 'All on')) + '</a><a href="javascript:void(0)" data-pcbv-all="0">' + _esc(_t('끄기', 'Off')) + '</a></div>';
            h += sh.layers.map(function (L) {
                return '<div class="pcbv-lay' + (off[L.li] ? ' off' : '') + '" data-pcbv-lay="' + L.li + '" title="' + _esc(L.name + (L.sub ? ' — ' + L.sub : '') + ' · ' + _t('누르면 켜고 끄기', 'click to toggle')) + '">'
                    + '<span class="sw" style="background:' + _esc(L.color) + ';"></span><span class="nm">' + _esc(L.sub ? L.sub + ' · ' + L.name : L.name) + '</span><span class="ct">' + (off[L.li] ? '⊘' : (L.n != null ? L.n : '')) + '</span></div>';
            }).join('');
        } else if (!ST.sheets.length) {
            h += '<div style="padding:24px 10px; text-align:center; color:#999; font-size:12.5px;">' + _esc(_t('볼 수 있는 파일이 없습니다', 'No viewable files')) + '</div>';
        }
        el.innerHTML = h;
    };
    var renderRight = function (refit) {
        var el = document.getElementById('pcbv-right'), sh = cur(); if (!el) return;
        if (!sh) {
            el.innerHTML = '<div class="pcbv-drop">🔌 ' + _esc(_t('거버(.gbr·.gtl… / 드릴 .drl)·zip · DXF · PADS ASCII(.asc) 파일을 여기에 끌어다 놓으면 봅니다(보기만 — 저장 안 됨).', 'Drop Gerber/drill/zip, DXF or PADS ASCII files here to view (not saved).'))
                + '<br>' + _esc(_t('부품에 저장하려면 비교표 ➕ 추가 창(수정)에서 📎 파일 올리기 — 그 뒤 Picture 칸의 🔍 로 엽니다.', 'To keep files, upload them in the part edit window, then open with 🔍 in the Picture row.')) + '</div>';
            return;
        }
        if (sh.kind === 'native') {
            el.innerHTML = '<div style="padding:10px 14px; font-size:12.5px; color:#555; border-bottom:1px solid var(--ui-cell-line,#e3e8ee);">🖥 ' + _esc(_t('아래 파일은 브라우저가 그릴 수 없는 원본 형식입니다. 연결 프로그램(PADS·CAD 뷰어)으로 여세요. PADS 는 File ▸ Export 의 ASCII(.asc), 아트워크는 거버로 내보내 올리면 여기서 보입니다.', 'These are native formats the browser cannot draw. Open them with the local app, or export PADS ASCII (.asc) / Gerber to view here.')) + '</div>'
                + sh.natives.map(function (n, i) {
                    var can = !!(n.src && n.src.nasFolder && n.src.nasName && window._dsOpenNative);
                    return '<div class="pcbv-nat"><span style="flex:1; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;" title="' + _esc(n.name) + '">📄 ' + _esc(n.name) + '</span><span style="color:#888; font-size:11.5px;">' + _esc(n.why || '') + '</span>'
                        + (can ? '<button data-pcbv-native="' + i + '" style="' + BTN() + '">🖥 ' + _esc(_t('열기', 'Open')) + '</button>' : '') + '</div>';
                }).join('');
            return;
        }
        el.innerHTML = '<div style="flex-shrink:0; display:flex; flex-wrap:wrap; gap:4px; align-items:center; padding:6px 10px; border-bottom:1px solid var(--ui-cell-line,#e3e8ee); font-size:12px;">'
            + '<button data-pcbv-act="zoom-" title="' + _esc(_t('축소', 'Zoom out')) + '" style="' + BTN() + '">－</button>'
            + '<span id="pcbv-zoom" style="color:#555; min-width:38px; text-align:center;"></span>'
            + '<button data-pcbv-act="zoom+" title="' + _esc(_t('확대', 'Zoom in')) + '" style="' + BTN() + '">＋</button>'
            + '<button data-pcbv-act="fit" title="' + _esc(_t('창에 맞춤 — 휠 = 커서 자리 확대 · 끌기 = 이동 · 가운데 버튼 두 번 = 맞춤', 'Fit — wheel = zoom at cursor · drag = pan · middle double-click = fit')) + '" style="' + BTN() + '">' + _esc(_t('맞춤', 'Fit')) + '</button>'
            + '<button data-pcbv-act="dark" title="' + _esc(_t('검은 배경 ↔ 흰 배경', 'Dark ↔ light background')) + '" style="' + PILL(ST.dark) + '">◐ ' + _esc(_t('검은 배경', 'Dark')) + '</button>'
            + '<button data-pcbv-act="png" title="' + _esc(_t('지금 켜 둔 레이어·배경 그대로 그림(PNG)으로 저장', 'Save as PNG (visible layers)')) + '" style="' + BTN() + '">🖼 PNG</button>'
            + (sh.src && sh.src.nasFolder ? '<button data-pcbv-act="open" title="' + _esc(_t('연결 프로그램으로 열기', 'Open with the local app')) + '" style="' + BTN() + '">🖥 ' + _esc(_t('열기', 'Open')) + '</button>' : '')
            + '<span id="pcbv-xy" style="color:#888; margin-left:6px; font-variant-numeric:tabular-nums;"></span>'
            + (sh.note ? '<span style="color:#888; font-size:11px; margin-left:auto; max-width:45%; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;" title="' + _esc(sh.note) + '">ⓘ ' + _esc(sh.note) + '</span>' : '')
            + '</div>'
            + '<div id="pcbv-canvas" data-kind="' + sh.kind + '" class="' + (ST.dark ? 'dark' : '') + '"><style id="pcbv-laystyle"></style><div id="pcbv-stage">' + sh.svg + '</div></div>';
        if (sh.kind === 'dxf') {   // DXF 는 흰 바탕 검은 선으로 만들어져 있어 검은 배경에선 선 색을 뒤집는다
            var svgEl = el.querySelector('#pcbv-stage svg'); if (svgEl) svgEl.style.filter = ST.dark ? 'invert(1) hue-rotate(180deg)' : '';
            var cvd = el.querySelector('#pcbv-canvas'); if (cvd && ST.dark) cvd.style.background = '#000';
        }
        wireCanvas();
        applyLayers();
        if (refit !== false) requestAnimationFrame(fit); else applyXf();
    };
    var renderAll = function (refit) {
        var tt = document.getElementById('pcbv-title'); if (tt) tt.textContent = '🔌 ' + _t('회로·PCB 뷰어', 'Circuit / PCB viewer') + (ST.title ? ' — ' + ST.title : '');
        renderLeft(); renderRight(refit);
    };
    var toMm = function (cx, cy) {
        var sh = cur(); if (!sh || !sh.geo) return null;
        var px = (cx - ST.tx) / ST.s, py = (cy - ST.ty) / ST.s;
        if (sh.kind === 'dxf') return { x: sh.geo.minX + px / sh.w * sh.geo.w, y: sh.geo.minY + sh.geo.h - py / sh.h * sh.geo.h, u: sh.geo.units || '' };
        return { x: sh.geo.minX + px / sh.w * sh.geo.w, y: sh.geo.minY + sh.geo.h - py / sh.h * sh.geo.h, u: 'mm' };
    };
    var wireCanvas = function () {
        var cv = document.getElementById('pcbv-canvas'); if (!cv) return;
        cv.addEventListener('wheel', function (e) { e.preventDefault(); var r = cv.getBoundingClientRect(); zoomAt(e.deltaY < 0 ? 1.2 : 1 / 1.2, e.clientX - r.left, e.clientY - r.top); }, { passive: false });
        var drag = null, lastMid = 0;
        cv.addEventListener('mousedown', function (e) {
            if (e.button === 1) { var now = Date.now(); if (now - lastMid < 400) { e.preventDefault(); fit(); lastMid = 0; return; } lastMid = now; }
            drag = { x: e.clientX, y: e.clientY, tx: ST.tx, ty: ST.ty }; cv.classList.add('grabbing'); e.preventDefault();
        });
        cv.addEventListener('mousemove', function (e) {
            var r = cv.getBoundingClientRect(), p = toMm(e.clientX - r.left, e.clientY - r.top), xy = document.getElementById('pcbv-xy');
            if (xy && p) xy.textContent = 'X ' + p.x.toFixed(3) + '  Y ' + p.y.toFixed(3) + (p.u ? ' ' + p.u : '');
        });
        var mv = function (e) { if (!drag) return; ST.tx = drag.tx + e.clientX - drag.x; ST.ty = drag.ty + e.clientY - drag.y; applyXf(); };
        var up = function () { if (!drag) return; drag = null; cv.classList.remove('grabbing'); };
        window.addEventListener('mousemove', mv); window.addEventListener('mouseup', up);
    };
    var savePng = function () {
        var sh = cur(); if (!sh || !sh.svg) return;
        var off = offOf(sh), holder = document.createElement('div'); holder.innerHTML = sh.svg;
        var svg = holder.firstChild;
        Object.keys(off).forEach(function (k) { if (off[k]) { var g = svg.querySelector('g[data-l="' + k + '"]'); if (g) g.remove(); } });
        var bg = ST.dark ? '#111' : '#fff';
        svg.querySelectorAll('.pcbv-clear').forEach(function (n) { n.setAttribute('fill', bg); n.setAttribute('stroke', bg); });
        var data = new XMLSerializer().serializeToString(svg), img = new Image();
        img.onload = function () {
            var c = document.createElement('canvas'); c.width = sh.w; c.height = sh.h; var g = c.getContext('2d');
            g.fillStyle = sh.kind === 'dxf' ? '#fff' : bg; g.fillRect(0, 0, c.width, c.height);
            if (sh.kind === 'dxf' && ST.dark) { g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height); g.filter = 'invert(1) hue-rotate(180deg)'; g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); }
            g.drawImage(img, 0, 0);
            c.toBlob(function (b) { var a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = (ST.title || 'pcb').replace(/[\\\/:*?"<>|]/g, '_') + '_' + (sh.title || '').replace(/[^\w가-힣.-]+/g, '_') + '.png'; document.body.appendChild(a); a.click(); a.remove(); }, 'image/png');
        };
        img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(data);
    };
    document.addEventListener('click', function (e) {
        var t = e.target && e.target.closest ? e.target.closest('#pcbv-box [data-pcbv-sheet],#pcbv-box [data-pcbv-lay],#pcbv-box [data-pcbv-all],#pcbv-box [data-pcbv-act],#pcbv-box [data-pcbv-native]') : null;
        if (!t) return;
        var sh = cur();
        if (t.hasAttribute('data-pcbv-sheet')) { ST.cur = +t.getAttribute('data-pcbv-sheet'); renderAll(true); return; }
        if (t.hasAttribute('data-pcbv-lay')) { var o = ST.off[sh.id] = ST.off[sh.id] || {}, k = t.getAttribute('data-pcbv-lay'); o[k] = !o[k]; renderLeft(); applyLayers(); return; }
        if (t.hasAttribute('data-pcbv-all')) { var all = t.getAttribute('data-pcbv-all') === '1', o2 = ST.off[sh.id] = {}; if (!all) sh.layers.forEach(function (L) { o2[L.li] = true; }); renderLeft(); applyLayers(); return; }
        if (t.hasAttribute('data-pcbv-native')) { var n = sh.natives[+t.getAttribute('data-pcbv-native')]; if (n && n.src) window._dsOpenNative(n.src.nasFolder, n.src.nasName); return; }
        var a = t.getAttribute('data-pcbv-act'), cv = document.getElementById('pcbv-canvas'), w = cv ? cv.clientWidth : 800, h = cv ? cv.clientHeight : 500;
        if (a === 'zoom+') zoomAt(1.25, w / 2, h / 2);
        else if (a === 'zoom-') zoomAt(1 / 1.25, w / 2, h / 2);
        else if (a === 'fit') fit();
        else if (a === 'dark') { ST.dark = !ST.dark; try { localStorage.setItem('gantt_pcbv_dark', ST.dark ? '1' : '0'); } catch (e2) { /* 무시 */ } renderRight(false); }
        else if (a === 'png') savePng();
        else if (a === 'open' && sh.src && window._dsOpenNative) window._dsOpenNative(sh.src.nasFolder, sh.src.nasName);
    });
    document.addEventListener('keydown', function (e) {
        var ov = document.getElementById(OV); if (!ov || ov.style.display === 'none') return;
        if (e.key === 'Escape' && !/INPUT|TEXTAREA|SELECT/.test((e.target && e.target.tagName) || '')) window.pcbViewerClose();
    });
    try { ST.dark = localStorage.getItem('gantt_pcbv_dark') !== '0'; } catch (e) { /* 무시 */ }

    // 열기 — files: [{name, url|blob, nasFolder?, nasName?}], opts: {title, focus(파일 이름)}
    window.pcbViewerOpen = async function (files, opts) {
        opts = opts || {};
        var ov = ensureModal(); ov.style.display = 'block';
        if (window.bringModalToFront) { try { window.bringModalToFront(OV); } catch (e) { /* 무시 */ } }
        ST.title = opts.title || ''; ST.sheets = []; ST.cur = 0; ST.off = {};
        var right = document.getElementById('pcbv-right');
        renderLeft();
        if (right) right.innerHTML = '<div style="padding:24px 10px; text-align:center; color:#999; font-size:12.5px;">⏳ ' + _esc(_t('파일 읽는 중…', 'Reading files…')) + '</div>';
        var tt = document.getElementById('pcbv-title'); if (tt) tt.textContent = '🔌 ' + _t('회로·PCB 뷰어', 'Circuit / PCB viewer') + (ST.title ? ' — ' + ST.title : '');
        var items = await expand(files || []);
        ST.sheets = buildSheets(items, ST.title);
        if (opts.focus) {
            var fx = opts.focus, hit = -1;
            ST.sheets.forEach(function (s, i) { if (hit < 0 && ((s.id.indexOf(fx) >= 0) || (s.kind === 'gerber' && (GERBER_EXT.test(fx) || DRILL_EXT.test(fx) || /\.zip$/i.test(fx))) || (s.kind === 'native' && s.natives.some(function (n) { return n.name === fx; })))) hit = i; });
            if (hit >= 0) ST.cur = hit;
        }
        renderAll(true);
        window._pcbvLastOpen = { sheets: ST.sheets.length, items: items.length };
        return ST.sheets;
    };
    window.pcbViewerClose = function () { var ov = document.getElementById(OV); if (ov) ov.style.display = 'none'; };

    // ───────────────────────── PARTS 입구 ─────────────────────────
    var isViewable = function (f) { var n = String((f && (f.name || f.nasName)) || ''); return VIEW_EXT.test(n) || NATIVE_ONLY.test(n); };
    window._pcbvIsViewable = isViewable;
    var fileRef = function (f) { return { name: f.name || f.nasName, url: f.data, nasFolder: f.nasFolder, nasName: f.nasName }; };
    // 비교표 Picture 칸의 파일 옆 🔍 — js/22e 가 부른다
    window._pcbvLinkHtml = function (type, i, f) {
        if (!isViewable(f) || localStorage.getItem('gantt_pcbv_off') === '1') return '';
        return ' <a href="javascript:void(0)" data-pcbv-open="' + _esc(type) + '|' + i + '|' + _esc(f.name || f.nasName || '') + '" title="' + _esc(_t('회로·PCB 뷰어로 보기', 'Open in the circuit/PCB viewer')) + '" style="text-decoration:none;">🔍</a>';
    };
    window.pcbViewerOpenPart = function (type, i, focus) {
        var es = (window._epRenderedEntries || {})[type] || [], e = es[i];
        if (!e) return;
        var fs = (e.files || []).filter(isViewable).map(fileRef);
        return window.pcbViewerOpen(fs, { title: e.model, focus: focus });
    };
    // 헤더 단추 — 지금 비교표에 고른 부품들의 볼 수 있는 파일을 전부
    window.pcbViewerOpenType = function (type) {
        var es = ((window._epRenderedEntries || {})[type] || []).filter(Boolean), fs = [];
        es.forEach(function (e) { (e.files || []).filter(isViewable).forEach(function (f) { fs.push(fileRef(f)); }); });
        var lab = (window.ELEC_PART_TYPES && window.ELEC_PART_TYPES[type] && window.ELEC_PART_TYPES[type].label) || type;
        if (es.length === 1) return window.pcbViewerOpen(fs, { title: es[0].model });
        // 부품이 여럿이면 부품마다 따로 읽어 시트를 이어 붙인다(거버가 부품끼리 섞이지 않게)
        var ov = ensureModal(); ov.style.display = 'block';
        return (async function () {
            ST.title = lab; ST.sheets = []; ST.cur = 0; ST.off = {}; renderLeft();
            for (var k = 0; k < es.length; k++) {
                var its = await expand((es[k].files || []).filter(isViewable).map(fileRef)), sh = buildSheets(its, es[k].model);
                sh.forEach(function (s) { s.id += ':' + k; s.title = String(es[k].model).split('_')[0] + ' · ' + s.title; });
                ST.sheets = ST.sheets.concat(sh);
            }
            renderAll(true); return ST.sheets;
        })();
    };
    document.addEventListener('click', function (e) {
        var a = e.target && e.target.closest ? e.target.closest('[data-pcbv-open]') : null; if (!a) return;
        e.preventDefault();
        var p = a.getAttribute('data-pcbv-open').split('|');
        window.pcbViewerOpenPart(p[0], +p[1], p.slice(2).join('|'));
    });
    var addHeaderBtns = function () {
        if (localStorage.getItem('gantt_pcbv_off') === '1') return;
        (P.types || []).forEach(function (type) {
            var span = document.getElementById('eh-' + type + '-btns'); if (!span || span.querySelector('[data-pcbv-hdr]')) return;
            var b = document.createElement('button');
            b.className = 'concept-add-row-btn'; b.setAttribute('data-pcbv-hdr', type);
            b.style.cssText = 'margin:0 0 0 6px; background:#e0f5f7; color:#00707d; border:none;';
            b.title = _t('고른 부품의 회로·PCB 파일(거버·드릴·DXF·PADS)을 창에서 보기', 'View circuit/PCB files (Gerber, drill, DXF, PADS) of the selected parts');
            b.textContent = '🔌 ' + _t('회로·PCB', 'Circuit/PCB');
            b.onclick = function () { window.pcbViewerOpenType(type); };
            var grp = span.querySelector('.btn-group');
            span.insertBefore(b, grp || null);
        });
    };
    addHeaderBtns();
    setTimeout(addHeaderBtns, 1500);   // js/50 가 구분 화면을 늦게 복제하는 경우
    if (window.MODAL_FIT_WIDE && window.MODAL_FIT_WIDE.indexOf('pcbv-box') < 0) window.MODAL_FIT_WIDE.push('pcbv-box');
    if (window.PAGE_PARK_MODALS && window.PAGE_PARK_MODALS.indexOf(OV) < 0) window.PAGE_PARK_MODALS.push(OV);
})();
