/* 🛠 [2026-10-19 신규] AI 문답 — function-calling 자율 호출 (읽기 전용)
 *
 * 왜 필요했나
 * ───────────
 * 지금까지 그룹웨어/SAP 조작은 `js/04h`에 **미리 박아둔 if 블록**이 했다. 카탈로그 어휘가
 * 걸리면 정해진 라우트를 부르고, 안 걸리면 AI에게 텍스트로만 넘겼다. 그래서 구현해 두지
 * 않은 조합("문서관리 승인 대기 보여줘")은 AI가 "지원하지 않습니다"라고 답했다 —
 * AI가 거부한 게 아니라 **부를 코드가 없었던 것**이다.
 *
 * 이 파일은 그 마지막 경로를 바꾼다. 라우트 목록을 **데이터**로 들고 있다가 AI에게 보여주고,
 * AI가 "어떤 도구를 어떤 인자로 부를지" 고르게 하고, 코드가 실행해 결과를 되먹인다.
 *
 * 설계 원칙 (CLAUDE.md)
 * ─────────────────────
 * 1. **결정론 먼저** — 기존 if 블록이 이긴다. 이 루프는 그게 전부 빗나간 뒤에만 돈다.
 * 2. **읽기만** — `mode:'read'` 도구만 호출 가능. 쓰기는 사람 확인 경로를 그대로 쓴다.
 *    AI가 엔드포인트 문자열을 고르는 게 아니라 **도구 id만** 고른다(URL 주입 차단).
 * 3. **데이터화** — 도구·인자·허용값은 아래 QA_TOOLS 한 곳. 코드에 정규식/URL 박지 않는다.
 * 4. **신호 기록** — 호출·실패를 전부 남긴다(조용히 삼키지 않는다).
 * 5. **투명** — 무엇을 어떤 인자로 불렀는지 사용자 답변에 그대로 보여준다.
 *
 * ⚠️ GAS 프록시를 거치는 구조라 공급사 네이티브 function-calling을 쓸 수 없다. 그래서 앱에
 *    이미 있는 `[[ACTION:...]]`과 같은 **텍스트 프로토콜**(`[[TOOL:id {json}]]`)을 쓴다.
 *    백엔드 변경이 필요 없고, 모델을 바꿔도 그대로 동작한다.
 */
(function () {
    'use strict';

    var BACKEND = 'http://127.0.0.1:5000';

    // 🧭 [2026-12-07 실측·사용자 요청 "정확한 문의를 하지 않았다면 세심한 질문으로 가이드"] 빠진 게 분명한 실행 요청은 AI 가 초안을
    //    지어내기 전에(실측: "알람 걸어줘" → 제목 '알람' 일정 초안, "내일 연장근무 신청" → 18~21시·식사를 지어냄) 필요한 것을 묻는다.
    //    re 가 맞고 has(이미 적힌 정보)가 없을 때만. 어휘·문구는 데이터.
    window.QA_VAGUE_GUIDE = window.QA_VAGUE_GUIDE || [
        { re: /^(메일|이메일)\s*(좀|하나)?\s*(써|보내|작성)\s*(줘|주세요|줄래)?[.!?]*$/,
          ask: '메일을 쓰려면 이것만 알려 주세요:\n1) **누구에게** — 이름(주소록에서 찾습니다)\n2) **무슨 내용** — 한두 줄 요지, 또는 답장할 메일(제목 일부·보낸 사람)\n3) (선택) 관련 프로젝트 — 일정·사양을 근거로 넣습니다\n\n예: "임희철에게 STELLAR Proto B 출고 일정 공유 메일 써줘" · "ZITRO 신뢰성 메일 답장 초안 써줘"' },
        { re: /^(알람|알림)\s*(좀)?\s*(걸어|설정|맞춰|등록)\s*(줘|주세요)?[.!?]*$/,
          ask: '어느 업무에 알람을 걸까요?\n1) **간트 #G 번호**나 업무명 — 예: "#G1037 알람 걸어줘"\n2) 또는 묶음 — "이 프로젝트 막힌 일에 알람 걸어줘" · "이번 주 마감 업무 알람 걸어줘"\n\n켠 업무는 **핀셋 알람**(간트 No. 칸 막대)이 되어 알람 탭 규칙(D-day·수신자)대로 메일·텔레그램이 나갑니다. 초안을 보여 드리고, 확인을 누르면 켭니다.' },
        { re: /(연장\s*근무|야근|특근).{0,8}(신청|올려|등록|해\s*줘)/, has: /\d{1,2}\s*(시|:)|\d{1,2}\s*~\s*\d{1,2}/,
          ask: '연장근무 신청서를 채우려면 이것만 알려 주세요(지어내지 않습니다):\n1) **날짜** (예: 내일, 12/10)\n2) **시간** — 시작~끝 (30분 단위, 예: 18:00~21:00)\n3) **식사** — 점심·저녁 각각 식사/휴게/근무/해당없음\n4) **사유** (선택)\n\n예: "내일 18시~21시 연장근무 신청해줘, 저녁 식사, 사유 Proto B 샘플 검사" — 칸만 채우고 [등록]은 직접 누릅니다.' },
        { re: /근무\s*계획.{0,8}(변경|수정|바꿔|신청)/, has: /\d{1,2}\s*(시|:)|\d{1,2}\s*~\s*\d{1,2}/,
          ask: '근무계획 변경 신청서를 채우려면 알려 주세요:\n1) **날짜** (여러 날이면 모두)\n2) **바꿀 시간** — 출근·퇴근 (30분 단위)\n3) **식사** — 점심·저녁 (선택)\n\n예: "12/9 근무계획 10시 출근 19시 퇴근으로 변경 신청해줘" — 칸만 채우고 [등록]은 직접 누릅니다.' },
        { re: /(연차|반차|시간\s*연차|휴가).{0,8}(신청|올려|써|등록|해\s*줘)/,
          ask: '연차·반차·시간연차는 앱이 대신 신청하지 않습니다 — 연차는 법정 문서라 인사관리(kInsa) ▸ 연차휴가사용계획에서 직접 올려 주세요.\n대신 도와드릴 수 있는 것:\n- "남은 연차 며칠이야" (잔여 확인)\n- "이번 달 근무계획 보여줘"\n- 그날 근무계획 변경이 필요하면 "12/9 근무계획 변경 신청해줘 …"' },
        { re: /^(회의실|차량|차)\s*(좀)?\s*(예약|잡아)\s*(해\s*)?(줘|주세요)?[.!?]*$/,
          ask: '예약하려면 알려 주세요:\n1) **날짜** · **시간**(시작~끝, 차량은 "하루종일"도 됩니다)\n2) **용도/제목**\n3) 회의실이면 **참석자**\n\n예: "12/20 하루종일 차량 예약, 용인 CTK EMI 시험" · "내일 14시~15시 회의실, Proto B 리뷰, 참석 임희철·서경인"' },
        { re: /^(일정)\s*(좀)?\s*(등록|잡아|넣어)\s*(해\s*)?(줘|주세요)?[.!?]*$/,
          ask: '일정을 등록하려면 **날짜·시간·제목**을 알려 주세요. 예: "12/14 11:30 PM 업무 회의 일정 등록해줘"' }
    ];
    window._qaVagueGuide = function (q) {
        var s = String(q || '').trim(); if (s.length > 160 || /\n\[/.test(s)) s = s.split(' — ')[0].slice(0, 160);   // 앱이 붙인 재료의 글자(메일 제목의 '근무계획')에 걸려 신청서를 물었다(2026-12-29 실측) → 사람이 한 말만 본다
        var g = (window.QA_VAGUE_GUIDE || []).filter(function (x) { return x.re.test(s) && !(x.has && x.has.test(s)); })[0];
        return g ? g.ask : '';
    };

    // 💲 M.C 품목 찾기 — 사람이 부르는 부품 이름 → M.C 표의 TYPE·ITEM·GROUP 에 실제로 적힌 말(STELLAR32 실측)
    window.QA_MC_ITEM_ALIASES = window.QA_MC_ITEM_ALIASES || {
        '패널': ['lcm', 'fog', 'panel', 'pbm'], 'panel': ['lcm', 'fog'], '엘씨엠': ['lcm'],
        '터치': ['touch', 'tsp', 'ic_tch'], 'tsp': ['touch'], '유리': ['glass'], '글라스': ['glass'],
        '보드': ['bd 반제품', 'pba'], 'adbd': ['pba-ad', 'bd 반제품'], '컨버터': ['converter', 'conv'],
        '하네스': ['harness', 'hn '], '케이블': ['cable'], '포장': ['포장', 'packing'], '기구': ['mech', 'metal', 'mold'],
        '금형': ['tooling', 'mold tool', 'press tool'], '백라이트': ['blu'], '스피커': ['speaker'], '팬': ['fan'], '어댑터': ['adaptor', 'power']
    };

    // 📇 조회 결과 행에서 **늘 AI 에 싣는 칸**(rowsToText) — 이름·제목만 넘기면 연락처·장소·시간이 빠졌다.
    window.QA_ROW_DETAIL_KEYS = window.QA_ROW_DETAIL_KEYS ||
        ['position', 'email', 'mobile', 'tel', 'phone', 'asset', 'item', 'end', 'location', 'place', 'apprStatus', 'telegram'];

    // ⚡ 말만으로 어느 조회인지 분명한 질문은 AI 가 고르기 전에 코드가 먼저 조회한다(_qaToolLoop 첫머리).
    //    re 가 맞는 줄마다 한 번씩. AI 는 그 결과를 보고 답하거나 더 조회한다.
    window.QA_TOOL_PREFETCH = window.QA_TOOL_PREFETCH || [
        { re: /결재.{0,12}(예정|곧\s*내\s*차례)|(예정|곧\s*내\s*차례).{0,12}결재/, id: 'gw_approval_box', args: { box: 'upcoming' } },
        { re: /결재.{0,12}(대기|내\s*차례)|(대기|내\s*차례).{0,12}결재|결재할|처리할\s*결재/, not: /(참조|열람|수신).{0,8}대기/, id: 'gw_approval_box', args: { box: 'todo' } },
        { re: /수신.{0,6}대기/, id: 'gw_approval_box', args: { box: 'todoreception' } },
        // ↩ [2026-12-15 실측] "이번 달 내가 기안한 결재 중 반려된 거 있어?" — 제목에서 '반려' 를 찾아 0건, 그러고도 "총 3건" 을 지어냈다. 반려는 상태라 기안함을 통째로 본다
        { re: /반려/, not: /반려\s*(해|하자|처리해|시켜)/, id: 'gw_approval_box', argsFrom: function (q) { return { box: /결재함|내가\s*결재|받은/.test(q) ? 'approve' : 'draft', duration: /작년|올해|1년|12개월/.test(q) ? '12' : '1', limit: 50 }; } },
        // 📄 [2026-12-14 실측] "E.C.O 문서 최근 거 뭐야?" 가 결재 말이 없어 일반 추론으로 갔다 — 결재 양식 이름 + 문서·최근·목록·몇 건이면 그 양식으로 결재 문서를 검색
        { re: /(e\.?c\.?o\b|승인\s*결과서|신청서|의뢰서|요청서|품의서|발의서|회의록).{0,20}(문서|최근|목록|몇\s*건|찾아|뭐|있어)|(최근|지난).{0,10}(e\.?c\.?o\b|신청서|의뢰서|요청서|결과서)/i,
          not: /작성|써\s*줘|만들어|기안\s*해|복사/, id: 'gw_approval_search',
          argsFrom: function (q) {
              var t = window._apvDocTypeHit ? window._apvDocTypeHit(q) : null;
              var kw = t ? t.form : (/e\.?c\.?o/i.test(q) ? 'E.C.O' : ((/([가-힣A-Za-z/ ]{2,20}(신청서|의뢰서|요청서|결과서|품의서|발의서|회의록))/.exec(q) || [])[1] || '').trim());
              // 🧾 [2026-12-14 실측] "STELLAR 이번 달 ECO 몇 건" — E.C.O 최근 20건에서 AI 가 4.3"·11월 문서를 STELLAR·이번 달로 셌다. 프로젝트 이름(영문 4자+)이 있으면 그 이름으로 찾는다(제목에 그 이름이 든 문서만 온다)
              var pw = (q.match(/[A-Za-z]{4,}/g) || []).filter(function (x) { return !/^(eco|jira|bom|sap|the|this|form)$/i.test(x); })[0];
              if (pw && /e\.?c\.?o/i.test(q)) kw = pw;
              return kw ? { keyword: kw.slice(0, 40) } : null;
          } },
        { re: /(참조|열람).{0,8}대기/, id: 'gw_approval_box', args: { box: 'todoviewer' } },
        // 이 앱 자체 데이터 — 그룹웨어 '보고'·메일 서버 미분류 큐로 새던 질문(2026-12-07 실측)
        { re: /일일\s*(업무\s*)?보고/, not: /(어제|그제|그저께|지난|\d+\s*월|\d+\s*일|\d{4}-\d{2})/, id: 'qa_daily_mine',
          // [2026-12-11 실측] "이번 주 내 일일보고 안 쓴 날" — 오늘 하루만 미리 읽어 나머지 날을 몰랐다. '이번 주' 면 월요일~오늘을 한 번에
          argsFrom: function (q) {
              if (!/이번\s*주|금주|this\s*week/i.test(q)) return {};
              var p2 = function (n) { return (n < 10 ? '0' : '') + n; }, d = new Date(), m = new Date(d); m.setDate(d.getDate() - ((d.getDay() + 6) % 7));
              var ff = function (x) { return x.getFullYear() + '-' + p2(x.getMonth() + 1) + '-' + p2(x.getDate()); };
              return { from: ff(m), to: ff(d) };
          } },
        { re: /보관함/, id: 'qa_task_inbox', args: { status: '대기' } },
        { re: /M\.C|\bMC\b|원가|재료비|판가|판매\s*가|(패널|터치|tsp|ad\s*bd|보드|컨버터|부품|하네스|유리|glass).{0,8}(가격|단가|얼마)/i, not: /\d{6}|bom|비오엠/i,     // [2026-12-08] "BOM 총 재료비" 는 BOM 도구만(M.C 가 같이 오면 AI 가 M.C 로 답했다)
          id: 'qa_project_mc', argsFrom: function (q) { return { q: q }; } },     // 자재번호가 있으면 SAP 단가 질문
        { re: /마일\s*스톤|milestone/i, id: 'qa_next_milestone', argsFrom: function (q) { return { q: q }; } },
        // [2026-12-10 실측] "OBSIDIAN 55 고객 모델명 알려줘" — Project list 로만 가서 0건. 모델 카드 값(KTK PN·고객 모델명·프로젝트 코드)은 프로젝트 정보 도구
        { re: /고객\s*모델\s*명|ktk\s*pn|ktk\s*모델\s*명|프로젝트\s*코드|담당자|\bpm\b|주요\s*자재/i, not: /jira|지라|결재|\d{6}|project\s*list|제품\s*목록/i,
          id: 'qa_project_info', argsFrom: function (q) { return { q: q }; } },
        // [2026-12-10 실측] "OBSIDIAN 27 패널 제조사 어디야" — Project list(제품 전수 목록)로만 답했다. 부품의 제조사·모델명은 이 프로젝트 주요자재 + 저장된 BOM(제조사 칸)
        { re: /(패널|panel|터치|tsp|컨트롤러|컨버터|보드|ad\s*bd|하네스|커넥터|글라스|유리).{0,10}(제조사|메이커|maker|업체|벤더|vendor|어디\s*(꺼|거|제품)|모델\s*명|품번|코드)/i,
          not: /jira|지라|결재|\d{6}|project\s*list|제품\s*목록|전수/i, id: 'qa_project_info', argsFrom: function (q) { return { q: q }; } },
        { re: /(패널|panel|터치|tsp|컨트롤러|컨버터|보드|ad\s*bd|하네스|커넥터|글라스|유리).{0,10}(제조사|메이커|maker|업체|벤더|vendor|어디\s*(꺼|거|제품))/i,
          not: /jira|지라|결재|\d{6}|project\s*list|제품\s*목록|전수/i, id: 'qa_project_bom', argsFrom: function (q) { return { q: q }; } },
        // [2026-12-07 사용자 요청] PM 점검·주간 돌아보기 — 현황/문제점/막힌 일/요청/놓친 업무/오염/배열, 이번 주 이슈·다음 주 준비
        { re: /(프로젝트|간트|업무).{0,10}(점검|진단|건강|상태\s*어때|문제\s*(있|점)|현황)|놓친|놓치는|빠뜨린|관련\s*없는\s*업무|다른\s*프로젝트\s*(업무|메일)|오염|배열|순서가?\s*(잘못|이상|엉)|중복\s*업무/,
          not: /jira|지라|\b[A-Z][A-Z0-9]{2,9}-\d{1,5}\b|결재|\bsap\b|자재\s*코드|\d{6}/i, id: 'qa_project_health', argsFrom: function (q) { return { q: q }; } },
        { re: /(이번|지난|금)\s*주.{0,12}(주요|핵심)?\s*(이슈|문제|있었던|한\s*일|돌아|정리|요약)|다음\s*주.{0,12}(챙길|챙겨|준비|할\s*일|해야|업무)/,
          not: /jira|지라|결재|회의실|그룹웨어\s*일정|(내|나의)\s*일정|일일\s*(업무\s*)?보고|팀원|우리\s*팀|팀\s*전체/i, id: 'qa_week_review', argsFrom: function (q) { return { q: q }; } },
        // 📅 [2026-12-14 실측] "이번 주 내 일정 정리해줘" — 주간 돌아보기(간트 업무)만 냈다. '내 일정' 은 그룹웨어 캘린더가 먼저 + 그 기간 내 마감 업무
        { re: /(내|나의)\s*일정|일정\s*(정리|알려|뭐|보여|있어)/, not: /회의실|예약|잡아|등록|추가|프로젝트\s*일정|마일스톤|단계/, id: 'gw_calendar',
          // 📅 [2026-12-21 실측] "이번 주 내 일정 뭐야" 를 월요일~오늘(12/21~12/21)로만 찾았다 — _gwPeriodRange 는 지난 일(게시판·메일)용이라 끝이 오늘이다.
          //    일정은 앞으로의 날이 중요하다: 이번 주 = 월~일, 이번 달 = 1일~말일, 다음 주·다음 달·내일·모레는 그 기간 전부
          argsFrom: function (q) { var p2 = function (n) { return (n < 10 ? '0' : '') + n; }, ff = function (x) { return x.getFullYear() + '-' + p2(x.getMonth() + 1) + '-' + p2(x.getDate()); }, t = new Date(); t.setHours(0, 0, 0, 0); var mon = new Date(t); mon.setDate(t.getDate() - ((t.getDay() + 6) % 7)); var sp = function (a, n) { var x = new Date(a); x.setDate(x.getDate() + n); return x; };
              if (/다음\s*주|차주/.test(q)) return { from: ff(sp(mon, 7)), to: ff(sp(mon, 13)) };
              if (/이번\s*주|금주/.test(q)) return { from: ff(mon), to: ff(sp(mon, 6)) };
              if (/다음\s*달/.test(q)) return { from: ff(new Date(t.getFullYear(), t.getMonth() + 1, 1)), to: ff(new Date(t.getFullYear(), t.getMonth() + 2, 0)) };
              if (/이번\s*달|이달/.test(q)) return { from: ff(new Date(t.getFullYear(), t.getMonth(), 1)), to: ff(new Date(t.getFullYear(), t.getMonth() + 1, 0)) };
              if (/모레/.test(q)) return { from: ff(sp(t, 2)), to: ff(sp(t, 2)) };
              if (/내일/.test(q)) return { from: ff(sp(t, 1)), to: ff(sp(t, 1)) };
              var r = window._gwPeriodRange ? window._gwPeriodRange(q, 7) : null; return r ? { from: r.from, to: r.to } : null; } },
        { re: /(팀원|팀\s|다른\s*사람|[가-힣]{2,4}\s*(님|의)).{0,10}이슈\s*카드/, id: 'qa_issue_cards', argsFrom: function (q) { var m = /([가-힣]{2,4})\s*(님|의)\s*이슈/.exec(q); return { team: 'true', name: m && !/팀원|다른/.test(m[1]) ? m[1] : '' }; } },
        { re: /이슈\s*카드|issue\s*card/i, id: 'qa_issue_cards', argsFrom: function (q) { return { q: q }; } },
        { re: /(공지|게시판|게시글|게시물).{0,25}(내용|본문|뭐라|뭐래|며칠|언제|요약|자세히|얼마|대상|마감)|(휴무\s*계획|연차\s*안내|근태\s*마감|법정\s*교육)/, not: /예약|규칙|발송|보내|등록|올려|써\s*줘|작성|메일|목록|제목만/, id: 'qa_board_read', argsFrom: function (q) { return { q: q }; } },
        { re: /(누구|누가|어디).{0,6}(차례|순서|손에)|누가\s*(할|해야|답|회신|확인|검토|처리)/, not: /결재|기안|jira|지라|이번\s*주|오늘|마감/i, id: 'qa_app_search', argsFrom: function (q) { return { q: q }; } },
        { re: /공지.{0,12}(예약|규칙|자동|걸려|반복)|(예약|자동).{0,8}공지/, id: 'qa_notice_rules', args: {} },
        // 💲 [2026-12-14 실측] "STELLAR 개발 의뢰서에 적힌 목표 판가랑 지금 M.C 비교" — 의뢰서 예상판매가(UPR $269 / LWR $324 / TPR $343)를 안 찾고 '확인 안 됨'
        { re: /의뢰서.{0,20}(판가|판매가|가격|목표|재료비|수량)|(판가|판매가).{0,20}의뢰서/, id: 'qa_app_search',
          argsFrom: function (q) { return { q: q.replace(/비교|대비|차이|지금|M\.?C/gi, ' ').replace(/\s+/g, ' ').trim() + ' 예상판매가 요청재료비' }; } },
        { re: /의뢰서.{0,20}(판가|판매가|가격|목표).{0,30}(m\.?c|재료비|원가)/i, id: 'qa_project_mc', argsFrom: function (q) { return { q: q }; } },
        // [2026-12-14 실측] "KONAMI KGP-4 다음 단계 준비하려면 어떤 문서가 필요해?" — 일반 지식 추론(CAS·신뢰성 성적서…)만 냈다. 그 프로젝트의 다음 단계와 문서 작성 현황을 먼저 본다
        { re: /(다음|이번|그)\s*(단계|마일\s*스톤).{0,20}(문서|서류|자료)|(문서|서류).{0,15}(다음|이번)\s*(단계|마일\s*스톤)/, id: 'qa_next_milestone', argsFrom: function (q) { return { q: q }; } },
        { re: /(다음|이번|그)\s*(단계|마일\s*스톤).{0,20}(문서|서류|자료)|(문서|서류).{0,15}(다음|이번)\s*(단계|마일\s*스톤)/, id: 'qa_doc_status', argsFrom: function (q) { return { q: q }; } },
        { re: /(parts|파츠|부품\s*라이브러리|주요\s*자재).{0,25}(채울|채워|채우|메울)|(고객\s*사양|spec|스펙).{0,25}(채울|채워|채우).{0,15}(parts|라이브러리|주요\s*자재)/i, id: 'qa_mat_spec_preview', args: {} },
        // [2026-12-14 실측] "LANDMARK 31.5 PM 누구고 최근에 무슨 이슈 있었어?" — 프로젝트 정보만 보고 '이슈 = 프로젝트 이름(Violet ADB 단종)' 이라 했다. 그 프로젝트 간트·메일에서 문제·불량 문장을 최근 순으로
        { re: /최근.{0,10}(무슨\s*)?(이슈|문제|불량|트러블)|(이슈|문제).{0,6}(최근|요즘)/, not: /jira|지라|\b[A-Z][A-Z0-9]{2,9}-\d{1,5}\b/i, id: 'qa_project_health',
          argsFrom: function (q) { return { q: q }; } },
        // 🔍 [2026-12-14 실측] "주요자재 패널 코드랑 BOM 코드 다른 거 다른 프로젝트에도 있어?" — 비교 도구가 없어 SHUFFLER 4.3 하나만 말했다
        { re: /(주요\s*자재|개요).{0,20}(bom).{0,15}(다른|다르|불일치|안\s*맞)|(bom).{0,20}(주요\s*자재).{0,15}(다른|다르|불일치|안\s*맞)/i, id: 'qa_mat_bom_mismatch', args: {} },
        { re: /(다른|어느|어떤|딴)\s*프로젝트.{0,12}(에서도?|에도|도)?\s*(써|쓰|사용|들어가)|(쓰는|사용하는|사용\s*중인)\s*(다른\s*)?프로젝트|사용처/, not: /담당자|사람|누가/, id: 'qa_part_where_used', argsFrom: function (q) { return { q: q }; } },
        { re: /(회의실|컨퍼런스|미팅룸).{0,12}(빈|비어|비었|남은|가능|있어|있나|가용)|(빈|비어\s*있는)\s*(회의실|방)/, not: /예약\s*해|잡아|만들|등록/, id: 'gw_free_rooms', argsFrom: function (q) { return { q: q }; } },
        // 🔌 [2026-12-15 실측] "STELLAR TPR 컨버터 출력 전압이 패널 LED 전압이랑 맞아?" — 일반 지식으로 짐작했다
        // 📖 [2026-12-15 실측] "STELLAR32 컨버터 교환 건 배경이 뭐야" — 작은 모델이 프로젝트 정보 도구만 네 번 부르고 "0건" 이라 했다(간트·메일에 있었다)
        { re: /(건|이슈|문제|요청|교환|변경|지연|불량|교체).{0,12}(배경|경위|이유|사유|원인|어떻게\s*됐|진행\s*상황|경과)/, not: /바꿔|등록해|써\s*줘|보내|기안|결재|게시판|환율|시장|jira|지라/i, id: 'qa_app_search', argsFrom: function (q) { return { q: q }; } },
        { re: /컨버터.{0,25}(패널|LED|엘이디)|(패널|LED).{0,25}컨버터/i, not: /바꿔|교체|변경해|등록/, id: 'qa_led_drive_check', argsFrom: function (q) { return { q: q }; } },
        // 📔 [2026-12-15 실측] "어제 내가 한 일 정리해줘" — 간트 진행 업무 27건을 늘어놓았다. 하루치 '내가 한 일' 은 그 날 일일 노트가 먼저
        { re: /(어제|오늘|그제|그저께|금일)\s*(내가\s*)?(한\s*일|했던\s*일|처리한\s*일|한\s*업무)/, id: 'qa_daily_mine',
          argsFrom: function (q) { var d = new Date(); d.setHours(0, 0, 0, 0); if (/그제|그저께/.test(q)) d.setDate(d.getDate() - 2); else if (/어제/.test(q)) d.setDate(d.getDate() - 1); return { date: d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2) }; } },
        // 🏷 [2026-12-14 실측] "STELLAR TPR 라벨 몇 개고 리비전 뭐야" — 앱 자료 찾기로 가서 샘플 라벨 발행 매수(32매)를 답했다. 라벨 개수·리비전은 라벨사양서(Document)
        { re: /라벨.{0,12}(몇\s*개|몇\s*종|개수|리비전|revision|목록|코드)/i, not: /샘플\s*라벨|매\b|발행|인쇄|발송|도안/, id: 'qa_doc_status', argsFrom: function (q) { return { q: q + ' 라벨사양서' }; } },
        { re: /라벨.{0,15}도안.{0,15}(등록|없는|안\s*된|빠진|누락)/, id: 'qa_doc_status', argsFrom: function (q) { return { q: q }; } },
        { re: /(승인란|모델\s*명세서|라벨\s*사양서).{0,15}(서명|사인)|(서명|사인).{0,10}(승인란|들어갔)/, id: 'qa_doc_status', argsFrom: function (q) { return { q: q }; } },
        { re: /체크\s*시트|check\s*sheet|(sample\s*report|샘플\s*리포트).{0,20}(불합격|합격|점검)/i, id: 'qa_doc_status', argsFrom: function (q) { return { q: q }; } },
        // [2026-12-14 실측] "STELLAR 고객 사양 중 최근 일주일 바뀐 항목" — '최근 일주일' 사이에 말이 껴서 안 걸렸다 · "그 중 휘도 값 바꾼 사람 누구야" — 앱 자료 찾기로 갔다
        { re: /누가.{0,12}(고쳤|바꿨|수정|변경)|(변경|수정)\s*(이력|내역|기록)|(최근|일주일|이번\s*주|지난\s*주|오늘|어제).{0,10}(바뀐|변경된|고친|수정된|바꾼)|바뀐\s*(값|항목|칸)|(바꾼|고친|수정한|변경한)\s*(사람|담당)/, id: 'qa_change_log', argsFrom: function (q) { return { q: q }; } },
        // 🔬 [2026-12-14 실측] "STELLAR 32 패널 MV315QHM-N41 휘도 스펙이 고객 사양이랑 맞아?" — 고객 사양만 보고 패널 자체 휘도(라이브러리 430/500)와 견주지 않았다
        { re: /\b[A-Z]{1,3}\d{3}[A-Z0-9][A-Z0-9.\-]{2,}\b.{0,30}(스펙|사양|spec).{0,20}(맞|일치|충족|만족|비교|견줘|되나|돼)/i, id: 'qa_parts_library',
          argsFrom: function (q) { var m = /\b([A-Z]{1,3}\d{3}[A-Z0-9][A-Z0-9.\-]{2,})\b/.exec(q); return m ? { q: m[1] } : null; } },
        { re: /\b[A-Z]{1,3}\d{3}[A-Z0-9][A-Z0-9.\-]{2,}\b.{0,30}(스펙|사양|spec).{0,20}(맞|일치|충족|만족|비교|견줘|되나|돼)/i, id: 'qa_spec_values', argsFrom: function (q) { return { q: q }; } },
        { re: /(parts|파츠|부품)\s*라이브러리|라이브러리에\s*(등록|있는)/i, id: 'qa_parts_library', argsFrom: function (q) { return { q: q }; } },
        { re: /부품\s*배치|도면\s*뷰어|도면에\s*(안|표시|찍)/, id: 'qa_bom_placement', argsFrom: function (q) { var m = /\b(MVD|TVD|TPR|UPR|LWR|UPPER|LOWER|TOP)\b/i.exec(q); return { unit: m ? m[1].toUpperCase() : '' }; } },
        // [2026-12-07 사용자 요청] "프로젝트 리뷰해서 회의 자료 만들어줘" — 점검표 + 주간 돌아보기 + 이슈 카드를 같이 읽힌다
        { re: /회의\s*(자료|용)|프로젝트\s*리뷰|리뷰\s*자료|보고\s*자료/, not: /jira|지라|\b[A-Z][A-Z0-9]{2,9}-\d{1,5}\b|결재/i, id: 'qa_project_health', argsFrom: function (q) { return { q: q }; } },
        { re: /회의\s*(자료|용)|프로젝트\s*리뷰|리뷰\s*자료|보고\s*자료/, not: /jira|지라|결재/i, id: 'qa_week_review', argsFrom: function (q) { return { q: q }; } },
        { re: /회의\s*(자료|용)|프로젝트\s*리뷰|리뷰\s*자료/, not: /jira|지라|결재/i, id: 'qa_issue_cards', args: {} },
        // [2026-12-07 사용자 질문] "정민희가 담당하는 프로젝트는 뭐야?"
        { re: /([가-힣]{2,4})\s*(?:책임|선임|매니저|팀장|파트장|수석|님)?\s*(?:이|가|은|는|의)?\s*(?:담당|맡은|맡고|하는|진행).{0,8}프로젝트/,
          not: /^(이|그|저|내|우리|어느|무슨|이번)/, id: 'qa_person_projects',
          argsFrom: function (q) { var m = /([가-힣]{2,4})\s*(?:책임|선임|매니저|팀장|파트장|수석|님)?\s*(?:이|가|은|는|의)?\s*(?:담당|맡은|맡고|하는|진행).{0,8}프로젝트/.exec(q); var n = m ? m[1].replace(/(이|가|은|는|의)$/, '') : ''; return { name: n }; } },
        // [2026-12-07 사용자 요청] "팀원 주간 보고 부탁해"
        { re: /(팀원|팀|우리\s*팀|구성원).{0,8}(주간|이번\s*주|지난\s*주|한\s*주).{0,8}(보고|업무|정리|요약|뭐\s*했)|주간\s*보고.{0,6}(팀원|팀)|(지난|이번)\s*주.{0,6}(팀원|우리\s*팀|팀\s*전체).{0,8}(업무|보고|정리|뭐)/,
          not: /jira|지라|결재|그룹웨어/i, id: 'qa_team_week', argsFrom: function (q) { return { q: q }; } },
        // [2026-12-08 실측] 고객 연락처 — 사내 주소록이 아니라 그 프로젝트 메일 머리에서
        { re: /(고객|외부|거래처|바이어|buyer|customer).{0,15}(연락처|이메일|메일\s*주소|담당자|컨택|contact)|(연락처|이메일\s*주소).{0,10}(고객|외부)|메일.{0,12}(가장\s*많이|많이\s*온|많이\s*보낸).{0,10}(고객|회사|업체|거래처|도메인)|(고객사|회사|업체|거래처|도메인)\s*별.{0,8}메일|메일.{0,12}(많이|가장|제일).{0,8}(보낸|온|주고받은|보내는)\s*(사람|담당자|순위|사람\s*순위)/i,
          id: 'qa_customer_contacts', argsFrom: function (q) { return { q: q }; } },
        // [2026-12-07 사용자 요청] 메일 답장·담당자 전달 — 메일 전문과 업무 담당자를 먼저 읽힌다
        { re: /메일.{0,20}(답장|답변|회신|전달|포워드|forward|reply)|(답장|답변|회신).{0,10}(써|작성|초안)|담당자(에게|한테)\s*.{0,10}(전달|보내|포워드)/i,
          id: 'qa_mail_context', argsFrom: function (q) { return { q: q }; } },
        // [2026-12-07 실측] 팀 일일보고 현황 · 샘플 출고 이력 · 고객 사양 빈 칸 — 셋 다 엉뚱한 곳을 보거나 못 답했다
        { re: /일일\s*(업무\s*)?보고.{0,15}(누가|누구|안\s*쓴|미작성|안\s*쓴\s*사람|쓴\s*사람|현황|팀원)|(누가|누구).{0,10}(일일\s*)?보고.{0,6}안\s*썼/,
          id: 'qa_daily_team', argsFrom: function (q) {
              var p = function (n) { return (n < 10 ? '0' : '') + n; }, d = new Date();
              if (/어제/.test(q)) d.setDate(d.getDate() - 1); else if (/그제|그저께/.test(q)) d.setDate(d.getDate() - 2);
              return { date: d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) }; } },
        { re: /(proto|프로토)\s*-?\s*[a-e]\b.{0,20}(이력|출고|나갔|몇\s*set|몇\s*세트|몇\s*대|제작|정리|언제)|\b(es|pp|mp)\b.{0,6}(단계\s*)?(이력|일정|언제)/i, id: 'qa_stage_history', argsFrom: function (q) { return { q: q }; } },
        { re: /샘플.{0,8}(출고|이력|몇\s*번|나갔)|출고\s*이력/i, not: /(proto|프로토)\s*-?\s*[a-e]\b/i, id: 'qa_sample_history', argsFrom: function (q) { return { q: q }; } },
        { re: /(고객\s*사양|customer\s*spec|스펙|사양).{0,12}(빈|비어|빠진|안\s*채운|누락|미입력)/i, id: 'qa_spec_gaps', argsFrom: function (q) { return { q: q }; } },
        // [2026-12-08 실측] 고객 사양 값 — "소비전력 얼마야" 가 빈 칸 도구로 갔다
        { re: /(고객\s*사양|customer\s*spec|스펙).{0,20}(얼마|뭐|알려|값|어떻게|몇)|(패널|터치|보드|백라이트|광학|전원).{0,4}(사양|스펙)/i, not: /(빈|비어|빠진|안\s*채운|누락|미입력)/, id: 'qa_spec_values', argsFrom: function (q) { return { q: q }; } },
        // [2026-12-08 실측] "SHUFFLER 프로젝트 JIRA 이슈 몇 개" — 열린 프로젝트 JIRA 를 답했다. 질문 그대로 넘겨 그 프로젝트의 JIRA 를 보게
        { re: /(jira|지라).{0,12}(이슈|몇|뭐|목록|현황)|(이슈).{0,6}(jira|지라)/i, not: /검색|찾아|jql|전체\s*jira|모든\s*jira|담당\s*이슈|내\s*이슈/i, id: 'jira_project_issues', argsFrom: function (q) { return { q: q, maxResults: 50 }; } },
        // [2026-12-08 실측] 이 앱의 프로젝트 목록·개수 — "LNW 프로젝트 몇 개야" 가 제품 목록(Project list)을 셌다
        { re: /(프로젝트|플젝).{0,6}(몇\s*개|개수|몇개|목록|리스트|뭐\s*뭐|뭐\s*있|전부\s*알려|다\s*알려)|(몇\s*개|개수).{0,4}(프로젝트|플젝)/, not: /project\s*list|프로젝트\s*리스트에서|제품|jira|지라|bom|마일스톤|지연|막힌|업무|메일/i, id: 'qa_project_index', argsFrom: function (q) { return { q: q }; } },
        // [2026-12-08 실측] 프로젝트끼리 견주기 — "내 프로젝트 중 막힌 일이 가장 많은 프로젝트"
        { re: /\S+\s*(이랑|랑|하고|와|과|vs\.?|대비)\s+\S+.{0,24}(비교|차이|어느\s*쪽)|(프로젝트|플젝).{0,8}(중|별|끼리|마다).{0,20}(가장|제일|많은|적은|순위|비교|높은|낮은)|(가장|제일).{0,15}(많은|높은|낮은|적은)\s*(프로젝트|플젝)|프로젝트\s*별\s*(현황|비교|막힌|지연|완료율|진척)|(프로젝트|플젝)\s*별.{0,20}(건수|몇\s*(건|통|개)|개수|메일)/, not: /jira|지라|bom|비오엠|m\.?c|재료비|원가|(많은|적은)\s*(사람|담당자?)|사람\s*별|담당자?\s*별|규제|시장|산업|트렌드|동향|전망|경기|환율|금리|국가|나라|북미|유럽|아시아|미국|중국|일본|장단점|장점|단점|원리|기술/i, id: 'qa_projects_compare', argsFrom: function (q) { return { q: q }; } },
        // [2026-12-08 실측] 간트 업무 낱말 검색 — "전체 프로젝트에서 VINA 관련 업무 찾아줘" 가 JIRA 로 갔다
        { re: /(오래|제일\s*오래|가장\s*오래).{0,6}(묵|방치|된|걸린|밀린|남은).{0,8}(할\s*일|업무|미완료|일)|(묵은|방치된)\s*(할\s*일|업무)/, not: /jira|지라|결재|메일함/i, id: 'qa_oldest_todos', argsFrom: function (q) { return { q: q }; } },
        // [2026-12-09 사용자 요청] 약속·회신 — 낱말 검색이 '답신'·'주기' 로 0건이었다
        { re: /(회신|답신|답변).{0,8}(받아야|대기|못\s*받|안\s*온|보내기로|약속|줘야|해야)|(업체|협력사|공급사|벤더|고객).{0,12}(언제까지|주기로|주겠|요청한|들어와|입고)|(샘플|자료).{0,8}(언제\s*(들어|와|입고)|입고\s*일정)|약속(한|된)\s*(업무|것|일)|주겠다고|(아직|안)\s*.{0,6}(안\s*온|안\s*와|못\s*받|회신\s*없|안\s*들어)|[가-힣]{2,4}\s*(부장|과장|차장|대리|책임|매니저|님)?\s*(한테|에게|께)\s*(요청|부탁)한/, not: /jira|지라|결재|기안|그룹웨어\s*메일/i, id: 'qa_commitments', argsFrom: function (q) { return { q: q }; } },
        // [2026-12-09 실측] "이 프로젝트 인증 진행 상황" — JIRA 전체(text~"인증")와 연결 이슈 19건 통째로 가서 테이프 불량까지 '인증' 으로 답했다 → 간트 업무에서 그 낱말로
        { re: /(인증|UL|CE|FCC|KC|성적서|신뢰성|ESD|EMI)\s*.{0,6}(진행|현황|상황|어디까지|됐어|되었)/i, not: /jira|지라|결재|기안|메일/i, id: 'qa_task_search', argsFrom: function (q) { return { q: q }; } },
        // 🔎 [2026-12-10 실측] "STELLAR 1월 양산 수량, 생산 수량 확인해줘" — Project list 만 4번 뒤지고 "없음". 답은 개요·업무 상세·메일 원문에 있었다
        // 🧱 [2026-12-14 실측] "Unidesa Harlem 신규 패널 P1400HFH1MA00 단가 문제 어떻게 됐어" — '단가' 때문에 M.C 만 보고 "자료 없음". 간트 [문제점] 에 그 문장이 있었다 →
        //    "<무엇> 문제·이슈·건 어떻게 됐어/어디까지/진행 상황" 은 앱 자료 찾기(간트·메일 문장)를 먼저 읽는다
        { re: /(문제|이슈|건|불량|지연|부족)\s*(은|는|이|가)?\s*(어떻게\s*(됐|되었|돼|진행)|어디까지|진행\s*(상황|현황))/, not: /jira|지라|결재|그룹웨어|회의실|[A-Z][A-Z0-9]{1,9}-\d+/i, id: 'qa_app_search', argsFrom: function (q) { return { q: q }; } },
        // 📋 [2026-12-14 실측] "CRYSTAL2 프로젝트 요약해줘" — 프로젝트 목록·담당자만 읽어 PM·모델만 답했다(일정·이슈 없음) → 프로젝트 점검(현황·막힌 일·요청·지연)도 같이 읽는다
        { re: /프로젝트\s*(요약|현황|개요|정리|상황)|(요약|현황)\s*(해\s*줘|알려|정리)/, not: /\b[A-Z][A-Z0-9]{2,9}-\d{1,5}\b|일일|주간|월간|지난주|이번\s*주|이번\s*달|지난달|오늘|어제|jira|지라|결재|그룹웨어|메일|기안|문서|[A-Z]{2,4}\d?-\d{4}-\d{3}/i, id: 'qa_project_health', argsFrom: function (q) { return { q: q }; } },
        { re: /(수량|물량|수요량|몇\s*(대|ea|개|set|세트|pcs)|q'?ty|quantity)/i, not: /jira|지라|결재|그룹웨어|sap|재고|자재\s*코드|\d{6}|회의실|보관함|(업무|일|이슈|프로젝트|메일|카드|건)\s*(가|이)?\s*몇\s*개/i, id: 'qa_app_search', argsFrom: function (q) { return { q: q }; } },
        { re: /.{2,}\s*(관련|들어간|포함된|이\s*들어간)\s*(업무|일|작업|행)\s*(찾|검색|보여|알려|목록|뭐|있)|업무\s*(중|에서).{1,20}(찾아|검색)|(간트|업무)\s*에서\s*.{2,20}\s*(찾아|검색)/, not: /jira|지라|그룹웨어|결재|메일함|sap/i, id: 'qa_task_search', argsFrom: function (q) { return { q: q }; } },
        // [2026-12-08 실측] 담당자별 업무 수
        { re: /(가장|제일).{0,12}(많은|적은)\s*(사람|담당자)|(사람|담당자).{0,6}(가장|제일)\s*(많|적)|(담당자?|사람|멤버|인원)\s*별.{0,12}(업무|작업|일|건수|개수|수|지연)|(업무|작업).{0,8}(담당자?|사람)\s*별|누가\s*(제일|가장)?\s*(많이|많은)\s*(업무|일)/, not: /jira|지라|bom|비오엠|마감|시작|이번\s*주|다음\s*주|오늘|내일|이번\s*달/i, id: 'qa_tasks_by_owner', argsFrom: function (q) { return { q: q }; } },
        // [2026-12-08 사용자 요청] 앱에 저장된 그림(제품 사진·라벨 도안·부품배치·문서 첨부)
        { re: /(사진|이미지|그림|도안|도면|분해도).{0,12}(보여|보이|띄워|볼\s*수|있어|뭐|목록)|(보여|띄워).{0,6}(사진|이미지|그림|도안|도면)/, not: /그룹웨어|메일|jira|지라/i, id: 'qa_images', argsFrom: function (q) { return { q: q }; } },
        // [2026-12-08 실측] 지원 해상도·EDID · 문서 작성 현황
        { re: /지원\s*해상도|해상도\s*(목록|몇|스펙|spec)|resolution\s*spec|edid/i, id: 'qa_project_resolution', argsFrom: function (q) { return { q: q }; } },
        { re: /문서.{0,10}(안\s*쓴|안\s*채운|작성\s*(현황|안|상태)|비어|빈|남은|뭐\s*남)|(안\s*쓴|미작성).{0,6}문서|라벨\s*사양.{0,12}(몇|목록|개수|뭐)/, not: /결재|기안|그룹웨어/, id: 'qa_doc_status', argsFrom: function (q) { return { q: q }; } },
        // 📄 [2026-12-11 실측] "STELLAR TVD 패널 사양서 NAS에 있어?" — 그룹웨어 자료실(/HQ)을 뒤지다 500. 부품 사양서는 NAS PARTS/<구분> 에 있다
        { re: /사양서|스펙\s*(문서|파일)|spec\s*(sheet|문서|파일)|데이터\s*시트|datasheet/i, not: /고객\s*사양|customer\s*spec|product\s*spec|모델\s*명세|라벨|label|작성|써\s*줘|만들/i, id: 'qa_part_spec_files', argsFrom: function (q) { return { q: q }; } },
        // [2026-12-07 실측] "BOM 에 커넥터 뭐 써" 를 M.C 표에서 찾고 0줄 — 저장된 BOM 을 본다
        { re: /\bbom\b|비오엠|자재\s*명세/i, not: /sap.{0,6}(조회|전개|다시)|새로\s*(받|조회)/i, id: 'qa_project_bom', argsFrom: function (q) { return { q: q }; } },
        // [2026-12-07 실측] "OBSIDIAN 프로젝트 담당자" → JIRA, "이 제품에 쓰인 패널" → Project list 전체
        { re: /(프로젝트|제품|모델).{0,12}(담당자|담당|멤버|PM|피엠|누가\s*맡)|(이|우리)\s*(제품|프로젝트|모델).{0,12}(패널|터치|TSP|AD\s*BD|보드|컨버터|주요\s*자재|KTK\s*PN|고객\s*모델)|[A-Za-z]{2,5}\s*모델.{0,12}(패널|터치|TSP|AD\s*BD|보드|컨버터|주요\s*자재|KTK\s*PN)|(패널|터치|TSP|AD\s*BD|컨버터|주요\s*자재).{0,12}(뭐|무엇|뭘|어떤|어느\s*거|알려)/i,
          not: /jira|지라|\d{6}/i, id: 'qa_project_info', argsFrom: function (q) { return { q: q }; } },
        // [2026-12-07 실측] "이번 주 내 업무 중 오늘 먼저 해야 할 일 추천해줘" — 마일스톤 도구로 프로젝트 전체 업무를 추천했다
        //    '내' 판정은 js/99 QA_GANTT_DATES.mine 과 같은 말(이번 주 내·달 내 = …안에 는 뺀다)
        { re: /내가\s*맡은|내\s*담당|내\s*업무|내\s+일(?![정자])|나한테\s*(온|배정)|(?<!(?:주|달|월|년|기간|시간|일)\s*)(?:^|[\s,])내\s+(?!일\s*[정자])(?=.*(업무|할\s*일|일|작업|task))/,
          not: /그룹웨어|결재|메일|jira|지라|\bsap\b|자재|회의실|보관함|일일\s*(업무\s*)?보고|마일\s*스톤|milestone/i,
          id: 'qa_my_tasks', argsFrom: function (q) { return { q: q }; } },
        // [2026-12-07 실측] "개발3팀 사람 몇 명" — AI 가 그룹웨어 주소록(이름만 찾음)을 세 번 고르고 0명이라 했다
        { re: /([가-힣A-Za-z0-9]+(?:팀|실|부|센터))\s*(?:사람|인원|직원|명단|구성원|몇\s*명|누구|멤버)/,
          id: 'qa_address_book', argsFrom: function (q) { var m = /([가-힣A-Za-z0-9]+(?:팀|실|부|센터))\s*(?:사람|인원|직원|명단|구성원|몇\s*명|누구|멤버)/.exec(q); return { dept: m ? m[1] : '' }; } }
    ];

    // 📅 [2026-12-07 실측] "이번 주 회의실 예약 현황" — 예약 조회가 날짜 하나씩이라 AI 가 날짜를 직접 골라
    //    여러 번 불렀는데, 월을 틀려 2026-02-08~10 을 조회하고 받은 오늘 35건마저 "없음" 으로 답했다.
    //    기간을 한 번에 받게 한다 — 날짜 계산·나누어 부르기는 코드가(백엔드는 하루씩만 안다).
    var ASSET_RANGE_MAX_DAYS = 14;
    // 🚪 [2026-12-14 실측] "내일 오전 회의실 빈 곳 있어?" — 예약 24건만 늘어놓고 빈 방은 셈하지 않았다. 자원(회의실)의 방 목록 − 그 시간과 겹치는 예약 = 빈 방(읽기만, AI 0회)
    // 전자결재 문서 한 장 읽기 — 그룹웨어 화면을 옮기지 않는다(그려진 HTML 만 받는다)
    window._qaApprDocSafe = async function (args) {
        var B = (typeof BACKEND !== 'undefined' ? BACKEND : 'http://127.0.0.1:5000'), num = String((args && args.docNum) || '').trim(), id = String((args && args.docId) || '').trim(), hit = null;
        if (!id) {
            if (!num) throw new Error('docNum 또는 docId 가 필요합니다.');
            var l = await (await fetch(B + '/gw/approval/doclist?box=all&searchtype=docNum&limit=5&keyword=' + encodeURIComponent(num))).json();
            if (l && l.ok === false) throw new Error(l.message || '문서함을 읽지 못했습니다.');
            hit = ((l && l.docs) || []).filter(function (x) { return String(x.docNum || '').toUpperCase() === num.toUpperCase(); })[0];
            if (!hit) {   // 내 문서함에 없으면 통합검색으로 한 번 더(읽기만) — 검색 결과엔 강조 태그가 섞여 온다
                var pl = function (v) { return String(v || '').replace(/<[^>]*>/g, '').trim(); }, s2 = null;
                try { s2 = await (await fetch(B + '/gw/approval/search?onlyApprovalForm=0&keyword=' + encodeURIComponent(num))).json(); } catch (e) { s2 = null; }
                var h2 = ((s2 && s2.items) || []).filter(function (x) { return pl(x.docNum).toUpperCase() === num.toUpperCase(); })[0];
                if (h2) hit = { id: h2.id, docNum: pl(h2.docNum), status: /COMPLETE/i.test(h2.status) ? '완료' : /PROGRESS|ING/i.test(h2.status) ? '진행중' : pl(h2.status) };
            }
            if (!hit) throw new Error('문서번호 ' + num + ' 를 내 문서함과 통합검색에서 찾지 못했습니다.');
            id = String(hit.id);
        }
        var j = await (await fetch(B + '/gw/approval/body-html?docId=' + encodeURIComponent(id))).json();
        if (!j || !j.ok || !j.html) throw new Error((j && j.message) || '문서 내용을 받지 못했습니다.');
        var D = new DOMParser().parseFromString(j.html, 'text/html'), tx = function (e) { return String(e.textContent || '').replace(/\s+/g, ' ').trim(); };
        D.querySelectorAll('style,script,[style*="display:none"],[style*="display: none"]').forEach(function (x) { x.remove(); });
        var sign = [].slice.call(D.querySelectorAll('.sign_member')).map(tx).filter(Boolean).map(function (x) { return /20\d\d\/\d\d\/\d\d/.test(x) ? x : x + ' (아직 도장 없음)'; });
        D.querySelectorAll('.sign_type1_inline,.sign_member_wrap').forEach(function (x) { x.remove(); });
        var rows = [].slice.call(D.querySelectorAll('tr')).filter(function (t) { return !t.querySelector('tr'); }).map(function (t) { return [].slice.call(t.children).map(tx).filter(Boolean).join(' | '); }).filter(Boolean);
        D.querySelectorAll('table').forEach(function (x) { x.remove(); });
        var rest = tx(D.body), body = rows.join('\n') + (rest ? '\n' + rest : ''), full = body.length;
        return { meta: { formName: j.formName, title: j.title, docNum: j.docNum || num, drafterName: j.drafterName, status: hit ? hit.status : '', now: hit ? String(hit.currentUsers || '').trim() : '' }, subject: j.title, draftedAt: String(j.draftedAt || '').slice(0, 16), sign: sign.join(' → '), attachments: hit && hit.attachCount ? hit.attachCount + '개(내용은 못 읽음)' : '', body: body.slice(0, 7000) + (full > 7000 ? '\n…(뒤 ' + (full - 7000) + '자는 줄임)' : '') };
    };
    window._qaFreeRooms = async function (args) {
        var q = String((args && args.q) || ''), now = new Date(), d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        if (/모레/.test(q)) d.setDate(d.getDate() + 2); else if (/내일/.test(q)) d.setDate(d.getDate() + 1);
        var dm = /(20\d\d)-(\d{1,2})-(\d{1,2})/.exec(q) || /(\d{1,2})\s*[\/월.]\s*(\d{1,2})\s*일?/.exec(q);
        if (dm) d = dm.length === 4 ? new Date(+dm[1], +dm[2] - 1, +dm[3]) : new Date(now.getFullYear(), +dm[1] - 1, +dm[2]);
        var ds = d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
        var h0 = 9, h1 = 18, lab = '09:00~18:00';
        if (/오전/.test(q)) { h0 = 9; h1 = 12; lab = '오전 09:00~12:00'; } else if (/오후/.test(q)) { h0 = 13; h1 = 18; lab = '오후 13:00~18:00'; }
        var tm = /(오후\s*)?(\d{1,2})\s*시(?:\s*(\d{1,2})\s*분|\s*반)?\s*(?:부터|~|-|에서)?\s*(?:(오후\s*)?(\d{1,2})\s*시)?/.exec(q);
        if (tm && +tm[2] <= 24) {
            var a0 = +tm[2]; if ((tm[1] || /오후/.test(q)) && a0 < 12) a0 += 12; h0 = a0 + (/반/.test(tm[0]) ? 0.5 : (tm[3] ? +tm[3] / 60 : 0));
            if (tm[5]) { var a1 = +tm[5]; if ((tm[4] || /오후/.test(q)) && a1 < 12) a1 += 12; h1 = a1; } else h1 = h0 + 1;
            var fmt = function (h) { return ('0' + Math.floor(h)).slice(-2) + ':' + (h % 1 ? '30' : '00'); };
            lab = fmt(h0) + '~' + fmt(h1);
        }
        var B = (typeof BACKEND !== 'undefined' ? BACKEND : 'http://127.0.0.1:5000');
        var al = await (await fetch(B + '/gw/assets')).json();
        var assets = (al.assets || []).filter(function (x) { return /회의실|컨퍼런스|conference|video/i.test(x.name) && !/차량/.test(x.name); });
        var res = await window._qaAssetReservationsRange({ date: ds });
        var rs = (res && res.reservations) || [];
        var t0 = new Date(ds + 'T00:00:00').getTime() + h0 * 3600000, t1 = new Date(ds + 'T00:00:00').getTime() + h1 * 3600000;
        var free = [], busy = [];
        for (var i = 0; i < assets.length; i++) {
            var it = await (await fetch(B + '/gw/asset/items?assetId=' + assets[i].id)).json();
            (it.items || []).forEach(function (room) {
                var ov = rs.filter(function (r) { return r.asset === assets[i].name && r.item === room.name && (r.allday || (new Date(r.start).getTime() < t1 && new Date(r.end).getTime() > t0)); });
                var nm = '[' + assets[i].name + '] ' + room.name;
                if (!ov.length) free.push(nm); else busy.push(nm + ' — ' + ov.map(function (r) { return r.allday ? '종일' : String(r.start).slice(11, 16) + '~' + String(r.end).slice(11, 16) + ' ' + (r.user || ''); }).join(', '));
            });
        }
        var L = ['🚪 **' + ds + ' ' + lab + '** 빈 회의실 — ' + free.length + '곳 (예약 ' + rs.length + '건과 맞대 계산, AI 0회 · 예약은 사람이 그룹웨어에서)', ''];
        free.forEach(function (x) { L.push('- ✅ ' + x); });
        if (!free.length) L.push('- 그 시간에 완전히 빈 회의실이 없습니다.');
        if (busy.length) { L.push('', '그 시간에 예약이 걸린 곳(' + busy.length + '):'); busy.slice(0, 15).forEach(function (x) { L.push('- ' + x); }); }
        if (res && res.errors && res.errors.length) L.push('', '⚠️ 일부 예약을 못 읽었습니다: ' + res.errors.slice(0, 3).join(' · '));
        return { count: free.length, summary: L.join('\n') };
    };
    window._qaAssetReservationsRange = async function (args) {
        args = args || {};
        var p = function (n) { return (n < 10 ? '0' : '') + n; };
        var ymd = function (d) { return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()); };
        var parse = function (s) { var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || '')); return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null; };
        var a = parse(args.from) || parse(args.date) || new Date();
        var b = parse(args.to) || (args.from ? a : (parse(args.date) || a));
        if (b < a) { var t = a; a = b; b = t; }
        var days = [];
        for (var d = new Date(a.getFullYear(), a.getMonth(), a.getDate()); d <= b && days.length < ASSET_RANGE_MAX_DAYS; d.setDate(d.getDate() + 1)) days.push(ymd(d));
        var out = [], errs = [];
        for (var i = 0; i < days.length; i++) {
            var qs = 'date=' + days[i] + (args.assetId ? '&assetId=' + encodeURIComponent(args.assetId) : '');
            try {
                var r = await fetch(BACKEND + '/gw/asset/reservations?' + qs);
                var j = await r.json();
                if (!j || j.ok === false) { errs.push(days[i] + ': ' + ((j && j.message) || ('HTTP ' + r.status))); continue; }
                (j.reservations || []).forEach(function (x) { if (!x.error) out.push(x); });
            } catch (e) { errs.push(days[i] + ': ' + (e && e.message || e)); }
        }
        if (errs.length && !out.length) throw new Error('예약 조회 실패 — ' + errs.join(' / '));
        return { date: days.length === 1 ? days[0] : undefined, from: days[0], to: days[days.length - 1], count: out.length, reservations: out,
                 truncated: (b - a) / 86400000 + 1 > ASSET_RANGE_MAX_DAYS || undefined, errors: errs.length ? errs : undefined };
    };

    // 🚪 [2026-12-07 실측] "내일 오후 3시에 1시간 회의실 예약해줘" 에 AI 가 **이미 예약된** 방 넷을 "예약 가능" 으로 나열했다 —
    //    예약 목록에서 빈 방을 거꾸로 셈하는 일을 AI 에 맡긴 탓. 빈 방 계산은 코드가 한다(방 목록 − 그 시간과 겹치는 예약).
    window._qaAssetFree = async function (args) {
        args = args || {};
        var date = args.date, st = String(args.start || ''), en = String(args.end || '');
        if (!/^\d{4}-\d{2}-\d{2}$/.test(String(date || ''))) throw new Error('date(YYYY-MM-DD)가 필요합니다');
        if (!/^\d{1,2}:\d{2}$/.test(st) || !/^\d{1,2}:\d{2}$/.test(en)) throw new Error('start·end(HH:MM)가 필요합니다');
        var mins = function (hm) { var p = String(hm).split(':'); return (+p[0]) * 60 + (+p[1]); };
        var a = mins(st), b = mins(en);
        if (b <= a) throw new Error('끝 시간이 시작보다 빠릅니다');
        var get = async function (path) { var r = await fetch(BACKEND + path); var j = await r.json(); if (!j || j.ok === false) throw new Error((j && j.message) || ('HTTP ' + r.status)); return j; };
        var assets = (await get('/gw/assets')).assets || [];
        var CAR = /차량|car/i;
        assets = assets.filter(function (x) { return args.assetId ? x.id === +args.assetId : !CAR.test(x.name); });
        var free = [], busy = [];
        for (var i = 0; i < assets.length; i++) {
            var as = assets[i];
            var items = (await get('/gw/asset/items?assetId=' + as.id)).items || [];
            var res = (await get('/gw/asset/reservations?date=' + date + '&assetId=' + as.id)).reservations || [];
            items.forEach(function (it) {
                var hit = res.filter(function (r) {
                    if (r.error || r.item !== it.name) return false;
                    if (r.allday) return true;
                    var rs = mins(String(r.start || '').slice(11, 16)), re = mins(String(r.end || '').slice(11, 16));
                    if (String(r.end || '').slice(0, 10) > date) re = 24 * 60;
                    return rs < b && re > a;
                });
                var row = { asset: as.name, assetId: as.id, item: it.name, itemId: it.itemId };
                if (hit.length) { row.bookedBy = hit.map(function (r) { return String(r.start).slice(11, 16) + '~' + String(r.end).slice(11, 16) + ' ' + (r.user || ''); }).join(', '); busy.push(row); }
                else free.push(row);
            });
        }
        return { date: date, start: st, end: en, count: free.length, free: free, busyCount: busy.length, busy: busy,
                 note: 'free 는 그 시간에 겹치는 예약이 없는 방(코드가 계산). 예약 초안엔 free 의 assetId·itemId 를 그대로 쓴다.' };
    };

    // 📥 [2026-12-07 실측] "업무 보관함에 대기 중인 메일 몇 개야" 가 메일 서버 탭의 **미분류 큐**(0건)로 답했다 —
    //    보관함 카드(js/14c TaskInbox, 상태 대기·배치됨…)는 다른 데이터다. 앱이 들고 있는 그대로 읽는다(AI·네트워크 0).
    window._qaTaskInboxStatus = function (args) {
        if (!window.TaskInbox || typeof window.TaskInbox.load !== 'function') throw new Error('업무 보관함이 로드되지 않았습니다');
        if (window.TaskInbox.isReady && !window.TaskInbox.isReady()) throw new Error('업무 보관함을 아직 NAS 에서 읽는 중입니다 — 잠시 뒤 다시 물어 주세요');
        var list = (window.TaskInbox.load() || []).filter(function (it) { return !(window._isPrivMail && window._isPrivMail(((it || {}).mailRaw || {}).subject)); });
        var byStatus = {};
        list.forEach(function (it) { var s = (it && it.status) || '?'; byStatus[s] = (byStatus[s] || 0) + 1; });
        var want = String((args && args.status) || '대기');
        var rows = list.filter(function (it) { return it && (want === '전체' || it.status === want); }).slice(0, 30).map(function (it) {
            var mp = it.matchedProject || {}, c = (mp.candidates || [])[0];
            return {
                title: (it.task && it.task['업무명']) || '(제목 없음)',
                status: it.status,
                project: (typeof _tiProjectOf === 'function') ? _tiProjectOf(it, '(후보 없음)') : ((c && c.model) || '(후보 없음)'),
                candidates: (mp.candidates || []).length,
                confidence: mp.confidence || '',
                from: (it.mailRaw && (it.mailRaw.from || it.mailRaw.sender)) || '',
                date: String(it.addedAt || '').slice(0, 10)
            };
        });
        return { total: list.length, byStatus: byStatus, status: want, count: rows.length, items: rows };
    };

    // 📔 [2026-12-07 실측] "내 오늘 일일보고 작성했어?" 가 그룹웨어 '보고' 를 뒤졌다 — 이 앱의 일일보고(js/59, NAS)를 읽는다.
    window._qaDailyMine = async function (args) {
        if (typeof window.dailyLoad !== 'function') throw new Error('일일보고 기능이 로드되지 않았습니다');
        var key = window.dailyEnsureIdentity ? await window.dailyEnsureIdentity() : '';
        if (!key) throw new Error('내 계정을 몰라 일일보고를 찾을 수 없습니다 — 로그인을 확인해 주세요');
        var p = function (n) { return (n < 10 ? '0' : '') + n; }, t = new Date();
        var f = function (x) { return x.getFullYear() + '-' + p(x.getMonth() + 1) + '-' + p(x.getDate()); };
        // 📆 [2026-12-07 실측] "지난주에 한 일" — AI 가 날짜 셋만 조회하고 나머지 나흘을 "없음" 이라 지어냈고 요일도 틀렸다(11/30 을 일요일).
        //    기간(from~to)을 받으면 날마다 코드가 읽고 요일을 붙여 돌려준다.
        var pd = function (s) { var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || '')); return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null; };
        var from = pd(args && args.from), to = pd(args && args.to);
        if (from && to) {
            if (to < from) { var tmp = from; from = to; to = tmp; }
            var DOWK = ['일', '월', '화', '수', '목', '금', '토'], days = [], n = 0;
            for (var c = new Date(from); c <= to && n < 31; c.setDate(c.getDate() + 1), n++) {
                var r1 = await window._qaDailyMine({ date: f(c), noBack: true });   // 기간 조회는 날마다 그 날만(안 쓴 날마다 앞 14일을 훑어 다른 날 내용이 섞였다)
                days.push({ date: r1.date, dow: DOWK[c.getDay()], written: r1.written, dayType: r1.dayType, count: r1.count, items: r1.items });
            }
            // 📝 [2026-12-11 실측] "이번 주 내 일일보고 안 쓴 날" — 오늘만 보고 "12/11 만 안 씀" 이라 답했다(12/8·12/9 도 비어 있었다).
            //    안 쓴 근무일(토·일 빼고, 오늘까지)을 코드가 세어 결과 줄로도 싣는다(도구 결과는 items 만 표로 넘어간다)
            var todayS = f(t), missing = days.filter(function (x) { return !x.written && x.dow !== '토' && x.dow !== '일' && x.date <= todayS && !x.dayType; });
            var its = [].concat.apply([], days.map(function (x) { return x.items.map(function (it) { return Object.assign({ date: x.date + '(' + x.dow + ')' }, it); }); }));
            missing.forEach(function (x) { its.push({ date: x.date + '(' + x.dow + ')', name: '(일일보고 안 씀 — 날짜·요일은 이 칸 그대로 쓸 것)', project: '', cat: '', note: '', next: '', issue: '' }); });
            return { from: f(from), to: f(to), account: key, writtenDays: days.filter(function (x) { return x.written; }).length,
                     missingDays: missing.map(function (x) { return x.date + '(' + x.dow + ')'; }), days: days, items: its };
        }
        var date = (args && args.date) || f(t);
        var d = await window.dailyLoad(date, key);
        var items = ((d && d.items) || []).map(function (x) {
            return { name: x.name || '', project: x.project || '', cat: x.cat || '',
                     note: x.note || '', next: x.next || '', issue: x.issue || '', fromMail: !!x.fromMail, status: x.status || '', noteKind: x.fromMail && x.note && !/완료/.test(String(x.status || '')) ? '메일에서 받은 할 일(직접 했다는 뜻이 아님)' : '' };
        });
        var res = { date: date, account: key, written: !!(d && (items.length || (d.files || []).length)),
                 dayType: (d && d.dayType) || '', files: d ? (d.files || []).length : 0, count: items.length, items: items };
        // 📅 [2026-12-08 실측] "어제 내가 쓴 일일보고" — 어제가 일요일이라 "없음" 으로 끝났다. 그 날 보고가 없으면
        //    그 앞 14일 안에서 가장 가까운 작성일을 같이 준다(사람은 '지난 근무일' 을 뜻한 경우가 많다). 단일 날짜 조회에만.
        if (!res.written && !(args && args.noBack)) {
            var DOWK2 = ['일', '월', '화', '수', '목', '금', '토'], base = pd(date) || t;
            for (var k = 1; k <= 14; k++) {
                var c2 = new Date(base); c2.setDate(c2.getDate() - k);
                var r2 = await window._qaDailyMine({ date: f(c2), noBack: true });
                if (r2.written) {
                    res.latestWritten = { date: r2.date, dow: DOWK2[c2.getDay()], count: r2.count, items: r2.items };
                    // 결과 줄(items)로도 싣는다 — 도구 결과는 items 를 표로 넘기므로 안 실으면 AI 가 못 본다(날짜 칸으로 구분)
                    res.items = r2.items.map(function (it) { return Object.assign({ date: r2.date + '(' + DOWK2[c2.getDay()] + ') — 가장 가까운 앞 작성일' }, it); });
                    res.note = date + '(' + DOWK2[base.getDay()] + ') 에는 보고가 없다 — 가장 가까운 앞 작성일 ' + r2.date + '(' + DOWK2[c2.getDay()] + ') 의 내용을 latestWritten 에 실었다. 그 날을 보여 주며 그렇다고 말하라.';
                    break;
                }
            }
        }
        return res;
    };

    // ✉️ [2026-12-07 사용자 요청] "수신된 메일을 읽고 앱 정보를 참조해 답변 메일도 써 주는 / 상황 파악해서 업무 담당자에게 메일을 전달해 주는"
    //    메일 목록(gw_mail)엔 발췌뿐이다. 메일 분석으로 간트에 들어온 메일은 **전문**(NAS .eml → Drive → 앞 2,000자)과
    //    그 업무(#G·상태·요약)·담당 역할·담당자 메일 주소(주소록)까지 이어져 있다 — 그걸 한 번에 꺼내 준다(읽기만).
    //    답장·전달은 이 결과를 보고 AI 가 gw_mail_send **초안**을 만들고, 사람이 '발송' 을 입력해야 나간다(js/41).
    // 📇 [2026-12-08 실측] "LNW 고객 담당자 연락처 알려줘" — 사내 주소록(0건)만 뒤지다 도구 호출 글자를 답으로 냈다.
    //    고객 연락처는 그 프로젝트에 들어온 메일의 보낸 사람·받는 사람·참조에 있다(AI 0회, 읽기만).
    window.QA_OWN_MAIL_DOMAINS = window.QA_OWN_MAIL_DOMAINS || ['kortek.co.kr', 'kortek.com'];
    window._qaCustomerContacts = async function (args) {
        var q = String((args && args.q) || '');
        var got = window._qaSourcesFor ? await window._qaSourcesFor(q) : { srcs: [], note: '' };
        var srcs = (got && got.srcs) || [];
        if (!srcs.length) return { count: 0, summary: '읽을 프로젝트가 없다(프로젝트를 열거나 이름을 말해 달라).' };
        var own = window.QA_OWN_MAIL_DOMAINS || [];
        var wantOwn = /사내|우리\s*(팀|회사)|내부/.test(q);
        var people = {}, projSeen = {};
        // 기간(이번 달·지난 달·이번 주·올해) — 메일 날짜로 거른다
        var _now = new Date(), _pad = function (n) { return (n < 10 ? '0' : '') + n; };
        var _ym = function (d) { return d.getFullYear() + '-' + _pad(d.getMonth() + 1); };
        var pFrom = '', pTo = '', pLabel = '';
        if (/이번\s*달|이달|금월/.test(q)) { pFrom = _ym(_now) + '-01'; pTo = _ym(_now) + '-31'; pLabel = '이번 달'; }
        else if (/지난\s*달|전월|저번\s*달/.test(q)) { var _pm = new Date(_now.getFullYear(), _now.getMonth() - 1, 1); pFrom = _ym(_pm) + '-01'; pTo = _ym(_pm) + '-31'; pLabel = '지난 달'; }
        else if (/이번\s*주|금주/.test(q)) { var _w = new Date(_now); _w.setDate(_now.getDate() - ((_now.getDay() + 6) % 7)); var _we = new Date(_w); _we.setDate(_w.getDate() + 6); pFrom = _ym(_w) + '-' + _pad(_w.getDate()); pTo = _ym(_we) + '-' + _pad(_we.getDate()); pLabel = '이번 주'; }
        else if (/올해|금년/.test(q)) { pFrom = _now.getFullYear() + '-01-01'; pTo = _now.getFullYear() + '-12-31'; pLabel = '올해'; }
        else { var _rm = /최근\s*(한|1|일|두|2|세|3)?\s*(달|개월|주일?|주)|지난\s*(\d+)\s*일|최근\s*(\d+)\s*일/.exec(q);
            if (_rm) {   // [2026-12-08 실측] "지난 한 달 동안" — 기간 말이 없어 전체를 셌다
                var _n = { '한': 1, '1': 1, '일': 1, '두': 2, '2': 2, '세': 3, '3': 3 }[_rm[1] || '한'] || 1, _days;
                if (_rm[3] || _rm[4]) _days = +(_rm[3] || _rm[4]); else _days = /주/.test(_rm[2]) ? 7 * _n : 30 * _n;
                var _f = new Date(_now); _f.setDate(_now.getDate() - _days + 1);
                pFrom = _ym(_f) + '-' + _pad(_f.getDate()); pTo = _ym(_now) + '-' + _pad(_now.getDate()); pLabel = '최근 ' + _days + '일';
            } }
        if (!pLabel && /지난\s*한\s*달|한\s*달\s*(간|동안)/.test(q)) { var _f2 = new Date(_now); _f2.setDate(_now.getDate() - 29); pFrom = _ym(_f2) + '-' + _pad(_f2.getDate()); pTo = _ym(_now) + '-' + _pad(_now.getDate()); pLabel = '최근 30일'; }
        var _md = function (mr) { var v = String(mr.date || ''); var m1 = v.match(/(\d{4})[-.\/](\d{1,2})[-.\/](\d{1,2})/); if (m1) return m1[1] + '-' + _pad(+m1[2]) + '-' + _pad(+m1[3]); var t = Date.parse(v); if (!isNaN(t)) { var d = new Date(t); return _ym(d) + '-' + _pad(d.getDate()); } return ''; };
        var wantRank = /가장\s*많|많이\s*(온|보낸|받은)|고객사\s*별|회사\s*별|도메인\s*별|순위|랭킹|top/i.test(q);
        var mailsByDom = {}, mailSeen = {};
        var addrRe = /(?:"?([^"<>,;]{1,60}?)"?\s*)?<?([A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,})>?/g;
        srcs.forEach(function (src) {
            (src.gd || []).forEach(function (row) {
                var mr = row && row._mailRaw;
                if (!mr) return;
                var _d = _md(mr);
                if (pFrom && !(_d && _d >= pFrom && _d <= pTo)) return;
                // 고객사별 메일 수 — 그 메일의 보낸·받는·참조 어디든 그 회사 주소가 있으면 1건(같은 메일은 한 번), 그 회사가 보낸 것은 따로 센다
                var _mk = (window.mailKeyOf ? window.mailKeyOf(mr) : '') || (String(mr.subject || '') + '|' + _d + '|' + String(mr.sender || ''));
                if (!mailSeen[_mk]) {
                    mailSeen[_mk] = 1;
                    var _doms = {}, _sdom = '';
                    ['sender', 'to', 'cc'].forEach(function (f) {
                        String(mr[f] || '').replace(/@([A-Za-z0-9.\-]+\.[A-Za-z]{2,})/g, function (_x, dd) {
                            dd = dd.toLowerCase();
                            if (own.some(function (d) { return dd === d || dd.slice(-d.length - 1) === '.' + d; })) return _x;
                            _doms[dd] = 1; if (f === 'sender') _sdom = dd; return _x;
                        });
                    });
                    Object.keys(_doms).forEach(function (dd) {
                        var o = mailsByDom[dd] || (mailsByDom[dd] = { n: 0, from: 0 });
                        o.n++; if (dd === _sdom) o.from++;
                    });
                }
                ['sender', 'to', 'cc'].forEach(function (f) {
                    var txt = String(mr[f] || ''), m;
                    addrRe.lastIndex = 0;
                    while ((m = addrRe.exec(txt))) {
                        var em = m[2].toLowerCase(), dom = em.split('@')[1];
                        var isOwn = own.some(function (d) { return dom === d || dom.slice(-d.length - 1) === '.' + d; });
                        if (isOwn !== wantOwn) continue;
                        var nm = String(m[1] || '').replace(/^[\s,;'"]+|[\s,;'"]+$/g, '');
                        if (/@/.test(nm)) nm = '';
                        var p0 = people[em] || (people[em] = { email: em, dom: dom, name: '', n: 0, last: '', asSender: 0, projects: {} });
                        if (nm && (!p0.name || nm.length > p0.name.length)) p0.name = nm;
                        p0.n++; if (f === 'sender') p0.asSender++;
                        var d = String(mr.date || '').slice(0, 10);
                        if (d > p0.last) p0.last = d;
                        p0.projects[src.label || ''] = 1; projSeen[src.label || ''] = 1;
                    }
                });
            });
        });
        // 질문에 든 말(LNW·ZITRO·회사 도메인 조각)로 거른다 — 맞는 게 없으면 거르지 않는다
        var words = q.toLowerCase().split(/[^a-z0-9가-힣.]+/).filter(function (w) { return w.length >= 2 && !/^(고객|담당자?|연락처|이메일|메일|주소|알려줘|알려|줘|뭐야|누구|사람|전화|번호|프로젝트|the)$/.test(w); });
        var list = Object.keys(people).map(function (k) { return people[k]; });
        var byWord = list.filter(function (x) { return words.some(function (w) { return x.dom.indexOf(w) >= 0 || x.name.toLowerCase().indexOf(w) >= 0; }); });
        var filtered = byWord.length ? byWord : list;
        // [2026-12-08 실측] "메일 많이 보낸 사람 순위" — 주고받은 수로 줄 세웠다. '보낸·발신' 이면 보낸 수로
        var bySent = /보낸|발신|보내는/.test(q);
        filtered.sort(function (a, b) { return bySent ? (b.asSender - a.asSender) || (b.n - a.n) : b.n - a.n; });
        if (bySent) filtered = filtered.filter(function (x) { return x.asSender > 0; });
        var L = [(pLabel ? '[' + pLabel + ' ' + pFrom + ' ~ ' + pTo.replace(/-31$/, '-말') + ' 메일만] ' : '') + (bySent ? '[보낸 메일 수 순] ' : '') + (wantOwn ? '사내' : '고객·외부') + ' 연락처 — 프로젝트 ' + Object.keys(projSeen).length + '개(' + Object.keys(projSeen).slice(0, 6).join(', ') + ')의 메일 보낸 사람·받는 사람·참조에서 모음'
                 + (byWord.length ? ' · "' + words.join(' ') + '" 로 거름' : '')];
        var byDom = {}; filtered.forEach(function (x) { (byDom[x.dom] = byDom[x.dom] || []).push(x); });
        var shown = 0;
        if (bySent) {   // 순위는 회사로 묶지 않고 한 줄로
            filtered.slice(0, 30).forEach(function (x, i) { shown++; L.push('  ' + (i + 1) + '. ' + (x.name || '(이름 없음)') + ' <' + x.email + '> · 보낸 메일 ' + x.asSender + '건(주고받은 것 ' + x.n + ')' + (x.last ? ' · 마지막 ' + x.last : '')); });
            byDom = {};
        }
        Object.keys(byDom).sort(function (a, b) { return byDom[b].length - byDom[a].length; }).forEach(function (dm) {
            if (shown >= 40) return;
            L.push('■ @' + dm + ' — ' + byDom[dm].length + '명');
            byDom[dm].forEach(function (x) {
                if (shown >= 40) return; shown++;
                L.push('  - ' + (x.name || '(이름 없음)') + ' <' + x.email + '> · 메일 ' + x.n + '건(보낸 것 ' + x.asSender + ')' + (x.last ? ' · 마지막 ' + x.last : ''));
            });
        });
        if (filtered.length > shown) L.push('  … 외 ' + (filtered.length - shown) + '명');
        if (!filtered.length) L.push('(메일 머리에서 찾은 주소가 없다 — 메일이 들어오지 않은 프로젝트이거나 원문 머리가 없다)');
        var domRank = Object.keys(mailsByDom).sort(function (a, b) { return mailsByDom[b].n - mailsByDom[a].n || mailsByDom[b].from - mailsByDom[a].from; });
        var vizOut = null;
        if (wantRank || pLabel) {
            var RL = ['고객사(메일 주소 도메인)별 메일 수' + (pLabel ? ' — ' + pLabel + ' (' + pFrom + ' ~ ' + pTo.replace(/-31$/, '-말') + ')' : '') + ' · 그 회사 주소가 보낸·받는·참조에 있으면 1건, 같은 메일은 한 번, 사내 도메인 제외 — 이 숫자로 순위를 답하라'];
            if (!domRank.length) RL.push('  (그 기간에 들어온 고객 메일이 없다)');
            domRank.slice(0, 15).forEach(function (dm, i) { RL.push('  ' + (i + 1) + '. @' + dm + ' — ' + mailsByDom[dm].n + '건(그 회사가 보낸 것 ' + mailsByDom[dm].from + ')'); });
            L.unshift(RL.join('\n'));
            if (domRank.length && window._qaViz && window._qaViz.bars) {
                try {
                    vizOut = window._qaViz.bars({ title: '고객사별 메일 수' + (pLabel ? ' · ' + pLabel : ''), unit: '건', oneColor: true,
                        items: domRank.slice(0, 12).map(function (dm) { return { label: '@' + dm, value: mailsByDom[dm].n, text: mailsByDom[dm].n + '건 (보냄 ' + mailsByDom[dm].from + ')' }; }) });
                } catch (e) {}
            }
        }
        if (got.note) L.push(got.note);
        L.push('(전화번호는 메일 머리에 없다 — 필요하면 메일 서명을 보라고 하라. 주소록에 없는 사람일 수 있다.)');
        var _ret = { count: filtered.length, summary: L.join('\n') };
        if (vizOut) _ret.visual = vizOut;
        return _ret;
    };

    window._qaMailContext = async function (args) {
        var q = String((args && args.q) || '').trim();
        var stop = /^(메일|답장|답변|회신|전달|포워드|써줘|써|줘|해줘|보내|보내줘|작성|초안|담당자|담당|에게|한테|내용|읽고|읽어|확인|관련|그|이|저|건|어제|오늘|받은|온|수신|수신된|메일에|메일을|답장을|답장해줘)$/;
        var toks = (window._searchTokens ? window._searchTokens(q) : q.split(/\s+/)).filter(function (w) { return w && w.length >= 2 && !stop.test(w); });
        // [2026-12-07 실측] "ZITRO 신뢰성 메일 답장" 에 열린 STELLAR32 의 '신뢰성' 메일을 집었다 — ① 질문에 이름 든 프로젝트도 훑고
        //    ② 낱말 대부분(60%)이 맞는 메일만 고른다
        var srcs = [];
        try { var got = window._qaSourcesFor ? await window._qaSourcesFor(q) : null; if (got && got.srcs) srcs = got.srcs.slice(); } catch (e) { /* 열린 것만 */ }
        if (!srcs.some(function (s) { return s.open; }) && (window.globalData || []).length > 1) {
            var pm0 = window.projectMeta || {};
            srcs.push({ open: true, gd: window.globalData, ci: window.colIdx || {}, meta: pm0, members3: (window.tabData || {}).projectMembers3 || [], label: pm0.프로젝트명 || pm0.모델명 || '' });
        }
        if (!srcs.length) return { summary: '열린 프로젝트가 없다 — 메일 분석으로 들어온 메일은 프로젝트 간트에 있다. 그룹웨어 받은편지함은 gw_mail(keyword)로 본다(발췌만).' };
        var need = toks.length ? Math.max(1, Math.ceil(toks.length * 0.6)) : 0;
        var hits = [];
        srcs.forEach(function (src) {
            var gd = src.gd || [], ci = src.ci || {};
            for (var i = 1; i < gd.length; i++) {
                var row = gd[i];
                if (!row || !(window._ganttRowIsMail && window._ganttRowIsMail(row, ci))) continue;
                var mr = row._mailRaw || {};
                var content = ci.content >= 0 ? String(row[ci.content] || '') : '';
                var c = window._mailContentParse ? (window._mailContentParse(content) || {}) : {};
                var subj = mr.subject || c.source || '';
                var hay = ([subj, mr.sender || '', content, src.label || '', (src.meta || {}).고객사 || ''].join(' ')).toLowerCase();
                var matched = 0, score = 0;
                toks.forEach(function (w) { var lw = w.toLowerCase(); if (hay.indexOf(lw) >= 0) { matched++; score += (subj.toLowerCase().indexOf(lw) >= 0 ? 3 : 1); } });
                if (toks.length && matched < need) continue;
                hits.push({ g: i, src: src, row: row, mr: mr, c: c, subj: subj, score: score, ts: row._calcStartTs || 0, ci: ci });
            }
        });
        // ↔ [2026-12-28 실측] "샘플 요청한 분께 답장" 에 우리가 샘플을 부탁한 업체의 회신을 골라 거꾸로 썼다 → 줄기를 누가 시작했는지 보고, 우리가 부탁한 것은 뒤로 + 방향을 적어 준다
        var isOwn = function (a) { return /@kortek\./i.test(String(a || '')); }, base = function (t) { return String(t || '').replace(/^\s*((re|fw|fwd|답장|회신)\s*:\s*)+/i, '').replace(/\s+/g, '').toLowerCase(); }, began = {};
        srcs.forEach(function (src) { (src.gd || []).forEach(function (row) { var m = row && row._mailRaw, t = m && Date.parse(m.date || ''); if (!m || !m.subject || !t) return; var b = base(m.subject); if (!began[b] || t < began[b].t) began[b] = { t: t, own: isOwn(m.sender), ext: /@(?!kortek\.)[\w\-]+\./i.test(String(m.to || '')), re: /^\s*(re|답장|회신)\s*:/i.test(m.subject) }; }); });
        var asker = /(요청|부탁|문의|물어)\S*\s*(하신\s*|한\s*)?(분|사람|쪽|곳|고객|업체)|(요청|문의)\s*(온|받은|들어온)/.test(q + ' ' + String((window._ganttQaHistory || []).filter(function (h) { return h.role === 'user'; }).slice(-1).map(function (h) { return h.text; })));
        hits.forEach(function (h) { var b = began[base(h.subj)]; h.weAsked = !!b && (b.own && b.ext || !isOwn(h.mr.sender) && !b.own && b.re); if (asker && h.weAsked) h.score -= 100; });
        // 🔗 [2026-12-29 실측] "그거 관련 메일" 에 앞 답의 일은 다른 프로젝트 것인데 부품 이름이 같은 열린 프로젝트 메일을 냈다 → 앞 답에 프로젝트 이름이 있으면 그 프로젝트 메일만
        var pv = window._qaPrevTalk9;
        if (pv && Date.now() - pv.at < 120000 && hits.length) {
            var nz = function (t) { return String(t || '').toLowerCase().replace(/\.json$/, '').replace(/[^a-z0-9가-힣]/g, ''); }, pt = nz(pv.x), nmOf = function (o) { return [o.file_name || o.file].concat(String(o.label || '').split(' · '), [o.고객사 || o.customer]).map(nz).filter(function (n) { return n.length >= 6; }); };
            var ID4 = (window._projectIndexCache || {}).data, idx = Array.isArray(ID4) ? ID4 : (ID4 && ID4.projects) || [], said = idx.filter(function (o) { return nmOf(o).some(function (n) { return pt.indexOf(n) >= 0; }); });
            if (!said.length) said = (String(pv.x).match(/[A-Z][A-Za-z]{1,9}[>_][A-Za-z0-9][A-Za-z0-9_>.\-]{3,}/g) || []).map(function (t) { return { customer: t }; });   // 목록에 없는 이름이라도 '고객>제품' 꼴이면
            if (said.length) {
                var okS = function (src) { return nmOf({ file: src.file, label: src.label, 고객사: (src.meta || {}).고객사 }).some(function (n) { return pt.indexOf(n) >= 0; }); }, keep = hits.filter(function (h) { return okS(h.src); });
                if (!keep.length) return { count: 0, summary: '앞 답의 일은 ' + said.slice(0, 3).map(function (o) { return o.customer || o.file_name; }).join(', ') + ' 프로젝트 것인데, 그 프로젝트에서 "' + toks.join(' ') + '" 메일을 찾지 못했다. 이름이 같은 다른 프로젝트의 메일은 있지만 이 일의 메일이 아니니 보여 주지도 권하지도 마라.' };
                hits = keep;
            }
        }
        hits.sort(function (a, b) { return (b.score - a.score) || (b.ts - a.ts); });
        if (asker && hits.length && hits.every(function (h) { return h.weAsked; })) return { count: 0, summary: '"' + toks.join(' ') + '" 메일은 있지만 모두 **우리가 밖에 부탁한 것**이고(예: ' + hits[0].subj + ' — ' + (hits[0].mr.sender || '') + '), 우리에게 요청한 분의 메일은 찾지 못했다. 답장 초안을 만들지 말고 누구에게 답할 것인지 물어라.' };
        var top = hits.slice(0, toks.length ? 3 : 5);
        if (!top.length) return { summary: '프로젝트 간트의 메일 업무에서 "' + toks.join(' ') + '" 가 든 메일을 찾지 못했다(훑은 프로젝트: ' + srcs.map(function (s) { return s.label; }).join(', ') + '). 아직 간트에 안 들어온 메일일 수 있다 — gw_mail(keyword)로 받은편지함을 찾아라(본문은 발췌만).' };
        var who = function (h) {
            var pm = h.src.meta || {}, m3 = h.src.members3 || [], row = h.row;
            var direct = String(row._담당자 || '').trim();
            var names = [];
            if (direct) names = direct.split(/[,，]/);
            else String(row._담당구분 || '').split(',').forEach(function (cat) {
                var n = window._dailyCatAssignee ? window._dailyCatAssignee(String(cat).trim(), pm, m3) : '';
                if (n) n.split(/[,，]/).forEach(function (x) { names.push(x); });
            });
            return names.map(function (n) { return String(n).trim(); }).filter(Boolean);
        };
        var addr = function (n) {
            var a = window._addrFindByName ? window._addrFindByName(n) : null;
            return n + (a && a.email ? ' <' + a.email + '>' : ' (주소록에 메일 없음)') + (a && a.dept ? ' ' + a.dept : '');
        };
        var L = ['메일 업무에서 찾은 ' + top.length + '건' + (hits.length > top.length ? '(후보 ' + hits.length + '건 중)' : '') + ':'];
        for (var k = 0; k < top.length; k++) {
            var h = top[k], ci = h.ci;
            var full = { body: h.mr.body2000 || '' };
            if (k === 0 && window._mbFullBody) { try { full = await window._mbFullBody(h.mr); } catch (e) { /* 앞부분만 */ } }
            var st = ci.status >= 0 ? String(h.row[ci.status] || '') : '';
            var name = h.row._level === 0 ? h.row._origDev : (h.row['_origT' + h.row._level] || (ci.wbs >= 0 ? h.row[ci.wbs] : ''));
            L.push('', '■ [' + (h.src.label || '') + (h.src.open ? '' : ', 그 프로젝트 파일') + '] ' + (h.src.open ? '#G' + h.g + ' ' : '') + String(name || '').replace(/\s*＊AI📧?\s*$/, '') + ' [' + (window._ganttStatusLabel ? window._ganttStatusLabel(st) : st) + '] · 담당 구분 ' + (h.row._담당구분 || '-'));
            L.push('  메일 제목: ' + h.subj);
            L.push('  보낸 사람: ' + (h.mr.sender || '-') + ' · 받는 사람: ' + (h.mr.to || '-') + (h.mr.cc ? ' · 참조: ' + h.mr.cc : '') + ' · 날짜: ' + (h.mr.date || '-'));
            if (h.weAsked) L.push('  ↔ 방향: 우리가 이 회사에 부탁한 일이다' + (isOwn(h.mr.sender) ? '(우리가 보낸 메일).' : ' — 이 메일은 그 회사의 답이다(이 사람이 우리에게 요청한 것이 아니다).'));
            // 📬 [2026-12-28 실측] 원인·대책 요청 초안이 다음 날 메일에서 취소된 일을 아직 할 일로 적었다(편지함에만 있던 메일) → 같은 제목의 뒤 메일을 같이 준다
            if (k === 0 && window._qaBoxLater9 && window._qaBoxAfter8) { try { var ts8 = Date.parse(h.mr.date || '') || h.ts || 0, AF8 = ts8 ? window._qaBoxAfter8(await window._qaBoxLater9(Date.now() - 14 * 864e5), h.subj, ts8) : []; if (AF8.length) L.push('  📬 이 메일 뒤에 같은 제목으로 오간 메일(편지함, 앞부분만) — 앞의 부탁을 바꾸거나 취소했으면 이것을 따르고, 끝난 일을 다시 부탁하지 마라:\n' + AF8.map(function (y) { return '     - ' + new Date(y.t).toLocaleString('sv').slice(5, 16) + ' ' + y.w + ': ' + String(y.c || '').slice(0, 260); }).join('\n')); } catch (e8) { } }
            var owners = who(h);
            L.push('  업무 담당자: ' + (owners.length ? owners.map(addr).join(', ') : '(담당 구분·담당자 없음)'));
            // 본문·요약에 나온 사람(이름+직함) — 주소록에서 찾은 메일 주소만 쓴다(지어내지 않게)
            var txt = [h.c.core, h.c.todo, h.c.issue].join(' ');
            var mentioned = [];
            (txt.match(/[가-힣]{2,4}(?=\s*(책임|선임|수석|매니저|팀장|파트장|님|대리|과장|부장|차장|이사|프로))/g) || []).forEach(function (n) { if (mentioned.indexOf(n) < 0 && owners.indexOf(n) < 0) mentioned.push(n); });
            if (mentioned.length) L.push('  내용에 나온 사람: ' + mentioned.slice(0, 8).map(addr).join(', '));
            if (h.c.core) L.push('  핵심내용: ' + String(h.c.core).slice(0, 300));
            if (h.c.todo) L.push('  To do: ' + String(h.c.todo).slice(0, 300));
            if (h.c.issue) L.push('  문제점: ' + String(h.c.issue).slice(0, 300));
            var body = String(full.body || '').replace(/\r/g, '');
            L.push('  본문' + (k === 0 ? '(' + (full.source || 'preview') + ')' : '(앞부분)') + ':\n' + body.slice(0, k === 0 ? 4000 : 600).split('\n').map(function (x) { return '    ' + x; }).join('\n'));
        }
        // [2026-12-07 실측] 답장 서명을 '개발3팀 박지웅입니다' 로 지어냈다(쓰는 사람은 박용훈) — 쓰는 사람을 적어 준다
        var meName = (window.getActiveUserName && window.getActiveUserName()) || window.currentUserName || '';
        var meA = meName && window._addrFindByName ? window._addrFindByName(meName) : null;
        L.push('', '✍️ 메일 쓰는 사람(나): ' + (meName ? meName + (meA && meA.title ? ' ' + meA.title : '') + (meA && meA.dept ? ' · ' + meA.dept : '') + (meA && meA.email ? ' <' + meA.email + '>' : '') : '(모름 — 서명은 비워 둔다)')
               + ' — 서명·인사는 이 사람으로. 참조(cc)에 내 주소는 넣지 않는다.');
        L.push('', '(답장은 보낸 사람에게, 담당자 전달은 업무 담당자에게 gw_mail_send 초안을 만든다 — 메일 주소는 **위에 적힌 것만** 쓴다(없으면 "주소록에 없음" 이라고 묻는다). 본문에 앱 정보(일정·상태·사양)를 근거와 함께. 발송은 사람이 확인한다.)');
        return { count: top.length, summary: L.join('\n') };
    };

    // 👥 [2026-12-07 실측] "어제 일일보고 누가 안 썼어" — "전체 미작성자 조회 기능이 없다" 고 답했다. 일일보고 하루 보기와 같은 규칙:
    //    명단(사용 안 함 제외)과 그 날 파일을 맞대고, 명단이 비면 쓴 사람만(없는 명단을 '전원 미작성' 으로 말하지 않는다), 쉬는 날은 그렇다고 적는다.
    window._qaDailyTeam = async function (args) {
        if (typeof window.dailyLoadDay !== 'function') throw new Error('일일보고 기능이 로드되지 않았습니다');
        var p = function (n) { return (n < 10 ? '0' : '') + n; }, t = new Date();
        var date = (args && args.date) || (t.getFullYear() + '-' + p(t.getMonth() + 1) + '-' + p(t.getDate()));
        if (window.dailyEnsureIdentity) { try { await window.dailyEnsureIdentity(); } catch (e) { /* 계정 모름 */ } }
        var roster = [];
        try { roster = (await window.dailyLoadRoster()) || (window._dailyRoster ? window._dailyRoster() : []); } catch (e) { roster = window._dailyRoster ? window._dailyRoster() : []; }
        var docs = await window.dailyLoadDay(date);
        var by = {};
        docs.forEach(function (d) { by[String(d.key || '').toLowerCase()] = d; });
        var people = (roster || []).filter(function (m) { return m && m.active !== false; });
        var DOWK = ['일', '월', '화', '수', '목', '금', '토'];
        var off = window._dailyOffDay ? window._dailyOffDay(date) : false;
        var typeTxt = function (d) { var x = (window.DAILY_DAY_TYPES || []).filter(function (y) { return y.key === d.dayType; })[0]; return x ? x.ko : ''; };
        var rows = people.map(function (m) {
            var d = by[String(m.key || '').toLowerCase()];
            return { name: m.name || m.key, written: !!d, dayType: d ? typeTxt(d) : '', count: d ? (d.items || []).length : 0 };
        });
        var known = {};
        people.forEach(function (m) { known[String(m.key || '').toLowerCase()] = 1; });
        docs.forEach(function (d) { if (!known[String(d.key || '').toLowerCase()]) rows.push({ name: (d.name || d.key) + ' (명단 밖)', written: true, dayType: typeTxt(d), count: (d.items || []).length }); });
        var missing = rows.filter(function (r) { return !r.written; }).map(function (r) { return r.name; });
        var wrote = rows.filter(function (r) { return r.written; }).map(function (r) { return r.name + (r.dayType ? '(' + r.dayType + ')' : '') + ' 업무 ' + r.count; });
        var dw = DOWK[new Date(date + 'T00:00:00').getDay()];
        // 📄 [2026-12-08 실측] "어제 팀원들 일일보고 요약해줘" — 몇 명이 썼는지만 줘서 요약할 거리가 없었다. 쓴 사람마다 업무 줄을 싣는다
        var detail = [];
        var one = function (v, n) { return String(v || '').replace(/\s+/g, ' ').slice(0, n); };
        docs.forEach(function (d) {
            var its = (d.items || []).slice(0, 6).map(function (it) {
                var bits = [it.name || '(제목 없음)'];
                if (it.project) bits.push('[' + it.project + ']');
                if (it.note) bits.push((it.fromMail && !/완료/.test(String(it.status || '')) ? '메일에서 받은 할 일(했는지는 모름): ' : '한 일: ') + one(it.note, 90));
                if (it.next) bits.push('할 일: ' + one(it.next, 70));
                if (it.issue) bits.push('막힌 일: ' + one(it.issue, 70));
                return '   - ' + bits.join(' · ');
            });
            if (its.length) detail.push(' ▸ ' + (d.name || d.key) + ((d.items || []).length > 6 ? ' (업무 ' + d.items.length + '개 중 6개)' : '') + '\n' + its.join('\n'));
        });
        // 🗓 쉬는 날에 아무도 안 썼으면 바로 앞 근무일 보고를 같이(사람은 '지난 근무일' 을 뜻한 경우가 많다)
        var prevNote = '';
        if (!docs.length && off && !(args && args.noBack)) {
            for (var kb = 1; kb <= 7; kb++) {
                var cb = new Date(date + 'T00:00:00'); cb.setDate(cb.getDate() - kb);
                var ds = cb.getFullYear() + '-' + p(cb.getMonth() + 1) + '-' + p(cb.getDate());
                if (window._dailyOffDay && window._dailyOffDay(ds)) continue;
                var r2 = await window._qaDailyTeam({ date: ds, noBack: true });
                prevNote = '\n\n★ ' + date + '(' + dw + ') 은 쉬는 날이라 아무도 안 썼다 — 바로 앞 근무일 ' + r2.date + ' 보고를 아래에 싣는다(그 날 것으로 답하라):\n' + r2.summary;
                break;
            }
        }
        return { date: date + '(' + dw + ')', offDay: off, rosterCount: people.length, missingCount: missing.length,
                 summary: date + '(' + dw + ')' + (off ? ' — 쉬는 날(주말·휴일)이라 미작성으로 보지 않는 날이다' : '')
                        + (people.length ? '' : ' — 팀 명단이 비어 있어 쓴 사람만 안다(미작성은 판정 못 함)')
                        + '\n작성 ' + wrote.length + '명: ' + (wrote.join(', ') || '없음')
                        + (people.length ? '\n미작성 ' + missing.length + '명: ' + (missing.join(', ') || '없음') : '')
                        + (detail.length ? '\n\n쓴 내용:\n' + detail.join('\n') : '') + prevNote };
    };

    // 🙋 [2026-12-07 사용자 질문 "정민희가 담당하는 프로젝트는 뭐야?"] 사람 이름 → 그 사람이 PM(프로젝트 담당자)이거나
    //    멤버(…담당자 칸)로 든 프로젝트. 프로젝트 색인(project_index)의 assignee·members 를 본다(파일을 안 연다).
    window._qaPersonProjects = async function (args) {
        var name = String((args && args.name) || '').replace(/\s+/g, '').trim();
        if (!name) return { summary: '사람 이름을 못 읽었다.' };
        var idx = window._msLoadProjectIndex ? await window._msLoadProjectIndex() : [];
        var has = function (v) {
            return String(v || '').split(/[,，/·]/).some(function (x) { var n = x.replace(/\s+/g, '').replace(/(책임|선임|매니저|팀장|파트장|수석|연구원|님)$/g, ''); return n === name; });
        };
        var pmOf = [], memOf = [];
        (idx || []).forEach(function (e) {
            var label = String(e.file_name || '').replace(/\.json$/i, '') + (e.team ? ' (' + e.team + ')' : '') + (String(e.completed) === 'true' || e.completed === true ? ' [완료]' : '');
            if (has(e.assignee)) pmOf.push(label);
            else if ((e.members || []).some(has)) memOf.push(label);
        });
        var L = [name + ' — PM(프로젝트 담당자) ' + pmOf.length + '개 · 멤버(역할 담당자) ' + memOf.length + '개 (프로젝트 색인 ' + (idx || []).length + '개 중)'];
        if (pmOf.length) L.push('PM: ' + pmOf.join(', '));
        if (memOf.length) L.push('멤버: ' + memOf.join(', '));
        if (!pmOf.length && !memOf.length) L.push('색인에 이 이름이 담당자로 든 프로젝트가 없다(이름 철자·직함이 붙어 있는지, 다른 팀 프로젝트인지 확인).');
        L.push('(역할별 자세한 담당은 그 프로젝트 이름으로 qa_project_info 를 부르면 나온다.)');
        return { count: pmOf.length + memOf.length, summary: L.join('\n') };
    };

    // 🗓👥 [2026-12-07 사용자 요청 "팀원 주간 보고 부탁해"] 팀원마다 그 주(월~일) 일일보고를 모아 한 일·할 일·막힌 일로 정리할 재료.
    //    주 초(월·화)에 '이번 주' 를 물으면 지난주를 본다(아직 쓴 게 거의 없다). 날마다 dailyLoadDay 한 번 — 7번 읽는다.
    window._qaTeamWeek = async function (args) {
        if (typeof window.dailyLoadDay !== 'function') throw new Error('일일보고 기능이 로드되지 않았습니다');
        var q = String((args && args.q) || '');
        var p = function (n) { return (n < 10 ? '0' : '') + n; };
        var f = function (d) { return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()); };
        var t = new Date(); t.setHours(0, 0, 0, 0);
        var mon = new Date(t); mon.setDate(t.getDate() - ((t.getDay() + 6) % 7));
        var last = /지난\s*주|전주|last\s*week/i.test(q) || (!/이번\s*주|금주|this\s*week/i.test(q) && (t - mon) < 2 * 86400000);
        if (last) mon.setDate(mon.getDate() - 7);
        if (window.dailyEnsureIdentity) { try { await window.dailyEnsureIdentity(); } catch (e) { /* 계정 모름 */ } }
        var roster = [];
        try { roster = (await window.dailyLoadRoster()) || []; } catch (e) { roster = window._dailyRoster ? window._dailyRoster() : []; }
        var people = roster.filter(function (m) { return m && m.active !== false; });
        var by = {}, names = {};
        people.forEach(function (m) { var k = String(m.key || '').toLowerCase(); by[k] = []; names[k] = m.name || m.key; });
        var DOWK = ['일', '월', '화', '수', '목', '금', '토'], days = [];
        for (var i = 0; i < 7; i++) {
            var d = new Date(mon); d.setDate(mon.getDate() + i);
            var ds = f(d);
            if (d > t) break;
            days.push(ds);
            var docs = [];
            try { docs = await window.dailyLoadDay(ds); } catch (e) { /* 그 날 못 읽음 */ }
            docs.forEach(function (doc) {
                var k = String(doc.key || '').toLowerCase();
                if (!by[k]) { by[k] = []; names[k] = (doc.name || doc.key) + ' (명단 밖)'; }
                (doc.items || []).forEach(function (it) {
                    by[k].push({ d: ds.slice(5) + '(' + DOWK[d.getDay()] + ')', name: it.name || '', project: it.project || '', cat: it.cat || '',
                                 note: it.note || '', next: it.next || '', issue: it.issue || '', got: !!it.fromMail && !/완료/.test(String(it.status || '')) });
                });
                if (!(doc.items || []).length && (doc.dayType || doc.aiDone)) by[k].push({ d: ds.slice(5) + '(' + DOWK[d.getDay()] + ')', name: '(' + (doc.dayType || '보고') + ')', note: doc.aiDone || '', next: doc.next || '', issue: doc.issue || '' });
            });
        }
        var cut = function (s, n) { s = String(s || '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1) + '…' : s; };
        var L = ['팀원 주간 일일보고 모음 ' + days[0] + ' ~ ' + days[days.length - 1] + (last ? ' (지난주)' : ' (이번 주)') + ' — 명단 ' + people.length + '명'];
        Object.keys(by).forEach(function (k) {
            var rows = by[k];
            var wroteDays = {}; rows.forEach(function (r) { wroteDays[r.d] = 1; });
            L.push('', '■ ' + names[k] + ' — 보고 ' + Object.keys(wroteDays).length + '일 · 항목 ' + rows.length + '개');
            rows.slice(0, 25).forEach(function (r) {
                L.push('  - ' + r.d + ' ' + cut(r.name, 40) + (r.project ? ' [' + cut(r.project, 24) + ']' : '') + (r.cat ? ' {' + r.cat + '}' : '')
                       + (r.note ? (r.got ? ' | 메일에서 받은 할 일(했는지는 모름): ' : ' | 한 일: ') + cut(r.note, r.got ? 70 : 110) : '') + (r.next ? ' | 할 일: ' + cut(r.next, 80) : '') + (r.issue ? ' | 막힌 일: ' + cut(r.issue, 80) : ''));
            });
            if (rows.length > 25) L.push('  … 외 ' + (rows.length - 25) + '개');
        });
        L.push('', '(날짜 옆 괄호 요일은 코드가 단 것이니 그대로 옮겨라 — 바꾸지 마라.)');
        L.push('', '(이 앱 일일 업무보고에서 그대로 모음. 보고 0일인 사람은 그 주 일일보고를 안 쓴 것이다. 정리할 땐 사람마다 한 일·다음 주 할 일·막힌 일로 묶고, 없는 내용을 지어내지 마라.)');
        return { summary: L.join('\n'), people: Object.keys(by).length };
    };

    // 📦 [2026-12-07 실측] "샘플 출고 이력 알려줘" — Project list 25개 제품을 늘어놓았다. 출고 이력은 Document ▸ 시제품 제작의뢰서/Sample Report 의
    //    '샘플 출고 이력' 표(js/67, 모델마다 `documents['proto-req#모델'].history`). 읽기만 — 저장 구조를 만들지 않는다.
    window._qaSampleHistory = async function (shArgs) {
        var shSrc = await qaTdFor(String((shArgs && shArgs.q) || ''));
        var docs = shSrc.td.documents || {};
        var out = [];
        Object.keys(docs).forEach(function (k) {
            var m = /^proto-req(?:@[^#]*)?(?:#(.*))?$/.exec(k);
            if (!m) return;
            var h = docs[k] && docs[k].history;
            if (!Array.isArray(h)) return;
            h.forEach(function (r) {
                if (!r) return;
                var label = window._docRoundLabel ? window._docRoundLabel(r) : String(r.stage || '');
                if (!label && !r.date && !r.qty) return;
                out.push({ model: m[1] || '', round: label, date: String(r.date || ''), qty: String(r.qty || ''),
                           doc: String(r.doc || ''), title: String(r.docTitle || '') });
            });
        });
        out.sort(function (a, b) { return (a.model + a.date).localeCompare(b.model + b.date); });
        var sumTxt = out.length ? out.map(function (r) { return '- ' + (r.model ? '[' + r.model + '] ' : '') + (r.round || '-') + ' · 출고일 ' + (r.date || '-') + ((function () { var m = /(20\d\d)\D(\d{1,2})\D(\d{1,2})/.exec(String(r.date || '')); return m && +new Date(+m[1], m[2] - 1, +m[3]) > Date.now() ? '(아직 안 지난 날 — 예정)' : ''; })()) + ' · 수량 ' + (r.qty || '-') + (r.doc || r.title ? ' · 의뢰서 ' + [r.doc, r.title].filter(Boolean).join(' ') : ''); }).join('\n')
                                : '샘플 출고 이력이 비어 있다(문서 ▸ Sample Report 맨 위 "샘플 출고 이력" 표에 적는다).';
        // 📦 [2026-12-10 실측] 'SHUFFLER 4.3 샘플 몇 번 출고했어' — 이력 표에 단계만 있고 날짜·수량이 다 비어 "PROTO A · 출고일 - · 수량 -" 만 답했다.
        //    표에 날짜·수량이 하나도 없으면 간트·메일의 출고 기록을 같은 앱 자료 찾기로 붙인다(읽기만, AI 0회)
        if (!out.some(function (r) { return r.date || r.qty; }) && window._qaAppSearchTool) {
            try {
                var fb = await window._qaAppSearchTool({ q: String((shArgs && shArgs.q) || ''), keyword: '샘플 출고 출하 sample' });
                if (fb && fb.count) sumTxt += '\n\n(샘플 출고 이력 표에 날짜·수량이 비어 있어 간트·메일 기록에서 찾았다 — 답은 아래 기록으로, 표가 비어 있다는 것도 한 줄로)\n' + String(fb.summary || '').slice(0, 5000);
            } catch (e) { /* 표 값만 */ }
        }
        return { count: out.length, summary: sumTxt };
    };

    // 📋 [2026-12-07 실측] "고객 사양에서 비어 있는 항목 뭐야" — 답을 못 했다. 모델마다 Customer SPEC 줄 중 값이 빈(또는 '-') 줄.
    window._qaSpecGaps = async function (sgArgs) {
        var sgSrc = await qaTdFor(String((sgArgs && sgArgs.q) || ''));
        var td = sgSrc.td;
        if (sgSrc.open && window.collectTabData) { try { window.collectTabData(); } catch (e) { /* 화면 없음 */ } }
        var by = td.briefSpecByUnit || {};
        var units = Object.keys(by);
        if (!units.length && Array.isArray(td.briefSpec)) { by = { '': td.briefSpec }; units = ['']; }
        var models = units.map(function (u) {
            var lastType = '', gaps = [], total = 0;
            (by[u] || []).forEach(function (r) {
                if (!r) return;
                var type = String(r.type || '').trim(), sub = String(r.sub || '').trim();
                if (type) lastType = type;
                var label = sub ? (lastType && lastType !== sub ? lastType + ' ▸ ' + sub : sub) : type;
                if (!label) return;
                total++;
                var v = String(r.modelA || r.modelB || r.modelC || '').trim();
                if (!v || v === '-') gaps.push(label + (String(r.fold || '') === '1' ? '(숨김)' : ''));
            });
            return { model: u || '(기본)', rows: total, emptyCount: gaps.length, empty: gaps.join(', ') };
        });
        return { count: models.length,
                 summary: models.map(function (m) { return '■ 모델 ' + m.model + ' — 전체 ' + m.rows + '줄 중 빈 칸 ' + m.emptyCount + '줄' + (m.empty ? ': ' + m.empty : ''); }).join('\n')
                        + '\n(고객 사양(Customer SPEC) 표의 값 칸이 비었거나 "-" 인 줄. (숨김) = 접으면 숨기는 줄)' };
    };

    // 💲 [2026-12-07 실측] "이 프로젝트 M.C 원가 얼마야" 에 "M.C 항목이 없다" 고 답했다 — 프로젝트 스캔에 M.C 가 안 실렸다.
    //    M.C Table 화면(js/22g)과 같은 규칙으로 모델(제품구분자)마다 가장 최근 금액 리비전의 TOTAL(M.C)·영업판가를 낸다.
    // 🗂 [2026-12-07 사용자 요청 "열려 있지 않은 프로젝트도 물어보면 답해줘"] 질문(q)에 다른 프로젝트 이름이 있으면 그 파일의 tabData 를,
    //    아니면 열린 프로젝트를. { td, label, open, note } — 다른 프로젝트 파일은 js/99 sourcesFor 로 **읽기만** 한다.
    // 🔢 [2026-12-10 실측] 'SHUFFLER 3.0 단가' — AI 가 도구 인자를 q='SHUFFLER' 로 줄여 3.0·4.3 두 파일이 다 걸리고 열린 4.3 의 M.C 로 답했다.
    //    사람이 쓴 원래 질문이 프로젝트를 더 좁게 가리키면 그 말로 고른다(5분 안의 같은 문답 루프만).
    async function qaNarrowQ(q) {
        var L = window._qaLoopQuestion, oq = L && Date.now() - L.at < 300000 ? L.q : '';
        if (!oq || oq === q || !window._qaProjMentioned) return q;
        try {
            var a = q ? await window._qaProjMentioned(q) : null, b = await window._qaProjMentioned(oq);
            if (b && b.entries.length && (!a || b.entries.length < a.entries.length)) return oq;
        } catch (e) { /* 그대로 */ }
        return q;
    }
    window._qaNarrowQ = qaNarrowQ;
    var _qaTdOverride = null;   // 여러 프로젝트를 견줄 때 한 프로젝트씩 돌리는 동안만(아래 _qaProjectMc)
    async function qaTdFor(q) {
        if (_qaTdOverride) { var so = _qaTdOverride; return so.open ? { td: window.tabData || {}, label: so.label, open: true, note: '' } : { td: so.td || {}, label: so.label, open: false, note: '' }; }
        q = await qaNarrowQ(q);
        if ((q || window._ganttQaTargetProject) && window._qaSourcesFor) {   // 질문 대상을 골랐으면 질문이 비어도 그 프로젝트
            try {
                var got = await window._qaSourcesFor(q || ''), s0 = got && got.srcs && got.srcs[0];
                if (s0 && !s0.open) return { td: s0.td || {}, label: s0.label, file: s0.file || '', open: false, note: got.note || '' };
            } catch (e) { /* 열린 프로젝트로 */ }
        }
        var pm = window.projectMeta || {};
        return { td: window.tabData || {}, label: pm.프로젝트명 || pm.모델명 || '', file: String(window.currentDriveFileName || '').replace(/\.json$/i, ''), open: true, note: '' };
    }

    // 🧩 [2026-12-07 실측] 저장된 BOM(tabData.bomByUnit[모델].rows — SAP 에서 받아 둔 다단계 전개)에서 부품 찾기. SAP 은 안 부른다.
    window.QA_BOM_WORD_ALIASES = window.QA_BOM_WORD_ALIASES || {
        '커넥터': ['connector', 'con>', 'wafer', 'header'], '하네스': ['harness', 'hn>', 'hn '], '케이블': ['cable', 'ffc', 'fpc'],
        '나사': ['screw', 'scr>'], '스크류': ['screw'], '패널': ['panel', 'lcm', 'fog'], '터치': ['tsp', 'touch'],
        '컨버터': ['conv', 'cnv', 'inverter', 'inv>'], '보드': ['pba', 'pcb'], '포장': ['포장', 'pack', 'box'], '라벨': ['label'], '테이프': ['tape'],
        '저항': ['res>', 'resistor'], '콘덴서': ['cap>', 'capacitor'], '캐패시터': ['cap>'], '스피커': ['speaker'], '팬': ['fan'],
        // [2026-12-22 실측 916] "STELLAR 32 TPR 베이스 다이캐스트 단가" — BOM 내역은 BASE(D)>…CAST 라 한글 말이 0줄이었다
        '베이스': ['base'], '다이캐스트': ['cast', 'die'], '다이캐스팅': ['cast'], '사출': ['(m)>', 'abs', 'pc,', 'mold'], '커버': ['cover', 'back(', 'rear'], '리어': ['rear', 'back('],
        '브라켓': ['bkt', 'bracket'], '브래킷': ['bkt', 'bracket'], '글라스': ['glass', 'fog db', 'display/db', 'tsp/glass'], '유리': ['glass', 'fog db', 'display/db'], '메탈': ['metal', '(p)>', 'stl', 'sus'], '판금': ['(p)>', 'metal'],
        '마운트': ['mount'], '모듈': ['module', 'mdl', 'led'], '조명': ['led', 'light'], '쿠션': ['cushion', 'eps'], '박스': ['box'], '팔레트': ['pallet'], '스크린': ['screen'], '프레임': ['frame'], '힌지': ['hinge'], '스탠드': ['stand']
    };
    // 📋 [2026-12-08 실측] "고객 사양에서 소비전력 얼마야" 가 빈 칸 도구로 가서 "비어 있다" 고 답했다(Power rating(Max) 줄에 값이 있다).
    //    "패널 사양 알려줘" 도 PN·이름만. → 고객 사양 표의 **값**을 줄 이름·구역([Panel]·[Power]…)으로 찾는다. 사람 말 → 표 이름은 데이터.
    window.QA_SPEC_WORD_ALIASES = window.QA_SPEC_WORD_ALIASES || {
        '소비전력': ['power', 'consumption', 'watt'], '전력': ['power'], '전원': ['power', 'input voltage'], '전압': ['voltage'], '전류': ['current'],
        '밝기': ['brightness', 'luminance'], '휘도': ['brightness', 'luminance'], '해상도': ['pixel', 'resolution'], '패널': ['panel'],
        '터치': ['touch'], '명암': ['contrast'], '시야각': ['viewing'], '온도': ['temperature', 'environment', 'operating', 'storage'], '습도': ['humidity'], '무게': ['weight'],
        '크기': ['size', 'dimension', 'outline'], '사이즈': ['size', 'dimension', 'outline'], '두께': ['thickness'], '색좌표': ['color coordinate'],
        '색온도': ['color temp'], '색재현': ['gamut'], '균일도': ['uniformity'], '응답': ['response'], '인증': ['certification'], '펌웨어': ['f/w', 'firmware'],
        '보드': ['board'], '백라이트': ['back light', 'led'], '유리': ['glass'], '커넥터': ['connector'], '감마': ['gamma'], '수명': ['life'], '니트': ['brightness', 'luminance'], 'nit': ['brightness', 'luminance']
    };
    window._qaSpecValues = async function (args) {
        var q = String((args && args.q) || '');
        var src = await qaTdFor(q);
        var td = src.td || {};
        if (src.open && window.collectTabData) { try { window.collectTabData(); } catch (e) { /* 화면 없음 */ } }
        var by = td.briefSpecByUnit || {}, units = Object.keys(by);
        if (!units.length && Array.isArray(td.briefSpec)) { by = { '': td.briefSpec }; units = ['']; }
        if (!units.length) return { count: 0, summary: '프로젝트 ' + src.label + ' 에 고객 사양 표가 없다.' };
        var wantU = units.filter(function (u) { return u && new RegExp('(^|[^A-Za-z])' + u.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '([^A-Za-z]|$)', 'i').test(q); });
        if (wantU.length) units = wantU;
        // ⚖️ [2026-12-12 실측] "STELLAR MVD 와 TVD 고객 사양 차이" — 찾을 말('차이')로 줄을 찾아 0건, 메일 업무로 답했다. 모델이 둘 이상이고 차이·비교를 물으면 같은 줄끼리 값을 맞대 다른 줄만 적는다
        if (wantU.length >= 2 && /차이|비교|다른|다르|vs|대비/i.test(q + ' ' + String((window._qaLoopQuestion && window._qaLoopQuestion.q) || ''))) {
            var rowsOf = function (u) { var m = {}, order = [], lt = ''; (by[u] || []).forEach(function (r) { if (!r) return; var ty = String(r.type || '').trim(), sb = String(r.sub || '').trim(); if (ty) lt = ty; var lb = sb ? (lt && lt !== sb ? lt + ' ▸ ' + sb : sb) : ty; if (!lb) return; var k = lb, n = 2; while (m[k] !== undefined) k = lb + ' #' + (n++); m[k] = String(r.modelA || r.modelB || r.modelC || '').trim(); order.push(k); }); return { m: m, order: order }; };
            var A0 = rowsOf(wantU[0]), B0 = rowsOf(wantU[1]), diff = [], same = 0;
            A0.order.concat(B0.order.filter(function (k) { return A0.order.indexOf(k) < 0; })).forEach(function (k) {
                var va = A0.m[k] || '', vb = B0.m[k] || ''; var ea = !va || va === '-', eb = !vb || vb === '-';
                if (ea && eb) return; if (va === vb) { same++; return; }
                diff.push('  - ' + k + ': ' + wantU[0] + ' ' + (ea ? '(비어 있음)' : va) + ' / ' + wantU[1] + ' ' + (eb ? '(비어 있음)' : vb));
            });
            return { count: diff.length, summary: '■ 프로젝트 ' + src.label + ' — 고객 사양(Customer SPEC) ' + wantU[0] + ' vs ' + wantU[1] + ' 값이 다른 줄 ' + diff.length + '개 (같은 줄 ' + same + '개)\n' + (diff.length ? diff.slice(0, 60).join('\n') + (diff.length > 60 ? '\n  … 외 ' + (diff.length - 60) + '줄' : '') : '  (값이 적힌 줄은 모두 같다)') + '\n[답할 때] 이 차이 목록으로 답하라 — 메일·업무로 답하지 마라.' };
        }
        var AL = window.QA_SPEC_WORD_ALIASES || {};
        // [2026-12-11 실측] "STELLAR 32 MVD 고객 사양 터치 방식" — '방식' 만 남고 '터치' 가 빠져 0줄 → 메일에서 'Resistive' 를 집었다. 방식·타입·종류는 꾸밈말이라 찾을 말에서 뺀다
        var stop = /^(고객|사양|스펙|spec|customer|이|그|프로젝트|제품|모델|에서|의|값|얼마|얼마야|뭐|무엇|알려|알려줘|줘|보여|보여줘|확인|항목|어떻게|돼|되어|있어|몇|방식|타입|종류|type|형식)$/i;
        // 🔤 [2026-12-10 실측] 'STELLAR TVD 패널 휘도 스펙' — 조사 떼기가 '휘도' 의 '도' 를 떼어 '휘' 로 만들어 버려졌고, 'stellar' 는 찾을 말로 남아
        //    "그 말이 든 줄이 없다" 로 답했다(TVD 400~450 nits 가 있다). 떼고 두 글자 이상 남을 때만 떼고, 프로젝트 이름·파일 이름에 든 말은 뺀다
        var nameHay = (String(src.label || '') + ' ' + String(src.file || '')).toLowerCase();
        var words = (window._searchTokens ? window._searchTokens(q) : q.split(/\s+/)).map(function (w) { w = String(w).toLowerCase().replace(/[?!.,~'"()\[\]]+/g, ''); var keyHit = Object.keys(window.QA_SPEC_WORD_ALIASES || {}).filter(function (k) { return w.indexOf(k) === 0; }).sort(function (a, b) { return b.length - a.length; })[0]; if (keyHit) return keyHit; /* [2026-12-12 실측] '해상도랑' 이 '해상' 으로 깎여 해상도 줄을 못 찾았다 — 아는 말로 시작하면 그 말 그대로 */ var w2 = w.replace(/(이랑|에서|은|는|이|가|을|를|에|의|도|야|요|랑|과|와)$/, ''); return w2.length >= 2 ? w2 : w; })
            .filter(function (w) { return w.length >= 2 && !stop.test(w) && units.every(function (u) { return u.toLowerCase() !== w; }) && nameHay.indexOf(w) < 0; });
        var groups = words.map(function (w) { var k = Object.keys(AL).filter(function (a) { return w.indexOf(a) === 0; })[0]; return k ? [w].concat(AL[k]) : [w]; });
        // [2026-12-08 실측] "패널 휘도 스펙 몇 니트" — '패널' 구역 줄이 60줄을 채워 휘도 줄이 안 보였다. 구체적인 말이 있으면 구역 이름 말(패널·보드·터치)은 뺀다
        var GEN = /^(패널|panel|보드|board|터치|touch|백라이트|광학|optical|전원|power)$/i;
        if (groups.length > 1 && groups.some(function (g) { return !GEN.test(g[0]); })) groups = groups.filter(function (g) { return !GEN.test(g[0]); });
        var norm = function (x) { return String(x || '').replace(/\s+/g, '').toUpperCase(); };
        var starts = {}; (window.BS_SECTIONS || []).forEach(function (x) { starts[norm(x.start)] = x.title; });
        var L = ['■ 프로젝트 ' + src.label + (src.open ? ' (지금 열린 프로젝트)' : ' (그 프로젝트 파일에서)') + ' — 고객 사양(Customer SPEC) 값' + (words.length ? ' ("' + words.join(', ') + '")' : '')], hits = 0;
        units.forEach(function (u) {
            var lastType = '', sec = '', got = [];
            (by[u] || []).forEach(function (r) {
                if (!r) return;
                var type = String(r.type || '').trim(), sub = String(r.sub || '').trim();
                if (type) lastType = type;
                var st = starts[norm(sub || type)]; if (st) sec = st;
                var label = sub ? (lastType && lastType !== sub ? lastType + ' ▸ ' + sub : sub) : type;
                if (!label) return;
                var v = String(r.modelA || r.modelB || r.modelC || '').trim(), note = String(r.note || '').trim();
                var hay = (sec + ' ' + label + ' ' + note).toLowerCase();
                if (groups.length && !groups.some(function (g) { return g.some(function (w) { return hay.indexOf(w) >= 0; }); })) return;
                got.push('  - [' + (sec || '-') + '] ' + label + ': ' + (v && v !== '-' ? v : '(비어 있음)') + (note ? ' · NOTE ' + note.slice(0, 80) : ''));
            });
            hits += got.length;
            L.push('', '▶ 모델 ' + (u || '(기본)') + ' — ' + got.length + '줄');
            got.slice(0, 60).forEach(function (x) { L.push(x); });
            if (got.length > 60) L.push('  …외 ' + (got.length - 60) + '줄');
        });
        // [2026-12-23 실측 956] 모델 넷의 '(비어 있음)' 만 열두 줄 — 값이 하나도 없으면 한 문장으로. 없는 크기("ICONIC 32")를 물으면 그렇다고
        var body9 = L.slice(1).filter(function (x) { return /^  - /.test(x); });
        if (body9.length && body9.every(function (x) { return /: \(비어 있음\)$/.test(x); })) L = [L[0], '', '**적힌 값이 없습니다** — 고객 사양의 그 줄이 모든 모델(' + units.map(function (u) { return u || '기본'; }).join(' · ') + ')에서 비어 있습니다: ' + body9.map(function (x) { return x.replace(/^  - \[[^\]]*\]\s*/, '').replace(/: \(비어 있음\)$/, ''); }).filter(function (x, i, a) { return a.indexOf(x) === i; }).slice(0, 8).join(' · ')];
        var sz9 = /[A-Za-z]{3,}\s+(\d{2})(?![\d.])/.exec(q);
        if (sz9 && nameHay.indexOf(sz9[0].replace(/\s+\d+$/, '').toLowerCase()) >= 0 && !new RegExp('(^|\\D)0?' + sz9[1] + '(\\D|$)').test(nameHay)) L.splice(1, 0, '⚠️ "' + sz9[0] + '" 라는 프로젝트는 없어 이름이 가까운 ' + src.label + ' 에서 찾았습니다.');
        if (!hits) L.push('', '그 말이 든 줄이 없다 — 구역: ' + (window.BS_SECTIONS || []).map(function (x) { return x.title; }).join(', '));
        return { count: hits, summary: L.join('\n') };
    };

    // 🖥 [2026-12-08 실측] "이 프로젝트 지원 해상도 몇 개야" 가 Project list 의 패널 해상도로, "EDID 체크섬" 이 고객 사양 빈 칸으로만 답했다
    //    → 지원 해상도 팝업(js/69)이 저장한 tabData.resolutionSpecByUnit[모델] + 불러 둔 EDID(resolutionEdidByUnit[모델][포트])를 읽는다.
    window._qaProjectResolution = async function (args) {
        var q = String((args && args.q) || '');
        var src = await qaTdFor(q);
        var td = src.td || {};
        if (src.open && window.collectTabData) { try { window.collectTabData(); } catch (e) { /* 화면 없음 */ } }
        var spec = td.resolutionSpecByUnit || {}, edid = td.resolutionEdidByUnit || {}, bs = td.briefSpecByUnit || {};
        var units = Object.keys(spec).concat(Object.keys(edid)).concat(Object.keys(bs)).filter(function (u, i, a) { return a.indexOf(u) === i; });
        var wantU = units.filter(function (u) { return u && new RegExp('(^|[^A-Za-z])' + u.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '([^A-Za-z]|$)', 'i').test(q); });
        if (wantU.length) units = wantU;
        var sumOf = function (hex) { try { var r = window.EDID ? window.EDID.parse(hex) : null; return (r && r.ok) ? r.checksums.map(function (c) { return c.value; }).join('/') : ''; } catch (e) { return ''; } };
        var specSum = function (u) {
            var row = (bs[u] || []).filter(function (r) { return r && /edid\s*check\s*sum/i.test(String(r.sub || '') + ' ' + String(r.type || '')); })[0];
            return row ? String(row.modelA || '').trim() : '';
        };
        var L = ['■ 프로젝트 ' + src.label + (src.open ? ' (지금 열린 프로젝트)' : ' (그 프로젝트 파일에서)')], total = 0;
        units.forEach(function (u) {
            var sel = spec[u] || {}, keys = Object.keys(sel);
            var ports = {};
            keys.forEach(function (k) { Object.keys((sel[k] || {}).ports || {}).forEach(function (pt) { ports[pt] = (ports[pt] || 0) + 1; }); });
            var e = edid[u] || {}, eParts = Object.keys(e).map(function (pt) { var v = e[pt] && e[pt].hex ? sumOf(e[pt].hex) : ''; return v ? pt + ' ' + v : ''; }).filter(Boolean);
            var ss = specSum(u);
            if (!keys.length && !eParts.length && !ss) return;
            total += keys.length;
            L.push('', '▶ 모델 ' + (u || '(기본)') + ' — 고른 지원 해상도 ' + keys.length + '개' + (Object.keys(ports).length ? ' (포트별: ' + Object.keys(ports).map(function (pt) { return pt + ' ' + ports[pt]; }).join(', ') + ')' : ''));
            if (keys.length) L.push('  ' + keys.slice(0, 60).map(function (k) { var r = sel[k] || {}; return (r.label || k) + '[' + Object.keys(r.ports || {}).join('/') + ']'; }).join(', ') + (keys.length > 60 ? ' …외 ' + (keys.length - 60) : ''));
            L.push('  EDID 체크섬: ' + (eParts.length ? eParts.join(' · ') + ' (불러 둔 EDID 파일에서)' : (ss ? ss + ' (고객 사양 EDID Check Sum 칸)' : '없음 — EDID 를 불러오지 않았고 고객 사양 칸도 비었다')));
        });
        if (L.length === 1) return { count: 0, summary: L[0] + ' — 지원 해상도를 아직 고르지 않았고 EDID 도 없다(고객 사양 ▸ 🖥 지원 해상도 / 🧬 EDID 불러오기).' };
        L.push('', '(지원 해상도 팝업에서 고른 것 = 문서(모델명세서 RESOLUTION SPEC)에 나가는 목록. 패널 해상도와 다르다.)');
        return { count: total, summary: L.join('\n') };
    };

    // 📄 [2026-12-08 실측] "이 프로젝트 문서 중 아직 안 쓴 거 뭐야" 가 고객 사양 빈 칸으로 답했다 → Document 페이지 서식(DOC_FORMS)마다 사람이 적은 칸 수
    window._qaDocStatus = async function (args) {
        var q = String((args && args.q) || '');
        var src = await qaTdFor(q);
        var docs = (src.td || {}).documents || {};
        var forms = (window.DOC_FORMS || []).filter(function (f) { return f && !f.hidden; });
        if (!forms.length) return { summary: 'Document 서식 목록을 읽지 못했다.' };
        var cnt = function (o) { return o && typeof o === 'object' ? Object.keys(o).filter(function (k) { var v = o[k]; return v != null && String(typeof v === 'object' ? JSON.stringify(v) : v).replace(/[\s"{}\[\]]/g, '') !== ''; }).length : 0; };
        var rows = forms.map(function (f) {
            var keys = Object.keys(docs).filter(function (k) { return k === f.id || k.indexOf(f.id + '@') === 0 || k.indexOf(f.id + '#') === 0; });
            var fields = 0, att = 0, variants = [], labels = [];
            keys.forEach(function (k) {
                var d = docs[k] || {}, n = cnt(d.fields), a = cnt(d.att);
                Object.keys(d.revisions || {}).forEach(function (r) { n += cnt((d.revisions[r] || {}).fields); a += cnt((d.revisions[r] || {}).att); });
                fields += n; att += a;
                if (n || a) variants.push(k.replace(f.id, '').replace(/^[@#]/, '') || '기본');
                // [2026-12-08 실측] "라벨 사양서에 라벨 몇 개" 에 칸 수로 답했다 — 라벨사양서는 리비전마다 라벨 줄 수를 센다
                if (f.id === 'label-spec') Object.keys(d.revisions || {}).forEach(function (r) { var li = ((d.revisions[r] || {}).labelItems || []).filter(function (it) { return it && (it.code || it.size || it.position); }); if (li.length) labels.push((k.replace(f.id, '').replace(/^[@#]/, '') || '기본') + ' ' + r + ': 라벨 ' + li.length + '개(' + li.slice(0, 12).map(function (it) { return [it.position, it.size, it.code].filter(Boolean).join(' ').slice(0, 40); }).join(' / ') + ')'); });
            });
            return { label: f.label || f.id, fields: fields, att: att, variants: variants, labels: labels };
        });
        var none = rows.filter(function (r) { return !r.fields && !r.att; }), some = rows.filter(function (r) { return r.fields || r.att; });
        var L = ['■ 프로젝트 ' + src.label + (src.open ? ' (지금 열린 프로젝트)' : ' (그 프로젝트 파일에서)') + ' — Document 서식 ' + rows.length + '개'];
        L.push('', '아직 사람이 한 칸도 안 쓴 문서 ' + none.length + '개: ' + (none.map(function (r) { return r.label; }).join(', ') || '없음'));
        if (some.length) L.push('', '쓴 문서: ' + some.map(function (r) { return r.label + '(칸 ' + r.fields + (r.att ? '·첨부 ' + r.att : '') + (r.variants.length ? ' · ' + r.variants.slice(0, 6).join(', ') : '') + ')'; }).join('; '));
        rows.forEach(function (r) { if (r.labels.length) L.push('', '🏷 ' + r.label + ' 라벨 줄(회차·모델·리비전마다):', '  ' + r.labels.join('\n  ')); });
        // ✅ [2026-12-14 실측] "STELLAR Sample Report PROTO A 체크시트 불합격 항목 있어?" — 칸 수만 세고 'O' 표시는 안 봐서 "기록 없음" 이라 했다.
        //    Sample Report 회차·모델마다 체크시트 칸(chk|장|번호|열)을 읽어 열별 개수와 불합격 항목을 싣는다(읽기만)
        if (/체크\s*시트|check\s*sheet|불합격|합격|점검\s*(요청|항목)|n\/a|해당\s*없음/i.test(q)) {
            var SH = window.DOC_CHECK_SHEETS || [], rd = (q.match(/PROTO\s*[A-Z]|ES\d?|PP\d?|MP|FA|PILOT/i) || [''])[0].replace(/\s+/g, ' ').toUpperCase();
            var textOf = function (sk, id, fl) { if (fl['chk|' + sk + '|' + id + '|text']) return fl['chk|' + sk + '|' + id + '|text']; var sh = SH.filter(function (x) { return x.key === sk; })[0]; var it = sh && /^\d+$/.test(id) ? sh.items[+id] : null; return it ? (it.g + ' · ' + it.q) : id; };
            var CK = [];
            Object.keys(docs).filter(function (k) { return k.indexOf('sample-report') === 0 && (!rd || k.toUpperCase().replace(/\s+/g, ' ').indexOf(rd) >= 0); }).forEach(function (k) {
                var fl = (docs[k] || {}).fields || {}, cnt2 = {}, bad = [];
                Object.keys(fl).forEach(function (fk) {
                    var m = /^chk\|(.+)\|([^|]+)\|(시제품:)?(점검요청|해당없음|합격|불합격|N\/A)$/.exec(fk);
                    if (!m || fl[fk] !== 'O') return;
                    var col = (m[3] ? '시제품 ' : (m[4] === '점검요청' || m[4] === '해당없음' ? '개발 ' : '보증 ')) + m[4];
                    cnt2[col] = (cnt2[col] || 0) + 1;
                    if (m[4] === '불합격') bad.push('[' + col.split(' ')[0] + '] ' + m[1].replace(/SAMPLE CHECK SHEET/i, '') + ' — ' + String(textOf(m[1], m[2], fl)).slice(0, 90));
                });
                if (Object.keys(cnt2).length) CK.push('· ' + k.replace('sample-report', 'Sample Report').replace('@', ' ').replace('#', ' / ') + ': ' + Object.keys(cnt2).map(function (c) { return c + ' ' + cnt2[c]; }).join(', ') + (bad.length ? '\n    불합격: ' + bad.slice(0, 15).join('\n    불합격: ') : ''));
            });
            L.push('', '✅ Sample Report 체크시트 표시(O) ' + (rd ? '— ' + rd : '— 전체 회차') + ':', CK.length ? CK.join('\n') : '  표시된 칸이 하나도 없다(체크시트를 아직 안 채웠다)' + (rd ? ' — ' + rd + ' 회차' : ''));
        }
        // 🖼 [2026-12-14 실측] "STELLAR TPR 라벨 도안 등록 안 된 라벨 코드" — 라벨 코드는 셌지만 공용 도안 폴더와 맞대지 않았다
        if (/도안/.test(q) && /라벨/.test(q)) {
            if (window._docLabelArtIndex == null && window._docLabelArtLoad) { try { await window._docLabelArtLoad(); } catch (e) { /* 아래에서 못 읽음 */ } }
            var AI2 = window._docLabelArtIndex;
            var wantU2 = (q.match(/\b(MVD|TVD|TPR|UPR|LWR|UPPER|LOWER|TOP)\b/i) || [])[1];
            var codesBy = {};
            Object.keys(docs).filter(function (k) { return k.indexOf('label-spec') === 0 && (!wantU2 || k.toUpperCase().indexOf('#' + wantU2.toUpperCase()) >= 0); }).forEach(function (k) {
                var revs = Object.keys((docs[k] || {}).revisions || {}).sort(function (a, b) { return (+String(b).replace(/\D/g, '') || 0) - (+String(a).replace(/\D/g, '') || 0); });
                var li = revs.length ? (((docs[k].revisions[revs[0]] || {}).labelItems) || []) : ((docs[k] || {}).labelItems || []);
                li.forEach(function (it) { var c = String((it && it.code) || '').trim(); if (/^\d{6}$/.test(c)) (codesBy[c] = codesBy[c] || []).push(k.replace('label-spec', '').replace(/^[@#]/, '') + (revs.length ? ' ' + revs[0] : '')); });
            });
            var cs = Object.keys(codesBy);
            if (AI2 == null) L.push('', '🖼 라벨 도안 폴더(공용 라벨도안)를 읽지 못해 대조하지 못했다.');
            else if (!cs.length) L.push('', '🖼 라벨사양서에 라벨품목코드가 하나도 없다' + (wantU2 ? '(' + wantU2 + ')' : '') + '.');
            else {
                var noArt = cs.filter(function (c) { return !AI2[c]; });
                L.push('', '🖼 라벨 도안 등록 여부(가장 최근 리비전의 라벨 ' + cs.length + '개 · 공용 라벨도안 폴더와 대조): 도안 있음 ' + (cs.length - noArt.length) + ' · **도안 없음 ' + noArt.length + '**'
                    + (noArt.length ? ' → ' + noArt.map(function (c) { return c + '(' + codesBy[c].join(', ') + ')'; }).join(' · ') : ''));
            }
        }
        // ✍️ [2026-12-14 실측] "모델명세서 승인란 서명 다 들어갔어?" — 승인란 네 칸의 이름·서명 여부(열린 프로젝트·지금 모델·리비전)
        if (/서명|승인란|사인/.test(q) && window._docSignStatus) {
            if (!src.open) {
                // [2026-12-22 실측] 열려 있지 않은 프로젝트는 '열고 다시' 로만 끝났다 — 파일에 저장된 승인란 이름·일자는 읽을 수 있다(서명 그림 여부는 열어야)
                var fid9 = /라벨/.test(q) ? 'label-spec' : 'model-spec', LB9 = { apv1: '작성-1 (PM)', apv2: '작성-2 (기구)', apv3: '검토', apv4: '승인 (팀장)' }, D9 = (src.td || {}).documents || {}, got9 = 0;
                Object.keys(D9).filter(function (k) { return k.indexOf(fid9) === 0; }).forEach(function (k) {
                    var RV = (D9[k] || {}).revisions || {}, rk = Object.keys(RV).sort(function (a, b) { return (+String(b).replace(/\D/g, '') || 0) - (+String(a).replace(/\D/g, '') || 0); })[0], F = rk ? ((RV[rk] || {}).fields || {}) : ((D9[k] || {}).fields || {});
                    var ln = ['apv1', 'apv2', 'apv3', 'apv4'].map(function (x) { var n = String(F[x + '|성명'] || '').trim(), d = String(F[x + '|일자'] || '').trim(); return LB9[x] + ': ' + (n || '(저장된 이름 없음)') + (d ? ' · ' + d : ''); });
                    got9++; L.push('', '✍️ ' + (fid9 === 'model-spec' ? '모델명세서' : '라벨사양서') + ' 승인란 — ' + (k.replace(fid9, '').replace(/^[@#]/, '') || '모델 구분 없음') + (rk ? ' · ' + rk : '') + ':'); ln.forEach(function (x) { L.push('  · ' + x); });
                });
                L.push(got9 ? '  (사람이 적은 이름만 저장된다 — 비어 있는 작성-1·작성-2·승인 칸은 화면에서 PM·기구 담당자·팀장 이름이 저절로 들어간다. 서명 그림이 붙었는지는 ' + src.label + ' 를 열어야 알 수 있다)' : '✍️ ' + src.label + ' 에는 승인란을 쓴 문서가 없다.');
            }
            else {
                var sgs = await window._docSignStatus(/라벨/.test(q) ? 'label-spec' : 'model-spec');
                L.push('', '✍️ 모델명세서 승인란(' + (sgs.unit || '모델 없음') + (sgs.rev ? ' · ' + sgs.rev : '') + ') — 서명 ' + sgs.ok + '/4' + (sgs.loaded ? '' : ' (서명 사전을 못 읽음 — NAS 확인)') + ':');
                sgs.rows.forEach(function (r) { L.push('  · ' + r.칸 + ': ' + (r.성명 || '(비어 있음)') + ' → ' + r.서명 + (r.일자 ? ' · 일자 ' + r.일자 : '')); });
                L.push('  (서명은 그룹웨어 결재선에서 모은 서명 사전 App_Config/Signatures.json 에서 이름으로 붙는다 — 다른 모델은 그 모델로 바꿔서 다시)');
            }
        }
        L.push('', '(앱 값(Summary·고객 사양 등)에서 저절로 채워지는 칸은 세지 않았다 — 안 쓴 문서도 열면 자동값은 들어 있다.)');
        return { count: none.length, summary: L.join('\n') };
    };

    // 🕘 [2026-12-14 실측] "이번 주 STELLAR 간트에서 누가 뭐 고쳤어" / "고객 사양 최근에 바뀐 값" — 변경 이력을 읽을 도구가 없어 업무 목록·'0건' 으로 답했다.
    //    화면의 수정이력과 같은 기록(changeLogs·bsChangeLog·mcChangeLog·sumChangeLog)을 기간으로 거른다(읽기만)
    window._qaChangeLog = async function (args) {
        var q = String((args && args.q) || ''), scope = String((args && args.scope) || '');
        if (!scope) scope = /고객\s*사양|customer\s*spec|스펙/i.test(q) ? 'bs' : /m\.?c|재료비|견적|원가/i.test(q) ? 'mc' : /개요|summary|마일스톤|멤버/i.test(q) ? 'sum' : 'gantt';
        var src = await qaTdFor(q), td = src.td || {};
        var log = scope === 'gantt' ? (src.open ? (window.changeLogs || []) : null) : (td[scope + 'ChangeLog'] || []);
        var NAME = { gantt: '간트 업무', bs: '고객 사양', mc: '재료비(M.C)', sum: '프로젝트 개요' }[scope];
        if (!log) return { rows: [], summary: '간트 변경 이력은 열린 프로젝트에서만 읽을 수 있다 — ' + src.label + ' 를 열고 다시 물어 달라.' };
        var pr = window._gwPeriodRange ? window._gwPeriodRange(q, 7) : null, from = pr ? pr.from : '', to = pr ? pr.to : '';
        var tOf = function (x) { var m = /(\d{4})\.\s*(\d{1,2})\.\s*(\d{1,2})\.\s*(오전|오후)?\s*(\d{1,2}):(\d{2})/.exec(String(x.time || '')); if (!m) { var d0 = new Date(x.time); return isNaN(d0) ? null : d0; } var h = +m[5]; if (m[4] === '오후' && h < 12) h += 12; if (m[4] === '오전' && h === 12) h = 0; return new Date(+m[1], +m[2] - 1, +m[3], h, +m[6]); };
        var p2 = function (n) { return (n < 10 ? '0' : '') + n; }, ymd = function (d) { return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()); };
        var gd = window.globalData || [], ci = window.colIdx || {};
        var taskOf = function (x) {
            if (scope !== 'gantt') return [x.rev, x.row, x.field].filter(Boolean).join(' · ');
            var r = null, n = x.rowName;
            if (x.rowNameIsIndex && typeof n === 'number') r = gd[n];
            else if (n != null && ci.no != null) r = gd.filter(function (g) { return g && String(g[ci.no]) === String(n); })[0];
            var nm = r ? String(r[ci.wbs != null ? ci.wbs : 0] || r[ci.name] || '').trim() : '';
            return (nm ? nm.slice(0, 40) : (n != null ? 'No.' + n : '')) + (x.colName ? ' · ' + x.colName : '');
        };
        var auto = /메일\s*자동|자동처리|자동\s*배치|자동\s*병합|AI\s*자동|자동 정리/;
        var rows = [], autoN = 0, byWho = {};
        log.forEach(function (x) {
            var d = tOf(x); if (!d) return; var ds = ymd(d);
            if ((from && ds < from) || (to && ds > to)) return;
            var isAuto = auto.test(String(x.newVal || '') + ' ' + String(x.reason || '') + ' ' + String(x.colName || ''));
            if (isAuto) { autoN++; return; }
            var who = x.userName || '?'; byWho[who] = (byWho[who] || 0) + 1;
            rows.push({ 일시: ds + ' ' + p2(d.getHours()) + ':' + p2(d.getMinutes()), 누가: who, 어디: taskOf(x), 전: String(x.oldVal == null ? '' : x.oldVal).slice(0, 50), 후: String(x.newVal == null ? '' : x.newVal).slice(0, 60), 사유: (x.reason && x.reason !== '사유 미기재') ? String(x.reason).slice(0, 40) : '' });
        });
        rows.reverse();
        return { rows: rows.slice(0, 40), summary: '■ ' + src.label + ' — ' + NAME + ' 변경 이력 ' + (from ? from + '~' + to : '전체') + ': 사람이 고친 것 ' + rows.length + '건'
            + (rows.length ? ' (' + Object.keys(byWho).map(function (k) { return k + ' ' + byWho[k]; }).join(', ') + ')' : '') + (autoN ? ' · 메일 자동 배치 등 자동 기록 ' + autoN + '건은 뺌' : '')
            + (rows.length > 40 ? ' — 최근 40건만' : '') + ' · 기록은 이 프로젝트 파일의 수정이력(최근 1,000건까지)' };
    };

    window._qaProjectBom = async function (args) {
        var q = String((args && args.q) || '');
        var src = await qaTdFor(q);
        var byU = (src.td || {}).bomByUnit || {};
        var units = Object.keys(byU).filter(function (u) { return byU[u] && Array.isArray(byU[u].rows) && byU[u].rows.length; });
        if (!units.length) return { summary: '프로젝트 ' + src.label + ' 에 저장된 BOM 이 없다 — BOM 탭에서 SAP 조회를 한 번 해야 저장된다.' };
        var wantU = units.filter(function (u) { return new RegExp('(^|[^A-Za-z])' + u.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '([^A-Za-z]|$)', 'i').test(q); });
        var missU = ((q.match(/\b[A-Z]{2,4}(?=\s*(BOM|bom|모델))/g) || []).filter(function (w) { return !/^(BOM|MC|PM|SAP|ES|PP|MP|DR|DVR|PRA|PN|KTK)$/.test(w); })
            .filter(function (w) { return units.every(function (u) { return u.toUpperCase() !== w; }); }));
        // 🔀 [2026-12-14 실측] "STELLAR MVD랑 TVD BOM 다른 부품만" — 낱말 찾기로 가서 0건. 모델 둘 + 다른/차이/비교면 부품 코드로 견준다(같은 코드는 수량 차이만)
        if (wantU.length === 2 && /다른|차이|비교|다르|견줘|vs/i.test(q)) {
            var lv = /1\s*레벨|레벨\s*1|1단계/.test(q) ? 1 : 0;
            var mapOf = function (u) { var m = {}; byU[u].rows.forEach(function (r) { if (lv && r._level !== 1) return; var c = String(r.IDNRK || '').trim(); if (!c) return; var o = m[c] || (m[c] = { code: c, desc: r.OJTXP || '', grp: r.WGBEZ60 || '', qty: 0 }); o.qty += parseFloat(String(r.MENGE || '0').replace(/,/g, '')) || 0; }); return m; };
            var A = mapOf(wantU[0]), Bm = mapOf(wantU[1]), drows = [];
            Object.keys(A).forEach(function (c) { if (!Bm[c]) drows.push({ 구분: wantU[0] + '에만', 코드: c, 내역: A[c].desc, 자재그룹: A[c].grp, 수량: A[c].qty }); else if (Math.abs(A[c].qty - Bm[c].qty) > 1e-9) drows.push({ 구분: '수량 다름', 코드: c, 내역: A[c].desc, 자재그룹: A[c].grp, 수량: wantU[0] + ' ' + A[c].qty + ' / ' + wantU[1] + ' ' + Bm[c].qty }); });
            Object.keys(Bm).forEach(function (c) { if (!A[c]) drows.push({ 구분: wantU[1] + '에만', 코드: c, 내역: Bm[c].desc, 자재그룹: Bm[c].grp, 수량: Bm[c].qty }); });
            var n1 = drows.filter(function (r) { return r.구분 === wantU[0] + '에만'; }).length, n2 = drows.filter(function (r) { return r.구분 === wantU[1] + '에만'; }).length;
            return { rows: drows.slice(0, 80), summary: '■ ' + src.label + ' 저장된 BOM ' + wantU[0] + ' ↔ ' + wantU[1] + (lv ? ' (1레벨만)' : ' (전 레벨 — 같은 코드는 수량을 합침)') + ': ' + wantU[0] + '에만 ' + n1 + ' · ' + wantU[1] + '에만 ' + n2 + ' · 수량 다름 ' + (drows.length - n1 - n2) + ' · 같은 부품 ' + (Object.keys(A).length - n1 - (drows.length - n1 - n2)) + (drows.length > 80 ? ' — 앞 80줄만' : '') };
        }
        if (wantU.length) units = wantU;
        else if (missU.length) return { summary: '프로젝트 ' + src.label + (src.open ? ' (지금 열린 프로젝트)' : '') + ' 의 저장된 BOM 에 ' + missU.join(', ') + ' 모델이 없다 — 이 프로젝트 BOM 모델: ' + Object.keys(byU).join(', ') + '. 다른 프로젝트라면 프로젝트 이름을 같이 말해 달라고 하라.' };
        // 🕳 [2026-12-15 실측] "OBSIDIAN 27 BOM에 제조사 비어 있는 부품" — '제조사 비어 있는' 을 낱말로 찾아 0건. 칸이 빈 줄을 센다(제조사 MFRPN · 단가 STPRS1 · 자재그룹 WGBEZ60)
        var emptyM = /(제조사|메이커|maker|단가|표준가|가격|자재\s*그룹)\s*(이|가|칸)?\s*(비어|빈|없는|없음|누락|미입력|안\s*적힌|안\s*들어간)/i.exec(q);
        if (emptyM) {
            var ef = /제조사|메이커|maker/i.test(emptyM[1]) ? { k: 'MFRPN', ko: '제조사' } : /자재/.test(emptyM[1]) ? { k: 'WGBEZ60', ko: '자재그룹' } : { k: 'STPRS1', ko: '표준 단가' };
            var erows = [], eseen = {}, etotal = 0;
            units.forEach(function (u) {
                (byU[u].rows || []).forEach(function (r) {
                    var c = String(r.IDNRK || '').trim(); if (!c) return;
                    etotal++;
                    var v = String(r[ef.k] == null ? '' : r[ef.k]).trim();
                    if (v && !(ef.k === 'STPRS1' && !(parseFloat(v.replace(/[^0-9.-]/g, '')) > 0))) return;
                    var key = u + '|' + c; if (eseen[key]) return; eseen[key] = 1;
                    erows.push({ 모델: u, 레벨: r._level != null ? r._level : '', 코드: c, 내역: r.OJTXP || '', 자재그룹: r.WGBEZ60 || '' });
                });
            });
            return { rows: erows.slice(0, 80), count: erows.length,
                     summary: '■ ' + src.label + (src.open ? ' (지금 열린 프로젝트)' : ' (그 프로젝트 파일에서)') + ' 저장된 BOM(' + units.join('·') + ') — ' + ef.ko + ' 칸이 빈 부품 ' + erows.length + '개 (전체 ' + etotal + '줄 중, 같은 모델의 같은 코드는 한 번)'
                         + (erows.length > 80 ? ' — 처음 80개만 표에' : '') + (ef.k === 'MFRPN' ? '\n※ 제조사는 SAP 자재마스터의 제조사 부품번호(MFRPN) 칸입니다. 조립품(반제품)은 원래 비어 있는 게 보통입니다.' : '') };
        }
        var stop = /^(bom|비오엠|이|그|프로젝트|제품|모델|에|에서|뭐|무엇|뭘|써|쓰|쓰는|사용|들어간|들어가는|부품|자재|몇|개|알려|알려줘|줘|해줘|보여|보여줘|확인|있어|어떤|목록|전체|명세|자재그룹별|자재그룹|그룹별|그룹|개수|몇개|종류|수량|별|들어가|쓰여|쓰인|무슨|총|전체|재료비|원가|총액|합계|금액|얼마|얼마야|가격|비용|총합|가장|제일|비싼|고가|단가|높은|큰|순|순서|top|부품|개|5개|10개)$/i;
        // 💰 [2026-12-08 실측] "TVD BOM 총 재료비 얼마야" 가 M.C 표로만 답했다 — BOM 으로도 더한다(리프 부품 × 위 조립품 수량 곱 × 표준단가)
        var wantCost = /재료비|원가|총액|합계|금액|얼마|가격|비용/.test(q) && !/비싼|고가|단가\s*(가\s*)?(높|큰)|가격\s*(이\s*)?(높|큰)|가격\s*순|단가\s*순/.test(q);
        // 💸 [2026-12-08 실측] "BOM 에서 가장 비싼 부품 5개" 가 M.C 로 가서 '단가 없음' — 저장된 BOM 의 표준가로 줄 세운다
        var wantTop = /비싼|고가|단가\s*(가\s*)?(높|큰)|가격\s*(이\s*)?(높|큰)|가격\s*순|단가\s*순/.test(q);
        var topN = Math.min(30, +((q.match(/(\d{1,2})\s*(개|가지|위|건)/) || [])[1] || 10));
        var words = (window._searchTokens ? window._searchTokens(q) : q.split(/\s+/)).map(function (w) { w = String(w).toLowerCase().replace(/[?!.,~'"“”()\[\]]+/g, ''); var w2 = w.replace(/(은|는|이|가|을|를|에|의|도|야|요|냐|니)$/, ''); return w2.length >= 2 ? w2 : w; })
            .filter(function (w) { return w.length >= 2 && !stop.test(w) && units.every(function (u) { return u.toLowerCase() !== w; }) && String(src.label || '').toLowerCase().indexOf(w) < 0; });
        // [2026-12-15 실측] "SHUFFLER 4.3 BOM 커넥터" — 크기 '4.3' 이 점이 빠진 '43' 으로 찾을 말에 섞여 커넥터 0줄이었다
        var lblN = String(src.label || '').replace(/[^0-9A-Za-z가-힣]+/g, '');
        if (/\d\.\d/.test(q)) words = words.filter(function (w) { return !(/^\d{2,4}$/.test(w) && q.replace(/(\d)\.(\d)/g, '$1$2').indexOf(w) >= 0 && q.indexOf(w) < 0 && lblN.indexOf(w) >= 0); });
        var AL = window.QA_BOM_WORD_ALIASES || {}, partHits = [];
        var groups = words.map(function (w) { var k = Object.keys(AL).filter(function (a) { return w.indexOf(a) === 0; })[0]; return k ? [w].concat(AL[k]) : [w]; });
        // [2026-12-08 실측] "커넥터 뭐 써?"·"하네스 몇 개야" 의 남은 말('써?'·'개야')까지 전부 맞아야 해서 늘 0건이었다
        //  → BOM 어느 줄에도 안 걸리는 말은 빼고(빠진 말은 알린다), 걸리는 말끼리만 AND
        var hayOf = function (r) { return [r.IDNRK, r.OJTXP, r.WGBEZ60, r.MFRPN, r.ZTEXT].join(' ').toLowerCase(); };
        var allRows = []; units.forEach(function (u) { allRows = allRows.concat(byU[u].rows); });
        var dropped = [], bomViz = [], costViz = [];
        groups = groups.filter(function (g, gi) { var ok = allRows.some(function (r) { var h = hayOf(r); return g.some(function (w) { return h.indexOf(w) >= 0; }); }); if (!ok) dropped.push(words[gi]); return ok; });
        if (wantTop) {
            var numT = function (v) { var n = parseFloat(String(v || '').replace(/[^0-9.-]/g, '')); return isNaN(n) ? 0 : n; };
            var priced = [];
            units.forEach(function (u) {
                (byU[u].rows || []).forEach(function (r) {
                    var up = numT(r.STPRS1) && numT(r.PEINH1) ? numT(r.STPRS1) / numT(r.PEINH1) : 0;
                    if (!up) return;
                    if (groups.length) { var h = hayOf(r); if (!groups.some(function (g) { return g.some(function (w) { return h.indexOf(w) >= 0; }); })) return; }
                    priced.push({ u: u, r: r, up: up, ext: up * (numT(r.MENGE) || 1) });
                });
            });
            var seenC = {}, top = priced.sort(function (a, b) { return b.up - a.up; }).filter(function (x) { var k = x.r.IDNRK || (x.u + '|' + x.r.OJTXP); if (seenC[k]) { if (seenC[k].us.indexOf(x.u) < 0) seenC[k].us.push(x.u); return false; } x.us = [x.u]; seenC[k] = x; return true; }).slice(0, topN);   // 같은 부품은 모델이 여럿이어도 한 줄(그림에 같은 패널이 세 번 나왔다)
            var LT = ['프로젝트 ' + src.label + (src.open ? ' (지금 열린 프로젝트)' : ' (그 프로젝트 파일에서)') + ' — 저장된 BOM 에서 단가(표준가 STPRS1÷PEINH1, KRW) 높은 순 ' + top.length + '개' + (groups.length ? ' ("' + words.join(', ') + '" 든 부품만)' : '')];
            top.forEach(function (x, i) { var r = x.r; LT.push((i + 1) + '. [' + (x.us || [x.u]).join(' / ') + '] ' + (r.IDNRK || '') + ' ' + (r.OJTXP || '') + ' — 단가 ' + Math.round(x.up).toLocaleString() + '원 ×' + (r.MENGE || 1) + ' = ' + Math.round(x.ext).toLocaleString() + '원' + (r.WGBEZ60 ? ' · ' + r.WGBEZ60 : '') + (r.MFRPN ? ' · ' + r.MFRPN : '')); });
            if (!top.length) LT.push('단가가 적힌 부품이 없다(BOM 을 ZMM009 보강까지 받아야 단가가 들어온다).');
            LT.push('(조립품(반제품) 줄도 자기 표준가가 있으면 같이 섞인다 — 부품만 보려면 자재그룹을 같이 말하라. M.C Table(USD)과 다를 수 있다.)');
            var tv = window._qaViz && top.length ? window._qaViz.bars({ title: src.label + ' BOM 단가 높은 부품', oneColor: true, items: top.map(function (x) { return { label: (x.r.IDNRK || '') + ' ' + String(x.r.OJTXP || '').slice(0, 14), value: x.up, text: Math.round(x.up).toLocaleString() + '원' }; }) }) : null;
            return { count: top.length, summary: LT.join('\n'), visual: tv ? { html: tv } : null };
        }
        if (words.length && !groups.length && !wantCost) return { count: 0, summary: '프로젝트 ' + src.label + ' 의 저장된 BOM 에 "' + words.join(' ') + '" 이 든 부품이 없다. 자재그룹: ' + Object.keys(allRows.reduce(function (o, r) { o[String(r.WGBEZ60 || '-')] = 1; return o; }, {})).slice(0, 25).join(', ') };
        var num = function (v) { var n = parseFloat(String(v || '').replace(/[^0-9.-]/g, '')); return isNaN(n) ? 0 : n; };
        var L = ['프로젝트 ' + src.label + (src.open ? ' (열린 프로젝트)' : ' (그 프로젝트 파일에서 읽음)') + ' — 저장된 BOM' + (groups.length ? ', "' + words.filter(function (w) { return dropped.indexOf(w) < 0; }).join(' ') + '" 든 부품' : '')];
        var total = 0;
        units.forEach(function (u) {
            var st = byU[u], rows = st.rows;
            var hit = rows.filter(function (r) {
                if (!groups.length) return false;
                var h = [r.IDNRK, r.OJTXP, r.WGBEZ60, r.MFRPN, r.ZTEXT].join(' ').toLowerCase();
                return groups.every(function (g) { return g.some(function (w) { return h.indexOf(w) >= 0; }); });
            });
            var head = '■ 모델 ' + u + ' — 자재 ' + (st.material || '') + (st.fetchedAt ? ' · 받은 날 ' + String(st.fetchedAt).slice(0, 10) : '') + ' · 전체 ' + rows.length + '줄';
            if (wantCost) {
                var lvOf = function (r) { var v = r._level != null ? Number(r._level) : parseInt(String(r.STUFE || '').replace(/\D/g, ''), 10); return isNaN(v) ? 1 : v; };
                var stack = [], sum = 0, leaves = 0, noPrice = 0, inScope = 0, sumHit = 0;
                rows.forEach(function (r, ri) {
                    var lv = lvOf(r);
                    while (stack.length && stack[stack.length - 1].lv >= lv) stack.pop();
                    var mult = (stack.length ? stack[stack.length - 1].qty : 1) * (num(r.MENGE) || 1);
                    stack.push({ lv: lv, qty: mult });
                    var nx = rows[ri + 1];
                    if (nx && lvOf(nx) > lv) return;          // 하위가 있는 조립품은 하위에서 센다(두 번 세지 않게)
                    leaves++;
                    var up = num(r.STPRS1) && num(r.PEINH1) ? num(r.STPRS1) / num(r.PEINH1) : 0;
                    if (!up) { noPrice++; return; }
                    sum += up * mult;
                    if (groups.length) { var h0 = [r.IDNRK, r.OJTXP, r.WGBEZ60, r.MFRPN, r.ZTEXT].join(' ').toLowerCase(); if (groups.every(function (g) { return g.some(function (w) { return h0.indexOf(w) >= 0; }); })) { sumHit += up * mult; inScope++; } }
                });
                costViz.push({ label: u, value: Math.round(sum), text: Math.round(sum).toLocaleString() + '원' });
                L.push(head + ' · 💰 BOM 재료비(최하위 부품 ' + leaves + '개 × 위 조립품 수량 × 표준단가) 합 ' + Math.round(sum).toLocaleString() + '원'
                       + (noPrice ? ' · 단가 없는 부품 ' + noPrice + '개는 빠짐' : '')
                       + (groups.length ? ' · 그중 찾는 말 든 부품 ' + inScope + '개 ' + Math.round(sumHit).toLocaleString() + '원' : ''));
                if (!groups.length) return;
            }
            if (!groups.length) {
                var cnt = {};
                rows.forEach(function (r) { var g = String(r.WGBEZ60 || '(그룹 없음)'); cnt[g] = (cnt[g] || 0) + 1; });
                L.push(head + ' · 자재그룹별: ' + Object.keys(cnt).sort(function (a, b) { return cnt[b] - cnt[a]; }).slice(0, 15).map(function (g) { return g + ' ' + cnt[g]; }).join(', '));
                if (window._qaViz) bomViz.push(window._qaViz.bars({ title: src.label + ' ' + u + ' BOM 자재그룹별 줄 수', oneColor: true, unit: '줄',
                    items: Object.keys(cnt).sort(function (a, b) { return cnt[b] - cnt[a]; }).map(function (g) { return { label: g, value: cnt[g] }; }) }));
                return;
            }
            var qty = hit.reduce(function (a, r) { return a + num(r.MENGE); }, 0);
            // 🔢 [2026-12-10 실측] "커넥터 몇 종류야" — 같은 코드가 두 줄(설치지점이 다른 것)이라 13줄을 "13종" 이라 답했다. 종류 = 서로 다른 품목 코드 수를 코드가 센다
            var kinds = Object.keys(hit.reduce(function (o, r) { o[String(r.IDNRK || r.OJTXP || '')] = 1; return o; }, {})).length;
            L.push(head + ' · 찾은 것 ' + hit.length + '줄' + (hit.length ? ' = 서로 다른 품목 코드 ' + kinds + '종 (수량 합 ' + (Math.round(qty * 1000) / 1000) + ')' : '')
                   + (hit.length && kinds !== hit.length ? ' — "몇 종류" 는 ' + kinds + '종이다(같은 코드가 설치지점마다 여러 줄)' : ''));
            // 🏭 [2026-12-11 실측] "커넥터 제조사별 몇 종류" — AI 가 직접 세서 '2개사' 라 하고 셋을 늘어놓고 10+2+2 ≠ 12 가 됐다. 제조사별 코드 수도 코드가 센다(한 코드는 한 제조사에만)
            if (kinds > 1) {
                var mk = {}, seenC = {};
                hit.forEach(function (r) { var c = String(r.IDNRK || r.OJTXP || ''); if (seenC[c]) return; seenC[c] = 1; var m = String(r.MFRPN || '').trim() || '(제조사 없음)'; (mk[m] = mk[m] || []).push(c); });
                var mks = Object.keys(mk).sort(function (a, b) { return mk[b].length - mk[a].length; });
                L.push('   제조사별(품목 코드 기준, 합 ' + kinds + '종 · ' + mks.length + '곳): ' + mks.map(function (m) { return m + ' ' + mk[m].length + '종(' + mk[m].join(', ') + ')'; }).join(' / ') + ' — 이 숫자를 그대로 쓸 것');
            }
            if (!hit.length) L.push('   (없음 — 이 모델 BOM 의 자재그룹: ' + Object.keys(rows.reduce(function (o, r) { o[String(r.WGBEZ60 || '-')] = 1; return o; }, {})).slice(0, 20).join(', ') + ')');
            total += hit.length; hit.forEach(function (r) { partHits.push({ u: u, r: r, at: String(st.fetchedAt || '').slice(0, 10) }); });
            hit.slice(0, 40).forEach(function (r) {
                var price = num(r.STPRS1) && num(r.PEINH1) ? ' · 단가 ' + (Math.round(num(r.STPRS1) / num(r.PEINH1) * 100) / 100) + '원' : '';
                L.push('   - ' + (r.IDNRK || '') + ' ' + (r.OJTXP || '') + ' ×' + (r.MENGE || '?') + (r.MMEIN || '') + (r.EBORT ? ' · 위치 ' + r.EBORT : '')
                       + (r.WGBEZ60 ? ' · ' + r.WGBEZ60 : '') + (r.MFRPN ? ' · 제조사 ' + r.MFRPN : '') + price + ' · 레벨 ' + (r._level != null ? r._level : String(r.STUFE || '').replace(/\D/g, '')));
            });
            if (hit.length > 40) L.push('   … 외 ' + (hit.length - 40) + '줄');
            // 🔀 [2026-12-12 실측] "SHUFFLER 4.3 BOM 에서 패널 뭐 써" → BOM 은 133015 인데 주요자재 칸에 'PANEL = 133025 A043FAN01.0'(133025 는 터치 유리 코드)이 적혀 있어 AI 가 둘을 섞어 '133025 A043FAN01.0' 이라 답했다.
            //    주요자재의 같은 부품 이름(설명)이 BOM 에선 다른 코드면 그 사실을 적어 둔다(BOM 이 기준)
            try {
                var mats = [];
                (src.td.projectModels || []).forEach(function (pmd) { (pmd.materials || []).forEach(function (m) { mats.push(m); }); });
                (src.td.projectMaterials || []).forEach(function (m) { mats.push(m); });
                var warned = {};
                hit.forEach(function (r) {
                    var desc = String(r.OJTXP || '').toUpperCase().replace(/\s+/g, '');
                    mats.forEach(function (m) {
                        var md = String(m.description || '').toUpperCase().replace(/\s+/g, ''), mc = (String(m.ktkPn || '').match(/\d{6}/) || [''])[0];
                        if (md.length < 6 || !mc || desc.indexOf(md) < 0 || mc === String(r.IDNRK || '')) return;
                        // [2026-12-22 실측 929] 주요자재 303373(PBA-AD ADONIS-QLW)이 BOM 에 그대로 있는데 그 밑의 맨 PCB 132487(이름에 같은 ADONIS-QLW)을 보고 '코드가 다르다' 고 했다 → 주요자재 코드가 BOM 에 있으면 경고하지 않는다
                        if (rows.some(function (x) { return String(x.IDNRK || '') === mc; })) return;
                        var k = mc + '|' + r.IDNRK; if (warned[k]) return; warned[k] = 1;
                        L.push('   ⚠️ 프로젝트 개요 ▸ 주요자재엔 ' + (m.category || '') + ' = ' + mc + ' ' + (m.description || '') + ' 로 적혀 있는데 BOM 의 그 부품 코드는 ' + r.IDNRK + ' 이다 — BOM 코드(' + r.IDNRK + ')가 맞다, 답에 ' + mc + ' 를 쓰지 말고 주요자재를 고칠 것을 알려라');
                    });
                });
            } catch (e) { /* 대조 못 하면 그냥 둔다 */ }
        });
        if (dropped.length) L.push('(BOM 에 없는 말이라 찾기에서 뺀 말: ' + dropped.join(', ') + ')');
        if (wantCost && window._qaViz && costViz.length > 1) bomViz.push(window._qaViz.bars({ title: src.label + ' BOM 재료비(모델별, 원)', items: costViz, unit: '원', oneColor: true }));
        if (src.note) L.push(src.note);
        if (wantCost) L.push('(BOM 재료비는 SAP 표준가(KRW) 합이다 — M.C Table(USD, 협력사 견적)과 다를 수 있다. 질문이 BOM 기준이면 이 값을 먼저 말하고 M.C 는 참고로.)');
        L.push('(SAP 에서 받아 저장해 둔 BOM 이다 — 최신이 아닐 수 있다. 단가는 표준가(KRW). 새로 받으려면 BOM 탭에서 조회.)');
        return { count: total, hits: wantCost ? null : partHits, label: src.label, dropped: dropped, words: words, summary: L.join('\n'), visual: bomViz.length ? bomViz.filter(Boolean).map(function (h) { return { html: h }; }) : null };
    };

    // ⚖️ [2026-12-10 실측] "STELLAR 랑 OBSIDIAN 27 재료비 비교해줘" — 첫 프로젝트(열린 STELLAR)만 읽고 OBSIDIAN 은 "전환해야 한다" 고 답했다.
    //    질문에 프로젝트가 둘 이상 걸리면 같은 계산을 프로젝트마다 돌려 붙인다(읽기만, 상한 4).
    window._qaProjectMc = async function (mcArgs) {
        var q0 = String((mcArgs && mcArgs.q) || ''), got = null;
        try { got = window._qaSourcesFor ? await window._qaSourcesFor(await qaNarrowQ(q0)) : null; } catch (e) { got = null; }
        var srcs = (got && got.srcs) || [];
        if (srcs.length < 2 || _qaTdOverride) return await qaProjectMcOne(mcArgs);
        var parts = [], vis = [], cnt = 0;
        for (var i = 0; i < Math.min(4, srcs.length); i++) {
            _qaTdOverride = srcs[i];
            var r;
            try { r = await qaProjectMcOne(mcArgs); } catch (e) { r = { count: 0, summary: '⚠️ ' + (e && e.message) }; }
            finally { _qaTdOverride = null; }
            parts.push('══ ' + srcs[i].label + (srcs[i].open ? ' (열린 프로젝트)' : ' (그 프로젝트 파일에서)') + ' ══\n' + (r && r.summary || '(없음)'));
            if (r && r.visual) vis = vis.concat(r.visual);
            cnt += (r && r.count) || 0;
        }
        if (got.note) parts.push(got.note);
        parts.push('(질문에 걸린 프로젝트 ' + srcs.length + '개를 각각 읽었다 — 견줄 때는 같은 기준(MP·같은 통화)끼리 견주고, 한쪽이 비어 있으면 비어 있다고 말하라.)');
        return { count: cnt, summary: parts.join('\n\n'), visual: vis.length ? vis : null };
    };
    async function qaProjectMcOne(mcArgs) {
        // [2026-12-08 실측] "BOM 총 재료비" 에 AI 가 두 도구를 다 부르고 늘 M.C(USD)로 답했다(경고 문구도 무시) —
        //  BOM 질문(그리고 M.C 라는 말이 없으면)엔 M.C 숫자를 아예 안 준다
        var qMc = String((mcArgs && mcArgs.q) || '');
        if (/bom|비오엠/i.test(qMc) && !/m\.?c\b|엠씨|판가|재료비율/i.test(qMc))
            return { count: 0, summary: '질문이 BOM 기준이다 — M.C Table 값은 쓰지 말고 "저장된 BOM 에서 부품 찾기"(qa_project_bom) 결과의 💰 BOM 재료비(원, SAP 표준가)로 답하라. M.C 가 궁금하면 "M.C 알려줘" 로 따로 물으라고 덧붙여도 된다.' };
        var mcSrc = await qaTdFor(String((mcArgs && mcArgs.q) || ''));
        var td = mcSrc.td;
        var num = function (v) { if (v === undefined || v === null) return 0; var n = parseFloat(String(v).replace(/[^0-9.-]+/g, '')); return isNaN(n) ? 0 : n; };
        var F = ['protoBCost', 'protoBNre', 'protoCost', 'protoNre', 'mpCost', 'mpNre'];
        var units = mcSrc.open ? ((window.getMcUnits && window.getMcUnits()) || []).slice() : (td.mcUnits || []).slice();
        if (!units.length) units = [''];
        // [2026-12-11 실측] "STELLAR TVD 패널 단가" — 세 모델을 다 실어 AI 가 MVD 값을 'STELLAR 모델' 로 따로 적었다. 질문이 모델을 말하면 그 모델만
        var qUp = qMc.toUpperCase(), namedU = units.filter(function (u) { return u && new RegExp('(^|[^A-Z0-9])' + u.toUpperCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '([^A-Z0-9]|$)').test(qUp); });
        if (namedU.length) units = namedU;
        var active = mcSrc.open ? (window.mcActiveUnit || '') : '\u0000';   // 다른 파일은 모델마다 mcRevisionsByUnit

        var out = [], salesOnly = [];
        var wantRev = /리비전|revision|\br\d\b.{0,8}(vs|비교|차이|대비)|(비교|차이|변경|바뀐|달라)|오른|올랐|증가|인상|상승|내린|내렸|떨어진|줄어든|감소/i.test(qMc);   // [2026-12-11] "재료비 가장 많이 오른 품목" — 리비전 차이를 안 실어 가장 비싼 품목으로 답했다
        units.forEach(function (u) {
            var revs = (u === active) ? (td.mcRevisions || {}) : ((td.mcRevisionsByUnit || {})[u] || (u === '' ? td.mcRevisions : null) || {});
            var rev = window._mcLatestRevWithData ? window._mcLatestRevWithData(revs) : 'R1';
            var rows = (revs[rev] || []).filter(function (r) { var t = String(r.type || '').toUpperCase().replace(/\s/g, ''); return t !== 'SUBTOTAL' && t !== 'TOTAL'; });
            if (!window._mcHasRealMoney || !window._mcHasRealMoney(rows)) {
                // [2026-12-07 실측] AMUSNET 3개는 M.C 품목이 다 비었는데 영업판가(R4 MP $350)는 적혀 있었다 — 판가만이라도 알린다
                var spAll = (u === active ? td.mcSalesPriceDetail : ((td.mcSalesPriceDetailByUnit || {})[u] || (u === '' ? td.mcSalesPriceDetail : null))) || {};
                var spRevs = Object.keys(spAll).filter(function (k) { return F.some(function (f) { return num((spAll[k] || {})[f]); }); })
                    .sort(function (a, b) { return (parseInt(String(a).replace(/\D/g, ''), 10) || 0) - (parseInt(String(b).replace(/\D/g, ''), 10) || 0); });
                if (spRevs.length) {
                    var spr = spRevs[spRevs.length - 1], spv = spAll[spr] || {};
                    salesOnly.push({ model: u || '(기본)', revision: spr, revisions: spRevs.join(','), protoBCost: num(spv.protoBCost), protoCost: num(spv.protoCost), mpCost: num(spv.mpCost) });
                }
                return;
            }
            var tot = {}; F.forEach(function (f) { tot[f] = 0; });
            rows.forEach(function (r) { F.forEach(function (f) { tot[f] += num(r[f]); }); });
            var sales = (u === active ? td.mcSalesPriceDetail : ((td.mcSalesPriceDetailByUnit || {})[u] || (u === '' ? td.mcSalesPriceDetail : null))) || {};
            var sp = sales[rev] || {};
            var o = { model: u || '(기본)', revision: rev, revisions: window._mcRevList ? window._mcRevList(revs, { onlyWithMoney: true }).join(',') : rev, rows: rows.length, currency: 'USD' };
            var rn9 = function (k) { return parseInt(String(k).replace(/\D/g, ''), 10) || 0; }; o.emptyNewer = Object.keys(revs).filter(function (k) { return /^R\d+$/i.test(k) && rn9(k) > rn9(rev); }).sort(function (a, b) { return rn9(a) - rn9(b); }).join(', ');
            F.forEach(function (f) { if (tot[f]) o[f] = Math.round(tot[f] * 100) / 100; if (num(sp[f])) o['sales_' + f] = num(sp[f]); });
            // 📈 [2026-12-07 사용자 요청 "판가 확인·mc 비율"] 재료비율 = M.C ÷ 영업판가 ×100 — M.C 엑셀 출력(js/04k)의 '재료비율' 줄과 같은 식
            F.forEach(function (f) { var s = num(sp[f]); if (s > 0 && tot[f]) o['ratio_' + f] = (tot[f] / s * 100).toFixed(1) + '%'; });
            // 🔩 [2026-12-07 사용자 요청 "특정 부품의 가격"] 줄마다(TYPE ▸ ITEM) — q 가 있으면 그 말이 든 줄만
            var lastT = '';
            o.items = rows.map(function (r) {
                var t = String(r.type || '').trim(); if (t) lastT = t;
                return { type: lastT, item: String(r.item || '').trim(), group: String(r.group || '').trim(), mpCost: num(r.mpCost), protoCost: num(r.protoCost), protoBCost: num(r.protoBCost), note: String(r.note || '').trim() };
            }).filter(function (x) { return x.item || x.mpCost || x.protoCost; });
            if (window._mcRevList) o.revTotals = window._mcRevList(revs, { onlyWithMoney: true }).map(function (rv) {
                var tt = 0; (revs[rv] || []).forEach(function (r) { var tu = String(r.type || '').toUpperCase().replace(/\s/g, ''); if (tu !== 'SUBTOTAL' && tu !== 'TOTAL') tt += num(r.mpCost); });
                var spv = num((sales[rv] || {}).mpCost);
                return { rev: rv, mp: Math.round(tt * 100) / 100, ratio: spv && tt ? (tt / spv * 100).toFixed(1) + '%' : '' };
            });
            // 🔁 [2026-12-08 실측] "M.C 리비전별 차이 알려줘" 에 최신 리비전만 답했다 — 리비전마다 합계·판가 + 바로 앞 리비전과 달라진 품목
            if (wantRev && window._mcRevList) {
                var rl = window._mcRevList(revs, { onlyWithMoney: true });
                var keyOf = function (r, lt) { return (lt + ' ▸ ' + String(r.item || '').trim() + ' ' + String(r.group || '').trim()).trim(); };
                var mapOf = function (rv) { var m = {}, lt = ''; (revs[rv] || []).forEach(function (r) { var t = String(r.type || '').trim(); if (t) lt = t; var tu = t.toUpperCase().replace(/\s/g, ''); if (tu === 'SUBTOTAL' || tu === 'TOTAL') return; var k = keyOf(r, lt); if (!String(r.item || '').trim() && !num(r.mpCost)) return; m[k] = num(r.mpCost) || num(r.protoCost); }); return m; };
                o.revLines = rl.map(function (rv, i) {
                    var t2 = 0; (revs[rv] || []).forEach(function (r) { var tu = String(r.type || '').toUpperCase().replace(/\s/g, ''); if (tu !== 'SUBTOTAL' && tu !== 'TOTAL') t2 += num(r.mpCost); });
                    var sp2 = num((sales[rv] || {}).mpCost);
                    var line = rv + ': MP M.C $' + (Math.round(t2 * 100) / 100) + (sp2 ? ' · 판가 $' + sp2 + ' · 재료비율 ' + (t2 / sp2 * 100).toFixed(1) + '%' : '');
                    if (i > 0) {
                        var a = mapOf(rl[i - 1]), b = mapOf(rv), ch = [];
                        // [2026-12-14 실측] "TPR R2 대비 R3 제일 많이 오른 품목" — 새로 생긴 품목(LED BAR 등)을 빼고 값이 바뀐 줄만 봐 LCM +$12 라고 했다(합계는 +$213). 새 품목은 0 에서 오른 것으로 보고 차이 큰 순으로
                        var chD = [];
                        Object.keys(b).forEach(function (k) { if (!(k in a)) chD.push({ d: b[k], t: '+ ' + k + ' $' + b[k] + ' (새 품목, +$' + (Math.round(b[k] * 100) / 100) + ')' }); else if (Math.abs(a[k] - b[k]) > 0.004) chD.push({ d: b[k] - a[k], t: '~ ' + k + ' $' + a[k] + '→$' + b[k] + ' (' + (b[k] >= a[k] ? '+' : '−') + '$' + Math.round(Math.abs(b[k] - a[k]) * 100) / 100 + ')' }); });
                        Object.keys(a).forEach(function (k) { if (!(k in b)) chD.push({ d: -a[k], t: '- ' + k + ' $' + a[k] + ' (빠짐, −$' + (Math.round(a[k] * 100) / 100) + ')' }); });
                        chD.sort(function (x, y) { return y.d - x.d; });
                        ch = chD.map(function (x) { return x.t; });
                        line += '\n      ' + rl[i - 1] + '→' + rv + ' 달라진 품목 ' + ch.length + '줄(많이 오른 순 — 새 품목 포함)' + (ch.length ? ': ' + ch.slice(0, 15).join(' | ') + (ch.length > 15 ? ' …외 ' + (ch.length - 15) : '') : '');
                    }
                    return line;
                });
            }
            out.push(o);
        });
        // 글로 — 행 표로 넘기면 배열(items)·sales_* 칸이 빠진다(rowsToText 는 평평한 몇 칸만 싣는다)
        var q = String((mcArgs && mcArgs.q) || '').trim().toLowerCase();
        var qWords = q ? q.split(/[\s,]+/).map(function (w) { return w.replace(/(가격|단가|은|는|이|가|의)$/, ''); }).filter(function (w) { return w.length >= 2 && !/^(가격|단가|얼마|얼마야|원가|재료비|판가|비율|m\.?c|mc|확인|알려|알려줘|줘|해줘|이|프로젝트|모델|부품|리비전|리비전별|revision|차이|비교|변경|바뀐|달라진|대비|vs|별|비싼|가장|제일|항목|품목|큰|높은|상위|순|순위|top|\d+개|중|재료비|원가|들어가는|드는|많이)$/i.test(w); }) : [];
        // [2026-12-11 실측] "STELLAR TPR 컨버터 단가" — 'stellar'·'tpr' 도 품목 찾을 말이 돼 비고에 TPR 이 든 DIE CAST 가 같이 나왔다. 모델·프로젝트 이름은 품목 말이 아니다
        var _mcNameW = ((mcSrc && mcSrc.label) || '').toLowerCase().split(/[^a-z0-9가-힣]+/).concat((units || []).map(function (u) { return String(u || '').toLowerCase(); }));
        qWords = qWords.filter(function (w) { return _mcNameW.indexOf(String(w).toLowerCase()) < 0 && !/^(stellar|obsidian|shuffler|lnw|amusnet|zitro|konami)$/i.test(w); });
        // [2026-12-15 실측] "STELLAR TVD M.C 리비전별 총액 추이" — '총액'·'추이' 를 품목 이름으로 찾아 "품목('총액' 든 줄) 0줄" 이 붙었다
        qWords = qWords.filter(function (w) { return !/^(총액|합계|총|추이|흐름|변화|변동|추세|history|trend|total)$/i.test(w); });
        // [2026-12-07 실측] "패널 가격" 이 0건 — M.C 표에선 패널이 'LCM'(TYPE)·'LCM IPS'(GROUP) 로 적혀 있었다. 사람 말 → M.C 이름(데이터)
        var AL = window.QA_MC_ITEM_ALIASES || {};
        qWords = [].concat.apply([], qWords.map(function (w) { var k = Object.keys(AL).filter(function (a) { return a === w || w.indexOf(a) === 0; })[0]; return k ? [w].concat(AL[k]) : [w]; }));
        var money = function (v) { return v ? '$' + (Math.round(v * 100) / 100).toLocaleString('en-US') : '-'; };
        // 💸 [2026-12-08 실측] "M.C 재료비 중 가장 비싼 항목" — '비싼·항목' 을 찾을 말로 써 0줄이 됐다. 비싼 순 N개로 답한다(모델마다)
        var wantTop = /비싼|고가|가장\s*(큰|높은|많이)|제일\s*(큰|높은|비싼)|단가\s*높|많이\s*(드는|들어가는)|상위|top\s*\d*/i.test(q);
        var topN = (function () { var m = /(\d{1,2})\s*개/.exec(q); return m ? Math.min(30, Math.max(1, +m[1])) : 5; })();
        var L = ['프로젝트 ' + mcSrc.label + (mcSrc.open ? ' (열린 프로젝트)' : ' (그 프로젝트 파일에서 읽음)')];
        if (mcSrc.note) L.push(mcSrc.note);
        out.forEach(function (o) {
            L.push('■ 모델 ' + o.model + ' — ' + o.revision + '(금액 있는 리비전 ' + o.revisions + ', USD)' + (o.emptyNewer ? ' ⚠️ 더 새 리비전 ' + o.emptyNewer + ' 도 만들어져 있지만 금액이 비어 있습니다 — 최신을 물으면 이 말을 꼭 같이 적을 것' : ''));
            L.push('  M.C 합계: Proto B ' + money(o.protoBCost) + ' · Proto A ' + money(o.protoCost) + ' · MP ' + money(o.mpCost) + ' / 개발비(NRE) MP ' + money(o.mpNre));
            L.push('  영업판가: Proto B ' + money(o.sales_protoBCost) + ' · Proto A ' + money(o.sales_protoCost) + ' · MP ' + money(o.sales_mpCost)
                   + ((o.sales_protoBCost || o.sales_protoCost || o.sales_mpCost) ? '' : ' (M.C Table 의 영업판가 줄이 비어 있다)'));
            if (o.revLines && o.revLines.length) { L.push('  리비전별(MP 기준, 오래된 것부터):'); o.revLines.forEach(function (x) { L.push('    - ' + x); }); }
            L.push('  재료비율(M.C÷판가): Proto B ' + (o.ratio_protoBCost || '-') + ' · Proto A ' + (o.ratio_protoCost || '-') + ' · MP ' + (o.ratio_mpCost || '-'));
            var its = o.items;
            if (wantTop) {
                var tops = its.filter(function (x) { return x.mpCost || x.protoCost; }).sort(function (a, b) { return (b.mpCost || b.protoCost) - (a.mpCost || a.protoCost); }).slice(0, topN);
                L.push('  💸 비싼 품목 ' + tops.length + '개(MP 원가 순, 없으면 Proto A):');
                tops.forEach(function (x, i) { L.push('   ' + (i + 1) + '. ' + x.type + ' ▸ ' + (x.item || '-') + (x.group ? ' (' + x.group + ')' : '') + ' : MP ' + money(x.mpCost) + ' · Proto A ' + money(x.protoCost) + (o.mpCost && x.mpCost ? ' · 합계의 ' + (x.mpCost / o.mpCost * 100).toFixed(1) + '%' : '')); });
                o._tops = tops;
                return;
            }
            // 한글 부품 말 ↔ M.C 영문 품목(데이터) — "컨버터 단가" 가 CONVERTER 줄을 못 찾았다(2026-12-11 실측)
            var MC_KO = window.QA_MC_ITEM_SYN || { '컨버터': ['converter', 'conv'], '패널': ['panel', 'lcm'], '터치': ['touch', 'tsp'], '커넥터': ['connector'], '케이블': ['cable', 'harness'], '하네스': ['harness'], '보드': ['bd', 'board', 'pcb'], '유리': ['glass'], '글라스': ['glass'], '기구': ['mech'], '포장': ['packing', 'box'], '스피커': ['speaker'], '스케일러': ['scaler', 'ad'] };
            var qW2 = []; qWords.forEach(function (w) { qW2.push(w); var lw = String(w).toLowerCase(); Object.keys(MC_KO).forEach(function (k) { if (lw.indexOf(k) >= 0) qW2 = qW2.concat(MC_KO[k]); }); });
            if (qWords.length) its = its.filter(function (x) { var h = (x.type + ' ' + x.item + ' ' + x.group + ' ' + x.note).toLowerCase(); return qW2.some(function (w) { return h.indexOf(String(w).toLowerCase()) >= 0; }); });
            if (qWords.length || its.length <= 40) {
                L.push('  품목' + (qWords.length ? '("' + qWords.join(', ') + '" 든 줄)' : '') + ' ' + its.length + '줄:');
                its.slice(0, 40).forEach(function (x) { L.push('   - ' + x.type + ' ▸ ' + (x.item || '-') + (x.group ? ' (' + x.group + ')' : '') + ' : MP ' + money(x.mpCost) + ' · Proto A ' + money(x.protoCost) + ' · Proto B ' + money(x.protoBCost)); });
            } else L.push('  품목 ' + its.length + '줄(부품 이름을 말하면 그 줄만 보여 준다)');
        });
        var mcViz = null;
        if (wantTop && window._qaViz && out.length && out[0]._tops && out[0]._tops.length) {
            // [2026-12-11 실측] "STELLAR TPR M.C 에서 가장 비싼 품목 3개" — 그림이 열린 모델(MVD)로 나왔다. 질문에 모델 이름이 있으면 그 모델
            var oQ = out.filter(function (o) { return o.model && new RegExp('(^|[^a-z])' + String(o.model).toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '([^a-z]|$)').test(q) && o._tops && o._tops.length; })[0];
            var o0 = oQ || out.filter(function (o) { return o.model === (window.mcActiveUnit || o.model); })[0] || out[0];
            mcViz = window._qaViz.bars({ title: mcSrc.label + ' ' + o0.model + ' M.C 비싼 품목(MP, USD)', oneColor: true,
                items: o0._tops.map(function (x) { return { label: (x.type + ' ' + (x.item || '')).trim().slice(0, 22), value: x.mpCost || x.protoCost, text: money(x.mpCost || x.protoCost) }; }) });
        } else
        if (window._qaViz && out.length) {
            var gsv = out.map(function (o) { return { label: o.model, values: (o.revTotals || []).map(function (t) { return { name: t.rev, value: t.mp, note: t.ratio ? '재료비율 ' + t.ratio : '' }; }) }; }).filter(function (g) { return g.values.length; });
            mcViz = gsv.length ? window._qaViz.grouped({ title: mcSrc.label + ' M.C 합계(MP, USD) — 모델 × 리비전', groups: gsv, prefix: '$', foot: '막대 = 리비전마다 MP M.C 합계 · 판가가 있는 리비전은 재료비율' }) : null;
        }
        // ⚖️ [2026-12-11 실측] "TVD 와 MVD M.C 차이" — 합계 차이($50.49)만 말하고 "기본 사양 구성 차이로 보인다" 로 끝냈다. 모델이 둘이고 차이·비교를 물으면
        //    품목(TYPE ▸ ITEM)끼리 MP 금액을 맞대 차이가 큰 순으로 적는다(AI 는 이 숫자로 답한다)
        if (out.length >= 2 && /차이|비교|다른|다르|vs|대비/i.test(q)) {
            var A = out[0], B = out[1], key = function (x) { return (x.type + ' ▸ ' + (x.item || x.group || '-')).trim(); };
            var ma = {}, mb = {}; (A.items || []).forEach(function (x) { ma[key(x)] = (ma[key(x)] || 0) + (x.mpCost || 0); }); (B.items || []).forEach(function (x) { mb[key(x)] = (mb[key(x)] || 0) + (x.mpCost || 0); });
            var ks = Object.keys(ma).concat(Object.keys(mb)).filter(function (k, i, arr) { return arr.indexOf(k) === i; });
            var dif = ks.map(function (k) { return { k: k, a: ma[k] || 0, b: mb[k] || 0, d: (ma[k] || 0) - (mb[k] || 0) }; }).filter(function (x) { return Math.abs(x.d) >= 0.01; })
                .sort(function (x, y) { return Math.abs(y.d) - Math.abs(x.d); });
            L.push('', '⚖️ 품목별 차이(MP, ' + A.model + ' − ' + B.model + ', 차이가 큰 순 ' + Math.min(10, dif.length) + '/' + dif.length + '줄) — 합계 차이 ' + money((A.mpCost || 0) - (B.mpCost || 0)));
            dif.slice(0, 10).forEach(function (x, i) { L.push('   ' + (i + 1) + '. ' + x.k + ' : ' + A.model + ' ' + money(x.a) + ' / ' + B.model + ' ' + money(x.b) + ' → ' + (x.d > 0 ? '+' : '−') + money(Math.abs(x.d))); });
            if (!dif.length) L.push('   (품목별 MP 금액이 같다 — 합계 차이는 품목 이름이 서로 달라 생긴 것일 수 있다)');
            L.push('   [답할 때] 차이가 큰 품목 3~5개를 근거로 "무엇 때문에 얼마 차이" 를 말하라. 추측("기본 사양 차이로 보인다")으로 끝내지 마라.');
        }
        // 💱 [2026-12-12 실측] "환율 1450원 넘으면 STELLAR 재료비 얼마나 늘어" — 계산 없이 "약 5~10% 증가 추정" 이라 지어냈다. M.C 는 USD 라 원화 재료비 = USD × 환율 — 코드가 계산한다
        var fxM = /(?:환율|달러|원\s*\/\s*달러|usd)[^\d]{0,12}(\d[\d,]{2,5})\s*원?/i.exec(q);
        if (fxM && out.length) {
            var toR = parseFloat(fxM[1].replace(/,/g, ''));
            var curR = window._fxRate ? window._fxRate() : 0;   // 💱 [2026-12-22] 헤더 환율(js/141) 한 곳
            if (!(curR > 0)) { try { curR = parseFloat(localStorage.getItem('gantt_bom_usd_rate') || ''); } catch (e) {} }
            if (!(curR > 0)) curR = 1360;
            if (toR > 500 && toR < 3000) {
                L.push('', '💱 환율 영향(코드 계산 — M.C 는 USD, 원화 재료비 = USD × 환율. 지금 앱 환율 ' + curR.toLocaleString() + '원(헤더 환율) → ' + toR.toLocaleString() + '원, ' + (toR >= curR ? '+' : '') + (Math.round((toR - curR) / curR * 1000) / 10) + '%)');
                out.forEach(function (o) { var u = o.mpCost || 0; if (!u) return; L.push('   - ' + o.model + ' (MP ' + money(u) + '): ' + Math.round(u * curR).toLocaleString() + '원 → ' + Math.round(u * toR).toLocaleString() + '원 (대당 ' + (toR >= curR ? '+' : '') + Math.round(u * (toR - curR)).toLocaleString() + '원)'); });
                L.push('   [답할 때] 위 숫자로 답하라("5~10%" 같은 추정 금지). 원화로 사는 부품이 섞여 있으면 실제 증가는 이보다 작다고 한 줄 덧붙여라.');
            }
        }
        if (!out.length) L.push('M.C Table 에 금액이 적힌 리비전이 없다(품목 원가가 비어 있어 재료비율은 계산할 수 없다).');
        salesOnly.forEach(function (o) {
            L.push('■ 모델 ' + o.model + ' — 영업판가만 있음: ' + o.revision + '(판가 적힌 리비전 ' + o.revisions + ', USD) Proto B ' + money(o.protoBCost) + ' · Proto A ' + money(o.protoCost) + ' · MP ' + money(o.mpCost));
        });
        L.push('(M.C Table 화면과 같은 규칙: 모델마다 가장 최근 금액 리비전. 재료비율은 M.C 엑셀 출력의 "재료비율 (M.C ÷ 영업판가)" 와 같은 식. 자재코드(6자리)의 SAP 단가는 그 번호로 따로 물어라.)');
        // [2026-12-08 실측] "BOM 총 재료비" 에 AI 가 이 도구를 스스로 불러 M.C 로 답했다 — BOM 질문이면 그 값을 먼저 쓰라고 적는다
        if (/bom|비오엠/i.test(String((mcArgs && mcArgs.q) || ''))) L.unshift('⚠️ 질문이 BOM 기준이다 — "저장된 BOM 에서 부품 찾기" 결과의 💰 BOM 재료비(원)를 먼저 답하고, 아래 M.C(USD)는 참고로만 덧붙여라.');
        return { count: out.length + salesOnly.length, summary: L.join('\n'), visual: mcViz ? { html: mcViz } : null };
    };

    // 📒 [2026-12-07 실측] "주소록에서 개발3팀 사람 몇 명" 에 그룹웨어 주소록 검색(이름만 찾는다)으로 0명이라 답했다 —
    //    이 앱 주소록(tabData.addressBook)엔 부서 칸이 있다. 부서·이름·직함 일부로 거른다(그룹 메일 행 = 이름이 부서와 같은 줄은 뺀다).
    window._qaAddressBook = function (args) {
        var q = String((args && args.q) || '').replace(/\s+/g, '').toLowerCase();
        var dept = String((args && args.dept) || '').replace(/\s+/g, '').toLowerCase();
        var ab = ((window.tabData || {}).addressBook || []).filter(function (r) {
            return r && r.name && String(r.name).trim() !== String(r.dept || '').trim();
        });
        var nz = function (s) { return String(s || '').replace(/\s+/g, '').toLowerCase(); };
        var rows = ab.filter(function (r) {
            if (dept && nz(r.dept).indexOf(dept) < 0) return false;
            if (q && [r.name, r.nameEn, r.dept, r.title, r.email].map(nz).join('|').indexOf(q) < 0) return false;
            return true;
        });
        return { total: ab.length, count: rows.length,
                 people: rows.slice(0, 60).map(function (r) {
                     // 📱 [2026-12-14 실측] "텔레그램 등록 안 된 개발3팀 사람" — 텔레그램 칸을 안 실어 '주소록에 그런 항목이 없다' 고 답했다
                     return { name: r.name, dept: r.dept || '', position: r.title || r.position || '', email: r.email || '', mobile: r.mobile || '', tel: r.phone || '', telegram: r.telegramId ? '등록됨' : '미등록' };
                 }) };
    };

    // ── 도구 레지스트리 (데이터) ─────────────────────────────────────
    // 새 읽기 라우트를 만들면 **여기 한 줄만** 추가하면 AI가 쓸 수 있다.
    //   path   : BACKEND 아래 경로. 반드시 '/'로 시작. AI는 이 값을 못 고른다(id만 고름).
    //   local  : path 대신 **브라우저 안 전역 함수 이름**. 앱이 이미 들고 있는 카탈로그를
    //            돌려줄 때 쓴다(백엔드·그룹웨어를 안 거치므로 로그인도 필요 없다).
    //            AI는 이 값도 못 고른다 — id만 고르고, 함수 이름은 여기 데이터에만 있다.
    //   params : name/type/desc(+enum/min/max/default). 스키마에 없는 인자는 **버린다**.
    //   requires: 'gw'면 그룹웨어 로그인 확인을 먼저 한다(실패 시 호출 자체를 안 한다).
    //   pick   : 응답에서 AI에게 넘길 배열 키(너무 큰 응답을 그대로 싣지 않기 위해).
    window.QA_TOOLS = window.QA_TOOLS || [
        // 🔑 [2026-10-20] 로그인 상태 자체를 묻는 질문용. 이게 없어서 "그룹웨어 로그인"을
        //    물으면 일반 AI로 떨어져 "데이터에 없습니다 — IT에 문의하세요"라고 답했다.
        //
        //    ⚠️⚠️ **여기에 requires:'gw'를 달면 안 된다.** 선검사(_gwEnsureLogin)가 먼저
        //    돌아 로그아웃이면 호출 자체를 막아버리므로, 정작 "로그인 됐어?"라는 질문에
        //    영영 답할 수 없게 된다. 상태 조회는 로그인 여부와 무관하게 돌아야 한다.
        //
        //    ⚠️ 상태만 본다 — 여기서 자동 로그인을 **하지 않는다**. "로그인 됐어?"라고
        //    물었는데 말없이 로그인시켜 버리면 안 되기 때문이다. 실제 그룹웨어 조회 명령은
        //    requires:'gw' 선검사가 알아서 1회 자동 로그인한다.
        //
        //    ⚠️ /gw/status는 로그아웃일 때 {ok:false, message:'로그인이 필요합니다.'}를
        //    준다. 라우터는 ok:false를 "호출 실패"로 적지만 steps에는 그대로 실려 AI가
        //    사유를 보고 답한다 — 그래서 별도 처리가 필요 없다.
        {
            id: 'gw_status', mode: 'read',
            title: '그룹웨어 로그인 상태',
            desc: '그룹웨어에 로그인되어 있는지와 내 계정(로그인ID·이메일·회사)을 확인한다. '
                + '로그인되어 있지 않으면 ok=false와 사유를 돌려준다 — 그건 조회 실패가 아니라 '
                + '"로그인되어 있지 않다"는 답이므로 그대로 그렇게 답하라. '
                + '이런 질문에 쓴다: "그룹웨어 로그인 됐어?", "그룹웨어 연결 상태", '
                + '"그룹웨어 세션 살아 있어?", "그룹웨어 끊겼어?", "그룹웨어 로그인 풀렸나", '
                + '"그룹웨어 지금 어느 계정으로 접속돼 있어?", "다우오피스 접속 확인해줘", '
                + '"그룹웨어 로그인 상태 알려줘".',
            path: '/gw/status',
            params: []
        },
        {
            // 📦 [2026-10-30] 입고처리할 구매오더를 **수령인**으로 찾는다 — 읽기 전용(전기 없음).
            //    발주와 입고를 따로 할 때 오더번호를 기억 못 하는 게 보통이라 필요하다.
            id: 'sap_goods_receipt_targets', mode: 'read',
            title: '수령인별 입고대상 구매오더 조회(ZMM062)',
            desc: '수령인(받는 사람 이름)으로 ZMM062를 조회해 "아직 입고처리가 안 된 구매오더" 목록을 '
                + '돌려준다. 오더번호를 모를 때 쓴다. recipient를 비우면 현재 접속자 이름으로 조회한다. '
                + 'mode는 미완료(기본)/완료/전체/취소. 결과는 오더번호 내림차순(최근 순)이다. '
                + '⚠️ 이 도구는 **조회만** 한다 — 입고처리(전기)는 사람이 오더를 고른 뒤에만 실행된다. '
                + '⚠️ 미완료 목록에는 수년 전 오더까지 섞여 나오므로(실측: 한 사람의 미완료 10건이 '
                + '2021~2024년 오더였다) 임의로 하나를 골라 "이게 그 오더다"라고 단정하지 마라. '
                + '이런 질문에 쓴다: "내 입고 대상 보여줘", "입고처리할 구매오더 찾아줘", '
                + '"수령인으로 조회해줘", "내가 받을 자재 뭐 있어?".',
            path: '/po-goods-receipt-by-recipient',
            pick: 'orders',   // 행 클릭 칩 표(QA_ROW_CHIPS)가 쓸 원본 행이 이 키에 있다
            params: [
                { name: 'recipient', type: 'string', required: false },
                { name: 'mode', type: 'string', required: false, enum: ['미완료', '완료', '전체', '취소'], def: '미완료' }
            ]
        },
        // ── 🧑‍💼 인사관리(kInsa) ─ 읽기 전용 ───────────────────────────────
        //  화면 주소는 코드에 박지 않는다 — `insa_menu_catalog.json`(관찰로 학습한 데이터)에서
        //  가져온다. 새 화면이 생기면 "인사관리 화면 학습해줘" 한 번이면 목록이 늘어난다.
        {
            id: 'insa_workplan_form', mode: 'read', requires: 'insa',
            title: '근무계획 수정 신청서 현재 내용',
            // ⚠️ [2026-10-21 실사용] "행 하나 추가해줘"에 AI가 되묻기만 하고, 다음엔 date 없이
            //    쓰기를 호출해 "필수 인자 누락"으로 끝났다. **지금 행을 볼 눈이 없었기 때문**이다.
            //    insa_fill_workplan 의 days 는 "최종 상태" 목록이라, 더하려면 먼저 읽어야 한다.
            desc: '지금 열려 있는 근무계획 수정 신청서에 **어떤 행이 들어 있는지** 읽는다'
                + '(날짜·변경 후 출퇴근·식사유형·비고·제목·사유). '
                + '"행 하나 추가해줘", "하루 더 넣어줘"처럼 **기존 내용에 더하는 요청이면 반드시 먼저 이걸 호출해** '
                + '지금 행을 확인하고, insa_fill_workplan 의 days 에 **기존 행 + 새 행을 전부** 담아라. '
                + 'days 는 최종 상태라서 새 행만 보내면 기존 행이 지워진다.',
            path: '/insa/workplan-form',
            params: []
        },
        {
            id: 'insa_overtime_form', mode: 'read', requires: 'insa',
            title: '연장근무 신청서 현재 내용',
            // insa_workplan_form 과 같은 이유(2026-10-27) — insa_fill_overtime 의 days 도
            // "최종 상태" 목록이라, 행을 더하려면 먼저 지금 행을 봐야 한다.
            desc: '지금 열려 있는 연장근무 신청서에 **어떤 행이 들어 있는지** 읽는다'
                + '(날짜·변경 후 출퇴근·식사유형·비고). '
                + '"행 하나 추가해줘"처럼 **기존 내용에 더하는 요청이면 반드시 먼저 이걸 호출해** '
                + '지금 행을 확인하고, insa_fill_overtime 의 days 에 **기존 행 + 새 행을 전부** 담아라.',
            path: '/insa/overtime-form',
            params: []
        },
        {
            id: 'insa_annual_plan_status', mode: 'read', requires: 'insa',
            title: '연차휴가사용계획서 작성 대상 여부',
            // ⚠️ 읽기 전용이다 — 열거나 채우지 않는다(법정 연차 문서라 쓰기 자체가 없음, docs/insa-hr.md).
            desc: '이번 기(반기) 연차휴가사용계획서를 **써야 하는지/이미 썼는지**만 확인한다. '
                + '작성이 필요하면 인사관리 화면에서 직접 하라고 안내한다(이 도구·앱은 대신 작성하지 않는다). '
                + '"연차 계획서 써야 돼?", "연차 사용계획 제출했나?" 같은 질문에 쓴다.',
            path: '/insa/annual-plan-status', params: []
        },
        {
            id: 'insa_menus', mode: 'read', requires: 'insa',
            title: '인사관리 화면 목록',
            desc: '사내 인사관리(kInsa)에서 볼 수 있는 화면 목록을 돌려준다. '
                + '어떤 화면이 있는지 먼저 확인한 뒤 insa_screen 으로 내용을 읽는 식으로 쓴다. '
                + '이런 질문에 쓴다: "인사관리에서 뭘 볼 수 있어?", "인사 메뉴 목록", '
                + '"인사관리 화면 뭐뭐 있어?".',
            path: '/insa/menus', pick: 'menus',
            params: []
        },
        {
            id: 'insa_screen', mode: 'read', requires: 'insa',
            title: '인사관리 화면 읽기',
            // ⚠️ [2026-10-21 실사용] "연장근무 신청내역 보여줘"에 **4번** 호출하고서야 맞췄다.
            //    ① 연차 안내를 너무 강조해 둬서 엉뚱하게 '근무 계획'부터 열었고
            //    ② code 에 **순번('9')을 지어냈다**. 질문 → 화면 대응표를 주고,
            //    code 는 "목록의 이름을 그대로"라고 못박는다. desc 가 AI의 유일한 판단 근거다.
            desc: '인사관리 화면 하나를 열어 내용을 글자로 읽어 온다. '
                + '[어떤 질문에 어느 화면인지] '
                + '연차 잔여·발생·사용일수, 이번달 근무시간/소정/연장 집계 → "근무 계획". '
                + '연장근무 신청한 내역·결재상태 → "연장근무 신청내역". '
                + '연차 신청서 목록 → "연차휴가사용계획서목록"(여기엔 잔여일수가 없다). '
                + '의료비 신청 → "의료비", 학자금 신청 → "학자금", '
                + '근무계획 수정 이력 → "근무계획 수정내역", 결재선 → "설정". '
                + '한 화면만 열면 되는 질문에 여러 화면을 열지 말 것. '
                + '어떤 화면이 있는지 모르겠으면 insa_menus 로 먼저 목록을 보라.',
            path: '/insa/screen', pick: 'text',
            params: [
                { name: 'code', type: 'text', max: 40,
                  desc: 'insa_menus 가 돌려준 **label 을 그대로** 넣는다(예: "근무 계획", "연장근무 신청내역"). '
                      + '⚠️ 순번이나 숫자를 지어내지 말 것 — 코드는 "11", "OW", "AP" 같은 고정 문자열이고 '
                      + '목록의 몇 번째인지와 무관하다. 확실하지 않으면 이름을 쓰는 쪽이 안전하다.' }
            ]
        },
        // ── 🪐 JIRA(Kortek Issue Tracker) ─ 읽기 전용 ───────────────────────
        //  댓글/상태전환/필드수정은 js/70(JIRA 탭)에서 사람이 직접 한다 — 이 루프는
        //  mode:'read'만 돌 수 있으므로(docs/qa-tool-router.md) 쓰기는 애초에 못 탄다.
        {
            id: 'jira_issue', mode: 'read', requires: 'jira',
            title: 'JIRA 이슈 조회',
            desc: 'JIRA(사내 이슈트래커) 이슈 하나를 키(예: GABKJ-1)로 조회한다 — 요약·상태·담당자·'
                + '우선순위·설명·댓글까지 들어 있다. "GABKJ-1 상태 알려줘", "이 이슈 내용 보여줘", '
                + '"GABKJ-5 담당자 누구야" 같은 질문에 쓴다. '
                + '⚠️ 조회만 한다 — 댓글 작성·상태 전환·필드 수정은 이 도구로 할 수 없다(JIRA 탭에서 사람이 직접).',
            path: '/jira/issue',
            params: [
                { name: 'key', type: 'text', max: 20, desc: '이슈 키, 예: GABKJ-1' }
            ]
        },
        {
            id: 'jira_search', mode: 'read', requires: 'jira',
            title: 'JIRA 이슈 검색(JQL)',
            desc: 'JQL로 JIRA 이슈를 검색한다. 예: "project = GABKJ ORDER BY updated DESC", '
                + '\'text ~ "OBSIDIAN" ORDER BY updated DESC\'. '
                + '"GABKJ 프로젝트 최근 이슈 뭐 있어", "OBSIDIAN 관련 JIRA 이슈 찾아줘" 같은 질문에 쓴다. '
                + '⚠️ project 조건은 **이름이 아니라 코드(key)만** 써라 — 프로젝트 이름엔 특수문자·따옴표가 '
                + '섞여 있어(예: \'LNW>SHUFFLER 3.0"\') `project = "그 이름"`이 거의 항상 400으로 실패한다 '
                + '(실측). 이름만 안다면 먼저 jira_projects 로 코드를 찾아라. '
                + '⚠️ 이 JIRA(5.2)에는 **Done 상태가 없다** — 미완료는 `resolution is EMPTY`, 완료는 `resolution is not EMPTY` 로 써라. '
                + '🚧 [2026-12-08 실측] "막힌 거" 를 물으면 열린 이슈 전부를 나열하지 마라 — 이 JIRA 엔 Blocked 상태가 없다. '
                + '`priority in (1, 2)` 로 거르고(이 JIRA 는 우선순위 이름이 아니라 **번호**다 — 1=Blocker·2=Critical, 이름으로 쓰면 400), 결과 앞에 "막힘 = 우선순위 1·2(Blocker·Critical) 기준" 이라고 기준을 말하라. '
                + '0건이면 "막힌 이슈 없음" 과 열린 이슈 수만. '
                + 'Milestone 은 이슈 유형(issuetype)이 아니라 사용자 정의 필드다. '
                + '⚠️ 조회만 한다 — 결과를 바꾸려면 사람이 JIRA 탭에서 직접 한다.',
            path: '/jira/search', pick: 'issues',
            params: [
                { name: 'jql', type: 'text', max: 200, req: true, desc: 'JQL 질의문', rewrite: 'QA_JQL_REWRITES' },
                { name: 'maxResults', type: 'int', min: 1, max: 50, def: 20 }
            ]
        },
        {
            id: 'jira_projects', mode: 'read', requires: 'jira',
            title: 'JIRA 프로젝트 목록/검색',
            desc: 'JIRA 프로젝트를 코드나 이름 일부로 찾는다(예: "SHUFFLER" → GABKJ). '
                + '"SHUFFLER 프로젝트 코드가 뭐야", "GABKJ가 무슨 프로젝트야" 같은 질문, 또는 '
                + 'jira_search 에 project 조건을 쓰기 전 코드를 모를 때 먼저 부른다. '
                + 'q를 비우면 전체(604건 실측)를 돌려주니, 찾는 질문이면 q를 채워서 불러라.',
            path: '/jira/projects', pick: 'projects',
            params: [
                { name: 'q', type: 'text', max: 60, required: false, desc: '코드/이름 부분일치 검색어(대소문자 무시)' }
            ]
        },
        // 🪐 [2026-11-17 사용자 요청] "JIRA 연동 현황"·"이 프로젝트 JIRA 뭐 있어" 같은 질문이
        //    jira_issue/jira_search 가 요구하는 **키·JQL** 을 모른다는 이유로 일반 AI("데이터에
        //    JIRA 관련 내용 없음")로 떨어지는 사고를 막는다 — 지금 열린 프로젝트의 **결정론
        //    연결**(js/70 `_jiraProjectKeysOf`, Summary 탭 "JIRA 코드" 칸과 같은 저장소)을
        //    코드가 먼저 풀어 주므로 AI는 프로젝트 키를 몰라도 된다.
        {
            id: 'jira_project_issues', mode: 'read', requires: 'jira',
            title: '지금 프로젝트에 연결된 JIRA 이슈',
            desc: '지금 열려 있는 간트 프로젝트에 **연결된 JIRA 프로젝트 코드**(JIRA 탭에서 등록한 '
                + '프로젝트 코드, Summary 탭 "JIRA 코드" 칸과 같은 값)로 최근 이슈를 조회한다. '
                + 'jira_projects/jira_search로 키를 먼저 찾을 필요가 없다. '
                + '"이 프로젝트 JIRA 이슈 뭐 있어", "지금 프로젝트 JIRA 지연된 거 있어?", '
                + '"이 프로젝트 JIRA 최근 변경사항", "우리 프로젝트 JIRA 연동 현황", '
                + '"이 프로젝트 JIRA 구성 요소/해결책/Milestone 뭐 있어" 같은 질문에 쓴다. '
                + '⚠️ 연결이 안 돼 있으면(JIRA 탭에서 프로젝트 코드를 아직 등록 안 함) '
                + 'projectKeys가 빈 배열로 온다 — 그때는 "이 프로젝트는 JIRA에 연결돼 있지 않다"고 '
                + '사실대로 답하라(지어내지 마라).',
            local: '_jiraLocalProjectIssues', pick: 'issues',
            params: [
                { name: 'maxResults', type: 'number', required: false, min: 1, max: 50, def: 30 },
                { name: 'q', type: 'text', required: false, max: 80, desc: '질문 그대로 — 다른 프로젝트 이름(SHUFFLER·OBSIDIAN…)이 있으면 그 프로젝트의 JIRA 를 본다' }
            ]
        },
        {
            id: 'gw_mail', mode: 'read', requires: 'gw',
            title: '그룹웨어 메일 목록',
            desc: '사내 그룹웨어 웹메일함을 기간/폴더/안읽음으로 조회한다. 메일을 열지 않으므로 읽음 처리되지 않고, 각 항목에 본문 발췌(preview)가 들어 있다.',
            path: '/gw/mail/recent', pick: 'mails',
            params: [
                { name: 'from', type: 'date', desc: '시작일 YYYY-MM-DD (기본: 어제)' },
                { name: 'to', type: 'date', desc: '종료일 YYYY-MM-DD (생략하면 오늘까지)' },
                { name: 'folder', type: 'enum', enum: ['Inbox', 'Sent', 'Drafts', 'Trash'], def: 'Inbox', desc: '메일함' },
                { name: 'unread', type: 'bool', desc: '1이면 안읽은 메일만' },
                { name: 'keyword', type: 'text', max: 40, desc: '제목·본문 검색어' },
                { name: 'limit', type: 'int', min: 1, max: 80, def: 40, desc: '최대 건수' }
            ]
        },
        {
            id: 'gw_board', mode: 'read', requires: 'gw',
            title: '그룹웨어 게시판 게시물',
            desc: '사내 게시판(공지사항·인사발령·IT공지·식단표 등) 게시물을 기간으로 조회한다. 항목에 본문 발췌가 들어 있다.',
            path: '/gw/board/recent', pick: 'posts',
            params: [
                { name: 'from', type: 'date', desc: '시작일 YYYY-MM-DD' },
                { name: 'to', type: 'date', desc: '종료일 YYYY-MM-DD' },
                { name: 'boardId', type: 'int', min: 1, max: 99999, desc: '특정 게시판만 (gw_board_list로 id 확인)' },
                { name: 'limit', type: 'int', min: 1, max: 80, def: 40, desc: '최대 건수' }
            ]
        },
        {
            id: 'gw_board_list', mode: 'read', requires: 'gw',
            title: '그룹웨어 게시판 목록',
            desc: '볼 수 있는 게시판 이름과 id 목록. 특정 게시판만 보려면 먼저 이걸로 id를 찾는다.',
            path: '/gw/boards', pick: 'boards', params: []
        },
        {
            id: 'qa_board_read', mode: 'read', requires: 'gw',
            title: '공지·게시물 내용 읽기(제목으로 찾아 본문)',
            desc: '최근 60일 사내 게시판에서 제목이 맞는 글을 찾아 **본문**을 읽는다 — "휴무계획 공지 내용", "법정교육 언제까지", "항공권 공지 뭐라고 돼 있어". 목록만 필요하면 gw_board.',
            local: '_qaBoardRead', pick: null,
            params: [{ name: 'q', type: 'text', max: 80, desc: '질문 그대로(글 제목 낱말 포함)' }]
        },
        {
            id: 'gw_board_post', mode: 'read', requires: 'gw',
            title: '그룹웨어 게시물 본문',
            desc: '게시물 1건의 본문 전체. 발췌만으로 부족할 때만 쓴다. 본문이 이미지뿐이면 bodyNote에 그 사유가 온다.',
            path: '/gw/board/post',
            params: [
                { name: 'boardId', type: 'int', min: 1, max: 99999, req: true, from: 'gw_board', desc: '게시판 id (gw_board 결과의 boardId)' },
                { name: 'postId', type: 'int', min: 1, max: 9999999, req: true, from: 'gw_board', desc: '게시물 id (gw_board 결과의 id)' }
            ]
        },
        {
            id: 'gw_works_apps', mode: 'read', requires: 'gw',
            title: 'Works 앱(미니 폼) 목록',
            desc: 'IT 렌트·리조트 예약·법인카드 한도증액 등 사내 Works 미니앱 목록과 id. '
                + '특정 앱의 신청 내역을 보려면 먼저 이걸로 appletId를 찾는다.',
            path: '/gw/works/apps', pick: 'apps', params: []
        },
        {
            id: 'gw_works_list', mode: 'read', requires: 'gw',
            title: 'Works 앱 신청 내역',
            desc: 'Works 미니앱 하나의 최근 신청/등록 목록. 앱마다 칸 구성이 달라 응답의 각 항목은 '
                + '그 앱의 실제 칸 이름(한글)을 키로 쓴다 — 고정된 스키마가 아니다. '
                + 'appletId를 모르면 gw_works_apps로 먼저 찾는다.',
            path: '/gw/works/list', pick: 'docs',
            params: [
                { name: 'appletId', type: 'int', min: 1, max: 99999, req: true, desc: 'Works 앱 id (gw_works_apps로 확인)' },
                { name: 'limit', type: 'int', min: 1, max: 60, def: 20, desc: '최대 건수' },
                { name: 'keyword', type: 'text', max: 100, desc: '검색어(제목 등)' }
            ]
        },
        {
            id: 'gw_report_folders', mode: 'read', requires: 'gw',
            title: '그룹웨어 보고 시리즈 목록',
            desc: '부서별 정기/비정기 보고(주간업무보고 등) 시리즈 이름과 folderId 목록. '
                + '특정 보고만 보려면 먼저 이걸로 folderId를 찾는다.',
            path: '/gw/report/folders', pick: 'folders', params: []
        },
        {
            id: 'gw_report_list', mode: 'read', requires: 'gw',
            title: '그룹웨어 보고 목록',
            desc: '최근 제출된 보고(주간업무보고 등) 목록. folderId를 주면 그 시리즈만. '
                + 'folderId를 모르면 gw_report_folders로 먼저 찾는다. '
                + '⚠️ "일일보고·일일 업무보고" 는 그룹웨어가 아니라 이 앱 기능이다 — qa_daily_mine 을 써라.',
            path: '/gw/report/list', pick: 'reports',
            params: [
                { name: 'folderId', type: 'int', min: 1, max: 99999, desc: '보고 시리즈 id (gw_report_folders로 확인)' },
                { name: 'limit', type: 'int', min: 1, max: 60, def: 20, desc: '최대 건수' }
            ]
        },
        {
            id: 'gw_report_detail', mode: 'read', requires: 'gw',
            title: '그룹웨어 보고 본문',
            desc: '보고 1건의 본문 전체. 발췌만으로 부족할 때만 쓴다. id는 gw_report_list로 찾는다.',
            path: '/gw/report/detail',
            params: [
                { name: 'id', type: 'int', min: 1, max: 9999999, req: true, desc: '보고 id' }
            ]
        },
        {
            id: 'gw_todo_boards', mode: 'read', requires: 'gw',
            title: 'ToDO+ 칸반 보드 목록',
            desc: '내가 속한 ToDO+(칸반) 보드 이름과 id. 카드를 보려면 먼저 이걸로 boardId를 찾는다.',
            path: '/gw/todo/boards', pick: 'boards', params: []
        },
        {
            id: 'gw_todo_items', mode: 'read', requires: 'gw',
            title: 'ToDO+ 카드 목록',
            // ⚠️ [2026-12-07] "이번 주 업무 정리해줘"에 AI 가 이 도구를 집고 boardId 를 **지어내** 404 로 끝났다(7075·1, 실측 2건).
            //    '업무'는 대개 이 앱의 간트 업무다 — desc 에 선을 긋고, boardId 는 `from` 으로 묶어 조회 결과에 있던 값만 받는다.
            desc: '그룹웨어 ToDO+(칸반) 보드 1개의 카드 목록, 최신 수정순. 사용자가 ToDO+·칸반·할일 보드를 말할 때만 쓴다 — "업무 정리/요약"처럼 그냥 "업무"라고 하면 이 앱의 간트 업무이니 이 도구가 아니다. boardId 는 반드시 gw_todo_boards 결과에 있던 값(지어내면 실행 안 됨).',
            path: '/gw/todo/items', pick: 'items',
            params: [
                { name: 'boardId', type: 'int', min: 1, max: 99999, req: true, from: 'gw_todo_boards', desc: '보드 id (gw_todo_boards로 확인)' },
                { name: 'limit', type: 'int', min: 1, max: 80, def: 30, desc: '최대 건수' },
                { name: 'keyword', type: 'text', max: 100, desc: '검색어(카드 제목·칸 이름)' }
            ]
        },
        {
            id: 'gw_calendar', mode: 'read', requires: 'gw',
            title: '그룹웨어 일정',
            desc: '사내 캘린더 일정을 기간으로 조회한다.',
            path: '/gw/events', pick: 'events',
            params: [
                { name: 'from', type: 'date', desc: '시작일 YYYY-MM-DD' },
                { name: 'to', type: 'date', desc: '종료일 YYYY-MM-DD' }
            ]
        },
        {
            id: 'gw_approval_box', mode: 'read', requires: 'gw',
            title: '전자결재 문서함',
            desc: '내 전자결재 문서함을 본다. 기안함/임시저장함/결재함/참조열람함과 **대기함**(지금 내가 처리할 차례). '
                + '"결재 대기·결재할 것·내 차례" 는 box=todo 로 본다(결재함 approve 는 이미 결재한 것이 섞여 있다). '
                + '"반려된 문서·반려 당한 것" 은 **내 기안이 반려된 것**이라 box=draft 를 본다(approve 만 보고 "반려 없음" 이라 하지 마라 — 2026-12-14 실측). '
                + 'limit 20 이면 최근 20건뿐이니 "없다" 고 할 땐 몇 건을 봤는지 함께 말하라.',
            path: '/gw/approval/doclist', pick: 'docs',
            params: [
                { name: 'box', type: 'enum', enum: ['draft', 'tempsave', 'approve', 'viewer', 'todo', 'todoreception', 'todoviewer', 'upcoming', 'all'], def: 'draft',
                  desc: 'draft=내가 기안한 것 / tempsave=임시저장 / approve=내가 결재한·할 것 / viewer=참조·열람 / '
                      + 'todo=결재 대기(내 차례) / todoreception=수신 대기 / todoviewer=참조·열람 대기 / upcoming=결재 예정(앞 결재자 진행 중) / all=문서함 전부. '
                      + '⚠️ draft 는 **내가 올린 문서만** 보인다 — 문서번호(RD3-2610-050 같은)로 찾을 때는 남이 올린 문서일 수 있으니 반드시 all 을 써라.' },
                { name: 'searchtype', type: 'enum',
                  enum: ['title', 'drafterName', 'drafterDeptName', 'formName', 'docNum', 'activityUserName'],
                  desc: '검색 대상 필드. ⚠️ 엉뚱한 필드로 찾으면 조용히 0건이 온다 — 사내 승인원 문서는 제목이 영문(Customer Approval Sheet...)이라 "승인원"은 title이 아니라 formName으로 찾아야 걸린다. 0건이면 다른 필드로 한 번 더 시도해라.' },
                { name: 'keyword', type: 'text', max: 40, desc: '검색어 (searchtype과 함께 써야 한다)' },
                { name: 'duration', type: 'enum', enum: ['all', '1', '6', '12'], def: 'all', desc: '기간(개월)' },
                { name: 'limit', type: 'int', min: 1, max: 50, def: 20, desc: '최대 건수' }
            ]
        },
        {
            id: 'gw_docs', mode: 'read', requires: 'gw',
            title: '문서관리 문서',
            desc: '사내 문서관리(DMS) 문서 목록. 승인/등록 대기 중인 것과 내가 최근 열람한 것.',
            path: '/gw/docs', pick: 'docs',
            params: [
                { name: 'kind', type: 'enum', enum: ['latestread', 'approvewaiting', 'registwaiting', 'favorite'],
                  def: 'latestread', desc: 'latestread=최근 열람 / approvewaiting=승인 대기 / registwaiting=등록 대기 / favorite=즐겨찾기' },
                { name: 'limit', type: 'int', min: 1, max: 50, def: 20, desc: '최대 건수' }
            ]
        },
        {
            id: 'gw_asset_list', mode: 'read', requires: 'gw',
            title: '예약 자원 목록',
            desc: '예약할 수 있는 자원(회의실·차량 등)의 이름과 id. 특정 자원만 보려면 먼저 이걸로 id를 찾는다.',
            path: '/gw/assets', pick: 'assets', params: []
        },
        {
            id: 'gw_asset_items', mode: 'read', requires: 'gw',
            title: '예약 자원의 세부 항목',
            desc: '자원 안의 개별 항목(회의실 각 방, 차량 각 대)과 그 itemId. 예약을 만들려면 itemId가 필요하다.',
            path: '/gw/asset/items', pick: 'items',
            params: [
                { name: 'assetId', type: 'int', min: 1, max: 99999, req: true, desc: '자원 id (gw_asset_list로 확인)' }
            ]
        },
        {
            id: 'gw_free_rooms', mode: 'read', requires: 'gw',
            title: '빈 회의실(날짜·시간)',
            desc: '그 날짜·시간(오전/오후/N시~M시)에 예약이 하나도 안 걸린 회의실과, 예약이 걸린 곳을 계산해 돌려준다. "빈 회의실", "회의실 비어 있어?" 질문.',
            local: '_qaFreeRooms', pick: null,
            params: [ { name: 'q', type: 'text', max: 120, desc: '질문 그대로(날짜·시간 포함)' } ]
        },
        {
            id: 'gw_asset_reservations', mode: 'read', requires: 'gw',
            title: '예약 현황',
            desc: '회의실·차량 예약 현황(시간·사용자). 비어 있는 시간을 찾을 때도 이걸 본다. '
                + '기간("이번 주", "다음 주")은 날짜를 하나씩 부르지 말고 from/to 로 **한 번에** 불러라(최대 14일).',
            local: '_qaAssetReservationsRange', pick: 'reservations',
            params: [
                { name: 'date', type: 'date', desc: '하루만 볼 때 날짜 YYYY-MM-DD (기본: 오늘)' },
                { name: 'from', type: 'date', desc: '기간 시작 YYYY-MM-DD' },
                { name: 'to', type: 'date', desc: '기간 끝 YYYY-MM-DD' },
                { name: 'assetId', type: 'int', min: 1, max: 99999, desc: '특정 자원만 (gw_asset_list로 id 확인)' }
            ]
        },
        {
            id: 'gw_community_feed', mode: 'read', requires: 'gw',
            title: '커뮤니티 최신 글',
            desc: '내가 가입한 사내 커뮤니티의 최신 게시물 피드.',
            path: '/gw/community/feed', pick: 'posts',
            params: [{ name: 'limit', type: 'int', min: 1, max: 50, def: 20, desc: '최대 건수' }]
        },
        {
            id: 'gw_community_list', mode: 'read', requires: 'gw',
            title: '커뮤니티 목록',
            desc: '사내 커뮤니티 목록(이름·멤버수·글수·가입 여부).',
            path: '/gw/communities', pick: 'communities',
            params: [{ name: 'limit', type: 'int', min: 1, max: 50, def: 30, desc: '최대 건수' }]
        },
        {
            id: 'gw_surveys', mode: 'read', requires: 'gw',
            title: '설문',
            desc: '사내 설문 목록. 내가 응답해야 하는 것(todo)과 최근 설문(latest).',
            path: '/gw/surveys', pick: 'surveys',
            params: [
                { name: 'kind', type: 'enum', enum: ['todo', 'latest'], def: 'latest', desc: 'todo=응답 대기 / latest=최근' },
                { name: 'limit', type: 'int', min: 1, max: 50, def: 20, desc: '최대 건수' }
            ]
        },
        {
            id: 'gw_webfolder', mode: 'read', requires: 'gw',
            title: '자료실 폴더/파일',
            desc: '사내 자료실의 폴더와 파일 목록. 하위로 들어갈 때는 path에 그 폴더 경로를 넣는다.',
            path: '/gw/webfolder', pick: 'items',
            params: [
                { name: 'path', type: 'text', max: 120, def: '/', desc: '폴더 경로 (기본 루트 /)' },
                { name: 'scope', type: 'enum', enum: ['public', 'user'], def: 'public', desc: 'public=공용 / user=개인' },
                { name: 'limit', type: 'int', min: 1, max: 50, def: 30, desc: '최대 건수' }
            ]
        },
        {
            id: 'gw_approval_read', mode: 'read', requires: 'gw',
            title: '전자결재 문서 내용',
            desc: '전자결재 문서 하나를 **문서번호로 열어 내용 전부**를 읽는다 — 제목·입력칸 값·체크된 항목·결재선·첨부 목록. '
                + '"RD3-2610-050 내용 보여줘", "그 기안 뭐라고 썼어?" 같은 질문에 쓴다. '
                + '같은 기안을 새로 만들어 달라는 요청이면 이걸로 먼저 읽어서 내용을 보여주고, 복사 실행은 사람 확인을 거친다. '
                + '⚠️ (2026-10-27 실사용 제보) 이전 검색 결과 행에 `docNum` 없이 `id:12345`만 보였다면 '
                + '그 문서는 **문서번호가 아직 없는 문서**(임시저장 등)다 — 그 숫자를 docNum에 넣으면 '
                + '"어느 문서함에서도 찾지 못했습니다"로 반드시 실패한다. 그 숫자는 **docId**에 넣어라.',
            local: '_qaApprDocSafe', pick: null,   // [2026-12-28] /gw/approval/read 는 사람이 보던 그룹웨어 탭을 그 문서로 옮긴다 → 화면을 안 옮기는 body-html 로 읽는다
            params: [
                { name: 'docNum', type: 'text', max: 30, desc: '문서번호 (예: RD3-2610-050). 검색 결과에 docNum이 비어 있으면 여기 쓰지 말 것' },
                { name: 'docId', type: 'text', max: 20, desc: '문서 id — docNum이 없을 때 쓴다(검색 결과의 id:숫자 값을 그대로)' }
            ]
        },
        {
            id: 'gw_approval_search', mode: 'read', requires: 'gw',
            title: '전자결재 문서 검색',
            desc: '전자결재 문서를 키워드로 통합검색한다(제목·양식명·기안자 등). '
                + '⚠️ 기본이 **승인원 양식만** 보는 것이라, 승인원이 아닌 문서는 0건으로 나온다 — '
                + '일반 문서를 찾을 땐 onlyApprovalForm=0 을 꼭 같이 줘라. '
                + '그래도 0건이면 gw_approval_box 를 box=all·searchtype=docNum 으로 한 번 더 시도해라.',
            path: '/gw/approval/search', pick: 'items',
            params: [
                { name: 'keyword', type: 'text', max: 40, req: true, desc: '검색어' },
                { name: 'onlyApprovalForm', type: 'enum', enum: ['0', '1'], def: '0',
                  desc: '1이면 제목에 승인원 표시가 있는 문서만 남긴다(승인원 Revision History 판단용). 일반 검색은 0.' }
            ]
        },
        // ── 📇🔔💬 [2026-10-22 신규] 주소록 · 알림 · 쪽지 (전부 읽기) ─────────
        //  조사 기록은 docs/groupware.md 11절. 경로·파라미터는 **번들과 실측으로 확정**했다.
        {
            id: 'gw_contacts', mode: 'read', requires: 'gw',
            title: '사내 주소록 검색',
            desc: '사내 주소록에서 사람을 찾는다 — 이름·직위·부서·회사·이메일·휴대폰·내선번호. '
                + '"박성준 연락처 알려줘", "개발3팀 사람들 이메일", "홍길동 내선번호 뭐야?", '
                + '"그 사람 메일주소 찾아줘" 같은 질문에 쓴다. '
                + 'keyword 는 이름뿐 아니라 부서·회사·이메일에도 걸린다. 비우면 전체(가나다순)다. '
                + '총 건수(total)가 limit 보다 크면 더 있다는 뜻이니, 사람을 특정해야 하면 keyword 를 좁혀서 다시 불러라. '
                + '⚠️ 앱 안에도 자체 Address Book(주소록 탭)이 따로 있다 — 이 도구는 **그룹웨어** 쪽이다.',
            path: '/gw/contacts', pick: 'contacts',
            params: [
                { name: 'keyword', type: 'text', max: 30, def: '',
                  desc: '검색어(이름·부서·회사·이메일). 비우면 전체' },
                { name: 'limit', type: 'int', min: 1, max: 100, def: 20, desc: '최대 건수' },
                { name: 'page', type: 'int', min: 0, max: 50, def: 0, desc: '페이지(0부터)' }
            ]
        },
        {
            id: 'gw_notifications', mode: 'read', requires: 'gw',
            title: '그룹웨어 알림',
            desc: '그룹웨어 알림 목록 — 결재 도착/반려/회수, 게시글 등록, 참조자 등록 같은 소식이다. '
                + '"알림 뭐 왔어?", "놓친 거 있어?", "결재 올 거 있나?", "안 읽은 알림 보여줘", '
                + '"그룹웨어에 새 소식 있어?" 같은 질문에 쓴다. '
                + 'category 로 모듈을 좁힌다: all(전체) · unread(안읽음) · approval(전자결재) · bbs(게시판) · '
                + 'mail · calendar · asset(예약) · docs · survey · community · report · task · todo · works 등. '
                + '실측상 대부분이 approval 이고 mail·calendar 는 0건일 수 있다 — 0건은 "그 모듈 알림이 없다"는 뜻이다. '
                + '⚠️ 목록만 읽는다 — 읽음 처리는 하지 않으니 안심하고 불러도 된다.',
            path: '/gw/notifications', pick: 'notifications',
            params: [
                { name: 'category', type: 'enum',
                  enum: ['all', 'unread', 'approval', 'asset', 'bbs', 'calendar', 'channel',
                         'community', 'docs', 'ehr', 'mail', 'manager', 'openapi', 'report',
                         'survey', 'task', 'todo', 'webfolder', 'works'],
                  def: 'all', desc: '알림 분류' },
                { name: 'limit', type: 'int', min: 1, max: 60, def: 15, desc: '최대 건수' }
            ]
        },
        {
            id: 'gw_notes', mode: 'read', requires: 'gw',
            title: '쪽지 목록',
            desc: '그룹웨어 **쪽지**(메신저 쪽지함) 목록 — 보낸사람·받는사람·제목·본문 미리보기·날짜·읽음여부. '
                + '"쪽지 뭐 왔어?", "쪽지함 보여줘", "안 읽은 쪽지 있어?" 같은 질문에 쓴다. '
                + '⚠️ 메일(gw_mail)과 다른 것이다 — 쪽지는 사내 짧은 알림용이고 보통 건수가 아주 적다. '
                + '서버가 검색어 필터를 지원하지 않아 **최근 목록만** 받아온다 — 특정 쪽지를 찾아야 하면 '
                + '받아온 목록 안에서 골라라. 읽기 전용이다(보내기·삭제 경로는 만들지 않았다).',
            path: '/gw/notes', pick: 'notes',
            params: [
                { name: 'limit', type: 'int', min: 1, max: 50, def: 10, desc: '최대 건수' }
            ]
        },
        // 📋 [2026-10-22] 기안 **양식(문서 종류)** 카탈로그 — 로컬 데이터라 그룹웨어를 안 거친다.
        //    왜 필요한가: 기안 요청은 양식마다 칸이 완전히 다른데, AI 에게 그 목록이 없어서
        //    "어떤 기안 올릴 수 있어?"에 답을 못 하고 양식을 **지어냈다**. 최근 문서를 실제로
        //    읽어 확인한 칸 이름이 js/52 카탈로그에 있으니 그걸 그대로 보여준다.
        {
            id: 'gw_approval_forms', mode: 'read',
            title: '전자결재 기안 양식(문서 종류) 목록',
            desc: '앱이 **칸 단위로 채울 수 있는** 전자결재 기안 양식 목록과, 양식마다 어떤 칸이 있고 '
                + '무엇을 같이 줘야 채워지는지를 돌려준다. '
                + '"어떤 기안 작성할 수 있어?", "기안 양식 뭐 있어?", "프로젝트코드 등록 신청서는 무슨 칸이 있어?", '
                + '"원자재 코드등록 기안에 뭐가 필요해?" 같은 질문에 쓴다. '
                + '사용자가 기안을 만들어 달라고 했는데 어느 양식인지 애매할 때도 이걸로 먼저 목록을 보여주고 고르게 하라. '
                + '⚠️ 여기 없는 양식도 사내에 많다(97개) — 목록에 없으면 "앱이 칸까지 채우지는 못한다"는 뜻이지 '
                + '"그런 양식이 없다"는 뜻이 아니다. 그때는 기존 문서를 틀로 삼아 복사하는 방법을 안내하라. '
                + '칸을 "아직 안 읽음"으로 돌려주는 양식은 칸 목록을 **지어내지 말고** 그대로 모른다고 답하라. '
                + '⚠️ (2026-10-27) `form`을 줬는데 카탈로그에 없으면 결과에 `지금프로젝트에있는정보`가 '
                + '같이 온다 — 칸 매핑이 없어도 프로젝트에 프로젝트코드/고객사/모델명/Summary/Customer SPEC '
                + '값이 있는지는 보여준다. "거기 있는 정보로 어느 정도는 채울 수 있지 않냐"는 질문엔 '
                + '이 필드로 답하되, **자동으로 칸에 넣지는 말고** 사람에게 "이런 값이 있는데 참고하시겠어요?" 로 물어라.',
            local: '_apvDocTypeTool', pick: 'forms',
            params: [
                { name: 'form', type: 'text', max: 40, desc: '특정 양식 이름(일부만도 됨). 비우면 전체 목록 + 양식별 칸 개수' }
            ]
        },
        {
            id: 'project_fact_scan', mode: 'read',
            title: '지금 프로젝트 보유 정보 스캔',
            desc: '지금 열려 있는 프로젝트에 **프로젝트 메타·Summary·Customer SPEC**으로 어떤 값이 '
                + '이미 들어차 있는지(빈 값은 뺀 것만) 보여준다. 기안 작성 전에 "이 프로젝트 정보로 '
                + '어느 정도 채울 수 있을지" 가늠할 때 쓴다 — 특히 `gw_approval_forms` 카탈로그에 없는 '
                + '양식을 작성해 달라는 요청을 받았을 때, 복사만 안내하기 전에 먼저 이걸로 확인하라. '
                + '⚠️ 읽기 전용 보고용이다 — 여기 나온 값을 **기안 칸에 자동으로 넣지 말 것**, '
                + '사람에게 보여주고 쓸지 물어라. specCount=0이면 Customer SPEC이 아직 입력 안 된 상태다.',
            local: '_apvProjectFactScan', pick: null,
            params: []
        },
        {
            id: 'qa_unclassified_mail', mode: 'read',
            title: '업무 보관함 미분류 메일 건수',
            // ⚠️ [2026-10-27 실사용 제보] "미분류 메일 몇 건이야?"가 전용 도구가 없어 그룹웨어
            //    안읽은 메일 수(완전히 다른 값)로 잘못 답했다. "미분류"는 이 앱 자체 개념
            //    (업무 보관함 대기 큐 중 프로젝트 매칭이 안 된 것)이라 그룹웨어/SAP에는 없다 —
            //    그룹웨어 메일/캘린더 도구와 절대 헷갈리지 말 것.
            desc: '이 앱의 업무 보관함(메일 자동수집 큐) 중 **프로젝트로 안 걸린(미분류)** 메일 건수와 '
                + '목록 일부를 돌려준다. "미분류 메일 몇 건이야?", "업무 보관함에 미분류 몇 개 있어?" '
                + '같은 질문에 쓴다. **그룹웨어 안읽은 메일 수와는 다른 값이다** — 혼동해서 그룹웨어 '
                + '메일 도구로 답하지 말 것. 메일 서버 탭을 연 적이 없으면 0건으로 나올 수 있다.',
            local: '_qaUnclassifiedMailStatus', pick: 'mails',
            params: []
        },
        {
            id: 'gw_asset_free', mode: 'read', requires: 'gw',
            title: '빈 회의실 찾기',
            desc: '그 날짜·시간에 **비어 있는** 회의실(방 목록에서 겹치는 예약을 뺀 것, 코드가 계산)과 그 assetId·itemId. '
                + '회의실을 예약하거나 "몇 시에 빈 방" 을 물으면 **예약 현황 대신 이걸** 써라(예약 목록은 이미 찬 방이다). 차량은 assetId 를 줄 때만.',
            local: '_qaAssetFree', pick: 'free',
            params: [
                { name: 'date', type: 'date', req: true, desc: '날짜 YYYY-MM-DD' },
                { name: 'start', type: 'time', req: true, desc: '시작 HH:MM' },
                { name: 'end', type: 'time', req: true, desc: '끝 HH:MM' },
                { name: 'assetId', type: 'int', min: 1, max: 99999, desc: '특정 자원만(차량 등)' }
            ]
        },
        {
            id: 'qa_next_milestone', mode: 'read',
            title: '다음 마일스톤과 그때까지 남은 간트 업무',
            desc: '열린(또는 q 에 이름이 든) 프로젝트의 마일스톤 계획·실적, 다음 마일스톤, 그날까지 마감인 미완료 간트 업무(#G 번호). '
                + '"마일스톤까지 남은 일 중 중요한 것·우선순위" 같은 판단 질문은 이걸 읽고 골라라(JIRA 이슈와 다르다).',
            local: '_qaNextMilestoneTool', pick: null,
            params: [ { name: 'q', type: 'text', max: 60, desc: '프로젝트 이름(비우면 열린 프로젝트). "내" 가 들어 있으면 내 업무만' } ]
        },
        {
            id: 'qa_project_health', mode: 'read',
            title: '프로젝트 점검(PM) — 현황·막힌 일·요청·지연·놓친 것·오염·배열',
            desc: '열린 프로젝트 간트를 코드가 훑은 **점검표**: 상태별 업무 수·다음 마일스톤, 막힌 일, 결정·요청 대기, 지연(메일 행 제외), 7일 안 마감, '
                + '놓치기 쉬운 것(최근 메일의 문제점·할 일 중 안 닫힌 것, 날짜·담당 없는 업무), **다른 프로젝트 메일로 보이는 행(오염 의심, #G)**, '
                + '업무 배열 문제(중복·레벨·순서·시작>마감). "프로젝트 점검", "문제 있는 거", "놓친 업무", "관련 없는 업무", "배열 정리" 는 이걸 써라. '
                + '읽기만 한다 — 고치기는 사람에게 안내(🧹 중복·순서·레벨 정리, 행 삭제).',
            local: '_qaProjectHealthTool', pick: null,
            params: [ { name: 'q', type: 'text', max: 80, desc: '질문 그대로(다른 프로젝트 이름이 있으면 그 프로젝트 파일을 읽는다)' } ]
        },
        {
            id: 'qa_week_review', mode: 'read',
            title: '주간 돌아보기 · 다음 주 준비',
            desc: '열린(또는 q 에 이름이 든) 프로젝트의 이번 주(q 에 "지난주" 면 지난주, "지난달"·"이번 달"·"월간" 이면 그 달) **주요 이슈**(메일 문제점·핵심내용, 닫은 업무)와 '
                + '**다음 주에 챙길 것**(막힌 일·결정 대기·메일 할 일·다음 주 마감/시작·지연). "이번 주 주요 이슈", "다음 주 챙길 업무", "지난달 결정 사항", "월간 요약" 은 이걸 써라. q 에 "내" 가 있으면 내 업무만.',
            local: '_qaWeekReviewTool', pick: null,
            params: [ { name: 'q', type: 'text', max: 80, desc: '질문 그대로(지난주/이번 주·프로젝트 이름·"내" 를 읽는다)' } ]
        },
        {
            id: 'qa_issue_cards', mode: 'read',
            title: '내 이슈 카드',
            desc: '이 앱 이슈 카드(하단 바 "이슈 카드") — 카드마다 상태(막힘·결정·요청·진행 중·해결)와 며칠째, 기한, 담긴 업무 수·막힌 업무, 마지막 움직임, 쟁점·요청, 최근 의견·할 일. '
                + '"이슈 카드 확인", "막힌 이슈", "결정 필요한 것" 은 이걸 써라.',
            local: 'wbCardsBrief', pick: null,
            params: [ { name: 'team', type: 'enum', enum: ['false', 'true'], def: 'false', desc: '팀원 카드를 볼 때 true("팀원·팀·다른 사람 이슈 카드")' },
                      { name: 'name', type: 'text', max: 20, desc: '특정 팀원 카드만(이름)' },
                      { name: 'q', type: 'text', max: 80, desc: '질문 그대로 — 프로젝트 이름·상태(막힌·결정·해결) 말이 있으면 그 카드만' } ]
        },
        {
            id: 'qa_change_log', mode: 'read',
            title: '변경 이력(누가 언제 무엇을 고쳤나)',
            desc: '간트·고객 사양·재료비(M.C)·프로젝트 개요의 **수정이력** — 기간 안에 사람이 고친 칸(일시·누가·어디·전→후·사유), 메일 자동 배치 같은 자동 기록은 개수만. '
                + '"누가 뭐 고쳤어", "최근에 바뀐 값", "이번 주 수정 내역", "변경 이력" 은 이걸 써라(업무 목록이 아니다). 간트 이력은 열린 프로젝트만.',
            local: '_qaChangeLog', pick: 'rows',
            params: [ { name: 'q', type: 'text', max: 120, req: true, desc: '질문 그대로(기간·프로젝트 낱말)' },
                      { name: 'scope', type: 'enum', enum: ['', 'gantt', 'bs', 'mc', 'sum'], def: '', desc: 'gantt 간트 · bs 고객 사양 · mc 재료비 · sum 개요 (비우면 질문에서 짐작)' } ]
        },
        {
            id: 'qa_parts_library', mode: 'read',
            title: 'PARTS 부품 라이브러리(팀 공용)',
            desc: '주요부품(PARTS) 화면의 팀 공용 부품 라이브러리 — 패널·AD보드·컨버터·터치 컨트롤러·TSP/글라스 사양 기록(이름·제조사·크기·해상도·품목코드·휘도). '
                + '"PARTS 라이브러리", "라이브러리에 등록된 패널", "등록된 AD보드 중 …" 은 이걸 써라(Project list 는 제품 목록이라 다르다). 프로젝트에서 쓰는 부품은 qa_project_info.',
            local: '_qaPartsLibrary', pick: 'rows',
            params: [ { name: 'q', type: 'text', max: 80, req: true, desc: '질문 그대로(크기·제조사·이름 낱말)' },
                      { name: 'kind', type: 'enum', enum: ['', 'panel', 'adbd', 'convbd', 'touchctrl', 'tspglass'], def: '', desc: '부품 종류(비우면 질문에서 짐작)' } ]
        },
        {
            id: 'qa_bom_placement', mode: 'read',
            title: 'BOM 기구뷰어(부품배치) 현황',
            desc: '열린 프로젝트의 BOM ▸ 기구뷰어(옛 이름 부품배치·도면뷰어) — 모델마다 BOM 1레벨 부품 수, 도면·3D 에 찍은(완료)·일부·안 찍은 부품과 그 목록, 올린 자료(사진·도면·3D) 수. '
                + '"부품배치 안 찍힌 부품", "도면에 표시 안 된 부품", "부품배치 진행률" 은 이걸 써라. 다른 프로젝트는 그 프로젝트를 열어야 한다.',
            local: 'bomPlacementSummary', pick: null,
            params: [ { name: 'unit', type: 'text', max: 20, desc: '모델(MVD·TVD…) — 없으면 전부' } ]
        },
        {
            // 📢 [2026-12-14 실측] "이번 주 공지 메일 예약된 거 있어?" 가 그룹웨어 메일함에서 '공지' 를 검색했다 — 공지 예약은 이 앱 백엔드의 예약 규칙(/schedule)이다
            id: 'qa_notice_rules', mode: 'read',
            title: '공지 예약 규칙(알람/공지 ▸ 공지)',
            desc: '이 앱 알람/공지 화면의 **공지 예약 발송 규칙** — 규칙마다 켜짐/꺼짐, 메시지 첫 줄, 기간·요일·시각, 받는 사람 수, 마지막 발송 시각, 그리고 설정 ▸ 📢 공지 메일 스위치(ON/OFF). '
                + '"공지 예약된 거", "자동 공지 뭐 걸려 있어", "공지 규칙" 은 이걸 써라(그룹웨어 메일함이 아니다). '
                + '**알람(핀셋 켠 업무의 마감 알람)은 이게 아니다** — "알람 걸린 업무" 는 간트 핀셋 업무로 답하고, 알람이 실제로 나갔는지(발송 기록)는 이 도구로 알 수 없다고 말하라.',
            local: '_qaNoticeRules', pick: 'rules', params: []
        },
        {
            id: 'qa_person_projects', mode: 'read',
            title: '사람이 맡은 프로젝트',
            desc: '사람 이름으로 그 사람이 PM(프로젝트 담당자)이거나 역할 담당자(HW·FW·기구…)로 든 프로젝트 목록(프로젝트 색인). '
                + '"OOO 가 담당하는 프로젝트", "OOO 무슨 프로젝트 해" 는 이걸 써라(JIRA·그룹웨어 주소록이 아니다).',
            local: '_qaPersonProjects', pick: null,
            params: [ { name: 'name', type: 'text', max: 20, req: true, desc: '사람 이름(직함 없이)' } ]
        },
        {
            id: 'qa_team_week', mode: 'read',
            title: '팀원 주간 보고(일일보고 모음)',
            desc: '팀 명단의 사람마다 그 주(월~일) 이 앱 일일보고 항목(날짜·업무·프로젝트·한 일·할 일·막힌 일)을 모은다. '
                + '"팀원 주간 보고", "팀 이번 주 뭐 했어" 는 이걸 읽고 사람마다 한 일·다음 주 할 일·막힌 일로 정리하라. '
                + 'q 에 "지난주"/"이번 주"(주 초 월·화엔 기본이 지난주).',
            local: '_qaTeamWeek', pick: null,
            params: [ { name: 'q', type: 'text', max: 80, desc: '질문 그대로(지난주/이번 주를 읽는다)' } ]
        },
        {
            id: 'qa_mail_context', mode: 'read',
            title: '메일 전문 + 관련 업무·담당자(답장·전달용)',
            desc: '메일 분석으로 열린 프로젝트 간트에 들어온 메일을 q(제목·보낸 사람·내용 낱말)로 찾아 **본문 전문**, 보낸·받는 사람, '
                + '그 업무(#G·상태·핵심내용·To do·문제점), **업무 담당자와 주소록 메일 주소**를 준다. '
                + '"이 메일 답장 써줘", "OO 메일 담당자에게 전달해줘" 는 이걸 먼저 읽고, 앱 정보(일정·사양·M.C 등 다른 도구)를 근거로 gw_mail_send 초안을 만든다.',
            local: '_qaMailContext', pick: null,
            params: [ { name: 'q', type: 'text', max: 80, desc: '찾을 메일 낱말(제목 일부·고객사·보낸 사람)' } ]
        },
        {
            id: 'qa_stage_history', mode: 'read',
            title: '개발 단계 이력(Proto A/B/C·ES·PP·MP)',
            desc: '한 단계의 기록을 모은다 — 샘플 출고 이력(모델별 출고일·수량·의뢰서), 그 단계 간트 업무(날짜·상태), 그 단계 관련 메일 기록(핵심내용). '
                + '"Proto B 샘플 언제 몇 set 나갔어", "Proto B 이력 정리" 는 이걸 써라. q 에 단계 이름을 넣는다.',
            local: '_qaStageHistoryTool', pick: null,
            params: [ { name: 'q', type: 'text', max: 80, desc: '질문 그대로(단계·프로젝트 이름을 읽는다)' } ]
        },
        {
            id: 'qa_daily_team', mode: 'read',
            title: '팀 일일보고 작성 현황(그 날)',
            desc: '이 앱 일일 업무보고에서 그 날 **팀원 누가 썼고 누가 안 썼는지**(팀 명단 기준, 쉬는 날 표시). '
                + '"어제 일일보고 누가 안 썼어", "오늘 보고 쓴 사람" 은 이걸 쓴다(내 보고만 보는 qa_daily_mine 과 다르다).',
            local: '_qaDailyTeam', pick: null,
            params: [ { name: 'date', type: 'date', desc: '날짜 YYYY-MM-DD (기본: 오늘)' } ]
        },
        {
            id: 'qa_sample_history', mode: 'read',
            title: '샘플 출고 이력(문서 페이지)',
            desc: '열린 프로젝트의 **샘플 출고 이력**(문서 ▸ Sample Report 맨 위 표 — 모델·단계/회차·출고일·수량·의뢰서). '
                + '"샘플 몇 번 나갔어", "Proto B 언제 출고" 는 이걸 쓴다(Project list·SAP 이 아니다).',
            local: '_qaSampleHistory', pick: null,
            params: [ { name: 'q', type: 'text', max: 80, desc: '질문 그대로(다른 프로젝트 이름이 있으면 그 프로젝트 파일을 읽는다)' } ]
        },
        {
            id: 'qa_spec_gaps', mode: 'read',
            title: '고객 사양(Customer SPEC) 빈 항목',
            desc: '열린 프로젝트의 고객 사양 표에서 모델마다 **값이 비었거나 "-" 인 줄**. "고객 사양 빠진 것·안 채운 항목" 은 이걸 쓴다.',
            local: '_qaSpecGaps', pick: null,
            params: [ { name: 'q', type: 'text', max: 80, desc: '질문 그대로(다른 프로젝트 이름이 있으면 그 프로젝트 파일을 읽는다)' } ]
        },
        {
            id: 'qa_customer_contacts', mode: 'read',
            title: '고객·외부 연락처(프로젝트 메일 머리에서)',
            desc: '프로젝트(q 에 이름·고객사가 있으면 그 프로젝트들, 없으면 열린 프로젝트)에 들어온 메일의 보낸 사람·받는 사람·참조에서 '
                + '사내가 아닌 주소를 모아 회사(도메인)별로 — 이름·이메일·메일 건수·마지막 날짜. "LNW 고객 담당자 연락처", "ZITRO 쪽 메일 주소" 는 이걸 써라'
                + '(사내 주소록 gw_contacts 는 사내 사람만 있다).',
            local: '_qaCustomerContacts', pick: null,
            params: [ { name: 'q', type: 'text', max: 80, desc: '질문 그대로(고객사·프로젝트 이름)' } ]
        },
        {
            id: 'qa_tasks_by_owner', mode: 'read',
            title: '담당자별 업무 수',
            desc: '프로젝트(q 에 이름이 있으면 그 파일, 없으면 열린 프로젝트) 간트 리프 업무를 담당자별 × 상태별(할 일·막힌 일·결정·요청·한 일·지연)로 센다 + 막대 그림. "담당자별 업무 수", "누가 제일 일이 많아" 는 이걸 써라.',
            local: '_qaTasksByOwnerTool', pick: null,
            params: [ { name: 'q', type: 'text', max: 80, desc: '질문 그대로(프로젝트 이름)' } ]
        },
        {
            id: 'qa_project_index', mode: 'read',
            title: '이 앱의 프로젝트 목록·개수',
            desc: '이 앱에서 여는 프로젝트(간트 파일) 목록을 프로젝트 색인에서 센다 — 고객사·이름·팀·PM·멤버 낱말로 거르고 팀별로 나열(진행 중 기본, "완료 포함"/"완료된"). "LNW 프로젝트 몇 개", "우리 팀 프로젝트 목록" 은 이걸 써라. 제품 전수 목록(Project list)과 다르다.',
            local: '_qaProjectIndexList', pick: null,
            params: [ { name: 'q', type: 'text', max: 80, desc: '질문 그대로' } ]
        },
        {
            id: 'qa_projects_compare', mode: 'read',
            title: '프로젝트끼리 견주기',
            desc: '여러 프로젝트(q 에 "내 프로젝트" 면 내가 PM·멤버인 것, 아니면 진행 중 전체)를 업무 수·할 일·막힌 일·결정·요청·지연·완료율로 한 표에 견주고, 질문의 기준(막힌 일·지연·완료율…)으로 줄 세운다 + 막대. "막힌 일이 가장 많은 프로젝트", "프로젝트별 지연 비교" 는 이걸 써라.',
            local: '_qaProjectsCompareTool', pick: null,
            params: [ { name: 'q', type: 'text', max: 80, desc: '질문 그대로' } ]
        },
        {
            id: 'qa_task_search', mode: 'read',
            title: '간트 업무 낱말 검색',
            desc: '간트 업무 이름·상세내용에서 낱말을 찾는다(열린 프로젝트, q 에 프로젝트 이름이 있으면 그것, "전체 프로젝트" 면 전부, "내 프로젝트" 면 내 것). "VINA 관련 업무 찾아줘" 처럼 앱 업무를 찾는 질문은 JIRA 가 아니라 이걸 써라.',
            local: '_qaTaskSearchTool', pick: null,
            params: [ { name: 'q', type: 'text', max: 80, desc: '질문 그대로' }, { name: 'keyword', type: 'text', max: 40, desc: '찾을 낱말(비우면 질문에서 뽑음)' } ]
        },
        {
            // 🌐 [2026-12-27 실측] Claude 에이전트에 웹검색이 없어 단종·규격 시행일·시장 질문에 "확실히 모른다" 로 끝났다(Tavily 키는 저장돼 있었다)
            id: 'web_search', mode: 'read',
            title: '웹 검색(회사 밖 정보)',
            desc: '인터넷에서 찾아 제목·주소·발췌를 돌려준다. 부품 단종(EOL)·대체품, 규격·인증 개정판과 시행일, 시장·가격 전망, 제조사 발표, 일반 설계 기준처럼 앱 자료에 없는 회사 밖 사실에 쓴다. '
                + '이런 질문에 "모른다" 고 답하기 전에 반드시 한 번은 쓴다. 검색어는 영어 핵심어가 잘 맞는다(제조사 + 품번 + EOL 등). '
                + '⚠️ 고객 이름·프로젝트 이름·사내 코드·사람 이름을 검색어에 넣지 마라(앱이 빼지만 애초에 쓰지 말 것). 답에는 출처 주소를 붙이고, 검색 결과에 없는 것은 없다고 말한다.',
            local: '_qaWebSearchTool', pick: null,
            params: [ { name: 'q', type: 'text', max: 200, required: true, desc: '검색어(부품 품번·규격 번호·일반 용어만)' } ]
        },
        {
            id: 'qa_app_search', mode: 'read',
            title: '앱 자료 찾기(개요·고객 사양·개발 의뢰서·간트 업무·메일 원문)',
            desc: '페이지 검색이 보는 앱 자료 전체(프로젝트 개요의 연간 수요량·목표 양산 일정·마일스톤, 고객 사양, 개발 의뢰서, 간트 업무 이름·상세내용, 메일 원문)를 낱말로 훑어 근거 문장을 돌려준다(열린 프로젝트, q 에 프로젝트 이름이 있으면 그것). 수량·물량·일정·값처럼 프로젝트 사실을 묻는데 다른 도구가 맞지 않으면 Project list 보다 먼저 이걸 써라. 답은 돌려준 문장에 있는 숫자·날짜로만 — 간트 업무(메일 분석으로 모인 최신 정보)를 먼저 믿고, 개요는 계획이다.',
            local: '_qaAppSearchTool', pick: null,
            params: [ { name: 'q', type: 'text', max: 200, desc: '질문 그대로' }, { name: 'keyword', type: 'text', max: 60, desc: '찾을 낱말(비우면 질문에서 뽑음)' } ]
        },
        {
            id: 'gw_approval_learn', mode: 'read',
            title: '이 프로젝트 전자결재 양식 — 대신 쓸 수 있는 칸(학습 현황)',
            desc: '지금 열린 프로젝트의 결재 문서를 양식별로 모아, 양식마다 문서 수·최근 문서번호와 앱이 대신 채우는 칸 수(✋ 손 규칙·📚 학습 규칙)를 돌려준다(읽기만, AI 0회). '
                + '"이 프로젝트에서 어떤 기안을 대신 써 줄 수 있어?", "전자결재 학습 현황", "기안 자동 작성 되는 양식" 같은 질문에 쓴다. '
                + '규칙이 없는 양식은 "<양식> 학습해줘" 로 지난 문서에서 배울 수 있다고 안내하라(사람이 창에서 승인해야 적용). '
                + '기안 작성 자체는 "<양식> 기안 작성해줘" — 미리보기까지만, 임시저장·상신은 사람이 누른다.',
            local: '_apvLearnTool', pick: null,
            params: []
        },
        {
            id: 'qa_oldest_todos', mode: 'read',
            title: '가장 오래 묵은 할 일',
            desc: '끝나지 않은 간트 업무를 시작일이 오래된 순으로(메일 행은 빼고 개수만). "가장 오래 묵은 할 일", "오래 방치된 업무", "제일 오래된 미완료" 는 이걸 써라.',
            local: '_qaOldestTodosTool', pick: null,
            params: [ { name: 'q', type: 'text', max: 80, desc: '질문 그대로(프로젝트 이름·전체 프로젝트·메일 포함)' } ]
        },
        {
            id: 'qa_commitments', mode: 'read',
            title: '약속·회신 기록(받아야 할 것 / 줘야 할 것)',
            desc: '끝나지 않은 메일 업무를 [보낸이 → 받는이] 방향으로 갈라 — 우리가 업체·고객에 요청해 **받아야 할** 회신·샘플·자료(입고 일정 포함)와, 외부가 요청해 **우리가 줘야 할** 회신·자료(약속)를 기한 순으로. '
                + '"협력사에 요청한 샘플 언제 들어와", "회신 받아야 하는 업무", "업체가 언제까지 주기로 한 거", "내가 고객한테 언제까지 주겠다고 한 거", "답신 약속한 업무" 는 이걸 써라.',
            local: '_qaCommitmentsTool', pick: null,
            params: [ { name: 'q', type: 'text', max: 80, desc: '질문 그대로(프로젝트 이름·기간·전체 프로젝트)' } ]
        },
        {
            id: 'qa_images', mode: 'read',
            title: '앱에 저장된 그림 보기',
            desc: '프로젝트(q 에 이름이 있으면 그 파일)에 저장된 그림 — 제품 사진(Summary)·라벨 도안(라벨사양서 코드)·부품배치 자료(BOM ▸ 기구뷰어)·Document 첨부 그림을 모아 **그림 말풍선으로 보여 준다**. '
                + '"제품 사진 보여줘", "라벨 도안 보여줘", "부품배치 도면 있어?" 는 이걸 써라. 답에는 개수·무엇인지만 짧게(그림은 따로 붙는다).',
            local: '_qaImages', pick: null,
            params: [ { name: 'q', type: 'text', max: 80, desc: '질문 그대로(종류·모델·프로젝트 이름)' } ]
        },
        {
            id: 'qa_spec_values', mode: 'read',
            title: '고객 사양(Customer SPEC) 값 찾기',
            desc: '고객 사양 표에서 줄 이름·구역([Panel]·[Optical]·[Power]…)으로 **값**을 찾는다(모델마다). "고객 사양에서 소비전력 얼마", "패널 사양 알려줘", "밝기·해상도 값" 은 이걸 써라(빈 칸만 보는 qa_spec_gaps 가 아니다).',
            local: '_qaSpecValues', pick: null,
            params: [ { name: 'q', type: 'text', max: 80, desc: '질문 그대로(찾을 항목·모델·프로젝트 이름)' } ]
        },
        {
            id: 'qa_project_resolution', mode: 'read',
            title: '지원 해상도·EDID 체크섬',
            desc: '프로젝트(q 에 이름이 있으면 그 파일, 없으면 열린 프로젝트) 모델마다 **고른 지원 해상도 목록·개수·포트**와 **EDID 체크섬**(불러 둔 EDID 파일 → 없으면 고객 사양 EDID Check Sum 칸). '
                + '"지원 해상도 몇 개", "EDID 체크섬" 은 이걸 써라(Project list 의 패널 해상도가 아니다).',
            local: '_qaProjectResolution', pick: null,
            params: [ { name: 'q', type: 'text', max: 80, desc: '질문 그대로(모델·프로젝트 이름)' } ]
        },
        {
            id: 'qa_mat_bom_mismatch', mode: 'read',
            title: '주요자재 코드 ↔ 저장 BOM 코드 불일치(팀 프로젝트 전체)',
            desc: '팀 프로젝트마다 모델 카드 주요자재의 6자리 코드가 그 모델의 저장된 BOM 에 없는 것(개요와 BOM 불일치)을 모아 돌려준다(읽기만). "주요자재와 BOM 코드 다른 프로젝트" 질문.',
            local: '_qaMatBomMismatch', pick: null, params: []
        },
        {
            id: 'qa_part_where_used', mode: 'read',
            title: '이 부품을 쓰는 프로젝트(주요자재·저장 BOM)',
            desc: '부품 모델명(MV315QHB 등)이나 6자리 자재 코드를 팀 프로젝트 파일마다 모델 카드 주요자재·저장된 BOM 에서 찾아 쓰는 프로젝트를 돌려준다(읽기만). "이 패널 다른 프로젝트에서도 써?", "사용처" 질문.',
            local: '_qaPartWhereUsed', pick: null,
            params: [ { name: 'q', type: 'text', max: 120, desc: '질문 그대로(부품 이름·코드 포함)' } ]
        },
        {
            id: 'qa_mat_spec_preview', mode: 'read',
            title: '주요자재 → PARTS 라이브러리로 고객 사양 채울 칸 미리보기',
            desc: '열린 프로젝트 모델 카드의 주요자재(패널·AD BD·컨버터·터치)를 팀 PARTS 라이브러리에서 찾아, 고객 사양(Customer SPEC)의 빈 칸 중 채울 수 있는 칸과 값을 미리 보여 준다(쓰지 않음). "PARTS 로 채울 수 있는 것", "주요자재로 사양 채우기" 질문.',
            local: '_qaMatToSpecPreview', pick: null, params: []
        },
        {
            id: 'qa_led_drive_check', mode: 'read',
            title: '패널 LED ↔ 컨버터 출력 대조',
            desc: '열린 프로젝트의 모델별 주요자재 PANEL·CONVERTER 를 PARTS 라이브러리에서 찾아 **패널 LED 요구 전압·전류(Typ.)가 컨버터 출력 범위 안인지** 대조한다(✅/⚠/못 읽음). '
                + '"컨버터 출력이 패널 LED 전압이랑 맞아?", "LED 전류 컨버터 범위 안이야?" 는 이걸 쓴다 — 일반 지식으로 짐작하지 마라. AI 0회.',
            local: '_qaLedDriveCheck', pick: null,
            params: [{ name: 'q', type: 'string', desc: '질문 그대로(모델 이름 MVD·TVD·TPR 이 있으면 그 모델만)' }]
        },
        {
            id: 'qa_doc_status', mode: 'read',
            title: 'Document 문서 작성 현황',
            desc: 'Document 페이지 서식(모델명세서·라벨사양서·Sample Report·PRODUCT SPEC·개발발의서…)마다 사람이 적은 칸·첨부 수 + 라벨사양서의 라벨 줄 수·목록 — "문서 중 안 쓴 거", "문서 작성 현황", "라벨 사양서에 라벨 몇 개" 는 이걸 써라(고객 사양 빈 칸이 아니다).',
            local: '_qaDocStatus', pick: null,
            params: [ { name: 'q', type: 'text', max: 80, desc: '질문 그대로(다른 프로젝트 이름이 있으면 그 파일)' } ]
        },
        {
            id: 'qa_part_spec_files', mode: 'read',
            title: '부품 사양서 파일(NAS PARTS)',
            desc: '부품 사양서(데이터시트) 파일이 NAS PARTS/<구분>(PANEL·AD BD·CONV·TSP_GLASS·TOUCH CTRL…) 에 있는지 찾는다 — 부품 이름·코드로. '
                + 'names 를 비우면 질문의 프로젝트·모델 주요자재에서 부품을 꺼낸다. "패널 사양서 NAS 에 있어?" 는 이걸 쓴다(그룹웨어 자료실이 아니다).',
            local: '_qaPartSpecFiles', pick: null,
            params: [ { name: 'q', type: 'text', max: 80, desc: '질문 그대로' }, { name: 'names', type: 'text', max: 120, desc: '찾을 부품 이름·코드(쉼표로, 비우면 주요자재에서)' } ]
        },
        {
            id: 'qa_project_bom', mode: 'read',
            title: '저장된 BOM 에서 부품 찾기',
            desc: '프로젝트에 저장해 둔 BOM(모델별, SAP 에서 받은 것)에서 부품을 찾는다 — 코드·내역·자재그룹·수량·설치지점·제조사·단가. '
                + '"BOM 에 커넥터 뭐 써", "이 제품 하네스 몇 개", "BOM 자재그룹별 개수" 는 이걸 쓴다(M.C 표가 아니다). SAP 을 새로 조회하지 않는다.',
            local: '_qaProjectBom', pick: null,
            params: [ { name: 'q', type: 'text', max: 80, desc: '질문 그대로(찾을 부품 말·모델 이름·다른 프로젝트 이름)' } ]
        },
        {
            id: 'qa_project_info', mode: 'read',
            title: '프로젝트 담당자·모델·주요자재',
            desc: '열린 프로젝트(또는 q 에 이름이 든 프로젝트 파일 — OBSIDIAN·SHUFFLER 등)의 역할별 담당자(PM·HW·FW·기구…)·고객사·팀, '
                + '모델(제품구분자)마다 KTK PN·고객 모델명·프로젝트 코드·**주요자재(PANEL·TOUCH·AD BD…)**. '
                + '"OO 프로젝트 담당자 누구야", "이 제품 패널 뭐야" 는 이걸 써라(JIRA 프로젝트·Project list 전체 목록이 아니다). '
                + '⚠️ 결과에 그 부품(PANEL 등) 줄이 비어 있으면 거기서 끝내지 말고 qa_app_search(q=프로젝트 이름 + 부품 말) 로 그 프로젝트 간트 업무·메일에 나온 부품 이름을 찾아 "주요자재엔 없지만 업무·메일에 ○○ 가 나온다(#G·날짜)" 로 덧붙여라(2026-12-14 실측: UNIDESA BTN 주요자재는 비었지만 업무에 P1400HFH1MA00 이 있었다).',
            local: '_qaProjectInfoTool', pick: null,
            params: [ { name: 'q', type: 'text', max: 80, desc: '질문 그대로(프로젝트 이름을 읽는다, 비우면 열린 프로젝트)' } ]
        },
        {
            id: 'qa_my_tasks', mode: 'read',
            title: '내 간트 업무(끝나지 않은 것)',
            desc: '열린(또는 q 에 이름이 든) 프로젝트 간트에서 **내 담당** 리프 업무 중 끝나지 않은 것 — 지연·막힌 일·그 기간 마감·그 기간 시작(#G 번호). '
                + '"내 업무 중 먼저 할 일·우선순위·추천" 은 이걸 읽고 골라라. 다른 사람 업무는 추천하지 마라. q 에 오늘/이번 주/다음 주 같은 기간을 넣으면 그 기간(없으면 이번 주).',
            local: '_qaMyTasksTool', pick: null,
            params: [ { name: 'q', type: 'text', max: 80, desc: '질문 그대로(기간·프로젝트 이름을 읽는다)' } ]
        },
        {
            id: 'qa_address_book', mode: 'read',
            title: '앱 주소록(부서·이름 검색)',
            desc: '이 앱의 주소록(Address Book 탭) — **부서(dept)** 로 거르거나 이름·영문명·직함·메일 일부(q)로 찾는다. '
                + '"개발3팀 사람 몇 명", "구매팀 누구 있어" 처럼 **부서로 묻는 질문은 이걸** 쓴다(그룹웨어 주소록 검색은 이름만 찾는다). count 가 인원 수.',
            local: '_qaAddressBook', pick: 'people',
            params: [
                { name: 'dept', type: 'text', max: 30, desc: '부서 이름 일부 (예: 개발3팀)' },
                { name: 'q', type: 'text', max: 40, desc: '이름·영문명·직함·메일 일부' }
            ]
        },
        {
            id: 'qa_project_mc', mode: 'read',
            title: '지금 프로젝트 M.C(재료비·원가)·영업판가·재료비율·품목 가격',
            desc: '열린 프로젝트의 M.C Table 에서 모델(제품구분자)마다 가장 최근 금액 리비전의 TOTAL(M.C)(PROTO B·PROTO A·MP 의 Cost/NRE, USD)과 영업판가. '
                + '재료비율(M.C÷영업판가 %)과 품목 줄(TYPE ▸ ITEM 단가)도. "원가·재료비·M.C 얼마·판가·M.C 비율·패널 가격(이 프로젝트 M.C 의 그 줄)" 은 이걸 쓴다 '
                + '(Project list·Summary 엔 M.C 가 없다). q 에 부품 이름(패널·TOUCH·AD BD…)을 넣으면 그 줄만.',
            local: '_qaProjectMc', pick: null,
            params: [ { name: 'q', type: 'text', max: 60, desc: '부품 이름(예: 패널, TSP, AD BD) — 비우면 합계·판가·비율과 전체 품목' } ]
        },
        {
            id: 'qa_task_inbox', mode: 'read',
            title: '업무 보관함 카드(대기·배치됨)',
            desc: '이 앱의 **업무 보관함 카드** — 메일 분석으로 만들어져 프로젝트 배치를 기다리는(대기) 것과 배치된 것. '
                + '"보관함에 대기 몇 개", "배치 안 된 메일 업무" 는 이걸 쓴다(위 미분류 메일 건수와 다른 값 — 그건 메일 서버 큐). '
                + '상태별 건수(byStatus)와 고른 상태의 카드 목록(최대 30)을 준다.',
            local: '_qaTaskInboxStatus', pick: 'items',
            params: [
                { name: 'status', type: 'enum', enum: ['대기', '배치됨', '자동배치됨', '전송됨', '전체'], def: '대기', desc: '볼 상태' }
            ]
        },
        {
            id: 'qa_daily_mine', mode: 'read',
            title: '내 일일 업무보고(이 앱)',
            desc: '이 앱의 **일일 업무보고**(Daily Report)에서 내 그날 보고를 읽는다 — 썼는지(written)·업무 항목(한 일 note / 할 일 next / 막힌 일 issue). '
                + '"오늘 일일보고 썼어?", "어제 내 보고 내용" 은 이걸 쓴다. 그룹웨어 보고(주간업무보고)와 다르다. '
                + '**며칠치(지난주·이번 주)는 from·to 로 한 번에** 불러라 — 날짜를 몇 개만 골라 부르고 나머지를 짐작하지 마라. 요일은 결과의 dow 를 그대로 써라.',
            local: '_qaDailyMine', pick: 'items',
            params: [
                { name: 'date', type: 'date', desc: '날짜 YYYY-MM-DD (기본: 오늘)' },
                { name: 'from', type: 'date', desc: '기간 시작 YYYY-MM-DD (to 와 같이, 최대 31일)' },
                { name: 'to', type: 'date', desc: '기간 끝 YYYY-MM-DD' }
            ]
        }
    ];

    // ── 🔗 [2026-10-28] 목록형 도구 결과 → 행 클릭 칩 메뉴 (데이터) ─────────────
    //  SAP 자재 조회 표(js/04g `_sapSelectMaterial`/`renderMatRows`, js/33)와 같은 패턴을
    //  그룹웨어 목록에도 적용한다 — 사람 제안(2026-10-27): "SAP처럼 표로 보여주고 행 클릭하면
    //  칩 명령어가 나오게 하면 어떤가". AI가 "8번 문서"처럼 사람 말을 다시 숫자로 옮기다
    //  id/docNum을 혼동하거나(217788을 docNum 자리에) 엉뚱한 기능으로 오라우팅되는 사고
    //  (SAP 자재조회로 샘) 가 이 세션에서 반복됐는데, 행 클릭은 **그 행의 진짜 식별자를
    //  그대로** 넘기므로 자유 문장에서 숫자를 다시 추출/추측하는 단계 자체가 없어진다.
    //  렌더링·클릭 처리는 js/04h(`_qaBuildRowChipTable`/`_qaRowChipClick`) — 여기는 "어떤
    //  도구 결과를 어떤 모양으로 보여줄지"만 데이터로 정한다. 새 모듈을 추가하려면
    //  QA_ROW_CHIPS 에 한 줄, 필요하면 QA_ROW_CHIP_KINDS 에 kind 하나만 추가하면 된다.
    window.QA_ROW_CHIP_KINDS = window.QA_ROW_CHIP_KINDS || {
        // `w`(열 너비)를 안 적은 열이 남는 폭을 가져간다 — 제목처럼 길이를 모르는 열에만 비워 둔다.
        // 기안자·날짜·문서번호는 글자 수가 거의 정해져 있어 고정폭으로 잡는다(사용자 요청 2026-10-29).
        approval: {
            cols: [
                { label: '제목', get: function (r) { return r.title || r.subject || ''; } },
                { label: '양식', w: '130px', get: function (r) { return (r.formName || '').replace(/<[^>]+>/g, ''); } },
                { label: '기안자', w: '72px', get: function (r) { return r.drafter || r.drafterName || ''; } },
                { label: '날짜', w: '84px', get: function (r) { return (r.at || r.draftedAt || '').slice(0, 10); } },
                // ⚠️ 문서번호는 **결재가 끝나야 채번된다** — 진행중/임시저장 문서는 원본 화면의
                //    문서번호 칸도 비어 있다. 없는 번호를 내부 id로 메워 보여주면 그 숫자를
                //    문서번호로 착각해 조회가 샌다(이 세션에서 실제로 났다). 비었으면 비었다고
                //    쓰고, 내부 id 는 툴팁으로만 알린다(클릭 명령은 i: 로 그 id 를 그대로 쓴다).
                {
                    label: '문서번호', w: '104px',
                    get: function (r) { return r.docNum || '—'; },
                    title: function (r) {
                        return r.docNum || window._t(
                            '아직 채번 전입니다(결재 진행 중) · 내부 id ' + r.id,
                            'Not numbered yet (in progress) · internal id ' + r.id);
                    }
                }
            ],
            header: function (r) {
                return (r.title || r.subject || '') + ' — ' + window._t('무엇을 할까요?', 'What would you like to do?');
            },
            // ⚠️ docNum이 있으면 n:, 없으면(임시저장/진행중) i:(=docId) — docs/groupware.md
            // "docNum 없이 id만 있으면 docId로" 규칙과 동일한 구분을 여기서도 지킨다.
            menu: function (r) {
                var ref = r.docNum ? ('n:' + r.docNum) : ('i:' + r.id);
                return [
                    { label: '📜 ' + window._t('내용 보기', 'View content'), value: '__gwApprovalRead__' + ref },
                    { label: '✍️ ' + window._t('그대로 복사', 'Copy as-is'), value: '__gwApprovalCopy__' + ref },
                    { label: '📝 ' + window._t('지금 프로젝트로 기안 작성', 'Compose with this project'), value: '__gwApprovalCompose__' + ref }
                ];
            }
        },
        // 📦 [2026-10-30] 수령인으로 찾은 입고 대상 구매오더 — 번호만 보여주면 고를 수가 없다.
        //    실측에서 한 사람의 미완료 10건이 2021~2024년 오더라, 업체·자재·등록일을 같이 봐야
        //    어느 게 지금 입고할 건지 구분된다. 칩은 기존 공용 경로를 그대로 쓴다(값이 평문이면
        //    _ganttQaSubmitConfirmButton 이 그대로 다시 보내므로 입고처리 블록이 받는다).
        goodsreceipt: {
            // ⚠️ 폭 합계를 표 폭 안에 둘 것 — 실측(2026-10-30) AI 문답 말풍선 안 표 폭은 **462px**이다.
            //    처음엔 6열에 고정폭 444px을 줬다가 **자재 열이 17px로 뭉개져** 글자가 2개만 보였다
            //    (화면으로 확인하고 고침). 고정폭은 글자 수가 정해진 열에만 주고, 업체·자재는
            //    남는 폭을 나눠 갖게 비워 둔다. 수량·품목은 폭을 먹느니 **툴팁**으로 뺀다.
            cols: [
                { label: '구매오더', w: '86px', get: function (r) { return r.ebeln || ''; },
                  title: function (r) {
                      return window._t('구매오더 ' + (r.ebeln || '') + ' · 품목 ' + (r.items || 0) + '건 중 완료 ' + (r.doneItems || 0) + '건',
                                       'PO ' + (r.ebeln || '') + ' · ' + (r.doneItems || 0) + ' of ' + (r.items || 0) + ' items done');
                  } },
                { label: '업체', get: function (r) { return r.name1 || r.lifnr || ''; },
                  title: function (r) { return ((r.name1 || '') + ' ' + (r.lifnr ? '(' + r.lifnr + ')' : '')).trim(); } },
                { label: '자재', get: function (r) { return r.maktx || r.matnr || ''; },
                  title: function (r) { return ((r.matnr || '') + ' ' + (r.maktx || '')).trim(); } },
                { label: '수량', w: '56px', get: function (r) { return (r.menge || '') + (r.meins ? ' ' + r.meins : ''); } },
                { label: '등록일', w: '78px', get: function (r) { return r.aedat || ''; } }
            ],
            header: function (r) {
                return window._t('구매오더 ' + (r.ebeln || '') + ' — 무엇을 할까요?',
                                 'PO ' + (r.ebeln || '') + ' — what would you like to do?');
            },
            // ⚠️ 입고 처리는 전기(쓰기)다 — 칩을 눌러도 입고처리 블록이 번호를 다시 확인한 뒤
            //    진행한다(_ganttQaGrPrecheck). 이미 완료된 오더면 전기하지 않고 안내만 한다.
            menu: function (r) {
                return [
                    { label: '📦 ' + window._t('입고 처리', 'Post goods receipt'), value: (r.ebeln || '') + ' 입고 처리해줘' },
                    { label: '🔍 ' + window._t('입고 상태 보기', 'View receipt status'), value: (r.ebeln || '') + ' 입고 확인해줘' }
                ];
            }
        },
        // 📧 [2026-11-02 신규, 사용자 요청 "전자결재처럼 도표 클릭해서 다른 기능 연결"]
        //    메일 한 줄에서 갈 수 있는 곳을 **전부** 모아 둔다. 예전엔 "단건 상세 도구가 없어서
        //    칩으로 할 게 없다"고 적어 두었는데(아래 QA_ROW_CHIPS 주석), 그 사이 텔레그램 전송·
        //    SAP 자재 메뉴·간트 추가·메일 발송이 다 생겨서 **연결할 곳이 생겼다**.
        //  ⚠️ 메일을 **열지 않는다**는 원칙은 그대로다 — 칩도 목록의 preview(발췌)만 쓴다.
        //     서버 상세 조회는 읽음 처리를 해 안읽음 배지를 줄인다(docs/mail-pipeline.md).
        //  ⚠️ 폭은 실측 표 폭(462px) 안에 둔다 — 고정폭 합계 218px, 제목이 나머지를 갖는다.
        gwmail: {
            cols: [
                //  ⚠️ 시각 78px 은 "11-02 10:48"이 **잘렸다**(화면으로 확인, 글자 70px + 안쪽
                //     여백 14px). 폭을 줄일 땐 이 칸부터 보지 말 것 — 잘리면 분 단위를 못 읽는다.
                { label: '시각', w: '92px',
                  get: function (r) { return String(r.at || '').slice(5, 16).replace('T', ' '); },
                  title: function (r) { return String(r.at || '').replace('T', ' ').slice(0, 19); } },
                { label: '보낸이', w: '92px', get: function (r) { return r.from || ''; },
                  title: function (r) { return (r.from || '') + (r.to ? ' → ' + r.to : ''); } },
                { label: '제목', get: function (r) { return r.subject || ''; },
                  title: function (r) { return (r.subject || '') + (r.preview ? '\n\n' + String(r.preview).slice(0, 200) : ''); } },
                { label: '안읽음', w: '34px', get: function (r) { return r.seen ? '' : '●'; },
                  title: function (r) { return r.seen ? window._t('읽음', 'read') : window._t('안읽음', 'unread'); } }
            ],
            header: function (r) {
                return (r.subject || '') + ' — ' + window._t('무엇을 할까요?', 'What would you like to do?');
            },
            //  ⚠️ 메뉴는 **행마다 다르다** — 보낸이가 주소가 아니면 답장을 못 쓰고(이름만 오는
            //     메일이 흔하다), 메일에 번호가 없으면 SAP 조회를 걸 데가 없다. 할 수 없는 칩을
            //     보여주면 "눌렀는데 아무 일도 안 난다"가 된다.
            menu: function (r) {
                var t = window._t;
                window._qaMailRowStore = window._qaMailRowStore || {};
                window._qaMailRowStore[r.id] = r;          // 칩이 쓸 원본 행(값에 본문을 실을 수 없다)
                var out = [
                    { label: '📄 ' + t('본문 발췌', 'Excerpt'),        value: '__gwMailBody__' + r.id },
                    { label: '🤖 ' + t('요약·조치 제안', 'Summarize'), value: '__gwMailAsk__' + r.id },
                    { label: '💬 ' + t('텔레그램으로', 'To Telegram'), value: '__gwMailTg__' + r.id },
                    { label: '📋 ' + t('업무로 등록', 'Add as task'),  value: '__gwMailTask__' + r.id },
                    { label: '📅 ' + t('일정 등록', 'To calendar'),    value: '__gwMailCal__' + r.id }
                ];
                if (String(r.from || '').indexOf('@') >= 0) {
                    out.push({ label: '✉️ ' + t('답장 쓰기', 'Reply'), value: '__gwMailReply__' + r.id });
                }
                out.push({ label: '🔍 ' + t('이 보낸이 메일', 'From this sender'), value: '__gwMailFrom__' + r.id });
                if ((window._qaMailSapNums ? window._qaMailSapNums(r) : []).length) {
                    out.push({ label: '🏭 ' + t('메일 속 자재/오더', 'SAP lookup'), value: '__gwMailSap__' + r.id, style: 'sap' });
                }
                return out;
            }
        },
        // 🔍 [2026-11-02 신규, 사용자 요청 "부품 찾았으면 칩 버튼 기능 구현해줘"]
        //    BOM 에서 찾은 부품 한 줄(js/56 `_bomPickParts` 의 행) → 다음에 할 일.
        //  ⚠️ 깊은 SAP 조회는 **기존 자재 메뉴**(js/04g `_sapSelectMaterial`)로 넘긴다 —
        //     BOM·재고·품목내역·문서·승인원·공급업체·구매정보·변경이력·🧺담기가 거기 다 있다.
        //     여기에 다시 나열하면 같은 메뉴가 두 벌이 되고 한쪽만 고쳐지게 된다.
        //  ⚠️ 이름이 없는 행(DESC' RULE 에 이름 칸이 없는 구분자)은 이름을 쓰는 칩을 **안 낸다**.
        //     지어낸 이름으로 사양서를 뒤지면 "있는데 못 찾았다"가 아니라 남의 파일이 걸린다.
        bompart: {
            //  폭 합계는 말풍선 안 표 폭(실측 462px) 안에 둔다 — 고정 136px, 이름·내역이
            //  남는 폭을 반씩 나눈다. 자재그룹·단계는 폭을 먹느니 **툴팁**으로 뺀다
            //  (입고 표에서 6열에 고정폭을 다 줬다가 자재 칸이 17px 로 뭉개진 전례).
            //  🌐 머리글을 **함수로** 적는다 — 이 카탈로그는 로드 때 한 번 만들어져서 여기서
            //     `_t(...)` 를 바로 부르면 그때 언어로 굳는다(영어로 바꿔도 안 바뀐다).
            cols: [
                { label: function () { return window._t('이름', 'Name'); }, get: function (r) { return r.name || '—'; },
                  title: function (r) {
                      return (r.name || window._t('(내역에 이름 칸이 없는 구분자입니다)', '(no name field in this rule)'))
                           + '\n\n' + window._t('내역', 'Desc') + ': ' + (r.desc || '')
                           + '\n' + window._t('자재그룹', 'Group') + ': ' + (r.group || '')
                           + ' · ' + window._t('단계', 'Lv') + ' ' + (r.level || '');
                  } },
                //  ⚠️ 내역을 **보이는 칸으로** 유지한다 — 이름 칸이 종류에 따라 제조사이거나
                //     ALV 가 자른 조각일 수 있어서, 이름만 보여주면 그게 조용한 오답이 된다.
                { label: function () { return window._t('내역(SAP)', 'Desc (SAP)'); }, get: function (r) { return r.desc || ''; },
                  title: function (r) { return r.desc || ''; } },
                { label: function () { return window._t('자재코드', 'Material'); }, w: '76px', get: function (r) { return r.code || ''; },
                  title: function (r) { return (r.code || '') + ' · ' + (r.group || ''); } },
                { label: function () { return window._t('수량', 'Qty'); }, w: '60px', get: function (r) { return (r.qty || '') + (r.unit ? ' ' + r.unit : ''); },
                  title: function (r) { return window._t('단계', 'Level') + ' ' + (r.level || ''); } }
            ],
            header: function (r) {
                return (r.name || r.code || '') + ' — ' + window._t('무엇을 할까요?', 'What would you like to do?');
            },
            menu: function (r) {
                var t = window._t;
                window._qaBomPartStore = window._qaBomPartStore || {};
                window._qaBomPartStore[r.code] = r;      // 칩이 쓸 원본 행(종류·내역이 값에 안 실린다)
                var out = [];
                //  📄 사양서는 그 종류에 PARTS 폴더가 있을 때만(js/56 `_bomPartNasFolders`).
                if (r.name && window._bomPartNasFolders && window._bomPartNasFolders(r.kind).length) {
                    out.push({ label: '📄 ' + t('NAS 사양서', 'NAS spec sheet'), value: '__bomPartSpec__' + r.code });
                }
                //  ⚠️ **라벨만** 번역한다 — value 는 한국어 명령 그대로다. 이건 사람이 읽는 글이
                //     아니라 기존 조회 블록이 받는 **명령어**이고, 그 블록의 어휘 카탈로그가
                //     `사용처`·`가격`이다(영어로 옮기면 `where-used` 와 안 맞아 조용히 샌다).
                out.push({ label: '🔄 ' + t('이 부품 사용처', 'Where used'), value: r.code + ' 사용처 조회해줘', style: 'sap' });
                out.push({ label: '💰 ' + t('가격 확인', 'Price'), value: r.code + ' 가격 확인해줘', style: 'sap' });
                out.push({ label: '🏭 ' + t('SAP 자재 메뉴', 'SAP material menu'), value: '__sapPickMat__' + r.code, style: 'sap' });
                if (r.name) {
                    out.push({ label: '📒 ' + t('Project list 에서 찾기', 'Find in Project list'), value: '__bomPartPl__' + r.code });
                    out.push({ label: '📋 ' + t('이름 복사', 'Copy name'), value: '__bomPartCopy__' + r.code });
                }
                return out;
            }
        },
        board: {
            cols: [
                { label: '게시판', w: '116px', get: function (r) { return r.boardName || ''; } },
                { label: '제목', get: function (r) { return r.title || ''; } },
                { label: '작성자', w: '72px', get: function (r) { return r.writer || ''; } },
                { label: '날짜', w: '84px', get: function (r) { return (r.createdAt || '').slice(0, 10); } }
            ],
            header: function (r) { return (r.title || '') + ' — ' + window._t('무엇을 할까요?', 'What would you like to do?'); },
            menu: function (r) {
                return [{ label: '📰 ' + window._t('본문 보기', 'View post'), value: '__gwBoardRead__' + r.boardId + ':' + r.id }];
            }
        },
        // 🪐 [2026-11-18 사용자 요청 "구현 가능한 칩 버튼도 검토해서 생성해줘"] JIRA 이슈 목록도
        //    메일/전자결재와 같은 행 클릭 칩 표로 — AI가 글로 풀어쓴 번호와 달리 이 표의 번호는
        //    **코드가 정하므로** "5번"이라는 말이 항상 정확히 같은 행을 가리킨다(js/04h
        //    `_ganttQaResolveTurnRowRef`가 이 번호로 턴+행 참조를 푼다). 칩은 전부 **이미 있는**
        //    경로만 다시 쓴다(새 백엔드 없음) — 간트 등록은 이 세션에서 만든 `_jiraRegisterAsTask`,
        //    나머지는 메일 칩(`__gwMail*`)이 쓰는 "자연어로 채워 다시 보내기" 패턴 그대로.
        jira: {
            cols: [
                { label: 'Key', w: '72px', get: function (r) { return r.key || ''; } },
                { label: function () { return window._t('요약', 'Summary'); }, get: function (r) { return r.summary || ''; } },
                { label: function () { return window._t('상태', 'Status'); }, w: '68px', get: function (r) { return r.status || ''; } },
                { label: function () { return window._t('담당자', 'Assignee'); }, w: '66px', get: function (r) { return r.assignee || ''; },
                  title: function (r) { return (r.assignee || '') + (r.priority ? ' · ' + r.priority : ''); } }
            ],
            header: function (r) {
                return (r.key ? r.key + ' ' : '') + (r.summary || '') + ' — ' + window._t('무엇을 할까요?', 'What would you like to do?');
            },
            // 💬 번호 참조("A8 대화 5번")로 이 행을 가리킬 때 AI/쓰기 흐름에 넘길 구체적인 문장
            //    — 실제 필드만 쓴다(지어내지 않는다).
            describe: function (r) {
                var bits = [r.key || ''];
                if (r.summary) bits.push(r.summary);
                if (r.status) bits.push(window._t('상태: ', 'status: ') + r.status);
                if (r.assignee) bits.push(window._t('담당: ', 'assignee: ') + r.assignee);
                return 'JIRA ' + bits.join(' · ');
            },
            menu: function (r) {
                var t = window._t;
                window._qaJiraRowStore = window._qaJiraRowStore || {};
                window._qaJiraRowStore[r.key] = r;      // 칩이 쓸 원본 행(설명·URL이 값에 안 실린다)
                var out = [
                    { label: '📜 ' + t('상세 보기', 'View detail'), value: '__jiraDetail__' + r.key },
                    { label: '📋 ' + t('간트 업무 등록', 'Add as gantt task'), value: '__jiraTask__' + r.key }
                ];
                if (r.url) out.push({ label: '🔗 ' + t('JIRA에서 열기', 'Open in JIRA'), value: '__jiraOpen__' + r.key });
                // ⚠️ 받는 사람이 없으면 메일을 못 쓴다 — 할 수 없는 칩을 보여주지 않는다(메일
                //    kind 의 "답장" 칩과 같은 원칙).
                if (r.assignee) out.push({ label: '✉️ ' + t('메일 발송', 'Send mail'), value: '__jiraMail__' + r.key });
                out.push({ label: '📅 ' + t('일정 등록', 'To calendar'), value: '__jiraCal__' + r.key });
                out.push({ label: '💬 ' + t('텔레그램으로', 'To Telegram'), value: '__jiraTg__' + r.key });
                out.push({ label: '🤖 ' + t('요약·조치 제안', 'Summarize'), value: '__jiraAsk__' + r.key });
                return out;
            }
        }
    };

    // 도구 id → kind.
    //  📧 [2026-11-02] 메일(gw_mail)이 들어왔다. 예전 주석은 "메일은 단건 상세 도구가 없어
    //     칩으로 할 다음 동작이 없다"였는데, 그 사이 텔레그램 전송·SAP 자재 메뉴·간트 추가·
    //     메일 발송이 생겨 **연결할 곳이 7~8개**가 됐다(gwmail kind 참고). 상세 조회는 여전히
    //     안 한다 — 목록의 preview 로만 움직인다.
    //  인사관리(insa_menus/insa_screen)는 그대로 뺀다 — 결과가 행 목록이 아니라 메뉴/화면
    //  텍스트라 이 "행+칩" 모양 자체가 안 맞는다.
    window.QA_ROW_CHIPS = window.QA_ROW_CHIPS || {
        gw_approval_search: { kind: 'approval' },
        gw_approval_box: { kind: 'approval' },
        gw_board: { kind: 'board' },
        gw_mail: { kind: 'gwmail' },
        sap_goods_receipt_targets: { kind: 'goodsreceipt' },
        // 🪐 [2026-11-18] jira_issue(단건 조회)는 rows 배열이 아니라 이슈 객체 하나를 돌려주므로
        //    (`_qaAttachRowChips`의 `Array.isArray(c.rows)` 가드에 자연히 걸러져) 여기 안 넣는다 —
        //    목록을 돌려주는 도구만 칩 표가 맞다.
        jira_search: { kind: 'jira' },
        jira_project_issues: { kind: 'jira' }
    };

    // 🏭 메일 글자에서 SAP 조회로 이어 줄 번호 후보 — **데이터로 관리**한다(코드에 자릿수를
    //    박지 말 것). 메일 제목/발췌에 섞인 자재번호·구매오더를 집어 SAP 메뉴로 넘긴다.
    //  ⚠️ 날짜(20261102)·전화번호·금액이 섞이지 않게 **앞뒤가 숫자면 제외**하고(js/55에서
    //     "654321이 1654321 안에 걸려 남의 도면을 끌어온" 사고와 같은 가드), 자릿수를 벗어난
    //     긴 숫자는 버린다.
    window.QA_MAIL_SAP_NUMS = window.QA_MAIL_SAP_NUMS || [
        { kind: 'order',    label: '구매오더', re: /(?<![0-9])4[0-9]{9}(?![0-9])/g },
        { kind: 'material', label: '자재',     re: /(?<![0-9])[1-9][0-9]{5,7}(?![0-9])/g }
    ];
    window._qaMailSapNums = function (r) {
        var s = String((r && r.subject) || '') + ' ' + String((r && r.preview) || '');
        var out = [], seen = {};
        (window.QA_MAIL_SAP_NUMS || []).forEach(function (p) {
            var re = new RegExp(p.re.source, 'g'), m;
            while ((m = re.exec(s)) !== null) {
                var v = m[0];
                // 날짜로 읽히는 8자리(20261102 등)는 자재번호가 아니다
                if (/^20[0-9]{6}$/.test(v)) continue;
                if (seen[v]) continue;
                seen[v] = 1;
                out.push({ num: v, kind: p.kind, label: p.label });
                if (out.length >= 8) return;
            }
        });
        return out;
    };


    // ── 호출 기록 (Phase 10 학습 신호) ───────────────────────────────
    // 조용히 삼키지 않는다 — 어떤 질문이 어떤 도구로 갔고 성공했는지 남겨야
    // "AI가 엉뚱한 도구를 고른다"를 나중에 시그니처로 묶을 수 있다(CLAUDE.md 1·3·6).
    var LOG_KEY = 'gantt_qa_tool_log_v1';
    var LOG_MAX = 300;

    window._qaLogToolCall = function (question, r) {
        try {
            var arr = JSON.parse(localStorage.getItem(LOG_KEY) || '[]');
            arr.push({ t: Date.now(), q: String(question || '').slice(0, 200),
                       id: r.id, args: r.args || {}, ok: !!r.ok,
                       count: (r.count === undefined ? null : r.count),
                       msg: String(r.message || '').slice(0, 160) });
            if (arr.length > LOG_MAX) arr = arr.slice(-LOG_MAX);
            localStorage.setItem(LOG_KEY, JSON.stringify(arr));
        } catch (e) { /* 저장 실패가 조회를 막으면 안 된다 */ }
        if (!r.ok && window._issueLog) {
            try {
                window._issueLog({ kind: 'qa_tool_fail', tool: r.id,
                                   args: r.args || {}, message: r.message || '',
                                   question: String(question || '').slice(0, 200) });
            } catch (e) { /* 수집기 없거나 꺼져 있을 수 있다 */ }
        }
    };

    window._qaToolLogRead = function () {
        try { return JSON.parse(localStorage.getItem(LOG_KEY) || '[]'); } catch (e) { return []; }
    };

    // 새 localStorage 저장소는 정리 규칙에 등록한다(docs/mail-pipeline.md)
    if (window.STORAGE_REGISTRY && !window.STORAGE_REGISTRY[LOG_KEY]) {
        window.STORAGE_REGISTRY[LOG_KEY] = {
            label: 'AI 문답 도구 호출 로그', keep: LOG_MAX,
            prune: function () {
                try {
                    var a = JSON.parse(localStorage.getItem(LOG_KEY) || '[]');
                    if (a.length > LOG_MAX) localStorage.setItem(LOG_KEY, JSON.stringify(a.slice(-LOG_MAX)));
                } catch (e) {}
            }
        };
    }

    // ── 인자 검증 (AI가 준 값을 그대로 URL에 싣지 않는다) ────────────
    var DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

    window._qaValidateToolArgs = function (tool, raw) {
        var args = {}, notes = [];
        var given = (raw && typeof raw === 'object') ? raw : {};
        // 스키마에 없는 키는 버린다 — AI가 limit=9999, path=... 같은 걸 끼워 넣어도 통하지 않는다
        Object.keys(given).forEach(function (k) {
            var known = (tool.params || []).some(function (p) { return p.name === k; });
            if (!known) notes.push('무시된 인자: ' + k);
        });
        // 값이 규격을 벗어나면 **기본값으로 떨어뜨린다** — 인자를 통째로 빼면
        // 서버 기본값이 적용돼 "사용자가 말한 것과 다른 조회"가 조용히 일어난다.
        var reject = function (name, why) {
            notes.push(why);
            var pp = (tool.params || []).find(function (x) { return x.name === name; });
            if (pp && pp.def !== undefined) args[name] = pp.def;
        };
        for (var i = 0; i < (tool.params || []).length; i++) {
            var p = tool.params[i];
            var v = given[p.name];
            if (v === undefined || v === null || v === '') {
                if (p.req) return { error: '필수 인자 누락: ' + p.name };
                if (p.def !== undefined) args[p.name] = p.def;
                continue;
            }
            if (p.type === 'date') {
                var s = String(v).trim();
                if (!DATE_RE.test(s)) { reject(p.name, '날짜 형식이 아니라 무시: ' + p.name + '=' + s); continue; }
                args[p.name] = s;
            } else if (p.type === 'int') {
                var n = parseInt(String(v).replace(/[^0-9-]/g, ''), 10);
                if (isNaN(n)) { reject(p.name, '숫자가 아니라 무시: ' + p.name); continue; }
                if (p.min !== undefined && n < p.min) n = p.min;
                if (p.max !== undefined && n > p.max) n = p.max;   // 상한은 조용히 깎는다(과다 조회 방지)
                args[p.name] = n;
            } else if (p.type === 'bool') {
                args[p.name] = (v === true || v === 1 || /^(1|true|yes|y|on)$/i.test(String(v))) ? 1 : 0;
                if (!args[p.name]) delete args[p.name];
            } else if (p.type === 'enum') {
                var hit = (p.enum || []).find(function (e) { return String(e).toLowerCase() === String(v).trim().toLowerCase(); });
                if (!hit) { reject(p.name, '허용값이 아니라 무시: ' + p.name + '=' + v); continue; }
                args[p.name] = hit;
            } else {
                var t = String(v).trim().slice(0, p.max || 100);
                if (t) args[p.name] = t;
            }
        }
        return { args: args, notes: notes };
    };

    // ── 도구 실행 ────────────────────────────────────────────────────
    window._qaToolById = function (id) {
        return (window.QA_TOOLS || []).find(function (t) { return t.id === String(id || '').trim(); }) || null;
    };

    /** 인자 `from` 검사 — 걸리면 실패 결과(AI 에게 되먹일 사유), 통과면 null. 값은 그 조회 도구 결과 JSON 에 숫자/글자 그대로 있어야 한다. */
    window._qaFromArgCheck = function (tool, args, steps, question) {
        if (!tool || !args) return null;
        var ps = (tool.params || []).filter(function (p) { return p.from && args[p.name] !== undefined && args[p.name] !== ''; });
        for (var i = 0; i < ps.length; i++) {
            var p = ps[i], val = String(args[p.name]).trim();
            var src = (steps || []).filter(function (s) { return s && s.ok && s.id === p.from; });
            var seen = src.some(function (s) {
                var found = false;
                (function walk(x, d) {
                    if (found || d > 6 || x == null) return;
                    if (typeof x === 'object') { Object.keys(x).forEach(function (k) { walk(x[k], d + 1); }); return; }
                    if (String(x).trim() === val) found = true;
                })(s.rows, 0);
                return found;
            });
            // 사용자가 번호를 직접 적었으면(게시물 주소를 붙여 넣은 경우) 지어낸 값이 아니다 — 한두 자리는 우연히 겹쳐서 뺀다
            if (!seen && val.length >= 3 && String(question || '').split(/[^0-9A-Za-z]+/).indexOf(val) >= 0) seen = true;
            if (!seen) return { ok: false, id: tool.id, args: args,
                message: p.name + '=' + val + ' 은(는) 이번에 ' + p.from + ' 로 확인한 값이 아니다 — 지어내지 말고 먼저 '
                       + p.from + ' 를 불러 실제 값을 고르라. 사용자가 그 기능을 말한 게 아니면 이 도구를 쓰지 말라.' };
        }
        return null;
    };

    // ✏️ [2026-12-08 이슈 장부] AI 가 이 서버에 없는 JQL 값을 지어내 400 으로 끝나던 것("status != Done" — 이 JIRA 엔 Done 상태가 없다).
    //    뜻이 같은 표준 JQL 로 **결정론** 치환한다. 규칙은 데이터(인자 `rewrite` 가 이 목록 이름을 가리킨다), 바꾼 사실은 notes 로 AI 에게 알린다.
    window.QA_JQL_REWRITES = window.QA_JQL_REWRITES || [
        { re: /\bstatus\s*(?:!=\s*["']?(?:Done|완료)["']?|not\s+in\s*\(\s*["']?(?:Done|완료)["']?\s*\))/gi, to: 'resolution is EMPTY', note: 'status != Done → resolution is EMPTY(이 JIRA 엔 Done 상태가 없다)' },
        { re: /\bstatus\s*(?:=\s*["']?(?:Done|완료)["']?|in\s*\(\s*["']?(?:Done|완료)["']?\s*\))/gi, to: 'resolution is not EMPTY', note: 'status = Done → resolution is not EMPTY(이 JIRA 엔 Done 상태가 없다)' },
        // 🚧 [2026-12-09 자동 신호] AI 가 priority 를 이름(Blocker·Critical)으로 쓰면 이 JIRA 는 400 — 번호로 바꾼다.
        //    priority 조건 안의 이름만(검색어 text ~ "blocker" 는 안 건드림). 번호는 2026-12-08 실제 JIRA 로 확인(1=Blocker·2=Critical).
        { re: /(\bpriority\s*(?:!=|=|not\s+in\s*\(|in\s*\()[^)\n]*?)["']?Blocker["']?/gi, to: function (m, pre) { return pre + '1'; }, note: 'priority Blocker → 1(이 JIRA 우선순위는 번호다)' },
        { re: /(\bpriority\s*(?:!=|=|not\s+in\s*\(|in\s*\()[^)\n]*?)["']?Critical["']?/gi, to: function (m, pre) { return pre + '2'; }, note: 'priority Critical → 2(이 JIRA 우선순위는 번호다)' }
    ];
    window._qaApplyArgRewrites = function (tool, v) {
        (tool && tool.params || []).forEach(function (p) {
            var list = p.rewrite && window[p.rewrite], val = v && v.args && v.args[p.name];
            if (!Array.isArray(list) || typeof val !== 'string') return;
            list.forEach(function (r) {
                var nv = val.replace(r.re, r.to);
                if (nv !== val) { val = nv; (v.notes = v.notes || []).push(p.name + ': ' + r.note); }
            });
            v.args[p.name] = val;
        });
        return v;
    };

    window._qaRunTool = async function (id, rawArgs) {
        var tool = window._qaToolById(id);
        if (!tool) {
            // 💡 [2026-10-21] AI가 **쓰기 도구를 [[TOOL:]]로** 부르는 일이 잦다(실측). 그때 "없는 도구"라고만
            //    하면 다음 턴에도 같은 실수를 반복한다 — 어느 태그를 써야 하는지 알려 준다.
            var w = window._qaWriteToolById && window._qaWriteToolById(id);
            if (w) {
                return { ok: false, id: id,
                         message: '이건 실행(쓰기) 도구다 — 조회 태그 [[TOOL:]]로는 부를 수 없다. '
                                + '필요하면 [[WRITE:' + id + ' {...}]] 로 초안을 내라(사람 확인 뒤 실행된다).' };
            }
            return { ok: false, id: id, message: '없는 도구입니다: ' + id };
        }
        // 🔒 읽기 전용 가드 — 쓰기 도구는 이 루프로 절대 실행하지 않는다
        if (tool.mode !== 'read') return { ok: false, id: id, message: '읽기 전용 루프에서는 실행할 수 없는 도구입니다: ' + id };
        if (!tool.local && String(tool.path || '').charAt(0) !== '/') return { ok: false, id: id, message: '도구 경로가 잘못됐습니다.' };

        var v = window._qaValidateToolArgs(tool, rawArgs);
        if (v.error) return { ok: false, id: id, message: v.error };
        window._qaApplyArgRewrites(tool, v);

        // 🗂 로컬 카탈로그 도구 — 앱이 이미 들고 있는 데이터라 네트워크를 안 탄다.
        //    함수 이름은 **레지스트리(데이터)에만** 있다. AI가 임의 전역 함수를 부를 수는 없다.
        if (tool.local) {
            var fn = window[tool.local];
            if (typeof fn !== 'function') {
                // 조용히 빈 결과를 주지 않는다 — 스크립트가 안 실린 건 "데이터가 없다"와 다른 일이다.
                return { ok: false, id: id, args: v.args, notes: v.notes,
                         message: '로컬 도구가 로드되지 않았습니다: ' + tool.local };
            }
            try {
                var ld = await fn(v.args);
                var lrows = tool.pick ? ((ld || {})[tool.pick] || []) : ld;
                _qaDropDupIds(lrows);
                // 🔑 [2026-12-11 실측] "JIRA GABJO 이슈 중 열린 것" — 연결된 다른 JIRA 프로젝트(GABJQ) 이슈가 섞였다. 질문에 키 접두어가 있으면 그 프로젝트 이슈만
                if (Array.isArray(lrows) && lrows.length && /jira/.test(id)) {
                    var kp = (String((v.args && v.args.q) || '').toUpperCase().match(/\b[A-Z][A-Z0-9]{2,9}\b(?!-\d)/g) || []).filter(function (p) { return lrows.some(function (r) { return r && String(r.key || '').indexOf(p + '-') === 0; }); });
                    if (kp.length) { lrows = lrows.filter(function (r) { return kp.some(function (p) { return String((r && r.key) || '').indexOf(p + '-') === 0; }); }); if (tool.pick && ld) ld[tool.pick] = lrows; }
                }
                return { ok: true, id: id, args: v.args, notes: v.notes, data: ld, rows: lrows,
                         count: Array.isArray(lrows) ? lrows.length : null };
            } catch (e2) {
                return { ok: false, id: id, args: v.args, notes: v.notes,
                         message: (e2 && e2.message) ? e2.message : String(e2) };
            }
        }

        // 📮 보낸편지함을 낱말로 찾으면 서버는 모든 편지함을 뒤진다. 아웃룩으로 보낸 메일은 보낸편지함에 없고 받은편지함에 사본만 있다(2026-12-29 실측) → 보낸 사람이 나인 것만 남긴다
        var sent9 = id === 'gw_mail' && v.args.folder === 'Sent' && v.args.keyword;
        var qs = Object.keys(v.args).map(function (k) {
            return encodeURIComponent(k) + '=' + encodeURIComponent(v.args[k]);
        }).join('&');
        var url = BACKEND + tool.path + (qs ? '?' + qs : '');

        try {
            var res = window._withTimeout
                ? await window._withTimeout(/^\/jira\//.test(tool.path) && window._qaJFetch9 ? window._qaJFetch9(url) : fetch(url), 120000, '도구 호출 시간 초과: ' + id)
                : await fetch(url);
            var d = await res.json();
            if (!d || d.ok === false) {
                return { ok: false, id: id, args: v.args, notes: v.notes, message: (d && d.message) || ('HTTP ' + res.status) };
            }
            if (id === 'gw_mail' && window._isPrivMail && Array.isArray(d.mails)) { var pvN = d.mails.length; d.mails = d.mails.filter(function (m) { return !window._isPrivMail(m && m.subject); }); if (d.mails.length < pvN) d.privateHidden = pvN - d.mails.length; }   // 🔒 개인 메일은 AI 에 넘기지 않는다
            var rows = tool.pick ? (d[tool.pick] || []) : d;
            if (sent9 && Array.isArray(rows)) { var me8 = String(window._appUserKey || window._nasAccount || '').toLowerCase(); rows = rows.filter(function (x) { return x && (x.folder === 'Sent' || (me8 && String(x.from || '').toLowerCase().indexOf(me8 + '@') >= 0)); }); }
            _qaDropDupIds(rows);
            // [2026-12-14 실측] 결재 문서 검색 결과의 상태가 'INPROGRESS' 영문 코드 그대로 답에 나왔다 — 그룹웨어 상태 코드를 우리말로
            if (/^gw_approval/.test(id) && Array.isArray(rows)) {
                var APV_ST = { INPROGRESS: '진행중', COMPLETE: '완료', COMPLETED: '완료', RETURN: '반려', RETURNED: '반려', REJECT: '반려', TEMPSAVE: '임시저장', DRAFT: '기안', HOLD: '보류', CANCEL: '취소', WAIT: '대기' };
                rows.forEach(function (r) { if (r && typeof r.status === 'string' && APV_ST[r.status.toUpperCase()]) r.status = APV_ST[r.status.toUpperCase()]; });
            }
            return { ok: true, id: id, args: v.args, notes: v.notes, data: d, rows: rows,
                     count: Array.isArray(rows) ? rows.length : null };
        } catch (e) {
            return { ok: false, id: id, args: v.args, notes: v.notes, message: (e && e.message) ? e.message : String(e) };
        }
    };

    // 🔢 [2026-12-11 실측] JIRA 결과에 priority(이름)와 priorityId(번호)가 같이 실려, 같은 질문이 한 번은 'Critical' 한 번은 '우선순위: 2' 로 나왔다 —
    //    이름이 있으면 번호 칸은 AI 에 안 보낸다(이름이 사람이 읽는 값)
    function _qaDropDupIds(rows) {
        if (!Array.isArray(rows)) return;
        rows.forEach(function (r) { if (r && typeof r === 'object') ['priority', 'status', 'issuetype', 'resolution'].forEach(function (k) { if (r[k] && r[k + 'Id'] != null) delete r[k + 'Id']; }); });
    }
    // 📚 [2026-12-14 실측] "PARTS 라이브러리에 등록된 패널 중 32인치" 가 Project list(제품 목록)로 답했다 — 팀 공용 부품 라이브러리를 읽는다(읽기만)
    var _PARTS_LIB_KINDS = { panel: /패널|panel|lcd|lcm/i, adbd: /ad\s*b|a\/d|스케일러|scaler|ad보드|에이디/i, convbd: /컨버터|converter|conv/i,
                            touchctrl: /터치\s*(컨트롤|ic|칩)|touch\s*c/i, tspglass: /tsp|글라스|유리|glass|터치\s*센서/i };
    // 🔤 [2026-12-22 실측] "AD BD 라이브러리에 리얼텍 스케일러 쓰는 보드" — 라이브러리는 영문(Realtek)이라 한글 업체·부품 이름이 0건으로 빠졌다. 한글 → 영문 표기(데이터)
    window.QA_PART_WORD_ALIAS = window.QA_PART_WORD_ALIAS || { '리얼텍': ['realtek', 'rtd'], '미디어텍': ['mediatek', 'mst9', 'tsum'], '엠스타': ['mstar', 'mst9', 'tsum'], '노바텍': 'novatek', '하이딥': 'hideep', '일리텍': 'ilitek', '이티아이': 'eeti',
        '시냅틱스': 'synaptics', '파라데이': 'faraday', '패러데이': 'faraday', '스케일러': 'scaler', '컨버터': 'converter', '엘지': 'lg', '삼성': 'samsung', '이노룩스': 'innolux',
        '비오이': 'boe', '에이유오': 'auo', '샤프': 'sharp', '티안마': 'tianma', '씨에스오티': 'csot', '하이맥스': 'himax', '실리콘웍스': 'silicon works', '터치': 'touch' };
    window._qaPartsLibrary = async function (args) {
        var q = String((args && args.q) || ''), kind = String((args && args.kind) || '');
        if (!kind) Object.keys(_PARTS_LIB_KINDS).some(function (k) { if (_PARTS_LIB_KINDS[k].test(q)) { kind = k; return true; } return false; });
        kind = kind || 'panel';
        var list = kind === 'panel' ? (((await window.loadPanelLibrary()) || {}).panels || []) : (((await window.loadElecPartLibrary(kind)) || {}).items || []);
        if (!list.length) return { rows: [], summary: '부품 라이브러리(' + kind + ')를 읽지 못했거나 비어 있다.' };
        var inch = /(\d{1,2}(?:\.\d)?)\s*(인치|inch|"|”|형)/i.exec(q), want = inch ? parseFloat(inch[1]) : null;
        var words = q.replace(/(\d{1,2}(?:\.\d)?)\s*(인치|inch|"|”|형)/ig, ' ').replace(/PARTS|라이브러리|등록된|중|뭐|있어|알려줘|목록|보여줘|패널|부품|제품|모델|\?/gi, ' ').split(/\s+/).filter(function (w) { return w.length >= 2; });
        // 어느 항목에도 없는 말('AD보드'·'쓰는'·'거')은 빼고 걸리는 말끼리만(빠진 말은 요약에 밝힌다)
        var hayAll = list.map(function (x) { return JSON.stringify(x).toLowerCase(); }), droppedW = [];
        var AL = window.QA_PART_WORD_ALIAS || {}, alt = function (w) { var lw = w.toLowerCase().replace(/(을|를|이|가|은|는|의|로|으로|에서|에)$/, ''); var o = [lw]; Object.keys(AL).forEach(function (k) { if (lw.indexOf(k) === 0 && AL[k]) o = o.concat(AL[k]); }); return o; };   // 값은 글자 하나 또는 목록(칩 이름 접두어 RTD·MST9 …)
        var has = function (h, w) { return alt(w).some(function (a) { return h.indexOf(a) >= 0; }); };
        words = words.filter(function (w) { var ok = hayAll.some(function (h) { return has(h, w); }); if (!ok) droppedW.push(w); return ok; });
        var rows = list.map(function (x) {
            var sp = x.specs || {}, size = parseFloat(String(sp['Diagonal Size'] || '').replace(/[^0-9.]/g, '')) || null;
            return { 이름: x.model || sp['Part Name'] || '', 제조사: x.brand || sp['Panel Brand'] || sp.Brand || '', 크기: sp['Diagonal Size'] || '', 해상도: sp['Dot Resolution'] || sp['Max/Native Resolution'] || '',
                     품목코드: (sp['Item Code'] && sp['Item Code'] !== '-') ? sp['Item Code'] : '', 휘도: sp['Brightness (Min/Typ) (cd/m²)'] || '', 설명: String(sp['Item Description'] || '').slice(0, 60),
                     _size: size, _hay: JSON.stringify(x).toLowerCase() };
        }).filter(function (r) {
            if (want != null && (r._size == null || Math.abs(r._size - want) > 0.6)) return false;
            return words.every(function (w) { return has(r._hay, w); });
        }).map(function (r) { delete r._size; delete r._hay; return r; });
        return { rows: rows.slice(0, 60), summary: '팀 공용 부품 라이브러리(PARTS ▸ ' + kind + ') ' + list.length + '개 중 ' + rows.length + '개' + (want != null ? ' (' + want + '인치 ±0.6)' : '') + (rows.length > 60 ? ' — 앞 60개만' : '') + (words.length ? ' · 찾은 말: ' + words.join(', ') : '') + (droppedW.length ? ' · 라이브러리에 없는 말이라 뺌: ' + droppedW.join(', ') : '') };
    };

    // 📢 공지 예약 규칙 읽기(백엔드 /schedule, 읽기만)
    window._qaNoticeRules = async function () {
        var B = (typeof MAIL_SERVER !== 'undefined' && MAIL_SERVER) || 'http://127.0.0.1:5000';
        var r = await fetch(B + '/schedule', { signal: AbortSignal.timeout(5000) });
        if (r.status === 404) throw new Error('백엔드가 구버전이라 공지 예약 규칙을 읽을 수 없습니다');
        var d = await r.json();
        var sw = null; try { var r2 = await fetch(B + '/schedule/switch', { signal: AbortSignal.timeout(3000) }); if (r2.ok) sw = await r2.json(); } catch (e) { sw = null; }
        var rules = ((d && d.rules) || []).map(function (x) {
            return { 켜짐: x.enabled ? '켜짐' : '꺼짐', 메시지: String(x.message || '').split('\n')[0].slice(0, 80),
                     기간: (x.startDate || '') + (x.endDate ? '~' + x.endDate : ''), 시각: (x.hourStart || '') + (x.hourEnd && x.hourEnd !== x.hourStart ? '~' + x.hourEnd : ''),
                     반복: x.dateMode === 'weekday' ? '요일 ' + (x.weekdays || []).join(',') : (x.dayInterval > 1 ? x.dayInterval + '일마다' : '매일'),
                     받는사람: (x.recipients || []).length + '명', 마지막발송: x.lastFiredAt || '없음' };
        });
        var onOff = function (v) { return v ? 'ON' : 'OFF'; };
        return { rules: rules, switch: sw ? '스위치(OFF 인 종류는 예약이 있어도 안 나감) — 간트 알람 ' + onOff(sw.gantt) + ' · 업무 알람 ' + onOff(sw.task) + ' · 공지 메일 ' + onOff(sw.notice) : '스위치 상태 모름' };
    };

    // ── 프롬프트에 실을 도구 설명 ────────────────────────────────────
    window._qaToolsSpec = function () {
        var lines = [];
        (window.QA_TOOLS || []).forEach(function (t) {
            if (t.mode !== 'read') return;
            var ps = (t.params || []).map(function (p) {
                var d = p.name + '(' + p.type + (p.req ? ', 필수' : '') + (p.enum ? ': ' + p.enum.join('|') : '') + ')';
                return d + ' — ' + p.desc;
            });
            lines.push('- `' + t.id + '` : ' + t.title + ' — ' + t.desc);
            if (ps.length) lines.push('    인자: ' + ps.join(' / '));
            else lines.push('    인자: 없음');
        });
        return lines.join('\n');
    };

    // 오늘 날짜를 같이 줘야 "오늘/어제/지난주"를 날짜로 바꿀 수 있다
    function todayStr() {
        var d = new Date();
        var p = function (n) { return (n < 10 ? '0' : '') + n; };
        return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
    }

    var DOW = ['일', '월', '화', '수', '목', '금', '토'];

    // 📅 [2026-12-07 실측] "JIRA 이번 주 새 이슈" 에 AI 가 이번 주 시작을 12-01(지난주 화)로 잡았다 — 오늘만 주고
    //    주·달 경계는 AI 가 셈하게 둔 탓. 코드가 계산해 같이 준다(주는 월~일, js/99·js/62 와 같다).
    function periodLine() {
        var p = function (n) { return (n < 10 ? '0' : '') + n; };
        var f = function (d) { return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()); };
        var t = new Date(); t.setHours(0, 0, 0, 0);
        var mon = new Date(t); mon.setDate(t.getDate() - ((t.getDay() + 6) % 7));
        var add = function (d, n) { var x = new Date(d); x.setDate(x.getDate() + n); return x; };
        var m1 = new Date(t.getFullYear(), t.getMonth(), 1), m2 = new Date(t.getFullYear(), t.getMonth() + 1, 0);
        var pm1 = new Date(t.getFullYear(), t.getMonth() - 1, 1), pm2 = new Date(t.getFullYear(), t.getMonth(), 0);
        return '[기간] 어제 ' + f(add(t, -1)) + ' · 이번 주 ' + f(mon) + '~' + f(add(mon, 6))
            + ' · 지난주 ' + f(add(mon, -7)) + '~' + f(add(mon, -1)) + ' · 다음 주 ' + f(add(mon, 7)) + '~' + f(add(mon, 13))
            + ' · 이번 달 ' + f(m1) + '~' + f(m2) + ' · 지난달 ' + f(pm1) + '~' + f(pm2)
            + ' (주는 월요일 시작~일요일. 기간 말은 이 날짜를 그대로 써라. 요일을 스스로 계산하지 말고 도구 결과의 요일만 써라)';
    }

    window._qaToolPlanPrompt = function (question, priorHistory) {
        var hist = (priorHistory || []).slice(-4).map(function (m) {
            return (m.role === 'user' ? '사용자: ' : 'AI: ') + String(m.text || '').slice(0, 300);
        }).join('\n');
        return '너는 사내 업무 앱의 질문 라우터다. 아래 **조회 도구**로 사내 시스템에서 실제 데이터를 가져올 수 있다.\n\n'
            + '[오늘] ' + todayStr() + '(' + DOW[new Date().getDay()] + ')\n' + periodLine() + '\n\n'
            + '[쓸 수 있는 도구]\n' + window._qaToolsSpec() + '\n\n'
            + (hist ? '[최근 대화]\n' + hist + '\n\n' : '')
            + '[사용자 질문]\n' + question + '\n\n'
            + '판단: 이 질문이 위 도구로 **실제 데이터를 가져와야** 답할 수 있는 것인가?\n'
            + '- 그렇다면 다른 말 없이 호출만 출력하라. 형식은 정확히: [[TOOL:도구id {"인자":"값"}]]\n'
            + '  · 한 번에 여러 개를 줄 바꿔 쓸 수 있다(최대 3개).\n'
            + '  · 기간 표현은 **날짜로 바꿔서** 넣어라. "오늘"이면 from과 to를 모두 ' + todayStr() + '로,\n'
            + '    "어제"면 둘 다 전날로, "지난주"면 지난 월요일~일요일로 계산해 넣는다.\n'
            + '  · 인자 이름과 허용값은 위 목록에 있는 것만 쓴다. 모르면 생략해라(기본값이 쓰인다).\n'
            + '- 사내 데이터가 필요 없는 질문(일반 지식, 계산, 이미 대화에 있는 내용)이면\n'
            + '  다른 말 없이 정확히 이 한 줄만 출력: [[NO_TOOL]]\n'
            + '- 설명·인사·사과를 붙이지 마라. 위 두 형식 중 하나만 출력한다.';
    };

    // `[[TOOL:id {json}]]` 파싱 — 모델이 코드블록/따옴표를 섞어 내도 견디게
    var TOOL_RE = /\[\[\s*TOOL\s*:\s*([A-Za-z0-9_]+)\s*(\{[\s\S]*?\})?\s*\]\]/g;

    window._qaParseToolCalls = function (text) {
        var out = [], m;
        TOOL_RE.lastIndex = 0;
        while ((m = TOOL_RE.exec(String(text || '')))) {
            var args = {};
            if (m[2]) {
                try { args = JSON.parse(m[2]); } catch (e) { args = { __parseError: m[2].slice(0, 120) }; }
            }
            out.push({ id: m[1], args: args });
            if (out.length >= 3) break;          // 한 턴에 3개까지
        }
        return out;
    };

    // ── 결과를 AI에게 되먹일 텍스트로 ────────────────────────────────
    function rowsToText(r, limit) {
        var rows = r.rows;
        if (!Array.isArray(rows)) {
            var cap = r.id === 'gw_approval_read' ? 9000 : 3000;   // 결재 본문 표는 3,000자에서 끊기면 뒤 표(재고·검증)가 안 보인다
            try { return JSON.stringify(rows).slice(0, cap); } catch (e) { return String(rows).slice(0, cap); }
        }
        return rows.slice(0, limit || 60).map(function (x, i) {
            var parts = [];
            // 🐛 [2026-10-26 제보, 2026-10-27 재발] id가 안 보여서 AI가 "일정 삭제해줘"에
            //    eventId를 자리번호(1)로 지어냈다(calendarId:1/eventId:1 — 실제 값과 전혀 다름).
            //    처음엔 id/calendarId/boardId만 하드코딩했는데, 그 뒤 itemId(회의실 예약)에서
            //    **똑같은 사고가 재발했다** — "시드니 회의실"의 실제 itemId=22를 못 보고
            //    AI가 또 1을 지어내 예약 API가 500을 돌려줬다. 특정 키 이름을 계속 추가하는
            //    대신, **"...Id"로 끝나는 키는 전부** 자동으로 보여준다(id류는 계속 늘어난다
            //    — calendarId/boardId/itemId/assetId/eventId/postId/reservationId...).
            // 🪐 [2026-12-07 실측] JIRA 행은 사람이 쓰는 번호가 `key`(GABJO-7)인데 여기엔 숫자 `id` 만 실려
            //    AI 가 "[26747] …" 처럼 아무도 못 찾는 번호로 답했다 → key·상태도 싣는다(앞에 둔다).
            if (x.key) parts.push('key:' + x.key);
            if (x.id !== undefined && x.id !== null && x.id !== '') parts.push('id:' + x.id);
            if (x.docNum) parts.push('문서번호:' + x.docNum);   // 결재 문서 번호(RD3-2612-040) — 없으면 AI 가 내부 id 를 문서번호라 적었다(2026-12-11 실측)
            if (x.status && typeof x.status !== 'object') parts.push('[' + x.status + ']');
            Object.keys(x).sort().forEach(function (k) {
                if (k === 'id' || !/Id$/.test(k)) return;
                if (x[k] === undefined || x[k] === null || x[k] === '') return;
                parts.push(k + ':' + x[k]);
            });
            // [2026-12-11 실측] "이번 달 결재 내가 올린 것" — 결재 행의 날짜 칸(draftedAt)이 안 실려 AI 가 기안함 20건을 다 '이번 달' 이라 했다
            var gotDate = ['at', 'date', 'createdAt', 'draftedAt', 'completedAt', 'receivedAt', 'start', 'dueDate', 'updated', 'created'].some(function (k) { if (x[k]) { parts.push(String(x[k]).slice(0, 16).replace('T', ' ')); return true; } return false; });
            var gotPerson = ['from', 'sender', 'writer', 'drafterName', 'creator', 'reporter'].some(function (k) { if (x[k]) { parts.push(String(x[k])); return true; } return false; });
            var gotCtx = ['boardName', 'folder', 'formName', 'calendar', 'category', 'dept'].some(function (k) { if (x[k]) { parts.push('(' + x[k] + ')'); return true; } return false; });
            var gotTitle = ['subject', 'title', 'name'].some(function (k) { if (x[k]) { parts.push(String(x[k])); return true; } return false; });
            // 🪐 [2026-12-08 실측] "JIRA 이슈 중 담당자 없는 거" — 행 글에 보고자만 실려 AI 가 보고자를 담당자로 답했다 → 담당을 따로 싣는다(비면 '없음')
            if (x.key && Object.prototype.hasOwnProperty.call(x, 'assignee')) parts.push('담당:' + (x.assignee ? String(x.assignee) : '(없음)'));
            if (x.key && x.reporter) parts.push('보고자:' + String(x.reporter));
            if (x.members) parts.push('👤' + x.members);
            if (x.seen === false) parts.push('[안읽음]');
            // 📇 [2026-12-07 실측] 위 그룹에 이름이 걸리면 나머지 칸이 통째로 빠졌다 — 주소록 행은
            //    이름·부서만 넘어가 "박성준 연락처" 에 전화·메일을 못 보여 주고 되물었다. 연락·장소·시간처럼
            //    **답에 그대로 쓰이는 칸**은 늘 싣는다(이름 목록은 데이터 QA_ROW_DETAIL_KEYS).
            var shownDetail = {};
            (window.QA_ROW_DETAIL_KEYS || []).forEach(function (k) {
                var v = x[k];
                if (v === undefined || v === null || v === '' || typeof v === 'object') return;
                shownDetail[k] = 1;
                parts.push(k + ':' + String(v).slice(0, 80));
            });
            // ✍️ [2026-12-07 실측] 결재함의 '진행중' 문서를 AI 가 "내가 결재할 차례" 로 답했다(실제 현재
            //    결재자는 다른 사람). 차례 판정은 코드가 — 현재 결재자에 내 이름이 있을 때만 [내 차례].
            if (x.myTurn === true || x.myTurn === false) {
                // ⏳ 대기함에서 온 행 — 그룹웨어가 이미 판정했다(백엔드 box=todo/todoreception/todoviewer/upcoming)
                parts.push(x.myTurn ? '[내 차례]' : '[결재 예정 — 앞 결재자 진행 중, 아직 내 차례 아님]');
                if (x.currentUsers) parts.push('현재결재자:' + x.currentUsers);
                shownDetail.currentUsers = 1; shownDetail.myTurn = 1;
            } else if (x.currentUsers) {
                var me =(window.getActiveUserName && window.getActiveUserName()) || '';
                var mine = me && String(x.currentUsers).split(/[,\s·]+/).indexOf(me) >= 0;
                parts.push(mine ? '[내 차례]' : '현재결재자:' + x.currentUsers + '(내 차례 아님)');
                shownDetail.currentUsers = 1;
            }
            // 🧩 [2026-10-26, Works 등] 제목/작성자/맥락(위 세 그룹) 중 **사람이 "이게 뭔지" 알 수 있는
            //    것이 하나도 안 걸렸으면** 그 행의 나머지 키를 전부 압축해서 보여준다.
            //    ⚠️ [2026-10-27 실사용 제보] 원래는 "id류 말고 아무것도 안 걸렸을 때만"이었다 —
            //    예약 조회(asset/item/user)처럼 **날짜만** 고정 키에 걸리는 데이터는 이 조건에서
            //    제외돼("뭔가 걸렸다"고 오판) 사람이 "id:100288 — 2026-10-29 00:00"처럼 **어느
            //    방을 누가 예약했는지도 모르는 줄**만 받았다. 날짜 하나 걸린 걸로는 "식별됐다"고
            //    치지 않는다 — 제목/작성자/맥락 중 하나는 있어야 한다.
            if (!gotPerson && !gotCtx && !gotTitle) {
                var known = { id: 1, preview: 1, summary: 1, body: 1, bodyNote: 1 };
                if (gotDate) { ['at', 'date', 'createdAt', 'start', 'dueDate'].forEach(function (k) { known[k] = 1; }); }
                Object.keys(x).forEach(function (k) {
                    if (known[k] || shownDetail[k] || /Id$/.test(k) || x[k] === undefined || x[k] === null || x[k] === '') return;
                    var v = x[k];
                    if (typeof v === 'object') return;      // 배열/객체는 건너뛴다(노이즈)
                    parts.push(k + ':' + String(v).slice(0, 80));
                });
            }
            var head = (i + 1) + '. ' + parts.join(' ');
            var body = x.preview || x.summary || x.body || x.bodyNote || '';
            return body ? head + '\n   ' + String(body).slice(0, 300) : head;
        }).join('\n');
    }

    window._qaToolResultsText = function (results) {
        return results.map(function (r) {
            var t = window._qaToolById(r.id);
            var head = '[' + r.id + (t ? ' — ' + t.title : '') + ' / 인자 '
                + (Object.keys(r.args || {}).length ? JSON.stringify(r.args) : '없음') + ']';
            if (!r.ok) return head + '\n조회 실패: ' + r.message + '\n(실패를 "데이터가 없다"는 뜻으로 단정하지 마라.)';
            var meta = [];
            if (r.count !== null) meta.push(r.count + '건');
            if (r.data && r.data.from) meta.push(r.data.from + (r.data.to ? ' ~ ' + r.data.to : ''));
            if (r.data && r.data.unreadTotal) meta.push('메일함 안읽음 총 ' + r.data.unreadTotal + '건');
            if (r.data && r.data.unclassifiedCount !== undefined) meta.push('미분류 총 ' + r.data.unclassifiedCount + '건');
            if (r.data && r.data.byStatus) meta.push('보관함 상태별 ' + Object.keys(r.data.byStatus).map(function (k) { return k + ' ' + r.data.byStatus[k]; }).join(', ') + ' (전체 ' + r.data.total + ')');
            if (r.data && r.data.written !== undefined) meta.push(r.data.date + ' 일일보고 ' + (r.data.written ? '작성함' : '안 씀') + (r.data.dayType ? '(' + r.data.dayType + ')' : ''));
            // 📅 그 날 보고가 없어 앞 작성일을 실었으면 그 사실을 맨 앞에(아래 줄들이 그 날 것) — 안 적으면 AI 가 "없다" 로만 답했다(실측)
            // 🪐 [2026-12-08 실측] JIRA 목록의 열림·닫힘 개수를 AI 가 직접 세다 틀렸다(11/8 을 10/9 로) — 코드가 센 값을 싣는다
            if (r.data && Array.isArray(r.data.issues) && r.data.issues.length) {
                var stc = {}; r.data.issues.forEach(function (x) { var k = String(x.status || '?'); stc[k] = (stc[k] || 0) + 1; });
                meta.push('상태별(코드가 셈, 이 숫자를 그대로 써라): ' + Object.keys(stc).map(function (k) { return k + ' ' + stc[k]; }).join(' · ') + (r.data.project ? ' · 프로젝트 ' + r.data.project : ''));
            }
            if (r.data && r.data.latestWritten) meta.push('★ 대신 가장 가까운 앞 작성일 ' + r.data.latestWritten.date + '(' + r.data.latestWritten.dow + ') 보고 ' + r.data.latestWritten.count + '건을 아래에 실었다 — "그 날은 없고 ' + r.data.latestWritten.date + ' 보고는 이렇다" 고 그 내용을 보여 줘라');
            // 📄 [2026-12-14 실측] "RD3-2610-039 문서 내용 요약해줘" — 양식이 '신뢰성 시험 의뢰서' 인데 답이 '개발발의서 및 사양 승인 관련 기안' 이라고 지어냈다.
            //    문서 읽기 결과의 양식·제목·번호·상태는 코드가 맨 앞에 적고 그대로 쓰게 한다
            // ⏳ [2026-12-14 실측] "결재 진행 중인 내 기안 중 제일 오래된 거" 가 가장 최근 것(12:47)을 냈다 — 진행 중 문서의 가장 이른·늦은 기안을 코드가 적는다
            if (r.id === 'gw_approval_box' && Array.isArray(r.rows) && r.rows.length) {
                var ing = r.rows.filter(function (x) { return x && x.draftedAt && /진행/.test(String(x.status || '')); })
                    .sort(function (a, b) { return String(a.draftedAt) < String(b.draftedAt) ? -1 : 1; });
                var lbl = function (x) { return (x.docNum || ('id:' + x.id)) + ' ' + String(x.draftedAt).slice(0, 16) + ' "' + String(x.title || '').slice(0, 60) + '"' + (x.currentUsers ? ' (지금 ' + x.currentUsers + ')' : ''); };
                if (ing.length) meta.push('★ 진행 중 ' + ing.length + '건(코드가 기안 시각으로 셈) — 가장 오래된 것: ' + lbl(ing[0]) + (ing.length > 1 ? ' / 가장 최근 것: ' + lbl(ing[ing.length - 1]) : ''));
            }
            if (r.id === 'qa_notice_rules' && r.data && r.data.switch) meta.push('★ ' + r.data.switch + ' (코드가 읽음 — 예약이 켜져 있어도 스위치가 OFF 면 안 나간다고 함께 말하라)');
            if (r.id === 'gw_approval_read' && r.data && r.data.meta) {
                var mt = r.data.meta;
                meta.push('★ 문서 정보(코드가 읽음, 이 값을 그대로 써라 — 양식 이름을 바꾸거나 지어내지 마라): 양식 "' + (mt.formName || '?') + '" · 제목 "' + (mt.title || r.data.subject || '') + '"'
                    + (mt.docNum ? ' · 문서번호 ' + mt.docNum : '') + (mt.status ? ' · 상태 ' + mt.status : '') + (mt.drafterName ? ' · 기안자 ' + mt.drafterName : ''));
            }
            if (r.notes && r.notes.length) meta.push(r.notes.join('; '));
            if (r.count === 0) return head + ' ' + meta.join(' · ') + '\n결과 0건 — 그 기간/조건에 자료가 없다.';
            return head + ' ' + meta.join(' · ') + '\n' + rowsToText(r, 60);
        }).join('\n\n');
    };

    window._qaToolAnswerPrompt = function (question, results) {
        return '아래는 사내 시스템에서 **방금 조회한 실제 데이터**다.\n\n'
            + window._qaToolResultsText(results) + '\n\n'
            + '[사용자 질문]\n' + question + '\n\n'
            + '요청: 위 데이터만 근거로 한국어로 간결하게 답하라.\n'
            // 🎯 [2026-12-10 실측] 'SHUFFLER 4.3 양산 일정 언제야'·'OBSIDIAN 27 샘플 몇 대 보냈어' — 사실만 늘어놓고 묻는 값에 답하는 한 줄이 없었다
            + (/언제|몇|얼마|며칠|when|how\s+(many|much)/i.test(String(question || '')) ? '- 질문이 "언제·몇·얼마·며칠" 을 물으면 **첫 줄에 그 날짜·수량·금액을 한 줄로** 답하고(근거 날짜와 함께), 근거는 그 아래 글머리표로 짧게. 정해진 값이 없으면 첫 줄에 "확정된 값은 앱 자료에 없음" 이라고 쓴다.\n' : '')
            + '- 업무 주제별로 묶고, 내 답장·조치가 필요해 보이는 것을 앞에 둔다.\n'
            + '- 각 항목은 한 줄. 보낸이/작성자는 괄호로 붙인다.\n'
            + '- 광고·스팸리포트·자동알림은 맨 끝에 한 줄로 묶는다.\n'
            + '- **데이터에 없는 내용을 추측해 보태지 마라.** 0건이면 없다고 답한다.\n'
            + '- 조회 실패가 있으면 그 사실을 한 줄로 밝힌다.\n'
            + '- 표는 만들지 말고 글머리표로만 답하라.';
    };

    // ── 에이전트 루프 (다단계 추론) ──────────────────────────────────
    // 단일턴이 아니다. 매 턴 **지금까지 본 것**을 주고 다음 행동을 고르게 한다:
    //   · 더 조회해야 하면  → `[[TOOL:id {json}]]`  (여러 개 가능)
    //   · 쓰기가 필요하면   → `[[WRITE:id {json}]]` (실행 안 함, 사람 확인으로)
    //   · 충분하면          → 그냥 답변 글
    // 이게 "매크로"와 "추론"을 가르는 지점이다 — 조회 결과를 보고 판단이 바뀐다.
    window._qaToolStepPrompt = function (question, history, steps, priorHistory) {
        var hist = (priorHistory || []).slice(-4).map(function (m) {
            return (m.role === 'user' ? '사용자: ' : 'AI: ') + String(m.text || '').slice(0, 250);
        }).join('\n');
        var done = steps.length
            ? '\n[지금까지 조회한 것과 그 결과]\n' + window._qaToolResultsText(steps) + '\n'
            : '';
        var writeSpec = window._qaWriteToolsSpec ? window._qaWriteToolsSpec() : '';
        return '너는 사내 업무 앱의 에이전트다. 아래 도구로 사내 시스템을 **직접 조회**할 수 있다.\n\n'
            + '[오늘] ' + todayStr() + '(' + DOW[new Date().getDay()] + ')\n' + periodLine() + '\n\n'
            + '[조회 도구]\n' + window._qaToolsSpec() + '\n'
            + (writeSpec ? '\n[실행 도구 — 초안만 만든다. 사람이 확인해야 실행된다]\n' + writeSpec + '\n' : '')
            + (hist ? '\n[최근 대화]\n' + hist + '\n' : '')
            // 📚 [2026-12-14 사용자 요청] 결재·기안 질문엔 훑어 저장한 '내 결재 문서 목록'(js/104 _apvSurveyText)을 참고로 싣는다
            + ((/결재|기안|양식|문서함|상신|의뢰서|신청서|품의|보고서/.test(String(question || '')) && window._apvSurveyText) ? (function () { var sv = window._apvSurveyText(25); return sv ? '\n' + sv + '\n' : ''; })() : '')
            + '\n[사용자 요청]\n' + question + '\n'
            + done
            + '\n이번 턴에 할 일을 **하나만** 고르고, 그 형식으로만 출력하라.\n'
            + '1) 아직 더 알아봐야 한다 → `[[TOOL:도구id {"인자":"값"}]]` (줄 바꿔 최대 3개)\n'
            + '2) 조회는 충분하고 **실행**이 필요하다 → `[[WRITE:도구id {"인자":"값"}]]` (한 개만)\n'
            + '3) 답할 수 있다 → 태그 없이 한국어 답변만 쓴다\n'
            + '4) 사내 데이터가 필요 없는 질문이다 → `[[NO_TOOL]]` (첫 턴에만)\n\n'
            + '판단 지침:\n'
            + '- 기간 표현은 **날짜로 바꿔** 넣는다("오늘"=' + todayStr() + ').\n'
            + '- **결과를 보고 다음을 정하라.** 예: 회의실을 잡으려면 먼저 그날 예약 현황을 조회해\n'
            + '  비어 있는 시간을 확인한 뒤에 실행 초안을 낸다. 확인 없이 시간을 지어내지 마라.\n'
            + '- id가 필요한데 모르면 목록 도구로 먼저 찾아라(예: 자원 목록 → 항목 목록).\n'
            + '- 조회가 0건이면 "없다"는 뜻이다. 다만 검색 조건이 틀렸을 수 있으면 한 번만 바꿔 재시도하라.\n'
            // [2026-12-08 실측] 앞 질문이 OBSIDIAN 이었더니 "이 프로젝트 지원 해상도" 를 OBSIDIAN 으로 답했다(열린 건 STELLAR)
            + '- "이 프로젝트·이 제품·우리 프로젝트" 는 **늘 지금 열린 프로젝트(' + String(((window.projectMeta || {}).프로젝트명) || (window.projectMeta || {}).모델명 || '열린 프로젝트').replace(/[\r\n]+/g, ' ') + ')** 다 — 최근 대화에서 다른 프로젝트를 말했어도 그쪽이 아니다. 도구 인자 q 에 앞 대화의 프로젝트 이름을 넣지 말고 사용자 요청 그대로 넣어라.\n'
            + '- 필요한 정보가 사용자 요청에 없으면(예: 참석자) 지어내지 말고 **되물어라**(3번 형식).\n'
            // [2026-12-11 실측] "STELLAR 이번 주 들어온 고객 메일 중 답장 안 한 것" 에 메일 발송 초안을 냈다 — 묻는 말이다
            + '- "답장 안 한·회신 안 한·미회신·아직 안 보낸" 처럼 **무엇이 남았는지 묻는** 질문은 조회다 — 실행(WRITE) 초안을 내지 말고 목록으로 답하라(답장 초안은 사용자가 따로 요청할 때만).\n'
            // 🔍 [2026-12-11 실측] "Proto, PP, MP 단계별로 PM이 꼭 확인해야 할 체크포인트 정리해줘" — 프로젝트 정보 도구를 부르고 "제공된 데이터에는 없습니다" 로 끝냈다
            + '- 방법·체크포인트·원인·대책·일반 기준처럼 **일반 지식으로 답할 수 있는 질문**인데 조회 결과에 답이 없으면 "데이터에 없다" 로 끝내지 마라. '
            + '첫 줄에 "🔍 AI 추론(데이터 아님, 일반 지식 기반 추정)" 을 붙이고 전자·디스플레이·기구·개발 PM 일반 지식으로 답하되, 조회한 이 앱 자료와 맞닿는 점이 있으면 근거(#G 등)와 함께 덧붙여라.\n'
            // 🌐 [2026-12-11 사용자 요청 "카지노·전자·경제 등 외부 자료 추론 학습"] 실측: "북미와 유럽 규제 차이" → 프로젝트 비교 도구 → "데이터에 없다", "환율 1400원대 영향" → M.C 숫자만 되풀이
            + '- 시장·산업·규제·경제(환율·금리·경기)·기술 트렌드처럼 **회사 밖 세상에 대한 질문**은 이 앱 자료가 답이 아니다. 조회 결과에 그 내용이 없어도 "데이터에 없다" 로 끝내지 말고 '
            + '"🔍 AI 추론(데이터 아님, 일반 지식 기반 추정)" 으로 시작해 **굵은 소제목 + 글머리 2~3줄** 묶음을 3~5개 써라(소제목마다 한 가지 관점: 원인·영향·지역 차이·전망·대응). '
            + '맨 끝에 "**우리 프로젝트와의 연결**" 묶음 하나로 조회한 앱 자료(M.C·사양·업무 #G)와 맞닿는 점만 짧게 덧붙이고, 연도·수치는 확실하지 않으면 범위나 "추정" 으로 적어라. 도구 이름·설명 문구를 답에 옮기지 마라.\n'
            // 🧾 [2026-12-14 실측] "STELLAR 이번 달 ECO 몇 건" — E.C.O 로만 찾아 4.3"·Amusnet ECO 3건을 STELLAR 것이라 했다
            // 🏷 [2026-12-14 실측] "TPR 라벨 몇 개고 리비전" 에 샘플 라벨 발행 매수(26매)를 답했다
            // 📔 [2026-12-15 실측] 하루치 '내가 한 일' — 일일 노트 먼저, 간트는 그 날 실제로 닫은(완료) 것만
            + '- "반려된 결재" 는 문서함 목록의 status(상태)가 반려인 것만 센다. 제목에 \'반려\' 를 검색하지 말고, 본 문서 수·기간을 함께 말하라(조회 결과에 없는 건수를 지어내지 마라).\n'
            + '- "어제·오늘 내가 한 일" 은 그 날 내 일일 노트의 한 일(note)을 먼저 적고, 노트가 없으면 "노트 안 씀" 이라 한 줄 + 그 날 간트에서 완료로 닫은 업무만. 진행 중인 업무 목록을 한 일로 늘어놓지 마라.\n'
            + '- "라벨 몇 개·리비전" 은 라벨사양서의 라벨 **종류** 수다 — 조회 결과의 🏷 라벨사양서 줄(회차·모델·리비전마다 "라벨 N개(코드…)")로 답하고, 메일의 샘플 라벨 발행·인쇄 매수(N매)는 다른 것이니 섞지 말고 필요하면 따로 한 줄로.\n'
            + '- 결재·ECO·문서 질문에 프로젝트 이름(STELLAR·SHUFFLER·OBSIDIAN 등)이 있으면 **제목에 그 이름(또는 같은 모델 이름 S32·32inch 등)이 든 문서만** 세고 답하라. 다른 프로젝트 문서는 세지 말고 "다른 프로젝트 N건은 뺐다" 고 한 줄. 그 기간에 하나도 없으면 0건 + 가장 최근 것의 날짜.\n'
            // 📅 [2026-12-14 실측] '내 일정' 은 그룹웨어 일정이 먼저
            + '- "내 일정" 을 물으면 조회 결과의 그룹웨어 일정(회의·출장·휴가)을 날짜순으로 먼저 적고, 간트 업무 마감은 그 뒤에 "이 기간 마감 업무" 로 짧게(있을 때만). 일정이 0건이면 0건이라고.\n'
            // 📄 [2026-12-14 실측] 단계 준비 문서 — 앱 자료(다음 마일스톤·Document 작성 현황)가 먼저, 일반 목록은 그 뒤에 '일반적으로' 로 짧게
            + '- "다음 단계 준비에 필요한 문서" 를 물으면 먼저 조회 결과의 그 프로젝트 다음 마일스톤과 Document 문서 작성 현황(안 쓴·덜 쓴 문서)을 적고, 업계 일반 문서 목록은 그 뒤에 "일반적으로" 라고 밝혀 3줄 안으로만.\n'
            // 💲 개발 의뢰서의 모델 이름은 앱 모델과 다르다(UPR·LWR·TPR) — 짝은 DEV_REQ_UNIT_ALIAS(데이터)
            + '- 개발 의뢰서의 모델 이름은 앱 모델과 다르다 — ' + Object.keys(window.DEV_REQ_UNIT_ALIAS || {}).map(function (k) { return k + ' = ' + (window.DEV_REQ_UNIT_ALIAS[k] || []).join('/'); }).join(', ') + '. 의뢰서 값(예상판매가 등)을 앱 M.C 와 견줄 땐 이 짝으로 모델을 맞춰라.\n'
            // 🗓 [2026-12-14 실측] "SHUFFLER 3.0 JIRA 이슈 중 이번 주에 닫힌 거" — 12/3 에 닫힌 것을 '이번 주' 라고 냈다
            + '- "이번 주·오늘·이번 달에 닫힌·해결된·완료된·바뀐" 을 물으면 그 기간 안의 날짜(닫힌·해결·수정일)인 것만 답하라. 그 날짜가 기간 밖이면 넣지 말고, 하나도 없으면 "그 기간엔 없다" 고 + 가장 최근 것의 날짜를 한 줄로.\n'
            // ✉️ [2026-12-14 실측] "UL 인증 진행 상황 고객 메일 초안" — 회사 이름을 '코르텍' 으로 쓰고, 'Draft 검토 요청' 메일을 '승인 획득' 으로 부풀렸다
            + '- 우리 회사 이름은 **코텍(KORTEK)** 이다("코르텍" 금지). 메일·보고 초안에서 진행 상황은 근거(업무·메일)에 적힌 단계 그대로 쓰고, 요청·검토 중인 일을 승인·완료로 부풀리지 마라.\n'
            // ➗ [2026-12-14 실측] "STELLAR TVD M.C에서 패널 단가가 전체에서 몇 %" — LCM $109·합계 $208.33 을 보고도 '계산할 값이 비어 있다' 고 했다
            + '- **비중·몇 %·차지하는 비율**을 물으면 조회 결과의 그 품목 금액 ÷ 같은 리비전·같은 기준(MP 등) 합계 × 100 으로 직접 계산해 답하라(예: LCM $109 ÷ 합계 $208.33 = 52.3%). 계산식을 한 줄 같이 적어라. 품목 금액이나 합계가 정말 없을 때만 없다고 하라.\n'
            // 🔁 [2026-12-14 실측] "UNIDESA BTN 그 패널 대체품 후보" — 메일·업무에 TCL 14인치 패널 견적이 있었는데 일반론(BOE·AUO)만 늘어놓았다
            + '- **대체품·대안·후보·다른 업체**를 묻으면 먼저 조회한 앱 자료(간트 업무·메일·일일보고)에서 이미 거론된 후보(업체·모델·단가·날짜)를 찾아 그것부터 적어라. 앱 자료에 없을 때만 일반론을 "AI 추론" 으로 덧붙여라.\n'
            // 🚫 [2026-12-14 실측] "INTRALOT 32 고객 사양 해상도 뭐야" — 칸이 비었는데 'AI 추론' 으로 FHD·UHD 일반론을 늘어놓았다. 특정 프로젝트의 값은 짐작 대상이 아니다
            + '- **이 회사 프로젝트·제품의 값**(사양·해상도·PN·단가·일정·담당자·수량 등)을 묻는데 조회 결과에 그 값이 비어 있으면 일반 지식으로 짐작하지 마라("AI 추론" 금지) — "그 칸이 비어 있다" 고 어디(화면·칸 이름)에 채우면 되는지만 짧게 답하라.\n'
            + '- 조회만 하는 질문에 결과가 몇 건(5건 이하)이면 되묻지 말고 **모두** 보여라(동명이인이면 부서와 함께 각각).\n'
            // 📅 [2026-12-12 실측] "다음 주 월요일 회의" — 월요일 조회 0건인데 목요일 회의를 답처럼 내밀었다
            + '- 질문이 **특정 날·사람·대상**을 콕 집었는데 그 조건의 결과가 0건이면, 첫 줄에 "그 날(그 조건)에는 없습니다" 라고 먼저 말하고, 다른 날·다른 대상 결과는 그 다음에 "참고로" 로 붙여라.\n'
            // 🎯 [2026-12-11 실측] "GABKD-5 댓글 최근 것" — 2건을 다 늘어놓았다. 하나를 물으면 하나만
            + '- 질문이 "최근 것·마지막 것·가장 최근·가장 오래된·첫 번째" 처럼 **하나**를 물으면 그 하나만 답하고, 첫 줄에 "전체 N건 중 가장 최근(…)" 처럼 몇 건 중 어느 것인지 적어라.\n'
            // 🧭 [2026-12-07 사용자 요청 "정확한 문의를 하지 않았다면 세심한 질문으로 가이드 잡아줘"]
            + '- 요청이 모호하면(어느 프로젝트·모델인지, 기간, 누구에게, 무슨 내용인지가 빠짐) 지어내거나 넓게 다 뒤지지 말고, **지금 앱에서 확인한 값으로 선택지 2~4개**를 만들어 '
            + '번호 목록으로 되물어라(예: "1) 열린 프로젝트 LNW>S32>LOWER  2) OBSIDIAN 27  3) 팀 전체"). 한 번에 한 가지만 묻고, 기본값이 분명하면 "그대로 진행할까요?" 로 묻는다.\n'
            + '- 실행(메일·예약·일정·신청) 요청인데 수신자·날짜·시간·내용 중 빠진 게 있으면 초안을 내기 전에 그것만 짧게 물어라. 이미 정해진 칸은 다시 묻지 마라.\n'
            // 🎯 [2026-12-10 실측] 'SHUFFLER 4.3 양산 일정 언제야'·'OBSIDIAN 27 샘플 몇 대 보냈어' — 사실만 늘어놓고 묻는 값에 답하는 한 줄이 없었다
            + (/언제|몇|얼마|며칠|when|how\s+(many|much)/i.test(String(question || '')) ? '- 질문이 "언제·몇·얼마·며칠" 을 물으면 **첫 줄에 그 날짜·수량·금액을 한 줄로** 답하고(근거 날짜와 함께), 근거는 그 아래 글머리표로 짧게. 정해진 값이 없으면 첫 줄에 "확정된 값은 앱 자료에 없음" 이라고 쓴다.\n' : '')
            // 💡 [2026-12-07 사용자 요청 "한 번에 정확히 못 물으니, 알고 있는 것이면 이것도 저것도 필요하다고 가르쳐 줘"]
            // [2026-12-09 사용자 지적 "계속 같은 질문"] 예시 문장을 그대로 베껴 매번 '점검해줘·이번 주 주요 이슈' 가 붙었다 → 이 답의 구체 항목을 짚을 때만
            + '- 답(3번)의 맨 끝에 "💡 같이 보면 좋은 것" 을 0~2줄 붙여라 — **이 답에 나온 구체적인 것**(#G 번호·사람 이름·부품·업체·날짜·문서)을 짚어 한 걸음 더 들어가는 질문만, '
            + '위 조회 도구로 바로 답할 수 있고 사용자가 그대로 복사해 물을 수 있는 짧은 문장으로(예: "#G1044 파렛트 샘플 메일 원문 보여줘", "조익현 이번 주 마감 업무"). '
            + '"이 프로젝트 점검해줘", "이번 주 주요 이슈", "다음 주 챙길 업무" 처럼 어느 답에나 붙는 일반 질문은 쓰지 마라. 도구 id(qa_…·gw_…·jira_… 같은 영문 이름)나 "id:숫자" 는 사람이 쓰는 말이 아니니 넣지 말고 제목·사람·날짜로 가리켜라(2026-12-10 실측: "gw_mail id:168482 메일 본문 보여줘"). 💡 줄에는 숫자·건수를 새로 적지 마라(답에 나온 숫자를 섞어 "대기 81건 중 자동배치됨 95건" 같은 말이 됐다, 2026-12-10 실측). 짚을 것이 없으면 이 줄을 통째로 빼라.\n'
            + '- 결재 "대기·내 차례" 는 gw_approval_box box=todo 로 조회하고(0건이면 대기 없음), 결과의 [내 차례] 표시로만 판단하라. 표시가 없으면 내 차례가 아니다.\n'
            + '  "결재 예정·곧 내 차례·앞 결재자 진행 중" 은 box=upcoming, "수신 대기" 는 todoreception, "참조·열람 대기" 는 todoviewer 로 본다(결재함 approve 로 대신하지 마라).\n'
            + '  box=todo 가 "box는 … 중 하나" 오류면 구버전 백엔드다 — box=approve 로 한 번 더 보고 그 사실을 밝혀라.\n'
            + '- 설명·사과를 붙이지 마라.';
    };

    // ✂️ [2026-12-15] 요청당 한도가 작은 제공사(Groq 무료)용 판단 프롬프트 — 긴 판을 줄만 골라 줄였더니 `[[TOOL:…]]` 쓰는 법이 잘려 모델이 조회 없이 답을 지어냈다(실측).
    //    호출 형식·핵심 규칙은 늘 싣고, 도구는 질문과 가까운 것만 설명·인자까지(나머지는 이름만), 결과는 질문과 가까운 줄만.
    window._qaToolStepPromptSmall = function (question, steps, priorHistory, maxChars) {
        var q = String(question || ''), bi = {};
        q.toLowerCase().replace(/\s+/g, ' ').split(' ').forEach(function (w) { for (var i = 0; i + 2 <= w.length; i++) bi[w.substr(i, 2)] = 1; });
        var bk = Object.keys(bi), tools = (window.QA_TOOLS || []).filter(function (t) { return t.mode === 'read'; });
        var scored = tools.map(function (t) {
            var ti = String(t.title).toLowerCase(), de = String(t.desc).toLowerCase(), s = 0;
            bk.forEach(function (b) { if (ti.indexOf(b) >= 0) s += 2; else if (de.indexOf(b) >= 0) s += 1; });
            return { t: t, s: s / Math.sqrt(40 + de.length) };
        }).sort(function (a, b) { return b.s - a.s; });
        var topN = steps.length ? 5 : 9;
        var arg = function (t) { return (t.params || []).map(function (p) { return p.name + '(' + p.type + (p.req ? ',필수' : '') + (p.enum ? ':' + p.enum.join('|') : '') + ')'; }).join(', ') || '없음'; };
        var list = scored.slice(0, topN).map(function (x) { return '- ' + x.t.id + ' : ' + x.t.title + ' — ' + String(x.t.desc).replace(/\s+/g, ' ').slice(0, 110) + ' / 인자: ' + arg(x.t); }).join('\n')
            + (steps.length ? '' : '\n- 그 밖(이름만): ' + scored.slice(topN).map(function (x) { return x.t.id; }).join(', '));
        var hist = (priorHistory || []).slice(-2).map(function (m) { return (m.role === 'user' ? '사용자: ' : 'AI: ') + String(m.text || '').replace(/\s+/g, ' ').slice(0, 200); }).join('\n');
        var head = '너는 사내 업무 앱의 에이전트다. 사내 자료는 **도구로 조회해야만** 알 수 있다.\n[오늘] ' + todayStr() + '(' + DOW[new Date().getDay()] + ')\n' + periodLine()
            + '\n[조회 도구]\n' + list + (hist ? '\n[최근 대화]\n' + hist : '') + '\n';
        var tail = '\n[사용자 요청]\n' + q + '\n\n다음 중 **하나만** 출력하라.\n'
            + '1) 조회가 더 필요하다 → `[[TOOL:도구id {"인자":"값"}]]` 만 쓴다(예: `[[TOOL:qa_task_search {"q":"' + q.replace(/["\\\n]/g, ' ').slice(0, 40) + '"}]]`)\n'
            + '2) 조회 결과로 답할 수 있다 → 한국어 답만(첫 줄에 물은 것의 답 한 줄, 그 아래 근거 글머리표. 결과에 #G번호가 있을 때만 그 번호를 적는다)\n'
            + '3) 사내 자료가 필요 없는 질문이다 → `[[NO_TOOL]]`\n'
            + '규칙: 조회 결과에 **글자 그대로 있는** 이름·번호·날짜만 써라. 예시 이름·없는 이슈 번호·댓글 내용·우선순위를 만들지 마라(결과에 없으면 적지 않는다). 조회한 것이 없으면 절대 답을 쓰지 말고 1)을 하라. 이미 부른 도구를 비슷한 인자로 또 부르지 마라 — 답이 안 나오면 qa_app_search(간트·메일 원문)를 쓴다. 모든 조회가 0건일 때만 "없습니다" 라고 답하라 — 묻는 말이 글자 그대로 없어도 관련 문장이 있으면 그 문장(날짜·#G)을 먼저 적고 "그 밖의 내용은 적혀 있지 않음" 을 덧붙여라.';
        var room = Math.max(1200, (maxChars || 7000) - head.length - tail.length - 60);
        // 로컬 도구 결과는 줄바꿈이 '\\n' 글자인 **한 줄짜리 JSON** 이라 줄 고르기가 600자에서 통째로 잘랐다(80건 중 앞 3건만 보였다, 실측) — 진짜 줄로 편다
        var done = steps.length ? window._qaToolResultsText(steps).replace(/\\n/g, '\n') : '';
        if (done.length > room) done = window._aiCompactPrompt ? window._aiCompactPrompt(done, room, q) : done.slice(0, room);
        return head + (done ? '\n[지금까지 조회한 결과]\n' + done + '\n' : '\n[지금까지 조회한 결과] 없음\n') + tail;
    };

    // 반환: null = 도구가 필요 없다(기존 일반 AI 경로로)
    //       { reply, calls }        = 조회해서 답을 만들었다
    //       { draft, calls, reply } = 쓰기 초안을 만들었다(사람 확인 필요)
    window._qaToolLoop = async function (question, opts) {
        opts = opts || {};
        window._qaLoopQuestion = { q: String(question || ''), at: Date.now() };   // qaTdFor 가 사람 말로 프로젝트를 다시 본다
        var apiKey = window.getActiveAiKey ? window.getActiveAiKey() : null;
        if (!apiKey) return null;
        var onStep = opts.onStep || function () {};
        var MAX_TURNS = 4, MAX_CALLS = 6;
        var steps = [], calls = [], gwChecked = false, insaChecked = false, jiraChecked = false;

        // ⚡ [2026-12-07 실측] 문서함을 AI 가 고르게 두니 "결재 예정" 에 결재함(approve)만 보고 예정 문서를 놓쳤다
        //    (프롬프트 지침을 더해도 그대로). 말로 분명한 것은 **코드가 먼저 조회**해 결과를 쥐여 주고,
        //    AI 는 그걸 보고 답만(필요하면 더 조회). 규칙은 데이터(QA_TOOL_PREFETCH).
        var _vg = window._qaVagueGuide ? window._qaVagueGuide(question) : '';
        if (_vg) return { reply: _vg, calls: [] };          // 빠진 게 분명한 실행 요청 — 초안을 지어내기 전에 묻는다(AI 0회)
        var _preSeen = {};
        var _pre = (window.QA_TOOL_PREFETCH || []).filter(function (p) {
            if (!p.re.test(question) || (p.not && p.not.test(question)) || _preSeen[p.id]) return false;
            _preSeen[p.id] = 1; return true;                   // 같은 도구는 한 번만(여러 규칙이 걸려도)
        }).slice(0, 4);
        for (var _pi = 0; _pi < _pre.length && calls.length < MAX_CALLS; _pi++) {
            var _pt = window._qaToolById(_pre[_pi].id);
            if (!_pt) continue;
            if (_pt.requires === 'gw') {
                if (!gwChecked) { gwChecked = true; var _pg = window._gwEnsureLogin ? await window._gwEnsureLogin(onStep) : { ok: true }; window._qaPreGwFail = _pg.ok ? '' : (_pg.message || 'login'); }
                // [2026-12-14 실측] "27 UHD 개발의뢰서 일정" 이 로그인 실패 한 줄로 끝났다 — 그룹웨어 도구만 건너뛰고 앱 자료로 계속(실패 문구는 끝에 붙인다)
                if (window._qaPreGwFail) { steps.push({ id: _pt.id, ok: false, message: window._qaPreGwFail }); continue; }
            }
            onStep('🔍 ' + window._t(_pt.title + ' 조회 중...', 'Running ' + _pt.id + '...'));
            var _pa = _pre[_pi].argsFrom ? _pre[_pi].argsFrom(question) : _pre[_pi].args;
            if (_pa === null) continue;   // 인자를 못 정하면 미리 조회는 건너뛴다(도구 루프가 고른다)
            var _pr = await window._qaRunTool(_pre[_pi].id, _pa);
            steps.push(_pr);
            var _pc = { id: _pr.id, args: _pr.args || {}, ok: _pr.ok, count: _pr.count, message: _pr.message || '' };
            if (_pr.ok && (window.QA_ROW_CHIPS || {})[_pr.id] && Array.isArray(_pr.rows) && _pr.rows.length) _pc.rows = _pr.rows;
            if (_pr.ok && _pr.data && _pr.data.visual) _pc.visual = _pr.data.visual;   // 📊 그림 말풍선(js/101)
            calls.push(_pc);
            if (window._qaLogToolCall) window._qaLogToolCall(question, _pr);
        }

        for (var turn = 1; turn <= MAX_TURNS; turn++) {
            onStep(turn === 1
                ? '🧭 ' + window._t('무엇을 조회해야 할지 판단 중...', 'Deciding what to look up...')
                : '🤔 ' + window._t('조회 결과를 보고 다음을 판단 중... (' + turn + '/' + MAX_TURNS + ')',
                                    'Reasoning over results (' + turn + '/' + MAX_TURNS + ')'));
            var res;
            try {
                res = await window._withTimeout(
                    window.callAiBackend(apiKey,
                        window._qaToolStepPrompt(question, null, steps, opts.priorHistory), { question: question, smallPrompt: function (mx) { return window._qaToolStepPromptSmall(question, steps, opts.priorHistory, mx); } }),
                    60000, window._t('판단 시간 초과', 'Reasoning timed out'));
            } catch (e) {
                console.warn('[AI 도구] 턴 ' + turn + ' 실패:', e && e.message);
                break;
            }
            if (!res || !res.ok) break;
            var text = window._extractGanttQaAiText(res) || '';

            if (turn === 1 && /\[\[\s*NO_TOOL\s*\]\]/.test(text)) return null;
            if (/^\s*\[\[\s*NO_TOOL\s*\]\]\s*$/.test(text)) break;   // 둘째 턴부터는 뜻 없는 표시 — 답으로 새어 나갔다(2026-12-15 실측)

            // ① 쓰기 초안 — 실행하지 않는다
            var writes = window._qaParseWriteCalls ? window._qaParseWriteCalls(text) : [];
            if (writes.length) {
                // ✉️ [2026-11-18] 메일 발송 수신자 화이트리스트 검증용 — 이 턴에 실제로
                //    조회한 결과(steps)와 사용자 원문(question)만 "지어내지 않은 주소"의
                //    근거로 인정한다(js/41 `_qaMakeWriteDraft` 참고).
                var draft = window._qaMakeWriteDraft(writes[0].id, writes[0].args, { steps: steps, question: question });
                var pre = String(text).replace(/\[\[\s*WRITE[\s\S]*?\]\]/g, '').trim();
                return { draft: draft, calls: calls,
                         reply: (pre ? pre + '\n\n' : '') + window._qaWriteDraftText(draft) };
            }

            // ② 추가 조회
            var wanted = window._qaParseToolCalls(text);
            if (!wanted.length) {
                // ③ 태그가 없으면 최종 답변으로 본다
                //    📖 [2026-11-18] 읽기 전용 답변도 이메일 주소는 그라운딩한다(js/41
                //    `_qaGroundEmailsInText`) — 조회 결과에 없는 주소를 그대로 보여주면
                //    사람이 믿고 옮겨 적을 수 있다(메일 발송 화이트리스트와 같은 사고).
                // 🧱 [2026-12-09 실측] "내일까지 해야 하는 일" 의 답이 '[qa_my_tasks — … / 인자 {…}]' 한 줄이었다 — 조회 결과 머리를 그대로 베낀 것. 답이 아니니 아래 정리로 넘긴다
                if (text.trim() && window._qaIsEchoStub(text)) break;
                // 🔎 [2026-12-15 실측] 조회 결과에 #G1098 문장이 있는데 "없습니다" 한마디로 끝났다 — 앱 자료 찾기가 찾은 문장이 있으면 그대로 보여 준다
                var _deny = text.trim().replace(/그\s*밖의?\s*내용은[^\n.]*/g, '').replace(/[*_`\s.\-]/g, '');
                if (_deny.length <= 24 && /(없습니다|없음|확인못함|확인못했습니다|확인되지않습니다)$/.test(_deny)) {
                    var _hit = steps.filter(function (x) { return x && x.ok && x.id === 'qa_app_search' && x.data && +x.data.count > 0 && x.data.summary; })[0];
                    // 앱 자료 찾기를 한 번도 안 해 보고 "없습니다" 면 그것부터
                    if (!_hit && calls.length < MAX_CALLS && turn < MAX_TURNS && !steps.some(function (x) { return x && x.id === 'qa_app_search'; })) {
                        var _as = await window._qaRunTool('qa_app_search', { q: String(question || '').slice(0, 80) });
                        steps.push(_as); calls.push({ id: _as.id, args: _as.args || {}, ok: _as.ok, count: _as.count, message: _as.message || '' });
                        if (_as.ok && _as.data && +_as.data.count > 0) continue;
                    }
                    if (_hit) return { reply: String(_hit.data.summary).split('\n\nℹ️')[0] + '\n\n_(물으신 것에 딱 맞는 문장은 없어, 앱에 적힌 관련 문장을 그대로 보여 드립니다)_', calls: calls };
                }
                if (text.trim()) {
                    var grounded1 = window._qaGroundEmailsInText
                        ? window._qaGroundEmailsInText(text.trim(), steps, question) : text.trim();
                    return { reply: window._qaStripToolIds(grounded1), calls: calls };
                }
                break;
            }
            // ✍️ [2026-12-07] AI 가 **쓰기 도구를 조회 태그로** 부르면(실측 8건 — gw_approval_copy·gw_mail_send·
            //    gw_calendar_add) 예전엔 "조회 태그로는 못 부른다"를 되먹여 한 턴(=AI 호출 1회)을 버리고,
            //    턴이 모자라면 그대로 실패로 끝났다. 뜻은 분명하므로 그 자리에서 **쓰기 초안**으로 바꾼다 —
            //    초안은 실행하지 않고 사람 확인을 받으므로(js/41) 태그 모양만 바꾸는 것이다.
            //    같은 이름의 조회 도구가 있으면 조회로 둔다. 인자 JSON 이 깨졌으면 예전처럼 되먹인다.
            var _wAsRead = wanted.find(function (w) {
                return !window._qaToolById(w.id) && window._qaWriteToolById && window._qaWriteToolById(w.id)
                    && w.args && !w.args.__parseError;
            });
            if (_wAsRead && window._qaMakeWriteDraft) {
                var draft2 = window._qaMakeWriteDraft(_wAsRead.id, _wAsRead.args, { steps: steps, question: question });
                var pre2 = String(text).replace(/\[\[\s*(TOOL|WRITE)[\s\S]*?\]\]/g, '').trim();
                return { draft: draft2, calls: calls,
                         reply: (pre2 ? pre2 + '\n\n' : '') + window._qaWriteDraftText(draft2) };
            }
            // 미리 조회에서 그룹웨어 로그인이 이미 실패했으면 그룹웨어 도구를 빼고 계속(다시 시도하지 않는다)
            if (gwChecked && window._qaPreGwFail) wanted = wanted.filter(function (w) { var t0 = window._qaToolById(w.id); return !(t0 && t0.requires === 'gw'); });
            if (gwChecked && window._qaPreGwFail && !wanted.length && !steps.some(function (x) { return x && x.id === 'qa_app_search'; })) wanted = [{ id: 'qa_app_search', args: { q: String(question || '').slice(0, 80) } }];
            if (!gwChecked && wanted.some(function (w) {
                    var t = window._qaToolById(w.id); return t && t.requires === 'gw'; })) {
                gwChecked = true;
                onStep('🔑 ' + window._t('그룹웨어 로그인 상태 확인 중...', 'Checking groupware session...'));
                // [2026-10-20] 끊겨 있으면 저장된 계정으로 **1회만** 자동 로그인한다.
                //   그전까지는 여기서 바로 포기해, 계정을 저장해 뒀는데도 명령마다 사람이
                //   🔑을 눌러야 했다. 재시도 금지 가드는 _gwEnsureLogin(js/36) 안에 있다 —
                //   실패를 반복하면 CAPTCHA가 뜨고 사내 계정이 잠기기 때문이다.
                //   게이트가 없으면(js/36 미로드) 통과시킨다 — 어차피 도구 호출이 실패하며
                //   백엔드가 제 사유를 돌려주므로, 여기서 조용히 막는 것보다 낫다.
                var _gwGate = window._gwEnsureLogin ? await window._gwEnsureLogin(onStep) : { ok: true };
                // 🧱 [2026-12-14 실측] "GABJO-9 담당자한테 확인 메일 초안 써줘" — 그룹웨어 로그인 실패로 답 전체가 '로그인 실패' 한 줄로 끝났다. 그 시스템 도구만 빼고 나머지로 계속(재시도는 안 함)
                if (!_gwGate.ok) {
                    steps.push({ ok: false, id: '(gw 로그인)', args: {}, message: _gwGate.message + ' — 이 시스템 조회는 이번 답에서 빼고, 이미 조회한 것만으로 답하라(그 사실을 한 줄 밝혀라)' });
                    wanted = wanted.filter(function (w) { var t0 = window._qaToolById(w.id); return !(t0 && t0.requires === 'gw'); });
                    if (!wanted.length) { if (steps.filter(function (x) { return x && x.ok; }).length) continue; /* [2026-12-14 실측] "27 UHD 개발의뢰서 일정" 이 로그인 실패 한 줄로 끝났다 — 앱 자료 찾기(개발 의뢰서·간트·메일)를 대신 돌린다 */ if (window._qaToolById && window._qaToolById('qa_app_search') && !steps.some(function (x) { return x && x.id === 'qa_app_search'; })) wanted = [{ id: 'qa_app_search', args: { q: String(question || '').slice(0, 80) } }]; else return { reply: _gwGate.message, calls: calls }; }
                }
            }
            // 🧑‍💼 [2026-10-21] 인사관리도 같은 선검사가 필요하다. 없이 뒀더니 세션이 풀린 뒤
            //    "메뉴를 화면에서 찾지 못했습니다"라는 **엉뚱한 사유**로 실패했다(실사용 제보) —
            //    진짜 원인은 로그인이 풀려 로그인 화면이 떠 있던 것이었다.
            //    재시도 금지 가드는 _insaEnsureLogin(js/36) 안에 있다(한 번 실패하면 안 때린다).
            if (!insaChecked && wanted.some(function (w) {
                    var t = window._qaToolById(w.id); return t && t.requires === 'insa'; })) {
                insaChecked = true;
                onStep('🔑 ' + window._t('인사관리 로그인 상태 확인 중...', 'Checking HR session...'));
                var _insaGate = window._insaEnsureLogin ? await window._insaEnsureLogin(onStep) : { ok: true };
                // 🧱 [2026-12-14 실측] "GABJO-9 담당자한테 확인 메일 초안 써줘" — 그룹웨어 로그인 실패로 답 전체가 '로그인 실패' 한 줄로 끝났다. 그 시스템 도구만 빼고 나머지로 계속(재시도는 안 함)
                if (!_insaGate.ok) {
                    steps.push({ ok: false, id: '(insa 로그인)', args: {}, message: _insaGate.message + ' — 이 시스템 조회는 이번 답에서 빼고, 이미 조회한 것만으로 답하라(그 사실을 한 줄 밝혀라)' });
                    wanted = wanted.filter(function (w) { var t0 = window._qaToolById(w.id); return !(t0 && t0.requires === 'insa'); });
                    if (!wanted.length) { if (steps.filter(function (x) { return x && x.ok; }).length) continue; /* [2026-12-14 실측] "27 UHD 개발의뢰서 일정" 이 로그인 실패 한 줄로 끝났다 — 앱 자료 찾기(개발 의뢰서·간트·메일)를 대신 돌린다 */ if (window._qaToolById && window._qaToolById('qa_app_search') && !steps.some(function (x) { return x && x.id === 'qa_app_search'; })) wanted = [{ id: 'qa_app_search', args: { q: String(question || '').slice(0, 80) } }]; else return { reply: _insaGate.message, calls: calls }; }
                }
            }
            // 🪐 [2026-11-11] JIRA도 같은 선검사 — gw/insa와 같은 이유(계정 잠금 방지, 재시도
            //    금지 가드는 _jiraEnsureLogin(js/36) 안에 있다).
            if (!jiraChecked && wanted.some(function (w) {
                    var t = window._qaToolById(w.id); return t && t.requires === 'jira'; })) {
                jiraChecked = true;
                onStep('🔑 ' + window._t('JIRA 로그인 상태 확인 중...', 'Checking JIRA session...'));
                var _jiraGate = window._jiraEnsureLogin ? await window._jiraEnsureLogin(onStep) : { ok: true };
                // 🧱 [2026-12-14 실측] "GABJO-9 담당자한테 확인 메일 초안 써줘" — 그룹웨어 로그인 실패로 답 전체가 '로그인 실패' 한 줄로 끝났다. 그 시스템 도구만 빼고 나머지로 계속(재시도는 안 함)
                if (!_jiraGate.ok) {
                    steps.push({ ok: false, id: '(jira 로그인)', args: {}, message: _jiraGate.message + ' — 이 시스템 조회는 이번 답에서 빼고, 이미 조회한 것만으로 답하라(그 사실을 한 줄 밝혀라)' });
                    wanted = wanted.filter(function (w) { var t0 = window._qaToolById(w.id); return !(t0 && t0.requires === 'jira'); });
                    if (!wanted.length) { if (steps.filter(function (x) { return x && x.ok; }).length) continue; /* [2026-12-14 실측] "27 UHD 개발의뢰서 일정" 이 로그인 실패 한 줄로 끝났다 — 앱 자료 찾기(개발 의뢰서·간트·메일)를 대신 돌린다 */ if (window._qaToolById && window._qaToolById('qa_app_search') && !steps.some(function (x) { return x && x.id === 'qa_app_search'; })) wanted = [{ id: 'qa_app_search', args: { q: String(question || '').slice(0, 80) } }]; else return { reply: _jiraGate.message, calls: calls }; }
                }
            }
            // 🔁 같은 도구를 같은(또는 살짝 바꾼) 질문으로 되풀이해 횟수·토큰을 다 쓰고 "없다" 로 끝났다(2026-12-15 실측) — 이미 성공한 같은 조회는 건너뛰고, 남은 게 없으면 답으로
            var _before = wanted.length;
            wanted = wanted.filter(function (w) {
                var same = steps.filter(function (x) { return x && x.ok && x.id === w.id; });
                if (!same.length) return true;
                if (same.length >= 2 && /^qa_/.test(w.id)) return false;
                return !same.some(function (x) { var a = String((x.args || {}).q || ''), b = String((w.args || {}).q || ''); return JSON.stringify(x.args || {}) === JSON.stringify(w.args || {}) || (a && b && (a.indexOf(b) >= 0 || b.indexOf(a) >= 0)); });
            });
            if (_before && !wanted.length) break;
            for (var i = 0; i < wanted.length && calls.length < MAX_CALLS; i++) {
                var tl = window._qaToolById(wanted[i].id);
                onStep('🔍 ' + window._t((tl ? tl.title : wanted[i].id) + ' 조회 중...',
                                         'Running ' + wanted[i].id + '...'));
                // 🔗 [2026-12-07] 인자에 `from`(그 값을 알려 주는 조회 도구)이 적힌 칸은 이번 턴에 그 도구 결과에 나온 값만 받는다 —
                //    AI 가 id 를 지어내 404 로 끝나던 자리(gw_todo_items boardId). 레지스트리 데이터라 다른 도구도 한 칸이면 된다.
                var r = window._qaFromArgCheck ? window._qaFromArgCheck(tl, wanted[i].args, steps, question) : null;
                if (!r) r = await window._qaRunTool(wanted[i].id, wanted[i].args);
                steps.push(r);
                // 🔗 [2026-10-29 실사용 제보] 행 클릭 칩 표(js/04h)는 **원본 행**이 있어야
                //    그린다. 그런데 `calls`는 푸터용 요약(id/인자/건수)만 담고 있어서,
                //    `QA_ROW_CHIPS`에 등록해 둔 도구도 표가 **한 번도 안 그려졌다**
                //    (기능이 붙은 줄 알았는데 목록이 계속 평문으로만 나왔다).
                //    ⚠️ 전부 싣지는 않는다 — 메일 80건처럼 큰 결과까지 들고 다니게 된다.
                //       표를 쓰는 도구일 때만 그 행을 같이 넘긴다.
                var _call = { id: r.id, args: r.args || {}, ok: r.ok,
                              count: r.count, message: r.message || '' };
                if (r.ok && (window.QA_ROW_CHIPS || {})[r.id]
                        && Array.isArray(r.rows) && r.rows.length) {
                    _call.rows = r.rows;
                }
                if (r.ok && r.data && r.data.visual) _call.visual = r.data.visual;   // 📊 그림 말풍선(js/101)
                calls.push(_call);
                if (window._qaLogToolCall) window._qaLogToolCall(question, r);
            }
            if (calls.length >= MAX_CALLS) break;
        }

        if (!steps.length) return null;

        // 턴을 다 썼으면 지금까지 본 것으로 결론을 낸다 — **조회 결과는 반드시 보여준다**
        onStep('✍️ ' + window._t('조회 결과를 정리하는 중...', 'Summarizing...'));
        var reply = '';
        try {
            var ans = await window._withTimeout(
                window.callAiBackend(apiKey, window._qaToolAnswerPrompt(question, steps), { question: question }),
                60000, window._t('답변 생성 시간 초과', 'Answer timed out'));
            if (ans && ans.ok) {
                var t2 = window._extractGanttQaAiText(ans);
                if (t2 && t2.trim() && !window._qaIsEchoStub(t2)) reply = t2.trim();
            }
        } catch (e) { /* 아래 폴백 */ }
        if (!reply) {
            // 🧾 [2026-12-08 실측] 로컬 도구는 사람이 읽을 글(summary)을 이미 만들어 준다 — JSON 덩어리 대신 그 글을 그대로 보여 준다
            var sums = (steps || []).filter(function (st) { return st && st.ok && st.data && typeof st.data.summary === 'string' && st.data.summary.trim(); })
                .map(function (st) {   // 앱 자료 찾기는 최대 30줄 × 여러 번이라 답이 끝없이 길었다 — 표 줄은 8개까지, AI 에게 하는 말(ℹ️)은 빼고, 질문에 가장 가까운 첫 조회만
                    var n = 0; return st.data.summary.trim().split('\n').filter(function (l) { if (/^ℹ️/.test(l)) return false; if (/^\|/.test(l)) return ++n <= 10; return true; }).join('\n').trim();
                }).filter(Boolean).slice(0, 1);
            reply = '⚠️ ' + window._t('AI 요약은 실패했습니다 — 조회한 원자료를 그대로 보여드립니다.', 'AI summary failed — raw results below.')
                  + (sums.length ? '\n\n' + sums.join('\n\n---\n\n').slice(0, 6000)
                                 : '\n\n```\n' + window._qaToolResultsText(steps).slice(0, 4000) + '\n```');
        }
        // 📖 [2026-11-18] 턴을 다 써서 강제로 요약한 답변도 같은 그라운딩을 거친다 —
        //    실측으로 이 경로에서도 이메일을 지어내는 것을 확인했다.
        var groundedReply = window._qaGroundEmailsInText
            ? window._qaGroundEmailsInText(reply, steps, question) : reply;
        return { reply: window._qaStripToolIds(groundedReply), calls: calls };
    };

    /** 📄 부품 사양서 파일 찾기 — NAS PARTS/<구분> 파일 이름에 부품 이름·코드가 든 것(js/48 _dsFindPanelSpecAll 그대로, 읽기만, AI 0회) */
    window._qaPartSpecFiles = async function (args) {
        var T = function (ko, en) { return window._currentLang === 'en' ? en : ko; };
        var q = String((args && args.q) || ''), names = String((args && args.names) || '').trim();
        var META = window.ELEC_CATEGORY_META || {}, want = [];
        var catOf = function (c) { c = String(c || '').toUpperCase().trim(); var m = META[c]; return m ? (m.nasFull || ('PARTS/' + m.nas)) : ''; };
        if (names) names.split(/[,，\n]/).forEach(function (n) { n = n.trim(); if (n) want.push({ cat: '', name: n }); });
        else if (window._qaProjectInfoTool) {
            var info = await window._qaProjectInfoTool({ q: q });
            // 주요자재 줄 모양: "모델 TVD: PANEL = 131769 MV315QHB-N41-A000" · "주요자재: PANEL = … | AD BOARD = …"
            var mdl = (q.toUpperCase().match(/\b(MVD|TVD|TPR|PTD|BTN|UPR|LWR)\b/) || [])[1] || '';
            var seen = {};
            String((info && info.summary) || '').split('\n').forEach(function (l) {
                if (mdl && /모델\s+[A-Z]{3}/.test(l) && l.indexOf('모델 ' + mdl) < 0) return;
                l.split('|').forEach(function (seg) {
                    var m = /([A-Z][A-Z \/]{1,14}?)\s*=\s*(\d{6})?\s*([^|\n]*)/.exec(seg.replace(/^.*?(?=[A-Z][A-Z \/]{1,14}?\s*=)/, ''));
                    if (!m || !catOf(m[1])) return;
                    var cat = m[1].trim();
                    if (/패널|panel/i.test(q) && cat !== 'PANEL') return;
                    if (/ad\s*(bd|보드|board)/i.test(q) && cat !== 'AD BOARD') return;
                    if (/컨버터|converter|\bconv/i.test(q) && cat !== 'CONVERTER') return;
                    if (/터치\s*(컨트롤|ctrl)|touch\s*ctrl/i.test(q) && cat !== 'TOUCH CTRL') return;
                    var toks = String(m[3] || '').split(/[,>\s]+/).filter(function (t) { return /[A-Z]/i.test(t) && t.length >= 5 && !/^(TOUCH|GLASS|PANEL|BOARD|CHEM|SEMI|TEMP)$/i.test(t); });
                    toks.sort(function (a, b) { return b.length - a.length; });
                    var nm = toks[0] || '', key = cat + '|' + (m[2] || '') + '|' + nm;
                    if (seen[key]) return; seen[key] = 1;
                    want.push({ cat: cat, code: m[2] || '', name: nm });
                });
            });
        }
        if (!want.length) return { count: 0, summary: T('찾을 부품을 못 정했습니다 — 부품 이름·코드를 같이 물어 주세요(예: "MV315QHB-N41 사양서 NAS 에 있어?").', 'No part to look up.') };
        var folders = Object.keys(META).map(catOf).filter(Boolean), L = ['📄 **' + T('부품 사양서(NAS PARTS)', 'Part spec files (NAS PARTS)') + '**', ''], total = 0;
        for (var i = 0; i < want.length && i < 8; i++) {
            var w = want[i], fl = w.cat ? [catOf(w.cat)] : folders, got = [];
            for (var j = 0; j < fl.length; j++) {
                var keys = [w.name, w.code].filter(function (k) { return k && String(k).length >= 4; });
                for (var k = 0; k < keys.length; k++) {
                    var hit = []; try { hit = await window._dsFindPanelSpecAll(keys[k], fl[j]); } catch (e) { hit = []; }
                    hit.forEach(function (f) { if (!got.some(function (g) { return g.f.name === f.name && g.dir === fl[j]; })) got.push({ f: f, dir: fl[j] }); });
                }
            }
            total += got.length;
            L.push('- ' + (w.cat ? '**' + w.cat + '** ' : '') + [w.code, w.name].filter(Boolean).join(' ') + ' — '
                   + (got.length ? T(got.length + '개', got.length + ' file(s)') + ': ' + got.slice(0, 5).map(function (g) { return '`' + g.dir + '/' + g.f.name + '`' + (g.f.mtime ? ' (' + String(g.f.mtime).slice(0, 10) + ')' : ''); }).join(', ')
                                 : T('NAS 에 없음', 'not on NAS')));
        }
        L.push('', T('(PARTS 페이지 비교표 머리글 📄 로 열 수 있습니다 — 파일 이름에 부품 이름·코드가 든 것만 찾았습니다)', '(Open from the PARTS comparison header 📄)'));
        return { count: total, summary: L.join('\n') };
    };
    /** 🧹 [2026-12-10 실측] 답에 도구 id 가 샜다 — "이전 `qa_projects_compare` 도구 결과에서…" · "💡 [qa_spec_gaps Shuffler 4.3 …]".
     *  프롬프트 규칙(💡 줄)만으론 안 지켜져 코드가 지운다. 지우는 건 **등록된 도구 id** 뿐(QA_TOOLS) — 다른 영문 낱말은 안 건드린다 */
    window._qaStripToolIds = function (t) {
        var s = String(t == null ? '' : t);
        var ids = (window.QA_TOOLS || []).map(function (x) { return x && x.id; }).filter(Boolean);
        if (!ids.length || !/[a-z]+_[a-z]/.test(s)) return s;
        var alt = ids.map(function (x) { return x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }).sort(function (a, b) { return b.length - a.length; }).join('|');
        var lines = s.split('\n'), tail = lines.findIndex(function (l) { return /^🛠 조회한 것/.test(l); });
        var head = tail >= 0 ? lines.slice(0, tail) : lines, rest = tail >= 0 ? lines.slice(tail) : [];
        var out = head.join('\n')
            .replace(new RegExp('\\[\\s*(?:' + alt + ')\\s*:?\\s*([^\\]]*)\\]', 'g'), function (m, inner) { return inner.trim(); })   // 💡 [도구id 질문] → 질문
            .replace(new RegExp('(?:이전\\s*)?`?(?:' + alt + ')`?\\s*(?:도구|tool)?\\s*(결과|조회)', 'g'), '조회 $1')
            .replace(new RegExp('`(?:' + alt + ')`', 'g'), '조회')
            .replace(new RegExp('\\b(?:' + alt + ')\\b', 'g'), '조회');
        return rest.length ? out + '\n' + rest.join('\n') : out;
    };

    /** 답이 조회 결과 머리('[도구id — 제목 / 인자 {…}]')만 베낀 한 줄인가 */
    window._qaIsEchoStub = function (t) {
        var x = String(t || '').trim();
        if (x.length < 600 && /^\[[a-z_]+( — [^\]]*?)? \/ 인자 [\s\S]*\]$/.test(x)) return true;
        // [2026-12-12 실측] "STELLAR 결재 진행 중인 문서" 의 답이 '{"box":"all","searchtype":"title",…}' 한 줄 — 도구 인자 JSON 만 낸 것도 답이 아니다
        // [2026-12-14 실측] "최근 일주일 내가 쓴 일일보고 요약" 의 답이 '— 내 일일 업무보고(이 앱) / 인자: from="…", to="…"' 한 줄 — 도구 머리만 베낀 것
        if (x.length < 400 && /^[—\-–]\s*[^\n]{1,80}\/\s*인자\s*[:：]/.test(x)) return true;
        // [2026-12-12 실측] "지난주 내가 받은 결재 요청 몇 건" 의 답이 '조회(box="approve", duration="all", from=…)로 … 조회한다.' — 할 일 계획만 적은 글도 답이 아니다
        if (x.length < 800 && ((x.match(/\b[a-z_]{2,}\s*=\s*"[^"]*"/g) || []).length >= 2) && /조회한다|호출한다|부른다|확인한다|조회하겠|조회해야/.test(x)) return true;
        if (x.length < 600 && /^\{[\s\S]*\}$/.test(x)) { try { var o = JSON.parse(x); return !!o && typeof o === 'object' && !Array.isArray(o); } catch (e) { return false; } }
        return false;
    };

    // 사용자에게 "무엇을 어떤 인자로 불렀는지" 그대로 보여준다(블랙박스 방지)
    window._qaToolCallsFooter = function (calls) {
        if (!calls || !calls.length) return '';
        var items = calls.map(function (c) {
            var t = window._qaToolById(c.id);
            var a = Object.keys(c.args || {}).map(function (k) { return k + '=' + c.args[k]; }).join(', ');
            return (c.ok ? '✅' : '⚠️') + ' ' + (t ? t.title : c.id)
                 + (a ? ' (' + a + ')' : '')
                 + (c.ok ? (c.count !== null && c.count !== undefined ? ' → ' + c.count + '건' : '') : ' → ' + c.message);
        });
        return '\n\n---\n🛠 ' + window._t('조회한 것', 'Looked up') + ': ' + items.join(' · ');
    };
})();
