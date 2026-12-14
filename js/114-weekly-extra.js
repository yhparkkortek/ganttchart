// 📋➕ 주간 정리에 내 노트·이슈 카드 넣기 — 업무 플래너 3단계 (2026-12-14 사용자 결정)
//
// ■ 주간 정리(js/20)는 **열린 프로젝트의 간트 일정**만 보여 준다. 그 아래에 이번 주(월~일) 내가 적은 일일 노트와
//    이슈 카드를 붙인다. 화면·PPT 둘 다. 저장·판정을 새로 만들지 않는다(AI 0회, `dailyLoad`·`wbSummaries`).
// ■ ⚠️ **다른 프로젝트(다른 고객) 내용이 프로젝트 보고서에 섞이면 안 된다.**
//    · 화면은 기본 `이 프로젝트`, 누르면 `전체`(내가 보는 용도)
//    · **PPT 에는 언제나 이 프로젝트 것만**(화면에서 `전체` 를 골랐어도). 프로젝트를 안 적은 노트는 PPT 에 안 들어간다.
// ■ PPT 에 넣을지는 미리보기 창의 체크 두 개(내 노트·이슈 카드, 기본 켬, 이 PC 기억 `gantt_wr_extra_v1`).
//    카드 상태는 지난 주를 봐도 **지금 상태**다(그때 상태는 남아 있지 않다) — 화면에 그렇게 적는다.
(function () {
    'use strict';
    var KEY = 'gantt_wr_extra_v1';
    var C = window.WR_EXTRA = window.WR_EXTRA || {
        tableIn: 6.2,        // PPT 표가 한 장에서 쓰는 높이(인치) — 넘으면 다음 장
        cellMax: 160,        // PPT 칸 글자 상한
        ttlMs: 30000         // 같은 주를 다시 그릴 때 이만큼은 다시 안 읽는다
    };
    var T = function (ko, en) { return window._currentLang === 'en' ? en : ko; };
    var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
    function ymd(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
    function md(s) { return (+s.slice(5, 7)) + '/' + (+s.slice(8, 10)); }
    function weekDates(base) {
        var d = new Date(base || new Date()), diff = d.getDay() === 0 ? -6 : 1 - d.getDay(), out = [];
        var mon = new Date(d.getFullYear(), d.getMonth(), d.getDate() + diff);
        for (var i = 0; i < 7; i++) out.push(ymd(new Date(mon.getFullYear(), mon.getMonth(), mon.getDate() + i)));
        return out;
    }
    function norm(s) { return String(s == null ? '' : s).replace(/\.json$/i, '').replace(/\s+/g, '').toLowerCase(); }
    function openProject() { return String(window.currentDriveFileName || '').replace(/\.json$/i, '').trim(); }

    var _scope = 'proj';   // 'proj' | 'all' — 화면에서만. 새로 열면 늘 '이 프로젝트'
    var _cache = { key: '', at: 0, data: null };

    // ── 읽기 ────────────────────────────────────────────────────────────
    async function collect(base) {
        var dates = weekDates(base), ck = dates[0] + '|' + (window._appUserKey || '');
        if (_cache.key === ck && Date.now() - _cache.at < C.ttlMs && _cache.data) return _cache.data;
        var out = { dates: dates, notes: [], cards: [], noteErr: '', cardErr: '', partial: false };
        try {
            if (window.dailyEnsureIdentity) await window.dailyEnsureIdentity();
            var me = window._dailyMyKey ? window._dailyMyKey() : (window._appUserKey || '');
            if (!me) throw new Error(T('NAS 계정 로그인이 필요합니다.', 'NAS login required.'));
            var months = {}; months[dates[0].slice(0, 7)] = dates[0]; months[dates[6].slice(0, 7)] = dates[6];
            var days = {};
            for (var m in months) {
                var by = await window.dailyLoadMonth(months[m]);
                Object.keys((by && by[me]) || {}).forEach(function (d) { days[d] = true; });
            }
            var map = {}, list = [];
            for (var i = 0; i < dates.length; i++) {
                if (!days[dates[i]]) continue;
                var doc = await window.dailyLoad(dates[i]);
                ((doc && doc.items) || []).forEach(function (it) {
                    var k = norm(it.project) + '\u0001' + String(it.name || '').trim();
                    var e = map[k];
                    if (!e) { e = map[k] = { name: String(it.name || '').trim() || T('(제목 없음)', '(untitled)'), project: String(it.project || '').replace(/\.json$/i, ''), done: [], next: [], issue: [] }; list.push(e); }
                    [['done', it.note], ['next', it.next], ['issue', it.issue]].forEach(function (p) {
                        var v = String(p[1] || '').trim();
                        if (v && !e[p[0]].some(function (x) { return x.text === v; })) e[p[0]].push({ date: dates[i], text: v });
                    });
                });
            }
            out.notes = list;
        } catch (e) { out.noteErr = String((e && e.message) || e); }
        try {
            if (window.wbSummaries) {
                var r = await window.wbSummaries();
                if (r.error) out.cardErr = r.error;
                out.partial = !!r.scanning;
                out.cards = (r.rows || []).filter(function (c) {
                    // 열린 카드 전부 + 이번 주에 해결한 카드
                    return c.status !== '완료' || (c.statusDate && c.statusDate >= dates[0] && c.statusDate <= dates[6]);
                });
                var order = { '막힘': 0, '대기': 1, '진행': 2, '완료': 3 };
                out.cards.sort(function (a, b) { return (order[a.status] - order[b.status]) || ((b.statusDays || 0) - (a.statusDays || 0)); });
            }
        } catch (e) { out.cardErr = String((e && e.message) || e); }
        _cache = { key: ck, at: Date.now(), data: out };
        return out;
    }
    function scoped(data, scope) {
        var p = norm(openProject());
        if (scope !== 'proj' || !p) return { notes: data.notes, cards: data.cards, noProject: 0 };
        return {
            notes: data.notes.filter(function (n) { return norm(n.project) === p; }),
            cards: data.cards.filter(function (c) { return (c.projs || []).some(function (x) { return norm(x) === p; }); }),
            noProject: data.notes.filter(function (n) { return !norm(n.project); }).length
        };
    }

    // ── 화면 ────────────────────────────────────────────────────────────
    var ST = { '막힘': ['막힘', 'Blocked', 'blocked'], '대기': ['결정·요청', 'Decision', 'decision'], '진행': ['진행 중', 'Active', 'todo'], '완료': ['해결', 'Solved', 'done'] };
    function stChip(c) {
        var s = ST[c.status] || ST['진행'], col = (window.GANTT_STATUS_COLORS || {})[s[2]] || { color: '#555', bg: '#fff' };
        return '<span class="pb-st" style="color:' + col.color + '; background:' + col.bg + '; border-color:' + col.color + ';">' + esc(T(s[0], s[1])) + '</span>';
    }
    function cardWhen(c) {
        if (c.status === '완료') return T('이번 주 해결', 'solved this week');
        var a = [];
        if (c.statusDays) a.push(T(c.statusDays + '일째', c.statusDays + 'd'));
        if (c.due) a.push(c.overdue ? T('기한 지남', 'overdue') : 'D-' + c.dLeft);
        return a.join(' · ');
    }
    function lines(list, label, red) {
        if (!list.length) return '';
        return '<div class="wx-part' + (red ? ' wx-red' : '') + '"><span>' + esc(label) + '</span><div>'
            + list.map(function (x) { return '<div><em>' + esc(md(x.date)) + '</em> ' + esc(x.text) + '</div>'; }).join('') + '</div></div>';
    }
    function keepBySearch(s) {
        var toks = window._wrSearchToks ? window._wrSearchToks() : [];
        if (!toks.length || !window._searchMatchAll) return s;
        return {
            notes: s.notes.filter(function (n) { return window._searchMatchAll([n.name, n.project].concat([].concat(n.done, n.next, n.issue).map(function (x) { return x.text; })).join(' \u0001 '), toks); }),
            cards: s.cards.filter(function (c) { return window._searchMatchAll([c.title, c.ask, (c.projs || []).join(' ')].join(' \u0001 '), toks); }),
            noProject: s.noProject
        };
    }
    function html(data) {
        var proj = openProject(), scope = proj ? _scope : 'all', s = keepBySearch(scoped(data, scope));
        var head = function (title, extra) { return '<div class="wx-h"><span>' + esc(title) + '</span>' + (extra || '') + '</div>'; };
        var seg = proj ? '<span class="wx-seg">'
            + [['proj', T('이 프로젝트', 'This project')], ['all', T('전체', 'All')]].map(function (o) {
                return '<button type="button" class="wx-seg-btn' + (scope === o[0] ? ' on' : '') + '" data-wx-scope="' + o[0] + '">' + esc(o[1]) + '</button>';
            }).join('') + '</span>' : '';
        var notes = (data.noteErr ? '<div class="wx-err">' + esc(data.noteErr) + '</div>' : '')
            + (s.notes.length ? s.notes.map(function (n) {
                return '<div class="wx-item"><div class="wx-name">' + esc(n.name) + (scope === 'all' && n.project ? '<span class="pb-proj">' + esc(n.project) + '</span>' : '') + '</div>'
                    + lines(n.issue, T('막힌 일', 'Blocked'), true) + lines(n.done, T('한 일', 'Done')) + lines(n.next, T('할 일', 'To do')) + '</div>';
            }).join('') : '<div class="wx-empty">' + esc(T('이번 주에 적은 노트가 없습니다.', 'No notes this week.')) + '</div>')
            + (s.noProject && scope === 'proj' ? '<div class="wx-note">' + esc(T('프로젝트를 안 적은 업무 ' + s.noProject + '건은 `전체`에서 보입니다.', s.noProject + ' item(s) without a project are under All.')) + '</div>' : '');
        var cards = (data.cardErr ? '<div class="wx-err">' + esc(data.cardErr) + '</div>' : '')
            + (s.cards.length ? s.cards.map(function (c) {
                var tail = c.status === '완료' ? '' : (c.ask || '');
                return '<div class="wx-card pb-click" data-wx-card="' + esc(c.id) + '">' + stChip(c) + '<div class="wx-card-t"><div>' + esc(c.title) + '</div>'
                    + (tail ? '<div class="wx-sub">' + esc(tail) + '</div>' : '') + '</div><span class="wx-when' + (c.overdue ? ' wx-red' : '') + '">' + esc(cardWhen(c)) + '</span></div>';
            }).join('') : '<div class="wx-empty">' + esc(T('해당하는 이슈 카드가 없습니다.', 'No issue cards.')) + '</div>')
            + (data.partial ? '<div class="wx-note">' + esc(T('카드의 업무를 아직 모으는 중입니다 — 프로젝트 구분이 덜 잡혔을 수 있습니다.', 'Still collecting card tasks.')) + '</div>' : '');
        return '<div class="wx-row">'
            + '<div class="wx-box">' + head(T('내 노트', 'My notes') + ' (' + md(data.dates[0]) + '~' + md(data.dates[6]) + ')', seg) + '<div class="wx-b">' + notes + '</div></div>'
            + '<div class="wx-box">' + head(T('이슈 카드 (지금 상태)', 'Issue cards (current)')) + '<div class="wx-b">' + cards + '</div></div>'
            + '</div>';
    }
    var _seq = 0;
    async function paint() {
        var page = document.getElementById('weekly-report-page');
        if (!page) return;
        var host = document.getElementById('wr-extra');
        if (!host) {
            host = document.createElement('div');
            host.id = 'wr-extra'; host.className = 'wr-print-block';
            page.appendChild(host);
        }
        var seq = ++_seq, dates = weekDates(window.wrBaseDate);
        if (_cache.data && _cache.data.dates[0] === dates[0]) host.innerHTML = html(_cache.data);
        else host.innerHTML = '<div class="wx-empty">' + esc(T('내 노트·이슈 카드를 불러오는 중…', 'Loading notes and cards…')) + '</div>';
        bind(host);
        var data = await collect(window.wrBaseDate);
        if (seq !== _seq || !host.isConnected) return;
        host.innerHTML = html(data);
        bind(host);
    }
    function bind(host) {
        Array.prototype.forEach.call(host.querySelectorAll('[data-wx-scope]'), function (b) {
            b.onclick = function () { _scope = b.getAttribute('data-wx-scope'); paint(); };
        });
        Array.prototype.forEach.call(host.querySelectorAll('[data-wx-card]'), function (el) {
            el.onclick = function () { if (window.wbOpenBundle) window.wbOpenBundle(el.getAttribute('data-wx-card')); };
        });
    }
    if (typeof window.showWeeklyReport === 'function') {
        var _show = window.showWeeklyReport;
        window.showWeeklyReport = function () {
            var r = _show.apply(this, arguments);
            var panel = document.getElementById('tab-weekly');
            if (panel && panel.classList.contains('active')) paint().catch(function (e) { console.warn('[wr-extra]', e); });
            return r;
        };
    }
    window._wrExtraPaint = paint;
    window._wrExtraInvalidate = function () { _cache = { key: '', at: 0, data: null }; };
    if (typeof window.dailyCloseModal === 'function') {
        var _close = window.dailyCloseModal;
        window.dailyCloseModal = function () { var r = _close.apply(this, arguments); window._wrExtraInvalidate(); return r; };
    }

    // ── PPT ─────────────────────────────────────────────────────────────
    function choice() {
        var o = null;
        try { o = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { /* 기본값 */ }
        return { note: !o || o.note !== false, cards: !o || o.cards !== false };
    }
    /** 미리보기 창의 체크 두 개 — js/20 이 창을 만든 뒤 부른다. */
    window._wrExtraMountPreview = async function (box) {
        if (!box) return;
        var c = choice();
        var row = function (id, label) {
            return '<label class="wx-opt"><input type="checkbox" id="' + id + '" style="width:14px; height:14px;"' + (c[id === 'wx-inc-note' ? 'note' : 'cards'] ? ' checked' : '') + '> '
                + esc(label) + ' <span data-wx-n="' + id + '"></span></label>';
        };
        box.innerHTML = '<b>' + esc(T('PPT 에 같이 넣기', 'Also include')) + '</b>' + row('wx-inc-note', T('내 노트', 'My notes')) + row('wx-inc-cards', T('이슈 카드', 'Issue cards'))
            + '<span class="wx-note">' + esc(T('이 프로젝트 것만 · 뒤에 따로 붙임', 'This project only · extra slides')) + '</span><span class="wx-err" data-wx-multi></span>';
        Array.prototype.forEach.call(box.querySelectorAll('input'), function (el) {
            el.onchange = function () {
                var n = box.querySelector('#wx-inc-note'), k = box.querySelector('#wx-inc-cards');
                try { localStorage.setItem(KEY, JSON.stringify({ note: n.checked, cards: k.checked })); } catch (e) { /* 무시 */ }
            };
        });
        var data = await collect(window.wrBaseDate);
        if (!box.isConnected) return;
        var s = scoped(data, 'proj');
        var set = function (id, n, err) {
            var el = box.querySelector('[data-wx-n="' + id + '"]');
            if (el) el.textContent = err ? T('(못 읽음)', '(unreadable)') : '(' + n + T('건', '') + ')';
        };
        set('wx-inc-note', s.notes.length, data.noteErr);
        set('wx-inc-cards', s.cards.length, data.cardErr);
        // ⚠️ 여러 프로젝트에 걸친 카드는 제목·의견에 다른 프로젝트 이야기가 섞일 수 있다 — 내보내기 전에 알린다
        var multi = s.cards.filter(function (k) { return (k.projs || []).length > 1; });
        var warn = box.querySelector('[data-wx-multi]');
        if (warn) warn.textContent = multi.length ? T('⚠ 다른 프로젝트도 걸친 카드 ' + multi.length + '건: ', '⚠ cards spanning other projects (' + multi.length + '): ') + multi.map(function (k) { return k.title; }).join(', ') : '';
    };
    function cut(s) { s = String(s || ''); return s.length > C.cellMax ? s.slice(0, C.cellMax - 1) + '…' : s; }
    function joinLines(list) { return cut(list.map(function (x) { return md(x.date) + ' ' + x.text; }).join('\n')) || '-'; }
    // 줄 높이를 글자 수로 어림해 장을 나눈다(9pt: 1인치에 한글 약 7자, 한 줄 약 0.155인치)
    function paginate(rows, colW) {
        var pages = [], cur = [], h = 0.35;
        rows.forEach(function (r) {
            var n = 1;
            r.forEach(function (v, j) {
                var per = Math.max(8, Math.floor(colW[j] * 7));
                var l = String(v).split('\n').reduce(function (a, s) { return a + Math.max(1, Math.ceil(s.length / per)); }, 0);
                if (l > n) n = l;
            });
            var rh = n * 0.155 + 0.1;
            if (cur.length && h + rh > C.tableIn) { pages.push(cur); cur = []; h = 0.35; }
            cur.push(r); h += rh;
        });
        if (cur.length) pages.push(cur);
        return pages;
    }
    /** PPT 뒤에 슬라이드를 더한다. 언제나 **이 프로젝트 것만**. 넣은 장 수를 돌려준다. */
    window._wrExtraAddSlide = async function (pptx, colors) {
        var c = choice();
        if (!openProject() || (!c.note && !c.cards)) return 0;
        var data = await collect(window.wrBaseDate), s = scoped(data, 'proj'), made = 0;
        var tint = (colors && colors.tint) || 'EEF6F7';
        var headOpt = { bold: true, fill: { color: tint }, color: '000000', fontSize: 12, align: 'center', valign: 'middle' };
        var bodyOpt = { fontSize: 9, color: '000000', valign: 'middle' };
        var slides = function (title, head, rows, colW) {
            var pages = paginate(rows, colW);
            for (var i = 0; i < pages.length; i++) {
                var part = pages[i];
                var slide = pptx.addSlide();
                slide.addText(title + (pages.length > 1 ? ' (' + (i + 1) + '/' + pages.length + ')' : ''), { x: 0.4, y: 0.25, w: 12.5, h: 0.45, fontSize: 18, bold: true, color: '000000' });
                var table = [head.map(function (h) { return { text: h, options: headOpt }; })].concat(part.map(function (r) {
                    return r.map(function (v) { return { text: v, options: Object.assign({ align: 'left' }, bodyOpt) }; });
                }));
                slide.addTable(table, { x: 0.4, y: 0.85, w: 12.5, colW: colW, border: { type: 'solid', color: 'A6A6A6', pt: 0.75 }, autoPage: false });
                made++;
            }
        };
        var week = md(data.dates[0]) + '~' + md(data.dates[6]);
        if (c.note && s.notes.length) {
            slides('업무 노트 (' + week + ')', ['업무', '한 일', '할 일', '막힌 일'],
                s.notes.map(function (n) { return [cut(n.name), joinLines(n.done), joinLines(n.next), joinLines(n.issue)]; }), [2.8, 4.0, 3.2, 2.5]);
        }
        if (c.cards && s.cards.length) {
            slides('이슈 현황 (' + week + ')', ['상태', '이슈', '최근 의견', '경과·기한'],
                s.cards.map(function (k) { return [(ST[k.status] || ST['진행'])[0], cut(k.title), cut(k.ask) || '-', cardWhen(k) || '-']; }), [1.3, 3.8, 5.6, 1.8]);
        }
        return made;
    };
})();
