// 🖥→📋 [2026-12-01 사용자 요청 "주요자재에서 패널 선정하면 기본 정보를 고객사양에 채워줘"]
//
//  Summary ▸ 모델별 주요자재의 PANEL 칸(KTK PN·Description)을 사람이 바꾸면, PARTS 패널 라이브러리
//  (`loadPanelLibrary`/`findPanelInLibrary`, js/22d)에서 그 패널 기록을 찾아 **그 모델(제품구분자)의
//  Customer SPEC** 칸을 채운다. AI 0회.
//  (같은 날) AD BOARD 도 — 고객사양 'AD Board' 줄. 구분별 라이브러리·짝은 `MAT_TO_SPEC_SOURCES`(데이터).
//
//  규칙
//   - 짝(데이터) `PANEL_TO_SPEC` — Customer SPEC 항목 이름 ↔ 패널 라이브러리 칸. 항목 이름은 지어내지 않고
//     실측 목록(js/55 `PL_CHECK_SPEC_FIELDS`)·보탬 항목(js/43 `BS_EXTRA_ITEMS`)·PRODUCT SPEC 짝(js/76 `PS_AUTO`)에서 왔다.
//   - **사람이 적은 값은 안 덮는다** — 칸이 비었거나('-' 포함) **지난번 이 기능이 쓴 값 그대로**일 때만 쓴다
//     (`tabData.briefSpecPanelFill[모델][항목]` 에 쓴 값을 적어 둔다 — EDID Check Sum(js/69)과 같은 방식).
//     그래서 패널을 바꾸면 앞 패널이 채운 값은 새 패널 값으로 따라가고, 사람이 고친 칸은 그대로다.
//   - 항목 줄이 Customer SPEC 에 없으면 **만들지 않는다**(건너뛰고 개수만 알린다).
//   - 휘도·균일도는 **안 잇는다** — 완제품 휘도는 패널보다 낮고(터치·커버 유리, js/76 사용자 결정),
//     PARTS 'White Variation' 은 비율이라 균일도 %와 다른 값이다.
//   - 프로젝트를 여는 순간(다시 그리기)에는 돌지 않는다 — 사람이 칸을 바꾼 `change` 에서만.
//   - 끄기: localStorage `gantt_panel_to_spec_off=1`
(function () {
    'use strict';
    if (window._panelToSpecLoaded) return;
    window._panelToSpecLoaded = true;

    var _t = function (ko, en) { return (window._currentLang === 'en') ? en : ko; };
    var _td = function () { window.tabData = window.tabData || {}; return window.tabData; };
    var _isNone = function (v) {
        var s = String(v == null ? '' : v).trim();
        return !s || /^(-+|n\/?a|none|x|tbd|없음)$/i.test(s);
    };
    var _norm = function (s) { return String(s == null ? '' : s).toUpperCase().replace(/[\s._]/g, ''); };

    // 📋 짝(데이터) — spec: Customer SPEC 항목(ITEM=sub, 없으면 TYPE) 이름 후보, panel: 라이브러리 칸 · fn: 값 만들기
    window.PANEL_TO_SPEC = window.PANEL_TO_SPEC || [
        { spec: ['Panel'], fn: 'panelName' },
        { spec: ['Number of Pixel', 'Native Resolution'], panel: 'Dot Resolution' },
        { spec: ['Viewing Angle (typ.)', 'Viewing Angle'], panel: 'Viewing Angle (L/R/U/D)' },
        { spec: ['Contrast Ratio'], panel: 'Transmissive Contrast Ratio' },
        { spec: ['Color Temperature(K)', 'Color Temperature'], panel: 'Color Temperature' },
        { spec: ['Color coordinate(x/y)'], panel: 'White Color Coordinates', fn: 'xy' },
        { spec: ['Color Gamut'], panel: 'NTSC Ratio' },
        // 📐 Screen 묶음(js/43 보탬 항목)
        { spec: ['Display Area'], panel: 'Active Area (HxV)' },
        { spec: ['Display Colors'], panel: 'Display Color' },
        { spec: ['Pixel Arrangement'], panel: 'Pixel Configuration' },
        { spec: ['Pixel Pitch'], panel: 'Dot Pitch (HxV)' },
        { spec: ['Display Mode'], panel: 'Display Mode' },
        { spec: ['Response Time'], panel: 'Response Time' },
        // Back Light · Environment
        // 🔌 LED String 전류·전압은 **패널이 기준**(패널 LED 가 요구하는 값) — 컨버터의 String Output 은 출력 *가능 범위*라
        //    같은 칸에 넣으면 뜻이 틀린다. 컨버터는 대신 이 값을 덮는지 대조만 한다(`_ledCheck`). 한 칸이라 Min/Typ/Max 고르기 문제는 없다.
        { spec: ['LED String Current'], panel: 'Lamp Current' },
        { spec: ['LED String Voltage'], panel: 'Lamp Voltage' },
        { spec: ['LED Life Time'], panel: 'Lamp Life Time (Hrs)' },
        { spec: ['Storage temperature'], panel: 'Storage Temperature' },
        { spec: ['Operating temperature'], panel: 'Operating Temperature' }
    ];
    // 라이브러리에서 그대로 못 찾으면 떼어 볼 이름 꼬리(데이터) — js/76 `PS_LIB_NAME_TRIM` 이 있으면 그걸 쓴다
    var _trims = function () { return window.PS_LIB_NAME_TRIM || [/\s*\([^()]*\)\s*$/]; };

    // 🧩 [2026-12-01 사용자 요청 "AD BOARD 선정하면 고객사양 AD Board도 채워줘"] AD 보드 — 항목은 실측 TYPE 'AD Board'
    //    (js/55 `PL_CHECK_SPEC_FIELDS`). 값은 주요자재에 적은 보드 이름(라이브러리에 없어도 쓴다).
    window.AD_TO_SPEC = window.AD_TO_SPEC || [
        { spec: ['AD Board', 'A/D Board', 'AD BD'], fn: 'partName' }
    ];
    // 🔌 [2026-12-01 사용자 요청 "CONVERTER 선정하면 고객사양에도 — 패널 사양서와 겹치니 잘 봐줘"] 컨버터 —
    //    보드 이름만 Back Light 묶음의 'Converter' 줄(js/43 보탬 항목)에. 출력 전류·전압·입력 전압은 **안 넣는다**
    //    (LED String 칸은 패널 값, Input voltage 는 완제품 입력 — 컨버터 입력 범위와 다른 뜻).
    window.CONV_TO_SPEC = window.CONV_TO_SPEC || [
        { spec: ['Converter', 'LED Driver', 'BLU Driver'], fn: 'partName' }
    ];
    // 👆 [2026-12-01 사용자 요청 "TOUCH CTRL 선정하면 고객사양에도"] 터치 컨트롤러 — Touch Spec 묶음(js/43 보탬 항목).
    //    짝은 PRODUCT SPEC 터치 장(js/76 `tperf`·`tpwr`)과 같다. ⚠️ 안 넣는 것: Touch or Glass·Thickness of Glass·AIR GAP
    //    (센서·유리 값) · 동작/보관 온도(컨트롤러 온도 ≠ 완제품 Environment — 그 칸은 패널 값).
    window.TOUCH_TO_SPEC = window.TOUCH_TO_SPEC || [
        { spec: ['Touch Controller'], fn: 'partName' },
        { spec: ['Touch Interface'], panel: 'Interface' },
        { spec: ['Multi touch'], panel: 'Multi Touch' },
        { spec: ['Scan speed'], panel: 'Scan Speed' },
        { spec: ['Touch Response time'], panel: 'Response Time' },
        { spec: ['Linearity'], panel: 'Linearity' },
        { spec: ['Accuracy'], panel: 'Accuracy' },
        { spec: ['Accuracy at edge'], panel: 'Accuracy at Edge' },
        { spec: ['Touch Voltage'], panel: 'Input Voltage' }
    ];
    // 🖐️ [2026-12-01 사용자 요청 "TSP/GLASS 선정하면 고객사양에도"] 터치센서(TSP)·커버유리(GLASS) — 한 라이브러리(tspglass)에
    //    섞여 있고 어느 쪽인지는 Item Description 앞머리('TSP PCT>' · 'GLASS SEMI>')로 가른다(`TSP_GLASS_KIND`, 데이터).
    //    `only:'glass'` = 커버유리일 때만(TSP 두께는 센서 적층 두께라 'Thickness of Glass' 와 다른 값).
    //    ⚠️ 안 넣는 것: Interface·Operating Voltage(센서↔컨트롤러 연결 — 제품 터치 인터페이스는 TOUCH CTRL 이 주인)
    //       · ESD·온도/습도(부품 값 ≠ 완제품 칸).
    window.TSP_GLASS_KIND = window.TSP_GLASS_KIND || [
        { re: /^\s*GLASS\b/i, kind: 'glass' },
        { re: /^\s*TSP\b/i, kind: 'tsp' }
    ];
    // 커버유리 강화 종류(데이터) — SAP 구분자 둘째 낱말 → 문서에 적을 말
    window.GLASS_TYPE_WORDS = window.GLASS_TYPE_WORDS || {
        TEMP: 'Tempered', CHEM: 'Chemically strengthened', SEMI: 'Semi-tempered', NON: 'Non-strengthened'
    };
    window.TSPGLASS_TO_SPEC = window.TSPGLASS_TO_SPEC || [
        // 🧹 [2026-12-01 "중복 spec 항목 삭제 — 표준 항목으로"] 이름은 프로젝트가 쓰던 'Touch Sensor' 줄, 종류는 표준 'Touch or Glass',
        //    강화 종류는 표준 'Thickness of Glass' 에 두께와 함께(실제 값 모양 '3mm Chem-strengthened')
        { spec: ['Touch Sensor', 'TSP/Glass'], fn: 'partName' },
        { spec: ['Touch or Glass'], fn: 'touchOrGlass' },
        { spec: ['Thickness of Glass'], fn: 'glassThk', only: 'glass' },
        { spec: ['Glass Surface Hardness'], panel: 'Surface Hardness' },
        { spec: ['Transmittance'], panel: 'Transmittance' },
        { spec: ['Haze'], panel: 'Haze' }
    ];
    // 📋 주요자재 구분 → 어느 라이브러리·어느 짝(데이터). needLib = 라이브러리 기록이 없으면 아무것도 안 채운다.
    //    새 구분은 한 줄(lib 은 'panel' 이거나 Elec Parts 타입 — js/22c `_epRowType` 과 같은 이름).
    window.MAT_TO_SPEC_SOURCES = window.MAT_TO_SPEC_SOURCES || {
        'PANEL': { lib: 'panel', maps: function () { return window.PANEL_TO_SPEC; }, needLib: true, ko: '패널', en: 'Panel' },
        'AD BOARD': { lib: 'adbd', maps: function () { return window.AD_TO_SPEC; }, needLib: false, ko: 'AD 보드', en: 'AD board' },
        'CONVERTER': { lib: 'convbd', maps: function () { return window.CONV_TO_SPEC; }, needLib: false, ko: '컨버터', en: 'Converter' },
        'TOUCH CTRL': { lib: 'touchctrl', maps: function () { return window.TOUCH_TO_SPEC; }, needLib: false, ko: '터치 컨트롤러', en: 'Touch controller' },
        'TSP/GLASS': { lib: 'tspglass', maps: function () { return window.TSPGLASS_TO_SPEC; }, needLib: false, ko: 'TSP/GLASS', en: 'TSP/GLASS' }
    };
    // 🔌 패널 LED ↔ 컨버터 출력 대조(데이터) — 패널 칸(요구값)이 컨버터 칸(가능 범위) 안에 드는가
    window.LED_DRIVE_CHECKS = window.LED_DRIVE_CHECKS || [
        { ko: 'LED 전류', en: 'LED current', panel: 'Lamp Current', conv: 'String Output Current (Min/Typ/Max)', unit: 'A' },
        { ko: 'LED 전압', en: 'LED voltage', panel: 'Lamp Voltage', conv: 'Output Voltage (Min/Max)', unit: 'V' }
    ];

    var _fillStore = function (unit) {
        var td = _td();
        td.briefSpecPanelFill = td.briefSpecPanelFill || {};
        td.briefSpecPanelFill[unit] = td.briefSpecPanelFill[unit] || {};
        return td.briefSpecPanelFill[unit];
    };

    // 값 만들기
    var FN = {
        // 패널 이름 — 주요자재 Description 그대로(앞의 '301782_' 같은 코드 꼬리표만 뗀다). 없으면 라이브러리 Part Name
        partName: function (rec, mat) {
            var d = String((mat && mat.description) || '').trim().replace(/^\d{6}_/, '');
            return d || String((rec.specs && rec.specs['Part Name']) || '').trim() || String((mat && mat.ktkPn) || '').trim();
        },
        // 색좌표 — 두 소수를 'x / y' 로(Customer SPEC 실측 모양 '0.305 / 0.335'), 못 찾으면 원문
        xy: function (rec) {
            var raw = String((rec.specs && rec.specs['White Color Coordinates']) || '');
            var m = raw.match(/0?\.\d+/g);
            return (m && m.length >= 2) ? (m[0] + ' / ' + m[1]) : raw.trim();
        }
    };
    // TSP/GLASS 어느 쪽인가 — 라이브러리 Item Description → 주요자재 Description 순서. 모르면 ''
    var _tgKind = function (rec, mat) {
        var texts = [rec && rec.specs && rec.specs['Item Description'], mat && mat.description];
        for (var i = 0; i < texts.length; i++) {
            var s = String(texts[i] || '');
            var hit = (window.TSP_GLASS_KIND || []).filter(function (k) { return k.re.test(s); })[0];
            if (hit) return hit.kind;
        }
        return '';
    };
    FN.glassType = function (rec, mat) {
        var texts = [rec && rec.specs && rec.specs['Item Description'], mat && mat.description];
        for (var i = 0; i < texts.length; i++) {
            var m = String(texts[i] || '').match(/^\s*GLASS\s+([A-Z]+)/i);
            if (m) { var w = (window.GLASS_TYPE_WORDS || {})[m[1].toUpperCase()]; if (w) return w; }
        }
        return '';
    };
    // 표준 'Touch or Glass' — TSP 면 Touch Type(없으면 'With touch'), 유리면 'Glass'(실제 값: 'PCT'·'With touch'·'Glass')
    FN.touchOrGlass = function (rec, mat) {
        var k = _tgKind(rec, mat);
        if (k === 'tsp') return String((rec.specs && rec.specs['Touch Type']) || '').trim().replace(/^-$/, '') || 'With touch';
        if (k === 'glass') return 'Glass';
        return '';
    };
    // 표준 'Thickness of Glass' — 두께 + 강화 종류(둘 중 있는 것만)
    FN.glassThk = function (rec, mat) {
        var t = String((rec.specs && rec.specs['Thickness (Tolerance)']) || '').trim();
        if (_isNone(t)) t = '';
        return [t, FN.glassType(rec, mat)].filter(Boolean).join(' ');
    };
    // 표준 'Panel' — 실제 값 모양 '[BOE] MV315QHM-N41' (제조사를 아는 때만 대괄호)
    FN.panelName = function (rec, mat) {
        var n = FN.partName(rec, mat), b = String((rec.specs && rec.specs['Panel Brand']) || '').trim();
        if (!n || _isNone(b) || n.indexOf('[') === 0) return n;
        return '[' + b + '] ' + n;
    };
    var _valueOf = function (map, rec, mat) {
        if (map.only && _tgKind(rec, mat) !== map.only) return '';
        var v = map.fn && FN[map.fn] ? FN[map.fn](rec, mat) : (rec.specs ? rec.specs[map.panel] : '');
        v = String(v == null ? '' : v).trim();
        return _isNone(v) ? '' : v;
    };

    // 이 주요자재 행으로 라이브러리 기록 찾기 → { rec, via } | null
    var _findRec = function (lib, mat, which) {
        var pn = String(mat.ktkPn || '').trim(), d = String(mat.description || '').trim();
        var names = [];
        if (pn && d && d.indexOf(pn) !== 0) names.push(pn + '_' + d);
        if (d) names.push(d);
        if (pn) names.push(pn);
        var find = function (nm) {
            var x = which === 'panel' ? (window.findPanelInLibrary ? window.findPanelInLibrary(lib, nm) : null)
                                      : (window.findElecPartInLibrary ? window.findElecPartInLibrary(lib, nm) : null);
            return (x && x.specs) ? x : null;
        };
        for (var i = 0; i < names.length; i++) { var r = find(names[i]); if (r) return { rec: r, via: '' }; }
        for (var j = 0; j < names.length; j++) {
            var base = names[j];
            _trims().forEach(function (re) { base = base.replace(re, ''); });
            base = base.trim();
            if (!base || base === names[j]) continue;
            var r2 = find(base);
            if (r2) return { rec: r2, via: base };
        }
        return null;
    };

    // ── 🔌 LED 대조 ───────────────────────────────────────────────────────
    // 글자에서 값 목록(기본 단위: A·V) — '50/120/150mA' 처럼 단위가 끝에 한 번만 붙는 목록도 받는다.
    //   단위 없는 숫자는 '숫자·구분자만 있는 글' 일 때만 받는다(전류는 5 이상이면 mA 로 본다). 못 읽으면 [].
    var _qty = function (text, unit) {
        var s = String(text == null ? '' : text), out = [];
        var re = unit === 'A' ? /(\d+(?:\.\d+)?(?:\s*[\/~\-]\s*\d+(?:\.\d+)?)*)\s*(mA|A)(?![a-z])/gi
                              : /(\d+(?:\.\d+)?(?:\s*[\/~\-]\s*\d+(?:\.\d+)?)*)\s*(mV|V)(?![a-z])/gi;
        var m;
        while ((m = re.exec(s))) {
            var k = /^m/i.test(m[2]) ? 0.001 : 1;
            (m[1].match(/\d+(?:\.\d+)?/g) || []).forEach(function (n) { out.push(parseFloat(n) * k); });
        }
        if (!out.length && /^[\d.\s\/~\-]+$/.test(s.trim()) && /\d/.test(s)) {
            (s.match(/\d+(?:\.\d+)?/g) || []).forEach(function (n) {
                var v = parseFloat(n);
                out.push(unit === 'A' && v >= 5 ? v / 1000 : v);
            });
        }
        return out;
    };
    // 패널 요구값 하나 — 'Typ' 표시가 붙은 토막 → 값 하나뿐 → 셋이면 가운데(Min/Typ/Max). 둘이면 모른다(null).
    var _panelTyp = function (text, unit) {
        var segs = String(text || '').split(/[,;]|\s\/\s/);
        for (var i = 0; i < segs.length; i++) {
            if (/typ/i.test(segs[i])) { var q = _qty(segs[i], unit); if (q.length === 1) return q[0]; }
        }
        var all = _qty(text, unit);
        if (all.length === 1) return all[0];
        if (all.length === 3) return all[1];
        return null;
    };
    var _fmt = function (v, unit) { return unit === 'A' && v < 1 ? (Math.round(v * 10000) / 10) + 'mA' : (Math.round(v * 1000) / 1000) + unit; };
    // 라이브러리 기록 하나 찾기(대조용) — 캐시를 먼저, 없으면 한 번 받는다
    var _libRec = async function (cat, mat) {
        var S = (window.MAT_TO_SPEC_SOURCES || {})[cat];
        if (!S || !mat || (_isNone(mat.description) && _isNone(mat.ktkPn))) return null;
        var lib = null;
        try { lib = S.lib === 'panel' ? await window.loadPanelLibrary() : (window.loadElecPartLibrary ? await window.loadElecPartLibrary(S.lib) : null); } catch (e) { lib = null; }
        var items = lib ? (S.lib === 'panel' ? lib.panels : lib.items) : null;
        var hit = (items && items.length) ? _findRec(lib, mat, S.lib) : null;
        return hit ? hit.rec : null;
    };
    /** 이 모델 카드의 패널 LED 요구값이 컨버터 출력 범위 안인가 → 경고 문장 목록(못 읽으면 말하지 않는다) */
    var _ledCheck = async function (card) {
        var mats = (card && card.materials) || [];
        var pm = mats.filter(function (m) { return m && m.category === 'PANEL'; })[0];
        var cm = mats.filter(function (m) { return m && m.category === 'CONVERTER'; })[0];
        var pr = await _libRec('PANEL', pm), cr = await _libRec('CONVERTER', cm);
        if (!pr || !cr) return [];
        var warns = [];
        (window.LED_DRIVE_CHECKS || []).forEach(function (c) {
            var need = _panelTyp(pr.specs[c.panel], c.unit);
            var rng = _qty(cr.specs[c.conv], c.unit);
            if (need == null || !rng.length) return;
            var lo = rng.length >= 2 ? rng[0] : 0, hi = rng[rng.length - 1];
            if (lo > hi) { var t = lo; lo = hi; hi = t; }
            var eps = 1e-9;
            if (need < lo - eps || need > hi + eps) {
                warns.push(_t('⚠ ' + c.ko + ': 패널 ' + _fmt(need, c.unit) + ' 이(가) 컨버터 출력 범위 ' + _fmt(lo, c.unit) + '~' + _fmt(hi, c.unit) + ' 밖',
                              '⚠ ' + c.en + ': panel ' + _fmt(need, c.unit) + ' is outside converter range ' + _fmt(lo, c.unit) + '~' + _fmt(hi, c.unit)));
            }
        });
        return warns;
    };
    window._ledDriveCheck = _ledCheck;   // 하네스·진단용

    // Customer SPEC 행에서 항목 찾기 — ITEM(sub) 이 있으면 그것, 없으면 TYPE
    var _rowLabel = function (r) { var s = String((r && r.sub) || '').trim(); return s || String((r && r.type) || '').trim(); };
    var _findRow = function (rows, names) {
        var want = names.map(_norm);
        for (var i = 0; i < rows.length; i++) { if (rows[i] && want.indexOf(_norm(_rowLabel(rows[i]))) >= 0) return i; }
        return -1;
    };
    // 화면 표의 같은 자리 줄(js/22g 렌더 — 데이터 순서 그대로) — 항목 이름으로 확인한 뒤 돌려준다
    var _domTr = function (names) {
        var tb = document.getElementById('briefspec-body');
        if (!tb) return null;
        var want = names.map(_norm), trs = tb.querySelectorAll('tr');
        for (var i = 0; i < trs.length; i++) {
            var ti = trs[i].querySelector('input[data-field="type"]'), si = trs[i].querySelector('input[data-field="sub"]');
            var lab = (si && String(si.value).trim()) || (ti && String(ti.value).trim()) || '';
            if (lab && want.indexOf(_norm(lab)) >= 0) return trs[i];
        }
        return null;
    };

    /**
     * 모델 카드 mi 의 주요자재 `cat`(PANEL·AD BOARD…, `MAT_TO_SPEC_SOURCES`)으로 Customer SPEC 채우기
     *   → { ok, filled, kept, missing, unit, panel, reason }
     * opts.quiet = 토스트 없이(하네스용)
     */
    window.matToSpecApply = async function (mi, cat, opts) {
        opts = opts || {};
        // 🔎 [2026-12-14] dryRun — AI 문답 "PARTS 라이브러리로 채울 수 있는 거" 미리보기: 쓰지 않고 채울 칸(res.would)만 돌려준다
        if (opts.dryRun) opts.quiet = true;
        var SRC = (window.MAT_TO_SPEC_SOURCES || {})[cat];
        if (!SRC) return { ok: false, reason: 'unknown_category' };
        var kindName = _t(SRC.ko, SRC.en);
        var res = { ok: false, filled: [], kept: [], missing: [], unit: '', panel: '', reason: '' };
        var say = function (msg, kind) { if (!opts.quiet && window.showToast) window.showToast(msg, kind || 'info'); };
        var td = _td();
        var models = td.projectModels || [];
        var card = models[mi || 0];
        if (!card) { res.reason = 'no_model'; return res; }
        var mat = (card.materials || []).filter(function (m) { return m && m.category === cat; })[0];
        if (!mat || (_isNone(mat.description) && _isNone(mat.ktkPn))) { res.reason = 'no_panel'; return res; }
        res.panel = String(mat.description || mat.ktkPn).trim();

        // 어느 모델의 Customer SPEC 인가 — 카드의 제품군(unitId). 모델이 하나뿐이면 지금 보는 것.
        var unit = String(card.unitId || '').trim();
        if (!unit) {
            if (models.length > 1) {
                res.reason = 'no_unit';
                say(_t('🖥 모델 #' + ((mi || 0) + 1) + ' 에 제품군이 없어 어느 Customer SPEC 에 채울지 모릅니다 — Summary ▸ 프로젝트 모델에서 제품군을 고르세요.',
                       '🖥 Model #' + ((mi || 0) + 1) + ' has no product group — pick one to fill its Customer SPEC.'), 'warning');
                return res;
            }
            unit = window.bsActiveUnit ? window.bsActiveUnit() : '';
        }
        res.unit = unit;

        var lib = null;
        try {
            lib = SRC.lib === 'panel' ? await window.loadPanelLibrary()
                                      : (window.loadElecPartLibrary ? await window.loadElecPartLibrary(SRC.lib) : null);
        } catch (e) { lib = null; }
        var items = lib ? (SRC.lib === 'panel' ? lib.panels : lib.items) : null;
        var hit = (items && items.length) ? _findRec(lib, mat, SRC.lib) : null;
        if (!hit && SRC.needLib) {
            res.reason = 'not_in_library';
            say(_t('🖥 PARTS ' + kindName + ' 라이브러리에 "' + res.panel + '" 이(가) 없어 Customer SPEC 을 채우지 못했습니다 — 주요자재 🔍 로 사양을 먼저 등록하세요.',
                   '🖥 "' + res.panel + '" is not in the PARTS ' + kindName + ' library — register it via 🔍 first.'), 'warning');
            return res;
        }
        if (!hit) hit = { rec: { specs: {} }, via: '' };   // 라이브러리 없어도 되는 구분(주요자재 이름만 쓴다)

        // 지금 보는 모델이면 화면이 진실이다 — 먼저 화면 → 데이터(자동저장이 쓰는 그 함수)
        var active = (window.bsActiveUnit ? window.bsActiveUnit() : '') === unit;
        res.would = [];
        if (active && !opts.dryRun) {
            try { if (window.collectTabData) window.collectTabData(); else if (window.bsCommitCurrent) window.bsCommitCurrent(); }
            catch (e) { console.warn('[panel→spec collect]', e); }
            if (window.bsSyncAlias) { try { window.bsSyncAlias(); } catch (e) { /* 〃 */ } }
        }
        if (window._bsEnsureExtraItems && active && !opts.dryRun) { try { window._bsEnsureExtraItems(); } catch (e) { /* 〃 */ } }
        td.briefSpecByUnit = td.briefSpecByUnit || {};
        var rows = active ? td.briefSpec : td.briefSpecByUnit[unit];
        if (!Array.isArray(rows) || !rows.length) {
            res.reason = 'no_spec_rows';
            say(_t('🖥 ' + (unit || '이 모델') + ' 의 Customer SPEC 표가 비어 있어 채울 항목이 없습니다.', '🖥 Customer SPEC of ' + (unit || 'this model') + ' is empty.'), 'warning');
            return res;
        }
        var last = opts.dryRun ? Object.assign({}, _fillStore(unit)) : _fillStore(unit);
        var needRepaint = false;
        (SRC.maps() || []).forEach(function (map) {
            var key = map.spec[0];
            var v = _valueOf(map, hit.rec, mat);
            if (!v) return;
            var idx = _findRow(rows, map.spec);
            if (idx < 0) { res.missing.push(key); return; }
            var row = rows[idx];
            var cur = String(row.modelA != null ? row.modelA : '').trim();
            if (cur === v) { last[key] = v; return; }
            var mine = last[key] && cur === last[key];
            if (!_isNone(cur) && !mine) { res.kept.push(key); return; }
            if (opts.dryRun) { res.would.push({ key: key, v: v, cur: cur }); return; }
            row.modelA = v;
            last[key] = v;
            res.filled.push(key);
            if (active) {
                var tr = _domTr(map.spec);
                if (!tr) { needRepaint = true; return; }
                ['input[data-field="modelA"]', 'input[data-real-for="modelA"]'].forEach(function (sel) {
                    var inp = tr.querySelector(sel); if (inp) inp.value = v;
                });
                var fin = tr.querySelector('input[data-field="fold"]');
                if (!(fin && fin.value)) tr.style.display = '';   // 빈 줄이라 숨어 있던 것을 드러낸다(사람이 숨긴 줄은 그대로)
            }
        });
        if (opts.dryRun) { res.ok = true; res.via = hit.via || ''; return res; }
        if (!active) td.briefSpecByUnit[unit] = rows;
        if (needRepaint && window.populateTabData) { try { window.populateTabData(); } catch (e) { console.warn('[panel→spec repaint]', e); } }
        if (res.filled.length) {
            try { if (window._markNonGanttDirty) window._markNonGanttDirty(); } catch (e) { /* 〃 */ }
        }
        res.ok = true;
        // 🔌 패널·컨버터가 바뀌면 패널 LED 요구값이 컨버터 출력 범위 안인지 대 본다(값을 고치지는 않는다 — 알리기만)
        res.warns = [];
        if (cat === 'PANEL' || cat === 'CONVERTER') {
            try { res.warns = await _ledCheck(card); } catch (e) { res.warns = []; }
            if (res.warns.length) say(res.warns.join(' · '), 'warning');
        }
        if (res.filled.length || res.kept.length) {
            var msg = _t('🖥 ' + kindName + ' ' + res.panel + (hit.via ? ' (라이브러리 ' + hit.via + ')' : '') + ' → Customer SPEC' + (unit ? ' [' + unit + ']' : '')
                         + ' ' + res.filled.length + '칸 채움'
                         + (res.kept.length ? ' · 사람이 적은 ' + res.kept.length + '칸(' + res.kept.join(', ') + ')은 그대로' : ''),
                         '🖥 ' + kindName + ' ' + res.panel + ' → Customer SPEC' + (unit ? ' [' + unit + ']' : '') + ': filled ' + res.filled.length
                         + (res.kept.length ? ', kept ' + res.kept.length + ' edited (' + res.kept.join(', ') + ')' : ''));
            say(msg, res.filled.length ? 'success' : 'info');
        } else {
            // ⚠️ [2026-12-01 사용자 신고 "SPEC 정보가 안 붙는데"] 0칸이면 **이유를 말한다** — 조용히 끝나면
            //    "안 도는 건지, 채울 게 없는 건지" 를 알 수 없다
            say(_t('🖥 ' + kindName + ' ' + res.panel + ' → Customer SPEC' + (unit ? ' [' + unit + ']' : '') + ' 새로 채운 칸 없음'
                   + (res.missing.length ? ' — 표에 없는 항목: ' + res.missing.join(', ') : ' — 이미 같은 값이거나 라이브러리에 값이 없음'),
                   '🖥 ' + kindName + ' ' + res.panel + ': nothing new' + (res.missing.length ? ' — rows not in table: ' + res.missing.join(', ') : '')), 'info');
        }
        return res;
    };

    // 🧩 [2026-12-01 사용자 신고 "뭘 눌러야 하나"] 칸을 고칠 때만 돌면 **이미 적힌 주요자재로는 영영 안 돈다** →
    //    고객 사양 헤더 버튼 하나로 지금 보는 모델의 주요자재 전부를 다시 대 본다. 결과는 한 토스트로(0칸이어도 이유).
    window.matToSpecFillActive = async function () {
        var td = _td(), models = td.projectModels || [];
        var unit = window.bsActiveUnit ? window.bsActiveUnit() : '';
        var mi = -1;
        models.forEach(function (m, i) { if (mi < 0 && String((m && m.unitId) || '').trim() === unit) mi = i; });
        if (mi < 0 && models.length === 1) mi = 0;
        if (mi < 0) {
            if (window.showToast) window.showToast(_t('🧩 지금 보는 모델(' + (unit || '없음') + ')에 맞는 Summary 모델 카드가 없습니다 — Summary ▸ 프로젝트 모델에서 제품군을 고르세요.',
                                                      '🧩 No Summary model card for ' + (unit || 'this model') + '.'), 'warning');
            return [];
        }
        if (window._syncMaterialsFromDom && document.getElementById('sum-materials-rows-a-' + mi)) { try { window._syncMaterialsFromDom(); } catch (e) { /* 〃 */ } }
        var out = [];
        var cats = Object.keys(window.MAT_TO_SPEC_SOURCES || {});
        for (var i = 0; i < cats.length; i++) {
            var r = await window.matToSpecApply(mi, cats[i], { quiet: true });
            r.cat = cats[i];
            out.push(r);
        }
        var REASON = { no_panel: _t('주요자재에 안 적힘', 'not in materials'), not_in_library: _t('PARTS 라이브러리에 없음', 'not in PARTS library'),
                       no_unit: _t('제품군 없음', 'no product group'), no_spec_rows: _t('고객사양 표가 비어 있음', 'Customer SPEC empty') };
        var lines = out.map(function (r) {
            var S = window.MAT_TO_SPEC_SOURCES[r.cat], nm = _t(S.ko, S.en);
            if (!r.ok) return '· ' + nm + ': ' + (REASON[r.reason] || r.reason);
            return '· ' + nm + ' ' + r.panel + ': ' + _t(r.filled.length + '칸 채움', 'filled ' + r.filled.length)
                + (r.kept.length ? _t(' · 사람이 적은 ' + r.kept.length + '칸 그대로', ', kept ' + r.kept.length) : '')
                + (r.missing.length ? _t(' · 표에 없음: ', ' · not in table: ') + r.missing.join(', ') : '');
        });
        var warns = [];
        out.forEach(function (r) { (r.warns || []).forEach(function (w) { if (warns.indexOf(w) < 0) warns.push(w); }); });
        lines = lines.concat(warns);
        var any = out.some(function (r) { return r.filled && r.filled.length; });
        var text = '🧩 ' + _t('주요자재 → 고객사양', 'Materials → Customer SPEC') + (unit ? ' [' + unit + ']' : '') + '\n' + lines.join('\n');
        // 토스트는 320×64·3줄 고정이라 진단이 잘린다 — 길면 창으로(앱 규칙: 긴 안내는 alert)
        if (text.length > 90 || !window.showToast) alert(text);
        else window.showToast(text.replace(/\n/g, ' '), any ? 'success' : 'info', 5000);
        return out;
    };
    // 헤더 버튼 — 🖥 지원 해상도 바로 오른쪽, 같은 모양(HTML 은 안 고친다)
    var _mountBtn = function () {
        if (document.getElementById('bs-matfill-btn')) return;
        var ref = document.getElementById('bs-resolution-btn');
        if (!ref || !ref.parentNode) return;
        var b = document.createElement('button');
        b.id = 'bs-matfill-btn';
        b.type = 'button';
        b.textContent = '🧩 ' + _t('주요자재에서 채우기', 'Fill from materials');
        b.title = _t('Summary 주요자재(PANEL·AD BOARD…)의 PARTS 사양으로 지금 모델의 빈 칸을 채웁니다 — 사람이 적은 칸은 그대로',
                     'Fill empty Customer SPEC cells from the Summary materials (PARTS specs); edited cells are kept');
        b.style.cssText = ref.style.cssText;
        b.onmouseover = function () { this.style.background = '#a3d9e0'; };
        b.onmouseout = function () { this.style.background = '#e0f5f7'; };
        b.onclick = function () { window.matToSpecFillActive(); };
        ref.parentNode.insertBefore(b, ref.nextSibling);
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', _mountBtn); else _mountBtn();
    // 🔎 [2026-12-14 실측] "LANDMARK 고객 사양 빈 항목 중 PARTS 라이브러리로 채울 수 있는 거" — 크기로 패널을 짐작했다.
    //    열린 프로젝트의 모델 카드 주요자재 × 구분마다 matToSpecApply 를 dryRun 으로 돌려 '채울 칸' 만 모은다(쓰기 0, AI 0)
    window._qaMatToSpecPreview = async function () {
        var td = _td(), models = td.projectModels || [], cats = Object.keys(window.MAT_TO_SPEC_SOURCES || {}), L = [], n = 0;
        if (!models.length) return { count: 0, summary: '열린 프로젝트에 모델 카드(프로젝트 개요 ▸ 프로젝트 모델)가 없어 주요자재를 알 수 없습니다.' };
        for (var mi = 0; mi < models.length; mi++) {
            for (var ci = 0; ci < cats.length; ci++) {
                var r; try { r = await window.matToSpecApply(mi, cats[ci], { dryRun: true }); } catch (e) { r = null; }
                if (!r || r.reason === 'no_panel' || r.reason === 'unknown_category') continue;
                var head = '- [' + (r.unit || ('모델 #' + (mi + 1))) + '] ' + cats[ci] + ' ' + (r.panel || '');
                if (r.reason === 'not_in_library') { L.push(head + ' — PARTS 라이브러리에 없음(주요자재 🔍 로 먼저 등록)'); continue; }
                if (!r.ok) { L.push(head + ' — 확인 못 함(' + r.reason + ')'); continue; }
                n += (r.would || []).length;
                L.push(head + (r.via ? ' (라이브러리 ' + r.via + ')' : '') + ' → 채울 칸 ' + (r.would || []).length
                    + ((r.would || []).length ? ': ' + r.would.map(function (w) { return w.key + ' = ' + w.v; }).join(' · ') : '')
                    + (r.kept.length ? ' · 사람이 적은 칸 그대로 ' + r.kept.length : '') + (r.missing.length ? ' · 표에 없는 항목 ' + r.missing.join(', ') : ''));
            }
        }
        var name = (window.projectMeta || {}).프로젝트명 || window.currentDriveFileName || '';
        return { count: n, summary: '🧩 ' + name + ' — 주요자재 → PARTS 라이브러리로 고객 사양에 채울 수 있는 칸 ' + n + '개(미리보기, 아직 안 씀)\n' + (L.join('\n') || '- 주요자재가 적힌 구분이 없습니다.')
            + '\n\n채우려면 고객 사양 화면 헤더의 [🧩 주요자재에서 채우기] 를 누르세요(빈 칸·앱이 쓴 칸만 바뀝니다). 열린 프로젝트만 볼 수 있습니다.' };
    };

    // 🔌 [2026-12-15 실측] "STELLAR TPR 컨버터 출력 전압이 패널 LED 전압이랑 맞아?" — 일반 지식으로 추측했다. 이미 있는 대조(LED_DRIVE_CHECKS)를 모델마다 결과까지(안 = ✅ · 밖 = ⚠ · 못 읽음 = 이유) 돌려준다. 읽기만, AI 0회
    window._qaLedDriveCheck = async function (args) {
        var q = String((args && args.q) || ''), td = _td(), models = td.projectModels || [], L = [], bad = 0, ok = 0;
        if (!models.length) return { count: 0, summary: '열린 프로젝트에 모델 카드(프로젝트 개요 ▸ 프로젝트 모델)가 없어 패널·컨버터를 알 수 없습니다.' };
        var ql = q.toUpperCase();
        var pick = models.filter(function (m) { var u = String((m && m.unitId) || '').toUpperCase(); return u && ql.indexOf(u) >= 0; });
        if (!pick.length) pick = models;
        for (var i = 0; i < pick.length; i++) {
            var card = pick[i], mats = (card && card.materials) || [], unit = card.unitId || ('모델 #' + (models.indexOf(card) + 1));
            var pm = mats.filter(function (m) { return m && m.category === 'PANEL'; })[0];
            var cm = mats.filter(function (m) { return m && m.category === 'CONVERTER'; })[0];
            var nm = function (m) { return m ? ((m.ktkPn || '') + ' ' + (m.description || '')).trim() : ''; };
            if (!pm || _isNone(pm.description) && _isNone(pm.ktkPn)) { L.push('- [' + unit + '] 주요자재에 PANEL 이 없습니다'); continue; }
            if (!cm || _isNone(cm.description) && _isNone(cm.ktkPn)) { L.push('- [' + unit + '] 주요자재에 CONVERTER 가 없습니다 (패널 ' + nm(pm) + ')'); continue; }
            var pr = await _libRec('PANEL', pm), cr = await _libRec('CONVERTER', cm);
            var head = '- [' + unit + '] 패널 ' + nm(pm) + ' ↔ 컨버터 ' + nm(cm);
            if (!pr || !cr) { L.push(head + ' — PARTS 라이브러리에 ' + (!pr ? '패널' : '컨버터') + ' 기록이 없어 대조 못 함'); continue; }
            var parts = [];
            (window.LED_DRIVE_CHECKS || []).forEach(function (c) {
                var need = _panelTyp(pr.specs[c.panel], c.unit), rng = _qty(cr.specs[c.conv], c.unit);
                if (need == null || !rng.length) { parts.push('❔ ' + c.ko + ' — ' + (need == null ? '패널 ' + c.panel : '컨버터 ' + c.conv) + ' 값을 못 읽음'); return; }
                var lo = rng.length >= 2 ? rng[0] : 0, hi = rng[rng.length - 1]; if (lo > hi) { var t = lo; lo = hi; hi = t; }
                var inR = !(need < lo - 1e-9 || need > hi + 1e-9);
                if (inR) ok++; else bad++;
                parts.push((inR ? '✅ ' : '⚠ ') + c.ko + ': 패널 ' + _fmt(need, c.unit) + ' / 컨버터 출력 ' + _fmt(lo, c.unit) + '~' + _fmt(hi, c.unit) + (inR ? ' — 범위 안' : ' — 범위 밖'));
            });
            L.push(head + '\n  ' + parts.join('\n  '));
        }
        var name = (window.projectMeta || {}).프로젝트명 || window.currentDriveFileName || '';
        return { count: ok + bad, summary: '🔌 ' + name + ' — 패널 LED 요구값 ↔ 컨버터 출력 범위 대조 (PARTS 라이브러리 값, 열린 프로젝트)\n' + L.join('\n')
            + '\n\n※ 패널 값은 Lamp Voltage/Current(Typ.), 컨버터 값은 출력 가능 범위입니다. 범위 안이면 맞는 것으로 봅니다.' };
    };

    window.panelToSpecApply = function (mi, opts) { return window.matToSpecApply(mi, 'PANEL', opts); };

    // 사람이 PANEL·AD BOARD… 칸을 바꿨을 때만 — capture 단계(인라인 onchange 가 표를 다시 그리기 전)에 어느 모델인지 잡아 둔다
    document.addEventListener('change', function (e) {
        try {
            if (localStorage.getItem('gantt_panel_to_spec_off') === '1') return;
            var el = e.target;
            if (!el || !el.dataset || (el.dataset.field !== 'description' && el.dataset.field !== 'ktkPn')) return;
            var tr = el.closest && el.closest('tr[data-model-idx]');
            if (!tr || !el.closest('#sum-materials-models-container')) return;
            var idx = Number(el.dataset.idx);
            var cat = (window.MATERIAL_FIXED_CATEGORIES || [])[idx];
            if (!(window.MAT_TO_SPEC_SOURCES || {})[cat]) return;
            var mi = Number(tr.getAttribute('data-model-idx')) || 0;
            // 인라인 onchange(다시 그리기 + 데이터 반영)가 끝난 뒤에 돈다
            setTimeout(function () {
                if (window._syncMaterialsFromDom) { try { window._syncMaterialsFromDom(); } catch (er) { /* 〃 */ } }
                window.matToSpecApply(mi, cat);
            }, 0);
        } catch (err) { console.warn('[panel→spec]', err); }
    }, true);
})();
