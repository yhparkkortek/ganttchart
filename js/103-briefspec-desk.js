// ✍️ [2026-12-09 사용자 요청 "고객 사양 페이지도 문서 페이지 스타일로" → 같은 날 "M.C Table 도 같은 스타일로"]
//   표 페이지를 Document 작성 보기처럼 — 책상(회색) 위 종이 한 장 + 문서 제목 + 왼쪽 목차(구역으로 이동).
//   설치기 하나에 페이지마다 설정 한 줄(`PAGE_DESKS`, 데이터) — 고객 사양·재료비(M.C).
//
//   ⚠️ 표·저장 코드는 안 건드린다 — 표·tbody·스크롤 상자의 id 는 그대로, 스크롤 상자를 한 겹 감싸 옆에 목차를 세우고
//      표는 종이 상자(`.pd-paper`) 안으로 옮길 뿐이다. 저장(collectTabData)·엑셀 출력(데이터에서 만든다, js/42)·
//      엑셀 불러오기(데이터에 넣고 다시 그린다, js/42·45)·검색·행 조작은 무관하다.
//   ⚠️ 종이 안은 Document 와 같이 검정·회색(테마색 아님), 목차는 종이 밖이라 팔레트를 따른다(styles.css `pd-desk` 블록).
//   ⚠️ 인쇄는 예전 그대로 — 인쇄 사본엔 목차·종이 제목을 빼고 책상 배경도 없앤다(styles.css).
//   끄기: localStorage `gantt_bs_desk_off=1`(고객 사양) · `gantt_mc_desk_off=1`(재료비)
(function () {
    'use strict';
    var _t = function (ko, en) { return (window._currentLang === 'en') ? en : ko; };
    var esc = function (v) {
        return String(v == null ? '' : v).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; });
    };
    // 📐 [2026-12-09 사용자 지적 "문서 목차는 모달이 붙어 좁아지면 숨는데 재료비는 안 숨는다"] Document(`DOC_DESK`)와 같은 규칙 —
    //   목차를 빼고도 종이 최소 폭(`paperMin`, 페이지 설정)이 남을 때만 목차를 둔다. 수치는 데이터.
    var PD_DESK = { outlineW: 168, gap: 12, pad: 28 };
    // 👆 넓을 때도 사람이 접고 펼 수 있다 — 페이지마다 이 PC 에 기억(`gantt_pd_outline_fold_v1` = {bs:1, mc:1})
    var FOLD_KEY = 'gantt_pd_outline_fold_v1';
    var foldGet = function (id) { try { return !!(JSON.parse(localStorage.getItem(FOLD_KEY) || '{}')[id]); } catch (e) { return false; } };
    var foldSet = function (id, on) {
        var m = {}; try { m = JSON.parse(localStorage.getItem(FOLD_KEY) || '{}') || {}; } catch (e) { m = {}; }
        if (on) m[id] = 1; else delete m[id];
        try { localStorage.setItem(FOLD_KEY, JSON.stringify(m)); } catch (e) { /* 저장 못 해도 화면은 바뀐다 */ }
    };
    // 다른 목차(Document js/67)도 같은 기억을 쓴다
    window._pdOutlineFoldGet = foldGet;
    window._pdOutlineFoldSet = foldSet;

    /** 종이 제목 아래 한 줄 — 지금 프로젝트·모델 */
    var projectInfo = function () {
        var pm = window.projectMeta || {};
        var unit = String(window.mcActiveUnit || '');
        var card = (Array.isArray(pm.models) ? pm.models : []).find(function (m) { return m && unit && m.unitId === unit; });
        return [
            ['Project', pm.고객사 || pm.프로젝트명 || ''],
            ['Model', unit],
            ['KTK PN', (card && card.KTKPN) || pm.KTKPN || pm.KTK모델명 || '']
        ];
    };

    window.PAGE_DESKS = window.PAGE_DESKS || [
        {   // 고객 사양 — 구역 제목 줄([General]·[Touch]…, js/43)이 목차, 끝에 고객 도면(js/67)
            id: 'bs', off: 'gantt_bs_desk_off', tab: 'tab-briefspec', scroller: 'briefspec-table-scroll', tbody: 'briefspec-body',
            title: 'CUSTOMER SPECIFICATION', banner: 'ss-banner-brief-spec', paperMin: 860,
            info: projectInfo,
            sections: function (tb) {
                return Array.prototype.filter.call(tb.querySelectorAll('tr.bs-sec-row'), function (tr) { return tr.style.display !== 'none'; })
                    .map(function (tr) { return { el: tr, name: String(tr.textContent || '').replace(/^\s*\[|\]\s*$/g, '').trim() }; });
            },
            extra: function () {
                var cd = document.getElementById('bs-cust-drawing');
                return cd ? [{ el: cd, name: _t('고객 도면 · 파일', 'Customer drawings') }] : [];
            }
        },
        {   // 재료비 — TYPE 묶음(회로·기구·LCM…)의 첫 줄이 목차, 끝에 TOTAL(M.C) 줄
            id: 'mc', off: 'gantt_mc_desk_off', tab: 'tab-mctable', scroller: 'mctable-table-scroll', tbody: 'mctable-body',
            title: 'MATERIAL COST', banner: 'ss-banner-mc-table', paperMin: 860,
            info: function () {
                var td = window.tabData || {};
                return projectInfo().concat([['Revision', td.mcActiveRevision || 'R1']]);
            },
            sections: function (tb) {
                var out = [], last = null;
                Array.prototype.forEach.call(tb.rows, function (tr) {
                    if (tr.style.display === 'none') return;
                    if (tr.classList.contains('mc-summary-row')) {
                        // 묶음이 끝나는 SUBTOTAL 뒤로는 새 묶음 — 같은 TYPE 이 다시 나와도 따로 센다
                        last = null;
                        var lab = String((tr.cells[0] && tr.cells[0].textContent) || '').trim();
                        if (/TOTAL\s*\(\s*M\.?\s*C\s*\)/i.test(lab)) out.push({ el: tr, name: lab, tail: true });
                        return;
                    }
                    var inp = tr.querySelector('input[data-field="type"]');
                    var v = inp ? String(inp.value || '').trim() : '';
                    if (!v || v === last) return;
                    last = v;
                    out.push({ el: tr, name: v });
                });
                return out;
            },
            extra: function () { return []; }
        }
    ];

    var _states = {};
    var install = function (cfg) {
        if (localStorage.getItem(cfg.off) === '1') return null;
        var st = _states[cfg.id];
        if (st && st.built) return st;
        var tab = document.getElementById(cfg.tab);
        var scroller = document.getElementById(cfg.scroller);
        var tb = document.getElementById(cfg.tbody);
        var table = tb && tb.closest('table');
        if (!tab || !scroller || !table) return null;
        st = _states[cfg.id] = { cfg: cfg, built: true, items: [] };
        tab.classList.add('pd-desk', 'pd-desk-' + cfg.id);
        // ① 스크롤 상자를 한 줄(목차 | 스크롤)로 감싼다
        var row = document.createElement('div');
        row.className = 'pd-row';
        row.id = cfg.id + '-desk-row';
        scroller.parentNode.insertBefore(row, scroller);
        var nav = document.createElement('nav');
        nav.className = 'pd-outline';
        nav.id = cfg.id + '-outline';
        // 접힌 목차를 다시 펴는 좁은 띠 — 🗂 [2026-12-09 사용자 요청 "문서로 이동 배치"] 책상이 아니라 종이 왼쪽 위(제목 줄 안)에 둔다
        var opener = document.createElement('button');
        opener.type = 'button';
        opener.className = 'pd-ol-open';
        opener.title = _t('목차 펼치기', 'Show contents');
        opener.textContent = _t('목차', 'Contents') + ' ▸';
        opener.addEventListener('click', function () { foldSet(cfg.id, false); fit(st); });
        row.appendChild(nav);
        row.appendChild(scroller);
        // ② 표를 종이 상자로 — '처음 쓰는 화면' 띠(js/98)가 이미 표 앞에 있으면 같이 옮긴다
        var paper = document.createElement('div');
        paper.className = 'pd-paper';
        paper.id = cfg.id + '-paper';
        var head = document.createElement('div');
        head.className = 'pd-paper-head';
        paper.appendChild(head);
        var banner = cfg.banner && document.getElementById(cfg.banner);
        table.parentNode.insertBefore(paper, table);
        if (banner && banner.parentNode === scroller) paper.appendChild(banner);
        paper.appendChild(table);
        st.opener = opener;
        st.row = row; st.nav = nav; st.head = head; st.scroller = scroller; st.tb = tb; st.table = table;
        // ③ 다시 그릴 때
        scroller.addEventListener('scroll', function () {
            if (st.actRaf) return;
            st.actRaf = requestAnimationFrame(function () { st.actRaf = 0; markActive(st); });
        }, { passive: true });
        new MutationObserver(function () { schedOutline(st); })
            .observe(tb, { childList: true, subtree: true, attributes: true, attributeFilter: ['style', 'class'] });
        if (window.ResizeObserver) new ResizeObserver(function () { fit(st); }).observe(row);
        nav.addEventListener('click', function (e) {
            if (e.target && e.target.closest && e.target.closest('.pd-ol-fold')) {
                e.preventDefault(); foldSet(cfg.id, true); fit(st); return;
            }
            var a = e.target && e.target.closest && e.target.closest('a[data-pd-go]');
            if (!a) return;
            e.preventDefault();
            var it = st.items[+a.getAttribute('data-pd-go')];
            if (!it || !it.el || !it.el.isConnected) return;
            var thead = st.table.tHead;
            var off = tb.contains(it.el) ? ((thead ? thead.getBoundingClientRect().height : 0) + 2) : 8;
            var top = it.el.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop - off;
            scroller.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
        });
        fit(st);
        renderHead(st);
        renderOutline(st);
        return st;
    };

    var renderHead = function (st) {
        var info = [];
        try { info = (st.cfg.info() || []).filter(function (x) { return String(x[1]).trim(); }); } catch (e) { info = []; }
        st.head.innerHTML = '<div class="pd-ph-title">' + esc(st.cfg.title) + '</div>'
            + (info.length ? '<div class="pd-ph-info">' + info.map(function (x) {
                return '<span><b>' + esc(x[0]) + '</b> ' + esc(x[1]) + '</span>';
            }).join('') + '</div>' : '');
        if (st.opener) st.head.insertBefore(st.opener, st.head.firstChild);   // innerHTML 로 지워지므로 매번 다시 붙인다
    };
    var schedOutline = function (st) { clearTimeout(st.olTimer); st.olTimer = setTimeout(function () { renderOutline(st); }, 120); };
    var renderOutline = function (st) {
        var items = [];
        try { items = (st.cfg.sections(st.tb) || []).concat(st.cfg.extra() || []); } catch (e) { console.warn('[page-desk ' + st.cfg.id + ']', e); }
        items = items.filter(function (x) { return x && x.el && x.name; });
        st.items = items;
        st.nav.innerHTML = '<div class="pd-ol-head"><span>' + esc(_t('목차', 'Contents')) + '</span>'
            + '<button type="button" class="pd-ol-fold" title="' + esc(_t('목차 접기', 'Hide contents')) + '">◂</button></div>'
            + (items.length ? items.map(function (x, i) {
                var sep = (!st.tb.contains(x.el) || x.tail) ? ' pd-ol-tail' : '';
                return '<a href="#" class="pd-ol-item' + sep + '" data-pd-go="' + i + '" title="' + esc(x.name) + '">' + esc(x.name) + '</a>';
            }).join('') : '<div class="pd-ol-empty">' + esc(_t('구역이 없습니다', 'No sections')) + '</div>');
        markActive(st);
    };
    /** 지금 보는 구역 표시 — 머리글 바로 아래를 지난 마지막 구역 */
    var markActive = function (st) {
        var thead = st.table.tHead;
        var line = st.scroller.getBoundingClientRect().top + (thead ? thead.getBoundingClientRect().height : 0) + 6;
        var cur = st.items.length ? 0 : -1;
        st.items.forEach(function (x, i) { if (x.el.isConnected && x.el.getBoundingClientRect().top <= line) cur = i; });
        Array.prototype.forEach.call(st.nav.querySelectorAll('a[data-pd-go]'), function (a) {
            a.classList.toggle('active', +a.getAttribute('data-pd-go') === cur);
        });
    };
    var fit = function (st) {
        var rw = st.row.getBoundingClientRect().width;
        var room = rw - PD_DESK.pad - PD_DESK.outlineW - PD_DESK.gap;
        var narrow = room < (st.cfg.paperMin || 860);
        var folded = !narrow && foldGet(st.cfg.id);
        st.row.classList.toggle('pd-no-outline', narrow);       // 좁음 — 목차·펴기 띠 둘 다 숨김(Document 처럼)
        st.row.classList.toggle('pd-ol-folded', folded);        // 사람이 접음 — 펴기 띠만 남김
        // 종이가 창보다 넓을 때(M.C) 제목은 보이는 폭 안 가운데 — 스크롤 상자 안쪽 폭 − 종이 좌우 여백
        var paper = st.head.parentNode, cs = getComputedStyle(paper), ss = getComputedStyle(st.scroller);
        var w = st.scroller.clientWidth - parseFloat(ss.paddingLeft) - parseFloat(ss.paddingRight)
            - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) - 2;
        if (w > 0) paper.style.setProperty('--pd-view-w', w + 'px');
    };

    var refreshAll = function () {
        (window.PAGE_DESKS || []).forEach(function (cfg) {
            try { var st = install(cfg); if (st) { renderHead(st); schedOutline(st); } } catch (e) { console.warn('[page-desk ' + cfg.id + ']', e); }
        });
    };
    // 다시 그릴 자리: 데이터 → 화면 · 모델/리비전 바꾸기 · 탭 들어오기
    var wrap = function (name) {
        var o = window[name];
        if (typeof o !== 'function' || o._pdWrapped) return;
        window[name] = function () {
            var r = o.apply(this, arguments);
            refreshAll();
            return r;
        };
        window[name]._pdWrapped = true;
    };
    var start = function () {
        refreshAll();
        ['populateTabData', 'mcSwitchUnit', 'mcSwitchRevision', 'switchTab'].forEach(wrap);
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
    window._pageDeskRefresh = function () {
        refreshAll();
        Object.keys(_states).forEach(function (k) { var st = _states[k]; renderOutline(st); fit(st); });
    };
    window._bsDeskRefresh = window._pageDeskRefresh;   // 옛 이름
})();
