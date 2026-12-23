// 📏 회로 3D 의 치수 — 기구 설계에 쓸 수 있게 (2026-12-15 사용자 요청 "의미있는 치수로 기구 설계에 사용하고 싶은데 방법 없어?", "COIL 같은 건 BOM 에 치수가 있는데 참조하면 좋겠다")
//   부품 하나의 크기는 네 단계 중 가장 믿을 만한 것으로 정하고 **어디서 왔는지 늘 같이 보여 준다**:
//     fix 확정(사람이 승인원·제조사 도면을 보고 넣은 값, 자재코드별 팀 공용) → apv 승인원 도면에서 AI 가 읽고 검산에 맞은 값(사람 확인 전, js/123) → bom BOM 내역에 적힌 치수(15X15X8 · 8X11.5 · BGA(14X14X1.06)) →
//     pkg 규격 패키지의 최대 높이(SOIC-8 1.75 …) → est 어림(종류 대표값 — 기구 설계에 쓰면 안 됨).
//   내보내기는 STEP(AP214) — 판(외곽·구멍) + 부품마다 솔리드 하나, 이름에 부품 번호·코드·출처. 라이브러리 없이 글로 쓴다.
(function () {
    'use strict';
    var D = window.PCB_DIMS = window.PCB_DIMS || {
        store: 'App_Config/PcbPartDims.json',
        // 🔎 설치지점이 없는 BOM 에서 도면 부품 이름 ↔ 품번 잇기 — 품번으로 볼 최소 글자 수 · 품번이 아닌 말(포장 규격·정격 — 여러 부품이 같이 쓴다)
        pnMin: 7, pnNot: '^(SOT|SOD|SOP|SOIC|SSOP|TSSOP|MSOP|HSOP|QSOP|DO\\d|DO-|DFN|QFN|LQFP|TQFP|QFP|BGA|SMD|SMT|TO\\d|TO-)|^[\\d./]+(V|A|MA|W|OHM|PF|NF|UF|UH|MHZ|MM)$',
        holeMin: 2.0,      // 이 지름(mm) 이상인 구멍만 판에 뚫는다(나사·가이드) — 비아·부품 다리 구멍은 뺀다
        src: {
            fix: { ko: '확정', en: 'Confirmed', c: '#2b8a3e', rgb: [0.35, 0.62, 0.38] }, bom: { ko: 'BOM 치수', en: 'BOM size', c: '#1971c2', rgb: [0.36, 0.5, 0.68] },
            m3d: { ko: '3D 파일', en: '3D model', c: '#0b7285', rgb: [0.2, 0.55, 0.6] },
            apv: { ko: '승인원', en: 'Approval dwg', c: '#7048e8', rgb: [0.5, 0.4, 0.75] },
            pkg: { ko: '규격 최대', en: 'Package max', c: '#5f6b76', rgb: [0.45, 0.47, 0.5] }, est: { ko: '어림', en: 'Estimate', c: '#d9480f', rgb: [0.93, 0.5, 0.2] }
        },
        thicks: [0.4, 0.6, 0.8, 1, 1.2, 1.4, 1.6, 2, 2.4, 3.2],   // 고르는 판 두께(mm)
        thickCtx: 'SIZE|\\d\\s*L\\b|FR-?4|PCB|THICK',            // 이 말이 같이 있는 글자만 '1.6T' 를 두께로 읽는다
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
        if (/^LED\b/.test(head)) {   // LED — `3.2/3.2,TOP` 은 몸체 가로/세로, `3.8/0.6,ANG`(옆으로 빛나는 것)은 폭/높이(실측 승인원 5종과 일치). TOP 의 높이는 승인원에서(js/123)
            m = /,(\d{1,2}(?:\.\d+)?)\/(\d{1,2}(?:\.\d+)?)\s*,\s*(TOP|ANG)/i.exec(s); if (!m || !(+m[1] >= 0.5) || !(+m[2] >= 0.2)) return null;
            return /ANG/i.test(m[3]) ? { led: 'ang', len: +m[1], h: +m[2] } : { led: 'top', l: Math.max(+m[1], +m[2]), w: Math.min(+m[1], +m[2]) };
        }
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
    window._pcbDimsNow = function () { return _fix || {}; };   // 지금 들고 있는 팀 공용 값(기다리지 않음)
    // 🔎 도면 부품 이름에 품번이 들어 있는 자재 하나(둘 이상이면 null — 추측 안 함). list = [{ code, desc }] (2026-12-17 사용자 지적 "등록한 3D 를 다른 보드에서 못 가져온다")
    window._pcbCodeByName = function (name, list) {
        var flat = function (s) { return String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); }, nm = flat(name), no = new RegExp(D.pnNot, 'i'), hit = {}; if (nm.length < D.pnMin) return null;
        (list || []).forEach(function (it) {
            String(it.desc || '').replace(/=\s*/g, '').split(/[,>\s]+/).forEach(function (t) { var f = flat(t); if (f.length >= D.pnMin && /\d/.test(f) && /[A-Z]/.test(f) && !no.test(t) && nm.indexOf(f) >= 0) hit[it.code] = it; });
        });
        var k = Object.keys(hit); return k.length === 1 ? hit[k[0]] : null;
    };
    window._pcbDimsLoad = async function (force) {
        if (_fix && !force && Date.now() - _fixAt < 60000) return _fix;
        if (!window.nasAppFile) return (_fix = _fix || {});
        try { var j = await window.nasAppFile.get(D.store, { json: true }); _fix = (j && j.items) || {}; _fixAt = Date.now(); }
        catch (e) { if (!_fix) _fix = {}; if (window._issueLog) { try { window._issueLog({ kind: 'pcb-dims-read', msg: String(e && e.message || e) }); } catch (e2) { /* 무시 */ } } }
        return _fix;
    };
    // 하나를 고친다 — 쓰기 직전에 다시 읽어 남이 넣은 값을 안 지운다. 못 읽으면 안 쓴다
    window._pcbDimsSave = async function (key, val, force, group, refit) {   // group = 한 번에 되돌릴 묶음(같은 값끼리) · force = 3D 등록(js/124) — 그 밖은 등록된 3D 를 건드리지 않는다 · refit = 앱이 스스로 다시 맞춘 것(고치기 전 m3d) — 그 사이 남이 바꿨으면 안 쓰고, 되돌리면 다시 손대지 않게 표시를 남긴다
        if (!window.nasAppFile) throw new Error(_t('NAS 에 연결돼 있지 않습니다', 'NAS is not connected'));
        var j = await window.nasAppFile.get(D.store, { json: true });   // 없으면 null, 읽기 실패면 던진다
        var items = (j && j.items) || {};
        var has = !force && items[key] && items[key].m3d ? items[key] : null;
        if (has) val = Object.assign({}, val || {}, { m3d: has.m3d, prev: has.prev, src: 'm3d', l: has.l, w: has.w, h: has.h });
        var before = copy(items[key]);
        if (refit) { if (!before || JSON.stringify(before.m3d) !== JSON.stringify(refit)) return false; before.m3d.fit = 'keep'; }
        if (val) items[key] = Object.assign({}, val, { by: window._appUserKey || window._nasAccount || '', at: new Date().toISOString() }); else delete items[key];
        await window.nasAppFile.put(D.store, { v: 1, savedAt: new Date().toISOString(), items: items });
        _fix = items; _fixAt = Date.now();
        if (val && val.m3d && val.m3d.from && !(before && before.m3d)) before = Object.assign({}, before || {}, { novary: 1 });   // 🧬 자동으로 만든 것을 되돌리면 다시 만들지 않는다(js/134)
        var ch = { key: key, a: before, b: copy(items[key]) }, top = H.list[H.i - 1];
        if (group && top && H.i === H.list.length && top.g === group) top.ch.push(ch);
        else { H.list = H.list.slice(0, H.i); H.list.push({ g: group || null, ch: [ch] }); if (H.list.length > 60) H.list.shift(); H.i = H.list.length; }
    };
    // ↶ 되돌리기 — 이 보드를 연 뒤 이 화면에서 저장한 것만. 그 사이 다른 사람이 바꾼 부품은 되돌리지 않는다(팀 공용 파일)
    var H = { k: '', list: [], i: 0 }, copy = function (v) { return v ? JSON.parse(JSON.stringify(v)) : null; };
    window._pcbDimsHistFor = function (k) { if (H.k !== k) H = { k: k, list: [], i: 0 }; };
    window._pcbDimsHistHas = function (key) { return H.list.some(function (e) { return e.ch.some(function (c) { return c.key === key; }); }); };
    window._pcbDimsUndo = async function (dir) {   // -1 되돌리기 · 1 다시 → { keys } · 없으면 null
        var h = H, e = h.list[dir < 0 ? h.i - 1 : h.i]; if (!e) return null;
        var j = await window.nasAppFile.get(D.store, { json: true }), items = (j && j.items) || {}, from = dir < 0 ? 'b' : 'a', to = dir < 0 ? 'a' : 'b', last = {};
        (dir < 0 ? e.ch.slice().reverse() : e.ch).forEach(function (c) { if (!last[c.key]) last[c.key] = { now: c[from] }; last[c.key].to = c[to]; });
        var keys = Object.keys(last), bad = keys.filter(function (k) { return JSON.stringify(items[k] || null) !== JSON.stringify(last[k].now); });
        if (bad.length) { h.list.splice(dir < 0 ? h.i - 1 : h.i, 1); if (dir < 0) h.i--; throw new Error(_t(bad.join(', ') + ' 은(는) 그 사이 다른 곳에서 바뀌어 되돌리지 않았습니다', bad.join(', ') + ' was changed elsewhere — not undone')); }
        keys.forEach(function (k) { if (last[k].to) items[k] = copy(last[k].to); else delete items[k]; });
        await window.nasAppFile.put(D.store, { v: 1, savedAt: new Date().toISOString(), items: items });
        _fix = items; _fixAt = Date.now(); h.i += dir;
        if (window._pcbM3dLoad) await window._pcbM3dLoad(keys.map(function (k) { return [k, items[k]]; }));
        return { keys: keys };
    };

    // 부품 하나의 치수 {l 긴 쪽, w 짧은 쪽, h 높이, dia, f 핀→앞면, src(높이의 출처), xy(가로세로의 출처)} — 모르는 칸은 null
    window._pcbDimOf = function (part, bom) {
        var key = window._pcbDimKey(part, bom), fx = (_fix || {})[key], out = { key: key, l: null, w: null, h: null, src: 'est', xy: 'pcb', fix: fx || null };
        var dd = bom ? window._pcbDescDims(bom.desc, bom.grp) : null, txt = (bom ? String(bom.desc || '').replace(/=\s*/g, '') + ' ' : '') + String(part.foot || '');
        if (dd && dd.l) { out.l = dd.l; out.w = dd.w; out.round = dd.round; out.xy = 'bom'; }
        if (dd && dd.dia) { out.can = dd.round ? 'radial' : 'smd'; out.dia = dd.dia; if (!dd.round) out.l = out.w = dd.dia + 0.3; }   // 표면실장형 받침은 캔 지름보다 0.3 크다(5→5.3 · 6.3→6.6 · 8→8.3)
        if (dd && dd.h) { out.h = dd.h; out.src = 'bom'; }
        else {
            var h = dd && dd.pkgH;
            if (!h && !(bom && /^\s*(CON|JACK)/i.test(bom.desc || ''))) h = pkgH(txt);
            if (h) { out.h = h; out.src = 'pkg'; }
        }
        if (out.src === 'est' && window._pcbGenDims && part.kind3d) {   // 🧲 인덕터·크리스탈 — 품번·규격 크기(js/138)
            var gd = window._pcbGenDims(part.kind3d, (bom ? String(bom.desc || '').replace(/=\s*/g, '') : '') + ' ' + String(part.foot || '') + ' ' + String(part.val || ''), out.l || part.w, out.w || part.d); if (gd) { out.h = gd.h; out.src = 'pkg'; if (!out.l) { out.l = gd.l; out.w = gd.w; } }
        }
        var lv = fx && (fx.src === 'apv' || fx.src === 'm3d') ? fx.src : 'fix';
        if (fx) { if (fx.l > 0 && fx.w > 0) { out.l = fx.l; out.w = fx.w; out.xy = lv; out.round = out.round && fx.l === fx.w; } if (fx.h > 0) { out.h = fx.h; out.src = lv; } if (fx.f > 0) out.f = fx.f; }
        return out;
    };
    // 📐 도면 글자의 총 두께 — 'SIZE : 147 X 122 / 4L / 1.4T' · 'PCB THICKNESS : 1.6mm'. 서로 다른 값이 둘 이상이면 모르는 것으로 (2026-12-17 사용자 요청)
    window._pcbThickOfTexts = function (texts) {
        var hit = {}; (texts || []).forEach(function (x) {
            var s = String((x && x.t) || x || ''), m = new RegExp(D.thickCtx, 'i').test(s) && /(?:^|[\/,;:\s])(\d(?:\.\d{1,2})?)\s*T(?![A-Z0-9])/i.exec(s) || /THICK(?:NESS)?\s*[:=]?\s*(\d(?:\.\d{1,2})?)\s*(?:MM|T)\b/i.exec(s);
            if (m && +m[1] >= 0.2 && +m[1] <= 6.5) hit[+m[1]] = 1;
        });
        var k = Object.keys(hit); return k.length === 1 ? +k[0] : null;
    };
    // 두께 고르기 — T = { user, auto, src:'bom'|'dwg'|'def', bom, dwg, set(v|null) } (js/94 가 준다)
    var thickHtml = function (b, T) {
        var nm = { bom: 'BOM', dwg: _t('도면 글자', 'drawing'), def: _t('기본값', 'default') }, L = D.thicks.slice(); if (T.user && L.indexOf(T.user) < 0) L.push(T.user); L.sort(function (p, q) { return p - q; });
        return '<select data-pd-thick title="' + _esc(_t('판 총 두께(mm) — 자동: BOM → 도면 글자 → 1.6. 고른 값은 이 보드에 저장되고 3D·치수표·STEP 에 쓰입니다(Ctrl+Z 로 되돌리기)', 'Board thickness (mm). Auto: BOM, then drawing text, then 1.6. Saved with this board')) + '" style="height:22px; font-size:12px; border:1px solid ' + (T.user ? D.src.fix.c : T.src === 'def' ? D.src.est.c : '#ced4da') + '; border-radius:6px; background:#fff; max-width:150px;">'
            + '<option value="">' + _esc(mm(T.auto) + _t(' — 자동(', ' — auto (') + nm[T.src] + ')') + '</option>' + L.map(function (v) { return '<option value="' + v + '"' + (T.user === v ? ' selected' : '') + '>' + _esc(v.toFixed(v * 10 % 1 ? 2 : 1) + (T.user === v ? _t(' — 직접 고름', ' — chosen') : '')) + '</option>'; }).join('') + '<option value="?">' + _esc(_t('직접 입력…', 'Other…')) + '</option></select>'
            + (T.bom && T.dwg && T.bom !== T.dwg ? ' <span style="color:#c92a2a;">' + _esc(_t('⚠️ 두께가 다릅니다 — BOM ' + T.bom + ' · 도면 ' + T.dwg, '⚠️ BOM ' + T.bom + ' vs drawing ' + T.dwg)) + '</span>' : '');
    };
    window._pcbThickOf = function (items) {   // 이 보드 BOM 의 BARE PCB 줄 → 두께
        var t = null;
        (items || []).some(function (it) { var d = window._pcbDescDims([it.desc, it.desc2].filter(Boolean).join(' '), ''); if (d && d.pcb) { t = d.pcb; return true; } return false; });
        return t;
    };

    // ───────────── STEP(AP214) 쓰기 — solids: { name, rgb, pts:[[x,y]…], holes:[{x,y,r}], z0, z1 } | { name, rgb, cyl:{x,y,r}, z0, z1 } ─────────────
    window._pcbStep = function (title, solids) {
        var out = [], id = 0, dirs = {}, add = function (s) { out.push('#' + (++id) + '=' + s + ';'); return '#' + id; };
        var R = function (v) { return (Math.abs(v) < 1e-9 ? 0 : v).toFixed(5).replace(/0+$/, ''); };   // ⚠️ 줄이지 말 것 — 방향 단위 벡터도 이걸 쓴다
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
        // 누운 원기둥 — 밑면 가운데 o, 축 방향 a(단위), 길이 n
        var rod = function (o, a, r, n) {
            var x = [a[1], -a[0], 0], p = function (k, s) { return [o[0] + a[0] * k + x[0] * s, o[1] + a[1] * k + x[1] * s, o[2] + a[2] * k + x[2] * s]; }, e = function (q, k) { return add("EDGE_CURVE(''," + q.v + ',' + q.v + ',' + add("CIRCLE(''," + ax(p(k, 0), a, x) + ',' + R(r) + ')') + ',.T.)'); };
            var b = V(p(0, r)), t = V(p(n, r)), cb = e(b, 0), ct = e(t, n), sm = line(b, t), srf = add("CYLINDRICAL_SURFACE(''," + ax(p(0, 0), a, x) + ',' + R(r) + ')');
            return [face([loop([[cb, 1], [sm, 1], [ct, 0], [sm, 0]])], srf), face([loop([[ct, 1]])], plane(p(n, 0), a, x)), face([loop([[cb, 0]])], plane(p(0, 0), [-a[0], -a[1], -a[2]], x))];
        };
        var ring = function (c, z0, z1, inner) {
            var b = V([c.x + c.r, c.y, z0]), t = V([c.x + c.r, c.y, z1]), cb = circ(b, [c.x, c.y, z0], c.r), ct = circ(t, [c.x, c.y, z1], c.r), sm = line(b, t);
            var srf = add("CYLINDRICAL_SURFACE(''," + ax([c.x, c.y, z0], [0, 0, 1], [1, 0, 0]) + ',' + R(c.r) + ')');
            return { cb: cb, ct: ct, f: face([loop(inner ? [[cb, 0], [sm, 1], [ct, 1], [sm, 0]] : [[cb, 1], [sm, 1], [ct, 0], [sm, 0]])], srf, !inner) };
        };
        var clean = function (pts, ccw) {   // 겹친 점을 빼고 방향을 맞춘다 — 바깥 = 반시계, 구멍(pholes) = 시계
            var P = [];
            pts.forEach(function (q) { var l = P[P.length - 1]; if (!l || Math.hypot(l[0] - q[0], l[1] - q[1]) > 0.002) P.push([q[0], q[1]]); });
            while (P.length > 3 && Math.hypot(P[0][0] - P[P.length - 1][0], P[0][1] - P[P.length - 1][1]) <= 0.002) P.pop();
            var ar = 0; P.forEach(function (q, i) { var z = P[(i + 1) % P.length]; ar += q[0] * z[1] - z[0] * q[1]; });
            if (P.length < 3 || Math.abs(ar) < 1e-6) return null;
            if ((ar > 0) !== ccw) P.reverse(); return P;
        };
        var walls = function (P, s, fs) {   // 둘레 옆면 → { eb, et } (밑·윗면 고리용)
            var n = P.length, B = P.map(function (q) { return V([q[0], q[1], s.z0]); }), T = P.map(function (q) { return V([q[0], q[1], s.z1]); }), eb = [], et = [], ev = [], k;
            for (k = 0; k < n; k++) { eb.push(line(B[k], B[(k + 1) % n])); et.push(line(T[k], T[(k + 1) % n])); ev.push(line(B[k], T[k])); }
            for (k = 0; k < n; k++) { var j = (k + 1) % n, dx = P[j][0] - P[k][0], dy = P[j][1] - P[k][1], L = Math.hypot(dx, dy); fs.push(face([loop([[eb[k], 1], [ev[j], 1], [et[k], 0], [ev[k], 0]])], plane(B[k].p, [dy / L, -dx / L, 0], [dx / L, dy / L, 0]))); }
            return { b: loop(eb.map(function (e) { return [e, 0]; }).reverse()), t: loop(et.map(function (e) { return [e, 1]; })) };
        };
        var prism = function (s) {
            var P = clean(s.pts, true); if (!P) return null;
            var fs = [], o = walls(P, s, fs), hb = [], ht = [];
            (s.pholes || []).forEach(function (h) { var Q = clean(h, false); if (!Q) return; var w = walls(Q, s, fs); hb.push(w.b); ht.push(w.t); });
            (s.holes || []).forEach(function (h) { var r = ring(h, s.z0, s.z1, true); fs.push(r.f); hb.push(loop([[r.cb, 1]])); ht.push(loop([[r.ct, 0]])); });
            fs.push(face([o.b].concat(hb), plane([P[0][0], P[0][1], s.z0], [0, 0, -1], [1, 0, 0])));
            fs.push(face([o.t].concat(ht), plane([P[0][0], P[0][1], s.z1], [0, 0, 1], [1, 0, 0])));
            return fs;
        };
        var ap = add("APPLICATION_CONTEXT('core data for automotive mechanical design processes')"); add("APPLICATION_PROTOCOL_DEFINITION('international standard','automotive_design',2000," + ap + ')');
        var nm = A(title) || 'PCB', pr = add("PRODUCT('" + nm + "','" + nm + "','',(" + add("PRODUCT_CONTEXT(''," + ap + ",'mechanical')") + '))'); add("PRODUCT_RELATED_PRODUCT_CATEGORY('part',$,(" + pr + '))');
        var pds = add("PRODUCT_DEFINITION_SHAPE('',''," + add("PRODUCT_DEFINITION('design',''," + add("PRODUCT_DEFINITION_FORMATION('',''," + pr + ')') + ',' + add("PRODUCT_DEFINITION_CONTEXT('part definition'," + ap + ",'design')") + ')') + ')');
        var ul = add('(LENGTH_UNIT()NAMED_UNIT(*)SI_UNIT(.MILLI.,.METRE.))'), ua = add('(NAMED_UNIT(*)PLANE_ANGLE_UNIT()SI_UNIT($,.RADIAN.))'), us = add('(NAMED_UNIT(*)SI_UNIT($,.STERADIAN.)SOLID_ANGLE_UNIT())');
        var ctx = add('(GEOMETRIC_REPRESENTATION_CONTEXT(3)GLOBAL_UNCERTAINTY_ASSIGNED_CONTEXT((' + add("UNCERTAINTY_MEASURE_WITH_UNIT(LENGTH_MEASURE(1.E-04)," + ul + ",'distance_accuracy_value','')") + '))GLOBAL_UNIT_ASSIGNED_CONTEXT((' + ul + ',' + ua + ',' + us + "))REPRESENTATION_CONTEXT('',''))");
        var org = ax([0, 0, 0], [0, 0, 1], [1, 0, 0]), sol = [], sty = [], styOf = {}, srf = [];
        var sheet = function (s) {   // 두께 없는 면 하나(바깥 + pholes) — 동박·실크(js/140). 아랫면은 아래를 본다
            var P = clean(s.pts, true); if (!P) return null; var up = s.down ? -1 : 1, z = s.down ? s.z0 : s.z1;
            var rg = function (Q) { var Vs = Q.map(function (q) { return V([q[0], q[1], z]); }), es = Vs.map(function (v, k) { return line(v, Vs[(k + 1) % Vs.length]); }); return loop(es.map(function (e) { return [e, 1]; })); };
            var ls2 = [rg(P)]; (s.pholes || []).forEach(function (h) { var Q = clean(h, false); if (Q) ls2.push(rg(Q)); });
            return face(ls2, plane([P[0][0], P[0][1], z], [0, 0, up], [1, 0, 0]), up > 0);
        };
        solids.forEach(function (s) {
            var fs;
            if (s.sheet) {
                var f1 = sheet(s); if (!f1) return; var sb = add("SHELL_BASED_SURFACE_MODEL('" + A(s.name) + "',(" + add("OPEN_SHELL('',(" + f1 + '))') + '))'), ck2 = (s.rgb || [0.6, 0.6, 0.6]).map(R).join(',');
                if (!styOf[ck2]) styOf[ck2] = add('PRESENTATION_STYLE_ASSIGNMENT((' + add('SURFACE_STYLE_USAGE(.BOTH.,' + add("SURFACE_SIDE_STYLE('',(" + add('SURFACE_STYLE_FILL_AREA(' + add("FILL_AREA_STYLE('',(" + add("FILL_AREA_STYLE_COLOUR(''," + add("COLOUR_RGB(''," + ck2 + ')') + ')') + '))') + ')') + '))') + ')') + '))');
                srf.push(sb); sty.push(add("STYLED_ITEM('color',(" + styOf[ck2] + '),' + sb + ')')); return;
            }
            if (s.rod) fs = rod(s.rod.o, s.rod.a, s.rod.r, s.rod.n);
            else if (s.cyl) { var r = ring(s.cyl, s.z0, s.z1, false); fs = [r.f, face([loop([[r.ct, 1]])], plane([s.cyl.x, s.cyl.y, s.z1], [0, 0, 1], [1, 0, 0])), face([loop([[r.cb, 0]])], plane([s.cyl.x, s.cyl.y, s.z0], [0, 0, -1], [1, 0, 0]))]; }
            else fs = prism(s);
            if (!fs) return;
            var b = add("MANIFOLD_SOLID_BREP('" + A(s.name) + "'," + add("CLOSED_SHELL('',(" + fs.join(',') + '))') + ')'), ck = (s.rgb || [0.6, 0.6, 0.6]).map(R).join(',');
            if (!styOf[ck]) {
                var fill = add("FILL_AREA_STYLE('',(" + add("FILL_AREA_STYLE_COLOUR(''," + add("COLOUR_RGB(''," + ck + ')') + ')') + '))');
                styOf[ck] = add('PRESENTATION_STYLE_ASSIGNMENT((' + add('SURFACE_STYLE_USAGE(.BOTH.,' + add("SURFACE_SIDE_STYLE('',(" + add('SURFACE_STYLE_FILL_AREA(' + fill + ')') + '))') + ')') + '))');
            }
            sol.push(b); sty.push(add("STYLED_ITEM('color',(" + styOf[ck] + '),' + b + ')'));
        });
        var absr = add("ADVANCED_BREP_SHAPE_REPRESENTATION('" + nm + "',(" + org + ',' + sol.join(',') + '),' + ctx + ')'); add('SHAPE_DEFINITION_REPRESENTATION(' + pds + ',' + absr + ')');
        if (srf.length) add("SHAPE_REPRESENTATION_RELATIONSHIP('','',  " + absr + ',' + add("MANIFOLD_SURFACE_SHAPE_REPRESENTATION('" + nm + " artwork',(" + org + ',' + srf.join(',') + '),' + ctx + ')') + ')');
        add("MECHANICAL_DESIGN_GEOMETRIC_PRESENTATION_REPRESENTATION('',(" + sty.join(',') + '),' + ctx + ')');
        return "ISO-10303-21;\nHEADER;\nFILE_DESCRIPTION(('PCB with parts - body names carry the size source: FIX/BOM/PKG/EST'),'2;1');\nFILE_NAME('" + nm + ".step','" + new Date().toISOString().slice(0, 19) + "',(''),(''),'','KORTEK PM','');\nFILE_SCHEMA(('AUTOMOTIVE_DESIGN { 1 0 10303 214 1 1 1 1 }'));\nENDSEC;\nDATA;\n" + out.join('\n') + '\nENDSEC;\nEND-ISO-10303-21;\n';
    };
    // 3D 화면의 부품 목록(mount.list()) → STEP. 원점 = 판 외곽의 왼쪽 아래, Z0 = 판 아랫면. BOM 에 없는(흐린) 부품은 뺀다
    //   look 'src' = 치수 출처 색 + 커넥터는 겉 크기 상자 · 그 밖(기본) = 화면과 같은 모양·색(커넥터는 몸체 조각 여러 개, 금속 핀은 뺀다) — 2026-12-15 사용자 "색상도 모양도 … 잘 변환된 건지"
    var hex = function (c) { var m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(String(c || '')); return m ? [1, 2, 3].map(function (i) { return Math.round(parseInt(m[i], 16) / 2.55) / 100; }) : [0.5, 0.5, 0.5]; };
    window._pcbStepOfMount = function (title, m, look, omit) {   // omit = 원본 3D 로 따로 넣을 자재(js/124)
        var b = m.board, ox = b.bbox[0], oy = b.bbox[1], th = b.th, sh = function (q) { return [q[0] - ox, q[1] - oy]; };
        var solids = [{ name: 'PCB ' + mm(th) + 'T', rgb: [0.12, 0.4, 0.16], pts: b.outline.map(sh), pholes: (b.inner || []).map(function (h) { return h.map(sh); }), holes: m.bigHoles().map(function (h) { return { x: h.x - ox, y: h.y - oy, r: h.d / 2 }; }), z0: 0, z1: th }], n = { fix: 0, m3d: 0, apv: 0, bom: 0, pkg: 0, est: 0 }, skip = 0, parts = 0;
        // 🟩 배선·비아·실크(js/140) — look 'cu'. 구멍은 판에 뚫고, 동박·실크는 얇은 솔리드로
        var cu = look === 'cu' && window._pcbStepCopper ? window._pcbStepCopper(m) : null, mv = function (q) { return [q[0] - ox, q[1] - oy]; };
        if (cu) {
            solids[0].holes = cu.holes.map(function (h) { return { x: h.x - ox, y: h.y - oy, r: h.r }; });
            cu.solids.forEach(function (s) { solids.push({ name: s.name, rgb: s.rgb, z0: s.z0, z1: s.z1, sheet: true, down: s.down, pts: s.pts.map(mv), pholes: s.pholes ? s.pholes.map(function (h) { return h.map(mv); }) : null, holes: s.holes ? s.holes.map(function (h) { return { x: h.x - ox, y: h.y - oy, r: h.r }; }) : null }); });
        }
        m.list().forEach(function (p) {
            if (p.mark) return;
            if (p.ghost) { skip++; return; }
            n[p.src]++; if (omit && (omit[p.key] || omit['@' + p.ref])) { parts++; return; }
            // 🦵 규격 모형이 없는 IC 를 3D 에서 패드 자리마다 다리 세워 그린 것(js/129 _pcbLeadBody) — STEP 에도 같은 몸체·다리로(2026-12-21 사용자 "스케일러 IC 가 리드 없이 사각형")
            var lb = look !== 'src' && m.std && m.std[p.ref] && !m.std[p.ref].name && m.std[p.ref].md && m.std[p.ref].md.boxes;
            if (lb && lb.length) {
                var lp = m.std[p.ref].part, lf = lp.side === 'b' ? -1 : 1, nmL = [p.ref, p.code, p.name].filter(Boolean).join(' ');
                lb.forEach(function (q, i) {   // 모형 좌표 → 판 좌표(아랫면이면 x·z 를 뒤집는다 — js/129 basis 와 같다)
                    var xa = lp.mx - ox + q[0] * lf, xb = lp.mx - ox + q[3] * lf, ya = lp.my - oy + q[1], yb = lp.my - oy + q[4], za = lf > 0 ? th + q[2] : -q[5], zb = lf > 0 ? th + q[5] : -q[2];
                    if (Math.abs(xb - xa) < 0.01 || Math.abs(yb - ya) < 0.01 || zb - za < 0.01) return;
                    var x0 = Math.min(xa, xb), x1 = Math.max(xa, xb), y0 = Math.min(ya, yb), y1 = Math.max(ya, yb);
                    solids.push({ name: nmL + (q[6] ? ' lead ' + i : ' [PADS H' + mm(m.std[p.ref].md.h) + ']'), rgb: hex(q[6] ? '#d2d1c7' : '#26272a'), z0: za, z1: zb, pts: [[x0, y0], [x1, y0], [x1, y1], [x0, y1]] });
                });
                parts++; return;
            }
            var s = { name: [p.ref, p.code, p.name, '[' + p.src.toUpperCase() + ' H' + mm(p.h) + ']'].filter(Boolean).join(' '), rgb: look === 'src' ? D.src[p.src].rgb : hex(p.color), z0: p.side === 'b' ? -p.h : th, z1: p.side === 'b' ? 0 : th + p.h };
            if (p.shape && look !== 'src') {
                var K = (window.PCB_CONN || {}).color || {}, nth = 0, flat = p.side === 'b' ? function (z) { return -z; } : function (z) { return th + z; };
                p.shape.forEach(function (o) {   // u = 핀 줄 · v = 바깥 · z = 높이
                    if (o.c === K.gold || o.c === K.cavity) return;
                    var at = function (u, v) { return [p.x - ox + p.dir[1] * u + p.dir[0] * v, p.y - oy - p.dir[0] * u + p.dir[1] * v]; }, nmN = function () { return s.name + (nth++ ? ' #' + nth : ''); };
                    if (o.t) {   // 굽은 리드 — 눕힌 막대 + 세운 막대
                        var t0 = o.t[0], t1 = o.t[o.t.length - 1], ta = at(t0[0], t0[1]), tb = at(t1[0], t1[1]), tn = Math.hypot(tb[0] - ta[0], tb[1] - ta[1]), zt = [flat(t1[2]), flat(t0[2])].sort(function (x, y) { return x - y; });
                        solids.push({ name: nmN(), rgb: hex(o.c), rod: { o: [ta[0], ta[1], flat(t0[2])], a: [(tb[0] - ta[0]) / tn, (tb[1] - ta[1]) / tn, 0], r: o.w, n: tn } }, { name: nmN(), rgb: hex(o.c), cyl: { x: tb[0], y: tb[1], r: o.w }, z0: zt[0], z1: zt[1] }); return;
                    }
                    if (o.g) { var gq = [flat(o.z[0]), flat(o.z[1])].sort(function (x, y) { return x - y; }); if (o.z[1] - o.z[0] > 0.03) solids.push({ name: nmN(), rgb: hex(o.c), z0: gq[0], z1: gq[1], pts: o.g.map(function (q) { return at(q[0], q[1]); }) }); return; }
                    if (o.z) { var zc = at(o.z[0], o.z[1]), zs = [flat(o.z[3]), flat(o.z[4])].sort(function (x, y) { return x - y; }); if (o.z[4] - o.z[3] > 0.05) solids.push({ name: nmN(), rgb: hex(o.c), cyl: { x: zc[0], y: zc[1], r: o.z[2] }, z0: zs[0], z1: zs[1] }); return; }
                    if (o.r) { if (o.r[4] - o.r[3] > 0.6) { var rc = at(o.r[0], o.r[3]); solids.push({ name: nmN(), rgb: hex(o.c), rod: { o: [rc[0], rc[1], flat(o.r[1])], a: [p.dir[0], p.dir[1], 0], r: o.r[2], n: o.r[4] - o.r[3] } }); } return; }
                    var b0 = o.b, z1 = Math.min(b0[5], p.h), zz = [flat(b0[2]), flat(z1)].sort(function (x, y) { return x - y; }); if (z1 - b0[2] < 0.05) return;
                    solids.push({ name: nmN(), rgb: hex(o.c), z0: zz[0], z1: zz[1], pts: [[b0[0], b0[1]], [b0[3], b0[1]], [b0[3], b0[4]], [b0[0], b0[4]]].map(function (q) { return [p.x - ox + p.dir[1] * q[0] + p.dir[0] * q[1], p.y - oy - p.dir[0] * q[0] + p.dir[1] * q[1]]; }) });
                });
                parts++; if (nth) return;
                parts--;
            }
            parts++;
            if (p.round) s.cyl = { x: p.x - ox, y: p.y - oy, r: p.sx / 2 };
            else { var c = Math.cos(p.rot), sn = Math.sin(p.rot); s.pts = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(function (q) { var u = q[0] * p.sx / 2, v = q[1] * p.sy / 2; return [p.x - ox + u * c - v * sn, p.y - oy + u * sn + v * c]; }); }
            solids.push(s);
        });
        return { text: window._pcbStep(title, solids), n: n, skip: skip, holes: solids[0].holes.length, solids: solids.length, parts: parts, cu: cu ? cu.n : look === 'cu' ? { none: 1 } : null };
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
    // 🧊 3D 파일이 필요한 줄 — 달려 있는 부품인데 크기를 어디서도 못 찾아 종류 대표값으로 세운 것(주로 커넥터·잭)
    window._pcbNeed3d = function (r) { return !r.ghost && r.p.src === 'est' && !r.p.m3d && !(r.p.fix && r.p.fix.m3d); };
    // 고른 단계만 그 색으로, 나머지는 회색으로 — flt '' 이면 원래 색
    window._pcbDimsPaint = function (m, flt) {
        var want = {}, mats = m._pdMats || (m._pdMats = {}); if (flt) rowsOf(m).forEach(function (r) { if (!r.ghost && (flt === 'need' ? window._pcbNeed3d(r) : r.p.src === flt)) r.refs.forEach(function (x) { want[x] = 1; }); });
        m.meshes.forEach(function (o) {
            var u = o.userData; if (u.pdMat) { u.mat = u.pdMat; u.pdMat = null; } if (!flt) return;
            var k = u.ghost ? '' : want[u.part.ref] ? (flt === 'need' ? '#ff8a1f' : D.src[flt].c) : '#7d838a', b = Array.isArray(u.mat) ? u.mat[0] : u.mat; if (!k) return;
            if (!mats[k]) { var c = b.clone(); c.color.set(k); c.roughness = 0.6; c.metalness = 0.05; if (want[u.part.ref]) { c.emissive.set(k); c.emissiveIntensity = 0.35; } mats[k] = c; }
            u.pdMat = u.mat; u.mat = mats[k];
        });
    };
    // 3D·왼쪽 목록에서 고른 부품 → 그 줄을 밝히고 보이게
    window._pcbDimsMark = function (el, refs, noScroll) {
        var want = {}, hit = null; (refs || []).forEach(function (x) { want[x] = 1; });
        Array.prototype.forEach.call(el.querySelectorAll('[data-pd-row]'), function (w) { var on = (w.getAttribute('data-pd-refs') || '').split(' ').some(function (x) { return want[x]; }); w.style.background = on ? '#fff3cd' : ''; w.style.boxShadow = on ? 'inset 3px 0 0 #ff2bd6' : ''; if (on && !hit) hit = w; });
        if (hit && !noScroll) hit.scrollIntoView({ block: 'nearest' });
    };
    window._pcbDimsPanel = function (el, m, ctx) {
        var flt = m._pdFlt || '', rows = rowsOf(m).sort(function (a, b) { return window._pcbNeed3d(b) - window._pcbNeed3d(a); }), need = rows.filter(window._pcbNeed3d), live = m.list().filter(function (p) { return !p.mark && !p.ghost; }), b = m.board, n = { fix: 0, m3d: 0, apv: 0, bom: 0, pkg: 0, est: 0 }, big = m.bigHoles(), EC = D.src.est.c, tg = window._pcbApvTargets ? window._pcbApvTargets(rows) : [], busy = window._pcbApvRunning && window._pcbApvRunning();
        live.forEach(function (p) { n[p.src]++; });
        var top = function (s) { return live.filter(function (p) { return p.side === s; }).sort(function (x, y) { return y.h - x.h; })[0]; };
        var chip = function (k, x) { return '<span' + (x != null ? ' data-pd-flt="' + k + '" role="button" title="' + _esc(_t('누르면 이 부품만 목록과 3D 에 표시 · 다시 누르면 전체', 'Show only these; click again for all')) + '"' : '') + ' style="' + (x != null ? 'cursor:pointer; ' + (flt === k ? 'outline:2px solid #333; outline-offset:1px; ' : '') : '') + 'display:inline-block; font-size:10.5px; line-height:16px; padding:0 6px; border-radius:8px; white-space:nowrap; color:#fff; background:' + D.src[k].c + ';">' + _esc(srcName(k)) + (x != null ? ' ' + x : '') + '</span>'; };
        var side = function (lbl, p) { return p ? _esc(lbl) + ' <b>' + mm(p.h) + '</b> (' + _esc(p.ref) + (p.src === 'est' ? ' · <span style="color:' + EC + ';">' + _esc(srcName('est')) + '</span>' : '') + ')' : ''; };
        var inp = function (f, v, tip, ph) { return '<input data-pd-f="' + f + '" inputmode="decimal" value="' + _esc(v) + '" placeholder="' + _esc(ph || '') + '" title="' + _esc(tip) + '" style="width:42px; height:22px; box-sizing:border-box; border:1px solid #ced4da; border-radius:4px; padding:0 4px; font-size:11.5px; text-align:right;">'; };
        var old = el.querySelector('[data-pd-list]'), keep = old ? old.scrollTop : 0;
        el.innerHTML = '<div style="padding:8px 10px; border-bottom:1px solid #dee2e6; color:#333; font-size:12px; line-height:1.7; flex-shrink:0;">'
            + '<div style="display:flex; align-items:center; gap:6px;"><b style="flex:1;">📏 ' + _esc(_t('치수 (mm)', 'Dimensions (mm)')) + '</b><button data-pd="close" title="' + _esc(_t('치수 칸 닫기', 'Close')) + '" style="border:none; background:none; cursor:pointer; font-size:14px; color:#555;">✕</button></div>'
            + '<div>' + _esc(_t('판 ', 'Board ')) + '<b>' + mm(b.bbox[2] - b.bbox[0]) + ' × ' + mm(b.bbox[3] - b.bbox[1]) + ' × ' + (ctx.thick ? '' : mm(b.th)) + '</b>' + (ctx.thick ? thickHtml(b, ctx.thick) : '')
            + ' · <span title="' + _esc(_t('판 왼쪽 아래 기준 자리\n', 'From the lower-left corner\n') + big.map(function (h) { return 'Ø' + mm(h.d) + ' (' + mm(h.x - b.bbox[0]) + ', ' + mm(h.y - b.bbox[1]) + ')'; }).join('\n')) + '">' + _esc(_t('구멍 ', 'holes ')) + big.length + '</span></div>'
            + '<div>' + [side(_t('윗면 최고', 'Top max'), top('t')), side(_t('아랫면 최고', 'Bottom max'), top('b'))].filter(Boolean).join(' · ') + '</div>'
            + '<div style="display:flex; flex-wrap:wrap; gap:3px;">' + ['fix', 'm3d', 'apv', 'bom', 'pkg', 'est'].filter(function (k) { return (k !== 'apv' && k !== 'm3d') || n[k]; }).map(function (k) { return chip(k, n[k]); }).join('') + '</div>'
            + (need.length ? '<button data-pd-flt="need" style="margin-top:5px; width:100%; min-height:28px; padding:4px 10px; border:1px solid ' + EC + '; border-radius:6px; background:' + (flt === 'need' ? EC : '#fff') + '; color:' + (flt === 'need' ? '#fff' : EC) + '; cursor:pointer; font-size:12px; font-weight:600; text-align:left;">🧊 ' + _esc(_t('3D 파일이 필요한 부품 ' + need.length + '종 — ' + (flt === 'need' ? '전체로 돌아가기' : '이것만 보기'), need.length + ' parts need a 3D file — ' + (flt === 'need' ? 'show all' : 'show only these'))) + '</button>'
                + '<div title="' + _esc(_t('BOM·규격에 크기가 없어 종류 대표값으로 세운 부품입니다(주로 커넥터·잭). 한 번 넣으면 같은 자재코드는 모든 보드에 적용됩니다.', 'No size in the BOM or standards. One entry applies to every board with the same code.')) + '" style="color:#555; line-height:1.4; margin-top:3px;">' + _esc(_t('어림 = 크기를 몰라 대표값으로 세움 → 3D 파일이나 승인원 치수 필요', 'Estimate = unknown size; needs a 3D file or approval size')) + '</div>' : '')
            + (tg.length || busy ? '<div style="margin-top:5px; display:flex; align-items:center; gap:6px;"><button data-pd="apv" title="' + _esc(_t('커넥터·잭·스위치·LED 의 승인원(이 PC → 없으면 SAP)을 찾아 도면의 치수를 AI 가 읽고 검산합니다', 'Read sizes from approval drawings')) + '" style="height:26px; padding:0 10px; border:none; border-radius:6px; background:#e0f5f7; color:#00707d; cursor:pointer; font-size:12px; font-weight:600; white-space:nowrap;">' + _esc(busy ? _t('■ 멈추기', '■ Stop') : '📄 ' + _t('승인원에서 가져오기 ' + tg.length + '종', 'From approval docs (' + tg.length + ')')) + '</button><span data-pd-status style="color:#555; font-size:11px; line-height:1.3;">' + _esc(window._pcbApvStatus || '') + '</span></div>' : '')
            + (window._pcbBulk3d ? '<div data-pd-drop style="margin-top:6px; border:1.5px dashed #adb5bd; border-radius:8px; padding:6px 8px; background:#f8f9fa; color:#555; line-height:1.45;"><div style="display:flex; align-items:center; gap:6px;"><b style="flex:1; color:#333;">' + _esc(_t('부품 3D 파일 넣기', 'Part 3D files')) + '</b></div><div style="display:flex; flex-wrap:wrap; gap:4px; margin:3px 0;">' + '<button data-pd="bulk" title="' + _esc(_t('보드 조립 STEP 하나 또는 부품 STEP 여러 개(zip 그대로도 됨)','STEP files or zip')) + '" style="height:24px; padding:0 9px; border:1px solid #ced4da; border-radius:12px; background:#fff; color:#333; cursor:pointer; font-size:11.5px; white-space:nowrap;">' + _esc(_t('파일 올리기', 'Files')) + '</button>' + '<button data-pd="folder" title="' + _esc(_t('3D 파일을 모아 둔 폴더를 고르면 이 보드의 품번이 든 것만 등록합니다','Pick a folder; only matching part numbers are used')) + '" style="height:24px; padding:0 9px; border:1px solid #ced4da; border-radius:12px; background:#fff; color:#333; cursor:pointer; font-size:11.5px; white-space:nowrap;">' + _esc(_t('폴더째 올리기', 'Folder')) + '</button>' + '<button data-pd="house" title="' + _esc(_t('자료실과 이 PC 의 SAP 문서에서 파일 이름에 품번·자재코드가 든 STEP 을 찾아 등록합니다','Search company files by part number')) + '" style="height:24px; padding:0 9px; border:1px solid #ced4da; border-radius:12px; background:#fff; color:#333; cursor:pointer; font-size:11.5px; white-space:nowrap;">' + _esc(_t('사내에서 찾기', 'In-house')) + '</button>' + (need.length ? '<button data-pd="ask" title="' + _esc(_t('3D 파일이 필요한 부품의 품번 목록을 업체에 보낼 글로 복사합니다','Copy a request text for the suppliers')) + '" style="height:24px; padding:0 9px; border:1px solid #ced4da; border-radius:12px; background:#fff; color:#333; cursor:pointer; font-size:11.5px; white-space:nowrap;">' + _esc(_t('요청 글 복사', 'Copy request')) + '</button>' : '') + '</div><span data-pd-bulk3d title="' + _esc(_t('보드 조립 STEP 하나면 부품마다 떼어 방향까지 맞춰 등록합니다. 제조사에서 받은 부품 STEP(zip 그대로도 됨)은 파일 이름의 품번으로 맞춥니다 — 없으면 줄의 [3D 찾기] 로 여세요.', 'A board assembly STEP registers every part at once; single part files are matched by part number in the file name.')) + '">' + _esc((window._pcb3dWaitText && window._pcb3dWaitText()) || _t('여기에 파일·폴더를 놓거나, 부품 줄(3D 의 부품) 위에 바로 놓으세요 · Ctrl+V', 'Drop files or a folder here, or onto a part · Ctrl+V')) + '</span><input type="file" data-pd-bulkfile multiple accept=".stp,.step,.igs,.iges,.zip" style="display:none;"><input type="file" data-pd-folderfile webkitdirectory multiple style="display:none;"></div>' : '')
            + '</div><div data-pd-list style="flex:1 1 0; min-height:190px; overflow-x:hidden; overflow-y:auto;">'
            + rows.map(function (r, i) {
                if (flt && !(flt === 'need' ? window._pcbNeed3d(r) : !r.ghost && r.p.src === flt)) return '';
                var p = r.p, conn = p.conn, s3 = !r.ghost && p.code && !(p.fix && p.fix.m3d) && window._pcb3dSite && !new RegExp(window.PCB_BSTEP.skip, 'i').test(p.desc) ? window._pcb3dSite(window._pcbApvItem(p.code, p.desc, null).pn) : null, av = p.fix && p.fix.src === 'apv' ? p.fix : null, from = av ? _t('승인원 ', 'Approval ') + ((av.doc || {}).name || '') + ' ' + ((av.doc || {}).page || '') + _t('쪽 — 📄 로 도면을 보고 확정하세요', 'p — open 📄 to confirm') : p.fix ? _t('넣은 사람 ', 'By ') + (p.fix.by || '') + ' ' + String(p.fix.at || '').slice(0, 10) : _t('가로·세로: ', 'L×W: ') + (p.xy === 'bom' ? _t('BOM 내역', 'BOM') : _t('도면 외형·패드', 'drawing'));
                return '<div data-pd-row="' + i + '" data-pd-refs="' + _esc(r.refs.join(' ')) + '" title="' + _esc(_t('누르면 3D 에서 이 부품으로 · 마우스를 올리면 3D 에 표시', 'Click to find it in 3D; hover to preview')) + '" style="padding:6px 10px; border-bottom:1px solid #eef1f4; cursor:pointer; font-size:11.5px; color:#333;' + (r.ghost ? ' opacity:.5;' : '') + '">'
                    + '<div style="display:flex; gap:5px; align-items:center;"><b style="white-space:nowrap; max-width:90px; overflow:hidden; text-overflow:ellipsis;">' + _esc(p.code || p.name || r.key) + '</b><span title="' + _esc((p.desc || p.name) + '\n' + r.refs.join(' ')) + '" style="flex:1; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; color:#555;">' + _esc(r.refs.slice(0, 3).join(' ') + (r.refs.length > 3 ? ' +' + (r.refs.length - 3) : '') + ' · ' + (p.desc || p.kind)) + '</span>' + (r.ghost ? '<span style="color:#888; white-space:nowrap;">' + _esc(_t('BOM 에 없음', 'not in BOM')) + '</span>' : chip(p.src)) + '</div>'
                    + '<div style="display:flex; flex-wrap:wrap; gap:3px; align-items:center; margin-top:3px;" title="' + _esc(from) + '">'
                    + inp('l', mm(av && av.bad && av.bad.length && av.read.l || p.sizeL), conn ? _t('폭 — 핀이 늘어선 방향', 'Width along pins') : _t('긴 쪽', 'Length')) + '×' + inp('w', mm(av && av.bad && av.bad.length && av.read.w || p.sizeW), conn ? _t('깊이 — 꽂는 방향', 'Depth') : _t('짧은 쪽', 'Width')) + '×' + inp('h', mm(av && av.bad && av.bad.length && av.read.h || p.h), _t('높이 — 판 면에서 꼭대기까지', 'Height above board'))
                    + (conn ? ' <span style="color:#888;">' + _esc(_t('앞', 'F')) + '</span>' + inp('f', mm(p.fix && p.fix.f), _t('핀 줄 가운데 → 앞면까지 거리(도면에 있으면) — 판 밖으로 얼마나 나오는지가 맞아집니다', 'Pin-row centre to front face (optional)'), _t('선택', 'opt')) : '')
                    + (p.fix && p.fix.img ? '<button data-pd="dwg" title="' + _esc(_t('승인원 도면 보기', 'View drawing')) + '" style="height:22px; width:24px; border:1px solid #ced4da; background:#fff; border-radius:4px; cursor:pointer;">📄</button>' : '')
                    + (window._pcbM3dPanel ? '<button data-pd="m3d" title="' + _esc(p.m3d || (p.fix && p.fix.m3d) ? _t('등록한 3D 파일 보기·맞추기·풀기', '3D model') : _t('이 부품의 3D 파일(STEP) 등록 — 진짜 모양으로', 'Register a STEP model')) + '" style="height:22px; padding:0 7px; border:1px solid ' + D.src.m3d.c + '; color:' + (p.fix && p.fix.m3d ? '#fff' : D.src.m3d.c) + '; background:' + (p.fix && p.fix.m3d ? D.src.m3d.c : '#fff') + '; border-radius:11px; cursor:pointer; font-size:11px; white-space:nowrap;">' + _esc(p.fix && p.fix.m3d ? window._pcbSubName && window._pcbSubName(p.fix) ? _t('3D 대체품', '3D ≈') : _t('3D 등록됨', '3D ✓') : _t('3D 올리기', '3D')) + '</button>' : '')
                    + (s3 ? '<button data-pd="find3d" title="' + _esc(_t(s3.name + ' 사이트에서 이 품번의 3D 파일 찾기 — 새 탭', 'Find the 3D model at ' + s3.name)) + '" style="height:22px; padding:0 7px; border:1px solid #ced4da; color:#555; background:#fff; border-radius:11px; cursor:pointer; font-size:11px; white-space:nowrap;">' + _esc(_t('3D 찾기', 'Find')) + '</button>' : '')
                    + (p.fix && p.fix.m3d ? '' : '<button data-pd="save" title="' + _esc(_t('이 치수를 확정값으로 저장(팀 공용)', 'Save as confirmed (team)')) + '" style="margin-left:auto; height:22px; padding:0 8px; border:1px solid ' + D.src.fix.c + '; color:' + D.src.fix.c + '; background:#fff; border-radius:11px; cursor:pointer; font-size:11px; white-space:nowrap;">' + _esc(_t('확정', 'Confirm')) + '</button>')
                    + (p.fix && !p.fix.m3d ? '<button data-pd="clear" title="' + _esc(_t('확정값을 지우고 자동 치수로', 'Back to automatic')) + '" style="height:22px; width:22px; border:1px solid #ced4da; background:#fff; border-radius:4px; cursor:pointer; color:#c92a2a;">↺</button>' : '') + '</div>' + (av && av.bad && av.bad.length ? '<div style="color:#c92a2a; font-size:11px; line-height:1.35; margin-top:2px;">⛔ ' + _esc(_t('승인원 확인 필요 — ', 'Check — ') + av.bad.join(' · ')) + '</div>' : '') + '</div>';
            }).join('') + '</div>';
        var ts = el.querySelector('[data-pd-thick]'); if (ts) ts.onchange = function (ev) {
            ev.stopPropagation(); var v = ts.value, n = null;
            if (v === '?') { var q = window.prompt(_t('판 총 두께(mm)를 적어 주세요', 'Board thickness in mm'), mm(b.th)); n = q == null ? NaN : +String(q).trim().replace(',', '.').replace(/\s*(mm|t)$/i, ''); if (!(n >= 0.2 && n <= 6.5)) { if (q != null) ctx.toast(_t('두께는 0.2 ~ 6.5 mm 로 적어 주세요', 'Use 0.2 to 6.5 mm'), 'warning'); ts.value = ctx.thick.user ? String(ctx.thick.user) : ''; return; } }
            else if (v) n = +v;
            ctx.thick.set(n ? Math.round(n * 100) / 100 : null);
        };
        el.querySelector('[data-pd-list]').scrollTop = keep;
        if (ctx.marked) window._pcbDimsMark(el, ctx.marked(), true);
        var hov = ''; el.onmouseover = function (ev) { var w = ev.target.closest('[data-pd-row]'), k = w ? w.getAttribute('data-pd-refs') : ''; if (k === hov) return; hov = k; if (ctx.peek) ctx.peek(k ? k.split(' ') : null); };
        el.onmouseleave = function () { if (hov && ctx.peek) ctx.peek(null); hov = ''; };
        if (window._pcbBulk3d) {
            var bulk = function (fs, only) { return window._pcbBulk3d(m, fs, { only: only || '', toast: ctx.toast, status: function (s) { var q = el.querySelector('[data-pd-bulk3d]'); if (q && s) q.textContent = '⏳ ' + s; }, redo: ctx.redo }).then(function (res) { if (el.querySelector('[data-pd-bulk3d]')) window._pcbDimsPanel(el, m, ctx); return res; }); };
            var many = function (fs) { var g = window._pcb3dPickFiles(fs, rows); if (!g.length) { ctx.toast(_t('폴더에서 이 보드의 품번이 든 3D 파일을 찾지 못했습니다', 'No matching 3D files in the folder'), 'info', 6000); return; } return bulk(g); };
            window._pcb3dLive = { el: el, m: m, rows: rows, run: bulk };   // js/130·94 가 이 길로 넣는다
            var over = null, mark = function (w) { if (over === w) return; if (over) over.style.outline = ''; over = w; if (w) w.style.outline = '2px dashed ' + D.src.m3d.c; };
            el.ondragover = function (e) { if (e.dataTransfer && [].indexOf.call(e.dataTransfer.types || [], 'Files') >= 0) { e.preventDefault(); e.stopPropagation(); mark(e.target.closest('[data-pd-row]')); } }; el.ondragleave = function (e) { if (!el.contains(e.relatedTarget)) mark(null); };
            el.ondrop = function (e) { if (!e.dataTransfer || !e.dataTransfer.files.length) return; e.preventDefault(); e.stopPropagation(); mark(null); var rw = e.target.closest('[data-pd-row]'), rr = rw && rows[+rw.getAttribute('data-pd-row')]; window._pcb3dDropped(e.dataTransfer).then(function (g) { if (g.folder) return many(g.files); return bulk(g.files, g.files.length === 1 && rr && !rr.ghost && rr.p.code ? rr.key : ''); }); };
            el.onchange = function (e) { if (e.target.matches('[data-pd-bulkfile]')) bulk([].slice.call(e.target.files)); if (e.target.matches('[data-pd-folderfile]')) many(e.target.files); };
        }
        el.onclick = async function (ev) {
            var bt = ev.target.closest('[data-pd]'), rw = ev.target.closest('[data-pd-row]');
            var fb = ev.target.closest('[data-pd-flt]'); if (fb) { var fk = fb.getAttribute('data-pd-flt'); m._pdFlt = flt === fk ? '' : fk; window._pcbDimsPanel(el, m, ctx); ctx.paint(); return; }
            if (bt && bt.getAttribute('data-pd') === 'close') { m._pdFlt = ''; ctx.paint(); ctx.close(); return; }
            if (bt && bt.getAttribute('data-pd') === 'apv') {
                if (window._pcbApvRunning()) { window._pcbApvStop(); bt.disabled = true; return; }
                var st = function (s) { window._pcbApvStatus = s; var e = el.querySelector('[data-pd-status]'); if (e) e.textContent = s; };
                await window._pcbApvRun(tg, { toast: ctx.toast, redo: ctx.redo, status: function (s) { st(s); if (bt.isConnected) bt.textContent = s ? _t('■ 멈추기', '■ Stop') : '📄'; } }); ctx.redo(); return;
            }
            if (bt && bt.getAttribute('data-pd') === 'bulk') { el.querySelector('[data-pd-bulkfile]').click(); return; }
            if (bt && bt.getAttribute('data-pd') === 'folder') { el.querySelector('[data-pd-folderfile]').click(); return; }
            if (bt && bt.getAttribute('data-pd') === 'house') {
                var st = function (s) { var q = el.querySelector('[data-pd-bulk3d]'); if (q) q.textContent = s ? '⏳ ' + s : ''; }; bt.disabled = true;
                try { await window._pcb3dInHouse(rows, { run: window._pcb3dLive.run, toast: ctx.toast, status: st }); } catch (e5) { ctx.toast('⚠️ ' + ((e5 && e5.message) || e5), 'warning', 6000); }
                if (el.querySelector('[data-pd-bulk3d]')) window._pcbDimsPanel(el, m, ctx); return;
            }
            if (bt && bt.getAttribute('data-pd') === 'ask') { var tx = window._pcb3dAskText(rows); if (!tx) { ctx.toast(_t('품번을 아는 부품이 없습니다', 'No part numbers'), 'info'); return; } try { await navigator.clipboard.writeText(tx); ctx.toast(_t('3D 요청 글을 복사했습니다 — 메일에 붙여넣으세요', 'Request text copied'), 'success'); } catch (e6) { window.prompt(_t('복사해 쓰세요', 'Copy'), tx); } return; }
            if (!rw) return;
            var r = rows[+rw.getAttribute('data-pd-row')];
            if (!bt) { if (!ev.target.closest('input')) ctx.pick(r.refs, r.p); return; }
            if (bt.getAttribute('data-pd') === 'find3d') {
                var pn3 = window._pcbApvItem(r.p.code, r.p.desc, null).pn, ss = window._pcb3dSites(pn3);
                window._pickDropdown(ev, bt, ss.map(function (x, i) { return { id: String(i), label: x.name, sub: x.sub }; }), '', function (id) {
                    var fd = window._pcb3dFind(r, ss[+id]); if (!fd) return;
                    window._pcb3dWait(pn3).then(function (ok) { ctx.toast(fd.name + _t(' 을(를) 열었습니다 — ', ' opened — ') + (ok ? _t('3D(STEP)를 내려받고 이 창으로 돌아오면 등록 창이 뜹니다', 'download the STEP and come back; it registers by itself') : _t('3D(STEP)를 받아 이 부품 줄 위에 놓으면 등록됩니다', 'drop the downloaded STEP onto this row')), 'info', 9000); });
                }); return;
            }
            if (bt.getAttribute('data-pd') === 'm3d') { el.onchange = el.ondrop = null; window._pcbM3dPanel(el, m, r, Object.assign({ back: function () { el.ondrop = el.ondragover = el.onchange = null; window._pcbDimsPanel(el, m, ctx); } }, ctx)); return; }
            if (bt.getAttribute('data-pd') === 'dwg') { window._pcbApvShow(r.key, r.p.fix, ctx); return; }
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
                if (r.p.fix) ['doc', 'img', 'model'].forEach(function (k) { if (r.p.fix[k]) val[k] = r.p.fix[k]; });   // 어느 도면에서 왔는지는 남긴다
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
            rows.push([p.ref, p.code, p.desc || p.name, p.side === 'b' ? _t('아랫면', 'Bottom') : _t('윗면', 'Top'), +mm(p.x - b.bbox[0]), +mm(p.y - b.bbox[1]), +mm(q ? p.sy : p.sx), +mm(q ? p.sx : p.sy), +mm(p.h), srcName(p.src), p.ghost ? _t('BOM 에 없음', 'Not in BOM') : window._pcbSubName && window._pcbSubName(p.fix) ? _t('유사 대체 3D(' + window._pcbSubName(p.fix) + ')', 'Substitute 3D (' + window._pcbSubName(p.fix) + ')') : '']);
        });
        rows.push([]); rows.push([_t('판', 'Board'), '', mm(b.bbox[2] - b.bbox[0]) + ' × ' + mm(b.bbox[3] - b.bbox[1]) + ' × ' + mm(b.th) + 'T']);
        m.bigHoles().forEach(function (h) { rows.push([_t('구멍', 'Hole'), '', 'Ø' + mm(h.d), '', +mm(h.x - b.bbox[0]), +mm(h.y - b.bbox[1])]); });
        return rows;
    };
})();
