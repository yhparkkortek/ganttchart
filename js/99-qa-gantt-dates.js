/* ============================================================================
   📅 js/99-qa-gantt-dates.js — AI 문답 "이번 주 마감 업무 뭐야" 를 간트에서 바로 (2026-12-07, AI 0회)

   왜: 앱 AI 에 직접 물어 보니(tools/ask-app-ai.py) "이번 주 마감 업무 뭐야" 가 도구 루프로 가서
       그룹웨어 ToDO+ 보드·그룹웨어 일정을 뒤지고 "등록된 항목이 없습니다" 로 끝났다(AI 3~4회).
       문답 예시 목록에 직접 올려 둔 질문인데 간트는 한 번도 안 봤다.
       기간 + 마감/시작/지연 은 **간트 칸만 보면 답이 정해지는 질문**이다 — 추론할 것이 없다.

   어떻게: `sendGanttQaMessage` 를 감싼다(js/62·63 과 같은 자리 — 텔레그램 다리도 이 입구를 지난다).
     · 기간 말(오늘·내일·이번 주·다음 주·이번 달…)과 종류 말(마감·시작·지연)과 '업무' 류 말이 다 있을 때만
     · 다른 시스템 말(그룹웨어·ToDO·메일·결재·JIRA·SAP…)이 있으면 건드리지 않는다(옛 경로)
     · 열린 프로젝트가 없으면 건드리지 않는다
     어휘·한도는 `QA_GANTT_DATES`(데이터). 판정은 기존 것을 부른다 — 지연 `_ganttIsOverdue`, 메일 행 `_ganttRowIsMail`,
     업무명 `wrTaskName`(js/20). #G 번호는 globalData 자리라 답의 #G 를 누르면 그 행으로 간다.
   ============================================================================ */
