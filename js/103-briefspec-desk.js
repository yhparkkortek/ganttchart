// ✍️ [2026-12-09 사용자 요청 "고객 사양 페이지도 문서 페이지 스타일로"] Customer SPEC 을 Document 작성 보기처럼
//   책상(회색) 위 종이 한 장 + 문서 제목 + 테두리 없는 칸 + 왼쪽 목차([General]·[Touch]… 구역으로 이동).
//
//   ⚠️ 표·저장 코드는 안 건드린다 — 표(`#briefspec-body`)·스크롤 상자(`#briefspec-table-scroll`)의 id 는 그대로,
//      스크롤 상자를 한 겹 감싸 옆에 목차를 세우고, 표는 종이 상자(`#bs-paper`) 안으로 옮길 뿐이다.
//      저장(collectTabData)은 tbody 를 읽으므로 무관 · 고객 도면 상자(js/67)는 스크롤 상자 끝에 붙어 종이 아래 둘째 장이 된다
//      · '처음 쓰는 화면' 띠(js/98)는 표 바로 앞이라 종이 맨 위에 붙는다.
//   ⚠️ 종이 안은 Document 와 같이 검정·회색(테마색 아님), 목차는 종이 밖이라 팔레트를 따른다(styles.css `bs-desk` 블록).
//   ⚠️ 인쇄는 예전 그대로 — 인쇄 사본엔 목차·종이 제목을 빼고(js/04f 가 자기 제목을 넣는다) 책상 배경도 없앤다.
//   끄기: localStorage `gantt_bs_desk_off=1`
(function () {
    'use strict';
    if (localStorage.getItem('gantt_bs_desk_off') === '1') return;
    var _t = function (ko, en) { return (window._currentLang === 'en') ? en : ko; };
    var esc = function (v) {
        return String(v == null ? '' : v).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; });
    };

    var OUTLINE_MIN_W = 900;   // 구역 상자가 이보다 좁으면 목차를 접는다(종이 폭이 먼저)

    var _built = false;
    var build = function () {
        if (_built) return true;
        var tab = document.getElementById('tab-briefspec');
        var scroller = document.getElementById('briefspec-table-scroll');
        var tb = document.getElementById('briefspec-body');
        var table = tb && tb.closest('table');
        if (!tab || !scroller || !table) return false;
        _built = true;
        tab.classList.add('bs-desk');
        // ① 스크롤 상자를 한 줄(목차 | 스크롤)로 감싼다
        var row = document.createElement('div');
        row.id = 'bs-desk-row';
        scroller.parentNode.insertBefore(row, scroller);
        var nav = document.createElement('nav');
        nav.id = 'bs-outline';
        row.appendChild(nav);
        row.appendChild(scroller);
        // ② 표를 종이 상자로 — 띠(js/98)가 이미 표 앞에 있으면 같이 옮긴다
        var paper = document.createElement('div');
        paper.id = 'bs-paper';
        var head = document.createElement('div');
        head.id = 'bs-paper-head';
        paper.appendChild(head);
        var banner = document.getElementById('ss-banner-brief-spec');
        table.parentNode.insertBefore(paper, table);
        if (banner && banner.parentNode === scroller) paper.appendChild(banner);
        paper.appendChild(table);
        // ③ 다시 그릴 때
        scroller.addEventListener('scroll', _schedActive, { passive: true });
        var mo = new MutationObserver(function () { _schedOutline(); });
        mo.observe(tb, { childList: true, subtree: true, attributes: true, attributeFilter: ['style', 'class'] });
        if (window.ResizeObserver) new ResizeObserver(_fit).observe(row);
        _fit();
        renderHead();
        renderOutline();
        return true;
    };

    /** 종이 제목 — CUSTOMER SPECIFICATION + 어느 프로젝트·모델의 사양인지(인쇄 머리와 같은 값) */
    var renderHead = function () {
        var head = document.getElementById('bs-paper-head');
        if (!head) return;
        var pm = window.projectMeta || {};
        var unit = String(window.mcActiveUnit || '');
        var card = (Array.isArray(pm.models) ? pm.models : []).find(function (m) { return m && unit && m.unitId === unit; });
        var info = [
            ['Project', pm.고객사 || pm.프로젝트명 || ''],
            ['Model', unit],
            ['KTK PN', (card && card.KTKPN) || pm.KTKPN || pm.KTK모델명 || '']
        ].filter(function (x) { return String(x[1]).trim(); });
        head.innerHTML = '<div class="bs-ph-title">CUSTOMER SPECIFICATION</div>'
            + (info.length ? '<div class="bs-ph-info">' + info.map(function (x) {
                return '<span><b>' + esc(x[0]) + '</b> ' + esc(x[1]) + '</span>';
            }).join('') + '</div>' : '');
    };

    /** 목차 — 지금 보이는 구역 제목 줄([General]…) + 고객 도면 */
    var _olTimer = 0;
    var _schedOutline = function () { clearTimeout(_olTimer); _olTimer = setTimeout(renderOutline, 120); };
    var renderOutline = function () {
        var nav = document.getElementById('bs-outline');
        var tb = document.getElementById('briefspec-body');
        if (!nav || !tb) return;
        var items = [];
        Array.prototype.forEach.call(tb.querySelectorAll('tr.bs-sec-row'), function (tr, i) {
            if (tr.style.display === 'none') return;
            var name = String(tr.textContent || '').replace(/^\s*\[|\]\s*$/g, '').trim();
            if (!name) return;
            tr.setAttribute('data-bs-sec', String(i));
            items.push('<a href="#" class="bs-ol-item" data-bs-go="' + i + '">' + esc(name) + '</a>');
        });
        var cd = document.getElementById('bs-cust-drawing');
        if (cd) items.push('<a href="#" class="bs-ol-item bs-ol-cd" data-bs-go="cd">' + esc(_t('고객 도면 · 파일', 'Customer drawings')) + '</a>');
        nav.innerHTML = '<div class="bs-ol-head">' + esc(_t('목차', 'Contents')) + '</div>'
            + (items.length ? items.join('') : '<div class="bs-ol-empty">' + esc(_t('구역 제목 줄이 없습니다', 'No sections')) + '</div>');
        _markActive();
    };
    document.addEventListener('click', function (e) {
        var a = e.target && e.target.closest && e.target.closest('#bs-outline a[data-bs-go]');
        if (!a) return;
        e.preventDefault();
        var scroller = document.getElementById('briefspec-table-scroll');
        var key = a.getAttribute('data-bs-go');
        var el = key === 'cd' ? document.getElementById('bs-cust-drawing')
            : document.querySelector('#briefspec-body tr[data-bs-sec="' + key + '"]');
        if (!scroller || !el) return;
        var thead = document.querySelector('#tab-briefspec .concept-table thead');
        var off = (key === 'cd') ? 8 : ((thead ? thead.getBoundingClientRect().height : 0) + 2);
        var top = el.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop - off;
        scroller.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
    });

    /** 지금 보는 구역 표시 — 머리글 바로 아래를 지난 마지막 구역 */
    var _actTimer = 0;
    var _schedActive = function () { if (_actTimer) return; _actTimer = requestAnimationFrame(function () { _actTimer = 0; _markActive(); }); };
    var _markActive = function () {
        var nav = document.getElementById('bs-outline');
        var scroller = document.getElementById('briefspec-table-scroll');
        if (!nav || !scroller) return;
        var thead = document.querySelector('#tab-briefspec .concept-table thead');
        var line = scroller.getBoundingClientRect().top + (thead ? thead.getBoundingClientRect().height : 0) + 6;
        var cur = null;
        Array.prototype.forEach.call(document.querySelectorAll('#briefspec-body tr[data-bs-sec]'), function (tr) {
            if (tr.style.display === 'none') return;
            if (tr.getBoundingClientRect().top <= line) cur = tr.getAttribute('data-bs-sec');
        });
        var cd = document.getElementById('bs-cust-drawing');
        if (cd && cd.getBoundingClientRect().top <= line) cur = 'cd';
        if (cur == null) { var first = nav.querySelector('a[data-bs-go]'); cur = first ? first.getAttribute('data-bs-go') : null; }
        Array.prototype.forEach.call(nav.querySelectorAll('a[data-bs-go]'), function (a) {
            a.classList.toggle('active', a.getAttribute('data-bs-go') === cur);
        });
    };

    /** 폭이 모자라면 목차를 접는다 */
    var _fit = function () {
        var row = document.getElementById('bs-desk-row');
        if (!row) return;
        row.classList.toggle('bs-no-outline', row.getBoundingClientRect().width < OUTLINE_MIN_W);
    };

    // 다시 그릴 자리: 데이터 → 화면 · 모델 바꾸기 · 탭 들어오기
    var wrap = function (name) {
        var o = window[name];
        if (typeof o !== 'function' || o._bsDeskWrapped) return;
        window[name] = function () {
            var r = o.apply(this, arguments);
            try { if (build()) { renderHead(); _schedOutline(); } } catch (e) { console.warn('[bs-desk]', e); }
            return r;
        };
        window[name]._bsDeskWrapped = true;
    };
    var start = function () {
        try { build(); } catch (e) { console.warn('[bs-desk build]', e); }
        ['populateTabData', 'mcSwitchUnit', 'switchTab'].forEach(wrap);
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
    window._bsDeskRefresh = function () { if (build()) { renderHead(); renderOutline(); _fit(); } };
})();
