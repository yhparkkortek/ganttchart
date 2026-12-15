// 📚 업무 플래너 — 상황판 · 일일 노트 · 주간 정리 · 캘린더 · 프로젝트 리뷰(+ 이슈 카드)를 **한 메뉴**로 (2026-12-14 사용자 요청)
//
// 2026-11-25 에 주간·리뷰 둘을 '보고/리뷰' 로 묶었던 파일 — 사용자 "보고 라는 의미를 버리고 … 본인이 중요하다고 판단하는 업무를
// 새로 정리해서 관리하는 공간" · "캘린더 … 하나로 묶었으면" 에 따라 넷 + 이슈 카드로 넓혔다(1단계: 이름·메뉴·날짜 이어주기).
//
// ■ 화면 고르기는 **이 앱의 기존 방식 그대로** — 알람/공지(js/23 `_toggleAlarmViewDropdown`)·PARTS·Document 가 쓰는
//    "헤더 맨 앞 글자형 드롭다운". 새 모양을 만들지 않는다. 사이드바 하위 메뉴는 js/93 이 `_planner` 를 읽어 그린다.
//
// ■ **패널·`switchTab('daily'|'weekly'|'calendar'|'psummary')` 이름은 그대로** — 텔레그램·AI 문답 진입로·마지막 탭 복원·
//    하네스가 전부 그 이름을 부른다. 바뀐 건 헤더 제목 자리(h2 → 드롭다운)와 사이드바, 화면 이름뿐. 저장 파일도 그대로다.
//
// ■ 사이드바는 `업무 플래너` 한 항목(data-tab="weekly" 를 그대로 쓴다 — 저장해 둔 메뉴 순서가 안 깨진다). 일일·캘린더·리뷰 항목은
//    **숨기고**(없애지 않는다), 그 화면이 열려 있어도 플래너 항목이 켜져 있다. 누르면 마지막으로 보던 화면(처음엔 상황판).
//
// ■ 날짜 이어주기 — 화면을 떠날 때 보던 날짜를 적고, 다음 화면에 그 날짜(그 주·그 달)를 맞춘다. 일일=그 날,
//    주간=그 날이 든 주, 캘린더=그 달(주 보기면 그 주). 보던 기간 안에 적어 둔 날이 있으면 그 날을 그대로 둔다
//    (월 보기를 다녀왔다고 1일로 밀리지 않게). 캘린더에서 날짜를 눌렀으면 그 날이 다음 화면의 날짜다.
//    프로젝트 리뷰는 기간이 칩(복수 선택)이라 **주 단위까지 정해진 화면에서 올 때만** `기간설정` 으로 넘긴다.
// ■ 찾기어는 주간 ↔ 리뷰 사이만 이어준다(예전 그대로).
//
// ■ 숨기는 건 JS 가 한다 — 이 파일이 안 불려도 사이드바 항목이 남아 길이 끊기지 않는다(fail-safe).
(function () {
    'use strict';

    var LABEL = { ko: '업무 플래너', en: 'Planner' };
    var TIP = {
        ko: '상황판 · 일일 노트 · 주간 정리 · 캘린더 · 프로젝트 리뷰 · JIRA · 이슈 카드 — 화면 위 제목이나 하위 메뉴로 오갑니다',
        en: 'Board · Daily notes · Weekly · Calendar · Project review · JIRA · Issue cards — switch from the title or the sub-menu'
    };
    var VIEWS = ['planner', 'daily', 'weekly', 'calendar', 'psummary', 'jira'];   // 페이지인 화면(planner = 상황판 js/112) — 이름·아이콘은 js/23 PAGE_TITLES 한 곳에서 읽는다
    var CARDS = 'cards';                                       // 이슈 카드는 페이지가 아니라 창(js/88) — 메뉴에서 열기만 한다
    var DEFAULT_VIEW = 'planner';

    function navItem(tab) { return document.querySelector('#app-sidebar .sb-item[data-tab="' + tab + '"]'); }
    function activeTab() { var a = document.querySelector('.tab-panel.active'); return a ? a.id.replace(/^tab-/, '') : ''; }

    /** 사이드바: 일일·캘린더·리뷰 항목 숨김 + 주간 항목을 '업무 플래너' 로. 언어가 바뀌면 다시(js/23 이 라벨을 덮어쓰므로). */
    function applyNav() {
        var en = window._currentLang === 'en';
        VIEWS.forEach(function (k) { if (k !== 'weekly') { var it = navItem(k); if (it) it.style.display = 'none'; } });
        var wk = navItem('weekly');
        if (wk) {
            var lab = wk.querySelector('.sb-label'); if (lab) lab.textContent = en ? LABEL.en : LABEL.ko;
            var ico = wk.querySelector('.sb-ico'); if (ico) ico.innerHTML = '<i class="ti ti-calendar-check"></i>';
            wk.title = en ? TIP.en : TIP.ko;
            // 🧭 사이드바 항목은 상황판으로. 코드가 부르는 switchTab('weekly') 은 그대로 주간 정리다.
            wk.setAttribute('onclick', 'window._reportOpenLast()');
        }
    }
    // 🏠 [2026-12-14 사용자 요청 "상황판 + 이슈 카드를 기본 보기로"] 마지막 화면 대신 늘 상황판(이슈 카드 창은 js/112 가 연다)
    window._reportOpenLast = function () { if (window._pboardSetView) window._pboardSetView('mine'); window.switchTab(DEFAULT_VIEW); };

    // ── 메뉴 정의 — 헤더 드롭다운과 사이드바 하위 메뉴(js/93)가 같은 것을 쓴다 ──
    var planner = window._planner = {
        items: function () { return VIEWS.concat(window.wbOpen ? [CARDS] : []); },
        labelHtml: function (k) {
            if (k === CARDS) return '<i class="ti ti-target page-title-ico" aria-hidden="true"></i> ' + (window._currentLang === 'en' ? 'Issue cards' : '이슈 카드');
            return window._pageTitleHtml ? window._pageTitleHtml(k) : k;
        },
        current: function () { var t = activeTab(); return VIEWS.indexOf(t) >= 0 ? t : ''; },
        pick: function (k) { if (k === CARDS) { if (window.wbOpen) window.wbOpen(); } else { if (k === DEFAULT_VIEW && window._pboardSetView) window._pboardSetView('mine'); window.switchTab(k); } }
    };

    /** 플래너의 어느 화면이 열려 있어도 '업무 플래너' 항목이 켜져 있어야 한다. */
    function syncActive() {
        var wk = navItem('weekly');
        if (wk && VIEWS.indexOf(activeTab()) >= 0) wk.classList.add('active');
    }

    /**
     * 헤더 맨 앞 `📋 주간 정리 ▾` 를 눌렀을 때 — 알람/공지 `_toggleAlarmViewDropdown`(js/23)과 **같은 모양**의 팝업.
     * @param {string} cur 지금 이 헤더가 속한 화면(`daily`|`weekly`|`calendar`|`psummary`) — 켜진 항목 표시용
     */
    window._toggleReportViewDropdown = function (ev, cur, on) {   // `on` = 켜진 항목(창 제목에서 부를 때 cur='pv', js/112)
        if (ev) ev.stopPropagation();
        var popup = document.getElementById('rpt-view-dropdown-' + cur);
        var btn = document.getElementById('rpt-view-trigger-' + cur);
        if (!popup || !btn) return;
        if (popup.style.display === 'block') { popup.style.display = 'none'; return; }
        // 🖱️ 항목을 끌어 순서 바꾸기 — js/19b 공용 헬퍼. 헤더·사이드바 하위 메뉴가 **같은 순서**를 쓴다(저장 키 하나).
        popup.innerHTML = window._ddReorder.order('gantt_planner_order_v1', planner.items(), function (k) { return k; }).map(function (key) {
            return window._ddReorder.itemHtml({ id: key, active: key === (on || cur),
                onclick: "document.getElementById('rpt-view-dropdown-" + cur + "').style.display='none'; window._planner.pick('" + key + "');",
                labelHtml: planner.labelHtml(key) });
        }).join('');
        window._ddReorder.init(popup, 'gantt_planner_order_v1');
        var rect = btn.getBoundingClientRect();
        popup.style.left = rect.left + 'px';
        popup.style.top = (rect.bottom + 4) + 'px';
        popup.style.display = 'block';
        if (!window._rptDropdownListenerAdded) {
            window._rptDropdownListenerAdded = true;
            document.addEventListener('click', function (e) {
                VIEWS.concat('pv').forEach(function (k) {
                    var p = document.getElementById('rpt-view-dropdown-' + k), b = document.getElementById('rpt-view-trigger-' + k);
                    if (p && p.style.display === 'block' && !p.contains(e.target) && !(b && b.contains(e.target))) p.style.display = 'none';
                });
            });
        }
    };

    // ── 탭을 옮길 때 찾기어·기간 이어주기 ────────────────────────────────
    function ymd(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
    /** 그 날이 든 주(월~일) — 주간 보고(js/20 wrGetWeekRange)·프로젝트 리뷰(P.weekStartsMonday)와 같은 월요일 시작. */
    function weekOf(base) {
        var d = new Date(base), diff = d.getDay() === 0 ? -6 : 1 - d.getDay();
        var mon = new Date(d.getFullYear(), d.getMonth(), d.getDate() + diff), sun = new Date(mon.getFullYear(), mon.getMonth(), mon.getDate() + 6);
        return { from: ymd(mon), to: ymd(sun) };
    }
    var _lastKey = weekOf(new Date()).from;   // 마지막으로 리뷰와 맞춘 주(월요일 날짜) — 처음엔 이번 주

    // ── 플래너 공용 날짜 — 떠나는 화면이 보던 날짜를 적고, 들어가는 화면에 맞춘다 ──
    var _pd = '';          // 'YYYY-MM-DD' — 아직 아무 화면도 안 떠났으면 비어 있다(각 화면의 제 날짜를 건드리지 않는다)
    var _weekly = false;   // _pd 가 주 단위까지 뜻이 있는가(월 보기에서 온 날짜는 리뷰에 안 넘긴다)

    function dayOf(s) { return new Date(s + 'T00:00:00'); }
    /** 그 화면이 지금 보여 주는 기간 — { from, to, day?(그 화면이 가리키는 정확한 날), month?(월 단위) } | null */
    function periodOf(tab) {
        if (tab === 'daily') {
            var d = window._dailyTabDate; if (!d) return null;
            return { from: d, to: d, day: d, month: window._dailyView === 'month' };
        }
        if (tab === 'weekly') return weekOf(window.wrBaseDate || new Date());
        if (tab === 'calendar') {
            var c = window.calState; if (!c) return null;
            if (c.viewMode === 'week' && c.weekStart) {
                var s = new Date(c.weekStart), e = new Date(s.getFullYear(), s.getMonth(), s.getDate() + 6);
                // 캘린더 주는 일요일, 주간 정리·리뷰 주는 월요일 시작 — 대표 날은 월요일(안 그러면 주간이 한 주 앞으로 간다)
                return { from: ymd(s), to: ymd(e), rep: ymd(new Date(s.getFullYear(), s.getMonth(), s.getDate() + 1)) };
            }
            return { from: ymd(new Date(c.year, c.month, 1)), to: ymd(new Date(c.year, c.month + 1, 0)), month: true };
        }
        if (tab === 'psummary') {
            var P = window.PERIOD_SUMMARY || {};
            if (!window._psMode || !window._psFilter || window._psMode() !== P.customId) return null;
            var f = window._psFilter();
            return f.from && f.to ? { from: f.from, to: f.to } : null;
        }
        return null;
    }
    /** 떠나는 화면의 날짜를 적는다. */
    function remember(tab) {
        var p = periodOf(tab); if (!p) return;
        if (p.day) { if (_pd !== p.day) { _pd = p.day; _weekly = !p.month; } return; }
        if (_pd && _pd >= p.from && _pd <= p.to) return;      // 보던 기간 안의 날은 그대로 — 1일·월요일로 밀지 않는다
        var today = ymd(new Date());
        _pd = (today >= p.from && today <= p.to) ? today : (p.rep || p.from);
        _weekly = !p.month;
    }
    /** 들어가는 화면에 맞춘다 — 그리기(switchTab) **전에** 값만 바꾼다. */
    function apply(tab) {
        if (!_pd) return;
        var d = dayOf(_pd);
        if (tab === 'daily') window._dailyTabDate = _pd;
        else if (tab === 'weekly') window.wrBaseDate = d;
        else if (tab === 'calendar' && window.calState) {
            window.calState.year = d.getFullYear(); window.calState.month = d.getMonth();
            window.calState.weekStart = new Date(d.getFullYear(), d.getMonth(), d.getDate() - d.getDay()).getTime();   // js/24 calGetWeekStart(일요일 시작)과 같다
            window.calState.selectedIdx = null;
        }
    }
    window._plannerDate = function () { return _pd; };

    /** 찾기어 — 두 화면 다 헤더 🔍 한 개. 값이 다르면 대상 입력칸에 넣고 input 이벤트를 쏜다(각 화면이 제 방식으로 다시 그린다). */
    function carrySearch(fromId, toId) {
        var a = document.getElementById(fromId), b = document.getElementById(toId);
        if (!a || !b || a.value === b.value) return;
        b.value = a.value; b.dispatchEvent(new Event('input', { bubbles: true }));
    }
    /** 리뷰의 `기간설정` 에 그 주를 넣는다 — 주 단위까지 정해진 화면에서 왔고, 이번 주(기본)나 이미 맞춘 주가 아닐 때만. */
    function carryToReview(from) {
        var p = periodOf(from);
        if (!p || p.month || !_pd || (from === 'daily' && !_weekly)) return;
        var w = weekOf(dayOf(_pd));
        if (w.from === weekOf(new Date()).from || w.from === _lastKey) return;      // 리뷰의 자기 기간을 건드리지 않는다
        _lastKey = w.from;
        var P = window.PERIOD_SUMMARY || {};
        if (window._psSetMode && P.customId) window._psSetMode(P.customId);
        if (window._psSetFilter) window._psSetFilter({ from: w.from, to: w.to });    // 마지막이라 한 번만 다시 그린다
    }
    function carry(prevTab, nextTab) {
        if (prevTab === nextTab || VIEWS.indexOf(prevTab) < 0 || VIEWS.indexOf(nextTab) < 0) return;
        var pair = prevTab + '>' + nextTab;
        if (pair === 'weekly>psummary') carrySearch('wr-search-input', 'ps-tbl-q');
        else if (pair === 'psummary>weekly') carrySearch('ps-tbl-q', 'wr-search-input');
        if (nextTab === 'psummary') carryToReview(prevTab);
    }

    // js/23 `switchTab` 은 이름이 같은 사이드바 항목만 켠다 — 리뷰 항목은 숨겼으니 '보고/리뷰' 항목을 대신 켠다.
    if (typeof window.switchTab === 'function') {
        var _switch = window.switchTab;
        window.switchTab = function (tabName) {
            var prevTab = activeTab();
            try {   // 날짜는 그리기 전에 — 각 화면이 이 값으로 그린다
                if (prevTab !== tabName) {
                    if (VIEWS.indexOf(prevTab) >= 0) remember(prevTab);
                    if (VIEWS.indexOf(tabName) >= 0) apply(tabName);
                }
            } catch (e) { console.warn('[planner] 날짜 이어주기 실패', e); }
            var r = _switch.apply(this, arguments);
            try { syncActive(); } catch (e) { /* 표시만 — 탭 전환을 막지 않는다 */ }
            try { carry(prevTab, tabName); } catch (e) { /* 이어주기는 덤 — 탭 전환을 막지 않는다 */ }
            return r;
        };
    }
    // js/23 `_applyPageTitles`(언어 전환 때도 불린다)가 사이드바 라벨을 되돌리므로 그 뒤에 다시 얹는다.
    if (typeof window._applyPageTitles === 'function') {
        var _titles = window._applyPageTitles;
        window._applyPageTitles = function () {
            var r = _titles.apply(this, arguments);
            try { applyNav(); } catch (e) { /* 라벨만 */ }
            return r;
        };
    }

    // 📅 캘린더에서 날짜를 눌렀으면 그 날이 다음 화면의 날짜다
    if (typeof window.calShowDayPopup === 'function') {
        var _dayPopup = window.calShowDayPopup;
        window.calShowDayPopup = function (dateKey) {
            if (/^\d{4}-\d{2}-\d{2}$/.test(String(dateKey))) { _pd = String(dateKey); _weekly = true; }
            return _dayPopup.apply(this, arguments);
        };
    }

    applyNav();
    syncActive();   // 마지막 탭 복원(js/23 이 먼저 돌아 이 파일보다 앞선다)이 리뷰였던 경우
})();
