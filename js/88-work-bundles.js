// 🎯 이슈 카드 (Work Bundles) — 1단계 (2026-12-01 사용자 요청)
//
// "일일보고가 그날 한 일 정리에 그치지 않고, 프로젝트 안에서 특정 업무를 계획해 어떻게 진행하는지 이어 보고 싶다.
//  AI 키워드로 자동 묶기는 엉뚱한 게 겹친다 — 사람이 쉽게 묶되, 일일이 손으로 체크하지는 않게."
//
// ■ 묶는 법 (AI 0회)
//   ① 조건 — 프로젝트 · 단계(ES·Proto·PP·MP) · 기간 · 구분 · 종류(메일 분석 머리말) · 찾을 말 · 자재 코드. 맞는 업무가 **저절로** 들어온다.
//   ② 이어진 업무 — 한 업무에서 같은 메일 스레드(🧵) · 같은 자재 코드(🎯) · 같은 JIRA 번호(🎫)인 업무를 근거와 함께 펼쳐 한 번에 넣는다.
//      정확히 같은 것만 쓴다(업무명 낱말 유사도는 안 쓴다). 한 번만 건너간다(눈덩이 방지).
//   ③ 사람은 예외만 ✕ — 뺀 업무는 기억해 다시 안 들어온다.
// ■ 저장 — 사람마다 파일 하나 `App_Config/WorkBundles/<계정id>.json`(일일보고와 같은 규칙: 쓰는 사람은 늘 한 명). 간트·프로젝트 파일엔 안 쓴다.
// ■ 업무 모으기 — 열린 프로젝트(지금 간트) + 내가 맡은 다른 프로젝트(js/59 `dailyScanMyProjects` — 일일보고와 같은 훑기·같은 캐시).
// 설계·실측 근거 → docs/work-bundles.md
(function () {
    'use strict';
    var T = function (ko, en) { return (window._currentLang === 'en') ? en : ko; };
    var esc = function (s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); };
    var toast = function (m, k, ms) { if (window.showToast) window.showToast(m, k || 'info', ms); };

    // ── 데이터(정책) — 규칙은 여기 한 곳 ──────────────────────────────────────────
    window.WORK_BUNDLE_POLICY = window.WORK_BUNDLE_POLICY || {
        dir: 'App_Config/WorkBundles',
        stages: ['ES', 'Proto', 'PP', 'MP'],                      // JIRA Milestone 칸과 같은 말(최근 6개월 86% 가 이 넷)
        // 간트 맨 위 줄(단계) 이름 → ES·Proto·PP·MP. **위에서부터** 먼저 맞는 것. 33개 프로젝트가 같은 틀(docs/work-bundles.md)
        stageMap: [
            { code: 'MP', re: /^MP\b|MASS\s*PROD/i },
            { code: 'PP', re: /DVR|PRA|\bP0\b|\bP1\b|PILOT|\bPP\b/i },
            { code: 'ES', re: /^ES\b|\bE3\b/i },
            { code: 'Proto', re: /PROTO|RFQ|KICK\s*OFF|DESIGN|TOOLING|IMPROVEMENT|RELIABILITY|CERTIFICATION|발의서|의뢰서/i }
        ],
        genericSubjectMinProjects: 2,   // 이만큼의 프로젝트에 같은 제목이 나오면 흔한 제목 — 같은 제목만으로는 안 잇는다
        genericSubjectMinTasks: 16,     // 🔁 한 프로젝트 안에서만 이만큼(건) 이상 되풀이된 제목도 흔한 제목 — [2026-12-02 사용자 요청] STELLAR 실측: 한 제목에 업무 44·36·31·23·22건(인증문의·승인원 요청드립니다 …)은 건마다 다른 일이고 13건 이하부터는 실제 스레드가 많아 그 사이(16)에서 끊었다
        genericSubjectMinLen: 8,        // 이보다 짧은 제목도 흔한 제목으로 본다
        codeRe: /(?:^|[^\d])(\d{6})(?=[^\d]|$)/g,                   // 자재 코드(6자리)
        dateLikeCode: /^(2[0-9]|3[0-5])(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])$/,   // YYMMDD 처럼 생긴 6자리는 코드가 아니라 날짜(260909)
        jiraRe: /\b([A-Z][A-Z0-9]{2,9}-\d{1,6})\b/g,
        rescanMs: 5 * 60 * 1000,
        flowMonths: 3,                  // 전개 요약·엑셀 흐름에 넣을 내 일일보고를 읽는 달 수(최근)
        // 🎫 [2026-12-03] JIRA 이슈 고르기 — 등록된 프로젝트 코드(Summary 모델 카드·JIRA 페이지)의 이슈 목록
        jiraPick: { codeRe: /^[A-Z][A-Z0-9]{2,9}$/, max: 100, show: 40, ttlMs: 10 * 60 * 1000 },
        // 📈 전개 요약 — 주마다 대표 줄 수 · 줄 길이 · '지금' 이 보는 날 수(마지막 움직임 기준) · 오래 조용하면 주황 · AI 에 넘길 사건 상한
        // 🎯 이슈 카드 — 이 일수보다 오래 움직임이 없으면 '정체' 로 알린다
        card: { staleDays: 7 },
        board: { defaultStatuses: ['막힘', '대기', '진행'] },   // 🗺 보드를 처음 열 때 켜 둘 상태(이 PC 에서 바꾸면 그 선택을 기억)
        autoKey: { skipRe: /^(알람|알림|핀셋알람|핀셋알림|핀셋|마감알람|마감알림|alarm|reminder|notification)$/i },   // 간트 특수 검색어는 키워드로 안 남긴다
        bulk: { max: 300 },   // 🎯 검색 결과를 한 번에 카드로 — 한 번에 담는 업무 수 상한
        // ✂️ [2026-12-15 사용자 결정 "자동 표기는 안 해도 — 상황판에 내 JIRA 가 따로 있다"] 끔. 그동안 생긴 손 안 댄 자동 카드는 숨긴다(hideAuto).
        //    JIRA 는 사람이 번호를 키워드로 넣거나 카드에 연결할 때만. 아래는 `enabled:true` 일 때의 옛 동작:
        // 🎫 JIRA 내 담당 이슈 자동 카드 — 프로젝트를 열면 그 프로젝트 코드의 이슈 중 `where` 에 맞는 것을 카드로(이 PC 에서 끄기: gantt_wb_jira_auto_off=1)
        jiraAuto: { enabled: false, delayMs: 6000, ttlMs: 30 * 60 * 1000, max: 30, perCode: 50, where: 'assignee = currentUser() AND resolution = Unresolved' },
        // 🧵 [2026-12-02 사용자 요청 "같은 제목은 같은 업무 — 기본값을 STELLAR 900여 업무로 정해 달라"] 같은 메일 스레드 판정 기준(STELLAR 업무 865건·메일 709통 실측)
        //    · 글자 일치율 % 는 안 쓴다 — 95% 이상도 숫자·코드만 다른 별개 업무였다(80%↑ 61건·70%↑ 178건짜리 덩어리로 붙음). 같은 제목 + 이어진 제목(앞부분이 같음)만.
        //    · 같은 제목이어도 업무가 하나는 아니다(한 메일에서 업무 여러 개) — 그래서 '모두 묶기' 는 autoMax 건까지만, 넘으면 하나씩 고르게 제안만 한다.
        thread: {
            replyPrefixes: ['re', 'fw', 'fwd', 'aw', 'wg', 'sv', 'vs', '회신', '전달', '답장', '답변', '회답', '\u56de\u590d', '\u56de\u8986', '\u7b54\u590d', '\u8f6c\u53d1', '\u8f49\u5bc4', 'tr\u1ea3 l\u1eddi', 'canceled', 'cancelled'],   // 답장·전달 표시(중국어·베트남어·취소 포함) — 새 말은 여기에 한 단어
            prefixMinLen: 15,           // 이어진 제목: 짧은 쪽이 이만큼(글자) 이상이어야
            prefixMinRatio: 0.5,        // 이어진 제목: 짧은 쪽 길이 / 긴 쪽 길이 가 이 이상이어야
            autoMax: 20                 // '모두 묶기' 로 한 번에 넣는 상한 — 넘으면 하나씩만
        },
        story: { perWeek: 3, lineMax: 90, nowDays: 14, nowMax: 3, staleDays: 14, aiMaxEvents: 80, aiLineMax: 220, quietDays: 7, keepMax: 30 }   // quietDays: 흐름 보기에서 이보다 길게 비면 'N일 조용함' 한 줄 · keepMax: 카드마다 보관하는 지난 AI 요약 수(넘으면 오래된 것부터 버림)
    };
    var P = window.WORK_BUNDLE_POLICY;
    // 📐 다른 표(일일보고·리뷰) 업무 칸의 카드 표시 — 칸 오른쪽 끝, 글자 칩. `카드 ▾` 은 줄에 마우스를 올렸을 때만(평소엔 표가 조용하게)
    (function () {
        if (document.getElementById('wb-cell-style')) return;
        var st = document.createElement('style'); st.id = 'wb-cell-style';
        st.textContent =
            '.wb-cell{float:right;display:inline-flex;align-items:center;margin-left:6px;max-width:100%;}' +
            '.wb-tag{display:inline-block;max-width:130px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;vertical-align:middle;font-size:10.5px;line-height:16px;padding:0 7px;border-radius:8px;background:var(--ui-head-tint, #f3f0ff);color:var(--ui-accent, #5f3dc4);border:1px solid var(--ui-cell-line, #d0bfff);cursor:pointer;font-weight:normal;}' +
            '.wb-tag-more{font-size:10.5px;color:var(--ui-accent, #7048e8);margin-left:2px;}' +
            // 든 줄: 이름표 뒤에 붙은 작은 ▾(넣기·빼기) — 늘 보인다. 안 든 줄: '카드 ▾' 점선 칩 — 줄에 마우스를 올렸을 때만
            '.wb-cell .wb-tag.wb-joined{border-radius:8px 0 0 8px;}' +
            '.wb-pick-btn.wb-has{opacity:1;border:1px solid var(--ui-cell-line, #d0bfff);border-left:0;border-radius:0 8px 8px 0;background:var(--ui-head-tint, #f3f0ff);padding:0 4px;}' +
            '.wb-pick-btn{display:inline-block;font-size:10.5px;line-height:16px;padding:0 6px;border-radius:8px;border:1px dashed var(--ui-accent, #b197fc);color:var(--ui-accent, #7048e8);background:#fff;cursor:pointer;white-space:nowrap;font-weight:normal;opacity:0;transition:opacity .12s;}' +
            'tr:hover .wb-pick-btn,.wb-pick-btn:focus-visible{opacity:1;}' +
            '.wb-ops-btn.on{background:var(--ui-head-tint, #f3f0ff) !important;border-color:var(--ui-cell-line, #d0bfff) !important;color:var(--ui-accent, #5f3dc4) !important;}' +
            '@media print{.wb-cell,.wb-ops-btn{display:none !important;}}' +
            // 안 든 줄의 '카드 ▾' 은 자리를 차지하지 않는다(안 보이는 단추가 📧 를 다음 줄로 밀었다) — 칸 오른쪽 위에 겹쳐 뜬다
            '.wb-cell.wb-empty{width:0;height:0;margin:0;position:relative;overflow:visible;}' +
            '.wb-cell.wb-empty .wb-pick-btn{position:absolute;right:0;top:0;z-index:1;}' +
            // [2026-12-04] 일일보고 표: 메일 칩·카드 칩은 업무명 아래 한 줄(.task-chips)에 제 자리를 갖는다 — 겨침 없음(간트는 줄 높이가 고정이라 위 방식 그대로)
            '.task-chips{display:flex;flex-wrap:wrap;gap:4px;align-items:center;margin-top:3px;min-height:20px;}' +
            '.task-chips .mail-chip{margin:0;}' +
            '.task-chips .wb-cell,.task-chips .wb-cell.wb-empty{float:none;width:auto;height:auto;margin:0;position:static;}' +
            '.task-chips .wb-cell.wb-empty .wb-pick-btn{position:static;}';
        (document.head || document.documentElement).appendChild(st);
    })();
    // 🎯 [2026-12-02 사용자 요청 "이름부터 다시 — 중요 이슈·관리 업무를 카드로 만들어 팀장과 같이 지켜보고, 막히면 풀고, 결정 요청을 관리"]
    //    상태가 진행·대기·완료뿐이라 '막힘'과 '결정 요청'을 못 말했다. 저장값은 옛 카드와 그대로 맞게 두고(진행·대기·완료) '막힘' 만 더한다 —
    //    화면 이름은 앱의 상태 칩(한 일·할 일·막힌 일·결정·요청)과 같은 말: 진행 중 / 막힘 / 결정·요청(저장값 '대기') / 해결(저장값 '완료').
    var STATUSES = ['막힘', '대기', '진행', '완료'];   // 급한 순(보드 칸 순서)
    var ST_NAME = { '진행': ['진행 중', 'In progress'], '막힘': ['막힘', 'Blocked'], '대기': ['결정·요청', 'Decision needed'], '완료': ['해결', 'Resolved'] };
    var ST_COL = { '진행': ['#e7f1ff', '#1c64b7'], '막힘': ['#ffe3e3', '#c92a2a'], '대기': ['#fff4e0', '#8b5a00'], '완료': ['#e6f4ea', '#1f7a3d'] };
    function stOf(b) { return STATUSES.indexOf(b && b.status) >= 0 ? b.status : '진행'; }
    function stName(v) { var n = ST_NAME[v]; return n ? T(n[0], n[1]) : String(v || ''); }
    function stChipHtml(v) {
        var c = ST_COL[v] || ST_COL['진행'];
        return '<span style="' + (window._uiBadgeStyle ? window._uiBadgeStyle() : '') + ' background:' + c[0] + '; color:' + c[1] + '; flex:0 0 auto; white-space:nowrap;">' + esc(stName(v)) + '</span>';
    }

    // ── 업무 모으기 ────────────────────────────────────────────────────────────
    function nameOfRow(row) {
        if (!row) return '';
        var L = row._level, n = L === 0 ? row._origDev : (L >= 1 && L <= 4 ? row['_origT' + L] : '');
        return String(n || '').replace(/\s*＊AI📧?\s*$/, '').replace(/\s*＊AI\s*$/, '').replace(/\*+$/, '').trim();
    }
    function stageCodeOf(name) {
        name = String(name || '').replace(/\*+$/, '').trim();
        for (var i = 0; i < P.stageMap.length; i++) if (P.stageMap[i].re.test(name)) return P.stageMap[i].code;
        return '';
    }
    function tsOf(v) {
        if (!v) return 0;
        if (typeof v === 'number') return v;
        var m = String(v).match(/(\d{4})[-./](\d{1,2})[-./](\d{1,2})/);
        return m ? new Date(+m[1], +m[2] - 1, +m[3]).getTime() : 0;
    }
    function ymdOf(ts) { if (!ts) return ''; var d = new Date(ts); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
    var _prefRe = null;
    function normSubj(s) {
        s = String(s || '').trim();
        if (!_prefRe) _prefRe = new RegExp('^\\s*(?:' + P.thread.replyPrefixes.map(function (w) { return String(w).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }).join('|') + ')\\s*[:：]\\s*', 'i');
        // 답장 표시와 앞쪽 [태그] 는 섞여 반복된다(`回复: RE: [태그] 회신:`) — 더 안 벗겨질 때까지 번갈아 벗긴다
        for (var k = 0; k < 30; k++) {
            var n = s.replace(_prefRe, '').replace(/^\s*\[[^\]]*\]\s*/, '');
            if (n === s) break; s = n;
        }
        s = s.replace(/\s*＊AI📧\s*$/, '');   // 메일 AI 가 붙인 꼬리표
        return s.replace(/\s+/g, ' ').trim().toLowerCase();
    }
    /** 같은 스레드인 제목인가 — 같거나, 한 쪽이 다른 쪽의 앞부분(이어진 제목: `…회의록 전달` ⊂ `…회의록 전달 > 최종 정리`). 둘 다 정규화한 제목. */
    function sameThreadSubj(a, b) {
        if (!a || !b) return false;
        if (a === b) return true;
        var sh = a.length <= b.length ? a : b, lg = sh === a ? b : a, T2 = P.thread;
        if (sh.length < T2.prefixMinLen || sh.length / lg.length < T2.prefixMinRatio) return false;
        if (lg.indexOf(sh) !== 0) return false;
        return !/[0-9a-z\uac00-\ud7a3]/i.test(lg.charAt(sh.length));   // 숫자·글자가 이어지면 다른 제목(…32 vs …321)
    }
    function codesOf(text) {
        var out = {}, m, re = new RegExp(P.codeRe.source, 'g');
        while ((m = re.exec(text))) { if (!P.dateLikeCode.test(m[1])) out[m[1]] = 1; }
        return Object.keys(out);
    }
    function jiraOf(text) {
        var out = {}, m, re = new RegExp(P.jiraRe.source, 'g');
        while ((m = re.exec(text))) out[m[1]] = 1;
        return Object.keys(out);
    }
    /** 한 프로젝트의 리프 업무들 → 업무 기록. ctx = { rows, ci, project } (js/59 훑기와 같은 모양). */
    function tasksFromCtx(ctx) {
        var gd = (ctx && ctx.rows) || [], ci = (ctx && ctx.ci) || {}, pj = String((ctx && ctx.project) || '').replace(/\.json$/i, '').trim();
        var out = [], stage = '';
        for (var i = 1; i < gd.length; i++) {
            var row = gd[i];
            if (!row || typeof row._level !== 'number') continue;
            var nm = nameOfRow(row);
            if (row._level === 0) stage = nm;
            var nx = gd[i + 1];
            if (nx && typeof nx._level === 'number' && nx._level > row._level) continue;   // 리프만
            if (!nm) continue;
            var content = (ci.content != null && ci.content !== -1) ? String(row[ci.content] || '') : '';
            var p = window._mailContentParse ? window._mailContentParse(content) : {};
            var mr = row._mailRaw || {};
            var s = row._calcStartTs || ((ci.start != null && ci.start !== -1) ? tsOf(row[ci.start]) : 0);
            var e = row._calcPlanTs || ((ci.plan != null && ci.plan !== -1) ? tsOf(row[ci.plan]) : 0);
            var d = (window._psFactDate ? window._psFactDate(row, content, ci) : null);
            var cat = String(row._담당구분 || '').trim();
            if (cat && window._normalizeWbsDiscipline) cat = String(window._normalizeWbsDiscipline(cat) || cat).trim();
            var subj = String(mr.subject || '');
            out.push({
                id: pj + '\u0001' + (row._rowUid ? 'u:' + row._rowUid : 'n:' + nm), p: pj, u: row._rowUid || '', n: nm, idx: i,
                stage: stage, stageCode: stageCodeOf(stage), cat: cat, kind: String(p.type || '').trim(),
                ty: String(p.type || ''), core: String(p.core || '').replace(/\s+/g, ' ').trim(), todo: String(p.todo || '').replace(/\s+/g, ' ').trim(), issue: String(p.issue || '').trim(),
                start: s || 0, end: e || 0, date: d ? d.getTime() : (s || 0),
                status: (ci.status != null && ci.status !== -1) ? String(row[ci.status] || '') : '',
                subj: normSubj(subj), mkey: String(mr.key || ''), refs: Array.isArray(mr.refs) ? mr.refs.slice() : [],
                codes: codesOf(content + ' ' + subj), jira: jiraOf(content + ' ' + subj), mailRaw: row._mailRaw || null
            });
        }
        // 🎫 그 프로젝트에 등록된 JIRA 코드 — 훑기 결과(캐시)에 같이 실려 있어야 다음 번에도 남는다
        out.wbProject = pj; out.wbJira = (ctx && ctx.jiraKeys) || [];
        return out;
    }
    function openProject() { return String(window.currentDriveFileName || '').replace(/\.json$/i, '').trim(); }

    // 🐛 [2026-12-15 "묶었던 이슈가 카드에 하나도 없네"] 훑기(js/59)는 **그 순간 열린 프로젝트**를 빼는데, 모으기는 시작할 때 열린 것만 간트에서 담았다.
    //    모으는 도중(앱을 켜면 지난 프로젝트가 저절로 열릴 때) 프로젝트가 열리면 그 프로젝트가 통째로 빠져 카드가 전부 0건이 됐다
    //    → 어느 프로젝트가 열린 상태로 모았는지(_tasksOpen) 적고, 달라졌으면 다시 모은다(안 바뀐 파일은 훑기 캐시라 싸다).
    var _tasksOpen = null;
    var _tasks = null, _tasksAt = 0, _scan = { busy: false, done: 0, total: 0, errs: [] };
    var _gen = null;   // 흔한 제목 { subj: true }
    function buildGeneric(all) {
        var by = {};
        all.forEach(function (t) { if (t.subj) { var o = (by[t.subj] = by[t.subj] || {}); o[t.p] = (o[t.p] || 0) + 1; } });
        _gen = {};
        Object.keys(by).forEach(function (s) {
            var pjs = Object.keys(by[s]), maxIn = 0;
            pjs.forEach(function (pj) { if (by[s][pj] > maxIn) maxIn = by[s][pj]; });
            if (pjs.length >= P.genericSubjectMinProjects || s.length < P.genericSubjectMinLen || maxIn >= P.genericSubjectMinTasks) _gen[s] = 1;
        });
    }
    var _scope = 'mine';   // 'team' — 팀원 카드를 볼 땐 팀 프로젝트까지 모은다(그 사람 프로젝트가 내 것이 아닐 수 있다)
    var _again = false;
    async function collectTasks(force) {
        if (_scan.busy) { if (force) _again = true; return; }   // 모으는 중에 다시 요청(예: 팀원 카드로 바꿈) — 끝나면 한 번 더
        if (!force && _tasks && _tasksOpen === openProject() && Date.now() - _tasksAt < P.rescanMs) return;
        var scope = _scope;
        _scan = { busy: true, done: 0, total: 0, errs: [] };
        var open = openProject(), all = [];
        var gd = (typeof globalData !== 'undefined' && globalData) ? globalData : (window.globalData || []);
        var ci = (typeof colIdx !== 'undefined' && colIdx) ? colIdx : (window.colIdx || {});
        if (open && gd.length > 1) all = tasksFromCtx({ rows: gd, ci: ci, project: open });
        _tasks = all; _tasksAt = Date.now(); buildGeneric(all); paint();
        if (typeof window.dailyScanMyProjects === 'function') {
            try {
                var st = await window.dailyScanMyProjects(scope === 'team' ? 'wbteam' : 'wb', function (ctx) { return tasksFromCtx(ctx); },
                    function (o) { _scan.done = o.done; _scan.total = o.total; paintScan(); }, scope === 'team' ? { onlyMyProjects: false } : undefined);
                var pj = {};
                (st.results || []).forEach(function (r) {
                    if (!Array.isArray(r)) return;
                    all = all.concat(r.filter(function (t) { return t.p !== open; }));
                    if (r.wbProject) pj[r.wbProject] = r.wbJira || [];
                });
                _pjJira = pj;
                _scan.errs = st.errs || [];
            } catch (e) { _scan.errs = [e.message]; }
        }
        _scan.busy = false; _tasksOpen = open;
        if (openProject() !== open) { _again = false; return collectTasks(true); }   // 반쪽 목록은 쓰지 않는다
        _tasks = all; _tasksAt = Date.now(); buildGeneric(all);
        _idx = null;
        paint(); notifyTables();
        if (_again) { _again = false; collectTasks(true); }
    }

    // ── 카드 판정 ──────────────────────────────────────────────────────────────
    function refOf(t, why) { var r = { p: t.p, u: t.u || '', n: t.n }; if (why) r.why = why; return r; }
    function sameRef(r, t) { return r.p === t.p && ((r.u && t.u) ? r.u === t.u : r.n === t.n); }
    function ruleEmpty(r) {
        r = r || {};
        return !((r.projects && r.projects.length) || (r.stages && r.stages.length) || r.from || r.to || (r.cats && r.cats.length) || (r.kinds && r.kinds.length) || r.q || r.codes);
    }
    function matchRule(t, r) {
        if (r.projects && r.projects.length && r.projects.indexOf(t.p) < 0) return false;
        if (r.stages && r.stages.length && r.stages.indexOf(t.stageCode) < 0) return false;
        var d = ymdOf(t.date || t.start);
        if (r.from && (!d || d < r.from)) return false;
        if (r.to && (!d || d > r.to)) return false;
        if (r.cats && r.cats.length && r.cats.indexOf(t.cat) < 0) return false;
        if (r.kinds && r.kinds.length && r.kinds.indexOf(t.kind) < 0) return false;
        if (r.codes) {
            var want = String(r.codes).split(/[\s,]+/).filter(Boolean);
            if (want.length && !want.some(function (c) { return t.codes.indexOf(c) >= 0; })) return false;
        }
        if (r.q) {
            var hay = [t.n, t.core, t.todo, t.issue, t.p].join(' \u0001 ');
            var toks = window._searchTokens ? window._searchTokens(r.q) : [String(r.q).toLowerCase()];
            if (toks.length && !(window._searchMatchAll ? window._searchMatchAll(hay, toks) : hay.toLowerCase().indexOf(toks[0]) >= 0)) return false;
        }
        return true;
    }
    // 🔑 [2026-12-03 사용자 결정] 자동 담기 키워드 — b.keys 중 **하나라도** 든 업무가 저절로 들어온다(더할수록 넓어진다).
    //    한 키워드 안에 띄어 쓴 낱말은 모두 있어야 한다. 찾는 곳: 업무 이름·핵심내용·To do·막힌 일(6자리 숫자는 자재 코드도).
    //    범위: 카드를 만든(담은) 업무의 프로젝트(b.keyProjects + 넣은 업무) + '프로젝트' 줄에서 고른 것(2026-12-15).
    function hasKeys(b) { return !!(b && (b.keys || []).length); }
    function keyScope(b) {
        var o = {};
        (b.keyProjects || []).forEach(function (p) { o[p] = 1; });
        (b.include || []).forEach(function (r) { o[r.p] = 1; });
        return o;
    }
    //    🎫 키워드가 **JIRA 번호**(카드의 JIRA 에 달린 것)면 번호를 정확히 맞춘다(GABJO-1 이 GABJO-14 에 안 걸리게) — 번호는 하나뿐이라 프로젝트도 안 가린다.
    function isJiraKeyword(b, k) { var K = String(k).trim().toUpperCase(); return (b.jira || []).some(function (j) { return String(j).toUpperCase() === K; }) && /^[A-Z][A-Z0-9]+-\d+$/.test(K); }
    function keyHits(t, b, scope) {
        if (!hasKeys(b)) return [];
        var inScope = !!(scope || keyScope(b))[t.p];
        var hay = [t.n, t.core, t.todo, t.issue].join('  ').toLowerCase();
        return b.keys.filter(function (k) {
            if (isJiraKeyword(b, k)) {
                var K = String(k).trim().toLowerCase();
                return (t.jira || []).some(function (j) { return String(j).toLowerCase() === K; }) || new RegExp('(^|[^a-z0-9])' + K + '(?![0-9])').test(hay);
            }
            if (!inScope) return false;
            var words = String(k).toLowerCase().split(/\s+/).filter(Boolean);
            return words.length > 0 && words.every(function (w) { return hay.indexOf(w) >= 0 || (/^\d{6}$/.test(w) && (t.codes || []).indexOf(w) >= 0); });
        });
    }
    /** 등록된 JIRA 프로젝트 코드(열린 프로젝트 + 훑어 둔 다른 프로젝트) — 키워드가 JIRA 번호인지 가를 때 */
    function knownJiraNumber(k) {
        var m = String(k || '').trim().toUpperCase().match(/^([A-Z][A-Z0-9]+)-\d+$/);
        if (!m) return '';
        var ps = [openProject()].concat(Object.keys(_pjJira || {}));
        return ps.some(function (p) { return p && projectJiraCodes(p).indexOf(m[1]) >= 0; }) ? m[0] : '';
    }
    function splitKeys(v) { return String(v || '').split(/[,，;]+/).map(function (x) { return x.replace(/\s+/g, ' ').trim(); }).filter(Boolean); }
    /** 검색어 → 새 카드의 키워드. 특수 검색(@·#·알림)과 날짜 낱말은 뺀다. */
    function keysFromSearch(label) {
        var v = String(label || '').trim();
        if (!v || v.charAt(0) === '@' || v.charAt(0) === '#') return [];
        return splitKeys(v).map(function (k) {
            return k.split(' ').filter(function (w) { return !(window._searchDateRange && window._searchDateRange(w)); }).join(' ');
        }).filter(function (k) { return k && !P.autoKey.skipRe.test(k); });
    }
    /** 이 업무와 **정확히** 이어진 업무(한 번만 건너간다). 결과: [{t, why:['thread'|'code:…'|'jira:…']}] */
    function linkedOf(seed) {
        var out = [];
        (_tasks || []).forEach(function (t) {
            if (t.id === seed.id) return;
            var why = [];
            var keyLink = seed.mkey && t.mkey && (t.mkey === seed.mkey || t.refs.indexOf(seed.mkey) >= 0 || seed.refs.indexOf(t.mkey) >= 0 ||
                          seed.refs.some(function (k) { return t.refs.indexOf(k) >= 0; }));
            var subjLink = seed.subj && t.subj && sameThreadSubj(seed.subj, t.subj) && !(_gen && (_gen[seed.subj] || _gen[t.subj]));   // 흔한 제목(여러 프로젝트·짧은 제목)은 제목만으로 안 잇는다
            if (keyLink || subjLink) why.push('thread');
            seed.codes.forEach(function (c) { if (t.codes.indexOf(c) >= 0) why.push('code:' + c); });
            seed.jira.forEach(function (k) { if (t.jira.indexOf(k) >= 0) why.push('jira:' + k); });
            if (why.length) out.push({ t: t, why: why });
        });
        return out.sort(function (a, b) { return (a.t.date || 0) - (b.t.date || 0); });
    }
    /** 카드의 업무 = 조건에 맞는 것 ∪ 넣은 것 − 뺀 것. [{t, why:[…]}] */
    function membersOf(b) {
        var map = {}, list = [];
        var add = function (t, why) {
            if ((b.exclude || []).some(function (r) { return sameRef(r, t); })) return;
            if (!map[t.id]) { map[t.id] = { t: t, why: [] }; list.push(map[t.id]); }
            if (map[t.id].why.indexOf(why) < 0) map[t.id].why.push(why);
        };
        var tasks = _tasks || [];
        if (!ruleEmpty(b.rule)) tasks.forEach(function (t) { if (matchRule(t, b.rule)) add(t, 'rule'); });
        if (hasKeys(b)) { var sc = keyScope(b); tasks.forEach(function (t) { keyHits(t, b, sc).forEach(function (k) { add(t, 'key:' + k); }); }); }
        (b.include || []).forEach(function (r) {
            var t = tasks.filter(function (x) { return sameRef(r, x); })[0];
            if (t) add(t, r.why || 'manual');
        });
        return list.sort(function (a, b2) { return (a.t.date || 0) - (b2.t.date || 0); });
    }
    window._wbInternals = { tasksFromCtx: tasksFromCtx, stageCodeOf: stageCodeOf, codesOf: codesOf, membersOf: membersOf, linkedOf: linkedOf, matchRule: matchRule, normSubj: normSubj, sameThreadSubj: sameThreadSubj };

    // ── 저장 — 내 파일 하나 ──────────────────────────────────────────────────────
    var _doc = null, _loadErr = '', _saveT = null, _saveState = '';
    function myKey() { return (window._dailyMyKey ? window._dailyMyKey() : '') || String(window._appUserKey || window._nasAccount || '').trim(); }
    function relOf(key) { return P.dir + '/' + key + '.json'; }
    /** 🙈 자동 생성이 꺼져 있으면, 저절로 생겨 사람이 손대지 않은 JIRA 카드는 목록에서 뺀다 — 지우지 않고 `jiraHidden` 에 둔다.
     *  손댄 것(의견·기한·상태·업무·키워드·JIRA 추가·AI 요약·이름)은 그대로 보인다. */
    function untouchedAuto(b) {
        var k = String((b.jira || [])[0] || '');
        return b.auto === 'jira' && !!k && !b.ask && !(b.notes || []).length && !b.due && !b.story && !(b.storyLog || []).length
            && !(b.include || []).length && !(b.exclude || []).length && (b.keys || []).length <= 1 && (b.jira || []).length <= 1
            && String(b.title || '').toUpperCase().indexOf(k.toUpperCase()) === 0
            && ((b.status === '진행' && (b.statusAt === b.createdAt || b.autoClosed === false)) || (b.status === '완료' && b.autoClosed));
    }
    function hideAuto(d) {
        if ((P.jiraAuto || {}).enabled || !d || !Array.isArray(d.bundles)) return d;
        var gone = d.bundles.filter(untouchedAuto);
        if (!gone.length) return d;
        var keys = {}; gone.forEach(function (b) { keys[String(b.jira[0]).toUpperCase()] = 1; });
        d.jiraHidden = (d.jiraHidden || []).filter(function (b) { return !keys[String((b.jira || [])[0] || '').toUpperCase()]; }).concat(gone);
        d.bundles = d.bundles.filter(function (b) { return gone.indexOf(b) < 0; });
        return d;
    }
    /** 🗑 [2026-12-15 사용자 "(이름 없음) 카드는 자동으로 지워줘"] 아무것도 안 적은 새 카드는 벗어날 때·열 때 지운다(내 것만) */
    function isBlank(b) {
        return !String(b.title || '').trim() && !b.ask && !(b.notes || []).length && !b.due && (!b.status || b.status === '진행') && !(Math.abs(Date.parse(b.statusAt) - Date.parse(b.createdAt)) >= 1000)   // 만들 때 두 시각이 1ms 다를 수 있다
            && !(b.keys || []).length && !(b.include || []).length && !(b.exclude || []).length && !(b.jira || []).length
            && !b.story && !(b.storyLog || []).length && ruleEmpty(b.rule);
    }
    function dropBlank(keep) {
        if (!_doc || _who) return;
        var gone = _doc.bundles.filter(function (b) { return b.id !== keep && isBlank(b); });
        if (!gone.length) return;
        _doc.bundles = _doc.bundles.filter(function (b) { return gone.indexOf(b) < 0; });
        if (gone.some(function (b) { return b.id === _sel; })) _sel = null;
        saveSoon();
    }
    /** 치던 이름·의견·키워드를 먼저 반영하고(change) 빈 카드를 가린다 */
    function leaveCard(keep) {
        var ae = document.activeElement;
        if (ae && /^wb-(title|ask|key)-in$/.test(ae.id || '')) ae.blur();
        dropBlank(keep);
    }
    async function load() {
        _loadErr = '';
        var k = myKey();
        if (!k && window.dailyEnsureIdentity) { try { await window.dailyEnsureIdentity(); } catch (e) { /* 아래에서 말한다 */ } k = myKey(); }
        if (!k) { _loadErr = T('NAS 계정으로 로그인해야 내 카드를 저장할 수 있습니다.', 'Log in with your NAS account to save cards.'); _doc = null; return; }
        try {
            var d = await window.nasAppFile.get(relOf(k), { json: true });
            _doc = (d && Array.isArray(d.bundles)) ? hideAuto(d) : { v: 1, key: k, bundles: [] };
            _doc.key = k; _idx = null; _gl = null;
        } catch (e) { _loadErr = T('내 카드를 읽지 못했습니다: ', 'Could not read cards: ') + e.message; _doc = null; }
    }
    function saveSoon() {
        if (!_doc) return;
        _idx = null; _gl = null; notifyTables();
        clearTimeout(_saveT);
        _saveState = 'dirty'; paintSave();
        _saveT = setTimeout(saveNow, 700);
    }
    async function saveNow() {
        if (!_doc || !_doc.key) return;
        _saveState = 'saving'; paintSave();
        try {
            _doc.savedAt = new Date().toISOString();
            await window.nasAppFile.put(relOf(_doc.key), _doc);
            _saveState = 'saved';
        } catch (e) {
            _saveState = 'err';
            toast('⚠️ ' + T('이슈 카드를 저장하지 못했습니다: ', 'Could not save cards: ') + e.message, 'error', 8000);
        }
        paintSave();
    }
    window._wbFlush = saveNow;

    // ── 화면 ──────────────────────────────────────────────────────────────────
    var _sel = null, _linkFor = null, _flowDaily = null, _flowP = null, _flowGen = 0;
    var _open = {}, _openFor = null, _allOpen = false;   // 펼친 주(월요일 날짜)·'undated' — 카드를 바꾸면 비운다
    var _pjJira = {};   // 프로젝트 → 등록된 JIRA 코드(훑을 때 받는다). 열린 프로젝트는 화면 값을 바로 읽는다
    var _jp = null, _jl = {};   // 이슈 고르기 창 { id: 카드, q } · 코드 → { at, busy, ok, issues, msg }
    var _who = '', _whoDoc = null, _whoErr = '', _people = null;   // 👀 팀원 카드 보기(읽기 전용) — _who = 그 사람 계정, '' = 나
    function shownDoc() { return _who ? _whoDoc : _doc; }
    function cur() { var d = shownDoc(); return (d && d.bundles || []).filter(function (b) { return b.id === _sel; })[0] || null; }
    function newId() { return 'b' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
    var pill = function (on, extra) { return (window._uiPillStyle ? window._uiPillStyle(!!on) : '') + (extra || ''); };
    var selSt = function (on) { return (window._uiSelectStyle ? window._uiSelectStyle(!!on) : '') + ' max-width:150px;'; };
    var inpSt = function () { return window._uiInputStyle ? window._uiInputStyle() : ''; };
    var btnSt = function (k) { return window._uiBtnStyle ? window._uiBtnStyle(k) : ''; };
    var SEP = '<span style="display:inline-block; width:1px; height:16px; background:var(--ui-cell-line, #cfd8e3); margin:0 4px;"></span>';
    function whyChip(w) {
        var m = { rule: ['🔎', T('조건', 'rule'), '#2c5f8a'], thread: ['🧵', T('같은 메일', 'thread'), '#7048e8'], manual: ['✋', T('직접', 'manual'), '#666'] };
        var k = w.split(':')[0];
        var a = m[k] || (k === 'key' ? ['🔑', w.slice(4), '#2c5f8a'] : k === 'code' ? ['🎯', w.slice(5), '#e8590c'] : k === 'jira' ? ['🎫', w.slice(5), '#1971c2'] : ['•', w, '#666']);
        return '<span style="' + (window._uiBadgeStyle ? window._uiBadgeStyle() : '') + ' color:' + a[2] + '; border:1px solid currentColor; background:#fff; margin-right:2px;" title="' + esc(T('들어온 까닭', 'why')) + '">' + a[0] + ' ' + esc(a[1]) + '</span>';
    }
    // 📧 [2026-12-02 사용자 요청 "이슈 카드에서 원문 메일 보기 기능이 있으면 좋겠음"] 메일에서 온 업무·일일보고 항목은 업무 이름 뒤 📧 로
    //    기존 원문 창(`showMailRawModal`, js/14c — 열기 전에 연 자리를 기억해 [← 돌아가기] 가 카드 창으로 돌아온다)을 그대로 연다.
    //    원문 객체는 그릴 때마다 번호표(_mrArr)로 맡긴다 — onclick 문자열에 객체/글을 싣지 않는다(따옴표·백슬래시 사고 방지).
    var _mrArr = [];
    function mailBtn(mr) {
        if (!mr || typeof mr !== 'object') return '';
        _mrArr.push(mr);
        return ' <span onclick="event.stopPropagation(); window._wbMailRaw(' + (_mrArr.length - 1) + ')" title="' + esc(T('메일 원문 보기 · 아웃룩으로 열기', 'View mail source · Open in Outlook')) + '" class="mail-chip">📧</span>';
    }
    window._wbMailRaw = function (i) { var mr = _mrArr[i]; if (mr && window.showMailRawModal) window.showMailRawModal(mr); };

    // 📐 [2026-12-01 6차 사용자 요청 "전반적으로 심플하게 · 카드 카드가 많아지면? · 표시 중복 삭제"]
    //    위쪽 줄 하나 = [▾ 카드 N] [＋] [이름 칸] [기한] [상태] [🗑] [🗺 보드]
    //    · 카드 카드를 늘어놓지 않는다 — 많아지면 줄이 넘쳤다. 고르기는 ▾ 목록 하나(찾기·팀원 카드 포함, js 쪽 `_wbListOpen`).
    //    · 이름은 이름 칸 하나 — 카드 제목과 이름 칸에 같은 글이 두 번 보였다. 마일스톤·상태·건수도 카드와 칸에 두 번 있었다.
    // 카드의 단계(ES·Proto·PP·MP) = 담긴 업무의 단계 중 가장 많은 것. 사람이 고르지 않는다(2026-12-03 사용자 결정 — 옛 파일의 b.stage 는 안 읽는다)
    function stageOfMembers(mem) { return topStage((mem || []).map(function (m) { return { stage: m.t.stageCode }; })); }
    function bundleMeta(b) {
        var mem = _tasks ? membersOf(b) : null, seen = b.seen || [];
        return { n: mem ? mem.length : null, stage: mem ? stageOfMembers(mem) : '', nNew: mem && seen.length ? mem.filter(function (m) { return seen.indexOf(m.t.id) < 0; }).length : 0 };
    }
    function whoName() { return _who ? ((_people || []).filter(function (p) { return p.key === _who; })[0] || { name: _who }).name : ''; }
    function listHtml() {
        var d = shownDoc(), bs = (d && d.bundles) || [], b = _board ? null : cur();
        var head;
        if (b && !_who) {
            head = '<input id="wb-title-in" value="' + esc(b.title || '') + '" placeholder="' + esc(T('카드 이름 — 예: 글래스 브라켓 금형 수정', 'Card name')) + '" onchange="window._wbField(\'title\', this.value)" style="' + inpSt() + ' flex:1 1 80px; min-width:70px; font-weight:bold; font-size:13px;">' +
                // [2026-12-04 사용자 "이 날짜는 기간 검색용?"] 이름이 없어 헷갈렸다 → '기한' 이름표
                '<label data-wb-due title="' + esc(T('이 카드의 마감일 — 보드에 D-n · 지남이 뜨고 진행 중 카드는 가까운 순. 담기는 업무에는 영향 없음', 'Due date of this card — shows D-n on the board')) + '" style="display:inline-flex; gap:3px; align-items:center; white-space:nowrap; font-size:11px; color:#888; margin:0;">' + esc(T('기한', 'Due')) +
                '<input type="date" value="' + esc(b.due || '') + '" onchange="window._wbField(\'due\', this.value)" style="' + inpSt() + ' width:112px; padding:0 4px;"></label>' +
                '<select onchange="window._wbField(\'status\', this.value)" title="' + esc(T('카드 상태 — 막힘·결정·요청은 보드의 맨 앞에 올라간다\n· 진행 중 = 할 일이 남아 있음\n· 막힘 = 무엇에 막혀 진행이 안 됨(의견 칸에 무엇에 막혔는지)\n· 결정·요청 = 팀장·고객 등의 결정이나 답이 필요함(저장값 \'대기\')\n· 해결 = 끝남 — 상황판·프로젝트 현황에서 빠진다\n· 상태를 바꾼 날부터 \'N일째\' 를 센다(같은 상태를 다시 골라도 안 바뀜)\n· 이 카드 상태는 간트 업무 상태와 따로다 — 담긴 업무의 상태는 안 바뀐다', 'Card status\n· In progress / Blocked / Decision needed / Resolved\n· Day N counts from the change\n· Separate from the Gantt task status')) + '" style="' + selSt(false) + ' font-weight:bold; color:' + (ST_COL[stOf(b)] || ST_COL['진행'])[1] + ';">' + ['진행', '막힘', '대기', '완료'].map(function (v) { return '<option value="' + v + '"' + (stOf(b) === v ? ' selected' : '') + '>' + esc(stName(v)) + '</option>'; }).join('') + '</select>' +
                '<button onclick="window._wbDelete()" title="' + esc(T('이 카드 지우기(업무는 그대로)', 'Delete card')) + '" style="' + btnSt('danger') + '">🗑️</button>';
        } else if (b) {
            head = '<b style="flex:1 1 160px; min-width:0; font-size:13px; color:#2c5f8a; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">' + esc(b.title || T('(이름 없음)', '(untitled)')) + '</b>' +
                '<span style="font-size:11px; color:#888; white-space:nowrap;">' + esc([bundleMeta(b).stage, b.due ? '~' + b.due.slice(5) : '', stName(stOf(b))].filter(Boolean).join(' · ')) + '</span>';
        } else head = _board ? '' : '<span style="flex:1 1 auto;"></span>';   // 보드에선 이 자리에 거르기 줄(paint 가 옮겨 온다)
        // [2026-12-04 사용자 "토글 버튼이어야 하는데 멀리 떨어져 있음"] 보드 ↔ 카드 는 늘 맨 왼쪽 한 단추
        var tgl = '<button id="wb-board-tgl" aria-pressed="' + !!_board + '" onclick="window._wbBoard()" title="' + esc(_board ? T('보던 카드로', 'Back to the card') : T('카드 보드 — 상태별로 한눈에 · 팀 전체 · 프로젝트로 거르기 · 엑셀', 'Card board — by status, whole team, Excel')) + '" style="' + pill(_board, ' white-space:nowrap;') + '">🗺 ' + esc(T('보드', 'Board')) + '</button>';
        return tgl + '<button id="wb-list-btn" onclick="window._wbListOpen()" title="' + esc(T('카드 고르기 — 찾기 · 팀원 카드 보기', 'Pick a card — search · team members')) + '" style="' + pill(false, ' white-space:nowrap;') + '">▾ ' +
                esc(_who ? '👀 ' + whoName() : T('카드', 'Cards')) + ' ' + bs.length + '</button>' +
            (_who ? '' : '<button onclick="window._wbNew()" title="' + esc(T('새 카드', 'New card')) + '" style="' + btnSt('accent') + '">＋</button>') +
            head +
            (_who ? '<span style="font-size:11px; color:#888; white-space:nowrap;">' + esc(T('읽기 전용', 'Read-only')) + '</span>' : '') +
            (_who && _whoErr ? '<span style="color:#b1432f; font-size:12px;">⚠️ ' + esc(_whoErr) + '</span>' : '');
    }
    /** ▾ 카드 목록 — 고르기 · 찾기(많을 때) · 팀원 카드 · 새 카드. 카드가 수십 개가 돼도 위쪽 줄은 한 줄 그대로다. */
    window._wbListOpen = function () {
        closePick();
        var btn = document.getElementById('wb-list-btn'); if (!btn) return;
        var bs = (shownDoc() && shownDoc().bundles) || [];
        var pop = document.createElement('div');
        pop.id = 'wb-pick-pop';
        pop.style.cssText = 'position:fixed; z-index:99990; background:#fff; border:1px solid #ced4da; border-radius:8px; padding:6px; box-shadow:0 4px 14px rgba(0,0,0,.15); width:320px; max-width:90vw; max-height:60vh; display:flex; flex-direction:column; font-size:12.5px;';
        var item = 'display:flex; gap:6px; align-items:center; padding:6px 10px; border-radius:6px; cursor:pointer;';
        var rows = bs.map(function (b) {
            var m = bundleMeta(b), on = !_board && b.id === _sel;
            var meta = [m.stage, stName(stOf(b)), m.n != null ? T(m.n + '건', m.n + ' tasks') : '', b.due ? '~' + b.due.slice(5) : ''].filter(Boolean).join(' · ');
            return '<div data-wb-sel="' + esc(b.id) + '" data-wb-title="' + esc(String(b.title || '').toLowerCase()) + '" style="' + item + (on ? ' background:var(--modal-hdr-bg, #e0f5f7);' : '') + '" onmouseover="if(!this.dataset.on)this.style.background=\'var(--ui-head-tint, #f3f0ff)\'" onmouseout="if(!this.dataset.on)this.style.background=\'\'"' + (on ? ' data-on="1"' : '') + '>' +
                '<div style="flex:1; min-width:0;"><div style="font-weight:bold; color:var(--ui-accent, #2c5f8a); overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">' + esc(b.title || T('(이름 없음)', '(untitled)')) + '</div>' +
                '<div style="font-size:11px; color:#888;">' + esc(meta) + (m.nNew ? ' · <span style="color:#e03131; font-weight:bold;">' + esc(T('새 ' + m.nNew, m.nNew + ' new')) + '</span>' : '') + '</div></div></div>';
        }).join('');
        pop.innerHTML = (whoSelHtml() ? '<div style="padding:2px 4px 6px;">' + whoSelHtml() + '</div>' : '') +
            (bs.length > 6 ? '<input id="wb-list-q" placeholder="' + esc(T('카드 찾기', 'Find a card')) + '" oninput="window._wbListFilter(this.value)" style="' + inpSt() + ' margin:0 4px 6px; width:calc(100% - 8px); box-sizing:border-box;">' : '') +
            '<div id="wb-list-items" style="overflow-y:auto; min-height:0;">' + (rows || '<div style="color:#999; padding:10px; text-align:center;">' + esc(T('아직 카드가 없습니다', 'No cards yet')) + '</div>') + '</div>' +
            (_who ? '' : '<div data-wb-sel="new" style="' + item + ' color:var(--ui-accent, #00707d); border-top:1px solid #eee; margin-top:4px;" onmouseover="this.style.background=\'var(--ui-head-tint, #f3f0ff)\'" onmouseout="this.style.background=\'\'">＋ ' + esc(T('새 카드', 'New card')) + '</div>');
        pop.onclick = function (e) {
            var el = e.target.closest('[data-wb-sel]'); if (!el) return;
            var v = el.getAttribute('data-wb-sel');
            closePick();
            if (v === 'new') window._wbNew(); else window._wbSelect(v);
        };
        document.body.appendChild(pop);
        var r = btn.getBoundingClientRect(), pr = pop.getBoundingClientRect();
        pop.style.left = Math.max(4, Math.min(r.left, window.innerWidth - pr.width - 8)) + 'px';
        pop.style.top = Math.max(4, Math.min(r.bottom + 4, window.innerHeight - pr.height - 8)) + 'px';
        var q = document.getElementById('wb-list-q'); if (q) q.focus();
        setTimeout(function () { document.addEventListener('mousedown', onPickOutside, true); }, 0);
    };
    window._wbListFilter = function (q) {
        q = String(q || '').trim().toLowerCase();
        [].forEach.call(document.querySelectorAll('#wb-list-items [data-wb-sel]'), function (el) { el.style.display = !q || el.getAttribute('data-wb-title').indexOf(q) >= 0 ? '' : 'none'; });
    };
    // 💬 [2026-12-04 사용자 요청 "쟁점 요청이라는 표현보다는 이슈 카드의 추가 의견 · 요약을 맨 위로 올리고 여기에 의견을 다는 기능"]
    //    의견은 b.notes=[{at,text}] 로 쌓는다. b.ask 는 **가장 최근 의견**을 그대로 담아 둔다(옛 한 줄 칸을 읽는 곳과 호환).
    //    옛 카드의 한 줄(b.ask)은 첫 의견으로 보인다.
    function notesOf(b) { return Array.isArray(b.notes) ? b.notes : (b.ask ? [{ at: b.updatedAt || b.createdAt || '', text: b.ask }] : []); }
    function noteDay(at) { var ts = Date.parse(at); return ts ? mmdd(ymdOf(ts)) : ''; }
    function setNotes(b, list) { b.notes = list; b.ask = list.length ? list[list.length - 1].text : ''; b.updatedAt = new Date().toISOString(); saveSoon(); paint(); }
    window._wbNoteAdd = function (v) {
        if (_who) return; var b = cur(); if (!b) return;
        v = String(v || '').trim(); if (!v) return;
        var inp = document.getElementById('wb-ask-in'); if (inp) inp.value = '';   // 다시 그릴 때 '치던 글' 로 되살아나지 않게
        setNotes(b, notesOf(b).concat([{ at: new Date().toISOString(), text: v }]));
        var again = document.getElementById('wb-ask-in'); if (again) again.focus({ preventScroll: true });
    };
    window._wbNoteDel = function (i) {
        if (_who) return; var b = cur(); if (!b) return;
        var list = notesOf(b).slice(); if (!list[i]) return;
        list.splice(i, 1); setNotes(b, list);
    };
    function notesHtml(b) {
        var list = notesOf(b);
        var rows = list.map(function (n, i) {
            return '<div data-wb-note style="display:flex; gap:6px; align-items:flex-start; padding:2px 0 2px 10px; font-size:12.5px; color:#333;">' +
                '<span style="flex:0 0 auto; color:#888; font-size:11px;">' + esc(noteDay(n.at)) + '</span>' +
                '<span data-wb-note-text style="flex:1 1 auto; min-width:0; white-space:pre-wrap;">' + esc(n.text) + '</span>' +
                (_who ? '' : '<span data-wb-note-del onclick="window._wbNoteDel(' + i + ')" title="' + esc(T('이 의견 지우기', 'Delete this note')) + '" style="flex:0 0 auto; cursor:pointer; color:#b1432f; padding:0 4px;">✕</span>') +
                '</div>';
        }).join('');
        return '<div id="wb-notes" style="margin-top:6px; padding-top:6px; border-top:1px dashed var(--ui-cell-line, #e3e6ea);">' +
            '<div style="font-size:12px; font-weight:bold; color:#c26a00;">💬 ' + esc(T('의견', 'Notes')) + '</div>' + rows +
            (_who ? (list.length ? '' : '<div style="font-size:11.5px; color:#888; padding-left:10px;">' + esc(T('남긴 의견이 없습니다', 'No notes')) + '</div>')
                  : '<input id="wb-ask-in" autocomplete="off" placeholder="' + esc(T('의견 남기기 — 적고 Enter (예: 공급사 회신 필요 · 팀장 결정 요청)', 'Add a note — type and press Enter')) + '" onchange="window._wbNoteAdd(this.value)" onkeydown="if(event.key===\'Enter\' &amp;&amp; !event.isComposing){event.preventDefault(); window._wbNoteAdd(this.value);}" style="' + inpSt() + ' width:100%; box-sizing:border-box; margin-top:3px;">') +
            '</div>';
    }
    /** 신호 — 업무에 막힌 일이 있는데 카드가 '진행 중' 이거나, 막힘·결정요청이 오래됐거나, 업무가 오래 안 움직였을 때만 한 줄로 알린다. */
    function signalHtml(b, mem) {
        if (stOf(b) === '완료') return '';
        var s = bundleSummary(b), chips = [];
        var chip = function (col, txt, tip) { return '<span title="' + esc(tip || '') + '" style="' + (window._uiBadgeStyle ? window._uiBadgeStyle() : '') + ' background:#fff; color:' + col + '; border:1px solid ' + col + ';">' + txt + '</span>'; };
        if (s.blocked) chips.push('<button data-wb-blkchip onclick="window._wbBlocked()" title="' + esc(T('업무 상세의 [문제점] 이 적힌 업무 — 누르면 그 위치로 차례대로 이동', 'Tasks with a problem noted — click to step through them')) + '" style="' +
            (window._uiBadgeStyle ? window._uiBadgeStyle() : '') + ' background:#fff; color:#c92a2a; border:1px solid #c92a2a; cursor:pointer; font-family:inherit;">' + esc(T('업무에 막힌 일 ' + s.blocked + '건', s.blocked + ' blocked task(s)')) + ' ▼</button>');
        if ((s.status === '막힘' || s.status === '대기') && s.statusDays != null && s.statusDays >= 1) chips.push(chip(s.status === '막힘' ? '#c92a2a' : '#8b5a00', esc(stName(s.status) + ' ' + T(s.statusDays + '일째', s.statusDays + 'd')), T('이 상태로 바뀐 지', 'In this state for')));
        if (s.staleDays != null && s.staleDays > P.card.staleDays) chips.push(chip('#e8590c', '⏳ ' + esc(T('업무가 ' + s.staleDays + '일째 안 움직임', 'Idle ' + s.staleDays + 'd')), T('이 카드 업무의 마지막 날짜 기준', 'Based on the latest task date')));
        if (!chips.length) return '';
        var fix = (!_who && s.blocked && s.status === '진행') ? '<button onclick="window._wbField(\'status\', \'막힘\')" title="' + esc(T('상태를 막힘으로 — 보드의 맨 앞 칸에 올라간다', 'Mark as blocked')) + '" style="' + btnSt() + ' height:20px;">' + esc(T('막힘으로 표시', 'Mark blocked')) + '</button>' : '';
        return '<div style="display:flex; gap:4px; align-items:center; flex-wrap:wrap; margin-bottom:6px;">' + chips.join('') + fix + '</div>';
    }
    // 📁 [2026-12-15 사용자 "프로젝트 고르기 칸"] 이 카드의 프로젝트 — 고른 것은 keyProjects(키워드가 찾는 곳·상황판의 프로젝트 묶음),
    //    담긴 업무의 프로젝트는 저절로(✕ 없음). 여러 개 가능, 목록은 내가 맡은 프로젝트 + 열린 프로젝트.
    function projectRowHtml(b) {
        var fixed = {};
        (b.include || []).forEach(function (r) { fixed[r.p] = 1; });
        var list = Object.keys(keyScope(b)).sort();
        var chips = list.map(function (p, i) {
            var c = chipColor('cust:' + p.split('_')[0]);
            var st = 'display:inline-flex; align-items:center; gap:4px; height:22px; padding:0 9px; border-radius:11px; font-size:11px; font-family:inherit; white-space:nowrap; background:' + c[0] + '; color:' + c[1] + '; border:1px solid ' + c[2] + ';';
            return fixed[p]
                ? '<span data-wb-pj="' + esc(p) + '" title="' + esc(T('이 프로젝트 업무가 담겨 있습니다', 'Tasks from this project are on the card')) + '" style="' + st + '">' + esc(p) + '</span>'
                : '<button type="button" data-wb-pj="' + esc(p) + '" onclick="window._wbProjDrop(' + i + ')" title="' + esc(T('눌러서 이 프로젝트 빼기', 'Click to unlink')) + '" style="' + st + ' cursor:pointer;">' + esc(p) + ' ✕</button>';
        }).join('');
        return '<div id="wb-projs" style="display:flex; gap:4px; align-items:center; flex-wrap:wrap; min-width:0;">' +
            '<span style="font-size:11px; color:#888; white-space:nowrap;">' + esc(T('프로젝트', 'Project')) + '</span>' + chips +
            '<button type="button" id="wb-pj-add" onclick="window._wbProjPick(event, this)" style="' + pill(false) + '">' + esc(T('＋ 고르기', '+ Choose')) + ' ▾</button>' +
            (!list.length && (b.keys || []).length ? '<span style="font-size:11px; color:#c92a2a;">' + esc(T('프로젝트를 골라야 키워드로 찾습니다', 'Choose a project for the keywords')) + '</span>' : '') +
            '</div>';
    }
    function projectChoices() {
        var o = {}, add = function (p) { if (p) o[p] = 1; };
        add(openProject());
        Object.keys(_pjJira || {}).forEach(add);
        (_tasks || []).forEach(function (t) { add(t.p); });
        return Object.keys(o).sort();
    }
    // 🔑 [2026-12-03 사용자 결정] 옛 '조건' 줄(찾을 말·프로젝트·구분·종류·기간)은 키워드 하나로 바꿨다.
    //    예전에 걸어 둔 조건은 판정을 그대로 두고, 눌러서 지울 수 있는 칩으로만 보인다.
    function ruleBarHtml(b) {
        var r = b.rule || {};
        var keys = (b.keys || []).map(function (k, i) {
            return '<button data-wb-key="' + esc(k) + '" onclick="window._wbKeyDrop(' + i + ')" title="' + esc(T('눌러서 이 키워드 빼기 — 직접 넣은 업무는 남는다', 'Click to remove')) + '" style="' + pill(true) + '">' + esc(k) + ' ✕</button>';
        }).join('');
        var legacy = [];
        var text = [r.q, String(r.codes || '').split(/[\s,]+/).filter(Boolean).join(' ')].filter(Boolean).join(' ');
        if (text) legacy.push(['q', T('찾을 말 ', 'Words ') + text]);
        if ((r.projects || []).length) legacy.push(['projects', T('프로젝트 ', 'Project ') + r.projects.join('·')]);
        if ((r.cats || []).length) legacy.push(['cats', T('구분 ', 'Role ') + r.cats.join('·')]);
        if ((r.kinds || []).length) legacy.push(['kinds', T('종류 ', 'Kind ') + r.kinds.join('·')]);
        if (r.from || r.to) legacy.push(['period', T('기간 ', 'Period ') + (r.from || '') + '~' + (r.to || '')]);
        if ((r.stages || []).length) legacy.push(['stages', T('단계 ', 'Stage ') + r.stages.join('·')]);
        var small = 'font-size:11px; color:#888; white-space:nowrap;';
        return '<div id="wb-keys" style="display:flex; gap:4px; align-items:center; flex-wrap:wrap; min-width:0;">' +
            '<span style="' + small + '" title="' + esc(T('키워드가 하나라도 든 업무가 저절로 들어온다(업무 이름·핵심내용·To do·막힌 일) — 아닌 것만 ✕', 'Tasks containing any keyword join by themselves')) + '">' + esc(T('자동 담기', 'Auto add')) + '</span>' +
            keys +
            '<input id="wb-key-in" placeholder="' + esc(T('＋ 키워드', '+ keyword')) + '" onchange="window._wbKeyAdd(this.value)" onkeydown="if(event.key===\'Enter\'){this.blur();}" title="' + esc(T('적고 Enter — 쉼표로 여러 개. 하나라도 맞으면 담긴다', 'Type and press Enter — any match joins')) + '" style="' + inpSt() + ' width:120px;">' +
            (legacy.length ? '<span style="' + small + ' margin-left:8px;">' + esc(T('예전 조건', 'Old rule')) + '</span>' + legacy.map(function (x) {
                return '<button data-wb-legacy="' + x[0] + '" onclick="window._wbRuleDrop(\'' + x[0] + '\')" title="' + esc(T('예전에 걸어 둔 조건 — 눌러서 지우기', 'Old condition — click to clear')) + '" style="' + pill(false) + '">' + esc(x[1]) + ' ✕</button>';
            }).join('') : '') +
            '</div>';
    }
    // ── 업무 줄의 현황·🔗·✕ — [2026-12-03 사용자 결정 "전개 요약 하나만"] 옛 '업무' 표·'흐름' 보기를 없애고 여기로 옮겼다 ──
    function liveStatus(t) {
        if (t.p !== openProject()) return t.status;
        var gdNow = (typeof globalData !== 'undefined' && globalData) ? globalData : (window.globalData || []);
        var ci = (typeof colIdx !== 'undefined' && colIdx) ? colIdx : (window.colIdx || {});
        var row = gdNow[t.idx];
        return (row && nameOfRow(row) === t.n && ci.status != null && ci.status !== -1) ? String(row[ci.status] || '') : t.status;
    }
    function evActions(m) {
        var i = (window._wbMem || []).indexOf(m);   // 🔗·✕ 는 이 배열의 자리로 집는다(업무 이름에 따옴표가 있을 수 있어 onclick 에 이름을 안 싣는다)
        var s = liveStatus(m.t);
        var chip = (s && window._ganttStatusChipHtml) ? window._ganttStatusChipHtml(s) : esc(s || '');
        // 📧 [2026-12-03 사용자 "원문 메일 보기 기능이 없네"] 업무 이름 뒤 작은 아이콘은 못 알아봤다 → 🔗·✕ 옆의 단추로. 원문이 없는 업무는 같은 폭의 빈자리.
        var mr = m.t.mailRaw && typeof m.t.mailRaw === 'object' ? m.t.mailRaw : null, mrNo = mr ? _mrArr.push(mr) - 1 : -1;
        var mail = '<button ' + (mr ? 'data-wb-mail onclick="event.stopPropagation(); window._wbMailRaw(' + mrNo + ')" title="' + esc(T('메일 원문 보기 · 아웃룩으로 열기', 'View mail source · Open in Outlook')) + '"' : 'disabled aria-hidden="true"') +
            ' class="mail-chip"' + (mr ? '' : ' style="visibility:hidden;"') + '>📧</button>';
        return '<span style="flex:0 0 auto; display:inline-flex; gap:3px; align-items:center; white-space:nowrap;">' + chip + mail +
            (_who ? '' : '<button data-wb-act="link" onclick="event.stopPropagation(); window._wbLinkAt(' + i + ')" title="' + esc(T('이어진 업무 — 같은 메일·코드·JIRA', 'Linked tasks')) + '" style="' + btnSt() + ' height:20px; padding:0 5px;">🔗</button>' +
                         '<button data-wb-act="drop" onclick="event.stopPropagation(); window._wbExcludeAt(' + i + ')" title="' + esc(T('이 카드에서 빼기(다시 안 들어온다)', 'Remove from card')) + '" style="' + btnSt('danger') + ' height:20px; padding:0 5px;">✕</button>') +
            '</span>';
    }
    function linkPanelHtml(b, mem) {
        if (!_linkFor) return '';
        var seed = (_tasks || []).filter(function (t) { return t.id === _linkFor; })[0];
        if (!seed) return '';
        var inIds = {}; mem.forEach(function (m) { inIds[m.t.id] = 1; });
        var ex = function (t) { return (b.exclude || []).some(function (r) { return sameRef(r, t); }); };
        var links = linkedOf(seed).filter(function (l) { return !inIds[l.t.id]; });
        var rows = links.map(function (l, i) {
            return '<div style="display:flex; gap:6px; align-items:flex-start; padding:4px 0; border-top:1px dashed #e3e6ea;">' +
                '<button onclick="window._wbAddLinked(' + i + ')" style="' + btnSt('accent') + ' height:20px; padding:0 6px; flex:0 0 auto;">＋</button>' +
                '<span style="flex:0 0 auto;">' + l.why.map(whyChip).join('') + '</span>' +
                '<span style="flex:0 0 auto; color:#888; font-size:11px;">' + esc(ymdOf(l.t.date).slice(2)) + '</span>' +
                '<span style="flex:1 1 auto; min-width:0;"><b style="color:#2c5f8a;">' + esc(l.t.n) + '</b>' + (ex(l.t) ? ' <span style="color:#b1432f; font-size:11px;">(' + esc(T('뺐던 업무', 'excluded')) + ')</span>' : '') +
                (l.t.core ? '<div style="color:#555; font-size:11.5px;">' + esc(l.t.core) + '</div>' : '') + '</span>' +
                '<span style="flex:0 0 auto; color:#888; font-size:11px;">' + esc(l.t.p) + '</span></div>';
        }).join('');
        window._wbLinkCand = links;
        return '<div style="margin:0 0 8px; padding:8px 10px; border:1px solid var(--ui-cell-line, #d0bfff); background:var(--ui-zebra, #f8f6ff); border-radius:6px;">' +
            '<div style="display:flex; gap:6px; align-items:center; flex-wrap:wrap;">' +
              '<b style="font-size:12px; color:var(--ui-accent, #5f3dc4);">🔗 ' + esc(T('이어진 업무 — ', 'Linked — ')) + esc(seed.n) + '</b>' +
              '<span style="font-size:11px; color:#888;">' + esc(T('같은 메일 스레드(같은/이어진 제목)·자재 코드·JIRA 번호만(글자 유사도 % 안 씀)', 'Exact thread / code / JIRA only')) + '</span>' +
              '<span style="flex:1;"></span>' +
              (links.length && links.length <= P.thread.autoMax ? '<button onclick="window._wbAddLinked(-1)" style="' + btnSt('accent') + '">' + esc(T('모두 묶기 ' + links.length + '건', 'Add all ' + links.length)) + '</button>' : '') +
              (links.length > P.thread.autoMax ? '<span title="' + esc(T('같은 스레드라도 업무가 서로 다를 수 있어, ' + P.thread.autoMax + '건이 넘으면 한꺼번에 묶지 않고 하나씩 고르게 합니다', 'Over ' + P.thread.autoMax + ' — pick one by one')) + '" style="font-size:11px; color:#e8590c;">' + esc(T(links.length + '건 — 많아서 하나씩 ＋ 로 고르세요', links.length + ' — add one by one')) + '</span>' : '') +
              '<button onclick="window._wbLink(null)" style="' + btnSt() + '">' + esc(T('닫기', 'Close')) + '</button>' +
            '</div>' +
            (rows || '<div style="color:#999; font-size:12px; padding:6px 0;">' + esc(T('더 이어진 업무가 없습니다.', 'No more linked tasks.')) + '</div>') +
            '</div>';
    }
    /** 흐름 사건(날짜순) — 업무(메일 핵심·To do) + 일일보고(한 일·할 일·막힌 일). 일일보고는 업무 이름+프로젝트가 같은 항목.
     *  ⚠️ 화면 전개 요약과 엑셀 '흐름' 시트가 **같이** 쓴다(두 벌로 두면 화면과 엑셀이 갈라진다). */
    function flowEvents(mem) {
        var ev = [];
        mem.forEach(function (m) { ev.push({ d: ymdOf(m.t.date || m.t.start), kind: 'task', m: m }); });
        var key = function (p, n) { return String(p || '').replace(/\.json$/i, '').trim() + '\u0001' + String(n || '').trim(); };
        var want = {}; mem.forEach(function (m) { want[key(m.t.p, m.t.n)] = m; });
        (_flowDaily || []).forEach(function (doc) {
            (doc.items || []).forEach(function (it) {
                if (!want[key(it.project, it.name)] && !(it.alsoProjects || []).some(function (p) { return want[key(p, it.name)]; })) return;
                ev.push({ d: doc.date, kind: 'daily', it: it });
            });
        });
        ev.sort(function (a, b2) { return a.d < b2.d ? -1 : a.d > b2.d ? 1 : (a.kind === 'task' ? -1 : 1); });
        return ev;
    }
    // ── 📈 전개 요약 (2026-12-01 사용자 요청 "업무가 시간 순서로 어떻게 전개되고 있는지 요약해서 볼 수 있는 기능") ──
    // 사건을 전부 늘어놓으면 몇 달짜리 카드는 길어서 "어떻게 흘러왔나"가 안 보인다 — 주마다 대표 줄만 보이고, 누르면 그 주가 펼쳐진다.
    // ① 결정론(AI 0회): 흐름 사건(flowEvents — 화면·엑셀 흐름 시트와 같은 줄기)을 **주(월~일)** 로 묶어
    //    주마다 몇 건 · 단계가 바뀌었나 · 대표 줄 몇 개(막힌 일 → 메일 핵심 → 한 일 순). 조용했던 주는 한 줄로 접는다.
    //    맨 위 '한눈에'(기간·건수·단계 흐름·주별 막대), 맨 아래 '지금'(마지막 움직임·최근 할 일·최근 막힌 일·기한).
    // ② AI 는 [🤖 AI 한 문단 요약] 을 **눌렀을 때만 1회** — 사건 번호(#E)를 단 문장만 남긴다(js/62 _psGround 와 같은 접지),
    //    결과는 카드에 보관(b.story) — 사건이 그대로면 다시 열어도 AI 0회, 바뀌면 "다시 만들 수 있다"고만 말한다.
    // ⚠️ 새 판정을 만들지 않는다 — 카드 업무는 membersOf, 사건은 flowEvents 그대로.
    function storyNorm(e, i) {
        if (e.kind === 'task') {
            var t = e.m.t;
            return { i: i, d: e.d, kind: 'task', m: e.m, title: t.n, p: t.p, text: t.core, todo: t.todo, issue: t.issue, stage: t.stageCode, label: t.kind, mailRaw: t.mailRaw };
        }
        var it = e.it;
        return { i: i, d: e.d, kind: 'daily', title: it.name, p: String(it.project || '').replace(/\.json$/i, ''), text: it.note || '', todo: it.next || '', issue: it.issue || '', stage: '', label: '', mailRaw: it.mailRaw };
    }
    function mondayOf(ymd) {
        var ts = tsOf(ymd); if (!ts) return '';
        var d = new Date(ts), w = (d.getDay() + 6) % 7;   // 월=0
        return ymdOf(new Date(d.getFullYear(), d.getMonth(), d.getDate() - w).getTime());
    }
    function addDays(ymd, n) { var d = new Date(tsOf(ymd)); return ymdOf(new Date(d.getFullYear(), d.getMonth(), d.getDate() + n).getTime()); }
    // 대표 줄 고르기: 막힌 일 > 메일 핵심 > 한 일, 할 일까지 적힌 것에 반 점 더 — 같으면 **이른 것**(그 주에 무엇이 시작됐나가 전개의 줄기다)
    function storyScore(x) { return (x.issue ? 3 : (x.kind === 'task' && x.text) ? 2 : x.text ? 1 : 0) + (x.todo ? 0.5 : 0); }
    function topStage(list) {
        var c = {}; list.forEach(function (x) { if (x.stage) c[x.stage] = (c[x.stage] || 0) + 1; });
        return Object.keys(c).sort(function (a, b) { return c[b] - c[a] || P.stages.indexOf(a) - P.stages.indexOf(b); })[0] || '';
    }
    function hashStr(s) { var h = 5381; for (var i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return (h >>> 0).toString(36); }
    /** 카드 하나의 전개 — 화면과 하네스가 같이 쓴다. */
    function storyOf(b, mem) {
        var S = P.story;
        var all = flowEvents(mem).map(storyNorm);
        var ev = all.filter(function (x) { return x.d; }), undated = all.length - ev.length;
        var r = { ev: ev, all: all, undated: undated, nTask: 0, nDaily: 0, projs: [], weeks: [], stagePath: [], now: null,
                  sig: all.length + '|' + hashStr(all.map(function (x) { return x.d + x.kind + x.title + x.text + x.todo + x.issue; }).join('\u0001')) };
        ev.forEach(function (x) { if (x.kind === 'task') r.nTask++; else r.nDaily++; if (x.p && r.projs.indexOf(x.p) < 0) r.projs.push(x.p); });
        if (!ev.length) return r;
        r.first = ev[0].d; r.last = ev[ev.length - 1].d;
        var byW = {}; ev.forEach(function (x) { var k = mondayOf(x.d); (byW[k] = byW[k] || []).push(x); });
        var prevStage = '';
        for (var wk = mondayOf(r.first), guard = 0; wk && wk <= r.last && guard < 520; wk = addDays(wk, 7), guard++) {
            var list = byW[wk] || [];
            var w = { key: wk, to: addDays(wk, 6), n: list.length, nTask: 0, nDaily: 0, blocked: 0, picks: [], more: 0, stage: '', shift: '' };
            list.forEach(function (x) { if (x.kind === 'task') w.nTask++; else w.nDaily++; if (x.issue) w.blocked++; });
            if (list.length) {
                w.stage = topStage(list);
                if (w.stage && w.stage !== prevStage) { w.shift = prevStage ? prevStage + ' → ' + w.stage : w.stage; r.stagePath.push(w.stage); prevStage = w.stage; }
                // 같은 업무가 한 주에 여러 번(메일 + 일일보고) — 이름당 가장 말이 많은 하나만 후보로
                var best = {};
                list.forEach(function (x) { var k = x.p + '\u0001' + x.title; if (!best[k] || storyScore(x) > storyScore(best[k])) best[k] = x; });
                var cands = Object.keys(best).map(function (k) { return best[k]; });
                cands.sort(function (a, b2) { return storyScore(b2) - storyScore(a) || (a.d < b2.d ? -1 : a.d > b2.d ? 1 : a.i - b2.i); });
                w.picks = cands.slice(0, S.perWeek).sort(function (a, b2) { return a.d < b2.d ? -1 : a.d > b2.d ? 1 : a.i - b2.i; });
                w.more = cands.length - w.picks.length;
            }
            r.weeks.push(w);
        }
        // 지금 — 마지막 움직임 기준 nowDays 안의 할 일·막힌 일(최근 것부터, 같은 글은 한 번)
        var since = addDays(r.last, -S.nowDays), seenTodo = {}, seenIss = {}, todo = [], blocked = [];
        for (var i = ev.length - 1; i >= 0 && ev[i].d >= since; i--) {
            var x = ev[i];
            if (x.todo && !seenTodo[x.todo] && todo.length < S.nowMax) { seenTodo[x.todo] = 1; todo.push(x); }
            if (x.issue && !seenIss[x.issue] && blocked.length < S.nowMax) { seenIss[x.issue] = 1; blocked.push(x); }
        }
        var today = todayYmd();
        r.now = { last: r.last, ago: daysBetween(r.last, today), todo: todo, blocked: blocked, stage: prevStage,
                  due: b.due || '', dLeft: b.due ? daysBetween(today, b.due) : null, status: b.status || '진행' };
        return r;
    }
    var cut = function (s, n) { s = String(s || '').replace(/\s+/g, ' ').trim(); n = n || P.story.lineMax; return s.length > n ? s.slice(0, n - 1) + '…' : s; };
    function mmdd(ymd) { return String(ymd || '').slice(5).replace('-', '/'); }
    /** 사건 한 줄. full = 펼친 주(내용 전부 + 근거·단계·구분), 아니면 대표 줄(한 줄 요약). 메일 업무엔 현황·🔗·✕. */
    function evLine(x, full, multiP) {
        var task = x.kind === 'task', t = task ? x.m.t : null;
        var meta = [];
        if (full && x.label) meta.push(x.label);
        if (full && task) { if (t.stageCode) meta.push(t.stageCode); if (t.cat) meta.push(t.cat); }
        if (!task) meta.push(_who ? T('일일 노트', 'Daily notes') : T('내 일일 노트', 'My daily note'));
        if (full && multiP) meta.push(x.p);
        var tip = [x.title, x.p].concat(task ? [t.stage, t.cat] : []).filter(Boolean).join(' · ');
        var sub = function (lab, v, col) { return v ? '<div style="color:' + col + '; margin-left:18px;">' + (lab ? '<span style="opacity:.75;">' + esc(lab) + '</span> ' : '') + esc(v) + '</div>' : ''; };
        var body = '';
        if (!full) {
            var one = x.issue ? '<span style="color:#b1432f;">🔴 ' + esc(cut(x.issue)) + '</span>' : esc(cut(x.text || x.todo));
            if (one) body = ' — ' + one;
        }
        var blk = task && _blkAt && _blkAt.id === String(t.id) && cur() && _blkAt.card === cur().id;
        return '<div data-wb-d="' + esc(x.d) + '" data-wb-ev="' + x.kind + '"' + (task ? ' data-wb-id="' + esc(t.id) + '"' : '') + (blk ? ' data-wb-blk' : '') +
            ' style="display:flex; gap:6px; align-items:flex-start; padding:' + (full ? '4px 0' : '2px 0') + '; font-size:12px; line-height:1.5;' +
            (blk ? ' animation:wb-blink .8s ease-in-out infinite alternate; border-left:4px solid #c92a2a; padding-left:4px;' : '') + '">' +
            '<div style="flex:1 1 auto; min-width:0;">' +
              // 메일 업무는 이름 뒤 📧(원문) 하나로 충분 — 앞에 편지 아이콘을 또 달면 같은 그림이 두 번 보인다. 일일보고만 📔
              '<span style="color:#888; font-size:11px;">' + esc(x.d ? mmdd(x.d) : '—') + '</span> ' + (task ? '' : '📔 ') +
              '<b data-wb-title title="' + esc(tip) + '" style="color:' + (task ? '#2c5f8a' : '#2f9e44') + ';">' + esc(full ? x.title : cut(x.title, 40)) + '</b>' +
              (meta.length ? ' <span style="color:#888; font-size:11px;">' + esc(meta.join(' · ')) + '</span>' : '') + (task ? '' : mailBtn(x.mailRaw)) +
              (!full && task && x.m.why.every(function (w) { return w.indexOf('key:') === 0; }) ? ' <span data-wb-bykey style="font-size:10.5px; color:var(--ui-accent, #2c5f8a); white-space:nowrap;" title="' + esc(T('키워드가 맞아 자동으로 들어온 업무', 'Joined by keyword')) + '">' + esc(T('키워드: ', 'keyword: ') + x.m.why.map(function (w) { return w.slice(4); }).join(', ')) + '</span>' : '') +
              (full && task ? ' ' + x.m.why.map(whyChip).join('') : '') + body +
              (full ? sub('', x.text, '#333') + sub(T('할 일', 'To do'), x.todo, '#1971c2') + sub(T('막힌 일', 'Blocked'), x.issue, '#b1432f') : '') +
            '</div>' + (task ? evActions(x.m) : '') + '</div>';
    }
    /** 요약 문장의 #E 번호가 가리키던 사건(날짜·이름) — 업무가 바뀌면 번호가 밀리므로 만들 때 적어 둔다 */
    function storyRefs(s, events) {
        var r = {};
        (s.lines || []).concat(s.now || []).forEach(function (l) {
            (String(l).match(/#E\d+/g) || []).forEach(function (m) { var n = +m.slice(2), x = events[n - 1]; if (x && x.d) r[n] = { d: x.d, t: x.title }; });
        });
        return r;
    }
    /** 보관된 요약의 근거. 적어 둔 것이 없는 옛 요약은 사건이 그대로일 때만 지금 목록에서(아니면 날짜 칩 없이 — 틀린 날짜를 달지 않는다) */
    function refsOfStory(s, st) { return s.refs || (s.sig === st.sig ? storyRefs(s, st.all) : {}); }
    /** ISO 시각 → 이 PC 시각 'YYYY-MM-DD HH:mm' */
    function atText(iso) {
        var d = new Date(iso || ''); if (isNaN(d.getTime())) return String(iso || '').slice(0, 10);
        var p = function (n) { return (n < 10 ? '0' : '') + n; };
        return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
    }
    /** 요약 본문(전개 문장 + 지금) — #E 는 날짜 칩으로 */
    function storyBodyHtml(s, refs) {
        var chipE = function (txt) {
            return esc(txt).replace(/#E(\d+)/g, function (m0, n) {
                var x = refs[+n];
                return x ? '<span onclick="window._wbStoryGo(\'' + esc(x.d) + '\')" title="' + esc(x.t) + '" style="cursor:pointer; color:var(--ui-accent, #00707d); font-size:10.5px; border-bottom:1px dotted currentColor;">' + esc(mmdd(x.d)) + '</span>' : '';
            });
        };
        return (s.lines || []).map(function (l) { return '<div style="font-size:12.5px; line-height:1.6; color:#333;">' + chipE(l) + '</div>'; }).join('') +
            ((s.now || []).length ? '<div style="font-size:12.5px; line-height:1.6; color:#1971c2; margin-top:4px;">▶ ' + (s.now || []).map(chipE).join(' ') + '</div>' : '');
    }
    var _logOpen = '';   // 지난 요약을 펼쳐 둔 카드 id
    window._wbStoryLog = function () { var b = cur(); if (!b) return; _logOpen = _logOpen === b.id ? '' : b.id; paint(); };
    // 🤖 [2026-12-15 사용자 요청 "AI 요약을 접고 펴는 기능 — 평상시는 접어줘"] 기본은 접힌 한 줄, 편 카드만 기억한다(카드를 바꾸면 다시 접힘)
    var _sumOpen = '';
    window._wbStoryFold = function () { var b = cur(); if (!b) return; _sumOpen = _sumOpen === b.id ? '' : b.id; paint(); };
    function storyAiHtml(b, st) {
        var s = b.story, busy = _storyBusy === b.id, on = _sumOpen === b.id;
        var foldB = '<button data-wb-sumfold aria-expanded="' + on + '" onclick="window._wbStoryFold()" title="' + esc(on ? T('AI 요약 접기', 'Collapse AI summary') : T('AI 요약 펴기 — 펴기만 해서는 AI 를 부르지 않습니다', 'Expand AI summary — no AI call')) +
            '" style="border:0; background:none; padding:0; cursor:pointer; font:inherit; font-size:12px; font-weight:700; color:var(--ui-accent, #00707d);">' + (on ? '▾' : '▸') + ' 🤖 ' + esc(T('AI 한 문단 요약', 'AI summary')) + '</button>';
        var foldNote = function (t, c) { return '<span style="font-size:11px; color:' + (c || '#888') + ';">' + esc(t) + '</span>'; };
        if (!on) return '<div style="display:flex; gap:6px; align-items:center; flex-wrap:wrap; margin:0 0 8px;">' + foldB +
            (busy ? foldNote('⏳ ' + T('만드는 중…', 'Working…'))
                : !s ? foldNote(T('아직 없음', 'none yet'))
                : foldNote(atText(s.at).slice(0, 10)) + (s.sig !== st.sig ? foldNote(T('그 뒤로 업무가 바뀜', 'tasks changed since'), '#e8590c') : '')) + '</div>';
        var btn = _who ? '' : '<button onclick="window._wbStoryAi()" ' + (busy ? 'disabled ' : '') + 'title="' + esc(T('사건 목록만 보고 한 문단으로 — AI 1회, 문장마다 근거 번호(#E)가 붙고 근거 없는 문장은 버린다', 'One paragraph from the events — 1 AI call, every sentence cites #E')) + '" style="' + btnSt() + '">' +
            (busy ? '⏳ ' + esc(T('만드는 중…', 'Working…')) : '🤖 ' + esc(s ? T('다시 만들기', 'Regenerate') : T('AI 한 문단 요약', 'AI summary'))) + '</button>';
        if (!s) return '<div style="display:flex; gap:6px; align-items:center; flex-wrap:wrap; margin:0 0 8px;">' + foldB + btn +
            '<span style="font-size:11px; color:#888;">' + esc(T('아래 요약·주별 목록은 AI 없이 만든 것입니다. 문장으로 읽고 싶으면 눌러 주세요(AI 1회).', 'The view below uses no AI. Press for a written paragraph (1 AI call).')) + '</span></div>';
        var stale = s.sig !== st.sig;
        var log = b.storyLog || [], logOn = _logOpen === b.id && log.length;
        var logBtn = log.length ? '<button data-wb-sumlog aria-expanded="' + !!logOn + '" onclick="window._wbStoryLog()" title="' + esc(T('다시 만들기 전의 요약들 — 그때의 상황을 날짜별로. AI 에 다시 넣지는 않습니다', 'Earlier summaries by date — never fed back to the AI')) + '" style="' + btnSt() + '">' +
            esc(T('지난 요약 ', 'History ')) + log.length + (logOn ? ' 🔼' : ' 🔽') + '</button>' : '';
        var logHtml = !logOn ? '' : '<div data-wb-oldsums style="margin-top:8px; max-height:260px; overflow-y:auto;">' + log.map(function (o) {
            return '<div data-wb-oldsum style="padding:6px 0 4px; border-top:1px dashed var(--ui-cell-line, #d8dde3);">' +
                '<div style="font-size:11px; color:#888;">' + esc(atText(o.at)) + (o.n ? ' · ' + esc(T('업무 ' + o.n + '건 기준', 'from ' + o.n + ' events')) : '') + '</div>' +
                storyBodyHtml(o, o.refs || {}) + '</div>';
        }).join('') + '</div>';
        return '<div style="margin:0 0 8px; padding:8px 10px; border:1px solid var(--ui-cell-line, #e3e6ea); border-radius:6px; background:#fafbfc;">' +
            '<div style="display:flex; gap:6px; align-items:center; flex-wrap:wrap; margin-bottom:4px;">' +
              foldB +
              '<span style="font-size:11px; color:#888;">' + esc(atText(s.at).slice(0, 10)) + (s.dropped ? ' · ' + esc(T('근거 없는 문장 ' + s.dropped + '개 버림', s.dropped + ' ungrounded dropped')) : '') + '</span>' +
              (stale ? '<span style="font-size:11px; color:#e8590c;">' + esc(T('그 뒤로 업무가 바뀌었습니다 — 다시 만들 수 있습니다', 'Tasks changed since — you can regenerate')) + '</span>' : '') +
              '<span style="flex:1;"></span>' + logBtn + btn +
            '</div>' +
            storyBodyHtml(s, refsOfStory(s, st)) + logHtml +
            '</div>';
    }
    var _storyEv = null, _storyBusy = '';
    function storyHtml(b, mem) {
        if (_openFor !== b.id) { _open = {}; _openFor = b.id; }
        window._wbMem = mem;
        _allOpen = false;
        var emptyBox = function (t) { return '<div style="color:#999; font-size:12.5px; padding:24px 10px; text-align:center;">' + esc(t) + '</div>'; };
        if (!mem.length) return emptyBox(ruleEmpty(b.rule) && !hasKeys(b) && !(b.include || []).length
            ? T('위 줄에 자동 담기 키워드를 넣거나, 업무 하나에서 🔗 이어진 업무로 모으세요.', 'Add a keyword above, or gather linked tasks with 🔗.')
            : T('맞는 업무가 없습니다.', 'No tasks match.'));
        var st = storyOf(b, mem);
        _storyEv = st.all;
        var multiP = st.projs.length > 1;
        // 날짜 없는 업무는 주에 못 넣는다 — 따로 모아 둬야 현황·🔗·✕ 가 닿는다
        var undated = st.all.filter(function (x) { return !x.d; });
        var uOpen = _open.undated != null ? _open.undated : !st.ev.length;
        var undatedHtml = !undated.length ? '' : '<div data-wb-undated style="padding:6px 0; border-top:1px solid var(--ui-cell-line, #eef0f3);">' +
            '<div onclick="window._wbWeek(\'undated\', ' + uOpen + ')" style="cursor:pointer; font-size:12px; color:var(--ui-accent, #00707d);">' + (uOpen ? '▾ ' : '▸ ') + esc(T('날짜 없는 업무·보고 ' + undated.length + '건', undated.length + ' undated')) + '</div>' +
            (uOpen ? undated.map(function (x) { return evLine(x, true, multiP); }).join('') : '') + '</div>';
        var keys = st.weeks.filter(function (w) { return w.n; }).map(function (w) { return w.key; });
        _allOpen = (keys.length > 0 || undated.length > 0) && keys.every(function (k) { return _open[k]; }) && (!undated.length || uOpen);
        if (!st.ev.length) return '<div style="overflow-wrap:anywhere;">' + emptyBox(T('날짜가 있는 업무·일일 노트가 없습니다.', 'No dated tasks.')) + undatedHtml + '</div>';
        var nW = st.weeks.length, maxN = 1; st.weeks.forEach(function (w) { if (w.n > maxN) maxN = w.n; });
        // 한눈에
        // [2026-12-04 사용자 "이건 뭘 표현하는거야 → 범례·날짜 달기"] 날짜 = 그 주 월요일. 첫 주·마지막 주 + 달이 바뀌는 주만(겹치지 않게 간격을 둔다)
        var minGap = Math.max(2, Math.ceil(36 / Math.min(24, 560 / nW))), marks = [0];
        for (var wi = 1; wi < nW; wi++) {
            if (st.weeks[wi].key.slice(0, 7) !== st.weeks[wi - 1].key.slice(0, 7) && wi - marks[marks.length - 1] >= minGap) marks.push(wi);
        }
        if (nW > 1 && marks[marks.length - 1] !== nW - 1) {
            if (marks.length > 1 && nW - 1 - marks[marks.length - 1] < minGap) marks.pop();
            if (nW - 1 - marks[marks.length - 1] >= minGap) marks.push(nW - 1);
        }
        var BAR_ON = 'var(--ui-accent, #00707d)', BAR_BLK = '#e8590c', BAR_OFF = 'var(--ui-cell-line, #e3e6ea)';
        var jumped = _barAt && _barAt.card === b.id ? _barAt.week : '';
        var bars = st.weeks.map(function (w, k) {
            var h = w.n ? Math.max(4, Math.round(26 * w.n / maxN)) : 1;
            return '<div data-wb-bar="' + esc(w.key) + '" title="' + esc(mmdd(w.key) + '~' + mmdd(w.to) + ' · ' + w.n + T('건', '') + (w.blocked ? T(' · 막힌 일 ', ' · blocked ') + w.blocked : '') + (w.n ? (jumped === w.key ? T(' — 다시 누르면 원래 위치로', ' — click again to go back') : T(' — 누르면 그 주로', ' — click to jump')) : '')) + '"' +
                (w.n ? ' onclick="window._wbBar(\'' + esc(w.key) + '\')"' : '') +
                ' style="flex:1 1 0; min-width:2px; max-width:22px; height:28px; position:relative;' + (w.n ? ' cursor:pointer;' : '') + (jumped === w.key ? ' background:#fff3bf; box-shadow:0 0 0 2px #f0a020; border-radius:2px;' : '') + '">' +
                '<i style="position:absolute; left:0; right:0; bottom:0; height:' + h + 'px; border-radius:2px 2px 0 0; background:' + (w.blocked ? BAR_BLK : w.n ? BAR_ON : BAR_OFF) + ';"></i>' +
                (marks.indexOf(k) >= 0 ? '<span data-wb-bardate style="position:absolute; left:0; bottom:-14px; font-size:10px; line-height:12px; color:#888; white-space:nowrap;">' + esc(mmdd(w.key)) + '</span>' : '') +
                '</div>';
        }).join('');
        var legendKey = function (color, h2, label) { return '<span style="display:inline-flex; align-items:center; gap:4px; white-space:nowrap;"><i style="display:inline-block; width:9px; height:' + h2 + 'px; border-radius:2px; background:' + color + ';"></i>' + esc(label) + '</span>'; };
        var legend = '<div data-wb-legend style="display:flex; gap:10px; flex-wrap:wrap; align-items:center; font-size:11px; color:#888; margin-top:6px;">' +
            '<span style="color:#555;">' + esc(T('주별 움직임', 'Weekly activity')) + '</span>' +
            legendKey(BAR_ON, 9, T('업무 있음', 'activity')) + legendKey(BAR_BLK, 9, T('막힌 일이 있던 주', 'had a blocker')) + legendKey(BAR_OFF, 2, T('조용한 주', 'quiet')) +
            '<span>' + esc(T('높이 = 건수(최다 ' + maxN + '건) · 날짜 = 그 주 월요일', 'height = count (max ' + maxN + ') · date = Monday')) + '</span>' +
            (jumped ? '<b data-wb-barhint style="color:#c26a00;">' + esc(T('노란 막대를 다시 누르면 원래 위치로', 'Click the yellow bar again to go back')) + '</b>' : '<span>' + esc(T('막대를 누르면 그 주로 이동', 'click a bar to jump')) + '</span>') +
            '</div>';
        var path = st.stagePath.length > 1 ? st.stagePath.join(' → ') : '';   // 업무 단계가 바뀐 적이 있을 때만(한 단계뿐이면 위 마일스톤과 겹쳐 헷갈린다)
        // 막대로 이동해 있는 동안은 그래프가 위에 붙어 있다(같은 막대를 다시 눌러 돌아올 수 있게)
        var head = '<div data-wb-head style="padding:8px 10px; border:1px solid var(--ui-cell-line, #e3e6ea); border-radius:6px; background:#fff;' + (jumped ? ' position:sticky; top:0; z-index:3; box-shadow:0 3px 8px rgba(0,0,0,.12);' : '') + '">' +
            '<div style="font-size:12.5px; color:#333; line-height:1.6;">' +
              '<b>' + esc(st.first) + '</b> ' + esc(T('시작', 'start')) + ' → <b>' + esc(st.last) + '</b> ' + esc(T('마지막', 'last')) +
              ' <span style="color:#888;">(' + esc(T((daysBetween(st.first, st.last) + 1) + '일 · ' + nW + '주', (daysBetween(st.first, st.last) + 1) + ' days · ' + nW + ' wks')) + ')</span>' +
            '</div>' +
            '<div style="font-size:11.5px; color:#555; line-height:1.6;">' +
              esc(T('메일 업무 ' + st.nTask + ' · 일일 노트 ' + st.nDaily + ' · 프로젝트 ' + st.projs.length, 'Mail tasks ' + st.nTask + ' · daily ' + st.nDaily + ' · projects ' + st.projs.length)) +
              (path ? ' · ' + esc(T('업무 단계 ', 'task stage ')) + '<b>' + esc(path) + '</b>' : '') +
              (st.undated ? ' · <span style="color:#888;">' + esc(T('날짜 없는 ' + st.undated + '건은 아래에', st.undated + ' undated below')) + '</span>' : '') +
            '</div>' +
            legend +
            '<div title="' + esc(T('주별 움직임(주황 = 막힌 일이 있던 주)', 'Activity per week (orange = blocked)')) + '" style="display:flex; align-items:flex-end; gap:2px; height:28px; margin-top:4px; margin-bottom:14px;">' + bars + '</div>' +
            '</div>';
        // 주별 줄기 — 조용한 주는 이어 붙여 한 줄
        var rows = [], quiet = null;
        var flushQuiet = function () {
            if (!quiet) return;
            rows.push('<div style="padding:3px 0 3px 90px; font-size:11px; color:#aaa;">· ' + esc(T(quiet.n + '주 조용함', quiet.n + ' quiet week(s)')) + ' (' + esc(mmdd(quiet.from) + '~' + mmdd(quiet.to)) + ')</div>');
            quiet = null;
        };
        st.weeks.forEach(function (w) {
            if (!w.n) { if (!quiet) quiet = { n: 0, from: w.key }; quiet.n++; quiet.to = w.to; return; }
            flushQuiet();
            var open = !!_open[w.key];
            var list = open ? st.ev.filter(function (x) { return mondayOf(x.d) === w.key; }) : w.picks;
            var hidden = w.n - w.picks.length;   // 같은 업무가 겹친 줄까지 — 펼치면 하나도 안 빠진다
            var tgl = 'window._wbWeek(\'' + esc(w.key) + '\', ' + open + ')';
            rows.push('<div data-wb-week="' + esc(w.key) + '" data-wb-open="' + (open ? 1 : 0) + '"' + (jumped === w.key ? ' data-wb-hit' : '') + ' style="display:flex; gap:8px; padding:6px 0; border-top:1px solid var(--ui-cell-line, #eef0f3);' +
                    (jumped === w.key ? ' animation:wb-blink .8s ease-in-out infinite alternate; border-left:4px solid #f0a020; padding-left:4px;' : '') + '">' +
                '<div onclick="' + tgl + '" title="' + esc(open ? T('접기', 'Collapse') : T('이 주의 업무를 내용까지 모두 보기', 'Show everything this week')) + '" style="flex:0 0 82px; white-space:nowrap; cursor:pointer;">' +
                  '<div style="font-weight:bold; font-size:12px; color:var(--ui-accent, #00707d);">' + (open ? '▾ ' : '▸ ') + esc(mmdd(w.key) + '~' + mmdd(w.to)) + '</div>' +
                  '<div style="font-size:10.5px; color:#888;">' + esc(T(w.n + '건', w.n + '')) + (w.blocked ? ' · <span style="color:#e8590c;">' + esc(T('막힘 ', 'blk ') + w.blocked) + '</span>' : '') + '</div>' +
                  (w.shift.indexOf('→') > 0 ? '<div style="margin-top:2px;"><span style="' + (window._uiBadgeStyle ? window._uiBadgeStyle() : '') + ' background:var(--ui-head-tint, #f3f0ff); color:var(--ui-accent, #5f3dc4); border:1px solid var(--ui-cell-line, #d0bfff);">' + esc(w.shift) + '</span></div>' : '') +
                '</div>' +
                '<div style="flex:1 1 auto; min-width:0;">' + list.map(function (x) { return evLine(x, open, multiP); }).join('') +
                  (!open && hidden > 0 ? '<div data-wb-more onclick="' + tgl + '" style="cursor:pointer; font-size:11px; color:var(--ui-accent, #00707d);">' + esc(T('+ ' + hidden + '건 더 보기', '+ ' + hidden + ' more')) + '</div>' : '') +
                '</div></div>');
        });
        flushQuiet();
        // 📐 끊김 없는 긴 글(파일 이름·코드·주소)도 줄을 바꾼다 — 600px 창(1366·1280)에서 옆 스크롤이 생기지 않게
        return '<div style="overflow-wrap:anywhere;">' + head + '<div style="margin-top:6px;">' + rows.join('') + undatedHtml + '</div></div>';
    }
    /** 🤖 한 문단 요약 — [2026-12-04 사용자 요청] 카드 화면의 맨 위(지금 상자 위). 찾는 중이거나 날짜 있는 업무가 없으면 없다 */
    function aiTopHtml(b, mem, tk) {
        if (tk.length || !mem.length) return '';
        var st = storyOf(b, mem);
        if (!st.ev.length) return '';
        _storyEv = st.all;
        return '<div data-wb-ai style="overflow-wrap:anywhere;">' + storyAiHtml(b, st) + '</div>';
    }
    /** 📌 지금(마지막 움직임·신호·최근 할 일·막힌 일) + 의견 */
    function nowBoxHtml(b, mem) {
        var st = mem.length ? storyOf(b, mem) : null, n = st && st.now;
        var lines = '';
        if (n) {
            lines = (n.todo.length ? '<div style="font-size:12px; margin-top:4px;"><span style="color:#1971c2; font-weight:bold;">' + esc(T('최근 할 일', 'Recent to-do')) + '</span>' +
                    n.todo.map(function (x) { return '<div style="padding-left:10px; color:#333;">· ' + esc(cut(x.todo)) + ' <span style="color:#888; font-size:11px;">' + esc(mmdd(x.d) + ' ' + cut(x.title, 30)) + '</span>' + mailBtn(x.mailRaw) + '</div>'; }).join('') + '</div>' : '') +
                (n.blocked.length ? '<div style="font-size:12px; margin-top:4px;"><span style="color:#b1432f; font-weight:bold;">' + esc(T('최근 막힌 일', 'Recently blocked')) + '</span> <span style="color:#888; font-size:11px;">' + esc(T('(풀렸는지는 업무·일일보고에서 확인)', '(check whether resolved)')) + '</span>' +
                    n.blocked.map(function (x) { return '<div style="padding-left:10px; color:#333;">· ' + esc(cut(x.issue)) + ' <span style="color:#888; font-size:11px;">' + esc(mmdd(x.d) + ' ' + cut(x.title, 30)) + '</span>' + mailBtn(x.mailRaw) + '</div>'; }).join('') + '</div>' : '') +
                (!n.todo.length && !n.blocked.length ? '<div style="font-size:11.5px; color:#888; margin-top:4px;">' + esc(T('최근 ' + P.story.nowDays + '일 사이 적힌 할 일·막힌 일이 없습니다.', 'No to-do or blocker in the last ' + P.story.nowDays + ' days.')) + '</div>' : '');
        }
        var sig = signalHtml(b, mem);
        return '<div id="wb-now" style="margin-bottom:8px; padding:8px 10px; border:1px solid var(--ui-cell-line, #e3e6ea); border-left:3px solid var(--ui-accent, #00707d); border-radius:6px; background:#fff; overflow-wrap:anywhere;">' +
            '<div style="font-size:12.5px; color:#333;"><b>' + esc(T('지금', 'Now')) + '</b>' +
              (n ? ' · ' + esc(T('마지막 움직임 ', 'last activity ') + mmdd(n.last)) +
                   ' <span style="color:' + (n.ago > P.story.staleDays ? '#e8590c' : '#888') + ';">(' + esc(n.ago <= 0 ? T('오늘', 'today') : T(n.ago + '일 전', n.ago + ' days ago')) + ')</span>' +
                   (n.due ? ' · ' + esc(T('기한 ', 'due ')) + esc(mmdd(n.due)) + (n.dLeft != null ? ' <span style="color:' + (n.dLeft < 0 && n.status !== '완료' ? '#e03131' : '#888') + ';">(' + esc(n.dLeft < 0 ? T(-n.dLeft + '일 지남', -n.dLeft + 'd over') : T(n.dLeft + '일 남음', n.dLeft + 'd left')) + ')</span>' : '') : '')
                 : '') +
            '</div>' +
            (sig ? '<div style="margin-top:4px;">' + sig + '</div>' : '') +
            lines + notesHtml(b) +
            '</div>';
    }
    /** 🔍 카드 화면에서 찾는 중 — 맞는 업무·일일보고만 날짜순으로 내용까지 */
    function foundHtml(mem, tk) {
        window._wbMem = mem;
        var all = flowEvents(mem).map(storyNorm), multi = {};
        all.forEach(function (x) { if (x.p) multi[x.p] = 1; });
        var hits = all.filter(function (x) { return matches(evHay(x), tk); });
        _findCount = hits.length + ' / ' + all.length;
        if (!hits.length) return '<div style="color:#999; font-size:12.5px; padding:24px 10px; text-align:center;">' + esc(T('이 카드에는 맞는 업무가 없습니다. 다른 카드에서 찾으려면 🗺 보드를 누르세요.', 'Nothing in this card — press Board to search all cards.')) + '</div>';
        return '<div style="overflow-wrap:anywhere;">' + hits.map(function (x) { return '<div style="border-top:1px solid var(--ui-cell-line, #eef0f3);">' + evLine(x, true, Object.keys(multi).length > 1) + '</div>'; }).join('') + '</div>';
    }
    /** 🤖 한 문단 — 사건 목록만 주고, #E 를 단 문장만 남긴다. 눌렀을 때만 1회. */
    function storyPrompt(b, st) {
        var S = P.story, list = st.all.map(function (x, k) { return { x: x, n: k + 1 }; }).filter(function (o) { return o.x.d; });
        if (list.length > S.aiMaxEvents) {   // 많으면 주별로 고른 줄 + 지금 줄만(그래도 넘으면 최근 것)
            var keep = {};
            st.weeks.forEach(function (w) { w.picks.forEach(function (x) { keep[x.i] = 1; }); });
            st.now.todo.concat(st.now.blocked).forEach(function (x) { keep[x.i] = 1; });
            list = list.filter(function (o) { return keep[o.x.i]; }).slice(-S.aiMaxEvents);
        }
        var lines = list.map(function (o) {
            var x = o.x, parts = [];
            if (x.text) parts.push(x.kind === 'task' ? '핵심: ' + x.text : '한 일: ' + x.text);
            if (x.todo) parts.push('할 일: ' + x.todo);
            if (x.issue) parts.push('막힌 일: ' + x.issue);
            return '#E' + o.n + ' ' + x.d + ' [' + (x.kind === 'task' ? '메일' : '일일보고') + (x.stage ? '·' + x.stage : '') + '] ' + x.p + ' · ' + x.title + (parts.length ? ' — ' + cut(parts.join(' / '), S.aiLineMax) : '');
        });
        return '아래는 이슈 카드 "' + (b.title || '') + '" 에 든 사건 목록이다(날짜순, 메일로 들어온 업무와 담당자의 일일보고).\n' +
            '이 일이 시간 순서로 어떻게 전개되어 왔는지 한국어로 짧게 요약하라.\n' +
            '규칙:\n- 목록에 없는 사실·날짜·이름·숫자를 지어내지 말 것.\n- 문장마다 근거 사건 번호를 #E번호 로 붙일 것(예: "금형 수정이 요청되었다 #E2 #E3").\n' +
            '- 전개는 3~6문장, 시간 순서대로. 지금 상태(남은 할 일·막힌 일)는 1~3문장.\n- 반드시 JSON 하나로만 답할 것: {"전개":["문장", ...], "지금":["문장", ...]}\n\n' +
            '사건 목록:\n' + lines.join('\n');
    }
    function storyGround(arr, max) {
        var kept = [], dropped = 0;
        (Array.isArray(arr) ? arr : []).forEach(function (s) {
            var refs = String(s || '').match(/#E(\d+)/g) || [];
            if (refs.some(function (r) { var k = +r.slice(2); return k >= 1 && k <= max && (_storyEv[k - 1] || {}).d; })) kept.push(String(s).trim()); else dropped++;
        });
        return { kept: kept, dropped: dropped };
    }
    window._wbStoryGround = function (arr, max) { return storyGround(arr, max); };   // 하네스가 같은 접지를 쓴다
    window._wbStoryInfo = function () { var b = cur(); return b ? storyOf(b, membersOf(b)) : null; };
    window._wbStoryAi = async function () {
        if (_who) return;
        var b = cur(); if (!b || _storyBusy) return;
        var st = storyOf(b, membersOf(b));
        if (!st.ev.length) { toast(T('요약할 사건이 없습니다.', 'Nothing to summarize.'), 'info'); return; }
        var key = window.getActiveAiKey ? window.getActiveAiKey() : null;
        if (!key) { alert(T('먼저 [🤖 AI 도구 → ⚙️ 설정 → AI 분석 설정]에서 AI API 키를 입력하고 저장해주세요.', 'Please set your AI API key first.')); return; }
        _storyEv = st.all; _storyBusy = b.id; paint();
        try {
            var res = await window.callAiBackend(key, storyPrompt(b, st), { feature: 'work-bundle-story' });
            if (!res || !res.ok) throw (res && res.error) || new Error(T('알 수 없는 오류', 'Unknown error'));
            var text = window._extractGanttQaAiText ? window._extractGanttQaAiText(res) : '';
            var m = String(text).replace(/```json|```/g, '').match(/\{[\s\S]*\}/);
            if (!m) throw new Error(T('AI 응답에서 JSON 을 찾지 못했습니다.', 'No JSON in the AI response.'));
            var j = JSON.parse(m[0]);
            var a = storyGround(j['전개'] || j.story, st.all.length), c = storyGround(j['지금'] || j.now, st.all.length);
            if (!a.kept.length && !c.kept.length) throw new Error(T('근거 번호(#E)를 단 문장이 하나도 없습니다 — 버렸습니다.', 'No sentence cited an event (#E).'));
            var prev = b.story;
            if (prev && ((prev.lines || []).length || (prev.now || []).length)) {
                prev.refs = refsOfStory(prev, st);   // 옛 요약은 지금이 마지막 기회 — 사건이 그대로면 근거 날짜를 적어 둔다
                b.storyLog = [prev].concat(b.storyLog || []).slice(0, P.story.keepMax);
            }
            b.story = { sig: st.sig, at: new Date().toISOString(), by: myKey(), lines: a.kept, now: c.kept, dropped: a.dropped + c.dropped, n: st.all.length };
            b.story.refs = storyRefs(b.story, st.all);
            b.updatedAt = b.story.at;
            saveSoon();
            toast('🤖 ' + T('전개 요약을 만들었습니다 — 카드에 보관(업무가 그대로면 다시 열어도 AI 0회)', 'Summary saved with the card') + (b.story.dropped ? T(' · 근거 없는 문장 ' + b.story.dropped + '개 버림', ' · ' + b.story.dropped + ' dropped') : ''), 'success');
        } catch (e) {
            toast('⚠️ ' + T('전개 요약 실패: ', 'Summary failed: ') + (e && e.message ? e.message : e), 'error', 8000);
            if (window._issueLog) { try { window._issueLog({ domain: 'ai', kind: 'wb_story_fail', rid: '', route: '', params: { msg: String(e && e.message || e).slice(0, 200) } }); } catch (e2) { /* 무시 */ } }
        } finally {
            _storyBusy = ''; if (isOpen()) paint();
        }
    };
    /** AI 문단의 날짜 칩 → 그 주를 펼치고 그 날(없으면 그 뒤 첫 날)로. */
    window._wbStoryGo = function (ymd) {
        var b = cur(); if (!b) return;
        if (_openFor !== b.id) { _open = {}; _openFor = b.id; }
        _open[mondayOf(ymd)] = true; paint();
        var body = document.getElementById('wb-body'); if (!body) return;
        var hs = [].slice.call(body.querySelectorAll('[data-wb-d]')).filter(function (x) { return x.getAttribute('data-wb-d'); });
        var h = hs.filter(function (x) { return x.getAttribute('data-wb-d') >= ymd; })[0] || hs[hs.length - 1];
        var stuck = _barAt && _barAt.card === b.id ? body.querySelector('[data-wb-head]') : null;
        if (h) { body.scrollTop += h.getBoundingClientRect().top - body.getBoundingClientRect().top - (stuck ? stuck.offsetHeight : 0) - 4; h.style.background = 'var(--modal-hdr-bg, #e0f5f7)'; setTimeout(function () { h.style.background = ''; }, 1500); }
    };
    window._wbWeek = function (key, isOpenNow) { _open[key] = !isOpenNow; paint(); };
    // 📊 [2026-12-04 사용자 "막대 클릭하면 해당 업무 상황 내용으로 이동해서 깜박임 하이라이트 유지, 다시 클릭하면 원래 위치로"]
    var _barAt = null;   // { card, week, top: 누르기 전 스크롤, open: 누르기 전 펼침 }
    var copyOf = function (o) { var c = {}; Object.keys(o).forEach(function (k) { c[k] = o[k]; }); return c; };
    window._wbBar = function (key) {
        var b = cur(), body = document.getElementById('wb-body'); if (!b || !body) return;
        if (_barAt && _barAt.card === b.id && _barAt.week === key) {   // 같은 막대 = 원래 자리로
            var back = _barAt; _barAt = null; _open = back.open; paint();
            var bb = document.getElementById('wb-body'); if (bb) bb.scrollTop = back.top;
            return;
        }
        if (_blkAt && _blkAt.card === b.id) { _barAt = { card: b.id, top: _blkAt.top, open: _blkAt.open }; _blkAt = null; }   // 막힌 일 이동 중이었으면 그 전 자리가 처음 자리
        if (!_barAt || _barAt.card !== b.id) _barAt = { card: b.id, top: body.scrollTop, open: copyOf(_open) };   // 다른 막대로 옮겨도 처음 자리를 기억
        _barAt.week = key;
        _openFor = b.id; _open = copyOf(_barAt.open); _open[key] = true;   // 그 주의 업무 내용까지 펼친다
        paint();
        var nb = document.getElementById('wb-body'); if (!nb) return;
        var row = nb.querySelector('[data-wb-week="' + key + '"]'), head = nb.querySelector('[data-wb-head]');
        if (row) nb.scrollTop += row.getBoundingClientRect().top - nb.getBoundingClientRect().top - (head ? head.offsetHeight : 0) - 4;
    };
    // 🔴 [2026-12-04 사용자 "업무에 막힌 일 칩을 누르면 막힌 일 위치로 순서대로 이동·깜박임, 원래 자리로"]
    //    날짜순(날짜 없는 것은 끝) → 마지막 다음에 누르면 누르기 전 자리·펼침으로.
    var _blkAt = null;   // { card, i, id(업무), top, open }
    function blockedTargets(b) {
        var all = flowEvents(membersOf(b)).map(storyNorm).filter(function (x) { return x.kind === 'task' && x.issue; });
        return all.filter(function (x) { return x.d; }).concat(all.filter(function (x) { return !x.d; }))
            .map(function (x) { return { id: String(x.m.t.id), week: x.d ? mondayOf(x.d) : 'undated' }; });
    }
    window._wbBlockedBack = function () {
        var back = _blkAt; if (!back) return;
        _blkAt = null; _open = back.open; paint();
        var body = document.getElementById('wb-body'); if (body) body.scrollTop = back.top;
    };
    window._wbBlocked = function (step) {
        var b = cur(), body = document.getElementById('wb-body'); if (!b || !body) return;
        var list = blockedTargets(b); if (!list.length) return;
        var at = _blkAt && _blkAt.card === b.id ? _blkAt : null;
        var i = at ? at.i + (step || 1) : 0;
        if (at && i >= list.length) { window._wbBlockedBack(); return; }
        if (i < 0) i = 0;
        if (!at) {   // 막대로 이동해 있던 중이면 그 전 자리가 '원래 자리'
            var prev = _barAt && _barAt.card === b.id ? _barAt : null;
            at = { card: b.id, top: prev ? prev.top : body.scrollTop, open: copyOf(prev ? prev.open : _open) };
            _barAt = null;
        }
        _blkAt = { card: at.card, top: at.top, open: at.open, i: i, id: list[i].id };
        _openFor = b.id; _open = copyOf(at.open); _open[list[i].week] = true;
        paint();
        var nb = document.getElementById('wb-body'); if (!nb) return;
        var row = nb.querySelector('[data-wb-blk]'), bar = nb.querySelector('[data-wb-blkbar]');
        if (row) nb.scrollTop += row.getBoundingClientRect().top - nb.getBoundingClientRect().top - (bar ? bar.offsetHeight : 0) - 6;
    };
    /** 이동 중에만 — 내용 위에 붙어 있는 줄(지금 몇 번째 · 이전 · 다음 · 원래 자리) */
    function blkBarHtml(b, tk) {
        if (!_blkAt || _blkAt.card !== b.id || tk.length) return '';
        var n = blockedTargets(b).length;
        if (!n) return '';
        var last = _blkAt.i >= n - 1;
        return '<div data-wb-blkbar style="position:sticky; top:0; z-index:4; display:flex; gap:4px; align-items:center; flex-wrap:wrap; padding:6px 8px; margin-bottom:6px; background:#fff; border:1px solid #c92a2a; border-radius:6px; box-shadow:0 3px 8px rgba(0,0,0,.12);">' +
            '<b data-wb-blkpos style="font-size:12px; color:#c92a2a; white-space:nowrap;">' + esc(T('막힌 일 ', 'Blocked ') + (_blkAt.i + 1) + ' / ' + n) + '</b>' +
            '<span style="flex:1;"></span>' +
            (_blkAt.i > 0 ? '<button data-wb-blkprev onclick="window._wbBlocked(-1)" style="' + btnSt() + '">▲ ' + esc(T('이전', 'Prev')) + '</button>' : '') +
            (!last ? '<button data-wb-blknext onclick="window._wbBlocked()" style="' + btnSt() + '">▼ ' + esc(T('다음', 'Next')) + '</button>' : '') +
            '<button data-wb-blkback onclick="window._wbBlockedBack()" style="' + btnSt(last ? 'accent' : '') + '">↩ ' + esc(T('원래 자리', 'Back')) + '</button>' +
            '</div>';
    }
    /** 🔽 전체 펼치기 / 🔼 접기 */
    window._wbOpenAll = function () {
        var b = cur(); if (!b) return;
        var st = storyOf(b, membersOf(b)), to = !_allOpen;
        _openFor = b.id; _open = {};
        st.weeks.forEach(function (w) { if (w.n) _open[w.key] = to; });
        _open.undated = to;
        paint();
    };
    function scanText() {
        if (_scan.busy) return '⏳ ' + T('내 프로젝트 업무를 모으는 중… ', 'Gathering tasks… ') + _scan.done + ' / ' + _scan.total;
        // 평소엔 아무것도 안 적는다(전체 업무 수 '업무 2969건에서' 는 일할 때 쓸모가 없었다) — 모으는 중·못 읽은 프로젝트만
        if (!_tasks) return '';
        return (_scan.errs && _scan.errs.length ? '⚠️ ' + T('못 읽은 프로젝트 ', 'unreadable ') + _scan.errs.length : '');
    }
    function detailHtml() {
        if (_loadErr && !_who) return '<div style="color:#b1432f; padding:20px;">⚠️ ' + esc(_loadErr) + '</div>';
        if (_board) return boardHtml();
        var b = cur();
        if (!b) return '<div style="color:#888; font-size:12.5px; padding:30px 10px; text-align:center; line-height:1.8;">' +
            esc(_who ? T('위 ▾ 에서 카드를 고르세요.', 'Pick a card from ▾ above.') : T('위 ▾ 에서 카드를 고르거나 ＋ 로 새 카드를 만드세요.', 'Pick a card from ▾ above or create one with ＋.')) + '<br>' +
            '<span style="font-size:11.5px;">' + esc(T('자동 담기 키워드를 넣으면 업무가 저절로 모이고, 아닌 것만 ✕ 로 빼면 됩니다.', 'Add keywords; matching tasks gather by themselves — remove the odd ones with ✕.')) + '</span></div>';
        var mem = membersOf(b);
        var nNew = (b.seen || []).length ? mem.filter(function (m) { return (b.seen || []).indexOf(m.t.id) < 0; }).length : 0;
        // [2026-12-04 사용자 요청] 자동 담기 키워드는 제목 바로 아래, 요약(지금·의견)은 내용의 맨 위
        // 📏 [2026-12-15 사용자 "공간 효율 1행"] JIRA · 자동 담기 · 프로젝트를 한 줄에 — 좁으면 묶음째 다음 줄로. JIRA 가 맨 앞: 이슈 창이 카드 창 오른쪽을 덮어도 번호를 다시 눌러 닫을 수 있게
        var form = '<div id="wb-form-row" style="display:flex; flex-wrap:wrap; gap:4px 16px; align-items:center; margin-bottom:6px;">' + jiraRowHtml(b, mem) + ruleBarHtml(b) + projectRowHtml(b) + '</div>';
        if (_who) form = '<fieldset disabled style="border:0; padding:0; margin:0; min-width:0;">' + form + '</fieldset>';
        var tk = qTokens();
        var story = tk.length ? foundHtml(mem, tk) : storyHtml(b, mem);   // 먼저 그려야 '모두 펼쳐졌나'(_allOpen)를 안다
        return '<div id="wb-meta" style="flex:0 0 auto; border-bottom:1px solid var(--ui-cell-line, #e3e6ea); margin-bottom:8px;">' + form + '</div>' +
            '<div id="wb-body" data-wb-card="' + esc(b.id) + '" style="flex:1 1 auto; min-height:0; overflow:auto;">' +
              blkBarHtml(b, tk) +
              aiTopHtml(b, mem, tk) +
              nowBoxHtml(b, mem) +
              '<div style="display:flex; gap:4px; align-items:center; flex-wrap:wrap; margin-bottom:6px;">' +
                '<span data-wb-count style="font-size:12px; font-weight:bold; color:#555; white-space:nowrap;">' + esc(T('업무 ' + mem.length, mem.length + ' tasks')) + '</span>' +
                (mem.length && !tk.length ? '<button id="wb-open-all" onclick="window._wbOpenAll()" style="' + pill(false) + '">' + (_allOpen ? '🔼 ' + esc(T('접기', 'Collapse')) : '🔽 ' + esc(T('전체 펼치기', 'Expand all'))) + '</button>' : '') +
                (nNew ? '<span style="color:#e03131; font-size:11px; font-weight:bold;">' + esc(T('새로 들어옴 ' + nNew, nNew + ' new')) + '</span>' : '') +
                '<span id="wb-scan" style="font-size:11px; color:#888; margin-left:6px;">' + esc(scanText()) + '</span>' +
                '<span style="flex:1;"></span>' +
                '<button onclick="window._wbExcel(\'one\')" title="' + esc(T('이 카드를 엑셀 리포트로', 'Excel report of this card')) + '" style="' + btnSt() + '">📊</button>' +
                '<button onclick="window._wbRescan()" title="' + esc(T('프로젝트 업무를 다시 모은다', 'Gather again')) + '" style="' + btnSt() + '">🔄</button>' +
              '</div>' +
              linkPanelHtml(b, mem) + story +
            '</div>';
    }
    // ── 🔍 헤더 검색 — 다른 페이지와 같은 위젯(js/22b `_hdrFindWidget`). 보드에서는 카드, 카드에서는 그 카드의 업무를 거른다 ──
    var _q = '', _findW = null, _findT = null, _findCount = '';
    function qTokens() { return (_q.trim() && window._searchTokens) ? window._searchTokens(_q) : []; }
    function matches(hay, tk) { return window._searchMatchAll ? window._searchMatchAll(hay, tk) : String(hay).toLowerCase().indexOf(_q.trim().toLowerCase()) >= 0; }
    function evHay(x) { return [x.title, x.text, x.todo, x.issue, x.p, x.d].join(' \n '); }
    function cardHay(s) {
        var b = s.b;
        return [b.title, notesOf(b).map(function (n) { return n.text; }).join(' '), (b.keys || []).join(' '),
                (b.jira || []).map(function (k) { return k + ' ' + ((_jira[k] || {}).summary || ''); }).join(' '), s.projs.join(' '), b.due || '', stName(s.status)]
            .concat(s.mem.map(function (m) { return [m.t.n, m.t.core, m.t.todo, m.t.issue, m.t.p, ymdOf(m.t.date || m.t.start)].join(' '); })).join(' \n ');
    }
    /** 보드에 보일 카드 — 찾는 중이면 상태 단추와 상관없이 맞는 카드 전부 */
    function visibleSums(sums) { var tk = qTokens(); return tk.length ? sums.filter(function (x) { return matches(cardHay(x), tk); }) : shownSums(sums); }
    function ensureFind() {
        var slot = document.getElementById('wb-find-slot');
        if (!slot || !window._hdrFindWidget) return;
        if (!_findW) {
            _findW = window._hdrFindWidget({ id: 'wb-search-bar', inputId: 'wb-search-input', countId: 'wb-search-count', dates: true,
                ko: '🔍 카드·업무 찾기 — 이름·의견·키워드·JIRA·업무 내용', en: '🔍 Find cards and tasks',
                titleKo: '이슈 카드 검색 — 보드에서는 카드, 카드에서는 그 카드의 업무', titleEn: 'Search cards (board) or this card\'s tasks' });
            _findW.el.style.margin = '0';
            var pop = _findW.el.querySelector('.hdr-find-pop');
            pop.style.zIndex = '2147483000';
            document.body.appendChild(pop);   // 창에 transform 이 걸려 있어 안에 두면 엉뚱한 곳에 뜬다(보관함 검색과 같다)
            _findW.el.addEventListener('mousedown', function (e) { e.stopPropagation(); });   // 헤더는 끌기 손잡이
            _findW.input.addEventListener('input', function () {
                clearTimeout(_findT);
                _findT = setTimeout(function () { _q = _findW.input.value; if (isOpen()) paint(); }, 200);
            });
            _findW.input.addEventListener('keydown', function (e) { if (e.key === 'Escape' && _findW.input.value) { _findW.input.value = ''; _q = ''; paint(); _findW.sync(); } });
        }
        if (_findW.el.parentNode !== slot) slot.appendChild(_findW.el);
    }
    function clearFind() {
        _q = ''; _findCount = ''; clearTimeout(_findT); _barAt = null; _blkAt = null;
        if (_findW) { _findW.input.value = ''; _findW.count.textContent = ''; _findW.sync(); _findW.close(); }
    }
    function paintScan() { var s = document.getElementById('wb-scan'); if (s) s.textContent = scanText(); }
    function paintSave() {
        var s = document.getElementById('wb-save');
        if (!s) return;
        s.textContent = _saveState === 'saving' ? T('저장 중…', 'Saving…') : _saveState === 'saved' ? T('저장됨', 'Saved') : _saveState === 'dirty' ? T('저장 대기', 'Pending') : _saveState === 'err' ? T('⚠️ 저장 실패', '⚠️ Save failed') : '';
    }
    function paint() {
        _mrArr = [];   // 📧 원문 번호표는 그릴 때마다 새로
        var l = document.getElementById('wb-list'), d = document.getElementById('wb-detail');
        if (l) l.innerHTML = listHtml();
        if (l) { var inCard = !_board && !!cur(); l.style.borderBottomWidth = inCard ? '0' : '1px'; l.style.paddingBottom = inCard ? '0' : '8px'; }
        _findCount = '';
        if (d) {
            // 펼치기·✕·이슈 담기로 다시 그려도 보던 자리를 지킨다(같은 카드일 때만)
            var body = document.getElementById('wb-body'), jl = document.getElementById('wb-jp-list'), q = document.getElementById('wb-jp-q');
            var top = (body && body.getAttribute('data-wb-card') === String(_sel)) ? body.scrollTop : 0, jtop = jl ? jl.scrollTop : 0;
            var typing = q && document.activeElement === q ? q.selectionStart : null;
            // 의견을 치던 중에 다시 그려도(업무 모으기·JIRA 읽기) 글과 커서를 지킨다
            var ni = document.getElementById('wb-ask-in'), draft = '', dpos = null;
            if (ni && body && body.getAttribute('data-wb-card') === String(_sel)) { draft = ni.value; if (document.activeElement === ni) dpos = ni.selectionStart; ni.value = ''; }
            d.innerHTML = detailHtml();
            var nn = document.getElementById('wb-ask-in');
            if (nn && (draft || dpos != null)) { nn.value = draft; if (dpos != null) { nn.focus({ preventScroll: true }); nn.setSelectionRange(dpos, dpos); } }
            var nb = document.getElementById('wb-body'), nj = document.getElementById('wb-jp-list'), nq = document.getElementById('wb-jp-q');
            if (nb && top) nb.scrollTop = top;
            if (nj && jtop) nj.scrollTop = jtop;
            if (nq && typing != null) { nq.focus(); nq.setSelectionRange(typing, typing); }
        }
        // [2026-12-04 사용자 요청 "위치 이동배치"] 보드의 거르기 줄은 맨 위 줄의 빈 자리로
        var bar = d && d.querySelector('#wb-board-bar');
        if (bar && l) l.appendChild(bar);
        if (_findW) _findW.count.textContent = qTokens().length ? _findCount : '';
        markSeen();
        if (!_board && cur() && !_flowDaily) ensureFlowDaily();
    }

    function markSeen() {
        var b = cur();
        if (_who || !b || !_tasks || _scan.busy) return;
        var ids = membersOf(b).map(function (m) { return m.t.id; });
        var seen = b.seen || [];
        if (ids.length === seen.length && ids.every(function (x) { return seen.indexOf(x) >= 0; })) return;
        b.seen = ids; saveSoon();
    }

    function render() {
        var wrap = document.getElementById('wb-modal');
        if (!wrap) {
            wrap = document.createElement('div');
            wrap.id = 'wb-modal';
            wrap.style.cssText = 'display:flex; position:fixed; inset:0; z-index:9380; pointer-events:none; background:none;';
            document.body.appendChild(wrap);
        }
        wrap.innerHTML =
'<style>@keyframes wb-blink { from { background:#ffe066; } to { background:#fffbe6; } }</style>' +
'<div id="wb-box" onclick="event.stopPropagation()" style="pointer-events:all; position:fixed; top:50%; left:50%; transform:translate(-50%,-50%); width:min(1100px,95vw); height:86vh; display:flex; flex-direction:column; background:#fff; border-radius:10px; box-shadow:0 8px 32px rgba(0,0,0,.22); overflow:hidden;">' +
  '<div id="wb-drag" style="flex-shrink:0; padding:13px 18px; font-weight:bold; font-size:14px; display:flex; justify-content:space-between; align-items:center; gap:8px; cursor:grab; user-select:none;">' +
    '<span>🎯 ' + esc(T('이슈 카드', 'Issue cards')) + ' <span id="wb-save" style="margin-left:8px; font-size:11px; font-weight:normal; opacity:.75;"></span></span>' +
    '<span style="display:inline-flex; gap:8px; align-items:center;"><span id="wb-find-slot" style="display:inline-flex;"></span>' +
    '<button onclick="window.wbClose()" style="background:var(--modal-icon-bg); border:1px solid var(--modal-icon-border); border-radius:6px; color:var(--modal-icon-text); width:28px; height:28px; cursor:pointer; font-size:16px; line-height:1;">✕</button></span>' +
  '</div>' +
  // 📐 [2026-12-01 사용자 요청] 카드 목록·버튼은 위쪽 줄(#wb-list), 아래는 통째로 내용 — 표가 창 폭을 다 쓴다
  '<div style="flex:1; min-height:0; display:flex; flex-direction:column; gap:8px; padding:8px 14px 10px;">' +
    '<div id="wb-list" style="flex:0 0 auto; max-height:96px; overflow-y:auto; display:flex; flex-wrap:wrap; gap:6px; align-items:center; padding-bottom:8px; border-bottom:1px solid var(--ui-cell-line, #e3e6ea);"></div>' +
    '<div id="wb-detail" style="flex:1 1 auto; min-height:0; min-width:0; display:flex; flex-direction:column;"></div>' +
  '</div>' +
'</div>';
        wrap.style.display = 'flex';
        ensureFind();
        paint(); paintSave();
        if (window._makeDraggable) window._makeDraggable('wb-box', 'wb-drag');
        if (window.bringModalToFront) window.bringModalToFront('wb-modal');
    }

    // ── 동작 ──────────────────────────────────────────────────────────────────
    // ↩ [2026-12-23 사용자 요청 "이슈 카드 창에도 돌아가기"] 연 자리 기억은 공용(js/83). 보드에서 고른 카드면 먼저 보드로 돌아가고,
    //    이미 떠 있던 창에 카드만 띄운 것(`was` — 상황판은 창을 저절로 연다)이면 닫지 않고 보드로 되돌린다.
    var _opener = null, _fromBoard = false;
    window._wbForgetOpener = function () { _opener = null; };
    window._wbBack = function () {
        var id = _sel, o = _opener;
        if (!_board && (_fromBoard || (o && o.was))) {
            var step = _fromBoard;
            _fromBoard = false;
            window._wbBoard();
            var c = document.querySelector('#wb-detail [data-wb-card="' + String(id).replace(/"/g, '') + '"]');
            if (c && window._nav) { c.scrollIntoView({ block: 'nearest' }); window._nav.flash(c); }
            if (step) return;
        } else window.wbClose();
        _opener = null;
        if (window._nav) window._nav.goBack(o);
    };
    window.wbOpen = async function () {
        _opener = window._nav ? window._nav.openerOf(_opener, ['wb-modal']) : null;
        _fromBoard = false;
        render();
        if (!_people) loadPeople();
        if (!_doc) await load();
        dropBlank(_board ? null : _sel);
        if (!_sel && !_board && _doc && _doc.bundles.length) _sel = _doc.bundles[0].id;
        paint();
        collectTasks(false);
    };
    window.wbClose = function () { _opener = null; _fromBoard = false; leaveCard(null); _sumOpen = ''; var m = document.getElementById('wb-modal'); if (m) m.style.display = 'none'; _board = true; _linkFor = null; clearFind(); if (_saveState === 'dirty') saveNow(); };
    function isOpen() { var m = document.getElementById('wb-modal'); return !!m && getComputedStyle(m).display !== 'none'; }
    window.wbToggle = function () { if (isOpen()) { window.wbClose(); return; } return window.wbOpen(); };
    window._wbSelect = function (id) { _fromBoard = _board || _fromBoard; leaveCard(id); _logOpen = ''; _sumOpen = ''; _barAt = null; _blkAt = null; _sel = id; _linkFor = null; _board = false; paint(); };
    window._wbNew = function () {
        if (_who) return;
        if (!_doc) { toast(_loadErr || T('내 카드 파일을 아직 못 읽었습니다.', 'Cards not loaded.'), 'warning'); return; }
        leaveCard(null);
        var b = { id: newId(), title: '', ask: '', due: '', status: '진행', statusAt: new Date().toISOString(), rule: {}, include: [], exclude: [], seen: [], jira: [], createdAt: new Date().toISOString() };
        // 📁 [2026-12-15 사용자 "기본은 선택된 프로젝트"] 보드에서 거르는 프로젝트, 없으면 열린 프로젝트. 다른 것을 처음 고르면 바뀐다(pjAuto)
        var dp = _boardProj || openProject();
        if (dp) { b.keyProjects = [dp]; b.pjAuto = dp; }
        _doc.bundles.unshift(b); _sel = b.id; _linkFor = null; _fromBoard = _board || _fromBoard; _board = false;
        saveSoon(); paint();
        var inp = document.getElementById('wb-title-in'); if (inp) inp.focus();
    };
    window._wbDelete = function () {
        if (_who) return; var b = cur(); if (!b) return;
        if (!confirm(T('이 카드를 지울까요? 묶여 있던 업무(간트·일일 노트)는 그대로 남습니다.', 'Delete this card? Tasks stay as they are.'))) return;
        _doc.bundles = _doc.bundles.filter(function (x) { return x.id !== b.id; });
        // 지운 JIRA 이슈 카드는 자동 생성이 되살리지 않는다(자동 카드이거나 번호를 키워드로 둔 카드)
        (b.auto === 'jira' ? (b.jira || []) : []).concat((b.keys || []).filter(function (k) { return /^[A-Z][A-Z0-9]{2,9}-\d{1,6}$/i.test(k); })).forEach(function (k) {
            var u = String(k).toUpperCase(), d = _doc.jiraDismissed = _doc.jiraDismissed || [];
            if (d.indexOf(u) < 0) d.push(u);
        });
        _sel = _doc.bundles[0] ? _doc.bundles[0].id : null; _board = true; saveSoon(); paint();
    };
    window._wbField = function (k, v) {
        if (_who) return; var b = cur(); if (!b) return;
        v = String(v || '').trim();
        if (k === 'status' && v === stOf(b) && b.statusAt) return;   // 같은 상태를 또 고르면 '며칠째' 가 다시 0 이 되지 않게
        b[k] = v; b.updatedAt = new Date().toISOString();
        if (k === 'status') b.statusAt = b.updatedAt;                // 이 상태로 바뀐 때 — 보드의 'N일째'
        saveSoon(); paint();
    };
    window._wbRuleSet = function (k, v) { if (_who) return; var b = cur(); if (!b) return; (b.rule = b.rule || {})[k] = v; b.updatedAt = new Date().toISOString(); saveSoon(); paint(); };
    window._wbKeyAdd = function (v) {
        if (_who) return; var b = cur(); if (!b) return;
        var add = splitKeys(v); if (!add.length) return;
        var nums = add.map(knownJiraNumber).filter(Boolean);
        var sc = keyScope(b);
        if (!Object.keys(sc).length && nums.length < add.length) {
            var op = openProject();
            if (!op) { toast('🎯 ' + T('어느 프로젝트에서 찾을지 정할 수 없습니다 — 프로젝트를 열거나 업무를 먼저 담아 주세요', 'Open a project or add a task first'), 'warning'); return; }
            sc[op] = 1;
        }
        b.keyProjects = Object.keys(sc);
        nums.forEach(function (n) { b.jira = b.jira || []; if (b.jira.indexOf(n) < 0) b.jira.push(n); });
        var keys = b.keys = b.keys || [];
        add.forEach(function (k) { if (!keys.some(function (x) { return x.toLowerCase() === k.toLowerCase(); })) keys.push(k); });
        b.updatedAt = new Date().toISOString(); saveSoon(); paint();
    };
    window._wbKeyDrop = function (i) {
        if (_who) return; var b = cur(); if (!b || !(b.keys || [])[i]) return;
        b.keys.splice(i, 1); b.updatedAt = new Date().toISOString(); saveSoon(); paint();
    };
    window._wbProjPick = function (ev, el) {
        if (_who || !window._pickDropdown) return; var b = cur(); if (!b) return;
        if (!_tasks && !_scan.busy) collectTasks(false);
        var on = keyScope(b), fixed = {}, open = openProject();
        (b.include || []).forEach(function (r) { fixed[r.p] = 1; });
        var items = projectChoices().map(function (p) {
            return { id: p, label: (on[p] ? '✓ ' : '　') + p, sub: fixed[p] ? T('업무가 담겨 있음', 'has tasks') : p === open ? T('열린 프로젝트', 'open') : '' };
        });
        if (_scan.busy) items.push({ id: '', label: T('　다른 프로젝트 읽는 중…', '　Reading other projects…') });
        if (!items.length) { toast('🎯 ' + T('고를 프로젝트가 없습니다 — 프로젝트를 먼저 열어 주세요', 'No project to choose'), 'info'); return; }
        window._pickDropdown(ev, el, items, null, function (p) {
            var x = cur(); if (!x || x.id !== b.id || !p) return;
            var has = (x.keyProjects || []).indexOf(p) >= 0;
            // 저절로 붙은 프로젝트만 있을 때 다른 것을 고르면 '바꾸기'(더하기가 아니라)
            if (!has && x.pjAuto && (x.keyProjects || []).join() === x.pjAuto && !(x.include || []).length) x.keyProjects = [];
            delete x.pjAuto;
            if ((x.include || []).some(function (r) { return r.p === p; })) return;   // 담긴 업무의 프로젝트는 빼지 않는다
            x.keyProjects = has ? x.keyProjects.filter(function (q) { return q !== p; }) : (x.keyProjects || []).concat([p]);
            x.updatedAt = new Date().toISOString(); saveSoon(); paint();
        });
    };
    window._wbProjDrop = function (i) {
        if (_who) return; var b = cur(); if (!b) return;
        var p = Object.keys(keyScope(b)).sort()[i];
        b.keyProjects = (b.keyProjects || []).filter(function (q) { return q !== p; }); delete b.pjAuto;
        b.updatedAt = new Date().toISOString(); saveSoon(); paint();
    };
    window._wbRuleDrop = function (k) {
        if (_who) return; var b = cur(); if (!b || !b.rule) return; var r = b.rule;
        if (k === 'q') { r.q = ''; r.codes = ''; } else if (k === 'period') { r.from = ''; r.to = ''; } else r[k] = [];
        b.updatedAt = new Date().toISOString(); saveSoon(); paint();
    };
    window._wbRescan = function () {   // 🔄 업무·일일보고·JIRA 목록을 다시
        dropFlowDaily(); _jl = {}; collectTasks(true); paint();
    };
    /** 하네스용 — 읽어 둔 것을 버려 다음 열기에서 파일부터 다시 읽게 한다(화면 동작과 무관). */
    window._wbReset = function () { _doc = null; _tasks = null; _tasksAt = 0; _sel = null; _linkFor = null; dropFlowDaily(); _open = {}; _openFor = null; _pjJira = {}; _jp = null; _jl = {}; _idx = null; _gl = null; _glTried = false; _bg = 0; _who = ''; _whoDoc = null; _people = null; _scope = 'mine'; _jira = {}; _board = true; _boardProj = ''; clearFind(); };
    function taskById(id) { return (_tasks || []).filter(function (t) { return t.id === id; })[0]; }
    window._wbExclude = function (id) {
        if (_who) return; var b = cur(), t = taskById(id); if (!b || !t) return;
        (b.exclude = b.exclude || []).push(refOf(t));
        b.include = (b.include || []).filter(function (r) { return !sameRef(r, t); });
        saveSoon(); paint();
    };
    window._wbLink = function (id) { _linkFor = id || null; paint(); };
    window._wbLinkAt = function (n) { var m = (window._wbMem || [])[n]; if (m) window._wbLink(m.t.id); };
    window._wbExcludeAt = function (n) { var m = (window._wbMem || [])[n]; if (m) window._wbExclude(m.t.id); };
    window._wbAddLinked = function (i) {
        if (_who) return; var b = cur(); if (!b) return;
        var list = window._wbLinkCand || [];
        if (i < 0 && list.length > P.thread.autoMax) return;   // 상한 넘으면 한꺼번에 안 묶는다(단추도 안 보이지만 직접 호출도 막는다)
        (i < 0 ? list : [list[i]]).forEach(function (l) {
            if (!l) return;
            b.exclude = (b.exclude || []).filter(function (r) { return !sameRef(r, l.t); });
            if (!(b.include || []).some(function (r) { return sameRef(r, l.t); })) (b.include = b.include || []).push(refOf(l.t, l.why[0].split(':')[0]));
        });
        if (i < 0) _linkFor = null;
        saveSoon(); paint();
    };
    /** 전개 요약·엑셀 흐름 — 내 일일보고(최근 P.flowMonths 달). 목록 1콜 + 그 달 내 파일만 읽는다. */
    async function loadFlowDaily() {
        var gen = _flowGen, acc = [];
        var k = _who || myKey(); if (!k || !window.dailyLoadMonth || !window.dailyLoad) { _flowDaily = acc; return; }
        var now = new Date(), got = {};   // 같은 날짜는 한 번만(달 목록이 겹쳐 와도 흐름에 두 번 안 보이게)
        for (var mi = 0; mi < P.flowMonths; mi++) {
            var d = new Date(now.getFullYear(), now.getMonth() - mi, 1);
            var ds = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-01';
            try {
                var by = await window.dailyLoadMonth(ds);
                var mine = Object.keys(by || {}).filter(function (x) { return x.toLowerCase() === k.toLowerCase(); })[0];
                var dates = mine ? Object.keys(by[mine]) : [];
                for (var j = 0; j < dates.length; j++) {
                    if (got[dates[j]]) continue; got[dates[j]] = 1;
                    try { var doc = await window.dailyLoad(dates[j], mine); if (doc) { if (!doc.date) doc.date = dates[j]; acc.push(doc); } } catch (e) { /* 한 날짜 실패는 건너뛴다 */ }
                }
            } catch (e) { /* 그 달 목록 실패 — 다른 달은 계속 */ }
        }
        if (gen === _flowGen) _flowDaily = acc;   // 그 사이 사람·카드 주인을 바꿨으면 버린다
    }
    function ensureFlowDaily() {
        if (!_flowP) _flowP = loadFlowDaily().then(function () {
            var ae = document.activeElement;   // 의견을 치는 중이면 다시 그리지 않는다(다음에 그릴 때 들어온다)
            if (isOpen() && _flowDaily && _flowDaily.length && !(ae && ae.id === 'wb-ask-in')) paint();
        });
        return _flowP;
    }
    function dropFlowDaily() { _flowGen++; _flowDaily = null; _flowP = null; }

    // ══ 2단계 — 다른 표(일일보고·프로젝트 리뷰)에서 카드 보이기·거르기·🎯 묶기 · JIRA · 팀원 카드 ══════════
    // ⚠️ 표마다 따로 만들지 않는다 — 표는 `wbCellHtml(프로젝트, 업무명)`·`wbFilterCol(…)` 두 개만 부른다.
    //    카드 판정은 위 membersOf 한 곳(조건 ∪ 넣은 것 − 뺀 것). 업무는 **프로젝트 + 업무 이름**으로 맞춘다(표의 행엔 _rowUid 가 없다).
    var _idx = null, _bg = 0, _notifyT = null;
    function pnKey(p, n) { return String(p || '').replace(/\.json$/i, '').trim() + '\u0001' + String(n || '').trim(); }
    function buildIdx() {
        _idx = {};
        if (!_doc || !_tasks) return _idx;
        (_doc.bundles || []).forEach(function (b) {
            membersOf(b).forEach(function (m) { var k = pnKey(m.t.p, m.t.n); (_idx[k] = _idx[k] || []).push(b); });
        });
        return _idx;
    }
    /** 표가 처음 그려질 때 한 번 — 내 카드 파일을 읽고, 카드가 하나라도 있을 때만 업무를 모은다(카드가 없으면 훑지 않는다). */
    async function ensureBg() {
        if (_bg) return;
        _bg = 1;
        try {
            if (!_doc) await load();
            if (_doc && (_doc.bundles || []).length && !_tasks) await collectTasks(false);
        } catch (e) { /* 표는 카드 없이도 그려진다 */ }
        _bg = 2; _idx = null; notifyTables();
    }
    /** 내 카드가 바뀌면(넣기·빼기·조건·업무 다시 모음) 열려 있는 표를 다시 그린다. 짧게 모아 한 번. */
    function notifyTables() {
        clearTimeout(_notifyT);
        _notifyT = setTimeout(function () {
            if (typeof window._dailyRepaint === 'function') { try { window._dailyRepaint(); } catch (e) { /* 다른 표는 계속 */ } }
            try { repaintGantt(); } catch (e) { /* 간트는 다음에 */ }
            var ps = document.getElementById('tab-psummary');
            if (ps && ps.classList.contains('active') && window._renderAiProjectSummaryBody) { try { (window._psRepaintSoon || window._renderAiProjectSummaryBody)(); } catch (e) { /* 무시 */ } }
        }, 120);
    }
    /** 이 업무가 든 내 카드들. 아직 못 읽었으면 [] 를 주고 뒤에서 읽는다(다 읽으면 표를 다시 그린다). */
    window.wbTagsOf = function (p, n) {
        if (_bg !== 2) { ensureBg(); if (!_doc || !_tasks) return localTagsOf(p, n); }   // 아직 전체를 못 모았어도 열린 프로젝트 줄은 바로 안다(ganttMap)
        if (!_idx) buildIdx();
        return (_idx && _idx[pnKey(p, n)]) || [];
    };
    // ── 📊 간트차트에서도 (2026-12-02 사용자 요청 "gantt chart 에서도 이슈 카드이 가능해야함") ──────────────
    // 간트 업무명 칸의 **리프 행**(자식 없는 행 = 카드의 업무와 같은 단위)에 다른 표와 같은 카드 이름표·`카드 ▾` 를 단다.
    // ⚠️ 간트는 프로젝트를 열자마자 그려진다 — 다른 프로젝트까지 훑는 업무 모으기(collectTasks)를 **부르지 않는다**
    //    (시작 때 PC 가 멈추던 일). 열린 프로젝트의 줄만으로 카드 소속을 계산한다(ganttMap): 조건 판정은 membersOf 와
    //    같은 matchRule·include·exclude. 전체 업무를 이미 모았으면(_bg===2) 다른 표와 같은 색인이 우선.
    // ⚠️ 간트 줄은 renderTable 마다 바뀔 수 있다 → 지도는 renderTable 시작에서 버린다(wbGanttReset), 카드가 바뀌면(saveSoon) 같이 버린다.
    var _gl = null, _glTried = false;
    function ganttMap() {
        if (_gl) return _gl;
        _gl = {};
        var bs = (_doc && _doc.bundles) || [];
        if (!bs.length) return _gl;
        var pj = openProject(), need = bs.some(function (b) { return !ruleEmpty(b.rule) || hasKeys(b); });
        var tasks = need ? tasksFromCtx({ rows: window.globalData || [], ci: window.colIdx || {}, project: pj }) : [];
        var add = function (b, p, n) { var k = pnKey(p, n); (_gl[k] = _gl[k] || []); if (_gl[k].indexOf(b) < 0) _gl[k].push(b); };
        bs.forEach(function (b) {
            var ex = function (t) { return (b.exclude || []).some(function (r) { return sameRef(r, t); }); };
            if (!ruleEmpty(b.rule)) tasks.forEach(function (t) { if (matchRule(t, b.rule) && !ex(t)) add(b, t.p, t.n); });
            if (hasKeys(b)) { var sc = keyScope(b); tasks.forEach(function (t) { if (keyHits(t, b, sc).length && !ex(t)) add(b, t.p, t.n); }); }
            (b.include || []).forEach(function (r) { if (r.p === pj && !ex({ p: r.p, u: r.u || '', n: r.n })) add(b, r.p, r.n); });
        });
        return _gl;
    }
    function localTagsOf(p, n) {
        if (!_doc) return [];
        if (String(p || '').replace(/\.json$/i, '').trim() !== openProject()) return [];
        return ganttMap()[pnKey(p, n)] || [];
    }
    window.wbGanttReset = function () { _gl = null; };
    function ganttTags(p, n) { return (_bg === 2 && _tasks) ? window.wbTagsOf(p, n) : localTagsOf(p, n); }
    // 간트를 다시 그리는 건 **보이는 카드 표시가 실제로 달라질 때만**(다른 표를 열 때마다 notifyTables 가 불려도 간트 편집을 건드리지 않게)
    var _glSig = null;
    function ganttSig() { var m = ganttMap(); return Object.keys(m).sort().map(function (k) { return k + ':' + m[k].map(function (b) { return b.id + '=' + (b.title || ''); }).join(','); }).join('|'); }
    function repaintGantt(force) {
        var tab = document.getElementById('tab-gantt');
        if (!tab || !tab.classList.contains('active') || !(window.globalData || []).length || _glSig === null && !force) return;
        _gl = null;
        if (!force && ganttSig() === _glSig) return;
        if (typeof renderTable === 'function') { renderTable(window.globalData); if (typeof applyFilters === 'function') applyFilters(); }
    }
    /** 간트 업무명 칸 꼬리 — 리프 행만. 카드 파일을 아직 안 읽었으면 한 번 읽고(전체 훑기 없이) 간트만 다시 그린다. */
    window.wbGanttCell = function (name) {
        var pj = openProject();
        if (!pj || !name) return '';
        if (!_doc && !_glTried) {
            _glTried = true;
            load().then(function () { _gl = null; if (_doc) repaintGantt(true); }).catch(function () { /* 간트는 카드 없이도 그려진다 */ });
        }
        if (!_doc) return '';
        if (_glSig === null || !_gl) _glSig = ganttSig();   // 이번 그리기에서 보여 준 카드 표시(다음에 달라졌는지 비교)
        return cellHtml(pj, name, ganttTags(pj, name));
    };
    /** 간트 검색용 — 그 행이 든 카드 이름들(글). 카드 이름으로 검색하면 그 카드의 행이 걸린다. */
    window.wbRowText = function (row) {
        if (!_doc || !row) return '';
        var tags = ganttTags(openProject(), nameOfRow(row));
        return tags.map(function (b) { return b.title || ''; }).join(' ');
    };
    // 🎯 아이콘 단추 — 현황·삭제 칸(핀·현황·🗑) 옆에 같이 둔다(2026-12-02 사용자 요청 "첨부와 같이 배치하면 공간 활용도가 높을 것"). 이름표는 말풍선.
    window.wbBtnHtml = function (p, n) {
        if (!p || !n) return '';
        var tags = window.wbTagsOf(p, n), rid = regId(p, n);
        var names = tags.map(function (b) { return b.title || T('(이름 없음)', '(untitled)'); }).join(', ');
        return '<button class="wb-ops-btn' + (tags.length ? ' on' : '') + '" onclick="event.stopPropagation(); window.wbPick(event, ' + rid + ')" title="' + esc(tags.length ? T('이슈 카드: ', 'Issue card: ') + names + T(' — 눌러서 넣기·빼기·열기', ' — click to add / remove / open') : T('이슈 카드에 넣기', 'Add to an issue card')) + '" style="' +
            (window._uiBtnStyle ? window._uiBtnStyle() : '') + ' height:20px; padding:0 5px; line-height:18px;"><i class="ti ti-target" aria-hidden="true"></i>' + (tags.length > 1 ? '<span style="font-size:9.5px;">' + tags.length + '</span>' : '') + '</button>';
    };
    var _reg = {}, _regArr = [];
    function regId(p, n) {
        var k = pnKey(p, n);
        if (_reg[k] == null) { _reg[k] = _regArr.length; _regArr.push({ p: String(p || '').replace(/\.json$/i, '').trim(), n: String(n || '').trim() }); }
        return _reg[k];
    }
    /** 업무 칸 꼬리 — 든 카드 이름표(누르면 그 카드 열기) + 🎯 단추(카드에 넣기·빼기). onclick 엔 이름을 안 싣고 자리 번호만(따옴표 사고 방지). */
    function cellHtml(p, n, tags) {
        if (!p || !n) return '';
        // 📐 [2026-12-01 6차 사용자 요청 "카드 버튼이 메일 원본보기 버튼과 비슷하고 같은 위치"] — 업무 이름 바로 뒤의 작은 🎯 아이콘이
        //    📧(원문 보기) 옆에 붙어 둘이 구분되지 않았다. → 칸 **오른쪽 끝**(float)으로 떼고, 아이콘 대신 **글자 칩**:
        //    든 카드는 보라 이름표(누르면 그 카드 열기, 둘 이상이면 +N), 넣기·빼기는 `카드 ▾`(줄에 마우스를 올렸을 때만 — 평소엔 안 보인다).
        var rid = regId(p, n);
        var tag = tags.length
            ? '<span class="wb-tag" onclick="event.stopPropagation(); window.wbOpenBundle(\'' + tags[0].id + '\')" title="' + esc(T('이슈 카드: ', 'Issue card: ') + tags.map(function (b) { return b.title || T('(이름 없음)', '(untitled)'); }).join(', ') + T(' — 눌러서 열기', ' — click to open')) + '">' +
                esc(tags[0].title || T('(이름 없음)', '(untitled)')) + '</span>'
            : '';
        var pick = '<span class="wb-pick-btn' + (tags.length ? ' wb-has' : '') + '" onclick="event.stopPropagation(); window.wbPick(event, ' + rid + ')" title="' + esc(T('이슈 카드에 넣기·빼기', 'Add to / remove from an issue card')) + '">' + (tags.length ? '▾' : esc(T('카드', 'Card')) + ' ▾') + '</span>';
        return '<span class="wb-cell' + (tags.length ? '' : ' wb-empty') + '">' + tag.replace('class="wb-tag"', 'class="wb-tag wb-joined"') + pick + (tags.length > 1 ? '<span class="wb-tag-more">+' + (tags.length - 1) + '</span>' : '') + '</span>';
    }
    window.wbCellHtml = function (p, n) { return cellHtml(p, n, window.wbTagsOf(p, n)); };
    /** 표 엔진의 거르기 상자(칸 없이) — members(row) → [[프로젝트, 업무명], …](카드 대표 줄이면 안의 업무 전부). */
    window.wbFilterCol = function (members, labelId) {
        // bulk — 표 엔진(js/79)이 이 거르기 상자 옆에 `🎯 카드로 묶기` 단추를 단다: 지금 보이는 줄들의 업무(members)를 한 번에 카드로. labelId = 그 표의 찾기 칸 id(새 카드 이름 제안)
        return { id: 'wb', label: T('카드', 'Card'), minOpts: 1, bulk: { members: members, labelId: labelId || '' }, opt: function (r) {
            var out = [];
            (members(r) || []).forEach(function (pn) { window.wbTagsOf(pn[0], pn[1]).forEach(function (b) { var t = b.title || T('(이름 없음)', '(untitled)'); if (out.indexOf(t) < 0) out.push(t); }); });
            return out;
        } };
    };
    window.wbOpenBundle = function (id, who) {   // who = 팀원 계정(상황판에서 그 사람 것을 볼 때) — 읽기 전용
        closePick();
        var go = function () { _sel = id; _linkFor = null; _board = false; return window.wbOpen(); };
        if (who) return window._wbWho(who).then(go);
        _who = ''; return go();
    };

    // ── 🎯 고르기 창 — 내 카드마다 ✓ 넣기/빼기, 새 카드 ──
    function closePick() { var x = document.getElementById('wb-pick-pop'); if (x) x.remove(); document.removeEventListener('mousedown', onPickOutside, true); }
    window._wbClosePick = function () { closePick(); };
    function onPickOutside(e) { var x = document.getElementById('wb-pick-pop'); if (x && !x.contains(e.target)) closePick(); }
    window.wbPick = async function (ev, rid) {
        closePick();
        var pn = _regArr[rid]; if (!pn) return;
        var x0 = ev ? ev.clientX : 200, y0 = ev ? ev.clientY : 200;
        if (!_doc) await load();
        if (!_doc) { toast(_loadErr || T('내 카드 파일을 못 읽었습니다.', 'Cards not loaded.'), 'warning'); return; }
        if (!_tasks && !_scan.busy) collectTasks(false);
        var pop = document.createElement('div');
        pop.id = 'wb-pick-pop';
        pop.style.cssText = 'position:fixed; z-index:99990; background:#fff; border:1px solid #ced4da; border-radius:8px; padding:6px; box-shadow:0 4px 14px rgba(0,0,0,.15); min-width:220px; max-width:320px; max-height:60vh; overflow-y:auto; font-size:12.5px;';
        var tags = window.wbTagsOf(pn.p, pn.n);
        var item = 'display:flex; gap:6px; align-items:center; padding:7px 10px; border-radius:6px; cursor:pointer;';
        pop.innerHTML = '<div style="padding:4px 10px 6px; color:#888; font-size:11px; border-bottom:1px solid #eee; margin-bottom:4px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;" title="' + esc(pn.p + ' · ' + pn.n) + '">🎯 ' + esc(pn.n) + '</div>' +
            (_doc.bundles || []).map(function (b, i) {
                var on = tags.indexOf(b) >= 0;
                return '<div data-wb-i="' + i + '" style="' + item + '" onmouseover="this.style.background=\'var(--ui-head-tint, #f3f0ff)\'" onmouseout="this.style.background=\'\'">' +
                    '<span style="width:14px; color:var(--ui-accent, #5f3dc4); font-weight:bold;">' + (on ? '✓' : '') + '</span>' +
                    '<span style="flex:1; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">' + esc(b.title || T('(이름 없음)', '(untitled)')) + '</span>' +
                    (function (st) { return st ? '<span style="color:#888; font-size:11px;">' + esc(st) + '</span>' : ''; })(bundleMeta(b).stage) +
                    (on ? '<span data-wb-open="' + esc(b.id) + '" title="' + esc(T('이 카드 열기', 'Open this card')) + '" style="color:var(--ui-accent, #00707d); font-size:11px; padding:0 2px;">' + esc(T('열기', 'Open')) + '</span>' : '') + '</div>';
            }).join('') +
            '<div data-wb-i="new" style="' + item + ' color:var(--ui-accent, #00707d); border-top:1px solid #eee; margin-top:4px;" onmouseover="this.style.background=\'var(--ui-head-tint, #f3f0ff)\'" onmouseout="this.style.background=\'\'">＋ ' + esc(T('이 업무로 새 카드', 'New card from this task')) + '</div>';
        pop.onclick = function (e) {
            var op = e.target.closest('[data-wb-open]'); if (op) { closePick(); window.wbOpenBundle(op.getAttribute('data-wb-open')); return; }
            var el = e.target.closest('[data-wb-i]'); if (!el) return;
            var v = el.getAttribute('data-wb-i');
            if (v === 'new') window.wbNewFromTask(pn.p, pn.n); else window.wbToggleTask(+v, pn.p, pn.n);
            closePick();
        };
        document.body.appendChild(pop);
        var r = pop.getBoundingClientRect();
        pop.style.left = Math.max(4, Math.min(x0, window.innerWidth - r.width - 8)) + 'px';
        pop.style.top = Math.max(4, Math.min(y0 + 6, window.innerHeight - r.height - 8)) + 'px';
        setTimeout(function () { document.addEventListener('mousedown', onPickOutside, true); }, 0);
    };
    function taskRefPN(p, n) {
        var t = (_tasks || []).filter(function (x) { return x.p === p && x.n === n; })[0];
        return t || { p: p, u: '', n: n, id: p + '\u0001n:' + n };
    }
    /** 카드 i(내 목록 자리)에 이 업무를 넣거나 뺀다. 조건으로 들어온 업무를 빼면 ✕ 와 같다(다시 안 들어온다). */
    window.wbToggleTask = function (i, p, n) {
        var b = _doc && _doc.bundles[i]; if (!b) return;
        var t = taskRefPN(p, n), inB = window.wbTagsOf(p, n).indexOf(b) >= 0;
        var byAuto = !!t.codes && ((!ruleEmpty(b.rule) && matchRule(t, b.rule)) || keyHits(t, b).length > 0);   // 넣은 목록을 지우기 전에 판정(범위가 거기서도 나온다)
        if (inB) {
            b.include = (b.include || []).filter(function (r) { return !sameRef(r, t); });
            // 조건으로 들어온 업무면 ✕ 와 같게 '뺀 것' 으로 기억(안 그러면 조건이 바로 다시 넣는다). t.codes 가 없으면 모아 둔 업무가 아니다 — 조건 판정 불가
            if (byAuto) (b.exclude = b.exclude || []).push(refOf(t));
            toast('🎯 ' + T('"' + (b.title || '') + '" 에서 뺐습니다', 'Removed from "' + (b.title || '') + '"'), 'info');
        } else {
            b.exclude = (b.exclude || []).filter(function (r) { return !sameRef(r, t); });
            if (!(b.include || []).some(function (r) { return sameRef(r, t); })) (b.include = b.include || []).push(refOf(t, 'manual'));
            toast('🎯 ' + T('"' + (b.title || '') + '" 에 넣었습니다', 'Added to "' + (b.title || '') + '"'), 'success');
        }
        b.updatedAt = new Date().toISOString();
        saveSoon(); paint();
    };
    // ══ 🎯 검색 결과를 한 번에 카드로 (2026-12-02 사용자 요청 "검색해서 한번에 카드로 묶는 기능 추가 — 관련 모든 페이지에서") ══════════
    //    간트(검색 바·선택 바)·일일 보고(후보·하루 보기)·프로젝트 리뷰(근거 사실)에서 **지금 보이는 업무들**을 한 번에 새 카드로 만들거나 기존 카드에 넣는다.
    //    ⚠️ 새 판정이 없다 — 넣는 것은 줄마다 `🎯 ▾` 로 직접 넣는 것(include, why:'manual')과 같다. 이미 든 업무는 중복해서 안 넣고, 뺐던(✕) 업무는 뺀 목록에서 푼다.
    //    ⚠️ 카드에 찾을 말(rule.q)을 걸지 않는다 — 간트·표의 찾기와 카드 조건의 판정이 다르면 나중에 업무가 조용히 들고 나간다. 지금 본 업무를 그대로 고정.
    var _bulk = null;
    function bulkTaskMap() {
        var m = {};
        var gd = window.globalData || [], pj = openProject();
        if (pj && gd.length > 1) tasksFromCtx({ rows: gd, ci: window.colIdx || {}, project: pj }).forEach(function (t) { m[pnKey(t.p, t.n)] = t; });
        (_tasks || []).forEach(function (t) { m[pnKey(t.p, t.n)] = t; });   // 전체를 모아 둔 게 있으면 그쪽이 우선(다른 프로젝트 업무의 단계·막힌 일까지)
        return m;
    }
    function bulkNewCount(refs, b) { return refs.filter(function (t) { return window.wbTagsOf(t.p, t.n).indexOf(b) < 0; }).length; }
    window.wbFromRows = async function (pairs, opts) {
        closePick();
        opts = opts || {};
        if (!_doc) await load();
        if (!_doc) { toast(_loadErr || T('내 카드 파일을 못 읽었습니다.', 'Cards not loaded.'), 'warning'); return; }
        var seen = {}, list = [];
        (pairs || []).forEach(function (pn) {
            var p = String((pn && pn[0]) || '').replace(/\.json$/i, '').trim(), n = String((pn && pn[1]) || '').trim();
            if (!p || !n) return;
            var k = pnKey(p, n); if (seen[k]) return; seen[k] = 1; list.push({ p: p, n: n });
        });
        if (!list.length) { toast('🎯 ' + T('카드로 묶을 업무가 없습니다 — 업무가 보이는 상태에서 눌러 주세요', 'No tasks to put on a card'), 'info'); return; }
        var cut = list.length > P.bulk.max; if (cut) list = list.slice(0, P.bulk.max);
        var tm = bulkTaskMap();
        var refs = list.map(function (x) { return tm[pnKey(x.p, x.n)] || { p: x.p, u: '', n: x.n, id: x.p + '\u0001n:' + x.n }; });
        var label = String(opts.label || '').trim();
        _bulk = { refs: refs, label: label, keys: opts.noKey ? [] : keysFromSearch(label) };   // noKey = 손으로 고른 줄만 담을 때
        var nProj = {}; refs.forEach(function (t) { nProj[t.p] = 1; }); nProj = Object.keys(nProj).length;
        var nBlocked = refs.filter(function (t) { return t.issue; }).length;
        var ev = opts.ev, x0 = ev && ev.clientX != null ? ev.clientX : window.innerWidth / 2 - 160, y0 = ev && ev.clientY != null ? ev.clientY : 120;
        var pop = document.createElement('div');
        pop.id = 'wb-pick-pop';
        pop.style.cssText = 'position:fixed; z-index:99990; background:#fff; border:1px solid #ced4da; border-radius:8px; padding:8px; box-shadow:0 4px 14px rgba(0,0,0,.15); width:320px; max-height:70vh; overflow-y:auto; font-size:12.5px;';
        var item = 'display:flex; gap:6px; align-items:center; padding:7px 10px; border-radius:6px; cursor:pointer;';
        pop.innerHTML =
            '<div style="padding:2px 4px 8px; font-weight:bold; color:var(--ui-accent, #5f3dc4);">🎯 ' + esc(T('지금 보이는 업무 ' + refs.length + '건을 카드로', refs.length + ' tasks → issue card')) + '</div>' +
            (_bulk.keys.length ? '<div data-wb-bulk-keys style="padding:0 4px 6px; font-size:11px; color:#555;">' + esc(T('새 카드는 앞으로 ‘' + _bulk.keys.join('’, ‘') + '’ 업무를 자동으로 담습니다', 'The new card will keep adding ‘' + _bulk.keys.join('’, ‘') + '’ tasks')) + '</div>' : '') +
            '<div style="padding:0 4px 8px; color:#888; font-size:11px;">' + esc(T('프로젝트 ' + nProj + '곳', nProj + ' project(s)') + (nBlocked ? T(' · 막힌 일 ' + nBlocked + '건', ' · ' + nBlocked + ' blocked') : '') +
                (cut ? T(' · 한 번에 ' + P.bulk.max + '건까지만 담았습니다', ' · capped at ' + P.bulk.max) : '')) + '</div>' +
            '<div style="display:flex; gap:4px; padding:0 0 8px; border-bottom:1px solid #eee;">' +
              '<input id="wb-bulk-title" value="' + esc(label) + '" placeholder="' + esc(T('새 카드 이름 — 예: 금형 일정', 'New card name')) + '" style="flex:1 1 auto; min-width:0; ' + inpSt() + '">' +
              '<button id="wb-bulk-new" style="' + btnSt() + ' white-space:nowrap;">＋ ' + esc(T('새 카드로', 'New card')) + '</button></div>' +
            ((_doc.bundles || []).length ? '<div style="padding:8px 4px 2px; color:#888; font-size:11px;">' + esc(T('또는 기존 카드에 넣기', 'Or add to an existing card')) + '</div>' : '') +
            (_doc.bundles || []).map(function (b, i) {
                var m = bulkNewCount(refs, b);
                return '<div data-wb-bulk-i="' + i + '" style="' + item + (m ? '' : ' opacity:.55;') + '" onmouseover="this.style.background=\'var(--ui-head-tint, #f3f0ff)\'" onmouseout="this.style.background=\'\'">' +
                    '<span style="flex:1; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">' + esc(b.title || T('(이름 없음)', '(untitled)')) + '</span>' +
                    '<span style="color:#888; font-size:11px; white-space:nowrap;">' + esc(m ? T('새로 ' + m + '건', '+' + m) : T('모두 들어 있음', 'all in')) + '</span></div>';
            }).join('');
        pop.onclick = function (e) {
            if (e.target.closest('#wb-bulk-new')) { bulkCreate(document.getElementById('wb-bulk-title').value); return; }
            var el = e.target.closest('[data-wb-bulk-i]'); if (el) bulkAdd(+el.getAttribute('data-wb-bulk-i'));
        };
        pop.addEventListener('keydown', function (e) { if (e.key === 'Enter' && e.target.id === 'wb-bulk-title') { e.preventDefault(); bulkCreate(e.target.value); } else if (e.key === 'Escape') closePick(); });
        document.body.appendChild(pop);
        var r = pop.getBoundingClientRect();
        pop.style.left = Math.max(4, Math.min(x0, window.innerWidth - r.width - 8)) + 'px';
        pop.style.top = Math.max(4, Math.min(y0 + 6, window.innerHeight - r.height - 8)) + 'px';
        setTimeout(function () { document.addEventListener('mousedown', onPickOutside, true); var ti = document.getElementById('wb-bulk-title'); if (ti) { ti.focus(); ti.select(); } }, 0);
    };
    function bulkCreate(title) {
        if (!_bulk || !_doc) return;
        var refs = _bulk.refs, now = new Date().toISOString();
        title = String(title || '').trim() || (refs[0].n + (refs.length > 1 ? T(' 외 ' + (refs.length - 1) + '건', ' +' + (refs.length - 1)) : ''));
        var keys = _bulk.keys, pjs = [], nums = keys.map(knownJiraNumber).filter(Boolean);
        refs.forEach(function (t) { if (t.p && pjs.indexOf(t.p) < 0) pjs.push(t.p); });
        var b = { id: newId(), title: title, ask: '', due: '', status: '진행', statusAt: now, rule: {}, keys: keys.slice(), keyProjects: keys.length ? pjs : [],
                  include: refs.map(function (t) { return refOf(t, 'manual'); }), exclude: [], seen: [], jira: nums, createdAt: now };
        _doc.bundles.unshift(b);
        _who = ''; _sel = b.id; _linkFor = null; _board = false;
        closePick(); saveSoon();
        toast('🎯 ' + T('이슈 카드 "' + title + '" — 업무 ' + refs.length + '건을 묶었습니다' + (keys.length ? ' · 앞으로 ‘' + keys.join('’, ‘') + '’ 업무도 자동으로 담깁니다' : '') + '. 의견을 남겨 두세요', 'Created "' + title + '" with ' + refs.length + ' tasks'), 'success', 4500);
        Promise.resolve(window.wbOpen()).then(function () { paint(); var a = document.getElementById('wb-ask-in'); if (a) a.focus(); });
    }
    function bulkAdd(i) {
        var b = _doc && _doc.bundles[i]; if (!b || !_bulk) return;
        var added = 0;
        _bulk.refs.forEach(function (t) {
            if (window.wbTagsOf(t.p, t.n).indexOf(b) >= 0) return;
            b.exclude = (b.exclude || []).filter(function (r) { return !sameRef(r, t); });
            if (!(b.include || []).some(function (r) { return sameRef(r, t); })) (b.include = b.include || []).push(refOf(t, 'manual'));
            added++;
        });
        closePick();
        if (added) { b.updatedAt = new Date().toISOString(); saveSoon(); paint(); }
        toast('🎯 ' + T('"' + (b.title || '') + '" 에 ' + added + '건을 넣었습니다', 'Added ' + added + ' to "' + (b.title || '') + '"'), added ? 'success' : 'info');
    }
    /** 간트 — 행 번호(globalData 자리)들 → 리프 업무로 풀어(그룹 줄이면 그 아래 리프 전부) 같은 창으로. */
    window.wbFromGanttRows = function (idxs, opts) {
        var gd = window.globalData || [], pj = openProject(), seen = {}, pairs = [];
        if (!pj) { toast('🎯 ' + T('프로젝트가 열려 있지 않습니다', 'No project open'), 'info'); return; }
        var lvl = function (i) { return gd[i] && typeof gd[i]._level === 'number' ? gd[i]._level : null; };
        var leaf = function (i) { return lvl(i) != null && !(lvl(i + 1) != null && lvl(i + 1) > lvl(i)); };
        var add = function (i) { var nm = nameOfRow(gd[i]); if (nm && !seen[nm]) { seen[nm] = 1; pairs.push([pj, nm]); } };
        (idxs || []).forEach(function (i) {
            if (lvl(i) == null) return;
            if (leaf(i)) { add(i); return; }
            for (var j = i + 1; lvl(j) != null && lvl(j) > lvl(i); j++) if (leaf(j)) add(j);
        });
        return window.wbFromRows(pairs, opts);
    };
    window.wbNewFromTask = function (p, n) {
        if (!_doc) return;
        var t = taskRefPN(p, n);
        // 🎯 업무가 이미 막혀 있거나(막힌 일·지연) 결정 요청(대기) 중이면 카드도 그 상태로 시작한다 — 막힌 내용은 첫 의견으로 적어 둔다
        var gs = String(t.status || ''), st = '진행', ask = '';
        if (t.issue || gs === '지연') { st = '막힘'; ask = String(t.issue || '').replace(/\s+/g, ' ').trim(); }
        else if (gs === '대기') st = '대기';
        var now = new Date().toISOString();
        var b = { id: newId(), title: n, ask: ask, due: '', status: st, statusAt: now, rule: {}, include: [refOf(t, 'manual')], exclude: [], seen: [], jira: [], createdAt: now };
        _doc.bundles.unshift(b);
        _who = ''; _sel = b.id; _linkFor = null; _board = false;
        saveSoon();
        toast('🎯 ' + T('이슈 카드 "' + n + '" 을 만들었습니다 — 의견을 남겨 두세요', 'Created issue card "' + n + '"'), 'success', 4000);
        Promise.resolve(window.wbOpen()).then(function () { paint(); var a = document.getElementById('wb-ask-in'); if (a) a.focus(); });
    };

    // ── 🎫 JIRA 연결 — 카드에 이슈 번호를 달고 상태를 본다(읽기만, 로그인은 시도하지 않는다) ──
    var JIRA_BASE = 'http://127.0.0.1:5000', JIRA_TTL = 10 * 60 * 1000;
    var _jira = {};   // key → { at, ok, status, summary, msg } | { busy }
    function jiraStatusColor(name) {
        var s = String(name || '').toLowerCase();
        if (/closed|done|complete|resolved|해결|완료|종료/.test(s)) return ['#e6f4ea', '#1f7a3d'];
        if (/progress|진행/.test(s)) return ['#fff4e0', '#8b5a00'];
        if (/reopen|재오픈/.test(s)) return ['#fdecea', '#a3281c'];
        return ['#eef1f4', '#555'];
    }
    async function jiraLoad(keys) {
        var todo = keys.filter(function (k) { var c = _jira[k]; return !c || (!c.busy && Date.now() - c.at > JIRA_TTL); });
        if (!todo.length) return;
        todo.forEach(function (k) { _jira[k] = { busy: true }; });
        // ⚠️ 키마다 따로 — `key in (…)` 은 없는 키 하나로 전체가 400(js/70 실측)
        await Promise.all(todo.map(async function (k) {
            try {
                var r = await fetch(JIRA_BASE + '/jira/issue/' + encodeURIComponent(k));
                var d = await r.json();
                _jira[k] = (d && d.ok !== false && d.issue)
                    ? { at: Date.now(), ok: true, status: d.issue.status || '', summary: d.issue.summary || '', assignee: d.issue.assignee || '' }
                    : { at: Date.now(), ok: false, msg: (d && d.message) || 'failed' };
            } catch (e) { _jira[k] = { at: Date.now(), ok: false, msg: e.message }; }
        }));
        paint();
    }
    // ── 🎫 [2026-12-03 사용자 요청 "이미 등록한 JIRA 코드를 두고 왜 찾나"] 번호를 치게 하지 않고, 등록된 코드의 이슈 목록에서 고른다 ──
    function projectJiraCodes(p) {
        var raw = (p === openProject() && window._jiraProjectKeysOf) ? window._jiraProjectKeysOf((window.tabData || {}).jiraLinksByUnit) : (_pjJira[p] || []);
        return raw.map(function (k) { return String(k || '').trim().toUpperCase(); }).filter(function (k) { return P.jiraPick.codeRe.test(k); });
    }
    /** 이 카드의 업무(·조건)가 걸친 프로젝트의 JIRA 코드. 업무가 하나도 없으면 열린 프로젝트. */
    function cardJiraCodes(b, mem) {
        var pjs = [], codes = [];
        var addP = function (p) { if (p && pjs.indexOf(p) < 0) pjs.push(p); };
        mem.forEach(function (m) { addP(m.t.p); });
        ((b.rule || {}).projects || []).forEach(addP);
        (b.keyProjects || []).forEach(addP);
        if (!pjs.length) addP(openProject());
        pjs.forEach(function (p) { projectJiraCodes(p).forEach(function (k) { if (codes.indexOf(k) < 0) codes.push(k); }); });
        return { codes: codes, projects: pjs };
    }
    async function jiraListLoad(codes) {
        var todo = codes.filter(function (k) { var c = _jl[k]; return !c || (!c.busy && Date.now() - c.at > P.jiraPick.ttlMs); });
        if (!todo.length) return;
        todo.forEach(function (k) { _jl[k] = { busy: true }; });
        // 코드마다 따로 — 하나가 틀려도(없는 코드는 400) 나머지는 보인다
        await Promise.all(todo.map(async function (k) {
            var r;
            try { r = window._jiraFetchIssuesByKeys ? await window._jiraFetchIssuesByKeys([k], { maxResults: P.jiraPick.max }) : { ok: false, error: T('JIRA 기능을 못 불러왔습니다', 'JIRA module missing') }; }
            catch (e) { r = { ok: false, error: e.message }; }
            _jl[k] = { at: Date.now(), ok: !!r.ok, issues: r.issues || [], msg: r.error || '' };
        }));
        paintJiraList();
    }
    function jiraPickRows(b, cc) {
        var linked = b.jira || [], q = String((_jp && _jp.q) || '').trim();
        var rows = [], errs = [], capped = [], busy = false;
        cc.codes.forEach(function (code) {
            var c = _jl[code];
            if (!c || c.busy) { busy = true; return; }
            if (!c.ok) { errs.push(code + ': ' + c.msg); return; }
            rows = rows.concat(c.issues.filter(function (r) { return /^[A-Z][A-Z0-9]*-\d+$/.test(String(r.key || '')); }));
            if (c.issues.length >= P.jiraPick.max) capped.push(code);
        });
        rows.sort(function (a, c) { return String(c.updated || '') < String(a.updated || '') ? -1 : 1; });
        var toks = q ? (window._searchTokens ? window._searchTokens(q) : [q.toLowerCase()]) : [];
        var hit = !toks.length ? rows : rows.filter(function (r) {
            var hay = [r.key, r.summary, r.assignee, r.status].join(' \u0001 ');
            return window._searchMatchAll ? window._searchMatchAll(hay, toks) : hay.toLowerCase().indexOf(toks[0]) >= 0;
        });
        // 목록(최근 것)에 없는 오래된 이슈 — 번호만 쳐도 바로 연결할 수 있게
        var direct = [], m = q.toUpperCase().match(/^(?:([A-Z][A-Z0-9]{2,9})-)?(\d{1,6})$/);
        if (m) (m[1] ? [m[1]] : cc.codes).forEach(function (code) {
            var key = code + '-' + m[2];
            if (cc.codes.indexOf(code) >= 0 && linked.indexOf(key) < 0 && !rows.some(function (r) { return r.key === key; })) direct.push(key);
        });
        var line = 'display:flex; gap:6px; align-items:center; padding:3px 0; border-top:1px solid var(--ui-cell-line, #eef0f3); font-size:12px;';
        var html = errs.map(function (e) { return '<div data-wb-jp-err style="' + line + ' color:#b1432f;">⚠️ ' + esc(T('못 읽었습니다 — JIRA 탭에서 로그인했는지 보세요: ', 'Could not read: ') + e) + '</div>'; }).join('') +
            direct.map(function (key) {
                return '<div data-wb-jp="' + esc(key) + '" style="' + line + '"><button onclick="window._wbJiraAdd(\'' + esc(key) + '\')" style="' + btnSt('accent') + ' height:20px; padding:0 6px;">＋</button>' +
                    '<b style="color:#1971c2;">' + esc(key) + '</b><span style="color:#888;">' + esc(T('목록에 없는 번호 — 그대로 연결', 'Not listed — link as is')) + '</span></div>';
            }).join('') +
            hit.slice(0, P.jiraPick.show).map(function (r) {
                var col = jiraStatusColor(r.status), on = linked.indexOf(r.key) >= 0;
                return '<div data-wb-jp="' + esc(r.key) + '" style="' + line + '">' +
                    (on ? '<span title="' + esc(T('이미 연결됨', 'Linked')) + '" style="width:24px; text-align:center; color:#1f7a3d; font-weight:bold;">✓</span>'
                        : '<button onclick="window._wbJiraAdd(\'' + esc(r.key) + '\')" title="' + esc(T('이 카드에 연결', 'Link')) + '" style="' + btnSt('accent') + ' width:24px; height:20px; padding:0;">＋</button>') +
                    '<span onclick="window._jiraOpenIssueModal && window._jiraOpenIssueModal(\'' + esc(r.key) + '\')" title="' + esc(T('이슈 열기', 'Open issue')) + '" style="cursor:pointer; color:#1971c2; font-weight:bold; white-space:nowrap;">' + esc(r.key) + '</span>' +
                    '<span style="background:' + col[0] + '; color:' + col[1] + '; border-radius:8px; padding:0 6px; font-size:10.5px; white-space:nowrap;">' + esc(r.status || '?') + '</span>' +
                    '<span title="' + esc(r.summary) + '" style="flex:1 1 auto; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; color:#333;">' + esc(r.summary) + '</span>' +
                    '<span style="color:#888; font-size:11px; white-space:nowrap;">' + esc([r.assignee, mmdd(String(r.updated || '').slice(0, 10))].filter(Boolean).join(' · ')) + '</span></div>';
            }).join('');
        var note = [];
        if (busy) note.push('⏳ ' + T('JIRA 에서 읽는 중…', 'Loading from JIRA…'));
        if (hit.length > P.jiraPick.show) note.push(T((hit.length - P.jiraPick.show) + '건 더 — 위 칸에 제목·번호·담당자를 넣어 좁히세요', (hit.length - P.jiraPick.show) + ' more — narrow the search'));
        if (capped.length) note.push(T('코드마다 최근에 바뀐 ' + P.jiraPick.max + '건까지만 읽습니다(' + capped.join(', ') + ') — 더 오래된 것은 번호를 치세요', 'Only the latest ' + P.jiraPick.max + ' per code — type a number for older ones'));
        if (!busy && !errs.length && !hit.length && !direct.length) note.push(q ? T('맞는 이슈가 없습니다.', 'No match.') : T('이 코드에는 이슈가 없습니다.', 'No issues.'));
        return html + (note.length ? '<div style="font-size:11px; color:#888; padding:4px 0;">' + note.map(esc).join('<br>') + '</div>' : '');
    }
    function paintJiraList() {
        var l = document.getElementById('wb-jp-list'), b = cur();
        if (!l || !b || !_jp || _jp.id !== b.id) return;
        l.innerHTML = jiraPickRows(b, cardJiraCodes(b, membersOf(b)));
    }
    function jiraPickHtml(b, cc) {
        if (_who || !_jp || _jp.id !== b.id) return '';
        var body;
        if (!cc.codes.length) {
            body = '<div data-wb-jp-none style="font-size:12px; color:#555; padding:6px 0; line-height:1.6;">' +
                esc(T('이 카드 업무의 프로젝트에 등록된 JIRA 코드가 없습니다.', 'No JIRA code registered for these projects.')) +
                (cc.projects.length ? ' <span style="color:#888;">(' + esc(cc.projects.join(', ')) + ')</span>' : '') + '<br>' +
                esc(T('Summary 의 모델 카드 [JIRA 코드] 칸이나 JIRA 페이지에서 등록하고 저장하면 이슈 목록이 나옵니다. 다른 프로젝트는 저장한 뒤 🔄 를 눌러 주세요.', 'Register it on the Summary model card or the JIRA page and save, then press 🔄.')) + '</div>';
        } else {
            jiraListLoad(cc.codes);
            body = '<div id="wb-jp-list" style="max-height:200px; overflow:auto;">' + jiraPickRows(b, cc) + '</div>';
        }
        return '<div id="wb-jp" style="margin:0 0 8px; padding:8px 10px; border:1px solid var(--ui-cell-line, #cfd8e3); background:var(--ui-zebra, #f8f9fb); border-radius:6px;">' +
            '<div style="display:flex; gap:6px; align-items:center; flex-wrap:wrap; margin-bottom:4px;">' +
              '<b style="font-size:12px; color:var(--ui-accent, #1971c2);">🎫 ' + esc(T('JIRA 이슈 고르기', 'Pick JIRA issues')) + '</b>' +
              (cc.codes.length ? '<span style="font-size:11px; color:#888;">' + esc(T('등록 코드 ', 'codes ') + cc.codes.join(', ')) + '</span>' +
                  '<input id="wb-jp-q" value="' + esc(_jp.q) + '" placeholder="' + esc(T('번호·제목·담당자로 찾기', 'Number, title, assignee')) + '" oninput="window._wbJiraFilter(this.value)" style="' + inpSt() + ' flex:1 1 140px; min-width:120px;">' : '<span style="flex:1;"></span>') +
              '<button onclick="window._wbJiraPick()" style="' + btnSt() + '">' + esc(T('닫기', 'Close')) + '</button>' +
            '</div>' + body + '</div>';
    }
    window._wbJiraPick = function () {
        if (_who) return; var b = cur(); if (!b) return;
        if (_jp && _jp.id === b.id) _jp = null;
        else {
            _jp = { id: b.id, q: '' };
            Object.keys(_jl).forEach(function (k) { if (_jl[k] && !_jl[k].busy && !_jl[k].ok) delete _jl[k]; });   // 실패한 것은 열 때 다시
        }
        paint();
        var q = document.getElementById('wb-jp-q'); if (q) q.focus();
    };
    window._wbJiraFilter = function (v) { if (!_jp) return; _jp.q = String(v || ''); paintJiraList(); };
    function jiraRowHtml(b, mem) {
        var keys = b.jira || [];
        if (keys.length) jiraLoad(keys);
        var chips = keys.map(function (k, i) {
            var c = _jira[k] || {};
            var tip = (c.ok ? [c.summary, [c.status, c.assignee].filter(Boolean).join(' · ')].filter(Boolean).join('\n')
                            : (c.busy || !c.at ? T('읽는 중…', 'Loading…') : T('JIRA 를 못 읽었습니다 — JIRA 탭에서 로그인했는지 보세요: ', 'Could not read JIRA: ') + (c.msg || ''))) +
                '\n' + T('눌러서 열기 · 다시 누르면 닫기', 'Click to open, click again to close');
            return '<span data-wb-jira="' + esc(k) + '" data-wb-jira-state="' + (c.ok ? 'ok' : c.ok === false ? 'err' : 'wait') + '" style="display:inline-flex; align-items:center; gap:3px; border:1px solid #c5d6ea; border-radius:10px; padding:0 4px 0 8px; height:20px; font-size:11.5px; background:#fff;">' +
                '<span data-wb-jira-open onclick="window._wbJiraToggle(\'' + esc(k) + '\')" title="' + esc(tip) + '" style="cursor:pointer; color:#1971c2; font-weight:bold; white-space:nowrap;">🎫 ' + esc(k) + (c.ok === false ? ' ⚠️' : '') + '</span>' +
                (_who ? '' : '<span onclick="window._wbJiraDel(' + i + ')" title="' + esc(T('연결 끊기(JIRA 이슈는 그대로)', 'Unlink')) + '" style="cursor:pointer; color:#b1432f; padding:0 2px;">✕</span>') +
                '</span>';
        }).join(' ');
        // 카드 업무 글에 나온 번호 — 등록된 코드와 맞는 것만(KTK-101 같은 문서 번호는 뺀다). 사람이 누르면 연결
        var cc = cardJiraCodes(b, mem), seen = {}, sug = [];
        mem.forEach(function (m) {
            m.t.jira.forEach(function (k) {
                if (keys.indexOf(k) < 0 && !seen[k] && cc.codes.indexOf(k.slice(0, k.lastIndexOf('-'))) >= 0) { seen[k] = 1; sug.push(k); }
            });
        });
        var pick = jiraPickHtml(b, cc);
        return '<div id="wb-jira-row" style="display:flex; gap:4px; align-items:center; flex-wrap:wrap; min-width:0;">' +
            '<span style="font-size:11px; color:#888; white-space:nowrap;">JIRA</span>' + chips +
            (_who ? '' : '<button id="wb-jp-btn" onclick="window._wbJiraPick()" title="' + esc(T('등록된 JIRA 코드의 이슈 목록에서 골라 연결', 'Pick from the registered JIRA project')) + '" style="' + pill(!!(_jp && _jp.id === b.id)) + '">＋ ' + esc(T('이슈 고르기', 'Pick issues')) + '</button>') +
            (sug.length && !_who ? '<span style="font-size:11px; color:#888; margin-left:4px;">' + esc(T('업무에 나온 번호', 'Mentioned')) + '</span>' +
                sug.slice(0, 6).map(function (k) { return '<button data-wb-sug="' + esc(k) + '" onclick="window._wbJiraAdd(\'' + esc(k) + '\')" title="' + esc(T('눌러서 연결', 'Click to link')) + '" style="' + pill(false) + '">＋ ' + esc(k) + '</button>'; }).join('') : '') +
            '</div>' + (pick ? '<div style="flex:1 0 100%; min-width:0;">' + pick + '</div>' : '');   // 고르기 판은 아랫줄 전체
    }
    /** JIRA 번호 단추 — 누르면 이슈 창, 그 이슈 창이 열려 있으면 닫는다. 자리는 다른 여백 맞춤 창처럼 오른쪽(2026-12-14 사용자 결정 — 전엔 카드 창 옆으로 비켰다) */
    window._wbJiraToggle = function (k) {
        var wrap = document.getElementById('jira-issue-modal'), box = document.getElementById('jira-issue-box');
        if (wrap && box && wrap.getAttribute('data-key') === k && getComputedStyle(wrap).display !== 'none' && box.getClientRects().length) { wrap.style.display = 'none'; return; }
        if (window._jiraOpenIssueModal) window._jiraOpenIssueModal(k);
    };
    window._wbJiraAdd = function (v) {
        if (_who) return; var b = cur(); if (!b) return;
        var k = String(v || '').trim().toUpperCase();
        if (!new RegExp('^' + P.jiraRe.source.replace(/\\b/g, '') + '$').test(k)) { toast(T('JIRA 이슈 번호 모양이 아닙니다 — 예: GABJO-7', 'Not a JIRA key — e.g. GABJO-7'), 'warning'); return; }
        var a = b.jira = b.jira || [];
        if (a.indexOf(k) < 0) a.push(k);
        b.updatedAt = new Date().toISOString(); saveSoon(); paint();
    };
    window._wbJiraDel = function (i) { if (_who) return; var b = cur(); if (!b) return; (b.jira || []).splice(i, 1); saveSoon(); paint(); };

    // ── 👀 팀원 카드 보기(읽기 전용) — 사람마다 파일 하나라 목록 1콜 + 그 사람 파일 1콜 ──
    async function loadPeople() {
        _people = [];
        try {
            var items = await window.nasAppFile.list(P.dir);
            var roster = [];
            try { roster = (window.dailyLoadRoster ? await window.dailyLoadRoster() : []) || []; } catch (e) { /* 이름 없이 계정으로 */ }
            var me = String(myKey() || '').toLowerCase();
            _people = (items || []).map(function (it) { return String((it && it.name) || ''); })
                .filter(function (n) { return /\.json$/i.test(n); })
                .map(function (n) { var k = n.replace(/\.json$/i, ''); var m = roster.filter(function (x) { return String(x.key || '').toLowerCase() === k.toLowerCase(); })[0]; return { key: k, name: (m && m.name) || k }; })
                .filter(function (x) { return x.key.toLowerCase() !== me; })
                .sort(function (a, b) { return a.name < b.name ? -1 : 1; });
        } catch (e) { _people = []; }
        paint();
    }
    function whoSelHtml() {
        if (!_people || !_people.length) return '';
        return '<select onchange="window._wbClosePick(); window._wbWho(this.value)" title="' + esc(T('누구의 카드를 볼까', 'Whose cards')) + '" style="' + selSt(!!_who) + ' width:100%;">' +
            '<option value="">' + esc(T('🎯 내 카드', '🎯 My cards')) + '</option>' +
            _people.map(function (p) { return '<option value="' + esc(p.key) + '"' + (p.key === _who ? ' selected' : '') + '>👀 ' + esc(p.name) + '</option>'; }).join('') + '</select>';
    }
    window._wbWho = async function (key) {
        leaveCard(null);
        _who = String(key || ''); _whoDoc = null; _whoErr = ''; _sel = null; _linkFor = null; dropFlowDaily(); _open = {}; _openFor = null; _jp = null;
        if (_who) {
            try {
                var d = await window.nasAppFile.get(relOf(_who), { json: true });
                _whoDoc = (d && Array.isArray(d.bundles)) ? hideAuto(d) : { bundles: [] };
            } catch (e) { _whoDoc = { bundles: [] }; _whoErr = T('그 사람 카드를 읽지 못했습니다: ', 'Could not read: ') + e.message; }
            if (_whoDoc.bundles[0]) _sel = _whoDoc.bundles[0].id;
            // 그 사람 프로젝트가 내 것이 아닐 수 있다 — 팀 프로젝트까지 모은다(한 번)
            if (_scope !== 'team') { _scope = 'team'; paint(); collectTasks(true); return; }
        } else if (_doc && _doc.bundles[0]) _sel = _doc.bundles[0].id;
        paint();
    };

    // ══ 3단계 — 🗺 카드 보드(상태별) · 📊 엑셀 리포트 ════════════════════════════════
    // 카드를 상태 칸(막힘 · 결정·요청 · 진행 중 · 해결)에 놓는다. 프로젝트로 거르면 그 프로젝트 업무가 든 카드만.
    // ⚠️ 새로 판정하지 않는다 — 카드의 숫자는 전부 membersOf(같은 카드 판정)에서. 마일스톤은 업무 단계의 최빈값(stageOfMembers).
    var _board = true, _boardProj = '';   // 🗺 [2026-12-03 사용자 요청] 창을 열면 보드부터
    function todayYmd() { return ymdOf(Date.now()); }
    function daysBetween(a, b) { return Math.round((tsOf(b) - tsOf(a)) / 86400000); }
    /** 카드 하나의 요약 — 보드 카드와 엑셀 첫 시트가 같이 쓴다(두 벌로 두면 숫자가 갈라진다). */
    function bundleSummary(b) {
        var mem = membersOf(b);
        var projs = [], last = 0, lastTodo = '', lastCore = '', lastType = '', blocked = 0;
        mem.forEach(function (m) {
            var t = m.t;
            if (projs.indexOf(t.p) < 0) projs.push(t.p);
            if ((t.date || 0) >= last) { last = t.date || 0; if (t.core) lastCore = t.core; }
            if (t.todo) { lastTodo = t.todo; lastType = t.ty || ''; }   // mem 은 날짜순 — 마지막 것이 가장 최근
            if (t.issue) blocked++;
        });
        var ms = stageOfMembers(mem);
        var st = stOf(b), today = todayYmd();
        var dLeft = b.due ? daysBetween(today, b.due) : null;
        var statusDays = b.statusAt ? Math.max(0, daysBetween(ymdOf(Date.parse(b.statusAt)), today)) : null;   // 이 상태로 며칠째
        var staleDays = last ? Math.max(0, daysBetween(ymdOf(last), today)) : null;                             // 업무가 마지막으로 움직인 지 며칠
        return { b: b, mem: mem, projs: projs, ms: ms, last: last, lastType: lastType, lastTodo: lastTodo, lastCore: lastCore, blocked: blocked,
                 status: st, dLeft: dLeft, overdue: dLeft != null && dLeft < 0 && st !== '완료', statusDays: statusDays, staleDays: staleDays };
    }
    // 🤖 [2026-12-07 사용자 요청 "이슈카드 확인해줘"] AI 문답(js/40 qa_issue_cards)이 읽는 요약 — 보드와 같은 bundleSummary, 읽기만.
    //    업무 모으기가 안 끝났으면 최대 20초 기다리고, 그래도면 '업무 수는 아직' 이라고 적는다.
    window.wbCardsBrief = async function (args) {
        // 👥 [2026-12-14 실측] "팀원 이슈 카드 중 결정 요청 상태인 거" 가 내 카드 9장만 보고 '팀원 카드는 없다' 고 했다 — team 이면 팀원 카드 파일도 읽는다(읽기만)
        if (args && (args.team === true || args.team === 'true' || args.team === 1)) {
            if (!_people) await loadPeople();
            var who = String((args && args.name) || '').trim();
            var ppl = (_people || []).filter(function (x) { return !who || String(x.name || '').indexOf(who) >= 0 || String(x.key || '').toLowerCase() === who.toLowerCase(); });
            if (!ppl.length) return { summary: who ? who + ' 님의 이슈 카드 파일이 없다(카드를 만든 적이 없거나 다른 이름).' : '팀원 이슈 카드 파일이 없다(아직 아무도 카드를 만들지 않았다).' };
            var orderT = { '막힘': 0, '대기': 1, '진행': 2, '완료': 3 }, LT = [], nAll = 0, cnt = { '막힘': 0, '대기': 0, '진행': 0, '완료': 0 }, failed = [];
            await Promise.all(ppl.map(async function (pp) {
                try { var x = await window.nasAppFile.get(relOf(pp.key), { json: true }); pp._b = (x && Array.isArray(x.bundles)) ? hideAuto(x).bundles : []; }
                catch (e) { pp._b = []; failed.push(pp.name || pp.key); }
            }));
            ppl.forEach(function (pp) {
                var bs = (pp._b || []).slice().sort(function (a, c) { return (orderT[a.status] || 2) - (orderT[c.status] || 2); });
                if (!bs.length) return;
                LT.push('', '■ ' + (pp.name || pp.key) + ' — 카드 ' + bs.length + '장');
                bs.forEach(function (b) {
                    nAll++; if (cnt[b.status] != null) cnt[b.status]++;
                    var days = b.statusAt ? Math.floor((Date.now() - new Date(b.statusAt).getTime()) / 86400000) : null;
                    LT.push('  · [' + (ST_NAME[b.status] || [b.status || '진행 중'])[0] + (b.status === '완료' ? ' — 끝난 일, 남은 일이나 위험으로 쓰지 말 것' : days != null && days >= 0 ? ' ' + days + '일째' : '') + '] ' + (b.title || '(제목 없음)')
                        + (b.due ? ' · 기한 ' + b.due : '') + (b.ask ? ' · 쟁점·요청: ' + String(b.ask).slice(0, 100) : ''));
                });
            });
            var head = '팀원 ' + ppl.length + '명 이슈 카드 ' + nAll + '장 — 막힘 ' + cnt['막힘'] + ' · 결정·요청 ' + cnt['대기'] + ' · 진행 중 ' + cnt['진행'] + ' · 해결 ' + cnt['완료']
                + (failed.length ? ' (못 읽은 사람: ' + failed.join(', ') + ')' : '');
            return { summary: [head].concat(LT).concat(['', '(팀원 카드는 읽기만 — 상태는 그 사람이 바꾼다. 내 카드는 따로: "내 이슈 카드")']).join('\n') };
        }
        if (!_doc) await load();
        if (!_doc) return { summary: _loadErr || '이슈 카드를 읽지 못했다.' };
        var list = (_doc.bundles || []);
        if (!list.length) return { summary: '이슈 카드가 없다(하단 바 "이슈 카드" 에서 만든다).' };
        if (!_tasks) collectTasks(false);
        var t0 = Date.now();
        while ((_scan.busy || !_tasks) && Date.now() - t0 < 20000) await new Promise(function (r) { setTimeout(r, 400); });
        _idx = null;
        var order = { '막힘': 0, '대기': 1, '진행': 2, '완료': 3 };
        var rows = list.map(bundleSummary).sort(function (a, c) { return (order[a.status] - order[c.status]) || ((c.statusDays || 0) - (a.statusDays || 0)); });
        // 🎯 [2026-12-15 실측] "SHUFFLER 4.3 이슈 카드 중 막힌 것" — 9장을 다 늘어놓았다. 질문에 상태·프로젝트 말이 있으면 거른다(못 찾으면 그렇다고)
        var qq = String((args && args.q) || ''), fnote = '', nameMiss = false;
        if (qq) {
            var allN = rows.length, stW = /막힌|막힘|블록/.test(qq) ? '막힘' : /결정|요청/.test(qq) ? '대기' : /해결|완료|닫힌/.test(qq) ? '완료' : /진행\s*중/.test(qq) ? '진행' : '';
            var toks = (qq.match(/[A-Za-z0-9][A-Za-z0-9_\-.]*[A-Za-z0-9]|[A-Za-z]{2,}/g) || []).filter(function (w) { return /[A-Za-z]/.test(w) ? w.length >= 2 : true; }).filter(function (w) { return !/^(jira|card|issue)$/i.test(w); }).map(function (w) { return w.toLowerCase().replace(/[^a-z0-9.]/g, ''); });
            var all0 = rows; if (toks.length) rows = rows.filter(function (s) { var h = (s.projs.join(' ') + ' ' + (s.b.title || '')).toLowerCase().replace(/[^a-z0-9.]/g, ''); return toks.every(function (w) { return h.indexOf(w.replace(/[^a-z0-9.]/g, '')) >= 0; }); });
            // 🧭 [2026-12-28 실측] 카드의 프로젝트는 파일 이름인데 화면 이름(고객>제품>자리)으로 물으면 '0장' 이라 답해, 막힌 카드가 있는데 보고서에 없다고 적혔다 → 이름을 파일로 풀어 다시 찾고, 못 풀면 없다고 하지 않는다
            if (toks.length && !rows.length) {
                var fs9 = []; try { fs9 = (((window._qaSourcesFor && await window._qaSourcesFor(qq)) || {}).srcs || []).filter(function (x) { var h = String(x.label || '').toLowerCase().replace(/[^a-z0-9.]/g, ''); return toks.some(function (w) { return h.indexOf(w) >= 0; }); }).map(function (x) { return x.file; }); } catch (e) { fs9 = []; }
                if (fs9.length) rows = all0.filter(function (x) { return x.projs.some(function (z) { return fs9.indexOf(z) >= 0; }); });
                else { rows = all0; nameMiss = true; }
            }
            var otherSt = stW ? rows.filter(function (s) { return s.status !== stW; }) : [];
            if (stW) rows = rows.filter(function (s) { return s.status === stW; });
            if (stW || toks.length) fnote = ' — 전체 ' + allN + '장 중 ' + (toks.length ? '"' + toks.join(' ') + '" ' : '') + (stW ? (ST_NAME[stW] || [stW])[0] + ' ' : '') + '조건에 맞는 것' + (rows.length ? '' : ' 없음')
                + (nameMiss ? '\n⚠️ 물은 이름과 맞는 카드 이름을 찾지 못해 다른 프로젝트 것까지 보여 준다 — 이 프로젝트에 카드가 없다는 뜻이 아니다.' : '')
                + (otherSt.length ? '\n(참고: 그 프로젝트의 다른 상태 카드 ' + otherSt.length + '장 — ' + otherSt.map(function (s) { return (s.b.title || '(제목 없음)') + ' [' + (ST_NAME[s.status] || [s.status])[0] + (s.statusDays != null ? ' ' + s.statusDays + '일째' : '') + ']'; }).join(', ') + ')' : '');
        }
        var L = ['내 이슈 카드 ' + rows.length + '장' + fnote + (_scan.busy ? ' (업무 모으는 중 — 업무 수는 일부)' : '')];
        rows.forEach(function (s) {
            var b = s.b, notes = Array.isArray(b.notes) ? b.notes : [];
            var lastNote = notes.length ? notes[notes.length - 1] : null;
            L.push('', '■ ' + (b.title || '(제목 없음)') + ' — ' + (ST_NAME[s.status] || [s.status])[0] + (s.statusDays != null ? ' ' + s.statusDays + '일째' : '')
                   + (b.due ? ' · 기한 ' + b.due + (s.overdue ? '(지남)' : (s.dLeft != null ? '(D-' + s.dLeft + ')' : '')) : '')
                   + ' · 업무 ' + s.mem.length + '건' + (s.blocked ? ' · 막힌 업무 ' + s.blocked : '') + (s.staleDays != null ? ' · 마지막 움직임 ' + s.staleDays + '일 전' : '')
                   + (s.projs.length ? ' · ' + s.projs.slice(0, 3).join(', ') : '') + ((b.jira || []).length ? ' · JIRA ' + b.jira.join(',') : ''));
            if (b.ask) L.push('  쟁점·요청: ' + String(b.ask).slice(0, 160));
            if (lastNote) L.push('  최근 의견(' + (lastNote.at || lastNote.date || '') + '): ' + String(lastNote.text || lastNote.t || lastNote).slice(0, 160));
            if (s.lastTodo) L.push('  최근 할 일: ' + String(s.lastTodo).slice(0, 140));
            if (b.story && b.story.text) L.push('  AI 요약: ' + String(b.story.text).slice(0, 200));
        });
        L.push('', '(이슈 카드 보드와 같은 계산. 막힘·결정·요청이 먼저, 그 상태로 오래된 순. 보드 그림은 답 아래 따로 붙는다.)');
        // 🎯 [2026-12-08 사용자 요청 "이슈카드도 그림 도표 형태로"] 보드 그림(js/101) — 같은 rows 로, 상태별 칸
        var viz = null;
        if (window._qaViz && window._qaViz.board) {
            var COL = { '막힘': '#e03131', '대기': '#e8a33d', '진행': 'var(--ui-accent, #00707d)', '완료': '#5a9e4b' };
            viz = window._qaViz.board({ title: '내 이슈 카드 ' + rows.length + '장 — 상태별',
                cols: ['막힘', '대기', '진행', '완료'].map(function (st) {
                    return { name: (ST_NAME[st] || [st])[0], color: COL[st], cards: rows.filter(function (s) { return s.status === st; }).map(function (s) {
                        var b = s.b;
                        return { id: b.id, title: b.title || '(제목 없음)',
                                 line: [s.statusDays != null ? s.statusDays + '일째' : '', s.staleDays != null ? '마지막 움직임 ' + s.staleDays + '일 전' : '', (b.jira || []).length ? 'JIRA ' + b.jira.slice(0, 2).join(',') : ''].filter(Boolean).join(' · '),
                                 warn: b.due ? (s.overdue ? '기한 지남 ' + b.due : (s.dLeft != null && s.dLeft <= 7 ? '기한 D-' + s.dLeft : '')) : '',
                                 meter: { blocked: s.blocked || 0, total: s.mem.length } };
                    }) };
                }) });
        }
        return { count: rows.length, summary: L.join('\n'), visual: viz ? { html: viz } : null };
    };

    // 🗂 업무 플래너 상황판(js/112)이 읽는 카드 요약 — 보드와 같은 bundleSummary, 읽기만. 업무 모으기가 덜 끝났으면 `scanning`.
    window.wbSummaries = async function (waitMs, who) {   // who = 팀원 계정(읽기만), 없으면 내 카드
        var doc = null;
        if (who) {
            try { var x = await window.nasAppFile.get(relOf(who), { json: true }); doc = (x && Array.isArray(x.bundles)) ? hideAuto(x) : { bundles: [] }; }
            catch (e) { return { error: T('그 사람 카드를 읽지 못했습니다: ', 'Could not read: ') + e.message }; }
        } else {
            if (!_doc) await load();
            if (!_doc) return { error: _loadErr || T('이슈 카드를 읽지 못했습니다.', 'Could not read issue cards.') };
            dropBlank(isOpen() && !_board ? _sel : null);   // 상황판에 '(제목 없음)' 이 안 뜨게
            doc = _doc;
        }
        if (!(doc.bundles || []).length) return { rows: [] };
        // 그 사람 프로젝트가 내 것이 아닐 수 있다 — 팀 프로젝트까지 모은다
        if (who && _scope !== 'team') { _scope = 'team'; collectTasks(true); }
        else if (!_scan.busy) collectTasks(false);   // 새것이면 바로 돌아온다
        var t0 = Date.now(), limit = waitMs == null ? 20000 : waitMs;
        while ((_scan.busy || !_tasks) && Date.now() - t0 < limit) await new Promise(function (r) { setTimeout(r, 300); });
        _idx = null;
        return { scanning: !!(_scan.busy || !_tasks), rows: doc.bundles.map(bundleSummary).map(function (s) {
            return { id: s.b.id, title: s.b.title || T('(제목 없음)', '(untitled)'), status: s.status, statusDays: s.statusDays,
                     staleDays: s.staleDays, due: s.b.due || '', overdue: s.overdue, dLeft: s.dLeft, count: s.mem.length, blocked: s.blocked, lastType: s.lastType, lastTodo: s.lastTodo, lastAt: s.last || 0,
                     // 상황판 ▸ 순환 고리 — 프로젝트마다 가장 최근 업무(간트로 갈 줄)
                     lastTask: s.mem.reduce(function (o, m) { if (m.t.n) o[m.t.p] = m.t.n; return o; }, {}),
                     // 주간 정리(js/114)용 — 프로젝트 거르기·이번 주 해결·쟁점
                     projs: s.projs.concat((s.b.keyProjects || []).filter(function (p) { return s.projs.indexOf(p) < 0; })), ask: s.b.ask || '', statusDate: s.b.statusAt ? ymdOf(Date.parse(s.b.statusAt)) : '',
                     // 손대지 않은 JIRA 자동 카드의 이슈 번호 — 상황판(js/112)은 '내 JIRA' 칸에 보이므로 뺀다
                     autoKey: (s.b.auto === 'jira' && s.status === '진행' && !s.b.ask && !s.b.due && !(s.b.include || []).length
                               && !(s.b.exclude || []).length && (s.b.keys || []).length <= 1) ? String((s.b.jira || [])[0] || '') : '' };
        }) };
    };

    // 🎯 보드 — 상태별 칸(볼 상태는 위에서 고른다), 내 카드 또는 팀 전체. (마일스톤별 보기는 2026-12-03 삭제)
    //    팀장이 회의에서 "막힌 것·결정 요청한 것" 부터 보게 하는 화면 — 카드마다 최근 의견, 그 상태로 며칠째, 정체 일수, 막힌 업무 수가 보인다.
    //    ⚠️ 새로 판정하지 않는다 — 숫자는 전부 bundleSummary(= membersOf 같은 판정). 팀 전체는 팀원 카드 파일을 읽기만 한다.
    var _boardTeam = false, _teamDocs = null, _teamBusy = false;
    // 🚦 [2026-12-03 사용자 요청] 보드에서 볼 상태 고르기 — 처음엔 막힘·결정·요청·진행 중(2026-12-15), 바꾼 선택은 이 PC 에 기억
    var BOARD_ST_KEY = 'gantt_wb_boardst_v2';
    var _boardSt = (function () {
        try {   // 옛 기억(v1)은 한 번만 옮긴다 — 고른 상태는 그대로 두고 '진행 중' 을 켠다
            var o = localStorage.getItem('gantt_wb_boardst_v1'), ov = o && JSON.parse(o);
            if (Array.isArray(ov) && !localStorage.getItem(BOARD_ST_KEY)) localStorage.setItem(BOARD_ST_KEY, JSON.stringify(ov.indexOf('진행') < 0 ? ov.concat('진행') : ov));
            localStorage.removeItem('gantt_wb_boardst_v1');
        } catch (e) { /* 못 옮기면 기본값 */ }
        try { var v = JSON.parse(localStorage.getItem(BOARD_ST_KEY)); if (Array.isArray(v)) return v.filter(function (x) { return STATUSES.indexOf(x) >= 0; }); } catch (e) { /* 기본값 */ }
        return P.board.defaultStatuses.slice();
    })();
    function shownSums(sums) { return sums.filter(function (x) { return _boardSt.indexOf(x.status) >= 0; }); }
    window._wbBoardSt = function (v) {
        var i = _boardSt.indexOf(v); if (i >= 0) _boardSt.splice(i, 1); else if (STATUSES.indexOf(v) >= 0) _boardSt.push(v);
        try { localStorage.setItem(BOARD_ST_KEY, JSON.stringify(_boardSt)); } catch (e) { /* 기억 못 해도 쓸 수 있다 */ }
        paint();
    };
    function boardEntries() {
        var out = [];
        if (_boardTeam && _teamDocs) {
            _teamDocs.forEach(function (d) { ((d.doc && d.doc.bundles) || []).forEach(function (b) { out.push({ b: b, key: d.key, name: d.name, mine: d.mine }); }); });
        } else {
            ((shownDoc() && shownDoc().bundles) || []).forEach(function (b) { out.push({ b: b, key: _who || myKey(), name: _who ? whoName() : '', mine: !_who }); });
        }
        return out;
    }
    function boardSums() {
        return boardEntries().map(function (e) {
            var s = bundleSummary(e.b); s.ownerKey = e.key; s.ownerName = e.name; s.mine = e.mine; return s;
        }).filter(function (s) {
            return !_boardProj || s.projs.indexOf(_boardProj) >= 0 || ((s.b.rule || {}).projects || []).indexOf(_boardProj) >= 0 || (s.b.keyProjects || []).indexOf(_boardProj) >= 0;
        });
    }
    /** 팀 전체 — 팀원 카드 파일을 읽어 둔다(읽기만). 팀원 카드의 업무 수·막힌 일을 세려면 팀 프로젝트까지 모아야 한다(한 번). */
    async function loadTeamDocs() {
        if (_teamBusy) return;
        _teamBusy = true; paint();
        try {
            if (!_doc) await load();
            if (!_people) await loadPeople();
            var list = [{ key: myKey(), name: T('나', 'Me'), mine: true, doc: _doc }].concat((_people || []).map(function (p) { return { key: p.key, name: p.name, mine: false, doc: null }; }));
            await Promise.all(list.map(async function (d) {
                if (d.mine) return;
                try { var x = await window.nasAppFile.get(relOf(d.key), { json: true }); d.doc = (x && Array.isArray(x.bundles)) ? hideAuto(x) : { bundles: [] }; }
                catch (e) { d.doc = { bundles: [] }; d.err = true; }
            }));
            _teamDocs = list;
            if (_scope !== 'team') { _scope = 'team'; collectTasks(true); }
        } finally { _teamBusy = false; paint(); }
    }
    function dueHtml(s) {
        if (!s.b.due) return '';
        var txt = s.status === '완료' ? '~' + s.b.due.slice(5) : s.overdue ? T(-s.dLeft + '일 지남', -s.dLeft + 'd over') : (s.dLeft === 0 ? T('오늘', 'today') : 'D-' + s.dLeft);
        return '<span title="' + esc(T('기한 ', 'Due ') + s.b.due) + '" style="font-size:11px; font-weight:bold; color:' + (s.overdue ? '#e03131' : '#888') + ';">⏱ ' + esc(txt) + '</span>';
    }
    function jiraMiniHtml(keys) {
        return (keys || []).map(function (k) {
            var c = _jira[k] || {}, col = jiraStatusColor(c.status);
            return '<span title="' + esc(c.ok ? c.summary : k) + '" style="font-size:10.5px; border:1px solid #c5d6ea; border-radius:8px; padding:0 5px; white-space:nowrap; color:#1971c2;">' + esc(k) +
                (c.ok ? ' <span style="background:' + col[0] + '; color:' + col[1] + '; border-radius:6px; padding:0 4px;">' + esc(c.status) + '</span>' : '') + '</span>';
        }).join(' ');
    }
    // 🏷 [2026-12-04 사용자 요청] 카드의 프로젝트·담당자를 색 칩으로 — 같은 이름은 늘 같은 색(이름 해시), 색 목록은 데이터.
    //    담당자 = 채운 칩(👤), 프로젝트 = 흰 바탕 + 색 테두리(누르면 그 프로젝트로 거르기) — 색이 겹쳐도 모양으로 갈린다.
    var CHIP_COLORS = [['#e7f5ff', '#1864ab', '#a5d8ff'], ['#ebfbee', '#2b8a3e', '#b2f2bb'], ['#fff4e6', '#d9480f', '#ffd8a8'], ['#f3f0ff', '#5f3dc4', '#d0bfff'],
                       ['#fff0f6', '#a61e4d', '#fcc2d7'], ['#e3fafc', '#0b7285', '#99e9f2'], ['#fff9db', '#a86b00', '#ffe066'], ['#f8f0fc', '#862e9c', '#eebefa'],
                       ['#f4fce3', '#5c940d', '#d8f5a2'], ['#edf2ff', '#364fc7', '#bac8ff'], ['#e6fcf5', '#087f5b', '#96f2d7'], ['#f1f3f5', '#495057', '#ced4da']];
    // 🎨 [2026-12-17 사용자 요청 "프로젝트 마다 칩 색상 구분"] 프로젝트 칩(`proj:이름`)은 이름 해시가 아니라 **처음 본 순서대로 서로 다른 색**을 준다 —
    //    해시였을 땐 세 프로젝트가 모두 초록·청록 계열로 걸려 한눈에 안 갈렸다(12색에 3개가 1/144 도 아니게 비슷한 색에 몰림). 순서는 파랑·주황·보라·분홍처럼 **이웃 색이 멀게** 늘어놓았다.
    //    이 PC 에 기억(`gantt_proj_chip_v1`)해 새로고침해도 같은 프로젝트는 같은 색 — 상황판·이슈 카드가 같은 함수(`_wbChipColor`)라 어디서나 같다.
    var PROJ_CHIP_ORDER = [0, 2, 3, 4, 1, 6, 5, 7, 9, 8, 10, 11], PROJ_CHIP_KEY = 'gantt_proj_chip_v1', _projReg = null;
    function projChipColor(name) {
        if (!_projReg) { try { _projReg = JSON.parse(localStorage.getItem(PROJ_CHIP_KEY) || '{}') || {}; } catch (e) { _projReg = {}; } }
        if (!Object.prototype.hasOwnProperty.call(_projReg, name)) {
            _projReg[name] = Object.keys(_projReg).length;
            try { localStorage.setItem(PROJ_CHIP_KEY, JSON.stringify(_projReg)); } catch (e) { /* 용량 문제는 무시 */ }
        }
        return CHIP_COLORS[PROJ_CHIP_ORDER[_projReg[name] % PROJ_CHIP_ORDER.length]];
    }
    function chipColor(name) { var h = 2166136261, t = String(name || ''); if (t.indexOf('proj:') === 0) return projChipColor(t.slice(5)); for (var i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return CHIP_COLORS[h % CHIP_COLORS.length]; }
    function chipHtml(text, tip, kind, onclick) {
        var c = chipColor(kind + ':' + text);
        return '<span data-wb-chip="' + kind + '" title="' + esc(tip) + '"' + (onclick ? ' onclick="event.stopPropagation(); ' + onclick + '"' : '') +
            ' style="display:inline-flex; align-items:center; gap:2px; font-size:10.5px; line-height:16px; padding:0 7px; border-radius:8px; white-space:nowrap; max-width:100%; overflow:hidden; text-overflow:ellipsis; background:' + (kind === 'who' ? c[0] : '#fff') + '; color:' + c[1] + '; border:1px solid ' + (kind === 'who' ? c[2] : c[1]) + ';' + (onclick ? ' cursor:pointer;' : '') + '">' + esc(text) + '</span>';
    }
    window._wbChipColor = chipColor;
    function cardHtml(s) {
        var b = s.b, st = s.status, open = (st !== '완료');
        var stale = open && s.staleDays != null && s.staleDays > P.card.staleDays;
        var meta = [];
        if (open && s.statusDays != null && s.statusDays >= 1 && (st === '막힘' || st === '대기')) meta.push('<b style="color:' + (st === '막힘' ? '#c92a2a' : '#8b5a00') + ';" title="' + esc(T('이 상태로 바뀐 지', 'In this state for')) + '">' + esc(T(s.statusDays + '일째', s.statusDays + 'd')) + '</b>');
        meta.push('<span>' + esc(T('업무 ', '') + s.mem.length + T('건', ' tasks')) + '</span>');
        var projChips = s.projs.slice(0, 2).map(function (p) {
            return chipHtml(p, T('프로젝트 — 눌러서 이 프로젝트 카드만 보기', 'Project — click to filter') + '\n' + p, 'proj', "window._wbBoardProj(" + JSON.stringify(p).replace(/"/g, '&quot;') + ")");
        }).join('') + (s.projs.length > 2 ? '<span title="' + esc(s.projs.slice(2).join('\n')) + '" style="font-size:10.5px; color:#888;">' + esc(T('외 ' + (s.projs.length - 2), '+' + (s.projs.length - 2))) + '</span>' : '');
        if (s.last) meta.push('<span' + (stale ? ' style="color:#e8590c; font-weight:bold;" title="' + esc(T('업무가 마지막으로 움직인 지 ' + s.staleDays + '일', 'No task activity for ' + s.staleDays + ' days')) + '"' : '') + '>' + esc((stale ? '⏳ ' + T(s.staleDays + '일 정체', s.staleDays + 'd idle') : T('최근 ', 'last ') + ymdOf(s.last).slice(5))) + '</span>');
        var due = dueHtml(s); if (due) meta.push(due);
        return '<div data-wb-card="' + esc(b.id) + '" onclick="window._wbBoardOpen(\'' + esc(b.id) + '\', \'' + esc(s.ownerKey || '') + '\')" title="' + esc(T('눌러서 이 카드 열기', 'Open this card')) + '" style="cursor:pointer; background:#fff; border:1px solid var(--ui-cell-line, #dde3ea); border-left:3px solid ' + (ST_COL[st] || ST_COL['진행'])[1] + '; border-radius:6px; padding:7px 8px; margin-bottom:6px;' + (st === '완료' ? ' opacity:.75;' : '') + '">' +
            '<div style="display:flex; gap:4px; align-items:flex-start;"><b style="flex:1; min-width:0; font-size:12.5px; color:var(--ui-accent, #2c5f8a); word-break:break-all;">' + esc(b.title || T('(이름 없음)', '(untitled)')) + '</b>' +
              '</div>' +
            ((projChips || (_boardTeam && s.ownerName)) ? '<div style="margin-top:4px; display:flex; gap:3px; flex-wrap:wrap; align-items:center;">' +
              (_boardTeam && s.ownerName ? chipHtml('👤 ' + s.ownerName, T('이 카드를 만든 사람', 'Owner'), 'who') : '') + projChips + '</div>' : '') +
            (notesOf(b).length ? '<div data-wb-cardnote title="' + esc(notesOf(b).map(function (n) { return (noteDay(n.at) + ' ' + n.text).trim(); }).join('\n')) + '" style="margin-top:4px; font-size:11.5px; color:#333; background:#fff8e6; border-left:3px solid #f0a020; padding:2px 6px; border-radius:3px; display:-webkit-box; -webkit-line-clamp:2; -webkit-box-orient:vertical; overflow:hidden;">💬 ' + (notesOf(b).length > 1 ? '<b>' + notesOf(b).length + '</b> · ' : '') + esc(notesOf(b)[notesOf(b).length - 1].text) + '</div>' : '') +
            '<div style="font-size:11px; color:#888; margin-top:4px; display:flex; gap:6px; flex-wrap:wrap; align-items:center;">' + meta.join('') + '</div>' +
            (s.blocked ? '<div style="font-size:11px; color:#b1432f; margin-top:3px;">⚠️ ' + esc(T('업무에 막힌 일 ' + s.blocked + '건', s.blocked + ' blocked task(s)')) + '</div>' : '') +
            (s.lastTodo ? '<div style="font-size:11px; color:#1971c2; margin-top:2px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;" title="' + esc(s.lastTodo) + '">To do: ' + esc(s.lastTodo) + '</div>' : '') +
            ((b.jira || []).length ? '<div style="margin-top:4px; display:flex; gap:3px; flex-wrap:wrap;">' + jiraMiniHtml(b.jira) + '</div>' : '') +
            '</div>';
    }
    function boardHtml() {
        var sums = boardSums();
        var allKeys = []; sums.forEach(function (s) { (s.b.jira || []).forEach(function (k) { if (allKeys.indexOf(k) < 0) allKeys.push(k); }); });
        if (allKeys.length) jiraLoad(allKeys);
        var projOpts = {};
        boardEntries().forEach(function (e) { bundleSummary(e.b).projs.forEach(function (p) { projOpts[p] = 1; }); ((e.b.rule || {}).projects || []).concat(e.b.keyProjects || []).forEach(function (p) { projOpts[p] = 1; }); });
        var finding = qTokens().length > 0, vis = visibleSums(sums);
        if (finding) _findCount = vis.length + ' / ' + sums.length;
        var colDefs = STATUSES.filter(function (v) { return finding ? vis.some(function (x) { return x.status === v; }) : _boardSt.indexOf(v) >= 0; }).map(function (v) {
            var items = vis.filter(function (x) { return x.status === v; });
            items.sort(function (a, c) {   // 막힘·결정요청은 오래된 것부터(가장 오래 못 푼 것), 나머지는 기한 가까운 순, 해결은 최근 것 위로
                if (v === '막힘' || v === '대기') { var x = a.statusDays == null ? -1 : a.statusDays, y = c.statusDays == null ? -1 : c.statusDays; return y - x; }
                if (v === '완료') return (c.last || 0) - (a.last || 0);
                var d1 = a.b.due || '9999', d2 = c.b.due || '9999'; return d1 < d2 ? -1 : d1 > d2 ? 1 : 0;
            });
            return { key: v, title: stName(v), color: (ST_COL[v] || ST_COL['진행'])[1], items: items };
        });
        var colHtml = colDefs.map(function (c) {
            return '<div data-wb-col="' + esc(c.key) + '" style="flex:1 1 0; min-width:170px; background:var(--ui-zebra, #f4f8f9); border-radius:6px; padding:6px; display:flex; flex-direction:column; min-height:0;">' +
                '<div style="font-weight:bold; font-size:12.5px; color:' + c.color + '; padding:2px 4px 6px; display:flex; gap:6px; align-items:center;">' + esc(c.title) +
                  ' <span style="font-weight:normal; color:#888; font-size:11px;">' + c.items.length + '</span></div>' +
                '<div style="flex:1 1 auto; min-height:0; overflow-y:auto;">' + (c.items.map(function (x) { return cardHtml(x); }).join('') || '<div style="color:#bbb; font-size:11px; text-align:center; padding:12px 0;">—</div>') + '</div></div>';
        }).join('');
        var nOver = sums.filter(function (x) { return x.overdue; }).length;
        // 거르기 줄 — paint() 가 맨 위 줄(보드·카드·＋ 옆)로 옮긴다. display:contents 라 단추들이 그 줄에 바로 이어진다
        return '<div id="wb-board-bar" style="display:contents;">' + SEP +
              STATUSES.map(function (v) {
                var on = _boardSt.indexOf(v) >= 0, n = sums.filter(function (x) { return x.status === v; }).length;
                return '<button data-wb-st="' + v + '" aria-pressed="' + on + '" onclick="window._wbBoardSt(\'' + v + '\')" title="' + esc(T('눌러서 보이기/숨기기', 'Show / hide')) + '" style="' + pill(on) + '">' + esc(stName(v)) + ' <b style="color:' + (on ? 'inherit' : (ST_COL[v] || ST_COL['진행'])[1]) + ';">' + n + '</b></button>';
              }).join('') + SEP +
              '<button onclick="window._wbBoardTeam(false)" style="' + pill(!_boardTeam) + '">' + esc(T('내 카드', 'Mine')) + '</button>' +
              '<button onclick="window._wbBoardTeam(true)" title="' + esc(T('팀원 카드까지 한 판에(읽기 전용) — 팀원 카드를 누르면 그 사람 카드로 열린다', 'Everyone\'s cards (read-only)')) + '" style="' + pill(_boardTeam) + '">' + esc(T('팀 전체', 'Team')) + '</button>' + SEP +
              '<select onchange="window._wbBoardProj(this.value)" title="' + esc(T('이 프로젝트 업무가 든 카드만', 'Cards with tasks in this project')) + '" style="' + selSt(!!_boardProj) + '">' +
                '<option value="">' + esc(T('프로젝트 전체', 'All projects')) + '</option>' +
                Object.keys(projOpts).sort().map(function (p) { return '<option value="' + esc(p) + '"' + (p === _boardProj ? ' selected' : '') + '>' + esc(p) + '</option>'; }).join('') + '</select>' +
              '<span style="font-size:11px; color:#888;">' + esc(T('카드 ', '') + vis.length + '/' + sums.length + T('개', ' cards')) + '</span>' +
              (finding ? '<span data-wb-finding style="font-size:11px; color:#e8590c;">' + esc(T('검색 중 — 상태 구분 없이', 'Searching — all statuses')) + '</span>' : '') +
              (nOver ? '<span style="font-size:11px; color:#e03131; font-weight:bold;">' + esc(T('기한 지남 ' + nOver, nOver + ' overdue')) + '</span>' : '') +
              (_teamBusy ? '<span style="font-size:11px; color:#888;">⏳ ' + esc(T('팀원 카드를 읽는 중…', 'Reading…')) + '</span>' : '') +
              '<span id="wb-scan" style="font-size:11px; color:#888; margin-left:6px;">' + esc(scanText()) + '</span>' +
              // 줄이 바뀌어도 엑셀은 늘 오른쪽 끝(빈칸 늘리기 대신 margin-left:auto)
              '<button onclick="window._wbExcel(\'all\')" title="' + esc(T('보이는 카드를 엑셀 리포트로(요약 + 업무)', 'Excel report of the cards shown')) + '" style="' + btnSt() + ' margin-left:auto;">📊 ' + esc(T('엑셀', 'Excel')) + '</button>' +
            '</div>' +
            ((finding ? vis.length : (vis.length || (sums.length && _boardSt.length))) ? '<div id="wb-board" style="flex:1 1 auto; min-height:0; display:flex; gap:8px; overflow-x:auto;">' + colHtml + '</div>'
                         : '<div style="color:#999; font-size:12.5px; padding:24px 10px; text-align:center;">' + esc(_boardTeam && _teamBusy ? T('읽는 중…', 'Reading…') : finding && sums.length ? T('검색에 맞는 카드가 없습니다.', 'No cards match.') : sums.length ? T('위에서 볼 상태를 눌러 주세요.', 'Pick a status above.') : _boardProj ? T('이 프로젝트 업무가 든 카드가 없습니다.', 'No cards for this project.') : T('카드가 없습니다.', 'No cards.')) + '</div>');
    }
    window._wbBoard = function () {
        if (!_board) leaveCard(null);
        _board = !_board; _linkFor = null; _barAt = null; _blkAt = null;
        if (!_board && !cur()) { var bs = (shownDoc() && shownDoc().bundles) || []; _sel = bs[0] ? bs[0].id : null; }
        paint();
    };
    window._wbBoardProj = function (p) { _boardProj = String(p || ''); paint(); };
    window._wbBoardTeam = function (on) { _boardTeam = !!on; if (_boardTeam) loadTeamDocs(); else paint(); };
    /** 카드를 누르면 그 카드 화면으로 — 팀원 카드면 그 사람 카드(읽기 전용)로 열고 그 카드를 고른다. */
    window._wbBoardOpen = async function (id, ownerKey) {
        _fromBoard = true; _board = false; _linkFor = null;
        var mine = !ownerKey || String(ownerKey).toLowerCase() === String(myKey() || '').toLowerCase();
        if (!mine) await window._wbWho(ownerKey); else if (_who) await window._wbWho('');
        _sel = id; paint();
    };

    // ── 📊 엑셀 리포트 — ① 카드 요약 ② 전개 요약 ③ 업무(카드·날짜순) ④ 흐름. 화면 보드와 같은 bundleSummary · 화면 전개 요약과 같은 storyOf ──
    window._wbExcel = async function (scope) {
        if (typeof XLSX === 'undefined') { toast(T('엑셀 라이브러리를 못 불러왔습니다.', 'Excel library not loaded.'), 'error'); return false; }
        if (_scan.busy || !_tasks) { toast(T('업무를 모으는 중입니다 — 끝나면 다시 눌러 주세요.', 'Still gathering tasks — try again shortly.'), 'warning'); return false; }
        var sums = scope === 'one' ? (cur() ? [bundleSummary(cur())] : []) : visibleSums(boardSums());
        if (!sums.length) { toast(T('내보낼 카드가 없습니다.', 'No cards to export.'), 'warning'); return false; }
        var keys = []; sums.forEach(function (s) { (s.b.jira || []).forEach(function (k) { if (keys.indexOf(k) < 0) keys.push(k); }); });
        if (keys.length) { try { await jiraLoad(keys); } catch (e) { /* 번호만 적는다 */ } }
        // 📔 흐름 시트용 일일보고(화면 전개 요약과 같은 것 — 보는 사람 것, 최근 P.flowMonths 달). 이미 읽었으면 그대로.
        var flowNote = '';
        if (!_flowDaily) { try { await ensureFlowDaily(); } catch (e) { flowNote = e.message; } }
        sums.sort(function (a, c) { return STATUSES.indexOf(a.status) - STATUSES.indexOf(c.status) || String(a.b.title || '').localeCompare(String(c.b.title || '')); });
        var en = window._currentLang === 'en';
        try {
            var role = function (k, fb) { try { return (window._cpXlsxRole && window._cpXlsxRole(k)) || fb; } catch (e) { return fb; } };
            var line = { style: 'thin', color: { rgb: role('border', 'CFE3E5') } };
            var box = { top: line, bottom: line, left: line, right: line };
            var styleSheet = function (ws, aoa, ncol, zb, wrapCols, centerCols, boldCols, redCells) {
                for (var ri = 0; ri < aoa.length; ri++) for (var ci = 0; ci < ncol; ci++) {
                    var ref = XLSX.utils.encode_cell({ r: ri, c: ci });
                    if (!ws[ref]) ws[ref] = { t: 's', v: '' };
                    ws[ref].s = ri === 0
                        ? { font: { bold: true, color: { rgb: role('darkText', '00707D') } }, fill: { patternType: 'solid', fgColor: { rgb: role('headerTint', 'EEF6F7') } }, alignment: { horizontal: 'center', vertical: 'center', wrapText: true }, border: box }
                        : { font: { bold: boldCols.indexOf(ci) >= 0, color: redCells[ri + ':' + ci] ? { rgb: 'E03131' } : undefined }, border: box,
                            fill: zb[ri] ? { patternType: 'solid', fgColor: { rgb: role('zebraB', 'E8F2F3') } } : undefined,
                            alignment: { vertical: 'top', wrapText: wrapCols.indexOf(ci) >= 0, horizontal: centerCols.indexOf(ci) >= 0 ? 'center' : 'left' } };
                }
                ws['!freeze'] = { xSplit: 0, ySplit: 1 };
            };
            var stLabel = function (s) { return window._ganttStatusLabel ? window._ganttStatusLabel(s) : s; };
            var jiraTxt = function (b) { return (b.jira || []).map(function (k) { var c = _jira[k] || {}; return k + (c.ok ? ' (' + c.status + ')' : ''); }).join('\n'); };
            // ① 카드 요약
            var h1 = en ? ['Milestone', 'Card', 'Status', 'Notes', 'Due', 'Tasks', 'Projects', 'Last activity', 'Blocked', 'Latest To do', 'JIRA', 'Owner']
                        : ['마일스톤', '카드', '상태', '의견', '기한', '업무 수', '프로젝트', '최근 활동', '막힌 일', '마지막 To do', 'JIRA', '담당'];
            var a1 = [h1], z1 = [false], red1 = {};
            sums.forEach(function (s, i) {
                a1.push([s.ms || '', s.b.title || '', stName(s.status) + (s.statusDays >= 1 && (s.status === '막힘' || s.status === '대기') ? ' ' + (en ? s.statusDays + 'd' : s.statusDays + '일째') : ''), notesOf(s.b).map(function (n) { return (noteDay(n.at) + ' ' + n.text).trim(); }).join('\n'), (s.b.due || '') + (s.overdue ? (en ? ' (over)' : ' (지남)') : ''),
                         s.mem.length, s.projs.join('\n'), s.last ? ymdOf(s.last) : '', s.blocked || '', s.lastTodo, jiraTxt(s.b), s.ownerName || '']);
                z1.push(i % 2 === 1);
                if (s.overdue) red1[(i + 1) + ':4'] = 1;
                if (s.blocked || s.status === '막힘') red1[(i + 1) + ':8'] = 1;
            });
            var ws1 = XLSX.utils.aoa_to_sheet(a1);
            ws1['!cols'] = [10, 28, 12, 34, 13, 7, 22, 11, 7, 34, 22, 10].map(function (w) { return { wch: w }; });
            styleSheet(ws1, a1, h1.length, z1, [1, 3, 6, 9, 10], [0, 2, 4, 5, 7, 8, 11], [1], red1);
            // ② 업무 — 카드마다 날짜순(한 업무가 두 카드에 들면 두 번 나온다)
            var whyTxt = function (w) { var k = w.split(':')[0]; return k === 'rule' ? (en ? 'rule' : '조건') : k === 'key' ? (en ? 'keyword ' : '키워드 ') + w.slice(4) : k === 'thread' ? (en ? 'same mail' : '같은 메일') : k === 'manual' ? (en ? 'manual' : '직접') : k === 'code' ? w.slice(5) : k === 'jira' ? w.slice(5) : w; };
            var h2 = en ? ['Card', 'Milestone', 'Date', 'Stage', 'Role', 'Project', 'Task', 'Kind', 'Summary', 'To do', 'Blocked', 'Status', 'Why']
                        : ['카드', '마일스톤', '날짜', '단계', '구분', '프로젝트', '업무', '종류', '핵심내용', 'To do', '막힌 일', '현황', '근거'];
            var a2 = [h2], z2 = [false];
            sums.forEach(function (s, i) {
                s.mem.forEach(function (m) {
                    var t = m.t;
                    a2.push([s.b.title || '', s.ms || '', ymdOf(t.date || t.start), t.stage || '', t.cat || '', t.p, t.n, t.kind || '', t.core || '', t.todo || '', t.issue || '', stLabel(t.status || ''), m.why.map(whyTxt).join(', ')]);
                    z2.push(i % 2 === 1);   // 같은 카드끼리 같은 색
                });
            });
            var ws2 = XLSX.utils.aoa_to_sheet(a2);
            ws2['!cols'] = [22, 9, 11, 14, 6, 20, 26, 10, 40, 30, 24, 8, 14].map(function (w) { return { wch: w }; });
            styleSheet(ws2, a2, h2.length, z2, [0, 6, 8, 9, 10], [1, 2, 4, 11], [0, 6], {});
            // ③ 흐름 — 카드마다 날짜순: 메일 업무 + 그 업무에 적은 일일보고(한 일·할 일·막힌 일). 화면 흐름 보기와 같은 flowEvents
            var whoName = _who ? ((_people || []).filter(function (p) { return p.key === _who; })[0] || { name: _who }).name : T('나', 'me');
            var h3 = en ? ['Card', 'Date', 'Source', 'Project', 'Task', 'Done / Summary', 'To do', 'Blocked', 'Status']
                        : ['카드', '날짜', '출처', '프로젝트', '업무', '한 일 · 핵심내용', '할 일 · To do', '막힌 일', '현황'];
            var a3 = [h3], z3 = [false], bold3 = {}, nDaily = 0;
            sums.forEach(function (s, i) {
                flowEvents(s.mem).forEach(function (e) {
                    if (e.kind === 'task') {
                        var t = e.m.t;
                        a3.push([s.b.title || '', e.d || '', (en ? 'Mail' : '메일') + (t.kind ? ' · ' + t.kind : ''), t.p, t.n, t.core || '', t.todo || '', t.issue || '', stLabel(t.status || '')]);
                    } else {
                        var it = e.it; nDaily++;
                        a3.push([s.b.title || '', e.d || '', (en ? 'Daily notes · ' : '일일 노트 · ') + whoName, String(it.project || '').replace(/\.json$/i, ''), it.name || '', it.note || '', it.next || '', it.issue || '', '']);
                        bold3[a3.length - 1] = 1;
                    }
                    z3.push(i % 2 === 1);
                });
            });
            var ws3 = XLSX.utils.aoa_to_sheet(a3);
            ws3['!cols'] = [22, 11, 16, 20, 26, 44, 32, 26, 8].map(function (w) { return { wch: w }; });
            var red3 = {};
            for (var r3 = 1; r3 < a3.length; r3++) { if (a3[r3][7]) red3[r3 + ':7'] = 1; }
            styleSheet(ws3, a3, h3.length, z3, [0, 4, 5, 6, 7], [1, 8], [0], red3);
            // 일일보고 줄은 출처 칸을 초록 글자로(화면 흐름 보기의 📔 와 같은 구분)
            Object.keys(bold3).forEach(function (ri) { var c = ws3[XLSX.utils.encode_cell({ r: +ri, c: 2 })]; if (c && c.s) c.s.font = { bold: true, color: { rgb: '2F9E44' } }; });
            // ④ 전개 요약 (2026-12-01 사용자 요청 "전개 요약도 엑셀 리포트에") — 화면 전개 요약과 **같은 storyOf**(두 벌로 두면 갈라진다).
            //    카드마다: 한눈에 → (보관된 🤖 한 문단) → 주별(대표 줄·조용한 주) → 지금. AI 는 부르지 않는다(보관본만 싣는다).
            var h4 = en ? ['Card', 'Part', 'Period', 'Stage', 'Items', 'Blocked', 'What happened']
                        : ['카드', '구분', '기간', '단계', '건수', '막힌 일', '내용'];
            var a4 = [h4], z4 = [false], red4 = {}, grey4 = {};
            var lineTxt = function (x) {
                return mmdd(x.d) + ' ' + (x.kind === 'task' ? (en ? '[Mail] ' : '[메일] ') : (en ? '[Daily] ' : '[일일 노트] ')) + x.title +
                    (x.issue ? ' — ' + (en ? 'Blocked: ' : '막힘: ') + cut(x.issue, 200) : (x.text || x.todo) ? ' — ' + cut(x.text || x.todo, 200) : '');
            };
            sums.forEach(function (s, i) {
                var st = storyOf(s.b, s.mem), bt = s.b.title || '';
                var push = function (row, red, grey) { a4.push(row); z4.push(i % 2 === 1); if (red) red4[(a4.length - 1) + ':5'] = 1; if (grey) grey4[a4.length - 1] = 1; };
                if (!st.ev.length) { push([bt, en ? 'Overview' : '한눈에', '', '', 0, '', en ? 'No dated tasks or daily notes.' : '날짜가 있는 업무·일일 노트가 없습니다.'], false, true); return; }
                var nBlk = 0; st.weeks.forEach(function (w) { nBlk += w.blocked; });
                push([bt, en ? 'Overview' : '한눈에', st.first + ' → ' + st.last + ' (' + (daysBetween(st.first, st.last) + 1) + (en ? 'd · ' : '일 · ') + st.weeks.length + (en ? 'wk)' : '주)'),
                      st.stagePath.join(' → '), st.ev.length, nBlk || '',
                      (en ? 'Mail tasks ' + st.nTask + ' · daily ' + st.nDaily : '메일 업무 ' + st.nTask + ' · 일일 노트 ' + st.nDaily) + '\n' + (en ? 'Projects: ' : '프로젝트: ') + st.projs.join(', ') +
                      (st.undated ? '\n' + (en ? st.undated + ' undated skipped' : '날짜 없는 ' + st.undated + '건 뺌') : '')], !!nBlk);
                var sto = s.b.story;
                if (sto && ((sto.lines || []).length || (sto.now || []).length)) {
                    var refs = refsOfStory(sto, st);
                    var deE = function (txt) { return String(txt).replace(/\s*#E(\d+)/g, function (m0, n) { var x = refs[+n]; return x ? ' (' + mmdd(x.d) + ')' : ''; }); };
                    push([bt, en ? 'AI summary' : '🤖 AI 한 문단 요약', atText(sto.at).slice(0, 10), '', '', '',
                          (sto.lines || []).map(deE).join('\n') + ((sto.now || []).length ? '\n▶ ' + (sto.now || []).map(deE).join(' ') : '') +
                          (sto.sig !== st.sig ? '\n' + (en ? '(tasks changed since — regenerate in the app)' : '(그 뒤로 업무가 바뀜 — 앱에서 다시 만들 수 있음)') : '')]);
                }
                var quiet = null;
                var flushQ = function () { if (!quiet) return; push([bt, en ? 'Quiet' : '조용함', mmdd(quiet.from) + '~' + mmdd(quiet.to), '', 0, '', en ? quiet.n + ' quiet week(s)' : quiet.n + '주 조용함'], false, true); quiet = null; };
                st.weeks.forEach(function (w) {
                    if (!w.n) { if (!quiet) quiet = { n: 0, from: w.key }; quiet.n++; quiet.to = w.to; return; }
                    flushQ();
                    push([bt, en ? 'Week' : '주', mmdd(w.key) + '~' + mmdd(w.to), w.shift || w.stage || '', w.n, w.blocked || '',
                          w.picks.map(lineTxt).join('\n') + (w.more ? '\n' + (en ? '+ ' + w.more + ' more (see Flow sheet)' : '+ ' + w.more + '건 더 (흐름 시트)') : '')], !!w.blocked);
                });
                flushQ();
                var n = st.now;
                push([bt, en ? 'Now' : '지금', mmdd(n.last) + (en ? ' (' + n.ago + 'd ago)' : ' (' + n.ago + '일 전)'), n.stage || '', '', n.blocked.length || '',
                      n.status + (n.due ? ' · ' + (en ? 'due ' : '기한 ') + n.due + (n.dLeft != null ? (n.dLeft < 0 ? (en ? ' (' + (-n.dLeft) + 'd over)' : ' (' + (-n.dLeft) + '일 지남)') : (en ? ' (' + n.dLeft + 'd left)' : ' (' + n.dLeft + '일 남음)')) : '') : '') +
                      n.todo.map(function (x) { return '\n' + (en ? 'To do: ' : '할 일: ') + cut(x.todo, 200) + ' (' + mmdd(x.d) + ' ' + x.title + ')'; }).join('') +
                      n.blocked.map(function (x) { return '\n' + (en ? 'Blocked: ' : '막힌 일: ') + cut(x.issue, 200) + ' (' + mmdd(x.d) + ' ' + x.title + ')'; }).join('')], !!n.blocked.length);
            });
            var ws4 = XLSX.utils.aoa_to_sheet(a4);
            ws4['!cols'] = [22, 10, 22, 14, 6, 7, 80].map(function (w) { return { wch: w }; });
            styleSheet(ws4, a4, h4.length, z4, [0, 2, 3, 6], [1, 4, 5], [0, 1], red4);
            Object.keys(grey4).forEach(function (ri) { var c = ws4[XLSX.utils.encode_cell({ r: +ri, c: 6 })]; if (c && c.s) c.s.font = { color: { rgb: '999999' } }; });
            var wb = XLSX.utils.book_new();
            XLSX.utils.book_append_sheet(wb, ws1, en ? 'Cards' : '카드 요약');
            XLSX.utils.book_append_sheet(wb, ws4, en ? 'Story' : '전개 요약');
            XLSX.utils.book_append_sheet(wb, ws2, en ? 'Tasks' : '업무');
            XLSX.utils.book_append_sheet(wb, ws3, en ? 'Flow' : '흐름');
            var who = _who ? ((_people || []).filter(function (p) { return p.key === _who; })[0] || { name: _who }).name : (myKey() || '');
            var tag = scope === 'one' ? (sums[0].b.title || 'bundle') : (_boardProj || (en ? 'all' : '전체'));
            var fn = (en ? 'WorkBundles_' : '이슈카드_') + String(who + '_' + tag).replace(/[\\/:*?"<>|\s]+/g, '_').slice(0, 60) + '_' + todayYmd().replace(/-/g, '') + '.xlsx';
            XLSX.writeFile(wb, fn);
            toast('📊 ' + T(fn + ' 로 저장했습니다.', 'Saved as ' + fn) +
                (flowNote ? ' ⚠️ ' + T('일일 노트를 못 읽어 흐름 시트엔 메일 업무만: ', 'Daily notess unreadable — flow has mail tasks only: ') + flowNote
                          : T(' (흐름: 일일 노트 ' + nDaily + '줄, 최근 ' + P.flowMonths + '달)', ' (flow: ' + nDaily + ' daily lines)')), flowNote ? 'warning' : 'success', flowNote ? 8000 : undefined);
            return { file: fn, summary: a1, tasks: a2, flow: a3, story: a4 };
        } catch (e) {
            toast('⚠️ ' + T('엑셀 출력 실패: ', 'Excel export failed: ') + e.message, 'error', 8000);
            return false;
        }
    };

    // ── 🎫 JIRA 내 담당 이슈 자동 카드 ─────────────────────────────────────────
    // [2026-12-03 사용자 요청 "내 담당만 / 각 프로젝트 담당자가 열었을때 자동생성"]
    // 프로젝트를 열면 그 프로젝트 코드의 **내(이 PC 에 저장한 JIRA 계정) 미해결 이슈**마다 카드 하나 — 번호가 자동 담기 키워드라 메일이 계속 쌓인다.
    // 읽기만 하고 JIRA 로그인은 시도하지 않는다(확인된 계정이 있을 때만). 카드 파일을 못 읽으면 쓰지 않는다.
    var AUTO_OFF_KEY = 'gantt_wb_jira_auto_off', _autoSeen = {}, _autoBusy = false, _autoT = null, _autoWarned = false;
    function autoOff() { try { return localStorage.getItem(AUTO_OFF_KEY) === '1'; } catch (e) { return false; } }
    window._wbJiraAuto = async function (opts) {
        var A = P.jiraAuto || {}, o = opts || {};
        if (!A.enabled || autoOff()) return { ok: false, skipped: 'off' };
        var pj = openProject(), codes = pj ? projectJiraCodes(pj) : [];
        if (!codes.length || !window._jiraFetchIssuesByKeys) return { ok: false, skipped: 'no-code' };
        var seenKey = pj + '|' + codes.slice().sort().join(',');
        if (!o.force && _autoSeen[seenKey] && Date.now() - _autoSeen[seenKey] < A.ttlMs) return { ok: false, skipped: 'recent' };
        if (_autoBusy) return { ok: false, skipped: 'busy' };
        _autoBusy = true;
        try {
            var st = await (await fetch(JIRA_BASE + '/jira/status')).json();
            if (!st || !st.verified || st.blocked || st.reachable === false) return { ok: false, skipped: 'jira' };
            if (!myKey() && window.dailyEnsureIdentity) await window.dailyEnsureIdentity();
            var me = myKey();
            if (!me) return { ok: false, skipped: 'no-identity' };
            // 한 PC 를 돌려 쓰면 JIRA 계정은 앞사람 것일 수 있다 — 내 카드에 남의 담당 이슈를 만들지 않는다
            if (String(st.user || '').trim().toLowerCase() !== me.toLowerCase()) {
                if (!_autoWarned) { _autoWarned = true; toast('🎯 ' + T('JIRA 계정(' + st.user + ')이 로그인 계정(' + me + ')과 달라 자동 카드를 만들지 않았습니다', 'JIRA account differs from your login — no auto cards'), 'warning', 6000); }
                return { ok: false, skipped: 'other-account' };
            }
            var open = [], okCodes = [];
            for (var i = 0; i < codes.length; i++) {   // 코드마다 따로 — 없는 코드 하나가 전체를 400 으로 만들지 않게
                var r = await window._jiraFetchIssuesByKeys([codes[i]], { maxResults: A.perCode, where: A.where });
                if (r.ok) { okCodes.push(codes[i]); open = open.concat(r.issues || []); }
                else console.warn('[이슈 카드] JIRA 조회 실패', codes[i], r.error);
            }
            if (!okCodes.length) return { ok: false, skipped: 'fetch-failed' };
            var modal = isOpen();
            if (!_doc || (!modal && _saveState !== 'dirty' && _saveState !== 'saving')) await load();   // 쓰기 전에 파일을 새로 읽는다
            if (!_doc || _loadErr) return { ok: false, skipped: 'no-doc' };

            var now = new Date().toISOString(), have = {}, openKeys = {};
            (_doc.jiraDismissed || []).forEach(function (k) { have[String(k).toUpperCase()] = 1; });
            _doc.bundles.forEach(function (b) { (b.jira || []).concat(b.keys || []).forEach(function (k) { have[String(k).toUpperCase()] = 1; }); });
            var fresh = [];
            open.forEach(function (it) {
                var k = String(it.key || '').toUpperCase();
                if (!k) return;
                openKeys[k] = 1;
                if (!have[k]) { have[k] = 1; fresh.push({ k: k, title: it.summary || '' }); }
            });
            var left = Math.max(0, fresh.length - A.max);
            fresh = fresh.slice(0, A.max);
            fresh.slice().reverse().forEach(function (f) {
                _doc.bundles.unshift({ id: newId(), title: (f.k + ' ' + f.title).trim(), ask: '', due: '', status: '진행', statusAt: now, rule: {}, keys: [f.k], keyProjects: [pj],
                                       include: [], exclude: [], seen: [], jira: [f.k], auto: 'jira', createdAt: now });
            });

            // 자동 카드의 이슈가 해결됐으면 '해결', 다시 열렸으면 '진행 중'. 담당만 바뀐 것(미해결)은 건드리지 않는다
            var closed = 0, reopened = 0;
            var autoCards = _doc.bundles.filter(function (b) { var k = (b.jira || [])[0]; return b.auto === 'jira' && k && okCodes.indexOf(String(k).split('-')[0].toUpperCase()) >= 0; });
            for (var j = 0; j < autoCards.length; j++) {
                var b = autoCards[j], key = String(b.jira[0]).toUpperCase();
                if (openKeys[key]) {
                    if (b.autoClosed && b.status === '완료') { b.status = '진행'; b.statusAt = b.updatedAt = now; b.autoClosed = false; reopened++; }
                    continue;
                }
                if (b.status === '완료') continue;
                try {
                    var d = await (await fetch(JIRA_BASE + '/jira/issue/' + encodeURIComponent(key))).json();
                    if (d && d.ok !== false && d.issue && d.issue.resolution) { b.status = '완료'; b.statusAt = b.updatedAt = now; b.autoClosed = true; closed++; }
                } catch (e) { console.warn('[이슈 카드] JIRA 상태 확인 실패', key, e); }
            }

            _autoSeen[seenKey] = Date.now();
            if (fresh.length || closed || reopened) {
                saveSoon();
                if (modal) paint();
                var msg = [];
                if (fresh.length) msg.push(T('JIRA 내 담당 이슈 ' + fresh.length + '건을 카드로 만들었습니다(보드의 ‘진행 중’)', fresh.length + ' cards from my JIRA issues (In progress)'));
                if (left) msg.push(T(left + '건은 다음에', left + ' more next time'));
                if (closed) msg.push(T('해결된 이슈 ' + closed + '건의 카드를 ‘해결’로', closed + ' marked resolved'));
                if (reopened) msg.push(T('다시 열린 이슈 ' + reopened + '건', reopened + ' reopened'));
                toast('🎯 ' + msg.join(' · '), 'success', 6000);
            }
            return { ok: true, made: fresh.length, left: left, closed: closed, reopened: reopened };
        } catch (e) {
            console.warn('[이슈 카드] JIRA 자동 카드 실패', e);
            return { ok: false, skipped: 'error', error: e.message };
        } finally { _autoBusy = false; }
    };
    function jiraAutoSoon() { clearTimeout(_autoT); _autoT = setTimeout(function () { window._wbJiraAuto(); }, (P.jiraAuto || {}).delayMs || 6000); }
    var _prevPopulate = window.populateTabData;   // 프로젝트를 여는 모든 길이 지난다
    if (_prevPopulate) window.populateTabData = function () { var r = _prevPopulate.apply(this, arguments); jiraAutoSoon(); return r; };

    // ── 입구: 하단 바 고정 칩 ────────────────────
    // 📐 [2026-12-01 사용자 요청 "여백 채워서 모달 열리게 · 모달 위치 초기화"] 여백 맞춤(MODAL_FIT_WIDE)으로 연다.
    //    전엔 오른쪽 절반에서 9칸 표가 짓눌려(업무 칸 한 글자 폭) 빼 두었는데, 이제 목록을 위쪽 줄로 올려 표가 창 폭을 다 쓰고
    if (Array.isArray(window.MODAL_FIT_WIDE) && window.MODAL_FIT_WIDE.indexOf('wb-box') < 0) window.MODAL_FIT_WIDE.push('wb-box');
    // 가운데 창이던 때 사람이 옮기거나 키운 자리가 기억돼 있으면 그게 맞춤을 이긴다 — 한 번만 지운다(이 PC 표시 설정뿐)
    window._wbPosResetOnce = function () {
        try {
            if (localStorage.getItem('gantt_wb_pos_reset_v1')) return false;
            var pk = (window.MODAL_POS_POLICY && window.MODAL_POS_POLICY.key) || 'gantt_modal_pos_v1';
            var pa = JSON.parse(localStorage.getItem(pk) || '{}') || {};
            var had = !!pa['wb-box'];
            if (had) { delete pa['wb-box']; localStorage.setItem(pk, JSON.stringify(pa)); }
            localStorage.setItem('gantt_wb_pos_reset_v1', '1');
            return had;
        } catch (e) { return false; }   // 저장소를 못 쓰면 지울 것도 없다
    };
    window._wbPosResetOnce();
    if (Array.isArray(window.MODAL_MIN_AS_CLOSE) && window.MODAL_MIN_AS_CLOSE.indexOf('wb-box') < 0) window.MODAL_MIN_AS_CLOSE.push('wb-box');
    function init() {
        // ⚠️ 일일 보고 헤더에 단추를 두지 않는다 — 1366px 에서 헤더가 넘쳐 다른 단추 글자가 세로로 깨졌다(실측). 입구는 하단 바 칩 하나.
        if (window._taskbarLauncher) {
            window._taskbarLauncher({ id: 'wb', label: T('이슈 카드', 'Issue cards'), ti: 'target', isOpen: isOpen, toggle: function () { return window.wbToggle(); } });
            var watch = function () {
                var m = document.getElementById('wb-modal');
                if (m && !m._mtlObs) {
                    m._mtlObs = new MutationObserver(function () { var c = document.getElementById('mtl-wb'); if (c && c._mtlRefresh) c._mtlRefresh(); });
                    m._mtlObs.observe(m, { attributes: true, attributeFilter: ['style', 'class'] });
                }
            };
            new MutationObserver(watch).observe(document.body, { childList: true });
        }
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(init, 480); });
    else setTimeout(init, 480);
})();
