// ↩ 돌아가기 — **연 자리로** 되돌아오는 공용 길 (2026-11-26)
//    사용자 요청: "메일 원문을 보고 이전으로 돌아가는 기능이 없다 / 다른 곳도 찾아봐줘" → "연 자리로 돌아가기"(원문을 연 화면이 앞으로 오고 목록 위치가 복원).
//
// ■ 무엇을 기억하나(`capture`) — 누른 그 순간의 **탭 · 겹쳐 떠 있던 창(바깥 fixed 요소) · 누른 줄 · 스크롤 위치들**.
//   누른 요소는 `window.event.target`(인라인 onclick 에서 동기로 부르면 늘 있다), 없으면 `document.activeElement`.
// ■ 돌아가기(`restore`) — 탭이 바뀌었으면 그 탭으로 · 열어 둔 창이 있으면 앞으로(`bringModalToFront`) · 스크롤을 되돌리고 · 누른 줄을 화면 가운데로 가져와 **깜빡여 어디였는지** 보여 준다.
// ■ 쓰는 곳 — ① 메일 원문 창의 [← 돌아가기](js/14c) ② 다른 탭으로 **이동시키는** 링크가 남기는 떠 있는 칩 `↩ 돌아가기`(`chip`) — `_aiJumpToRow`(AI 문답·AI 요약·리뷰의 #G 링크, js/08)·`_wowJumpToRow`(js/04e).
//   새로 "다른 화면으로 보내는" 기능을 만들면 이동 **전에** `ctx = _nav.capture()` 를 하고 이동 뒤에 `_nav.chip(ctx)` 를 부를 것(탭이 안 바뀌었으면 칩이 필요 없다).
(function () {
    'use strict';
    var T = function (ko, en) { return (window._currentLang === 'en') ? en : ko; };
    var esc = function (s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); };

    function activeTab() { var p = document.querySelector('.tab-panel.active'); return p ? p.id.replace(/^tab-/, '') : ''; }
    function tabLabel(name) {
        var n = name && document.querySelector('#app-sidebar .sb-item[data-tab="' + name + '"]');
        return n ? n.textContent.replace(/\s+/g, ' ').trim() : (name || '');
    }
    /** 바깥에서부터 가장 먼저 만나는 fixed + id 요소 — 겹쳐 떠 있는 창의 바깥 요소(bringModalToFront 가 받는 그 id). */
    function outerFixed(el) {
        var found = null;
        for (var p = el; p && p !== document.body && p !== document.documentElement; p = p.parentElement) {
            if (p.id && getComputedStyle(p).position === 'fixed') found = p;
        }
        return found;
    }

    function capture(from) {
        var ev = window.event, el = from ? from : (ev && ev.target && ev.target.nodeType === 1) ? ev.target : document.activeElement;
        if (el === document.body || el === document.documentElement) el = null;
        var ctx = { tab: activeTab(), at: Date.now(), row: null, rowId: '', modalId: '', scrolls: [], scrollY: window.scrollY || 0, label: '' };
        if (el) {
            var m = outerFixed(el);
            if (m) {
                ctx.modalId = m.id;
                var hd = m.querySelector('[id$="-drag"]');
                ctx.label = hd ? hd.textContent.replace(/\s+/g, ' ').trim().replace(/[✕×]\s*$/, '').trim().slice(0, 28) : '';
            }
            ctx.row = el.closest('tr, [data-daily-item], li, [id^="ps-"]') || el;
            ctx.rowId = ctx.row.id || '';
            for (var p = el.parentElement; p; p = p.parentElement) { if (p.scrollTop > 0) ctx.scrolls.push([p, p.scrollTop]); }
        }
        if (!ctx.label) ctx.label = tabLabel(ctx.tab);
        return ctx;
    }

    function flash(el) {
        if (!el || !el.style) return;
        var prev = [el.style.transition, el.style.boxShadow];
        el.style.transition = 'box-shadow .3s';
        el.style.boxShadow = 'inset 0 0 0 3px #f08c00';
        setTimeout(function () { el.style.boxShadow = prev[1]; el.style.transition = prev[0]; }, 1600);
    }

    // 🔦 [2026-12-14 사용자 "내가 누른 항목이 뭔지 알 수 있게 — 기본 기능"] 누른 항목이 **간 자리**를 깜빡이고 표시를 남긴다.
    //    `find()` 가 그 줄(칸)을 줄 때까지 기다린다(읽는 중일 수 있다). 다시 그려지면 깜빡이는 동안은 다시 칠한다.
    var _blinkRun = 0;
    function blink(find, opt) {
        var o = opt || {}, wait = o.waitMs || 8000, hold = o.holdMs || 2600, t0 = Date.now(), first = 0, last = null, run = ++_blinkRun;
        [].forEach.call(document.querySelectorAll('.ui-blink, .ui-picked'), function (x) { x.classList.remove('ui-blink', 'ui-picked'); });
        (function tick() {
            if (run !== _blinkRun) return;   // 다른 것을 눌렀다
            var el = null; try { el = find(); } catch (e) { /* 아직 없다 */ }
            if (el && el !== last) {
                if (!first) first = Date.now();
                last = el;
                el.classList.add('ui-picked', 'ui-blink');
                try { el.scrollIntoView({ block: 'center' }); } catch (e) { /* 무시 */ }
            }
            if (first ? Date.now() - first < hold : Date.now() - t0 < wait) setTimeout(tick, 150);
            else if (last) last.classList.remove('ui-blink');   // 표시(`ui-picked`)는 남긴다
        })();
    }
    window._uiBlink = blink;

    /** 연 자리로. 되돌릴 게 있었으면 true. */
    function restore(ctx) {
        if (!ctx) return false;
        var did = false;
        if (ctx.tab && activeTab() !== ctx.tab && typeof window.switchTab === 'function') { window.switchTab(ctx.tab); did = true; }
        if (ctx.modalId) {
            var m = document.getElementById(ctx.modalId);
            // 창만 올린다 — 사이드바·상단바·하단 바도 fixed 라 올리면 창을 덮거나(사이드바) 오히려 뒤로 간다(하단 바)
            if (isWin(m) && m.style.display !== 'none' && typeof window.bringModalToFront === 'function') { window.bringModalToFront(ctx.modalId); did = true; }
        }
        // 탭 전환·창 되살리기가 화면을 다시 그릴 수 있어 한 틱 뒤에 위치를 맞춘다
        setTimeout(function () {
            ctx.scrolls.forEach(function (s) { if (document.contains(s[0])) s[0].scrollTop = s[1]; });
            var row = (ctx.row && document.contains(ctx.row)) ? ctx.row : (ctx.rowId ? document.getElementById(ctx.rowId) : null);
            if (row) { try { row.scrollIntoView({ block: 'center' }); } catch (e) { /* 무시 */ } flash(row); }
        }, 60);
        return did || !!ctx.row;
    }

    // ── 창 아래 [← 돌아가기] 공용 (2026-12-23) — 일일 노트 쓰기·열람(js/59) · 이슈 카드(js/88). 새 창도 이 셋이면 된다:
    //    여는 함수 맨 앞  `_opener = _nav.openerOf(_opener, ['겉 id'])`  ·  창 아래  `_nav.backBtnHtml('window._xBack()', '말풍선')`  ·  닫은 뒤  `_nav.goBack(o)`
    function isWin(m) {
        if (!m) return false;
        if (m.classList.contains('modal-overlay')) return true;
        return Array.from(window._modalDragIds || []).some(function (id) { var b = document.getElementById(id); return !!b && (m === b || m.contains(b)); });
    }
    // 누른 곳 — 여는 함수가 읽기를 기다린 뒤에 불려도, 드롭다운 항목으로 열어도 **화면에서 누른 자리**를 알게
    var POPS = '.row-action-popup, .topbar-popup, #wb-pick-pop', _press = null, _pressOut = null;
    document.addEventListener('mousedown', function (e) {
        if (!e.target || e.target.nodeType !== 1) return;
        // 화면·스크롤은 **누른 순간** 것을 적는다 — 화면을 바꾸며 여는 창은 뜬 뒤에 보면 이미 바뀌어 있다
        var sc = []; for (var p = e.target.parentElement; p; p = p.parentElement) { if (p.scrollTop > 0) sc.push([p, p.scrollTop]); }
        _press = { el: e.target, at: Date.now(), tab: activeTab(), scrolls: sc };
        if (!e.target.closest(POPS)) _pressOut = _press;
    }, true);
    /** prev = 지금 기억한 것 · ids = 그 창(들)의 겉 id. 창 안에서 누른 것이면 prev 를 그대로 — 처음 연 자리를 지킨다. */
    //    fresh = 방금 열린 창(js/143 — 관찰자가 열린 **뒤에** 부른다): '이미 열려 있나' 를 안 따지고, 읽느라 늦게 뜬 창도 있어 누른 지 15초까지 본다
    function openerOf(prev, ids, fresh) {
        var ev = window.event, el = ev && ev.target && ev.target.nodeType === 1 && ev.isTrusted !== false ? ev.target : (_press && Date.now() - _press.at < (fresh ? 15000 : 5000) ? _press.el : null);
        if (el && el.closest(POPS) && _pressOut) el = _pressOut.el;
        var inWin = function (x) { return ids.some(function (id) { return !!x.closest('#' + id); }); };
        if (el && inWin(el)) return prev;
        var open = ids.some(function (id) { return shown(document.getElementById(id)); });
        if (open && !fresh && !(el && (el.closest('#app-main, #app-sidebar, #modal-taskbar') || isWin(outerFixed(el))))) return prev;   // 창이 부른 달력·확인창
        if (!el) return null;
        if (el.closest('#cal-day-popup-overlay')) return { cal: window._calPopDate, was: open };
        var ctx = capture(el), pr = _press && _press.el === el ? _press : _pressOut && _pressOut.el === el ? _pressOut : null;
        if (pr) { ctx.tab = pr.tab; ctx.scrolls = pr.scrolls; }
        if (ctx.row === el) { var b = el.closest('button, a, [onclick]'); if (b && b.offsetHeight < 200) ctx.row = b; }
        var at = ctx.row && ctx.row.getAttribute ? (ctx.row.getAttribute('ondblclick') ? 'ondblclick' : ctx.row.getAttribute('onclick') ? 'onclick' : '') : '';
        return { ctx: ctx, was: prev ? prev.was : open, tag: ctx.row ? ctx.row.tagName : '', attr: at, sig: at ? ctx.row.getAttribute(at) : '' };
    }
    /** 창을 닫은 뒤 부른다. 화면은 저절로 다시 그려진다 — 누른 줄이 없어졌으면 같은 동작을 단 줄을 찾는다. */
    function goBack(o) {
        if (!o) return;
        if (o.cal) {   // 캘린더의 날짜 창에서 열었으면 그 날짜 창으로
            if (activeTab() !== 'calendar') window.switchTab('calendar');
            if (window.calDayClick) window.calDayClick(o.cal);
            return;
        }
        if (o.sig && !document.contains(o.ctx.row)) {
            var a = Array.prototype.filter.call(document.querySelectorAll(o.tag + '[' + o.attr + ']'), function (r) { return r.getAttribute(o.attr) === o.sig; });
            o.ctx.row = a.filter(function (r) { return r.getClientRects().length; })[0] || a[0] || null;
        }
        restore(o.ctx);
    }
    function backBtnHtml(js, tip) {
        return '<button data-nav-back onclick="' + js + '" title="' + esc(tip || '') + '" '
             + 'onmouseover="this.style.background=\'#d6e6f5\'; this.style.borderColor=\'#7fb0dd\';" onmouseout="this.style.background=\'#e8f4fd\'; this.style.borderColor=\'#a5c8f0\';" '
             + 'style="padding:7px 14px; background:#e8f4fd; color:#1a4f7a; border:1px solid #a5c8f0; border-radius:6px; font-size:12px; font-weight:bold; cursor:pointer; transition:background .15s, border-color .15s;">← ' + esc(T('돌아가기', 'Back')) + '</button>';
    }

    var _chipTimer = null;
    function dropChip() {
        var c = document.getElementById('nav-return-chip'); if (c) c.remove();
        if (_chipTimer) { clearInterval(_chipTimer); _chipTimer = null; }
    }
    /** 다른 탭으로 보내고 난 뒤 화면 아래에 뜨는 `↩ 돌아가기 · 연 자리` 칩. 탭이 안 바뀌었으면 안 띄운다. 눌렀거나, 직접 그 탭으로 돌아갔거나, 60초가 지나면 사라진다. */
    function chip(ctx) {
        if (!ctx || !ctx.tab) return;
        dropChip();
        var el = document.createElement('div');
        el.id = 'nav-return-chip';
        el.style.cssText = 'position:fixed; left:50%; bottom:64px; transform:translateX(-50%); z-index:10050; display:flex; align-items:center; gap:2px; background:#2c5f8a; color:#fff; border-radius:18px; box-shadow:0 4px 16px rgba(0,0,0,.28); font-size:12.5px; overflow:hidden;';
        el.innerHTML = '<button id="nav-return-go" title="' + esc(T('연 자리로 돌아갑니다', 'Go back to where you came from')) + '" style="background:none; border:none; color:#fff; font-weight:bold; font-size:12.5px; padding:8px 8px 8px 14px; cursor:pointer;">↩ ' + esc(T('돌아가기', 'Go back')) + ' · ' + esc(ctx.label || tabLabel(ctx.tab)) + '</button>' +
                       '<button id="nav-return-x" title="' + esc(T('닫기', 'Dismiss')) + '" style="background:none; border:none; color:#cfe0ee; font-size:14px; padding:8px 12px 8px 4px; cursor:pointer;">✕</button>';
        document.body.appendChild(el);
        document.getElementById('nav-return-go').onclick = function () { dropChip(); restore(ctx); };
        document.getElementById('nav-return-x').onclick = dropChip;
        var t0 = Date.now();
        _chipTimer = setInterval(function () { if (activeTab() === ctx.tab || Date.now() - t0 > 60000) dropChip(); }, 1500);
    }

    window._nav = { capture: capture, restore: restore, chip: chip, dropChip: dropChip, flash: flash, activeTab: activeTab, pressedWithin: function (ms) { return !!_press && Date.now() - _press.at < ms; }, openerOf: openerOf, goBack: goBack, backBtnHtml: backBtnHtml };

    // ↩🤖 [2026-12-11 사용자 요청 "AI 문답창에서 JIRA 같은 모달을 열어보고 다시 AI 문답창으로(원래 자리로) 돌아가는 기능"]
    //    문답 말풍선 안을 누른 뒤 1.5초 안에 새로 뜬 창(body 바로 아래 id 있는 고정 창)이 있으면 화면 아래에 `↩ AI 문답으로` 칩.
    //    누르면 문답 창을 앞으로 가져오고 누른 그 말풍선·줄로 스크롤해 깜빡인다(열어 둔 창은 그대로). 그 창을 닫으면 저절로 문답 자리로 돌아간다.
    //    어떤 창이든(JIRA 상세·메일 원문·이슈 카드·부품배치…) 여는 코드를 고치지 않고 붙는다. 끄기 gantt_qa_return_off=1
    var QA_IDS = ['gantt-qa-modal'];
    function shown(el) { if (!el || !el.id) return false; var cs = getComputedStyle(el); return cs.display !== 'none' && cs.visibility !== 'hidden'; }
    function topIds() { var o = {}; Array.prototype.forEach.call(document.body.children, function (el) { if (el.id && shown(el)) o[el.id] = 1; }); return o; }
    function dropQaChip() { var c = document.getElementById('qa-return-chip'); if (c) c.remove(); if (window._qaRetTimer) { clearInterval(window._qaRetTimer); window._qaRetTimer = null; } }
    function backToQa(ctx) {
        var m = document.getElementById('gantt-qa-modal');
        if (m && !shown(m) && typeof window.openGanttQaModal === 'function') { try { window.openGanttQaModal(); } catch (e) { /* 무시 */ } }
        if (typeof window.bringModalToFront === 'function') { try { window.bringModalToFront('gantt-qa-modal'); } catch (e) { /* 무시 */ } }
        restore(Object.assign({}, ctx, { tab: '' }));
    }
    function qaChip(ctx, openedId) {
        dropQaChip();
        var el = document.createElement('div');
        el.id = 'qa-return-chip';
        el.style.cssText = 'position:fixed; left:50%; bottom:64px; transform:translateX(-50%); z-index:10060; display:flex; align-items:center; gap:2px; background:var(--ui-accent, #2c5f8a); color:#fff; border-radius:18px; box-shadow:0 4px 14px rgba(0,0,0,.25); font-size:12.5px;';
        el.innerHTML = '<button id="qa-return-go" title="' + esc(T('AI 문답 창의 원래 자리로 돌아갑니다(열어 둔 창은 그대로)', 'Back to the AI Q&A where you were')) + '" style="background:none; border:none; color:#fff; font-weight:700; padding:8px 6px 8px 14px; cursor:pointer; font-size:12.5px;">↩ ' + esc(T('AI 문답으로', 'Back to AI Q&A')) + '</button>'
            + '<button id="qa-return-x" title="' + esc(T('닫기', 'Dismiss')) + '" style="background:none; border:none; color:#e6eef5; font-size:14px; padding:8px 12px 8px 4px; cursor:pointer;">✕</button>';
        document.body.appendChild(el);
        document.getElementById('qa-return-go').onclick = function () { dropQaChip(); backToQa(ctx); };
        document.getElementById('qa-return-x').onclick = dropQaChip;
        var t0 = Date.now();
        window._qaRetTimer = setInterval(function () {
            var o = document.getElementById(openedId);
            if (!o || !shown(o)) { dropQaChip(); backToQa(ctx); return; }   // 연 창을 닫으면 저절로 원래 자리로
            if (Date.now() - t0 > 600000) dropQaChip();
        }, 700);
    }
    document.addEventListener('click', function (ev) {
        try {
            if (localStorage.getItem('gantt_qa_return_off') === '1') return;
            var msgs = document.getElementById('gantt-qa-messages');
            if (!msgs || !ev.target || !msgs.contains(ev.target)) return;
            var ctx = capture(), before = topIds(), t0 = Date.now();
            var poll = setInterval(function () {
                var now = topIds(), nid = Object.keys(now).find(function (k) { return !before[k] && QA_IDS.indexOf(k) < 0 && k !== 'qa-return-chip' && k !== 'nav-return-chip' && !/toast|tooltip|app-tip|popup|-pop$/i.test(k); });
                if (nid) { clearInterval(poll); qaChip(ctx, nid); }
                else if (Date.now() - t0 > (ev.target.closest && ev.target.closest('.qa-src') ? 15000 : 1500)) clearInterval(poll);   // 답의 출처 링크(js/109)는 다른 프로젝트를 읽느라 몇 초 걸린다
            }, 120);
        } catch (e) { /* 돌아가기 칩은 덤 — 실패해도 원래 동작은 그대로 */ }
    }, true);
})();
