// 🧊 부품 3D 파일 등록 (2026-12-15 사용자 요청 "부품의 3D 파일을 외부에서 못 가져오면 사용자가 등록 적용하는 방법도")
//   제조사 STEP 을 자재코드마다 한 번 등록하면(📏 치수 칸의 🧊) 그 부품이 어느 보드에서나 진짜 모양으로 서고, 📦 STEP 에도 **원본 그대로** 들어간다.
//   · 저장: NAS `PARTS/3D MODEL/<코드>.stp` + 화면용 삼각형 `.mesh.gz`(js/95 와 같은 형식), 맞춘 방향·자리는 `App_Config/PcbPartDims.json` 의 m3d.
//   · 맞추기: 제조사마다 축이 달라 24방향 중 아는 치수와 가장 맞는 쪽을 먼저 고르고, 사람이 90° 돌리기·밀기로 확인한다.
//   · 부품 좌표: u = 오른쪽 · v = 앞(꽂는 쪽) · z = 위, 원점 = 도면의 부품 가운데·판 면. 아랫면은 거울이 아니라 뒤집기(u·z 반대)다.
(function () {
    'use strict';
    var P = window.PCB_M3D = window.PCB_M3D || { folder: 'PARTS/3D MODEL', maxMB: 80, find: 'https://www.google.com/search?q=', exts: /\.(stp|step|igs|iges)$/i };
    var BACKEND = 'http://127.0.0.1:5000';
    var _t = function (ko, en) { return window._currentLang === 'en' ? en : ko; };
    var _esc = function (s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); };
    var r2 = function (v) { return Math.round(v * 100) / 100; };
    var fileUrl = function (n) { return BACKEND + '/doc/get?folder=' + encodeURIComponent(P.folder) + '&name=' + encodeURIComponent(n); };

    window._pcbM3dUrl = fileUrl;
    // ── 방향: q = [x,y,z] 90° 몇 번(X → Y → Z 차례) → 3×3 ──
    var mul = function (a, b) { return a.map(function (r) { return [0, 1, 2].map(function (j) { return r[0] * b[0][j] + r[1] * b[1][j] + r[2] * b[2][j]; }); }); };
    var rotQ = window._pcbM3dRot = function (q) {
        var C = [1, 0, -1, 0], S = [0, 1, 0, -1], x = (q[0] % 4 + 4) % 4, y = (q[1] % 4 + 4) % 4, z = (q[2] % 4 + 4) % 4;
        return mul([[C[z], -S[z], 0], [S[z], C[z], 0], [0, 0, 1]], mul([[C[y], 0, S[y]], [0, 1, 0], [-S[y], 0, C[y]]], [[1, 0, 0], [0, C[x], -S[x]], [0, S[x], C[x]]]));
    };
    var ap = function (M, p) { return M.map(function (r) { return r[0] * p[0] + r[1] * p[1] + r[2] * p[2]; }); };
    var bboxOf = function (model) {
        if (model.bb) return model.bb;
        var b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9];
        model.meshes.forEach(function (m) { for (var i = 0; i < m.pos.length; i += 3) for (var k = 0; k < 3; k++) { var v = m.pos[i + k]; if (v < b[k]) b[k] = v; if (v > b[k + 3]) b[k + 3] = v; } });
        return (model.bb = b);
    };
    // 돌린 뒤의 범위 → 원점으로 옮기는 값(가운데·바닥) + 크기 {u,v,z}
    var fitOf = window._pcbM3dFit = function (bb, q) {
        var M = rotQ(q), a = ap(M, bb.slice(0, 3)), c = ap(M, bb.slice(3, 6)), lo = [0, 1, 2].map(function (i) { return Math.min(a[i], c[i]); }), hi = [0, 1, 2].map(function (i) { return Math.max(a[i], c[i]); });
        return { M: M, t: [-(lo[0] + hi[0]) / 2, -(lo[1] + hi[1]) / 2, -lo[2]], size: [hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]] };
    };
    // 아는 크기 [u,v,z] 와 가장 맞는 방향. 같은 크기면 덜 돌린 쪽
    window._pcbM3dGuess = function (bb, want) {
        var best = null;
        for (var x = 0; x < 4; x++) for (var y = 0; y < 2; y++) for (var z = 0; z < 4; z++) {
            var s = fitOf(bb, [x, y, z]).size, e = 0; for (var i = 0; i < 3; i++) if (want[i]) e += Math.abs(s[i] - want[i]) / want[i];
            e += (x + y + z) * 0.002; if (!best || e < best.e - 1e-9) best = { e: e, q: [x, y, z] };
        }
        return best.q;
    };
    // 부품 자리 a = { x, y, dir:[dx,dy](앞), side } → 부품 좌표 (u,v,z) 를 보드 좌표로. th2 = 판 두께 절반
    var place = window._pcbM3dPlace = function (a, th2) { var f = a.side === 'b' ? -1 : 1, d = a.dir; return { R: [[d[1] * f, d[0], 0], [-d[0] * f, d[1], 0], [0, 0, f]], o: [a.x, a.y, f * th2] }; };

    /** 🎨 한 덩어리 안에서 면마다 색이 다른 모형(다이오드 띠·전해 콘덴서 검은 표시)을 색마다 나눈다 — 안 나누면 한 색으로 보이고 극 표시도 못 읽는다 */
    window._pcbFaceSplit = function (d) {
        var out = []; d.meshes.forEach(function (m, sid) {
            m.sid = sid; if (!m.faces) { out.push(m); return; } var by = {}; m.faces.forEach(function (f) { var k = String(f[2]); (by[k] = by[k] || { c: f[2], f: [] }).f.push(f); });
            Object.keys(by).forEach(function (k) {
                var at = {}, n = 0, idx = [], src = []; by[k].f.forEach(function (f) { for (var i = f[0] * 3; i < f[1] * 3 + 3; i++) { var v = m.idx[i]; if (at[v] === undefined) { at[v] = n++; src.push(v); } idx.push(at[v]); } });
                var pick = function (a) { if (!a) return null; var o = new Float32Array(n * 3); src.forEach(function (v, i) { o[i * 3] = a[v * 3]; o[i * 3 + 1] = a[v * 3 + 1]; o[i * 3 + 2] = a[v * 3 + 2]; }); return o; };
                out.push({ sid: sid, name: m.name, color: by[k].c, pos: pick(m.pos), nrm: pick(m.nrm), idx: Uint32Array.from(idx) });
            });
        });
        d.meshes = out; return d;
    };
    // ── 읽기(OpenCascade 워커는 js/95) · 보관 ──
    var models = {}, loading = {}, drafts = {};
    window._pcbM3dDraft = function (key, v) { if (v === undefined) return drafts[key] || null; if (v) drafts[key] = v; else delete drafts[key]; };
    var of = function (key, fx) { return drafts[key] || (fx && fx.m3d && models[key] && models[key].at === fx.m3d.at ? { m3d: fx.m3d, model: models[key].model } : null); };
    window._pcbM3dLoad = async function (pairs) {   // [[key, fx]…] → 새로 읽은 수
        var n = 0;
        await Promise.all(pairs.map(async function (p) {
            var key = p[0], m = p[1] && p[1].m3d; if (!m || (models[key] && models[key].at === m.at)) return;
            if (!loading[key]) loading[key] = (async function () {
                var model = null;
                try { var r = await fetch(fileUrl(m.file + '.mesh.gz') + '&_cb=' + encodeURIComponent(m.at)); if (r.ok) model = await window._bp3dCodec.decode(await r.blob(), m.size); } catch (e) { /* 저장본이 없으면 원본으로 */ }
                if (!model) { var s = await fetch(fileUrl(m.file) + '&_cb=' + encodeURIComponent(m.at)); if (!s.ok) throw new Error('HTTP ' + s.status); model = await window._bp3dParse(await s.arrayBuffer(), /\.ig/i.test(m.file)); }
                models[key] = { at: m.at, model: model };
            })().finally(function () { delete loading[key]; });
            try { await loading[key]; n++; } catch (e) { models[key] = { at: m.at, model: null, err: String((e && e.message) || e) }; if (window._issueLog) { try { window._issueLog({ kind: 'pcb-m3d', msg: key + ' ' + models[key].err }); } catch (e2) { /* 무시 */ } } }
        }));
        return n;
    };
    // 3D 화면용 — 없으면 null. { geo, colors, box } (geo 는 판 좌표 방향까지 돌린 것, 자리는 부르는 쪽이 position 으로)
    window._pcbM3dMesh = function (T, key, fx, part, dir, th) {
        var d = of(key, fx); if (!d || !d.model) return null;
        var m = d.m3d, f = fitOf(bboxOf(d.model), m.q), off = m.off || [0, 0, 0], pl = place({ x: part.x, y: part.y, dir: dir, side: part.side }, th / 2), R = mul(pl.R, f.M), s = ap(pl.R, [f.t[0] + off[0], f.t[1] + off[1], f.t[2] + off[2]]);
        var pos = [], nor = [], idx = [], geo = new T.BufferGeometry(), colors = [], base = 0, by = {};
        d.model.meshes.forEach(function (x) { var c = x.color ? '#' + x.color.map(function (v) { return ('0' + Math.round(Math.min(1, Math.max(0, v)) * 255).toString(16)).slice(-2); }).join('') : '#9aa0a6'; (by[c] = by[c] || []).push(x); });
        Object.keys(by).forEach(function (c) {
            var st = idx.length;
            by[c].forEach(function (x) {
                for (var i = 0; i < x.pos.length; i += 3) { var p = x.pos, q = x.nrm; pos.push(R[0][0] * p[i] + R[0][1] * p[i + 1] + R[0][2] * p[i + 2] + s[0], R[1][0] * p[i] + R[1][1] * p[i + 1] + R[1][2] * p[i + 2] + s[1], R[2][0] * p[i] + R[2][1] * p[i + 1] + R[2][2] * p[i + 2] + s[2]); if (q) nor.push(R[0][0] * q[i] + R[0][1] * q[i + 1] + R[0][2] * q[i + 2], R[1][0] * q[i] + R[1][1] * q[i + 1] + R[1][2] * q[i + 2], R[2][0] * q[i] + R[2][1] * q[i + 1] + R[2][2] * q[i + 2]); else nor.push(0, 0, 0); }
                for (var k = 0; k < x.idx.length; k++) idx.push(x.idx[k] + base); base += x.pos.length / 3;
            });
            geo.addGroup(st, idx.length - st, colors.length); colors.push(c);
        });
        geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); geo.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); geo.setIndex(idx);
        if (d.model.meshes.some(function (x) { return !x.nrm; })) geo.computeVertexNormals();
        var top = f.size[2] + off[2], ctr = ap(pl.R, [off[0], off[1], 0]);
        return { geo: geo, colors: colors, o: pl.o, box: { x: part.x + ctr[0], y: part.y + ctr[1], sx: f.size[0], sy: f.size[1], rot: Math.atan2(-dir[0], dir[1]), h: top, l: f.size[0], w: f.size[1], m3d: true } };
    };

    // ── STEP 합치기 — 글로 된 파일이라 번호만 새로 매겨 이어 붙이고, 조립 관계(NAUO + 변환)로 놓는다. CAD 엔진 없이 원본 형상 그대로 ──
    var parse = window._pcbStepParse = function (text) {   // → [[id, 본문]…]
        var i = text.search(/\bDATA\s*(\([^;]*\))?\s*;/), out = []; if (i < 0) throw new Error('STEP DATA');
        i = text.indexOf(';', i) + 1; var st = i, q = false;
        for (; i < text.length; i++) {
            var c = text[i];
            if (c === "'") { q = !q; continue; } if (q) continue;
            if (c === '/' && text[i + 1] === '*') { var e = text.indexOf('*/', i + 2); if (e < 0) break; text = text.slice(0, i) + ' ' + text.slice(e + 2); continue; }
            if (c === ';') { var s = text.slice(st, i).trim(); st = i + 1; if (/^ENDSEC/.test(s)) break; var m = /^#(\d+)\s*=\s*([\s\S]*)$/.exec(s); if (m) out.push([+m[1], m[2].replace(/[\r\n]+\s*/g, '').trim()]); }
        }
        return out;
    };
    var refsOut = function (s, fn) { return s.split(/('(?:[^']|'')*')/).map(function (x, i) { return i % 2 ? x : x.replace(/#(\d+)/g, function (a, n) { return fn(+n); }); }).join(''); };
    var rootsOf = function (es) {   // 맨 위 제품 정의 + 그 형상
        var by = {}, child = {}, out = []; es.forEach(function (e) { by[e[0]] = e[1]; if (/^NEXT_ASSEMBLY_USAGE_OCCURRENCE\b/.test(e[1])) { var r = e[1].split(/'(?:[^']|'')*'/).join('').match(/#\d+/g) || []; if (r[1]) child[r[1].slice(1)] = 1; } });
        es.forEach(function (e) {
            if (!/^SHAPE_DEFINITION_REPRESENTATION\b/.test(e[1])) return;
            var r = e[1].match(/#(\d+)/g).map(function (x) { return +x.slice(1); }), pds = by[r[0]] || ''; if (!/^PRODUCT_DEFINITION_SHAPE\b/.test(pds)) return;
            var d = (pds.split(/'(?:[^']|'')*'/).join('').match(/#(\d+)/) || [])[1]; if (!d || child[d] || !/^PRODUCT_DEFINITION(_WITH_ASSOCIATED_DOCUMENTS)?\s*\(/.test(by[d] || '') || out.some(function (o) { return o.pd === +d; })) return;
            out.push({ pd: +d, rep: r[1] });
        });
        return out;
    };
    // parts: [{ text, at:[{ name, o:[x,y,z], x:[…], z:[…] }] }] — 첫 조각은 판(제자리)
    window._pcbStepMerge = function (title, parts) {
        var out = [], id = 0, put = function (s) { out.push('#' + (++id) + '=' + s + ';'); return '#' + id; };
        var A = function (s) { return String(s || '').replace(/[^\x20-\x7e]/g, '').replace(/'/g, "''").replace(/\\/g, '/').trim(); }, F = function (p) { return p.map(function (v) { return (Math.abs(v) < 1e-9 ? 0 : v).toFixed(6).replace(/0+$/, ''); }).join(','); };
        var axis = function (o, z, x) { return put("AXIS2_PLACEMENT_3D(''," + put("CARTESIAN_POINT('',(" + F(o) + '))') + ',' + put("DIRECTION('',(" + F(z) + '))') + ',' + put("DIRECTION('',(" + F(x) + '))') + ')'); };
        var kids = parts.map(function (p) {
            var es = parse(p.text), rs = rootsOf(es); if (!rs.length) throw new Error(_t('조립 기준을 찾지 못한 STEP 입니다', 'No root product in STEP'));
            // 기준 축을 그 형상의 구성원으로 넣어 준다 — 축이 형상 밖에 있으면 자리를 무시하는 CAD 가 있다
            var a0 = {}; rs.forEach(function (r) { a0[r.rep] = axis([0, 0, 0], [0, 0, 1], [1, 0, 0]); });
            var off = id, mx = 0; es.forEach(function (e) {
                if (e[0] > mx) mx = e[0]; var s = refsOut(e[1], function (n) { return '#' + (n + off); });
                if (a0[e[0]]) s = s.replace(/^([A-Z_]+\s*\(\s*'(?:[^']|'')*'\s*,\s*\()/, function (x) { return x + a0[e[0]] + ','; });
                out.push('#' + (e[0] + off) + '=' + s + ';');
            }); id = off + mx;
            return rs.map(function (r) { return { pd: '#' + (r.pd + off), rep: '#' + (r.rep + off), a0: a0[r.rep], at: p.at }; });
        });
        var nm = A(title) || 'PCB', app = put("APPLICATION_CONTEXT('core data for automotive mechanical design processes')"); put("APPLICATION_PROTOCOL_DEFINITION('international standard','automotive_design',2000," + app + ')');
        var pr = put("PRODUCT('" + nm + "','" + nm + "','',(" + put("PRODUCT_CONTEXT(''," + app + ",'mechanical')") + '))'); put("PRODUCT_RELATED_PRODUCT_CATEGORY('part',$,(" + pr + '))');
        var pd = put("PRODUCT_DEFINITION('design',''," + put("PRODUCT_DEFINITION_FORMATION('',''," + pr + ')') + ',' + put("PRODUCT_DEFINITION_CONTEXT('part definition'," + app + ",'design')") + ')'), pds = put("PRODUCT_DEFINITION_SHAPE('',''," + pd + ')');
        var ul = put('(LENGTH_UNIT()NAMED_UNIT(*)SI_UNIT(.MILLI.,.METRE.))'), ua = put('(NAMED_UNIT(*)PLANE_ANGLE_UNIT()SI_UNIT($,.RADIAN.))'), us = put('(NAMED_UNIT(*)SI_UNIT($,.STERADIAN.)SOLID_ANGLE_UNIT())');
        var ctx = put('(GEOMETRIC_REPRESENTATION_CONTEXT(3)GLOBAL_UNCERTAINTY_ASSIGNED_CONTEXT((' + put("UNCERTAINTY_MEASURE_WITH_UNIT(LENGTH_MEASURE(1.E-04)," + ul + ",'distance_accuracy_value','')") + '))GLOBAL_UNIT_ASSIGNED_CONTEXT((' + ul + ',' + ua + ',' + us + "))REPRESENTATION_CONTEXT('',''))");
        var axes = [axis([0, 0, 0], [0, 0, 1], [1, 0, 0])], todo = [];
        kids.forEach(function (rs) { rs.forEach(function (r) { r.at.forEach(function (a) { var ax = axis(a.o, a.z, a.x); axes.push(ax); todo.push([r, r.a0, ax, a.name]); }); }); });
        var rep = put("SHAPE_REPRESENTATION('" + nm + "',(" + axes.join(',') + '),' + ctx + ')'); put('SHAPE_DEFINITION_REPRESENTATION(' + pds + ',' + rep + ')');
        todo.forEach(function (t, i) {
            var na = put("NEXT_ASSEMBLY_USAGE_OCCURRENCE('" + (i + 1) + "','" + A(t[3]) + "',''," + pd + ',' + t[0].pd + ',$)');
            put('CONTEXT_DEPENDENT_SHAPE_REPRESENTATION(' + put("(REPRESENTATION_RELATIONSHIP('',''," + t[0].rep + ',' + rep + ')REPRESENTATION_RELATIONSHIP_WITH_TRANSFORMATION(' + put("ITEM_DEFINED_TRANSFORMATION('',''," + t[1] + ',' + t[2] + ')') + ')SHAPE_REPRESENTATION_RELATIONSHIP())') + ',' + put("PRODUCT_DEFINITION_SHAPE('Placement',''," + na + ')') + ')');
        });
        return "ISO-10303-21;\nHEADER;\nFILE_DESCRIPTION(('PCB assembly'),'2;1');\nFILE_NAME('" + nm + ".step','" + new Date().toISOString().slice(0, 19) + "',(''),(''),'','KORTEK PM','');\nFILE_SCHEMA(('AUTOMOTIVE_DESIGN { 1 0 10303 214 1 1 1 1 }'));\nENDSEC;\nDATA;\n" + out.join('\n') + '\nENDSEC;\nEND-ISO-10303-21;\n';
    };
    // 보드 STEP + 등록한 부품의 원본. 원본을 못 받거나 IGES 면 그 부품은 겉 크기 상자로 남기고 fail 에 적는다
    window._pcbStepFull = async function (title, m, look) {
        var by = {}, fail = [], th = m.board.th, ox = m.board.bbox[0], oy = m.board.bbox[1];
        m.list().forEach(function (p) { if (!p.mark && !p.ghost && p.m3d && p.fix && p.fix.m3d) (by[p.key] = by[p.key] || { m: p.fix.m3d, ps: [] }).ps.push(p); });
        var subs = [], omit = {};
        await Promise.all(Object.keys(by).map(async function (k) {
            var g = by[k], md = models[k] && models[k].model;
            try {
                if (/\.ig/i.test(g.m.file)) throw new Error('IGES');
                var r = await fetch(fileUrl(g.m.file) + '&_cb=' + encodeURIComponent(g.m.at)); if (!r.ok) throw new Error('HTTP ' + r.status);
                var t = new TextDecoder('latin1').decode(await r.arrayBuffer()); if (!rootsOf(parse(t)).length) throw new Error('root');
                var f = fitOf(bboxOf(md), g.m.q), off = g.m.off || [0, 0, 0];
                subs.push({ text: t, at: g.ps.map(function (p) { var pl = place({ x: p.ax - ox, y: p.ay - oy, dir: p.adir, side: p.side }, th / 2), R = mul(pl.R, f.M), s = ap(pl.R, [f.t[0] + off[0], f.t[1] + off[1], f.t[2] + off[2]]); return { name: p.ref + ' ' + p.code + (g.m.sub ? ' SUB-' + g.m.sub : ''), o: [pl.o[0] + s[0], pl.o[1] + s[1], pl.o[2] + s[2] + th / 2], x: R.map(function (q) { return q[0]; }), z: R.map(function (q) { return q[2]; }) }; }) });
                omit[k] = 1;
            } catch (e) { fail.push(k + ' (' + ((e && e.message) || e) + ')'); }
        }));
        if (window._pcbStdSteps && look !== 'src') { try { var sd = await window._pcbStdSteps(m); subs = subs.concat(sd.subs); Object.keys(sd.refs).forEach(function (x) { omit['@' + x] = 1; }); if (sd.fail) fail.push(_t('규격 모양 ', 'standard ') + sd.fail); } catch (e9) { /* 인터넷이 안 되면 상자로 */ } }   // 🧱 규격 부품(js/129)
        var r = window._pcbStepOfMount(title, m, look, omit); r.real = subs.reduce(function (a, s) { return a + s.at.length; }, 0); r.fail = fail;
        if (subs.length) r.text = window._pcbStepMerge(title + '_ASM', [{ text: r.text, at: [{ name: 'PCB', o: [0, 0, 0], x: [1, 0, 0], z: [0, 0, 1] }] }].concat(subs));
        return r;
    };

    window._pcbM3dBox = bboxOf;
    // 모형 하나 저장 — 원본·화면용 저장본은 NAS, 방향·자리는 치수 파일. st = { m3d:{q,off,file?,at?,size?}, model, buf?, orig } · 반환 = 저장한 값
    var saveModel = async function (key, name, fx, st) {
        var f = st.m3d.file, at = new Date().toISOString(), size = st.m3d.size;
        if (st.buf) {
            // 바꿔 넣을 땐 새 이름 — 같은 이름으로 덮으면 되돌리기(Ctrl+Z)가 새 모양을 가리킨다
            f = key.replace(/[^\w\-가-힣]+/g, '_') + ((fx && fx.m3d) || (window._pcbDimsHistHas && window._pcbDimsHistHas(key)) ? '_' + at.replace(/\D/g, '').slice(0, 14) : '') + (/\.ig/i.test(st.orig) ? '.igs' : '.stp'); size = st.buf.byteLength;
            var u = await window._dsPut(P.folder, new File([st.buf], f, { type: 'application/octet-stream' }), true); if (u && u.ok === false) throw new Error(u.error || 'NAS');
            try { await window._dsPut(P.folder, new File([await window._bp3dCodec.encode(st.model, size)], f + '.mesh.gz', { type: 'application/gzip' }), true); } catch (e3) { /* 저장본이 없으면 원본에서 다시 읽는다 */ }
        } else at = st.m3d.at;
        var sz = fitOf(bboxOf(st.model), st.m3d.q).size, v = { l: r2(sz[0]), w: r2(sz[1]), h: r2(sz[2] + (st.m3d.off || [0, 0, 0])[2]), src: 'm3d', name: String(name || '').slice(0, 80), m3d: { file: f, orig: st.orig, size: size, at: at, q: st.m3d.q, off: st.m3d.off, fit: 1 } }; if (st.m3d.from) v.m3d.from = st.m3d.from; if (st.m3d.sub) v.m3d.sub = st.m3d.sub;   // fit = 지금 방식으로 맞췄거나 사람이 본 것 — 없는 것(옛 등록)만 _pcbM3dRefit 이 다시 맞춘다
        if (fx) { if (fx.m3d) v.prev = fx.prev || null; else v.prev = fx; ['doc', 'img', 'model'].forEach(function (k) { if (fx[k]) v[k] = fx[k]; }); }
        if (await window._pcbDimsSave(key, v, true, st.group, st.refit) === false) return null; models[key] = { at: at, model: st.model };
        return v;
    };
    var guessPose = function (model, p0) {   // 조립 자리를 모를 때 — 아는 치수와 가장 맞는 방향
        var want = p0.conn || p0.src !== 'est' ? [p0.sizeL, p0.sizeW, p0.h] : [p0.sizeL, p0.sizeW, 0];
        return { q: window._pcbM3dGuess(bboxOf(model), p0.dirLong === 'v' ? [p0.sizeW, p0.sizeL, want[2]] : want), off: (p0.off0 || [0, 0]).map(r2).concat([0]) };
    };
    window._pcbM3dSave = function (row, part, o) { var ps = o.pose || guessPose(o.model, part); return saveModel(row.key, row.p.desc || row.p.name, row.p.fix, { m3d: { q: ps.q, off: ps.off, from: o.from }, model: o.model, buf: o.buf, orig: o.orig, group: o.group }); };

    /** 💡 이미 등록한 부품(LED·다이오드·콘덴서·커넥터·IC …)을 파일을 다시 올리지 않고 새 방식(극·깎인 모서리·뒤집어 달기, js/131)으로 맞춘다 (2026-12-17 사용자 요청)
     *  이 보드에서 확실할 때만 고친다. 극이 없는 부품은 지금 자세도 핀에 (거의) 똑같이 맞으면 1번 핀 표시가 다른 쪽을 가리킬 때만 — 사람이 [다른 방향] 으로 고른 것일 수 있다. 건드리지 않는 것: 보드 조립 파일에서 떼어 온 것(설계자가 놓은 자리 — 이름에 ' ▸ '), 사람이 손으로 밀어 맞춘 것, 한 번 고쳤거나 되돌린 것(m3d.fit) */
    window._pcbM3dRefit = async function (m) {
        var out = { done: [], hand: [], ask: [] }; if (!window._pcbM3dAuto || !window._pcbDimsRows || !window._pcbIsLed) return out;
        var info = m.pcb && m.pcb.parts, L = info ? m.list() : [], polar = function (r) { if (window._pcbIsLed(r.p)) return true; var mine = L.filter(function (x) { return r.refs.indexOf(x.ref) >= 0 && !x.mark; }); return !!(mine.length && window._pcbPoleOf && window._pcbPoleOf(mine, info)); };
        var R = window._pcbDimsRows(m).filter(function (r) { var d = r.p.fix && r.p.fix.m3d; return d && !d.fit && !/ ▸ /.test(d.orig || '') && models[r.key] && models[r.key].at === d.at && models[r.key].model; }), group = {}, spot = JSON.stringify(m.board.bbox);
        var like = function (a, b) { return String(rotQ(a.q).map(function (r) { return r.map(function (v) { return v + 0 || 0; }); })) === String(rotQ(b.q).map(function (r) { return r.map(function (v) { return v + 0 || 0; }); })) && [0, 1, 2].every(function (i) { return Math.abs(((a.off || [])[i] || 0) - ((b.off || [])[i] || 0)) < 0.05; }); };
        for (var i = 0; i < R.length; i++) {
            var row = R[i], key = row.key, old = row.p.fix.m3d, model = models[key].model, tag = spot + row.refs.join(); if (model.seen === tag) continue; model.seen = tag;   // 같은 보드를 다시 열 때 또 계산하지 않는다
            await new Promise(function (ok) { setTimeout(ok, 0); });   // 부품마다 화면에 차례를 넘긴다
            var pol = polar(row), r = window._pcbM3dAuto(m, row, model), re = false;
            if (pol && r && !r.sure && !model.reread && !/\.ig/i.test(old.file)) {   // 옛 저장본은 면 색이 없어 극 표시를 못 읽는다 — NAS 의 원본을 한 번 다시 읽는다
                model.reread = true;
                try { var s = await fetch(fileUrl(old.file) + '&_cb=' + encodeURIComponent(old.at)); if (s.ok) { var m2 = await window._bp3dParse(await s.arrayBuffer(), false); if (m2.meshes && m2.meshes.length) { m2.reread = true; m2.seen = tag; var r2b = window._pcbM3dAuto(m, row, m2); if (r2b && r2b.sure) { r = r2b; model = m2; re = true; } } } } catch (e) { /* 원본을 못 읽으면 있는 것으로 */ }
            }
            if (!r || !r.sure) { out.ask.push(key); continue; }
            if (like(old, r)) continue;
            var tied = r.alts.filter(function (a) { return like(old, a); })[0]; if (!pol && tied && r.pin1 !== true && tied.e - r.cost < 0.3) { out.hand.push(key); continue; }
            var o0 = row.p.off0 || [0, 0], of = old.off || [0, 0, 0], byApp = r.alts.some(function (a) { return like(old, a); }) || (!of[2] && [[0, 0], o0].some(function (z) { return Math.abs(of[0] - z[0]) < 0.05 && Math.abs(of[1] - z[1]) < 0.05; }));   // 앱이 놓던 자리(핀 맞춤의 후보 · 크기로 짐작한 가운데)인가
            if (!byApp) { out.hand.push(key); continue; }
            var v = await saveModel(key, row.p.desc || row.p.name, row.p.fix, { m3d: { q: r.q, off: r.off, file: old.file, at: old.at, size: old.size }, model: model, orig: old.orig, group: group, refit: old }); if (!v) continue;
            if (re) { try { await window._dsPut(P.folder, new File([await window._bp3dCodec.encode(model, old.size)], old.file + '.mesh.gz', { type: 'application/gzip' }), true); } catch (e3) { /* 색은 다음에 */ } }
            out.done.push(key);
        }
        return out;
    };

    // ── 등록·맞추기 칸(📏 치수 칸 자리) ──
    window._pcbM3dPanel = function (el, m, row, ctx) {
        var key = row.key, fx = row.p.fix, p0 = row.p, cur = of(key, fx), st = cur ? { m3d: JSON.parse(JSON.stringify(cur.m3d)), model: cur.model, buf: null, orig: cur.m3d.orig || cur.m3d.file } : null, pn = window._pcbApvItem ? window._pcbApvItem(key, p0.desc, null).pn : '';
        var BT = 'height:26px; padding:0 9px; border:1px solid #ced4da; border-radius:6px; background:#fff; cursor:pointer; font-size:12px; white-space:nowrap;', busy = '';
        m.focus(row.refs);
        var pt0 = ((m.pcb && m.pcb.parts) || {})[row.refs[0]] || {}, sub = { open: !(fx && fx.m3d), q: '', pads: Object.keys(pt0.pins || {}).length || pt0.npin || 0 };   // 🔁 등록된 3D 에서 고르기(js/135)
        var auto = '', alts = [], sure = false, autoPose = function (model) {   // 핀을 패드에 맞댄다(js/131). 못 맞추면 크기로 짐작
            var r = window._pcbM3dAuto && window._pcbM3dAuto(m, row, model);
            alts = r ? r.alts : []; sure = !!(r && r.sure);
            auto = !r ? _t('핀과 패드를 맞추지 못했습니다 — 크기로 짐작한 방향이니 직접 맞춰 주세요', 'Could not match pins to pads — please align by hand') : r.led === true && r.sure ? _t('✅ 핀을 패드에 맞췄습니다 — LED 의 깎인 모서리도 맞췄습니다', 'Pins matched to pads, the LED corner mark included') : r.led != null ? _t('핀은 패드에 맞지만 확실하지 않습니다 — LED 의 깎인 모서리(테두리)가 보드의 GND·1번 핀 쪽인지 보고 틀리면 [다른 방향] 을 누르세요', 'Pins match, but please check the LED corner mark (GND / pin 1) and use [Other direction] if wrong') : r.pole === false ? _t('핀은 패드에 맞지만 ＋/− 가 어느 쪽인지 정하지 못했습니다 — 극 표시를 보고 틀리면 [다른 방향] 을 누르세요', 'Pins match, but the polarity could not be decided — check the mark and use [Other direction] if wrong') : r.pole && !r.sure ? _t('핀과 극 표시를 맞췄지만 확실하지 않습니다 — ＋/− 를 한 번 확인하세요', 'Pins and polarity matched, but please double-check + / −') : r.pole ? _t('✅ 핀을 패드에 맞췄습니다 — ＋/− 극도 맞췄습니다', 'Pins matched to pads, polarity included') : r.polar ? _t('핀은 패드에 맞습니다 — 모형에서 극 표시를 못 찾았으니 ＋/− 를 확인하세요', 'Pins match — no polarity mark found in the model, please check + / −') : r.sure ? (r.pin1 ? _t('✅ 핀을 패드에 맞췄습니다 — 1번 핀 표시도 맞췄습니다', 'Pins matched to pads, pin 1 mark included') : _t('✅ 핀을 패드에 맞췄습니다', 'Pins matched to pads')) : r.pin1 === false ? _t('핀은 패드에 맞지만 1번 핀이 어느 쪽인지 모릅니다 — 모형의 점 표시를 보고 틀리면 [다른 방향] 을 누르세요', 'Pins match, but pin 1 is unknown — check the dot and use [Other direction] if wrong') : _t('핀은 패드에 맞지만 방향이 둘 이상 가능합니다 — 앞뒤가 틀리면 [다른 방향] 을 누르세요', 'Pins match, but more than one direction fits — use [Other direction] if wrong');
            return r ? { q: r.q, off: r.off } : guessPose(model, p0);
        };
        var altNow = function () { var i = alts.map(function (x) { return String(x.q); }).indexOf(String(st.m3d.q)); return i < 0 ? 0 : i; };
        var done = function () { drafts = {}; window._pcbM3dStep = null; m.redo(); ctx.back(); };
        // ↶ 이 칸에서 맞춘 걸음 — Ctrl+Z·단추. 모양(파일)을 바꾼 것도 한 걸음
        var snap = function () { return st ? { q: JSON.stringify([st.m3d.q, st.m3d.off || [0, 0, 0]]), st: Object.assign({}, st, { m3d: JSON.parse(JSON.stringify(st.m3d)) }), auto: auto, alts: alts } : { q: '', st: null, auto: '', alts: [] }; };
        var hs = [snap()], hi = 0, go = function (i) {
            if (busy || i < 0 || i >= hs.length || i === hi) return false;
            var h = hs[hi = i]; st = h.st ? Object.assign({}, h.st, { m3d: JSON.parse(JSON.stringify(h.st.m3d)) }) : null; auto = h.auto; alts = h.alts;
            if (st) drafts[key] = { m3d: st.m3d, model: st.model }; else delete drafts[key];
            m.redo(); m.select([]); draw(); return true;
        };
        window._pcbM3dStep = function (d) { return el.isConnected && el.querySelector('[data-m3="back"]') ? go(hi + d) : null; };   // null = 이 칸이 안 열려 있음
        var show = function () {
            if (st) { var n = snap(), o = hs[hi]; if (n.q !== o.q || !o.st || n.st.model !== o.st.model) { hs = hs.slice(0, hi + 1); hs.push(n); hi = hs.length - 1; } drafts[key] = { m3d: st.m3d, model: st.model }; m.redo(); m.select([]); } draw();
        };
        var num = function (i, lbl, tip) { return '<label title="' + _esc(tip) + '" style="display:flex; align-items:center; gap:3px;">' + _esc(lbl) + '<input data-m3o="' + i + '" type="number" step="0.1" value="' + r2((st.m3d.off || [0, 0, 0])[i]) + '" style="width:62px; height:24px; box-sizing:border-box; border:1px solid #ced4da; border-radius:4px; text-align:right;"></label>'; };
        var draw = function () {
            var ls = el.querySelector('[data-m3slist]'), lt = ls ? ls.scrollTop : 0, pg = el.firstChild && el.querySelector('[data-m3="back"]') ? el.firstChild.scrollTop : 0;
            var sz = st ? fitOf(bboxOf(st.model), st.m3d.q).size : null;
            el.innerHTML = '<div style="padding:8px 10px; font-size:12px; color:#333; line-height:1.7; overflow:auto; flex:1;">'
                + '<div style="display:flex; align-items:center; gap:6px;"><button data-m3="back" title="' + _esc(_t('치수 목록으로', 'Back')) + '" style="' + BT + '">←</button><b style="flex:1; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">🧊 ' + _esc(_t('부품 3D — ', 'Part 3D — ') + key) + '</b></div>'
                + '<div style="color:#555; margin:4px 0;" title="' + _esc(p0.desc) + '">' + _esc(p0.desc || p0.name) + '<br>' + _esc(row.refs.slice(0, 8).join(' ') + (row.refs.length > 8 ? ' …' : '')) + '</div>'
                + '<div data-m3drop style="border:1.5px dashed #adb5bd; border-radius:8px; padding:14px 8px; text-align:center; color:#555; background:#f8f9fa;">' + (busy ? '⏳ ' + _esc(busy) : _esc(_t('제조사 STEP 파일을 여기에 끌어 놓거나', 'Drop the maker STEP file here or')) + '<br><button data-m3="pick" style="' + BT + ' margin-top:5px;">📎 ' + _esc(_t('파일 올리기', 'Choose file')) + '</button> ' + (pn ? '<button data-m3="web" title="' + _esc(_t('브라우저 새 탭에서 이 품번의 STEP 을 찾습니다(제조사·SnapEDA·3DContentCentral 등 — 내려받기는 직접)', 'Search the web for this part number')) + '" style="' + BT + '">🔍 ' + _esc(_t('웹에서 찾기', 'Find online')) + '</button>' : '')) + '<input type="file" data-m3file accept=".stp,.step,.igs,.iges,.zip" style="display:none;"></div>'
                + (window._pcbSubHtml && !busy ? window._pcbSubHtml(row, sub, st && st.m3d.sub) : '')
                + (hs.length > 1 ? '<div style="display:flex; gap:5px; margin-top:8px;">' + [['undo', '↶ ' + _t('되돌리기', 'Undo'), hi > 0, 'Ctrl+Z'], ['redo', '↷ ' + _t('다시', 'Redo'), hi < hs.length - 1, 'Ctrl+Y'], ['first', '↺ ' + _t('처음으로', 'Reset'), hi > 0, _t('이 칸을 열었을 때로', 'As when opened')]].map(function (x) { return '<button data-m3="' + x[0] + '"' + (x[2] ? '' : ' disabled') + ' title="' + _esc(x[3]) + '" style="' + BT + '">' + _esc(x[1]) + '</button>'; }).join('') + '</div>' : '')
                + (st ? '<div style="margin-top:8px; border-top:1px solid #eef1f4; padding-top:6px;"><div style="color:#555;">' + _esc(st.orig) + '</div><div>' + _esc(_t('크기 ', 'Size ')) + '<b>' + sz.map(r2).join(' × ') + '</b> <span style="color:#888;">' + _esc(_t('(폭 × 깊이 × 높이)', '(W × D × H)')) + '</span></div>'
                    + (auto ? '<div data-m3auto style="color:#333; line-height:1.4; margin-top:2px;">' + _esc(auto) + '</div>' : '') + '<button data-m3="auto" title="' + _esc(_t('모형의 핀을 이 보드의 패드에 맞대어 방향·자리·높이를 정합니다', 'Match pins to pads')) + '" style="' + BT + ' margin-top:4px;">🧭 ' + _esc(_t('자동 맞춤', 'Auto align')) + '</button>' + (alts.length > 1 ? ' <button data-m3="alt" title="' + _esc(_t('핀이 패드에 맞는 다른 방향을 차례로 보여 줍니다', 'Next direction that also fits')) + '" style="' + BT + ' margin-top:4px;">🔄 ' + _esc(_t('다른 방향 ', 'Other direction ') + (altNow() + 1) + '/' + alts.length) + '</button>' : '')
                    + '<div style="margin-top:4px;">' + _esc(_t('돌리기 90°', 'Rotate 90°')) + ' <button data-m3r="0" style="' + BT + '">↕ ' + _esc(_t('앞뒤로 굴리기', 'Tip')) + '</button> <button data-m3r="1" style="' + BT + '">↔ ' + _esc(_t('옆으로 굴리기', 'Roll')) + '</button> <button data-m3r="2" style="' + BT + '">⟳ ' + _esc(_t('제자리 돌리기', 'Spin')) + '</button></div>'
                    + '<div style="display:flex; flex-wrap:wrap; gap:8px; margin-top:6px;">' + num(0, _t('좌우', 'X'), _t('핀이 늘어선 방향(mm)', 'Along pins')) + num(1, _t('앞뒤', 'Y'), _t('꽂는 방향(mm) — 앞이 +', 'Toward front')) + num(2, _t('높이', 'Z'), _t('판 면에서 위로(mm) — 핀이 판을 뚫고 내려가면 −', 'Up from board (− when pins go through)')) + '</div>'
                    + '<div style="color:#888; line-height:1.4; margin-top:5px;">' + _esc(_t('왼쪽 3D 를 보며 패드와 핀이 맞게 하세요. 모든 ' + row.refs.length + '곳에 같이 적용됩니다.', 'Align pins with pads in the 3D view; applies to all places.')) + '</div>'
                    + '<div style="display:flex; gap:6px; margin-top:8px;"><button data-m3="save" style="height:30px; padding:0 14px; border:none; border-radius:6px; background:#2b8a3e; color:#fff; font-weight:600; cursor:pointer;">' + _esc(st.m3d.sub ? _t('대체품으로 등록', 'Save as substitute') : _t('이대로 등록', 'Save')) + '</button>' + (fx && fx.m3d ? '<button data-m3="del" style="' + BT + ' color:#c92a2a;">🗑️ ' + _esc(_t('3D 등록 풀기', 'Remove')) + '</button>' : '') + '</div></div>' : '')
                + '<div style="color:#888; line-height:1.4; margin-top:10px;">' + _esc(_t('자재코드 ' + key + ' 를 쓰는 다른 보드에도 적용됩니다. STEP(.stp .step)·IGES 를 읽습니다 — SolidWorks·STL 은 STEP 으로 저장해 올리세요. 📦 STEP 저장에는 STEP 원본이 그대로 들어갑니다(IGES 는 상자).', 'Applies to every board using this code. STEP/IGES only.')) + '</div></div>';
            ls = el.querySelector('[data-m3slist]'); if (ls) ls.scrollTop = lt; if (pg) el.firstChild.scrollTop = pg;
        };
        var take = async function (file) {
            if (!file || busy) return;
            try {
                if (file.size > P.maxMB * 1048576) throw new Error(_t('파일이 ' + P.maxMB + 'MB 를 넘습니다', 'File too large'));
                var buf = await file.arrayBuffer(), name = file.name;
                if (/\.zip$/i.test(name)) { var zs = (await window._pcbExpand([{ name: name, u8: new Uint8Array(buf) }])).filter(function (f) { return f.u8 && P.exts.test(f.name); }); if (!zs.length) throw new Error(_t('압축 파일 안에 STEP 이 없습니다', 'No STEP in the zip')); name = zs[0].name.split('/').pop(); buf = zs[0].u8.slice().buffer; }
                if (!P.exts.test(name)) throw new Error(_t('STEP·IGES 파일만 읽을 수 있습니다 — CAD 에서 STEP 으로 저장해 올려 주세요', 'Only STEP/IGES'));
                busy = _t('3D 를 읽는 중… (처음엔 읽기 엔진을 받습니다)', 'Reading 3D…'); draw();
                var keep = buf.slice(0), model = await window._bp3dParse(buf, /\.ig/i.test(name)); busy = '';
                if (!model.meshes || !model.meshes.some(function (x) { return x.idx && x.idx.length; })) throw new Error(_t('파일에 3D 형상이 없습니다', 'No solid in file'));
                st = { model: model, buf: keep, orig: name, m3d: autoPose(model) };
                // 🧬 핀 수가 다른 대표 파일이면 이 부품의 핀 수로 바꾼다(js/134)
                var sp = window._pcbVarySpec && window._pcbVarySpec(row), vn = sp && !/\.ig/i.test(name) ? window._pcbVaryCount(row, model, name) : 0, hv = vn ? window._pcbVaryFor(m, row, model, vn) : null;
                if (hv) { st = { model: hv.model, buf: hv.buf, orig: window._pcbVaryTitle(name, sp.pins), m3d: autoPose(hv.model) }; st.m3d.from = { file: '', n: hv.from }; st.fam = keep; auto = '🧬 ' + _t(hv.from + '핀 파일에서 ' + sp.pins + '핀 모형을 만들었습니다. ', 'Generated ' + sp.pins + ' pins from a ' + hv.from + '-pin file. ') + auto; }
                show();
            } catch (e) { busy = ''; draw(); ctx.toast('⚠️ ' + ((e && e.message) || e), 'error', 7000); }
        };
        var takeSub = async function (k) {   // 등록된 3D 를 이 보드에 얹어 본다 — 저장은 사람이 [대체품으로 등록]
            var it = (window._pcbDimsNow() || {})[k], d = it && it.m3d; if (!d || busy) return; if (!d.q) d = Object.assign({ q: [0, 0, 0] }, d);   // 계열 대표는 방향을 모를 수 있다
            try {
                busy = _t('3D 를 불러오는 중…', 'Loading 3D…'); draw(); await window._pcbM3dLoad([[k, it]]); busy = ''; if (!el.isConnected || !el.querySelector('[data-m3="back"]')) return;
                var md = models[k] && models[k].at === d.at && models[k].model; if (!md) throw new Error(_t('3D 파일을 읽지 못했습니다', 'Could not read the 3D file'));
                var ps = autoPose(md), same = function (q) { return String(rotQ(q).map(function (r) { return r.map(function (v) { return v + 0 || 0; }); })); };
                if (!alts.length) ps = { q: d.q.slice(), off: (d.off || [0, 0, 0]).slice() };   // 핀이 안 맞으면 원래 자재에서 맞춰 둔 방향·자리로
                else if (!sure) { var b = alts.filter(function (x) { return same(x.q) === same(d.q); })[0]; if (b) ps = { q: b.q, off: b.off.slice() }; }
                if (!alts.length) auto = _t('⚠️ 핀이 이 보드의 패드와 맞지 않습니다 — 모양만 빌리는 것이니 크기와 자리를 보고 정하세요', 'Pins do not match these pads — check size and position');
                auto = window._pcbSubWarn(row, k, sub.pads) + auto;
                st = { model: md, buf: null, orig: _t('대체 ', 'Substitute ') + k.replace(/^FAM:/, '') + ' — ' + (d.orig || d.file), m3d: Object.assign(ps, { file: d.file, at: d.at, size: d.size, sub: k }) };
                show();
            } catch (e) { busy = ''; draw(); ctx.toast('⚠️ ' + ((e && e.message) || e), 'error', 7000); }
        };
        draw();
        el.onkeydown = null;
        el.oninput = function (e) { if (!e.target.matches || !e.target.matches('[data-m3sq]')) return; sub.q = e.target.value; el.querySelector('[data-m3slist]').innerHTML = window._pcbSubRows(row, sub, st && st.m3d.sub); };
        el.ondragover = function (e) { e.preventDefault(); e.stopPropagation(); };
        el.ondrop = function (e) { e.preventDefault(); e.stopPropagation(); take(e.dataTransfer.files[0]); };
        el.onchange = function (e) {
            if (e.target.matches('[data-m3file]')) { take(e.target.files[0]); return; }
            var i = e.target.getAttribute('data-m3o'); if (i != null && st) { st.m3d.off = st.m3d.off || [0, 0, 0]; st.m3d.off[+i] = parseFloat(e.target.value) || 0; show(); }
        };
        el.onclick = async function (e) {
            var sr = e.target.closest('[data-m3sub]'), so = e.target.closest('[data-m3="subopen"]'); if ((sr || so) && !busy) { if (so) { sub.open = !sub.open; draw(); } else takeSub(sr.getAttribute('data-m3sub')); return; }
            var b = e.target.closest('button'); if (!b || busy) return; var a = b.getAttribute('data-m3'), r = b.getAttribute('data-m3r');
            if (r != null) {   // 지금 보이는 축으로 돌린다 — 돌린 결과와 같은 q 를 24방향에서 찾는다
                var want = mul(rotQ([r === '0' ? 1 : 0, r === '1' ? 1 : 0, r === '2' ? 1 : 0]), rotQ(st.m3d.q)), hit = null;
                for (var x = 0; x < 4; x++) for (var y = 0; y < 4; y++) for (var z = 0; z < 4; z++) if (!hit && String(rotQ([x, y, z]).map(function (k) { return k.map(function (v) { return v + 0 || 0; }); })) === String(want.map(function (k) { return k.map(function (v) { return v + 0 || 0; }); }))) hit = [x, y, z];
                if (hit) st.m3d.q = hit; show(); return;
            }
            if (a === 'alt' && st) { var nx = alts[(altNow() + 1) % alts.length]; st.m3d.q = nx.q; st.m3d.off = nx.off.slice(); show(); return; }
            if (a === 'auto' && st) { var fr = st.m3d.from; Object.assign(st.m3d, autoPose(st.model)); if (fr) st.m3d.from = fr; show(); return; }
            if (a === 'undo' || a === 'redo' || a === 'first') { go(a === 'undo' ? hi - 1 : a === 'redo' ? hi + 1 : 0); return; }
            if (a === 'back') { done(); return; }
            if (a === 'pick') { el.querySelector('[data-m3file]').click(); return; }
            if (a === 'web') { window.open(P.find + encodeURIComponent('"' + pn + '" STEP 3D model'), '_blank', 'noopener'); return; }
            if (a === 'del') {
                if (!confirm(_t(key + ' 의 3D 등록을 풉니다(다른 보드에서도 상자·규격 모양으로 돌아갑니다). NAS 의 파일은 남습니다.', 'Remove the 3D model of ' + key + '?'))) return;
                try { await window._pcbDimsSave(key, fx.m3d.from ? Object.assign({}, fx.prev || {}, { novary: 1 }) : fx.prev || null, true); ctx.toast(_t('3D 등록을 풀었습니다', 'Removed'), 'success'); done(); } catch (e2) { ctx.toast('⚠️ ' + ((e2 && e2.message) || e2), 'error'); }
                return;
            }
            if (a === 'save' && st) {
                busy = _t('저장하는 중…', 'Saving…'); draw();
                try {
                    if (st.m3d.from && st.fam) st.m3d.from = await window._pcbVaryKeep(st.orig, st.fam, st.m3d.from.n);   // 대표 원본도 남긴다 — 다른 핀 수는 여기서
                    await saveModel(key, p0.desc || p0.name, fx, st);
                    ctx.toast('✅ ' + key + ' ' + (st.m3d.sub ? _t('유사 대체 3D 를 등록했습니다 — 진짜 파일을 올리면 바뀝니다', 'substitute 3D saved') : _t('3D 를 등록했습니다 — 같은 자재는 다른 보드에도 적용됩니다', '3D model saved')), 'success'); busy = ''; done(); if (window._pcbVaryRun) window._pcbVaryRun(m);
                } catch (e4) { busy = ''; draw(); ctx.toast('⚠️ ' + _t('저장하지 못했습니다: ', 'Save failed: ') + ((e4 && e4.message) || e4), 'error', 7000); }
            }
        };
    };
})();
