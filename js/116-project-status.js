/* ──────────────────────────────────────────────────────────────────────────────
   📊 상황판 ▸ 프로젝트 현황 (2026-12-14 사용자 요청 "상황판하고 엮어서 — 복잡한 정보를 AI 로 간결하게")

   우리 팀 진행 중 프로젝트마다 한 장(담당자·고객사로 묶기): 상태등 · 다음 단계 · (누를 때 만드는) AI 한 줄 · 막힘/결정/지연/남은 일.
   누르면 세 칸(지금 막힌 것 · 결정할 것 · 다음 단계까지 남은 일), 항목마다 원문으로.
   · 상태등·숫자는 **규칙**(AI 아님). AI 는 **카드의 버튼을 누를 때 그 프로젝트만 1회**(사실이 그대로면 0회), 문장마다 근거(#E) — 근거 없는 문장은 버린다.
   · 읽기만. 새 판정을 만들지 않는다(지연 `_ganttIsOverdue`, 메일 행 `_ganttRowIsMail`, 단계 = 간트 0레벨).
   · 일정 막대(기본): 프로젝트마다 전체 일정 + 오늘까지 지난 %, 확대·끌기. 펼치면 항목의 시점이 점으로 — 마우스를 올리면 항목과 점이 같이 깜박인다
   · js/112(상황판)가 부른다: digest(rows, ci) · paint(page, ctx)
   ────────────────────────────────────────────────────────────────────────────── */