(function () {
    'use strict';
    var T = function (ko, en) { return window._currentLang === 'en' ? en : ko; };

    window.QA_GANTT_DATES = window.QA_GANTT_DATES || {
        maxRows: 40,
        task: /업무|할\s*일|일정|작업|task|일들|뭐\s*있|뭐야|목록|리스트/i,
        other: /그룹웨어|groupware|to\s*do|todo|칸반|결재|메일|게시판|jira|지라|sap|자재|인사|근무|연차|회의실|차량|텔레그램/i,
        kinds: [
            { id: 'late',  re: /지연|밀린|늦은|늦어진|overdue|delayed/i,              ko: '지연',  en: 'Overdue' },
            { id: 'start', re: /시작|착수|start/i,                                   ko: '시작',  en: 'Starting' },
            { id: 'due',   re: /마감|종료|끝나|끝내|완료\s*예정|완료\s*해야|due|deadline/i, ko: '마감', en: 'Due' }
        ],
        periods: [
            { id: 'today',     re: /오늘|금일|today/i,            ko: '오늘' },
            { id: 'tomorrow',  re: /내일|명일|tomorrow/i,          ko: '내일' },
            { id: 'yesterday', re: /어제|yesterday/i,             ko: '어제' },
            { id: 'nextweek',  re: /다음\s*주|차주|next\s*week/i,   ko: '다음 주' },
            { id: 'lastweek',  re: /지난\s*주|전주|last\s*week/i,   ko: '지난 주' },
            { id: 'thisweek',  re: /이번\s*주|금주|this\s*week/i,   ko: '이번 주' },
            { id: 'nextmonth', re: /다음\s*달|차월|next\s*month/i,  ko: '다음 달' },
            { id: 'thismonth', re: /이번\s*달|금월|this\s*month/i,  ko: '이번 달' }
        ]
    };

    function day0(d) { var x = new Date(d); x.setHours(0, 0, 0, 0); return x; }
    function rangeOf(id, now) {
        var t = day0(now || new Date()), DAY = 86400000;
        var mon = new Date(t.getTime() - ((t.getDay() + 6) % 7) * DAY);    // 월~일(주간보고·리뷰와 같은 주)
        switch (id) {
            case 'today': return [t, t];
            case 'tomorrow': return [new Date(t.getTime() + DAY), new Date(t.getTime() + DAY)];
            case 'yesterday': return [new Date(t.getTime() - DAY), new Date(t.getTime() - DAY)];
            case 'thisweek': return [mon, new Date(mon.getTime() + 6 * DAY)];
            case 'nextweek': return [new Date(mon.getTime() + 7 * DAY), new Date(mon.getTime() + 13 * DAY)];
            case 'lastweek': return [new Date(mon.getTime() - 7 * DAY), new Date(mon.getTime() - DAY)];
            case 'thismonth': return [new Date(t.getFullYear(), t.getMonth(), 1), new Date(t.getFullYear(), t.getMonth() + 1, 0)];
            case 'nextmonth': return [new Date(t.getFullYear(), t.getMonth() + 1, 1), new Date(t.getFullYear(), t.getMonth() + 2, 0)];
        }
        return null;
    }
    function tsOf(v) {
        if (!v) return 0;
        var d = new Date(String(v).trim().replace(/[.\/]/g, '-').replace(/-$/, ''));
        return isNaN(d) ? 0 : day0(d).getTime();
    }
    function ymd(ts) { if (!ts) return '-'; var d = new Date(ts); return (d.getMonth() + 1) + '/' + d.getDate(); }
    function cell(s) { return String(s == null ? '' : s).replace(/\|/g, '／').replace(/\s+/g, ' ').trim(); }

    /** 질문을 읽는다 — 해당 없으면 null. { kind, period(없으면 지연만 허용) } */
    window._qaGanttDatesParse = function (q) {
        var P = window.QA_GANTT_DATES, s = String(q || '').replace(/^#\S+\s+/, '');
        if (!s || s.length > 60 || P.other.test(s) || !P.task.test(s)) return null;
        var kind = P.kinds.find(function (k) { return k.re.test(s); });
        if (!kind) return null;
        var per = P.periods.find(function (p) { return p.re.test(s); });
        if (!per && kind.id !== 'late') return null;       // "마감 업무" 만으론 기간을 모른다 — 지어내지 않는다
        if (/수정|변경|바꿔|옮겨|추가|등록|삭제|지워|완료로|알람|핀셋/.test(s)) return null;   // 조회가 아니라 쓰기 명령
        return { kind: kind, period: per || null };
    };

    /** 열린 간트에서 고른다 — { rows:[{g,name,who,start,end,status,late}], mailSkipped, total } */
    window._qaGanttDatesPick = function (parsed, now) {
        var gd = window.globalData || [], ci = window.colIdx || {};
        var P = window.GANTT_OVERDUE_POLICY || {};
        var r = parsed.range || (parsed.period ? rangeOf(parsed.period.id, now) : null);
        var lo = r ? r[0].getTime() : 0, hi = r ? r[1].getTime() : 0;
        var today = day0(now || new Date()).getTime();
        var out = [], mailSkipped = 0;
        for (var i = 1; i < gd.length; i++) {
            var row = gd[i];
            if (!row || row._level === undefined) continue;
            var nx = gd[i + 1];
            if (nx && typeof nx._level === 'number' && typeof row._level === 'number' && nx._level > row._level) continue;   // 리프만
            var s = row._calcStartTs ? day0(row._calcStartTs).getTime() : (ci.start >= 0 ? tsOf(row[ci.start]) : 0);
            var e = row._calcPlanTs ? day0(row._calcPlanTs).getTime() : (ci.plan >= 0 ? tsOf(row[ci.plan]) : 0);
            var st = ci.status >= 0 ? String(row[ci.status] || '').trim() : '';
            var done = (P.doneWords || ['완료']).indexOf(st) >= 0;
            var isMail = window._ganttRowIsMail ? window._ganttRowIsMail(row, ci) : false;
            var hit = false;
            if (parsed.kind.id === 'late') {
                hit = window._ganttIsOverdue ? window._ganttIsOverdue(row, ci, today) : (e && e < today && !done);
                if (hit && r) hit = e >= lo && e <= hi;                       // "지난주 지연" — 마감이 그 기간에 있던 것
                if (!hit && isMail && e && e < today && !done) mailSkipped++;
            } else if (parsed.kind.id === 'start') {
                hit = !!s && s >= lo && s <= hi;
            } else {
                hit = !!e && e >= lo && e <= hi;
                // 메일 행은 사건이지 끝내는 업무가 아니다(지연 판정과 같은 규칙 — GANTT_OVERDUE_POLICY.skipMailRows)
                if (hit && isMail && P.skipMailRows) { hit = false; mailSkipped++; }
            }
            if (!hit) continue;
            var name = (window.wrTaskName && window.wrTaskName(row)) || (ci.wbs >= 0 ? row[ci.wbs] : '');
            name = String(name || '').replace(/\s*＊AI📧?\s*$/, '').trim();
            if (!name) continue;
            var who = (ci.assignee >= 0 && row[ci.assignee]) ? row[ci.assignee] : (row._담당구분 || '');
            out.push({ g: i, name: name, who: who, start: s, end: e, status: st, done: done });
        }
        out.sort(function (a, b) { return (a.end || a.start) - (b.end || b.start); });
        return { rows: out, mailSkipped: mailSkipped, range: r };
    };

    window._qaGanttDatesAnswer = function (parsed, now) {
        var P = window.QA_GANTT_DATES, res = window._qaGanttDatesPick(parsed, now);
        var proj = (window.projectMeta && (window.projectMeta.프로젝트명 || window.projectMeta.모델명)) || T('열린 프로젝트', 'the open project');
        var title = (parsed.period ? parsed.period.ko + ' ' : '') + parsed.kind.ko + ' ' + T('업무', 'tasks');
        var rng = res.range ? ' (' + ymd(res.range[0].getTime()) + (res.range[0].getTime() !== res.range[1].getTime() ? '~' + ymd(res.range[1].getTime()) : '') + ')' : '';
        var L = ['📅 **' + cell(proj) + '** ' + title + rng + ' — ' + res.rows.length + T('건', '')];
        if (!res.rows.length) L.push('', T('간트에 해당하는 업무가 없습니다.', 'No matching tasks in the Gantt.'));
        else {
            L.push('', '| #G | ' + T('업무', 'Task') + ' | ' + T('담당', 'Owner') + ' | ' + T('시작', 'Start') + ' | ' + T('마감', 'Due') + ' | ' + T('상태', 'Status') + ' |',
                   '|---|---|---|---|---|---|');
            res.rows.slice(0, P.maxRows).forEach(function (x) {
                var stLabel = window._ganttStatusLabel ? window._ganttStatusLabel(x.status) : x.status;
                L.push('| #G' + x.g + ' | ' + cell(x.name).slice(0, 70) + ' | ' + cell(x.who) + ' | ' + ymd(x.start) + ' | ' + ymd(x.end) + ' | ' + cell(stLabel || '-') + ' |');
            });
            if (res.rows.length > P.maxRows) L.push('', T('… 외 ' + (res.rows.length - P.maxRows) + '건 (간트 검색에서 날짜로 거르면 전부 볼 수 있습니다)', '… and ' + (res.rows.length - P.maxRows) + ' more'));
        }
        if (res.mailSkipped) L.push('', T('ℹ️ 메일에서 들어온 행 ' + res.mailSkipped + '건은 업무가 아니라 사건이라 뺐습니다(지연 판정과 같은 규칙).',
                                          'ℹ️ ' + res.mailSkipped + ' mail-derived rows were left out (they are events, not tasks).'));
        L.push('', T('_(간트 칸에서 바로 읽었습니다 — AI 호출 0회. 그룹웨어 ToDO+ 를 보려면 "그룹웨어 ToDO 보드" 라고 물어 주세요.)_',
                     '_(Read straight from the Gantt — no AI call.)_'));
        return L.join('\n');
    };

    // ── 🏁 마일스톤 — "다음 마일스톤 언제야" (2026-12-07 실측: JIRA 로 가서 issuetype=Milestone 400 으로 실패) ──
    //    마일스톤은 Summary ▸ 마일스톤 칸에 있다(문서 엔진 `_dgCollect` 가 저장값 먼저·화면 폴백으로 읽는 그 값).
    var MS_RE = /마일\s*스톤|milestone/i;
    window._qaMilestoneParse = function (q) {
        var s = String(q || '');
        if (!MS_RE.test(s) || s.length > 60) return null;
        if (/jira|지라|그룹웨어|메일|수정|변경|바꿔|입력|등록|삭제/i.test(s)) return null;
        return { remain: /남은|할\s*일|업무|뭐\s*해야|준비/.test(s) };
    };
    window._qaMilestoneAnswer = function (parsed, now) {
        var ctx = window._dgCollect ? window._dgCollect() : null;
        var ms = ctx && ctx.milestones;
        if (!ms) return '⚠️ ' + T('마일스톤을 읽지 못했습니다.', 'Could not read milestones.');
        var today = day0(now || new Date()).getTime(), next = null;
        var L = ['🏁 **' + cell((ctx.meta && (ctx.meta.프로젝트명 || ctx.meta.모델명)) || T('열린 프로젝트', 'open project')) + '** ' + T('마일스톤', 'milestones'), '',
                 '| ' + T('단계', 'Stage') + ' | ' + T('계획', 'Plan') + ' | ' + T('실적', 'Actual') + ' |', '|---|---|---|'];
        (window.DOC_MILESTONES || []).forEach(function (m) {
            var p = ms.plan[m.stage] || '', a = ms.actual[m.stage] || '', pt = tsOf(p), at = tsOf(a);
            // ⚠️ [2026-12-07 실측] 실적 칸에 **앞날 날짜**(예상일)를 적어 두는 프로젝트가 있다(STELLAR32 ES End 실적 2027-02-11).
            //    실적이 적혀 있다고 끝난 게 아니다 — 그 날이 지났을 때만 끝난 단계로 본다.
            var done = !!at && at <= today;
            var isNext = !next && !done && ((pt && pt >= today) || (at && at > today));
            if (isNext) next = { label: m.label, ts: pt || at, date: p || a, fc: (at && at > today) ? a : '' };
            L.push('| ' + (isNext ? '**▶ ' + m.label + '**' : m.label) + ' | ' + (p || '-') + ' | ' + (a ? a + (at > today ? T(' (예정)', ' (planned)') : '') : '-') + ' |');
        });
        L.push('');
        if (next) {
            var dd = Math.round((next.ts - today) / 86400000);
            L.push(T('다음 마일스톤: **' + next.label + '** — 계획 ' + next.date + ' (D-' + dd + ')', 'Next: **' + next.label + '** — plan ' + next.date + ' (D-' + dd + ')')
                   + (next.fc && next.fc !== next.date ? T(' · 실적 칸 예정일 ' + next.fc, ' · actual cell says ' + next.fc) : ''));
            if (parsed.remain && (window.globalData || []).length > 1) {
                var res = window._qaGanttDatesPick({ kind: { id: 'due' }, period: null, range: [new Date(today), new Date(next.ts)] }, now);
                var open = res.rows.filter(function (x) { return !x.done; });
                L.push('', T('그날까지 마감인 미완료 업무 ' + open.length + '건', open.length + ' open tasks due by then') + (open.length ? ':' : '.'));
                open.slice(0, 15).forEach(function (x) { L.push('- #G' + x.g + ' ' + cell(x.name).slice(0, 70) + ' (' + ymd(x.end) + (x.who ? ' · ' + cell(x.who) : '') + ')'); });
                if (open.length > 15) L.push(T('- … 외 ' + (open.length - 15) + '건', '- … ' + (open.length - 15) + ' more'));
            }
        } else L.push(T('앞으로 남은 계획 마일스톤이 없습니다(계획 날짜가 비었거나 모두 지났습니다).', 'No upcoming planned milestone.'));
        if (ms.missing.length) L.push('', T('ℹ️ 계획 날짜가 빈 단계: ', 'ℹ️ Empty plan: ') + ms.missing.join(', ') + T(' — 프로젝트 개요 ▸ 마일스톤에서 채울 수 있습니다.', ''));
        L.push('', T('_(프로젝트 개요 ▸ 마일스톤에서 바로 읽었습니다 — AI 호출 0회)_', '_(Read from Summary ▸ Milestones — no AI call.)_'));
        return L.join('\n');
    };

    function render() { if (window._renderGanttQaMessages) { try { window._renderGanttQaMessages(); } catch (e) { /* 화면 없음 */ } } }
    function wrapQa() {
        var orig = window.sendGanttQaMessage;
        if (typeof orig !== 'function' || orig._gdWrapped) return false;
        window.sendGanttQaMessage = async function () {
            var input = document.getElementById('gantt-qa-input');
            var q = input ? input.value.trim() : '';
            var parsed = window._qaGanttDatesParse(q), msParsed = parsed ? null : window._qaMilestoneParse(q);
            var gd = window.globalData || [];
            if (msParsed && !window.currentDriveFileId && gd.length < 2) msParsed = null;     // 열린 프로젝트가 없다
            if ((!parsed || gd.length < 2) && !msParsed) return orig.apply(this, arguments);
            var H = window._ganttQaHistory = window._ganttQaHistory || [];
            if (window._ganttQaRecordQuestionFreq) { try { window._ganttQaRecordQuestionFreq(q); } catch (e) { /* 무시 */ } }
            input.value = '';
            H.push({ role: 'user', text: q });
            var text;
            try { text = msParsed ? window._qaMilestoneAnswer(msParsed) : window._qaGanttDatesAnswer(parsed); }
            catch (e) { text = '⚠️ ' + T('간트에서 읽지 못했습니다: ', 'Could not read the Gantt: ') + e.message; }
            H.push({ role: 'ai', text: text, route: { cls: 'project', local: true } });
            render();
            if (input) input.focus();
        };
        window.sendGanttQaMessage._gdWrapped = true;
        return true;
    }
    (function install(tries) {
        if (wrapQa() || tries <= 0) return;
        setTimeout(function () { install(tries - 1); }, 500);
    })(40);
})();
