// 🗂 업무 플래너 ▸ 상황판 — 내 업무를 카드로 한눈에 (2026-12-14 사용자 요청
//    "본인 플래너를 보기 쉽게 카드 형태든 모니터링이 쉽도록 직관적이고 심플하게")
//
// ■ 읽기만 하는 화면이다. 새로 판정하거나 저장하지 않는다 — 숫자는 각 화면이 쓰는 것과 같은 판정:
//    · 내 업무  = js/59 `isMine`(담당자 지정 → 메일 받는이 → 담당 구분) · 지연 = `_ganttIsOverdue`(js/04a) · 메일 행 = `_ganttRowIsMail`
//    · 내 노트  = js/59 `dailyLoad` · 이슈 카드 = js/88 `wbSummaries`(보드와 같은 bundleSummary)
//    · 내 JIRA  = 내 담당 미해결 이슈 전부(`/jira/search` 한 번, 열지 않은 프로젝트 포함). 로그인은 시도하지 않는다 —
//      저장·확인된 JIRA 계정이 로그인 계정과 같을 때만. 손대지 않은 JIRA 자동 카드는 이슈 카드 칸에서 빼 두 번 안 보이게 한다.
//    AI 호출 0회.
// ■ 다른 프로젝트는 일일 노트·Project Review 가 쓰는 공용 훑기(`dailyScanMyProjects`, 바뀐 파일만 다시 읽는다), 열린 프로젝트는 화면 값.
//    카드마다 따로 채운다 — 하나가 늦거나 실패해도 나머지는 보인다. **못 읽었으면 그렇게 적는다**(0건처럼 보이면 안 된다).
// ■ 카드·숫자를 누르면 그 업무가 있는 화면으로 간다(열린 프로젝트의 업무=간트 그 줄, 노트=일일 노트, 이슈 카드=카드 창).
// ■ 무엇을 몇 줄 보이는지는 데이터(`PLANNER_BOARD`).
// ■ 📌 [2026-12-14 사용자 결정 "상황판은 왼쪽에 고정"] 일일 노트·주간 정리·캘린더·프로젝트 리뷰를 볼 때는 같은 상황판을
//    **화면 왼쪽 세로 칸**(#pb-rail)에 그려 닫히지 않게 한다(위에 화면 바꾸기 단추). 상황판 화면에선 전체로.
//    자리가 모자라면(옆에 창이 붙거나 좁은 화면) 가는 띠로 접힌다. 사람이 접은 것은 이 PC 에 기억(`gantt_pb_rail_v1`).
//    넓은 화면에선 칸도 두 줄 폭(`railWide`).
// ■ 🏠 [같은 날 "첨부 첫 번째를 기본 보기로"] 넓은 화면에서 상황판에 들어오면 오른쪽에 이슈 카드 창을 같이 연다.
//    사람이 상황판에서 닫으면 기억해 안 연다(`gantt_pb_cards_v1`). 노트·주간·캘린더·리뷰로 가면 그 창은 닫아 자리를 낸다.
(function () {
    'use strict';

    var C = window.PLANNER_BOARD = window.PLANNER_BOARD || {
        rows: 6,              // 카드 한 장에 보이는 업무 줄 수(나머지는 '외 N건')
        cardRows: 8,          // 이슈 카드 줄 수
        jiraRows: 8,          // 내 JIRA 줄 수('모두 보기'로 펼친다)
        jiraMax: 50,          // 한 번에 받는 이슈 수
        jiraJql: 'assignee = currentUser() AND resolution = Unresolved ORDER BY updated DESC',
        jiraBase: 'http://127.0.0.1:5000',
        railTabs: ['daily', 'weekly', 'calendar', 'psummary'],   // 왼쪽 칸이 뜨는 화면
        railW: 272,           // 왼쪽 칸 폭
        railMinW: 30,         // 접었을 때 띠 폭
        railMinContent: 600,  // 오른쪽 화면이 이보다 좁아지면 저절로 접는다
        railWide: 560,        // 넓은 화면의 칸 폭(카드 두 줄)
        railWideContent: 1000, // 넓은 칸은 오른쪽 화면이 이만큼 남을 때만
        fullRows: 30,         // 크게 볼 때 카드 한 장의 줄 수(칸 안에서 스크롤)
        cardsAutoMin: 1500,   // 본문 폭이 이 이상일 때만 이슈 카드 창을 같이 연다
        staleMs: 60000,       // 이보다 오래된 내용이면 화면에 들어올 때 다시 읽는다
        weekDays: 5           // '이번 주 노트' 칸 수(월~금). 주말에 적은 날이 있으면 그 날도 보인다
    };

    var T = function (ko, en) { return window._currentLang === 'en' ? en : ko; };
    var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
    function ymd(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
    function today0() { var d = new Date(); d.setHours(0, 0, 0, 0); return d; }
    function addDays(d, n) { return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n); }
    function weekRange() {
        var t = today0(), diff = t.getDay() === 0 ? -6 : 1 - t.getDay(), mon = addDays(t, diff);
        return { mon: mon, sun: addDays(mon, 6), from: mon.getTime(), to: addDays(mon, 7).getTime() - 1 };
    }
    var DOW = { ko: ['일', '월', '화', '수', '목', '금', '토'], en: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] };
    function md(ts) { if (!ts) return ''; var d = new Date(ts); return (d.getMonth() + 1) + '/' + d.getDate() + ' (' + DOW[window._currentLang === 'en' ? 'en' : 'ko'][d.getDay()] + ')'; }

    // ── 상태 ────────────────────────────────────────────────────────────
    var S = { gen: 0, at: 0, busy: false, tasks: null, taskErr: '', progress: '', note: null, noteErr: '', week: null, cards: null, cardErr: '', jira: null, jiraErr: '', jiraTotal: 0, jiraLogin: false, jiraAll: false };
    window._pboardState = function () { return S; };

    function isActive() { var p = document.getElementById('tab-planner'); return !!(p && p.classList.contains('active')); }

    // ── 읽기 ────────────────────────────────────────────────────────────
    function taskName(row) {
        var k = ['_origDev', '_origT1', '_origT2', '_origT3', '_origT4'][row._level];
        return String((k ? row[k] : '') || (window._dailyRowName ? window._dailyRowName(row) : '') || '').replace(/\s*＊AI📧?\s*$/, '').trim();
    }
    /** 한 프로젝트의 **내 업무**(리프 행, 완료 아닌 것). 날짜 판정은 그릴 때 한다 — 주가 바뀌어도 다시 안 읽게. */
    function myRows(rows, ci, meta, members3, project, open) {
        var out = [];
        if (!Array.isArray(rows) || !ci || !window._dailyIsMine) return out;
        var ctx = { rows: rows, ci: ci, meta: meta || {}, members3: members3 || [] };
        for (var i = 1; i < rows.length; i++) {
            var row = rows[i];
            if (!row || row._level === undefined) continue;
            var nx = rows[i + 1];
            if (nx && typeof nx._level === 'number' && nx._level > row._level) continue;   // 리프만
            var st = (ci.status != null && ci.status !== -1) ? String(row[ci.status] || '').trim() : '';
            if (st === '완료') continue;
            var s = row._calcStartTs || 0, e = row._calcPlanTs || 0;
            if (!s && !e) continue;
            if (!window._dailyIsMine(row, ctx)) continue;
            var name = taskName(row);
            if (!name) continue;
            out.push({ idx: i, name: name, project: project, open: !!open, start: s || e, end: e || s, status: st, row: row, ci: ci,
                       mail: !!(window._ganttRowIsMail && window._ganttRowIsMail(row, ci)) });
        }
        return out;
    }
    function openName() { return String(window.currentDriveFileName || '').replace(/\.json$/i, '').trim(); }

    async function loadTasks(gen) {
        S.taskErr = '';
        try {
            if (window.dailyEnsureIdentity) await window.dailyEnsureIdentity();
            try { if (window.dailyLoadRoster) await window.dailyLoadRoster(); } catch (e) { /* 주소록 이름만으로도 돈다 */ }
            var mine = myRows(window.globalData, window.colIdx, window.projectMeta, (window.tabData && window.tabData.projectMembers3) || [], openName() || T('(열린 프로젝트)', '(open project)'), true);
            if (gen !== S.gen) return;
            if (mine.length) { S.tasks = mine.slice(); paint(); }
            if (window.dailyScanMyProjects) {
                var r = await window.dailyScanMyProjects('planner', function (ctx) {
                    return { project: ctx.project, rows: myRows(ctx.rows, ctx.ci, ctx.meta, ctx.members3, ctx.project, false) };
                }, function (st) { if (gen === S.gen) { S.progress = st.total ? st.done + ' / ' + st.total : ''; paintHead(); } });
                (r.results || []).forEach(function (g) { if (g && g.rows) mine = mine.concat(g.rows); });
                if ((r.errs || []).length) S.taskErr = T('못 읽은 프로젝트 ' + r.errs.length + '건: ', r.errs.length + ' project(s) unreadable: ') + r.errs[0];
            }
            if (gen === S.gen) S.tasks = mine;
        } catch (e) {
            if (gen === S.gen) { S.taskErr = String((e && e.message) || e); S.tasks = S.tasks || []; }
        }
        if (gen === S.gen) { S.progress = ''; paint(); }
    }

    async function loadNote(gen) {
        S.noteErr = '';
        try {
            if (window.dailyEnsureIdentity) await window.dailyEnsureIdentity();
            var key = window._dailyMyKey ? window._dailyMyKey() : (window._appUserKey || '');
            if (!key) throw new Error(T('NAS 계정 로그인이 필요합니다.', 'NAS login required.'));
            var t = ymd(new Date()), w = weekRange();
            // 이번 주에 내가 적은 날 — 월이 걸치면 두 달
            var months = [ymd(w.mon)]; if (ymd(w.sun).slice(0, 7) !== ymd(w.mon).slice(0, 7)) months.push(ymd(w.sun));
            var prevMonth = ymd(new Date(w.mon.getFullYear(), w.mon.getMonth() - 1, 1));
            var days = {};
            for (var i = 0; i < months.length; i++) {
                var by = await window.dailyLoadMonth(months[i]);
                Object.keys((by && by[key]) || {}).forEach(function (d) { days[d] = true; });
            }
            var doc = days[t] ? await window.dailyLoad(t) : null;
            var last = null;
            if (!doc || !(doc.items || []).length) {
                var prior = Object.keys(days).filter(function (d) { return d < t; }).sort();
                if (!prior.length) {
                    var by2 = await window.dailyLoadMonth(prevMonth);
                    prior = Object.keys((by2 && by2[key]) || {}).filter(function (d) { return d < t; }).sort();
                }
                if (prior.length) { var ld = prior[prior.length - 1]; var lo = await window.dailyLoad(ld); if (lo) last = { date: ld, doc: lo }; }
            }
            if (gen !== S.gen) return;
            S.week = days;
            S.note = { date: t, doc: doc, last: last };
        } catch (e) {
            if (gen === S.gen) { S.noteErr = String((e && e.message) || e); S.note = S.note || { date: ymd(new Date()), doc: null, last: null }; }
        }
        if (gen === S.gen) paint();
    }

    async function loadCards(gen) {
        S.cardErr = '';
        try {
            if (!window.wbSummaries) throw new Error(T('이슈 카드를 쓸 수 없습니다.', 'Issue cards unavailable.'));
            var r = await window.wbSummaries();
            if (gen !== S.gen) return;
            if (r.error) S.cardErr = r.error;
            S.cards = r.rows || [];
            S.cardsPartial = !!r.scanning;
        } catch (e) {
            if (gen === S.gen) { S.cardErr = String((e && e.message) || e); S.cards = S.cards || []; }
        }
        if (gen === S.gen) paint();
    }

    // 내 JIRA — 읽기만. 확인된 계정이 없으면 부르지 않는다(틀린 비밀번호로 두드리면 계정이 잠긴다)
    async function loadJira(gen) {
        var fail = function (msg, login) { var e = new Error(msg); e.login = !!login; throw e; };
        try {
            var st = await (await fetch(C.jiraBase + '/jira/status')).json();
            if (!st || !st.configured || !st.verified) fail(T('JIRA 로그인이 저장·확인돼 있지 않습니다.', 'JIRA login is not set up.'), true);
            if (st.blocked) fail(String(st.blocked), true);
            if (st.reachable === false) fail(T('JIRA 서버에 연결할 수 없습니다.', 'Cannot reach the JIRA server.'));
            if (window.dailyEnsureIdentity) await window.dailyEnsureIdentity();
            var me = window._dailyMyKey ? window._dailyMyKey() : (window._appUserKey || '');
            if (!me) fail(T('NAS 계정 로그인이 필요합니다.', 'NAS login required.'));
            // 한 PC 를 돌려 쓰면 JIRA 계정은 앞사람 것일 수 있다
            if (String(st.user || '').trim().toLowerCase() !== String(me).toLowerCase())
                fail(T('JIRA 계정(' + st.user + ')이 로그인 계정(' + me + ')과 달라 보여주지 않습니다.', 'JIRA account (' + st.user + ') differs from your login (' + me + ').'), true);
            var r = await (await fetch(C.jiraBase + '/jira/search?maxResults=' + C.jiraMax + '&jql=' + encodeURIComponent(C.jiraJql))).json();
            if (!r || !r.ok) fail((r && r.message) || T('JIRA 조회에 실패했습니다.', 'JIRA query failed.'));
            if (gen !== S.gen) return;
            S.jira = r.issues || []; S.jiraTotal = Math.max(r.total || 0, S.jira.length); S.jiraErr = ''; S.jiraLogin = false;
        } catch (e) {
            if (gen !== S.gen) return;
            var m = String((e && e.message) || e);
            if (/Failed to fetch|NetworkError/i.test(m)) m = T('이 PC 의 백엔드에 연결하지 못했습니다.', 'Cannot reach the local backend.');
            S.jira = []; S.jiraTotal = 0; S.jiraErr = m; S.jiraLogin = !!(e && e.login);
        }
        paint();
    }

    window.plannerBoardRefresh = async function () {
        var gen = ++S.gen;
        S.at = Date.now(); S.busy = true;
        paint();
        await Promise.all([loadNote(gen), loadTasks(gen), loadCards(gen), loadJira(gen)]);
        if (gen === S.gen) { S.busy = false; paint(); }
    };

    // ── 그리기 ──────────────────────────────────────────────────────────
    function buckets() {
        var w = weekRange(), t0 = today0().getTime(), list = S.tasks || [];
        var byEnd = function (a, b) { return a.end - b.end || String(a.name).localeCompare(String(b.name)); };
        return {
            due: list.filter(function (x) { return !x.mail && x.end >= t0 && x.end <= w.to; }).sort(byEnd),
            late: list.filter(function (x) { return window._ganttIsOverdue && window._ganttIsOverdue(x.row, x.ci, t0); }).sort(byEnd),
            mail: list.filter(function (x) { return x.mail && x.start >= w.from && x.start <= w.to; }).sort(function (a, b) { return b.start - a.start; })
        };
    }
    function noteLines(doc, key) {
        var out = [];
        ((doc && doc.items) || []).forEach(function (it) {
            var v = String(it[key] || '').trim();
            if (v) out.push({ name: it.name || '', text: v });
        });
        return out;
    }
    function card(id, icon, title, count, body, foot, go) {
        return '<section class="pb-card" id="pb-' + id + '">'
            + '<header class="pb-card-h"' + (go ? ' onclick="' + go + '" title="' + esc(T('눌러서 열기', 'Open')) + '"' : '') + '>'
            + '<i class="ti ti-' + icon + '" aria-hidden="true"></i><span class="pb-card-t">' + esc(title) + '</span>'
            + (count != null ? '<span class="pb-card-n">' + count + '</span>' : '')
            + (go ? '<i class="ti ti-chevron-right pb-card-go" aria-hidden="true"></i>' : '') + '</header>'
            + '<div class="pb-card-b">' + body + '</div>'
            + (foot ? '<footer class="pb-card-f">' + foot + '</footer>' : '')
            + '</section>';
    }
    function empty(msg) { return '<div class="pb-empty">' + esc(msg) + '</div>'; }
    function more(n) { return n > 0 ? '<div class="pb-more">' + esc(T('외 ' + n + '건', '+' + n + ' more')) + '</div>' : ''; }
    function chip(name) {
        var c = window._wbChipColor ? window._wbChipColor('proj:' + name) : null;
        return '<span class="pb-proj" title="' + esc(name) + '"' + (c ? ' style="color:' + c[1] + '; border-color:' + c[1] + ';"' : '') + '>' + esc(name) + '</span>';
    }
    var _rows = [];   // 누를 수 있는 업무 줄
    var _full = true; // 지금 그리는 곳이 크게 보기인가
    function lim(n) { return _full ? C.fullRows : n; }
    function taskRows(list, dateOf, red) {
        if (S.tasks === null) return empty(T('불러오는 중…', 'Loading…'));
        if (!list.length) return empty(T('없습니다.', 'Nothing.'));
        return list.slice(0, lim(C.rows)).map(function (x) {
            var n = _rows.push(x) - 1;
            return '<div class="pb-row' + (x.open ? ' pb-click' : '') + '"' + (x.open ? ' onclick="window._pboardGo(' + n + ')"' : '')
                + ' title="' + esc(x.name + ' — ' + x.project + (x.open ? T(' (누르면 간트 그 줄로)', ' (open in Gantt)') : '')) + '">'
                + '<span class="pb-date' + (red ? ' pb-red' : '') + '">' + esc(dateOf(x)) + '</span>'
                + '<span class="pb-name">' + esc(x.name) + '</span>' + chip(x.project) + '</div>';
        }).join('') + more(list.length - lim(C.rows));
    }
    window._pboardGo = function (n) {
        var x = _rows[n]; if (!x || !x.open) return;
        var ctx = window._nav ? window._nav.capture() : null;   // 간트로 보내니 '돌아가기' 칩을 남긴다
        window.switchTab('gantt');
        setTimeout(function () {
            if (window._aiJumpToRow) window._aiJumpToRow(x.idx);
            if (ctx && window._nav) window._nav.chip(ctx);
        }, 120);
    };

    function noteCard() {
        if (!S.note) return card('note', 'notebook', T('오늘 내 노트', "Today's notes"), null, empty(T('불러오는 중…', 'Loading…')), '', "window.switchTab('daily')");
        var doc = S.note.doc, has = !!(doc && (doc.items || []).length), body = '';
        var sect = function (label, list, red) {
            if (!list.length) return '';
            return '<div class="pb-sec' + (red ? ' pb-red' : '') + '">' + esc(label) + '</div>'
                + list.slice(0, lim(C.rows)).map(function (l) {
                    return '<div class="pb-row" title="' + esc(l.name + ' — ' + l.text) + '"><span class="pb-name"><b>' + esc(l.name) + '</b> ' + esc(l.text) + '</span></div>';
                }).join('') + more(list.length - lim(C.rows));
        };
        if (has) {
            body = sect(T('막힌 일', 'Blockers'), noteLines(doc, 'issue'), true)
                 + sect(T('해야 할 일', 'To do'), noteLines(doc, 'next'))
                 + sect(T('오늘 한 일', 'Done today'), noteLines(doc, 'note'));
            if (!body) body = (doc.items || []).slice(0, C.rows).map(function (it) { return '<div class="pb-row"><span class="pb-name">' + esc(it.name || '') + '</span></div>'; }).join('');
        } else {
            body = empty(T('오늘은 아직 적지 않았습니다.', 'Nothing written today.'));
            if (S.note.last) {
                var prev = sect(T(md(Date.parse(S.note.last.date + 'T00:00:00')) + ' 에 적은 해야 할 일', 'To do from ' + S.note.last.date), noteLines(S.note.last.doc, 'next'))
                         + sect(T('그때 막힌 일', 'Blockers then'), noteLines(S.note.last.doc, 'issue'), true);
                body += prev;
            }
        }
        var err = S.noteErr ? '<div class="pb-err">' + esc(S.noteErr) + '</div>' : '';
        var foot = '<button class="pb-btn" onclick="window._pboardWrite()">✏️ ' + esc(T('내 노트 쓰기', 'Write')) + '</button>' + weekDots();
        return card('note', 'notebook', T('오늘 내 노트', "Today's notes"), has ? doc.items.length : null, err + body, foot, "window.switchTab('daily')");
    }
    function weekDots() {
        var w = weekRange(), days = S.week || {}, t = ymd(new Date()), h = '<span class="pb-week" title="' + esc(T('이번 주 내가 노트를 적은 날', 'Days with notes this week')) + '">';
        for (var i = 0; i < 7; i++) {
            var d = addDays(w.mon, i), k = ymd(d);
            if (i >= C.weekDays && !days[k]) continue;
            h += '<button class="pb-day' + (days[k] ? ' on' : '') + (k === t ? ' today' : '') + '" onclick="window._pboardDay(\'' + k + '\')" title="' + esc(md(d.getTime()) + ' — ' + (days[k] ? T('적음', 'written') : T('없음', 'empty'))) + '">'
               + esc(DOW[window._currentLang === 'en' ? 'en' : 'ko'][d.getDay()]) + '</button>';
        }
        return h + '</span>';
    }
    window._pboardDay = function (k) {
        window._dailyView = 'day';
        window.switchTab('daily');
        window._dailyTabDate = k;
        if (window.dailyRenderTab) window.dailyRenderTab();
    };
    // 화면을 옮기지 않고 창만 연다 — 옮기면 상황판이 좁은 칸이 된다(2026-12-14 사용자 지적)
    window._pboardWrite = function () {
        if (window.dailyOpenModal) window.dailyOpenModal(ymd(new Date()));
    };

    var ST = { '막힘': ['막힘', 'Blocked', 'blocked'], '대기': ['결정·요청', 'Decision', 'decision'], '진행': ['진행 중', 'Active', 'todo'], '완료': ['해결', 'Solved', 'done'] };
    function jiraKeys() { var m = {}; (S.jira || []).forEach(function (i) { m[String(i.key || '').toUpperCase()] = 1; }); return m; }
    /** 손대지 않은 JIRA 자동 카드 — '내 JIRA' 에 이미 보이는 것만 뺀다(조회에 실패하면 아무것도 안 뺀다) */
    function inJiraCard(c, mine) { return !!(c.autoKey && mine[String(c.autoKey).toUpperCase()]); }
    function openCards() {
        var order = { '막힘': 0, '대기': 1, '진행': 2, '완료': 3 };
        var mine = jiraKeys();
        return (S.cards || []).filter(function (c) { return c.status !== '완료' && !inJiraCard(c, mine); })
            .sort(function (a, b) { return (order[a.status] - order[b.status]) || ((b.statusDays || 0) - (a.statusDays || 0)); });
    }
    function cardsCard() {
        var body;
        if (S.cards === null) body = empty(T('불러오는 중…', 'Loading…'));
        else {
            var list = openCards();
            body = (S.cardErr ? '<div class="pb-err">' + esc(S.cardErr) + '</div>' : '')
                + (list.length ? list.slice(0, lim(C.cardRows)).map(function (c) {
                    var s = ST[c.status] || ST['진행'];
                    var col = (window.GANTT_STATUS_COLORS || {})[s[2]] || { color: '#555', bg: '#fff' };
                    var due = c.due ? (c.overdue ? T('기한 지남', 'overdue') : 'D-' + c.dLeft) : (c.statusDays ? T(c.statusDays + '일째', c.statusDays + 'd') : '');
                    return '<div class="pb-row pb-click" onclick="window.wbOpenBundle(\'' + esc(c.id) + '\')" title="' + esc(c.title + (c.lastTodo ? ' — ' + c.lastTodo : '')) + '">'
                        + '<span class="pb-st" style="color:' + col.color + '; background:' + col.bg + '; border-color:' + col.color + ';">' + esc(T(s[0], s[1])) + '</span>'
                        + '<span class="pb-name">' + esc(c.title) + '</span>'
                        + '<span class="pb-date' + (c.overdue ? ' pb-red' : '') + '">' + esc(due) + '</span></div>';
                }).join('') + more(list.length - lim(C.cardRows))
                : empty(T('지켜보는 이슈 카드가 없습니다.', 'No open issue cards.')));
            var mine = jiraKeys(), hid = S.cards.filter(function (c) { return c.status !== '완료' && inJiraCard(c, mine); }).length;
            if (hid) body += '<div class="pb-more pb-hid">' + esc(T('손대지 않은 JIRA 자동 카드 ' + hid + '건은 ‘내 JIRA’에 있습니다.', hid + ' untouched JIRA card(s) are under My JIRA.')) + '</div>';
        }
        return card('cards', 'target', T('이슈 카드', 'Issue cards'), S.cards ? openCards().length : null, body, '', 'window.wbOpen()');
    }

    function shortDate(v) { var t = Date.parse(String(v || '').replace(/([+-]\d\d)(\d\d)$/, '$1:$2')); if (!t) return ''; var d = new Date(t); return (d.getMonth() + 1) + '/' + d.getDate(); }
    function jiraCard() {
        var body, foot = '';
        if (S.jira === null) body = empty(T('불러오는 중…', 'Loading…'));
        else if (S.jiraErr) {
            body = '<div class="pb-err">' + esc(S.jiraErr) + '</div>';
            if (S.jiraLogin) foot = '<button class="pb-btn" onclick="window.openSapLoginSettings && window.openSapLoginSettings(\'saplogin-sec-jira\')">⚙️ ' + esc(T('JIRA 로그인 설정', 'JIRA login')) + '</button>';
        } else if (!S.jira.length) body = empty(T('내 담당 미해결 이슈가 없습니다.', 'No open issues assigned to you.'));
        else {
            var by = {}, names = [];
            S.jira.forEach(function (i) { var k = i.status || '—'; if (!by[k]) { by[k] = 0; names.push(k); } by[k]++; });
            names.sort(function (a, b) { return by[b] - by[a]; });
            var shown = S.jiraAll ? S.jira : S.jira.slice(0, lim(C.jiraRows));
            body = '<div class="pb-jsum">' + names.map(function (n) { return '<span>' + esc(n) + ' <b>' + by[n] + '</b></span>'; }).join('') + '</div>'
                + shown.map(function (i) {
                    var key = String(i.key || '').replace(/[^A-Za-z0-9_-]/g, '');
                    var tip = [i.key + ' ' + (i.summary || ''), [i.status, i.priority, i.issuetype].filter(Boolean).join(' · '),
                               (i.created ? T('생성 ', 'created ') + shortDate(i.created) : '') + (i.updated ? T(' · 변경 ', ' · updated ') + shortDate(i.updated) : '')].filter(Boolean).join('\n');
                    return '<div class="pb-row pb-click" data-pb-jira="' + key + '" onclick="window._jiraOpenIssueModal && window._jiraOpenIssueModal(\'' + key + '\')" title="' + esc(tip) + '">'
                        + '<span class="pb-st jira-st-open">' + esc(i.status || '—') + '</span><span class="pb-key">' + esc(i.key) + '</span>'
                        + '<span class="pb-name">' + esc(i.summary || '') + '</span><span class="pb-date">' + esc(shortDate(i.updated)) + '</span></div>';
                }).join('') + more(S.jiraTotal - shown.length);
            if (S.jira.length > lim(C.jiraRows)) foot = '<button class="pb-btn" data-pb-jira-all onclick="window._pboardJiraAll()">' + esc(S.jiraAll ? T('접기', 'Less') : T('모두 보기', 'Show all')) + '</button>';
        }
        return card('jira', 'bug', T('내 JIRA', 'My JIRA'), S.jira === null || S.jiraErr ? null : S.jiraTotal, body, foot, "window.switchTab('jira')");
    }
    window._pboardJiraAll = function () { S.jiraAll = !S.jiraAll; paint(); };

    function tiles(b) {
        var blocked = openCards().filter(function (c) { return c.status === '막힘'; }).length
            + noteLines(S.note && S.note.doc, 'issue').length;
        var decide = openCards().filter(function (c) { return c.status === '대기'; }).length;
        var tile = function (id, label, n, tone, to) {
            return '<button class="pb-tile' + (n ? ' pb-' + tone : '') + '" data-pb-tile="' + id + '" onclick="window._pboardFocus(\'' + to + '\')">'
                + '<span class="pb-tile-n">' + (n == null ? '…' : n) + '</span><span class="pb-tile-l">' + esc(label) + '</span></button>';
        };
        var ready = S.tasks !== null;
        return '<div class="pb-tiles">'
            + tile('blocked', T('막힌 것', 'Blocked'), S.cards === null && !S.note ? null : blocked, 'bad', blocked && openCards().some(function (c) { return c.status === '막힘'; }) ? 'cards' : 'note')
            + tile('decide', T('결정·요청', 'Decisions'), S.cards === null ? null : decide, 'ask', 'cards')
            + tile('due', T('이번 주 마감', 'Due this week'), ready ? b.due.length : null, 'info', 'due')
            + tile('late', T('지연', 'Overdue'), ready ? b.late.length : null, 'bad', 'late')
            + tile('mail', T('메일 업무', 'Mail'), ready ? b.mail.length : null, 'info', 'mail')
            + tile('jira', T('내 JIRA', 'My JIRA'), S.jira === null ? null : (S.jiraErr ? '–' : S.jiraTotal), S.jiraErr ? 'none' : 'info', 'jira')
            + '</div>';
    }
    window._pboardFocus = function (id) {
        var el = document.getElementById('pb-' + id); if (!el) return;
        el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
        el.classList.add('pb-flash');
        setTimeout(function () { el.classList.remove('pb-flash'); }, 1400);
    };

    function headText() {
        var t = today0();
        var s = (t.getMonth() + 1) + T('월 ', '/') + t.getDate() + T('일 (', ' (') + DOW[window._currentLang === 'en' ? 'en' : 'ko'][t.getDay()] + ')';
        if (S.progress) s += ' · ' + T('프로젝트 읽는 중 ', 'reading ') + S.progress;
        else if (S.busy) s += ' · ' + T('불러오는 중', 'loading');
        return s;
    }
    function paintHead() { var el = document.getElementById('pb-date-label'); if (el) el.textContent = headText(); }

    function paint() {
        paintHead();
        var full = document.getElementById('planner-board-page'), side = document.getElementById('pb-rail-body');
        var page = isActive() ? full : (railOpen() ? side : null);
        if (!page) return;
        // 같은 id 가 두 벌 생기지 않게 안 쓰는 쪽은 비운다
        if (page === full && side) side.innerHTML = '';
        if (page === side && full) full.innerHTML = '';
        var b = buckets();
        _rows = []; _full = page === full;
        var top = page.scrollTop;
        var lateFoot = b.late.length ? '<button class="pb-btn" onclick="window.openOverdueCleanup()">🧹 ' + esc(T('밀린 업무 정리', 'Clean up')) + '</button>' : '';
        page.innerHTML = tiles(b)
            + (S.taskErr ? '<div class="pb-err">⚠️ ' + esc(S.taskErr) + '</div>' : '')
            + '<div class="pb-grid">'
            + noteCard()
            + cardsCard()
            + card('due', 'calendar-due', T('이번 주 마감', 'Due this week'), S.tasks === null ? null : b.due.length, taskRows(b.due, function (x) { return md(x.end); }), '', "window.switchTab('weekly')")
            + card('late', 'alarm', T('지연', 'Overdue'), S.tasks === null ? null : b.late.length,
                   taskRows(b.late.slice().reverse(), function (x) { return md(x.end); }, true), lateFoot, '')
            + card('mail', 'mail', T('이번 주 들어온 메일 업무', 'Mail tasks this week'), S.tasks === null ? null : b.mail.length,
                   taskRows(b.mail, function (x) { return md(x.start); }), '', "window.switchTab('psummary')")
            + jiraCard()
            + '</div>';
        page.scrollTop = top;
    }
    window._pboardPaint = paint;

    // ── 왼쪽 칸 ─────────────────────────────────────────────────────────
    var RAIL_KEY = 'gantt_pb_rail_v1', _forced = false;
    function userClosed() { try { return localStorage.getItem(RAIL_KEY) === 'closed'; } catch (e) { return false; } }
    function setClosed(v) { try { localStorage.setItem(RAIL_KEY, v ? 'closed' : 'open'); } catch (e) { /* 기억만 못 한다 */ } }
    function railTab() { var p = document.querySelector('.tab-panel.active'), t = p ? p.id.replace(/^tab-/, '') : ''; return C.railTabs.indexOf(t) >= 0 ? t : ''; }
    function railOpen() { var r = document.getElementById('pb-rail'); return !!(r && r.style.display !== 'none' && !r.classList.contains('pb-rail-min')); }
    function setPad(main, v) {
        if (main.style.paddingLeft === v) return;
        main.style.paddingLeft = v;
        try { window.dispatchEvent(new Event('resize')); } catch (e) { /* 옛 브라우저 */ }   // 표들이 폭을 다시 재게
    }
    function railNav() {
        var P = window._planner, el = document.getElementById('pb-rail-nav');
        if (!P || !el) return;
        var cur = P.current();
        el.innerHTML = P.items().filter(function (k) { return k !== 'planner'; }).map(function (k) {
            return '<button type="button" class="pb-rail-view' + (k === cur ? ' on' : '') + '" data-pb-view="' + k + '">' + P.labelHtml(k) + '</button>';
        }).join('');
        Array.prototype.forEach.call(el.querySelectorAll('[data-pb-view]'), function (b) {
            b.onclick = function () { P.pick(b.getAttribute('data-pb-view')); };
        });
    }
    function railMake(main) {
        var el = document.createElement('aside');
        el.id = 'pb-rail';
        el.innerHTML = '<div class="pb-rail-h"><button type="button" class="pb-rail-title" data-pb-full></button>'
            + '<button type="button" class="pb-rail-fold" data-pb-fold></button></div>'
            + '<div id="pb-rail-nav" class="pb-rail-nav"></div><div id="pb-rail-body" class="pb-rail-body"></div>';
        main.appendChild(el);
        el.querySelector('[data-pb-full]').onclick = function () { window.switchTab('planner'); };
        el.querySelector('[data-pb-fold]').onclick = function () {
            var closed = !el.classList.contains('pb-rail-min');
            setClosed(closed); _forced = !closed; syncRail();
        };
        return el;
    }
    function syncRail() {
        var main = document.getElementById('app-main'); if (!main) return;
        var el = document.getElementById('pb-rail');
        if (!railTab()) { if (el) el.style.display = 'none'; setPad(main, ''); return; }
        if (!el) el = railMake(main);
        var right = parseFloat(main.style.paddingRight) || 0;
        var narrow = main.clientWidth - right - C.railW < C.railMinContent;
        var open = !userClosed() && (!narrow || _forced);
        var wide = open && main.clientWidth - right - C.railWide >= C.railWideContent;
        var was = railOpen();
        el.style.display = '';
        el.classList.toggle('pb-rail-min', !open);
        el.classList.toggle('pb-rail-wide', wide);
        var full = el.querySelector('[data-pb-full]'), fold = el.querySelector('[data-pb-fold]');
        full.textContent = T('상황판', 'Board') + (open ? ' ›' : '');
        full.title = T('상황판 크게 보기', 'Open the full board');
        fold.textContent = open ? '«' : '»';
        fold.title = open ? T('상황판 칸 접기', 'Hide the board column') : T('상황판 칸 펴기', 'Show the board column');
        setPad(main, (open ? (wide ? C.railWide : C.railW) : C.railMinW) + 'px');
        railNav();
        if (open && !was) window.plannerBoardOnShown();
    }
    window._pboardSyncRail = syncRail;

    // ── 기본 보기: 상황판 + 오른쪽 이슈 카드 창 ─────────────────────────
    var CARDS_KEY = 'gantt_pb_cards_v1', _wbHere = false, _wbAuto = false, _quiet = false;
    function cardsOpen() { var m = document.getElementById('wb-modal'); return !!m && m.style.display !== 'none' && !m.classList.contains('page-parked'); }
    function cardsClosedByUser() { try { return localStorage.getItem(CARDS_KEY) === 'closed'; } catch (e) { return false; } }
    function rememberCards(v) { try { localStorage.setItem(CARDS_KEY, v); } catch (e) { /* 기억만 못 한다 */ } }
    function autoCards() {
        var main = document.getElementById('app-main');
        if (!main || !isActive() || !window.wbOpen || cardsOpen() || cardsClosedByUser()) return;
        if (main.clientWidth < C.cardsAutoMin) return;
        _quiet = true;
        Promise.resolve(window.wbOpen()).catch(function (e) { console.warn('[planner-board]', e); });
        _quiet = false;
        _wbHere = true; _wbAuto = true;
        var m = document.getElementById('wb-modal');   // 사람이 손대면 '내가 연 창' 으로 본다
        if (m && !m.dataset.pbHook) { m.dataset.pbHook = '1'; m.addEventListener('pointerdown', function () { _wbAuto = false; }, true); }
    }
    if (typeof window.wbOpen === 'function') {
        var _wbo = window.wbOpen;
        window.wbOpen = function () {
            if (!_quiet && isActive()) { _wbHere = true; _wbAuto = false; rememberCards('open'); }
            return _wbo.apply(this, arguments);
        };
    }
    if (typeof window.wbClose === 'function') {
        var _wbc = window.wbClose;
        window.wbClose = function () {
            if (!_quiet && isActive()) rememberCards('closed');
            _wbHere = false; _wbAuto = false;
            return _wbc.apply(this, arguments);
        };
    }
    /** 상황판을 떠날 때 — 노트·주간·캘린더·리뷰로 가면 닫아 자리를 낸다. 그 밖(간트 등)은 저절로 연 것만 닫는다 */
    function leaveCards(to) {
        if (to === 'planner' || !_wbHere || !cardsOpen()) return;
        if (!_wbAuto && C.railTabs.indexOf(to) < 0) return;
        _quiet = true; window.wbClose(); _quiet = false;
    }

    window.plannerBoardOnShown = function () {
        if (!S.at || Date.now() - S.at > C.staleMs || (window._appUserKey || '') !== S.user) { S.user = window._appUserKey || ''; window.plannerBoardRefresh(); }
        else paint();
    };

    if (typeof window.switchTab === 'function') {
        var _sw = window.switchTab;
        window.switchTab = function (tabName) {
            var r = _sw.apply(this, arguments);
            try { leaveCards(tabName); syncRail(); if (tabName === 'planner') { window.plannerBoardOnShown(); autoCards(); } else if (railOpen()) paint(); }
            catch (e) { console.warn('[planner-board]', e); }
            return r;
        };
    }
    // 프로젝트를 열면(다른 프로젝트로 바꾸면) 보이는 상황판을 다시 읽는다
    if (typeof window.populateTabData === 'function') {
        var _pop = window.populateTabData, _popT = null;
        window.populateTabData = function () {
            var r = _pop.apply(this, arguments);
            S.at = 0; clearTimeout(_popT);
            _popT = setTimeout(function () { if (isActive() || railOpen()) window.plannerBoardOnShown(); }, 500);
            return r;
        };
    }
    // 노트를 고치고 닫으면 왼쪽 칸도 새 내용으로
    if (typeof window.dailyCloseModal === 'function') {
        var _dc = window.dailyCloseModal;
        window.dailyCloseModal = function () { var r = _dc.apply(this, arguments); S.at = 0; if (isActive() || railOpen()) window.plannerBoardOnShown(); return r; };
    }
    var _rz = null;
    window.addEventListener('resize', function () { clearTimeout(_rz); _rz = setTimeout(syncRail, 80); });
    (function () { var m = document.getElementById('app-main'); if (m) new MutationObserver(function () { setTimeout(syncRail, 200); }).observe(m, { attributes: true, attributeFilter: ['class'] }); })();
    // js/23 의 마지막 탭 복원은 이 파일보다 먼저 돌았다 — 상황판이 열려 있으면 우선 빈 틀을 그리고, 로그인·저장소가 준비될 시간을 둔 뒤 읽는다
    if (isActive()) paint();
    setTimeout(function () { syncRail(); if ((isActive() || railOpen()) && !S.at) window.plannerBoardOnShown(); autoCards(); }, 4000);
})();
