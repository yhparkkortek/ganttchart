// 🧭 처음 쓰는 화면 — "비슷한 것을 가져와 고쳐 쓰기" 공용 엔진 (2026-12-07)
//
//  [2026-12-04] Document 페이지(js/67)에 있던 '처음 쓰는 문서' 띠를 공용으로 뺐다
//  (사용자 요청 "처음 작성하는 사용자에게 꼭 필요 — 다른 페이지에도", 검토 docs/start-from-similar-review.md).
//  화면 모양(노란 띠·알약 버튼·고르기 창)은 Document 것 **그대로** — 새 UI 를 만들지 않는다.
//
//  구조: 페이지 하나 = 어댑터 하나(`window.START_SIMILAR[id]`). 어댑터가 맡는 것은 넷뿐 —
//    here()        지금 보고 있는 칸 { key, unit, round, rev }
//    hereCount()   지금 칸에 **사람이 적은** 양 — 0 이면 띠를 띄운다(⚠️ 그리기만 해도 생기는 틀·앱 자동값은 세지 말 것)
//    candidates(tabData, isOther)  가져올 후보 [{ key, unit, round, rev, data, n }] — n>0 만
//    apply(cand, mode)  'fill'(빈 칸만, 기본) | 'replace'(통째) → 바뀐 칸 수 (다시 그리기까지 어댑터가)
//  선택: label · other(다른 프로젝트 허용) · mount()(띠 자리) · rerender() · dismissed()/dismiss() ·
//        fileImport() · extraHtml(btnStyle) · noBanner() · labelOf(x) · hereLabel() · pickText · bannerText · isOpen()
//
//  ⚠️ 다른 프로젝트 파일은 **읽기만** 한다 — 엔진에 쓰기 길이 없다(열어 둔 앱이 옛 값으로 되돌린다, 2026-10-29).
//  ⚠️ AI 0회. 유사 프로젝트는 색인 항목 점수만(`DOC_SIMILAR_SCORE`, 데이터) — 파일은 사람이 고를 때 한 번 읽는다.
(function () {
    'use strict';
    var _t = function (ko, en) { return (window._currentLang === 'en') ? en : ko; };
    var _esc = function (s) { return window.escapeHtml ? window.escapeHtml(String(s == null ? '' : s)) : String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
    var _toast = function (m, k) { if (window.showToast) window.showToast(m, k || 'info'); };

    window.START_SIMILAR = window.START_SIMILAR || {};
    window.START_SIMILAR_POLICY = window.START_SIMILAR_POLICY || { bannerMax: 2 };

    // ── 유사 프로젝트 점수 (js/67 에서 옮김 — 이름은 그대로 둔다) ───────────────────────
    //    같은 고객사·같은 프로젝트 이름·같은 인치·같은 팀. 가중치는 데이터.
    window.DOC_SIMILAR_SCORE = window.DOC_SIMILAR_SCORE || { customer: 3, project: 2, inch: 2, team: 1, min: 3 };
    var _simNorm = function (s) { return String(s || '').replace(/\s+/g, '').toUpperCase(); };
    var _simInch = function (s) { var m = String(s || '').match(/(\d{2}(?:\.\d)?)/); return m ? String(parseFloat(m[1])) : ''; };
    window._docSimilarScore = function (entry, meta) {
        var W = window.DOC_SIMILAR_SCORE, sc = 0;
        meta = meta || window.projectMeta || {};
        var cs = String(meta.고객사 || '').split('>').map(_simNorm);
        var es = String((entry && entry.customer) || '').split('>').map(_simNorm);
        if (cs[0] && es[0] && cs[0] === es[0]) sc += W.customer;
        if (cs[1] && es[1] && cs[1] === es[1]) sc += W.project;
        var ci = _simInch(meta.인치), ei = _simInch(entry && entry.inch);
        if (ci && ei && ci === ei) sc += W.inch;
        var ct = _simNorm(meta.팀 || meta.개발팀), et = _simNorm(entry && entry.team);
        if (ct && et && ct === et) sc += W.team;
        return sc;
    };

    var A = function (id) { return window.START_SIMILAR[id] || null; };
    var _projOpen = function () { var m = window.projectMeta || {}; return !!(m.고객사 || m.모델명); };
    var S = { id: null, src: 'here', projects: null, loading: false, err: '', projId: '', file: null, list: [], bannerLoad: false, bannerList: {}, fold: {} };

    // ── 끄기(처음부터 쓰기) — 어댑터가 따로 안 들고 있으면 tabData 에 칸마다 적는다(프로젝트와 같이 저장) ──
    var _dismissKey = function (id, h) { return id + '|' + (h.key || '') + '|' + (h.round || '') + '|' + (h.rev || ''); };
    var _isDismissed = function (id, a) {
        if (typeof a.dismissed === 'function') return !!a.dismissed();
        var td = window.tabData || {};
        return !!(td.startSimilarDismissed && td.startSimilarDismissed[_dismissKey(id, a.here())]);
    };

    var _labelOf = function (a, x) {
        if (a && typeof a.labelOf === 'function') return a.labelOf(x);
        var parts = [];
        if (x.unit) parts.push('🏷 ' + x.unit);
        if (x.round) parts.push('📦 ' + x.round);
        if (x.rev) parts.push(x.rev);
        return parts.join(' · ') || _t('(모델 구분 없음)', '(no model)');
    };
    window._ssLabelOf = function (id, x) { return _labelOf(A(id), x); };

    // ── 후보 순서 — 같은 칸의 바로 앞 리비전 → 같은 회차의 다른 모델(같은 리비전 번호 먼저) → 다른 회차 ──
    var _rn = function (r) { var m = String(r || '').match(/^R(\d+)$/); return m ? parseInt(m[1], 10) : 0; };
    window._ssRank = function (list, here) {
        var curN = _rn(here.rev);
        var rank = function (x) {
            if (x.key === here.key) { var n = _rn(x.rev); return n < curN ? 1000 - (curN - n) : 800 + n; }
            var sameRound = (x.round || '') === (here.round || '');
            return sameRound ? 500 + (x.rev === here.rev ? 50 : 0) + _rn(x.rev) : 200 + _rn(x.rev);
        };
        return list.slice().sort(function (a, b) { return rank(b) - rank(a); });
    };
    /** 이 프로젝트 안의 후보(지금 칸은 뺀다), 순서대로 */
    window._ssHereCandidates = function (id) {
        var a = A(id); if (!a) return [];
        var h = a.here();
        var all = (a.candidates(window.tabData || {}, false) || []).filter(function (x) {
            return x && x.n > 0 && !(x.key === h.key && (x.rev || '') === (h.rev || '') && (x.round || '') === (h.round || ''));
        });
        return window._ssRank(all, h);
    };

    // ── 띠 ──────────────────────────────────────────────────────────────
    /** 띄울 때인가 — 어댑터가 막지 않았고, 끄지 않았고, 지금 칸이 비어 있고, 내밀 게 있을 때 */
    window._ssShouldShow = function (id) {
        var a = A(id); if (!a) return false;
        if (typeof a.noBanner === 'function' && a.noBanner()) return false;
        if (typeof a.isOpen === 'function' ? !a.isOpen() : false) return false;
        // 📂 접는 띠(foldable — 2026-12-09 Document): 비어 있지 않거나 끈 뒤에도 **접힌 한 줄**로 남는다 → 판정은 _ssIsOpen
        if (!a.foldable) {
            if (_isDismissed(id, a)) return false;
            if (a.hereCount() > 0) return false;
        }
        var extra = typeof a.extraHtml === 'function' ? a.extraHtml('') : '';
        return !!(a.other || extra || window._ssHereCandidates(id).length);
    };
    // 📂 [2026-12-09 사용자 요청 "필요한 경우만 보여 주게 — 자동 접기·펴기, 사람이 펼쳐 볼 수도"] 접는 띠(adapter.foldable):
    //    자동 = 지금 칸이 비어 있고 '처음부터 쓰기' 를 안 눌렀으면 펼침, 아니면 접힌 한 줄. 사람이 ▸/▴ 를 누르면 그 칸(문서·회차·리비전)
    //    동안은 그 상태를 지킨다(메모리만 — 새로고침하면 다시 자동). 가져오기·처음부터 쓰기 뒤엔 다시 자동.
    var _foldKey = function (id, a) { return _dismissKey(id, a.here()); };
    window._ssAutoOpen = function (id) { var a = A(id); return !!a && !_isDismissed(id, a) && !(a.hereCount() > 0); };
    window._ssIsOpen = function (id) {
        var a = A(id); if (!a) return false;
        if (!a.foldable) return true;
        var m = S.fold[_foldKey(id, a)];
        return typeof m === 'boolean' ? m : window._ssAutoOpen(id);
    };
    window._ssToggle = function (id) {
        var a = A(id); if (!a) return;
        S.fold[_foldKey(id, a)] = !window._ssIsOpen(id);
        _refresh(id);
    };
    var _foldReset = function (id) { var a = A(id); if (a) delete S.fold[_foldKey(id, a)]; };
    window._ssBannerHtml = function (id) {
        var a = A(id);
        if (!a || !window._ssShouldShow(id)) return '';
        if (a.foldable && !window._ssIsOpen(id)) {
            var nC = window._ssHereCandidates(id).length;
            return '<div id="ss-banner-' + _esc(id) + '" class="ss-banner ss-banner-fold doc-noprint" data-ss="' + _esc(id) + '" onclick="window._ssToggle(\'' + _esc(id) + '\')"'
                 + ' title="' + _esc(_t('눌러서 펼치기 — 비슷한 문서를 가져와 고쳐 쓸 수 있습니다', 'Click to expand')) + '"'
                 + ' style="margin:0 0 8px; padding:3px 12px; border:1px dashed #e6cf8f; border-radius:6px; font-size:11.5px; color:#8a7330; cursor:pointer; background:#fffdf5;">'
                 + '▸ 📝 ' + _esc(a.foldText || _t('비슷한 것 가져오기', 'Start from a similar one')) + (nC ? ' · ' + _esc(_t('후보 ' + nC + '개', nC + ' candidate(s)')) : '') + '</div>';
        }
        var list = window._ssHereCandidates(id).slice(0, window.START_SIMILAR_POLICY.bannerMax || 2);
        S.bannerList[id] = list;
        if (a.other && _projOpen() && !S.projects && !S.loading && !S.bannerLoad && window._loadProjectIndexForModal) {
            S.bannerLoad = true;
            window._ssLoadProjects().then(function () { _refresh(); });
        }
        var sim = a.other ? (S.projects || []).filter(function (p) { return p._sim >= window.DOC_SIMILAR_SCORE.min; })[0] : null;
        var btn = 'height:24px; padding:0 10px; border-radius:12px; font-size:11.5px; font-weight:bold; cursor:pointer; font-family:inherit;'
                + ' background:#fff; color:var(--ui-accent, #00707d); border:1px solid var(--ui-accent, #00707d); margin:2px 4px 2px 0;';
        var text = a.bannerText || _t('처음 쓰는 화면입니다 — 비슷한 것을 가져와 바뀐 곳만 고치세요.', 'Empty — start from a similar one and edit what changed.');
        var h = '<div id="ss-banner-' + _esc(id) + '" class="ss-banner doc-noprint" data-ss="' + _esc(id) + '" style="margin:0 0 12px; padding:8px 12px; background:#fff8e1; border:1px solid #f1d58a;'
              + ' border-radius:6px; font-size:12px; color:#5c4a12;">'
              + '<div style="margin-bottom:4px; display:flex; align-items:center; gap:8px;"><span style="flex:1;">📝 ' + _esc(text) + '</span>'
              + (a.foldable ? '<a href="#" onclick="window._ssToggle(\'' + _esc(id) + '\');return false;" style="color:#8a7330; font-size:11.5px; white-space:nowrap;">▴ ' + _esc(_t('접기', 'Collapse')) + '</a>' : '')
              + '</div>';
        if (typeof a.extraHtml === 'function') h += a.extraHtml(btn);
        list.forEach(function (x, i) {
            h += '<button onclick="window._ssFrom(\'' + _esc(id) + '\',' + i + ')" style="' + btn + '">📋 ' + _esc(_labelOf(a, x)) + _esc(_t(' 에서 가져오기', '')) + '</button>';
        });
        if (sim) {
            var nm = [sim.customer, sim.model].filter(Boolean).join(' · ') || sim.file_name;
            h += '<button onclick="window._ssOther(\'' + _esc(id) + '\',\'' + _esc(sim.drive_file_id) + '\')" title="' + _esc(_t('고객사·프로젝트·인치·팀이 비슷한 프로젝트 — 그 프로젝트의 목록을 엽니다', 'Similar project')) + '" style="' + btn + '">★ '
               + _esc(_t('유사 프로젝트: ', 'Similar: ') + nm) + '</button>';
        }
        h += '<button onclick="window._ssOpen(\'' + _esc(id) + '\')" style="' + btn + '">📂 ' + _esc(a.pickText || _t('다른 곳에서 고르기…', 'Pick another…')) + '</button>'
           + '<a href="#" onclick="window._ssDismiss(\'' + _esc(id) + '\');return false;" style="margin-left:6px; color:#888; font-size:11.5px;">' + _esc(_t('처음부터 쓰기', 'Start blank')) + '</a>'
           + '</div>';
        return h;
    };
    /** 띠 자리가 정해진 페이지(어댑터 mount()) — 띠를 넣거나 지운다 */
    window._ssMount = function (id) {
        var a = A(id); if (!a || typeof a.mount !== 'function') return;
        var old = document.getElementById('ss-banner-' + id);
        var html = '';
        try { html = window._ssBannerHtml(id); } catch (e) { console.warn('[start-similar ' + id + ']', e); }
        var spot = null;
        try { spot = a.mount(); } catch (e) { spot = null; }
        if (!html || !spot) { if (old) old.remove(); return; }
        var tmp = document.createElement('div'); tmp.innerHTML = html;
        var el = tmp.firstChild;
        if (old) { old.replaceWith(el); return; }
        if (spot.mode === 'inside') { spot.el.innerHTML = ''; spot.el.appendChild(el); }
        else spot.el.parentNode.insertBefore(el, spot.el);
    };
    var _refresh = function (id) {
        Object.keys(window.START_SIMILAR).forEach(function (k) {
            if (id && k !== id) return;
            var a = A(k);
            if (typeof a.mount === 'function') window._ssMount(k);
            else if (document.getElementById('ss-banner-' + k) && typeof a.rerender === 'function') { try { a.rerender(); } catch (e) { /* 〃 */ } }
        });
    };
    window._ssRefresh = _refresh;

    window._ssFrom = function (id, i) {
        var a = A(id), x = (S.bannerList[id] || [])[i]; if (!a || !x) return;
        var n = a.apply(x, 'fill');
        _foldReset(id);
        _refresh(id);
        _toast('📋 ' + _t('[' + _labelOf(a, x) + '] 에서 ' + n + '칸을 가져왔습니다 — 바뀐 곳만 고치세요.', 'Imported ' + n + ' field(s).'), n ? 'success' : 'info');
    };
    window._ssOther = function (id, fileId) {
        window._ssOpen(id);
        S.src = 'other';
        window._ssPickProject(fileId);
    };
    window._ssDismiss = function (id) {
        var a = A(id); if (!a) return;
        if (typeof a.dismiss === 'function') a.dismiss();
        else {
            window.tabData = window.tabData || {};
            var td = window.tabData;
            td.startSimilarDismissed = td.startSimilarDismissed || {};
            td.startSimilarDismissed[_dismissKey(id, a.here())] = 1;
            if (window._markNonGanttDirty) { try { window._markNonGanttDirty(); } catch (e) { /* 〃 */ } }
        }
        _foldReset(id);
        _refresh(id);
    };

    // ── 고르기 창 ───────────────────────────────────────────────────────
    window._ssOpen = function (id) {
        var a = A(id); if (!a) return;
        if (S.id !== id) { S.src = 'here'; S.projId = ''; S.file = null; S.f = { q: '', sim: false }; }
        S.id = id; S.err = '';
        if (!a.other) S.src = 'here';
        var ov = document.getElementById('doccopy-overlay');
        if (!ov) {
            ov = document.createElement('div');
            ov.id = 'doccopy-overlay';
            ov.style.cssText = 'display:flex; position:fixed; inset:0; z-index:9500; pointer-events:none; background:none;';
            ov.innerHTML = '<div id="doccopy-box" style="pointer-events:all; position:fixed; left:50%; top:9%;'
                + ' transform:translateX(-50%); width:min(720px,94vw); max-height:80vh; display:flex; flex-direction:column;'
                + ' background:#fff; border:1px solid #ced4da; border-radius:10px; box-shadow:0 8px 28px rgba(0,0,0,.18); overflow:hidden;">'
                + '<div id="doccopy-head" style="flex-shrink:0; display:flex; align-items:center; justify-content:space-between;'
                + ' padding:13px 18px; font-weight:bold; font-size:13px; cursor:grab;"><span id="doccopy-title"></span>'
                + '<button onclick="window._ssClose()" title="' + _esc(_t('닫기', 'Close')) + '" style="background:var(--modal-icon-bg); border:1px solid var(--modal-icon-border);'
                + ' color:var(--modal-icon-text); border-radius:6px; font-size:16px; cursor:pointer; width:28px; height:28px;">✕</button></div>'
                + '<div id="doccopy-body" style="flex:1; min-height:0; overflow-y:auto; padding:12px 18px;"></div></div>';
            document.body.appendChild(ov);
            if (window._makeDraggable) { try { window._makeDraggable('doccopy-box', 'doccopy-head'); } catch (e) { /* 〃 */ } }
            if (window._bindClickToFront) { try { window._bindClickToFront('doccopy-overlay'); } catch (e) { /* 〃 */ } }
        }
        ov.style.display = 'flex';
        if (window.bringModalToFront) { try { window.bringModalToFront('doccopy-overlay'); } catch (e) { /* 〃 */ } }
        document.getElementById('doccopy-title').textContent = '📂 ' + _t('불러오기 — ', 'Import — ') + (a.label || id);
        _render();
    };
    window._ssClose = function () {
        var ov = document.getElementById('doccopy-overlay'); if (ov) ov.style.display = 'none';
    };
    window._ssFile = function () {
        var a = A(S.id);
        window._ssClose();
        if (a && typeof a.fileImport === 'function') a.fileImport();
    };
    window._ssSource = function (src) {
        S.src = src;
        if (src === 'other' && !S.projects) window._ssLoadProjects();
        _render();
    };
    window._ssLoadProjects = async function () {
        S.loading = true; S.err = ''; _render();
        try {
            var list = window._loadProjectIndexForModal ? await window._loadProjectIndexForModal() : [];
            var cur = window.currentDriveFileId || '';
            S.projects = (list || []).filter(function (p) { return p && p.drive_file_id && p.drive_file_id !== cur; })
                .map(function (p) { p._sim = window._docSimilarScore(p); return p; })
                .sort(function (a, b) { return (b._sim - a._sim) || String(b.updated_at || '').localeCompare(String(a.updated_at || '')); });
            if (!S.projects.length) S.err = _t('다른 프로젝트 목록을 읽지 못했습니다(저장소 연결을 확인해 주세요).', 'Could not read the project list.');
        } catch (e) { S.err = String(e && e.message || e); S.projects = []; }
        S.loading = false; _render();
    };
    // 다른 프로젝트 파일 읽기 — **읽기만**. 파싱한 tabData 를 어댑터 candidates(…, true) 에 넘긴다.
    window._ssPickProject = async function (fileId) {
        S.projId = fileId; S.file = null; S.err = '';
        if (!fileId) { _render(); return; }
        S.loading = true; _render();
        try {
            var res = await gapi.client.drive.files.get({ fileId: fileId, alt: 'media', supportsAllDrives: true });
            var d = res && (res.result || (typeof res.body === 'string' ? JSON.parse(res.body) : null));
            S.file = (d && d.tabData) || {};
        } catch (e) { S.err = _t('그 프로젝트 파일을 읽지 못했습니다: ', 'Could not read that project: ') + (e && (e.message || (e.result && e.result.error && e.result.error.message)) || e); }
        S.loading = false; _render();
    };

    // ── 다른 프로젝트 고르기 — 찾기·필터 ─────────────────────────────────────
    //    거를 칸은 데이터(색인 항목에서 값 꺼내기). 선택지는 **거르기 전** 전체 목록으로 만든다.
    window.START_SIMILAR_FILTERS = window.START_SIMILAR_FILTERS || [
        { key: 'cust', ko: '고객사', en: 'Customer', get: function (p) { return [String(p.customer || '').split('>')[0].trim()]; } },
        { key: 'inch', ko: '인치',   en: 'Inch',     get: function (p) { var v = _simInch(p.inch); return [v ? v + '"' : '']; } },
        { key: 'team', ko: '팀',     en: 'Team',     get: function (p) { return [String(p.team || '').trim()]; } },
        { key: 'unit', ko: '제품군', en: 'Family',   get: function (p) { return Array.isArray(p.units) ? p.units.map(function (u) { return String(u || '').trim(); }) : []; } }
    ];
    S.f = { q: '', sim: false };
    var _pText = function (p) {
        return [p.customer, p.model, p.file_name, p.inch, p.team, p.assignee].concat(Array.isArray(p.units) ? p.units : [], Array.isArray(p.members) ? p.members : [],
            Array.isArray(p.keywords) ? p.keywords : []).filter(Boolean).join(' \u0001 ');
    };
    var _pPass = function (p, skip) {
        var F = window.START_SIMILAR_FILTERS;
        for (var k = 0; k < F.length; k++) {
            var f = F[k]; if (f.key === skip) continue;
            var want = S.f[f.key]; if (!want) continue;
            if (f.get(p).indexOf(want) < 0) return false;
        }
        if (S.f.sim && !(p._sim >= window.DOC_SIMILAR_SCORE.min)) return false;
        if (S.f.q && window._searchTokens && window._searchMatchAll) {
            if (!window._searchMatchAll(_pText(p), window._searchTokens(S.f.q))) return false;
        } else if (S.f.q && _pText(p).toLowerCase().indexOf(S.f.q.toLowerCase()) < 0) return false;
        return true;
    };
    var _filterBarHtml = function () {
        var all = S.projects || [];
        var selSt = window._uiSelectStyle ? function (on) { return window._uiSelectStyle(on); } : function () { return 'height:22px; font-size:11px;'; };
        var inSt = window._uiInputStyle ? window._uiInputStyle() : 'height:22px; font-size:11px;';
        var h = '<div class="ss-filter-bar" style="display:flex; align-items:center; gap:4px; flex-wrap:wrap; margin-bottom:6px;">'
              + '<input id="ss-f-q" type="search" placeholder="' + _esc(_t('🔍 모델·멤버·키워드…', '🔍 Search')) + '" value="' + _esc(S.f.q) + '"'
              + ' oninput="window._ssFilter(\'q\', this.value)" style="' + inSt + ' width:220px;">';
        window.START_SIMILAR_FILTERS.forEach(function (f) {
            var cnt = {};
            all.forEach(function (p) { f.get(p).forEach(function (v) { if (v) cnt[v] = (cnt[v] || 0) + 1; }); });
            var keys = Object.keys(cnt).sort(function (a, b) {
                var na = parseFloat(a), nb = parseFloat(b);
                if (!isNaN(na) && !isNaN(nb)) return na - nb;
                return a.localeCompare(b);
            });
            if (!keys.length) return;
            var cur = S.f[f.key] || '';
            h += '<select data-ss-f="' + f.key + '" onchange="window._ssFilter(\'' + f.key + '\', this.value)" style="' + selSt(!!cur) + ' max-width:150px;">'
               + '<option value="">' + _esc(_t(f.ko + ' 전체', 'All ' + f.en)) + '</option>';
            keys.forEach(function (v) { h += '<option value="' + _esc(v) + '"' + (v === cur ? ' selected' : '') + '>' + _esc(v + ' (' + cnt[v] + ')') + '</option>'; });
            h += '</select>';
        });
        var pill = window._uiPillStyle ? window._uiPillStyle(S.f.sim) : '';
        h += '<button type="button" onclick="window._ssFilter(\'sim\', ' + (!S.f.sim) + ')" title="' + _esc(_t('고객사·프로젝트·인치·팀이 비슷한 프로젝트만', 'Similar projects only')) + '" style="' + pill + '">★ ' + _esc(_t('유사만', 'Similar')) + '</button>';
        var any = S.f.q || S.f.sim || window.START_SIMILAR_FILTERS.some(function (f) { return S.f[f.key]; });
        if (any) h += '<button type="button" onclick="window._ssFilterReset()" title="' + _esc(_t('필터 해제', 'Clear filters')) + '" style="' + (window._uiBtnStyle ? window._uiBtnStyle('danger', true) : '') + '">↺</button>';
        h += '<span id="ss-f-count" style="font-size:11px; color:#888; margin-left:4px;"></span></div>';
        return h;
    };
    var _renderPlist = function () {
        var box = document.getElementById('ss-plist'); if (!box) return;
        var all = S.projects || [];
        if (!S.projects) { box.innerHTML = '<div style="padding:16px 10px; text-align:center; color:#999; font-size:12.5px;">⏳ ' + _esc(_t('목록 읽는 중…', 'Loading…')) + '</div>'; return; }
        var list = all.filter(function (p) { return _pPass(p); });
        var cnt = document.getElementById('ss-f-count'); if (cnt) cnt.textContent = list.length + ' / ' + all.length;
        if (!list.length) { box.innerHTML = '<div style="padding:16px 10px; text-align:center; color:#999; font-size:12.5px;">' + _esc(_t('조건에 맞는 프로젝트가 없습니다.', 'No matching project.')) + '</div>'; return; }
        var td = 'padding:4px 8px; border-bottom:1px solid var(--ui-cell-line, #dee2e6);';
        var h = '<table class="ss-plist-tbl ui-hover-rows" style="border-collapse:collapse; width:100%; font-size:12px;"><tbody>';
        list.forEach(function (p) {
            var on = p.drive_file_id === S.projId;
            var nm = [p.customer, p.model].filter(Boolean).join(' · ') || p.file_name;
            var inch = _simInch(p.inch);
            h += '<tr data-ss-pid="' + _esc(p.drive_file_id) + '" onclick="window._ssPickProject(this.getAttribute(\'data-ss-pid\'))" style="cursor:pointer;' + (on ? ' background:#fff3cd;' : '') + '">'
               + '<td style="' + td + ' width:16px; color:#e8a400;">' + (p._sim >= window.DOC_SIMILAR_SCORE.min ? '★' : '') + '</td>'
               + '<td style="' + td + '">' + _esc(nm) + '</td>'
               + '<td style="' + td + ' width:48px; text-align:center; color:#555;">' + _esc(inch ? inch + '"' : '') + '</td>'
               + '<td style="' + td + ' width:80px; text-align:center; color:#555;">' + _esc(p.team || '') + '</td>'
               + '<td style="' + td + ' width:70px; text-align:center; color:#888;">' + _esc(p.assignee || '') + '</td></tr>';
        });
        box.innerHTML = h + '</tbody></table>';
    };
    window._ssFilter = function (k, v) {
        S.f[k] = (k === 'sim') ? !!v : String(v || '');
        if (k === 'q') { _renderPlist(); return; }
        _render();
    };
    window._ssFilterReset = function () { S.f = { q: '', sim: false }; _render(); };
    var _render = function () {
        var body = document.getElementById('doccopy-body'); if (!body) return;
        var a = A(S.id); if (!a) return;
        var hereLbl = typeof a.hereLabel === 'function' ? a.hereLabel() : _labelOf(a, a.here());
        var pill = function (on) {
            return 'height:28px; padding:0 12px; border-radius:14px; font-size:12px; font-weight:bold; cursor:pointer; font-family:inherit;'
                + (on ? ' background:var(--ui-accent, #00707d); color:#fff; border:1px solid var(--ui-accent, #00707d);'
                      : ' background:#fff; color:#555; border:1px solid var(--ui-cell-line, #dee2e6);');
        };
        var h = '<div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap; margin-bottom:10px;">'
            + '<button onclick="window._ssSource(\'here\')" style="' + pill(S.src === 'here') + '">' + _esc(_t('이 프로젝트', 'This project')) + '</button>'
            + (a.other ? '<button onclick="window._ssSource(\'other\')" style="' + pill(S.src === 'other') + '">' + _esc(_t('다른 프로젝트', 'Other project')) + '</button>' : '')
            + '<span style="flex:1;"></span>'
            + (typeof a.fileImport === 'function' ? '<button onclick="window._ssFile()" style="' + pill(false) + '">📄 ' + _esc(_t('파일에서', 'From file')) + '</button>' : '')
            + '</div>'
            + '<div style="font-size:12px; color:#555; margin-bottom:8px;">' + _esc(_t('담을 곳: 지금 보고 있는 곳 — ', 'Into: what you are viewing — ')) + '<b>' + _esc(hereLbl) + '</b></div>';
        var list = [];
        if (S.src === 'here') {
            list = window._ssHereCandidates(S.id);
        } else {
            // 🔎 [2026-12-08 사용자 요청 "유사 문서를 찾으려면 인치·고객 등 필터 검색"] 드롭다운 하나 → 찾기칸 + 고객사·인치·팀·제품군 + ★ 유사만
            //    목록은 _ssRenderPlist 가 따로 그린다(찾기칸에 치는 동안 포커스가 안 날아가게)
            h += _filterBarHtml() + '<div id="ss-plist" style="max-height:230px; overflow-y:auto; margin-bottom:10px; border:1px solid var(--ui-cell-line, #dee2e6); border-radius:6px;"></div>';
            if (S.file) list = (a.candidates(S.file, true) || []).filter(function (x) { return x && x.n > 0; });
        }
        S.list = list;
        if (S.err) h += '<div style="color:#b1432f; font-size:12px; margin-bottom:8px;">⚠️ ' + _esc(S.err) + '</div>';
        if (S.loading) h += '<div style="padding:24px 10px; text-align:center; color:#999; font-size:12.5px;">⏳ ' + _esc(_t('읽는 중…', 'Loading…')) + '</div>';
        else if (S.src === 'other' && !S.file) h += '<div style="padding:24px 10px; text-align:center; color:#999; font-size:12.5px;">' + _esc(_t('위에서 프로젝트를 고르세요.', 'Pick a project above.')) + '</div>';
        else if (!list.length) h += '<div style="padding:24px 10px; text-align:center; color:#999; font-size:12.5px;">' + _esc(_t('가져올 ' + (a.label || '') + ' 내용이 없습니다(적힌 내용이 있는 것만 보입니다).', 'Nothing with content.')) + '</div>';
        else {
            h += '<table class="ui-line-tbl" style="border-collapse:collapse; width:100%; font-size:12.5px;"><thead><tr>'
               + '<th style="padding:10px 8px; border:1px solid var(--ui-cell-line, #dee2e6);">' + _esc(_t('출처', 'Source')) + '</th>'
               + '<th style="padding:10px 8px; border:1px solid var(--ui-cell-line, #dee2e6); width:70px;">' + _esc(_t('적힌 칸', 'Filled')) + '</th>'
               + '<th style="padding:10px 8px; border:1px solid var(--ui-cell-line, #dee2e6); width:210px;">' + _esc(_t('가져오기', 'Import')) + '</th></tr></thead><tbody>';
            list.forEach(function (x, i) {
                h += '<tr><td style="padding:6px 8px; border:1px solid var(--ui-cell-line, #dee2e6);">' + _esc(_labelOf(a, x)) + '</td>'
                   + '<td style="padding:6px 8px; border:1px solid var(--ui-cell-line, #dee2e6); text-align:right;">' + x.n + '</td>'
                   + '<td style="padding:6px 8px; border:1px solid var(--ui-cell-line, #dee2e6); text-align:center; white-space:nowrap;">'
                   + '<button onclick="window._ssDo(' + i + ',\'fill\')" title="' + _esc(_t('지금 칸의 빈 곳만 채웁니다 — 적어 둔 값은 그대로', 'Fill empty fields only')) + '" style="' + pill(false) + ' height:22px; padding:0 8px; font-size:11.5px;">' + _esc(_t('빈 칸만 채우기', 'Fill empty')) + '</button> '
                   + '<button onclick="window._ssDo(' + i + ',\'replace\')" title="' + _esc(_t('지금 칸을 이 내용으로 통째로 바꿉니다', 'Replace everything')) + '" style="' + pill(false) + ' height:22px; padding:0 8px; font-size:11.5px; color:#c92a2a;">' + _esc(_t('통째로 바꾸기', 'Replace')) + '</button></td></tr>';
            });
            h += '</tbody></table>';
        }
        body.innerHTML = h;
        if (S.src === 'other') _renderPlist();
    };
    window._ssRenderPicker = _render;
    window._ssDo = function (i, mode) {
        var a = A(S.id), x = S.list[i]; if (!a || !x) return;
        var from = (S.src === 'other' ? _t('다른 프로젝트 ', 'other project ') : '') + _labelOf(a, x);
        if (mode === 'replace' && !confirm(_t('지금 보고 있는 ' + (a.label || '') + ' 을(를) [' + from + '] 내용으로 통째로 바꿉니다.\n지금 적혀 있는 값은 사라집니다. 계속할까요?',
                                              'Replace the current content with [' + from + ']? Current values will be lost.'))) return;
        var id = S.id;
        var n = a.apply(x, mode);
        window._ssClose();
        _foldReset(id);
        _refresh(id);
        _toast('📂 ' + (n ? _t('[' + from + '] 에서 ' + n + '칸을 가져왔습니다.', 'Imported ' + n + ' field(s) from [' + from + '].')
                          : _t('가져올 빈 칸이 없었습니다 — 이미 다 적혀 있습니다.', 'Nothing to fill.')), n ? 'success' : 'info');
    };
    /** 하네스용 — 엔진 상태(읽기만) */
    window._ssState = function () { return S; };
})();


// ═════════════════════════════════════════════════════════════════════════
// 📋 어댑터 ① Customer SPEC (js/43 — 모델별 `briefSpecByUnit`)
//   빈 판정: 행은 표준 서식으로 늘 있다 → 값(modelA·note)으로 센다. ⚠️ 앱이 스스로 쓴 값은 사람 값이 아니다 —
//     ESD 등 기본값(`BS_DEFAULT_VALUES`) · 주요자재 채우기(`briefSpecPanelFill`) · 전력 Total(`briefSpecPowerTotal`) ·
//     EDID 체크섬(`resolutionEdidSpecSum`). 이것들과 글자가 같은 칸은 세지 않고, 가져올 때도 옮기지 않는다
//     (그 모델에서 다시 계산된다 — populateTabData 앞 훅이 기본값·전력을 다시 채운다).
// ═════════════════════════════════════════════════════════════════════════
(function () {
    'use strict';
    var _t = function (ko, en) { return (window._currentLang === 'en') ? en : ko; };
    var _s = function (v) { return String(v == null ? '' : v).trim(); };
    var _empty = function (v) { v = _s(v); return !v || v === '-'; };
    // 줄 이름 = ITEM∥TYPE(js/43 과 같은 규칙 — 묶음의 둘째 줄부터는 TYPE 이 비어 있다). 같은 이름이 또 나오면 몇 번째인지 붙인다.
    var _name = function (r) { return (_s(r.sub) || _s(r.type)).replace(/\s+/g, '').toUpperCase(); };
    var _keysOf = function (rows) {
        var seen = {};
        return (rows || []).map(function (r) { if (!r) return ''; var nm = _name(r); if (!nm) return ''; seen[nm] = (seen[nm] || 0) + 1; return nm + '#' + seen[nm]; });
    };
    var _unit = function () { return window.bsActiveUnit ? (window.bsActiveUnit() || '') : (window.mcActiveUnit || ''); };
    /** 그 프로젝트(td)·그 모델에서 앱이 쓴 값들 */
    var _autoVals = function (td, unit) {
        var set = {};
        var add = function (v) { v = _s(v); if (v) set[v] = 1; };
        var D = window.BS_DEFAULT_VALUES || {};
        Object.keys(D).forEach(function (k) { add(D[k].modelA); add(D[k].note); });
        var pf = (td.briefSpecPanelFill || {})[unit] || {};
        Object.keys(pf).forEach(function (k) { add(pf[k]); });
        add((td.briefSpecPowerTotal || {})[unit]);
        var es = td.resolutionEdidSpecSum || {};
        add(es[unit]); add(es[unit || '_']);
        return set;
    };
    var _count = function (rows, td, unit) {
        if (!Array.isArray(rows)) return 0;
        var auto = _autoVals(td || {}, unit), n = 0;
        rows.forEach(function (r) {
            if (!r) return;
            if (['modelA', 'note'].some(function (f) { var v = _s(r[f]); return v && v !== '-' && !auto[v]; })) n++;
        });
        return n;
    };
    window._ssBsCount = _count;
    var _liveRows = function () {
        var tb = document.getElementById('briefspec-body');
        if (tb && tb.querySelector('input[data-field="type"]') && typeof _readRowsFromTbody === 'function') {
            try { return _readRowsFromTbody('briefspec-body'); } catch (e) { /* 아래로 */ }
        }
        return (window.tabData || {}).briefSpec || [];
    };
    window.START_SIMILAR['brief-spec'] = {
        label: 'Customer SPEC',
        other: true,
        bannerText: _t('이 모델의 Customer SPEC 이 비어 있습니다 — 다른 모델·비슷한 프로젝트에서 가져와 바뀐 곳만 고치세요.',
                       'This model\'s Customer SPEC is empty — start from another model or a similar project.'),
        isOpen: function () { var m = window.projectMeta || {}; return !!(m.고객사 || m.모델명 || window.currentDriveFileId); },
        here: function () { return { key: _unit(), unit: _unit(), round: '', rev: '' }; },
        hereCount: function () { return _count(_liveRows(), window.tabData || {}, _unit()); },
        candidates: function (td, isOther) {
            var out = [], by = td.briefSpecByUnit || {};
            Object.keys(by).forEach(function (u) {
                var rows = (!isOther && u === _unit()) ? _liveRows() : by[u];
                var n = _count(rows, td, u);
                if (n) out.push({ key: u, unit: u, round: '', rev: '', data: rows, n: n, td: td });
            });
            if (!out.length && !Object.keys(by).length && Array.isArray(td.briefSpec)) {   // 모델 구분 전의 옛 파일
                var n0 = _count(td.briefSpec, td, '');
                if (n0) out.push({ key: '', unit: '', round: '', rev: '', data: td.briefSpec, n: n0, td: td });
            }
            return out;
        },
        apply: function (cand, mode) {
            // 화면 → 데이터 먼저(모든 탭 — 다시 그릴 때 사람이 고친 칸이 사라지지 않게), 그다음 지금 모델 배열을 고친다
            try { if (window.collectTabData) window.collectTabData(); } catch (e) { console.warn('[ss bs collect]', e); }
            if (window.bsSyncAlias) { try { window.bsSyncAlias(); } catch (e) { /* 〃 */ } }
            var td = window.tabData = window.tabData || {};
            var srcAuto = _autoVals(cand.td || td, cand.unit);
            var clean = function (v) { v = _s(v); return (v && !srcAuto[v]) ? v : ''; };
            var n = 0;
            if (mode === 'replace') {
                td.briefSpec = (cand.data || []).map(function (r) {
                    var o = { type: _s(r.type), sub: _s(r.sub), modelA: clean(r.modelA), note: clean(r.note), fold: r.fold || '' };
                    if (o.modelA) n++; if (o.note) n++;
                    return o;
                });
            } else {
                var rows = Array.isArray(td.briefSpec) ? td.briefSpec : (td.briefSpec = []);
                var idx = {}, tk = _keysOf(rows), sk = _keysOf(cand.data);
                rows.forEach(function (r, i) { if (r && tk[i]) idx[tk[i]] = r; });
                (cand.data || []).forEach(function (r, i) {
                    if (!r || !sk[i]) return;
                    var vA = clean(r.modelA), vN = clean(r.note);
                    if (!vA && !vN) return;
                    var t = idx[sk[i]];
                    if (!t) { t = { type: _s(r.type) || _s(r.sub), sub: _s(r.type) ? _s(r.sub) : '', modelA: '', note: '', fold: '' }; rows.push(t); idx[sk[i]] = t; }
                    if (vA && _empty(t.modelA)) { t.modelA = vA; n++; }
                    if (vN && _empty(t.note)) { t.note = vN; n++; }
                });
            }
            if (window.bsSyncAlias) { try { window.bsSyncAlias(); } catch (e) { /* 〃 */ } }
            if (n && window._markNonGanttDirty) { try { window._markNonGanttDirty(); } catch (e) { /* 〃 */ } }
            if (window.populateTabData) { try { window.populateTabData(); } catch (e) { console.warn('[ss bs repaint]', e); } }
            return n;
        },
        mount: function () {
            var tb = document.getElementById('briefspec-body');
            var tbl = tb && tb.closest('table');
            return tbl ? { el: tbl, mode: 'before' } : null;
        }
    };
    // 띠를 다시 볼 때: 데이터 → 화면(populateTabData) 뒤 · 표에서 값을 고친 뒤(change)
    document.addEventListener('change', function (e) {
        if (e.target && e.target.closest && e.target.closest('#briefspec-body') && document.getElementById('ss-banner-brief-spec')) window._ssMount('brief-spec');
    }, true);
})();


// ═════════════════════════════════════════════════════════════════════════
// 🖥 어댑터 ② 지원 해상도 (js/69 — 모델별 `resolutionSpecByUnit`, 팝업 맨 위 `#respick-start`)
//   빈 판정: 고른 줄 0개. 다른 프로젝트의 고객 해상도(CUSTOMER RESOLUTION) 줄은 이름을 이 프로젝트 목록에 보탠다
//   (안 보태면 고른 표시가 '카탈로그에 없는 옛 선택' 으로만 남는다).
// ═════════════════════════════════════════════════════════════════════════
(function () {
    'use strict';
    var _t = function (ko, en) { return (window._currentLang === 'en') ? en : ko; };
    var _unit = function () { return window.resActiveUnit ? window.resActiveUnit() : (window.mcActiveUnit || '_'); };
    var _cnt = function (sel) { return Object.keys(sel || {}).filter(function (k) { var r = sel[k]; return r && r.ports && Object.keys(r.ports).length; }).length; };
    window.START_SIMILAR['resolution'] = {
        label: _t('지원 해상도', 'Supported resolutions'),
        other: true,
        bannerText: _t('이 모델은 아직 고른 해상도가 없습니다 — 다른 모델·비슷한 프로젝트에서 가져오거나 🧬 EDID 를 불러오세요.',
                       'No resolution picked for this model — copy from another model / similar project, or load an EDID.'),
        isOpen: function () { var m = window.projectMeta || {}; return !!(m.고객사 || m.모델명 || window.currentDriveFileId); },
        labelOf: function (x) { return (x.unit && x.unit !== '_') ? '🏷 ' + x.unit : _t('(모델 구분 없음)', '(no model)'); },
        here: function () { return { key: _unit(), unit: _unit(), round: '', rev: '' }; },
        hereCount: function () { return _cnt(((window.tabData || {}).resolutionSpecByUnit || {})[_unit()]); },
        candidates: function (td) {
            var by = td.resolutionSpecByUnit || {}, out = [];
            Object.keys(by).forEach(function (u) {
                var n = _cnt(by[u]);
                if (n) out.push({ key: u, unit: u, round: '', rev: '', data: by[u], n: n, td: td });
            });
            return out;
        },
        apply: function (cand, mode) {
            var td = window.tabData = window.tabData || {};
            td.resolutionSpecByUnit = td.resolutionSpecByUnit || {};
            var u = _unit();
            var dst = td.resolutionSpecByUnit[u] = (mode === 'replace') ? {} : (td.resolutionSpecByUnit[u] || {});
            var known = {};
            (window.resAllRows ? window.resAllRows() : []).forEach(function (r) { known[r.key] = 1; });
            var custom = window.resCustomList ? window.resCustomList() : [];
            var n = 0;
            Object.keys(cand.data || {}).forEach(function (k) {
                var r = cand.data[k];
                if (!r || !r.ports || !Object.keys(r.ports).length || dst[k]) return;
                dst[k] = { label: r.label || k, ports: JSON.parse(JSON.stringify(r.ports)) };
                n++;
                if (!known[k] && r.label && custom.indexOf(r.label) < 0) { custom.push(r.label); known[k] = 1; }
            });
            if (n && window._markNonGanttDirty) { try { window._markNonGanttDirty(); } catch (e) { /* 〃 */ } }
            if (window.resRepaint) { try { window.resRepaint(); } catch (e) { /* 〃 */ } }
            return n;
        },
        mount: function () {
            var el = document.getElementById('respick-start');
            var ov = document.getElementById('respick-overlay');
            return (el && ov && ov.style.display !== 'none') ? { el: el, mode: 'inside' } : null;
        }
    };
})();


// ═════════════════════════════════════════════════════════════════════════
// 💰 어댑터 ③ M.C Table (js/22h·22i — 모델별·리비전별 `mcRevisionsByUnit[모델][Rn]`)
//   ⚠️ 이 프로젝트 안에서만(사용자 결정 2026-12-07 — 다른 프로젝트 원가는 열지 않는다).
//   빈 판정: 표에는 TYPE·ITEM 이 적힌 틀 행이 미리 있다(kortek_pm.html) → 금액·GROUP·P/N·Spec·Note 가 적힌 행만 센다.
//   같은 모델의 앞 리비전 복사는 ➕(mcAddNewRevision)에도 있다 — 띠는 빈 리비전을 열었을 때 다른 모델 것까지 내민다.
// ═════════════════════════════════════════════════════════════════════════
(function () {
    'use strict';
    var _t = function (ko, en) { return (window._currentLang === 'en') ? en : ko; };
    var _s = function (v) { return String(v == null ? '' : v).trim(); };
    var DATA_F = ['group', 'pn', 'spec', 'protoBCost', 'protoBNre', 'protoCost', 'protoNre', 'mpCost', 'mpNre', 'note'];
    var ALL_F = ['type', 'item'].concat(DATA_F);
    var _isSum = function (r) { var t = _s(r && r.type).toUpperCase().replace(/\s/g, ''); return t === 'SUBTOTAL' || t === 'TOTAL'; };
    var _count = function (rows) {
        if (!Array.isArray(rows)) return 0;
        return rows.filter(function (r) { return r && !_isSum(r) && DATA_F.some(function (f) { return _s(r[f]); }); }).length;
    };
    window._ssMcCount = _count;
    var _unit = function () { return window.mcActiveUnit || ''; };
    var _rev = function () { return ((window.tabData || {}).mcActiveRevision) || 'R1'; };
    var _liveRows = function () {
        var tb = document.getElementById('mctable-body');
        if (tb && tb.querySelector('input[data-field]') && typeof _readRowsFromTbody === 'function') {
            try { return _readRowsFromTbody('mctable-body'); } catch (e) { /* 아래로 */ }
        }
        return ((window.tabData || {}).mcRevisions || {})[_rev()] || [];
    };
    window.START_SIMILAR['mc-table'] = {
        label: 'M.C Table',
        other: false,
        bannerText: _t('이 리비전은 비어 있습니다 — 다른 모델·리비전의 M.C 를 가져와 바뀐 곳만 고치세요.',
                       'This revision is empty — start from another model / revision.'),
        isOpen: function () { var m = window.projectMeta || {}; return !!(m.고객사 || m.모델명 || window.currentDriveFileId); },
        here: function () { return { key: _unit(), unit: _unit(), round: '', rev: _rev() }; },
        hereCount: function () { return _count(_liveRows()); },
        candidates: function (td) {
            var by = td.mcRevisionsByUnit || {}, out = [], seen = {};
            var units = Object.keys(by);
            if (units.indexOf(_unit()) < 0) units.push(_unit());
            units.forEach(function (u) {
                if (seen[u]) return; seen[u] = 1;
                var revs = (u === _unit()) ? (td.mcRevisions || by[u] || {}) : (by[u] || {});
                Object.keys(revs).filter(function (r) { return /^R\d+$/.test(r); }).forEach(function (r) {
                    var rows = (u === _unit() && r === _rev()) ? _liveRows() : revs[r];
                    var n = _count(rows);
                    if (n) out.push({ key: u, unit: u, round: '', rev: r, data: rows, n: n });
                });
            });
            return out;
        },
        apply: function (cand, mode) {
            try { if (window.collectTabData) window.collectTabData(); } catch (e) { console.warn('[ss mc collect]', e); }
            var td = window.tabData = window.tabData || {};
            td.mcRevisions = td.mcRevisions || {};
            var rev = _rev(), n = 0;
            var src = (cand.data || []).filter(function (r) { return r && !_isSum(r); });
            // 지금 리비전이 비어 있으면(틀 행·빈 행뿐) 통째와 같다 — 빈 행이 위에 남지 않게
            if (mode !== 'replace' && !_count(td.mcRevisions[rev])) mode = 'replace';
            if (mode === 'replace') {
                td.mcRevisions[rev] = src.map(function (r) {
                    var o = {}; ALL_F.forEach(function (f) { o[f] = r[f] == null ? '' : r[f]; if (DATA_F.indexOf(f) >= 0 && _s(o[f])) n++; }); return o;
                });
            } else {
                var rows = Array.isArray(td.mcRevisions[rev]) ? td.mcRevisions[rev] : (td.mcRevisions[rev] = []);
                var k = function (r) { return (_s(r.type) + '\u0000' + _s(r.item)).replace(/\s+/g, '').toUpperCase(); };
                var used = [];
                src.forEach(function (r) {
                    var t = null;
                    for (var i = 0; i < rows.length; i++) { if (used.indexOf(i) < 0 && rows[i] && k(rows[i]) === k(r)) { t = rows[i]; used.push(i); break; } }
                    if (!t) {
                        if (!DATA_F.some(function (f) { return _s(r[f]); })) return;
                        t = {}; ALL_F.forEach(function (f) { t[f] = ''; }); t.type = r.type || ''; t.item = r.item || '';
                        rows.push(t); used.push(rows.length - 1);
                    }
                    DATA_F.forEach(function (f) { if (_s(r[f]) && !_s(t[f])) { t[f] = r[f]; n++; } });
                });
            }
            if (n && window._markNonGanttDirty) { try { window._markNonGanttDirty(); } catch (e) { /* 〃 */ } }
            if (window.populateTabData) { try { window.populateTabData(); } catch (e) { console.warn('[ss mc repaint]', e); } }
            return n;
        },
        mount: function () {
            var tb = document.getElementById('mctable-body');
            var tbl = tb && tb.closest('table');
            return tbl ? { el: tbl, mode: 'before' } : null;
        }
    };
    document.addEventListener('change', function (e) {
        if (e.target && e.target.closest && e.target.closest('#mctable-body') && document.getElementById('ss-banner-mc-table')) window._ssMount('mc-table');
    }, true);

    // 데이터 → 화면 뒤에 띠 다시 보기(Customer SPEC·M.C) — 감싸기(이 파일만 빼면 예전 동작)
    var orig = window.populateTabData;
    if (typeof orig === 'function' && !orig.__ssWrapped) {
        var fn = function () {
            var r = orig.apply(this, arguments);
            try { window._ssMount('brief-spec'); window._ssMount('mc-table'); } catch (e) { console.warn('[start-similar mount]', e); }
            return r;
        };
        fn.__ssWrapped = true;
        window.populateTabData = fn;
    }
    // M.C 리비전 전환은 populateTabData 를 안 거칠 수 있다 — 전환 뒤에도 본다
    var origRev = window.mcSwitchRevision;
    if (typeof origRev === 'function' && !origRev.__ssWrapped) {
        var fr = function () { var r = origRev.apply(this, arguments); try { window._ssMount('mc-table'); } catch (e) { /* 〃 */ } return r; };
        fr.__ssWrapped = true;
        window.mcSwitchRevision = fr;
    }
})();
