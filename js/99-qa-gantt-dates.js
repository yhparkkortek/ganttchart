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
        // [2026-12-09 실측] "HW 담당 지연 업무" — HW 를 업무 이름 낱말로 찾아 0건이었다. 담당 구분 코드는 사람 칸(HW(조익현…))으로 거른다
        roles: /^(HW|SW|FW|ME|PM|FA|TSP|ETC|SAL|QA|QC|MECH|ELEC|OPT)$/i,
        // [2026-12-09 실측] "이번 달 마감인데 아직 안 끝난 업무" — '끝난' 때문에 '완료한 업무'로 읽혔다 → 마감 + 끝나지 않은 것만
        openWords: /안\s*끝난|안\s*끝났|끝나지\s*않|아직\s*안|미완료|못\s*끝|not\s*(yet\s*)?done|unfinished|still\s*open/i,
        // [2026-12-07 실측] "다음 마일스톤까지 남은 일 중 우선순위 높은 거 3개 골라줘" 를 표만 주고 끝냈다 — 고르는·판단하는 질문은 AI 로 보낸다
        judge: /우선순위|골라|추려|중요한|급한|위험|추천|판단|분석|어떻게\s*해|왜/,
        // ⚠️ '내일'(tomorrow)과 '내 일' 을 가른다 — 띄어 쓴 '내 일' 만 내 업무다
        //    [실측] "내 지연 업무" · "다음 달 내 시작 업무" 를 못 읽었다 — 띄어 쓴 '내' 도 받되, '이번 주 내·달 내·기간 내'(…안에)는 뺀다
        // 날짜 질문에서 '찾을 말' 로 보지 않을 흔한 말(그 밖에 남는 말은 업무 이름·내용으로 거른다)
        // 🗣 [2026-12-10 실측] '지난주 STELLAR 막힌 일 뭐 있었어' — '있었어' 를 업무 찾을 말로 써서 0건. 낱말 하나씩 막지 않고 과거·끝맺음 꼴로 거른다
        //    (었·았·였·했·됐·겠 + 어·나·니·냐·지·요… — '하드웨어'·'펌웨어' 같은 '…어' 명사는 안 걸리게 과거 글자가 있을 때만)
        kwStopVerb: /(었|았|였|했|됐|겠|겼|왔|봤|났)(어|어요|나|나요|니|냐|지|죠|는지|습니까)?$/,
        kwStop: /^(팀원|팀원들|팀원들의|우리팀|팀|모두|다들|새로|새로운|생긴|새로생긴|신규|새|일이나|이나|거나|또는|혹은|핀셋|알람|켠|걸린|대기|대기중|대기중인|요청|결정|건이야|개야|건이지|개지|건인지|개인지|건이나|개나|몇건이야|몇개야|에서|에|의|을|를|로|으로|와|과|도|만|은|는|관련|관련된|업무|업무들|일|일들|할|하는|하는거|할거|될|되는거|작업|알려줘|알려|보여줘|보여|뭐야|뭐|뭐가|있어|있나|있는지|중|중에|내|나|내가|나의|담당|담당자|담당자별|담당별|맡은|맡고|이|그|저|이거|프로젝트|이번|다음|지난|주|달|월|전체|모든|전부|모두|건|건수|몇|몇개|몇건|목록|리스트|좀|줘|해줘|정리|정리해줘|요약|요약해줘|그래프|그래프로|차트|차트로|도표|그림|별로|사람별|사람|챙겨야|챙길|해야|할일|있는|되는|된|인|것|거|들|우리|팀|님|씨|책임|선임|그리고|및|또|오늘|내일|어제|금주|차주|예정|예정인|남은|미완료|끝나지|않은|안|아직|인데|끝난|못|진행|진행중|중인|what|which|show|me|my|the|a|an|of|for|in|on|are|is|be|task|tasks|item|items|due|this|next|last|week|month|today|tomorrow|by|owner|owners|person|list|please|all|overdue|late|delayed|done|completed|starting|start|deadline|any|there|have|do|i|to)$/i,
        mine: /내가\s*(맡은|챙겨|해야|할\s|처리|완료|끝낸|끝냈|마친|한\s|결정|확인|검토|회신|답해|정해)|내\s*담당|내\s*업무|내\s+일(?![정자])|나한테|나에게|my\s+task|(?<!(?:주|달|월|년|기간|시간|일)\s*)(?:^|[\s,])내\s+(?!일\s*[정자])/i,
        task: /업무|할\s*일|한\s*일|하는\s*일|해야\s*(할|하는)|일정|작업|task|일들|뭐\s*있|뭐야|목록|리스트/i,
        other: /그룹웨어|groupware|to\s*do|todo|칸반|결재|메일|게시판|jira|지라|sap|자재|인사|근무|연차|회의실|차량|텔레그램/i,
        kinds: [
            // [2026-12-07 실측] "이번 주 내가 맡은 업무 중 막힌 일" 이 보관함 메일 목록으로 답했다 — 간트 상태 '막힌 일'(저장값 지연·옛 보류)
            // [2026-12-11 실측] "STELLAR 이번 주 핀셋 업무 뭐야" — AI 가 핀셋 알람 **켜기** 도구를 번호 없이 불러 "필수 인자 누락: rows". 조회는 row._알림 으로 바로
            { id: 'pinned', re: /핀셋|알람\s*(켠|걸린|건|켜진|켜져)|pinned/i, ko: '핀셋(알람)', en: 'Pinned' },
            { id: 'blocked', re: /막힌|막혔|막혀|블록|blocked|stuck/i,                  ko: '막힌 일', en: 'Blocked' },
            // [2026-12-11 실측] "STELLAR 결정 요청 대기 중에 가장 오래된 거 3개" 가 AI 로 가서 약속·이슈 카드를 섞었다 — 간트 상태 '결정·요청'(저장값 대기)
            { id: 'decision', re: /결정\s*[·/]?\s*요청|결정\s*대기|요청\s*대기|결정이?\s*필요한|결정\s*해야|결정할\s*(것|거|일|업무)|decision\s*pending/i, ko: '결정·요청', en: 'Decision' },
            { id: 'late',  re: /지연|밀린|늦은|늦어진|overdue|delayed/i,              ko: '지연',  en: 'Overdue' },
            // [2026-12-07 실측] "지난주에 완료한 업무 정리해줘" — 일일보고 사흘치만 보고 나머지를 지어냈다. 간트 상태 '완료'(한 일) + 마감이 그 기간
            { id: 'done',  re: /완료한|완료된|완료했|끝낸|끝난|끝냈|마친|마무리한|처리한|(^|\s)한\s*일|completed|finished/i, ko: '완료한', en: 'Completed' },   // '한 일' = 간트 상태 이름(완료) — 실측 "최종석 이번 달 한 일" 이 일일보고만 뒤져 0건
            { id: 'start', re: /시작|착수|start/i,                                   ko: '시작',  en: 'Starting' },
            { id: 'due',   re: /마감|종료|끝나|끝내|완료\s*예정|완료\s*해야|까지\s*(해야|할|끝내|처리|마쳐|내야|줘야)|due|deadline/i, ko: '마감', en: 'Due' },
            // [2026-12-08 실측] "OBSIDIAN 27 이번 주 일정" — 그룹웨어 일정으로 갔다. 프로젝트 이름이 있을 때만 이 종류로 본다(없으면 그룹웨어 일정)
            { id: 'span',  re: /일정|스케줄|schedule/i, ko: '진행', en: 'Scheduled', needProject: true },
            // [2026-12-11 실측] "오늘 내가 할 일 뭐야" — 종류가 없어 일반 AI 로 가 "데이터가 필요하다" 로 끝났다. 그 기간에 걸친 끝나지 않은 업무(메일 행 포함 — To do 가 있다)
            { id: 'todo',  re: /할\s*일|해야\s*(할|하는)\s*(일|것|거|업무)/, ko: '할 일', en: 'To do' }
        ],
        periods: [
            // 📆 [2026-12-14 실측] "이번 주 금요일까지 마감인 내 업무" — '이번 주' 로만 읽히지 않고 AI 로 가서 12/15 한 건만 답했다(12/14·16·17 마감이 빠짐). 'X요일까지' = 오늘 ~ 그 요일
            { id: 'untilnwd0', re: /다음\s*주\s*월요일\s*까지/, ko: '다음 주 월요일까지' }, { id: 'untilnwd1', re: /다음\s*주\s*화요일\s*까지/, ko: '다음 주 화요일까지' },
            { id: 'untilnwd2', re: /다음\s*주\s*수요일\s*까지/, ko: '다음 주 수요일까지' }, { id: 'untilnwd3', re: /다음\s*주\s*목요일\s*까지/, ko: '다음 주 목요일까지' },
            { id: 'untilnwd4', re: /다음\s*주\s*금요일\s*까지/, ko: '다음 주 금요일까지' },
            { id: 'untilwd0', re: /월요일\s*까지/, ko: '월요일까지' }, { id: 'untilwd1', re: /화요일\s*까지/, ko: '화요일까지' },
            { id: 'untilwd2', re: /수요일\s*까지/, ko: '수요일까지' }, { id: 'untilwd3', re: /목요일\s*까지/, ko: '목요일까지' },
            { id: 'untilwd4', re: /금요일\s*까지/, ko: '금요일까지' }, { id: 'untilwd5', re: /토요일\s*까지/, ko: '토요일까지' }, { id: 'untilwd6', re: /일요일\s*까지/, ko: '일요일까지' },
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

    // 🗓 [2026-12-29 실측] "1월 마감 업무" — 달만 말하면 기간을 못 읽어 비용 마감 이야기나 지난해 1월 줄이 나왔다. 해를 안 적은 달은 지금에서 가까운 쪽(12월에 말한 1월은 내년)
    if (!window.QA_GANTT_DATES.periods.some(function (p) { return p.id === 'mon1'; })) for (var mi9 = 1; mi9 <= 12; mi9++) window.QA_GANTT_DATES.periods.push({ id: 'mon' + mi9, re: new RegExp('(?:^|[^\\d.\\/])0?' + mi9 + '\\s*월(?!\\s*\\d|요일|\\s*(?:첫|둘|셋|넷|초|중순|말))'), ko: mi9 + '월' });
    function day0(d) { var x = new Date(d); x.setHours(0, 0, 0, 0); return x; }
    function pad2(v) { v = String(v); return v.length < 2 ? '0' + v : v; }
    function rangeOf(id, now) {
        var t = day0(now || new Date()), DAY = 86400000;
        var mon = new Date(t.getTime() - ((t.getDay() + 6) % 7) * DAY);    // 월~일(주간보고·리뷰와 같은 주)
        var wm = /^until(n?)wd(\d)$/.exec(String(id || ''));
        // 📌 [2026-12-14] "2027-03-24까지" — 적힌 날짜까지(앞 답의 마일스톤 날짜를 이어받는 꼬리 질문이 이 모양으로 온다)
        var dm = /^date:(\d{4})-(\d{2})-(\d{2})$/.exec(String(id || ''));
        if (dm) { var dd = new Date(+dm[1], +dm[2] - 1, +dm[3]); return [t, dd < t ? t : dd]; }
        var mm9 = /^mon(\d{1,2})$/.exec(String(id || ''));
        if (mm9) { var df9 = +mm9[1] - 1 - t.getMonth(), yy9 = t.getFullYear() + (df9 < -5 ? 1 : df9 > 6 ? -1 : 0); return [new Date(yy9, +mm9[1] - 1, 1), new Date(yy9, +mm9[1], 0)]; }
        if (wm) { var endD = new Date(mon.getTime() + ((wm[1] ? 7 : 0) + parseInt(wm[2], 10)) * DAY); if (endD < t) endD = new Date(endD.getTime() + 7 * DAY); return [t, endD]; }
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
    // 화면 이름(GAME 시제품_26년 (LNW향))에 파일 이름의 낱말(SHUFFLER)이 없으면 파일 이름을 같이 — 질문한 이름으로 알아보게
    function srcName(src) {
        var lab = cell(src && src.label), f = String((src && src.file) || '').replace(/\.json$/i, '');
        var fw = (f.toUpperCase().match(/[A-Z][A-Z0-9]{3,}/g) || []).filter(function (w) { return !/^(LNW|MVD|TVD|TPR|BTN|JSON)$/.test(w); });
        var miss = fw.length && !fw.some(function (w) { return lab.toUpperCase().indexOf(w) >= 0; });
        return miss && f ? lab + ' (' + cell(f).slice(0, 30) + ')' : lab;
    }
    window._qaSrcName = srcName;

    // 👥 '내 업무' 판정 전에 명단을 들인다 — 없으면 myNames() 에 계정id 하나뿐이라 실명 담당자와 안 맞아 **조용히 0건**(js/62 와 같은 함정)
    async function ensureMine() {
        try { if (window.dailyEnsureIdentity) await window.dailyEnsureIdentity(); } catch (e) { /* 계정 모름 */ }
        try { if (window.dailyLoadRoster) await window.dailyLoadRoster(); } catch (e) { /* 명단 못 읽음 */ }
    }

    /** 질문을 읽는다 — 해당 없으면 null. { kind, period(없으면 지연만 허용) } */
    window._qaGanttDatesParse = function (q) {
        var P = window.QA_GANTT_DATES, s = String(q || '').replace(/^#\S+\s+/, '');
        // 🔢 [2026-12-10 실측] "STELLAR 막힌 일 중에 가장 오래된 거 3개" — '가장' 때문에 도구로 가서 이슈 카드(해결된 것까지)를 막힌 일로 답했다.
        //    오래된/최근 + N개는 간트 표를 시작일 순으로 세워 앞 N건만 — 줄 세우기 말은 판단이 아니다
        // ⏳ [2026-12-10 실측] "STELLAR 이번 달 마감 업무 중 가장 늦은 거 5개" — '늦은' 을 지연으로 읽고 '가장' 때문에 AI 로 갔다. 가장 늦은/이른 = 마감일 순
        var order = /(가장|제일)\s*오래|오래된\s*(순|것|거|일)?|오래\s*묵은|oldest/i.test(s) ? 'old' : (/(가장|제일)\s*최근|최근\s*(순|것|거)|newest|latest/i.test(s) ? 'new'
                  : /(가장|제일)\s*(늦은|늦게|나중)/.test(s) ? 'lastDue' : /(가장|제일)\s*(이른|빠른|먼저|급한)/.test(s) ? 'firstDue' : '');
        var topM = order ? s.match(/(\d{1,2})\s*(개|건|가지|items?)/) : null, top = topM ? +topM[1] : 0;
        if (order) s = s.replace(/(가장|제일)\s*(늦은|늦게|나중|이른|빠른|먼저|급한)\s*(거|것|업무|일)?|(가장|제일)\s*(오래(된|묵은)?|최근)|오래된\s*(순|것|거|일)?|오래\s*묵은|최근\s*(순|것|거)|oldest|newest|latest/gi, ' ').replace(/\d{1,2}\s*(개|건|가지|items?)/, ' ');
        // [2026-12-23 실측 938] "AMUSNET 55J 다음 주 마감" — '업무' 말이 없어 AI 로 갔다. 기간 + 마감·시작 으로 끝나면 업무를 묻는 것
        if (/(이번|다음|지난|저번)\s*(주|달)|오늘|내일|이번\s*분기/.test(s) && /(마감|시작)\s*(인\s*거|되는\s*거|뭐야|있어|알려\s*줘)?\s*[?？]?\s*$/.test(s) && !/업무|일정|할\s*일|작업/.test(s)) s = s + ' 업무';
        if (!s || s.length > 60 || P.other.test(s) || !(P.task.test(s) || /핀셋|막힌\s*일|막혀\s*있는|blocked|결정\s*[·/]?\s*요청|결정\s*대기|요청\s*대기|결정\s*해야|결정할\s*(것|거|일|업무)/i.test(s)) || P.judge.test(s)) return null;
        // 📔 [2026-12-11 실측] "달구이 이번 주 일일보고에 쓴 막힌 일" — 간트에서 찾아 0건. 일일보고는 일일보고 도구(qa_daily_*)로
        if (/일일\s*(업무\s*)?보고|데일리\s*리포트|daily\s*report/i.test(s)) return null;
        // 📔 [2026-12-15 실측] "어제 내가 한 일 정리해줘" — 하루치 '한 일' 은 일일 노트 도구로(간트 진행 업무를 늘어놓지 않게)
        if (/(어제|오늘|그제|그저께|금일)\s*(내가\s*)?(한\s*일|했던\s*일|처리한\s*일|한\s*업무)/.test(s)) return null;
        // [2026-12-11 실측] "팀원들 이번 주 막힌 일" — 열린 프로젝트 간트만 보고 0건. 팀원 단위는 팀 일일보고 도구로
        if (/팀원|우리\s*팀|팀\s*전체|team\s*members/i.test(s)) return null;
        // 🚚 [2026-12-11 실측] "SHUFFLER 4.3 이번 달 출하 일정" — 간트 업무 이름에 '출하' 가 없어 0건. 출하·출고 일정은 샘플 출고 이력·메일까지 보는 도구 경로로
        if (/(출하|출고|선적|납품)\s*(일정|계획|예정|언제|날짜)/.test(s)) return null;
        // 🧭 [2026-12-11 실측] "STELLAR 막힌 일 해결하려면 뭐부터 해야 해" — '해결하려면 뭐부터' 를 찾을 말로 넣어 0건. 방법·순서를 묻는 말은 AI(조회 결과를 근거로)로
        if (/해결|뭐부터|어떻게|방법|우선\s*순위|먼저\s*해야|조언|대응\s*방안|풀려면/.test(s)) return null;
        var openOnly = !!(P.openWords && P.openWords.test(s));
        var kind = openOnly ? P.kinds.find(function (k) { return k.id === 'due'; }) : P.kinds.find(function (k) { return k.re.test(s); });
        // [2026-12-14 실측] "SHUFFLER 3.0 이번 주 마감인데 아직 시작 안 한 업무" — '시작' 에 걸려 이번 주 *시작* 업무를 냈다. 마감 + '시작 안 한' 이면 마감 업무 중 안 끝난 것
        var notStarted = /(시작|착수)\s*(안|않|못|전)|안\s*(시작|착수)|미착수|손\s*(안|못)\s*댄/.test(s);
        if (notStarted && /마감|끝나|due/i.test(s)) kind = P.kinds.find(function (k) { return k.id === 'due'; });
        // [2026-12-22 실측 918] "이번 주 새로 만든 간트 업무 몇 개야" — 종류 말이 없어 AI 로 갔다. 새로 생긴·들어온·만든 업무 = 시작일이 그 기간 안(아래 fresh)
        if (!kind && /새로\s*(생긴|들어온|올라온|만든|만들어진|추가된|추가한|등록된|잡힌)|신규\s*(업무|일|작업)/.test(s) && /업무|일|작업|task/i.test(s)) kind = P.kinds.find(function (k) { return k.id === 'start'; });
        if (!kind) return null;
        // 🧩 [2026-12-11 실측] "STELLAR 이번 주 새로 생긴 막힌 일이나 결정 요청 있어?" — 막힌 일 하나로만 읽어 0건. 둘 다 말하면 둘 다
        if ((kind.id === 'blocked' || kind.id === 'decision') && /막힌|막혔|막혀|블록|blocked/i.test(s) && /결정|요청\s*(대기|사항|건)?/.test(s))
            kind = { id: 'issue', ko: T('막힌 일·결정·요청', 'Blocked/Decision'), en: 'Blocked/Decision', re: /$^/ };
        if (kind.id === 'todo' && /정리|요약|분석|챙길|우선순위|계획/.test(s)) return null;   // "다음 주 할 일 정리해줘" 는 주간 돌아보기 도구가 정리한다
        var fresh = /새로\s*(생긴|들어온|올라온|만든|만들어진|추가된|추가한|등록된|잡힌)|새로운|신규|새로\s*생|new\b/i.test(s);   // 새로 생긴 = 시작일이 그 기간 안
        var per = P.periods.find(function (p) { return p.re.test(s); });
        var exD = !per && /(20\d\d)-(\d{1,2})-(\d{1,2})\s*까지/.exec(s);
        if (exD) { var exS = exD[1] + '-' + pad2(exD[2]) + '-' + pad2(exD[3]); per = { id: 'date:' + exS, re: /20\d\d-\d{1,2}-\d{1,2}/, ko: exS, en: exS }; }
        // [2026-12-11 실측] "STELLAR 이번 주 결정해야 할 것" — 머리말은 '이번 주(12/7~12/13)' 인데 10월 요청부터 나왔다. 결정·요청 대기는 지금 상태라 기간을 안 쓰고 최근 것부터
        if (kind.id === 'decision' && per && !fresh) { per = null; if (!order) order = 'new'; }
        if (!per && kind.id !== 'late' && kind.id !== 'blocked' && kind.id !== 'decision' && kind.id !== 'issue' && kind.id !== 'pinned') return null;       // "마감 업무" 만으론 기간을 모른다 — 지어내지 않는다
        // [2026-12-11 실측] "다음 주 화요일 오후 2시 … 회의 일정 잡아줘" 가 '일정' 조회(0건)로 갔다 — 만들기·잡기 말이면 조회가 아니다
        if (/수정|변경|바꿔|옮겨|추가|등록|삭제|지워|완료로|잡아|만들어|생성|넣어\s*줘|예약|작성해|올려\s*줘/.test(s) || (kind.id !== 'pinned' && /알람|핀셋/.test(s)) || /(알람|핀셋).{0,6}(걸어|켜\s*줘|꺼\s*줘|켜줘|꺼줘|설정|해제|달아|붙여)/.test(s)) return null;   // 조회가 아니라 쓰기 명령
        if (/가장|제일|순위|랭킹|비교|많은\s*(사람|프로젝트|담당)|적은\s*(사람|프로젝트)/.test(s)) return null;   // 줄 세우기·견주기는 도구(담당자별·프로젝트 견주기)로
        // 👤 [2026-12-14 실측] "STELLAR 다음 주 마감인데 담당자가 비어 있는 업무" — AI 로 가서 다음 주가 아닌 지연 업무를 냈다.
        //    담당이 비었다 = 사람 칸·직접 지정이 없고, 역할(구분)도 없거나 그 역할의 프로젝트 멤버가 비어 이름을 못 붙인 업무
        var noOwnerRe = /담당\s*자?\s*(가|이)?\s*(비어|빈|없는|없고|없음|미지정|안\s*정해|안\s*정한|지정\s*안\s*된)|주인\s*(이\s*)?없는|담당\s*없는/;
        var noOwner = noOwnerRe.test(s);
        if (noOwner) s = s.replace(new RegExp(noOwnerRe.source + '[가-힣]*', 'g'), ' ').replace(/(인데|이고|이면서)\s/g, ' ');
        var person = personOf(s);
        s = window._qaKoAlias ? window._qaKoAlias(s) : s;
        // 🔤 [2026-12-08 실측] "AD BD 관련 지연 업무" — 'AD BD' 를 무시하고 지연 58건을 다 냈다. 기간·종류·흔한 말을 빼고 남은 말이 있으면 업무 이름·내용으로 거른다
        var rest = s;
        [P.periods.map(function (x) { return x.re; }), P.kinds.map(function (x) { return x.re; })].forEach(function (list) { list.forEach(function (re) { rest = rest.replace(new RegExp(re.source, 'gi'), ' '); }); });
        if (person) rest = rest.split(person).join(' ');
        rest = rest.replace(/20\d\d-\d{1,2}-\d{1,2}\s*(까지)?/g, ' ');
        // [2026-12-22 실측 918] "이번 주 새로 만든 간트 업무 몇 개야" — '만든'·'간트' 가 찾을 말로 남아 0건 → AI 로 샜다. '새로 ~' 와 '간트' 는 찾을 말이 아니다
        rest = rest.replace(/새로\s*(생긴|들어온|올라온|만든|만들어진|추가된|추가한|등록된|잡힌)|새로운|신규/g, ' ').replace(/간트\s*(차트)?/g, ' ');
        var kwToks = rest.replace(/[?？!.,~·]/g, ' ').split(/\s+/).map(function (w) { var w2 = w.replace(/(에서|으로|로|과|와|의|을|를|이|가|은|는|도|만|관련|관련된|쪽)$/, ''); return w2.length >= 2 ? w2 : w; })
            .filter(function (w) { return w && (w.length >= 2 || /^[A-Za-z0-9]$/.test(w)) && !(window.QA_GANTT_DATES.kwStop || /^$/).test(w) && !(window.QA_GANTT_DATES.kwStopVerb || /^$/).test(w); });
        // 👤 [2026-12-08 실측] "임희철 이번 주 마감 업무" — '담당' 같은 말이 없어 사람으로 못 알아보고 찾을 말로 썼다(0건). 남은 말이 주소록 이름이면 그 사람
        var role = '';
        if (P.roles) for (var ri = 0; ri < kwToks.length; ri++) if (P.roles.test(kwToks[ri])) { role = kwToks[ri].toUpperCase(); kwToks.splice(ri, 1); break; }
        if (!person && window._addrFindByName) {
            for (var pi = 0; pi < kwToks.length; pi++) {
                var nm0 = String(kwToks[pi]).replace(/(님|씨|책임|선임|매니저|팀장|파트장|수석)$/, '');
                if (/^[가-힣]{2,4}$/.test(nm0) && window._addrFindByName(nm0)) { person = nm0; kwToks.splice(pi, 1); break; }
            }
        }
        // "내일까지 해야 하는 일" — 그날 하루가 아니라 오늘부터 그날까지(기한 지난 것은 '지연' 으로 따로 묻는다)
        var upto = !!per && kind.id === 'due' && new RegExp('(' + per.re.source + ')\\s*까지', per.re.flags).test(s);
        // 👥 [2026-12-10 실측] "STELLAR 지연 업무 담당자별로 정리해줘" — 날짜순 표 하나로만 냈다. 담당자로 묶는다
        var byWho = /담당자?\s*별|사람\s*별|담당자\s*(로|기준)|by\s*owner/i.test(String(q || ''));
        return { kind: kind, period: per || null, upto: upto, remainNow: /남은|앞으로|남아\s*있/.test(s), open: openOnly || upto, role: role, noOwner: noOwner, notStarted: notStarted && kind.id === 'due', mine: !person && P.mine.test(s), person: person, kw: kwToks, order: order, top: top, byWho: byWho, fresh: fresh };
    };
    // 👤 [2026-12-08 실측] "임희철 담당 업무 지연된 거" — 사람 이름을 무시하고 열린 프로젝트 지연 58건을 냈다.
    //    주소록에 있는 이름 + 담당/맡은/업무 가 붙으면 그 사람 업무만(그 사람이 PM·멤버인 진행 중 프로젝트에서)
    function personOf(s) {
        var re = /([가-힣]{2,4})\s*(?:책임|선임|매니저|팀장|파트장|수석|연구원|님|씨)?\s*(?:이|가|의)?\s*(?:담당|맡은|맡고|업무|할\s*일)/g, m;
        while ((m = re.exec(s))) {
            var nm = m[1];
            if (/^(내가|우리|이번|다음|지난|프로젝트|오늘|내일)$/.test(nm)) continue;
            if (window._addrFindByName && window._addrFindByName(nm)) return nm;
        }
        return '';
    }
    window._qaPersonOf = personOf;

    /** 열린 간트에서 고른다 — { rows:[{g,name,who,start,end,status,late}], mailSkipped, total } */
    // ── 어느 프로젝트를 보나 — 질문에 프로젝트 이름(OBSIDIAN·SHUFFLER…)이 있으면 그 프로젝트 파일을 **읽기만** 한다 ──
    //    ⚠️ [2026-12-07 실측] "OBSIDIAN 이번 주 마감 업무" 에 열린 STELLAR32 의 업무를 답했다(조용한 오답).
    //    색인(`_msLoadProjectIndex`)의 파일 이름·모델·고객사에 질문의 영문 낱말(4자 이상)이 들어 있는 프로젝트만 고른다.
    //    절반 넘는 프로젝트에 걸리는 낱말(고객사 공통어)은 버린다. 읽기는 js/59 와 같은 길(nasAppFile + 역직렬화) — 쓰지 않는다.
    var QA_PROJ_STOP = /^(TODO|JIRA|TASK|TASKS|WEEK|TODAY|NEXT|LAST|THIS|MONTH|MILESTONE|MILESTONES|OVERDUE|DELAYED|START|DEADLINE|GANTT|DATE|PLAN)$/;
    // 🏷 [2026-12-10 실측] SHUFFLER 3.0·4.3 두 파일의 프로젝트명이 똑같이 'GAME 시제품_26년 (LNW향)' 이라, 'SHUFFLER 3.0 단가' 에
    //    3.0 파일 M.C 를 읽고도 AI 가 "SHUFFLER 3.0 자료 없음" 으로 시작했다. 이름에 파일 이름(모델·인치)이 안 들어 있으면 붙인다.
    function srcLabel(name, file) {
        name = String(name || ''); file = String(file || '').replace(/\.json$/i, '');
        if (!name) return file;
        if (!file) return name;
        var key = function (x) { return x.toUpperCase().replace(/[^A-Z0-9가-힣]/g, ''); };
        return key(name).indexOf(key(file)) >= 0 ? name : name + ' · ' + file;
    }
    window._qaSrcLabel = srcLabel;
    /** 🔒 간트에 들어온 개인 메일 줄은 문답 자료에서 빈 줄로(자리 번호 #G 는 그대로, 간트 자체는 안 건드린다) */
    function privRows9(gd) {
        var P = window._isPrivMail; if (!P || !Array.isArray(gd)) return gd; var hit = function (r) { var m = r && r._mailRaw; return m && P(m.subject, m.body2000); };
        return gd.some(hit) ? gd.map(function (r) { if (!hit(r)) return r; var z = []; z._level = r._level; z._rowUid = r._rowUid; return z; }) : gd;
    }
    /** "○○ 메일 보여줘" 의 ○○ — 주소록에 있는 이름일 때만 */
    window._gwMailFrom9 = function (q) {
        var m = /(?:^|\s)([가-힣]{2,4}?)\s*(?:책임|매니저|팀장|파트장|선임|수석|부장|과장|사원)?\s*(?:님)?\s*(?:이|가|께서)?\s*(?:한테서?|에게서?|께)?\s*(?:보낸|보내온|온|받은)?\s*메일/.exec(String(q || '')), n = m && m[1]; if (!n) return '';
        if ((window.GW_MAIL_FILTER_STOP || []).indexOf(n) >= 0 || /오늘|어제|그제|이번|지난|최근|새로|고객|업체|중요/.test(n)) return ''; try { return window._addrFindByName && window._addrFindByName(n) ? n : ''; } catch (e) { return ''; }
    };
    function openSrc() {
        var pm = window.projectMeta || {};
        return { open: true, label: srcLabel(pm.프로젝트명 || pm.모델명, window.currentDriveFileName) || T('열린 프로젝트', 'the open project'), file: String(window.currentDriveFileName || '').replace(/\.json$/i, ''),
                 gd: privRows9(window.globalData || []), ci: window.colIdx || {}, ms: null,
                 meta: pm, members3: (window.tabData && window.tabData.projectMembers3) || [] };
    }
    function msFromTabData(td) {
        var saved = ((td || {}).summary || {}).milestones || {}, ms = { plan: {}, actual: {}, missing: [] };
        (window.DOC_MILESTONES || []).forEach(function (m) {
            var one = saved[m.stage] || {};
            ms.plan[m.stage] = String(one.date || '').trim();
            ms.actual[m.stage] = String(one.actualDate || '').trim();
            if (!ms.plan[m.stage]) ms.missing.push(m.label);
        });
        return ms;
    }
    async function fileSrc(entry) {
        var rel = (entry.team ? entry.team + '/' : '') + entry.file_name;
        var d = window.nasAppFile ? await window.nasAppFile.get(rel, { json: true }) : null;
        if (!d && window._storageRelOfId && entry.drive_file_id) {
            var live = window._storageRelOfId(entry.drive_file_id);
            if (live && live !== rel) d = await window.nasAppFile.get(live, { json: true });
        }
        if (!d || !Array.isArray(d.globalData) || !window._deserializeGlobalDataForMerge) return null;
        var pm = d.projectMeta || {};
        return { open: false, label: srcLabel(pm.프로젝트명 || pm.모델명, entry.file_name),
                 gd: privRows9(window._deserializeGlobalDataForMerge(d.globalData) || []), ci: d.colIdx || {}, ms: msFromTabData(d.tabData),
                 meta: pm, members3: (d.tabData && d.tabData.projectMembers3) || [], td: d.tabData || {}, fid: entry.drive_file_id || '', file: String(entry.file_name || '').replace(/\.json$/i, '') };
    }

    // 🩺 [2026-12-07 사용자 요청] "PM 이 쓰는 프로젝트 관리 앱 — 현황·문제점·막힌 일·요청사항·놓치는 업무, 관련 없는 업무(오염),
    //    업무 배열이 잘못된 것" — 열린 프로젝트 간트를 **코드가** 훑어 사실만 모은다(AI 0회). AI 는 이걸 읽고 정리·우선순위만 말한다.
    //    ⚠️ 읽기만 한다 — 고치는 건 사람: 배열은 간트 ▸ 일정 도구 ▸ 🧹 중복·순서·레벨 정리(확인한 것만 적용),
    //       다른 프로젝트 업무는 행을 지우거나 옮긴다(이 도구는 #G 번호만 준다).
    window.QA_PROJECT_HEALTH = window.QA_PROJECT_HEALTH || {
        listMax: 12,          // 칸마다 보여 줄 줄 수
        soonDays: 7,          // '곧 마감' 범위
        recentMailDays: 14,   // 최근 메일 할 일
        // 다른 프로젝트로 판정됐을 때 '오염 의심' 으로 볼 판정 근거(제목·식별자처럼 강한 것만 — 약한 근거로 의심하면 멀쩡한 행을 지우게 된다)
        strongBases: { identifier: 1, subject_identifier: 1, family: 1, subject_family: 1, family_inch: 1, subject_family_inch: 1, family_named: 1, subject_family_named: 1, thread: 1 }
    };
    /** 간트 리프 업무를 한 번에 — 점검·주간 돌아보기가 같이 쓴다. { leaves, cnt } */
    function healthLeaves(src) {
        var gd = src.gd || [], ci = src.ci || {};
        var K = window.GANTT_STATUS_KIND || {}, kindOf = function (st) { return K[window._ganttStatusKo ? window._ganttStatusKo(st) : st] || 'todo'; };
        var leaves = [], cnt = { done: 0, todo: 0, blocked: 0, decision: 0 };
        for (var i = 1; i < gd.length; i++) {
            var row = gd[i];
            if (!row || row._level === undefined) continue;
            var nx = gd[i + 1];
            if (nx && typeof nx._level === 'number' && typeof row._level === 'number' && nx._level > row._level) continue;
            var name = rowName(row, ci);
            if (!name) continue;
            var st = ci.status >= 0 ? String(row[ci.status] || '').trim() : '';
            var s = row._calcStartTs ? day0(row._calcStartTs).getTime() : (ci.start >= 0 ? tsOf(row[ci.start]) : 0);
            var e = row._calcPlanTs ? day0(row._calcPlanTs).getTime() : (ci.plan >= 0 ? tsOf(row[ci.plan]) : 0);
            var x = { g: i, row: row, name: name, st: st, kind: kindOf(st), s: s, e: e,
                      mail: window._ganttRowIsMail ? window._ganttRowIsMail(row, ci) : false,
                      who: whoOf(row, ci, src) };   // 역할 코드(ME)만이 아니라 그 프로젝트 멤버 이름까지 — '누가 풀어야 해' 에 답하게
            if (x.mail && ci.content >= 0 && window._mailContentParse) x.mc = window._mailContentParse(row[ci.content]) || null;
            cnt[x.kind] = (cnt[x.kind] || 0) + 1;
            leaves.push(x);
        }
        return { leaves: leaves, cnt: cnt };
    }
    /** 결정·요청 대기 정리 — 같은 제목의 알림이 뒤에 또 온 옛 줄은 빼고, 45일 넘은 것은 뒤로(전체 알림이 석 달째 1번에 왔다, 2026-12-29 실측) */
    function decisionTidy(list, gd) {
        var sj = function (r) { var m = r && r._mailRaw; return m && m.subject && !/^\s*(re|fw|fwd|답장|회신|전달)\s*:/i.test(m.subject) ? { k: String(m.subject).replace(/\s+/g, ''), t: Date.parse(String(m.date || '').replace(' ', 'T')) || 0 } : null; }, last = {};
        (gd || []).forEach(function (r) { var o = sj(r); if (o && o.t > (last[o.k] || 0)) last[o.k] = o.t; });
        var old = Date.now() - 45 * 864e5, out = list.filter(function (x) { var o = sj(x.row); return !(o && o.t && last[o.k] - o.t > 864e5); });
        return out.filter(function (x) { return !(x.s < old); }).concat(out.filter(function (x) { return x.s < old; }));
    }
    window._qaDecisionTidy = decisionTidy;
    function hLine(x, extra) { return '- #G' + x.g + ' ' + cell(x.name).slice(0, 60) + ' (' + ymd(x.s) + '~' + ymd(x.e) + (x.who ? ' · ' + cell(x.who) : '') + (extra ? ' · ' + extra : '') + ')'; }
    function hSect(title, arr, fmt, max) {
        if (!arr.length) return [title + ': 없음'];
        var out = [title + ' ' + arr.length + '건:'];
        arr.slice(0, max).forEach(function (x) { out.push(fmt ? fmt(x) : hLine(x)); });
        if (arr.length > max) out.push('  … 외 ' + (arr.length - max) + '건');
        return out;
    }
    // 📨 [2026-12-27 실측] '제일 골치 아픈 것' 에 이미 풀린 일을 꼽았다 — 막힌 일로 적힌 메일의 75%에 뒤 메일이 있다
    //    → 같은 메일 줄기에서 뒤에 온 소식을 붙인다. 풀렸다는 말이 든 것이 있으면 그것과 가장 최근 것 둘 다
    // 🗓 [2026-12-28 실측] 지난주 메일의 "이번 주 생산 불가" 를 오늘의 이번 주로 읽었다 → 메일 글의 이번 주·내일 받은 날로 센 날짜로 바꿔 적는다(낱말마다 처음 한 번 — 낱말을 남겨 두면 AI 가 그 낱말을 그대로 옮겼다)
    window._qaRelDates = function (tx, t) {
        var d0 = new Date(t); if (isNaN(+d0)) return String(tx || ''); d0.setHours(0, 0, 0, 0);
        var at = function (n) { return new Date(d0.getFullYear(), d0.getMonth(), d0.getDate() + n); }, md = function (d) { return (d.getMonth() + 1) + '/' + d.getDate(); }, mon = -((d0.getDay() + 6) % 7), wk = function (k) { return md(at(mon + 7 * k)) + '~' + md(at(mon + 7 * k + 6)); };
        // 요일까지 적힌 말은 그 날 하나로 — "이번 주 토요일"·"next Tuesday" 를 AI 가 세면 하루씩 어긋났다(2026-12-30)
        var KD = '월화수목금토일', wd = function (k, i) { var x = at(mon + 7 * k + i); return md(x) + '(' + KD[i] + ')'; };
        tx = String(tx || '').replace(/(이번|금|다음|차|내|지난)\s*주\s*([월화수목금토일])요일/g, function (a, w, k) { return wd(/다음|차|내/.test(w) ? 1 : w === '지난' ? -1 : 0, KD.indexOf(k)); })
            .replace(/\b(this|next|last|coming)\s+(mon|tues?|wed(?:nes)?|thu(?:rs)?|fri|sat(?:ur)?|sun)(?:day)?\b/gi, function (a, w, k) { var i = ['mo', 'tu', 'we', 'th', 'fr', 'sa', 'su'].indexOf(k.slice(0, 2).toLowerCase()), z = w.toLowerCase(); return wd(z === 'next' ? 1 : z === 'last' ? -1 : z === 'coming' && i <= -mon ? 1 : 0, i); });
        tx = tx.replace(/\b(this|next|last)\s+week\b/gi, function (a, w) { w = w.toLowerCase(); return wk(w === 'next' ? 1 : w === 'last' ? -1 : 0) + ' 주'; });
        [[/이번\s*주(?!말|\s*\()|금주(?!\s*\()/, function () { return wk(0); }], [/다음\s*주(?!말|\s*\()|차주(?!\s*\()|내주(?=\s|에|까|부|중)/, function () { return wk(1); }], [/지난\s*주(?!말|\s*\()/, function () { return wk(-1); }],
         [/내일(?!\s*\()|명일(?!\s*\()/, function () { return md(at(1)); }], [/(?:^|(?<=[\s(,.]))(?:오늘|금일)(?!\s*\()/, function () { return md(d0); }],
         [/이번\s*달(?!\s*\()|금월(?!\s*\()/, function () { return (d0.getMonth() + 1) + '월'; }], [/다음\s*달(?!\s*\()|익월(?!\s*\()/, function () { return ((d0.getMonth() + 1) % 12 + 1) + '월'; }]
        ].forEach(function (x) { tx = String(tx || '').replace(x[0], function (a) { var v = x[1](); return /~/.test(v) ? v + ' 주' : v; }); });
        return tx;
    };
    window._qaLaterNews = function (gd, ci, open) {
        var nz = function (t) { return String(t || '').normalize('NFC').replace(/^((tr\u1ea3 l\u1eddi|re|fw|fwd|回复|答复|转发|답장|회신|전달)\s*\d*\s*[:：]\s*)+/ig, '').replace(/\s+/g, '').toLowerCase(); }, tm = function (t) { return Date.parse(String(t || '').replace(' ', 'T')) || 0; }, A = null;
        var build = function () { A = (gd || []).map(function (r, i) { var m = r && r._mailRaw; if (!m || m.approval) return null; return { i: i, r: r, t: tm(m.date), s: nz(m.subject), k: m.key, rf: [].concat(m.refs || []) }; }).filter(function (o) { return o && o.t; }); };
        var FIX = /원안대로|원래\s*계획대로|계획대로|재개|해결(?!책)|정상화|닫힘\s*처리|fixed/i, NOT = /미해결|근본|(해결|재개)\S*\s*(요청|필요|안\s|못|위해|방안|전까지|이슈는)|판단\s*시|경우|되면/;
        return function (row) {
            var m = row && row._mailRaw; if (!m || !m.date) return ''; if (!A) build(); var t = tm(m.date), s = nz(m.subject); if (!t) return '';
            var L = A.filter(function (o) { return o.t > t && o.r !== row && ((m.key && o.rf.indexOf(m.key) >= 0) || (s.length > 14 && o.s.length > 14 && (o.s.indexOf(s) === 0 || s.indexOf(o.s) === 0))); }).sort(function (a, b) { return b.t - a.t; }); if (!L.length) return '';
            var tx = function (o) { var c = window._mailContentParse(o.r[ci.content]) || {}; return window._qaRelDates(String(c.core || '').replace(/\s+/g, ' ').trim(), o.t); }, sh = function (o) { var d = new Date(o.t); return (d.getMonth() + 1) + '/' + d.getDate() + (open ? ' #G' + o.i : '') + ' ' + tx(o).slice(0, 100); };
            var fx = L.filter(function (o) { var x = tx(o); return FIX.test(x) && !NOT.test(x); })[0];
            // 풀렸다는 말은 없어도 물건을 구했다는 소식이면 그것도 — 최근 한 통만 보이면 재고를 찾은 일이 아직 부족으로 읽힌다(2026-12-28 실측)
            if (!fx) {
                var cd9 = tx({ r: row, t: t }).match(/\b\d{6}\b/g) || [], sc9 = function (o) { var x = tx(o); return cd9.filter(function (c, i) { return cd9.indexOf(c) === i && x.indexOf(c) >= 0; }).length; };
                fx = L.filter(function (o) { var x = tx(o); return /(재고|창고)[^.]{0,40}(반입|확보|사용\s*가능|계정대체)|입고\s*완료|확보\s*(완료|됨|했)|도착\s*(완료|함|했|하였)/.test(x) && !/재고[^.]{0,12}(부족|없)|재고[^.]{0,20}(확인\s*요청|여부)/.test(x); }).sort(function (p, q) { return sc9(q) - sc9(p) || q.t - p.t; })[0];
                fx = fx && Object.assign({ got: 1 }, fx);
            }
            if (fx && fx.got && fx.i === L[0].i) fx = null;
            // 💬 [2026-12-28 실측] 다음 날 답이 왔는데 "회신이 아직 없다" 고 했다 → 부탁·문의한 메일이면 받는 사람이 처음 보낸 답을 붙인다
            var ml9 = function (h) { return (String(h || '').toLowerCase().match(/[\w.\-+]+@[\w.\-]+/g) || []); }, an = null;
            if (!fx && /요청|문의|부탁|확인\s*바|회신\s*바|please|could you/i.test(tx({ r: row, t: t }) + ' ' + String((window._mailContentParse(row[ci.content]) || {}).todo || ''))) {
                var to9 = ml9(m.to), me9 = ml9(m.sender)[0]; an = L.slice().reverse().filter(function (o) { var s9 = ml9(o.r._mailRaw.sender)[0]; return s9 && s9 !== me9 && to9.indexOf(s9) >= 0; })[0] || null;
            }
            if (an) return '💬 답 옴 ' + sh(an) + (L[0].i !== an.i ? ' · 최근 ' + sh(L[0]) : '');
            return (fx ? (fx.got ? '📦 ' : '✔ ') : '') + '그 뒤 메일 ' + L.length + '통' + (fx && fx !== L[0] ? ' · ' + sh(fx) : '') + ' · 최근 ' + sh(L[0]);
        };
    };
    /** 🎯 막힌·결정 대기 이슈 카드(사람이 적은 것) — 보고서 근거에 없어 막힌 카드가 있는데 글에 빠졌다(2026-12-28 실측). 못 읽으면 빈 글(없다고 하지 않는다) */
    window._qaCardLines9 = async function (file) {
        try {
            var L = (((await window.wbSummaries(6000)) || {}).rows || []).filter(function (c) { return (c.status === '막힘' || c.status === '대기') && (c.projs || []).indexOf(file) >= 0; }); if (!L.length) return '';
            return '\n\n■ 막힌·결정 대기 이슈 카드 ' + L.length + '장 (사람이 적은 것 — 현황·보고에 꼭 넣을 것)\n' + L.map(function (c) { return '- [' + (c.status === '막힘' ? '막힘' : c.lastType === '결정사항' ? '결정됨 · 남은 일 확인 · 카드는' : '결정·요청') + (c.statusDays != null ? ' 카드 표시 ' + c.statusDays + '일째' : '') + '] ' + cell(c.title).slice(0, 70) + (c.due ? ' · 기한 ' + c.due : '') + (c.ask ? ' · 쟁점: ' + cell(c.ask).slice(0, 90) : '') + (c.lastTodo ? ' · 마지막 메일' + (c.lastAt ? '(' + (new Date(c.lastAt).getMonth() + 1) + '/' + new Date(c.lastAt).getDate() + ')' : '') + '의 할 일(이미 했을 수 있다): ' + cell(c.lastAt ? window._qaRelDates(String(c.lastTodo), c.lastAt) : String(c.lastTodo)).slice(0, 100) : '') + (c.lastType === '결정사항' && c.status !== '막힘' ? ' · (이 메일은 결정을 알린 글)' : ''); }).join('\n');
        } catch (e) { return ''; }
    };
    window._qaProjectHealthTool = async function (args) {
        // [2026-12-07 사용자 요청 "열려 있지 않은 프로젝트도 물어보면 답해줘"] q 에 프로젝트 이름이 있으면 그 파일을 읽기만 한다
        var got = await sourcesFor(String((args && args.q) || ''));
        var H = window.QA_PROJECT_HEALTH, src = got.srcs[0] || openSrc(), gd = src.gd || [], ci = src.ci || {};
        if (gd.length < 2) return { summary: '열린 프로젝트가 없다 — 프로젝트를 먼저 열거나 질문에 프로젝트 이름을 넣어야 한다.' + (got.note ? '\n' + got.note : '') };
        await ensureMine();
        var today = day0(new Date()).getTime(), DAY = 86400000;
        var hl = healthLeaves(src), leaves = hl.leaves, cnt = hl.cnt;
        var line = function (x, extra) { return '- #G' + x.g + ' ' + cell(x.name).slice(0, 60) + ' (' + ymd(x.s) + '~' + ymd(x.e) + (x.who ? ' · ' + cell(x.who) : '') + (extra ? ' · ' + extra : '') + ')'; };
        var later9 = window._qaLaterNews(gd, ci, src.open), news9 = function (x) { var n = later9(x.row); return n ? ' ▶ ' + n : ''; };
        var sect = function (title, arr, fmt) {
            if (!arr.length) return [title + ': 없음'];
            var out = [title + ' ' + arr.length + '건:'];
            arr.slice(0, H.listMax).forEach(function (x) { out.push(fmt ? fmt(x) : line(x)); });
            if (arr.length > H.listMax) out.push('  … 외 ' + (arr.length - H.listMax) + '건');
            return out;
        };
        var open = leaves.filter(function (x) { return x.kind !== 'done'; });
        var tasks = open.filter(function (x) { return !(x.mail && window._ganttMailSkipped(x.row, ci)); });   // 메일 행은 사건 — 지연·마감에선 뺀다(핀셋 켠 것은 넣음, 지연 판정과 같은 규칙)
        var blocked = open.filter(function (x) { return x.kind === 'blocked'; });
        var decision = decisionTidy(open.filter(function (x) { return x.kind === 'decision'; }), src.gd);
        var late = tasks.filter(function (x) { return window._ganttIsOverdue ? window._ganttIsOverdue(x.row, ci, today) : (x.e && x.e < today); });
        var soon = tasks.filter(function (x) { return x.e && x.e >= today && x.e <= today + H.soonDays * DAY; });
        var noDate = tasks.filter(function (x) { return !x.s && !x.e; });
        var noOwner = tasks.filter(function (x) { return !String(x.who || '').trim(); });
        // 📧 최근 메일에서 받은 할 일·문제점 — 아직 닫히지 않은 것(놓치기 쉬운 것)
        var recentMail = [], problems = [];
        open.forEach(function (x) {
            if (!x.mail || !x.s || x.s < today - H.recentMailDays * DAY) return;
            var c = window._mailContentParse && ci.content >= 0 ? window._mailContentParse(x.row[ci.content]) : null;
            if (!c) return;
            if (c.issue) problems.push({ x: x, t: c.issue });
            else if (c.todo) recentMail.push({ x: x, t: c.todo });
        });
        // 🧭 다른 프로젝트 업무(오염 의심) — 메일 배분과 **같은 판정기**(js/74)로 그 메일을 다시 보고, 강한 근거로 다른 프로젝트가 나오면
        var foreign = [], judged = 0;
        try {
            var cands = window._msFilterCandidateProjects ? window._msFilterCandidateProjects(await window._msLoadProjectIndex()) : [];
            var curId = src.open ? (window.currentDriveFileId || '') : (src.fid || '');
            var relOf = function (id) { return (window._storageRelOfId && id) ? (window._storageRelOfId(id) || id) : id; };
            var curRel = relOf(curId);
            if (cands.length && window.mailRouteJudge && curId) {
                // ⚡ [2026-12-29 실측] 메일마다 판정기를 불러 화면이 3초 멈췄다 → 앞 판정을 다시 쓰고(후보가 그대로일 때 10분) 25ms 마다 화면에 차례를 넘긴다
                var csig = cands.length + '|' + cands.map(function (c) { return (c.drive_file_id || '') + (c.updated_at || ''); }).join(','), JC = window._qaJudgeC9 = window._qaJudgeC9 || new WeakMap(), jt = Date.now();
                for (var li = 0; li < leaves.length; li++) { if (Date.now() - jt > 25) { await new Promise(function (ok) { setTimeout(ok, 0); }); jt = Date.now(); } (function (x) {
                    if (!x.mail) return;
                    var mr = x.row._mailRaw || {};
                    var c = window._mailContentParse && ci.content >= 0 ? window._mailContentParse(x.row[ci.content]) : {};
                    var subj = mr.subject || (c && c.source) || '';
                    if (!subj) return;
                    judged++;
                    var jc = JC.get(x.row), jk = csig + '|' + subj, j;
                    if (jc && jc.k === jk && Date.now() - jc.at < 6e5) j = jc.j; else { j = window.mailRouteJudge({ subject: subj, sender: mr.sender || '', body: mr.body2000 || '', refs: mr.refs || [] }, cands, null); JC.set(x.row, { k: jk, at: Date.now(), j: j }); }
                    if (!j || j.decision !== 'auto' || !j.target || !H.strongBases[j.basis]) return;
                    var tid = j.target.drive_file_id || '';
                    var same = tid === curId || relOf(tid) === curRel || (j.extra || []).some(function (e) { return e && (e.drive_file_id === curId || relOf(e.drive_file_id) === curRel); });
                    if (!same) foreign.push({ x: x, to: String(j.target.file_name || '').replace(/\.json$/i, ''), why: j.reason || j.basis, subj: subj });
                })(leaves[li]); }
            }
        } catch (err) { foreign = null; }
        // 🧹 배열 — 간트 정리 엔진(js/04e)의 진단을 그대로(적용은 사람이 🧹 창에서)
        var arr = { dup: '-', level: '-', order: '-', l3: '-' };
        if (src.open) try { arr.dup = (window._wbsDetectDuplicateCandidates ? window._wbsDetectDuplicateCandidates() : []).length; } catch (e2) { arr.dup = '?'; }
        if (src.open) try { arr.level = (window._wbsDetectLevelInconsistencies ? window._wbsDetectLevelInconsistencies() : []).length; } catch (e3) { arr.level = '?'; }
        if (src.open) try { arr.order = window._wbsCountOutOfOrderSiblings ? window._wbsCountOutOfOrderSiblings() : 0; } catch (e4) { arr.order = '?'; }
        if (src.open) try { arr.l3 = (window._wbsDetectLevel3Leaves ? window._wbsDetectLevel3Leaves() : []).length; } catch (e5) { arr.l3 = '?'; }
        var badDate = tasks.filter(function (x) { return x.s && x.e && x.s > x.e; });

        // [2026-12-07 실측] AI 가 이 프로젝트(LNW>S32>LOWER = STELLAR32)의 'Stellar' 메일을 "다른 프로젝트" 로 읽었다 — 파일 이름·모델을 같이 적는다
        var pmH = src.open ? (window.projectMeta || {}) : (src.meta || {});
        var akaL = [pmH.모델명, pmH.KTK모델명, pmH.고객모델명, pmH.고객사, pmH.프로젝트명];
        String(pmH.메일키워드 || '').split(/[,，;\n]/).slice(0, 8).forEach(function (w) { akaL.push(w); });   // 메일키워드에 'STELLAR' 같은 부르는 이름이 있다
        var akaSeen = {};
        var aka = akaL.map(function (x) { return String(x || '').trim(); }).filter(function (x) { if (!x || akaSeen[x.toLowerCase()]) return false; akaSeen[x.toLowerCase()] = 1; return true; }).join(' / ');
        var L = ['🩺 **' + srcName(src) + '** 프로젝트 점검 (오늘 ' + ymd(today) + ', 간트 칸에서 코드가 셈 — AI 0회)' + (aka ? ' · 이 프로젝트의 다른 이름: ' + cell(aka) : ''), ''];
        L.push('■ 현황: 업무(리프) ' + leaves.length + '건 — 한 일 ' + (cnt.done || 0) + ' · 할 일 ' + (cnt.todo || 0) + ' · 막힌 일 ' + (cnt.blocked || 0) + ' · 결정·요청 ' + (cnt.decision || 0)
               + ' (메일에서 들어온 행 ' + leaves.filter(function (x) { return x.mail; }).length + '건 포함)');
        try { var ms = await window._qaNextMilestoneTool({ q: src.open ? '' : String((args && args.q) || '') }); var nm = /다음 마일스톤: ([^\n]+)/.exec(ms.summary || ''); if (nm) L.push('■ 다음 마일스톤: ' + nm[1].replace(/\*\*/g, '')); } catch (e6) { /* 마일스톤 없음 */ }
        L.push('');
        L = L.concat(sect('■ 막힌 일', blocked, function (x) { return line(x) + news9(x); }));
        L = L.concat(sect('■ 결정·요청 대기', decision));
        var dl9 = (gd || []).map(function (r, i) { var m = r && r._mailRaw; if (!m || m.approval) return null; var t = Date.parse(String(m.date || '').replace(' ', 'T')) || 0, c = String((window._mailContentParse(r[ci.content]) || {}).core || '').replace(/\s+/g, ' ').trim(); return t > today - 45 * DAY && window._qaDoneNews9(c) ? { t: t, i: i, c: c } : null; }).filter(Boolean).sort(function (a, b) { return b.t - a.t; });
        if (dl9.length) { L.push('■ 최근 45일에 확정·완료·발행된 소식 ' + dl9.length + '건 (위·아래의 막힌 일·문제·지연과 같은 일이면 이쪽이 지금 상태다 — 끝난 일을 "대기 중·필요·검토 중" 으로 쓰지 마라)'); dl9.slice(0, 16).forEach(function (o) { var d = new Date(o.t); L.push('- ' + (d.getMonth() + 1) + '/' + d.getDate() + ' #G' + o.i + ' ' + window._qaCutSent9(o.c, 190)); }); }
        L = L.concat(sect('■ 지연(마감 지남, 메일 행은 핀셋 켠 것만)', late.sort(function (a, b) { return a.e - b.e; }), (function () { var ln = window._qaLateNews9(gd, ci); return function (x) { return line(x, Math.round((today - x.e) / DAY) + '일 지남') + ln(x.name, x.e); }; })()));
        L = L.concat(sect('■ ' + H.soonDays + '일 안 마감', soon.sort(function (a, b) { return a.e - b.e; })));
        L.push('');
        L.push('■ 놓치기 쉬운 것');
        L = L.concat(sect('  · 최근 ' + H.recentMailDays + '일 메일의 문제점(아직 안 닫힘)', problems.filter(function (p) { return news9(p.x).indexOf('✔') < 0; }), function (p) { return line(p.x) + ' — ' + cell(p.t).slice(0, 80) + news9(p.x); }));
        var fixed9 = problems.filter(function (p) { return news9(p.x).indexOf('✔') >= 0; }); if (fixed9.length) L = L.concat(sect('  · 문제였지만 뒤에 풀렸다는 소식이 온 것(지금 문제로 꼽지 말 것)', fixed9, function (p) { return line(p.x) + ' — ' + cell(p.t).slice(0, 80) + news9(p.x); }));
        L.push('[답할 때] ▶ 뒤는 같은 메일 줄기에서 나중에 온 소식이다. 그 소식으로 이미 풀렸으면 지금 막힌 문제로 꼽지 말고, 풀렸다고 적어라.');
        L = L.concat(sect('  · 최근 ' + H.recentMailDays + '일 메일의 할 일(아직 안 닫힘)', recentMail, function (p) { return line(p.x) + ' — ' + cell(p.t).slice(0, 80); }));
        L = L.concat(sect('  · 날짜 없는 업무', noDate));
        L = L.concat(sect('  · 담당(구분) 없는 업무', noOwner));
        L.push('');
        L.push('■ 정보 오염 의심 — 다른 프로젝트 메일로 보이는 행 (메일 배분 판정기로 다시 봄, 강한 근거만 · 메일 행 ' + judged + '건 확인)');
        if (foreign === null) L.push('  (판정기를 돌리지 못했다)');
        else if (!foreign.length) L.push('  없음 — 메일 행은 모두 이 프로젝트로 판정됐다(위 이슈들은 이 프로젝트 것이다. 오염이 없다고 답하라. 메일 본문에 다른 제품·이 프로젝트의 다른 이름이 나온다는 것만으로 "다른 프로젝트 내용" 이라고 말하지 마라).');
        else {
            foreign.slice(0, H.listMax).forEach(function (f) { L.push('- #G' + f.x.g + ' ' + cell(f.x.name).slice(0, 50) + ' → ' + cell(f.to) + ' 쪽으로 보임 (메일: ' + cell(f.subj).slice(0, 60) + ' · 근거 ' + cell(f.why).slice(0, 60) + ')'); });
            if (foreign.length > H.listMax) L.push('  … 외 ' + (foreign.length - H.listMax) + '건');
        }
        L.push('');
        L.push('■ 업무 배열 점검: 중복 의심 ' + arr.dup + '묶음 · 레벨 불일치 ' + arr.level + '건 · 날짜 순서가 어긋난 형제 ' + arr.order + '곳 · 너무 깊은 업무(3레벨) ' + arr.l3 + '건 · 시작이 마감보다 늦은 업무 ' + badDate.length + '건');
        badDate.slice(0, 5).forEach(function (x) { L.push(line(x)); });
        if (!src.open) L.push('  (중복·레벨·순서 진단은 그 프로젝트를 열어야 볼 수 있다 — 지금은 그 파일을 읽기만 했다)');
        L.push('  → 고치기: 간트 ▸ 일정 도구 ▸ 🧹 중복·순서·레벨 정리(확인한 것만 적용, Ctrl+Z 로 되돌림). 오염 의심 행은 확인 후 사람이 지우거나 옮긴다.');
        if (got.note) L.push('', got.note);
        // 📊 [2026-12-08] 상태별 업무 수 막대(js/101)
        var hv = null;
        if (window._qaViz) {
            var hItems = Object.keys(cnt).map(function (k) { return { label: (window._ganttStatusLabel ? window._ganttStatusLabel(k === 'done' ? '완료' : k === 'blocked' ? '지연' : k === 'decision' ? '대기' : k === 'todo' ? '진행' : k) : k) || k, value: cnt[k] }; }).filter(function (x) { return x.value; });
            if (late.length) hItems.push({ label: T('지연(메일 행은 핀셋 켠 것만)', 'Late'), value: late.length, color: 'var(--doc-label-mark, #e03131)' });
            hv = window._qaViz.bars({ title: src.label + ' — 업무 현황(리프)', items: hItems, unit: T('건', '') });
        }
        var cd9 = await window._qaCardLines9(src.file), bx9 = await window._qaBoxNews9(src.file, String((window._qaLoopQuestion || {}).q || '')); if (bx9) L.splice(1, 0, bx9 + '\n');   // 맨 끝에 두면 글자 수 상한에 잘려 AI 가 못 읽었다
        return { summary: src.open ? L.join('\n') + cd9 : L.join('\n').replace(/#G\d+ /g, '') + cd9 /* 열리지 않은 프로젝트의 번호를 누르면 열린 프로젝트의 엉뚱한 줄로 갔다(2026-12-28) */, foreign: foreign ? foreign.length : null, blocked: blocked.length, late: late.length, visual: hv ? { html: hv } : null };
    };

    // 🗓 [2026-12-07 사용자 요청] "이번 주 주요 이슈는 무엇이었는지, 다음 주를 위해 챙겨야 할 업무는 무엇인지" —
    //    이번 주(월~일) 메일 행의 문제점·핵심내용(사실) + 이번 주 닫은 일 · 다음 주 마감·시작 업무 + 아직 열린 막힌 일·결정 대기·이번 주 메일 할 일.
    //    코드가 사실만 모은다(AI 0회). 'last' 를 주면 지난주를 '이번 주' 자리에 놓는다.
    /** 🔭 [2026-12-28 실측] 월간 보고가 이미 확정·발행된 일 3건을 '검토 중' 이라 적었다 — 끝났다는 메일이 제목이 다른 고리로 와서다.
     *  겹치는 낱말로 이으면 절반이 틀렸다(다른 이슈가 닫힌 메일을 아직 막힌 일에 이음) → 이슈 번호가 글자 그대로 같을 때만 잇고, 나머지는 마무리된 소식을 따로 모아 같이 보여 준다 */
    window.QA_DONE_NEWS = window.QA_DONE_NEWS || { yes: /확정|(eco|e\.c\.o)\s*발행\s*\(|발행\s*(했|하였|완료|함|됨|되었)|완료|종결|닫힘|closed|fixed|승인\s*(완료|됨|했|받)|보완본|최종본|적용\s*(하겠|했|완료)|도착\s*(했|하였|완료|함)/i,
        no: /(발행|완료|확정|승인|적용|종결|보완본)\S*\s*(요청|필요|예정|전까지|여부|대기|바랍|바라|되면|시\s)|미완료|안\s*됨|어렵/, key: /\b[A-Z]{3,6}-\d+\b/g };
    /** 📬 인계·보고에 넣을, 간트엔 없고 편지함·보관함에만 있는 최근 3주 소식(js/146 mails). 물음이 그런 것일 때만 읽는다 — 처음 한 번 6초쯤 걸린다 */
    window._qaBoxNews9 = async function (file, q) {
        if (!/인계|보고|처음 맡|새로 온|파악/.test(q) || !(window._pmAgent && window._pmAgent.mails)) return '';
        var g = null; try { g = await Promise.race([window._pmAgent.mails(file, { days: 21 }), new Promise(function (z) { setTimeout(z, 15000); })]); } catch (e) { return ''; } if (!g || !g.ok) return '';
        var AB9 = []; try { AB9 = window.AddressBook.load() || []; } catch (e) { AB9 = []; } var toN9 = function (v) { var E = (String(v || '').match(/[\w.+-]+@[\w.-]+/g) || []).slice(0, 4).map(function (e) { var h = AB9.filter(function (p) { return p && String(p.email || '').toLowerCase() === e.toLowerCase() && p.name; })[0]; return h ? h.name : ''; }).filter(Boolean); return E.length ? ' → ' + E.join(', ') + '(받는 주소로 확인한 이름 — 글 속 이름과 다르면 이것이 맞다)' : ''; };
        var app = {}, S = {}, B = function (x) { return window._qaSubjBase ? window._qaSubjBase(x.sj) || x.sj : x.sj; }; g.L.forEach(function (x) { if (x.src === 'app') app[B(x)] = Math.max(app[B(x)] || 0, x.t); });
        var own9 = function (x) { return String((window._qaMailOwn && window._qaMailOwn(x.body)) || x.body || '').replace(/\s+/g, ' ').replace(/^.{0,120}?(안녕\S*\s?(니까|세요|십니까)?[.,!]?\s*)/, '').replace(/^\S{0,12}\s?\S{0,8}\s?(책임|선임|매니저|팀장|수석)?\s?입니다[.,!]?\s*/, '').replace(/^(수고\S*\s?\S{0,8}[.,!]?\s*)+/, '').trim(); };
        var L = g.L.filter(function (x) { var k = B(x); if (x.src === 'app' || S[k] || x.t <= (app[k] || 0) || x.many > 1 || own9(x).length < 12) return false; return S[k] = 1; }).slice(0, 10); if (!L.length) return '';
        return '\n\n■ 간트에는 아직 없고 편지함에만 있는 최근 소식 ' + L.length + '건 (간트 줄보다 새 소식이다 — 위 내용과 어긋나면 이쪽이 지금 상태)\n' + L.map(function (x) { var d = new Date(x.t); return '- ' + (d.getMonth() + 1) + '/' + d.getDate() + ' ' + (x.mine ? '우리가 보냄' : x.who || x.from) + toN9(x.to) + ' "' + cell(x.sj).slice(0, 70) + '"' + (x.by === 'own' ? '' : ' (이 프로젝트로 추정)') + ': ' + window._qaCutSent9(own9(x), 220) + (x.part ? ' (앞부분만 읽음 — 결론이 여기 없으면 "받은 편지함에서 ' + (d.getMonth() + 1) + '/' + d.getDate() + ' ' + d.getHours() + ':' + ('0' + d.getMinutes()).slice(-2) + ' ' + (x.who || '') + ' 메일을 열어 보라" 고 적어라)' : ''); }).join('\n');
    };
    window._qaDoneNews9 = function (o) { var D = window.QA_DONE_NEWS, x = String(o || ''); return D.yes.test(x) && !D.no.test(x); };
    window._qaKeyNews9 = function (rows, open) {   // rows = [{i, t, x(제목+글), core}] → 같은 이슈 번호로 뒤에 온 마무리 소식
        return function (i) { var me = rows.filter(function (o) { return o.i === i; })[0], K = me && me.x.match(window.QA_DONE_NEWS.key); if (!K) return ''; var h = rows.filter(function (o) { return o.t > me.t && window._qaDoneNews9(o.core) && (o.x.match(window.QA_DONE_NEWS.key) || []).indexOf(K[0]) >= 0; }).sort(function (a, b) { return b.t - a.t; })[0]; if (!h) return ''; var d = new Date(h.t); return '✔ ' + (d.getMonth() + 1) + '/' + d.getDate() + (open ? ' #G' + h.i : '') + ' ' + h.core.slice(0, 110); };
    };
    /** 보고 글에 빠지면 안 되는 것 — 막힌·결정 대기 업무와 이슈 카드(이름, 보일 줄) */
    window._qaStuck9 = async function (q) {
        var src = ((await sourcesFor(String(q || ''))).srcs || [])[0] || openSrc(); if ((src.gd || []).length < 2) return []; var L = healthLeaves(src).leaves.filter(function (x) { return x.kind === 'blocked' || x.kind === 'decision'; }).map(function (x) { return { n: cell(x.name), s: '- [' + (x.kind === 'blocked' ? '막힌 일' : '결정·요청') + '] ' + cell(x.name).slice(0, 70) + (x.who ? ' · ' + cell(x.who) : '') }; });
        (await window._qaCardLines9(src.file)).split('\n').forEach(function (l) { var m = /^- \[[^\]]*\] ([^·]+)/.exec(l); if (m) L.push({ n: m[1].trim(), s: l.replace(/^- \[/, '- [카드 · ') }); }); return L;
    };
    /** 이달 끝난 일 가운데 보고에 빠지면 안 되는 것(발행·성적서·보완본·확정·출하) — [{s, w:[드문 말]}], 최근 것부터 */
    window.QA_BIG_DONE = window.QA_BIG_DONE || /(eco|e\.c\.o)\s*발행|성적서|인증서|보완본|적용\s*확정|재질[^.]{0,30}확정|출하\s*완료|이관\s*완료/i;
    // 📑 지연된 간트 줄 옆에 붙일 최근 소식 — 인증은 다 받았는데 줄을 안 닫아 '47일 지연, 가장 큰 리스크' 라고 썼다(2026-12-28 실측). 줄 이름의 말 ↔ 메일의 말
    window.QA_LATE_NEWS = window.QA_LATE_NEWS || [{ name: '인증', task: /(^|[^A-Za-z])(UL|CB|CE|FCC|CCC|KC)([^A-Za-z]|$)|인증|certif/i, news: /인증서|인증\s*자료|성적서|certificate/i, also: /(^|[^A-Za-z])(UL|CB|CE|FCC|CCC|KC)([^A-Za-z]|$)|인증/, got: /최종|취합|전달|송부|첨부|발행|제공\s*완료/, not: /누락|오류|재전달을?\s*요청|못했|draft\s*(재|요청)|검토\s*요청/i }];
    window._qaLateNews9 = function (gd, ci) {
        var M = {}, F = function (k) { if (M[k] !== undefined) return M[k]; var K = window.QA_LATE_NEWS[k], L = (gd || []).map(function (r) { var m = r && r._mailRaw; if (!m || m.approval) return null; var t = Date.parse(String(m.date || '').replace(' ', 'T')) || 0, c = String((window._mailContentParse(r[ci.content]) || {}).core || '').replace(/\s+/g, ' ').trim(); return t && K.news.test(c) && (!K.also || K.also.test(c)) && K.got.test(c) && !K.not.test(c) ? { t: t, c: c } : null; }).filter(Boolean).sort(function (a, b) { return b.t - a.t; }); return M[k] = L[0] || null; };
        return function (name, end) { for (var k = 0; k < window.QA_LATE_NEWS.length; k++) if (window.QA_LATE_NEWS[k].task.test(name)) { var x = F(k); if (!x || (end && x.t < end - 30 * 864e5)) return ''; var d = new Date(x.t); return ' ▶ 최근 ' + window.QA_LATE_NEWS[k].name + ' 소식 ' + (d.getMonth() + 1) + '/' + d.getDate() + ': ' + window._qaCutSent9(x.c, 200) + ' (받았는데 간트 줄을 안 닫은 것일 수 있다 — 지연·리스크로 단정하지 말고 이 소식을 함께 적어라)'; } return ''; };
    };
    /** 글을 문장 끝에서 자른다 — 안 되면 낱말 사이에서 … */
    window._qaCutSent9 = function (t, n) { t = String(t || '').replace(/\s+/g, ' ').trim(); if (t.length <= n) return t; var c = t.slice(0, n), i = Math.max(c.lastIndexOf('. '), c.lastIndexOf('다. ')); if (i > n * 0.4) return c.slice(0, i + 1); i = c.lastIndexOf(' '); return c.slice(0, i > n * 0.5 ? i : n).replace(/[\s,(:]+$/, '') + '…'; };
    window.QA_ASK_END = window.QA_ASK_END || /(요청|의뢰|부탁)(의\s*건|함|드림|드립니다)?\s*([.(]|$)/;   // "… 발행에 따른 재작업 요청." 은 끝난 일이 아니라 부탁이다(2026-12-29 실측)
    window._qaBigDone9 = async function (q, days) {
        var AL = (window.QA_LATE_NEWS[0] || {}).also || /./, CT = { test: function (c) { return /인증서|성적서|인증\s*자료/.test(c) && AL.test(c); } }, CG = /최종|취합|전달|송부|발행/, CN = (window.QA_LATE_NEWS[0] || {}).not || /$^/;
        var src = ((await sourcesFor(String(q || ''))).srcs || [])[0] || openSrc(), lo = Date.now() - (days || 31) * 864e5, seen = {};
        return (src.gd || []).map(function (r) { var m = r && r._mailRaw; if (!m || m.approval) return null; var t = Date.parse(String(m.date || '').replace(' ', 'T')) || 0; if (t < lo) return null; var c = String((window._mailContentParse(r[(src.ci || {}).content]) || {}).core || '').replace(/\s+/g, ' ').trim(); return (CT.test(c) ? CG.test(c) && !CN.test(c) : window.QA_BIG_DONE.test(c) && window._qaDoneNews9(c) && !window.QA_ASK_END.test(c)) ? { ct: CT.test(c), t: t, c: c, n: cell(rowName(r, src.ci || {})) } : null; })
            .filter(Boolean).sort(function (a, b) { return b.t - a.t; }).filter(function (x) { var k = x.ct ? '인증' : x.n.slice(0, 14); if (seen[k]) return false; return seen[k] = 1; }).map(function (x) { var d = new Date(x.t); return { s: '- ' + (d.getMonth() + 1) + '/' + d.getDate() + ' ' + window._qaCutSent9(x.c, 190), w: (x.c.slice(0, 160).match(/[A-Za-z][A-Za-z0-9.\-']{3,}|\d{6}|[가-힣]{3,}/g) || []).filter(function (w, i, a) { return a.indexOf(w) === i; }).slice(0, 14) }; });
    };
    /** 🗓 한 달 마감 — 내가 PM 인 프로젝트마다 그 달에 끝난 것 / 마감이 지났는데 남은 것(코드가 센다). [2026-12-28 실측] AI 가 프로젝트마다 물어 조회 상한에 닿고, 받은 인증을 '남은 일' 이라 했다 */
    // 🧾 [2026-12-28 실측] 팀장 보고 초안이 이미 보낸 신청서를 "전달 확인", 끝난 회신을 "회신 예정" 이라 적었다 → 앞 답에 나온 #G 줄마다 같은 제목 줄기의 마지막 메일을 붙인다(편지함까지, AI 0회)
    // 🔎 [2026-12-28 실측] 불량이 접수됐다고 하면 전에 같은 현상이 있었던 기록을 AI 가 찾다 말다 했다(조회 상한) → 현상마다 부르는 말을 모아 코드가 먼저 찾는다(열린 프로젝트 전체 기간, 다른 프로젝트는 최근 반년, AI 0회)
    //    낱말은 메일 3,700여 통에서 실제로 쓰인 말로 고름. 같은 줄이 시험 항목·기준을 적은 것이면 빼고(QA_SYMPTOM_COND9), 일이 났다는 말이 같이 있으면 남긴다
    window.QA_SYMPTOM9 = window.QA_SYMPTOM9 || [
        [/화면\S*\s*(이\s*)?(안|못)\s*(나|뜨|켜)|미출력|무화면|no\s*display|먹통|블랙/i, /미출력|무화면|화면\S*\s*(이\s*)?(안|못)\s*(나|뜨|켜)|(화면|영상)\s*출력[^.]{0,12}(안|못|불가|문제)|no\s*(display|image|video)\b|no\s*signal(?![^.]{0,40}(OSD|메시지|message|문구|창|로고))|black\s*screen|화면[^.]{0,8}black|blank\s*screen|hot\s*-?plug/i],
        [/깜박|깜빡|플리커|flicker/i, /깜박|깜빡|플리커|flicker|blinking/i], [/빛\s*샘|light\s*leak/i, /빛\s*샘|light\s*(leak|bleed)/i], [/황변|탄화|변색/, /황변|탄화|변색|yellowish|yellowing|discolou?r/i],
        [/터치/, /터치[^.]{0,20}(안\s*(되|됨|먹)|불량|오류|무반응|끊|튀|오작동)|touch[^.]{0,30}(not\s*work|fail|ghost|issue|dead)/i], [/노이즈|줄무늬|(가로|세로)\s*줄|줄이\s*(가|보|생)|라인\s*불량/, /노이즈|\bnoise\b|가로\s*줄|세로\s*줄|line\s*(defect|noise|불량)/i], [/소음|소리/, /소음|(?<!바로)잡음|buzzing|코일\s*(음|whine)/i],
        [/물이|샌다|새요|누수|결로|습기/, /누수|결로|습기|침수|water\s*(ingress|leak)|condensation/i], [/깨|파손|크랙|crack/i, /깨짐|깨졌|깨진|파손|크랙|\bcrack|broken|damaged/i], [/얼룩|무라|mura|잔상/i, /얼룩|\bmura\b|무라|잔상|image\s*(sticking|retention)/i], [/전원|안\s*켜/, /전원[^.]{0,15}(안\s*(들|켜|됨)|불량|불가|꺼짐|꺼지)|no\s*power\b|power[^.]{0,20}(fail|issue)|쇼트|short\s*circuit/i], [/스크래치|긁|찍힘|찍혔/, /스크래치|긁힘|긁힌|찍힘|scratch|\bdents?\b/i]];
    window.QA_SYMPTOM_COND9 = window.QA_SYMPTOM_COND9 || { never: /(폰트|글꼴|색상|문자)\s*깨|no\s*signal.*OSD|OSD.*no\s*signal/i, no: /시험\s*(항목|조건|계획)|test\s*(item|condition|plan)|기준서|방지|우려|회의실|색상\s*깨짐|에이징/i, yes: /발생|접수|현상|불량|확인됨|확인되|failed|occur/i };
    window._qaSameSymptom9 = async function (q) {
        var K = window.QA_SYMPTOM9.filter(function (k) { return k[0].test(q); })[0]; if (!K) return ''; var g = (await window._qaSourcesFor('모든 프로젝트 업무')).srcs || [], op = [], ot = [], S = {}, now = Date.now(), nm = String((openSrc() || {}).file || '').replace(/\.json$/i, '');
        g.forEach(function (src) { var f = String(src.file || '').replace(/\.json$/i, ''), me = src.open || f === nm; (src.gd || []).forEach(function (r, i) { var m = r && r._mailRaw; if (!m || m.approval) return; var t = Date.parse(String(m.date || '').replace(' ', 'T')) || 0; if (!t || (!me && now - t > 183 * 864e5)) return; var pc = window._mailContentParse(r[(src.ci || {}).content]) || {}, tx = [m.subject, pc.core, pc.prob, pc.issue, pc.todo].filter(Boolean).join('. ').replace(/\s+/g, ' '), z = tx.split(/(?<=[.!?。]|다\.|함\.)\s/).filter(function (x) { var c9 = window.QA_SYMPTOM_COND9; return K[1].test(x) && !c9.never.test(x) && !(c9.no.test(x) && !c9.yes.test(x)); })[0]; if (!z) return; var k = (window._qaSubjBase(m.subject) || m.subject) + (me ? '' : f); var x = { t: t, i: me && src.open ? i : -1, f: f, w: pc.from || '', z: z }; if (S[k]) { if (S[k].t < t) Object.assign(S[k], x); S[k].n++; return; } if (!me) { var dk = m.date + '|' + m.subject; if (S[dk]) return; S[dk] = { t: Infinity, n: 0 }; } if (z.length > 170) { var p9 = z.search(K[1]); if (p9 > 90) x.z = '…' + z.slice(p9 - 60); } S[k] = Object.assign({ n: 1 }, x); (me ? op : ot).push(S[k]); }); });
        var row = function (x) { var d = new Date(x.t); return '- ' + (d.getMonth() + 1) + '/' + d.getDate() + (x.i >= 0 ? ' #G' + x.i : ' [' + x.f.slice(0, 30) + ']') + ' ' + cell(x.w).slice(0, 14) + (x.n > 1 ? ' (같은 제목 ' + x.n + '통의 마지막)' : '') + ': ' + window._qaCutSent9(x.z, 170); }, by = function (a, b) { return b.t - a.t; };
        return '[전에 같은 현상이 적힌 메일 — 코드가 찾은 전부 가운데 최근 것. 더 찾지 말고 이것으로 답하라]\n이 프로젝트 ' + op.length + '건\n' + (op.sort(by).slice(0, 10).map(row).join('\n') || '- 찾지 못함') + '\n다른 프로젝트(최근 반년) ' + ot.length + '건\n' + (ot.sort(by).slice(0, 6).map(row).join('\n') || '- 찾지 못함');
    };
    // 📦 이미 보낸 발주의 납품 예정일이 간트 완료일로 들어가 "PO 전송 오늘 마감" 이라고 여러 번 틀렸다(2026-12-28 실측) → 글에 나온 #G 가운데 그런 줄을 짚는다
    window._qaDelivNote9 = function (text) {
        var src = openSrc(), gd = src.gd || [], ci = src.ci || {}, G = {}, out = []; text = String(text || ''); (text.match(/#G\d+/g) || []).forEach(function (x) { G[+x.slice(2)] = 1; });
        Object.keys(G).forEach(function (i) { var r = gd[i]; if (!r || ci.content === undefined || r._level === 0) return; var nm = rowName(r, ci), c = String(r[ci.content] || '').split('[출처]')[0].replace(/\s+/g, ' '); if (nm && text.replace(/\s+/g, '').indexOf(nm.replace(/\s+/g, '').slice(0, 8)) < 0) return;
            if (!/(PO|발주서?|구매\s*오더)[^.]{0,20}(전송|송부|발행|발송)/i.test(c + ' ' + nm)) return; var d = /(\d{1,2})\s*(?:월|\/)\s*(\d{1,2})\s*일?[^.]{0,14}(납품|입고|도착)/.exec(c); if (!d) return; var m = r._mailRaw || {}, sd = Date.parse(String(m.date || '').replace(' ', 'T')); if (!sd) return; sd = new Date(sd); if (sd.getMonth() + 1 === +d[1] && sd.getDate() === +d[2]) return;
            var toOf = function (z) { return ((/\[[^\]]*→\s*([^\]]+)\]/.exec(z) || [])[1] || '').trim(); }, TO = {}; if (toOf(c)) TO[toOf(c)] = 1; gd.forEach(function (r2) { var m2 = r2 && r2._mailRaw; if (!m2 || r2 === r || window._qaSubjBase(m2.subject) !== window._qaSubjBase(m.subject)) return; var c2 = String(r2[ci.content] || '').split('[출처]')[0].replace(/\s+/g, ' '), e2 = /(\d{1,2})\s*(?:월|\/)\s*(\d{1,2})\s*일?[^.]{0,14}(납품|입고|도착)/.exec(c2); if (e2 && e2[1] === d[1] && e2[2] === d[2] && /(PO|발주)/i.test(c2) && toOf(c2)) TO[toOf(c2)] = 1; }); var to = Object.keys(TO).join(', ');   // 같은 날 납품할 발주를 두 분께 나눠 보냈으면 두 분 모두
            out.push('#G' + i + ' "' + cell(nm).slice(0, 40) + '" — 발주는 ' + (sd.getMonth() + 1) + '/' + sd.getDate() + ' 에 이미 나갔고 ' + d[1] + '/' + d[2] + ' 은 ' + d[3] + ' 예정일입니다. 할 일은 입고 확인' + (to ? '(그 메일을 받은 분: ' + to.trim() + ')' : '') + '입니다.'); });
        return out.join('\n');
    };
    /** 보낸 사람이 자기가 하겠다고 쓴 문장 — 부탁·인사말은 뺀다. 53통 가운데 26통에서 할 일에 빠지거나 뒤바뀌어 있었다(2026-12-28 셈) */
    window._qaSelfDo9 = function (m) {
        var b = String((window._qaMailOwn && window._qaMailOwn((m || {}).body2000 || (m || {}).body)) || ''); if (!b) return '';
        return b.split(/\n+|(?<=[.!?。~])\s+/).map(function (x) { return x.replace(/\s+/g, ' ').trim(); }).filter(function (x) { return x.length > 5 && x.length < 260 && /(하겠습니다|드리겠습니다|보겠습니다|예정입니다|예정임|\bI\s*will\b|\bwe\s*will\b)/i.test(x) && !/(부탁|요청|감사|문의|참고|양해)\S*\s*(드리)?\s*(하)?겠습니다|바랍니다|해\s*주시면|please/i.test(x); }).slice(0, 2).join(' / ').slice(0, 220);
    };
    // ✅ 부탁받은 것을 이미 보냈는데, 분석 글과 보관함에 남은 카드 때문에 계속 할 일로 나왔다(2026-12-28 실측) → 같은 제목 줄기에서 "보내 드립니다" 라고 쓴 뒤 메일을 짚는다
    //    줄기 전체가 아니라 짝으로 본다: 부탁한 사람 → 부탁받은 사람 → 그 사람이 되보낸 메일. 줄기로만 보니 20줄 가운데 7줄이 틀렸다(새 부탁을 전하는 글, 불량을 알리는 글, 이슈 알림의 "댓글을 수정했습니다")
    window.QA_SENT_WORDS = window.QA_SENT_WORDS || /(보내|전달|회신|송부|제출|첨부|공유)\s*(를|을)?\s*(드립니다|드렸습니다|했습니다|하였습니다|완료)|(수정|적용|반영)\s*(하겠습니다|했습니다|완료)|please find (the )?attached|attached (is|are)/i;
    window.QA_ASK_WORDS = window.QA_ASK_WORDS || /부탁|요청\s*드|바랍니다|보완|필요합니다|해\s*주세요|해\s*주시|please|could you|can you/i;
    window._qaThreadDone9 = function (text, mine) {
        var id9 = mine ? String((window._qaMailId9 && window._qaMailId9(window._appUserKey || window._nasAccount || '')) || window._appUserKey || '').toLowerCase() : '';
        var src = openSrc(), gd = src.gd || [], K = {}, T9 = {}, out = [], ts = function (v) { return Date.parse(String(v || '').replace(' ', 'T')) || 0; }, em = function (v) { return (String(v || '').match(/[\w.+-]+@[\w.-]+/g) || []).map(function (x) { return x.toLowerCase(); }); }; text = String(text || '');
        var add = function (m, i) { var k = window._qaSubjBase(m.subject); if (!k || !K[k] || /\[JIRA|jira@/i.test(String(m.subject || '') + ' ' + String(m.sender || ''))) return; (T9[k] = T9[k] || []).push({ i: i, t: ts(m.date), w: String(m.sender || ''), se: em(m.sender)[0] || '', to: em(m.to), sj: m.subject, b: String((window._qaMailOwn && window._qaMailOwn(m.body2000 || m.body)) || '').slice(0, 700) }); };
        (text.match(/#G\d+/g) || []).forEach(function (x) { var m = gd[+x.slice(2)] && gd[+x.slice(2)]._mailRaw; if (m && !m.approval) K[window._qaSubjBase(m.subject)] = 1; });
        var bx = []; try { bx = ((window.TaskInbox && (window._qaCards ? window._qaCards() : window.TaskInbox.load())) || []).filter(function (c) { return c && c.status === '대기' && c.mailRaw && !c.mailRaw.approval && Date.now() - ts(c.mailRaw.date) < 45 * 864e5; }); } catch (e) { bx = []; }
        bx.forEach(function (c) { K[window._qaSubjBase(c.mailRaw.subject)] = 1; }); gd.forEach(function (r, i) { if (r && r._mailRaw && !r._mailRaw.approval) add(r._mailRaw, i); }); bx.forEach(function (c) { add(c.mailRaw, -1); });
        Object.keys(T9).forEach(function (k) { var L = T9[k].sort(function (a, b) { return a.t - b.t; }), H9 = []; if (L.length < 2 || L.length > 10) return; L.forEach(function (d) { var S = d.b.split(/(?<=[.!?다])\s+|\n+/).filter(function (x) { return window.QA_SENT_WORDS.test(x) && !/댓글/.test(x); })[0]; if (!S || !d.se || Date.now() - d.t > 45 * 864e5 || /불량|문제가|피드백/.test(S)) return; var a = L.filter(function (x) { return x.t < d.t && x.se && x.se !== d.se && x.to.indexOf(d.se) >= 0 && d.to.indexOf(x.se) >= 0 && window.QA_ASK_WORDS.test(x.b); }).pop(); if (!a) return; if (/보완|필요합니다|(확인|검토|회신|작성)\S*\s*(부탁|바랍|요청)/.test(d.b) && !/적용하겠|반영/.test(S)) return; H9 = H9.filter(function (h) { return h.a !== a; }).concat([{ a: a, d: d, s: S }]); }); if (!H9.length) return; var D = function (x) { var y = new Date(x.t); return (y.getMonth() + 1) + '/' + y.getDate() + ' ' + cell(x.w.replace(/"/g, '').replace(/<.*$/, '').trim() || x.w).slice(0, 22) + (x.i >= 0 ? ' #G' + x.i : ''); }; if (id9) H9 = H9.filter(function (h) { return h.a.se.indexOf(id9 + '@') === 0 || h.d.se.indexOf(id9 + '@') === 0; }); H9.slice(-3).forEach(function (hit) { out.push('- "' + cell(hit.d.sj).slice(0, 56) + '": ' + D(hit.a) + ' 의 부탁 → ' + D(hit.d) + ' 답 "' + hit.s.replace(/\s+/g, ' ').slice(0, 100) + '"'); }); });
        return out.length ? '[답이 나간 것으로 보이는 부탁 — 할 일로 적기 전에 볼 것. "끝난 일"·"받은 것" 칸의 재료로는 쓰지 마라(답이 나갔다는 것뿐, 일이 끝났다는 뜻은 아니다)]\n' + out.slice(0, 20).join('\n') : '';
    };
    window._qaYmd9 = function (t) { var d = new Date(t); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); };
    // 🚧 계획·보고의 맨 앞에 올 것 — 마감 줄이 자리를 다 차지해 막힌 일과 못 받은 회신이 통째로 빠졌다(2026-12-28 실측) → 코드가 내가 PM 인 프로젝트에서 뽑는다
    window.QA_STUCK_WORDS = window.QA_STUCK_WORDS || /통관|보관료|customs|storage\s*fee|탄화|빛샘|light\s*leak|황변|재작업|보증\s*(불가|범위|대상)|홀딩(?!\s*(되었던|됐던|되었다가))|on\s*hold|보완\S*\s*(요청|필요)/i;
    /** 🕒 찾은 메일 뒤에 더 온 메일 — 같은 제목이거나, 같은 품번을 같은 사람과 이야기한 것. 이미 답했거나 바뀐 요청을 옛 메일대로 다시 묻는 초안이 나왔다(2026-12-29 실측). 열린 프로젝트, AI 0회 */
    window._qaLater9 = function (text, src) {
        src = src || openSrc(); var gd = src.gd || [], ts = function (m) { return Date.parse(String(m.date || '').replace(' ', 'T')) || 0; }, base = function (m) { return window._qaSubjBase(m.subject) || m.subject; }, em = function (m) { return ([m.sender, m.to].join(' ').match(/[\w.+-]+@[\w.-]+/g) || []).map(function (x) { return x.toLowerCase(); }); }, pn = function (r) { return (Array.prototype.join.call(r, ' ').match(/(?<!\d)\d{6}(?!\d)/g) || []).filter(function (x) { return !/^2\d(0[1-9]|1[0-2])([0-2]\d|3[01])$/.test(x); }); };
        var id = String(window._appUserKey || window._nasAccount || '').toLowerCase() + '@', G = (String(text || '').match(/#G\d+/g) || []).filter(function (x, i, a) { return a.indexOf(x) === i; }).slice(0, 5).map(function (x) { return +x.slice(2); }).filter(function (i) { return gd[i] && gd[i]._mailRaw && !gd[i]._mailRaw.approval; }), O = {}, seen = {};
        G.forEach(function (i) { seen[i] = 1; }); G.forEach(function (i) { var a = gd[i], m = a._mailRaw, t = ts(m), b = base(m), P = pn(a), W = em(m).filter(function (x) { return x.indexOf(id) !== 0; }); if (!t) return;
            gd.forEach(function (r, j) { var y = r && r._mailRaw; if (!y || y.approval || seen[j] || ts(y) <= t || /\[JIRA|jira@/i.test(String(y.subject || '') + y.sender)) return; var same = base(y) === b, near = !same && P.length && pn(r).some(function (x) { return P.indexOf(x) >= 0; }) && em(y).some(function (x) { return W.indexOf(x) >= 0; }); if (same || near) O[j] = { t: ts(y), s: same ? 1 : 0 }; }); });
        var L = Object.keys(O).sort(function (a, b) { return O[b].s - O[a].s || O[b].t - O[a].t; }).slice(0, 7).map(function (j) { var r = gd[j], y = r._mailRaw, d = new Date(O[j].t), pc = window._mailContentParse(r[(src.ci || {}).content]) || {}; return '- ' + (d.getMonth() + 1) + '/' + d.getDate() + ' #G' + j + ' ' + cell(y.sender).replace(/<.*$/, '').replace(/"/g, '').slice(0, 20) + ' "' + cell(y.subject).slice(0, 56) + '": ' + window._qaCutSent9(String(pc.core || '').replace(/\s+/g, ' '), 170); });
        return L.length ? '[위 메일 뒤에 더 온 메일 — 초안은 이것을 기준으로 써라. 이미 답했거나 끝났으면 초안을 만들기 전에 그렇다고 말하고, 요청이 바뀌었으면 바뀐 것을 물어라]\n' + L.join('\n') : '';
    };
    /** ✉️ 받는 분과 마지막으로 오간 메일 한 줄 — 옛 메일대로 쓴 초안을 사람이 알아보게. 말에 품번이 있으면 그 품번이 적힌 것 가운데, 없으면 그분이 보낸 것 가운데 가장 최근 */
    // 결재 부탁 초안에 전혀 다른 일의 메일이 '마지막 메일' 로 붙었다(2026-12-30 실측) → 제목이나 품번, 이름 낱말이 하나라도 겹칠 때만 알린다
    window._qaRelMail9 = function (a, b) { var W = function (x) { return (String(x || '').toLowerCase().match(/\d{6}|[a-z][a-z0-9]{3,}|[가-힣]{2,}/g) || []).filter(function (w) { return !/^(확인|요청|메일|송부|부탁|관련|회신|답장|결재|공유|검토|내부|협조|긴급|중요|업무|자료|건|개발|매니저|책임|팀장|써줘|에게|드립니다)/.test(w); }); }, B = W(b); return W(a).some(function (w) { return B.some(function (z) { return z === w || (w.length > 2 && z.indexOf(w) === 0) || (z.length > 2 && w.indexOf(z) === 0); }); }); };
    window._qaToNote9 = async function (to, q, srcs, sj) {
        var E = (String(to || '').toLowerCase().match(/[\w.+-]+@[\w.-]+/g) || []).slice(0, 2); if (!E.length) return ''; srcs = srcs || ((await window._qaSourcesFor('모든 프로젝트 업무')) || {}).srcs || []; var P = (String(q || '').split(' — ')[0].match(/(?<!\d)\d{6}(?!\d)/g) || []), id = String(window._appUserKey || window._nasAccount || '').toLowerCase() + '@', now = Date.now(), A = null, B = null;
        srcs.forEach(function (s) { (s.gd || []).forEach(function (r) { var m = r && r._mailRaw; if (!m || m.approval || /\[JIRA|jira@/i.test(String(m.subject || '') + m.sender)) return; var t = Date.parse(String(m.date || '').replace(' ', 'T')) || 0; if (now - t > 45 * 864e5) return; var f = String(m.sender || '').toLowerCase(), u = String(m.to || '').toLowerCase(), hit = E.some(function (e) { return f.indexOf(e) >= 0; }), rc = E.some(function (e) { return u.indexOf(e) >= 0; }); if (!hit && !rc) return;
            if (P.length && (Array.prototype.join.call(r, ' ') + ' ' + ((window._qaMailOwn && window._qaMailOwn(m.body2000)) || '')).split(/\D+/).some(function (x) { return P.indexOf(x) >= 0; }) && (!A || A.t < t)) A = { t: t, m: m, r: r, s: s, h: hit }; if (hit && f.indexOf(id) < 0 && (!B || B.t < t)) B = { t: t, m: m, r: r, s: s, h: 1 }; }); });
        /* 편지함에만 있는 더 새 답 — 앱에 들어온 것만 보고 옛 날짜를 마지막이라 했다 */ try { var bx9 = window._qaBoxLater9 && await Promise.race([window._qaBoxLater9(new Date(new Date().toDateString()).getTime() - 14 * 864e5), new Promise(function (o) { setTimeout(function () { o(null); }, 6000); })]), DN9 = window._qaAddrNames9 ? window._qaAddrNames9(E, window._qaDirRows9()) : [], nb = (bx9 || []).filter(function (y) { return DN9.indexOf(String(y.f || '').replace(/["']/g, '').trim().toLowerCase()) >= 0 && y.t > (B ? B.t : 0) + 3e5 && (!sj || window._qaRelMail9(sj + ' ' + String(q || '').split(' — ')[0], y.sj)); }).sort(function (a, b) { return b.t - a.t; })[0]; if (nb) { var dn = new Date(nb.t); return '받는 분이 마지막으로 보낸 메일(편지함에만 있음): ' + (dn.getMonth() + 1) + '/' + dn.getDate() + ' "' + cell(nb.sj).slice(0, 60) + '" — ' + (/<|DOCTYPE/.test(nb.c || '') ? '' : (window._qaCardNo9 || String)(cell(nb.c || '')).slice(0, 110)) + ' (초안이 이 답을 읽고 쓴 것인지 보세요)'; } } catch (e) { /* 앱에 있는 것만 */ }
        // 같은 제목으로 우리 쪽 누군가가 벌써 답했으면 그것부터 — 동료가 몇 분 뒤 답해 끝난 일에 답장 초안을 걸었다
        var bs = sj && window._qaSubjBase ? window._qaSubjBase(sj) : ''; if (bs && E.some(function (e) { return !/@([\w-]+\.)*kortek\./.test(e); })) { var IN = 0, AN = null; srcs.forEach(function (s) { (s.gd || []).forEach(function (r) { var m = r && r._mailRaw; if (!m || m.approval || window._qaSubjBase(m.subject) !== bs) return; var t = Date.parse(String(m.date || '').replace(' ', 'T')) || 0, f = String(m.sender || '').toLowerCase(), u = (String(m.to || '') + ' ' + (m.cc || '')).toLowerCase(); if (E.some(function (e) { return f.indexOf(e) >= 0; })) IN = Math.max(IN, t); else if (/@([\w-]+\.)*kortek\./.test(f) && E.some(function (e) { return u.indexOf(e) >= 0; }) && (!AN || AN.t < t)) AN = { t: t, m: m, r: r, s: s }; }); });
            var ra9 = window._qaReplyAt9; if (ra9 && Date.now() - ra9.at < 180000) IN = Math.max(IN, ra9.t); /* 편지함에만 있는 새 글에 답하는 중 */ if (AN && IN && AN.t > IN) { var d8 = new Date(AN.t), p8 = window._mailContentParse(AN.r[(AN.s.ci || {}).content]) || {}; return '⚠️ 이 메일에는 우리 쪽에서 이미 답했습니다: ' + (d8.getMonth() + 1) + '/' + d8.getDate() + ' ' + cell(AN.m.sender).replace(/<.*$/, '').replace(/"/g, '').trim().slice(0, 20) + ' — ' + window._qaCutSent9(String(p8.core || '').replace(/\s+/g, ' '), 120) + ' (또 보낼 일인지 보세요)'; } }
        if (B && !A && sj && !window._qaRelMail9(sj + ' ' + String(q || '').split(' — ')[0], B.m.subject)) B = null;
        var z = A || B;
        if (!z) return ''; var d = new Date(z.t), pc = window._mailContentParse(z.r[(z.s.ci || {}).content]) || {};
        return (A ? '받는 분과 ' + P[0] + ' 로 오간 마지막 메일' : '받는 분이 마지막으로 보낸 메일') + ': ' + (d.getMonth() + 1) + '/' + d.getDate() + ' ' + cell(z.m.sender).replace(/<.*$/, '').replace(/"/g, '').trim().slice(0, 20) + ' "' + cell(z.m.subject).slice(0, 60) + '" — ' + window._qaCutSent9((window._qaCardNo9 || String)(String(pc.core || '')).replace(/\s+/g, ' '), 110) + ' (이미 답이 나왔거나 바뀐 것이 없는지 보세요)';
    };
    /** 누가 누구에게 맡겼나 — 상세내용 머리의 [가 → 나] 와 [To do]. 안 주면 AI 가 방향을 뒤집거나 "맡은 사람 없음" 이라 적었다(2026-12-29 실측) */
    window._qaWho9 = function (c) { c = String(c || ''); var h = /\[([^\]\n→]*?)\s*→\s*([^\]\n]+)\]/.exec(c), t = (/\[To\s*do\]([^\n]*)/i.exec(c) || [])[1] || ''; return h ? ' · 부탁: ' + cell(h[1]).slice(0, 20) + ' → ' + cell(h[2]).slice(0, 40) + (t ? ' (' + window._qaCutSent9(t.trim(), 90) + ')' : '') : ''; };
    /** 오기로 한 날이 지났거나 곧인 입고·납품 — 메일 글의 날짜로. files 의 프로젝트만 */
    window._qaArrive9 = function (g, now) {
        var S = {}, lo = now - 10 * 864e5, hi = now + 8 * 864e5; g.forEach(function (src) { (src.gd || []).forEach(function (r, i) { var m = r && r._mailRaw; if (!m || m.approval) return; var t = Date.parse(String(m.date || '').replace(' ', 'T')) || 0; if (!t || now - t > 60 * 864e5) return; var c = String(r[(src.ci || {}).content] || ''), pc = (window._mailContentParse && window._mailContentParse(c)) || {}, x = String(pc.core || '').replace(/\s+/g, ' '), re = /(?<![\d\/.]|["″”]\s?)(\d{1,2})\s*(?:월\s*|\/)(\d{1,2})(?![\d\/]|\s*(?:월|주|차|~|EA|대|set|BTN|button))\s*일?/gi, h; /* '1월 2주차', '1월~2월', 인치 뒤의 1/2 은 날짜가 아니다 */
            while ((h = re.exec(x))) { var y = new Date(t), d = +new Date(y.getFullYear() + (+h[1] < y.getMonth() - 5 ? 1 : 0), h[1] - 1, +h[2]), z = x.slice(h.index, h.index + 40); if (d < lo || d > hi || d - t < 3 * 864e5 || !/입고|납품|도착|납기/.test(z) || /완료|했음|되었/.test(z)) continue; var k = window._qaSubjBase(m.subject) || m.subject; if (S[k] && S[k].t >= t) break; S[k] = { t: t, d: d, src: src, sj: m.subject, core: x, x: '- ' + h[1] + '/' + h[2] + ' 예정 (' + (y.getMonth() + 1) + '/' + y.getDate() + ' 메일' + (src.open ? ' #G' + i : ' [' + String(src.file || '').replace(/\.json$/i, '').slice(0, 26) + ']') + ') ' + window._qaCutSent9(x, 130) + window._qaWho9(c) + (d < now - 864e5 ? ' · 이 날짜는 이미 지났다(왔는지 모름)' : '') }; break; } }); });
        return Object.keys(S).map(function (k) { return S[k]; }).sort(function (a, b) { return a.d - b.d; }).slice(0, 6).map(function (v) { var n = window._qaCame9(v); return n ? v.x.replace(/ · 이 날짜는 이미 지났다\(왔는지 모름\)$/, '') + n : v.x; });
    };
    /** 그 뒤에 "도착했다·입고됐다" 고 알린 메일 — 제목이 달라도 물건 이름 낱말이 넷 이상 같으면 같은 물건으로 본다(도착한 샘플을 "도착 확인 필요" 라고 보고했다, 2026-12-29 실측) */
    window._qaCame9 = function (v) {
        var wd = function (z) { return (String(z || '').toLowerCase().match(/[a-z]{3,}|\d{2,}(?:\.\d)?|[가-힣]{2,}/g) || []).map(function (w) { return w.replace(/(으로|에서|에게|까지|에|이|가|을|를|은|는|의)$/, ''); }).filter(function (w, i, a) { return w.length > 1 && a.indexOf(w) === i && !/^(샘플|요청|공지|발송|진행|확인|완료|예정|프로젝트|kortek|코텍|수량)$/.test(w); }); }, A = wd(v.sj + ' ' + v.core), best = null;
        ((v.src && v.src.gd) || []).forEach(function (r, i) { var m = r && r._mailRaw; if (!m || m.approval) return; var t = Date.parse(String(m.date || '').replace(' ', 'T')) || 0; if (t <= v.t) return; var c = String(((window._mailContentParse && window._mailContentParse(String(r[(v.src.ci || {}).content] || ''))) || {}).core || '').replace(/\s+/g, ' '), h = /(도착|입고|수령)\s*(함|했|하였|됐|됨|되었|완료)|arrived/i.exec(c); if (!h || /(미|안\s*)(도착|입고)/.test(c)) return; var B = wd(m.subject + ' ' + c), n = A.filter(function (w) { return B.indexOf(w) >= 0; }).length; if (n >= 4 && (!best || t > best.t)) best = { t: t, i: i, c: c }; });
        if (!best) return ''; var d = new Date(best.t); return ' · ✅ 뒤 ' + (d.getMonth() + 1) + '/' + d.getDate() + ' 메일' + (v.src.open ? ' #G' + best.i : '') + ': ' + window._qaCutSent9(best.c, 110) + ' — 도착 여부를 다시 묻지 말고 그 뒤 할 일을 적어라';
    };
    /** "비용이 나지 않게 해 달라" 를 "나고 있다" 로 옮겨 적었다(2026-12-29 실측) → 그 글 바로 옆에 적어 준다 */
    var NOTYET9 = function (t) { return String(t || '').replace(/((발생|부과|청구)(을|를)?\s*(막기|방지하기|피하기)\s*위해)/g, '$1(아직 났다는 글은 없다)'); };
    window._qaFeeNote9 = function () { return LD9 && Date.now() - LD9.at < 18e5 ? String(LD9.x || '') : ''; };
    /** 이미 받은 값을 "확인할 일" 로 되풀이했다(EORI 번호, 2026-12-29 실측) — 열린 프로젝트 메일에 값이 적혀 있으면 그 메일을 옆에 적는다 */
    window.QA_KNOWN_VALUE = window.QA_KNOWN_VALUE || [{ ask: /EORI/i, name: 'EORI 번호', val: /EORI[^가-힣\n]{0,24}?\b[A-Z]{2}[A-Z]?\d{6,}/i }, { ask: /HS\s*(CODE|코드)/i, name: 'HS 코드', out: 1, mine: /(we\s*will|we'll|우리는|저희는)\s*use[^\n]{0,20}\d{4}\.?\d{2}[^\n]{0,30}HS/i, val: /HS\s*(CODE|코드)?[^가-힣\n]{0,40}?\b\d{4}\.?\d{2}/i }];
    window._qaKnown9 = function (t, gd) {
        return window.QA_KNOWN_VALUE.reduce(function (x, K) { if (!K.ask.test(x) || x.indexOf('(' + K.name + '는 ') >= 0) return x; var hit = null; (gd || []).forEach(function (r, i) { var m = r && r._mailRaw; var kb = m && String(m.body2000 || m.body || '').slice(0, 1200); if (m && !m.approval && ((K.mine && K.mine.test(kb)) || (!(K.out && /@([\w-]+\.)*kortek\./i.test(String(m.sender || ''))) && K.val.test(kb))) && (!hit || String(m.date) < hit.d)) hit = { i: i, d: String(m.date) }; }); if (hit && x.length > 600) x = x.split('\n').map(function (l) { return /^\s*- /.test(l) && K.ask.test(l) ? l.split(/(?<=[.?!])\s+/).filter(function (z) { return !(K.ask.test(z) && /확인|요청|문의|기다|필요|confirm|check|please|okay|inquiry/i.test(z) && !/^\s*- [^"]{0,60}"/.test(z)); }).join(' ') : l; }).join('\n'); return hit ? x + '\n(' + K.name + '는 ' + (+hit.d.slice(5, 7)) + '/' + (+hit.d.slice(8, 10)) + ' 메일 #G' + hit.i + ' 에 이미 적혀 있다 — 다시 확인할 일로 적지 마라)' : x; }, String(t || ''));
    };
    var LD9 = null; window._qaLead9 = async function () {
        if (LD9 && Date.now() - LD9.at < 3e5) return LD9.x;
        var me = String((window.getActiveUserName && window.getActiveUserName()) || ''), id = String(window._appUserKey || window._nasAccount || '').toLowerCase(), MY = {}, A = [], B = [], N = [], old = 0, day = function (t) { var d = new Date(t); return (d.getMonth() + 1) + '/' + d.getDate(); }, base = function (f) { return String(f || '').replace(/\.json$/i, ''); }; if (!me) return '';
        ((await window._msLoadProjectIndex()) || []).forEach(function (e) { if (!e.completed && String(e.assignee || '').indexOf(me) >= 0) MY[base(e.file_name)] = 1; });
        var g = ((await window._qaSourcesFor('모든 프로젝트 업무')).srcs || []).filter(function (x) { return MY[base(x.file)]; });
        for (var i = 0; i < g.length; i++) { var f = base(g[i].file); healthLeaves(g[i]).leaves.filter(function (x) { if (x.kind !== 'blocked' && x.kind !== 'decision') return false; /* 메일로 들어온 결정·요청은 닫지 않은 옛 줄이 대부분이라 최근 것만 */ var ok = !x.mail || x.e >= Date.now() - (x.kind === 'blocked' ? 60 : 10) * 864e5; if (!ok) old++; return ok; }).slice(0, 4).forEach(function (x) { A.push('- [' + (x.kind === 'blocked' ? '막힌 일' : '결정·요청') + '] ' + f + ' · ' + cell(x.name).slice(0, 70) + (x.mc && x.mc.core ? ' — ' + cell(x.mc.core).slice(0, 80) + window._qaWho9(x.row && x.row[(g[i].ci || {}).content]) : '')); }); String(await window._qaCardLines9(g[i].file)).split('\n').filter(function (l) { return /^- \[/.test(l); }).slice(0, 5).forEach(function (l) { A.push(l.replace(/^- \[/, '- [카드 · ') + ' (' + f + ')'); }); }
        try { var R = await window._qaCommitmentsTool({ q: '모든 프로젝트', _raw: true, _allTopics: true }); ['wait', 'owe'].forEach(function (k) { ((R && R.out && R.out[k]) || []).filter(function (x) { return x.late && !x.news && x.due >= Date.now() - 45 * 864e5 && MY[base(x.src.file)]; }).sort(function (a, b) { return b.due - a.due; }).slice(0, 5).forEach(function (x) { B.push('- [' + (k === 'wait' ? '받을 것' : '줄 것') + ' · 기한 ' + day(x.due) + ' 지남] ' + base(x.src.file) + (x.src.open ? ' #G' + x.g : '') + ' · ' + cell(x.name).slice(0, 50) + ' · 상대 ' + cell(x.party || '').slice(0, 24)); }); }); } catch (e) { /* 있는 것만 */ }
        var M = await window._qaMailHits9(window.QA_STUCK_WORDS, { all: 1, days: 28, max: 10, files: MY, who: 1 }), X = []; try { X = (await window._qaBoxLater9(Date.now() - 14 * 864e5)) || []; } catch (e) { X = []; }
        if (window._qaCardMails9) X = X.concat(window._qaCardMails9(X, Date.now() - 14 * 864e5));   // 보관함에서 기다리는 메일 — 이미 답한 것을 할 일로 적었다
        // 📬 내가 물은 뒤 같은 제목으로 온 답 — 앱에 아직 안 들어온 메일은 계획과 보고에 통째로 빠졌다(2026-12-29 실측)
        var isMe = function (y) { return String(y.w || '').indexOf(me) >= 0 || String(y.f || '').indexOf(me) >= 0 || (id && String((y.w || '') + (y.f || '')).toLowerCase().indexOf(id + '@') >= 0); }, W = {}; X.forEach(function (y) { if (isMe(y) || !y.k || Date.now() - y.t > 10 * 864e5 || !X.some(function (z) { return isMe(z) && z.k === y.k && z.t < y.t; }) || X.some(function (z) { return isMe(z) && z.k === y.k && z.t > y.t; })) return; if (!W[y.k] || W[y.k].t < y.t) W[y.k] = y; });
        var R9 = Object.keys(W).map(function (k) { return W[k]; }).sort(function (a, b) { return b.t - a.t; }).slice(0, 6).map(function (y) { return '- ' + day(y.t) + ' ' + window._qaFromTag9(y.w, y.f, y.c) + ' "' + cell(y.sj).slice(0, 60) + '": ' + window._qaCutSent9(cell(y.c || ''), 170); });
        var re9 = function (y) { return /^\s*(re|fw|fwd)\s*:/i.test(y.sj || '') || (y.k && X.some(function (z) { return z.k === y.k && z.t < y.t && !isMe(z); })); };   // Re: 없이 같은 제목으로 답하는 일이 있다
        var D9 = {}; X.forEach(function (y) { if (isMe(y) && re9(y) && (!D9[y.k] || D9[y.k].t < y.t)) D9[y.k] = y; }); D9 = Object.keys(D9).map(function (k) { return D9[k]; }).sort(function (a, b) { return b.t - a.t; }).slice(0, 12).map(function (y) { return '- ' + day(y.t) + ' "' + cell(y.sj).slice(0, 60) + '": ' + window._qaCutSent9(cell(y.c || ''), 80); });
        var Q9 = X.filter(function (y) { return isMe(y) && !re9(y) && /부탁|요청|바랍|please/i.test((y.c || '') + (y.sj || '')) && !X.some(function (z) { return z.k === y.k && z.t > y.t && !isMe(z); }); }).sort(function (a, b) { return b.t - a.t; }).slice(0, 6).map(function (y) { return '- ' + day(y.t) + ' → ' + cell(String(y.to || '').split(/[\/,<]/)[0]).slice(0, 14) + ' "' + cell(y.sj).slice(0, 60) + '"'; });
        var AR = window._qaArrive9(g, Date.now());
        X = X.filter(function (y) { return Date.now() - y.t < 7 * 864e5; }); X.slice().sort(function (a, b) { return b.t - a.t; }).forEach(function (y) { var to = String(y.to || ''); if (!to || isMe(y) || /^\s*(re|fw|fwd)\s*:/i.test(y.sj || '') || to.indexOf(me) >= 0 || (id && to.toLowerCase().indexOf(id) >= 0) || !/부탁|요청|바랍/.test(y.c || '')) return; var a = X.filter(function (z) { return z.k === y.k && z.t > y.t && z.w && to.indexOf(z.w) >= 0; })[0]; N.push('- ' + day(y.t) + ' ' + cell(y.w).slice(0, 14) + ' → ' + cell(to.split(/[\/,<]/)[0]).slice(0, 14) + ' "' + cell(y.sj).slice(0, 50) + '"' + (a ? ' — ' + a.w + ' 이 ' + day(a.t) + ' 답함' : '')); });
        var U = function (L) { return L.filter(function (l, j) { return L.indexOf(l) === j; }); }; M = String(M || '').replace(/,?\s*(메일\s*)?제목에[^.\n]{0,80}(포함|적혀|기재)[^.\n]*\.?/g, '.'); A = U(A); B = U(B); N = U(N);
        LD9 = { at: Date.now(), x: '', L: A.concat(B, AR, String(M || '').split('\n').filter(Boolean)) }; return LD9.x = window._qaKnown9(NOTYET9('[먼저 볼 것 — 코드가 내가 PM 인 프로젝트에서 뽑았다. 마감 목록보다 앞에 둔다. 한 일에 한 줄(무엇이 · 왜 막혔나 · 다음에 누가 무엇을)로 다시 써서 많아야 12줄, 같은 일은 합치되 빠뜨리지 말고 돈이나 날짜가 걸린 것부터. 꼬리표와 파일 이름을 그대로 베끼지 마라. 카드의 "N일째" 는 그 카드 이름에만 쓰고 다른 업무나 메일에는 그 메일의 날짜를 적어라. 뒤 메일로 풀린 것이 자료에 보일 때만 그렇게 적어라. "부탁: 가 → 나" 는 가가 나에게 맡긴 것이니 방향을 뒤집지 말고, 맡은 사람은 나다. 메일 제목은 앞 메일부터 이어 온 말이라 지금의 부탁이 아닐 수 있으니 본문에 적힌 부탁만 써라]\n■ 막힌 일·결정할 것\n' + (A.join('\n') || '- 없음') + (old ? '\n(그 밖에 닫지 않은 옛 결정·요청 줄 ' + old + '건은 여기 없다 — 답 끝에 건수만 한 줄로)' : '') + '\n■ 기한이 지났는데 소식이 없는 것\n' + (B.join('\n') || '- 없음') + '' + (AR.length ? '\n■ 오기로 한 날이 지났거나 곧인 것 — 왔다는 글이 없으면 "왔는지 확인" 으로 적어라\n' + AR.join('\n') : '') + '\n■ 최근 4주 문제를 알린 메일(같은 제목은 마지막 것)\n' + (M || '- 없음') + (R9.length ? '\n■ 내가 보낸 메일에 온 답(편지함 — 앞부분만 보인다. 안 보이는 날짜나 결론을 짓지 말고 "답이 왔으니 원문을 열어 보기" 로 적어라. 이 프로젝트만 묻는 말이면 다른 제품의 답은 빼라. (=한글) 은 같은 사람이니 한글 이름으로 적고, (사내) 를 고객이라고 적지 마라)\n' + R9.join('\n') : '') + (Q9.length ? '\n■ 내가 부탁했고 아직 답이 안 보이는 메일 — 내가 물은 것이다. "답이 왔는지 보기" 로만 적어라\n' + Q9.join('\n') : '') + (D9.length ? '\n■ 내가 이미 답한 메일 — 이 건을 답할 일로 적지 마라\n' + D9.join('\n') : '') + (N.length ? '\n■ 받는 사람이 내가 아닌 부탁 — 내 할 일로 적지 마라\n' + N.slice(0, 8).join('\n') : '')), window.globalData);
    };
    /** [[마감표]] 를 코드가 만든 줄로 바꾼다 — AI 가 38줄을 다시 쓰느라 1~2분 걸렸다(2026-12-29 실측) */
    window._qaDueFill9 = function (t) { var D = window._qaDueTbl9; if (!(D && Date.now() - D.at < 36e5)) return String(t || '').replace(/(?:^|\n)[^\n]*(?:계획|마감)[^\n]*\n+\s*[-•]?\s*`?\[\[\s*마감표\s*\]\]`?[ \t]*/g, '').replace(/\n?[^\n]*\[\[\s*마감표\s*\]\][^\n]*/g, ''); /* 읽지 못한 표의 자리는 제목째 뺀다 — '(읽지 못했습니다)' 가 메일 본문에 남았다 */ return String(t || '').replace(/`?\[\[\s*마감표\s*\]\]`?/g, function () { return D && Date.now() - D.at < 36e5 ? D.t : '(마감 줄을 읽지 못했습니다)'; }); };
    /** ⏰ 재촉할 것 — 돌릴 때마다 후보와 순서가 바뀌어 "1번" 의 뜻이 달라졌다(2026-12-29 실측). 코드가 기한이 오래 지난 순으로 정한다 */
    window._qaChase9 = async function (L) {
        if (!L) { await window._qaLead9(); L = (LD9 && LD9.L) || []; } var Y = new Date(), dt = function (a, b) { var t = +new Date(Y.getFullYear(), a - 1, +b); return t > Date.now() + 200 * 864e5 ? +new Date(Y.getFullYear() - 1, a - 1, +b) : t; };
        return L.map(function (l) { var m = /\[받을 것 · 기한 (\d+)\/(\d+) 지남\]/.exec(l) || /^- (\d+)\/(\d+) 예정 /.exec(l); if (!m) return null; var t = dt(m[1], m[2]); return t < Date.now() && l.indexOf(' · ✅ 뒤 ') < 0 ? { t: t, x: l.replace(/^- /, '') } : null; }).filter(Boolean).sort(function (a, b) { return a.t - b.t || (a.x < b.x ? -1 : 1); }).slice(0, 8).map(function (o, i) { return (i + 1) + '. ' + o.x; }).join('\n');
    };
    /** 재촉할 1번 건의 메일 원문과 같은 제목의 뒤 메일 — 추가 요청을 "변경된 수량" 이라고 쓰고 처음 목록을 빠뜨렸다(2026-12-29 실측) */
    window._qaChaseSrc9 = async function (line, srcs) {
        var g = /#G(\d+)/.exec(String(line || '')); if (!g) return ''; srcs = srcs || ((await window._qaSourcesFor('모든 프로젝트 업무')) || {}).srcs || [];
        var nm = function (x) { return String(x.file || '').replace(/\.json$/i, ''); }, src = srcs.filter(function (x) { return nm(x) && line.indexOf(nm(x)) >= 0; })[0] || srcs.filter(function (x) { return x.open; })[0], r = src && (src.gd || [])[+g[1]], m = r && r._mailRaw; if (!m) return '';
        var k = function (x) { return String(x || '').replace(/^\s*((re|fw|fwd|답장|전달)\s*:\s*)+/i, '').replace(/\s+/g, '').toLowerCase(); }, t0 = Date.parse(String(m.date || '').replace(' ', 'T')) || 0, seen = {};
        var L = (src.gd || []).map(function (y) { return y && y._mailRaw; }).filter(function (y) { return y && k(y.subject) === k(m.subject) && (Date.parse(String(y.date || '').replace(' ', 'T')) || 0) >= t0 && !seen[y.date] && (seen[y.date] = 1); }).sort(function (a, b) { return String(a.date) < String(b.date) ? -1 : 1; }).slice(0, 4);
        return L.map(function (y) { return '· ' + String(y.date).slice(0, 16) + ' ' + String(y.sender || '').replace(/<.*/, '').trim() + ': ' + String(y.body || y.body2000 || '').split(/\n?\s*(?:From\s*:|보낸\s*사람\s*:|-{3,}\s*Original|_{10,})/i)[0].replace(/\s+/g, ' ').trim().slice(0, 900) /* _qaMailOwn 은 품목 표 앞에서 잘라 버린다 */; }).join('\n');
    };
    /** 먼저 볼 것 가운데 답에 안 나온 줄 — 넣어 줘도 돌릴 때마다 다른 것이 빠졌다 */
    window._qaLeadMiss9 = function (t, L) {
        L = L || (LD9 && Date.now() - LD9.at < 6e5 && LD9.L) || []; var z = function (x) { return String(x || '').toLowerCase().replace(/[^0-9a-z가-힣]/g, ''); }, h = z(t);
        return L.filter(function (l) { var g = /#G\d+/.exec(l); if (g && new RegExp(g[0] + '(?!\\d)').test(t)) return false; l = l.replace(/^(- \[(?:막힌 일|결정·요청)\].*?) — .*$/, '$1').replace(/ · 부탁: .*$/, ''); var W = (l.replace(/^- .*?": /, '').replace(/^- (\[[^\]]*\]\s*)?/, '').replace(/마지막 메일\S*의 할 일\(이미 했을 수 있다\)/, '').replace(/[A-Za-z]+_[^\s·)]+/g, '').slice(0, 260).match(/[A-Za-z][A-Za-z0-9.\-']{2,}|\d{6}|[가-힣]{3,}/g) || []).map(function (w) { return z(w.replace(/(으로|에서|에게|하여|까지|부터|함|을|를|은|는|이|가|의|에)$/, '')); }).filter(function (w, i, a) { return w.length > 1 && a.indexOf(w) === i; }).slice(0, 14); var ar = /^- (\d{1,2}\/\d{1,2}) 예정/.exec(l); var W2 = ar ? (l.replace(/\([^)]*\)/, '').slice(0, 150).match(/[A-Za-z0-9]{2,}|[가-힣]{2,}/g) || []).map(function (w) { return z(w); }).filter(function (w, i, a) { return !/^(예정|요청|수량|재료|\d{1,2})$/.test(w) && a.indexOf(w) === i; }) : []; if (ar && String(t).split('\n').some(function (y) { var h2 = z(y); return y.indexOf(ar[1]) >= 0 && W2.filter(function (w) { return h2.indexOf(w) >= 0; }).length > 1; })) return false; var hit9 = W.filter(function (w) { return h.indexOf(w) >= 0; }).length, pn9 = (l.match(/[A-Z]{2,}\d{3,}[A-Z0-9-]*|(?<!\d)\d{6}(?!\d)/g) || []).some(function (w) { return t.indexOf(w) >= 0; }); if (pn9 && hit9 > 2) return false; /* 품번이 같고 낱말도 겹치면 이미 적은 일 */ return W.length > 1 && hit9 < W.length * 0.3; });
    };
    /** 🗓 계획에 늘 드는 두 조회(그룹웨어 일정, 그 기간에 기한인 약속·회신)를 미리 — AI 가 부르고 기다리는 한 바퀴를 줄인다 */
    /** "1월 중순" 을 1/15 기한으로, 남이 맡은 회신을 내 일로 적었다(2026-12-29 실측) → 어림 날짜는 어림이라고, 맡은 사람이 따로 있으면 그 이름을 */
    window._qaDueSay9 = function (x, me, who) {
        var d = new Date(x.due), r = x.src && (x.src.gd || [])[x.g], c = String((r && r[(x.src.ci || {}).content]) || ''), m = d.getMonth() + 1;
        if (who) { var f = String(((window._mailContentParse && window._mailContentParse(c)) || {}).from || '').trim(); return f && me && f.indexOf(me) < 0 ? ' · 회신을 맡은 사람 ' + f + '(내가 아니다 — 됐는지 확인만)' : ''; }
        var w = d.getDate() === 15 ? '중순' : d.getDate() >= 28 ? '말' : d.getDate() <= 5 ? '초' : ''; return w && new RegExp('(?<!\\d)' + m + '월\\s*' + w).test(c) && !new RegExp('(?<!\\d)' + m + '\\s*[\\/월]\\s*' + d.getDate() + '(?!\\d)').test(c) ? m + '월 ' + w + '쯤(정해진 날이 아니다)' : m + '/' + d.getDate();
    };
    window._qaPlanExtra9 = async function (lo, hi) {
        var me = String((window.getActiveUserName && window.getActiveUserName()) || ''), day = function (t) { var d = new Date(t); return (d.getMonth() + 1) + '/' + d.getDate(); }, two = function (n) { return ('0' + n).slice(-2); };
        var C = (async function () { var c = await window._qaRunTool('gw_calendar', { from: window._qaYmd9(Math.max(lo, Date.now())), to: window._qaYmd9(hi - 1) }); if (!c || !c.ok) return '- 읽지 못함(그룹웨어) — 일정은 빠졌다고 밝혀라'; return (c.rows || []).filter(function (x) { return x.type !== 'holiday'; }).slice(0, 40).map(function (x) { var d = new Date(x.start); return '- ' + day(d) + (x.allDay ? '' : ' ' + two(d.getHours()) + ':' + two(d.getMinutes())) + ' ' + cell(x.title).slice(0, 60) + ' (올린 사람 ' + cell(x.creator || '') + ')'; }).join('\n') || '- 없음'; })();
        var K = (async function () { var MY = {}; ((await window._msLoadProjectIndex()) || []).forEach(function (e) { if (!e.completed && me && String(e.assignee || '').indexOf(me) >= 0) MY[String(e.file_name || '').replace(/\.json$/i, '')] = 1; }); var R = await window._qaCommitmentsTool({ q: '모든 프로젝트', _raw: true, _allTopics: true }), O = []; ['wait', 'owe'].forEach(function (k) { ((R && R.out && R.out[k]) || []).forEach(function (x) { var f = String(x.src.file || '').replace(/\.json$/i, ''); if (!MY[f] || x.news || !(x.due >= Math.min(lo, Date.now() - 864e5) && x.due < hi)) return; O.push({ t: x.due, x: '- ' + window._qaDueSay9(x, me) + ' [' + (k === 'wait' ? '받을 것' : '줄 것') + '] ' + f + ' · ' + cell(x.name).slice(0, 60) + ' · 상대 ' + cell(x.party || '').slice(0, 24) + window._qaDueSay9(x, me, 1) }); }); }); return O.sort(function (a, b) { return a.t - b.t; }).slice(0, 14).map(function (o) { return o.x; }).join('\n') || '- 없음'; })();
        var g = await Promise.all([C.catch(function () { return '- 읽지 못함'; }), K.catch(function () { return '- 읽지 못함'; })]);
        return '\n[그룹웨어 일정 — 앱이 읽어 왔다. 다시 조회하지 마라]\n' + g[0] + '\n[그 기간에 기한인 받을 것·줄 것 — 앱이 읽어 왔다. 다시 조회하지 마라]\n' + g[1];
    };
    /** 📅 내가 PM 인 프로젝트마다 그 기간에 마감인 간트 줄 — AI 가 고르면 돌릴 때마다 다른 프로젝트가 빠졌다(2026-12-28 실측) */
    window._qaRangeDue9 = async function (lo, hi) {
        var me = String((window.getActiveUserName && window.getActiveUserName()) || ''), IX = {}, O = [], Q = [], day = function (t) { var d = new Date(t); return (d.getMonth() + 1) + '/' + d.getDate(); }; ((await window._msLoadProjectIndex()) || []).forEach(function (e) { if (!e.completed) IX[String(e.file_name).replace(/\.json$/i, '')] = String(e.assignee || ''); });
        ((await window._qaSourcesFor('모든 프로젝트 업무')).srcs || []).forEach(function (src) { var f = String(src.file || '').replace(/\.json$/i, ''); if (!me || (IX[f] || '').indexOf(me) < 0) return; var L = healthLeaves(src).leaves.filter(function (x) { return !x.mail && x.kind !== 'done' && x.e >= lo && x.e < hi; }).sort(function (a, b) { return a.e - b.e; }); if (!L.length) { Q.push(f); return; } O.push('■ ' + f + ' ' + L.length + '건: ' + L.slice(0, 9).map(function (x) { return day(x.e) + ' ' + cell(x.name).slice(0, 34); }).join(' · ') + (L.length > 9 ? ' … 외 ' + (L.length - 9) + '건' : '')); });
        var WE = []; for (var w9 = lo; w9 < hi && WE.length < 12; w9 += 864e5) { var y9 = new Date(w9).getDay(); if (!y9 || y9 === 6 || (window.KOR_HOLIDAYS || []).indexOf(window._qaYmd9(w9)) >= 0) WE.push(day(w9)); }
        window._qaDueTbl9 = { at: Date.now(), t: O.map(function (l) { return l.replace(/^■ /, '- ').replace(/ \d+건: /, ': '); }).join('\n') || '- 없음' };
        return (WE.length ? '[쉬는 날 ' + WE.join('·') + ' — 할 일을 이 날짜에 적지 말고 다음 근무일로]\n' : '') + '[그 달에 마감인 간트 줄 — 코드가 내가 PM 인 프로젝트를 모두 읽었다. 셈할 때만 보고 옮겨 적지 마라. 적을 자리에는 [[마감표]] 라고만 쓰면 앱이 이 줄들로 바꾼다]\n' + (O.join('\n') || '- 없음') + (Q.length ? '\n마감이 없는 프로젝트: ' + Q.join(', ') : '');
    };
    /** 편지함 보낸 사람 — 메일 주소로 주소록의 한글 이름을 붙이고 사내인지 적는다(사내 분의 영문 이름을 고객이라고 적었다, 2026-12-29 실측) */
    window._qaFromTag9 = function (w, f, c) {
        var e = (String(f || '').match(/[\w.+-]+@[\w.-]+/) || [''])[0].toLowerCase(), n = cell(w).slice(0, 24), A = []; try { A = (window.AddressBook && window.AddressBook.load && window.AddressBook.load()) || []; } catch (x) { A = []; }
        // 편지함 목록은 이름만 준다 — 주소록의 영문 이름, 없으면 글 속 '○○팀 ○○○ 책임입니다' 로 찾는다(한 사람일 때만)
        if (!e) { var k = n.toLowerCase(), one = function (t) { var X = A.filter(t).map(function (p) { return p.name; }).filter(function (x, i, a) { return a.indexOf(x) === i; }); return X.length === 1 ? X[0] : ''; }, sg = /([가-힣]{2,4})\s*(?:책임매니저|책임|선임|수석|매니저|팀장|파트장|사원)?\s*(?:입니다|드림)/.exec(String(c || '')), kn = !/^[A-Za-z][\w.'-]*\s+[A-Za-z]/.test(n) || /\b(sales|team|support|info|admin|service|center|noreply)\b/i.test(n) ? '' : one( /* 'sales' 같은 공용 이름은 어느 회사나 쓴다 — 업체를 사내 분으로 적었다 */ function (p) { return p && /^[가-힣]{2,4}$/.test(p.name || '') && String(p.nameEn || '').trim().toLowerCase() === k; }) || (sg && one(function (p) { return p && p.name === sg[1] && /@([\w-]+\.)*kortek\./i.test(p.email || ''); })); return n + (kn ? '(=' + kn + ')(사내)' : ''); }
        var h = A.filter(function (p) { return p && String(p.email || '').trim().toLowerCase() === e && /^[가-힣]{2,4}$/.test(p.name || ''); })[0]; return n + (h && n.indexOf(h.name) < 0 ? '(=' + h.name + ')' : '') + (/@([\w-]+\.)*kortek\./.test(e) ? '(사내)' : '(회사 밖)');
    };
    /** 👥 우리 직원의 영문 이름 = 한글 이름 — 메일 머리의 사내 주소와 주소록으로 짝짓는다(이름을 코드에 적지 않는다). 영업 담당을 고객이라고 적었다(2026-12-29 실측) */
    var IN9 = null; window._qaInNames9 = function (gd, book) {
        if (!gd && IN9 && Date.now() - IN9.at < 6e5 && IN9.f === window.currentDriveFileName) return IN9.x;
        var A = book; if (!A) { try { A = (window.AddressBook && window.AddressBook.load && window.AddressBook.load()) || []; } catch (e) { A = []; } } var by = {}, M = {}, gen = /^(sales|team|support|info|admin|service|center|noreply|mars|itam|master|kortek|kim|lee|park|choi|cho|jung|jeong|jang|lim|song|kang|yoon|oh|han|shin|seo|kwon|hwang|ahn)$/i, re = /"?([A-Za-z][A-Za-z.\-]{2,}(?: [A-Za-z][A-Za-z.\-]*)*)"?\s*<([\w.+-]+@(?:[\w-]+\.)*kortek\.[\w.]+)>/gi;
        A.forEach(function (p) { if (p && /^[가-힣]{2,4}$/.test(p.name || '')) String(p.email || '').toLowerCase().split(/[,;\s]+/).forEach(function (e) { if (e) by[e] = p.name; }); });
        (gd || window.globalData || []).forEach(function (r) { var m = r && r._mailRaw; if (!m) return; [m.sender, m.to, m.cc].forEach(function (f) { var h; re.lastIndex = 0; while ((h = re.exec(String(f || '')))) { var k = h[1].trim(); if (!gen.test(k) && by[h[2].toLowerCase()]) (M[k] = M[k] || {})[by[h[2].toLowerCase()]] = 1; } }); });
        var id0 = String(window._appUserKey || window._nasAccount || '').toLowerCase(), dp0 = (A.filter(function (p) { return p && id0 && String(p.email || '').toLowerCase().indexOf(id0 + '@') === 0; })[0] || {}).dept; if (dp0) A.forEach(function (p) { var k = String((p && p.nameEn) || '').trim(); if (p && p.dept === dp0 && k.length > 2 && /^[가-힣]{2,4}$/.test(p.name || '')) (M[k] = M[k] || {})[p.name] = 1; });   // 한 낱말 영문 이름(부서 사람)을 "앱에 없는 사람" 이라고 했다
        var x = Object.keys(M).filter(function (k) { return Object.keys(M[k]).length === 1; }).slice(0, 60).map(function (k) { return k + ' = ' + Object.keys(M[k])[0]; }).join(' · '); if (!gd) IN9 = { at: Date.now(), f: window.currentDriveFileName, x: x }; return x;
    };
    /** 이름마다 회사 밖 사람인지·영문 이름이면 한글 이름을 붙인다(주소록에 정확히 있을 때만) */
    window._qaWhoTag9 = function (s) {
        var A = []; try { A = (window.AddressBook && window.AddressBook.load && window.AddressBook.load()) || []; } catch (e) { A = []; } if (A.length < 20) return s;
        return String(s || '').split(/\s*,\s*/).map(function (n) { var x = n.replace(/\(.*?\)/g, '').replace(/\s*(책임매니저|책임|선임|매니저|수석|팀장|님|외)\s*$/g, '').trim(), k = x.toLowerCase(); if (/^[가-힣]{2,4}$/.test(x)) return A.some(function (p) { return p && p.name === x; }) ? n : n + '(회사 밖)'; if (/^[A-Za-z][A-Za-z .'-]+$/.test(x)) { var h = A.filter(function (p) { return p && String(p.nameEn || '').trim().toLowerCase() === k; }); return h.length === 1 ? n + '(=' + h[0].name + ')' : n; } return n; }).join(', ');
    };
    window._qaRowWho9 = function (text) {
        var src = openSrc(), gd = src.gd || [], ci = src.ci || {}, G = {}, out = []; text = String(text || ''); (text.match(/#G\d+/g) || []).forEach(function (x) { G[+x.slice(2)] = 1; });
        Object.keys(G).slice(0, 40).forEach(function (i) { var r = gd[i], m = r && r._mailRaw; if (!m || m.approval) return; var c = String(r[ci.content] || ''), h = /\[([^\]\n]*?)\s*→\s*([^\]\n]+)\]/.exec(c), td = (/\[To\s*do\]([^\n]*)/i.exec(c) || [])[1] || ''; var sd9 = window._qaSelfDo9(m); if (!h && !td && !sd9) return; var d = new Date(Date.parse(String(m.date || '').replace(' ', 'T'))); out.push('- #G' + i + ' ' + (isNaN(d) ? '' : (d.getMonth() + 1) + '/' + d.getDate() + ' ') + (h ? window._qaWhoTag9(h[1].trim()) + ' → ' + window._qaWhoTag9(h[2].trim()) : '') + ' "' + cell(m.subject).slice(0, 50) + '"' + (td ? ' 할 일: ' + window._qaCutSent9(td.trim(), 140) : '') + (sd9 ? ' ▷ 보낸 사람' + (h ? '(' + h[1].trim() + ')' : '') + '이 하겠다고 쓴 것: ' + sd9 : '')); });
        return out.length ? '[업무마다 그 메일의 보낸 사람 → 받는 사람과 할 일 — 담당은 간트 담당 칸보다 이것으로 정한다. 할 일에 이름이 있으면 그 사람이다. ▷ 에 적힌 것은 보낸 사람의 일이니 받는 사람에게 넘기지 마라. 이름도 ▷ 도 없으면 받는 사람. (회사 밖) 이면 보낸 사람이 그 사람에게 물어볼 일이다. 영문 이름 옆 (=한글) 은 같은 사람이니 한글 이름으로 적어라. 닫힘 알림은 끝난 일이다]\n' + out.join('\n') : '';
    };
    // 🧯 부품 단종 연락 — AI 가 다른 제품의 보드와 수급이 불안한 보드를 첫 후보로 권했다(2026-12-28 실측) → 지금 쓰는 부품과, 대체·순위·수급을 적은 문장을 날짜와 함께 코드가 준다(AI 0회)
    window.QA_ALT_WORDS = window.QA_ALT_WORDS || /단종|\bEOL\b|\bLTB\b|last\s*(time\s*)?buy|대체\s*(품|재|부품|자재|모델|검토)?|[1-3]\s*순위|수급|second\s*source|\bALT\s*\d?\b|alternat/i;
    window._qaAltNews9 = async function (q) {
        var g = (await window._qaSourcesFor(q)).srcs || [], me = g[0] || {}, td = me.open ? (window.tabData || {}) : (me.td || {}), now = Date.now(), A = [], B = [], S = {}, W = window.QA_ALT_WORDS;
        var parts = []; ((td.projectModels || (window.projectMeta || {}).models || []) || []).forEach(function (m) { (m.materials || []).forEach(function (x) { if (x && (x.ktkPn || x.description)) parts.push((m.unitId || '') + ' ' + (x.category || '') + ' ' + (x.ktkPn || '') + ' ' + cell(x.description || '').slice(0, 50)); }); });
        // 어떤 부품인지 말했으면 그 부품 이야기를 앞에 — 분석 글에는 순위와 까닭이 빠질 때가 있어 본인이 쓴 원문 줄도 본다
        var KD = [[/AD|보드|스케일러|scaler/i, /AD\s*(BD|board|보드)|scaler|스케일러|메인\s*보드/i, /AD BOARD/], [/패널|panel|LCM/i, /패널|panel|LCM/i, /PANEL/], [/컨버터|conv/i, /컨버터|converter|CONV/i, /CONVERTER/], [/터치|touch/i, /터치|touch/i, /TOUCH|TSP/], [/커넥터|컨넥터|connector|하네스/i, /커넥터|컨넥터|connector|harness|하네스/i, /HARNESS/]].filter(function (k) { return k[0].test(String(q).replace(/[A-Z]{3,}\d*/g, function (x) { return /^(LCM|PANEL|TOUCH|CONV)/.test(x) ? x : ''; })); })[0];
        var NM = KD ? parts.filter(function (x) { return KD[2].test(x); }).map(function (x) { return x.split(' ').pop().split(/[-_,]/)[0]; }).filter(function (x) { return x.length > 3; }) : [], onK = function (z) { return KD && (KD[1].test(z) || NM.some(function (n) { return z.toUpperCase().indexOf(n.toUpperCase()) >= 0; })); }, ST = /[1-3]\s*순위|우선\s*순위|단종|\bEOL\b|\bLTB\b|불안정|부족|second\s*source/i;
        var OW9 = {}, take = function (src, L, days, open) { (src.gd || []).forEach(function (r, i) { var m = r && r._mailRaw; if (!m || m.approval) return; var t = Date.parse(String(m.date || '').replace(' ', 'T')) || 0; if (!t || now - t > days * 864e5) return; var pc = window._mailContentParse(r[(src.ci || {}).content]) || {}, tx = [m.subject, pc.core, pc.prob, pc.issue, pc.todo].filter(Boolean).join('. ').replace(/\s+/g, ' '), z = tx.split(/(?<=[.!?。]|다\.|함\.)\s/).filter(function (x) { return W.test(x.replace(/계정\s*대체|대체\s*(청구|공휴일|휴일)|수급\s*(관리|일정)/g, '')) && !/^\s*((re|fw|fwd)\s*:)/i.test(x); }).slice(0, 2).join(' '), ow = String(m.body2000 || m.body || '').replace(/^[>\s]+/gm, '').split(/\n+|(?<=[.!?。])\s+/).filter(function (x) { return x.length < 400 && ST.test(x) && (!KD || onK(x)) && !OW9[x.slice(0, 40)] && (OW9[x.slice(0, 40)] = 1); }).slice(0, 3).join(' / ').replace(/\s+/g, ' '); if (ow && z.indexOf(ow.slice(0, 20)) < 0) z = '(원문) ' + ow + (z ? ' · ' + z : ''); if (!z) return; var k = m.date + '|' + m.subject; if (S[k]) return; S[k] = 1; var d = new Date(t); L.push({ t: t, w: (/[1-3]\s*순위|우선\s*순위|단종|\bEOL\b|\bLTB\b|불안정|부족|second\s*source/i.test(z) ? 1 : 0) + (onK(z) ? 2 : 0), x: '- ' + (d.getMonth() + 1) + '/' + d.getDate() + (open ? ' #G' + i : ' [' + String(src.file || '').slice(0, 28) + ']') + ' ' + cell(pc.from || '').slice(0, 14) + ' "' + cell(m.subject).slice(0, 44) + '": ' + window._qaCutSent9(z, 260) }); }); };
        take(me, A, 200, me.open); ((await window._qaSourcesFor('모든 프로젝트 업무')).srcs || []).forEach(function (src) { if (src.file !== me.file) take(src, B, 90, false); });
        var by = function (a, b) { return b.t - a.t; };
        var mt = me.meta || (me.open ? window.projectMeta : {}) || {}, who = Object.keys(mt).filter(function (k) { return /담당자$/.test(k) && mt[k]; }).map(function (k) { return k.replace(/담당자$/, '') + ' ' + mt[k]; }).join(' · ');
        return (who ? '[프로젝트 담당 — 물어볼 사람은 여기서 고른다(보드면 HW, 펌웨어면 FW)] ' + who + '\n' : '') + (parts.length ? '[이 프로젝트의 주요자재 — 지금 쓰는 부품]\n' + parts.slice(0, 24).join('\n') + '\n' : '') + '[이 프로젝트에서 대체·순위·수급·단종을 적은 메일 ' + A.length + '통]\n' + (A.sort(function (a, b) { return b.w - a.w || b.t - a.t; }).slice(0, 14).sort(by).map(function (x) { return x.x; }).join('\n') || '- 찾지 못함') + '\n[다른 프로젝트의 같은 이야기 — 이 제품의 후보로 쓰지 말고 참고로만]\n' + (B.sort(function (a, b) { return b.w - a.w || b.t - a.t; }).slice(0, 6).sort(by).map(function (x) { return x.x; }).join('\n') || '- 찾지 못함');
    };
    /** 📑 어떤 말이 든 메일을 날짜·보낸 사람과 함께 — opts {all: 모든 프로젝트, days, max, and: 같이 있어야 할 말, first: 앞세울 말}. 같은 제목은 마지막 것만 */
    window._qaMailHits9 = async function (re, opts) {
        opts = opts || {}; var g = (await window._qaSourcesFor(opts.all ? '모든 프로젝트 업무' : (opts.q || ''))).srcs || [], S = {}, now = Date.now();
        if (opts.files) g = g.filter(function (x) { return opts.files[String(x.file || '').replace(/\.json$/i, '')]; });
        g.forEach(function (src) { (src.gd || []).forEach(function (r, i) { var m = r && r._mailRaw; if (!m || m.approval || /\[JIRA/i.test(m.subject || '')) return; var t = Date.parse(String(m.date || '').replace(' ', 'T')) || 0; if (!t || now - t > (opts.days || 200) * 864e5) return; var pc = window._mailContentParse(r[(src.ci || {}).content]) || {}, core = [pc.core, pc.prob, pc.issue].filter(Boolean).join(' '), hay = m.subject + ' ' + core; if (!re.test(hay) || (opts.and && !opts.and.test(hay))) return; if (core.trim().length < 8) core = String((window._qaMailOwn && window._qaMailOwn(m.body2000 || m.body)) || ''); var k = window._qaSubjBase(m.subject) || m.subject, f9 = opts.first && opts.first.test(core) ? 1 : 0; if (S[k] && (S[k].f > f9 || (S[k].f === f9 && S[k].t >= t))) return; var d = new Date(t); S[k] = { t: t, f: f9, x: '- ' + (d.getMonth() + 1) + '/' + d.getDate() + (src.open ? ' #G' + i : ' [' + String(src.file || '').slice(0, 26) + ']') + ' ' + cell(pc.from || '').slice(0, 16) + ' "' + cell(m.subject).slice(0, 56) + '": ' + window._qaCutSent9(core.replace(/\s+/g, ' '), 240) + (opts.who ? window._qaWho9(r[(src.ci || {}).content]) : '') + (opts.to ? ' · 받은 곳: ' + cell(String(m.to || '').replace(/<[^>]*>|[\w.+-]+@[\w.-]+/g, '').replace(/['"]/g, '').replace(/(\s*,\s*)+/g, ', ')).slice(0, 260) : '') }; }); });
        return Object.keys(S).map(function (k) { return S[k]; }).sort(function (a, b) { return b.f - a.f || b.t - a.t; }).slice(0, opts.max || 12).map(function (x) { return x.x; }).join('\n');
    };
    /** 🚚 운송장 번호가 적힌 발송 공지 — 다른 곳으로 보낸 발송의 번호를 고객 답장에 넣었다(2026-12-29 실측) */
    window._qaAwb9 = async function () {
        var g = (await window._qaSourcesFor('')).srcs || [], S = {}, now = Date.now(); g.forEach(function (src) { (src.gd || []).forEach(function (r, i) { var m = r && r._mailRaw; if (!m || m.approval) return; var t = Date.parse(String(m.date || '').replace(' ', 'T')) || 0, c = String(r[(src.ci || {}).content] || ''), x = String(((window._mailContentParse && window._mailContentParse(c)) || {}).core || '').replace(/\s+/g, ' '); if (now - t > 60 * 864e5 || !/(AWB|운송장|tracking|송장\s*번호)[^가-힣]{0,30}\d{3}/i.test(x)) return; var k = window._qaSubjBase(m.subject) || m.subject; if (S[k] && S[k].t >= t) return; var d = new Date(t); S[k] = { t: t, x: '- ' + (d.getMonth() + 1) + '/' + d.getDate() + (src.open ? ' #G' + i : '') + ' "' + cell(m.subject).slice(0, 90) + '" 받은 곳: ' + cell(String(m.to || '')).slice(0, 90) + ' — ' + x.slice(0, 420) }; }); });
        return Object.keys(S).map(function (k) { return S[k]; }).sort(function (a, b) { return b.t - a.t; }).slice(0, 8).map(function (v) { return v.x; }).join('\n');
    };
    /** 본문에 적힌 운송장 번호가 어느 발송 공지의 것인지 — 사람이 목적지와 수량을 견줄 수 있게(열린 프로젝트, AI 0회) */
    window._qaAwbNote9 = function (body, gd) {
        var n = function (z) { return String(z || '').replace(/[^0-9A-Z]/gi, '').toUpperCase(); }, K = (String(body || '').match(/\b[A-Z]{2,4}\d{7,}\b|\b\d{3}-\d{4}[- ]?\d{4}\b|\b1Z[0-9A-Z]{16}\b/g) || []).filter(function (x, i, a) { return a.indexOf(x) === i && !/^0/.test(x); }), O = [], seen = {};
        K.forEach(function (k) { (gd || window.globalData || []).forEach(function (r, i) { var m = r && r._mailRaw; if (!m || n(Array.prototype.join.call(r, ' ')).indexOf(n(k)) < 0) return; var b = window._qaSubjBase ? window._qaSubjBase(m.subject) : m.subject; if (seen[b]) return; seen[b] = 1; O.push('"' + String(m.subject || '').slice(0, 90) + '"'); }); });
        return O.length ? '적힌 운송장 번호는 ' + O.slice(0, 3).join(', ') + ' 의 것입니다. 상대가 물은 발송과 목적지·수량이 같은지 확인해 주세요' : '';
    };
    /** 📦 조립 전 자재 — 열린 프로젝트의 조립 날짜·입고·출고·제작 요청 메일과 곧 마감인 간트 줄(AI 0회) */
    /** 👤 자재 구분마다 담당 칸 — AI 가 돌릴 때마다 다른 사람을 댔다(2026-12-29 실측). 분명하지 않은 구분은 비워 둔다 */
    window.QA_MAT_OWNER = window.QA_MAT_OWNER || [[/^(AD\s*BOARD|CONVERTER)/i, 'HW'], [/^PANEL/i, 'LCM'], [/^TSP/i, 'TSP'], [/^(METAL|MOLD|DIE)/i, '기구']];
    window._qaMatOwner9 = function (M, meta) {
        var seen = {}; return (M || []).map(function (x) { var c = String(x.cat || ''), o = window.QA_MAT_OWNER.filter(function (z) { return z[0].test(c); })[0], w = o ? String((meta || {})[o[1] + '담당자'] || '').trim() : ''; return '- ' + c + ' ' + [x.pn, x.desc].filter(Boolean).join(' ').slice(0, 40) + ' → ' + (w ? w + ' (' + o[1] + ')' : '담당 확인 필요'); }).filter(function (l) { return !seen[l] && (seen[l] = 1); }).slice(0, 16).join('\n');
    };
    /** 출장 신청서 글에서 할 일 대목만 — 출장비와 사람별 금액은 넘기지 않는다 */
    window._qaTripWork9 = function (t) { t = String(t || '').replace(/\\n/g, ' ').replace(/\\+"/g, '"').replace(/\s+/g, ' '); var i = t.search(/상세\s*업무\s*\|/); if (i < 0) i = t.search(/출장\s*목적\s*\|/); if (i < 0) return ''; var z = t.slice(i, i + 1100), e = z.slice(10).search(/출장자\s*\||구\s*분\s*\||항공료|숙박비|일비/); return (e >= 0 ? z.slice(0, e + 10) : z).trim(); };
    /** 📦 입고·제작을 부탁한 메일에서 품목·수량·날짜를 코드가 뽑는다 — AI 가 줄을 고를 때마다 빠뜨리는 줄이 바뀌었다(2026-12-29 실측). 표는 "코드 │ 품목 │ 3 EA" 모양이고 견적·계정대체·재고 문의의 표는 뺀다 */
    window._qaMatRows9 = function (gd, now, not, st) {   // not = 다른 고객 이름(소문자) — 제목에 그것만 있고 우리 이름이 없으면 뺀다
        var R = {}, V = [], md = function (t) { var d = new Date(t); return (d.getMonth() + 1) + '/' + d.getDate(); }, nm = function (x) { return cell(String(x || '').split(/[,;](?=\s*['"]?[^<>]*<)/)[0].replace(/<[^>]*>/g, '').replace(/["']/g, '')).slice(0, 20) || cell(x).slice(0, 24); }, ask = /(입고|제작|납품)\s*(을\s*)?(부탁|바랍|요청)|발주\s*(드립|합니다|진행)/;
        (gd || []).forEach(function (r, i) {
            var m = r && r._mailRaw; if (!m || m.approval) return; if (st >= 0 && String(r[st] || '') === '완료') return; var t = Date.parse(String(m.date || '').replace(' ', 'T')) || 0; if (!t || now - t > 62 * 864e5) return;
            var sj = String(m.subject || ''), b = String(m.body2000 || m.body || '').split(/-{2,}\s*Original Message|보낸\s*사람\s*:|\n\s*From\s*:|\nTừ\s*:/i)[0], base = (window._qaSubjBase ? window._qaSubjBase(sj) : sj) || sj, out = !/@([\w-]+\.)*kortek\./i.test(String(m.sender || ''));
            b = b.replace(/^[ \t]*[-•]\s*(?:(\d{6})\s*:\s*)?([^\n│]{4,80})\n\s*([\d,]+)\s*(EA|SETs?|대|PCS)[ \t]*$/gim, function (a, c, n, q, u) { return (c || 'xxxxxx') + ' │ ' + n.trim() + ' │ ' + q + ' ' + u; });
            if (out) { var v = /([^.\n]{0,60}(발송|출고|납품|입고|선적)\s*(예정|가능)[^.\n]{0,40})/.exec(b.slice(0, 700)); if (v) V.push({ t: t, x: '- ' + md(t) + ' #G' + i + ' ' + nm(m.sender) + ' "' + cell(sj).slice(0, 50) + '": ' + cell(v[1]) }); return; }
            if (!ask.test(b) || /계정\s*대체|반납/.test(sj)) return; if (not) { var lj = sj.toLowerCase(); if (!not.own.some(function (w) { return lj.indexOf(w) >= 0; }) && not.oth.some(function (w) { return lj.indexOf(w) >= 0; })) return; }
            var L = [], re = /^\s*(\d{6}|x{4,6})\s*│\s*([^│\n]+?)\s*│\s*([\d,]+)\s*(EA|SETs?|대|PCS)/gim, h; while ((h = re.exec(b))) L.push({ c: /^x/i.test(h[1]) ? '' : h[1], n: cell(h[2]).replace(/(,-)+$/, '').slice(0, 46), q: h[3] + h[4].toUpperCase() });
            if (!L.length) { h = /수량\s*[:：]\s*([\d,]+)\s*(EA|SETs?|대|PCS|개)/i.exec(b); var h2 = h ? null : /([가-힣A-Za-z][가-힣A-Za-z ]{1,24}?)\s*([\d,]+)\s*(EA|SETs?|대|PCS|개)\s*씩?\s*(를|을)?\s*(제작|입고|납품)/i.exec(b); if (h2 && /견적|\bMC\b|기준/.test(b.slice(Math.max(0, h2.index - 40), h2.index + h2[0].length))) h2 = null; if (h) L.push({ c: '', n: cell(sj.replace(/^((re|fw|fwd)\s*:\s*)+/i, '')).replace(/\s*(제작|입고)?\s*(요청|부탁)의?\s*건?\s*$/, '').slice(0, 60), q: h[1] + h[2] }); else if (h2) L.push({ c: (/^\s*(\d{6})\s*│/m.exec(b) || [])[1] || '', n: cell(h2[1]), q: h2[2] + h2[3] }); }
            if (!L.length) return;
            var d = /(?:일정|납기|납품일?|입고일?|희망일)\s*\]?\s*[:：]?\s*[^\n\d]{0,6}(\d{1,2})\s*(?:월|\/)\s*(\d{1,2})/.exec(b) || /(\d{1,2})\s*(?:월|\/)\s*(\d{1,2})\s*일?\s*(?:\([^)]*\))?\s*까지/.exec(b), y = new Date(t).getFullYear(), dt = d ? +new Date(y + (+d[1] < new Date(t).getMonth() - 5 ? 1 : 0), +d[1] - 1, +d[2]) : 0;
            L.forEach(function (x) { R[(x.c || x.n) + '|' + base] = { t: t, i: i, x: x, dt: dt, sj: sj, f: nm(m.sender), to: nm(m.to) }; });
        });
        var K = Object.keys(R).map(function (k) { return R[k]; }).sort(function (a, b) { return b.t - a.t; }).slice(0, 24);
        return { n: K.length, L: K, rows: K.map(function (k) { return '- ' + (k.x.c ? k.x.c + ' ' : '') + k.x.n + ' | ' + k.x.q + ' | ' + md(k.t) + ' 부탁' + (k.dt ? ', ' + md(k.dt) + ' 까지' + (k.dt < now - 864e5 ? '(날짜 지남)' : '') : ', 날짜 안 적힘') + ' | 부탁한 분 ' + k.f + ' → 받는 곳 ' + k.to + ' | #G' + k.i; }).join('\n'), said: V.sort(function (a, b) { return b.t - a.t; }).slice(0, 6).map(function (v) { return v.x; }).join('\n') };
    };
    /** 자재 확인 답 아래에 붙이는 표 — 줄은 코드가 정한다(AI 는 판단만 쓴다). 제목에 다른 프로젝트 고객 이름만 있는 줄은 뺀다 */
    window._qaMatTable9 = function (M, meta, O, came, now) {
        var md = function (t) { var d = new Date(t); return (d.getMonth() + 1) + '/' + d.getDate(); }, L = ((O || {}).L || []), old = L.filter(function (k) { return now - (k.dt || k.t) > 30 * 864e5; }), nw = L.filter(function (k) { return old.indexOf(k) < 0; });
        var W = String(window._qaMatOwner9 ? window._qaMatOwner9(M, meta) : '').split('\n').map(function (l) { var x = /^- (.*) → (.*)$/.exec(l); return x ? [x[1], x[2]] : null; }).filter(Boolean), one = function (k) { return (k.x.c ? k.x.c + ' ' : '') + k.x.n; };
        return (nw.length ? '**입고·제작을 부탁한 것** (메일에서, 최근 것부터 — 부탁한 기록이지 왔다는 뜻이 아닙니다)\n\n| 품목 | 수량 | 부탁한 날 | 받기로 한 날 | 누가 → 누구에게 | 근거 |\n|---|---|---|---|---|---|\n' + nw.map(function (k) { return '| ' + [one(k), k.x.q, md(k.t), k.dt ? md(k.dt) + (k.dt < now - 864e5 ? ' (지남)' : '') : '안 적힘', k.f + ' → ' + k.to, '#G' + k.i].join(' | ') + ' |'; }).join('\n') : '')
            + (old.length ? '\n\n받기로 한 날이 한 달 넘게 지난 부탁 ' + old.length + '줄: ' + old.map(function (k) { return one(k).slice(0, 26) + ' ' + k.x.q + '(#G' + k.i + ')'; }).join(', ') : '')
            + (W.length ? '\n\n**주요 자재** (프로젝트 개요의 부품)\n\n| 자재 | 왔다는 메일 | 맡은 분 |\n|---|---|---|\n' + W.map(function (w) { var c = (/\d{6}/.exec(w[0]) || [])[0]; return '| ' + w[0] + ' | ' + (c && String(came || '').indexOf(c) >= 0 ? '있음' : '못 찾음 — SAP 재고 확인') + ' | ' + w[1] + ' |'; }).join('\n') : '');
    };
    window._qaNotUs9 = async function (meta) {
        var own = String((meta || {}).메일키워드 || '').toLowerCase().split(/[,;\n]+/).map(function (x) { return x.trim(); }).filter(function (x) { return x.length > 2; }); own = own.concat(own.map(function (x) { return (/^[a-z]{2,}-\d+(?=[\s"”']|$)/.exec(x) || [''])[0]; }).filter(function (x, k, l) { return x && own.indexOf(x) < 0 && l.indexOf(x) === k; }));   // 'SL-1 32"' 로 적어 두면 회의록의 'SL-1' 과 안 맞았다(2026-12-29 실측)
        var mine = (String((meta || {}).고객사 || '') + ' ' + own.join(' ')).toLowerCase(), oth = {};
        try { var X = (await window._msLoadProjectIndex()) || []; (X.projects || X).forEach(function (p) { String(p.customer || '').split('>')[0].toLowerCase().split(/[^a-z]+/).forEach(function (w) { if (w.length >= 4 && !/^(kortek|mediatek|realtek|scaler|game)$/.test(w) && mine.indexOf(w) < 0) oth[w] = 1; }); }); } catch (e) { oth = {}; }
        return { own: own, oth: Object.keys(oth) };
    };
    /** 📬 이 프로젝트 이야기인데 간트에 없는 메일 — 업무 보관함의 대기 카드와 다른 프로젝트로 간 메일을 읽기만 한다(배치는 사람이). 고객 주간 회의 메일이 거기 있어 "고객이 물은 것 0건" 이라고 했다(2026-12-29 실측) */
    window._qaMoreMail9 = async function (days) {
        var src = openSrc(), meta = src.meta || window.projectMeta || {}, nu = await window._qaNotUs9(meta), own = nu.own.filter(function (w) { return w.length >= 4 && !/^\d+$/.test(w); }), now = Date.now(), S = {}, out = [], base = window._qaSubjBase || function (x) { return x; };
        var cu = String(meta.고객사 || '').split('>')[0].toLowerCase().replace(/[^a-z]/g, ''), part = function (m) { return String(m.body2000 || m.body || '').split(/-{2,}\s*Original Message|보낸\s*사람\s*:|\n\s*From\s*:|\nTừ\s*:|\n\s*On [^\n]{6,80} wrote:/i)[0]; };
        // 같은 회의·같은 줄기의 제목(앞 세 낱말)이면 본문에 프로젝트 이름이 없어도 이 프로젝트 이야기일 수 있다 — 형제 프로젝트 이름이 적혀 있으면 뺀다
        var head = function (x) { var w = String(x || '').replace(/^(\s*(re|fw|fwd)\s*:|\s*\[[^\]]*\])+/i, '').toLowerCase().match(/[a-z가-힣]{2,}/g) || []; return w.length >= 3 ? w.slice(0, 3).join(' ') : ''; }, HD = {}, sib = {}, GEN = /^(kortek|panel|display|topper|upright|profile|monitor|touch|scaler|weekly|wheel|content|developers|digital|medium|button|mediatek|realtek|flexible|oled|global|narrow|series|flat|main|dual|model|console|curved|project)$/;
        // 형제 프로젝트의 제품 이름 — "COSMIC UPRIGHT", "Cosmic_Upright" 처럼 띄어쓰기·밑줄로 적혀 있어 낱말로 쪼갠다
        try { var X = (await window._msLoadProjectIndex()) || [], me = String(src.file || '').toLowerCase(); (X.projects || X).forEach(function (p) { if (String(p.file_name || '').replace(/\.json$/i, '').toLowerCase() === me) return; (String(p.file_name || '') + ' ' + [].concat(p.keywords || []).join(' ')).replace(/\.json/ig, '').toLowerCase().split(/[^a-z]+/).forEach(function (w) { if (w.length >= 5 && !GEN.test(w) && cu.indexOf(w) < 0 && !own.some(function (o) { return o.indexOf(w) >= 0 || w.indexOf(o) >= 0; })) sib[w] = 1; }); }); } catch (e) { sib = {}; } sib = Object.keys(sib);
        var hasSib = function (z) { return sib.some(function (x) { return new RegExp('(^|[^a-z])' + x + '([^a-z]|$)').test(z); }); }, hasOwn = function (z) { return own.some(function (x) { return z.indexOf(x) >= 0; }); };
        (src.gd || []).forEach(function (r) { var m = r && r._mailRaw, h; if (m && !m.approval && !hasSib(String(m.subject || '').toLowerCase()) && cu && [m.sender, m.to, m.cc, String(m.body2000 || '').slice(0, 3000)].join(' ').toLowerCase().indexOf('@' + cu) >= 0 && (h = head(m.subject))) HD[h] = 1; });
        var key = function (m) { return base(m.subject) + '|' + String(m.date || '').slice(0, 13); };
        (src.gd || []).forEach(function (r, i) { var m = r && r._mailRaw; if (m && !m.approval) S[key(m)] = 1; });
        var PK = [], add = function (m, w, ok) { if (!m || m.approval || !m.subject || /\[JIRA/i.test(m.subject)) return; var t = Date.parse(String(m.date || '').replace(' ', 'T')) || 0; if (!t || now - t > (days || 45) * 864e5) return; var k = key(m); if (S[k]) return; var b = part(m), z = (m.subject + ' ' + b).toLowerCase(); if (!ok && !hasOwn(z) && !(HD[head(m.subject)] && !hasSib(z) && hasOwn(String(m.body2000 || m.body || '').toLowerCase()))) { if (b.length < 260 && /^\W*(hi[^\n]*\n)?\W*(and |many )?(thanks|thank\s*you|noted|well\s*received)/i.test(b)) PK.push([m, w]); return; } S[k] = 1; var ppl = [m.sender, m.to, m.cc].join(' ').toLowerCase(); out.push({ t: t, m: m, b: b, w: w, ext: !!cu && cu.length >= 3 && new RegExp('@[\\w.-]*' + cu).test(ppl), from: !!cu && new RegExp('@[\\w.-]*' + cu).test(String(m.sender || '').toLowerCase()) }); };
        try { ((window.TaskInbox && (window._qaCards ? window._qaCards() : window.TaskInbox.load())) || []).forEach(function (x) { if (x && x.status === '대기') add(x.mailRaw, '업무 보관함'); }); } catch (e) { /* 보관함 없이 */ }
        try { ((await window._qaSourcesFor('모든 프로젝트 업무')).srcs || []).forEach(function (z) { if (z.open) return; (z.gd || []).forEach(function (r) { add(r && r._mailRaw, '다른 프로젝트에 담긴 메일'); }); }); } catch (e) { /* 이 프로젝트 것만 */ }
        // [2026-12-31 실측] "고맙다" 만 적힌 고객 회신은 제품 이름이 없어 빠졌고, 그래서 이미 답한 부탁을 답했는지 확인하라고 했다 → 담은 글과 같은 제목이면 함께 담는다
        PK.forEach(function (x) { if (out.some(function (o) { return base(o.m.subject) === base(x[0].subject); })) add(x[0], x[1], 1); });
        return out.sort(function (a, b) { return b.t - a.t; });
    };
    /** 고객과 주고받은 최근 메일의 원문(우리가 새로 쓴 부분만) — 간트에 있는 것과 없는 것 모두 */
    window._qaCustTalk9 = async function (days, max, re) {
        var src = openSrc(), cu = String((src.meta || window.projectMeta || {}).고객사 || '').split('>')[0].toLowerCase().replace(/[^a-z]/g, ''); if (cu.length < 3) return ''; var rx = new RegExp('@[\\w.-]*' + cu), now = Date.now(), L = (await window._qaMoreMail9(days)).filter(function (x) { return x.ext; }), S = {};
        (src.gd || []).forEach(function (r, i) { var m = r && r._mailRaw; if (!m || m.approval) return; var t = Date.parse(String(m.date || '').replace(' ', 'T')) || 0; if (!t || now - t > (days || 45) * 864e5 || !rx.test([m.sender, m.to, m.cc].join(' ').toLowerCase())) return; L.push({ t: t, m: m, b: String(m.body2000 || m.body || '').split(/-{2,}\s*Original Message|보낸\s*사람\s*:|\n\s*From\s*:|\n\s*On [^\n]{6,80} wrote:/i)[0], w: '#G' + i, from: rx.test(String(m.sender || '').toLowerCase()) }); });
        return L.sort(function (a, b) { return b.t - a.t; }).filter(function (x) { var k = Math.round(x.t / 6e4) + '|' + x.m.subject; if (S[k] || (re && !re.test(x.m.subject + ' ' + x.b))) return false; if (!re) { var bs = 'n|' + (window._qaSubjBase ? window._qaSubjBase(x.m.subject) : x.m.subject).replace(/^shipping notice.*/i, 'shipping notice'), n9 = S[bs] || 0; if (x.b.length < 260 && /^\W*(hi[^\n]*\n)?\W*(and |many )?(thanks|thank\s*you|noted|well\s*received)/i.test(x.b) && !/\?|please/i.test(x.b)) { if (!x.from) return false; x.ty = 1; return (S[k] = 1); } if (n9 >= 3 && !/\?/.test(x.b.slice(0, 700)) && !(x.from && /please/i.test(x.b))) return false; S[bs] = n9 + 1; } return (S[k] = 1); }).slice(0, 40).map(function (x) {
            var b = x.b.replace(/\n\s*(Sincerely|Best\s*regards|Regards|Thanks\s*(and|&)|감사합니다|고맙습니다)[\s\S]*$/i, '').replace(/[ \t]+/g, ' ').replace(/\n\s*\n+/g, '\n').trim();
            if (x.ty) return '■ ' + (new Date(x.t).getMonth() + 1) + '/' + new Date(x.t).getDate() + ' ' + new Date(x.t).toTimeString().slice(0, 5) + ' 고객이 보냄 (' + x.w + ') ' + cell(String(x.m.sender || '').replace(/<[^>]*>/, '')).slice(0, 24) + ' "' + cell(x.m.subject).slice(0, 60) + '": 받았다·고맙다는 답 — 이분이 이보다 먼저 부탁한 것은 답을 받은 것이다'; if (!re && b.length < 40) return ''; if (re) b = b.split(/(?<=[.?!])\s+|\n/).filter(function (z) { return re.test(z); }).slice(0, 4).join(' / ');
            return '■ ' + (new Date(x.t).getMonth() + 1) + '/' + new Date(x.t).getDate() + ' ' + new Date(x.t).toTimeString().slice(0, 5) + ' ' + (x.from ? '고객이 보냄' : '우리가 보냄') + ' (' + x.w + ') ' + cell(String(x.m.sender || '').replace(/<[^>]*>/, '')).slice(0, 24) + ' "' + cell(x.m.subject).slice(0, 70) + '"\n' + b.replace(/(\n[^\n]*│[^\n]*){2,}/g, '\n(표 줄임)').slice(0, re ? 420 : 1000); }).filter(Boolean).slice(0, max || 12).join('\n');
    };
    /** 📬 편지함에는 왔는데 간트에 아직 없는 소식 — 취소된 가공을 확인하라고 했다(2026-12-29 실측). 간트와 같은 줄기의 뒤 메일이거나 프로젝트를 부르는 말이 든 것. 자동 알림은 뺀다 */
    window.QA_BOX_AUTO = window.QA_BOX_AUTO || /no-?reply|jira|mailer|postmaster|\bmars@|알람|알림\s*메일/i;
    window._qaBoxPick9 = function (box, gd, own, base) {
        var LT = {}; (gd || []).forEach(function (r) { var m = r && r._mailRaw; if (!m || m.approval) return; var t = Date.parse(String(m.date || '').replace(' ', 'T')) || 0, k = base(m.subject) || m.subject; if (t > (LT[k] || 0)) LT[k] = t; });
        var mx = Object.keys(LT).reduce(function (a, k) { return Math.max(a, LT[k]); }, 0), md = function (t) { var d = new Date(t); return (d.getMonth() + 1) + '/' + d.getDate(); };
        return (box || []).filter(function (y) { if (!y.c || y.c.length < 15 || window.QA_BOX_AUTO.test(y.f + ' ' + y.sj)) return false; var k = base(y.sj) || y.sj; if (LT[k]) return y.t > LT[k] + 6e4; var h = (y.sj + ' ' + y.c).toLowerCase(); return y.t > mx && own.some(function (w) { return w.length >= 3 && h.indexOf(w) >= 0; }); }).sort(function (a, b) { return b.t - a.t; }).filter(function (y, i, l) { var k = base(y.sj) || y.sj; return l.findIndex(function (z) { return (base(z.sj) || z.sj) === k; }) === i; })   /* 줄기마다 마지막 하나 — 여러 통 오간 줄기가 취소 소식을 밀어냈다 */.sort(function (a, b) { var f = function (y) { return /정정|취소|보류|변경합니다/.test(y.c) ? 1 : 0; }; return f(b) - f(a) || b.t - a.t; }).slice(0, 10).map(function (y) { return '- ' + md(y.t) + ' ' + cell(y.w || y.f).replace(/["']/g, '').slice(0, 20) + ' → ' + cell(String(y.to).replace(/<[^>]*>|["']/g, '')).slice(0, 30) + ' "' + cell(y.sj).slice(0, 60) + '": ' + y.c.replace(/\s+/g, ' ').slice(0, 280); });
    };
    window._qaBoxLate9 = async function () {
        try { if (!window._qaBoxLater9) return ''; var src = openSrc(), b = await Promise.race([window._qaBoxLater9(Date.now() - 10 * 864e5), new Promise(function (z) { setTimeout(function () { z(null); }, 8000); })]); if (!b) return ''; var own = (await window._qaNotUs9(src.meta || window.projectMeta)).own, L = window._qaBoxPick9(b, src.gd, own, window._qaSubjBase || function (x) { return x; }); return L.length ? '\n[편지함에만 있는 더 최근 소식 — 앞부분만 읽음. 위의 글과 다르면 이쪽이 맞다. 취소됐다고 적힌 일은 할 일로 쓰지 마라]\n' + L.join('\n') + '\n' : ''; } catch (e) { return ''; }
    };
    /** 📰 자재 줄기마다 가장 최근 두 통의 글 — 한 달 반 전의 납기 예상을 쓰고 엿새 전의 재질 확정·재가공 부탁을 빠뜨렸다(2026-12-29 실측). 간트에 아직 없는 편지함의 뒤 메일도 붙인다 */
    window._qaMatThreads9 = function (gd, now, box) {   // box = 편지함의 최근 메일(간트에 아직 없는 것)
        var T = {}, base = window._qaSubjBase || function (x) { return x; }, own = window._qaMailOwn || function (x) { return x; }, RE = /입고|발주|납기|사출|다이\s*캐스팅|주조|NCT|금형|재질|가공|부자재|원자재|제작\s*(요청|부탁|바랍)|샘플\s*(제작|확인|입고)/i, came = [], md = function (t) { var d = new Date(t); return (d.getMonth() + 1) + '/' + d.getDate(); }, nm = function (x) { return cell(String(x || '').split(/[,;](?=\s*['"]?[^<>]*<)/)[0].replace(/<[^>]*>/g, '').replace(/["']/g, '')).slice(0, 20); };
        (gd || []).forEach(function (r, i) { var m = r && r._mailRaw; if (!m || m.approval || /\[JIRA/i.test(m.subject || '')) return; var t = Date.parse(String(m.date || '').replace(' ', 'T')) || 0; if (!t || now - t > 62 * 864e5) return; var b = String(own(m.body2000 || m.body) || '').replace(/(\n?[^\n]*(TEL|FAX|Mobile|E-mail|Address|주\s*소)\s*:[^\n]*)+/gi, ' ').replace(/\s+/g, ' ').trim(), k = base(m.subject) || m.subject; if (b.length < 15) return; (T[k] = T[k] || []).push({ t: t, i: i, b: b, m: m, h: RE.test(m.subject + ' ' + b) }); if (/샘플\s*(을|은)?\s*(확인|수령)\s*했|잘\s*받았|입고\s*(완료|됐|되었)/.test(b.slice(0, 160)) && !/(자료|메일|도면|파일|회신|견적|문서)\S{0,2}\s*(잘\s*)?받았/.test(b.slice(0, 160))) came.push('- ' + md(t) + ' #G' + i + ' ' + nm(m.sender) + ' "' + cell(m.subject).slice(0, 50) + '": ' + b.slice(0, 130)); });
        var L = Object.keys(T).map(function (k) { return T[k].sort(function (a, b) { return b.t - a.t; }); }).filter(function (l) { return l.some(function (x) { return x.h; }); }).sort(function (a, b) { return b[0].t - a[0].t; }).slice(0, 8);
        return { came: came, x: L.map(function (l) { var bk = base(l[0].m.subject) || l[0].m.subject, Y = (box || []).filter(function (y) { return y.c && y.t > l[0].t + 6e4 && (base(y.sj) || y.sj) === bk; }).sort(function (a, b) { return b.t - a.t; }).slice(0, 2), p = l.slice(0, 2), t9 = l.filter(function (x, n) { return n > 1 && /D\s*\+\s*\d+|발주\s*(일\s*)?기준/.test(x.b); })[0], po9 = '', se9 = t9 && (/[\w.+-]+@[\w.-]+/.exec(t9.m.sender || '') || [])[0]; if (se9) { var P9 = l.filter(function (x) { return x.t > t9.t && String(x.m.to || '').indexOf(se9) >= 0 && /\bPO\b|발주서/.test(x.b) && /전송|송부|발행/.test(x.b); }).pop(), d9 = /D\s*\+\s*(\d+)\s*(?:~|-)?\s*(\d+)?/.exec(t9.b); if (P9) po9 = ' 실제 발주서는 ' + md(P9.t) + ' #G' + P9.i + ' 에 나갔다' + (d9 ? ' → 같은 일수면 ' + md(P9.t + d9[1] * 864e5) + (d9[2] ? '~' + md(P9.t + d9[2] * 864e5) : '') : ''); } return '■ "' + cell(l[0].m.subject).slice(0, 64) + '" ' + l.length + '통\n' + Y.map(function (y) { return '  - ' + md(y.t) + ' (편지함, 간트에 아직 없음) ' + nm(y.f || y.w) + ': ' + y.c.replace(/\s+/g, ' ').slice(0, 300) + '\n'; }).join('') + p.map(function (x) { return '  - ' + md(x.t) + ' #G' + x.i + ' ' + nm(x.m.sender) + ' → ' + nm(x.m.to) + ': ' + x.b.slice(0, 330); }).join('\n') + (t9 ? '\n  - (옛 예상) ' + md(t9.t) + ' #G' + t9.i + ': ' + t9.b.slice(0, 200) + ' ← 발주 날을 기준으로 한 예상이다.' + (po9 || ' 실제 발주가 늦었으면 그만큼 밀린다') : ''); }).join('\n') };
    };
    window._qaMatReady9 = async function () {
        var OW9 = '', IN9 = []; try { OW9 = window._qaMatOwner9((window._dgCollect() || {}).materials, window.projectMeta); } catch (e) { OW9 = ''; } try { IN9 = await window._qaMailHits9(/입고\s*(처리\s*(가|는)?\s*)?(완료|했|됐|되었|되어\s*있)|(도착|수령)\s*(완료|했|하였|함)|잘\s*받았|샘플\s*(을\s*)?확인\s*했/i, { days: 60, max: 8 }) || []; } catch (e) { IN9 = []; }
        var A = await window._qaMailHits9(/조립|양산\s*지원|생산\s*일정|assembly/i, { days: 60, max: 8, first: /\d{1,2}\s*[\/월]\s*\d{1,2}/ }), B = await window._qaMailHits9(/입고|출고|도착|선적|발송|제작\s*(요청|완료)|납기|ETA|arriv|shipp/i, { days: 45, max: 16, first: /입고|도착|완료/ });
        var src = ((await window._qaSourcesFor('')).srcs || [])[0], now = Date.now(), G = []; if (src) G = healthLeaves(src).leaves.filter(function (x) { return !x.mail && x.kind !== 'done' && x.e > now - 21 * 864e5 && x.e < now + 21 * 864e5; }).sort(function (a, b) { return a.e - b.e; }).slice(0, 12).map(function (x) { var d = new Date(x.e); return '- ' + (d.getMonth() + 1) + '/' + d.getDate() + ' 마감 ' + cell(x.name).slice(0, 60); });
        // 📝 출장·생산 신청서 본문의 조립 날짜 — 메일에는 없고 결재 문서에만 있었다(2026-12-29 실측)
        var V = []; ((src && src.gd) || []).forEach(function (r, i) { var m = r && r._mailRaw; if (!m || !m.approval) return; var t = Date.parse(String(m.date || '').replace(' ', 'T')) || 0; if (now - t > 60 * 864e5) return; var b = String(m.body2000 || '').replace(/\s+/g, ' '), re = /조립|양산\s*지원/g, h, X = []; while ((h = re.exec(b)) && X.length < 3) { var z = b.slice(Math.max(0, h.index - 60), h.index + 70); if (/\d{1,2}\s*[\/월.]\s*\d{1,2}/.test(z)) { X.push(z); re.lastIndex = h.index + 70; } } if (X.length) V.push({ t: t, x: '- ' + (new Date(t).getMonth() + 1) + '/' + new Date(t).getDate() + ' #G' + i + ' ' + cell(m.approval.formName || m.subject).slice(0, 30) + ': ' + X.join(' … ') }); });
        // 결재 본문은 앱에 안 남는 일이 많다 — 출장 신청서는 번호를 넘겨 AI 가 열어 보게 한다
        var T9 = []; ((src && src.gd) || []).forEach(function (r, i) { var m = r && r._mailRaw, a = m && m.approval; if (!a || !/출장/.test((a.formName || '') + m.subject) || /보고/.test(a.formName || '')) return; var t = Date.parse(String(m.date || '').replace(' ', 'T')) || 0; if (now - t < 60 * 864e5) T9.push({ t: t, x: '- #G' + i + ' ' + (a.docNum ? '문서번호 ' + a.docNum : 'docId=' + a.id) + ' "' + cell(m.subject).slice(0, 80) + '"', a: a, d: new Date(t) }); });
        T9 = T9.sort(function (a, b) { return b.t - a.t; }).slice(0, 2);
        // ⚡ 신청서를 AI 가 하나씩 열어 70초가 넘었다 → 앱이 같이 읽어 둔다(한 건 0.4초, 읽기만 · 그룹웨어 화면은 안 옮긴다)
        var DX9 = await Promise.all(T9.map(async function (v) { try { var d = await Promise.race([window._qaApprDocSafe(v.a.id ? { docId: String(v.a.id) } : { docNum: v.a.docNum }), new Promise(function (z) { setTimeout(function () { z(null); }, 7000); })]); return d ? window._qaTripWork9(typeof d === 'string' ? d : JSON.stringify(d)) : ''; } catch (e) { return ''; } })), allRead9 = !T9.length || DX9.every(Boolean);
        T9 = T9.map(function (v, i) { return v.x + (DX9[i] ? ' (' + (v.d.getMonth() + 1) + '/' + v.d.getDate() + ' 올림): ' + DX9[i] : ''); });
        var OD9 = ''; try { OD9 = String(await window._qaMailHits9(/제작\s*(을\s*)?요청|발주(?!\s*마감|발주서\s*마감)|입고\s*요청|납품\s*(예정|요청)|사출물|다이\s*캐스팅|\bNCT\b/i, { days: 60, max: 8 }) || ''); } catch (e) { OD9 = ''; }
        var MR9 = null; try { MR9 = window._qaMatRows9((src && src.gd) || [], now, await window._qaNotUs9(window.projectMeta), ((src && src.ci) || {}).status); } catch (e) { MR9 = null; }
        var TH9 = { came: [], x: '' }; try { var BX8 = window._qaBoxLater9 ? await Promise.race([window._qaBoxLater9(now - 10 * 864e5), new Promise(function (z) { setTimeout(function () { z(null); }, 8000); })]) : null; TH9 = window._qaMatThreads9((src && src.gd) || [], now, BX8); IN9 = String(IN9.join ? IN9.join('\n') : IN9).split('\n').concat(TH9.came).filter(Boolean); } catch (e) { /* 줄기 소식 없이 */ }
        try { window._qaMatTbl9 = { at: Date.now(), x: window._qaMatTable9((window._dgCollect() || {}).materials, window.projectMeta, MR9, String(IN9.join ? IN9.join('\n') : IN9), now) }; } catch (e) { window._qaMatTbl9 = null; }
        if (window._qaMatTbl9 && TH9.came.length) window._qaMatTbl9.x = '**받았다고 적힌 메일**\n' + TH9.came.slice(0, 5).join('\n') + '\n\n' + window._qaMatTbl9.x;
        var me9 = String((window.projectMeta || {})['기구담당자'] || '').trim(); if (me9) OW9 += '\n- 사출물·NCT·다이캐스팅·브라켓·포장 같은 기구 부품 → ' + me9 + ' (기구)';
        window._qaCameList9 = { at: Date.now(), L: String(IN9.join ? IN9.join('\n') : IN9).split('\n').filter(function (l) { return /입고\s*(처리\s*(가|는)?\s*)?(완료|했|됐|되)/.test(l) && !/마감\s*자료|취소/.test(l); }) };
        A = V.sort(function (a, b) { return b.t - a.t; }).slice(0, 4).map(function (v) { return v.x; }).concat(A || []).join('\n');
        return (T9.length ? (allRead9 ? '[출장 신청서 본문 — 조립 날짜는 여기 것을 먼저 쓴다. 두 장이 다르면 나중에 올린 것이 바뀐 날짜다. 둘 다 적어라]\n' : '[출장 신청서 — 조립 날짜가 여기 적혀 있을 수 있다. 전자결재 문서 내용 도구에 docId 나 문서 번호를 넣어 열고 날짜를 먼저 확인해라(많아야 2건). 간트의 조립 날짜와 다르면 둘 다 적어라]\n') + T9.join('\n') + '\n' : '') + (await window._qaBoxLate9()) + (TH9.x ? '[자재 줄기마다 가장 최근 글 — 이것을 먼저 쓴다. 아래 다른 칸의 글이 이보다 오래됐으면 이쪽이 맞다]\n' + TH9.x + '\n' : '') + '[조립 이야기가 적힌 신청서와 메일 — 신청서의 날짜를 먼저 보아라]\n' + (A || '- 찾지 못함') + '\n[자재의 요청·출고·입고 메일 — 요청만 있으면 왔다는 뜻이 아니다]\n' + (B || '- 찾지 못함') + '\n[왔다는 말이 든 메일 — 어떤 품목이 왔는지 글에 적힌 것만 "왔다고 적힘" 으로 하고 표에서 빠뜨리지 마라]\n' + (String(IN9.join ? IN9.join('\n') : IN9) || '- 찾지 못함') + (MR9 && MR9.n ? '\n[코드가 메일 표에서 뽑은 입고·제작 부탁 — 품목 | 수량 | 날짜 | 누가 누구에게 | 근거. 이 표는 앱이 답 아래에 그대로 붙이니 옮겨 적지 마라. 부탁일 뿐 왔다는 뜻이 아니다]\n' + MR9.rows : '') + (MR9 && MR9.said ? '\n[업체가 언제 보내겠다고 답한 것]\n' + MR9.said : '') + '\n[발주했거나 제작·입고를 부탁한 메일 — 표에 없는 것 가운데 조립에 걸리는 것만 골라라]\n' + (OD9 || '- 찾지 못함') + '\n[담당 — 이 표대로만 적고 표에 없는 자재는 "담당 확인 필요"]\n' + (OW9 || '- 없음') + '\n[간트에서 앞뒤 3주에 마감이고 아직 닫지 않은 줄]\n' + (G.join('\n') || '- 없음') + (allRead9 ? '\n[재료는 여기까지 다 읽었다 — 조회하지 말고 바로 써라]' : '');
    };
    // 💵 견적 비교 — 메일은 부품을 "sheet-metal", "BKT" 처럼 적고 금액은 표에 있어 낱말 찾기로는 못 찾았다 → 부품을 부르는 말을 모아 금액이 든 메일만 원문 둘레와 함께 준다(AI 0회)
    window.QA_QUOTE_PART = window.QA_QUOTE_PART || [[/브라켓|브래킷|bracket|bkt/i, /브라켓|브래킷|bracket|\bbrkt\b|\bbkt\b|sheet-?\s*metal|\bNCT\b/i], [/가스켓|개스킷|gasket/i, /가스켓|개스킷|gasket|foam/i], [/커버|cover/i, /커버|cover/i], [/하네스|케이블|harness|cable/i, /하네스|케이블|harness|cable/i], [/유리|글라스|glass/i, /유리|글라스|glass/i], [/패널|panel|lcm/i, /패널|panel|\blcm\b/i], [/나사|스크류|screw/i, /나사|스크류|screw/i], [/금형|mold|tool/i, /금형|\bmou?ld|tooling/i]];
    window._qaQuote9 = async function (q) {
        var K = window.QA_QUOTE_PART.filter(function (k) { return k[0].test(q); }).map(function (k) { return k[1]; }), g = (await window._qaSourcesFor(q)).srcs || [], now = Date.now(), S = {}, L = [], PR = /[$₩]\s*\d[\d,.]*|\d[\d,]{2,}\s*원|│\s*\d[\d,]*\.\d{2}\s*(?=│|\n|$)|\d+(\.\d+)?\s*(USD|usd|불)\b/;
        var add = function (t, w, sj, b, f, gi) { b = String(b || '').split(/-{2,}\s*Original Message|보낸\s*사람\s*:|From\s*:|\nTừ\s*:/)[0].replace(/[ \t]+/g, ' ').replace(/\n\s*(주 ?소|Address|TEL|FAX|Mobile|Company)\s*:[^\n]*/gi, ''); var qs9 = /견적|quotation|rfq/i.test(sj) && /\d\s*(EA|units|set|대)/i.test(b); if (!t || now - t > 150 * 864e5 || (!PR.test(b) && !qs9)) return; var hay = sj + ' ' + b, n = K.filter(function (k) { return k.test(hay); }).length; if (K.length ? !n : !/견적|quot|rfq|단가|unit\s*price/i.test(hay)) return; if (!/견적|quot|rfq|단가|unit\s*price|금형|tooling|cost|비용|인상|price/i.test(hay)) return; var k9 = Math.round(t / 6e4) + sj; if (S[k9]) return; S[k9] = 1; var p = Math.max(0, b.search(PR)), a = Math.max(0, p - 260); L.push({ t: t, n: n + (/견적|quot|rfq/i.test(hay) ? 1 : 0) + (now - t < 45 * 864e5 ? 1 : 0), x: '■ ' + (new Date(t).getMonth() + 1) + '/' + new Date(t).getDate() + (gi ? ' #G' + gi : '') + ' ' + cell(w).slice(0, 24) + ' "' + cell(sj).slice(0, 60) + '"\n' + (a ? '…' : '') + b.slice(a, a + 1100).trim() }); };
        g.forEach(function (src) { (src.gd || []).forEach(function (r, i) { var m = r && r._mailRaw; if (m && !m.approval) add(Date.parse(String(m.date || '').replace(' ', 'T')) || 0, m.sender, String(m.subject || ''), String(m.body2000 || m.body || ''), src.file, src.open ? i : 0); }); });
        // 여러 제품을 한 표에 적은 주간 회의 메일은 다른 프로젝트에 들어 있기도 하다 — 이 프로젝트를 부르는 말이 본문에 있을 때만
        try { if (g.length === 1) { var tk9 = String((g[0].meta || {}).메일키워드 || '').split(/[,;\n]+/).concat(q.match(/[A-Za-z][A-Za-z0-9-]{3,}/g) || []).map(function (x) { return x.trim().toLowerCase(); }).filter(function (x) { return x.length >= 4; }); ((await window._qaSourcesFor('모든 프로젝트 업무')).srcs || []).forEach(function (src) { if (src.file === g[0].file) return; (src.gd || []).forEach(function (r) { var m = r && r._mailRaw; if (!m || m.approval) return; var b = String(m.body2000 || m.body || ''), h = (m.subject + ' ' + b).toLowerCase(); if (tk9.some(function (k) { return h.indexOf(k) >= 0; })) add(Date.parse(String(m.date || '').replace(' ', 'T')) || 0, m.sender, String(m.subject || ''), b, '', 0); }); }); } } catch (e) { /* 이 프로젝트 것만으로 */ }
        try { if (g[0] && window._pmAgent && window._pmAgent.mails) { var b9 = await Promise.race([window._pmAgent.mails(g[0].file, { days: 45 }), new Promise(function (z) { setTimeout(z, 9000); })]); ((b9 && b9.L) || []).forEach(function (x) { add(x.t, x.mine ? '우리' : x.who, String(x.sj || ''), String(x.body || ''), '', 0); }); } } catch (e) { /* 간트에 든 메일만으로 */ }
        L.sort(function (a, b) { return b.n - a.n || b.t - a.t; }); L = L.slice(0, 9).sort(function (a, b) { return b.t - a.t; });
        return L.length ? '[금액이 적힌 메일 ' + L.length + '통 — 최근 것부터. 날짜는 ■ 뒤의 것이 그 메일의 날짜다(본문에 붙은 옛 메일의 날짜를 쓰지 마라). 견적 부탁과 그 답은 한 줄기면 같은 품목이다. 더 찾지 말고 이것으로 답하라]\n' + L.map(function (x) { return x.x; }).join('\n') : '[금액이 적힌 메일을 찾지 못했다 — "없다" 가 아니라 "찾지 못했다" 로 적고, 첨부 파일에만 있을 수 있다고 알려라]';
    };
    window._qaThreadNews9 = async function (text, max) {
        var src = openSrc(), gd = src.gd || [], G = {}, out = []; (String(text || '').match(/#G\d+/g) || []).forEach(function (x) { G[+x.slice(2)] = 1; }); G = Object.keys(G).slice(0, max || 25); if (!G.length || gd.length < 2) return '';
        var ts = function (v) { return Date.parse(String(v || '').replace(' ', 'T')) || 0; }, by = {}, all9 = {}, put = function (sj, t, w, c) { var k = window._qaSubjBase(sj); if (k && t && c) (all9[k] = all9[k] || []).push({ t: t, w: w, c: c }); if (k && t && c && (!by[k] || by[k].t < t)) by[k] = { t: t, w: w, c: c }; };
        gd.forEach(function (r) { var m = r && r._mailRaw; if (m && !m.approval) { var pc = window._mailContentParse(r[(src.ci || {}).content]) || {}; put(m.subject, ts(m.date), pc.from || '', String(pc.core || '')); } });
        try { var g = window._pmAgent && window._pmAgent.mails ? await Promise.race([window._pmAgent.mails(src.file, { days: 45 }), new Promise(function (z) { setTimeout(z, 9000); })]) : null; ((g && g.L) || []).forEach(function (x) { if (x.src !== 'app') put(x.sj, x.t, x.mine ? '우리' : x.who, String((window._qaMailOwn && window._qaMailOwn(x.body)) || x.body || '')); }); } catch (e) { /* 간트에 든 메일만으로 */ }
        G.forEach(function (i) { var r = gd[i], m = r && r._mailRaw; if (!m || m.approval) return; var h = by[window._qaSubjBase(m.subject)]; if (!h || h.t <= ts(m.date) + 6e4) return; var d = new Date(h.t); out.push('- #G' + i + ' "' + cell(rowName(r, src.ci || {})).slice(0, 40) + '" → 그 뒤 ' + (d.getMonth() + 1) + '/' + d.getDate() + ' ' + cell(h.w).slice(0, 20) + ': ' + window._qaCutSent9(h.c, 150)); });
        // 인증·승인서는 분석 글만 보고 보낸 날과 대상을 틀렸다 → 그 줄기의 메일을 날짜·보낸 사람과 함께 그대로 준다
        var ce9 = {}, cl9 = []; G.forEach(function (i) { var m = gd[i] && gd[i]._mailRaw; if (!m || m.approval || !/인증|성적서|승인서|\b(UL|CE|CB|EMC|NOA|KC|FCC)\b/i.test(String(m.subject || ''))) return; var k = window._qaSubjBase(m.subject); if (ce9[k] || cl9.length >= 4) return; ce9[k] = 1; var sn = {}; cl9.push('■ #G' + i + ' ' + cell(m.subject).slice(0, 60) + '\n' + (all9[k] || []).sort(function (a, b) { return a.t - b.t; }).filter(function (x) { var y = new Date(x.t).toDateString() + x.c.slice(0, 30); if (sn[y]) return false; sn[y] = 1; return true; }).slice(-5).map(function (x) { var d = new Date(x.t); return '  ' + (d.getMonth() + 1) + '/' + d.getDate() + ' ' + cell(x.w).slice(0, 20) + ': ' + window._qaCutSent9(x.c, 150); }).join('\n')); });
        var ct9 = cl9.length ? '\n[인증·승인서 줄기의 메일 차례 — 언제 누가 보냈는지, 어느 모델이 끝났는지는 이것으로만 적어라. 물어본 날을 보낸 날로 적지 마라]\n' + cl9.join('\n') : '';
        if (!out.length) return ct9;
        return out.length ? '[위에 나온 업무의 같은 제목 줄기에서 가장 나중 메일 — 위 내용과 어긋나면 이것이 지금 상태다. 뒤 메일이 답이면 그 업무를 열린 일로 적지 마라]\n' + out.join('\n') + ct9 : '';
    };
    window._qaMonthClose9 = async function (y, mo) {
        var CM = {}, NO9 = /요청\S*\s*(접수|드립|드림|함|됨|$)|요청합니다|무라|불량|발생/, lo = +new Date(y, mo - 1, 1), hi = +new Date(y, mo, 1), me = String((window.getActiveUserName && window.getActiveUserName()) || ''), IX = {}, O = [], quiet = [];
        ((await window._msLoadProjectIndex()) || []).forEach(function (e) { if (!e.completed) IX[String(e.file_name).replace(/\.json$/i, '')] = String(e.assignee || ''); });
        var g = (await window._qaSourcesFor('모든 프로젝트 업무')).srcs || [];
        g.forEach(function (s) { var U = {}; (s.gd || []).forEach(function (r) { var m = r && r._mailRaw; if (m && m.key && !U[m.key]) { U[m.key] = 1; CM[m.key] = (CM[m.key] || 0) + 1; } }); });   // 여러 프로젝트에 뿌려진 메일은 어느 한 프로젝트의 성과가 아니다
        g.forEach(function (src) {
            var f = String(src.file || '').replace(/\.json$/i, ''); if (!me || (IX[f] || '').indexOf(me) < 0) return;
            var L = healthLeaves(src).leaves, ln = window._qaLateNews9(src.gd, src.ci || {}), day = function (t) { var d = new Date(t); return (d.getMonth() + 1) + '/' + d.getDate(); }, inM = L.filter(function (x) { return !x.mail && x.e >= lo && x.e < hi; });
            var left = inM.filter(function (x) { return x.kind !== 'done'; }), seen = {}, done = inM.filter(function (x) { return x.kind === 'done'; }).map(function (x) { return '  · ' + day(x.e) + ' ' + cell(x.name).slice(0, 60); });
            var news = (src.gd || []).map(function (r) { var m = r && r._mailRaw; if (!m || m.approval) return null; var t = Date.parse(String(m.date || '').replace(' ', 'T')) || 0; if (t < lo || t >= hi) return null; var c = String((window._mailContentParse(r[(src.ci || {}).content]) || {}).core || '').replace(/\s+/g, ' ').trim(); return window._qaDoneNews9(c) && !NO9.test(c) && !/(문의|여부|확인\s*바랍니다|질의)\s*(함|드림|요망)?\s*[.]?\s*$/.test(c) && !((CM[m.key] || 0) > 2) ? { t: t, c: c, k: String(m.subject || '').replace(/^((re|fw|fwd)\s*[:：]\s*)+/i, '').slice(0, 16), b: window.QA_BIG_DONE.test(c) ? 1 : 0 } : null; }).filter(Boolean).sort(function (a, b) { return a.t - b.t; }).filter(function (x) { return seen[x.k] ? false : (seen[x.k] = 1); }).sort(function (a, b) { return b.b - a.b || b.t - a.t; }).slice(0, 4);   // 같은 제목이면 처음 알린 메일의 날짜로
            var cs9 = {}, cert = (src.gd || []).map(function (r) { var m = r && r._mailRaw; if (!m || m.approval || !/인증|성적서|승인서|\b(UL|CB|EMC|NOA)\b/i.test(String(m.subject || ''))) return null; var t = Date.parse(String(m.date || '').replace(' ', 'T')) || 0; if (t < Date.now() - 40 * 864e5) return null; var b = String((window._qaMailOwn && window._qaMailOwn(m.body2000 || m.body)) || '').replace(/\s+/g, ' ').trim(), k = Math.round(t / 6e4); if (b.length < 12 || cs9[k]) return null; cs9[k] = 1; return { t: t, w: cell(String(m.sender || '').replace(/"/g, '').replace(/<.*$/, '').trim() || m.sender).slice(0, 18) + (/@kortek\./i.test(m.sender) ? '(우리)' : ''), s: cell(m.subject).slice(0, 34), b: b }; }).filter(Boolean).sort(function (a, b) { return b.t - a.t; }).slice(0, 7).reverse();
            if (!left.length && !done.length && !news.length) { quiet.push(f); return; }
            O.push('■ ' + f + '\n 끝난 것(간트 ' + done.length + '건)' + (done.length ? '\n' + done.slice(0, 6).join('\n') : '') + (news.length ? '\n 끝났다고 적힌 메일\n' + news.map(function (x) { return '  · ' + day(x.t) + ' ' + window._qaCutSent9(x.c, 130); }).join('\n') : '') + (cert.length ? '\n 인증 메일 차례(원문 — 인증 이야기는 이 날짜·상대·내용으로만, 뒤 메일이 지금 상태)\n' + cert.map(function (x) { return '  · ' + day(x.t) + ' ' + x.w + ' "' + x.s + '": ' + x.b.replace(/^안녕하(십니까|세요)[.,\s]*/, '').slice(0, 150); }).join('\n') : '') + '\n 마감이 지났는데 간트에 안 닫힌 것 ' + left.length + '건' + (left.length ? '\n' + left.slice(0, 8).map(function (x) { return '  · ' + day(x.e) + ' ' + cell(x.name).slice(0, 60) + (x.who ? ' · ' + cell(x.who).slice(0, 20) : '') + ln(x.name, x.e); }).join('\n') : ''));
        });
        return '[' + mo + '월 마감 정리 — 코드가 내가 PM 인 진행 중 프로젝트 ' + (O.length + quiet.length) + '개를 모두 읽었다]\n' + O.join('\n') + (quiet.length ? '\n그 달에 해당하는 것이 없는 프로젝트: ' + quiet.join(', ') : '');
    };
    window._qaWeekReviewTool = async function (args) {
        var q = String((args && args.q) || '');
        var got = await sourcesFor(q);
        var src = got.srcs[0] || openSrc();
        if ((src.gd || []).length < 2) return { summary: '열린 프로젝트가 없다 — 프로젝트를 먼저 열어야 한다.' };
        await ensureMine();
        var max = (window.QA_PROJECT_HEALTH || {}).listMax || 12;
        var base = /지난\s*주|전주|last\s*week/i.test(q) ? 'lastweek' : 'thisweek';
        var wk = rangeOf(base, new Date()), DAY = 86400000;
        var lo = wk[0].getTime(), hi = wk[1].getTime(), nlo = hi + DAY, nhi = hi + 7 * DAY;
        var today = day0(new Date()).getTime();
        // 🗓 [2026-12-10 실측] "지난달 결정된 사항"·"월간 요약" 이 이번 주만 봤다 → 달 단위도(다음 주 준비 범위는 그대로)
        //    AI 가 q 를 '이번 주' 로 바꿔 넘길 때가 있다(실측 '월간 요약해줘' → q=이번 주) — 사람이 쓴 원래 질문도 본다
        var lq = window._qaLoopQuestion, qm = q + ' ' + ((lq && Date.now() - lq.at < 300000) ? String(lq.q || '') : '');
        var mon = /지난\s*달|전\s*달|저번\s*달|last\s*month/i.test(qm) ? 'last' : (/이번\s*달|금월|월간|한\s*달|this\s*month|monthly/i.test(qm) ? 'this' : '');
        if (mon) {
            var n0 = new Date(), y0 = n0.getFullYear(), m0 = n0.getMonth() - (mon === 'last' ? 1 : 0);
            lo = new Date(y0, m0, 1).getTime(); hi = new Date(y0, m0 + 1, 0).getTime();
            if (mon === 'this' && hi > today) hi = today;
            base = mon === 'last' ? 'lastmonth' : 'thismonth';
            var nw = rangeOf('thisweek', new Date()); nlo = nw[1].getTime() + DAY; nhi = nlo + 6 * DAY;
        }
        // [2026-12-07 실측] 월요일 저녁에 "이번 주 주요 이슈는 뭐였어" — 이번 주가 오늘 하루뿐이라 이슈가 거의 없었다.
        //    주 초(월·화)에 묻는 '이번 주' 이슈는 지난주부터 본다(다음 주 준비 범위는 그대로).
        var early = base === 'thisweek' && (today - lo) < 2 * DAY;
        if (early) lo -= 7 * DAY;
        var hl = healthLeaves(src), leaves = hl.leaves;
        var mine = window.QA_GANTT_DATES.mine.test(q);
        if (mine && window._dailyIsMine) leaves = leaves.filter(function (x) { return window._dailyIsMine(x.row, { ci: src.ci || {}, meta: src.meta || {}, members3: src.members3 || [], pmFallback: true }); });
        var inWk = function (t) { return t && t >= lo && t <= hi; };
        var inNext = function (t) { return t && t >= nlo && t <= nhi; };
        var issues = [], facts = [], todos = [];
        leaves.forEach(function (x) {
            if (!x.mail || !inWk(x.s) || !x.mc) return;
            if (x.mc.issue) issues.push({ x: x, t: cell(x.mc.issue).slice(0, 90) + (x.mc.core ? ' ↳ ' + cell(x.mc.core).slice(0, 150) : ''), w: 1 });   // 문제 칸만 보이면 같은 메일에 적힌 해결(재질을 바꿔 완화됨)이 빠졌다
            else if (x.mc.core) facts.push({ x: x, t: x.mc.core });
            if (x.mc.todo && x.kind !== 'done') todos.push({ x: x, t: x.mc.todo });
        });
        var tasks = leaves.filter(function (x) { return !(x.mail && window._ganttMailSkipped(x.row, src.ci || {})); });
        var doneWk = tasks.filter(function (x) { return x.kind === 'done' && inWk(x.e || x.s); });
        var blocked = leaves.filter(function (x) { return x.kind === 'blocked'; });
        var decision = decisionTidy(leaves.filter(function (x) { return x.kind === 'decision'; }), src.gd);
        var nextDue = tasks.filter(function (x) { return x.kind !== 'done' && inNext(x.e); });
        var nextStart = tasks.filter(function (x) { return x.kind !== 'done' && inNext(x.s) && !inNext(x.e); });
        var late = tasks.filter(function (x) { return x.kind !== 'done' && (window._ganttIsOverdue ? window._ganttIsOverdue(x.row, src.ci || {}, today) : (x.e && x.e < today)); });
        var wkName = base === 'lastmonth' ? '지난달' : base === 'thismonth' ? '이번 달' : base === 'lastweek' ? '지난주' : (early ? '지난주~이번 주' : '이번 주');
        var nw9 = window._qaLaterNews(src.gd, src.ci || {}, src.open), mr9 = (src.gd || []).map(function (r, i) { var m = r && r._mailRaw; if (!m || m.approval) return null; var c = window._mailContentParse(r[(src.ci || {}).content]) || {}, co = String(c.core || '').replace(/\s+/g, ' ').trim(); return { i: i, t: Date.parse(String(m.date || '').replace(' ', 'T')) || 0, x: m.subject + ' ' + co, core: co }; }).filter(Boolean), tn9 = window._qaKeyNews9(mr9, src.open), nNews = 0;
        var fmtT = function (p) { var a = nw9(p.x.row), b = tn9((src.gd || []).indexOf(p.x.row)); if (a || b) nNews++; return hLine(p.x) + ' — ' + cell(p.t).slice(0, p.w ? 245 : 90) + (a ? ' ▶ ' + a : '') + (b && a.indexOf(b.slice(-40)) < 0 ? ' ▶ ' + b : ''); };
        var newer = function (a, b) { return b.x.s - a.x.s; }; issues.sort(newer); facts.sort(newer); todos.sort(newer);   // 달 단위로 보면 앞 12건이 월초 것뿐이라 최근 일이 빠졌다
        var L = ['🗓 **' + srcName(src) + '** ' + (mine ? '내 업무 ' : '') + wkName + ' 돌아보기 (' + ymd(lo) + '~' + ymd(hi) + ') · 다음 주 준비 (' + ymd(nlo) + '~' + ymd(nhi) + ') — 간트 칸에서 코드가 모음, AI 0회', ''];
        L.push('【' + wkName + ' 주요 이슈】');
        L = L.concat(hSect('■ 메일로 들어온 문제점', issues, fmtT, max));
        L = L.concat(hSect('■ 메일로 들어온 주요 사실(핵심내용)', facts, fmtT, max));
        var dn9 = mr9.filter(function (o) { return inWk(day0(new Date(o.t)).getTime()) && window._qaDoneNews9(o.core); }).sort(function (a, b) { return b.t - a.t; }); if (dn9.length) nNews++;
        L = L.concat(hSect('■ ' + wkName + ' 확정·완료·발행된 소식(위 문제와 같은 일이면 이쪽이 지금 상태)', dn9, function (o) { var d = new Date(o.t); return '- ' + (d.getMonth() + 1) + '/' + d.getDate() + ' #G' + o.i + ' ' + o.core.slice(0, 170); }, 16));
        L = L.concat(hSect('■ ' + wkName + ' 마감인데 완료로 닫은 업무', doneWk, null, max));
        L.push('');
        L.push('【다음 주를 위해 챙길 것】');
        L = L.concat(hSect('■ 아직 막힌 일', blocked, null, max));
        L = L.concat(hSect('■ 결정·요청 대기', decision, null, max));
        L = L.concat(hSect('■ ' + wkName + ' 메일로 받은 할 일(안 닫힘)', todos, fmtT, max));
        L = L.concat(hSect('■ 다음 주 마감', nextDue.sort(function (a, b) { return a.e - b.e; }), null, max));
        L = L.concat(hSect('■ 다음 주 시작', nextStart.sort(function (a, b) { return a.s - b.s; }), null, max));
        L = L.concat(hSect('■ 이미 지연된 업무(메일 행은 핀셋 켠 것만)', late.sort(function (a, b) { return a.e - b.e; }), (function () { var ln = window._qaLateNews9(src.gd, src.ci || {}); return function (x) { return hLine(x, Math.round((today - x.e) / DAY) + '일 지남') + ln(x.name, x.e); }; })(), max));
        if (got.note) L.push('', got.note);
        if (nNews) L.push('', '⚠️ ▶ 뒤가 더 새 소식이다. 보고 글에는 ▶ 와 확정·완료 소식의 상태로 적고, 앞 글을 지금 진행 중인 일처럼 쓰지 마라. 같은 일인지 모르면 둘 다 날짜를 붙여 적고 이었다고 하지 마라. 일부 모델만 끝났으면 어느 것이 남았는지 적어라. "24시간 안에" 처럼 이미 지난 조건은 앞일로 쓰지 말고 그 날짜와 "결과 확인 안 됨" 으로 적어라. 확정·완료된 일은 끝난 일 묶음에만 넣어라. 간트에서 오래 지연된 줄은 안 닫은 것일 수 있다고 함께 적어라.');
        L.push('', '(메일 행의 문제점·핵심내용·To do 는 메일 분석이 적어 둔 칸 그대로다. 간트 상태를 안 닫은 행이 많으면 "아직 열림" 이 부풀 수 있다.)');
        var cd9 = await window._qaCardLines9(src.file), bx9 = await window._qaBoxNews9(src.file, String((window._qaLoopQuestion || {}).q || '')); if (bx9) L.splice(1, 0, bx9 + '\n');   // 맨 끝에 두면 글자 수 상한에 잘려 AI 가 못 읽었다
        return { summary: src.open ? L.join('\n') + cd9 : L.join('\n').replace(/#G\d+ /g, '') + cd9 };
    };

    // 📦 [2026-12-07 사용자 요청] "proto b 샘플이 언제 몇 set 출고됐는지, 제작했는지 — proto b 이력 정리해줘"
    //    단계(PROTO A/B/C·ES·PP·MP …) 하나의 기록을 모은다: ① 샘플 출고 이력(문서 페이지, 모델별 출고일·수량·의뢰서)
    //    ② 간트 업무 중 그 단계 그룹 아래이거나 이름·내용에 그 단계가 적힌 것(날짜순, 상태) ③ 그중 메일 행의 핵심내용. 읽기만, AI 0회.
    window._qaStageHistoryTool = async function (args) {
        var q = String((args && args.q) || '');
        var m = /(proto|프로토)\s*-?\s*([a-e])\b|(?:^|[^a-z])(es|pp|mp|ev|dv|pv)(?:[^a-z]|$)/i.exec(q);
        if (!m) return { summary: '어느 단계인지 못 읽었다 — 예: "Proto B 이력", "ES 이력".' };
        var stage = m[2] ? 'PROTO ' + m[2].toUpperCase() : m[3].toUpperCase();
        var stRe = m[2] ? new RegExp('(proto|프로토)\\s*-?\\s*' + m[2] + '(?![a-z])', 'i') : new RegExp('(^|[^a-z])' + m[3] + '([^a-z]|$)', 'i');
        var got = await sourcesFor(q);
        var src = got.srcs[0] || openSrc();
        var L = ['📦 **' + srcName(src) + '** ' + stage + ' 이력 (문서 ▸ 샘플 출고 이력 + 간트 — 코드가 모음, AI 0회)', ''];
        // ① 샘플 출고 이력 — 열린 프로젝트만(다른 프로젝트 파일은 tabData 를 들고 있다)
        var td = src.open ? (window.tabData || {}) : (src.td || {});
        // ⓪ [2026-12-08 실측] "이 프로젝트 PP 단계 일정 언제야" — Summary 마일스톤(PP Start/End 계획·실적)을 안 보고 메일만 뒤졌다
        try {
            if (src.open && window.collectTabData) { try { window.collectTabData(); } catch (e) { /* 화면 없음 */ } }
            var msx = msFromTabData(td), key0 = stage.replace(/\s+/g, '').toLowerCase().replace(/^proto[a-e]$/, 'proto');
            var msHit = (window.DOC_MILESTONES || []).filter(function (x) { return x.stage.toLowerCase().indexOf(key0) === 0; });
            if (msHit.length) {
                L.push('■ 마일스톤(Summary ▸ 마일스톤):');
                msHit.forEach(function (x) { L.push('- ' + x.label + ' — 계획 ' + (msx.plan[x.stage] || '미입력') + ' · 실적 ' + (msx.actual[x.stage] || '-')); });
                L.push('');
            }
        } catch (e) { /* 마일스톤 없이 계속 */ }
        var docs = td.documents || {}, hist = [];
        Object.keys(docs).forEach(function (k) {
            var mm = /^proto-req(?:@[^#]*)?(?:#(.*))?$/.exec(k);
            if (!mm || !Array.isArray(docs[k] && docs[k].history)) return;
            docs[k].history.forEach(function (r) {
                if (!r || !stRe.test(String(r.stage || ''))) return;
                hist.push({ model: mm[1] || '', label: window._docRoundLabel ? window._docRoundLabel(r) : r.stage, date: r.date || '', qty: r.qty || '', doc: [r.doc, r.docTitle].filter(Boolean).join(' ') });
            });
        });
        hist.sort(function (a, b) { return String(a.date).localeCompare(String(b.date)); });
        L.push('■ 샘플 출고 이력' + (hist.length ? ' ' + hist.length + '건:' : ': 문서 ▸ Sample Report 의 "샘플 출고 이력" 표에 ' + stage + ' 줄이 없다'));
        var totalQty = 0;
        hist.forEach(function (h) {
            var n = parseFloat(String(h.qty).replace(/[^0-9.]/g, '')); if (!isNaN(n)) totalQty += n;
            L.push('- ' + (h.model ? '[' + h.model + '] ' : '') + h.label + ' · 출고일 ' + (h.date || '-') + ' · 수량 ' + (h.qty || '-') + (h.doc ? ' · 의뢰서 ' + cell(h.doc).slice(0, 60) : ''));
        });
        if (hist.length > 1 && totalQty) L.push('  (수량 합계 ' + totalQty + ')');
        // ② 간트 — 그 단계 그룹 아래 리프 + 이름·내용에 단계가 적힌 리프
        var gd = src.gd || [], ci = src.ci || {}, path = [], rows = [];
        for (var i = 1; i < gd.length; i++) {
            var row = gd[i];
            if (!row || typeof row._level !== 'number') continue;
            var nm = rowName(row, ci);
            path[row._level] = nm; path.length = row._level + 1;
            var nx = gd[i + 1];
            if (nx && typeof nx._level === 'number' && nx._level > row._level) continue;
            var underStage = path.slice(0, -1).some(function (p) { return stRe.test(p || ''); });
            var content = ci.content >= 0 ? String(row[ci.content] || '') : '';
            if (!underStage && !stRe.test(nm) && !stRe.test(content)) continue;
            var s = row._calcStartTs ? day0(row._calcStartTs).getTime() : (ci.start >= 0 ? tsOf(row[ci.start]) : 0);
            var e = row._calcPlanTs ? day0(row._calcPlanTs).getTime() : (ci.plan >= 0 ? tsOf(row[ci.plan]) : 0);
            var st = ci.status >= 0 ? String(row[ci.status] || '').trim() : '';
            var mail = window._ganttRowIsMail ? window._ganttRowIsMail(row, ci) : false;
            var mc = mail && window._mailContentParse ? window._mailContentParse(content) : null;
            rows.push({ g: i, name: nm, s: s, e: e, st: window._ganttStatusLabel ? window._ganttStatusLabel(st) : st, mail: mail, core: mc ? (mc.issue || mc.core || mc.todo || '') : '', under: underStage });
        }
        rows.sort(function (a, b) { return (a.s || a.e) - (b.s || b.e); });
        var plan = rows.filter(function (r) { return !r.mail; }), mails = rows.filter(function (r) { return r.mail; });
        L.push('', '■ 간트 업무(' + stage + ' 그룹 아래·이름에 ' + stage + ') ' + plan.length + '건:');
        plan.slice(0, 25).forEach(function (r) { L.push('- ' + (src.open ? '#G' + r.g + ' ' : '') + cell(r.name).slice(0, 60) + ' (' + ymd(r.s) + '~' + ymd(r.e) + ' · ' + (r.st || '-') + ')'); });
        if (plan.length > 25) L.push('  … 외 ' + (plan.length - 25) + '건');
        L.push('', '■ 메일로 들어온 ' + stage + ' 관련 기록 ' + mails.length + '건(날짜순):');
        mails.slice(-25).forEach(function (r) { L.push('- ' + ymd(r.s) + ' ' + (src.open ? '#G' + r.g + ' ' : '') + cell(r.name).slice(0, 50) + (r.core ? ' — ' + cell(r.core).slice(0, 90) : '')); });
        if (mails.length > 25) L.push('  (앞의 ' + (mails.length - 25) + '건 생략 — 최근 25건)');
        if (got.note) L.push('', got.note);
        L.push('', '(출고 수량·날짜는 샘플 출고 이력 표에 사람이 적은 값이다. 비어 있으면 메일 기록에서 확인해 그 표에 적어 두면 다음부터 바로 나온다.)');
        return { summary: L.join('\n'), shipped: hist.length };
    };

    // 🗂 [2026-12-07 실측] "OBSIDIAN 프로젝트 담당자 누구야" 가 JIRA 프로젝트 목록으로 답했고, "이 제품에 쓰인 패널 뭐야" 는
    //    Project list 25개 제품을 늘어놓았다. 열린 프로젝트(또는 이름이 걸린 프로젝트 파일)의 담당자·모델·주요자재를 읽어 준다(읽기만).
    window._qaProjectInfoTool = async function (args) {
        var q = String((args && args.q) || '');
        var got = await sourcesFor(q);
        if (window._syncProjectModelsFromDom) { try { window._syncProjectModelsFromDom(); } catch (e) { /* 화면 없음 */ } }
        var out = got.srcs.map(function (src) {
            var pm = src.open ? (window.projectMeta || {}) : (src.meta || {});
            var td = src.open ? (window.tabData || {}) : (src.td || {});
            var members = [], emptyRoles = [];
            (window.DOC_MEMBER_ROLES || []).forEach(function (r) {
                var v = String(pm[r.metaKey] || '').trim();
                if (v) members.push(r.role + ': ' + v); else emptyRoles.push(r.role);
            });
            var matLine = function (list) {
                return (list || []).filter(function (m) { return m && (String(m.ktkPn || '').trim() || String(m.description || '').trim()); })
                    .map(function (m) { return String(m.category || '').trim() + ' = ' + [String(m.ktkPn || '').trim(), String(m.description || '').trim()].filter(Boolean).join(' '); });
            };
            var models = (td.projectModels || []).map(function (m) {
                return { model: m.unitId || '', KTKPN: m.KTKPN || '', KTK모델명: m.KTK모델명 || '', 고객모델명: m.고객모델명 || '',
                         프로젝트코드: m.프로젝트코드 || '', 주요자재: matLine(m.materials) };
            });
            if (!models.length) models.push({ model: '', KTKPN: pm.KTKPN || '', KTK모델명: pm.KTK모델명 || '', 고객모델명: pm.고객모델명 || '',
                                              프로젝트코드: pm.프로젝트코드 || '', 주요자재: matLine(td.projectMaterials) });
            // 🏁 [2026-12-14 실측] "KASCADA27 PM 누구고 지금 무슨 단계야" — 단계 칸이 없다며 '비어 있음'. 마일스톤(실적이 지난 마지막 단계 · 다음 계획)으로 지금 단계를 계산
            var stage = '';
            try {
                var ms = src.ms; if (!ms && src.open) { var cx = window._dgCollect ? window._dgCollect() : null; ms = cx && cx.milestones; }
                if (ms && ms.plan) {
                    var tday = day0(new Date()).getTime(), lastDone = null, nxt = null;
                    (window.DOC_MILESTONES || []).forEach(function (m) {
                        var pd0 = ms.plan[m.stage] || '', ad0 = ms.actual[m.stage] || '', pt0 = tsOf(pd0), at0 = tsOf(ad0);
                        if (at0 && at0 <= tday) lastDone = { label: m.label, d: ad0 };
                        else if (!nxt && ((pt0 && pt0 >= tday) || (at0 && at0 > tday))) nxt = { label: m.label, d: pd0 || ad0 };
                    });
                    var anyDate = (window.DOC_MILESTONES || []).some(function (m) { return ms.plan[m.stage] || ms.actual[m.stage]; });
                    if (!anyDate) stage = '알 수 없음 — 프로젝트 개요 ▸ 마일스톤에 계획·실적 날짜가 하나도 없다(채우면 단계를 계산한다)';
                    else stage = (lastDone ? '마지막으로 끝난 단계 ' + lastDone.label + '(실적 ' + lastDone.d + ')' : '끝난 단계 없음') + (nxt ? ' · 다음 ' + nxt.label + '(' + nxt.d + ')' : '') + ' — 프로젝트 개요 ▸ 마일스톤 실적·계획에서 계산';
                }
            } catch (e) { stage = ''; }
            return { project: src.label, open: !!src.open, 고객사: pm.고객사 || '', 팀: pm.팀 || pm.개발팀 || '',
                     인치: pm.인치 || '', 담당자: members, 빈역할: emptyRoles, 모델: models, 단계: stage };
        });
        // 도구 결과는 글 한 덩어리로 — 행 표로 넘기면 담당자·자재 배열이 빠진다(rowsToText 는 평평한 칸만 싣는다)
        var L = [];
        out.forEach(function (p, i) {
            if (i) L.push('');
            // [2026-12-14 실측] '고객사' 칸은 "LNW>COSMIC UPRIGHT BTN" 처럼 고객>프로젝트명 — 답이 그걸 고객사로 읽어 "그 고객사 다른 프로젝트" 가 엉뚱해졌다. 앞부분이 고객사다
            var custP = String(p.고객사 || '').split('>')[0].trim();
            L.push('■ ' + p.project + (p.open ? ' (열린 프로젝트)' : ' (그 프로젝트 파일에서)') + ' · 고객사 ' + (custP || '-') + (String(p.고객사 || '').indexOf('>') > 0 ? ' (고객사>프로젝트명 칸: ' + p.고객사 + ')' : '') + ' · 팀 ' + (p.팀 || '-') + (p.인치 ? ' · ' + p.인치 + '"' : ''));
            L.push('담당자: ' + (p.담당자.length ? p.담당자.join(' / ') : '(비어 있음)'));
            if (p.단계) L.push('개발 단계: ' + p.단계);
            // 👥 [2026-12-10 실측] "SHUFFLER 3.0 PM 이랑 HW 담당자 누구야" — PM 만 답하고 HW 는 말이 없었다(칸이 비어 있었다). 빈 역할을 적어 '비어 있다' 고 말하게
            if (p.빈역할 && p.빈역할.length) L.push('비어 있는 역할(프로젝트 개요 ▸ 멤버에 이름이 없음 — 물으면 "비어 있다" 고 답하라): ' + p.빈역할.join(', '));
            p.모델.forEach(function (m) {
                L.push('- 모델 ' + (m.model || '(기본)') + ': KTK PN ' + (m.KTKPN || '-') + (m.KTK모델명 ? '_' + m.KTK모델명 : '') + ' · 고객 모델명 ' + (m.고객모델명 || '-') + ' · 프로젝트 코드 ' + (m.프로젝트코드 || '-'));
                L.push('  주요자재: ' + (m.주요자재.length ? m.주요자재.join(' | ') : '(비어 있음)'));
            });
        });
        // 🔎 [2026-12-10 실측] 'SHUFFLER 3.0 터치 컨트롤러 뭐야' — 주요자재 줄을 다 넘겼더니 AI 가 PANEL·AD BOARD 를 터치 컨트롤러라고 답했다.
        //    질문이 부품 종류를 물으면 그 구분 줄만 코드가 집어 맨 위에 적는다(없으면 없다고). 말 → 구분은 데이터(QA_PART_KIND_WORDS)
        var kind = (window.QA_PART_KIND_WORDS || []).find(function (k) { return k.re.test(q); });
        if (kind) {
            var norm = function (x) { return String(x || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); };
            var want = kind.cats.map(norm), K = [];
            out.forEach(function (p) {
                p.모델.forEach(function (m) {
                    var hit = m.주요자재.filter(function (line) { var c = norm(line.split(' = ')[0]); return want.some(function (w) { return c === w || c.indexOf(w) === 0; }); });
                    K.push('- ' + p.project + ' · 모델 ' + (m.model || '(기본)') + ': ' + (hit.length ? hit.join(' | ') : '주요자재에 ' + kind.cats[0] + ' 줄이 없음(적혀 있지 않다 — 다른 구분 줄을 이 부품이라고 답하지 마라)'));
                });
            });
            L.unshift('▶ 질문한 부품 ' + kind.cats[0] + ' (주요자재의 그 구분 줄 — 답은 이 줄로):', K.join('\n'), '');
        }
        if (got.note) L.push('', got.note);
        L.push('', '(프로젝트 개요 ▸ 멤버·모델 카드·주요자재에서 읽음. 패널·터치 같은 부품은 주요자재의 그 구분 줄이다.)');
        return { count: out.length, summary: L.join('\n') };
    };
    // 부품 종류 말 → 주요자재 구분(ELEC_CATEGORY_META 이름). 위에서부터 처음 맞는 것 하나
    window.QA_PART_KIND_WORDS = window.QA_PART_KIND_WORDS || [
        { re: /터치\s*(컨트롤러|콘트롤러|ic|칩|ctrl)|touch\s*(ctrl|controller)/i, cats: ['TOUCH CTRL'] },
        { re: /터치\s*(센서|스크린|패널|글라스)|tsp|커버\s*글라스|강화\s*유리|glass/i, cats: ['TSP/GLASS'] },
        { re: /(ad|a\/d)\s*(보드|bd|board)|스케일러|메인\s*보드|scaler/i, cats: ['AD BOARD', 'AD BD'] },
        { re: /led\s*(pcba?|보드|board)/i, cats: ['LED PCBA'] },
        { re: /컨버터|인버터|converter|inverter|led\s*드라이버/i, cats: ['CONVERTER'] },
        { re: /패널|panel|lcd|lcm/i, cats: ['PANEL'] }
    ];
    /** 질문에 든 프로젝트 — 없으면 null(열린 프로젝트를 본다). { entries, words } */
    // 🇰🇷 [2026-12-08 실측] "스텔라 지연업무 몇개" — 한글로 부른 프로젝트 이름을 못 알아봤다(영문 낱말만 봄). 사람 말 → 영문 이름(데이터)
    window.QA_PROJ_KO_ALIAS = window.QA_PROJ_KO_ALIAS || {
        '스텔라': 'STELLAR', '옵시디언': 'OBSIDIAN', '오브시디언': 'OBSIDIAN', '셔플러': 'SHUFFLER', '카스카다': 'KASCADA', '코스믹': 'COSMIC',
        '판타지': 'FANTASY', '랜드마크': 'LANDMARK', '호라이즌': 'HORIZON', '아뮤즈넷': 'AMUSNET', '지트로': 'ZITRO', '코나미': 'KONAMI',
        '인트라롯': 'INTRALOT', '아이코닉': 'ICONIC', '일루전': 'ILLUSION', '미디어텍': 'MEDIATEK', '게임스테이션': 'GAMESTATION', '아마틱': 'AMATIC',
        // [2026-12-23 실측 938] "COSMIC 듀얼" 이 코스믹 5개 중 Dual 을 못 골랐다 — 모델 이름의 한글 표기
        '듀얼': 'DUAL', '프로파일': 'PROFILE', '아이덱': 'IDECK', '업라이트': 'UPRIGHT', '슬림슬롯': 'SLIM SLOT', '스플렌디덤': 'SPLENDIDUM', '디럭스': 'DELUXE', '프라임': 'PRIME'
    };
    window._qaKoAlias = function (q) {
        var s0 = String(q || ''), A = window.QA_PROJ_KO_ALIAS || {};
        Object.keys(A).forEach(function (k) { if (s0.indexOf(k) >= 0) s0 = s0.split(k).join(' ' + A[k] + ' '); });
        return s0;
    };
    window._qaProjMentioned = async function (q) {
        q = window._qaKoAlias(q);
        var words = (String(q || '').toUpperCase().match(/[A-Z][A-Z0-9.]{3,}/g) || []).filter(function (w) { return !QA_PROJ_STOP.test(w); });
        // [2026-12-11 실측] "KONAMI KGP-4 마일스톤" — 'KGP-4' 는 4자 낱말 규칙에 안 걸려 KONAMI 프로젝트 5개가 다 나왔다. 짧은 이름-숫자(KGP-4·SL-1)도 낱말로
        (String(q || '').toUpperCase().match(/\b[A-Z]{2,5}-\d{1,3}\b/g) || []).forEach(function (w) { if (words.indexOf(w) < 0) words.push(w); });
        // 🔢 [2026-12-12 실측] "502541 BOM 에서 커넥터 몇 종류" — 제품 코드(KTK PN, 50xxxx)로는 프로젝트를 못 찾아 열린 STELLAR BOM 으로 답했다. 색인 키워드에 그 코드가 든 프로젝트가 **하나**면 그것
        var pnCodes = String(q || '').match(/\b50\d{4}\b/g) || [];
        if (!words.length && !pnCodes.length && !/\b\d{2}(?:\.\d)?\s*["”]?\s+[A-Z]{3}\b|\b[A-Z]{3}\s+\d{2}\b|\b[A-Z]\d{1,2}\b/.test(String(q || '').toUpperCase())) return null;
        if (!window._msLoadProjectIndex) return null;
        var idx = await window._msLoadProjectIndex();
        if (!idx || !idx.length) return null;
        if (pnCodes.length) {
            var pnHit = {};
            pnCodes.forEach(function (c) { var m = idx.filter(function (e) { return (e.keywords || []).concat(e.topicKeywords || []).some(function (k) { return String(k).indexOf(c) >= 0; }); }); if (m.length === 1) pnHit[m[0].drive_file_id || m[0].file_name] = m[0]; });
            var pnE = Object.keys(pnHit).map(function (k) { return pnHit[k]; });
            if (pnE.length && !words.length) return { entries: pnE, more: 0 };
        }
        var hay = function (e) { return String((e.file_name || '') + ' ' + (e.model || '') + ' ' + (e.customer || '')).toUpperCase(); };
        // 🔢 [2026-12-10 실측] 'SHUFFLER 3.0 단가' — 한 자리 인치(3.0·4.3)는 못 읽어 3.0·04.3 두 파일이 다 걸리고 열린 4.3 의 M.C 로 답했다.
        //    한 자리는 소수점이 있을 때만(1월·3건 같은 말이 숫자로 안 잡히게), 비교는 **수로**(파일 이름 03.0 = 3.0)
        var nums = String(q || '').match(/(^|[^0-9.])(\d{2}(?:\.\d)?|\d\.\d)(?![0-9])/g) || [];
        nums = nums.map(function (n) { return n.replace(/^[^0-9]/, ''); });
        // 숫자 좁히기는 **낱말마다** — 'OBSIDIAN 27 이랑 STELLAR' 에서 27 로 전체를 좁혀 STELLAR 가 빠졌다(2026-12-08 실측)
        var numOk = function (e) {
            var h = hay(e) + ' ' + String(e.inch || '');
            var hv = (h.match(/\d+(?:\.\d+)?/g) || []).map(parseFloat);
            return nums.some(function (n) { var v = parseFloat(n); return hv.some(function (x) { return x === v; }); });
        };
        var hit = {};
        words.forEach(function (w) {
            var m = idx.filter(function (e) { return hay(e).indexOf(w) >= 0; });
            if (!m.length || m.length > Math.max(2, idx.length / 2)) return;
            if (m.length > 1 && nums.length) { var mn = m.filter(numOk); if (mn.length) m = mn; }
            m.forEach(function (e) { hit[e.drive_file_id || e.file_name] = e; });
        });
        // 📺 [2026-12-14 실측] "27 UHD 대체 패널 검토 어디까지 됐어" — 'UHD' 는 3글자라 낱말 규칙에 안 걸려 열린 STELLAR 에서 찾았다(27 UHD Content Developers 파일이 있는데).
        //    숫자 바로 옆 3글자 대문자 낱말은 그 숫자와 함께 맞는 프로젝트가 **정확히 하나**일 때만 쓴다(LNW·MVD 같은 흔한 말은 여럿이라 안 걸림)
        if (!Object.keys(hit).length) {
            var short3 = String(q || '').toUpperCase().match(/\b\d{2}(?:\.\d)?\s*["”]?\s+([A-Z]{3})\b|\b([A-Z]{3})\s+\d{2}(?:\.\d)?\b/g) || [];
            short3.forEach(function (frag) {
                var w3 = (frag.match(/[A-Z]{3}/) || [])[0], n3 = (frag.match(/\d{2}(?:\.\d)?/) || [])[0];
                if (!w3 || !n3 || QA_PROJ_STOP.test(w3)) return;
                var m3 = idx.filter(function (e) { var h = hay(e) + ' ' + String(e.inch || ''); return new RegExp('\\b' + w3 + '\\b').test(h) && (h.match(/\d+(?:\.\d+)?/g) || []).some(function (x) { return parseFloat(x) === parseFloat(n3); }); });
                // 여럿이면 숫자와 낱말이 붙어 있는 이름("27\" UHD")만 — 실측: LNW_SSBT(FHD,QHD,UHD)_27.0 도 함께 걸렸다
                if (m3.length > 1) { var adj = new RegExp(n3.replace('.', '\\.') + '\\s*["”]?\\s*' + w3 + '\\b'); m3 = m3.filter(function (e) { return adj.test(hay(e)); }); }
                if (m3.length === 1) hit[m3[0].drive_file_id || m3[0].file_name] = m3[0];
            });
        }
        // 🔤 [2026-12-14 실측] "K2 MVD-C 발주서 회신 왔어?" — 'K2' 가 두 글자라 안 걸려 열린 STELLAR 자료로 답했다.
        //    영문 1자 + 숫자 1~2자 코드는 그 낱말이 이름에 따로 서 있는 프로젝트가 하나면(여럿이면 질문의 다른 영문 낱말까지 맞는 것이 하나면) 쓴다
        if (!Object.keys(hit).length) {
            var QU = String(q || '').toUpperCase(), codes = QU.match(/\b[A-Z]\d{1,2}\b/g) || [];
            var others = (QU.match(/[A-Z][A-Z0-9-]{2,}/g) || []).filter(function (w) { return !QA_PROJ_STOP.test(w); });
            codes.forEach(function (cd) {
                var rx = new RegExp('(^|[^A-Z0-9])' + cd + '([^A-Z0-9]|$)');
                var mc = idx.filter(function (e) { return rx.test(hay(e)); });
                if (mc.length > 1 && others.length) { var mo = mc.filter(function (e) { var h = hay(e); return others.every(function (w) { return h.indexOf(w) >= 0; }); }); if (mo.length) mc = mo; }
                if (mc.length === 1) hit[mc[0].drive_file_id || mc[0].file_name] = mc[0];
            });
        }
        var entries = Object.keys(hit).map(function (k) { return hit[k]; });
        // 🎯 [2026-12-10 실측] "LANDMARK MARQUEE 담당자" — LANDMARK 로 LNW_LANDMARK_31.5 까지 걸렸다. 같은 낱말로 걸린 프로젝트 중
        //    질문 낱말을 **더 많이** 가진 것이 있으면 적게 가진 쪽은 뺀다(다른 낱말로 걸린 프로젝트끼리 견주는 질문은 그대로)
        if (entries.length > 1 && words.length > 1) {
            var wOf = function (e) { var h = hay(e); return words.filter(function (w) { return h.indexOf(w) >= 0; }); };
            var ws = entries.map(wOf);
            entries = entries.filter(function (e, i) {
                return !ws.some(function (o, j) { return j !== i && o.length > ws[i].length && ws[i].every(function (w) { return o.indexOf(w) >= 0; }); });
            });
        }
        // 🔎 [2026-12-14 실측] "COSMIC UPRIGHT 27 TPR 다음 마일스톤" 이 COSMIC UPRIGHT 프로젝트 3개를 다 냈다 — 'TPR' 이 3글자라 낱말에 안 들어갔다.
        //    여럿이면 질문의 짧은 대문자 낱말(2~3자)이 이름에 따로 서 있는 것만 남긴다(남는 게 없으면 그대로)
        if (entries.length > 1) {
            var sw = (String(q || '').toUpperCase().match(/\b[A-Z]{2,3}\b/g) || []).filter(function (w) { return !QA_PROJ_STOP.test(w); });
            sw.forEach(function (w) {
                var rxw = new RegExp('(^|[^A-Z0-9])' + w + '([^A-Z0-9]|$)');
                var nar = entries.filter(function (e) { return rxw.test(hay(e)); });
                if (nar.length && nar.length < entries.length) entries = nar;
            });
            // [2026-12-14 실측] "AMUSNET 55J 다음 마일스톤" 이 55J·55C·55FLAT 셋을 다 냈다 — '숫자+글자 한 개'(55J) 는 파일 이름에 그 글자가 따로 선 것(AMUSNET_J-R1500)만
            (String(q || '').toUpperCase().match(/\b\d{2}([A-Z])\b/g) || []).forEach(function (tk) {
                var L1 = tk.slice(-1), rxl = new RegExp('(^|[^A-Z0-9])(' + tk.slice(0, 2) + ')?' + L1 + '([^A-Z0-9]|$)');
                var nar2 = entries.filter(function (e) { return rxl.test(String(e.file_name || '').toUpperCase().replace(/\.JSON$/, '')) || rxl.test(String(e.model || '').toUpperCase()); });
                if (nar2.length && nar2.length < entries.length) entries = nar2;
            });
        }
        return entries.length ? { entries: entries.slice(0, 6), more: Math.max(0, entries.length - 6), words: words } : null;
    };
    // 🌐 [2026-12-08 사용자 요청] "전체 프로젝트에서 찾아줘" — 기본은 열린 프로젝트·이름이 걸린 프로젝트·내 프로젝트뿐이었다.
    //    이 말이 있으면 색인의 진행 중 프로젝트를 **모두 읽기만** 한다(쓰기 0, AI 0회). 파일은 updated_at 이 같으면 다시 안 받는다.
    window.QA_ALL_PROJECTS = window.QA_ALL_PROJECTS || {
        re: /(전체|모든|전\s+|모두의)\s*프로젝트|프로젝트\s*(전체|전부|모두)|프로젝트\s*(전체|전부|모두)에서|모든\s*플젝|all\s+projects/i,
        teamRe: /(우리|내|our)\s*팀|팀\s*(프로젝트|전체)/i,   // 이 말도 있으면 내 팀 프로젝트만
        doneRe: /완료.{0,6}(포함|까지)|끝난\s*(것|프로젝트)?\s*(도|까지|포함)/,
        max: 90,          // (2026-12-15: 진행 중 53개인데 40 이라 13개를 못 봤다) 한 번에 읽을 최대 프로젝트 수
        parallel: 4,      // 동시에 받는 파일 수
        cacheMin: 10      // 같은 파일(updated_at 같음)을 다시 안 받는 시간(분)
    };
    window._qaIsAllProjects = function (q) { return (window.QA_ALL_PROJECTS.re || /$^/).test(String(q || '')); };
    var _allCache = {};
    var _allFly = {};   // 받는 중인 것도 기억한다 — 거의 동시에 두 번 불려 같은 파일을 두 번 받았다(2026-12-30 실측)
    function cachedFileSrc(e) { var k = String((e && (e.drive_file_id || e.file_name)) || ''); if (!k) return cachedFileSrc0(e); k += '|' + (e.updated_at || ''); if (_allFly[k]) return _allFly[k]; var p = cachedFileSrc0(e), done = function () { if (_allFly[k] === p) delete _allFly[k]; }; _allFly[k] = p; p.then(done, done); return p; }
    async function cachedFileSrc0(e) {
        var P = window.QA_ALL_PROJECTS, k = (e.drive_file_id || e.file_name) + '|' + (e.updated_at || '');
        var c = _allCache[k];
        if (c && Date.now() - c.at < (P.cacheMin || 10) * 60000) return c.src;
        var s1 = await fileSrc(e);
        if (s1) _allCache[k] = { at: Date.now(), src: s1 };
        return s1;
    }
    // 🔩 [2026-12-14 실측] "STELLAR 패널 MV315QHB 다른 프로젝트에서도 써?" — Project list 만 뒤져 0건. 프로젝트 파일마다 모델 카드 주요자재·저장 BOM 에서 그 부품(모델명·6자리 코드)을 찾는다(읽기만, AI 0회)
    window._qaPartWhereUsed = async function (args) {
        var q = String((args && args.q) || '').trim();
        var toks = (q.match(/[A-Za-z][A-Za-z0-9]{3,}[-A-Za-z0-9]*|(?<!\d)\d{6}(?!\d)/g) || []).filter(function (w) {
            return !/^(stellar|shuffler|obsidian|landmark|konami|amusnet|horizon|panel|parts|project|bom|lnw|kortek|sap)$/i.test(w);
        }).map(function (w) { return w.toLowerCase(); });
        if (!toks.length) return { count: 0, summary: '찾을 부품 이름(모델명·6자리 코드)이 질문에 없습니다 — 예: "MV315QHB 다른 프로젝트에서도 써?"' };
        var got = await allSourcesFor('전체 프로젝트 완료 포함');
        var hits = [];
        (got.srcs || []).forEach(function (src) {
            var td = src.td || (src.open ? (window.tabData || {}) : {}), where = [];
            (td.projectModels || []).forEach(function (m, mi) {
                (m.materials || []).forEach(function (mt) {
                    var t = (String(mt.description || '') + ' ' + String(mt.ktkPn || '')).toLowerCase();
                    if (toks.some(function (w) { return t.indexOf(w) >= 0; })) where.push('주요자재 ' + (m.unitId || ('모델 #' + (mi + 1))) + ' ' + (mt.category || '') + ': ' + String(mt.description || mt.ktkPn || '').slice(0, 50));
                });
            });
            var bomU = td.bomByUnit || {};
            Object.keys(bomU).forEach(function (u) {
                var seen = 0;
                ((bomU[u] || {}).rows || []).forEach(function (b) {
                    if (seen) return;
                    var t = (String(b.IDNRK || '') + ' ' + String(b.OJTXP || '')).toLowerCase();
                    if (toks.some(function (w) { return t.indexOf(w) >= 0; })) { seen = 1; where.push('BOM ' + u + ': ' + String(b.IDNRK || '') + ' ' + String(b.OJTXP || '').slice(0, 50)); }
                });
            });
            if (where.length) hits.push({ label: srcName(src), where: where });
        });
        var L = ['🔩 **"' + toks.join(', ') + '"** 을(를) 쓰는 프로젝트 — ' + hits.length + '개 / 읽은 프로젝트 ' + (got.srcs || []).length + '개 (모델 카드 주요자재·저장된 BOM, AI 0회)', ''];
        hits.forEach(function (h) { L.push('- **' + h.label + '** — ' + h.where.slice(0, 4).join(' · ') + (h.where.length > 4 ? ' 외 ' + (h.where.length - 4) : '')); });
        if (!hits.length) L.push('- 주요자재·저장 BOM 에서 찾지 못했습니다(BOM 을 안 받은 프로젝트는 주요자재만 봅니다).');
        if (got.note) L.push('', got.note);
        return { count: hits.length, summary: L.join('\n') };
    };
    // 🔍 [2026-12-14 실측] 주요자재(개요) 코드 ↔ 그 모델의 저장 BOM 코드가 다른 것 — 팀 프로젝트 전체(읽기만, AI 0회). BOM 을 안 받은 모델은 셀 수 없다고 따로 센다
    window._qaMatBomMismatch = async function () {
        var got = await allSourcesFor('전체 프로젝트'), bad = [], noBom = 0, checked = 0;
        (got.srcs || []).forEach(function (src) {
            var td = src.td || (src.open ? (window.tabData || {}) : {}), bomU = td.bomByUnit || {};
            (td.projectModels || []).forEach(function (m, mi) {
                var u = String(m.unitId || '').trim(), st = bomU[u] || (Object.keys(bomU).length === 1 ? bomU[Object.keys(bomU)[0]] : null);
                var rows = (st && st.rows) || [];
                if (!rows.length) { if ((m.materials || []).length) noBom++; return; }
                var codes = {}; rows.forEach(function (b) { var c = String(b.IDNRK || '').replace(/^0+/, ''); if (c) codes[c] = String(b.OJTXP || ''); });
                (m.materials || []).forEach(function (mt) {
                    var c = ((String(mt.ktkPn || '') + ' ' + String(mt.description || '')).match(/(?<!\d)\d{6}(?!\d)/) || [])[0];
                    if (!c) return;
                    checked++;
                    if (codes[c]) return;
                    var nm = String(mt.description || '').replace(c, '').replace(/^[\s_>-]+/, '').trim().split(/[,\s]/)[0];
                    var alt = nm ? Object.keys(codes).filter(function (k) { return codes[k].toLowerCase().indexOf(nm.toLowerCase()) >= 0; })[0] : '';
                    bad.push('- **' + srcName(src) + '** [' + (u || ('모델 #' + (mi + 1))) + '] ' + (mt.category || '') + ': 주요자재 ' + c + ' ' + String(mt.description || '').slice(0, 40)
                        + ' → BOM 에 없음' + (alt ? ' (BOM 의 같은 이름: ' + alt + ' ' + codes[alt].slice(0, 40) + ')' : ''));
                });
            });
        });
        var L = ['🔍 **주요자재 코드 ↔ 저장 BOM 불일치** — ' + bad.length + '건 (코드 ' + checked + '개 대조 · 읽은 프로젝트 ' + (got.srcs || []).length + '개, AI 0회)', ''];
        if (bad.length) L = L.concat(bad.slice(0, 30)); else L.push('- 대조한 코드는 모두 BOM 에 있습니다.');
        if (noBom) L.push('', 'ℹ️ BOM 을 받지 않은 모델 ' + noBom + '개는 대조하지 못했습니다(BOM 탭에서 SAP 조회 후 저장해야).');
        return { count: bad.length, summary: L.join('\n') };
    };
    // 앱을 막 열었을 때 목록을 한 번 못 읽으면 열린 프로젝트 하나로 답했다(할 일이 통째로 빠졌다, 2026-12-30) → 잠깐씩 쉬며 다시 읽는다
    window._qaIdxRead9 = async function (read, waits) { for (var i = 0; ; i++) { var L = []; try { L = (await read()) || []; } catch (e) { L = []; } if (L.length || i >= waits.length) return L; await new Promise(function (z) { setTimeout(z, waits[i]); }); } };
    async function allSourcesFor(q) {
        var P = window.QA_ALL_PROJECTS;
        var idx = window._msLoadProjectIndex ? await window._qaIdxRead9(window._msLoadProjectIndex, [500, 1000, 1500, 2500]) : [];
        if (!idx.length) window._qaScanNote = T('⚠️ 프로젝트 목록을 읽지 못해 열린 프로젝트만 봤습니다. 잠시 뒤 다시 물어봐 주세요.', '⚠️ Could not read the project index — open project only.');
        if (!idx.length) return { srcs: [openSrc()], note: T('⚠️ 프로젝트 목록(색인)을 읽지 못해 열린 프로젝트만 봤습니다.', '⚠️ Could not read the project index — open project only.') };
        var withDone = P.doneRe && P.doneRe.test(q);
        var myTeam = '';
        if (P.teamRe && P.teamRe.test(q)) {
            var pm0 = window.projectMeta || {};
            myTeam = String(pm0.팀 || pm0.개발팀 || '').trim();
            if (!myTeam && window.currentDriveFileId) { var me = idx.filter(function (e) { return e.drive_file_id === window.currentDriveFileId; })[0]; myTeam = me ? String(me.team || '') : ''; }
        }
        var list = idx.filter(function (e) {
            if (!withDone && (e.completed === true || String(e.completed) === 'true')) return false;
            if (myTeam && String(e.team || '') !== myTeam) return false;
            return true;
        });
        // 최근에 고친 프로젝트부터(상한에 걸려도 살아 있는 것이 먼저)
        list.sort(function (a, b) { return String(b.updated_at || '').localeCompare(String(a.updated_at || '')); });
        // 같은 파일을 가리키는 색인 항목이 둘이면 한 번만(실측: MediaTek Scaler 가 두 번 나왔다)
        var seenRel = {};
        list = list.filter(function (e) {
            var rel = (window._storageRelOfId && e.drive_file_id && window._storageRelOfId(e.drive_file_id)) || ((e.team ? e.team + '/' : '') + e.file_name);
            if (seenRel[rel]) return false; seenRel[rel] = 1; return true;
        });
        var take = list.slice(0, P.max || 40), out = new Array(take.length), fail = [];
        var next = 0;
        async function worker() {
            while (next < take.length) {
                var i = next++, e = take[i];
                if (window.currentDriveFileId && e.drive_file_id === window.currentDriveFileId) { out[i] = openSrc(); continue; }
                try { var s2 = await cachedFileSrc(e); if (s2) out[i] = s2; else fail.push(e.file_name); } catch (err) { fail.push(e.file_name); }
            }
        }
        var ws = []; for (var w = 0; w < Math.max(1, P.parallel || 4); w++) ws.push(worker());
        await Promise.all(ws);
        out = out.filter(Boolean);
        var note = T('ℹ️ 전체 프로젝트 모드 — ' + (myTeam ? myTeam + ' ' : '') + (withDone ? '완료 포함 ' : '진행 중 ') + '프로젝트 ' + list.length + '개 중 ' + out.length + '개를 읽어 찾았습니다(읽기만)',
                     'ℹ️ All-projects mode — read ' + out.length + ' of ' + list.length + ' projects (read-only)')
                 + (list.length > take.length ? T(' · 최근에 고친 ' + take.length + '개까지만', ' · first ' + take.length) : '')
                 + (fail.length ? T(' · 읽지 못함: ', ' · could not read: ') + fail.slice(0, 5).join(', ') + (fail.length > 5 ? ' 외 ' + (fail.length - 5) : '') : '');
        return { srcs: out.length ? out : [openSrc()], note: note, all: true };
    }
    window._qaAllSourcesFor = allSourcesFor;
    window._qaSourcesFor = function (q) { return sourcesFor(q); };   // js/40 도구가 다른 프로젝트 파일을 읽을 때(읽기만)
    // 🎯 [2026-12-10 사용자 요청 "질문 대상 프로젝트 선택 기능 점검"] AI 문답 위 '질문 대상' 에서 다른 프로젝트를 골라도
    //    앱 데이터를 읽는 도구(마감·점검·앱 자료 찾기·BOM·M.C·사양…)는 열린 프로젝트를 읽었다(일반 AI 답만 고른 프로젝트를 봤다 — 조용한 오답).
    //    질문에 프로젝트 이름이 없으면 고른 프로젝트 파일을 읽기만 해서 쓴다. 이름을 말하면 그 이름이 이긴다.
    async function targetSrc() {
        var tg = window._ganttQaTargetProject;
        if (!tg || !tg.drive_file_id) return null;
        if (window.currentDriveFileId && tg.drive_file_id === window.currentDriveFileId) return { srcs: [openSrc()], note: '' };
        var idx = [];
        try { idx = window._msLoadProjectIndex ? (await window._msLoadProjectIndex()) || [] : []; } catch (e) { idx = []; }
        var ent = idx.find(function (e) { return e && e.drive_file_id === tg.drive_file_id; }) || { drive_file_id: tg.drive_file_id, file_name: tg.file_name, team: '' };
        try { var s = await fileSrc(ent); if (s) return { srcs: [s], note: '' }; } catch (e) { /* 아래 */ }
        return { srcs: [openSrc()], note: T('⚠️ 질문 대상 [' + (tg.label || tg.file_name) + '] 파일을 읽지 못해 지금 열린 프로젝트로 답했습니다.', '⚠️ Could not read the selected project — answered from the open one.') };
    }
    window._qaTargetSrc = targetSrc;
    async function sourcesFor(q) {
        if (window._qaIsAllProjects(q)) return allSourcesFor(q);
        var men = await window._qaProjMentioned(q);
        if (!men) { var tgs = await targetSrc(); if (tgs) return tgs; }
        if (!men) return { srcs: [openSrc()], note: '' };
        var out = [], fail = [];
        for (var i = 0; i < men.entries.length; i++) {
            var e = men.entries[i];
            if (window.currentDriveFileId && e.drive_file_id === window.currentDriveFileId) { out.push(openSrc()); continue; }
            try { var s = await fileSrc(e); if (s) out.push(s); else fail.push(e.file_name); }
            catch (err) { fail.push(e.file_name); }
        }
        var note = (fail.length ? T('⚠️ 읽지 못한 프로젝트: ', '⚠️ Could not read: ') + fail.join(', ') : '')
                 + (men.more ? (fail.length ? '\n' : '') + T('ℹ️ 이름이 걸린 프로젝트가 ' + men.more + '개 더 있습니다 — 더 구체적으로 물어 주세요.', 'ℹ️ ' + men.more + ' more projects matched.') : '');
        return { srcs: out, note: note };
    }
    window._qaGanttSourcesFor = sourcesFor;
    // 🙋 [2026-12-07 실측] "다음 주 내가 챙겨야 할 마감 업무" — 그때 열린 프로젝트(남이 연 Obsidian)만 봤다. 사람은 여러 프로젝트를 맡는다.
    //    프로젝트 이름이 없는 '내 업무' 질문은 색인에서 내가 PM·멤버인 진행 중 프로젝트를 모두 읽는다(읽기만, 열린 것은 그대로)
    var MINE_SRC_MAX = 40;      // (2026-12-15: 10 이라 15개 프로젝트를 맡은 사람의 지연을 다 못 봤다)
    async function mineSourcesFor(q, person) {
        // [2026-12-14 실측] "내 프로젝트 전부 단계별 일정 현황" — '프로젝트 전부' 가 전체 모드로 가서 40개를 읽었다. '내 프로젝트' 면 전부 = 내 것 전부
        var myAll = !person && /내\s*(가\s*)?(맡은\s*)?(프로젝트|플젝)|나의\s*프로젝트/.test(q) && !/(전체|모든)\s*프로젝트/.test(q);
        if (window._qaIsAllProjects(q) && !myAll) return allSourcesFor(q);   // "전체 프로젝트에서 달구 업무" — 전부 읽고 사람으로 거른다
        var men = await window._qaProjMentioned(q);
        if (men || window._ganttQaTargetProject) return sourcesFor(q);   // 질문 대상을 골랐으면 그 프로젝트
        var names = person ? (function () { var o = {}; o[String(person).toLowerCase()] = 1; return o; })() : (window._dailyMyNames ? window._dailyMyNames() : {});
        if (!Object.keys(names).length) return sourcesFor(q);
        var idx = [];
        try { idx = window._msLoadProjectIndex ? (await window._msLoadProjectIndex()) || [] : []; } catch (e) { idx = []; }
        var has = function (v) {
            return String(v || '').split(/[,，/·]/).some(function (x) {
                var n = x.replace(/\s+/g, '').replace(/(책임|선임|매니저|팀장|파트장|수석|연구원|님)$/g, '').toLowerCase();
                return n && names[n];
            });
        };
        var mine = idx.filter(function (e) {
            if (e.completed === true || String(e.completed) === 'true') return false;
            return has(e.assignee) || (e.members || []).some(has);
        });
        if (!mine.length) {
            var fb = await sourcesFor(q);
            // [2026-12-08 실측] "전찬호 담당 이번 주 마감" — 색인에 그 사람 프로젝트가 없어 열린 프로젝트만 봤는데 말이 없었다
            if (person) fb.note = (fb.note ? fb.note + '\n' : '') + T('ℹ️ ' + person + ' 님이 PM·멤버로 적힌 진행 중 프로젝트를 색인에서 찾지 못해 지금 열린 프로젝트만 봤습니다 — 다른 프로젝트라면 이름을 같이 말해 주세요.', 'ℹ️ No active project lists ' + person + ' — searched the open project only.');
            return fb;
        }
        // [2026-12-09 실측] "조익현 이번 주 마감 업무" — 열린 STELLAR 의 그 사람 업무가 빠졌다(색인 순서상 앞 10개 밖).
        //    열린 프로젝트를 맨 앞에, 나머지는 최근에 고친 순서로 읽는다
        mine.sort(function (a, b) {
            var ao = window.currentDriveFileId && a.drive_file_id === window.currentDriveFileId ? 1 : 0, bo = window.currentDriveFileId && b.drive_file_id === window.currentDriveFileId ? 1 : 0;
            if (ao !== bo) return bo - ao;
            return String(b.updated_at || '').localeCompare(String(a.updated_at || ''));
        });
        var out = [], fail = [];
        for (var i = 0; i < mine.length && out.length < MINE_SRC_MAX; i++) {
            var e = mine[i];
            if (window.currentDriveFileId && e.drive_file_id === window.currentDriveFileId) { out.push(openSrc()); continue; }
            try { var s2 = await fileSrc(e); if (s2) out.push(s2); else fail.push(e.file_name); } catch (err) { fail.push(e.file_name); }
        }
        // 열린 프로젝트는 색인 멤버 칸에 그 사람이 없어도 본다(간트 담당 구분에만 적힌 사람이 많다 — 읽기 비용 0)
        if (window.currentDriveFileId && !mine.some(function (e) { return e.drive_file_id === window.currentDriveFileId; }) && Array.isArray(window.globalData) && window.globalData.length > 1) out.unshift(openSrc());
        var note = T('ℹ️ ' + (person ? person + ' 님이' : '내가') + ' PM·멤버인 진행 중 프로젝트 ' + mine.length + '개에서 찾았습니다', 'ℹ️ Searched ' + mine.length + ' active projects')
                 + (mine.length > MINE_SRC_MAX ? T(' (앞 ' + MINE_SRC_MAX + '개만)', ' (first ' + MINE_SRC_MAX + ')') : '')
                 + (fail.length ? T(' · 읽지 못함: ', ' · could not read: ') + fail.join(', ') : '');
        return { srcs: out.length ? out : [openSrc()], note: note };
    }
    window._qaMineSourcesFor = mineSourcesFor;

    /** 찾을 말이 글에 있나 — 띄어쓰기 무시('AD BD' = 'ADBD'), 3글자 이하 영문·숫자는 낱말 경계로('UL' 이 'MODULE' 에 걸렸다, 2026-12-08 실측) */
    function kwHit(hay, phrase) {
        hay = String(hay || '').toLowerCase(); phrase = String(phrase || '').toLowerCase().trim();
        if (!phrase) return true;
        if (/^[a-z0-9]{1,3}$/.test(phrase)) return new RegExp('(^|[^a-z0-9])' + phrase + '(?![a-z0-9])').test(hay);
        return hay.indexOf(phrase) >= 0 || hay.replace(/\s+/g, '').indexOf(phrase.replace(/\s+/g, '')) >= 0;
    }
    window._qaKwHit = kwHit;
    function rowName(row, ci) {
        var n = '';
        if (row._level === 0) n = row._origDev; else if (row._level === 1) n = row._origT1; else if (row._level === 2) n = row._origT2;
        else if (row._level === 3) n = row._origT3; else if (row._level === 4) n = row._origT4;
        if (!n && ci.wbs >= 0) n = row[ci.wbs];
        return String(n || '').replace(/\s*＊AI📧?\s*$/, '').trim();
    }

    window._qaRowNameOf = rowName;   // js/109 이어지는 질문(업무 자세히·표 요약)이 같은 이름 규칙을 쓴다
    /** 한 프로젝트 간트에서 고른다 — { rows:[{g,name,who,start,end,status,done}], mailSkipped, range } */
    /** 업무 한 줄의 담당 이름 — 담당 열 → 구분(→ 그 프로젝트 멤버 이름 "HW(달구)") → 직접 지정 → 빈 구분은 PM */
    function whoOf(row, ci, src) {
        var who = (ci.assignee >= 0 && row[ci.assignee]) ? row[ci.assignee] : (row._담당구분 || '');
        // 👤 [2026-12-08 실측] 역할(구분)만 있던 칸 → 그 프로젝트 멤버 이름으로("HW(달구)") — "담당자별로" 질문이 이름을 봐야 한다
        if (!(ci.assignee >= 0 && row[ci.assignee]) && row._담당구분 && window._dailyCatAssignee) {
            var nmW = window._dailyCatAssignee(row._담당구분, src.meta || {}, src.members3 || []);
            if (nmW) who = row._담당구분 + '(' + nmW + ')';
        }
        // 👔 [2026-12-08 사용자 결정] 담당 구분이 빈 업무는 PM 의 것
        if (row._담당자) who = String(row._담당자);     // 직접 지정한 담당자가 이긴다(js/59 isMine 과 같은 순서)
        if (!who && (src.meta || {}).프로젝트담당자) who = 'PM(' + String(src.meta.프로젝트담당자).trim() + ')';
        return String(who || '');
    }

    window._qaWhoOf = whoOf;
    /** "PM(도담)"·"HW(다솜,이든)"·"달구" → 사람 이름들(여러 프로젝트를 사람 단위로 합칠 때) */
    function whoNames(w) {
        w = String(w || '').trim(); if (!w) return [];
        var m = w.match(/\(([^)]*)\)\s*$/), body = m ? m[1] : w;
        // 이름이 안 풀린 역할 코드(SAL·영업 …)는 사람처럼 세지 않고 '담당 미지정' 으로 드러낸다
        return body.split(/[,，/·]/).map(function (x) { x = x.replace(/\s+/g, '').replace(/(책임|선임|매니저|팀장|파트장|수석|연구원|님)$/g, ''); return /^[A-Z]{2,5}$/.test(x) ? x + T('(담당 미지정)', '(unassigned)') : x; }).filter(Boolean);
    }
    /** 여러 프로젝트를 사람 단위로 합친 막대(전체 프로젝트 모드) — counts: {사람: {n, late, blocked, projects:{}}} */
    function personBars(title, counts) {
        var ks = Object.keys(counts).sort(function (a, b) { return counts[b].n - counts[a].n; });
        if (!ks.length || !window._qaViz) return '';
        return window._qaViz.bars({ title: title, oneColor: true, unit: T('건', ''),
            items: ks.map(function (k) { var o = counts[k]; return { label: k, value: o.n, text: o.n + T('건', '') + (o.late ? T(' · 지연 ', ' · late ') + o.late : '') + T(' · 프로젝트 ', ' · projects ') + Object.keys(o.projects).length }; }) });
    }

    // 👥 [2026-12-08 실측] "이 프로젝트 담당자별 업무 수 차트로" — 도구가 없다고 답했다. 리프 업무를 담당별 × 상태별로 센다(메일 행은 사건이라 따로 셈, AI 0회)
    window._qaTasksByOwnerTool = async function (args) {
        var q = String((args && args.q) || '');
        var got = await sourcesFor(q), L = [], viz = [];
        var KIND_KO = { todo: '할 일', blocked: '막힌 일', decision: '결정·요청', done: '한 일' };
        var pTot = {}, compact = got.all && got.srcs.length > 4;
        got.srcs.slice(0, got.all ? 40 : 3).forEach(function (src, si) {
            var gd = src.gd || [], ci = src.ci || {}, by = {}, mails = 0, total = 0;
            var today = day0(new Date()).getTime();
            var K = window.GANTT_STATUS_KIND || {};
            for (var i = 1; i < gd.length; i++) {
                var row = gd[i];
                if (!row || row._level === undefined) continue;
                var nx = gd[i + 1];
                if (nx && typeof nx._level === 'number' && typeof row._level === 'number' && nx._level > row._level) continue;
                if (window._ganttMailSkipped ? window._ganttMailSkipped(row, ci) : window._ganttRowIsMail && window._ganttRowIsMail(row, ci)) { mails++; continue; }   // 핀셋 켠 메일은 센다 — 도구마다 지연이 10·12·15 로 달랐다(2026-12-29 실측)
                var st = ci.status >= 0 ? String(row[ci.status] || '').trim() : '';
                var kind = K[window._ganttStatusKo ? window._ganttStatusKo(st) : st] || 'todo';
                var w = whoOf(row, ci, src) || T('(담당 없음)', '(none)');
                var o = by[w] = by[w] || { todo: 0, blocked: 0, decision: 0, done: 0, late: 0, n: 0 };
                o[kind] = (o[kind] || 0) + 1; o.n++; total++;
                if (window._ganttIsOverdue && window._ganttIsOverdue(row, ci, today)) o.late++;
            }
            var lateQ = /지연|늦|밀린|overdue|late/i.test(q);
            var ws = Object.keys(by).sort(function (a, b) { return lateQ ? (by[b].late - by[a].late) || (by[b].n - by[a].n) : (by[b].n - by[b].done) - (by[a].n - by[a].done) || by[b].n - by[a].n; });
            ws.forEach(function (w) { var o = by[w]; whoNames(w).forEach(function (nm) { var t = pTot[nm] = pTot[nm] || { n: 0, late: 0, blocked: 0, projects: {} }; t.n += o.n - o.done; t.late += o.late; t.blocked += o.blocked; t.projects[src.label] = 1; }); });
            if (compact) {   // 🌐 프로젝트가 많으면 한 프로젝트 한 줄
                L.push('- ' + cell(src.label) + ': ' + ws.slice(0, 6).map(function (w) { var o = by[w]; return cell(w) + ' ' + (o.n - o.done) + (o.late ? T('(지연 ', '(late ') + o.late + ')' : ''); }).join(' · ') + (ws.length > 6 ? T(' 외 ' + (ws.length - 6), ' +' + (ws.length - 6)) : ''));
                return;
            }
            L.push('👥 **' + srcName(src) + '** ' + T('담당자별 업무(리프, 메일 행은 핀셋 켠 것만) ', 'tasks by owner ') + total + T('건', '') + (src.open ? '' : T(' — 그 프로젝트 파일에서', ' — from its file')));
            ws.slice(0, 25).forEach(function (w) { var o = by[w]; L.push('- ' + cell(w) + ': ' + o.n + T('건 (할 일 ', ' (todo ') + o.todo + T(' · 막힌 일 ', ' · blocked ') + o.blocked + T(' · 결정·요청 ', ' · decision ') + o.decision + T(' · 한 일 ', ' · done ') + o.done + (o.late ? T(' · 지연 ', ' · late ') + o.late : '') + ')'); });
            if (ws.length > 25) L.push(T('- … 외 ' + (ws.length - 25) + '명', '- … more'));
            if (ws.length === 1 && /^PM\(/.test(ws[0])) L.push(T('ℹ️ 담당 구분이 적힌 업무가 없어 전부 PM 으로 셌습니다 — 업무별 담당을 보려면 간트의 구분(HW·SW·기구…)을 채워 주세요.', 'ℹ️ No owner roles set — all counted as PM.'));
            if (mails) L.push(T('ℹ️ 메일에서 들어온 행 ' + mails + '건은 사건이라 세지 않았습니다(핀셋을 켠 것은 셌습니다).', 'ℹ️ ' + mails + ' mail rows not counted.'));
            L.push('');
            if (window._qaViz && ws.length && si < 4) {
                viz.push(window._qaViz.bars({ title: src.label + T(' — 담당자별 끝나지 않은 업무', ' — open tasks by owner'), oneColor: true, unit: T('건', ''),
                    items: ws.map(function (w) { var o = by[w]; return { label: w, value: o.n - o.done, text: (o.n - o.done) + T('건', '') + (o.blocked ? T(' · 막힘 ', ' · blocked ') + o.blocked : '') + (o.late ? T(' · 지연 ', ' · late ') + o.late : '') }; }).filter(function (x) { return x.value > 0; }) }));
            }
        });
        if (compact) {
            var byLate = /지연|늦|밀린|overdue|late/i.test(q);   // "지연 가장 많은 사람" — 지연 순
            var pk = Object.keys(pTot).sort(function (a, b) { return byLate ? (pTot[b].late - pTot[a].late) || (pTot[b].n - pTot[a].n) : pTot[b].n - pTot[a].n; });
            L.unshift('👥 **' + T('전체 프로젝트 — 사람별 끝나지 않은 업무(리프, 메일 행 제외, 한 일 빼고)', 'All projects — open tasks by person') + '**',
                      pk.slice(0, 30).map(function (k) { var o = pTot[k]; return '- ' + k + ': ' + o.n + T('건', '') + (o.late ? T(' · 지연 ', ' · late ') + o.late : '') + (o.blocked ? T(' · 막힘 ', ' · blocked ') + o.blocked : '') + T(' · 프로젝트 ', ' · projects ') + Object.keys(o.projects).length; }).join('\n'),
                      '', T('프로젝트별(담당 끝나지 않은 업무):', 'By project:'));
            L.push(T('ℹ️ 담당 구분이 빈 업무는 그 프로젝트 PM 으로 셌습니다 — PM 숫자가 크게 나오는 이유입니다.', 'ℹ️ Tasks without an owner role count as the PM.'));
            if (pk.length) L.splice(2, 0, T('➡️ ' + (byLate ? '지연' : '끝나지 않은 업무') + '이 가장 많은 사람: **' + pk[0] + '** (' + (byLate ? pTot[pk[0]].late : pTot[pk[0]].n) + '건) — 위 순서가 곧 순위다', '➡️ Top: ' + pk[0]));
            if (byLate) {
                var pl = {}; Object.keys(pTot).forEach(function (k) { if (pTot[k].late) pl[k] = { n: pTot[k].late, late: 0, projects: pTot[k].projects }; });
                viz = [personBars(T('전체 프로젝트 — 사람별 지연 업무', 'All projects — overdue by person'), pl)];
            } else viz = [personBars(T('전체 프로젝트 — 사람별 끝나지 않은 업무', 'All projects — open tasks by person'), pTot)];
        }
        if (got.note) L.push(got.note);
        L.push(T('(간트에서 바로 셌다 — 담당 = 담당 칸 → 구분의 프로젝트 멤버 → 빈 구분은 PM)', '(counted from the Gantt)'));
        return { count: got.srcs.length, summary: L.join('\n'), visual: viz.filter(Boolean).map(function (h) { return { html: h }; }) };
    };

    // 📊 [2026-12-08 실측] "내 프로젝트 중 막힌 일이 가장 많은 프로젝트는?" — 열린 프로젝트 하나만 보고 답했다.
    //    여러 프로젝트를 한 표로 견준다(내 프로젝트 · 전체 · 이름 걸린 것). 숫자는 코드가 센다(AI 0회, 읽기만).
    window.QA_PROJECT_COMPARE = window.QA_PROJECT_COMPARE || {
        metrics: [
            // [2026-12-11 실측] "LNW 프로젝트 중 이번 주 마감 업무 가장 많은 프로젝트" — 마감 지표가 없어 지연으로 답했다. 기간은 질문(없으면 이번 주), 메일 행·완료는 뺌
            { id: 'due',      re: /마감|due/i,                                ko: '마감 업무' },
            // [2026-12-11 실측] "LNW 프로젝트별 이번 주 새 메일 건수" — 메일에서 들어온 업무를 메일 날짜(없으면 시작일)로 기간 안만 센다
            { id: 'mailsIn',  re: /메일|mail/i,                               ko: '메일 업무' },
            { id: 'blocked',  re: /막힌|막혀|블록|blocked/i,                 ko: '막힌 일' },
            { id: 'decision', re: /결정|요청|대기/,                           ko: '결정·요청' },
            { id: 'late',     re: /지연|늦|밀린|overdue/i,                    ko: '지연' },
            { id: 'rate',     re: /완료율|진척|진행률|진도|많이\s*끝/,         ko: '완료율(%)' },
            { id: 'todo',     re: /할\s*일|남은|미완료|열린/,                  ko: '남은 할 일' },
            { id: 'total',    re: /업무\s*(가\s*)?(많|수)|규모|가장\s*큰/,     ko: '업무 수' }
        ],
        defMetric: 'late'
    };
    window._qaProjectsCompareTool = async function (args) {
        var q = String((args && args.q) || ''), C = window.QA_PROJECT_COMPARE;
        var mine = /내\s*(가\s*)?(프로젝트|플젝|담당)|내가\s*맡은|나의\s*프로젝트/.test(q);
        // 🌐 [2026-12-11 실측] "OLED와 LCD 게이밍 디스플레이 장단점 비교" 가 'X와 Y 비교' 꼴이라 여기로 와서 "프로젝트 데이터 없음" 으로 끝났다 —
        //    프로젝트라는 말도, 프로젝트 이름도 없으면 프로젝트 비교가 아니다(AI 가 일반 지식으로 답하게 알린다)
        if (!mine && !/프로젝트|플젝|project/i.test(q) && !window._qaIsAllProjects(q)) {
            var menX = null; try { menX = await window._qaProjMentioned(q); } catch (e) { menX = null; }
            if (!menX) return { count: 0, summary: T('ℹ️ 질문에 프로젝트 이름이 없어 프로젝트 비교가 아닙니다 — 회사 밖 일반 지식 질문이면 "🔍 AI 추론" 으로 소제목 묶음을 써서 답하세요.', 'ℹ️ Not a project comparison — answer from general knowledge.') };
        }
        var got;
        if (mine && !window._qaIsAllProjects(q)) { await ensureMine(); got = await mineSourcesFor(q); }
        else got = window._qaIsAllProjects(q) || !(await window._qaProjMentioned(q)) ? await allSourcesFor(q) : await sourcesFor(q);
        // [2026-12-14 실측] "OBSIDIAN 27이랑 STELLAR 중 막힌 일 더 많은 프로젝트" — AI 가 q 를 'OBSIDIAN 27, STELLAR' 로만 넘겨 '막힌' 이 빠져 지연으로 견줬다 → 사람이 쓴 질문도 본다
        var qUser = String(((window._qaLoopQuestion || {}).q) || '');
        var met = C.metrics.find(function (m) { return m.re.test(q); }) || C.metrics.find(function (m) { return m.re.test(qUser); }) || C.metrics.find(function (m) { return m.id === C.defMetric; });
        var today = day0(new Date()).getTime(), rows = [];
        var perD = (window.QA_GANTT_DATES.periods || []).find(function (x) { return x.re.test(q); }) || (window.QA_GANTT_DATES.periods || []).find(function (x) { return x.id === 'thisWeek'; });
        var rgD = perD ? rangeOf(perD.id, new Date()) : null, rgDue = rgD ? [rgD[0].getTime(), rgD[1].getTime()] : null;
        (got.srcs || []).forEach(function (src) {
            var h = healthLeaves(src), late = 0, open = 0, tasks = 0, mails = 0, due = 0, mailsIn = 0, dueMail = 0;
            // 상태(할 일·막힌 일·결정·요청·한 일)는 '프로젝트 점검' 과 같게 리프 전부로, 지연만 메일 행을 뺀다(같은 지연 규칙)
            var done = 0, bl = 0, de = 0;
            h.leaves.forEach(function (x) {
                tasks++; if (x.mail) mails++;
                if (x.kind === 'done') done++; else open++;
                if (x.kind === 'blocked') bl++; if (x.kind === 'decision') de++;
                if (window._ganttIsOverdue && window._ganttIsOverdue(x.row, src.ci || {}, today)) late++;
                if (rgDue && !(x.mail && window._ganttMailSkipped(x.row, src.ci || {})) && x.kind !== 'done' && x.e && x.e >= rgDue[0] && x.e <= rgDue[1]) due++;
                if (rgDue && x.mail && x.kind !== 'done' && x.e && x.e >= rgDue[0] && x.e <= rgDue[1]) dueMail++;   // 마감 목록(꼬리 질문)은 메일 업무도 보여 주므로 따로 센다
                if (rgDue && x.mail && !(x.row._mailRaw && x.row._mailRaw.approval)) { var md = x.row._mailRaw && x.row._mailRaw.date ? day0(new Date(String(x.row._mailRaw.date).replace(' ', 'T'))).getTime() : x.s; if (md && md >= rgDue[0] && md <= rgDue[1]) mailsIn++; }
            });
            rows.push({ src: src, due: due, dueMail: dueMail, mailsIn: mailsIn, total: tasks, todo: open, blocked: bl, decision: de, late: late, done: done, rate: tasks ? Math.round(done * 100 / tasks) : 0, mails: mails });
        });
        // "LNW 프로젝트 중 …" — 전체 모드로 읽었어도 질문의 고객 말(LNW·AMUSNET·ZITRO…)이 일부 프로젝트에만 들면 그 프로젝트로 좁힌다
        var custW = (q.toUpperCase().match(/[A-Z][A-Z0-9]{2,}/g) || []).filter(function (w) { return !/^(MVD|TVD|TPR|ESD|PM|HW|SW|ME|AI|SAP|JIRA)$/.test(w); });
        var rowHay = function (r) { return String((r.src.label || '') + ' ' + (r.src.file || '')).toUpperCase(); };
        var custHit = custW.filter(function (w) { var n = rows.filter(function (r) { return rowHay(r).indexOf(w) >= 0; }).length; return n > 0 && n < rows.length; });
        if (custHit.length) rows = rows.filter(function (r) { return custHit.some(function (w) { return rowHay(r).indexOf(w) >= 0; }); });
        var asc = /낮은|적은|덜\s|최저|꼴찌|안\s*된/.test(q);   // "완료율이 가장 낮은" — 오름차순
        rows.sort(function (a, b) { return (asc ? ((a.total ? 0 : 1) - (b.total ? 0 : 1)) || (a[met.id] - b[met.id]) : b[met.id] - a[met.id]) || (b.late - a.late); });
        var dupL = {}; rows.forEach(function (r) { dupL[r.src.label] = (dupL[r.src.label] || 0) + 1; });
        // 이름이 같거나, 화면 이름(LNW>S32>LOWER)에 파일 이름의 낱말(STELLAR32)이 없으면 파일 이름을 같이 — 질문한 이름으로 찾을 수 있게
        var nm = function (r) {
            var lab = cell(r.src.label), f = String(r.src.file || '');
            var fw = (f.toUpperCase().match(/[A-Z][A-Z0-9]{3,}/g) || []).filter(function (w) { return !/^(LNW|MVD|TVD|TPR|BTN)$/.test(w); });
            var miss = fw.length && !fw.some(function (w) { return lab.toUpperCase().indexOf(w) >= 0; });
            return lab.slice(0, 34) + ((dupL[r.src.label] > 1 || miss) && f ? ' (' + cell(f).slice(0, 26) + ')' : '');
        };
        if (met.id === 'mailsIn') met = { id: 'mailsIn', ko: (perD ? perD.ko + ' ' : '') + T('메일 업무', 'mail tasks') + (rgDue ? ' (' + ymd(rgDue[0]) + '~' + ymd(rgDue[1]) + ')' : '') };
        var dueCol = met.id === 'due' || met.id === 'mailsIn';
        if (met.id === 'due' && perD) met = { id: 'due', ko: perD.ko + ' ' + T('마감', 'due') + ' (' + ymd(rgDue[0]) + '~' + ymd(rgDue[1]) + ')' };
        var L = ['📊 **' + T('프로젝트 ' + rows.length + '개 비교', rows.length + ' projects') + '** — ' + T('정렬: ', 'sorted by ') + met.ko + (asc ? T(' 낮은 순', ' asc') : T(' 높은(많은) 순', ' desc')),
                 '', '| ' + T('프로젝트', 'Project') + ' | ' + T('업무', 'Tasks') + ' | ' + T('할 일', 'Todo') + ' | ' + T('막힌 일', 'Blocked') + ' | ' + T('결정·요청', 'Decision') + ' | ' + T('지연', 'Late') + ' | ' + T('완료율', 'Done %') + ' |' + (dueCol ? ' ' + (met.id === 'mailsIn' ? T('메일', 'Mail') : T('마감', 'Due')) + ' |' : ''),
                 '|---|---|---|---|---|---|---|' + (dueCol ? '---|' : '')];
        rows.slice(0, 40).forEach(function (r) { L.push('| ' + nm(r) + ' | ' + r.total + ' | ' + r.todo + ' | ' + r.blocked + ' | ' + r.decision + ' | ' + r.late + ' | ' + r.rate + '% |' + (dueCol ? ' ' + r[met.id] + (met.id === 'due' && r.dueMail ? ' (+' + T('메일 ', 'mail ') + r.dueMail + ')' : '') + ' |' : '')); });
        if (rows.length) { var top = rows[0]; var jo9 = (function (w) { var c = String(w || '').trim().slice(-1).charCodeAt(0); return c >= 0xAC00 && c <= 0xD7A3 && (c - 0xAC00) % 28 ? '이' : '가'; })(met.ko); L.push('', T('➡️ ' + met.ko + jo9 + (asc ? ' 가장 낮은' : ' 가장 많은') + ' 프로젝트: **' + nm(top) + '** (' + top[met.id] + (met.id === 'rate' ? '%' : '건') + ')', '➡️ Top: ' + nm(top))); }
        if (met.id === 'mailsIn') L.push(T('ℹ️ 메일 업무 = 메일 분석이 간트에 넣은 행 중 메일 날짜가 그 기간인 것(그룹웨어 메일함 전체가 아님).', 'ℹ️ Mail tasks by mail date.'));
        else if (dueCol) L.push(T('ℹ️ 마감 = 그 기간에 완료일이 든 미완료 업무(메일에서 들어온 행 제외, 괄호 안 +메일 N = 같은 기간에 끝나는 메일 업무 — 업무 목록에는 같이 나옵니다). 업무 목록은 "<프로젝트> ' + (perD ? perD.ko : '') + ' 마감 업무" 로 물어 주세요.', 'ℹ️ Due = open tasks whose end date is in the period.'));
        L.push('', T('ℹ️ 간트 리프 업무 기준(프로젝트 점검과 같은 셈). 지연 = 마감이 지난 미완료, 메일에서 들어온 행(사건)은 지연에서 뺍니다.', 'ℹ️ Leaf tasks; mail rows excluded from late.'));
        if (got.note) L.push(got.note);
        var vz = [];
        if (window._qaViz && rows.length > 1) {
            var it = rows.filter(function (r) { return asc ? r.total > 0 : r[met.id] > 0; }).slice(0, 15).map(function (r) { return { label: nm(r), value: r[met.id] }; });
            if (it.length) vz.push({ html: window._qaViz.bars({ title: T('프로젝트별 ', 'By project — ') + met.ko + (asc ? T(' (낮은 순)', ' (lowest)') : ''), oneColor: true, unit: met.id === 'rate' ? '%' : T('건', ''), items: it }) });
        }
        return { count: rows.length, summary: L.join('\n'), visual: vz };
    };

    // 🔎 [2026-12-08 실측] "전체 프로젝트에서 VINA 관련 업무 찾아줘" — JIRA 를 검색했다(간트 업무는 안 봄).
    //    간트 업무 이름·상세내용에서 낱말을 찾는다(열린·이름 걸린·내·전체 프로젝트 — sourcesFor 규칙 그대로, AI 0회).
    window.QA_TASK_SEARCH = window.QA_TASK_SEARCH || {
        stop: /^(전체|모든|모두|프로젝트|플젝|전부|에서|관련|관련된|업무|일|작업|찾아줘|찾아|검색|검색해줘|보여줘|알려줘|있는|들어간|포함|포함된|내용|간트|이|그|중|중에|것|거|목록|리스트|줘|좀|해줘|우리|팀|진행|중인|완료|포함해서|내|나의|뭐|뭐가|있어|있나|있는지|이번|다음|지난|주|달|오늘|내일|어제|금주|차주|상황|현황|어디까지|됐어|되었어|진척|상태|상태는|뭐야|건|업무들|일들)$/,
        maxRows: 40,
        // [2026-12-11 실측] "STELLAR 이번 주 회의록 있어?" — 게시판에서 다른 프로젝트 회의록을 가져왔다. 같은 뜻 말은 하나만 맞아도 걸린다(데이터)
        syn: { '회의록': ['회의록', '회의', '미팅', 'minutes', 'meeting', 'weekly call', 'weekly meet'], '회의': ['회의록', '회의', '미팅', 'minutes', 'meeting'] }
    };
    // 사람이 프로젝트를 안 적고 우리 일 전체를 물었으면(js/142 _qaTeamQ) 열린 것만 훑지 않는다
    async function teamWide9(q) { var u = window._qaUserAsked, a = u && u.q && Date.now() - u.at < 120000 ? String(u.q) : ''; if (!a || !window._qaTeamQ || !window._qaTeamQ(a) || window._qaIsAllProjects(q) || !window._qaProjMentioned) return q; try { var m = await window._qaProjMentioned(a) || await window._qaProjMentioned(q); if (m && m.entries && m.entries.length) return q; } catch (e) { return q; } return '모든 프로젝트 ' + q; }
    window._qaTaskSearchTool = async function (args) {
        var q = String((args && args.q) || ''), P = window.QA_TASK_SEARCH;
        var words = String((args && args.keyword) || '').trim()
            ? String(args.keyword).split(/[,\s]+/)
            : q.replace(/["'“”‘’]/g, ' ').split(/\s+/).map(function (w) { return w.replace(/(에서|으로|로|과|와|이랑|랑|의|을|를|이|가|은|는|관련|관련된)$/, ''); });
        words = words.filter(function (w) { return w && w.length >= 2 && !P.stop.test(w); });
        // [2026-12-11 실측] "STELLAR ESD 관련 업무 상태" — 프로젝트 이름(STELLAR)까지 찾을 말로 써서 6건 중 2건만 걸렸다. 프로젝트를 고르는 데 쓴 말은 뺀다
        if (!String((args && args.keyword) || '').trim() && words.length > 1) {
            var menW = null; try { menW = await window._qaProjMentioned(q); } catch (e) { menW = null; }
            // 실제로 걸린 프로젝트 이름에 든 낱말만 뺀다 — 'OBSIDIAN 27 GLASS BKT' 의 GLASS 는 프로젝트 이름이 아니라 찾을 말(2026-12-11 실측)
            var hayW = ((menW && menW.entries) || []).map(function (e) { return String((e.file_name || '') + ' ' + (e.model || '') + ' ' + (e.customer || '')).toUpperCase(); }).join(' ');
            var pwW = ((menW && menW.words) || []).filter(function (w) { return hayW.indexOf(w) >= 0; });
            var w2 = words.filter(function (w) { return pwW.indexOf(String(w).toUpperCase()) < 0 && !window._qaIsAllProjects(w) && !(menW && /^\d{1,3}(\.\d)?["”]?$/.test(w)); });   // 인치 숫자(27)도 프로젝트 고르기에 쓴 말
            if (w2.length) words = w2;
        }
        if (!words.length) return { count: 0, summary: T('찾을 낱말이 없습니다 — "VINA 관련 업무" 처럼 낱말을 넣어 물어 주세요.', 'No keyword.') };
        var mine = /내\s*(가\s*)?(프로젝트|담당)|내가\s*맡은/.test(q);
        var got = mine && !window._qaIsAllProjects(q) ? (await ensureMine(), await mineSourcesFor(q)) : await sourcesFor(await teamWide9(q));
        var perT = (window.QA_GANTT_DATES.periods || []).find(function (x) { return x.re.test(q); });
        var rngD = perT ? rangeOf(perT.id, new Date()) : null, rng = rngD ? [rngD[0].getTime(), rngD[1].getTime()] : null;
        if (perT) words = words.filter(function (w) { return !perT.re.test(w); });
        var lw = words.map(function (w) { return w.toLowerCase(); }), hits = [], per = {};
        (got.srcs || []).forEach(function (src) {
            var gd = src.gd || [], ci = src.ci || {};
            for (var i = 1; i < gd.length; i++) {
                var row = gd[i]; if (!row || row._level === undefined) continue;
                var name = rowName(row, ci), body = ci.content >= 0 ? String(row[ci.content] || '') : '';
                var hay = (name + ' ' + body).toLowerCase();
                if (!lw.every(function (w) { return ((P.syn || {})[w] || [w]).some(function (x) { return kwHit(hay, x); }); })) continue;
                var st = ci.status >= 0 ? String(row[ci.status] || '').trim() : '';
                var e = row._calcPlanTs ? day0(row._calcPlanTs).getTime() : (ci.plan >= 0 ? tsOf(row[ci.plan]) : 0);
                var s = row._calcStartTs ? day0(row._calcStartTs).getTime() : (ci.start >= 0 ? tsOf(row[ci.start]) : 0);
                if (rng && !((s || e) <= rng[1] && (e || s) >= rng[0])) continue;   // 기간에 걸친 업무만
                var snip = '';
                if (body) { var k = body.toLowerCase().indexOf(lw[0]); snip = body.slice(Math.max(0, k - 30), k + 70).replace(/\s+/g, ' '); }
                hits.push({ src: src, g: i, name: name, st: st, s: s, e: e, who: whoOf(row, ci, src), snip: snip, mail: window._ganttRowIsMail ? window._ganttRowIsMail(row, ci) : false });
                per[src.label] = (per[src.label] || 0) + 1;
            }
        });
        hits.sort(function (a, b) { return (b.s || b.e) - (a.s || a.e); });
        var multi = (got.srcs || []).length > 1;
        var L = ['🔎 **"' + words.join(' ') + '"** ' + (perT ? perT.ko + ' ' : '') + T('간트 업무 검색', 'Gantt task search') + (rng ? ' (' + ymd(rng[0]) + '~' + ymd(rng[1]) + ')' : '') + ' — ' + hits.length + T('건', '') + (multi ? T(' (프로젝트 ' + got.srcs.length + '개에서)', ' (' + got.srcs.length + ' projects)') : ' · ' + cell((got.srcs[0] || {}).label))];
        // [2026-12-11 실측] "STELLAR ESD 관련 업무 상태" — AI 가 "6건 모두 할 일" 한 줄로 끝내고 목록을 안 보여 줬다. 상태별 건수를 코드가 세고 표를 옮기라고 적는다
        if (hits.length) {
            var stC = {}; hits.forEach(function (x) { var lb = (window._ganttStatusLabel ? window._ganttStatusLabel(x.st) : x.st) || '-'; stC[lb] = (stC[lb] || 0) + 1; });
            L.push(T('상태별: ', 'By status: ') + Object.keys(stC).map(function (k) { return k + ' ' + stC[k]; }).join(' · '));
            L.unshift(T('[답할 때] 아래 업무 표(#G·업무·담당·날짜·상태)를 줄이지 말고 그대로 옮겨라 — 건수만 말하고 끝내지 마라.', '[Copy the table below into the answer.]'));
        }
        if (multi && hits.length) L.push(T('프로젝트별: ', 'By project: ') + Object.keys(per).sort(function (a, b) { return per[b] - per[a]; }).map(function (k) { return cell(k).slice(0, 28) + ' ' + per[k]; }).join(' · '));
        if (!hits.length) L.push('', T('간트 업무 이름·상세내용에 그 낱말이 없습니다. JIRA 는 "JIRA 에서 ... 찾아줘", 메일은 "그룹웨어 메일 ..." 로 물어 주세요.', 'No match in Gantt tasks.'));
        else {
            var hasG = got.srcs.some(function (s) { return s.open; });
            L.push('', '| ' + (multi ? T('프로젝트', 'Project') + ' | ' : '') + (hasG ? '#G | ' : '') + T('업무', 'Task') + ' | ' + T('담당', 'Owner') + ' | ' + T('날짜', 'Date') + ' | ' + T('상태', 'Status') + ' | ' + T('내용 발췌', 'Excerpt') + ' |',
                   '|' + '---|'.repeat(5 + (multi ? 1 : 0) + (hasG ? 1 : 0)));
            hits.slice(0, P.maxRows).forEach(function (x) {
                var lab = window._ganttStatusLabel ? window._ganttStatusLabel(x.st) : x.st;
                L.push('| ' + (multi ? cell(x.src.label).slice(0, 24) + ' | ' : '') + (hasG ? (x.src.open ? '#G' + x.g : '-') + ' | ' : '') + (x.mail ? '📧 ' : '') + cell(x.name).slice(0, 60) + ' | ' + cell(x.who) + ' | '
                       + ymd(x.s) + (x.e && x.e !== x.s && !(x.mail && x.e - x.s <= 864e5) ? '~' + ymd(x.e) : '') + (x.mail ? T(' 메일', ' mail') : '') + ' | ' + cell(lab || '-') + ' | ' + cell(x.snip).slice(0, 90) + ' |');
            });
            if (hits.length > P.maxRows) L.push('', T('… 외 ' + (hits.length - P.maxRows) + '건 (최근 날짜 순으로 ' + P.maxRows + '건만)', '… ' + (hits.length - P.maxRows) + ' more'));
        }
        if (got.note) L.push('', got.note);
        return { count: hits.length, summary: L.join('\n') };
    };

    // 🕰 [2026-12-09 실측] "이 프로젝트 가장 오래 묵은 할 일" — 낱말 검색으로 가서 0건. 끝나지 않은 업무를 시작일이 오래된 순으로(AI 0회)
    //    메일 행은 사건이라 따로 센다(지연 판정과 같은 규칙) — "메일 포함" 이라고 하면 같이
    window._qaOldestTodosTool = async function (args) {
        var q = String((args && args.q) || ''), got = await sourcesFor(q), withMail = /메일\s*(도|포함|까지)/.test(q);
        var today = day0(new Date()).getTime(), all = [], mailN = 0;
        (got.srcs || []).forEach(function (src) {
            healthLeaves(src).leaves.forEach(function (x) {
                if (x.kind === 'done') return;
                if (x.mail && !withMail) { mailN++; return; }
                if (!(x.s || x.e)) return;
                x.src = src; all.push(x);
            });
        });
        all.sort(function (a, b) { return (a.s || a.e) - (b.s || b.e); });
        var multi = (got.srcs || []).length > 1, max = 20;
        var L = ['🕰 **' + (multi ? T('프로젝트 ' + got.srcs.length + '개', got.srcs.length + ' projects') : cell(srcName(got.srcs[0] || {}))) + '** ' + T('가장 오래 묵은 할 일 — 끝나지 않은 업무 ' + all.length + '건, 시작일이 오래된 순(AI 0회)', 'oldest open tasks')
                 + (mailN ? T(' · 메일 행 ' + mailN + '건은 뺌("메일 포함" 이라고 하면 같이)', '') : ''), '',
                 '| ' + (multi ? T('프로젝트', 'Project') + ' | ' : '') + '#G | ' + T('업무', 'Task') + ' | ' + T('시작', 'Start') + ' | ' + T('마감', 'Due') + ' | ' + T('묵은 날', 'Age') + ' | ' + T('상태', 'Status') + ' | ' + T('담당', 'Owner') + ' |',
                 '|' + '---|'.repeat(7 + (multi ? 1 : 0))];
        all.slice(0, max).forEach(function (x) {
            var age = Math.round((today - (x.s || x.e)) / 864e5);
            var lab = window._ganttStatusLabel ? window._ganttStatusLabel(x.st) : x.st;
            L.push('| ' + (multi ? cell(srcName(x.src)).slice(0, 24) + ' | ' : '') + (x.src.open ? '#G' + x.g : '-') + ' | ' + cell(x.name).slice(0, 50) + ' | ' + ymd(x.s) + ' | ' + ymd(x.e) + ' | ' + age + T('일', 'd') + ' | ' + cell(lab || '-') + ' | ' + cell(x.who) + ' |');
        });
        if (all.length > max) L.push('', T('… 외 ' + (all.length - max) + '건', '… ' + (all.length - max) + ' more'));
        L.push('', T('[답할 때] 묵은 날·날짜를 그대로 쓰라. 오래된 것은 이미 끝났는데 상태를 안 바꾼 것일 수 있다 — 끝난 것은 간트에서 한 일로 바꾸라고 덧붙여라.', '[note] keep numbers.'));
        if (got.note) L.push('', got.note);
        return { count: all.length, summary: L.join('\n') };
    };

    // 🤝 [2026-12-09 사용자 요청 "요청한 협력사·공급사 샘플 입고 일정 / 답신·업무 약속 기록 / 마감일 / 회신 받아야 하는 업무"]
    //    "업체가 언제까지 주기로 한 거" · "내가 고객한테 언제까지 주겠다고 한 거" 가 낱말 검색으로는 0건이었다.
    //    메일 업무의 [보낸이 → 받는이] 방향으로 가른다(AI 0회): 우리 → 외부 = 받아야 할 것(기다림) · 외부 → 우리 = 줘야 할 것(약속).
    //    기한은 글 속 "12/10까지" 를 먼저, 없으면 업무 마감일. 끝나지 않은 메일 업무만.
    window.QA_COMMITMENTS = window.QA_COMMITMENTS || {
        waitRe: /업체|협력사|공급사|벤더|vendor|회신\s*(을\s*)?(받|대기|못|안\s*온)|받아야|들어와|들어오|입고|주기로|기다리|받을/i,
        oweRe: /내가|우리가|약속|답신|주겠|보내기로|드리기로|해\s*주기로|(회신|답변|자료).{0,4}(해야|줘야|드려야|보내야)|줘야|드려야|보내야/,
        actRe: /회신|답변|답신|송부|제출|전달|공유|입고|발송|요청|견적|샘플|자료|납기|피드백|확인\s*부탁|reply|send|submit|quote|sample/i,
        roleRe: /^[A-Z]{2,5}$/,
        titleRe: /(책임|선임|매니저|팀장|파트장|수석|연구원|님|사원|대리|과장|차장|부장|프로|이사|상무|전무)$/,
        partySkip: /^(수신자|수신인|수신인\s*각위|각위|관계자|담당자|팀원|전원|모두|all|team|각\s*담당자|관련\s*부서)$/i,   // 사람·회사가 아닌 받는이
        // 질문에 이 말이 있으면 그 말이 든 업무만(여러 개면 하나라도) — "견적 안 온 거" 가 견적 말고 전부를 보여 줬다
        topicRe: /견적|샘플|시료|도면|성적서|승인원|자료|발주|PO|금형|라벨|BOM|CoC|인증|입고|납기|사양|스펙|레진|파렛트|포장|케이블|하네스|패널|보드|펌웨어|F\/?W/gi,
        staleDays: 60,        // 기한이 이만큼 지난 것은 표에서 빼고 개수만(7월 건이 맨 위를 덮었다)
        maxRows: 30
    };
    // [2026-12-28 실측] 원문은 감사 인사 한 줄인데 메일 분석이 '회신 필요' 를 만들어 넣어, 고객이 이미 답한 것을 우리가 줘야 할 것이라 했다
    //    → 새로 쓴 부분(인용·서명 앞)이 짧고 부탁하는 말이 하나도 없으면 요청이 아니다. 본문이 비면 판단하지 않는다.
    var MAIL_CUT_RE = /\n?\s*(?:From\s*:|보낸\s*사람\s*:|보낸사람|-{3,}\s*(?:Original|원본)|On .{5,60} wrote:|_{10,}|发件人|Từ\s*:\s|Đã gửi\s*:)/i, MAIL_SIGN_RE = /\b(?:Kind regards|Best regards|Regards|Sincerely|Thanks and regards)\b|\bBest\s*,/i;
    var MAIL_ASK_RE = /[?？]|\b(please|pls|kindly|could|can you|would you|need|require|request|let me know|let us know|send|provide|confirm if|advise|share|update|when|what|which|asap|must|should|want|check|review|attached|link|can we|look(?:ing)? forward to (?:receiv|hear)\w*|prefer|change|add|remove|revise|modify|make sure)\b|[까나]요|부탁|요청|바랍|바람|주세요|주시|주십|알려|회신|요망|필요|검토|확인\s*(후|해|바)|까지|请|麻烦/i;
    // [2026-12-30] split(…)[0] 은 첫 조각만 쓰면서 본문 끝까지 모두 나눴다 — 할 일을 한 번 모을 때 3천 번 넘게 불려 화면이 멈췄다. 첫 자리만 찾는다(결과는 같다)
    var MAIL_END_RE = /[-=*_]{10,}|This message is automatically generated by JIRA|Confidentiality Statement|이\s*메시지\s*및\s*첨부|상기\s*(이?메일|메시지)은|본\s*이?메일(은|이)\s*(잘못|지정|기밀|보안|수신)|The above message/i, cut1 = function (w, re) { var i = w.search(re); return i < 0 ? w : w.slice(0, i); };
    // [2026-12-31] 칸 선(│)이 나오면 서명으로 보고 끊어, 부품 표가 든 메일은 표와 그 뒤의 부탁이 통째로 빠졌다(실제 메일의 5%) → 부품 번호가 있고 전화·주소가 없는 표는 본문이다
    var tblCut9 = function (w) { var i = w.indexOf('│'); while (i >= 0) { var g = w.slice(w.lastIndexOf('\n', i) + 1, i + 160); if (!/(^|\D)[1-9]\d{5}(?!\d)/.test(g) || /\d{2,3}-\d{3,4}-\d{4}|@/.test(g.split('\n')[0])) return w.slice(0, i); var e = w.indexOf('\n', i); i = e < 0 ? -1 : w.indexOf('│', e); } return w; };
    window._qaMailOwn = function (body) { var w = cut1(tblCut9(cut1(cut1(String(body || ''), MAIL_CUT_RE), MAIL_SIGN_RE)).replace(/\s+/g, ' ').trim(), MAIL_END_RE), m = /(배상|드림|올림)(?=[\s.,]|$)/.exec(w.slice(40)); return (m ? w.slice(0, 40 + m.index) : w).trim(); };
    // 제목 줄기 — 답장마다 뒤쪽 '> 꼬리' 를 바꾸는 사람이 있어 앞쪽만 본다. 'A>B>C' 처럼 앞 토막이 짧으면 12자가 될 때까지 이어 붙인다(회사 이름 하나로 묶이지 않게)
    window._qaSubjBase = function (s) {
        var x = String(s || '').normalize('NFC').replace(/\s+/g, ' ').trim().toLowerCase(), p; do { p = x; x = x.replace(/^(\[[^\]]{1,12}\]\s*)?(re(\s*\[\d+\])?|tr\u1ea3 l\u1eddi|fw|fwd|답장|회신|전달|回复|答复|转发)\s*[:：]\s*/i, ''); } while (x !== p);
        var P9 = x.split('>').map(function (y) { return y.trim(); }).filter(function (y) { return y && !/^kortek\s*\d+/.test(y); }), o = ''; for (var i = 0; i < P9.length; i++) { o += (o ? '>' : '') + P9[i]; if (o.length >= 12) break; } return o;
    };
    // '참조 바랍니다' · '요청하신 자료 송부' · 'please find' 는 부탁이 아니라 인사말이다
    window._qaMailAskText = function (body) { return window._qaMailOwn(body).replace(/[^.!?。]*(있으시면|있으면|있을\s*경우|생기면|발생\s*시|궁금하신|문의\s*사항)[^.!?。]*/g, function (z) { return /까지/.test(z) ? z : ' '; }).replace(/if you (have|need)[^.!?]*/ig, ' ').replace(/(참조|참고)\s*(만\s*)?(하여|하시어|하셔서|하시고|해)?\s*(주시기|주세요|주십시오|요청|부탁|바랍|바람|요망|하시기|되시기)\S*(\s*(바랍|부탁|드립)\S*)?/g, ' ').replace(/(요청|문의|부탁)\s*(하신|주신|드린|드렸던|하셨던)/g, ' ').replace(/please\s+(find|see|note|be advised)/ig, ' '); };
    window._qaMailNoAsk = function (body, max) {
        var w = window._qaMailOwn(body), t9 = window._qaMailAskText(body), c9 = function (z) { var k = z.search(/감사합니다|감사드립니다|수고하(세요|십시오|십시요)/); return k > 0 && /TEL|FAX|H\.?P|E-?mail|@|Mobile/i.test(z.slice(k)) ? z.slice(0, k) : z; };   // 인사 뒤 회사 주소·전화까지 길이로 세면 두 줄 답장을 부탁으로 봤다
        w = c9(w); return w.length > 0 && w.length < (max || 160) && !MAIL_ASK_RE.test(c9(t9));
    };
    // [2026-12-28 실측] "첨부를 봐 주세요"·"메일 고리에 넣겠다"·"고맙다" 뿐인 우리 메일을 상대 회신 대기로 셌다(12건 중 5건) → 밖에 정말 부탁한 말이 있는지
    window.MAIL_REAL_ASK = window.MAIL_REAL_ASK || /[?？]|부탁|요청|바랍|주세요|주십|주시(면|기|겠)|알려|회신|요망|까지|\b(please|pls|kindly|could|can you|would you|may i|may we|let me know|let us know|need|require|request|asap|advise|when|which|how (many|much))\b|请|麻烦/i;
    window._qaMailAsks9 = function (body) {
        var w = window._qaMailOwn(body); if (!w) return true;   // 새로 쓴 글을 못 가리면 빼지 않는다
        w = w.replace(/(please|pls|kindly)?\s*(refer to|find|see|check)\s+(the\s+|our\s+|below\s+)*(attach|enclos|below)[^.!?\n]{0,160}/ig, ' ').replace(/(첨부|아래|하기)[^.!?\n]{0,40}(참조|참고|확인)\S*\s*(부탁|바랍|하시기|해\s*주)[^.!?\n]{0,20}/g, ' ').replace(/[^.!?\n]*(if you have any|feel free|문의\s*사항|궁금)[^.!?\n]*[.!?]?/ig, ' ').replace(/(요청|문의|부탁)\s*(하신|주신|하셨던)/g, ' ');
        return window.MAIL_REAL_ASK.test(w);
    };
    /** 제목에 다른 고객 이름이 있고 이 파일의 고객·제품 낱말은 하나도 없으면 true. 셋 넘는 고객이 적힌 목록 메일은 공통 건이라 뺀다 */
    window._qaForeignSubj9 = function (su, file, roots) {
        var has = function (w) { return new RegExp('(^|[^a-z])' + w + '([^a-z]|$)').test(su); }, H = roots.filter(has); if (!H.length || H.length > 1 || H.some(function (w) { return file.indexOf(w) >= 0; })) return false;
        return !(file.replace(/\.json$/, '').match(/[a-z]{3,}/g) || []).some(has);
    };
    // ⚡ [2026-12-29 실측] 온 프로젝트를 훑는 데 화면이 2~3초 멈췄다 → 프로젝트마다 화면에 차례를 넘기고, 화면용이 아닌 결과는 3분 동안 다시 쓴다
    var CM9 = null; window._qaCommitmentsTool = async function (args) {
        if (args && args._raw) { var ck9 = JSON.stringify(args) + window.currentDriveFileName + (window.globalData || []).length; if (CM9 && CM9.k === ck9 && Date.now() - CM9.at < 18e4) return CM9.p; var cp9 = commit9(args); CM9 = { k: ck9, at: Date.now(), p: cp9 }; cp9.catch(function () { CM9 = null; }); return cp9; }
        return commit9(args);
    };
    async function commit9(args) {
        var q = String((args && args.q) || ''), P = window.QA_COMMITMENTS;
        var got = await sourcesFor(q), lq9 = String((window._qaLoopQuestion || {}).q || '');
        // [2026-12-28 실측] "부탁해 놓고 잊은 게 있을까" 처럼 프로젝트 없이 물었는데 열린 프로젝트만 봤다 → 우리 일 전체를 묻는 말이면 전부 본다
        if ((got.srcs || []).length === 1 && got.srcs[0].open && lq9 && window._qaTeamQ && window._qaTeamQ(lq9)) { var mn9 = window._qaProjMentioned ? await window._qaProjMentioned(q + ' ' + lq9) : null; if (!(mn9 && mn9.entries && mn9.entries.length)) got = await sourcesFor('모든 프로젝트 ' + q); }
        var selfOrg = (window.MAIL_ROUTING_SELF_ORG || ['kortek', '코텍']).map(function (w) { return String(w).toLowerCase(); });
        var intl = function (raw) {
            var n = String(raw || '').replace(/\s*(외|등)(\s*\d+\s*명)?\s*$/, '').replace(/^(개발\d*팀|구매팀|영업팀|품질팀|생산팀|연구관리팀)\s+/, '').replace(/\s+/g, '').replace(P.titleRe, '');
            if (/^(개발\d*팀|구매팀|영업팀|품질팀|생산팀|연구관리팀|우리|당사|코텍)$/.test(n)) return true;
            if (!n) return null;
            if (P.roleRe.test(n)) return true;   // 역할 코드(SAL·ME) = 우리 팀
            var e = window._addrFindByName ? window._addrFindByName(n) : null;
            if (e && e.email) { var em = String(e.email).toLowerCase(); return selfOrg.some(function (w) { return em.indexOf(w) >= 0; }); }
            if (/^[가-힣]{2,4}$/.test(n)) return true;
            return false;
        };
        var side = function (s) {   // 여러 이름 중 하나라도 정해지면 그 쪽
            var ns = String(s || '').split(/[,，/·&]|\s및\s/).map(function (x) { return x.trim(); }).filter(Boolean), r = null;
            // 한 사람이라도 우리 쪽이면 우리 쪽('달구/개발3팀', '라온, Kim Nara') — 외부로만 된 줄만 외부
            ns.forEach(function (x) { var v = intl(x); if (v === true) r = true; else if (v === false && r === null) r = false; });
            return r;
        };
        // [2026-12-27 실측] 'Austin(장영익)'·'Jun Kim' 처럼 우리 직원의 영문 이름을 업체로 봤다 → 메일 주소가 있으면 주소로 가른다(true 사내 · false 외부 · null 모름)
        var addrSide = function (s) {
            var A = String(s || '').toLowerCase().match(/@[a-z0-9.-]+/g) || []; if (!A.length) return null;
            var own = function (d) { return selfOrg.some(function (w) { return d.indexOf(w) >= 0; }); };
            return A.every(own) ? true : A.every(function (d) { return !own(d); }) ? false : null;
        };
        // 글의 '→ Nara Kim' 을 메일 머리의 이름·주소 짝에서 찾는다 — 받는 사람에 고객 동료가 같이 있으면 주소만으로는 못 가르고, 주소록엔 영문 이름이 없다
        var namedSide = function (names, header) {
            var H = (String(header || '').match(/(?:"[^"]*"|'[^']*'|[^,<>]*)\s*<[^<>]+>/g) || []).map(function (x) { return { n: x.replace(/<[^>]*>/, '').toLowerCase(), a: (/<([^>]+)>/.exec(x) || [])[1] || '' }; }), r = null;
            String(names || '').split(/[,，/·&]|\s및\s|\s외/).forEach(function (n) {
                var T9 = n.replace(/\(.*?\)|(책임|선임|매니저|팀장|부장|과장|차장|대리|이사|대표|님)+/g, ' ').toLowerCase().split(/\s+/).filter(function (x) { return x.length > 1; }); if (!T9.length) return;
                var h = H.filter(function (x) { return T9.every(function (k) { return x.n.indexOf(k) >= 0; }); })[0]; if (!h) return; var v = addrSide(h.a);
                if (v === true) r = true; else if (v === false && r === null) r = false;
            });
            return r;
        };
        var dueIn = function (txt, baseTs) {
            var m = String(txt || '').match(/(\d{1,2})\s*[\/월.]\s*(\d{1,2})\s*일?\s*(\([^)]{1,4}\))?\s*(까지|이내|전까지|中|중|(?:도착|입고|납품|발송)\s*(?:예정|요청|요망|완료))/);
            // [2026-12-27 실측] '22일까지'·'월요일까지' 를 못 읽어 메일 받은 날을 기한이라 했다
            if (!m) {
                var b0 = day0(new Date(baseTs || Date.now())), m2 = /(?:^|[^\d월\/.])(\d{1,2})일\s*(?:\([^)]{1,4}\))?\s*까지/.exec(String(txt || '')), m3 = /([월화수목금토일])요일\s*까지/.exec(String(txt || ''));
                if (m2 && +m2[1] >= 1 && +m2[1] <= 31) { var t2 = new Date(b0.getFullYear(), b0.getMonth() + (+m2[1] < b0.getDate() ? 1 : 0), +m2[1]); return t2.getTime(); }
                if (m3) { var g3 = ('일월화수목금토'.indexOf(m3[1]) - b0.getDay() + 7) % 7; return new Date(b0.getFullYear(), b0.getMonth(), b0.getDate() + (g3 || 7)).getTime(); }
                return 0;
            }
            var b = new Date(baseTs || Date.now()), y = b.getFullYear(), mo = +m[1] - 1, d = +m[2];
            if (mo < 0 || mo > 11 || d < 1 || d > 31) return 0;
            if (mo < b.getMonth() - 6) y++; else if (mo > b.getMonth() + 6) y--;
            var t = new Date(y, mo, d).getTime();
            // 메일 날짜 근처(앞 30일~뒤 120일)만 기한으로 믿는다 — 인용된 옛 날짜('3/8까지')를 기한으로 집었다
            return (t >= b.getTime() - 30 * 864e5 && t <= b.getTime() + 120 * 864e5) ? t : 0;
        };
        var wantW = P.waitRe.test(q), wantO = P.oweRe.test(q);
        if (wantW && wantO && /(우리가|내가|우리)[^.?]{0,10}(요청|부탁)/.test(q) && !/줘야|드려야|보내야|해야/.test(q)) wantO = false;   // '우리가 요청한 것' 의 '우리가' 때문에 줘야 할 것까지 실어 정작 물은 목록이 잘렸다
        var topics = args && args._allTopics ? [] : (q.match(P.topicRe) || []).map(function (w) { return w.toLowerCase(); }).filter(function (w) { return !lq9 || lq9.toLowerCase().indexOf(w) >= 0; });   // AI 가 '회신·자료' 라고 덧붙인 말로 거르면 3건만 남아 "하나도 없다" 고 했다 — 사람이 쓴 말로만 거른다
        // 사람 이름("솔비 부장한테 요청한 거") — 주소록에 있는 낱말이면 그 사람이 상대인 업무만
        var persons = q.replace(/[?？!.,~]/g, ' ').split(/\s+/).map(function (w) { return w.replace(/(부장|과장|차장|대리|책임|선임|매니저|님|한테|에게|께|이|가|은|는|의|와|과|랑)+$/, ''); })
            .filter(function (w) { return /^[가-힣]{2,4}$/.test(w) && window._addrFindByName && window._addrFindByName(w); });
        if (!wantW && !wantO) { wantW = true; wantO = true; }
        var perT = (window.QA_GANTT_DATES.periods || []).find(function (x) { return x.re.test(q); });
        var rngD = perT ? rangeOf(perT.id, new Date()) : null;
        var K = window.GANTT_STATUS_KIND || {}, kindOf = function (st) { return K[window._ganttStatusKo ? window._ganttStatusKo(st) : st] || 'todo'; };
        var today = day0(new Date()).getTime(), out = { wait: [], owe: [] }, custSkip = 0, dupK = {}, noAsk9 = [], noAskW = [], his = [], shut9 = { wait: 0, owe: 0 };
        var ys9 = got.srcs || [], yt9 = Date.now(); for (var yi9 = 0; yi9 < ys9.length; yi9++) { if (Date.now() - yt9 > 25) { await new Promise(function (ok) { setTimeout(ok, 0); }); yt9 = Date.now(); } (function (src) {
            var gd = src.gd || [], ci = src.ci || {};
            if (!(ci.content >= 0) || !window._mailContentParse) return;
            for (var i = 1; i < gd.length; i++) {
                var row = gd[i]; if (!row || row._level === undefined) continue;
                var nx = gd[i + 1];
                if (nx && typeof nx._level === 'number' && typeof row._level === 'number' && nx._level > row._level) continue;
                var st = ci.status >= 0 ? String(row[ci.status] || '').trim() : '';
                var shut = kindOf(st) === 'done';   // 말없이 빼지 않고 건수를 적는다
                var mc = window._mailContentParse(row[ci.content]);
                if (!mc || !mc.isMail || !mc.from || !mc.to) continue;
                var name = rowName(row, ci), txt = name + ' ' + (mc.todo || '') + ' ' + (mc.core || '');
                if (!P.actRe.test(txt)) continue;
                var mrA = row._mailRaw || {}, fs = addrSide(mrA.sender), ts = addrSide(mrA.to), dir = null, inner = false;
                if (fs === null) fs = side(mc.from); if (ts === null) ts = namedSide(mc.to, mrA.to); if (ts === null) ts = side(mc.to);
                if (fs === true && ts === false) dir = 'wait';
                else if (fs === false && ts === true) dir = 'owe';
                // 사람을 짚어 '서경인이 요청한 거' 라고 물으면 사내에 요청한 것도(글에 기한이 적힌 것만) — 승인원 요청 두 건이 통째로 빠졌다
                else if (fs === true && ts === true && persons.length && /요청|부탁|시킨|맡긴/.test(q + ' ' + ((window._qaLoopQuestion || {}).q || '') + ' ' + ((window._qaUserAsked || {}).q || '')) && persons.some(function (w) { return String(mc.from).indexOf(w) >= 0; }) && !persons.some(function (w) { return String(mc.to).indexOf(w) >= 0; })) { dir = 'wait'; inner = true; }
                // [2026-12-28 실측] "8일에 내겠습니다" 처럼 우리가 하겠다고 한 메일을 상대에게 부탁한 것으로 셌다 → 원문에 부탁이 없고 우리 약속만 있으면 우리가 줘야 할 것이다
                var mine9 = false; if (dir === 'wait' && !inner) { var wo9 = window._qaMailAskText(mrA.body2000); mine9 = /\bwe(?:'ll|\s+will)\s+(?:\w+\s+)?(?:submit|send|get back|provide|share|update|reply|let you|inform|prepare|ship)|(보내|전달|송부|제출|회신|공유|안내|발송|확인해|검토해)\S{0,4}\s*(드리겠|하겠|드릴\s*예정|할\s*예정)/i.test(wo9) && !/[?？]|부탁|요청\s*(드|합|바)|바랍|주세요|주시기|주십|\b(?:please|kindly)\s+(?!understand|note|wait|bear|accept|don)|could you|can you|would you|let (?:me|us) know/i.test(wo9); if (!mine9 && /(코르텍|코텍|kortek|당사)\S{0,2}\s[^.,]{0,40}(제출|송부|회신|제공|전달)\s*(예정|하겠|할\s*예정)/i.test(String(mc.todo || '')) && /\bwe(?:'ll|\s+will)\b|하겠|드리겠|예정/i.test(wo9)) mine9 = true; if (mine9) dir = 'owe'; }
                if (!dir || (dir === 'wait' ? !wantW : !wantO)) continue;
                var party = String(dir === 'wait' || mine9 ? mc.to : mc.from).trim();
                var hay2 = (txt + ' ' + mc.from + ' ' + mc.to).toLowerCase();
                if (topics.length && !topics.some(function (w) { return kwHit(hay2, w); })) continue;
                if (persons.length && !persons.some(function (w) { return hay2.indexOf(w.toLowerCase()) >= 0; })) continue;
                if (P.partySkip.test(party.replace(/\s+/g, ' '))) continue;
                // [2026-12-14 실측] "STELLAR 이번 달 고객 요청 중 아직 답 안 한 거" — 사내·포장·파렛트 업체 기록까지 22건이 섞였다. '고객' 이면 메일 주소에 고객사 도메인이 든 것만
                if (/고객/.test(q + " " + ((window._qaLoopQuestion || {}).q || ""))) {
                    var cm = src.meta || (src.open ? window.projectMeta : null) || {};
                    var ctok = String(cm.고객사 || '').split('>')[0].trim().toLowerCase(), cds = ((window.QA_PROJECT_MAIL || {}).customerDomains || {})[ctok] || [];
                    var mr = row._mailRaw || {}, addr = (String(mr.sender || '') + ' ' + String(mr.to || '') + ' ' + String(mr.cc || '')).toLowerCase();
                    var doms = (addr.match(/@[a-z0-9.-]+/g) || []);
                    if (!ctok || !doms.some(function (d) { return d.indexOf(ctok) >= 0 || [].concat(cds).some(function (x) { return d.indexOf(String(x).toLowerCase()) >= 0; }); })) { custSkip++; continue; }
                }
                var s = row._calcStartTs ? day0(row._calcStartTs).getTime() : (ci.start >= 0 ? tsOf(row[ci.start]) : 0);
                var e = row._calcPlanTs ? day0(row._calcPlanTs).getTime() : (ci.plan >= 0 ? tsOf(row[ci.plan]) : 0);
                // [2026-12-28 실측] 간트 행 날짜가 비면 앞뒤 일정에서 계산된 값(몇 년 뒤)을 메일 보낸 날로 써서 옛 메일이 맨 위에 왔다 → 메일 날짜를 먼저, 아직 안 온 날짜는 안 쓴다
                var sd9 = mrA.date ? day0(new Date(String(mrA.date).replace(' ', 'T'))).getTime() : 0; if (sd9) s = sd9; else if (s > today) s = 0;
                var dt = dueIn((mc.todo || '') + ' ' + (mc.core || '') + ' ' + name, s || e), fromText;
                if (mine9) { var en9 = /\b(?:by|on|until|before)\s+(?:\w+day,?\s+)?(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+(\d{1,2})/i.exec(wo9); if (en9 && s) { var bs9 = new Date(s), mn8 = 'janfebmaraprmayjunjulaugsepoctnovdec'.indexOf(en9[1].toLowerCase()) / 3, ed9 = +new Date(bs9.getFullYear() + (mn8 < bs9.getMonth() - 6 ? 1 : 0), mn8, +en9[2]); if (ed9 >= s && ed9 < s + 120 * 864e5) dt = ed9; } }   // 우리가 영어로 "on Dec 24" 라고 약속한 날도 기한이다
                fromText = !!dt;
                if (!dt) dt = e || s;
                // [2026-12-27 실측] 메일 업무 완료일의 90% 는 메일 받은 날(+1일)을 넣은 값이라 기한이 아니다 — 글에 기한이 없고 그 값이면 '기한 안 적힘'
                var noDue = !fromText && (!e || !s || e - s <= 864e5);
                if (inner && !fromText) continue;
                if (rngD && !(dt >= rngD[0].getTime() && dt <= rngD[1].getTime())) continue;
                // 같은 메일이 여러 프로젝트에 들어 있으면 한 건(AMUSNET 셋에 29건으로 셌다)
                var dk = dir + '|' + String(mrA.date || '') + '|' + String(mrA.subject || '') + '|' + name.replace(/\s+/g, ''), od = mrA.date ? dupK[dk] : null;
                if (od) { if (od.src !== src) od.more = (od.more || 0) + 1; if (src.open && !od.src.open) { od.src = src; od.g = i; } continue; }
                if (shut) { shut9[dir]++; dupK[dk] = { src: src, g: i }; continue; }
                if (dir === 'owe' && !mine9 && (window._qaMailNoAsk(mrA.body2000) || /(별도의?\s*)?(추가\s*)?(조치|요청)\s*(사항)?[^.]{0,16}(없음|없으며|없습니다)|단순\s*(인사|감사)/.test(String(mc.todo || '')))) { noAsk9.push((src.open ? '#G' + i + ' ' : '') + cell(name).slice(0, 40) + ' (' + party.slice(0, 24) + (window._qaMailOwn(mrA.body2000) ? ' — 원문 "' + cell(window._qaMailOwn(mrA.body2000)).slice(0, 50) + '"' : '') + ')'); dupK[dk] = { src: src, g: i }; continue; }
                if (dir === 'wait' && !inner && !mine9 && !window._qaMailAsks9(mrA.body2000)) { noAskW.push((src.open ? '#G' + i + ' ' : '') + cell(name).slice(0, 40) + ' (' + party.slice(0, 24) + ')'); dupK[dk] = { src: src, g: i }; continue; }
                // [2026-12-28 실측] 상대가 스스로 하겠다고 한 일("○○는 9일까지 만들어 보내야 함")·"문의가 있으면 연락" 을 우리가 줘야 할 것으로 셌다
                if (!inner && !mine9 && !topics.length) {
                    var td9 = String(mc.todo || '').trim(), fn9 = String(mc.from || '').replace(/\(.*?\)|(책임|선임|매니저|팀장|부장|과장|차장|대리|이사|대표|님)/g, ' ').split(/[,·&]/)[0].replace(/\s+/g, ' ').trim();
                    var his9 = fn9.length > 2 && td9.indexOf(fn9) === 0 && /^\s*[^\s가-힣]*\s*(은|는|이|가)\s/.test(td9.slice(fn9.length)) && !/요청/.test(td9), if9 = /(있을|필요할|발생\s*(할|한)?|생길|생기는)\s*(경우|시|때)[^.]{0,40}(연락|문의|회신)/.test(td9);
                    if (his9 || if9) { if (dir === 'owe') his.push(cell(name).slice(0, 40) + ' (' + party.slice(0, 24) + ')'); dupK[dk] = { src: src, g: i }; continue; }
                }
                out[dir].push(dupK[dk] = { inner: inner, mine: mine9, src: src, g: i, name: name, party: party, due: noDue ? 0 : dt, sent: s || (e <= today ? e : 0), fromText: fromText,
                                who: whoOf(row, ci, src), todo: String(mc.todo || mc.core || '').replace(/\s+/g, ' '), late: !noDue && dt && dt < today });
            }
        })(ys9[yi9]); }
        // 📨 [2026-12-27 실측] 이미 온 것(샘플 3개 발송 완료)도 '못 받은 것' 이라 했다 → 요청 뒤 같은 스레드·같은 품번으로 온 상대 회사 메일(또는 도착·발송·완료 소식)을 붙인다
        var FREE = /naver|daum|hanmail|nate|gmail|korea\.com|outlook|hotmail|163\.com|qq\.com/, MB = new Map(), nz = function (t) { return String(t || '').normalize('NFC').replace(/^((tr\u1ea3 l\u1eddi|re|fw|fwd|回复|답장|전달)\s*[:：]\s*)+/ig, '').replace(/\s+/g, '').toLowerCase(); }, adr = function (t) { return (String(t || '').match(/[\w.+-]+@[\w.-]+/g) || []).map(function (x) { return x.toLowerCase(); }); }, tm = function (t) { return Date.parse(String(t || '').replace(' ', 'T')) || 0; };
        var mailsIn = function (src) { if (!MB.has(src)) MB.set(src, (src.gd || []).map(function (r, i) { var m = r && r._mailRaw; if (!m || m.approval) return null; var pc = window._mailContentParse(r[src.ci.content]) || {}; return { src: src, i: i, t: tm(m.date), su: nz(m.subject), se: adr(m.sender)[0] || '', sn: pc.from || '', rf: [].concat(m.refs || []), k: m.key, bs: window._qaSubjBase(m.subject), to: adr(m.to), c: String(r[src.ci.content] || ''), core: String(pc.core || '') }; }).filter(Boolean)); return MB.get(src); }, all9 = null;
        var pool9 = function (src, key) { if ((got.srcs || []).length < 2) return mailsIn(src); return all9 = all9 || [].concat.apply([], got.srcs.map(mailsIn)); };   // 우리가 보낸 답은 다른 프로젝트에 들어 있기도 하다
        // [2026-12-28 실측] 부탁한 도면을 받았는데 그 메일이 다른 프로젝트에 배치돼 있어 "회신 없음" 이라 했다 → 프로젝트 하나를 볼 때도 다른 프로젝트에 든 같은 제목의 메일은 답으로 본다
        var ext9 = []; if ((got.srcs || []).length === 1 && out.wait.length && window._qaSourcesFor) { try {
            var want9 = {}; out.wait.forEach(function (x) { var m = (x.src.gd[x.g] || {})._mailRaw; if (m && m.subject) want9[nz(m.subject)] = 1; }); delete want9[''];
            ((await window._qaSourcesFor('모든 프로젝트 업무')) || {}).srcs.forEach(function (z) { if (z.open) return; (z.gd || []).forEach(function (r, i) { var m = r && r._mailRaw; if (!m || m.approval || !m.subject || !want9[nz(m.subject)]) return; var pc = window._mailContentParse(r[z.ci.content]) || {}; ext9.push({ src: z, i: i, t: tm(m.date), su: nz(m.subject), se: adr(m.sender)[0] || '', sn: pc.from || '', rf: [].concat(m.refs || []), k: m.key, bs: '', to: adr(m.to), c: String(r[z.ci.content] || ''), core: String(pc.core || '') }); }); });
        } catch (eX) { ext9 = []; } }
        ['wait', 'owe'].forEach(function (key) { out[key].forEach(function (x) {
            var row = x.src.gd[x.g], m = row && row._mailRaw; if (!m || !m.date) return; var t = tm(m.date), su = nz(m.subject), me = adr(m.sender)[0] || '', who = key === 'wait' ? adr(m.to) : null, txt0 = String(row[x.src.ci.content] || '').replace(/\[출처\][\s\S]*/, ''), cs = txt0.match(/(?:^|[^\d])(1\d{5})(?!\d)/g) || []; cs = cs.map(function (c) { return c.replace(/\D/g, ''); });
            var bs0 = window._qaSubjBase(m.subject), L9 = pool9(x.src, key).concat(key === 'wait' ? ext9 : []).filter(function (o) {
                if (o.t <= t) return false; if (o.se === me) return key === 'owe' && !!me && ((o.su && o.su === su) || (bs0 && o.bs === bs0));   // 물은 사람이 같은 메일 줄기에서 뒤에 다시 썼으면 앞 물음은 그 메일로 넘어갔다(도면 확정·서류 도착을 기한 지난 것이라 했다)
                // [2026-12-28 실측] 답장할 때마다 제목 뒤의 번호를 바꿔("○○ > 6" → "○○ > 7") 이미 답한 것을 답 안 했다고 했다 → 물은 사람에게 우리가 뒤에 보낸, 제목 앞말이 같은 메일도 답으로 본다
                var ld = function (z) { z = String(z || '').split(/[>(\[\/]/)[0]; return z.length >= 3 ? z : ''; }, lead9 = key === 'owe' && me && o.t - t < 45 * 864e5 && o.to.indexOf(me) >= 0 && ld(su) && ld(su) === ld(o.su);
                var same = lead9 || (o.su && o.su === su) || (m.key && o.rf.indexOf(m.key) >= 0) || (bs0 && o.bs === bs0 && me && (key === 'wait' || o.to.indexOf(me) >= 0)), code = cs.some(function (c) { return o.c.indexOf(c) >= 0; }); if (!same && !code) return false;
                if (key === 'owe') return same && addrSide(o.se) === true;
                var party = who.some(function (a) { return a === o.se || (!FREE.test(a) && addrSide(a) !== true && a.split('@')[1] === o.se.split('@')[1]); });
                return party || (/(도착|입고|수령)\S*\s*(완료|했|하였|함|됨|되었|예정|할\s*예정)/.test(o.core) && !/요청|요망|부탁/.test(o.core));
            }).sort(function (a, b) { return b.t - a.t; });
            if (L9.length) x.news = ymd(L9[0].t) + ' ' + L9[0].sn + (x.src.open && L9[0].src === x.src ? ' #G' + L9[0].i : '') + ': ' + L9[0].core.replace(/\s+/g, ' ').trim().slice(0, 90);
        }); });
        // [2026-12-28 실측] 부탁한 물건을 받아 놓고 사내 메일에만 "샘플 확인했습니다" 라고 적은 것을 아직 안 왔다고 했다 → 부탁한 사람이 뒤에 쓴 글에 같은 물건 이름과 받았다는 말이 있으면 소식으로 본다
        var GEN9 = /^(샘플|시료|자재|제작|입고|요청|확인|일정|회신|검토|제출|공유|업데이트|문의|견적|sample|proto|the|for)$/i;
        out.wait.forEach(function (x) {
            if (x.news) return; var m = x.src.gd[x.g]._mailRaw; if (!m || !m.date) return; var t = tm(m.date), me = adr(m.sender)[0] || '', T9 = x.name.split(/[^0-9A-Za-z가-힣]+/).filter(function (w) { return w.length >= 3 && !GEN9.test(w); }).map(function (w) { return w.toLowerCase(); }); if (!T9.length) return;
            var hit = mailsIn(x.src).filter(function (o) { if (!(o.t > t && o.t < t + 45 * 864e5) || o.se !== me) return false; var b = window._qaMailOwn(x.src.gd[o.i]._mailRaw.body2000).slice(0, 300); return /(샘플|시료|자재|부품|제품|물건)\S{0,2}\s*(은|는|을|를|이|가)?\s*(잘\s*)?(확인|수령|입고|도착)\s*(했|하였|완료|되었|됐)|잘\s*받았/.test(b) && T9.some(function (w) { return (o.su + ' ' + b.toLowerCase()).indexOf(w) >= 0; }); }).sort(function (a, b) { return a.t - b.t; })[0];
            // 부탁받은 회사가 다른 제목으로 답하기도 한다 — 같은 회사가 뒤에 보낸, 낱말이 둘 넘게 겹치는 메일은 '비슷한 메일' 로 알린다(회신 없음이라 단정하지 않게)
            if (!hit) {
                var ml8 = mailsIn(x.src), df8 = function (w) { return ml8.filter(function (o) { return (o.su + ' ' + o.core).toLowerCase().indexOf(w) >= 0; }).length <= Math.max(3, ml8.length * 0.03); }, dm9 = adr(m.to).filter(function (a) { return !FREE.test(a) && addrSide(a) !== true; }).map(function (a) { return a.split('@')[1]; }), W9 = (x.name + ' ' + m.subject).split(/[^0-9A-Za-z가-힣]+/).map(function (w) { return w.toLowerCase(); }).filter(function (w, i, a) { return w.length >= 2 && !GEN9.test(w) && !/^\d{1,3}$|^(re|fw|fwd|및|건|요청건)$/.test(w) && a.indexOf(w) === i; });
                var nr = !dm9.length ? null : mailsIn(x.src).filter(function (o) { return o.t > t && o.t < t + 45 * 864e5 && dm9.indexOf(o.se.split('@')[1]) >= 0 && W9.filter(function (w) { return (o.su + ' ' + o.core).toLowerCase().indexOf(w) >= 0 && df8(w); }).length >= 2; }).sort(function (a, b) { return b.t - a.t; })[0];
                if (nr) x.news = ymd(nr.t) + ' ' + nr.sn + (x.src.open ? ' #G' + nr.i : '') + ': 비슷한 메일이 왔음(답인지 확인) — ' + nr.core.replace(/\s+/g, ' ').trim().slice(0, 80);
            }
            if (hit) x.news = ymd(hit.t) + ' ' + hit.sn + (x.src.open ? ' #G' + hit.i : '') + ': 받아서 확인했다고 적음 — ' + hit.core.replace(/\s+/g, ' ').trim().slice(0, 80);
        });
        // [2026-12-28 실측] 다른 고객의 발주가 인계 자료의 '받아야 할 것' 1번에 들어갔다 → 제목에 다른 고객 이름만 있고 이 프로젝트 이름이 없으면 뺀다
        var oth9 = 0; try { var IX9 = (await window._msLoadProjectIndex()) || [], RT9 = {}; (IX9.projects || IX9).forEach(function (e) { var c = String(e.customer || '').split('>')[0].trim().toLowerCase(); if (/^[a-z]{4,}$/.test(c) && selfOrg.indexOf(c) < 0) RT9[c] = 1; });
            ['wait', 'owe'].forEach(function (key) { out[key] = out[key].filter(function (x) { var m = (x.src.gd[x.g] || {})._mailRaw, su = String((m && m.subject) || '').toLowerCase(), f = String(x.src.file || '').toLowerCase(), bad = window._qaForeignSubj9(su, f, Object.keys(RT9)); if (bad) oth9++; return !bad; }); }); } catch (eO) { /* 색인을 못 읽으면 그대로 */ }
        // 인증 자료를 부탁한 뒤 최종 성적서가 왔으면 그것이 소식이다(제목이 달라 '답 없음' 이라 했다)
        out.wait.forEach(function (x) { if (x.news || !x.sent) return; var ln9 = x.src._ln9 = x.src._ln9 || window._qaLateNews9(x.src.gd, x.src.ci || {}), m = /소식 (\d+\/\d+): ([\s\S]*?) \(받았는데/.exec(ln9(x.name, x.sent + 31 * 864e5)); if (m) x.news = m[1] + ' 인증 자료가 왔음(이 부탁의 답인지 확인) — ' + m[2].slice(0, 90); });
        // 📬 간트에 없는 뒤 소식 — 편지함에서 같은 제목으로 뒤에, 부탁한 사람이 아닌 분이 쓴 글. 답인지는 단정하지 않는다
        var bxN9 = 0; if (window._qaBoxLater9 && (out.wait.length || out.owe.length)) { try {
            var bx9 = await Promise.race([window._qaBoxLater9(today - 27 * 864e5), new Promise(function (z) { setTimeout(function () { z(null); }, 8000); })]) || [], nm9 = function (f) { return String(f || '').replace(/[<(].*$/, '').replace(/["']/g, '').replace(/@.*$/, '').trim().toLowerCase(); }, BK = bx9.filter(function (y) { return !/DOCTYPE/.test(y.c) && !/noreply|jira/i.test(y.f); }).map(function (y) { return { y: y, b: window._qaSubjBase(y.sj), n: nm9(y.f) }; });
            bxN9 = bx9.length;
            ['wait', 'owe'].forEach(function (key) { out[key].forEach(function (x) { if (x.news) return; var m = (x.src.gd[x.g] || {})._mailRaw; if (!m || !m.date) return; var t = tm(m.date), b = window._qaSubjBase(m.subject), who = nm9(m.sender); if (b.length < 8) return; var h = BK.filter(function (o) { return o.y.t > t + 6e4 && o.b.length >= 8 && (o.b === b || o.b.length >= 14 && b.length >= 14 && (o.b.indexOf(b) === 0 || b.indexOf(o.b) === 0)) && o.n !== who && adr(m.sender)[0] !== o.n; }).sort(function (a, c) { return c.y.t - a.y.t; })[0]; if (h) x.box9 = ' ▶ 편지함에 뒤에 온 글 ' + ymd(h.y.t) + ' ' + String(h.y.w).slice(0, 24) + ': ' + String(h.y.c).replace(/\s+/g, ' ').slice(0, 130); }); });
        } catch (eB) { /* 편지함 없이 */ } }
        if (args && args._raw) return { out: out, name: srcName };
        var multi = (got.srcs || []).length > 1, hasG = (got.srcs || []).some(function (x) { return x.open; });
        var L = ['🤝 **' + T('약속·회신 기록', 'Commitments') + '** ' + (topics.length || persons.length ? '"' + topics.concat(persons).join(', ') + '" ' : '') + (perT ? perT.ko + ' ' : '') + '— ' + (multi ? T('프로젝트 ' + got.srcs.length + '개', got.srcs.length + ' projects') : cell(srcName(got.srcs[0] || {})))
                 + T(' · 끝나지 않은 메일 업무를 [보낸이 → 받는이] 방향으로 가름(AI 0회)', ' · open mail tasks by direction')];
        if (custSkip) L.push(T('ℹ️ "고객" 이라 고객사 도메인이 메일 주소에 든 것만 셌습니다 — 사내·협력사 메일 ' + custSkip + '건 뺌', 'ℹ️ customer-domain mails only — ' + custSkip + ' others skipped'));
        var sec = function (key, title, nw) {
            // 다가오는 것(기한 가까운 순) → 지난 것(최근 순) — 오래 묵은 것은 표에서 빼고 개수만
            var staleTs = today - P.staleDays * 864e5, all = nw == null ? out[key] : out[key].filter(function (x) { return !!x.news === nw; });
            var stale = rngD ? [] : all.filter(function (x) { return (x.due || x.sent) && (x.due || x.sent) < staleTs; });
            var a = all.filter(function (x) { return stale.indexOf(x) < 0; });
            var rk9 = function (x) { return (x.news ? 3 : 0) + (!x.due ? 2 : x.late ? 1 : 0); };
            a.sort(function (x, y) { return rk9(x) - rk9(y) || (!x.due ? (y.sent || 0) - (x.sent || 0) : 0) || (x.late ? (y.due || 0) - (x.due || 0) : (x.due || 9e15) - (y.due || 9e15)); });
            var lateN = a.filter(function (x) { return x.late && !x.news; }).length, newsN = a.filter(function (x) { return x.news; }).length;
            if (multi) { var nn9 = a.filter(function (x) { return x.news; }).length; if (!nn9) return; L.push('', '■ 참고 — ' + title + ' 가운데 뒤에 소식이 온 것 ' + nn9 + '건' + (nn9 > 12 ? '(최근 12건만)' : '')); }
            else L.push('', '■ ' + title + ' — ' + a.length + T('건', '') + (stale.length ? T(' (+오래된 ' + stale.length + ')', ' (+' + stale.length + ' stale)') : '') + (newsN ? T(' (그중 뒤에 소식이 온 것 ' + newsN + ', 소식 없는 것 ' + (a.length - newsN) + ')', ' (' + newsN + ' with later mail)') : '') + (lateN ? T(' (소식 없이 기한 지남 ' + lateN + ')', ' (' + lateN + ' overdue)') : ''));
            if (!a.length) { L.push(T('(없음)', '(none)')); return; }
            L.push('| ' + (multi ? T('프로젝트', 'Project') + ' | ' : '') + (hasG ? '#G | ' : '') + T('업무', 'Task') + ' | ' + (key === 'wait' ? T('받을 곳', 'From') : T('요청한 곳', 'Asked by')) + ' | ' + T('기한', 'Due') + ' | ' + T('담당', 'Owner') + ' | ' + T('할 일', 'To do') + ' | ' + T('그 뒤 소식', 'Later mail') + ' |',
                   '|' + '---|'.repeat(6 + (multi ? 1 : 0) + (hasG ? 1 : 0)));
            if (multi) { var nw9 = a.filter(function (x) { return x.news; }); a = nw9; if (!a.length) return; }
            a.slice(0, multi ? 12 : P.maxRows).forEach(function (x) {
                L.push('| ' + (multi ? cell(srcName(x.src)).slice(0, 24) + (x.more ? T(' 외 ' + x.more + '개', ' +' + x.more) : '') + ' | ' : '') + (hasG ? (x.src.open ? '#G' + x.g : '-') + ' | ' : '') + cell(x.name).slice(0, 50) + ' | ' + cell(x.party).slice(0, 30) + (x.inner ? T(' (사내)', ' (internal)') : '') + ' | '
                       + (x.late ? '⏰ ' : '') + (x.due ? ymd(x.due) : T('안 적힘(보낸 날 ', 'not stated (sent ') + ymd(x.sent) + ')') + (x.fromText ? T(' (메일에 적힌 기한)', ' (stated)') : '') + ' | ' + cell(x.who) + ' | ' + cell(x.todo).slice(0, 80) + ' | ' + (x.news ? cell(x.news) : T('없음', 'none')) + ' |');
            });
            if (!multi && a.length > P.maxRows) L.push(T('… 외 ' + (a.length - (multi ? 12 : P.maxRows)) + '건', '… more'));
            if (!multi && stale.length) L.push(T('ℹ️ 기한이 ' + P.staleDays + '일 넘게 지난 ' + stale.length + '건은 표에서 뺐습니다(이미 끝났는데 상태를 안 바꾼 것일 수 있음 — 간트에서 한 일로 바꾸면 사라집니다).', 'ℹ️ ' + stale.length + ' stale items omitted.'));
        };
        // [2026-12-28 실측] 표가 길어 잘리면 AI 가 뒤 소식이 있는 줄을 "답 안 한 것" 으로 꼽았다 → 소식 없는 것만 맨 앞에 짧게 싣고, 표에서는 소식 있는 줄을 줄인다
        // 할 일 요약은 제목을 보고 지어낸 것이 섞인다(이미 받은 번호를 "확인 필요" 라 함) → 원문에서 새로 쓴 글이 있으면 그것을 보여 준다
        var say9 = function (x) { var m = (x.src.gd[x.g] || {})._mailRaw, w = m ? window._qaMailOwn(m.body2000).replace(/^(안녕하\S+|수신\s*:\s*\S+|dear\s+\S+(\s+\S+)?|hi,?\s+[\w ]{1,24}?,)\s*/i, '') : ''; return w.length > 25 ? '원문 "' + cell(w).slice(0, 190) + '"' : cell(x.todo).slice(0, 110); };
        var stale9 = today - P.staleDays * 864e5, short9 = function (key, title) {
            var a = out[key].filter(function (x) { return !x.news && (rngD || !((x.sent || (x.due < today ? x.due : 0) || 0) < stale9 && !(x.due >= today))); }).sort(function (x, y) { var lx = x.late && x.fromText ? 1 : 0, ly = y.late && y.fromText ? 1 : 0; return ly - lx || (y.sent || 0) - (x.sent || 0); }), sn9 = {};   // 기한 지난 것이 먼저 — 날짜순이면 15건 뒤로 밀려 8건 중 1건만 말했다
            // 같은 분이 같은 상대에게 다시 부탁했으면 가장 늦은 것 한 줄로 — 같은 제목이면 앞 부탁은 바뀐 것이고, 제목이 다르면 앞 부탁도 있었다고 적는다
            if (key === 'wait') { var gp9 = {}, mk9 = function (x) { var m = (x.src.gd[x.g] || {})._mailRaw || {}; return { f: adr(m.sender)[0] || String(m.sender || ''), sn: String(m.sender || '').replace(/<.*$/, '').replace(/["']/g, '').trim(), b: window._qaSubjBase(m.subject || '') }; };
                a.slice().sort(function (x, y) { return (y.sent || 0) - (x.sent || 0); }).forEach(function (x) { var z = mk9(x), k = z.f + '|' + String(x.party).replace(/\s+/g, ''); x.ask9 = z.sn; x.drop9 = 0; x.prev9 = ''; if (!z.f || !x.party) return; var h = gp9[k]; if (!h) { gp9[k] = { x: x, b: z.b }; return; } x.drop9 = 1; if (h.b !== z.b && h.x.prev9.length < 120) h.x.prev9 += (h.x.prev9 ? ', ' : '') + (x.sent ? ymd(x.sent) + ' ' : '') + cell(x.name).slice(0, 34); }); a = a.filter(function (x) { return !x.drop9; }); }
            a = a.filter(function (x) { var k = x.name.replace(/\s+/g, '') + '|' + x.party; if (sn9[k]) return false; return sn9[k] = 1; });
            L.push('', '▶ ' + title + ' — 그 뒤 소식이 없는 것 ' + a.length + '건(그중 기한 지난 것 ' + a.filter(function (x) { return x.late && x.fromText; }).length + '건)' + (a.length ? '' : ' (모두 뒤에 메일이 있다)') + (a.length > 15 ? ' 〔답의 첫 줄에 이대로 적어라: "모두 ' + a.length + '건, 기한 지난 것 ' + a.filter(function (x) { return x.late && x.fromText; }).length + '건. 아래는 15건이고 ' + (a.length - 15) + '건은 줄였습니다"〕' : ''));
            a.slice(0, 15).forEach(function (x) { L.push('- ' + (x.src.open ? '#G' + x.g + ' ' : '') + '[' + cell(srcName(x.src)).slice(0, 40) + '] ' + cell(x.name).slice(0, 50) + ' · ' + cell(x.party).slice(0, 30) + (x.mine ? '에게 우리가 하겠다고 한 일' : '') + ' · ' + (x.sent ? ymd(x.sent) + ' 메일' : '보낸 날 모름') + (x.due && x.fromText ? ' · 기한 ' + ymd(x.due) + (x.late ? '(지남)' : '') : '') + ' · 담당 ' + cell(x.who) + ' · ' + say9(x) + (x.box9 ? cell(x.box9) : '') + (x.prev9 ? ' · 같은 상대에게 앞서 부탁한 것: ' + x.prev9 : '') + (x.ask9 ? ' · 부탁한 분(여쭤볼 분) ' + cell(x.ask9).slice(0, 20) : '')); });
            if (a.length > 15) L.push('- (보낸 날이 더 이른 ' + (a.length - 15) + '건은 줄였다)');
        };
        if (multi) { if (wantO) short9('owe', '우리가 답해야 하는데'); if (wantW) short9('wait', '상대에게 부탁했는데'); var lm9 = 0; (got.srcs || []).forEach(function (z) { mailsIn(z).forEach(function (o) { if (o.t > lm9 && o.t < today + 864e5) lm9 = o.t; }); }); if (lm9 && today - lm9 > 864e5) L.push(bxN9 ? '(간트의 메일은 ' + ymd(lm9) + ' 까지지만, 내 편지함의 뒤 메일도 제목으로 맞춰 봤다. 동료만 받은 답과 전화는 모른다고 한 줄 적어라. "앱 메일은 며칠까지" 라고 적지 마라)' : '(앱에 있는 메일은 ' + ymd(lm9) + ' 것까지다 — 그 뒤에 답했을 수 있으니 답에 이 말을 한 줄 적어라)'); L.push('(누가 답을 안 했는지 묻는 말이면 위 목록에서만 골라라 — 아래 표는 참고용이고, 소식이 있는 줄은 이미 답이 오갔다)'); }
        // 소식이 온 것이 같은 표에 있으면 AI 가 대기로 센다(5건, 2026-12-28 실측) → 표를 나눈다
        if (wantW) { sec('wait', T('📥 받아야 할 것 — 우리가 외부(업체·고객)에 요청한 회신·샘플·자료', '📥 Waiting on others'), multi ? null : false); if (!multi && out.wait.some(function (x) { return x.news; })) sec('wait', T('📬 요청했고 뒤에 답·소식이 온 것(대기로 세지 말 것 — 무엇이 왔는지만 적기)', '📬 Answered or updated later'), true); }
        if (wantW && noAskW.length) L.push('', 'ℹ️ 우리가 보냈지만 감사·안내뿐이고 부탁한 말이 없어 받아야 할 것에서 뺀 것 ' + noAskW.length + '건: ' + noAskW.slice(0, 5).join(' · '));
        if (wantO) sec('owe', T('📤 줘야 할 것 — 외부가 우리에게 요청한 회신·자료(약속)', '📤 We owe'));
        if (wantO && his.length) L.push('', 'ℹ️ 상대가 하겠다고 한 일이거나 "문의가 있으면 연락" 뿐이라 줘야 할 것에서 뺀 것 ' + his.length + '건: ' + his.slice(0, 6).join(' · '));
        if (oth9) L.push('', 'ℹ️ 제목이 다른 고객의 일이라 뺀 것 ' + oth9 + '건');
        if (noAsk9.length) L.push('', T('ℹ️ 원문이 감사 인사·통보뿐이고 부탁하는 말이 없어 줘야 할 것에서 뺀 것 ' + noAsk9.length + '건: ', 'ℹ️ no request in the original mail: ') + noAsk9.slice(0, 5).join(' · '));
        if ((wantW && shut9.wait) || (wantO && shut9.owe)) L.push(T('ℹ️ 간트에서 한 일로 닫아 뺀 것 ' + ((wantW ? shut9.wait : 0) + (wantO ? shut9.owe : 0)) + '건', 'ℹ️ closed items omitted'));
        L.push('', T('[답할 때] 위 건수·기한·⏰(기한 지남)을 그대로 쓰고, 기한이 가까운 것부터 말하라. 방향은 메일의 보낸이·받는이로 코드가 정했다. "그 뒤 소식" 이 있는 것은 못 받았다·답이 없다고 하지 말고 무슨 소식이 왔는지 한 줄로 따로 적어라(다 끝났는지는 소식 글로만 판단). 못 받은 것·답 없는 것으로 세는 것은 소식이 "없음" 인 것만이다. 기한이 "안 적힘" 인 것은 기한이 지났다고 하지 마라 — 답이 왔는지 모르는 것이다.', '[note] keep counts and dates as given.'));
        // [2026-12-27 실측] AI 가 '회신·자료' 라고 넘기면 그 글자가 든 업무만 남아 0건이라 했다 → 그 말이 든 것이 없으면 전체를 보여 주고 그렇다고 적는다
        if (topics.length && !(out.wait.length + out.owe.length)) { var A9 = await window._qaCommitmentsTool({ q: q, _allTopics: true }); if (A9 && A9.count) { A9.summary = 'ℹ️ "' + topics.join(', ') + '" 이라는 말이 든 것은 없어 전체를 보여 줍니다.\n' + A9.summary; return A9; } }
        if (got.note) L.push('', got.note);
        return { count: out.wait.length + out.owe.length, summary: L.join('\n') };
    }

    // 📁 [2026-12-08 실측] "LNW 프로젝트 몇 개야" — 제품 목록(Project list)을 세서 25·60 을 섞어 답했다.
    //    이 앱의 프로젝트(간트 파일)는 프로젝트 색인에 있다 — 파일을 안 열고 색인만 본다(빠름, AI 0회).
    window._qaProjectIndexList = async function (args) {
        var q = window._qaKoAlias ? window._qaKoAlias(String((args && args.q) || '')) : String((args && args.q) || '');
        var idx = [];
        try { idx = window._msLoadProjectIndex ? (await window._msLoadProjectIndex()) || [] : []; } catch (e) { idx = []; }
        if (!idx.length) return { count: 0, summary: T('프로젝트 목록(색인)을 읽지 못했습니다.', 'Could not read the project index.') };
        var seen = {};
        idx = idx.filter(function (e) { var k = (window._storageRelOfId && e.drive_file_id && window._storageRelOfId(e.drive_file_id)) || ((e.team || '') + '/' + e.file_name); if (seen[k]) return false; seen[k] = 1; return true; });
        var stop = /^(프로젝트|플젝|몇|개|몇개|개야|개지|개냐|개나|개있어|개인지|있지|있니|있냐|야|개수|목록|리스트|뭐|뭐뭐|있어|있나|알려줘|알려|보여줘|보여|전체|모든|우리|팀|진행|진행중|중인|중|완료|완료된|끝난|은|는|이|가|의|총|수|좀|줘|해줘|현재|지금|담당|담당하는|맡은|별|별로)$/;
        var words = q.replace(/[?？!.,~]/g, ' ').split(/\s+/).map(function (w) { return w.replace(/(은|는|이|가|의|을|를|에서|으로|로|과|와|프로젝트|플젝)$/, ''); })
            .filter(function (w) { return w && w.length >= 2 && !stop.test(w); });
        var doneOnly = /완료된|끝난|종료된|닫힌/.test(q), withDone = doneOnly || /완료\s*(포함|까지)|전부\s*다/.test(q);
        var myTeam = '';
        if (/(우리|내)\s*팀/.test(q)) { var pm0 = window.projectMeta || {}; myTeam = String(pm0.팀 || pm0.개발팀 || '').trim(); }
        var hayOf = function (e) { return [e.file_name, e.model, e.customer, e.team, e.assignee].concat(e.members || []).join(' ').toLowerCase(); };
        var isDone = function (e) { return e.completed === true || String(e.completed) === 'true'; };
        var list = idx.filter(function (e) {
            if (doneOnly ? !isDone(e) : (!withDone && isDone(e))) return false;
            if (myTeam && String(e.team || '') !== myTeam) return false;
            var h = hayOf(e);
            return words.every(function (w) { return h.indexOf(w.toLowerCase()) >= 0 || (/^\d{2}(\.\d)?$/.test(w) && String(e.inch || '').indexOf(w) === 0); });
        });
        var doneCnt = idx.filter(function (e) { return isDone(e) && words.every(function (w) { return hayOf(e).indexOf(w.toLowerCase()) >= 0; }); }).length;
        var byTeam = {};
        list.forEach(function (e) { (byTeam[e.team || T('(팀 없음)', '(no team)')] = byTeam[e.team || T('(팀 없음)', '(no team)')] || []).push(e); });
        var L = ['📁 **' + T('이 앱의 프로젝트', 'App projects') + (words.length ? ' "' + words.join(' ') + '"' : '') + (myTeam ? ' · ' + myTeam : '') + '** — ' + (doneOnly ? T('완료 ', 'done ') : withDone ? T('완료 포함 ', 'incl. done ') : T('진행 중 ', 'active ')) + list.length + T('개', '')
                 + (!withDone && doneCnt ? T(' (완료된 것 ' + doneCnt + '개는 뺌)', ' (' + doneCnt + ' done excluded)') : '')];
        // 팀 → PM 으로 묶고 개수를 코드가 센다(AI 가 다시 묶으면 개수를 틀렸다 — 실측 '6개' 라 하고 7개를 적음)
        Object.keys(byTeam).sort().forEach(function (tm) {
            L.push('', '■ ' + tm + ' — ' + byTeam[tm].length + T('개', ''));
            var byPm = {};
            byTeam[tm].forEach(function (e) { var k = String(e.assignee || '').trim() || T('(PM 없음)', '(no PM)'); (byPm[k] = byPm[k] || []).push(e); });
            Object.keys(byPm).sort(function (a, b) { return byPm[b].length - byPm[a].length; }).forEach(function (pmN) {
                L.push('  ▸ PM ' + pmN + ' — ' + byPm[pmN].length + T('개', ''));
                byPm[pmN].sort(function (a, b) { return String(a.file_name).localeCompare(String(b.file_name)); }).slice(0, 40).forEach(function (e) {
                    L.push('    - ' + String(e.file_name || '').replace(/\.json$/i, '') + (e.customer ? ' · ' + e.customer : '') + (isDone(e) ? T(' · 완료', ' · done') : ''));
                });
            });
        });
        L.unshift(T('[답할 때] 질문의 "프로젝트" 는 이 앱의 프로젝트다 — 개수는 아래 숫자를 그대로 쓰고, 제품 목록(Project list) 숫자로 바꾸지 마라. 목록은 아래 묶음(팀 ▸ PM)과 개수를 그대로 옮겨라.', '[Answer with these counts.]'));
        L.push('', T('(프로젝트 색인 = 이 앱에서 여는 프로젝트 파일 목록. 제품 전수 목록(Project list)과는 다르다 — 제품 수는 "Project list 에서 LNW 몇 개" 로 물어 주세요.)', '(Project index — not the product list.)'));
        return { count: list.length, summary: L.join('\n') };
    };

    window._qaGanttDatesPick = function (parsed, now, src) {
        src = src || openSrc();
        var gd = src.gd || [], ci = src.ci || {};
        var P = window.GANTT_OVERDUE_POLICY || {};
        var r = parsed.range || (parsed.period ? rangeOf(parsed.period.id, now) : null);
        var lo = r ? r[0].getTime() : 0, hi = r ? r[1].getTime() : 0;
        var today = day0(now || new Date()).getTime();
        if (parsed.upto && r && lo > today) lo = today;
        // [2026-12-23 실측 942] "이번 달 남은 내 마감" 이 12/1 부터 지난 마감까지 냈다 — '남은'·'앞으로' 는 오늘부터
        if (r && lo < today && hi >= today && parsed.kind && parsed.kind.id === 'due' && parsed.remainNow) lo = today;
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
            if (parsed.mine && !(window._dailyIsMine && window._dailyIsMine(row, { ci: ci, meta: src.meta || {}, members3: src.members3 || [], pmFallback: true }))) continue;
            if (parsed.kw && parsed.kw.length) {
                var hayK = (rowName(row, ci) + ' ' + (ci.content >= 0 ? String(row[ci.content] || '') : '')).toLowerCase(), hayK2 = hayK.replace(/\s+/g, '');
                var phrase = parsed.kw.join(' ').toLowerCase();
                if (!kwHit(hayK, phrase)) continue;
            }
            // [2026-12-09 실측] "조익현 이번 주 마감" — 표에 'HW(조익현,조재준)' 로 보이는 업무가 빠졌다(판정은 메타 담당자 칸만 봤다). 표에 보이는 담당 이름도 같이 본다
            if (parsed.person && !(window._dailyIsPerson && window._dailyIsPerson(row, { ci: ci, meta: src.meta || {}, members3: src.members3 || [], pmFallback: true }, parsed.person))
                && String(whoOf(row, ci, src) || '').indexOf(parsed.person) < 0) continue;
            if (parsed.notStarted && done) continue;   // 시작 안 한 = 아직 끝나지 않은(한 일이 아닌) 업무 — 간트엔 '시작함' 상태가 따로 없다
            if (parsed.noOwner) {   // 담당 없음 — 사람 이름이 하나도 안 붙은 업무만(역할만 'ME' 처럼 남은 것·빈 것). PM 으로 넘긴 기본값(빈 구분 → PM)은 '없음' 으로 본다
                var wn = (ci.assignee >= 0 && row[ci.assignee]) || row._담당자 ? 'x' : '';
                if (!wn && row._담당구분 && window._dailyCatAssignee) wn = window._dailyCatAssignee(row._담당구분, src.meta || {}, src.members3 || []) || '';
                if (wn) continue;
            }
            if (parsed.role) { var wr = String(whoOf(row, ci, src) || '').toUpperCase(); if (!(wr === parsed.role || wr.indexOf(parsed.role + '(') === 0)) continue; }
            if (parsed.kind.id === 'pinned') {
                hit = !!row._알림 && !done;
                if (hit && r) hit = (s || e) <= hi && (e || s) >= lo;          // 기간이 있으면 그 기간에 걸친 것
            } else if (parsed.kind.id === 'blocked' || parsed.kind.id === 'decision' || parsed.kind.id === 'issue') {
                var skd = (window.GANTT_STATUS_KIND || {})[window._ganttStatusKo ? window._ganttStatusKo(st) : st];
                hit = parsed.kind.id === 'issue' ? (skd === 'blocked' || skd === 'decision') : skd === parsed.kind.id;
                // 결정·요청 '대기 중' 은 지금 상태다 — 기간 말(이번 주)이 있어도 기간으로 자르지 않는다(10월에 올린 요청도 아직 대기면 이번 주 대기)
                // 단 "새로 생긴" 이면 시작일이 그 기간 안인 것만
                if (hit && r && parsed.fresh) hit = (s || e) >= lo && (s || e) <= hi;
                else if (hit && r && parsed.kind.id === 'blocked') hit = (s || e) <= hi && (e || s) >= lo;          // 기간이 있으면 그 기간에 걸친 것
                // 🧱 [2026-12-14 실측] "김시윤 업무에서 막힌일 … 왜 막혀있는지" — 상태가 '막힌 일' 인 행은 0건인데 메일 분석이 [문제점] 을 적어 둔 업무는 20건 넘게 있었다.
                //    사람·프로젝트를 물은 막힌 일이면 최근 P.issueDays 일 안의 끝나지 않은 [문제점] 업무도 넣고 그 문장을 이유로 보여 준다
                var issueWhy = '';
                if (!hit && parsed.kind.id === 'blocked' && !done) {
                    var mIs = String(row[ci.content] || '').match(/\[문제점\]\s*([^\n\[]+)/);
                    // [2026-12-14 실측] "조익현 이번 주 막힌 일" 이 21일치 30건 — 기간을 물었으면 그 기간에 걸친 [문제점] 업무만
                    var inWin = r ? ((s || e) <= hi && (e || s) >= lo) : ((s || e) >= today - (P.issueDays || 21) * 86400000);
                    if (mIs && (s || e) && inWin && !/^\s*(없음|-)/.test(mIs[1]) && !(row._mailRaw && window._qaLaterNews && /^✔/.test((src._later9 = src._later9 || window._qaLaterNews(gd, ci, src.open))(row)))) { hit = true;   /* 뒤에 풀렸다는 소식이 온 것은 막힌 일이 아니다 */ issueWhy = mIs[1].trim().slice(0, 140); }
                }
            } else if (parsed.kind.id === 'late') {
                hit = window._ganttIsOverdue ? window._ganttIsOverdue(row, ci, today) : (e && e < today && !done);
                if (hit && r) hit = e >= lo && e <= hi;                       // "지난주 지연" — 마감이 그 기간에 있던 것
                // 뺀 메일 행도 **그 기간 것만** 센다(안 그러면 "지난주"에 전체 796건이라고 말했다 — 실측)
                if (!hit && isMail && e && e < today && !done && (!r || (e >= lo && e <= hi))) mailSkipped++;
            } else if (parsed.kind.id === 'done') {
                // 완료 날짜 칸이 따로 없다 — 상태가 '완료'(한 일)이고 마감(없으면 시작)이 그 기간에 든 것
                var dts = e || s;
                hit = done && !!dts && dts >= lo && dts <= hi;
            } else if (parsed.kind.id === 'todo') {
                hit = !done && !!(s || e) && (s || e) <= hi && (e || s) >= lo;
            } else if (parsed.kind.id === 'span') {
                // 📆 "OBSIDIAN 27 이번 주 일정" — 그 기간에 걸친(시작~마감이 겹치는) 끝나지 않은 업무, 메일 행은 사건이라 뺀다
                hit = !done && !!(s || e) && (s || e) <= hi && (e || s) >= lo;
                // [2026-12-10 실측] "STELLAR 이번 주 회의 일정 있어?" — 회의는 메일로 들어온 행이라 0건. 찾을 말이 있으면 메일 행도 넣는다
                if (hit && isMail && window._ganttMailSkipped(row, ci) && !(parsed.kw && parsed.kw.length) && !parsed.person && !parsed.withMail) { hit = false; mailSkipped++; }   // [2026-12-14] 사람의 그 기간 일 — 메일 업무가 곧 그 사람의 일이다(실측: 조익현 지난주 47건을 빼고 0건)
} else if (parsed.kind.id === 'start') {
                hit = !!s && s >= lo && s <= hi;
            } else {
                hit = !!e && e >= lo && e <= hi && !(parsed.open && done);
                // 메일 행은 '지연' 에서만 뺀다(CLAUDE.md — 오늘 마감·이번 주에서는 빼지 않는다).
                // [2026-12-09 실측] "조익현 이번 주 마감 업무" 0건 — 그 사람의 회신·검토 메일 업무가 빠져 있었다 → 끝나지 않은 메일 업무는 📧 로 같이, 끝난 메일 행만 뺀다
                if (hit && isMail && done) { hit = false; mailSkipped++; }
            }
            if (!hit) continue;
            var name = rowName(row, ci);
            if (!name) continue;
            var who = whoOf(row, ci, src);
            // 🙋 [2026-12-14 실측] "이번 주 금요일까지 마감인 내 업무" 에 담당이 'SAL' 인 업무가 섞였다 — 그 역할에 사람이 안 정해져 PM 몫으로 센 것. 그렇게 넣은 건 표에 드러낸다
            var myN = parsed.mine && window._dailyMyNames ? Object.keys(window._dailyMyNames() || {}) : [];
            var viaPm = !!(parsed.mine && myN.length && !myN.some(function (n) { return n && String(who || '').toLowerCase().indexOf(String(n).toLowerCase()) >= 0; }));
            // [2026-12-14 실측] "이번 주 내가 결정해야 할 것" 에 'HW(조익현,조재준) → PM' 처럼 담당자가 적힌 남의 업무가 섞였다 — 사람이 적혀 있으면 내 것이 아니다
            if (viaPm && /\([^)]*[가-힣]{2,}[^)]*\)/.test(String(who || ''))) continue;
            // [2026-12-14 실측] "이번 주 장영익 마감 업무" 에 'TSP(김진권,채해원,노태헌)' 업무가 섞였다 — 사람을 물었는데 담당 칸에 다른 사람만 적혀 있으면 뺀다
            if (parsed.person && /\([^)]*[가-힣]{2,}[^)]*\)/.test(String(who || '')) && String(who || '').indexOf(parsed.person) < 0) continue;
            if (viaPm) who = who + T(' → PM(담당 미지정)', ' → PM (no owner)');
            if (typeof issueWhy !== 'undefined' && issueWhy) { name = name + ' — ⚠️ ' + issueWhy; issueWhy = ''; }
            out.push({ g: i, name: (isMail && (parsed.kind.id === 'due') ? '📧 ' : '') + name, who: who, start: s, end: e, status: st, done: done, viaPm: viaPm });
        }
        out.sort(function (a, b) { return (a.end || a.start) - (b.end || b.start); });
        return { rows: out, mailSkipped: mailSkipped, range: parsed.upto && r ? [new Date(lo), r[1]] : r };
    };

    window._qaGanttDatesAnswer = function (parsed, now, srcs, note) { var t9 = datesAnswer9(parsed, now, srcs, note), d9 = ''; try { d9 = t9 ? window._qaDelivNote9(t9) : ''; } catch (e) { d9 = ''; } return d9 ? t9 + '\n\nℹ️ ' + d9.split('\n').join('\nℹ️ ') : t9; };
    var datesAnswer9 = function (parsed, now, srcs, note) {
        var P = window.QA_GANTT_DATES;
        srcs = srcs && srcs.length ? srcs : [openSrc()];
        var multi = srcs.length > 1, title = (parsed.kw && parsed.kw.length ? '"' + parsed.kw.join(' ') + '" ' : '') + (parsed.period ? parsed.period.ko + (parsed.upto ? T('까지 ', ' — by ') : ' ') : '') + (parsed.mine ? T('내 ', 'my ') : '') + (parsed.person ? parsed.person + T(' 님 ', ' ') : '') + (parsed.role ? parsed.role + T(' 담당 ', ' ') : '') + (parsed.notStarted ? T('아직 안 끝난(시작 전·할 일) ', 'not started ') : '') + (parsed.noOwner ? T('담당자 없는 ', 'unassigned ') : '') + (parsed.upto ? T('해야 할(끝나지 않은)', 'open') : parsed.open ? T('마감인데 끝나지 않은', 'open, due') : parsed.kind.ko) + ' ' + T('업무', 'tasks');
        var all = [], mailSkipped = 0, range = null;
        srcs.forEach(function (src) {
            var res = window._qaGanttDatesPick(parsed, now, src);
            range = res.range; mailSkipped += res.mailSkipped;
            res.rows.forEach(function (x) { x.src = src; all.push(x); });
        });
        all.sort(function (a, b) { return (a.end || a.start) - (b.end || b.start); });
        var total = all.length, whoCnt = null;
        if (parsed.byWho && all.length) {
            whoCnt = {};
            all.forEach(function (x) { var k = String(x.who || '').trim() || T('(담당 구분 없음)', '(no owner)'); x._wk = k; whoCnt[k] = (whoCnt[k] || 0) + 1; });
            all.sort(function (a, b) { return (whoCnt[a._wk] - whoCnt[b._wk]) || a._wk.localeCompare(b._wk) || ((a.end || a.start) - (b.end || b.start)); });
        }
        if (parsed.order) {
            var byEnd = parsed.order === 'lastDue' || parsed.order === 'firstDue';
            all.sort(function (a, b) { var x = byEnd ? (a.end || a.start || 0) : (a.start || a.end || 0), y = byEnd ? (b.end || b.start || 0) : (b.start || b.end || 0); return (parsed.order === 'old' || parsed.order === 'firstDue') ? x - y : y - x; });
            if (parsed.top) all = all.slice(0, parsed.top);
        }
        var rng = range ? ' (' + ymd(range[0].getTime()) + (range[0].getTime() !== range[1].getTime() ? '~' + ymd(range[1].getTime()) : '') + ')' : '';
        var head = !multi ? cell(srcs[0].label) : srcs.length > 4 ? T('프로젝트 ' + srcs.length + '개', srcs.length + ' projects') : srcs.map(function (s) { return cell(s.label); }).join(' · ');
        var ordKo = { old: '시작일이 오래된', 'new': '시작일이 최근인', lastDue: '마감일이 늦은', firstDue: '마감일이 이른' }[parsed.order] || '';
        var L = ['📅 **' + head + '** ' + title + rng + ' — ' + (parsed.order ? T(total + '건 중 ' + ordKo + ' 순' + (parsed.top ? ' ' + all.length + '건' : ''), all.length + ' of ' + total + ', ' + (parsed.order === 'old' ? 'oldest' : 'newest') + ' first') : all.length + T('건', ''))];
        // 🌐 프로젝트가 많으면 프로젝트별 건수 한 줄(어느 프로젝트에 몰렸는지 먼저)
        if (srcs.length > 4 && all.length) {
            var perP = {}; all.forEach(function (x) { perP[x.src.label] = (perP[x.src.label] || 0) + 1; });
            L.push(T('프로젝트별: ', 'By project: ') + Object.keys(perP).sort(function (a, b) { return perP[b] - perP[a]; }).map(function (k) { return cell(k).slice(0, 28) + ' ' + perP[k]; }).join(' · '));
        }
        if (!srcs[0].open && !multi) L.push(T('(지금 열린 프로젝트가 아니라 그 프로젝트 파일을 읽었습니다)', '(read from that project\'s file, not the open one)'));
        if (whoCnt) L.push(T('담당자별: ', 'By owner: ') + Object.keys(whoCnt).sort(function (a, b) { return whoCnt[b] - whoCnt[a]; }).map(function (k) { return cell(k) + ' ' + whoCnt[k] + T('건', ''); }).join(' · '));
        // 🔎 [2026-12-23 사용자 지적 "나열식 도표만 — 사람이 많은 양을 봐야 하면 AI 가 의미 없다"] 줄이 많으면 표 위에 한 줄 요약(상태·담당·마감 지난 것)
        if (!whoCnt && all.length > (P.glanceOver || 15)) {
            try {
                var gS = {}, gW = {}, gPast = 0, gT0 = day0(now || new Date()).getTime();
                all.forEach(function (x) {
                    var sl = (window._ganttStatusLabel ? window._ganttStatusLabel(x.status) : x.status) || '-'; gS[sl] = (gS[sl] || 0) + 1;
                    var wk = cell(x.who).slice(0, 18) || T('(담당 없음)', '(none)'); gW[wk] = (gW[wk] || 0) + 1;
                    if (!x.done && x.end && x.end < gT0) gPast++;
                });
                var top = function (o, n) { var ks = Object.keys(o).sort(function (a, b) { return o[b] - o[a]; }); return ks.slice(0, n).map(function (k) { return k + ' ' + o[k]; }).join(' · ') + (ks.length > n ? T(' 외 ' + (ks.length - n) + '명', ' +' + (ks.length - n)) : ''); };
                L.push('', T('🔎 **한눈에** — 상태: ', '🔎 **At a glance** — status: ') + top(gS, 4) + T(' / 담당: ', ' / owner: ') + top(gW, 4)
                       + (gPast ? T(' / ⚠️ 마감 지난 미완료 **' + gPast + '건**', ' / ⚠️ **' + gPast + '** past due') : ''));
                L.push(T('🗣 "그 중 지연된 것만" · "담당자별로" · "3번 자세히" 처럼 좁혀 물어 보세요.', '💡 Narrow it: "only the late ones", "by owner", "#3 details".'));
            } catch (e) { /* 요약은 덧붙임 */ }
        }
        if (!all.length) L.push('', T('간트에 해당하는 업무가 없습니다.', 'No matching tasks in the Gantt.') + (!multi && srcs[0].open && !parsed.kw.length ? T(' 지금 열린 프로젝트만 본 것입니다. 다른 프로젝트까지 보려면 "내 프로젝트 전체 ' + (parsed.period ? parsed.period.ko + ' ' : '') + parsed.kind.ko + ' 업무" 라고 물어 주세요.', ' Only the open project was checked.') : ''));
        // [2026-12-11] "이번 주 새로 생긴 막힌 일·결정 요청" 0건 — 새로 생긴 건 없어도 지금 걸려 있는 건 몇 건인지 같이(다음 질문 거리)
        if (!all.length && parsed.fresh && /^(blocked|decision|issue)$/.test(parsed.kind.id) && window._qaGanttDatesPick) {
            try {
                var nowN = 0, p2 = Object.assign({}, parsed, { fresh: false, period: null });
                srcs.forEach(function (s1) { nowN += ((window._qaGanttDatesPick(p2, new Date(), s1) || {}).rows || []).length; });
                if (nowN) L.push(T('ℹ️ 새로 생긴 건 없지만 지금 ' + parsed.kind.ko + ' 상태인 업무는 ' + nowN + '건입니다 — "' + (srcs.length === 1 ? cell(srcs[0].label).split(' · ')[0] + ' ' : '') + parsed.kind.ko + ' 목록" 으로 물어 보세요.', 'ℹ️ None new, but ' + nowN + ' currently ' + parsed.kind.en + '.'));
            } catch (e) { /* 덧붙임이라 실패해도 그대로 */ }
        }
        else if (all.length) {   // 0건이면 빈 표 머리를 안 그린다(실측: '없습니다' 아래 머리만 남았다 — else 가 바로 위 if 에 붙어 있었다)
            var cols = (multi ? T('프로젝트', 'Project') + ' | ' : '') + (srcs.some(function (s) { return s.open; }) ? '#G | ' : '');
            var hasG = srcs.some(function (s) { return s.open; });
            L.push('', '| ' + cols + T('업무', 'Task') + ' | ' + T('담당', 'Owner') + ' | ' + T('시작', 'Start') + ' | ' + T('마감', 'Due') + ' | ' + T('상태', 'Status') + ' |',
                   '|' + '---|'.repeat(4 + (multi ? 1 : 0) + (hasG ? 1 : 0) + 1));
            all.slice(0, P.maxRows).forEach(function (x) {
                var stLabel = window._ganttStatusLabel ? window._ganttStatusLabel(x.status) : x.status;
                L.push('| ' + (multi ? cell(x.src.label).slice(0, 24) + ' | ' : '') + (hasG ? (x.src.open ? '#G' + x.g : '-') + ' | ' : '')
                       + cell(x.name).slice(0, 70) + ' | ' + cell(x.who) + ' | ' + ymd(x.start) + ' | ' + ymd(x.end) + ' | ' + cell(stLabel || '-') + ' |');
            });
            if (all.length > P.maxRows) L.push('', T('… 외 ' + (all.length - P.maxRows) + '건 (간트 검색에서 날짜로 거르면 전부 볼 수 있습니다)', '… and ' + (all.length - P.maxRows) + ' more'));
        }
        if (mailSkipped && parsed.kind.id === 'due') L.push('', T('ℹ️ 이미 끝난 메일 업무 ' + mailSkipped + '건은 뺐습니다. 📧 는 메일에서 들어온 회신·검토 업무입니다.', 'ℹ️ ' + mailSkipped + ' finished mail rows left out. 📧 = mail-derived tasks.'));
        else if (mailSkipped) L.push('', T('ℹ️ 메일에서 들어온 행 ' + mailSkipped + '건은 업무가 아니라 사건이라 뺐습니다(지연 판정과 같은 규칙).',
                                      'ℹ️ ' + mailSkipped + ' mail-derived rows were left out (they are events, not tasks).'));
        if (mailSkipped && parsed.kw && parsed.kw.length && parsed.kind.id !== 'due') L.push(T('💡 메일에서 들어온 업무까지 보려면 "' + parsed.kw.join(' ') + ' 관련 업무 찾아줘" 로 물어 주세요(간트 업무 낱말 검색).', '💡 Ask "find tasks about ' + parsed.kw.join(' ') + '" to include mail rows.'));
        if (parsed.kind.id === 'done') L.push('', T('ℹ️ 간트에서 상태를 **완료(한 일)** 로 닫은 업무만 셉니다(완료 날짜 칸이 없어 마감일로 기간을 봅니다). 일일보고에 적은 한 일은 "지난주 내 일일보고" 로 물어 주세요.',
                                                  'ℹ️ Counts only tasks closed as Done in the Gantt.'));
        var pmN = all.filter(function (x) { return x.viaPm; }).length;
        // [2026-12-15 실측] "다음 주 마감인데 담당자 없는 업무" 에 PM(달구) 으로 보이는 줄이 섞여 헷갈렸다 — 담당 구분이 비어 화면이 PM 으로 보여 주는 것이라고 밝힌다
        if (parsed.noOwner) L.push('', T('ℹ️ 담당자 없음 = 담당 구분·담당자가 비었거나, 구분(영업 등)만 있고 프로젝트 개요 ▸ 멤버에 그 사람이 안 적힌 업무입니다. 표의 \'PM(이름)\' 은 구분이 비어 PM 몫으로 보여 주는 것뿐 — 실제로 정해진 담당이 아닙니다.', 'ℹ️ No owner = blank role/assignee; "PM(name)" is only the default display.'));
        if (pmN) L.push('', T('ℹ️ 그중 ' + pmN + '건은 그 역할(영업 등)에 담당자가 안 정해져 PM 인 나의 몫으로 넣었습니다 — 프로젝트 개요 ▸ 멤버에 담당자를 적으면 빠집니다.', 'ℹ️ ' + pmN + ' task(s) counted as yours because the role has no owner (you are the PM).'));
        if (note) L.push('', note);
        L.push('', T('_(간트 칸에서 바로 읽었습니다 — AI 호출 0회. 그룹웨어 ToDO+ 를 보려면 "그룹웨어 ToDO 보드" 라고 물어 주세요.)_',
                     '_(Read straight from the Gantt — no AI call.)_'));
        return L.join('\n');
    };

    // ── 🏁 마일스톤 — "다음 마일스톤 언제야" (2026-12-07 실측: JIRA 로 가서 issuetype=Milestone 400 으로 실패) ──
    //    열린 프로젝트는 문서 엔진 `_dgCollect`(저장값 먼저·화면 폴백), 다른 프로젝트는 그 파일의 tabData.summary.milestones.
    // [2026-12-14 사용자 요청] "각 단계 별 프로젝트 일정 요약 계획/완료/현황 구분" — '마일스톤' 이라는 말이 없어 메일 문장 모음으로 답했다 → 단계별 일정·단계 일정·개발 일정 요약도 마일스톤 표로
    var MS_RE = /마일\s*스톤|milestone|계획보다\s*늦게\s*끝난\s*단계|단계.{0,12}(평균|며칠)\s*(늦|지연)|지금\s*(어느|무슨)\s*단계|단계\s*별\s*(프로젝트\s*)?(일정|스케줄|현황)|단계\s*일정|개발\s*(단계\s*)?일정\s*(요약|정리|현황)|프로젝트\s*일정\s*(요약|정리)/i;
    window._qaMilestoneParse = function (q) {
        var s = String(q || '');
        if (!MS_RE.test(s) || s.length > 70 || window.QA_GANTT_DATES.judge.test(s)) return null;
        if (/jira|지라|그룹웨어|메일|수정|변경|바꿔|입력|등록|삭제/i.test(s)) return null;
        // [2026-12-14 실측] "AMUSNET 55FLAT 다음 마일스톤 준비 안 된 문서" — 마일스톤 표·남은 업무로 답했다. 문서·서류를 물으면 도구(다음 마일스톤 + Document 작성 현황)로
        if (/문서|서류/.test(s)) return null;
        var per = (window.QA_GANTT_DATES.periods || []).find(function (p) { return p.re.test(s); }) || null;
        // ⏰ [2026-12-14 실측] "계획일 지났는데 실적 없는 마일스톤 있는 프로젝트" — 다음 마일스톤만 보는 길이라 답이 비었다. 지난 계획·실적 없음을 묻는 말
        var overdue = /지났|지난\s*것|지연|밀린|넘긴|넘은|실적\s*(이|은)?\s*없|안\s*끝난|미완료|못\s*지킨/.test(s);
        return { overdue: overdue, remain: !overdue && /남은|할\s*일|업무|뭐\s*해야|준비/.test(s), byWho: /담당자?\s*별|사람\s*별|누가|담당자\s*(로|기준)/.test(s), period: per, q: s };
    };
    function msOne(src, parsed, now) {
        var ms = src.ms;
        if (!ms && src.open) { var ctx = window._dgCollect ? window._dgCollect() : null; ms = ctx && ctx.milestones; }
        if (!ms) return ['⚠️ ' + srcName(src) + ' — ' + T('마일스톤을 읽지 못했습니다.', 'could not read milestones.')];
        var today = day0(now || new Date()).getTime(), next = null, planSeq = [];
        var L = ['🏁 **' + srcName(src) + '** ' + T('마일스톤', 'milestones') + (src.open ? '' : T(' (그 프로젝트 파일에서)', ' (from its file)')), '',
                 '| ' + T('단계', 'Stage') + ' | ' + T('계획', 'Plan') + ' | ' + T('실적', 'Actual') + ' | ' + T('현황', 'Status') + ' |', '|---|---|---|---|'];
        // 📋 [2026-12-14 사용자 요청 "각 단계 별 프로젝트 일정 요약 — 계획/완료/현황 구분"] 단계마다 현황 칸: 완료(실적 날이 지남)·▶ 다음·지연(계획 지났는데 끝나지 않음)·예정
        var dDays = function (x) { return Math.round(x / 86400000); }, effSeq = [], lateDone = [];
        (window.DOC_MILESTONES || []).forEach(function (m) {
            var p = ms.plan[m.stage] || '', a = ms.actual[m.stage] || '', pt = tsOf(p), at = tsOf(a);
            // ⚠️ [2026-12-07 실측] 실적 칸에 **앞날 날짜**(예상일)를 적어 두는 프로젝트가 있다(STELLAR32 ES End 실적 2027-02-11).
            //    실적이 적혀 있다고 끝난 게 아니다 — 그 날이 지났을 때만 끝난 단계로 본다.
            var done = !!at && at <= today;
            var isNext = !next && !done && ((pt && pt >= today) || (at && at > today));
            if (isNext) next = { label: m.label, ts: pt || at, date: p || a, fc: (at && at > today) ? a : '', noPlan: !p };
            var stx = done ? T('✅ 완료', 'Done') + (pt && at > pt ? T(' (계획보다 ', ' (') + dDays(at - pt) + T('일 늦게)', 'd late)') : '')
                    : (pt && pt < today) ? T('⚠️ 계획일 ', 'Plan date passed ') + dDays(today - pt) + T('일 지남', 'd ago') + (!at ? T(' · 실적 안 적힘(끝났는지 모름)', ' · no actual date') : '') + (at ? T(' (실적 예정 ', ' (forecast ') + a + ')' : '')
                    : isNext ? T('▶ 다음 (D-', 'Next (D-') + dDays((pt || at) - today) + ')'
                    : (pt || at) ? T('예정', 'Planned') : T('날짜 없음', 'No date');
            // [2026-12-14 실측] SHUFFLER 3.0 ES End 실적 칸 예정일이 계획보다 252일 뒤인데 '예정' 으로만 보였다
            if (!done && pt && at && at > pt + 86400000 * 3) stx += T(' · 예정일이 계획보다 ', ' · forecast ') + dDays(at - pt) + T('일 늦음', 'd later than plan');
            if (done && pt && at > pt) lateDone.push({ label: m.label, d: dDays(at - pt) });
            if (at || pt) effSeq.push({ label: m.label, ts: at || pt, d: a || p, kind: at ? (done ? T('실적', 'actual') : T('예정일', 'forecast')) : T('계획', 'plan') });
            L.push('| ' + (isNext ? '**▶ ' + m.label + '**' : m.label) + ' | ' + (p || '-') + ' | ' + (a ? a + (at > today ? T(' (예정)', ' (planned)') : '') : '-') + ' | ' + stx + ' |');
            if (pt) planSeq.push({ label: m.label, ts: pt, d: p });
        });
        L.push('');
        // 🩺 [2026-12-11 실측] KGP-4 — PP End 계획(2028-09-30)이 PP Start(2028-11-06)보다 앞. 단계 순서대로 계획 날짜가 거꾸로면 알린다(사용자 요청 "오류를 발견하면 제안")
        var bad = [];
        for (var bi = 1; bi < planSeq.length; bi++) if (planSeq[bi].ts < planSeq[bi - 1].ts) bad.push(planSeq[bi].label + ' 계획(' + planSeq[bi].d + ')이 앞 단계 ' + planSeq[bi - 1].label + '(' + planSeq[bi - 1].d + ')보다 이릅니다');
        // [2026-12-14 실측] STELLAR PP End 실적 칸 예정일(2027-02-09)이 PP Start(2027-03-11)·ES End(2027-02-11)보다 앞 — 계획만 보던 점검이 못 잡았다. 실적·예정일 기준 순서도 본다
        for (var ei = 1; ei < effSeq.length; ei++) if (effSeq[ei].kind !== T('계획', 'plan') && effSeq[ei].ts < effSeq[ei - 1].ts) bad.push(effSeq[ei].label + ' ' + effSeq[ei].kind + '(' + effSeq[ei].d + ')이 앞 단계 ' + effSeq[ei - 1].label + ' ' + effSeq[ei - 1].kind + '(' + effSeq[ei - 1].d + ')보다 이릅니다');
        if (!lateDone.length && /늦게\s*끝난|평균.{0,6}(늦|지연)/.test(String((parsed && parsed.q) || ((window._qaLoopQuestion || {}).q) || ''))) L.push(T('⏱ 끝난 단계 중 계획보다 늦게 끝난 것은 없습니다(모두 계획 날짜나 그 전에 끝남).', '⏱ No finished stage was late.'), '');
        if (lateDone.length) {
            var sum0 = lateDone.reduce(function (t, x) { return t + x.d; }, 0), mx = lateDone.slice().sort(function (a, b) { return b.d - a.d; })[0];
            L.push(T('⏱ 끝난 단계 중 계획보다 늦게 끝난 것 ' + lateDone.length + '개 — 평균 ' + Math.round(sum0 / lateDone.length) + '일 늦음 (가장 많이: ' + mx.label + ' ' + mx.d + '일)', '⏱ ' + lateDone.length + ' finished stages were late — avg ' + Math.round(sum0 / lateDone.length) + 'd (max ' + mx.label + ' ' + mx.d + 'd)'), '');
        }
        if (bad.length) L.push(T('🩺 날짜 순서 점검: ', '🩺 Date order: ') + bad.join(' · ') + T(' — 프로젝트 개요 ▸ 마일스톤에서 확인해 주세요.', ' — please check the Summary milestones.'), '');
        if (next) {
            var dd = Math.round((next.ts - today) / 86400000);
            // 계획이 비고 실적 칸에만 앞날이 적혀 있으면 그 날짜를 '계획'이라 부르지 않는다(Obsidian55 실측)
            var dl = next.noPlan ? T('실적 칸 예정일 ', 'actual-cell date ') : T('계획 ', 'plan ');
            if (next.noPlan) next.fc = '';
            L.push(T('다음 마일스톤: **' + next.label + '** — ' + dl + next.date + ' (D-' + dd + ')', 'Next: **' + next.label + '** — ' + dl + next.date + ' (D-' + dd + ')')
                   + (next.fc && next.fc !== next.date ? T(' · 실적 칸 예정일 ' + next.fc, ' · actual cell says ' + next.fc) : ''));
            if (parsed.remain && (src.gd || []).length > 1) {
                var res = window._qaGanttDatesPick({ kind: { id: 'due' }, period: null, mine: !!parsed.mine, range: [new Date(today), new Date(next.ts)] }, now, src);
                var open = res.rows.filter(function (x) { return !x.done; });
                L.push('', T('그날까지 마감인 ' + (parsed.mine ? '내 ' : '') + '미완료 업무 ' + open.length + '건', open.length + ' open tasks due by then') + (open.length ? ':' : '.'));
                var lineOf = function (x, withWho) { return '- ' + (src.open ? '#G' + x.g + ' ' : '') + cell(x.name).slice(0, 70) + ' (' + ymd(x.end) + (withWho && x.who ? ' · ' + cell(x.who) : '') + ')'; };
                if (parsed.byWho) {
                    // 👥 [2026-12-08 실측] "담당자별로 정리해줘" 를 무시하고 앞 15건만 나열했다 → 담당자로 묶고, 묶음마다 다 보인다(최대 60건)
                    var grp = {}, order = [];
                    open.forEach(function (x) { var k = String(x.who || '').trim() || T('(담당 구분 없음)', '(no owner)'); if (!grp[k]) { grp[k] = []; order.push(k); } grp[k].push(x); });
                    order.sort(function (a, b) { return grp[b].length - grp[a].length; });
                    var shown = 0;
                    order.forEach(function (k) {
                        L.push('', '**' + cell(k) + '** — ' + grp[k].length + T('건', ''));
                        grp[k].forEach(function (x) { if (shown < 60) { L.push(lineOf(x, false)); shown++; } });
                    });
                    if (open.length > shown) L.push(T('- … 외 ' + (open.length - shown) + '건', '- … ' + (open.length - shown) + ' more'));
                    if (order.length === 1 && !open[0].who) L.push('', T('ℹ️ 이 업무들은 간트에 담당 구분(HW·SW·기구…)이 비어 있어 사람별로 나눌 수 없습니다 — 간트 업무명 칸에서 구분을 정하면 프로젝트 멤버 이름으로 묶입니다.', 'ℹ️ These tasks have no owner category in the Gantt chart.'));
                } else {
                    open.slice(0, 15).forEach(function (x) { L.push(lineOf(x, true)); });
                    if (open.length > 15) L.push(T('- … 외 ' + (open.length - 15) + '건', '- … ' + (open.length - 15) + ' more'));
                }
            }
        } else {
            L.push(T('앞으로 남은 계획 마일스톤이 없습니다(계획 날짜가 비었거나 모두 지났습니다).', 'No upcoming planned milestone.'));
            // [2026-12-22 실측 929] ZITRO DELUXE — 개요 마일스톤은 비었지만 간트 0레벨 단계에는 날짜가 있다 → 간트의 다음 단계를 같이 보인다
            var gd9 = src.gd || [], ci9 = src.ci || {}, nx9 = null;
            for (var g9 = 1; g9 < gd9.length; g9++) {
                var r9 = gd9[g9]; if (!r9 || r9._level !== 0) continue;
                var s9 = r9._calcStartTs ? day0(r9._calcStartTs).getTime() : (ci9.start >= 0 ? tsOf(r9[ci9.start]) : 0);
                if (s9 && s9 > today && (!nx9 || s9 < nx9.ts)) nx9 = { ts: s9, name: String(r9._origDev || r9[ci9.wbs] || '').trim() };
            }
            if (nx9 && nx9.name) L.push(T('간트의 다음 단계: **' + cell(nx9.name) + '** — ' + new Date(nx9.ts).getFullYear() + '/' + ymd(nx9.ts) + ' 시작 (D-' + Math.round((nx9.ts - today) / 86400000) + ')', 'Next gantt stage: ' + nx9.name));
        }
        if (ms.missing.length) L.push('', T('ℹ️ 계획 날짜가 빈 단계: ', 'ℹ️ Empty plan: ') + ms.missing.join(', ') + T(' — 프로젝트 개요 ▸ 마일스톤에서 채울 수 있습니다.', ''));
        return L;
    }
    /** 🌐 [2026-12-08 실측] "전체 프로젝트 중 다음 주에 마일스톤 있는 프로젝트" — 프로젝트 40개 마일스톤 표를 통째로 냈다.
     *  여러 프로젝트이거나 기간이 있으면 **한 표**: 그 기간에 계획(또는 실적 칸 예정일)이 든 단계만, 기간이 없으면 프로젝트마다 다음 단계 하나. */
    function msCompact(parsed, now, srcs, note) {
        var today = day0(now || new Date()).getTime(), DAY = 86400000;
        var r = parsed.period ? rangeOf(parsed.period.id, now) : null;
        var lo = r ? r[0].getTime() : 0, hi = r ? r[1].getTime() : 0, rows = [], noMs = [], odd = [];
        // [2026-12-14 실측] "내 프로젝트 전부 단계별 일정 현황" — Violet ADB 단종이 세 줄(같은 파일이 여러 번)로 나왔다 → 파일로 한 번만
        var seenF = {};
        srcs = srcs.filter(function (x) { var k = x.file || x.fileId || x.id || ''; if (!k) return true; if (seenF[k]) return false; seenF[k] = 1; return true; });
        srcs.forEach(function (src) {
            var ms = src.ms;
            if (!ms && src.open) { var ctx = window._dgCollect ? window._dgCollect() : null; ms = ctx && ctx.milestones; }
            if (!ms) { noMs.push(src.label); return; }
            var any = false, nextOne = null;
            (window.DOC_MILESTONES || []).forEach(function (m) {
                var p = ms.plan[m.stage] || '', a = ms.actual[m.stage] || '', pt = tsOf(p), at = tsOf(a);
                if (pt) any = true;
                // 10년 넘게 남은 날짜는 자리 채움 값으로 보고 따로 알린다(KORTEK_개발업무 2050-11-18 실측)
                if (pt && pt - today > 3650 * DAY) { if (odd.indexOf(src.label) < 0) odd.push(src.label); return; }
                var done = !!at && at <= today;
                if (r) {
                    var hitP = pt && pt >= lo && pt <= hi, hitA = at && at > today && at >= lo && at <= hi;
                    if (hitP || hitA) rows.push({ src: src, label: m.label, p: p, a: a, ts: hitP ? pt : at, fc: !hitP && hitA });
                } else if (!nextOne && !done && ((pt && pt >= today) || (at && at > today))) {
                    nextOne = { src: src, label: m.label, p: p, a: a, ts: pt && pt >= today ? pt : at, fc: !(pt && pt >= today) };
                }
            });
            if (nextOne && !parsed.overdue) rows.push(nextOne);
            if (parsed.overdue) (window.DOC_MILESTONES || []).forEach(function (m) {
                var p = ms.plan[m.stage] || '', a = ms.actual[m.stage] || '', pt = tsOf(p);
                if (pt && pt < today && !a && !(r && (pt < lo || pt > hi))) rows.push({ src: src, label: m.label, p: p, a: '', ts: pt });
            });
            if (!any) noMs.push(src.label);
        });
        rows.sort(function (a, b) { return parsed.overdue ? b.ts - a.ts : a.ts - b.ts; });   // 지난 것은 가장 최근에 놓친 것부터
        var dupL = {}; srcs.forEach(function (x) { dupL[x.label] = (dupL[x.label] || 0) + 1; });   // 이름이 같은 프로젝트가 둘이면 파일 이름을 붙인다
        var rng = r ? ' (' + ymd(lo) + (lo !== hi ? '~' + ymd(hi) : '') + ')' : '';
        var L = ['🏁 **' + (srcs.length > 1 ? T('프로젝트 ' + srcs.length + '개', srcs.length + ' projects') : cell(srcs[0].label)) + '** '
                 + (parsed.overdue ? T('계획일이 지났는데 실적이 비어 있는 마일스톤', 'overdue milestones without actual') + rng : r ? parsed.period.ko + T(' 마일스톤', ' milestones') + rng : T('다음 마일스톤', 'next milestones')) + ' — ' + rows.length + T('건', '')
                 + (parsed.overdue ? T(' · 프로젝트 ', ' · ') + Object.keys(rows.reduce(function (o, x) { o[x.src.label] = 1; return o; }, {})).length + T('개', ' projects') : '')];
        if (!rows.length && parsed.overdue) L.push('', T('계획일이 지났는데 실적이 빈 마일스톤이 없습니다.', 'None.'));
        else if (!rows.length) L.push('', r ? T('그 기간에 계획된 마일스톤이 없습니다.', 'No milestones in that period.') : T('앞으로 남은 계획 마일스톤이 없습니다.', 'No upcoming milestones.'));
        // [2026-12-15 실측] "ZITRO 다음 마일스톤" 0건 — 6개 모두 기획 시작 뒤 날짜가 빈 것인데 말하지 않았다
        if (!rows.length && !r && !parsed.overdue) {
            var blk = srcs.map(function (src) { var MS = window.DOC_MILESTONES || [], lastI = -1, ms = src.ms || (src.open && window._dgCollect && (window._dgCollect() || {}).milestones) || { plan: {}, actual: {} }; MS.forEach(function (m, i) { if ((ms.plan || {})[m.stage]) lastI = i; }); var n = MS.length - 1 - lastI; return n > 0 ? '- ' + cell(src.file || src.label) + ': ' + (lastI < 0 ? T('계획 날짜가 하나도 없음', 'no plan dates') : T(MS[lastI].label + '(' + ms.plan[MS[lastI].stage] + ') 뒤 ' + n + '단계의 계획 날짜가 비어 있음', n + ' later stages blank')) : ''; }).filter(Boolean);
            if (blk.length) L.push('', T('까닭 — 날짜가 안 적힌 프로젝트:', 'Why:'), blk.slice(0, 10).join('\n'), T('프로젝트 개요 ▸ 마일스톤에 계획을 적으면 여기 나옵니다.', 'Fill plans in Overview ▸ Milestones.'));
        }
        if (rows.length) {
            L.push('', '| ' + T('프로젝트', 'Project') + ' | ' + T('단계', 'Stage') + ' | ' + T('날짜', 'Date') + ' | D-day | ' + T('계획 / 실적', 'Plan / Actual') + ' |', '|---|---|---|---|---|');
            rows.slice(0, 60).forEach(function (x) {
                var dd = Math.round((x.ts - today) / DAY);
                L.push('| ' + (x.src.file ? '**' + cell(x.src.file).slice(0, 32) + '**' + (String(x.src.label).split(' · ')[0] !== x.src.file ? ' · ' + cell(String(x.src.label).split(' · ')[0]).slice(0, 24) : '') : cell(x.src.label).slice(0, 34)) + ' | ' + cell(x.label) + ' | ' + (function (d) { return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); })(new Date(x.ts)) + (x.fc ? T(' (실적 칸 예정일)', ' (forecast)') : '')
                       + ' | ' + (dd >= 0 ? 'D-' + dd : 'D+' + (-dd)) + ' | ' + (x.p || '-') + ' / ' + (x.a || '-') + ' |');
            });
            if (rows.length > 60) L.push('', T('… 외 ' + (rows.length - 60) + '건', '… ' + (rows.length - 60) + ' more'));
        }
        if (noMs.length) L.push('', T('ℹ️ 마일스톤 계획이 비어 있는 프로젝트 ' + noMs.length + '개: ', 'ℹ️ No plan: ') + noMs.slice(0, 12).map(cell).join(', ') + (noMs.length > 12 ? T(' 외 ' + (noMs.length - 12), ' +' + (noMs.length - 12)) : ''));
        if (odd.length) L.push('', T('⚠️ 10년 넘게 남은 계획 날짜(자리 채움 값으로 보임)가 있어 뺐습니다: ', '⚠️ Skipped far-future placeholder dates: ') + odd.map(cell).join(', '));
        if (note) L.push('', note);
        L.push('', T('_(프로젝트 개요 ▸ 마일스톤에서 바로 읽었습니다 — AI 호출 0회)_', '_(Read from Summary ▸ Milestones — no AI call.)_'));
        return L.join('\n');
    }
    window._qaMilestoneAnswer = function (parsed, now, srcs, note) {
        srcs = srcs && srcs.length ? srcs : [openSrc()];
        if ((srcs.length > 4 || (parsed && (parsed.period || parsed.overdue))) && !(parsed && parsed.remain)) return msCompact(parsed || {}, now, srcs, note);
        var L = [];
        srcs.forEach(function (s, i) { if (i) L.push('', '---', ''); L = L.concat(msOne(s, parsed, now)); });
        if (note) L.push('', note);
        L.push('', T('_(프로젝트 개요 ▸ 마일스톤에서 바로 읽었습니다 — AI 호출 0회)_', '_(Read from Summary ▸ Milestones — no AI call.)_'));
        return L.join('\n');
    };

    // 🧭 [2026-12-07 실측] "다음 마일스톤까지 남은 일 중 우선순위 높은 거 3개 골라줘" — 고르는 질문이라 AI 로 넘겼더니 JIRA 만 봤다.
    //    AI 도구 루프가 읽을 수 있게 같은 마일스톤·남은 업무 표를 도구로 연다(js/40 qa_next_milestone, 읽기만).
    window._qaNextMilestoneTool = async function (args) {
        var q = String((args && args.q) || '');
        if (window.QA_GANTT_DATES.mine.test(q)) await ensureMine();
        var got = await sourcesFor(q);
        return { summary: window._qaMilestoneAnswer({ remain: true, mine: window.QA_GANTT_DATES.mine.test(q) }, new Date(), got.srcs, got.note) };
    };

    // 🙋 [2026-12-07 실측] "이번 주 내 업무 중 오늘 먼저 해야 할 일 추천해줘" — AI 가 마일스톤 도구를 골라 **프로젝트 전체** 업무 3건을
    //    추천했다(내 업무로 거르지 않음). 고르는 건 AI 에 맡기되, 고를 재료는 코드가 **내 업무만** 모아 준다(js/40 qa_my_tasks).
    //    재료 = 내 리프 업무 중 끝나지 않은 것: 지연(마감 지남) · 막힌 일 · 그 기간 마감 · 그 기간 시작. 메일 행은 지연·마감 규칙대로 뺀다.
    window._qaMyTasksTool = async function (args) {
        var P = window.QA_GANTT_DATES, q = String((args && args.q) || '');
        // "이번 주 내 업무 중 오늘 먼저 할 일" — 고를 범위는 넓은 쪽(이번 주), '오늘' 은 고르는 기준이다
        var hits = P.periods.filter(function (p) { return p.re.test(q); });
        var per = hits.find(function (p) { return !/^(today|tomorrow|yesterday)$/.test(p.id); }) || hits[0]
               || P.periods.find(function (p) { return p.id === 'thisweek'; });
        await ensureMine();
        var got = await mineSourcesFor(q), now = new Date();
        var groups = [
            { id: 'late', ko: '지연(마감 지남)', parsed: { kind: { id: 'late' }, period: null, mine: true } },
            { id: 'blocked', ko: '막힌 일', parsed: { kind: { id: 'blocked' }, period: null, mine: true } },
            { id: 'due', ko: per.ko + ' 마감', parsed: { kind: { id: 'due' }, period: per, mine: true } },
            { id: 'start', ko: per.ko + ' 시작', parsed: { kind: { id: 'start' }, period: per, mine: true } }
        ];
        // [2026-12-28 실측] 프로젝트가 열 개면 앞의 세 개에서 결과가 잘려 그것만 보고 답했다 → 맨 앞에 프로젝트별 건수를 싣고, 많을수록 한 프로젝트에서 보여 주는 줄을 줄인다
        var L = [], total = 0, seen = {}, SUM = [], cap9 = got.srcs.length > 6 ? 4 : got.srcs.length > 3 ? 7 : 15;
        got.srcs.forEach(function (src) {
            var multi = got.srcs.length > 1, cnt9 = [], names9 = {};
            L.push('🙋 **' + cell(src.label) + '** ' + T('내 업무(끝나지 않은 것)', 'my open tasks') + ' — ' + per.ko + ' 기준');
            groups.forEach(function (g) {
                var rows = window._qaGanttDatesPick(g.parsed, now, src).rows.filter(function (x) {
                    var k = (multi ? src.label + '|' : '') + x.g;
                    if (x.done || seen[k]) return false;
                    var jr9 = (((src.gd || [])[x.g] || {})._mailRaw || {}).sender || ''; if (/\(JIRA\)/i.test(jr9) && /종결|닫힘|닫혔|클로즈|closed?\b|fixed/i.test(String(x.name))) return false;   // 닫혔다는 JIRA 알림은 할 일이 아니다
                    seen[k] = 1; return true;
                });
                // 'DISPLAY MODULE*' 처럼 이름만 있는 일정 틀 줄을 이번 주 할 일로 적었다(2026-12-29 실측) → 건수만 알린다
                var tm9 = rows.filter(function (x) { var rw = (src.gd || [])[x.g] || {}; return /\*\s*$/.test(String(x.name)) && !(window._ganttRowIsMail && window._ganttRowIsMail(rw, src.ci || {})) && !String(rw[(src.ci || {}).content] || '').trim(); });
                if (tm9.length) { rows = rows.filter(function (x) { return tm9.indexOf(x) < 0; }); L.push('', '[' + g.ko + ' — 이름만 있는 일정 틀 ' + tm9.length + '건] 새 프로젝트를 만들 때 생긴 줄이라 할 일로 적지 마라'); }
                if (!rows.length) return;
                total += rows.length; 
                // [2026-12-28 실측] 간트에는 할 일인데 글에 문제가 적혔을 뿐인 줄까지 "막힌 일" 이라 말했다 → 건수와 이름을 나눈다
                var soft9 = g.id === 'blocked' ? rows.filter(function (x) { return / — ⚠️ /.test(String(x.name)); }) : [], hard9 = rows.length - soft9.length;
                if (soft9.length) rows = rows.filter(function (x) { return soft9.indexOf(x) < 0; }).concat(soft9);
                var gk9 = soft9.length ? (hard9 ? g.ko + ' ' + hard9 + ' · ' : '') + '글에 문제가 적힌 할 일 ' + soft9.length : g.ko + ' ' + rows.length;
                cnt9.push(gk9); if (g.id === 'late') rows.forEach(function (x) { names9[cell(x.name).slice(0, 30)] = 1; });
                L.push('', soft9.length ? '[' + gk9 + '건] ⚠️ 가 붙은 줄은 간트 상태가 막힌 일이 아니다 — "막힌 일" 이라 부르지 말고 문제가 적힌 할 일이라고 하라' : '[' + g.ko + '] ' + rows.length + T('건', ''));
                rows.slice(0, cap9).forEach(function (x) {
                    var stLabel = window._ganttStatusLabel ? window._ganttStatusLabel(x.status) : x.status;
                    var rw = (src.gd || [])[x.g] || {}, ml = window._ganttRowIsMail && window._ganttRowIsMail(rw, src.ci || {}), nw = ml && window._qaLaterNews ? (src._later9 = src._later9 || window._qaLaterNews(src.gd, src.ci, src.open))(rw) : '';
                    // [2026-12-28 실측] 이미 닫힌 일의 메일을 '마감 지남' 이라며 첫째로 꼽았다 — 메일 줄은 받은 날만 적고 뒤 소식을 붙인다
                    L.push('- ' + (src.open ? '#G' + x.g + ' ' : '') + cell(x.name).slice(0, 70) + ' (' + (ml ? '메일 받은 날 ' + ymd(x.start) + ', 기한 아님' : '시작 ' + ymd(x.start) + ' · 마감 ' + ymd(x.end))
                           + (stLabel ? ' · ' + cell(stLabel) : '') + (x.who ? ' · ' + cell(x.who) : '') + ')' + (nw ? ' ▶ ' + cell(nw).slice(0, 220) : ''));
                });
                if (rows.length > cap9) L.push(T('- … 외 ' + (rows.length - cap9) + '건', '- … ' + (rows.length - cap9) + ' more'));
            });
            if (multi) SUM.push('- ' + cell(src.label) + ': ' + (cnt9.join(' · ') || '없음'));
        });
        if (SUM.length) L.unshift('📋 ' + T('내 업무가 있는 프로젝트 ' + SUM.length + '개 — 건수(아래에는 프로젝트마다 앞의 몇 줄만 있다. 답할 때 이 목록 전부를 보고 말하라)', SUM.length + ' projects'), SUM.join('\n'), T('지연이 수십 건인데 이름이 단계 이름(INITIAL SPEC·Q&A·APPROVAL·P.O 등)뿐이면 처음 만든 일정 틀을 안 닫은 것일 수 있다 — 늦은 일이라 단정하지 말고 그렇게 적어라.', ''), '');
        if (!total) L.push('', T('내 담당으로 잡힌 끝나지 않은 업무가 없습니다(간트 담당 구분 → 프로젝트 멤버 기준). 다른 사람 업무를 추천하지 말고 그렇게 답하라.',
                                 'No open tasks assigned to me.'));
        if (got.note) L.push('', got.note);
        return { summary: L.join('\n'), count: total };
    };

    // 📧 [2026-12-08 실측] "SHUFFLER 4.3 프로젝트 최근 메일 3개 요약해줘" 가 그룹웨어 메일함 하루치 27건을 통째로 요약했다(그 프로젝트 메일은 1건만 섞임).
    //    프로젝트 이름이 걸린 메일 요약·목록 질문은 그 프로젝트 간트에 들어온 메일 업무에서 답한다(AI 0회, 읽기만). 메일함 말이 있으면 옛 경로.
    window.QA_PROJECT_MAIL = window.QA_PROJECT_MAIL || {
        // [2026-12-10 실측] "STELLAR 어제 들어온 메일 뭐 있어" 가 그룹웨어 메일함으로 갔다 — 오늘·어제도 기간 말로(‘받은 메일’ 은 not 이 메일함으로 보낸다)
        re: /(최근|요즘|최신|마지막|지난|이번\s*주|이번\s*달|오늘|금일|어제|그제).{0,12}메일|메일.{0,12}(요약|정리|보여|목록|몇\s*개|\d+\s*(개|건|통))|메일\s*(중에|중|가운데|에서).{1,30}(관련|내용|얘기|건|알려|정리|요약|뭐)/,
        // 🔎 [2026-12-10 실측] "STELLAR 메일 중에 UL 인증 관련 최근 내용" 이 그룹웨어 메일함 전체(ZITRO 등 남의 메일)를 뒤졌다 —
        //    '메일 중에 <주제>' 면 그 프로젝트 간트 메일 중 주제 말이 **모두** 든 메일만. 주제 말에서 빼는 말(데이터)
        topicStop: /^(몇|몇건|몇개|몇통|건이야|개야|통이야|건인지|건이나|불량|이슈|문제|건|메일|중에|중|가운데|에서|들어온|받은|온|요청사항|요청|요구사항|사항|관련|관련된|최근|요즘|최신|내용|얘기|건|알려|알려줘|정리|정리해줘|요약|요약해줘|뭐|뭐야|있어|좀|줘|해줘|보여|보여줘|프로젝트|이번|지난|주|달|고객|외부|사외)$/,
        not: /그룹웨어|메일함|받은\s*편지|안\s*읽|읽지\s*않|오늘\s*받은|어제\s*받은|보낸\s*메일|답장|회신|전달|초안|써\s*줘|작성|발송|보내/,
        defN: 5, maxN: 20,
        topicSyn: { '바뀐': ['변경', '바뀌', '바꿔', '변동', '연기', '조정', '앞당', '늦춰', '지연', 'change', 'delay', 'reschedule', 'postpone'], '바뀌': ['변경', '변동', '연기', '조정', 'change'],
                    '변경': ['바뀐', '바뀌', '변동', 'change'], '일정': ['스케줄', 'schedule', '납기', '날짜', 'eta', 'etd'], '지연': ['delay', '늦어', '연기'], '견적': ['quotation', 'quote', 'rfq'] },
        // 👥 [2026-12-10 실측] "STELLAR 최근 고객 메일 요약해줘" 가 사내 메일(최종석→조일국 등)까지 5통을 냈다 — 이 말이면 보낸 사람이 사외인 메일만
        extRe: /고객|바이어|외부|사외|customer|buyer/i,
        selfDomains: ['kortek.co.kr', 'kortek.com'],
        // 🏢 [2026-12-14 실측] "STELLAR 이번 달 메일 업무 중 고객사(LNW)가 보낸 것만" — 사외 메일 전부(협력사 아크로비젼·UL 포함)를 냈다.
        //    '고객(사)이/가 보낸 · 고객사 메일만' 이면 보낸 사람 도메인이 고객사 이름(고객사 칸 '>' 앞)을 담은 것만. 이름과 도메인이 다른 고객은 여기 적는다(데이터)
        custRe: /고객사|고객\s*(이|가|측|쪽)|바이어|customer|buyer/i,
        custOnlyRe: /보낸|에서\s*온|발신|만\b|만\s|것만|메일만/,
        customerDomains: { }   // 예: { 'LNW': ['lightandwonder.com'] }
    };
    window._qaProjectMailParse = function (q) {
        var P = window.QA_PROJECT_MAIL;
        // ↩ [2026-12-11 실측] "STELLAR 이번 주 들어온 고객 메일 중 답장 안 한 것" — '답장' 이 not 에 걸려 답장용 도구로 가 10월 사내 메일 하나만 짚었다. 남은 것을 묻는 말이면 여기서
        var unrep = /(답장|회신|답)\s*(을|를)?\s*(안|못)\s*(한|했|된|보낸)|미회신|회신\s*(안|전)|답장\s*(안|전)/.test(q);
        // 📨 [2026-12-15 실측] "LANDMARK 고객사 이번 달 보낸 메일 몇 통이야" — '보낸 메일' 이 내 보낸메일함으로 가 내가 보낸 6통을 셌다. 보낸 쪽이 고객·협력사면 그쪽이 보낸 메일(사외 메일)이다
        var fromExt = /(고객|고객사|거래처|협력사|업체|바이어|customer|vendor|supplier)[^\n]{0,15}(보낸|보내온|보내\s*온)\s*메일/i.test(q);
        var qNot = fromExt ? q.replace(/(보낸|보내온|보내\s*온)\s*메일/g, '메일') : q;
        if (!P.re.test(qNot) || (P.not.test(qNot) && !unrep)) return null;
        // 🔥 [2026-12-11 실측] "STELLAR 이번 주 들어온 메일 중 가장 급한 것" — '가장 급한' 을 주제로 읽어 56통 중 0통이라 답했다. 고르기·판단을 묻는 말은 AI 가(메일 목록은 미리 조회로 받는다)
        // ↩ 단 '답 안 한 것' 은 회신 확인을 코드가 해야 하니 그대로 두고, '가장 오래' 면 오래된 순으로 하나(실측: 이 가드에 막혀 회신 확인 없이 받은편지함 첫 메일을 답했다)
        var oldest = /(가장|제일)\s*오래/.test(q);
        if (!(unrep && (oldest || !/급한|급하|중요|위험|심각/.test(q))) && /가장|제일|급한|급하|중요한|중요도|우선|위험한|심각/.test(q)) return null;
        var m = q.match(/(\d{1,2})\s*(개|건|통)/);
        var topic = [], tm = /메일\s*(중에|중|가운데|에서)\s*(.+)$/.exec(q);
        // [2026-12-11 실측] "STELLAR 비포장 진동 불량 관련 메일 요약" — 주제를 못 읽고 최근 메일 5통(JIRA 알림)을 냈다. '<주제> 관련 메일' 도 주제로
        if (!tm) { var tm2 = /^(.+?)\s*(관련|에\s*대한|건)\s*메일/.exec(q); if (tm2) tm = [null, '', tm2[1].replace(/[A-Za-z][A-Za-z0-9.]{3,}|\d+(\.\d)?["”]?/g, ' ').replace(/(최근|요즘|지난\s*주|이번\s*주|이번\s*달|지난\s*달|오늘|어제)/g, ' ')]; }
        if (tm) tm[2].replace(/[?？!.,~·"'()]/g, ' ').split(/\s+/).forEach(function (w) {
            var w2 = w.replace(/(에서|으로|로|과|와|의|을|를|이|가|은|는|도|만)$/, ''); if (w2.length < 2 && !/^[A-Za-z0-9]{2,}$/.test(w)) w2 = w;
            w2 = w2.toLowerCase();
            // [2026-12-15 실측] "STELLAR 메일 중 ESD 관련 최근 3통" — '3통' 이 주제가 돼 0통. 개수 말(3통·5개·10건)은 주제가 아니다
            if (/^\d+(통|개|건|가지)$/.test(w2)) return;
            if (w2 && (w2.length >= 2) && !(P.topicStop || /^$/).test(w2) && topic.indexOf(w2) < 0) topic.push(w2);
        });
        // 📅 [2026-12-10 실측] "STELLAR 이번 주 들어온 메일 중 고객 요청사항" 이 11/17·9/14 메일을 냈다 — 기간 말이 있으면 메일 날짜가 그 기간인 것만
        var per = (window.QA_GANTT_DATES.periods || []).find(function (x) { return x.re.test(q); }) || null;
        if (!per && /지난\s*달|전\s*달|저번\s*달|last\s*month/i.test(q)) per = { id: 'lastmonth', ko: '지난달' };
        // 🔢 [2026-12-10 실측] "OBSIDIAN 27 이번 주 메일 몇 통 왔어" — 머리가 "메일 5통 (그 기간 8통 …)" 이라 답이 5인지 8인지 헷갈렸다. 개수를 묻으면 다 보여 준다(상한 maxN)
        var askCount = /몇\s*(통|개|건)|how\s*many/i.test(q);
        if (unrep) topic = topic.filter(function (w) { return !/^(답장|회신|답|안|못|한|했|된|것|거|미회신|보낸|안한|못한|가장|제일|오래|오래된|오래한)$/.test(w); });
        // 📊 [2026-12-11 실측] "STELLAR 지난달 대비 이번 달 메일 업무 늘었어?" — 이번 달 메일 목록 20통을 늘어놓고 비교는 안 했다. 비교 말이면 두 기간 개수를 나란히
        var cmp = /대비|비교|늘었|줄었|많아졌|적어졌|증가|감소|차이/.test(q) ? (/주/.test(q) && !/달|월/.test(q) ? 'week' : 'month') : '';
        return { oldest: oldest && unrep, compare: cmp, n: (askCount || (per && !m) || unrep) ? P.maxN : Math.min(P.maxN, m ? +m[1] : P.defN), count: askCount, ext: !!(P.extRe && P.extRe.test(q)), cust: !!(P.custRe && P.custRe.test(q) && P.custOnlyRe && P.custOnlyRe.test(q)), topic: topic, period: per, unreplied: unrep };
    };
    window._qaProjectMailAnswer = function (pp, srcs, note, q) {
        var L = [], skipped = [];
        // [2026-12-08 실측] "SHUFFLER 4.3" 이 여러 제품을 담은 'GAME 시제품_26년' 파일 둘에 걸려 남의 메일(CoC·PE)이 섞였다
        //   → 프로젝트 이름에 없는 질문 낱말(SHUFFLER)은 메일 제목·내용에 있어야 그 메일로 친다
        var qWords = (String(q || '').match(/[A-Za-z][A-Za-z0-9]{3,}/g) || []).map(function (w) { return w.toLowerCase(); }).filter(function (w) { return !QA_PROJ_STOP.test(w.toUpperCase()); });
        (srcs || []).forEach(function (src) {
            var need = qWords.filter(function (w) { return String(src.label || '').toLowerCase().indexOf(w) < 0; });
            var gd = src.gd || [], ci = src.ci || {}, by = {};
            // ↩ 우리 회사가 보낸 메일(제목을 RE·FW 떼고 맞춤)의 가장 늦은 날 — '답장 안 한 것' 은 그보다 늦게 온 사외 메일
            var normS = function (x) { x = String(x || '').toLowerCase(); for (var k = 0; k < 6; k++) x = x.replace(/^\s*(re|fw|fwd|답장|회신|전달|trả lời|回复|转发|aw|wg)\s*[:：]\s*/i, ''); return x.replace(/\s+/g, ' ').trim(); };
            var ours = {};
            if (pp.unreplied) for (var oi = 0; oi < gd.length; oi++) {
                var orow = gd[oi]; if (!orow || !orow._mailRaw) continue;
                var odm = (String(orow._mailRaw.sender || '').match(/@([A-Za-z0-9.-]+)/) || [])[1];
                if (!odm || (window.QA_PROJECT_MAIL.selfDomains || []).indexOf(odm.toLowerCase()) < 0) continue;
                var od = new Date(String(orow._mailRaw.date || '').replace(' ', 'T')).getTime(), ok = normS(orow._mailRaw.subject);
                if (ok && od && (!ours[ok] || od > ours[ok])) ours[ok] = od;
            }
            var allN0 = 0;
            for (var i = 0; i < gd.length; i++) {
                var row = gd[i];
                if (!row || !Array.isArray(row)) continue;
                var content = ci.content >= 0 ? row[ci.content] : '';
                var mc = window._mailContentParse ? window._mailContentParse(content) : null;
                if (!mc || !mc.isMail) continue;
                allN0++;
                var mr = row._mailRaw || {};
                if (pp.unreplied && (mr.approval || /^\s*\[결재\]/.test(rowName(row, ci)))) continue;   // 결재 문서는 답장할 메일이 아니다(실측: 내 기안이 '답 안 한 메일' 로 나왔다)
                if (pp.ext) {   // 사외 메일만 — 보낸 사람 주소 도메인이 우리 회사면 뺀다(주소를 모르면 판단 못 하니 뺀다)
                    var dm = (String(mr.sender || mc.from || '').match(/@([A-Za-z0-9.-]+)/) || [])[1];
                    if (!dm || (window.QA_PROJECT_MAIL.selfDomains || []).indexOf(dm.toLowerCase()) >= 0) continue;
                    if (pp.cust) {   // 고객사가 보낸 것만 — 도메인에 고객사 이름이 들었거나 데이터(customerDomains)에 적힌 도메인
                        var pmC = src.open ? (window.projectMeta || {}) : (src.meta || {});
                        var cuN = String(pmC.고객사 || '').split('>')[0].trim(), cuT = cuN.toLowerCase().replace(/[^a-z0-9]/g, '');
                        var cuD = ((window.QA_PROJECT_MAIL.customerDomains || {})[cuN] || []).map(function (x) { return String(x).toLowerCase(); });
                        var dml = dm.toLowerCase();
                        if (!((cuT.length >= 2 && dml.replace(/[^a-z0-9]/g, '').indexOf(cuT) >= 0) || cuD.indexOf(dml) >= 0)) continue;
                    }
                }
                if (need.length) { var hay = (String(content) + ' ' + (mr.subject || '')).toLowerCase(); if (!need.every(function (w) { return hay.indexOf(w) >= 0; })) continue; }
                if (pp.topic && pp.topic.length) {   // 주제 말이 모두 든 메일만 — 3글자 이하 영문은 낱말 경계로('UL' 이 'SCHEDULE' 에 안 걸리게)
                    var th = (String(content) + ' ' + (mr.subject || '') + ' ' + String(mr.body2000 || '')).toLowerCase();
                    // [2026-12-15 실측] "STELLAR 이번 주 고객 메일 중 일정 바뀐 내용" — 메일엔 '바뀐' 대신 변경·연기·조정이라 써서 0통. 같은 뜻 말은 QA_PROJECT_MAIL.topicSyn(데이터)
                    var TS = window.QA_PROJECT_MAIL.topicSyn || {};
                    if (!pp.topic.every(function (w) { var alts = [w].concat(TS[w] || []); return alts.some(function (a) { return /^[a-z0-9]{1,3}$/.test(a) ? new RegExp('(^|[^a-z0-9])' + a + '([^a-z0-9]|$)').test(th) : th.indexOf(a) >= 0; }); })) continue;
                }
                var key = (window.mailKeyOf && mr && (mr.key || mr.subject)) ? window.mailKeyOf(mr) : (mc.source || String(content).split('\n')[0]);
                var d = window._psFactDate ? window._psFactDate(row, content, ci) : null;
                var g = by[key] = by[key] || { d: d, subj: mr.subject || mc.source.replace(/_[^_]*_?$/, '') || mc.core.slice(0, 60), from: mc.from || mr.sender || '', to: mc.to || '', core: mc.core, todo: mc.todo, issue: mc.issue, tasks: [] };
                if (d && (!g.d || d > g.d)) g.d = d;
                g.tasks.push((src.open ? '#G' + i + ' ' : '') + rowName(row, ci));
            }
            var arr = Object.keys(by).map(function (k) { return by[k]; }).sort(function (a, b) { return (b.d ? b.d.getTime() : 0) - (a.d ? a.d.getTime() : 0); });
            var repliedN = 0;
            var allN = arr.length, rg = null;
            if (pp.compare) {
                var tc = day0(new Date()), cur, prv;
                if (pp.compare === 'week') { cur = rangeOf('thisweek', tc); prv = rangeOf('lastweek', tc); }
                else { cur = [new Date(tc.getFullYear(), tc.getMonth(), 1), new Date(tc.getFullYear(), tc.getMonth() + 1, 0)]; prv = [new Date(tc.getFullYear(), tc.getMonth() - 1, 1), new Date(tc.getFullYear(), tc.getMonth(), 0)]; }
                var cnt = function (r2) { var mails = 0, tasks = 0; arr.forEach(function (g) { var x = g.d ? day0(g.d).getTime() : 0; if (x && x >= r2[0].getTime() && x <= r2[1].getTime()) { mails++; tasks += g.tasks.length; } }); return { m: mails, t: tasks }; };
                var cc = cnt(cur), cp = cnt(prv), lab = pp.compare === 'week' ? [T('이번 주', 'this week'), T('지난주', 'last week')] : [T('이번 달', 'this month'), T('지난달', 'last month')];
                var dl = cc.m - cp.m, elapsed = Math.round((tc.getTime() - cur[0].getTime()) / 86400000) + 1, span = Math.round((cur[1].getTime() - cur[0].getTime()) / 86400000) + 1;
                L.push('📊 **' + cell(src.label) + '** ' + lab[1] + ' ↔ ' + lab[0] + T(' 메일 비교', ' mail comparison'));
                L.push('| ' + T('기간', 'Period') + ' | ' + T('메일', 'Mails') + ' | ' + T('메일 업무', 'Mail tasks') + ' |');
                L.push('|---|---|---|');
                L.push('| ' + lab[1] + ' (' + ymd(prv[0].getTime()) + '~' + ymd(prv[1].getTime()) + ') | ' + cp.m + T('통', '') + ' | ' + cp.t + T('건', '') + ' |');
                L.push('| ' + lab[0] + ' (' + ymd(cur[0].getTime()) + '~' + ymd(tc.getTime()) + ') | ' + cc.m + T('통', '') + ' | ' + cc.t + T('건', '') + ' |');
                // 기간이 안 끝났으면 지금까지 개수가 아니라 같은 날수 대비 속도로 판정(11일째 93통 < 지난달 163통 이지만 속도로는 늘었다)
                var pace = elapsed < span ? Math.round(cc.m * span / elapsed) : cc.m, dp = pace - cp.m;
                L.push('▶ ' + (elapsed < span
                    ? T(lab[0] + ' ' + elapsed + '/' + span + '일째 ' + cc.m + '통 — 이 속도면 약 **' + pace + '통**으로 ' + lab[1] + '(' + cp.m + '통)보다 ' + (dp > 0 ? '**늘어날** 전망 (+' + dp + ')' : dp < 0 ? '**줄어들** 전망 (' + dp + ')' : '비슷할 전망'), 'pace ≈ ' + pace + ' vs ' + cp.m)
                    : (dl > 0 ? T('늘었습니다 (+' + dl + '통)', 'up +' + dl) : dl < 0 ? T('줄었습니다 (' + dl + '통)', 'down ' + dl) : T('같습니다', 'same'))));
                L.push('');
                return;
            }
            if (pp.period) {
                var t0 = day0(new Date());
                rg = pp.period.id === 'lastmonth' ? [new Date(t0.getFullYear(), t0.getMonth() - 1, 1), new Date(t0.getFullYear(), t0.getMonth(), 0)] : rangeOf(pp.period.id, t0);
                if (rg) arr = arr.filter(function (g) { var x = g.d ? day0(g.d).getTime() : 0; return x && x >= rg[0].getTime() && x <= rg[1].getTime(); });
            }
            if (pp.unreplied) arr = arr.filter(function (g) { var od = ours[normS(g.subj)]; var mine = od && g.d && od >= g.d.getTime(); if (mine) repliedN++; return !mine; });   // 기간으로 거른 뒤에 센다
            if (pp.oldest) { arr = arr.slice().reverse(); pp.n = 1; }   // '가장 오래 답 안 한 것' — 오래된 것 하나
            if (need.length && !arr.length) { skipped.push(src.label); return; }
            var rgTxt = rg ? pp.period.ko + ' (' + ymd(rg[0].getTime()) + (rg[0].getTime() !== rg[1].getTime() ? '~' + ymd(rg[1].getTime()) : '') + ') ' : '';
            L.push('📧 **' + cell(src.label) + '** ' + rgTxt + (pp.topic && pp.topic.length ? '"' + pp.topic.join(' ') + '" ' : '') + (pp.cust ? T('고객사가 보낸 ', 'from customer ') : pp.ext ? T('사외(고객·협력사) ', 'external ') : '') + T(rg ? '메일 ' : '최근 메일 ', 'recent mails ') + (rg && arr.length > pp.n ? arr.length + T('통 중 최신 ', ' — latest ') + pp.n : Math.min(pp.n, arr.length)) + T('통 (' + '간트에 들어온 메일 ' + allN + '통 중, ' + (pp.oldest ? '메일 날짜 오래된 순' : '메일 날짜 최신순') + ')', ' of ' + arr.length) + (src.open ? '' : T(' — 그 프로젝트 파일에서', ' — from its file')), '');
            if (pp.unreplied) L.push(T('↩ 우리 쪽(사내 주소) 회신이 간트에 없는 메일만 — 회신 확인된 ' + repliedN + '통은 뺐습니다(제목으로 맞춤, 간트에 안 들어온 회신은 모릅니다).', '↩ Only mails without our reply in the Gantt.'));
            if (pp.count && arr.length) L.push(T('▶ ' + (rg ? pp.period.ko + ' ' : '') + '메일 **' + arr.length + '통**' + (arr.length > pp.n ? ' (아래는 최신 ' + pp.n + '통)' : ''), '▶ ' + arr.length + ' mails'), '');
            if (!arr.length && !rg && pp.topic && pp.topic.length) L.push(T('"' + pp.topic.join(' ') + '" (같은 뜻 말 포함)이 든 메일이 없습니다(간트에 들어온 메일 ' + allN0 + '통 중).', 'No matching mails.'));
            else if (!arr.length) L.push(rg ? ((pp.topic && pp.topic.length) ? T('그 기간에 "' + pp.topic.join(' ') + '" (같은 뜻 말 포함)이 든 메일이 없습니다(간트에 들어온 메일 기준).', 'No matching mails in that period.') : T('그 기간 메일 날짜의 메일 업무가 없습니다(간트에 들어온 메일 기준).', 'No mails in that period.')) : T('이 프로젝트 간트에 들어온 메일 업무가 없습니다.', 'No mail tasks in this project.'));
            arr.slice(0, pp.n).forEach(function (g, j) {
                L.push((j + 1) + '. **' + cell(g.subj).slice(0, 90) + '** (' + (g.d ? ymd(g.d.getTime()) : T('날짜 없음', 'no date')) + (g.from ? ' · ' + cell(g.from) + (g.to ? '→' + cell(g.to) : '') : '') + ')');
                if (g.core) L.push('   - ' + T('핵심: ', 'Key: ') + cell(g.core).replace(/\n+/g, ' ').slice(0, 220));
                if (g.issue) L.push('   - ' + T('문제점: ', 'Issue: ') + cell(g.issue).replace(/\n+/g, ' ').slice(0, 160));
                if (g.todo) L.push('   - ' + T('할 일: ', 'To do: ') + cell(g.todo).replace(/\n+/g, ' ').slice(0, 160));
                L.push('   - ' + T('업무: ', 'Tasks: ') + g.tasks.slice(0, 4).map(function (t) { return cell(t).slice(0, 50); }).join(', ') + (g.tasks.length > 4 ? ' …+' + (g.tasks.length - 4) : ''));
            });
            L.push('');
        });
        if (skipped.length) L.push(T('ℹ️ 이름이 걸렸지만 그 말이 든 메일이 없는 프로젝트: ', 'ℹ️ Matched but no mail mentions it: ') + skipped.join(', '));
        if (note) L.push(note);
        L.push(T('※ 메일 분석이 간트에 넣은 내용입니다(그룹웨어 메일함 전체는 "그룹웨어 최근 메일" 로 물어 주세요).', '※ From mail analysis in the Gantt.'));
        return L.join('\n');
    };

    function msStagesOf(src) {
        var ms = src.ms || null;
        if (!ms && src.open) { var ctx = window._dgCollect ? window._dgCollect() : null; ms = ctx && ctx.milestones; }
        if (!ms && src.td) ms = msFromTabData(src.td);
        if (!ms) return [];
        return (window.DOC_MILESTONES || []).map(function (m) { return { label: m.label, plan: (ms.plan || {})[m.stage] || '', actual: (ms.actual || {})[m.stage] || '' }; });
    }
    window._qaMsStagesOf = msStagesOf;
    function render() { if (window._renderGanttQaMessages) { try { window._renderGanttQaMessages(); } catch (e) { /* 화면 없음 */ } } }
    function wrapQa() {
        var orig = window.sendGanttQaMessage;
        if (typeof orig !== 'function' || orig._gdWrapped) return false;
        window.sendGanttQaMessage = async function () {
            var input = document.getElementById('gantt-qa-input');
            var q = input ? input.value.trim() : '';
            var pmParsed = window._qaProjectMailParse(q);
            if (pmParsed) {
                var men0 = null;
                try { men0 = window._qaIsAllProjects(q) ? { all: true } : await window._qaProjMentioned(q); } catch (e) { men0 = null; }
                if (men0) {
                    // [2026-12-11 실측] "이번 주 메일 중 STELLAR 고객 요청 몇 건이야" — 주제어에 'stellar' 가 남아 0통. 프로젝트 고르기에 쓴 낱말은 주제에서 뺀다
                    if (pmParsed.topic && pmParsed.topic.length && men0.entries) {
                        var hay0 = men0.entries.map(function (e) { return String((e.file_name || '') + ' ' + (e.model || '') + ' ' + (e.customer || '')).toLowerCase(); }).join(' ');
                        pmParsed.topic = pmParsed.topic.filter(function (w) { return !(/^[a-z][a-z0-9.]{2,}$/.test(w) && hay0.indexOf(w) >= 0); });
                    }
                    var src0; try { src0 = await sourcesFor(q); } catch (e) { src0 = null; }
                    if (src0 && src0.srcs.length) {
                        var H0 = window._ganttQaHistory = window._ganttQaHistory || [];
                        if (window._ganttQaRecordQuestionFreq) { try { window._ganttQaRecordQuestionFreq(q); } catch (e) { /* 무시 */ } }
                        input.value = '';
                        H0.push({ role: 'user', text: q });
                        var t0; try { t0 = window._qaProjectMailAnswer(pmParsed, src0.srcs, src0.note, q); } catch (e) { t0 = '⚠️ ' + e.message; }
                        H0.push({ role: 'ai', text: t0, route: { cls: 'project', local: true } });
                        render(); if (input) input.focus();
                        return;
                    }
                }
            }
            var parsed = window._qaGanttDatesParse(q), msParsed = parsed ? null : window._qaMilestoneParse(q);
            // 🔎 [2026-12-11 실측] "STELLAR ESD 관련 업무 상태" — AI 가 낱말 검색 표를 버리고 "6건 모두 할 일" 한 줄로 끝냈다.
            //    '<낱말> 관련 업무 (상태·현황·목록…)' 이고 프로젝트 이름이 걸리면 표를 바로 보여 준다(AI 0회). 정리·요약·원인 같은 말은 AI 로(옛 경로)
            if (!parsed && !msParsed && /(회의록|minutes|미팅\s*노트)\s*(은|이|는)?\s*(있|뭐|목록|보여|알려|찾아|리스트)?[^정요분]{0,6}$/i.test(q) && !/정리|요약|분석|작성|써/.test(q)) q = q.replace(/\s*(은|이|는)?\s*(있어|있나|있니|뭐야|뭐|목록|보여\s*줘|알려\s*줘|찾아\s*줘|리스트)?\s*[?？]?\s*$/, '') + ' 관련 업무';
            if (!parsed && !msParsed && /관련(된)?\s*(업무|일|작업)\s*(들)?\s*(상태|현황|목록|리스트|뭐|뭐야|뭐\s*있|있어|보여|알려|찾아|전부|다)?\s*[?？]?\s*(줘|요)?\s*$/.test(q)
                && !/정리|요약|분석|원인|진행\s*상황|경과|설명|왜|어떻게|추가|등록|삭제|수정|바꿔|알람/.test(q)) {
                var menT = null; try { menT = window._qaIsAllProjects(q) ? { all: true } : await window._qaProjMentioned(q); } catch (e) { menT = null; }
                if (menT) {
                    var rT = null; try { rT = await window._qaTaskSearchTool({ q: q }); } catch (e) { rT = null; }
                    if (rT && rT.count > 0) {
                        var HT = window._ganttQaHistory = window._ganttQaHistory || [];
                        if (window._ganttQaRecordQuestionFreq) { try { window._ganttQaRecordQuestionFreq(q); } catch (e) { /* 무시 */ } }
                        input.value = '';
                        HT.push({ role: 'user', text: q });
                        HT.push({ role: 'ai', text: String(rT.summary).split('\n').filter(function (l) { return l.indexOf('[답할 때]') !== 0; }).join('\n')
                                  + '\n\n' + T('_(간트 업무 이름·상세내용에서 바로 찾았습니다 — AI 호출 0회. 흐름을 정리하려면 "… 진행 상황 정리해줘" 라고 물어 주세요.)_', '_(Found in Gantt tasks — no AI call.)_'),
                                  route: { cls: 'project', local: true } });
                        render(); if (input) input.focus();
                        return;
                    }
                }
            }
            // 📊 [2026-12-11 실측] "LNW 프로젝트 중 이번 주 마감 업무 가장 많은 프로젝트" — AI 가 비교 표를 다시 쓰며 순서를 틀렸다(4건보다 3건을 '가장 많다').
            //    '<여러 프로젝트> 중 … 가장 많은/적은/높은/낮은 프로젝트' · '프로젝트별 … 건수/몇' 은 비교 표를 바로 보여 준다(AI 0회). 이유·분석·정리 같은 말은 AI 로
            if (/(프로젝트|플젝)\s*(들\s*)?(중|중에서|가운데)[^?？]*(가장|제일)\s*(많|적|높|낮|큰|작)|(프로젝트|플젝)\s*별[^?？]*(건수|몇|비교|순위|현황)/.test(q)
                && !/왜|이유|원인|분석|정리|요약|설명|어떻게|대책|추천/.test(q) && window._qaProjectsCompareTool) {
                var rC = null; try { rC = await window._qaProjectsCompareTool({ q: q }); } catch (e) { rC = null; }
                if (rC && rC.count > 1) {
                    var HC = window._ganttQaHistory = window._ganttQaHistory || [];
                    if (window._ganttQaRecordQuestionFreq) { try { window._ganttQaRecordQuestionFreq(q); } catch (e) { /* 무시 */ } }
                    input.value = '';
                    HC.push({ role: 'user', text: q });
                    HC.push({ role: 'ai', text: String(rC.summary) + '\n\n' + T('💡 이어서: "그 중 첫 번째 프로젝트 이번 주 마감 업무" · "<프로젝트> 지연 업무" 처럼 물을 수 있습니다.\n_(프로젝트 파일에서 바로 셌습니다 — AI 호출 0회)_', '_(Counted from project files — no AI call.)_'),
                              route: { cls: 'project', local: true } });
                    (rC.visual || []).forEach(function (v) { if (v && v.html && window._qaPushVisual) window._qaPushVisual(v.html); });
                    render(); if (input) input.focus();
                    return;
                }
            }
            if (!parsed && !msParsed) return orig.apply(this, arguments);
            if (parsed && parsed.kind && parsed.kind.needProject && !window._qaIsAllProjects(q)) {
                var menS = null; try { menS = await window._qaProjMentioned(q); } catch (e) { menS = null; }
                if (!menS && !/(이\s*프로젝트|간트|업무)/.test(q)) return orig.apply(this, arguments);   // 사람 일정·회의는 그룹웨어로
            }
            var H = window._ganttQaHistory = window._ganttQaHistory || [];
            var self = this, args = arguments;
            var src;
            if (parsed && (parsed.mine || parsed.person)) await ensureMine();
            // [2026-12-14 실측] "이번 달 내 프로젝트 지연 업무 몇 개야" 가 열린 STELLAR 하나만 셌다 — '내 프로젝트' 는 내가 PM·멤버인 프로젝트 전부(업무는 내 것으로 좁히지 않음)
            var myProjQ = /내\s*(가\s*)?(맡은\s*)?(프로젝트|플젝)|나의\s*프로젝트|내가\s*맡은\s*프로젝트/.test(q);
            try { src = await ((parsed && parsed.mine) || myProjQ ? mineSourcesFor(q) : (parsed && parsed.person) ? mineSourcesFor(q, parsed.person) : sourcesFor(q)); } catch (e) { src = { srcs: [openSrc()], note: '' }; }
            // ⏰ 지난 마일스톤을 묻고 프로젝트 이름이 없으면 진행 중 프로젝트 전부를 본다(열린 것 하나만 보면 '있는 프로젝트' 질문에 답이 안 된다)
            if (msParsed && msParsed.overdue && !window._qaIsAllProjects(q)) {
                var menO = null; try { menO = await window._qaProjMentioned(q); } catch (e) { menO = null; }
                if (!menO && !window._ganttQaTargetProject) { try { src = await allSourcesFor(q); } catch (e) { /* 그대로 */ } }
            }
            // 찾을 말에서 프로젝트 이름(OBSIDIAN)·인치 숫자는 뺀다 — 그건 어느 프로젝트를 볼지에 이미 썼다
            if (parsed && parsed.kw && parsed.kw.length) {
                var menK = null; try { menK = await window._qaProjMentioned(q); } catch (e) { menK = null; }
                var pw = (menK && menK.words) || [];
                // 'AMUSNET>55FLAT>MVD' 처럼 '>' 로 이은 프로젝트 이름(앞 답 표의 줄) — 조각 하나라도 프로젝트 이름이면 통째로 뺀다
                var isProjTok = function (w) { var u = String(w).toUpperCase(); return />/.test(u) && ((menK && menK.entries && menK.entries.length) || u.split('>').some(function (x) { x = x.trim(); return x && pw.some(function (p) { return p === x || x.indexOf(p) >= 0; }); })); };
                // 'AMUSNET_FLAT_' 처럼 잘린 파일 이름 — 잡힌 프로젝트 파일 이름 안에 그대로 들면 뺀다
                var entHay = ((menK && menK.entries) || []).map(function (e) { return String((e.file_name || '') + ' ' + (e.model || '') + ' ' + (e.customer || '')).toUpperCase(); }).join(' ');
                // [2026-12-15 실측] "KGI 75 이번 달 지연 업무" — 파일 이름(KGI_75.0)으로 프로젝트를 잡았지만 words 가 비어 'KGI' 가 찾을 말로 남아 0건 → AI 로 샜다.
                //   잡힌 프로젝트 파일 이름·모델·고객사 안에 낱말 그대로(앞뒤가 글자 아님) 든 영문·숫자 낱말은 뺀다
                var inEntWord = function (w) { var u = String(w).toUpperCase(); return /^[A-Z0-9][A-Z0-9.\-]*$/.test(u) && /[A-Z]/.test(u) && new RegExp('(^|[^A-Z0-9])' + u.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '([^A-Z0-9]|$)').test(entHay); };
                var inEnt = function (w) { var u = String(w).toUpperCase().replace(/[_.]+$/, ''); return u.length >= 4 && /[_>]/.test(String(w)) && entHay.indexOf(u) >= 0; };
                // [2026-12-15 실측] "AMUSNET 55FLAT 오늘 시작한 업무" — 프로젝트 낱말은 'FLAT' 인데 '55FLAT' 이 찾을 말로 남아 0건 → AI 로 샜다. 인치 숫자를 붙인 프로젝트 낱말도 뺀다
                var inchProj = function (w) { var u = String(w).toUpperCase(), m = /^(\d{2,3}(\.\d)?)([A-Z][A-Z0-9]*)$|^([A-Z][A-Z0-9]*?)(\d{2,3}(\.\d)?)$/.exec(u); return !!m && pw.indexOf(m[3] || m[4]) >= 0; };
                parsed.kw = parsed.kw.filter(function (w) { return pw.indexOf(String(w).toUpperCase()) < 0 && !inchProj(w) && !inEntWord(w) && !isProjTok(w) && !inEnt(w) && !/^\d{1,3}(\.\d)?["”]?$/.test(w) && !window._qaIsAllProjects(w); });
            }
            // 🗂 [2026-12-21 실측] 열린 프로젝트가 없으면(폰·텔레그램·새 탭) "다음 주 마감 업무 몇 건" 이 앱 자료 찾기로 빠졌다 → 내 프로젝트 전부로
            if ((!src.srcs.length || (src.srcs.length === 1 && src.srcs[0].open && (src.srcs[0].gd || []).length < 2 && !window.currentDriveFileId)) && !window.currentDriveFileId && parsed) {
                try { var srcM = await mineSourcesFor(q); if (srcM && srcM.srcs && srcM.srcs.length) { src = srcM; src.note = (src.note ? src.note + ' ' : '') + T('(열린 프로젝트가 없어 내가 맡은 프로젝트 전부로 봤습니다)', '(No project open — looked at all my projects)'); } } catch (e) { /* 옛 경로로 */ }
            }
            // 열린 프로젝트도, 이름이 걸린 프로젝트도 없으면 옛 경로로
            if (!src.srcs.length || (src.srcs.length === 1 && src.srcs[0].open && (src.srcs[0].gd || []).length < 2 && !window.currentDriveFileId)) {
                return orig.apply(self, args);
            }
            var text;
            try { text = msParsed ? window._qaMilestoneAnswer(msParsed, null, src.srcs, src.note) : window._qaGanttDatesAnswer(parsed, null, src.srcs, src.note); }
            catch (e) { text = '⚠️ ' + T('간트에서 읽지 못했습니다: ', 'Could not read the Gantt: ') + e.message; }
            // 👔 [2026-12-14 실측] "INTRALOT 32 PM 누구고 다음 마일스톤 언제야" — 마일스톤만 답하고 PM 은 빠졌다. 같이 물었으면 그 프로젝트 PM 을 앞에 붙인다
            if (msParsed && /\bPM\b|담당자|총괄|누구/i.test(q)) {
                try {
                    var pmL = src.srcs.map(function (s3) { var pmN = String(((s3.meta || {}).프로젝트담당자) || '').trim(); return '👔 ' + T('PM', 'PM') + ' — ' + (s3.label || '') + ': **' + (pmN || T('(비어 있음 — 프로젝트 개요 ▸ 멤버)', '(empty)')) + '**'; });
                    if (pmL.length) text = pmL.join('\n') + '\n\n' + text;
                } catch (e3) { /* 덧붙임 */ }
            }

            // 🔁 [2026-12-11 실측] "STELLAR 결정·요청 대기 중인 것 중에 고객 회신 필요한 것" — '고객 회신 필요한' 을 업무 글자로 찾아 0건.
            //    찾을 말을 붙였는데 0건이면 낱말 찾기가 너무 좁은 것 — AI(도구로 같은 목록을 읽고 뜻으로 거른다)에 넘긴다
            if (parsed && parsed.kw && parsed.kw.length && /간트에 해당하는 업무가 없습니다|No matching tasks/.test(String(text || ''))) return orig.apply(this, args);
            // ✅ [2026-12-14 실측] "SHUFFLER 4.3 지난주 한 일 정리해줘" — 간트에서 '완료' 로 닫은 업무만 세어 0건(완료는 리프의 3% 남짓).
            //    0건이면 그 기간에 걸친 업무(메일에서 들어온 일 포함 — 그 기간에 실제로 있었던 일)를 대신 보여 주고 그렇다고 밝힌다
            if (parsed && !msParsed && parsed.kind && parsed.kind.id === 'done' && parsed.period && /간트에 해당하는 업무가 없습니다|No matching tasks/.test(String(text || ''))) {
                try {
                    var pAlt = Object.assign({}, parsed, { kind: { id: 'span', ko: T('진행', 'in progress'), en: 'In progress' }, withMail: true, open: false });
                    var alt = window._qaGanttDatesAnswer(pAlt, null, src.srcs, src.note);
                    if (alt && !/간트에 해당하는 업무가 없습니다|No matching tasks/.test(alt))
                        text = T('ℹ️ 이 기간에 간트에서 **완료**로 닫은 업무는 0건이라, 그 기간에 있었던 업무(메일에서 들어온 일 포함)를 대신 보여 드립니다.\n\n', 'ℹ️ No tasks closed as Done in this period — showing tasks active in it (including mail-derived).\n\n') + alt;
                } catch (e2) { /* 원래 답 그대로 */ }
            }
            // 🙋 [2026-12-28 실측] "○○○ 이번 주 업무" 에 간트 0건이라고만 했다 — 그 사람이 메일로 부탁받고 아직 답하지 않은 일은 7건 있었다 → 같이 보여 준다
            if (parsed && !msParsed && !parsed.fresh && window._qaPersonPend && /간트에 해당하는 업무가 없습니다/.test(String(text || ''))) {
                try {
                    var pn9 = (window._dailyRoster ? window._dailyRoster() : []).filter(function (r9) { return r9 && String(r9.name || '').length >= 3 && q.indexOf(r9.name) >= 0; }).map(function (r9) { return r9.name; });
                    if (pn9.length === 1) { window._qaPolishDepth = (window._qaPolishDepth || 0) + 1; var pd9 = ''; try { pd9 = await window._qaPersonPend(pn9[0] + '한테 남은 일'); } finally { window._qaPolishDepth--; } if (/없는 것\*\* [1-9]/.test(String(pd9 || ''))) { window._qaFuNote = null; text = pd9.replace(/\n\n_\(앱에 적힌[^\n]*\)_\s*$/, '') + '\n\n---\n간트에 그 기간으로 잡힌 업무는 0건입니다. 위는 메일에서 찾은 남은 일입니다.\n\n_(앱에 적힌 것 그대로 — AI 호출 0회)_'; } }
                } catch (e9) { /* 덧붙임이라 실패해도 원래 답 */ }
            }
            if (window._ganttQaRecordQuestionFreq) { try { window._ganttQaRecordQuestionFreq(q); } catch (e) { /* 무시 */ } }
            input.value = '';
            H.push({ role: 'user', text: q });
            H.push({ role: 'ai', text: text, route: { cls: 'project', local: true } });
            // 📊 [2026-12-08 실측] "지연 업무 담당자별로 그래프로 보여줘" — 표만 나왔다 → 담당별 막대(같은 고르기 결과로)
            if (parsed && window._qaViz && window._qaPushVisual && /그래프|차트|도표|그림|시각화|담당자?\s*별|사람\s*별|by\s+(owner|person|assignee)|chart|graph/i.test(q)) {
                if ((src.srcs || []).length > 4) {   // 🌐 전체 프로젝트 — 사람 단위로 한 그림
                    var pt = {};
                    src.srcs.forEach(function (s1) {
                        try {
                            (window._qaGanttDatesPick(parsed, new Date(), s1).rows || []).forEach(function (x) {
                                var nms = whoNames(x.who); if (!nms.length) nms = [T('(담당 없음)', '(none)')];
                                nms.forEach(function (nm) { var t = pt[nm] = pt[nm] || { n: 0, late: 0, projects: {} }; t.n++; t.projects[s1.label] = 1; });
                            });
                        } catch (e) { /* 그 프로젝트는 건너뜀 */ }
                    });
                    var pv = personBars(T('전체 프로젝트 — ', 'All projects — ') + (parsed.kind && parsed.kind.ko ? parsed.kind.ko : T('업무', 'tasks')) + T(' 사람별', ' by person'), pt);
                    if (pv) window._qaPushVisual(pv);
                } else
                (src.srcs || []).slice(0, 4).forEach(function (s1) {
                    try {
                        var pk = window._qaGanttDatesPick(parsed, new Date(), s1), by = {};
                        (pk.rows || []).forEach(function (x) { var w = String(x.who || '').trim() || T('(담당 없음)', '(none)'); by[w] = (by[w] || 0) + 1; });
                        var items = Object.keys(by).sort(function (a, b) { return by[b] - by[a]; }).map(function (w) { return { label: w, value: by[w] }; });
                        var bv = items.length ? window._qaViz.bars({ title: srcName(s1) + ' — ' + (parsed.kind && parsed.kind.ko ? parsed.kind.ko : T('업무', 'tasks')) + T(' 담당별', ' by owner'), items: items, unit: T('건', ''), oneColor: true }) : '';
                        if (bv) window._qaPushVisual(bv);
                    } catch (e) { /* 그림 없이 */ }
                });
            }
            if (msParsed && window._qaViz && window._qaPushVisual && (src.srcs || []).length <= 4) {
                (src.srcs || []).slice(0, 4).forEach(function (s1) {
                    try { var tv = window._qaViz.timeline({ title: srcName(s1) + ' — ' + T('마일스톤', 'milestones'), stages: msStagesOf(s1) }); if (tv) window._qaPushVisual(tv); } catch (e) { /* 그림 없이 */ }
                });
            }
            render();
            if (input) input.focus();
        };
        Object.keys(orig).forEach(function (k) { if (!(k in window.sendGanttQaMessage)) window.sendGanttQaMessage[k] = orig[k]; });   // 앞 표시를 잃으면 뒤에 붙는 기능이 영영 기다린다
        window.sendGanttQaMessage._gdWrapped = true;
        return true;
    }
    (function install(tries) {
        if (wrapQa() || tries <= 0) return;
        setTimeout(function () { install(tries - 1); }, 500);
    })(40);
})();
