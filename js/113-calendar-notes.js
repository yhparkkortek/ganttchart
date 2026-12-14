// 📔📅 캘린더에 일일 노트 겹쳐 보기 — 업무 플래너 2단계 (2026-12-14 사용자 결정 "월 보기 합치기")
//
// ■ 월(주) 달력은 **캘린더 하나** — 간트 업무·그룹웨어 일정 위에 일일 노트를 겹친다. 고르기: `내 노트`(기본)·`팀 전체`·`끄기`
//    (헤더 `📔` 버튼 → 앱 공용 고르기 목록 `_pickDropdown`, 이 PC 기억 `gantt_cal_notes_v1`).
// ■ 날짜 칸엔 하루에 칩 **하나**(업무 칩을 밀어내지 않게): 내 노트 = `📔 첫 업무 외 N`, 팀 = `📔 3명 · 이름…`.
//    칩이나 날짜를 누르면 날짜 팝업 위쪽에 그 날 노트 — 한 일·할 일·막힌 일, [노트 쓰기]·[일일 노트 화면], 팀이면 안 쓴 사람.
// ■ 읽기는 그 달 파일 **목록**(쓴 날 표시)이 먼저, 내용은 **내 노트의 보고 있는 달**만(`dailyLoadMonthDocs`, 바뀐 파일만 다시).
//    못 읽으면 버튼 말풍선·팝업에 이유를 적는다. 저장·판정을 새로 만들지 않는다(AI 0회).
// ■ 일일 노트 화면의 사람×날짜 표는 `팀 월 현황` 으로 남는다(그 표만 하는 일이 있어서 — 거르기·엑셀).
(function () {
    'use strict';
    var KEY = 'gantt_cal_notes_v1';
    var C = window.CAL_NOTES = window.CAL_NOTES || { ttlMs: 60000, nameMax: 3, lineMax: 6 };
    var T = function (ko, en) { return window._currentLang === 'en' ? en : ko; };
    var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
    function ymd(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
    function mode() {
        var m = '';
        try { m = localStorage.getItem(KEY) || ''; } catch (e) { /* 무시 */ }
        return (m === 'team' || m === 'off') ? m : 'mine';
    }
    var LABELS = { mine: ['내 노트', 'My notes'], team: ['팀 노트', 'Team notes'], off: ['노트 끔', 'Notes off'] };
    function label(m) { return T(LABELS[m][0], LABELS[m][1]); }
    function myKey() { return window._dailyMyKey ? window._dailyMyKey() : (window._appUserKey || ''); }

    // ── 읽기 ────────────────────────────────────────────────────────────
    var _months = {};     // 'YYYY-MM' → { at, by: {key:{ymd:mtime}} }
    var _docs = {};       // 'key|ymd' → doc (보고 있는 달의 내 노트)
    var _docsAt = {};     // 'YYYY-MM|key' → at
    var _busy = false, _err = '';

    function viewMonths() {
        var st = window.calState || {}, base;
        if (st.viewMode === 'week' && st.weekStart) base = new Date(st.weekStart);
        else base = new Date(st.year, st.month, 1);
        var out = [], span = st.viewMode === 'week' ? [-1, 0, 1] : [-2, -1, 0, 1, 2];   // js/24 가 그리는 범위
        span.forEach(function (i) { var d = new Date(base.getFullYear(), base.getMonth() + i, 1); out.push(ymd(d).slice(0, 7)); });
        var center = st.viewMode === 'week' ? ymd(new Date((st.weekStart || Date.now()) + 6 * 86400000)).slice(0, 7) : ymd(base).slice(0, 7);
        return { all: out, center: [ymd(base).slice(0, 7), center] };
    }
    function stale(at) { return !at || Date.now() - at > C.ttlMs; }
    function needs() {
        var v = viewMonths(), key = myKey();
        if (v.all.some(function (ym) { return !_months[ym] || stale(_months[ym].at); })) return true;
        return mode() === 'mine' && !!key && v.center.some(function (ym) { return stale(_docsAt[ym + '|' + key]); });
    }
    async function load() {
        if (_busy || mode() === 'off') return;
        _busy = true; _err = '';
        var tried = viewMonths();
        try {
            if (window.dailyEnsureIdentity) await window.dailyEnsureIdentity();
            try { if (window.dailyLoadRoster) await window.dailyLoadRoster(); } catch (e) { /* 이름이 없으면 계정 id 로 */ }
            for (var i = 0; i < tried.all.length; i++) {
                var ym = tried.all[i];
                if (_months[ym] && !stale(_months[ym].at)) continue;
                _months[ym] = { at: Date.now(), by: (await window.dailyLoadMonth(ym + '-01')) || {} };
            }
            var key = myKey();
            if (mode() === 'mine' && key) {
                for (var c = 0; c < tried.center.length; c++) {
                    var cm = tried.center[c];
                    if (!stale(_docsAt[cm + '|' + key])) continue;
                    var mine = {}; var days = (_months[cm] && _months[cm].by[key]) || null;
                    if (days) {
                        mine[key] = days;
                        (await window.dailyLoadMonthDocs(cm + '-01', mine)).forEach(function (d) { _docs[key + '|' + d.date] = d; });
                    }
                    _docsAt[cm + '|' + key] = Date.now();
                }
            }
        } catch (e) {
            _err = String((e && e.message) || e);
            // 실패해도 시각을 적는다 — 안 적으면 다시 그릴 때마다 끝없이 두드린다
            tried.all.forEach(function (ym) { if (!_months[ym]) _months[ym] = { at: Date.now(), by: {} }; else _months[ym].at = Date.now(); });
            tried.center.forEach(function (cm) { _docsAt[cm + '|' + myKey()] = Date.now(); });
        }
        _busy = false;
        syncButton();
        if (isCalActive() && window.calRender) window.calRender();
    }
    function isCalActive() { var p = document.getElementById('tab-calendar'); return !!(p && p.classList.contains('active')); }

    // ── 달력 칩 ─────────────────────────────────────────────────────────
    function nameOf(key) {
        var r = (window._dailyRoster ? window._dailyRoster() : []).filter(function (m) { return m.key === key; })[0];
        return (r && r.name) || key;
    }
    function dayMap() {
        var m = mode(), out = {}, key = myKey();
        if (m === 'off') return out;
        Object.keys(_months).forEach(function (ym) {
            var by = _months[ym].by || {};
            Object.keys(by).forEach(function (k) {
                if (m === 'mine' && k !== key) return;
                Object.keys(by[k] || {}).forEach(function (d) { (out[d] = out[d] || []).push(k); });
            });
        });
        return out;
    }
    function noteEvent(date, keys, i) {
        var m = mode(), text, hay = '';
        if (m === 'mine') {
            var doc = _docs[keys[0] + '|' + date], items = (doc && doc.items) || [];
            text = items.length ? String(items[0].name || T('노트', 'note')) + (items.length > 1 ? T(' 외 ' + (items.length - 1), ' +' + (items.length - 1)) : '') : T('내 노트', 'My note');
            hay = items.map(function (it) { return [it.name, it.note, it.next, it.issue].join(' '); }).join(' ');
        } else {
            var names = keys.map(nameOf).sort();
            text = T(keys.length + '명', keys.length + ' people') + ' · ' + names.slice(0, C.nameMax).join(', ') + (names.length > C.nameMax ? '…' : '');
            hay = names.join(' ');
        }
        var ts = new Date(date + 'T00:00:00').getTime();
        return { _note: true, _date: date, idx: -500000 - i, name: text, start: ts, end: ts, status: '', alarm: false, content: hay, assignee: '' };
    }
    function merge(eventsByDay) {
        if (mode() === 'off') return;
        var map = dayMap(), i = 0;
        Object.keys(map).forEach(function (d) { (eventsByDay[d] = eventsByDay[d] || []).push(noteEvent(d, map[d], i++)); });
        if (needs() && !_busy) setTimeout(load, 0);
    }
    window._calNoteChip = function (ev) {
        return '<div class="cal-event-chip cal-note-chip" title="' + esc(label(mode()) + ' — ' + ev.name) + '" onclick="event.stopPropagation(); window.calShowDayPopup(\'' + ev._date + '\');">📔 ' + esc(ev.name) + '</div>';
    };
    // 간트/그룹웨어를 채운 다음에 겹친다(그룹웨어 모드는 간트를 비우고 갈아끼우므로 그 뒤여야 한다)
    var _origMerge = window._gwMergeIntoCalendar;
    window._gwMergeIntoCalendar = function (eventsByDay) {
        if (_origMerge) _origMerge.apply(this, arguments);
        try { merge(eventsByDay); } catch (e) { console.warn('[cal-notes]', e); }
    };

    // ── 날짜 팝업 ───────────────────────────────────────────────────────
    var _popSeq = 0;
    function lineHtml(it) {
        var part = function (lab, v, red) {
            return String(v || '').trim() ? '<div class="cal-note-part' + (red ? ' cal-note-red' : '') + '"><span>' + esc(lab) + '</span>' + esc(v) + '</div>' : '';
        };
        return '<div class="cal-note-item"><div class="cal-note-name">' + esc(it.name || T('(제목 없음)', '(untitled)')) + '</div>'
            + part(T('한 일', 'Done'), it.note) + part(T('할 일', 'To do'), it.next) + part(T('막힌 일', 'Blocked'), it.issue, true) + '</div>';
    }
    async function fillPopup(box, date, seq) {
        var m = mode(), key = myKey(), docs = [], err = '';
        try {
            if (window.dailyEnsureIdentity) await window.dailyEnsureIdentity();
            key = myKey();
            try { if (window.dailyLoadRoster) await window.dailyLoadRoster(); } catch (e) { /* 이름이 없으면 계정 id 로 */ }
            if (m === 'team') docs = await window.dailyLoadDay(date);
            else { var d = key ? await window.dailyLoad(date) : null; if (d) docs = [d]; if (!key) err = T('NAS 계정 로그인이 필요합니다.', 'NAS login required.'); }
        } catch (e) { err = String((e && e.message) || e); }
        if (seq !== _popSeq || !box.isConnected) return;
        docs.sort(function (a, b) { return (a.key === key ? 0 : 1) - (b.key === key ? 0 : 1) || nameOf(a.key).localeCompare(nameOf(b.key)); });
        var h = err ? '<div class="cal-note-red">' + esc(err) + '</div>' : '';
        docs.forEach(function (doc) {
            var items = doc.items || [];
            if (m === 'team') h += '<div class="cal-note-who" data-note-who="' + esc(doc.key) + '" title="' + esc(T('눌러서 노트 열람', 'View')) + '">👤 ' + esc(nameOf(doc.key)) + '</div>';
            h += items.length ? items.slice(0, C.lineMax).map(lineHtml).join('') : '<div class="cal-note-empty">' + esc(doc.dayType && doc.dayType !== 'work' ? doc.dayType : T('업무 항목이 없습니다.', 'No items.')) + '</div>';
            if (items.length > C.lineMax) h += '<div class="cal-note-empty">' + esc(T('외 ' + (items.length - C.lineMax) + '건', '+' + (items.length - C.lineMax) + ' more')) + '</div>';
        });
        if (!docs.length && !err) h += '<div class="cal-note-empty">' + esc(m === 'team' ? T('이 날 적은 사람이 없습니다.', 'Nobody wrote on this day.') : T('이 날 적은 노트가 없습니다.', 'No note on this day.')) + '</div>';
        if (m === 'team' && !err) {
            var cls = window._dateDayCls ? window._dateDayCls(date) : '';
            var wrote = {}; docs.forEach(function (x) { wrote[x.key] = 1; });
            var miss = (window._dailyRoster ? window._dailyRoster() : []).filter(function (p) { return p.key && !p.off && !wrote[p.key]; });
            if (miss.length && cls !== 'date-day-hol' && cls !== 'date-day-sat' && date <= ymd(new Date()))
                h += '<div class="cal-note-empty">' + esc(T('안 적은 사람 ', 'Not written ')) + miss.length + ' — ' + esc(miss.map(function (p) { return p.name || p.key; }).join(', ')) + '</div>';
        }
        box.querySelector('[data-note-body]').innerHTML = h;
        Array.prototype.forEach.call(box.querySelectorAll('[data-note-who]'), function (el) {
            el.onclick = function (e) { e.stopPropagation(); closePop(); if (window.dailyOpenView) window.dailyOpenView(el.getAttribute('data-note-who'), date); };
        });
    }
    function closePop() { var o = document.getElementById('cal-day-popup-overlay'); if (o) o.style.display = 'none'; }
    function addSection(date) {
        var body = document.getElementById('cal-day-popup-body');
        if (!body || mode() === 'off') return;
        var old = body.querySelector('[data-calnote]'); if (old) old.remove();
        var box = document.createElement('div');
        box.setAttribute('data-calnote', date);
        box.className = 'cal-note-box';
        box.innerHTML = '<div class="cal-note-head"><b>📔 ' + esc(label(mode())) + '</b><span>'
            + '<button type="button" class="pb-btn" data-note-write>✏️ ' + esc(T('노트 쓰기', 'Write')) + '</button> '
            + '<button type="button" class="pb-btn" data-note-page>' + esc(T('일일 노트 화면', 'Open notes')) + '</button></span></div>'
            + '<div data-note-body><div class="cal-note-empty">' + esc(T('불러오는 중…', 'Loading…')) + '</div></div>';
        var add = body.querySelector('[data-caladd]');
        body.insertBefore(box, add ? add.nextSibling : body.firstChild);
        box.querySelector('[data-note-write]').onclick = function (e) { e.stopPropagation(); closePop(); if (window.dailyOpenModal) window.dailyOpenModal(date); };
        box.querySelector('[data-note-page]').onclick = function (e) {
            e.stopPropagation(); closePop();
            window._dailyView = 'day';
            window.switchTab('daily');
            window._dailyTabDate = date;
            if (window.dailyRenderTab) window.dailyRenderTab();
        };
        fillPopup(box, date, ++_popSeq);
    }
    if (typeof window.calShowDayPopup === 'function') {
        var _day = window.calShowDayPopup;
        window.calShowDayPopup = function (dateKey, targetIdx) {
            var r = _day.apply(this, arguments);
            try { if (targetIdx === undefined) addSection(String(dateKey)); else _popSeq++; } catch (e) { console.warn('[cal-notes]', e); }
            return r;
        };
    }

    // ── 헤더 버튼 ───────────────────────────────────────────────────────
    function syncButton() {
        var b = document.getElementById('cal-note-btn'); if (!b) return;
        b.textContent = '📔 ' + label(mode()) + ' ▾';
        b.title = _err ? T('노트를 못 읽었습니다: ', 'Could not read notes: ') + _err
            : T('달력에 겹쳐 볼 일일 노트 — 내 노트 · 팀 전체 · 끄기', 'Daily notes on the calendar — mine · team · off');
    }
    function mountButton() {
        if (document.getElementById('cal-note-btn')) return;
        var ref = document.getElementById('cal-add-btn') || document.getElementById('gw-cal-toggle-btn');
        if (!ref || !ref.parentNode) return;
        var b = document.createElement('button');
        b.id = 'cal-note-btn'; b.type = 'button'; b.className = 'ep-theme-hover-btn';
        b.style.cssText = 'padding:6px 12px; margin-right:6px; background:#e0f5f7; border:none; color:#00707d; border-radius:6px; font-size:13px; font-weight:bold; cursor:pointer; transition:background .15s; white-space:nowrap;';
        b.onclick = function (ev) {
            var items = [{ id: 'mine', label: label('mine') }, { id: 'team', label: label('team') }, { id: 'off', label: T('끄기', 'Off') }];
            window._pickDropdown(ev, b, items, mode(), function (id) {
                try { localStorage.setItem(KEY, id); } catch (e) { /* 무시 */ }
                syncButton();
                if (window.calRender) window.calRender();
            });
        };
        ref.parentNode.insertBefore(b, ref);
        syncButton();
    }
    window._calNotesInvalidate = function () { _months = {}; _docs = {}; _docsAt = {}; };
    window._calNotesState = function () { return { mode: mode(), busy: _busy, err: _err, months: Object.keys(_months) }; };
    // 노트 창을 닫으면(저장했을 수 있다) 다시 읽는다
    if (typeof window.dailyCloseModal === 'function') {
        var _close = window.dailyCloseModal;
        window.dailyCloseModal = function () {
            var r = _close.apply(this, arguments);
            window._calNotesInvalidate();
            if (isCalActive() && window.calRender) window.calRender();
            return r;
        };
    }
    if (typeof window._applyPageTitles === 'function') {
        var _titles = window._applyPageTitles;
        window._applyPageTitles = function () { var r = _titles.apply(this, arguments); try { syncButton(); } catch (e) { /* 글자만 */ } return r; };
    }
    function init() { mountButton(); }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(init, 0); });
    else init();
    setTimeout(function () { mountButton(); if (isCalActive() && window.calRender) window.calRender(); }, 1800);
})();
