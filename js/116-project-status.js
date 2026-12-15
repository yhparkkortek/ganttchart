/* ──────────────────────────────────────────────────────────────────────────────
   📊 상황판 ▸ 프로젝트 현황 (2026-12-14 사용자 요청 "상황판하고 엮어서 — 복잡한 정보를 AI 로 간결하게")

   우리 팀 진행 중 프로젝트마다 한 장(담당자·고객사로 묶기): 상태등 · 다음 단계 · (누를 때 만드는) AI 한 줄 · 막힘/결정/지연/남은 일.
   누르면 세 칸(지금 막힌 것 · 결정할 것 · 다음 단계까지 남은 일), 항목마다 원문으로.
   · 상태등·숫자는 **규칙**(AI 아님). AI 는 **카드의 버튼을 누를 때 그 프로젝트만 1회**(사실이 그대로면 0회), 문장마다 근거(#E) — 근거 없는 문장은 버린다.
   · 읽기만. 새 판정을 만들지 않는다(지연 `_ganttIsOverdue`, 메일 행 `_ganttRowIsMail`, 단계 = 간트 0레벨).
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
        modeKey: 'gantt_pj_mode_v1',      // 일정 막대(기본) / 카드
        foldKey: 'gantt_pj_fold_v1',      // 접어 둔 묶음
        backDays: 45,                     // 막대 눈금: 오늘보다 이만큼 앞에서
        minAheadDays: 90, maxAheadDays: 365,
        labelGap: 7                       // 단계 이름끼리 이만큼(%) 안 떨어지면 뒤의 것은 말풍선만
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
        var t0 = today0();
        for (var i = 1; i < rows.length; i++) {
            var row = rows[i];
            if (!row || row._level === undefined) continue;
            var s = row._calcStartTs || 0, e = row._calcPlanTs || 0;
            if (row._level === 0 && (s || e)) { var nm0 = taskName(row); if (nm0) out.ms.push({ name: nm0, at: s || e, end: e || s }); }
            var nx = rows[i + 1];
            if (nx && typeof nx._level === 'number' && nx._level > row._level) continue;   // 리프만
            var st = (ci.status != null && ci.status !== -1) ? String(row[ci.status] || '').trim() : '';
            if (P.doneWords.indexOf(st) >= 0) continue;
            var name = taskName(row);
            if (!name) continue;
            var item = { kind: 'row', name: name, idx: i, end: e || s, start: s || e };
            var mail = !!(window._ganttRowIsMail && window._ganttRowIsMail(row, ci));
            if (mail) {
                var c = window._mailContentParse && ci.content >= 0 ? window._mailContentParse(row[ci.content]) || {} : {};
                if (item.start >= t0 - P.mailKeepDays * DAY) out.mail.push({ kind: 'row', name: name, idx: i, start: item.start, end: item.end, core: clip(c.issue || c.core || c.todo || '', 120) });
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
        return { name: name, ms: dg.ms || [], next: next, dleft: next ? Math.round((next.at - t0) / DAY) : null, lamp: lamp, blocked: blocked, decide: decide, late: late, oldDecide: oldDecide, oldLate: oldLate, left: left, mail: mail, nextNotes: nextNotes };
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
    function ref(x, project) { return { kind: x.kind, project: x.project || project, name: x.name, idx: x.idx, key: x.key, date: x.date, cardId: x.cardId }; }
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
    function itemRow(x, project) {
        var i = target(ref(x, project));
        var tag = x.kind === 'card' ? T('카드', 'Card') : x.kind === 'note' ? T('노트', 'Note') : '';
        var sub = x.kind === 'card' ? (x.days != null ? x.days + T('일째', 'd') : '') : x.kind === 'note' ? (x.who + ' ' + x.date.slice(5).replace('-', '/')) : (x.end ? md(x.end) : '');
        return '<div class="pb-row pb-click pj-item" onclick="window._pjGo(' + i + ')" title="' + esc(x.name + (x.text ? ' — ' + x.text : '')) + '">'
            + (tag ? '<span class="pb-tag">' + esc(tag) + '</span>' : '')
            + '<span class="pb-name">' + esc(x.name) + (x.text ? ' <span class="pj-sub">' + esc(x.text) + '</span>' : '') + '</span>'
            + '<span class="pj-sub">' + esc(sub) + '</span>'
            + (x.kind === 'row' ? '<button type="button" class="pb-g" onclick="event.stopPropagation(); window._pjGantt(' + i + ')" title="' + esc(T('간트의 그 업무로', 'Open in Gantt')) + '">G</button>' : '')
            + '</div>';
    }
    function column(title, list, project, empty) {
        return '<div class="pj-col"><div class="pj-col-h">' + esc(title) + ' <b>' + list.length + '</b></div>'
            + (list.length ? list.slice(0, P.top).map(function (x) { return itemRow(x, project); }).join('')
                + (list.length > P.top ? '<div class="pj-more">' + esc(T('외 ' + (list.length - P.top) + '건', '+' + (list.length - P.top))) + '</div>' : '')
                : '<div class="pj-more">' + esc(empty) + '</div>')
            + '</div>';
    }
    function card(v, k, ai, by) {
        var lamp = LAMP[v.lamp], open = !!_open[v.name];
        var stage = v.next ? v.next.name + (v.dleft > 0 ? ' D-' + v.dleft : v.dleft === 0 ? ' D-Day' : ' ' + T('진행 중', 'now')) : T('다음 단계 날짜 없음', 'No stage date');
        var h = '<section class="pb-card pj-card pj-' + v.lamp + '" id="pj-' + k + '">'
            + '<div class="pj-head" onclick="window._pjOpen(' + target({ project: v.name }) + ')" title="' + esc(open ? T('접기', 'Fold') : T('세 칸 펼치기', 'Show details')) + '">'
            + '<span class="pj-lamp"></span><b class="pj-name">' + esc(v.name) + '</b><span class="pj-stage">' + esc(stage) + '</span>'
            + (by !== 'pm' && v.pm ? '<span class="pj-who" title="' + esc(T('담당자(PM)', 'Owner')) + '">👤 ' + esc(v.pm) + '</span>' : '')
            + '<span class="pj-lamp-t">' + esc(T(lamp[0], lamp[1])) + '</span><span class="pj-arrow">' + (open ? '▾' : '▸') + '</span></div>';
        var sum = ai.items[v.name];
        if (sum) h += '<div class="pj-ai">' + sum.lines.map(function (l) {
            return '<div>' + esc(l.t) + ' ' + l.refs.map(function (r, j) { return '<button type="button" class="pj-ref" onclick="window._pjGo(' + target(r) + ')" title="' + esc(r.name) + '">' + esc(T('근거', 'src')) + (l.refs.length > 1 ? j + 1 : '') + '</button>'; }).join('') + '</div>';
        }).join('') + '<div class="pj-ai-at">' + esc(T('AI 요약 · ', 'AI · ') + when(Date.parse(sum.at))) + '</div></div>';
        h += '<div class="pj-counts">'
            + [[T('막힘', 'Blocked'), v.blocked.length, 'red'], [T('결정 필요', 'Decide'), v.decide.length, 'violet', v.oldDecide], [T('지연', 'Late'), v.late.length, 'red', v.oldLate], [T('단계까지 남은 일', 'Left'), v.next ? v.left.length : '–', '']]
                .map(function (c) { return '<span class="pj-n' + (c[1] > 0 && c[2] ? ' pj-n-' + c[2] : '') + '">' + esc(c[0]) + ' <b>' + c[1] + '</b>'
                    + (c[3] ? '<span class="pj-old" title="' + esc(T('마감이 ' + P.recentDays + '일 넘게 지난 것 — 상태등에는 안 셉니다', 'Older than ' + P.recentDays + ' days — not counted')) + '"> ' + esc(T('(이전 ' + c[3] + ')', '(+' + c[3] + ' older)')) + '</span>' : '') + '</span>'; }).join('')
            + '<button type="button" class="pj-ref pj-ai-btn" onclick="window._pjAi(' + target({ project: v.name }) + ')"' + (_ai.busy ? ' disabled' : '') + ' title="' + esc(T('누를 때 이 프로젝트만 AI 로 1~2문장 요약합니다', 'Summarize this project only')) + '">✨ '
            + esc(_ai.busy === v.name ? T('요약하는 중…', 'Working…') : sum ? T('다시 요약', 'Refresh') : T('AI 요약', 'AI summary')) + '</button>'
            + '</div>';
        if (open) h += '<div class="pj-cols">'
            + column(T('지금 막힌 것', 'Blocked now'), v.blocked, v.name, T('없음', 'None'))
            + column(T('결정할 것', 'To decide'), v.decide, v.name, T('없음', 'None'))
            + column(v.next ? T(v.next.name + ' 까지 남은 일', 'Left until ' + v.next.name) : T('남은 일', 'Left'), v.left, v.name, v.next ? T('없음', 'None') : T('단계 날짜가 없어 모릅니다', 'No stage date'))
            + (v.late.length ? column(T('마감 지난 것', 'Overdue'), v.late, v.name, '') : '')
            + '</div>';
        return h + '</section>';
    }
    // ── 일정 막대 — 프로젝트 한 줄(2026-12-15 사용자 "전체 상황을 간트 비슷하게 직관적으로"). AI 0회, 간트 0레벨 단계 날짜로 ──
    var _mode = (function () { try { return localStorage.getItem(P.modeKey) === 'card' ? 'card' : 'bar'; } catch (e) { return 'bar'; } })();
    window._pjMode = function (m) {
        _mode = m === 'card' ? 'card' : 'bar';
        try { localStorage.setItem(P.modeKey, _mode); } catch (e) { /* 기억만 못 한다 */ }
        if (_ctx) _ctx.repaint();
    };
    /** 눈금 — 오늘 조금 앞부터 가장 늦은 단계까지(달 단위로 맞춘다) */
    function axisOf(list) {
        var t0 = today0(), last = t0 + P.minAheadDays * DAY;
        list.forEach(function (v) { (v.ms || []).forEach(function (m) { last = Math.max(last, m.end, m.at); }); });
        last = Math.min(last, t0 + P.maxAheadDays * DAY);
        var a = new Date(t0 - P.backDays * DAY), b = new Date(last);
        var from = new Date(a.getFullYear(), a.getMonth(), 1).getTime(), to = new Date(b.getFullYear(), b.getMonth() + 1, 1).getTime();
        var months = [];
        for (var d = new Date(from); d.getTime() < to; d = new Date(d.getFullYear(), d.getMonth() + 1, 1)) months.push(d.getTime());
        return { from: from, to: to, months: months, pct: function (t) { return Math.max(0, Math.min(100, (t - from) / (to - from) * 100)); } };
    }
    function pc(n) { return n.toFixed(2) + '%'; }
    function track(v, ax) {
        var t0 = today0(), ms = v.ms || [];
        var h = '<div class="pj-tl-track">' + ax.months.map(function (m) { return '<span class="pj-tl-grid" style="left:' + pc(ax.pct(m)) + '"></span>'; }).join('')
            + '<span class="pj-tl-today" style="left:' + pc(ax.pct(t0)) + '"></span>';
        if (!ms.length) return h + '<span class="pj-tl-none">' + esc(T('단계 날짜를 넣으면 막대가 생깁니다', 'Add stage dates to see a bar')) + '</span></div>';
        var first = Math.min.apply(null, ms.map(function (m) { return m.at; }));
        var last = Math.max.apply(null, ms.map(function (m) { return Math.max(m.at, m.end); }));
        var seg = function (a, b, cls) { var l = ax.pct(a), w = ax.pct(b) - l; return w > 0 ? '<span class="' + cls + '" style="left:' + pc(l) + ';width:' + pc(w) + '"></span>' : ''; };
        h += seg(first, last, 'pj-tl-bar') + seg(first, Math.min(t0, last), 'pj-tl-done');
        // 이름은 다음 단계를 먼저 자리 잡고, 나머지는 겹치지 않는 것만(겹치면 말풍선으로)
        var used = [], label = {};
        var tryLabel = function (i) {
            var at = Math.max(ms[i].at, ms[i].end);
            if (at < ax.from || at > ax.to) return;
            var x = ax.pct(at);
            if (used.some(function (u) { return Math.abs(u - x) < P.labelGap; })) return;
            used.push(x); label[i] = true;
        };
        var ni = -1; ms.forEach(function (m, i) { if (ni < 0 && v.next && m.name === v.next.name && m.at === v.next.at) ni = i; });
        if (ni >= 0) tryLabel(ni);
        ms.forEach(function (m, i) { if (i !== ni) tryLabel(i); });
        ms.forEach(function (m, i) {
            var at = Math.max(m.at, m.end);
            if (at < ax.from || at > ax.to) return;
            var x = pc(ax.pct(at)), done = at < t0;
            if (label[i]) h += '<span class="pj-tl-lb' + (i === ni ? ' next' : '') + '" style="left:' + x + '">' + esc(clip(m.name, 8)) + '</span>';
            h += '<span class="pj-tl-ms' + (done ? ' done' : '') + '" style="left:' + x + '" title="' + esc(m.name + ' · ' + ymd(at)) + '"></span>';
        });
        return h + '</div>';
    }
    function barRow(v, ax, by) {
        var stage = v.next ? clip(v.next.name, 8) + (v.dleft > 0 ? ' D-' + v.dleft : v.dleft === 0 ? ' D-Day' : ' ' + T('진행 중', 'now')) : '';
        var warn = v.blocked.length ? '<b class="red">' + esc(T('막힘 ', 'Blocked ') + v.blocked.length) + '</b>'
            : v.decide.length ? '<b class="violet">' + esc(T('결정 ', 'Decide ') + v.decide.length) + '</b>'
            : v.late.length ? '<b class="red">' + esc(T('지연 ', 'Late ') + v.late.length) + '</b>' : '';
        return '<div class="pj-tl-row pj-' + v.lamp + (_open[v.name] ? ' open' : '') + '" data-pj="' + esc(v.name) + '" onclick="window._pjOpen(' + target({ project: v.name }) + ')" title="' + esc(T('누르면 자세히', 'Click for details')) + '">'
            + '<span class="pj-tl-name"><span class="pj-lamp"></span><b class="pj-name">' + esc(v.name) + '</b>' + (by !== 'pm' && v.pm ? '<span class="pj-who">' + esc(v.pm) + '</span>' : '') + '</span>'
            + track(v, ax)
            + '<span class="pj-tl-side">' + esc(stage) + (warn ? ' ' + warn : '') + '</span></div>';
    }
    function timeline(list, ai, by) {
        var ax = axisOf(list), t0 = today0();
        var head = '<div class="pj-tl-row pj-tl-axis"><span></span><div class="pj-tl-track">'
            + ax.months.map(function (m) { var d = new Date(m); return '<span class="pj-tl-month" style="left:' + pc(ax.pct(m)) + '">' + esc((d.getMonth() + 1) + T('월', '')) + '</span>'; }).join('')
            + '<span class="pj-tl-now" style="left:' + pc(ax.pct(t0)) + '">' + esc(T('오늘', 'Today')) + '</span></div><span></span></div>';
        return '<div class="pj-tl">' + head + grouped(list, by).map(function (g) {
            return groupHead(g, by) + (folded(g, by) ? [] : g.list).map(function (v) {
                return barRow(v, ax, by) + (_open[v.name] ? '<div class="pj-tl-detail">' + card(v, list.indexOf(v), ai, by) + '</div>' : '');
            }).join('');
        }).join('') + '<div class="pj-note">' + esc(T('점: 빨강 막힘 · 노랑 지연·결정(최근 ' + P.recentDays + '일) · 초록 순조 · 회색 판단 못 함. 채운 마름모는 지난 단계, 세로줄은 오늘.', 'Dot = status (late/decide within ' + P.recentDays + ' days). Filled diamond = past stage.')) + '</div></div>';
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
            + '<span class="pj-mode">' + [['bar', T('일정 막대', 'Timeline')], ['card', T('카드', 'Cards')]].map(function (m) {
                return '<button type="button" class="' + (_mode === m[0] ? 'on' : '') + '" data-mode="' + m[0] + '" onclick="window._pjMode(\'' + m[0] + '\')">' + esc(m[1]) + '</button>';
            }).join('') + '</span>'
            + '</div>'
            + '<div class="pj-note">' + esc(T('우리 팀 진행 중 프로젝트' + (ctx.person ? ' 중 ' + ctx.person + ' 참여' : ' 전부') + ' ' + list.length + '개. 결정·지연은 마감이 최근 ' + P.recentDays + '일 안(과 앞으로)인 것, 메일·노트는 ' + md(win.from) + '~' + md(win.to) + ' 것, 이슈 카드는 내 것만.', list.length + ' team projects. Mail/notes: ' + md(win.from) + '~' + md(win.to)))
            + (_notes.busy ? ' · ' + esc(T('팀 노트 읽는 중…', 'reading notes…')) : '') + (_notes.err ? ' · ⚠️ ' + esc(T('노트를 못 읽음: ', 'notes: ') + _notes.err) : '') + '</div>';
        var body = !ctx.ready ? '<div class="pb-empty">' + esc(T('프로젝트를 읽는 중…', 'Loading…') + (ctx.progress ? ' ' + ctx.progress : '')) + '</div>'
            : !list.length ? '<div class="pb-empty">' + esc(T('보여 줄 프로젝트가 없습니다.', 'No projects.')) + '</div>'
            : _mode === 'bar' ? timeline(list, ai, ctx.group)
            : grouped(list, ctx.group).map(function (g) {
                return groupHead(g, ctx.group) + (folded(g, ctx.group) ? '' : '<div class="pj-grid">' + g.list.map(function (v) { return card(v, list.indexOf(v), ai, ctx.group); }).join('') + '</div>');
            }).join('');
        page.innerHTML = (ctx.err ? '<div class="pb-err">⚠️ ' + esc(ctx.err) + '</div>' : '') + bar + body;
        page.scrollTop = top;
    }

    window._pjOpen = function (i) { var x = _t[i]; if (!x || !_ctx) return; _open[x.project] = !_open[x.project]; _ctx.repaint(); };
    window._pjGo = function (i) { var x = _t[i]; if (!x || !_ctx) return; _ctx.go(x); };
    window._pjGantt = function (i) { var x = _t[i]; if (!x || !_ctx) return; _ctx.gantt(x); };
    window._pjAi = function (i) { var x = _t[i]; if (x && _ctx) return makeAi(_ctx, x.project); };

    window._projStatus = { digest: digest, paint: paint, ground: ground, stale: function () { _notes.sig = ''; }, _reset: function () { _notes = { sig: '', busy: false, byProj: {}, err: '' }; _open = {}; } };
})();