(function () {
    'use strict';

    var P = window.PROJECT_STATUS = window.PROJECT_STATUS || {
        blockedWords: ['지연', '보류'],   // 간트 상태 = 막힌 일
        decideWords: ['대기'],            // 간트 상태 = 결정·요청
        doneWords: ['완료', 'Done'],
        factDays: 14,                     // '이번 주' 일 때 노트·메일에서 읽는 날 수
        mailKeepDays: 120,                // 훑을 때 남기는 메일 업무의 날 수
        top: 3,                           // 세 칸마다 보이는 개수
        recentDays: 30,                   // '주의'·결정·지연은 마감이 이 안(과 앞으로)인 것만 — 오래 쌓인 것은 '이전 N'
        aiFacts: 10,                      // AI 에 주는 프로젝트당 사실 수
        aiKey: 'gantt_pstatus_ai_v1',
        foldKey: 'gantt_pj_fold_v1',      // 접어 둔 묶음
        axisKey: 'gantt_pj_axis_v1',      // 막대 눈금: 프로젝트마다 전체 일정(기본) / 같은 날짜축
        minSpanDays: 14, zoomStep: 1.5,   // 가장 크게 확대한 폭 · 단추 한 번의 배율
        overPan: 0.5,                     // 전체 일정 밖으로 끌 수 있는 만큼(보이는 폭의 비율)
        wheelStep: 1.1,                   // 휠 한 칸의 배율
        wheelHoldMs: 350,                 // 화면을 스크롤하던 휠이 이 안에 이어지면 막대 위에서도 계속 스크롤
        dragPx: 5,                        // 이보다 적게 움직이면 끌기가 아니라 누르기
        markGapPx: 15                     // 항목 점끼리 이보다 가까우면 하나로
    };
    var T = function (ko, en) { return window._t ? window._t(ko, en) : ko; };
    var DAY = 86400000;
    function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
    function bare(n) { return String(n || '').replace(/\.json$/i, '').trim(); }
    function today0() { var d = new Date(); d.setHours(0, 0, 0, 0); return d.getTime(); }
    function ymd(ts) { var d = new Date(ts); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
    function md(ts) { var d = new Date(ts); return (d.getMonth() + 1) + '/' + d.getDate(); }
    function taskName(row) { var k = ['_origDev', '_origT1', '_origT2', '_origT3', '_origT4'][row._level] || ''; return String(row[k] || '').replace(/\s*＊AI📧?\s*$/, '').trim(); }
    function clip(s, n) { s = String(s || '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n) + '…' : s; }

    /** 프로젝트 한 파일의 요약 — 모든 사람의 리프 업무(읽기만) */
    function digest(rows, ci) {
        var out = { blocked: [], decide: [], late: [], open: [], mail: [], ms: [] };
        if (!rows || !ci) return out;
        out.ci = ci;
        var t0 = today0(), walk = window._projDetail.walker(taskName);   // 위 단계·같은 묶음(상세 창)
        for (var i = 1; i < rows.length; i++) {
            var row = rows[i];
            if (!row || row._level === undefined) continue;
            var s = row._calcStartTs || 0, e = row._calcPlanTs || 0;
            // 단계 날짜는 사람이 간트에 적은 값이 먼저 — 계산값은 하위 업무가 늦어지면 같이 늘어나 끝난 단계가 '진행 중' 이 된다
            if (row._level === 0 && (s || e)) {
                var nm0 = taskName(row), s0 = (row._startForced && row._explicitStartTs) || s || e, e0 = (row._planForced && row._explicitPlanTs) || e || s;
                if (nm0) out.ms.push({ name: nm0, at: s0, end: Math.max(s0, e0), done: String(row[ci.status] || '').trim() === '완료' });
            }
            var nx = rows[i + 1];
            var leaf = !(nx && typeof nx._level === 'number' && nx._level > row._level);
            var st = (ci.status != null && ci.status !== -1) ? String(row[ci.status] || '').trim() : '';
            var more = Object.assign({ row: row }, walk(row, i, leaf, st));
            if (!leaf) continue;   // 리프만
            var name = taskName(row);
            if (P.doneWords.indexOf(st) >= 0 || !name) continue;
            var item = Object.assign({ kind: 'row', name: name, idx: i, end: e || s, start: s || e }, more);
            // 메일 업무 완료일은 대개 메일 받은 날(+1일)을 채운 값 — 글에 기한이 없으면 '마감' 이라 말하지 않게 표시(문답 답이 본다)
            if (row._mailRaw && (!e || !s || e - s <= DAY) && !/까지|기한|납기|마감/.test(String((ci && ci.content >= 0 ? row[ci.content] : '') || ''))) item.noDue = true;
            var mail = !!(window._ganttRowIsMail && window._ganttRowIsMail(row, ci));
            if (mail) {
                var c = window._mailContentParse && ci.content >= 0 ? window._mailContentParse(row[ci.content]) || {} : {};
                if (item.start >= t0 - P.mailKeepDays * DAY) out.mail.push({ kind: 'row', name: name, idx: i, start: item.start, end: item.end, row: row, path: more.path, sibs: more.sibs, core: clip(c.issue || c.core || c.todo || '', 120) });
            }
            if (P.blockedWords.indexOf(st) >= 0) out.blocked.push(item);
            else if (P.decideWords.indexOf(st) >= 0) out.decide.push(item);
            if (window._ganttIsOverdue && window._ganttIsOverdue(row, ci, t0)) out.late.push(item);
            if (e >= t0 && !(window._ganttMailSkipped && window._ganttMailSkipped(row, ci))) out.open.push(item);
        }
        out.ms.sort(function (a, b) { return a.at - b.at; });
        return out;
    }

    // ── 팀 노트(막힌 일·할 일) — 읽기만 ─────────────────────────────────
    var _notes = { sig: '', busy: false, byProj: {}, err: '' };
    async function loadNotes(ctx, from, to) {
        var sig = ymd(from) + '~' + ymd(to) + '|' + (window._appUserKey || '');
        if (_notes.sig === sig) return;
        _notes = { sig: sig, busy: true, byProj: {}, err: '' };
        var mine = _notes;
        try {
            if (!window.dailyLoadMonth || !window.dailyLoad) return;
            var pairs = [], d = new Date(from);
            for (var m = new Date(d.getFullYear(), d.getMonth(), 1); m.getTime() <= to; m = new Date(m.getFullYear(), m.getMonth() + 1, 1)) {
                var by = await window.dailyLoadMonth(ymd(m.getTime())) || {};
                Object.keys(by).forEach(function (key) {
                    Object.keys(by[key] || {}).forEach(function (day) { var at = Date.parse(day + 'T00:00:00'); if (at >= from && at <= to) pairs.push({ key: key, date: day }); });
                });
            }
            pairs.sort(function (a, b) { return a.date < b.date ? -1 : 1; });   // 늦은 날이 이긴다
            var latest = {};
            for (var i = 0; i < pairs.length; i += 6) {
                var part = await Promise.all(pairs.slice(i, i + 6).map(function (p) {
                    return window.dailyLoad(p.date, p.key).then(function (doc) { return { p: p, doc: doc }; }, function () { return { p: p, doc: null }; });
                }));
                part.forEach(function (x) {
                    ((x.doc && x.doc.items) || []).forEach(function (it) {
                        var pj = bare(it.project); if (!pj || !it.name) return;
                        latest[pj + '\u0001' + x.p.key + '\u0001' + it.name] = { kind: 'note', project: pj, name: it.name, key: x.p.key, who: (x.doc && x.doc.name) || x.p.key, date: x.p.date,
                            issue: clip(it.issue, 120), next: clip(it.next, 120) };
                    });
                });
            }
            Object.keys(latest).forEach(function (k) { var n = latest[k]; (mine.byProj[n.project] = mine.byProj[n.project] || []).push(n); });
        } catch (e) { mine.err = String((e && e.message) || e); }
        finally { mine.busy = false; if (mine === _notes) ctx.repaint(); }
    }

    // ── 한 프로젝트의 모습 ──────────────────────────────────────────────
    function build(name, dg, ctx, win) {
        var t0 = today0();
        var next = (dg.ms || []).filter(function (m) { return Math.max(m.end, m.at) >= t0; })[0] || null;
        var cards = (ctx.cards || []).filter(function (c) { return c.status !== '완료' && (c.projs || []).map(bare).indexOf(name) >= 0; });
        var notes = _notes.byProj[name] || [];
        var seen = {}, uniq = function (list) { return list.filter(function (x) { var k = x.name || x.title; if (seen[k]) return false; seen[k] = 1; return true; }); };
        var cardItem = function (c) { return { kind: 'card', name: c.title, cardId: c.id, days: c.statusDays }; };
        var blocked = uniq(cards.filter(function (c) { return c.status === '막힘'; }).map(cardItem)
            .concat(notes.filter(function (n) { return n.issue; }).map(function (n) { return Object.assign({ text: n.issue }, n); }))
            .concat(dg.blocked || []));
        seen = {};
        var decide = uniq(cards.filter(function (c) { return c.status === '대기'; }).map(cardItem).concat(dg.decide || []));
        var late = (dg.late || []).slice().sort(function (a, b) { return b.end - a.end; });
        var left = next ? (dg.open || []).filter(function (x) { return x.end <= Math.max(next.at, next.end); }).sort(function (a, b) { return a.end - b.end; }) : [];
        var mail = (dg.mail || []).filter(function (x) { return x.start >= win.from && x.start <= win.to; }).sort(function (a, b) { return b.start - a.start; });
        var nextNotes = notes.filter(function (n) { return n.next; }).sort(function (a, b) { return a.date < b.date ? 1 : -1; });
        // 🟡 [2026-12-15 사용자 "좁혀줘" — 실제 31개 중 29개가 '주의'라 구분이 안 됨] 최근 것만 급한 것으로. 날짜 없는 카드는 지금 상태라 최근
        var cut = t0 - P.recentDays * DAY, recent = function (x) { return !x.end || x.end >= cut; };
        var oldDecide = decide.length, oldLate = late.length;
        decide = decide.filter(recent).sort(function (a, b) { return (b.end || Infinity) - (a.end || Infinity) || 0; });
        late = late.filter(recent);
        oldDecide -= decide.length; oldLate -= late.length;
        // 상태등 — 막힌 것이 있으면 단계 날짜와 상관없이 빨강, 다음 단계를 모르면 '판단 못 함'
        var lamp = blocked.length ? 'red' : !next ? 'none' : (late.length || decide.length) ? 'yellow' : 'green';
        return { name: name, ms: dg.ms || [], next: next, dleft: next ? Math.round((next.at - t0) / DAY) : null, lamp: lamp, blocked: blocked, decide: decide, late: late, oldDecide: oldDecide, oldLate: oldLate, left: left, mail: mail, nextNotes: nextNotes,
            // 🔁 상황판의 이슈 카드·JIRA 줄이 닿는 칸(막힘·결정 카드는 앞의 두 칸에 있다)
            link: cards.filter(function (c) { return c.status !== '막힘' && c.status !== '대기'; }).map(cardItem)
                .concat(((ctx.jira || {})[name] || []).map(function (i) { return { kind: 'jira', name: i.key + ' ' + (i.summary || ''), issue: String(i.key || '').replace(/[^A-Za-z0-9_-]/g, ''), st: i.status || '', who: i.assignee || '', wait: ctx.jiraWait ? ctx.jiraWait(i) : -1 }; }).sort(function (a, b) { return b.wait - a.wait; })), linkCut: !!ctx.jiraCut };
    }
    var LAMP = { red: ['막힘 있음', 'Blocked', 0], yellow: ['주의', 'Watch', 1], green: ['순조', 'On track', 2], none: ['판단 못 함', 'Unknown', 3] };

    function factWindow(ctx) {
        var r = ctx.range();
        if (!ctx.isWeek()) return { from: Math.max(r.from, today0() - P.mailKeepDays * DAY), to: Math.min(r.to, today0() + DAY - 1) };
        return { from: today0() - (P.factDays - 1) * DAY, to: today0() + DAY - 1 };
    }
    function views(ctx) {
        var win = factWindow(ctx);
        return (ctx.projects || []).map(function (p) { var v = build(p.project, p.digest, ctx, win); v.pm = p.pm || ''; v.customer = p.customer || ''; return v; })
            .sort(function (a, b) { return LAMP[a.lamp][2] - LAMP[b.lamp][2] || (a.dleft == null ? 1e9 : a.dleft) - (b.dleft == null ? 1e9 : b.dleft) || (a.name < b.name ? -1 : 1); });
    }
    /** 담당자(PM)·고객사로 묶기 — 묶음 순서는 그 안의 가장 급한 것부터(목록이 이미 그 순서), 미지정은 맨 뒤 */
    function grouped(list, by) {
        if (by !== 'pm' && by !== 'customer') return [{ name: null, list: list }];
        var order = [], map = {}, none = by === 'pm' ? T('담당자 미지정', 'No owner') : T('고객사 미지정', 'No customer');
        list.forEach(function (v) {
            var k = (by === 'pm' ? v.pm : v.customer) || none;
            if (!map[k]) { map[k] = []; order.push(k); }
            map[k].push(v);
        });
        return order.sort(function (a, b) { return (a === none) - (b === none); }).map(function (k) { return { name: k, list: map[k] }; });
    }

    // ── AI 한 줄(누를 때만, 카드의 그 프로젝트 하나) ─────────────────────
    var _ai = { busy: false };
    function aiStore() { try { return JSON.parse(localStorage.getItem(P.aiKey)) || { items: {} }; } catch (e) { return { items: {} }; } }
    function factsOf(v) {
        var out = [];
        var add = function (label, x, text) { if (out.length < P.aiFacts) out.push({ text: label + ': ' + clip(x.name, 60) + (text ? ' — ' + text : ''), ref: ref(x, v.name) }); };
        v.blocked.slice(0, 4).forEach(function (x) { add('막힌 일', x, x.text || ''); });
        v.decide.slice(0, 3).forEach(function (x) { add('결정·요청 대기', x, ''); });
        v.mail.slice(0, 4).forEach(function (x) { add(md(x.start) + ' 메일', x, x.core || ''); });
        v.nextNotes.slice(0, 3).forEach(function (x) { add(x.date.slice(5) + ' 노트(할 일)', x, x.next); });
        v.late.slice(0, 2).forEach(function (x) { add(md(x.end) + ' 마감 지남', x, ''); });
        if (v.next) v.left.slice(0, 2).forEach(function (x) { add(md(x.end) + ' 마감 예정', x, ''); });
        return out;
    }
    function ref(x, project) { return { kind: x.kind, project: x.project || project, name: x.name, idx: x.idx, key: x.key, date: x.date, cardId: x.cardId, issue: x.issue }; }
    function prompt(list) {
        var n = 0, all = [];
        var blocks = list.map(function (v) {
            var f = factsOf(v); if (!f.length) return '';
            return '■ ' + v.name + (v.next ? ' (다음 단계 ' + v.next.name + ' D' + (v.dleft >= 0 ? '-' + v.dleft : '+' + (-v.dleft)) + ')' : ' (다음 단계 날짜 없음)') + '\n' +
                f.map(function (x) { all.push({ project: v.name, ref: x.ref }); return '#E' + (++n) + ' ' + x.text; }).join('\n');
        }).filter(Boolean);
        var text = '아래는 개발 프로젝트별 사실 목록이다. 프로젝트마다 "지금 상태와 해야 할 일"을 회의에서 바로 읽을 수 있게 한국어 1~2문장(문장당 60자 안팎)으로 요약하라.\n' +
            '규칙:\n- 목록에 없는 사실·날짜·이름·숫자를 지어내지 말 것.\n- 문장마다 그 프로젝트의 근거 번호를 #E번호 로 붙일 것.\n- 막힌 일·결정 대기를 먼저, 그다음 눈앞의 일.\n' +
            '- 반드시 JSON 하나로만 답할 것: {"projects":[{"name":"프로젝트 이름 그대로","lines":["문장 #E1"]}]}\n\n' + blocks.join('\n\n');
        return { text: text, facts: all, count: blocks.length };
    }
    /** 문장마다 그 프로젝트의 근거가 있어야 남긴다 */
    function ground(json, facts) {
        var items = {}, dropped = 0;
        ((json && json.projects) || []).forEach(function (p) {
            var name = String((p && p.name) || '').trim(), lines = [];
            ((p && p.lines) || []).forEach(function (s) {
                s = String(s || '');
                var refs = (s.match(/#E(\d+)/g) || []).map(function (r) { return facts[+r.slice(2) - 1]; }).filter(function (f) { return f && f.project === name; });
                var clean = s.replace(/\s*[\(\[]?\s*#E\d+\s*[\)\]]?/g, '').trim();
                if (refs.length && clean) lines.push({ t: clean, refs: refs.slice(0, 3).map(function (f) { return f.ref; }) }); else dropped++;
            });
            if (lines.length) items[name] = { lines: lines.slice(0, 2) };
        });
        return { items: items, dropped: dropped };
    }
    // 💰 [2026-12-15 사용자 "비용을 효율적으로 — 전체 말고 개별, 카드 안쪽"] 누른 프로젝트 하나만 1회. 사실이 그대로면 0회
    function sigOf(v) { return factsOf(v).map(function (f) { return f.text; }).join('\n'); }
    async function makeAi(ctx, name) {
        if (_ai.busy) return;
        var v = views(ctx).filter(function (x) { return x.name === name; })[0];
        if (!v) return;
        var pr = prompt([v]), sig = sigOf(v), old = aiStore().items[name];
        if (!pr.count) { if (window.showToast) window.showToast(T('요약할 내용이 없습니다.', 'Nothing to summarize.'), 'info'); return; }
        if (old && old.sig === sig) { if (window.showToast) window.showToast(T('지난 요약 뒤로 내용이 그대로라 AI 를 다시 부르지 않습니다.', 'Nothing changed since the last summary.'), 'info'); return; }
        var key = window.getActiveAiKey ? window.getActiveAiKey() : null;
        if (!key) { alert(T('먼저 [🤖 AI 도구 → ⚙️ 설정 → AI 분석 설정]에서 AI API 키를 입력하고 저장해주세요.', 'Please set your AI API key first.')); return; }
        _ai.busy = name; ctx.repaint();
        try {
            var res = await window.callAiBackend(key, pr.text, { feature: 'planner-project-status' });
            if (!res || !res.ok) throw (res && res.error) || new Error(T('알 수 없는 오류', 'Unknown error'));
            var text = window._extractGanttQaAiText ? window._extractGanttQaAiText(res) : '';
            var m = String(text).replace(/```json|```/g, '').match(/\{[\s\S]*\}/);
            if (!m) throw new Error(T('AI 응답에서 JSON 을 찾지 못했습니다.', 'No JSON in the AI response.'));
            var g = ground(JSON.parse(m[0]), pr.facts);
            if (!g.items[name]) throw new Error(T('근거 번호를 단 문장이 하나도 없어 버렸습니다.', 'No sentence cited a source.'));
            var store = aiStore();
            store.items[name] = { lines: g.items[name].lines, at: new Date().toISOString(), sig: sig };
            try { localStorage.setItem(P.aiKey, JSON.stringify(store)); } catch (e) { /* 기억만 못 한다 */ }
            if (g.dropped && window.showToast) window.showToast(T('근거 없는 문장 ' + g.dropped + '개는 버렸습니다', g.dropped + ' unsupported sentence(s) dropped'), 'info', 4000);
        } catch (e) {
            if (window.showToast) window.showToast('⚠️ ' + T('요약 실패: ', 'Summary failed: ') + ((e && e.message) || e), 'error', 8000);
            if (window._issueLog) { try { window._issueLog({ domain: 'ai', kind: 'project_status_fail', rid: '', route: '', params: { msg: String((e && e.message) || e).slice(0, 200) } }); } catch (e2) { /* 무시 */ } }
        } finally { _ai.busy = false; ctx.repaint(); }
    }

    // ── 그리기 ──────────────────────────────────────────────────────────
    var _open = {}, _t = [], _ctx = null;
    function target(x) { return _t.push(x) - 1; }
    function when(at) { var d = new Date(at); return md(at) + ' ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); }
    /** 항목의 시점 — 업무는 마감일, 노트는 적은 날, 카드는 그 상태가 된 날 */
    function timeOf(x) {
        if (x.end) return x.end;
        if (x.kind === 'note' && x.date) return Date.parse(x.date + 'T00:00:00');
        if (x.kind === 'card' && x.days != null) return today0() - x.days * DAY;
        return 0;
    }
    /** 자세히에 나오는 묶음 — 막대 아래 점 줄과 같은 순서·같은 색 */
    function lanes(v) {
        return [{ k: 'blocked', list: v.blocked, t: T('지금 막힌 것', 'Blocked now'), empty: T('없음', 'None') },
            { k: 'decide', list: v.decide, t: T('결정할 것', 'To decide'), empty: T('없음', 'None') },
            { k: 'left', list: v.left, t: v.next ? T(v.next.name + ' 까지 남은 일', 'Left until ' + v.next.name) : T('남은 일', 'Left'), empty: v.next ? T('없음', 'None') : T('단계 날짜가 없어 모릅니다', 'No stage date') }]
            .concat(v.late.length ? [{ k: 'late', list: v.late, t: T('마감 지난 것', 'Overdue'), empty: '' }] : [])
            .concat(v.link.length ? [{ k: 'link', list: v.link, t: T('진행 중 카드 · JIRA', 'Active cards · JIRA') + (v.linkCut ? T(' (JIRA 는 최근 것만)', ' (latest JIRA only)') : ''), empty: '' }] : []);
    }
    // 💬 [2026-12-22 사용자 요청] 무엇을 세는지 말풍선 — 판정(build·digest)을 바꾸면 이 글도 같이
    function lampTip(v) {
        var L = LAMP[v.lamp];
        return T('상태등: ' + L[0], 'Status: ' + L[1]) + '\n'
            + T('· 빨강 막힘 있음 = 막힌 것이 하나라도 있음\n· 노랑 주의 = 결정할 것이나 마감 지난 업무가 있음(마감이 최근 ' + P.recentDays + '일 안인 것만)\n· 초록 순조 = 둘 다 없음\n· 회색 판단 못 함 = 다음 단계(간트 0레벨) 날짜가 없음',
                '· Red = something blocked\n· Yellow = decisions or overdue (last ' + P.recentDays + ' days)\n· Green = neither\n· Grey = no next stage date');
    }
    function laneTip(k, v) {
        var nx = v && v.next ? v.next.name : T('다음 단계', 'next stage');
        var m = {
            blocked: T('지금 막힌 것 = 이 프로젝트가 든 이슈 카드 중 막힘 + 팀 일일 노트의 막힌 일(업무마다 가장 최근 노트) + 간트 업무 중 현황이 막힌 일(옛 보류 포함)', 'Blocked = blocked issue cards + blockers in team notes + Gantt tasks marked Blocked'),
            decide: T('결정할 것 = 이슈 카드 중 결정·요청 + 간트 업무 중 현황이 결정·요청 — 마감이 최근 ' + P.recentDays + '일 안이거나 날짜 없는 것만(그보다 오래된 것은 \'이전 N\')', 'To decide = cards and Gantt tasks marked Decision (last ' + P.recentDays + ' days)'),
            left: T(nx + ' 까지 남은 일 = 아직 한 일이 아니고 마감이 오늘부터 ' + nx + ' 끝 날짜 사이인 간트 업무(핀셋 안 켠 메일 업무는 빼고)', 'Left = open Gantt tasks due from today to the end of ' + nx),
            late: T('마감 지난 것 = 완료일이 지났는데 한 일이 아닌 간트 업무 — 마감이 최근 ' + P.recentDays + '일 안인 것만(핀셋 안 켠 메일 업무는 빼고)', 'Overdue = past due and not Done (last ' + P.recentDays + ' days, unpinned mail tasks skipped)'),
            link: T('진행 중 카드 · JIRA = 막힘·결정이 아닌 진행 중 이슈 카드 + 이 프로젝트에 등록된 JIRA 코드의 미해결 이슈(미응답 오래된 것 먼저)', 'Active cards + unresolved JIRA of this project\'s codes')
        };
        return (m[k] || '') + '\n' + T('· 모든 사람의 업무 — 하위 업무가 없는 끝 업무만, 줄을 누르면 원문', '· Everyone\'s tasks, end tasks only; click for the source');
    }
    var _more = {};   // '외 N건' 을 펼친 묶음
    function itemRow(x, project, lane, n) {
        var i = target(Object.assign(ref(x, project), { lane: lane }));
        var tag = x.kind === 'card' ? T('카드', 'Card') : x.kind === 'note' ? T('노트', 'Note') : x.kind === 'jira' ? 'JIRA' : '';
        var sub = x.kind === 'card' ? (x.days != null ? x.days + T('일째', 'd') : '') : x.kind === 'note' ? (x.who + ' ' + x.date.slice(5).replace('-', '/')) : x.kind === 'jira' ? [x.wait >= 0 ? '' : x.st, x.who].filter(Boolean).join(' · ') : (x.end ? md(x.end) : '');
        return '<div class="pb-row pb-click pj-item" data-pj="' + esc(project) + '" data-lane="' + lane + '" data-n="' + n + '" onclick="window._pjGo(' + i + ')" title="' + esc(x.name + (x.text ? ' — ' + x.text : '') + (x.kind === 'row' ? T(' (누르면 상세 내용·메일)', ' (details and mail)') : '')) + '">'
            + (tag ? '<span class="pb-tag">' + esc(tag) + '</span>' : '')
            + '<span class="pb-name">' + esc(x.name) + (x.text ? ' <span class="pj-sub">' + esc(x.text) + '</span>' : '') + '</span>'
            + (x.wait >= 0 && _ctx && _ctx.waitChip ? _ctx.waitChip(x.wait) : '')
            + '<span class="pj-sub">' + esc(sub) + '</span>'
            + (x.kind === 'row' && (!_ctx.hasNote || _ctx.hasNote(ref(x, project))) ? '<button type="button" class="pb-g" onclick="event.stopPropagation(); window._pjNote(' + i + ')" title="' + esc(T('이 업무가 적힌 일일 노트로', 'Open the daily note')) + '">N</button>' : '')
            + '</div>';
    }
    function column(l, project) {
        var all = !!_more[project + '|' + l.k], over = l.list.length - P.top;
        return '<div class="pj-col"><div class="pj-col-h" title="' + esc(laneTip(l.k, _vmap[project])) + '"><span class="pj-dot pj-l-' + l.k + '"></span>' + esc(l.t) + ' <b>' + l.list.length + '</b></div>'
            + (l.list.length ? l.list.slice(0, all ? l.list.length : P.top).map(function (x, n) { return itemRow(x, project, l.k, n); }).join('')
                + (over > 0 ? '<button type="button" class="pj-more" onclick="window._pjMore(' + target({ more: project + '|' + l.k }) + ')">' + esc(all ? T('접기', 'Fold') : T('외 ' + over + '건', '+' + over)) + '</button>' : '')
                : '<div class="pj-more">' + esc(l.empty) + '</div>')
            + '</div>';
    }
    function card(v, k, ai, by) {
        var lamp = LAMP[v.lamp], open = !!_open[v.name];
        var stage = v.next ? v.next.name + (v.dleft > 0 ? ' D-' + v.dleft : v.dleft === 0 ? ' D-Day' : ' ' + T('진행 중', 'now')) : T('다음 단계 날짜 없음', 'No stage date');
        var h = '<section class="pb-card pj-card pj-' + v.lamp + '" id="pj-' + k + '">'
            + '<div class="pj-head" onclick="window._pjOpen(' + target({ project: v.name }) + ')" title="' + esc(lampTip(v) + '\n' + (open ? T('누르면 접기', 'Click to fold') : T('누르면 펼치기', 'Click to show details'))) + '">'
            + '<span class="pj-lamp"></span><b class="pj-name">' + esc(v.name) + '</b><span class="pj-stage">' + esc(stage) + '</span>'
            + (by !== 'pm' && v.pm ? '<span class="pj-who" title="' + esc(T('담당자(PM)', 'Owner')) + '">👤 ' + esc(v.pm) + '</span>' : '')
            + '<span class="pj-lamp-t">' + esc(T(lamp[0], lamp[1])) + '</span><span class="pj-arrow">' + (open ? '▾' : '▸') + '</span></div>';
        var sum = ai.items[v.name];
        if (sum) h += '<div class="pj-ai">' + sum.lines.map(function (l) {
            return '<div>' + esc(l.t) + ' ' + l.refs.map(function (r, j) { return '<button type="button" class="pj-ref" onclick="window._pjGo(' + target(r) + ')" title="' + esc(r.name) + '">' + esc(T('근거', 'src')) + (l.refs.length > 1 ? j + 1 : '') + '</button>'; }).join('') + '</div>';
        }).join('') + '<div class="pj-ai-at">' + esc(T('AI 요약 · ', 'AI · ') + when(Date.parse(sum.at))) + '</div></div>';
        h += '<div class="pj-counts">'
            + [[T('막힘', 'Blocked'), v.blocked.length, 'red', 0, 'blocked'], [T('결정 필요', 'Decide'), v.decide.length, 'violet', v.oldDecide, 'decide'], [T('지연', 'Late'), v.late.length, 'red', v.oldLate, 'late'], [T('단계까지 남은 일', 'Left'), v.next ? v.left.length : '–', '', 0, 'left']]
                .map(function (c) { return '<span class="pj-n' + (c[1] > 0 && c[2] ? ' pj-n-' + c[2] : '') + '" title="' + esc(laneTip(c[4], v)) + '">' + esc(c[0]) + ' <b>' + c[1] + '</b>'
                    + (c[3] ? '<span class="pj-old" title="' + esc(T('마감이 ' + P.recentDays + '일 넘게 지난 것 — 상태등에는 안 셉니다', 'Older than ' + P.recentDays + ' days — not counted')) + '"> ' + esc(T('(이전 ' + c[3] + ')', '(+' + c[3] + ' older)')) + '</span>' : '') + '</span>'; }).join('')
            + '<button type="button" class="pj-ref pj-ai-btn" onclick="window._pjAi(' + target({ project: v.name }) + ')"' + (_ai.busy ? ' disabled' : '') + ' title="' + esc(T('누를 때 이 프로젝트만 AI 로 1~2문장 요약합니다', 'Summarize this project only')) + '">✨ '
            + esc(_ai.busy === v.name ? T('요약하는 중…', 'Working…') : sum ? T('다시 요약', 'Refresh') : T('AI 요약', 'AI summary')) + '</button>'
            + '</div>';
        if (open) h += '<div class="pj-cols">' + lanes(v).map(function (l) { return column(l, v.name); }).join('') + '</div>';
        return h + '</section>';
    }
    // ── 일정 막대 — 프로젝트 한 줄(2026-12-15 사용자 "전체 상황을 간트 비슷하게 직관적으로"). AI 0회, 간트 0레벨 단계 날짜로 ──
    //    ('카드' 보기 전환은 같은 날 사용자 결정으로 삭제 — 줄을 펼치면 같은 카드가 나온다)
    // 🔭 [2026-12-15 사용자 "전체 일정 대비 어디까지 와 있는지 + 확대·축소·좌우로 끌기"]
    //    기본은 프로젝트마다 제 전체 일정이 막대 폭에 꽉 찬다(실측 2021~2029 로 기간이 제각각이라 한 축에 놓으면 눌린다). `같은 날짜축` 으로 바꿀 수 있다
    var _axis = (function () { try { return localStorage.getItem(P.axisKey) === 'common' ? 'common' : 'own'; } catch (e) { return 'own'; } })();
    var _win = {}, _vmap = {}, _hot = null, _raf = 0;   // _win: 확대·이동한 막대만(없으면 전체 일정)
    function anyView() { return _vmap[Object.keys(_vmap)[0]] || null; }
    function winKey(v) { return _axis === 'common' ? '*' : v.name; }
    function span(v) {
        var ms = v.ms || []; if (!ms.length) return null;
        return { first: Math.min.apply(null, ms.map(function (m) { return m.at; })), last: Math.max.apply(null, ms.map(function (m) { return Math.max(m.at, m.end); })) };
    }
    /** 전체가 보이는 범위 — 오늘도 늘 들어간다(끝난·시작 전 프로젝트) */
    function fullOf(v) {
        var t0 = today0(), a = t0, b = t0;
        (_axis === 'common' ? Object.keys(_vmap).map(function (k) { return _vmap[k]; }) : [v]).forEach(function (x) { var s = span(x); if (s) { a = Math.min(a, s.first); b = Math.max(b, s.last); } });
        var pad = Math.max((b - a) * 0.02, 3 * DAY);
        return { from: a - pad, to: b + pad };
    }
    function winOf(v) { return _win[winKey(v)] || fullOf(v); }
    function setWin(v, from, to) {
        var f = fullOf(v), w = to - from, lo = f.from - w * P.overPan, hi = f.to + w * P.overPan;
        if (from < lo) { from = lo; to = lo + w; } else if (to > hi) { to = hi; from = hi - w; }
        _win[winKey(v)] = { from: from, to: to };
    }
    /** 배율 k 로 확대(k>1)·축소 — at 시각이 화면의 같은 자리에 남는다 */
    function zoomAt(v, k, at) {
        var w = winOf(v), f = fullOf(v), want = (w.to - w.from) / k;
        if (k < 1 && want >= f.to - f.from) { delete _win[winKey(v)]; return; }   // 다 축소하면 전체 일정
        want = Math.max(Math.min(P.minSpanDays * DAY, w.to - w.from), want);
        var r = (at - w.from) / (w.to - w.from);
        setWin(v, at - want * r, at - want * r + want);
    }
    window._pjZoom = function (how) {
        if (how === 'all') { _win = {}; return drawSoon(); }
        var t0 = today0(), one = anyView();
        (_axis === 'common' ? (one ? [one] : []) : Object.keys(_vmap).map(function (k) { return _vmap[k]; }).filter(span)).forEach(function (v) {
            var w = winOf(v), h = (w.to - w.from) / 2;
            if (how === 'today') return setWin(v, t0 - h, t0 + h);
            zoomAt(v, how === 'in' ? P.zoomStep : 1 / P.zoomStep, t0 >= w.from && t0 <= w.to ? t0 : w.from + h);
        });
        drawSoon();
    };
    window._pjAxis = function (m) {
        _axis = m === 'common' ? 'common' : 'own'; _win = {};
        try { localStorage.setItem(P.axisKey, _axis); } catch (e) { /* 기억만 못 한다 */ }
        if (_ctx) _ctx.repaint();
    };
    function progress(v) {
        var s = span(v), t0 = today0(); if (!s) return null;
        return { pct: s.last > s.first ? Math.round(Math.max(0, Math.min(1, (t0 - s.first) / (s.last - s.first))) * 100) : (t0 > s.last ? 100 : 0),
            done: v.ms.filter(function (m) { return Math.max(m.at, m.end) < t0; }).length, all: v.ms.length, first: s.first, last: s.last };
    }

    var _cv = null, _font = '';
    function textW(s, bold) {
        if (!_cv) { _cv = document.createElement('canvas').getContext('2d'); _font = window.getComputedStyle(document.body).fontFamily || 'sans-serif'; }
        _cv.font = (bold ? 'bold ' : '') + '11px ' + _font;
        return _cv.measureText(s).width;
    }
    /** 눈금 — 글자가 겹치지 않는 간격(1·2·3·6·12·24달)으로 */
    function ticks(w, width) {
        var perMonth = width / ((w.to - w.from) / (30.44 * DAY)), step = [1, 2, 3, 6, 12, 24, 48].filter(function (n) { return n * perMonth >= 46; })[0] || 96;
        var d0 = new Date(w.from), out = [];
        for (var m = Math.ceil((d0.getFullYear() * 12 + d0.getMonth()) / step) * step; ; m += step) {
            var d = new Date(Math.floor(m / 12), m % 12, 1), t = d.getTime(), y = d.getMonth() === 0;
            if (t > w.to) break;
            if (t >= w.from) out.push({ t: t, y: y, s: y ? T(d.getFullYear() + '년', String(d.getFullYear())) : (d.getMonth() + 1) + T('월', '/' + String(d.getFullYear()).slice(2)) });
        }
        return out;
    }
    var LANE_H = 13;
    function laneTop() { return _axis === 'own' ? 45 : 34; }
    function usedLanes(v) { return _open[v.name] ? lanes(v).filter(function (l) { return l.list.some(timeOf); }) : []; }
    function trackH(v) { var n = usedLanes(v).length; return laneTop() - 2 + (n ? n * LANE_H + 4 : 0); }
    function px(n) { return n.toFixed(1) + 'px'; }
    function trackHtml(v, W) {
        var t0 = today0(), ms = v.ms || [], own = _axis === 'own', w = winOf(v), s = span(v);
        if (!s) return '<span class="pj-tl-none">' + esc(T('단계 날짜를 넣으면 막대가 생깁니다', 'Add stage dates to see a bar')) + '</span>';
        var X = function (t) { return (t - w.from) / (w.to - w.from) * W; }, inside = function (t) { return t >= w.from && t <= w.to; };
        var h = ticks(w, W).map(function (k) {
            return '<span class="pj-tl-grid" style="left:' + px(X(k.t)) + '"></span>' + (own && X(k.t) < W - 32 ? '<span class="pj-tl-month' + (k.y ? ' y' : '') + '" style="left:' + px(X(k.t) + 2) + '">' + esc(k.s) + '</span>' : '');
        }).join('');
        var seg = function (a, b, cls, title) { var l = Math.max(0, X(a)), r = Math.min(W, X(b)); return r > l ? '<span class="' + cls + '" style="left:' + px(l) + ';width:' + px(r - l) + '"' + (title ? ' title="' + esc(title) + '"' : '') + '></span>' : ''; };
        h += seg(s.first, s.last, 'pj-tl-bar') + seg(s.first, Math.min(t0, s.last), 'pj-tl-done');
        if (v.next && v.next.at <= t0) h += seg(v.next.at, v.next.end, 'pj-tl-cur', v.next.name + ' · ' + ymd(v.next.at) + ' ~ ' + ymd(v.next.end));
        if (inside(t0)) h += '<span class="pj-tl-today" style="left:' + px(X(t0)) + '" title="' + esc(T('오늘 ', 'Today ') + ymd(t0)) + '"></span>';
        // 이름 — 다음 단계가 먼저 자리를 잡고, 겹치지 않는 것만. 자리가 남으면 줄이지 않은 이름으로
        var ni = v.next ? ms.indexOf(v.next) : -1, put = [];
        var place = function (i, text) {
            var x = X(Math.max(ms[i].at, ms[i].end)), tw = textW(text, i === ni), l = Math.max(0, Math.min(W - tw, x - tw / 2));
            return put.some(function (p) { return p.i !== i && l < p.r + 8 && l + tw > p.l - 8; }) ? null : { i: i, l: l, r: l + tw, t: text };
        };
        (ni >= 0 ? [ni] : []).concat(ms.map(function (m, i) { return i; }).filter(function (i) { return i !== ni; })).forEach(function (i) {
            if (!inside(Math.max(ms[i].at, ms[i].end))) return;
            var p = place(i, clip(ms[i].name, 8)); if (p) put.push(p);
        });
        put.forEach(function (p, j) { var q = p.t !== ms[p.i].name && place(p.i, clip(ms[p.i].name, 30)); if (q) put[j] = q; });
        h += put.map(function (p) { return '<span class="pj-tl-lb' + (p.i === ni ? ' next' : '') + '" style="left:' + px(p.l) + '">' + esc(p.t) + '</span>'; }).join('');
        ms.forEach(function (m) {
            var at = Math.max(m.at, m.end); if (!inside(at)) return;
            h += '<span class="pj-tl-ms' + (at < t0 ? ' done' : '') + '" style="left:' + px(X(at)) + '" title="' + esc(m.name + ' · ' + (m.end > m.at ? ymd(m.at) + ' ~ ' : '') + ymd(at)) + '"></span>';
        });
        // 펼친 프로젝트 — 항목마다 점. 묶음마다 한 줄, 가까운 것은 개수로
        usedLanes(v).forEach(function (l, li) {
            var y = laneTop() + li * LANE_H, groups = [];
            l.list.map(function (x, n) { return { x: x, n: n, at: timeOf(x) }; }).filter(function (o) { return o.at && inside(o.at); }).sort(function (a, b) { return a.at - b.at; }).forEach(function (o) {
                var g = groups[groups.length - 1], at = X(o.at);
                if (g && at - g.px < P.markGapPx) g.items.push(o); else groups.push({ px: at, items: [o] });
            });
            h += '<span class="pj-tl-lane" style="top:' + (y + 5) + 'px"></span>' + groups.map(function (g) {
                var n = g.items.length, tip = l.t + (n > 1 ? ' ' + n : '') + '\n' + g.items.slice(0, 10).map(function (o) { return md(o.at) + ' ' + clip(o.x.name, 50); }).join('\n') + (n > 10 ? '\n…' : '');
                return '<span class="pj-tl-mk pj-l-' + l.k + (n > 1 ? ' many' : '') + '" data-lane="' + l.k + '" data-ns="' + g.items.map(function (o) { return o.n; }).join(',') + '" style="left:' + px(g.px) + ';top:' + y + 'px;--up:' + (y - 23) + 'px" title="' + esc(tip) + '">' + (n > 1 ? n : '') + '</span>';
            }).join('');
        });
        return h;
    }
    function pageEl() { return document.getElementById('planner-board-page'); }
    /** 막대만 다시 그린다(확대·끌기 동안 표 전체를 다시 만들지 않게) */
    function draw() {
        _raf = 0;
        var page = pageEl(); if (!page) return;
        [].forEach.call(page.querySelectorAll('.pj-tl-track'), function (el) {
            var W = el.clientWidth || 700, v = _vmap[el.getAttribute('data-pj')];
            if (v) { el.style.height = trackH(v) + 'px'; el.innerHTML = trackHtml(v, W); return; }
            var any = anyView(); if (!any) return;   // 같은 날짜축의 머리 눈금
            var w = winOf(any), X = function (t) { return (t - w.from) / (w.to - w.from) * W; }, tx = X(today0());
            el.innerHTML = ticks(w, W).filter(function (k) { return X(k.t) < W - 24 && (tx < X(k.t) - 18 || tx > X(k.t) + 46); }).map(function (k) { return '<span class="pj-tl-month' + (k.y ? ' y' : '') + '" style="left:' + px(X(k.t)) + '">' + esc(k.s) + '</span>'; }).join('')
                + (tx >= 0 && tx <= W ? '<span class="pj-tl-now" style="left:' + px(tx) + '">' + esc(T('오늘', 'Today')) + '</span>' : '');
        });
        syncHot(false);
    }
    function drawSoon() { if (!_raf) _raf = requestAnimationFrame(draw); }

    // ── 항목 ↔ 막대의 점 — 마우스를 올리면 둘이 같이 깜박인다. 항목을 누르면 예전처럼 원문(일일 노트·간트)으로 ──
    function syncHot(blink) {
        var page = pageEl(); if (!page) return;
        var paintOne = function (el, name, ns) {
            var on = !!_hot && name === _hot.name && el.getAttribute('data-lane') === _hot.lane && ns.some(function (n) { return _hot.ns.indexOf(n) >= 0; });
            if (!on) { el.classList.remove('pj-hot', 'pj-blink'); return; }
            el.classList.add('pj-hot');
            if (blink) { el.classList.remove('pj-blink'); void el.offsetWidth; el.classList.add('pj-blink'); }
        };
        syncCur(page);
        [].forEach.call(page.querySelectorAll('.pj-tl-detail .pj-item'), function (el) { paintOne(el, el.getAttribute('data-pj'), [+el.getAttribute('data-n')]); });
        [].forEach.call(page.querySelectorAll('.pj-tl-mk'), function (el) { paintOne(el, el.closest('.pj-tl-track').getAttribute('data-pj'), el.getAttribute('data-ns').split(',').map(Number)); });
    }
    function hotOf(el) {
        var mk = el && el.closest ? el.closest('#planner-board-page .pj-tl-mk') : null;
        if (mk) return { name: mk.closest('.pj-tl-track').getAttribute('data-pj'), lane: mk.getAttribute('data-lane'), ns: mk.getAttribute('data-ns').split(',').map(Number) };
        var it = el && el.closest ? el.closest('#planner-board-page .pj-tl-detail .pj-item') : null;
        return it ? { name: it.getAttribute('data-pj'), lane: it.getAttribute('data-lane'), ns: [+it.getAttribute('data-n')] } : null;
    }
    document.addEventListener('mouseover', function (e) {
        if (_drag && _drag.on) return;
        var h = hotOf(e.target);
        if (JSON.stringify(h) === JSON.stringify(_hot)) return;
        _hot = h; syncHot(true);
    });
    /** 점을 누르면 아래 목록의 그 항목을 보여 준다('외 N건' 안에 있으면 펼쳐서) */
    function showItem(h) {
        var k = h.name + '|' + h.lane;
        if (!_more[k] && h.ns.some(function (n) { return n >= P.top; })) { _more[k] = true; if (_ctx) _ctx.repaint(); }
        _hot = h; syncHot(true);
        if (h.ns.length === 1 && _cur && window._projDetail.isOpen()) { var v = _vmap[h.name], l = v && laneOf(v, h.lane), x = l && l.list[h.ns[0]]; if (x && x.kind === 'row') showDetail(v, l, x); }
        var row = pageEl().querySelector('.pj-tl-detail .pj-item.pj-hot');
        if (row) row.scrollIntoView({ block: 'nearest' });
    }
    window._pjMore = function (i) { var x = _t[i]; if (!x || !_ctx) return; if (_more[x.more]) delete _more[x.more]; else _more[x.more] = true; _ctx.repaint(); };

    // ── 끌기·휠 — 화면이 다시 그려져도 살아 있게 문서에서 받는다 ────────
    var _drag = null, _dragged = false;
    function trackAt(e) {
        var el = e.target && e.target.closest ? e.target.closest('#planner-board-page .pj-tl-track') : null; if (!el) return null;
        var v = _vmap[el.getAttribute('data-pj')] || (_axis === 'common' ? anyView() : null);
        return v && (_axis === 'common' || span(v)) ? { el: el, v: v } : null;
    }
    function endDrag() { _drag = null; document.documentElement.classList.remove('pj-dragging'); }
    document.addEventListener('pointerdown', function (e) {
        _dragged = false;
        var t = e.button === 0 ? trackAt(e) : null; if (!t) return;
        _drag = { v: t.v, x: e.clientX, w: winOf(t.v), W: t.el.clientWidth || 700, on: false };
    });
    document.addEventListener('pointermove', function (e) {
        if (!_drag) return;
        if (!(e.buttons & 1)) return endDrag();
        var dx = e.clientX - _drag.x;
        if (!_drag.on && Math.abs(dx) < P.dragPx) return;
        if (!_drag.on) { _drag.on = _dragged = true; document.documentElement.classList.add('pj-dragging'); }
        var dt = dx / _drag.W * (_drag.w.to - _drag.w.from);
        setWin(_drag.v, _drag.w.from - dt, _drag.w.to - dt); drawSoon();
    });
    document.addEventListener('pointerup', endDrag);
    document.addEventListener('pointercancel', endDrag);
    document.addEventListener('click', function (e) {
        if (!e.target || !e.target.closest || !e.target.closest('#planner-board-page')) return;
        if (_dragged) { _dragged = false; e.stopPropagation(); e.preventDefault(); return; }   // 끌고 놓은 것은 누르기가 아니다
        // ✋ [2026-12-15 사용자 "좌우로 이동하면 카드가 접히고 펼쳐짐"] 막대는 끌기 전용 — 펼치고 접는 것은 이름·오른쪽 칸(단계 날짜가 없는 줄은 끌 게 없으니 그대로)
        if (!e.target.closest('.pj-tl-mk')) { if (trackAt(e)) e.stopPropagation(); return; }
        e.stopPropagation(); showItem(hotOf(e.target));
    }, true);
    // 🖱 [2026-12-15 사용자 "마우스 스크롤 하면 막대 확대 축소"] 막대 위 휠 = 확대·축소. 화면을 스크롤하던 중에 막대를 지나가면 계속 스크롤.
    //    더 확대·축소할 게 없어도 화면은 안 움직인다(한계에서 페이지가 튀지 않게 — 같은 날 사용자 지적)
    var _scrollMs = 0;
    document.addEventListener('wheel', function (e) {
        var side = e.ctrlKey ? 0 : e.shiftKey ? (e.deltaY || e.deltaX) : (Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : 0);
        var t = trackAt(e), now = Date.now();
        if (!t) { _scrollMs = now; return; }
        if (!e.ctrlKey && !side && now - _scrollMs < P.wheelHoldMs) { _scrollMs = now; return; }
        e.preventDefault();
        var r = t.el.getBoundingClientRect(), w = winOf(t.v), len = w.to - w.from, d = side / (r.width || 700) * len;
        if (!side) zoomAt(t.v, Math.pow(P.wheelStep, -Math.sign(e.deltaY) * (e.deltaMode ? 1 : Math.min(1, Math.abs(e.deltaY) / 100))), w.from + (e.clientX - r.left) / (r.width || 700) * len);
        else setWin(t.v, w.from + d, w.to + d);
        drawSoon();
    }, { passive: false });
    var _ro = null;
    function watchSize(page) { if (_ro || !window.ResizeObserver) return; _ro = new ResizeObserver(drawSoon); _ro.observe(page); }

    function barRow(v, by) {
        var pg = progress(v);
        var stage = v.next ? v.next.name + (v.dleft > 0 ? ' D-' + v.dleft : v.dleft === 0 ? ' D-Day' : ' ' + T('진행 중', 'now')) : pg ? T('일정 끝남', 'Finished') : '';
        var warn = v.blocked.length ? '<b class="red">' + esc(T('막힘 ', 'Blocked ') + v.blocked.length) + '</b>'
            : v.decide.length ? '<b class="violet">' + esc(T('결정 ', 'Decide ') + v.decide.length) + '</b>'
            : v.late.length ? '<b class="red">' + esc(T('지연 ', 'Late ') + v.late.length) + '</b>' : '';
        var tip = pg ? T('전체 일정 ', 'Schedule ') + ymd(pg.first) + ' ~ ' + ymd(pg.last) + '\n' + T('오늘까지 ' + pg.pct + '% 지남 · 단계 ' + pg.all + '개 중 ' + pg.done + '개 지남', pg.pct + '% elapsed, ' + pg.done + '/' + pg.all + ' stages past') : '';
        return '<div class="pj-tl-row pj-' + v.lamp + (_open[v.name] ? ' open' : '') + '" data-pj="' + esc(v.name) + '" onclick="window._pjOpen(' + target({ project: v.name }) + ')">'
            + '<span class="pj-tl-name" title="' + esc(v.name + '\n' + lampTip(v) + '\n' + T('누르면 자세히', 'Click for details')) + '"><span class="pj-lamp"></span><b class="pj-name">' + esc(v.name) + '</b>' + (by !== 'pm' && v.pm ? '<span class="pj-who">' + esc(v.pm) + '</span>' : '') + '</span>'
            + '<div class="pj-tl-track" data-pj="' + esc(v.name) + '" style="height:' + trackH(v) + 'px"></div>'
            + '<span class="pj-tl-side" title="' + esc(tip + (stage ? '\n' + stage : '')) + '"><span class="pj-tl-side1">' + (pg ? '<b class="pj-pct">' + pg.pct + '%</b> <span class="pj-sub">' + esc(T('단계 ', '') + pg.done + '/' + pg.all) + '</span> ' : '') + warn + '</span><span class="pj-tl-side2">' + esc(stage) + '</span></span></div>';
    }
    function timeline(list, ai, by) {
        _vmap = {}; list.forEach(function (v) { _vmap[v.name] = v; });
        var head = _axis === 'common' ? '<div class="pj-tl-row pj-tl-axis"><span></span><div class="pj-tl-track"></div><span></span></div>' : '';
        return '<div class="pj-tl' + (_axis === 'own' ? ' own' : '') + '">' + head + grouped(list, by).map(function (g) {
            return groupHead(g, by) + (folded(g, by) ? [] : g.list).map(function (v) {
                return barRow(v, by) + (_open[v.name] ? '<div class="pj-tl-detail">' + card(v, list.indexOf(v), ai, by) + '</div>' : '');
            }).join('');
        }).join('') + '<div class="pj-note">' + esc(T('%는 전체 일정 중 오늘까지 지난 기간입니다(끝낸 일의 양이 아님). 진한 막대 = 지난 기간, 파란 띠 = 지금 단계, 채운 마름모 = 지난 단계, 세로줄 = 오늘. 이름 앞 점: 빨강 막힘 · 노랑 지연·결정(최근 ' + P.recentDays + '일) · 초록 순조 · 회색 판단 못 함.', '% = time elapsed in the whole schedule. Dark = past, blue = current stage, filled diamond = past stage, line = today.')) + '</div></div>';
    }
    function toggle(cls, cur, fn, list) {
        return '<span class="' + cls + '">' + list.map(function (m) {
            return '<button type="button" class="' + (cur === m[0] ? 'on' : '') + '" data-mode="' + m[0] + '" onclick="window.' + fn + '(\'' + m[0] + '\')" title="' + esc(m[2] || m[1]) + '">' + esc(m[1]) + '</button>';
        }).join('') + '</span>';
    }
    function tools() {
        return '<span class="pj-zoom"><span class="pj-sub">' + esc(T('막대 위에서 휠 확대·축소 · 끌어서 이동, 이름을 누르면 자세히', 'Wheel to zoom · drag to move · click a name for details')) + '</span>' + [['out', '－', T('축소', 'Zoom out')], ['in', '＋', T('확대', 'Zoom in')], ['all', T('전체 일정', 'Whole'), T('확대·이동을 풀고 전체 일정으로', 'Reset to whole schedule')], ['today', T('오늘로', 'Today'), T('지금 배율 그대로 오늘을 가운데로', 'Center on today')]].map(function (b) {
            return '<button type="button" data-zoom="' + b[0] + '" onclick="window._pjZoom(\'' + b[0] + '\')" title="' + esc(b[2]) + '">' + esc(b[1]) + '</button>';
        }).join('') + '</span>'
            + toggle('pj-axis', _axis, '_pjAxis', [['own', T('프로젝트별', 'Own span'), T('막대마다 그 프로젝트의 전체 일정이 꽉 차게', 'Each bar fits its own schedule')], ['common', T('같은 날짜축', 'Same dates'), T('모든 프로젝트를 같은 날짜 눈금에', 'All projects on one date axis')]]);
    }
    // 🏷 [2026-12-15 사용자 "칩 버튼 모양 + 색 구분"] 묶음 머리 = 색 칩(같은 이름은 늘 같은 색 — 이슈 카드와 같은 팔레트). 누르면 접힘
    function groupKey(by, name) { return by + '|' + name; }
    function foldMap() { try { return JSON.parse(localStorage.getItem(P.foldKey)) || {}; } catch (e) { return {}; } }
    function folded(g, by) { return g.name !== null && !!foldMap()[groupKey(by, g.name)]; }
    window._pjFold = function (i) {
        var x = _t[i]; if (!x || !_ctx) return;
        var m = foldMap(); if (m[x.fold]) delete m[x.fold]; else m[x.fold] = 1;
        try { localStorage.setItem(P.foldKey, JSON.stringify(m)); } catch (e) { /* 기억만 못 한다 */ }
        _ctx.repaint();
    };
    function groupHead(g, by) {
        if (g.name === null) return '';
        var red = g.list.filter(function (v) { return v.lamp === 'red'; }).length;
        var c = window._wbChipColor ? window._wbChipColor(by + ':' + g.name) : null;
        var shut = folded(g, by);
        return '<button type="button" class="pj-group-h' + (shut ? ' folded' : '') + '" onclick="window._pjFold(' + target({ fold: groupKey(by, g.name) }) + ')"'
            + (c ? ' style="background:' + c[0] + '; color:' + c[1] + '; border-color:' + c[2] + ';"' : '') + ' title="' + esc(shut ? T('펼치기', 'Show') : T('접기', 'Fold')) + '">'
            + '<span class="pj-arrow">' + (shut ? '▸' : '▾') + '</span>' + (by === 'pm' ? '👤 ' : '🏢 ') + '<span class="pj-gname">' + esc(g.name) + '</span> <b>' + g.list.length + '</b>'
            + (red ? '<em>' + esc(T('막힘 ' + red, red + ' blocked')) + '</em>' : '') + '</button>';
    }

    function paint(page, ctx) {
        _ctx = ctx; _t = [];
        var win = factWindow(ctx);
        loadNotes(ctx, win.from, win.to);
        var list = views(ctx), ai = aiStore(), top = page.scrollTop;
        var count = function (l) { return list.filter(function (v) { return v.lamp === l; }).length; };
        var bar = '<div class="pj-bar">'
            + ['red', 'yellow', 'green', 'none'].map(function (l) { return '<span class="pj-sum pj-' + l + '"><span class="pj-lamp"></span>' + esc(T(LAMP[l][0], LAMP[l][1])) + ' <b>' + count(l) + '</b></span>'; }).join('')
            + '<span class="pj-right">' + tools() + '</span>'
            + '</div>'
            + (_notes.busy || _notes.err ? '<div class="pj-note">' + (_notes.busy ? esc(T('팀 노트 읽는 중…', 'Reading notes…')) : '⚠️ ' + esc(T('노트를 못 읽음: ', 'Notes: ') + _notes.err)) + '</div>' : '');
        var body = !ctx.ready ? '<div class="pb-empty">' + esc(T('프로젝트를 읽는 중…', 'Loading…') + (ctx.progress ? ' ' + ctx.progress : '')) + '</div>'
            : !list.length ? '<div class="pb-empty">' + esc(ctx.openOnly ? (ctx.openCount ? T('열린 프로젝트 중 ' + (ctx.person || '') + ' 담당이 없습니다. 위에서 사람을 전체로 하거나 모든 프로젝트를 고르세요.', 'None of the open projects match. Choose All people or All projects above.') : T('열려 있는 프로젝트가 없습니다. 위에서 모든 프로젝트를 고르세요.', 'No open project. Choose All projects above.')) : T('보여 줄 프로젝트가 없습니다.', 'No projects.')) + '</div>'
            : timeline(list, ai, ctx.group);
        page.innerHTML = (ctx.err ? '<div class="pb-err">⚠️ ' + esc(ctx.err) + '</div>' : '') + bar + body;
        draw(); watchSize(page);
        page.scrollTop = top;
    }

    window._pjOpen = function (i) { var x = _t[i]; if (!x || !_ctx) return; _open[x.project] = !_open[x.project]; _ctx.repaint(); };
    // ── 🔎 업무 상세 창(js/118) — [2026-12-15 사용자 "간트로 가는 것보다 디테일한 내용·메일을 오른쪽 여백 모달로"] ──
    //    누른 줄과 막대의 점은 창이 열려 있는 동안 표시로 남는다. 카드·JIRA·노트는 제 창이 있으니 그대로
    var _cur = null;   // { name: 프로젝트, lane, x }
    function laneOf(v, k) { return lanes(v).filter(function (l) { return l.k === k; })[0] || null; }
    function rowsIn(l) { return l ? l.list.filter(function (x) { return x.kind === 'row'; }) : []; }
    function sameRow(a, b) { return a === b || (a.idx === b.idx && a.name === b.name); }
    /** 누른 것(이름·줄 번호)으로 그 업무를 — AI 근거는 칸을 모르고, 칸에 없는 메일 업무일 수도 있다 */
    function findRow(v, r) {
        var ls = lanes(v); if (r.lane) ls = ls.filter(function (l) { return l.k === r.lane; });
        var hit = null;
        [function (x) { return x.idx === r.idx && x.name === r.name; }, function (x) { return x.name === r.name; }].some(function (ok) {
            ls.concat([{ k: '', list: v.mail }]).some(function (l) { var x = rowsIn(l).filter(ok)[0]; if (x) hit = { l: l.k ? l : null, x: x }; return !!x; });
            return !!hit;
        });
        return hit;
    }
    function syncCur(page) {
        var v = _cur && _vmap[_cur.name], l = v && _cur.lane ? laneOf(v, _cur.lane) : null, n = -1;
        if (l) l.list.some(function (x, i) { if (x.kind === 'row' && sameRow(x, _cur.x)) { n = i; return true; } return false; });
        var on = function (el, name, ns) { el.classList.toggle('pj-cur', n >= 0 && name === _cur.name && el.getAttribute('data-lane') === _cur.lane && ns.indexOf(n) >= 0); };
        [].forEach.call(page.querySelectorAll('.pj-tl-detail .pj-item'), function (el) { on(el, el.getAttribute('data-pj'), [+el.getAttribute('data-n')]); });
        [].forEach.call(page.querySelectorAll('.pj-tl-mk'), function (el) { on(el, el.closest('.pj-tl-track').getAttribute('data-pj'), el.getAttribute('data-ns').split(',').map(Number)); });
    }
    function showDetail(v, l, x) {
        var p = (_ctx.projects || []).filter(function (q) { return q.project === v.name; })[0] || {}, rows = rowsIn(l);
        var at = rows.findIndex(function (r) { return sameRow(r, x); });
        _cur = { name: v.name, lane: l ? l.k : '', x: x };
        if (_ctx.mark) _ctx.mark(ref(x, v.name));
        window._projDetail.open(x, { owner: 'proj', project: v.name, ci: (p.digest || {}).ci, meta: p.meta, members3: p.members3, lane: l ? l.t : '', at: at, count: rows.length, noteDate: _ctx.noteDate ? function () { return _ctx.noteDate(ref(x, v.name)); } : null,
            onClose: function () { _cur = null; syncHot(false); },
            act: function (a) {
                var r = ref(x, v.name);
                if (a === 'gantt') return _ctx.gantt ? _ctx.gantt(r) : _ctx.go(r);
                if (a === 'note') return _ctx.note(r);
                step(a === 'next' ? 1 : -1);
            } });
        syncHot(false);
    }
    /** 같은 칸의 앞·뒤 업무로 — 접힌 '외 N건' 이면 펼친다 */
    function step(d) {
        var v = _cur && _vmap[_cur.name], l = v && laneOf(v, _cur.lane), rows = rowsIn(l);
        var at = rows.findIndex(function (r) { return sameRow(r, _cur.x); }), x = at >= 0 ? rows[at + d] : null;
        if (!x) return;
        var k = v.name + '|' + l.k;
        if (l.list.indexOf(x) >= P.top && !_more[k]) { _more[k] = true; showDetail(v, l, x); _ctx.repaint(); } else showDetail(v, l, x);
        var el = pageEl() && pageEl().querySelector('.pj-item.pj-cur');
        if (el) el.scrollIntoView({ block: 'nearest' });
    }
    window._pjGo = function (i) {
        var x = _t[i]; if (!x || !_ctx) return;
        if (x.kind === 'row' && window._projDetail) {
            var v = _vmap[x.project], hit = v && findRow(v, x);
            if (hit) return showDetail(v, hit.l, hit.x);
        }
        if (window._projDetail) window._projDetail.close();   // 카드·JIRA·노트 창이 같은 자리에 열린다
        _ctx.go(x);
        if (_ctx.mark && (x.kind === 'card' || x.kind === 'jira')) _ctx.mark(x);
    };
    window._pjNote = function (i) { var x = _t[i]; if (!x || !_ctx) return; _ctx.note(x); };
    function locate(v, name) {
        var hit = null;
        lanes(v).some(function (l) { return l.list.some(function (x, n) { if (String(x.name || '').trim() !== name) return false; hit = { lane: l.k, n: n }; return true; }); });
        return hit;
    }
    /** 상황판에서 온 업무 — 묶음·프로젝트·'외 N건' 을 펼쳐 보이게 한다 */
    function reveal(project, name) {
        var v = _vmap[project]; if (!v || !_ctx) return;
        var by = _ctx.group, m = foldMap();
        grouped(Object.keys(_vmap).map(function (k) { return _vmap[k]; }), by).forEach(function (g) {
            if (g.list.indexOf(v) >= 0 && folded(g, by)) { delete m[groupKey(by, g.name)]; try { localStorage.setItem(P.foldKey, JSON.stringify(m)); } catch (e) { /* 기억만 못 한다 */ } }
        });
        var h = locate(v, name);
        _open[project] = true;
        if (h && h.n >= P.top) _more[project + '|' + h.lane] = true;
        _ctx.repaint();
    }
    /** 그 업무 줄 — 세 칸에 없는 업무(메일·오래된 지연)면 프로젝트 줄 */
    function find(project, name) {
        var page = pageEl(), v = _vmap[project]; if (!page || !v) return null;
        var h = locate(v, name), q = function (sel) { return [].slice.call(page.querySelectorAll(sel)).filter(function (el) { return el.getAttribute('data-pj') === project; })[0] || null; };
        return (h && q('.pj-item[data-lane="' + h.lane + '"][data-n="' + h.n + '"]')) || q('.pj-tl-row');
    }
    window._pjAi = function (i) { var x = _t[i]; if (x && _ctx) return makeAi(_ctx, x.project); };

    /** 지금 배율(1 = 전체 일정) — 시험용 */
    function viewScale(name) { var v = _vmap[name], f = v && fullOf(v), w = v && winOf(v); return v ? (f.to - f.from) / (w.to - w.from) : 0; }
    /** 돌아왔을 때 그 업무의 상세 창을 다시 연다 */
    function openItem(project, name, idx) { var v = _vmap[project], h = v && findRow(v, { name: name, idx: idx }); if (h) showDetail(v, h.l, h.x); return !!h; }
    window._projStatus = { openItem: openItem, _view: viewScale, reveal: reveal, find: find, has: function (project, name) { var v = _vmap[project]; return !!v && !!locate(v, name); }, digest: digest, build: build, loadNotes: loadNotes, progress: progress, lamps: LAMP, paint: paint, ground: ground, stale: function () { _notes.sig = ''; }, _reset: function () { _notes = { sig: '', busy: false, byProj: {}, err: '' }; _open = {}; _more = {}; _win = {}; _hot = null; } };
})();
