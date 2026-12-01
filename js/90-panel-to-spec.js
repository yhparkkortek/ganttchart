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
        { spec: ['Panel'], fn: 'partName' },
        { spec: ['Native Resolution'], panel: 'Dot Resolution' },
        { spec: ['Viewing Angle (typ.)', 'Viewing Angle'], panel: 'Viewing Angle (L/R/U/D)' },
        { spec: ['Contrast Ratio'], panel: 'Transmissive Contrast Ratio' },
        { spec: ['Color Temperature(K)', 'Color Temperature'], panel: 'Color Temperature' },
        { spec: ['Color coordinate(x/y)'], panel: 'White Color Coordinates', fn: 'xy' },
        { spec: ['Color Gamut'], panel: 'NTSC Ratio' },
        // 📐 Screen 묶음(js/43 보탬 항목)
        { spec: ['Display Area'], panel: 'Active Area (HxV)' },
        { spec: ['Display Colors'], panel: 'Display Color' },
        { spec: ['Number of Pixel'], panel: 'Dot Resolution' },
        { spec: ['Pixel Arrangement'], panel: 'Pixel Configuration' },
        { spec: ['Pixel Pitch'], panel: 'Dot Pitch (HxV)' },
        { spec: ['Display Mode'], panel: 'Display Mode' },
        { spec: ['Response Time'], panel: 'Response Time' },
        // Back Light · Environment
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
    // 📋 주요자재 구분 → 어느 라이브러리·어느 짝(데이터). needLib = 라이브러리 기록이 없으면 아무것도 안 채운다.
    //    새 구분은 한 줄(lib 은 'panel' 이거나 Elec Parts 타입 — js/22c `_epRowType` 과 같은 이름).
    window.MAT_TO_SPEC_SOURCES = window.MAT_TO_SPEC_SOURCES || {
        'PANEL': { lib: 'panel', maps: function () { return window.PANEL_TO_SPEC; }, needLib: true, ko: '패널', en: 'Panel' },
        'AD BOARD': { lib: 'adbd', maps: function () { return window.AD_TO_SPEC; }, needLib: false, ko: 'AD 보드', en: 'AD board' }
    };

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
    var _valueOf = function (map, rec, mat) {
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
        if (active) {
            try { if (window.collectTabData) window.collectTabData(); else if (window.bsCommitCurrent) window.bsCommitCurrent(); }
            catch (e) { console.warn('[panel→spec collect]', e); }
            if (window.bsSyncAlias) { try { window.bsSyncAlias(); } catch (e) { /* 〃 */ } }
        }
        if (window._bsEnsureExtraItems && active) { try { window._bsEnsureExtraItems(); } catch (e) { /* 〃 */ } }
        td.briefSpecByUnit = td.briefSpecByUnit || {};
        var rows = active ? td.briefSpec : td.briefSpecByUnit[unit];
        if (!Array.isArray(rows) || !rows.length) {
            res.reason = 'no_spec_rows';
            say(_t('🖥 ' + (unit || '이 모델') + ' 의 Customer SPEC 표가 비어 있어 채울 항목이 없습니다.', '🖥 Customer SPEC of ' + (unit || 'this model') + ' is empty.'), 'warning');
            return res;
        }
        var last = _fillStore(unit);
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
        if (!active) td.briefSpecByUnit[unit] = rows;
        if (needRepaint && window.populateTabData) { try { window.populateTabData(); } catch (e) { console.warn('[panel→spec repaint]', e); } }
        if (res.filled.length) {
            try { if (window._markNonGanttDirty) window._markNonGanttDirty(); } catch (e) { /* 〃 */ }
        }
        res.ok = true;
        if (res.filled.length || res.kept.length) {
            var msg = _t('🖥 ' + kindName + ' ' + res.panel + (hit.via ? ' (라이브러리 ' + hit.via + ')' : '') + ' → Customer SPEC' + (unit ? ' [' + unit + ']' : '')
                         + ' ' + res.filled.length + '칸 채움'
                         + (res.kept.length ? ' · 사람이 적은 ' + res.kept.length + '칸(' + res.kept.join(', ') + ')은 그대로' : ''),
                         '🖥 ' + kindName + ' ' + res.panel + ' → Customer SPEC' + (unit ? ' [' + unit + ']' : '') + ': filled ' + res.filled.length
                         + (res.kept.length ? ', kept ' + res.kept.length + ' edited (' + res.kept.join(', ') + ')' : ''));
            say(msg, res.filled.length ? 'success' : 'info');
        }
        return res;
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
