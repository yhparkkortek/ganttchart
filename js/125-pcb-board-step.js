// 🧩 보드 조립 STEP → 부품 3D 한꺼번에 등록 (2026-12-15 사용자 요청 "커넥터 3D 파일도 자동으로 찾아서 등록해줘")
//   조사 결과: 우리가 쓰는 커넥터(연호·HIROSE·LNW 지정품) 3D 는 KiCad 7,321개 중 0개, 연호전자 사이트는 PDF 만 준다.
//   대신 고객·CAD 가 주는 **보드 조립 STEP** 안에는 부품마다 설치 번호(J1, U9…)와 놓인 자리가 들어 있다 → 자재마다 하나씩 떼어
//   js/124 의 등록 형식(원본 STEP + 방향 + 자리)으로 저장한다. 방향은 짐작이 아니라 조립에 적힌 자리에서 계산한다.
//   낱개 STEP 을 여러 개 올리면 파일 이름의 품번·자재코드로 맞춘다.
(function () {
    'use strict';
    var P = window.PCB_BSTEP = window.PCB_BSTEP || {
        skip: '^\\s*(RES|MLCC|BEAD)\\b',   // 칩 저항·MLCC 는 규격 크기 상자로 충분하다(보드마다 수백 개)
        farOff: 8, farApprox: 1.5, minRefs: 3, maxMB: 150, near: 1.5  // 조립과 도면의 부품 자리가 이만큼(mm) 안에서 절반 넘게 맞아야 같은 보드로 본다
    };
    // 🔎 제조사 3D 페이지 — 큰 제조사(Molex·Samtec·HIROSE…)는 품번마다 3D 를 준다. 사이트가 프로그램의 자동 내려받기를 막아
    //   앱은 **그 품번의 페이지를 열어 주기만** 하고, 받은 파일을 놓으면 그 부품에 등록한다. 규칙은 위에서부터 처음 맞는 것, {pn} = 품번.
    window.PCB_3D_SITES = window.PCB_3D_SITES || [
        { name: 'Samtec', re: '^(TSM|SSM|TSW|SSW|TMM|FTSH|FTM|HTSW|CLP|QSH|QTH|IPL1|T1M|SEAM|SEAF)-', url: 'https://www.samtec.com/products/{pnl}' },
        { name: 'Molex', re: '^\\d{9,10}$', url: 'https://www.molex.com/en-us/products/part-detail/{pn}' },
        { name: 'HIROSE', re: '^(FH\\d|TF\\d{2}|DF\\d|BM\\d{2}|FX\\d|U\\.FL)', url: 'https://www.google.com/search?q={pn}+3D+STEP+site%3Ahirose.com' },
        { name: 'JST', re: '^(S|B|SM|BM)\\d{1,2}B-(PH|XH|ZH|GH|SH|EH|VH|PA|ZR)', url: 'https://www.snapeda.com/search/?q={pn}' },
        { name: 'Würth', re: '^(74|82|97)\\d{7,}$', url: 'https://www.google.com/search?q={pn}+3D+STEP+site%3Awe-online.com' },
        { name: '연호', re: '^(SM[AD]?W|FW|125\\d\\dW|200\\d\\dW|YH)', url: 'https://www.3dcontentcentral.com/search.aspx?arg={base}&SortBy=match&PageSize=50' },   // 업체 사이트엔 PDF 만 — 3D ContentCentral 에 이용자가 올린 연호 3D 가 97건(2026-12-15 사용자 제보). 핀 수까지 맞는 것은 드물어 계열로 찾는다
        { name: 'SnapEDA', re: '[A-Z0-9]{5}', url: 'https://www.snapeda.com/search/?q={pn}' }   // 여러 제조사를 모아 둔 곳 — 무료 가입이 있어야 받는다
    ];
    window._pcb3dSite = function (pn) {
        pn = String(pn || '').trim(); if (!pn) return null;
        var s = window.PCB_3D_SITES.filter(function (x) { return (x.name !== 'Molex' || !/^(74|82|97)\d{7}$/.test(pn)) && new RegExp(x.re, 'i').test(pn); })[0];
        return s && s.url ? { name: s.name, url: s.url.replace('{base}', encodeURIComponent(pn.split('-')[0])).replace('{pnl}', encodeURIComponent(pn.toLowerCase())).replace('{pn}', encodeURIComponent(pn)) } : null;
    };
    var sought = null;   // 마지막으로 [3D 찾기] 를 누른 자재 — 받은 파일 이름에 품번이 없어도 하나뿐이면 이 부품으로 묻는다
    window._pcb3dFind = function (row, site) {   // site { name, url } 를 주면 그곳으로(js/130)
        var it = window._pcbApvItem(row.p.code, row.p.desc, null), s = site || window._pcb3dSite(it.pn); if (!s) return null;
        sought = row.key; window.open(s.url, '_blank', 'noopener'); return Object.assign({ pn: it.pn }, s);
    };
    var _t = function (ko, en) { return window._currentLang === 'en' ? en : ko; };
    var norm = function (s) { return String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); };
    var noStr = function (s) { return s.split(/'(?:[^']|'')*'/).join("''"); };
    var refs = function (s) { return (noStr(s).match(/#\d+/g) || []).map(function (x) { return +x.slice(1); }); };
    var strs = function (s) { return (s.match(/'(?:[^']|'')*'/g) || []).map(function (x) { return x.slice(1, -1); }); };

    // ── 변환(회전 R · 자리 o) ──
    var I3 = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
    var mm = function (A, B) { return A.map(function (r) { return [0, 1, 2].map(function (j) { return r[0] * B[0][j] + r[1] * B[1][j] + r[2] * B[2][j]; }); }); };
    var mv = function (A, v) { return A.map(function (r) { return r[0] * v[0] + r[1] * v[1] + r[2] * v[2]; }); };
    var tr = function (A) { return [0, 1, 2].map(function (i) { return [A[0][i], A[1][i], A[2][i]]; }); };
    var comp = function (a, b) { var t = mv(a.R, b.o); return { R: mm(a.R, b.R), o: [t[0] + a.o[0], t[1] + a.o[1], t[2] + a.o[2]] }; };
    var inv = function (a) { var R = tr(a.R), t = mv(R, a.o); return { R: R, o: [-t[0], -t[1], -t[2]] }; };

    // ── STEP 읽기 — 조립 나무(어느 부품이 어디에) ──
    window._pcbAsmRead = function (text) {
        var es = window._pcbStepParse(text), by = new Map(es), k = /CONVERSION_BASED_UNIT\s*\(\s*'INCH'/i.test(text) ? 25.4 : 1;
        var nums = function (id) { return (noStr(by.get(id) || '').match(/-?\d+(?:\.\d*)?(?:E[-+]?\d+)?/gi) || []).map(Number); };
        var axis = function (id) {
            var s = by.get(id) || ''; if (!/^AXIS2_PLACEMENT_3D/.test(s)) return { R: I3, o: [0, 0, 0] };
            var a = noStr(s).replace(/^[^(]*\(\s*''\s*,/, '').replace(/\)\s*$/, '').split(',').map(function (x) { return /#(\d+)/.test(x) ? +RegExp.$1 : 0; });
            var o = nums(a[0]).map(function (v) { return v * k; }), z = a[1] ? nums(a[1]) : [0, 0, 1], x = a[2] ? nums(a[2]) : Math.abs(z[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0];
            var u = function (v) { var n = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / n, v[1] / n, v[2] / n]; }; z = u(z);
            var d = x[0] * z[0] + x[1] * z[1] + x[2] * z[2]; x = u([x[0] - d * z[0], x[1] - d * z[1], x[2] - d * z[2]]);
            var y = [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]];
            return { R: [[x[0], y[0], z[0]], [x[1], y[1], z[1]], [x[2], y[2], z[2]]], o: o };
        };
        var pdsOf = {}, pdsPd = {}, repOf = {}, occ = [], occPds = {}, cdsr = {}, srr = [], styled = [], mdg = [], cat = [], apd = [];
        es.forEach(function (e) {
            var s = e[1], r;
            if (/^PRODUCT_DEFINITION_SHAPE\b/.test(s)) { r = refs(s)[0]; pdsPd[e[0]] = r; (pdsOf[r] = pdsOf[r] || []).push(e[0]); }
            else if (/^NEXT_ASSEMBLY_USAGE_OCCURRENCE\b/.test(s)) { r = refs(s); occ.push({ id: e[0], names: strs(s), parent: r[0], child: r[1] }); }
            else if (/^SHAPE_REPRESENTATION_RELATIONSHIP\b/.test(s)) srr.push(e[0]);
            else if (/^(OVER_RIDING_)?STYLED_ITEM\b/.test(s)) styled.push(e[0]);
            else if (/^MECHANICAL_DESIGN_GEOMETRIC_PRESENTATION_REPRESENTATION\b/.test(s)) mdg.push(e[0]);
            else if (/^PRODUCT_RELATED_PRODUCT_CATEGORY\b/.test(s)) cat.push(e[0]);
            else if (/^APPLICATION_PROTOCOL_DEFINITION\b/.test(s)) apd.push(e[0]);
            else if (/^CONTEXT_DEPENDENT_SHAPE_REPRESENTATION\b/.test(s)) { r = refs(s); cdsr[r[1]] = { id: e[0], rr: r[0] }; }
        });
        var sdr = {}; es.forEach(function (e) { if (/^SHAPE_DEFINITION_REPRESENTATION\b/.test(e[1])) { var r = refs(e[1]), pd = pdsPd[r[0]]; if (pd) { (sdr[pd] = sdr[pd] || []).push(e[0]); repOf[pd] = r[1]; } } });
        var prodName = function (pd) { var f = refs(by.get(pd) || '').filter(function (x) { return /^PRODUCT_DEFINITION_FORMATION/.test(by.get(x) || ''); })[0], p = f && refs(by.get(f)).filter(function (x) { return /^PRODUCT\s*\(/.test(by.get(x) || ''); })[0]; return p ? strs(by.get(p)) : []; };
        occ.forEach(function (o) {
            var pds = (pdsOf[o.id] || [])[0], c = cdsr[pds], T = { R: I3, o: [0, 0, 0] }; o.pds = pds; o.cdsr = c && c.id;
            if (c) {
                var rr = by.get(c.rr) || '', m = /REPRESENTATION_RELATIONSHIP\s*\(\s*''\s*,\s*''\s*,\s*#(\d+)\s*,\s*#(\d+)/.exec(noStr(rr)), it = /REPRESENTATION_RELATIONSHIP_WITH_TRANSFORMATION\s*\(\s*#(\d+)/.exec(rr);
                var ab = it ? refs(by.get(+it[1]) || '') : []; if (ab.length >= 2) { T = comp(axis(ab[1]), inv(axis(ab[0]))); if (m && +m[1] === repOf[o.parent] && +m[2] === repOf[o.child] && +m[1] !== +m[2]) T = inv(T); }
            }
            o.T = T; o.names = o.names.concat(prodName(o.child));
        });
        var up = {}; occ.forEach(function (o) { (up[o.child] = up[o.child] || []).push(o); });
        occ.forEach(function (o) { var T = o.T, p = o.parent, g = 0; while (up[p] && up[p].length && g++ < 12) { T = comp(up[p][0].T, T); p = up[p][0].parent; } o.W = T; });
        // 자리 — 설치 번호 마디는 원점에 두고 그 안의 부품에 자리를 적는 CAD(Altium)가 있다 → 처음으로 자리가 적힌 아래 마디까지 내려간다
        var kid = {}; occ.forEach(function (o) { (kid[o.parent] = kid[o.parent] || []).push(o); });
        occ.forEach(function (o) { var A = o.W, t = o.T, p = o.child, g = 0; while (Math.hypot(t.o[0], t.o[1], t.o[2]) < 1e-6 && kid[p] && kid[p].length && g++ < 6) { t = kid[p][0].T; A = comp(A, t); p = kid[p][0].child; } o.A = A.o; });
        return { by: by, occ: occ, sdr: sdr, pdsOf: pdsOf, cdsrOf: cdsr, srr: srr, styled: styled, mdg: mdg, cat: cat, apd: apd };
    };
    // 설치 번호 → 조립 안의 그 부품. `J1` · `U9PCA1535319-X-7A`(번호 뒤에 보드 이름을 붙이는 CAD)
    window._pcbAsmFind = function (asm, refList) {
        var out = {}, ix = {}; asm.occ.forEach(function (o) { o.names.forEach(function (n) { n = String(n || '').trim(); if (n && !ix[n]) ix[n] = o; }); });
        var names = Object.keys(ix), seen = {};
        refList.forEach(function (r) { var o = ix[r]; if (!o) { var re = new RegExp('^' + r.replace(/[^\w]/g, '\\$&') + '(?![0-9A-Za-z]|$)|^' + r.replace(/[^\w]/g, '\\$&') + '(?=PC[AB]\\d)'), n = names.filter(function (x) { return re.test(x); })[0]; o = n && ix[n]; } if (o && !seen[o.id]) { seen[o.id] = 1; out[r] = o; } });
        return out;
    };
    // 그 부품만 든 STEP 글 — 번호는 그대로, 필요한 줄만
    window._pcbAsmCut = function (asm, pd) {
        var by = asm.by, keep = new Set(), add = function (id) { var st = [id]; while (st.length) { var x = st.pop(); if (keep.has(x) || !by.has(x)) continue; keep.add(x); refs(by.get(x)).forEach(function (r) { if (!keep.has(r)) st.push(r); }); } };
        var q = [pd], done = {};
        while (q.length) {
            var p = q.pop(); if (done[p]) continue; done[p] = 1; add(p); (asm.sdr[p] || []).forEach(add);
            asm.occ.forEach(function (o) { if (o.parent !== p) return; add(o.id); if (o.pds) add(o.pds); if (o.cdsr) add(o.cdsr); q.push(o.child); });
        }
        var n = -1; while (n !== keep.size) { n = keep.size; asm.srr.forEach(function (id) { if (!keep.has(id) && refs(by.get(id)).some(function (r) { return keep.has(r); })) add(id); }); }
        var st = {}; asm.styled.forEach(function (id) { var s = by.get(id), r = refs(s), it = r[/^OVER_RIDING/.test(s) ? r.length - 2 : r.length - 1]; if (keep.has(it)) { add(id); st[id] = 1; } });
        var line = {}; asm.mdg.forEach(function (id) { var s = by.get(id), m = /^([A-Z_]+\s*\(\s*'(?:[^']|'')*'\s*,\s*)\(([^)]*)\)([\s\S]*)$/.exec(s); if (!m) return; var its = m[2].split(',').filter(function (x) { return keep.has(+x.replace(/\D/g, '')); }); if (!its.some(function (x) { return st[+x.replace(/\D/g, '')]; })) return; refs(m[3]).forEach(add); keep.add(id); line[id] = m[1] + '(' + its.join(',') + ')' + m[3]; });
        asm.cat.forEach(function (id) { if (refs(by.get(id)).every(function (r) { return keep.has(r); })) keep.add(id); }); asm.apd.forEach(add);
        var out = []; by.forEach(function (s, id) { if (keep.has(id)) out.push('#' + id + '=' + (line[id] || s) + ';'); });
        return "ISO-10303-21;\nHEADER;\nFILE_DESCRIPTION((''),'2;1');\nFILE_NAME('part.stp','',(''),(''),'','KORTEK PM','');\nFILE_SCHEMA(('AUTOMOTIVE_DESIGN { 1 0 10303 214 1 1 1 1 }'));\nENDSEC;\nDATA;\n" + out.join('\n') + '\nENDSEC;\nEND-ISO-10303-21;\n';
    };
    // 조립의 좌표 → 우리 도면 좌표: 90° 넷 × 이동. 같은 번호의 자리끼리 맞춰 가장 잘 맞는 것. 반환 { c, s, dx, dy, zt, zb, hit, n } · 안 맞으면 null
    window._pcbAsmAlign = function (found, parts, th) {
        var rs = Object.keys(found).filter(function (r) { return parts[r]; }), best = null; if (rs.length < P.minRefs) return null;
        var med = function (a) { a = a.slice().sort(function (x, y) { return x - y; }); return a.length ? a[Math.floor(a.length / 2)] : null; };
        [[1, 0], [0, 1], [-1, 0], [0, -1]].forEach(function (g) {
            var p = rs.map(function (r) { var o = found[r].A; return [o[0] * g[0] - o[1] * g[1], o[0] * g[1] + o[1] * g[0], parts[r]]; });
            var dx = med(p.map(function (v) { return v[2].ax - v[0]; })), dy = med(p.map(function (v) { return v[2].ay - v[1]; }));
            var hit = p.filter(function (v) { return Math.hypot(v[0] + dx - v[2].ax, v[1] + dy - v[2].ay) < P.near; }).length;
            if (!best || hit > best.hit) best = { c: g[0], s: g[1], dx: dx, dy: dy, hit: hit, n: rs.length };
        });
        if (best.hit < Math.max(P.minRefs, best.n * 0.5)) return null;
        var z = function (sd) { return rs.filter(function (r) { return parts[r].side === sd; }).map(function (r) { return found[r].A[2]; }); }, T = z('t'), B = z('b'); best.zt = med(T); best.zb = med(B);
        if (th && B.length >= 4 && T.length < 4) best.zt = best.zb + th; else if (th && T.length >= 4 && B.length < 4) best.zb = best.zt - th;   // 몇 개뿐인 면은 판 두께로
        // 도면 쪽 자리와 조립 쪽 자리의 거리 — 실크로 읽은 자리는 근사라 같은 자재 중 가장 잘 맞는 것으로 등록한다
        best.err = function (r) { var o = found[r].A, p = parts[r]; return Math.hypot(o[0] * best.c - o[1] * best.s + best.dx - p.ax, o[0] * best.s + o[1] * best.c + best.dy - p.ay); };
        return best;
    };
    // 방향·자리 — js/124 의 { q, off }. bb = 떼어낸 모형의 범위
    window._pcbAsmPose = function (o, part, al, bb) {
        var G = [[al.c, -al.s, 0], [al.s, al.c, 0], [0, 0, 1]], R = mm(G, o.W.R), w = mv(G, o.W.o), pl = window._pcbM3dPlace({ x: part.ax, y: part.ay, dir: part.adir, side: part.side }, 0), M = mm(tr(pl.R), R), best = null;
        for (var x = 0; x < 4; x++) for (var y = 0; y < 4; y++) for (var z = 0; z < 4; z++) { var Q = window._pcbM3dRot([x, y, z]), e = 0; for (var i = 0; i < 3; i++) for (var j = 0; j < 3; j++) e = Math.max(e, Math.abs(Q[i][j] - M[i][j])); if (!best || e < best.e - 1e-9) best = { e: e, q: [x, y, z] }; }
        if (best.e > 0.05) return null;   // 45° 로 놓은 부품 — 90° 로는 못 나타낸다
        var z0 = part.side === 'b' ? al.zb : al.zt, d = mv(tr(pl.R), [w[0] + al.dx - part.ax, w[1] + al.dy - part.ay, w[2] - (z0 == null ? w[2] : z0)]), f = window._pcbM3dFit(bb, best.q), r3 = function (v) { return Math.round(v * 1000) / 1000 || 0; };
        var ou = d[0] - f.t[0], ov = d[1] - f.t[1]; if (Math.hypot(ou, ov) > (part.approx && !part.conn ? P.farApprox : P.farOff)) ou = ov = 0;   // 도면 쪽 자리가 틀린 것(실크 번호를 딴 부품과 짝지음) — 그 차이를 다른 보드에 옮기지 않는다
        return { q: best.q, off: [r3(ou), r3(ov), r3(d[2] - f.t[2])], size: f.size };
    };

    // ── 여러 파일 → 등록 ── ctx: { toast, status(글), redo }
    var busy = false;
    window._pcbBulk3d = async function (m, files, ctx) {
        if (busy || !files || !files.length) return null; busy = true;
        var res = { ok: [], skip: [], bad: [], none: [], look: [] };
        try {
            var list = [], rows = window._pcbDimsRows(m).filter(function (r) { return !r.ghost && r.p.code; }), parts = {}, fs = [];
            m.list().forEach(function (p) { if (!p.mark && p.code) parts[p.ref] = p; });
            for (var i = 0; i < files.length; i++) {
                if (files[i].size > P.maxMB * 1048576) { res.bad.push(files[i].name + _t(' — 너무 큼', ' — too large')); continue; }
                var u8 = new Uint8Array(await files[i].arrayBuffer());
                if (/\.zip$/i.test(files[i].name)) (await window._pcbExpand([{ name: files[i].name, u8: u8 }])).forEach(function (f) { if (f.u8) fs.push(f); }); else fs.push({ name: files[i].name, u8: u8 });
            }
            for (i = 0; i < fs.length; i++) {
                var f = fs[i], nm = String(f.name).split('/').pop(); if (!/\.(stp|step|igs|iges)$/i.test(nm)) { if (files.length > 1 || !/\.zip$/i.test(files[0].name)) res.bad.push(nm + _t(' — STEP 이 아님', ' — not STEP')); continue; }
                ctx.status(_t('읽는 중 ', 'Reading ') + nm); await new Promise(function (ok) { setTimeout(ok, 20); });
                var asm = null, found = {};
                if (/\.st/i.test(nm)) { try { asm = window._pcbAsmRead(new TextDecoder('latin1').decode(f.u8)); found = window._pcbAsmFind(asm, Object.keys(parts)); } catch (e) { asm = null; } }
                if (Object.keys(found).length >= P.minRefs) {
                    var al = window._pcbAsmAlign(found, parts, m.board.th); if (!al) { res.bad.push(nm + _t(' — 이 보드와 부품 자리가 안 맞음(다른 보드·다른 버전)', ' — placement differs from this board')); continue; }
                    rows.forEach(function (r) { if (new RegExp(P.skip, 'i').test(r.p.desc)) return; var ref = r.refs.filter(function (x) { return found[x]; }).sort(function (a, b) { return al.err(a) - al.err(b); })[0]; if (ref) list.push({ row: r, part: parts[ref], occ: found[ref], asm: asm, al: al, orig: nm + ' ▸ ' + ref }); });
                } else {   // 낱개 — 파일 이름에 자재코드나 품번
                    var N = norm(nm.replace(/\.[^.]+$/, '')), hit = rows.filter(function (r) { var it = window._pcbApvItem(r.p.code, r.p.desc, null), pn = norm(it.pn); return N.indexOf(r.p.code) >= 0 || (pn.length >= 5 && (N.indexOf(pn) >= 0 || (N.length >= 6 && pn.indexOf(N) === 0))); });
                    if (ctx.only) hit = rows.filter(function (r) { return r.key === ctx.only; });   // 그 줄·그 부품 위에 놓았다
                    if (!hit.length && sought && files.length === 1) hit = rows.filter(function (r) { return r.key === sought; });
                    var fam = window._pcbFamilyFile && !/\.ig/i.test(nm) ? rows.filter(function (r) { return (!ctx.only || r.key === ctx.only) && hit.indexOf(r) < 0 && window._pcbFamilyFile(nm, window._pcbVarySpec(r)); }) : []; if (ctx.only && fam.length) hit = [];
                    fam.forEach(function (r) { list.push({ row: r, part: parts[r.refs[0]], u8: f.u8, orig: nm, fam: window._pcbFamilyFile(nm, window._pcbVarySpec(r)) }); });   // 🧬 같은 계열의 다른 핀 수 — 이 파일에서 만든다(js/134)
                    if (hit.length === 1) list.push({ row: hit[0], part: parts[hit[0].refs[0]], u8: f.u8, orig: nm }); else if (!fam.length) res.none.push(nm + (hit.length ? _t(' — 맞는 자재가 여럿', ' — several matches') : ''));
                }
            }
            list.sort(function (x, y) { return (x.fam ? 1 : 0) - (y.fam ? 1 : 0); }); var kept = {}, seen = {}; list = list.filter(function (x) { var k = x.row.key; if (seen[k]) return false; seen[k] = 1; return true; });
            var old = list.filter(function (x) { return x.row.p.fix && x.row.p.fix.m3d && (x.fam || !x.row.p.fix.m3d.from) && x.row.key !== ctx.only; }), fresh = list.filter(function (x) { return old.indexOf(x) < 0; }), name = function (x) { var it = window._pcbApvItem(x.row.p.code, x.row.p.desc, null); return x.row.key + ' ' + (it.pn || x.row.p.desc).slice(0, 26) + ' (' + x.row.refs.slice(0, 3).join(' ') + (x.row.refs.length > 3 ? '…' : '') + ')' + (x.fam ? _t(' ← ' + x.fam + '핀 파일에서 만듦', ' ← from ' + x.fam + '-pin file') : ''); };
            if (!list.length) { ctx.toast('⚠️ ' + (res.bad[0] || (res.none.length ? _t('파일 이름에서 이 보드의 품번을 찾지 못했습니다: ', 'No match: ') + res.none[0] : _t('가져올 부품이 없습니다', 'Nothing to import'))), 'warning', 8000); return res; }
            if (fresh.length && !window.confirm(_t('부품 3D ' + fresh.length + '종을 등록합니다.\n\n' + fresh.slice(0, 18).map(name).join('\n') + (ctx.only && fresh[0].row.p.fix && fresh[0].row.p.fix.m3d ? '\n(지금 등록된 3D 를 이 파일로 바꿉니다)' : '') + (fresh.length > 18 ? '\n…' : '') + (old.length ? '\n\n이미 등록된 ' + old.length + '종은 그대로 둡니다.' : '') + '\n\n같은 자재를 쓰는 다른 보드·다른 팀원에게도 적용됩니다.', 'Register 3D models of ' + fresh.length + ' parts for the whole team?'))) return null;
            old.forEach(function (x) { res.skip.push(x.row.key); });
            for (i = 0; i < fresh.length; i++) {
                var x = fresh[i]; ctx.status(_t('등록 중 ', 'Saving ') + (i + 1) + '/' + fresh.length + ' · ' + x.row.key);
                try {
                    var b = x.u8 ? x.u8.slice() : new TextEncoder().encode(window._pcbAsmCut(x.asm, x.occ.child)), md = await window._bp3dParse(b.slice().buffer, /\.ig/i.test(x.orig));
                    if (!md.meshes || !md.meshes.some(function (z) { return z.idx && z.idx.length; })) throw new Error(_t('3D 형상 없음', 'no solid'));
                    var bb = window._pcbM3dBox(md), ps = x.occ ? window._pcbAsmPose(x.occ, x.part, x.al, bb) : window._pcbM3dAuto ? window._pcbM3dAuto(m, x.row, md) : null;
                    var from = null, sp = x.u8 && window._pcbVarySpec ? window._pcbVarySpec(x.row) : null;
                    if (sp && ctx.only && !x.fam && !/\.ig/i.test(x.orig)) x.vn = window._pcbVaryCount(x.row, md, x.orig); if (x.fam || x.vn) {   // 🧬 핀 수가 다른 대표 파일 — 이 줄의 핀 수로
                        var hv = window._pcbVaryFor(m, x.row, md, x.fam || x.vn); if (!hv && x.fam) throw new Error(_t(x.fam + '핀 파일에서 ' + sp.pins + '핀을 만들지 못함', 'could not generate ' + sp.pins + ' pins'));
                        if (hv) { var ck = x.orig + x.u8.length; from = kept[ck] || (kept[ck] = await window._pcbVaryKeep(x.orig, x.u8.slice().buffer, hv.from)); md = hv.model; b = new Uint8Array(hv.buf); ps = hv.pose; x.orig = window._pcbVaryTitle(x.orig, sp.pins); }
                    }
                    if (!x.occ && (!ps || !ps.sure)) res.look.push(x.row.key);
                    await window._pcbM3dSave(x.row, x.part, { model: md, buf: b.buffer, orig: x.orig, pose: ps, group: res, from: from });
                    res.ok.push(x.row.key);
                } catch (e2) { res.bad.push(x.row.key + ' — ' + String((e2 && e2.message) || e2).slice(0, 80)); }
            }
            if (res.ok.length && window._pcbVaryFill) { ctx.status(_t('핀 수가 다른 커넥터를 만드는 중…', 'Generating other pin counts…')); var vf = await window._pcbVaryFill(m, res); vf.done.forEach(function (d) { res.ok.push(d[0]); }); }
            if (res.ok.length) ctx.redo();
            ctx.toast((res.ok.length ? '✅ ' : '⚠️ ') + _t('부품 3D ' + res.ok.length + '종 등록', res.ok.length + ' models saved') + (res.look.length ? _t(' · 방향을 확인해 주세요: ', ' · check the direction: ') + res.look.slice(0, 4).join(' ') + _t(' (그 줄의 [3D 등록됨])', '') : '') + (res.skip.length ? _t(' · 이미 있음 ', ' · existing ') + res.skip.length : '') + (res.none.length ? _t(' · 못 맞춘 파일 ', ' · unmatched ') + res.none.length : '') + (res.bad.length ? _t(' · 실패 ', ' · failed ') + res.bad.length + ' (' + res.bad[0] + ')' : ''), res.ok.length ? 'success' : 'warning', 9000);
            return res;
        } catch (e3) { ctx.toast('⚠️ ' + ((e3 && e3.message) || e3), 'error', 8000); return res; }
        finally { busy = false; ctx.status(''); }
    };
})();
