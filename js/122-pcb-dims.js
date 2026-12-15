// 📏 회로 3D 의 치수 — 기구 설계에 쓸 수 있게 (2026-12-15 사용자 요청 "의미있는 치수로 기구 설계에 사용하고 싶은데 방법 없어?", "COIL 같은 건 BOM 에 치수가 있는데 참조하면 좋겠다")
//   부품 하나의 크기는 네 단계 중 가장 믿을 만한 것으로 정하고 **어디서 왔는지 늘 같이 보여 준다**:
//     fix 확정(사람이 승인원·제조사 도면을 보고 넣은 값, 자재코드별 팀 공용) → bom BOM 내역에 적힌 치수(15X15X8 · 8X11.5 · BGA(14X14X1.06)) →
//     pkg 규격 패키지의 최대 높이(SOIC-8 1.75 …) → est 어림(종류 대표값 — 기구 설계에 쓰면 안 됨).
//   내보내기는 STEP(AP214) — 판(외곽·구멍) + 부품마다 솔리드 하나, 이름에 부품 번호·코드·출처. 라이브러리 없이 글로 쓴다.
(function () {
    'use strict';
    var D = window.PCB_DIMS = window.PCB_DIMS || {
        store: 'App_Config/PcbPartDims.json',
        holeMin: 2.0,      // 이 지름(mm) 이상인 구멍만 판에 뚫는다(나사·가이드) — 비아·부품 다리 구멍은 뺀다
        src: {
            fix: { ko: '확정', en: 'Confirmed', c: '#2b8a3e', rgb: [0.35, 0.62, 0.38] }, bom: { ko: 'BOM 치수', en: 'BOM size', c: '#1971c2', rgb: [0.36, 0.5, 0.68] },
            pkg: { ko: '규격 최대', en: 'Package max', c: '#5f6b76', rgb: [0.45, 0.47, 0.5] }, est: { ko: '어림', en: 'Estimate', c: '#d9480f', rgb: [0.93, 0.5, 0.2] }
        },
        // 칩 — mm 코드 → [긴 쪽, 짧은 쪽, 저항 최대 높이, MLCC 최대 높이]
        chip: { '0603': [0.6, 0.3, 0.26, 0.33], '1005': [1, 0.5, 0.4, 0.55], '1608': [1.6, 0.8, 0.55, 0.9], '2012': [2, 1.25, 0.6, 1.45], '3216': [3.2, 1.6, 0.65, 1.8], '3225': [3.2, 2.5, 0.65, 2.8], '4532': [4.5, 3.2, 0.65, 3.2], '5025': [5, 2.5, 0.65, 2.8], '6332': [6.3, 3.2, 0.65, 3.2] },
        // 패키지 이름 → 최대 높이(JEDEC·일반 규격). 위에서부터 처음 맞는 것
        pkg: [
            { re: 'TSOT-?23|TSOT-?26', h: 1.0 }, { re: 'SOT-?23F?-?[568]|SOT-?25|SOT-?26|SOT-?23_?[568]L', h: 1.45 }, { re: 'SOT-?23', h: 1.12 }, { re: 'SOT-?223', h: 1.8 }, { re: 'SOT-?89', h: 1.6 }, { re: 'SOT-?3[26]3', h: 1.1 },
            { re: 'SOD-?123', h: 1.35 }, { re: 'SOD-?323', h: 1.1 }, { re: 'SOD-?523', h: 0.77 }, { re: 'DO-?214AC|\\bSMA\\b', h: 2.44 }, { re: 'DO-?214AA|\\bSMB\\b', h: 2.5 }, { re: 'DO-?214AB|\\bSMC\\b', h: 2.62 },
            { re: 'D2PAK|TO-?263', h: 4.83 }, { re: 'DPAK|TO-?252', h: 2.4 }, { re: 'TSSOP|\\bMSOP', h: 1.2 }, { re: '\\bSSOP', h: 2.0 }, { re: 'SOIC|\\bSOP-?\\d|\\bSO-?\\d|\\d-?SOIC', h: 1.75 },
            { re: 'TQFP', h: 1.2 }, { re: 'QFP', h: 1.6 }, { re: 'DFN-?1006', h: 0.55 }, { re: 'DFN-?2510', h: 0.65 }, { re: 'QFN|VSON|\\bDFN|WSON', h: 1.0 }
        ]
    };
    var _t = function (ko, en) { return window._currentLang === 'en' ? en : ko; };
    var _esc = function (s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); };
    var srcName = function (k) { var s = D.src[k] || D.src.est; return _t(s.ko, s.en); };
    var mm = function (v) { return v == null ? '' : String(Math.round(v * 100) / 100); };

    // BOM 내역 → 치수. 내역1 이 40자에서 잘리면 끝에 '=' 이 붙고 내역2 로 이어진다
    window._pcbDescDims = function (desc, grp) {
        var s = String(desc || '').replace(/=\s*/g, ''), g = String(grp || ''), m, head = (/^\s*([A-Z][A-Z_\- ]*)/i.exec(s) || ['', ''])[1].trim().toUpperCase();
        if (/^PCB\b/.test(head)) { m = /,(\d(?:\.\d+)?)T\b/i.exec(s); return m ? { pcb: +m[1] } : null; }
        if (/^(CON|JACK)\b/.test(head)) return null;   // 커넥터 내역의 숫자는 핀·간격이다
        var n = '(\\d{1,2}(?:\\.\\d+)?)', x = '\\s*[xX×*]\\s*';
        if (/^CAP\b/.test(head)) {   // 원통형 — 지름 × 높이(앞이 지름). 5.0X5.9 · 8X11.5 · 10X16
            m = new RegExp('(?:^|[,( ])' + n + x + n + '(?=[,) ]|$)').exec(s);
            return m && +m[1] >= 3 && +m[2] >= 3 ? { l: +m[1], w: +m[1], h: +m[2], dia: +m[1], round: /^\s*CAP\s*>\s*D/i.test(s) } : null;
        }
        if ((m = new RegExp('(?:^|[,( ])' + n + x + n + '(?:' + x + '|\\.(?=\\d\\.\\d))' + n + 'T?(?=[,)\\- ]|$)').exec(s))) return { l: Math.max(+m[1], +m[2]), w: Math.min(+m[1], +m[2]), h: +m[3] };
        // 칩 코드 — 크기는 규격, 높이는 규격 최대
        if ((m = /(?:^|[,_ ])(0603|1005|1608|2012|3216|3225|4532|5025|6332)(?=[,_ ]|$)/.exec(s))) {
            var c = D.chip[m[1]], res = /^RES/.test(head) || /RESIST/i.test(g), ml = /^(MLCC|FLT|BEAD|INDU)/.test(head);
            return { l: c[0], w: c[1], pkgH: res ? c[2] : ml ? c[3] : null };
        }
        if ((m = new RegExp('(?:^|[,( ])' + n + x + n + '(?=[,)\\- ]|$)').exec(s)) && +m[1] >= 1 && +m[2] >= 1) return { l: Math.max(+m[1], +m[2]), w: Math.min(+m[1], +m[2]) };
        return null;
    };
    var pkgH = function (txt) { var r = D.pkg.filter(function (p) { return new RegExp(p.re, 'i').test(txt); })[0]; return r ? r.h : null; };

    // 부품의 확정값 열쇠 — 자재코드가 있으면 코드, 없으면 부품 이름(도면의 값)
    window._pcbDimKey = function (part, bom) { return bom && bom.code ? String(bom.code) : String(part.val || part.foot || '').trim().toUpperCase().slice(0, 60); };
    var _fix = null, _fixAt = 0;
    window._pcbDimsLoad = async function (force) {
        if (_fix && !force && Date.now() - _fixAt < 60000) return _fix;
        if (!window.nasAppFile) return (_fix = _fix || {});
        try { var j = await window.nasAppFile.get(D.store, { json: true }); _fix = (j && j.items) || {}; _fixAt = Date.now(); }
        catch (e) { if (!_fix) _fix = {}; if (window._issueLog) { try { window._issueLog({ kind: 'pcb-dims-read', msg: String(e && e.message || e) }); } catch (e2) { /* 무시 */ } } }
        return _fix;
    };
    // 하나를 고친다 — 쓰기 직전에 다시 읽어 남이 넣은 값을 안 지운다. 못 읽으면 안 쓴다
    window._pcbDimsSave = async function (key, val) {
        if (!window.nasAppFile) throw new Error(_t('NAS 에 연결돼 있지 않습니다', 'NAS is not connected'));
        var j = await window.nasAppFile.get(D.store, { json: true });   // 없으면 null, 읽기 실패면 던진다
        var items = (j && j.items) || {};
        if (val) items[key] = Object.assign({}, val, { by: window._appUserKey || window._nasAccount || '', at: new Date().toISOString() }); else delete items[key];
        await window.nasAppFile.put(D.store, { v: 1, savedAt: new Date().toISOString(), items: items });
        _fix = items; _fixAt = Date.now();
    };

    // 부품 하나의 치수 {l 긴 쪽, w 짧은 쪽, h 높이, dia, f 핀→앞면, src(높이의 출처), xy(가로세로의 출처)} — 모르는 칸은 null
    window._pcbDimOf = function (part, bom) {
        var key = window._pcbDimKey(part, bom), fx = (_fix || {})[key], out = { key: key, l: null, w: null, h: null, src: 'est', xy: 'pcb', fix: fx || null };
        var dd = bom ? window._pcbDescDims(bom.desc, bom.grp) : null, txt = (bom ? String(bom.desc || '').replace(/=\s*/g, '') + ' ' : '') + String(part.foot || '');
        if (dd && dd.l) { out.l = dd.l; out.w = dd.w; out.round = dd.round; out.xy = 'bom'; }
        if (dd && dd.h) { out.h = dd.h; out.src = 'bom'; }
        else {
            var h = dd && dd.pkgH;
            if (!h && !(bom && /^\s*(CON|JACK)/i.test(bom.desc || ''))) h = pkgH(txt);
            if (h) { out.h = h; out.src = 'pkg'; }
        }
        if (fx) { if (fx.l > 0 && fx.w > 0) { out.l = fx.l; out.w = fx.w; out.xy = 'fix'; out.round = out.round && fx.l === fx.w; } if (fx.h > 0) { out.h = fx.h; out.src = 'fix'; } if (fx.f > 0) out.f = fx.f; }
        return out;
    };
    window._pcbThickOf = function (items) {   // 이 보드 BOM 의 BARE PCB 줄 → 두께
        var t = null;
        (items || []).some(function (it) { var d = window._pcbDescDims([it.desc, it.desc2].filter(Boolean).join(' '), ''); if (d && d.pcb) { t = d.pcb; return true; } return false; });
        return t;
    };

    // ───────────── STEP(AP214) 쓰기 — solids: { name, rgb, pts:[[x,y]…], holes:[{x,y,r}], z0, z1 } | { name, rgb, cyl:{x,y,r}, z0, z1 } ─────────────
    window._pcbStep = function (title, solids) {
        var out = [], id = 0, dirs = {}, add = function (s) { out.push('#' + (++id) + '=' + s + ';'); return '#' + id; };
        var R = function (v) { return (Math.abs(v) < 1e-9 ? 0 : v).toFixed(5).replace(/0+$/, ''); };
        var A = function (s) { return String(s || '').replace(/[^\x20-\x7e]/g, '').replace(/'/g, "''").replace(/\\/g, '/').trim(); };
        var pt = function (p) { return add("CARTESIAN_POINT('',(" + p.map(R).join(',') + '))'); };
        var dir = function (p) { var k = p.map(R).join(','); return dirs[k] || (dirs[k] = add("DIRECTION('',(" + k + '))')); };
        var ax = function (o, z, x) { return add("AXIS2_PLACEMENT_3D(''," + pt(o) + ',' + dir(z) + ',' + dir(x) + ')'); };
        var V = function (p) { var c = pt(p); return { p: p, c: c, v: add("VERTEX_POINT(''," + c + ')') }; };
        var line = function (a, b) { var d = [b.p[0] - a.p[0], b.p[1] - a.p[1], b.p[2] - a.p[2]], n = Math.hypot(d[0], d[1], d[2]); return add("EDGE_CURVE(''," + a.v + ',' + b.v + ',' + add("LINE(''," + a.c + ',' + add("VECTOR(''," + dir([d[0] / n, d[1] / n, d[2] / n]) + ',1.)') + ')') + ',.T.)'); };
        var circ = function (v, c, r) { return add("EDGE_CURVE(''," + v.v + ',' + v.v + ',' + add("CIRCLE(''," + ax(c, [0, 0, 1], [1, 0, 0]) + ',' + R(r) + ')') + ',.T.)'); };
        var loop = function (es) { return add("EDGE_LOOP('',(" + es.map(function (e) { return add("ORIENTED_EDGE('',*,*," + e[0] + ',' + (e[1] ? '.T.' : '.F.') + ')'); }).join(',') + '))'); };
        var face = function (bounds, surf, sense) { return add("ADVANCED_FACE('',(" + bounds.map(function (l, i) { return add((i ? 'FACE_BOUND' : 'FACE_OUTER_BOUND') + "(''," + l + ',.T.)'); }).join(',') + '),' + surf + ',' + (sense === false ? '.F.' : '.T.') + ')'); };
        var plane = function (o, z, x) { return add("PLANE(''," + ax(o, z, x) + ')'); };
        // 원기둥 옆면 — inner 면 구멍
        var ring = function (c, z0, z1, inner) {
            var b = V([c.x + c.r, c.y, z0]), t = V([c.x + c.r, c.y, z1]), cb = circ(b, [c.x, c.y, z0], c.r), ct = circ(t, [c.x, c.y, z1], c.r), sm = line(b, t);
            var srf = add("CYLINDRICAL_SURFACE(''," + ax([c.x, c.y, z0], [0, 0, 1], [1, 0, 0]) + ',' + R(c.r) + ')');
            return { cb: cb, ct: ct, f: face([loop(inner ? [[cb, 0], [sm, 1], [ct, 1], [sm, 0]] : [[cb, 1], [sm, 1], [ct, 0], [sm, 0]])], srf, !inner) };
        };
        var prism = function (s) {
            var P = [], k;
            s.pts.forEach(function (q) { var l = P[P.length - 1]; if (!l || Math.hypot(l[0] - q[0], l[1] - q[1]) > 0.002) P.push([q[0], q[1]]); });
            while (P.length > 3 && Math.hypot(P[0][0] - P[P.length - 1][0], P[0][1] - P[P.length - 1][1]) <= 0.002) P.pop();
            var ar = 0; P.forEach(function (q, i) { var z = P[(i + 1) % P.length]; ar += q[0] * z[1] - z[0] * q[1]; });
            if (P.length < 3 || Math.abs(ar) < 1e-6) return null;
            if (ar < 0) P.reverse();
            var n = P.length, B = P.map(function (q) { return V([q[0], q[1], s.z0]); }), T = P.map(function (q) { return V([q[0], q[1], s.z1]); }), eb = [], et = [], ev = [], fs = [];
            for (k = 0; k < n; k++) { eb.push(line(B[k], B[(k + 1) % n])); et.push(line(T[k], T[(k + 1) % n])); ev.push(line(B[k], T[k])); }
            for (k = 0; k < n; k++) { var j = (k + 1) % n, dx = P[j][0] - P[k][0], dy = P[j][1] - P[k][1], L = Math.hypot(dx, dy); fs.push(face([loop([[eb[k], 1], [ev[j], 1], [et[k], 0], [ev[k], 0]])], plane(B[k].p, [dy / L, -dx / L, 0], [dx / L, dy / L, 0]))); }
            var hb = [], ht = []; (s.holes || []).forEach(function (h) { var r = ring(h, s.z0, s.z1, true); fs.push(r.f); hb.push(loop([[r.cb, 1]])); ht.push(loop([[r.ct, 0]])); });
            fs.push(face([loop(eb.map(function (e) { return [e, 0]; }).reverse())].concat(hb), plane([P[0][0], P[0][1], s.z0], [0, 0, -1], [1, 0, 0])));
            fs.push(face([loop(et.map(function (e) { return [e, 1]; }))].concat(ht), plane([P[0][0], P[0][1], s.z1], [0, 0, 1], [1, 0, 0])));
            return fs;
        };
        var ap = add("APPLICATION_CONTEXT('core data for automotive mechanical design processes')"); add("APPLICATION_PROTOCOL_DEFINITION('international standard','automotive_design',2000," + ap + ')');
        var nm = A(title) || 'PCB', pr = add("PRODUCT('" + nm + "','" + nm + "','',(" + add("PRODUCT_CONTEXT(''," + ap + ",'mechanical')") + '))'); add("PRODUCT_RELATED_PRODUCT_CATEGORY('part',$,(" + pr + '))');
        var pds = add("PRODUCT_DEFINITION_SHAPE('',''," + add("PRODUCT_DEFINITION('design',''," + add("PRODUCT_DEFINITION_FORMATION('',''," + pr + ')') + ',' + add("PRODUCT_DEFINITION_CONTEXT('part definition'," + ap + ",'design')") + ')') + ')');
        var ul = add('(LENGTH_UNIT()NAMED_UNIT(*)SI_UNIT(.MILLI.,.METRE.))'), ua = add('(NAMED_UNIT(*)PLANE_ANGLE_UNIT()SI_UNIT($,.RADIAN.))'), us = add('(NAMED_UNIT(*)SI_UNIT($,.STERADIAN.)SOLID_ANGLE_UNIT())');
        var ctx = add('(GEOMETRIC_REPRESENTATION_CONTEXT(3)GLOBAL_UNCERTAINTY_ASSIGNED_CONTEXT((' + add("UNCERTAINTY_MEASURE_WITH_UNIT(LENGTH_MEASURE(1.E-04)," + ul + ",'distance_accuracy_value','')") + '))GLOBAL_UNIT_ASSIGNED_CONTEXT((' + ul + ',' + ua + ',' + us + "))REPRESENTATION_CONTEXT('',''))");
        var org = ax([0, 0, 0], [0, 0, 1], [1, 0, 0]), sol = [], sty = [], styOf = {};
        solids.forEach(function (s) {
            var fs;
            if (s.cyl) { var r = ring(s.cyl, s.z0, s.z1, false); fs = [r.f, face([loop([[r.ct, 1]])], plane([s.cyl.x, s.cyl.y, s.z1], [0, 0, 1], [1, 0, 0])), face([loop([[r.cb, 0]])], plane([s.cyl.x, s.cyl.y, s.z0], [0, 0, -1], [1, 0, 0]))]; }
            else fs = prism(s);
            if (!fs) return;
            var b = add("MANIFOLD_SOLID_BREP('" + A(s.name) + "'," + add("CLOSED_SHELL('',(" + fs.join(',') + '))') + ')'), ck = (s.rgb || [0.6, 0.6, 0.6]).map(R).join(',');
            if (!styOf[ck]) {
                var fill = add("FILL_AREA_STYLE('',(" + add("FILL_AREA_STYLE_COLOUR(''," + add("COLOUR_RGB(''," + ck + ')') + ')') + '))');
                styOf[ck] = add('PRESENTATION_STYLE_ASSIGNMENT((' + add('SURFACE_STYLE_USAGE(.BOTH.,' + add("SURFACE_SIDE_STYLE('',(" + add('SURFACE_STYLE_FILL_AREA(' + fill + ')') + '))') + ')') + '))');
            }
            sol.push(b); sty.push(add("STYLED_ITEM('color',(" + styOf[ck] + '),' + b + ')'));
        });
        add('SHAPE_DEFINITION_REPRESENTATION(' + pds + ',' + add("ADVANCED_BREP_SHAPE_REPRESENTATION('" + nm + "',(" + org + ',' + sol.join(',') + '),' + ctx + ')') + ')');
        add("MECHANICAL_DESIGN_GEOMETRIC_PRESENTATION_REPRESENTATION('',(" + sty.join(',') + '),' + ctx + ')');
        return "ISO-10303-21;\nHEADER;\nFILE_DESCRIPTION(('PCB with parts - body names carry the size source: FIX/BOM/PKG/EST'),'2;1');\nFILE_NAME('" + nm + ".step','" + new Date().toISOString().slice(0, 19) + "',(''),(''),'','KORTEK PM','');\nFILE_SCHEMA(('AUTOMOTIVE_DESIGN { 1 0 10303 214 1 1 1 1 }'));\nENDSEC;\nDATA;\n" + out.join('\n') + '\nENDSEC;\nEND-ISO-10303-21;\n';
    };
    // 3D 화면의 부품 목록(mount.list()) → STEP. 원점 = 판 외곽의 왼쪽 아래, Z0 = 판 아랫면. BOM 에 없는(흐린) 부품은 뺀다
    window._pcbStepOfMount = function (title, m) {
        var b = m.board, ox = b.bbox[0], oy = b.bbox[1], th = b.th, sh = function (q) { return [q[0] - ox, q[1] - oy]; };
        var solids = [{ name: 'PCB ' + mm(th) + 'T', rgb: [0.12, 0.4, 0.16], pts: b.outline.map(sh), holes: m.bigHoles().map(function (h) { return { x: h.x - ox, y: h.y - oy, r: h.d / 2 }; }), z0: 0, z1: th }], n = { fix: 0, bom: 0, pkg: 0, est: 0 }, skip = 0;
        m.list().forEach(function (p) {
            if (p.mark) return;
            if (p.ghost) { skip++; return; }
            n[p.src]++;
            var s = { name: [p.ref, p.code, p.name, '[' + p.src.toUpperCase() + ' H' + mm(p.h) + ']'].filter(Boolean).join(' '), rgb: D.src[p.src].rgb, z0: p.side === 'b' ? -p.h : th, z1: p.side === 'b' ? 0 : th + p.h };
            if (p.round) s.cyl = { x: p.x - ox, y: p.y - oy, r: p.sx / 2 };
            else { var c = Math.cos(p.rot), sn = Math.sin(p.rot); s.pts = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(function (q) { var u = q[0] * p.sx / 2, v = q[1] * p.sy / 2; return [p.x - ox + u * c - v * sn, p.y - oy + u * sn + v * c]; }); }
            solids.push(s);
        });
        return { text: window._pcbStep(title, solids), n: n, skip: skip, holes: solids[0].holes.length, solids: solids.length };
    };

    // ───────────── 📏 치수 칸(3D 화면 오른쪽) ─────────────
    var rowsOf = window._pcbDimsRows = function (m) {   // 같은 자재(열쇠)끼리 한 줄
        var by = {}, order = [];
        m.list().forEach(function (p) {
            if (p.mark) return;
            var k = p.key || p.ref;
            if (!by[k]) { by[k] = { key: k, p: p, refs: [], ghost: true }; order.push(k); }
            by[k].refs.push(p.ref); if (!p.ghost) by[k].ghost = false;
        });
        return order.map(function (k) { return by[k]; }).sort(function (a, b) { return (a.ghost - b.ghost) || b.p.h - a.p.h; });
    };
    window._pcbDimsPanel = function (el, m, ctx) {
        var rows = rowsOf(m), live = m.list().filter(function (p) { return !p.mark && !p.ghost; }), b = m.board, n = { fix: 0, bom: 0, pkg: 0, est: 0 }, big = m.bigHoles(), EC = D.src.est.c;
        live.forEach(function (p) { n[p.src]++; });
        var top = function (s) { return live.filter(function (p) { return p.side === s; }).sort(function (x, y) { return y.h - x.h; })[0]; };
        var chip = function (k, x) { return '<span style="display:inline-block; font-size:10.5px; line-height:16px; padding:0 6px; border-radius:8px; white-space:nowrap; color:#fff; background:' + D.src[k].c + ';">' + _esc(srcName(k)) + (x != null ? ' ' + x : '') + '</span>'; };
        var side = function (lbl, p) { return p ? _esc(lbl) + ' <b>' + mm(p.h) + '</b> (' + _esc(p.ref) + (p.src === 'est' ? ' · <span style="color:' + EC + ';">' + _esc(srcName('est')) + '</span>' : '') + ')' : ''; };
        var inp = function (f, v, tip, ph) { return '<input data-pd-f="' + f + '" inputmode="decimal" value="' + _esc(v) + '" placeholder="' + _esc(ph || '') + '" title="' + _esc(tip) + '" style="width:42px; height:22px; box-sizing:border-box; border:1px solid #ced4da; border-radius:4px; padding:0 4px; font-size:11.5px; text-align:right;">'; };
        var old = el.querySelector('[data-pd-list]'), keep = old ? old.scrollTop : 0;
        el.innerHTML = '<div style="padding:8px 10px; border-bottom:1px solid #dee2e6; color:#333; font-size:12px; line-height:1.7; flex-shrink:0;">'
            + '<div style="display:flex; align-items:center; gap:6px;"><b style="flex:1;">📏 ' + _esc(_t('치수 (mm)', 'Dimensions (mm)')) + '</b><button data-pd="close" title="' + _esc(_t('치수 칸 닫기', 'Close')) + '" style="border:none; background:none; cursor:pointer; font-size:14px; color:#555;">✕</button></div>'
            + '<div>' + _esc(_t('판 ', 'Board ')) + '<b>' + mm(b.bbox[2] - b.bbox[0]) + ' × ' + mm(b.bbox[3] - b.bbox[1]) + ' × ' + mm(b.th) + '</b>' + (b.thSrc === 'bom' ? ' <span style="color:#888;">' + _esc(_t('(두께 BOM)', '(BOM)')) + '</span>' : ' <span style="color:' + EC + ';">' + _esc(_t('(두께 기본값)', '(default)')) + '</span>')
            + ' · <span title="' + _esc(_t('판 왼쪽 아래 기준 자리\n', 'From the lower-left corner\n') + big.map(function (h) { return 'Ø' + mm(h.d) + ' (' + mm(h.x - b.bbox[0]) + ', ' + mm(h.y - b.bbox[1]) + ')'; }).join('\n')) + '">' + _esc(_t('구멍 ', 'holes ')) + big.length + '</span></div>'
            + '<div>' + [side(_t('윗면 최고', 'Top max'), top('t')), side(_t('아랫면 최고', 'Bottom max'), top('b'))].filter(Boolean).join(' · ') + '</div>'
            + '<div style="display:flex; flex-wrap:wrap; gap:3px;">' + ['fix', 'bom', 'pkg', 'est'].map(function (k) { return chip(k, n[k]); }).join('') + '</div>'
            + (n.est ? '<div style="color:' + EC + '; line-height:1.4; margin-top:3px;">' + _esc(_t('주황 = 어림값입니다. 승인원·제조사 도면의 치수를 넣으면 확정되고, 같은 자재코드는 다른 보드에도 적용됩니다.', 'Orange = estimates. Enter sizes from the approval sheet to confirm; applies to every board with the same code.')) + '</div>' : '')
            + '</div><div data-pd-list style="flex:1; min-height:0; overflow:auto;">'
            + rows.map(function (r, i) {
                var p = r.p, conn = p.conn, from = p.fix ? _t('넣은 사람 ', 'By ') + (p.fix.by || '') + ' ' + String(p.fix.at || '').slice(0, 10) : _t('가로·세로: ', 'L×W: ') + (p.xy === 'bom' ? _t('BOM 내역', 'BOM') : _t('도면 외형·패드', 'drawing'));
                return '<div data-pd-row="' + i + '" style="padding:6px 10px; border-bottom:1px solid #eef1f4; cursor:pointer; font-size:11.5px; color:#333;' + (r.ghost ? ' opacity:.5;' : '') + '">'
                    + '<div style="display:flex; gap:5px; align-items:center;"><b style="white-space:nowrap; max-width:90px; overflow:hidden; text-overflow:ellipsis;">' + _esc(p.code || p.name || r.key) + '</b><span title="' + _esc((p.desc || p.name) + '\n' + r.refs.join(' ')) + '" style="flex:1; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; color:#555;">' + _esc(r.refs.slice(0, 3).join(' ') + (r.refs.length > 3 ? ' +' + (r.refs.length - 3) : '') + ' · ' + (p.desc || p.kind)) + '</span>' + (r.ghost ? '<span style="color:#888; white-space:nowrap;">' + _esc(_t('BOM 에 없음', 'not in BOM')) + '</span>' : chip(p.src)) + '</div>'
                    + '<div style="display:flex; gap:3px; align-items:center; margin-top:3px;" title="' + _esc(from) + '">'
                    + inp('l', mm(p.sizeL), conn ? _t('폭 — 핀이 늘어선 방향', 'Width along pins') : _t('긴 쪽', 'Length')) + '×' + inp('w', mm(p.sizeW), conn ? _t('깊이 — 꽂는 방향', 'Depth') : _t('짧은 쪽', 'Width')) + '×' + inp('h', mm(p.h), _t('높이 — 판 면에서 꼭대기까지', 'Height above board'))
                    + (conn ? ' <span style="color:#888;">' + _esc(_t('앞', 'F')) + '</span>' + inp('f', mm(p.fix && p.fix.f), _t('핀 줄 가운데 → 앞면까지 거리(도면에 있으면) — 판 밖으로 얼마나 나오는지가 맞아집니다', 'Pin-row centre to front face (optional)'), _t('선택', 'opt')) : '')
                    + '<button data-pd="save" title="' + _esc(_t('이 치수를 확정값으로 저장(팀 공용)', 'Save as confirmed (team)')) + '" style="margin-left:auto; height:22px; padding:0 8px; border:1px solid ' + D.src.fix.c + '; color:' + D.src.fix.c + '; background:#fff; border-radius:11px; cursor:pointer; font-size:11px; white-space:nowrap;">' + _esc(_t('확정', 'Confirm')) + '</button>'
                    + (p.fix ? '<button data-pd="clear" title="' + _esc(_t('확정값을 지우고 자동 치수로', 'Back to automatic')) + '" style="height:22px; width:22px; border:1px solid #ced4da; background:#fff; border-radius:4px; cursor:pointer; color:#c92a2a;">↺</button>' : '') + '</div></div>';
            }).join('') + '</div>';
        el.querySelector('[data-pd-list]').scrollTop = keep;
        el.onclick = async function (ev) {
            var bt = ev.target.closest('[data-pd]'), rw = ev.target.closest('[data-pd-row]');
            if (bt && bt.getAttribute('data-pd') === 'close') { ctx.close(); return; }
            if (!rw) return;
            var r = rows[+rw.getAttribute('data-pd-row')];
            if (!bt) { if (!ev.target.closest('input')) ctx.pick(r.refs, r.p); return; }
            var val = null, bad = false;
            if (bt.getAttribute('data-pd') === 'save') {
                val = {};
                rw.querySelectorAll('input[data-pd-f]').forEach(function (i) {
                    var f = i.getAttribute('data-pd-f'), s = i.value.trim().replace(',', '.'), v = +s;
                    if (!s) { if (f !== 'f') bad = true; return; }
                    if (!(v > 0 && v < 400)) bad = true; else val[f] = v;
                });
                if (bad) { ctx.toast(_t('치수는 0보다 큰 숫자(mm)로 적어 주세요', 'Enter sizes as numbers in mm'), 'warning'); return; }
                val.name = String(r.p.desc || r.p.name || '').slice(0, 80);
            }
            bt.disabled = true;
            try {
                await window._pcbDimsSave(r.key, val);
                ctx.toast(val ? '✅ ' + r.key + ' ' + _t('치수를 확정했습니다 — 같은 자재는 다른 보드에도 적용됩니다', 'size confirmed for every board') : r.key + ' ' + _t('자동 치수로 되돌렸습니다', 'back to automatic'), 'success');
                ctx.redo();
            } catch (e) { bt.disabled = false; ctx.toast('⚠️ ' + _t('치수를 저장하지 못했습니다: ', 'Save failed: ') + ((e && e.message) || e), 'error'); }
        };
        el.onkeydown = function (ev) { if (ev.key === 'Enter' && ev.target.matches('input')) { ev.preventDefault(); ev.target.closest('[data-pd-row]').querySelector('[data-pd="save"]').click(); } };
    };
    // 치수표 엑셀 — 부품마다 한 줄(자리는 판 왼쪽 아래 기준)
    window._pcbDimsAoa = function (m) {
        var b = m.board, rows = [[_t('부품', 'Ref'), _t('자재코드', 'Code'), _t('내역', 'Description'), _t('면', 'Side'), 'X', 'Y', _t('가로 X', 'Size X'), _t('세로 Y', 'Size Y'), _t('높이', 'Height'), _t('높이 출처', 'Height source'), _t('비고', 'Note')]];
        m.list().forEach(function (p) {
            if (p.mark) return;
            var q = Math.abs(Math.cos(p.rot)) < 0.7;
            rows.push([p.ref, p.code, p.desc || p.name, p.side === 'b' ? _t('아랫면', 'Bottom') : _t('윗면', 'Top'), +mm(p.x - b.bbox[0]), +mm(p.y - b.bbox[1]), +mm(q ? p.sy : p.sx), +mm(q ? p.sx : p.sy), +mm(p.h), srcName(p.src), p.ghost ? _t('BOM 에 없음', 'Not in BOM') : '']);
        });
        rows.push([]); rows.push([_t('판', 'Board'), '', mm(b.bbox[2] - b.bbox[0]) + ' × ' + mm(b.bbox[3] - b.bbox[1]) + ' × ' + mm(b.th) + 'T']);
        m.bigHoles().forEach(function (h) { rows.push([_t('구멍', 'Hole'), '', 'Ø' + mm(h.d), '', +mm(h.x - b.bbox[0]), +mm(h.y - b.bbox[1])]); });
        return rows;
    };
})();
