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
// ■ 🪟 [2026-12-14 사용자 결정 "일일 노트·주간 정리·캘린더·프로젝트 리뷰·이슈 카드 페이지를 모달로"] 상황판만 화면이고
//    나머지는 **이슈 카드처럼 진짜 창**(끌기·크기조절·최소화·✕, 처음엔 오른쪽 여백 맞춤)으로 연다. 그 탭 패널을 통째로
//    창 안으로 옮겨 담고(`#tab-…` 선택자·각 화면 코드는 그대로), 닫거나 다른 화면으로 가면 제자리에 돌려놓는다.
//    창이 열린 동안 화면은 상황판이다. 프로젝트 탭 줄은 상황판(뒤 화면)에만 있고 창 안엔 없다.
// ■ 🏠 기본 보기 = 상황판 + 오른쪽 이슈 카드 창. 사람이 상황판에서 닫으면 기억해 안 연다(`gantt_pb_cards_v1`).
(function () {
    'use strict';

    var C = window.PLANNER_BOARD = window.PLANNER_BOARD || {
        rows: 30,             // 카드 한 장에 보이는 업무 줄 수(나머지는 '외 N건') — 카드 안에서 스크롤
        cardRows: 30,         // 이슈 카드 줄 수
        jiraRows: 30,         // 내 JIRA 줄 수('모두 보기'로 펼친다)
        jiraMax: 50,          // 한 번에 받는 이슈 수
        jiraJql: 'assignee = currentUser() AND resolution = Unresolved ORDER BY updated DESC',
        // 🪐 [2026-12-15 사용자 요청] JIRA 카드 거르기 '내 담당 / 프로젝트 전체' — 프로젝트 전체 = 보고 있는 프로젝트에 등록된 JIRA 코드의 이슈(담당자 무관)
        jiraProjJql: 'project in ({codes}) AND resolution = Unresolved ORDER BY updated DESC',
        jiraProjJqlPeriod: 'project in ({codes}) AND updated >= "{from}" AND updated <= "{to} 23:59" ORDER BY updated DESC',
        jiraProjMax: 200,
        jiraBase: 'http://127.0.0.1:5000',
        paneTabs: ['daily', 'weekly', 'calendar', 'psummary', 'jira'],   // 창으로 여는 화면
        asWindow: true,       // false 면 예전처럼 전체 화면(헤더 맞춤 시험용)
        cardsAutoMin: 1500,   // 본문 폭이 이 이상일 때만 상황판에서 이슈 카드 창을 같이 연다
        staleMs: 600000,      // 화면에 들어올 때만 — 이보다 오래됐으면 다시 읽는다(팀원이 저장한 것). 반복해 읽지 않는다
        changeDelayMs: 3000,  // 저장 알림을 모았다가 바뀐 부분만 다시 읽기까지
        weekDays: 5,          // '이번 주 노트' 칸 수(월~금). 주말에 적은 날이 있으면 그 날도 보인다
        jiraJqlOther: 'assignee = "{who}" AND resolution = Unresolved ORDER BY updated DESC',   // 다른 사람 상황판 — 계정 id = JIRA 아이디
        jiraJqlPeriod: 'assignee = {who} AND updated >= "{from}" AND updated <= "{to} 23:59" ORDER BY updated DESC',   // 기간을 고르면 그 동안 바뀐 것(해결 포함)
        noteDays: 120,        // 기간 보기에서 노트를 읽는 날 수 상한(최근 것부터)
        noteFindDays: 30      // 업무 줄을 눌렀을 때 그 업무가 적힌 노트를 찾는 날 수 상한(최근 것부터)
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
    var S = { gen: 0, at: 0, seen: {}, busy: false, tasks: null, taskErr: '', progress: '', note: null, noteErr: '', week: null, cards: null, cardErr: '', jira: null, jiraErr: '', jiraTotal: 0, jiraLogin: false, jiraAll: false,
              jp: null, jpTotal: 0, jpErr: '', jpBad: [], jpCodes: [],
              sel: '', selFor: '', selDoc: null, pj: null };   // jp = 프로젝트 전체 이슈, sel = 노트 카드에서 고른 날(오늘이면 빈 값)
    window._pboardState = function () { return S; };

    // ── 누구의 상황판인가 ────────────────────────────────────────────────
    // 👀 [2026-12-14 사용자 요청 "타 사용자 상황판 열람"] `S.who` = 그 사람 계정('' = 나). **읽기만** — 쓰기 단추는 숨긴다.
    //    고른 사람은 기억하지 않는다(다시 켜면 늘 내 상황판). 판정은 새로 안 만든다 — 같은 `_dailyIsMine` 에 그 사람 이름을 준다.
    S.who = '';
    function myKeyNow() { return String((window._dailyMyKey ? window._dailyMyKey() : '') || window._appUserKey || '').toLowerCase(); }
    function roster() { return (window._dailyRoster ? window._dailyRoster() : []) || []; }
    // 👥 [2026-12-21 사용자 지적 "전체가 없는데"] S.who = '*' = 팀 전원(읽기만) — 업무·노트·지속 업무·이슈 카드를 모두 합쳐 보인다
    var ALL = '*';
    function isAll() { return S.who === ALL; }
    function team() { return roster().filter(function (m) { return m && m.key && m.active !== false; }); }
    function teamKeys() { return team().map(function (m) { return String(m.key); }); }
    function nameOfKey(k) { var m = roster().filter(function (x) { return x && String(x.key || '').toLowerCase() === String(k || '').toLowerCase(); })[0]; return (m && m.name) || k; }
    /** 그 달 노트 목록에서 그 사람(전체면 팀 전원)이 적은 날 */
    function daysOf(by, key) {
        if (key !== ALL) return (by && by[key]) || {};
        var out = {}; teamKeys().forEach(function (k) { Object.keys((by && by[k]) || {}).forEach(function (d) { out[d] = true; }); }); return out;
    }
    /** 그 날 노트 — 전체면 그 날 적은 사람 것을 모두 읽어 항목에 적은 사람(_by)을 붙여 합친다 */
    async function loadDoc(d, key) {
        if (key !== ALL) return window.dailyLoad(d, key);
        var by = await window.dailyLoadMonth(d), keys = teamKeys().filter(function (k) { return by && by[k] && by[k][d]; });
        var docs = await Promise.all(keys.map(function (k) { return window.dailyLoad(d, k).then(function (o) { return { k: k, o: o }; }, function () { return { k: k, o: null }; }); }));
        var items = [];
        docs.forEach(function (r) { ((r.o && r.o.items) || []).forEach(function (it) { var c = Object.assign({}, it); c._by = nameOfKey(r.k); c._byKey = r.k; items.push(c); }); });
        return items.length ? { date: d, items: items } : null;
    }
    function byTag(it) { return it && it._by ? '<span class="pb-tag" style="background:#eef2f7; color:#444;">' + esc(it._by) + '</span>' : ''; }
    function whoEntry() {
        if (isAll()) return { key: ALL, name: T('전체', 'All'), aliases: [] };
        return roster().filter(function (m) { return m && String(m.key || '').toLowerCase() === S.who.toLowerCase(); })[0] || { key: S.who, name: '', aliases: [] };
    }
    function whoName() { return whoEntry().name || S.who; }
    function whoNames() {
        if (isAll()) {
            var o = {};
            team().forEach(function (m) { [m.key, m.name].concat(m.aliases || []).forEach(function (n) { n = String(n || '').trim().toLowerCase(); if (n) o[n] = 1; }); });
            return o;
        }
        var m = whoEntry(), out = {};
        [m.key, m.name].concat(m.aliases || []).forEach(function (n) { n = String(n || '').trim().toLowerCase(); if (n) out[n] = 1; });
        return out;
    }
    function paintPeriod() {
        var b = document.getElementById('pb-period'); if (!b) return;
        b.textContent = '📅 ' + (_period.mode === 'seg' ? T('개발 구간', 'Stage') : periodName()) + ' ▾';
    }
    function setPeriod(next) {
        closePop();
        _period = next;
        S.note = null; S.ledger = null; S.week = null; S.sel = ''; S.selDoc = null; S.jira = null; S.jiraTotal = 0; S.jiraAll = false; S.jp = null;
        paintPeriod();
        window.plannerBoardRefresh();
    }
    window._pboardPeriod = function (ev, el) {
        if (ev) ev.stopPropagation();
        closePop();
        if (!window._pickDropdown) return;
        var items = PERIODS.map(function (p) { return { id: p[0], label: T(p[1], p[2]) }; });
        items.push({ id: 'custom', label: T('직접 고르기…', 'Custom range…') }, { id: 'seg', label: T('개발 구간 고르기…', 'Development stage…') });
        window._pickDropdown(null, el, items, _period.mode, function (id) {
            if (id === 'custom') return window._pboardCustom(el);
            if (id === 'seg') return window._pboardSeg(el);
            setPeriod({ mode: id });
        });
    };
    function closePop() { var p = document.getElementById('pb-pop'); if (p) p.remove(); }
    function openPop(anchor, html, width) {
        closePop();
        var pop = document.createElement('div');
        pop.id = 'pb-pop'; pop.className = 'row-action-popup';
        pop.style.cssText = 'display:block; width:' + width + 'px; max-width:92vw; max-height:70vh; overflow-y:auto; padding:10px;';
        pop.innerHTML = html;
        pop.addEventListener('click', function (e) { e.stopPropagation(); });
        document.body.appendChild(pop);
        var a = anchor.getBoundingClientRect();
        pop.style.left = Math.max(4, Math.min(a.left, window.innerWidth - pop.offsetWidth - 8)) + 'px';
        pop.style.top = (a.bottom + 4) + 'px';
        return pop;
    }
    var popFoot = '<div class="pb-pl-f"><button type="button" class="pb-btn" data-pp="apply">' + '적용' + '</button><button type="button" class="pb-btn" data-pp="close">' + '닫기' + '</button></div>';
    window._pboardCustom = function (anchor) {
        var r = _period.mode === 'custom' || _period.mode === 'seg' ? range() : weekRange();
        var box = function (id, v) { return '<input type="text" id="' + id + '" class="pb-date-in" readonly value="' + ymd(new Date(v)) + '" onclick="window.showGenericCalendar && window.showGenericCalendar(this)">'; };
        var pop = openPop(anchor, '<div class="pb-pp-row">' + box('pb-from', r.from) + '<span>~</span>' + box('pb-to', r.to) + '</div>' + popFoot, 270);
        pop.addEventListener('click', function (e) {
            var act = e.target.getAttribute && e.target.getAttribute('data-pp');
            if (act === 'close') return closePop();
            if (act !== 'apply') return;
            var a = Date.parse(document.getElementById('pb-from').value + 'T00:00:00'), b = Date.parse(document.getElementById('pb-to').value + 'T00:00:00');
            if (!a || !b) { if (window.showToast) window.showToast(T('날짜를 확인하세요.', 'Check the dates.'), 'warning'); return; }
            setPeriod({ mode: 'custom', from: Math.min(a, b), to: addDays(new Date(Math.max(a, b)), 1).getTime() - 1 });
        });
    };
    /** 개발 구간 — 단계 칩 둘(시작·끝)을 누른다. 하나만 고르면 다음 단계 전날까지. 처음엔 오늘이 든 구간 */
    window._pboardSeg = function (anchor) {
        var names = Object.keys(S.ms || {}).filter(function (p) { return S.ms[p].length; }).sort();
        if (!names.length) { if (window.showToast) window.showToast(T('개발 단계(간트 0레벨)에 날짜가 있는 프로젝트가 없습니다. 읽는 중이면 잠시 뒤 다시 누르세요.', 'No project has dated level-0 stages yet.'), 'warning', 6000); return; }
        var cur = openName(), proj = _period.mode === 'seg' && S.ms[_period.project] ? _period.project : (names.indexOf(cur) >= 0 ? cur : names[0]);
        var a = -1, b = -1;
        var preset = function () {
            var l = S.ms[proj], t = today0().getTime(), i = 0;
            l.forEach(function (m, k) { if (m.at <= t) i = k; });
            a = i; b = -1;
        };
        preset();
        var span = function () {
            var l = S.ms[proj], s = l[a], e = b >= 0 ? l[b] : null, next = l[a + 1];
            var to = e ? e.at : (next ? Math.max(s.at, addDays(new Date(next.at), -1).getTime()) : Math.max(s.end, today0().getTime()));
            return { from: s.at, to: addDays(new Date(to), 1).getTime() - 1, label: s.name + (e ? ' → ' + e.name : (next ? ' → ' + next.name : ' →')) };
        };
        var pop = openPop(anchor, '', 460);
        var draw = function () {
            var l = S.ms[proj], sp = span();
            pop.innerHTML = (names.length > 1 ? '<div class="pb-pp-row">' + names.map(function (p) { return '<button type="button" class="pb-grp' + (p === proj ? ' on' : '') + '" data-pp="p" data-v="' + esc(p) + '">' + esc(p) + '</button>'; }).join('') + '</div>' : '<div class="pb-sec">' + esc(proj) + '</div>')
                + '<div class="pb-pp-row">' + l.map(function (m, i) {
                    var on = i === a || i === b, mid = b >= 0 && i > a && i < b;
                    return '<button type="button" class="pb-stage' + (on ? ' on' : (mid ? ' mid' : '')) + '" data-pp="s" data-v="' + i + '">' + esc(m.name) + '<em>' + sm(m.at) + '</em></button>';
                }).join('') + '</div>'
                + '<div class="pb-sec">' + esc(sp.label) + ' · ' + sm(sp.from) + '~' + sm(sp.to) + '</div>' + popFoot;
        };
        draw();
        pop.addEventListener('click', function (e) {
            var el = e.target.closest ? e.target.closest('[data-pp]') : null; if (!el) return;
            var act = el.getAttribute('data-pp'), v = el.getAttribute('data-v');
            if (act === 'close') return closePop();
            if (act === 'p') { proj = v; preset(); return draw(); }
            if (act === 's') {
                var i = +v;
                if (b >= 0 || a < 0 || i <= a) { a = i; b = -1; } else b = i;
                return draw();
            }
            var sp = span();
            setPeriod({ mode: 'seg', from: sp.from, to: sp.to, label: sp.label, project: proj });
        });
    };

    function paintScope() {
        var b = document.getElementById('pb-scope'); if (!b) return;
        var n = (scopeNames() || []).length;
        b.textContent = '📁 ' + (curScope().mode === 'one' ? curScope().name : curScope().mode === 'open' ? T('열린 프로젝트 ' + n, 'Open ' + n) : T('모든 프로젝트', 'All projects')) + ' ▾';
    }
    function setScope(next) {
        if (_view === 'proj') { _pjScope = next; S.team = null; paintScope(); window.plannerBoardRefresh(); return; }
        _scope = next; writeJson(SCOPE_KEY, _scope);
        S.tasks = null; S.taskErr = ''; S.jiraAll = false; S.jp = null;
        paintScope();
        window.plannerBoardRefresh();
    }
    window._pboardScope = function (ev, el) {
        if (ev) ev.stopPropagation();
        closePop();
        if (!window._pickDropdown) return;
        window._pickDropdown(null, el, [
            { id: 'open', label: T('열려 있는 프로젝트만', 'Open projects only'), sub: String(openSheetNames().length) },
            { id: 'all', label: S.who || _view === 'proj' ? T('모든 프로젝트', 'All projects') : T('내 모든 프로젝트', 'All my projects') }
        ], curScope().mode, function (id) { setScope({ mode: id }); });
    };
    function paintWho() {
        var b = document.getElementById('pb-who'), ro = document.getElementById('pb-ro'), proj = _view === 'proj';
        if (b) b.textContent = '👤 ' + (proj ? pjWhoLabel() : S.who ? whoName() : T('나', 'Me')) + ' ▾';
        if (ro) ro.textContent = !proj && S.who ? T('보기 전용', 'Read only') : '';
    }
    window._pboardPick = async function (ev, el) {
        if (ev) ev.stopPropagation();
        try { if (window.dailyEnsureIdentity) await window.dailyEnsureIdentity(); if (window.dailyLoadRoster) await window.dailyLoadRoster(); }
        catch (e) { console.warn('[planner-board] 명단', e); }
        var me = myKeyNow();
        var list = roster().filter(function (m) { return m && m.key && m.active !== false && String(m.key).toLowerCase() !== me; })
            .map(function (m) { return { id: m.key, label: m.name || m.key }; })
            .sort(function (a, b) { return a.label < b.label ? -1 : 1; });
        if (!list.length && window.showToast) window.showToast(T('명단에 다른 사람이 없습니다(주소록의 팀·메일 확인).', 'No one else on the roster.'), 'warning');
        if (_view === 'proj') {   // 🚦 프로젝트 현황의 사람은 거르기
            if (window._pickDropdown) window._pickDropdown(null, el, [{ id: '', label: T('전체', 'All') }, { id: 'me', label: T('나', 'Me') }].concat(list), _pjWho, function (id) { _pjWho = id || ''; _whoWas = null; paint(); });
            return;
        }
        if (window._pickDropdown) window._pickDropdown(null, el, [{ id: ALL, label: T('전체', 'All') }, { id: '', label: T('나', 'Me') }].concat(list), S.who, window._pboardSetWho);
    };
    window._pboardSetWho = function (key) {
        key = String(key || '');
        if (key === S.who) return;
        S.who = key;
        S.note = null; S.week = null; S.sel = ''; S.selDoc = null; S.tasks = null; S.cards = null; S.jira = null; S.jiraTotal = 0; S.jiraAll = false; S.jp = null;
        S.noteErr = ''; S.taskErr = ''; S.cardErr = ''; S.jiraErr = ''; S.ledgerErr = '';
        paintWho();
        window.plannerBoardRefresh();
        if (activeName() === 'daily') { defaultWho(); if (window.dailyRenderTab) window.dailyRenderTab(); }
        // 옆의 이슈 카드 창도 같은 사람으로 — 나로 돌아올 땐 닫혀 있어도 되돌린다(다음에 열 때 남의 카드가 안 뜨게)
        if ((cardsOpen() || !key) && document.getElementById('wb-modal') && window._wbWho) window._wbWho(key === ALL ? '' : key);
    };

    function isActive() { var p = document.getElementById('tab-planner'); return !!(p && p.classList.contains('active')); }
    function defaultWho() { if (window.dailyDefaultWho) window.dailyDefaultWho(isAll() ? '' : (S.who || myKeyNow())); }

    // ── 어느 프로젝트를 볼까 ─────────────────────────────────────────────
    // 📁 [2026-12-14 사용자 요청] 열려 있는 프로젝트만 / 골라서 / 내 모든 프로젝트 — 숫자 칸·카드 6장이 같이 따른다(이 PC 기억)
    var SCOPE_KEY = 'gantt_pb_scope_v1', FOLD_KEY = 'gantt_pb_fold_v1';
    function readJson(k, d) { try { return JSON.parse(localStorage.getItem(k)) || d; } catch (e) { return d; } }
    function writeJson(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* 기억만 못 한다 */ } }
    var _scope = readJson(SCOPE_KEY, { mode: 'all' });
    if (_scope.mode !== 'open') _scope = { mode: 'all' };   // ✂️ [2026-12-15 사용자 결정] '프로젝트 골라 보기' 삭제 — 그걸로 기억된 범위는 '모든'
    var _fold = readJson(FOLD_KEY, {});
    function bare(n) { return String(n || '').replace(/\.json$/i, '').trim(); }
    function openSheetNames() {
        var out = [];
        (window._sheets || []).forEach(function (x) { var n = bare(x && x.fileName); if (n && out.indexOf(n) < 0) out.push(n); });
        var cur = openName(); if (cur && out.indexOf(cur) < 0) out.push(cur);
        return out;
    }
    /** 지금 고른 범위의 프로젝트 이름들 — null = 전부 */
    // 🚦 [2026-12-15 사용자 "기본 보기는 나, 열린 프로젝트로"] 프로젝트 현황은 범위를 따로 두고 늘 '나 · 열린 프로젝트' 로 시작한다(기억 안 함)
    var _pjScope = { mode: 'open' };
    function curScope() { return _view === 'proj' ? _pjScope : _scope; }
    function scopeNames() { if (curScope().mode === 'one') return [curScope().name]; return curScope().mode === 'open' ? openSheetNames() : null; }
    function inScope(p) {
        if (_period.mode === 'seg') return bare(p) === _period.project;   // 개발 구간은 그 프로젝트의 것
        var l = scopeNames(); return !l || l.indexOf(bare(p)) >= 0;
    }
    function filtered() { return !!scopeNames() || _period.mode === 'seg'; }

    // ── 언제를 볼까 ─────────────────────────────────────────────────────
    // 📅 [2026-12-14 사용자 요청] 기본은 오늘·이번 주. 기간(지난 주~전체)이나 개발 구간(간트 0레벨 마일스톤 사이)을 골라 누적으로 본다.
    //    고른 기간은 기억하지 않는다 — 다시 켜면 늘 이번 주
    var _period = { mode: 'week' };
    // 📊 [2026-12-14 사용자 "상황판하고 엮어서"] 무엇을 볼까 — 내 할 일 / 프로젝트 현황(js/116). 이 PC 기억
    var VIEW_KEY = 'gantt_pb_view_v1';
    var _view = (function () { try { return localStorage.getItem(VIEW_KEY) === 'proj' ? 'proj' : 'mine'; } catch (e) { return 'mine'; } })();
    // 🚦 [2026-12-15 사용자 "전체 프로젝트이니까 담당자도 전체 · 담당자 구분 · 고객사 구분"] 프로젝트 현황의 사람 거르기와 묶음
    var _whoWas = null;  // 고리로 들어오며 풀어 둔 사람 거르기(메뉴로 들어오면 되돌린다)
    var _pjWho = 'me';   // '' = 전체, 'me' = 나, 그 밖 = 명단의 계정
    var GROUP_KEY = 'gantt_pj_group_v1';
    var GROUPS = [['pm', '담당자', 'Owner'], ['customer', '고객사', 'Customer'], ['none', '없음', 'None']];
    var _pjGroup = (function () { try { var v = localStorage.getItem(GROUP_KEY); return v === 'customer' || v === 'none' ? v : 'pm'; } catch (e) { return 'pm'; } })();
    function groupLabel() { var g = GROUPS.filter(function (x) { return x[0] === _pjGroup; })[0] || GROUPS[0]; return T(g[1], g[2]); }
    window._pboardGroup = function (ev, el) {
        if (ev) ev.stopPropagation();
        closePop();
        if (!window._pickDropdown) return;
        window._pickDropdown(null, el, GROUPS.map(function (g) { return { id: g[0], label: T(g[1], g[2]) }; }), _pjGroup, function (id) {
            _pjGroup = id;
            try { localStorage.setItem(GROUP_KEY, id); } catch (e) { /* 기억만 못 한다 */ }
            paint();
        });
    };
    function pjEntry() {
        var key = _pjWho === 'me' ? myKeyNow() : String(_pjWho).toLowerCase();
        return roster().filter(function (m) { return m && String(m.key || '').toLowerCase() === key; })[0] || { key: key, name: '', aliases: [] };
    }
    function pjWhoLabel() { return !_pjWho ? T('전체', 'All') : _pjWho === 'me' ? T('나', 'Me') : (pjEntry().name || _pjWho); }
    /** 고른 사람의 이름들(소문자) — null = 전체 */
    function pjNames() {
        if (!_pjWho) return null;
        var m = pjEntry(), out = {};
        [m.key, m.name].concat(m.aliases || []).forEach(function (n) { n = String(n || '').trim().toLowerCase(); if (n) out[n] = 1; });
        return out;
    }
    /** 한 프로젝트의 현황 재료 — 요약 · PM · 고객사 · 이름이 오른 사람들 */
    function statusEntry(project, rows, ci, meta, members3, entry, jira) {
        meta = meta || {}; entry = entry || {};
        var owners = {};
        var add = function (v) {
            (window._addrSplitNames ? window._addrSplitNames(v) : String(v || '').split(',')).forEach(function (x) { x = String(x || '').trim().toLowerCase(); if (x) owners[x] = 1; });
        };
        add(entry.assignee);
        var roles = rolesOf(meta);
        Object.keys(roles).forEach(function (k) { add(roles[k]); });
        (members3 || []).forEach(function (m) { if (m) add(m.name); });
        var name = bare(project);
        return { project: name, digest: window._projStatus.digest(rows, ci), jira: jira || [], owners: Object.keys(owners), meta: roles, members3: members3 || [],
                 pm: String(meta.프로젝트담당자 || entry.assignee || '').trim(),
                 customer: String(meta.고객사 || entry.customer || '').split('>')[0].trim() || (name.indexOf('_') > 0 ? name.split('_')[0] : '') };
    }
    /** 🚦 우리 팀 진행 중 프로젝트 전부(읽기만) — 내 것만이 아니다 */
    async function loadStatus(gen) {
        if (!window._projStatus) return;
        S.teamErr = '';
        try {
            if (window.dailyEnsureIdentity) await window.dailyEnsureIdentity();
            try { if (window.dailyLoadRoster) await window.dailyLoadRoster(); } catch (e) { /* 주소록 이름만으로도 돈다 */ }
            // 열린 프로젝트만 볼 땐 그 파일만 읽는다(모든 프로젝트로 바꾸면 다시 읽는다)
            var only = _period.mode === 'seg' ? null : scopeNames();
            var list = [];
            if (openName()) list.push(statusEntry(openName(), window.globalData, window.colIdx, window.projectMeta, (window.tabData && window.tabData.projectMembers3) || [], null,
                window._jiraProjectKeysOf ? window._jiraProjectKeysOf((window.tabData || {}).jiraLinksByUnit) : []));
            if (window.dailyScanMyProjects && !(only && !only.some(function (n) { return n !== openName(); }))) {
                var r = await window.dailyScanMyProjects('planner:status', function (ctx) {
                    return statusEntry(ctx.project, ctx.rows, ctx.ci, ctx.meta, ctx.members3, ctx.entry, ctx.jiraKeys);
                }, function (st) { if (gen === S.gen) S.teamProgress = st.total ? st.done + ' / ' + st.total : ''; }, only ? { onlyMyProjects: false, only: only } : { onlyMyProjects: false });
                (r.results || []).forEach(function (x) { if (x && x.project && !list.some(function (y) { return y.project === x.project; })) list.push(x); });
                if ((r.errs || []).length) S.teamErr = T('못 읽은 프로젝트 ' + r.errs.length + '건: ', r.errs.length + ' project(s) unreadable: ') + r.errs[0];
            }
            if (gen === S.gen) S.team = list;
        } catch (e) {
            if (gen === S.gen) { S.teamErr = String((e && e.message) || e); S.team = S.team || []; }
        }
        if (gen === S.gen) { S.teamProgress = ''; paint(); }
    }

    var PERIODS = [['week', '이번 주', 'This week'], ['lastweek', '지난 주', 'Last week'], ['month', '이번 달', 'This month'], ['lastmonth', '지난 달', 'Last month'], ['3m', '최근 3개월', 'Last 3 months'], ['all', '전체(누적)', 'All time']];
    function isWeek() { return _period.mode === 'week'; }
    function dayStart(ts) { var d = new Date(ts); return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(); }
    function range() {
        var t = today0(), w = weekRange(), m = _period.mode, y = t.getFullYear(), mo = t.getMonth();
        var end = function (d) { return addDays(d, 1).getTime() - 1; };
        if (m === 'lastweek') return { from: addDays(w.mon, -7).getTime(), to: w.from - 1 };
        if (m === 'month') return { from: new Date(y, mo, 1).getTime(), to: end(new Date(y, mo + 1, 0)) };
        if (m === 'lastmonth') return { from: new Date(y, mo - 1, 1).getTime(), to: end(new Date(y, mo, 0)) };
        if (m === '3m') return { from: new Date(y, mo - 3, t.getDate()).getTime(), to: w.to };
        if (m === 'all') return { from: 0, to: 8640000000000000 };
        if (m === 'custom' || m === 'seg') return { from: _period.from, to: _period.to };
        return { from: w.from, to: w.to };
    }
    function inRange(ts) { var r = range(); return !!ts && ts >= r.from && ts <= r.to; }
    function periodName() {
        if (_period.mode === 'seg') return _period.label;
        if (_period.mode === 'custom') return T('직접 고른 기간', 'Custom');
        var p = PERIODS.filter(function (x) { return x[0] === _period.mode; })[0] || PERIODS[0];
        return T(p[1], p[2]);
    }
    function sm(ts) { var d = new Date(ts), y = d.getFullYear(); return (d.getMonth() + 1) + '/' + d.getDate() + (y === new Date().getFullYear() ? '' : " '" + String(y).slice(2)); }   // 다른 해는 연도까지
    function periodSpan() { return _period.mode === 'all' ? '' : sm(range().from) + '~' + sm(range().to); }
    /** 간트 0레벨 = 개발 단계(주간 정리의 '개발 진척 현황'과 같은 줄) */
    function milestones(rows) {
        var out = [];
        (rows || []).forEach(function (r, i) {
            if (!i || !r || r._level !== 0) return;
            var at = r._calcStartTs || r._calcPlanTs, name = taskName(r);
            if (at && name) out.push({ name: name, at: dayStart(at), end: dayStart(r._calcPlanTs || at) });
        });
        return out.sort(function (a, b) { return a.at - b.at; });
    }
    function addJira(map, keys, project) {
        (keys || []).forEach(function (k) { k = String(k || '').toUpperCase(); if (!k) return; var a = map[k] || (map[k] = []); if (a.indexOf(project) < 0) a.push(project); });
    }

    // ── 읽기 ────────────────────────────────────────────────────────────
    function taskName(row) {
        var k = ['_origDev', '_origT1', '_origT2', '_origT3', '_origT4'][row._level];
        return String((k ? row[k] : '') || (window._dailyRowName ? window._dailyRowName(row) : '') || '').replace(/\s*＊AI📧?\s*$/, '').trim();
    }
    /** 담당자 칸만 — 파일의 meta 를 통째로 붙들지 않는다 */
    function rolesOf(meta) { var o = {}; Object.keys(meta || {}).forEach(function (k) { if (/담당자$/.test(k)) o[k] = meta[k]; }); return o; }
    /** 한 프로젝트의 **내 업무**(리프 행, 완료 아닌 것). 날짜 판정은 그릴 때 한다 — 주가 바뀌어도 다시 안 읽게. */
    function myRows(rows, ci, meta, members3, project, open, names) {
        var out = [];
        if (!Array.isArray(rows) || !ci || !window._dailyIsMine) return out;
        var ctx = { rows: rows, ci: ci, meta: meta || {}, members3: members3 || [], names: names || undefined };
        var roles = rolesOf(meta), walk = window._projDetail ? window._projDetail.walker(taskName) : null;   // 상세 창(js/118)이 쓰는 것
        for (var i = 1; i < rows.length; i++) {
            var row = rows[i];
            if (!row || row._level === undefined) continue;
            var nx = rows[i + 1];
            var leaf = !(nx && typeof nx._level === 'number' && nx._level > row._level);
            var st = (ci.status != null && ci.status !== -1) ? String(row[ci.status] || '').trim() : '';
            var at = walk ? walk(row, i, leaf, st) : {};
            if (!leaf) continue;   // 리프만
            var s = row._calcStartTs || 0, e = row._calcPlanTs || 0;
            if (!s && !e) continue;
            if (!window._dailyIsMine(row, ctx)) continue;
            var name = taskName(row);
            if (!name) continue;
            out.push({ idx: i, name: name, project: project, open: !!open, start: s || e, end: e || s, status: st, done: st === '완료', row: row, ci: ci, path: at.path, sibs: at.sibs, roles: roles, members3: ctx.members3,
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
            var who = S.who, names = who ? whoNames() : null, only = scopeNames(), jm = {};
            var cur = openName() || T('(열린 프로젝트)', '(open project)');
            var mine = [], ms = {};
            if (!only || only.indexOf(openName()) >= 0) {
                mine = myRows(window.globalData, window.colIdx, window.projectMeta, (window.tabData && window.tabData.projectMembers3) || [], cur, true, names);
                if (window._jiraProjectKeysOf) addJira(jm, window._jiraProjectKeysOf((window.tabData || {}).jiraLinksByUnit), cur);
                ms[cur] = milestones(window.globalData);
            }
            if (gen !== S.gen) return;
            S.jiraMap = jm; S.ms = ms;
            if (mine.length && !S.tasks) { S.tasks = mine.slice(); paint(); }   // 다시 읽을 땐 다 모은 뒤 한 번에 바꾼다
            if (window.dailyScanMyProjects && !(only && !only.filter(function (n) { return n !== openName(); }).length)) {
                var ov = {};
                if (who || only) ov.onlyMyProjects = false;   // 그 사람·고른 프로젝트는 내 것이 아닐 수 있다(업무는 어차피 사람으로 거른다)
                if (only) ov.only = only;
                var r = await window.dailyScanMyProjects(who ? 'planner:' + who : 'planner', function (ctx) {
                    return { project: ctx.project, jira: ctx.jiraKeys || [], ms: milestones(ctx.rows), rows: myRows(ctx.rows, ctx.ci, ctx.meta, ctx.members3, ctx.project, false, names) };
                }, function (st) { if (gen === S.gen) { S.progress = st.total ? st.done + ' / ' + st.total : ''; paintHead(); } }, ov);
                (r.results || []).forEach(function (g) { if (!g) return; if (g.rows) mine = mine.concat(g.rows); addJira(jm, g.jira, g.project); if (g.ms) ms[g.project] = g.ms; });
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
            var key = S.who || (window._dailyMyKey ? window._dailyMyKey() : (window._appUserKey || ''));
            if (!key) throw new Error(T('NAS 계정 로그인이 필요합니다.', 'NAS login required.'));
            var t = ymd(new Date()), w = weekRange();
            if (!isWeek()) { await loadNotePeriod(gen, key); if (gen === S.gen) paint(); return; }
            // 이번 주에 내가 적은 날 — 월이 걸치면 두 달
            var months = [ymd(w.mon)]; if (ymd(w.sun).slice(0, 7) !== ymd(w.mon).slice(0, 7)) months.push(ymd(w.sun));
            var prevMonth = ymd(new Date(w.mon.getFullYear(), w.mon.getMonth() - 1, 1));
            var days = {};
            for (var i = 0; i < months.length; i++) {
                var by = await window.dailyLoadMonth(months[i]);
                Object.keys(daysOf(by, key)).forEach(function (d) { days[d] = true; });
            }
            var doc = days[t] ? await loadDoc(t, key) : null;
            var last = null;
            if (!doc || !(doc.items || []).length) {
                var prior = Object.keys(days).filter(function (d) { return d < t; }).sort();
                if (!prior.length) {
                    var by2 = await window.dailyLoadMonth(prevMonth);
                    prior = Object.keys(daysOf(by2, key)).filter(function (d) { return d < t; }).sort();
                }
                if (prior.length) { var ld = prior[prior.length - 1]; var lo = await loadDoc(ld, key); if (lo) last = { date: ld, doc: lo }; }
            }
            if (gen !== S.gen) return;
            S.week = days;
            S.note = { date: t, doc: doc, last: last };
        } catch (e) {
            if (gen === S.gen) { S.noteErr = String((e && e.message) || e); S.note = S.note || { date: ymd(new Date()), doc: null, last: null }; }
        }
        if (gen === S.gen) { paint(); await loadSel(gen); }
    }
    /** 노트 카드에 보이는 날 — 기본은 오늘, 날이 바뀌면 다시 오늘 */
    function selDay() { var t = ymd(new Date()); return S.sel && S.selFor === t ? S.sel : t; }
    /** 고른 날의 노트 — 오늘 것(S.note)은 따로 둔다('막힌 것' 숫자는 오늘 기준) */
    async function loadSel(gen) {
        var k = selDay();
        if (!isWeek() || k === ymd(new Date()) || !S.week) return;
        var key = S.who || (window._dailyMyKey ? window._dailyMyKey() : (window._appUserKey || '')), got = { date: k, doc: null, err: '' };
        try { if (S.week[k]) got.doc = await loadDoc(k, key); }
        catch (e) { got.err = String((e && e.message) || e); }
        if (gen !== S.gen || selDay() !== k) return;
        S.selDoc = got;
        paint();
    }
    window._pboardPickDay = function (ev, k) {
        if (ev) ev.stopPropagation();   // 카드 머리를 누르면 일일 노트가 열린다
        S.sel = k; S.selFor = ymd(new Date()); S.selDoc = null;
        paint(); loadSel(S.gen);
    };

    /** 기간의 노트 — 월 목록으로 적은 날을 찾고 최근 날부터 읽는다(상한 `noteDays`) */
    async function loadNotePeriod(gen, key) {
        var r = range(), t = today0();
        var from = new Date(Math.max(r.from, new Date(t.getFullYear() - 2, t.getMonth(), 1).getTime()));
        var to = new Date(Math.min(r.to, addDays(t, 1).getTime() - 1));
        var days = [];
        for (var m = new Date(from.getFullYear(), from.getMonth(), 1); m <= to; m = new Date(m.getFullYear(), m.getMonth() + 1, 1)) {
            var by = await window.dailyLoadMonth(ymd(m));
            Object.keys(daysOf(by, key)).forEach(function (d) { var at = Date.parse(d + 'T00:00:00'); if (at >= dayStart(from) && at <= to.getTime()) days.push(d); });
        }
        days.sort().reverse();
        var take = days.slice(0, C.noteDays), docs = [];
        for (var i = 0; i < take.length; i += 6) {
            if (gen !== S.gen) return;
            var part = await Promise.all(take.slice(i, i + 6).map(function (d) { return loadDoc(d, key).then(function (o) { return { date: d, doc: o }; }); }));
            docs = docs.concat(part.filter(function (x) { return x.doc; }));
        }
        if (gen !== S.gen) return;
        S.week = {};
        S.note = { period: true, docs: docs, total: days.length, date: ymd(new Date()), doc: null, last: null };
    }

    /** 📒 지속 업무 원장(js/59 `_dailyLedgerGet`) — 읽기만. 못 읽으면(NAS·계정) 빈 원장 + 안내 */
    async function loadLedger(gen) {
        S.ledgerErr = '';
        try {
            var led = null;
            if (isAll() && window._dailyLedgerGet) {
                var parts = await Promise.all(teamKeys().map(function (k) { return window._dailyLedgerGet(true, k).then(function (d) { return { k: k, d: d }; }, function () { return { k: k, d: null }; }); }));
                led = { tasks: {} };
                parts.forEach(function (p) { Object.keys((p.d && p.d.tasks) || {}).forEach(function (t) { var e = Object.assign({}, p.d.tasks[t]); e._by = nameOfKey(p.k); led.tasks[p.k + '\u0001' + t] = e; }); });
                if (!parts.some(function (p) { return p.d; })) led = null;
            } else led = window._dailyLedgerGet ? await window._dailyLedgerGet(true, S.who || undefined) : null;
            if (gen !== S.gen) return;
            if (!led) { S.ledgerErr = T('지속 업무 이력을 읽지 못했습니다.', 'Could not read the continuing-task ledger.'); S.ledger = { tasks: {} }; }
            else S.ledger = led;
        } catch (e) {
            if (gen === S.gen) { S.ledgerErr = String((e && e.message) || e); S.ledger = S.ledger || { tasks: {} }; }
        }
        if (gen === S.gen) paint();
    }
    async function loadCards(gen) {
        S.cardErr = '';
        try {
            if (!window.wbSummaries) throw new Error(T('이슈 카드를 쓸 수 없습니다.', 'Issue cards unavailable.'));
            var r;
            if (isAll()) {
                var me = myKeyNow(), parts = await Promise.all(teamKeys().map(function (k) { return window.wbSummaries(undefined, String(k).toLowerCase() === me ? undefined : k).then(function (x) { return { k: k, x: x || {} }; }, function (e) { return { k: k, x: { error: String((e && e.message) || e) } }; }); }));
                r = { rows: [], scanning: false, error: '' };
                parts.forEach(function (p) {
                    (p.x.rows || []).forEach(function (c) { c._owner = String(p.k).toLowerCase() === me ? '' : p.k; c._by = nameOfKey(p.k); r.rows.push(c); });
                    if (p.x.scanning) r.scanning = true;
                });
                var bad = parts.filter(function (p) { return p.x.error; }).length;
                if (bad) r.error = T('카드를 못 읽은 사람 ' + bad + '명', bad + ' member(s) unreadable');
            } else r = await window.wbSummaries(undefined, S.who);
            if (gen !== S.gen) return;
            if (r.error) S.cardErr = r.error;
            S.cards = r.rows || [];
            S.cardsPartial = !!r.scanning;
        } catch (e) {
            if (gen === S.gen) { S.cardErr = String((e && e.message) || e); S.cards = S.cards || []; }
        }
        if (gen === S.gen) paint();
    }

    function jiraJql() {
        if (isAll()) return C.jiraJql;   // 전체 = 프로젝트 전체 이슈(아래 jiraByProject) — 이건 계정 확인용
        var who = S.who.replace(/[^A-Za-z0-9_.@-]/g, '');
        if (isWeek() || _period.mode === 'all') return S.who ? C.jiraJqlOther.replace('{who}', who) : C.jiraJql;
        var r = range();
        return C.jiraJqlPeriod.replace('{who}', S.who ? '"' + who + '"' : 'currentUser()').replace('{from}', ymd(new Date(r.from))).replace('{to}', ymd(new Date(r.to)));
    }

    // 내 JIRA — 읽기만. 확인된 계정이 없으면 부르지 않는다(틀린 비밀번호로 두드리면 계정이 잠긴다)
    async function jiraReady() {
        var fail = function (msg, login) { var e = new Error(msg); e.login = !!login; throw e; };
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
    }
    async function loadJira(gen) {
        try {
            await jiraReady();
            var r = await (await fetch(C.jiraBase + '/jira/search?maxResults=' + C.jiraMax + '&jql=' + encodeURIComponent(jiraJql()))).json();
            if (!r || !r.ok) throw new Error((r && r.message) || T('JIRA 조회에 실패했습니다.', 'JIRA query failed.'));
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

    // ── JIRA 카드 거르기: 내 담당 / 프로젝트 전체 ──────────────────────────
    var JW_KEY = 'gantt_pb_jira_who_v1';
    /** 기본은 프로젝트 전체(사용자 결정 — 내 프로젝트의 열린 이슈는 담당자와 상관없이 보여야 한다). 다른 사람 상황판은 늘 그 사람 담당 */
    function jiraByProject() {
        if (isAll()) return true;
        if (S.who) return false;
        var v = ''; try { v = localStorage.getItem(JW_KEY) || ''; } catch (e) { /* 기억만 못 한다 */ }
        return v !== 'mine';
    }
    function jiraCodes() {
        return Object.keys(S.jiraMap || {}).filter(function (k) { return /^[A-Z][A-Z0-9_]*$/.test(k) && S.jiraMap[k].some(inScope); }).sort();
    }
    /** 코드 ↔ 프로젝트 짝(loadTasks)과 계정 확인(loadJira)이 끝난 뒤에만 부른다 */
    async function loadJiraProj(gen) {
        if (gen !== S.gen || !jiraByProject() || S.jira === null || S.tasks === null || S.jiraErr) return;
        var codes = jiraCodes(), sig = codes.join(), err = '', got = { list: [], total: 0, bad: [] };
        var r = range(), moved = !isWeek() && _period.mode !== 'all';
        try { got = await askCodes(codes, moved ? C.jiraProjJqlPeriod.replace('{from}', ymd(new Date(r.from))).replace('{to}', ymd(new Date(r.to))) : C.jiraProjJql, gen); }
        catch (e) { err = String((e && e.message) || e); }
        if (gen !== S.gen || sig !== jiraCodes().join()) return;
        S.jp = got.list; S.jpTotal = got.total; S.jpErr = err; S.jpBad = got.bad; S.jpCodes = codes;
        paint();
    }
    /** 프로젝트 현황의 JIRA — 보이는 프로젝트에 등록된 코드의 미해결 이슈. 로그인이 안 돼 있으면 조용히 빼고(그 칸이 안 보인다) 이유는 콘솔에 */
    function pjCodes() {
        var m = {}; (S.team || []).forEach(function (p) { (p.jira || []).forEach(function (k) { k = String(k || '').toUpperCase(); if (/^[A-Z][A-Z0-9_]*$/.test(k)) (m[k] = m[k] || []).push(p.project); }); });
        return m;
    }
    async function loadPjJira(gen) {
        if (gen !== S.gen || !S.team) return;
        var map = pjCodes(), codes = Object.keys(map).sort(), sig = codes.join();
        if (S.pj && S.pj.sig === sig && S.pj.gen === gen) return;
        var by = {}, cut = false;
        try {
            if (codes.length) {
                await jiraReady();
                var got = await askCodes(codes, C.jiraProjJql, gen);
                cut = got.total > got.list.length;
                got.list.forEach(function (i) { (map[String(i.key || '').split('-')[0].toUpperCase()] || []).forEach(function (p) { (by[p] = by[p] || []).push(i); }); });
            }
        } catch (e) { console.warn('[planner-board] 프로젝트 현황 JIRA', e); }
        if (gen !== S.gen) return;
        S.pj = { sig: sig, gen: gen, by: by, cut: cut };
        if (_view === 'proj') paint();
    }
    async function askCodes(codes, tpl, gen) {
        var bad = [], list = [], total = 0;
        var ask = async function (cs) {
            var q = tpl.replace('{codes}', cs.join(','));
            return await (await fetch(C.jiraBase + '/jira/search?maxResults=' + C.jiraProjMax + '&jql=' + encodeURIComponent(q))).json();
        };
        if (!codes.length) return { list: list, total: 0, bad: bad };
        var r = await ask(codes), failed = function () { return new Error((r && r.message) || T('JIRA 조회에 실패했습니다.', 'JIRA query failed.')); };
        if (r && r.ok) { list = r.issues || []; total = Math.max(r.total || 0, list.length); }
        else if (codes.length === 1) throw failed();
        else {   // 없는 코드 하나가 섞이면 JIRA 가 전체를 거절한다 — 하나씩 물어 되는 것만
            for (var i = 0; i < codes.length; i++) {
                if (gen !== S.gen) break;
                var one = await ask([codes[i]]);
                if (one && one.ok) { list = list.concat(one.issues || []); total += Math.max(one.total || 0, (one.issues || []).length); } else bad.push(codes[i]);
            }
            if (bad.length === codes.length) throw failed();
            list.sort(function (a, b) { return String(b.updated || '').localeCompare(String(a.updated || '')); });
        }
        return { list: list, total: total, bad: bad };
    }
    window._pboardJiraWho = function (ev, el) {
        if (ev) ev.stopPropagation();   // 카드 머리를 누르면 JIRA 창이 열린다
        if (!window._pickDropdown) return;
        window._pickDropdown(null, el, [
            { id: 'mine', label: T('내 담당', 'Assigned to me') },
            { id: 'proj', label: T('프로젝트 전체', 'Whole project') }
        ], jiraByProject() ? 'proj' : 'mine', function (id) {
            try { localStorage.setItem(JW_KEY, id); } catch (e) { /* 기억만 못 한다 */ }
            S.jiraAll = false; S.jp = null; S.jpErr = '';
            paint(); loadJiraProj(S.gen);
        });
    };

    /** keepOther = true — 다른 보기(상황판 ↔ 프로젝트 현황)가 읽어 둔 것을 남긴다(오갈 때마다 다시 읽지 않게) */
    window.plannerBoardRefresh = async function (keepOther) {
        var gen = ++S.gen, keep = keepOther === true;
        S.at = Date.now(); S.seen[_view] = S.at; S.busy = true;
        _nx = {};
        if (window._projStatus) window._projStatus.stale();   // 팀 노트도 다시 읽는다
        paint();
        // 🚦 프로젝트 현황은 팀 프로젝트만 읽는다(내 노트·업무·JIRA 는 상황판으로 돌아갈 때) — 큰 파일을 두 번 안 읽게
        if (_view === 'proj') { if (!keep) S.tasks = null; await Promise.all([loadStatus(gen).then(function () { return loadPjJira(gen); }), loadCards(gen)]); }
        else { if (!keep) S.team = null; await Promise.all([loadNote(gen), loadLedger(gen), loadCards(gen), Promise.all([loadTasks(gen), loadJira(gen)]).then(function () { return loadJiraProj(gen); })]); }
        if (gen === S.gen) { S.busy = false; paint(); }
    };

    // ── 그리기 ──────────────────────────────────────────────────────────
    function buckets() {
        var t0 = today0().getTime(), week = isWeek(), list = (S.tasks || []).filter(function (x) { return inScope(x.project) && !(week && x.done); });
        var byEnd = function (a, b) { return a.end - b.end || String(a.name).localeCompare(String(b.name)); };
        return {
            // 이번 주는 '남은 마감'(오늘부터), 고른 기간은 그 안에 마감인 것 모두(한 일 포함)
            due: list.filter(function (x) { return !(x.mail && window._ganttMailSkipped(x.row, x.ci)) && (week ? x.end >= t0 && inRange(x.end) : inRange(x.end)); }).sort(byEnd),   // 메일 행은 핀셋 켠 것만
            late: list.filter(function (x) { return !x.done && window._ganttIsOverdue && window._ganttIsOverdue(x.row, x.ci, t0) && (week || inRange(x.end)); }).sort(byEnd),
            mail: list.filter(function (x) { return x.mail && inRange(x.start); }).sort(function (a, b) { return b.start - a.start; })
        };
    }
    function noteLines(doc, key) {
        var out = [];
        ((doc && doc.items) || []).forEach(function (it) {
            var v = String(it[key] || '').trim();
            if (v && (!it.project || inScope(it.project))) out.push({ name: it.name || '', text: v });
        });
        return out;
    }
    // 💬 [2026-12-21 사용자 요청] 지연이 무엇을 세는지 말풍선으로
    function lateTip() { return T('지연 = 완료일이 지났는데 아직 한 일(완료)이 아닌 업무\n· 사람이 직접 만든 간트 업무, 또는 붉은 바(핀셋)를 켠 메일 업무만 셉니다\n· 핀셋을 안 켠 메일 업무는 사건 기록이라 지연으로 세지 않습니다\n· 하위 업무가 없는 끝 업무만 셉니다(묶음 줄은 빼고)',
        'Overdue = past the end date and not Done\n· Only tasks made by hand in the Gantt, or mail tasks with the red pin bar\n· Unpinned mail tasks are not counted\n· Only end tasks with no sub-tasks (group rows skipped)'); }
    function dueTip() {
        return isWeek()
            ? T('이번 주 마감 = 완료일이 오늘부터 이번 주 일요일 사이이고 아직 한 일(완료)이 아닌 업무\n· 사람이 직접 만든 간트 업무, 또는 붉은 바(핀셋)를 켠 메일 업무만 셉니다\n· 하위 업무가 없는 끝 업무만 셉니다(묶음 줄은 빼고)\n· 이미 지난 것은 지연 카드에',
                'Due this week = end date from today to Sunday and not Done\n· Only tasks made by hand in the Gantt, or mail tasks with the red pin bar\n· Only end tasks with no sub-tasks (group rows skipped)\n· Past ones are in Overdue')
            : T('기간 마감 = 완료일이 고른 기간 안에 있는 업무(한 일 포함)\n· 사람이 직접 만든 간트 업무, 또는 붉은 바(핀셋)를 켠 메일 업무만 셉니다\n· 하위 업무가 없는 끝 업무만 셉니다(묶음 줄은 빼고)',
                'Due in period = end date in the period (Done included)\n· Only tasks made by hand in the Gantt, or mail tasks with the red pin bar\n· Only end tasks with no sub-tasks (group rows skipped)');
    }
    function mailTip() {
        return isWeek()
            ? T('이번 주 들어온 메일 업무 = 메일 분석으로 간트에 들어온 업무 중 시작일(메일 받은 날)이 이번 주 월~일이고 아직 한 일(완료)이 아닌 것\n· 핀셋과 상관없이 모두 셉니다\n· 하위 업무가 없는 끝 업무만 셉니다(묶음 줄은 빼고)\n· 새로 들어온 것부터',
                'Mail tasks this week = tasks added from mail whose start (received) date is this Mon–Sun and not Done\n· Pinned or not\n· Only end tasks with no sub-tasks (group rows skipped)\n· Newest first')
            : T('기간에 들어온 메일 업무 = 메일 분석으로 간트에 들어온 업무 중 시작일(메일 받은 날)이 고른 기간 안인 것(한 일 포함)\n· 핀셋과 상관없이 모두 셉니다\n· 하위 업무가 없는 끝 업무만 셉니다(묶음 줄은 빼고)',
                'Mail tasks in period = tasks added from mail whose start (received) date is in the period (Done included)\n· Pinned or not\n· Only end tasks with no sub-tasks (group rows skipped)');
    }
    function jiraTip() {
        var moved = !isWeek() && _period.mode !== 'all';
        var who = jiraByProject()
            ? (moved ? T('JIRA = 보고 있는 프로젝트에 등록된 JIRA 코드의 이슈 중 고른 기간에 바뀐 것(해결 포함), 담당자와 상관없이', 'JIRA = issues of the projects\' JIRA codes changed in the period (any assignee)')
                     : T('프로젝트 JIRA = 보고 있는 프로젝트(Summary 모델 카드의 JIRA 코드)의 미해결 이슈 전부, 담당자와 상관없이', 'Project JIRA = all unresolved issues of the projects\' JIRA codes (any assignee)'))
            : (moved ? T('JIRA = 담당자가 ' + (S.who ? '그 사람' : '나') + '인 이슈 중 고른 기간에 바뀐 것(해결 포함)', 'JIRA = assigned issues changed in the period')
                     : T((S.who ? '그 사람' : '내') + ' 담당 JIRA = 담당자가 ' + (S.who ? '그 사람' : '나') + '인 미해결 이슈 전부(프로젝트 상관없이)', 'Assigned unresolved issues (any project)'));
        return who + '\n' + T('· 미응답 N일 = 담당자 댓글이 아직 없는 이슈(등록 후 날수, ' + ((window.JIRA_WAIT || {}).warnDays || 3) + '일 넘으면 주황) — 묶음 안 맨 위로', '· No reply N d = no comment from the assignee yet (days since created)')
            + (S.who ? '' : '\n' + T('· 카드 머리의 거르기로 프로젝트 전체 / 내 담당을 바꿉니다', '· Switch Project / Mine with the filter on the card'))
            + '\n' + T('· JIRA 에 로그인돼 있고 그 계정이 앱 로그인 계정과 같을 때만 읽습니다', '· Read only when JIRA is logged in with the same account');
    }
    function cardsTip() {
        return T((S.who ? (isAll() ? '팀 전원의' : '그 사람의') : '내') + ' 이슈 카드 중 아직 해결하지 않은 것(막힘 → 결정·요청 → 진행 중 순, 같은 상태면 오래된 것 먼저)', 'Unresolved issue cards (Blocked → Decision → In progress, oldest first)')
            + (isWeek() ? '' : '\n' + T('· 기간을 고르면 그 안에 해결한 카드도', '· With a period, cards resolved in it too'))
            + '\n' + T('· 프로젝트 범위를 고르면 그 프로젝트 업무가 든 카드만(프로젝트 없는 카드는 모든 프로젝트에서)', '· With a project scope, only cards holding its tasks')
            + '\n' + T('· 손대지 않은 JIRA 자동 카드는 JIRA 카드에 있어 여기선 뺍니다', '· Untouched JIRA auto cards are in the JIRA card')
            + '\n' + T('· N일째 = 지금 상태가 된 뒤 지난 날수', '· N d = days in the current status');
    }
    function decideTip() {
        var who = S.who ? (isAll() ? '팀 전원의' : '그 사람의') : '내';
        return T('결정·요청 = ' + who + ' 이슈 카드 중 상태가 결정·요청인 카드 수(팀장·고객 등의 결정이나 답이 필요한 것)', 'Decisions = issue cards marked Decision/Request')
            + '\n' + T('· 일일 노트는 세지 않습니다(이슈 카드만)', '· Daily notes are not counted')
            + '\n' + T('· 해결하지 않은 카드만, 프로젝트 범위 밖은 빼고', '· Unresolved cards in the project scope only')
            + '\n' + T('· 누르면 이슈 카드로', '· Click → issue cards');
    }
    function blockedTip() {
        var who = S.who ? (isAll() ? '팀 전원의' : '그 사람의') : '내';
        return T('막힌 것 = ' + who + ' 이슈 카드 중 상태가 막힘인 카드 수 + 오늘 일일 노트에 적은 막힌 일 수', 'Blocked = issue cards marked Blocked + blockers written in today\'s note')
            + '\n' + T('· 노트는 오늘 날짜만(지난 날 막힌 일은 지속 업무 카드에)', '· Today\'s note only (older ones are in Continuing)')
            + '\n' + T('· 프로젝트 범위 밖은 빼고 셉니다', '· Outside the project scope is not counted')
            + '\n' + T('· 누르면 막힌 카드가 있으면 이슈 카드로, 없으면 노트로', '· Click → issue cards if any are blocked, else the note');
    }
    function noteTip() {
        var who = S.who ? (isAll() ? '팀 전원이' : '그 사람이') : '내가';
        if (!isWeek()) return T('기간 노트 = ' + who + ' 고른 기간에 적은 일일 노트를 업무별 한 줄로(최근 ' + C.noteDays + '일까지)', 'Notes in the period, one line per task')
            + '\n' + T('· 같은 업무는 가장 최근 날의 상태(막힘 > 할 일 > 한 일)와 적은 날 수', '· Latest status and number of days written')
            + '\n' + T('· 줄을 누르면 그 날 일일 노트로', '· Click a row to open that note');
        return T('금주 노트 = ' + who + ' 이번 주에 적은 일일 노트', 'Notes written this week')
            + '\n' + T('· 머리의 월~금 = 그 날 노트(초록 = 적은 날, 주말은 적었을 때만), 기본은 오늘', '· Mon–Fri buttons pick the day (green = written), today by default')
            + '\n' + T('· 막힘 · 할 일 · 한 일 순, 프로젝트별로 묶음 — 업무 이름만 적은 것도 줄로', '· Blocked · To do · Done, grouped by project')
            + '\n' + T('· 오늘 아직 안 적었으면 가장 최근에 적은 날의 할 일·막힌 일', '· Nothing today → To do / Blocked from the last note')
            + '\n' + T('· 프로젝트 범위 밖 업무는 개수만', '· Tasks outside the scope are only counted')
            + '\n' + T('· 줄을 누르면 그 날 일일 노트, G = 간트의 그 업무' + (S.who ? '' : ', ⏰ = 손으로 적은 업무에 알람'), '· Click = that note, G = Gantt' + (S.who ? '' : ', ⏰ = reminder'));
    }
    function ledgerTip() {
        var stale = (window.DAILY_LEDGER || {}).staleDays || 5;
        return T('지속 업무 = ' + (S.who ? (isAll() ? '팀 전원이' : '그 사람이') : '내가') + ' 일일 노트에 적은 업무 중 마지막 현황이 한 일(완료)이 아닌 것', 'Continuing = tasks in the daily notes whose last status is not Done')
            + '\n' + T('· 막힌 일 → 결정·요청 → 할 일 순, 프로젝트별로 묶음', '· Blocked → Decision → To do, grouped by project')
            + '\n' + T('· 날짜 = 시작일(이번에 열린 첫 기록) ~ 마지막 기록, N일째 = 시작부터 오늘까지', '· Dates = started ~ last entry, Day N = since started')
            + '\n' + T('· ⏳ 정체 = 할 일인데 ' + stale + '일 넘게 기록이 없음', '· ⏳ Idle = To do with no entry for over ' + stale + ' days')
            + '\n' + T('· 노트에서 현황을 한 일로 바꾸면 끝나서 빠집니다', '· Switch to Done in the note to close it')
            + '\n' + (S.who ? T('· 누르면 마지막으로 적은 날의 노트(보기 전용)', '· Click to see the last note') : T('· 줄을 누르면 오늘 노트에 담겨 열립니다', '· Click a row to open it in today\'s note'));
    }
    function tileTip(id) { return id === 'late' ? lateTip() : id === 'due' ? dueTip() : id === 'mail' ? mailTip() : id === 'jira' ? jiraTip() : id === 'ledger' ? ledgerTip() : id === 'blocked' ? blockedTip() : id === 'decide' ? decideTip() : ''; }
    function card(id, icon, title, count, body, foot, go, tool, tip) {
        var htip = [tip || '', go ? T('눌러서 열기', 'Open') : ''].filter(Boolean).join('\n');
        return '<section class="pb-card" id="pb-' + id + '" data-pb-card="' + id + '">'
            + '<header class="pb-card-h"' + (go ? ' onclick="' + go + '"' : '') + (htip ? ' title="' + esc(htip) + '"' : '') + '>'
            + '<span class="pb-card-grip" title="' + esc(T('머리를 잡고 끌어서 카드 위치 바꾸기', 'Drag the header to move the card')) + '">⠿</span>'
            + '<i class="ti ti-' + icon + '" aria-hidden="true"></i><span class="pb-card-t">' + esc(title) + '</span>' + (tool || '')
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
        return '<span class="pb-proj" title="' + esc(name) + '"' + (c ? ' style="color:' + c[1] + '; border-color:' + c[2] + '; background:' + c[0] + ';"' : '') + '>' + esc(name) + '</span>';
    }
    var _rows = [], _notes = [], _links = [];   // 누를 수 있는 업무 줄·노트 줄·이슈 카드와 JIRA 줄
    /** 이슈 카드·JIRA 줄을 누르면 하는 일 — 그 자리에서 제 창을 오른쪽 여백에.
     *  [2026-12-15 사용자 결정 "현황은 현황에서, 상황판은 상황판에서"] 프로젝트 현황으로 가는 단추(↗·P)는 두지 않는다 */
    function linkRow(x, open) {
        var go = 'window._projDetail &amp;&amp; window._projDetail.close(); ' + open;   // 업무 상세 창과 같은 자리라 겹치지 않게
        return x.project ? go + '; window._pboardMark(' + (_links.push(x) - 1) + ')' : go;
    }
    window._pboardMark = function (n) { if (_links[n]) markRing(_links[n]); };
    window._pboardLink = function (n) { var x = _links[n]; if (x) return goProj(x); };   // 돌아가기 줄의 `현황` 과 같은 길(시험이 부른다)
    /** 프로젝트별로 — 머리는 누르면 접히는 칩(접은 것은 이 PC 기억). 접은 칩끼리는 한 줄에 나란히 선다 */
    function grouped(cardId, list, projOf, rowHtml, limit) {
        var order = [], by = {};
        list.forEach(function (x) { var p = projOf(x) || T('프로젝트 없음', 'No project'); if (!by[p]) { by[p] = []; order.push(p); } by[p].push(x); });
        var left = limit, h = '';
        order.forEach(function (p) {
            var arr = by[p], key = cardId + '|' + p, folded = !!_fold[key];
            var c = window._wbChipColor ? window._wbChipColor('proj:' + p) : null;
            h += '<button type="button" class="pb-grp' + (folded ? ' folded' : '') + '" data-pb-fold="' + esc(key) + '" onclick="window._pboardFold(this)" title="' + esc(p) + '"'
                + (c ? ' style="color:' + c[1] + '; border-color:' + c[2] + '; background:' + c[0] + ';"' : '') + '><span class="pb-grp-a">' + (folded ? '▸' : '▾') + '</span>'
                + '<span class="pb-grp-n">' + esc(p) + '</span><b>' + arr.length + '</b></button>';
            if (folded) return;
            var take = arr.slice(0, Math.max(0, left)); left -= take.length;
            h += '<div class="pb-grp-b">' + take.map(rowHtml).join('') + more(arr.length - take.length) + '</div>';
        });
        return h;
    }
    window._pboardFold = function (el) {
        var k = el.getAttribute('data-pb-fold'); if (!k) return;
        if (_fold[k]) delete _fold[k]; else _fold[k] = 1;
        writeJson(FOLD_KEY, _fold); paint();
    };
    // 🚩 [2026-12-14 사용자 "핀셋표시도 해줘"] 간트의 붉은 바 — 열린 프로젝트의 내 업무는 눌러서 켜고 끄고, 나머지는 표시만
    function pinBar(x) {
        var on = !!(x.row && x.row._알림);
        if (!S.who && x.open && window._rr && (window.globalData || [])[x.idx] === x.row) return window._rr.barHtml([x.idx]);
        return '<span class="rp-bar pb-pin-ro' + (on ? ' on' : '') + '" title="' + esc(on ? T('🚩 핀셋 켜짐 (간트 No. 칸의 붉은 바)', 'Pinned')
            : T('핀셋 꺼짐 — 이 프로젝트를 열면 켤 수 있습니다', 'Not pinned')) + '"></span>';
    }
    window._plannerRepaint = function () { if (isActive() || isSplit()) paint(); };

    function taskRows(cardId, list, dateOf, red) {
        if (S.tasks === null) return empty(T('불러오는 중…', 'Loading…'));
        if (!list.length) return empty(T('없습니다.', 'Nothing.'));
        _lists[cardId] = list;
        return grouped(cardId, list, function (x) { return x.project; }, function (x) {
            var n = _rows.push(x) - 1; _cardOf[n] = cardId;
            return '<div data-pb-i="' + n + '" class="pb-row pb-click rp-cell pb-pin' + (x.row && x.row._알림 ? ' pb-pinned' : '') + '" onclick="window._pboardTask(' + n + ')" title="' + esc(x.name + ' — ' + x.project + T(' (누르면 상세 내용·메일)', ' (details and mail)')) + '">'
                + pinBar(x)
                + '<span class="pb-date' + (red ? ' pb-red' : '') + '">' + esc(dateOf(x)) + '</span>'
                + '<span class="pb-name' + (x.done ? ' pb-done' : '') + '">' + esc(x.name) + '</span>'
                + (x.done ? '<span class="pb-tag pb-tag-done">' + esc(T('한 일', 'Done')) + '</span>' : '')
                + (hasNote(x) ? '<button type="button" class="pb-g" data-pb-n onclick="event.stopPropagation(); window._pboardTaskNote(' + n + ')" title="' + esc(T('이 업무가 적힌 일일 노트로', 'Open the daily note')) + '">N</button>' : '')
                + '<button type="button" class="pb-g" data-pb-g onclick="event.stopPropagation(); window._pboardGo(' + n + ')" title="' + esc(T('간트의 그 업무로', 'Open in Gantt')) + '">G</button></div>';
        }, C.rows);
    }

    // ── 그 업무가 있는 곳으로 ──
    var _opening = false;
    function norm(v) { return String(v || '').replace(/\s*＊AI📧?\s*$/, '').trim(); }
    function findRow(name, idx) {
        var gd = window.globalData || [], want = norm(name);
        var at = function (i) { var r = gd[i]; return !!r && r._level !== undefined && norm(taskName(r)) === want; };
        if (idx > 0 && at(idx)) return idx;
        for (var i = 1; i < gd.length; i++) if (at(i)) return i;
        return -1;
    }
    async function openProject(name) {
        var sheet = (window._sheets || []).filter(function (x) { return bare(x.fileName) === name; })[0];
        if (sheet && window.switchToSheetWithSave) { await window.switchToSheetWithSave(sheet.key); return; }
        var files = window._listProjectFiles ? await window._listProjectFiles() : [];
        var f = (files || []).filter(function (x) { return bare(x.name) === name; })[0];
        if (!f || !window.executeLoadFile) throw new Error(T('프로젝트 파일을 찾지 못했습니다: ', 'Project not found: ') + name);
        if (window.showToast) window.showToast('📂 ' + T(name + ' 여는 중…', 'Opening ' + name + '…'), 'info');
        await window.executeLoadFile(f.id, f.name, true);   // 보던 프로젝트는 시트 탭에 남는다(불러오기와 같은 길)
    }
    // ↩ [2026-12-15 사용자 "원래로 돌아가면 이슈 카드 모달이 열려 있네 — 원복이 아니고"] 떠날 때 업무 상세 창이 열려 있었는지 화면마다 적어 두고, 돌아가면 그 업무로 다시 연다
    var _side = {}, _backing = false;
    function noteSide() { var d = window._projDetail, st = stage(); if (st === 'mine' || st === 'proj') _side[st] = !!(d && d.isOpen() && d.owner() === st); }
    /** 다른 프로젝트면 먼저 열고 간트의 그 줄로. 돌아오는 칩을 남긴다 */
    async function openTask(project, name, idx, link) {
        if (_opening) return;
        _opening = true; noteSide();
        if (link) _ring = link; else setRing(project, name, idx);   // link = 이슈 카드·JIRA — 이어진 업무 줄을 찾는다
        try {
            var want = bare(project);
            if (want && want !== openName() && want !== T('(열린 프로젝트)', '(open project)')) await openProject(want);
            window.switchTab('gantt');
            await new Promise(function (r) { setTimeout(r, 200); });
            var row = link ? linkedRow(link) : findRow(name, idx);
            if (row > 0 && window._aiJumpToRow) window._aiJumpToRow(row);
            else if (link) { if (window.showToast) window.showToast(T('이어진 간트 업무를 찾지 못해 프로젝트만 열었습니다.', 'No linked Gantt task — opened the project only.'), 'info'); }
            else if (window.showToast) window.showToast(T('간트에서 「' + name + '」 줄을 찾지 못했습니다(이름이 바뀌었을 수 있습니다).', 'Row not found: ' + name), 'warning');
            paintRing();
        } catch (e) {
            if (window.showToast) window.showToast('⚠️ ' + ((e && e.message) || e), 'error');
        } finally { _opening = false; }
    }

    // ── 🔁 순환 고리: 상황판 → 프로젝트 현황 → 간트 → 상황판 ─────────────
    //    누른 업무 하나를 들고 세 화면을 오간다. 화면 아래 줄의 이름을 누르면 그 화면의 같은 업무로(깜박임). 세 화면 밖으로 나가면 사라진다
    var _ring = null;   // { project, name, idx, who, kind, id, gname } — kind: 'card'(이슈 카드) · 'jira' · 없으면 간트 업무
    /** 이슈 카드는 담긴 업무 가운데 가장 최근 것, JIRA 는 그 번호가 적힌 첫 줄 */
    function linkedRow(r) {
        if (r.kind === 'card') return r.gname ? findRow(r.gname) : -1;
        var gd = window.globalData || [], re = new RegExp('(^|[^A-Za-z0-9])' + r.id + '(?![0-9])', 'i');
        for (var i = 1; i < gd.length; i++) if (gd[i] && gd[i]._level !== undefined && (re.test(taskName(gd[i])) || [].some.call(gd[i], function (v) { return re.test(String(v || '')); }))) return i;
        return -1;
    }
    function stage() { var a = activeName(); return a === 'gantt' ? 'gantt' : a === 'planner' ? (_view === 'proj' ? 'proj' : 'mine') : ''; }
    function setRing(project, name, idx, x) {
        var fromBoard = stage() === 'mine' || !_ring;
        _ring = { project: bare(project), name: norm(name), idx: idx, who: fromBoard ? S.who : _ring.who, kind: (x && x.kind) || '', id: (x && x.id) || '', gname: (x && x.gname) || '' };
    }
    // ↩ [2026-12-15 사용자 "돌아가기 버튼이 내용 주변으로 따라다녀야 · 너무 크니 컴팩트하게"] 누른 업무 줄의 이름 바로 뒤에 붙는 작은 줄.
    //    `↩ 온 화면 · 나머지 화면 ✕`. 스크롤하면 줄을 따라가고, 줄이 화면 밖이면 그쪽 가장자리에 남는다
    var _from = '', _lastStage = '', _ringTick = 0;
    function paintRing() {
        var el = document.getElementById('pb-ring'), st = stage();
        if (st !== _lastStage) { _from = st && _lastStage ? _lastStage : ''; _lastStage = st; }
        if (!_ring || !st || !_from) { if (el) el.remove(); if (_ringTick) { clearInterval(_ringTick); _ringTick = 0; } return; }
        if (window._nav) window._nav.dropChip();
        if (!el) { el = document.createElement('div'); el.id = 'pb-ring'; document.body.appendChild(el); dragRing(el); }
        if (!_ringTick) _ringTick = setInterval(followRing, 300);   // 줄이 다시 그려지거나 창이 붙어 자리가 바뀌는 것
        var sig = [st, _from, _ring.project, _ring.name, window._currentLang].join('|');
        if (el.getAttribute('data-sig') !== sig) {
            if (el.getAttribute('data-at') && el.getAttribute('data-at') !== st) { el.style.animation = 'none'; void el.offsetWidth; el.style.animation = ''; }   // 화면을 옮기면 다시 반짝
            el.setAttribute('data-sig', sig); el.setAttribute('data-at', st);
            var S3 = { mine: T('상황판', 'Board'), proj: T('현황', 'Status'), gantt: T('간트', 'Gantt') }, full = { mine: T('상황판', 'the board'), proj: T('프로젝트 현황', 'project status'), gantt: T('간트차트', 'the Gantt') };
            var rest = ['mine', 'proj', 'gantt'].filter(function (k) { return k !== st && k !== _from; })[0];
            var b = function (k, back) { return '<button type="button" data-ring="' + k + '"' + (back ? ' class="back"' : '') + ' onclick="window._pboardRing(\'' + k + '\')" title="' + esc(T('「' + _ring.name + '」 을 ' + full[k] + '에서 보기', 'Show “' + _ring.name + '” in ' + full[k])) + '">' + (back ? '↩ ' : '') + esc(S3[k]) + '</button>'; };
            el.innerHTML = '<span class="pb-ring-g" title="' + esc(T('끌면 옮겨집니다 · 두 번 누르면 원래 자리', 'Drag to move · double-click to reset')) + '">⠿</span>' + b(_from, true) + b(rest)
                + '<button type="button" class="pb-ring-x" onclick="window._pboardRing(\'\')" title="' + esc(T('닫기', 'Dismiss')) + '">✕</button>';
        }
        placeRing(el);
    }
    function followRing() { var el = document.getElementById('pb-ring'); if (el && !el.classList.contains('dragging')) placeRing(el); }
    var _ringRaf = 0;
    document.addEventListener('scroll', function () { if (_ring && !_ringRaf) _ringRaf = requestAnimationFrame(function () { _ringRaf = 0; followRing(); }); }, true);
    window.addEventListener('resize', followRing);
    /** 같은 화면에서 다른 줄을 누르면 돌아가기 줄도 그 줄로 옮겨 간다(떠 있을 때만) */
    function markRing(x) { if (!_ring || !document.getElementById('pb-ring')) return; setRing(x.project, x.name, x.idx, x); paintRing(); }
    /** 상황판에서 그 업무의 줄 — 누른 카드의 것 먼저 */
    function boardRow(r) {
        var rows = [].slice.call(document.querySelectorAll('#planner-board-page .pb-row')).filter(function (el) {
            if (r.kind === 'jira') return el.getAttribute('data-pb-jira') === r.id;
            var n = el.querySelector('.pb-name'), b = n && n.querySelector('b'); return !!n && norm((b || n).textContent) === r.name; });
        return rows.filter(function (el) { return el.classList.contains('pb-picked'); })[0] || rows[0] || null;
    }
    var _gAt = { ring: null, gd: null, n: 0, i: -1 };   // 간트 줄 번호 — 자리를 잴 때마다 전체를 다시 찾지 않게
    function anchorRow() {
        var st = stage();
        if (st === 'mine') return { row: boardRow(_ring), cell: '.pb-name', box: '#planner-board-page' };
        if (st === 'proj') return { row: window._projStatus.find(_ring.project, _ring.name), cell: '.pb-name, .pj-tl-name', box: '#planner-board-page' };
        var gd = window.globalData || [];
        if (_gAt.ring !== _ring || _gAt.gd !== gd || _gAt.n !== gd.length) _gAt = { ring: _ring, gd: gd, n: gd.length, i: _ring.kind ? linkedRow(_ring) : findRow(_ring.name, _ring.idx) };
        return { row: _gAt.i > 0 ? document.querySelector('tr[data-row-index="' + _gAt.i + '"]') : null, cell: 'td.wbs-cell', box: '#table-container' };
    }
    // 🖱 끌어서 옮기면 '줄에서 떨어진 만큼' 을 기억한다(이 PC) — 다른 줄로 가도 같은 간격으로 따라간다
    var RING_KEY = 'gantt_pb_ring_off_v1';
    function ringBase(el) {
        var w = el.offsetWidth, h = el.offsetHeight, a = anchorRow(), r = a.row && a.row.getBoundingClientRect(), box = document.querySelector(a.box), v = box && box.getBoundingClientRect();
        if (!r || !r.height || !v || !v.height) return { x: (window.innerWidth - w) / 2, y: window.innerHeight - 64 - h };
        var c = a.row.querySelector(a.cell) || a.row, cr = c.getBoundingClientRect(), rg = document.createRange(); rg.selectNodeContents(c);
        var end = rg.getBoundingClientRect().right, inline = end + 8 + w <= cr.right;   // 이름 뒤 빈 자리에 들어가면 그 줄에, 아니면 줄 바로 아래
        var y = inline ? r.top + (r.height - h) / 2 : r.bottom - 1, x = inline ? end + 8 : Math.max(cr.left, cr.right - w);
        return { x: Math.max(v.left + 4, Math.min(x, v.right - w - 4)), y: Math.max(v.top + 4, Math.min(y, v.bottom - h - 4)) };
    }
    function placeRing(el) {
        var m = 4, w = el.offsetWidth, h = el.offsetHeight, bar = document.getElementById('modal-taskbar'), br = bar && bar.getBoundingClientRect();
        var floor = br && br.height && br.top > window.innerHeight / 2 ? Math.min(window.innerHeight, br.top) : window.innerHeight;   // 하단 작업표시줄 밑으로 들어가면 다시 못 잡는다
        var main = document.getElementById('app-main'), wall = main ? Math.min(window.innerWidth, main.getBoundingClientRect().right - (parseFloat(main.style.paddingRight) || 0)) : window.innerWidth;   // 오른쪽에 붙은 창 밑으로도 안 들어간다
        var p = ringBase(el), off = readJson(RING_KEY, null) || {};
        el.style.left = Math.round(Math.max(m, Math.min(p.x + (+off.dx || 0), wall - w - m))) + 'px';
        el.style.top = Math.round(Math.max(m, Math.min(p.y + (+off.dy || 0), floor - h - m))) + 'px';
    }
    function dragRing(el) {
        var d = null, moved = false;
        el.addEventListener('pointerdown', function (e) {
            moved = false;
            if (e.button) return;
            var r = el.getBoundingClientRect();
            d = { x: e.clientX, y: e.clientY, l: r.left, t: r.top, base: ringBase(el) };
            // 문서에서 받는다 — 빨리 끌면 첫 움직임에 이미 줄 밖이다
            document.addEventListener('pointermove', move); document.addEventListener('pointerup', end); document.addEventListener('pointercancel', end);
        });
        var move = function (e) {
            if (!d) return;
            if (!moved) {
                if (Math.abs(e.clientX - d.x) + Math.abs(e.clientY - d.y) < 5) return;   // 살짝 흔들린 것은 누르기
                moved = true; el.classList.add('dragging');
            }
            writeJson(RING_KEY, { dx: d.l + e.clientX - d.x - d.base.x, dy: d.t + e.clientY - d.y - d.base.y });
            placeRing(el);
        };
        var end = function () {
            document.removeEventListener('pointermove', move); document.removeEventListener('pointerup', end); document.removeEventListener('pointercancel', end);
            if (d && moved) { var r = el.getBoundingClientRect(); writeJson(RING_KEY, { dx: r.left - d.base.x, dy: r.top - d.base.y }); }
            d = null; el.classList.remove('dragging');
        };
        el.addEventListener('click', function (e) { if (moved) { e.stopPropagation(); e.preventDefault(); moved = false; } }, true);   // 끌고 놓은 것은 누르기가 아니다
        el.addEventListener('dblclick', function (e) {
            if (e.target.closest('button')) return;
            try { localStorage.removeItem(RING_KEY); } catch (x) { /* 무시 */ }
            placeRing(el);
        });
    }
    window._pboardRing = function (to) {
        if (!to || !_ring) { _ring = null; paintRing(); return; }
        if (to === 'gantt') return openTask(_ring.project, _ring.name, _ring.idx, _ring.kind ? _ring : null);
        if (to === 'proj') return goProj(_ring);
        return goBoard();
    };
    /** 프로젝트 현황의 그 프로젝트를 펼치고 그 업무로. 안 열린 프로젝트면 그 파일 하나만 읽는다 */
    async function goProj(x) {
        if (_opening) return;
        _opening = true; noteSide();
        var back = x === _ring && _side.proj && !x.kind;
        try {
            setRing(x.project, x.name, x.idx, x);
            var r = _ring, isOpen = openSheetNames().indexOf(r.project) >= 0, want = isOpen ? { mode: 'open' } : { mode: 'one', name: r.project };
            if (_pjScope.mode !== 'all' && (_pjScope.mode !== want.mode || _pjScope.name !== want.name)) { _pjScope = want; S.team = null; }
            window.openProjectStatus(true);
            for (var i = 0; i < 200 && S.team === null; i++) await new Promise(function (f) { setTimeout(f, 100); });
            if (stage() !== 'proj' || _ring !== r) return;   // 그 사이 다른 데로 갔다
            var shown = function () { return projCtx().projects.some(function (p) { return p.project === r.project; }); };
            if (!shown()) { if (_whoWas === null) _whoWas = _pjWho; _pjWho = ''; paint(); }          // 내가 PM 이 아닌 프로젝트 — 사람 거르기를 푼다
            if (!shown()) { if (window.showToast) window.showToast(T('프로젝트 현황에서 찾지 못했습니다: ', 'Not in project status: ') + r.project, 'warning'); return; }
            window._projStatus.reveal(r.project, r.name);
            var blink = function () { if (window._uiBlink) window._uiBlink(function () { return stage() === 'proj' ? window._projStatus.find(r.project, r.name) : null; }); };
            blink();
            if (back && !window._projDetail.isOpen()) window._projStatus.openItem(r.project, r.name, r.idx);
            if (r.kind && !window._projStatus.has(r.project, r.name)) waitLink(r, blink);   // 카드·JIRA 는 프로젝트보다 늦게 읽힌다
        } finally { _opening = false; }
    }
    async function waitLink(r, blink) {
        for (var i = 0; i < 100; i++) {
            await new Promise(function (f) { setTimeout(f, 150); });
            if (_ring !== r || stage() !== 'proj') return;
            if (window._projStatus.has(r.project, r.name)) { window._projStatus.reveal(r.project, r.name); blink(); return; }
        }
    }
    function goBoard() {
        noteSide();
        var r = _ring, back = _side.mine && !r.kind;
        _backing = back;   // 이슈 카드 창을 저절로 열지 않게
        if (_view === 'proj') { setView('mine'); S.busy = false; }
        if (r.who !== S.who) window._pboardSetWho(r.who);
        window.switchTab('planner');
        if (window._uiBlink) window._uiBlink(function () {
            var el = stage() === 'mine' ? boardRow(r) : null, n = el ? +el.getAttribute('data-pb-i') : -1;
            if (el && back) { back = _backing = false; if (_rows[n] && !window._projDetail.isOpen()) { _picked = rowKey(el); markPicked(); showTask(_cardOf[n], _rows[n]); } }
            return el;
        }, { waitMs: 20000 });
        setTimeout(function () { _backing = false; }, 20000);
    }
    window._pboardGo = function (n) { var x = _rows[n]; if (x) return openTask(x.project, x.name, x.idx); };
    // 노트 줄 = 그 날 일일 노트로(남의 것은 열람 창) · `G` 칩 = 간트의 그 업무로(2026-12-14 사용자 요청)
    // 📔 [2026-12-14 사용자 "일일 노트가 기본이 되도록 통일"] 업무 줄도 노트가 기본(간트는 `G`). 노트에 적힌 적이 없으면 간트로 간다
    var _finding = false;
    //    🔁 [2026-12-15 사용자 "상황판 → 프로젝트 현황 → 간트 순환 고리"] 업무 줄의 기본은 프로젝트 현황이 되고, 노트는 `N` · 간트는 `G`
    //    🔎 [같은 날 사용자 "상황판에도 같은 창"] 이제 기본은 그 자리에서 여는 상세 창(js/118) — 프로젝트 현황은 창의 단추로
    window._pboardTask = function (n) { var x = _rows[n]; if (!x) return; if (window._projDetail) showTask(_cardOf[n], x); else return goProj(x); };
    var _lists = {}, _cardOf = {};   // 카드마다의 업무 목록 · 줄 번호 → 카드
    var LISTS = { due: ['마감', 'Due'], late: ['지연', 'Overdue'], mail: ['메일 업무', 'Mail tasks'] };
    /** ◀ ▶ 로 넘길 차례 — 화면에 보이는 순서(프로젝트 묶음), 접어 둔 프로젝트는 뺀다 */
    function inOrder(cardId) {
        var by = {}, order = [];
        (_lists[cardId] || []).forEach(function (x) { if (!by[x.project]) { by[x.project] = []; order.push(x.project); } by[x.project].push(x); });
        return [].concat.apply([], order.filter(function (p) { return !_fold[cardId + '|' + p]; }).map(function (p) { return by[p]; }));
    }
    function sameTask(a, b) { return a === b || (a.project === b.project && a.idx === b.idx && a.name === b.name); }
    function showTask(cardId, x) {
        markRing(x);
        var mine = _picked, list = inOrder(cardId), at = list.findIndex(function (y) { return sameTask(x, y); }), t = LISTS[cardId] || ['', ''];
        window._projDetail.open(x, { owner: 'mine', status: true, project: x.project, ci: x.ci, meta: x.roles, members3: x.members3, lane: T(t[0], t[1]), at: at, count: list.length, noteDate: function () { return findNoteDate(x); },
            onClose: function (byUser) { if (_picked === mine) { _picked = ''; markPicked(); } if (byUser) autoCards(); },   // 다른 줄을 눌러 닫힌 것이면 그 줄의 표시는 둔다
            act: function (a) {
                if (a === 'status') return goProj(x);
                if (a === 'gantt') return openTask(x.project, x.name, x.idx);
                if (a === 'note') return noteFirst(x);
                // 그 사이 다시 읽었을 수 있으니 지금 목록에서 앞뒤를 찾는다
                var now = inOrder(cardId), i = now.findIndex(function (y) { return sameTask(x, y); }), y = i >= 0 ? now[i + (a === 'next' ? 1 : -1)] : null;
                if (!y) return;
                var k = _rows.findIndex(function (r, m) { return _cardOf[m] === cardId && sameTask(r, y); });
                var el = k >= 0 ? document.querySelector('#planner-board-page .pb-row[data-pb-i="' + k + '"]') : null;   // '외 N건' 안이면 줄이 없다
                _picked = el ? rowKey(el) : ''; markPicked();
                if (el) el.scrollIntoView({ block: 'nearest' });
                showTask(cardId, y);
            } });
    }
    window._pboardTaskNote = function (n) { var x = _rows[n]; if (x) return noteFirst(x); };
    async function noteFirst(x) {
        if (_finding) return;
        _finding = true;
        var date = '';
        try { date = await findNoteDate(x); } catch (e) { console.warn('[planner-board]', e); }
        _finding = false;
        // [2026-12-15 사용자 "일일 노트와 관련 없는데 간트로 이동하네"] 적힌 노트가 없으면 다른 화면으로 보내지 않는다(단추도 적힌 업무에만 보인다)
        if (!date) { if (window.showToast) window.showToast(T('이 업무가 적힌 일일 노트가 없습니다.', 'Not in any daily note.'), 'info', 4000); return; }
        var F = window._dailyFilter; if (F) { F.proj = ''; F.cat = ''; F.q = ''; }   // 거르기에 가려 못 찾지 않게
        window._pboardDay(date);
        if (window._uiBlink) window._uiBlink(function () { return noteTarget({ name: x.name, project: x.project }); });
    }
    // 📔 그 사람의 이번 달·지난달 노트에 적힌 업무 → 가장 최근 날. 한 번 읽어 두고 노트가 저장되거나 새로 읽을 때 버린다
    var _nx = {};
    function noteWho() { return S.who || (window._dailyMyKey ? window._dailyMyKey() : (window._appUserKey || '')); }
    function noteIndex() {
        var key = noteWho();
        if (!key || !window.dailyLoadMonth || !window.dailyLoad) return Promise.resolve({});
        if (_nx.key === key) return _nx.p;
        var me = _nx = { key: key, map: null, p: null };
        me.p = (async function () {
            var t = today0(), days = [], months = [t, new Date(t.getFullYear(), t.getMonth() - 1, 1)], map = {};
            for (var i = 0; i < months.length; i++) { var by = await window.dailyLoadMonth(ymd(months[i])); days = days.concat(Object.keys(daysOf(by, key))); }
            days = days.sort().reverse().slice(0, C.noteFindDays);
            for (var k = 0; k < days.length; k += 5) {
                (await Promise.all(days.slice(k, k + 5).map(function (d) { return loadDoc(d, key).then(function (o) { return { d: d, o: o }; }, function () { return { d: d, o: null }; }); }))).forEach(function (r) {
                    ((r.o && r.o.items) || []).forEach(function (it) { var n = norm(it.name) + '\u0001' + bare(it.project); if (norm(it.name) && !map[n]) map[n] = r.d; });   // 최근 날부터 읽는다
                });
            }
            return map;
        })().catch(function (e) { console.warn('[planner-board] 노트 찾기', e); return {}; }).then(function (m) { me.map = m; return m; });
        return me.p;
    }
    function noteDateIn(map, x) { var n = norm(x.name) + '\u0001'; return [map[n + bare(x.project)], map[n]].filter(Boolean).sort().reverse()[0] || ''; }
    function findNoteDate(x) { return noteIndex().then(function (m) { return noteDateIn(m, x); }); }
    /** 그릴 때 묻는 것 — 아직 안 읽었으면 읽기 시작하고, 끝나면 한 번 다시 그린다 */
    function hasNote(x) {
        if (_nx.key === noteWho() && _nx.map) return !!noteDateIn(_nx.map, x);
        var was = _nx.key; noteIndex(); if (_nx.p && _nx.key !== was) { var me = _nx; me.p.then(function (m) { if (me === _nx && Object.keys(m).length) paint(); }); }
        return false;
    }
    window._pboardNote = function (n) {
        var x = _notes[n]; if (!x) return;
        window._pboardDay(x.date);
        if (window._uiBlink) window._uiBlink(function () { return noteTarget(x.it); });
    };
    /** 열린 노트 화면(내 것 = 일일 노트 표, 남의 것 = 열람 창)에서 그 업무 줄 — 프로젝트까지 맞는 줄 먼저 */
    function noteTarget(it, rootId) {
        var id = rootId || (S.who && !isAll() ? 'daily-view-modal' : 'daily-day-tbl');
        var root = document.getElementById(id);
        if (!root || !root.getClientRects().length && id === 'daily-day-tbl') return null;
        var want = norm(it.name), pj = bare(it.project), byName = null;
        var trs = root.querySelectorAll('tbody tr');
        for (var i = 0; i < trs.length; i++) {
            var b = trs[i].querySelectorAll('b');
            for (var k = 0; k < b.length; k++) {
                if (norm(b[k].textContent) !== want || !trs[i].getClientRects().length) continue;
                if (!pj || trs[i].textContent.indexOf(pj.slice(0, 8)) >= 0) return trs[i];
                byName = byName || trs[i];
            }
        }
        return byName;
    }
    // 🔦 상황판에서 누른 줄 — 다시 그려도 표시가 남는다(어느 카드든 같은 길)
    var _picked = '';
    function rowKey(row) { var c = row.closest('section, .pb-card'); return ((c && c.id) || '') + '|' + row.textContent; }
    function markPicked() {
        var page = document.getElementById('planner-board-page'); if (!page) return;
        [].forEach.call(page.querySelectorAll('.pb-row'), function (r) { r.classList.toggle('pb-picked', !!_picked && rowKey(r) === _picked); });
    }
    document.addEventListener('click', function (e) {
        var row = e.target && e.target.closest ? e.target.closest('#planner-board-page .pb-row') : null;
        if (!row) return;
        _picked = rowKey(row);
        setTimeout(markPicked, 0);   // 누른 일이 다시 그린 뒤에
        // 창이 붙어 좁아지며 카드가 다시 배열되면 누른 줄이 화면 밖으로 밀린다 — 따라간다
        var page = document.getElementById('planner-board-page'), w0 = page ? page.clientWidth : 0;
        setTimeout(function () { var el = page && page.clientWidth !== w0 && page.querySelector('.pb-row.pb-picked'); if (el) el.scrollIntoView({ block: 'nearest' }); }, 250);
    }, true);
    window._pboardNoteAlarm = function (n) {
        var x = _notes[n]; if (!x) return;
        return window.openTaskReminder(x.it.name, [x.it.core, x.it.note, x.it.next].filter(Boolean).join('\n'), bare(x.it.project));
    };
    window._pboardNoteGantt = function (n) { var x = _notes[n]; if (x) return openTask(x.it.project, x.it.name, x.it.rowIdx); };

    function noteCard() {
        var title = !isWeek() ? (S.who ? T('기간 노트', 'Notes') : T('내 노트(기간)', 'My notes')) : (S.who ? T('금주 노트', "This week's notes") : T('금주 내 노트', 'My week'));
        var week = isWeek(), day = selDay(), isToday = day === ymd(new Date()), tool = week ? weekDots(day) : '';
        var go = week && !isToday ? "window._pboardDay('" + day + "')" : (S.who ? 'window._pboardViewNote()' : "window.switchTab('daily')");
        if (!S.note) return card('note', 'notebook', title, null, empty(T('불러오는 중…', 'Loading…')), '', go, tool, noteTip());
        var picked = week && !isToday, sd = picked && S.selDoc && S.selDoc.date === day ? S.selDoc : null;
        if (picked && !sd && !S.noteErr) return card('note', 'notebook', title, null, empty(T('불러오는 중…', 'Loading…')), '', go, tool, noteTip());
        var doc = picked ? (sd && sd.doc) : S.note.doc, shown = 0, has = !!(doc && (doc.items || []).length), body = '', periodCount = 0;
        var TAG = { issue: T('막힘', 'Blocked'), next: T('할 일', 'To do'), note: T('한 일', 'Done') };
        var lines = function (d, date, keys) {
            var out = [];
            keys.forEach(function (k) {
                ((d && d.items) || []).forEach(function (it) {
                    var v = String(it[k] || '').trim();
                    if (v && (!it.project || inScope(it.project))) out.push({ it: it, key: k, text: v, date: date });
                });
            });
            return out;
        };
        var rows = function (list) {
            return grouped('note', list, function (l) { return bare(l.it.project); }, function (l) {
                var n = _notes.push({ it: l.it, date: l.date }) - 1, linked = l.it.project && !l.it.manual;
                return '<div class="pb-row pb-click" onclick="window._pboardNote(' + n + ')" title="' + esc((l.it.name || '') + ' — ' + l.text + '\n' + T('누르면 일일 노트로', 'Open the daily note')) + '">'
                    + (l.key ? '<span class="pb-tag pb-tag-' + l.key + '">' + esc(TAG[l.key]) + '</span>' : '')
                    + byTag(l.it) + '<span class="pb-name"><b>' + esc(l.it.name || '') + '</b> ' + esc(l.text) + '</span>'
                    + (linked ? '<button type="button" class="pb-g" onclick="event.stopPropagation(); window._pboardNoteGantt(' + n + ')" title="' + esc(T('간트의 그 업무로', 'Open in Gantt')) + '">G</button>'
                        : (!S.who && l.it.manual && window.openTaskReminder ? '<button type="button" class="pb-g" onclick="event.stopPropagation(); window._pboardNoteAlarm(' + n + ')" title="' + esc(T('알람 걸기(나에게 메일·텔레그램)', 'Set a reminder')) + '">⏰</button>' : ''))
                    + '</div>';
            }, C.rows);
        };
        if (S.note.period) {
            // 같은 업무는 한 줄 — 가장 최근 날의 상태(막힘 > 할 일 > 한 일)와 적은 날 수
            var map = {}, order = [];
            S.note.docs.forEach(function (d) {
                ((d.doc && d.doc.items) || []).forEach(function (it) {
                    if (it.project && !inScope(it.project)) return;
                    var k = (it._by || '') + '|' + bare(it.project) + '|' + (it.name || ''), m = map[k];
                    if (!m) {
                        var key = String(it.issue || '').trim() ? 'issue' : (String(it.next || '').trim() ? 'next' : 'note');
                        m = map[k] = { it: it, date: d.date, key: key, text: String(it[key] || '').trim(), days: 0 };
                        order.push(m);
                    }
                    m.days++;
                    if (!m.text) m.text = String(it.note || '').trim();
                });
            });
            order.forEach(function (m) { m.text = (m.text ? m.text + ' · ' : '') + T(m.days + '일', m.days + 'd') + ' (' + T('마지막 ', 'last ') + sm(Date.parse(m.date + 'T00:00:00')) + ')'; });
            body = order.length ? '<div class="pb-sec">' + esc(T('적은 날 ' + S.note.total + '일 · 업무 ' + order.length + '건', S.note.total + ' days · ' + order.length + ' tasks'))
                + (S.note.total > C.noteDays ? esc(T(' (최근 ' + C.noteDays + '일만)', ' (latest ' + C.noteDays + ')')) : '') + '</div>' + rows(order)
                : empty(T('이 기간에 적은 노트가 없습니다.', 'No notes in this period.'));
            periodCount = order.length;
        } else if (has) {
            var all = lines(doc, day, ['issue', 'next', 'note']);
            var inside = (doc.items || []).filter(function (it) { return !it.project || inScope(it.project); });
            // ✍️ [2026-12-15] 업무 이름만 적은 항목(직접 추가에 흔하다)도 줄로 — 전엔 글이 있는 항목이 하나라도 있으면 통째로 빠졌다
            inside.forEach(function (it) {
                if (!['issue', 'next', 'note'].some(function (k) { return String(it[k] || '').trim(); })) all.push({ it: it, key: '', text: '', date: day });
            });
            shown = inside.length;
            body = all.length ? rows(all) : empty(T('열린 프로젝트의 업무가 없습니다.', 'Nothing for the open projects.'));
            var hidden = doc.items.length - shown;
            if (hidden) body += '<div class="pb-more">' + esc(T('다른 프로젝트 업무 ' + hidden + '건은 ‘모든 프로젝트’에서', hidden + ' task(s) outside this scope')) + '</div>';
        } else if (picked) {
            body = empty(T(md(Date.parse(day + 'T00:00:00')) + '에는 적은 노트가 없습니다.', 'No notes on ' + day + '.'));
        } else {
            body = empty(T('오늘은 아직 적지 않았습니다.', 'Nothing written today.'));
            if (S.note.last) {
                var prev = lines(S.note.last.doc, S.note.last.date, ['issue', 'next']);
                if (prev.length) body += '<div class="pb-sec">' + esc(T(md(Date.parse(S.note.last.date + 'T00:00:00')) + ' 에 적은 할 일·막힌 일', 'From ' + S.note.last.date)) + '</div>' + rows(prev);
            }
        }
        var msg = S.noteErr || (sd && sd.err) || '', err = msg ? '<div class="pb-err">' + esc(msg) + '</div>' : '';
        if (picked && msg) body = '';
        var foot = (S.who ? '' : '<button class="pb-btn" onclick="window._pboardWrite(\'' + (picked ? day : '') + '\')">✏️ ' + esc(picked ? T(md(Date.parse(day + 'T00:00:00')) + ' 노트 쓰기', 'Write for ' + day) : T('내 노트 쓰기', 'Write')) + '</button>');
        return card('note', 'notebook', title, has ? shown : (S.note.period ? periodCount : null), err + body, foot, go, tool, noteTip());
    }
    function weekDots(sel) {
        var w = weekRange(), days = S.week || {}, t = ymd(new Date()), h = '<span class="pb-week" title="' + esc(T('요일을 누르면 그 날 노트(초록 = 적은 날)', 'Pick a day (green = has notes)')) + '">';
        for (var i = 0; i < 7; i++) {
            var d = addDays(w.mon, i), k = ymd(d);
            if (i >= C.weekDays && !days[k] && k !== t) continue;
            h += '<button type="button" data-pb-day="' + k + '" class="pb-day' + (k === sel ? ' sel' : '') + (days[k] ? ' on' : '') + (k === t ? ' today' : '') + '" onclick="window._pboardPickDay(event, \'' + k + '\')" title="' + esc(md(d.getTime()) + ' — ' + (days[k] ? T('적음', 'written') : T('없음', 'empty'))) + '">'
               + esc(DOW[window._currentLang === 'en' ? 'en' : 'ko'][d.getDay()]) + '</button>';
        }
        return h + '</span>';
    }
    // 다른 사람 노트는 읽기 전용 열람 창(js/59)으로
    window._pboardViewNote = function (date) {
        var d = date || (S.note && S.note.doc ? S.note.date : (S.note && S.note.last ? S.note.last.date : ymd(new Date())));
        if (isAll()) { window._pboardDay(d); return; }
        if (window.dailyOpenView) window.dailyOpenView(S.who, d);
    };
    window._pboardDay = function (k) {
        if (S.who && !isAll()) { window._pboardViewNote(k); return; }
        window._dailyView = 'day';
        defaultWho();
        window.switchTab('daily');
        window._dailyTabDate = k;
        if (window.dailyRenderTab) window.dailyRenderTab();
    };
    // 화면을 옮기지 않고 창만 연다 — 옮기면 상황판이 좁은 칸이 된다(2026-12-14 사용자 지적)
    window._pboardWrite = function (date) {
        if (window.dailyOpenModal) window.dailyOpenModal(date || ymd(new Date()));
    };

    var ST = { '막힘': ['막힘', 'Blocked', 'blocked'], '대기': ['결정·요청', 'Decision', 'decision'], '진행': ['진행 중', 'Active', 'todo'], '완료': ['해결', 'Solved', 'done'] };
    function jiraProjects(i) { return (S.jiraMap || {})[String(i.key || '').split('-')[0].toUpperCase()] || []; }
    /** 범위를 고르면 그 프로젝트에 등록된 JIRA 코드의 이슈만 */
    function jiraShown() { if (jiraByProject()) return S.jp; return (S.jira === null || !filtered()) ? S.jira : S.jira.filter(function (i) { return jiraProjects(i).some(inScope); }); }
    function jiraTotalShown() { if (jiraByProject()) return S.jpTotal; return filtered() ? (jiraShown() || []).length : S.jiraTotal; }
    function jiraKeys() { var m = {}; (jiraShown() || []).forEach(function (i) { m[String(i.key || '').toUpperCase()] = 1; }); return m; }
    /** 손대지 않은 JIRA 자동 카드 — '내 JIRA' 에 이미 보이는 것만 뺀다(조회에 실패하면 아무것도 안 뺀다) */
    function inJiraCard(c, mine) { return !!(c.autoKey && mine[String(c.autoKey).toUpperCase()]); }
    // 범위를 고르면 그 프로젝트 업무가 든 카드만(프로젝트 없는 카드는 '모든 프로젝트'에서)
    function cardInScope(c) { return !filtered() || (c.projs || []).some(inScope); }
    /** 지금 열려 있는 카드 + (기간을 골랐으면) 그 안에 해결한 카드 */
    function cardLive(c) { return c.status !== '완료' || (!isWeek() && !!c.statusDate && inRange(Date.parse(c.statusDate + 'T00:00:00'))); }
    function openCards() {
        var order = { '막힘': 0, '대기': 1, '진행': 2, '완료': 3 };
        var mine = jiraKeys();
        return (S.cards || []).filter(function (c) { return cardLive(c) && !inJiraCard(c, mine) && cardInScope(c); })
            .sort(function (a, b) { return (order[a.status] - order[b.status]) || ((b.statusDays || 0) - (a.statusDays || 0)); });
    }
    /** 그 카드의 주인 계정('' = 나) — 전체 보기에선 카드마다 다르다 */
    function cardOwner(c) { return isAll() ? (c && c._owner) || '' : S.who; }
    function cardsCard() {
        var body;
        if (S.cards === null) body = empty(T('불러오는 중…', 'Loading…'));
        else {
            var list = openCards();
            body = (S.cardErr ? '<div class="pb-err">' + esc(S.cardErr) + '</div>' : '')
                + (list.length ? grouped('cards', list, function (c) { return (c.projs || []).filter(inScope)[0] || ''; }, function (c) {
                    var s = ST[c.status] || ST['진행'];
                    var col = (window.GANTT_STATUS_COLORS || {})[s[2]] || { color: '#555', bg: '#fff' };
                    var due = c.due ? (c.overdue ? T('기한 지남', 'overdue') : 'D-' + c.dLeft) : (c.statusDays ? T(c.statusDays + '일째', c.statusDays + 'd') : '');
                    var pj = bare((c.projs || []).filter(inScope)[0]), l = linkRow({ kind: 'card', project: pj, name: c.title, id: c.id, gname: (c.lastTask || {})[pj] || '' }, 'window.wbOpenBundle(\'' + esc(c.id) + '\'' + (cardOwner(c) ? ', \'' + esc(cardOwner(c)) + '\'' : '') + ')');
                    return '<div class="pb-row pb-click" onclick="' + l + '" title="' + esc(c.title + (c.lastTodo ? ' — ' + c.lastTodo : '')) + '">'
                        + '<span class="pb-st" style="color:' + col.color + '; background:' + col.bg + '; border-color:' + col.color + ';">' + esc(T(s[0], s[1])) + '</span>'
                        + byTag(c) + '<span class="pb-name">' + esc(c.title) + '</span>'
                        + '<span class="pb-date' + (c.overdue ? ' pb-red' : '') + '">' + esc(due) + '</span>' + '</div>';
                }, C.cardRows)
                : empty(T('지켜보는 이슈 카드가 없습니다.', 'No open issue cards.')));
            var mine = jiraKeys(), hid = S.cards.filter(function (c) { return c.status !== '완료' && inJiraCard(c, mine) && cardInScope(c); }).length;
            var out = S.cards.filter(function (c) { return c.status !== '완료' && !cardInScope(c); }).length;
            if (out) body += '<div class="pb-more">' + esc(T('다른 프로젝트·프로젝트 없는 카드 ' + out + '건은 ‘모든 프로젝트’에서', out + ' card(s) outside this scope')) + '</div>';
            if (hid) body += '<div class="pb-more pb-hid">' + esc(T('손대지 않은 JIRA 자동 카드 ' + hid + '건은 ‘' + jiraTitle() + '’에 있습니다.', hid + ' untouched JIRA card(s) are under ' + jiraTitle() + '.')) + '</div>';
        }
        return card('cards', 'target', T('이슈 카드', 'Issue cards'), S.cards ? openCards().length : null, body, '', S.who ? 'window._pboardCards()' : 'window.wbOpen()', '', cardsTip());
    }

    window._pboardCards = async function () { if (window._wbWho) await window._wbWho(isAll() ? '' : S.who); window.wbOpen(); };

    function shortDate(v) { var t = Date.parse(String(v || '').replace(/([+-]\d\d)(\d\d)$/, '$1:$2')); if (!t) return ''; var d = new Date(t); return (d.getMonth() + 1) + '/' + d.getDate(); }
    function jiraTitle() { return S.who ? 'JIRA' : (jiraByProject() ? T('프로젝트 JIRA', 'Project JIRA') : T('내 JIRA', 'My JIRA')); }
    // ⏳ '미응답 N일' 판정·칩은 js/70 한 곳(JIRA 목록과 같다)
    function jiraWait(i) { return window._jiraWaitDays ? window._jiraWaitDays(i) : -1; }
    function waitChip(n) { return window._jiraWaitChip(n); }
    function jiraCard() {
        var proj = jiraByProject(), err = S.jiraErr || (proj ? S.jpErr : '');
        var tool = S.who ? '' : '<button type="button" class="pb-jwho" data-pb-jwho onclick="window._pboardJiraWho(event, this)" style="' + window._uiPillStyle(false) + '" title="'
            + esc(T('누구 담당까지 볼지 고르기', 'Choose whose issues to show')) + '">' + esc(proj ? T('프로젝트 전체', 'Whole project') : T('내 담당', 'Assigned to me')) + ' ▾</button>';
        var body, foot = '', list = jiraShown(), scoped = filtered(), moved = !isWeek() && _period.mode !== 'all';
        var waiting = S.jira === null || (proj && !err && S.jp === null) || (scoped && !S.jiraErr && S.tasks === null);   // 코드 ↔ 프로젝트 짝은 업무를 읽어야 안다
        if (waiting) body = empty(T('불러오는 중…', 'Loading…'));
        else if (err) {
            body = '<div class="pb-err">' + esc(err) + '</div>';
            if (S.jiraLogin) foot = '<button class="pb-btn" onclick="window.openSapLoginSettings && window.openSapLoginSettings(\'saplogin-sec-jira\')">⚙️ ' + esc(T('JIRA 로그인 설정', 'JIRA login')) + '</button>';
        } else if (!list.length) {
            body = empty(proj ? (!S.jpCodes.length ? T('보고 있는 프로젝트에 등록된 JIRA 코드가 없습니다(프로젝트 개요 ▸ 모델 카드).', 'No JIRA code is registered for these projects.')
                    : moved ? T('이 기간에 바뀐 이슈가 없습니다.', 'No issues updated in this period.') : T('미해결 이슈가 없습니다.', 'No open issues.'))
                : scoped && S.jira.length ? T('열린 프로젝트의 JIRA 이슈가 없습니다(전체 ' + S.jira.length + '건).', 'No issues for the open projects.')
                : moved ? T('이 기간에 바뀐 담당 이슈가 없습니다.', 'No assigned issues updated in this period.')
                : (S.who ? T('담당 미해결 이슈가 없습니다.', 'No open issues assigned.') : T('내 담당 미해결 이슈가 없습니다.', 'No open issues assigned to you.')));
        } else {
            var by = {}, names = [];
            list.forEach(function (i) { var k = i.status || '—'; if (!by[k]) { by[k] = 0; names.push(k); } by[k]++; });
            names.sort(function (a, b) { return by[b] - by[a]; });
            var lim = S.jiraAll ? list.length : C.jiraRows;
            var pOf = function (i) { var p = jiraProjects(i); return p.filter(inScope)[0] || p[0] || (String(i.key || '').split('-')[0] + ' (JIRA)'); };
            // 프로젝트 순서는 그대로, 그 안에서 미응답(오래된 것)부터
            var pOrder = []; list.forEach(function (i) { var p = pOf(i); if (pOrder.indexOf(p) < 0) pOrder.push(p); });
            list = list.slice().sort(function (a, b) { return pOrder.indexOf(pOf(a)) - pOrder.indexOf(pOf(b)) || jiraWait(b) - jiraWait(a); });
            var nWait = list.filter(function (i) { return jiraWait(i) >= 0; }).length;
            body = '<div class="pb-jsum">' + names.map(function (n) { return '<span>' + esc(n) + ' <b>' + by[n] + '</b></span>'; }).join('') + (nWait ? '<span class="pb-wait-n">' + esc(T('미응답', 'No reply')) + ' <b>' + nWait + '</b></span>' : '') + '</div>'
                + grouped('jira', list, pOf, function (i) {
                    var wait = jiraWait(i);
                    var key = String(i.key || '').replace(/[^A-Za-z0-9_-]/g, '');
                    var tip = [i.key + ' ' + (i.summary || ''), [i.status, i.priority, i.issuetype, T('담당 ', 'assignee ') + (i.assignee || '—')].filter(Boolean).join(' · '),
                               (i.created ? T('생성 ', 'created ') + shortDate(i.created) : '') + (i.updated ? T(' · 변경 ', ' · updated ') + shortDate(i.updated) : '')].filter(Boolean).join('\n');
                    var jp = jiraProjects(i), l = linkRow({ kind: 'jira', project: bare(jp.filter(inScope)[0] || jp[0]), name: i.key + ' ' + (i.summary || ''), id: key }, 'window._jiraOpenIssueModal && window._jiraOpenIssueModal(\'' + key + '\')');
                    return '<div class="pb-row pb-click" data-pb-jira="' + key + '" onclick="' + l + '" title="' + esc(tip) + '">'
                        + '<span class="pb-st jira-st-open">' + esc(i.status || '—') + '</span><span class="pb-key">' + esc(i.key) + '</span>'
                        + '<span class="pb-name">' + esc(i.summary || '') + '</span>' + (proj ? '<span class="pb-jas">' + esc(i.assignee || '—') + '</span>' : '') + '' + (wait >= 0 ? waitChip(wait) : '<span class="pb-date">' + esc(shortDate(i.updated)) + '</span>') + '</div>';
                }, lim);
            if (list.length > C.jiraRows) foot = '<button class="pb-btn" data-pb-jira-all onclick="window._pboardJiraAll()">' + esc(S.jiraAll ? T('접기', 'Less') : T('모두 보기', 'Show all')) + '</button>';
        }
        if (proj && !waiting && !err) {
            if (S.jpTotal > S.jp.length) body += '<div class="pb-more">' + esc(T('최근 ' + S.jp.length + '건만 보입니다(전체 ' + S.jpTotal + '건).', 'Latest ' + S.jp.length + ' of ' + S.jpTotal + '.')) + '</div>';
            if (S.jpBad.length) body += '<div class="pb-err">' + esc(T('조회하지 못한 JIRA 코드: ', 'Unreadable JIRA codes: ') + S.jpBad.join(', ')) + '</div>';
        }
        return card('jira', 'bug', moved ? T('기간에 바뀐 JIRA', 'JIRA updated') : jiraTitle(), waiting || err ? null : jiraTotalShown(), body, foot, S.who ? '' : "window.switchTab('jira')", tool, jiraTip());
    }
    window._pboardJiraAll = function () { S.jiraAll = !S.jiraAll; paint(); };

    // 📒 [2026-12-18 사용자 요청 "지속 업무가 관리되지 못한다 — 상황판에서 모니터링하고 일일 노트에서 상태를 바꿔 종료"] 지속 업무 = 일일 노트 원장(js/59)에서
    //    마지막 상태가 한 일이 아닌 업무. 막힘 → 결정·요청 → 할 일 순, 할 일인데 기록이 며칠째 없으면 정체. 누르면 오늘 노트 쓰기 창에 그 업무가 담긴 채 열린다(현황 상자로 상태 변경·종료).
    //    판정(상태·N일째·정체)은 코드 — AI 0회. 다른 사람 상황판에선 보기만.
    var _ledgerRows = [];
    function ledgerList() {
        if (!S.ledger || !window._dailyLedgerOpen) return null;
        var stale = (window.DAILY_LEDGER || {}).staleDays || 5;
        return window._dailyLedgerOpen(S.ledger, ymd(today0()), null, true).filter(function (o) { return !filtered() || inScope(o.e.project); }).map(function (o) {
            o.stale = o.st === '진행' && o.ago >= stale; return o;
        });
    }
    function ledgerRowHtml(o) {
        var n = _ledgerRows.push(o) - 1, lab = window._ganttStatusLabel ? window._ganttStatusLabel(o.st) : o.st;
        var chip = '<span style="' + (window._ganttStatusChipStyle ? window._ganttStatusChipStyle(o.st) : '') + ' flex-shrink:0;">' + esc(lab) + '</span>';
        var tip = o.hist.map(function (h) { return h.d.slice(5) + ' ' + (window._ganttStatusLabel ? window._ganttStatusLabel(h.st) : h.st) + (h.m ? ' — ' + h.m : ''); }).join('\n');
        return '<div class="pb-row pb-click" data-pb-ledger="' + n + '" onclick="window._pboardLedgerOpen(' + n + ')" title="' + esc(tip + '\n' + (S.who ? T('누르면 마지막으로 적은 날의 일일 노트(보기 전용)', 'Opens the last note with this task') : T('누르면 오늘 일일 노트에 담겨 열립니다 — 현황 상자로 상태 변경·종료', 'Opens today\'s note with this task'))) + '">' + chip +
            byTag(o.e) + '<span class="pb-name">' + esc(o.e.name) + '</span>' +
            '<span class="pb-date" title="' + esc(T('시작일 ~ 마지막 기록', 'Started ~ last entry')) + '">' + esc(sm(Date.parse(o.hist[0].d + 'T00:00:00')) + '~' + (o.ago > 0 ? sm(Date.parse(o.hist[o.hist.length - 1].d + 'T00:00:00')) : '')) + '</span>' +
            '<span class="pb-date pb-red">' + esc(T(o.days + '일째', 'Day ' + o.days)) + '</span>' +
            (o.stale ? '<span class="pb-date" style="color:#e8590c; font-weight:bold;" title="' + esc(T('할 일인데 기록이 ' + o.ago + '일째 없습니다', 'No entry for ' + o.ago + ' days')) + '">⏳' + esc(T(o.ago + '일 정체', o.ago + 'd idle')) + '</span>' : '') +
            '</div>';
    }
    function ledgerCard() {
        var list = ledgerList();
        var go = S.who ? '' : 'window._pboardWrite()';
        if (list === null) return card('ledger', 'repeat', T('지속 업무', 'Continuing'), null, empty(T('불러오는 중…', 'Loading…')), '', go, '', ledgerTip());
        _ledgerRows = [];
        var cnt = { '지연': 0, '대기': 0, '진행': 0 }, stale = 0;
        list.forEach(function (o) { cnt[o.st]++; if (o.stale) stale++; });
        var sum = list.length ? '<div class="pb-sec">' + esc(T('막힌 일 ' + cnt['지연'] + ' · 결정·요청 ' + cnt['대기'] + ' · 할 일 ' + cnt['진행'] + (stale ? ' · 정체 ' + stale : ''), 'Blocked ' + cnt['지연'] + ' · Decision ' + cnt['대기'] + ' · To do ' + cnt['진행'] + (stale ? ' · Idle ' + stale : ''))) + '</div>' : '';
        var body = list.length ? sum + grouped('ledger', list.slice(0, 40), function (o) { return String(o.e.project || '').replace(/\.json$/i, ''); }, ledgerRowHtml, 40)
                               : empty(S.ledgerErr || T('끝나지 않은 지속 업무가 없습니다. 일일 노트에서 업무의 현황을 한 일로 바꾸면 종료됩니다.', 'No open continuing tasks.'));
        var err = S.ledgerErr && list.length ? '<div class="pb-err">' + esc(S.ledgerErr) + '</div>' : '';
        return card('ledger', 'repeat', T('지속 업무', 'Continuing'), list.length, err + body, '', go, '', ledgerTip());
    }
    window._pboardLedgerOpen = function (n) {
        var o = _ledgerRows[n]; if (!o) return;
        if (!S.who) { if (window.dailyOpenTask) window.dailyOpenTask(o.key); return; }
        // 👀 [2026-12-21 사용자 지적 "지속 업무 행을 눌러도 상세로 안 감"] 남·전체 상황판은 그 업무를 마지막으로 적은 날의 노트를 연다(보기 전용) + 그 줄 깜박임
        var last = (o.hist || [])[o.hist.length - 1], d = last && last.d;
        if (!d) { if (window.showToast) window.showToast(T('이 업무가 적힌 노트 날짜를 모릅니다.', 'No note date for this task.'), 'info'); return; }
        var F = window._dailyFilter; if (F && isAll()) { F.proj = ''; F.cat = ''; F.q = ''; }
        window._pboardDay(d);
        if (window._uiBlink) window._uiBlink(function () { return noteTarget({ name: o.e.name, project: o.e.project }); });
    };

    function tiles(b) {
        var blocked = openCards().filter(function (c) { return c.status === '막힘'; }).length
            + noteLines(S.note && S.note.doc, 'issue').length;
        var decide = openCards().filter(function (c) { return c.status === '대기'; }).length;
        var tile = function (id, label, n, tone, to) {
            return '<button class="pb-tile' + (n ? ' pb-' + tone : '') + '" data-pb-tile="' + id + '" onclick="window._pboardFocus(\'' + to + '\')"' + (tileTip(id) ? ' title="' + esc(tileTip(id)) + '"' : '') + '>'
                + '<span class="pb-tile-n">' + (n == null ? '…' : n) + '</span><span class="pb-tile-l">' + esc(label) + '</span></button>';
        };
        var ready = S.tasks !== null;
        var jErr = S.jiraErr || (jiraByProject() ? S.jpErr : '');
        var jiraN = (S.jira === null || (jiraByProject() && !jErr && S.jp === null) || (filtered() && !ready && !jErr)) ? null : (jErr ? '–' : jiraTotalShown());
        return '<div class="pb-tiles">'
            + tile('blocked', T('막힌 것', 'Blocked'), S.cards === null && !S.note ? null : blocked, 'bad', blocked && openCards().some(function (c) { return c.status === '막힘'; }) ? 'cards' : 'note')
            + tile('decide', T('결정·요청', 'Decisions'), S.cards === null ? null : decide, 'ask', 'cards')
            + tile('ledger', T('지속 업무', 'Continuing'), (S.ledger === null || !ledgerList()) ? null : ledgerList().length, 'ask', 'ledger')
            + tile('due', isWeek() ? T('이번 주 마감', 'Due this week') : T('기간 마감', 'Due'), ready ? b.due.length : null, 'info', 'due')
            + tile('late', T('지연', 'Overdue'), ready ? b.late.length : null, 'bad', 'late')
            + tile('mail', T('메일 업무', 'Mail'), ready ? b.mail.length : null, 'info', 'mail')
            + tile('jira', jiraTitle(), jiraN, jErr ? 'none' : 'info', 'jira')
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
        var w = weekRange();
        var s = isWeek() ? T('오늘 ', 'Today ') + (t.getMonth() + 1) + T('월 ', '/') + t.getDate() + T('일 (', ' (') + DOW[window._currentLang === 'en' ? 'en' : 'ko'][t.getDay()] + ')'
            + T(' · 이번 주 ', ' · week ') + sm(w.from) + '~' + sm(w.to)
            // 기간 이름은 단추가 말한다 — 여기엔 날짜만
            : _period.mode === 'all' ? T('모든 날짜', 'All dates')
            : _period.mode === 'seg' ? _period.label + ' · ' + periodSpan() + ' · ' + _period.project : periodSpan();
        if (S.progress) s += ' · ' + T('프로젝트 읽는 중 ', 'reading ') + S.progress;
        else if (S.busy) s += ' · ' + T('불러오는 중', 'loading');
        return s;
    }
    function paintHead() { var el = document.getElementById('pb-date-label'); if (el) el.textContent = headText(); }

    // 🖱 [2026-12-18 사용자 요청 "각 박스를 마우스로 잡아서 위치 이동 · 마지막 줄 빈 공간은 길게 채워서"] 카드 위치 바꾸기 + 마지막 줄 채우기.
    //    끌기는 공용 `_ddReorder`(js/19b, 'grid' = 읽는 순서)에 맡기고 카드 머리를 잡을 때만 끈다. 순서는 이 PC 에 기억(`gantt_pb_card_order_v1`, 새 카드는 기본 순서 자리에).
    //    마지막 줄이 모자라면 그 줄의 카드들이 남는 칸까지 나눠 가진다(`fillLastRow` — 화면 폭이 바뀔 때마다 다시).
    var CARD_ORDER_KEY = 'gantt_pb_card_order_v1';
    function orderedCards(pairs) {
        var list = window._ddReorder ? window._ddReorder.order(CARD_ORDER_KEY, pairs, function (x) { return x[0]; }) : pairs;
        return list.map(function (x) { return x[1]; }).join('');
    }
    function cardOrderBar() {
        var custom = false; try { custom = !!localStorage.getItem(CARD_ORDER_KEY); } catch (e) { /* 무시 */ }
        return custom ? '<div class="pb-order-bar"><button type="button" class="pb-btn" onclick="window._pboardCardReset()" title="' + esc(T('카드 위치를 처음 순서로 되돌립니다', 'Restore the default card order')) + '">↺ ' + esc(T('카드 위치 초기화', 'Reset card order')) + '</button></div>' : '';
    }
    window._pboardCardReset = function () { if (window._ddReorder) window._ddReorder.reset(CARD_ORDER_KEY); paint(); };
    function fillLastRow() {
        // 마지막 줄이 덜 찼으면, 그 빈 칸 바로 위 카드를 아래로 한 줄 더 길게(grid-row: span 2) 늘려 빈 자리를 채운다.
        var grid = document.querySelector('#planner-board-page .pb-grid'); if (!grid) return;
        var cards = [].slice.call(grid.children).filter(function (el) { return el.classList && el.classList.contains('pb-card'); });
        cards.forEach(function (el) { el.style.gridColumn = ''; el.style.gridRow = ''; });
        var cols = String(getComputedStyle(grid).gridTemplateColumns || '').split(/\s+/).filter(function (x) { return /\d/.test(x); }).length;
        if (cols < 2 || cards.length <= cols) return;           // 한 줄뿐이면 늘릴 위쪽 카드가 없다
        var r = cards.length % cols; if (!r) return;            // 마지막 줄이 꽉 찼다
        var rows = Math.ceil(cards.length / cols), prev = (rows - 2) * cols;
        for (var c = r; c < cols; c++) cards[prev + c].style.gridRow = 'span 2';
    }
    window._pboardFillLastRow = fillLastRow;
    var _fillRO = null, _fillT = 0;
    function wireCards(page) {
        var grid = page.querySelector('.pb-grid'); if (!grid) return;
        if (window._ddReorder) window._ddReorder.init(grid, CARD_ORDER_KEY, 'data-pb-card', 'pb-dragging', {
            axis: 'grid', handle: '.pb-card-h',
            onSave: function (order) { try { localStorage.setItem(CARD_ORDER_KEY, JSON.stringify(order)); } catch (e) { /* 이번 화면 순서만 바뀐 채 */ } fillLastRow(); var bar = page.querySelector('.pb-order-bar'); if (!bar) { var d = document.createElement('div'); d.innerHTML = cardOrderBar(); if (d.firstChild) page.insertBefore(d.firstChild, grid); } }
        });
        fillLastRow();
        if (!_fillRO && window.ResizeObserver) {   // 여백 창이 열리고 닫혀 폭이 바뀌면 줄 수가 달라진다
            _fillRO = new ResizeObserver(function () { cancelAnimationFrame(_fillT); _fillT = requestAnimationFrame(fillLastRow); });
            _fillRO.observe(page);
        }
    }
    function paint() {
        paintHead();
        paintWho();
        paintScope();
        paintPeriod();
        setTimeout(markPicked, 0);
        syncView();
        var page = document.getElementById('planner-board-page');
        if (!page || !(isActive() || isSplit())) return;
        if (_view === 'proj' && window._projStatus) { _rows = []; _notes = []; _links = []; return window._projStatus.paint(page, projCtx()); }
        var b = buckets();
        _rows = []; _notes = []; _links = []; _lists = {}; _cardOf = {};
        var top = page.scrollTop;
        var mineOnly = function (go) { return S.who ? '' : go; };   // 그 화면들은 내 것/열린 프로젝트 화면이라
        var lateFoot = (b.late.length && !S.who) ? '<button class="pb-btn" onclick="window.openOverdueCleanup()">🧹 ' + esc(T('밀린 업무 정리', 'Clean up')) + '</button>' : '';
        page.innerHTML = tiles(b)
            + (S.taskErr ? '<div class="pb-err">⚠️ ' + esc(S.taskErr) + '</div>' : '')
            + cardOrderBar()
            + '<div class="pb-grid">'
            + orderedCards([
                ['note', noteCard()],
                ['cards', cardsCard()],
                ['ledger', ledgerCard()],
                ['due', card('due', 'calendar-due', isWeek() ? T('이번 주 마감', 'Due this week') : T('기간 마감', 'Due in period'), S.tasks === null ? null : b.due.length, taskRows('due', b.due, function (x) { return md(x.end); }), '', mineOnly("window.switchTab('weekly')"), '', dueTip())],
                ['mail', card('mail', 'mail', isWeek() ? T('이번 주 들어온 메일 업무', 'Mail tasks this week') : T('기간에 들어온 메일 업무', 'Mail tasks in period'), S.tasks === null ? null : b.mail.length,
                   taskRows('mail', b.mail, function (x) { return md(x.start); }), '', mineOnly("window.switchTab('psummary')"), '', mailTip())],
                ['jira', jiraCard()],
                // 🔖 [2026-12-21 사용자 요청 "카드 위치 초기화는 이 배치(첨부)로"] 기본 순서 = 노트·이슈 카드·지속 업무 / 마감·메일 업무·JIRA / 지연(맨 끝)
                ['late', card('late', 'alarm', T('지연', 'Overdue'), S.tasks === null ? null : b.late.length,
                   taskRows('late', b.late.slice().reverse(), function (x) { return md(x.end); }, true), lateFoot, '', '', lateTip())]
            ])
            + '</div>';
        wireCards(page);
        page.scrollTop = top;
    }
    window._pboardPaint = paint;

    // 🚦 [2026-12-15 사용자 "개인 업무와 거리가 있으니 사이드바 하단으로"] 프로젝트 현황은 사이드바 아래 메뉴로 들어온다.
    //    화면은 상황판 자리를 그대로 쓰고(범위·기간·사람 고르기), 제목과 사이드바 강조만 바꾼다
    function setView(v) {
        _view = v === 'proj' ? 'proj' : 'mine';
        try { localStorage.setItem(VIEW_KEY, _view); } catch (e) { /* 기억만 못 한다 */ }
    }
    window._pboardSetView = setView;
    window.openProjectStatus = function (keepOne) {
        closePop();
        if (keepOne !== true && _whoWas !== null) { _pjWho = _whoWas; _whoWas = null; }
        if (keepOne !== true && _pjScope.mode === 'one') { _pjScope = { mode: 'open' }; S.team = null; }   // 메뉴로 들어오면 늘 열린 프로젝트
        if (S.who) window._pboardSetWho('');   // 상황판에서 남을 보던 중이면 나로(이슈 카드는 내 것)
        var changed = _view !== 'proj';
        setView('proj');
        if (changed) S.busy = false;
        window.switchTab('planner');
    };
    function syncView() {
        var proj = _view === 'proj';
        if (window._projDetail && window._projDetail.isOpen() && window._projDetail.owner() !== (proj ? 'proj' : 'mine')) window._projDetail.close();   // 업무 상세 창은 연 화면의 것
        paintRing();
        // 📐 [2026-12-15 사용자 "전체를 다 사용해도 될 것 같은데"] 프로젝트 현황은 화면 폭 전부 — 여백 창이 열리면 다른 페이지 폭(1200)까지 줄어든다
        var wrap = document.querySelector('#tab-planner > .concept-tab-wrap');
        if (wrap) { wrap.classList.toggle('pj-full', proj); if (proj) wrap.dataset.fitCap = '1200'; else delete wrap.dataset.fitCap; }
        var menu = document.getElementById('rpt-view-toggle-planner'), title = document.getElementById('pj-title');
        if (menu) menu.style.display = proj ? 'none' : 'flex';
        if (title) title.style.display = proj ? '' : 'none';
        var grp = document.getElementById('pj-group');
        if (grp) { grp.style.display = proj ? '' : 'none'; grp.textContent = '📊 ' + T('묶기: ', 'Group: ') + groupLabel() + ' ▾'; }
        var mine = document.querySelector('#app-sidebar .sb-item[data-tab="projstatus"]');
        if (!mine) return;
        var on = proj && isActive();
        var was = mine.classList.contains('active');
        mine.classList.toggle('active', on);
        var planner = document.querySelector('#app-sidebar .sb-item[data-tab="weekly"]');
        if (planner && on) planner.classList.remove('active');
        if (planner && !on && was && isActive()) planner.classList.add('active');
        if (on !== was && window._sbSubRefresh) window._sbSubRefresh();   // 플래너 하위 메뉴는 그 항목이 꺼지면 접는다
    }

    /** 프로젝트 현황(js/116)에 주는 것 — 읽은 자료와 '그 자리로 가기' */
    function projCtx() {
        var names = pjNames();
        return {
            projects: (S.team || []).filter(function (p) { return inScope(p.project) && (!names || p.owners.some(function (o) { return names[o]; })); }),
            cards: S.cards || [], jira: (S.pj && S.pj.by) || {}, jiraCut: !!(S.pj && S.pj.cut), jiraWait: jiraWait, waitChip: waitChip, who: S.who, ready: S.team !== null && S.team !== undefined, progress: S.teamProgress || '', err: S.teamErr || '',
            group: _pjGroup, openOnly: curScope().mode === 'open', openCount: openSheetNames().length, person: _pjWho ? pjWhoLabel() : '', range: range, isWeek: isWeek, repaint: paint,
            go: function (x) {
                if (x.kind === 'card') { var oc = (S.cards || []).filter(function (c) { return c.id === x.cardId; })[0]; if (window.wbOpenBundle) window.wbOpenBundle(x.cardId, (oc ? cardOwner(oc) : (isAll() ? '' : S.who)) || undefined); return; }
                if (x.kind === 'jira') { if (window._jiraOpenIssueModal) window._jiraOpenIssueModal(x.issue); return; }
                if (x.kind === 'note') return openNote(x);
                return openTask(x.project, x.name, x.idx);   // 업무는 간트로(순환 고리), 노트는 `N`
            },
            note: noteFirst, hasNote: hasNote, noteDate: findNoteDate,
            mark: function (x) {
                var c = x.kind === 'card' ? (S.cards || []).filter(function (k) { return k.id === x.cardId; })[0] : null;
                markRing({ project: x.project, name: x.name, idx: x.idx, kind: x.kind === 'card' || x.kind === 'jira' ? x.kind : '', id: x.cardId || x.issue || '', gname: ((c && c.lastTask) || {})[x.project] || '' });
            },
            gantt: function (x) { return openTask(x.project, x.name, x.idx); }
        };
    }
    /** 팀원 누구든 그 날 노트의 그 업무로 — 내 것이면 일일 노트, 남의 것이면 열람 창 */
    function openNote(x) {
        var me = String((window._dailyMyKey ? window._dailyMyKey() : (window._appUserKey || '')) || '').toLowerCase();
        if (String(x.key || '').toLowerCase() === me && !S.who) {
            var F = window._dailyFilter; if (F) { F.proj = ''; F.cat = ''; F.q = ''; }
            window._pboardDay(x.date);
        } else if (window.dailyOpenView) window.dailyOpenView(x.key, x.date);
        var root = String(x.key || '').toLowerCase() === me && !S.who ? 'daily-day-tbl' : 'daily-view-modal';
        if (window._uiBlink) window._uiBlink(function () { return noteTarget({ name: x.name, project: x.project }, root); });
    }

    // ── 화면을 창으로 ───────────────────────────────────────────────────
    var _home = null;   // 창으로 옮겨 둔 화면과 그 원래 자리 { panel, mark }
    function activeName() { var p = document.querySelector('.tab-panel.active'); return p ? p.id.replace(/^tab-/, '') : ''; }
    function isSplit() { var m = document.getElementById('app-main'); return !!(m && m.classList.contains('pb-split')); }
    function asWindow() { return C.asWindow !== false && window.innerWidth > 760; }
    function makeWin() {
        var m = document.getElementById('pv-modal');
        if (m) return m;
        m = document.createElement('div');
        m.id = 'pv-modal';
        m.style.cssText = 'display:none; position:fixed; inset:0; z-index:9200; pointer-events:none; background:none;';
        m.innerHTML = '<div id="pv-box" onclick="event.stopPropagation()" style="pointer-events:all; position:fixed; top:50%; left:50%; transform:translate(-50%,-50%); width:min(1100px,95vw); height:86vh; display:flex; flex-direction:column; background:#fff; border-radius:10px; box-shadow:0 8px 32px rgba(0,0,0,.22); overflow:hidden;">'
            + '<div id="pv-drag" style="flex-shrink:0; padding:13px 18px; font-weight:bold; font-size:14px; display:flex; justify-content:space-between; align-items:center; gap:8px; cursor:grab; user-select:none;">'
            + '<span id="pv-title"></span>'
            + '<span style="display:inline-flex; gap:8px; align-items:center;"><button type="button" onclick="window._pvClose()" style="background:var(--modal-icon-bg); border:1px solid var(--modal-icon-border); border-radius:6px; color:var(--modal-icon-text); width:28px; height:28px; cursor:pointer; font-size:16px; line-height:1;">✕</button></span>'
            + '</div><div id="pv-body"></div></div>';
        document.body.appendChild(m);
        return m;
    }
    window._pvClose = function () { window.switchTab('planner'); };
    function putBack() {
        if (!_home) return;
        _home.mark.parentNode.insertBefore(_home.panel, _home.mark);
        _home.mark.remove();
        _home = null;
    }
    function bringIn(panel) {
        if (_home && _home.panel === panel) return false;
        putBack();
        var mark = document.createComment('pv-home');
        panel.parentNode.insertBefore(mark, panel);
        document.getElementById('pv-body').appendChild(panel);
        _home = { panel: panel, mark: mark };
        return true;
    }
    // 접혀 있으면 펼친다 — 펼친 상태에서 또 부르면 다시 접히므로(칩은 그대로 남는다) 접힌 때만
    function unfold() {
        var info = window._modalMinimized && window._modalMinimized['pv-box'];
        if (info && !info.isRestored && window._restoreModal) window._restoreModal('pv-box');
    }
    function hideWin() {
        var m = document.getElementById('pv-modal');
        if (!m) return;
        unfold();
        m.style.display = 'none';
    }
    function showWin(tab) {
        var m = makeWin(), title = document.getElementById('pv-title');
        var t = (window.PAGE_TITLES || {})[tab] || {};
        // 창 제목 = 화면 고르기(페이지 헤더 맨 앞 드롭다운과 같은 메뉴·순서). 글자 `▾` 는 CSS — 접은 칩 이름에 안 섞이게
        title.innerHTML = '<span id="rpt-view-trigger-pv" role="button">' + (window._pageTitleHtml ? window._pageTitleHtml(tab) : esc(t.ko || tab)) + '</span>';
        var trig = title.firstChild;
        trig.onmousedown = trig.ondblclick = function (e) { e.stopPropagation(); };
        trig.onclick = function (e) { if (window._toggleReportViewDropdown) window._toggleReportViewDropdown(e, 'pv', tab); };
        var dd = document.getElementById('rpt-view-dropdown-pv');
        if (!dd) {
            dd = document.createElement('div');
            dd.id = 'rpt-view-dropdown-pv'; dd.className = 'row-action-popup'; dd.style.cssText = 'min-width:140px; padding:6px;';
            document.body.appendChild(dd);
        }
        dd.style.display = 'none';
        unfold();
        if (m.style.display === 'none') m.style.display = 'flex';
        if (window._makeDraggable && !m.dataset.drag) { m.dataset.drag = '1'; window._makeDraggable('pv-box', 'pv-drag'); }
        if (window.bringModalToFront) window.bringModalToFront('pv-modal');
    }
    /** `show` = 사람이 화면을 고른 때. 창 크기 변화로 다시 맞출 땐 닫거나 접은 창을 되살리지 않는다 */
    function syncSplit(show) {
        var main = document.getElementById('app-main'), board = document.getElementById('tab-planner');
        if (!main || !board) return;
        var tab = activeName(), pane = C.paneTabs.indexOf(tab) >= 0 && asWindow();
        var was = isSplit();
        main.classList.toggle('pb-split', pane);
        if (pane) {
            var panel = document.getElementById('tab-' + tab);
            makeWin(); var moved = bringIn(panel);
            var box = document.getElementById('pv-box'); if (box) box.dataset.view = tab;   // 창 배치 규칙(js/19)이 '지금 JIRA 목록인가' 를 본다
            if (show === true || !was) showWin(tab);
            if (moved && tab === 'calendar' && window._calScrollToCurrent) window._calScrollToCurrent();   // 옮기면 스크롤이 풀린다 — 고른 달로
        } else {
            hideWin(); putBack();
        }
        if (pane && !was) window.plannerBoardOnShown();
    }
    window._pboardSyncSplit = syncSplit;
    if (Array.isArray(window.MODAL_FIT_WIDE) && window.MODAL_FIT_WIDE.indexOf('pv-box') < 0) window.MODAL_FIT_WIDE.push('pv-box');
    if (window.MODAL_FIT_MIN_W && !window.MODAL_FIT_MIN_W['pv-box']) window.MODAL_FIT_MIN_W['pv-box'] = 920;   // 이슈 카드 창과 같은 폭
    // 🪟 다섯 창이 같은 자리(상황판 오른쪽)에 뜨게 — 이슈 카드 창에 옮겨 둔 자리가 남아 있으면 한 번만 지운다
    try {
        if (!localStorage.getItem('gantt_pv_pos_reset_v1')) {
            var pk = (window.MODAL_POS_POLICY && window.MODAL_POS_POLICY.key) || 'gantt_modal_pos_v1';
            var pos = JSON.parse(localStorage.getItem(pk) || '{}') || {};
            if (pos['wb-box']) { delete pos['wb-box']; localStorage.setItem(pk, JSON.stringify(pos)); }
            localStorage.setItem('gantt_pv_pos_reset_v1', '1');
        }
    } catch (e) { /* 저장소를 못 쓰면 지울 것도 없다 */ }

    // ── 기본 보기: 상황판 + 오른쪽 이슈 카드 창 ─────────────────────────
    var CARDS_KEY = 'gantt_pb_cards_v1', _wbHere = false, _wbAuto = false, _quiet = false;
    function cardsOpen() { var m = document.getElementById('wb-modal'); return !!m && m.style.display !== 'none' && !m.classList.contains('page-parked'); }
    function cardsClosedByUser() { try { return localStorage.getItem(CARDS_KEY) === 'closed'; } catch (e) { return false; } }
    function rememberCards(v) { try { localStorage.setItem(CARDS_KEY, v); } catch (e) { /* 기억만 못 한다 */ } }
    function autoCards() {
        var main = document.getElementById('app-main');
        if (!main || !isActive() || _view === 'proj' || !window.wbOpen || cardsOpen() || cardsClosedByUser()) return;
        var ji = document.getElementById('jira-issue-modal');
        if (_backing || (window._projDetail && window._projDetail.isOpen()) || (ji && getComputedStyle(ji).display !== 'none')) return;   // 보던 창을 덮지 않는다(업무 상세 창을 ✕ 로 닫으면 그때 연다)
        if (main.clientWidth < C.cardsAutoMin) return;
        _quiet = true;
        Promise.resolve(window.wbOpen()).then(function () { if (S.who && window._wbWho) return window._wbWho(S.who); }).catch(function (e) { console.warn('[planner-board]', e); });
        _quiet = false;
        if (window._wbForgetOpener) window._wbForgetOpener();   // 저절로 연 창 — 돌아갈 자리가 없다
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
        // 다른 사람을 보던 중에 플래너 밖으로 나가면 카드 창은 내 카드로 되돌린다(거기서 열면 남의 카드가 뜨지 않게)
        if (S.who && to !== 'planner' && C.paneTabs.indexOf(to) < 0 && document.getElementById('wb-modal') && window._wbWho) window._wbWho('');
        if (to === 'planner' || !_wbHere || !cardsOpen()) return;
        if (!_wbAuto && C.paneTabs.indexOf(to) < 0) return;
        _quiet = true; window.wbClose(); _quiet = false;
    }

    window.plannerBoardOnShown = function () {
        var missing = !S.busy && (_view === 'proj' ? (!S.team || !S.cards || !S.pj || S.pj.sig !== Object.keys(pjCodes()).sort().join()) : (!S.tasks || !S.note || !S.cards || !S.jira || (jiraByProject() && !S.jiraErr && !S.jp)));
        if (missing && S.at && (window._appUserKey || '') === S.user) window.plannerBoardRefresh(true);
        else if (!S.at || missing || Date.now() - (S.seen[_view] || 0) > C.staleMs || (window._appUserKey || '') !== S.user) { S.user = window._appUserKey || ''; window.plannerBoardRefresh(); }
        else paint();
    };

    if (typeof window.switchTab === 'function') {
        var _sw = window.switchTab;
        window.switchTab = function (tabName) {
            // 👤 노트를 새로 열 때 담당자 거르기 = 상황판의 사람(2026-12-14 사용자 요청)
            if (tabName === 'daily' && activeName() !== 'daily') defaultWho();
            var r = _sw.apply(this, arguments);
            try {
                if (!stage()) _ring = null;   // 세 화면 밖으로 나가면 고리도 끝
                leaveCards(tabName); syncSplit(true);
                if (tabName === 'planner') {
                    // 프로젝트 현황엔 저절로 연 이슈 카드 창을 두지 않는다(내 것이라서)
                    if (_view === 'proj' && _wbHere && _wbAuto && cardsOpen()) { _quiet = true; window.wbClose(); _quiet = false; }
                    window.plannerBoardOnShown(); autoCards();
                } else if (isSplit()) paint();
                syncView();
            } catch (e) { console.warn('[planner-board]', e); }
            return r;
        };
    }
    // 프로젝트를 열면(다른 프로젝트로 바꾸면) 보이는 상황판을 다시 읽는다
    if (typeof window.populateTabData === 'function') {
        var _pop = window.populateTabData, _popT = null;
        window.populateTabData = function () {
            var r = _pop.apply(this, arguments);
            S.at = 0; clearTimeout(_popT);
            _popT = setTimeout(function () { if (isActive() || isSplit()) window.plannerBoardOnShown(); }, 500);
            return r;
        };
    }
    // 🔄 [2026-12-15 사용자 "주기적으로 읽지 말고 일이 있을 때만"] 이 앱이 저장하면(js/57 한 곳) 바뀐 부분만 다시 읽는다
    function partOf(rel) {
        if (/^App_Config\/DailyReport\/.+__[^\/]+\.json$/.test(rel)) return 'note';
        if (/^App_Config\/WorkBundles\/[^\/]+\.json$/.test(rel)) return 'cards';
        if (/^App_Config\/DailyLedger\/[^\/]+\.json$/.test(rel)) return 'ledger';   // 📒 내 노트를 저장하면 원장이 바뀐다
        if (rel === 'App_Config/project_index.json') return 'tasks';   // 새 프로젝트·지움·담당자 바뀜
        var seg = String(rel).split('/');
        if (seg.length > 2 || !/\.json$/i.test(rel)) return '';
        var not = (window.APP_NON_PROJECT_FOLDERS || []).concat(['App_Config']);
        return seg.length === 2 && not.indexOf(seg[0]) >= 0 ? '' : 'tasks';
    }
    var _pend = {}, _pendT = null;
    function applyChanges() {
        if (S.busy) { _pendT = setTimeout(applyChanges, C.changeDelayMs); return; }   // 읽는 중이면 끝난 뒤
        var p = _pend; _pend = {};
        if (!isActive() && !isSplit()) { S.at = 0; return; }   // 안 보이면 다음에 들어올 때 읽는다
        if (!S.at) return;
        var gen = S.gen, jobs = [];
        if (_view === 'proj') {
            if (p.note) _nx = {};
            if (p.note && window._projStatus) window._projStatus.stale();
            if (p.note) S.note = null;      // 상황판으로 돌아가면 다시 읽는다
            if (p.tasks) S.tasks = null;
            if (p.note || p.tasks) jobs.push(loadStatus(gen).then(function () { if (!S.pj || Object.keys(pjCodes()).sort().join() !== S.pj.sig) return loadPjJira(gen); }));
            if (p.cards) jobs.push(loadCards(gen));
        } else {
            if (p.note) _nx = {};
            if (p.note && window._projStatus) window._projStatus.stale();
            if (p.tasks) S.team = null;     // 프로젝트 현황으로 가면 다시 읽는다
            if (p.note) jobs.push(loadNote(gen));
            if (p.ledger) jobs.push(loadLedger(gen));
            if (p.tasks) jobs.push(loadTasks(gen).then(function () { if (jiraCodes().join() !== S.jpCodes.join()) return loadJiraProj(gen); }));   // JIRA 코드가 바뀐 때만 다시 묻는다
            if (p.cards) jobs.push(loadCards(gen));
        }
        Promise.all(jobs).then(function () { if (gen === S.gen) paint(); }).catch(function (e) { console.warn('[planner-board]', e); });
    }
    window.addEventListener('app:stored', function (e) {
        var rel = String((e.detail || {}).rel || ''), part = partOf(rel);
        if (!part) return;
        if (part === 'tasks' && window._dailyDropScan) window._dailyDropScan(rel.split('/').pop());
        _pend[part] = 1;
        clearTimeout(_pendT); _pendT = setTimeout(applyChanges, C.changeDelayMs);
    });
    var _rz = null;
    window.addEventListener('resize', function () { clearTimeout(_rz); _rz = setTimeout(function () { syncSplit(); }, 80); });
    (function () { var m = document.getElementById('app-main'); if (m) new MutationObserver(function () { setTimeout(function () { syncSplit(); }, 200); }).observe(m, { attributes: true, attributeFilter: ['class'] }); })();
    // js/23 의 마지막 탭 복원은 이 파일보다 먼저 돌았다 — 상황판이 열려 있으면 우선 빈 틀을 그리고, 로그인·저장소가 준비될 시간을 둔 뒤 읽는다
    if (isActive()) paint();
    //    창이 이미 떠 있으면 다시 올리지 않는다 — 켠 직후 4초 사이에 연 창(프로젝트 목록 등)을 덮었다(2026-12-22)
    setTimeout(function () { var pm = document.getElementById('pv-modal'); syncSplit(!(pm && pm.style.display !== 'none')); if ((isActive() || isSplit()) && !S.at) window.plannerBoardOnShown(); autoCards(); }, 4000);
})();
