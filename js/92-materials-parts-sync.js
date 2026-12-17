// 🔁 [2026-12-03 사용자 요청] 프로젝트 개요 주요자재 ↔ 주요부품(PARTS) 비교표 연동
//
//   "주요자재를 기입하면 주요부품이 자동으로 등록되어 있어야 업무 순서가 맞다 / 반대로 주요부품에서
//    부품을 등록하면 개요에 반영 / 두 곳이 다르면 사용자에게 물어봐야"
//
//   ① 주요자재 → 주요부품 (자동, 사용자 결정): 모델 카드 주요자재에 적힌 부품을 그 구분의 비교표에
//      저절로 올린다. 입구는 둘 — 주요자재 칸을 고칠 때(change) · 비교표를 그릴 때.
//      ⚠️ 사람이 비교표에서 뺀 부품은 다시 억지로 넣지 않는다 — 한 번 올린(또는 이미 있던) 부품은
//      `autoSeeded`(비교표 저장 칸, 프로젝트 파일에 같이 저장)에 적어 두고 건너뛴다.
//      (옛 PANEL 의 `lastAutoSeed` 와 같은 생각을 모든 구분·모든 모델로 넓힌 것)
//   ② 주요부품 → 주요자재 (매번 물어봄, 사용자 결정): 비교표는 채택 안 한 **후보**도 올리는 표라
//      자동으로 쓰지 않는다. 사람이 비교표에 부품을 새로 넣으면 "어느 모델의 주요자재로 넣을까요?"
//      창을 띄운다 — 모델마다 [채우기 / 바꾸기 / 그대로], 후보만이면 [주요자재엔 안 넣음].
//      이미 비교표에 있던(미리 등록된) 부품 중 어느 모델 주요자재에도 없는 것은 열 머리에
//      `📋 개요에` 단추를 달아 같은 창으로 판단하게 한다.
//   ⚠️ 비교표 코드(js/22d·22e)는 안 고친다 — window.renderElecCompareTab/renderPanelCompareTab 을
//      감싸고, 열 머리 단추는 그린 뒤에 덧붙인다.
//   ⚠️ 주요자재는 고정 구분마다 한 줄이라(js/22c renderMaterialRows) '한 줄 더'는 없다 — 바꾸기/그대로.
//      예외: 여러 줄 구분(js/22c MATERIAL_MULTI_CATEGORIES — LED PCBA, 2026-12-15)은 모든 줄을 올리고, 반대 방향은 '한 줄 더 넣기'다.
//   끄기: localStorage.gantt_mat_parts_sync_off = '1'
(function () {
    'use strict';
    if (window._mpsInstalled) return;
    window._mpsInstalled = true;

    var _t = function (ko, en) { return (window._t ? window._t(ko, en) : (window._currentLang === 'en' ? en : ko)); };
    var off = function () { try { return localStorage.getItem('gantt_mat_parts_sync_off') === '1'; } catch (e) { return false; } };
    var esc = function (s) { return window.escapeHtml ? window.escapeHtml(String(s == null ? '' : s)) : String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); };
    var dirty = function () { if (window._markNonGanttDirty) window._markNonGanttDirty(); };
    var norm = function (s) { return window._epNormalizeKey ? window._epNormalizeKey(s) : String(s || '').trim().toUpperCase(); };
    var isNone = function (s) { s = String(s == null ? '' : s).trim(); return !s || s === '-'; };

    // ── 구분 ↔ 비교표 ──
    var catsOf = function (type) {
        var m = window.ELEC_CATEGORY_TO_VIEW || {};
        return Object.keys(m).filter(function (c) { return m[c] === type; });
    };
    var aliasToFixed = function (c) {
        c = String(c || '').trim();
        var am = window._MATERIAL_CATEGORY_ALIASES || {};
        for (var k in am) { if (am[k].indexOf(c) !== -1) return k; }
        return c;
    };
    var typeOfCat = function (cat) { return (window.ELEC_CATEGORY_TO_VIEW || {})[aliasToFixed(cat)] || ''; };
    var isPanel = function (type) { return type === 'panel'; };
    var hasLibType = function (type) { return isPanel(type) || !!(window.ELEC_PART_TYPES && window.ELEC_PART_TYPES[type]); };

    var compareOf = function (type) {
        window.tabData = window.tabData || {};
        if (isPanel(type)) {
            window.tabData.panelCompare = window.tabData.panelCompare || { selectedModels: [], lastAutoSeed: null, notes: {} };
            return window.tabData.panelCompare;
        }
        window.tabData.elecCompare = window.tabData.elecCompare || {};
        window.tabData.elecCompare[type] = window.tabData.elecCompare[type] || { selectedModels: [], notes: {} };
        return window.tabData.elecCompare[type];
    };
    var loadLib = async function (type) {
        try { return isPanel(type) ? await window.loadPanelLibrary() : await window.loadElecPartLibrary(type); }
        catch (e) { return null; }
    };
    var findIn = function (type, lib, q) {
        if (!lib || !q) return null;
        try { return isPanel(type) ? window.findPanelInLibrary(lib, q) : window.findElecPartInLibrary(lib, q); } catch (e) { return null; }
    };
    // 같은 부품인가 — 라이브러리에서 찾히면 그 항목, 아니면 글자 그대로(대소문자·공백 무시)
    //   라이브러리에 없으면 앞 6자리 코드로(코드를 먼저 적고 이름을 나중에 적어도 한 부품)
    var idOf = function (type, lib, s) {
        var e = findIn(type, lib, s);
        if (e) return 'E:' + e.model;
        var mc = String(s || '').trim().match(/^(\d{6})(?:[_\-\s]|$)/);
        return mc ? ('C:' + mc[1]) : ('S:' + norm(s));
    };

    // ── 모델별 주요자재 ──
    var models = function () { return (window.tabData && window.tabData.projectModels) || []; };
    var rowsOf = function (i) {
        try {
            if (window.collectMaterialRows && document.getElementById('sum-materials-rows-a-' + i)) return window.collectMaterialRows(true, i) || [];
        } catch (e) { /* 화면이 없으면 저장된 값 */ }
        return (models()[i] && models()[i].materials) || [];
    };
    var matRowOf = function (rows, type) {
        var cats = catsOf(type);
        for (var k = 0; k < rows.length; k++) {
            if (cats.indexOf(aliasToFixed(rows[k] && rows[k].category)) !== -1) return rows[k];
        }
        return null;
    };
    // 그 구분의 줄 전부 — 여러 줄 구분이 아니면 예전처럼 첫 줄만
    var isMulti = function (type) { return !!window._matIsMulti && catsOf(type).some(window._matIsMulti); };
    var matRowsOf = function (rows, type) {
        if (!isMulti(type)) { var one = matRowOf(rows, type); return one ? [one] : []; }
        var cats = catsOf(type);
        return rows.filter(function (r) { return cats.indexOf(aliasToFixed(r && r.category)) !== -1; });
    };
    var queryOf = function (r) {
        if (!r) return '';
        var code = isNone(r.ktkPn) ? '' : String(r.ktkPn).trim();
        var desc = isNone(r.description) ? '' : String(r.description).trim();
        return code ? (code + (desc ? '_' + desc : '')) : desc;
    };
    var modelLabel = function (m, i) {
        return _t('모델 #', 'Model #') + (i + 1) + (m.unitId ? ' · ' + m.unitId : '') + (m['고객모델명'] ? ' (' + m['고객모델명'] + ')' : '');
    };
    // 이 비교표 구분의 주요자재 id 들(모든 모델)
    var materialIds = function (type, lib) {
        var out = {};
        models().forEach(function (m, i) {
            matRowsOf(rowsOf(i), type).forEach(function (r) { var q = queryOf(r); if (q) out[idOf(type, lib, q)] = true; });
        });
        return out;
    };

    // ════════ ① 주요자재 → 비교표 (자동) ════════
    var _noAsk = {};   // 이번 실행에서 자동으로 올린 열쇠 — 역방향 질문 대상이 아니다
    window._mpsSeed = async function (type, opts) {
        opts = opts || {};
        var res = { added: [], over: 0 };
        if (off() || !type || !hasLibType(type) || !models().length) return res;
        var lib = await loadLib(type);
        var c = compareOf(type);
        var sel = c.selectedModels = c.selectedModels || [];
        c.autoSeeded = c.autoSeeded || [];
        var selIds = sel.map(function (s) { return idOf(type, lib, s); });
        var seen = {};
        models().forEach(function (m, i) { matRowsOf(rowsOf(i), type).forEach(function (r) {
            var q = queryOf(r);
            if (!q) return;
            var e = findIn(type, lib, q);
            var key = e ? e.model : (isPanel(type) ? (isNone(r.description) ? String(r.ktkPn).trim() : String(r.description).trim()) : q);
            var id = idOf(type, lib, e ? e.model : key);
            if (seen[id]) return;
            seen[id] = true;
            if (selIds.indexOf(id) !== -1) {                       // 이미 비교표에 있다 — 나중에 사람이 빼면 되살리지 않게 적어만 둔다
                if (c.autoSeeded.indexOf(id) === -1) { c.autoSeeded.push(id); dirty(); }
                return;
            }
            if (c.autoSeeded.indexOf(id) !== -1) return;           // 한 번 올렸는데 사람이 뺐다
            if (sel.length >= 10) { res.over++; return; }           // 비교표 상한(기존 규칙)
            sel.push(key);
            selIds.push(id);
            c.autoSeeded.push(id);
            _noAsk[type + '|' + key] = true;
            res.added.push({ key: key, model: modelLabel(m, i) });
            if (isPanel(type)) { if (window.pcLogChange) window.pcLogChange(key, _t('비교표', 'Comparison table'), '-', _t('주요자재에서 자동 추가', 'Auto-added from materials')); }
            else if (window.epLogChange) window.epLogChange(type, key, _t('비교표', 'Comparison table'), '-', _t('주요자재에서 자동 추가', 'Auto-added from materials'));
        }); });
        // 옛 PANEL 자동 반영(js/22d, 모델 #1 첫 줄)이 같은 부품을 이름만 다르게 또 넣지 않게 맞춰 둔다
        if (isPanel(type)) {
            var r0 = matRowOf(rowsOf(0), type);
            if (r0 && !isNone(r0.description)) c.lastAutoSeed = String(r0.description).trim();
        }
        if (res.added.length) {
            dirty();
            if (!opts.quiet && window.showToast) {
                var lab = (window.ELEC_VIEW_META && window.ELEC_VIEW_META[type] && window.ELEC_VIEW_META[type].label) || catsOf(type)[0] || type;
                window.showToast('🔁 ' + _t('주요자재 → 주요부품 ' + lab + ' 비교표에 ' + res.added.length + '건 자동 등록',
                    'Auto-added ' + res.added.length + ' to the ' + lab + ' parts table from materials')
                    + (res.over ? _t(' (상한 10개로 ' + res.over + '건 건너뜀)', ' (' + res.over + ' skipped: max 10)') : ''), 'success');
            }
        }
        return res;
    };

    // ════════ ② 비교표 → 주요자재 (물어봄) ════════
    var _snap = new WeakMap();   // 비교표 객체 → 지난번 그릴 때의 열쇠들(프로젝트를 바꾸면 객체가 바뀌어 저절로 처음부터)
    var _askQueue = [], _asking = false;

    var valuesFromEntry = function (type, key, e) {
        var sp = (e && e.specs) || {};
        var code = String(sp['Item Code'] || '').trim();
        if (!/^\d{6}$/.test(code)) { var mm = String(key).match(/^(\d{6})[_\-\s]/); code = mm ? mm[1] : (/^\d{6}$/.test(String(key).trim()) ? String(key).trim() : ''); }
        var desc;
        if (isPanel(type)) desc = (e && e.model) || key;
        else desc = (window._epPartNameOf ? window._epPartNameOf(sp) : '') || String((e && e.model) || key).replace(/^\d{6}[_\-\s]+/, '');
        if (/^\d{6}$/.test(String(desc).trim())) desc = '';
        return { ktkPn: code, description: String(desc || '').trim() };
    };

    window._mpsAskForKey = async function (type, key) {
        if (off()) return;
        _askQueue.push({ type: type, key: key });
        if (_asking) return;
        _asking = true;
        try {
            while (_askQueue.length) {
                var job = _askQueue.shift();
                await openAsk(job.type, job.key);
            }
        } finally { _asking = false; }
    };

    var openAsk = async function (type, key) {
        var ms = models();
        if (!ms.length) return;
        var lib = await loadLib(type);
        var e = findIn(type, lib, key);
        var id = idOf(type, lib, key);
        var vals = valuesFromEntry(type, key, e);
        var cat = catsOf(type)[0] || '';
        var lines = ms.map(function (m, i) {
            var qs = matRowsOf(rowsOf(i), type).map(queryOf).filter(Boolean);
            var same = qs.some(function (q) { return idOf(type, lib, q) === id; });
            return { i: i, m: m, cur: qs.join(', '), state: !qs.length ? 'empty' : (same ? 'same' : (isMulti(type) ? 'more' : 'diff')) };
        });
        if (lines.every(function (l) { return l.state === 'same'; })) return;   // 모든 모델에 이미 같은 부품

        return new Promise(function (resolve) {
            var old = document.getElementById('mps-ask-overlay');
            if (old) old.remove();
            var ov = document.createElement('div');
            ov.id = 'mps-ask-overlay';
            ov.style.cssText = 'position:fixed; inset:0; z-index:10050; pointer-events:none; background:none; display:flex; align-items:center; justify-content:center;';
            var partTxt = (vals.ktkPn ? vals.ktkPn + ' · ' : '') + (vals.description || key);
            var rowHtml = lines.map(function (l) {
                var curTxt = l.state === 'empty' ? '<span style="color:#999;">' + _t('(비어 있음)', '(empty)') + '</span>' : esc(l.cur);
                var ctl;
                if (l.state === 'same') ctl = '<span style="color:#1f7a3d; font-weight:600;">✓ ' + _t('이미 같음', 'Already the same') + '</span>';
                else if (l.state === 'empty') ctl = '<select data-mps-mi="' + l.i + '" style="' + (window._uiSelectStyle ? window._uiSelectStyle() : '') + '">'
                    + '<option value="fill" selected>' + _t('채우기', 'Fill') + '</option><option value="keep">' + _t('넣지 않음', 'Leave empty') + '</option></select>';
                else if (l.state === 'more') ctl = '<select data-mps-mi="' + l.i + '" style="' + (window._uiSelectStyle ? window._uiSelectStyle() : '') + '">'
                    + '<option value="keep" selected>' + _t('그대로 두기', 'Keep current') + '</option><option value="fill">' + _t('한 줄 더 넣기', 'Add a row') + '</option></select>';
                else ctl = '<select data-mps-mi="' + l.i + '" style="' + (window._uiSelectStyle ? window._uiSelectStyle() : '') + '">'
                    + '<option value="keep" selected>' + _t('그대로 두기', 'Keep current') + '</option><option value="fill">' + _t('이 부품으로 바꾸기', 'Replace with this part') + '</option></select>';
                return '<tr><td style="padding:6px 8px; white-space:nowrap;">' + esc(modelLabel(l.m, l.i)) + '</td>'
                    + '<td style="padding:6px 8px;">' + curTxt + (l.state === 'diff' ? ' <span style="color:#e67e22; font-size:11px;">⚠ ' + _t('다름', 'differs') + '</span>' : '') + '</td>'
                    + '<td style="padding:6px 8px; text-align:center;">' + ctl + '</td></tr>';
            }).join('');
            ov.innerHTML = '<div id="mps-ask-box" style="pointer-events:all; background:#fff; border-radius:10px; box-shadow:0 8px 28px rgba(0,0,0,.18); width:min(760px, 94vw); max-height:86vh; display:flex; flex-direction:column; overflow:hidden;">'
                + '<div id="mps-ask-drag" style="flex-shrink:0; padding:13px 18px; cursor:grab; font-weight:bold; font-size:14px; display:flex; justify-content:space-between; align-items:center; gap:8px;">'
                + '<span>📋 ' + _t('개요 주요자재에도 넣을까요?', 'Also add to Summary materials?') + '</span>'
                + '<button type="button" data-mps-act="cancel" title="' + _t('닫기', 'Close') + '" style="width:28px; height:28px; font-size:16px; line-height:1; background:var(--modal-icon-bg); border:1px solid var(--modal-icon-border); border-radius:6px; color:var(--modal-icon-text); cursor:pointer;">✕</button></div>'
                + '<div style="padding:12px 18px; overflow:auto; font-size:12.5px;">'
                + '<div style="margin-bottom:8px;">' + _t('주요부품 비교표에 넣은 부품', 'Part added to the parts table') + ' — <b>' + esc(cat) + '</b> <span style="color:var(--ui-accent, #00707d); font-weight:600;">' + esc(partTxt) + '</span></div>'
                + '<div style="margin-bottom:8px; color:#888;">' + _t('비교표는 후보도 올리는 표라 자동으로 쓰지 않습니다. 모델마다 정해 주세요.', 'The parts table also holds candidates, so nothing is written without your choice. Decide per model.') + '</div>'
                + '<table class="concept-table" style="width:100%;"><thead><tr><th>' + _t('모델', 'Model') + '</th><th>' + _t('지금 주요자재', 'Current material') + '</th><th>' + _t('처리', 'Action') + '</th></tr></thead><tbody>' + rowHtml + '</tbody></table>'
                + '</div>'
                + '<div style="padding:10px 18px; display:flex; gap:8px; justify-content:flex-end; align-items:center; border-top:1px solid var(--ui-cell-line, #e3e6ea);">'
                + '<button type="button" data-mps-act="cancel" style="height:31px; padding:0 14px; border:1px solid var(--ui-cell-line, #cfd8e3); border-radius:6px; background:#fff; color:#333; font-size:12.5px; cursor:pointer;">' + _t('주요자재엔 안 넣음 (후보만)', 'Candidate only — don\'t add') + '</button>'
                + '<button type="button" data-mps-act="apply" class="concept-add-row-btn" style="margin:0; height:31px; padding:0 18px; font-size:12.5px;">' + _t('적용', 'Apply') + '</button>'
                + '</div></div>';
            document.body.appendChild(ov);
            if (window._makeDraggable) { try { window._makeDraggable('mps-ask-box', 'mps-ask-drag'); } catch (er) { /* 모양만 */ } }
            if (window._bindClickToFront) window._bindClickToFront('mps-ask-overlay');
            if (window.bringModalToFront) { try { window.bringModalToFront('mps-ask-overlay'); } catch (er) { /* 모양만 */ } }
            // 닫힘(display:none)을 먼저 알려야 최소화했다 편 창의 하단 칩이 같이 사라진다(js/19 감시) — 바로 지우면 칩만 남았다
            var done = function () { ov.style.display = 'none'; setTimeout(function () { ov.remove(); }, 0); resolve(); };
            ov.addEventListener('click', function (ev) {
                var b = ev.target.closest('[data-mps-act]');
                if (!b) return;
                if (b.getAttribute('data-mps-act') === 'cancel') { done(); return; }
                var picks = [];
                ov.querySelectorAll('select[data-mps-mi]').forEach(function (s) { if (s.value === 'fill') picks.push(Number(s.getAttribute('data-mps-mi'))); });
                done();
                if (picks.length) writeMaterials(type, cat, vals, picks);
            });
        });
    };

    var writeMaterials = function (type, cat, vals, picks) {
        if (window._syncMaterialsFromDom) { try { window._syncMaterialsFromDom(); } catch (e) { /* 저장된 값으로 */ } }
        var ms = models();
        var changed = [];
        picks.forEach(function (i) {
            var m = ms[i];
            if (!m) return;
            m.materials = Array.isArray(m.materials) ? m.materials : [];
            var r = matRowOf(m.materials, type);
            if (r && isMulti(type)) r = matRowsOf(m.materials, type).filter(function (x) { return !queryOf(x); })[0] || null;   // 빈 줄 먼저, 없으면 한 줄 더
            if (!r) { r = { category: cat, ktkPn: '', description: '', cost: '', useForAnalysis: cat === 'PANEL' }; m.materials.push(r); }
            r.ktkPn = vals.ktkPn;
            r.description = vals.description;
            changed.push(i);
        });
        if (!changed.length) return;
        if (window._recomputeProjectMaterialsUnion) window._recomputeProjectMaterialsUnion();
        if (document.getElementById('sum-materials-models-container') && window.renderMaterialModelsContainer) window.renderMaterialModelsContainer();
        dirty();
        if (window.showToast) window.showToast('📋 ' + _t('개요 주요자재에 반영: ', 'Updated Summary materials: ')
            + changed.map(function (i) { return modelLabel(ms[i], i); }).join(', '), 'success');
        // 주요자재가 바뀌면 Customer SPEC 기본 정보도 따라간다(js/90, 칸을 고칠 때와 같은 길)
        if (window.matToSpecApply && window.MAT_TO_SPEC_SOURCES && window.MAT_TO_SPEC_SOURCES[cat]) {
            changed.forEach(function (i) { try { window.matToSpecApply(i, cat); } catch (e) { /* 채우기 실패가 반영을 되돌리진 않는다 */ } });
        }
    };

    // 열 머리의 `📋 개요에` — 비교표에 있지만 어느 모델 주요자재에도 없는 부품
    var decorateHeaders = async function (type) {
        var lib = await loadLib(type);
        var ids = materialIds(type, lib);
        var sel;
        if (isPanel(type)) sel = document.querySelectorAll('#pc-thead [data-pc-remove]');
        else sel = document.querySelectorAll('#ep-' + type + '-thead [data-ep-remove]');
        sel.forEach(function (btn) {
            var key = isPanel(type) ? btn.getAttribute('data-pc-remove') : String(btn.getAttribute('data-ep-remove') || '').slice(type.length + 1);
            if (!key || ids[idOf(type, lib, key)]) return;
            var wrap = btn.parentElement;
            if (!wrap || wrap.querySelector('[data-mps-ask]')) return;
            var b = document.createElement('button');
            b.type = 'button';
            b.setAttribute('data-mps-ask', type + '|' + key);
            b.title = _t('어느 모델 주요자재에도 없는 부품 — 개요 주요자재에 넣을지 정하기', 'Not in any model\'s materials — choose whether to add it to Summary');
            b.textContent = '📋 ' + _t('개요에', 'To Summary');
            b.style.cssText = 'background:#fff; border:1px solid #cfd8e3; border-radius:3px; color:var(--ui-accent, #00707d); font-size:10px; cursor:pointer; padding:0 4px; line-height:1.6;';
            wrap.appendChild(b);
        });
    };
    document.addEventListener('click', function (ev) {
        var b = ev.target && ev.target.closest && ev.target.closest('[data-mps-ask]');
        if (!b) return;
        var v = b.getAttribute('data-mps-ask');
        var at = v.indexOf('|');
        window._mpsAskForKey(v.slice(0, at), v.slice(at + 1));
    });

    // ── 감싸기: 그리기 전에 자동 등록, 그린 뒤 새로 들어온 부품 묻기 + 머리 단추 ──
    var afterRender = async function (type, before) {
        var c = compareOf(type);
        var now = (c.selectedModels || []).slice();
        var prev = _snap.get(c);
        _snap.set(c, now);
        try { await decorateHeaders(type); } catch (e) { /* 단추만 */ }
        if (!prev) return;                                  // 프로젝트를 연 뒤 처음 그림 — 기준만 잡는다
        var fresh = now.filter(function (k) { return prev.indexOf(k) === -1 && before.indexOf(k) === -1 && !_noAsk[type + '|' + k]; });
        if (!fresh.length) return;
        var lib = await loadLib(type);
        var ids = materialIds(type, lib);
        fresh.forEach(function (k) { if (!ids[idOf(type, lib, k)]) window._mpsAskForKey(type, k); });
    };
    var wrap = function (name, typeOfArgs) {
        var orig = window[name];
        if (typeof orig !== 'function' || orig._mpsWrapped) return;
        var w = async function () {
            var args = arguments;
            var type = typeOfArgs(args);
            if (off() || !type) return orig.apply(this, args);
            var c = compareOf(type);
            if (!_snap.has(c)) _snap.set(c, null);
            // 사람이 넣은 것과 자동으로 넣은 것을 가르려고, 자동 등록 직전 목록을 기억
            var beforeSeed = (c.selectedModels || []).slice();
            try { await window._mpsSeed(type); } catch (e) { /* 자동 등록 실패해도 표는 그린다 */ }
            var seeded = (c.selectedModels || []).filter(function (k) { return beforeSeed.indexOf(k) === -1; });
            var r = await orig.apply(this, args);
            try { await afterRender(type, seeded); } catch (e) { /* 표시만 */ }
            return r;
        };
        w._mpsWrapped = true;
        window[name] = w;
    };
    wrap('renderElecCompareTab', function (a) { return a[0]; });
    wrap('renderPanelCompareTab', function () { return 'panel'; });

    // ── 주요자재 칸을 고치면 그 구분 비교표에 바로 등록(PARTS 탭을 안 열어도) ──
    var _pend = {}, _timer = null;
    document.addEventListener('change', function (ev) {
        if (off()) return;
        var t = ev.target;
        if (!t || !t.closest || !t.closest('#sum-materials-models-container')) return;
        var f = t.getAttribute('data-field');
        if (f !== 'ktkPn' && f !== 'description' && f !== 'category') return;
        var tr = t.closest('tr');
        if (!tr) return;
        var ci = tr.querySelector('input[data-field="category"]');
        var cat = ci ? ci.value : (tr.cells[0] ? tr.cells[0].textContent : '');
        var type = typeOfCat(cat);
        if (!type) return;
        _pend[type] = true;
        clearTimeout(_timer);
        _timer = setTimeout(async function () {
            var types = Object.keys(_pend); _pend = {};
            for (var k = 0; k < types.length; k++) {
                var ty = types[k];
                var res = await window._mpsSeed(ty);
                // 지금 그 비교표를 보고 있으면 다시 그린다
                if (res.added.length && window._elecView === ty) {
                    if (isPanel(ty)) { if (window.renderPanelCompareTab) window.renderPanelCompareTab(); }
                    else if (window.renderElecCompareTab) window.renderElecCompareTab(ty);
                }
            }
        }, 700);
    }, true);
})();
