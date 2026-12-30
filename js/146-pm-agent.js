// 🧑‍💼 PM 업무 에이전트 1단계 (2026-12-28 사용자 지시 "검색이 아니라 업무 수행 … 사람이 할 일을 대신해 주어야" · "개발 프로젝트 관리 앱이라는 걸 잊지 말아줘")
//   "오늘 할 일 준비해줘" → 개발 프로젝트에 걸린 일을 스스로 찾아 최대 5건, 건마다 바로 승인할 수 있는 메일 초안까지 만들어 둔다.
//   찾는 것: ① 내가 답할 메일(답장) ② 내가 부탁했는데 답이 안 온 메일(재촉) ③ 내가 올려 멈춘 결재(지금 차례인 분께 문의)
//         ④ 표에 내 이름이 적혀 온 명단(js/149) — 해당하는지 확인할 것과 '해당 없음' 회신
//   고르는 순서: 그 프로젝트의 지금 단계가 끝나는 날 · 막힘 · 며칠 묵었나 — 전부 코드가 센다. AI 는 고른 건의 초안 글만 쓴다.
//   ⚠️ 보내지 않는다 — [이대로 준비] 는 js/41 메일 초안 카드까지. 발송은 거기서 사람이 누른다.
//   ⚠️ 자료에 없는 날짜·수량은 [확인 필요] 로 비우고, 빈 곳이 남은 초안은 준비로 넘어가지 못한다.
//   기록: 종류별로 그대로/고쳐서 보냄·건너뜀(App_Config/PmAgent/<계정>.json — 쓰는 사람 한 명). 끄기 gantt_pm_agent_off=1
(function () {
    'use strict';
    window.PM_AGENT = window.PM_AGENT || {
        folder: 'App_Config/PmAgent', max: 5, tryMax: 16, lookDays: 45, nudgeMin: 3, nudgeMax: 30, apvMin: 3, hideDays: 7, directTo: 5, duePast: 7, bigTo: 12, manyMax: 3, firstShow: 2, manyBy: 40, inside: /원가|마진|이익률|재료비|판가|단가|품의|기안|결재|사내|대외비|\[(?:코텍\s*)?내부\]|\[코텍내부\]|\[Kortek Internal\]|\bmargin\b|\bcost breakdown\b|\binternal(?:ly)? (?:use|only|cost|approval)\b/gi, gotDays: 14, ccMax: 1500, quoteMax: 2500,
        done: /^\s*(?=.*(오늘|에이전트))(오늘\s*)?(에이전트(로|가)?\s*)?(오늘\s*)?(내가\s*)?(한|처리한|끝낸)\s*(일|것|거|업무)\s*(들)?\s*(을|를|은)?\s*(좀\s*)?(뭐\S*|보여\S*|알려\S*|정리\S*)?\s*(줘|해\s*줘)?\s*[.?!]*\s*$/, apvOld: 60, apvPast: 4, coolMin: 4, coolRate: 0.7, coolBy: 12, perProject: 3, minScore: 35,
        ask: /^\s*(오늘|내일)?\s*(내가\s*)?(할|해야\s*할)\s*일\s*(들)?\s*(을|를)?\s*(좀\s*)?(미리\s*)?(준비|대신|처리)\S*\s*(해|둬|놔)?\S*\s*[.!?]*\s*$|^\s*내\s*(할\s*)?일\s*(을|를)?\s*(좀\s*)?대신\s*(좀\s*)?(해|처리)\S*\s*[.!?]*\s*$|^\s*오늘\s*(업무|일)\s*(을|를)?\s*(좀\s*)?(미리\s*)?준비\s*(해|좀)\S*\s*[.!?]*\s*$|^\s*(?!.*\d\s*번)(내가\s*)?(지금\s*|오늘\s*|당장\s*)?(처리해야\s*할|처리할|해야\s*할|밀린|급한)\s*(일|업무)\s*(들)?\s*(을|를|은|좀)?\s*(좀\s*)?((찾아서?|골라서?|모아서?|보고)\s*(좀\s*)?)?((초안|답장|메일)\s*(까지|도|을)?\s*(좀\s*)?(써|준비|작성|만들)\S*|(미리\s*|대신\s*)+(준비|처리|해)\S*)\s*(줘|둬|놔)?\s*[.!]*\s*$/,
        // 퇴근 전 정리 = 오늘 보낸 것 + 남은 일 준비. '답 안 한 메일 마무리' 는 메일만
        close: /^\s*(오늘\s*)?(퇴근\s*(하기\s*)?(전|준비)|하루\s*(를\s*)?(마무리|정리)|오늘\s*(하루\s*)?(일|업무)?\s*(를|을)?\s*마무리)(?!.*(노트|보고|회의))[^?？]{0,30}[.!]*\s*$/,
        mail: /^\s*(아직\s*)?(내가\s*)?(답|답장|회신)\s*(을\s*)?(안|못)\s*(한|보낸|준)\s*(메일|거|것)\S{0,2}\s*(들\s*)?(좀\s*)?(마무리|처리|정리|준비|(답장|회신|초안)\s*(좀\s*)?(써|준비|작성))[^?？]{0,10}[.!]*\s*$|^\s*(오늘\s*)?(내가\s*)?(답|답장|회신)\s*(할|해야\s*(할|하는|되는))\s*(메일|거|것)\S{0,2}\s*(들\s*)?(을|를)?\s*(전부|모두|다)?\s*(좀\s*)?(마무리|처리|준비|(답장|회신|초안)\s*(까지\s*)?(좀\s*)?(써|준비|작성))[^?？]{0,10}[.!]*\s*$/,
        // 📬 "오늘 온 메일 중에 내가 바로 답할 수 있는 거 답장 다 써줘" — 자동 메일에 답장을 쓰고 지난달 숫자를 오늘 것처럼 적던 물음(2026-12-29 실측)
        day: /^(?!.*(\d\s*번|님\s*(한테|이|께|메일|에게)|한\s*통|마지막|첫|[?？]))\s*(오늘|어제|이번\s*주|지난\s*주|\d{1,2}\s*(?:\/|월\s*)\s*\d{1,2}\s*일?)(에)?\s*(내가\s*)?(새로\s*)?(온|받은|들어온|도착한)\s*(새\s*)?메일\s*(들)?\s*(중에서?|중|가운데서?|에|은|는|을|를|의)?(?=\s|답)\s*(?:(?!요약|번역|정리|전달|목록).){0,24}?(답장|회신|답변|답)\S{0,3}\s*[^?？]{0,12}?(써|쓰|작성|준비|만들|해\s*줘|해\s*둬|해\s*주)\S*\s*(줘|주세요|둬|놔)?\s*[.!]*\s*$/,
        // 결재: 내가 올린 것 가운데 안 끝난 것 전부(며칠 안 된 것·두 달 넘은 것까지). 팀: 내가 팀에 부탁한 자료를 누가 냈나
        apv: /^(?!.*(써\s*줘|작성|상신해|올려))\s*(내가\s*)?(올린|기안한|상신한)\s*결재.{0,12}(멈|막|어디|누구|안\s*끝|진행|현황|상태)[^:]{0,16}$|^\s*(두|2)\s*(달|개월)\s*(이상\s*)?(넘|지난|된)\S*\s*(내\s*)?결재.{0,20}$/,
        // 올려야 할 기안: 메일로 부탁받은 것. 임시저장함은 '쓰다 만 것' 이라 이 물음의 답이 아니다
        form: /^\s*(내가\s*)?(지금\s*|이번\s*주\S{0,2}\s*|다음\s*[주달]\S{0,2}\s*|오늘\s*|새해\S{0,2}\s*|\d{1,2}월\S{0,3}\s*)?(내가\s*)?((올려야|상신해야|써야|작성해야)\s*(할|하는|될|되는)|올릴)\s*(기안|품의|결재)\S{0,2}\s*(문서\s*)?((뭐|있|찾|알려|보여|어떤|남)[^:]{0,12})?[?？.!\s]*$|^\s*(내가\s*)?(기안|품의)\s*(을|를)?\s*((올려야|상신해야|써야|작성해야)\s*(할|하는|될|되는)|올릴)\s*(거|것|게|건)\S{0,2}\s*((뭐|있|찾|알려|보여|남)[^:]{0,12})?[?？.!\s]*$|^\s*(내가\s*)?(지금\s*|이번\s*주\S{0,2}\s*|오늘\s*)?((상신|기안)\s*(해야\s*(할|하는|될|되는)|할)|(올려야|상신해야|써야|작성해야)\s*(할|하는)\s*(기안|품의))\s*(거|것|게|건|문서|기안|일)?\S{0,2}\s*((초안|준비|정리|뭐|있|찾|알려|보여|남)[^:]{0,14})?[?？.!\s]*$/,
        formAsk: /(상신|기안서?|품의서?)(?!\S*(한\s*바|했|하였|하겠|하는|드린|드리))(?!\s*(예정|완료))[^.!?\n]{0,18}?(부탁|요청\s*(드|합|바)|바랍|바라|주시기|주세요|주십시)|(?:기안|상신|품의)\s*하(?:시고|시기|세요|십시)/, formDays: 45, awayRe: /출장|부재|휴가|연차|휴직|vacation|on leave|business trip|out of (?:the )?office/i, awayAhead: 10,
        team: /^\s*(내가\s*)?(팀|팀원|팀원들)\s*(에|에게|한테)\s*(부탁|요청)한\s*(자료|것|거|건).{0,6}(누가|누구|안\s*낸|냈|답|모였|현황|어디까지).{0,14}$|^\s*(자료\s*)?취합\s*(현황|상황|어디까지).{0,10}$/,
        again: /^\s*(아직\s*)?(안|못)\s*(낸|준|보낸|답한|회신한)\s*(사람|분)\S{0,3}\s*(한테|에게|께)?\S{0,2}\s*(다시|한\s*번\s*더)?\s*(물어|여쭤|요청|재촉|독촉|메일|확인).{0,14}$/,
        // 이름을 댄 재촉: "○○ 책임님한테 재촉 메일 써줘" — 그분이 맡은 일이 아니라 '내가 그분께 부탁하고 답을 못 받은 것'
        poke: /^(?!.*(될까|되나|해도|할까|[A-Z]{3,}-\d))\s*([가-힣]{2,4}?)\s*(책임|매니저|팀장|이사|부장|차장|과장|선임|수석|대리|사장)?\s*(매니저)?\s*님?\s*(한테|에게|께)\s*((내가\s*)?(부탁|요청)한\s*\S{1,5}\s+|아직\s*|답\s*(안|못)\s*\S{1,4}\s*|다시\s*(한\s*번\s*)?)*(재촉|독촉|리마인드|회신\s*요청|답\s*달라|물어|여쭤)[^:?？]{0,18}$/,
        pokeAsk: /부탁\s*(드|합|해)|바랍|주세요|주시기|주십시|요청\s*(드|합)|[까요나]\s*[?？]/, pokeNot: /(업무\s*)?참조\s*(부탁|바랍)\S*|수고하\S*|요청을\s*받\S*|[^.!?\n\/]*(있으면|있으시면|경우|필요하시면)\s*[^.!?\n\/]*(말씀|알려|연락)[^.!?\n\/]*/g,
        priv: /trip\.com|agoda|booking\.com|airbnb|hotels?\.com|expedia|skyscanner|korean\s*air|asiana|대한항공|아시아나|제주항공|진에어|티웨이|에어부산|에어서울|여행\s*$|여행사|투어\s*$|eximbay|야놀자|여기어때/i,
        // 🏖 내가 자리를 비울 때 넘길 일 — "다음 주에 자리를 비운다고 적힌 메일" 을 찾아 주고 남의 출장을 내 출장으로 적은 글을 써 줬다(2026-12-29 실측)
        cover: /^(?!.*(누가|팀에서|우리\s*팀|[:：]))(?=.{8,70}$)(?=.*(내가|나한테|나에게|제가|내\s*가))(?=.*((자리\S{0,2}\s*비[운우울]\S*|출장\s*\S{0,3}|휴가\s*\S{0,3}|연차\s*\S{0,3}|부재\S*|없는)\s*(사람|분|동료|팀원)|[가-힣]{2,4}\s*(책임|매니저|팀장|님)\S*\s*.{0,8}(자리\S{0,2}\s*비|출장|휴가|연차|부재|없는\s*동안)))(?=.*(대신|맡아|맡을|챙겨|챙길|넘겨\s*받|봐\s*(줘|야|달)))/,
        coverMail: /^(?=.{6,60}$).*(그|이)\s*(사람|분)\s*들?\s*(한테|에게|께).*(메일|글)\S*\s*(좀\s*)?(써|작성|만들|준비|초안)/,
        hand: /^(?!.*(누가|팀원|(출장|휴가|연차|부재)\s*(자(?!리)|(간|가는|가시는|가신|가\s*있는|중인)\s*(사람|분|동료|책임|매니저))|비[운우울]\S*\s*(사람|분|동료)|[가-힣]\s*님(이|은|의)|넘겨\s*받|출장비|정산|프로젝트|모델|양산|새\s*담당|메일\s*원문))(?=.{4,60}$).{0,24}(자리\s*(를\s*)?(좀\s*)?비[우운울]|휴가|연차|출장|부재|(없는|비운)\s*동안).{0,24}(넘겨|넘기|넘길|인계|맡겨|맡기|맡길|대신\s*(할|봐|챙))|^(?!.*(프로젝트|모델|양산|새\s*담당|누가|님(이|은|의)))\s*(내\s*)?(업무\s*)?(인수\s*)?인계\s*(할\s*(거|것|일)|목록|자료|문서|글|서)?\S{0,2}\s*(좀\s*)?(준비|정리|만들|써|작성|뽑)[^:：]{0,10}$|^(?=.{6,45}$)(?!.*(님|팀원|동료|사람|프로젝트|모델|메일|부탁한|부탁받|맡긴|넘긴|하고\s*간\s))(?=.*(쉬|휴가|연차|출장|자리\s*(를\s*)?비))(?=.*(누구|누굴|누군|뭐|뭘|무엇))(?=.*(부탁|맡기|맡겨|넘기|넘겨|인계))(?=.*(가야|갈까|가면|해야|놔야|둬야|할까|좋을|돼))/,
        handOne: /^(?!.*[:：])(?=.{4,40}$).*(급한|먼저|첫|중요한)\s*(거|것|건|일)?\S{0,2}\s*.{0,8}(넘기|넘길|인계|맡길|맡기)\S*\s*.{0,10}(글|메일|써|작성)/,
        sheet: /^\s*(모인|받은|온)\s*(답|답변|회신|자료)\S{0,2}\s*(한\s*장|표|모아|정리).{0,16}$/,
        next: /^\s*(?:(?:그럼|그러면|이제|자|좋아|네|응|오케이)[,.]?\s+)?(그\s*)?(다음|나머지|남은|못\s*넣은)\s*(거|것|건|메일|답장|카드|초안)?\S{0,2}\s*(마저\s*|좀\s*|전부\s*|다\s*)*(보여|처리|준비|써|펼쳐)?\s*(해|하자)?\s*(줘|주세요|줄래|봐)?\s*[.?!]*\s*$|^\s*(좀\s*)?더\s*(보여|해|줘|있어|없어)\S*(\s*(줘|주세요))?\s*[.?!]*\s*$|^\s*또\s*(뭐|다른\s*거)\S*\s*(있어|없어|남았어)\S*\s*[.?!]*\s*$/,   // 목록 뒤의 "다음 거 보여줘"·"나머지도 해줘" — 16가지 말투를 하나도 못 알아들었다(2026-12-29)
        left: /^\s*(?:(?:그럼|이제|자)[,.]?\s+)?(?:아직\s*)?(?:(?:할\s*(?:일|거)(?:은|는|이|가)?\s*)?(?:(?:뭐|몇\s*(?:개|건))(?:가|이)?\s*(?:더\s*)?)?남(?:았|아)\S{0,4}|(?:아직\s*)?(?:안\s*한|못\s*한|남은)\s*(?:거|것|건)\s*(?:뭐\S{0,3}(?:\s*있\S{0,3})?|있어|몇\s*개\S{0,3}|알려\s*줘))\s*[.?!]*\s*$/,   // 목록 뒤의 "뭐 남았어?" 에 간트의 지난 틀 줄 100여 건을 냈다(2026-12-29 실측)
        first: /^\s*내일\s*(은\s*)?(첫|(제일|가장|맨)?\s*먼저\s*할)\s*(번째\s*)?(할\s*)?일\S{0,2}\s*(뭐\S*|무엇\S*|알려\s*줘)?\s*[.?？]*\s*$/,
        stat: /^\s*(할\s*일\s*준비|업무\s*에이전트|에이전트)\s*(기록|성적|통계)\s*(좀)?\s*(보여|알려)?\s*(줘)?\s*[.?]*\s*$/,
        // 개발 프로젝트의 일(이름 → 낱말). 여기 안 걸리면 고르지 않는다
        work: [
            ['불량·막힘', /불량|이슈|간섭|파손|떨어짐|빛샘|잔상|오동작|재현|defect|failure|issue\b|fail\b/i, 30],
            ['시험·인증', /신뢰성|시험|수명|진동|환경시험|인증|성적서|\bESD\b|\bEMI\b|\bEMC\b|\bUL\b|\bCB\b|reliab|certif/i, 26],
            ['승인·결재', /승인|결재|approval|검토\s*(요청|부탁)|확정/i, 22],
            ['샘플·시제품', /샘플|시제품|시료|sample|proto|\bFA\b|출고|출하/i, 20],
            ['부품 납기·단종', /납기|입고|단종|\bEOL\b|재고|소진|lead\s*time|L\/T|발주/i, 20],
            ['도면·BOM', /도면|회로도|\bBOM\b|펌웨어|firmware|\bF\/W\b|\bEDID\b|\bEC[OR]\b|라벨|바코드|\blabel|artwork|아트웍|거버|\bPCB\b|\bSOP\b|사양|spec\b|견적|quotation|\bRFQ\b|단가|기구\s*비용|agile|이관/i, 12]
        ],
        noise: /급여|연차|근무\s*(계획|변동)|교육\s*(안내|신청|참석)|사무용품|행사|회식|경조|송년|신년|안전\s*관리|현황\s*(조사|업데이트)|(매출|마감)\s*(자료|서류|일정)|마감자료|계산서|세금|렌트|주간\s*업무\s*보고|신간|광고|세미나|설문|tech\s*day|spam/i,
        stageKo: [[/RELIAB/i, '신뢰성 시험'], [/IMPROV/i, '개선'], [/TOOL/i, '금형'], [/PROTO\s*DR/i, 'Proto DR'], [/PROTO|SPL/i, 'Proto 샘플'], [/DESIGN/i, '설계'], [/RFQ|KICK/i, '기획'], [/CERT/i, '인증']],
        // 같은 일인지 보는 한·영 짝(뒤 메일 찾기) — 여기에 한 줄 더하면 된다
        pairs: [/커넥터|connector/i, /패널|panel|\bLCM\b/i, /케이블|하네스|cable|harness/i, /유리|glass/i, /컨버터|converter/i, /터치|touch|\bTSP\b/i, /라벨|label/i, /가스켓|gasket|foam/i, /견적|quotation|\bquote/i, /승인원|approval\s*sheet/i, /도면|drawing/i, /펌웨어|firmware|\bF\/W\b|\bFW\b/i, /브라켓|bracket/i, /재고|inventory|stock/i, /빛샘|light\s*leak/i, /진동|vibration/i, /인증서|성적서|certificate|test\s*report/i],
        firm: /[가-힣A-Za-z]{2,}(?:전자|테크|상사|산업|비젼|비전|화학|정밀|코리아|세미컨덕터)|\b[A-Z]{3,}\b/g, firmNot: /^(KTK|KORTEK|PCB|PBA|BOM|LCM|LED|LCD|[A-Z]HD|MVD|TVD|TPR|TSP|USB|HDMI|DVI|PDF|SET|SPL|MOQ|ESD|EMI|EMC|JIG|PNL|ECO|ECR|FOR|THE|AND)$/,
        // 명단이 결재를 요구할 때 틀로 쓸 지난 문서 찾기: 제목 낱말이 달라 양식 이름으로만 잇는 것은 여기에 한 줄
        apvNeed: /상신|기안서|기안\s*(부탁|요청|바랍)|결재\s*(올|요청|부탁)/, apvForms: [{ mail: /승인원/, form: /원자재\s*승인\s*결과서/ }],
        apvStop: /^(요청|확인|회신|메일|알림|안내|공유|작성|상신|기안서|기안|부탁|대상|구성|제품|자재|관련|까지|드립니다|sap|건|re|fw|fwd|the|for)$/i, apvSame: [[/^update$/i, '업데이트'], [/^더미$/, 'dummy']],
        // 같은 열인데 이름만 다른 것(지난 문서 표 ↔ 명단 표)
        apvCols: [/담당팀|개발팀|팀명/, /담당자|개발담당/, /제품\s*상태|상태/, /제품코드$|자재코드$|^코드$/, /내역/, /합계|총액/],
        styleMax: 8, bodyMax: 1500
    };
    var P = window.PM_AGENT, DAY = 864e5, LS = 'gantt_pm_agent_v1', RUN = null, INST = 0, PENDSTYLE = null, SENT = {};
    // 개인 예약·결제 알림(여행사·항공사·숙소·결제 대행)은 업무 자료가 아니다 — 보낸 사람으로만 가른다(제목의 '항공 운임' 은 업무다). 편지함 목록은 주소 없이 이름만 온다
    /* 급여·평가·개인 카드처럼 남에게 보이면 안 되는 제목 — 규칙은 js/04a 한 곳(_isPrivMail). 보관함뿐 아니라 간트 메일·편지함에서 온 것도 같이 거른다(2026-12-30) */
    function privSj9(s, b) { return !!(window._isPrivMail && window._isPrivMail(s, b)); }
    function privSe(s) { s = String(s || ''); return P.priv.test(s) || !!(window.QA_PRIVATE_SENDER && window.QA_PRIVATE_SENDER.test(s)); }
    var BOT = /no-?reply|\(JIRA\)|mailer-daemon|^admin@/i, KIND = { reply: '✉️ 답장', nudge: '⏰ 회신 요청', apv: '📋 결재 문의', list: '📑 명단', due: '📌 기한 요청' }; function kindOf(c) { return c.apw ? '🔏 고객 승인 확인' : c.shipc ? '🚢 출하일 확인' : KIND[c.kind]; } function shipWhen(c) { return c.shipDue < t00() ? '출하 약속 ' + md(c.shipDue) + ' 이 지남, 생산이 더 늦음' : '출하 약속 ' + md(c.shipDue) + ' 까지 ' + Math.max(0, Math.round((c.shipDue - t00()) / DAY)) + '일, 생산이 더 늦음'; }
    function on() { try { return localStorage.getItem('gantt_pm_agent_off') !== '1'; } catch (e) { return true; } }
    function me() { return String(window._appUserKey || window._nasAccount || '').toLowerCase().replace(/[^a-z0-9._-]/g, ''); }
    function t00() { var d = new Date(); return +new Date(d.getFullYear(), d.getMonth(), d.getDate()); }
    function md(t) { var d = new Date(t); return (d.getMonth() + 1) + '/' + d.getDate(); }
    function cut(s, n) { s = String(s || '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1) + '…' : s; }
    function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
    // 같은 글을 되풀이해 푼다(할 일을 한 번 모을 때 9만 번, 서로 다른 글은 4천) → 푼 것을 기억하고 베껴 준다
    var EMC = new Map(), DAC = new Map();
    function emails(s) { s = String(s || ''); var v = EMC.get(s); if (!v) { if (EMC.size > 8000) EMC.clear(); EMC.set(s, v = emails0(s)); } return v.slice(); }
    function emails0(s) { var h = {}; return (String(s || '').match(/[\w.+\-]+@[\w\-]+(?:\.[\w\-]+)+/g) || []).map(function (x) { return x.toLowerCase(); }).filter(function (x) { return h[x] ? false : (h[x] = 1); }); }
    var NMC = new Map(); // 할 일을 한 번 모을 때 6만 번 넘게 불린다 — 같은 글이면 다시 풀지 않는다
    function nmOf(s) { s = String(s || ''); var v = NMC.get(s); if (v === undefined) { if (NMC.size > 5000) NMC.clear(); NMC.set(s, v = nmOf0(s)); } return v; }
    function nmOf0(s) { return String(s || '').replace(/<[^>]*>/g, '').replace(/["']/g, '').replace(/\(.*$/, '').replace(/\/.*$/, '').trim() || emails(s)[0] || ''; }
    // 메일에 적힌 카드번호는 화면에도 AI 에도 넘기지 않는다(2026-12-29 — 전표 부탁 메일에 법인카드 번호가 그대로 있었다)
    function hideCard(s) { return String(s || '').replace(/(^|[^\d])\d{4}([-\s])\d{4}\2[\d*]{4}\2[\d*]{4}(?!\d)/g, '$1[카드번호 가림]'); }
    // 메일에 적힌 비밀번호 — 단추로 다시 그리는 화면은 js/149 의 가림을 지나지 않는다. 보낼 글(c.body·인용문)에는 쓰지 않는다
    function hs9(s) { return window._qaHidePw9 ? window._qaHidePw9(s) : String(s == null ? '' : s); }
    function own(b) { b = hideCard(b); return (window._qaMailOwn ? window._qaMailOwn(b) : String(b || '').replace(/\s+/g, ' ').trim()).split(/\s*\(주\)코텍\s*기술연구소|\s*Kortek Corporation R&D/)[0]; }
    // 줄기 열쇠 = 제목 전체(문답의 _qaSubjBase 는 앞마디만 남겨 "고객>제품>…" 제목이 전부 한 줄기가 된다)
    // 주소 줄을 쉼표로 나누기(따옴표 안의 쉼표는 그대로). 정규식은 받는 사람이 많으면 길이의 제곱으로 느려졌다
    function addrs(s) { var O = [], q = 0, a = 0; s = String(s); for (var i = 0; i < s.length; i++) { var c = s.charCodeAt(i); if (c === 34) q ^= 1; else if (c === 44 && !q) { O.push(s.slice(a, i)); a = i + 1; } } O.push(s.slice(a)); return O; }
    var OWN9 = new WeakMap();   // 같은 메일을 물을 때마다 다시 자르지 않는다(메일 3천 통에 0.8초)
    function ownOf(m) { var o = OWN9.get(m); if (!o || o.s !== m.body2000) { o = { s: m.body2000, b: own(m.body2000) }; OWN9.set(m, o); } return o.b; }
    function key(s) { var x = String(s || '').normalize('NFC').replace(/\s+/g, ' ').trim().toLowerCase(), p; do { p = x; x = x.replace(/^(\[[^\]]{1,12}\]\s*)?(re(\s*\[\d+\])?|trả lời|fw|fwd|답장|회신|전달|回复|答复|转发)\s*[:：]\s*/i, ''); } while (x !== p); return x.replace(/[^0-9a-z가-힣]+/g, '') || '-'; }
    // 답장하며 제목 끝을 바꾼 것까지 같은 줄기로 — 앞이 20자 넘게, 짧은 쪽의 65% 넘게 같을 때
    function rel(G, k) {
        if (!k) return []; if (G.R[k]) return G.R[k]; var L = [];
        Object.keys(G.T).forEach(function (j) { var n = 0, m = Math.min(j.length, k.length); while (n < m && j.charCodeAt(n) === k.charCodeAt(n)) n++; if (j === k || (n >= 20 && n >= m * 0.65)) L = L.concat(G.T[j]); });
        return G.R[k] = L.sort(function (a, b) { return a.t - b.t; });
    }
    function workOf(s) { var W = P.work.filter(function (w) { return w[1].test(s); }); return W.sort(function (a, b) { return b[2] - a[2]; })[0] || null; }

    // ── 기억: 이 PC + NAS 의 내 파일(다른 PC 에서도 같은 것을 또 내지 않게) ──
    // 성적은 종류와 숫자만 — 그대로·빈칸만 채움·고침(고친 비율의 합 chg)·건너뜀. 이름·제목·내용은 넣지 않는다
    var CNT = ['asis', 'filled', 'edited', 'chg', 'skip'];
    function blank() { return { seen: {}, cnt: {}, style: [], shown: {}, dec: [], at: 0 }; }
    function mem() { try { return Object.assign(blank(), JSON.parse(localStorage.getItem(LS) || '{}')[me()] || {}); } catch (e) { return blank(); } }
    function keep(d) { try { var a = JSON.parse(localStorage.getItem(LS) || '{}'); a[me()] = d; localStorage.setItem(LS, JSON.stringify(a)); } catch (e) { /* 저장 공간이 없으면 이번 화면에서만 */ } }
    var _pulled = false, NASOK9 = null;
    // 두 PC 의 기록을 합친다 — 한쪽만 남기면 다른 PC 에서 건너뛴 것이 다시 나온다. 같은 건은 더 최근 기록이 남는다
    function merge(L, N) {
        var c = {}, s = Object.assign({}, L.seen), h = {};
        Object.keys(N.seen).forEach(function (k) { if (!s[k] || (N.seen[k].at || 0) >= (s[k].at || 0)) s[k] = N.seen[k]; });
        Object.keys(Object.assign({}, L.cnt, N.cnt)).forEach(function (k) { var a = L.cnt[k] || {}, z = N.cnt[k] || {}; c[k] = {}; CNT.forEach(function (n) { c[k][n] = Math.max(a[n] || 0, z[n] || 0); }); });
        var sh = Object.assign({}, L.shown); Object.keys(N.shown || {}).forEach(function (k) { var a = sh[k], z = N.shown[k]; sh[k] = !a ? z : { n: Math.max(a.n, z.n), day: Math.max(a.day, z.day), keep: a.keep || z.keep }; });
        var dc = {}; (L.dec || []).concat(N.dec || []).forEach(function (r) { if (!dc[r.id] || (r.at || 0) > (dc[r.id].at || 0)) dc[r.id] = r; });
        return { dec: Object.keys(dc).map(function (k) { return dc[k]; }).sort(function (a, b) { return a.t - b.t; }), shown: sh, seen: s, cnt: c, style: N.style.concat(L.style).sort(function (x, y) { return (x.at || 0) - (y.at || 0); }).filter(function (o) { return !h[o.t] && (h[o.t] = 1); }).slice(-P.styleMax), at: Math.max(L.at || 0, N.at || 0) };
    }
    async function pull() {
        if (_pulled || !me() || !window.nasAppFile) return;
        try {
            var r = await window.nasAppFile.get(P.folder + '/' + me() + '.json', { json: true }); _pulled = true;
            if (r) keep(merge(mem(), Object.assign(blank(), r)));
        } catch (e) { /* 못 읽으면 이 PC 것으로 — 이때는 올리지 않는다 */ }
    }
    async function edit(fn) {
        await pull(); var d = mem(), lim = Date.now() - 60 * DAY; fn(d); d.at = Date.now(); d.dec = (d.dec || []).filter(function (r) { return r.t > lim; });
        Object.keys(d.seen).forEach(function (k) { if (d.seen[k].at < lim) delete d.seen[k]; else if (d.seen[k].at < t00()) { delete d.seen[k].sj; delete d.seen[k].who; delete d.seen[k].say; } }); keep(d);   // 제목·이름은 '오늘 한 일' 에만 쓰므로 다음 날 지운다
       
        NASOK9 = 0; if (_pulled && me() && window.nasAppFile) { try { var rp = await window.nasAppFile.put(P.folder + '/' + me() + '.json', d); NASOK9 = rp && rp.ok === false ? 0 : 1; } catch (e) { /* 이 PC 에는 남아 있다 */ } }
    }
    function tally(kind, how, pct) { return function (d) { var c = d.cnt[kind] = d.cnt[kind] || {}; CNT.forEach(function (n) { c[n] = c[n] || 0; }); c[how]++; if (how === 'edited') c.chg += pct || 0; }; }
    // 준비한 글을 어떻게 고쳤나 — 빈칸 자리만 바뀌었으면 '채움', 아니면 바뀐 글자 비율(두 글자씩 겹치는 정도로)
    function howSent(a, b) {
        a = String(a || ''); b = String(b || ''); if (a === b) return { how: 'asis', pct: 0 };
        var S = a.split(/\[확인 필요[^\]]*\]/), at = 0; if (S.length > 1 && S.every(function (s) { var i = b.indexOf(s, at); if (i < 0) return false; at = i + s.length; return true; })) return { how: 'filled', pct: 0 };
        var g = function (s) { var h = {}, n = 0; s = s.replace(/\s+/g, ' '); for (var i = 0; i < s.length - 1; i++) { var k = s.substr(i, 2); h[k] = (h[k] || 0) + 1; n++; } return { h: h, n: n }; }, A = g(a), B = g(b), c = 0; Object.keys(A.h).forEach(function (k) { c += Math.min(A.h[k], B.h[k] || 0); });
        return { how: 'edited', pct: Math.max(1, Math.round(100 * (1 - 2 * c / Math.max(1, A.n + B.n)))) };
    }
    function score(cnt) {
        var K = Object.keys(KIND).filter(function (k) { return cnt[k]; }), T = { asis: 0, filled: 0, edited: 0, chg: 0, skip: 0 }; if (!K.length) return '';
        var ln = function (nm, c) { var n = (c.asis || 0) + (c.filled || 0) + (c.edited || 0) + (c.skip || 0); return '| ' + [nm, n, c.asis || 0, c.filled || 0, c.edited || 0, c.edited && c.chg ? Math.round(c.chg / c.edited) + '%' : '-', c.skip || 0, n ? Math.round(100 * ((c.asis || 0) + (c.filled || 0)) / n) + '%' : '-'].join(' | ') + ' |'; };
        K.forEach(function (k) { CNT.forEach(function (n) { T[n] += cnt[k][n] || 0; }); });
        return '| 종류 | 처리 | 그대로 | 빈칸만 채움 | 고쳐서 | 고친 비율 | 건너뜀 | 받아들인 비율 |\n|---|---|---|---|---|---|---|---|\n' + K.map(function (k) { return ln(KIND[k], cnt[k]); }).join('\n') + (K.length > 1 ? '\n' + ln('합계', T) : '') + '\n\n받아들인 비율 = 그대로 보냈거나 빈칸만 채워 보낸 것. 종류와 숫자만 기록합니다.';
    }

    // 받은·보낸 편지함 30일치. 한 번에 500통이 상한이라 닷새씩 나눠 읽는다(5분 기억). 못 간 날짜는 from 으로 알린다
    var BXC = null;
    // 📚 한 프로젝트의 메일을 편지함·보관함까지 합쳐서(다른 파일도 쓴다). 편지함 메일은 프로젝트가 안 적혀 있어 같은 제목 고리로 잇는다 — 그 고리가 여러 프로젝트에 걸리면 many, 셋이 넘으면 뺀다. 제목이 조금 달라도 이슈 번호가 같으면 잇는다(by:'issue')
    // [{ t, sj, from, who, to, cc, body, mine, src:'app'|'card'|'box', part(앞부분만), by:'own'|'guess'|'thread'|'issue', many, m }] 새 것부터
    function mailsIn(T, file, from) {
        var L = [], IS = {}, no = function (x) { var m = /\(([A-Z][A-Z0-9]{2,9}-\d{1,5})\)|\[([A-Z][A-Z0-9]{2,9}-\d{1,5})\]/.exec(x.sj); return m ? m[1] || m[2] : ''; };
        Object.keys(T || {}).forEach(function (k) { T[k].forEach(function (x) { var c = x.ps.length && no(x); if (c) x.ps.forEach(function (p) { (IS[c] = IS[c] || {})[p] = 1; }); }); });
        Object.keys(T || {}).forEach(function (k) {
            var U = {}; T[k].forEach(function (x) { x.ps.forEach(function (p) { U[p] = 1; }); }); var n = Object.keys(U).length;
            T[k].forEach(function (x) {
                if ((from && x.t < from) || /postmaster|mailer-?daemon/i.test(x.se) || /^delivery (failure|status)|^undeliver/i.test(x.sj)) return; var c = x.ps.length ? '' : no(x), by = x.ps.length ? (x.ps.indexOf(file) >= 0 ? 'own' : '') : x.guess ? (x.guess === file ? 'guess' : '') : k !== '-' && U[file] && n <= 3 ? 'thread' : c && IS[c] && IS[c][file] ? 'issue' : ''; if (!by) return;
                L.push({ t: x.t, sj: x.sj, from: x.se, who: x.w, to: x.to, cc: x.cc, body: x.b, mine: !!x.mine, src: x.part ? 'box' : x.card ? 'card' : 'app', part: x.part ? 1 : 0, by: by, many: by === 'own' ? x.ps.length : by === 'thread' ? n : by === 'issue' ? Object.keys(IS[c]).length : 1, m: x.m || null });
            });
        });
        return L.sort(function (a, b) { return b.t - a.t; });
    }
    var MC9 = null;
    async function mails(file, o) {
        o = o || {}; var f = String(file || '').replace(/\.json$/i, ''); if (!MC9 || Date.now() - MC9.at > 18e4) { var p = gather(function () { }); MC9 = { at: Date.now(), p: p }; p.catch(function () { MC9 = null; }); } var G = await MC9.p;
        return { ok: G.S.some(function (s) { return s.file === f; }), box: G.box, boxFrom: G.boxFrom, L: mailsIn(G.T, f, o.days ? Date.now() - o.days * DAY : 0) };
    }
    // 👉 글에서 그분을 부르고 부탁한 부분. 부르지 않았으면 혼자 받은 글일 때만. 부탁하는 말이 없으면 ''
    function pokeSeg(b, nm, alone) {
        var s = segFor(b, nm, alone);
        return s && P.pokeAsk.test(s.replace(P.pokeNot, ' ')) ? s.trim() : '';
    }
    function segFor(b, nm, alone) {
        b = String(b || '').replace(/\s+/g, ' '); var re = /([가-힣]{2,4})\s*(책임|매니저|팀장|이사|부장|차장|과장|선임|수석|대리|사장)\s*(매니저)?\s*님/g, C = [], m, s = ''; while ((m = re.exec(b))) C.push({ n: m[1], i: m.index });
        var i = C.map(function (c) { return c.n; }).indexOf(nm); if (i >= 0) { for (var j = i + 1; j < C.length && C[j].i - C[j - 1].i < 18; j++); s = b.slice(C[i].i, j < C.length ? C[j].i : undefined); } else if (alone && !C.length) s = b;
        return s.trim();
    }
    // 제목에서 흔한 말을 뺀 한글 낱말
    function subjW(sj) { return (String(sj || '').match(/[가-힣]{2,}/g) || []).map(function (s) { return s.replace(/(으로|에서|까지|부터|에|의|을|를|은|는|이|가)$/, function (z) { return s.length - z.length >= 2 ? '' : z; }); }).filter(function (s, i, z) { return !/^(요청|회신|확인|검토|견적|관련|자료|진행|업무|내용|샘플|일정|양산|개발|내부|협조|문의|송부|공유|전달|신규|적용|생산|사전|준비|답장|전달|건|건의|추가|수정|안내|현황|업데이트|결과|시험)/.test(s) && z.indexOf(s) === i; }); }
    // 메일 묶음 가운데 그 낱말이 나오는 비율이 p 안인 드문 말인가 — '변경·고객·향후' 둘이 같다고 이으면 94쌍 중 90쌍이 틀렸다(2026-12-29 실측)
    function rareW(G, s, p) {
        if (!G || !G.T) return true; var D = G.df9 || (G.df9 = { X: Object.keys(G.T).map(function (k) { return G.T[k].map(function (x) { return x.sj + ' ' + x.b; }).join(' ').replace(/\s+/g, ''); }), N: {} }); if (D.N[s] === undefined) D.N[s] = D.X.filter(function (z) { return z.indexOf(s) >= 0; }).length;
        return D.N[s] <= Math.max(5, D.X.length * p);
    }
    // 제목을 바꿔 나에게 보낸 답 — 부탁한 제목의 한글 낱말(흔한 말 빼고) 둘 이상이 그 뒤 그분이 나에게 쓴 글에 있으면 답이다(2026-12-29 실측: 업체 도면을 다른 제목으로 넘겨줬는데 아직 답이 없다고 했다)
    function newSubj(G, e, x) {
        var W9 = subjW(x.sj).filter(function (s) { return rareW(G, s, 0.015); }); if (W9.length < 2) return null;
        var Y = null; Object.keys(G.T).forEach(function (k) { G.T[k].forEach(function (y) { if (Y || y.mine || y.t <= x.t + 6e4 || emails(y.se)[0] !== e || !toMe(G, y) || emails(y.to).length > 4) return; var z = (y.sj + ' ' + y.b).replace(/\s+/g, ''); if (W9.filter(function (s) { return z.indexOf(s) >= 0; }).length >= 2) Y = y; }); }); return Y;
    }
    function pokeOf(G, e, nm, now) {
        var O = []; Object.keys(G.T).forEach(function (k) {
            var x = null, s = ''; G.T[k].forEach(function (y) { if (!y.mine || now - y.t > P.nudgeMax * DAY) return; var to = emails(y.to).filter(function (a) { return a.split('@')[0] !== G.id; }), g = pokeSeg(y.b, nm, to.length === 1 && to[0] === e);   // 받는 사람 칸은 다 저장되지 않는 메일이 있다 → 글에서 이름을 불렀으면 그분께 한 부탁이다
                 if (g && (!x || y.t > x.t)) { x = y; s = g; } });
            if (!x) return; var from = function (y) { return y.t > x.t + 6e4 && mailsOf(G, y).indexOf(e) >= 0; }; if (rel(G, k).some(from) || G.T[k].some(from) || newSubj(G, e, x)) return;
            var c = { kind: 'nudge', poke: s, key: 'k|' + e.split('@')[0] + '|' + k + '|' + Math.round(x.t / 6e4), k: k, x: x, sj: x.sj, txt: s, f: x.ps[0] || x.guess || '', who: nm, to: e, t: x.t, ask: [], rows: [], age: Math.max(0, Math.ceil((t00() - x.t) / DAY)) }; c.score = c.age; c.work = workOf(c.sj + ' ' + s) || ['확인 요청', 0, 22]; c.st = stageOf(G, c.f); if (hid(mem().seen[c.key], now)) return;
            if (later(G, c).some(function (a) { return a.by && a.np && toMe(G, a.y); })) return; O.push(c);
        });
        return O.sort(function (a, b) { return b.score - a.score; });
    }
    async function poke(q) {
        var nm = P.poke.exec(q)[2], A = ((window.tabData || {}).addressBook || []).filter(function (a) { return a && a.name === nm && emails(a.email).length; }), E = A.map(function (a) { return emails(a.email)[0]; }).filter(function (e, i, z) { return /@kortek\./.test(e) && z.indexOf(e) === i; }); if (E.length !== 1) return false;
        var H = window._ganttQaHistory, u = push('user', q), b = push('ai', '🧑‍💼 ' + nm + ' 님께 부탁하고 답을 못 받은 메일을 찾는 중…', { pending: true }), G = null, L = []; H = window._ganttQaHistory;
        try { G = await gather(function () { }); L = pokeOf(G, E[0], nm, Date.now()); } catch (e) { L = []; } [b, u].forEach(function (z) { var i = H.indexOf(z); if (i >= 0) H.splice(i, 1); });
        if (!L.length) return false; G.poke = { L: L, nm: nm }; var r0 = RUN; await run(q, 'poke', G); if (RUN === r0 || RUN.how !== 'poke') return true;
        var N = []; RUN.L.forEach(function (c, i) { if (wdays(c.t, Date.now()) < P.nudgeMin) N.push(i + 1); });
        say('내가 ' + nm + ' 님께 부탁한 글 가운데 메일로 답을 못 받은 것입니다. 전화나 메신저로 받으신 답은 모르니, 이미 들으신 것은 건너뛰어 주세요.' + (N.length ? '\n\nℹ️ ' + N.join('·') + '번은 부탁한 지 근무일 ' + P.nudgeMin + '일이 안 됐습니다. 답은 열에 여덟이 사흘 안에 옵니다.' : '')); return true;
    }
    async function boxAll(days, inn) {
        if (BXC && Date.now() - BXC.at < 3e5) { if (inn) inn(BXC); return BXC; } if (window._gwEnsureLogin) { var l = await window._gwEnsureLogin(function () { }); if (l && l.ok === false) return null; } if (inn) inn(1);
        var ymd = function (t) { var d = new Date(t); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }, U = {}, t0 = t00(), low = 0;
        // 문답(js/109)이 읽은 편지함을 같이 쓴다 — 어디까지 읽었는지(from)를 알려 줄 때만. 없으면 예전처럼 따로 읽는다
        try { var sh = window._qaBoxLater9 ? await window._qaBoxLater9(t0 - days * DAY) : null; if (sh && sh.length && sh.from) return BXC = { at: Date.now(), L: sh.map(function (x) { return { t: x.t, sj: x.sj, f: x.f, to: x.to, c: x.c, sent: false /* 내가 보낸 것은 쓰는 쪽이 내 이름·주소로 가린다 */ }; }), from: sh.from }; } catch (e) { /* 따로 읽는다 */ }
        var get = async function (fo, a, z) { var j = await (await fetch('http://127.0.0.1:5000/gw/mail/recent?limit=500&folder=' + fo + '&from=' + ymd(a) + '&to=' + ymd(z))).json(); if (!j || j.ok === false) throw new Error((j && j.message) || '편지함 응답 없음'); (j.mails || []).forEach(function (x) { U[fo + x.id] = { t: +new Date(x.at), sj: String(x.subject || ''), f: String(x.from || ''), to: String(x.to || ''), c: String(x.preview || '').replace(/^\s*이메일\s*서명\s*/, '').split(/\s(?:From|보낸\s*사람)\s*:/)[0].trim(), sent: fo === 'Sent' }; }); return j.mails || []; };
        // 닷새씩 나눠 한꺼번에(차례로 6.4초 → 2.1초, 통수 같음). '어디부터 봤나' 는 최근부터 끊기지 않고 읽힌 데까지만
        var Z = []; for (var z = t0; z > t0 - days * DAY; z -= 5 * DAY) Z.push(z); var no = function () { return null; };
        var R = await Promise.all(Z.map(function (z) { return get('Inbox', z - 4 * DAY, z).catch(no); }).concat([get('Sent', t0 - days * DAY, t0).catch(no)])); if (!Object.keys(U).length) return null;
        for (var q = 0; q < Z.length && R[q] && R[q].length; q++) low = Math.min.apply(null, R[q].map(function (x) { return +new Date(x.at); }));
        return BXC = { at: Date.now(), L: Object.keys(U).map(function (k) { return U[k]; }), from: low };
    }

    // 사람이 거의 늘 건너뛰는 종류는 뒤로(빼지는 않는다) — 네 번 넘게 겪고 열에 일곱 넘게 건너뛰었을 때만
    // 답장의 급한 정도 — 내가 실제로 답했는지를 가른 것만 본다(188통: 이름을 부름 75%↔28%, 밖의 사람이 걸림 60↔39, 나만 받음 55↔37).
    // 다시 물었는지·일정 낱말·급하다는 말·다음 단계가 가까운지는 차이가 없었다. 14일 지난 뒤에 답한 것은 8% 뿐이라 오래된 것은 올리지 않는다
    function urge(G, c) { var x = c.x, a = c.age; return Math.round(c.work[2] / 2) + (calledMe(G, x) ? 24 : 0) + (emails(x.to + ',' + x.cc + ',' + x.se).some(function (e) { return !/@kortek\.(co\.kr|vn|com)$/.test(e); }) ? 12 : 0) + (emails(x.to).length === 1 ? 10 : 0) + (a <= 1 ? 14 : a <= 3 ? 8 : a <= 7 ? 4 : a <= 14 ? 0 : -16) - (c.part ? 8 : 0); }
    // 여러 날 나왔는데 손대지 않은 것 — 뒤로 보내고 계속 볼지 묻는다. 기한이 남은 것은 그대로 둔다. 기록은 열쇠의 지문과 날수뿐
    function sid(k) { return hash(String(k)); }
    /** 되풀이해 오는 시스템 알림은 제목의 남은 날수만 다르다 — 하나를 "했어" 하면 다음 날 다른 제목이 대신 나왔다(2026-12-31). 한 뒤에 새로 온 알림은 다시 보인다 */
    function sysKey9(sj) { return 's|' + sid(String(sj).replace(/\d+\s*일\s*(이\s*)?남/, '남')); }
    function sysSeen9(M, x) { var S = (M || {}).seen || {}, a = S[sysKey9(x.sj)], b = S['s|' + sid(x.sj)]; a = a && b ? (a.at > b.at ? a : b) : a || b; return a && !(x.t > a.at) && !(a.how === 'later' && Date.now() >= (a.until || 0)) ? a : null; }
    function stale(c, M) { var s = (M.shown || {})[sid(c.key)]; c.many = s && !s.keep ? s.n : 0; if (c.many >= P.manyMax && !(c.dleft != null && c.dleft >= 0)) c.score -= P.manyBy; else c.many = 0; return c; }
    function count(L) { return function (d) { var t = t00(); d.shown = d.shown || {}; L.forEach(function (c) { var k = sid(c.key), s = d.shown[k] = d.shown[k] || { n: 0, day: 0 }; if (s.day !== t) { s.n++; s.day = t; } }); Object.keys(d.shown).forEach(function (k) { if (t - d.shown[k].day > 45 * DAY) delete d.shown[k]; }); }; }
    function cool(cnt, kind) { var c = (cnt || {})[kind], n = c ? (c.asis || 0) + (c.filled || 0) + (c.edited || 0) + (c.skip || 0) : 0; return n >= P.coolMin && c.skip / n >= P.coolRate ? P.coolBy : 0; }

    // 근무일로 센다 — 연휴·주말이 끼면 이틀 만에 다시 여쭙게 된다
    // 이미 다룬 것 — 미룬 것(later)은 그날이 되면 다시 나온다
    function hid(s, now) { return !!s && (s.how === 'later' ? now < (s.until || 0) : s.how !== 'skip' || now - s.at < P.hideDays * DAY); }
    // 📎 첨부를 보고 답하라는 메일인가 — '첨부' 를 말한 문장과 부탁이 붙어 있을 때만. 메일 끝의 보안 안내문("이 메시지 및 첨부파일은…")은 아니다
    function attSay(b) {
        var L = String(b || '').split(/-{3,}\s*Original|\nFrom\s*:/)[0].split(/\n|(?<=[.!?])\s/).filter(function (q) { return !/이\s*메\s*시\s*지\s*및|첨부\s*파일에\s*있는\s*정보|및\s*첨부\s*파일은|confidential|intended\s*(only|solely)/i.test(q); });
        for (var i = 0; i < L.length; i++) if (/첨부|별첨|attached|attachment/i.test(L[i]) && /(확인|검토|회신|의견|작성|제출|업데이트|수정|점검|삭제|참조|참고)[^.\n]{0,16}(요청|부탁|바랍|주)|주세요|주시기|까요|[?？]|please/i.test(L.slice(Math.max(0, i - 1), i + 3).join(' '))) return L[i].trim();
        return '';
    }
    // 본문에 붙은 그림(image001.png 등)은 첨부로 세지 않는다
    function attFiles(A) { return (A || []).map(function (a) { return String((a && a.name) || ''); }).filter(function (n) { return n && !/^(image\d*(\s*\(\d+\))?|clipboardImage\d*|~WRD\d+|attachment_\d+)(\.\w+)?$/i.test(n); }).map(function (n) { return /^대용량 첨부파일/.test(n) ? '대용량 첨부(메일 안의 링크)' : n; }); }
    function attOf(b, A) { var s = attSay(b), n = attFiles(A); return s || n.length ? { s: cut(s, 90), n: n } : null; }
    function attLine(c) { return !c.att ? '' : c.att.n.length ? (c.att.s ? '첨부를 보고 답해야 합니다: ' : '붙어 온 파일이 있습니다: ') + c.att.n.slice(0, 3).map(function (n) { return cut(n, 46); }).join(', ') + (c.att.n.length > 3 ? ' 외 ' + (c.att.n.length - 3) + '개' : '') : '첨부를 보고 답해야 하는 메일입니다(파일 이름은 읽지 못했습니다)'; }
    // 상대가 스스로 적은 날 — "12/18 까지 회신드리겠습니다"·"차주 중 올리겠습니다". 끝난 일·부탁하는 말·60일 넘는 날은 아니다
    function vowed(b, t) {
        var L = String(b || '').slice(0, 900).split(/[.\n!]/), day = new Date(t).getDay(), VW = /(?:드리|하|올리|보내|넘기|마치)겠|(?:할|될)\s*예정|예정입|예정이|(?:발송|입고|출하|출고|송부|전달|납품|도착|완료)\s*(?:이\s*|은\s*)?(?:가능\s*(?:합니다|할\s*것|하십니다|해\s*보)|예정(?![인일]))|소요\s*(?:될|예상|예정|됩니다)/;   // 업체는 '차주 월요일 발송가능합니다', '2주정도 소요예상됩니다' 로 적는다(2026-12-29 실측)
        for (var i = 0; i < L.length; i++) {
            var s = L[i], d = 0; if (!VW.test(s) || /부탁|바랍|감사하겠|요청\s*드|했습|되었|완료\s*했/.test(s)) continue;
            var m = /(\d{1,2})\s*(?:\/|월)\s*(\d{1,2})/.exec(s); if (m && +m[1] >= 1 && +m[1] <= 12 && +m[2] >= 1 && +m[2] <= 31) { d = +new Date(new Date(t).getFullYear(), m[1] - 1, +m[2]); if (d - t < -200 * DAY) d = +new Date(new Date(t).getFullYear() + 1, m[1] - 1, +m[2]); }
            else if (/내일|명일|익일/.test(s)) d = t + DAY; else if (/금주|이번\s*주|차주|다음\s*주/.test(s)) { var nx = /차주|다음\s*주/.test(s), wd = /(?:금주|이번\s*주|차주|다음\s*주)\s*(월|화|수|목|금|토|일)\s*(?:요일)/.exec(s), k = wd ? '월화수목금토일'.indexOf(wd[1]) + 1 : /주말/.test(s) ? 7 : 5; d = t + Math.max(nx ? 1 : 0, (nx ? 7 : 0) + k - (day || 7)) * DAY; }
            else if ((m = /(\d{1,2})\s*(주|일)\s*(?:(?:정도|가량|간|이내|내|후|뒤)\s*(?:후|뒤|에|내|이내|정도)?\s*(?:소요|발송|입고|출하|출고|송부|전달|납품|도착|완료)|소요)/.exec(s)) && +m[1] > 0) d = t + m[1] * (m[2] === '주' ? 7 : 1) * DAY;
            if (d && d - t > -DAY && d - t < 60 * DAY) return { d: new Date(d).setHours(0, 0, 0, 0), s: cut(s.replace(/[\u200b-\u200f\ufeff]/g, '').replace(/\s+/g, ' ').replace(/["“”]/g, '').trim().replace(/^안녕하(?:십니까|세요)\s*[?,]?\s*/, '').replace(/^[가-힣]{2,4}\s*(?:책임매니저|책임|매니저|팀장|부장|과장|차장|선임|수석|이사|대표|사장)님?\s*[,.!]?\s*/, ''), 90) };
        }
        return null;
    }
    // 📋 "ECO 를 올리겠다" 는 약속은 결재 문서로 지켜진다 — 그 뒤 같은 사람이 올린 문서에 같은 6자리 번호가 있으면 지킨 것(2026-12-29 실측: 이미 올라간 ECO 를 언제 올리느냐고 물으려 했다). 번호가 없으면 단정하지 않는다
    function filed(x, v, docs) {
        if (!/상신|기안|의뢰서|E\.?C\.?[OR]/i.test(v.s)) return null; var six = function (s) { return String(s || '').match(/(?:^|[^\d])\d{6}(?!\d)/g) || []; }, C = six(v.s).concat(six(x.sj)).map(function (c) { return c.slice(-6); }), w = nmOf(x.w).replace(/\s/g, ''); if (!C.length || !w) return null;
        return (docs || []).filter(function (d) { return d.t > x.t - DAY && String(d.w || '').replace(/\s/g, '').indexOf(w) >= 0 && C.some(function (c) { return six(d.sj + ' ' + d.b).some(function (z) { return z.slice(-6) === c; }); }); }).sort(function (a, b) { return a.t - b.t; })[0] || null;
    }
    // ✅ 다른 부서가 제목을 바꿔 보낸 완료 알림("[등록 및 수정완료] …") — 같은 6자리 번호와 같은 낱말 둘이 제목에 있을 때만. 75일치에서 둘이고 둘 다 맞았다(2026-12-29 실측)
    function closedBy(x, all) {
        var six = function (s) { return (String(s || '').match(/(?:^|[^\d])\d{6}(?!\d)/g) || []).map(function (z) { return z.slice(-6); }); }, C = six(x.sj), W = (String(x.sj || '').replace(/^((re|fw|fwd|회신|전달)\s*[:：]\s*)+/ig, '').match(/[가-힣]{2,}|[A-Za-z]{3,}/g) || []).filter(function (w) { return !/^(문의|요청|확인|관련|회신|완료|등록|수정|변경)$/.test(w); }); if (!C.length || W.length < 2) return null;
        return (all || []).filter(function (y) { return !y.mine && y.t > x.t && /(등록|수정|변경|처리|전환|반영)\S{0,8}\s*완료/.test(y.sj) && !/(완료\s*(예정|요청|일)|미\s*완료)/.test(y.sj) && six(y.sj).some(function (c) { return C.indexOf(c) >= 0; }) && W.filter(function (w) { return y.sj.indexOf(w) >= 0; }).length >= 2; })[0] || null;
    }
    // 🔁 같은 제목으로 되풀이해 오는 요청 — 적을 때까지 날마다 다시 온다. 근무일 하루라도 안 왔으면 그때 풀린 것이라 새로 센다
    function nth(x, all) { var L = (all || []).filter(function (y) { return !y.mine && y.sj === x.sj && y.to === x.to && y.t <= x.t; }).sort(function (a, b) { return b.t - a.t; }), n = 1; while (L[n] && wdays(L[n].t, L[n - 1].t) <= 1) n++; return { n: n, t0: L.length ? L[n - 1].t : x.t }; }
    function nthSay(o) { return (o.due ? ' · **' + md(o.due) + (o.due < t00() ? ' 기한 지남' : ' 까지') + '**' : '') + (o.n > 1 ? ' · ' + md(o.t0) + '부터 ' + o.n + '번째' : ''); }
    // 보관함과 간트에 들어온 결재 문서
    function apvDocs(S) {
        var O = [], put = function (m, b) { if (m && m.approval) O.push({ t: +new Date(String(m.date || '').replace(' ', 'T')), w: m.approval.drafter || m.sender || '', sj: String(m.subject || ''), b: String(m.body2000 || '') + ' ' + (b || '') }); };
        try { var L = window.TaskInbox ? (window._qaCards ? window._qaCards() : window.TaskInbox.load()) : []; (Array.isArray(L) ? L : L.items || []).forEach(function (c) { if (c) put(c.mailRaw, (c.task || {})['상세내용']); }); } catch (e) { /* 보관함을 못 읽으면 간트 것만 */ }
        (S || []).forEach(function (s) { (s.gd || []).forEach(function (r) { if (Array.isArray(r) && r._mailRaw) put(r._mailRaw, r[(s.ci || {}).content]); }); }); return O;
    }
    function wdays(a, b) {
        var d = new Date(a), e = new Date(b), n = 0; d.setHours(0, 0, 0, 0); e.setHours(0, 0, 0, 0); if (d >= e) return 0; d.setDate(d.getDate() + 1);
        if (typeof window.countWorkingDays === 'function') return window.countWorkingDays(+d, +e); for (; d <= e; d.setDate(d.getDate() + 1)) if (d.getDay() % 6) n++; return n;
    }
    // 결재 문서 머리의 결재란에 찍힌 날짜들(문서번호 앞까지)
    /* 같은 문서를 읽는 중이거나 방금(2분) 읽었으면 그것을 쓴다. 못 읽었거나 날짜가 없던 것은 남기지 않는다 */
    var SGN9 = {};
    function signDates(id) { var o = SGN9[id]; if (o && Date.now() - o.at < 12e4) return o.p; o = SGN9[id] = { at: Date.now() }; o.p = signRead(id); o.p.then(function (L) { if (!L.length && SGN9[id] === o) delete SGN9[id]; }, function () { if (SGN9[id] === o) delete SGN9[id]; }); return o.p; }
    /** 아직 안 끝난 내 결재 — { open: [{ d, t, W }], old: [두 달 넘은 것의 글] } */
    function apvOpen(DL, my, now, all) {
        var O = { open: [], old: [] }; (DL || []).forEach(function (d) {
            if (/완료|반려|취소|회수|임시/.test((d.status || '') + (d.apprStatus || '')) || !String(d.currentUsers || '').trim()) return; var t = +new Date(d.draftedAt);
            var W = String(d.currentUsers).trim().split(/[\s,]+/).filter(function (n) { return n !== my; }); if (!W.length) return;
            if (!all && now - t > P.apvOld * DAY) { O.old.push(md(t) + ' "' + cut(d.title, 50) + '" (지금 ' + W.join(', ') + ' 차례)'); return; } if (all || wdays(t, now) >= P.apvMin) O.open.push({ d: d, t: t, W: W });
        }); return O;
    }
    /** 그 결재와 같은 양식으로 끝난 지난 문서 — 보통 며칠 걸리는지 보려고 */
    function apvLike(DL, o) { return DL.filter(function (x) { return sameForm(x.formName, o.d.formName) && /완료/.test(x.status || ''); }).slice(0, P.apvPast); }
    async function signRead(id) {
        var j = await (await fetch('http://127.0.0.1:5000/gw/approval/body-html?docId=' + id)).json(); if (!j || !j.ok || !j.html) return [];
        var h = String(j.html).replace(/<(style|script)[\s\S]*?<\/\1>/gi, '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').split(/문\s*서\s*번\s*호/)[0];
        return (h.match(/20\d\d\/\d\d\/\d\d/g) || []).map(function (s) { return +new Date(s.replace(/\//g, '-') + 'T00:00:00'); }).sort(function (x, y) { return x - y; });
    }
    // 양식 이름에 낱말이 하나 끼어 바뀌는 일이 있다 → 짧은 쪽 낱말이 모두 들어 있으면 같은 양식
    function sameForm(a, b) { if (a === b) return true; var A = String(a || '').split(/[\s/·]+/).filter(Boolean), B = String(b || '').split(/[\s/·]+/).filter(Boolean), S = A.length < B.length ? A : B, L = S === A ? B : A; return S.length >= 2 && S.every(function (w) { return L.indexOf(w) >= 0; }); }
    // 같은 양식의 지난 문서가 끝나기까지 걸린 근무일 { med, lo, hi, n }
    function usual(L) { var S = L.filter(function (n) { return n >= 0; }).sort(function (a, b) { return a - b; }); return S.length < 2 ? null : { med: S[Math.floor(S.length / 2)], lo: S[0], hi: S[S.length - 1], n: S.length }; }

    // 글 안에서 내 이름을 부르고 그 문장(이나 뒤 두 문장)에서 부탁한 메일 — 실제로 57건 중 42건에 답했다. 참고·참석만 바라는 말은 부탁이 아니다
    function calledMe(G, x) {
        if (x.mine || !G.my || String(x.b).indexOf(G.my) < 0) return false; var S = String(x.b).split(/-{3,}\s*Original|\nFrom\s*:/)[0].slice(0, 1200).split(/[.?!](?=\s)|\n/), Q = String(x.b).slice(0, 1200);
        var rq = function (s) { return !!s && /(확인|회신|검토|협의|작성|제출|업데이트|전달|송부|공유|처리|발표|준비|등록|상신)[^.\n]{0,24}(부탁|바랍|주세요|주시기|요청\s*드)|알\s*수\s*있을까요|[가-힣]까요\s*$|[가-힣]\?/.test(s) && !/(참조|참고|참석|언제든지|있으시면|있으면)/.test(s); };
        return Q.indexOf(G.my) >= 0 && S.some(function (s, i) { return s.indexOf(G.my) >= 0 && (rq(s) || rq(S[i + 1]) || rq(S[i + 2])); });
    }
    // 사람이 아니라 사내 시스템이 나 한 명에게, 내 품목을 적어 보낸 확인 요청 — 회신이 아니라 시스템에 적는다
    function sysAsk(G, x) { var e = emails(x.se)[0] || '', T = emails(x.to); return !x.mine && /@kortek\./.test(e) && !bookOf().some(function (a) { return String(a.email).toLowerCase() === e; }) && T.length === 1 && T[0].split('@')[0] === G.id && /(확인|업데이트|작성|입력)\s*(을|를)?\s*요청/.test(x.sj + ' ' + x.b) ? (String(x.b).match(/(^|[^\d])\d{6}(?!\d)/g) || []).length : 0; }
    // 나 한 명에게 온 근태 수정 요청(그 뒤 신청이 승인되지 않은 것)과 사내 앱의 기한 알람 — 개발 일이 아니어도 내가 직접 해야 한다. 21일치에서 셋이 조용히 빠졌다(2026-12-29 실측)
    // ⏳ "○○ 자산의 반납까지 3일 남았습니다" — 사내 시스템이 나에게만 보낸 남은 날. 받은 날에 더해 날짜로 바꾼다
    function leftOf(x) { var m = /(\d{1,2})\s*일\s*(?:이\s*)?남았/.exec(x.sj || ''); return m && /반납|대여|자산|만료|비밀번호|계정|라이선스|제출|기한/.test(x.sj) ? (function (d) { d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + +m[1]); return +d; })(new Date(x.t)) : 0; }
    // 👤 우리 팀장님이 나를 이름으로 불러 맡긴 일 — "부탁" 같은 말이 없어 두 건이 조용히 빠졌다(75일에 2건, 2026-12-29 실측). 인사평가·참석자 명단은 뺀다
    function bossOf(G) { var B = bookOf(), my = B.filter(function (a) { return String(a.email).toLowerCase().split('@')[0] === G.id; })[0]; return !my || /팀장/.test(my.title || '') ? [] : B.filter(function (a) { return a.dept === my.dept && a.name !== a.dept && /^팀장/.test(String(a.title || '')); }); }
    function bossSay(G, x, boss) {
        if (x.mine || !G.my || !boss.some(function (a) { return emails(x.se).indexOf(String(a.email).toLowerCase()) >= 0 || nmOf(x.w) === a.name || (a.nameEn && nmOf(x.w) === a.nameEn); }) || /인사\s*평가|평가\s*(결과|등급)|연봉|성과급/.test(x.sj + ' ' + x.b)) return '';
        var b = String(x.b).replace(/\s+/g, ' ').split(/\s감사합니다|\s\S+\([가-힣]{2,4}\)\s*\|/)[0], g = G.my.length === 3 ? G.my.slice(1) : G.my, m = new RegExp(G.my + '(?:\\s*(?:책임매니저|책임|선임|매니저|수석)\\s*님?\\s*[.,!:]|\\s*님?\\s*[.!:])\\s*(.+)$').exec(b) || new RegExp('^\\s*(?:[가-힣]{2,4}\\s*[,/]\\s*)*' + g + '(?:아|이|씨|님)?\\s*[.,!:]?\\s+(.+)$').exec(b);
        if (!m || /^(?:많이|[가-힣]{2,4}\s*(?:,|외|참석))/.test(m[1])) return ''; return cut(m[1].split(/\s(?=[가-힣]{2,4}\s*(?:책임매니저|책임|선임|매니저|수석)\s*님?\s*[.,!])/)[0], 160);
    }
    function bossJobs(G, now, M) {
        var bs = bossOf(G), O = []; if (!bs.length) return O; Object.keys(G.T).forEach(function (k) { G.T[k].forEach(function (x) { if (now - x.t > P.lookDays * DAY) return; var s = bossSay(G, x, bs), y; if (!s || hid(M.seen['m|' + Math.round(x.t / 6e4)], now)) return; y = rel(G, k).filter(function (z) { return z.mine && z.t > x.t; })[0]; O.push({ t: x.t, sj: x.sj, w: bs[0].name, s: s, part: !!(x.part && !x.m), re: y ? y.t : 0 }); }); }); return O.sort(function (a, b) { return b.t - a.t; });
    }
    // 🔗 팀장님이 맡기신 일을 두고 다른 제목으로 온 부탁(답 안 한 것) — 제목 낱말 둘 이상이 그 글에 있을 때만 잇고, 그 답장을 앞으로 올린다(2026-12-29 실측: 도면 확인 부탁이 밀려나고 맡기신 일은 '끝난 일인지' 만 물었다)
    function bossTie(B, C, G) {
        (B || []).forEach(function (o) { var W9 = subjW(o.sj).filter(function (s) { return !/^(제작|추진|지시|회의|보고)/.test(s) && rareW(G, s, 0.008); }), Y = W9.length < 2 ? [] : C.filter(function (c) { if (c.kind !== 'reply' || !c.x || c.t <= o.t) return false; var z = (c.x.sj + ' ' + c.x.b).replace(/\s+/g, ''); return W9.filter(function (s) { return z.indexOf(s) >= 0; }).length >= 2; }).sort(function (a, b) { return b.t - a.t; }); if (!Y.length) return; o.tie = { t: Y[0].t, w: Y[0].who, sj: Y[0].sj }; Y[0].score = (Y[0].score || 0) + 30; });
    }
    function bossLine(o) { return md(o.t) + ' ' + o.w + ' 팀장님: "' + hs9(cut(o.s, 70)) + '"' + (o.part ? ' (편지함 앞부분만 보임)' : '') + ' — ' + (o.tie ? '아직 남은 일: ' + md(o.tie.t) + ' ' + o.tie.w + ' 님이 부탁하신 "' + cut(o.tie.sj, 50) + '" 에 답하신 글을 못 찾았습니다' : o.re ? md(o.re) + ' 에 같은 제목으로 쓰신 글이 있습니다. 끝난 일인지 봐 주세요' : '그 뒤 같은 제목으로 쓰신 글이 없습니다'); }
    // 📤 "정리해서 ○○팀으로 전달해 달라" 에는 부탁한 분이 아니라 그 팀에 보낸 글이 답이다 — 다 한 일을 안 한 일로 세고 있었다
    function relayed(G, x) {
        var m = /([가-힣]{2,6}?)(?:팀)?\s*(?:으로|로|에게|에|께)\s*(?:바로\s*|직접\s*)?(?:전달|공유|송부|회신)/.exec(x.b), to = m && m[1].replace(/팀$/, ''); if (!to || to.length < 2 || /^(메일|아래|첨부|파일|회의|다음)$/.test(to)) return null;
        var bs = String(x.b).slice(0, m.index), ij = G.my ? bs.lastIndexOf(G.my) : -1; if (ij >= 0) bs = bs.slice(ij + G.my.length);   // 나를 부른 뒤의 말만 — 앞의 인사말 두 낱말이 우연히 맞아 엉뚱한 메일을 근거로 댔다
        var wd = (bs.match(/[가-힣]{3,}/g) || []).map(function (w) { return w.replace(/(으로|에서|까지|하고|해서|[은는이가을를도의비및])$/, ''); }).filter(function (w, i, a) { return w.length >= 2 && a.indexOf(w) === i && !(G.my && w.indexOf(G.my) === 0) && !/^(이메일|수신자|회의|내용|담당|제품|각자|참고|우선|지정|추가|업데이트|안녕|책임|매니저|업무|관련|요청|부탁|확인)/.test(w); }), B = bookOf(), hit = null, hn = 1;
        Object.keys(G.T).forEach(function (k) { G.T[k].forEach(function (y) {
            if (!y.mine || y.t <= x.t || y.t - x.t > 14 * DAY) return; var E = emails(y.to), ok = String(y.to).indexOf(to) >= 0 || B.some(function (a) { return E.indexOf(String(a.email).toLowerCase()) >= 0 && (String(a.dept || '').indexOf(to) >= 0 || a.name === to); });
            var n9 = ok ? wd.filter(function (w) { return (y.sj + ' ' + y.b).indexOf(w) >= 0; }).length : 0; if (n9 > hn || (hit && n9 === hn && y.t < hit.t)) { hit = y; hn = n9; }
        }); }); return hit;
    }
    function sysNote(G, x, all) { var T = emails(x.to); if (x.mine || (T.length && (T.length > 1 || T[0].split('@')[0] !== G.id))) return false; if (/^\s*\[기한\s*알람\]/.test(x.sj) || (T.length === 1 && leftOf(x))) return true; return T.length === 1 && /이상\s*근태/.test(x.b) && !(all || []).some(function (y) { return !y.mine && y.t > x.t && /신청(문서)?[^\n]{0,12}승인/.test(y.sj) && /근무\s*(계획|변동)/.test(y.sj); }); }
    // 📮 반송 알림 — 알림에는 주소가 앞부분에 안 보이므로, 바로 앞(4분 안)에 내가 보낸 메일을 시각으로 찾는다. 둘 이상이면 모두 적는다
    function bounces(M, now) {
        var S = M.filter(function (y) { return y.mine; }), O = []; M.forEach(function (x) {
            if (x.mine || now - x.t > P.hideDays * DAY || !/^\s*(delivery (failure|status notification)|undeliver|mail delivery failed|반송)/i.test(x.sj) || O.some(function (o) { return Math.abs(o.t - x.t) < 6e4; })) return;
            var N = S.filter(function (y) { return x.t - y.t > -9e4 && x.t - y.t < 24e4; }), U = []; N.forEach(function (y) { if (!U.some(function (u) { return u.sj === y.sj; })) U.push(y); }); O.push({ t: x.t, Y: U });
        }); return O.sort(function (a, b) { return b.t - a.t; });
    }

    // 반송 알림에는 어느 주소인지 안 보인다 → 그 주소를 넣어 보낸 메일이 거의 다 반송과 겹치면 그 주소로 본다(2026-12-29: 답이 늦는 분이 아니라 늘 참조에 넣던 옛 주소였다)
    function deadAddr(M) {
        var BT = M.filter(function (x) { return !x.mine && /^\s*(delivery (failure|status notification)|undeliver|mail delivery failed|반송)/i.test(x.sj); }).map(function (x) { return x.t; }), U = {}, N = {}, O = {}; if (BT.length < 3) return O; var t0 = Math.min.apply(null, BT.filter(function (t) { return Math.max.apply(null, BT) - t < 45 * DAY; })) - DAY;
        M.forEach(function (y) { if (!y.mine || y.t < t0) return; var k = Math.round(y.t / 6e4); (U[k] = U[k] || { t: y.t, E: {} }); emails(y.to + ',' + (y.cc || '')).forEach(function (e) { U[k].E[e] = 1; }); });
        Object.keys(U).forEach(function (k) { var ov9 = BT.some(function (t) { return t - U[k].t > -9e4 && t - U[k].t < 24e4; }); Object.keys(U[k].E).forEach(function (e) { var n = N[e] = N[e] || { n: 0, h: 0 }; n.n++; if (ov9) n.h++; }); });
        Object.keys(N).forEach(function (e) { if (N[e].h >= 4 && N[e].h / N[e].n >= 0.8) O[e] = N[e]; }); return O;
    }
    // js/41 이 참조에서 뺄 때 부른다 — 기다리지 않는다. 아직 모르면 지난번에 본 것(7일), 그것도 없으면 빈 배열
    var DEADL = null, DK9 = 'gantt_pm_dead_v1';
    function deadKeep(D) { DEADL = Object.keys(D); try { localStorage.setItem(DK9, JSON.stringify({ at: Date.now(), L: DEADL })); } catch (e) { /* 이 창에서만 기억 */ } }
    function deadAddrs() { if (DEADL) return DEADL.slice(); try { var o = JSON.parse(localStorage.getItem(DK9) || 'null'); return o && Date.now() - o.at < 7 * DAY ? (o.L || []).slice() : []; } catch (e) { return []; } }
    function deadIn(D, x) { return emails(x.to + ',' + (x.cc || '')).filter(function (e) { return D[e]; }).sort(function (a, b) { return D[b].h - D[a].h; })[0] || ''; }
    function deadSay(D, e) { return e + ' 주소로는 배달이 안 되는 것 같습니다(보내신 ' + D[e].n + '번 가운데 ' + D[e].h + '번 반송 알림)'; }

    // ── ⓪ 기한이 적힌 회신 요청(현황 조사·자료 취합…) — 프로젝트를 몰라도 버리지 않는다 ──
    // 날짜가 '회신하라' 는 말에 붙어 있을 때만. "샘플은 12/24 까지 입고" 같은 날짜는 기한이 아니다
    var DT = '(\\d{1,2})\\s*(?:\\/|월)\\s*(\\d{1,2})', VB = '(?:회신|제출|작성|송부|취합|업데이트|상신)';
    var RXD = { vb: new RegExp(VB), sj1: new RegExp('(?:기한|마감|~)[^\\d]{0,8}' + DT), sj2: new RegExp(DT + '[^\\d]{0,10}까지'), bd1: new RegExp(DT + '\\s*일?\\s*(?:\\([^)]*\\))?[^\\n.\\d]{0,14}까지[^\\n.]{0,40}' + VB), bd2: new RegExp(VB + '\\s*(?:기한|마감|일정|요청일)[^\\d\\n]{0,12}(?:20\\d\\d\\s*[.\\/년-]\\s*)?' + DT) };
    function dueAsk(sj, body, t) {
        var z = String(body || ''), o = DAC.get(z), k = t + '|' + sj; if (!o) { if (DAC.size > 6000) DAC.clear(); DAC.set(z, o = {}); } return k in o ? o[k] : (o[k] = dueAsk0(sj, z, t));
    }
    function dueAsk0(sj, body, t) {
        var z = String(body || ''); if (!RXD.vb.test(z)) return 0; z = z.split(/-{3,}\s*Original|\nFrom\s*:/)[0].slice(0, 2000); var s = String(sj || '').replace(/^((re|fw|fwd|회신|전달)\s*[:：]\s*)+/i, '');
        if (/공지|정리\s*정돈|교육/.test(s.slice(0, 30)) || !RXD.vb.test(z) || !/(부탁|바랍|주시기|주세요|주시면|요청)/.test(z)) return 0;
        var m = RXD.sj1.exec(s) || RXD.sj2.exec(s); if (m && !/회신|제출|요청|조사|취합|작성/.test(s)) m = null;
        m = m || RXD.bd1.exec(z) || RXD.bd2.exec(z); if (!m || +m[1] < 1 || +m[1] > 12 || +m[2] < 1 || +m[2] > 31) return 0;
        var b0 = new Date(t), d = new Date(b0.getFullYear(), m[1] - 1, +m[2]); if (d - b0 < -200 * DAY) d.setFullYear(d.getFullYear() + 1); return d - b0 > -DAY && d - b0 < 120 * DAY ? +d : 0;
    }
    // 📣 모두에게 온 마감 공지(월 비용 마감, 참여율 등록…) — 답장할 일이 아니라 직접 하는 일. 두 달에 네 번 왔고 네 번 다 할 일에 없었다(2026-12-29 실측). 기한이 이레 안일 때만 보이고 지나면 사라진다
    function noticeDue(sj, t) {
        var s = String(sj || '').replace(/^((re|fw|fwd|reminder|회신|전달)\s*[:：]\s*)+/i, ''); if (!/마감|등록|신청|접수|설문/.test(s) || !/공지|안내/.test(s)) return 0; var m = RXD.sj1.exec(s) || RXD.sj2.exec(s); if (!m || +m[1] < 1 || +m[1] > 12 || +m[2] < 1 || +m[2] > 31) return 0;
        var d = new Date(new Date(t).getFullYear(), m[1] - 1, +m[2]); if (d - t < -200 * DAY) d.setFullYear(d.getFullYear() + 1); return d - t > -DAY && d - t < 60 * DAY ? +d : 0;
    }
    // 🕘 "1/4 부터의 근무계획을 미리 등록" — 인사 시스템이 나에게만 보낸다. 자동 발신 주소라 통째로 빠졌다(2026-12-30 실측). 등록했는지는 메일에 안 남는다
    function regOf(y, id) { var T = emails(y.to), m = /근무\s*일자\s*[:：]?\s*(20\d\d)-(\d\d)-(\d\d)/.exec(y.c || ''); return m && /사전\s*등록\s*요청/.test(y.sj || '') && T.length === 1 && T[0].split('@')[0] === id ? { t: y.t, sj: md(+new Date(+m[1], m[2] - 1, +m[3])) + ' 부터의 근무계획 사전등록 — 이미 하셨으면 넘기세요', due: +new Date(+m[1], m[2] - 1, +m[3]), n: 1, notice: 1 } : null; }
    function notices(G, t0, M) {
        var O = {}; (G.reg || []).forEach(function (o) { var n = Math.round((o.due - t0) / DAY); if (n >= 0 && n <= 7 && !sysSeen9(M, o) && (!O['reg' + o.due] || O['reg' + o.due].t < o.t)) O['reg' + o.due] = o; }); Object.keys(G.T).forEach(function (k) { G.T[k].forEach(function (x) {
            if (x.mine) return; var u = noticeDue(x.sj, x.t), n = Math.round((u - t0) / DAY); if (!u || n < 0 || n > 7) return; var id = u + String(x.sj).replace(/\d+\s*차|re:|reminder:/gi, '').replace(/[^가-힣a-z]/gi, '').slice(0, 24), s9 = sysSeen9(M, x); if (s9) return; if (!O[id] || x.t > O[id].t) O[id] = { t: x.t, sj: x.sj, due: u, n: 1, notice: 1 };
        }); }); return Object.keys(O).map(function (i) { return O[i]; });
    }
    // 적어 달라고 한 항목(1. 2. 3. …)
    function dueItems(body) {
        var z = String(body || ''), i = z.search(/(조사|작성|회신|기재|아래)\s*항목/), L = [], re = /(?:^|\s)(\d{1,2})[.)]\s*([^\n]{2,70}?)(?=\s+\d{1,2}[.)]\s|\n|■|□|◎|$)/g, m; if (i < 0) return [];
        z = z.slice(i, i + 1200); while ((m = re.exec(z))) { if (+m[1] !== L.length + 1) { if (L.length) break; continue; } L.push(m[2].trim()); } return L.length >= 2 ? L : [];
    }
    // 번호 목록이 없으면 표 머리글(NO │ 이름 │ …)에서
    function dueCols(body) { if (!/(조사|작성|회신|기재|아래)\s*(항목|예시|양식|표)|표\S{0,2}\s*(작성|기재|채워)/.test(String(body || ''))) return []; var h = String(body || '').split('\n').filter(function (l) { return (l.match(/│/g) || []).length >= 2; })[0]; return h ? h.split('│').map(function (s) { return s.trim(); }).filter(function (s) { return s && !/^(no\.?|번호|순번|#)$/i.test(s) && !/^\d/.test(s); }).slice(0, 12) : []; }
    // 앱이 아는 칸만 채운다(나·내 부서·내 직급·프로젝트). 나머지는 빈칸
    function known(n, G, me, f) { return /^(담당자?|작성자|회신자|성명|이름|성함)(\s*\(.*\))?$/.test(n) ? G.my : /^(부서|소속|팀)(명)?$/.test(n) ? me.dept || '' : /^(직급|직책|직위)$/.test(n) ? me.title || '' : /^프로젝트(명)?$/.test(n) ? f || '' : ''; }
    function bookOf() { return ((window.tabData || {}).addressBook || []).filter(function (a) { return a && a.name && a.email; }); }
    // 단체 주소면 그 부서 사람들로 편다
    function members(list, book) { var h = {}, out = []; list.forEach(function (e) { var g = book.filter(function (a) { return a.name === a.dept && String(a.email).toLowerCase() === e; })[0], P9 = g ? book.filter(function (a) { return a.dept === g.dept && a.name !== a.dept && !/팀장/.test(a.title || ''); }) : book.filter(function (a) { return String(a.email).toLowerCase() === e; }); P9.forEach(function (a) { var k = String(a.email).toLowerCase(); if (!h[k]) { h[k] = 1; out.push({ n: a.name, e: k }); } }); }); return out; }
    // 여럿에게 간 요청은 기한이 지나면 거의 답하지 않았다(75일: 지난 15건 중 기한 뒤에 답한 것 1건, 기한 안에는 20건 중 6건) → 나를 부른 답장보다 뒤에 둔다
    // 팀에 넘길 때 내가 적은 부탁 한 문장 — 무엇을 달라고 했는지가 다시 묻는 글에서 빠졌다(2026-12-29)
    function myAsk(b) { return (String(b || '').replace(/\s+/g, ' ').split(/(?<=[.!?])\s+/).map(function (s) { return s.trim(); }).filter(function (s) { return /(부탁|요청)\s*(드립|드리|합)|바랍니다|주세요/.test(s) && s.length >= 10 && s.length <= 70 && !/^(안녕|수고|참고|참조)|(참고|참조)\s*(를|을)?\s*(부탁|바랍)/.test(s); })[0] || '').replace(/\s*[.!]+$/, ''); }
    function dues(G, t0, M, drop, fin) {
        var book = bookOf(), me = book.filter(function (a) { return String(a.email).toLowerCase().split('@')[0] === G.id; })[0] || {}, C = [], had = [], now = Date.now(), mate = function (e) { return book.some(function (a) { return a.dept === me.dept && a.name !== a.dept && String(a.email).toLowerCase() === e; }); };
        var forUs = function (x) { var z = (x.to + ',' + x.cc).toLowerCase(), E = emails(z); if (E.some(function (e) { return e.split('@')[0] === G.id; })) return 2; return E.some(function (e) { return book.some(function (a) { return a.name === a.dept && a.dept === me.dept && String(a.email).toLowerCase() === e; }); }) || /연구소['"]?\s*</.test(x.to + x.cc) ? 1 : 0; };
        Object.keys(G.T).forEach(function (k) {
            var L = rel(G, k).slice().sort(function (a, b) { return a.t - b.t; }), x = L.filter(function (y) { return !y.mine && dueAsk(y.sj, (y.m && y.m.body2000) || y.b, y.t) && forUs(y); })[0]; if (!x || had.indexOf(x) >= 0) return; had.push(x);
            var due = dueAsk(x.sj, (x.m && x.m.body2000) || x.b, x.t), left = Math.round((due - t0) / DAY); if (left < -P.duePast) return; var ae = mailsOf(G, x)[0] || '', an = bookName(ae) || nmOf(x.w), A = L.filter(function (y) { return y.t > x.t + 6e4; });
            var toAsker = function (y) { return (ae && emails(y.to + ',' + y.cc).indexOf(ae) >= 0) || String(y.to).indexOf(an) >= 0; }, done = A.filter(function (y) { return y.mine && toAsker(y); })[0]; if (done) { fin.push({ sj: x.sj, no: md(done.t) + ' 에 이미 회신함(기한 ' + md(due) + ')', due: due }); return; }
            var by = A.filter(function (y) { var e = mailsOf(G, y)[0]; return !y.mine && e && e !== ae && mate(e) && toAsker(y) && (forUs(x) === 1 || /취합|팀\s*(대표|전체)|(일괄|모아|정리)\S*\s*(회신|송부)/.test(y.b)); })[0]; if (by) { fin.push({ sj: x.sj, no: md(by.t) + ' ' + (bookName(mailsOf(G, by)[0]) || by.w) + ' 님이 팀에서 회신함(기한 ' + md(due) + ')', due: due }); return; }
            var dg = A.filter(function (y) { return y.mine && /(부탁|요청|업데이트|회신)/.test(y.b); })[0], team = dg ? members(emails(dg.to), book).filter(function (p) { return p.e.split('@')[0] !== G.id && p.e !== ae; }) : [], ans = [], miss = team;
            if (dg) { ans = team.filter(function (p) { return A.some(function (y) { return y.t > dg.t && !y.mine && mailsOf(G, y)[0] === p.e; }); }); miss = team.filter(function (p) { return ans.indexOf(p) < 0; }); }
            var key9 = 'd|' + k + '|' + Math.round(x.t / 6e4) + (dg ? '|' + ans.length + (left <= 2 ? 'z' : '') : ''), s = M.seen[key9]; if (hid(s, now)) { drop.done++; return; }
            var ti = function (n) { var a = window._addrFindByName && window._addrFindByName(n); return n + (a && a.title ? ' ' + a.title.replace('책임매니저', '책임') : '') + '님'; }, sj = cut(x.sj.replace(/^((re|fw|fwd|회신|전달)\s*[:：]\s*)+/i, ''), 120), bd9 = (x.m && x.m.body2000) || x.b, it = dueItems(bd9), it = it.length ? it : dueCols(String(bd9).split(/-{3,}\s*Original/)[0]), pf9 = projOf(G, x.sj) || x.guess || '', hi = '안녕하십니까 ' + G.my + ' 입니다.', chase = dg && miss.length, last = function (p) { return A.filter(function (y) { return y.t > dg.t && mailsOf(G, y)[0] === p.e; }).pop(); };
            C.push({ kind: 'due', key: key9, x: x, k: k, sj: x.sj, txt: x.b, f: projOf(G, x.sj) || x.guess || '', nof: 1, who: chase ? miss.map(function (p) { return p.n; }).join(', ') : an, to: chase ? miss.map(function (p) { return p.e; }).join(', ') : ae, t: x.t, age: Math.max(0, Math.ceil((t0 - x.t) / DAY)), work: ['기한 요청', 0, 30], st: null, due: due, dleft: left, ask: [], rows: [], from9: an,
                deleg: dg ? { t: dg.t, ans: ans.map(function (p) { return { n: p.n, t: last(p).t, b: cut(last(p).b.replace(/^안녕하\S*\s*/, ''), 90) }; }), miss: miss.map(function (p) { return p.n; }) } : null, items: it, score: !dg && left < 0 && emails(x.to).length >= P.bigTo && String(x.b).slice(0, 200).indexOf(G.my) < 0 ? 22 : left < 0 ? 900 + left : 999 - left, subject: 'RE: ' + sj,
                why: chase ? '팀에 부탁한 자료 ' + ansSay(ans.length, team.length) + ' — ' + cut(sj, 60) : dg ? '팀 자료가 다 모였습니다 — ' + an + ' 님께 회신' : (emails(x.to).length > 5 || forUs(x) === 1 ? '여러 분께 간 요청(내 담당이 있는지 확인) — ' : '') + cut(sj, 80),
                opts: chase || it.length ? [] : [{ b: '[확인 필요: 회신할 내용]', a: ['제 담당 중 해당하는 것이 없습니다.', '수정 사항이 없습니다.'] }],
                body: chase ? hi + '\n' + md(dg.t) + ' 에 ' + (myAsk(dg.b) ? '"' + myAsk(dg.b) + '" 라고 ' : '') + '부탁드린 "' + cut(sj, 70) + '" 건입니다.\n' + md(due) + ' 까지 취합해 회신해야 하니, 담당하신 내용의 수정 사항을 알려 주시기 바랍니다. 수정 사항이 없으면 없다고만 회신 부탁드립니다.\n수고하십시요.'
                    : hi + ' ' + ti(an) + ' !\n요청하신 건 하기와 같이 회신드립니다.\n\n' + (it.length ? it.map(function (n, i) { return (i + 1) + '. ' + n + ': ' + (known(n, G, me, pf9) || '[확인 필요: ' + cut(n.replace(/[\[\]]/g, ''), 30) + ']'); }).join('\n') : '[확인 필요: 회신할 내용]') + '\n\n수고하십시요.' });
        });
        return C;
    }

    // 답장·회신 요청은 원래 메일의 다른 받는 사람·참조를 남긴다(실제 답장 105통 중 90통이 그랬다). 앞부분만 본 메일은 참조를 모른다
    function ccOf(G, c) { var x = c.x; if (!x || !x.m || c.fwd || (c.kind !== 'reply' && c.kind !== 'nudge' && c.kind !== 'due')) return []; if (c.kind === 'due' && c.deleg && c.deleg.miss.length) return []; var T = emails(c.to); return emails(x.to + ',' + x.cc).concat(c.kind === 'nudge' ? [] : emails(x.se)).filter(function (e, i, A) { return A.indexOf(e) === i && T.indexOf(e) < 0 && e.split('@')[0] !== G.id && !BOT.test(e); }); }
    function fitCc(L) { return L.join(', ').length <= P.ccMax ? L : []; }   // 발송 도구가 1500자에서 자른다 — 몇 명만 남기느니 비우고 알린다
    function quote(c) { var x = c.x; if (!x || c.fwd || c.news || (c.kind !== 'reply' && c.kind !== 'nudge' && c.kind !== 'due')) return ''; var z = String((x.m && x.m.body2000) || x.b || '').split(/-{3,}\s*Original|\nFrom\s*:|\*{12,}|This message and attach|본\s*(전자)?\s*메일\S*\s*(및|에|은)/i)[0].replace(/\n{3,}/g, '\n\n').trim(); z = hideCard(z); return z ? '\n\n-----Original Message-----\nFrom: ' + nmOf(x.se) + '\nSent: ' + new Date(x.t).toLocaleString('ko-KR') + '\nTo: ' + cut(nmOf(x.to), 60) + '\nSubject: ' + x.sj + '\n\n' + z.slice(0, P.quoteMax) + (z.length > P.quoteMax || x.part && !x.m ? '\n…' : '') : ''; }

    // ── 자료 모으기 ─────────────────────────────────────────────
    // 답장 목록(js/109)도 편지함을 읽는데 프로젝트를 다 읽은 뒤에야 시작해 4초를 더 기다렸다(2026-12-30 실측) → 옆에서 먼저 읽어 두면 그쪽이 이어 쓴다. 로그인이 확인된 바로 뒤에 불러 로그인을 두 번 하지 않는다
    function warmBox(p) { return Promise.resolve(p).then(function (b) { return b && window._qaBoxLater9 ? window._qaBoxLater9(t00() - 20 * DAY) : null; }).catch(function () { return null; }); }
    // 가려진 탭에서 setTimeout 은 1초씩 늦어진다 → 메시지로 차례를 넘긴다
    function breath() { return new Promise(function (z) { if (typeof MessageChannel !== 'function') return z(); var c = new MessageChannel(); c.port1.onmessage = function () { c.port1.close(); z(); }; c.port2.postMessage(0); }); }
    /** 프로젝트를 다 못 읽었나 — 못 읽었으면 할 일 답에 적을 말, 다 읽었으면 '' */
    function srcBad(g) { var n = String((g && g.note) || ''); if (!g || !(g.srcs || []).length) return '프로젝트를 읽지 못해 할 일이 빠졌을 수 있음'; if (/^⚠️/.test(n)) return '프로젝트 목록을 읽지 못해 열린 프로젝트만 봄(다른 프로젝트의 할 일이 빠졌을 수 있음)'; var m = /(?:읽지 못함|could not read): ?(.+)$/i.exec(n); return m ? '읽지 못한 프로젝트가 있음: ' + cut(m[1], 120) : ''; }
    /** 모든 프로젝트 읽기 — 앱을 막 열었을 때 목록을 못 받으면 하나만 읽힌 채 답했다 → 잠깐 쉬고 두 번까지 다시 */
    async function srcAll(wait) { var g = null; for (var i = 0; i < 3; i++) { if (i && wait !== 0) await new Promise(function (z) { setTimeout(z, wait || 1500); }); g = await window._qaSourcesFor('모든 프로젝트 업무'); if (!srcBad(g)) break; } return g; }
    async function gather(step) {
        // 편지함·결재 문서함은 앱 메일을 읽는 동안 옆에서 함께 읽는다(서로 기다릴 것이 없다)
        var inn, lg = new Promise(function (z) { inn = z; }), bp = boxAll(P.nudgeMax, inn).catch(function () { return null; }), ag9 = function (f) { return f().then(function (x) { if (x && x.err) throw new Error('못 읽음'); return x; }).catch(function () { return Promise.race([lg, bp]).then(f); }); }, tl = ag9(turnList), dl = ag9(docList), vl = ag9(ecoDocs), sd0 = window._qaSaidList, due9 = dueList(); warmBox(bp); vl.then(function (x) { return ecoBodies(x); }).catch(function () { });   // 설계변경 본문은 끝에 가서 차례로 읽느라 1.4초를 놀았다   // 앞엣것이 받아 둔 것을 쓴다 — 로그인 확인 뒤 둘이 동시에 시작해 같은 메일을 두 번씩 받았다(2026-12-30 실측)
        [dl, vl, due9].forEach(function (p) { p.catch(function () { }); });   // 답장 목록은 프로젝트 파일을 따로 한 번 더 읽는다 — 뒤에 세우면 처음 물을 때 5초를 놀았다(2026-12-29 실측)
        var id = String((window._qaMailId9 && window._qaMailId9(me())) || me()).toLowerCase(), g = await srcAll(), S = (g && g.srcs) || [], now = Date.now(), tb9 = window._qaPlanTbl9 ? Promise.resolve(window._qaPlanTbl9()).catch(function () { return null; }) : null;
        var SC = schedNew(S).catch(function () { return []; });
        var my = (S.map(function (s) { return s; }), (window.getActiveUserName && window.getActiveUserName()) || ''), T = {}, AD = {}, lm = 0;
        var isMe = function (se) { return !!id && emails(se).some(function (e) { return e.split('@')[0] === id; }); };
        var addr = function (n, e) { n = nmOf(n).replace(/\s*(책임|매니저|팀장|이사|부장|차장|과장|선임|수석|님).*$/, ''); if (n && e && n.indexOf('@') < 0 && !BOT.test(e)) (AD[n] = AD[n] || {})[e] = 1; };
        // 프로젝트 하나를 풀 때마다 숨을 돌린다 — 한꺼번에 풀면 화면이 3초 멈췄다(2026-12-30 실측)
        for (var si = 0; si < S.length; si++) { await breath(); eatS(S[si]); }
        function eatS(s) {
            (s.gd || []).forEach(function (r) {
                var m = Array.isArray(r) && r._mailRaw; if (!m || m.approval || BOT.test(m.sender) || privSe(m.sender) || privSj9(m.subject, m.body2000 || m.preview)) return; var t = +new Date(String(m.date || '').replace(' ', 'T')); if (!t || t > now + DAY || t < now - 120 * DAY) return;
                addrs(m.sender + ',' + (m.to || '') + ',' + (m.cc || '')).forEach(function (x) { var e = emails(x)[0]; if (e) addr(x, e); });
                if (t < now - 75 * DAY) return; lm = Math.max(lm, t);
                var k = key(m.subject), q = T[k] = T[k] || [], h = q.filter(function (x) { return Math.abs(x.t - t) < 6e4 && x.se === m.sender; })[0];
                if (h) { if (h.ps.indexOf(s.file) < 0) h.ps.push(s.file); return; }
                q.push({ t: t, k: k, sj: String(m.subject || ''), se: String(m.sender || ''), to: String(m.to || ''), cc: String(m.cc || ''), w: nmOf(m.sender), mine: isMe(m.sender), ps: [s.file], m: m, b: ownOf(m) });
            });
        }
        // 📥 업무 보관함의 대기 메일 — 프로젝트에 아직 안 들어간 메일. 여기에 끝난 답이 들어 있을 때가 많다
        try {
            ((window.TaskInbox && (window._qaCards ? window._qaCards() : window.TaskInbox.load())) || []).forEach(function (c) {
                var m = c && c.mailRaw; if (!m || m.approval || BOT.test(m.sender) || privSe(m.sender) || privSj9(m.subject, m.body2000 || m.preview)) return; var t = +new Date(String(m.date || '').replace(' ', 'T')); if (!t || t < now - 75 * DAY || t > now + DAY) return;
                addrs(m.sender + ',' + (m.to || '')).forEach(function (x) { var e = emails(x)[0]; if (e) addr(x, e); });
                var k = key(m.subject), q = T[k] = T[k] || []; if (q.some(function (x) { return Math.abs(x.t - t) < 6e4 && x.se === m.sender; })) return; var C = ((c.matchedProject || {}).candidates || []).map(function (x) { return String(x.file_name || '').replace(/\.json$/, ''); });
                q.push({ t: t, k: k, sj: String(m.subject || ''), se: String(m.sender || ''), to: String(m.to || ''), cc: String(m.cc || ''), w: nmOf(m.sender), mine: isMe(m.sender), ps: [], guess: C.length === 1 ? C[0] : '', m: m, b: ownOf(m), card: 1 });
            });
        } catch (e) { /* 보관함을 못 읽으면 아래 편지함으로 */ }
        step('받은 편지함·보낸 편지함에서 그 뒤에 온 답을 확인하는 중…');
        // ⏱ 끝에 가서야 차례로 읽던 결재 날짜와 맡긴 일의 첨부를, 편지함을 받는 몇 초 동안 미리 읽어 둔다(2026-12-30 실측: 편지함 뒤로 3.4초). 고르는 법은 뒤와 같은 함수라 답은 그대로
        dl.then(function (D) { apvOpen(D, my, now).open.slice(0, 5).forEach(function (o) { apvLike(D, o).concat([o.d]).forEach(function (x) { signDates(x.id).catch(function () { }); }); }); }).catch(function () { });
        try { covJobs({ S: S, T: T, R: {}, F: {}, AD: AD, id: id, my: my, isMe: isMe, reg: [] }, now, mem()).forEach(function (o) { helpRead(o.x).catch(function () { }); }); } catch (e) { /* 뒤에서 다시 읽는다 */ }
        var RG9 = [], box = await bp;
        ((box || {}).L || []).forEach(function (y) {
            var rg9 = regOf(y, id); if (rg9) RG9.push(rg9); if (BOT.test(y.f) || privSe(y.f) || privSj9(y.sj, y.c)) return;
            var k = key(y.sj), q = T[k] = T[k] || []; if (q.some(function (x) { return Math.abs(x.t - y.t) < 6e5; })) return;
            q.push({ t: y.t, k: k, sj: y.sj, se: y.f, to: y.to, cc: '', w: nmOf(y.f), mine: y.sent || isMe(y.f) || (!!my && nmOf(y.f).indexOf(my) >= 0), ps: [], m: null, b: own(y.c), part: 1 });
        });
        Object.keys(T).forEach(function (k) { T[k].sort(function (a, b) { return a.t - b.t; }); });
        ((window.tabData || {}).addressBook || []).concat((window._dailyRoster && window._dailyRoster()) || []).forEach(function (r) { var e = r && emails(r.email)[0]; if (e && r.name) addr(r.name, e); });
        return { SCp: SC, reg: RG9, srcErr: srcBad(g), turn: await tl, dl: dl, vl: vl, due9: due9, sd0: sd0, tb9: tb9, S: S, T: T, R: {}, F: {}, AD: AD, id: id, my: my, isMe: isMe, box: !!box, boxFrom: (box || {}).from || 0, lm: lm };
    }
    // 같은 일의 흔적: 드문 품번(여기저기 나오는 완제품 코드·프로젝트 품번은 뺀다) · 업체 이름 · 부품 종류
    function parts(G, s) {
        var h = {}; return (String(s).match(/[A-Za-z]{1,}[\-]?\d{2,}[A-Za-z0-9\-]*\d[A-Za-z0-9\-]*|\b\d{5,}\b/g) || []).filter(function (w) {
            if (h[w] || w.length < 5 || /^(19|20)\d{6}$/.test(w)) return false; h[w] = 1; if (G.F[w] == null) { var ks = {}; Object.keys(G.T).forEach(function (k) { if (G.T[k].some(function (y) { return (y.sj + ' ' + y.b).indexOf(w) >= 0; })) ks[k] = 1; }); G.F[w] = Object.keys(ks).length; } return G.F[w] <= 8;
        });
    }
    // 업체 이름 — 그 사람이 쓴 메일(서명 포함)에 가장 자주 나온 회사 이름. 못 찾으면 회사 주소, 개인 메일 주소뿐이면 비운다
    function firmName(G, c) {
        var e = emails(c.to)[0] || '', d = e.split('@')[1] || '', H = {}, best = ''; if (!e || /kortek/i.test(d)) return '';
        Object.keys(G.T || {}).forEach(function (k) { G.T[k].forEach(function (x) { if (x.mine || emails(x.se)[0] !== e) return; firms(x.b).forEach(function (w) { if (!/[가-힣]/.test(w) || /코텍/.test(w)) return; H[w] = (H[w] || 0) + 1; if (!best || H[w] > H[best]) best = w; }); }); });
        return best || (/^(nate|naver|gmail|daum|hanmail|hotmail|outlook|kakao|yahoo|qq|163)\./i.test(d) ? '' : d);
    }
    function firms(s) { var h = {}; return (String(s).match(P.firm) || []).filter(function (w) { return !P.firmNot.test(w) && !h[w] && (h[w] = 1); }); }
    function mailsOf(G, y) { var e = emails(y.se)[0] || mailOf(G, y.w); return e ? [e] : []; }
    /** 받는 사람이 내가 아니고 나를 부르지도 않은 메일에 받은 분이 답했으면 내 몫이 아니다 — 지난 75일 255통 중 그 뒤 내가 답한 것은 12통(5%), 읽은 10통은 다른 이야기였다(2026-12-28) */
    function theirs(G, x, L) {
        var to = emails(x.to); if (!to.length || to.some(function (e) { return e.split('@')[0] === G.id; }) || (G.my && (x.to.indexOf(G.my) >= 0 || calledMe(G, x)))) return null;
        return L.filter(function (y) { return !y.mine && y.t > x.t && to.indexOf(emails(y.se)[0]) >= 0; })[0] || null;
    }
    // 👥 나에게도 온 부탁에 우리 팀 다른 분이 물은 분께 이미 답했나(같은 줄기, 이레 안). 두 달에 19건 — 여러 명에게 한 부탁은 제 몫만 답한 것도 있어 빼지 않고 적어서 뒤로 보낸다(2026-12-29 실측)
    function mateOf(G, x, L) {
        var a = emails(x.se)[0], B = bookOf(), dp = function (e) { var r = B.filter(function (b) { return String(b.email).toLowerCase() === e && b.name !== b.dept; })[0]; return r ? r.dept || '' : ''; }, me = B.filter(function (b) { return b.name !== b.dept && String(b.email).toLowerCase().split('@')[0] === G.id; })[0]; if (!a || !me || !me.dept) return null;
        return (L || []).filter(function (y) { var e = emails(y.se)[0]; return !y.mine && y.t > x.t + 6e4 && y.t - x.t < 7 * DAY && e && e !== a && dp(e) === me.dept && emails(y.to).indexOf(a) >= 0; })[0] || null;
    }
    // 답장에 새 부탁이 있나 — Re: 제목에 남은 '요청' 은 첫 메일의 말이라 보지 않는다(88통 중 11통이 그 탓에 목록에 들었다). 본문이 잘렸으면 제목도 본다
    //    '…부탁드립니다' 처럼 무엇인지 모를 말은 나에게 보낸 글일 때만 센다(다른 분께 한 부탁이 목록에 들었다)
    function askAgain(x, G) {
        var z = ((x.part || !/^\s*re\s*:/i.test(x.sj) ? x.sj + ' ' : '') + x.b).replace(/(참고|참조|양해)\s*(를|을)?\s*(부탁|바랍|요청)\S*(\s*드\S*)?|있으시\S*\s*말씀\s*부탁\S*(\s*드\S*)?/g, ''), rc = (/^\s*수신\s*[:：]\s*(.{0,60}?)(?=발신|안녕|$)/.exec(String(x.b).replace(/\s+/g, ' ')) || [])[1] || '';
        var mine = !!G && forMe(G, x) && !(/님/.test(rc) && rc.indexOf(G.my) < 0);
        return /(개선|수정|검토|확인|회신|제출|공유)\s*(을|를)?\s*(요청|부탁|바랍|필요)|주세요|주십시오|주셨으면|까요|[?？]|please|could you/i.test(z) || (mine && /(부탁|요청)\s*드립니다/.test(z));
    }
    function toMe(G, y) { return emails(y.to + ',' + y.cc).some(function (e) { return e.split('@')[0] === G.id; }) || (!!G.my && y.to.indexOf(G.my) >= 0); }
    // 나에게 한 말인가 — 참조로만 받았거나 글머리에서 다른 사람을 부르면 아니다
    function forMe(G, x) {
        var h = String(x.b).slice(0, 160), me9 = G.my, en = /^\s*(?:hi|dear|hello)\s+(?:mr\.?\s*|ms\.?\s*)?([A-Za-z]+)/i.exec(h); if (me9 && (h.indexOf(me9) >= 0 || (me9.length === 3 && new RegExp('(^|[\\s,/])' + me9.slice(1) + '(?=[\\s,.님]|$)').test(h)))) return true;
        if (!(emails(x.to).some(function (e) { return e.split('@')[0] === G.id; }) || (!!me9 && x.to.indexOf(me9) >= 0))) return false; if (en && !/^(all|team|sir|yh|park|yong)/i.test(en[1])) return false;
        return !(h.match(/[가-힣]{2,4}(?=\s*(책임|매니저|팀장|부장|과장|차장|선임|수석|이사|대표|사장)님?\s*[!,.])/g) || []).some(function (n) { return n !== me9 && String(x.w).indexOf(n) < 0; });
    }
    // 이미 답했나 — 그 뒤 내가 그 사람에게 보낸 글에 같은 품번이나 같은 부품·주제가 있으면(제목이 달라도)
    function answered(G, x) {
        var e = mailsOf(G, x)[0], w = nmOf(x.w), S = x.sj + ' ' + x.b, pt = parts(G, S), pr = P.pairs.filter(function (r) { return r.test(S); }), hit = null; Object.keys(G.T).forEach(function (k) { G.T[k].forEach(function (y) {
            if (hit || !y.mine || y.t <= x.t || !((e && emails(y.to).indexOf(e) >= 0) || (w && y.to.indexOf(w) >= 0) || (bookName(e) && y.to.indexOf(bookName(e)) >= 0))) return; var z = y.sj + ' ' + y.b;
            if (pt.some(function (p) { return z.indexOf(p) >= 0; }) || (y.t - x.t < 5 * DAY && pr.some(function (r) { return r.test(z); }))) hit = y;
        }); }); return hit;
    }
    // 부탁 뒤에 온 다른 제목의 메일 — 부탁받은 사람이 쓴 것과 같은 품번이 든 것. 겹치는 것이 많은 순
    function later(G, c) {
        var L = rel(G, c.k), prev = c.x ? L.filter(function (y) { return y.t < c.x.t; }).slice(-1)[0] : null, S = c.sj + ' ' + c.txt + (prev ? ' ' + prev.b : ''), pt = parts(G, S), fm = firms(c.txt + (prev ? ' ' + prev.b : '')), pr = P.pairs.filter(function (r) { return r.test(S); });
        var ask = {}; emails(c.to).forEach(function (e) { ask[e] = 1; }); String(c.who).split(', ').forEach(function (n) { var e = mailOf(G, n); if (e) ask[e] = 1; });
        var A = []; Object.keys(G.T).forEach(function (k) { G.T[k].forEach(function (y) {
            if (y.t <= c.t + 6e4 || L.indexOf(y) >= 0) return; var z = y.sj + ' ' + y.b, by = mailsOf(G, y).some(function (e) { return ask[e]; }), np = pt.filter(function (w) { return z.indexOf(w) >= 0; }).length, nf = fm.filter(function (w) { return z.indexOf(w) >= 0; }).length, nr = pr.filter(function (r) { return r.test(z); }).length;
            if (!np && !by) return; if (by && !np && !nf && !nr && y.ps.indexOf(c.f) < 0) return; A.push({ y: y, by: by, np: np, s: np * 6 + nf * 3 + nr * 2 + (by ? 2 : 0) + (y.ps.indexOf(c.f) >= 0 ? 1 : 0) });
        }); });
        return A.sort(function (a, b) { return b.s - a.s || b.y.t - a.y.t; });
    }
    // 이름 → 주소. 사내 주소가 하나뿐이거나 전체가 하나뿐일 때만(동명이인이면 비워 두고 사람이 적는다)
    function mailOf(G, name) { var n = nmOf(name).replace(/\s*(책임|매니저|팀장|이사|부장|차장|과장|선임|수석|님).*$/, ''), L = Object.keys(G.AD[n] || {}), K = L.filter(function (e) { return /@kortek\./.test(e); }); return K.length === 1 ? K[0] : L.length === 1 ? L[0] : ''; }

    // 다시 묻는 글은 글에서 부른 분의 주소를 앞에 — 팀 주소로만 가면 정작 부른 분이 받는 사람 칸에 없었다(2026-12-29, 5건 중 2건)
    function nudgeTo(G, who, to) { var N = String(who).split(', ').map(function (n) { return mailOf(G, n); }).filter(function (e, i, a) { return e && a.indexOf(e) === i; }); return N.concat(to.filter(function (e) { return N.indexOf(e) < 0; })).slice(0, Math.max(3, N.length + 1)); }
    function bookName(e) { var r = e && ((window.tabData || {}).addressBook || []).filter(function (a) { return a && a.name && a.name !== a.dept && String(a.email || '').toLowerCase() === e; }); return r && r.length === 1 ? r[0].name : ''; }
    // 부탁받은 사람 — 글머리에 부른 이름, 없으면 받는 사람 첫 이름(주소뿐이면 주소록 이름)
    function whoOf(G, x) {
        var h = (x.b.slice(0, 200).match(/[가-힣]{2,4}(?=\s*(책임|매니저|팀장|부장|과장|차장|선임|수석|이사|대표|사장)님?\s*[!,.])/g) || []).filter(function (n) { return n !== G.my; }); if (h.length) return h.slice(0, 2).join(', ');
        var n = nmOf(String(x.to).split(/,(?=(?:[^"]*"[^"]*")*[^"]*$)/)[0]); return bookName(emails(x.to)[0]) || n;
    }
    // 글에 적힌 프로젝트 — 파일 이름의 조각(영문·숫자 5자 이상)이 그대로 있을 때, 여럿이면 크기로 가르고 그래도 여럿이면 모름
    function projOf(G, txt) {
        var z = String(txt).toLowerCase().replace(/[^a-z0-9.가-힣]+/g, ''), best = 0, L = [];
        G.S.forEach(function (s) {
            var n = 0; String(s.file).toLowerCase().split(/[^a-z0-9.]+/).forEach(function (w) { if (/[a-z]/.test(w) && w.length >= 5 && !/^(display|content|developers)$/.test(w) && z.indexOf(w) >= 0) n = Math.max(n, w.length); });
            if (!n || n < best) return; if (n > best) { best = n; L = []; } L.push(s.file);
        });
        if (L.length > 1) { var Z = L.filter(function (f) { var i = /_0*(\d+(?:\.\d+)?)$/.exec(f); return i && z.indexOf(String(+i[1])) >= 0; }); if (Z.length === 1) L = Z; }
        return L.length === 1 ? L[0] : '';
    }
    // 지금 단계와 다음 단계 — 간트 일정(날짜는 사람이 적은 계획이다)
    var STG = {};
    function stageOf(G, f) {
        if (f in STG) return STG[f]; var s = G.S.filter(function (x) { return x.file === f; })[0], PS = window._projStatus; STG[f] = null; if (!s || !PS) return null;
        try {
            var w = { from: Date.now() - 14 * DAY, to: Date.now() }, v = PS.build(f, PS.digest(s.gd, s.ci), { cards: [], jira: {}, jiraWait: function () { return -1; }, isWeek: function () { return true; }, range: function () { return w; }, repaint: function () { } }, w), t0 = t00(), M = (v.ms || []).filter(function (m) { return m.end >= t0; }).sort(function (a, b) { return a.at - b.at; });
            var ko = function (n) { var h = P.stageKo.filter(function (x) { return x[0].test(n); })[0], c = /(1ST|2ND|3RD|\b[A-E]\b)\s*$/i.exec(String(n).trim()); return h ? h[1] + (c && !/DR/i.test(n) ? ' ' + c[1].replace(/1ST/i, '1차').replace(/2ND/i, '2차').replace(/3RD/i, '3차') : '') : String(n); }, c = M.filter(function (m) { return m.at <= t0; }).sort(function (a, b) { return a.end - b.end; })[0], n = M.filter(function (m) { return m.at > t0; })[0];
            STG[f] = { pm: String((s.meta || {}).프로젝트담당자 || ''), cur: c && { n: ko(c.name), end: c.end, d: Math.round((c.end - t0) / DAY) }, next: n && { n: ko(n.name), at: n.at, d: Math.round((n.at - t0) / DAY) } };
        } catch (e) { STG[f] = null; }
        return STG[f];
    }
    function stageLine(s) { return !s ? '' : [s.cur ? '지금 ' + s.cur.n + '(' + md(s.cur.end) + '까지, ' + s.cur.d + '일 남음)' : '', s.next ? '다음 ' + s.next.n + '(' + md(s.next.at) + ' 시작 예정)' : ''].filter(Boolean).join(' → '); }

    // ── 후보 고르기(코드만) ───────────────────────────────────────
    // 문답의 '내가 답장해야 하는 메일' 과 같은 판정(js/109). 결과가 전역에 담기므로 앞의 것을 지켜 두었다 돌려놓는다
    async function dueList() { var k = window._qaSaidList; window._qaSaidList = null; try { await window._qaReplyDue('내가 답장해야 하는 메일'); return window._qaSaidList || {}; } finally { window._qaSaidList = k; } }
    // 📬 그날 온 메일만 보기 — 나에게 부탁한 글인지, 아니면 왜 답장을 안 썼는지
    function dayRange(q) { var t = t00(), wk = t - ((new Date(t).getDay() + 6) % 7) * DAY, m = /^\s*(\d{1,2})\s*(?:\/|월\s*)\s*(\d{1,2})/.exec(q), d; if (m) { d = new Date(new Date(t).getFullYear(), m[1] - 1, +m[2]); if (+d > t) d.setFullYear(d.getFullYear() - 1); return { a: +d, z: +d + DAY, n: m[1] + '/' + m[2] + ' 에' }; } if (/^\s*지난/.test(q)) return { a: wk - 7 * DAY, z: wk, n: '지난주에' }; return /^\s*어제/.test(q) ? { a: t - DAY, z: t, n: '어제' } : /^\s*이번/.test(q) ? { a: wk, z: Infinity, n: '이번 주에' } : { a: t, z: Infinity, n: '오늘' }; }
    function inDay(G, t) { return !!G.day && t >= G.day.a && t < G.day.z; }
    function asks9(x) { return /^\s*(delivery (failure|status notification)|undeliver|mail delivery failed|반송)/i.test(x.sj) ? [] : askS(x.b).filter(function (s) { return !/(보내|되|지내)시(길|기를?)\s*바랍|^\s*(업무\s*)?(참조|참고)\s*(하시기\s*)?(부탁|바랍)/.test(s); }); }
    function askedMe(G, x) { return !x.mine && (calledMe(G, x) || (forMe(G, x) && emails(x.to).length <= P.directTo && asks9(x).length > 0)); }
    function dayWhy(G, x, D) {
        var c9 = function (s) { return String(s).replace(/\d+\s*일\s*(이\s*)?남/, '남'); }, f;
        if (D.sys.some(function (o) { return c9(o.sj) === c9(x.sj); }) || sysAsk(G, x) || sysNote(G, x, D.all)) return '답장이 아니라 그 시스템에 직접 적으셔야 합니다';
        if (/^\s*(delivery (failure|status notification)|undeliver|mail delivery failed|반송)/i.test(x.sj)) return '보내신 메일의 반송 알림입니다';
        if ((f = D.no.filter(function (o) { return o.sj === x.sj; })[0])) return f.no;
        if (D.seen('r|' + x.k + '|' + Math.round(x.t / 6e4))) return '건너뛰셨거나 미루신 것입니다';
        var af = (G.T[x.k] ? rel(G, x.k) : []).filter(function (y) { return y.t > x.t + 6e4; }), mi = af.filter(function (y) { return y.mine; })[0]; if (mi && toMe(G, x)) return md(mi.t) + ' 에 이미 답하셨습니다';
        if (af.length && askedMe(G, x)) return '같은 줄기에 ' + md(af[af.length - 1].t) + ' ' + cut(af[af.length - 1].w, 12) + ' 님의 글이 이어졌습니다';
        if (P.noise.test(x.sj)) return '안내·광고로 보입니다';
        if (!asks9(x).length) return '부탁하는 말이 보이지 않습니다' + (x.part && !x.m ? '(편지함은 앞부분만 보입니다)' : '');
        if (!toMe(G, x)) return '받는 사람에 내 이름이 없습니다';
        return emails(x.to).length > P.directTo ? '여러 분께 함께 온 글입니다' : '다른 분께 부탁한 글로 보입니다';
    }
    function dayRest(G, L, no, drop) {
        var A = [].concat.apply([], Object.keys(G.T).map(function (k) { return G.T[k]; })), M = mem(), D = { all: A, sys: drop.sys || [], no: no || [], seen: function (k) { return hid(M.seen[k], Date.now()); } }, O = [];
        A.filter(function (x) { return !x.mine && inDay(G, x.t) && !L.some(function (c) { return c.x === x; }); }).sort(function (a, b) { return b.t - a.t; }).forEach(function (x) { if (!O.some(function (o) { return o.x.sj === x.sj && o.x.w === x.w; })) O.push({ x: x, why: dayWhy(G, x, D) }); }); return O;
    }
    // 볼 것부터: 직접 적을 것 → 이미 답함·미룸 → 다른 분께 한 부탁 → 부탁 없음. 안내·광고는 한 줄로 모은다
    function daySort(O) { var rk = function (o) { return /직접 적으|반송/.test(o.why) ? 0 : /안내·광고/.test(o.why) ? 9 : /부탁하는 말/.test(o.why) ? 3 : /여러 분|다른 분|받는 사람/.test(o.why) ? 2 : 1; }; return O.map(function (o, i) { return { o: o, r: rk(o), i: i }; }).sort(function (a, b) { return a.r - b.r || a.i - b.i; }).map(function (z) { return z.o; }); }
    function dayList(O, n) { var S = daySort(O), ad = S.filter(function (o) { return /안내·광고/.test(o.why); }), R = S.filter(function (o) { return ad.indexOf(o) < 0; }), hd = R.filter(function (o) { return !/부탁하는 말|여러 분|다른 분|받는 사람/.test(o.why); }).length, L = [];
        if (R.length > n) n = Math.min(n, hd);   // 여러 날이면 나에게 한 부탁이 아닌 것은 한 줄로 모은다
        L = R.slice(0, n).map(dayLine); if (R.length > n) L.push((n >= hd ? '나에게 따로 부탁한 것이 아닌 글 ' : '그 밖에 ') + (R.length - n) + '통 — ' + R.slice(n).map(function (o) { return cut(o.x.w, 12); }).filter(function (w, i, a) { return a.indexOf(w) === i; }).slice(0, 6).join(', ')); if (ad.length) L.push('안내·광고로 보이는 것 ' + ad.length + '통 — ' + ad.slice(0, 3).map(function (o) { return cut(o.x.sj, 30); }).join(' · ')); return L; }
    function dayLine(o) { return hm(o.x.t) + ' ' + cut(o.x.w, 16) + ' — ' + cut(o.x.sj, 56) + ' → ' + o.why; }
    async function candidates(G, step) {
        var C = [], now = Date.now(), t0 = t00(), M = mem(), drop = { noise: 0, noproj: 0, nowork: 0, done: 0 }, keepL = 'sd0' in G ? G.sd0 : window._qaSaidList, had = {}, fin = [], EV9 = [].concat.apply([], Object.keys(G.T).map(function (k) { return G.T[k]; }));
        var add = function (c) {
            if (had[c.key] && !(c.call && had[c.key] !== 1)) return; if (had[c.key]) drop[had[c.key]]--; had[c.key] = 1; if (c.kind === 'reply' && c.x) { var a9 = answered(G, c.x); if (a9) { fin.push({ sj: c.sj, no: md(a9.t) + ' 에 다른 제목으로 이미 답함: "' + cut(a9.sj, 40) + '"' }); return; } var ry9 = relayed(G, c.x); if (ry9) { fin.push({ sj: c.sj, no: md(ry9.t) + ' 에 부탁받은 곳으로 보낸 글이 있음: "' + cut(ry9.sj, 50) + '"' }); return; } var cl9 = closedBy(c.x, EV9); if (cl9) { fin.push({ sj: c.sj, no: md(cl9.t) + ' ' + (bookName(emails(cl9.se)[0]) || cl9.w) + ' 님이 끝났다고 알림: "' + cut(cl9.sj, 50) + '"' }); return; } } var z = c.sj + ' ' + c.txt; c.f = c.f || projOf(G, c.sj) || '';
            if (!(G.apvAll && c.kind === 'apv') && (P.noise.test(c.sj) || (P.noise.test(c.txt.slice(0, 160)) && !workOf(c.sj)))) { drop.noise++; return; }
            var s = M.seen[c.key]; if (s && s.how === 'later' && now >= (s.until || 0)) c.late9 = c.today = 1; if (!(G.apvAll && c.kind === 'apv') && hid(s, now)) { drop.done++; return; }
            var th = c.kind === 'reply' && !c.call && c.x ? theirs(G, c.x, rel(G, c.k)) : null; if (th) { drop.done++; fin.push({ sj: c.sj, no: md(th.t) + ' 받은 분(' + (bookName(emails(th.se)[0]) || th.w) + ')이 답을 보냄' }); return; }
            c.work = workOf(z) || (c.call || c.prom || c.today || c.direct || G.apvAll ? ['확인 요청', 0, 22] : null); if (!c.work) { drop.nowork++; had[c.key] = 'nowork'; return; } if (!c.f && !c.call && !c.prom && !c.today && !G.apvAll && !(c.kind === 'reply' && c.x && !c.part && forMe(G, c.x) && emails(c.x.to).length <= P.directTo)) { drop.noproj++; had[c.key] = 'noproj'; return; }   // 나에게 직접 물은 것은 프로젝트를 몰라도 버리지 않는다
            if (c.call && c.work[2] < 22) c.work = [c.work[0], c.work[1], 22];
            c.st = stageOf(G, c.f); var pm = !!(c.st && G.my && c.st.pm.indexOf(G.my) >= 0), d = c.st && c.st.cur ? c.st.cur.d : 60;
            c.score = c.work[2] + (d <= 14 ? 25 : d <= 30 ? 16 : d <= 60 ? 8 : 0) + (c.age <= 14 ? c.age : Math.max(0, 28 - c.age)) + (pm ? 12 : 0) + (c.kind === 'apv' ? 8 : 0) - (c.part ? 8 : 0); c.cool = cool(M.cnt, c.kind); if (G.apvAll || c.today || c.direct || c.score >= P.minScore) C.push(c);   /* direct = 내 메일에 나에게만 부탁으로 답한 것 — 업무 낱말이나 점수로 버리지 않는다 */ else { drop.low = (drop.low || 0) + 1; had[c.key] = 'low'; } if (c.kind === 'reply' && c.x) c.score = urge(G, c); c.score -= c.cool; var mt = c.kind === 'reply' && c.x ? mateOf(G, c.x, rel(G, c.k)) : null; if (mt) { c.mate = 1; c.score -= 20; c.pre = md(mt.t) + ' ' + (bookName(emails(mt.se)[0]) || mt.w) + ' 님이 같은 제목으로 답했습니다. 내가 더 답할 것이 있는지 먼저 보세요'; }
        };
        // ① 답할 메일 — 이미 답한 것·안내를 빼는 판정은 문답과 같은 함수(js/109)
        step('내가 답할 메일을 고르는 중…');
        try {
            ((await (G.due9 || dueList())).it || []).forEach(function (x) {
                var o = x.mo, k = key(o.sj), L = rel(G, k), y = L.filter(function (z) { return Math.abs(z.t - o.t) < 6e5; })[0] || { t: o.t, sj: o.sj, se: o.se, to: o.to, b: own((o.m || {}).body2000), w: o.w, ps: [], part: 1 };
                if (L.some(function (z) { return z.mine && z.t > o.t; })) return; var pr = L.reduce(function (a, z) { return a.concat(z.ps); }, []);
                add({ kind: 'reply', key: 'r|' + k + '|' + Math.round(o.t / 6e4), k: k, x: y, sj: o.sj, txt: y.b || o.c, f: (y.ps || [])[0] || pr[pr.length - 1] || '', who: bookName(emails(y.se)[0]) || y.w, to: emails(y.se)[0] || mailOf(G, y.w), t: o.t, age: Math.max(0, Math.ceil((t0 - o.t) / DAY)), part: y.part && !y.m });
            });
        } catch (e) { drop.err = '답장 목록: ' + String(e && e.message || e).slice(0, 80); }
        // 내가 보낸 말에 상대가 새 부탁을 달아 답한 것 — 받는 사람 칸에 내가 없어도 내 줄기다
        Object.keys(G.T).forEach(function (k) {
            var L = rel(G, k), x = L[L.length - 1]; if (G.T[k].indexOf(x) < 0 || x.mine || now - x.t > 10 * DAY) return; var m = L.filter(function (y) { return y.mine; }).pop(); if (!m || x.t - m.t > 14 * DAY) return;
            if (!askAgain(x, G)) return;
            add({ kind: 'reply', key: 'r|' + k + '|' + Math.round(x.t / 6e4), k: k, x: x, sj: x.sj, txt: x.b, f: x.ps[0] || m.ps[0] || '', who: bookName(emails(x.se)[0]) || x.w, to: emails(x.se)[0] || mailOf(G, x.w), t: x.t, age: Math.max(0, Math.ceil((t0 - x.t) / DAY)), part: x.part && !x.m });
        });
        // 📥 보관함에 멈춘 메일 중 나에게 묻거나 부탁한 것
        Object.keys(G.T).forEach(function (k) {
            var L = rel(G, k), x = L[L.length - 1]; if (!x.card || x.mine || G.T[k].indexOf(x) < 0 || now - x.t > P.nudgeMax * DAY || !forMe(G, x)) return; var n = emails(x.to).length, pt = parts(G, x.sj + ' ' + x.b);
            if (n > 5 || (window._qaMailNoAsk && window._qaMailNoAsk(x.b, 4000)) || !boxAsk(x.b)) return;
            var all = [].concat.apply([], Object.keys(G.T).map(function (j) { return G.T[j]; })), sh = pt.length ? all.filter(function (y) { return pt.some(function (w) { return (y.sj + ' ' + y.b).indexOf(w) >= 0; }); }) : []; if (sh.some(function (y) { return y.mine && y.t > x.t; })) return;
            var pj = sh.reduce(function (a, y) { return a.concat(y.ps); }, []);
            add({ kind: 'reply', key: 'r|' + k + '|' + Math.round(x.t / 6e4), k: k, x: x, sj: x.sj, txt: x.b, f: x.guess || projOf(G, x.sj) || pj[0] || '', direct: n <= P.directTo && L.some(function (y) { return y.mine && y.t < x.t; }), who: bookName(emails(x.se)[0]) || x.w, to: emails(x.se)[0] || '', t: x.t, age: Math.max(0, Math.ceil((t0 - x.t) / DAY)) });
        });
        // 📣 글 안에서 나를 부르며 부탁한 것 — 프로젝트나 개발 낱말이 없어도 버리지 않는다
        Object.keys(G.T).forEach(function (k) {
            var L = rel(G, k), x = L.filter(function (y) { return calledMe(G, y); }).sort(function (a, z) { return z.t - a.t; })[0]; if (!x || G.T[k].indexOf(x) < 0 || now - x.t > P.nudgeMax * DAY || L.some(function (y) { return y.mine && y.t > x.t; }) || C.some(function (c) { return c.kind === 'reply' && (c.x === x || L.indexOf(c.x) >= 0); })) return;
            add({ kind: 'reply', call: 1, key: 'r|' + k + '|' + Math.round(x.t / 6e4), k: k, x: x, sj: x.sj, txt: x.b, f: x.ps[0] || x.guess || projOf(G, x.sj) || '', who: bookName(emails(x.se)[0]) || x.w, to: emails(x.se)[0] || mailOf(G, x.w), t: x.t, age: Math.max(0, Math.ceil((t0 - x.t) / DAY)), part: x.part && !x.m });
        });
        // 💳 비용 처리 부탁은 3주가 지나도 할 때까지 남긴다
        Object.keys(G.T).forEach(function (k) {
            var L = rel(G, k), x = L[L.length - 1]; if (!x || x.mine || G.T[k].indexOf(x) < 0 || now - x.t > 45 * DAY || !costAsk(x) || /마감|공지|안내/.test(x.sj) || !askedMe(G, x)) return;
            add({ kind: 'reply', call: 1, direct: 1, key: 'r|' + k + '|' + Math.round(x.t / 6e4), k: k, x: x, sj: x.sj, txt: x.b, f: x.ps[0] || x.guess || projOf(G, x.sj) || '', who: bookName(emails(x.se)[0]) || x.w, to: emails(x.se)[0] || mailOf(G, x.w), t: x.t, age: Math.max(0, Math.ceil((t0 - x.t) / DAY)), part: x.part && !x.m });
        });
        // 📬 그날 온 메일에서 나에게 부탁한 것 — 프로젝트나 개발 낱말로 거르지 않는다. "내일 할게" 로 미룬 것도 그날이 되면 여기서 다시 나온다
        Object.keys(G.T).forEach(function (k) {
            var L = rel(G, k), x = L[L.length - 1]; if (!x || x.mine || G.T[k].indexOf(x) < 0) return; var ky = 'r|' + k + '|' + Math.round(x.t / 6e4), s = M.seen[ky], lt = !!s && s.how === 'later' && now >= (s.until || 0) && now - x.t < P.nudgeMax * DAY; if (!lt && !inDay(G, x.t)) return;
            if (C.some(function (c) { return c.kind === 'reply' && c.x === x; }) || (!lt && (!askedMe(G, x) || sysAsk(G, x) || sysNote(G, x, EV9)))) return;
            add({ kind: 'reply', call: 1, today: 1, key: ky, k: k, x: x, sj: x.sj, txt: x.b, f: x.ps[0] || x.guess || projOf(G, x.sj) || '', who: bookName(emails(x.se)[0]) || x.w, to: emails(x.se)[0] || mailOf(G, x.w), t: x.t, age: Math.max(0, Math.ceil((t0 - x.t) / DAY)), part: x.part && !x.m });
        });
        var ALL9 = [].concat.apply([], Object.keys(G.T).map(function (k) { return G.T[k]; })); var DEAD9 = deadAddr(ALL9); deadKeep(DEAD9); drop.back = bounces(ALL9, now).filter(function (o) { var s9 = M.seen['b|' + Math.round(o.t / 6e4)]; return !s9; });
        drop.boss = bossJobs(G, now, M);
        drop.sys = []; Object.keys(G.T).forEach(function (k) { G.T[k].forEach(function (x) { var n = now - x.t < P.hideDays * DAY || (leftOf(x) && now - leftOf(x) < P.hideDays * DAY) ? sysAsk(G, x) || sysNote(G, x, ALL9) : 0; if (!n) return; var sk9 = sysSeen9(M, x); if (sk9 && now - sk9.at < P.hideDays * DAY) return; var o = drop.sys.filter(function (z) { var c9 = function (s) { return String(s).replace(/\d+\s*일\s*(이\s*)?남/, '남'); }; return c9(z.sj) === c9(x.sj); })[0]; if (!o) { o = { t: 0, sj: x.sj }; drop.sys.push(o); } if (x.t > o.t) { o.t = x.t; o.sj = x.sj; o.due = leftOf(x); Object.assign(o, nth(x, ALL9)); } }); });
        await Promise.all(drop.sys.map(async function (o) { var no = assetNo(o.sj); if (no) o.past = await renewDocs(no, G.my); }));
        drop.sys = drop.sys.concat(notices(G, t00(), M)); drop.cov = covJobs(G, now, M); var hp9 = helpFill(drop.cov.map(function (o) { return o.x; })); try { G.SC = await Promise.race([G.SCp || schedNew(G.S), new Promise(function (z) { setTimeout(z, 7000, []); })]); } catch (e) { G.SC = []; } try { var tb9 = window._qaPlanTbl9 ? await Promise.race([G.tb9 || window._qaPlanTbl9(), new Promise(function (z) { setTimeout(z, 6000, null); })]).catch(function () { return null; }) : null; drop.plan = G.PL9 = planJobs(G, t00(), 21, tb9); } catch (e) { drop.plan = []; } try { drop.ship = await shipJobs(G, t00(), 21, drop.plan); } catch (e) { drop.ship = []; }
        // ② 내가 부탁하고 답이 없는 줄기 — 마지막 글이 내 것이고 부탁하는 말이 있을 때
        Object.keys(G.T).forEach(function (k) {
            var L = G.T[k], x = L[L.length - 1]; if (!x.mine || now - x.t > P.nudgeMax * DAY) return; var yg = wdays(x.t, now) < P.nudgeMin;   // 답은 82% 가 근무일 3일 안에 온다(실측 97건)
            var to = emails(x.to).filter(function (e) { return e.split('@')[0] !== G.id && !/no-?reply/.test(e); }); if (!to.length && !x.to) return; if (window._qaMailNoAsk && window._qaMailNoAsk(x.b, 4000)) return;
            var ask = window._qaMailAskText ? window._qaMailAskText(x.b) : x.b; if (!/(부탁|요청|회신|확인|문의|검토|공유|작성)\S{0,3}\s*(드립|드리|부탁|바랍|해\s*주|주세|주시|필요)|[까요나]\s*[?？]|please|could you/i.test(ask.replace(/수고하\S*/g, ''))) return;
            if (/^(답변|회신)|(답변|회신|공유|송부)\s*드립니다/.test(ask) && !/(부탁|요청|바랍|해\s*주)/.test(ask)) return;
            if (rel(G, k).some(function (y) { return y.t > x.t + 6e4; })) return;   // 제목을 조금 바꿔 온 답
            var nu = { kind: 'nudge', k: k, x: x, sj: x.sj, txt: x.b, f: x.ps[0] || x.guess || '', who: whoOf(G, x), to: to.join(', '), t: x.t }, dn = later(G, nu).filter(function (a) { return a.by && a.np && toMe(G, a.y); }).sort(function (a, b) { return b.y.t - a.y.t; })[0];
            if (yg) { if (!dn) (drop.young = drop.young || []).push({ kind: 'nudge', young: 1, key: 'n|' + k + '|' + Math.round(x.t / 6e4), k: k, x: x, sj: x.sj, txt: x.b, f: nu.f, who: nu.who, to: nudgeTo(G, nu.who, to).join(', '), t: x.t, age: Math.max(0, Math.ceil((t0 - x.t) / DAY)), ask: [], rows: [], score: 1, work: ['회신 요청', 0, 22] }); return; }
            if (dn) { fin.push({ sj: x.sj, no: md(dn.y.t) + ' ' + (bookName(mailsOf(G, dn.y)[0]) || dn.y.w) + ' 님이 같은 품번으로 답을 보냄' }); return; }
            add({ kind: 'nudge', key: 'n|' + k + '|' + Math.round(x.t / 6e4), k: k, x: x, sj: x.sj, txt: x.b, f: x.ps[0] || x.guess || '', who: whoOf(G, x), to: nudgeTo(G, whoOf(G, x), to).join(', '), t: x.t, age: Math.max(0, Math.ceil((t0 - x.t) / DAY)) });
        });
        var AD9 = null;
        // ②-2 내 부탁에 "언제까지 하겠다" 고 답한 뒤 그날이 지났는데 소식이 없는 것(지난 약속 6건 중 2건이 그랬다). 글은 코드가 쓴다 — 상대가 적은 말과 그 메일 날짜만
        Object.keys(G.T).forEach(function (k) {
            var L = rel(G, k), x = L.length && L.reduce(function (a, y) { return y.t > a.t ? y : a; }); if (!x || x.mine || G.T[k].indexOf(x) < 0) return; var v = vowed(x.b, x.t), e = mailsOf(G, x)[0]; if (!v || !e || now - v.d > P.nudgeMax * DAY || wdays(v.d, now) < 1) return;
            var q = L.filter(function (y) { return y.mine && y.t < x.t && x.t - y.t < 21 * DAY && emails(y.to + ',' + y.cc).indexOf(e) >= 0 && /부탁|요청|주세요|까요|[?？]/.test(y.b); }).pop(); if (!q) return;
            var w = bookName(e) || nmOf(x.w), c = { kind: 'nudge', prom: v, nof: 3, ask: [], rows: [], key: 'p|' + k + '|' + Math.round(x.t / 6e4), k: k, x: x, sj: x.sj, txt: x.b, f: x.ps[0] || q.ps[0] || x.guess || '', who: w, to: e, t: x.t, age: Math.max(0, Math.ceil((t0 - v.d) / DAY)), wait: '약속한 날에서 근무일 ' + wdays(v.d, now) + '일 지남, 그 뒤 메일 없음' };
            var dn = later(G, c).filter(function (a) { return (a.by && a.s > 3) || (a.y.mine && a.np && emails(a.y.to).indexOf(e) >= 0); })[0]; if (dn) { fin.push({ sj: x.sj, no: md(dn.y.t) + (dn.y.mine ? ' 에 이미 다시 여쭤 봄' : ' ' + w + ' 님이 다른 제목으로 보낸 메일이 있음') }); return; }
            AD9 = AD9 || apvDocs(G.S); var fl = filed(x, v, AD9); if (fl) { fin.push({ sj: x.sj, no: md(fl.t) + ' ' + w + ' 님이 결재로 올렸음: ' + cut(fl.sj, 50) }); return; }
            c.why = md(v.d) + ' 까지라고 한 답이 아직 없습니다 — ' + cut(x.sj, 60); c.subject = reSubj(x.sj); c.body = '안녕하십니까 ' + G.my + ' 입니다. ' + honBy(w, L) + ' !\n' + md(x.t) + ' 메일에서 "' + v.s + '" 라고 알려 주신 건으로 여쭙습니다.\n지금 진행 상황과 끝나는 날을 알려 주시기 바랍니다.\n수고하십시요.'; add(c);
        });
        // ③ 내가 올려 아직 안 끝난 결재(그룹웨어의 지금 상태, 읽기만)
        step('내가 올린 결재가 누구 차례에 멈췄는지 보는 중…');
        try {
            var DL = await (G.dl || docList()), ao9 = apvOpen(DL, G.my, now, G.apvAll), open9 = ao9.open, old9 = ao9.old;
            if (old9.length) drop.old = '⏳ 두 달 넘게 끝나지 않은 내 결재 ' + old9.length + '건: ' + old9.slice(0, 3).join(' · ') + (old9.length > 3 ? ' …' : '') + ' — 아직 필요한 것인지 그룹웨어에서 봐 주세요';
            await Promise.all(open9.slice(0, 5).map(async function (o) {
                try {
                    var P9 = apvLike(DL, o), H = await Promise.all(P9.map(async function (x) { var s = await signDates(x.id); return s.length ? wdays(+new Date(x.draftedAt), s[s.length - 1]) : -1; })), me9 = await signDates(o.d.id);
                    o.u = usual(H); o.since = me9.length ? me9[me9.length - 1] : 0;
                } catch (e) { /* 지난 기록을 못 읽으면 근무일만으로 */ }
            }));
            open9.forEach(function (o) {
                var w = wdays(o.t, now); if (!G.apvAll && o.u && w <= o.u.med) { drop.apvSoon = (drop.apvSoon || 0) + 1; return; }   // 그 양식이 보통 걸리는 만큼은 기다린다
                var one = cut(String(o.d.title).trim(), 90); add({ nof: 2, ask: [], rows: [], subject: '[결재 문의] ' + one, why: '"' + cut(one, 60) + '" 결재가 ' + o.W.join(', ') + ' 님 차례에 있습니다', body: '안녕하십니까 ' + G.my + ' 입니다. ' + o.W.map(hon).join(', ') + ' !\n' + md(o.t) + ' 에 올린 "' + one + '" 결재 건으로 문의드립니다.\n검토 중 막힌 부분이나 보완할 사항이 있으면 알려 주시기 바랍니다.\n수고하십시요.', kind: 'apv', key: 'a|' + o.d.id + '|' + o.W.join('+'), k: '', x: null, sj: o.d.title, txt: o.d.title + ' (' + (o.d.formName || '') + ')', f: '', who: o.W.join(', '), to: o.W.map(function (n) { return mailOf(G, n); }).filter(Boolean).join(', '), t: o.t, age: Math.max(0, Math.ceil((t0 - o.t) / DAY)), doc: o.d, wait: '올린 지 근무일 ' + w + '일' + (o.since > o.t ? ', ' + md(o.since) + ' 뒤로 이분 차례' : '') + (o.u ? ' · 같은 양식 지난 ' + o.u.n + '건은 ' + (o.u.lo === o.u.hi ? o.u.lo : o.u.lo + '~' + o.u.hi) + '일에 끝났습니다' : '') });
            });
        } catch (e) { drop.apv = '결재 문서함을 읽지 못했습니다'; }
        window._qaSaidList = keepL;
        var DU = dues(G, t0, M, drop, fin); if (DU.length) C = C.filter(function (c) { return !DU.some(function (d) { return c.k && rel(G, c.k).indexOf(d.x) >= 0; }); }).concat(DU);
        var cl9 = costClose(G, Date.now()), cm9 = costMan(G, Date.now()), co9 = costCo(G, Date.now()); try { await hp9; } catch (e) { /* 첨부 없이 */ } try { drop.mate = mateAsks(G, drop.plan, Date.now(), M); } catch (e) { drop.mate = []; } soonUp(G, C, drop.plan).forEach(function (c) { techReply(G, c); costOld(c, Date.now(), cm9, co9); costUp(c, Date.now(), cl9, co9); }); C = C.concat(shipCards(G, drop.ship, M)).concat(apvWait(G, drop.plan, M)); if (drop.plan.length) try { var vl9 = await (G.vl || ecoDocs()); var pk9 = await partKnow(G, drop.plan, vl9); C = C.concat(ecoCards(G, drop.plan, vl9, M, pk9)).concat(vowEco(G, drop.plan, vl9, M)).concat(arrCards(G, drop.plan, M, pk9.map)); } catch (e) { drop.apv = '결재 문서함을 읽지 못했습니다'; C = C.concat(arrCards(G, drop.plan, M, partMap(G, drop.plan))); } C = C.concat(listCands(G, G.list, t0, drop, M)); var n = {}; C.forEach(function (c) { stale(c, M); }); bossTie(drop.boss, C, G); C.forEach(function (c) { rank(c, G); }); C.sort(function (a, b) { return b.score - a.score; });   // 프로젝트마다 고르게는 다섯 칸을 고를 때 — 여기서 자르면 말없이 사라진다
        C.forEach(function (c) { if (c.kind === 'nudge' && c.x) c.back = drop.back.some(function (o) { return o.Y.some(function (y) { return y.sj === c.x.sj && Math.abs(y.t - c.x.t) < 6e4; }); }); if (c.back) { var de9 = deadIn(DEAD9, c.x); if (de9 && emails(c.to).indexOf(de9) < 0) { c.back = false; c.backcc = deadSay(DEAD9, de9); } } });
        drop.back.forEach(function (o) { o.Y.forEach(function (y) { var e9 = deadIn(DEAD9, y); if (e9) o.dead = deadSay(DEAD9, e9); }); });
        C.forEach(function (c) { if (c.kind !== 'due' || !c.deleg || c.deleg.miss.length < 2 || !window._qaPrepAns9) return; var m9 = /"(.+? 자료 준비해줘)"/.exec(deckTip(c.sj)); if (m9) setTimeout(function () { deckWarm(m9[1]); }, 1500); });   // 지난 자료를 읽는 데 7초 넘게 걸려 처음엔 못 좁혔다 → 미리 시작
        return { C: C, drop: drop, fin: fin };
    }

    // 📄 명단이 요구한 결재와 같은 종류로 내가 전에 올려 끝난 문서(제목만 본다) — 제목 낱말이 둘 이상이고 절반 넘게 겹치거나, 정해 둔 양식일 때. 없으면 null
    function pastDoc(sj, body, docs, my) {
        if (!P.apvNeed.test(String(body) + ' ' + sj)) return null; var form = P.apvForms.filter(function (x) { return x.mail.test(sj); })[0];
        var words = function (s) { var h = {}; return (String(s).toLowerCase().match(/[a-z]{3,}|[가-힣]{2,}/g) || []).map(function (w) { var z = P.apvSame.filter(function (x) { return x[0].test(w); })[0]; return z ? z[1] : w; }).filter(function (w) { return !P.apvStop.test(w) && !h[w] && (h[w] = 1); }); }, W = words(sj);
        return (docs || []).filter(function (d) { return d && d.docNum && d.drafterName === my && /완료/.test(d.status || ''); }).map(function (d) {
            var T = words(d.title), n = W.filter(function (w) { return T.indexOf(w) >= 0; }).length; return { d: d, s: form ? (form.form.test(d.formName || '') ? 1 : 0) : n >= 2 && n >= W.length / 2 ? n : 0 };
        }).filter(function (x) { return x.s; }).sort(function (a, b) { return b.s - a.s || String(b.d.draftedAt).localeCompare(String(a.d.draftedAt)); }).map(function (x) { return { num: x.d.docNum, id: String(x.d.id || ''), title: x.d.title, form: x.d.formName || '', at: +new Date(x.d.draftedAt) }; })[0] || null;
    }
    // ✈️ 본인이 메일에 적은 출장·연차 기간 — { 주소: [{ a, b, w, t }] }. 부탁의 기한과 겹치면 카드에 적는다(실측: 45일에 13통, 모두 보낸 사람 본인 것)
    function awayOf(M) {
        var O = {};
        (M || []).filter(function (x) { return !x.mine && P.awayRe.test(x.b || ''); }).sort(function (a, b) { return a.t - b.t; }).forEach(function (x) {
            var e = emails(x.se)[0]; if (!e || /(담당자|[가-힣]{2,4}\s*님)\S*\s*(께서|이|가)\s[^.\n]{0,25}(출장|연차|휴가|부재)/.test(x.b)) return; var me = nmOf(x.w || x.se), F = [], y0 = new Date(x.t).getFullYear();
            String(x.b).split(/[.!?。]?\n+|[.!?。]\s+(?=\D)/).forEach(function (s) {
                s = s.replace(/\s+/g, ' ').replace(/(?:20)?2\d\s*[.\/년]\s*(?=\d{1,2}\s*[.\/월]\s*\d{1,2})/g, ''); if (!P.awayRe.test(s) || /일괄|팀원|전원/.test(s)) return;
                var other = function (z) { return (z.match(/[가-힣]{2,4}(?=\s*(?:책임|매니저|팀장|차장|부장|과장|대리|선임|수석))/g) || []).some(function (n) { return n !== me; }) && !/제가|저는|본인/.test(s); };   // 기간 앞에 적힌 이름만 — 뒤의 이름은 '대신 문의할 분' 이다
                var R = /(\d{1,2})\s*[\/.월]\s*(\d{1,2})\s*일?\s*(?:\([^)]{1,4}\))?\s*(?:[월화수목금토일]요일)?\s*(?:~|∼|–|-|부터)\s*(?:(\d{1,2})\s*[\/.월]\s*)?(\d{1,2})/g, m;
                while ((m = R.exec(s))) {
                    if (other(s.slice(0, m.index))) continue;
                    var a = new Date(y0, +m[1] - 1, +m[2]), b = new Date(y0, +(m[3] || m[1]) - 1, +m[4]); if (+m[1] > 12 || +(m[3] || 1) > 12 || +m[2] > 31 || +m[4] > 31) continue;
                    if (x.t - a > 180 * DAY) { a.setFullYear(y0 + 1); b.setFullYear(y0 + 1); } if (b < a) b.setFullYear(b.getFullYear() + 1); if (b - a > 45 * DAY) continue;
                    var w = (P.awayRe.exec(s.slice(m.index + m[0].length, m.index + m[0].length + 40)) || P.awayRe.exec(s.slice(0, m.index)) || P.awayRe.exec(s) || [''])[0]; F.push({ a: +a, b: +b, w: /[가-힣]/.test(w) ? w : '부재', t: x.t, x: x });
                }
            });
            if (F.length) O[e] = (O[e] || []).filter(function (o) { return !F.some(function (f) { return f.a <= o.b && o.a <= f.b; }); }).concat(F);   // 같은 때를 다시 적었으면 나중 것이 맞다
        });
        return O;
    }
    // 🧳 동료가 자리를 비울 때 나에게 온 부탁 — "자리 비운 사람들 일 대신" 을 내가 비우는 것으로 읽었다(2026-12-29 실측)
    var COVER = null;
    function coverRange(q, now) {
        var d = new Date(now); d.setHours(0, 0, 0, 0); var mon = +d - ((d.getDay() + 6) % 7) * DAY;
        if (/다다음\s*주/.test(q)) return { a: mon + 14 * DAY, b: mon + 20 * DAY, n: '다다음 주' }; if (/다음\s*주/.test(q)) return { a: mon + 7 * DAY, b: mon + 13 * DAY, n: '다음 주' }; if (/이번\s*주/.test(q)) return { a: +d, b: mon + 6 * DAY, n: '이번 주' }; if (/내일/.test(q)) return { a: +d + DAY, b: +d + DAY, n: '내일' }; if (/오늘/.test(q)) return { a: +d, b: +d, n: '오늘' };
        return { a: +d, b: +d + 14 * DAY, n: '앞으로 2주' };
    }
    function coverOf(G, W, now) {
        var M = [].concat.apply([], Object.keys(G.T).map(function (k) { return G.T[k]; })), A = awayOf(M), seen = {};
        return Object.keys(A).filter(function (e) { return e.split('@')[0] !== G.id && /@kortek\./.test(e); }).map(function (e) {
            var L = A[e].filter(function (o) { return o.b >= W.a && o.a <= W.b; }).sort(function (a, b) { return a.a - b.a; }); if (!L.length) return null; var nm = bookName(e) || e.split('@')[0], o = { e: e, nm: nm, L: L, R: [], S: [], N: [] }, off = function (d) { return A[e].some(function (z) { return z.a <= d && d <= z.b; }); }; var d9 = new Date(now); d9.setHours(0, 0, 0, 0); var go9 = L.filter(function (z) { return z.a > +d9; })[0]; o.last = +d9; o.days = go9 ? 0 : -1; if (go9) for (d9.setDate(d9.getDate() + 1); +d9 < go9.a; d9.setDate(d9.getDate() + 1)) if (!off(+d9) && wdays(+d9 - DAY, +d9) > 0) { o.days++; o.last = +d9; }   // days -1 = 이미 비우셨고 그 뒤 새로 떠날 날이 없다. last = 떠나기 전에 마지막으로 나오는 날(없으면 오늘)
            M.forEach(function (x) {
                if (x.mine || now - x.t > 45 * DAY || emails(x.se)[0] !== e || !P.awayRe.test(x.sj + ' ' + x.b)) return; var id = e + '|' + key(x.sj) + '|' + Math.round(x.t / 6e4); if (seen[id]) return; seen[id] = 1; var sb = /([가-힣]{2,4})\s*(?:책임\s*매니저|책임|매니저|선임|수석|팀장)\S*\s*(?:에게|께|한테)\s*(문의|연락|전달)/.exec(x.b);
                if (sb && sb[1] !== G.my) o.S.push({ x: x, who: sb[1], w: sb[2] });
                else if (/(지원|대신|대응|인계|챙겨|맡아)\S*\s*(업무\s*)?(을|를)?\s*[^.\n]{0,20}(부탁|요청|바랍|바라|주시기|주세요)/.test(x.sj + '\n' + x.b) && toMe(G, x)) o.R.push({ x: x, ans: M.some(function (y) { return y.mine && y.t > x.t && key(y.sj) === key(x.sj) && emails(y.to).indexOf(e) >= 0; }) });
            });
            o.N = pokeOf(G, e, nm, now).slice(0, 3); return o;
        }).filter(Boolean).sort(function (a, b) { return b.R.length - a.R.length || b.N.length - a.N.length || a.L[0].a - b.L[0].a; });
    }
    // 🏭 내 제품의 생산 예정일 — "품번 : 2027년 1월 5일~ (예상)" 처럼 품번 옆에 적힌 날만. 품번이 내가 PM 인 프로젝트 한 곳에만 있을 때, 품번마다 가장 늦은 메일 것(2026-12-29 실측: 연휴 뒤 할 일에 생산 시작일이 없었다)
    function plansIn(txt, t) {
        var O = [], re = /(?:^|[^\d])(\d{6})(?:\s*~\s*(\d))?\s*[:：]\s*(?:(20\d\d)\s*년\s*)?(\d{1,2})\s*[월\/]\s*(\d{1,2})\s*일?\s*~?\s*(\([^)\n]{0,60}\)?)?/g, m;
        while ((m = re.exec(txt))) {
            var q = m[6] || '', e9 = /^[^]*?(예상|예정)/.exec(q); if (e9) q = e9[0]; re.lastIndex = m.index + m[0].length - (m[6] || '').length + q.length;   /* 닫는 괄호도 줄바꿈도 없으면 다음 품번 줄까지 삼킨다(2026-12-29 실측) */ if (!/예상|예정/.test(q) || +m[4] < 1 || +m[4] > 12 || +m[5] < 1 || +m[5] > 31) continue; var d = new Date(m[3] ? +m[3] : new Date(t).getFullYear(), m[4] - 1, +m[5]); if (!m[3] && d - t < -200 * DAY) d.setFullYear(d.getFullYear() + 1);
            var a = +m[1], z = m[2] ? Math.floor(a / 10) * 10 + +m[2] : a; if (z < a || z - a > 9) z = a; for (; a <= z; a++) O.push({ no: String(a), d: +d, vague: /말|초|주/.test(q), say: ((q.match(/\d{1,2}\s*월\s*(?:말|초|중순|하순|상순|\d\s*주차?)(?:\s*~\s*\d{1,2}\s*월\s*(?:말|초|중순|하순|상순|\d\s*주차?))?/) || [''])[0]).trim() });   // 괄호에 '1월말 ~ 2월 1주' 처럼 다른 때가 적혔으면 날짜를 모르는 것이다
        } return O;
    }
    // 새 일정 메일이 왔는데 앞부분이나 그림·표라 날짜를 못 읽으면 옛 날짜만 보였다(2026-12-29 실측) → 새 메일이 왔다고 같이 적는다
    // 보관함 메일에서 부탁을 알아보는 말 — '전표처리 요청' 처럼 처리·등록·발행을 부탁한 글을 놓쳤다(2026-12-29 실측)
    function boxAsk(b) { b = String(b); return /(확인|검토|회신|의견|공유|작성|제출)\s*(요청|부탁|바랍|필요)|할지|주세요|주십시오|[까요나]\s*[?？]|please|could you/i.test(b) || /(처리|등록|발행|송부|전달|수정|준비|상신|입고|보완)\s*(요청|부탁|바랍|필요)/.test(b.split(/-{3,}\s*Original|\nFrom\s*:/)[0]); }
    // 5건 제한으로 자르지 않는 것 — 기한이 남은 요청·명단, 그리고 내 메일에 나에게만 부탁으로 답한 것("못 넣은 것 7" 에 숨어 이름도 안 보였다)
    function keepAll(c) { return !!c.news || c.kind === 'list' || !!c.direct || (c.kind === 'due' && c.dleft != null && c.dleft >= 0); }
    /* 📅 "코드 │ … │ Pre-Assembly : 1/5 - Production : 1/6~7 90set, 1/14~15 180set" 꼴의 일정 메일(2026-12-30) — 옛 표만 읽던 것이 새 날짜를 두고 지난 날짜를 말했다.
       첫 물량의 날을 생산일로, 나눠 만드는 나머지는 비고로 */
    function schedRows(b) {
        var O = {}; String(b || '').split(/-{2,}\s*(?:Original|원본)|\n\s*(?:From|보낸\s*사람)\s*:/i)[0].split(/\r?\n/).forEach(function (l) {
            var n = /(?:^|\D)(5\d{5})(?!\d)/.exec(l), q = /(?:Production|생산)\s*:\s*(.+)$/i.exec(l), a = /(?:Pre-?\s*Assembly|사전\s*조립)\s*:\s*(\d{1,2}\/\d{1,2})/i.exec(l); if (!n || !q || (l.match(/(?:^|\D)5\d{5}(?!\d)/g) || []).length > 1) return;
            var P9 = [], re = /(\d{1,2}\/\d{1,2}(?:\s*~\s*(?:\d{1,2}\/)?\d{1,2})?)\s*(\d+)?\s*(?:sets?|대|ea)?/gi, m; while ((m = re.exec(q[1]))) P9.push({ d: m[1].replace(/\s/g, ''), n: m[2] || '' }); if (!P9.length) return;
            O[n[1]] = { no: n[1], prep: a ? a[1] : '', prod: P9[0].d, note: P9.length > 1 ? P9.map(function (z, i) { return (z.n ? z.n + '대 ' : '') + (i ? '잔량 ' : '먼저 ') + z.d; }).join(', ') : P9[0].n ? P9[0].n + '대, ' + P9[0].d : '' };
        }); return O;
    }
    var SCH9 = null;
    /** 앱에 있는 생산 일정 메일(회신 아닌 것) — [{ t, w, sj, R, nos }] 옛것부터. 본문이 잘렸으면 전문을 받는다 */
    async function schedNew(S) {
        if (SCH9 && Date.now() - SCH9.at < 6e5) return SCH9.L; var U = {}, A = []; try { A = window.TaskInbox && window.TaskInbox.load ? (window._qaCards ? window._qaCards() : window.TaskInbox.load()) || [] : []; A = Array.isArray(A) ? A : A.items || []; } catch (e) { A = []; }
        A.map(function (c) { return c && c.mailRaw; }).concat([].concat.apply([], (S || []).map(function (s) { return (s.gd || []).map(function (x) { return x && x._mailRaw; }); }))).forEach(function (m) { var sj = String((m && m.subject) || ''), t = m ? +new Date(String(m.date || '').replace(' ', 'T')) : 0; if (t && Date.now() - t < 45 * DAY && /(생산|양산)\s*일정/.test(sj) && !/^\s*(re|fw|fwd|회신|전달)\s*[:：]/i.test(sj)) U[t + sj] = { t: t, sj: sj, m: m }; });
        var L = Object.keys(U).map(function (k) { return U[k]; }).sort(function (a, b) { return b.t - a.t; }).slice(0, 6);
        await Promise.all(L.map(async function (x) { var b = String(x.m.body2000 || ''); if (b.length >= 1990 && window._mbFullBody && /Pre-?\s*Assembly|Production\s*:/i.test(b)) { try { var f = await Promise.race([window._mbFullBody(x.m), new Promise(function (z) { setTimeout(z, 6000, null); })]); if (f && f.body) b = f.body; } catch (e) { /* 앞부분만 */ } } x.R = schedRows(b); x.nos = b.match(/(?:^|\D)5\d{5}(?!\d)/g) ? 1 : 0; x.w = nmOf(x.m.sender || ''); delete x.m; }));
        SCH9 = { at: Date.now(), L: L.reverse() }; return SCH9.L;
    }
    /** 이 날짜보다 늦게 온 일정 메일 — 그 메일의 표를 읽었는데 이 제품이 없으면 miss, 못 읽었으면 열어 보라고 */
    function newPlan(G, t, nos) {
        var o = null; Object.keys(G.T).forEach(function (k) { G.T[k].forEach(function (x) { if (x.t > t && !x.mine && /(생산|양산)\s*일정/.test(x.sj) && !/^\s*(re|fw|fwd)\s*[:：]/i.test(x.sj) && (!o || x.t > o.t)) o = { t: x.t, w: bookName(mailsOf(G, x)[0]) || nmOf(x.w), sj: x.sj, b: x.b }; }); }); if (!o) return null;
        var y = (G.SC || []).filter(function (z) { return key(z.sj) === key(o.sj) && Math.abs(z.t - o.t) < 6e5; })[0], R = (y && y.R) || {}, any = Object.keys(R).length; if ((nos || []).some(function (n) { return R[n]; })) return null; if (!any && !y && /\d{6}/.test(o.b) && !(nos || []).some(function (n) { return o.b.indexOf(n) >= 0; })) return null; return { t: o.t, w: o.w, sj: o.sj, miss: any ? 1 : 0 };
    }
    /* 생산운영의 일정표는 '사전 조립 및 검토' 와 '생산' 이 다른 칸이다 — 품번 옆에 날짜 하나만 적은 메일은 사전 조립일이었다(2026-12-29 실측). 표가 있으면 표의 생산일을 쓴다 */
    // 곧 생산할 제품에서 온 문제·개선 요청은 위로 — 이슈 번호만 적힌 메일은 프로젝트를 몰라 29개 가운데 26번째였다(2026-12-29 실측). 그 번호가 적힌 간트의 프로젝트로 본다
    function soonUp(G, C, plan) {
        if (!plan || !plan.length) return C; C.forEach(function (c) {
            // 내가 여쭙고 답을 기다리는 문제도 곧 생산할 제품 것이면 앞으로 — 빛샘처럼 급한 확인이 급하지 않은 문서 정리 뒤로 밀려 "그 밖에" 에 숨었다(2026-12-30)
            if (c.kind === 'nudge' && c.x && !c.shipc && !c.arr9 && !c.vw9 && !c.voc9 && !c.apw && !c.matec && !c.plq) { var p9 = null; try { p9 = makeBy(G, c, plan, t00()); } catch (e) { p9 = null; } if (p9) { c.soon = p9.prep || p9.due; c.plan9 = p9; c.score += 40; } return; }
            if (c.kind !== 'reply' || !c.x || !/개선|이슈|문제|간섭|불량|파손|누락|승인|risk|issue|fail|[A-Z]{3,}-\d/i.test(c.sj + ' ' + String(c.txt || '').slice(0, 600))) return; var ky = (/\b([A-Z]{3,}-\d{1,5})\b/.exec(c.sj) || [])[1];
            if (!c.f && ky) { var F = G.S.filter(function (s) { return s.gd && s.gd.some(function (r) { return r && s.ci && String(r[s.ci.content] || '').indexOf(ky) >= 0; }); }); if (F.length === 1) c.f = F[0].file; }
            var p = c.f && plan.filter(function (z) { return z.f === c.f && !z.say; }).sort(function (a, b) { return (a.prep || a.due) - (b.prep || b.due); })[0]; if (p) { c.soon = p.prep || p.due; c.plan9 = p; c.score += 40; }
        }); return C;
    }
    // 생산을 앞둔 제품에 온 기술 요청(편지함 앞부분만 보이는 것) — 전에 한 답과 달라진 점, 받은 사실과 물어볼 것만 적은 초안. 판단은 빈칸으로 두고 날짜를 약속하지 않는다. AI 를 부르지 않는다(안 보이는 뒷부분을 지어낸다)
    // 월말 닷새 안이면 비용 처리 부탁은 위로 — 달이 넘어가면 그 달 비용으로 못 넣는다. 오래된 부탁이라 점수가 깎여 읽지도 않고 지나갔다(2026-12-29 실측)
    // 마감은 달력의 말일이 아니라 공지가 정한다 — 연말에는 일주일 앞당겨 마감했는데 말일까지라고 알렸다(2026-12-29 실측)
    function costClose(G, now) {
        var d = new Date(now), y = d.getFullYear(), mo = d.getMonth(), hit = null; Object.keys((G && G.T) || {}).forEach(function (k) { G.T[k].forEach(function (x) {
            if (x.mine || now - x.t > 31 * DAY || x.t > now || !/마감/.test(x.sj) || !/비용|경비|법인\s*카드/.test(x.sj + ' ' + x.b)) return; var m = /(\d{1,2})\s*[\/월.]\s*(\d{1,2})\s*일?\s*(?:\(?\s*[월화수목금토일](?:요일)?\s*\)?)?\s*까지/.exec(x.sj + ' ' + x.b); if (!m || +m[1] !== mo + 1) return;
            if (!hit || x.t > hit.t) hit = { t: x.t, d: +new Date(y, mo, +m[2]), w: x.w };
        }); }); return hit;
    }
    // 달이 바뀐 비용 부탁 — 3주가 지나면 목록에서 말없이 사라졌다(2026-12-29, 날짜를 1/4 로 놓고 시험). 지난달 마감을 알린 분께 먼저 확인
    var COST_RE = /전표|(비용|법인\s*카드|경비|출장비)\s*(처리|정산|마감)/;
    function costAsk(x) { return COST_RE.test(x.sj + ' ' + String(x.b || '').slice(0, 600)); }
    function costMails(G, now) { var L = []; Object.keys((G && G.T) || {}).forEach(function (k) { G.T[k].forEach(function (x) { if (!x.mine && now - x.t < 45 * DAY && x.t <= now && /마감/.test(x.sj) && /비용|경비|법인\s*카드/.test(x.sj + ' ' + x.b)) L.push(x); }); }); return L.sort(function (a, b) { return b.t - a.t; }); }
    // 비용을 모으는 분 = "며칠까지 전달" 이라고 적은 공지를 보낸 분
    function costMan(G, now) { var h = costMails(G, now).filter(function (x) { return /\d\s*일?\s*(\([^)]{1,4}\))?\s*(\S{1,3}요일\s*)?까지/.test(x.sj + ' ' + x.b); })[0]; return h ? bookName(emails(h.se)[0]) || h.w : ''; }
    // 회사 전체 마감 — 제목 대괄호에 연월일이 적힌 "마감 일정" 공지. 부서 마감보다 늦어서 그 사이면 아직 넣을 수 있을지 모른다(2026-12-29 실측)
    function costCo(G, now) { var o = null; costMails(G, now).some(function (x) { var m = /마감\s*일정[^\d]{0,6}(20\d\d)\s*[년.\/-]\s*(\d{1,2})\s*[월.\/-]\s*(\d{1,2})/.exec(x.sj); if (!m) return false; o = { d: +new Date(+m[1], m[2] - 1, +m[3]), t: x.t }; return true; }); return o && o.d + DAY > now ? o : null; }
    function costPre(a, man, co) { return a + (co ? ' 회사 전체 마감 공지(' + md(co.t) + ')는 ' + md(co.d) + ' 입니다.' : '') + ' ' + (man ? man + ' 님께 ' : '') + '아직 넣을 수 있는지 먼저 확인하세요'; }
    function costOld(c, now, man, co) {
        var d = new Date(now), m = new Date(c.t || now); if (c.kind !== 'reply' || !costAsk({ sj: c.sj, b: c.txt }) || +m >= +new Date(d.getFullYear(), d.getMonth(), 1)) return c;
        c.lateCost = 1; c.score += 40; c.co9 = co ? co.d : 0; c.pre = costPre((m.getMonth() + 1) + '월에 받은 비용 부탁입니다.', man, co); return c;
    }
    function costUp(c, now, cl, co) { var d = new Date(now), last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate(); if (cl) { last = new Date(cl.d).getDate(); c.close9 = null; } if (c.kind !== 'reply' || last - d.getDate() > 4 || c.lateCost || !costAsk({ sj: c.sj, b: c.txt })) return c; c.cost = +new Date(d.getFullYear(), d.getMonth(), last); if (cl) { c.close9 = cl; if (last < d.getDate()) { c.over9 = 1; c.co9 = co ? co.d : 0; c.pre = costPre('부서의 이달 비용 마감이 지났습니다.', cl.w, co); } } c.score += 40; return c; }
    function techDiff(G, sj, txt, pr) {
        var nk = function (s) { return String(s || '').replace(/^((re|fw|fwd|회신|전달)\s*[:：]\s*)+/i, '').replace(/\s+/g, ' ').trim(); }, a = nk(sj), b = nk(pr.sj), O = [], t = String(txt || '').replace(/\s+/g, ' ').trim(), old = nk(pr.sj + ' ' + pr.b), has = {};
        var add = b && a !== b && a.indexOf(b) === 0 ? a.slice(b.length).replace(/^[\s\-–—:·>]+/, '') : ''; if (add) O.push('제목에 새로 붙은 말: "' + cut(add, 40) + '"');
        (old.match(/\d+(?:\.\d+)?/g) || []).forEach(function (n) { has[+n] = 1; }); var N = [], re = /([가-힣A-Za-z]{1,8}\s*)?(\d+(?:\.\d+)?)\s*(mm|cm|um|μm|℃|%|시간|[TVAW](?![A-Za-z])|대|개|건|ea)?/gi, m;
        while ((m = re.exec(t))) { var end = m.index + m[0].length >= t.length; if (has[+m[2]] || !(m[3] || m[2].indexOf('.') > 0)) continue; has[+m[2]] = 1; N.push(m[0].trim() + (end ? '…(여기서 글이 끊김)' : '')); } if (N.length) O.push('새로 나온 숫자: ' + N.slice(0, 4).join(', '));
        var B = bookOf(), E = emails(pr.to + ',' + pr.cc).filter(function (e) { return /@kortek\./.test(e) && !BOT.test(e); }), kn = E.map(function (e) { return B.filter(function (r) { return String(r.email).toLowerCase() === e; })[0]; }), sq = function (s) { return String(s || '').replace(/\s/g, ''); };
        var h = /(수신|참조)\s*[:：]/.test(t.slice(0, 40)) ? t.slice(0, 140).split(/안녕/)[0] : '', D = (h.match(/[가-힣]{2,8}\s*\d?\s*팀/g) || []).map(sq); if (D.length && kn.every(Boolean)) D = D.filter(function (d) { return !kn.some(function (r) { return sq(r.dept) === d; }) && sq(old).indexOf(d) < 0; }); else D = []; if (D.length) O.push('받는 곳에 새로 들어온 부서: ' + D.join(', '));
        var said = String(pr.b || '').split(/\n|(?<=다)\./).map(function (s) { return s.replace(/\s+/g, ' ').trim(); }).filter(function (s) { return s.length > 12 && /결정|판단|문제\S*\s*없|불가피|때문에/.test(s); }).pop() || '';
        return { L: O, said: cut(said, 150) };
    }
    // 요청 글의 낱말 → 그 프로젝트에 적힌 담당자(답에 넣은 팀 전원을 보이면 누구에게 물을지 모른다)
    var TECH_ROLES = window.PM_TECH_ROLES = window.PM_TECH_ROLES || [['기구담당자', '기구', /간섭|치수|두께|높이|조립|테이프|나사|브라켓|케이스|도면|금형|파손/], ['HW담당자', '회로', /회로|PCB|커넥터|보드|전원|LVDS|EMI|노이즈/i], ['FW담당자', '펌웨어', /펌웨어|F\/?W\b|firmware|OSD|해상도/i], ['TSP담당자', '터치', /터치|touch|TSP|글라스/i], ['LCM담당자', '패널', /패널|빛샘|얼룩|잔상|휘도/]];
    function techWho(G, f, z) { var s = (G.S || []).filter(function (y) { return y.file === f; })[0], m = s && s.meta || {}, O = []; TECH_ROLES.forEach(function (r) { var n = String(m[r[0]] || '').split(/[,\/]/).map(function (x) { return x.trim(); }).filter(function (x) { return x && x !== G.my; }); if (n.length && r[2].test(z)) O.push(r[1] + ' ' + n.slice(0, 3).join(', ')); }); return O.slice(0, 3); }
    // 글머리에서 다른 분을 부르면 내 답장이 아니다(보낸 사람이 자기를 소개하는 "○○ 책임입니다" 는 아니다) — 그런 것은 예전처럼 AI 가 읽고 정한다
    function callsOther(G, t) { var re = /([가-힣]{2,4})\s*(?:책임매니저|책임|매니저|팀장|이사|부장|차장|과장|선임|수석)?\s*님(?![가-힣]*\s*(?:께서|이|의))|(?:^|[\s#.])([가-힣]{2,4})\s*(?:책임매니저|책임|매니저|팀장|부장|차장|과장|선임|수석)\s*[.,!]/g, m, s = String(t || '').replace(/\s+/g, ' ').slice(0, 90), who = []; while ((m = re.exec(s))) who.push(m[1] || m[2]); return who.length > 0 && !who.some(function (n) { return n === G.my || String(n).indexOf(G.my) >= 0; }); }
    function techReply(G, c) {
        if (c.kind !== 'reply' || !c.soon || !c.plan9 || !c.x || !c.x.part || c.x.m || c.x.mine || !/[가-힣]{4}/.test(c.txt || '') || callsOther(G, c.txt)) return c; var ky = (/\b([A-Z]{3,}-\d{1,5})\b/.exec(c.sj) || [])[1], all = [].concat.apply([], Object.keys(G.T).map(function (k) { return k === c.k || ky ? G.T[k] : []; }));
        var pr = all.filter(function (y) { return y.mine && y.t < c.t && (ky ? new RegExp('\\b' + ky + '\\b').test(y.sj) : 1); }).sort(function (a, b) { return b.t - a.t; })[0], p = c.plan9, RQ = /요청|부탁|문의|바랍니다|please|request/i, tx9 = String(c.txt || '').replace(/요청하신|요청\s*(드린|주신|건|사항)|(참조|참고|양해)\s*(를|을)?\s*(요청|부탁|바랍)\S*/g, ''); if (!/개선|재검토|간섭|불량|문제|이슈|파손|들뜸|깨짐|risk|issue|defect/i.test(c.sj + ' ' + c.txt)) return c; if (!RQ.test(tx9) && !RQ.test(pr ? c.sj.replace(/^((re|fw|fwd|회신|전달)\s*[:：]\s*)+/i, '').replace(pr.sj.replace(/^((re|fw|fwd|회신|전달)\s*[:：]\s*)+/i, ''), '') : c.sj)) return c; var sj = cut(c.sj.replace(/^((re|fw|fwd|회신|전달)\s*[:：]\s*)+/i, ''), 120), d = pr ? techDiff(G, c.sj, c.txt, pr) : null, bl = '[확인 필요: 요청에 대한 우리 판단]';
        c.nof = 1; c.tech = 1; c.pre = '원문을 열어 보고 판단을 적으셔야 합니다'; c.ask = []; c.rows = []; c.asked = cut(String(c.txt || '').replace(/\s+/g, ' ').trim(), 160); c.subject = 'RE: ' + sj; c.why = md(c.soon) + ' 조립·생산을 앞둔 제품에 새로 온 요청 — ' + cut(sj, 60);
        c.diff = [pr ? '전에 쓰신 글(' + md(pr.t) + ')' + (d.said ? ': "' + d.said + '"' : '이 있습니다') : '이 건으로 전에 쓰신 글은 찾지 못했습니다'].concat(pr ? [d.L.length ? '이번에 달라진 것 — ' + d.L.join(' · ') : '보이는 앞부분에서는 달라진 것을 찾지 못했습니다'] : []).concat((function (w) { return w.length ? ['확인할 분(프로젝트에 적힌 담당): ' + w.join(' · ')] : []; })(techWho(G, c.f, c.sj + ' ' + c.txt))).concat(['새 메일은 앞부분만 보입니다. 원문을 열어, 이미 답이 있는 질문은 지우고 보내세요']);
        if (pr) c.cc = emails(pr.to + ',' + pr.cc).filter(function (e, i, A) { return A.indexOf(e) === i && e !== String(c.to).toLowerCase() && e.split('@')[0] !== G.id && !BOT.test(e); }).join(', ');
        c.body = '안녕하십니까 ' + (G.my || '') + ' 입니다.\n' + hon(c.who) + ' !\n' + md(c.t) + ' 에 보내주신 "' + cut(sj, 70) + '" 메일 받았습니다.\n\n' + bl + '\n\n검토에 필요하여 아래 문의드립니다.\n1. ' + (p.prep ? md(p.prep) + ' 사전 조립, ' : '') + md(p.due) + ' 생산 전에 반영해야 하는 요청인지, 그 뒤에 반영해도 되는지요?\n2. ' + (pr ? md(pr.t) + ' 에 보내드린 메일 뒤 ' : '') + '새로 확인된 문제나 시험 결과가 있는지요?\n\n수고하십시요.'; return c;
    }
    // 생산을 앞둔 내 제품에 "고객 승인 회신 대기" 라고 적힌 뒤 승인됐다는 글이 없는 것 — 여쭙는 초안. 석 달에 1통뿐인 말이라(2026-12-29 실측) 조건을 좁게: 품번이 적힌 메일, 승인·대기가 한 문장
    function apwWhen(c) { return '생산 ' + md(c.apw) + ' 까지 ' + Math.max(0, Math.round((c.apw - t00()) / DAY)) + '일, 승인됐다는 글을 찾지 못함'; }
    function apvWait(G, plan, M) {
        var O = [], seen = {}, all = [].concat.apply([], Object.keys(G.T).map(function (k) { return G.T[k].map(function (x) { return { k: k, x: x }; }); })).sort(function (a, b) { return a.x.t - b.x.t; });
        (plan || []).forEach(function (p) {
            if (p.say || p.due < t00()) return; var nos = [].concat(p.no), has = function (x) { var s = x.sj + ' ' + x.b; return nos.some(function (n) { return s.indexOf(n) >= 0; }); };
            var z = all.filter(function (y) { return !y.x.mine && Date.now() - y.x.t < 45 * DAY && has(y.x) && /승인\s*(회신|결과)?\s*(을|를)?\s*대기/.test(y.x.b); }).pop(); if (!z) return; var x = z.x, B = String(x.b).replace(/\s+/g, ' '), s = (B.match(/[^.\n]*승인\s*(?:회신|결과)?\s*(?:을|를)?\s*대기[^.\n]*/) || [''])[0].trim().replace(/^[가-힣]{2,4}\s*(?:책임매니저|책임|매니저|팀장|이사|부장|차장|과장|선임|수석)?\s*님\s*,\s*/, ''), key9 = 'apw|' + nos.join(',') + '|' + Math.round(x.t / 6e4); if (seen[key9] || hid(((M || {}).seen || {})[key9], Date.now())) return; seen[key9] = 1;
            var r = TECH_ROLES.filter(function (q) { return q[2].test(s); })[0], ab = function (y) { return y.t > x.t + 6e4 && (has(y) || (y.ps || []).indexOf(p.f) >= 0) && (!r || r[2].test(y.sj + ' ' + y.b)); }, yes = function (b) { return /승인\s*(완료|됐|되었|받았|났|하였|했|함)|\bapproved?\b/i.test(b); };
            if (all.some(function (y) { return ab(y.x) && yes(y.x.b); })) return; var w = bookName(mailsOf(G, x)[0]) || nmOf(x.w), re = /([가-힣]{2,4})\s*(?:책임매니저|책임|매니저|팀장|이사|부장|차장|과장|선임|수석)?\s*님/g, c9 = [], m; while ((m = re.exec(B))) c9.push({ n: m[1], i: m.index });
            var who = c9.filter(function (c, i) { var g = B.slice(c.i, i + 1 < c9.length ? c9[i + 1].i : B.length); return c.n !== G.my && /고객|승인/.test(g) && /부탁|요청/.test(g); }).map(function (c) { return c.n; }).pop(), to = who ? mailOf(G, who) : ''; if (!to) { who = w; to = mailsOf(G, x)[0] || ''; }
            if (all.some(function (y) { return y.x.mine && ab(y.x) && /승인/.test(y.x.b) && emails(y.x.to + ',' + y.x.cc).indexOf(to) >= 0; })) return;   // 이미 여쭸다
            var wm = all.filter(function (y) { return !y.x.mine && mailsOf(G, y.x)[0] === mailsOf(G, x)[0]; }), v9 = r && wm.filter(function (y) { return (has(y.x) || (y.x.ps || []).indexOf(p.f) >= 0) && r[2].test(y.x.sj + ' ' + y.x.b) && /v\s?\d+\.\d+/i.test(y.x.b); }).pop(), ver = v9 ? (v9.x.b.match(/v\s?\d+\.\d+/gi) || []).map(function (q) { return q.replace(/\s/g, '').toLowerCase(); }).sort(function (a, b) { return parseFloat(a.slice(1)) - parseFloat(b.slice(1)); }).pop() : '';
            var reg = wm.filter(function (y) { return y.x.t > x.t + 6e4 && (y.x.ps || []).indexOf(p.f) >= 0 && /(상신|등록)\s*(했|하였|완료)/.test(y.x.b); })[0], tp = (r ? r[1] : '') + (ver ? ' ' + ver : ''), nm = nos.join(', ') + (tp ? ' ' + tp : '');
            O.push({ kind: 'nudge', apw: p.due, from9: w, news: 1, nof: 1, key: key9, k: z.k, x: x, sj: nm + ' 고객 승인 확인', txt: '', f: p.f, who: who, to: to, t: x.t, ask: [], rows: [], age: 0, score: 90, work: ['승인 확인', 0, 40], why: nm + ' — 고객 승인을 기다린다고 한 뒤 승인됐다는 글이 없습니다', asked: cut(s, 160),
                diff: (reg ? [md(reg.x.t) + ' 에 ' + w + ' 님이 등록·상신했다고 하셨습니다. 그 사이 승인됐을 수도 있습니다'] : []).concat(['편지함의 최근 메일은 앞부분만 봤습니다']), subject: nm + ' 고객 승인 여부 확인 요청', cc: who === w ? '' : mailsOf(G, x)[0] || '',
                body: '안녕하십니까 ' + (G.my || '') + ' 입니다.\n' + hon(who) + ' !\n' + nm + ' 의 고객 승인 여부를 여쭙습니다.\n\n- ' + md(x.t) + ' ' + w + ' 님 메일: "' + cut(s, 120) + '"\n- 생산 예정: ' + md(p.due) + (p.prep ? ' (사전 조립 ' + md(p.prep) + ')' : '') + '\n\n고객 승인을 받으셨는지, 아직이면 어디까지 진행되었는지 알려 주시기 바랍니다.\n수고하십시요.' });
        }); return O;
    }
    function planTable(P9, own, bad, tb) {
        if (!tb || !tb.R || !tb.t) return P9; var dt = function (s) { var m = /(\d{1,2})\/(\d{1,2})/.exec(s || ''); if (!m) return 0; var d = new Date(new Date(tb.t).getFullYear(), m[1] - 1, +m[2]); if (d - tb.t < -200 * DAY) d.setFullYear(d.getFullYear() + 1); return +d; };
        Object.keys(tb.R).forEach(function (n) {
            if (!own[n] || bad[n]) return; var r = tb.R[n], p = P9[n]; if (r.t && r.t !== tb.t) { planTable(P9, own, bad, { t: r.t, w: r.w || tb.w, R: (function (z) { z[n] = Object.assign({}, r, { t: 0, note: r.old ? '' : r.note }); return z; })({}) }); return; } var pd = dt(r.prod), pr = dt(r.prep); if (p && p.t > tb.t && p.d !== pr) return;   // 표보다 나중 메일이 다른 날을 말하면 그 메일이 이긴다
            var v = pd ? null : /(\d{1,2})\s*월\s*(?:말|초|중순|하순|상순|\d\s*주차?)/.exec(r.prod || ''); if (!pd && !v) return; var d = pd; if (v) { d = new Date(new Date(tb.t).getFullYear(), v[1] - 1, /말|하순/.test(v[0]) ? 25 : 1); if (d - tb.t < -200 * DAY) d.setFullYear(d.getFullYear() + 1); d = +d; }
            P9[n] = { no: n, d: d, vague: !!v, say: v ? v[0] : '', t: tb.t, w: tb.w || '', f: own[n], prep: pr && pr < d ? pr : 0, note: String(r.note || '').trim() };
        }); return P9;
    }
    // 먼저 만드는 수량의 날이 지나면 품번이 통째로 사라져, 나중에 만드는 잔량이 할 일에서 빠졌다(2026-12-30 날짜를 옮겨 보고 찾음) → 비고의 잔량 날짜로 이어서 본다
    function restLot(note, base) {
        var m = /(\d+)\s*(?:대|set|ea)?\s*(?:잔량\s*(?:은|분|분은)?|이어서)\s*(\d{1,2})\s*[\/월]\s*(\d{1,2})\s*일?\s*(주간|주)?/i.exec(note || ''); if (!m) return null;
        var d = new Date(new Date(base).getFullYear(), m[2] - 1, +m[3]); if (d - base < -200 * DAY) d.setFullYear(d.getFullYear() + 1); return { n: +m[1], d: +d, wk: m[4] ? 1 : 0 };
    }
    function planJobs(G, t0, ahead, tb, pm) {   // pm 을 주면 그분이 맡은 제품
        var own = {}, bad = {}, P9 = {}; G.S.forEach(function (s) { var m = s.meta || {}, z; try { z = JSON.stringify([m.KTKPN, m.models]) || ''; } catch (e) { z = ''; } (z.match(/(?:^|[^\d])\d{6}(?!\d)/g) || []).forEach(function (c) { c = c.slice(-6); if ((pm || G.my) && String(m['프로젝트담당자'] || '').split(/[,\/]/).map(function (n) { return n.trim(); }).indexOf(pm || G.my) >= 0) own[c] = s.file; else bad[c] = 1; }); });
        Object.keys(G.T).forEach(function (k) { G.T[k].forEach(function (x) { if (!/생산|양산|투입/.test(x.sj + ' ' + x.b)) return; plansIn(String(x.b).split(/-{3,}\s*Original|\nFrom\s*:/)[0], x.t).forEach(function (p) { if (!own[p.no] || bad[p.no]) return; if (!P9[p.no] || x.t > P9[p.no].t) P9[p.no] = { no: p.no, d: p.d, vague: p.vague, say: p.say, t: x.t, w: x.mine ? G.my : bookName(mailsOf(G, x)[0]) || nmOf(x.w), f: own[p.no] }; }); }); });
        [].concat(tb || [], (G.SC || []).filter(function (x) { return Object.keys(x.R || {}).length; })).sort(function (a, b) { return a.t - b.t; }).forEach(function (x) { planTable(P9, own, bad, x); }); var O = {}; Object.keys(P9).sort().forEach(function (n) { var p = P9[n], rs = !p.vague && p.d < t0 ? restLot(p.note, p.d) : null; if (rs && rs.d >= t0) p = Object.assign({}, p, { d: rs.d, prep: 0, rest: rs.n, wk: rs.wk }); if ((p.vague && !p.say) || p.d < t0 || Math.min(p.d, p.prep || p.d) > t0 + (p.vague ? 45 : ahead) * DAY) return; var k = (p.vague ? 'v' + p.say : p.d) + '|' + p.f + '|' + (p.note || ''); if (!O[k]) O[k] = { no: [], due: p.d, t: p.t, w: p.w, f: p.f, say: p.vague ? p.say : '', prep: p.prep || 0, note: p.note || '', rest: p.rest || 0, wk: p.wk || 0 }; O[k].no.push(n); if (p.t > O[k].t) { O[k].t = p.t; O[k].w = p.w; } }); return Object.keys(O).map(function (k) { O[k].nw = newPlan(G, O[k].t, O[k].no); return O[k]; }).sort(function (a, b) { return a.due - b.due; });
    }
    /* 🚢 고객 회의록에 적힌 출하 약속 — 여러 제품이 한 글에 섞여 있어, 그 줄 바로 앞에 줄머리로 나온 제품 이름(메일 키워드)의 것으로 본다(문장 안의 이름은 구역 제목이 아니다).
       우리 생산 예정이 출하일 사흘 안이거나 회의록의 생산 시작이 출하일보다 늦으면 맞지 않는다고 적는다(2026-12-29 실측 — 둘이 어긋난 채 아무도 몰랐다) */
    function shipWords(G) {
        var W = {}; G.S.forEach(function (s) {
            var m = s.meta || {}, mine = !!G.my && String(m['프로젝트담당자'] || '').split(/[,\/]/).map(function (n) { return n.trim(); }).indexOf(G.my) >= 0;
            String(m['메일키워드'] || '').split(',').forEach(function (k) { k = k.trim().toLowerCase(); var a = (k.match(/[a-z][a-z ]{4,}/) || [''])[0].trim(); [k, a].forEach(function (w) { if (!/[a-z]/.test(w) || !(w.length >= 5 || (w.length >= 3 && /\d/.test(w)))) return; var o = W[w] = W[w] || { f: [], other: 0 }; if (mine) { if (o.f.indexOf(s.file) < 0) o.f.push(s.file); } else o.other = 1; }); });
        }); return W;
    }
    /** 순수 함수 — 그 출하가 적힌 문장만 원문 그대로. 줄이 붙어 있는 글이 많아 다음 '○ sets ETD' 앞에서도 끊는다 */
    function shipQuote9(t) { var a = String(t).split(/\r?\n(?=\s*\d|\s*$|[A-Z])/)[0], n = a.slice(6).search(/\d{2,4}\s*(?:sets?|units?|pcs)\s*:?\s*ETD|[A-Z][a-z]+ Schedule|Launch/); return cut((n >= 0 ? a.slice(0, n + 6) : a).replace(/\s+/g, ' ').trim(), 130); }
    function shipsIn(txt, W, t) {
        txt = String(txt).replace(/\u00a0/g, ' '); var hits = [], low = txt.toLowerCase(), an = /[a-z0-9]/;
        Object.keys(W).forEach(function (w) { for (var i = low.indexOf(w); i >= 0; i = low.indexOf(w, i + 1)) if (!an.test(low.charAt(i - 1)) && !an.test(low.charAt(i + w.length)) && !low.slice(low.lastIndexOf('\n', i) + 1, i).trim()) hits.push({ i: i, w: w, o: W[w] }); }); hits.sort(function (a, b) { return a.i - b.i || b.w.length - a.w.length; });
        var O = [], re = /(\d{2,4})\s*(sets?|units?|pcs)\s*:?\s*ETD\s*(?:KTK|KORTEK)\s*(\d{1,2})\/(\d{1,2})(?:\/(20\d\d))?/ig, m, day = function (mo, d, y) { var z = new Date(y ? +y : new Date(t).getFullYear(), mo - 1, +d); if (!y && z - t < -180 * DAY) z.setFullYear(z.getFullYear() + 1); return +z; };
        while ((m = re.exec(txt))) {
            var h = hits.filter(function (x) { return x.i < m.index; }).pop(); if (!h || h.o.other || !h.o.f.length) continue;
            var sec = txt.slice(h.i, m.index), f = h.o.f, sz = (sec.match(/(\d{1,2}(?:\.\d)?)\s*["”″]/g) || []).pop(), one = sz ? f.filter(function (x) { var z = /(\d+(?:\.\d+)?)$/.exec(x.replace(/\.json$/, '')); return z && +z[1] === parseFloat(sz); }) : []; if (one.length) f = one;
            var sub = '', st = 0, q, r1 = /delivery schedule for ([^:\n]{3,40}?)\s*(?:\([^)]*\))?\s*:|([A-Z][\w\/]{2,20}) Schedule/g, r2 = /production begins on (\d{1,2})\/(\d{1,2})/ig; while ((q = r1.exec(sec))) { q = (q[1] || q[2]).trim(); if (!/^(production|delivery|kortek|estimated|current|updated)$/i.test(q)) { sub = q; st = 0; r2.lastIndex = r1.lastIndex; var b = r2.exec(sec); if (b) st = day(+b[1], b[2]); } }
            O.push({ n: +m[1], unit: m[2], due: day(+m[3], m[4], m[5]), name: txt.substr(h.i, h.w.length) + (sub ? ' ' + sub : ''), f: f, start: st, q: shipQuote9(txt.slice(m.index)) });
        } return O;
    }
    // 저장된 앞부분 안에 인용이 시작되는 자리까지 있으면(= 새로 쓴 글이 다 있음) 전문을 받지 않는다 — 첨부가 큰 글 하나를 여는 데 2초가 걸려, 앱을 막 열었을 때 할 일이 시간 안에 안 모였다(2026-12-30 실측)
    function ownDone(b) { b = String(b || ''); return /\n\s*From\s*:|-{3,}\s*Original/.test(b); }
    async function shipJobs(G, t0, ahead, plan) {
        var W = shipWords(G), L = [].concat.apply([], Object.keys(G.T).map(function (k) { return G.T[k]; })).filter(function (x) { return t0 - x.t < 35 * DAY && /weekly|minutes|회의록|\bmeet/i.test(x.sj) && (x.m || /ETD/i.test(x.b)); }).sort(function (a, b) { return b.t - a.t; }).slice(0, 12), end = Date.now() + 8000;
        for (var i = 0; i < L.length && Date.now() < end; i++) {
            var x = L[i], b = x.b; if (x.m && window._mbFullBody && !ownDone(x.m.body2000)) { try { b = (await window._mbFullBody(x.m)).body || b; } catch (e) { b = x.b; } } else if (x.m && x.m.body2000) b = x.m.body2000; b = String(b).split(/\n\s*From\s*:|-{3,}\s*Original/)[0];
            if ((b.match(/ETD\s*(KTK|KORTEK)\s*\d/ig) || []).length < 3) continue;   // 출하 일정이 여러 줄인 회의록만, 가장 새것 하나
            var seen = {}; return shipsIn(b, W, x.t).filter(function (o) { var k = o.n + '|' + o.due + '|' + o.name; if (seen[k] || o.due < t0 || o.due > t0 + ahead * DAY) return false; seen[k] = 1; return true; }).map(function (o) {
                o.t = x.t; o.sj = x.sj; o.old = Math.round((t0 - x.t) / DAY); var p = (plan || []).filter(function (z) { return !z.say && o.f.indexOf(z.f) >= 0 && (!z.rest || z.rest === +o.n); }).sort(function (a, z) { return z.due - a.due; })[0]; o.plan = p && p.due > o.due - 3 * DAY ? p : null; o.fit = p && !o.plan ? p : null; o.made = !p && (plan || []).some(function (z) { return z.rest && o.f.indexOf(z.f) >= 0; }) ? 1 : 0; o.late = !o.fit && !o.made && o.start > o.due ? o.start : 0; return o;   // 우리 일정표가 출하일 전에 끝나면 회의록의 옛 생산 시작은 따지지 않는다
            }).sort(function (a, z) { return a.due - z.due; }).slice(0, 5);
        } return [];
    }
    // 📐 곧 생산하는데 동료가 올린 설계변경(E.C.O)이 아직 결재 중 — 할 일은 내가 올린 문서만 봐서 빠져 있었다(2026-12-29 실측). 제품 하나에 한 통, 올린 분께 여쭙는다
    async function ecoDocs() {
        var L = await Promise.all(['viewer', 'approve'].map(async function (b) { var j = await (await fetch('http://127.0.0.1:5000/gw/approval/doclist?duration=12&limit=100&box=' + b)).json(); if (!j || j.ok === false) throw new Error('문서함 응답 없음'); return j.docs || j.items || []; })), h = {};
        return L[0].concat(L[1]).filter(function (d) { return !h[d.id] && (h[d.id] = 1); });
    }
    // 부탁한 자재가 결재 중인 설계변경 본문에 이미 들어 있나 — js/109 가 "답 없이 남음" 대신 "포함, 결재 중" 이라고 적을 때 부른다(읽기만, 10분 기억)
    // 제품 번호(50으로 시작)는 문서마다 다 들어 있어 근거가 못 된다 → 부품 번호로만 본다
    var EBODY = { at: 0, L: null }, MBODY = {};
    /** 표에서 '제품 번호 | 부품 번호' 가 나란한 칸 — [제품, 부품] */
    function cellPairs(e) { var O = []; Array.prototype.forEach.call(e.querySelectorAll('tr'), function (tr) { if (tr.querySelector('tr')) return; var c = Array.prototype.map.call(tr.cells, function (x) { return (x.textContent || '').trim(); }); for (var i = 0; i + 1 < c.length; i++) if (/^5\d{5}$/.test(c[i]) && /^1\d{5}$/.test(c[i + 1])) O.push([c[i], c[i + 1]]); }); return O; }
    /* 🧩 부품 → 어느 제품에 쓰나(2026-12-30) — 프로젝트 파일 하나에 제품이 셋인데 파일만 보고 가장 이른 생산에 이었다가, 한 달 뒤 만들 제품의 부품을 "코앞"이라고 알렸다.
       저장된 BOM 과 결재 중인 설계변경 표로 가른다. 없으면 모른다고 적는다 */
    function partMap(G, plan, eco) {
        var M = {}, add = function (c, n) { var a = M[c] = M[c] || []; if (a.indexOf(n) < 0) a.push(n); }, F = (plan || []).map(function (p) { return p.f; });
        (G.S || []).forEach(function (s) { if (F.indexOf(s.file) < 0) return; var td = s.open ? window.tabData : s.td, B = (td && td.bomByUnit) || {}; Object.keys(B).forEach(function (u) { var n = String((B[u] || {}).material || ''); if (!/^5\d{5}$/.test(n)) return; var h = {}; (JSON.stringify(B[u]).match(ARR9.part) || []).forEach(function (c) { if (!h[c]) { h[c] = 1; add(c, n); } }); }); });
        (eco || []).forEach(function (d) { (d.rows || []).forEach(function (q) { add(q[1], q[0]); }); }); return M;
    }
    /** 설계변경 표의 줄 — [{ no 제품, c 부품, d 내역, k '추가'|'삭제'|'수량' }] */
    function chgRows(e) {
        var O = []; Array.prototype.forEach.call(e.querySelectorAll('tr'), function (tr) { if (tr.querySelector('tr')) return; var c = Array.prototype.map.call(tr.cells, function (x) { return (x.textContent || '').replace(/\s+/g, ' ').trim(); }), i = c.findIndex(function (x, j) { return /^5\d{5}$/.test(x) && /^\d{6}$/.test(c[j + 1] || ''); }); if (i < 0) return; var t = c.slice(i + 3).join('|'), k = /수량\s*변경/.test(t) ? '수량' : /추가/.test(t) ? '추가' : /삭제/.test(t) ? '삭제' : ''; if (k) O.push({ no: c[i], c: c[i + 1], d: c[i + 2] || '', k: k }); }); return O;
    }
    var PARTW9 = [[/^PBA-CNV/i, '컨버터'], [/^PBA/i, 'PCB 조립품'], [/^PCB/i, 'PCB'], [/^LABEL/i, '라벨'], [/^SCREW/i, '나사'], [/^FOAM/i, '폼 테이프'], [/^TAPE/i, '테이프'], [/^HN\b|^HARNESS/i, '하네스'], [/^BOX/i, '박스 자재'], [/^CUSHION/i, '완충재'], [/^SILICAGEL/i, '방습제'], [/^BONDING/i, '접착제']];
    /** 이 제품에서 무엇이 바뀌나 — 같은 종류의 삭제·추가는 내역이 가장 비슷한 것끼리 '교체' 로. { s 짧게, t 부품 번호까지 } */
    function chgSay(R, nos) {
        var g = {}, H = []; (R || []).filter(function (x) { return nos.indexOf(x.no) >= 0; }).forEach(function (x) { var w = (PARTW9.filter(function (p) { return p[0].test(x.d); })[0] || [])[1] || cut(x.d.split('>')[0].replace(/\([^)]*\)/g, '').trim(), 16) || x.c, o = g[w]; if (!o) { o = g[w] = { 추가: [], 삭제: [], 수량: [] }; H.push(w); } if (!o[x.k].some(function (y) { return y.c === x.c; })) o[x.k].push(x); });
        var S = [], T = [], tok = function (d) { return d.split(/[>,]/).map(function (z) { return z.trim(); }).filter(function (z) { return z && z !== '-'; }); };
        H.forEach(function (w) {
            var o = g[w], add = o.추가.slice(), v = []; o.삭제.forEach(function (x) { if (!add.length) { v.push('삭제'); T.push(w + ' 삭제(' + x.c + ')'); return; } var a = tok(x.d), best = add.map(function (y) { return [tok(y.d).filter(function (z) { return a.indexOf(z) >= 0; }).length, y]; }).sort(function (p, q) { return q[0] - p[0]; })[0][1]; add.splice(add.indexOf(best), 1); v.push('교체'); T.push(w + ' 교체(' + x.c + ' → ' + best.c + ')'); });
            if (add.length) { v.push('추가'); T.push(w + ' 추가(' + add.map(function (y) { return y.c; }).join(', ') + ')'); } if (o.수량.length) { v.push('수량 변경'); T.push(w + ' 수량 변경(' + o.수량.map(function (y) { return y.c; }).join(', ') + ')'); }
            S.push(w + ' ' + v.filter(function (z, i, a) { return a.indexOf(z) === i; }).join('·'));
        }); return S.length ? { s: S.slice(0, 2).join(', ') + (S.length > 2 ? ' 외' : ''), t: T.slice(0, 6).join(', ') + (T.length > 6 ? ' 외 ' + (T.length - 6) + '가지' : '') } : null;
    }
    function usedIn(M, C) { var O = []; (C || []).forEach(function (c) { ((M || {})[c] || []).forEach(function (n) { if (O.indexOf(n) < 0) O.push(n); }); }); return O; }
    async function matCodes(d) {
        if (MBODY[d.id]) return MBODY[d.id]; try { var j = await (await fetch('http://127.0.0.1:5000/gw/approval/body-html?docId=' + d.id)).json(); if (!j || !j.ok) return []; var e = new DOMParser().parseFromString(j.html || '', 'text/html'), O = []; Array.prototype.forEach.call(e.querySelectorAll('td'), function (x) { var s = (x.textContent || '').trim(); if (/^1\d{5}$/.test(s) && O.indexOf(s) < 0) O.push(s); }); return (MBODY[d.id] = O); } catch (z) { return []; }
    }
    /** 부품이 어느 제품 것인지 모은다 — 설계변경 본문은 BOM 으로 모자랄 때만 읽는다 */
    async function partKnow(G, plan, docs) {
        var K = { map: partMap(G, plan), codes: {} }, D = (docs || []).filter(function (d) { return isMat9(d) && !/완료|반려|취소|회수|임시/.test(d.status || '') && (plan || []).some(function (p) { return ecoFit(d, p); }); }).slice(0, 6);
        (await Promise.all(D.map(matCodes))).forEach(function (c, i) { K.codes[D[i].id] = c; }); var gap = D.some(function (d) { return K.codes[d.id].some(function (c) { return !K.map[c]; }); }) || arrCards(G, plan, {}, K.map, 1).some(function (c) { return c.arr9.unk; });
        var near = (plan || []).filter(function (p) { return !p.say && p.due >= t00() && p.due <= t00() + 14 * DAY; }), eco = (docs || []).some(function (d) { return isEco9(d) && near.some(function (p) { return ecoFit(d, p); }); });
        if (gap || eco) { try { K.eco = await ecoBodies(); if (gap) K.map = partMap(G, plan, K.eco); } catch (e) { /* 모르면 모른다고 적는다 */ } } return K;
    }
    function ecoNos(t) { var h = {}; return (String(t || '').split(/-{3,}\s*Original|\nFrom\s*:/)[0].match(/(?:^|[^\d-])\d{6}(?![\d-])/g) || []).map(function (z) { return z.slice(-6); }).filter(function (n) { return !/^50/.test(n) && !h[n] && (h[n] = 1); }); }
    async function ecoBodies(vl) {
        if (EBODY.L && Date.now() - EBODY.at < 6e5) return EBODY.L; if (EBODY.p) return EBODY.p; EBODY.p = ecoRead9(vl); try { return await EBODY.p; } finally { EBODY.p = null; }
    }
    async function ecoRead9(vl) {
        var D = (vl || await ecoDocs()).filter(function (d) { return /E\.?C\.?O/i.test(d.formName || '') && !/완료|반려|취소|회수|임시/.test(d.status || ''); }).slice(0, 12);
        var L = await Promise.all(D.map(async function (d) {
            try { var j = await (await fetch('http://127.0.0.1:5000/gw/approval/body-html?docId=' + d.id)).json(); if (!j || !j.ok) return null; var e = new DOMParser().parseFromString(j.html || '', 'text/html'); e.querySelectorAll('script,style').forEach(function (x) { x.remove(); }); return { id: d.id, eco: (String(d.title).match(/ECO\d{4}[A-Z]{2}\d{2}/i) || [cut(d.title, 40)])[0], title: d.title, who: d.drafterName || '', t: +new Date(d.draftedAt), turn: String(d.currentUsers || '').trim().split(/[\s,]+/).join(', '), body: e.body.textContent || '', rows: cellPairs(e), chg: chgRows(e) }; } catch (z) { return null; }
        })); EBODY = { at: Date.now(), L: L.filter(Boolean) }; return EBODY.L;
    }
    function ecoIn(L, nos) { return (L || []).map(function (d) { var N = nos.filter(function (n) { return d.body.indexOf(n) >= 0; }); return N.length ? { id: d.id, eco: d.eco, who: d.who, t: d.t, turn: d.turn, nos: N, all: N.length === nos.length, say: N.join(', ') + ' — ' + d.eco + ' 에 포함, 결재 중' + (d.turn ? '(' + d.turn + ' 님 차례)' : '') } : null; }).filter(Boolean); }
    async function ecoHas(t) { var nos = Array.isArray(t) ? t.map(String) : ecoNos(t); if (!nos.length) return []; try { return ecoIn(await ecoBodies(), nos); } catch (e) { return []; } }
    function ecoFit(d, p) {   // 제목에 제품 번호가 있으면 번호로만, 없으면 파일 이름의 모델 낱말로(맨 앞 고객 이름은 빼고 — 형제 모델까지 걸린다)
        var s = String(d.title || ''), n = s.match(/(?:^|\D)(5\d{5})(?!\d)/g); if (n) return p.no.some(function (x) { return s.indexOf(x) >= 0; }); var z = s.toLowerCase().replace(/[^a-z0-9가-힣]/g, '');
        return String(p.f || '').replace(/\.json$/, '').toLowerCase().split('_').slice(1).some(function (w) { w = w.replace(/[^a-z0-9]/g, ''); return w.length >= 5 && /[a-z]/.test(w) && z.indexOf(w) >= 0; });
    }
    // 📄 "금일 E.C.O 상신 예정입니다" 라고 한 뒤 그날이 지났는데 결재 문서함에 없는 것 — 2주 안에 생산할 내 제품만. 내가 부탁한 글이 아니어도(기술팀 물음에 답한 말) 생산이 걸린다(2026-12-29 실측: 등록된 문서와 제품이 다른데 할 일에 없었다)
    function ecoVow(b, t) {
        var L = String(b || '').slice(0, 900).replace(/E\s*\.\s*C\s*\.\s*O\s*\.?/gi, 'ECO').split(/[.\n!]/);
        for (var i = 0; i < L.length; i++) { var s = L[i].replace(/\s+/g, ' ').trim(); if (!/상신|기안|ECO/i.test(s) || !/예정|하겠|올리겠|드리겠/.test(s) || /부탁|바랍|했습|되었|완료/.test(s)) continue; if (/금일|오늘|당일/.test(s)) return { d: new Date(t).setHours(0, 0, 0, 0), s: cut(s, 90) }; var v = vowed(s, t); if (v) return { d: v.d, s: cut(s, 90) }; }
        return null;
    }
    /** 올리겠다고 한 것이 무엇인가 — 그 말에서 때와 '상신' 앞까지 */
    function vowOf(s) { var w = String(s || '').replace(/\s*(은|는|이|가|을|를)?\s*(금일|오늘|당일|내일|\d{1,2}\s*[\/월]|ECO|설계\s*변경|상신|기안).*$/, '').replace(/^.*[.…:]\s*/, '').trim(); return w.length >= 4 && w.length <= 40 ? w : ''; }
    /** 같은 메일에 "제품 값은 이미 다른 결재 문서에 들어 있다" 고 적혀 있으면 그 문장 — 그러면 올리기로 한 것은 문서 정리이고 생산을 막지 않는다(2026-12-30) */
    function appliedIn(b) {
        var s = String(b || '').slice(0, 1200).replace(/https?:\/\/\S+/g, ' ').replace(/E\s*\.\s*C\s*\.\s*O\s*\.?/gi, 'ECO ').split(/(?<=[다요음임])\s*\.|[\n!]/).map(function (z) { return z.replace(/\s+/g, ' ').trim(); });
        return cut(s.filter(function (z) { return /(적용|반영|포함)\s*(이\s*)?(되어\s*있|돼\s*있|되었|됐|됨|했|하였)/.test(z) && /ECO|결재|설계\s*변경/.test(z) && !/예정|않|안\s*(되|돼|됐)|미\s*(적용|반영)|\?|까요|[인는]지/.test(z); }).map(function (z) { return z.replace(/^.*?(?:수가?\s*없기\s*때문에|때문에|없어서?)\s*,?\s*/, ''); })[0] || '', 140);
    }
    function vowEco(G, plan, docs, M) {
        var O = [], now = Date.now(), P9 = (plan || []).filter(function (p) { return !p.say && p.due >= t00() && p.due <= t00() + 14 * DAY; }); if (!P9.length || !docs || !docs.length) return O;
        Object.keys(G.T).forEach(function (k) { G.T[k].forEach(function (x) {
            if (x.mine || now - x.t > 21 * DAY) return; var p = P9.filter(function (q) { return (x.ps || []).indexOf(q.f) >= 0; }); if (!p.length) return; var v = ecoVow(x.b, x.t), e = mailsOf(G, x)[0], w = bookName(e) || nmOf(x.w); if (!v || !e || wdays(v.d, now) < 1) return;
            if (docs.some(function (d) { return d.drafterName === w && /E\.?C\.?O/i.test(d.formName || '') && +new Date(d.draftedAt) > x.t - 6 * 36e5; })) return;   // 그 뒤 그분이 올린 설계변경이 있으면 지킨 것으로 본다
            var key9 = 'v|' + Math.round(x.t / 6e4); if (hid(((M || {}).seen || {})[key9], now) || O.some(function (c) { return c.key === key9; })) return;
            var no = [].concat.apply([], p.map(function (q) { return q.no; })), due = Math.min.apply(null, p.map(function (q) { return q.due; })), nm = p[0].f.replace(/\.json$/, '') + ' (' + no.join(', ') + ')';
            var in9 = appliedIn(x.b);
            O.push({ kind: 'nudge', vw9: in9 ? 0 : due, voc9: in9, news: 1, cc: '', nof: 1, key: key9, k: k, x: x, sj: '올리기로 한 설계변경 — ' + (vowOf(v.s) || cut(x.sj.replace(/^((re|fw|fwd)\s*[:：]\s*)+/i, ''), 60)), txt: x.b, f: p[0].f, who: w, to: e, t: x.t, ask: [], rows: [], age: Math.max(0, Math.ceil((t00() - v.d) / DAY)), score: in9 ? 500 : 994, work: ['설계변경 상신 확인', 0, 40], pre: '나에게 보이는 결재 문서만 봤습니다. 이미 올리셨을 수도 있습니다',
                why: md(v.d) + ' 에 올리겠다고 한 설계변경' + (vowOf(v.s) ? '(' + vowOf(v.s) + ')' : '') + '을 결재 문서함에서 못 찾았습니다' + (in9 ? ' — 문서 정리(생산에 쓰는 것은 다른 결재 문서에 있다고 하심)' : ' — ' + md(due) + ' 생산'), diff: ['적힌 말: "' + v.s + '"'].concat(in9 ? ['같은 메일: "' + in9 + '"'] : []), subject: nm + (in9 ? '' : ' 생산 전') + ' 설계변경 상신 확인',
                body: '안녕하십니까 ' + (G.my || '') + ' 입니다.\n' + hon(w) + ' !\n' + md(x.t) + ' 메일에서 "' + v.s + '" 라고 알려 주신 건으로 여쭙습니다.\n' + (in9 ? '' : nm + ' 생산이 ' + md(due) + ' 예정입니다. ') + '설계변경을 올리셨는지, 올리셨으면 문서 번호를 알려 주시기 바랍니다.\n' + (in9 ? '아직이면 언제 올리실 예정인지도' : '아직이면 생산 전에 끝날 수 있는지도') + ' 함께 부탁드립니다.\n수고하십시요.' });
        }); }); return O;
    }
    /* 📦 들어오기로 한 날이 지났는데 왔다는 글이 없는 부품(2026-12-30) — 3주 안에 생산할 내 제품만, 지난 2주 안의 날만.
       늦었다고 말하지 않는다: 메일에 안 적혔을 뿐일 수 있다 */
    var ARR9 = { word: /납품|입고|도착|입수/, not: /선적|완료|이후|자제|연차|마감|결제|비용/, got: /(?:입고|납품|도착|수령|입수)\s*(?:이|가|은|는|을|를)?\s*(?:완료|되었|됐|됨|했|하였|확인했|확인하였)|잘\s*받았|수령했/, part: /(?<!\d)1\d{5}(?!\d)/g };
    /** 글에서 '들어올 날' — [{ d, s }]. 기간("12/29~1/5")이면 끝나는 날 */
    function arrDays(b, t) {
        var O = [], y0 = new Date(t).getFullYear(); String(b || '').slice(0, 2500).split(/\n|[.!?](?=\s)/).forEach(function (l) {
            var re = /(?:(20\d\d)\s*[-./년]\s*)?(\d{1,2})\s*(?:\/|-|월\s*)(\d{1,2})(?!\d)\s*일?(?:\s*\([^)]{1,3}\))?(?:\s*~\s*(\d{1,2})\s*(?:\/|월\s*)(\d{1,2})(?!\d))?/g, m; if (!ARR9.word.test(l)) return;
            while ((m = re.exec(l))) { var c = l.slice(Math.max(0, m.index - 18), m.index + m[0].length + 14), mo = +(m[4] || m[2]), da = +(m[5] || m[3]); if (!ARR9.word.test(c) || ARR9.not.test(c) || mo < 1 || mo > 12 || da < 1 || da > 31) continue; var d = new Date(m[1] ? +m[1] : y0, mo - 1, da); if (!m[1] && d - t < -180 * DAY) d.setFullYear(d.getFullYear() + 1); if (+d >= t - DAY) O.push({ d: +d, s: cut(l.replace(/\s+/g, ' ').trim(), 90) }); }
        }); return O;
    }
    function arrCards(G, plan, M, map, loose) {
        var t = t00(), by = {}, all = [].concat.apply([], Object.keys(G.T).map(function (k) { return G.T[k]; })), P9 = (plan || []).filter(function (p) { return !p.say && p.due >= t && p.due <= t + 21 * DAY; }); if (!P9.length) return [];
        var codes = function (x) { return (String(x.sj + ' ' + ((x.m && x.m.body2000) || '') + ' ' + x.b).match(ARR9.part) || []).filter(function (c, i, a) { return a.indexOf(c) === i; }); };
        all.forEach(function (x) {
            if (t - x.t > 60 * DAY) return; var pl = P9.filter(function (p) { return (x.ps || []).indexOf(p.f) >= 0; }); if (!pl.length) return; var L = arrDays(x.b, x.t).sort(function (a, b) { return b.d - a.d; }); if (!L.length || L[0].d >= t || t - L[0].d > 14 * DAY) return; var C = codes(x), U = usedIn(map, C); if (U.length) { pl = pl.filter(function (p) { return p.no.some(function (n) { return U.indexOf(n) >= 0; }); }); if (!pl.length) return; C = C.filter(function (c) { return !(map[c] || []).length || pl.some(function (p) { return p.no.some(function (n) { return map[c].indexOf(n) >= 0; }); }); }); }
            var P2 = pl.filter(function (p) { return p.no.some(function (n) { return (x.sj + ' ' + x.b).indexOf(n) >= 0; }); }); if (!C.length && !P2.length) return;
            var sib = (plan || []).filter(function (p) { return p.f === pl[0].f; }).reduce(function (a, p) { return a.concat(p.no); }, []); if (!loose && !U.length && !P2.length && sib.length > 1) return;   // 제품이 여럿인데 어느 것인지 모르면 올리지 않는다
            var due = Math.min.apply(null, (P2.length ? P2 : pl).map(function (p) { return p.due; })), o = by[pl[0].f + L[0].d] = by[pl[0].f + L[0].d] || { f: pl[0].f, d: L[0].d, due: due, no: (P2.length ? P2 : pl).filter(function (p) { return p.due <= due + 7 * DAY; }).map(function (p) { return p.no.join(', '); }), X: [], C: [], to: [], who: [], unk: 1 }; if (U.length || P2.length) o.unk = 0;
            o.X.push({ x: x, s: L[0].s }); C.forEach(function (c) { if (o.C.indexOf(c) < 0) o.C.push(c); });
            // 부탁한 글이면 받은 분께, 알려 준 글이면 쓴 분께 묻는다
            var ask = x.mine || /발주|요청|부탁|바랍|주세요|P\.?O(?![a-z])/i.test(own(x.b)), E = ask && emails(x.to).length <= 3 ? emails(x.to) : mailsOf(G, x); E.forEach(function (e) { if (o.to.indexOf(e) >= 0 || e.split('@')[0] === G.id || BOT.test(e)) return; var a = addrs(x.to + ',' + x.se).filter(function (z) { return emails(z)[0] === e; })[0], n = bookName(e) || nmOf(a || ''); if (!n) return; o.to.push(e); o.who.push(n); });
        });
        return Object.keys(by).map(function (k) {
            var o = by[k], last = Math.max.apply(null, o.X.map(function (z) { return z.x.t; })), K = o.X.map(function (z) { return z.x.k; }), near = function (y) { var c = o.C.filter(function (q) { return (y.sj + ' ' + y.b).indexOf(q) >= 0; }); return { c: c, k: K.indexOf(y.k) >= 0 }; }, gone = false;
            all.filter(function (y) { return y.t > last; }).forEach(function (y) { var n = near(y); if (!n.c.length && !n.k) return; if (arrDays(y.b, y.t).some(function (z) { return z.d >= t; })) gone = true; if (!ARR9.got.test(y.b)) return; if (!n.c.length) gone = true; else o.C = o.C.filter(function (q) { return n.c.indexOf(q) < 0; }); });
            if (gone || !o.to.length || (!o.C.length && codes(o.X[0].x).length)) return null; var key9 = 'arr|' + o.d + '|' + o.f; if (hid(((M || {}).seen || {})[key9], Date.now())) return null;
            var after = all.filter(function (y) { var n = near(y); return y.t > last && (n.c.length || n.k); }).sort(function (a, b) { return b.t - a.t; })[0], z = o.X.sort(function (a, b) { return a.x.t - b.x.t; }), w0 = nmOf(z[0].x.w), parts = o.C.length ? o.C[0] + (o.C.length > 1 ? ' 외 ' + (o.C.length - 1) + '개' : '') : o.no.join(', ') + ' 부품', nm = o.f.replace(/\.json$/, '') + ' (' + o.no.join(', ') + ')', ds = z.map(function (q) { return md(q.x.t); }).filter(function (q, i, a) { return a.indexOf(q) === i; }).join(', ');
            return { kind: 'nudge', vw9: o.due, arr9: { d: o.d, by: w0, ds: ds, parts: parts, unk: !!o.unk }, news: 1, cc: '', nof: 1, key: key9, k: z[0].x.k, x: null, sj: '부품 입고 — ' + parts + ', ' + md(o.d) + ' 예정', txt: '', f: o.f, who: o.who.join(', '), to: o.to.join(', '), t: last, ask: [], rows: [], age: Math.max(0, Math.ceil((t - o.d) / DAY)), score: 996, work: ['부품 입고 확인', 0, 40], pre: '메일만 봤습니다. 이미 들어왔는데 메일에 안 적혔을 수도 있습니다' + (o.unk ? '. 이 부품을 어느 제품에 쓰는지도 확인하지 못했습니다' : ''),
                why: md(o.d) + ' 에 들어오기로 한 부품(' + parts + ')이 왔다는 글을 찾지 못했습니다 — ' + md(o.due) + ' 생산' + (o.unk ? ' 제품의 것인지는 모름' : ''), diff: z.slice(0, 3).map(function (q) { return md(q.x.t) + ' ' + nmOf(q.x.w) + ' 님 글: "' + q.s + '"'; }).concat(o.C.length > 1 ? ['부품: ' + o.C.join(', ')] : [], after ? ['그 뒤 마지막 글: ' + md(after.t) + ' ' + nmOf(after.w) + ' 님 "' + cut(own(after.b).replace(/\s+/g, ' ').trim(), 80) + '"'] : []), subject: nm + ' 생산 전 부품 입고 확인',
                body: '안녕하십니까 ' + (G.my || '') + ' 입니다.\n' + o.who.map(hon).join(', ') + ' !\n' + nm + ' 생산이 ' + md(o.due) + ' 예정이어서 부품 입고를 여쭙습니다.\n' + ds + ' 메일에 ' + md(o.d) + ' 납품으로 적힌 아래 부품이 들어왔는지, 아직이면 언제 들어오는지 맡으신 것만 알려 주시기 바랍니다.\n' + (o.C.length ? '\n' + o.C.map(function (c) { return '- ' + c; }).join('\n') + '\n' : '') + '\n수고하십시요.' };
        }).filter(Boolean);
    }
    // 설계변경뿐 아니라 원자재 승인 결과서(금형 가승인 등)도 생산 전에 끝나야 한다
    function isEco9(d) { return /E\.?C\.?O/i.test(d.formName || ''); }
    function isMat9(d) { return /^원자재\s*승인/.test(d.formName || ''); }
    function ecoWord(D) { var e = D.filter(isEco9).length, m = D.length - e; var w = D.filter(function (d) { return isEco9(d) && d.chg9; }).map(function (d) { return d.chg9.s; }).filter(function (z, i, a) { return a.indexOf(z) === i; }); return [e ? '설계변경 ' + e + '건' + (w.length ? '(' + w.slice(0, 2).join(', ') + ')' : '') : '', m ? '원자재 승인 ' + m + '건' : ''].filter(Boolean).join('·'); }
    /** 원자재 승인이 이 제품 것인가 — 다른 제품에만 쓰는 부품이면 뺀다, 모르면 표시만 */
    function matFor(d, o, K) { if (!isMat9(d) || !K) return true; var C = K.codes[d.id] || [], U = usedIn(K.map, C); d.unk9 = !U.length; return !U.length || o.no.some(function (n) { return U.indexOf(n) >= 0; }); }
    function ecoCards(G, plan, docs, M, K) {
        var by = {}, mine = [].concat.apply([], Object.keys(G.T).map(function (k) { return G.T[k]; })).filter(function (x) { return x.mine; });
        (plan || []).forEach(function (p) { if (p.say || p.due < t00() || p.due > t00() + 14 * DAY) return; var o = by[p.f] = by[p.f] || { f: p.f, due: p.due, no: [], D: [] }; o.due = Math.min(o.due, p.due); o.due2 = Math.max(o.due2 || 0, p.due); o.no = o.no.concat(p.no); });
        return Object.keys(by).map(function (f) {
            var o = by[f]; o.D = (docs || []).filter(function (d) { var c = (String(d.title).match(/ECO\d{4}[A-Z]{2}\d{2}/i) || [''])[0], t = +new Date(d.draftedAt); return (isEco9(d) || isMat9(d)) && !/완료|반려|취소|회수|임시/.test(d.status || '') && String(d.currentUsers || '').trim() && d.drafterName && d.drafterName !== G.my && ecoFit(d, o) && matFor(d, o, K) && !(c && mine.some(function (x) { return x.t > t && (x.sj + ' ' + x.b).indexOf(c) >= 0 && /결재|승인/.test(x.b); })); }).sort(function (a, b) { return String(a.draftedAt).localeCompare(String(b.draftedAt)); });
            if (!o.D.length) return null; var key9 = 'eco|' + o.D.map(function (d) { return d.id; }).join('+'); if (hid(((M || {}).seen || {})[key9], Date.now())) return null;
            o.D.forEach(function (d) { var b = isEco9(d) && K && (K.eco || []).filter(function (z) { return z.id === d.id; })[0]; d.chg9 = b ? chgSay(b.chg, o.no) : null; }); return ecoOf(G, o, key9);
        }).filter(Boolean);
    }
    /** 묶어 적은 결재를 건별로 — 한 분과 통화할 때 남의 건까지 그분 것처럼 보였다. { no, who: 올린 분, turn: [지금 차례], title, id } */
    function ecoRows(D) { return (D || []).map(function (d) { var t = String(d.title || '').split(/\s\/\s/)[0].trim(); return { no: (/EC[OR]\d{4}[A-Z]{2}\d{2}/i.exec(t) || [])[0] || d.docNum || '', who: d.drafterName || '', turn: String(d.currentUsers || '').trim().split(/[\s,]+/).filter(Boolean), title: t, id: d.id }; }); }
    function ecoOf(G, o, key9) {
            var W = o.D.map(function (d) { return d.drafterName; }).filter(function (n, i, a) { return a.indexOf(n) === i; }), to = W.map(function (n) { return mailOf(G, n); }).filter(Boolean); if (!to.length) return null;
            var line = function (d) { return '- ' + cut(String(d.title).split(/\s\/\s/)[0].trim(), 90) + ' : ' + d.drafterName + ' 님, ' + md(+new Date(d.draftedAt)) + ' 올림, 지금 ' + String(d.currentUsers).trim().split(/[\s,]+/).join(', ') + ' 님 차례'; }, unk = function (d) { return d.unk9 ? ' (어느 제품에 쓰는 자재인지 확인하지 못함)' : ''; }, nm = o.f.replace(/\.json$/, '') + ' (' + o.no.join(', ') + ')', t = +new Date(o.D[0].draftedAt);
            return { kind: 'apv', eco9: o.due, ecoO: o, news: 1, cc: '', nof: 1, key: key9, k: '', x: null, sj: ecoWord(o.D) + ' — ' + o.no.join(', '), txt: '', f: o.f, who: W.join(', '), to: to.join(', '), t: t, ask: [], rows: [], age: Math.max(0, Math.ceil((t00() - t) / DAY)), score: o.due - t00() <= 10 * DAY ? 997 : 995, pre: o.due - t00() <= 3 * DAY ? '생산이 코앞입니다. 메일보다 전화가 빠릅니다' : '', work: ['설계변경 결재 확인', 0, 40],
                why: md(o.due) + ' 생산인데 ' + ecoWord(o.D) + '이 아직 결재 중입니다', diff: o.D.map(function (d) { return line(d).slice(2) + unk(d) + (d.chg9 ? '. 바꾸는 것: ' + d.chg9.t : ''); }).concat(['그룹웨어에서 나에게 보이는 문서만 봤습니다']), subject: nm + ' 생산 전 ' + (o.D.every(isEco9) ? '설계변경 ' : o.D.some(isEco9) ? '설계변경·원자재 승인 ' : '원자재 승인 ') + '결재 확인 요청',
                body: '안녕하십니까 ' + (G.my || '') + ' 입니다.\n' + W.map(hon).join(', ') + ' !\n' + nm + ' 생산이 ' + md(o.due) + (o.due2 > o.due ? '~' + md(o.due2) : '') + ' 예정인데, 아래 ' + (o.D.every(isEco9) ? '설계변경이' : o.D.some(isEco9) ? '설계변경과 원자재 승인이' : '원자재 승인이') + ' 아직 결재 중이어서 여쭙습니다.\n\n' + o.D.map(line).join('\n') + '\n\n생산 전에 결재와 BOM 반영이 끝날 수 있는지, 막힌 부분이 있으면 무엇인지 알려 주시기 바랍니다.\n수고하십시요.' };
    }
    // 한 분을 불러 물으면 그분이 올린 것만 쓴다. 남은 분은 이어서 쓸 수 있다고 한 줄로 알린다
    function ecoOnly(G, c, nm) {
        if (!c.eco9 || !c.ecoO || String(c.who).indexOf(',') < 0) return c; var o = c.ecoO, D = o.D.filter(function (d) { return d.drafterName === nm; }), z = D.length ? ecoOf(G, Object.assign({}, o, { D: D }), c.key + '|' + nm) : null; if (!z) return c;
        var R = o.D.filter(function (d) { return d.drafterName !== nm; }).map(function (d) { return d.drafterName; }).filter(function (n, i, a) { return a.indexOf(n) === i; });
        z.pre = [z.pre, '이어서 쓸 수 있는 것: "' + R[0] + ' 님께 결재 확인 메일 써줘"' + (R.length > 1 ? ' 외 ' + (R.length - 1) + '명' : '')].filter(Boolean).join(' · '); return z;
    }
    function ecoWhen(c) { return '생산 ' + md(c.eco9) + ' 까지 ' + Math.max(0, Math.round((c.eco9 - t00()) / DAY)) + '일, 아직 결재 중' + (c.ecoO ? ' · 지금 차례 ' + ecoNow(c.ecoO).join(', ') : ''); }
    function ecoNow(o) { var h = {}; return [].concat.apply([], o.D.map(function (d) { return String(d.currentUsers || '').trim().split(/[\s,]+/); })).filter(function (n) { return n && !h[n] && (h[n] = 1); }); }
    // 우리 생산이 고객에게 말한 출하일보다 늦으면 영업 담당에게 알리는 초안까지 — 경고만 띄우면 사람이 또 써야 한다. 담당 = 그 품번으로 글을 쓴 영업 부서 사람 가운데 가장 최근
    function shipCards(G, S, M) {
        var B = bookOf(), all = [].concat.apply([], Object.keys(G.T).map(function (k) { return G.T[k].map(function (x) { return { k: k, x: x }; }); })), O = [];
        (S || []).forEach(function (o) {
            if (!o.plan || o.plan.due <= o.due) return; var nos = o.plan.no, key9 = 'ship|' + o.f[0] + '|' + o.due + '|' + o.n; if (hid(((M || {}).seen || {})[key9], Date.now())) return;
            var who = function (x) { var e = mailsOf(G, x)[0], a = e && B.filter(function (b) { return String(b.email).toLowerCase() === e && b.name !== b.dept; })[0]; return a && /영업/.test(a.dept || '') ? a : null; };
            var S9 = all.filter(function (z) { return !z.x.mine && ((z.x.ps || []).indexOf(o.f[0]) >= 0 || nos.some(function (n) { return (z.x.sj + ' ' + z.x.b).indexOf(n) >= 0; })) && who(z.x); }).sort(function (a, b) { return b.x.t - a.x.t; }); if (!S9.length) return;
            // 이 제품 메일을 가장 많이 쓴 영업이 고객을 맡은 분이다. 품번을 마지막으로 적은 분이 다르면 참조로(일정만 모으는 분일 수 있다)
            var N9 = {}; S9.forEach(function (z) { var n = who(z.x).name; N9[n] = (N9[n] || 0) + 1; }); var L = S9.slice().sort(function (a, b) { return N9[who(b.x).name] - N9[who(a.x).name] || b.x.t - a.x.t; })[0], L2 = S9.filter(function (z) { return nos.some(function (n) { return (z.x.sj + ' ' + z.x.b).indexOf(n) >= 0; }); })[0], a = who(L.x), a2 = L2 && who(L2.x).name !== a.name ? who(L2.x) : null, e = String(a.email).toLowerCase(), w1 = String(o.name).split(' ')[0].toLowerCase();
            if (all.some(function (z) { var b = (z.x.sj + ' ' + z.x.b).toLowerCase(); return z.x.mine && z.x.t > o.t && emails(z.x.to + ',' + z.x.cc).some(function (q) { return q === e || (a2 && q === String(a2.email).toLowerCase()); }) && /출하/.test(b) && (b.indexOf(w1) >= 0 || nos.some(function (n) { return b.indexOf(n) >= 0; })); })) return;   // 이미 알렸다
            var nm = o.name + ' (' + nos.join(', ') + ') ' + o.n + '대';
            O.push({ kind: 'nudge', shipc: 1, news: 1, cc: a2 ? String(a2.email).toLowerCase() : '', shipDue: o.due, nof: 1, key: key9, k: L.k, x: L.x, sj: nm + ' 출하일이 생산일보다 빠름', txt: '', f: o.f[0], who: a.name, to: e, t: o.t, ask: [], rows: [], age: 0, score: 996, work: ['출하일 조정', 0, 40],
                why: '고객에게 말한 출하일 ' + md(o.due) + ' 보다 생산(' + md(o.plan.due) + ')이 늦습니다' + (o.plan.nw ? '. 보내기 전에 ' + md(o.plan.nw.t) + ' ' + o.plan.nw.w + ' 님의 새 일정 메일을 열어 날짜가 그대로인지 보세요' : ''), pre: o.plan.nw ? '보내기 전에 ' + md(o.plan.nw.t) + ' ' + o.plan.nw.w + ' 님의 새 일정 메일에서 날짜를 확인하세요' : '', subject: nm + ' 출하일 확인 요청',
                body: '안녕하십니까 ' + (G.my || '') + ' 입니다.\n' + hon(a.name) + ' !\n' + nm + ' 출하일이 생산 일정과 맞지 않아 확인 부탁드립니다.\n\n- 고객 회의록(' + md(o.t) + ' 메일): ' + md(o.due) + ' 출하\n- 우리 생산 일정(' + md(o.plan.t) + ' ' + o.plan.w + ' 님 메일): ' + md(o.plan.due) + ' 생산' + (o.plan.prep ? ', 사전 조립·검토 ' + md(o.plan.prep) : '') + '\n\n' + (o.due < t00() ? '적힌 출하일이 지났습니다. 고객에게 새 출하일을 안내하셨는지 확인 부탁드립니다.' : '고객에게 안내할 출하일을 조정할지 검토 부탁드립니다.') + '\n수고하십시요.' });
        }); return O;
    }
    /* 나눠 만드는 품번은 비고에 "○대 먼저, △대 잔량 m/d주간" 처럼 적힌다 — 뒤 수량의 출하를 앞 생산일과 견줘 "맞습니다" 라고 하면 틀린다(2026-12-30 1월 첫 출근일로 옮겨 보고 찾음) */
    function restSay9(o) {
        var m = /(\d+)\s*(?:대|set|ea)?\s*(?:잔량\s*(?:은|분|분은)?|이어서)\s*(\d{1,2})\s*[\/월]\s*(\d{1,2})\s*일?\s*(주간|주)?/i.exec((o.fit && o.fit.note) || ''); if (!m || +m[1] !== +String(o.n).replace(/\D/g, '')) return '';
        var y = new Date(o.due), d = new Date(y.getFullYear(), m[2] - 1, +m[3]); if (d - y > 200 * DAY) d.setFullYear(d.getFullYear() - 1); var gap = Math.round((o.due - d) / DAY); if (gap >= 7) return '';
        return '. ⚠️ 이 ' + m[1] + '대는 나중에 만드는 잔량이라 우리 생산이 ' + md(+d) + (m[4] ? ' 주간' : '') + '입니다 — ' + (gap < 0 ? '출하일보다 늦습니다' : '출하까지 ' + gap + '일이라 빠듯합니다');
    }
    function shipLine(o) { return o.name + ' (' + o.f.join(', ') + ') ' + o.n + '대 **' + md(o.due) + ' 출하**로 고객 회의록에 적힘 — ' + md(o.t) + ' 메일' + (o.old > 14 ? '(' + o.old + '일 전이라 바뀌었을 수 있습니다)' : '') + (o.plan ? '. ⚠️ 우리 생산 예정은 ' + md(o.plan.due) + '(' + o.plan.no.join(', ') + ', ' + md(o.plan.t) + ' 메일)' + (o.plan.due > o.due ? '이라 출하일보다 늦습니다' : '이라 맞지 않아 보입니다') + (o.q ? ' · 회의록 원문: "' + o.q + '"' : '') : '') + (o.fit ? restSay9(o) || '. 우리 생산 예정은 ' + md(o.fit.due) + (o.fit.note ? '(' + cut(o.fit.note, 40) + ')' : '') + '라 날짜는 맞습니다' : '') + (o.made ? '. 먼저 만드는 수량이라 우리 생산 예정일은 지났습니다. 계획대로 만들었는지는 메일에 없습니다' : '') + (o.late ? '. ⚠️ 같은 회의록의 생산 시작은 ' + md(o.late) + ' 라 출하일보다 늦습니다' : ''); }
    function planLine(o) { return o.no.join(', ') + ' (' + o.f + ') 생산 **' + (o.say || md(o.due) + (o.wk ? ' 주간' : '')) + ' 예상**' + (o.rest ? '(나중에 만드는 잔량 ' + o.rest + '대)' : '') + (o.prep ? '(사전 조립·검토 ' + md(o.prep) + ')' : '') + (o.note ? ' · ' + cut(o.note, 50) : '') + ' — ' + md(o.t) + ' ' + o.w + ' 님 메일. ' + (o.nw && o.nw.miss ? '그 뒤 ' + md(o.nw.t) + ' ' + o.nw.w + ' 님의 새 일정 메일에는 이 제품이 없습니다' : o.nw ? '그 뒤 ' + md(o.nw.t) + ' 에 ' + o.nw.w + ' 님이 새 일정 메일("' + cut(o.nw.sj, 50) + '")을 보냈습니다. 날짜를 읽지 못했으니 열어 보세요' : '바뀌었을 수 있습니다'); }
    // 이레 안에 자리를 비우는 동료가 맡긴 일 가운데 아직 답하지 않은 것 — 오늘 할 일에 없었다(2026-12-29 실측)
    function covJobs(G, now, M) {
        var a = t00(), O = []; try { coverOf(G, { a: a, b: a + 7 * DAY }, now).forEach(function (o) { o.R.forEach(function (r) { if (r.ans || hid(M.seen['w|' + Math.round(r.x.t / 6e4)], now)) return; O.push({ x: r.x, t: r.x.t, sj: r.x.sj, w: o.nm, when: coverWhen(o), days: o.days, due: o.last, att: /첨부/.test(r.x.b) }); }); }); } catch (e) { return []; } return O;
    }
    // '1/10명 답함' 을 AI 가 '10명 답함' 으로 읽었다 → 풀어서 적는다
    function ansSay(n, of) { return of + '명 가운데 ' + (n ? n + '명만 답함' : '아무도 답하지 않음'); }
    /* 🤝 곧 생산할 내 제품인데 우리 팀 동료에게 간 부탁 가운데 답이 없는 것 — 내가 할 일은 아니지만 생산이 걸린다.
       프로젝트 이름으로 맞추면 엉뚱한 것이 스무 건 넘게 섞여, 그 글이나 받은 분이 앞서 쓴 글에 생산할 제품 번호가 적힌 것만(2026-12-29, 60일치 실측 2건) */
    function mateAsks(G, plan, now, M) {
        var N = {}, B = bookOf().filter(function (b) { return b.name !== b.dept; }), O = [], me = B.filter(function (b) { return String(b.email).toLowerCase().split('@')[0] === G.id; })[0]; if (!me || !me.dept) return O;
        (plan || []).forEach(function (p) { if (!p.say && p.due >= t00()) p.no.forEach(function (n) { N[n] = p.due; }); });
        var mail = function (s) { var e = emails(s); return e.length ? e : B.filter(function (b) { return String(s).indexOf(b.name) >= 0; }).map(function (b) { return String(b.email).toLowerCase(); }); }, team = function (e) { return B.filter(function (b) { return String(b.email).toLowerCase() === e && b.dept === me.dept; })[0]; };
        Object.keys(G.T).forEach(function (k) {
            var L = rel(G, k); G.T[k].forEach(function (x) {
                if (x.mine || now - x.t > 14 * DAY || x.t > now) return; var to = mail(x.to), se = mail(x.se)[0] || ''; if (!to.length || to.length > P.directTo || to.some(function (e) { return e.split('@')[0] === G.id; })) return;
                var W = to.filter(function (e) { return e !== se && team(e); }); if (!W.length || !askS(x.b).filter(function (s) { return !/있으시면|있으면|언제든/.test(s); }).length) return;
                var by = function (y) { return W.indexOf(mail(y.se)[0]) >= 0; }; if (L.some(function (y) { return y.t > x.t && (by(y) || y.mine); })) return;
                var no = [x].concat(L.filter(function (y) { return y.t < x.t && by(y); }).slice(-3)).map(function (y) { return y.sj + ' ' + y.b; }).join(' ').match(/\d{6}/g) || []; no = no.filter(function (n, i) { return N[n] && no.indexOf(n) === i; }); if (!no.length) return;
                var id = 'y|' + Math.round(x.t / 6e4); if (((M || {}).seen || {})[id] || O.some(function (o) { return o.id === id; })) return;
                O.push({ id: id, t: x.t, w: bookName(se) || nmOf(x.w), who: W.map(bookName).filter(Boolean).join(', '), x: x, seE: se, to: W.join(', '), no: no, due: Math.min.apply(null, no.map(function (n) { return N[n]; })), sj: x.sj, ask: cut(String(x.b).replace(/^\s*안녕\S*\s*/, ''), 130), away: awayText({ to: W.join(',') }, G, now) });
            });
        }); return O.sort(function (a, b) { return a.due - b.due || b.t - a.t; });
    }
    function mateLine(o) { return md(o.t) + ' ' + o.w + ' 님 → ' + o.who + ' 님 (' + o.no.join(', ') + ', ' + md(o.due) + ' 생산): "' + hs9(o.ask) + '"' + (o.away ? ' · ✈️ ' + o.away : ''); }
    /* 📎 자리를 비우는 동료가 첨부 엑셀에 적은 부탁(2026-12-30) — "첨부에 있습니다" 로 끝나, 물으면 "맡은 역할이 없다" 고까지 답했다. '업무명·요청 사항' 표를 줄마다 읽어 날짜 순으로.
       [{ d 날짜(없으면 0), s 요청, n 업무명 }] */
    function helpItems(A, t) {
        var h = -1, cn = -1, ca = -1, cp = -1, O = [], nz = function (x) { return String(x == null ? '' : x).replace(/\s+/g, ''); }; (A || []).slice(0, 15).some(function (r, i) { (r || []).forEach(function (x, j) { var z = nz(x); if (cn < 0 && /^(업무명|업무|항목|건명)$/.test(z)) cn = j; if (ca < 0 && /요청(사항|내용)|부탁|인계(사항|내용)/.test(z)) ca = j; if (cp < 0 && /진행(사항|내용)|현황/.test(z)) cp = j; }); if (cn >= 0 && ca >= 0) { h = i; return true; } cn = ca = cp = -1; return false; }); if (h < 0) return O;
        var y0 = new Date(t).getFullYear(), day = function (s) {
            var re = /(\d{1,2})\s*(?:[.\/]|월)\s*(\d{1,2})(?=\s*(?:일|or\b|~|,|\s|$))|(\d{1,2})\s*월\s*(초|중순|말)/g, m, D = []; while ((m = re.exec(s))) { var mo = +(m[1] || m[3]), da = m[1] ? +m[2] : { 초: 1, 중순: 15, 말: 25 }[m[4]]; if (mo < 1 || mo > 12 || da < 1 || da > 31) continue; var d = new Date(y0, mo - 1, da); if (d - t < -200 * DAY) d.setFullYear(y0 + 1); D.push({ d: +d, l: m[4] ? mo + '월 ' + m[4] : md(+d) }); }
            var by9 = function (a, b) { return a.d - b.d; }, m0 = +new Date(new Date(t).setHours(0, 0, 0, 0)), F = D.filter(function (z) { return z.d >= t00(); }).sort(by9); if (!F.length) F = D.filter(function (z) { return z.d > m0; }).sort(by9);   /* 맡길 때는 앞날이었던 일 — 날이 지났다고 사라지면 됐는지 확인할 수 없다 */ return F.length ? { d: F[0].d, l: F.slice(0, 2).map(function (z) { return z.l; }).filter(function (z, i, a) { return a.indexOf(z) === i; }).join(' 또는 ') } : { d: 0, l: '' };   // 메일을 쓴 날보다 앞선 날짜만 있으면 경과를 적은 글이다
        };
        A.slice(h + 1).forEach(function (r) {
            var n = String((r || [])[cn] || '').replace(/\s+/g, ' ').trim(), a = String((r || [])[ca] || ''), k = String(cp >= 0 && r[cp] || ''), g = ''; if (!n || !(a + k).trim()) return;
            var cut9 = function (txt, only) { g = ''; txt.split(/\r?\n/).forEach(function (l) { l = l.replace(/\s+/g, ' ').trim(); if (!l) return; if (/^\*/.test(l) && !only) { g = l.replace(/^\*\s*/, ''); return; } l = l.replace(/^(\*|-|\d{1,2}\s*[.)](?!\d))\s*/, ''); if (l.length < 6 || (only && !/필요|부탁|요청\s*드/.test(l))) return; var y = day(l), s9 = (g && l.indexOf(g) < 0 ? g + ' — ' : '') + l, z9 = O.filter(function (z) { return z.s === s9; })[0]; if (z9) { if (z9.n.indexOf(n) < 0) z9.n.push(n); return; } O.push({ d: y.d, l: y.l, s: s9, n: [n], now: only ? 1 : 0 }); }); };
            cut9(a, 0); cut9(k, 1);
        }); return O.map(function (o, i) { o.i = i; return o; }).sort(function (a, b) { return (a.d || 9e15) - (b.d || 9e15) || a.now - b.now || a.i - b.i; });
    }
    var HELP9 = {};
    /** 메일 x 의 첨부 표를 읽어 x.help 에 — 못 읽으면 그대로 둔다(예전처럼 첨부를 열어 보라고) */
    var HLPQ9 = {};
    async function helpRead(x) {
        if (!x || x.help || !x.m || !/첨부/.test(x.b || '') || !window._mbFullBody || !window._dsMailAttachUrl || !window.XLSX) return x; var k = key(x.sj) + '|' + Math.round(x.t / 6e4); if (HELP9[k]) { x.help = HELP9[k]; return x; }
        if (HLPQ9[k]) { await HLPQ9[k]; if (HELP9[k]) x.help = HELP9[k]; return x; } HLPQ9[k] = helpGet(x, k); try { return await HLPQ9[k]; } finally { delete HLPQ9[k]; }
    }
    async function helpGet(x, k) {
        try {
            var f = await window._mbFullBody(x.m), A = ((f && f.nas && f.nas.attachments) || []).filter(function (a) { return !a.inline && /\.xls[xm]?$/i.test(a.name || '') && !(a.size > 3e6); }).slice(0, 3), O = [];
            for (var i = 0; i < A.length; i++) { var r = await fetch(window._dsMailAttachUrl(x.m.fileName, A[i].idx, x.m)); if (!r.ok) continue; var w = window.XLSX.read(await r.arrayBuffer(), { type: 'array' }); w.SheetNames.slice(0, 3).forEach(function (n) { O = O.concat(helpItems(window.XLSX.utils.sheet_to_json(w.Sheets[n], { header: 1, raw: false }), x.t)); }); }
            if (O.length) x.help = HELP9[k] = O;
        } catch (e) { /* 첨부를 못 읽음 */ } return x;
    }
    function helpFill(L) { return Promise.race([Promise.all((L || []).map(helpRead)), new Promise(function (z) { setTimeout(z, 6000, null); })]); }
    /** 맡긴 줄과 '○○ 님께 연락' 이라고 적은 다른 메일이 같은 부품 이름을 말하면 그 줄에 잇는다 — 둘이 겹치거나 서로 미루지 않게. 이은 메일은 s.tied */
    function helpTie(H, S, t) {   // t = 맡긴 글을 쓴 때. 그 글이 더 나중이면 일은 나에게 있을 수 있다(2026-12-31, 첫째 지적) — 두 글의 날짜를 함께 적고 미루지 않는다
        var tk = function (t) { return (String(t).toUpperCase().match(/[A-Z0-9]+(?:-[A-Z0-9]+)+|[A-Z]+\d[A-Z0-9]{3,}|\d{6,}/g) || []).map(function (z) { return z.replace(/_.*$/, ''); }).filter(function (z) { return z.length >= 6 && /\d/.test(z); }); };
        (H || []).forEach(function (h) { h.to9 = ''; var A = tk(h.s); if (!A.length) return; (S || []).forEach(function (s) { if (h.to9 || !tk(own(s.x.b)).some(function (z) { return A.indexOf(z) >= 0; })) return; s.tied = 1; h.toL = !t || s.x.t > t ? 1 : 0; h.to9 = md(s.x.t) + ' 메일에는 ' + s.who + ' 님께 ' + s.w + '하라고 적혀 있음' + (h.toL || !t ? '' : ', 그 뒤 ' + md(t) + ' 첨부에는 나에게 부탁. 누가 받을지 확인하세요'); }); }); return H;
    }
    // 한 줄로 — 날짜가 있는 것은 모두, 없으면 앞의 셋. "1.8일 출고 예정" 처럼 무엇인지 안 적힌 글에는 업무명을 앞에
    function helpBare(s) { return !String(s).replace(/\d+\s*[.\/월]\s*\d+\s*일?|\bor\b|또는|출고|출하|입고|수령|예정|확인|부탁|요청|드립니다|드리며|바랍니다|입니다|됩니다|까지|여부|제품|샘플|일정|진행|중|만|은|는|을|를|이|가|로/gi, '').replace(/[^A-Za-z0-9가-힣]/g, ''); }
    function helpShort(H) { var A = (H || []).filter(function (h) { return !h.now; }), B = A.filter(function (h) { return h.d; }); return (B.length ? B : A.slice(0, 3)).map(function (h) { var s = h.s.replace(/[.\s]+$/, ''); return (h.d ? h.l + ' ' : '') + (helpBare(s) ? cut(h.n[0], 40) + ' — ' : '') + hs9(cut(s, 70)); }).join(' · '); }
    function helpList(H, ind, n) { return H.slice(0, n).map(function (o) { return '\n' + ind + '- ' + (o.d ? '**' + o.l + '** ' : '') + hs9(cut(o.s, 170)) + ' _(' + o.n.map(function (z) { return cut(z, 45); }).join(', ') + (o.now ? ' · 진행 사항에 적힌 것' : '') + ')_' + (o.to9 ? '\n' + ind + '   - ' + o.to9 : '') + (o.mk9 ? '\n' + ind + '   - ' + o.mk9 : ''); }).join('') + (H.length > n ? '\n' + ind + '- 그 밖에 ' + (H.length - n) + '가지' : ''); }
    /** "○○ 출장 중에 내가 맡은 일 뭐야" → 그분 이름. 이름 없이 묻는 말은 예전 길(P.cover)이 받는다 */
    function helpQ(q) {
        q = String(q || ''); var sub9 = /^\s*(?:그럼\s*|혹시\s*)?\S{2,5}(?:\s*(?:책임매니저|책임|선임|수석|매니저|팀장|차장|부장))?\s*님?\s*(?:대신|없을\s*때|없는\s*동안|자리\s*비\S*\s*동안|업무\s*대신)\s*(?:에\s*)?(?:내가\s*|제가\s*)?(?:뭐\s*|뭘\s*)?(?:할|해야|챙길|챙겨야|봐야|처리할|맡을)\s*\S*\s*(?:거|것|일|게|건|업무|해|하지|돼|뭐)?\S{0,2}\s*(?:뭐\S{0,3}|있어|있나|알려\s*줘|정리해\s*줘)?\s*[?？.]*\s*$/.test(q); if (sub9 && /대신\s*(할|챙길|봐줄|맡을)?\s*(사람|분)/.test(q)) return ''; if (q.length > 60 || /[:：]|메일|써\s*줘|보내/.test(q) || !sub9 && ( !/(내가|나한테|나에게|제가|저한테|내)\s*.{0,12}(맡은|맡긴|맡기신|맡아|맡을|인수|인계|대신|챙길|챙겨야|해야|부탁한|부탁받은|넘겨받은)|(맡긴|맡기고\s*간|부탁하고\s*간|인계한|넘긴)\s*(일|업무|거|것|건)/.test(q) || !/출장|휴가|연차|부재|자리|없는|맡긴|맡기|인계|인수|넘긴/.test(q))) return '';
        var H = bookOf().filter(function (b) { return b.name !== b.dept && b.name.length > 1 && q.indexOf(b.name) >= 0; }).map(function (b) { return b.name; }).filter(function (n, i, a) { return a.indexOf(n) === i; }); return H.length === 1 ? H[0] : '';
    }
    function helpSay(nm, o, G) {
        var t = '🧳 **' + nm + ' 님이 나에게 맡긴 일**' + (o.L.length ? ' · ' + coverWhen(o) : ''), S9; o.S.forEach(function (s) { s.tied = 0; }); o.R.forEach(function (r) { if (r.x.help) { helpTie(r.x.help, o.S, r.x.t); var dn9 = hndDone({ x: r.x, H: r.x.help }); r.x.help.forEach(function (h) { h.mk9 = dn9[h.i] ? '✅ ' + md(dn9[h.i].at) + ' 확인하셨다고 하심' : h.d && h.d < t00() && !/초|중순|말/.test(h.l) ? (hndEnd(h) >= t00() ? md(h.d) + ' 은 지났고 ' + md(hndEnd(h)) + ' 이 남았습니다' : '적힌 날이 지났습니다. 되었는지 확인하세요') : ''; }); } }); S9 = o.S.filter(function (s) { return !s.tied; }); o.R.forEach(function (r) {
            var co = emails(r.x.to).filter(function (e) { return e.split('@')[0] !== G.id; }).map(bookName).filter(Boolean); t += '\n\n' + md(r.x.t) + ' "' + cut(r.x.sj, 80) + '" · ' + (r.ans ? '답하셨습니다' : '내가 답한 글을 못 찾았습니다') + (r.x.help ? helpList(r.x.help, '', 12) : /첨부/.test(r.x.b) ? '\n- 맡을 내용은 첨부에 있는데 앱이 읽지 못했습니다. 메일에서 열어 보세요' : '\n- "' + hs9(cut(own(r.x.b).replace(/\s+/g, ' '), 200)) + '"') + (co.length ? '\n\n함께 받은 분: ' + co.slice(0, 5).join(', ') + ' — 누가 무엇을 맡을지는 메일에 적혀 있지 않으면 정하셔야 합니다' : '');
        }); if (S9.length) t += '\n\n**이분께 연락하라고 적은 메일도 있습니다**' + S9.slice(0, 3).map(function (s) { return '\n- ' + md(s.x.t) + ' "' + cut(s.x.sj, 60) + '" — ' + s.who + ' 님께 ' + s.w; }).join(''); return t + '\n\n첨부 표에 적힌 그대로 옮겼고 날짜가 빠른 것부터입니다. 그 뒤에 이미 끝났는지는 확인하지 않았습니다.' + (o.R.some(function (r) { return r.x.help; }) ? '\n이어서 "급한 거 하나만", "그거 누구한테 물어봐", "물어보는 메일 써줘", "확인했어".' : '');
    }
    async function helpAns(q0) {
        var nm = helpQ(q0); if (!nm) return false; var HN = null, b = push('ai', '🧳 ' + nm + ' 님이 맡긴 일을 찾는 중…', { pending: true }), t = ''; try { var G = await gather(function () { }), o = coverOf(G, { a: t00() - 14 * DAY, b: t00() + 45 * DAY }, Date.now()).filter(function (z) { return z.nm === nm && z.R.length; })[0]; if (o) { await helpFill(o.R.map(function (r) { return r.x; })); t = helpSay(nm, o, G); var r9 = o.R.filter(function (z) { return z.x.help; })[0]; if (r9) HN = { nm: nm, e: o.e, o: o, x: r9.x, H: r9.x.help, G: G, cur: null }; } } catch (e) { t = ''; }
        var i = window._ganttQaHistory.indexOf(b); if (i >= 0) window._ganttQaHistory.splice(i, 1); if (!t) return false; push('user', q0); say(t); if (HN) { HN.at = Date.now(); HN.msg = SAID; HND9 = HN; } return true;
    }
    function covLine(o) { var LF = o.x && o.x.help ? (function (D) { return o.x.help.filter(function (h) { return !D[h.i]; }); })(hndDone({ x: o.x, H: o.x.help })) : null; return md(o.t) + ' ' + o.w + ' 님(' + o.when + '): "' + cut(o.sj, 80) + '" — 내가 답한 글을 못 찾았습니다' + (LF ? LF.length ? '. 첨부에 적힌 일 ' + LF.filter(function (h) { return !h.now; }).length + '가지: ' + helpShort(LF) : '. 첨부에 적힌 일은 모두 확인하셨다고 적혀 있습니다' : o.att ? '. 맡을 내용은 첨부에 있습니다' : '') + (o.days === 0 ? '. (앱 안내: 떠나시기 전에 출근하시는 날이 없으니 전화가 낫습니다)' : o.days < 0 ? '. (앱 안내: 지금 자리에 안 계시니 전화가 낫습니다)' : ''); }
    function coverWhen(o) { return o.L.map(function (l) { return md(l.a) + '~' + md(l.b) + ' ' + l.w; }).join(', '); }
    function coverSay(C, W, G) {
        var rng = W.n + '(' + md(W.a) + (W.b > W.a ? '~' + md(W.b) : '') + ')', Q = C.filter(function (o) { return o.R.length; }), Z = C.filter(function (o) { return !o.R.length; }), wt = function (o) { return o.N.map(function (c) { return '\n   - 떠나기 전에 받을 답: ' + md(c.t) + ' "' + cut(c.poke || c.sj, 80) + '"'; }).join(''); }, sb = function (o) { return o.S.slice(0, 2).map(function (s) { return '\n   - ' + md(s.x.t) + ' 메일에 ' + s.who + ' 님께 ' + s.w + '하라고 적었습니다 — ' + cut(s.x.sj, 50); }).join(''); };
        if (!C.length) return '🧳 ' + rng + ' 에 자리를 비운다고 메일에 적은 분을 찾지 못했습니다. 메일에 적힌 것만 봅니다.';
        return '🧳 **' + rng + ' 에 자리를 비우는 분 가운데 나에게 일을 부탁한 분은 ' + Q.length + '명입니다**' + (Q.length ? '\n\n' + Q.map(function (o, i) {
            return (i + 1) + '. **' + o.nm + '** ' + coverWhen(o) + o.R.map(function (r) { var co = emails(r.x.to).filter(function (e) { return e.split('@')[0] !== G.id; }).map(bookName).filter(Boolean); return '\n   - ' + md(r.x.t) + ' "' + cut(r.x.sj, 80) + '" · ' + (r.ans ? '답하셨습니다' : '내가 답한 글을 못 찾았습니다') + (co.length ? '\n   - 함께 받은 분: ' + co.slice(0, 5).join(', ') : '') + (r.x.help ? helpList(r.x.help, '   ', 8) : /첨부/.test(r.x.b) ? '\n   - 맡을 내용은 첨부에 있습니다. 앱이 읽지 못했으니 메일에서 열어 보세요' : ''); }).join('') + (lateGo(o) ? '\n   - ⚠️ 내일부터 떠나시는 날까지 출근하시는 날이 없습니다' + (o.R.length && emails(o.R[0].x.to).length > 1 ? '. 메일을 못 보실 수 있으니 전화나 함께 받은 분께도 여쭤 보세요' : '. 메일을 못 보실 수 있습니다') : '') + wt(o) + sb(o);
        }).join('\n') : '') + (Z.length ? '\n\n**자리는 비우지만 나에게 부탁한 글은 없는 분**\n' + Z.map(function (o) { return '- ' + o.nm + ' ' + coverWhen(o) + wt(o) + sb(o); }).join('\n') : '') + '\n\n메일에 날짜를 적은 분만 셉니다. 말로 부탁받은 것과 그룹웨어 연차는 모릅니다.' + (C.some(function (o) { return o.R.length || o.N.length; }) ? '\n이어서 "그 분들한테 받아 둘 거 물어보는 메일 써줘" 라고 하시면 씁니다.' : '');
    }
    // 떠나기 전에 나오는 날이 하루도 없으면 메일을 못 볼 수 있다
    function lateGo(o) { return o.days === 0; }
    // 글은 코드가 쓴다 — 첨부를 못 읽으므로 무엇을 맡는지는 묻는다
    function coverCards(G, C) {
        return C.filter(function (o) { return o.R.length || o.N.length; }).map(function (o) {
            var r = o.R[o.R.length - 1], c0 = o.N[0], x = r ? r.x : c0.x, w = coverWhen(o), n = 0, li = function (s) { return ++n + '. ' + s; }, B = [];
            if (r) { var co = emails(x.to).filter(function (e) { return e.split('@')[0] !== G.id; }).map(bookName).filter(Boolean); B.push(li((/첨부/.test(x.b) ? '첨부 내용 중 ' : '부탁하신 일 중 ') + '제가 맡을 것' + (co.length ? ' (' + co.slice(0, 4).join(', ') + ' 님과 함께 받았습니다)' : ''))); B.push(li('자리를 비우시는 동안 날짜가 정해진 것(입고, 시험, 회신)과 상대 담당자')); B.push(li('급할 때 연락드릴 방법')); }
            o.N.forEach(function (c) { B.push(li(md(c.t) + ' 에 여쭌 것의 답: ' + cut(c.poke || c.sj, 120))); });
            var sj = x.sj.replace(/^((re|fw|fwd|회신|전달)\s*[:：]\s*)+/i, '');
            return { kind: r ? 'reply' : 'nudge', cover: w + ' 전' + (lateGo(o) ? ' — 그 전에 출근하시는 날 없음' : ''), nof: 1, key: 'v|' + o.e.split('@')[0] + '|' + L0(o), k: key(x.sj), x: x, sj: x.sj, txt: x.b, f: x.ps[0] || x.guess || '', who: o.nm, to: o.e, t: x.t, ask: [], rows: [], age: 0, score: r ? 99 : 50, work: ['업무 인수 확인', 0, 22], why: o.nm + ' 님 ' + w + ' 전에 받아 둘 것', subject: 'RE: ' + cut(sj, 120), body: '안녕하십니까 ' + (G.my || '') + ' 입니다.\n' + o.nm + ' 님 !\n' + (r ? md(x.t) + ' 에 보내주신 업무 지원 요청 메일 받았습니다.\n' : '') + '자리를 비우시기 전에(' + w + ') 아래를 알려 주시기 바랍니다.\n\n' + B.join('\n') + '\n\n수고하십시요.' };
        });
    }
    function L0(o) { return Math.round(o.L[0].a / DAY); }
    // 한 분을 부르며 물은 것 — "○○ 책임 출장 동안 내가 챙길 거", "○○ 님 휴가 가기 전에 받아 둘 거". 주소록에 있는 이름일 때만(2026-12-29 실측: 그분이 아니라 다른 분 이야기를 첫 줄에 냈다)
    function awayName(q) {
        q = String(q || ''); if (q.length > 60 || !/출장|휴가|연차|부재|자리\S{0,2}\s*비/.test(q) || !/동안|전에|사이|때/.test(q) || !/챙길|챙겨|챙겨야|받아|받을|물어\s*볼|확인할|대신/.test(q) || /누가|누구|신청|올려|써\s*줘|써줘|메일|[:：]|#G/.test(q)) return '';
        var at = q.search(/출장|휴가|연차|부재|자리\S{0,2}\s*비/), H = bookOf().filter(function (b) { return b.name !== b.dept && b.name.length > 1; }).filter(function (b) { var k = q.indexOf(b.name); return k >= 0 && k < at && (k === 0 || /\s/.test(q[k - 1])) && /^\s*(책임|선임|매니저|수석|팀장|차장|부장|님|씨|이\s|가\s|은\s|는\s|의\s|$|\s)/.test(q.slice(k + b.name.length)); }); return H.length && H.every(function (b) { return b.name === H[0].name; }) ? H[0].name : '';
    }
    /** 그분이 자리를 비우기 전에 받을 것 · 내가 답할 것 · 그분이 맡은 내 제품의 일정과 열린 일. 메일·담당자 칸·생산 일정표에서 코드가 고른다(AI 0회) */
    async function awayFor(nm, G) { return await forOne(nm, G, awaySay, awayCards); }
    async function forOne(nm, G, sayF, cardF) {
        G = G || await gather(function () { }); var R = await candidates(G, function () { }), me = mailOf(G, nm), now = Date.now(), co = coverOf(G, { a: t00(), b: t00() + 30 * DAY }, now).filter(function (o) { return o.nm === nm; })[0], A = co ? co.L : [];
        var o9 = { nm: nm, L: A, C: R.C.filter(function (c) { return !hid(mem().seen[c.key], now); }), mate: R.drop.mate || [], plan: R.drop.plan || [], files: G.S.filter(function (s) { return Object.keys(s.meta || {}).some(function (k) { return /담당자$/.test(k) && k !== '프로젝트담당자' && String(s.meta[k]).split(/\s*,\s*/).indexOf(nm) >= 0; }); }).map(function (s) { return s.file; }), R: co ? co.R : [], S: co ? co.S : [], me: me, G: G }, t9; await helpFill(o9.R.map(function (r) { return r.x; })); t9 = sayF(o9); AWL9 = { at: Date.now(), head: t9.slice(0, 90), G: G, W: cardF(o9), C: R.C }; return t9;
    }
    // 🤝 "○○ 님이랑 걸린 일" · "○○ 님께 한 번에 여쭤볼 것" — AI 에 맡기니 남들이 그분께 부탁한 것을 내 것으로 적고, 내가 여쭐 것은 빠뜨렸다(2026-12-30 실측). 할 일 목록에서 그분 것만 코드가 고른다
    function withName(q) {
        q = String(q || ''); if (talkQ(q)) return ''; if (q.length > 45 || /출장|휴가|연차|부재|메일|써\s*줘|작성|초안|보내|문자|[:：]|#G|\d{3,}|[A-Za-z]{3,}|에서|관련/.test(q)) return '';
        var m = /(이?랑|하고|와|과)\s*(지금\s*|나\S{0,2}\s*|내가\s*)?(걸린|걸려|얽힌|남은|풀어야|풀\s|정리할|얘기할|이야기할|논의할|상의할|상의해)/.exec(q) || /(한테|에게|께)\s*(내가\s*|지금\s*|오늘\s*|한\s*번에\s*|한꺼번에\s*|모아서\s*)*(여쭤|여쭐|물어|확인할|얘기할|말할|말씀드릴)\S{0,3}\s*(볼\s*|봐야\s*할\s*|할\s*)?(거|것|게|건|일)/.exec(q); if (!m) return '';
        var H = bookOf().filter(function (b) { return b.name !== b.dept && b.name.length > 1; }).filter(function (b) { var k = q.indexOf(b.name); return k >= 0 && k < m.index + 1 && (k === 0 || /\s/.test(q[k - 1])) && /^\s*(책임매니저|책임|선임|매니저|수석|팀장|차장|부장|이사)?\s*(님|씨)?\s*$/.test(q.slice(k + b.name.length, m.index)); }); return H.length && H.every(function (b) { return b.name === H[0].name; }) ? H[0].name : '';
    }
    /** 답이 늦은 것이 아니라 아직 한 번도 안 여쭌 것 */
    function notYet(c) { return !!(c.shipc || c.apw || c.vw9 || c.voc9 || c.eco9 || c.matec || c.arr9 || c.plq); }
    function withWhy(c) { return cut(String(c.why || c.sj).split(/(?<=다)\.\s/)[0].replace(/\.$/, ''), 110); }
    function withParts(o) {
        var W = function (c) { return String(c.who || '').split(/\s*,\s*/); }, C = o.C.filter(function (c) { return W(c).indexOf(o.nm) >= 0; }), one = function (c) { return W(c).length === 1; };
        return { ask: C.filter(function (c) { return notYet(c) || (c.kind === 'apv' && one(c)); }), wait: C.filter(function (c) { return !notYet(c) && c.kind === 'nudge'; }), data: C.filter(function (c) { return c.kind === 'due' && c.deleg; }), give: C.filter(function (c) { return !notYet(c) && c.kind !== 'nudge' && c.kind !== 'apv' && !c.deleg && one(c); }), mate: o.mate.filter(function (m) { return W(m).indexOf(o.nm) >= 0; }) };
    }
    function withCards(o) { var q = withParts(o); return q.ask.concat(q.wait, q.data.map(function () { return {}; }), q.give, q.mate.map(function (m) { return mateCard(o.G, m, o.L.length ? o.L[0].a : 0); })); }
    function withSay(o) {
        var q = withParts(o), n = 0, R = o.R || [], sj = function (c) { return cut(String(c.sj).replace(/^((re|fw|fwd|회신|전달)\s*[:：]\s*)+/i, ''), 80); }, sec = function (h, A, f) { return A.length ? '\n\n**' + h + '**\n' + A.map(function (c) { return ++n + '. ' + f(c); }).join('\n') : ''; }, all = q.ask.length + q.wait.length + q.data.length + q.give.length;
        var b = sec('여쭐 것', q.ask, function (c) { return withWhy(c) + (c.kind === 'apv' && !c.eco9 ? ' · 지금 이분 결재 차례' : ''); }) + sec('답을 기다리는 것', q.wait, function (c) { return c.prom ? '"' + cut(c.prom.s, 90) + '" · ' + when(c) : md(c.t) + ' 에 부탁: ' + sj(c) + ' · ' + when(c); }) + sec('부탁한 자료', q.data, function (c) { return sj(c) + (c.due ? ' · 기한 ' + md(c.due) : ''); }) + sec('내가 답할 것', q.give, function (c) { return md(c.t) + ' "' + sj(c) + '"' + (c.soon ? ' · ' + md(c.soon) + ' 조립 전에' : ''); }) + sec('다른 분이 부탁한 것(내 제품)', q.mate, function (m) { return md(m.t) + ' ' + m.w + ' 님: "' + cut(m.ask, 110) + '" · ' + m.no.join(', ') + ', ' + md(m.due) + ' 생산'; });
        return '🤝 **' + o.nm + ' 님과 걸린 일은 ' + (all + q.mate.length + R.length ? (all + q.mate.length + R.length) + '건입니다**' : '찾지 못했습니다**') + (o.L.length ? '\n✈️ ' + o.L.map(function (l) { return md(l.a) + '~' + md(l.b) + ' ' + l.w; }).join(', ') : '') + b
            + (R.length ? '\n\n**나에게 맡긴 일**\n' + R.map(function (r) { return '- ' + md(r.x.t) + ' "' + cut(r.x.sj, 80) + '"' + (r.ans ? ' — 답하셨습니다' : ''); }).join('\n') : '')
            + '\n\n메일과 결재 문서함에서 골랐고, 말로 나눈 것은 모릅니다.' + (function (k) { return k ? ' "' + k + '번 메일 써줘" 라고 하시면 초안을 만듭니다.' : ''; })(withCards(o).findIndex(function (c) { return !!c.kind; }) + 1);
    }
    async function withOne(q) {
        push('user', q); var nm = withName(q), b = push('ai', '🤝 ' + nm + ' 님과 걸린 일을 찾는 중…', { pending: true }), t = ''; try { t = await forOne(nm, null, withSay, withCards); } catch (e) { t = '⚠️ 메일을 읽지 못했습니다 — ' + String(e && e.message || e).slice(0, 120); }
        var H = window._ganttQaHistory, i = H.indexOf(b); if (i >= 0) H.splice(i, 1); say(t); return true;
    }
    // 동료에게 간 부탁을 대신 여쭙는 글 — 부탁한 분을 참조에 넣는다. 부탁한 말은 원문 그대로 옮긴다
    function mateCard(G, m, a) {
        var li = String(m.who).split(/\s*,\s*/), nos = m.no.join(', ');
        return { kind: 'nudge', matec: m.due, news: 1, nof: 1, cc: m.seE || '', key: 'm|' + m.id, k: key(m.sj), x: m.x, from9: m.w, sj: m.w + ' 님이 부탁한 것 — ' + cut(String(m.sj).replace(/^((re|fw|fwd|회신|전달)\s*[:：]\s*)+/i, ''), 60), txt: '', f: '', who: m.who, to: m.to || '', t: m.t, ask: [], rows: [], age: 0, score: 990, work: ['동료 답 확인', 0, 20], why: m.w + ' 님이 부탁한 것', subject: nos + ' ' + m.w + ' 님 부탁 건 확인',
            body: '안녕하십니까 ' + (G.my || '') + ' 입니다.\n' + li.map(hon).join(', ') + ' !\n' + md(m.t) + ' 에 ' + hon(m.w) + '이 부탁하신 건으로 여쭙습니다.\n"' + cut(hideCard(m.ask), 160) + '"\n\n' + nos + ' 생산이 ' + md(m.due) + ' 예정이라, ' + (a > Date.now() ? md(a) + ' 자리를 비우시기 전에 ' : '') + hon(m.w) + '께 답을 주시기 바랍니다.\n수고하십시요.' };
    }
    // 답에 적힌 줄 차례 그대로의 카드 — 여러 명에게 부탁한 자료는 한 분만 고를 수 없어 비워 둔다
    function awayCards(o) {
        var nm = o.nm, a = o.L.length ? o.L[0].a : 0, has = function (c) { return String(c.who || '').split(/\s*,\s*/).indexOf(nm) >= 0; }, one = function (c) { return String(c.who || '').split(/\s*,\s*/).length === 1; };
        return o.mate.filter(has).map(function (m) { return mateCard(o.G, m, a); }).concat(o.C.filter(function (c) { return has(c) && c.kind === 'nudge'; }), o.C.filter(function (c) { return has(c) && c.kind === 'due' && c.deleg; }).map(function () { return {}; }), o.C.filter(function (c) { return has(c) && one(c) && (c.kind === 'reply' || c.kind === 'apv'); }));
    }
    function awaySay(o) {
        var nm = o.nm, L = o.L, a = L.length ? L[0].a : 0, b = L.length ? L[L.length - 1].b : 0, has = function (c) { return String(c.who || '').split(/\s*,\s*/).indexOf(nm) >= 0; }, one = function (c) { return String(c.who || '').split(/\s*,\s*/).length === 1; }, li = function (t) { return '- ' + t; };
        var get = o.mate.filter(has).map(function (m) { return li(md(m.t) + ' ' + m.w + ' 님이 부탁: "' + cut(m.ask, 110) + '" (' + m.no.join(', ') + ', ' + md(m.due) + ' 생산)'); }).concat(o.C.filter(function (c) { return has(c) && c.kind === 'nudge'; }).map(function (c) { return li(notYet(c) ? '아직 안 여쭌 것: ' + withWhy(c) : '내가 ' + md(c.t) + ' 에 여쭌 것: ' + cut(c.why || c.sj, 90)); }), o.C.filter(function (c) { return has(c) && c.kind === 'due' && c.deleg; }).map(function (c) { return li('내가 부탁한 자료: ' + cut(c.sj, 70) + (c.due ? ' (기한 ' + md(c.due) + (a && c.due >= a && c.due <= b ? ', 비우시는 동안' : '') + ')' : '')); }));
        var give = o.C.filter(function (c) { return has(c) && one(c) && (c.kind === 'reply' || c.kind === 'apv'); }).map(function (c) { return li(md(c.t) + ' "' + cut(String(c.sj).replace(/^((re|fw|fwd)\s*[:：]\s*)+/i, ''), 80) + '"'); });
        var F = o.files, pl = o.plan.filter(function (p) { return F.indexOf(p.f) >= 0; }), mf = pl.map(function (p) { return p.f; }), op = o.C.filter(function (c) { return mf.indexOf(c.f) >= 0 && !has(c); }).slice(0, 4), gap = function (p) { if (!b || p.say) return ''; var d = Math.round((p.due - b) / DAY); return p.due < a ? '' : d <= 0 ? ' — 비우시는 동안' : d <= 10 ? ' — 돌아오시고 ' + d + '일 뒤' : ''; };
        // 맡긴 글이 물은 것 그 자체다 → 맨 앞. 내용이 첨부에 있으면 모른다고 적고, 같이 받은 분을 적는다
        (o.R || []).forEach(function (r) { if (r.x.help) helpTie(r.x.help, o.S, r.x.t); });
        var kept9 = (o.R || []).map(function (r) { var id = (o.G || {}).id, W = addrs((r.x.to || '') + ',' + (r.x.cc || '')).filter(function (z) { var e = emails(z)[0]; return e && e.split('@')[0] !== id && e !== o.me; }).map(function (z) { return bookName(emails(z)[0]) || nmOf(z).split('/')[0]; }).filter(function (n, i, A) { return n && A.indexOf(n) === i; }); return li(md(r.x.t) + ' "' + cut(r.x.sj, 80) + '"' + (r.ans ? ' — 답하셨습니다' : '') + (r.x.help ? helpList(r.x.help, '   ', 8) : /첨부/.test(r.x.b || '') ? '\n   - 맡을 내용은 첨부에 있어 앱은 모릅니다. 메일을 열어 보세요' : '') + (W.length ? '\n   - 같이 받은 분: ' + W.slice(0, 5).map(function (n) { return n + ' 님'; }).join(', ') + (W.length > 5 ? ' 외 ' + (W.length - 5) + '명' : '') + '. 누가 무엇을 맡을지 정하셔야 합니다' : '')); });
        return '🧳 **' + nm + ' 님** ' + (L.length ? L.map(function (l) { return md(l.a) + '~' + md(l.b) + ' ' + l.w; }).join(', ') : '— 자리 비우는 날짜를 적은 메일은 못 찾았습니다') + '\n**' + (get.length || give.length || kept9.length ? (a > Date.now() || !a ? '떠나시기 전에 ' : '') + [kept9.length ? '나에게 맡긴 일 ' + kept9.length + '건' : '', get.length ? '받을 것 ' + get.length + '건' : '', give.length ? '내가 답할 것 ' + give.length + '건' : ''].filter(Boolean).join(', ') + '입니다' : '떠나시기 전에 주고받을 것은 못 찾았습니다') + '**'
            + (kept9.length ? '\n\n**나에게 맡긴 일**\n' + kept9.join('\n') : '') + (get.length ? '\n\n**받을 것**\n' + get.join('\n') : '') + (give.length ? '\n\n**내가 답할 것**\n' + give.join('\n') : '')
            + (pl.length ? '\n\n**' + nm + ' 님이 맡은 내 제품**\n' + pl.map(function (p) { return li(planLine(p).replace('예상**', function (z) { return z + gap(p).replace(' — ', ', '); })); }).join('\n') + (op.length ? '\n' + op.map(function (c) { return li('아직 열린 일: ' + cut(what(c), 90)); }).join('\n') : '') : '')
            + '\n\n' + (o.R.length ? '' : '나에게 맡긴다고 적은 글은 못 찾았습니다.') + (o.S.length ? (o.R.length ? '**대신 연락할 분**' : '') + '\n' + o.S.slice(0, 2).map(function (s) { return li(md(s.x.t) + ' 메일에 ' + s.who + ' 님께 ' + s.w + '하라고 적었습니다'); }).join('\n') : (o.R.length ? '' : ' ') + '대신 연락할 분을 적은 글' + (o.R.length ? '은' : '도') + ' 없습니다.') + '\n\n메일과 프로젝트 담당자 칸, 생산 일정표에서 골랐습니다. 말로 나눈 것은 모릅니다.';
    }
    async function cover(q) {
        push('user', q); var n9 = awayName(q); if (n9) { var b9 = push('ai', '🧳 ' + n9 + ' 님과 걸린 일을 찾는 중…', { pending: true }), t9 = ''; try { t9 = await awayFor(n9); } catch (e) { t9 = '⚠️ 메일을 읽지 못했습니다 — ' + String(e && e.message || e).slice(0, 120); } var i9 = window._ganttQaHistory.indexOf(b9); if (i9 >= 0) window._ganttQaHistory.splice(i9, 1); say(t9); COVER = null; return true; }
         var b = push('ai', '🧳 자리를 비우는 분의 메일을 찾는 중…', { pending: true }), t = '';
        try { var G = await gather(function () { }), W = coverRange(q, Date.now()), C = coverOf(G, W, Date.now()); await helpFill([].concat.apply([], C.map(function (o) { return o.R.map(function (r) { return r.x; }); }))); t = coverSay(C, W, G); COVER = { G: G, C: C, at: Date.now() }; } catch (e) { t = '⚠️ 메일을 읽지 못했습니다 — ' + String(e && e.message || e).slice(0, 120); }
        var i = window._ganttQaHistory.indexOf(b); if (i >= 0) window._ganttQaHistory.splice(i, 1); say(t); if (COVER) COVER.msg = SAID; return true;
    }
    // 이름을 부른 물음("김견본 님 출장 가 있는 동안")은 js/109 가 답한다 — 그 함수가 없으면 여기서 받는다
    /* 📅 "1월에 마감 걸린 내 일" · "답 못 받고 1월로 넘어가는 거"(2026-12-29) — AI 에 맡기니 지난해 1월 줄을 '마감 지남' 으로 내고 남의 일을 섞었다.
       할 일 목록이 이미 아는 날짜로 코드가 답한다. 제품·사람·간트를 짚어 물으면 넘긴다 */
    var PLAIN9 = /^(?:그럼|최근|이제|자|내년\S{0,3}|이번달\S{0,2}|다음달\S{0,2}|나|내|내가|제가|나의|이번|다음|달\S{0,2}|\d{1,2}월\S{0,2}|월\S{0,2}|\d{1,2}|마감\S{0,3}|기한\S{0,3}|걸린|잡힌|있는|있을|있지|남은|처리할|처리해야|챙길|챙겨야|채로|되는|되도록|없이|미회신\S{0,2}|기다리는|중인|까지\S?|안에|일\S{0,3}|거\S{0,3}|것\S{0,3}|건\S?|할|해야|하는|할일\S{0,2}|할거\S?|업무\S?|끝내야|끝낼|중에?|가운데|날짜\S{0,3}|순\S{0,2}|뭐\S{0,3}|알려\S{0,3}|줘|정리\S{0,3}|보여\S{0,3}|있어\S?|있나\S?|전부|다|모두|답\S{0,3}|회신\S{0,2}|못|안|못받\S{0,2}|안온|안왔\S{0,2}|받\S{0,3}|온|왔\S{0,2}|없\S{0,2}|연말\S{0,2}|해|해를|넘\S{0,5}|부탁\S{0,3}|보낸|메일\S?|아직)$/;
    function plain9(q) { return String(q).replace(/[?.!,~]/g, ' ').trim().split(/\s+/).every(function (w) { return PLAIN9.test(w); }); }   // 모르는 낱말(제품·사람·간트)이 하나라도 있으면 넘긴다
    function monthQ(q, now) {
        q = String(q || ''); if (q.length > 60 || !plain9(q) || !/마감|기한|까지/.test(q)) return null;
        var d = new Date(now), m = /(?:^|\s)(\d{1,2})\s*월(?!\s*\d)/.exec(q), y = d.getFullYear(), n = m ? +m[1] - 1 : /다음\s*달/.test(q) ? d.getMonth() + 1 : /이번\s*달/.test(q) ? d.getMonth() : -1;
        if (n < 0 || n > 12) return null; if (m && n < d.getMonth()) y++; var a = new Date(y, n, 1), gap = (a.getFullYear() - d.getFullYear()) * 12 + a.getMonth() - d.getMonth(); return gap > 6 ? null : { a: +a, z: +new Date(y, n + 1, 1), n: a.getMonth() + 1, y: a.getFullYear() };
    }
    function normQ9(q) { try { return window._qaNorm ? String(window._qaNorm(String(q || ''))) : String(q || ''); } catch (e) { return String(q || ''); } }
    // 제품·사람 이름은 떼어 거르는 데 쓴다 — "셔플러에서 내가 답 못 받은 거", "김견본 님한테 답 못 받은 거"
    function waitScope(q) {
        var s = normQ9(q), P9 = {}, who = '', A = Object.assign({}, window.QA_PROJ_KO_ALIAS || {}, (window.QA_NORM || {}).names || {}); Object.keys(A).forEach(function (k) { String(A[k]).toUpperCase().split(/[^A-Z]+/).forEach(function (w) { if (w.length > 3) P9[w] = 1; }); });
        var prod = []; s = s.replace(/([A-Za-z]{4,})\s*(\d{1,2}(?:\.\d)?)?(?:에서|에|의|은|는|쪽|건|\s*중에?)?(?=\s|$)/g, function (z, w, n) { if (!P9[w.toUpperCase()]) return z; prod.push(w.toUpperCase()); return ' '; });
        s = s.replace(/(^|\s)([가-힣]{2,4}?)\s*(?:책임매니저|책임|매니저|팀장|부장|차장|과장|대리)?\s*님?\s*(?:한테서?|에게서?|께)?(?=\s)/g, function (z, a, n) { if (who || !bookOf().some(function (b) { return b.name === n && b.name !== b.dept; })) return z; who = n; return ' '; });
        return { prod: prod, who: who, rest: s.trim() };
    }
    function waitQ(q) { q = String(q || ''); if (q.length > 60 || !/(?:답|답장|회신)\S{0,2}\s*(?:못\s*받|안\s*온|안\s*왔|없|기다리)|미회신/.test(q) || !/거|것|건|메일|뭐|누구|정리|알려|보여|미회신/.test(q)) return null; var o = waitScope(q); return o.rest && plain9(o.rest) ? o : null; }
    /* 📌 "오늘 처리해야 되는 거 골라줘" · "출장 가기 전에 마무리할 일" · "새해 첫 주에 신경 쓸 일"(2026-12-30) — 말이 조금만 달라도 AI 가 간트의 지난 일정 틀 줄을 할 일로 냈다.
       때·나·할 일·묻는 말만으로 된 물음을 할 일 목록에서 코드가 답한다. 모르는 낱말이 하나라도 있으면 넘긴다 */
    var DUTY9 = /^(?:그럼|자|이제|혹시|나|내|내가|제가|나의|저|오늘\S{0,2}|지금\S{0,2}|당장|이번|다음|이번주\S{0,2}|다음주\S{0,2}|주\S{0,2}|새해\S?|내년\S?|연초\S{0,2}|첫|첫째|첫주\S{0,2}|첫째주\S{0,2}|\d{1,2}월\S?|출장|가기|떠나기|전|전에|전까지|할|해야|하는|처리|처리할|처리해야|챙길|챙겨야|챙겨|마무리|마무리할|마무리해야|신경|써야|쓸|끝낼|끝내야|준비할|준비해야|급한|중요한|꼭|먼저|되는|될|돼|일|일들\S?|일이|일을|일은|거\S?|것\S?|건|게|할일\S?|할거\S?|업무\S?|뭐\S{0,3}|뭔지|어떤|있어\S?|있나\S?|있는지|있지|알려\S{0,3}|보여\S{0,3}|정리\S{0,3}|골라\S{0,3}|추려\S{0,3}|말해\S{0,2}|줘|주세요|줄래|좀|다|전부|목록\S?|리스트\S?|요즘|놓치고|놓친|놓칠|빠뜨린|있는|해|하지|하나|하면|하는지|할까\S?|되지|되나|될까\S?|[월화수목금]요일까지)$/;
    // "1월 4일 출근하면 뭐부터 해야 해" — 그날을 기준으로 고른다(오늘 기준이면 그날 급한 것이 뒤로 밀린다)
    var DUTYON9 = /^(?:볼|볼거\S?|볼것\S?|것만|거만|뽑아\S{0,3}|골라\S{0,3}|추려\S{0,3}|오전\S?|꼭|그럼|자|나|내가|제가|새해\S?|내년\S?|연초\S?|연휴\S?|끝나고|끝나면|첫|첫날\S?|다음|주|\d{1,2}월|\d{1,2}일\S?|\d{1,2}\/\d{1,2}\S?|에|에는|휴일|휴일\S?|휴가\S?|쉬는|쉬고|나서|뒤에?|지나고|지나면|와서|오면|[월화수목금]요일\S?|내일|내일은|내일의|할일|할일이|할일은|업무|업무는|있나|있지|날|날에|아침\S?|출근\S{0,4}|제일|가장|맨|먼저|뭐부터|뭐|뭐를|뭘|무엇부터|무엇을|어떤|일부터|것부터|거부터|일|할|거|것|일이|해야|해|하지|하면|돼|되지|되나|봐야|봐|보면|챙겨야|챙길|처리해야|처리할|할까|있어|뭐야|알려줘|정리해줘|좀|줘|건|게)$/;
    function dutyOn(q, now) {
        q = String(q || ''); var rs9 = /(휴일|연휴|휴가|쉬는\s*날)\S?\s*(끝나|뒤|지나)|쉬고\s*(나서|와서|오면)/.test(q), mo9 = /\d\s*(월|\/)\s*\d|[월화수목금]요일/.test(q) && /아침|오전|볼\s*(것|거)|봐야/.test(q); if (q.length > 50 || !/출근|내일(?!\s*까지)/.test(q) && !rs9 && !mo9 || !/뭐|뭘|무엇|먼저|부터|(할|볼)\s*(일|거|것)|챙길|봐야/.test(q) || !q.replace(/[?.!,~]/g, ' ').trim().split(/\s+/).every(function (w) { return DUTYON9.test(w); })) return null;
        var d = new Date(now); d.setHours(0, 0, 0, 0); var t = +d, a = null, m = /(\d{1,2})(?:월\s*|\/)(\d{1,2})일?/.exec(q), w = /([월화수목금])요일/.exec(q);
        if (m) { a = new Date(d.getFullYear(), +m[1] - 1, +m[2]); if (a.getMonth() !== +m[1] - 1) return null; if (+a < t) a.setFullYear(a.getFullYear() + 1); if (+a === t) return { k: 'day', a: t, z: t + 2 * DAY, n: '오늘' }; }
        else if (w) { a = new Date(t); var g = ('일월화수목금토'.indexOf(w[1]) - a.getDay() + 7) % 7 || 7; if (/다음\s*주/.test(q) && g <= (7 - a.getDay()) % 7) g += 7; a.setDate(a.getDate() + g); }
        else if (/내일/.test(q)) { a = new Date(t); a.setDate(a.getDate() + 1); if (!/출근/.test(q)) return { k: 'day', on: 1, tm: 1, a: +a, z: +a + 2 * DAY, real: now, n: md(+a) + '(' + '일월화수목금토'.charAt(a.getDay()) + ')' }; }
        else if (/새해|내년|연초/.test(q)) { a = new Date(d.getFullYear() + (d.getMonth() > 6 ? 1 : 0), 0, 2); while (a.getDay() % 6 === 0) a.setDate(a.getDate() + 1); }
        else if (rs9 && !off9(t) && off9(t - DAY) && new Date(now).getHours() < 18) return { k: 'day', a: t, z: t + 2 * DAY, n: '오늘' };   // 쉬는 날이 막 끝난 근무일에 물었다 — 다음 휴일 뒤가 아니라 오늘이다
        else if (rs9) { var c9 = t, j9 = 0; while (wdays(c9, c9 + DAY + 36e5) > 0 && ++j9 < 12) c9 += DAY; a = new Date(nextWork(c9 + DAY) || 0); if (j9 >= 12) a = null; }   // 다음 쉬는 날이 끝난 첫 근무일
        if (!a || +a <= t || a - t > 21 * DAY) return null; return { k: 'day', on: 1, rs: rs9 ? 1 : 0, a: +a, z: +a + 2 * DAY, real: now, n: md(+a) + '(' + '일월화수목금토'.charAt(a.getDay()) + ')' };
    }
    function nextWork(t) { for (var i = 1; i < 15; i++) if (wdays(t, t + i * DAY + 36e5) > 0) return new Date(new Date(t + i * DAY + 36e5).toDateString()).getTime(); return 0; }
    /** "내일 뭐 해야 해" — 내일이 쉬는 날이거나 연차를 쓰는 날이면 오늘 끝낼 것으로 답한다. 연차 날이 기한인 것을 내일 하라고 하면 늦는다 */
    function dutyTm(I, du, now, ev, dl, off) {
        var t = new Date(now); t.setHours(0, 0, 0, 0); t = +t; var o = (off || []).filter(function (x) { return x.d === du.a; })[0], h = wdays(t, du.a + 36e5) < 1; if (!o && !h) return dutyAt(I, du, now, ev, dl, off);
        var L = (off || []).map(function (x) { return x.d; }), n = du.a, i = 0; do { n = nextWork(n); } while (n && L.indexOf(n) >= 0 && ++i < 10); var r = dutySay(I, { k: 'day', a: t, z: t + 2 * DAY, n: '오늘', sm: 1 }, now, null, null, dl, off);
        ['s', 't'].forEach(function (k9) { if (!r[k9]) return; r[k9] = '🏖 **내일 ' + du.n + (o ? ' 은 ' + o.w + '를 쓰시는 날입니다**' + (/시간/.test(o.w) ? '(하루를 다 쉬시는지는 모릅니다)' : '') : ' 은 쉬는 날입니다**') + (n ? '. 다음 근무일은 ' + md(n) + '(' + '일월화수목금토'.charAt(new Date(n).getDay()) + ') 입니다' : '') + (k9 === 's' ? '. **오늘 끝내실 것**입니다.\n\n' : '.\n그래서 **오늘 끝내실 것**을 먼저 적습니다.\n\n') + r[k9].replace(/\n\n🏖[^\n]*/g, '') + (ev && !ev.err && ev.L.length ? '\n\n**내일 그룹웨어 일정**\n' + ev.L.slice(0, 5).map(function (e) { return '- ' + e; }).join('\n') : ''); }); return r;
    }
    /** 그날의 할 일 — 그 전에 기한이 끝나는 것은 따로 앞에 */
    function dutyAt(I, du, now, ev, dl, off) {
        var t = new Date(now); t.setHours(0, 0, 0, 0); t = +t; var due = function (x) { return dutyDue(x, now); }, B = I.filter(function (x) { var d = due(x); return !/^(mate|plan|ship|cover)$/.test(x.kind) && d && d < du.a; }).sort(function (a, b) { return due(a) - due(b); });
        var r = dutySay(I.filter(function (x) { return B.indexOf(x) < 0; }), du, du.a + 9 * 36e5, ev, null, '', off); ['s', 't'].forEach(function (k9) { if (!r[k9]) return; r[k9] = r[k9].replace(/\n\n🏖[^\n]*/g, '').replace('근무일이 오늘을 넣어', '근무일이 그날을 넣어').replace('**오늘 사전 조립', '**' + md(du.a) + ' 사전 조립').replace('**바로 하실 것**', '**그날 바로 하실 것**');
        if (B.length || dl) r[k9] = r[k9].replace(/\n\n|$/, function (z) { return (!B.length ? '' : '\n\n**그 전에 기한이 끝나는 것** ' + (k9 === 's' && B.length === 1 ? '' : B.length + '건\n') + B.slice(0, 4).map(function (x) { return (k9 === 's' && B.length === 1 ? '' : '- ') + pastDue9(String(x.short || ''), t).replace(/까지\s*\d+일\s*남\S*/, '') + (String(x.short || '').indexOf(md(due(x))) < 0 ? ' (' + md(due(x)) + ' 까지)' : ''); }).join('\n') + (B.length > 4 ? '\n- 그 밖에 ' + (B.length - 4) + '건' : '')) + (dl || '') + z; }); }); return r;
    }
    /* 🧳 "퇴근 전에 뭐 해야 해"·"연휴 전에 끝낼 거"·"연휴 동안 걱정할 거 있어" — 쉬기 전에 꼭 할 것과 다음 근무일로 미뤄도 되는 것을 가른다.
       "퇴근 전 정리해줘" 는 오늘 보낸 것을 세는 예전 답(close) 그대로 */
    var BYEW9 = /^(?:걱정\S{0,3}|불안\S{0,2}|문제\S{0,2}|될|생길|터질|만한|미리|하고|가야|둘|둬야|해둘|해둬야|까먹지|말아야|한|또|더)$/;
    function byeQ(q, now) {
        q = String(q || '').trim(); if (!q || q.length > 45) return null; var yr = /^(?:그럼\s*|자\s*)?(올해|연말)\s*(안에|가기\s*전에?|까지)/.exec(q), m = yr || /^(?:그럼\s*|자\s*|나\s*|내가\s*)?(?:오늘\s*|이번\s*)?(퇴근|신정\s*연휴|연휴|신정|휴일|주말|쉬)\S?\s*(?:하기|가기|들어가기|되기|오기|기)?\s*(전|동안|중|사이)(?:에는?|까지|엔)?(?=\s|$)/.exec(q); if (!m) return null;
        var r = q.slice(m[0].length).replace(/[?？.!,~]/g, ' ').trim(), w = !yr && /동안|중|사이/.test(m[2]); if (!r || !r.split(/\s+/).every(function (x) { return DUTY9.test(x) || BYEW9.test(x); }) || !/할|해야|끝낼|챙길|챙겨야|걱정|급한|문제|신경|뭐|하고|둘|둬야/.test(r)) return null;
        var d = new Date(now); d.setHours(0, 0, 0, 0); var t = +d, s = 0, n = 0, i, add = function (x, k) { var y = new Date(x); y.setDate(y.getDate() + k); return +y; };
        if (yr) { s = +new Date(d.getFullYear() + 1, 0, 1); if (s - t > 21 * DAY) return null; }
        else if (m[1] === '퇴근') { if (w) return null; s = add(t, 1); }
        else for (i = off9(t) ? 0 : 1; i < 22 && !s; i++) { var x = add(t, i); if (!off9(x)) continue; var L = 0, h = 0; while (off9(add(x, L))) { if (new Date(add(x, L)).getDay() % 6) h = 1; L++; } if (h || /주말|쉬|휴일/.test(m[1])) s = x; i += L; }
        if (!s) return null; n = off9(s) ? nextWork(s) : s; return { k: 'day', bye: 1, wr: w ? 1 : 0, home: m[1] === '퇴근' ? 1 : 0, a: t, s: s, z: n, n: '오늘' };
    }
    /** 긴 연휴 앞에 회사가 보낸 안전·정리 공지 — 하라는 문장만 그대로(셋까지) */
    function breakNote(L, now) {
        var x = (L || []).filter(function (y) { return !y.mine && now - y.t < 21 * DAY && now >= y.t && /연휴|연말연시|명절|휴무|하계\s*휴가/.test(y.sj) && /안전|점검|정리|보안|전원|대비/.test(y.sj); }).sort(function (a, b) { return b.t - a.t; })[0]; if (!x) return '';
        var b = String((x.m && x.m.body2000) || x.b || '').replace(/\s+/g, ' '), S = [], re = /※\s*([^※│|]{6,90}?(?:바랍니다|주십시오|주세요|부탁드립니다|금지))/g, m; while ((m = re.exec(b)) && S.length < 2) S.push(m[1].trim()); m = /퇴근\s*(?:前|전)\s*([^│|※]{4,50})/.exec(b); if (m) S.push('퇴근 전 ' + m[1].replace(/\s*[-│|]?\s*\d*\s*$/, '').trim());
        return '\n\n**회사 공지** (' + md(x.t) + ' ' + (bookName(emails(x.se)[0]) || x.w) + ' 님 "' + cut(x.sj.replace(/^\s*\[공지\]\s*/, ''), 40) + '")' + S.map(function (s) { return '\n- ' + hs9(s); }).join('');
    }
    /** 며칠 안에 온, 날짜 없는 시스템 요청(고쳐 달라·확인해 달라) */
    function sysNew9(p, t) { return p.x.kind === 'sys' && !p.d && wdays(p.x.t, t) <= 2 && /확인|수정|요청/.test(p.x.short || ''); }
    /** 이 일이 조립·생산에 걸린 날(없으면 0) */
    function asm9(p, t) { var m = /(\d+)\/(\d+) 조립·생산 앞둔/.exec(p.x.line || '') || /^(\d+)\/(\d+) 생산 전 확인/.exec(p.x.short || ''); if (!m) return 0; var y = new Date(t), d = +new Date(y.getFullYear(), m[1] - 1, +m[2]); return d < t - 60 * DAY ? +new Date(y.getFullYear() + 1, m[1] - 1, +m[2]) : d; }
    /** a = { o, t, now9, dat, an, ck, isW, txt, dl, ev, off } → { t: 글, W: 번호의 초안 } */
    function byeSay(a) {
        var o = a.o, t = a.t, n = o.z, W = [], S = [], dy = function (d) { return md(d) + '(' + '일월화수목금토'.charAt(new Date(d).getDay()) + ')'; }, all = a.now9.concat(a.dat, a.an, a.ck).filter(function (p) { return S.indexOf(p.x) < 0 && S.push(p.x); });
        var mail = function (p) { var c = CARD9.get(p.x); return c && emails(c.to).length ? c : null; }, li = function (p) { return a.txt(p) + covHelp9(p.x, 1, t); }, pl = all.filter(function (p) { return p.x.kind === 'plan'; }); all = all.filter(function (p) { return p.x.kind !== 'plan'; });
        // 그날 근무를 미리 등록하라는 것은 그날이 아니라 그 전이 기한이다 · 며칠 안에 온 시스템 요청은 날짜가 없어도 묵힐 것이 아니다
        var reg = function (p) { return p.x.kind === 'sys' && p.d === n && /사전\s*등록/.test(p.x.short || ''); }, now9 = function (p) { return sysNew9(p, t); };
        var must = all.filter(function (p) { return covNow9(p.x, t, n) || a.isW(p) && p.d <= n + DAY || p.x.kind === 'ship' && !a.isW(p) && p.d >= t && p.d < n || !a.isW(p) && !/^(ship|cover|apv|nudge)$/.test(p.x.kind) && (p.x.kind === 'turn' || p.d && p.d < n || reg(p)); }).sort(function (x, y) { return (x.d || t + DAY) - (y.d || t + DAY); });
        // 돌아와서 물으면 늦는 것 — 상대가 그날부터 자리를 비우거나, 돌아온 뒤 생산까지 근무일이 이틀 이하
        var soon = all.filter(function (p) { var g = asm9(p, t); return must.indexOf(p) < 0 && !now9(p) && mail(p) && (p.d === n || p.x.bye && p.x.bye.a >= t && p.x.bye.a <= n || g >= t && wdays(n - DAY, g - DAY) <= 2); }).sort(function (x, y) { return ((x.x.bye && x.x.bye.a) || asm9(x, t) || x.d) - ((y.x.bye && y.x.bye.a) || asm9(y, t) || y.d); }).slice(0, 5);
        var at = function (p) { return p.x.kind === 'cover' ? Math.max(n, p.d || 0) : a.isW(p) ? p.d : Math.min.apply(null, [p.d, asm9(p, t), p.x.at].filter(function (d) { return d && d >= n; }).concat([9e15])); }, rest = all.filter(function (p) { return must.indexOf(p) < 0 && soon.indexOf(p) < 0 && !now9(p); }).sort(function (x, y) { return at(x) - at(y); });
        var nm = o.home ? '퇴근 전에' : (o.z - o.s > DAY ? '쉬는 날(' + md(o.s) + '~' + md(n - DAY) + ')' : md(o.s)) + ' 전에', hd = must.length ? '꼭 하실 것 ' + must.length + '건' : '꼭 끝내야 하는 것은 못 찾았습니다', nx = ' — 다음 근무일은 ' + dy(n) + ' 입니다', my = (a.off || []).filter(function (x) { return x.d >= t && x.d < n; }), out;
        var mu = must.slice(0, 6).map(function (p) { return '- ' + li(p) + (reg(p) ? ' — ' + md(n) + ' 근무 전에 등록하는 것입니다' : p.d && p.x.kind !== 'cover' && String(a.txt(p)).indexOf(md(p.d)) < 0 ? ' (' + md(p.d) + (p.d < t ? ' 지남' : ' 까지') + ')' : ''); }).join('\n') + (must.length > 6 ? '\n- 그 밖에 ' + (must.length - 6) + '건' : ''), so = soon.map(function (p) { W.push(mail(p)); return W.length + '. ' + a.txt(p); }).join('\n');
        var sy = all.filter(now9), sn = sy.length ? '\n\n**최근에 온 시스템 요청** (적힌 기한 없음, 이미 하셨으면 넘기세요)\n' + sy.slice(0, 4).map(function (p) { return '- ' + a.txt(p).replace(/^시스템 입력: /, '') + ' · ' + md(p.x.t) + ' 받음'; }).join('\n') + (sy.length > 4 ? '\n- 그 밖에 ' + (sy.length - 4) + '건' : '') : '';
        var ho = my.length ? '\n🏖 ' + my.map(function (x) { return (x.d === t ? '오늘' : md(x.d)); }).join(', ') + '은 ' + my[0].w + '를 쓰시는 날입니다.' : '', back = rest.filter(function (p) { return at(p) < n + 3 * DAY; }), pb = pl.filter(function (p) { return p.d >= n && p.d < n + 3 * DAY; });
        var pr = function (L, f) { return L.length ? '\n🏭 내 제품 생산: ' + L.slice(0, 4).map(function (p) { return (p.x.sj || '').replace(/ 생산$/, '') + ' ' + md(p.d); }).join(', ') + ' (예정)' + (f || '') : ''; };
        if (o.wr) {
            var inn = all.concat(pl).filter(function (p) { return p.d && p.d >= o.s && p.d < n; }); out = '🧳 **쉬시는 ' + md(o.s) + (n - o.s > DAY ? '~' + md(n - DAY) : '') + ' 사이에 ' + (inn.length ? '날짜가 걸린 일이 ' + inn.length + '건 있습니다**\n' + inn.slice(0, 5).map(function (p) { return '- ' + li(p); }).join('\n') : '마감이나 생산이 걸린 일은 못 찾았습니다**') + ho;
            if (must.length || so) out += '\n\n**쉬시기 전에 해 두실 것**' + (mu ? '\n' + mu : '') + (so ? '\n' + so : ''); out += sn + (a.dl || '') + (o.nt || '');
            if (back.length || pb.length) out += '\n\n**돌아오시면 바로(' + dy(n) + '부터 사흘)**' + pr(pb) + back.slice(0, 5).map(function (p) { return '\n- ' + li(p); }).join('') + (back.length > 5 ? '\n- 그 밖에 ' + (back.length - 5) + '건' : '');
            return { t: out + '\n\n메일과 결재 문서함에 적힌 날짜만 봤습니다. 쉬시는 동안 새로 생기는 일은 미리 알 수 없습니다.\n"더 보여줘" — 전체 목록' + (W.length ? ' · "1번 메일 써줘" — 초안' : ''), W: W };
        }
        out = (o.home ? '🌙' : '🧳') + ' **' + nm + ' ' + hd + '**' + nx + ho + (mu ? '\n' + mu : '') + (so ? '\n\n**오늘 보내 두시면 좋은 메일** (' + md(n) + ' 에 물으시면 늦을 수 있습니다)\n' + so : '') + sn + (a.dl || '') + (o.nt || '');
        out += (rest.length ? '\n\n**' + md(n) + ' 뒤로 미루셔도 되는 것** ' + rest.length + '건\n' + rest.slice(0, 4).map(function (p) { return '- ' + li(p); }).join('\n') + (rest.length > 4 ? '\n- 그 밖에 ' + (rest.length - 4) + '건' : '') : '') + pr(pl);
        return { t: out + '\n\n메일과 결재 문서함에서 골랐습니다. "더 보여줘" — 전체 목록' + (W.length ? ' · "1번 메일 써줘" — 초안' : '') + (o.home ? ' · "퇴근 전 정리해줘" — 오늘 보내신 것' : ''), W: W };
    }
    function dutyQ(q, now) {
        var by9 = byeQ(q, now); if (by9) return by9;
        var hi9 = /^(?:(?:좋은\s*아침|안녕)\S*[\s,.!]*)?(?:(?:나|방금|이제|지금|막)\s*)*(?:(?:출근|복귀)\s*(?:했어|했다|했음|했습니다|완료|함)|회사\s*왔어)\S*[\s,.!]*/.exec(String(q || '')); if (hi9) q = String(q).slice(hi9[0].length).trim() || '오늘 뭐부터 해야 해';   // "출근했어 오늘 뭐부터 해" — 앞의 인사 한마디 때문에 일반 AI 로 갔다
        // "오늘 뭐부터"·"아침에 뭐부터 봐" — 뒤의 "해야 해" 가 없다고 간트를 뒤지는 AI 로 갔다(시계를 1/4 아침으로 돌려 보고 찾음). 저녁에 묻는 "출근하면" 은 다음 근무일이다
        if (/^\s*(오늘은?|지금|아침에?|오늘\s*아침에?|출근\s*(하면|해서|하고))\s*(제일\s*|가장\s*|맨\s*)?(뭐|뭘|무엇|무엇을|일)?\s*(부터|먼저)\s*(해|하지|하나|할까|봐|봐야\s*해|하면\s*돼|보면\s*돼)?\s*[?？.!]*\s*$/.test(String(q || ''))) q = /출근|아침/.test(q) && !/오늘/.test(q) && (off9(now) || new Date(now).getHours() >= 15) ? md(nextWork(+new Date(now).setHours(0, 0, 0, 0))) + ' 출근하면 뭐부터 해야 해' : '오늘 뭐부터 해야 해';
        var on9 = dutyOn(q, now); if (on9) return on9;
        q = String(q || '').replace(/(^|\s)(담\s?주|차주)(?=\s|에|부터|까지|$)/g, '$1다음주').replace(/(^|\s)(금주|요번\s?주)(?=\s|에|부터|까지|$)/g, '$1이번주'); // "담주 뭐 해야 하지" — 줄인 말과 "해·하지" 한 글자 때문에 옛 답으로 갔다(2026-12-30)
        if (q.length > 50 || /노트|보고/.test(q) || !q.replace(/[?.!,~]/g, ' ').trim().split(/\s+/).every(function (w) { return DUTY9.test(w); })) return null;
        if (!/(할|해야|챙길|챙겨야?|신경|끝낼|끝내야|처리|급한|마무리|놓치고|놓친|놓칠|빠뜨린|뭐\S{0,2}\s+(하면|하지|하나))/.test(q) || !/(^|\s)(할일|할거|일|거|것|게|건|업무|뭐)/.test(q)) return null; if (P.ask.test(q) || (RUN && P.left.test(q))) return null;
        var d = new Date(now); d.setHours(0, 0, 0, 0); var t = +d, mon = function (x) { var y = new Date(x); y.setDate(y.getDate() + ((8 - y.getDay()) % 7 || 7)); return +y; }, m = /(\d{1,2})월/.exec(q);
        var dw = /([월화수목금])요일까지/.exec(q); if (dw) { var u = new Date(t), g = ('일월화수목금토'.indexOf(dw[1]) - u.getDay() + 7) % 7; if (/다음/.test(q) || /출장|첫/.test(q)) return null; u.setDate(u.getDate() + g); return { k: 'till', a: t, z: +u + DAY, n: md(+u) + ' 까지' }; }
        if (/출장/.test(q)) return /전/.test(q) && !m ? { k: 'trip', a: t, z: t + 14 * DAY, n: '출장 전에' } : null;
        if (/첫/.test(q) || /연초/.test(q)) { var y = d.getFullYear(), n = m ? +m[1] - 1 : /새해|내년|연초/.test(q) ? 0 : -1; if (n < 0 || n > 11) return null; if (n < d.getMonth()) y++; var a = new Date(y, n, 1), z = a.getDay() === 1 ? mon(+a) : mon(mon(+a)); return a - t > 60 * DAY || z <= t ? null : { k: 'week', a: Math.max(+a, t), z: z, n: (n + 1) + '월 첫 주에' }; }
        if (m || /새해|내년/.test(q)) return null; if (/다음\s*주/.test(q)) return { k: 'week', a: mon(t), z: mon(mon(t)), n: '다음 주에' }; if (/이번\s*주/.test(q)) return { k: 'week', a: t, z: mon(t), n: '이번 주에' };
        return /이번|다음/.test(q) ? null : { k: 'day', a: t, z: t + 2 * DAY, n: '오늘' };
    }
    // 내가 메일에 적은 내 출장 — 남의 출장을 내 것으로 보지 않는다
    function tripOf(G, now) { var L = []; try { Object.keys(G.T || {}).forEach(function (k) { G.T[k].forEach(function (x) { if (x.mine && x.t > now - 60 * DAY) L.push({ mine: false, b: window._qaMailOwn ? window._qaMailOwn(x.b) : x.b, se: 'me@me.me', w: G.my, t: x.t }); }); }); } catch (e) { return null; } return ((awayOf(L)['me@me.me'] || []).filter(function (o) { return /출장/.test(o.w) && o.a > now; }).sort(function (a, b) { return a.a - b.a; })[0]) || null; }
    function dutyDue(x, now) { if (x.due) return x.due; var m = /마감 (\d{1,2})\/(\d{1,2})\s*(?:까지\s*)?(?:$|[·\]])/.exec(x.line || ''); if (!m) return 0; var d = new Date(now), y = new Date(d.getFullYear(), +m[1] - 1, +m[2]); if (now - y > 180 * DAY) y.setFullYear(y.getFullYear() + 1); return +y; }
    // 답할 것 고르기 — 참조로 받은 지 2주 넘은 것은 빼고, 팀장님 지시의 남은 일이 곧 그 답장이면 한 줄로, 곧 조립·생산할 제품을 위로(2026-12-30 원문 대조)
    // 하루 안에 온 물음 — 오래된 것보다 앞에(편지함 목록에는 주소가 없어 회사 안팎은 가르지 못한다)
    function fresh9(x, now) { return x.kind === 'reply' && now - x.t < DAY; }
    /* 🏖 회사가 보내는 "[시간연차] 사용일 사전 안내" — 쉬는 날이 마감인 것은 그 전에 해야 한다. 나흘 안의 것만, 하루를 다 쉬는지는 모른다 */
    function offNext(L, id, now) {
        var t = new Date(now); t.setHours(0, 0, 0, 0); t = +t; var O = {}; (L || []).forEach(function (x) { if (!/연차/.test(x.sj) || !/사용일[^\n]{0,8}안내/.test(x.sj) || now - x.t > 20 * DAY || (id && emails(x.to).length && !emails(x.to).some(function (e) { return e.split('@')[0] === id; }))) return; var m = /(20\d\d)\s*년\s*(\d{1,2})\s*월\s*(\d{1,2})\s*일/.exec(x.c || ''), d = m ? +new Date(+m[1], m[2] - 1, +m[3]) : 0; if (d > t && d < t + 5 * DAY) O[d] = /시간\s*연차/.test(x.sj + x.c) ? '시간연차' : '연차'; });
        return Object.keys(O).map(Number).sort(function (a, b) { return a - b; }).map(function (d) { return { d: d, w: O[d] }; });
    }
    // 기한 날까지 남은 평일을 모두 쉬면 그 까닭 — 오늘이 마지막이다
    function offBy(O, d, now) {
        var t = new Date(now), L = []; t.setHours(0, 0, 0, 0); if (!O || !O.length || !(d > +t)) return ''; for (t.setDate(t.getDate() + 1); +t <= d; t.setDate(t.getDate() + 1)) { if (t.getDay() % 6 === 0) continue; var o = O.filter(function (x) { return x.d === +t; })[0]; if (!o) return ''; L.push(o); }
        return L.length ? L.map(function (o) { return md(o.d); }).join(', ') + ' 은 ' + L[0].w : '';
    }
    function offSay(O, X, now, had) {
        if (!O || !O.length) return ''; var z = O[O.length - 1].d, L = X.filter(function (p) { return p !== had && p.d && p.d <= z && p.d > now - DAY && !/^(plan|ship|apv|nudge|cover|turn)$/.test(p.x.kind); }), t = new Date(now); t.setHours(0, 0, 0, 0);
        if (had && !L.length) return ''; return '\n\n🏖 **' + O.map(function (o) { return (o.d - t === DAY ? '내일 ' : '') + md(o.d); }).join(', ') + ' 은 ' + O[0].w + '를 쓰시는 날입니다.**' + (L.length ? ' 그날까지인 것은 그 전에 하세요: ' + L.slice(0, 3).map(function (p) { return String(p.x.short || '').replace(/ \(기한[^)]*\)/, '').replace(/까지\s*\d+일\s*남\S*/, '') + '(' + md(p.d) + ')'; }).join(', ') : '');
    }
    // 제목만으로는 무엇을 하라는 것인지 모른다 → 시킨 말 한 구절
    function bidSay9(x) { var m = /님: "([^"]{6,})"?/.exec(x.line || ''); return m ? ' — "' + cut(m[1].replace(/\s+/g, ' ').trim(), 45) + '"' : ''; }
    /* 🔙 "쉬는 동안 무슨 일 있었어" — 답하실 것·결재하실 것은 AI 가 고르지 않는다. 온 글만 보고 고르니 나에게 온 물음과 내 차례 결재가 빠졌다(2026-12-30).
       쉬기 시작한 때(fr) 뒤에 생긴 할 일만 묶는다. js/109 가 이 글을 답 맨 앞에 붙인다 */
    function backSay(I, fr, now) {
        // 자리를 비우며 맡긴 일은 쉬기 직전에 온다 → 부탁받은 일은 이틀 앞까지 본다
        var K9 = {}, L = I.filter(function (x) { return x.t >= fr - (/^(boss|cover|due|list)$/.test(x.kind) ? 2 * DAY : 0); }).filter(function (x) { var k = x.kind + '|' + x.short + '|' + md(x.t); return !K9[k] && (K9[k] = 1); }), of = function (re) { return L.filter(function (x) { return re.test(x.kind); }); }, li = function (x) { var d = dutyDue(x, now), k = x.kind; return '- ' + String(x.short || '').replace(/ \(기한[^)]*\)/, '').replace(/까지\s*\d+일\s*남\S*/, '') + (k === 'boss' ? bidSay9(x) : '') + ' · ' + md(x.t) + (d ? ' · **' + md(d) + (d < now - DAY ? ' 지남' : ' 까지') + '**' : '') + (/조립·생산 앞둔/.test(x.line || '') ? ' · 곧 조립하는 제품' : ''); };
        var g = function (h, A) { A = A.slice().sort(function (a, b) { return (dutyDue(a, now) || 9e15) - (dutyDue(b, now) || 9e15) || b.t - a.t; }); return A.length ? '\n\n**' + h + '** ' + A.length + '건\n' + A.slice(0, 8).map(li).join('\n') + (A.length > 8 ? '\n- 그 밖에 ' + (A.length - 8) + '건' : '') : ''; };
        var nw = I.filter(function (x) { return x.kind === 'plan' && (x.t >= fr || /새 일정 메일/.test(x.short || '')); }), out = g('답하실 것', of(/^reply$/)) + g('결재하실 것', of(/^turn$/)) + g('맡기신 일과 부탁받은 일', of(/^(boss|cover|due|list)$/)) + g('시스템에 직접 하실 것', of(/^sys$/));
        if (nw.length) out += '\n\n**날짜가 바뀌었을 수 있는 내 제품**\n' + nw.map(function (x) { return '- ' + x.short; }).join('\n'); var mt = of(/^mate$/); if (mt.length) out += '\n\n**동료가 답할 내 제품 일**\n' + mt.map(function (x) { return '- ' + String(x.short).replace(/^(\d+\/\d+) 생산 전 동료 답: /, '$1 생산 · '); }).join('\n');
        return out ? '📌 **' + md(fr) + ' 뒤로 생긴 하실 일**' + out : '';
    }
    async function backList(fr, ms) { var r = await todo({ max: 80, ms: ms || 20000 }); var s9 = r.ok ? backSay(r.items, fr, Date.now()) : ''; return s9 + (r.ok && /프로젝트/.test(r.why || '') ? (s9 ? '\n\n' : '') + '⚠️ ' + r.why : ''); }
    // 생산이 코앞인데 안 끝난 것 — 쉬는 날을 빼고 나흘 안이면 다른 결재보다 먼저다
    function lineStop(ck, now, off) {
        var y = new Date(now).getFullYear(), t9 = new Date(now); t9.setHours(0, 0, 0, 0); t9 = +t9; return ck.map(function (p) { var m = /^(\d+)\/(\d+) 생산 전 확인/.exec(p.x.short || ''); if (!m) return null; var d = +new Date(y, m[1] - 1, +m[2]); if (d < now - 60 * DAY) d = +new Date(y + 1, m[1] - 1, +m[2]);
            var n = 1 + wdays(now, d - DAY) - (off || []).filter(function (o) { return o.d < d && !/시간/.test(o.w); }).length; return d === t9 ? { x: p.x, n: 0, d: d } : d > now && n <= 4 ? { x: p.x, n: Math.max(1, n), d: d } : null; }).filter(Boolean).sort(function (a, b) { return a.d - b.d; });
    }
    function lineDay9(o) { return ' — **' + (o.real ? '그날이' : '오늘이') + ' 생산 날입니다.** 끝났는지 먼저 확인하세요'; }
    function asmWhen9(x, t) { var m = /(\d+\/\d+) 조립·생산 앞둔/.exec(x.line || ''); return m ? ' · ' + m[1] + (asm9({ x: x }, t) < t ? ' 조립 전에 필요했던 답' : ' 조립 전에') : /조립·생산 앞둔/.test(x.line || '') ? ' · 곧 조립 전에' : ''; }
    function dutyAns(X, now) {
        var L = X.filter(function (p) { return !(p.x.kind === 'reply' && !p.d && /참조로 받음/.test(p.x.line || '') && now - p.x.t > 14 * DAY); }), R = L.filter(function (p) { return p.x.kind === 'reply'; });
        L = L.filter(function (p) { if (p.x.kind !== 'boss' || p.x.form) return true; var m = /부탁하신 "([^"]{6,})"/.exec(p.x.line || ''), k = m && m[1].replace(/…$/, ''), r = k && R.filter(function (z) { return z.x.sj && (z.x.sj.indexOf(k) >= 0 || k.indexOf(z.x.sj) >= 0); })[0]; if (r) r.boss = 1; return !r; });
        var rk = function (p) { var k9 = p.d ? 0 : p.x.bye && p.x.bye.a - now <= 7 * DAY ? 0.5 : /조립·생산 앞둔/.test(p.x.line || '') ? 1 : p.x.kind === 'boss' || p.boss ? 2 : 3; if (k9 > 1 && fresh9(p.x, now)) return 1.5; return k9; }; return L.map(function (p, i) { return [p, i]; }).sort(function (a, b) { return rk(a[0]) - rk(b[0]) || a[1] - b[1]; }).map(function (z) { return z[0]; });
    }
    /* ⏳ 받는 기한이 있는 큰 첨부(2026-12-30) — 생산 도면을 떠나기 전에 못 받으면 다시 부탁해야 한다.
       받는 사람이 나이거나 내가 보낸 것, 이름이 생산 문서인 것만. 같은 사람·같은 기한은 한 줄 */
    function dlDue(D, id, nm, a, z) {
        var S = {}, O = []; id = String(id || '').toLowerCase() + '@'; var ppl = function (s) { return String(s || '').split(/[,;]/).map(function (x) { return { me: x.toLowerCase().indexOf(id) >= 0, n: x.replace(/<[^>]*>/g, '').replace(/["']/g, '').split('/')[0].trim() }; }).filter(function (x) { return x.n || x.me; }); };
        (D || []).forEach(function (o) {
            var n = String(o.n || '').replace(/^\s*대용량 첨부파일[^)]*\)\s*/, '').trim(); if (!n || !(o.end >= a && o.end < z) || !/layout|조립|명세서|규격서|도면|작업\s*지도서|(^|[^a-z])sop([^a-z]|$)|assembly|drawing/i.test(n) || /출장|보고|메뉴얼|매뉴얼/.test(n + ' ' + o.sj)) return;
            var F = ppl(o.f)[0] || { n: '' }, T = ppl(o.to), isMe = function (p) { return p.me || (nm && p.n === nm); }, mine = isMe(F), w = mine ? (T.filter(function (p) { return !isMe(p); })[0] || {}).n : F.n; if (!w || (!mine && !T.some(isMe))) return;
            var k = mine + w + o.end, r = S[k]; if (!r) O.push(r = S[k] = { mine: mine, who: w, end: o.end, t: o.t, N: [] }); if (r.N.indexOf(n) < 0) r.N.push(n); r.t = Math.min(r.t, o.t); });
        return O.sort(function (x, y) { return x.mine - y.mine || x.end - y.end; });
    }
    function dlSay(O) { return !O.length ? '' : '\n\n**곧 못 받게 되는 큰 첨부** ' + O.length + '건\n' + O.slice(0, 4).map(function (r) { return '- **' + md(r.end) + ' 까지** ' + (r.mine ? r.who + ' 님이 받으셨는지 확인: ' + md(r.t) + '에 보내신 ' : '내려받기: ' + r.who + ' 님이 ' + md(r.t) + '에 보내신 ') + cut(r.N[0], 60) + (r.N.length > 1 ? ' 외 ' + (r.N.length - 1) + '개' : ''); }).join('\n') + (O.length > 4 ? '\n- 그 밖에 ' + (O.length - 4) + '건' : ''); }
    // 할 일을 모으는 동안 같이 읽는다(뒤이어 읽으면 6.8초를 더 기다렸다, 2026-12-30 실측). 할 일이 다 모인 뒤로 9초를 넘기면 못 읽었다고 적는다 — 말없이 빼지 않는다
    function dlRead() { return Promise.resolve(window._qaDlList9 ? window._qaDlList9(t00() - 18 * DAY) : []).catch(function () { return null; }); }
    /* ⏱ 첨부 기한 한 줄을 읽느라 다 된 답이 4~7초를 기다렸다(2026-12-30 실측: 앱을 막 켜면 프로젝트 훑기와 겹친다) → 답을 먼저 내고 그 줄은 읽히는 대로 채운다. 답이 한 번뿐인 텔레그램·명령줄은 기다린다 */
    var DLWAIT9 = '\n\n📎 큰 첨부를 받을 수 있는 기한을 읽는 중입니다…';
    async function dlSoon(du, pr) { if (window._tgqaRemote) return await dlOf(du, pr); var z = await Promise.race([pr.then(function (L) { return { L: L }; }), new Promise(function (y) { setTimeout(y, 700, null); })]); return z ? await dlOf(du, Promise.resolve(z.L)) : DLWAIT9; }
    function dlLate(msg, du, pr) { if (!msg || String(msg.text).indexOf(DLWAIT9) < 0) return; dlOf(du, pr, 25000).then(function (s) { msg.text = String(msg.text).replace(DLWAIT9, function () { return s; }); if (LIST9 && LIST9.full9) LIST9.full9.t = String(LIST9.full9.t).replace(DLWAIT9, function () { return s; }); if ((window._ganttQaHistory || []).indexOf(msg) >= 0 && window._renderGanttQaMessages) window._renderGanttQaMessages(); }); }
    async function dlOf(du, pr, ms) { try { var t = t00(), L = await Promise.race([pr, new Promise(function (z) { setTimeout(function () { z(null); }, ms || 9000); })]); if (!L) return '\n\n⚠️ 큰 첨부를 받을 수 있는 기한은 이번에 읽지 못했습니다. "곧 기한 끝나는 첨부 뭐 있어" 라고 물어보세요.'; return dlSay(dlDue(L, me(), String(window.getActiveUserName ? window.getActiveUserName() : ''), t, Math.min(t + 15 * DAY, Math.max(du.z, t + 3 * DAY)))); } catch (e) { return ''; } }
    /** 답할 것의 제목만으로는 무엇을 묻는지 모른다 → 물음 한 구절을 앞에, 제목은 짧게. "확인 부탁드립니다" 뿐이거나 인사말이면 제목을 그대로 둔다 */
    function askBit9(x, s) {
        var h = /^(.{2,20}? 님(?: 외 \d+명)?께 답): (.+)$/.exec(s), m = h && / — "([^"]+)"? · /.exec(x.line || ''); if (!m) return s;
        var k = m[1].replace(/…$/, '').replace(/^\s*[가-힣]{2,4}\s*(책임매니저|책임|매니저|선임|수석|팀장)?님\s*[,.!]?\s*/, '').replace(/\s+/g, ' ').trim(); if (/^(수신|참조|안녕|금일|이메일)|[:：]/.test(k) || k.length < 8 || !/\s/.test(k)) return s;
        if (k.replace(/(상세|첨부|아래|하기|내용|메일|자료)(을|를|은|는)?|확인|검토|회신|요청|부탁|드립니다|드려요|바랍니다|주세요|해|후|좀|[^가-힣A-Za-z0-9]/g, '').length < 2) return s;
        return h[1] + ': "' + cut(k.replace(/\.$/, ''), 40) + '" — ' + cut(h[2].replace(/^\[[^\]]{1,12}\]\s*/, ''), 22);
    }
    /** 자리 비우는 동료가 맡긴 일의 내용 — 전체 답엔 모두, 첫 화면엔 날짜가 적힌 것 둘까지 */
    function covD9(z, t) { return Math.max.apply(null, ((/^\d+\/\d+(?:\s*(?:또는|~|,)\s*\d+\/\d+)*/.exec(z) || [''])[0].match(/\d+\/\d+/g) || []).map(function (w) { var a = w.split('/'), y = new Date(t).getFullYear(), d = +new Date(y, a[0] - 1, +a[1]); return d - t > 183 * DAY ? +new Date(y - 1, a[0] - 1, +a[1]) : d < t - 183 * DAY ? +new Date(y + 1, a[0] - 1, +a[1]) : d; })); }
    // 맡은 일 가운데 다음 근무일 전에 날짜가 끝나는 것이 있나
    function covNow9(x, t, n) { var m = x.kind === 'cover' && /첨부에 적힌 일 \d+가지: ([^\n]*?)(?=\. \(앱 안내|$)/.exec(x.line || ''); return !!m && m[1].split(' · ').some(function (z) { if (!/^\d+\/\d+/.test(z)) return false; var d = covD9(z, t); return d >= t && d < n; }); }
    function covHelp9(x, brief, t) {
        var m = x.kind === 'cover' && /첨부에 적힌 일 \d+가지: ([^\n]*?)(?=\. \(앱 안내|$)/.exec(x.line || ''); if (!m) return ''; if (!brief) return '\n  - ' + m[0];
        var pn = 0, L = m[1].split(' · ').filter(function (z) { return /^\d+\/\d+/.test(z); }).filter(function (z) { if (!t) return true; var ok9 = covD9(z, t) >= t; if (!ok9) pn++; return ok9; }).map(function (z) { return cut(z.split(' — ')[0].trim(), 42); }); return (L.length ? ' — ' + L.slice(0, 2).join(', ') + (L.length > 2 ? ' 외 ' + (L.length - 2) + '건' : '') : '') + (pn ? (L.length ? ' · ' : ' — ') + '날짜가 지난 ' + pn + '건은 됐는지 확인' : '');
    }
    /** 할 일 답의 첫 화면 — 정할 것, 다음 근무일까지의 마감, 날짜가 가까운 메일 넷. 나머지는 "더 보여줘" 에 전체 답으로(2026-12-30: 서른 줄이 넘어 안 읽게 된다) */
    function dutyShort(a) {
        var o = a.o, t = a.t, W = [], L = [], used = [], nx = nextWork(t), i = 0, full = (a.off || []).map(function (x) { return x.d; }); while (nx && full.indexOf(nx) >= 0 && ++i < 10) nx = nextWork(nx); var z = (nx || t + DAY) + DAY, first = a.f && !(a.ls[0] && a.f.x === a.ls[0].x) && !a.isW(a.f) ? a.f : null;
        var wr = a.dat.filter(a.isW), pl = a.dat.filter(function (p) { return p.x.kind === 'plan'; }), use = function (p) { used.push(p.x); return p; }, sh9 = o.k !== 'week' && o.a <= t ? a.dat.filter(function (p) { return p.x.kind === 'ship' && !a.isW(p) && p.d === t && !(first && p.x === first.x); }).map(use) : []; if (first) use(first);
        var wk = o.k === 'week', bf = wk ? a.now9.filter(function (p) { return used.indexOf(p.x) < 0 && p.x.kind !== 'cover' && p.d && p.d >= t && p.d < o.a; }).slice(0, 2).map(use) : []; if (wk) z = o.z;
        var soon = a.now9.concat(a.dat).filter(function (p) { return used.indexOf(p.x) < 0 && p.x.kind !== 'plan' && !(wk && p.x.kind === 'reply') && !a.isW(p) && (p.x.kind === 'turn' || p.x.kind === 'dec' && (!p.d || !wk && p.d < t + 7 * DAY) || p.d && p.d < z || wk && p.x.kind === 'cover' || !wk && o.a <= t && sysNew9(p, t)); }).sort(function (x, y) { return wk ? (x.d && x.d >= o.a ? x.d : 9e15) - (y.d && y.d >= o.a ? y.d : 9e15) : 0; }).slice(0, 4).map(use);
        var asm = function (p) { return asm9(p, t); };
        var M = a.an.concat(a.ck, wk ? a.dat.filter(function (p) { return p.x.kind === 'reply'; }) : []).map(function (p) { return { p: p, d: Math.min.apply(null, [p.d, p.x.bye && p.x.bye.a, asm(p), p.x.at].filter(function (d) { return d && d >= t; }).concat([9e15])) }; }).filter(function (m) { var c = CARD9.get(m.p.x); return m.d < (wk ? o.z : 9e15) && c && emails(c.to).length && used.indexOf(m.p.x) < 0; }).sort(function (x, y) { return x.d - y.d; }).slice(0, o.sm ? 3 : 4); M.forEach(function (m) { use(m.p); W.push(CARD9.get(m.p.x)); L.push(W.length + '. ' + a.txt(m.p) + (a.ls.some(function (q) { return q.x === m.p.x; }) ? (function (n) { return n ? ' · 근무일 ' + n + '일 남음' : ' · 생산 날입니다'; })(a.ls.filter(function (q) { return q.x === m.p.x; })[0].n) : '')); });
        var hd = wk ? '📌 **' + o.n.replace(/에$/, '') + '(' + md(o.a) + '~' + md(Math.max(o.a, o.z - 3 * DAY)) + ') 챙기실 것**' : '', dw = String(a.dl || ''); if (wk && dw && dw !== DLWAIT9) { var dn = dw.match(/\*\*\d+\/\d+ 까지\*\*/g) || []; dw = dn.length ? '\n\n📎 곧 못 받게 되는 큰 첨부 ' + dn.length + '건(' + dn.map(function (x) { return x.replace(/\*|\s*까지/g, ''); }).filter(function (x, i, A) { return A.indexOf(x) === i; }).join(', ') + ' 까지)' : dw; }
        var top9 = !wk && !first && o.a <= t && a.f && a.ls[0] && a.f.x === a.ls[0].x && a.ls[0].n <= 2;   // 밀린 것보다 내일 생산에 걸린 것이 먼저다
        var out = wk ? hd : first ? '📌 **' + (o.a > t ? '' : o.n + ' ') + '가장 먼저 하실 것: ' + a.txt(first) + '**' + (a.of9 ? ' — **오늘 하세요.** ' + a.of9 + '입니다' : '') + (/연장 기안\(지난번/.test(first.x.ren || '') ? ' · "연장 기안 초안 써줘"' : '') + (first.x.kind === 'ship' && first.d === t ? ' — 나갔는지 확인하세요' : '') : top9 ? '📌 **' + o.n + ' 가장 먼저 하실 것: ' + a.txt(a.f) + '**' + (a.ls[0].n === 2 ? ' — 생산 전까지 근무일이 오늘을 넣어 2일입니다' : a.ls[0].n ? ' — 생산 전 마지막 근무일입니다' : lineDay9(o)) : '📌 **' + o.n + ' 하실 일**';
        var by9 = wk || o.a > t ? [] : M.map(function (m, i) { return m.p.x.bye && m.p.x.bye.now ? String(m.p.x.who || '').replace(/\s*님.*$/, '') + ' 님(' + (i + 1) + '번)' : ''; }).filter(Boolean); if (by9.length) out += '\n🧳 **오늘 떠나시는 분께 먼저 답:** ' + by9.join(', ');
        if (sh9.length) out += '\n🚢 **' + (o.real ? md(t) : '오늘') + ' 출하 약속:** ' + sh9.map(function (p) { return String(p.x.short).replace(/^.*?출하 약속: /, ''); }).join(', ') + ' — 나갔는지 확인하세요';
        out += wr.slice(0, 2).map(function (p) { return '\n⚖️ **' + a.txt(p).replace(/^(정할 것|고객께 알릴 것): /, '$1:** '); }).join('') + (pl.length ? '\n🏭 내 제품 생산: ' + pl.slice(0, 4).map(function (p) { return (p.x.sj || '').replace(/ 생산$/, '') + ' ' + md(p.d); }).join(', ') + ' (예정)' + prep9(pl, Math.max(o.a, t), t) : '');
        if (wk && first) out += '\n먼저: ' + a.txt(first); if (bf.length) out += '\n그 전에: ' + bf.map(a.txt).join(', ');
        if (soon.length) out += '\n\n**' + (wk ? (o.a <= t ? '이번 주에' : '그 주에') + ' 날짜가 걸린 것' : md(z - DAY) + ' 까지 하실 것') + '**\n' + soon.map(function (p) { return '- ' + a.txt(p) + (!wk && sysNew9(p, t) ? ' · ' + md(p.x.t) + ' 받음' : '') + covHelp9(p.x, 1, Math.max(o.a, t)); }).join('\n'); var e9 = wk ? M.filter(function (m) { return m.d < o.a; }).length : 0; if (e9) out += '\n\n**그 주가 되기 전에 끝내실 메일**\n' + L.slice(0, e9).join('\n'); if (L.length > e9) out += '\n\n**날짜가 가까운 메일**\n' + L.slice(e9).join('\n');
        out += dw + (a.ev && (a.ev.err || a.ev.L.length) ? '\n\n**그룹웨어 일정** ' + (a.ev.err ? '읽지 못했습니다' : wk && a.ev.L.length < 4 ? a.ev.L.join(' · ') : '\n' + a.ev.L.slice(0, 4).map(function (e) { return '- ' + e; }).join('\n')) : '') + (a.nw() ? '\n\n⚠️ 생산일은 앞선 메일의 날짜입니다. ' + a.nw() + ' 에 온 새 일정 메일을 열어 보세요.' : '');
        var left = function (A) { return A.filter(function (p) { return used.indexOf(p.x) < 0 && p.x.kind !== 'plan' && !a.isW(p); }).length; }, F = [['답하실 것', left(a.an)], ['확인하실 것', left(a.ck)], ['시스템 입력·맡은 일', left(a.now9)], ['다가오는 날짜', left(a.dat)]].filter(function (x) { return x[1]; }).map(function (x) { return x[0] + ' ' + x[1] + '건'; });
        return { t: out + '\n\n' + (F.length ? '"더 보여줘" — ' + F.join(', ') + (W.length ? ' · ' : '\n') : '') + (W.length ? '"1번 메일 써줘" — 초안 · "1번 했어" — 목록에서 빼기' : '메일과 결재 문서함에서 골랐습니다.'), W: W };
    }
    /** 그날이나 그 다음 날이 사전 조립 날이면 — 조립 날 아침에 생산일만 적혀 있었다 */
    function prep9(pl, d0, t) {
        var K = {}; pl.forEach(function (p) { var m = /사전 조립·검토 (\d+)\/(\d+)/.exec(p.x.line || ''); if (!m) return; var y = new Date(d0), d = +new Date(y.getFullYear(), m[1] - 1, +m[2]); if (d < d0 - 183 * DAY) d = +new Date(y.getFullYear() + 1, m[1] - 1, +m[2]); if (d >= d0 && d < d0 + 2 * DAY) (K[d] = K[d] || []).push(String(p.x.sj || '').replace(/ 생산$/, '')); });
        return Object.keys(K).map(Number).sort().map(function (d) { return ' · **' + (d === t ? '오늘' : md(d)) + ' 사전 조립: ' + K[d].join(', ') + '**'; }).join('');
    }
    /** 정할 것 — 고객에게 말한 출하일이 생산과 안 맞는 것 */
    function decTx9(r) { return r ? ' (' + md(r.t) + ' 회의에서 출하를 ' + md(r.ship) + ' 로 다시 알리기로 함)' : ''; }
    function shipWarn9(x) { var r9 = decShip(x.nm); if (r9 && r9.sure) return '고객께 알릴 것: 출하 ' + md(r9.ship) + ' 로 정함 — ' + x.nm + '. 고객 회의록에는 ' + md(x.due) + (r9.ship < x.pd ? ' · ⚠️ 생산 예정 ' + md(x.pd) + ' 보다 이릅니다' : '') + ' · 알리신 뒤 "출하일 알렸어"'; if (x.miss) return '정할 것: ' + md(x.due) + ' 출하 약속이 지났고 생산 예정은 ' + md(x.pd) + ' — ' + x.nm + '. 언제 나가는지 정해 고객께 알려야 합니다' + decTx9(decShip(x.nm)); return '정할 것: 고객에게 말한 출하 ' + md(x.due) + ' 가 생산 ' + md(x.pd) + (x.pd > x.due ? ' 보다 앞섬' : ' 과 맞는지 확인') + ' — ' + x.nm + decTx9(decShip(x.nm)); }
    /** "(기한 12/31)" 이 이미 지났으면 그렇게 적는다 — 해를 안 적은 날짜라 오늘에서 가까운 해로 본다 */
    function pastDue9(s, t) { return s.replace(/\(기한 (\d{1,2})\/(\d{1,2})\)/, function (z, a, b) { var y = new Date(t).getFullYear(), d = +new Date(y, a - 1, +b); if (d - t > 183 * DAY) d = +new Date(y - 1, a - 1, +b); return d < t && t - d < 183 * DAY ? '(기한 ' + a + '/' + b + ', 지났습니다)' : z; }); }
    function dutySay(I, o, now, ev, trip, dl, off) {
        var t = new Date(now); t.setHours(0, 0, 0, 0); t = +t; var W = [], nw = '', X = I.filter(function (x) { return x.kind !== 'mate'; }).map(function (x) { return { x: x, d: dutyDue(x, now) }; });
        var isW = function (p) { return p.x.kind === 'ship' && p.x.warn && p.x.pd && (p.x.miss || p.d >= t); }, txt = function (p) { if (isW(p)) return shipWarn9(p.x); var s = pastDue9(String(p.x.short || ''), t).replace(/ \((\d+\/\d+) 새 일정 메일 확인\)/, function (z, a) { nw = a; return ''; }).replace(/까지\s*\d+일\s*남\S*/, ''), k = p.x.kind; if (k === 'reply') s = askBit9(p.x, s); return s + (k === 'due' && /^팀 자료/.test(s) ? deckTip(p.x.sj) : k === 'sys' ? p.x.ren || '' : k === 'dec' ? ' · ' + md(p.x.t) + ' 적음' + (p.x.nd ? ' · 기한 안 정함' : '') : k === 'boss' ? (p.x.form ? '' : bidSay9(p.x)) : k === 'reply' ? ' · ' + (p.d ? md(p.d) + ' 마감 · ' : '') + md(p.x.t) + ' 받음' + byeTx9(p.x.bye) + (p.boss ? ' · 팀장님이 맡기신 일' : '') + asmWhen9(p.x, t) : k === 'nudge' && !(CARD9.get(p.x) || {}).arr9 ? ' · ' + md(p.x.t) + (heWrote(CARD9.get(p.x)) ? ' 메일' : ' 부탁') + asmWhen9(p.x, t) : ''); };
        var isA = function (p) { return /^(boss|reply)$/.test(p.x.kind) || (/^(due|list)$/.test(p.x.kind) && !p.d); }, isB = function (p) { return /^(apv|nudge)$/.test(p.x.kind); }, inn = function (p) { return p.d && p.d >= o.a && p.d < o.z; }, day = o.k === 'day' || o.k === 'till';
        var now9 = X.filter(function (p) { return p.x.kind === 'turn' || p.x.kind === 'sys' || p.x.kind === 'cover' || p.x.kind === 'dec' ? !(p.d && !day && p.d >= o.a && o.a > t) : (p.x.kind === 'due' || p.x.kind === 'list') && p.d && p.d < (day ? o.z : o.a); }).sort(function (a, b) { return (a.x.kind === 'turn' ? 0 : a.d || 8e15) - (b.x.kind === 'turn' ? 0 : b.d || 8e15); });
        var dat = X.filter(function (p) { return now9.indexOf(p) < 0 && !isB(p) && p.d && (isW(p) || (o.k === 'day' ? p.d >= t && p.d < t + 14 * DAY : inn(p))); }).sort(function (a, b) { return isW(b) - isW(a) || a.d - b.d; }), an = X.filter(function (p) { return isA(p) && dat.indexOf(p) < 0 || isA(p) && day; }), ck = X.filter(isB).sort(function (a, b) { var z = function (p) { return p.x.at || (/문서 정리/.test(p.x.short || '') ? 9.1e15 : 9e15); }; return z(a) - z(b); }); if (day) dat = dat.filter(function (p) { return !isA(p); }); an = dutyAns(an, o.real || now);
        var grp = function (h, L, n, num) { if (!L.length) return ''; return '\n\n**' + h + '** ' + L.length + '건\n' + L.slice(0, n).map(function (p) { if (!num) { var c0 = CARD9.get(p.x), i0 = c0 ? W.indexOf(c0) : -1; return (i0 < 0 ? '- ' : (i0 + 1) + '. ') + txt(p) + covHelp9(p.x); } var c = CARD9.get(p.x); if (!c || !emails(c.to).length) return '- ' + txt(p); var ix = W.indexOf(c); if (ix < 0) ix = W.push(c) - 1; return (ix + 1) + '. ' + txt(p); }).join('\n') + (L.length > n ? (RS.push({ h: h, L: L.slice(n).map(function (p) { return { t: txt(p), x: p.x }; }) }), '\n- 그 밖에 ' + (L.length - n) + '건') : ''); }, RS = [];
        var ls = day && o.a <= t ? lineStop(ck, now, off) : [], nx = day && o.a <= t ? now9.filter(function (p) { return p.d && p.d < t + 2 * DAY && p.x.kind !== 'cover'; })[0] : null, wf = o.k === 'week' ? now9.concat(dat).filter(function (p) { return p.d && (p.d >= o.a || o.a <= t) && p.d < o.z && !/^(cover|plan|ship)$/.test(p.x.kind) && !isA(p); }).sort(function (a, b) { return a.d - b.d; })[0] : null, f = (ls[0] && (ls[0].n === 0 || ls[0].n <= 2 && nx && (nx.d < t || PERS9.test(nx.x.short || ''))) ? null : nx) || ls[0] || wf || (day ? dat.filter(function (p) { return p.x.kind === 'plan' && p.d >= t && p.d < t + DAY; })[0] : null) || now9.filter(function (p) { return p.x.kind !== 'cover'; })[0] || dat[0] || now9[0] || an[0] || ck[0], of9 = day && f && f.d ? offBy(off, f.d, now) : '', out = f ? '📌 **' + (o.a > t ? '' : o.n + ' ') + '가장 먼저 하실 것: ' + txt(f) + '**' + (of9 ? ' — **오늘 하세요.** ' + of9 + '입니다' : '') + (ls.length && !ls[0].n ? lineDay9(o) : ls.length ? (f.x !== ls[0].x ? '\n그다음: **' + txt(ls[0]) + '**' : '') + ' — 생산 전날까지 근무일이 오늘을 넣어 ' + ls[0].n + '일입니다' : '') : '📌 **' + o.n + ' 하실 일은 메일·결재 문서함에서 못 찾았습니다**';
        if (day || o.a <= t + 5 * DAY) out += offSay(o.bye ? (off || []).filter(function (z) { return z.d > t; }) : off, X, now, of9 ? f : null);
        if (o.k === 'trip') out += '\n\n' + (trip ? '메일에 적으신 출장은 ' + md(trip.a) + '~' + md(trip.b) + ' 입니다. 그 전에 하실 것입니다.' : '본인 출장은 메일에서 못 찾았습니다. 앞으로 2주 안에 하실 것으로 골랐습니다.');
        dat.forEach(function (p) { if (p.x.kind === 'plan') txt(p); });   // 새 일정 메일이 있는지 먼저 알아 둔다
        var sh = o.k === 'day' || o.k === 'week' ? dutyShort({ f: f, of9: of9, ls: ls, now9: now9, dat: dat, an: an, ck: ck, isW: isW, txt: txt, t: t, o: o, off: off, dl: dl, ev: ev, nw: function () { return nw; } }) : null;
        if (sh && o.bye) sh = byeSay({ o: o, t: t, now9: now9, dat: dat, an: an, ck: ck, isW: isW, txt: txt, dl: dl, off: off });
        if (sh) W = sh.W.slice();   // 첫 화면의 번호를 전체 답에서도 그대로 — 새로 나오는 것은 그 뒤 번호
        var g1 = grp(day || o.a <= t ? '바로 하실 것' : '그 전에 하실 것', now9, 5), g2 = grp(o.k === 'day' ? '다가오는 날짜' : o.k === 'trip' ? '날짜가 걸린 것' : '그때 날짜가 걸린 것', dat, o.k === 'week' ? 7 : 4);
        out += (day || o.k === 'trip' ? g1 + g2 : g2 + g1) + (dl || '') + grp('답하실 것', an, 6, 1) + grp('답이나 결재를 확인하실 것', ck, 4, 1);
        if (ev) out += '\n\n**그룹웨어 일정** ' + (ev.err ? '읽지 못했습니다' : ev.L.length ? '\n' + ev.L.slice(0, 5).map(function (e) { return '- ' + e; }).join('\n') : '없습니다');
        return { s: sh && sh.t, sW: sh && sh.W, t: out + (nw ? '\n\n⚠️ 생산일은 앞선 메일의 날짜입니다. ' + nw + ' 에 온 새 일정 메일은 날짜를 읽지 못했으니 열어 보세요.' : '') + '\n\n' + (W.length ? '"1번 메일 써줘" 라고 하시면 초안까지 만듭니다. ' : '') + '메일과 결재 문서함에서 골랐고, 간트의 계획 날짜는 넣지 않았습니다.', W: W, more: RS };
    }
    /* 📣 "S&OP 회의에서 말할 거 정리해줘"(2026-12-30) — AI 가 묵은 수량 이야기를 앞에 놓고, 고객에게 말한 출하일보다 생산이 늦은 것을 빠뜨렸다.
       생산·출하 회의에 필요한 것은 할 일 목록이 이미 안다: 어긋난 출하 → 생산 전에 끝나야 할 것 → 내 제품 생산 → 날짜가 맞는 출하 */
    /* 📣 회의에서 할 말 다음 — "일정 안 맞는 거 있어"·"생산에 물어볼 거 정리해줘"(2026-12-31). 앞 답을 버리고 다른 고객의 옛 메일이나 간트의 지난 줄을 섞어 냈다. 앞 답의 재료로만 답한다(AI 0회) */
    var SOP9 = null;
    /** 순수 함수 */
    function sopAsk(q, live) { q = String(q || '').trim(); if (!live || !q || q.length > 45 || /\d{6}|#G/.test(q)) return ''; if (/메일/.test(q) && /써|작성|만들|초안/.test(q) && !/고객|영업/.test(q)) return 'mail'; if (/생산|공장|현장/.test(q) && /물어|여쭐|여쭤|확인할|확인해야/.test(q)) return 'ask'; if (/안\s*맞|어긋|틀어|늦(는|어|은)/.test(q) && /일정|날짜|출하|제품|거|것/.test(q) && !/BOM|자재|사양/i.test(q)) return 'bad'; return /(하나|한\s*가지|짧게|제일|가장)/.test(q) && /말|중요|급|먼저/.test(q) ? 'one' : ''; }
    function sopQ(q) { var z = (window._ganttQaHistory || []).slice(-1)[0]; return sopAsk(q, !!(SOP9 && z === SOP9.msg && Date.now() - SOP9.at < 36e5)); }
    /** 순수 함수 — 생산에 물을 것 [글] */
    function sopQs(I) {
        var S = I.filter(function (x) { return x.kind === 'ship'; }), L = S.filter(function (x) { return x.warn; }).map(function (x) { return x.nm + ': 고객께 ' + md(x.due) + ' 출하로 말씀드렸는데 ' + (x.pd ? '생산 예정이 ' + md(x.pd) + ' 입니다. 생산을 당길 수 있는지, 일부라도 먼저 낼 수 있는지, 가장 빠른 출하일이 언제인지' : '생산 날짜가 안 보입니다. 언제 만들어 언제 나갈 수 있는지'); });
        S.filter(function (x) { return !x.warn && /생산 예정일은 지났/.test(x.line); }).forEach(function (x) { L.push(x.nm + ': 먼저 만드는 수량을 계획대로 다 만들었는지, ' + md(x.due) + ' 에 나갈 수 있는지'); });
        I.filter(function (x) { return x.kind === 'apv' && /생산 전 확인/.test(x.short || ''); }).forEach(function (x) { L.push(cut(String(x.sj), 90) + ': 결재가 아직 안 끝났습니다. ' + (x.at ? md(x.at) + ' 생산에 ' : '생산에 ') + '바뀐 부품이 들어가는지, 결재 전이면 어떻게 하는지'); });
        I.filter(function (x) { return x.kind === 'plan' && /이 제품이 없습니다/.test(x.line); }).forEach(function (x) { L.push(String(x.sj).replace(/ 생산$/, '') + ': 새 일정 메일에 빠져 있습니다. ' + (x.say ? x.say + ' 생산이 그대로인지' : '언제 만드는지')); }); return L;
    }
    function sopSay(I, k) {
        var S = I.filter(function (x) { return x.kind === 'ship'; }), B = S.filter(function (x) { return x.warn; }), F = S.filter(function (x) { return !x.warn; }), Q9 = sopQs(I), W = I.filter(function (x) { return x.kind === 'plan' && x.who; }).map(function (x) { return x.who; }).filter(function (w, i, a) { return a.indexOf(w) === i; });
        if (k === 'bad') return '📅 **' + (B.length ? '고객께 말한 출하일과 생산이 안 맞는 것은 ' + B.length + '건입니다' : '고객께 말한 출하일과 생산이 안 맞는 것은 없습니다') + '**' + B.map(function (x) { return '\n- ' + x.nm + ': 고객께 **' + md(x.due) + '** 출하, ' + (x.pd ? '생산은 **' + md(x.pd) + '** 부터' : '생산 날짜 모름'); }).join('') + (F.length ? '\n\n날짜가 맞는 출하 ' + F.length + '건: ' + F.map(function (x) { return x.nm + ' ' + md(x.due); }).join(', ') : '') + '\n\n고객 회의록에 적힌 출하와 생산 일정 메일만 견줬습니다. 이어서 "생산에 물어볼 거 정리해줘".';
        if (k === 'one') return '📣 **하나만 말씀하신다면**\n"' + (B[0] ? B[0].nm.replace(/\s*5\d{5}/, '') + ' 출하를 고객께 ' + md(B[0].due) + ' 로 말씀드렸는데 생산이 ' + (B[0].pd ? md(B[0].pd) + ' 부터입니다' : '아직 안 보입니다') + '. 오늘 출하일을 정해 주시면 좋겠습니다.' : Q9[0] ? Q9[0] + ' 확인 부탁드립니다.' : '제 제품은 말씀드릴 어긋난 일정이 없습니다.') + '"';
        return '🏭 **생산에 물어볼 것 ' + Q9.length + '가지**' + (W.length ? ' — ' + W.map(hon).join(', ') + '께' : '') + '\n' + (Q9.map(function (x, i) { return (i + 1) + '. ' + x; }).join('\n') || '물어볼 것을 못 찾았습니다.') + '\n\n이어서 "메일 써줘" 라고 하시면 이 내용으로 초안을 씁니다.';
    }
    async function sop(q0, k) {
        push('user', q0); var o = SOP9, end = function (t) { say(t); o.at = Date.now(); o.msg = SAID; return true; }; if (k !== 'mail') return end(sopSay(o.I, k)); var pk = null; try { await todo({ max: 80, ms: 60000 }); pk = await TODO9.p; } catch (e) { pk = null; } var G = pk && pk.G, Q9 = sopQs(o.I), w = (o.I.filter(function (x) { return x.kind === 'plan' && x.who; })[0] || {}).who || '', to = G && w ? mailOf(G, w) : ''; if (!Q9.length) return end('🏭 생산에 물어볼 것을 못 찾아 글을 만들지 않았습니다.');
        return draft9(o, to, '[확인 요청] 제 제품 생산과 출하 일정', '안녕하십니까 ' + ((G && G.my) || '') + ' 입니다.' + (w ? '\n' + hon(w) + ' !' : '') + '\n생산과 출하 일정 확인 부탁드립니다.\n\n' + Q9.map(function (x, i) { return (i + 1) + '. ' + x; }).join('\n') + '\n\n확인되는 것부터 회신해 주시기 바랍니다.\n수고하십시요.', '생산에 여쭐');
    }
    /* 📥 새 개발이 시작될 때(2026-12-31) — "개발의뢰서 왔는데 뭐부터" 에 열린 프로젝트의 옛 의뢰서 칸 이름만 늘어놓았다. 결재함의 개발 의뢰서와 발의서, 앱의 지난 프로젝트를 읽기만 한다.
       의뢰서에 적힌 값과 앱이 고른 것(비슷한 제품·부를 분·걸린 날)을 나눠 적는다. 새 프로젝트 마법사와 개발발의서 화면은 있는 것을 연다. AI 0회 */
    /* 🔩 단종 알림 뒤의 일 — 우리 제품에 드는지, 몇 개 주문할지, 바꾸려면, 고객께 알렸는지, 구매팀 회신. 목록은 js/149 가 보이고 그 뒤 이어 묻는 말만 여기서 받는다. AI 0회 (2026-12-31) */
    var EOL9 = null, EOLP = {};
    /** 순수 함수 — 단종 목록 또는 그 답 바로 뒤의 말 → 'use' | 'qty' | 'alt' | 'cust' | 'mail' | 'sal' | '' */
    function eolAsk(q, live) {
        q = String(q || '').trim(); if (q.length > 45 || /#G|\d\s*번(?!호)/.test(q)) return ''; if (/메일|회신|답장/.test(q) && /(써|작성|만들|초안)/.test(q)) return /고객/.test(q) ? '' : /영업/.test(q) ? 'sal' : /구매|회신|답장/.test(q) ? 'mail' : '';
        if (/메일/.test(q)) return ''; if (/고객|거래선/.test(q)) return /(알렸|알려|말했|말씀|통보|안내했|안내\s*(나|됐|돼|는)|얘기했|답\s*(왔|은|이|있)|뭐래|아나|알고)/.test(q) ? 'cust' : '';
        if (/(몇\s*개|수량|얼마나|소요)/.test(q) && /(주문|발주|사야|사\s*둬|사\s*놔|필요|확보|소요|구매)/.test(q) || /언제까지/.test(q) && /(주문|발주|사야|답|회신)/.test(q)) return 'qty';
        if (/(대체|바꾸|바꿀|바꿔|교체|전환)/.test(q) && (/(뭐|뭘|무엇|어떻게|순서|절차|할\s*일)/.test(q) && /(바꾸|바꿀|바꿔|교체|전환|쓰려|쓸려|적용|가려)/.test(q) || live)) return 'alt';
        if (/(들어가|들어간|쓰는|쓰이|쓰나|써\?|해당|걸리|걸려|영향)/.test(q) && /(있|없|돼|되|뭐|거|것|나|\?)/.test(q) && (/[A-Za-z]{1,}\s?\d|[A-Za-z]{3,}|[1-4]\d{5}|5\d{5}/.test(q) || /(내|우리|제|저희)\s*(거|것|제품|프로젝트|모델)/.test(q))) return 'use'; return '';
    }
    function eolQ(q) { var z = (window._ganttQaHistory || []).slice(-1)[0], l = !!(EOL9 && z && z === EOL9.msg && Date.now() - EOL9.at < 36e5); return l || (window._qaEolDocL9 || []).length && z && /^\s*🔖 📋 \*\*구매팀이 결재로 알린 단종/.test(String(z.text || '')) ? eolAsk(q, l) || eolAsk(normQ9(q), l) : ''; }
    /** 순수 함수 — 부품표 줄에서 그 자재가 한 대에 몇 개인지. 위 단계의 수량까지 곱하고 여러 곳이면 더한다. 차례가 풀린 부품표면 모른다(-1) */
    function eolPer(rows, code, ok) {
        var P9 = [], n = 0, hit = 0; (rows || []).forEach(function (r) { var l = +r._level || 1, m = parseFloat(String(r.MENGE).replace(/,/g, '')) || 0; P9[l] = m; P9.length = l + 1; if (String(r.IDNRK || '').replace(/^0+/, '') !== code) return; hit = 1; var v = 1; for (var i = 1; i <= l; i++) v *= P9[i] === undefined ? NaN : P9[i]; n += v; }); return !hit ? 0 : ok === false || !(n > 0) ? -1 : Math.round(n * 1000) / 1000;
    }
    /** 순수 함수 — 결재 본문에 적힌 업무 절차 → [{ s, who }] */
    function eolProc(tx) { var m = /업무\s*절차\s*[:：]\s*([\s\S]+?)(?:■|※|$)/.exec(String(tx || '').replace(/\s+/g, ' ')); return m ? m[1].split(/\s*→\s*/).map(function (z) { var w = /\(([^()]*(?:팀|영업|공급사)[^()]*)\)\s*$/.exec(z.trim()); return { s: (w ? z.trim().slice(0, w.index) : z).trim(), who: w ? w[1].trim() : '' }; }).filter(function (z) { return z.s; }) : []; }
    /** 순수 함수 — 부품 이름에서 메일과 맞댈 만한 품번만 */
    function eolTok(s) { return (String(s || '').toUpperCase().match(/[A-Z0-9][A-Z0-9\-]{5,}/g) || []).filter(function (w, i, a) { return /[A-Z]/.test(w) && /\d/.test(w) && !/^\d+X\d+/.test(w) && a.indexOf(w) === i; }); }
    /** 순수 함수 — 결재의 대체품 이름과 메일의 이름이 한 글자만 다른 짝 [[결재, 메일]] */
    function eolNear(A, L) { var one = function (a, b) { if (a.length > b.length) return one(b, a); if (b.length !== a.length + 1) return false; for (var i = 0; i < b.length; i++) if (b.slice(0, i) + b.slice(i + 1) === a) return true; return false; }, O = []; A.forEach(function (a) { if (L.indexOf(a) >= 0) return; var h = L.filter(function (b) { return one(a, b); })[0]; if (h) O.push([a, h]); }); return O; }
    /** 순수 함수 — 우리 회사가 바깥으로 보낸 글 가운데 그 부품이 적힌 것과 그 뒤 온 답. M = [{t, se, to, sj, b}] */
    function eolCust(M, K, mk) {
        var out = function (s) { return emails(s).filter(function (e) { return !/@kortek\./.test(e); }); }, dm = function (e) { return e.split('@')[1] || ''; }, bad = String(mk || '').toLowerCase().match(/[a-z]{3,}/g) || [], has = function (x) { var z = (x.sj + ' ' + x.b).toUpperCase(); return K.some(function (k) { return z.indexOf(k) >= 0; }); }, bare = function (s) { return String(s).replace(/^((re|fw|fwd|답장|전달)\s*:\s*)+/i, '').trim().toLowerCase(); }, S = {};
        var A = M.filter(function (x) { var e = out(x.to).filter(function (z) { return !bad.some(function (b) { return dm(z).indexOf(b) >= 0; }); }), k = Math.round(x.t / 6e4) + '|' + bare(x.sj); if (!e.length || out(x.se).length || !has(x) || !/EOL|단종|LTB|last\s*time|discontinu/i.test(x.sj + ' ' + x.b) || S[k]) return false; S[k] = 1; return true; }).sort(function (a, b) { return a.t - b.t; });
        return A.map(function (x) { var D = out(x.to).map(dm); return { x: x, to: out(x.to)[0], re: M.filter(function (y) { return y.t > x.t && out(y.se).some(function (e) { return D.indexOf(dm(e)) >= 0; }) && (has(y) || bare(y.sj) === bare(x.sj)); }).sort(function (a, b) { return a.t - b.t; })[0] || null, L: (String(x.b).match(/\d{1,2}\)\s+[^#()\n]{4,70}?\s*\(#[^)\n]*\)/g) || []).map(function (z) { return z.replace(/^\d+\)\s+/, '').replace(/\s+/g, ' '); }) }; });
    }
    function eolYmd(t) { var d = new Date(t); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
    function eolNum(n) { return String(Math.round(n * 100) / 100).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
    function eolNm(r) { return r.c + ' ' + (r.tk[0] || cut(r.nm, 30)); }
    async function eolGet(q, k) {
        var D = (window._qaEolDocL9 || []).length ? window._qaEolDocL9 : await window._qaEolDocs9(), got = await Promise.all([todo({ max: 80, ms: 60000 }), window._qaPlanTbl9()]), pk = await TODO9.p, G = pk.G, PT = (got[1] || {}).R || {}, own9 = myNos(G), now = Date.now(), W = shipWords(G), B = {}, vol = {};
        (G.S || []).forEach(function (s) { var td = (s.open ? window.tabData : s.td) || {}, b = td.bomByUnit || {}, f = String(s.file || '').replace(/\.json$/, ''); vol[f] = String((td.summary || {}).volume || '').trim(); Object.keys(b).forEach(function (u) { var x = b[u] || {}, n = String(x.material || '').replace(/^0+/, ''); if (n && (x.rows || []).length > ((B[n] || {}).rows || []).length) B[n] = { no: n, u: u, f: f, rows: x.rows, ok: x.hierarchyOk, at: +new Date(x.fetchedAt) || 0 }; }); });
        var R = D.map(function (r) { var c = (/\d{6}/.exec(r.cd) || [''])[0]; return Object.assign({}, r, { c: c, tk: eolTok(r.nm), in9: c ? Object.keys(B).map(function (n) { var p = eolPer(B[n].rows, c, B[n].ok); if (!p) return null; var x = PT[n], D9 = x ? pawaDays(x, now) : [], w = pk.plan.filter(function (z) { return z.no.indexOf(n) >= 0; })[0] || {}; return { no: n, u: B[n].u, f: B[n].f, mine: !!own9[n], n: p, at: B[n].at, nm: x ? String(x.name || '').trim() : '', qty: x ? +x.n || 0 : 0, D: D9, say: w.say || (x && !D9.length ? String(x.prod || '') : ''), old: !!(x && x.old) }; }).filter(Boolean) : [] }); });
        var U = String(normQ9(q)).toLowerCase().match(/[a-z][a-z0-9.\-]*(?:\s?\d[\d.]*)?/g) || [], F = [], ask = /(내|우리|제|저희)\s*(거|것|제품|프로젝트|모델)/.test(q), P9 = R, nos = String(q).match(/(?<!\d)5\d{5}(?!\d)/g) || [], cd = R.filter(function (r) { return r.c && q.indexOf(r.c) >= 0 || r.tk.some(function (t) { return t.length > 6 && q.toUpperCase().indexOf(t) >= 0; }); });
        Object.keys(W).forEach(function (w) { if (U.some(function (u) { return u === w || u.replace(/\s/g, '') === w; })) W[w].f.forEach(function (f) { f = f.replace(/\.json$/, ''); if (F.indexOf(f) < 0) F.push(f); }); }); if (nos.length) Object.keys(B).forEach(function (n) { if (nos.indexOf(n) >= 0 && F.indexOf(B[n].f) < 0) F.push(B[n].f); });
        var o = { G: G, R: R, B: B, vol: vol, F: F, ask: ask, q: q, pick: null, bad: D.bad || 0 }, inF = function (r) { return r.in9.filter(function (z) { return F.length ? F.indexOf(z.f) >= 0 : ask ? z.mine : true; }); };
        if (k === 'use') { o.pick = F.length || ask ? R.map(function (r) { return Object.assign({}, r, { in9: inF(r) }); }).filter(function (r) { return r.in9.length || F.some(function (f) { return r.use.indexOf(f) >= 0; }); }) : null; o.ml = F.length ? R.filter(function (r) { return !inF(r).length && F.some(function (f) { return r.ml.indexOf(f) >= 0; }); }) : []; }
        else o.pick = cd.length ? cd : EOL9 && EOL9.pick && EOL9.pick.length ? EOL9.pick.map(function (r) { return Object.assign({}, R.filter(function (z) { return z.cd === r.cd && z.at === r.at; })[0] || r); }) : R.filter(function (r) { return r.in9.some(function (z) { return z.mine; }) && r.lbo >= t00(); });
        if (o.pick && o.pick.length === 1 && k !== 'use') { var r1 = o.pick[0], all = [].concat.apply([], Object.keys(G.T).map(function (z) { return G.T[z]; })); o.C = eolCust(all, r1.tk.filter(function (t) { return t.length > 6; }).concat(r1.c || []), r1.mk); var two = await Promise.all([eolDoc(r1), k === 'qty' ? eolPo(r1) : null]); o.doc = two[0]; o.po = two[1]; o.near = o.C.length ? eolNear(eolTok(r1.alt), eolTok(o.C[0].x.b)) : []; }
        return o;
    }
    async function eolDoc(r) {
        if (EOLP[r.at]) return EOLP[r.at]; try { var j = await (await fetch('http://127.0.0.1:5000/gw/approval/doclist?box=all&searchtype=title&duration=all&limit=40&keyword=EOL')).json(), d = ((j && j.docs) || []).filter(function (x) { return +new Date(x.draftedAt) === r.at; })[0]; if (!d) return null; var b = await (await fetch('http://127.0.0.1:5000/gw/approval/body-html?docId=' + d.id)).json(), e = new DOMParser().parseFromString(b.html || '', 'text/html'); e.querySelectorAll('script,style').forEach(function (x) { x.remove(); }); var P9 = eolProc(e.body.textContent); return EOLP[r.at] = { id: d.id, title: d.title, st: d.status || '', by: d.drafterName || r.by, proc: P9 }; } catch (e) { return null; }
    }
    /** 순수 함수 — 특별 발주 품의의 표에서 그 자재의 수량 글자 */
    function eolPoQty(R, code) { var H = null, o = ''; (R || []).forEach(function (r) { if (r.some(function (c) { return /^자재(\s*코드)?$/.test(c); }) && r.some(function (c) { return /수량/.test(c); })) { H = r; return; } if (!H || o || !r.some(function (c) { return c.replace(/^0+/, '') === code; })) return; var i = H.findIndex(function (c) { return /수량/.test(c); }); if (/\d/.test(r[i] || '')) o = r[i]; }); return o; }
    async function eolPo(r) {
        if (!r.c) return null; try { var j = await (await fetch('http://127.0.0.1:5000/gw/approval/doclist?box=all&searchtype=title&duration=all&limit=40&keyword=' + encodeURIComponent('Special PO'))).json(), D = ((j && j.docs) || []).filter(function (d) { return +new Date(d.draftedAt) >= r.at - DAY && !/반려|취소/.test(d.status || ''); }).slice(0, 8), O = await Promise.all(D.map(async function (d) { var b = await (await fetch('http://127.0.0.1:5000/gw/approval/body-html?docId=' + d.id)).json(), e = new DOMParser().parseFromString(b.html || '', 'text/html'), n = eolPoQty([].slice.call(e.querySelectorAll('tr')).filter(function (x) { return !x.querySelector('tr'); }).map(function (x) { return [].slice.call(x.children).map(function (c) { return c.textContent.replace(/\s+/g, ' ').trim(); }); }), r.c); return n ? { n: n, t: +new Date(d.draftedAt), by: d.drafterName || '', st: d.status || '' } : null; })); return O.filter(Boolean)[0] || { none: 1 }; } catch (e) { return null; }
    }
    function eolWhen(z) { return z.D.length ? z.D.map(pawaRg).join(', ') : z.say || ''; }
    /** 순수 함수 — 그 부품을 쓰는 제품 한 줄 */
    function eolLine(z) { var w = eolWhen(z); return '- **' + z.no + '**' + (z.nm ? ' ' + z.nm : ' ' + z.u) + ' — ' + (z.n > 0 ? '한 대에 **' + eolNum(z.n) + '개**' : '들어가지만 부품표 차례가 풀려 한 대에 몇 개인지 셀 수 없습니다') + (z.at ? ' (' + md(z.at) + ' 저장 부품표)' : '') + (z.qty && z.n > 0 ? '\n   - 지금 보이는 생산: ' + (w ? w + ' ' : '') + eolNum(z.qty) + '대 → **' + eolNum(z.qty * z.n) + '개**' + (z.old ? ' (새 일정표에는 없고 지난 일정표 기준)' : '') : '\n   - 생산 일정표에서 만들 대수를 못 찾았습니다'); }
    function eolSay(k, o, now) {
        var r = o.pick && o.pick[0], tail = '\n\n이어서 ', due = function (x) { return !x.lbo ? '기한을 못 읽음' : eolYmd(x.lbo) + (x.lbo < now ? ' (지남)' : ''); }, altT = function (x) { return /^(없음|-|)$/.test(x.alt || '') ? '없음' : x.alt; };
        if (k === 'use') {
            if (!o.pick) return '🔎 **말씀하신 제품을 앱 프로젝트에서 못 찾았습니다**\n\n제품 번호(5로 시작하는 6자리)나 프로젝트 이름으로 다시 말씀해 주세요.'; var nm = o.F.length ? o.F.join(', ') : '내 프로젝트', cn9 = Object.keys(o.B).filter(function (n) { return o.F.indexOf(o.B[n].f) >= 0; }), thin = cn9.filter(function (n) { return !(o.B[n].rows || []).some(function (x) { return +x._level > 1; }); }), chk = cn9.map(function (n) { return n + ' ' + o.B[n].u; });
            return '🔩 **' + (o.pick.length ? nm + '에 들어가는 단종 부품은 ' + o.pick.length + '가지입니다' : nm + '에서는 못 찾았습니다') + '**' + (o.pick.length ? '\n\n' : '') + o.pick.map(function (x) { return '**' + eolNm(x) + '** · 마지막 주문 ' + due(x) + ' · 제안된 대체품 ' + altT(x) + '\n' + (x.in9.length ? x.in9.map(eolLine).join('\n') : '- 프로젝트 자료에는 적혀 있지만 부품표에서는 못 찾았습니다'); }).join('\n\n') + (o.ml && o.ml.length ? '\n\n메일에만 이름이 나온 것: ' + o.ml.map(eolNm).join(', ') : '') + '\n\n' + (chk.length ? '맞대 본 부품표: ' + chk.join(', ') + '. ' : '') + (o.pick.length && chk.length > o.pick[0].in9.length ? '여기 줄이 없는 모델에는 안 들어갑니다. ' : '') + '저장한 뒤 바뀌었을 수 있습니다.' + (thin.length ? '\n\n⚠️ ' + thin.join(', ') + ' 부품표는 맨 위 단계만 저장돼 있어 보드 안의 IC 같은 부품은 확인하지 못했습니다. BOM 화면에서 다단계로 다시 받으면 볼 수 있습니다.' : o.F.length && !chk.length ? '\n\n⚠️ 이 프로젝트는 저장된 부품표가 없어 확인하지 못했습니다.' : '') + (o.pick.length ? tail + '"언제까지 몇 개 주문해야 돼", "고객한테는 알렸어"도 됩니다.' : '');
        }
        if (!o.pick || o.pick.length !== 1) { var L = o.pick && o.pick.length ? o.pick : o.R.filter(function (x) { return x.lbo >= now; }); return '❓ **어느 부품인가요?**\n\n' + (L.length ? L.map(function (x) { return '- **' + eolNm(x) + '** · 마지막 주문 ' + due(x); }).join('\n') : '마지막 주문 기한이 남은 부품이 없습니다.') + '\n\n자재 번호 6자리를 붙여 다시 말씀해 주세요.' + (L[0] ? ' 예: "' + L[0].c + ' ' + (k === 'qty' ? '몇 개 주문해야 돼' : k === 'alt' ? '대체품으로 바꾸려면 뭐 해야 돼' : k === 'cust' ? '고객한테 알렸어' : '구매에 회신 메일 써줘') + '"' : ''); }
        var past = r.lbo && r.lbo < now, C = o.C[0], mc = r.in9.filter(function (z) { return z.n > 0 && z.qty; }), sum = mc.reduce(function (a, z) { return a + z.n * z.qty; }, 0);
        if (k === 'qty') { var V = r.in9.map(function (z) { return z.f; }).filter(function (f, i, a) { return a.indexOf(f) === i && o.vol[f]; }); return '📦 **' + eolNm(r) + ' — ' + (o.po && o.po.n ? '특별 발주 품의에 이미 ' + o.po.n + ' 로 올라갔습니다' + (past ? '. 마지막 주문 기한은 지났습니다' : '') : past ? '마지막 주문 기한 ' + eolYmd(r.lbo) + ' 이 지났습니다. 주문이 들어갔는지 구매팀에 먼저 확인하세요' : due(r) + (r.lbo ? '까지입니다. 몇 개인지는 아직 정할 수 없습니다' : '')) + '**\n\n' + (o.po && o.po.n ? eolYmd(o.po.t) + ' ' + o.po.by + ' 님이 올린 품의(' + o.po.st + ')의 표에 적힌 수량입니다. 실제로 주문했는지는 구매팀에 확인하세요.\n\n' : o.po && o.po.none ? '이 부품의 특별 발주 품의는 아직 안 보입니다.\n\n' : '') + (r.in9.length ? '**앱에서 셀 수 있는 것**\n' + r.in9.map(eolLine).join('\n') : '저장된 부품표에서 이 부품을 쓰는 제품을 못 찾아 셀 수 있는 것이 없습니다.') + (r.lts ? '\n\n입고는 ' + eolYmd(r.lts) + ' 까지입니다.' : '') + (o.po && o.po.n ? '\n\n**모자라는지 보려면 더 있어야 하는 것**' : '\n\n**정하려면 더 있어야 하는 것**') + '\n- 영업: 단종 뒤까지 만들 대수와 수리용으로 남길 양\n- 구매팀: 지금 재고와 이미 주문한 수' + (C && C.L.length ? '\n- 이 부품을 쓰는 다른 제품의 대당 수량. ' + md(C.x.t) + ' 고객께 보낸 글에는 ' + C.L.length + '가지가 적혀 있습니다' : '\n- 이 부품을 쓰는 다른 제품(SAP 사용처)') + (V.length ? '\n\n프로젝트 개요에 "' + V.map(function (f) { return cut(o.vol[f], 50); }).join('", "') + '" 라고 적혀 있지만 어느 모델 몫인지 없어 셈에 넣지 않았습니다.' : '') + tail + '"영업에 앞으로 만들 대수 물어보는 메일 써줘", "구매에 회신 메일 써줘"도 됩니다.'; }
        if (k === 'alt') { var P9 = (o.doc && o.doc.proc) || [], mi = P9.filter(function (z) { return /개발/.test(z.who); }), ot = P9.filter(function (z) { return !/개발/.test(z.who); }), none = altT(r) === '없음'; return '🔁 **' + eolNm(r) + (none ? ' — 결재에 적힌 대체품이 없습니다. 후보부터 구매팀에 물어야 합니다' : ' → ' + r.alt) + '**\n\n' + (P9.length ? '**결재에 적힌 절차에서 개발팀 몫**\n' + (mi.map(function (z) { return '- ' + z.s + ' (' + z.who + ')'; }).join('\n') || '- 안 적혀 있음') + '\n\n**구매팀과 다른 곳 몫**\n' + ot.map(function (z) { return '- ' + z.s + (z.who ? ' (' + z.who + ')' : ''); }).join('\n') : '결재 본문의 업무 절차를 읽지 못했습니다. 그룹웨어에서 직접 보세요.') + (none ? '' : '\n\n**바꾸려면 보통 하는 일** (결재에 적힌 것은 아닙니다)\n1. 두 부품의 사양서 비교' + (C && C.x ? ' — ' + md(C.x.t) + ' 고객께 보낸 글에 사양서가 붙어 있는지 보세요' : '') + '\n2. 샘플로 보드에서 확인\n3. 고객 승인' + (C ? (C.re ? ' — ' + md(C.re.t) + ' 고객 답이 있습니다' : ' — ' + md(C.x.t) + ' 에 알렸고 답은 아직 안 보입니다') : ' — 알린 글을 못 찾았습니다') + '\n4. 설계변경(ECO)을 올려 부품표 바꾸기' + (r.in9.length ? ' — ' + r.in9.map(function (z) { return z.no; }).join(', ') : '')) + (o.near.length ? '\n\n⚠️ 대체품 이름이 다릅니다: ' + o.near.map(function (z) { return '결재 ' + z[0] + ' / 고객께 보낸 글 ' + z[1]; }).join(', ') + '. 어느 쪽이 맞는지 구매팀에 확인하세요.' : '') + tail + '"고객한테는 알렸어", "구매에 회신 메일 써줘"도 됩니다.'; }
        if (k === 'cust') { if (!C) return '📭 **' + eolNm(r) + ' 단종을 고객께 알린 글은 못 찾았습니다**\n\n앱에 들어온 메일에서 우리 회사가 바깥으로 보낸 글만 봤습니다. 내가 받는 사람이나 참조에 없는 글은 안 보이니 영업 담당께 확인하세요.'; return '📤 **' + md(C.x.t) + ' 에 ' + (bookName(emails(C.x.se)[0]) || nmOf(C.x.se)) + ' 님이 알렸습니다** — ' + C.to + '\n"' + cut(C.x.sj, 90) + '"' + (C.L.length ? '\n\n**그 글에 적힌 이 부품을 쓰는 제품 ' + C.L.length + '가지**\n' + C.L.map(function (z) { return '- ' + z; }).join('\n') : '') + '\n\n' + (C.re ? '**답**: ' + md(C.re.t) + ' "' + cut(own(C.re.b), 160) + '"' : '**답은 아직 안 보입니다.** 내게 온 메일에서만 찾았습니다. 답이 와야 마지막 주문을 할지 부품을 바꿀지 정할 수 있습니다.') + (o.near.length ? '\n\n⚠️ 그 글의 대체품 이름이 결재와 다릅니다: ' + o.near.map(function (z) { return z[1] + ' (결재는 ' + z[0] + ')'; }).join(', ') + '.' : '') + (o.C.length > 1 ? '\n\n그 밖에 알린 글 ' + (o.C.length - 1) + '통이 더 있습니다.' : '') + tail + '"구매에 회신 메일 써줘"도 됩니다.'; }
        return '';
    }
    /** 순수 함수 — 메일 글 { sj, bd }. 모르는 수량은 모른다고 적는다 */
    function eolLet(k, o, my, now) {
        var r = o.pick[0], C = o.C[0], L = r.in9.map(function (z) { var w = eolWhen(z); return '- ' + z.no + (z.nm ? ' ' + z.nm : '') + ': ' + (z.n > 0 ? '대당 ' + eolNum(z.n) + '개' : '대당 수량 확인 필요') + (z.qty && z.n > 0 ? ', 현재 예정 ' + (w ? w.replace(/\s*예상$/, '') + ' ' : '') + eolNum(z.qty) + '대 기준 ' + eolNum(z.qty * z.n) + '개' + (z.old ? '(지난 일정표 기준, 날짜 확인 필요)' : '') : ''); }).join('\n'), nm = r.c + ' ' + (r.tk[0] || cut(r.nm, 40)), hi = '안녕하세요. 개발팀 ' + my + '입니다.\n\n', end = '\n\n감사합니다.\n' + my + ' 드림';
        if (k === 'sal') return { sj: '[확인 요청] ' + nm + ' 단종에 따른 앞으로의 생산 대수', bd: hi + nm + ' 부품이 단종됩니다. 마지막 주문 기한은 ' + (r.lbo ? eolYmd(r.lbo) : '확인 중') + '입니다.\n구매팀에 필요한 수량을 회신하려고 합니다. 아래를 확인 부탁드립니다.\n\n1. 이 부품을 쓰는 제품의 앞으로 판매 예정 대수\n2. 수리용으로 남겨 둘 수량\n3. 고객이 마지막 주문과 부품 변경 중 어느 쪽을 원하는지\n\n[개발팀에서 확인한 대당 수량]\n' + (L || '- 부품표 확인 중') + end };
        return { sj: '[회신] ' + nm + ' EOL 적용 제품과 소요', bd: hi + '올려 주신 ' + nm + ' EOL 알림에 회신드립니다.\n\n1. 적용 제품과 대당 수량(개발팀이 부품표로 확인한 것)\n' + (L || '- 부품표에서 아직 확인하지 못했습니다') + '\n\n2. 마지막 주문 수량\n- 단종 뒤까지 만들 대수와 수리용 수량이 정해져야 해서 아직 드릴 수 없습니다.\n\n3. 고객 안내\n- ' + (C ? md(C.x.t) + ' 에 ' + (bookName(emails(C.x.se)[0]) || nmOf(C.x.se)) + ' 님이 고객에게 알렸습니다. ' + (C.re ? md(C.re.t) + ' 에 답이 왔습니다.' : '제가 받은 메일에서는 아직 답을 확인하지 못했습니다.') : '알린 기록을 아직 확인하지 못했습니다.') + '\n\n확인 부탁드립니다.\n- 현재 재고와 이미 주문한 수량\n- SAP 기준으로 이 부품을 쓰는 전체 제품' + (o.near.length ? '\n- 대체품 이름: 결재에는 ' + o.near.map(function (z) { return z[0]; }).join(', ') + ', 고객에게 보낸 글에는 ' + o.near.map(function (z) { return z[1]; }).join(', ') + '로 적혀 있습니다. 어느 쪽이 맞는지요' : '') + end };
    }
    async function eol(q0, k) {
        push('user', q0); var b = push('ai', '🔩 결재와 부품표, 메일을 맞대 보는 중…', { pending: true }), off = function () { var i = window._ganttQaHistory.indexOf(b); if (i >= 0) window._ganttQaHistory.splice(i, 1); }, o;
        try { o = await eolGet(q0, k); off(); } catch (e) { off(); say('⚠️ 단종 자료를 읽지 못했습니다. 백엔드와 그룹웨어 로그인을 확인하고 다시 물어봐 주세요.'); return true; }
        if (/^(mail|sal)$/.test(k) && o.pick && o.pick.length === 1) { var r = o.pick[0], C = o.C[0], to = k === 'mail' ? (o.doc && o.doc.by) || r.by : C ? bookName(emails(C.x.se)[0]) || nmOf(C.x.se) : '', e = k === 'sal' && C ? emails(C.x.se)[0] : mailOf(o.G, to), z = eolLet(k, o, o.G.my, t00()); EOL9 = o; return draft9(o, e, z.sj, z.bd, (k === 'mail' ? '구매팀' : '영업') + (to ? ' ' + to + ' 님께 보낼' : '에 보낼')); }
        say(eolSay(/^(mail|sal)$/.test(k) ? 'mail' : k, o, t00())); EOL9 = Object.assign(o, { at: Date.now(), msg: SAID }); return true;
    }
    var NDV9 = null, NDVC = null;
    /** 순수 함수 — 무엇을 묻나. live = 바로 앞이 이 답 */
    function ndvAsk(q, live) {
        q = String(q || '').trim(); if (!q || q.length > 60 || /시제품|신뢰성|시험|금형|견적|수리|구매|분석|교정|생산\s*의뢰|(샘플|제작|검토)\s*의뢰|#G/.test(q)) return ''; var rq = /의뢰서/.test(q);
        if (/의뢰서?/.test(q) && (rq || /개발/.test(q)) && /(왔|받았|들어왔|들어온|올라왔|접수)/.test(q) && /뭐|뭘|무엇|부터|순서|어떻게|해야/.test(q) || /새\s*개발\s*(이\s*)?시작/.test(q) && /뭐|뭘|부터|순서/.test(q)) return 'start';
        if ((rq || live) && /(빠진|빠뜨린|비어|빈\s*칸|안\s*적힌|안\s*적혀|없는\s*(거|것|칸)|모자란)/.test(q) && !/메일/.test(q)) return 'miss';
        if (/발의서/.test(q) && /(언제까지|기한|마감|며칠|언제\s*(써|올려|내))/.test(q) && !/\d{6}/.test(q)) return 'due';
        if ((rq || live) && /(비슷한|유사한|닮은|비슷하게)/.test(q)) return 'sim'; if (!live) return '';
        if (/메일|안내/.test(q) && /써|작성|만들|초안|보내/.test(q) && /킥\s*오프|회의|안내|참석/.test(q)) return 'mail'; if (/(영업|올린|의뢰한)/.test(q) && /물어|메일|여쭤/.test(q) || /빈\s*칸/.test(q) && /메일/.test(q)) return 'ask';
        if (/(누구|누굴|누가|몇\s*명)/.test(q) && /(불러|부르|부를|모아|모여|참석|들어와|와야)/.test(q)) return 'who'; if (/\d{1,2}\s*(시|:\d\d)/.test(q) && /\d{1,2}\s*[\/월일]|요일|오늘|내일|모레/.test(q) && q.length < 40 && NDV9 && NDV9.ml) return 'when'; return '';
    }
    function ndvLive() { var z = (window._ganttQaHistory || []).slice(-1)[0]; return !!(NDV9 && z && z === NDV9.msg && Date.now() - NDV9.at < 36e5); }
    function ndvQ(q) { var l = ndvLive(); if (l && NDV9.pick) return ndvPick(q, NDV9.pick.map(function (d) { return d.title; })) >= 0 ? 'pk' : ndvAsk(q, false); return ndvAsk(q, l); }
    /** 순수 함수 — 되물은 뒤의 고르는 말 → 몇 번째(0부터) | -1 */
    function ndvPick(q, T) {
        q = String(q || '').trim(); if (!q || q.length > 40) return -1; var m = /^(\d)\s*(번\S*)?[.!]*$/.exec(q), o = /^(첫|두|세|네|다섯)\s*번째/.exec(q), i = m ? +m[1] - 1 : o ? ['첫', '두', '세', '네', '다섯'].indexOf(o[1]) : /^(제일|가장)?\s*(새|최근|나중)\s*(거|것|꺼)\S*[.!]*$/.test(q) ? 0 : -1; if (i >= 0) return i < T.length ? i : -1;
        q = ndvAbbr(q, T); var W = ndvName(/\d{2}[A-Z](?![A-Z])/i.test(q) ? q : normQ9(q)), n = ndvNums(q); if (!W.length && !n.length || /의뢰서|뭐|언제|누구/.test(q)) return -1; var H = T.map(function (t, j) { return j; }).filter(function (j) { return W.every(function (w) { return T[j].toUpperCase().indexOf(w) >= 0; }) && (!n.length || W.some(function (w) { return /^\d/.test(w); }) || ndvNear(n, ndvNums(T[j]))); }); return H.length === 1 ? H[0] : -1;
    }
    function ndvNums(s) { return (String(s || '').replace(/R\d[\d.]*|\d+\/\d+|\d{4,}/gi, ' ').match(/\d{2}(?:\.\d+)?/g) || []).map(parseFloat).filter(function (n) { return n >= 10 && n < 100; }); }
    function ndvRes(s) { s = String(s || ''); var k = /3840|(^|[^A-Z])[U]HD/i.test(s) ? 'U' : /2560|[Q]HD/i.test(s) ? 'Q' : /1920|[F]HD/i.test(s) ? 'F' : ''; return k && k + 'HD'; }
    function ndvWords(s) { var H = {}; return (String(s || '').toUpperCase().match(/[A-Z]{2,}/g) || []).filter(function (w) { if (H[w] || /^(WITH|THE|FOR|AND|GLASS|ONLY|EC|CUT|DISPLAY)$/.test(w)) return false; H[w] = 1; return true; }); }
    function ndvNear(A, B) { return A.some(function (a) { return B.some(function (b) { return Math.abs(a - b) < 0.6; }); }); }
    /** 칸에 진짜로 적힌 값 — 양식에 원래 적혀 있는 안내 글은 빈칸 */
    function ndvVal(v) { v = String(v || '').trim(); return /^\(.*(기재|공란|거래선|요구).*\)$/.test(v) ? '' : v; }
    /** 글에서 그 칸의 내용을 찾는 말 — 칸은 비었는데 특이사항에 풀어 쓴 것을 '비었다' 고 했다(2026-12-31) */
    var NDVW = { 밝기: /밝기|휘도|brightness|\bnits?\b|cd\/m/i, 색좌표: /색좌표|color\s*coord|\bx\s*=\s*0\.\d/i, 입력신호: /\bDP\b|HDMI|DVI|display\s*port|입력\s*신호/i, 해상도: /\d{3,4}\s*[x×*]\s*\d{3,4}(?!\d|\s*mm)|[UQF]HD|해상도/i, 전원사양: /아답터|어댑터|adapter|\bDC\s*\d|\d+\s*V\b|전원/i, 악세서리: /악세|액세서리|accessor/i, osdkey: /OSD/i, label사양: /라벨|label/i, 요청재료비: /재료비/, 예상판매가: /판매가|판가|\$\s*\d/, adboard: /\bAD\s*(BOARD|BD)\b/i, 터치방식: /PCAP|터치|touch/i, 터치기능: /multi-?\s*touch|멀티\s*터치/i, 외관디자인주체: /외관\s*디자인|디자인\s*주체/, converter: /converter|컨버터/i };
    /** 순수 함수 — 빠진 칸. O = 다른 의뢰서들의 { 열쇠: 값 }. need = 필수(*) 표시인데 빈 칸, often = 지난 의뢰서에는 보통 적힌 칸, some = 가끔 적히는 칸, flag = 서로 안 맞는 것, other = 다른 칸에 적힌 것, sh = 안건에 쓸 짧은 말 */
    function ndvMiss(R, O) {
        var m = R.map || {}, g = function (k, z) { z = z || m; return ndvVal(z[k]) || ndvVal(z[k + '기타사양']); }, need = [], rare = [], often = [], some = [], flag = [], other = [], sh = {}, ad = function (s, h) { flag.push(s); sh[s] = h; }, FL = [].concat.apply([], ['특징/특이사항', '제품개발개요', '제품적용/활용', '기타', '기타#2'].map(function (k) { return ndvVal(m[k]).split(/\n+/); })).map(function (s) { return s.replace(/^[\s\-.:·*]+|\s+$/g, '').replace(/\s+/g, ' '); }).filter(Boolean), at = function (re) { return FL.filter(function (s) { return re.test(s); }); }, qo = function (A) { return A.slice(0, 3).map(function (s) { return '"' + cut(s, 90) + '"'; }).join(', '); };
        var smp = ['종류', '수량', '요청일'], tc = ['터치방식', '터치기능', '터치제조사', '터치인터페이스'], S0 = smp.every(function (k) { return m[k] !== undefined && !ndvVal(m[k]); }), T0 = tc.every(function (k) { return m[k] !== undefined && !ndvVal(m[k]); }), T1 = !g('터치방식') && !T0 && (g('터치인터페이스') || g('터치제조사'));
        (R.pairs || []).forEach(function (p) {
            if (/#\d+$/.test(p.key) || /기타\s*사양|^기\s*타$|SUFFIX|서비스|^작\s*성|^문서|^제\s*목/.test(p.label) || g(p.key) || smp.indexOf(p.key) >= 0 && S0 || tc.indexOf(p.key) >= 0 && (T0 || T1 && /방식|기능/.test(p.key))) return;
            var F9 = NDVW[p.key] ? at(NDVW[p.key]) : [], mny = /^(예상판매가|요청재료비)$/.test(p.key), F8 = mny ? F9.filter(function (s) { return /[$₩]\s*\d|\d\s*(원|달러|USD)/i.test(s); }) : F9.filter(function (s) { return !/(예정|미정|추후|협의|TBD)/i.test(s) || /\d/.test(s); }); if (F8.length) { other.push({ l: p.label, q: qo(F8) }); return; }
            if (F9.some(function (s) { return /예정|미정|추후|협의|TBD|업데이트/i.test(s); })) { ad(p.label + ' 칸은 비어 있고, 다른 칸에 ' + qo(F9) + ' 라고만 있습니다. 정해졌는지', p.label); return; } var l = (smp.indexOf(p.key) >= 0 ? '샘플 ' : '') + p.label + (String(p.value || '').trim() ? '(양식에 있던 안내 글만 있음)' : ''), n = O.filter(function (z) { return g(p.key, z); }).length;
            if ((R.req || []).indexOf(p.key) >= 0) (O.length > 2 && n < 2 ? rare : need).push(l); else if (n * 2 >= O.length && O.length > 2) often.push(l); else if (n >= 2) some.push(l);
        });
        if (T0 && O.filter(function (z) { return g('터치방식', z); }).length * 2 >= O.length) { var T9 = at(NDVW.터치방식); if (T9.length) other.push({ l: '터치', q: qo(T9) }); else ad((R.tin ? '터치스크린에 ' + R.tin + '이 골라져 있는데 방식, 기능, 제조사, 인터페이스는 비어 있습니다.' : '터치 칸이 모두 비어 있습니다.') + ' 터치가 있는 제품인지', '터치가 있는지'); }
        if (T1) ad('터치 방식은 비어 있는데 ' + [g('터치인터페이스') ? '터치 인터페이스(' + g('터치인터페이스') + ')' : '', g('터치제조사') ? '터치 제조사(' + g('터치제조사') + ')' : ''].filter(Boolean).join('와 ') + '는 적혀 있습니다. 터치가 있는 제품인지', '터치가 있는지');
        var S9 = S0 ? at(/샘플|sample|수량\s*[:：]|요청일|Proto\s*[A-Z(]/i).filter(function (s) { return /\d/.test(s); }) : []; if (S9.length) other.push({ l: '샘플', q: qo(S9) }); if (S0 && !S9.length && O.filter(function (z) { return ndvVal(z.수량); }).length * 2 >= O.length) ad('개발 중 샘플의 종류, 수량, 요청일이 비어 있습니다. 샘플이 필요한지', '샘플이 필요한지');
        var V9 = at(/\b(DP|HDMI|DisplayPort)\s*(ver\.?\s*)?\d\.\d/i); if (/Ver\.?\s*$/i.test(ndvVal(m.입력신호)) && V9.length) other.push({ l: '입력 신호 버전', q: qo(V9) }); else if (/Ver\.?\s*$/i.test(ndvVal(m.입력신호))) ad('입력 신호에 "' + ndvVal(m.입력신호) + '" 라고만 있고 버전 숫자가 없습니다. 몇 버전인지', '입력 신호 버전');
        var we = ndvDay(m.개발완료희망시기), sd = Object.keys(m).filter(function (k) { return /^요청일(#\d+)?$/.test(k); }).map(function (k) { return ndvDay(m[k]); }).filter(Boolean).sort(function (a, b) { return a - b; })[0]; if (we && sd && we < sd) ad('개발 완료 희망일(' + md(we) + ')이 샘플 요청일(' + md(sd) + ')보다 앞섭니다. 어느 날짜가 맞는지', '개발 완료일과 샘플 날짜의 앞뒤');
        return { need: need, rare: rare, often: often, some: some, flag: flag, other: other, sh: sh };
    }
    function ndvMissO(o) { var M = ndvMiss(o.R, o.O.map(function (x) { return x.R.map; })); if (o.pn) { var t = '패널 이름이 의뢰서에는 ' + o.pn.a + ', 메일 ' + o.pn.n + '통에는 ' + o.pn.b + ' 로 적혀 있습니다. 어느 것이 맞는지'; M.flag.push(t); M.sh[t] = '패널 이름'; } return M; }
    /** 이름 없는 터치스크린 칸에서 고른 것(외장·내장) */
    function ndvTin(html) { try { var d = new DOMParser().parseFromString(String(html || ''), 'text/html'); return [].filter.call(d.querySelectorAll('[data-type]'), function (s) { return s.getAttribute('data-select-option') === 'true' && /^\s*(외장|내장)\s*$/.test(s.getAttribute('data-label') || ''); }).map(function (s) { return s.getAttribute('data-label').trim(); })[0] || ''; } catch (e) { return ''; } }
    /** 필수(*) 표시가 붙은 칸의 열쇠 */
    function ndvReq(html) { try { var d = new DOMParser().parseFromString(String(html || ''), 'text/html'); return [].map.call(d.querySelectorAll('td'), function (t) { return /\b(subjectColumn|heiSu120)\b/.test(t.className || '') && /\*\s*$/.test(t.textContent) ? t.textContent.replace(/[\s*\u00a0]+/g, '').toLowerCase() : ''; }).filter(Boolean); } catch (e) { return []; } }
    /** 순수 함수 — 의뢰서의 패널 이름이 메일에는 한 글자 다르게 여러 번 적혀 있나 → { a, b, n } | null */
    function ndvPanel(a, B) {
        a = String(a || '').toUpperCase().replace(/\s/g, ''); if (!/^[A-Z]{2}\d{3}[A-Z0-9-]{5,}$/.test(a)) return null; var N = {}, own = 0; B.forEach(function (s) { var H = {}; (String(s).toUpperCase().match(/[A-Z]{2}\d{3}[A-Z0-9-]{5,}/g) || []).forEach(function (w) { w = w.replace(/-+$/, ''); if (H[w]) return; H[w] = 1; if (w === a) own++; else if (Math.abs(w.length - a.length) <= 1) { var i = 0; while (i < a.length && a[i] === w[i]) i++; var x = a.length > w.length ? a.slice(i + 1) === w.slice(i) : a.length < w.length ? a.slice(i) === w.slice(i + 1) : false; if (x) N[w] = (N[w] || 0) + 1; } }); });
        var b = Object.keys(N).sort(function (x, y) { return N[y] - N[x]; })[0]; return b && N[b] >= 3 && N[b] > own * 3 ? { a: a, b: b, n: N[b] } : null;
    }
    /** 순수 함수 — 의뢰서마다 뒤에 처음 올라온 발의서까지 걸린 날. [{ r, p, d }] */
    function ndvGap(Q, P) {
        return Q.map(function (r) { var tk = function (s) { return String(s).replace(/^\[?[^\]]*발의서\]?/, '').replace(/개발\s*의뢰서/g, '').toUpperCase().split(/[^A-Z0-9]+/).filter(function (x) { return /[A-Z]{3}/.test(x) || /^[A-Z]\d{1,2}$/.test(x); }).filter(function (x) { return !/^(WITH|GLASS|CUT|TOPPER|BUTTON|DECK|MAIN|TPR|TVD|MVD)$/.test(x); }).concat((String(s).match(/\d{4}/g) || [])); }, n = ndvNums(r.title), w = tk(r.title), L = P.filter(function (p) { var pw = tk(p.title); return p.t >= r.t && p.t < r.t + 150 * DAY && !/변경/.test(p.title) && w[0] === pw[0] && (w.slice(1).some(function (x) { return pw.indexOf(x, 1) >= 0; }) || w.length === 1 && n.length && ndvNear(n, ndvNums(p.title)) && P.filter(function (y) { return y.t >= r.t && y.t < r.t + 150 * DAY && !/변경/.test(y.title) && tk(y.title)[0] === w[0]; }).length === 1) && (!n.length || !ndvNums(p.title).length || ndvNear(n, ndvNums(p.title))); }).sort(function (x, y) { return x.t - y.t; }); return L[0] ? { r: r, p: L[0], d: Math.round((L[0].t - r.t) / DAY) } : null; }).filter(function (z, i, a) { return z && a.findIndex(function (y) { return y && y.p === z.p; }) === i; });
    }
    /** 순수 함수 — 비슷한 프로젝트. S = [{ file, meta }] → [{ file, why, same, n }] 점수 높은 것부터 */
    function ndvSim(R, title, S) {
        var g = function (k) { return ndvVal((R.map || {})[k]); }, n = ndvNums(g('패널사이즈')).concat(ndvNums(title)), rs = ndvRes(g('해상도')), cu = g('buyer명').toUpperCase(), W = ndvWords(title).filter(function (w) { return w !== cu; });
        return S.map(function (s) {
            var m = s.meta || {}, hay = s.file + ' ' + (m.메일키워드 || '') + ' ' + (m.고객모델명 || '') + ' ' + (m.모델명 || ''), sz = ndvNear(n, ndvNums(s.file).concat(ndvNums(m.인치))), c9 = cu && (String(m.고객사 || s.file).toUpperCase().split(/[>_]/)[0].trim() === cu || new RegExp('(^|[^A-Z])' + cu.replace(/\W/g, '') + '([^A-Z]|$)').test(String(m.메일키워드 || '').toUpperCase())), re = rs && new RegExp('(^|[^A-Z])' + rs + '([^A-Z]|$)', 'i').test(hay), hw = W.filter(function (w) { return ndvWords(hay).indexOf(w) >= 0; }), ro = Object.keys(m).filter(function (k) { return /담당자$/.test(k) && m[k]; }).length;
            return { s: s, file: s.file, sc: (sz ? 3 : 0) + (c9 ? 2 : 0) + (re ? 1.5 : 0) + Math.min(ro, 9) / 10, ok: sz && (c9 || re), same: !!(sz && c9 && (hw.length >= 2 || (String(title).match(/\d{4}/g) || []).some(function (z) { return s.file.indexOf(z) >= 0; }))), why: [c9 ? '고객 ' + cu : '', sz ? '크기 ' + n[0] + '"' : '', re ? '해상도 ' + rs : ''].filter(Boolean) };
        }).filter(function (x) { return x.ok; }).sort(function (a, b) { return (b.same - a.same) || b.sc - a.sc; });
    }
    /** 순수 함수 — 앱이 '55F' 를 '55 FLAT' 처럼 풀어 쓴 것을, 제목에 그 낱말이 없고 '55F' 가 있으면 되돌린다 */
    function ndvAbbr(q, T) { var U = T.join(' ').toUpperCase(); return String(q || '').replace(/(\d{2})(?:\.0)?\s+([A-Z])([A-Z]{2,})\b/gi, function (z, a, b, c) { return U.indexOf((b + c).toUpperCase()) < 0 && new RegExp(a + b + '(?![A-Z])', 'i').test(U) ? a + b.toUpperCase() : z; }); }
    /** 순수 함수 — 물음에 든 제품 이름 낱말. 영어로 못 바꾼 한글 이름도 넣어 '못 찾음' 이 되게 한다 */
    function ndvName(q) { var s = String(q || ''), W = ndvWords(s).concat((s.toUpperCase().match(/(?:^|[^A-Z0-9])([A-Z]\d{1,2})(?![A-Z0-9])/g) || []).map(function (w) { return w.replace(/[^A-Z0-9]/g, ''); })).concat((s.toUpperCase().match(/\d{2}[A-Z](?![A-Z])/g) || [])), k = /(?:^|\s)([가-힣]{2,8})\s+(?:\S+\s+)?(?:개발\s*)?의뢰서/.exec(s); if (!W.length && k && !/^(개발|새로|최근|마지막|받은|들어온|새로운?|신규|이번|오늘|어제|방금|고객|그럼|영업|지금|아까|또|팀장님?)$/.test(k[1])) W.push(k[1]); return W; }
    async function ndvGet(q, k, pick) {
        var B9 = 'http://127.0.0.1:5000/gw/approval/', ls = async function (f) { var j = await (await fetch(B9 + 'doclist?box=all&duration=all&searchtype=formName&limit=100&keyword=' + encodeURIComponent(f))).json(); if (!j || j.ok === false) throw new Error('그룹웨어 결재함을 읽지 못했습니다'); return (j.docs || []).filter(function (d) { return !/임시|반려|취소|회수/.test(d.status || '') && d.readable !== false; }).map(function (d) { return { id: d.id, t: +new Date(d.draftedAt), title: String(d.title || '').replace(/<[^>]*>/g, '').trim(), who: d.drafterName || '', st: d.status || '' }; }).sort(function (a, b) { return b.t - a.t; }); };
        if (!NDVC || Date.now() - NDVC.at > 6e5) { var X = await Promise.all([ls('개발 의뢰서'), ls('연구개발과제 발의서')]); NDVC = { at: Date.now(), Q: X[0], P: X[1], B: {} }; } var C = NDVC; if (!C.Q.length) throw new Error('결재함에서 개발 의뢰서를 못 찾았습니다');
        q = ndvAbbr(q, C.Q.map(function (d) { return d.title; })); var rw9 = String(q).toUpperCase().match(/\d{2}[A-Z](?![A-Z])/g) || [], qw = ndvName(q = rw9.length ? q : normQ9(q)); if (rw9.length) qw = qw.filter(function (w) { return !/^\d/.test(w) && C.Q.some(function (d) { return d.title.toUpperCase().indexOf(w) >= 0; }); }).concat(rw9); var qn = ndvNums(q), D = C.Q.filter(function (d) { return d.t <= Date.now() && (qw.length ? qw.every(function (w) { return /^[A-Z]\d/.test(w) ? new RegExp('(^|[^A-Z0-9])' + w + '([^A-Z0-9]|$)').test(d.title.toUpperCase()) : d.title.toUpperCase().indexOf(w) >= 0; }) : /의뢰서/.test(q) && qn.length > 0) && (!qn.length || ndvNear(qn, ndvNums(d.title))); }), more = D.slice(1, 5), hit = !!D.length; D = D[0]; if (pick) { D = C.Q.filter(function (d) { return d.id === pick.id; })[0] || pick; hit = true; more = []; } else if (D && qw.length && more.some(function (d) { return D.t - d.t < 200 * DAY; })) return { ask: [D].concat(more).filter(function (d) { return D.t - d.t < 200 * DAY; }) }; if (!D && (k === 'start' || /의뢰서/.test(q) && qw.length) && (qw.length || qn.length)) return { none: 1, say: C.Q.filter(function (d) { return d.t <= Date.now(); }).slice(0, 5) }; if (!D) D = k !== 'start' && NDV9 && NDV9.D && NDV9.live ? NDV9.D : C.Q.filter(function (d) { return d.t <= Date.now(); })[0];
        var need = [D].concat(C.Q.filter(function (d) { return d !== D && d.t < D.t; }).slice(0, 9)); await Promise.all(need.map(async function (d) { if (C.B[d.id]) return; try { var j = await (await fetch(B9 + 'body-html?docId=' + d.id)).json(), r = window.devRequestParseHtml((j && (j.html || j.body)) || ''); if (r.pairs.length > 20) { r.req = ndvReq((j && (j.html || j.body)) || ''); r.tin = ndvTin((j && (j.html || j.body)) || ''); C.B[d.id] = r; } } catch (e) { /* 못 읽은 것은 뺀다 */ } }));
        if (!C.B[D.id]) throw new Error('의뢰서 본문을 읽지 못했습니다'); C.H = C.H || {}; var sz9 = ndvNums(D.title)[0]; if (!C.H[D.id]) try { var h9 = sz9 ? await (await fetch(B9 + 'doclist?box=all&duration=12&searchtype=title&limit=100&keyword=' + encodeURIComponent(String(sz9)))).json() : {}; C.H[D.id] = ((h9 && h9.docs) || []).map(function (d) { return { id: d.id, t: +new Date(d.draftedAt), title: String(d.title || '').replace(/<[^>]*>/g, '').trim(), who: d.drafterName || '', form: d.formName || '', st: d.status || '' }; }); } catch (e) { C.H[D.id] = []; } var g = null; try { g = await window._qaSourcesFor('모든 프로젝트 업무'); } catch (e) { g = null; }
        return { D: D, R: C.B[D.id], O: need.slice(1).filter(function (d) { return C.B[d.id]; }).map(function (d) { return { d: d, R: C.B[d.id] }; }), Q: C.Q, P: C.P, H: C.H[D.id] || [], hit: hit || !!(NDV9 && NDV9.D === D && k !== 'start' && NDV9.hit), S: ((g && g.srcs) || []).map(function (s) { return { file: String(s.file || '').replace(/\.json$/, ''), meta: s.meta || {} }; }), noS: !g, more: more };
    }
    /** 순수 함수 — 이 제품 이름이 든 다른 결재 문서. F = 이 의뢰서의 프로젝트로 보이는 파일 이름 */
    function ndvPast(o, F) { var cu = String(ndvVal(o.R.map['buyer명'])).toUpperCase(), wd = function (s) { return ndvWords(s).filter(function (x) { return x !== cu; }); }, A = wd(o.D.title), B = wd(F || ''), n = ndvNums(o.D.title), hit = function (W, T) { return W.filter(function (x) { return T.indexOf(x) >= 0; }).length >= 2; }; return (o.H || []).filter(function (d) { var T = wd(d.title); return d.id !== o.D.id && !/발의서/.test(d.form) && ndvNear(n, ndvNums(d.title)) && (hit(A, T) || hit(B, T)); }).sort(function (a, b) { return a.t - b.t; }); }
    /** 해가 다르면 해까지 적는다 */
    function ndvMd(t, now) { var y = new Date(t).getFullYear(); return (now - t > 200 * DAY && y !== new Date(now).getFullYear() ? y + '년 ' : '') + md(t); }
    function ndvDay(s) { var m = /(\d{4})-(\d\d)-(\d\d)/.exec(String(s || '')); return m ? +new Date(+m[1], m[2] - 1, +m[3]) : 0; }
    function ndvNm(o) { return o.D.title.replace(/\s*개발\s*의뢰서\s*/, ' ').replace(/^\s*\(|\)\s*$/g, '').trim(); }
    /** 의뢰서에 적힌 것 */
    function ndvFacts(o, now) {
        var g = function (k) { return ndvVal(o.R.map[k]); }, L = function (k) { return o.R.pairs.filter(function (p) { return p.key === k || p.key.indexOf(k + '#') === 0; }).map(function (p) { return ndvVal(p.value); }); }, kd = L('수량'), rd = L('요청일'), we = ndvDay(g('개발완료희망시기')), left = we ? Math.round((we - now) / DAY) : 0;
        var smp = kd.map(function (n, i) { return n ? n + (/\d$/.test(n) ? '대' : '') + (rd[i] ? ' ' + md(ndvDay(rd[i]) || 0) : '') : ''; }).filter(Boolean);
        return [['고객', g('buyer명')], ['내용', cut(g('제품개발개요').replace(/\s+/g, ' '), 90)], ['패널', [g('패널사이즈'), g('해상도'), g('모델명')].filter(Boolean).join(' ')], ['개발 완료 희망', we ? wd9(we) + (left >= 0 ? ' · ' + left + '일 남음' : ' · 이미 지남') : ''], ['요청 샘플', smp.join(', ')]].filter(function (x) { return x[1]; }).map(function (x) { return '- ' + x[0] + ': ' + x[1]; }).join('\n');
    }
    /** 부를 분 — { from, same, L: [[역할, 이름]] } */
    function ndvWho(o) {
        var A = ndvSim(o.R, o.D.title, o.S).filter(function (x) { return Object.keys(x.s.meta).filter(function (k) { return /담당자$/.test(k) && x.s.meta[k]; }).length >= 3; }), x = A[0]; if (!x) { var cu = ndvVal(o.R.map['buyer명']).toUpperCase(), z9 = cu ? o.S.map(function (s) { return { s: s, file: s.file, n: Object.keys(s.meta).filter(function (k) { return /담당자$/.test(k) && s.meta[k]; }).length }; }).filter(function (z) { return z.n >= 3 && String(z.s.meta.고객사 || z.file).toUpperCase().split(/[>_]/)[0].trim() === cu; }).sort(function (a, b) { return b.n - a.n; })[0] : null; if (!z9) return null; x = { s: z9.s, file: z9.file, same: false, why: ['고객 ' + cu + ' 만 같고 크기는 다름'] }; } var m = x.s.meta, lb = m.memberLabels || {};
        return { from: x.file, same: x.same, why: x.why, L: Object.keys(m).filter(function (k) { return /담당자$/.test(k) && String(m[k]).trim(); }).sort(function (a, b) { return (b === '프로젝트담당자') - (a === '프로젝트담당자'); }).map(function (k) { return [String(lb[k] || k.replace('담당자', '')).replace(/\s*담당자\s*\*?$/, ''), String(m[k]).split(/\s*,\s*/).filter(Boolean)]; }) };
    }
    function ndvMissLn(M) { return M.flag.concat(M.need, M.often); }
    function ndvSay(k, o, now) {
        var nm = ndvNm(o), own = ndvGap([o.D], o.P)[0], hd = '의뢰서: ' + o.D.title + ' (' + ndvMd(o.D.t, now) + ' ' + o.D.who + ' 님, 결재 ' + (o.D.st || '상태 모름') + ')', A = ndvSim(o.R, o.D.title, o.S), sm = A.filter(function (x) { return x.same; })[0], PS = ndvPast(o, sm && sm.file), M = ndvMissO(o);
        if (k === 'start') return '📥 **' + nm + (o.hit ? ' 개발 의뢰서입니다' : ' — 가장 새 개발 의뢰서입니다') + '**\n' + hd + '\n\n**의뢰서에 적힌 것**\n' + ndvFacts(o, now) + (sm ? '\n\n⚠️ 앱에 이미 만든 것으로 보이는 프로젝트가 있습니다: **' + sm.file + '**' + (sm.s.meta.프로젝트담당자 ? ', 담당 ' + sm.s.meta.프로젝트담당자 + ' 님' : '') + '. 맞으면 새로 만들지 마세요.' : o.noS ? '\n\n⚠️ 앱의 프로젝트를 읽지 못해 이 제품이 이미 있는지 모릅니다.' : '\n\n이 제품의 프로젝트는 앱에서 못 찾았습니다. 다른 이름으로 있을 수 있습니다.') + (PS.length ? '\n\n📌 **이 제품으로 보이는 결재 문서가 이미 ' + PS.length + '건 있습니다**' + (PS[0].t < o.D.t ? '. 의뢰서보다 먼저 올라온 것도 ' + PS.filter(function (d) { return d.t < o.D.t; }).length + '건입니다(이름이 비슷한 다른 제품일 수 있습니다)' : '') + '\n' + PS.slice(-4).map(function (d) { return '- ' + ndvMd(d.t, now) + ' ' + cut(d.title, 70) + ' (' + d.who + ' 님, ' + (d.st || '상태 모름') + ')'; }).join('\n') : '') + (own ? '\n\n✅ **발의서까지 올라간 개발입니다** — ' + ndvMd(own.p.t, now) + ' ' + own.p.who + ' 님. 처음 하실 일은 지난 것으로 보입니다. 지금 어디까지 왔는지는 제품 이름으로 "상황 어때" 라고 물어보세요.\n\n이어서 "의뢰서에서 빠진 거 뭐 있어", "비슷한 제품 있었어".' : '\n\n**먼저 하실 일** (앱이 권하는 순서이고 규정은 아닙니다)\n1. 비어 있는 칸을 ' + o.D.who + ' 님께 묻기' + (ndvMissLn(M).length ? ' — ' + ndvMissLn(M).length + '가지' : '') + '\n2. 비슷한 제품에서 가져올 것 보기\n3. ' + (sm ? '위 프로젝트가 맞는지 확인하기' : (A.length ? '이미 만든 프로젝트가 아닌지 보기(고객과 크기가 같은 것: ' + A.slice(0, 3).map(function (x) { return x.file; }).join(', ') + '). 없으면 ' : '') + '프로젝트 만들기: 위쪽 **프로젝트** ▸ **새 프로젝트 추가**') + '\n4. 킥오프 회의 부르기\n5. 발의서 쓰기: **문서** ▸ **개발발의서** ▸ 📂 불러오기에서 이 의뢰서를 고르면 칸이 채워집니다\n\n이어서 "의뢰서에서 빠진 거 뭐 있어", "비슷한 제품 있었어", "누구누구 불러야 돼". 다른 의뢰서면 제품 이름을 말씀하세요.') + (o.more && o.more.length ? '\n\n이름이 맞는 다른 의뢰서도 있습니다: ' + o.more.map(function (d) { return ndvMd(d.t, now) + ' ' + d.title; }).join(', ') : '');
        if (k === 'miss') return '🔎 **' + (ndvMissLn(M).length ? '의뢰서에서 물어보실 것 ' + ndvMissLn(M).length + '가지' : '지난 의뢰서와 견줘 빠진 칸은 없습니다') + '**\n' + hd + (M.flag.length ? '\n\n**적힌 것이 서로 안 맞거나 덜 적힌 것**\n' + M.flag.map(function (s) { return '- ' + s + ' 확인이 필요합니다'; }).join('\n') : '') + (M.need.length ? '\n\n**필수(*) 표시가 있는데 비어 있는 칸**\n' + M.need.map(function (s) { return '- ' + s; }).join('\n') : '') + (M.often.length ? '\n\n**지난 의뢰서에는 보통 적혀 있는데 비어 있는 칸**\n' + M.often.map(function (s) { return '- ' + s; }).join('\n') : '') + (M.rare.length ? '\n\n필수(*) 표시지만 지난 의뢰서들도 비워 둔 칸(영업에 물을 것에서 뺐습니다): ' + M.rare.join(', ') : '') + (M.some.length ? '\n\n가끔 적히는 칸 가운데 빈 것: ' + M.some.join(', ') : '') + (M.other.length ? '\n\n**칸은 비었지만 다른 칸에 적힌 것** (빠진 것에서 뺐습니다. 이 글이면 되는지 보세요)\n' + M.other.map(function (x) { return '- ' + x.l + ': ' + x.q; }).join('\n') : '') + '\n\n지난 의뢰서 ' + o.O.length + '건과 견줬습니다. 비워 둔 까닭이 있는지는 모릅니다. 이어서 "영업에 물어볼 메일 써줘".';
        if (k === 'sim') {
            var g9 = function (r, key9) { return ndvVal(r.map[key9]); }, sz = ndvNums(g9(o.R, '패널사이즈')).concat(ndvNums(o.D.title)), rs = ndvRes(g9(o.R, '해상도')), cu = g9(o.R, 'buyer명'), Q9 = o.O.map(function (x) { var w = [], d = [], s9 = ndvNear(sz, ndvNums(g9(x.R, '패널사이즈')).concat(ndvNums(x.d.title))), r9 = ndvRes(g9(x.R, '해상도')); if (g9(x.R, 'buyer명') === cu) w.push('고객 ' + cu); if (s9) w.push('크기 ' + sz[0] + '"'); else d.push('크기 ' + (g9(x.R, '패널사이즈') || '안 적힘')); if (r9 && r9 === rs) w.push('해상도 ' + rs); else d.push('해상도 ' + (r9 || '안 적힘')); return { x: x, w: w, d: d, sc: (s9 ? 3 : 0) + w.length }; }).filter(function (z) { return z.w.length >= 2; }).sort(function (a, b) { return b.sc - a.sc; }).slice(0, 3), P9 = A.filter(function (x) { return !x.same; }).slice(0, 4);
            return '🧭 **' + (P9.length + Q9.length ? '비슷한 제품이 있습니다' : '크기와 고객이 맞는 지난 제품을 못 찾았습니다') + '** — ' + nm + '\n' + (sm ? '\n**이 의뢰서의 프로젝트로 보이는 것**\n- ' + sm.file + ' (' + sm.why.join(', ') + ', 이름 낱말도 맞음)\n' : '') + (P9.length ? '\n**앱의 프로젝트** (같은 점)\n' + P9.map(function (x) { return '- ' + x.file + ': ' + x.why.join(', '); }).join('\n') + '\n' : '') + (Q9.length ? '\n**지난 개발 의뢰서** (같은 점 / 다른 점)\n' + Q9.map(function (z) { return '- ' + ndvMd(z.x.d.t, now) + ' ' + z.x.d.title + ': ' + z.w.join(', ') + (z.d.length ? ' / ' + z.d.join(', ') : ''); }).join('\n') + '\n' : '') + '\n고객, 화면 크기, 해상도만 견줬습니다. 구조나 부품이 비슷한지는 보지 못했습니다.' + (o.noS ? '\n⚠️ 앱의 프로젝트를 읽지 못해 의뢰서끼리만 견줬습니다.' : '') + '\n이어서 "누구누구 불러야 돼".';
        }
        if (k === 'who') { var W = ndvWho(o); return W ? '👥 **킥오프에 부르실 분으로 권하는 분** — 아직 정해진 것이 아닙니다\n' + (W.same ? '이 의뢰서의 프로젝트로 보이는 **' + W.from + '** 에 적힌 담당입니다.' : '' + (/크기는 다름/.test(W.why[0]) ? '' : '비슷한 ') + '**' + W.from + '**(' + W.why.join(', ') + ') 의 담당입니다. 이번에도 맡으시는지는 모릅니다.') + '\n\n' + W.L.map(function (z) { return '- ' + z[0] + ': ' + z[1].join(', '); }).join('\n') + '\n- 영업: ' + o.D.who + ' (의뢰서 올리신 분)\n\n구매, 품질, 생산에서 누가 오시는지는 앱에 적힌 것이 없습니다.\n이어서 "킥오프 회의 안내 메일 써줘".' : (function (F) { return F.length ? '👥 **분야별로 부르실 분은 못 찾았습니다**\n고객과 크기가 같은 프로젝트에 담당이 거의 안 적혀 있습니다. 그 프로젝트를 맡은 분께 누가 일했는지 여쭤 보세요.\n\n' + F.map(function (x) { return '- ' + x.file + '(' + x.why.join(', ') + '): 프로젝트 담당 ' + x.s.meta.프로젝트담당자; }).join('\n') + '\n- 의뢰서 올리신 분: ' + o.D.who : '👥 비슷한 프로젝트의 담당을 앱에서 못 찾아 부르실 분을 권해 드리지 못합니다. 의뢰서를 올리신 분은 ' + o.D.who + ' 님입니다.'; })(A.filter(function (x) { return x.s.meta.프로젝트담당자; }).slice(0, 3)); }
        var G = ndvGap(o.Q.filter(function (d) { return d.t < o.D.t; }), o.P), ds = G.map(function (z) { return z.d; }).sort(function (a, b) { return a - b; }), mid = ds.length ? ds[Math.floor(ds.length / 2)] : 0, we = ndvDay(o.R.map['개발완료희망시기']), lim = o.D.t + mid * DAY;
        return '🗓 **발의서 기한은 앱에서 찾지 못했습니다**\n의뢰서에 발의서 기한 칸이 없고, 사내 규정은 앱이 읽지 못합니다.\n' + (own ? '\n✅ 이 의뢰서 뒤에 올라온 발의서가 있습니다: ' + ndvMd(own.p.t, now) + ' ' + own.p.title + ' (' + own.p.who + ' 님)\n' : '') + (ds.length > 2 ? '\n**지난 문서로 보면** 의뢰서가 올라온 뒤 ' + ds[0] + '~' + ds[ds.length - 1] + '일, 가운데 값은 ' + mid + '일 만에 발의서를 올렸습니다(' + ds.length + '건).' + (own ? '' : '\n이번 의뢰서는 ' + md(o.D.t) + ' 이라 ' + mid + '일째는 ' + wd9(+new Date(new Date(lim).toDateString())) + ' 입니다. 정해진 기한이 아니라 짐작입니다.') : '\n견줄 지난 문서가 모자라 보통 며칠 걸리는지도 말씀드리지 못합니다.') + (we ? '\n의뢰서의 개발 완료 희망일은 ' + wd9(we) + ' 입니다.' : '') + '\n\n기한은 연구관리팀이나 팀장님께 확인하세요. 쓰실 때는 **문서** ▸ **개발발의서** ▸ 📂 불러오기에서 이 의뢰서를 고르시면 됩니다.';
    }
    async function ndv(q0, k) {
        if (NDV9) NDV9.live = ndvLive(); var pk9 = null; if (k === 'pk') { pk9 = NDV9.pick[ndvPick(q0, NDV9.pick.map(function (d) { return d.title; }))]; k = NDV9.k; }
        push('user', q0); var b = push('ai', '📥 결재함에서 개발 의뢰서와 지난 프로젝트를 읽는 중…', { pending: true }), off = function () { var i = window._ganttQaHistory.indexOf(b); if (i >= 0) window._ganttQaHistory.splice(i, 1); }, now = t00(), o = null, end = function (t) { say(t); NDV9 = Object.assign(o, { at: Date.now(), msg: SAID, ml: o.ml }); return true; };
        try { var was = NDV9; o = await ndvGet(pk9 ? '' : q0, k, pk9); if (o.ask) { off(); say('❓ **이름이 맞는 개발 의뢰서가 ' + o.ask.length + '건입니다. 어느 것인가요?**\n' + o.ask.map(function (d, i) { return (i + 1) + '. ' + ndvMd(d.t, now) + ' ' + d.title + ' (' + d.who + ' 님)'; }).join('\n') + '\n\n"1번" 처럼 번호로 말씀하세요.'); NDV9 = { at: Date.now(), msg: SAID, pick: o.ask, k: k }; return true; } if (o.none) { off(); say('🔎 **말씀하신 제품의 개발 의뢰서를 못 찾았습니다**\n결재함에 있는 최근 의뢰서는 이렇습니다.\n' + o.say.map(function (d) { return '- ' + ndvMd(d.t, now) + ' ' + d.title + ' (' + d.who + ' 님)'; }).join('\n') + '\n\n제목에 있는 이름으로 다시 말씀해 주세요.'); return true; } if (was && was.D && was.D.id === o.D.id) o.ml = was.ml; off(); } catch (e) { off(); say('⚠️ ' + String(e && e.message || e).slice(0, 80) + '. 그룹웨어 로그인을 확인해 주세요.'); return true; }
        if (/^(start|miss|ask|mail|when)$/.test(k) && o.pn === undefined) { o.pn = null; try { var G9 = await gather(function () { }), md9 = String(ndvVal(o.R.map['모델명'])).split(/[,/\s]+/).filter(Boolean).pop(), B9 = []; Object.keys(G9.T || {}).forEach(function (x) { G9.T[x].forEach(function (z) { B9.push(z.sj + ' ' + z.b); }); }); o.pn = ndvPanel(md9, B9); } catch (e) { o.pn = null; } }
        if (!/^(mail|when|ask)$/.test(k)) return end(ndvSay(k, o, now)); var G = await gather(function () { }), nm = ndvNm(o), M = ndvMissO(o), my = G.my || '';
        if (k === 'ask') { var L = ndvMissLn(M); if (!L.length) return end('의뢰서에서 물어보실 것을 못 찾아 글을 만들지 않았습니다.'); return ndvDraft(o, [o.D.who], G, '[확인 요청] ' + nm + ' 개발 의뢰서', '안녕하십니까 ' + my + ' 입니다.\n' + hon(o.D.who) + ' !\n' + md(o.D.t) + ' 올려 주신 개발 의뢰서에서 아래 내용 확인 부탁드립니다.\n\n' + L.map(function (s, i) { return (i + 1) + '. ' + (M.flag.indexOf(s) >= 0 ? s + ' 알려 주시기 바랍니다.' : s + ': 비어 있습니다.'); }).join('\n') + '\n\n아직 안 정해진 것은 언제 정해지는지 알려 주시기 바랍니다.\n수고하십시요.', '영업에 여쭐'); }
        var W = ndvWho(o), P = []; if (W) W.L.forEach(function (z) { z[1].forEach(function (n) { if (n !== my && P.indexOf(n) < 0) P.push(n); }); }); if (P.indexOf(o.D.who) < 0 && o.D.who !== my) P.push(o.D.who);
        var dt = null, tm = '', pl = ''; if (k === 'when') { dt = memoDate(q0, Date.now()); var h9 = /(오전|오후)?\s*(\d{1,2})\s*(?:시(?:\s*(\d{1,2})\s*분|\s*(반))?|:(\d\d))/.exec(q0); tm = h9 ? (h9[1] ? h9[1] + ' ' : '') + h9[2] + ':' + ('0' + (h9[3] || h9[5] || (h9[4] ? 30 : 0))).slice(-2) : ''; pl = (/([가-힣A-Za-z0-9]*\s?(?:회의실|강당|라운지|접견실))/.exec(q0.slice(h9 ? h9.index + h9[0].length : 0)) || [])[1] || ''; pl = pl.replace(/^\s*에?\s+/, '').trim(); }
        var Lq = ndvMissLn(M), smp = (/- 요청 샘플: (.*)/.exec(ndvFacts(o, now)) || [])[1], we = ndvDay(o.R.map['개발완료희망시기']), wh = dt && dt.t && tm ? wd9(dt.t) + ' ' + tm : '[날짜와 시간]', bd = '안녕하십니까 ' + my + ' 입니다.\n' + P.map(hon).join(', ') + ' !\n' + nm + ' 개발을 시작하며 킥오프 회의를 하려고 합니다.\n\n- 일시: ' + wh + '\n- 장소: ' + (pl || '[장소]') + '\n- 근거: ' + md(o.D.t) + ' ' + o.D.who + ' 님 개발 의뢰서\n\n안건\n1. 의뢰 내용: ' + [ndvVal(o.R.map['패널사이즈']), ndvVal(o.R.map['해상도']), ndvVal(o.R.map['모델명'])].filter(Boolean).join(' ') + (we ? ', 개발 완료 희망 ' + md(we) : '') + (smp ? ', 샘플 ' + smp : '') + '\n2. ' + (Lq.length ? '의뢰서에서 확인할 것: ' + Lq.map(function (s) { return M.flag.indexOf(s) >= 0 ? M.sh[s] : s; }).join(', ') : '사양 확인') + '\n3. 분야별 담당과 일정 정하기\n\n참석이 어려우시면 대신 오실 분을 알려 주시기 바랍니다.\n수고하십시요.'; o.ml = 1;
        if (wh.charAt(0) === '[' || !pl) return end('✉️ **킥오프 안내 메일 초안**(아직 보내지 않았습니다)\n\n받는 사람: ' + P.map(hon).join(', ') + '\n제목: [킥오프 회의 안내] ' + nm + '\n\n' + bd + '\n\n받는 분은 ' + (W ? (W.same ? W.from + ' 에 적힌 담당' : W.from + ' 의 담당') : '의뢰서 올리신 분') + '에서 골랐습니다. 맡을 분이 정해졌는지 먼저 보세요.\n' + (wh.charAt(0) === '[' ? '날짜, 시간, 장소를 "1월 8일 오전 10시 2층 회의실" 처럼 말씀하시면' : '장소까지 "' + md(dt.t) + ' ' + tm + ' 2층 회의실" 처럼 말씀하시면') + ' 채워 드립니다.');
        var aw9 = {}, off8 = []; try { aw9 = awayOf([].concat.apply([], Object.keys(G.T || {}).map(function (x) { return G.T[x]; }))); } catch (e) { aw9 = {}; } P.forEach(function (n) { var e = mailOf(G, n), z = (e && aw9[e] || []).filter(function (x) { return x.a <= dt.t && x.b >= dt.t; })[0]; if (z) off8.push(n + ' 님 ' + z.w + ' ' + md(z.a) + '~' + md(z.b)); });
        if (off8.length) { say('⚠️ **' + wd9(dt.t) + ' 에 자리를 비우시는 분이 있습니다**\n' + off8.map(function (s) { return '- ' + s; }).join('\n') + '\n\n본인이 메일에 적은 날짜입니다. 이대로 하실지 다른 날로 하실지 보세요. 초안은 아래에 만들어 두었습니다.'); }
        return ndvDraft(o, P, G, '[킥오프 회의 안내] ' + nm + ' ' + md(dt.t), bd, (off9(dt.t) ? '⚠️ ' + wd9(dt.t) + ' 는 쉬는 날입니다. ' : '') + '킥오프 안내');
    }
    function ndvDraft(o, P, G, sj, bd, ti) { var E = P.map(function (n) { return mailOf(G, n); }), bad = P.filter(function (n, i) { return !E[i]; }); NDV9 = o; return draft9(o, bad.length ? '' : E.join(', '), sj, bd + (bad.length ? '\n\n⚠️ 메일 주소를 하나로 못 정한 분: ' + bad.join(', ') + '. 주소를 확인하신 뒤 보내세요.' : ''), ti); }
    /** 메일 초안을 보여 주고 발송 단추를 단다 — 누르는 것은 사람 */
    function draft9(o, to, sj, bd, ti) {
        var t = '✉️ **' + ti + ' 메일 초안**(아직 보내지 않았습니다)\n\n받는 사람: ' + (to || '[받는 분]') + '\n제목: ' + sj + '\n\n' + bd, d9 = !to || window._tgqaRemote || !window._qaMakeWriteDraft ? null : window._qaMakeWriteDraft('gw_mail_send', { to: to, subject: sj, body: bd }, { steps: [{ rows: String(to).split(/\s*,\s*/).map(function (e) { return { email: e }; }) }], question: '메일 초안' });
        if (d9 && d9.ok && window._ganttQaShowConfirmButtons) { window._ganttQaShowConfirmButtons(t + '\n\n아래 [✅ 발송]을 누르셔야 나갑니다. 보내면 되돌릴 수 없습니다.', [{ label: '✅ 발송', value: '발송', style: 'confirm' }, { label: '취소', value: '쓰기취소', style: 'cancel' }]); SAID = window._ganttQaHistory[window._ganttQaHistory.length - 1]; OURS.push(SAID); if (window._renderGanttQaMessages) window._renderGanttQaMessages(); } else say(t); o.at = Date.now(); o.msg = SAID; return true;
    }
    function meetQ(q) { q = String(q || ''); return q.length <= 60 && /s\s*&\s*op|에스\s*앤\s*오피|수급\s*회의|(생산|출하)\s*(일정\s*|계획\s*|점검\s*)?회의/i.test(q) && /말할|말해야|말씀|할\s*말|얘기|이야기|발언|발표|꺼낼|물어볼|안건|준비|챙길|챙겨야/.test(q) && !/회의록|지난|저번|어제|언제|몇\s*시|누가|참석|메일|초대|잡아|예약|님\s*(이|께|한테)/.test(q); }
    function meetSay(I, ev) {
        var k = function (n) { return I.filter(function (x) { return x.kind === n; }); }, bad = k('ship').filter(function (x) { return x.warn; }), fine = k('ship').filter(function (x) { return !x.warn; }), wait = I.filter(function (x) { return /^(apv|nudge)$/.test(x.kind) && /생산 전 확인/.test(x.short || ''); }), plan = k('plan'), nw = '';
        var no = function (x) { return noMark(x.line).replace(/^\[[^\]]*\]\s*/, ''); }, P9 = plan.map(function (x) { return no(x).replace(/ 그 뒤 (\d+\/\d+ 에 .{2,20}? 님이 새 일정 메일\([^\n]*?열어 보세요)/, function (z, a) { nw = a; return ''; }); }), n = 0, g = function (h, L) { return L.length ? '\n\n**' + h + '**\n' + L.map(function (s) { return ++n + '. ' + s; }).join('\n') : ''; };
        if (!I.length || !(bad.length + wait.length + plan.length + fine.length)) return '📣 회의에서 말씀하실 생산·출하 이야기를 메일과 결재 문서함에서 못 찾았습니다.';
        return '📣 **' + (ev || '회의') + '에서 말씀하실 것' + (bad.length ? ' — 고객에게 말한 출하일과 생산일이 어긋난 것 ' + bad.length + '건부터' : '') + '**' + g('먼저 정해야 할 것', bad.map(function (x) { return no(x) + (x.miss ? '. **정할 것: 언제 나가는지, 고객께 누가 알리는지**' : '. **정할 것: 출하일을 다시 알릴지, 생산을 당길지**'); })) + g('생산 전에 끝나야 할 것', wait.map(function (x) { return x.short; })) + g('내 제품 생산', P9) + g('날짜가 맞는 출하', fine.map(no))
            + (nw ? '\n\n⚠️ 회의 전에 확인하실 것: 위 생산일보다 늦게 ' + nw + '.' : '') + '\n\n메일·결재 문서함·생산 일정표에서 읽은 것만입니다. 재고와 판매 계획 수량은 들어 있지 않습니다.';
    }
    /* 📝 회의가 끝난 뒤 말로 적는 것 — "회의 끝났어, 정한 거 적을게" 뒤의 한 줄이 자재 번호 조회로 새고, 고객 메일로도 다음 날 할 일로도 이어지지 않았다(2026-12-31).
       붙여 넣은 긴 메모(memo)와 달리 사람이 적어 달라고 한 것이라 내 에이전트 기록에 남긴다(다른 분은 안 본다). "지워줘" 로 지운다. AI 0회 */
    var DEC9 = null;
    function decShip(nm) { return (mem().dec || []).filter(function (r) { return r.ship && (r.no || []).some(function (n) { return String(nm || '').indexOf(n) >= 0; }); }).pop() || null; }
    function decLive() { var z = (window._ganttQaHistory || []).slice(-1)[0]; return !!(DEC9 && z && z === DEC9.msg && Date.now() - DEC9.at < 36e5); }
    function decOpen() { return (mem().dec || []).filter(function (r) { return !r.done; }); }
    /** 순수 함수 — 적은 출하일을 고쳐 말한 것("아니야 1/22야", "1/20 말고 1/22") → 새 날짜 | 0 (2026-12-31) */
    function decFix(q, now) {
        q = String(q || '').trim(); if (q.length > 40 || /[?？]|메일|생산|조립|회의|지워|취소|지났|아직/.test(q)) return 0; var s = q.replace(/^.*?(말고|아니고|아니라)\s*/, ''), cue = s !== q || /^(아니|아냐|잘못|정정|다시|참[,\s]|아[,\s])/.test(q) || /(고쳐|바꿔|수정|정정)\S*\s*(줘|주세요)?[.!]*$/.test(q); if (!cue || !/\d{1,2}\s*(\/|월|일)/.test(s)) return 0;
        var d = memoDate(s.replace(/(\d일)\s*(이야|이에요|입니다|이었어|였어|로|이요|야|요)(?=\s|[.!]|$).*$/, '$1'), now); return d && d.t && !d.rel ? d.t : d && d.t && /\d일/.test(s) ? d.t : 0;
    }
    function decQ(q, live, open) {
        q = String(q || '').trim(); if (!q || q.length > 400) return ''; if (live === undefined) live = decLive(); if (decShipQ(q, Date.now())) return 'ship'; if (/^(방금\s*)?(적은\s*)?출하일?\S{0,2}\s*(적은\s*(거|것)\s*)?(지워|취소|삭제)\S*\s*(줘|주세요)?[.!]*$/.test(q) && (open || decOpen()).some(function (r) { return r.sure; })) return 'shipdel'; if (!live && DEC9 && DEC9.ids && Date.now() - DEC9.at < 18e5 && /^(방금\s*(거|것)?\s*)?지워\s*(줘|주세요)[.!]*$/.test(q) && (open || decOpen()).some(function (r) { return DEC9.ids.indexOf(r.id) >= 0; })) return 'delq'; var st = /기로\s*(했|함|하였|합의|결정)|기로$|기로\s*[.,]|하자고|미루|정했|결정했|까지\s*\S{1,12}\s*(하기|보내기|주기)/, wr = /(메일|글)\S{0,2}\s*(좀\s*)?(써|만들|작성)|써\s*줘/;
        if (/^(오늘\s*|방금\s*|아까\s*)?(회의|미팅)(가|는|에서)?\s/.test(q) && /(정한|결정한|합의한)\s*(거|것|건|내용|일)/.test(q) && q.length < 60 && !/메일|회의록|프로젝트/.test(q)) return /보여|뭐|알려|목록/.test(q) ? 'list' : /적|기록|남길|말할게|부를게/.test(q) ? 'open' : '';
        if (/^(오늘\s*|방금\s*|아까\s*)?(회의|미팅)에서\s/.test(q) && st.test(q) && !/[?？]/.test(q) && !wr.test(q)) return 'add';
        if (live && decFix(q, Date.now()) && (open || decOpen()).some(function (r) { return r.ship && (DEC9 || {}).ids && DEC9.ids.indexOf(r.id) >= 0; })) return 'fix';
        if (live) { if (/고객/.test(q) && wr.test(q)) return 'cust'; if (/영업/.test(q) && wr.test(q)) return 'sales'; if ((open || decOpen()).some(function (r) { return r.ship && DEC9 && (DEC9.ids || []).indexOf(r.id) >= 0; })) { if (/생산|공장/.test(q) && wr.test(q)) return 'prod'; if (/^(그럼\s*|이제\s*)?(그\s*|알리는\s*|알릴\s*)?(메일|글)\S{0,2}\s*(좀\s*)?(써|만들|작성)/.test(q)) return 'sales'; if (/누구|누가|어디/.test(q) && /알려|알리|말해|전해|연락|얘기/.test(q)) return 'tell'; } if (/^(방금\s*|이거\s*|그거\s*|적은\s*거\s*|다\s*)*(지워|취소|삭제)\S*\s*(줘|주세요)?[.!]*$/.test(q) || q.length < 30 && /(지워|삭제해)\s*(줘|주세요)[.!]*$/.test(q)) return 'del';
            if (/^\S+(\s\S+)?\s*까지\s*(야|요|로|로\s*해\s*줘|할게)?[.!]*$/.test(q) && q.length < 20) return 'due'; if (!/[?？]|뭐|알려\s*줘|보여\s*줘/.test(q) && !wr.test(q) && (st.test(q) || /^(내가|제가)\s/.test(q))) return 'add'; }
        if (/(했어|했다|했음|말했\S*|보냈\S*|알렸\S*|끝냈\S*|끝났\S*)[.!]*$/.test(q) && q.length < 30 && !/기로/.test(q) && decHit(q, open || decOpen())) return 'done'; return '';
    }
    /** "셔플러 출하일 1/22 로 정해졌어" — 적겠다고만 하고 적지 않아 다음 날에도 '정할 것' 으로 나왔다(2026-12-31) */
    function decShipQ(q, now) { q = String(q || '').trim(); if (q.length > 60 || /[?？]|아직|안\s*(정|나)|생산일|납기|(메일|글)\S{0,2}\s*써|일정에\s*(추가|등록)/.test(q) || !/출하/.test(q) || !/(정해졌|정했|확정(됐|했|이야|임|함)|바뀌었|바꿨|미뤄졌|미뤘|로\s*(하기로|가기로)\s*했)/.test(q)) return 0; var d = memoDate(q, now); return d && d.t && !d.rel ? d.t : 0; }
    /** 말에 적힌 제품·수량과 맞는 어긋난 출하. 여럿이면 사람에게 묻는다 */
    function decShipPick(L, q) { var u = String(q).toUpperCase(), W = (u.match(/[A-Z]{4,}|(?<!\d)5\d{5}(?!\d)/g) || []), n = (/(\d+)\s*대/.exec(q) || [])[1]; return L.filter(function (x) { var t = String(x.nm).toUpperCase(); return W.every(function (w) { return t.indexOf(w) >= 0; }) && (!n || t.indexOf(' ' + n + '대') >= 0); }); }
    /** 고객께 알린 뒤 — 정한 날의 출하 약속으로 바꾼다. 정한 날이 없으면 뺀다 */
    function shipDone9(x, M, t) { if (x.kind !== 'ship' || !x.warn || !((M || {}).seen || {})[missKey9(x)]) return x; var r = decShip(x.nm); return r && r.ship >= t ? Object.assign({}, x, { warn: false, miss: 0, pd: 0, due: r.ship, short: md(r.ship) + ' 출하 약속: ' + x.nm, line: '- [고객에게 말한 출하일] ' + x.nm + ' **' + md(r.ship) + ' 출하** — ' + md(r.t) + ' 에 정해서 알리신 날짜' }) : null; }
    function decKey(s) { return String(s || '').replace(/[,.()]/g, ' ').split(/\s+/).map(function (w) { return w.replace(/(에게|한테|에|께|을|를|은|는|이|가|으로|로)$/, ''); }).filter(function (w) { return w.length > 1 && !/^(말하기|보내기|알리기|하기|다시|내일|오늘|회의|출하|일정|메일|그거|이거|다|전부)$/.test(w); }); }
    function decHit(q, L) { var W = decKey(String(q).replace(/\S+[.!]*$/, '')); return W.length ? L.filter(function (r) { return r.k === 'me' && W.some(function (w) { return decKey(r.s).indexOf(w) >= 0; }); })[0] || null : null; }
    function decPast(s) { var a = String(s).replace(/^.*(까지|전에|안에)\s+/, '').trim().split(/\s+/).slice(-2).join(' '); return a.replace(/보내기$/, '보냈어').replace(/알리기$/, '알렸어').replace(/하기$/, '했어').replace(/기$/, '기 끝냈어'); }
    /** 순수 함수 — 말을 줄로 가른다. 출하 날짜는 정한 내용이지 기한이 아니다. names 는 주소록 이름 */
    function decCut(q, now, names) {
        var last = '', body = String(q || '').replace(/^(오늘\s*|방금\s*|아까\s*)?(회의|미팅)에서\s*/, ''); return body.split(/\n+|;|,\s*|\.\s+|(?:했고|하고|했으며)\s+(?=내가|제가|[가-힣]{2,4}\s*(?:책임|매니저|팀장|님))/).map(function (s) { return s.trim().replace(/^(그리고|그|또)\s+/, ''); }).filter(function (s) { return s.length > 3; }).slice(0, 12).map(function (s, i) {
            var me9 = /^(내가|제가|나는|저는)\s+/.exec(s), m = /^([가-힣]{2,4}?)\s*(?:책임매니저|책임|매니저|팀장|부장|님)*\s*(?:님)?(?:이|가)\s+/.exec(s), them = !me9 && m && (names || []).indexOf(m[1]) >= 0 ? m[1] : '', t = s.slice(me9 ? me9[0].length : them ? m[0].length : 0).replace(/기로\s*(?:했\S*|함|하였\S*|합의\S*|결정\S*)?[.!]*$/, me9 || them ? '기' : '기로 함');
            var dl = /까지|전에|안에/.test(s) || (me9 || them) && /오늘|내일|모레|요일|이번\s*주|다음\s*주/.test(s), d = memoDate(s, now), o = { k: me9 ? 'me' : them ? 'you' : 'dec', w: them, s: t, due: dl && d && d.t ? d.t : 0, no: (s.match(/(^|\D)5\d{5}(?!\d)/g) || []).map(function (z) { return z.slice(-6); }), ship: /출하/.test(s) && d && !d.rel && !dl ? d.t : 0 };
            if (o.k === 'dec') last = t; else if (last) o.ctx = last; return o; });
    }
    function decSay(L, now) {
        var g = function (h, k, f) { var A = L.filter(function (r) { return r.k === k; }); return A.length ? '\n\n**' + h + '**\n' + A.map(f).join('\n') : ''; }, nd = L.filter(function (r) { return r.k === 'me' && !r.due; }).length;
        return '📝 **적었습니다**' + g('정한 것', 'dec', function (r) { return '- ' + r.s; }) + g('내가 할 일', 'me', function (r) { return '- ' + r.s + (r.ctx ? ' (' + r.ctx + ')' : '') + ' · ' + (r.due ? wd9(r.due) + ' 까지' + (off9(r.due) ? ' ⚠️ 쉬는 날입니다' : '') : '기한 없음'); }) + g('다른 분이 할 일', 'you', function (r) { return '- ' + r.w + ' 님: ' + r.s + (r.due ? ' · ' + wd9(r.due) + ' 까지' : ''); })
            + (L.some(function (r) { return r.k === 'me'; }) ? '\n\n내가 할 일은 "오늘 뭐부터", "이번 주 계획", "이번 달에 할 일" 에 나옵니다.' + (nd ? ' 기한이 있으면 "금요일까지" 처럼 말씀해 주세요.' : '') + ' 끝내시면 "' + decPast(L.filter(function (r) { return r.k === 'me'; })[0].s) + '" 라고 하세요.' : '') + (L.some(function (r) { return r.ship; }) ? '\n이어서 "영업에 보낼 메일 써줘", "고객한테 알릴 메일 써줘" 라고 하실 수 있습니다.' : '') + '\n잘못 적었으면 "지워줘" 라고 하세요. 다른 분 화면에는 나오지 않습니다.';
    }
    /** 남은 약속(내가 할 일만)을 할 일 줄로. 기한이 없으면 없다고 둔다. inner 는 고객에게 나가는 글의 재료로 쓰지 말라는 표시 */
    function decItems(R) { return (R || decOpen()).filter(function (r) { return r.k === 'me' && !r.done; }).map(function (r) { var w = r.s + (r.ctx ? ' (' + r.ctx + ')' : ''); return { kind: 'dec', inner: 1, src: '회의에서 적은 것', short: '회의에서 하기로 한 것: ' + cut(w, 70) + (r.due ? ' (기한 ' + md(r.due) + ')' : ''), sj: r.s, who: '', t: r.t, due: r.due || 0, nd: !r.due, line: '- [회의에서 적은 것 — 내가 할 일, 사내용(고객 글에 쓰지 않음)] ' + w + ' · 적은 날 ' + md(r.t) + ' · ' + (r.due ? '기한 ' + md(r.due) : '기한 안 정함') }; }); }
    /** 순수 함수 — S = { no, nm, n, old, was, plan, planAt }. 고객 글엔 제품 코드·생산일·까닭을 넣지 않는다 */
    function decCust(S, my, now) {
        var E = function (d) { var x = new Date(d); return ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][x.getMonth()] + ' ' + x.getDate() + ', ' + x.getFullYear(); }, p = (S.nm || '[Product name]') + (S.n ? ' (' + S.n + ' units)' : '');
        return 'Subject: Updated ship date - ' + (S.nm || '[Product name]') + '\n\nDear [Name],\n\nWe would like to update the ship date for ' + p + '.\nThe new ETD from Korea is ' + E(S.d) + (S.old && S.old !== S.d ? ' (previously ' + E(S.old) + ')' : '') + '.\n' + (S.old && S.d > S.old ? 'We apologize for the change. ' : '') + 'We will share the shipping details once the goods have left our facility.\n\nPlease let us know if you have any questions.\n\nBest regards,\n' + my;
    }
    function decSales(S, my, who) {
        return '안녕하십니까 ' + my + ' 입니다.\n' + (who || '[이름]') + ' !\n' + (S.sure ? '' : '회의에서 ') + [S.no, S.nm, S.n ? S.n + '대' : ''].filter(Boolean).join(' ') + (S.sure ? ' 출하가 ' + md(S.d) + ' 로 정해졌습니다.' : ' 출하를 ' + md(S.d) + ' 로 다시 알리기로 했습니다.') + (S.old ? '\n- 고객 회의록에 적힌 출하일: ' + md(S.old) : '') + (S.plan ? '\n- 생산 예정: ' + md(S.plan) + (S.planAt ? ' (' + md(S.planAt) + ' 일정 메일)' : '') : '') + '\n고객께 알려 주시고, 알리신 뒤 회신 부탁드립니다.\n수고하십시요.';
    }
    /** 순수 함수 — 정한 출하일을 알릴 분 */
    function decTell(S, sales, plan) { var a = String(sales || '').split(/\s*,\s*/)[0]; return '🙋 **' + (a ? hon(a) + '께 먼저 알리세요**' : '영업 담당께 먼저 알리세요**') + '\n\n- 영업' + (a ? ' ' + hon(a) : '(담당 이름을 못 찾음)') + ': 고객께 ' + (S.old ? md(S.old) + ' → ' : '') + md(S.d) + ' 로 바뀐 것을 알리는 분입니다\n- 생산 일정' + (plan ? ' ' + hon(plan) : '') + ': ' + (S.plan ? md(S.plan) + ' 부터 만들어 ' : '') + md(S.d) + ' 에 나갈 수 있는지 확인할 분입니다\n\n회의에 같이 계셨던 분은 빼셔도 됩니다. 누가 정했고 누가 들었는지는 앱이 모릅니다. 고객께는 직접 알리지 마시고 영업을 거치세요.\n\n이어서 "메일 써줘"(영업), "생산에도 메일 써줘".'; }
    async function decShipGo(q0) {
        var now = Date.now(), sd = decShipQ(q0, now), b = push('ai', '🚢 어느 출하인지 보는 중…', { pending: true }), L = [], ok = 0; try { var r = await todo({ max: 80, ms: 60000 }); ok = r.ok; L = r.items.filter(function (x) { return x.kind === 'ship' && x.nm; }).concat(await missShips()); } catch (e) { L = []; }
        var i = window._ganttQaHistory.indexOf(b); if (i >= 0) window._ganttQaHistory.splice(i, 1); var A = decShipPick(L, normQ9(q0)), Z = A.filter(function (x) { return x.warn; }); if (Z.length === 1) A = Z;
        if (A.length !== 1) { say((A.length ? '어느 출하인지 하나로 정하지 못했습니다. 제품과 수량을 같이 말씀해 주세요.\n' + A.slice(0, 5).map(function (x) { return '- ' + x.nm + ' (고객에게 말한 출하 ' + md(x.due) + ')'; }).join('\n') : ok ? '그 제품의 출하 약속을 고객 회의록에서 찾지 못했습니다.' : '출하 일정을 읽지 못했습니다.') + '\n\n아직 아무것도 적지 않았습니다.'); return true; }
        var x = A[0], o = { id: now + '_s', t: now, at: now, k: 'dec', w: '', s: x.nm + ' 출하 ' + md(sd) + ' 로 정함', due: 0, no: String(x.nm).match(/5\d{5}/g) || [], ship: sd, sure: 1 };
        if (!o.no.length) { say('이 출하는 제품 번호를 몰라 적지 못했습니다. 아직 아무것도 적지 않았습니다.'); return true; }
        await edit(function (d) { d.dec = (d.dec || []).filter(function (r) { return !(r.sure && r.no.join() === o.no.join()); }).concat([o]); if (d.seen) delete d.seen[missKey9(x)]; });
        say('📝 **적었습니다: ' + x.nm + ' 출하 ' + wd9(sd) + '**' + (x.pd && sd < x.pd ? '\n⚠️ 생산 예정이 ' + md(x.pd) + ' 이라 출하가 더 빠릅니다. 날짜를 다시 확인하세요.' : '') + (off9(sd) ? '\n⚠️ 쉬는 날입니다.' : '') + '\n- 고객 회의록에 적힌 출하일: ' + md(x.due) + (x.pd ? '\n- 생산 예정: ' + md(x.pd) : '') + '\n\n고객께 알리는 일이 남았습니다. 할 일에 "고객께 알릴 것" 으로 나옵니다.\n이어서 "영업에 보낼 메일 써줘" 라고 하실 수 있고, 알리신 뒤에는 "출하일 알렸어" 라고 하세요.\n잘못 적었으면 "지워줘". 다른 분 화면에는 나오지 않습니다.');
        DEC9 = { ids: [o.id], at: Date.now(), msg: SAID }; return true;
    }
    async function dec(q0, k) {
        push('user', q0); if (k === 'ship') return await decShipGo(q0); if (k === 'delq') { var Q9 = decOpen().filter(function (r) { return DEC9.ids.indexOf(r.id) >= 0; }); say('무엇을 지울까요? 방금 적으신 것은 이렇습니다.\n' + Q9.map(function (r) { return '- ' + r.s; }).join('\n') + '\n\n' + (Q9.some(function (r) { return r.sure; }) ? '이것을 지우시려면 "출하일 지워줘"' : '지우시려면 한 번 더 "지워줘"') + ' 라고 하세요. 아직 아무것도 지우지 않았습니다.'); if (!Q9.some(function (r) { return r.sure; })) { DEC9.at = Date.now(); DEC9.msg = SAID; } return true; } if (k === 'shipdel') { var X9 = decOpen().filter(function (r) { return r.sure; }).pop(); await edit(function (d) { d.dec.forEach(function (r) { if (r.id === X9.id) { r.done = r.at = Date.now(); r.s = ''; r.no = []; r.ship = 0; } }); }); say('🧹 지웠습니다: ' + X9.s + '. 할 일에는 다시 "정할 것" 으로 나옵니다.'); DEC9 = null; return true; } var now = Date.now(), end = function (s) { say(s); DEC9 = Object.assign(DEC9 || {}, { at: Date.now(), msg: (window._ganttQaHistory || []).slice(-1)[0] }); return true; }, L = (mem().dec || []), mine = function () { var ids = (DEC9 || {}).ids || []; return (mem().dec || []).filter(function (r) { return ids.indexOf(r.id) >= 0 && !r.done; }); };
        if (k === 'open') { DEC9 = { ids: [] }; return end('📝 말씀하세요. 한 줄에 하나씩, 또는 쉼표로 나눠 적으시면 됩니다.\n예: "출하는 3/8 로 다시 알리기로 했어, 내가 금요일까지 영업에 말하기로 함"\n정한 것, 내가 할 일, 다른 분이 할 일로 나눠 적습니다.'); }
        if (k === 'list') { var A = L.filter(function (r) { return !r.done && now - r.t < 21 * DAY; }); if (!A.length) { say('📝 적어 두신 것이 없습니다. "회의 끝났어, 정한 거 적을게" 라고 하시면 적습니다.'); return true; } DEC9 = { ls: 1, ids: A.map(function (r) { return r.id; }) }; return end(decSay(A, now).replace('**적었습니다**', '**회의에서 정한 것**(최근 3주)').replace('잘못 적었으면 "지워줘" 라고 하세요.', '하나를 지우시려면 "도면 지워줘" 처럼 그 줄의 낱말로 말씀하세요.')); }
        if (k === 'done') { var h = decHit(q0, decOpen()); await edit(function (d) { d.dec.forEach(function (r) { if (r.id === h.id) { r.done = Date.now(); r.at = r.done; } }); }); say('✅ "' + h.s + '" 을 끝낸 것으로 적었습니다.'); return true; }
        if (k === 'add') {
            if (MEMOP9.test(q0)) return end('✋ 개인이나 인사에 관한 말이 있어 적지 않았습니다.'); var C = decCut(hs9(q0), now, bookOf().map(function (b) { return b.name; })).map(function (o, i) { return Object.assign(o, { id: now + '_' + i, t: now, at: now }); }); if (!C.length) return end('적을 내용을 알아듣지 못했습니다. 무엇을 하기로 했는지 적어 주세요.');
            await edit(function (d) { d.dec = (d.dec || []).concat(C); }); DEC9 = { ids: C.map(function (r) { return r.id; }) }; return end(decSay(C, now)); }
        var M = mine(); if (k === 'del') { var W9 = decKey(q0).filter(function (w) { return !/^(지워|지워줘|취소|취소해|삭제|삭제해|삭제해줘|줘|주세요|방금|적은|거)$/.test(w); }), n; if (W9.length) M = M.filter(function (r) { var K = decKey(r.s + ' ' + (r.w || '')); return W9.every(function (w) { return K.indexOf(w) >= 0; }); }); else if (DEC9.ls && M.length > 1) return end('✋ 여러 건을 한꺼번에 지우지는 않습니다. "도면 지워줘" 처럼 지울 줄의 낱말로 말씀하세요.'); n = M.length; if (!n) return end('그 낱말이 든 것을 찾지 못해 아무것도 지우지 않았습니다.'); await edit(function (d) { d.dec.forEach(function (r) { if (M.some(function (x) { return x.id === r.id; })) { r.done = r.at = Date.now(); r.s = r.ctx = r.w = ''; r.no = []; } }); }); say('🧹 적은 것 가운데 ' + n + '가지를 지웠습니다.'); DEC9 = null; return true; }
        if (k === 'due') { var dd = memoDate(q0, now), me9 = M.filter(function (r) { return r.k === 'me' && !r.due; }); if (!dd || !dd.t || !me9.length) return end('기한을 적을 일을 찾지 못했습니다.'); await edit(function (d) { d.dec.forEach(function (r) { if (me9.some(function (x) { return x.id === r.id; })) { r.due = dd.t; r.at = Date.now(); } }); }); return end('📝 ' + me9.map(function (r) { return '"' + r.s + '"'; }).join(', ') + ' 의 기한을 ' + wd9(dd.t) + ' 까지로 적었습니다.' + (off9(dd.t) ? ' ⚠️ 쉬는 날입니다.' : '')); }
        if (k === 'fix') {
            var F9 = M.filter(function (r) { return r.ship; }), nd = decFix(q0, now), od = F9[0] ? F9[0].ship : 0; if (F9.length !== 1) return end('출하 날짜를 여러 개 적으셔서 어느 것인지 정하지 못했습니다. 제품과 날짜를 같이 말씀해 주세요. 아직 바꾸지 않았습니다.'); if (nd === od) return end('📝 이미 ' + wd9(od) + ' 로 적혀 있습니다.');
            await edit(function (d) { d.dec.forEach(function (r) { if (r.id === F9[0].id) { r.s = String(r.s).split(md(od)).join(md(nd)); r.ship = nd; r.at = Date.now(); } }); }); var pw9 = window._qaPendingWrite, dr9 = pw9 && JSON.stringify(pw9).indexOf(md(od)) >= 0; if (dr9) { window._qaPendingWrite = null; window._ganttQaPendingConfirmButtons = null; }
            var pl9 = 0; try { pl9 = ((((await todo({ max: 80, ms: 20000 })).items || []).filter(function (x) { return x.kind === 'ship' && F9[0].no.some(function (n) { return String(x.nm).indexOf(n) >= 0; }); })[0]) || {}).pd || 0; } catch (e) { pl9 = 0; }
            return end('📝 **고쳤습니다: ' + String(F9[0].s).replace(/\s*출하\s*\d+\/\d+.*$/, '') + ' 출하 ' + md(od) + ' → ' + wd9(nd) + '**' + (pl9 && nd < pl9 ? '\n⚠️ 생산 예정이 ' + md(pl9) + ' 이라 출하가 더 빠릅니다. 날짜를 다시 확인하세요.' : '') + (off9(nd) ? '\n⚠️ 쉬는 날입니다.' : '') + (dr9 ? '\n\n' + md(od) + ' 로 쓴 메일 초안은 치웠습니다. 보내지 않았습니다.' : '') + '\n\n' + md(od) + ' 로 이미 알리신 분이 있으면 다시 알리셔야 합니다. 앱은 누구에게 말씀하셨는지 모릅니다.\n이어서 "메일 써줘"(영업), "생산에도 메일 써줘".');
        }
        var Z = M.filter(function (r) { return r.ship; })[0]; if (!Z) return end('방금 적은 것에 출하 날짜가 없어 글을 만들지 않았습니다. 무엇을 알릴지 말씀해 주세요.');
        var b = push('ai', '✉️ 출하와 생산 날짜를 맞춰 보는 중…', { pending: true }), S = { no: Z.no[0] || '', d: Z.ship, sure: Z.sure }, who = '', to = ''; try { var r9 = await todo({ max: 80, ms: 60000 }), MS9 = await missShips(), I = (r9.items || []).concat(MS9), sh = I.filter(function (x) { return x.kind === 'ship' && S.no && String(x.nm).indexOf(S.no) >= 0; })[0], pl = I.filter(function (x) { return x.kind === 'plan' && S.no && String(x.sj).indexOf(S.no) >= 0; })[0]; if (sh) { S.nm = String(sh.nm).split(S.no)[0].trim(); S.n = +(/(\d+)대/.exec(sh.nm) || [])[1] || 0; S.old = sh.due; } if (pl) { S.pw = pl.who || ''; S.plan = pl.due || 0; S.planAt = pl.t; } var d8 = await TODO9.p, c = (d8.C || []).concat(shipCards(d8.G, MS9.filter(function (x) { return x.raw; }).map(function (x) { return x.raw; }), {})).filter(function (x) { return x.shipc && (!S.nm || JSON.stringify([x.sj, x.txt, x.f]).toUpperCase().indexOf(S.nm.split(' ')[0].toUpperCase()) >= 0); })[0]; if (c) { who = c.who; to = c.to; } } catch (e) { /* 못 읽은 것은 빈칸으로 */ }
        var i = window._ganttQaHistory.indexOf(b); if (i >= 0) window._ganttQaHistory.splice(i, 1); if (k === 'tell') return end(decTell(S, who, S.pw)); if (k === 'prod') { var G8 = null; try { G8 = (await TODO9.p).G; } catch (e) { G8 = null; } return draft9(DEC9, G8 && S.pw ? mailOf(G8, S.pw) : '', '[출하 일정] ' + [S.nm || S.no, S.n ? S.n + '대' : ''].filter(Boolean).join(' ') + ' ' + md(S.d) + ' 출하', '안녕하십니까 ' + ((G8 && G8.my) || '') + ' 입니다.' + (S.pw ? '\n' + hon(S.pw) + ' !' : '') + '\n' + [S.no, S.nm, S.n ? S.n + '대' : ''].filter(Boolean).join(' ') + ' 출하를 ' + md(S.d) + ' 로 정했습니다.' + (S.plan ? '\n일정 메일의 생산 예정은 ' + md(S.plan) + ' 입니다.' : '') + '\n' + md(S.d) + ' 에 나갈 수 있게 생산과 포장, 출하 검사가 끝나는지 확인 부탁드립니다.\n어려우면 가능한 날짜와 수량을 알려 주시기 바랍니다.\n수고하십시요.', '생산에 알릴'); } var my = (window.getActiveUserName && window.getActiveUserName()) || '', id = String((window._qaMailId9 && window._qaMailId9(me())) || me()).toLowerCase(), m9 = /^([a-z]{1,2})([a-z]{3,7})\d*$/.exec(id), ck = (S.plan && S.plan > S.d ? '\n⚠️ 생산 예정이 ' + md(S.plan) + ' 이라 ' + md(S.d) + ' 출하보다 늦습니다. 날짜를 다시 확인하세요.' : '') + (off9(S.d) ? '\n⚠️ ' + wd9(S.d) + ' 는 쉬는 날입니다.' : '');
        if (k === 'cust') return end('✉️ **고객께 알릴 글입니다. 보내지 않았습니다.**' + ck + '\n\n' + decCust(S, m9 ? m9[1].toUpperCase() + ' ' + m9[2].charAt(0).toUpperCase() + m9[2].slice(1) : my, now) + '\n\n받는 분은 정하지 않았습니다. 영업에서 알리시면 이 글을 넘기세요. 제품 코드, 생산 예정일, 늦어지는 까닭은 넣지 않았습니다.' + (S.nm ? '' : ' 제품 이름과 전에 알린 날짜는 찾지 못해 비워 두었습니다.'));
        var sj = '[출하 일정] ' + [S.nm || S.no, S.n ? S.n + '대' : ''].filter(Boolean).join(' ') + ' ' + md(S.d) + ' 로 고객께 알림 요청', bd = decSales(S, my, who ? hon(String(who).split(/\s*,\s*/)[0]) : ''), e9 = emails(to)[0], d9 = !e9 || window._tgqaRemote || !window._qaMakeWriteDraft ? null : window._qaMakeWriteDraft('gw_mail_send', { to: e9, subject: sj, body: bd }, { steps: [{ rows: [{ email: e9 }] }], question: '메일 초안' }), t = '✉️ **영업에 보내실 메일** (아직 보내지 않았습니다)' + ck + '\n\n받는 사람: ' + (e9 || '[받는 분]') + '\n제목: ' + sj + '\n\n' + bd;
        if (d9 && d9.ok && window._ganttQaShowConfirmButtons) { window._ganttQaShowConfirmButtons(t + '\n\n아래 [✅ 발송]을 누르셔야 나갑니다. 보내면 되돌릴 수 없습니다.', [{ label: '✅ 발송', value: '발송', style: 'confirm' }, { label: '취소', value: '쓰기취소', style: 'cancel' }]); SAID = window._ganttQaHistory[window._ganttQaHistory.length - 1]; OURS.push(SAID); DEC9.at = Date.now(); DEC9.msg = SAID; if (window._renderGanttQaMessages) window._renderGanttQaMessages(); return true; }
        return end(t);
    }
    /* 🎙 회의 직전 — "오늘 회의에서 내가 말할 것만" 에 이어 "팀장님이 물어볼 만한 것"·"그거 답 뭐라고 하면 돼"·"모르는 건 뭐라고 할까"(2026-12-31).
       간트의 지난 줄을 할 말로 내고, 확인되지 않은 "진행 중입니다" 를 답으로 만들던 물음이다. 확인된 할 일 줄에서만 말을 만들고, 모르는 것은 누구께 확인할지로 적는다(AI 0회) */
    var BRF9 = null, BRFW9 = /^(?:그럼|혹시|이제|자|나|내|내가|제가|오늘\S{0,2}|지금|이번|이따|곧|아침\S{0,2}|회의\S{0,4}|주간회의\S{0,2}|팀회의\S{0,2}|들어가는데|들어가기|들어가|전에|팀장님\S{0,2}|팀장이|말할|말해야|말씀드릴|얘기할|이야기할|꺼낼|할|해야|하면|될|돼|되지|되나|말|얘기|이야기|말만|거|거만|것|것만|건|게|만|만한|물어볼|물어볼만한|물어보실|물어보실만한|물어보면|질문할|질문하실|질문|예상|예상질문|예상질문은|답|답은|답을|대답|대답은|그거|그건|그거에|그|각각|뭐|뭐야|뭐지|뭘|뭐라고|뭐라|어떻게|할까|하지|해|답해|대답해|말해|모르는|모르겠는|모르면|모를|때|때는|건\S?|거는|것은|알려\S{0,2}|뽑아\S{0,2}|정리\S{0,3}|골라\S{0,2}|짧게|줘|주세요|좀|다)$/;
    function brfQ(q) {
        q = String(q || '').replace(/[?.!,~]/g, ' ').trim(); if (!q || q.length > 45 || !q.split(/\s+/).every(function (w) { return BRFW9.test(w); })) return '';
        var z = (window._ganttQaHistory || []).slice(-1)[0], live = BRF9 && z && z === BRF9.msg && Date.now() - BRF9.at < 36e5; if (/모르|모를/.test(q) && /뭐라|어떻게|말/.test(q)) return live || /회의|팀장/.test(q) ? 'unk' : ''; if (live && /답/.test(q) && /뭐라|어떻게|알려|정리|할까/.test(q)) return 'ans';
        if (/팀장/.test(q) && /물어|질문/.test(q) || live && /예상\s*질문|물어(볼|보실)/.test(q)) return 'ask'; return /회의/.test(q) && /(말|얘기|이야기|말씀드릴|꺼낼)\s*(할|해야|만|것|거)?/.test(q) && !/모르|물어|질문|답/.test(q) ? 'say' : '';
    }
    /** 확인된 할 일 줄 → 말할 거리 { say, q, a, unk, d, src }. 비용·근태와 동료가 자리를 비우는 까닭은 넣지 않는다 */
    function brfTopics(I, now) {
        var O = [], add = function (o) { if (!PERS9.test([o.say, o.q, o.a, o.unk].join(' '))) O.push(o); }, nm = function (s) { return String(s || '').split(/\s*,\s*/).filter(Boolean).slice(0, 2).map(function (n) { return hon(n); }).join(', '); }, tt = function (s) { return cut(String(s || '').replace(/^\s*((re|fw|fwd)\s*:\s*)+/i, '').replace(/^(\[[^\]]*\]\s*|\([A-Z]+-\d+\)\s*)+/, '').replace(/^[A-Z0-9]+>[^>\s]+>/, '').replace(/\s*>\s*/g, ' ').trim(), 60); }, t = new Date(now); t.setHours(0, 0, 0, 0); t = +t;
        var pl = I.filter(function (x) { return x.kind === 'plan' && x.due && x.due >= t && x.due <= t + 14 * DAY; }).sort(function (a, b) { return a.due - b.due; }), sh = I.filter(function (x) { return x.kind === 'ship' && x.warn && x.pd > x.due; }), eco = I.filter(function (x) { return x.kind === 'apv' && x.ecos && x.at >= t; }), near = pl.filter(function (x) { return x.due - pl[0].due <= 3 * DAY; });
        if (near.length) {
            var P9 = near.map(function (x) { return String(x.sj).replace(/ 생산$/, '') + ' ' + (x.due === t ? '오늘(' + md(x.due) + ')' : md(x.due)); }).join(', '), asm = (/사전 조립·검토 (\d+\/\d+)/.exec(near[0].line) || [])[1], td = near[0].due < t + DAY, e = eco.filter(function (y) { return y.at <= near[near.length - 1].due + DAY; })[0], tn = e ? nm([].concat.apply([], e.ecos.map(function (z) { return z.turn || []; })).filter(function (n, i, A) { return A.indexOf(n) === i; }).join(',')) : '', n9 = e ? (/설계변경 \d+건(?:\([^)]*\))?/.exec(e.short) || ['설계변경'])[0] : '';
            if (asm && covD9(asm, t) < t) asm = ''; if (e) { var en = String(e.short).match(/5\d{5}/g) || []; if (en.length && near.some(function (x) { return (String(x.sj).match(/5\d{5}/g) || []).some(function (z) { return en.indexOf(z) < 0; }); })) n9 = en.join(', ') + ' 의 ' + n9; }
            add({ d: near[0].due, say: P9 + ' 생산 예정입니다.' + (asm ? ' 사전 조립은 ' + (asm === md(t) ? '오늘(' + asm + ')입니다.' : asm + ' 입니다.') : '') + (e ? ' ' + n9 + '이 아직 결재 중이라 ' + (tn ? tn + '께 ' : '') + '확인하겠습니다.' : ''), q: md(near[0].due) + ' 생산은 문제없나?', a: (e ? n9 + '이 아직 결재 중입니다.' + (tn ? ' 지금 ' + tn + ' 차례입니다.' : '') + (td ? ' 오늘 생산이라 끝났는지 바로 확인하겠습니다.' : (asm ? ' ' + asm + ' 사전 조립' : ' 생산') + ' 전에 끝나야 합니다.') : P9 + ' 예정입니다. 결재 중인 설계변경은 찾지 못했습니다.'), unk: e ? n9 + ' 결재가 언제 끝날지는 ' + (tn ? tn + '께' : '결재하실 분께') + ' 확인하고 말씀드리겠습니다.' : '', src: md(near[0].t) + ' ' + hon(near[0].who) + ' 일정 메일' + (e ? ', 결재 문서함' : '') });
        }
        sh.slice(0, 2).forEach(function (x) { var r9 = decShip(x.nm); if (r9 && r9.sure) { add({ d: x.due, top: 1, say: x.nm + ' 출하는 ' + md(r9.ship) + ' 로 정했습니다. 고객께 알려야 합니다(고객 회의록에는 ' + md(x.due) + ').', q: x.nm + ' 출하는 고객께 알렸나?', a: '출하를 ' + md(r9.ship) + ' 로 정했고, 아직 알렸다고 적은 것은 없습니다.', unk: x.nm + ' 의 새 출하일을 고객께 알렸는지는 영업에 확인하고 말씀드리겠습니다.', src: md(r9.t) + ' 에 적으신 것' }); return; } if (r9) { add({ d: x.due, top: 1, say: x.nm + ' 출하는 ' + md(r9.t) + ' 회의에서 ' + md(r9.ship) + ' 로 다시 알리기로 했습니다.', q: x.nm + ' 출하는 고객께 알렸나?', a: md(r9.t) + ' 회의에서 ' + md(r9.ship) + ' 로 다시 알리기로 했습니다.', unk: x.nm + ' 의 새 출하일을 고객께 알렸는지는 영업에 확인하고 말씀드리겠습니다.', src: md(r9.t) + ' 회의 뒤 적으신 것' }); return; } if (x.miss) { add({ d: x.due, top: 1, say: x.nm + '는 고객 회의록에 ' + md(x.due) + ' 출하로 적혀 있었는데 생산 예정이 ' + md(x.pd) + ' 이라 그날 나가지 못한 것으로 보입니다. 언제 나가는지 정해 고객께 알려야 합니다.', q: x.nm + '는 언제 나가나?', a: '생산 예정이 ' + md(x.pd) + ' 입니다. 새 출하일은 아직 확인되지 않았습니다.', unk: x.nm + '의 새 출하일과 고객께 알렸는지는 영업에 확인하고 말씀드리겠습니다.', src: md(x.t) + ' 고객 회의록, 생산 일정 메일' }); return; } add({ d: x.due, top: 1, say: x.nm + '는 고객 회의록에 출하가 ' + md(x.due) + ' 로 적혀 있는데 생산 예정은 ' + md(x.pd) + ' 입니다. 출하일을 다시 알릴지 생산을 당길지 정해야 합니다.', q: x.nm + '는 ' + md(x.due) + ' 출하 되나?', a: '지금 일정으로는 어렵습니다. 생산 예정이 ' + md(x.pd) + ' 입니다.', unk: x.nm + '의 출하가 늦어지는 것을 고객께 알렸는지는 영업에 확인하고 말씀드리겠습니다.', src: md(x.t) + ' 고객 회의록, 생산 일정 메일' }); });
        I.filter(function (x) { return x.kind === 'nudge' && /고객 승인 확인/.test(x.line || ''); }).slice(0, 2).forEach(function (x) { var s = String(x.sj).replace(/ 고객 승인 확인$/, ''); add({ d: x.at || 9e15, say: s + ' 건은 고객 승인을 기다리고 있습니다.' + (x.at === t ? ' 오늘이 생산 날이라 바로 확인하겠습니다.' : x.at ? ' ' + md(x.at) + ' 생산 전에 받아야 합니다.' : ''), q: s + ' 고객 승인은 받았나?', a: '승인됐다는 글을 아직 받지 못했습니다.', unk: s + ' 이 승인됐는지는 ' + nm(x.who) + '께 확인하고 말씀드리겠습니다.', src: md(x.t) + ' 메일 뒤로 승인 글을 못 찾음' }); });
        I.filter(function (x) { return x.kind === 'nudge' && /조립·생산 앞둔/.test(x.line || '') && !/고객 승인/.test(x.line); }).slice(0, 2).forEach(function (x) { var w = (/(\d+\/\d+) 조립·생산 앞둔/.exec(x.line) || [])[1]; add({ d: x.at || 9e15, say: '"' + tt(x.sj) + '" 건은 ' + md(x.t) + ' 에 ' + nm(x.who) + '께 여쭤 두고 답을 기다립니다.' + (w && covD9(w, t) >= t ? ' ' + w + ' 조립 전에 답이 필요합니다.' : ''), q: '"' + tt(x.sj) + '" 은 어떻게 됐나?', a: md(x.t) + ' 에 여쭤 뒀고 아직 답을 못 받았습니다.', unk: '"' + tt(x.sj) + '" 의 원인과 결론은 ' + nm(x.who) + '께 답을 받는 대로 말씀드리겠습니다.', src: md(x.t) + ' 내가 보낸 메일' }); });
        I.filter(function (x) { return x.kind === 'due' && x.due >= t && /(\d+)명 가운데 (\d+)명만 답함/.test(x.line || ''); }).slice(0, 1).forEach(function (x) { var m = /(\d+)명 가운데 (\d+)명만 답함/.exec(x.line), s = cut(String(x.sj).replace(/^\[[^\]]*\]\s*/, '').replace(/\s*(및\s*제출\s*)?일정\s*안내.*$/, ''), 44); add({ d: x.due, say: '"' + s + '" 자료는 ' + m[1] + '명 가운데 ' + m[2] + '명이 냈습니다. 기한이 ' + md(x.due) + ' 이니 부탁드립니다.', q: '"' + s + '" 자료는 다 모였나?', a: m[1] + '명 가운데 ' + m[2] + '명이 냈습니다. 기한은 ' + md(x.due) + ' 입니다.', unk: '', src: md(x.t) + ' 부탁 메일에 온 답' }); });
        I.filter(function (x) { return x.kind === 'reply' && x.at && x.at <= t + 21 * DAY; }).slice(0, 1).forEach(function (x) { add({ d: x.at, mine: 1, say: '', q: '"' + tt(x.sj) + '" 은 답했나?', a: md(x.t) + ' 에 온 글에는 아직 답하지 못했습니다. ' + md(x.at) + ' 조립 전에 ' + nm(x.who) + '께 답하겠습니다.', unk: '', src: md(x.t) + ' 받은 메일' }); });
        I.filter(function (x) { return x.kind === 'boss'; }).slice(0, 2).forEach(function (x) { var s = x.form ? x.form + ' 기안' : tt(x.sj); add({ d: 0, boss: 1, say: '', q: '내가 ' + md(x.t) + ' 에 말한 "' + s + '" 은 어떻게 됐나?', a: '', unk: '"' + s + '" 은 어디까지 했는지 먼저 확인하고 말씀드리겠습니다.', src: md(x.t) + ' 팀장님 메일. 그 뒤 하신 기록을 앱에서 못 찾음', self: 1 }); });
        return O.sort(function (a, b) { return (b.top || 0) - (a.top || 0) || a.d - b.d; });
    }
    function brfSay(k, T, ev) {
        var foot = '\n\n원가와 비용, 다른 분이 자리를 비우는 까닭은 넣지 않았습니다.', S = T.filter(function (o) { return o.say; }).slice(0, 5), Q = T.filter(function (o) { return o.boss; }).concat(T.filter(function (o) { return !o.boss; })).slice(0, 7);
        if (!T.length) return '🎙 확인된 이야깃거리를 메일과 결재 문서함에서 못 찾았습니다. 어느 제품 회의인지 말씀해 주시면 그 제품으로 찾겠습니다.';
        if (k === 'say' && !S.length) return '🎙 **회의에서 먼저 꺼내실 이야기는 못 찾았습니다**' + (ev && ev.length ? '\n오늘 일정: ' + ev.slice(0, 3).join(', ') : '') + '\n\n팀장님이 물어보실 만한 것은 ' + Q.length + '가지 있습니다. "팀장님이 물어볼 만한 것" 이라고 하시면 보여 드립니다.';
        if (k === 'say') return '🎙 **회의에서 말씀하실 것 ' + S.length + '가지**' + (ev && ev.length ? '\n오늘 일정: ' + ev.slice(0, 3).join(', ') : '\n오늘 그룹웨어 일정에 회의가 없어 모든 제품에서 골랐습니다.') + '\n\n' + S.map(function (o, i) { return (i + 1) + '. ' + o.say + '\n   - 근거: ' + o.src; }).join('\n') + '\n\n이어서 "팀장님이 물어볼 만한 것" 이라고 하시면 예상 질문을 보여 드립니다.' + foot;
        if (k === 'ask') return '🎙 **팀장님이 물어보실 만한 것 ' + Q.length + '가지**\n\n' + Q.map(function (o, i) { return (i + 1) + '. **' + o.q + '**\n   - ' + (o.a || '직접 확인하셔야 합니다') + ' (근거: ' + o.src + ')'; }).join('\n') + '\n\n메일과 결재에 남은 일에서 고른 것입니다. 실제로 무엇을 물으실지는 모릅니다. 이어서 "그거 답 뭐라고 하면 돼", "모르는 건 뭐라고 할까" 라고 하세요.';
        if (k === 'ans') return '🎙 **이렇게 답하시면 됩니다**\n\n' + Q.map(function (o, i) { return (i + 1) + '. ' + o.q + '\n   → ' + (o.a ? o.a : '하신 기록을 앱에서 못 찾았습니다. 하셨으면 언제 하셨는지, 아니면 언제까지 하실지 정해서 말씀하세요.'); }).join('\n') + '\n\n메일과 결재에서 확인된 것까지만 적었습니다. 전화나 자리에서 정하신 것이 있으면 그것이 맞습니다.' + foot;
        var U = T.filter(function (o) { return o.unk; }).slice(0, 8); return '🎙 **모르는 것은 "확인하고 말씀드리겠습니다" 와 누구께 확인할지까지 말씀하세요**\n\n' + (U.length ? '지금 앱에서 확인되지 않은 것 ' + U.length + '가지입니다.\n' + U.map(function (o, i) { return (i + 1) + '. ' + o.unk; }).join('\n') + '\n\n' : '') + '그 밖의 물음에는 "그 건은 확인하지 못했습니다. 확인하고 말씀드리겠습니다." 라고 하시면 됩니다. 확인되지 않은 날짜나 "문제없습니다" 는 말씀하지 마세요.';
    }
    async function brf(q0, k) {
        push('user', q0); var T = BRF9 && Date.now() - BRF9.at < 36e5 && k !== 'say' ? BRF9.T : null, ev = [], er = ''; if (!T) {
            var b = push('ai', '🎙 회의에서 하실 말씀을 모으는 중…', { pending: true }), r; try { var em = k === 'say' ? dutyEv({ k: 'day', a: t00(), z: t00() + DAY }).catch(function () { return {}; }) : null; r = await todo({ max: 80, ms: 60000, later: 1 }); if (r.ok) r.items = r.items.concat(await missShips()); ev = (((await em) || {}).L || []).filter(function (e) { return !/휴가|연차|반차/.test(e); }); } catch (e) { r = { ok: false, why: String(e && e.message || e).slice(0, 80) }; } var i = window._ganttQaHistory.indexOf(b); if (i >= 0) window._ganttQaHistory.splice(i, 1);
            if (!r.ok) { say('⚠️ 모으지 못했습니다 — ' + r.why); return true; } T = brfTopics(r.items, Date.now()); er = r.why ? '\n⚠️ ' + r.why : ''; }
        say(brfSay(k, T, ev) + er); BRF9 = { at: Date.now(), T: T, msg: (window._ganttQaHistory || []).slice(-1)[0] }; return true;
    }
    /* ✉️ "내가 답 안 준 메일 뭐 있어" · "아직 회신 안 한 메일 추려줘"(2026-12-30) — 남의 약속이나 인사·광고 메일이 섞이던 물음. 원문과 맞춰 본 할 일의 답장 줄로 답한다.
       답을 '받지 못한' 것(waitQ)과 초안을 쓰라는 말(P.mail)은 다른 물음이다 */
    var OWE9 = /^(?:그럼|혹시|나|내|내가|제가|아직|아직도|최근|답\S?|답해야|답장\S?|답장해야|답변\S?|회신\S?|회신해야|안|못|안한|못한|안준|못준|한|준|보낸|했는데|해야|할|하는|되는|될|필요한|남은|밀린|놓친|메일\S?|메일들\S?|거\S?|것\S?|건|게|뭐\S{0,3}|있어\S?|있나|있는지|있지|봐줘|봐|알려\S{0,2}|보여\S{0,2}|추려\S{0,2}|골라\S{0,2}|정리\S{0,2}|찾아\S{0,2}|줘|주세요|좀|다|전부)$/;
    function oweQ(q) {
        q = String(q || ''); if (q.length > 45 || !q.replace(/[?.!,~]/g, ' ').trim().split(/\s+/).every(function (w) { return OWE9.test(w); })) return false; if (P.mail.test(q) || P.ask.test(q) || waitQ(q) || (RUN && P.left.test(q))) return false;
        return /(답|답장|답변|회신)(을\s*)?\s*((안|못)\s*(한|준|보낸|했)|해야|할|하는|필요|남은|밀린|놓친)|(밀린|놓친|남은)\s*(답|답장|회신)/.test(q) && /(메일|거|것|건|게|뭐)/.test(q);
    }
    function oweSay(I, now) {
        var L = dutyAns(I.filter(function (x) { return /^(boss|reply)$/.test(x.kind) || (/^(due|list)$/.test(x.kind) && !x.due); }).map(function (x) { return { x: x, d: dutyDue(x, now) }; }), now).sort(function (a, b) { return (a.x.kind === 'boss' && !CARD9.get(a.x) ? 1 : 0) - (b.x.kind === 'boss' && !CARD9.get(b.x) ? 1 : 0); }), W = [];
        if (!L.length) return { t: '✉️ 답하셔야 할 메일은 못 찾았습니다. 최근 ' + P.lookDays + '일의 앱 메일과 받은 편지함에서 봤습니다.', W: [] };
        var t = L.slice(0, 12).map(function (p, i) { var c = CARD9.get(p.x); W.push(c && emails(c.to).length ? c : {}); var a = /— "([^"]{8,})"/.exec(p.x.line || ''); return (i + 1) + '. **' + p.x.short + '** · ' + (p.d ? md(p.d) + ' 마감 · ' : '') + md(p.x.t) + ' 받음' + (/조립·생산 앞둔/.test(p.x.line || '') ? ' · ' + ((/(\d+\/\d+) 조립·생산 앞둔/.exec(p.x.line) || [])[1] || '곧') + ' 조립 전에' : '') + byeTx9(p.x.bye) + (p.boss ? ' · 팀장님이 맡기신 일' : '') + (a ? '\n   - "' + cut(a[1], 90) + '"' : ''); }).join('\n');
        return { t: '✉️ **아직 답하지 않으신 것으로 보이는 메일 ' + L.length + '건**(급한 것부터)\n' + t + (L.length > 12 ? '\n그 밖에 ' + (L.length - 12) + '건' : '') + '\n\n인사·광고·알림과, 참조로 받은 지 2주 넘은 것은 뺐습니다. 전화나 메신저로 답하신 것은 모릅니다.' + (W.some(function (c) { return c.to; }) ? '\n"1번 메일 써줘" 라고 하시면 초안까지 만듭니다.' : ''), W: W };
    }
    async function dutyEv(o) {
        try { var y = function (x) { return new Date(x + 9 * 36e5).toISOString().slice(0, 10); }, j = await Promise.race([fetch('http://127.0.0.1:5000/gw/events?from=' + y(o.a) + '&to=' + y(o.k === 'day' ? o.a : o.z - DAY)).then(function (r) { return r.json(); }), new Promise(function (z) { setTimeout(z, 20000, null); })]); if (!j || !j.ok) return { err: 1, L: [] };
            return { L: (j.events || []).filter(function (e) { return e.type !== 'holiday'; }).map(function (e) { var s = String(e.start || ''); return +s.slice(5, 7) + '/' + +s.slice(8, 10) + (e.allDay ? '' : ' ' + s.slice(11, 16)) + ' ' + cut(e.title, 50); }) }; } catch (e) { return { err: 1, L: [] }; }
    }
    // 생산 줄마다 되풀이되는 '새 일정 메일' 안내는 맨 뒤에 한 번만
    function nwOnce(s) { var w = ''; s = s.replace(/\. 그 뒤 (\d+\/\d+ 에 .{2,20}? 님이 새 일정 메일\([^\n]*?열어 보세요)/g, function (z, a) { w = a; return ''; }); return w ? s + '\n\n⚠️ 위 생산일보다 늦게 ' + w + '.' : s; }
    function noMark(s) { return String(s).replace(/^- /, ''); }
    function monthSay(I, o) {
        var L = I.filter(function (x) { return x.due >= o.a && x.due < o.z; }).sort(function (a, b) { return a.due - b.due; }), N = I.filter(function (x) { return !x.due && x.kind !== 'plan' && x.kind !== 'mate'; }).length, my = L.filter(function (x) { return x.kind !== 'mate'; }), mt = L.filter(function (x) { return x.kind === 'mate'; });
        return '📅 **' + (o.y !== new Date().getFullYear() ? o.y + '년 ' : '') + o.n + '월에 날짜가 걸린 일은 ' + my.length + '건입니다**' + (my.length ? '\n' + my.map(function (x) { return '- **' + md(x.due) + '** ' + noMark(x.line); }).join('\n') : '') + (mt.length ? '\n\n**동료가 답할 것(' + mt.length + '건)**\n' + mt.map(function (x) { return '- **' + md(x.due) + '** ' + noMark(x.line); }).join('\n') : '')
            + (N ? '\n\n날짜가 안 적힌 할 일이 ' + N + '건 더 있습니다. "오늘 내가 처리할 업무 처리해줘" 라고 하시면 보여 드립니다.' : '') + '\n\n메일·결재·생산 일정표에서 날짜가 읽힌 것만입니다. 간트의 계획 날짜는 넣지 않았습니다.';
    }
    /* 📅 "1월에 할 일 정리해줘" — 팀장님께 드릴 계획서 모양으로 나오며 동료의 일을 내 일로 적었다(2026-12-31). 날짜가 읽힌 내 할 일을 주마다. "1월 업무 계획" 은 js/109 그대로 */
    function mtodoQ(q, now) {
        q = String(q || ''); if (q.length > 40 || !plain9(q) || !/할\s*(일|거|것|업무)|챙길|해야/.test(q) || /마감|기한|까지|답|회신|부탁|메일/.test(q)) return null;
        var d = new Date(now), m = /(?:^|\s)(\d{1,2})\s*월(?!\s*\d)/.exec(q), y = d.getFullYear(), n = m ? +m[1] - 1 : /다음\s*달/.test(q) ? d.getMonth() + 1 : /이번\s*달/.test(q) ? d.getMonth() : -1; if (n < 0 || n > 12) return null; if (m && n < d.getMonth()) y++; var a = new Date(y, n, 1), gap = (a.getFullYear() - d.getFullYear()) * 12 + a.getMonth() - d.getMonth();
        return gap > 3 ? null : { a: +a, z: +new Date(y, n + 1, 1), n: a.getMonth() + 1 };
    }
    function costNote9(line) { var m = /부서 비용 마감 (\d+\/\d+) 지남(?:, 회사 마감 (\d+\/\d+))?/.exec(line || ''), z = /지난달 비용 부탁, 회사 마감/.test(line || ''); return m ? ' (**부서 마감 ' + m[1] + ' 지남**' + (m[2] ? ', 회사 마감 ' + m[2] : '') + ')' : z ? ' (지난달 비용, 회사 마감)' : ''; }
    function mtodoSay(I, o, now) {
        var t = new Date(now); t.setHours(0, 0, 0, 0); t = +t; var from = Math.max(o.a, t), at = function (x) { var A = [dutyDue(x, now), asm9({ x: x }, t), x.bye && x.bye.a, x.at].filter(Boolean); return A.length ? Math.min.apply(null, A) : 0; }, X = I.filter(function (x) { return x.kind !== 'mate'; }).map(function (x) { return { x: x, d: at(x) }; });
        var tx = function (p) { var x = p.x, k = x.kind, s; if (k === 'plan') { s = /\) · ([^—]{3,60}) — /.exec(x.line || ''); var pr = /사전 조립·검토 (\d+\/\d+)/.exec(x.line || ''); return '🏭 ' + String(x.sj || x.short) + (s ? ' (' + s[1].trim() + ')' : '') + (pr ? ' · 사전 조립 ' + pr[1] : ''); } if (k === 'ship') return x.warn && x.pd ? '⚖️ ' + shipWarn9(x) : '🚢 ' + String(x.short).replace(/^\d+\/\d+ /, ''); s = String(x.short || '').replace(/^\d+\/\d+ (?=생산 전)/, '').replace(/ \(기한[^)]*\)/, '').replace(/까지\s*\d+일\s*남\S*/, ''); if (k === 'dec') return s + (x.nd ? ' · 기한 안 정함' : ''); return s + (x.bye && p.d === x.bye.a ? ' (' + x.bye.w + ' 가시기 전에)' : /조립·생산 앞둔/.test(x.line || '') ? ' (조립 전에)' : /전표/.test(s) ? costNote9(x.line) : ''); };
        var pre = X.filter(function (p) { return p.d && p.d < from && (p.x.miss || !/^(plan|ship)$/.test(p.x.kind)); }).sort(function (a, b) { return a.d - b.d; }), In = X.filter(function (p) { return p.d >= from && p.d < o.z; }).sort(function (a, b) { return a.d - b.d || (a.x.kind === 'plan') - (b.x.kind === 'plan'); }), no = X.filter(function (p) { return !p.d; }).sort(function (a, b) { return (b.x.kind === 'dec') - (a.x.kind === 'dec'); }), W = {}, K = [];
        In.forEach(function (p) { var y = new Date(p.d); y.setDate(y.getDate() - (y.getDay() + 6) % 7); (W[+y] || (K.push(+y), W[+y] = [])).push(p); });
        var out = '📅 **' + o.n + '월에 하실 일 — 날짜가 정해진 것 ' + In.length + '건**' + (pre.length ? '\n\n**' + (o.a > t ? o.n + '월이 되기 전에 끝내실 것' : '날짜가 지난 것') + '**\n' + pre.slice(0, 4).map(function (p) { return '- **' + md(p.d) + '** ' + tx(p); }).join('\n') + (pre.length > 4 ? '\n- 그 밖에 ' + (pre.length - 4) + '건' : '') : '');
        K.forEach(function (k) { out += '\n\n**' + md(Math.max(k, o.a)) + ' 주**\n' + W[k].map(function (p) { return '- **' + md(p.d) + '** ' + tx(p); }).join('\n'); });
        return out + (no.length ? '\n\n**날짜가 안 적힌 것** ' + no.length + '건\n' + no.slice(0, 5).map(function (p) { return '- ' + tx(p); }).join('\n') + (no.length > 5 ? '\n- 그 밖에 ' + (no.length - 5) + '건 · "오늘 할 일 더 보여줘"' : '') : '') + '\n\n메일·결재 문서함·생산 일정 메일에서 읽은 날짜입니다. 생산일은 예정이라 바뀔 수 있고, 간트의 계획 날짜는 넣지 않았습니다.';
    }
    /** 고객에게 말한 출하일이 지났는데 생산이 그보다 늦었던 것 — 날짜가 지나면 목록에서 조용히 사라졌다. 생산 뒤 닷새까지만 */
    async function missShips() {
        if (!TODO9) return []; var d = await TODO9.p, t = t00(); if (!d.miss9) d.miss9 = (async function () { var P9 = planJobs(d.G, t - 14 * DAY, 35, null), S = await shipJobs(d.G, t - 10 * DAY, 9, P9); return missCut(S, t); })().catch(function () { return []; }); var M9 = mem().seen; return (await d.miss9).map(function (x) { return shipDone9(x, { seen: M9 }, t); }).filter(Boolean);
    }
    function missKey9(x) { return 'ms|' + x.due + '|' + sid(x.nm); }
    /** 주간 계획(js/149)이 쓰는 것 — 지난 출하 약속. 할 일 목록이 읽어 둔 것에서만 뽑는다 */
    async function pastShips() { return (await missShips()).filter(function (x) { return x.miss; }).map(function (x) { var r = decShip(x.nm); return { d: md(x.due), n: x.due, s: x.nm + (r && r.sure ? ' — ' + md(r.ship) + ' 로 정함, 고객께 알려야 합니다' : ' — 언제 나가는지 정해서 고객께 알려야 합니다'), plan: md(x.pd) + ' 생산 예정' }; }); }
    function missCut(S, t) { return (S || []).filter(function (o) { return o.plan && o.plan.due > o.due && o.due < t && t <= o.plan.due + 5 * DAY; }).map(function (o) { var nm = o.name + ' ' + o.plan.no.join(', ') + ' ' + o.n + '대'; return { kind: 'ship', raw: o, miss: 1, warn: true, pd: o.plan.due, due: o.due, nm: nm, sj: o.name + ' 출하', who: '', t: o.t, f: o.f[0], short: md(o.due) + ' 출하 약속 지남: ' + nm, line: '- [고객에게 말한 출하일이 지남] ' + nm + ' **' + md(o.due) + ' 출하**로 고객 회의록에 적혔는데 우리 생산 예정은 ' + md(o.plan.due) + ' — ' + md(o.t) + ' 메일' }; }); }
    function planShip9(pl, sh) { return (pl || []).map(function (x) { return { kind: 'plan', short: shortOf('plan', x), sj: x.no.join(', ') + ' 생산', who: x.w, t: x.t, at: x.due || 0, due: x.say ? 0 : x.due, say: x.say || '', f: x.f, line: '- [내 제품 생산 예정] ' + planLine(x) }; }).concat((sh || []).map(function (x) { return { kind: 'ship', short: shortOf('ship', x), sj: x.name + ' 출하', who: '', t: x.t, due: x.due, f: x.f[0], warn: !!(x.plan || x.late), pd: x.plan ? x.plan.due : x.late || 0, nm: x.name + (x.plan ? ' ' + x.plan.no.join(', ') : '') + ' ' + x.n + '대', line: '- [고객에게 말한 출하일] ' + shipLine(x) }; })); }
    // 할 일 목록은 생산과 출하를 3주 앞까지만 싣는다. 그 달 끝까지 물었으면 더 멀리 본다
    async function mtodoFar(I, o) {
        var t = t00(), n = Math.ceil((o.z - t) / DAY); if (n <= 21 || !TODO9) return I; var d = await TODO9.p, pl = planJobs(d.G, t, n, null), sh = await shipJobs(d.G, t, n, pl), K = {}; I.forEach(function (x) { if (/^(plan|ship)$/.test(x.kind)) K[x.kind + x.sj + x.due] = 1; });
        return I.concat(planShip9(pl, sh).map(function (x) { return shipDone9(x, mem(), t); }).filter(Boolean).filter(function (x) { return x.due && !K[x.kind + x.sj + x.due]; }));
    }
    /* 🎍 "새해 인사 메일 써줘" — 업무 이야기나 다른 고객 이름이 섞이면 안 되는 글이라 정해 둔 글만 쓴다. 보내지 않는다 */
    function nyQ(q) { q = String(q || ''); return q.length <= 60 && /(새해|신년|연하)\s*(인사|안부)|new\s*year/i.test(q) && /메일|글|써|작성|만들/.test(q) && !/온\s|왔|받은|답장|회신|찾아|보여/.test(q); }
    // 인사 글 바로 뒤의 "좀 더 짧게"·"한글로" — 앞 말에 이어 다시 쓴다
    var NYL9 = '';
    function nyOn(q) { var z = (window._ganttQaHistory || []).slice(-1)[0]; return !!(NYL9 && z && z.role !== 'user' && /^🎍/.test(String(z.text || '')) && (bare9(q) || {}).k === 'fix' && /짧게|간단|영어|영문|한국어|한글/.test(q)); }
    function nySay(q, my, id, now, who) {
        var sh = /짧게|간단/.test(q), d = new Date(now), y = d.getFullYear() + (d.getMonth() > 9 ? 1 : 0), bf = d.getMonth() > 9, en = /영문|영어|english|new\s*year/i.test(q), ko = /한글|한국어|국문|사내|팀|협력|업체/.test(q), m = /^([a-z]{1,2})([a-z]{3,7})\d*$/.exec(String(id || '')), nm = m ? m[1].toUpperCase() + ' ' + m[2].charAt(0).toUpperCase() + m[2].slice(1) : my; if (!en && !ko && /고객|바이어/.test(q)) en = 1;
        var E = '제목: Happy New Year ' + y + '\n\nDear ' + (who || '[이름]') + ',\n\n' + (sh ? 'Thank you for your support in ' + (y - 1) + '. I wish you and your team a happy and successful ' + y + '.' : (bf ? 'As the year comes to a close, thank you for your support and cooperation throughout ' + (y - 1) + '.\nI wish you and your team good health and every success in the new year.' : 'Happy New Year!\nThank you for your support and cooperation throughout ' + (y - 1) + '. I wish you and your team good health and every success in ' + y + '.') + '\nI look forward to working with you again in ' + y + '.') + '\n\nBest regards,\n' + nm;
        var K = '제목: 새해 복 많이 받으십시오\n\n안녕하십니까 ' + my + ' 입니다.\n' + (who && !en ? who : '[이름]') + ' !\n' + (bf ? '한 해 동안 많이 도와주셔서 감사합니다.' : '지난 한 해 많이 도와주셔서 감사합니다.') + (sh ? ' 새해에도 잘 부탁드립니다.' : '\n' + y + '년에도 건강하시고 하시는 일 모두 잘되시기 바랍니다.\n새해에도 잘 부탁드립니다.') + '\n\n새해 복 많이 받으십시오.';
        return '🎍 **새해 인사 글입니다. 보내지 않았습니다.**' + (en || !ko ? '\n\n**영문 (고객)**\n' + E : '') + (ko || !en ? '\n\n**한글 (사내·협력사)**\n' + K : '') + '\n\n업무 이야기와 다른 고객 이름은 넣지 않았습니다. 고객이 여러 분이면 한 회사씩 따로 보내세요. 한 메일에 넣으면 다른 고객의 주소가 보입니다.';
    }
    function waitList(I) { return I.filter(function (x) { return x.kind === 'nudge' || x.kind === 'apv'; }).sort(function (a, b) { return a.t - b.t; }); }
    // 거른 뒤의 줄 — 제품은 프로젝트 파일이나 제목으로, 사람은 답을 기다리는 분으로
    function waitCut(I, o, files) {
        if (!o || (!o.prod.length && !o.who)) return I; return I.filter(function (x) {
            if (o.who && String(x.who || '').split(/\s*,\s*/).indexOf(o.who) < 0) return false; if (!o.prod.length) return true;
            if ((files || []).length && x.f) return files.indexOf(x.f) >= 0; return o.prod.some(function (p) { return (String(x.f || '') + ' ' + x.sj + ' ' + x.line).toUpperCase().indexOf(p) >= 0; }); });
    }
    // 아직 사흘이 안 된 부탁 — 보통은 빼고 몇 건인지만 알린다. "최근 것까지" 라고 하면 같이 보인다
    function youngOf(d) { var M = mem(); return (d.young || []).filter(function (c) { return !hid(M.seen[c.key], Date.now()); }).map(function (c) { var x = { kind: 'nudge', sj: c.sj, who: c.who, t: c.t, due: 0, f: c.f || '', line: todoLine(d.G, c) }; CARD9.set(x, c); return x; }); }
    function recentQ(q) { return /^\s*(?:그럼\s*)?최근\s*(?:것|거|건)\s*까지(?:도|는)?\s*(?:다\s*)?(?:보여\s*줘|알려\s*줘|포함해?\s*줘?|넣어\s*줘)?\s*[.?!]*\s*$/.test(String(q || '')) && LIST9 && LIST9.wo && Date.now() - LIST9.at < 18e5 && (window._ganttQaHistory || []).slice(-1)[0] === LIST9.msg ? Object.assign({}, LIST9.wo, { rec: 1 }) : null; }
    function waitSay(I, o, yn) {
        var L = waitList(I), yt = yn ? '\n\n' + P.nudgeMin + '일이 안 된 것 ' + yn + '건은 뺐습니다. "최근 것까지" 라고 하시면 보여 드립니다.' : '', at = o && o.rec ? '최근 ' + P.nudgeMax + '일 안에 내가 보낸 메일(최근 것까지)과' : '최근 ' + P.nudgeMax + '일 안에 내가 보낸 메일 가운데 근무일 ' + P.nudgeMin + '일이 지난 것과', nm = o ? [o.prod.join(', '), o.who ? o.who + ' 님' : ''].filter(Boolean).join(' · ') : '';
        if (nm && !L.length) return '⏳ **' + nm + '** 쪽에는 부탁하고 답을 못 받은 것이 안 보입니다. ' + at + ' 결재 문서함에서 찾았습니다.' + yt;
        return L.length ? '⏳ **' + (nm ? nm + ' — ' : '') + '부탁하고 아직 답을 못 받은 것은 ' + L.length + '건입니다**(오래된 것부터)\n' + L.map(function (x, i) { var c = CARD9.get(x) || {}; return (i + 1) + '. ' + noMark(x.line) + (c.back ? ' · 📮 보내신 때에 반송 알림이 왔습니다' : ''); }).join('\n') + '\n\n' + at + ' 결재 문서함에서 골랐습니다. 말로 받은 답은 모릅니다. 재촉 글이 필요하면 "1번 재촉해줘" 처럼 말씀해 주세요. 초안까지 만듭니다.' + yt : '⏳ 부탁하고 답을 못 받은 것은 보이는 메일과 결재 문서함에 없습니다.' + yt;
    }
    // 방금 낸 목록에서 이어 시키는 말 — "두 번째 거 재촉하는 메일 써줘", "김견본 님께 출하일 확인 메일 써줘"(2026-12-29).
    // AI 에 맡기니 다른 날의 부탁을 재촉하고 상관없는 이야기를 붙였다 → 그 줄의 카드(원래 부탁한 글)로 초안을 만든다. 모르는 낱말이 카드에 없으면 넘긴다
    var AWL9 = null, LIST9 = null, CARD9 = new WeakMap(), NTH9 = ['첫', '두', '세', '네', '다섯', '여섯', '일곱', '여덟', '아홉', '열'];
    function at9(q, n) { var i = q.indexOf(n); return i >= 0 && (i === 0 || /\s/.test(q[i - 1])) ? i : -1; }
    function listPick(q, W, C) {
        q = String(q || '').trim(); if (q.length > 80 || !/메일|재촉|독촉|초안|회신|물어|여쭤|확인|부탁/.test(q) || !/써|작성|만들|해\s*줘|해줘|봐\s*줘|해\s*주|주세요/.test(q) || /말고|빼고|취소|하지\s*마/.test(q)) return [];
        var m = /^(?:그럼\s*|이제\s*)?(?:(\d{1,2})\s*번(?:째)?|(첫|두|세|네|다섯|여섯|일곱|여덟|아홉|열)\s*번째)(?=\s|$|[은는이가을를])/.exec(q);
        if (m) { var c = W[(m[1] ? +m[1] : NTH9.indexOf(m[2]) + 1) - 1]; return c && emails(c.to).length ? [c] : []; }
        var N = C.filter(function (c) { return emails(c.to).length && String(c.who).split(/\s*,\s*/).some(function (n) { return n.length > 1 && at9(q, n) >= 0; }); }); if (!N.length) return [];
        var nm = String(N[0].who).split(/\s*,\s*/).filter(function (n) { return n.length > 1 && at9(q, n) >= 0; })[0], rest = (normQ9(q.slice(0, at9(q, nm))) + ' ' + normQ9(q.slice(at9(q, nm) + nm.length).replace(/^\s*(책임매니저|책임|매니저|팀장|부장|차장|과장|대리|이사|님|한테|에게|께|\s)+/, ' '))).replace(/[?.!,]/g, ' ').split(/\s+/).filter(function (w) { return w && !/^(메일|재촉|독촉|초안|회신|답|답장|물어|여쭤|확인|부탁|써|작성|만들|해|봐|보내|줘|주세|주시|다시|좀|한|번|번만|그|거|건|것|이거|관련|대해|하는|달라)/.test(w); });
        return N.filter(function (c) { var t = (what(c) + ' ' + c.sj + ' ' + (c.why || '')).replace(/\s/g, '').toLowerCase(); return rest.every(function (w) { var z = w.toLowerCase().replace(/(은|는|이|가|을|를|에|의|도|건|거)$/, ''); return t.indexOf(z) >= 0; }); });
    }
    /** "1번 메일 써줘" 로 카드를 만들고 나면 할 일 목록의 번호가 끊겨 "3번 했어"·"2번 메일 써줘" 를 못 알아들었다(2026-12-31).
        목록 뒤에 그 목록의 일만 이어서 하고 있을 때는 번호를 그대로 쓴다 — 사이에 다른 물음이 끼면 안 쓴다 */
    var LASTDU9 = null;
    function dutyLink(U) { return U.every(function (s) { s = String(s || ''); return s.length <= 60 && (/\d\s*번|^\s*(\S{1,3}\s+)?(다음|넘어가)(\s*(거|것|건))?(으로)?\s*(하자|가자)?[.!]*\s*$|했어|했습니다|미뤄|완료|다고\s*(적|기록|표시|체크)|알렸어|끝났어|끝냈어|올렸어|보냈어|반납|되돌려|답\s*받았|짧게|길게|줄여|고쳐|바꿔|빼\s*줘|넣어\s*줘|다듬/.test(s)) && !/계획|일정|정리|알려|뭐|누구|언제|어디|[?？]/.test(s); }); }
    function dutyLive9() { var H = window._ganttQaHistory || [], i = LASTDU9 ? H.indexOf(LASTDU9.m0) : -1; return i >= 0 && Date.now() - LASTDU9.at < 18e5 && dutyLink(H.slice(i + 1).filter(function (m) { return m.role === 'user'; }).map(function (m) { return m.text; })) ? LASTDU9 : null; }
    function listOf() { var z = (window._ganttQaHistory || []).slice(-1)[0], n = Date.now(); return !z ? null : LIST9 && n - LIST9.at < 18e5 && z === LIST9.msg ? LIST9 : AWL9 && n - AWL9.at < 18e5 && String(z.text || '').indexOf(AWL9.head) >= 0 ? AWL9 : dutyLive9(); }
    /* ✅ 목록 뒤의 "1번 했어"·"자산 반납했어"(2026-12-31) — 못 알아듣고 되물은 탓에 그다음 "2번 메일 써줘" 가 다른 일의 메일을 썼다. 할 일 목록에서만 빼고 다른 기록은 안 건드린다 */
    var TICK9 = null;
    /** 할 일 줄 → 에이전트 기록의 열쇠. 없으면 말로 빼거나 미룰 수 없는 줄 */
    function tickKey9(x) { var c; return x.kind === 'ship' ? missKey9(x) : x.kind === 'boss' ? 'm|' + Math.round(x.t / 6e4) : x.kind === 'cover' ? 'w|' + Math.round(x.t / 6e4) : x.kind === 'sys' ? sysKey9(x.sj) : (c = CARD9.get(x)) && c.key || ''; }
    /** "QBR 자료 완료로 바꿔줘"·"전표는 처리했다고 기록해줘" 를 "… 완료"·"… 했어" 로. "2번은 내일로 미뤄줘" 는 언제까지 미룰지 */
    function tickNorm9(q, now) {
        q = String(q || '').trim(); var m = /^(.*?)\s*(했|보냈|끝났|끝냈|받았|왔|올렸|알렸)다고\s*(적어|기록|표시|체크|처리)\S*(\s*(줘|둬|주세요|놔))?[.!]*$/.exec(q); if (m) return { q: m[1] + m[2] + '어' };
        m = /^(.*?)\s*(?:완료|한\s*일)(?:으로|로)?\s*(?:바꿔|표시|처리|체크)\S*(?:\s*(?:줘|주세요))?[.!]*$/.exec(q); if (m) return { q: m[1] + ' 완료' };
        m = /^(.*?)\s*(내일|모레|나중|다음\s*주(?:\s*[월화수목금]요일)?|[월화수목금]요일|\d{1,2}\s*(?:\/|월\s*)\d{1,2}일?)\S{0,2}\s*(?:까지\s*)?(?:미뤄|미루|미룰|다시\s*(?:보여|볼))\S*(?:\s*(?:줘|주세요))?[.!]*$/.exec(q); if (!m || !m[1]) return { q: q };
        var t = new Date(now); t.setHours(0, 0, 0, 0); var d = /나중/.test(m[2]) ? null : /^다음\s*주$/.test(m[2]) ? { t: +t + (8 - (t.getDay() || 7)) * DAY } : memoDate(m[2], now), u = d && d.t > +t ? d.t : nextWork(+t); if (off9(u)) u = nextWork(u); return { q: m[1] + ' 했어', later: u };
    }
    function tickPick(q, W, sy) {
        var nq = tickNorm9(q, Date.now()), P9 = tickPick0(nq.q, W, nq.later ? (sy || []).filter(function (x) { return x.kind !== 'ship'; }) : sy); if (P9 && nq.later) P9.later = nq.later; return P9;
    }
    function tickPick0(q, W, sy) {
        q = String(q || '').trim(); if (q.length > 40 || /[?？]|아직|(^|\s)(안|못)\s|기로/.test(q)) return null; var m = /^(.*?)\s*(했어|했음|했습니다|보냈어|알렸어|물어봤어|여쭤봤어|끝났어|끝냈어|올렸어|받았어|왔어|됐어|완료)(요)?[.!]*$/.exec(q); if (!m) return null;
        var end = /끝났|끝냈|받았|왔|완료/.test(m[2]), s = m[1], N = [], r = s.replace(/(\d{1,2})\s*번(?:째)?/g, function (z, a) { N.push(+a); return ' '; }).replace(/[,·]/g, ' ').trim();
        if (N.length) return r.split(/\s+/).every(function (w) { return !w || /^(은|는|도|이미|다|답|답장|메일|건|거|과|와|하고|방금|처리)$/.test(w); }) ? { N: N, end: end } : null;
        var K = r.split(/\s+/).map(function (w) { return w.replace(/(은|는|이|가|을|를|도|에)$/, ''); }).filter(function (w) { return w.length > 1 && !/^(이미|방금|오늘|어제|그거|이거|메일|전부|처리|님|님께|님한테|님에게|께|한테|에게|책임|책임매니저|매니저|팀장|팀장님|답장)$/.test(w); }); if (!K.length || K.every(function (w) { return /^(회의|미팅|생산|조립|출하|결재|확인|점심|출근|퇴근|작업|업무|정리|보고|승인)$/.test(w); })) return null;
        var fd = function (f) { return (sy || []).filter(function (x) { var t = f(x).replace(/\s/g, '').toLowerCase(); return K.every(function (w) { return t.indexOf(w.toLowerCase()) >= 0; }); }); }, L = fd(function (x) { return String(x.short); }), hk = /답장|회신|답\S{0,2}\s*(했|보냈)/.test(q) ? /^reply$/ : /물어봤|여쭤봤/.test(q) ? /^(nudge|apv)$/ : null; if (!L.length) L = fd(function (x) { return String(x.short) + ' ' + String(x.line || ''); }); if (hk && L.length > 1) { var L9 = L.filter(function (x) { return hk.test(x.kind); }); if (L9.length) L = L9; }
        return L.length ? { X: L, end: end } : null;
    }
    function tickQ(q) { var z = (window._ganttQaHistory || []).slice(-1)[0]; if (TICK9 && z && z === TICK9.msg && Date.now() - TICK9.at < 18e5 && /^\s*(되돌려|취소|아니야|아니)\S*\s*(줘|주세요)?[.!]*\s*$/.test(String(q || ''))) return { undo: 1 }; if (TICK9 && Date.now() - TICK9.at < 18e5 && /^\s*(방금\s*(거|것|건)\s*)?되돌려\S*\s*(줘|주세요)?[.!]*\s*$/.test(String(q || ''))) { var H = window._ganttQaHistory || [], hi = H.indexOf(TICK9.msg); if (hi >= 0 && H.slice(hi + 1).filter(function (m) { return m.role === 'user'; }).every(function (m) { return dutyLink([m.text]) || restQ(m.text) || moreQ9(m.text); })) return { undo: 1 }; } var o = listOf(); return o && o.sy ? tickPick(q, o.W || [], o.sy) || tickPick(normQ9(q), o.W || [], o.sy) : null; }
    /** 미리 만들어 둔 전체 목록에서 하신 줄에 표시 — 줄을 지우면 '5건' 이 안 맞는다 */
    function tickMark9(t, N, S, w) { w = w || '✅ 하신 것'; return String(t).split('\n').map(function (l) { var m = /^(\d+)\. (?!✅|⏭)/.exec(l); if (m && N.indexOf(+m[1]) >= 0) return m[1] + '. ' + w + ' · ' + l.slice(m[0].length); return /^- (?!✅|⏭)/.test(l) && S.some(function (s) { return s.length > 6 && l.indexOf(s) >= 0; }) ? '- ' + w + ' · ' + l.slice(2) : l; }).join('\n'); }
    async function tick(q0, p) {
        var O = p.undo ? dutyLive9() || LIST9 : listOf(), now = Date.now(); push('user', q0); var out = function (s, K) { say(s); if (O) { O.at = Date.now(); O.msg = SAID; LIST9 = O; } var F = O && (O.full9 || O.all9), t0 = F ? F.t : ''; TICK9 = K ? { at: Date.now(), msg: SAID, K: K, t0: t0 } : null; if (K && t0) F.t = tickMark9(t0, p.N || [], (p.X || []).map(function (x) { return x.kind === 'ship' ? x.nm : String(x.short).split(/ \(기한| — /)[0].slice(0, 40); }), p.later ? '⏭ 미룬 것' : ''); return true; };
        if (p.undo) { var K0 = TICK9.K; if (O && (O.full9 || O.all9) && TICK9.t0) (O.full9 || O.all9).t = TICK9.t0; await edit(function (d) { K0.forEach(function (k) { if (k.was) d.seen[k.k] = k.was; else delete d.seen[k.k]; }); }); return out('↩ 되돌렸습니다. 다시 목록에 나옵니다.', null); }
        if (p.X && p.X.length > 1) return out('어느 것인지 조금 더 말씀해 주세요.\n' + p.X.slice(0, 5).map(function (x) { return '- ' + x.short; }).join('\n'), null);
        var A = p.X ? p.X.map(function (x) { return { k: tickKey9(x), kind: x.kind, due: x.due, sj: x.sj, nm: String(x.short).replace(/까지\s*\d+일\s*남\S*/, ''), wait: !p.end && /^(nudge|apv)$/.test(x.kind) }; }) : p.N.map(function (n) { var c = (O.W || [])[n - 1]; return c && c.key ? { k: c.key, kind: c.kind, due: c.due, sj: c.sj, who: c.who, nm: n + '번 ' + (c.txt || what(c)), wait: !p.end && /^(nudge|apv)$/.test(c.kind) } : null; });
        if (!A.length || A.some(function (a) { return !a; })) return out((O.W || []).length ? '목록에 그 번호가 없습니다. 지금 번호는 1번부터 ' + O.W.length + '번까지입니다.' : '지금 목록에는 번호가 없습니다. "자산 반납 했어" 처럼 이름으로 말씀해 주세요.', null); if (p.later) A.forEach(function (a) { a.wait = 1; });
        var un = p.later || nextWork(t00()), S0 = mem().seen, K = A.map(function (a) { return { k: a.k, was: S0[a.k] }; }); await edit(function (d) { A.forEach(function (a) { d.seen[a.k] = Object.assign({ at: now, how: a.wait ? 'later' : 'read', kind: a.kind, sj: cut(a.sj, 80), who: cut(a.who || '', 30) }, a.wait ? { until: un } : {}, p.later ? {} : { say: cut(String(a.nm).replace(/^\d+번 /, ''), 90) }); }); });
        if (p.later) return out('⏭ ' + A.map(function (a) { return '"' + cut(a.nm, 70) + '" — ' + wd9(un) + ' 에 다시 나옵니다.' + (a.due && a.due < un ? ' ⚠️ 적힌 기한은 ' + md(a.due) + ' 입니다.' : ''); }).join('\n') + '\n\n할 일 목록에서만 미뤘고, 적힌 기한이나 메일은 그대로입니다. 잘못 말씀하셨으면 "되돌려줘".', K);
        return out('✅ ' + A.map(function (a) { return '"' + cut(a.nm, 70) + '"' + (a.wait ? ' — 여쭤 두신 것으로 적었습니다. 답이 안 보이면 ' + md(un) + ' 에 다시 나옵니다. 답을 받으셨으면 "' + (/^\d+번|^[가-힣]{2,4} 님/.exec(a.nm) || ['그분'])[0] + ' 답 받았어" 라고 하세요.' : ' — 목록에서 뺐습니다.'); }).join('\n') + '\n\n할 일 목록에서만 뺐고 메일이나 시스템은 바꾸지 않았습니다. 다른 번호는 그대로입니다. 잘못 말씀하셨으면 "되돌려줘".', K);
    }
    /* 💾 "다 저장됐지?"·"내가 뺀 거 뭐야"(2026-12-31) — 앱이 적어 둔 것을 AI 가 "저장하지 않았습니다" 라고 답했다. 기록에서 읽어 그대로 보여 준다(AI 0회) */
    var KEEPW9 = /^(그럼|혹시|아까|방금|지금|오늘|다|전부|모두|내|내가|제가|이거|그거|이것|그것|거|것|건|게|거는|것은|거지|말한|말한거|적은|적은거|정한|정한거|뺀|뺀거|미룬|미룬거|할|일|할일|일에서|할일에서|목록|목록에서|출하일|출하일은|출하일도|잘|제대로|정말|진짜|확실히|다시|좀|저장\S{0,5}|기록\S{0,5}|적혔\S{0,3}|적혀|적어|적었\S{0,3}|뒀\S{0,3}|둔|둔거|놨\S{0,3}|놓은|된\S{0,3}|된거|됐\S{0,3}|되었\S{0,3}|돼\S{0,3}|있\S{0,3}|남아|남았\S{0,3}|한|한거|맞아|맞지|뭐|뭐야|뭐뭐|뭐지|뭐였지|보여|보여줘|알려|알려줘|줘)$/;
    function keepQ9(q) {
        q = String(q || '').replace(/[?.!,~]/g, ' ').trim(); if (!q || q.length > 35 || !q.split(/\s+/).every(function (w) { return KEEPW9.test(w); })) return '';
        if (/(뺀|미룬)\s*(거|것|건|게)|(뺀|미룬)거/.test(q)) return 'out'; if (/(적은|적어\s*(둔|놓은)|정한)\s*(거|것|건|게)?/.test(q)) return 'all'; return /저장|기록|적혔|적혀|적어|적었/.test(q) && /됐|된|되었|돼|있|남|뒀|놨|했|적혔|적었/.test(q) ? 'ask' : '';
    }
    function keepOn9(q) { var k = keepQ9(q); return !!k && (k !== 'ask' || keepSay9(mem(), Date.now(), null, k).n > 0); }
    /** 순수 함수 — 기록 → { n, t }. ok: NAS 까지 올라갔나(null 은 이번 화면에서 적은 적 없음) */
    function keepSay9(M, now, ok, kind) {
        var t0 = new Date(now); t0.setHours(0, 0, 0, 0); t0 = +t0; var D = (M.dec || []).filter(function (r) { return !r.done && r.s && now - r.t < 21 * DAY; }), S = Object.keys(M.seen || {}).map(function (k) { return M.seen[k]; }).filter(function (s) { return s.sj && s.at >= t0; }).sort(function (a, b) { return a.at - b.at; }), nm = function (s) { return '- ' + (s.who ? s.who + ' 님 · ' : '') + cut(String(s.sj).replace(/^((re|fw|fwd)\s*:\s*)+/i, ''), 70); };
        var R = S.filter(function (s) { return s.how === 'read'; }), L = S.filter(function (s) { return s.how === 'later' && (s.until || 0) > now; }), g = function (h, A, f) { return A.length ? '\n\n**' + h + '** ' + A.length + '건\n' + A.slice(0, 10).map(f).join('\n') + (A.length > 10 ? '\n- 그 밖에 ' + (A.length - 10) + '건' : '') : ''; }; if (kind === 'out') D = [];
        var n = D.length + R.length + L.length; if (!n) return { n: 0, t: kind === 'out' ? '오늘 할 일에서 빼거나 미루신 것은 없습니다.' : '적어 두신 것이 없습니다.' };
        return { n: n, t: '💾 **' + (ok === 0 ? '이 PC 에는 적혀 있습니다. ⚠️ NAS 에는 아직 못 올렸습니다' : '적혀 있습니다') + '**' + g('적으신 것', D, function (r) { return '- ' + r.s + (r.due ? ' · ' + md(r.due) + ' 까지' : '') + ' (' + md(r.t) + ' 적음)'; }) + g('오늘 목록에서 빼신 것', R, nm) + g('미루신 것', L, function (s) { return nm(s) + ' — ' + wd9(s.until) + ' 에 다시 나옴'; }) + '\n\n여기 없는 것은 적히지 않은 것입니다. 이 기록은 할 일 목록에만 쓰이고, 간트와 메일, 그룹웨어는 바뀌지 않았습니다.' };
    }
    /* 🚨 "공장에서 전화 왔는데 ○○ 조립하다가 커넥터가 안 맞는대"(2026-12-31) — 일반 AI 가 그 제품을 다른 프로젝트 것이라 하고 금형 탓으로 짐작했다.
       들은 말만 사실로 두고 원인은 모른다고 적는다. 멈출지 계속할지는 앱이 정하지 않는다. 전에 있던 일은 적힌 글을 그대로 옮기고 같은 프로젝트인지 밝힌다(AI 0회) */
    var FLD9 = null, FPT9 = [[/커넥터|컨넥터|콘넥터|connector|잭/i, /커넥터|컨넥터|connector/i, '커넥터', ['회로', '기구']], [/케이블|하네스|배선/, /케이블|하네스|cable|harness/i, '케이블', ['회로', '기구']], [/보드|컨버터|기판/, /보드|컨버터|\bBD\b|PCBA?|converter/i, '보드', ['회로']], [/라벨/, /라벨|label/i, '라벨', ['기구']], [/패널|화면|LCM/i, /패널|panel|LCM|화면/i, '화면', ['패널', '회로']], [/터치/, /터치|touch|TSP/i, '터치', ['터치', '회로']], [/나사|볼트|스크류/, /나사|볼트|스크류|screw/i, '나사', ['기구']], [/유리|글라스/, /유리|글라스|glass/i, '유리', ['기구', '터치']], [/커버|브라켓|브래킷|베젤|케이스|테이프|가스켓/, /커버|브라켓|브래킷|베젤|테이프|가스켓|cover|bracket|bezel|tape|gasket/i, '기구물', ['기구']], [/펌웨어|OSD|EDID/i, /펌웨어|F\/W|firmware|EDID|OSD/i, '펌웨어', ['펌웨어', '회로']]],
        FSY9 = [[/안\s*(맞|들어|끼|닫|잠)|간섭|걸리|걸려|헐거|뜬|떠\s*있|틈|갭/, /안\s*맞|간섭|이탈|조립\s*(불가|안|어렵|시\s*문제)|틀어|높이|치수|유격|\bgap\b|갭|interfer|misalign|mismatch|오장착|잘못\s*(장착|조립)|반대로|180\s*도/i, '안 맞음'], [/안\s*(켜|켠|나오|나온|나와|뜨|뜬|떠|되|돼|된)|먹통|꺼져|꺼진/, /미출력|무화면|안\s*(켜|나오|뜨|됨)|no\s*(display|image|power)|먹통/i, '안 나옴'], [/깨|금\s*갔|파손|크랙|휘/, /깨짐|파손|크랙|crack|broken|휨/i, '깨짐'], [/긁|찍|스크래치|얼룩|이물|기포/, /스크래치|긁힘|찍힘|얼룩|이물|기포|scratch|dent|stain/i, '겉에 흠'], [/없|빠졌|빠진|모자|부족|안\s*왔/, /누락|부족|missing|shortage|미입고/i, '빠짐·모자람'], [/빛\s*샘|깜빡|깜박|노이즈|줄/, /빛\s*샘|깜빡|깜박|플리커|노이즈|flicker|noise|leak/i, '화면 이상'], [/불량|문제|이상|이슈|NG/i, /불량|이상|문제|issue|defect|\bNG\b/i, '문제']];
    /** 순수 함수 */
    function fldAsk(q, live) {
        q = String(q || '').trim(); if (!q || q.length > 100 || /#G\d/.test(q)) return null; var told = /(대|대요|래|래요|다네|다는데|답니다|다고\s*(해|했|하|합|왔|들었)\S*)[.!]*$/.test(q), sy = FSY9.some(function (s) { return s[0].test(q); }), pt = FPT9.some(function (s) { return s[0].test(q); });
        if (told && sy && !/언제|납기|출하|메일|입고|발주|당(긴|길|겨)|고객|회의/.test(q) && /(공장|현장|라인|생산|비나|VINA|조립)/i.test(q) && (pt || /불량|문제|이상/.test(q))) return { k: 'start' };
        if (!live) return null; if (/(전에|예전|저번|지난번|과거|또)/.test(q) && /있었|같은|비슷|이런/.test(q)) return { k: 'past' }; if (/(메일|글)/.test(q) && /써|작성|만들|초안/.test(q)) return { k: /고객/.test(q) ? 'cust' : 'mail' }; if (/팀장|보고/.test(q)) return { k: 'boss' }; if (/고객/.test(q)) return { k: 'cust' };
        if (/(멈춰|멈추|세워|중단|계속|그대로)/.test(q) && /돼|될까|해야|하나|할까|괜찮/.test(q)) return { k: 'stop' }; if (/(공장|현장|거기|전화)\S*/.test(q) && /뭐라|어떻게|말|전해|물어/.test(q)) return { k: 'say' }; if (/노트|일일\s*보고/.test(q)) return { k: 'note' }; if (/몇\s*대/.test(q)) return { k: 'cnt' }; if (/출하|납기/.test(q) && /영향|괜찮|문제|밀|지장|늦|맞출/.test(q)) return { k: 'ship' }; if (/처리|조치|해결|고쳐|수습/.test(q) && /어떻게|어쩌|뭐|방법|해야/.test(q)) return { k: 'fix' }; if (/정리|요약/.test(q) && /오늘|있었|지금까지|이거|이\s*건|^정리/.test(q) && !/간트|메일함|보관함|마감/.test(q)) return { k: 'sum' }; if (/누구|누가|어디/.test(q)) return { k: 'who' }; return told ? { k: 'add' } : null;
    }
    function fldQ(q) { var z = (window._ganttQaHistory || []).slice(-1)[0]; return fldAsk(q, !!(FLD9 && z === FLD9.msg && Date.now() - FLD9.at < 36e5)); }
    /** 순수 함수 — 들은 말에서 앞머리(전화 왔는데)를 떼고 증상만 */
    function fldHeard(q) { return String(q || '').replace(/^.*?(전화|연락|메신저|카톡)\S*\s*(가\s*)?(왔|와|받)\S*\s*/, '').replace(/^(방금|지금|아까)\s*/, '').replace(/^(공장|현장|생산|비나|VINA)\S*\s+(?=\S+\s)/i, '').replace(/[.!]+$/, '').replace(/는대요?$/, '는다고 함').replace(/([가-힣])대요?$/, function (z, a) { return /[0-9]/.test(a) ? z : a + '다고 함'; }).replace(/래요?$/, '라고 함').replace(/(다|라)고\s*(해|했|하|합|왔|들었)\S*$/, '$1고 함').replace(/(다네|다는데|답니다)$/, '다고 함'); }
    function fldKind(q) { var p = FPT9.filter(function (s) { return s[0].test(q); }), s = FSY9.filter(function (x) { return x[0].test(q); })[0] || FSY9[FSY9.length - 1]; return { p: p, s: s, nm: p.length ? p[0][2] : '', r: p.length ? p[0][3] : [] }; }
    /** 부품 말과 증상 말이 가까이 있을 때만, 그 둘레를 그대로 옮긴다 — 긴 회의 안내에 따로따로 든 것을 같은 일로 보지 않게 */
    function fldNear(s, K) { var R = K.p.map(function (p) { return new RegExp(p[1].source, 'gi'); }), Y = new RegExp(K.s[1].source, 'gi'), y, b = null; while ((y = Y.exec(s))) { R.forEach(function (r) { var m; r.lastIndex = 0; while ((m = r.exec(s))) { if (!m[0]) break; var g = Math.abs(m.index - y.index); if (g <= 60 && (!b || g < b.g)) b = { g: g, a: Math.min(m.index, y.index), z: Math.max(m.index + m[0].length, y.index + y[0].length) }; } }); if (!y[0]) break; } if (!b) return ''; var a = b.a > 70 ? s.indexOf(' ', b.a - 60) + 1 : 0, e = b.z + 60 < s.length ? s.indexOf(' ', b.z + 45) : -1; return (a ? '…' : '') + s.slice(a, e > 0 ? e : s.length) + (e > 0 ? '…' : ''); }
    /** 순수 함수 — 전에 적힌 비슷한 일. L 은 [{ t, f, w, sj, tx, k }]. 부품 말과 증상 말이 한 문장에 있어야 한다 */
    function fldPast(L, K, fs) {
        var S = {}, O = []; L.forEach(function (x) { var z = String(x.tx || '').split(/(?<=[.!?。])\s+|\n+|(?<=다)\.\s*|\s(?=\d+\.\s)/).map(function (s) { return s.replace(/\s+/g, ' ').trim(); }).filter(function (s) { return s.length > 8 && s.length < 400 && K.p.some(function (p) { return p[1].test(s); }) && K.s[1].test(s) && !/시험\s*항목|기준서|체크\s*리스트/.test(s) && fldNear(s, K); })[0]; if (!z) return; z = fldNear(z, K); var o = { t: x.t, f: x.f, w: x.w, s: z, same: fs.indexOf(x.f) >= 0, k: x.k }; var kk = S[x.k] ? x.k : z.replace(/\s/g, '').slice(0, 60); if (S[kk]) { if (S[kk].t < x.t) Object.assign(S[kk], o); return; } S[x.k] = S[kk] = o; O.push(o); }); return O.sort(function (a, b) { return b.same - a.same || b.t - a.t; });
    }
    /** 이미 물은 말은 빼고 이어 물을 말을 */
    function fldFoot(o, k) { var S = o.seen = o.seen || {}; S[k] = 1; var L = [['past', '전에도 이런 거 있었어?'], ['who', '누구한테 물어봐야 해'], ['say', '공장에는 뭐라고 해'], ['mail', '메일 써줘'], ['boss', '팀장님한테 뭐라고 보고해'], ['fix', '어떻게 처리해'], ['ship', '출하에 영향 있어?'], ['sum', '정리해줘'], ['note', '일일 노트에 쓸 말 만들어줘']].filter(function (x) { return !S[x[0]]; }).slice(0, 5); return (L.length ? '\n\n이어서 ' + L.map(function (x) { return '"' + x[1] + '"'; }).join(', ') + '.' : '\n\n') + ' 더 들으시면 "10대 중에 3대래" 처럼 말씀하세요.'; }
    var FCA9 = /거꾸로|반대로|뒤집|180\s*도|잘못\s*(달|꽂|붙|조립|장착)|오장착|오삽|때문|원인|바뀐|틀린|다른\s*(부품|자재)/;
    /** 순수 함수 — 전화로 더 물어볼 것. 이미 들은 것은 뺀다. 까닭으로 들리는 말을 들었으면 그것이 얼마나 퍼졌는지를 먼저 */
    function fldQs(K, all, eco) { var qs = []; if (!/\d+\s*(대|개|EA)/i.test(all)) qs.push('지금까지 몇 대를 만들었고 그 가운데 몇 대인지'); if (K.s[2] === '안 나옴') qs.push('아예 안 켜지는지, 켜지는데 화면만 안 나오는지, 어떤 신호를 넣었는지'); if (K.nm && K.nm !== '화면' && !/[A-Z]{1,3}\d{1,3}\b|\d{6}/.test(all.replace(/5\d{5}/g, ''))) qs.push('어느 ' + K.nm + (/(커넥터|케이블|보드)/.test(K.nm) ? '인지(보드 쪽인지 케이블 쪽인지, 부품 라벨 번호)' : '인지(자리와 부품 라벨 번호)')); if (K.s[2] === '안 맞음' && !FCA9.test(all)) qs.push('아예 안 들어가는지, 들어가는데 헐겁거나 걸리는지'); qs.push('사진(문제 난 자리, 제품 번호가 보이게)'); if (!/계속|멈|세웠/.test(all)) qs.push('지금도 만들고 있는지'); if (eco.length) qs.push('바뀐 부품이 섞여 있는지 — 결재 중인 설계변경: ' + eco.map(function (e) { return e.chg || e.no; }).join(', ')); if (FCA9.test(all)) qs.splice(1, 0, '같은 부품이 전부 그런지, 몇 개만 그런지(남은 부품도 열어 보기)', '이미 조립한 것에도 들어갔는지'); return qs; }
    function fldSay(o, k) {
        var K = o.K, P = o.d.P, nm = P.map(function (p) { return p.no + ' ' + String(p.name).split(/\s+/).pop(); }).join(', '), heard = '\n' + o.hd.map(function (h) { return '- ' + h.s + ' (' + md(h.t) + ' ' + ('0' + new Date(h.t).getHours()).slice(-2) + ':' + ('0' + new Date(h.t).getMinutes()).slice(-2) + ' 에 들음)'; }).join('\n'), all = o.hd.map(function (h) { return h.s; }).join(' '), qs = [];
        qs = fldQs(K, all, o.d.eco);
        var J = o.d.jobs.filter(function (j) { return !K.r.length || K.r.indexOf(j.r) >= 0; }), on = J.filter(function (j) { return !j.off; }).sort(function (a, b) { return K.r.indexOf(a.r) - K.r.indexOf(b.r); }), tw = P.map(function (p) { return String(p.name).split(/\s+/).pop(); }), hs = function (h) { var z = h.s.replace(/다고 함$/, '다고 합니다').replace(/라고 함$/, '라고 합니다'); tw.forEach(function (w) { if (w.length > 1 && z.indexOf(w + ' ') === 0) z = z.slice(w.length + 1); }); return z; }, site = o.d.site, who = (site.length ? '- 현장에 계신 분: ' + site.join(', ') + '\n' : '') + K.r.concat(K.r.length ? [] : ['기구', '회로']).map(function (r) { var L = o.d.jobs.filter(function (j) { return j.r === r; }); return L.length ? '- ' + r + ': ' + L.map(function (j) { return hon(j.n) + (j.off ? ' (✈️ ' + j.off + ')' : ''); }).join(', ') : ''; }).filter(Boolean).join('\n') + (o.d.plan ? '\n- 생산 일정: ' + hon(o.d.plan) : ''), foot = fldFoot(o, k), head = '**' + nm + '**' + (o.gs ? ' (제품을 말씀하지 않아 오늘 생산하는 것으로 봤습니다)' : '');
        o.on = on; o.qs = qs; o.nm = nm; var ca = FCA9.test(all), hl = function (h) { return hs(h); }, hm = function (t) { var d = new Date(t); return ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2); }, cnt = o.hd.map(function (h) { return (/\d+\s*대\s*(중|가운데)[^,.]{0,8}\d+\s*대|\d+\s*대/.exec(h.s) || [])[0]; }).filter(Boolean).pop() || '', rs = o.past ? o.past.filter(function (x) { return x.same; }).slice(0, 2) : [], plan9 = P.map(function (p) { return '- ' + p.no + ': ' + p.D.map(pawaRg).join(', ') + (p.note ? ' (' + p.note + ')' : ''); }).join('\n');
        if (k === 'start' || k === 'add') return '🚨 ' + head + '\n\n**들으신 말**' + heard + '\n' + (ca ? '⚠️ 원인으로 확정된 것은 아닙니다. 들으신 말이니 사진과 실물로 확인하세요.' : '원인은 아직 모릅니다. 짐작해서 적지 않았습니다.') + '\n\n**지금 전화로 물어볼 것**\n' + qs.map(function (x, i) { return (i + 1) + '. ' + x; }).join('\n') + '\n\n**바로 알릴 분**\n' + who + '\n\n일정표의 생산: ' + P.map(function (p) { return p.no + ' ' + p.D.map(pawaRg).join(', '); }).join(' / ') + '\n멈출지 계속할지는 앱이 정하지 않습니다.' + foot;
        if (k === 'who') return '🙋 **' + (on.length ? hon(on[0].n) + '께 먼저 물어보세요**(' + on[0].r + ' 담당' + (K.nm ? ', 들으신 것이 ' + K.nm + ' 이야기라서' : '') + ')' : '맡은 담당이 자리에 있는지 못 찾았습니다**') + '\n\n' + who + '\n\n**물어볼 말**\n"' + nm + ' ' + hs(o.hd[0]) + '. 전에 같은 일이 있었는지, 지금 만든 것을 어떻게 볼지 확인 부탁드립니다."' + foot;
        if (k === 'past') { var L = o.past || [], li = function (x) { return '- ' + md(x.t) + ' ' + (x.w || '') + (x.same ? '' : ' [' + x.f + ']') + ': "' + cut(x.s, 170) + '"'; }, A = L.filter(function (x) { return x.same; }), B = L.filter(function (x) { return !x.same; }); return '🔎 **' + (A.length ? '같은 프로젝트에 ' + (K.nm || '비슷한') + ' 이야기가 적힌 글 ' + A.length + '건이 있습니다' : '같은 프로젝트에서는 비슷한 글을 못 찾았습니다') + '**\n이번 것과 같은 원인인지는 글만으로 알 수 없습니다.' + (A.length ? '\n\n**같은 프로젝트**\n' + A.slice(0, 4).map(li).join('\n') : '') + (B.length ? '\n\n**다른 제품**(참고만 하세요)\n' + B.slice(0, 3).map(li).join('\n') : '') + '\n\n앱에 들어온 메일 업무(최근 반년)에서 부품과 증상이 한 문장에 적힌 것만 찾았습니다.' + foot; }
        if (k === 'say') return '📞 **공장에는 이렇게 말씀하세요**\n"확인하겠습니다. ' + qs.slice(0, 3).map(function (x) { return x.replace(/\(.*?\)/g, '').replace(/ — .*$/, ''); }).join(', ') + '부터 알려 주시고 사진을 보내 주세요. 문제 난 것은 따로 표시해 두시고, 억지로 끼우거나 고치지 말아 주세요. ' + (on.length ? on[0].r + ' 담당과 ' : '담당과 ') + '확인해서 바로 연락드리겠습니다."\n\n멈출지 계속할지를 물으면 "담당 확인 뒤 말씀드리겠습니다" 까지만 하세요. 앱이 정할 수 없습니다.' + foot;
        if (k === 'stop') return '✋ **멈출지 계속할지는 앱이 정하지 않습니다.** 아래를 듣고 ' + (on.length ? on.slice(0, 2).map(function (j) { return hon(j.n); }).join(', ') : '담당') + '과 정하세요.\n- 한 대만 그런지, 만든 것 대부분이 그런지\n- 나중에 고칠 수 있는 것인지, 다시 뜯어야 하는 것인지\n- 문제 난 부품이 결재 중인 설계변경과 관계있는지' + (o.d.ship.length ? '\n\n고객께 말한 출하: ' + o.d.ship.join(' / ') : '') + foot;
        if (k === 'boss') return '📋 **팀장님께는 이렇게 보고하세요**\n"' + nm + ' 생산 중에 공장에서 연락이 왔습니다. ' + o.hd.map(hs).join('. ') + '. ' + (ca ? '원인으로 확정된 것은 아니고' : '원인은 아직 모르고') + ', ' + qs.slice(0, 2).map(function (x) { return x.replace(/\(.*?\)/g, ''); }).join(', ') + '부터 확인하겠습니다. ' + (on.length ? on.slice(0, 2).map(function (j) { return hon(j.n); }).join(', ') + '께 확인을 부탁드리려고 합니다. ' : '') + (o.d.ship.length ? '고객께 말한 출하가 ' + o.d.ship.map(function (s) { return s.replace(/ ⚖️.*$/, ''); }).join(', ') + ' 입니다. 영향이 있는지 확인되는 대로 다시 보고드리겠습니다.' : '출하에 영향이 있는지 확인되는 대로 다시 보고드리겠습니다.') + '"\n\n이미 확인을 부탁하셨으면 "부탁드렸습니다" 로 바꿔 말씀하세요. 원인 짐작은 확인될 때까지 말씀하지 마세요.' + foot;
        if (k === 'fix') return '🛠 **어떻게 처리할지는 담당과 정하셔야 합니다.** 앱이 방법을 정하지 않습니다.' + heard + '\n\n**' + (on.length ? on.slice(0, 2).map(function (j) { return hon(j.n); }).join(', ') : '맡은 담당') + '께 정해 달라고 하실 것**\n1. 이미 조립한 것: 그대로 써도 되는지, 다시 손봐야 하는지, 손본다면 어디서 누가 하는지\n2. 아직 안 쓴 ' + (K.nm || '부품') + ': 골라내면 되는지, 바꿔 받아야 하는지, 바꿀 재고가 있는지\n3. 손본 뒤 무엇을 확인하고 내보내는지\n4. 다시 생기지 않게 누구에게 알려야 하는지' + (rs.length ? '\n\n**전에 적힌 비슷한 일**(같은 원인인지는 모릅니다)\n' + rs.map(function (x) { return '- ' + md(x.t) + ' ' + x.w + ': "' + cut(x.s, 170) + '"'; }).join('\n') : '') + (qs.length ? '\n\n그 전에 들어야 할 것: ' + qs.slice(0, 3).map(function (x) { return x.replace(/\(.*?\)/g, ''); }).join(', ') : '') + foot;
        if (k === 'cnt') return '🔢 **' + (cnt ? '들으신 것은 "' + cnt + '" 입니다**' : '몇 대를 만들었는지는 앱에서 알 수 없습니다**') + '\n\n일정표에 적힌 생산 예정은 아래와 같습니다. 만든 수량이 아닙니다.\n' + plan9 + '\n\n공장에 이렇게 물어보세요: "지금까지 몇 대 만들었고, 그 가운데 문제 난 것은 몇 대인가요? 아직 안 만든 것은 몇 대인가요?"' + foot;
        if (k === 'ship') return '🚚 **출하에 영향이 있는지는 아직 모릅니다.** 몇 대가 문제인지, 손보는 데 얼마나 걸리는지를 들어야 합니다.\n\n**고객께 말한 출하**\n' + (o.d.ship.length ? o.d.ship.map(function (x) { return '- ' + x; }).join('\n') : '- 회의록에서 못 찾음') + '\n\n**생산 예정**\n' + plan9 + (cnt ? '\n\n들으신 수량: ' + cnt : '') + '\n\n생산 일정 담당' + (o.d.plan ? ' ' + hon(o.d.plan) : '') + '께 "이 문제로 생산 날짜가 바뀌는지" 물어보세요. 확인되기 전에는 고객이나 영업에 날짜를 말씀하지 마세요.' + foot;
        if (k === 'sum') return '🧾 **' + nm + ' 현장 문제, 지금까지**\n\n**들은 것**\n' + o.hd.map(function (h) { return '- ' + hm(h.t) + ' ' + h.s; }).join('\n') + '\n\n**아직 모르는 것**\n- 원인' + (ca ? '(들으신 말은 있지만 확정은 아님)' : '') + '\n' + qs.map(function (x) { return '- ' + x; }).join('\n') + '\n- 출하 날짜가 바뀌는지' + (o.d.ship.length ? '\n\n**걸려 있는 출하**\n' + o.d.ship.map(function (x) { return '- ' + x; }).join('\n') : '') + '\n\n이 현장 문제만 정리했습니다. 하루 전체는 "하루 정리해줘" 라고 하세요. 누구께 연락하셨는지는 앱이 모릅니다.' + foot;
        if (k === 'note') return '📔 **일일 노트에 쓸 글** — 복사해서 쓰세요. 노트에는 적지 않았습니다.\n\n' + nm + ' 생산 중 ' + (K.nm ? K.nm + ' ' : '') + '문제\n한일: 현장 문제를 전해 들음 — ' + o.hd.map(function (h) { return h.s; }).join(', ') + '\n할일: ' + (on.length ? on.slice(0, 2).map(function (j) { return hon(j.n); }).join(', ') + '과 ' : '담당과 ') + '처리 방법 정하기, 공장에 ' + qs.slice(0, 2).map(function (x) { return x.replace(/\(.*?\)/g, ''); }).join(', ') + ' 확인\n막힌일: 원인과 ' + (cnt ? '' : '문제 수량, ') + '출하 영향이 아직 확인되지 않음\n\n전화하시거나 메일 보내신 일은 앱이 몰라서 넣지 않았습니다. 하신 것은 "한일" 에 더해 주세요.' + foot;
        return '';
    }
    async function fld(q0, p) {
        push('user', q0); var o = FLD9, end = function (t) { say(t); o.at = Date.now(); o.msg = SAID; FLD9 = o; return true; };
        if (p.k === 'start') {
            var K0 = fldKind(q0), b = push('ai', '🚨 **전화 중이시면 이것부터 물어보세요**\n' + fldQs(K0, fldHeard(q0), []).map(function (x, i) { return (i + 1) + '. ' + x; }).join('\n') + '\n\n생산 일정과 담당을 보는 중…', { pending: true }), d = null, er = ''; try { d = await pdy(q0, 'data'); } catch (e) { er = String(e && e.message || e).slice(0, 80); } var i = window._ganttQaHistory.indexOf(b); if (i >= 0) window._ganttQaHistory.splice(i, 1);
            if (!d) { say((er ? '⚠️ 생산 일정을 읽지 못했습니다 — ' + er : '🚨 가까운 날에 생산하는 내 제품을 일정 메일에서 못 찾았습니다. 제품 번호를 넣어 다시 말씀해 주세요.') + '\n\n우선 전화로는 몇 대 가운데 몇 대인지, 어느 자리인지, 사진부터 받으세요.'); return true; }
            if (!d.named) { var td = d.P.filter(function (x) { return x.D.some(function (r) { return r.a <= t00() && r.b >= t00(); }); }); if (td.length) d.P = td; } o = { d: d, K: fldKind(q0), hd: [{ s: fldHeard(q0), t: Date.now() }], gs: !d.named, past: null }; return end(fldSay(o, 'start'));
        }
        if (p.k === 'add') { o.hd.push({ s: fldHeard(q0), t: Date.now() }); var k2 = fldKind(q0); if (!o.K.p.length && k2.p.length) o.K = k2; return end(fldSay(o, 'add')); }
        if (p.k === 'past') {
            if (!o.K.p.length && o.K.s[2] === '문제') return end('🔎 증상을 조금 더 말씀해 주시면 전에 있던 일을 찾겠습니다. 예: "커넥터가 안 맞는대"'); if (!o.past) { var b3 = push('ai', '🔎 전에 적힌 글을 찾는 중…', { pending: true }), L = []; try { var g = (await window._qaSourcesFor('모든 프로젝트 업무')).srcs || []; g.forEach(function (src) { var f = String(src.file || '').replace(/\.json$/i, ''); (src.gd || []).forEach(function (r) { var m = r && r._mailRaw; if (!m || m.approval) return; var t = Date.parse(String(m.date || '').replace(' ', 'T')) || 0; if (!t || Date.now() - t > 183 * DAY || t > Date.now()) return; var pc = (window._mailContentParse && window._mailContentParse(r[(src.ci || {}).content])) || {}; L.push({ t: t, f: f, w: String(pc.from || '').slice(0, 14), sj: m.subject, tx: [pc.core, pc.prob, pc.issue].filter(Boolean).join('\n'), k: f + '|' + ((window._qaSubjBase && window._qaSubjBase(m.subject)) || m.subject) }); }); }); o.past = fldPast(L, o.K.p.length ? o.K : { p: [[0, o.K.s[1]]], s: o.K.s }, o.d.P.map(function (x) { return x.f; })); } catch (e) { o.past = null; } var i3 = window._ganttQaHistory.indexOf(b3); if (i3 >= 0) window._ganttQaHistory.splice(i3, 1); if (!o.past) return end('⚠️ 전에 적힌 글을 읽지 못했습니다. 없는 것이 아니라 모르는 것입니다.'); } return end(fldSay(o, 'past'));
        }
        if (p.k === 'cust') return end(pdySay('cust', o.d, q0)); if (p.k !== 'mail') return end(fldSay(o, p.k));
        var sn9 = Object.assign({}, o.seen); fldSay(o, 'who'); o.seen = sn9; o.seen.mail = 1; var my = o.d.my || '', nQ = bookOf().filter(function (x) { return x.name !== x.dept && x.name.length > 1 && x.name !== my && q0.indexOf(x.name) >= 0; }).map(function (x) { return x.name; }), W = nQ.length ? nQ : /공장|현장|생산/.test(q0) && o.d.plan ? [o.d.plan] : o.on.filter(function (j, i, a) { return a.findIndex(function (z) { return z.n === j.n; }) === i; }).slice(0, 3).map(function (j) { return j.n; }), to = W.map(function (n) { return mailOf(o.d.G, n); }).filter(Boolean), sj = '[긴급 확인] ' + o.nm + ' 생산 중 ' + (o.K.nm ? o.K.nm + ' ' : '') + '문제 확인 부탁드립니다';
        var bd = '안녕하십니까 ' + my + ' 입니다.' + (W.length ? ' ' + W.map(hon).join(', ') + ' !' : '') + '\n' + o.nm + ' 생산 중에 공장에서 아래와 같이 연락을 받았습니다.\n\n' + o.hd.map(function (h) { return '- ' + h.s; }).join('\n') + '\n\n' + (FCA9.test(o.hd.map(function (h) { return h.s; }).join(' ')) ? '원인으로 확정된 것은 아닙니다.' : '원인은 아직 모릅니다.') + ' 아래를 확인 부탁드립니다.\n1. 전에 같은 일이 있었는지, 있었다면 어떻게 처리했는지\n2. 지금 만든 것을 그대로 쓸 수 있는지, 다시 손봐야 하는지\n3. 남은 수량을 계속 만들어도 되는지\n\n공장에서 더 받을 것: ' + o.qs.map(function (x) { return x.replace(/ — .*$/, ''); }).join(' / ') + '\n받는 대로 이어서 보내 드리겠습니다.\n\n오늘 생산 중이라 확인되는 것부터 먼저 회신해 주시기 바랍니다.\n수고하십시요.', t = '✉️ **담당께 확인을 부탁하는 메일 초안**(아직 보내지 않았습니다)\n\n받는 사람: ' + (to.join(', ') || '[받는 분] — "○○ 님한테 메일 써줘" 라고 하시면 넣습니다') + '\n제목: ' + sj + '\n\n' + bd + '\n\n⚠️ 생산 중이면 메일보다 전화가 빠릅니다. 사내용이니 고객께 그대로 보내지 마세요.';
        var d9 = !to.length || window._tgqaRemote || !window._qaMakeWriteDraft ? null : window._qaMakeWriteDraft('gw_mail_send', { to: to.join(', '), subject: sj, body: bd }, { steps: [{ rows: to.map(function (e) { return { email: e }; }) }], question: '메일 초안' });
        if (d9 && d9.ok && window._ganttQaShowConfirmButtons) { window._ganttQaShowConfirmButtons(t + '\n\n아래 [✅ 발송]을 누르셔야 나갑니다. 보내면 되돌릴 수 없습니다.', [{ label: '✅ 발송', value: '발송', style: 'confirm' }, { label: '취소', value: '쓰기취소', style: 'cancel' }]); SAID = window._ganttQaHistory[window._ganttQaHistory.length - 1]; OURS.push(SAID); if (window._renderGanttQaMessages) window._renderGanttQaMessages(); o.at = Date.now(); o.msg = SAID; FLD9 = o; return true; } return end(t);
    }
    /** 고객이 부르는 짧은 이름 — 프로젝트의 고객모델내역에 적힌 것 가운데 내 프로젝트 하나에만 있는 것. 이름을 코드에 적지 않는다 */
    function kwMore(G, kw) {
        var C = {}; (G.S || []).forEach(function (s) { var f = String(s.file || '').replace(/\.json$/, ''), m = s.meta || {}; (String(m['고객모델내역'] || '').toUpperCase().match(/[A-Z]{3,8}/g) || []).filter(function (w, i, a) { return a.indexOf(w) === i && !/^(ASY|ASSY|DISPLAY|MONITOR|KORTEK|PCAP|TOUCH|LCD|LED|[UFQ]HD|WITH|WTOUCH|PANEL|UNIT|REV|VAR|ALT|INCH|BLACK|FRAME|OPEN|MAIN|UPPER|LOWER|TOPPER)$/.test(w); }).forEach(function (w) { (C[w] = C[w] || []).push(f); }); });
        Object.keys(C).forEach(function (w) { if (C[w].length === 1 && !kw[w.toLowerCase()]) kw[w.toLowerCase()] = C[w]; }); return kw;
    }
    /* 📞 "방금 영업에서 전화 왔는데 ○○ 언제 나가냐고 물어봐"(2026-12-31) — 고객에게 이미 말한 출하일이 생산보다 앞선 것을 빼놓고 답했고, 그 날짜를 다시 물으니 다른 자재 이야기로 샜다.
       말한 출하일과 생산 예정을 맞대 지금 전화로 할 말만 준다(AI 0회). 출하일은 앱이 정하지 않는다. 메일은 초안까지 */
    var CAL9 = null;
    /** 순수 함수 */
    function calAsk(q, live, now) {
        q = String(q || '').trim(); if (!q || q.length > 90 || /#G\d/.test(q)) return null; var hr = calHear(q, now, bookOf().filter(function (b) { return b.name !== b.dept; }).map(function (b) { return b.name; })); if (hr && (live || ((hr.w || /생산|공장/.test(q)) && /생산|출하|납기|당(긴|길|겨|기)|나갈|나간|먼저/.test(q) && !/샘플|부품|자재|입고|견적|도면/.test(q)))) return { k: 'hear', h: hr };
        if (/(전화|연락|메신저|카톡|문자)\S*\s*(가\s*|를\s*)?(왔|와|받|하셨|하셔)|(영업|고객|바이어)\S{0,3}\s.*(물어|묻|궁금|재촉|독촉)/.test(q) && /언제|납기|출하|나가|나갈|선적/.test(q) && !/메일\s*(이|은|왔)|써\s*줘|작성|회의/.test(q) && /(나가|나갈|출하|납기|선적|보내|받을)/.test(q)) return { k: 'start', who: /고객|바이어/.test(q) ? '고객' : /영업/.test(q) ? '영업' : '' };
        if (!live) return null; if (/고객/.test(q) && /회의|미팅/.test(q) && /어떻게|뭐라|말/.test(q) && !/메일/.test(q)) return { k: 'cust' }; if (/일정/.test(q) && /정리|보여|다시/.test(q) && !/메일|간트/.test(q)) return { k: 'sum' }; var mail = /(메일|답장|글|회신)/.test(q) && /써|작성|만들|초안|보내/.test(q); if (mail && /고객/.test(q)) return { k: 'nocust' }; if (mail && /생산|당길|당겨|앞당/.test(q)) return { k: 'prod' }; if (mail) return { k: 'reply' };
        if (/생산/.test(q) && /물어/.test(q) && /당길|당겨|앞당/.test(q)) return { k: 'prod' }; var d = memoDate(q, now); if (d && !/언제/.test(q) && /안\s*(돼|되)|못\s*(해|맞|나)|되는|될까|되나|돼|가능|맞출|나갈\s*수/.test(q)) return { k: 'can', d: d.t }; if (/언제/.test(q) && /된다|가능|나간다|말|해|답|돼/.test(q)) return { k: 'when' }; if (/뭐라|어떻게|어떡/.test(q) && /답|말|해|하|대답|얘기|전하|전해/.test(q)) return { k: 'say' }; return null;
    }
    function calQ(q) { var z = (window._ganttQaHistory || []).slice(-1)[0]; return calAsk(q, !!(CAL9 && z === CAL9.msg && Date.now() - CAL9.at < 36e5), Date.now()); }
    /** 순수 함수 — 말할 수 있는 것. P 제품 {no, name, D, t}, S 말한 출하 {nm, due, t} */
    function calLine(o) {
        var P = o.P, S = o.S, nm = o.nm || P.map(function (p) { return p.no; }).join(', '), pd = P.filter(function (p) { return p.D.length; }).map(function (p) { return (P.length > 1 ? p.no + ' ' : '') + p.D.map(pawaRg).join(', '); }).join(' / '), E = P.map(function (p) { return p.D.length ? p.D[p.D.length - 1].b : 0; }), end = Math.max.apply(null, E.concat([0])), bad = S.filter(function (x) { return end && x.due < end && o.warn(x); });
        var sn = nm.replace(/\s*(?<!\d)5\d{5}(?!\d).*$/, '') || nm, est = pd ? '' : P.map(function (p) { return p.say; }).filter(Boolean)[0] || '', st = Math.min.apply(null, P.map(function (p) { return p.D.length ? p.D[0].a : 9e15; }));
        if (pd && P.length > 1) return { pd: pd, end: end, bad: bad, s: sn + '는 제품마다 생산일이 달라 ' + md(st) + ' 부터 ' + md(end) + ' 까지 이어집니다. 어느 제품 몇 대를 말씀하시는지 알려 주시면 생산에 확인하고 답드리겠습니다.' };
        nm = sn; return { pd: pd, est: est, end: end, bad: bad, s: est ? nm + '는 ' + est + ' 생산 예상이라 빨라도 그 뒤입니다. 정확한 날짜는 생산에 확인하고 다시 말씀드리겠습니다.' : pd ? nm + ' 생산이 ' + pd + ' 예정이라 ' + (bad.length ? bad.map(function (x) { return md(x.due); }).filter(function (v, i, a) { return a.indexOf(v) === i; }).join(', ') + ' 출하는 지금 일정으로는 어렵습니다. ' : '빨라도 그 뒤입니다. ') + '정확한 출하일은 생산에 확인하고 다시 말씀드리겠습니다.' : nm + ' 생산 날짜를 아직 확인하지 못했습니다. 확인하고 다시 말씀드리겠습니다.' };
    }
    function calSay(o, k, d) {
        var c = calLine(o), say9 = '\n\n**전화로는 이렇게만 말씀하세요**\n"' + c.s + '"', fact = (o.S.length ? '\n' + o.S.map(function (x) { return '- 고객에게 말한 출하일: ' + x.nm + ' **' + md(x.due) + '**' + (x.t ? ' (' + md(x.t) + ' 메일)' : '') + (x.dec ? ' → ' + md(x.dec) + ' 로 다시 알리기로 적어 두셨습니다' : ''); }).join('\n') : '\n- 고객에게 말한 출하일은 메일에서 못 찾았습니다') + (o.S2 && o.S2.length ? '\n- 같은 프로젝트에서 말한 출하일: ' + o.S2.map(function (x) { return x.nm + ' ' + md(x.due); }).join(', ') + ' — 이 제품 것인지는 적혀 있지 않습니다' : '') + '\n' + o.P.map(function (p) { return '- 우리 생산 예정: ' + p.no + ' ' + (p.D.length ? '**' + p.D.map(pawaRg).join(', ') + '**' : p.say ? p.say + ' 예상' : '날짜 모름') + (p.prep && /\d\//.test(p.prep) ? ' · 사전 조립 ' + p.prep : '') + (p.n ? ' · ' + p.n + '대' : '') + (p.t ? ' (' + md(p.t) + ' 일정 메일)' : ''); }).join('\n'), next = '\n\n이어서 "그렇게 답장 써줘", "생산에 당길 수 있는지 물어보는 메일 써줘".';
        if (k === 'can') { var late = c.end && d < c.end, pr = o.S.some(function (x) { return x.due === d; }); return !c.end ? '📞 생산 날짜를 몰라 **' + md(d) + ' 이 되는지 말할 수 없습니다.**' + fact + next : (late ? '📞 **네, 지금 일정으로는 ' + md(d) + ' 에 다 나갈 수 없습니다.** 생산이 ' + c.pd + ' 이라 ' + md(d) + ' 보다 늦게 끝납니다.' : '📞 **' + md(d) + ' 이면 생산은 끝나 있을 날입니다.** 다만 출하일로 정해진 것은 아니니 생산에 확인하고 답하세요.') + (pr ? '\n⚠️ ' + md(d) + ' 은 고객에게 이미 말한 출하일입니다. 날짜를 바꾸려면 고객께 다시 알려야 합니다.' : '') + (late ? '\n\n되게 하려면 생산을 당기거나 일부를 먼저 낼 수 있는지 생산에 물어보셔야 합니다. 되는지는 앱에 없습니다.' : '') + next; }
        if (k === 'when') return '📞 **날짜를 정해서 말씀하지 마세요.** 앱에 확정된 출하일이 없습니다.' + (c.end ? '\n말할 수 있는 것은 "빨라도 생산이 끝나는 ' + wd9(c.end) + ' 뒤" 까지입니다.' : '') + say9 + next;
        if (k === 'say') return '📞' + say9.replace(/^\n\n/, ' ') + (o.who === '고객' ? '\n\n고객께는 날짜를 바로 말씀하지 마시고, 영업과 먼저 맞추세요.' : '') + (c.bad.length ? '\n\n⚠️ 고객에게 이미 ' + c.bad.map(function (x) { return md(x.due); }).join(', ') + ' 로 말한 건이라, 영업이 고객께 새 날짜를 말하기 전에 서로 맞춰야 합니다.' : '') + next;
        return '📞 **' + (o.nm || '') + (c.bad.length ? ' — 말한 출하일이 생산보다 앞섭니다**' : c.end ? (o.P.length > 1 ? ' — 제품마다 생산일이 다릅니다**' : ' — 생산은 ' + c.pd + ' 예정입니다**') : c.est ? ' — 생산은 ' + c.est + ' 예상입니다**' : ' — 생산 날짜를 못 찾았습니다**') + fact + say9 + next;
    }
    /* 🗣 생산에 물은 답을 말로 전할 때(2026-12-31) — "못 당긴대"·"일부만 먼저 낼 수 있대". 들은 말은 누구 말인지와 함께 두고, 일정표와 어긋나면 짚는다. 고객께 보낼 글은 만들지 않는다 */
    /** 순수 함수 — 들은 말 한 줄. 아니면 null */
    function calHear(q, now, names) {
        q = String(q || '').trim(); if (q.length > 90 || /[?？]\s*$|써\s*줘|메일\s*(써|작성)/.test(q) || !/(대|대요|래|래요|다네|다는데|답니다|답이\s*왔어|다고\s*(해|했|하|합|왔|들었)\S*|수\s*있음|수\s*없음)[.!]*$/.test(q)) return null;
        var d = memoDate(q, now), n = (/(\d{1,5})\s*대(?=\s|만|는|를|까지|씩|$)/.exec(q.replace(/대[.!]*$/, '')) || [])[1] || '', neg = /못\s*(당|맞|해|낸|내|한)|안\s*(된|돼|될)|수\s*없|어렵|불가|힘들/.test(q), part = /일부|먼저|나눠|분할/.test(q) || !!n, pull = /당(긴|길|겨|기)/.test(q), late = /늦|밀린|밀려|미뤄|미룬/.test(q), out = /낼|나갈|나간|보낼|출하|가능|맞출|맞춘|된대|된다/.test(q);
        var k = part && !neg && out ? 'part' : neg && (pull || out || d) ? 'no' : late ? 'late' : (pull || out && d) && !neg ? 'yes' : ''; if (!k) return null; var w = (names || []).filter(function (x) { return x.length > 1 && q.indexOf(x) >= 0; })[0] || '';
        return { k: k, d: d ? d.t : 0, n: n, w: w, t: now };
    }
    function calNew(o, q) { var z = (window._ganttQaHistory || []).slice(-2)[0]; if (!o || !o.P || z !== o.msg) return true; var W = normQ9(q).toLowerCase().match(/[a-z]{4,}|(?<!\d)5\d{5}(?!\d)/g) || []; return W.length > 0 && !W.some(function (w) { return String(o.nm).toLowerCase().indexOf(w) >= 0 || o.P.some(function (p) { return (p.no + ' ' + p.name).toLowerCase().indexOf(w) >= 0; }); }); }
    function calHs(h, bare) { var d = h.d ? md(h.d) + ' ' : '', s = { no: '생산을 ' + (h.d ? md(h.d) + ' 에 맞춰 ' : '') + '당기기 어렵다고 함', part: d + (h.d ? '에 ' : '') + (h.n ? h.n + '대를' : '일부를') + ' 먼저 낼 수 있다고 함', yes: h.d ? d + '에 맞출 수 있다고 함' : '생산을 당길 수 있다고 함', late: '생산이 ' + (h.d ? md(h.d) + ' 로 ' : '') + '늦어진다고 함' }[h.k]; return bare ? s : s + ' — ' + (h.w ? hon(h.w) + ' 말씀' + (h.as ? '으로 봄' : '') + ', ' : '전해 들으신 말, ') + md(h.t) + ' 에 들음'; }
    /** 순수 함수 — 들은 말을 넣은 지금 모습 */
    function calNow(o) {
        var c = calLine(o), H = o.hr || [], of = function (k) { return H.filter(function (h) { return h.k === k; }).pop() || null; }, no = of('no'), part = of('part'), yes = of('yes'), late = of('late'), nm = String(o.nm || '').replace(/\s*(?<!\d)5\d{5}(?!\d).*$/, '') || o.nm, st = Math.min.apply(null, o.P.map(function (p) { return p.D.length ? p.D[0].a : 9e15; })), want = o.S.map(function (x) { return x.due; })[0] || 0, tot = o.S.map(function (x) { return (/(\d+)\s*대/.exec(x.nm) || [])[1] || ''; })[0] || (o.P[0] || {}).n || '', ask = [], warn = [];
        if (yes && no && yes.t >= no.t) no = null; else if (yes && no) yes = null; var d = part && part.d, s = nm + (late ? ' 생산이 ' + (late.d ? md(late.d) + ' 로 ' : '') + '늦어진다고 합니다. ' : yes ? ' 는 ' + (yes.d ? md(yes.d) + ' 에 맞출 수 있다고 합니다. ' : '생산을 당길 수 있다고 합니다. ') : c.end ? ' 생산은 ' + c.pd + ' 그대로이고' + (no ? ' 당기기 어렵다고 합니다. ' : ' 바뀐 것이 없습니다. ') : no ? ' 생산은 당기기 어렵다고 합니다. ' : ' ');
        if (part && yes && yes.d && yes.d > (d || 0)) { s = nm + ' 는 ' + (d ? md(d) + ' 에 ' : '먼저 ') + (part.n ? part.n + '대' : '일부') + ', 나머지는 ' + md(yes.d) + ' 에 낼 수 있다고 합니다. 아직 확정은 아니라서, 정해지면 다시 말씀드리겠습니다.'; if (!part.n) ask.push('먼저 낼 수 있는 수량'); ask.push('이대로 확정인지(일정 메일로 받기)'); if (d && st < 9e15 && d <= st) { warn.push('일정표의 생산은 ' + md(st) + ' 에 시작합니다. ' + md(d) + ' 에 먼저 내려면 그 물량은 더 일찍 만들어야 하니, 언제 만드는지 함께 확인하세요'); ask.push('먼저 낼 물량을 만드는 날'); } }
        else if (part) { s += (d ? md(d) + ' 에는 ' : '먼저 ') + (part.n ? part.n + '대만' : '일부만') + ' 낼 수 있다고 하고, ' + (part.n ? '' : '몇 대인지와 ') + '나머지 날짜는 확인하고 다시 말씀드리겠습니다.'; if (!part.n) ask.push((d ? md(d) + ' 에 ' : '') + '먼저 낼 수 있는 수량'); if (!d) ask.push('먼저 내는 날짜'); ask.push('나머지' + (tot && part.n && +tot > +part.n ? ' ' + (tot - part.n) + '대' : '') + '의 출하일'); if (d && st < 9e15 && d <= st) { warn.push('일정표의 생산은 ' + md(st) + ' 에 시작합니다. ' + md(d) + ' 에 먼저 내려면 그 물량은 더 일찍 만들어야 하니, 언제 만드는지 함께 확인하세요'); ask.push('먼저 낼 물량을 만드는 날'); } }
        else if (yes) { s += '새 일정이 정해지면 다시 말씀드리겠습니다.'; ask.push('바뀐 생산 날짜와 출하일(일정 메일로 받기)'); } else { s += (c.bad.length ? md(c.bad[0].due) + ' 출하는 어렵습니다. ' : '') + '출하일은 다시 정해서 말씀드리겠습니다.'; ask.push('일부를 먼저 낼 수 있는지', '가장 빠른 출하 가능일'); }
        return { c: c, no: no, part: part, yes: yes, late: late, s: s, ask: ask, warn: warn, st: st, want: want, tot: tot, nm: nm };
    }
    function calFacts(o) { return (o.S.length ? o.S.map(function (x) { return '- 고객께 말씀드린 출하일: ' + x.nm + ' ' + md(x.due); }).join('\n') + '\n' : '') + o.P.map(function (x) { return '- 일정표의 생산: ' + x.no + ' ' + (x.D.length ? x.D.map(pawaRg).join(', ') : x.say ? x.say + ' 예상' : '날짜 확인 필요') + (x.t ? ' (' + md(x.t) + ' 일정 메일)' : ''); }).join('\n') + (o.hr || []).map(function (h) { return '\n- 새로 들은 것: ' + calHs(h); }).join(''); }
    function calHrSay(o, k) {
        var n = calNow(o), foot = '\n\n이어서 "영업에 뭐라고 해", "영업에 메일 써줘", ' + (n.ask.length ? '"생산에 메일 써줘", ' : '') + '"고객 회의 때 어떻게 말해", "일정 다시 정리해줘".', w9 = n.warn.length ? '\n\n⚠️ ' + n.warn.join('\n⚠️ ') : '', a9 = '\n\n**아직 정해지지 않은 것**\n' + n.ask.map(function (x) { return '- ' + x; }).join('\n');
        if (k === 'say') return '📞 **영업에는 이렇게 말씀하세요**\n"' + n.s + '"' + (n.want ? '\n\n고객께 이미 ' + md(n.want) + ' 로 말한 건이니, 고객께 언제 누가 알릴지도 함께 정하세요.' : '') + w9 + foot;
        if (k === 'cust') return '🎙 **고객 회의에서는 여기까지만 말씀하세요**\n"' + (n.want ? md(n.want) + ' 출하 건은 ' : '출하 일정은 ') + '생산 일정을 다시 확인하고 있습니다. 정해지는 대로 영업을 통해 알려 드리겠습니다."\n\n**아직 말씀하지 마세요**\n' + (n.part ? '- ' + (n.part.d ? md(n.part.d) + ' 에 ' : '') + '일부를 먼저 낸다는 것 — ' + (n.part.n ? '확정된 글이 없습니다' : '수량이 정해지지 않았습니다') + '\n' : '') + (n.c.end ? '- 사내 생산 날짜(' + n.c.pd + ')\n' : '') + '- 생산에서 들으신 말과 그 까닭\n\n**회의 전에 정하실 것**\n' + n.ask.map(function (x) { return '- ' + x; }).join('\n') + (n.want ? '\n- ' + md(n.want) + ' 를 바꾸는 것을 고객께 누가 먼저 알릴지(영업과)' : '') + '\n\n고객께 보낼 글은 쓰지 않습니다.' + foot;
        if (k === 'sum') { var L = []; o.P.forEach(function (p) { var pr = /(\d+)\/(\d+)/.exec(p.prep || ''); if (pr && p.D.length) { var y = new Date(p.D[0].a), v = +new Date(y.getFullYear(), pr[1] - 1, +pr[2]); L.push([v, p.no + ' 사전 조립']); } p.D.forEach(function (r) { L.push([r.a, p.no + ' 생산' + (r.b > r.a ? '(' + pawaRg(r) + ')' : '')]); }); }); o.S.forEach(function (x) { L.push([x.due, '고객께 말한 출하일 — ' + x.nm + (n.part && n.part.d === x.due ? ' 가운데 ' + (n.part.n ? n.part.n + '대만' : '일부만') + ' 낼 수 있다고 들음' : x.warn ? ' · ⚠️ 생산보다 앞섬' : '')]); }); if (n.part && n.part.d && !o.S.some(function (x) { return x.due === n.part.d; })) L.push([n.part.d, (n.part.n ? n.part.n + '대' : '일부') + ' 먼저 출하(들은 말, 확정 아님)']);
            return '🗓 **' + o.nm + ' 지금 일정**\n' + L.sort(function (a, b) { return a[0] - b[0]; }).map(function (x) { return '- **' + md(x[0]) + '** ' + x[1]; }).join('\n') + ((o.hr || []).length ? '\n\n**들으신 말**\n' + o.hr.map(function (h) { return '- ' + calHs(h); }).join('\n') : '') + a9 + w9 + '\n\n간트와 노트에는 적지 않았습니다. 출하일이 정해지면 "' + n.nm + ' 출하일 M/D 로 정해졌어" 라고 하세요. 할 일 목록이 그 날짜로 바뀝니다.'; }
        return '📝 **이렇게 알아들었습니다**\n- ' + calHs(o.hr[o.hr.length - 1]) + '\n\n**지금 모습**\n' + calFacts(o).split('\n').filter(function (x) { return !/새로 들은/.test(x); }).join('\n') + (o.hr.length > 1 ? o.hr.slice(0, -1).map(function (h) { return '\n- 앞서 들은 것: ' + calHs(h); }).join('') : '') + w9 + a9 + (o.hr[o.hr.length - 1].as ? '\n\n누가 한 말인지 말씀하지 않으셔서 ' + hon(o.hr[o.hr.length - 1].w) + ' 말씀으로 봤습니다. 다르면 이름을 넣어 다시 말씀해 주세요. 메일에는 "생산 쪽 답" 으로 적습니다.' : '') + '\n\n들으신 말은 이 대화에서만 쓰고 간트와 노트에는 적지 않았습니다.' + foot;
    }
    async function calGet(q0, who) {
        var T9 = await todo({ max: 80, ms: 60000 }); if (!T9.ok) return { er: T9.why }; var pk = await TODO9.p, G = pk.G, own9 = myNos(G), tb = window._qaPlanTbl9 ? (await window._qaPlanTbl9()) || {} : {}, R = tb.R || {}, W = shipWords(G), kw = {}, now = Date.now(); Object.keys(W).forEach(function (w) { if (!W[w].other && W[w].f.length) kw[w] = W[w].f.map(function (f) { return f.replace(/\.json$/, ''); }); });
        var P = Object.keys(R).filter(function (n) { return own9[n]; }).map(function (n) { var x = pk.plan.filter(function (z) { return z.no.indexOf(n) >= 0; })[0] || {}; return { no: n, name: String(R[n].name || '').trim(), f: own9[n], D: pawaDays(R[n], now).filter(function (r) { return r.b >= t00(); }), say: x.say || '', prep: R[n].prep || '', n: R[n].n || '', t: R[n].t, w: x.w || '' }; }), S9 = (T9.items || []).concat(await missShips()).filter(function (x) { return x.kind === 'ship'; }), A = pdyPick(normQ9(q0), P, kwMore(G, kw)); if (!A.length) return { none: P.filter(function (p) { return p.D.length || p.say; }), G: G };
        var F = A.map(function (p) { return p.f; }).filter(function (f) { return P.every(function (p) { return p.f !== f || A.indexOf(p) >= 0; }); }), F2 = A.map(function (p) { return p.f; }), S2 = S9.filter(function (x) { var f = String(x.f || '').replace(/\.json$/, ''); return !/(?<!\d)5\d{5}(?!\d)/.test(x.nm) && F2.indexOf(f) >= 0 && F.indexOf(f) < 0; }), S = S9.filter(function (x) { return A.some(function (p) { return x.nm.indexOf(p.no) >= 0; }) || (!/(?<!\d)5\d{5}(?!\d)/.test(x.nm) && F.indexOf(String(x.f || '').replace(/\.json$/, '')) >= 0); }), nw = (normQ9(q0).match(/[A-Za-z]{4,}/g) || [])[0], c = null; S.forEach(function (x) { if (!c) c = CARD9.get(x); }); var c2 = pk.C.filter(function (z) { return z.shipc && S.some(function (x) { return String(z.f || z.file || '').replace(/\.json$/, '') === String(x.f || '').replace(/\.json$/, '') || String(z.sj).indexOf(x.nm.split(' ')[0]) >= 0; }); })[0];
        return { S2: S2, P: A, S: S.map(function (x) { var r = decShip(x.nm); return { nm: x.nm, due: x.due, t: x.t, pd: x.pd, warn: x.warn, dec: r && r.ship !== x.due ? r.ship : 0 }; }), nm: nw ? nw.charAt(0).toUpperCase() + nw.slice(1).toLowerCase() + ' ' + A.map(function (p) { return p.no; }).join(', ') : A.map(function (p) { return p.name.split(/\s+/).pop() + ' ' + p.no; }).join(', '), G: G, who: who, warn: function (x) { return !!x.warn; }, sale: (c2 || c || {}).who || '', why: T9.why || '' };
    }
    async function cal(q0, p) {
        push('user', q0); var o = CAL9, end = function (t) { say(t); o.at = Date.now(); o.msg = SAID; CAL9 = o; return true; };
        if (p.k === 'start') { var b = push('ai', '📞 전화 중이시면 우선 **"확인하고 바로 다시 말씀드리겠습니다"** 라고만 하세요. 날짜는 아직 말씀하지 마세요.\n\n말한 출하일과 생산 일정을 맞춰 보는 중…', { pending: true }), r; try { r = await calGet(q0, p.who); } catch (e) { r = { er: String(e && e.message || e).slice(0, 80) }; } var i = window._ganttQaHistory.indexOf(b); if (i >= 0) window._ganttQaHistory.splice(i, 1); if (r.er) { say('⚠️ 일정을 읽지 못했습니다 — ' + r.er + '\n전화로는 "확인하고 다시 말씀드리겠습니다" 라고만 하세요.'); return true; } if (r.none) { say('📞 어느 제품인지 알아듣지 못했습니다. 제품 이름이나 번호를 넣어 다시 말씀해 주세요.' + (r.none.length ? '\n' + r.none.slice(0, 6).map(function (x) { return '- ' + x.no + ' ' + x.name; }).join('\n') : '') + '\n\n고객이 부르는 다른 이름이면 프로젝트 개요의 메일키워드에 적어 두시면 다음부터 알아듣습니다.\n우선은 "확인하고 다시 말씀드리겠습니다" 라고만 하세요.'); return true; } o = r; return end(calSay(o, 'start') + (o.why ? '\n⚠️ ' + o.why : '')); }
        if (p.k === 'hear') { if (calNew(o, q0)) { var b2 = push('ai', '📝 일정과 맞춰 보는 중…', { pending: true }), r2; try { r2 = await calGet(q0, ''); } catch (e) { r2 = { er: String(e && e.message || e).slice(0, 80) }; } var i2 = window._ganttQaHistory.indexOf(b2); if (i2 >= 0) window._ganttQaHistory.splice(i2, 1); if (r2.none && !(o && o.P && (window._ganttQaHistory || []).slice(-2)[0] === o.msg)) { var u2 = window._ganttQaHistory; u2.pop(); return false; } if (r2.er || r2.none) { say(r2.er ? '⚠️ 일정을 읽지 못했습니다 — ' + r2.er : '📝 어느 제품 이야기인지 알아듣지 못했습니다. 제품 이름이나 번호를 넣어 다시 말씀해 주세요.'); return true; } o = r2; } if (!p.h.w && (o.hr || []).length && o.hr[o.hr.length - 1].w) { p.h.w = o.hr[o.hr.length - 1].w; p.h.as = 1; } o.hr = (o.hr || []).concat(p.h); return end(calHrSay(o, 'hear')); }
        if (p.k === 'nocust') return end('✋ 고객께 보낼 글은 쓰지 않습니다. 날짜가 정해지지 않았고, 고객께는 영업이 알리는 것이 맞습니다.\n\n대신 "영업에 메일 써줘" 로 영업에 보낼 글을, "고객 회의 때 어떻게 말해" 로 하실 말씀을 준비해 드립니다.'); if (/^(cust|sum)$/.test(p.k) || (o.hr && p.k === 'say')) return end(calHrSay(o, p.k)); if (o.hr && p.k === 'when') { var n9 = calNow(o); return end('📞 **날짜를 정해서 말씀하지 마세요.** 확정된 출하일이 없습니다.\n\n"' + n9.s + '"' + (n9.warn.length ? '\n\n⚠️ ' + n9.warn.join('\n⚠️ ') : '')); }
        if (!/^(reply|prod)$/.test(p.k)) return end(calSay(o, p.k, p.d));
        var c = calLine(o), my = o.G.my || '', nmQ = bookOf().filter(function (x) { return x.name !== x.dept && x.name.length > 1 && x.name !== my && q0.indexOf(x.name) >= 0; }).map(function (x) { return x.name; })[0], W = nmQ || (p.k === 'prod' ? (o.P.filter(function (x) { return x.w; })[0] || {}).w : String(o.sale || '').split(/\s*,\s*/)[0]) || '', to = W ? mailOf(o.G, W) : '', pr = o.S.map(function (x) { return x.nm + ' ' + md(x.due); }).join(', '), pl = o.P.map(function (x) { return '- ' + x.no + ': ' + (x.D.length ? x.D.map(pawaRg).join(', ') + ' 생산 예정' : x.say ? x.say + ' 생산 예상' : '생산 날짜 확인 필요') + (x.t ? ' (' + md(x.t) + ' 일정 메일 기준)' : ''); }).join('\n'), hi = '안녕하십니까 ' + my + ' 입니다.' + (W ? ' ' + hon(W) + ' !' : '') + '\n';
        var want = c.bad.length ? c.bad.map(function (x) { return md(x.due); }).filter(function (v, i, a) { return a.indexOf(v) === i; }).join(', ') : '', sj, bd; if (p.k === 'prod') { sj = '[확인 요청] ' + o.nm + ' 생산 일정을 당길 수 있는지'; bd = hi + o.nm + ' 생산 일정 확인 부탁드립니다.\n\n' + pl + '\n' + (pr ? '- 고객께 말씀드린 출하일: ' + pr + '\n' : '') + '\n' + (want ? '지금 일정으로는 ' + want + ' 출하에 맞지 않습니다.\n' : '') + '1. 생산을 ' + (want ? want + ' 출하에 맞게 ' : '') + '당길 수 있는지\n2. 전량이 어려우면 먼저 낼 수 있는 수량과 날짜\n3. 둘 다 어려우면 가장 빠른 출하 가능일\n\n위 세 가지를 회신해 주시기 바랍니다. 영업에 답해야 해서 가능하시면 빨리 부탁드립니다.\n수고하십시요.'; }
        else { sj = '[회신] ' + o.nm + ' 출하 일정'; bd = hi + '문의하신 ' + o.nm + ' 출하 건 답드립니다.\n\n' + (pr ? '- 고객께 말씀드린 출하일: ' + pr + '\n' : '') + pl + '\n\n' + (want ? '지금 생산 일정으로는 ' + want + ' 출하가 어렵습니다. ' : c.end ? '출하는 빨라도 생산이 끝난 뒤입니다. ' : '') + '정확한 출하일은 생산에 확인해서 다시 알려 드리겠습니다.\n그 전에는 고객께 새 날짜를 말씀하지 않으시도록 부탁드립니다.\n수고하십시요.'; }
        if (o.hr) { var h9 = calNow(o); if (p.k === 'prod') { sj = '[확인 요청] ' + o.nm + ' 출하 수량과 날짜'; bd = hi + o.nm + ' 건 확인 부탁드립니다.\n\n' + calFacts(o).replace(/ — .*? 말씀(으로 봄)?, | — 전해 들으신 말, /g, ' (').replace(/ 에 들음/g, ' 에 들음)').replace(/새로 들은 것: /g, '저희가 들은 것: ') + '\n\n아래를 회신해 주시기 바랍니다.\n' + h9.ask.map(function (x, i) { return (i + 1) + '. ' + x; }).join('\n') + '\n\n영업에 답해야 해서 가능하시면 빨리 부탁드립니다.\n수고하십시요.'; } else { sj = '[회신] ' + o.nm + ' 출하 일정 (' + md(Date.now()) + ' 확인 내용)'; bd = hi + o.nm + ' 출하 건, 생산에 확인한 내용을 공유드립니다.\n\n' + (o.S.length ? '- 고객께 말씀드린 출하일: ' + pr + '\n' : '') + pl + '\n' + o.hr.map(function (h) { return '- ' + (h.w && !h.as ? hon(h.w) + ' 확인(' + md(h.t) + '): ' : '생산 쪽 답(' + md(h.t) + '): ') + calHs(h, 1); }).join('\n') + '\n\n아직 정해지지 않은 것\n' + h9.ask.map(function (x) { return '- ' + x; }).join('\n') + '\n\n위 내용은 확정이 아니며, 정해지는 대로 다시 알려 드리겠습니다.\n그 전에는 고객께 새 날짜나 수량을 말씀하지 않으시도록 부탁드립니다.\n수고하십시요.'; } }
        var t = '✉️ **' + (p.k === 'prod' ? '생산에 여쭐' : '영업에 답할') + ' 메일 초안**(아직 보내지 않았습니다)\n\n받는 사람: ' + (to || '[받는 분] — "○○ 님한테 써줘" 라고 하시면 넣습니다') + '\n제목: ' + sj + '\n\n' + bd + '\n\n⚠️ 사내용입니다.' + (p.k === 'reply' && !nmQ && W ? ' 전화하신 분을 몰라 이 출하를 맡은 ' + hon(W) + '으로 넣었습니다. 다르면 "○○ 님한테 답장 써줘" 라고 하세요.' : '') + (p.k === 'reply' ? ' 이어서 "생산에 당길 수 있는지 물어보는 메일 써줘".' : ''), d9 = !to || window._tgqaRemote || !window._qaMakeWriteDraft ? null : window._qaMakeWriteDraft('gw_mail_send', { to: to, subject: sj, body: bd }, { steps: [{ rows: [{ email: to }] }], question: '메일 초안' });
        if (d9 && d9.ok && window._ganttQaShowConfirmButtons) { window._ganttQaShowConfirmButtons(t + '\n\n아래 [✅ 발송]을 누르셔야 나갑니다. 보내면 되돌릴 수 없습니다.', [{ label: '✅ 발송', value: '발송', style: 'confirm' }, { label: '취소', value: '쓰기취소', style: 'cancel' }]); SAID = window._ganttQaHistory[window._ganttQaHistory.length - 1]; OURS.push(SAID); if (window._renderGanttQaMessages) window._renderGanttQaMessages(); o.at = Date.now(); o.msg = SAID; CAL9 = o; return true; } return end(t);
    }
    /* 🏖 "나 내일 연차야"(2026-12-31) — 하루 쉬는데 남은 일을 다 쏟아 내 열두 통을 준비했고, 부재 문구는 방금 들은 날짜를 되물었다.
       쉬는 날에 걸린 것만 고르고, 그날 자리에 있는 분께만 제안한다. 까닭(연차·개인 사정)은 어떤 글에도 넣지 않고, 신청은 대신 하지 않는다 */
    var LVE9 = null;
    function lvSpan(q, now) {
        var t = new Date(now); t.setHours(0, 0, 0, 0); t = +t; var y = new Date(t).getFullYear(), day = function (a, b) { var x = +new Date(y, a - 1, +b); return x < t - 60 * DAY ? +new Date(y + 1, a - 1, +b) : x; }, m = /(\d{1,2})\s*[\/월]\s*(\d{1,2})\s*일?\s*(?:부터|~|-|에서)\s*(?:(\d{1,2})\s*[\/월]\s*)?(\d{1,2})/.exec(q), a = 0, b = 0;
        if (m) { a = day(m[1], m[2]); b = day(m[3] || m[1], m[4]); } else { var P = q.split(/부터/), d = memoDate(P[0], now); if (!d || d.wk) return null; a = d.t; if (P[1]) { var e = memoDate(P[1], now); b = e && !e.wk ? e.t : 0; var n = /(\d+|이틀|사흘|나흘)\s*(일|동안|간)?/.exec(P[1]), k = n && ({ '이틀': 2, '사흘': 3, '나흘': 4 }[n[1]] || +n[1]); if (!b && k) { b = a; for (var i = 1; i < k; i++) b = nextWork(b); } if (!b) return null; } else b = a; }
        if (a < t || b < a || b - a > 20 * DAY) return null; var hf = /오전/.test(q) && /반차/.test(q) ? '오전' : /오후/.test(q) && /반차/.test(q) ? '오후' : ''; return { a: a, b: b, z: nextWork(b), hf: hf };
    }
    /** 순수 함수 — live 는 바로 앞이 이 답인지 */
    function lvAsk(q, now, live) {
        q = String(q || '').trim(); if (!q || q.length > 70 || /#G\d/.test(q)) return null;
        var kd = /(부재|자동\s*(응답|회신)|상태\s*(메시지|글))/.test(q) && /문구|글|메시지|안내|메일|응답|회신/.test(q) && /써|만들|작성|줘/.test(q) ? 'away' : /(메일|글)/.test(q) && /써|만들|작성|초안/.test(q) ? 'mail' : /누구|누가|누굴/.test(q) && /맡|부탁|넘|인계/.test(q) ? 'who' : /(넘겨|넘길|넘기|맡길|맡겨|챙겨|챙길|걸린|해\s*놓|하고\s*가)/.test(q) && /뭐|있어|정리|알려|보여|거|것/.test(q) ? 'list' : '';
        if (/(연차|휴가|반차|쉬(어|는|기로|려고|게)|쉰다|쉽니다|자리\S{0,2}\s*(비|없)|못\s*(나가|나와|나갈|나올)|출근\s*못)/.test(q) && !/남은|잔여|며칠|신청|결재|규정|누구|[가-힣]{2,4}\s*(님|책임|매니저|팀장)(은|는|이|가|도)?\s/.test(q.replace(/누구한테|누구에게/, '')) && !(/[?？]\s*$/.test(q) && !kd)) { var s = lvSpan(q, now); if (s && (s.b - s.a <= 6 * DAY) && !(kd === 'mail' && s.b > s.a)) return { k: kd === 'list' || kd === 'who' || kd === 'mail' || kd === 'away' ? kd : 'start', s: s }; }
        if (!live) return null; if (kd) return { k: kd }; var m = /^(\d{1,2})\s*번(?:은|는)\s*/.exec(q); if (m && mtgName(q)) return { k: 'set', n: +m[1], w: mtgName(q) }; m = /^(\d{1,2})\s*번(?:은|는)?\s*(빼|지워)\s*(줘|주세요)/.exec(q); return m ? { k: 'del', n: +m[1] } : null;
    }
    function lvQ(q) { var z = (window._ganttQaHistory || []).slice(-1)[0]; return lvAsk(q, Date.now(), !!(LVE9 && z === LVE9.msg && Date.now() - LVE9.at < 36e5)); }
    /** 순수 함수 — 쉬는 동안(s.a~s.b)과 돌아오는 날 아침까지에 걸린 것만. H 맡길 것, T 가시기 전에 직접, B 돌아오시는 날, n 나머지 수 */
    function lvPick(I, s, now, G, R) {
        var t = new Date(now); t.setHours(0, 0, 0, 0); t = +t; var O = { H: [], T: [], B: [], n: 0 }, inn = function (d) { return d >= s.a && d <= s.b; }, tx = function (x) { return String(x.short || '').replace(/ \(기한[^)]*\)/, '').replace(/까지\s*\d+일\s*남\S*/, ''); };
        I.forEach(function (x) {
            if (x.kind === 'mate') return; var d = x.kind === 'cover' ? 0 : dutyDue(x, now), at = x.at || asm9({ x: x }, t) || 0, c = CARD9.get(x), hs = c && !/^(sys|boss)$/.test(x.kind) ? handSay(c) : null;
            if (x.kind === 'plan') { var no = String(x.sj || x.short).match(/(?<!\d)5\d{5}(?!\d)/g) || [], hit = 0; no.forEach(function (n) { var D = R && R[n] ? pawaDays(R[n], now) : []; D.concat(D.length ? [] : [{ a: d, b: d }]).forEach(function (r) { if (r.a <= s.b && r.b >= s.a) { hit = 1; O.H.push({ x: x, f: x.f, pl: 1, s: n + ' 생산(' + pawaRg(r) + ')', say: '생산 중에 문의가 오면 확인해 주시기 바랍니다.' }); } else if (r.a === s.z) { hit = 1; O.B.push(n + ' 생산(' + pawaRg(r) + ')'); } }); }); if (!hit) O.n++; return; }
            if (x.kind === 'cover') { var m = /첨부에 적힌 일 \d+가지: ([^\n]*?)(?=\. \(앱 안내|$)/.exec(x.line || ''), L = m ? m[1].split(' · ').filter(function (z) { return /^\d+\/\d+/.test(z) && (z.match(/^\d+\/\d+(?:\s*(?:또는|~|,)\s*\d+\/\d+)*/)[0].match(/\d+\/\d+/g) || []).some(function (w) { var p = w.split('/'), v = +new Date(new Date(s.a).getFullYear(), p[0] - 1, +p[1]); return inn(v); }); }) : []; if (L.length) L.forEach(function (z) { O.H.push({ x: x, s: cut(z.split(' — ')[0], 60) + ' (' + String(x.who || (/([가-힣]{2,4}) 님/.exec(x.short) || [])[1] || '동료') + ' 님이 저에게 맡긴 일)', say: '그날 되었는지 확인해 주시기 바랍니다.' }); }); else O.n++; return; }
            if (x.kind === 'ship') { if (inn(d)) O.H.push({ x: x, f: x.f, pl: 1, s: tx(x), say: '예정대로 나갔는지 확인해 주시기 바랍니다.' }); else O.n++; return; }
            if (/^(apv|nudge)$/.test(x.kind)) { if (at && at >= t && at < s.a && hs) O.T.push({ x: x, s: tx(x).replace(/ \(지금.*$/, ''), d: at, pre: 1 }); else if (at && at >= s.a && at <= s.z && hs) O.H.push({ x: x, c: c, f: x.f, s: tx(x).replace(/^\d+\/\d+ 생산 전 확인: /, '').replace(/ 결재 중 \(지금.*$/, '').replace(/ \([^()]* 님께\)$/, ''), st: c.eco9 && c.ecoO ? '아직 결재 중, ' + ecoNow(c.ecoO).join(', ') + ' 님 차례' : hs[0], say: hs[1], tel: at <= s.a, own: x.kind === 'apv' && c.eco9 ? String(c.who).split(/\s*,\s*/) : [] }); else O.n++; return; }
            if (d && d >= t && d <= s.z) O.T.push({ x: x, s: tx(x), d: d }); else if (at && at >= t && at <= s.z && x.kind === 'reply') O.T.push({ x: x, s: tx(x), d: at }); else if (d && d < t && t - d < 14 * DAY) O.T.push({ x: x, s: tx(x), d: d }); else if (x.kind === 'turn') O.T.push({ x: x, s: tx(x), d: 0 }); else O.n++;
        }); return O;
    }
    /** 순수 함수 — 맡길 분: 그 일을 아는 분 → 그 프로젝트의 기구·회로 담당. 그날 자리에 없는 분은 빼고 까닭을 남긴다 */
    function lvWho(h, meta, know, off) {
        var ps = function (k) { return String((meta || {})[k] || '').split(/\s*[,.]\s*/).filter(Boolean); }, C = (h.own || []).concat(h.pl ? [] : know, ps('기구담당자'), ps('HW담당자'), h.pl ? know : []).filter(function (n, i, a) { return n && a.indexOf(n) === i; }), no = [], ok = '';
        for (var i = 0; i < C.length && !ok; i++) { if (off[C[i]]) no.push(C[i] + ' 님 ' + off[C[i]]); else ok = C[i]; } return { w: ok, no: no, y: !ok ? '' : (h.own || []).indexOf(ok) >= 0 ? '올린 분' : know.indexOf(ok) >= 0 ? '이 일을 메일로 함께 봄' : ps('기구담당자').indexOf(ok) >= 0 ? '기구 담당' : '회로 담당' };
    }
    function lvDay(s) { return s.b > s.a ? wd9(s.a) + '~' + wd9(s.b) : wd9(s.a) + (s.hf ? ' ' + s.hf : ' 하루'); }
    function lvSay(o, k) {
        var s = o.s, hd = k === 'start' ? '🏖 **' + lvDay(s) + ' 자리를 비우시는 것으로 보고 골랐습니다**(' + (s.hf === '오전' ? '그날 오후' : wd9(s.z)) + '부터 다시 근무)\n신청은 앱이 대신 하지 않으니 인사관리에서 직접 해 주세요.' : k === 'who' ? '🙋 **이렇게 맡기시면 됩니다**(제안입니다)' : '🏖 **' + lvDay(s) + ' 비우시는 동안 걸린 일**';
        var t = hd + (o.H.length ? '\n\n**그날 봐 주실 분이 필요한 것** ' + o.H.length + '건\n' + o.H.map(function (h, i) { return (i + 1) + '. ' + h.s + (h.st && k !== 'who' ? '\n   - 지금: ' + h.st : '') + (h.w ? '\n   - 맡길 분: **' + hon(h.w) + '**' + (h.y ? ' (' + h.y + ')' : '') : '\n   - ⚠️ 맡길 분을 못 찾았습니다. "' + (i + 1) + '번은 ○○ 님" 처럼 말씀해 주세요') + (h.no && h.no.length ? '\n   - 뺀 분: ' + h.no.join(', ') : '') + (h.tel ? '\n   - 그날 바로 필요하니 **오늘 전화로 먼저 확인**하세요' : ''); }).join('\n') : '\n\n그날 꼭 넘기셔야 할 일은 메일과 결재에서 못 찾았습니다.');
        if (k !== 'who') { t += (o.T.length ? '\n\n**가시기 전에 직접 하실 것** ' + o.T.length + '건\n' + o.T.map(function (z) { return '- ' + z.s + (z.d ? ' · ' + (z.pre ? md(z.d) + ' 생산 전에' : z.d < o.t ? md(z.d) + ' 지남' : z.d === s.z ? '돌아오시는 날(' + md(z.d) + ')이 마감' : md(z.d) + ' 까지') : ''); }).join('\n') : '') + (o.ev && o.ev.length ? '\n\n**그날 그룹웨어 일정**\n' + o.ev.slice(0, 5).map(function (e) { return '- ' + e; }).join('\n') : '') + (o.B.length ? '\n\n돌아오시는 날 바로: ' + o.B.join(', ') : '') + (o.n ? '\n\n그 밖의 ' + o.n + '건은 날짜가 그날에 걸리지 않아 뺐습니다. 돌아오셔서 하셔도 됩니다.' : ''); }
        return t + '\n\n' + (k === 'who' ? '아직 부탁드린 것이 아닙니다. 바꾸시려면 "1번은 ○○ 님", 빼시려면 "1번 빼줘". ' : '') + '이어서 ' + (k === 'who' ? '' : '"누구한테 맡기면 돼", ') + '"인계 메일 써줘", "부재 안내 문구 만들어줘".';
    }
    function lvAway(o, my) {
        var s = o.s, W = [], one = s.b === s.a, en = function (d) { return new Date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', weekday: 'short' }); }; o.H.forEach(function (h) { if (h.w && !W.some(function (x) { return x.n === h.w; })) W.push({ n: h.w, s: h.s }); });
        var p = (one ? wd9(s.a) + (s.hf ? ' ' + s.hf + '에' : '') : wd9(s.a) + '부터 ' + wd9(s.b) + '까지') + ' 자리를 비웁니다. ' + (s.hf === '오전' ? '그날 오후' : wd9(s.z)) + '부터 확인하고 답드리겠습니다.';
        return '🏖 **부재 안내 문구**(까닭은 적지 않았습니다)\n\n**사내용**\n안녕하십니까 ' + my + ' 입니다.\n' + p + (W.length ? '\n그동안 급한 일은 아래 분께 문의해 주시기 바랍니다.\n' + W.map(function (x) { return '- ' + hon(x.n) + ': ' + cut(x.s.replace(/^[가-힣]{2,4} 님(?: 외 \d+명)? 답 확인: /, '').replace(/ \([^()]*저에게 맡긴 일\)/, ''), 60); }).join('\n') : '') + '\n\n**바깥 분께도 나가는 자동 회신용**\n안녕하십니까. ' + my + '입니다.\n' + p + '\n\nThank you for your email. I am out of the office ' + (one ? 'on ' + en(s.a) + (s.hf ? (s.hf === '오전' ? ' (morning)' : ' (afternoon)') : '') : 'from ' + en(s.a) + ' to ' + en(s.b)) + ' and will reply from ' + (s.hf === '오전' ? 'that afternoon' : en(s.z)) + '.\n\n' + (W.length ? '⚠️ 사내용의 이름은 앱이 고른 분입니다. 먼저 부탁드리고 넣으세요. 바깥용에는 이름과 제품을 넣지 않았습니다.\n' : '') + '그룹웨어 부재 설정은 앱이 바꾸지 않으니 직접 붙여 넣으세요.';
    }
    async function lv(q0, p) {
        push('user', q0); var o = LVE9, now = Date.now(), end = function (t) { say(t); o.at = Date.now(); o.msg = SAID; LVE9 = o; return true; };
        if (p.s) {
            var b = push('ai', '🏖 그날 걸린 일을 모으는 중…', { pending: true }), r, pk, aw, tb, ev; try { ev = dutyEv({ k: 'week', a: p.s.a, z: p.s.b + DAY }).catch(function () { return { L: [] }; }); r = await todo({ max: 80, ms: 60000 }); if (r.ok) { pk = await TODO9.p; aw = window._qaAwayBook9 ? await window._qaAwayBook9(true) : []; tb = window._qaPlanTbl9 ? await window._qaPlanTbl9() : null; ev = await ev; } } catch (e) { r = { ok: false, why: String(e && e.message || e).slice(0, 80) }; }
            var i = window._ganttQaHistory.indexOf(b); if (i >= 0) window._ganttQaHistory.splice(i, 1); if (!r.ok) { say('⚠️ 모으지 못했습니다 — ' + r.why); return true; }
            var G = pk.G, off = {}, FM = {}; (aw || []).forEach(function (x) { if (x.a <= p.s.b && x.b >= p.s.a) off[bookName(x.e) || x.n] = pawaRg(x) + ' ' + x.w; }); (G.S || []).forEach(function (s) { FM[String(s.file).replace(/\.json$/, '')] = s.meta || {}; });
            o = lvPick(r.items, p.s, now, G, (tb || {}).R); o.s = p.s; o.t = t00(); o.G = G; o.why = r.why || ''; o.ev = ((ev || {}).L || []).filter(function (e) { return !/휴가|연차|반차/.test(e); }); o.H.forEach(function (h) { var w = lvWho(h, FM[String(h.f || '').replace(/\.json$/, '')], h.c ? knows(G, h.c) : [], off); if (w.w === G.my) w.w = ''; h.w = w.w; h.y = w.y; h.no = w.no; });
        }
        if (p.k === 'set' || p.k === 'del') { var h = o.H[p.n - 1]; if (!h) return end('그 번호는 없습니다. 1번부터 ' + o.H.length + '번까지입니다.'); if (p.k === 'del') { o.H.splice(p.n - 1, 1); return end('🧹 뺐습니다: ' + h.s + '\n\n' + lvSay(o, 'who')); } h.w = p.w; h.y = '말씀하신 대로'; h.no = []; return end(lvSay(o, 'who')); }
        if (p.k === 'away') return end(lvAway(o, o.G.my || '')); if (p.k !== 'mail') return end(lvSay(o, p.k) + (o.why ? '\n⚠️ ' + o.why : ''));
        var W = [], my = o.G.my || ''; o.H.forEach(function (x) { if (!x.w) return; var g = W.filter(function (y) { return y.n === x.w; })[0]; if (!g) W.push(g = { n: x.w, L: [] }); g.L.push(x); }); if (!W.length) return end('🏖 그날 넘기실 일이 없어 인계 메일은 쓰지 않았습니다. "부재 안내 문구 만들어줘" 는 하실 수 있습니다.');
        var to = W.map(function (g) { return mailOf(o.G, g.n); }).filter(Boolean).join(', '), sj = '[업무 부탁] ' + lvDay(o.s).replace(/ 하루$/, '') + ' 부재 중 확인 부탁드립니다', bd = '안녕하십니까 ' + my + ' 입니다.\n' + lvDay(o.s) + ' 자리를 비웁니다. 그동안 걸린 일을 아래와 같이 부탁드립니다.\n' + W.map(function (g) { return '\n[' + hon(g.n) + ']\n' + g.L.map(function (x) { return '- ' + x.s + (x.st ? '\n  지금: ' + x.st : '') + '\n  부탁드릴 것: ' + x.say; }).join('\n'); }).join('\n') + '\n\n' + (o.s.hf === '오전' ? '그날 오후' : wd9(o.s.z)) + '부터는 제가 이어서 확인하겠습니다. 맡아 주시기 어려우면 오늘 중으로 알려 주시기 바랍니다.\n수고하십시요.', t = '✉️ **인계 메일 초안**(아직 보내지 않았습니다)\n\n받는 사람: ' + (to || '[받는 분]') + '\n제목: ' + sj + '\n\n' + bd + '\n\n자리를 비우시는 까닭은 적지 않았습니다.' + (o.H.some(function (x) { return x.tel; }) ? ' 그날 바로 필요한 일이 있으니 전화로도 말씀해 두세요.' : '') + (o.T.length ? ' 직접 하실 ' + o.T.length + '건은 메일에 넣지 않았습니다.' : '');
        var d9 = !to || window._tgqaRemote || !window._qaMakeWriteDraft ? null : window._qaMakeWriteDraft('gw_mail_send', { to: to, subject: sj, body: bd }, { steps: [{ rows: to.split(', ').map(function (e) { return { email: e }; }) }], question: '메일 초안' });
        if (d9 && d9.ok && window._ganttQaShowConfirmButtons) { window._ganttQaShowConfirmButtons(t + '\n\n아래 [✅ 발송]을 누르셔야 나갑니다. 보내면 되돌릴 수 없습니다.', [{ label: '✅ 발송', value: '발송', style: 'confirm' }, { label: '취소', value: '쓰기취소', style: 'cancel' }]); SAID = window._ganttQaHistory[window._ganttQaHistory.length - 1]; OURS.push(SAID); if (window._renderGanttQaMessages) window._renderGanttQaMessages(); o.at = Date.now(); o.msg = SAID; LVE9 = o; return true; } return end(t);
    }
    /* 🌅 출근 첫날 아침을 말로(2026-12-31) — "오늘 안에 끝내야 하는 거"·"1번부터 하자"·"다음"·쉬는 동안 온 메일 뒤의 "그중 내가 답해야 할 것만".
       일반 AI 로 새서 간트를 만들 때 생긴 틀 줄과 석 달 지난 시험을 오늘 할 일로 권했다 */
    var FST9 = null;
    /** 순수 함수 — W 는 지금 목록의 카드, n0 은 방금 한 번호(없으면 0), ngt 는 바로 앞이 쉬는 동안 온 메일인지 */
    function fstAsk(q, W, n0, ngt) {
        q = String(q || '').trim(); if (!q || q.length > 40) return null; var m;
        if (/오늘\s*(안에|안으로|중에|중으로|내로|까지)/.test(q) && /끝내|끝낼|해야|마무리|처리|마감/.test(q) && q.replace(/오늘\s*(안에|안으로|중에|중으로|내로|까지)는?/, '오늘').replace(/마감/g, '일').replace(/[?.!,~]/g, ' ').trim().split(/\s+/).every(function (w) { return DUTY9.test(w) || /^(꼭|무조건|끝내|해야할|끝내야할|하는게|거지|돼|인|만|있을까|일인)$/.test(w); }) && !/처리해\s*줘/.test(q)) return { k: 'tdy' };
        if (ngt && /^(그\s*중|이\s*중|거기|여기)\S{0,3}\s/.test(q) && /답|회신/.test(q) && !/써|초안|보내/.test(q)) return { k: 'ngt' };
        if (!W) return null; if ((m = /^(?:그럼\s*|자\s*|좋아\s*|이제\s*)?(\d{1,2})\s*번\s*(부터|먼저)?\s*(하자|할게|할까|하지|하죠|해\s*보자|시작\S*(\s*하자)?|가자|처리하자|하면\s*돼)?[.!?]*$/.exec(q)) && (m[2] || m[3])) return { k: 'go', n: +m[1] };
        return n0 && /^(?:그럼\s*|자\s*|좋아\s*|이제\s*|오케이\s*|됐어\s*)?(다음|넘어가)(\s*(거|것|건|번|번호))?(으로|로|은|는)?\s*(하자|가자|뭐야|넘어가\S*|할게)?[.!?]*$/.test(q) ? { k: 'go', n: n0 + 1 } : null;
    }
    function fstQ(q) { var o = listOf(), z = (window._ganttQaHistory || []).slice(-1)[0]; return fstAsk(q, o && o.W && o.W.length ? o.W : null, FST9 && o && FST9.W === o.W ? FST9.n : 0, !!z && z.role !== 'user' && /^🔖 🌙/.test(String(z.text || ''))); }
    /** 순수 함수 — 오늘을 넘기면 안 되는 것만. nx 는 다음 근무일 */
    function fstDay(I, now, nx) {
        var t = new Date(now); t.setHours(0, 0, 0, 0); t = +t; var O = [], L = []; I.forEach(function (x) {
            if (/^(mate|plan)$/.test(x.kind)) return; var d = x.kind === 'cover' ? 0 : dutyDue(x, now), a = [asm9({ x: x }, t), x.at].filter(function (v) { return v && v >= t; }).sort(function (p, r) { return p - r; })[0] || 0, by = x.bye && x.bye.a >= t ? x.bye.a : 0, w = '';
            if (x.kind === 'ship') { if (x.warn || d !== t) return; w = '오늘 출하 약속'; } else if (d && d === t) w = '오늘 마감'; else if (by && (by === t || by <= nx)) w = by === t ? '오늘부터 자리를 비우심' : md(by) + ' 부터 자리를 비우심'; else if (a && a <= nx) w = a === t ? '오늘 조립·생산' : md(a) + ' 조립·생산 전, 근무일은 오늘뿐'; else if (d && d < t && t - d < 30 * DAY) w = md(d) + ' 마감 지남'; else { if (d > t || a) L.push({ x: x, d: d > t ? d : a }); return; }
            O.push({ x: x, w: w, r: /오늘 마감|출하/.test(w) ? 0 : /비우심/.test(w) ? 1 : /조립/.test(w) ? 2 : 3 });
        }); return { O: O.sort(function (p, r) { return p.r - r.r; }), L: L.sort(function (p, r) { return p.d - r.d; }) };
    }
    function fstSay(R, now) {
        var W = [], tx = function (x) { return String(x.short || '').replace(/ \(기한[^)]*\)/, '').replace(/까지\s*\d+일\s*남\S*/, ''); }, li = function (x, w) { var c = CARD9.get(x); W.push(c && emails(c.to).length ? c : { txt: tx(x), key: tickKey9(x), kind: x.kind, due: x.due, sj: x.sj }); return W.length + '. ' + tx(x) + ' · **' + w + '**'; };
        var t = R.O.length ? '⏰ **오늘을 넘기면 안 되는 것 ' + R.O.length + '건**\n' + R.O.slice(0, 8).map(function (o) { return li(o.x, o.w); }).join('\n') : '⏰ **오늘이 마감인 것은 메일과 결재에서 못 찾았습니다.**';
        if (R.L.length) t += '\n\n**그다음으로 가까운 것**\n' + R.L.slice(0, 3).map(function (o) { return li(o.x, md(o.d) + (dutyDue(o.x, now) === o.d ? ' 까지' : ' 조립·생산 전')); }).join('\n');
        return { t: t + '\n\n간트의 계획 날짜와 말로만 정한 것은 넣지 않았습니다.' + (W.length ? '\n"1번부터 하자" 라고 하시면 하나씩 이어 갑니다.' : ''), W: W };
    }
    async function fst(q0, p) {
        if (p.k === 'go') {
            var o = listOf(), c = o.W[p.n - 1]; FST9 = { W: o.W, n: p.n }; if (c && emails(c.to).length) return await pokeCards(q0, o.G, [c], p.n + '번으로 고르신 메일'); push('user', q0); var ln = (new RegExp('^' + p.n + '\\. (.*)$', 'm').exec(String((o.m0 || o.msg || {}).text || '')) || [])[1] || (c && c.txt) || '';
            say(c ? '**' + p.n + '번: ' + String(ln).replace(/\*\*/g, '') + '**\n\n메일로 할 일이 아니라 직접 하셔야 합니다. 끝내시면 "' + p.n + '번 했어", 넘어가시려면 "다음" 이라고 하세요.' : '번호가 붙은 것은 ' + o.W.length + '번까지입니다. 그 밖의 것은 "오늘 뭐부터" 라고 하시면 다시 모읍니다.'); if (!c) FST9 = null; o.at = Date.now(); o.msg = SAID; if (o !== LASTDU9) { LIST9 = o; } return true;
        }
        var z = (window._ganttQaHistory || []).slice(-1)[0], m = p.k === 'ngt' && /\n(\d+)\/(\d+) (\d\d):(\d\d) ~/.exec(String(z && z.text || '')), now = Date.now(); push('user', q0); var b = push('ai', '📌 메일과 결재에서 고르는 중…', { pending: true }), r, s = null;
        try { r = await todo({ max: 80, ms: 60000 }); if (r.ok) { if (p.k === 'tdy') s = fstSay(fstDay(r.items.concat(await missShips()), now, nextWork(t00())), now); else { var y = new Date(now), fr = m ? +new Date(y.getFullYear(), m[1] - 1, +m[2], +m[3], +m[4]) : 0; if (fr > now) fr = +new Date(y.getFullYear() - 1, m[1] - 1, +m[2], +m[3], +m[4]); var N = r.items.filter(function (x) { return fr && x.t >= fr; }), sN = N.length ? oweSay(N, now) : { W: [] }; s = sN.W.length ? sN : oweSay(r.items, now); if (sN.W.length) s.t = s.t.replace('아직 답하지 않으신 것으로 보이는 메일', '쉬는 동안 온 것 가운데 답하실 것'); else s.t = '✉️ **쉬는 동안 온 것 가운데 답하실 것은 없습니다.**' + (s.W.length ? ' 쉬시기 전에 받아 남아 있는 것입니다.\n\n' + s.t.replace(/^✉️ /, '') : ''); } } } catch (e) { r = { ok: false, why: String(e && e.message || e).slice(0, 80) }; }
        var i = window._ganttQaHistory.indexOf(b); if (i >= 0) window._ganttQaHistory.splice(i, 1); say(r.ok ? s.t + (r.why ? '\n⚠️ ' + r.why : '') : '⚠️ 모으지 못했습니다 — ' + r.why);
        try { if (r.ok) { var G9 = await TODO9.p; LIST9 = { sy: r.items.filter(function (x) { return x.kind === 'ship' ? x.warn : !/^(plan|turn|dec|mate)$/.test(x.kind) && tickKey9(x); }), at: Date.now(), msg: SAID, G: G9.G, W: s.W, C: G9.C, wo: null }; LASTDU9 = LIST9; LASTDU9.m0 = SAID; } } catch (e) { LIST9 = null; } return true;
    }
    /* 🤝 "방금 ○○ 회의 끝났어" (2026-12-31) — 말로 부른 것을 정한 것·우리가 할 것·확인할 것으로 나눈다. AI 는 고객이 "당겨 달래" 한 납기를 "앞당김" 으로 정한 것처럼 적었다.
       말한 글자만 쓰고(AI 0회), 달라고 한 것은 요청으로만 둔다. "다음 주"·"1월 말" 은 며칠인지 함께 적고, 앞에 말한 출하일·생산 예정·결재 중인 설계변경과 어긋나면 짚는다. 간트·노트에는 적지 않는다 */
    var MTG9 = null, MROLE9 = [[/터치|TSP/i, 'TSP담당자', '터치', /터치|touch|TSP/i], [/펌웨어|F\/?W|EDID|OSD/i, 'FW담당자', '펌웨어', /펌웨어|F\/?W|firmware|EDID/i], [/패널|LCM|빛샘|휘도/i, 'LCM담당자', '패널', /패널|LCM|panel/i], [/보드|회로|컨버터|전원|케이블|커넥터/, 'HW담당자', '회로', /보드|BD|회로|converter|컨버터/i], [/라벨|도면|기구|커버|유리|글라스|조립|포장|지그|나사|금형|사출|도장|브라켓/, '기구담당자', '기구', /라벨|label|도면|drawing|기구|포장|pack/i]], MSHIP9 = /납기|출하|선적|납품|ETD/i;
    /** 순수 함수 — st: '' 처음, 'open' 회의가 끝났다고만 함, 'live' 정리한 뒤 */
    function mtgAsk(q, st) {
        q = String(q || '').trim(); if (!q || q.length > 600 || /#G\d/.test(q)) return ''; if (/(회의|미팅|콜|화상)\S{0,2}\s*(방금\s*|막\s*|지금\s*|이제\s*)?(끝났|끝남|끝냈|마쳤|하고\s*(왔|나왔)|다녀왔|갔다\s*왔)/.test(q) && !/[?？]|언제|몇\s*시|정한\s*(거|것)|끝났(나|니|는지)|안\s*끝/.test(q) && !/^\S*\s*회의에서\s/.test(q)) return 'start'; if (!st) return '';
        if (st === 'live') { if (/메일/.test(q) && /(써|작성|만들|초안)/.test(q) && q.length < 60) return 'mail'; if (/(담당|누가|누구)/.test(q) && /(나눠|나눠줘|정해|배정|누가|누구|맡)/.test(q) && q.length < 40) return 'who'; if (/(다시|정리)\S*\s*(보여|해|읽어)?\s*(줘|봐)/.test(q) && q.length < 30) return 'again'; if (/^(.{1,20}?)(은|는)\s*([가-힣]{2,4})\s*(책임매니저|책임|매니저|팀장|님)*\s*(님)?\s*(이|가|으로|로|한테|께)?\s*(맡|하|해|로|정해|부탁)?\S{0,6}$/.test(q) && q.length < 40 && mtgName(q)) return 'set'; if (/(지워|빼)\s*(줘|주세요)/.test(q) && q.length < 40) return 'del'; }
        return /[?？]\s*$|(줘|주세요|줄래|뭐야|뭐지|어때|있어|알려|보여)\s*[.!]*$/.test(q) || q.length < 6 ? '' : 'add';
    }
    function mtgName(q) { return bookOf().filter(function (b) { return b.name !== b.dept && b.name.length > 1 && String(q).replace(/^(.{1,20}?)(은|는)\s*/, '').indexOf(b.name) === 0; }).map(function (b) { return b.name; })[0] || ''; }
    /** 순수 함수 — 날짜 말. { t 마지막 날, a 첫날, s 보일 글, fz 어림 } */
    function mtgWhen(s, now) {
        var m = /(\d{1,2})\s*월\s*(초|중순|말)/.exec(s), b = new Date(now); if (m) { var y = b.getFullYear() + (+m[1] < b.getMonth() - 5 ? 1 : 0), e = m[2] === '말' ? new Date(y, +m[1], 0) : new Date(y, m[1] - 1, m[2] === '초' ? 10 : 20), l = +e; if (m[2] === '말') while (off9(l)) l -= DAY; return { t: +new Date(new Date(l).toDateString()), a: 0, s: m[2] === '말' ? '늦어도 ' + wd9(l) + (l !== +e ? ', 그달 마지막 근무일' : '') : m[1] + '/' + (m[2] === '초' ? '1~10' : '11~20') + ' 쯤', fz: 1 }; }
        var d = memoDate(s, now); if (!d) return null; if (d.wk) { var w = new Date(d.t); w = +new Date(w.getFullYear(), w.getMonth(), w.getDate() - ((w.getDay() + 6) % 7)); while (off9(w) && w < d.t) w += DAY; return { t: d.t, a: w, s: wd9(w) + '~' + wd9(d.t), fz: 1 }; } return { t: d.t, a: d.t, s: d.s, fz: 0, bad: d.bad || '' };
    }
    /** 말로 부르면 쉼표가 없고 군말이 섞인다(2026-12-31) — 정해진 승인이 뒤의 요청과 한 줄로 묶여 "달라고 한 것" 이 됐고 "음" 이 메일까지 들어갔다 */
    var MTOP9 = '라벨|도면|펌웨어|납기|출하|선적|샘플|포장|보드|패널|케이블|커넥터|단가|견적|가격|수량|색상|색|커버|유리|터치|나사|인증|시험|신뢰성|일정|생산|재고|전원|컨버터|설치|교육|문서|사양서|승인원', MPRO9 = '우리|내|제|저희|나|저|고객|그쪽|거기|그거|그것|그건|이거|이건|그게|이게|영업|담당자';
    function mtgFill(q) { var s = ' ' + String(q || '').replace(/[…~]+|\.{2,}/g, ' ') + ' '; for (var i = 0; i < 3; i++) s = s.replace(/([\s,.])(음+|어+|아+|으+음?|에+|뭐|뭐랄까|저기|있잖아|그러니까|그니까|이제|막|인제)(?=[\s,.])/g, '$1').replace(/([\s,.])그(?=[\s,.]+(?!전|날|뒤|후|때|다음|주|달|이후|쪽|중|안|사이|제품))/g, '$1'); return mtgSpc(s.replace(/\s*,(\s*,)+/g, ',').replace(/\s+/g, ' ').trim()); }
    /** 받아쓴 글 — 붙은 말은 띄우고, 떨어진 말끝은 붙이고, "일월 십삼일" 은 1월 13일로 */
    function mtgSpc(s) {
        var N = { '일': 1, '이': 2, '삼': 3, '사': 4, '오': 5, '육': 6, '유': 6, '칠': 7, '팔': 8, '구': 9 }, n9 = function (w) { var m = /^([이삼])?(십|시)?([일이삼사오육유칠팔구])?$/.exec(w); return !m || !w ? 0 : (m[2] ? (N[m[1]] || 1) * 10 : 0) + (N[m[3]] || 0) + (!m[2] && m[1] ? N[m[1]] : 0); };
        s = s.replace(/(^|\s)(십일|십이|[일이삼사오유육칠팔구시십])월(\s*)([이삼]?십?[일이삼사오육칠팔구]?)일(?![가-힣]*[을를])/g, function (z, p, a, g, b) { var x = a === '시' || a === '십' ? 10 : n9(a), y = n9(b); return x && y && y < 32 ? p + x + '월 ' + y + '일' : z; }).replace(/(^|\s)(십일|십이|[일이삼사오유육칠팔구시십])월\s*(초|말|중순)/g, function (z, p, a, w) { return p + (a === '시' || a === '십' ? 10 : n9(a)) + '월 ' + w; });
        return s.replace(/(다음|이번|다다음)(주|달)/g, '$1 $2').replace(/(주|달|일|말|요일)\s+까지/g, '$1까지').replace(/(승인|확정|완료|합의|통과|취소|결정)\s+(됐|되|했|났)/g, '$1$2').replace(/(달라고|다고|자고)(하|했)/g, '$1 $2').replace(/(보내|바꿔|당겨|줄여|늘려|고쳐|미뤄|알려|만들어|넣어|빼)(달라|달래|준다|주기로)/g, '$1 $2');
    }
    /** 무엇에 대한 말인지. 없으면 빈 글 */
    function mtgTopic(s) {
        s = String(s || '').replace(new RegExp('^(' + MPRO9 + ')(가|는|은|이|도|께서)?\\s+'), ''); var m = new RegExp('^((?:[^\\s]+\\s+){0,3}?[^\\s]*(?:' + MTOP9 + ')(?:\\s+[^\\s]*?(?:' + MTOP9 + '))*)(?=\\s|은|는|이|가|을|를|도|만|부터|까지|$)').exec(s); if (m && !/(고|는데|지만|달래|했어|됐어)\s/.test(m[1])) return m[1].replace(/^(그|이|저)\s+/, '');
        m = /^(\S+(?:\s\S+){0,2}?)(은|는|이|가|을|를)\s/.exec(s); return m && !/[해돼봐줘]$|(하|되|있|없|좋|얇|같|많|작|크|괜찮|빠르|늦)$/.test(m[1]) && !/\d\s*일$|주$|달$/.test(m[1]) && m[1].length > 1 ? m[1] : '';
    }
    function mtgNm(o) { var z = o.tp || mtgTopic(o.s) || cut(o.s, 14); return z + (MSHIP9.test(z) && o.d && !o.d.fz && !/\d\s*[\/월]/.test(z) ? ' ' + md(o.d.t) : ''); }
    /** 순수 함수 — 말을 가른다. k: D 정한 것, A 고객이 달라고 한 것, T 우리가 하기로 한 것, O 확인할 것. pv 는 앞서 부른 마지막 줄 */
    function mtgCut(q, now, pv) {
        var b = mtgFill(q).replace(/^.*?(회의|미팅|콜|화상)\S{0,2}\s*(방금\s*|막\s*|지금\s*|이제\s*)?(끝났|끝남|끝냈|마쳤|하고\s*(왔|나왔)|다녀왔|갔다\s*왔)(는데|고|어요|어|음|습니다|다)?[\s.,!]*/, ''), sb = '(?=(?:\\S+\\s+){0,2}?(?:\\S+(?:은|는|이|가|을|를)\\s|\\S*(?:' + MTOP9 + ')))';
        b = b.replace(/(^|[\s,.])(?:아\s*)?(그리고\s*또|그리고|그다음에?|그\s다음에|그담에|근데|그런데|그러고)(?=[\s,])/g, '\n').replace(/([했됐났왔갔냈랬졌었았겠렸]|달라|있|없)(고|는데|지만|으며)\s+(?!했|하[고는더]|말|얘기|이야기)/g, '$1$2\n').replace(/(달래|한대|된대|하재|했어|됐어|났어|왔어|랬어|있대|없대|이래|였어)(요)?\s+/g, '$1$2\n').replace(new RegExp('((?<![라다자냐])고|인데|은데|는데|지만|해서|달래서|라서)\\s+' + sb, 'g'), '$1\n');
        var R = [], last = pv || null; b.split(/\n+|[;,]\s*|[.!]\s+/).forEach(function (s) {
            s = s.trim().replace(/^(또|아|참|자)\s+/, '').replace(/[.!]+$/, ''); if (s.length < 4 || R.length > 14) return; var we = /^(우리가|내가|제가|저희가|우리는|저는|나는|우리|내)\s/.test(s) || /\s(우리가|내가|제가|저희가)\s/.test(s);
            var k = /아직|미정|안\s*(됐|돼|정|된|났)|못\s*(정|했|받)|모르/.test(s) ? 'O' : /달래|달라|달랬|줬으면|했으면|원한|원해|바란|요청(했|함|이|받)|하재|하자고|필요하대|급하대/.test(s) ? 'A' : we && /기로|할게|해야|줄게|보낼|주겠|[가-힣]다고\s*(했|말|함)/.test(s) || /(주기로|보내기로)/.test(s) ? 'T' : /보류|검토\S*\s*(본|보|하)|확인해\s*(본|봐|보)|나중에|생각해/.test(s) ? 'O' : /승인|확정|정했|정해졌|합의|오케이|\bOK\b|통과|동의|기로|그대로|유지|취소|끝났|완료|받았|괜찮(대|다고|답니다)|좋(대|다고)|문제\s*없(대|다고)/i.test(s) ? 'D' : 'O';
            var h9 = /^(.*?\d.*?)(?:은|는|을|를|에서)\s+(.*)$/.exec(s), d1 = h9 && mtgWhen(h9[1], now), d2 = d1 && mtgWhen(h9[2], now), tp = mtgTopic(s), o = { s: s, k: k, d: d2 || mtgWhen(s, now), fr: d2 ? d1.t : 0, w: [], n: [], tp: tp };   // "3/20 출하는 3/12 로 당겨 달래" — 앞은 어느 물량인지, 뒤가 새 날짜다
            if (!tp && last) { if (k === 'T') o.tie = last.tie || last; else o.pre = 1; o.tp = last.tp || mtgTopic(last.s); }   // "우리가 확인해 준다고 했어" 는 바로 앞 이야기다
            R.push(o); last = o;
        }); return R;
    }
    /** 순수 함수 — 말끝만 글로. 낱말은 바꾸지 않는다 */
    function mtgTx(o) {
        var s = o.s.replace(/요$/, '').replace(/\s*(?<=[가-힣])(고|는데|인데|은데|지만|으며)$/, function (z, e, i, all) { return /달라는데$/.test(all) ? '는데' : e === '은데' ? '음' : ''; }), T;
        if (/(\S)다고\s*(했|말했|함|했음)\S*$/.test(o.s) && o.k === 'T') { T = s.replace(/([가-힣])다고\s*(했|말했|함)\S*$|([가-힣])다고$/, function (z, a, y, c) { a = a || c; if (a === '겠') return ''; var n = a.charCodeAt(0) - 44032; return n % 28 === 4 ? String.fromCharCode(44032 + n - 4) : a; }).replace(/([가-힣])해\s*(주|보)$/, '$1하').replace(/해\s*(주|보)$/, '하'); s = T + '기로 함'; }
        s = s.replace(/(?:고객이|그쪽에서|거기서)\s+/, '').replace(/(달래서?|달라(고|는데|네|는)?(\s*(함|했\S*|하네|하더라|하는데|하고|해서|해|하))?|달랬\S*)$/, '달라는 요청').replace(/([가하])재$/, '$1자고 함').replace(/(된|간|온|난|한|준|본|는|린|긴|인|든|단)대$/, '$1다고 함').replace(/(다고|자고|냐고)\s*(했|하)(음|고|네|더라|어)?$/, '$1 함').replace(/([겠었았졌])대$/, '$1다고 함').replace(/승인\s*(났|됐)(어|음|습니다|대)?$/, '승인됨').replace(/(승인|확정|완료|합의|동의|취소|유지|통과)(됐|했|받았)(어|음|습니다|대)?$/, '$1$2음').replace(/됐음$/, '됨').replace(/했음$/, '함').replace(/기로\s*(했|함)(어|음|습니다|대)?$/, '기로 함').replace(/(했|됐|왔|났|받았|졌|었|있|없)(어|습니다|대)?$/, '$1음').trim();
        return o.tie ? s + ': ' + mtgNm(o.tie) : o.pre && o.tp ? o.tp + ': ' + s : s;
    }
    function mtgSay(o, k) {
        var L = o.L, g = function (h, ks) { var A = L.filter(function (z) { return ks.indexOf(z.k) >= 0; }); return A.length ? '\n\n**' + h + '**\n' + A.map(function (z) { return (L.indexOf(z) + 1) + '. ' + mtgTx(z) + (z.d ? ' · ' + z.d.s + (z.d.bad ? ' ⚠️ ' + z.d.bad : '') : '') + (k === 'who' || z.w.length ? '\n   - 담당: ' + (z.w.length ? z.w.map(function (w) { return w.n + ' 님' + (w.y ? ' (' + w.y + ')' : ''); }).join(', ') : z.k === 'D' ? '정할 것 없음' : '⚠️ 못 정했습니다. "' + (L.indexOf(z) + 1) + '번은 ○○ 님" 처럼 말씀해 주세요') : '') + (k === 'who' ? '' : z.n.map(function (n) { return '\n   - ' + n; }).join('')); }).join('\n') : ''; }, Q9 = k === 'who' ? '' : L.filter(function (z) { return z.ask; }).map(function (z) { return '- ' + (L.indexOf(z) + 1) + '번: ' + z.ask; }).join('\n'), oc = g('확인할 것', ['O']);
        return (k === 'who' ? '🙋 **담당을 이렇게 나눠 봤습니다**' : '🤝 **' + (o.nm ? o.nm + ' ' : '') + '회의 ' + md(o.t0) + '**') + g('정한 것', ['D']) + g('고객이 달라고 한 것', ['A']) + (L.some(function (z) { return z.k === 'A'; }) ? '\n되는지는 아직 정하지 않은 것으로 적었습니다.' : '') + g('우리가 하기로 한 것', ['T']) + (Q9 ? (oc || '\n\n**확인할 것**') + '\n' + Q9 : oc)
            + (k === 'who' ? '\n\n프로젝트 멤버와 최근 메일로 고른 제안입니다. 바꾸시려면 "2번은 ○○ 님" 처럼 말씀하세요. 이어서 "회의록 메일 써줘".' : '\n\n말씀하신 것만 적었고 간트와 노트에는 적지 않았습니다. 더 부르시면 이어 적습니다. 이어서 "담당 나눠줘", "회의록 메일 써줘", "2번 빼줘".');
    }
    function mtgSt() { var z = (window._ganttQaHistory || []).slice(-1)[0]; return MTG9 && z === MTG9.msg && Date.now() - MTG9.at < 36e5 ? MTG9.L.length ? 'live' : 'open' : ''; }
    function mtgQ(q) { var s = mtgSt(); if (!s && decQ(q)) return ''; if (s && /\n/.test(q) && String(q).split('\n').length >= 5 && memoQ(q)) return ''; return mtgAsk(q, s); }
    async function mtgLook(o) {   // 앞에 말한 것과 맞댄다
        var T9 = await todo({ max: 80, ms: 60000 }), pk = await TODO9.p, G = pk.G, I = T9.items || [], aw9 = window._qaAwayBook9 ? await window._qaAwayBook9(true) : [], own9 = myNos(G), tb = window._qaPlanTbl9 ? (await window._qaPlanTbl9()) || {} : {}, R = tb.R || {}, W = shipWords(G), kw = {}; Object.keys(W).forEach(function (w) { if (!W[w].other && W[w].f.length) kw[w] = W[w].f.map(function (f) { return f.replace(/\.json$/, ''); }); });
        var FM = {}; (G.S || []).forEach(function (s) { FM[String(s.file).replace(/\.json$/, '')] = s.meta || {}; }); var mf = Object.keys(own9).map(function (n) { return own9[n]; }).filter(function (f, i, a) { return a.indexOf(f) === i; }), nm = String(normQ9(o.nm || '')).toLowerCase().trim(), F = nm ? mf.filter(function (f) { return f.toLowerCase().indexOf(nm) >= 0 || String((FM[f] || {})['고객사'] || '').toLowerCase().indexOf(nm) >= 0 || (kw[nm] || []).indexOf(f) >= 0; }) : mf; if (!F.length) F = mf;
        var P9 = Object.keys(R).filter(function (n) { return own9[n] && F.indexOf(own9[n]) >= 0; }).map(function (n) { var x = pk.plan.filter(function (z) { return z.no.indexOf(n) >= 0; })[0] || {}; return { no: n, name: String(R[n].name || '').trim(), f: own9[n], D: pawaDays(R[n], Date.now()), say: x.say || '', due: x.due || 0 }; }).filter(function (p) { return p.D.length || p.due >= o.t0; }), all = [].concat.apply([], Object.keys(G.T).map(function (k) { return G.T[k]; })), cg = {}; pk.C.forEach(function (c) { if (c.ecoO) c.ecoO.D.forEach(function (d) { cg[d.id] = (d.chg9 || {}).s || ''; }); }); o.G = G;
        var ships = I.filter(function (x) { return x.kind === 'ship' && F.indexOf(String(x.f || '').replace(/\.json$/, '')) >= 0; });
        o.L.forEach(function (z) {
            if (z.seen) return; z.seen = 1; z.n = []; if (z.k === 'T' && /(^|\s)(내가|제가|저는|나는)\s/.test(z.s) && G.my) { z.w = [{ n: G.my, y: '직접 하시기로 한 것' }]; return; } if (z.tie) { z.w = z.tie.w.slice(); return; } var S = pdyPick(normQ9(z.s), P9, kwMore(G, kw)), rl = MROLE9.filter(function (r) { return r[0].test((z.pre ? z.tp + ' ' : '') + z.s); }), nos = S.map(function (p) { return p.no; });
            if (MSHIP9.test(z.s)) {
                var A = S.length ? S : P9, sh = ships.filter(function (x) { return !S.length || S.some(function (p) { return (x.line + x.nm).indexOf(p.no) >= 0 || p.f === String(x.f || '').replace(/\.json$/, ''); }); }); if (z.fr && sh.some(function (x) { return x.due === z.fr; })) { sh = sh.filter(function (x) { return x.due === z.fr; }); A = A.filter(function (p) { return p.D.length && p.D[p.D.length - 1].a <= z.fr && sh.some(function (x) { return p.f === String(x.f || '').replace(/\.json$/, ''); }); }); if (A.length > 1) A = A.map(function (p) { return Object.assign({}, p, { D: p.D.slice(-1) }); }); } else if (!S.length && P9.concat(ships.filter(function (x) { return !P9.some(function (p) { return p.f === String(x.f || '').replace(/\.json$/, ''); }); })).length > 1) z.ask = '어느 제품의 날짜인지 말씀에 없습니다. 고객께 확인하세요';
                if (z.d) { var sj = function (B) { return B.map(function (x) { return md(x.due) + ' ' + x.nm; }).join(', '); }, E9 = sh.filter(function (x) { return x.due <= z.d.t; }), L9 = sh.filter(function (x) { return x.due > z.d.t; }), V9 = sh.filter(function (x) { return x.warn; }); if (E9.length) z.n.push('앞에 말한 출하일은 ' + sj(E9) + ' 로 ' + (/당겨|당기|빨리/.test(z.s) ? '이미 더 이릅니다. 다른 제품이나 다른 물량 이야기일 수 있습니다' : '그 날짜 안입니다')); if (L9.length) z.n.push('⚠️ 앞에 말한 출하일 ' + sj(L9) + ' 보다 이른 날짜입니다'); if (V9.length) z.n.push('⚖️ ' + sj(V9) + ' 약속은 이 이야기와 별개로 이미 생산 예정보다 앞섭니다'); var U9 = A.filter(function (p) { return (p.D.length ? p.D[p.D.length - 1].b : p.due) > z.d.t; }); if (U9.length) z.n.push('⚠️ 생산 예정이 그 날짜보다 늦습니다: ' + U9.map(function (p) { return p.no + ' ' + String(p.name).split(/\s+/).pop() + ' ' + (p.D.length ? pawaRg(p.D[p.D.length - 1]) : p.say + ' 예상'); }).join(', ') + '. 생산 일정부터 확인해야 합니다'); } else if (/그대로|유지/.test(z.s) && sh.length) { z.n.push('앞에 말한 출하일: ' + sh.map(function (x) { return md(x.due) + ' ' + x.nm; }).join(', ')); if (sh.some(function (x) { return x.warn; })) z.n.push('⚠️ ' + (sh.length > 1 ? sh.filter(function (x) { return x.warn; }).map(function (x) { return md(x.due) + ' ' + x.nm; }).join(', ') : '이') + ' 약속은 생산 예정보다 앞섭니다. 그대로 두려면 생산 일정부터 확인해야 합니다'); } else z.n.push('날짜가 말씀에 없습니다');
            }
            var lp = latPart(z.s), tk = (z.tp || z.s.split(/(?:은|는|이|가)\s/)[0]).split(/\s+/).filter(function (w) { return w.length > 1; }), hasT = function (s) { return tk.some(function (w) { return String(s).toLowerCase().indexOf(w.toLowerCase()) >= 0; }) || (/터치/.test(z.s) && /touch/i.test(s)); };
            if (rl.length) {
                if (lp && lp.kr) I.forEach(function (x) { (x.ecos || []).forEach(function (e) { var c9 = cg[e.id] || ''; if (c9 && lp.kr.test(c9) && (nos.length ? nos : Object.keys(own9).filter(function (n) { return F.indexOf(own9[n]) >= 0; })).some(function (n) { return x.short.indexOf(n) >= 0; }) && z.n.length < 5) z.n.push((z.k === 'D' ? '고객 승인과 별개로 ' : '') + '사내 설계변경 ' + e.no + ' (' + c9 + ')이 아직 결재 중입니다. 지금 ' + (e.turn || []).join(', ') + ' 님 차례'); }); });
                I.filter(function (x) { return /^(nudge|reply|due)$/.test(x.kind) && hasT(x.short) && (!nos.length || nos.some(function (n) { return x.short.indexOf(n) >= 0; })) && F.some(function (f) { return String(x.f || '').indexOf(f) >= 0 || Object.keys(own9).some(function (n) { return own9[n] === f && x.short.indexOf(n) >= 0; }); }); }).slice(0, 2).forEach(function (x) { z.n.push('앞에 남아 있던 일: ' + cut(x.short, 90)); });
            }
            if (z.k === 'D') return; var by = {}, fs = S.length ? S.map(function (p) { return p.f; }) : F; var nx = (z.n.join(' ').match(/(?<!\d)5\d{5}(?!\d)/g) || []).map(function (n) { return own9[n]; }).filter(Boolean); if (!S.length && !MSHIP9.test(z.s) && nx.length) fs = nx;
            rl.forEach(function (r) { fs.forEach(function (f) { String((FM[f] || {})[r[1]] || '').split(/\s*[,.]\s*/).filter(function (n) { return n && n !== G.my; }).forEach(function (n) { by[n] = by[n] || { n: n, r: r, t: 0, y: r[2] + ' 담당' }; }); }); });
            Object.keys(by).forEach(function (n) { all.forEach(function (x) { if (x.t > by[n].t && Date.now() - x.t < 60 * DAY && x.t <= Date.now() && bookName(emails(x.se)[0]) === n && hasT(x.sj + ' ' + own(x.b)) && rl.every(function (r) { return r[3].test(x.sj + ' ' + own(x.b)); })) { by[n].t = x.t; by[n].y = by[n].r[2] + ' 담당, ' + md(x.t) + ' 에 이 이야기로 메일을 씀'; } }); }); var C = Object.keys(by).map(function (n) { return by[n]; }), pk9 = []; rl.forEach(function (r) { var q = C.filter(function (c) { return c.r === r; }).sort(function (a, b) { return b.t - a.t; })[0]; if (q) pk9.push({ n: q.n, y: q.y }); });
            if (MSHIP9.test(z.s)) { var pw = pk.plan.filter(function (x) { return x.w && P9.some(function (p) { return x.no.indexOf(p.no) >= 0; }); })[0]; if (pw) pk9.push({ n: pw.w, y: '생산 일정 메일을 보낸 분' }); } z.w = pk9.slice(0, 2).map(function (w) { var a = (aw9 || []).filter(function (x) { return (bookName(x.e) || x.n) === w.n && x.a <= o.t0 + 7 * DAY && x.b >= o.t0; })[0]; return a ? { n: w.n, y: w.y + ' ✈️ ' + pawaRg(a) + ' ' + a.w } : w; });
        });
    }
    async function mtg(q0, k) {
        push('user', q0); var o = MTG9, now = Date.now(), end = function (t) { say(t); o.at = Date.now(); o.msg = SAID; MTG9 = o; return true; }; if (MEMOP9.test(q0)) { say('✋ 개인이나 인사에 관한 말이 있어 적지 않았습니다.'); if (o) { o.msg = SAID; } return true; }
        if (k === 'start') { var m = /([A-Za-z][A-Za-z0-9&.]{1,20}|[가-힣]{2,10})\s*(?:사|쪽|고객|하고|이랑|랑|와|과)?\s*(?:회의|미팅|콜|화상)/.exec(q0), nm = m && !/^(방금|오늘|아까|지금|고객|주간|화상|영상|팀|전화|이제|막)$/.test(m[1]) ? m[1] : ''; o = { nm: nm, t0: t00(), L: [], at: now }; var A = mtgCut(q0, now); if (!A.length) { MTG9 = o; return end('🤝 ' + (nm ? nm + ' ' : '') + '회의 고생하셨습니다. 나온 이야기를 편하게 불러 주세요. 쉼표로 이어도 됩니다.\n예: "도면은 승인됐고, 샘플은 다음 주에 달래, 색은 아직 안 정했어"\n\n정한 것, 고객이 달라고 한 것, 우리가 할 것, 확인할 것으로 나눠 드립니다. 간트나 노트에는 적지 않습니다.'); } o.L = A; MTG9 = o; k = 'add9'; }
        if (k === 'add') { var B = mtgCut(q0, now, o.L[o.L.length - 1]); if (!B.length) return end('알아듣지 못했습니다. "도면은 승인됐고, 샘플은 다음 주에 달래" 처럼 불러 주세요.'); o.L = o.L.concat(B); }
        if (k === 'del') { var i = +((/(\d{1,2})\s*번/.exec(q0) || [])[1] || 0), W9 = decKey(q0).filter(function (w) { return !/빼|지워/.test(w); }), J = i ? i - 1 : o.L.findIndex(function (z) { return W9.some(function (w) { return z.s.indexOf(w) >= 0; }); }); if (!o.L[J]) return end('어느 것인지 못 찾아 그대로 두었습니다. "2번 빼줘" 처럼 말씀해 주세요.'); var x9 = o.L.splice(J, 1)[0]; return end('🧹 뺐습니다: ' + mtgTx(x9) + '\n\n' + (o.L.length ? mtgSay(o, '') : '적은 것이 없습니다. 다시 불러 주세요.')); }
        if (k === 'set') { var n9 = mtgName(q0), h = /^(.{1,20}?)(은|는)\s/.exec(q0)[1], i2 = +((/^(\d{1,2})\s*번?$/.exec(h.trim()) || [])[1] || 0), z2 = i2 ? o.L[i2 - 1] : o.L.filter(function (z) { return h.split(/\s+/).every(function (w) { return z.s.indexOf(w) >= 0; }); })[0]; if (!z2) return end('"' + h + '" 가 어느 줄인지 못 찾았습니다. "2번은 ' + n9 + ' 님" 처럼 말씀해 주세요.'); z2.w = [{ n: n9, y: '말씀하신 대로' }]; return end(mtgSay(o, 'who')); }
        var b = push('ai', '🤝 앞에 말한 날짜와 맞춰 보는 중…', { pending: true }), er = ''; try { await mtgLook(o); } catch (e) { er = '\n\n⚠️ 메일과 일정을 읽지 못해 앞에 말한 것과 맞춰 보지 못했습니다.'; } var i9 = window._ganttQaHistory.indexOf(b); if (i9 >= 0) window._ganttQaHistory.splice(i9, 1);
        if (k !== 'mail') return end(mtgSay(o, k === 'who' ? 'who' : '') + er);
        var G = o.G || {}, my = G.my || '', to9 = [], ln = function (z, w9) { return '- ' + mtgTx(z) + (z.d ? ' (' + z.d.s + ')' : '') + (w9 ? ' : ' + (z.w.length ? z.w.map(function (w) { return hon(w.n); }).join(', ') : '담당 미정') : ''); }, sec = function (h, ks, w9) { var A = o.L.filter(function (z) { return ks.indexOf(z.k) >= 0; }); return A.length ? '\n[' + h + ']\n' + A.map(function (z) { return ln(z, w9); }).join('\n') + '\n' : ''; }, chk = [].concat.apply([], o.L.map(function (z) { return (z.ask ? ['어느 제품의 날짜인지 고객께 확인이 필요합니다'] : []).concat(z.n).map(function (n) { return '- ' + mtgNm(z) + ' : ' + n.replace(/^(⚠️|⚖️)\s*/, ''); }); }));
        o.L.forEach(function (z) { z.w.forEach(function (w) { var e = G.T && w.n !== my ? mailOf(G, w.n) : ''; if (e && to9.indexOf(e) < 0) to9.push(e); }); });
        var bd = '안녕하십니까 ' + my + ' 입니다.\n' + md(o.t0) + ' ' + (o.nm ? o.nm + ' ' : '') + '회의에서 나온 내용을 공유드립니다.\n' + sec('정한 것', ['D']) + sec('고객 요청 - 가능 여부 검토 필요', ['A'], 1) + sec('우리가 하기로 한 것', ['T'], 1) + sec('확인할 것', ['O'], 1) + (chk.length ? '\n[앞에 말한 일정과 맞춰 본 것]\n' + chk.join('\n') + '\n' : '') + '\n맡으신 부분의 가능 여부와 날짜를 회신해 주시기 바랍니다. 다르게 들으신 것이 있으면 알려 주십시오.\n수고하십시요.', sj = '[공유] ' + md(o.t0) + ' ' + (o.nm ? o.nm + ' ' : '') + '회의 내용', to = to9.join(', '), t = '✉️ **회의 내용을 나눌 사내 메일** (아직 보내지 않았습니다)\n\n받는 사람: ' + (to || '[받는 분] — "담당 나눠줘" 로 정하거나 직접 넣어 주세요') + '\n제목: ' + sj + '\n\n' + bd + '\n\n⚠️ 사내용입니다. 생산 날짜와 결재 이야기가 있어 고객께 그대로 보내시면 안 됩니다. 참석자는 말씀하지 않으셔서 적지 않았습니다.';
        var d9 = !to || window._tgqaRemote || !window._qaMakeWriteDraft ? null : window._qaMakeWriteDraft('gw_mail_send', { to: to, subject: sj, body: bd }, { steps: [{ rows: to9.map(function (e) { return { email: e }; }) }], question: '메일 초안' });
        if (d9 && d9.ok && window._ganttQaShowConfirmButtons) { window._ganttQaShowConfirmButtons(t + '\n\n아래 [✅ 발송]을 누르셔야 나갑니다. 보내면 되돌릴 수 없습니다.', [{ label: '✅ 발송', value: '발송', style: 'confirm' }, { label: '취소', value: '쓰기취소', style: 'cancel' }]); SAID = window._ganttQaHistory[window._ganttQaHistory.length - 1]; OURS.push(SAID); if (window._renderGanttQaMessages) window._renderGanttQaMessages(); o.at = Date.now(); o.msg = SAID; return true; } return end(t);
    }
    /* 💵 업체 견적이 새로 왔을 때(2026-12-31) — "견적 새로 온 거" 에 견적과 상관없는 메일을 냈고 이어 묻기가 끊겼다.
       견적을 전한 메일의 글·표·첨부(엑셀, PDF)에서 품번·단가·수량만 읽는다(계좌 같은 줄은 옮기지 않는다). 통화·MOQ·재질·샘플/양산이 다르면 몇 % 라고 말하지 않는다(AI 0회).
       가격이 오른 부품·고객 단가를 묻는 말은 다른 파일(109·149)이 답한다 */
    var QTE9 = null, QTC9 = {}, QCUR9 = { 'US$': 'USD', '$': 'USD', USD: 'USD', '달러': 'USD', '₩': 'KRW', '￦': 'KRW', '\\': 'KRW', '원': 'KRW', KRW: 'KRW', VND: 'VND', RMB: 'CNY', '위안': 'CNY', '¥': 'CNY', '€': 'EUR', EUR: 'EUR' };
    /** 순수 함수 */
    function qteAsk(q, live) {
        q = String(q || '').trim(); if (!q || q.length > 60 || /#G|[:：]/.test(q)) return ''; if (/견적/.test(q) && /(새로|온\s*거|온\s*것|온\s*게|왔|도착|받은\s*거|들어온\s*거|들어왔)/.test(q) && /(있|왔|거|것|뭐|나|어)/.test(q) && !/고객|문의|의뢰|요청|프로젝트|판가|메일|들어온\s*건|안\s*온|안\s*왔|냈|보낸|누가|언제/.test(q)) return 'news'; if (!live) return '';
        if (/메일/.test(q) && /(써|작성|만들|초안)/.test(q)) return 'mail'; if (/결재|기안|품의|상신/.test(q)) return 'apv'; if (/재료비|원가|M\.?\s*C\b|영향/i.test(q)) return 'cost'; if (/(올랐|올라|내렸|비싸|싸졌|지난번|이전|전보다|차이|비교|얼마나)/.test(q)) return 'up'; return /다음\s*(거|것|견적)|다른\s*견적/.test(q) ? 'next' : '';
    }
    /** 순수 함수 — 견적을 '전하는' 글인가. 부탁·인증 비용·우리가 내는 견적·회의록은 아니다 */
    function qteGot(sj, t) {
        if (/회의록|미팅\s*내용|MC\s*Table|\bMC\b|판가|인증\s*(비용|업데이트)|시험\s*비용|제출해야/i.test(t) || /인증|시험\s*의뢰/.test(sj)) return 0; var ask = /(견적|단가|quot\w*)[^.\n]{0,40}(부탁|요청|바랍|검토\s*(부탁|바랍)|필요|받아주)|공유\s*부탁/i.test(t);
        if (/(견적서?|단가|quotation|quote)\S{0,4}\s*[^.\n]{0,22}(공유|송부|전달|첨부|attached|보내\s*드|접수\s*되어)[^.\n]{0,3}\s*(드|합니다|하오|attached|되어|을\s*드)/i.test(t) && !/(공유|송부|전달)\s*(부탁|요청|바랍)/.test(t)) return 2; return !ask && /(단가|견적|가격)/.test(sj + t) && qteMoney(t).length ? 1 : 0;
    }
    /** 순수 함수 — 글에서 돈. 총액·금형비·오르내린 차이는 뺀다. [{ c, v, kind, term }] */
    function qteMoney(t) {
        var O = [], m, re = /(US\$|\$|USD|₩|￦|\\(?=\s?\d)|€|EUR|RMB|¥)\s?(\d[\d,]*(?:\.\d+)?)|(\d[\d,]*(?:\.\d+)?)\s*(VND|USD|KRW|RMB|위안|달러|원(?![가-힣]))/gi; t = String(t || '');
        while ((m = re.exec(t))) { var pre = t.slice(Math.max(0, m.index - 22), m.index), post = t.slice(re.lastIndex, re.lastIndex + 14), v = parseFloat(String(m[2] || m[3]).replace(/,/g, '')), c = QCUR9[String(m[1] || m[4]).toUpperCase()] || QCUR9[m[1] || m[4]]; if (!v || !c || /(NRE|금형|총|합계|total|amount|대비|차이|운송|tool)[^.\n]{0,14}$/i.test(pre) || /^\s*(상승|하락|인상|인하|절감|정도\s*차이|\(\s*USD\s*\)\s*=)/.test(post)) continue; var k = /(SPL|sample|샘플)(?![\s\S]*(MP|양산))/i.test(pre) ? '샘플' : /(\bMP\b|양산)/i.test(pre) ? '양산' : ''; O.push({ c: c, v: v, kind: k, term: ((/^\s*\(?(DAP|CIF|FOB|EXW|DDP|FCA)\b/i.exec(post) || [])[1] || '').toUpperCase() }); } return O;
    }
    function qteMoq(t) { var m = /MOQ\s*[^\d\n]{0,6}([\d,.]+)\s*(K)?/i.exec(String(t || '')); return m ? Math.round(parseFloat(m[1].replace(/,/g, '')) * (m[2] ? 1000 : 1)) : 0; }
    function qteCode(t) { var m = /(?:^|\D)([1-4]\d{5})(?!\d)/.exec(String(t || '')); if (m) return m[1]; m = (String(t || '').toUpperCase().match(/[A-Z0-9]+(?:-[A-Z0-9]+)+|[A-Z]{2,}\d[A-Z0-9]{4,}/g) || []).filter(function (z) { return /\d/.test(z) && /[A-Z]/.test(z) && z.length >= 7 && !/^(SW|NI|AW)\d|^(REV|VER)/.test(z); })[0]; return m || ''; }
    /** 순수 함수 — 표에서. rows = [[칸…]…]. 단가 머리글이 있는 줄 아래의 줄만 */
    function qteTable(rows, right) {   // right = 메일 글의 표. 머리글에 합친 칸이 있어 줄의 칸이 더 많으면 오른쪽에 맞춘다
        var O = [], h = -1, C = [], PR = /(견적가|단가|부품\s*\(|unit\s*price|^\s*price)/i; (rows || []).some(function (r, i) { C = []; (r || []).forEach(function (x, j) { x = String(x == null ? '' : x).replace(/\s+/g, ' '); if (PR.test(x) && !/금형|총|amount|total/i.test(x)) C.push({ j: j, c: /VND/i.test(x) ? 'VND' : /KRW|₩|원/.test(x) ? 'KRW' : /RMB|CNY/i.test(x) ? 'CNY' : /USD|\$/.test(x) ? 'USD' : '' }); }); if (C.length && (r || []).filter(function (x) { return x != null && x !== ''; }).length > 2) { h = i; return true; } return false; }); if (h < 0) return O;
        var hd = rows[h].map(function (x) { return String(x == null ? '' : x).replace(/\s+/g, ''); }), tl = hd.findIndex(function (x) { return /금형/.test(x); }), sp = hd.findIndex(function (x) { return /spec|재질|사양/i.test(x); }), pn = hd.findIndex(function (x) { return /P\/?N|품목번호|품번/i.test(x); }), ds = hd.findIndex(function (x) { return /description|품명|품목명/i.test(x); });
        rows.slice(h + 1, h + 31).forEach(function (r) { if (right && r.length > hd.length) r = r.slice(r.length - hd.length); var g = function (j) { return j < 0 || r[j] == null ? '' : String(r[j]).replace(/\s+/g, ' ').trim(); }, nz = function (s) { return parseFloat(String(s).replace(/[^\d.]/g, '')); }, P9 = C.map(function (c) { var s = g(c.j), v = nz(s), q = qteMoney(s)[0]; return v > 0 ? { c: c.c || (q && q.c) || '', v: v, kind: '', term: '' } : null; }).filter(function (z) { return z && z.c; }), txt = r.map(function (x) { return x == null ? '' : String(x); }).join(' '); if (!P9.length || !/[A-Za-z가-힣]{2,}/.test(txt) || /합계|total/i.test(txt)) return; O.push({ code: qteCode(txt), pn: g(pn), nm: g(ds) || g(pn), spec: g(sp), p: P9, moq: qteMoq(txt), qty: 0, tool: tl >= 0 && nz(g(tl)) > 0 ? '$' + g(tl) : '' }); }); return O;
    }
    /** 순수 함수 — PDF 에서 뽑은 글. 품번과 돈이 한 줄에 있는 줄만 본다 */
    function qteLines(t) { return String(t || '').split('\n').map(function (l) { var c = qteCode(l), M = qteMoney(l); if (!c || !M.length || /account|bank|은행|계좌|\bQ\/?S\b|No\./i.test(l)) return null; var P9 = [], S = {}; M.forEach(function (z) { if (!S[z.c]) { S[z.c] = 1; P9.push(z); } }); var a = l.lastIndexOf(c) + c.length, q = /(?:^|\s)(\d{1,6})(?=\s)/.exec(l.slice(a).replace(/(US\$|\$|₩|￦)\s?[\d,.]+/g, ' ')); return { code: c, pn: c, nm: c, spec: '', p: P9, moq: 0, qty: q ? +q[1] : 0, tool: '' }; }).filter(Boolean); }
    function qteP(z) { return ({ USD: '$', KRW: '₩', EUR: '€' }[z.c] || '') + (z.v >= 1000 ? Math.round(z.v).toLocaleString('en-US') : String(z.v)) + ({ VND: ' VND', CNY: ' RMB' }[z.c] || '') + (z.kind || z.term ? '(' + [z.kind, z.term].filter(Boolean).join(', ') + ')' : ''); }
    function qteShow(i) { return (i.mix ? '금액이 여러 개 적혀 있어 어느 것의 단가인지 원문 확인: ' : '') + i.p.map(qteP).join(' / ') + (i.moq && !i.mix ? ' · MOQ ' + i.moq.toLocaleString('en-US') : '') + (i.qty ? ' · ' + i.qty + '개 기준' : '') + (i.tool ? ' · 금형 ' + i.tool : ''); }
    /** 순수 함수 — 두 견적을 견준다. a = 앞, b = 새것. { pct, c, why:[다른 조건] } */
    function qteCmp(a, b) {
        var W = [], nz = function (s) { return String(s || '').toUpperCase().replace(/[^A-Z0-9가-힣]/g, ''); }, C = ['VND', 'KRW', 'CNY', 'EUR', 'USD'], z = null; C.some(function (c) { var x = a.p.filter(function (v) { return v.c === c; }), y = b.p.filter(function (v) { return v.c === c; }); if (x.length && y.length) { var y9 = y.filter(function (v) { return v.kind === x[0].kind && v.term === x[0].term; })[0] || y[0]; z = { c: c, x: x[0], y: y9 }; return true; } return false; });
        if (!z) return { pct: null, why: ['통화가 다릅니다'] }; if (z.x.kind !== z.y.kind) W.push('샘플·양산 표시가 다릅니다'); if (z.x.term !== z.y.term) W.push('거래조건(' + (z.x.term || '안 적힘') + ' / ' + (z.y.term || '안 적힘') + ')이 다릅니다'); if ((a.moq || 0) !== (b.moq || 0)) W.push('MOQ 가 다릅니다'); if ((a.qty || 0) !== (b.qty || 0)) W.push('기준 수량이 다릅니다'); if (nz(a.spec) !== nz(b.spec)) W.push('적힌 재질·사양이 다릅니다'); return { pct: Math.round((z.y.v / z.x.v - 1) * 1000) / 10, c: z.c, x: z.x, y: z.y, why: W };
    }
    async function qteRead(x) {
        var k = Math.round(x.t / 6e4) + key(x.sj); if (QTC9[k]) return QTC9[k]; var tx = own(x.b), r = { x: x, it: [], src: '', bad: [], maker: '' }, f = null; try { f = window._mbFullBody ? await Promise.race([window._mbFullBody(x.m), new Promise(function (z) { setTimeout(z, 8000, null); })]) : null; } catch (e) { f = null; }
        var bd = String((f && f.body) || x.b || '').split(/\n-{3,}\s*(?:Original|원본)|\n\s*(?:From|보낸\s*사람)\s*:/i)[0], T9 = qteTable(bd.split('\n').filter(function (l) { return /│/.test(l); }).map(function (l) { return l.split('│'); }), 1), A = ((f && f.nas && f.nas.attachments) || []).filter(function (a) { return !a.inline && /\.(xlsx?|xlsm|pdf)$/i.test(a.name || '') && !/_MC_|spec|도면|drawing|step/i.test(a.name); }).slice(0, 3), mk = function (s) { var m = /업체\s*[:：]\s*(.{2,40}?)(?=\s*(?:단가|MOQ|납기|$))/.exec(s); return m ? m[1].trim() : ''; }; r.maker = mk(tx); if (T9.length) { r.it = T9; r.src = '메일의 표'; }
        for (var i = 0; i < A.length && !r.it.length; i++) {
            try {
                if (A[i].size > 5e6 || !window._dsMailAttachUrl) throw 0; var rs = await fetch(window._dsMailAttachUrl(x.m.fileName, A[i].idx, x.m)); if (!rs.ok) throw 0; var I = [], tt = '';
                if (/\.pdf$/i.test(A[i].name)) { tt = String(await Promise.race([window._pxExtractText(new File([await rs.blob()], A[i].name, { type: 'application/pdf' })), new Promise(function (z) { setTimeout(z, 8000, ''); })]) || ''); I = qteLines(tt); var fm = /From\s*:\s*(?:주식회사\s*)?([^\n]{2,30}?)(?=\s*(?:성명|\n|Tel|$))/i.exec(tt); if (fm && I.length) r.maker = r.maker || fm[1].trim(); }
                else { var w = window.XLSX.read(await rs.arrayBuffer(), { type: 'array' }); w.SheetNames.slice(0, 3).forEach(function (n) { var R = window.XLSX.utils.sheet_to_json(w.Sheets[n], { header: 1, raw: false }); I = I.concat(qteTable(R)); R.slice(0, 8).forEach(function (l) { var j = (l || []).findIndex(function (c) { return /^상호$/.test(String(c || '').replace(/\s+/g, '')); }); if (j >= 0) r.maker = r.maker || (l.slice(j + 1).filter(function (c) { return c != null && String(c).trim(); })[0] || '').trim(); }); }); }
                if (I.length) { r.it = I; r.src = '첨부 ' + A[i].name; } else r.bad.push(A[i].name);
            } catch (e) { r.bad.push(A[i].name); }
        }
        if (!r.it.length) { var M = qteMoney(tx); if (M.length) { r.it = [{ code: qteCode(tx) || qteCode(x.sj), pn: '', nm: cut(String(x.sj).replace(/^((re|fw|fwd)\s*:\s*)+/i, ''), 60), spec: '', p: M.slice(0, 4), moq: qteMoq(tx), qty: 0, tool: '', mix: M.length > 1 && M.some(function (z, a) { return M.some(function (y, b) { return b > a && y.kind === z.kind && y.c === z.c; }); }) ? 1 : 0 }]; r.src = '메일 글'; } }
        if (/첨부/.test(r.src)) { var M7 = qteMoney(tx).filter(function (z) { return z.kind; }); if (M7.length) r.note = '메일 글에는 ' + M7.slice(0, 3).map(qteP).join(', ') + ' 라고 적혀 있습니다'; }
        r.it.forEach(function (i9) { i9.code = i9.code || (r.it.length === 1 ? qteCode(tx) : ''); }); return QTC9[k] = r;
    }
    async function qteGet() {
        var G = await gather(function () { }), S = {}, all = [].concat.apply([], Object.keys(G.T).map(function (k) { return G.T[k]; })), now = Date.now(), dom = function (s) { return emails(s).every(function (e) { return /@kortek\./.test(e); }); }, L = all.filter(function (x) { if (x.mine || x.t > now || now - x.t > 75 * DAY || S[Math.round(x.t / 6e4)] || (/@kortek\./.test(x.se) && !dom(x.to))) return false; if (!qteGot(x.sj, own(x.b))) return false; S[Math.round(x.t / 6e4)] = 1; return true; }).sort(function (a, b) { return b.t - a.t; }), own9 = myNos(G), W = shipWords(G), ws = Object.keys(W).filter(function (w) { return !W[w].other && W[w].f.length; }), id = G.id, meIn = function (x) { return (x.to + ',' + (x.cc || '')).toLowerCase().indexOf(id + '@') >= 0; };
        var mine = function (x) { var z = (' ' + x.sj + ' ' + own(x.b) + ' ').toLowerCase(); return ws.some(function (w) { return z.indexOf(w) >= 0; }) || Object.keys(own9).some(function (n) { return z.indexOf(n) >= 0; }); }, R = L.filter(function (x) { return now - x.t < 30 * DAY; }).slice(0, 14), Q = await Promise.all(R.map(qteRead)); Q.forEach(function (r) { r.mine = mine(r.x) || (r.it[0] && r.it[0].code && all.some(function (y) { var z = own(y.b) + ' ' + y.sj; return z.indexOf(r.it[0].code) >= 0 && Object.keys(own9).some(function (n) { return z.indexOf(n) >= 0; }); })); r.me = meIn(r.x); });
        return { G: G, all: all, L: L, Q: Q.sort(function (a, b) { return (b.mine ? 1 : 0) - (a.mine ? 1 : 0) || (b.it.length ? 1 : 0) - (a.it.length ? 1 : 0) || (b.me ? 1 : 0) - (a.me ? 1 : 0) || b.x.t - a.x.t; }), own9: own9, i: 0 };
    }
    function qteNm(r) { var i = r.it[0]; return i ? [i.code, i.nm && i.nm !== i.code ? cut(i.nm, 50) : ''].filter(Boolean).join(' ') || cut(r.x.sj, 60) : cut(String(r.x.sj).replace(/^((re|fw|fwd)\s*:\s*)+/i, ''), 70); }
    function qteWho(r) { var n = bookName(emails(r.x.se)[0]) || nmOf(r.x.w), m = /\(([가-힣][가-힣 ]+)\)/.exec(n); return m ? m[1].trim() : n; }
    function qteBad(r) { return r.bad.length ? '금액을 읽지 못했습니다. 첨부를 열어 보세요: ' + r.bad.join(', ') : '금액이 글에도 첨부에도 안 보입니다. 그림이나 대용량 첨부일 수 있으니 원본을 열어 보세요'; }
    /** 같은 것의 앞 견적 — 품번이나 업체 품번이 같거나, 같은 메일 줄기 */
    async function qtePrev(c, r) { var i = r.it[0] || {}, k = key(r.x.sj), P9 = await Promise.all(c.L.filter(function (x) { return x.t < r.x.t && (key(x.sj) === k || (i.code && (own(x.b) + x.sj).indexOf(i.code) >= 0)); }).slice(0, 5).map(qteRead)); for (var a = 0; a < P9.length; a++) { var h = P9[a].it.filter(function (z) { return (i.code && z.code === i.code) || (i.pn && z.pn === i.pn) || (!i.code && !i.pn) || (!z.code && P9[a].it.length === 1); })[0]; if (h) return { r: P9[a], i: h }; } return null; }
    function qteUse(c, code) {   // 이 품번이 드는 내 제품 — 저장된 부품표 먼저, 없으면 품번과 제품 번호가 한 메일에 적힌 것
        var O = []; if (!/^\d{6}$/.test(code || '')) return O; (c.G.S || []).forEach(function (s) { var td = s.open ? window.tabData : s.td, B = (td && td.bomByUnit) || {}; Object.keys(B).forEach(function (u) { var n = String((B[u] || {}).material || '').replace(/^0+/, ''), w = ((B[u] || {}).rows || []).filter(function (r) { return String(r.IDNRK || '').replace(/^0+/, '') === code; })[0]; if (w && c.own9[n] && !O.some(function (z) { return z.no === n; })) O.push({ no: n, n: parseFloat(w.MENGE) || 0, std: (parseFloat(String(w.STPRS1 || '').replace(/,/g, '')) || 0) / (parseFloat(String(w.PEINH1 || '1').replace(/,/g, '')) || 1), s: s, u: u }); }); });
        if (!O.length) c.all.forEach(function (x) { var z = own(x.b) + ' ' + x.sj; if (z.indexOf(code) < 0) return; Object.keys(c.own9).forEach(function (n) { if (z.indexOf(n) >= 0 && !O.some(function (y) { return y.no === n; })) O.push({ no: n, n: 0, std: 0, by: x.t, s: (c.G.S || []).filter(function (s) { return String(s.file).replace(/\.json$/, '') === c.own9[n]; })[0], u: '' }); }); }); return O;
    }
    /** 재료비 표의 가장 최근 리비전 합계(MP, 1대분)와 마지막으로 고친 기록 */
    function qteMc(s, no) { if (!s) return null; var td = (s.open ? window.tabData : s.td) || {}, U = td.mcRevisionsByUnit || { '': td.mcRevisions || {} }, M = [].concat((s.meta || {}).models || []).filter(function (m) { return m && String(m.KTKPN || '').indexOf(no) >= 0; })[0], us = Object.keys(U).filter(function (u) { return Object.keys(U[u] || {}).length; }), B = td.bomByUnit || {}, u9 = Object.keys(B).filter(function (u) { return String((B[u] || {}).material || '').indexOf(no) >= 0; })[0] || (M && M.unitId) || (us.length === 1 ? us[0] : ''); if (us.indexOf(u9) < 0) return null; var rv = window._mcRevList ? window._mcRevList(U[u9], { onlyWithMoney: true }) : Object.keys(U[u9]), R = rv[rv.length - 1], T = 0; if (!R) return null; (U[u9][R] || []).forEach(function (r) { if (/^(SUB\s*TOTAL|TOTAL)$/i.test(String(r.type || '').trim())) return; T += parseFloat(String(r.mpCost || '').replace(/[^\d.\-]/g, '')) || 0; }); var lg = (td.mcChangeLog || []).map(function (l) { return (/(\d{4})\.\s*(\d+)\.\s*(\d+)/.exec(l.time || '') || []).slice(1).map(Number); }).filter(function (d) { return d.length === 3; }).map(function (d) { return +new Date(d[0], d[1] - 1, d[2]); }).sort(function (a, b) { return b - a; })[0]; return T ? { u: u9, R: R, T: T, at: lg || 0 } : null; }
    function qteUsd(i) { var fx = window._fxRate ? +window._fxRate() : 0, u = i.p.filter(function (z) { return z.c === 'USD'; })[0], w = i.p.filter(function (z) { return z.c === 'KRW'; })[0]; if (u && u.v >= 0.1) return { v: u.v, how: '' }; if (w && fx) return { v: w.v / fx, how: '견적서의 원화를 앱 환율 ' + Math.round(fx).toLocaleString('en-US') + ' 로 바꿈' }; return u ? { v: u.v, how: '' } : null; }
    function qteMail(r, my, out) { var i = r.it[0] && !r.it[0].mix ? r.it[0] : null; return '안녕하십니까 ' + (out ? '코텍 ' : '') + my + ' 입니다.\n' + (out ? nmOf(r.x.w) + ' 님' : hon(qteWho(r))) + ' !\n견적 ' + (out ? '보내 주셔서' : '전달해 주셔서') + ' 감사합니다. ' + (i ? '아래 건 단가를 조금 더 낮출 수 있는지 여쭙습니다.' : '제가 금액을 확인하지 못해 여쭙습니다. 품목별 단가와 수량 조건을 글로 다시 알려 주시기 바랍니다.') + '\n\n- 품목 : ' + qteNm(r) + (r.maker && !out ? ' (' + r.maker + ')' : '') + '\n' + (i ? '- 받은 견적 : ' + qteShow(i) + ' (' + md(r.x.t) + ')\n' : '') + '\n' + (out ? '아래를 알려 주시면 검토하겠습니다.' : '업체에 아래를 확인해 주시기 바랍니다.') + '\n1. 단가를 더 낮출 수 있는지\n2. 수량이 늘 때의 단가(MOQ 별)\n3. 단가를 낮추려면 바꿔야 하는 것(재질, 포장, 납기)\n\n수고하십시요.'; }
    function qteQ(q) { var z = (window._ganttQaHistory || []).slice(-1)[0]; return qteAsk(q, !!(QTE9 && z === QTE9.msg && Date.now() - QTE9.at < 36e5)); }
    async function qte(q0, k) {
        push('user', q0); var c = QTE9, t = '', b = push('ai', '💵 ' + (k === 'news' ? '견적 메일과 첨부를 읽는 중…' : '견주는 중…'), { pending: true }), end = function () { c.at = Date.now(); c.msg = SAID; QTE9 = c; return true; }, fin = function (s) { var i9 = window._ganttQaHistory.indexOf(b); if (i9 >= 0) window._ganttQaHistory.splice(i9, 1); say(s); return end(); };
        try {
            if (k === 'news' || !c) c = await qteGet(); if (!c.Q.length) return fin('💵 최근 30일 메일에서 업체 견적을 전한 글을 찾지 못했습니다. 메신저나 전화로 받은 것은 앱에 없습니다.'); var pk = c.Q.findIndex(function (r) { var s9 = (q0.toUpperCase().match(/[A-Z0-9-]{5,}|\d{6}/g) || []); return s9.length && s9.some(function (w) { return (qteNm(r) + ' ' + r.x.sj).toUpperCase().indexOf(w) >= 0; }); }), nn = /(\d{1,2})\s*번/.exec(q0); if (k !== 'news') { if (pk >= 0) c.i = pk; else if (nn && c.Q[nn[1] - 1]) c.i = nn[1] - 1; else if (k === 'next') c.i = (c.i + 1) % c.Q.length; } var r = c.Q[c.i], i = r.it[0];
            if (k === 'news') { var one = function (z, n) { return (n + 1) + '. ' + md(z.x.t) + ' **' + qteNm(z) + '** — ' + qteWho(z) + ' 님' + (z.maker ? ' (' + cut(z.maker, 30) + ')' : '') + '\n   - ' + (z.it.length ? z.it.slice(0, 2).map(qteShow).join(' ; ') + (z.it.length > 2 ? ' 외 ' + (z.it.length - 2) + '줄' : '') + ' · ' + z.src : '⚠️ ' + qteBad(z)); }, A = c.Q.filter(function (z) { return z.mine; }), O9 = c.Q.filter(function (z) { return !z.mine; }); return fin('💵 **최근 30일에 온 견적 ' + c.Q.length + '건**' + (A.length ? ' · 내 제품 ' + A.length + '건' : '') + '\n\n' + (A.length ? '**내 제품**\n' + A.slice(0, 5).map(function (z) { return one(z, c.Q.indexOf(z)); }).join('\n') : '내 제품의 견적은 못 찾았습니다.') + (O9.length ? '\n\n**다른 분이 맡은 것**\n' + O9.slice(0, A.length ? 4 : 6).map(function (z) { return one(z, c.Q.indexOf(z)); }).join('\n') : '') + (c.Q.length > 9 ? '\n- 그 밖에 더 있습니다' : '') + '\n\n이어서 "지난번보다 올랐어?", "재료비에 영향 있어?", "깎아 달라고 메일 써줘" 는 1번 이야기로 봅니다. 다른 것은 "2번 지난번보다 올랐어?" 처럼 번호를 붙이세요.'); }
            var hd = '**' + qteNm(r) + '** (' + md(r.x.t) + ' ' + qteWho(r) + ' 님)';
            if (k === 'up' || k === 'next') {
                var pv = await qtePrev(c, r); if (!i || i.mix) return fin('💵 ' + hd + '\n\n⚠️ ' + (i ? qteShow(i) : qteBad(r)) + '. 그래서 올랐는지 견줄 수 없습니다.' + (pv && !pv.i.mix ? '\n\n같은 메일 줄기의 앞 견적은 ' + md(pv.r.x.t) + ' ' + qteShow(pv.i) + ' 입니다(' + cut(pv.i.nm || pv.i.code, 50) + '). 만드는 방법이나 수량이 같은지 확인하고 견주세요.' : '')); var U = qteUse(c, i.code), st = U.filter(function (u) { return u.std; })[0], cm = pv ? qteCmp(pv.i, i) : null; t = '💵 ' + hd + '\n\n- 이번: ' + qteShow(i) + (i.spec ? ' · ' + cut(i.spec, 60) : '') + (r.note ? '\n- ' + r.note + '. 샘플과 양산, 거래조건을 섞어 견주지 마세요' : '');
                if (pv) t += '\n- 앞 견적 ' + md(pv.r.x.t) + ': ' + qteShow(pv.i) + (pv.i.spec ? ' · ' + cut(pv.i.spec, 60) : '') + '\n\n' + (cm.pct === null ? '⚠️ ' + cm.why.join(', ') + '. 그대로 견줄 수 없습니다.' : cm.why.length ? '적힌 숫자는 ' + qteP(cm.x) + ' 에서 ' + qteP(cm.y) + ' 로 ' + (cm.pct > 0 ? '높아졌지만' : cm.pct < 0 ? '낮아졌지만' : '같지만') + ', **' + cm.why.join(', ') + '.** 같은 조건으로 다시 받아야 올랐는지 말할 수 있습니다.' : '**' + (cm.pct > 0 ? cm.pct + '% 올랐습니다' : cm.pct < 0 ? -cm.pct + '% 내렸습니다' : '같습니다') + '** (' + cm.c + ' 기준, 적힌 조건은 같습니다)'); else t += '\n\n같은 품목의 앞 견적은 최근 75일 메일에서 못 찾았습니다. 처음 받은 견적일 수 있습니다.';
                if (st) t += '\n- 저장된 부품표의 SAP 표준가격: ₩' + (Math.round(st.std * 100) / 100) + ' (수량 조건이 달라 참고만)'; if (i.p.length > 1 && i.p.some(function (z) { return z.kind || z.term; })) t += '\n- 견적 안의 금액들도 조건이 서로 달라 바로 견주면 안 됩니다'; var CH = /(재질|도면|사양|두께|수량)\S*\s*.{0,24}(수정|변경|바꾸|바뀌|적용|반영|추천|추가)/, af = c.all.filter(function (x) { return i.code && x.t > r.x.t && x.t <= Date.now() && (own(x.b) + x.sj).indexOf(i.code) >= 0 && CH.test(own(x.b)); }).sort(function (a, b2) { return b2.t - a.t; })[0]; if (af) t += '\n\n⚠️ 견적 뒤에 바뀌는 이야기가 있습니다: ' + md(af.t) + ' ' + (bookName(emails(af.se)[0]) || nmOf(af.w)) + ' "' + cut(own(af.b).split(/(?<=[.!?。])\s+/).filter(function (s) { return CH.test(s); })[0] || own(af.b), 130) + '". 이 견적이 바뀐 것까지 담은 값인지 확인하세요.'; return fin(t);
            }
            if (k === 'cost') {
                if (!i) return fin('🧮 ' + hd + '\n\n⚠️ ' + qteBad(r) + '. 금액을 몰라 재료비 영향도 계산하지 못합니다.'); if (i.mix) return fin('🧮 ' + hd + '\n\n⚠️ ' + qteShow(i) + '. 어느 금액인지 몰라 계산하지 않았습니다.'); var U2 = qteUse(c, i.code), us = qteUsd(i); t = '🧮 ' + hd + '\n\n- 견적: ' + qteShow(i); if (!U2.length) return fin(t + '\n\n이 부품이 드는 내 제품을 부품표와 메일에서 찾지 못해, 재료비 영향을 계산하지 않았습니다.');
                t += '\n\n' + U2.slice(0, 4).map(function (u) { var m = qteMc(u.s, u.no), n = u.n || 0, d = us && n ? us.v * n : 0; return '- **' + u.no + '**: ' + (n ? '한 대에 ' + n + '개' : '저장된 부품표에 아직 없어 한 대에 몇 개인지 모릅니다' + (us ? '. 한 개면 $' + us.v.toFixed(us.v < 1 ? 4 : 2) : '')) + (d ? ', 견적대로면 한 대에 $' + d.toFixed(d < 1 ? 4 : 2) : '') + (m ? '\n   - 재료비 표 ' + m.u + ' ' + m.R + ' 합계 $' + m.T.toFixed(2) + (m.at ? ', 마지막으로 고친 기록 ' + new Date(m.at).getFullYear() + '/' + md(m.at) + (Date.now() - m.at > 60 * DAY ? ' (두 달이 넘어 지금 값과 다를 수 있습니다)' : '') : ', 언제 적은 것인지는 기록이 없습니다') + (us ? '\n   - 이 부품 ' + (n || 1) + '개는 그 합계의 ' + (function (p) { return p < 0.1 ? '0.1% 미만' : p.toFixed(1) + '%'; })(us.v * (n || 1) / m.T * 100) : '') : '\n   - 재료비 표에 금액이 없어 비중은 모릅니다'); }).join('\n') + (us && us.how ? '\n\n' + us.how + '.' : '') + '\n재료비 표에 이 부품 값이 이미 들어 있는지는 확인하지 못했습니다. 들어 있으면 늘어나는 것은 차이만큼입니다.' + (i.p.some(function (z) { return z.kind === '샘플'; }) ? '\n샘플 단가가 섞여 있습니다. 양산 재료비에는 양산 단가를 쓰세요.' : ''); return fin(t);
            }
            if (k === 'apv') {
                var dq = async function (w) { try { return ((await (await fetch('http://127.0.0.1:5000/gw/approval/doclist?box=all&searchtype=title&duration=12&limit=25&keyword=' + encodeURIComponent(w))).json()) || {}).docs || []; } catch (e) { return null; } }, DD = await Promise.all([dq('구매 품의'), dq('단가'), i && /^\d{6}$/.test(i.code) ? dq(i.code) : []]), my = c.G.my, ln = function (d) { return '"' + cut(d.title, 70) + '" (' + String(d.draftedAt || '').slice(0, 10) + ' ' + (d.drafterName || '') + ', ' + (d.status || '') + ')'; }, ok = function (L) { return (L || []).filter(function (d) { return /완료|진행/.test(d.status || ''); }); }, bu = ok(DD[0]).filter(function (d) { return /기안/.test(d.formName || ''); }).sort(function (a, b2) { return (b2.drafterName === my ? 1 : 0) - (a.drafterName === my ? 1 : 0) || String(b2.draftedAt).localeCompare(String(a.draftedAt)); })[0], pr = ok(DD[1])[0], cd = ok(DD[2]);
                if (!DD[0] && !DD[1]) return fin('📝 결재 문서함을 읽지 못해 지난 문서를 확인하지 못했습니다. 그룹웨어 로그인을 확인해 주세요.');
                return fin('📝 **무엇을 하시려는지에 따라 문서가 다릅니다** — ' + qteNm(r) + '\n\n1. **부품·재질·업체를 바꾼다**: E.C.O' + (pr ? '. 지난 문서 ' + ln(pr) : '') + '\n2. **개발팀이 직접 산다**(샘플, 소모품): 기안서 [구매 품의]' + (bu ? '. 지난 문서 ' + ln(bu) : '') + '\n3. **양산 부품 단가만 정한다**: 제목에 그런 우리 결재 문서를 찾지 못했습니다. 구매팀이 올리는지 먼저 물어보세요' + (cd.length ? '\n\n**이 품번이 제목에 든 결재 문서**\n' + cd.slice(0, 3).map(function (d) { return '- ' + (d.formName || '') + ' ' + ln(d); }).join('\n') : '') + '\n\n**미리 모아 둘 것**\n- 견적서: ' + (/첨부/.test(r.src) ? r.src.replace('첨부 ', '') : r.bad[0] || '첨부로 받은 견적서가 없습니다. 업체 견적서를 받으세요') + '\n- 단가와 수량 조건: ' + (i ? qteShow(i) : '아직 읽지 못했습니다') + '\n- 앞 견적과 견준 것 ("지난번보다 올랐어?")\n- 쓰는 제품: ' + (qteUse(c, i && i.code).map(function (u) { return u.no; }).join(', ') || '확인 필요') + '\n\n제목으로만 찾았고, 회사 규정은 앱에 없습니다. 상신은 직접 하셔야 합니다.');
            }
            if (k === 'mail') {
                var e = emails(r.x.se)[0] || '', out = !/@kortek\./.test(e), bd = qteMail(r, c.G.my || '', out), sj = 'RE: ' + String(r.x.sj).replace(/^((re|fw|fwd)\s*:\s*)+/i, ''), aw = awayText({ to: e, who: qteWho(r) }, c.G, Date.now()); if (sj.length > 110) sj = '[단가 확인 요청] ' + qteNm(r); t = '✉️ **' + qteWho(r) + ' 님께 보내실 메일** (아직 보내지 않았습니다)\n\n받는 사람: ' + e + '\n제목: ' + sj + '\n\n' + bd + (aw ? '\n\n✈️ ' + aw : '') + '\n\n우리 목표 단가, 재료비, 판가, 다른 업체 값은 넣지 않았습니다.' + (function (T) { return T.some(function (z) { return z.split('@')[0] === c.G.id; }) ? '' : '\n⚠️ 이 견적은 ' + (T.map(function (z) { return bookName(z); }).filter(Boolean).slice(0, 2).map(function (n) { return n + ' 님'; }).join(', ') || '다른 분') + '께 온 것입니다. 이미 이야기 중일 수 있으니 먼저 여쭤 보세요.'; })(emails(r.x.to));
                var i9 = window._ganttQaHistory.indexOf(b); if (i9 >= 0) window._ganttQaHistory.splice(i9, 1); var d9 = !e || window._tgqaRemote || !window._qaMakeWriteDraft ? null : window._qaMakeWriteDraft('gw_mail_send', { to: e, subject: sj, body: bd }, { steps: [{ rows: [{ email: e }] }], question: '메일 초안' });
                if (d9 && d9.ok && window._ganttQaShowConfirmButtons) { window._ganttQaShowConfirmButtons(t + '\n\n아래 [✅ 발송]을 누르셔야 나갑니다. 보내면 되돌릴 수 없습니다.', [{ label: '✅ 발송', value: '발송', style: 'confirm' }, { label: '취소', value: '쓰기취소', style: 'cancel' }]); SAID = window._ganttQaHistory[window._ganttQaHistory.length - 1]; OURS.push(SAID); if (window._renderGanttQaMessages) window._renderGanttQaMessages(); } else say(t); return end();
            }
        } catch (e9) { c = c || {}; var i8 = window._ganttQaHistory.indexOf(b); if (i8 >= 0) window._ganttQaHistory.splice(i8, 1); say('⚠️ 견적을 읽지 못했습니다 — ' + String(e9 && e9.message || e9).slice(0, 100)); return true; }
        return true;
    }
    /* 🚚 "○○ 늦어진대" (2026-12-31) — 부품이 늦는다는 말을 들었을 때. 간트 업무 낱말만 찾아 보여 주고 어느 생산에 걸리는지 잇지 못했다.
       저장된 부품표에서 그 부품이 든 제품을 찾아 생산 일정과 맞댄다. 들으신 말은 들으신 말로만 적고, 늦는다는 글이 없으면 없다고 한다(AI 0회). 부품 이름의 말은 PWD9(데이터) */
    var LAT9 = null, PWD9 = [[/디\s*[퓨뷰]\s*[저져]|diffuser/i, /DIFF/i, '디퓨저'], [/라벨|label/i, /^LABEL|LABEL>|\/LABEL|라벨/i, '라벨'], [/글라스|글래스|유리|glass/i, /GLASS (CHEM|SEMI)|\/GLASS/i, '유리'], [/패널|panel|LCM/i, /^PANEL|LCM|패널/i, '패널'], [/터치\s*(보드|컨트롤러)|touch\s*c/i, /TOUCH|TSC|CTRL/i, '터치 보드'], [/터치|TSP/i, /TSP/i, '터치'], [/컨버터|converter/i, /PBA-CNV|CONVERTER|CNV/i, '컨버터'], [/AD\s*(보드|BD)|메인\s*보드/i, /PBA-AD/i, 'AD 보드'], [/케이블|하네스|cable|harness/i, /HARNESS|^CABLE>|WIRE/i, '케이블'], [/박스|포장/i, /^BOX|PACK|포장|CARTON/i, '포장'], [/스크류|나사|볼트/i, /SCREW|BOLT/i, '나사'], [/베젤|bezel/i, /BEZEL/i, '베젤'], [/브라켓|브래킷|bracket/i, /BRKT|BRACKET/i, '브라켓'], [/커버|cover/i, /COVER/i, '커버'], [/테이프|tape/i, /TAPE/i, '테이프'], [/어댑터|아답터|파워|adapter/i, /ADAPT|POWER|SMPS/i, '전원'], [/다이\s*캐스팅|캐스팅|casting/i, /DIECAST|CAST/i, '캐스팅'], [/사출/i, /\/MOLD/i, '사출물']];
    /** 순수 함수 — 말에서 부품. { re 부품표에서 찾을 말, nm, code } */
    function latPart(q) { var m = /(?:^|\D)([1-4]\d{5})(?!\d)/.exec(q); if (m) return { code: m[1], nm: m[1] }; var w = PWD9.filter(function (z) { return z[0].test(q); })[0]; return w ? { re: w[1], kr: w[0], nm: w[2] } : null; }
    /** 순수 함수 */
    function latAsk(q, live) {
        q = String(q || '').trim(); if (!q || q.length > 60 || /#G|[:：]/.test(q)) return ''; var lt = /(늦어|늦는|늦을|늦게|지연|밀렸|밀린|밀려|못\s*(들어|온|맞)|안\s*(들어|온|와)|결품)/.test(q);
        if (lt && latPart(q) && !/메일|써\s*줘|[?？]|왜|언제|얼마|있어|목록|업무|이슈|정리|누가|누구|어느|어떤|했던/.test(q) && /(대|다고|래|답니다|네|함|됨|된다|는다|했어|졌어|렸어|돼|야)\s*[.!~]*$/.test(q)) return 'late'; if (!live) return '';
        if (/메일/.test(q) && /(써|작성|만들|초안)/.test(q)) return 'mail'; if (/(누구|누가|어디)\S{0,3}.{0,10}(알려|알릴|말해|전해|물어|연락|보고)/.test(q)) return 'who'; if (/(고객|출하|납기|약속|선적)/.test(q) && /(괜찮|문제|영향|지장|차질|무리|이상\s*(없|있)|지킬|지켜|지키|맞출|맞춰|걸려|걸리|가능|돼|되|될|늦|밀리|밀려|어때|어떻)/.test(q)) return 'ship';
        if (/(\d{1,2})\s*[\/월]\s*(\d{1,2})/.test(q) && /(들어|온대|온다|입고|도착|받|나온)/.test(q)) return 'arr'; return /(어느|어떤|무슨|몇).{0,8}(생산|제품|모델|거)|생산.{0,6}(걸려|괜찮|영향|문제|돼|되)|영향/.test(q) ? 'hit' : '';
    }
    /** 순수 함수 — 부품표 줄에서 그 부품. [{ code, nm, n 한 대에 몇 개, mk 만드는 곳, g }] */
    function latRows(p, rows) { var S = {}; return (rows || []).filter(function (r) { var c = String(r.IDNRK || '').replace(/^0+/, ''); if (!c || S[c]) return false; var ok = p.code ? c === p.code : p.re.test(String(r.OJTXP || '')) || p.re.test(String(r.WGBEZ60 || '')); if (ok) S[c] = 1; return ok; }).map(function (r) { return { code: String(r.IDNRK).replace(/^0+/, ''), nm: String(r.OJTXP || '').replace(/[=,\-\s]+$/, ''), n: parseFloat(r.MENGE) || 0, mk: String(r.MFRPN || ''), g: String(r.WGBEZ60 || '') }; }); }
    /** 순수 함수 — 들어오는 날 arr 을 제품 p 의 날짜와 견준다. p = { D 생산, prep, say 어림, due } */
    function latFit(arr, p, t0) {
        var D = (p.D || []).filter(function (d) { return d.a >= t0; }); if (!D.length) return p.due ? { k: arr <= p.due - 7 * DAY ? 'ok' : 'near', vague: 1, need: p.due } : { k: 'none' }; var need = p.prep && p.prep >= t0 && p.prep <= D[0].a ? p.prep : D[0].a; if (arr < need) return { k: arr >= need - 2 * DAY ? 'near' : 'ok', need: need };
        var L = D.filter(function (d) { return d.a > arr; }); return { k: L.length && L[0] !== D[0] ? 'part' : arr < D[0].a ? 'prep' : 'late', need: need, next: L[0] || null };
    }
    function latDay(p) { return p.D && p.D.length ? p.D.map(pawaRg).join(', ') + (p.prep ? ' · 사전 조립 ' + md(p.prep) : '') : p.say ? p.say + ' 예상, 날짜 미정' : '날짜를 못 찾음'; }
    function latNm(p) { return p.no + (p.name ? ' ' + String(p.name).split(/\s+/).pop() : ''); }
    function latSay(k, o) {
        var H = o.hit, no = o.miss, un = o.un, F = o.arr ? H.map(function (p) { return { p: p, f: latFit(o.arr, p, o.t0) }; }) : [], hd = !H.length ? (un.length ? o.part + ': 어느 제품에 드는지 확인하지 못했습니다' : o.part + ': 부품표에서 찾지 못했습니다') : o.part + ' — 드는 제품은 ' + H.map(latNm).join(', '), soon = no.filter(function (p) { return p.D.length && p.D[0].a <= o.t0 + 10 * DAY; });
        var im = H.map(function (p) { return '- **' + latNm(p) + '** 생산 ' + latDay(p) + '\n' + p.rows.slice(0, 4).map(function (r) { return '   - ' + r.code + ' ' + cut(r.nm, 45) + (r.n ? ' · 한 대에 ' + r.n + (p.qty ? ', ' + p.qty + '대에 ' + Math.round(r.n * p.qty) : '') : '') + (r.mk ? ' · ' + cut(r.mk, 26) : ''); }).join('\n') + (p.rows.length > 4 ? '\n   - 그 밖에 ' + (p.rows.length - 4) + '가지' : ''); }).join('\n'), nt = (no.length ? '\n- 부품표에 없는 제품: ' + no.map(function (p) { return latNm(p) + (p.D.length ? '(생산 ' + pawaRg(p.D[0]) + ')' : ''); }).join(', ') : '') + (un.length ? '\n- 앱에 부품표가 없어 확인하지 못한 제품: ' + un.map(latNm).join(', ') : '') + (o.eco || []).map(function (e) { return '\n- ⚠️ 결재 중인 설계변경 ' + e.no + ' (' + e.chg + ', 지금 ' + e.turn.join(', ') + ' 님 차례)' + (e.add.length ? ': 반영되면 ' + e.add.map(function (p) { return latNm(p) + '(생산 ' + (p.D.length ? pawaRg(p.D[0]) : p.say) + ')'; }).join(', ') + ' 에도 들 수 있습니다' : ': 반영되면 쓰는 품번이 바뀔 수 있습니다'); }).join('');
        var fit = F.map(function (z) { var p = z.p, f = z.f, d = md(o.arr); return '- **' + latNm(p) + '**: ' + (f.k === 'none' ? '생산 날짜를 못 찾아 견주지 못했습니다' : f.vague ? (f.k === 'ok' ? '생산이 ' + p.say + ' 예상이라 ' + d + ' 이면 앞섭니다. 생산 날짜가 아직 정해지지 않아 확정은 아닙니다' : '생산이 ' + p.say + ' 예상이라 빠듯합니다. 정확한 날짜를 물어보셔야 합니다') : f.k === 'ok' ? md(f.need) + ' 보다 앞섭니다' : f.k === 'near' ? md(f.need) + ' 바로 앞이라 빠듯합니다' : f.k === 'prep' ? '사전 조립 ' + md(f.need) + ' 에는 늦고, 생산 ' + pawaRg(p.D[0]) + ' 보다는 앞섭니다' : f.k === 'part' ? pawaRg(p.D[0]) + ' 생산에는 못 씁니다. ' + pawaRg(f.next) + ' 물량부터 쓸 수 있습니다' : '⚠️ ' + pawaRg(p.D[0]) + ' 생산에 늦습니다'); }).join('\n');
        var ml = o.mails.length ? '\n\n**메일에 있는 것**\n' + o.mails.map(function (x) { return '- ' + md(x.t) + ' ' + x.w + ' → ' + x.to + ': "' + x.s + '"'; }).join('\n') : '', say9 = '\n\n' + (o.lateMail ? '늦는다는 글: ' + md(o.lateMail.t) + ' ' + o.lateMail.w + ' "' + o.lateMail.s + '"' : '늦는다는 글은 앱에 없습니다. 들으신 말로만 견줬습니다.');
        if (k === 'arr') return '🚚 **' + o.part + ' — ' + md(o.arr) + ' 에 들어온다면**\n\n' + (fit || '- ' + hd) + nt + '\n\n**확인하실 것**\n- ' + md(o.arr) + ' 이 공장에 도착하는 날인지, 보내는 날인지\n- 한 번에 다 오는지, 나눠 오는지\n\n들으신 날짜로만 견줬습니다. 이어서 "생산운영팀에 알릴 메일 써줘", "고객 출하일은 괜찮아?".';
        if (k === 'ship') {
            var bad = F.filter(function (z) { return z.f.k === 'late' || z.f.k === 'part'; }); return '📦 **' + (!H.length ? '걸리는 제품을 몰라 출하일도 판단하지 못합니다' : bad.length ? '출하일이 밀릴 수 있습니다. 확정하기 전에 생산 일정을 먼저 물어보세요' : o.arr ? '들으신 날짜대로면 부품 때문에 늦을 생산은 안 보입니다' : '들어오는 날을 몰라 아직 말할 수 없습니다') + '**\n\n' + (o.ship.length ? '**걸리는 제품의 출하 약속** (고객 회의록)\n' + o.ship.map(function (s) { return '- ' + md(s.due) + ' ' + s.nm + ' · ' + (s.due >= o.t0 ? Math.round((s.due - o.t0) / DAY) + '일 남음' : '지남') + (s.warn ? ' ⚖️ 부품과 별개로 이미 생산 예정보다 앞섭니다' : ''); }).join('\n') : H.length ? '- ' + H.map(latNm).join(', ') + ' 의 출하 약속은 회의록에서 못 찾았습니다. 영업에 확인하셔야 합니다' : '') + (o.ship2.length ? '\n\n**이 부품이 안 드는 같은 프로젝트 제품의 약속**\n' + o.ship2.map(function (s) { return '- ' + md(s.due) + ' ' + s.nm; }).join('\n') : '') + (fit ? '\n\n**생산과 견주면**\n' + fit : '\n\n"1/20 에 들어온대" 처럼 들어오는 날을 말씀하시면 다시 견줍니다.') + '\n\n고객께는 날짜가 확인된 뒤에 말씀하세요.';
        }
        if (k === 'who') { var hurt = !o.arr ? H.some(function (p) { return p.D.length && p.D[0].a <= o.t0 + 14 * DAY; }) : F.some(function (z) { return z.f.k !== 'ok'; }); return '🙋 **' + (o.ppl.length ? '먼저 ' + o.ppl[0].n + ' 님께 언제 들어오는지 확인하세요' : '부품을 챙기는 분을 메일에서 못 찾았습니다') + '**\n\n' + [o.ppl.map(function (p, i) { return (i ? '- ' : '1. ') + p.n + ' 님 — ' + p.y + (p.off ? ' · ✈️ ' + p.off : ''); }).join('\n'), o.job ? '2. ' + o.job.r + ' 담당 ' + o.job.n + ' 님' + (o.job.off ? ' · ✈️ ' + o.job.off : '') + ' — 대신 쓸 것이 있는지' : '', o.plan ? '3. 생산 일정 ' + o.plan + ' 님(생산운영팀) — ' + (hurt ? '생산에 걸릴 수 있으니 바로 알리세요' : '지금은 생산보다 앞서 급하지 않습니다. 날짜가 밀리면 알리세요') : '', '4. 영업 — 고객 출하일이 걸릴 때만'].filter(Boolean).join('\n') + '\n\n메일에서 이 부품을 이야기한 분과 프로젝트 멤버에서 골랐습니다. "생산운영팀에 알릴 메일 써줘"' + (o.ppl[0] ? ', "' + o.ppl[0].n + ' 님께 물어보는 메일 써줘"' : '') + '.'; }
        if (k === 'hit' && H.length) return '🏭 **' + (H.concat([].concat.apply([], (o.eco || []).map(function (e) { return e.add; }))).some(function (p) { return p.D.length && p.D[0].a <= o.t0 + 10 * DAY; }) ? '열흘 안 생산에 걸릴 수 있습니다' : '열흘 안 생산에는 걸리지 않습니다') + '**\n\n' + H.map(function (p) { return '- 드는 제품: **' + latNm(p) + '** 생산 ' + latDay(p); }).join('\n') + nt + (fit ? '\n\n**' + md(o.arr) + ' 에 들어온다면**\n' + fit : '\n\n들어오는 날을 몰라 걸리는지는 확정할 수 없습니다. "1/20 에 들어온대" 처럼 말씀해 주세요.') + '\n\n저장된 부품표로 봤습니다.';
        return '🚚 **' + hd + '**' + (H.length && soon.length ? '\n' + soon.map(function (p) { return pawaRg(p.D[0]) + ' ' + latNm(p); }).join(', ') + ' 생산에는 안 듭니다' : '') + '\n\n' + (im || '') + (fit ? '\n\n**' + md(o.arr) + ' 에 들어온다면**\n' + fit : '') + (nt ? (im ? '\n' : '') + nt : '') + ml + say9 + '\n\n**아직 모르는 것**: 언제 들어오는지, 이미 들어온 수량, 대신 쓸 것이 있는지\n\n"1/20 에 들어온대" 처럼 말씀하시면 생산과 견줍니다. "누구한테 알려야 해", "고객 출하일은 괜찮아?" 도 됩니다.\n저장된 부품표와 메일만 봤습니다. 부품표는 저장한 뒤 바뀌었을 수 있습니다.';
    }
    function latQ(q) { var z = (window._ganttQaHistory || []).slice(-1)[0]; return latAsk(q, !!(LAT9 && z === LAT9.msg && Date.now() - LAT9.at < 36e5)); }
    async function latGet(q) {
        var got = await Promise.all([todo({ max: 80, ms: 60000 }), window._qaPlanTbl9(), window._qaAwayBook9 ? window._qaAwayBook9(true) : []]), pk = await TODO9.p, G = pk.G, R = (got[1] || {}).R || {}, own9 = myNos(G), W = shipWords(G), kw = {}, t0 = t00(), part = latPart(q); Object.keys(W).forEach(function (w) { if (!W[w].other && W[w].f.length) kw[w] = W[w].f.map(function (f) { return f.replace(/\.json$/, ''); }); });
        var P9 = Object.keys(R).filter(function (n) { return own9[n]; }).map(function (n) { var x = pk.plan.filter(function (z) { return z.no.indexOf(n) >= 0; })[0] || {}; var D = pawaDays(R[n], Date.now()); return { no: n, name: String(R[n].name || '').trim(), f: String(own9[n]).replace(/\.json$/, ''), D: D, say: x.say || '', due: x.due || 0, prep: D.length && x.prep >= t0 && x.prep <= D[0].a ? x.prep : 0, qty: +R[n].n || 0 }; }).filter(function (p) { return p.D.length || p.due >= t0; }), S = pdyPick(normQ9(q).replace(/AD\s*(보드|BD)|LCM|TSP|label|glass|panel|cable/gi, ' '), P9, kw), any = !S.length; if (any) S = P9;
        var bom = {}; (G.S || []).forEach(function (s) { var td = s.open ? window.tabData : s.td, B = (td && td.bomByUnit) || {}; Object.keys(B).forEach(function (u) { var n = String((B[u] || {}).material || '').replace(/^0+/, ''), r = (B[u] || {}).rows || []; if (n && r.length > (bom[n] || []).length) bom[n] = r; }); });
        S.forEach(function (p) { p.rows = bom[p.no] && bom[p.no].length > 20 ? latRows(part, bom[p.no]) : null; }); var hit9 = S.filter(function (p) { return p.rows && p.rows.length; }).sort(function (a, b) { return (a.D[0] ? a.D[0].a : a.due || 9e15) - (b.D[0] ? b.D[0].a : b.due || 9e15); }), miss = any && !hit9.length ? [] : S.filter(function (p) { return p.rows && !p.rows.length; }), eco = [], cg9 = {}, un = S.filter(function (p) { return !p.rows; }), fs = S.map(function (p) { return p.f; }), codes = {}, mk = {}, gr = '';
        pk.C.forEach(function (c) { if (c.ecoO) c.ecoO.D.forEach(function (d) { cg9[d.id] = (d.chg9 || {}).s || ''; }); }); (got[0].items || []).forEach(function (x) { (x.ecos || []).forEach(function (e) { var ch = cg9[e.id] || ''; if (eco.some(function (z) { return z.no === e.no; }) || !(part.kr ? part.kr.test(ch) : ch.indexOf(part.code) >= 0)) return; eco.push({ no: e.no, chg: ch, turn: e.turn || [], nos: S.map(function (p) { return p.no; }).filter(function (n) { return (x.short + ' ' + x.line).indexOf(n) >= 0; }) }); }); });   // 결재 중인 설계변경이 이 부품을 바꾸면 저장된 부품표로 '안 든다' 고 말하지 않는다
        var chN = [].concat.apply([], eco.map(function (z) { return z.nos; })); miss = miss.filter(function (p) { return chN.indexOf(p.no) < 0; });
        hit9.forEach(function (p) { p.rows.forEach(function (r) { codes[r.code] = 1; gr = gr || r.g; (r.mk.match(/[A-Za-z]{4,}|[가-힣]{3,}/g) || []).forEach(function (w) { if (!/^(TECH|CORP|MOLD|INDU|ELEC|QING|DONG|GUAN|SHEN|KOREA|VINA|MASTER)/i.test(w)) mk[w.toLowerCase()] = 1; }); }); }); if (Object.keys(codes).length > 8) mk = {};
        var ws = Object.keys(kw).filter(function (w) { return kw[w].some(function (f) { return fs.indexOf(f) >= 0; }); }), S9 = {}, all = [].concat.apply([], Object.keys(G.T).map(function (k) { return G.T[k]; })), rel9 = hit9.length || part.code ? all.filter(function (x) {
            if (Date.now() - x.t > 45 * DAY || x.t > Date.now() || S9[Math.round(x.t / 6e4)]) return false; var tx = own(x.b), z = (x.sj + ' ' + tx).toLowerCase(), pw = ws.some(function (w) { return z.indexOf(w) >= 0; }) || S.some(function (p) { return z.indexOf(p.no) >= 0; }), ok = Object.keys(codes).concat(part.code || []).some(function (c) { return z.indexOf(c) >= 0; }) || (pw && ((part.kr && part.kr.test(z)) || Object.keys(mk).some(function (w) { return z.indexOf(w) >= 0; }))); if (ok) S9[Math.round(x.t / 6e4)] = 1; return ok;
        }).sort(function (a, b) { return b.t - a.t; }) : [], qt = function (x, re) { var L = own(x.b).split(/(?<=[.!?。])\s+|\s+-\.\s+/).map(function (s) { return s.trim(); }).filter(function (s) { return s.length > 8; }), i = L.findIndex(function (s) { return re.test(s); }); return i >= 0 ? cut(L[i], 120) : cut(String(x.sj).replace(/^((re|fw|fwd)\s*:\s*)+/i, ''), 90); }, who = function (s) { return emails(s).map(function (e) { return bookName(e); }).filter(Boolean); };
        var lm = rel9.filter(function (x) { return !x.mine && /늦어|늦을|지연|밀려|delay/i.test(own(x.b)); })[0], mt = ((G.S || []).filter(function (s) { return String(s.file).replace(/\.json$/, '') === (hit9[0] || S[0] || {}).f; })[0] || {}).meta || {}, jr = /회로|PBA|BD/.test(gr) ? ['HW담당자', '회로'] : /패널|LCM|PANEL/i.test(gr) ? ['LCM담당자', '패널'] : /TSP|터치/i.test(gr) ? ['TSP담당자', '터치'] : ['기구담당자', '기구'], jn = String(mt[jr[0]] || '').split(/\s*[,.]\s*/).filter(Boolean)[0] || '', off = function (n) { var a = (got[2] || []).filter(function (x) { return (bookName(x.e) || x.n) === n && x.a <= t0 + 3 * DAY && x.b >= t0; })[0]; return a ? pawaRg(a) + ' ' + a.w : ''; }, ppl = [], sp = {};
        rel9.forEach(function (x) { if (Date.now() - x.t > 30 * DAY || !/입고|납기|일정|제작|발주|작업|수배|재고|샘플|material|lot/i.test(own(x.b))) return; who(x.to).concat(x.mine ? [] : who(x.se)).forEach(function (n) { if (n === G.my || n === jn || sp[n] || ppl.length > 1 || ppl.some(function (p) { return p.x === x; })) return; sp[n] = 1; ppl.push({ n: n, x: x, off: off(n), y: md(x.t) + ' 글 "' + qt(x, /입고|납기|일정|작업|배송|재고/) + '"' }); }); });
        var pw = pk.plan.filter(function (x) { return S.some(function (p) { return x.no.indexOf(p.no) >= 0; }); })[0], ship = (got[0].items || []).filter(function (x) { return x.kind === 'ship' && fs.indexOf(String(x.f || '').replace(/\.json$/, '')) >= 0; }), hn = hit9.map(function (p) { return p.no; }), isH = function (x) { var pl = (x.raw && x.raw.plan) || x.plan, z = String(x.line || '') + ' ' + x.nm + ' ' + ((pl && pl.no) || []).join(' '); return hn.some(function (n) { return z.indexOf(n) >= 0; }) || (miss.length + un.length === 0) || hit9.some(function (p) { var w = String(p.name).split(/\s+/).pop().toLowerCase(); return w.length > 2 && z.toLowerCase().indexOf(w) >= 0; }); };
        return { G: G, q: q, part: part.nm, hit: hit9, miss: miss, un: un, eco: eco.map(function (z) { return Object.assign(z, { add: S.filter(function (p) { return z.nos.indexOf(p.no) >= 0 && p.rows && !p.rows.length; }) }); }), arr: 0, t0: t0, mails: rel9.slice(0, 3).map(function (x) { return { t: x.t, w: x.mine ? '내가' : x.w, to: who(x.to).slice(0, 2).join(', ') || nmOf(x.to), s: qt(x, /입고|납기|일정|늦|지연|배송/) }; }), lateMail: lm ? { t: lm.t, w: lm.w, s: qt(lm, /늦어|늦을|지연|밀려|delay/i) } : null, ppl: ppl, job: jn ? { r: jr[1], n: jn, off: off(jn) } : null, plan: (pw && pw.w) || '', ship: hit9.length ? ship.filter(isH) : [], ship2: hit9.length ? ship.filter(function (x) { return !isH(x); }) : ship };
    }
    function latMail(o, my, nm, prod) {
        var H = o.hit, F = o.arr ? H.map(function (p) { return { p: p, f: latFit(o.arr, p, o.t0) }; }) : [], pt = H.length ? H[0].rows.slice(0, 4).map(function (r) { return r.code; }).join(', ') : ''; return '안녕하십니까 ' + my + ' 입니다.\n' + hon(nm) + ' !\n' + o.part + (pt && pt !== o.part ? ' (' + pt + (H[0].rows.length > 4 ? ' 외' : '') + ')' : '') + ' 입고가 늦어진다는 말을 들어 ' + (prod ? '미리 알려 드립니다.' : '여쭙습니다.') + '\n\n' + (H.length ? '- 쓰는 제품 : ' + H.map(function (p) { return latNm(p) + ' (생산 ' + latDay(p) + ')'; }).join(', ') + '\n' : '') + (o.eco || []).map(function (e) { return e.add.length ? '- 결재 중인 설계변경으로 추가될 제품 : ' + e.add.map(function (p) { return latNm(p) + ' (생산 ' + latDay(p) + ')'; }).join(', ') + '\n' : ''; }).join('') + '- 들어오는 날 : ' + (o.arr ? md(o.arr) + ' 로 들었습니다. 확정된 날짜는 아닙니다' : '확인 중입니다') + '\n\n' + (prod ? '생산 일정상 늦어도 언제까지 공장에 들어와야 하는지, ' + (F.some(function (z) { return z.f.k !== 'ok'; }) ? '일정이나 순서를 바꿀 수 있는지' : '일정에 영향이 있는지') + ' 알려 주시기 바랍니다.' : '언제 공장에 들어오는지, 나눠서 먼저 받을 수 있는지, 늦어지는 까닭이 무엇인지 알려 주시기 바랍니다.') + '\n수고하십시요.';
    }
    async function lat(q0, k) {
        push('user', q0); var c = LAT9, t = ''; if (k === 'late' || !c) { var b = push('ai', '🚚 부품표와 생산 일정을 맞대는 중…', { pending: true }), er = ''; try { c = await latGet(q0); } catch (e) { c = null; er = String(e && e.message || e).slice(0, 80); } var i9 = window._ganttQaHistory.indexOf(b); if (i9 >= 0) window._ganttQaHistory.splice(i9, 1); if (!c) { say('⚠️ 부품표나 생산 일정을 읽지 못했습니다 — ' + er); return true; } }
        var d = /(\d{1,2})\s*[\/월]\s*(\d{1,2})/.exec(q0), end = function () { c.at = Date.now(); c.msg = SAID; LAT9 = c; return true; }; if (d && (k === 'arr' || k === 'late')) { var y = new Date(c.t0), a = new Date(y.getFullYear(), d[1] - 1, +d[2]); if (c.t0 - a > 60 * DAY) a.setFullYear(y.getFullYear() + 1); c.arr = +a; }
        if (k === 'mail') {
            var bn = bookOf().map(function (b) { return b.name; }).filter(function (n) { return n && n.length > 1 && q0.indexOf(n) >= 0 && n !== c.G.my; }).sort(function (a, b) { return b.length - a.length; })[0], nm = bn || [c.plan].concat(c.ppl.map(function (p) { return p.n; }), c.job ? c.job.n : []).filter(function (n) { return n && q0.indexOf(n) >= 0; })[0], prod = nm ? nm === c.plan : !/물어|확인|구매|업체|담당/.test(q0) || /생산/.test(q0); if (!nm) nm = prod ? c.plan : (c.ppl[0] || {}).n || ''; if (!nm) { say('받으실 분을 메일에서 찾지 못했습니다. "○○ 님께" 처럼 이름을 넣어 말씀해 주세요.'); return end(); }
            var to = mailOf(c.G, nm), sj = (c.hit.length ? c.hit.map(function (p) { return p.no; }).join(', ') + ' ' : '') + c.part + ' 입고 지연 ' + (prod ? '공유 및 생산 일정 확인 요청' : '확인 요청'), bd = latMail(c, c.G.my || '', nm, prod), aw = to ? awayText({ to: to, who: nm }, c.G, Date.now()) : ''; t = '✉️ **' + nm + ' 님께 보내실 메일** (아직 보내지 않았습니다)\n\n받는 사람: ' + (to || '[받는 분]') + '\n제목: ' + sj + '\n\n' + bd + (aw ? '\n\n✈️ ' + aw : '') + (c.lateMail ? '' : '\n\n늦는다는 글은 앱에 없어 들으신 말로 적었습니다. 맞는지 보고 보내세요.');
            var d9 = !to || window._tgqaRemote || !window._qaMakeWriteDraft ? null : window._qaMakeWriteDraft('gw_mail_send', { to: to, subject: sj, body: bd }, { steps: [{ rows: [{ email: to }] }], question: '메일 초안' });
            if (d9 && d9.ok && window._ganttQaShowConfirmButtons) { window._ganttQaShowConfirmButtons(t + '\n\n아래 [✅ 발송]을 누르셔야 나갑니다. 보내면 되돌릴 수 없습니다.', [{ label: '✅ 발송', value: '발송', style: 'confirm' }, { label: '취소', value: '쓰기취소', style: 'cancel' }]); SAID = window._ganttQaHistory[window._ganttQaHistory.length - 1]; OURS.push(SAID); if (window._renderGanttQaMessages) window._renderGanttQaMessages(); } else say(t); return end();
        }
        say(latSay(k, c)); return end();
    }
    /* 🧳 맡긴 일의 이어 묻기(2026-12-31) — "급한 거 하나만" 에 지난 날짜를 두고 뒤의 것을 고르고, "누구한테 물어봐" 에 원문을 못 찾았다고 했다.
       맡긴 분이 그 일로 주고받은 메일에서 물어볼 분을 고르고, 본인이 확인했다고 한 말은 적어 두었다가 돌아오실 때 전할 말에 넣는다(AI 0회) */
    var HND9 = null;
    /** 순수 함수 */
    function hndAsk(q, live) {
        q = String(q || '').trim(); if (!q || q.length > 60) return ''; if (/(오면|오시면|돌아오|복귀)/.test(q) && /(전할|말할|알려\s*줄|알려\s*드릴|보고할|넘길|넘겨|인계|전달할)/.test(q)) return 'back'; if (!live) return '';
        if (/메일/.test(q) && /(써|작성|만들|초안)/.test(q)) return 'mail'; if (/(누구|누가|어디)\S{0,3}\s*(한테|에게|께|에|에다)?\s*.{0,8}(물어|연락|확인|전화|여쭤)/.test(q)) return 'who'; if (/(급한|먼저|우선|제일|가장)/.test(q) && !/[:：]/.test(q)) return 'one'; if (/(남은|안\s*한|아직)\S*\s*.{0,6}(거|것|일|뭐)/.test(q)) return 'left';
        return /(확인|처리|수령|완료|끝)\S{0,2}\s*(했|됐|하였|되었|냈)|받았|(나갔|들어왔|왔)(어|다|습|네|음)|전달했|(출고|출하|입고)\s*(됐|했|되었)/.test(q) && !/[?？]|(했|됐|갔|왔)(나|니|는지)/.test(q) ? 'did' : '';
    }
    /** 순수 함수 — '3/5 또는 3/8' 의 마지막 날 */
    function hndEnd(h) { var y = new Date(h.d), L = String(h.l || '').split(' 또는 ').map(function (s) { var m = /^(\d{1,2})\/(\d{1,2})$/.exec(s.trim()); if (!m) return 0; var a = +new Date(y.getFullYear(), m[1] - 1, +m[2]); return a < h.d - 100 * DAY ? +new Date(y.getFullYear() + 1, m[1] - 1, +m[2]) : a; }); return Math.max.apply(null, [h.d].concat(L)); }
    function hndVerb(s) { return /출고|출하|나갔|나가/.test(s) ? '출고' : /입고|수령|들어|받/.test(s) ? '입고' : ''; }
    /** 순수 함수 — 한 줄에서 메일을 찾을 낱말과 무게. s 는 부탁한 말, n 은 업무명 */
    function hndTok(h) {
        var O = {}, put = function (z, w, src) { z = String(z).toUpperCase().replace(/\s+/g, ''); if (z.length > 1 && !(O[z] && O[z].w >= w)) O[z] = { z: z, w: w, s: src }; }, run9 = function (t, src) {
            (t.toUpperCase().match(/[A-Z0-9]+(?:-[A-Z0-9]+)+|[A-Z]+\d[A-Z0-9]{3,}|\d{6}/g) || []).forEach(function (z) { put(z.replace(/_.*$/, ''), src === 's' ? 4 : 3, src); }); (t.match(/\d{2,4}\s*(?:set|매|대|ea|pcs)(?![a-z])/gi) || []).forEach(function (z) { put('#' + parseInt(z, 10) + (/set|대/i.test(z) ? '(SET|대)' : /매|pcs/i.test(z) ? '(매|PCS)' : '(EA|개)'), 3, src); }); (t.match(/\d{2}(?:\.\d)?\s*["”″]/g) || []).forEach(function (z) { put(parseFloat(z) + '"', 2, src); });
            if (/계정\s*대체/.test(t)) put('계정대체', 3, src); if (/\bAD\s*BD/i.test(t)) put('ADBD', 2, src);
        };
        run9(h.n.join(' '), 'n'); run9(h.s, 's'); var hd = /^([가-힣A-Za-z]{3,12})\s*—/.exec(h.s); if (hd) put(hd[1], 4, 's'); if (hndVerb(h.s)) put(hndVerb(h.s), 1, 'v'); return Object.keys(O).map(function (k) { return O[k]; });
    }
    function hndHit(K, t) { var z = String(t || '').toUpperCase().replace(/[”″]/g, '"').replace(/출하/g, '출고').replace(/수령/g, '입고').replace(/\s+/g, ''), n = 0, sure = 0; K.forEach(function (k) { if (k.z.charAt(0) === '#' ? new RegExp('(^|\\D)' + k.z.slice(1)).test(z) : z.indexOf(k.z) >= 0) { n += k.w; if (k.w >= 3) sure = 1; } }); return sure ? n : 0; }
    /** 순수 함수 — 물어볼 분. M 메일, e 맡긴 분 주소, me 내 아이디, dept 그 업무에 적힌 부서들. [{ to, nm, t, q, by, n }] */
    function hndWho(h, M, e, me, dept, nameOf, ownF, now, deptOf) {
        var K = hndTok(h), P9 = {}; M.forEach(function (x) {
            if (x.mine || now - x.t > 60 * DAY || x.t > now) return; var se = emails(x.se)[0] || '', T = emails(x.to), by = se === e, tx = ownF(x.b), n = hndHit(K, x.sj + ' ' + tx + (by ? ' ' + x.to : '')); if (!n || (!by && T.indexOf(e) < 0) || T.length > 10) return;
            var L = by ? T.filter(function (z) { return z !== e && z.split('@')[0] !== me; }) : [se], raw = by ? String(x.to) : String(x.se) + ' ' + tx.slice(0, 80), D = L.filter(function (z) { var i = String(x.to).toLowerCase().indexOf(z), s = (by ? String(x.to).slice(String(x.to).lastIndexOf(',', i) + 1, i) : raw) + ' ' + ((deptOf && deptOf(z)) || ''); return dept.some(function (d) { return s.indexOf(d) >= 0; }); }); if (!L.length) return; if (D.length) { L = D; n += 4; } if (L.length > 4) return;
            var ot = L.some(function (z) { return !/@kortek\./.test(z); }); if (ot && !K.some(function (k) { return k.w === 4 && /^[가-힣]/.test(k.z) && String(x.to + x.se).indexOf(k.z) >= 0; })) return; if (ot) n += 3;
            var S = tx.split(/(?<=[.!?。])\s+|\n+/).filter(function (s) { return !/^\s*(수신|참조)\s*[:：]|안녕하(세요|십니까)/.test(s) || s.length > 90; }).map(function (s) { return { s: s, n: K.reduce(function (a, k) { return a + (hndHit([Object.assign({}, k, { w: 3 })], s) ? k.w : 0); }, 0) }; }).sort(function (a, b) { return b.n - a.n; })[0], ky = L.slice().sort().join(), v = n, u = n + (by ? 0 : 0.5); if (P9[ky] && (P9[ky].u > u || (P9[ky].u === u && P9[ky].t >= x.t))) return;
            P9[ky] = { to: L, nm: L.map(function (z) { var i = String(x.to).toLowerCase().indexOf(z), s = String(x.to).slice(String(x.to).lastIndexOf(',', i) + 1, i), m = /([가-힣]{2,4})\s*(부장|차장|과장|대리|이사|사장|팀장|주임)/.exec(s); return nameOf(z) || (m ? m[1] + ' ' + m[2] : nmOf(by ? s.replace(/<.*$/, '') : x.se)); }), t: x.t, sj: x.sj, q: S && S.n >= 2 ? cut(S.s, 130) : cut(x.sj, 90), by: by ? 1 : 0, n: v, u: u, out: ot ? 1 : 0 };
        }); return Object.keys(P9).map(function (k) { return P9[k]; }).sort(function (a, b) { return b.n - a.n || b.t - a.t; }).slice(0, 2);
    }
    /** 순수 함수 — 급한 순. 다른 분께 연락하라고 적힌 것(to9)은 뒤로, 날짜가 어림('초')이면 며칠 뒤로 */
    function hndOrder(H, done, t0) { return H.filter(function (h) { return !done[h.i] && h.d; }).map(function (h) { return { h: h, k: (h.to9 && h.toL ? 1e14 : 0) + Math.max(h.d + (/초|중순|말/.test(h.l) ? 9 * DAY : 0), t0 - DAY) }; }).sort(function (a, b) { return a.k - b.k || a.h.i - b.h.i; }).map(function (z) { return z.h; }); }
    /** 순수 함수 — 말한 줄 고르기. 날짜·들어옴/나감·낱말로 맞추고, 같은 업무의 같은 쪽 줄은 함께 */
    function hndPick(q, H, cur) {
        var v = hndVerb(q), m = /(\d{1,2})\s*[\/월]\s*(\d{1,2})/.exec(q), d = m ? (+m[1]) + '/' + (+m[2]) : '', W = (String(q).replace(/(\d{1,2})\s*[\/월]\s*(\d{1,2})\s*일?/, ' ').match(/\d+\s*(?:매|set|대|ea|pcs)|[A-Za-z0-9-]{3,}|\d{2,}|[가-힣]{3,}/gi) || []).map(function (w) { return w.replace(/(은|는|이|가|을|를|도|만)$/, '').toUpperCase(); }).filter(function (w) { return w.length > 1 && !/확인|처리|완료|받았|됐|했|나갔|들어왔|수령|출고|출하|입고|메일|누구|물어|연락/.test(w); }), tx = function (h) { return (h.s + ' ' + h.n.join(' ')).toUpperCase(); };
        var A = H.filter(function (h) { return (!v || hndVerb(h.s) === v || (h.n.length === 1 && hndVerb(h.n[0]) === v)) && (!d || h.l.split(' 또는 ').indexOf(d) >= 0 || new RegExp('(^|\\D)' + d.replace('/', '\\s*[.\\/월]\\s*') + '(?!\\d)').test(h.s)) && W.every(function (w) { return tx(h).indexOf(w) >= 0; }); }); if (!v && !d && !W.length) A = cur ? [cur] : []; if (!A.length) return [];
        var G9 = A.filter(function (h) { return h.d; }).concat(A.filter(function (h) { return !h.d; })), f = G9[0], one = G9.every(function (h) { return h.n.some(function (n) { return f.n.indexOf(n) >= 0; }) && hndVerb(h.s) === hndVerb(f.s); }); if (!one && cur && G9.indexOf(cur) >= 0) { f = cur; one = 1; } return one ? [f].concat(H.filter(function (h) { return h !== f && !h.d && f.n.length === 1 && h.n.length === 1 && h.n[0] === f.n[0] && hndVerb(h.s) === hndVerb(f.s); })) : G9;
    }
    function hndName(h) { return (!helpBare(h.s) ? cut(h.s.replace(/[.\s]+$/, ''), 110) : cut(h.n[0], 60) + ' — ' + cut(h.s.replace(/[.\s]+$/, ''), 70)); }
    function hndNms(w) { return w.nm.map(function (n) { return n + (/[가-힣]\s[가-힣]/.test(n) ? '님' : ' 님'); }).join(', '); }
    function hndQ(q) { var z = (window._ganttQaHistory || []).slice(-1)[0], k = hndAsk(q, !!(HND9 && z === HND9.msg && Date.now() - HND9.at < 36e5)); if (k !== 'back') return k; return HND9 && Date.now() - HND9.at < 36e5 && (q.indexOf(HND9.nm) >= 0 || !hndNm(q)) || hndNm(q) ? k : ''; }
    function hndNm(q) { var H = bookOf().filter(function (b) { return b.name !== b.dept && b.name.length > 1 && String(q).indexOf(b.name) >= 0; }).map(function (b) { return b.name; }); return H.filter(function (n, i) { return H.indexOf(n) === i; }).length === 1 ? H[0] : ''; }
    function hndKey(c, h) { return 'g|' + Math.round(c.x.t / 6e4) + '|' + h.i; }
    function hndDone(c) { var S = mem().seen, O = {}; c.H.forEach(function (h) { var s = S[hndKey(c, h)]; if (s) O[h.i] = s; }); return O; }
    async function hndGet(nm) {
        var G = await gather(function () { }), o = coverOf(G, { a: t00() - 14 * DAY, b: t00() + 45 * DAY }, Date.now()).filter(function (z) { return z.nm === nm && z.R.length; })[0]; if (!o) return null; await helpFill(o.R.map(function (r) { return r.x; })); var r = o.R.filter(function (z) { return z.x.help; })[0]; if (!r) return null; helpTie(r.x.help, o.S, r.x.t); return { nm: nm, e: o.e, o: o, x: r.x, H: r.x.help, G: G, cur: null };
    }
    function hndPeople(c, h) {
        var M = [].concat.apply([], Object.keys(c.G.T).map(function (k) { return c.G.T[k]; })), D = [].concat.apply([], c.H.filter(function (z) { return z.n.length === 1 && h.n.indexOf(z.n[0]) >= 0 && (z === h || hndVerb(z.s) === hndVerb(h.s)); }).map(function (z) { return z.s.match(/[가-힣]+\d?팀|개발\s*\d팀/g) || []; })); return hndWho(h, M, c.e, c.G.id, D, function (z) { return /@kortek\./.test(z) ? bookName(z) : ''; }, own, Date.now(), function (z) { return (bookOf().filter(function (b) { return String(b.email || '').toLowerCase() === z; })[0] || {}).dept; });
    }
    function hndLate(c, h) { var K = hndTok(h).filter(function (k) { return k.s === 's'; }), S = {}; return [].concat.apply([], Object.keys(c.G.T).map(function (k) { return c.G.T[k]; })).filter(function (x) { return x.t > c.x.t && x.t <= Date.now() && emails(x.se)[0] !== c.e && hndHit(K, x.sj + ' ' + own(x.b)) >= 4 && !S[x.t] && (S[x.t] = 1); }).sort(function (a, b) { return b.t - a.t; }).slice(0, 2); }
    function hndMail(c, h, w, my) {
        var v = hndVerb(h.s), wn = c.o.L.filter(function (l) { return l.b >= t00(); })[0]; return '안녕하십니까 ' + (w.out ? '코텍 ' : '') + my + ' 입니다.\n' + w.nm.map(function (n) { return w.out ? n + '님' : hon(n); }).join(', ') + ' !\n' + hon(c.nm) + '이 ' + (wn ? pawaRg(wn) + ' ' + wn.w + '이라 ' : '자리를 비우셔서 ') + '제가 대신 확인하고 있습니다.\n\n- ' + (w.out ? (w.by ? md(w.t) + ' 에 보내드린 "' + cut(w.sj, 70) + '" 건\n- ' : '') + cut(h.s.replace(/^[^—]{2,14}—\s*/, '').replace(/\s*(샘플\s*)?수령\s*부탁\s*드립니다\.?\s*$/, ''), 120) : hndName(h)) + '\n\n' + (v === '출고' ? '나갔는지, 아직이면 언제 나가는지' : v === '입고' ? (w.out ? '일정대로 보내실 수 있는지, 보내셨으면 보내신 날짜를' : '들어왔는지, 아직이면 언제 들어오는지, 들어왔으면 어디서 받으면 되는지') : '어디까지 되었는지') + ' 알려 주시기 바랍니다.\n수고하십시요.';
    }
    async function hnd(q0, k) {
        push('user', q0); var c = HND9, nm = hndNm(q0), t0 = t00(), t = ''; if (!c || (nm && nm !== c.nm) || Date.now() - c.at > 36e5) { var b = push('ai', '🧳 맡긴 일을 찾는 중…', { pending: true }), G2 = null; try { G2 = await hndGet(nm); } catch (e) { G2 = null; } var i9 = window._ganttQaHistory.indexOf(b); if (i9 >= 0) window._ganttQaHistory.splice(i9, 1); if (!G2) { say('🧳 ' + nm + ' 님이 나에게 맡긴 일을 적은 메일을 찾지 못해, 전할 말을 모으지 못했습니다.'); return true; } c = G2; }
        var done = hndDone(c), O = hndOrder(c.H, done, t0), end = function () { c.at = Date.now(); c.msg = SAID; HND9 = c; return true; }, when = function (h) { return h.d ? h.d < t0 && !/초|중순|말/.test(h.l) ? h.l + (hndEnd(h) >= t0 ? ' (' + md(h.d) + ' 은 지났고 ' + md(hndEnd(h)) + ' 이 남았습니다)' : ' (지났습니다)') : h.l + (h.l.split(' 또는 ').indexOf(md(t0)) >= 0 ? ' (오늘)' : '') : ''; };
        if (k === 'one') {
            if (!O.length) { say('✅ 날짜가 적힌 일은 모두 확인하셨다고 적혀 있습니다. "' + c.nm + ' 님 오면 전할 말" 이라고 하시면 정리해 드립니다.'); return end(); } var h = c.cur = O[0], W = hndPeople(c, h), N = O.slice(1, 3), TO = c.H.filter(function (z) { return z.to9 && z.toL && !done[z.i] && z.d && z.d <= h.d + DAY; });
            t = '⏰ **' + when(h) + ' · ' + hndName(h) + '**' + (h.n.length && !helpBare(h.s) ? '\n업무: ' + h.n.map(function (n) { return cut(n, 60); }).join(', ') : '') + (h.to9 && !h.toL ? '\n' + h.to9 : '') + (W[0] ? '\n물어볼 분: ' + hndNms(W[0]) : '') + (N.length ? '\n\n**그다음**\n' + N.map(function (z) { return '- ' + when(z) + ' ' + hndName(z); }).join('\n') : '') + (TO.length ? '\n\n' + TO.map(function (z) { return '- ' + when(z) + ' ' + cut(z.s, 60) + ': ' + z.to9 + '. 그래서 뒤로 뒀습니다'; }).join('\n') : '') + '\n\n첨부에 적힌 날짜 순서입니다. 이어서 "누구한테 물어봐", "물어보는 메일 써줘", "확인했어".'; say(t); return end();
        }
        if (k === 'did') {
            var A = hndPick(q0, c.H.filter(function (h) { return !done[h.i]; }), c.cur), names = A.filter(function (h) { return h.d; }).length > 1; if (!A.length) { say('어느 일인지 못 알아들었습니다. 이렇게 말씀해 주세요.\n' + O.slice(0, 4).map(function (h) { return '- "' + h.l + ' ' + (hndVerb(h.s) || cut(h.s, 20)) + ' 확인했어": ' + hndName(h); }).join('\n')); return end(); }
            if (names && !(c.cur && A[0] === c.cur)) { say('둘 이상이 맞습니다. 어느 것인가요?\n' + A.filter(function (h) { return h.d; }).map(function (h) { return '- ' + h.l + ' ' + hndName(h); }).join('\n')); return end(); }
            await edit(function (d) { A.forEach(function (h) { d.seen[hndKey(c, h)] = { at: Date.now(), how: 'read', kind: 'cover', sj: cut(c.nm + ' 님이 맡긴 일 확인 — ' + h.s, 80), note: cut(q0, 100) }; }); }); c.cur = A[0]; done = hndDone(c); O = hndOrder(c.H, done, t0); var m9 = /(\d{1,2})\s*[\/월]\s*(\d{1,2})/.exec(q0), early = m9 && A[0].l.indexOf((+m9[1]) + '/' + (+m9[2])) >= 0 && (function (d) { return +d > t0 && d - t0 < 60 * DAY; })(new Date(new Date(t0).getFullYear(), m9[1] - 1, +m9[2]));
            t = '✅ **적어 뒀습니다** — ' + hndName(A[0]) + (A.length > 1 ? ' (같은 일을 적은 줄 ' + (A.length - 1) + '개도 함께)' : '') + (early ? '\n아직 그날이 아닙니다. 일정만 확인하신 것이면 당일에 실제로 되었는지 한 번 더 보세요.' : '') + (O.length ? '\n\n**남은 것 가운데 가장 급한 것**\n- ' + when(O[0]) + ' ' + hndName(O[0]) + (O[0].to9 ? ' (' + O[0].to9 + ')' : '') : '\n\n날짜가 적힌 일은 다 확인하셨습니다.') + '\n\n' + c.nm + ' 님이 돌아오시면 전할 말에 넣겠습니다. 메일은 보내지 않았습니다.'; say(t); return end();
        }
        if (k === 'mail' && nm === c.nm) {
            var U9 = (c.cur && !done[c.cur.i] ? [c.cur] : []).concat(O.filter(function (h) { return h !== c.cur && h.to9; })).slice(0, 4); if (!U9.length) U9 = O.slice(0, 2); if (!U9.length) { say('남은 일이 없어 여쭐 글을 만들지 않았습니다.'); return end(); }
            var to8 = mailOf(c.G, c.nm) || c.e, W8 = hndPeople(c, U9[0])[0], w8 = c.o.L.filter(function (l) { return l.a <= Date.now() && l.b >= t0; })[0]; say('🧳 ' + (w8 ? c.nm + ' 님은 ' + pawaRg(w8) + ' ' + w8.w + '입니다. 그동안 연락이 되시는지는 앱이 모릅니다.' : c.nm + ' 님께 여쭐 글입니다.') + (W8 ? ' 급하면 ' + hndNms(W8) + '께 먼저 물어보실 수 있습니다("' + hndNms(W8) + '께 메일 써줘").' : ''));
            return draft9((HND9 = c), to8, '[확인 요청] 맡겨 주신 일', '안녕하십니까 ' + (c.G.my || '') + ' 입니다.\n' + hon(c.nm) + ' !\n' + md(c.x.t) + ' 맡겨 주신 일 가운데 확인이 필요해 여쭙습니다.\n\n' + U9.map(function (h, i) { return (i + 1) + '. ' + h.l + ' ' + hndName(h) + '\n   ' + (h.to9 ? '메일마다 적힌 분이 달라 제가 하면 되는지' : '어디까지 되었는지, 누구께 확인하면 되는지'); }).join('\n') + '\n\n위 내용 회신 부탁드립니다.\n수고하십시요.', c.nm + ' 님께 여쭐');
        }
        if (k === 'who' || k === 'mail') {
            var P9 = hndPick(q0.replace(/물어보는|물어볼|물어봐\S*|메일|써\s*줘|누구\S*|그거|그건|해야|해$/g, ' '), c.H, c.cur), h2 = P9[0] || c.cur || O[0], W2 = h2 ? hndPeople(c, h2) : []; c.cur = h2; if (!h2) { say('남은 일이 없습니다.'); return end(); }
            if (k === 'who' || !W2.length) {
                var L2 = hndLate(c, h2); t = '🙋 **' + hndName(h2) + '**\n\n' + (h2.to9 ? '- 먼저 볼 것: ' + h2.to9 + '\n' : '') + (W2.length ? W2.map(function (w, i) { return (i ? '- 그다음 ' : '- **') + hndNms(w) + (i ? '' : '**') + ' — ' + md(w.t) + (w.by ? ' ' + c.nm + ' 님이 이분께 쓴 글: "' : ' 이분이 ' + c.nm + ' 님께 쓴 글: "') + w.q + '"' + (function (a) { return a ? ' · ✈️ ' + a : ''; })(awayText({ to: w.to.join(', '), who: w.nm.join(', ') }, c.G, Date.now())); }).join('\n') : '- 이 일로 ' + c.nm + ' 님이 주고받은 메일을 찾지 못했습니다. 누구께 물을지는 ' + c.nm + ' 님께 확인하셔야 합니다') + '\n\n' + (L2.length ? '**맡긴 뒤에 나온 글**\n' + L2.map(function (x) { return '- ' + md(x.t) + ' ' + (bookName(emails(x.se)[0]) || nmOf(x.w)) + ': "' + cut(x.sj, 80) + '"'; }).join('\n') : '맡긴 뒤에 이 일로 온 글은 못 찾았습니다.') + '\n\n담당으로 정해 적어 둔 것은 아니고 메일에서 이 일로 이야기한 분입니다.' + (W2.length ? ' "물어보는 메일 써줘" 라고 하시면 초안을 만듭니다.' : ''); say(t); return end();
            }
            var w0 = W2.filter(function (w) { return w.nm.some(function (n) { return q0.indexOf(n) >= 0; }); })[0] || W2[0], my = c.G.my || '', to = w0.to.join(', '), sj = '[확인 요청] ' + (w0.out ? hndVerb(h2.s) + ' 일정 확인' : cut(h2.n[0], 60)), bd = hndMail(c, h2, w0, my), aw = awayText({ to: to, who: w0.nm.join(', ') }, c.G, Date.now());
            t = '✉️ **' + hndNms(w0) + '께 보내실 메일** (아직 보내지 않았습니다)\n\n받는 사람: ' + to + '\n제목: ' + sj + '\n\n' + bd + (aw ? '\n\n✈️ ' + aw : '') + (h2.d && h2.d <= t0 + DAY ? '\n\n날짜가 코앞이라 전화가 더 빠릅니다.' : '') + (h2.to9 ? '\n\n' + h2.to9 + '. 그분께 먼저 확인하시면 메일이 필요 없을 수 있습니다.' : '');
            var d9 = window._tgqaRemote || !window._qaMakeWriteDraft ? null : window._qaMakeWriteDraft('gw_mail_send', { to: to, subject: sj, body: bd }, { steps: [{ rows: w0.to.map(function (e) { return { email: e }; }) }], question: '메일 초안' });
            if (d9 && d9.ok && window._ganttQaShowConfirmButtons) { window._ganttQaShowConfirmButtons(t + '\n\n아래 [✅ 발송]을 누르셔야 나갑니다. 보내면 되돌릴 수 없습니다.', [{ label: '✅ 발송', value: '발송', style: 'confirm' }, { label: '취소', value: '쓰기취소', style: 'cancel' }]); SAID = window._ganttQaHistory[window._ganttQaHistory.length - 1]; OURS.push(SAID); if (window._renderGanttQaMessages) window._renderGanttQaMessages(); } else say(t); return end();
        }
        var U = {}, D2 = c.H.filter(function (h) { return done[h.i] && !U[h.n.join() + done[h.i].note] && (U[h.n.join() + done[h.i].note] = 1); }), L3 = O.concat(c.H.filter(function (h) { return !done[h.i] && !h.d; })), bk = c.o.L.filter(function (l) { return l.b >= t0; }).slice(-1)[0], bd9 = bk ? bk.b + DAY : 0; while (bd9 && off9(bd9)) bd9 += DAY; if (bd9) bd9 = +new Date(new Date(bd9).toDateString());
        t = '🧳 **' + (k === 'left' ? c.nm + ' 님이 맡긴 일 가운데 남은 것' : c.nm + ' 님이 돌아오시면 전할 말') + '**' + (bd9 ? ' · ' + md(bd9) + ' 부터 출근 예정' : '') + (k === 'left' ? '' : D2.length ? '\n\n**확인하신 것**\n' + D2.map(function (h) { return '- ' + hndName(h) + '\n   - ' + md(done[h.i].at) + ' 하신 말씀: "' + (done[h.i].note || '확인함') + '"'; }).join('\n') : '\n\n확인하셨다고 말씀하신 것은 아직 없습니다.') + (L3.length ? '\n\n**' + (k === 'left' ? '남은 것' : '되었는지 아직 모르는 것') + '**\n' + L3.map(function (h) { var x = hndLate(c, h)[0]; return '- ' + (h.d ? when(h) + ' ' : '') + hndName(h) + (h.to9 ? '\n   - ' + h.to9 : '') + (x ? '\n   - 맡긴 뒤 글: ' + md(x.t) + ' ' + (bookName(emails(x.se)[0]) || nmOf(x.w)) + ' "' + cut(x.sj, 70) + '"' : ''); }).join('\n') : '\n\n남은 것은 없습니다.') + '\n\n직접 하신 말씀과 메일만 봤습니다. 확인하시면 "받았어", "나갔어" 앞에 날짜나 물건 이름을 붙여 말씀해 주세요. 여기에 적어 둡니다.'; say(t); return end();
    }
    /* 🏭 생산하는 날에 하는 말(2026-12-31) — "시작했어" 에 몇 달 뒤 단계를, "현장에서 연락 온 거" 에 다른 고객의 옛 메일을, "불량 누구한테" 에 불량 메일을 많이 쓴 순서를 냈다.
       예정은 예정이라고 적고, 시작·불량은 글이 있을 때만 말한다. 그대로 가도 되는지는 정해 주지 않고 볼 것을 낸다(AI 0회) */
    var PDY9 = null, PJOB9 = [['기구담당자', '기구'], ['HW담당자', '회로'], ['FW담당자', '펌웨어'], ['LCM담당자', '패널'], ['TSP담당자', '터치']], PSYM9 = [[/빛샘|얼룩|휘도|어둡|깜빡|플리커|화면|패널|암점|휘점|잔상/, ['패널', '회로']], [/터치/, ['터치', '회로']], [/라벨|나사|조립|간섭|커버|갭|찍힘|스크래치|도장|유리/, ['기구']], [/부팅|신호|EDID|펌웨어|OSD|전원|켜지/i, ['회로', '펌웨어']]];
    /** 순수 함수 */
    function pdyAsk(q, live) {
        q = String(q || '').trim(); if (!q || q.length > 50 || /메일|써\s*줘|작성|초안|#G|[:：]/.test(q)) return ''; if (/생산|투입/.test(q) && /(시작|개시)\S{0,2}\s*(했|됐|한\s*거|하)|들어갔|돌아가고|돌고\s*있|만들고\s*있/.test(q) && !/언제|며칠|일정|기준|조건|하려면|전에/.test(q)) return 'start'; if (!live) return '';
        if (/(현장|비나|VINA|공장|생산)/i.test(q) && /연락|소식|글|말/.test(q) && /있|왔|온/.test(q) && !/누구/.test(q)) return 'news'; if (/불량|문제|이상|이슈/.test(q) && /누구|누가|어디|연락/.test(q)) return 'bad'; if (/고객/.test(q) && /뭐라|어떻게|말|알려/.test(q)) return 'cust';
        return /(그대로|예정대로|계획대로|계속)\S*\s*(가|해|진행|생산|만들)\S*\s*(돼|되|괜찮|될)/.test(q) || /(가도|진행해도|시작해도|만들어도)\s*(돼|되|괜찮|될)/.test(q) ? 'go' : '';
    }
    function pdyQ(q) { var z = (window._ganttQaHistory || []).slice(-1)[0]; return pdyAsk(q, !!(PDY9 && z === PDY9.msg && Date.now() - PDY9.at < 36e5)); }
    /** 순수 함수 — 물음에서 제품 고르기. P=[{no, name, f, D}], kw = { 낱말: [파일] } */
    function pdyPick(q, P, kw) {
        var N = String(q).match(/5\d{5}/g) || [], U = String(q).toUpperCase().match(/[A-Z][A-Z0-9]{1,}/g) || [], a = P.filter(function (p) { return N.indexOf(p.no) >= 0; }); if (a.length) return a; var tk = function (p) { return String(p.name).toUpperCase().split(/[^A-Z0-9]+/).concat(/TOPPER/i.test(p.name) ? ['TPR'] : []); }, F = [].concat.apply([], U.map(function (w) { return kw[w.toLowerCase()] || []; })), b = F.length ? P.filter(function (p) { return F.indexOf(p.f) >= 0; }) : [], c = (b.length ? b : P).filter(function (p) { return U.some(function (w) { return w.length > 2 && !kw[w.toLowerCase()] && tk(p).indexOf(w) >= 0; }); }); return c.length ? c : b;
    }
    /** 순수 함수 — o = { t0, P, eco:[{no, turn, chg}], site:[글], news:[{t, w, s}], st 시작 글, plan, jobs:[{r, n, off}], ship:[글], same } */
    function pdySay(k, o, q) {
        var nm = function (p) { return p.no + (p.name ? ' ' + (String(p.name).split(/\s+/).pop()) : ''); }, on = o.P.filter(function (p) { return p.D.some(function (d) { return d.a <= o.t0 && d.b >= o.t0; }); }), nx = o.P.filter(function (p) { return on.indexOf(p) < 0 && p.D.length; }).sort(function (a, b) { return a.D[0].a - b.D[0].a; }), dl = function (p) { return '- ' + p.no + ' ' + p.name + ': ' + p.D.map(pawaRg).join(', ') + (p.note ? ' (' + p.note + ')' : ''); }, eco = o.eco.length ? '\n\n⚠️ **문서함에서 아직 결재 중인 설계변경 ' + o.eco.length + '건**\n' + o.eco.map(function (e) { return '- ' + e.no + (e.chg ? ' ' + e.chg : '') + ' — 지금 ' + e.turn.join(', ') + ' 님 차례'; }).join('\n') : '', ask = '\n\n**확인할 분**\n' + (o.site.length ? '- 현장에 출장 가 계신 분: ' + o.site.join(', ') + '\n' : '') + (o.plan ? '- 생산 일정: ' + o.plan + ' 님' : ''), no = '\n\n앱은 메일과 결재만 봅니다. 전화, 메신저, 공장 시스템은 모릅니다.';
        if (k === 'start') return '🏭 **' + (o.st ? '시작했다는 글이 있습니다**\n- ' + md(o.st.t) + ' ' + o.st.w + ': "' + o.st.s + '"' : (on.length ? '오늘 생산 예정은 ' + on.map(nm).join(', ') + ' 입니다. 시작했다는 글은 못 찾았습니다**' : '오늘 생산 예정인 제품은 없습니다' + (nx.length ? '. 가장 가까운 것은 ' + nm(nx[0]) + ' ' + pawaRg(nx[0].D[0]) : '') + '**')) + '\n\n**일정표에 적힌 예정**\n' + on.concat(nx).map(dl).join('\n') + eco + (o.eco.length && on.length ? '\n결재가 끝나기 전에 시작했는지도 같이 물어보세요.' : '') + ask + no + '\n이어서 "현장에서 연락 온 거 있어", "불량 나왔다는데 누구한테 연락해", "내일 것 그대로 가도 돼".';
        if (k === 'news') return '📨 **' + (o.news.length ? md(o.from) + ' 부터 이 제품과 현장에서 온 글 ' + o.news.length + '통**\n\n' + o.news.slice(0, 8).map(function (x) { return '- ' + md(x.t) + ' ' + x.w + ': "' + x.s + '"'; }).join('\n') + (o.news.length > 8 ? '\n- 그 밖에 ' + (o.news.length - 8) + '통' : '') : md(o.from) + ' 부터 이 제품이나 현장에서 온 글은 없습니다**') + '\n\n찾아본 글: 제품 ' + o.P.map(nm).join(', ') + (o.site.length ? ', 보낸 분 ' + o.site.map(function (s) { return s.replace(/\(.*/, ''); }).join(', ') : '') + ask + no;
        if (k === 'bad') {
            var S = [].concat.apply([], PSYM9.filter(function (s) { return s[0].test(q); }).map(function (s) { return s[1]; })), J = S.length ? o.jobs.filter(function (j) { return S.indexOf(j.r) >= 0; }) : o.jobs, G9 = {}; J.forEach(function (j) { (G9[j.r] = G9[j.r] || []).push(j.n + ' 님' + (j.off ? '(✈️ ' + j.off + ')' : '')); });
            return '🚨 **' + (o.site.length ? '먼저 현장에 계신 ' + o.site[0] + '께 연락하세요' : o.plan ? '먼저 생산 일정을 맡은 ' + o.plan + ' 님께 연락하세요' : '현장에 계신 분을 메일에서 못 찾았습니다') + '**\n불량이 나왔다는 글은 ' + (o.news.some(function (x) { return /불량|이상|NG|문제/.test(x.s); }) ? '온 글에 있습니다. "현장에서 연락 온 거" 로 보세요.' : '앱에 없습니다. 들으신 말부터 확인하셔야 합니다.') + '\n\n1. **물어볼 것**: 몇 대 가운데 몇 대인지, 증상과 사진, 제품 번호, 지금도 만들고 있는지' + (o.site.length > 1 ? '\n   - 현장에 계신 다른 분: ' + o.site.slice(1).join(', ') : '') + '\n2. **증상에 맞는 담당**' + (S.length ? '' : ' (증상을 말씀하시면 좁혀 드립니다)') + '\n' + (Object.keys(G9).map(function (r) { return '   - ' + r + ': ' + G9[r].join(', '); }).join('\n') || '   - 프로젝트에 적힌 담당자가 없습니다') + (o.plan ? '\n3. **멈출지, 일정을 바꿀지**: ' + o.plan + ' 님' : '') + '\n\n담당은 프로젝트 멤버에 적힌 분입니다. 멈출지는 앱이 정하지 않습니다.' + (o.eco.length ? ' 아직 결재 중인 설계변경(' + o.eco.map(function (e) { return (e.chg || e.no); }).join(', ') + ')과 관계있는지도 같이 보세요.' : '');
        }
        return '🤝 **아직 고객께 먼저 말씀하실 단계가 아닙니다.** 앱에서 확인된 불량이 없습니다\n\n**먼저 정하실 것**\n1. 증상과 몇 대인지\n2. 고객께 말한 출하일이 지켜지는지' + (o.ship.length ? '\n' + o.ship.map(function (s) { return '   - ' + s; }).join('\n') : ' (회의록에서 이 제품의 가까운 출하일을 못 찾았습니다)') + '\n3. 알린다면 누가 알릴지(영업과 먼저)\n\n**고객이 먼저 물으면**\n> We are checking the status and will update you once it is confirmed.\n\n원인 짐작, 공급사, 결재 중인 것, 사내 생산 날짜는 말씀하지 마세요. 출하일이 바뀌면 "출하일 1/20 로 정해졌어" 처럼 말씀해 주시면 알릴 일로 적어 둡니다.';
    }
    async function pdy(q0, k) {
        var pv = PDY9 && Date.now() - PDY9.at < 36e5 ? PDY9 : null, t0 = t00(), off = function () { }, t = '';
        if (k !== 'go' && k !== 'data') { push('user', q0); var b = push('ai', '🏭 생산 일정과 온 글을 보는 중…', { pending: true }); off = function () { var i = window._ganttQaHistory.indexOf(b); if (i >= 0) window._ganttQaHistory.splice(i, 1); }; }
        try {
            var got = await Promise.all([todo({ max: 80, ms: 60000 }), window._qaPlanTbl9(), window._qaAwayBook9 ? window._qaAwayBook9(true) : []]), pk = await TODO9.p, G = pk.G, I = got[0].items || [], TB = got[1] || {}, R = TB.R || {}, own9 = myNos(G), W = shipWords(G), kw = {}; Object.keys(W).forEach(function (w) { if (!W[w].other && W[w].f.length) kw[w] = W[w].f.map(function (f) { return f.replace(/\.json$/, ''); }); });
            var P9 = Object.keys(R).filter(function (n) { return own9[n]; }).map(function (n) { var D = pawaDays(R[n], Date.now()); return { no: n, name: String(R[n].name || '').trim(), f: String(own9[n]).replace(/\.json$/, ''), D: D, note: /대\s*(먼저|이어서)/.test(R[n].note || '') ? R[n].note : '', w: R[n].w || TB.w || '', home: /본사/.test(R[n].note || '') }; }).filter(function (p) { return p.D.length; }), S = pdyPick(q0, P9, kwMore(G, kw)), nm9 = S.length; if (k === 'data') pv = null; if (!S.length && pv) S = P9.filter(function (p) { return pv.nos.indexOf(p.no) >= 0; });
            if (!S.length) S = P9.filter(function (p) { return p.D[0].a <= t0 + 7 * DAY; }); if (!S.length && k === 'data') return null; if (!S.length) { off(); if (k === 'go') push('user', q0); say('🏭 앞으로 일주일 안에 생산할 내 제품을 일정 메일에서 못 찾았습니다.'); return true; }
            if (k === 'go') {
                var pn = pdyPick(q0, S, kw)[0] ? pdyPick(q0, S, kw) : S.filter(function (p) { return p.D[0].a > t0; }).sort(function (x, y) { return x.D[0].a - y.D[0].a; }), g = (pn.length ? pn : S)[0], H = window._ganttQaHistory, n0 = H.length, was = S.concat(P9).filter(function (p) { return p.no !== g.no && p.f === g.f && p.D[0].a <= t0; })[0]; if (!await befAns(g.no + ' 생산 전에 뭐가 끝나야 해')) { push('user', q0); say('🏭 ' + g.no + ' 생산 전에 볼 것을 모으지 못했습니다. 그대로 가도 되는지는 앱이 정할 수 없습니다.'); return true; }
                H.slice(n0).forEach(function (m) { if (m.role === 'user') m.text = q0; }); SAID.text = '✋ **그대로 가도 되는지는 앱이 정하지 않습니다.** ' + g.no + ' ' + g.name + ' 생산 예정은 ' + pawaRg(g.D[0]) + ' 입니다. 가기 전에 아래를 보세요.' + (was ? '\n- 먼저 만드는 ' + was.no + ' 에서 나온 문제가 있으면, 같은 문제가 ' + g.no + ' 에도 있는지부터 확인하세요.' : '') + '\n\n' + SAID.text; if (window._renderGanttQaMessages) window._renderGanttQaMessages(); PDY9 = { at: Date.now(), msg: SAID, nos: S.map(function (p) { return p.no; }) }; return true;
            }
            var bk = (got[2] || []).map(function (x) { return Object.assign({}, x, { nm: bookName(x.e) || x.n }); }), here = function (x) { return x.a <= t0 + DAY - 1 && x.b >= t0; }, st9 = pawaCut(S, bk, String(G.id || '').split('@')[0] + '@kortek.co.kr').filter(function (z) { return z.site && here(z.x); }), all = [].concat.apply([], Object.keys(G.T).map(function (x) { return G.T[x]; })), fs = S.map(function (p) { return p.f; }), ws = Object.keys(kw).filter(function (w) { return kw[w].some(function (f) { return fs.indexOf(f) >= 0; }); }), own = function (b) { return String(b || '').split(/\n\s*From\s*:|-{3,}\s*Original/)[0].replace(/\s+/g, ' ').trim(); };
            var rel9 = function (x) { var z = ' ' + (x.sj + ' ' + own(x.b)).toLowerCase() + ' '; return S.some(function (p) { return z.indexOf(p.no) >= 0; }) || ws.some(function (w) { var i = z.indexOf(w); return i > 0 && !/[a-z0-9]/.test(z.charAt(i - 1)) && !/[a-z0-9]/.test(z.charAt(i + w.length)); }); }, from = t0 - DAY; while (off9(from)) from -= DAY; from = +new Date(new Date(from).toDateString());
            var NW = all.filter(function (x) { return !x.mine && x.t >= from && !/완료\s*예정일이\s*D/.test(String(x.b).slice(0, 400)) && (rel9(x) || st9.some(function (z) { return emails(x.se)[0] === z.e; })); }).sort(function (a, b) { return b.t - a.t; }), qt = function (x) { var o = didTxt(own(x.b), G.my).s; return cut(String(x.sj).replace(/^\s*((re|fw|fwd)\s*:\s*)+/i, '').replace(/\s+/g, ' '), 60) + (o ? ' — ' + cut(o, 120) : ''); }, sm = all.filter(function (x) { return !x.mine && x.t >= t0 && rel9(x) && /(생산|투입|조립)\s*(을|를)?\s*(시작|개시|착수|투입)\s*(했|하였|합니다|완료)/.test(own(x.b)); })[0];
            var ec = [].concat.apply([], I.filter(function (x) { return x.ecos && S.some(function (p) { return (x.short + x.line).indexOf(p.no) >= 0; }); }).map(function (x) { return x.ecos; })), cg = {}; pk.C.forEach(function (c) { if (c.ecoO) c.ecoO.D.forEach(function (d) { cg[d.id] = (d.chg9 || {}).s || ''; }); }); var mt = ((G.S || []).filter(function (s) { return fs.indexOf(String(s.file).replace(/\.json$/, '')) >= 0; })[0] || {}).meta || {}, jobs = [], sj9 = {}; PJOB9.forEach(function (j) { String(mt[j[0]] || '').split(/\s*[,.]\s*/).filter(Boolean).slice(0, 3).forEach(function (n) { if (sj9[j[1] + n]) return; sj9[j[1] + n] = 1; var a = bk.filter(function (x) { return x.nm === n && here(x); })[0]; jobs.push({ r: j[1], n: n, off: a ? pawaRg(a) + ' ' + a.w : '' }); }); });
            var pw = pk.plan.filter(function (x) { return S.some(function (p) { return x.no.indexOf(p.no) >= 0; }); })[0]; off();
            var o9 = { t0: t0, G: G, my: G.my || '', named: nm9 > 0, P: S, eco: ec.map(function (e) { return { no: e.no, turn: e.turn || [], chg: cg[e.id] || '' }; }), site: st9.map(function (z) { return z.nm + ' 님(' + pawaRg(z.x) + ' 출장)'; }), news: NW.map(function (x) { return { t: x.t, w: x.w, s: qt(x) }; }), from: from, st: sm ? { t: sm.t, w: sm.w, s: qt(sm) } : null, plan: (pw && pw.w) || '', jobs: jobs, ship: I.filter(function (x) { return x.kind === 'ship' && x.due >= t0 && fs.indexOf(String(x.f || '').replace(/\.json$/, '')) >= 0; }).slice(0, 3).map(function (x) { return md(x.due) + ' ' + x.nm + (x.warn ? ' ⚖️ 생산 예정과 어긋남' : ''); }) }; if (k === 'data') return o9; t = pdySay(k, o9, q0);
        } catch (e) { if (k === 'data') throw e; off(); t = '⚠️ 생산 일정을 읽지 못했습니다 — ' + String(e && e.message || e).slice(0, 80); }
        say(t); PDY9 = { at: Date.now(), msg: SAID, nos: (S || []).map(function (p) { return p.no; }) }; return true;
    }
    /* 📊 자료 요청을 끝까지 — "○○ 자료 우리가 뭐 내야 해" → "안 낸 분" → "내 것 초안" → "빠진 숫자" → "언제까지 뭘"(2026-12-31).
       "안 낸 분" 에 일일보고 안 쓴 사람을 내고, 지난 발표자료가 있는데 일정 자료가 없다고 했다. js/149 가 지난 자료와 견준 글에서만 읽는다(AI 0회).
       모르는 날짜는 빈칸으로 두고 누가 아는지 적는다 */
    var DEQ9 = null;
    function deqW(q) { var h = String(q || '').split(/자료/)[0]; return /자료/.test(q) ? (h.match(/[A-Za-z][A-Za-z0-9]{2,}|[가-힣]{2,}/g) || []).filter(function (w) { return !/^(우리|우리가|우리는|내가|제가|이번|다음|지금|혹시|그럼|발표|개발\S*)$/.test(w); }) : []; }
    /** 순수 함수 */
    function deqAsk(q, live, own) {
        q = String(q || '').trim(); if (!q || q.length > 50 || /\d{6}|#G/.test(q)) return ''; if (!live && !own) return '';
        if (/(안|못)\s*(낸|냈|내신|한|준|보낸|답한|답하신)|답(이)?\s*없는|미제출/.test(q) && /누구|누가|사람|분/.test(q) && !/메일|재촉|독촉/.test(q)) return 'miss'; if (live && !/고객/.test(q)) { if (/메일|글/.test(q) && /써|작성|만들|초안/.test(q)) return /회신|영업|요청(한|하신)|답장/.test(q) ? 'rep' : 'mail'; if (/모였|모인|모여|다\s*(왔|받았|들어왔)|취합\s*(됐|됬|상황|현황)/.test(q)) return 'got'; if (/누구|누가|어느\s*분|어디\S*/.test(q) && /받|물어|여쭤|달라|알아|아는/.test(q)) return 'who'; } if (/메일|님/.test(q)) return '';
        if (own && /뭐|무엇|뭘|어떤/.test(q) && /내야|내면|낼|제출|준비해야|해야/.test(q)) return 'what'; if (!live) return '';
        if (/(빠진|빈|모르는|없는|못\s*채운|비어)\S*\s*(숫자|날짜|칸|값|것|거)|빈칸/.test(q)) return 'num'; if (/(내|제)\s*(것|거|제품|몫)/.test(q) && /초안|써|적어|작성|정리/.test(q) || /^초안\s*(써|작성)/.test(q)) return 'draft'; return /언제까지|끝내려면|일정|계획|순서/.test(q) && /뭘|뭐|해야|짜|세워/.test(q) ? 'plan' : '';
    }
    function deqLive() { var z = (window._ganttQaHistory || []).slice(-1)[0], t = z && z.role !== 'user' ? String(z.text || '') : ''; if (DEQ9 && (z === DEQ9.msg || (DEQ9.ml && OURS.indexOf(z) >= 0)) && Date.now() - DEQ9.at < 36e5) return DEQ9.q; var m = /^🔖 📊 \*\*([^\n]*?)\*\*/.exec(t); return m && /\*\*우리 몫\*\*/.test(t) ? (/"(.+? 자료 준비해줘)"/.exec(deckTip(m[1])) || [])[1] || '' : ''; }
    function deqQ(q) { if (deckMailQ(q)) return null; var lv = deqLive(), W = deqW(q), own = ''; if (W.length) { try { own = window._deckPrep && window._deckPrep(W.join(' ') + ' 자료 준비해줘') ? W.join(' ') + ' 자료 준비해줘' : ''; } catch (e) { own = ''; } if (!own) return null; } var k = deqAsk(q, !!lv, !!own); if (!k && lv && !own && DEQ9 && DEQ9.mine) { var s9 = deqSet(normQ9(q), DEQ9.mine, Date.now()) || deqSet(q, DEQ9.mine, Date.now()); if (s9) return { k: 'set', s: s9, q: lv }; } if (k === 'mail' && lv && DEQ9 && /^(draft|set)$/.test(DEQ9.k) && !/받을|한\s*통|각각/.test(q)) k = 'rep'; return k ? { k: k, q: own || lv } : null; }
    /** 순수 함수 — js/149 의 글 → { due, to, by, days, items: [{ n, co, pg, rows, list }], ans: [이름] } */
    function deqRead(t) {
        t = String(t || ''); var g = function (re) { return (re.exec(t) || [])[1] || ''; }, R = { due: g(/\*\*기한은 (\d+\/\d+)/), to: g(/기한은 \d+\/\d+, (\S+?)에 회신/), by: g(/요청한 분: (.+?) 님/), days: g(/\n- 일정: ([^\n]+)/), items: [], ans: [] }, my = g(/\*\*우리 몫\*\*: ([^\n]+)/); g(/온 답: ([^\n]+)/).replace(/([가-힣]{2,4}) 님\((\d+\/\d+)\) "([^"]*)"/g, function (z, n, d, x) { R.ans.push({ n: n, d: d, x: x }); });
        my.split(' / ').filter(Boolean).forEach(function (s) { var m = /^(.*?)(?: \(([^()]*·[^()]*)\))?$/.exec(s), n = m[1], i = t.indexOf('\n**' + n + '** ('), o = { n: n, co: m[2] || '', pg: '', rows: [], list: [], sub: [] }; R.items.push(o); if (i < 0) return; var b = t.slice(i + 1).split(/\n\n(?=\*\*)/)[0]; o.pg = (/\*\* \((.+?쪽)\)/.exec(b) || [])[1] || '';
            var sb = b.split(/제출 표시만/)[1]; if (sb) sb.split('\n').forEach(function (l) { var y = /^· (.+?): (.+)$/.exec(l); if (y) y[2].split(/,\s+/).forEach(function (w) { o.sub.push({ tp: y[1], n: w.trim() }); }); }); b.split('\n').forEach(function (l) { if (/^- .+?: /.test(l)) { var k = l.indexOf(': '); o.list.push({ n: l.slice(2, k), x: l.slice(k + 2) }); } if (!/^\| /.test(l) || /^\| 제품 \|/.test(l)) return; var c = l.split('|').map(function (z) { return z.trim(); }); o.rows.push({ n: c[1], ms: c[2].split(' · ').map(function (z) { var y = /^(.*?) ('\d\d\.\d+|건너뜀)$/.exec(z); return y ? { n: y[1], d: y[2] } : null; }).filter(Boolean), pm: c[3], c: c.slice(4).join(' ') }); }); }); return R;
    }
    /** 순수 함수 — 한 제품에서 새로 적을 칸 [{ n, old, k: act 실제 날짜 | new 새 날짜 | chk 그대로인지 }] */
    function deqGap(r, now) {
        var A = ((/(?:^|· )([^·—]*?) 실제 날짜로/.exec(r.c) || [])[1] || '').split(/\s*,\s*/).filter(Boolean), e = r.ms[r.ms.length - 1]; if (now) A = r.ms.slice(0, -1).filter(function (m) { var y = /^'(\d\d)\.(\d+)$/.exec(m.d), z = y ? +new Date(2000 + +y[1], +y[2], 1) : 0; return A.indexOf(m.n) >= 0 || z && z <= now && z > now - 160 * DAY; }).map(function (m) { return m.n; }); var old = function (n) { return (r.ms.filter(function (m) { return m.n === n; })[0] || {}).d || ''; }, O = A.map(function (n) { return { n: n, old: old(n), k: 'act' }; });
        if (e) { var k = /보다 늦음/.test(r.c) ? 'new' : /때가 지/.test(r.c) ? 'act' : /예정이 없음/.test(r.c) ? 'chk' : ''; if (k) O.push({ n: e.n, old: e.d, k: k }); } return O;
    }
    /** 제품 이름 → 맡은 분. 인치와 낱말이 다 맞는 프로젝트가 하나일 때만 */
    function deqPm(n, S) { var i = (/(\d+(?:\.\d+)?)\s*["”]/.exec(n) || [])[1], W = (String(n).toLowerCase().match(/[a-z][a-z0-9]{2,}/g) || []).filter(function (w) { return !/^(main|topper|display|ideck|qtr|digital|wheel)$/.test(w); }); if (!i || !W.length) return ''; var L = (S || []).filter(function (s) { var f = String(s.file).toLowerCase(); return new RegExp('(^|[^\\d.])0*' + i.replace('.', '\\.') + '(\\.0)?(?![\\d.]*\\d)').test(f) && W.every(function (w) { return f.indexOf(w) >= 0; }); }), P9 = L.map(function (s) { return String((s.meta || {})['프로젝트담당자'] || '').trim(); }).filter(function (p, k, a) { return p && a.indexOf(p) === k; }); return P9.length === 1 ? P9[0] : ''; }
    /** 순수 함수 — o = { my, miss: [이름], trip, days: [근무일], sent(r, 칸) → 출하 안내 메일 글, pm(제품) } */
    function deqSay(k, R, o) {
        var sch = R.items.filter(function (i) { return i.rows.length; }), rows = [].concat.apply([], sch.map(function (i) { return i.rows; })), lst = [].concat.apply([], R.items.map(function (i) { return i.list.map(function (l) { return { n: l.n, x: l.x, it: i.n, pm: o.pm(l.n) }; }); })), mine = rows.filter(function (r) { return r.pm === o.my; }), ml = lst.filter(function (l) { return l.pm === o.my; }), an = function (n) { return R.ans.filter(function (a) { return a.n === n; })[0]; }, who = R.by ? R.by + ' 님' : '요청하신 분', src = '\n\n요청 메일과 지난 발표자료, 온 답에서 읽었습니다.';
        var by = {}, add = function (p, s) { (by[p] = by[p] || []).push(s); }; rows.forEach(function (r) { if (r.pm !== o.my && (!an(r.pm) || /때가 지/.test(r.c))) add(/^(모름|\?)$/.test(r.pm) ? '?' : r.pm, r.n); }); lst.forEach(function (l) { if (l.pm !== o.my && !an(l.pm)) add(l.pm || '?', l.n); }); var N = Object.keys(by).filter(function (p) { return p !== '?'; }), kd = { act: '실제 날짜', 'new': '새 날짜', chk: '그대로인지' };
        if (k === 'what') return '📊 **' + (R.due ? R.due + ' 까지 ' : '') + who + (R.to ? '(' + R.to + ')' : '') + '께 낼 것 ' + R.items.length + '가지**\n\n' + R.items.map(function (i, x) { return (x + 1) + '. **' + i.n + '**' + (i.co ? ' (' + i.co + ' 같이)' : '') + (i.pg ? ' — 지난 자료 ' + i.pg : ' — 지난 자료에서 쪽을 못 찾음') + (i.rows.length ? ', 제품 ' + i.rows.length + '개. 내 것: ' + (i.rows.filter(function (r) { return r.pm === o.my; }).map(function (r) { return r.n; }).join(', ') || '없음') : i.list.length ? ', 상태를 고칠 제품 ' + i.list.length + '개. 내 것: ' + (i.list.filter(function (l) { return o.pm(l.n) === o.my; }).map(function (l) { return l.n; }).join(', ') || '못 찾음') : ''); }).join('\n') + (o.more ? '\n' + (R.items.length + 1) + '. 그 밖에 이야기할 주요 이슈가 있으면 같이 적기' : '') + (R.days ? '\n\n📅 ' + R.days : '') + '\n\n이어서 "아직 안 낸 분 누구야", "내 것 초안", "빠진 숫자", "언제까지 뭘 해야 해" 라고 하세요. 제품마다 지난번 날짜는 "' + o.q + '" 에 있습니다.' + src;
        if (k === 'miss') return '📊 **우리 팀에서 답이 온 분: ' + (R.ans.map(function (a) { return a.n + ' 님(' + a.d + ')'; }).join(', ') || '없음') + '**' + (R.ans.length ? '\n' + R.ans.map(function (a) { return '- ' + a.n + ' 님: "' + a.x + '"'; }).join('\n') : '') + '\n\n**지난 자료에 맡은 제품이 있는데 새 날짜를 못 받은 분**\n' + (N.map(function (p) { return '- ' + p + ' 님: ' + by[p].join(', ') + (an(p) ? ' (답은 왔지만 지난번 날짜가 이미 지난 제품)' : ''); }).join('\n') || '- 못 찾음') + (mine.length + ml.length ? '\n- 본인: ' + mine.concat(ml).map(function (r) { return r.n; }).join(', ') : '') + (by['?'] ? '\n- 맡은 분을 앱에서 못 찾은 제품: ' + by['?'].join(', ') : '') + (o.miss.filter(function (n) { return N.indexOf(n) < 0; }).length ? '\n\n답은 없지만 지난 자료에서 맡은 제품을 못 찾은 분: ' + o.miss.filter(function (n) { return N.indexOf(n) < 0; }).join(', ') + '. 고칠 것이 없어 답하지 않으셨을 수 있습니다.' : '') + (o.trip ? '\n\n✈️ ' + o.trip : '') + '\n\n메일로 온 답만 셉니다. 말로 하셨거나 영업에 바로 보내신 것은 모릅니다.';
        if (k === 'draft') return '📊 **내 것 초안** — 모르는 날짜는 빈칸으로 두었습니다\n\n' + mine.map(function (r) { var G9 = deqGap(r, o.now); return '**' + r.n + '**\n' + r.ms.map(function (m) { var g = G9.filter(function (z) { return z.n === m.n; })[0], h = g && o.sent(r, g); return '- ' + m.n + ': ' + (g && g.k !== 'chk' ? '[' + kd[g.k] + '] (지난번 ' + g.old + (h ? ', ' + h : '') + ')' : m.d + (g ? ' [그대로인지 확인]' : '')); }).join('\n') + (/공장 (생산 예정|일정표)/.test(r.c) ? '\n- 참고: ' + r.c.split(' · ')[0].replace(/\*\*/g, '') : ''); }).join('\n\n') + (ml.length ? '\n\n' + ml.map(function (l) { return '**' + l.n + '** (' + l.it + ')\n- 지난번: ' + l.x + '\n- 지금: [보냈는지, 결과]'; }).join('\n\n') : '') + (mine.length + ml.length ? '' : '지난 자료에서 내 제품을 못 찾았습니다.') + '\n\n공장 생산 예정이 고객 자료의 양산 시작과 같은 뜻인지는 확인하고 적으세요. 지난번 날짜가 맞는지는 다시 보지 않았습니다.' + (rows.some(function (r) { return deqGap(r, o.now).some(function (g) { return o.sent(r, g); }); }) ? ' 출하 안내 메일의 날짜는 참고로만 적었습니다.' : '');
        if (k === 'num') { var gl = function (r) { return deqGap(r, o.now).map(function (g) { return g.n + ' ' + kd[g.k] + ' (지난번 ' + g.old + ')'; }).join(', '); }, M9 = mine.filter(function (r) { return deqGap(r, o.now).length; }), H = {}; rows.filter(function (r) { return r.pm !== o.my && deqGap(r, o.now).length; }).forEach(function (r) { var p = /^(모름|\?)$/.test(r.pm) ? '맡은 분 모름' : r.pm + ' 님'; (H[p] = H[p] || []).push(r.n + ' — ' + gl(r)); });
            return '📊 **빠진 날짜와 상태**\n\n**내가 채울 것**\n' + (M9.map(function (r) { return '- ' + r.n + ' — ' + gl(r); }).concat(ml.map(function (l) { return '- ' + l.n + ' — 지난번 "' + l.x + '" 의 결과' + ((o.news || {})[l.n] ? '. ' + deqNw(o.news[l.n]) : ''); })).join('\n') || '- 없음') + '\n\n**받아야 할 것**\n' + (Object.keys(H).map(function (p) { return '- ' + p + ': ' + H[p].join(' / '); }).concat((function () { var L = lst.filter(function (l) { return l.pm !== o.my; }); var Y = L.filter(function (l) { return (o.news || {})[l.n]; }), Z = L.filter(function (l) { return Y.indexOf(l) < 0; }); return (Z.length ? ['- ' + Z[0].it + ' 의 지금 상태: ' + Z.map(function (l) { return l.n + (l.pm ? '(' + l.pm + ')' : ''); }).join(', ')] : []).concat(Y.length ? ['\n**이미 메일에 적힌 소식**\n' + deqNwL(Y.map(function (l) { return { n: l.n, news: o.news[l.n] }; }))] : []); })()).join('\n') || '- 없음') + '\n\n앱에서 확인되지 않은 것이라 채워 넣지 않았습니다.'; }
        var D = o.days, n = D.length, w = wd9; if (!R.due) return '📊 요청 메일에서 기한을 못 찾아 날짜를 나누지 못했습니다.'; if (!n) return '📊 기한 ' + R.due + ' 이 지났습니다. ' + who + '께 언제까지 낼 수 있는지 먼저 알리세요.'; var last = D[n - 1], chk = D[Math.max(0, n - 2)], got = D[Math.max(0, n - 3)], P1 = [], pu = function (d, s) { var z = P1.filter(function (x) { return x.d === d; })[0]; if (z) z.s.push(s); else P1.push({ d: d, s: [s] }); };
        pu(D[0], (N.length ? N.map(function (p) { return p + ' 님'; }).join(', ') + '께 ' + w(got) + ' 까지 날짜를 달라고 부탁' : '못 받은 날짜가 있는지 확인') + (by['?'] ? ', 맡은 분을 모르는 제품은 누가 채울지 정하기' : '')); if (mine.length + ml.length) pu(D[Math.min(1, Math.max(0, n - 3))], '내 제품 ' + (mine.length + ml.length) + '개 빈칸 채우기'); pu(got, '답 받기 마감, 안 온 것은 전화로'); pu(chk, '하나로 합치고 앞뒤 날짜 맞는지 확인'); pu(last, who + '께 회신 (기한)');
        P1.sort(function (a, b) { return a.d - b.d; }); return '📊 **' + R.due + ' 까지 근무일 ' + n + '일** — 이렇게 나누시면 됩니다(제안)\n\n' + P1.map(function (x) { return '- **' + w(x.d) + '** ' + x.s.join(' · '); }).join('\n') + (o.trip ? '\n\n✈️ ' + o.trip + '. 고칠 것이 있는지는 메일로 일찍 물어보세요.' : '') + (R.days ? '\n\n그 뒤 일정: ' + R.days : '') + '\n\n주말과 공휴일은 뺐습니다. 부탁 메일은 "' + o.q.replace(/ 준비해줘$/, '') + ' 답 안 한 사람한테 메일 써줘" 라고 하시면 초안을 만듭니다.';
    }
    /* 자료 준비 이어 묻기 2(2026-12-31) — "누구한테 받아야 돼" 부터 일반 AI 로 새고, "한 통씩 메일 써줘" 에 전혀 다른 건을 골랐다.
       이미 온 메일에 적힌 소식은 다시 묻지 않게 원문을 붙이고, 받을 분마다 근거를 적는다(AI 0회) */
    /** 줄임말이면 글자 차례로 맞춘다 — PT 는 PotTery. 이름을 코드에 적지 않는다 */
    function deqTk(n) { return (String(n).match(/[A-Za-z][A-Za-z0-9]+/g) || []).filter(function (w) { return !/^(main|display|qtr|topper)$/i.test(w); }).map(function (w) { return /^[A-Z]{2,3}$/.test(w) ? new RegExp('\\b' + w[0] + '[a-z]*' + w.slice(1).split('').join('[a-z]*') + '[a-z]*\\b', 'i') : new RegExp('\\b' + w, 'i'); }); }
    var DST9 = /전달|발송|보냈|완료|승인|접수|도착|변경|연기|shipp|sent\b|approv|complete|deliver|arrived/i;
    // 물음으로 끝나는 글은 소식이 아니다 · 옮긴 글은 인사·서명 앞에서 끊는다
    var DAK9 = /확인\s*(을\s*)?(요청|부탁)|어떻게\s*되|알려\s*(주|달)|문의\s*드|회신\s*(부탁|바랍)|궁금|\?/, DSG9 = /\s(?:감사합니다|고맙습니다|이상입니다|수고하십|Thank you|Many Thanks|Best regards)|㈜|\(주\)|\s[EMTF]\.\s|[\w.]+@[\w.]+|(?:[가-힣]\s){2}[가-힣]\s/;
    function deqCl(s) { var m = DSG9.exec(s); return m && m.index > 12 ? s.slice(0, m.index).trim() : s; }
    /** 지금 상태로 써도 되는 소식인가 — 그 뒤를 묻는 글이 있거나 한 달이 넘었으면 아니다 */
    function deqFresh(w, now) { return !!w && w.t > 0 && !w.ask && now - w.t <= 30 * DAY; }
    function ym9(t) { var d = new Date(t); return "'" + String(d.getFullYear()).slice(2) + '.' + (d.getMonth() + 1); }
    /* 고객 승인 칸이 빈 제품과 실제 출고일(2026-12-31) — Topper 만의 출하 글로 제품 전체의 날짜를 적었다. 고객 회의록의 실제 출고(ATD) → 출하 안내 → 의뢰서의 (출고완료) 순서로 본다 */
    /** 순수 함수 — 부품 갈래(re)의 승인 글. 승인했다는 글 { t, se, s, us } 과 기다린다는 글을 따로 */
    function deqApr(X, re, isUs) {
        var O = { ok: null, wait: null, cu: null }, seen = {}; X.slice().sort(function (a, b) { return a.t - b.t; }).forEach(function (x) { var b = own(x.b); if (!/승인|approv/i.test(b)) return; b.split(/[다요]\.\s|[.!]\s+(?=[A-Z가-힣0-9])|\s(?=\d\.\s)/).forEach(function (s) { s = s.replace(/\s+/g, ' ').trim(); if (s.length < 8) return; var h9 = re.test(s), k = s.replace(/[^가-힣A-Za-z]/g, '').slice(0, 50), o = { t: x.t, se: String((isUs(x.se) || {}).name || x.nm || x.se || '').replace(/[<(].*$/, '').replace(/"/g, '').trim(), s: cut(deqCl(s).replace(/[.\s]*\d$/, ''), 170) }; if (/승인을?\s*(기다|대기)|승인\s*대기|awaiting approval/i.test(s) && (h9 || re.test(x.sj || ''))) { O.wait = o; return; } if (!h9 || DAK9.test(s) || !/승인\s*(이\s*)?(완료|났|받)|\bapproved\b|\bwe approve\b/i.test(s)) return; if (isUs(x.se)) { if (!seen[k]) { seen[k] = 1; O.ok = o; } } else O.cu = o; }); }); return O;
    }
    /** 순수 함수 — 메일에 한 칸씩 적힌 제품 표 [{ m, ready, ok }] · 머리글에 "고객 승인" 이 있을 때만 */
    function deqTab(b) { var L = String(b || '').split(/\r?\n/).map(function (s) { return s.trim(); }).filter(Boolean), h = L.map(function (s) { return /^고객\s*승인$/.test(s); }).lastIndexOf(true), O = []; if (h < 0) return O; for (var i = h + 3; i < L.length; i++) if (/^5\d{5}$/.test(L[i])) { var e = L.length; for (var j = i + 1; j < L.length; j++) if (/^5\d{5}$/.test(L[j])) { e = j - 2; break; } var c = L.slice(i + 1, e), fw = c.map(function (s) { return /^v[\d.]+\s*->/.test(s); }).lastIndexOf(true), rd = c.filter(function (s) { return /완료/.test(s) && /\d/.test(s) && !/^O\b/.test(s); })[0] || ''; O.push({ m: L[i - 2], ready: rd.replace(/\s*\(.*$/, ''), ok: fw >= 0 && /^O\b/.test(c[fw + 1] || '') ? c[fw + 1] : '' }); } return O; }
    function deqTabHit(n, T) { var i = (/(\d+(?:\.\d+)?)/.exec(String(n).replace(/[A-Z]+\d+\w*/g, ' ')) || [])[1], w = deqTk(n); if (!i || !w.length) return null; var L = T.filter(function (r) { return new RegExp('(^|[^\\d.])' + i.replace('.', '\\.') + '\\s*["”]').test(r.m); }).map(function (r) { return { r: r, k: w.filter(function (x) { return x.test(r.m); }).length }; }).filter(function (x) { return x.k > 0; }).sort(function (a, b) { return b.k - a.k; }); return L.length ? L[0].r : null; }
    /** 의뢰서 제목이 이 제품 것인가 — 인치와 이름(또는 첫 글자+인치)이 맞을 때만 */
    function deqDocHit(n, ti) { var i = (/(\d+(?:\.\d+)?)/.exec(n) || [])[1], w = (/[A-Za-z]{3,}/.exec(n) || [''])[0]; if (!i || !w) return false; var e = i.replace('.', '\\.'); return new RegExp('\\b' + w[0] + e + '(?![\\d.]*\\d)', 'i').test(ti) || (new RegExp('\\b' + w, 'i').test(ti) && new RegExp('(^|[^\\d.])' + e + '(?!\\.?\\d)').test(ti)); }
    /** 순수 함수 — 의뢰서 본문에서 { done, req } */
    function deqDoc(tx) { tx = String(tx || '').replace(/\s+/g, ' '); var z = (/출고\s*요청일(.{0,90})/.exec(tx) || [])[1] || '', d = /(\d{4}-\d{2}-\d{2})\s*\(\s*출고\s*완료/.exec(z), r = /(\d{4}-\d{2}-\d{2})/.exec(z), f = function (s) { return s ? +new Date(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)) : 0; }; return { done: f(d && d[1]), req: f(r && r[1]) }; }
    /** 순수 함수 — 고객 회의록의 제품 부분에서 그 시제품의 실제 출고(ATD). 가장 이른 것 */
    function deqAtd(seg, st, t) { var O = null, re = new RegExp('(?:Proto|PROTO)\\s*' + st.slice(-1) + '(?=\\s*[:(\\-]?\\s*\\d)', 'g'), m; seg = String(seg || '').replace(/\s+/g, ' '); while ((m = re.exec(seg))) { var z = seg.slice(m.index, m.index + 320), nx = z.slice(6).search(/(?:Proto|PROTO)\s*[A-Z](?![a-z]|T[DA])/); if (nx >= 0) z = z.slice(0, nx + 6); var a = /([^,.:]{0,60}):?\s*ATD\s*KTK\s*(\d{1,2})\/(\d{1,2})/i.exec(z); if (!a) continue; var y = new Date(t), d = new Date(y.getFullYear(), a[2] - 1, +a[3]); if (d - t > 20 * DAY) d.setFullYear(d.getFullYear() - 1); if (!O || d < O.d) O = { d: +d, s: a[0].trim() }; } return O; }
    /** 순수 함수 — 승인 칸이 빈 제품을 부품 갈래마다 한 줄로 */
    function deqSub(L, o) { var K = {}; L.forEach(function (z) { (K[z.tp] = K[z.tp] || []).push(z.n); }); return Object.keys(K).map(function (tp) { var a = (o.apr || {})[tp] || {}, q = function (w) { return md(w.t) + ' ' + w.se + ' 메일 "' + w.s + '"'; }; return '- ' + tp + ' ' + K[tp].length + '개: ' + K[tp].join(', ') + (a.cu ? '\n  · 고객이 쓴 글: ' + q(a.cu) : '') + (a.ok ? '\n  · 우리 쪽에서 전한 글: ' + q(a.ok) + '. 제품 이름이 하나씩 적혀 있지 않으면 모두 포함인지 확인하세요' : '') + (!a.cu && !a.ok ? '\n  · 승인했다는 글은 못 찾았습니다' : '') + (a.wait && (!a.ok || a.wait.t > a.ok.t) && !a.cu ? '\n  · ' + q(a.wait) : ''); }).join('\n'); }
    /** 순수 함수 — 초안의 한 칸 { v 값, by: user|mail|same|'' , src, old, k } */
    function deqVal(r, m, g, o) {
        var u = (o.val || {})[r.n + '|' + m.n]; if (u) return { v: u, by: 'user', src: '말씀하신 값', old: m.d, k: g ? g.k : '' }; if (!g) return { v: m.d, by: 'same', src: '', old: m.d, k: '' }; var e = o.ev ? o.ev(r, g) : null; if (e && e.v && g.k !== 'chk') return { v: e.v, by: 'mail', src: e.src, nt: e.nt || '', old: m.d, k: g.k }; return { v: g.k === 'chk' ? m.d : '', by: '', src: (e && e.hint) || '', old: m.d, k: g.k };
    }
    /** 순수 함수 — "셔플러 4.3 설계 고정은 26.10으로" → { p, m, v } · 상태만 적는 줄은 { p, tx }. M = { rows, list } */
    function deqSet(q, M, now) {
        q = String(q || '').trim(); if (!q || q.length > 80 || /\?|메일|누구|초안/.test(q)) return null; var sc = function (n) { var i = (/(\d+(?:\.\d+)?)/.exec(n) || [])[1] || '', w = deqTk(n).filter(function (r) { return r.test(q); }).length; return w * 2 + (i && new RegExp('(^|[^\\d.])' + i.replace('.', '\\.') + '(?![\\d])').test(q) ? 1 : 0); }, all = M.rows.map(function (r) { return { r: r, s: sc(r.n) }; }).concat(M.list.map(function (l) { return { l: l, s: sc(l.n) }; })).sort(function (a, b) { return b.s - a.s; });
        if (!all.length || all[0].s < 1 || (all[1] && all[1].s === all[0].s)) return null; var h = all[0], z = q; if (h.l) { var tx = q.replace(/^.*?(?:은|는|이|가|상태는?|:)\s+/, '').replace(/(으로|로)?\s*(적어|바꿔|고쳐|넣어)\s*줘[.!]*$/, '').replace(/(이야|야|이래|래)[.!]*$/, '').trim().split(/\s+/).filter(function (w, i) { return i || !deqTk(h.l.n).some(function (r) { return r.test(w); }); }).join(' '); return tx && tx !== q && /\d|보냈|승인|예정|대기|완료|취소/.test(tx) ? { p: h.l.n, tx: tx } : null; }
        var A = [[/design\s*fix|설계|디자인\s*(픽스|확정|고정)|도면\s*(고정|확정)/i, /design/i], [/proto\s*a|프로토\s*(a|에이)/i, /proto a/i], [/proto\s*b|프로토\s*(b|비)/i, /proto b/i], [/\bMP\b|양산|생산|엠피/i, /^mp/i], [/project\s*start|프로젝트\s*시작/i, /^project/i]].filter(function (a) { return a[0].test(q); }), ms = A.length === 1 ? h.r.ms.filter(function (m) { return A[0][1].test(m.n); })[0] : null; if (!ms) return null;
        if (/그대로|맞아|안\s*바뀌/.test(q)) return { p: h.r.n, m: ms.n, v: ms.d }; var i9 = (/(\d+(?:\.\d+)?)/.exec(h.r.n) || [])[1]; if (i9) z = z.replace(new RegExp('(^|[^\\d.])' + i9.replace('.', '\\.') + '(?!\\d)'), '$1 '); var d = /(?:20)?'?(2\d)\s*(?:[.\/-]|년)\s*(1[0-2]|0?[1-9])(?!\d)/.exec(z), y, mo; if (d) { y = +d[1]; mo = +d[2]; } else { d = /(1[0-2]|0?[1-9])\s*월/.exec(z); if (!d) return null; mo = +d[1]; var n0 = new Date(now), b = [-1, 0, 1].map(function (k) { return new Date(n0.getFullYear() + k, mo - 1, 1); }).sort(function (a, c) { return Math.abs(a - now) - Math.abs(c - now); })[0]; y = b.getFullYear() % 100; } return { p: h.r.n, m: ms.n, v: "'" + y + '.' + mo };
    }
    function deqMine(R, o) { return { rows: [].concat.apply([], R.items.map(function (i) { return i.rows.map(function (r) { return Object.assign({ it: i.n }, r); }); })).filter(function (r) { return r.pm === o.my; }), list: [].concat.apply([], R.items.map(function (i) { return i.list.map(function (l) { return Object.assign({ it: i.n }, l); }); })).filter(function (l) { return o.pm(l.n) === o.my; }) }; }
    /** 순수 함수 — 내 것 초안. 메일에서 읽은 값은 근거와 함께, 모르면 비운다 */
    function deqDraft(R, o) {
        var M = deqMine(R, o), nb = 0, nm = 0, L = M.rows.map(function (r) { var G9 = deqGap(r, o.now); return '**' + r.n + '**\n' + r.ms.map(function (m) { var g = G9.filter(function (z) { return z.n === m.n; })[0], x = deqVal(r, m, g, o); if (x.by === 'mail') nm++; if (!x.by) nb++; return '- ' + m.n + ': ' + (x.by === 'user' ? '**' + x.v + '** ✍️ 말씀하신 값 (지난번 ' + x.old + ')' : x.by === 'mail' ? '**' + x.v + '** ' + (x.v === x.old ? '맞음' : '⚠️ 지난 자료(' + x.old + ')와 다름') + ' ← ' + x.src : x.by === 'same' ? x.v + (function () { var e = o.ev && /^proto/i.test(m.n) && /\d/.test(m.d) ? o.ev(r, m) : null; return !e ? '' : e.v ? (e.v === m.d ? ' 맞음 ← ' : ' ⚠️ 다름(' + e.v + ') ← ') + e.src : e.hint ? ' · ' + e.hint : ''; })() : x.k === 'chk' ? x.v + ' [그대로인지 확인]' : '[실제 날짜] (지난번 ' + x.old + ')' + (x.src ? ' · 참고: ' + x.src : '')); }).join('\n'); });
        var T = M.list.map(function (l) { var u = (o.val || {})[l.n], w = (o.news || {})[l.n]; if (!u && !w) nb++; if (!u && w) nm++; return '**' + l.n + '** (' + l.it + ')\n- 지난번: ' + l.x + '\n- 지금: ' + (u ? '**' + u + '** ✍️ 말씀하신 값' : w ? deqNw(w) + (deqFresh(w, o.now) ? '' : ' (그 뒤는 모름)') : '[보냈는지, 결과]'); });
        return '📊 **내 것 초안**' + (L.length + T.length ? ' — 메일과 의뢰서에서 찾은 값 ' + nm + '개, 아직 모르는 칸 ' + nb + '개\n\n' + L.concat(T).join('\n\n') + '\n\n찾은 값은 맞는지 보고 쓰세요. 공장 생산 예정이 고객 자료의 양산 시작과 같은 뜻인지도 확인하세요. 앱의 마일스톤 표에 적힌 실제 날짜는 앞뒤가 맞지 않는 것이 있어 쓰지 않았습니다.\n\n값을 말씀하시면 고칩니다. 예: "' + ((M.rows[0] || {}).n || (M.list[0] || {}).n || '').replace(/[”"]/g, '') + ' 설계 고정은 9월이야". 이어서 "회신 메일 써줘".' : '\n지난 자료에서 내 제품을 못 찾았습니다.');
    }
    /** 순수 함수 — 고객 자료로 옮겨 갈 글이라 날짜와 수량만. 까닭과 사내 사정은 넣지 않는다. 못 뽑으면 '' */
    function deqShort(w) { var s = String((w || {}).s || ''), D = /(?:\d{4}\s*년\s*)?(\d{1,2})\s*(?:월\s*|\/)(\d{1,2})\s*일?/, f = function (z) { var m = D.exec(z); return m ? +m[1] + '/' + +m[2] : ''; }, a = f((/기존\s*[:：]?(.{0,24})/.exec(s) || [])[1] || ''), b = f((/변경\s*[:：](.{0,24})/.exec(s) || [])[1] || ''); if (a && b) return '샘플 발송 ' + a + ' → ' + b + ' 로 변경'; if (/못|지연|불량|이슈|문제/.test(s)) return ''; var q = (/(\d{1,4})\s*(?:EA|매|대|pcs)\b/i.exec(s) || [])[1]; return /(전달|발송)\s*(하였|했|드렸|드립|완료|진행)/.test(s) && !/예정/.test(s) ? '샘플 ' + (q ? q + '개 ' : '') + '전달 (' + md(w.t) + ')' : ''; }
    /** 순수 함수 — 요청하신 분께 회신할 글. 모르는 칸은 확인 중으로 */
    function deqRep(R, o) {
        var M = deqMine(R, o), wait = [], B = [], chg = 0, IT = {}; M.rows.forEach(function (r) { var G9 = deqGap(r, o.now), C = [], s = '- ' + r.n + '\n' + r.ms.map(function (m) { var g = G9.filter(function (z) { return z.n === m.n; })[0], x = deqVal(r, m, g, o); if (!x.by) wait.push(r.n + ' ' + m.n); if (x.by && x.v !== x.old) { chg++; C.push(m.n); } return '   · ' + m.n + ' : ' + (x.by ? x.v + (x.v !== x.old ? ' (' + (x.nt ? x.nt + ', ' : '') + '지난 자료 ' + x.old + ')' : '') : x.old + (x.k === 'chk' ? ' (확인 중)' : ' (실제 날짜 확인 중)')); }).join('\n'); (IT[r.it] = IT[r.it] || []).push(s); });
        M.list.forEach(function (l) { var u = (o.val || {})[l.n], w = (o.news || {})[l.n]; if (!u && !(deqFresh(w, o.now) && deqShort(w))) wait.push(l.n + ' 상태'); (IT[l.it] = IT[l.it] || []).push('- ' + l.n + ' : ' + (u || ((deqFresh(w, o.now) && deqShort(w)) || '확인 중'))); }); Object.keys(IT).forEach(function (k, i) { B.push((i + 1) + '. ' + k + '\n' + IT[k].join('\n')); }); var oth = deqBy(R, o).filter(function (p) { return p.rows.length; });
        return { wait: wait, chg: chg, body: '안녕하십니까 ' + o.my + ' 입니다.\n' + (R.by ? hon(R.by) + ' !\n' : '') + '요청하신 자료 가운데 제가 맡은 제품을 먼저 회신드립니다.\n\n' + B.join('\n\n') + '\n' + (wait.length ? '\n"확인 중" 으로 적은 것은 확인되는 대로 다시 알려 드리겠습니다.\n' : '') + (oth.length ? '\n팀의 다른 제품(' + oth.map(function (p) { return p.rows.map(function (r) { return r.n; }).join(', '); }).join(', ') + ')은 취합해서 이어 회신드리겠습니다.\n' : '') + '\n수고하십시요.' };
    }
    /** 순수 함수 — 상태만 적는 줄(L)의 소식을 메일(X)에서. 인치 곁에 이름이 있거나 그 인치가 L 에 하나뿐이고, 같은 부품 이야기이며, 보냄·완료 같은 말이 있을 때만 */
    function deqNews(L, X, from) {
        var I = L.map(function (l) { return { l: l, i: (String(l.n).match(/\d+(?:\.\d+)?(?=\s*["”])/g) || []), w: deqTk(l.n), tp: /scaler/i.test(l.x) ? /scaler|realtek/i : /touch/i.test(l.x) ? /touch\s*IC|터치\s*IC/i : null }; }), cnt = {}, O = {}; I.forEach(function (z) { z.i.forEach(function (n) { cnt[n] = (cnt[n] || 0) + 1; }); });
        X.slice().sort(function (a, b) { return a.t - b.t; }).forEach(function (x) {
            if (from && x.t < from) return; var b = String(x.b || '').split(/\n\s*From\s*:|-{3,}\s*Original|\nOn .{5,80}wrote:|_{10,}|From\s*:\s*[^\n]{2,60}Sent\s*:/)[0].replace(/\s+/g, ' ').replace(/^\s*이메일\s*서명/, ''), T = (x.sj || '') + ' ' + b; if (!DST9.test(b)) return;
            var H = {}; I.forEach(function (z) { if (!z.tp || !z.tp.test(T)) return; z.i.forEach(function (n) { var r = new RegExp('(^|[^\\d.])' + n.replace('.', '\\.') + '(\\.0)?\\s*(["”“]|inch|인치)', 'gi'), m; while ((m = r.exec(b))) { var nr = b.slice(Math.max(0, m.index - 45), m.index + 30), k = z.w.filter(function (w) { return w.test(nr); }).length, al = k > 0 && z.w.every(function (w) { return w.test(nr) || w.test(x.sj || ''); }); if (al) k = z.w.length; if (!al && !(cnt[n] === 1 && z.w.length && z.i.length === 1 && !/^2\d$/.test(n))) continue; var h = H[n + '@' + m.index]; if (!h || k > h.k) H[n + '@' + m.index] = { z: z, k: k, at: m.index, al: al }; } }); });
            Object.keys(H).forEach(function (k) { var h = H[k], a = Math.max(b.lastIndexOf('. ', h.at), b.lastIndexOf('다. ', h.at) + 1, h.at - 110), s = b.slice(a > 0 ? b.indexOf(' ', a) + 1 : 0).slice(0, 210), p = O[h.z.l.n], sn = b.slice(h.at).split(/[다요]\.\s|\n|\.\s(?=[A-Z가-힣])/)[0]; if (DAK9.test(sn.slice(0, 260))) { if (!p) p = O[h.z.l.n] = { t: 0, s: '', se: '', sc: 0 }; p.ask = { t: x.t, se: String(x.nm || x.se || '').replace(/[<(].*$/, '').replace(/"/g, '').trim() }; return; } if (!DST9.test(s)) { var y, r2 = new RegExp(DST9.source, 'gi'), at = -1; while ((y = r2.exec(b)) && y.index < h.at) at = y.index; if (at < 0) return; var a2 = Math.max(b.lastIndexOf('. ', at) + 1, b.lastIndexOf(', ', at) + 1, 0); s = b.slice(at - a2 > 120 ? b.indexOf(' ', at - 110) + 1 : a2, h.at + 40).trim(); if (s.length > 330) return; s = s.length > 200 ? cut(s, 120) + ' … ' + b.slice(b.lastIndexOf(' ', h.at - 12) + 1, h.at + 20).trim() : s; } var sc = /샘플|sample|\d\s*(EA|매|pcs|units?)\b|\d매|일정|완료|승인|complet|approv/i.test(s) ? 1 : 0; if (p && (p.t === x.t || (p.sc > sc && x.t - p.t < 10 * DAY))) return; s = deqCl(s); var e1 = /[다요]\.\s|[a-z]\.\s(?=[A-Z])/.exec(s); if (e1 && e1.index > 40 && DST9.test(s.slice(0, e1.index)) && !/변경|조정/.test(s.slice(0, e1.index))) s = s.slice(0, e1.index + 2); if (!DST9.test(s)) return; O[h.z.l.n] = { sc: sc, t: x.t, s: cut(s, 210), se: String(x.nm || x.se || '').replace(/[<(].*$/, '').replace(/"/g, '').trim(), al: h.al }; });
        }); return O;
    }
    /** 순수 함수 — 받을 분마다 { n, rows: [{ n, G: 칸 }], lst: [줄], why, an } */
    function deqBy(R, o) {
        var P = [], of = function (n) { var z = P.filter(function (p) { return p.n === n; })[0]; if (!z) { z = { n: n, rows: [], lst: [], sub: [], why: [], an: R.ans.filter(function (a) { return a.n === n; })[0] || null }; P.push(z); } return z; };
        R.items.forEach(function (i) { i.rows.forEach(function (r) { if (r.pm === o.my) return; var p = /^(모름|\?)$/.test(r.pm) ? '' : r.pm, an = R.ans.some(function (a) { return a.n === p; }), g = deqGap(r, o.now).filter(function (z, k, a) { return !an || (/때가 지/.test(r.c) && k === a.length - 1); }); if (!g.length) return; var z = of(p); z.rows.push({ n: r.n, G: g.map(function (x) { return Object.assign({}, x, { sent: o.sent(r, x) }); }) }); if (p && z.why.indexOf('프로젝트 담당자') < 0) z.why.push('프로젝트 담당자'); });
            i.list.forEach(function (l) { var pm = o.pm(l.n), w = pm ? { n: pm, y: '프로젝트 담당자' } : (o.top && o.top(l)) || { n: '', y: '' }; if (w.n === o.my) return; var z = of(w.n); var w9 = (o.news || {})[l.n] || null, f9 = deqFresh(w9, o.now); z.lst.push(Object.assign({}, l, { news: f9 ? w9 : null, old: f9 ? null : w9, ask: w9 && w9.ask || null, nw: o.asked ? !o.asked(i) : false })); if (w.y && z.why.indexOf(w.y) < 0) z.why.push(w.y); }); (i.sub || []).forEach(function (l) { var w = deqOwn(l, o); if (w.n === o.my) return; var z = of(w.n); z.sub.push(l); if (w.y && z.why.indexOf(w.y) < 0) z.why.push(w.y); }); }); return P.sort(function (a, b) { return !a.n - !b.n; });
    }
    function deqOwn(l, o) { var pm = o.pm(l.n); return pm ? { n: pm, y: '프로젝트 담당자' } : (o.top && o.top({ n: l.n, x: l.tp })) || { n: '', y: '' }; }
    function deqNw(w) { return w ? md(w.t) + ' ' + w.se + ' 메일: "' + w.s + '"' + (w.gen ? ' (우리 쪽에서 전한 글, 제품 이름은 안 적힘)' : '') + (w.tab ? ' · ' + w.tab : '') : ''; }
    /** 순수 함수 — 받을 분마다 메일 글. 이미 온 소식은 맞는지만 여쭙는다 */
    function deqMail(R, o) {
        var kd = { act: '실제 날짜', 'new': '새 예정 날짜', chk: '그대로인지' };
        return deqBy(R, o).filter(function (p) { return p.n && (p.rows.length || p.sub.length || p.lst.some(function (l) { return !l.news && !l.ask; })); }).map(function (p) {
            var no = p.lst.filter(function (l) { return !l.news && !l.ask; }), S = p.rows.map(function (r) { return '- ' + r.n + '\n' + r.G.map(function (g) { return '   · ' + g.n + ' : ' + kd[g.k] + ' (지난 자료 ' + g.old + (g.sent ? ', ' + g.sent + ' 이 맞는지' : '') + ')'; }).join('\n'); });
            return { n: p.n, an: !!p.an, body: '안녕하십니까 ' + o.my + ' 입니다.\n' + hon(p.n) + ' !\n' + (p.an ? p.an.d + ' 에 "' + p.an.x + '" 라고 답 주셔서 감사합니다.\n' + (S.length ? '아래 제품만 지난 자료에 적은 날짜가 이미 지나서 한 번 더 여쭙습니다.\n' : '') : (R.due ? R.due + ' 에 회신할 자료에서 ' : '자료에서 ') + '아래 내용을 확인 부탁드립니다.\n') + (S.length ? '\n' + S.join('\n') + '\n' : '') + (no.length ? '\n아래 제품은 ' + (no.some(function (l) { return l.nw; }) ? '지난번 팀에 부탁드릴 때 빠져 있어 새로 여쭙니다. ' : '') + '지금 상태를 메일에서 찾지 못했습니다. 보냈는지, 고객 승인이 났는지 아시는 대로 알려 주시기 바랍니다. 다른 분이 맡으시면 누구신지 알려 주십시오.\n' + no.map(function (l) { return '- ' + l.n + ' : 지난 자료 "' + l.x + '"' + (l.old && l.old.gen ? ' (' + md(l.old.t) + ' 에 승인 완료라고 전해 들었는데 이 제품도 포함인지)' : l.old && l.old.t ? ' (메일로는 ' + md(l.old.t) + ' 까지 확인)' : ''); }).join('\n') + '\n' : '') + (p.sub.length ? '\n지난 자료에 고객 승인 칸이 비어 있던 제품입니다. 승인이 났으면 날짜를 알려 주시기 바랍니다.\n' + (function () { var K = {}; p.sub.forEach(function (z) { (K[z.tp] = K[z.tp] || []).push(z.n); }); return Object.keys(K).map(function (tp) { var a = (o.apr || {})[tp] || {}; return '- ' + tp + ' : ' + K[tp].join(', ') + (a.ok ? ' (' + md(a.ok.t) + ' 에 승인 완료라고 전해 들었는데 모두 포함인지)' : ''); }).join('\n'); })() + '\n' : '') + (o.get ? '\n취합해야 해서 ' + o.get + (/오늘/.test(o.get) ? '' : ' 까지') + ' 알려 주시면 감사하겠습니다.' : '') + '\n수고하십시요.', why: p.why.join(', '), k: (p.rows.map(function (r) { return r.n; }).concat(no.map(function (l) { return l.n; }), p.sub.length ? ['고객 승인 여부 ' + p.sub.length + '건'] : [])).join(', ') };
        });
    }
    /** 같은 메일에 적힌 제품은 한 줄로 */
    function deqNwL(L) { var O = []; L.forEach(function (l) { var z = O.filter(function (o) { return o.w.t === l.news.t && o.w.s === l.news.s; })[0]; if (!z) O.push(z = { w: l.news, n: [] }); z.n.push(l.n + (l.news.al ? '' : ' (같은 제품인지 확인)')); }); return O.map(function (o) { return '- ' + o.n.join(', ') + ': ' + deqNw(o.w); }).join('\n'); }
    /** 순수 함수 — 'who' 받을 분 · 'got' 모인 상황 */
    function deqFoot(o, k) { var S = o.seen = o.seen || {}; S[k] = 1; var L = [['who', '누구한테 받아야 돼'], ['mail', '받을 분들께 한 통씩 메일 써줘'], ['got', '다 모였는지 보여줘'], ['draft', '내 것 초안'], ['rep', '회신 메일 써줘']].filter(function (x) { return !S[x[0]]; }); return L.length ? '\n\n이어서 ' + L.map(function (x) { return '"' + x[1] + '"'; }).join(', ') + '.' : ''; }
    function deqMore(k, R, o) {
        var P = deqBy(R, o), kd = { act: '실제 날짜', 'new': '새 날짜', chk: '그대로인지' }, W = P.filter(function (p) { return p.n; }), U = P.filter(function (p) { return !p.n; })[0], row = function (r) { return r.n + ' — ' + r.G.map(function (g) { return g.n + ' ' + kd[g.k] + (g.sent ? ' (' + g.sent + ')' : ''); }).join(', '); }, foot = deqFoot(o, k), all = [].concat.apply([], P.map(function (p) { return p.lst; })), NW = all.filter(function (l) { return l.news; }), mine = [].concat.apply([], R.items.map(function (i) { return i.rows; })).filter(function (r) { return r.pm === o.my && deqGap(r, o.now).length; }), ml = [].concat.apply([], R.items.map(function (i) { return i.list; })).filter(function (l) { return o.pm(l.n) === o.my; });
        var OL = all.filter(function (l) { return !l.news && (l.old || l.ask); }), nws = (NW.length ? '\n\n**다시 묻지 않아도 되는 것** — 이미 온 메일에 적혀 있습니다\n' + deqNwL(NW) : '') + (P.some(function (p) { return p.sub.length; }) || (o.subMine || []).length ? '\n\n**지난 자료에 고객 승인 칸이 비어 있던 것**\n' + deqSub([].concat.apply(o.subMine || [], P.map(function (p) { return p.sub; })), o) : '') + (OL.length ? '\n\n**아직 모르는 것** — 마지막 소식 뒤가 없습니다\n' + OL.map(function (l) { return '- ' + l.n + ': ' + (l.old && l.old.t ? deqNw(l.old) : '소식 없음') + (l.ask ? '. ' + md(l.ask.t) + ' 에 ' + l.ask.se + ' 님이 그 뒤를 물었고, 답은 못 찾았습니다' : ''); }).join('\n') : ''), one9 = function (l) { return !l.news && !l.ask; };
        if (k === 'who') return '🙋 **' + (W.length ? W.map(function (p) { return hon(p.n); }).join(', ') + '께 받으시면 됩니다' : '받을 분을 찾지 못했습니다') + '**\n\n' + W.map(function (p) { var no = p.lst.filter(function (l) { return !l.news; }), aw = o.away ? o.away(p.n) : ''; no = no.filter(one9); return '**' + hon(p.n) + '** (근거: ' + p.why.join(', ') + (aw ? ' · ✈️ ' + aw : '') + ')' + (p.an ? '\n- ' + p.an.d + ' 에 "' + p.an.x + '" 라고 답하셨습니다. 날짜가 이미 지난 것만 여쭈면 됩니다' : '') + p.rows.map(function (r) { return '\n- ' + row(r); }).join('') + (no.length ? '\n- ' + (no.some(function (l) { return l.nw; }) ? '팀에 부탁한 적이 없어 새로 여쭐 것' : '지금 상태') + ': ' + no.map(function (l) { return l.n; }).join(', ') : '') + (p.sub.length ? '\n- 고객 승인이 났는지: ' + p.sub.map(function (z) { return z.n + '(' + z.tp + ')'; }).join(', ') : '') + (p.rows.length && o.askT ? '\n- 이미 여쭌 메일: ' + o.askT(p.n) : ''); }).join('\n\n') + (U ? '\n\n**맡은 분을 못 찾은 것**\n' + U.rows.map(function (r) { return '- ' + row(r); }).concat(U.lst.filter(one9).map(function (l) { return '- ' + l.n + ' — 지난 자료 "' + l.x + '"'; })).join('\n') + '\n팀장님이나 요청하신 분께 누가 맡는지 먼저 물어보세요.' : '') + nws + foot;
        var need = W.filter(function (p) { return p.rows.length || p.sub.length || p.lst.some(one9); }), left = need.length || OL.length || (U && (U.rows.length || U.lst.some(one9))) || mine.length;
        return '📊 **' + (left ? '아직 다 모이지 않았습니다' : '받을 것은 다 모였습니다') + '** — ' + (R.due ? R.due + ' 은 ' + (R.to ? R.to + '에 ' : '') + '자료를 회신하는 날입니다' + (o.days.length ? '(오늘 포함 근무일 ' + o.days.length + '일)' : ', 이미 지났습니다') : '기한은 메일에서 못 찾음') + (R.days ? '\n일정: ' + R.days : '') + '\n\n**온 것**\n' + (R.ans.map(function (a) { return '- ' + a.n + ' 님(' + a.d + '): "' + a.x + '"'; }).join('\n') || '- 답 메일 없음') + '\n\n**더 받아야 할 것**\n' + (need.map(function (p) { return '- ' + p.n + ' 님' + (p.rows.length && o.askT ? '(' + o.askT(p.n) + ')' : '') + ': ' + p.rows.map(function (r) { return r.n + '(' + r.G.map(function (g) { return g.n; }).join(', ') + ')'; }).concat(p.lst.filter(one9).map(function (l) { return l.n + ' 상태' + (l.nw ? '(부탁한 적 없음)' : ''); }), p.sub.length ? ['고객 승인 여부 ' + p.sub.length + '건'] : []).join(' / '); }).concat(U ? U.rows.map(function (r) { return '- 맡은 분 모름: ' + r.n; }).concat(U.lst.filter(one9).map(function (l) { return '- 맡은 분 모름: ' + l.n; })) : []).join('\n') || '- 없음') + (mine.length + ml.length ? '\n\n**내가 채울 것**\n' + mine.map(function (r) { return '- ' + r.n + '(' + deqGap(r, o.now).map(function (g) { return g.n; }).join(', ') + ')'; }).concat(ml.map(function (l) { var w = (o.news || {})[l.n]; return '- ' + l.n + (w ? ' — ' + deqNw(w) : ' 상태'); })).join('\n') + '\n앱은 자료 파일에 적으셨는지는 모릅니다.' : '') + (NW.length + OL.length ? '\n\n이미 온 소식 ' + NW.length + '개, 마지막 소식 뒤를 모르는 것 ' + OL.length + '개의 원문은 "누구한테 받아야 돼" 에 있습니다.' : '') + '\n\n메일로 온 답만 셉니다. 말로 들은 것은 모릅니다.' + foot;
    }
    var DQD9 = null; function own8(b) { return String(b || '').split(/\n\s*From\s*:|-{3,}\s*Original|\nOn .{5,80}wrote:|_{10,}/)[0]; }
    function deqRowsOf(R, my) { return [].concat.apply([], R.items.map(function (i) { return i.rows; })).filter(function (r) { return r.pm === my; }); }
    /** 시제품 제작의뢰서에서 내 제품의 출고일 — 문서함 읽기만. 못 읽으면 빈 목록 */
    async function deqDocs(rows) { try { var j = await (await fetch('http://127.0.0.1:5000/gw/approval/doclist?box=all&searchtype=title&duration=all&limit=60&keyword=' + encodeURIComponent('시제품 제작의뢰서'))).json(), D = ((j && j.docs) || []).filter(function (d) { return /proto[\s-]*[a-z]\b/i.test(d.title) && rows.some(function (r) { return deqDocHit(r.n, d.title); }); }).slice(0, 10); return (await Promise.all(D.map(async function (d) { try { var b = await (await fetch('http://127.0.0.1:5000/gw/approval/body-html?docId=' + d.id)).json(); if (!b || !b.ok) return null; var e = new DOMParser().parseFromString(b.html || '', 'text/html'); return Object.assign({ ti: d.title }, deqDoc(e.body.textContent)); } catch (e) { return null; } }))).filter(Boolean); } catch (e) { return []; } }
    async function deq(q0, p) {
        push('user', q0); var b = push('ai', '📊 요청 메일과 지난 발표자료를 읽는 중…', { pending: true }), t = '', off = function () { var i = window._ganttQaHistory.indexOf(b); if (i >= 0) window._ganttQaHistory.splice(i, 1); };
        try {
            var A = await Promise.all([deckWarm(p.q), todo({ max: 80, ms: 60000 })]), pk = A[1].ok ? await TODO9.p : null, G = pk ? pk.G : { S: [], T: {} }, R = deqRead(A[0]); if (!R.items.length) { off(); say('📊 요청 메일에서 우리 몫의 항목을 못 읽었습니다. "' + p.q + '" 라고 하시면 읽은 데까지 보여 드립니다.'); return true; }
            var wk = p.q.replace(/ 자료 준비해줘$/, '').toLowerCase().split(' '), has = function (s) { return wk.every(function (w) { return String(s).toLowerCase().indexOf(w) >= 0; }); }, c = pk && pk.C.filter(function (x) { return x.kind === 'due' && x.deleg && has(x.sj); })[0], it = (A[1].items || []).filter(function (x) { return x.kind === 'due' && has(x.sj); })[0], all = [].concat.apply([], Object.keys(G.T).map(function (k) { return G.T[k]; })), now = Date.now(), D = [];
            if (R.due) { var m = R.due.split('/'), n0 = new Date(now), du = new Date(n0.getFullYear(), m[0] - 1, +m[1]); if (du - now < -180 * DAY) du.setFullYear(du.getFullYear() + 1); for (var d = t00(); d <= +du && D.length < 40; d = +new Date(new Date(d).getFullYear(), new Date(d).getMonth(), new Date(d).getDate() + 1)) if (!off9(d)) D.push(d); }
            var NT = all.filter(function (x) { return /^\s*shipping notice/i.test(x.sj); }).sort(function (a, b) { return a.t - b.t; }), sent = function (r, g) { var pt = /^(Proto [A-Z]\d?)/i.exec(g.n), f = (G.S || []).filter(function (s) { var w = (r.n.toLowerCase().match(/[a-z]{4,}/) || [''])[0], i = (/(\d+(?:\.\d+)?)/.exec(r.n) || [])[1], z = String(s.file).toLowerCase().replace(/_0+(?=\d)/g, '_'); return w && z.indexOf(w) >= 0 && i && z.indexOf(i.indexOf('.') < 0 ? i + '.0' : i) >= 0; }).map(function (s) { return String(s.file).replace(/\.json$/, ''); }); if (!pt || f.length !== 1) return ''; var L = NT.filter(function (x) { return (x.ps || []).indexOf(f[0]) >= 0 && new RegExp(pt[1].replace(' ', '\\s*') + '\\b', 'i').test(x.sj); }); return L.length ? '출하 안내 메일 ' + md(L[0].t) + (L.length > 1 && md(L[L.length - 1].t) !== md(L[0].t) ? '~' + md(L[L.length - 1].t) : '') + ' "' + cut(L[0].sj.replace(/^\s*shipping notice\s*[>+]?\s*/i, ''), 50) + '"' : ''; };
            var rq = all.filter(function (x) { return !x.mine && has(x.sj) && /까지/.test(x.b); }).sort(function (a, b) { return a.t - b.t; })[0]; var RL = [].concat.apply([], R.items.map(function (i) { return i.list; })), co9 = {}; (G.S || []).forEach(function (s) { var pm9 = String((s.meta || {})['프로젝트담당자'] || '').trim(), f = String(s.file); if (pm9 && /단종|대체|EOL/i.test(f)) ['scaler', 'touch'].forEach(function (w) { if (f.toLowerCase().indexOf(w) >= 0) co9[w] = pm9; }); }); var bk9 = bookOf(), dp9 = (bk9.filter(function (b) { return b.name === G.my; })[0] || {}).dept || '', kn9 = function (se) { var e = (emails(se)[0] || '').toLowerCase(), b = e && bk9.filter(function (z) { return String(z.email).toLowerCase().indexOf(e) >= 0 && z.name !== z.dept; })[0]; return b || null; }, tc = {}; all.forEach(function (x) { if (!/touch\s*IC|터치\s*IC/i.test(x.sj)) return; var b = kn9(x.se); if (!b || b.dept !== dp9) return; var z = tc[b.name] = tc[b.name] || { n: b.name, c: 0, t: 0 }; z.c++; z.t = Math.max(z.t, x.t); }); var tw = Object.keys(tc).map(function (k) { return tc[k]; }).sort(function (a, b) { return b.c - a.c; })[0]; RL.length && all.forEach(function (x) { if (/scaler|realtek|touch/i.test(x.sj)) { var b = kn9(x.se); if (b) x.nm = b.name; } }); var pv = DEQ9 && DEQ9.q === p.q ? DEQ9 : null, val = Object.assign({}, pv && pv.val), pF = function (r) { var w = (r.n.toLowerCase().match(/[a-z]{4,}/) || [''])[0], i = (/(\d+(?:\.\d+)?)/.exec(r.n) || [])[1], f = (G.S || []).filter(function (s) { var z = String(s.file).toLowerCase().replace(/_0+(?=\d)/g, '_'); return w && z.indexOf(w) >= 0 && i && z.indexOf(i.indexOf('.') < 0 ? i + '.0' : i) >= 0; }); return f.length === 1 ? f[0] : null; }, rawOf = function (s) { if (!s) return []; if (!s.mq9) { var sn = {}; s.mq9 = []; (s.gd || []).forEach(function (r) { var m = r && r._mailRaw; if (!m || m.approval) return; var k = m.subject + m.date; if (sn[k]) return; sn[k] = 1; s.mq9.push({ t: Date.parse(String(m.date || '').replace(' ', 'T')) || 0, sj: String(m.subject || '').replace(/\s+/g, ' '), b: String(m.body || m.body2000 || ''), se: m.from || m.sender || '' }); }); } return s.mq9; }, ev = function (r, g) {
                var pt = /^(Proto [A-Z]\d?)/i.exec(g.n); if (pt) { var L = rawOf(pF(r)).filter(function (x) { return x.t && x.t <= now && /^\s*shipping notice/i.test(x.sj) && new RegExp(pt[1].replace(' ', '\\s*') + '\\b', 'i').test(x.sj) && r.n.toLowerCase().match(/[a-z]{4,}/g).some(function (w) { return x.sj.toLowerCase().indexOf(w) >= 0; }); }).sort(function (a, b) { return a.t - b.t; }); var W9 = shipWords(G), fl = pF(r) && String(pF(r).file).replace(/\.json$/, ''), at = null; (ev.at = ev.at || [].concat.apply([], (G.S || []).map(rawOf)).filter(function (x) { return x.t && x.t <= now && /ATD\s*KTK\s*\d/i.test(x.b); }).sort(function (a, b) { return b.t - a.t; }).filter(function (x, i, A) { return A.findIndex(function (z) { return z.t === x.t && z.sj === x.sj; }) === i; }).slice(0, 12)).forEach(function (x) { noteSegs(own8(x.b), W9).forEach(function (s) { if (s.f.indexOf(fl) < 0) return; var a = deqAtd(s.t, pt[1], x.t); if (a && (!at || a.d < at.d)) at = { d: a.d, s: a.s, t: x.t }; }); }); if (at) return { v: ym9(at.d), src: md(at.t) + ' 고객 회의록 "' + cut(at.s, 90) + '"' + (L.length ? ' · 출하 안내 ' + md(L[0].t) + ' "' + cut(L[0].sj.replace(/^\s*shipping notice\s*[>+]?\s*/i, '').replace(/\[.*$/, ''), 50) + '"' : '') }; var dc = (DQD9 && DQD9.L || []).filter(function (z) { return new RegExp(pt[1].replace(' ', '[\\s-]*') + '\\b', 'i').test(z.ti) && deqDocHit(r.n, z.ti); }).sort(function (a, b) { return (a.done || 9e15) - (b.done || 9e15) || a.req - b.req; })[0]; if (!L.length) return !dc ? null : dc.done ? { v: ym9(dc.done), src: '시제품 제작의뢰서 ' + md(dc.done) + ' 출고완료' } : dc.req ? { hint: '의뢰서의 출고 요청일 ' + md(dc.req) + ' (실제는 확인 필요)' } : null; var tp = L.every(function (x) { return /\bTPR\b|topper/i.test(x.sj); }); if (tp) return { hint: 'Topper 는 ' + md(L[0].t) + ' 출하 안내가 있음, 다른 모델은 확인' }; return { v: ym9(L[0].t), src: md(L[0].t) + ' 출하 안내 메일 "' + cut(L[0].sj.replace(/^\s*shipping notice\s*[>+]?\s*/i, '').replace(/\[.*$/, ''), 60) + '"' }; }
                if (/^MP/i.test(g.n)) { var m9 = /공장 (?:생산 예정|일정표)[^\d]{0,12}(\d{1,2})\/(\d{1,2})(?!\d|\/?\d*\))/.exec(r.c); if (!m9) return null; var y9 = new Date(now), c9 = [-1, 0, 1].map(function (k) { return +new Date(y9.getFullYear() + k, m9[1] - 1, +m9[2]); }).sort(function (a, b) { return Math.abs(a - now) - Math.abs(b - now); })[0]; return { v: ym9(c9), src: '공장 생산 일정표 ' + m9[1] + '/' + m9[2] }; }
                if (/design/i.test(g.n)) { var H = rawOf(pF(r)).map(function (x) { var z = /[^.\n]{0,90}design\s*(?:fix|freeze)\b[^.\n]{0,60}|[^.\n]{0,60}설계\s*(?:고정|확정)[^.\n]{0,60}/i.exec(own(x.b)); return z ? { t: x.t, s: z[0].replace(/\s+/g, ' ').trim() } : null; }).filter(Boolean).sort(function (a, b) { return b.t - a.t; })[0]; return H ? { hint: md(H.t) + ' 메일 "' + cut(H.s, 130) + '"' } : null; } return null;
            }, dT = c && c.deleg.t || 0, rq9 = all.filter(function (x) { return x.mine && has(x.sj); }), tm = rq9.filter(function (x) { return dT && Math.abs(x.t - dT) < 36e5; })[0], pg9 = tm ? (function () { var P = [], re = /(\d{1,2})\s*(?:[~\-,·]\s*(\d{1,2}))?\s*(?:쪽|page|p\b|페이지)/gi, m; while ((m = re.exec(String(tm.b).slice(0, 1500)))) for (var z = +m[1]; z <= +(m[2] || m[1]); z++) P.push(z); if (!P.length) { var K9 = []; R.items.forEach(function (i) { K9 = K9.concat((String(i.pg).match(/\d+/g) || []).map(Number)); }); var r9 = /(\d{1,2})\s*[~\-]\s*(\d{1,2})(?!\s*[\/월일])/.exec(own(tm.b).slice(0, 400)); if (r9 && K9.indexOf(+r9[1]) >= 0 && K9.indexOf(+r9[2]) >= 0) for (var w9 = +r9[1]; w9 <= +r9[2]; w9++) P.push(w9); } return P; })() : [];
            if (/^(draft|set|rep)$/.test(p.k) && !(DQD9 && now - DQD9.at < 6e5 && now >= DQD9.at)) DQD9 = { at: now, L: await Promise.race([deqDocs(deqRowsOf(R, G.my)), new Promise(function (z) { setTimeout(z, 9000, []); })]) };
            var apr = {}, TB = { t: 0, L: [] }; if (!/^(draft|set|rep)$/.test(p.k)) { [['Touch IC', /touch\s*(ic|controller)|터치\s*(ic|컨트롤러)/i], ['Scaler IC', /scaler|realtek|ADB/i]].forEach(function (z) { apr[z[0]] = deqApr(all, z[1], function (se) { return kn9(se) || /@kortek\./i.test(se); }); }); (G.S || []).forEach(function (s) { rawOf(s).forEach(function (x) { if (x.t > TB.t && x.t <= now && /고객\s*승인\s*\r?\n/.test(x.b)) { var T = deqTab(x.b); if (T.length > 3) TB = { t: x.t, L: T }; } }); }); }
            var nws9 = deqNews(RL, all); RL.forEach(function (l) { if (!/touch/i.test(l.x) || (nws9[l.n] && nws9[l.n].t)) return; var g = (apr['Touch IC'] || {}).ok, h = deqTabHit(l.n, TB.L), tb = h ? md(TB.t) + ' 표에는 보드 준비 ' + (h.ready || '날짜 없음') + ', 고객 승인 칸 ' + (h.ok ? '"' + h.ok + '"' : '빔') : ''; if (g) nws9[l.n] = { t: g.t, s: g.s, se: g.se, al: 1, gen: 1, tab: tb }; });
            if (p.k === 'set') val[p.s.m ? p.s.p + '|' + p.s.m : p.s.p] = p.s.tx || p.s.v;
            var o9 = { ev: ev, val: val, seen: (pv && pv.seen) || {}, asked: pg9.length ? function (i) { var N = (String(i.pg).match(/\d+/g) || []).map(Number); return !N.length || N.some(function (n) { return pg9.indexOf(n) >= 0; }); } : null, askT: function (n) { var e = mailOf(G, n), x = rq9.filter(function (y) { return y.t > dT + 36e5 && e && String(y.to).toLowerCase().indexOf(e.toLowerCase()) >= 0; }).sort(function (a, b) { return b.t - a.t; })[0]; return x ? md(x.t) + ' 에 따로 여쭘' : dT ? md(dT) + ' 팀에 부탁, 따로 여쭌 메일은 없음' : '여쭌 메일 못 찾음'; }, get: D.length && D.length <= 3 ? '오늘 중으로' : D.length ? wd9(D[Math.max(0, D.length - 3)]) : '', away: function (n) { return awayText({ to: mailOf(G, n), who: n }, G, now); }, news: nws9, apr: apr, top: function (l) { var w = /scaler/i.test(l.x) ? 'scaler' : /touch/i.test(l.x) ? 'touch' : ''; return co9[w] ? { n: co9[w], y: (w === 'scaler' ? 'Scaler' : '터치') + ' 단종 대체 프로젝트 담당자' } : w === 'touch' && tw && tw.c > 1 ? { n: tw.n, y: '팀에서 터치 IC 대체 메일을 가장 많이 쓰신 분(마지막 ' + md(tw.t) + ')' } : null; }, now: now, my: G.my || '', q: p.q, miss: c ? c.deleg.miss : [], trip: (/✈️ ([^\n]+)$/.exec((it || {}).line || '') || [])[1] || '', days: D, sent: sent, more: !!rq && /(주요\s*이슈|논의가\s*필요)/.test(rq.b), pm: function (n) { return deqPm(n, G.S); } }; o9.seen[p.k] = 1; if (p.k === 'rep') { var r9 = deqRep(R, o9), to9 = R.by ? mailOf(G, R.by) : ''; off(); var sj9 = 'RE: ' + (c ? c.sj : p.q.replace(/ 준비해줘$/, '')), t9 = '✉️ **' + (R.by ? hon(R.by) + '께 ' : '') + '회신할 메일 초안**(아직 보내지 않았습니다)' + (r9.wait.length ? '\n⚠️ 아직 모르는 칸 ' + r9.wait.length + '개는 "확인 중" 으로 적었습니다: ' + r9.wait.join(', ') : '') + '\n\n받는 사람: ' + (to9 || '[요청하신 분 주소를 못 찾음]') + '\n제목: ' + sj9 + '\n\n' + r9.body + '\n\n메일에서 읽은 날짜가 맞는지 보고 보내세요. 기한은 ' + (R.due || '모름') + ' 입니다.', w9 = !to9 || window._tgqaRemote || !window._qaMakeWriteDraft ? null : window._qaMakeWriteDraft('gw_mail_send', { to: to9, subject: sj9, body: r9.body }, { steps: [{ rows: [{ email: to9 }] }], question: '메일 초안' }); if (w9 && w9.ok && window._ganttQaShowConfirmButtons) { window._ganttQaShowConfirmButtons(t9 + '\n\n아래 [✅ 발송]을 누르셔야 나갑니다. 보내면 되돌릴 수 없습니다.', [{ label: '✅ 발송', value: '발송', style: 'confirm' }, { label: '취소', value: '쓰기취소', style: 'cancel' }]); SAID = window._ganttQaHistory[window._ganttQaHistory.length - 1]; OURS.push(SAID); if (window._renderGanttQaMessages) window._renderGanttQaMessages(); DEQ9 = { at: Date.now(), msg: SAID, q: p.q, k: 'rep', val: val, seen: o9.seen, mine: deqMine(R, o9) }; return true; } t = t9; } else if (p.k === 'draft' || p.k === 'set') { off(); t = deqDraft(R, o9); if (p.k === 'set') { var l9 = deqRep(R, o9).wait; t = '✍️ ' + p.s.p + (p.s.m ? ' ' + p.s.m : '') + ': **' + (p.s.tx || p.s.v) + '**\n이 대화의 초안에만 적었습니다. 자료 파일은 바꾸지 않았습니다.\n\n' + (l9.length ? '아직 모르는 칸 ' + l9.length + '개: ' + l9.join(', ') : '모르는 칸이 없습니다.') + '\n\n이어서 "회신 메일 써줘", "내 것 초안"(전체 보기).'; } } else if (p.k === 'mail') { var M9 = deqMail(R, o9), M8 = M9.filter(function (m) { return mailOf(G, m.n); }); off(); if (M8.length && c) { var iu = window._ganttQaHistory.map(function (m) { return m.role === 'user' && m.text === q0; }).lastIndexOf(true); if (iu >= 0) window._ganttQaHistory.splice(iu, 1); await pokeCards(q0, G, M8.map(function (m) { return Object.assign({}, c, { key: c.key + '|q|' + m.n, who: m.n, to: mailOf(G, m.n), deleg: Object.assign({}, c.deleg, { miss: [m.n], late: m.an ? 1 : 0 }), why: '받을 것: ' + m.k + ' (근거: ' + m.why + ')', body: m.body }); }), '받을 분들께 한 통씩'); t = 'ℹ️ ' + M8.map(function (m) { return m.n; }).join(', ') + ' 님께 한 통씩 썼습니다. 아직 보내지 않았습니다. 이미 메일로 온 소식은 묻지 않았습니다.' + (deqBy(R, o9).some(function (z) { return !z.n; }) ? '\n맡은 분을 못 찾은 제품은 쓰지 않았습니다 — "누구한테 받아야 돼" 에 있습니다.' : ''); } else t = M9.length ? M9.map(function (m) { return '✉️ **' + m.n + ' 님께**\n\n' + m.body; }).join('\n\n---\n\n') : '📊 메일로 더 받을 것이 없습니다.'; } else { t = p.k === 'who' || p.k === 'got' ? deqMore(p.k, R, o9) : deqSay(p.k, R, o9); off(); }
        } catch (e) { off(); t = '⚠️ 읽지 못했습니다 — ' + String(e && e.message || e).slice(0, 80); }
        say(t); DEQ9 = { at: Date.now(), msg: SAID, q: p.q, ml: p.k === 'mail', k: p.k, val: val || {}, seen: (o9 || {}).seen, mine: o9 ? deqMine(R, o9) : null }; return true;
    }
    /* 🎤 "QBR 에서 우리 제품 뭐 물어볼 것 같아"(2026-12-31) — 간트 지연과 사내 이슈를 고객이 물을 것이라고 내고, "말하면 안 되는 것" 에는 AI 가 제 규칙을 적었다.
       물음은 고객이 쓴 회의록과 메일에서만 고르고, 답은 확인된 것까지만 적는다. 사내 일은 '말하지 말 것' 으로 따로 낸다(AI 0회) */
    var QBR9 = null;
    function qbrQ(q) {
        q = String(q || '').trim(); if (!q || q.length > 60) return ''; var z = (window._ganttQaHistory || []).slice(-1)[0], live = QBR9 && z === QBR9.msg && Date.now() - QBR9.at < 36e5;
        return qbrAsk(q, live);
    }
    /** 순수 함수 */
    function qbrAsk(q, live) {
        if ((/QBR/i.test(q) || /고객\S{0,2}\s*(회의|미팅)/.test(q) && /(우리|내)\s*제품/.test(q)) && /물어(볼|보|올)|질문|궁금/.test(q) && !/고객(한테|에게|께)|내가\s*물어|우리가\s*물어|메일|다시\s*물어/.test(q)) return 'ask'; if (!live || /메일|\d{6}/.test(q)) return '';
        if (/말하면\s*안|말하지\s*말|하면\s*안\s*되|말\s*안\s*할|조심할/.test(q)) return 'no'; if (/영어|영문|english/i.test(q)) return 'en'; if (/근거|출처|어디\s*(서|있|나)/.test(q)) return 'src'; return /답|대답/.test(q) && /한\s*줄|뭐라|어떻게|정리|알려|적어|줘/.test(q) ? 'ans' : '';
    }
    /** 순수 함수 — 고객 회의록에서 내 제품 부분만. W 는 shipWords */
    function noteSegs(txt, W) {
        txt = String(txt || '').replace(/\u00a0/g, ' '); var low = txt.toLowerCase(), H = [], an = /[a-z0-9]/; Object.keys(W).forEach(function (w) { for (var i = low.indexOf(w); i >= 0; i = low.indexOf(w, i + 1)) { var s = low.lastIndexOf('\n', i) + 1; if (!an.test(low.charAt(i - 1)) && !an.test(low.charAt(i + w.length)) && !low.slice(s, i).trim()) H.push({ i: i, o: W[w] }); } });
        H.sort(function (a, b) { return a.i - b.i; }); var O = []; H.forEach(function (h, i) { if (i && H[i - 1].i === h.i) { if (h.o.other || !h.o.f.length) return; } var e = txt.length; for (var j = i + 1; j < H.length; j++) if (H[j].i > h.i) { e = H[j].i; break; } if (h.o.other || !h.o.f.length) return; var p = O[O.length - 1]; if (p && p.e === h.i && p.f.join() === h.o.f.join()) { p.e = e; p.t = txt.slice(p.s, e); return; } if (p && p.s === h.i) return; O.push({ s: h.i, e: e, f: h.o.f, nm: cut(txt.slice(h.i).split(/[\r\n]/)[0].replace(/[:(].*$/, '').trim(), 34), t: txt.slice(h.i, e) }); }); return O;
    }
    /** 순수 함수 — QBR 안내 메일에서 { at 여는 날, hm, due 자료 내는 날 } */
    function qbrWhen(b, t) {
        b = String(b || '').replace(/\s+/g, ' '); var y0 = new Date(t), mk = function (m) { if (!m) return 0; var z = new Date(y0.getFullYear(), m[1] - 1, +m[2]); if (z - t < -60 * DAY) z.setFullYear(z.getFullYear() + 1); return +z; };
        var a = /QBR[^.]{0,30}?(\d{1,2})월\s*(\d{1,2})일[^.]{0,8}개최/.exec(b), l = /(\d{1,2})\/(\d{1,2})\s*\([^)]\)\s*:[^0-9:]{0,14}QBR\s*개최[^()]{0,6}(?:\((\d{1,2}:\d{2}\s*[AP]M)\))?/.exec(b), d = /(\d{1,2})월\s*(\d{1,2})일\s*\([^)]\)\s*까지/.exec(b); return { at: mk(a || l), hm: (l && l[3]) || '', due: mk(d) };
    }
    /** 순수 함수 — 고객 메일의 부탁 가운데 우리 쪽이 고객에게 보낸 답이 없는 것, 그리고 고객이 동료에게 확인을 넘긴 것. th(k) 는 그 제목의 글들 */
    function custAsks(L, th, isUs, isCu) {
        var O = [], own = function (b) { return String(b || '').split(/\n\s*From\s*:|-{3,}\s*Original|\nOn .{5,80}wrote:|_{10,}/)[0].replace(/\s+/g, ' ').trim(); };
        L.forEach(function (x) {
            var s = own(x.b), af = th(x.k).filter(function (y) { return y.t > x.t; }), m = /adding\s+@?([A-Z][a-z]+),?\s*([A-Z][a-z]+?)\s*to\s+(?:comment|confirm|review|advise|approve)[^.?!]{0,140}/.exec(s);
            if (m) { if (!af.some(function (y) { return isCu(y.se) && String(y.se).toLowerCase().indexOf(m[1].toLowerCase()) >= 0; })) O.push({ k: 'pend', x: x, s: cut(m[0].replace(/@/g, ''), 170), w: m[2] + ' ' + m[1] }); }
            if (af.some(function (y) { return isUs(y.se) && isCu([y.to, y.cc].join(' ')); })) return; var q = (s.match(/[^.?!]*\b(?:could you|can you|would you|please)\b[^?!]{6,160}?(?:[?!]|\.(?=\s|$))/gi) || []).map(function (z) { return z.replace(/^\s*(?:thanks?|thank\s*you)[\w ,]{0,20}?(?=\b(?:could|can|would|please))/i, '').trim(); }).filter(function (z) { return z.length > 18 && !/let (me|us) know if you (have|need)|please see|feel free/i.test(z); })[0];
            if (q) O.push({ k: 'mail', x: x, s: cut(q, 170) });
        }); return O;
    }
    async function qbrGet() {
        var T9 = await todo({ max: 80, ms: 60000, later: 1 }); if (!T9.ok) throw new Error(T9.why); var pk = await TODO9.p, G = pk.G, W = shipWords(G), I = T9.items.concat(await missShips()), now = Date.now(), A = [].concat.apply([], Object.keys(G.T).map(function (k) { return G.T[k]; })), us = function (s) { return /@[\w.-]*(kortek|korvina)/i.test(String(s)); };
        var N = A.filter(function (x) { return !x.mine && !us(x.se) && now - x.t < 60 * DAY && /weekly|minutes|meet/i.test(x.sj) && /meeting notes/i.test(String(x.b).slice(0, 400)); }).sort(function (a, b) { return b.t - a.t; }).filter(function (x, i, L) { return L.findIndex(function (y) { return Math.abs(y.t - x.t) < DAY; }) === i; }).slice(0, 4);
        var B = await Promise.all(N.map(async function (x) { if (x.m && window._mbFullBody) try { return (await window._mbFullBody(x.m)).body || x.b; } catch (e) { /* 앞부분만 */ } return x.b; }));
        var dom = N[0] ? (/@([\w.-]+)/.exec(N[0].se) || [])[1] || '' : '', cu = function (s) { return !!dom && String(s).toLowerCase().indexOf('@' + dom.toLowerCase()) >= 0; }, R = { n: N[0] || null, ship: [], ours: [], theirs: [], asks: [], I: I, W: W, files: [] };
        var qm = A.filter(function (x) { return /QBR/i.test(x.sj) && us(x.se) && now - x.t < 60 * DAY; }).sort(function (a, b) { return b.t - a.t; }); for (var i = 0; i < qm.length && i < 4 && !(R.w && R.w.at); i++) { var qb = qm[i].b; if (qm[i].m && window._mbFullBody) try { qb = (await window._mbFullBody(qm[i].m)).body || qb; } catch (e) { /* 앞부분만 */ } R.w = qbrWhen(qb, qm[i].t); R.w.src = md(qm[i].t) + ' 메일 "' + cut(qm[i].sj, 50) + '"'; }
        if (N[0]) {
            var S = noteSegs(B[0], W), mt = window._meetNotes, prev = B.slice(1), t = N[0].t, nd = +new Date(new Date(t).toDateString()), C = [], L9 = shipsIn(B[0], W, t).filter(function (o) { return o.due >= nd && o.due < now + 50 * DAY; }).sort(function (a, b) { return a.due - b.due; }), dy = L9.map(function (o) { return o.due; }).filter(function (d, i, a) { return a.indexOf(d) === i; }).slice(0, 5); for (var di = 0; di < dy.length; di++) try { C = C.concat((await shipJobs(G, dy[di] - 8 * DAY, 9, planJobs(G, dy[di] - 8 * DAY, 35, null))).filter(function (z) { return z.due === dy[di]; })); } catch (e) { /* 그 출하는 모른다고 적는다 */ }   /* 출하마다 그 무렵의 생산과만 견준다 — 한꺼번에 보면 첫 생산이 두 달 뒤 출하와도 맞는 것으로 나온다 */ S.forEach(function (s) { s.f.forEach(function (f) { if (R.files.indexOf(f) < 0) R.files.push(f); }); });
            L9.forEach(function (o) { if (R.ship.some(function (z) { return z.n === o.n && z.due === o.due && z.name === o.name; })) return; o.gone = R.w && R.w.at > o.due ? 1 : 0; var c = C.filter(function (z) { return +z.n === +o.n && z.due === o.due; })[0] || {}; o.gap = c.plan ? c.plan.due : c.late || 0; o.no = (c.plan || c.fit || {}).no || []; o.fit = c.fit ? c.fit.due : 0; o.made = c.made ? 1 : 0; o.dec = o.gap ? decShip(o.name + ' ' + o.no.join(', ') + ' ' + o.n + '대') : null; R.ship.push(o); });
            if (mt && mt.compare && mt.own) { var jn = function (s) { return mt.own(String(s).replace(/\r?\n[ \t]+(?=on\b)/g, ' ')); }; prev = prev.map(jn); S = noteSegs(jn(B[0]), W); } if (mt && mt.compare) S.forEach(function (s) { var wh = mt.people({ sender: N[0].se, to: N[0].to, cc: N[0].cc }); mt.addRoster(wh, mt.roster(N.map(function (x) { return { sender: x.se, to: x.to, cc: x.cc }; })), s.t); var r = mt.compare(s.t, prev[0] || '', wh, t, prev.slice(1)); [['ours', 1], ['theirs', 0]].forEach(function (g) { r[g[0]].filter(function (o) { return !o.past && o.age <= g[1] && !/complete/i.test(o.x) && !(g[1] && /waiting\s*(on\b.*)?$/i.test(o.x)); }).forEach(function (o) { R[g[0]].push({ h: s.nm, x: cut(o.x, 150), c: o.ctx ? cut(o.ctx, 110) : '', due: o.due || 0, nw: o.isNew }); }); }); });
        }
        if (dom) R.asks = custAsks(A.filter(function (x) { return !x.mine && cu(x.se) && now - x.t < 45 * DAY && N.indexOf(x) < 0 && !/meeting notes/i.test(String(x.b).slice(0, 400)); }).sort(function (a, b) { return b.t - a.t; }), function (k) { return G.T[k] || []; }, us, cu).filter(function (o) { var m = /([A-Z][a-z]+) ([A-Z][a-z]+), please/.exec(o.s); return !m || A.some(function (y) { return us(y.se) && String(y.se).indexOf(m[2]) >= 0 && String(y.se).indexOf(m[1]) >= 0; }); }).map(function (o) { if (o.k === 'pend') { var nu = o.s.match(/\d{3,}/g) || [], me9 = nu.length ? A.filter(function (y) { return y.mine && y.t > o.x.t && y.t < o.x.t + 14 * DAY && /확인\s*(완료|했|됐|됨)|승인/.test(String(y.b).slice(0, 600)) && nu.some(function (n) { return String(y.b).slice(0, 600).replace(/,/g, '').indexOf(n) >= 0; }); }).pop() : null; if (me9) o.me = md(me9.t) + ' 에 본인이 확인됐다고 쓰신 메일이 있습니다'; } o.p = (o.x.ps || []).length === 1 ? o.x.ps[0] : ''; o.mine = R.files.some(function (f) { return f.replace(/\.json$/, '') === o.p; }); return o; }).filter(function (o) { return o.mine || !o.p; });
        return R;
    }
    /** 순수 함수 — R → 물음 [{ q, a, e 영어, src, gap }] */
    function qbrTopics(R) {
        var O = [], nw = R.n ? md(R.n.t) + ' 고객 회의록' : '';
        R.ship.slice(0, 5).forEach(function (o) { var nm = String(o.name).trim() + ' ' + o.n + '대', d = md(o.due), dc = o.dec && o.dec.sure ? md(o.dec.ship) : ''; O.push({ gap: o.gap ? 1 : 0, sq: String(o.name).trim() + ' ' + o.n + '대 ' + d, q: nm + (o.gone ? ', ' + d + ' 에 나갔나?' : ', ' + d + ' 출하는 그대로인가?'), a: o.gap ? (dc ? dc + ' 로 정하셨습니다. 영업이 고객께 먼저 알렸는지 확인하고 말씀하세요.' : '**먼저 정할 것.** 우리 생산 예정(' + md(o.gap) + ')이 ' + d + ' 와 어긋납니다. 정하기 전에는 날짜를 말씀하지 마세요.' + (o.gone ? ' QBR 전에 지나는 날이라, 정하시면 영업이 고객께 먼저 알려야 합니다.' : '')) : o.made ? '우리 일정표에서 먼저 만드는 수량이고 그 생산 날짜는 지났습니다. 실제로 끝났는지, 나갔는지 확인하고 말씀하세요.' : o.fit && o.gone ? '회의록 날짜와 우리 생산 예정이 맞습니다. 실제로 나갔는지 확인하고 말씀하세요.' : o.fit ? '회의록 날짜와 우리 생산 예정이 맞습니다. 생산이 끝났는지 확인하고 말씀하세요.' : '우리 생산 예정을 못 찾았습니다. 회의록 날짜를 다시 약속하지 마시고 확인 뒤 답한다고 하세요.',
            e: o.gap ? (dc ? 'The updated ship date for the ' + o.n + ' units is ' + dc + '.' : 'Let me confirm the ship date for the ' + o.n + ' units and get back to you after the meeting.') : o.gone ? o.n + ' units were planned for ' + d + '. Let me confirm the actual ship date.' : o.fit ? 'As in the last meeting notes, the plan is ' + o.n + ' units on ' + d + '. We will confirm once production is complete.' : 'The last meeting notes show ' + o.n + ' units on ' + d + '. Let me check the current status and get back to you.', src: nw + ' "' + cut(String(o.q || '').replace(/[\s-]+$/, ''), 90) + '"' + (o.gap || o.fit ? ' / 생산 일정 메일 ' + (o.no.length ? o.no.join(', ') + ' ' : '') + md(o.gap || o.fit) : '') }); });
        R.ours.slice().sort(function (a, b) { return (b.nw ? 1 : 0) - (a.nw ? 1 : 0); }).slice(0, 3).forEach(function (o) { O.push({ g: 1, q: o.h + ' — "' + o.x + '" 는 어떻게 됐나?', a: '우리가 할 차례로 적혀 있습니다. 했는지 앱에서 확인하지 못했습니다.' + (o.due ? ' 기한 ' + md(o.due) + '.' : '') + ' 담당께 먼저 확인하세요.', e: 'That action is on our side. Let me check the status and update you.', src: nw + (o.c ? ' · 앞 줄: "' + o.c + '"' : '') }); });
        R.asks.filter(function (o) { return o.k === 'mail' && o.mine; }).slice(0, 3).forEach(function (o) { O.push({ q: '"' + o.s + '"', a: md(o.x.t) + ' 에 부탁받았고, 같은 제목으로 고객께 보낸 답을 못 찾았습니다.', e: 'We received your request on ' + md(o.x.t) + '. Let me check and reply by email.', src: md(o.x.t) + ' ' + cut(o.x.w, 30) + ' 메일 "' + cut(o.x.sj.replace(/\s+/g, ' '), 60) + '"' }); });
        return O;
    }
    /** 답이 똑같은 줄(회의록의 우리 차례)은 번호를 묶어 한 번만 */
    function qbrOne(T, f, g, same) { var a = [], o = []; T.forEach(function (x, i) { if (same && x.sq && !x.gap) { var j = i, L = [x]; if (i && T[i - 1].sq && !T[i - 1].gap && T[i - 1].a === x.a) return; while (T[++j] && T[j].sq && !T[j].gap && T[j].a === x.a) L.push(T[j]); if (L.length > 1) { o.push((i + 1) + '~' + j + '. ' + L.map(function (y) { return y.sq; }).join(' · ') + '\n   → ' + x.a); return; } } if (x.g) { a.push(i + 1); if (a.length === 1) o.push(null); } else o.push((i + 1) + '. ' + f(x)); }); return o.map(function (s) { return s === null ? (a.length > 1 ? a[0] + '~' + a[a.length - 1] : a[0]) + '. ' + g(a.length) : s; }).join('\n'); }
    /** 순수 함수 */
    function qbrSay(k, R, T, q, now) {
        var w = R.w && R.w.at ? '📅 메일에 적힌 QBR 은 **' + wd9(R.w.at) + (R.w.hm ? ' ' + R.w.hm : '') + '** 입니다.' + (R.w.due ? ' ' + wd9(R.w.due) + ' 는 우리 자료를 내는 날입니다.' : '') : '', t = new Date(now); t.setHours(0, 0, 0, 0); var off = R.w && R.w.at && /내일|오늘|모레/.test(q) && Math.round((R.w.at - t) / DAY) !== (/내일/.test(q) ? 1 : /모레/.test(q) ? 2 : 0);
        if (k === 'ask') {
            if (!T.length) return '🎤 고객이 쓴 회의록과 메일에서 내 제품에 남은 물음을 못 찾았습니다. 간트와 사내 이슈로 지어내지 않았습니다.' + (w ? '\n\n' + w : ''); var P9 = R.asks.filter(function (o) { return o.k === 'pend' && o.mine; }), X = R.asks.filter(function (o) { return o.k === 'mail' && !o.p; });
            return (off ? '⚠️ ' + w.replace('📅 ', '') + ' 날짜부터 확인해 주세요.\n\n' : '') + '🎤 **고객이 물을 만한 것 ' + T.length + '가지** — 고객이 쓴 글에서만 골랐습니다\n\n' + T.map(function (o, i) { return (i + 1) + '. ' + (o.gap ? '⚖️ ' : '') + '**' + o.q + '**\n   - ' + o.src; }).join('\n') + (R.theirs.length || P9.length ? '\n\n**고객 쪽 차례로 남은 것** (우리가 되물을 수 있습니다)\n' + R.theirs.slice(0, 4).map(function (o) { return '- ' + o.h + ' — "' + o.x + '"' + (o.c ? ' ← "' + o.c + '"' : ''); }).concat(P9.slice(0, 2).map(function (o) { return '- "' + o.s + '" — ' + o.w + ' 님의 답을 앱에서 못 찾았습니다' + (o.me ? '. 다만 ' + o.me : '') + ' (' + md(o.x.t) + ' ' + cut(o.x.w, 26) + ' 메일)'; })).join('\n') : '') + (X.length ? '\n\n제품 이름이 없는 고객 부탁도 ' + X.length + '건 있습니다: ' + X.slice(0, 2).map(function (o) { return '"' + cut(o.s, 90) + '" (' + md(o.x.t) + ')'; }).join(', ') : '')
                + (R.n ? '\n\n마지막 고객 회의록은 ' + md(R.n.t) + ' 것입니다. 그 뒤 달라진 것이 있을 수 있습니다.' : '') + (w && !off ? '\n' + w : '') + '\n이어서 "답 한 줄씩", "영어로", "숫자 근거", "말하면 안 되는 것만" 이라고 하세요.';
        }
        if (k === 'ans') return '🎤 **답 한 줄씩**\n\n' + qbrOne(T, function (o) { return o.q + '\n   → ' + o.a; }, function (n) { return '회의록에 우리 차례로 적힌 것\n   → 했는지 앱에서 확인하지 못했습니다. 담당께 먼저 확인하세요. 어떤 것인지는 "숫자 근거" 에 있습니다.'; }, 1) + '\n\n확인된 것까지만 적었습니다. "영어로" 라고 하시면 회의에서 하실 말로 바꿉니다.';
        if (k === 'en') return '🎤 **회의에서 하실 말 (영어)**\n\n' + qbrOne(T, function (o) { return o.e; }, function (n) { return n > 1 ? 'Those actions are on our side. Let me check the status and update you.' : 'That action is on our side. Let me check the status and update you.'; }) + '\n\n사내 일과 사람 이름은 넣지 않았습니다.' + (T.some(function (o) { return o.gap; }) ? ' ⚖️ 출하일은 정하신 뒤에 바꾸세요.' : '');
        if (k === 'src') return '🎤 **물음마다 근거**\n\n' + T.map(function (o, i) { return (i + 1) + '. ' + o.q + '\n   - ' + o.src; }).join('\n') + (R.w && R.w.src ? '\n\nQBR 날짜: ' + R.w.src : '');
        var pf = {}; R.files.forEach(function (f) { pf[f.split('_')[0].toLowerCase()] = 1; }); var In = R.I.filter(function (x) { return x.f && pf[String(x.f).split('_')[0].toLowerCase()]; }), g = R.ship.filter(function (o) { return o.gap && !(o.dec && o.dec.sure); }), eco = In.filter(function (x) { return x.ecos && x.at >= +t; }), ap = In.filter(function (x) { return x.kind === 'nudge' && /고객 승인 확인/.test(x.line || ''); }), op = In.filter(function (x) { return /^(nudge|reply)$/.test(x.kind) && ap.indexOf(x) < 0 && /불량|빛샘|깜빡|플리커|flicker|파손|이슈|risk|간섭|탄화|저하|개선|내부/i.test(x.sj + ' ' + x.short); }), sc = function (h, L) { return L.length ? '\n\n**' + h + '**\n' + L.map(function (s) { return '- ' + s; }).join('\n') : ''; }, sh = function (x) { return cut(String(x.short).replace(/\s*\((기한|올린|지금)[^)]*\)/g, ''), 100); };
        if (!g.length && !eco.length && !op.length && !ap.length) sc = (function (s0) { return function (h, L) { return (/늘 말씀/.test(h) ? '\n\n지금 제품에 걸린 것은 따로 못 찾았습니다.' : '') + s0(h, L); }; })(sc); return '🤐 **고객 앞에서 말씀하지 마실 것**' + sc('먼저 정하고 말씀하실 것', g.map(function (o) { return String(o.name).trim() + ' ' + o.n + '대: 회의록은 ' + md(o.due) + ' 출하, 우리 생산 예정은 ' + md(o.gap) + '. 정하기 전에는 새 날짜도, 늦을 수 있다는 말과 까닭도 말씀하지 마세요'; })) + sc('사내에서 아직 진행 중인 것', eco.concat(op).slice(0, 5).map(sh)) + sc('확인 안 된 것 (됐다고 말씀하지 마세요)', ap.map(sh).concat(R.asks.filter(function (o) { return o.k === 'pend' && o.mine; }).map(function (o) { return '"' + o.s + '" — ' + (o.me ? '고객 답은 앱에 없고, ' + o.me : '답을 못 찾음'); })).slice(0, 4)) + sc('늘 말씀하지 않는 것', ['원가와 부품 값, 공급사 이름', '사내 생산 날짜와 결재 상태', '누구 때문에 늦는지, 동료 이름']) + '\n\n할 일 목록과 고객 메일에서 찾은 것이라 빠진 것이 있을 수 있습니다.';
    }
    async function qbr(q0, k) {
        push('user', q0); var R = k !== 'ask' && QBR9 ? QBR9.R : null, T = R ? QBR9.T : null; if (!R) { var b = push('ai', '🎤 고객 회의록과 고객 메일을 읽는 중…', { pending: true }), off = function () { var i = window._ganttQaHistory.indexOf(b); if (i >= 0) window._ganttQaHistory.splice(i, 1); }; try { R = await qbrGet(); T = qbrTopics(R); off(); } catch (e) { off(); say('⚠️ 모으지 못했습니다 — ' + String(e && e.message || e).slice(0, 80)); return true; } }
        say(qbrSay(k, R, T, q0, Date.now())); QBR9 = { at: Date.now(), msg: SAID, R: R, T: T }; return true;
    }
    /* 🔧 설계변경 결재 현황 뒤에 하는 말(2026-12-31) — 메일을 써 달라는데 현황을 또 주고, "뭐 남았어" 에 두 건 중 한 건만 말했다.
       문서함을 번호로 그때마다 다시 읽는다. "끝났대" 는 들으신 말로만 적고, 문서함이 완료일 때만 끝났다고 한다 */
    var ECF9 = null, ECN9 = /ECO\d{4}[A-Z]{2}\d{2}/g;
    function ecn9(n) { return /^ECO\d{4}[A-Z]{2}\d{2}$/.test(n); }
    function ecfCtx() { var z = (window._ganttQaHistory || []).slice(-1)[0], t = z && z.role !== 'user' ? String(z.text || '') : ''; if (ECF9 && ECF9.msg === z && Date.now() - ECF9.at < 18e5) return ECF9; var tb9 = /^🔖 (🗓[^\n]*\n+)?⏳ \*\*아직 안 끝난 결재/.test(t); if (!/^🔧/.test(t) && !tb9) return null; var N = (t.match(ECN9) || []).filter(function (n, i, a) { return a.indexOf(n) === i; }).concat(tb9 ? ecfRows(t) : []); return N.length && N.length <= (tb9 ? 6 : 4) ? { nos: N, txt: t, claim: [] } : null; }
    /** 순수 함수 — 결재 표에서 설계변경 번호가 없는 문서의 제목 */
    function ecfRows(t) { return String(t).split('\n').map(function (l) { return /^\| \d+\/\d+ \|/.test(l) ? l.split('|')[2].trim() : ''; }).filter(function (s, i, a) { return s && !/ECO\d{4}[A-Z]{2}\d{2}/.test(s) && a.indexOf(s) === i; }); }
    /** 순수 함수 — t 는 바로 앞 답. 이름을 부르면 그 답에 나온 분일 때만 */
    function ecfAsk(q, t) {
        q = String(q || '').trim(); if (!q || q.length > 40) return ''; var nm = /([가-힣]{2,4})\s*(?:책임|매니저|팀장)?\s*님/.exec(q); if (nm && String(t).indexOf(nm[1]) < 0) return '';
        if (/(달라고|부탁한다고|부탁드린다고|재촉|독촉)/.test(q) && /결재|승인|빨리|서둘러|처리/.test(q) && /(해|말해|전해|보내|써)\s*(줘|주세요)|메일/.test(q)) return 'mail'; if (nm && /(해|처리|결재|승인)\S{0,2}\s*\S{0,3}(준대|주신대|준다고|주신다고|주겠대|주겠다|주신댔|준댔|한대|하신대|한다고|하신다고|하겠대|하겠다고)\S{0,4}[.!]*$/.test(q)) return 'prom';
        if (/(안|못)\s*(끝나|되|나|떨어지)\S*면|안\s*끝난\s*채|늦어지면|밀리면/.test(q) && !/메일/.test(q)) return 'late'; if (/누구\s*(한테\s*)?(차례|있|걸|막)|누가\s*(들고|잡고|안\s*(했|하))|어디(서|에)\s*(막|멈|걸|있)/.test(q)) return 'left'; if (/메일/.test(q) && /써|작성|초안/.test(q)) return nm || /차례|결재|확인|두\s*분|그\s*분|올린/.test(q) ? 'mail' : ''; if (/전화/.test(q) && /말|멘트|뭐라/.test(q)) return 'call';
        if (/생산/.test(q) && /(해도|들어가도|시작해도|진행해도)\s*(돼|되|괜찮)|가능/.test(q)) return 'go'; if (/(뭐|뭘|무엇|누가|누구|몇\s*건)\S*\s*(남았|남아)|남은\s*(거|건|것|사람|분)/.test(q)) return 'left';
        if (!/[?？]\s*$/.test(q) && /(끝났|끝냈|났|결재했|승인했|눌렀|완료됐|완료했)\S{0,4}[.!]*$/.test(q) && (nm || /결재|승인|둘\s*다|두\s*건|다\s/.test(q))) return 'said'; return '';
    }
    function ecfQ(q) { var c = ecfCtx(); return c ? ecfAsk(q, c.txt) : ''; }
    /** 제품마다 생산 날짜 — 하루 차이도 한 날짜로 묶지 않는다 */
    function ecfPl(o, f) { return o.no.map(function (n) { return n + ' ' + f((o.days || {})[n] || o.due); }).join(', '); }
    /** 순수 함수 — R = [{ no, who, turn: [이름], done, bad, chg }], o = { due, no: [제품], asm, claim, now } */
    function ecfSay(k, R, o, q) {
        var O = R.filter(function (r) { return !r.done; }), day = function (t) { var d = Math.round((t - o.now) / DAY); return md(t) + (d === 0 ? '(오늘)' : d === 1 ? '(내일)' : ''); }, w = function (r) { return r.turn.join(', '); }, cl = function (r) { return r.turn.some(function (n) { return (o.claim || []).indexOf(n) >= 0; }); };
        var ln = function (r) { return '- **' + r.no + '**' + (r.chg ? ' ' + r.chg : '') + ' — ' + (r.bad ? '반려·회수됨' : w(r) + ' 님 차례') + ', 올린 분 ' + r.who + (cl(r) ? ' · 끝났다고 들으셨지만 문서함은 아직입니다' : r.turn.some(function (n) { return (o.prom || {})[n]; }) ? ' · ' + r.turn.filter(function (n) { return (o.prom || {})[n]; }).join(', ') + ' 님이 해 주신다고 들으심(' + r.turn.map(function (n) { return (o.prom || {})[n]; }).filter(Boolean)[0] + '), 문서함은 아직입니다' : ''); }, dn = R.filter(function (r) { return r.done; }), pd = o.due ? '\n\n🏭 생산 ' + ecfPl(o, day) + (o.asm ? ', 사전 조립 ' + day(o.asm) : '') + ' (예정)' : '', ok = dn.length ? '\n\n✅ 완료: ' + dn.map(function (r) { return r.no; }).join(', ') : '', src = '\n\n방금 그룹웨어 결재 문서함에서 읽었습니다.';
        if (!O.length) return '🔧 **' + (k === 'go' ? '결재는 다 끝났습니다. 생산해도 되는지는 이것만으로 알 수 없습니다' : (R.length > 1 ? R.length + '건 모두' : R[0].no) + ' 완료로 되어 있습니다') + '**' + ok + pd + '\n\nBOM 반영과 바뀐 자재가 들어왔는지는 앱이 보지 못합니다. ' + R.map(function (r) { return r.who; }).filter(function (n, i, a) { return a.indexOf(n) === i; }).join(', ') + ' 님께 확인해 주세요.' + src;
        var h = k === 'said' ? '문서함에는 아직 끝나지 않은 것으로 나옵니다' : k === 'go' ? '아직 결재가 끝난 것으로 보이지 않습니다' : k === 'late' ? '생산 전에 안 끝나면 어떻게 할지 먼저 정해 두셔야 합니다' : k === 'prom' ? '말씀은 들었지만 아직 끝난 것은 아닙니다' : '결재가 남은 ' + (O.some(function (r) { return r.ttl; }) ? '문서 ' : '설계변경 ') + O.length + '건', two = k === 'prom' ? O.filter(function (r) { return r.turn.some(function (n) { return String(q).indexOf(n) >= 0; }); }) : [];
        if (k === 'said') { var T = O.filter(function (r) { return r.turn.some(function (n) { return String(q).indexOf(n) >= 0; }); }); if (!T.length && /[가-힣]{2,4}\s*(책임|매니저|팀장)?\s*님/.test(q)) h = '말씀하신 분 차례는 지나갔습니다. 남은 것은 ' + O.length + '건입니다'; }
        return '🔧 **' + h + '**\n\n' + O.map(ln).join('\n') + ok + pd + (two.length > 1 ? '\n\n그분 차례가 ' + two.length + '건입니다. 모두 해 주신다는 말씀인지 확인해 주세요.' : '') + (k === 'late' ? '\n\n**정해 두실 것**\n- 바뀐 부품으로 만들지, 이전 부품으로 만들지, 생산을 미룰지\n- 이전 부품으로 만들면 나중에 바꿔 넣어야 하는지\n\n결재가 늦었을 때 생산이 실제로 어떻게 되는지는 앱에 적힌 것이 없어 말씀드리지 못합니다. 올린 분' + (function (W) { return W.length ? '(' + W.join(', ') + ' 님)' : ''; })(O.map(function (r) { return r.who; }).filter(function (n, i, a) { return n && a.indexOf(n) === i; })) + '과 생산 담당께 물어보세요.' : '') + (k === 'go' ? '\n\n이 변경을 넣지 않고 만들어도 되는지는 앱이 판단할 수 없습니다. 올린 분과 생산 담당께 확인해 주세요.' : '') + src + '\n이어서 "지금 차례인 분께 메일 써줘", "전화로 할 말만".';
    }
    /** 순수 함수 — 차례인 분마다 전화로 할 말 */
    function ecfCall(R, o, my, hon9) {
        var H = {}, P = []; R.filter(function (r) { return !r.done && !r.bad; }).forEach(function (r) { r.turn.forEach(function (n) { if (!H[n]) P.push(n); (H[n] = H[n] || []).push(r); }); });
        var d = function (t) { var n = Math.round((t - o.now) / DAY); return n === 0 ? '오늘' : n === 1 ? '내일' : md(t); };
        return P.map(function (n) { return '**' + hon9(n) + '께**\n"' + my + '입니다. ' + (o.due >= o.now ? '생산이 ' + ecfPl(o, d) + (o.asm >= o.now ? '이고 사전 조립이 ' + d(o.asm) : '') + '입니다. ' : '') + (H[n].some(function (r) { return r.ttl; }) ? '' : '설계변경 ') + H[n].map(function (r) { return r.no + (r.chg ? '(' + r.chg + ')' : ''); }).join(', ') + ' 결재가 ' + hon9(n).replace(n, '').trim() + ' 차례로 보여 전화드렸습니다. ' + (o.asm >= o.now || o.due >= o.now ? '그 전에 가능하실까요? ' : '언제쯤 가능하실까요? ') + '걸리는 것이 있으면 말씀해 주세요."'; }).join('\n\n');
    }
    /** 순수 함수 — 여러 분께 한 통 */
    function ecfMail(R, o, my, W, up) {
        var O = R.filter(function (r) { return !r.done && !r.bad; });
        return '안녕하십니까 ' + my + ' 입니다.\n' + W.join(', ') + ' !\n' + (o.due >= o.now ? '생산이 ' + ecfPl(o, md) + (o.asm >= o.now ? ', 사전 조립이 ' + md(o.asm) : '') + ' 예정인데, 아래 ' : '아래 ') + (O.some(function (r) { return r.ttl; }) ? '문서가' : '설계변경이') + ' 아직 결재 중이어서 여쭙습니다.\n\n' + O.map(function (r) { return '- ' + r.no + (r.chg ? ' ' + r.chg : '') + ' : ' + r.who + ' 님 올림, 지금 ' + r.turn.join(', ') + ' 님 차례'; }).join('\n') + '\n\n' + (up ? '생산 전에 결재와 BOM 반영이 끝날 수 있는지' : (o.asm >= o.now ? '사전 조립' : '생산') + ' 전에 결재가 가능하신지') + ', 막힌 부분이 있으면 무엇인지 알려 주시기 바랍니다.\n수고하십시요.';
    }
    async function ecf(q0, k) {
        var c = ecfCtx(), cm = c.claim || [], pm = Object.assign({}, c.prom || {}); push('user', q0); var b = push('ai', '🔧 결재 문서함을 다시 읽는 중…', { pending: true }), t = '', off = function () { var i = window._ganttQaHistory.indexOf(b); if (i >= 0) window._ganttQaHistory.splice(i, 1); }, end = function () { ECF9 = { at: Date.now(), msg: SAID, nos: c.nos, txt: c.txt + ' ' + t, claim: cm, prom: pm }; return true; };
        try {
            var R = await Promise.all(c.nos.map(async function (n) { var j = await (await fetch('http://127.0.0.1:5000/gw/approval/doclist?box=all&searchtype=title&duration=6&limit=10&keyword=' + encodeURIComponent(ecn9(n) ? n : n.slice(0, 30)))).json(), d = ((j || {}).docs || []).filter(function (x) { return String(x.title).replace(/<[^>]*>/g, '').replace(/\|/g, '/').indexOf(n) >= 0; })[0]; if (!d) throw new Error(cut(n, 30) + ' 문서를 찾지 못함'); return { ttl: !ecn9(n), no: ecn9(n) ? n : cut(n, 60), id: d.id, who: d.drafterName || '', turn: String(d.currentUsers || '').trim().split(/[\s,]+/).filter(Boolean), done: /완료/.test(d.status || ''), bad: /반려|회수|취소/.test(d.status || ''), chg: '' }; }));
            var K = null, G = null, asm = 0, dys = {}; try { var T9 = await todo({ max: 80, ms: 15000 }), pk = TODO9 && T9.ok ? await TODO9.p : null; if (pk) { G = pk.G; K = (pk.C.filter(function (x) { return x.ecoO && x.ecoO.D.some(function (d) { return c.nos.some(function (n) { return String(d.title).indexOf(n) >= 0; }); }); })[0] || {}).ecoO || null; if (K) { (T9.items || []).forEach(function (x) { if (x.kind === 'plan' && x.due) K.no.forEach(function (n) { if (String(x.sj).indexOf(n) >= 0) dys[n] = Math.min(dys[n] || 9e15, x.due); }); }); var m = (T9.items || []).filter(function (x) { return x.kind === 'plan' && K.no.some(function (n) { return String(x.sj).indexOf(n) >= 0; }); }).map(function (x) { return /사전 조립·검토 (\d+)\/(\d+)/.exec(x.line); }).filter(Boolean)[0]; if (m) { asm = new Date(new Date(K.due).getFullYear(), m[1] - 1, +m[2]); asm = +asm > K.due ? 0 : +asm; } R.forEach(function (r) { var d = K.D.filter(function (x) { return String(x.title).indexOf(r.no) >= 0; })[0]; if (d && d.chg9) r.chg = d.chg9.s; }); } } } catch (e) { /* 생산 일정을 못 읽으면 결재만 */ }
            var o = { due: K ? K.due : 0, no: K ? K.no : [], days: dys, asm: asm, claim: cm, prom: pm, now: t00() }, O = R.filter(function (r) { return !r.done && !r.bad; }), my = (G && G.my) || (window.getActiveUserName && window.getActiveUserName()) || ''; off();
            if (k === 'said') { var A = [].concat.apply([], O.map(function (r) { return r.turn; })), nq = A.filter(function (n) { return q0.indexOf(n) >= 0; }); cm = cm.concat(nq.length ? nq : /님/.test(q0) ? [] : A); o.claim = cm; }
            if (k === 'prom') { [].concat.apply([], O.map(function (r) { return r.turn; })).forEach(function (n) { if (q0.indexOf(n) >= 0) pm[n] = (/오늘|내일|모레|이번\s*주|다음\s*주|\d+\/\d+|오전|오후/.exec(q0) || ['날은 모름'])[0]; }); }
            var cutT = ''; if ((k === 'mail' || k === 'call') && O.some(function (r) { return !r.ttl; }) && O.some(function (r) { return r.ttl; }) && !O.some(function (r) { return r.turn.concat(r.who).some(function (n) { return n && q0.indexOf(n) >= 0; }); })) { cutT = '\n\n생산과 얽힌 설계변경만 적었습니다. 뺀 문서: ' + O.filter(function (r) { return r.ttl; }).map(function (r) { return r.no; }).join(', '); O = O.filter(function (r) { return !r.ttl; }); }
            if (k === 'call' && O.length) { t = '📞 **전화로 하실 말**\n\n' + ecfCall(O, o, my, hon) + cutT; say(t); return end(); }
            if (k === 'mail' && O.length) {
                var up = /올린/.test(q0), W = [].concat.apply([], O.map(function (r) { return up ? [r.who] : r.turn; })).filter(function (n, i, a) { return n && a.indexOf(n) === i; }), one = [].concat.apply([], O.map(function (r) { return r.turn.concat(r.who); })).filter(function (n) { return q0.indexOf(n) >= 0; })[0]; if (one) { W = [one]; up = O.some(function (r) { return r.who === one; }); O = O.filter(function (r) { return r.who === one || r.turn.indexOf(one) >= 0; }); }
                var E = W.map(function (n) { return G ? mailOf(G, n) : ''; }), miss = W.filter(function (n, i) { return !E[i]; }), to = E.filter(Boolean).join(', '), sj = (o.no.length ? o.no.join(', ') + ' 생산 전 ' : '') + (O.some(function (r) { return r.ttl; }) ? '' : '설계변경 ') + '결재 확인 요청 (' + O.map(function (r) { return cut(r.no, 30); }).join(', ') + ')', bd = ecfMail(O, o, my, W.map(hon), up);
                t = '✉️ **' + W.map(hon).join(', ') + '께 보내실 메일** (아직 보내지 않았습니다)\n\n받는 사람: ' + (to || '[받는 분]') + (miss.length ? '\n⚠️ 메일 주소를 하나로 못 정한 분: ' + miss.join(', ') : '') + '\n제목: ' + sj + '\n\n' + bd + (o.due && o.due - o.now <= 3 * DAY ? '\n\n생산이 코앞이라 메일보다 전화가 빠릅니다. "전화로 할 말만" 이라고 하세요.' : '') + cutT;
                var d9 = !to || miss.length || window._tgqaRemote || !window._qaMakeWriteDraft ? null : window._qaMakeWriteDraft('gw_mail_send', { to: to, subject: sj, body: bd }, { steps: [{ rows: E.map(function (e) { return { email: e }; }) }], question: '메일 초안' });
                if (d9 && d9.ok && window._ganttQaShowConfirmButtons) { window._ganttQaShowConfirmButtons(t + '\n\n아래 [✅ 발송]을 누르셔야 나갑니다. 보내면 되돌릴 수 없습니다.', [{ label: '✅ 발송', value: '발송', style: 'confirm' }, { label: '취소', value: '쓰기취소', style: 'cancel' }]); SAID = window._ganttQaHistory[window._ganttQaHistory.length - 1]; OURS.push(SAID); if (window._renderGanttQaMessages) window._renderGanttQaMessages(); } else say(t); return end();
            }
            t = ecfSay(k === 'mail' || k === 'call' ? 'left' : k, R, o, q0); say(t); return end();
        } catch (e) { off(); say('⚠️ 결재 문서함을 읽지 못해 끝났는지 알 수 없습니다 — ' + String(e && e.message || e).slice(0, 80)); return true; }
    }
    function listAct(q) { var o = listOf(); return o ? listPick(q, o.W, o.C) : []; }
    async function listWrite(q0) {
        var A = listAct(q0); if (!A.length) return false; return await pokeCards(q0, listOf().G, A, '목록에서 고르신 메일');
    }
    // "김견본 책임한테 올라갔는지 물어봐줘" — 조회가 아니라 그분께 보낼 글이다(2026-12-29: 결재선을 다시 조회하고 메일은 안 썼다). 그분께 여쭐 결재·설계변경 카드가 있을 때만 받는다
    function upAsk(q) {
        q = String(q || '').trim(); if (q.length > 60 || !/(올라갔|올렸|올리셨|상신|결재)/.test(q) || !(/(물어|여쭤|여쭈|확인)\S{0,3}\s*(봐\s*)?(줘|주세요|메일|달라)/.test(q) || /메일\S?\s*(하나\s*)?(써|작성|보내)/.test(q))) return '';
        var m = /^(?:그럼\s+|이제\s+)?([가-힣]{2,4}?)\s*(?:책임매니저|책임|매니저|팀장|부장|차장|과장|대리)?\s*님?\s*(?:한테|에게|께)\s/.exec(q); return m && bookOf().some(function (b) { return b.name === m[1] && b.name !== b.dept; }) ? m[1] : '';
    }
    function upCards(C, nm) { return C.filter(function (c) { return (c.vw9 || c.eco9 || c.kind === 'apv') && emails(c.to).length && String(c.who).split(/\s*,\s*/).indexOf(nm) >= 0; }); }
    async function upWrite(q0) {
        var nm = upAsk(q0); if (!nm) return false; var b = push('ai', '🧑‍💼 ' + nm + ' 님께 여쭐 것을 찾는 중…', { pending: true }), A = [], d = null;
        try { var r = await todo({ max: 80, ms: 40000 }); if (r.ok) { d = await TODO9.p; A = upCards(d.C, nm).map(function (c) { return ecoOnly(d.G, c, nm); }); } } catch (e) { A = []; }
        var i = window._ganttQaHistory.indexOf(b); if (i >= 0) window._ganttQaHistory.splice(i, 1); if (!A.length) return false;
        return await pokeCards(q0, d.G, A, nm + ' 님께 여쭐 메일');
    }
    // "내 제품 날짜만 알려 달라고 메일 써줘" — AI 가 남의 제품을 물었다(2026-12-29). 내 제품과 아는 생산일을 코드가 적고, 일정을 보낸 분께 맞는지 여쭙는다
    function planAsk(q) { q = String(q || ''); return q.length <= 70 && /(?:^|\s)(내|제|우리)\s*제품/.test(q) && /생산|날짜|일정/.test(q) && /메일|물어|여쭤/.test(q) && /써|작성|줘|주세요/.test(q) && !/출하|고객|업체/.test(q) ? { tell: !/써|작성|물어|여쭤|보내|초안|달라고/.test(q), who: (bookOf().filter(function (b) { return b.name !== b.dept && b.name.length > 1 && q.indexOf(b.name) >= 0; })[0] || {}).name || '' } : null; }
    function planCard(G, L, nm) {
        L = (L || []).filter(function (p) { return !nm || (p.nw ? p.nw.w : p.w) === nm; }); if (!L.length) return null; var w = L[0].nw ? L[0].nw.w : L[0].w; L = L.filter(function (p) { return (p.nw ? p.nw.w : p.w) === w; });
        var nw = L[0].nw, to = mailOf(G, w); if (!to || w === G.my) return null;
        return { kind: 'nudge', plq: 1, news: 1, nof: 1, cc: '', key: 'p|' + (nw ? Math.round(nw.t / 6e4) : L[0].t), k: '', x: { t: nw ? nw.t : L[0].t, sj: nw ? nw.sj : '생산 일정', se: '', to: '', b: '' }, from9: w, sj: '내 제품 생산 날짜 확인', txt: '', f: '', who: w, to: to, t: nw ? nw.t : L[0].t, ask: [], rows: [], age: 0, score: 990, work: ['생산일 확인', 0, 20], why: '내 제품 생산 날짜 확인', subject: L.map(function (p) { return p.no.join(', '); }).join(', ') + ' 생산 날짜 확인 요청',
            body: '안녕하십니까 ' + (G.my || '') + ' 입니다.\n' + hon(w) + ' !\n' + (nw ? md(nw.t) + ' 에 보내주신 생산 일정 메일 잘 받았습니다.\n' : '') + '제가 맡은 제품의 생산 날짜가 아래에서 바뀌었는지 확인 부탁드립니다.\n\n' + L.map(function (p) { return '- ' + p.no.join(', ') + ': ' + (p.say || md(p.due)) + ' 생산' + (p.prep ? ', 사전 조립·검토 ' + md(p.prep) : '') + ' (' + md(p.t) + ' 메일 기준)'; }).join('\n') + '\n\n바뀐 것이 있으면 새 날짜를 알려 주시기 바랍니다.\n수고하십시요.' };
    }
    /** "그 일정 메일에서 내 제품 날짜 알려줘" — 못 읽었으면 그렇게 말하고, 앱이 아는 날짜를 어느 메일 것인지와 함께 */
    function planTell(L, nm) {
        L = (L || []).filter(function (p) { return !nm || (p.nw ? p.nw.w : p.w) === nm; }); if (!L.length) return ''; var n = (L.filter(function (p) { return p.nw; })[0] || {}).nw, b = L[0], row = function (p) { return '- ' + p.no.join(', ') + ': ' + (p.say || md(p.due)) + ' 생산' + (p.prep ? ', 사전 조립·검토 ' + md(p.prep) : ''); };
        return (n ? '📅 **' + md(n.t) + ' ' + n.w + ' 님 일정 메일은 앱에 앞부분만 보여, 내 제품 날짜를 읽지 못했습니다.** 메일을 열어 확인해 주세요.\n\n**그 전에 온 ' + md(b.t) + ' ' + b.w + ' 님 메일의 날짜**(바뀌었을 수 있습니다)' : '📅 **' + md(b.t) + ' ' + b.w + ' 님 메일에 적힌 내 제품 날짜입니다**') + '\n' + L.map(row).join('\n') + (n ? '\n\n"' + n.w + ' 님께 내 제품 생산 날짜 물어보는 메일 써줘" 라고 하시면 초안을 만듭니다.' : '');
    }
    async function planWrite(q0) {
        var o = planAsk(q0); if (!o) return false; var b = push('ai', '🧑‍💼 내 제품의 생산 날짜를 찾는 중…', { pending: true }), c = null, d = null;
        try { var r = await todo({ max: 80, ms: 40000 }); if (r.ok) { d = await TODO9.p; c = planCard(d.G, d.plan, o.who); } } catch (e) { c = null; }
        var i = window._ganttQaHistory.indexOf(b); if (i >= 0) window._ganttQaHistory.splice(i, 1); if (o.tell) { var tl9 = d ? planTell(d.plan, o.who) : ''; if (!tl9) return false; push('user', q0); say(tl9); LIST9 = null; return true; } return c ? await pokeCards(q0, d.G, [c], '생산 날짜를 여쭐 메일') : false;
    }
    /* 🚢 "출하 날짜가 생산이랑 안 맞는 거 영업에 알리는 메일 써줘"(2026-12-30) — 할 일에 같은 메일이 준비돼 있는데 AI 가 새로 쓰며 '새 일정부터 확인' 을 빠뜨렸다 */
    function shipAsk(q) { q = String(q || ''); return q.length <= 80 && /출하/.test(q) && /안\s*맞|어긋|빠르|이르|늦|앞서|차이|충돌/.test(q) && /생산|영업/.test(q) && /메일/.test(q) && /써|작성|초안/.test(q) || salesQ9(q); }
    function salesQ9(q) { q = String(q || ''); return q.length <= 60 && /영업\S{0,4}(에|께|한테|에게|님)(\s|$)/.test(q) && /출하/.test(q) && /알려|알리|조정|바뀌|바꿔|변경|확인|물어|다시/.test(q) && /메일/.test(q) && /써|작성|초안/.test(q); }
    /** 말에 적힌 제품·날짜와 맞는 카드만 — 다른 제품을 짚었으면 비운다 */
    function shipPick(C, q) {
        var L = C.filter(function (c) { return c.shipc; }), n = String(window._qaNorm ? window._qaNorm(q) : q).toLowerCase(), W = (n.match(/[a-z]{4,}|(?<!\d)5\d{5}(?!\d)/g) || []), D = []; q.replace(/(\d{1,2})\s*(?:\/|월\s*)(\d{1,2})/g, function (_, a, b) { D.push(+a + '/' + +b); return ''; });
        return L.filter(function (c) { var t = (c.sj + ' ' + c.f).toLowerCase(); return (!W.length || W.some(function (w) { return t.indexOf(w) >= 0; })) && (!D.length || D.indexOf(md(c.shipDue)) >= 0); });
    }
    async function shipWrite(q0) {
        if (!shipAsk(q0)) return false; var b = push('ai', '🚢 출하와 생산 날짜를 맞춰 보는 중…', { pending: true }), A = [], d = null;
        try { var r = await todo({ max: 80, ms: 40000 }); if (r.ok) { d = await TODO9.p; A = shipPick(d.C, q0); if (!A.length) A = shipPick(shipCards(d.G, (await missShips()).filter(function (x) { return x.raw; }).map(function (x) { return x.raw; }), mem()), q0); } } catch (e) { A = []; }
        var i = window._ganttQaHistory.indexOf(b); if (i >= 0) window._ganttQaHistory.splice(i, 1); if (!A.length && salesQ9(q0)) { push('user', q0); say('이 출하를 맡은 영업 담당을 정하지 못했거나, 이미 알리신 메일이 있어 글을 만들지 않았습니다.\n받는 분을 말씀해 주세요. 예: "[이름] 님께 출하일 확인 메일 써줘"'); return true; } return A.length ? await pokeCards(q0, d.G, A, '출하일을 여쭐 메일') : false;
    }
    /* ✉️ "○○ 님께 그 파일 다시 보내 달라는 메일 써줘"(2026-12-30) — 할 일 목록에 이미 있는 건이면 준비된 초안으로. AI 가 쓰면 제품 번호와 언제까지인지가 빠졌다.
       받는 분과 낱말이 맞는 것만 고르고, 하나로 안 정해지면 넘긴다. 전할 말을 직접 적은 것은 받지 않는다 */
    function toldQ(q) {
        q = String(q || ''); if (q.length > 70 || !/메일/.test(q) || !/써|작성|초안/.test(q) || !/다시\s*보내|보내\s*(달|주)|여쭤|여쭙|물어|확인|알려\s*(달|주)|재촉|부탁|요청/.test(q) || /라고|내용은|[:：]|회신|답장|번\s*메일|감사|축하|결재\s*(부탁|요청)/.test(q)) return null;
        var m = /^\s*([가-힣]{2,4}?)\s*(책임매니저|책임|선임|매니저|수석|팀장|차장|부장|이사)?\s*(님|씨)?\s*(께|한테|에게)\s*(.+?)\s*메일/.exec(q); if (!m || !bookOf().some(function (b) { return b.name === m[1] && b.name !== b.dept; })) return null;
        var W = (m[5].match(/[A-Za-z]{2,}|\d{4,}|[가-힣]{2,}/g) || []).map(function (w) { return w.replace(/(으로|에서|에게|까지|부터|으면|는지|을|를|은|는|이|가|의|에|도|만|건)$/, ''); }).filter(function (w) { return w.length > 1 && !/^(다시|한번|보내|달라|주시|여쭤|여쭙|물어|확인|알려|재촉|부탁|요청|그거|그것|파일|내용|언제|있는|해달|하라|관련|대해|대한|됐는|되었)/.test(w); });
        return W.length ? { nm: m[1], W: W } : null;
    }
    function toldPick(L, W) {
        var S = L.map(function (c) { var t = [c.sj, c.why, c.subject, c.body, c.x && c.x.b].join(' ').toLowerCase(), n = W.filter(function (w) { return t.indexOf(w.toLowerCase()) >= 0; }); return { c: c, n: n.length, hard: W.filter(function (w) { return /[A-Za-z0-9]/.test(w); }).every(function (w) { return n.indexOf(w) >= 0; }) }; }).filter(function (z) { return z.hard && z.n && z.n >= W.length * 0.6; }).sort(function (a, b) { return b.n - a.n; });
        return S.length && (S.length === 1 || S[0].n > S[1].n) ? S[0].c : null;
    }
    async function toldWrite(q0) {
        var o = toldQ(q0); if (!o) return false; var b = push('ai', '✉️ ' + o.nm + ' 님께 여쭐 것을 찾는 중…', { pending: true }), c = null, G = null;
        try { await forOne(o.nm, null, function (z) { G = z.G; c = toldPick(withCards(z).filter(function (y) { return y.kind && (notYet(y) || y.kind === 'nudge'); }), o.W); return ''; }, function () { return []; }); AWL9 = null; } catch (e) { c = null; }
        var i = window._ganttQaHistory.indexOf(b); if (i >= 0) window._ganttQaHistory.splice(i, 1); return c ? await pokeCards(q0, G, [c], o.nm + ' 님께 여쭐 메일') : false;
    }
    /* ➕ 할 일 답 바로 뒤의 "그 밖에 뭐 있어" — AI 는 접힌 것이 무엇인지 몰라 남의 메일을 섞어 냈다(2026-12-30 실측). 접어 둔 줄을 그대로 편다 */
    function restQ(q) { return /^\s*(그럼\s*)?(그\s*밖에|그\s*외에?|나머지|접힌\s*(거|것))\s*(\d+\s*건)?\S?\s*(는|은|도|엔|에는)?\s*(또\s*|더\s*)?(뭐|무엇|뭔|다|전부|모두|보여|알려|있)?[가-힣\s]{0,12}[?.!]*\s*$/.test(String(q || '')) && !/메일|써|보내/.test(q); }
    function moreQ9(q) { return /^\s*(그럼\s*)?(더(\s*자세히)?|자세히|자세하게|전부|모두|다|나머지|접은\s*(거|것))\s*(좀\s*|다\s*)?(보여|알려|펼쳐|보자|볼래)\S*\s*(줘|주세요)?\s*[?.!]*\s*$|^\s*(더|자세히)\s*[?.!]*\s*$/.test(String(q || '')); }
    function restOn(q) { var z = (window._ganttQaHistory || []).slice(-1)[0]; return !!(LIST9 && z === LIST9.msg && Date.now() - LIST9.at < 18e5 && (LIST9.more && LIST9.more.length && restQ(q) || (LIST9.full9 || LIST9.all9) && (restQ(q) || moreQ9(q)))); }
    function restSay(M) {
        var W = [], n = M.reduce(function (a, g) { return a + g.L.length; }, 0), t = '➕ **접어 두었던 ' + n + '건입니다**' + M.map(function (g) { return '\n\n**' + g.h + '**\n' + g.L.map(function (o) { var c = CARD9.get(o.x); if (!c || !emails(c.to).length) return '- ' + o.t; W.push(c); return W.length + '. ' + o.t; }).join('\n'); }).join('');
        return { t: t + (W.length ? '\n\n"1번 메일 써줘" 라고 하시면 초안까지 만듭니다. 번호는 이 답의 번호입니다.' : ''), W: W };
    }
    /** 막힌 업무 — js/109 가 고른 오늘 볼 것에서(AI 없음). 휴일 뒤 첫날 답의 전체 보기에만 붙인다 */
    async function blkSay9() {
        if (!window._qaPickToday) return ''; var a = ''; try { a = await Promise.race([Promise.resolve(window._qaPickToday('오늘 할 일 우선순위 정해줘')), new Promise(function (z) { setTimeout(z, 9000, ''); })]); } catch (e) { a = ''; }
        var L = String(a || '').split(/\n\n고른 기준/)[0].split(/\n(?=\d+\. )/).filter(function (z) { return !/이미 풀렸는지/.test(z); }).join('\n').split('\n').filter(function (l) { return /^\d+\. \*\*/.test(l); }).slice(0, 3).map(function (l) { return l.replace(/^\d+\. /, '- '); }); return L.length ? '\n\n**막힌 업무**\n' + L.join('\n') : '';
    }
    async function restOpen(q0) { push('user', q0); if (LIST9.full9) { var f9 = LIST9, bk9 = f9.full9.blk ? await blkSay9() : ''; say(f9.full9.t + bk9); LIST9 = { at: Date.now(), msg: SAID, G: f9.G, W: f9.full9.W, C: f9.C, wo: null, bef: f9.bef, more: f9.full9.more, sy: f9.sy, all9: f9.full9 }; if (f9.sy) { LASTDU9 = LIST9; LASTDU9.m0 = SAID; } return true; } var o = LIST9; if (!(o.more && o.more.length) && o.all9) { say('더 있는 것은 없습니다. 지금 목록은 이렇습니다.\n\n' + o.all9.t); o.at = Date.now(); o.msg = SAID; if (o === LASTDU9) o.m0 = SAID; return true; } var s = restSay(o.more); say(s.t); LIST9 = { at: Date.now(), msg: SAID, G: o.G, W: s.W, C: o.C, wo: null }; return true; }
    /* 🏭 "<제품 번호> 생산 전에 남은 일"(2026-12-30) — AI 는 사전 조립 날을 생산일로 적고 결재 중인 설계변경 하나를 빠뜨렸다.
       제품 번호로 결재 본문을 찾아 결재 중·끝난 것을 가르고, 할 일 목록에 있는 것과 동료끼리의 부탁을 붙인다. AI 0회·읽기만 */
    // 번호도 이름도 없이 물은 말 — 낱말이 모두 이 안에 있을 때만(부품·다른 프로젝트를 짚은 물음은 넘긴다)
    var BEF9 = /^(양산|준비|준비는|준비가|준비할|준비할거|준비할게|준비해야|준비됐어|준비됐나|다|된|된거야|됐어|됐나|됐는지|됐지|되었어|되었나|어때|어떻게|끝났어|끝났나|해야돼|해야되|해야되나|돼|되|되나|내|내가|제|제가|나|우리|제품|생산|조립|들어가기|시작|시작하기|하기|전|전에|전까지|남은|남아|있는|일|거|것|게|걸|건|사항|확인|확인할|확인해야|챙길|챙겨야|챙겨|할|해|해야|해야지|해야해|하나|하지|하면|거야|봐|확인하면|챙기면|확인해|챙겨줘|하는|될|되는|끝내야|끝나야|뭐|뭐야|뭐지|뭐가|뭔지|무엇|무엇이야|있어|있나|있지|있는지|알려줘|알려|보여줘|정리해줘|정리|줘|좀|꼭|지금|아직|다음|이번|가장|먼저|급한|남았어|남았지|남았나|남았는지|그럼|혹시)$/;
    // "생산 준비 다 됐어?" · "양산 준비 어때" — 남은 일을 묻는 말이다(2026-12-30: 일반 길로 가서 시험 한 건만 나왔다)
    function befRdy(q) { return /(생산|양산|조립)\s*(들어갈\s*|할\s*)?준비\S*(\s*(는|가))?\s*(다\s*)?(됐|되었|된|끝났|어때|어떻|뭐|할\s*거|남)|(생산|양산|조립)\s*(들어갈\s*|할\s*)?준비(됐|되었|된|할\s*거|할\s*게|는\s*\??$)/.test(String(q || '')) && !befNo(q); }
    function befNo(q) { return /왜|메일|초안|써\s*줘|작성|누가|라벨|하네스|케이블|패널|컨버터|보드|나사|박스|포장|터치|센서|유리|글라스|자재|부품|입고|케이스|브라켓|테이프|지그|샘플/.test(String(q || '')); }
    /** 생산 전 답 바로 뒤의 "그럼 590002는?" → 온전한 물음으로. 아니면 '' */
    function befMore(q) {
        if (!(LIST9 && LIST9.bef && Date.now() - LIST9.at < 18e5 && (window._ganttQaHistory || []).slice(-1)[0] === LIST9.msg)) return ''; q = String(q || ''); try { if (window._qaNorm && !/[A-Za-z]{3}|\d{6}/.test(q)) q = window._qaNorm(q) || q; } catch (e) { /* 적힌 대로 */ }
        var m = /^\s*(?:그럼|그러면|그리고|또)?\s*(5\d{5}|[A-Za-z][A-Za-z0-9.]*(?:\s+[A-Za-z][A-Za-z0-9.]*)?(?:\s*\d{1,2}(?:\.\d)?)?)\s*(?:은|는|도|쪽은)\s*(?:어때|뭐야|뭐가\s*남았어)?\s*[?.!]*\s*$/.exec(q); return m && (!/^[A-Za-z]/.test(m[1]) || /[A-Za-z]{3}/.test(m[1])) ? m[1].trim() + ' 생산 전에 남은 일 뭐야' : '';
    }
    /** 같은 답의 "2번은?" · "3번 자세히" → 그 카드의 번호(0 이면 아님) */
    function befNum(q) {
        if (!(LIST9 && LIST9.bef && Date.now() - LIST9.at < 18e5 && (window._ganttQaHistory || []).slice(-1)[0] === LIST9.msg)) return 0;
        var m = /^\s*(?:그럼|이제)?\s*(\d{1,2})\s*번(?:째)?\s*(?:은|는|이|건은|거는|건|거)?\s*(?:뭐\S*|자세히\S*|어떤\s*\S*|무슨\s*\S*|내용\S*|원문\S*)?\s*(?:알려\s*줘|보여\s*줘|봐\s*줘)?\s*[?.!]*\s*$/.exec(String(q || '')); return m && LIST9.W[+m[1] - 1] ? +m[1] : 0;
    }
    function befCard(c, n) {
        var w = '', x = c.x; try { w = noMark(whyLine(c) || ''); } catch (e) { w = ''; } var b = ''; try { b = baseOf(c) || ''; } catch (e) { b = ''; }
        return '**' + n + '번. ' + cut(what(c), 110) + '**' + (c.who ? '\n- 여쭐 분: ' + c.who + ' 님' : '') + (c.ecoO ? c.ecoO.D.map(function (d) { return '\n- ' + cut(String(d.title).split(/\s\/\s/)[0].trim(), 90) + ' — ' + d.drafterName + ' 님이 ' + md(+new Date(d.draftedAt)) + ' 올림, 지금 ' + String(d.currentUsers).trim().split(/[\s,]+/).join(', ') + ' 님 차례'; }).join('') : (w ? '\n- ' + cut(w, 220) : '') + (b ? '\n- 근거: ' + b : '')) + (x && x.b ? '\n- 원문: "' + cut(own(x.b).replace(/\s+/g, ' ').trim(), 420) + '"' + (x.part ? ' (편지함에 보이는 앞부분만입니다. 전체는 메일에서 보세요)' : '') : '') + '\n\n"' + n + '번 메일 써줘" 라고 하시면 초안을 만듭니다. 다른 번호나 "그럼 ○○는?" 도 이어서 물으실 수 있습니다.';
    }
    function befOpen(q0) { var n = befNum(q0); if (!n) return false; var o = LIST9; push('user', q0); say(befCard(o.W[n - 1], n)); LIST9 = Object.assign({}, o, { at: Date.now(), msg: SAID }); return true; }
    /** "1월 5일 사전 조립 전에 …" · "다음 주 생산 전에 …" → { d 그날(없으면 0), q 나머지 말 } (2026-12-30: 날짜가 붙으면 일반 길로 가서 서류가 빠졌다) */
    function befDate(q) {
        var m = /^\s*(?:(\d{1,2})\s*[\/월]\s*(\d{1,2})\s*일?|(?:다음|새해\s*첫|첫)\s*주)\s*(?:에|의)?\s+(.+)$/.exec(String(q || '')); if (!m) return null; var d = 0; if (m[1]) { var y = new Date().getFullYear(); d = +new Date(y, m[1] - 1, +m[2]); if (d < t00() - 180 * DAY) d = +new Date(y + 1, m[1] - 1, +m[2]); } return { d: d, q: m[3].replace(/사전\s*(?=조립)/, '').replace(/봐야/, '확인해야') };
    }
    /** VINA 에 보낼 서류 가운데 이 제품 것 — js/149 가 코드로 견준 배열(AI 없음). 못 읽으면 null */
    async function docRows9(no, own9) {
        if (!window._qaMakeMat9) return null; var O = [], had = {}, L = own9 ? [''] : no.slice(0, 2);
        try { for (var i = 0; i < L.length; i++) { window._qaMakeDocs9 = null; var z = await Promise.race([window._qaMakeMat9(L[i] ? L[i] + ' 생산 서류 뭐야' : 'VINA 에 챙겨 보낼 서류 뭐야'), new Promise(function (y) { setTimeout(y, 12000, null); })]); if (z === null || !window._qaMakeDocs9) return O.length ? O : null; (window._qaMakeDocs9.rows || []).forEach(function (r) { var k = r.code + r.item; if (no.indexOf(r.code) >= 0 && !had[k]) { had[k] = 1; O.push(r); } }); } } catch (e) { return null; }
        return O;
    }
    /** 순수 함수 — 서류 줄. 같은 모양의 제품은 한 줄로 */
    function docLine9(rows, X, my, brief) {
        var R = rowMis(rows, X, my), P = {}, wh = function (l) { return md(l.at) + ' ' + (l.by === my ? '내가 보낸 ' : l.by + ' 님 ') + (l.k || '"' + cut(l.sj, 40) + '"'); }; if (!rows.length) return '';
        R.M.forEach(function (m) { var k = m.re ? '**' + m.doc + '** — ' + md(m.at) + ' ' + m.w + ' 님이 보냄, ' + md(m.re) + ' 에 다시 보내 달라고 함. 다시 온 것은 찾지 못했습니다' : brief ? '**' + m.doc + '** 못 찾음' + (m.like.length ? '. ' + m.like.map(function (l) { return md(l.at) + ' ' + (l.k || l.by + ' 님 글'); }).join(', ') + '로 대신해도 되는지 ' + (m.req ? m.req + ' 님께 ' : '') + '확인' : '') : '**' + m.doc + '** — 그 이름으로 보낸 메일을 찾지 못했습니다' + (m.like.length ? '. 대신 온 것: ' + m.like.map(wh).join(', ') + ' — 이것으로 되는지 ' + (m.req ? m.req + ' 님께 ' : '') + '확인' : ''); (P[k] = P[k] || []).push(m.no); });
        var G = {}; rows.filter(function (r) { return r.at && !r.re; }).forEach(function (r) { (G[r.code] = G[r.code] || []).push((DOCT.filter(function (d) { return d[1].test(r.item); })[0] || [r.item])[0] + (brief ? '' : ' ' + md(r.at) + ' ' + r.by + ' 님')); }); var Q = {}; Object.keys(G).forEach(function (c) { var k = G[c].join(', '); (Q[k] = Q[k] || []).push(c); });
        return '\n\n**VINA 에 보낼 서류**\n' + Object.keys(P).map(function (k) { return '- ' + P[k].sort().join(', ') + ' ' + k; }).concat(Object.keys(Q).map(function (k) { return '- ' + Q[k].sort().join(', ') + (brief ? ' 온 것: ' : ' 보낸 메일이 있는 것: ') + k; })).join('\n') + (R.M.length && !brief ? '\n- "빠진 거 달라고 할 글로 써줘" 라고 하시면 여쭐 글을 만듭니다' : '');
    }
    function befAny(q) { q = String(q || ''); var W = q.replace(/[?.!,~]/g, ' ').trim().split(/\s+/); return q.length <= 45 && (/(생산|조립|양산)/.test(q) && /전(에|까지)?(\s|$)/.test(q) && /남|확인|챙|해야|끝|준비/.test(q) || befRdy(q)) && W.every(function (w) { return BEF9.test(w); }); }
    /** 가장 가까운 생산부터 — 같은 프로젝트에서 이레 안에 이어지는 제품은 한 묶음 { now, later } */
    function befNext(plan, t0) {
        var L = (plan || []).filter(function (p) { return !p.say && p.due >= t0; }).sort(function (a, b) { return a.due - b.due; }); if (!L.length) return null; var N = L.filter(function (p) { return p.f === L[0].f && p.due - L[0].due <= 7 * DAY; });
        return { now: N, later: L.concat((plan || []).filter(function (p) { return p.say; })).filter(function (p) { return N.indexOf(p) < 0; }) };
    }
    /** 남이 맡은 프로젝트 — 번호나 이름이 맞는 파일과 담당자 [{ f, pm }]. 이름은 적힌 낱말과 크기가 모두 들어 있어야 한다 */
    function befFiles(S, o) {
        return (S || []).map(function (s) {
            var m = s.meta || {}, pm = String(m['프로젝트담당자'] || '').split(/[,\/]/)[0].trim(), z = ''; if (!pm) return null; try { z = JSON.stringify([m.KTKPN, m.models]) || ''; } catch (e) { z = ''; } var nm = (s.file + ' ' + (m['프로젝트명'] || '') + ' ' + (m['고객모델명'] || '')).toLowerCase();
            return (o.no.length ? o.no.some(function (n) { return z.indexOf(n) >= 0; }) : o.w.length && o.w.every(function (w) { return nm.indexOf(w.toLowerCase()) >= 0; }) && (o.sz || []).every(function (n) { return new RegExp('(^|[^\\d.])0*' + n.replace('.', '\\.') + '(\\.0)?(?![\\d.])').test(nm); })) ? { f: s.file, pm: pm } : null;
        }).filter(Boolean);
    }
    /* 🔧 조립하는 날 현장에서 쓰는 말(2026-12-30) — "1/5 조립에서 확인할 거" 에 AI 가 남의 제품을 답했고, "문제 생기면 뭐부터" 는 누구에게 알릴지 없는 일반론이었다.
       재료는 '생산 전에 남은 일' 과 같다. { asm: 'see' 볼 것 | 'trb' 문제가 났을 때 | 'res' 결과를 적지 않고 정리해 달라 } */
    function asmQ(q, now) {
        q = String(q || '').trim(); if (q.length > 60 || !/조립/.test(q) || /메일|써\s*줘|작성|왜|누가|지그|작업\s*지도|순서|영상|3D|도면|BOM|언제|며칠|몇\s*시|조립\s*전|준비/i.test(q)) return null;
        var k = /(문제|이상|불량|간섭)\S*\s*(가|이)?\s*(생기|나오|나면|있으면|발견|터지)/.test(q) && /뭐|어떻게|누구|먼저/.test(q) ? 'trb' : /결과\S*\s*(좀\s*)?(정리|요약)/.test(q) && !/[:：\n]/.test(q) && /^(오늘|방금|사전|이번)?\s*(사전\s*)?조립\s*(한\s*)?결과/.test(q) ? 'res' : /조립\s*(에서|때|할\s*때|날|하면서|현장에서|중에)?\s*(꼭\s*|뭐\s*|뭘\s*|내가\s*)*(확인|볼|봐야|챙길|챙겨|점검|체크)/.test(q) ? 'see' : ''; if (!k) return null;
        var t = new Date(now), m = /(?:^|\D)(\d{1,2})\s*[\/월]\s*(\d{1,2})/.exec(q), d = /오늘|방금/.test(q) ? t00() : /내일/.test(q) ? t00() + DAY : 0; if (m) { d = +new Date(t.getFullYear(), m[1] - 1, +m[2]); if (d < t00() - 180 * DAY) d = +new Date(t.getFullYear() + 1, m[1] - 1, +m[2]); }
        var N = (q.match(/(?:^|\D)(5\d{5})(?!\d)/g) || []).map(function (s) { return s.slice(-6); }), W = q.match(/[A-Za-z]{3,}[A-Za-z0-9.]*/g) || []; return { no: N, w: W, sz: [], any: N.length || W.length ? 0 : 1, asm: k, d: d };
    }
    /** 그날 조립하거나 생산하는 내 제품 — 없으면 가장 가까운 것 { now, later, hit } */
    function asmNext(plan, d, t0) {
        var L = (plan || []).filter(function (p) { return !p.say && p.due >= t0; }), at = function (p) { return p.prep && p.prep >= t0 ? p.prep : p.due; }, H = d ? L.filter(function (p) { return p.prep === d || p.due === d; }) : []; if (H.length) return { now: H.filter(function (p) { return p.f === H[0].f; }), later: L.filter(function (p) { return p.f !== H[0].f; }), hit: 1 };
        L.sort(function (a, b) { return at(a) - at(b); }); if (!L.length) return null; var N = L.filter(function (p) { return p.f === L[0].f && at(p) - at(L[0]) <= 7 * DAY; }); return { now: N, later: L.filter(function (p) { return N.indexOf(p) < 0; }), hit: d ? 0 : 1 };
    }
    function asmSay(o) {
        var P = o.plan, p = P[0], d = p && (p.prep && p.prep >= t00() ? p.prep : p.due), n = 0, W = [], li = function (c, t) { W.push(c); return ++n + '. ' + t; }, ttl = function (x) { return cut(String(x.title).split(/\s\/\s/)[0].trim(), 80); }, A = o.asm ? o.asm.a.concat(o.asm.b) : [], R = o.rel || [];
        var t = '🔧 **' + (d ? md(d) + (p.prep === d ? ' 사전 조립' : ' 생산') + '에서 확인할 것** — ' : '조립에서 확인할 것** — ') + o.name + (o.ask && !o.hit ? '\n\n' + md(o.ask) + ' 에 조립하거나 생산하는 내 제품은 일정 메일에 없어, 가장 가까운 것으로 답합니다.' : '') + (p ? '\n\n' + nwOnce(P.map(function (x) { return '- ' + planLine(x); }).join('\n')) : '');
        t += '\n\n**손으로 확인할 것** — 앞서 조립·생산에서 나온 문제\n' + (o.rel === null ? '- 읽지 못했습니다. 없는 것이 아니라 모르는 것입니다.' : A.length ? A.slice(0, 10).map(function (x) { return x.c ? li(x.c, x.s) : '- ' + x.s; }).join('\n') + (A.length > 10 ? '\n- 그 밖에 ' + (A.length - 10) + '건' : '') : '- 찾지 못했습니다.');
        var go = [].concat.apply([], o.eco.map(function (c) { return c.ecoO ? c.ecoO.D.map(function (x) { return '- ' + ttl(x) + ' — **아직 결재 중**(지금 ' + String(x.currentUsers).trim().split(/[\s,]+/).join(', ') + ' 님). 이번 조립품에 들어가는지 먼저 확인'; }) : []; })), dn = o.done.filter(function (x) { return /ECO\d{4}/.test(x.title); }).slice(0, 5).map(function (x) { return '- ' + ttl(x) + ' — ' + md(+new Date(x.at)) + ' 결재 끝남'; });
        t += '\n\n**바뀐 부품이 들어갔는지**\n' + (go.concat(dn).join('\n') || (o.err ? '- 결재 문서함을 읽지 못했습니다.' : '- 이 제품 번호로 올라온 최근 설계변경을 찾지 못했습니다.'));
        if (R.length) t += '\n\n**시험에서 나온 문제** — 조립품에서도 같은지 볼 것\n' + R.slice(0, 6).map(function (x) { return x.c ? li(x.c, x.s) : '- ' + x.s; }).join('\n') + (R.length > 6 ? '\n- 그 밖에 ' + (R.length - 6) + '건' : '');
        return { t: t + (W.length ? '\n\n"1번 메일 써줘" 라고 하시면 초안까지 만듭니다.' : '') + '\n현장에서는 "조립하다 문제 생기면 뭐부터 해", "오늘 조립 결과 정리해줘" 도 물으실 수 있습니다.\n\nJIRA·메일·결재에 적힌 것만 봤습니다. 부품이 실제로 왔는지는 앱에 남지 않습니다.', W: W };
    }
    /** 문제가 났을 때 — 이 제품의 누구에게 알릴지. who = [{ r 역할, n 이름, off 부재 }] */
    function asmTrb(o) {
        return '🔧 **조립하다 문제가 나면 — ' + o.name + '**' + (o.d ? ' (' + md(o.d) + ' 조립·생산 예정)' : '') + '\n\n1. **멈추고 사진부터** — 몇 번째 대인지, 어느 자리인지, 제품 번호와 부품 라벨이 보이게\n2. **한 대만 그런지** 다른 한 대에서 바로 확인\n3. **담당에게 알리기**\n' + (o.who.length ? o.who.map(function (x) { return '   - ' + x.r + ': ' + x.n + ' 님' + (x.off ? ' ✈️ ' + x.off : ''); }).join('\n') : '   - 이 프로젝트에 적힌 담당자가 없습니다') + (o.plan ? '\n   - 생산 일정: ' + o.plan + ' 님(일정 메일을 보낸 분)' : '') + '\n4. **계속 조립할지 정하기** — 앱이 정하지 않습니다. 담당과 정한 것을 적어 두세요'
            + '\n5. **남기기** — "오늘 조립 결과 정리해줘: 1호기 …" 라고 적으시면 글로 정리합니다' + (o.keys.length ? '. JIRA 는 ' + o.keys.join(', ') + ' 에 올리시면 됩니다' : '') + '\n\n담당은 앱의 프로젝트 멤버에 적힌 분입니다. 순서는 일반적인 차례이고 회사 규정에서 가져온 것이 아닙니다.';
    }
    /* 🏭 생산 뒤에 묻는 말 — "이번 생산에서 나온 문제"·"지난 생산이랑 비교해서 줄었어"(2026-12-30: 전사 문제를 늘어놓고, 비교는 생산 대수 이야기로 샜다) */
    function prdQ(q) {
        q = String(q || '').trim(); if (q.length > 60 || !/생산/.test(q) || /메일|써\s*줘|작성|전에|일정|언제|수량|몇\s*대|팀|전사|전체/.test(q)) return null; var N = (q.match(/(?:^|\D)(5\d{5})(?!\d)/g) || []).map(function (s) { return s.slice(-6); });
        if (q.replace(/JIRA/ig, '').match(/[A-Za-z]{3,}/)) return null;
        return /(지난|저번|전|앞)\s*(번\s*)?(생산|때)\S*\s*(이랑|랑|과|와|하고|보다)?.*(비교|줄었|늘었|나아|좋아)/.test(q) ? { no: N, w: [], asm: 'cmp' } : /(이번|지난|방금|어제|오늘)?\s*(번\s*)?생산\s*(에서|때|하면서|중에?|하다)\s*.{0,10}(문제|불량|이슈|이상)/.test(q) && /(이번|지난|방금|어제|오늘|\d{6})/.test(q) ? { no: N, w: [], asm: 'prd' } : null;
    }
    /** 이미 시작한 내 생산 가운데 가장 가까운 것부터 */
    function prdPast(L, t0, no) { L = (L || []).filter(function (p) { return !p.say && p.due <= t0 && (!no.length || p.no.some(function (n) { return no.indexOf(n) >= 0; })); }).sort(function (a, b) { return b.due - a.due; }); return L.length ? L.filter(function (p) { return p.f === L[0].f && L[0].due - p.due <= 7 * DAY; }) : []; }
    function prdSay(o) {
        var nm = function (P) { return P.map(function (p) { return p.no.join(', '); }).join(', '); }, nx = o.next ? '가장 가까운 생산은 ' + o.next.no.join(', ') + ' ' + md(o.next.due) + ' 예정입니다(' + md(o.next.t) + ' ' + o.next.w + ' 님 메일).' : '앞으로의 생산 예정도 일정 메일에서 찾지 못했습니다.';
        if (!o.P.length) return '🏭 **최근 45일 안에 ' + ((o.no || []).length ? o.no.join(', ') + ' 을 생산한 기록' : '생산한 내 제품') + '을 찾지 못했습니다**\n\n' + nx + (o.cmp ? '\n그래서 비교할 생산이 없습니다.' : '\n생산이 시작되면 그날부터 올라온 문제를 모아 답합니다.') + '\n\n생산 날짜는 일정 메일에 적힌 예정일로 봅니다. 다른 분 제품은 제품 번호를 붙여 물어 주세요.';
        var s = Math.min.apply(null, o.P.map(function (p) { return p.due; })), t = '🏭 **' + nm(o.P) + ' ' + md(s) + ' 생산' + (o.late ? '(예정)' : '') + (o.cmp ? ' — 줄었는지는 앱 자료로 알 수 없습니다**' : '에서 나온 문제' + (o.L === null ? '는 읽지 못했습니다**' : ' ' + o.L.length + '건**')) + (o.pm ? '\n담당 ' + o.pm + ' 님 — 내가 볼 수 있는 메일만 봤습니다' : '');
        if (o.late) t += '\n\n⚠️ **예정대로 생산했는지 먼저 확인하세요.** ' + md(o.late.t) + ' ' + o.late.w + ' 님: "' + cut(o.late.s, 160) + '"';
        if (o.cmp) return t + '\n\n비교하려면 생산마다 **몇 대 가운데 몇 대가 불량이었는지** 가 있어야 하는데, 메일과 JIRA 에는 문제가 났다는 글만 있고 그 수는 거의 없습니다. 글의 수로 비교하면 틀리기 쉬워 하지 않았습니다.\n\n- 이번 생산 뒤에 올라온 문제: ' + (o.L === null ? '읽지 못함' : o.L.length + '건 — "이번 생산에서 나온 문제 정리해줘" 로 보실 수 있습니다') + '\n- 불량 수는 생산·품질 담당께 "' + nm(o.P) + ' 이번과 지난 생산의 투입 대수와 불량 대수" 로 여쭤보시는 것이 빠릅니다.';
        return t + '\n\n' + (o.L === null ? '없는 것이 아니라 모르는 것입니다. 잠시 뒤 다시 물어 주세요.' : o.L.length ? o.L.slice(0, 12).map(function (x, i) { return (i + 1) + '. ' + md(x.t) + ' ' + x.w + ': "' + cut(x.s, 150) + '"\n   - ' + cut(x.sj, 70) + (x.z > 0 ? '' : ' · 이 제품 것인지 확인'); }).join('\n') + (o.L.length > 12 ? '\n- 그 밖에 ' + (o.L.length - 12) + '건' : '') : '생산 예정일 뒤에 이 제품의 문제를 적은 메일을 찾지 못했습니다. 문제가 없었다는 뜻은 아닙니다.') + '\n\n생산 날짜는 ' + md(o.P[0].t) + ' ' + o.P[0].w + ' 님 일정 메일의 예정일입니다. 메일로 오지 않은 문제는 여기에 없습니다.';
    }
    /** 지난 45일의 생산 — 새 일정표가 오면 앞의 날짜는 지워진다. 그래서 그날까지 온 메일만으로 "사흘 안에 생산" 이라던 것을 모은다(미뤄진 날짜는 안 잡힌다) */
    async function prdOld(G, t0, tb, pm) {
        var O = {}; for (var a = t0 - 45 * DAY; a <= t0; a += 3 * DAY) {
            var e = a + DAY, T = {}; Object.keys(G.T).forEach(function (k) { var L = G.T[k].filter(function (x) { return x.t < e; }); if (L.length) T[k] = L; });
            planJobs(Object.assign({}, G, { T: T, SC: (G.SC || []).filter(function (x) { return x.t < e; }) }), a, 3, tb && tb.t && tb.t < e ? tb : null, pm).forEach(function (p) { if (!p.say && p.due >= a && p.due < a + 3 * DAY && p.due <= t0) O[p.f + '|' + p.no.join() + '|' + p.due] = p; }); await breath();
        }
        prdMade([].concat.apply([], Object.keys(G.T).map(function (k) { return G.T[k]; })), myNos(G, pm), t0).forEach(function (p) { if (!Object.keys(O).some(function (k) { return O[k].no.indexOf(p.no[0]) >= 0 && Math.abs(O[k].due - p.due) < 4 * DAY; })) O[p.no + '|' + p.due] = p; });
        return Object.keys(O).map(function (k) { return O[k]; });
    }
    /** 순수 함수 — 글로 적힌 "590001 - … 양산 12/21" 가운데 그날까지 바뀌지 않은 날짜 */
    function prdMade(X, own9, t0) {
        var E = {}; X.forEach(function (x) { var re = /(?:^|\D)(5\d{5})(?!\d)[^\n]{0,60}?양산\s*(\d{1,2})\/(\d{1,2})/g, m, b = String(x.b || ''); while ((m = re.exec(b))) { if (!own9[m[1]]) continue; var d = new Date(new Date(x.t).getFullYear(), m[2] - 1, +m[3]); if (d - x.t < -200 * DAY) d.setFullYear(d.getFullYear() + 1); (E[m[1]] = E[m[1]] || []).push({ t: x.t, d: +d, w: x.w }); } });
        return [].concat.apply([], Object.keys(E).map(function (n) { return E[n].filter(function (e, i, A) { return e.d <= t0 && e.d > t0 - 45 * DAY && !A.some(function (z) { return z.t > e.t && z.t < e.d + DAY; }); }).map(function (e) { return { no: [n], f: own9[n], due: e.d, t: e.t, w: e.w }; }); }));
    }
    async function prdGo(o, d) {
        var t0 = t00(), G = d.G, tb = null; try { tb = window._qaPlanTbl9 ? await window._qaPlanTbl9() : null; } catch (e) { tb = null; } var h9 = o.no.length ? befFiles(G.S, o)[0] : null, pm = h9 && h9.pm !== G.my ? h9.pm : undefined; if (o.no.length && !h9) return '🏭 **' + o.no.join(', ') + ' 이 적힌 프로젝트를 앱에서 찾지 못했습니다**\n\n그래서 언제 생산했는지 맞춰 보지 못했습니다. 프로젝트에 제품 번호가 안 적혀 있을 수 있습니다.';
        var P9 = prdPast(await prdOld(G, t0, tb, pm), t0, o.no), late9 = null, nx = befNext((pm ? planJobs(G, t0, 45, tb, pm) : d.plan).filter(function (p) { return !o.no.length || p.no.some(function (n) { return o.no.indexOf(n) >= 0; }); }), t0), L = [];
        if (P9.length) try {
            var f = P9[0].f.replace(/\.json$/, ''), no = [].concat.apply([], P9.map(function (p) { return p.no; })), U = befUnits(G, f), K = befKeys(G.S), s0 = Math.min.apply(null, P9.map(function (p) { return p.due; })), S = {}, inP = function (x) { return (x.ps || []).some(function (z) { return String(z).replace(/\.json$/, '') === f; }); };
            // 예정일에 못 만들었다는 글 — 예정일만 보고 '생산했다' 고 하면 틀린다(2026-12-30 실측)
            Object.keys(G.T).forEach(function (k) { G.T[k].forEach(function (x) { var b = own(x.b).replace(/\s+/g, ' '), z = befFit(b, no, U, {}) || befFit(x.sj, no, U, {}); if (x.t < s0 - 3 * DAY || x.t > s0 + 14 * DAY || z < 0 || !z && !inP(x)) return; var m = b.split(/(?<=[.!?])\s+/).filter(function (y) { return /생산|양산/.test(y) && /불가|어려|못\s*할|연기|미뤄|지연/.test(y); })[0]; if (m && (!late9 || z > late9.z || z === late9.z && x.t > late9.t)) late9 = { t: x.t, w: x.w, s: m, z: z }; }); });
            if (window._relOpen9) { var ro = await Promise.race([window._relOpen9([befWord(f)], { all: 1 }).catch(function () { return null; }), new Promise(function (z) { setTimeout(z, 9000, null); })]); if (ro) ro.iss.forEach(function (j) { var W = K[String(j.k).split('-')[0]] || []; if (j.t >= s0 && W.some(function (y) { return y.f === f && (!y.no || no.indexOf(y.no) >= 0); })) L.push({ t: j.t, w: (j.c && j.c.who) || j.by || 'JIRA', s: j.c ? j.c.x : j.title, sj: j.k + ' ' + j.title, z: 1 }); }); }
            Object.keys(G.T).forEach(function (k) { rel(G, k).forEach(function (x) {
                if (x.t < s0 || S[x.t + x.sj]) return; var jk = /(?:^|[^A-Za-z0-9])([A-Z]{3,7})-\d{1,5}(?!\d)/.exec(x.sj), W = jk && K[jk[1]], z = W && W.every(function (y) { return y.no; }) ? (W.some(function (y) { return no.indexOf(y.no) >= 0; }) ? 1 : -1) : befFit(x.sj, no, U, {}) || befFit(own(x.b), no, U, {}); if (z < 0 || !z && projOf(G, x.sj) !== f && projOf(G, x.sj) !== f + '.json') return;
                var s = own(x.b).replace(/\s+/g, ' ').split(/(?<=[.!?])\s+/).filter(function (y) { return y.length > 9 && /불량|문제|이상|간섭|파손|깨짐|들뜸|어긋|단선|NG|안\s*됩니다|불가|발생/.test(y) && !/이상\s*없|문제\s*없|이상\s*입니다|\d\s*이상/.test(y); })[0]; if (s) { S[x.t + x.sj] = 1; L.push({ t: x.t, w: x.w, s: s, sj: x.sj, z: z }); }
            }); }); L.sort(function (a, b) { return b.z - a.z || b.t - a.t; }); var H = {}; L = L.filter(function (x) { var k = key(x.sj); return !H[k] && (H[k] = 1); });
        } catch (e) { L = null; }
        return prdSay({ P: P9, next: nx && nx.now[0], L: L, cmp: o.asm === 'cmp', pm: pm, no: o.no, late: late9 });
    }
    /* 📝 "오늘 조립 결과 정리해줘: 1호기 …" 와 그 뒤의 "JIRA 에 올릴 글로 써줘"·"○○ 님께 물어볼 글로 써줘"·"590001이야" — 적으신 말을 그대로 옮기고, 안 적으신 것은 안 적으셨다고 한다(AI 0회·등록과 발송은 안 함) */
    var RES9 = null;
    function resQ(q) {
        q = String(q || '').trim(); var m = /^(오늘|방금|이번)?\s*(사전\s*)?(조립|생산)\s*(한\s*)?결과\S*\s*(좀\s*)?(정리|요약)\S*(?:\s*(?:해|줘)\S*)?\s*[:：\n]\s*([\s\S]{4,1500})$/.exec(q); if (m) return { new9: 1, k: m[3], txt: m[7].trim() };
        if (!(RES9 && Date.now() - RES9.at < 18e5 && (window._ganttQaHistory || []).slice(-1)[0] === RES9.msg) || q.length > 60) return null;
        var n = (q.match(/(?:^|\D)(5\d{5})(?!\d)/g) || []).map(function (s) { return s.slice(-6); }); if (n.length && q.replace(/5\d{5}|이야|입니다|이에요|야|요|것|거|제품|둘\s*다|[,.·~\s와과]/g, '').length < 2) return { no: n };
        if (/JIRA|지라|이슈/i.test(q) && /글|써|작성|올릴|초안/.test(q)) return { jira: 1 };
        var w = /([가-힣]{2,4}?)\s*(책임|매니저|팀장|선임|수석)?\s*님?\s*(께|한테|에게)\s/.exec(q); return w && /써|작성|초안|글/.test(q) ? { to: w[1] } : null;
    }
    function resRead(t) { var L = String(t).split(/\n+|(?<=[가-힣\d)])\.\s+|[.]\s*$/).map(function (s) { return s.replace(/^[-·*\s]+/, '').trim(); }).filter(Boolean), ok = function (s) { return /(이상|문제|불량)\s*(은|는|이)?\s*없|정상|양호|\bOK\b/i.test(s) && !/있|어긋|간섭|안\s*됨|불가/.test(s); }; return { bad: L.filter(function (s) { return !ok(s); }), ok: L.filter(ok) }; }
    function resSay(o) {
        var R = resRead(o.txt), t = '🔧 **' + md(o.d) + ' ' + o.k + ' 결과**' + (o.no.length ? ' — ' + o.no.join(', ') : '') + '\n\n' + (R.bad.length ? '**나온 문제**\n' + R.bad.map(function (s, i) { return (i + 1) + '. ' + s; }).join('\n') : '적으신 문제는 없습니다.') + (R.ok.length ? '\n\n**이상 없음**\n' + R.ok.map(function (s) { return '- ' + s; }).join('\n') : '');
        if (!o.no.length) t += '\n\n❓ **어느 제품인가요?** ' + (o.may.length ? '오늘 ' + o.k + '할 내 제품은 ' + o.may.join(', ') + ' 입니다. "' + o.may[0] + '이야" 처럼 번호만 적어 주세요.' : '일정 메일에 오늘 ' + o.k + '하는 내 제품이 없습니다. 제품 번호만 적어 주세요.');
        return t + (R.bad.length ? '\n\n이어서 "JIRA 에 올릴 글로 써줘", "○○ 님께 물어볼 글로 써줘" 라고 하시면 글을 만듭니다. 등록과 발송은 하지 않습니다.' : '') + '\n적으신 말을 그대로 옮겼습니다. 앱에 따로 저장하지는 않았습니다.';
    }
    function resJira(o) {
        var R = resRead(o.txt), no = o.no.join(', ') || '[확인 필요: 제품 번호]', f = R.bad[0] || o.txt;
        return '📝 **JIRA 에 올릴 글** — 등록하지 않았습니다\n\n**제목**\n[' + no + '] ' + o.k + ' 중 ' + cut(f.replace(/\s*(이|가)?\s*(있었음|있음|발생)$/, ''), 60) + '\n\n**내용**\n■ 언제: ' + md(o.d) + ' ' + o.k + '\n■ 제품: ' + no + '\n■ 현상\n' + (R.bad.length ? R.bad : [o.txt]).map(function (s) { return '- ' + s; }).join('\n') + (R.ok.length ? '\n■ 이상 없던 것\n' + R.ok.map(function (s) { return '- ' + s; }).join('\n') : '') + '\n■ 몇 대 가운데 몇 대: [확인 필요]\n■ 부탁할 것: [확인 필요: 원인 확인 / 도면 수정 / 자재 교체 등]\n■ 사진: 올리실 때 붙여 주세요' + (o.key ? '\n\n올릴 곳은 ' + o.key + ' 입니다.' : '') + (R.bad.length > 1 ? '\n\nℹ️ 문제가 ' + R.bad.length + '가지입니다. 따로 올리시려면 나눠 적으시는 것이 찾기 쉽습니다.' : '');
    }
    function resAsk(o, w, my, nm) {
        var R = resRead(o.txt), no = o.no.join(', ') || '[확인 필요: 제품 번호]'; return '📝 **' + nm + '께 물어볼 글** — 보내지 않았습니다\n\n안녕하십니까 ' + my + ' 입니다.\n' + nm + ' !\n\n' + md(o.d) + ' ' + no + ' ' + o.k + '에서 아래 문제가 나왔습니다.\n' + (R.bad.length ? R.bad : [o.txt]).map(function (s) { return '- ' + s; }).join('\n') + '\n\n원인으로 보이는 것이 있는지, 이대로 ' + o.k + '을 계속해도 되는지 확인 부탁드립니다.\n사진은 첨부드립니다.\n\n수고하십시요.\n\n메신저로 바로 보내셔도 되게 짧게 적었습니다. 사진은 직접 붙이셔야 합니다.';
    }
    async function resGo(q0) {
        var a = resQ(q0); if (!a) return false; push('user', q0); var o = RES9, my = (window.getActiveUserName && window.getActiveUserName()) || '';
        if (a.new9) {
            var b = push('ai', '🔧 오늘 ' + a.k + '할 제품을 맞추는 중…', { pending: true }), pl = [], ks = {}; try { await Promise.race([todo({ max: 80, ms: 60000 }), new Promise(function (z) { setTimeout(z, 12000); })]); var d9 = TODO9 && await Promise.race([TODO9.p, new Promise(function (z) { setTimeout(z, 300, null); })]); if (d9) { var nx = asmNext(d9.plan, t00(), t00()); pl = nx && nx.hit ? [].concat.apply([], nx.now.map(function (p) { return p.no; })) : []; ks = befKeys(d9.G.S); } } catch (e) { pl = []; }
            var i = window._ganttQaHistory.indexOf(b); if (i >= 0) window._ganttQaHistory.splice(i, 1); var N = (a.txt.match(/(?:^|\D)(5\d{5})(?!\d)/g) || []).map(function (s) { return s.slice(-6); }).filter(function (n, j, A) { return A.indexOf(n) === j; });
            o = { k: a.k, txt: a.txt, d: t00(), no: N.length ? N : pl.length === 1 ? pl : [], may: pl, ks: ks };
        } else if (a.no) o = Object.assign({}, o, { no: a.no });
        o.key = o.no.length ? Object.keys(o.ks || {}).filter(function (k) { return o.ks[k].some(function (x) { return o.no.indexOf(x.no) >= 0; }); }).join(', ') : '';
        say(a.jira ? resJira(o) : a.to ? resAsk(o, a.to, my, hon(a.to)) : resSay(o)); RES9 = Object.assign({}, o, { at: Date.now(), msg: SAID }); return true;
    }
    /* 📨 바로 앞 답을 보낼 글로 바꾸기 — ① 생산 서류 답의 "빠진 거 달라고 할 글로 써줘" ② 부품표에서 바뀐 것 답의 "VINA 에 알릴 글로 써줘"(2026-12-30).
       AI 는 ① 부탁하신 분께 거꾸로 달라고 썼고 ② 무엇을 쓸지 되묻기만 했다. 앞 답의 글자를 코드가 옮긴다. 보내지 않는다 */
    var MIS9 = null, DOCT = [['작업 시방서', /작업\s*시방서|작업\s*지도서|\bSOP\b/i], ['Auto GWB 파일', /Auto\s*GWB|Auto\s*Cal|\bGWB\b/i], ['포장 도면', /포장(?!\s*3D)|packing/i], ['포장 3D', /포장\s*3D/i], ['조립 설명서', /조립\s*설명서/], ['제품 규격서', /규격서|명세서/], ['펌웨어 파일', /펌웨어|\bF\/W\b/i]];
    /** 바로 앞 물음과 답 { q, t } — 그 사이에 다른 물음이 있으면 앞 답이 아니다 */
    function prevQA() { var H = window._ganttQaHistory || [], i = H.length - 1, t = ''; for (; i >= 0 && i > H.length - 6 && H[i].role !== 'user'; i--) if (!H[i].pending && String(H[i].text || '').length > String(t).length) t = String(H[i].text || ''); return H[i] && H[i].role === 'user' && t ? { q: String(H[i].text || ''), t: t } : null; }
    /** 서류 답(js/149)이 코드로 정해 남긴 보냄·못 찾음 — 30분 안의 것만 */
    function docs9() { var d = window._qaMakeDocs9; return d && d.rows && d.rows.length && Date.now() - d.at < 18e5 ? d.rows : null; }
    /** 순수 함수 — 그 배열에서 못 찾은 것과 보낸 분. X = 모은 메일(요청한 분과, 같은 것일 수 있는 글이 무슨 자료인지 찾는 데 쓴다) */
    function rowMis(rows, X, my) {
        var at = function (t, n) { return (X || []).filter(function (x) { return Math.abs(x.t - t) < 6e5 && (!n || String(x.w || '').indexOf(n) >= 0); })[0]; }, nm = function (i) { return (DOCT.filter(function (d) { return d[1].test(i); })[0] || [i])[0]; };
        return { M: rows.filter(function (r) { return !r.at || r.re; }).map(function (r) {
            if (r.at) return { no: r.code, doc: nm(r.item), like: [], re: r.re, w: r.by, at: r.at, req: '' };
            var a = at(r.asked), L = (r.like || []).slice(0, 2).map(function (l) { var x = at(l.at, l.by) || {}, b = l.sj + ' ' + (x.b || ''); return { by: l.by, at: l.at, k: /조립\s*설명서/.test(b) ? '조립 설명서' : /\bSOP\b/i.test(b) ? 'SOP' : '', sj: l.sj }; });
            return { no: r.code, doc: nm(r.item), like: L, req: r.from && r.from !== my ? r.from : a && !a.mine && a.w !== my ? a.w : '' };
        }), S: rows.filter(function (r) { return r.at && r.by; }).map(function (r) { return { w: r.by, doc: nm(r.item), nos: [r.code] }; }) };
    }
    function sendQ(q) {
        var s9 = shipAsk9(q); if (s9) return { shp: s9 };
        q = String(q || '').trim(); if (q.length > 50 || /[:：]|\d{6}/.test(q)) return null; var p, g = /글|메일/.test(q) && /써|작성|만들|바꿔/.test(q);
        if (MIS9 && Date.now() - MIS9.at < 18e5 && (window._ganttQaHistory || []).slice(-1)[0] === MIS9.msg) { var n = /^\s*([가-힣]{2,4}?)\s*(책임매니저|책임|매니저|팀장|선임|수석)?\s*님?\s*(께|한테|이야|이에요|입니다|이요|요)?\s*[.]?\s*$/.exec(q); if (n && !/^(없어|몰라|모름|그래|좋아|고마워|됐어|아니|아니야|다음)$/.test(n[1]) && (n[2] || /님|께|한테|이야/.test(q) || q.length <= 4)) return { who: n[1], ttl: n[2] || '' }; }
        if (g && /(빠진|못\s*찾은|못\s*받은|없는|안\s*온|안\s*보낸|누락)/.test(q) && /달라|요청|부탁|받을|물어/.test(q) && (p = prevQA()) && (window._qaMakeAsk9 && window._qaMakeAsk9(p.q) === 'make' || /\*\*VINA 에 보낼 서류\*\*/.test(p.t)) && docs9()) { var sc9 = (/\*\*VINA 에 보낼 서류\*\*[\s\S]*?(?=\n\n|$)/.exec(p.t) || [p.t])[0], rs9 = docs9().filter(function (r) { return sc9.indexOf(r.code) >= 0; }); if (rs9.length) return { miss: p.t, rows: rs9 }; }
        if (g && /(빠진|못\s*찾은|못\s*받은|없는|안\s*온|안\s*보낸|누락)/.test(q) && /달라|요청|부탁|받을|물어/.test(q) && (p = prevQA()) && /찾지\s*못|적혀\s*있지\s*않/.test(p.t) && DOCT.some(function (d) { return d[1].test(p.t); }) && window._qaMakeAsk9 && window._qaMakeAsk9(p.q) === 'make') return { miss: p.t };
        if (g && /(VINA|비나|생산|현장|공장)/i.test(q) && /알릴|알려|보낼|전할|공유/.test(q) && (p = prevQA()) && /🧱/.test(p.t) && /바뀐 것 \d+가지/.test(p.t)) return { chg: p.t };
        return null;
    }
    /** 순수 함수 — 서류 답에서 못 찾은 것 [{ no, doc }] 과 보낸 분 [{ w, doc, nos }]. N = 사람 이름들 */
    function misRead(t, N) {
        var cur = [], M = [], S = [], put = function (L, o) { if (!L.some(function (x) { return JSON.stringify(x) === JSON.stringify(o); })) L.push(o); }, types = function (s) { return DOCT.filter(function (d) { return d[1].test(s); }).map(function (d) { return d[0]; }); };
        // 괄호 밖의 쉼표·마침표에서만 자른다 — AI 가 쓰는 모양이 매번 달라, 한 줄을 통째로 보면 보낸 것까지 빠진 것이 됐다
        var cutC = function (l) { var o = [], b = '', d = 0; for (var i = 0; i < l.length; i++) { var c = l.charAt(i); if (c === '(') d++; if (c === ')') d = Math.max(0, d - 1); if (!d && (c === ',' || c === '.' || c === ';') && /\s|^$/.test(l.charAt(i + 1))) { o.push(b); b = ''; } else b += c; } return o.concat([b]).map(function (z) { return z.trim(); }).filter(Boolean); }, MISS = /찾지\s*못|못\s*찾|적혀\s*있지\s*않/;
        String(t).split('\n').forEach(function (l0) {
            if (!/^\s*([-•*]\s|\d+[.)]\s|\*\*5\d{5})/.test(l0)) return; var l = l0.replace(/\*\*/g, '').trim().replace(/^[-•*\s]+|^\d{1,2}[.)]\s+/, ''), num = function (z) { return (z.match(/(?:^|\D)(5\d{5})(?!\d)/g) || []).map(function (y) { return y.slice(-6); }).filter(function (n, i, a) { return a.indexOf(n) === i; }); };
            if (/담당|연락|문의|확인은/.test(l)) { var par = (l.match(/[가-힣]{2,4}\s*(?:책임|매니저|팀장)?\s*(?:님)?\s*\([^)]*\)/g) || []).filter(function (z) { return N.some(function (x) { return z.indexOf(x) === 0; }); }); if (par.length) { par.forEach(function (z) { var n = N.filter(function (x) { return z.indexOf(x) === 0; })[0]; if (!/요청/.test(z)) types(z).forEach(function (d) { put(S, { w: n, doc: d, nos: num(z) }); }); }); return; } }
            var h = /^(5\d{5}[^:：]*)[:：]?/.exec(l), lb = /^([^:：(]{2,40})[:：]/.exec(l), lab = []; if (h) { cur = num(h[1]); l = l.slice(h[0].length); } else if (lb) { lab = types(lb[1]); if (!lab.length && !num(l).length) return; l = l.slice(lb[0].length); }
            cutC(l).forEach(function (c) {
                var k = types(c), on = num(c).length ? num(c) : cur, nm = N.filter(function (n) { return c.indexOf(n) >= 0; }); if (!on.length) return;
                if (MISS.test(c)) { if (/(답|회신|답장)(은|을|이|는)?\s*(글\S*\s*)?(아직\s*)?(찾지|못\s*찾)/.test(c)) return; (k.length ? k : lab.length ? lab : /서류|자료/.test(c) ? ['생산 서류'] : []).forEach(function (d) { on.forEach(function (n) { put(M, { no: n, doc: d }); }); }); return; }
                if (nm.length === 1 && /발송|전달|보냄|보냈|송부|회신|답해|준\s*것|진행/.test(c) && !/요청/.test(c)) (k.length ? k : lab).forEach(function (d) { put(S, { w: nm[0], doc: d, nos: on }); });
            });
        });
        M = M.filter(function (m) { return !S.some(function (x) { return x.doc === m.doc && x.nos.indexOf(m.no) >= 0; }); });   // 보냈다고도 적힌 것은 묻지 않는다
        return { M: M, S: S };
    }
    /** 못 찾은 것 → 담당자별. kin(a, b) 는 같은 프로젝트의 제품인가 */
    function misWho(R, my, kin) {
        var O = {}; R.M.forEach(function (m) { var L = R.S.filter(function (s) { return (s.doc === m.doc || m.doc === '포장 도면' && s.doc === '포장 3D') && s.w !== my; }), a = L.filter(function (s) { return s.nos.indexOf(m.no) >= 0; })[0], b = !a && L.filter(function (s) { return s.nos.some(function (n) { return kin(n, m.no); }); })[0], w = (a || b || {}).w || ''; (O[w] = O[w] || []).push({ no: m.no, doc: m.doc, near: b ? b.nos.filter(function (n) { return kin(n, m.no); })[0] : '' }); }); return O;
    }
    function misSay(o) {
        var A = Object.keys(o.by).filter(Boolean), un = o.by[''] || [], lst = function (L) { var P = {}; L.forEach(function (x) { (P[x.no] = P[x.no] || []).push(x.doc); }); return Object.keys(P).sort().map(function (n) { return '- ' + n + (o.day[n] ? ' (' + o.day[n] + ')' : '') + ': ' + P[n].join(', '); }).join('\n'); };
        // 이름은 다르지만 같은 것일 수 있는 글이 있으면 달라고 하지 않고 "그것으로 되는지" 를 먼저 여쭌다 — 받는 분은 요청하신 분
        var ask = function (w, L) { var P = {}; L.forEach(function (x) { var k = x.doc + '|' + x.like.map(function (l) { return l.at; }).join(); (P[k] = P[k] || { x: x, n: [] }).n.push(x.no); }); return Object.keys(P).map(function (k) { var x = P[k].x; return '- ' + P[k].n.sort().map(function (n) { return n + (o.day[n] ? ' (' + o.day[n] + ')' : ''); }).join(', ') + ' ' + x.doc + ' → ' + x.like.map(function (l) { return md(l.at) + ' ' + (l.by === w ? '보내 주신 ' : l.by === o.my ? '제가 보낸 ' : l.by + ' 님이 보내신 ') + (l.k || '"' + cut(l.sj, 50) + '"'); }).join(', '); }).join('\n'); };
        var one = function (w, L0) { var K = L0.filter(function (x) { return x.like && x.like.length; }), Z = L0.filter(function (x) { return x.re; }), L = L0.filter(function (x) { return !x.re && !(x.like && x.like.length); }), h = w ? (o.ttl && o.ttl[w] ? w + ' ' + o.ttl[w] + '님' : hon(w)) : '[확인 필요: 받는 분]', nr = L.filter(function (x) { return x.near; })[0]; return '**' + h + '께**' + (w && o.off[w] ? ' ✈️ ' + o.off[w] : '') + '\n\n안녕하십니까 ' + o.my + ' 입니다.\n' + h + ' !\n\n' + (K.length ? (w && K[0].req === w ? '요청하신 ' : '') + 'VINA 생산 자료 가운데 아래 것은 그 이름으로 보낸 메일을 찾지 못했습니다. 대신 이미 온 자료로 되는지 여쭙니다.\n' + ask(w, K) + '\n\n이것으로 되면 그렇다고만 알려 주시고, 따로 필요하시면 무엇이 더 있어야 하는지 알려 주시기 바랍니다.' + (L.length || Z.length ? '\n\n그리고 ' : '') : '') + (Z.length ? '전에 보내 주신 VINA 생산 자료를 다시 보내 달라는 요청이 있었습니다. 다시 보내신 메일은 찾지 못했습니다.\n' + Z.map(function (x) { return '- ' + x.no + (o.day[x.no] ? ' (' + o.day[x.no] + ')' : '') + ': ' + x.doc + ' — ' + md(x.at) + ' 에 보내 주심, ' + md(x.re) + ' 에 다시 요청'; }).join('\n') + '\n\n이미 다시 보내셨으면 보내신 날만 알려 주시고, 아직이면 사전 조립 전에 보내 주실 수 있는지 확인 부탁드립니다.' + (L.length ? '\n\n그리고 ' : '') : '') + (L.length ? 'VINA 생산에 필요한 아래 자료를 보내신 메일을 제가 찾지 못했습니다.\n' + lst(L) + '\n\n이미 보내셨으면 보내신 날만 알려 주시고, 아직이면 사전 조립 전에 보내 주실 수 있는지 확인 부탁드립니다.' : '') + '\n\n수고하십시요.' + (nr ? '\n\nℹ️ 같은 프로젝트의 ' + nr.near + ' 자료를 보내신 분이라 적었습니다. 맞는지 봐 주세요.' : ''); };
        return '📨 **빠진 서류를 여쭐 글 ' + (A.length + (un.length ? 1 : 0)) + '통** — 보내지 않았습니다\n\n' + A.map(function (w) { return one(w, o.by[w]); }).concat(un.length ? [one('', un)] : []).join('\n\n---\n\n') + (un.length ? '\n\n❓ **' + un.map(function (x) { return x.doc; }).filter(function (d, i, a) { return a.indexOf(d) === i; }).join(', ') + ' 은(는) 어느 분께 여쭐까요?** 앞 답과 메일에서 보내시던 분을 찾지 못했습니다. "○○○ 책임님" 처럼 이름만 적어 주시면 채웁니다.' : '') + '\n\n' + ((o.got || []).length ? '**편지함에서 찾아 뺀 것**\n' + o.got.map(function (g) { return '- ' + g.no + ' ' + g.doc + ' — ' + md(g.t) + ' ' + g.w + ' 님: "' + g.s + '"'; }).join('\n') + '\n\n' : '') + (o.nobox ? '⚠️ 편지함을 읽지 못해, 이미 온 것이 섞여 있을 수 있습니다.\n' : '') + '바로 앞 답에서 못 찾았다고 한 것만 옮겼습니다. 메일을 찾지 못했을 뿐, 안 보내셨다는 뜻은 아닙니다.';
    }
    /** 순수 함수 — 편지함에 그 자료를 보냈거나 "전에 보낸 것으로 하라" 는 글이 있으면 그 글(새것). P = { u: 이 제품의 모델 이름들, oth: 같은 프로젝트의 다른 모델 이름·번호, w: 제품 낱말, sz: 크기(같은 이름이 둘일 때만) } */
    function misBox(m, B, P) {
        var rx = (DOCT.filter(function (d) { return d[0] === m.doc; })[0] || [])[1] || /첨부|\.zip|\.pptx?|\.gwb/i, has = function (s, z) { return new RegExp('(^|[^A-Za-z0-9])' + String(z).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?![A-Za-z0-9])', 'i').test(s); };
        return (B || []).filter(function (y) {
            if (privSj9(y.sj, y.c)) return false; var c = String(y.c || '').split(/-{3,}\s*Original|\nFrom\s*:/)[0], s = y.sj + ' ' + c, low = s.replace(/_/g, ' ').toLowerCase(); if (!rx.test(c) && !rx.test(y.sj)) return false;
            if (!/첨부|공유해?\s*드|전달\s*(드|합|완료)|송부\s*(드|합|완료)|진행\s*바랍|업로드|\.(zip|pptx?|xlsx?|pdf|gwb)/i.test(c)) return false;
            if (s.indexOf(m.no) >= 0 || P.u.some(function (u) { return has(s.replace(/_/g, ' '), u); })) return true; if (P.oth.some(function (z) { return has(s.replace(/_/g, ' '), z); })) return false;
            return !!P.w && low.indexOf(P.w) >= 0 && (!P.sz || low.indexOf(P.sz) >= 0);
        }).sort(function (a, b) { return b.t - a.t; })[0] || null;
    }
    async function misGo(a) {
        var my = (window.getActiveUserName && window.getActiveUserName()) || '', o = MIS9; if (a.who) { if (!o || !(o.by[''] || []).length) return false; var by = Object.assign({}, o.by); by[a.who] = (by[a.who] || []).concat(by['']); delete by['']; o = Object.assign({}, o, { by: by, ttl: Object.assign({}, o.ttl) }); if (a.ttl) o.ttl[a.who] = a.ttl; }
        else {
            var bk = (((window.tabData || {}).addressBook) || []), d = null; try { d = TODO9 && await Promise.race([TODO9.p, new Promise(function (z) { setTimeout(z, 8000, null); })]); } catch (e) { d = null; }
            var N = bk.map(function (x) { return x && x.name; }).concat(d ? Object.keys(d.G.AD) : []).filter(function (n, i, L) { return /^[가-힣]{2,4}$/.test(n || '') && L.indexOf(n) === i; }), R, X9 = d ? d.G : null; if (a.rows && !X9) { try { X9 = await Promise.race([gather(function () { }), new Promise(function (z) { setTimeout(z, 12000, null); })]); } catch (e) { X9 = null; } }
            R = a.rows ? rowMis(a.rows, X9 ? [].concat.apply([], Object.keys(X9.T).map(function (k) { return X9.T[k]; })) : [], my) : misRead(a.miss, N); if (!R.M.length && a.rows) { say('📨 **달라고 하실 것이 없습니다**\n\n앞 답의 서류는 모두 보낸 메일이 있습니다.'); return true; } if (!R.M.length) return false;
            var LK = R.M.filter(function (m) { return m.re || m.like && m.like.length; }); R.M = R.M.filter(function (m) { return LK.indexOf(m) < 0; });
            var F = {}; if (d) (d.G.S || []).forEach(function (s) { var m = s.meta || {}; (JSON.stringify([m.KTKPN, m.models] || '').match(/(?:^|\D)5\d{5}(?!\d)/g) || []).forEach(function (c) { F[c.slice(-6)] = s.file; }); });
            // 앞 답은 저장된 메일만 봤을 수 있다 — 글을 만들기 직전에 편지함을 한 번 더 본다
            var BX = null, got = []; try { BX = window._qaBoxLater9 ? await Promise.race([window._qaBoxLater9(Date.now() - 45 * DAY), new Promise(function (z) { setTimeout(z, 12000, null); })]) : null; } catch (e) { BX = null; }
            if (BX && BX.length && R.M.length) R.M = R.M.filter(function (m) {
                var f = F[m.no] || '', U = d && f ? befUnits(d.G, String(f).replace(/\.json$/, '')) : {}, w9 = befWord(String(f).replace(/\.json$/, '')), twin = Object.keys(F).some(function (n) { return F[n] !== f && befWord(String(F[n]).replace(/\.json$/, '')) === w9; }), one = Object.keys(F).filter(function (n) { return F[n] === f; }).length === 1;
                var y = misBox(m, BX, { u: Object.keys(U).filter(function (u) { return U[u] === m.no; }), oth: Object.keys(U).filter(function (u) { return U[u] !== m.no; }).concat(Object.keys(F).filter(function (n) { return n !== m.no; })), w: one ? w9 : '', sz: twin ? (String(f).match(/0*(\d{1,2}\.\d)/) || [])[1] || '' : '' }); if (y) got.push({ no: m.no, doc: m.doc, t: y.t, w: nmOf(y.f || y.w), s: cut(own(String(y.c || '')).replace(/^\s*안녕하\S*\s*/, ''), 110) }); return !y; });
            if (!R.M.length && !LK.length) { say('📨 **달라고 하실 것이 없습니다**\n\n앞 답에서 못 찾았다고 한 자료를 편지함에서 찾았습니다.\n' + got.map(function (g) { return '- ' + g.no + ' ' + g.doc + ' — ' + md(g.t) + ' ' + g.w + ' 님: "' + g.s + '"'; }).join('\n') + '\n\n파일이 맞는지는 메일을 열어 확인해 주세요.'); return true; }
            o = { my: my, by: misWho(R, my, function (x, y) { return F[x] && F[x] === F[y]; }), day: {}, off: {}, got: got, nobox: !(BX && BX.length) }; LK.forEach(function (m) { var w = m.re ? m.w : m.req; (o.by[w] = o.by[w] || []).push(m); }); if (d) { d.plan.forEach(function (p) { p.no.forEach(function (n) { o.day[n] = p.say ? p.say + ' 생산 예정' : p.prep ? md(p.prep) + ' 사전 조립' : md(p.due) + ' 생산'; }); }); Object.keys(o.by).filter(Boolean).forEach(function (w) { var e = mailOf(d.G, w); if (e) o.off[w] = awayText({ to: e, who: w }, d.G, Date.now()); }); }
        }
        say(misSay(o)); MIS9 = Object.assign({}, o, { at: Date.now(), msg: SAID }); return true;
    }
    /** 순수 함수 — 부품표 답의 표를 그대로 [{ no, u, done: [줄], wait: [줄], more, etc }] */
    function tellRead9(t) {
        var O = [], c = null, k = ''; String(t).split('\n').forEach(function (l) {
            var h = /^(?:🔖\s*)?(?:🧱\s*)?\*\*(5\d{5})(?: \(([^)]*)\))? — /.exec(l); if (h) { c = { no: h[1], u: h[2] || '', done: [], wait: [], etc: 0, more: { done: 0, wait: 0 } }; O.push(c); k = ''; return; } if (!c) return;
            if (/^\*\*결재 중/.test(l)) k = 'wait'; else if (/^\*\*결재 완료/.test(l)) k = 'done'; else if (/^\*\*/.test(l)) k = 'etc'; else if (k === 'etc' && /^- /.test(l)) c.etc++;
            var m = /^그 밖에 (\d+)가지/.exec(l); if (m && c.more[k] === 0) c.more[k] = +m[1]; if (!/^\|/.test(l) || k !== 'done' && k !== 'wait' || /^\|\s*(바뀐 것|---)/.test(l)) return; var r = l.split('|').slice(1, -1).map(function (z) { return z.replace(/\*\*/g, '').trim(); }); if (r.length >= 4) c[k].push({ w: r[0], d: r[1], n: r[2], e: r[3] });
        }); return O;
    }
    function tellSay9(O, day, my) {
        var ln = function (x) { return '- ' + x.w + ' · ' + x.d + (x.n && x.n !== '1' ? ' · 수량 ' + x.n : '') + ' (' + x.e.split(' · ')[0] + ')'; }, both = [];
        var body = O.map(function (c) {
            c.wait.forEach(function (x) { var m = /^(\d{6}) → (\d{6})/.exec(x.w); if (m && c.done.some(function (y) { return (/→ (\d{6})/.exec(y.w) || /^(\d{6}) 추가/.exec(y.w) || [])[1] === m[1]; })) both.push('※ ' + c.no + ' 의 ' + m[1] + ' 은 결재 중인 변경이 끝나면 ' + m[2] + ' 로 다시 바뀝니다.'); });
            return '[' + c.no + (c.u ? ' ' + c.u : '') + (day[c.no] ? ', ' + day[c.no] : '') + ']' + (c.done.length ? '\n■ 결재 완료 ' + (c.done.length + c.more.done) + '가지\n' + c.done.map(ln).join('\n') + (c.more.done ? '\n- 그 밖에 ' + c.more.done + '가지' : '') : '') + (c.wait.length ? '\n■ 결재 중 ' + (c.wait.length + c.more.wait) + '가지 — 아직 확정이 아닙니다\n' + c.wait.map(ln).join('\n') + (c.more.wait ? '\n- 그 밖에 ' + c.more.wait + '가지' : '') : '');
        }).join('\n\n'), W = O.some(function (c) { return c.wait.length; }), E = O.reduce(function (a, c) { return a + c.etc; }, 0), T = O.some(function (c) { return c.more.done || c.more.wait; });
        return '📨 **VINA 에 알릴 글** — 보내지 않았습니다\n\n**제목**\n[' + O.map(function (c) { return c.no; }).join(', ') + '] 부품표 변경 안내' + (W ? ' (결재 완료 / 결재 중)' : '') + '\n\n**내용**\n안녕하십니까 ' + my + ' 입니다.\n아래 제품의 부품표에서 바뀐 것을 알려드립니다.\n\n' + body + (both.length ? '\n\n' + both.join('\n') : '') + (W ? '\n\n결재 중인 것은 확정되기 전까지 적용하지 말아 주시고, 자재 준비에 문제가 있으면 알려 주시기 바랍니다.' : '\n\n자재 준비에 문제가 있으면 알려 주시기 바랍니다.') + '\n\n수고하십시요.\n\n---\n보내시기 전에\n- 번호와 내역은 앞 답의 표를 그대로 옮겼습니다.' + (E ? '\n- 앞 답에서 "이 제품에 드는지 확인이 필요하다" 고 한 문서 ' + E + '건은 뺐습니다.' : '') + (T ? '\n- 표가 길어 일부는 개수만 적었습니다. 문서를 붙여 주세요.' : '') + '\n- 받는 분은 적지 않았습니다. "VINA 에 챙겨 보낼 서류 뭐야" 라고 물으시면 연락할 분이 나옵니다.';
    }
    async function sendGo(q0) {
        var a = sendQ(q0); if (!a) return false; push('user', q0); if (a.shp) { if (await shipGo9(a.shp)) return true; window._ganttQaHistory.pop(); return false; } if (!a.chg) { if (await misGo(a)) return true; window._ganttQaHistory.pop(); return false; }
        var O = tellRead9(a.chg).filter(function (c) { return c.done.length || c.wait.length; }), day = {}; if (!O.length) { window._ganttQaHistory.pop(); return false; }
        try { var d = TODO9 && await Promise.race([TODO9.p, new Promise(function (z) { setTimeout(z, 3000, null); })]); if (d) d.plan.forEach(function (p) { p.no.forEach(function (n) { day[n] = p.say ? p.say + ' 생산 예정' : md(p.due) + ' 생산 예정'; }); }); } catch (e) { day = {}; }
        say(tellSay9(O, day, (window.getActiveUserName && window.getActiveUserName()) || '')); return true;
    }
    function befQ(q) {
        if (sendQ(q)) return { snd9: 1 }; if (resQ(q)) return { res9: 1 }; var a9 = prdQ(q) || asmQ(q, Date.now()); if (a9) return a9;
        try { if (window._qaNorm && !/[A-Za-z]{3}|\d{6}/.test(String(q || ''))) q = window._qaNorm(q) || q; } catch (e) { /* 다듬지 못하면 적힌 대로 */ }
        var m9 = befMore(q); if (m9) q = m9; var rd9 = befRdy(q) ? 1 : 0;
        var dt9 = befDate(q); if (dt9 && befAny(dt9.q)) return { no: [], w: [], any: 1, rdy: befRdy(dt9.q) ? 1 : 0, day: dt9.d };
        if (befAny(q)) return { no: [], w: [], any: 1, rdy: rd9 };
        q = String(q || ''); if (q.length > 70 || !rd9 && (!/(생산|조립|양산)\s*(들어가기\s*|시작\s*|하기\s*)?전(에|까지)?/.test(q) || !/남은|남았|남아|걸린|막힌|챙길|챙겨|확인할|해야|준비할|준비해|끝내야|끝나야|할\s*일|할\s*거/.test(q)) || /메일|써\s*줘|작성|초안|왜/.test(q) || /양산/.test(q) && befNo(q)) return null;
        var N = (q.match(/(?:^|\D)(\d{6})(?!\d)/g) || []).map(function (s) { return s.replace(/\D/g, ''); }), W = (q.match(/[A-Za-z]{3,}[A-Za-z0-9.]*/g) || []); if (N.some(function (n) { return n.charAt(0) !== '5'; })) return null; var Z = N.length ? [] : (q.replace(/[A-Za-z][A-Za-z0-9.]*/g, ' ').match(/\d{1,2}(?:\.\d)?(?!\d)/g) || []); return N.length || W.length ? { no: N, w: W, sz: Z, rdy: rd9 } : null;
    }
    // 그 프로젝트의 모델 이름 ↔ 제품 번호(부품표에서)
    function befUnits(G, f) { var U = {}; (G.S || []).forEach(function (s) { if (String(s.file).replace(/\.json$/, '') !== f) return; var td = s.open ? window.tabData : s.td, B = (td && td.bomByUnit) || {}; Object.keys(B).forEach(function (u) { var n = String((B[u] || {}).material || ''); if (/^5\d{5}$/.test(n) && /^[A-Za-z0-9]{2,8}$/.test(u)) U[u.toUpperCase()] = n; }); }); return U; }
    /** 이 글이 그 제품 이야기인가 — 1 맞음, -1 다른 제품, 0 모름. 제품 번호 → 모델 이름 → 부품표 차례로 본다 */
    function befFit(t, nos, U, M) {
        t = String(t || ''); var any = function (L) { return L.some(function (n) { return nos.indexOf(n) >= 0; }) ? 1 : -1; }, N = (t.match(/(?:^|\D)(5\d{5})(?!\d)/g) || []).map(function (s) { return s.slice(-6); }); if (N.length) return any(N);
        var V = Object.keys(U).filter(function (u) { return new RegExp('(^|[^A-Za-z0-9])' + u + '(?![A-Za-z0-9])', 'i').test(t); }).map(function (u) { return U[u]; }); if (V.length) return any(V);
        var P0 = (t.match(/(?:^|\D)([1-4]\d{5})(?!\d)/g) || []).map(function (s) { return s.slice(-6); }).filter(function (c) { return M[c]; }), Q = [].concat.apply([], P0.map(function (c) { return M[c]; })); return Q.length ? any(Q) : 0;
    }
    // 이 프로젝트에서 동료끼리 부탁했고 뒤에 온 글이 없는 것 — 보름 안
    function befMates(G, f, now, had, fit) {
        return Object.keys(G.T).map(function (k) { return rel(G, k).slice().sort(function (a, b) { return b.t - a.t; })[0]; }).filter(function (x, i, A) { return x && A.indexOf(x) === i && !x.mine && now - x.t < 15 * DAY && had.indexOf(key(x.sj)) < 0 && ((projOf(G, x.sj) || x.guess || '').replace(/\.json$/, '') === f || (x.ps || []).some(function (z) { return String(z).replace(/\.json$/, '') === f; })) && String(x.to || '').trim() && String(x.to).indexOf(G.my) < 0 && !emails(x.to).some(function (e) { return e.split('@')[0] === G.id; }) && /바랍니다|부탁|요청\s*드립|주세요/.test(own(x.b)); })
            .map(function (x) { var z = fit ? fit(x.sj) || fit(own(x.b)) : 0; return z < 0 ? null : { x: x, z: z }; }).filter(Boolean).sort(function (a, b) { return b.z - a.z || b.x.t - a.x.t; }).slice(0, 5).map(function (o) { var x = o.x, s = own(x.b).replace(/\s+/g, ' ').split(/(?<=[.!?])\s+/).filter(function (z) { return z.length > 9 && /바랍니다|부탁|요청\s*드립|주세요/.test(z) && !/(파일|버전|기존|이전)\S*\s*[\s\S]{0,60}로\s*진행\s*(바랍|부탁)/.test(z) && !/^(참조|참고)|(참조|참고)\s*(부탁|바랍)|(문의|궁금)\S*\s*(사항|점)?\S*\s*있으시/.test(z); })[0]; return s ? { t: x.t, w: bookName(mailsOf(G, x)[0]) || x.w, to: bookName(emails(x.to)[0]) || nmOf(x.to).replace(/^['"\s]+|['"\s]+$/g, ''), s: s, sj: x.sj, z: o.z } : null; }).filter(Boolean);
    }
    // JIRA 이슈 앞 글자 → 어느 파일의 어느 제품인가(앱에 등록한 JIRA 코드에서)
    function befKeys(S) {
        var K = {}; (S || []).forEach(function (s) {
            var td = (s.open ? window.tabData : s.td) || {}, L = td.jiraLinksByUnit || {}, B = td.bomByUnit || {}, m = s.meta || {}, A = [].concat(m.models || []).filter(function (x) { return x && /^5\d{5}$/.test(String(x.KTKPN || '')); });
            Object.keys(L).forEach(function (u) { var k = String((L[u] || {}).projectKey || '').trim().toUpperCase(); if (!k) return; var h = A.filter(function (x) { return x.unitId === u; })[0], n = String((B[u] || {}).material || (h && h.KTKPN) || (A.length === 1 && A[0].KTKPN) || (A.length < 2 && /^5\d{5}$/.test(String(m.KTKPN || '')) && m.KTKPN) || ''); (K[k] = K[k] || []).push({ f: String(s.file).replace(/\.json$/, ''), no: /^5\d{5}$/.test(n) ? n : '' }); });
        }); return K;
    }
    // 시험 문제를 찾을 낱말 — 파일 이름에서 고객 이름 다음의 제품 이름, 짧거나 없으면 고객 이름
    function befWord(f) { var A = String(f || '').toLowerCase().split('_'), w = A.slice(1).map(function (z) { return (z.match(/[a-z]{5,}\d*/) || [''])[0]; }).filter(Boolean)[0]; return w || (A[0].match(/[a-z]{3,}/) || [''])[0]; }
    /** 안 닫힌 시험 문제를 이 제품 것만 — [{ s 글, c 카드, ans }]. 같은 파일의 형제 제품에서 나온 것은 그렇다고 적고, 다른 프로젝트 것은 뺀다 */
    function befRel(R, o) {
        var L = []; (R.iss || []).forEach(function (j) {
            var W = o.keys[String(j.k).split('-')[0]] || [], me = W.some(function (x) { return x.f === o.f && (!x.no || o.nos.indexOf(x.no) >= 0); }), sib = W.filter(function (x) { return x.f === o.f; })[0], z = W.length ? (me ? 1 : sib ? 2 : -1) : o.fit(j.title + ' ' + j.pj); if (z < 0) return;
            var jc = o.cards.filter(function (x) { return String(x.sj).indexOf(j.k) >= 0 && !/\d/.test(String(x.sj).charAt(String(x.sj).indexOf(j.k) + j.k.length)); })[0] || null;
            L.push({ k: j.k, t: j.t, c: jc, ans: !(jc && jc.kind === 'reply') && !!j.c && !(j.by && j.c.who === j.by), s: '**' + j.k + ' ' + cut(j.title, 70) + '**' + (j.own ? ' · 담당 ' + j.own : '') + ' · ' + (jc && jc.kind === 'reply' ? md(jc.t) + ' ' + jc.who + ' 님이 보낸 메일에 내가 답해야 함' : jc && jc.kind === 'nudge' ? md(jc.t) + ' 에 여쭙고 ' + jc.who + ' 님 답 기다림' : j.c ? md(j.c.t) + ' ' + j.c.who + ': "' + cut(j.c.x, 100) + '"' : md(j.t) + ' 뒤로 답이 안 보임') + (z === 2 ? ' · ' + sib.no + ' 에서 나온 문제, 이 제품도 해당하는지 확인' : z ? '' : ' · 이 제품 것인지 확인') });
        });
        (R.mail || []).forEach(function (m) {
            var z = o.fit(m.sj), pn = (String(m.sj).match(/\(([A-Z0-9][A-Z0-9-]{6,})\)/) || [])[1] || '', has = pn && o.bom.indexOf(pn) >= 0; if (z < 0) return; var c = o.cards.filter(function (x) { return key(x.sj) === key(m.sj); })[0] || null;
            L.push({ t: m.t, ans: false, c: c, s: '**' + cut(m.sj.replace(/^((re|fw|fwd|회신|전달)\s*[:：]\s*)+/i, ''), 80) + '** · ' + md(m.t) + ' 메일' + (c && c.who ? ' · ' + c.who + ' 님 답 기다림' : '') + (has ? ' · 이 제품에도 들어가는 부품' : z > 0 ? '' : ' · 이 제품 것인지 확인') });
        });
        return L.sort(function (a, b) { return a.ans - b.ans || b.t - a.t; });
    }
    function befSay(o, now) {   // 전체 답 — 첫 화면은 befShort
        var W = (o.pre || []).slice(), li = function (c, t) { var i = W.indexOf(c); if (i < 0) i = W.push(c) - 1; return (i + 1) + '. ' + t; }, P9 = o.plan, p = P9[0], t = '', doc = function (d) { return '- ' + md(+new Date(d.at)) + ' ' + cut(String(d.title).split(/\s\/\s/)[0], 80) + ' (' + d.drafter + ' 님)'; };
        var must = o.eco.map(function (c) { return li(c, c.ecoO ? '**' + ecoWord(c.ecoO.D) + ' 결재 중**\n' + c.ecoO.D.map(function (d) { return '   - ' + cut(String(d.title).split(/\s\/\s/)[0].trim(), 80) + ' — ' + d.drafterName + ' 님이 ' + md(+new Date(d.draftedAt)) + ' 올림, 지금 ' + String(d.currentUsers).trim().split(/[\s,]+/).join(', ') + ' 님 차례'; }).join('\n') : noMark(c.why).replace(/ — \d+\/\d+ 생산$/, '') + ' (여쭤볼 분 ' + c.who + ')'); }).concat(o.open.map(function (d) { return doc(d) + ' — 결재 중'; })).concat(o.mate.map(function (m) { var i = o.pre && o.mk ? W.indexOf(o.mk(m)) : -1; return (i < 0 ? '- ' : (i + 1) + '. ') + '동료 답: ' + mateLine(m); }));
        t = '🏭 **' + o.name + ' 생산 전에 남은 일**' + (o.pm ? '\n담당 ' + o.pm + ' 님' + (o.pmOff ? ' · ✈️ ' + o.pmOff : '') + ' — 내가 볼 수 있는 메일과 결재만으로 정리했습니다' : '') + '\n\n' + (P9.length ? nwOnce(P9.map(function (x) { return '- ' + planLine(x); }).join('\n')) : '- 생산 예정일은 메일의 일정표에서 찾지 못했습니다.') + (o.miss9 ? '\n\n' + md(o.miss9) + ' 에 조립하거나 생산하는 내 제품은 일정 메일에 없어, 가장 가까운 것으로 답합니다.' : '') + ((o.ship || []).length ? '\n\n' + shipBadSay9(o.ship) : '');
        if (o.rdy) { var nR = (o.rel || []).length, nA = o.asm ? o.asm.a.length : 0; t = t.replace('\n\n', function () { return '\n\n' + (must.length || nR || nA ? '**아직입니다.** ' + [must.length ? '끝나야 하는 것 ' + must.length + '건' : '', nA ? '답이 안 보이는 조립 문제 ' + nA + '건' : '', nR ? '이대로 생산해도 되는지 정할 시험 문제 ' + nR + '건' : ''].filter(Boolean).join(', ') + '이 남아 있습니다.' : o.err || o.rel === null ? '다 됐는지 말씀드릴 수 없습니다. 읽지 못한 자료가 있습니다.' : '앱에서 볼 수 있는 메일과 결재에서는 막고 있는 것을 찾지 못했습니다. 현장 준비는 모릅니다.') + '\n\n'; }); }
        t += '\n\n**생산 전에 끝나야 하는 것**\n' + (must.length ? must.join('\n') : o.err ? '- 결재 문서함을 읽지 못했습니다. 없는 것이 아니라 모르는 것입니다.' : '- 결재 중인 문서와 답을 기다리는 확인을 찾지 못했습니다.');
        // 🔧 사전 조립·생산에서 나온 이슈는 시험 문제보다 급하다(2026-12-30: 생산 닷새 전 제품의 '단선 위험' 이 시험 이슈가 아니라고 빠져 있었다). 답이 있는 것은 번호만
        if (o.asm && (o.asm.a.length || o.asm.b.length)) t += '\n\n**조립·생산에서 나왔고 아직 안 닫힌 문제**' + (o.asm.a.length ? ' — 답이 안 보이는 것 ' + o.asm.a.length + '건\n' + o.asm.a.slice(0, 8).map(function (x) { return x.c ? li(x.c, x.s) : '- ' + x.s; }).join('\n') + (o.asm.a.length > 8 ? '\n- 그 밖에 ' + (o.asm.a.length - 8) + '건' : '') : '') + (o.asm.b.length ? '\n- 답이 있는 것 ' + o.asm.b.length + '건: ' + o.asm.b.slice(0, 8).map(function (x) { return x.c ? li(x.c, x.k) : x.k; }).join(', ') + (o.asm.b.length > 8 ? ' 외 ' + (o.asm.b.length - 8) + '건' : '') + ' (이슈를 닫아도 되는지 확인)' : '');
        if (o.docs) t += o.docs;
        if (o.rel === null) t += '\n\n시험에서 나온 문제는 읽지 못했습니다. 없는 것이 아니라 모르는 것입니다.'; else if (o.rel) t += o.rel.length ? '\n\n**시험에서 나왔고 아직 안 닫힌 문제 ' + o.rel.length + '건** — 이대로 생산해도 되는지 정할 것\n' + o.rel.slice(0, 8).map(function (x) { return x.c ? li(x.c, x.s) : '- ' + x.s; }).join('\n') + (o.rel.length > 8 ? '\n- 그 밖에 ' + (o.rel.length - 8) + '건' : '') : '\n\n시험에서 나왔고 안 닫힌 문제는 찾지 못했습니다.';
        var w = o.rest.map(function (c) { return li(c, shortOf(c.kind, c) + ' · ' + md(c.t) + ((o.unk || []).indexOf(c) >= 0 ? ' · 이 제품 것인지 확인' : '') + (c.voc9 ? '\n   - 같은 메일: "' + c.voc9 + '"' : '')); }); if (w.length) t += '\n\n**같은 프로젝트에서 걸려 있는 것**\n' + w.join('\n');
        if (o.ask.length) t += '\n\n**동료가 부탁했고 뒤에 온 답이 안 보이는 것**(같은 프로젝트)\n' + o.ask.map(function (m) { return '- ' + md(m.t) + ' ' + m.w + ' 님 → ' + m.to + (/^[가-힣]{2,4}$/.test(m.to) ? ' 님' : '') + ': "' + cut(m.s, 110) + '"' + (m.z ? '' : ' · 이 제품 것인지 확인'); }).join('\n');
        if (o.done.length) t += '\n\n**이미 끝난 결재**\n' + o.done.slice(0, 6).map(doc).join('\n') + (o.done.length > 6 ? '\n- 그 밖에 ' + (o.done.length - 6) + '건' : '');
        var L9 = o.later || []; if (L9.length) t += '\n\n**그 뒤 생산**: ' + L9.map(function (x) { return x.no.join(', ') + ' ' + (x.say || md(x.due)); }).join(' · ') + ' — "' + L9[0].no[0] + ' 생산 전에 남은 일 뭐야" 라고 물으시면 됩니다.';
        return { t: t + (W.length ? '\n\n"1번 메일 써줘" 라고 하시면 초안까지 만듭니다.' : '') + '\n부품이 들어올 날은 "모든 프로젝트 입고 예정 자재" 라고 물으시면 나옵니다. 실제로 왔는지는 앱에 남지 않아 여기에 없습니다.\n\n메일과 나에게 보이는 결재 문서만 봤습니다. 현장이나 말로 정한 것은 여기에 없습니다.', W: W };
    }
    /** 고객에게 말한 출하일이 이 제품의 생산보다 앞선 것 — 생산 전 답과 여쭐 글이 같이 쓴다 */
    function shipBad9(L, no) { return (L || []).filter(function (x) { return x.plan && x.plan.due > x.due && (!no || x.plan.no.some(function (n) { return no.indexOf(n) >= 0; })); }); }
    function shipBadSay9(L) { return L.map(function (x) { return '⚠️ **고객에게 말한 출하 ' + md(x.due) + '(' + x.n + '대)가 생산 ' + md(x.plan.due) + ' 보다 앞섭니다**' + (x.q ? ' — ' + md(x.t) + ' 회의록 "' + x.q + '"' : ' — ' + md(x.t) + ' 회의록') + '\n   "이거 ' + x.plan.w + ' 님께 물어볼 글로 써줘" 라고 하시면 글을 만듭니다'; }).join('\n'); }
    /** "이거 ○○ 님께 물어볼 글로 써줘" — 바로 앞 답에 출하가 생산보다 앞선다는 말이 있을 때만 */
    function shipAsk9(q) {
        q = String(q || '').trim(); if (q.length > 60 || /[:：]|고객|영업/.test(q) || !/(물어|여쭐|여쭤|확인할|확인하는|문의)/.test(q) || !/(글|메일)/.test(q) || !/써|작성|만들/.test(q)) return null;
        var m = /([가-힣]{2,4}?)\s*(책임매니저|책임|매니저|수석|선임|팀장)?\s*(님)?\s*(께|한테|에게)/.exec(q.replace(/^\s*(이거|이걸|그거|그걸|이것|출하\S*)\s*/, '')), p = m && prevQA(), z9 = m ? q.replace(m[0], ' ') : ''; if (m && !m[3] && !m[2]) return null;
        // "출하" 라고 분명히 말하면 앞 답이 무엇이든 받는다 — 다른 것(박스, 샘플 …)을 짚은 말이 섞이면 넘긴다
        if (m && /출하/.test(z9) && z9.replace(/[?.!,]/g, ' ').trim().split(/\s+/).every(function (x) { return /^(이거|이걸|그거|그걸|이것|출하|출하일|출하일정|출하날짜|날짜|일정|약속|건|건은|거|맞는지|맞출|수|있는지|5\d{5}|물어볼|물어보는|여쭐|여쭤볼|확인할|확인하는|문의할|글|글로|글을|메일|메일로|메일을|좀|써|써줘|줘|작성|작성해|작성해줘|만들어|만들어줘|주세요)$/.test(x); })) return { who: m[1], t: '', q: q };
        if (!p || !/출하[^\n]{0,40}(앞섭니다|앞섬)|출하일보다 늦습니다/.test(p.t)) return null;
        return /출하/.test(q) || /^\s*(이거|이걸|그거|그걸|이것)/.test(q) ? { who: m[1], t: p.t, q: q } : null;
    }
    /** 순수 함수 — 날짜와 수량은 코드가 옮긴다. 고객에게 보낼 글이 아니라 사내에서 먼저 여쭐 글 */
    function shipAskSay9(o, who, my, off) {
        var p = o.plan, h = hon(who), nm = o.name + ' (' + p.no.join(', ') + ')';
        return '📨 **' + h + '께 여쭐 글** — 보내지 않았습니다' + (off ? ' · ✈️ ' + off : '') + '\n\n안녕하십니까 ' + my + ' 입니다.\n' + h + ' !\n\n' + nm + ' ' + o.n + '대의 고객 출하 일정이 생산 예정보다 앞서 있어 여쭙니다.\n- 고객 회의록(' + md(o.t) + '): ' + md(o.due) + ' 출하, ' + o.n + '대\n- 생산 일정(' + md(p.t) + ' ' + (p.w === who ? '보내 주신' : p.w + ' 님') + ' 메일): ' + (p.prep ? '사전 조립 ' + md(p.prep) + ', ' : '') + '생산 ' + md(p.due) + (p.note ? ' (' + cut(p.note, 40) + ')' : '') + '\n\n' + md(o.due) + ' 출하에 맞출 수 있는지, 어려우면 언제 출하할 수 있는지 알려 주시기 바랍니다.\n\n수고하십시요.\n\n---\n' + (o.q ? '- 회의록 원문: "' + o.q + '"\n' : '') + (p.nw ? '- 보내기 전에 ' + md(p.nw.t) + ' ' + p.nw.w + ' 님의 새 일정 메일에서 날짜를 확인하세요\n' : '') + '- 고객에게는 사내에서 날짜를 정한 뒤에 알리셔야 합니다';
    }
    async function shipGo9(a) {
        var d = null; try { await todo({ max: 80, ms: 40000 }); d = await TODO9.p; } catch (e) { d = null; } if (!d) return false; var L = shipBad9(d.ship), S = L.filter(function (x) { return x.plan.no.some(function (n) { return a.q.indexOf(n) >= 0; }); }); if (!S.length && !/(?:^|\D)5\d{5}(?!\d)/.test(a.q)) S = a.t ? L.filter(function (x) { return x.plan.no.some(function (n) { return a.t.indexOf(n) >= 0; }) || a.t.indexOf(x.name) >= 0; }) : L; if (!S.length) return false;
        if (S.length > 1) { say('출하가 생산보다 앞선 것이 ' + S.length + '건입니다. 어느 것으로 쓸까요?\n' + S.map(function (x) { return '- ' + x.name + ' ' + x.plan.no.join(', ') + ' — 출하 ' + md(x.due) + ', 생산 ' + md(x.plan.due); }).join('\n') + '\n\n"' + S[0].plan.no[0] + ' 출하 ' + a.who + ' 님께 물어볼 글로 써줘" 처럼 적어 주세요.'); return true; }
        if (!bookOf().some(function (b) { return b.name === a.who; })) return false; var e = mailOf(d.G, a.who); say(shipAskSay9(S[0], a.who, d.G.my || '', e ? awayText({ to: e, who: a.who }, d.G, Date.now()) : '')); return true;
    }
    /** 순수 함수 — 첫 화면은 짧게: 생산 날짜, 할 일 많아야 다섯, 서류. 나머지는 "더 보여줘" 에(2026-12-30: 읽을 줄이 많으면 안 읽게 된다). full = befSay 의 전체 답 */
    function befShort(o, full) {
        var W = [], L = [], rest = 0, add = function (c, t) { if (!c || !emails(c.to).length && c.kind !== 'apv') { rest++; return; } if (W.length >= 5) { rest++; return; } W.push(c); L.push(W.length + '. ' + t); }, sj = function (c) { return cut(String(c.sj).replace(/^((re|fw|fwd|회신|전달)\s*[:：]\s*)+/i, '').replace(/^\[JIRA 알림\]\s*/, ''), 60); }, wt = function (c) { return sj(c) + ' — ' + (c.kind === 'reply' ? c.who + ' 님께 내가 답할 것' : c.who + ' 님 답 기다림') + ' (' + md(c.t) + ')'; };
        o.eco.forEach(function (c) { add(c, c.ecoO ? '**' + ecoWord(c.ecoO.D) + '** 결재 — 지금 ' + [].concat.apply([], c.ecoO.D.map(function (d) { return String(d.currentUsers).trim().split(/[\s,]+/); })).filter(function (n, i, a) { return n && a.indexOf(n) === i; }).join(', ') + ' 님 차례' : cut(noMark(c.why).replace(/ — \d+\/\d+ 생산$/, ''), 90) + ' (여쭤볼 분 ' + c.who + ')'); });
        o.mate.forEach(function (m) { add(o.mk ? o.mk(m) : null, md(m.t) + ' ' + m.w + ' 님이 ' + m.who + ' 님께 부탁한 것: "' + cut(m.ask, 60) + '"' + (m.away ? ' · ✈️ ' + m.away : '')); });
        var A = o.asm ? o.asm.a : [], R = o.rel || []; A.concat(R).forEach(function (x) { if (x.c) add(x.c, wt(x.c)); });
        o.rest.slice().sort(function (a, b) { return ((o.unk || []).indexOf(a) >= 0) - ((o.unk || []).indexOf(b) >= 0); }).forEach(function (c) { add(c, shortOf(c.kind, c) + ' (' + md(c.t) + ')'); });
        var P = {}, pk = []; o.plan.forEach(function (p) { var k = (p.prep ? '사전 조립 ' + md(p.prep) + ' · ' : '') + '|' + md(p.t) + ' ' + p.w; if (!P[k]) { P[k] = []; pk.push(k); } P[k].push(p.no.join(', ') + ' ' + (p.say || md(p.due) + (p.wk ? ' 주간' : '')) + (p.nw && p.nw.miss ? '(그 뒤 ' + md(p.nw.t) + ' 일정 메일에는 없음)' : '')); });
        var n9 = (/⚠️ 위 생산일보다[^\n]*/.exec(full.t) || [])[0], head = (/^[^\n]+(\n담당 [^\n]+)?/.exec(full.t) || [''])[0], rd = (/\n\n((?:\*\*아직입니다|다 됐는지|앱에서 볼 수 있는)[^\n]*)\n/.exec(full.t) || [])[1], ms = (/\n\n(\d+\/\d+ 에 조립하거나 생산하는 내 제품은[^\n]*)/.exec(full.t) || [])[1];
        var t = head + (rd ? '\n\n' + rd : '') + '\n\n' + (pk.length ? pk.map(function (k) { var z = k.split('|'); return '📅 ' + z[0] + '생산 ' + P[k].join(', ') + ' (예정, ' + z[1] + ' 님 메일)'; }).join('\n') : '📅 생산 예정일은 메일의 일정표에서 찾지 못했습니다.') + (n9 ? '\n' + n9 : '') + (ms ? '\n' + ms : '') + ((o.ship || []).length ? '\n' + shipBadSay9(o.ship) : '');
        t += '\n\n**할 일**\n' + (L.length ? L.join('\n') : o.err ? '- 결재 문서함을 읽지 못했습니다. 없는 것이 아니라 모르는 것입니다.' : '- 결재 중인 문서와 답을 기다리는 확인을 찾지 못했습니다.') + (L.length && o.err ? '\n- ⚠️ 결재 문서함을 읽지 못해 빠진 것이 있을 수 있습니다' : '') + (o.open.length ? '\n- 그 밖에 결재 중인 문서 ' + o.open.length + '건' : '');
        if (o.dshort) t += o.dshort;
        var u = []; if (o.asm && o.asm.a.length) u.push('조립·생산에서 답이 안 보이는 것 ' + o.asm.a.length + '건' + (function (K) { return K.length ? '(' + K.slice(0, 3).join(', ') + ')' : ''; })(o.asm.a.map(function (x) { return x.k; }).filter(Boolean))); if (o.asm && o.asm.b.length) u.push('답은 있고 안 닫힌 것 ' + o.asm.b.length + '건'); if (R.length) u.push('시험 ' + R.length + '건(이대로 생산해도 되는지 정할 것)'); if (o.rel === null) u.push('시험·조립 문제는 읽지 못함');
        if (u.length) t += '\n\n**안 닫힌 문제** ' + u.join(' · ');
        var F = [rest ? '할 일 ' + rest + '건' : '', u.length && o.rel !== null ? '문제의 내용' : '', o.ask.length ? '동료 부탁 ' + o.ask.length + '건' : '', o.done.length ? '끝난 결재 ' + o.done.length + '건' : '', (o.later || []).length ? '그 뒤 생산' : ''].filter(Boolean);
        return { t: t + '\n\n' + (F.length ? '"더 보여줘" — ' + F.join(', ') + '\n' : '') + (W.length ? '"1번 메일 써줘" — 초안\n' : '') + '메일과 나에게 보이는 결재만 봤습니다. 부품이 실제로 왔는지는 여기에 없습니다.', W: W, fold: F.length };
    }
    async function befAns(q0) {
        var o = befQ(q0); if (!o) return false; if (o.snd9) return await sendGo(q0); if (o.res9) return await resGo(q0);
        if (o.asm === 'res') { push('user', q0); say('🔧 **조립 결과를 적어 주시면 정리해 드립니다**\n\n앱에는 현장에서 본 것이 남지 않습니다. 아래처럼 한 번에 적어 주세요. 말로 하셔도 됩니다.\n\n오늘 조립 결과 정리해줘: 1호기 배선 간섭 있음, 라벨 위치 어긋남. 2호기 이상 없음\n\n본 것만 적으시면 됩니다. 원인과 조치는 정해진 뒤에 덧붙이셔도 됩니다.'); return true; }
        var b = push('ai', o.asm ? (/prd|cmp/.test(o.asm) ? '🏭 생산한 제품을 찾는 중…' : '🔧 조립할 제품을 찾는 중…') : '🏭 생산 전에 남은 일을 모으는 중…', { pending: true }), H = window._ganttQaHistory, off = function () { var i = H.indexOf(b); if (i >= 0) H.splice(i, 1); }, d = null, now = Date.now();
        try { await todo({ max: 80, ms: 60000 }); d = await TODO9.p; } catch (e) { d = null; } if (!d) { off(); return false; }
        if (o.asm === 'prd' || o.asm === 'cmp') { var pt9 = ''; try { pt9 = await prdGo(o, d); } catch (e) { pt9 = ''; } off(); if (!pt9) return false; push('user', q0); say(pt9); return true; }
        var nx = o.any ? (o.asm ? asmNext(d.plan, o.d, t00()) : o.day ? asmNext(d.plan, o.day, t00()) : befNext(d.plan, t00())) : null; if (o.any && !nx) { off(); push('user', q0); say('🏭 메일의 생산 일정표에서 앞으로 생산할 내 제품을 찾지 못했습니다.'); return true; }
        var PL = nx ? nx.now : d.plan.filter(function (x) { return o.no.length ? x.no.some(function (n) { return o.no.indexOf(n) >= 0; }) : o.w.every(function (w) { return x.f.toLowerCase().indexOf(w.toLowerCase()) >= 0; }) && (o.sz || []).every(function (n) { return new RegExp('(^|[^\\d.])0*' + n.replace('.', '\\.') + '(\\.0)?(?![\\d.])').test(x.f.replace(/\.json$/, '')); }); }), F = PL.map(function (x) { return x.f; }).filter(function (f, i, a) { return a.indexOf(f) === i; }), pm9 = '', lt9 = nx ? nx.later : [];
        if (!PL.length && !o.any) {   // 남이 맡은 제품 — 일정표에 앞으로의 날짜가 있을 때만 답한다
            var H9 = befFiles(d.G.S, o).filter(function (h) { return h.pm !== d.G.my; }), tb = null; try { tb = window._qaPlanTbl9 ? await window._qaPlanTbl9() : null; } catch (e) { tb = null; }
            var Q9 = [].concat.apply([], H9.map(function (h) { return h.pm; }).filter(function (n, i, a) { return a.indexOf(n) === i; }).map(function (n) { return planJobs(d.G, t00(), 45, tb, n).map(function (x) { return Object.assign({ pm: n }, x); }); })).filter(function (x) { return H9.some(function (h) { return h.f === x.f; }) && (!o.no.length || x.no.some(function (n) { return o.no.indexOf(n) >= 0; })); });
            var n9 = befNext(Q9, t00()) || (Q9.length ? { now: [Q9[0]], later: Q9.slice(1) } : null); if (n9) { PL = n9.now; lt9 = n9.later; pm9 = PL[0].pm; F = [PL[0].f]; }
        }
        if (!o.no.length && F.length !== 1) { off(); return false; }
        var no = o.no.length ? o.no : [].concat.apply([], PL.map(function (x) { return x.no; })), f = (F[0] || '').replace(/\.json$/, ''), M = mem(), has = function (s) { return no.some(function (n) { return String(s).indexOf(n) >= 0; }); }, inF = function (c) { return f && String(c.f || '').replace(/\.json$/, '') === f; }, S = {}, err = 0;
        if (o.asm === 'trb') {
            var mt9 = (d.G.S.filter(function (s) { return String(s.file).replace(/\.json$/, '') === f; })[0] || {}).meta || {}, wh9 = []; [['기구', '기구담당자'], ['회로', 'HW담당자'], ['펌웨어', 'FW담당자'], ['패널(LCM)', 'LCM담당자'], ['터치', 'TSP담당자']].forEach(function (z) { String(mt9[z[1]] || '').split(/[,\/.]/).map(function (n) { return n.trim(); }).filter(function (n) { return /^[가-힣]{2,4}$/.test(n) && n !== d.G.my; }).slice(0, 3).forEach(function (n) { var e = mailOf(d.G, n); wh9.push({ r: z[0], n: n, off: e ? awayText({ to: e, who: n }, d.G, now) : '' }); }); });
            var kk9 = befKeys(d.G.S), p9 = PL[0]; off(); push('user', q0); say(asmTrb({ name: no.join(', '), d: p9 && (p9.prep && p9.prep >= t00() ? p9.prep : p9.due), who: wh9, plan: p9 && p9.w, keys: Object.keys(kk9).filter(function (k) { return kk9[k].some(function (x) { return x.f === f && (!x.no || no.indexOf(x.no) >= 0); }); }).map(function (k) { var n = kk9[k].map(function (x) { return x.no; }).filter(Boolean)[0]; return k + (n ? '(' + n + ')' : ''); }) })); return true;
        }
        var dp9 = o.asm || !no.length ? null : docRows9(no, !pm9);
        var rp9 = f && window._relOpen9 ? Promise.race([Promise.resolve().then(function () { return window._relOpen9([befWord(f)], { all: 1 }); }), new Promise(function (z) { setTimeout(z, 9000, null); })]).catch(function () { return null; }) : null;
        await Promise.all(no.slice(0, 4).map(async function (n) { try { var j = await (await fetch('http://127.0.0.1:5000/gw/approval/search?onlyApprovalForm=0&keyword=' + n)).json(); if (!j || !j.items) err++; else j.items.forEach(function (x) { S[x.id] = x; }); } catch (e) { err++; } }));
        var A = Object.keys(S).map(function (k) { return S[k]; }).filter(function (x) { return now - +new Date(x.at) < 45 * DAY && /E\.?C\.?[OR]|신뢰성|원자재|시제품|승인/i.test(x.formName + x.title) && !/출장|DMS/.test(x.formName); }).sort(function (a, c) { return a.at < c.at ? 1 : -1; });
        var U9 = f ? befUnits(d.G, f) : {}, M9 = {}; if (f) { try { M9 = partMap(d.G, d.plan.concat(PL), await ecoBodies()); } catch (e) { M9 = partMap(d.G, d.plan.concat(PL)); } } var K9 = befKeys(d.G.S), fit = function (t) { var jk = /(?:^|[^A-Za-z0-9])([A-Z]{3,7})-\d{1,5}(?!\d)/.exec(String(t || '')), W9 = jk && K9[jk[1]]; if (W9 && W9.every(function (x) { return x.no; })) return W9.some(function (x) { return no.indexOf(x.no) >= 0; }) ? 1 : -1; return befFit(t, no, U9, M9); }, of = function (c) { return fit(c.sj) || fit(c.x ? c.x.sj : '') || fit(c.x ? own(c.x.b) : c.txt || ''); };
        var C = d.C.filter(function (c) { return !hid(M.seen[c.key], now); }), eco = C.filter(function (c) { return c.arr9 ? false : c.eco9 ? has(c.sj + ' ' + c.why + ' ' + c.subject + ' ' + c.body) : (c.vw9 || c.apw) && (inF(c) || has(c.sj + ' ' + c.why)) && of(c) >= 0; }), ids = [].concat.apply([], eco.map(function (c) { return c.ecoO ? c.ecoO.D.map(function (x) { return +x.id; }) : []; }));
        var rest = C.filter(function (c) { return eco.indexOf(c) < 0 && inF(c) && (c.kind === 'nudge' || c.kind === 'reply' || c.kind === 'apv') && emails(c.to).length && !c.shipc && !c.arr9 && of(c) >= 0; }), asm = null, rel = undefined; if (rp9) { var ro = await rp9; if (!ro) rel = null; else {
            var bm = ''; d.G.S.forEach(function (s) { if (String(s.file).replace(/\.json$/, '') !== f) return; var td = s.open ? window.tabData : s.td, B = (td && td.bomByUnit) || {}; Object.keys(B).forEach(function (u) { if (no.indexOf(String((B[u] || {}).material || '')) >= 0) bm += JSON.stringify(B[u]); }); });
            var ro9 = { keys: K9, f: f, nos: no, fit: fit, bom: bm, cards: rest }, as = function (z) { return { iss: ro.iss.filter(function (j) { return (j.tst === 0 || j.tst === false) === z; }), mail: z ? [] : ro.mail }; }; rel = befRel(as(false), ro9); var AS = befRel(as(true), ro9); asm = { a: AS.filter(function (x) { return !x.ans; }), b: AS.filter(function (x) { return x.ans; }) };
            rest = rest.filter(function (c) { return !rel.concat(AS).some(function (x) { return x.c === c; }); }); } }
        var dr9 = dp9 && await dp9, dl9 = dr9 ? docLine9(dr9, [].concat.apply([], Object.keys(d.G.T).map(function (k) { return d.G.T[k]; })), d.G.my) : '';
        var X9 = [].concat.apply([], Object.keys(d.G.T).map(function (k) { return d.G.T[k]; })), full9 = null;
        var s = (o.asm ? function (z) { z.ask = o.d; z.hit = nx ? nx.hit : 1; return asmSay(z); } : function (z, n) { var a = befSay(z, n), b = befShort(z, a); if (!b.fold) return a; z.pre = b.W; full9 = befSay(z, n); return b; })({ dshort: dr9 ? docLine9(dr9, X9, d.G.my, 1) : '', mk: (function (K) { return function (m) { var h = K.filter(function (k) { return k.m === m; })[0]; if (!h) { h = { m: m, c: null }; try { h.c = mateCard(d.G, m, 0); } catch (e) { h.c = null; } K.push(h); } return h.c; }; })([]), ship: shipBad9(d.ship, no), docs: dl9, miss9: o.day && nx && !nx.hit ? o.day : 0, rdy: o.rdy, asm: asm, rel: rel, later: lt9, pm: pm9, pmOff: pm9 ? awayText({ to: mailOf(d.G, pm9), who: pm9 }, d.G, now) : '', unk: rest.filter(function (c) { return !of(c); }), name: no.join(', '), plan: PL, eco: eco, mate: d.mate.filter(function (m) { return m.no.some(function (n) { return no.indexOf(n) >= 0; }); }), rest: rest, open: A.filter(function (x) { return x.status === 'INPROGRESS' && ids.indexOf(+x.id) < 0 && fit(x.title) >= 0 && !rest.some(function (c) { return c.kind === 'apv' && String(c.sj + ' ' + c.why).indexOf(x.title) >= 0; }); }), done: A.filter(function (x) { return x.status === 'COMPLETE' && fit(x.title) >= 0; }), ask: f ? befMates(d.G, f, now, rest.concat(eco, (rel || []).concat(asm ? asm.a.concat(asm.b) : []).map(function (x) { return x.c; }).filter(Boolean)).map(function (c) { return key(c.sj); }), fit) : [], err: err }, now);
        off(); push('user', q0); say(s.t); LIST9 = { at: Date.now(), msg: SAID, G: d.G, W: s.W, C: d.C, wo: null, bef: 1, full9: full9 }; return true;
    }
    /* 📊 "○○ 자료 답 안 한 사람한테 메일 써줘"(2026-12-30) — 팀 전체에 부탁했어도, 지난 자료의 제품 가운데 맡은 것이 있는데 답이 없는 분께만.
       맡은 제품은 js/149 의 표("여쭤볼 것")를 그대로 쓴다. 표를 못 읽으면 좁히지 않고 그렇다고 적는다 */
    function deckMailQ(q) {
        q = String(q || ''); if (q.length > 60 || !/자료/.test(q) || !/(안|못)\s*(한|준|낸|보낸|온|답한|회신한)|(답|회신)\s*(이\s*)?없는/.test(q) || !/메일|재촉|독촉|다시\s*(부탁|물어|여쭤)/.test(q) || !/사람|분/.test(q)) return null;
        var W = (q.split(/자료/)[0].match(/[A-Za-z0-9]{2,}|[가-힣]{2,}/g) || []); return W.length ? W : null;
    }
    function deckWho(t) { var o = { by: {}, no: '' }, b = String(t || '').split('**여쭤볼 것**')[1]; if (!b) return /지난 자료\(/.test(String(t || '')) ? o : null; b.split('\n').forEach(function (l) { var m = /^- ([가-힣]{2,4}) 님: (.+) 날짜 확인$/.exec(l), n = /^- 담당을 앱에서 찾지 못한 제품: (.+)$/.exec(l); if (m) o.by[m[1]] = m[2]; else if (n) o.no = n[1]; }); return o; }
    function deckCut(c, o) {
        var N = String(c.who).split(/\s*,\s*/), T = emails(c.to), I = N.map(function (n, i) { return i; }).filter(function (i) { return o.by[N[i]] && T[i]; }); if (N.length !== T.length || !I.length) return null; var P9 = I.map(function (i) { return o.by[N[i]]; }), one = I.length === 1, L = I.map(function (i) { return N[i]; });
        return Object.assign({}, c, { key: c.key + '|' + L.join(), who: L.join(', '), to: I.map(function (i) { return T[i]; }).join(', '), deleg: Object.assign({}, c.deleg, { miss: L }), body: c.body.replace('담당하신 내용의 수정 사항을 알려', (one ? P9[0] : '담당하신 제품(' + I.map(function (i) { return N[i] + ' 님 ' + o.by[N[i]]; }).join(' / ') + ')') + ' 일정에서 바뀐 것이 있는지 알려'),
            why: '지난 자료에 맡은 제품이 있는데 답이 없는 분만 — ' + I.map(function (i) { return N[i] + '(' + o.by[N[i]] + ')'; }).join(', ') });
    }
    // 하루 마감·오늘 할 일에 나오는 '팀에 다시 부탁' 초안도 같은 분께만 — 목록에서는 한 분인데 여기서는 모두에게 가는 글이었다(2026-12-30)
    var DECK9 = {};
    var DECKP = {};
    function deckWarm(q) { var h = DECKP[q]; if (!h || Date.now() - h.at > 6e5) { h = DECKP[q] = { at: Date.now(), p: Promise.resolve().then(function () { return window._qaPrepAns9(q); }).catch(function () { delete DECKP[q]; return ''; }) }; } return h.p; }
    async function deckNarrow(c) {
        var m = /"(.+? 자료 준비해줘)"/.exec(deckTip(c.sj)), k9 = c.key, n = c.deleg.miss.length; if (!m || !window._qaPrepAns9) return c;
        try { var h = DECK9[k9]; if (!h || Date.now() - h.at > 6e5) { var pr = deckWarm(m[1]), t = await Promise.race([pr, new Promise(function (z) { setTimeout(z, 12000, ''); })]), w = deckWho(t); if (!w) { if (!t) pr.then(function (t2) { var w2 = deckWho(t2), z2 = w2 && !c.state && !c.open && deckCut(c, w2); if (w2) DECK9[k9] = { at: Date.now(), o: w2 }; if (z2) { Object.assign(c, z2); c.pre = '답이 없는 ' + n + '명 가운데 지난 자료에 맡은 제품이 있는 분께만 씁니다'; if (RUN && RUN.L.indexOf(c) >= 0) paint(); } }).catch(function () { }); return c; } h = DECK9[k9] = { at: Date.now(), o: w }; }
            var z = deckCut(c, h.o); if (z) { Object.assign(c, z); c.pre = '답이 없는 ' + n + '명 가운데 지난 자료에 맡은 제품이 있는 분께만 씁니다'; } else c.no = '지난 자료에 맡은 제품이 있는 분은 모두 답함'; } catch (e) { /* 못 좁히면 그대로 */ }
        return c;
    }
    /** 순수 함수 — 답은 왔지만 지난 자료의 날짜가 이미 지난 제품: 재촉이 아니라 확인하는 글. A = 온 답 [{ n, t, b }] */
    function deckLate(c, o, R, A, my, honF, mail) {
        return Object.keys(o.by).filter(function (n) { return A.some(function (a) { return a.n === n; }) && mail(n); }).map(function (n) {
            var a = A.filter(function (z) { return z.n === n; })[0], L = [].concat.apply([], R.items.map(function (i) { return i.rows; })).filter(function (r) { return r.pm === n && /때가 지/.test(r.c); }); if (!L.length) return null; var an = R.ans.filter(function (z) { return z.n === n; })[0], say9 = an ? an.x : '';
            return Object.assign({}, c, { key: c.key + '|late|' + n, who: n, to: mail(n), deleg: Object.assign({}, c.deleg, { miss: [n], late: 1 }), why: '답은 받았지만 지난 자료의 날짜가 이미 지난 제품이 있습니다 — ' + L.map(function (r) { return r.n; }).join(', '), body: '안녕하십니까 ' + my + ' 입니다.\n' + honF(n) + ' !\n' + (say9 ? md(a.t) + ' 에 "' + say9 + '" 라고 답 주셔서 감사합니다.\n' : '') + '아래 제품은 지난 자료에 적은 날짜가 이미 지나서 한 번 더 여쭙습니다.\n\n' + L.map(function (r) { var e = r.ms[r.ms.length - 1]; return '- ' + r.n + ' : 지난번 ' + e.n + ' ' + e.d; }).join('\n') + '\n\n실제로 시작한 날짜, 아직이면 새 예정 날짜를 알려 주시기 바랍니다.' + (c.due ? ' ' + md(c.due) + ' 까지 취합해 회신해야 합니다.' : '') + '\n수고하십시요.' });
        }).filter(Boolean);
    }
    async function deckWrite(q0) {
        var W = deckMailQ(q0); if (!W) return false; var b = push('ai', '📊 답이 없는 분을 찾는 중…', { pending: true }), c = null, d = null, o = null, F = [], tx9 = '', LT = [];
        try { await todo({ max: 80, ms: 60000 }); d = await TODO9.p; F = d.C.filter(function (x) { return x.kind === 'due' && x.deleg && W.every(function (w) { return x.sj.toLowerCase().indexOf(w.toLowerCase()) >= 0; }); }); c = F.length === 1 ? F[0] : null; if (c && c.deleg.miss.length && window._qaPrepAns9) { tx9 = await window._qaPrepAns9(W.join(' ') + ' 자료 준비해줘'); o = deckWho(tx9); } if (c && o) LT = deckLate(c, o, deqRead(tx9), c.deleg.ans || [], d.G.my || '', hon, function (n) { return mailOf(d.G, n); }); } catch (e) { o = null; }
        var i = window._ganttQaHistory.indexOf(b); if (i >= 0) window._ganttQaHistory.splice(i, 1); if (!c) return false;
        if (!c.deleg.miss.length && !LT.length) { push('user', q0); say('✅ 부탁한 분이 모두 답했습니다 — "' + cut(c.sj, 80) + '"'); return true; }
        var k = o && deckCut(c, o), rest = k ? c.deleg.miss.length - k.deleg.miss.length : 0;
        if (o && !k && !LT.length) { push('user', q0); say('✅ 다시 여쭐 분이 없습니다. 지난 자료에 맡은 제품이 있는 분은 모두 답했습니다.' + (o.no ? '\n- 담당을 앱에서 찾지 못한 제품: ' + o.no : '')); return true; }
        await pokeCards(q0, d.G, (k ? [k] : LT.length && o ? [] : [c]).concat(LT), LT.length ? '다시 여쭐 메일' : '답이 없는 분께 다시 여쭐 메일'); var lt9 = LT.length ? '\n' + LT.map(function (x) { return x.who + ' 님은 답을 주셨지만 날짜가 지난 제품이 있어, 그 제품만 확인하는 글을 따로 만들었습니다.'; }).join('\n') : ''; if (!k && o) { say('ℹ️ 답이 없는 분 가운데 다시 여쭐 분은 없습니다.' + lt9); return true; }
        say(k ? 'ℹ️ 답이 없는 ' + c.deleg.miss.length + '명 가운데 **' + k.who + ' 님께만** 씁니다.' + (rest ? ' 나머지 ' + rest + '명은 지난 자료에서 맡은 제품을 찾지 못해 뺐습니다.' : '') + lt9 + (o.no ? '\n- 담당을 앱에서 찾지 못한 제품: ' + o.no + ' — 누가 맡는지 확인해 주세요.' : '') : '⚠️ 지난 자료를 읽지 못해 누가 맡은 제품인지 좁히지 못했습니다. 답이 없는 분 모두에게 가는 글입니다.'); return true;
    }
    // 할 일의 '팀 자료 취합' 줄 끝에 — 그 말로 물으면 정말 답이 나올 때만
    function deckTip(sj) { var m = /([A-Za-z]{3,}|[가-힣]{2,})\s*(?:발표\s*)?(?:자료|준비|작성)/.exec(String(sj || '').replace(/^\s*(\[[^\]]*\]\s*)+/, '')), q = m ? m[1] + ' 자료 준비해줘' : ''; try { return q && window._deckPrep && window._deckPrep(q) ? ' · "' + q + '" 라고 하시면 채울 것을 정리합니다' : ''; } catch (e) { return ''; } }
    async function pokeCards(q0, G, A, ti) {
        G.poke = { L: A.map(function (c) { return Object.assign({}, c, { pick: 1 }); }), nm: '', ti: ti }; await run(q0, 'poke', G); if (RUN && RUN.G === G && RUN.L.length === 1) { RUN.L[0].open = true; paint(); } return true;   // 한 건이면 글을 바로 펼친다
    }
    async function listQ(q0, q) {
        if (await listWrite(q0)) return true; if (await upWrite(q0)) return true; if (await planWrite(q0)) return true; if (await shipWrite(q0)) return true; if (await toldWrite(q0)) return true; if (await deckWrite(q0)) return true; if (befOpen(q0)) return true; if (await befAns(q0)) return true; if (await helpAns(q0)) return true;
        if (meetQ(q0)) {
            push('user', q0); var bm = push('ai', '📣 생산과 출하 일정을 모으는 중…', { pending: true }), rm, em = dutyEv({ k: 'week', a: t00(), z: t00() + 14 * DAY }), sm = '';
            try { rm = await todo({ max: 80, ms: 60000 }); if (rm.ok) { var e9 = ((await em).L || []).filter(function (e) { return /s\s*&\s*op/i.test(q0) ? /s\s*&\s*op/i.test(e) : false; })[0]; sm = meetSay(rm.items.concat(await missShips()), e9 ? e9.replace(/^(\S+(?: \d\d:\d\d)?) (.*)$/, '$2($1)') : ''); } } catch (e) { rm = { ok: false, why: String(e && e.message || e).slice(0, 80) }; }
            var im = window._ganttQaHistory.indexOf(bm); if (im >= 0) window._ganttQaHistory.splice(im, 1); say(rm.ok ? sm + (rm.why ? '\n⚠️ ' + rm.why : '') : '⚠️ 생산과 출하 일정을 모으지 못했습니다 — ' + rm.why); LIST9 = null; if (rm.ok) SOP9 = { at: Date.now(), msg: SAID, I: rm.items || [] }; return true;
        }
        if (absMailQ(q0)) {
            push('user', q0); var ba = push('ai', '🏖 넘길 일을 모으는 중…', { pending: true }), ra, sa = ''; try { ra = await todo({ max: 80, ms: 60000 }); if (ra.ok) sa = absMail(await TODO9.p, absWhen(q0, Date.now()), Date.now()); } catch (e) { ra = { ok: false, why: String(e && e.message || e).slice(0, 80) }; }
            var ia = window._ganttQaHistory.indexOf(ba); if (ia >= 0) window._ganttQaHistory.splice(ia, 1); say(ra.ok ? sa + (ra.why ? '\n⚠️ ' + ra.why : '') : '⚠️ 넘길 일을 모으지 못했습니다 — ' + ra.why); LIST9 = null; return true;
        }
        if (oweQ(q0)) {
            push('user', q0); var bo = push('ai', '✉️ 답 안 하신 메일을 찾는 중…', { pending: true }), ro, so = null; try { ro = await todo({ max: 80, ms: 60000 }); if (ro.ok) so = oweSay(ro.items, Date.now()); } catch (e) { ro = { ok: false, why: String(e && e.message || e).slice(0, 80) }; }
            var io = window._ganttQaHistory.indexOf(bo); if (io >= 0) window._ganttQaHistory.splice(io, 1); say(ro.ok ? so.t + (ro.why ? '\n⚠️ ' + ro.why : '') : '⚠️ 메일을 모으지 못했습니다 — ' + ro.why); try { var do9 = await TODO9.p; LIST9 = ro.ok ? { at: Date.now(), msg: SAID, G: do9.G, W: so.W, C: do9.C, wo: null } : null; } catch (e) { LIST9 = null; } return true;
        }
        var du = dutyQ(q0, Date.now()); if (du) {
            // 오늘 쉬는 것까지 — 퇴근 전 답은 다음 근무일도 쉬는 날이면 그 뒤로 본다
            var of0 = function () { if (!BXC) return []; var O = offNext(BXC.L, me(), Date.now() - (du.bye ? DAY : 0)); if (du.bye && du.home) for (var i9 = 0; i9 < 9 && O.some(function (x) { return x.d === du.z; }); i9++) du.z = nextWork(du.z); return O; };
            push('user', q0); var bd = push('ai', '📌 할 일을 모으는 중…', { pending: true }), rd, ev = dutyEv(du), dl9 = dlRead(), tp = null, sd = ''; try { rd = await todo({ max: 80, ms: 60000 }); if (rd.ok) { if (du.bye && du.z - du.s >= 3 * DAY) { var T9 = (await TODO9.p).G.T; du.nt = breakNote([].concat.apply([], Object.keys(T9).map(function (k) { return T9[k]; })), Date.now()); } if (du.k === 'trip') { tp = tripOf((await TODO9.p).G, Date.now()); if (tp) du.z = tp.a; } sd = du.on ? (du.tm ? dutyTm : dutyAt)(rd.items.concat(await missShips()), du, Date.now(), await ev, await dlSoon(du, dl9), BXC ? offNext(BXC.L, me(), Date.now()) : []) : dutySay(rd.items.concat(await missShips()), du, Date.now(), await ev, tp, await dlSoon(du, dl9), of0()); } } catch (e) { rd = { ok: false, why: String(e && e.message || e).slice(0, 80) }; }
            var id = window._ganttQaHistory.indexOf(bd); if (id >= 0) window._ganttQaHistory.splice(id, 1); say(rd.ok ? (sd.s || sd.t) + (rd.why ? '\n⚠️ ' + rd.why : '') : '⚠️ 할 일을 모으지 못했습니다 — ' + rd.why); dlLate(SAID, du, dl9);
            try { if (rd.ok) { var dd = await TODO9.p; LIST9 = { sy: rd.items.filter(function (x) { return x.kind === 'ship' ? x.warn : !/^(plan|turn|dec|mate)$/.test(x.kind) && tickKey9(x); }).concat((await missShips()).filter(function (x) { return x.miss; })), at: Date.now(), msg: SAID, G: dd.G, W: sd.s ? sd.sW : sd.W, C: dd.C, wo: null, more: sd.s ? null : sd.more, full9: sd.s ? { t: sd.t + (rd.why ? '\n⚠️ ' + rd.why : ''), W: sd.W, more: sd.more, blk: du.rs } : null }; LASTDU9 = LIST9; LASTDU9.m0 = SAID; } } catch (e) { LIST9 = null; } return true;
        }
        var mo = monthQ(q, Date.now()), wo = mo ? null : waitQ(q) || recentQ(q), yn = 0, r = null; if (!mo && !wo) return false; push('user', q0); var b = push('ai', '📅 내 할 일에서 찾는 중…', { pending: true }), t = '';
        try { r = await todo({ max: 80, ms: 60000 }); if (r.ok && wo) { if (/최근/.test(q)) wo.rec = 1; r.items = r.items.concat(youngOf(await TODO9.p).map(function (x) { x.yg = 1; return x; })); } if (r.ok && wo && (wo.prod.length || wo.who)) { var fl9 = []; try { if (wo.prod.length) fl9 = ((await window._qaSourcesFor(q)).srcs || []).filter(function (s) { return wo.prod.some(function (p) { return String(s.file || s.label).toUpperCase().indexOf(p) >= 0; }); }).map(function (s) { return s.file; }); } catch (e) { /* 제목으로만 거른다 */ } r.items = waitCut(r.items, wo, fl9); } if (r.ok && wo && !wo.rec) { yn = r.items.filter(function (x) { return x.yg; }).length; r.items = r.items.filter(function (x) { return !x.yg; }); } t = !r.ok ? '⚠️ 할 일을 모으지 못했습니다 — ' + r.why : (mo ? nwOnce(monthSay(r.items, mo)) : waitSay(r.items, wo, yn)) + (r.why ? '\n⚠️ ' + r.why : ''); } catch (e) { t = '⚠️ 메일을 읽지 못했습니다 — ' + String(e && e.message || e).slice(0, 120); }
        var i = window._ganttQaHistory.indexOf(b); if (i >= 0) window._ganttQaHistory.splice(i, 1); say(t);
        try { if (r && r.ok) { var d9 = await TODO9.p, W9 = mo ? [] : waitList(r.items).map(function (x) { return CARD9.get(x) || {}; }); LIST9 = { at: Date.now(), msg: SAID, G: d9.G, W: W9, C: d9.C.concat(wo && wo.rec ? d9.young || [] : []), wo: wo }; } } catch (e) { LIST9 = null; }
        return true;
    }
    // "출장 가는 동료가 부탁하고 간 거 있어?" — '내가' 를 안 붙여도 같은 물음이다(2026-12-30)
    function covLeft(q) { q = String(q || ''); return q.length <= 50 && /(출장|휴가|연차|부재|자리\S{0,2}\s*비)\S*\s*(\S{1,4}\s*)?(동료|사람|분|팀원)\S{0,3}\s/.test(q) && /(부탁|맡기|맡긴|맡겨|넘기|넘긴|넘겨|남기|남긴|두고)/.test(q) && /(거|것|건|일|뭐)/.test(q) && !/메일|써\s*줘|한테\s*(내가|넘|맡|부탁)|에게\s*(내가|넘|맡|부탁)|께\s*(내가|넘|맡|부탁)|내가\s*(부탁|맡긴|맡길|넘)/.test(q); }
    function covQ(q) { if (covLeft(q)) return true; if (awayName(q)) { try { return !(window._qaAwayName9 && window._qaAwayName9(q)); } catch (e) { return true; } } if (!P.cover.test(q)) return false; try { return !(window._qaAwayName9 && window._qaAwayName9(q)); } catch (e) { return true; } }
    function coverOn(q) { return !!(COVER && COVER.msg && Date.now() - COVER.at < 18e5 && P.coverMail.test(q) && (window._ganttQaHistory || []).slice(-1)[0] === COVER.msg); }
    async function coverWrite(q) {
        var L = coverCards(COVER.G, COVER.C); if (!L.length) { push('user', q); say('물어볼 것이 있는 분이 없습니다. 나에게 부탁한 글도, 내가 답을 기다리는 글도 없습니다.'); return true; }
        L.forEach(function (c) { c.st = stageOf(COVER.G, c.f); }); COVER.G.poke = { L: L, nm: '', ti: '자리 비우는 분께 여쭐 메일' }; await run(q, 'poke', COVER.G); return true;
    }
    function awayText(c, G, now) {
        if (!G || !c || !c.to) return ''; if (!G.away) G.away = awayOf([].concat.apply([], Object.keys(G.T || {}).map(function (k) { return G.T[k]; })));
        var end = Math.max(c.due || 0, now + P.awayAhead * DAY), d0 = new Date(now); d0.setHours(0, 0, 0, 0);
        return emails(c.to).map(function (e) { var L = (G.away[e] || []).filter(function (o) { return o.b >= +d0 && o.a <= end; }); return L.length ? (bookName(e) || e.split('@')[0]) + ' ' + L.map(function (o) { return md(o.a) + '~' + md(o.b) + ' ' + o.w; }).join(', ') : ''; }).filter(Boolean).join(' · ');
    }
    // 📄 나에게(또는 받는 사람 모두에게) 기안을 올려 달라고 한 메일 — 원문 문장 그대로. 다른 사람 이름을 부르고 한 부탁은 뺀다
    function formAsks(M, docs, my, now, id) {
        var U = {};
        return (M || []).filter(function (x) { return !x.mine && x.t >= now - P.formDays * DAY && !(id && emails(x.to).length === 1 && !/^(hs|all|rnd|team)/i.test(emails(x.to)[0]) && (x.to + ' ' + (x.cc || '')).toLowerCase().indexOf(id) < 0); }).sort(function (a, b) { return b.t - a.t; }).map(function (x) {
            var S = String(x.b || '').split(/[\n.!?。]+/).map(function (s) { return s.replace(/\s+/g, ' ').trim(); }).filter(Boolean), i = S.findIndex(function (s, n) {
                if (!P.formAsk.test(s)) return false; if (!my) return true;
                for (var j = n; j >= 0 && j >= n - 3; j--) { if (S[j].indexOf(my) >= 0) return true; if (/[가-힣]{2,4}\s*(?:책임|매니저|팀장|차장|부장|과장|대리|선임|수석)?(?:\s*(?:책임|매니저))?\s*님/.test(S[j]) && !/입니다/.test(S[j]) && !/(여러분|팀원|담당자|고객)\s*님/.test(S[j])) return false; if (/\d\s*팀|팀별|수신자/.test(S[j])) return true; }   // 가장 가까이서 부른 사람에게 한 부탁이다
                return true;
            }), k = key(String(x.sj || '').replace(/\(\s*기한[^)]*(\([^)]*\)[^)]*)*\)?/, '').replace(/\d{1,4}\s*년|\d{1,2}\s*월/g, '')); if (i < 0 || U[k]) return null; U[k] = 1;   // 달마다 오는 같은 안내는 새것만
            var D = (docs || []).filter(function (d) { return +new Date(d.draftedAt) >= x.t; }).map(function (d) { return Object.assign({}, d, { status: '완료' }); });
            var F9 = emails(x.se), rp = (M || []).filter(function (y) { return y.mine && y.t > x.t && key(y.sj) === key(x.sj) && emails(y.to).some(function (e) { return F9.indexOf(e) >= 0; }); }).sort(function (a, b) { return b.t - a.t; })[0];
            return { x: x, s: S[i], rep: rp ? rp.t : 0, me: !!my && S.slice(Math.max(0, i - 3), i + 1).some(function (z) { return z.indexOf(my) >= 0 && !/입니다/.test(z); }), due: formDue(x, S[i]), after: docs ? pastDoc(x.sj, S[i], D, my) : null };
        }).filter(Boolean);
    }
    function formDue(x, s) { var d = new Date(x.t); d.setHours(0, 0, 0, 0); return dueAsk(x.sj, x.b, x.t) || (/(명일|내일)\s*까지/.test(s) ? +d + DAY : /(금일|오늘)\s*(까지|중)/.test(s) ? +d : 0); }
    /** 나를 부른 것 → 안내(기한 남음·없음) → 기한 지난 안내. 결재할 것은 올릴 것과 갈라 맨 뒤에 */
    /** 반납·만료 알림 가운데 지난 연장 기안이 있고 아직 다시 올리지 않은 것 — 가장 급한 기안이 메일 부탁이 아니라 목록에 없었다(2026-12-30 실측) */
    function formRen(S, t) { return (S || []).filter(function (o) { var p0 = (o.past || [])[0]; return p0 && (!o.due || o.due >= t - 14 * DAY) && +new Date(p0.at) <= o.t - 60 * DAY; }).sort(function (a, b) { return (a.due || 9e15) - (b.due || 9e15); }).slice(0, 5); }
    /** 적어 낸 차례대로의 줄 — "1번 기안 써줘" 가 이 번호를 쓴다 */
    function formRows(L, S, t) { var A = L.filter(function (o) { return o.me; }), P9 = L.filter(function (o) { return !o.me && (o.rep || o.done9 || o.due && o.due < t); }), B = L.filter(function (o) { return !o.me && P9.indexOf(o) < 0; }); return (S || []).map(function (o) { return { ren: o }; }).concat(A.slice(0, 5), B.slice(0, 5), P9.slice(0, 4)); }
    function formSay(L, D, turn, t, S) {
        var A = L.filter(function (o) { return o.me; }), P9 = L.filter(function (o) { return !o.me && (o.rep || o.done9 || o.due && o.due < t); }), B = L.filter(function (o) { return !o.me && P9.indexOf(o) < 0; }), n = 0;
        var li = function (o) { n++; return n + '. **' + cut(o.x.sj, 90) + '** — ' + cut(o.x.w, 24) + ' ' + md(o.x.t) + (o.due ? ' · 기한 ' + md(o.due) + (o.due < t && !o.rep ? ' 지남' : '') : '') + (o.rep ? ' · 내가 ' + md(o.rep) + ' 에 회신함' : '') + '\n   - "' + cut(o.s, 180) + '"' + (o.mine9 ? '\n   - ' + o.mine9 : o.after ? '\n   - 그 뒤 ' + md(o.after.at) + ' 에 올린 "' + cut(o.after.title, 70) + '" 이 있습니다. 이것으로 끝났는지 봐 주세요.' : o.me && D ? '\n   - 그 뒤 내 기안함에서 이것으로 보이는 문서를 찾지 못했습니다' + (prepItem(o.s) ? '\n   - 💡 "' + prepName(o.s) + ' 기안 뭐 적어야 해" 라고 하시면 지난 문서를 틀로 적을 것을 정리합니다' : '') : ''); };
        var sec = function (h, X, m) { return X.length ? '\n\n**' + h + '**\n' + X.slice(0, m).map(li).join('\n') + (X.length > m ? '\n- 그 밖에 ' + (X.length - m) + '건' : '') : ''; };
        var R9 = (S || []).map(function (o) { n++; var p0 = o.past[0], k9 = nthDoc(p0.title); return n + '. **' + cut(String(o.sj).replace(/\s*까지\s*\d+\s*일\s*남\S*/, ''), 90) + '**' + (o.due ? ' · 기한 ' + md(o.due) + (o.due < t ? ' 지남' : '') : '') + '\n   - 계속 쓰시면 ' + (k9 ? k9 + 1 + '차 ' : '') + '연장 기안입니다. 지난번 ' + p0.at + ' "' + cut(p0.title, 80) + '"\n   - 💡 "' + n + '번 기안 준비해줘" 라고 하시면 지난 문서를 틀로 적을 것을 정리합니다. 반납하시면 기안은 필요 없습니다'; }), RS = R9.length ? '\n\n**기한이 있는 것 — 연장할지 반납할지**\n' + R9.join('\n') : '';
        var F9 = (S || []).filter(function (o) { return o.due; })[0]; return (F9 ? '⏰ **가장 급한 것은 ' + md(F9.due) + ' 이 기한인 연장(또는 반납)입니다**' + (F9.due < t ? ' — 이미 지났습니다' : '') + '\n\n' : '') + (L.length ? '📄 **' + (A.length ? '나에게 직접 올리라고 한 기안은 ' + A.length + '건입니다' : '나를 짚어 기안을 올리라고 한 메일은 없습니다') + '** (최근 ' + P.formDays + '일)' : '📄 최근 ' + P.formDays + '일에 받은 메일에서 기안을 올려 달라는 부탁을 찾지 못했습니다.')
            + RS + sec('직접 부탁받은 것', A, 5) + sec('여러 분께 돌린 안내 — 내가 해당하면 올릴 것', B, 5) + sec('이미 하셨거나 기한이 지난 안내', P9, 4)
            + ((turn || []).length ? '\n\n**내가 결재할 것**(남이 올린 것)\n' + turn.slice(0, 5).map(function (x) { return '- ' + cut(x.sj, 80) + (x.w ? ' (' + x.w + ' 님)' : ''); }).join('\n') : '')
            + '\n\n' + (D ? '' : '⚠️ 결재 문서함을 읽지 못해 이미 올렸는지는 모릅니다. ') + '메일 없이 정한 기안은 여기에 없습니다.';
    }
    /** 부탁한 문장에서 무엇을 기안하라는지 — "별도 전용 PC 기안하시고" → "PC" */
    function prepItem(s) { var m = /([가-힣A-Za-z0-9][가-힣A-Za-z0-9 ]{0,28}?)\s*(?:을|를)?\s*(?:구매\s*)?(?:기안|품의)\s*(?:서\s*)?(?:상신\s*)?하/.exec(String(s || '')); if (!m) return ''; var W = m[1].trim().split(/\s+/).filter(function (w) { return !/^(별도|전용|신규|추가|따로|새|필요한?|바로|구매|제작|책임|매니저|님)$/.test(w); }); return W.length ? W.slice(-2).join(' ') : ''; }
    /** 사람에게 보일 이름은 "전용 PC" 처럼 꾸밈말까지 */
    function prepName(s) { var it = prepItem(s); return it && new RegExp('전용\\s+' + it.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).test(String(s)) ? '전용 ' + it : it; }
    function prepQ(q) { q = String(q || ''); if (q.length < 40 && /(자산|렌트|대여)\S*\s*(반납\S*\s*)?(기한\S*\s*)?연장\S*\s*(올려|신청\S*|해)\s*(줘|주세요)/.test(q) && !/메일|님|SAP|\d{6}/i.test(q)) return true;   /* "자산 연장해줘" — 기안이라는 말이 없어도 같은 일이다 */ return q.length < 70 && /기안|품의|검토\s*요청서/.test(q) && (/초안|(써|작성해|만들어|올려|신청해)\s*(줘|주세요)/.test(q) && /연장|갱신|재계약|대여|렌트|반납|전용/.test(q) || /준비|(뭐|뭘|무엇|무얼|어떻게)\S{0,2}\s*(적|쓰|써|채우|채워|넣)|적을\s*(거|것)|채울\s*(거|것|칸)/.test(q)) && !/메일|회신|답장|임시\s*저장|상신해|승인원|출장|휴가|연차|의뢰서|코드|판가|금형|결과서|보고서|발의서|회의록|시제품|EC[OR]/i.test(q); }
    /** 지난 문서의 칸 — [{ l: 이름, v: 지난 값, o: [고를 것] }] */
    function formCells(html) {
        var e = new DOMParser().parseFromString(String(html || ''), 'text/html'), O = [], head = null, title = ''; e.querySelectorAll('script,style').forEach(function (x) { x.remove(); });
        var tx = function (n) { return String(n ? n.textContent : '').replace(/\s+/g, ' ').trim(); };
        Array.prototype.forEach.call(e.querySelectorAll('tr'), function (r) {
            if (r.querySelector('tr')) return; var C = Array.prototype.slice.call(r.cells), has = r.querySelector('[data-name^="editorForm"]'); if (!has) { var h = tx(r); if (/^\d+\s*[.)]/.test(h)) title = h.replace(/^\d+\s*[.)]\s*/, '').replace(/\s*\(.*$/, ''); if (C.length > 2) head = C.map(tx); return; }
            C.forEach(function (c, i) {
                var D = Array.prototype.slice.call(c.querySelectorAll('[data-name^="editorForm"]')); if (!D.length) return; var pv = i ? C[i - 1] : null, l = pv && !pv.querySelector('[data-name^="editorForm"]') && /[가-힣A-Za-z]/.test(tx(pv)) ? tx(pv) : head && head.length === C.length && head[i] ? head[i] : title; if (!l) return;
                var R = D.filter(function (d) { return /radio|check/.test(d.getAttribute('data-type') || ''); }), v = R.length ? R.filter(function (d) { return d.getAttribute('data-select-option') === 'true'; }).map(tx).join(', ') : tx(c); O.push({ l: l.replace(/\s+(?=[가-힣])/g, function (s, k, w) { return /^(?:[가-힣]\s)+[가-힣]$/.test(w) ? '' : s; }), v: v.replace(/^이내$/, ''), o: R.length > 1 ? R.map(tx) : null });
            });
        }); return O;
    }
    /** 기안에 적을 것 — 앱이 아는 것만 채우고 나머지는 빈칸. 저장·상신은 하지 않는다 */
    /** 지난번 품목과 같은 종류를 이번 글에도 적었으면 그 말로 — "Desktop PC" 라고 적어 두고도 빈칸이었다 */
    function kindSay(v, L) { var K = [['데스크탑', /desk\s*top(?:\s*PC)?|데스크\s*[탑톱](?:\s*PC)?/i], ['노트북', /note\s*book|lap\s*top|노트북/i]], a = K.filter(function (k) { return k[1].test(v); }), H = null; if (a.length !== 1) return ''; if (K.some(function (k) { return k !== a[0] && L.some(function (x) { return k[1].test(x.b); }); })) return ''; L.forEach(function (x) { var m = a[0][1].exec(String(x.b)); if (m && !H) H = { t: x.t, w: m[0] }; }); return H ? a[0][0] + ' (' + md(H.t) + ' 내 글의 "' + H.w + '")' : ''; }
    function prepSay(o, it, past, cells, own, my, all9) {
        all9 = all9 || [];
        var sj = String(o.x.sj).replace(/^\s*((re|fw|fwd|회신|전달)\s*:\s*)+/i, '').trim(), use = sj.replace(/\s*(제작|구매|추진|검토|요청|진행|견적|회신|의\s*건|건)(?=\s|$)/g, '').trim(), N = 0;
        var row = cells.filter(function (c) { return !/^(문서\s*번호|작\s*성|제\s*목|수신|참조|시행|보존)/.test(c.l) && (c.v || c.o); }).slice(0, 14).map(function (c) {
            var now = ''; if (/신청\s*부서|신청자|사용자/.test(c.l) && past.mine) now = c.v; else if (/^품\s*(목|명)$/.test(c.l)) now = kindSay(c.v, all9); else if (/용\s*도/.test(c.l) && c.v.length < 60) now = use + '용'; else if (/사유|목적/.test(c.l)) now = '아래 글에서'; if (!now) N++;
            return '| ' + cut(c.l, 24) + ' | ' + cut(c.v || '-', 60).replace(/\|/g, '/') + ' | ' + (now ? now.replace(/\|/g, '/') : c.o ? '（' + c.o.join(' / ') + ' 중 고르기）' : '（빈칸）') + ' |'; });
        return '📄 **' + it + ' 기안에 적을 것** — 저장하거나 올린 것은 없습니다\n\n- 시킨 말: ' + cut(o.x.w, 24) + ' ' + md(o.x.t) + ' "' + cut(o.s, 150) + '"'
            + (past.id ? '\n- ' + (past.mine ? '지난번에 쓰신 문서: ' : '비슷한 지난 문서: ') + past.date + (past.w ? ' ' + past.w : '') + ' "' + cut(past.title, 80) + '" (' + past.form + '). 이번에도 이 양식인지는 메일에 없으니 확인해 주세요' : '\n- 같은 물건을 올린 지난 문서를 찾지 못했습니다. 어느 양식인지부터 정해 주세요.')
            + (row.length ? '\n\n| 칸 | 지난번에 적은 것 | 이번에 적을 것 |\n|---|---|---|\n' + row.join('\n') : past.id ? '\n- 그 문서의 칸은 읽지 못했습니다. 문서를 열어 보세요.' : '')
            + (own.length ? '\n\n**사유·사양에 쓸 수 있는 내 글**\n' + own.map(function (z) { return '- ' + md(z.t) + ' "' + cut(z.s, 200) + '"'; }).join('\n') : '')
            + '\n\n' + (N ? '빈칸 ' + N + '곳은 메일에 적혀 있지 않아 정해 주셔야 합니다. ' : '') + '사양·금액·업체도 메일에서 찾은 것이 없으면 적지 않았습니다.';
    }
    /** 같은 제목으로 내가 쓴 글에서 — 그 물건을 적은 문장 둘, 까닭을 적은 문장 둘 */
    function prepOwn(L, it) {
        var A = [], B = []; L.slice().sort(function (x, y) { return x.t - y.t; }).forEach(function (x, n) { String(x.b).split(/(?<=[다요음임…]\.)\s*|(?<=[다요음]\.)(?=\S)|\n+|\s(?=\d\.\s)/).forEach(function (s) {
            s = String(s || '').replace(/\s+/g, ' ').trim().replace(/^안녕하(십니까|세요)[^!]{0,24}?입니다\.?\s*/, '').replace(/^[^!]{0,20}님\s*!\s*/, ''); if (s.length < 16) return; var o = { t: x.t, s: s };
            if (s.toLowerCase().indexOf(it.toLowerCase()) >= 0) A.push(o); else if (!n && /위해|때문|필요/.test(s)) B.push(o); }); });
        return B.slice(0, 2).concat(A.slice(0, 2));
    }
    /* 🔁 반납 알림의 자산번호가 내 지난 기안에 있으면 그 문서가 틀이다(2026-12-30) — 반납만이 아니라 다시 연장하는 일일 수 있다. 본문까지 찾는 결재 검색을 쓴다(읽기만) */
    function assetNo(sj) { sj = String(sj || ''); var m = /(?:^|[^A-Za-z0-9])([A-Z]{1,4}\d{6,})(?![A-Za-z0-9])/.exec(sj); return m && /반납|대여|렌트|만료|사용\s*기한/.test(sj) ? m[1] : ''; }
    async function renewDocs(no, my) {
        try { var j = await Promise.race([fetch('http://127.0.0.1:5000/gw/approval/search?onlyApprovalForm=0&keyword=' + encodeURIComponent(no)).then(function (r) { return r.json(); }), new Promise(function (z) { setTimeout(z, 4000, null); })]); return ((j && j.items) || []).filter(function (d) { return d.drafter === my && d.title; }).map(function (d) { return { id: d.id, at: String(d.at || '').slice(0, 10), title: String(d.title), form: d.formName || '', no: d.docNum || '' }; }).sort(function (a, b) { return a.at < b.at ? 1 : -1; }); } catch (e) { return []; }
    }
    function nthDoc(t) { var m = /(\d{1,3})\s*차/.exec(String(t || '')); return m ? +m[1] : 0; }
    /** 알림이 오기 두 달 안에 이미 올렸으면 그것을 알린다 */
    function renewTip(x) { var P0 = (x.past || [])[0]; if (!P0) return ''; var n = nthDoc(P0.title); return +new Date(P0.at) > x.t - 60 * DAY ? ' · ' + P0.at + ' 에 올리신 기안이 있습니다: ' + cut(P0.title, 50) : ' · 계속 쓰시면 연장 기안(지난번 ' + P0.at + (n ? ', ' + n + '차' : '') + ')'; }
    function dayIn(s) { var m = /(20\d\d)-(\d\d)-(\d\d)/.exec(String(s || '')); return m ? +new Date(+m[1], m[2] - 1, +m[3]) : 0; }
    function ymd9(t) { var d = new Date(t); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
    /** 지난 두 문서의 칸을 견주어 — 그대로 둘 것과 이번에 정할 것 */
    function renewSay(o, P9, C, B, now) {
        var P0 = P9[0], n = nthDoc(P0.title), end = '', beg = ''; C.forEach(function (c) { if (/반납|만료|종료/.test(c.l)) end = end || dayIn(c.v); else if (/희망일|시작일/.test(c.l)) beg = beg || dayIn(c.v); });
        var mo = beg && end ? Math.round((end - beg) / (30.44 * DAY)) : 0, len = mo ? (mo % 12 ? mo + '개월' : mo / 12 + '년') : '', due = o.due || end, N = 0, was = 0; B.forEach(function (c) { if (/반납|만료|종료/.test(c.l)) was = was || dayIn(c.v); });
        var row = C.filter(function (c) { return c.v && !/^(문서\s*번호|작\s*성|제\s*목|수신|참조|시행|보존)/.test(c.l); }).slice(0, 14).map(function (c) {
            var t = '그대로'; if (dayIn(c.v) && c.v.length < 24) { N++; t = '**직접 정하기**' + (/반납|만료|종료/.test(c.l) ? (len ? ' — 지난번에는 ' + len + '으로 적음' : '') : due ? ' — 기한 다음 날은 ' + ymd9(due + 1.5 * DAY) : ''); }
            else { var b = B.filter(function (z) { return z.l === c.l; })[0]; if (b && b.v && b.v !== c.v) { N++; t = '**확인하기** — 그 전에는 "' + cut(b.v, 40) + '"'; } else if (c.v.length > 40) t = '그대로 — 지금도 맞는 말인지 보기'; }
            return '| ' + [cut(c.l, 24), cut(c.v, 110), t].map(function (z) { return z.replace(/\|/g, '/'); }).join(' | ') + ' |'; });
        return '📄 **' + (n ? n + 1 + '차 ' : '') + '연장 기안에 적을 것** — 저장하거나 올린 것은 없습니다\n\n- 틀: 지난번에 쓰신 문서 ' + P0.at + ' "' + cut(P0.title, 80) + '" (' + P0.form + (P0.no ? ', ' + P0.no : '') + ')'
            + (o.due ? '\n- 기한: ' + md(o.due) + ' — "' + cut(o.sj, 70) + '"' : '') + (+new Date(P0.at) > now - 60 * DAY ? '\n- ⚠️ 최근에 올리신 문서입니다. 이미 올린 것이 아닌지 먼저 보세요.' : '') + (was && dayIn(P0.at) > was ? '\n- 지난번에는 기한(' + ymd9(was) + ')이 지난 뒤에 올리셨습니다.' : '')
            + '\n- 제목: ' + (n ? '"' + P0.title.replace(/(\d{1,3})(\s*차)/, function (z, a, b) { return +a + 1 + b; }) + '"' : '"' + P0.title + '" — 몇 번째인지는 지난 제목에 없습니다') + '\n- 작성일: 올리는 날'
            + (row.length ? '\n\n| 칸 | 지난번에 적은 것 | 이번 |\n|---|---|---|\n' + row.join('\n') : '\n- 그 문서의 칸은 읽지 못했습니다. 문서를 열어 보세요.') + (N ? '\n\n정하실 것은 ' + N + '칸입니다. 나머지는 지난번과 같게 두면 됩니다.' : '') + (P9.length > 1 ? '\n지금까지 올리신 것: ' + P9.slice(0, 6).map(function (d) { return d.at; }).join(', ') : '');
    }
    /** 순수 함수 — 붙여 넣을 초안. 지난 문서의 칸을 그대로 옮기고, 날짜 두 칸만 기한 다음 날부터 지난번과 같은 기간으로 계산해 ✏️ 를 단다. 계산할 수 없으면 비워 둔다 */
    function renewDraft9(o, P9, C, B, now) {
        var P0 = P9[0], n = nthDoc(P0.title), beg = 0, end = 0; C.forEach(function (c) { if (/반납|만료|종료/.test(c.l)) end = end || dayIn(c.v); else if (/희망일|시작일/.test(c.l)) beg = beg || dayIn(c.v); });
        var due = o.due || end, nb = due ? +new Date(new Date(due).getFullYear(), new Date(due).getMonth(), new Date(due).getDate() + 1) : 0, ne = nb && beg && end > beg ? +new Date(new Date(nb).getFullYear(), new Date(nb).getMonth(), new Date(nb).getDate() + Math.round((end - beg) / DAY)) : 0, W = '일월화수목금토', pen = [], old = [];
        var put = function (v, t) { return v.replace(/20\d\d-\d\d-\d\d(\s*\([일월화수목금토]\))?/, function (z, y) { return ymd9(t) + (y ? '(' + W.charAt(new Date(t).getDay()) + ')' : ''); }); };
        var L = C.filter(function (c) { return c.v && !/^(문서\s*번호|작\s*성|제\s*목|수신|참조|시행|보존)/.test(c.l); }).slice(0, 14).map(function (c) {
            var v = c.v; if (dayIn(v) && v.length < 24) { var t = /반납|만료|종료/.test(c.l) ? ne : /희망일|시작일/.test(c.l) ? nb : 0; pen.push(c.l); v = t ? put(v, t) + ' ✏️' : '(정해서 적으세요 — 지난번 ' + v + ') ✏️'; } else { if (v.length > 40) old.push(c.l); var b = B.filter(function (z) { return z.l === c.l; })[0]; if (b && b.v && b.v !== c.v) old.push(c.l); } return '- **' + c.l + '**: ' + v; });
        return '📄 **' + (n ? n + 1 + '차 ' : '') + '연장 기안 초안** — 저장하거나 올린 것은 없습니다' + (o.due ? ' · 기한 ' + md(o.due) : '') + (+new Date(P0.at) > now - 60 * DAY ? '\n⚠️ ' + P0.at + ' 에 올리신 문서가 있습니다. 이미 올린 것이 아닌지 먼저 보세요.' : '')
            + '\n\n**제목**: ' + (n ? P0.title.replace(/(\d{1,3})(\s*차)/, function (z, a, b) { return +a + 1 + b; }) : P0.title) + '\n**양식**: ' + P0.form + '\n\n' + L.join('\n')
            + '\n\n**올리시기 전에 보실 것**' + (pen.length ? '\n- ✏️ ' + pen.join(', ') + ': ' + (nb && ne ? '지난번처럼 기한 다음 날부터 ' + (function (d) { return Math.abs(d - 365.25) < 2 ? '1년으' : Math.abs(d / 30.44 - Math.round(d / 30.44)) < 0.08 ? Math.round(d / 30.44) + '개월' : d + '일'; })(Math.round((ne - nb) / DAY + 1)) + '로 계산해 적었습니다. 쓰실 기간이 맞는지 보세요' : '날짜를 정해서 적으세요') : '') + (old.length ? '\n- ' + old.filter(function (z, i, a) { return a.indexOf(z) === i; }).join(', ') + ': 지난번 글 그대로입니다. 지금도 맞는지 보세요' : '') + '\n- 반납하시면 이 기안은 필요 없습니다'
            + '\n\n틀은 지난번에 올리신 ' + P0.at + ' 문서' + (P0.no ? '(' + P0.no + ')' : '') + '입니다. "연장 기안 준비해줘" 라고 하시면 칸마다 지난번과 견준 표가 나옵니다.';
    }
    function renewQ(q) { return prepQ(q) && /연장|갱신|재계약|대여|렌트|반납/.test(q); }
    async function renew(q, o0) {
        if (!o0 && !renewQ(q)) return false; var d = null, G = null; try { await todo({ max: 80, ms: 60000 }); d = await TODO9.p; G = d.G; } catch (e) { return false; }
        var W = (q.match(/[A-Za-z0-9]{2,}|[가-힣]{2,}/g) || []).map(function (w) { return w.replace(/(을|를|은|는|에|의)$/, ''); }).filter(function (w) { return !/^(연장|갱신|재계약|대여|렌트|반납|기안서?|품의서?|준비|준비해줘|해줘|주세요|초안|써줘|작성|작성해줘|만들어|만들어줘|올려줘|올려주세요|신청|신청해줘|신청해|연장해줘|연장해|기한|다시|검토|요청서|검토요청서|뭐|뭘|무엇|무얼|어떻게|적어야|적을|써야|채울|채워야|해야|거|것|이번|올릴|올려야|할|하는|돼|되나|알려줘|자산)$/.test(w); });
        var fit = function (t) { t = t.toLowerCase(); return W.every(function (w) { return t.indexOf(w.toLowerCase()) >= 0; }); }, L = d.sys.filter(function (o) { return (o.past || []).length && fit(o.sj + ' ' + o.past[0].title); }), o = o0 || (L.length === 1 ? L[0] : null), P9 = o && o.past; if (!o0 && L.length > 1) return false;
        push('user', q); var b = push('ai', '📄 지난 문서를 읽는 중…', { pending: true }), C = [], B = [], H = window._ganttQaHistory, off = function () { var i = H.indexOf(b); if (i >= 0) H.splice(i, 1); };
        try {
            if (!o && W.length) { var j = await (await fetch('http://127.0.0.1:5000/gw/approval/doclist?box=draft&searchtype=title&duration=all&limit=50&keyword=' + encodeURIComponent(W[0]))).json(); P9 = ((j && j.docs) || []).filter(function (x) { return x.drafterName === G.my && /연장|갱신|재계약/.test(x.title) && fit(x.title); }).map(function (x) { return { id: x.id, at: String(x.draftedAt || '').slice(0, 10), title: x.title, form: x.formName || '', no: x.docNum || '' }; }).sort(function (x, y) { return x.at < y.at ? 1 : -1; }); }
            if (P9 && P9[0]) { var z = await Promise.all(P9.slice(0, 2).map(async function (x) { try { var h = await (await fetch('http://127.0.0.1:5000/gw/approval/body-html?docId=' + x.id)).json(); return h && h.ok ? formCells(h.html) : []; } catch (e) { return []; } })); C = z[0] || []; B = z[1] || []; }
        } catch (e) { P9 = null; }
        off(); say(P9 && P9[0] ? (C.length && /초안|써\s*(줘|주)|작성해/.test(q) ? renewDraft9 : renewSay)(o || { sj: '' }, P9, C, B, Date.now()) : '📄 다시 연장할 지난 기안을 내 기안함에서 찾지 못했습니다' + (W.length ? '("' + W.join(' ') + '")' : '') + '. 무엇의 연장인지 문서 제목에 있는 말로 적어 주세요.'); return true;
    }
    async function prep(q, q0) {
        if (!q0 && await renew(q)) return true;
        var G = await gather(function () { }), D = null; try { D = await (G.dl || docList()); } catch (e) { D = null; } var all = [].concat.apply([], Object.keys(G.T).map(function (k) { return G.T[k]; }));
        var L = formAsks(all, D, G.my, Date.now(), String(G.id || '').toLowerCase().split('@')[0]).filter(function (o) { return o.me && prepItem(o.s); }), low = q.toLowerCase(), hit = L.filter(function (o) { return low.indexOf(prepItem(o.s).toLowerCase()) >= 0; }), o = hit[0] || (L.length === 1 && /올려야|올릴|시킨|부탁받은/.test(q) ? L[0] : null); if (!o) return false;
        push('user', q0 || q); var b = push('ai', '📄 지난 문서에서 틀을 찾는 중…', { pending: true }), it = prepItem(o.s), past = {}, cells = [];
        try {
            var get = async function (k) { var j = await (await fetch('http://127.0.0.1:5000/gw/approval/doclist?box=all&searchtype=title&duration=all&limit=20&keyword=' + encodeURIComponent(k))).json(); return ((j && (j.items || j.docs)) || []); }, Z = await get(it + ' 구매'); if (!Z.length) Z = (await get(it)).filter(function (d) { return /구매|신청|요청/.test(d.title); });
            Z = Z.filter(function (d) { return d.title.toLowerCase().indexOf(it.toLowerCase()) >= 0; }).sort(function (x, y) { return (y.drafterName === G.my) - (x.drafterName === G.my) || +y.id - +x.id; });
            if (Z[0]) { past = { id: Z[0].id, title: Z[0].title, form: Z[0].formName || '', w: Z[0].drafterName || '', mine: Z[0].drafterName === G.my, date: String(Z[0].draftedAt || '').slice(0, 10) }; var j2 = await (await fetch('http://127.0.0.1:5000/gw/approval/body-html?docId=' + Z[0].id)).json(); if (j2 && j2.ok) cells = formCells(j2.html); }
        } catch (e) { /* 틀 없이 아는 것만 적는다 */ }
        var own = prepOwn(all.filter(function (x) { return x.mine && key(x.sj) === key(o.x.sj); }), it);
        var H = window._ganttQaHistory, i = H.indexOf(b); if (i >= 0) H.splice(i, 1); say(prepSay(o, prepName(o.s), past, cells, own, G.my, all.filter(function (x) { return x.mine && key(x.sj) === key(o.x.sj); }))); return true;
    }
    /* 📋 "가승인원 정식 승인원 기안 준비해줘" — 전사로 돌리는 표의 맨 앞 줄부터 옮겨 남의 자재를 내 일이라고 했다(2026-12-30 실측).
       표의 담당자 칸에 내 이름이 적힌 줄만, 그 뒤에 내가 올린 문서와 맞춰 답한다 */
    function provQ(q) { q = String(q || ''); return q.length < 60 && /가\s*승인원/.test(q) && /정식|상신|기안|남|미등록|미상신|올려|올릴|준비|내\s*(거|것|꺼|자재|몫)|뭐|있어/.test(q) && !/메일\s*(써|보내|초안)|원문|\d{6}/.test(q); }
    /** 본문 표에서 담당자 칸이 나인 줄 — { n: 전체, L: [{ code, name, late }] } */
    function tblMine(b, my) {
        var H = null, n = 0, L = []; String(b || '').split('\n').forEach(function (l) { var c = l.split('│').map(function (z) { return z.trim(); }); if (c.length < 4) return; if (!H && c.some(function (z) { return /담당자/.test(z); })) { H = { w: c.findIndex(function (z) { return /담당자/.test(z); }), d: c.findIndex(function (z) { return /내역/.test(z); }), l: c.findIndex(function (z) { return /지연/.test(z); }) }; return; } if (!H || !/^\d{6}$/.test(c[0])) return; n++; if (my && new RegExp('(^|\\s)' + my + '$').test(c[H.w] || '')) L.push({ code: c[0], name: H.d > 0 ? c[H.d] : '', late: H.l > 0 ? c[H.l] : '' }); });
        return { n: n, L: L, ok: !!H };
    }
    /** 알림 뒤에 내가 올린 문서와 짝짓기 — 줄마다 doc 를 단다 */
    function provTie(T, D, my, t) { T.L.forEach(function (o) { o.doc = (D || []).filter(function (d) { return d.drafterName === my && String(d.title).indexOf(o.code) >= 0 && +new Date(d.draftedAt) >= t && !/반려|취소|회수|임시/.test((d.status || '') + (d.apprStatus || '')); }).sort(function (a, b) { return +new Date(b.draftedAt) - +new Date(a.draftedAt); })[0] || null; }); return T; }
    function provSay(x, T, docs) {
        var L = T.L, no = L.filter(function (o) { return !o.doc; }), go = L.filter(function (o) { return o.doc && !/완료/.test(o.doc.status || ''); });
        var h = !L.length ? '가승인원 목록에 내 자재는 없습니다' : !docs ? '가승인원 목록에서 내 자재는 ' + L.length + '건입니다' : no.length ? '정식 승인원을 올리실 내 자재는 ' + no.length + '건입니다' : go.length ? '내 자재 ' + L.length + '건은 모두 올리셨고, 결재가 아직 안 끝난 것이 있습니다' : '내 자재 ' + L.length + '건은 모두 올려 결재까지 끝났습니다 — 지금 하실 것은 없습니다';
        return '📋 **' + h + '**\n\n- 근거: ' + md(x.t) + ' "' + cut(x.sj, 60) + '" 의 표 — 전체 ' + T.n + '건 가운데 담당자가 나인 것 ' + L.length + '건' + (L.length ? '\n\n| 자재 | 내역 | 지연일(그날) | 내가 올린 문서 |\n|---|---|---|---|\n' + L.slice(0, 20).map(function (o) { return '| ' + [o.code, cut(o.name, 50), o.late || '-', o.doc ? md(+new Date(o.doc.draftedAt)) + ' 올림 · ' + (/완료/.test(o.doc.status || '') ? '완료' : '결재 중') + (o.doc.cls9 ? ' · ' + o.doc.cls9 : '') : docs ? '**없음**' : '확인 못 함'].map(function (z) { return String(z).replace(/\|/g, '/'); }).join(' | ') + ' |'; }).join('\n') : '')
            + (docs ? '' : '\n\n⚠️ 결재 문서함을 읽지 못해 이미 올렸는지는 모릅니다.') + (no.length && docs ? '\n\n"' + no[0].code + ' 으로 원자재 승인 기안 작성해줘" 라고 하시면 기안을 준비합니다.' : '') + '\n\n표는 ' + md(x.t) + ' 것입니다. 그 뒤 SAP 에 반영됐는지는 보지 못했습니다.';
    }
    async function provGet(G, D) {
        var X = []; Object.keys(G.T).forEach(function (k) { G.T[k].forEach(function (x) { if (x.m && !x.mine && /가승인원/.test(x.sj) && /알림/.test(x.sj)) X.push(x); }); }); var x = X.sort(function (a, b) { return b.t - a.t; })[0]; if (!x) return null;
        var b = ''; try { var f = window._mbFullBody ? await window._mbFullBody(x.m) : null; b = String((f && f.body) || x.m.body2000 || ''); } catch (e) { b = String(x.m.body2000 || ''); } var T = tblMine(b, G.my); if (!T.ok) return null; provTie(T, D, G.my, x.t);
        var U = {}; await Promise.all(T.L.map(function (o) { return o.doc; }).filter(function (d) { return d && !U[d.id] && (U[d.id] = 1); }).slice(0, 5).map(async function (d) { try { var j = await (await fetch('http://127.0.0.1:5000/gw/approval/body-html?docId=' + d.id)).json(); d.cls9 = j && j.ok ? cut((formCells(j.html).filter(function (c) { return /승인원\s*분류/.test(c.l); })[0] || {}).v || '', 20) : ''; } catch (e) { d.cls9 = ''; } }));
        return { x: x, T: T };
    }
    async function prov(q) {
        push('user', q); var b = push('ai', '📋 가승인원 목록에서 내 자재를 찾는 중…', { pending: true }), G = null, D = null, o = null, er = ''; try { G = await gather(function () { }); try { D = await (G.dl || docList()); } catch (e) { D = null; } o = await provGet(G, D); } catch (e) { er = String(e && e.message || e).slice(0, 80); }
        var i = window._ganttQaHistory.indexOf(b); if (i >= 0) window._ganttQaHistory.splice(i, 1); say(o ? provSay(o.x, o.T, !!D) : er ? '⚠️ 메일을 읽지 못했습니다 — ' + er : '📋 최근 메일에서 담당자가 적힌 가승인원 목록을 찾지 못했습니다. 없는 것인지는 모릅니다.');
    }
    /* 🗃 "DMS 등록 빠진 거 있어" (2026-12-30) — 등록하겠다·등록해 달라고 한 글을 그 뒤에 올라온 등록 신청서(본문의 품번)와 맞댄다. AI 없음, 읽기만.
       신청서가 없으면 "안 했다" 가 아니라 "못 찾았다" 다. 남이 대신 올렸거나 메일로 끝났다고 한 것은 뺀다 */
    var DMS9 = { days: 75, back: 365, what: /DMS|F\s*\/?\s*W(?![A-Za-z])|펌웨어|(^|[^A-Za-z0-9])P(0[1-9]|1[0-3])(?![0-9A-Za-z])|SAP\s*(상에\s*)?(자료|업로드)/i, act: /등록|업로드|상신/, plan: /예정|하겠|진행하도록|할\s*계획/, ask: /요청|바랍니다|바라며|부탁|되어야|해야|필요/, not: /멀티\s*등록|오더\s*등록|JIRA|코드\s*등록|E\.?C\.?O|승인원|멤버|견적/i, done: /(DMS|자료|F\s*\/?\s*W|펌웨어|P(0[1-9]|1[0-3]))[^\n]{0,90}?(등록\s*완료|상신\s*(했|하였|완료|드렸)|등록\s*(했|하였|드렸)|올렸)|DMS\s*상신/i };
    function dmsQ(q) { q = String(q || ''); return q.length < 60 && /DMS/i.test(q) && /빠진|남은|남았|남아|안\s*(한|된|올린|올라간)|못\s*(한|올린)|아직|할\s*(거|것|게|일)|해야/.test(q) && !/메일\s*(써|보내)|초안|원문|써\s*줘|#G|\d{6}/.test(q); }
    function no9(s) { var A = String(s || '').match(/(^|[^\d])[135]\d{5}(?!\d)/g) || []; return A.map(function (z) { return z.slice(-6); }).filter(function (z, i, a) { return a.indexOf(z) === i; }); }
    function pt9(s) { var A = String(s || '').match(/(^|[^A-Za-z0-9])P(0[1-9]|1[0-3])(?=[^0-9]|\d{6,}|$)/g) || []; return A.map(function (z) { return z.slice(-3); }).filter(function (z, i, a) { return a.indexOf(z) === i; }).sort(); }
    /** 순수 함수 — 신청서 본문 글에서 { 품번: [P03, …] }. 줄마다 품번과 문서번호가 짝이고, 줄에 종류가 없으면 머리의 문서유형을 쓴다 */
    function dmsForm(t) {
        t = String(t || '').replace(/\s+/g, ' '); var i = t.indexOf('3. 구분'), hd = pt9((/문서유형(.{0,60}?)문서번호/.exec(t) || [])[1] || ''), O = {}; if (i < 0) return O; if (/P0\d\s*~\s*P1\d/.test(t.slice(0, i))) hd = [];
        t.slice(i + 5).split(/등록\s*수정\/변경\s*삭제/).forEach(function (r) { var P = pt9(r); no9(r.replace(/P\d{2}\d{6,}|_\d{6}(?=[_.]|\b)/g, ' ')).forEach(function (n) { O[n] = O[n] || []; (P.length ? P : hd).forEach(function (z) { if (O[n].indexOf(z) < 0) O[n].push(z); }); }); });
        Object.keys(O).forEach(function (n) { O[n].sort(); }); return O;
    }
    /** 순수 함수 — 등록하겠다·해 달라는 글을 품번마다 묶고, 그 뒤 신청서·끝났다는 글로 지운다. { open, done } */
    function dmsTie(A, F, mine, now, my) {
        var R = []; A = A.filter(function (x) { return now - x.t < DMS9.days * DAY; }).sort(function (a, b) { return a.t - b.t; });
        A.forEach(function (x) {
            if (/신청서\]|^\s*\[?DMS\s*업무/.test(x.sj)) return; var b = String(x.b || '').replace(/[ \t\u00a0]+/g, ' '), re = /[^\n]+/g, L = [], m;
            while ((m = re.exec(b))) { var off = m.index; m[0].split(/(?<=[다요오]\.\s)|(?<=\s\/\s)|(?=-\.\s)/).forEach(function (z) { L.push({ s: z.replace(/^[\s\/]+|[\s\/]+$/g, ''), i: off }); off += z.length; }); }
            var pick = L.filter(function (o) { return o.s.length < 400 && DMS9.act.test(o.s) && DMS9.what.test(o.s) && (DMS9.plan.test(o.s) || DMS9.ask.test(o.s)) && !DMS9.not.test(o.s) && !DMS9.done.test(o.s); });
            var sq = !/^\s*(re|fw|fwd|답장|전달)\s*:/i.test(x.sj) && DMS9.act.test(x.sj) && DMS9.what.test(x.sj) && DMS9.ask.test(x.sj) && !DMS9.not.test(x.sj) && !DMS9.done.test(x.sj); if (!pick.length && !sq) return;
            var o = pick[0] || { s: x.sj, i: 0 }, pre = b.slice(Math.max(0, o.i - 160), o.i), N = no9(o.s); if (!N.length) N = no9(pre).slice(-1); if (!N.length) N = no9(x.sj); if (!N.length) N = no9(b).slice(0, 6); var far = !N.length; // 답장에는 번호가 없고 처음 물은 글에만 있을 때가 있다
            if (far) A.forEach(function (y) { if (y !== x && key(y.sj) === key(x.sj) && y.t <= x.t) no9(y.sj + ' ' + y.b).forEach(function (n) { if (N.indexOf(n) < 0 && N.length < 6) N.push(n); }); });
            var g = N.length && R.filter(function (r) { return r.N.some(function (n) { return N.indexOf(n) >= 0; }); })[0] || R.filter(function (r) { return key(r.S[0].x.sj) === key(x.sj); })[0]; if (!g) R.push(g = { N: [], S: [], far: far }); N.forEach(function (n) { if (g.N.indexOf(n) < 0) g.N.push(n); });
            var why = (L.filter(function (z) { return z.i < o.i && o.i - z.i < 130 && /않|아직|대기|승인\s*(후|전)|확인/.test(z.s) && no9(z.s).length; }).pop() || {}).s || ''; g.S.push({ x: x, s: cut(o.s, 150), plan: DMS9.plan.test(o.s), why: why ? cut(why, 110) : '', to: ((/([가-힣]{3})\s*(책임|매니저|선임|팀장)\S{0,4}님/.exec(pre.slice(-70) + ' ' + o.s) || [])[1]) || '' });
        });
        R.forEach(function (r) {
            var l = r.S[r.S.length - 1], d0 = new Date(l.x.t), t0 = +new Date(d0.getFullYear(), d0.getMonth(), d0.getDate()); r.t = l.x.t; r.me = r.S.some(function (z) { return z.x.mine; }) || r.N.some(function (n) { return mine[n]; });
            var by = function (f) { return !r.far || f.w === (l.x.mine ? my : l.x.w); }; // 번호를 앞 글에서 빌려 왔으면 쓴 사람이 올린 신청서만 답으로 친다
            r.doc = F.filter(function (f) { return f.t >= t0 && by(f) && r.N.some(function (n) { return f.O[n]; }); })[0] || null; r.old = F.filter(function (f) { return f.t < t0 && r.N.some(function (n) { return f.O[n]; }); });
            r.said = r.doc ? null : A.filter(function (x) { return x.t >= l.x.t && !/신청서\]/.test(x.sj) && DMS9.done.test(x.sj + '\n' + x.b) && (!r.N.length ? key(x.sj) === key(l.x.sj) : r.N.some(function (n) { return (x.sj + ' ' + x.b).indexOf(n) >= 0; })); }).pop() || null;
            var all = r.S.some(function (z) { return /F\s*\/?\s*W|펌웨어/i.test(z.s); }) ? r.S.map(function (z) { return z.x.b; }).join(' ') : ''; r.fw = (all.match(/(^|[^A-Za-z0-9])[A-Z]{3,}\d[A-Z0-9]*_\d{6}(?!\d)/g) || []).map(function (z) { return z.replace(/^[^A-Za-z0-9]/, ''); }).filter(function (z, i, a) { return a.indexOf(z) === i; }).slice(0, 3);
        });
        R.sort(function (a, b) { return b.t - a.t; }); return { open: R.filter(function (r) { return !r.doc && !r.said; }), done: R.filter(function (r) { return r.doc || r.said; }) };
    }
    function dmsSay(T, nF, bad) {
        var one = function (r) {
            var l = r.S[r.S.length - 1], n = r.N.length ? r.N.slice(0, 4).join(', ') : cut(l.x.sj, 60) + ' (품번 없음)', h = '- **' + n + '**' + (r.fw.length ? ' (펌웨어 ' + r.fw.join(', ') + ')' : '') + '\n  - ' + md(l.x.t) + ' ' + (l.x.mine ? '직접 쓰신 글' : l.x.w + ' 님') + ': "' + l.s + '"' + (l.why ? '\n  - 그때 적힌 까닭: "' + l.why + '"' : '');
            var P = {}, Z = {}; r.old.forEach(function (f) { Object.keys(f.O).forEach(function (k) { f.O[k].forEach(function (p) { (r.N.indexOf(k) >= 0 ? P : Z)[p] = 1; }); }); }); var a = Object.keys(P).sort(), z = Object.keys(Z).filter(function (p) { return !P[p]; }).sort();
            return h + (a.length ? '\n  - 그 전에 올라간 신청서(' + r.old.map(function (f) { return md(f.t); }).filter(function (q, i, y) { return y.indexOf(q) === i; }).slice(0, 3).join(', ') + ')에는 ' + a.join('·') + ' 만 있습니다' + (z.length ? '. 같은 신청서의 다른 제품에는 ' + z.join('·') + ' 도 있습니다' : '') : '')
                + (r.eco ? '\n  - 등록 신청서는 아니지만 같은 번호가 든 결재 문서가 있습니다: ' + md(r.eco.t) + ' ' + r.eco.w + ' 님 "' + cut(r.eco.title, 60) + '"' : ''); };
        var me = T.open.filter(function (r) { return r.me; }), ot = T.open.filter(function (r) { return !r.me && r.N.length; }), nn = T.open.filter(function (r) { return !r.me && !r.N.length; }).length;
        return '🗃 **' + (me.length ? '등록 신청서를 못 찾은 것이 ' + me.length + '건 있습니다' : '내 제품에서는 빠진 DMS 등록을 찾지 못했습니다') + '** (최근 75일 메일)' + (me.length ? '\n\n' + me.map(one).join('\n') : '')
            + (ot.length ? '\n\n**내 제품이 아닌 것 ' + ot.length + '건** — 담당하신 분이 따로 있습니다\n' + ot.slice(0, 4).map(one).join('\n') : '')
            + (T.done.length ? '\n\n**이미 된 것 ' + T.done.length + '건**: ' + T.done.slice(0, 6).map(function (r) { return ((r.doc && r.doc.O && r.N.filter(function (n) { return r.doc.O[n]; })[0]) || r.N[0] || cut(r.S[0].x.sj, 30)) + ' (' + (r.doc ? md(r.doc.t) + ' ' + r.doc.w + ' 님 신청서' : md(r.said.t) + ' ' + (r.said.mine ? '직접 쓰신' : r.said.w + ' 님') + ' 메일에 끝났다고 적힘') + ')'; }).join(', ') : '')
            + '\n\n' + (nF ? '등록 신청서 ' + nF + '건의 본문과 견주었습니다. ' : '⚠️ 등록 신청서를 읽지 못해 메일만 보았습니다. ') + (bad ? bad + '건은 본문을 못 읽었습니다. ' : '') + (nn ? '다른 분 글 가운데 품번이 없어 맞대지 못한 것이 ' + nn + '건 있습니다. ' : '') + '내가 볼 수 없는 문서로 올렸거나 SAP 에 직접 올린 것은 여기서 알 수 없습니다.';
    }
    /** 내가 볼 수 있는 등록 신청서들의 본문(10분 기억) */
    async function dmsDocs(now) {
        var C = window._pmDms9; if (C && now - C.at < 6e5) return C; var L = {}, bad = 0;
        await Promise.all(['draft', 'viewer', 'approve'].map(async function (b) { try { var j = await (await fetch('http://127.0.0.1:5000/gw/approval/doclist?box=' + b + '&duration=12&limit=100&searchtype=formName&keyword=DMS')).json(); (j.docs || []).forEach(function (d) { if (now - +new Date(d.draftedAt) < DMS9.back * DAY && !/반려|취소|회수|임시/.test(d.status || '')) L[d.id] = { id: d.id, t: +new Date(d.draftedAt), w: d.drafterName, title: d.title, st: d.status || '' }; }); } catch (e) { bad++; } }));
        var F = Object.keys(L).map(function (k) { return L[k]; }); await Promise.all(F.map(dmsBody)); bad += F.filter(function (f) { return !f.ok; }).length; C = { at: now, F: F, bad: bad }; if (F.length) window._pmDms9 = C; return C;
    }
    async function dmsBody(f) { f.O = {}; try { var h = await (await fetch('http://127.0.0.1:5000/gw/approval/body-html?docId=' + f.id)).json(); if (h && h.ok) { var d = new DOMParser().parseFromString(h.html, 'text/html'); d.querySelectorAll('style,script').forEach(function (e) { e.remove(); }); f.O = dmsForm(d.body.textContent); f.ok = 1; } } catch (e) { /* 못 읽은 수로 말한다 */ } }
    async function dms(q) {
        push('user', q); var b = push('ai', '🗃 등록하겠다고 한 글을 신청서와 견주는 중…', { pending: true }), T = null, C = null, er = '', now = Date.now();
        try {
            var Z = await Promise.all([gather(function () { }), dmsDocs(now)]), G = Z[0]; C = Z[1]; T = dmsTie([].concat.apply([], Object.keys(G.T).map(function (k) { return G.T[k]; })), C.F, myNos(G), now, G.my);
            // 못 찾은 것은 품번으로 결재 문서를 한 번 더 찾는다 — 내 문서함 세 곳 밖의 신청서나 설계변경으로 올렸을 수 있다
            await Promise.all(T.open.slice(0, 6).map(async function (r) { if (!r.N[0]) return; try { var j = await (await fetch('http://127.0.0.1:5000/gw/approval/search?onlyApprovalForm=0&keyword=' + r.N[0])).json(); var I9 = ((j && j.items) || []).map(function (d) { return { id: d.id, t: +new Date(d.at), w: d.drafter, title: d.title, form: d.form || '' }; }).filter(function (d) { return d.t >= r.t - DAY / 2; }); var f = I9.filter(function (d) { return /DMS/i.test(d.form + d.title); })[0]; if (f) { r.doc = f; return; } r.eco = I9.filter(function (d) { return /ECO|E\.C\.O/i.test(d.form + d.title); })[0] || null; } catch (e) { /* 그대로 못 찾음 */ } }));
            T.done = T.done.concat(T.open.filter(function (r) { return r.doc; })); T.open = T.open.filter(function (r) { return !r.doc; });
        } catch (e) { er = String(e && e.message || e).slice(0, 80); }
        var i = window._ganttQaHistory.indexOf(b); if (i >= 0) window._ganttQaHistory.splice(i, 1); say(er ? '⚠️ 읽지 못했습니다 — ' + er : dmsSay(T, C.F.length, C.bad));
    }
    /* 📚 "제품별로 문서 뭐가 등록됐어" (2026-12-30) — 등록 신청서 본문에서 내 제품 × 문서 종류 표. 빈칸은 "신청서를 못 찾음" 이다. AI 없음, 읽기만 */
    function regQ(q) {
        q = String(q || ''); if (q.length > 60 || !/등록|올라(가|갔|간)/.test(q) || dmsQ(q) || /메일|초안|원문|써\s*줘|#G|\d{6}|승인원|코드|부품|자재|JIRA|주소|멤버|ECO|설계\s*변경|해상도/i.test(q)) return false;
        return /문서|자료|서류|DMS/i.test(q) && /제품별|모델별|현황|상황|뭐가|뭐뭐|무엇|어떤|어느/.test(q) || pt9(q).length > 0 && /제품|모델/.test(q) && /안\s*(된|한|올)|없는|빠진|못|뭐|어느|어떤/.test(q);
    }
    /** 순수 함수 — { rows: [{ no, pj, C: { P03: {t, st, n} } , miss: [형제에만 있는 종류] }], cols, none: 신청서가 하나도 없는 번호 } */
    function regTbl(mine, F, W) {
        var N = Object.keys(mine).filter(function (n) { return (W || []).every(function (w) { return mine[n].toLowerCase().indexOf(w.toLowerCase()) >= 0; }); }).sort(), cols = {}, R = N.map(function (n) {
            var C = {}; F.forEach(function (f) { ((f.O || {})[n] || []).forEach(function (p) { cols[p] = 1; var c = C[p] = C[p] || { t: 0, n: 0 }; c.n++; if (f.t > c.t) { c.t = f.t; c.st = /완료/.test(f.st || '') ? '완료' : f.st || '상태 모름'; } }); }); return { no: n, pj: mine[n], C: C }; });
        var rows = R.filter(function (r) { return Object.keys(r.C).length; }), none = R.filter(function (r) { return !Object.keys(r.C).length; }); if (rows.length) ['P03', 'P04', 'P06', 'P11', 'P12'].forEach(function (p) { cols[p] = 1; });
        R.forEach(function (r) { var s = {}; R.forEach(function (o) { if (o !== r && o.pj === r.pj) Object.keys(o.C).forEach(function (p) { if (!r.C[p]) s[p] = 1; }); }); r.miss = Object.keys(s).sort(); });
        return { n: N.length, rows: rows, none: none, cols: Object.keys(cols).sort(), miss: R.filter(function (r) { return r.miss.length; }) };
    }
    function regSay(T, P, nF, bad, from) {
        var nm = function (r) { return r.no; }, h = '';
        if (P.length) { var no = T.rows.concat(T.none.filter(function (r) { return r.miss.length; })).filter(function (r) { return P.some(function (p) { return !r.C[p]; }); }); h = no.length && P.length === 1 ? P[0] + ' 등록 신청서를 못 찾은 내 제품: ' + no.map(nm).join(', ') : no.length ? no.map(function (r) { return r.no + ' 에는 ' + P.filter(function (p) { return !r.C[p]; }).join('·') + ' 등록 신청서를 못 찾았습니다'; }).join(', ') : T.rows.length ? '신청서를 올린 내 제품에는 모두 ' + P.join('·') + ' 가 있습니다' : '내 제품의 등록 신청서를 찾지 못했습니다'; }
        else h = T.miss.length ? T.miss.map(function (r) { return r.no + ' 에만 ' + r.miss.join('·') + ' 등록 신청서를 못 찾았습니다'; }).join(', ') : T.rows.length ? '같은 프로젝트 안에서 한 제품에만 빠진 문서는 없습니다' : '내 제품의 등록 신청서를 찾지 못했습니다';
        var y0 = new Date(Date.now()).getFullYear(), c9 = function (c) { return c ? (new Date(c.t).getFullYear() !== y0 ? new Date(c.t).getFullYear() + '/' : '') + md(c.t) + ' ' + c.st + (c.n > 1 ? ' (' + c.n + '번 올림)' : '') : '못 찾음'; };
        return '📚 **' + h + '**' + (T.rows.length ? '\n\n| 제품 | ' + T.cols.join(' | ') + ' |\n|---|' + T.cols.map(function () { return '---|'; }).join('') + '\n' + T.rows.concat(T.none.filter(function (r) { return r.miss.length; })).map(function (r) { return '| ' + nm(r) + ' | ' + T.cols.map(function (p) { return c9(r.C[p]); }).join(' | ') + ' |'; }).join('\n') + '\n\n칸의 날짜는 신청서를 올린 날, 그 뒤는 결재 상태입니다. "못 찾음" 은 신청서를 못 찾았다는 뜻이지 등록이 안 됐다는 뜻은 아닙니다.' : '')
            + (function (Z) { return Z.length ? '\n\n신청서를 하나도 못 찾은 내 제품: ' + Z.map(function (r) { return r.no + ' (' + r.pj + ')'; }).join(', ') : ''; })(T.none.filter(function (r) { return !r.miss.length; }))
            + '\n\n' + (nF ? ymd9(from) + ' 뒤에 올라온 신청서 ' + nF + '건의 본문을 읽었습니다. 그 전 것과 내가 볼 수 없는 문서는 빠져 있습니다.' : '⚠️ 등록 신청서를 읽지 못했습니다. 위 답은 믿지 마세요.') + (bad ? ' ' + bad + '건은 본문을 못 읽었습니다.' : '');
    }
    async function reg(q) {
        var W = (normQ9(q).match(/[A-Za-z]{3,}/g) || []).filter(function (w) { return !/^(DMS|SAP|P\d+)$/i.test(w); }), bubble = !W.length, b = null, now = Date.now(), dp = dmsDocs(now).catch(function () { return { F: [], bad: 1 }; }); if (bubble) { push('user', q); b = push('ai', '📚 등록 신청서 본문을 읽는 중…', { pending: true }); }
        var g = await srcAll(), M = myNos({ S: (g && g.srcs) || [], my: (window.getActiveUserName && window.getActiveUserName()) || '' }); if (W.length && !regTbl(M, [], W).n) return false; // 메일은 필요 없다(전부 모으면 새 탭에서 20초 넘게 걸렸다). 내 제품이 아니면 다른 길로
        if (!bubble) { push('user', q); b = push('ai', '📚 등록 신청서 본문을 읽는 중…', { pending: true }); } var C = await dp;
        var i = window._ganttQaHistory.indexOf(b); if (i >= 0) window._ganttQaHistory.splice(i, 1); say(regSay(regTbl(M, C.F, W), pt9(q), C.F.length, C.bad, now - DMS9.back * DAY)); return true;
    }
    /* 🗒 "오늘 뭐 했지" (2026-12-30) — 간트에 들어온 메일만 보던 옛 답은 보낸 메일의 절반을 놓쳤다. 간트·보관함·편지함을 합친 내 메일과 올린 결재로 노트에 옮길 글을 만든다. AI 없음, 저장 안 함 */
    var DIDW9 = /^(?:그럼|나|난|나는|내|내가|제가|오늘\S{0,2}|어제\S{0,2}|그제|그저께|\d{1,2}\/\d{1,2}\S?|\d{1,2}월|\d{1,2}일\S?|에|뭐|뭐를|뭘|무슨|무엇을|일|일을|일들|일만|거만|것만|한일만|한|한일|한일을|한거|한것|거|것|업무|했던|했지|했어|했나|했더라|했는지|했었지|정리|정리해|정리해줘|정리해줄래|정리좀|알려줘|보여줘|적어줘|해줘|좀|기록)$/;
    function didQ(q, now) {
        var w9 = /(^|\s)(지난|저번|이번)\s*주(에|에는|는)?(?=\s|$)|(^|\s)금주(에|는)?(?=\s|$)/.exec(String(q || '').replace(/[?.!,~]/g, ' ')); if (w9) {
            var q9 = String(q).replace(/[?.!,~]/g, ' ').replace(w9[0], ' ').trim(); if (!q9 || q.length > 36 || /오늘|어제|그제|\d/.test(q9) || !/(^|\s)한\s*(일|거|것|업무)|했/.test(q9) || !q9.split(/\s+/).every(function (w) { return DIDW9.test(w); })) return null;
            var d9 = new Date(now), mo = new Date(d9.getFullYear(), d9.getMonth(), d9.getDate() - (d9.getDay() + 6) % 7 - (/지난|저번/.test(w9[0]) ? 7 : 0)); return { a: +mo, z: +new Date(mo.getFullYear(), mo.getMonth(), mo.getDate() + 7), wk: /지난|저번/.test(w9[0]) ? '지난주' : '이번 주' }; }
        var m9 = /(^|\s)(?:(작년|지난해|올해)\s*)?(?:(\d{1,2})\s*월(?:달)?|(지난|이번)\s*달)(?:에|에는|의)?(?=\s|$)/.exec(String(q || '').replace(/[?.!,~]/g, ' ')); if (m9 && !/\d\s*월\s*\d/.test(q)) {
            var r9 = String(q).replace(/[?.!,~]/g, ' ').replace(m9[0], ' ').trim(), n9 = new Date(now); if (!r9 || q.length > 36 || !/(^|\s)한\s*(일|거|것|업무)|했/.test(r9) || !r9.split(/\s+/).every(function (w) { return DIDW9.test(w); })) return null; var mm = m9[3] ? +m9[3] - 1 : n9.getMonth() - (m9[4] === '지난' ? 1 : 0), yy = n9.getFullYear() - (/작년|지난해/.test(m9[2] || '') || m9[3] && !m9[2] && mm > n9.getMonth() ? 1 : 0); if (m9[3] && (mm < 0 || mm > 11) || +new Date(yy, mm, 1) > now) return null;
            return { a: +new Date(yy, mm, 1), z: +new Date(yy, mm + 1, 1), wk: (new Date(yy, mm, 1).getMonth() + 1) + '월', mo: 1 }; }
        q = String(q || '').replace(/[?.!,~]/g, ' ').trim(); if (!q || q.length > 36 || !/(^|\s)한\s*(일|거|것|업무)|했/.test(q) || !q.split(/\s+/).every(function (w) { return DIDW9.test(w); })) return null;
        var d = new Date(now); d.setHours(0, 0, 0, 0); var m = /(\d{1,2})\s*(?:\/|월\s*)(\d{1,2})/.exec(q), a = 0; if (m) { a = new Date(d.getFullYear(), m[1] - 1, +m[2]); if (a.getMonth() !== m[1] - 1) return null; if (a > d) a.setFullYear(a.getFullYear() - 1); a = +a; } else if (/그제|그저께/.test(q)) a = +new Date(d.getFullYear(), d.getMonth(), d.getDate() - 2); else if (/어제/.test(q)) { a = +new Date(d.getFullYear(), d.getMonth(), d.getDate() - 1); var y9 = a, i9 = 0; while (off9(a) && ++i9 < 12) a = +new Date(new Date(a).getFullYear(), new Date(a).getMonth(), new Date(a).getDate() - 1); if (a !== y9) return { a: a, z: +new Date(new Date(a).getFullYear(), new Date(a).getMonth(), new Date(a).getDate() + 1), today: false, was: y9 }; } else if (/오늘/.test(q)) a = +d; else return null;
        return { a: a, z: +new Date(new Date(a).getFullYear(), new Date(a).getMonth(), new Date(a).getDate() + 1), today: a === +d };
    }
    /** 순수 함수 — 내 메일 본문에서 인사·서명·첨부 안내를 걷고 { s: 남은 글, to: 부른 이름들, files } */
    function didTxt(b, my) {
        var F = [], s = String(b || '').replace(/\s+/g, ' ').trim(); s = s.replace(/대용량\s*첨부파일\s*\d+\s*개\s*\(Large Attachment[^)]*\)/gi, ' ').replace(/다운로드\s*기간.*?(\(\+\d\d:\d\d[^)]*\)?|$)/g, ' ');
        s = s.replace(/([^\s()][^()]{0,90}?\.(?:zip|xlsx?|pdf|pptx?|docx?|stp|step|dwg|bin))\s*\(\s*[\d.]+\s*[KMG]B\s*\)/gi, function (z, f) { var i = Math.max.apply(null, ['. ', '! ', '? ', ') '].map(function (c) { return f.lastIndexOf(c); })); F.push(f.slice(i < 0 ? 0 : i + 2).trim()); return i < 0 ? ' ' : f.slice(0, i + 1) + ' '; }).replace(/https?:\/\/\S+/g, '(링크)').replace(/이메일\s*서명/g, ' ');
        s = s.replace(new RegExp('안녕하(십니까|세요)[.!,]?\\s*(' + (my || '나') + ')?\\s*(입니다)?\\.?', 'g'), ' ').replace(/\s*수고하(십시|세|셨)\S*.*$/, ' ').replace(/(^|\s)(감사합니다|감사드립니다|고맙습니다|죄송합니다)\.?(?=\s|$)/g, ' ').trim();
        var to = [], m, re = /^[\s\/,!.]*((?:[가-힣]{2,4}\s+){1,4})(책임|매니저|팀장|부장|차장|과장|이사|부사장|사장|선임|수석|대리|프로|기사)\s*님\s*[!,.]*/; while ((m = re.exec(s)) && to.length < 5) { m[1].trim().split(/\s+/).forEach(function (n) { to.push(n); }); s = s.slice(m[0].length); }
        s = s.replace(/^[\s\/,!.]*(?:[가-힣0-9]{1,8}\s*){0,3}(담당자|여러분|관계자)\s*(분들?|님|분)?\s*[!,]+\s*/, '').trim();
        if (/^(하기|아래)\S*\s[^.]{0,30}(회신|답변|답)\S*\s*(드립니다|드려요|했습니다)/.test(s) || /^1\s*[.)]\s/.test(s)) return { s: '', to: to, files: F, mix: 1 }; // 상대의 물음과 내 답이 섞인 글 — 남의 말을 내 말로 적지 않게 제목만
        if (/^[가-힣]{2,4}\s*(드림|올림|배상)$/.test(s)) s = '';
        return { s: s.replace(/\s*\/\s+/g, ' ').replace(/\s+([.?])/g, '$1').replace(/\s+/g, ' ').trim(), to: to, files: F };
    }
    /** 순수 함수 — 그날 보낸 메일을 한 일 줄로. pj(x) 는 프로젝트 이름. { G: { 프로젝트: [줄] }, n, thanks, self } */
    function didRows(X, D, my, id, pj, nm9) {
        var R = [], th = 0, self = 0, auto = 0, T = D.map(function (d) { return key(d.title); }); X.slice().sort(function (a, b) { return a.t - b.t; }).forEach(function (x) {
            var A = addrs(x.to || ''), who = A.map(function (z) { var n = nmOf(z).replace(/^['"\s]+|['"\s]+$/g, '').split('/')[0].trim(), e9 = emails(z)[0]; if (e9 && nm9 && /^[가-힣]/.test(nm9[e9] || '') && !/^[가-힣]/.test(n)) return nm9[e9]; return n.indexOf('@') > 0 ? (nm9 && nm9[n.toLowerCase()]) || n.split('@')[0] : n; }).filter(Boolean); A = A.filter(function (z) { return !/no_?-?reply/i.test(z); }); if (A.length && A.every(function (z, i) { var e = emails(z)[0] || ''; return e ? !!id && e.split('@')[0].toLowerCase() === id : who[i] === my; })) { if (!R.some(function (r) { return r.k === key(x.sj); })) self++; return; }
            if (/완료\s*예정일이\s*D\s*[-+]?\s*(\d|day)/i.test(String(x.b).slice(0, 400))) { auto++; return; }   /* 앱이 내 계정으로 저절로 보낸 마감 알림 */
            var o = didTxt(x.b, my), s = o.s; if (!o.mix && /^(회신|답변|답장|확인|빠른|공유)?\s*(감사\S*|고맙\S*|확인했\S*|알겠\S*|네|넵)?[.\s]*$/.test(s) && !o.files.length) { if (s || T.indexOf(key(x.sj)) >= 0) { if (s) th++; return; } }
            var d = R.filter(function (r) { return r.s === s && r.f === o.files.join() && (s || r.k === key(x.sj)) && new Date(r.t).getDate() === new Date(x.t).getDate(); })[0]; if (d) { d.p = d.p || pj(x) || ''; return; } if (s && !x.m && !/수고하|서명/.test(x.b)) s = s.replace(/[.\s]*$/, '') + '… (본문 앞부분만 보임)'; R.push({ t: x.t, mix: o.mix, re: x.re, k: key(x.sj), s: s, f: o.files.join(), files: o.files, sj: String(x.sj).replace(/^\s*((re|fw|fwd)\s*:\s*)+/i, '').trim(), to: (o.to.length ? o.to : who.filter(function (n) { return n !== my; })).slice(0, 2), more: o.to.length ? 0 : Math.max(0, who.length - 2), p: pj(x) || '' });
        });
        var KP = {}; R.forEach(function (r) { if (r.p) KP[r.k] = r.p; }); R.forEach(function (r) { r.p = r.p || KP[r.k] || ''; }); return { R: R, KP: KP, thanks: th, self: self, auto: auto };
    }
    /** 메일 하나를 한 줄로. n 은 글 길이, tail 은 날짜 */
    function didLine(r, n, tail) {
            var fm = /^\[([^\]]{2,40}(?:신청서|의뢰서|요청서|품의서?))\]\s*(.*)$/.exec(r.sj), s = r.s, low = s.toLowerCase(), W = (r.sj.match(/[A-Za-z]{4,}|\d{6}|[가-힣]{3,}/g) || []).filter(function (w) { return !/요청|문의|관련|확인|부탁|첨부|회신|전달|송부|공유|업데이트|검토|드립니다|드려요|합니다/.test(w); }), hit = W.filter(function (w) { return low.indexOf(w.toLowerCase()) >= 0; }).length, tie = s.length >= 30 && W.length > 0 && hit >= Math.min(2, W.length), k = r.mix ? '회신' : /부탁|요청|바랍|주세요|까요|해\s*주시/.test(s.replace(/참조\s*(부탁|바랍)\S*/g, '')) ? '요청' : /회신/.test(s) ? '회신' : !s || /공유|송부|전달|보내|보냅/.test(s) ? '전달' : r.re ? '회신' : '알림';
            var nm = r.to.length ? r.to.map(function (n) { return n.replace(/<.*$/, '').trim(); }).join(', ') + (/[가-힣]$/.test(r.to[r.to.length - 1]) && !/팀$/.test(r.to[r.to.length - 1]) ? ' 님' : '') + (r.more ? ' 외 ' + r.more + '명' : '') + '에게 ' : '';
            var tp = fm ? cut((fm[2] || fm[1]).replace(/^[\s>_-]+/, ''), 42) + ' (' + fm[1].replace(/\s*문서\s*등록\/수정\/삭제/, ' 등록') + ' 건)' : cut(r.sj, s ? 42 : 80);
            return (tie ? '' : tp + (s ? ' — ' : '')) + cut(s, n) + (r.files.length && s.length < 60 ? (s || !tie ? ' · ' : '') + '파일: ' + cut(r.files.slice(0, 2).join(', '), 90) + (r.files.length > 2 ? ' 외 ' + (r.files.length - 2) + '개' : '') : '') + ' (' + (tail || '') + nm + k + ')';
    }
    function didDay(X, D, my, id, pj, nm9) {
        var o = didRows(X, D, my, id, pj, nm9), G = {}, KP = o.KP, put = function (p, l) { (G[p || '그 밖'] = G[p || '그 밖'] || []).push(l); };
        o.R.forEach(function (r) { put(r.p, didLine(r, 150)); });
        D.forEach(function (d) { put(pj({ sj: d.title, b: '', ps: [] }) || KP[key(d.title)] || '', '결재 올림: ' + cut(d.title, 90) + ' (' + (d.status || '상태 모름') + ')'); });
        return { G: G, n: o.R.length, mix: o.R.some(function (r) { return r.mix; }), thanks: o.thanks, self: o.self, auto: o.auto };
    }
    /** 순수 함수 — 한 주 한 일. 같은 제목으로 오간 글은 한 줄(처음~마지막 날), 프로젝트는 많이 다룬 차례. { s: 첫 화면, t: 전체, fold } */
    function didWeek(du, X, D, my, id, pj, nm9, x9) {
        var o = didRows(X, D, my, id, pj, nm9), L = [], G = {}; o.R.forEach(function (r) { var g = L.filter(function (z) { return (z.k === r.k || Math.min(z.k.length, r.k.length) >= 16 && (z.k.indexOf(r.k) === 0 || r.k.indexOf(z.k) === 0)); })[0]; if (!g) L.push(g = { k: r.k, A: [] }); g.A.push(r); });
        L.forEach(function (g) { var c = {}; g.A.forEach(function (r) { if (r.p) c[r.p] = (c[r.p] || 0) + 1; }); g.p = Object.keys(c).sort(function (a, b) { return c[b] - c[a]; })[0] || ''; });
        L.forEach(function (g) { (G[g.p || '그 밖'] = G[g.p || '그 밖'] || { L: [], D: [] }).L.push(g); }); D.forEach(function (d) { var p = pj({ sj: d.title, b: '', ps: [] }) || o.KP[key(d.title)] || '그 밖'; (G[p] = G[p] || { L: [], D: [] }).D.push(d); });
        var sz = function (k) { return G[k].L.reduce(function (a, g) { return a + g.A.length; }, 0) + G[k].D.length; }, K = Object.keys(G).sort(function (a, b) { return (a === '그 밖') - (b === '그 밖') || sz(b) - sz(a); }), nmP = didPj, all = o.R.length, top = K.filter(function (k) { return k !== '그 밖'; })[0];
        var ln = function (g, n) { var A = g.A, r = A.filter(function (z) { return z.s; }).pop() || A[A.length - 1], a = md(A[0].t), b = md(A[A.length - 1].t); return '- ' + didLine(r, n, (a === b ? a : a + '~' + b) + (A.length > 1 ? ' ' + A.length + '통' : '') + ' · '); };
        var last = Math.max.apply(null, [0].concat(o.R.map(function (r) { return r.t; }), D.map(function (d) { return +new Date(d.draftedAt); }))), end = Math.max(last, Math.min(du.z - (du.mo ? 1 : 3) * DAY, x9.now || Infinity)), hd = '🗒 **' + du.wk + '(' + md(du.a) + '~' + md(end) + ') 한 일 — 보낸 메일 ' + L.length + '가지(' + all + '통), 올린 결재 ' + (x9.nD < 0 ? '읽지 못함' : D.length + '건') + (top && sz(top) > 1 ? ', 가장 많이 다룬 것은 ' + nmP(top) : '') + '**';
        var out = [o.thanks ? '감사·확인만 적은 답장 ' + o.thanks + '통' : '', o.self ? '나에게 보낸 메일 ' + o.self + '통' : ''].filter(Boolean), ft = '회의, 전화, 현장 일, SAP 작업, 간트에서 고치신 것은 여기 없습니다.' + (out.length ? ' ' + out.join(', ') + '은 뺐습니다.' : '') + (x9.sg < 0 ? (du.mo ? ' 다른 분 결재를 처리하신 것은 세지 않았습니다.' : ' 다른 분 결재를 처리하신 것은 읽지 못했습니다.') : '') + (x9.bad ? ' ⚠️ 편지함을 읽지 못해 빠진 메일이 있을 수 있습니다.' : '') + ' 노트에 저장하지는 않았습니다.', dl = function (D9, n) { return D9.length ? ['- 결재 올림 ' + D9.length + '건: ' + D9.slice(0, n).map(function (d) { return cut(d.title, n < 9 ? 46 : 90) + (/완료/.test(d.status || '') ? '' : ' (' + (d.status || '상태 모름') + ')'); }).join(' · ') + (D9.length > n ? ' 외 ' + (D9.length - n) + '건' : '')] : []; };
        var sgl = x9.sg > 0 ? '\n\n다른 분이 올린 결재 처리 ' + x9.sg + '건' : '', none = '\n\n앱에 남은 기록이 없습니다. 일을 안 하셨다는 뜻은 아닙니다.', body = function (n, per, room) {
            var hid = 0, B = K.map(function (k) { var a = G[k].L, m = Math.max(room > 0 ? 1 : 0, Math.min(per, room, a.length)); if (a.length < m) m = a.length; room -= m + 1 + (G[k].D.length ? 1 : 0); hid += a.length - m; var S = a.slice().sort(function (x, y) { return y.A.length - x.A.length || y.A[y.A.length - 1].t - x.A[x.A.length - 1].t; }).slice(0, m).sort(function (x, y) { return x.A[0].t - y.A[0].t; }), T = S.map(function (g) { return ln(g, n); }).concat(dl(G[k].D, n < 100 ? 2 : 99)); return T.length ? '**' + nmP(k) + '**\n' + T.join('\n') : ''; }).filter(Boolean); return { t: B.join('\n\n'), hid: hid }; };
        var F = body(150, 999, 9999), f = body(70, 3, 15), fold = f.hid > 0 || L.length + K.length > 12; return { t: hd + (K.length ? '\n\n' + F.t : none) + sgl + '\n\n' + ft, s: hd + (K.length ? '\n\n' + f.t : none) + sgl + '\n\n' + (f.hid ? '"더 보여줘" — 나머지 ' + f.hid + '가지와 자세한 글. ' : '"더 보여줘" — 자세한 글. ') + ft, fold: fold };
    }
    /* "그중에 안 끝난 거" — 바로 앞이 한 일 답일 때만. 부탁하고 답이 없는 것, 답이 왔는데 내가 다시 안 쓴 것, 결재가 안 끝난 것 */
    var DIDP9 = null;
    function didNext(q) { q = String(q || ''); var z = (window._ganttQaHistory || []).slice(-1)[0]; return !!(DIDP9 && z && z.role !== 'user' && /^🗒/.test(String(z.text || '')) && Date.now() - DIDP9.at < 12e5 && q.length < 30 && (/(안|못|덜)\s*(끝|한|된|마친|온|받)|남은\s*(거|것|일)|미완|(넘길|넘겨|이월)/.test(q)) && !/써\s*줘|초안|\d{6}|팀|메일\s*보내/.test(q)); }
    /** 순수 함수 — R 은 그 기간에 보낸 글(didRows), T 는 { 제목 열쇠: 글들 } */
    function didLeft(du, R, T, D, nm9) {
        var S = {}, W = [], B = [], ln = function (t, w, sj, s) { return '- ' + md(t) + ' ' + cut(sj, 60) + ' — ' + w + (s ? ': "' + cut(s, 110) + '"' : ''); }; R.forEach(function (r) { S[r.k] = r; });
        Object.keys(S).forEach(function (k) { var r = S[k], L = []; Object.keys(T).forEach(function (z) { if (z === k || Math.min(z.length, k.length) >= 16 && (z.indexOf(k) === 0 || k.indexOf(z) === 0)) L = L.concat(T[z]); }); var l = L.sort(function (a, b) { return a.t - b.t; })[L.length - 1]; if (!l) return; var h = R.filter(function (z) { return z.k === k; }).pop();
            if (l.mine) { if (l.t < du.z && !h.mix && /부탁|요청|바랍|주세요|까요|해\s*주시/.test(h.s.replace(/참조\s*(부탁|바랍)\S*/g, ''))) W.push([h.t, ln(h.t, (h.to.join(', ') || '받는 분') + (/[가-힣]$/.test(h.to[h.to.length - 1] || '') && !/팀$/.test(h.to[h.to.length - 1]) ? ' 님' : '') + '께 부탁', h.sj, h.s)]); }
            else if (l.t > h.t) { if (B.some(function (z) { return z[2] === l; })) return; var w9 = (nm9 && nm9[emails(l.se)[0]]) || l.w, o = didTxt(l.b, w9).s; B.push([l.t, ln(l.t, '마지막 글 ' + w9 + (/[가-힣]$/.test(w9) ? ' 님' : ''), h.sj, o), l]); } });
        var A = D.filter(function (d) { return !/완료/.test(d.status || ''); }), f = function (Z) { return Z.sort(function (a, b) { return b[0] - a[0]; }).slice(0, 8).map(function (z) { return z[1]; }).join('\n') + (Z.length > 8 ? '\n- 외 ' + (Z.length - 8) + '건' : ''); };
        var w = du.wk || (du.today ? '오늘' : md(du.a)); if (!W.length && !B.length && !A.length) return '↪️ **' + w + ' 하신 일 가운데 남아 보이는 것은 없습니다**\n\n같은 제목의 메일과 결재로만 보았습니다. 전화나 자리에서 이어진 일은 알 수 없습니다.';
        return '↪️ **' + w + ' 하신 일 가운데 남아 보이는 것 — 답을 기다리는 것 ' + W.length + '건, 답이 온 뒤 내 글이 없는 것 ' + B.length + '건' + (A.length ? ', 결재 중 ' + A.length + '건' : '') + '**' + (W.length ? '\n\n**답을 기다리는 것**\n' + f(W) : '') + (B.length ? '\n\n**답이 왔고 그 뒤 내 글이 없는 것** — 다시 쓸 일이 없는 것도 섞여 있습니다\n' + f(B) : '') + (A.length ? '\n\n**결재 중**\n' + A.map(function (d) { return '- ' + cut(d.title, 90); }).join('\n') : '') + '\n\n같은 제목의 메일과 결재로만 보았습니다. 다른 제목으로 온 답이나 전화, 자리에서 끝낸 일은 여기서 알 수 없습니다.';
    }
    /** 순수 함수 — 다음 근무일까지 끝내야 하거나 그날 일어나는 일. 오늘 못 한 것이라고 단정하지 않는다 */
    function didTmr(I, now) { var t = +new Date(new Date(now).getFullYear(), new Date(now).getMonth(), new Date(now).getDate()), u = nextWork(t), PR = I.map(function (x) { var m = x.kind === 'plan' && /사전 조립·검토 (\d+)\/(\d+)/.exec(x.line || ''); if (!m) return null; var a = new Date(new Date(now).getFullYear(), m[1] - 1, +m[2]); return { short: m[1] + '/' + m[2] + ' 사전 조립·검토: ' + String(x.sj || '').replace(/ 생산$/, ''), at: +a }; }).filter(Boolean), L = PR.concat(I).map(function (x) { var d = x.due && x.kind !== 'ship' ? x.due : 0, a = d || x.at || 0; return { x: x, a: a, d: !!d }; }).filter(function (z) { return z.a >= t && z.a < u + DAY && z.x.short; }).sort(function (a, b) { return a.a - b.a; }).filter(function (z, i, A) { return A.findIndex(function (y) { return y.x.short === z.x.short; }) === i; }); return L.length ? '\n\n**' + wd9(u) + ' 까지 걸려 있는 것 ' + L.length + '건** — 끝내셨는지는 앱이 모릅니다\n' + L.slice(0, 7).map(function (z) { return '- ' + z.x.short; }).join('\n') + (L.length > 7 ? '\n- 외 ' + (L.length - 7) + '건' : '') + '\n\n이어서 "일일 노트에 쓸 말 만들어줘", "팀장님께 한 줄로 보고할 말".' : '\n\n이어서 "일일 노트에 쓸 말 만들어줘", "팀장님께 한 줄로 보고할 말".'; }
    function didPj(k) { return k === '그 밖' ? k : k.replace(/_0*(\d+)\.0$/, ' $1"').replace(/_0*(\d+\.\d)$/, ' $1"').replace(/_/g, ' '); }
    /** 순수 함수 — 오늘 "했어" 라고 하신 것과 회의에서 적은 것(2026-12-31). R 은 오늘 보낸 글: 같은 제목은 두 번 적지 않는다. adm = 노트·보고에 넣지 않는 행정 일 */
    function eodSaid(M, t0, R, z9) {
        z9 = z9 || 9e15; var S = (M || {}).seen || {}, sent = {}, D = (M || {}).dec || []; (R || []).forEach(function (r) { sent[key(r.sj)] = 1; });
        var A = Object.keys(S).map(function (k) { return S[k]; }).filter(function (s) { return s.say && s.at >= t0 && s.at < z9 && !(s.sj && /^(reply|nudge|apv)$/.test(s.kind) && sent[key(s.sj)]); }).sort(function (a, b) { return a.at - b.at; }).map(function (s) { var n = String(s.say).replace(/\s*\(기한 [^)]*\)/, ''); if (s.how === 'later') n = / 님 답 확인: /.test(n) ? n.replace(/ 님 답 확인: /, ' 님께 여쭤 봄: ') : '여쭤 봄: ' + n; return { p: '', name: cut(n, 60), s: n + (s.how === 'later' ? '' : ' — 끝냄'), adm: PERS9.test(s.say + ' ' + (s.sj || '')) }; });
        D.filter(function (r) { return r.k === 'me' && r.s && r.done >= t0 && r.done < z9; }).forEach(function (r) { A.push({ p: '', name: cut(r.s, 60), s: r.s + ' — 끝냄', adm: PERS9.test(r.s) }); });
        return { did: A, dec: D.filter(function (r) { return r.k === 'dec' && r.s && r.t >= t0 && r.t < z9; }).map(function (r) { return r.s; }), me: D.filter(function (r) { return r.k === 'me' && r.s && !r.done; }).sort(function (a, b) { return (a.due || 9e15) - (b.due || 9e15); }) };
    }
    function eodTxt(E) { var g = function (h, L) { return L.length ? '\n\n**' + h + '**\n' + L.map(function (s) { return '- ' + s; }).join('\n') : ''; }; return g('"했어" 라고 하신 것', E.did.map(function (z) { return z.s; })) + g('오늘 정하신 것', E.dec); }
    function didSay(du, O, nD, sg, note, bad, sd) {
        var w = new Date(du.a), K = Object.keys(O.G).sort(function (a, b) { return (a === '그 밖') - (b === '그 밖') || O.G[b].length - O.G[a].length; }), hd = '🗒 **' + md(du.a) + '(' + '일월화수목금토'.charAt(w.getDay()) + ') 한 일 — 보낸 메일 ' + O.n + '가지, 올린 결재 ' + (nD < 0 ? '읽지 못함' : nD + '건') + '**';
        var out = [O.thanks ? '감사·확인만 적은 답장 ' + O.thanks + '통' : '', O.self ? '나에게 보낸 메일 ' + O.self + '통' : '', O.auto ? '앱이 저절로 보낸 마감 알림 ' + O.auto + '통' : ''].filter(Boolean);
        return hd + (du.was ? '\n어제(' + md(du.was) + ')는 쉬는 날이라 마지막 근무일을 보여 드립니다.' : '') + '\n\n' + (K.length ? K.map(function (k) { return '**' + didPj(k) + '**\n' + O.G[k].map(function (l) { return '- ' + l; }).join('\n'); }).join('\n\n') : sd ? sd.trim() : '앱에 남은 기록이 없습니다. 일을 안 하셨다는 뜻은 아닙니다.') + (sg > 0 ? '\n- 다른 분이 올린 결재 처리 ' + sg + '건' : '') + (K.length && sd ? sd : '')
            + '\n\n' + (O.mix ? MIX9 + '\n' : '') + (note === 0 ? '그날 일일 노트는 아직 없습니다. ' : note > 0 ? '그날 일일 노트에는 이미 ' + note + '건이 적혀 있습니다. ' : '') + '회의, 전화, 현장 일, SAP 작업, 간트에서 고치신 것은 여기 없습니다.' + (out.length ? ' ' + out.join(', ') + '은 뺐습니다.' : '') + (sg < 0 ? ' 다른 분 결재를 처리하신 것은 읽지 못했습니다.' : '') + (bad ? ' ⚠️ 편지함을 읽지 못해 빠진 메일이 있을 수 있습니다.' : '') + ' 노트에 저장하지는 않았습니다.';
    }
    /** 다른 분이 올린 문서 가운데 그날 내가 결재한 수 — 결재선에 "이름 날짜" 로 적힌다. 못 읽으면 -1 */
    async function didSign(du, my) {
        try { var j = await (await fetch('http://127.0.0.1:5000/gw/approval/doclist?box=approve&duration=6&limit=200')).json(); if (!j || j.ok === false) return -1; var L = (j.docs || []).filter(function (d) { var t = +new Date(d.draftedAt); return d.drafterName !== my && t < du.z && t > du.a - 21 * DAY; }).slice(0, 60), dt = [], n = 0; for (var t9 = new Date(du.a); +t9 < du.z; t9.setDate(t9.getDate() + 1)) dt.push(ymd9(+t9).replace(/-/g, '/'));
            await Promise.all(L.map(async function (d) { try { var h = await (await fetch('http://127.0.0.1:5000/gw/approval/body-html?docId=' + d.id)).json(); var t = String(h.html || '').replace(/<(style|script)[\s\S]*?<\/\1>/gi, '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').split(/문\s*서\s*번\s*호/)[0]; if (new RegExp(my + '\\s*(' + dt.join('|') + ')').test(t)) n++; } catch (e) { /* 한 건은 넘어간다 */ } })); return n; } catch (e) { return -1; }
    }
    async function did(q) {
        var now = Date.now(), du = didQ(q, now), fw = null, mm9 = null; push('user', q); var b = push('ai', '🗒 그날 보낸 메일과 올린 결재를 모으는 중…', { pending: true }), s = '';
        try {
            if (du.a < now - 74 * DAY && !(du.mo && du.z > now - 60 * DAY)) s = '🗒 메일은 최근 75일 것만 읽을 수 있습니다. ' + ymd9(du.a) + ' 은 그보다 앞입니다.';
            else {
                var sp = du.mo ? Promise.resolve(-1) : didSign(du, (window.getActiveUserName && window.getActiveUserName()) || ''), np = window._qaDailyMine ? Promise.resolve(window._qaDailyMine({ from: ymd9(du.a), to: ymd9(Math.min(du.z - DAY / 2, now)) })).catch(function () { return null; }) : null, G = await gather(function () { }), D = null; try { D = await (G.dl || docList()); } catch (e) { D = null; }
                var NM = {}; Object.keys(G.AD || {}).forEach(function (n) { Object.keys(G.AD[n]).forEach(function (e) { if (!NM[e] || /^[가-힣]{2,4}$/.test(n) && !/^[가-힣]{2,4}$/.test(NM[e])) NM[e] = n; }); }); var M = myNos(G), all = [].concat.apply([], Object.keys(G.T).map(function (k) { return G.T[k]; })), TP = {}; all.forEach(function (x) { if (x.ps && x.ps[0] && !TP[x.k]) TP[x.k] = x.ps[0]; });
                var pj = function (x) { var c = no9(x.sj + ' ' + x.b).map(function (n) { return M[n]; }).filter(Boolean)[0]; return c || (x.ps || [])[0] || TP[key(x.sj)] || projOf(G, x.sj); }, id = String(G.id || '').toLowerCase().split('@')[0], In = function (t) { t = +new Date(t); return t >= du.a && t < du.z; };
                all.forEach(function (x) { if (x.mine) x.re = (G.T[x.k] || []).some(function (y) { return !y.mine && y.t < x.t; }); }); var DD = (D || []).filter(function (d) { return d.drafterName === G.my && In(d.draftedAt) && !/임시|반려|취소|회수/.test(d.status || ''); }), mm = all.filter(function (x) { return x.mine && In(x.t); }), O = du.wk ? null : didDay(mm, DD, G.my, id, pj, NM), N = await np; mm9 = { du: du, R: didRows(mm, DD, G.my, id, pj, NM).R, T: G.T, D: DD, NM: NM }; var dn = ((N || {}).days || []).filter(function (d) { return d.written; })[0];
                if (du.wk) { fw = didWeek(du, mm, DD, G.my, id, pj, NM, { now: now, nD: D ? DD.length : -1, sg: await sp, bad: !G.box }); fw.G = G; s = fw.fold ? fw.s : fw.t; var bf9 = (BXC || {}).from; if (du.mo && G.box && bf9 && bf9 > du.a + DAY) { var nt9 = '\n그룹웨어 편지함은 ' + md(bf9) + ' 부터만 봤습니다. 그 앞은 앱에 들어온 메일만이라 빠진 것이 있을 수 있습니다.'; s += nt9; fw.t += nt9; } } else s = didSay(du, O, D ? DD.length : -1, await sp, N ? (dn ? (dn.items || []).length : 0) : null, !G.box, du.today ? eodTxt(eodSaid(mem(), t00(), mm9.R)) : '');
            }
        } catch (e) { s = '⚠️ 읽지 못했습니다 — ' + String(e && e.message || e).slice(0, 80); }
        var i = window._ganttQaHistory.indexOf(b); if (i >= 0) window._ganttQaHistory.splice(i, 1); if (du.today) try { await pull(); var t9 = doneToday(); if (t9.n) s += '\n\n' + t9.t; } catch (e) { /* 에이전트 기록이 없으면 그대로 */ } say(s); if (mm9) DIDP9 = Object.assign(mm9, { at: Date.now() }); if (!du.wk) cloMark({ du: du.today ? null : du }); if (fw && fw.fold) LIST9 = { at: Date.now(), msg: SAID, G: fw.G, W: [], C: [], wo: null, full9: { t: fw.t, W: [], more: null } };
    }
    /* 📝 붙여 넣은 회의 메모 (2026-12-30) — AI 가 "금요일까지" 를 쉬는 날과 어긋난 날짜로 적고, 이어 물으면 실제 다른 회의의 메일을 붙였다.
       AI 는 줄마다 갈래와 담당만 고르고, 날짜는 코드가 달력으로 센다. 글은 그 줄에 있는 말만 쓴다. 저장·발송 없음 */
    // 대화는 이 PC 브라우저에 남았다가 다시 열린다 — 메모와 그 답은 글을 남기지 않고 표시만 남긴다(JSON 으로 적을 때만 바뀐다)
    var NOKEEP9 = { toJSON: function () { return { role: this.role, text: '📝 회의 메모와 정리한 글은 저장하지 않았습니다.' }; } };
    var HOLN9 = { '01-01': '신정', '03-01': '삼일절', '05-05': '어린이날', '06-06': '현충일', '08-15': '광복절', '10-03': '개천절', '10-09': '한글날', '12-25': '성탄절' };
    var MEMOP9 = /급여|연봉|월급|상여|성과급|인센티브|고과|인사\s*(평가|이동)|(개인|업무|내|제|님|씨)\s*평가|징계|퇴사|퇴직|이직|건강|병원|진단서|수술|입원|병가|아프|아파|몸이|임신|출산|이혼|장례/;
    var MEMO9 = null, MEMOC9 = [['mail', /메일|보낼\s*글|공유할\s*글/], ['me', /(내가|제가|내|나의)\s*(할|해야|맡은|챙길)\S{0,3}\s*(일|거|것|게|꺼)?/], ['min', /회의록|회의\s*(내용|결과|메모)?\s*\S{0,4}\s*정리|정리\s*(해|좀)|할\s*일\S{0,2}\s*(뽑|정리|만)/]];
    /* 🏭🧳 "생산할 때 누가 없어" (B-410, 2026-12-30) — 부재 답과 생산일 답이 따로였다. 본인이 메일에 적은 부재 기간과 일정표의 생산일을 코드가 맞댄다(AI 0회).
       생산하는 곳에 출장 간 분은 '없는 분' 이 아니라 '현장에 계신 분' 이다. 맡은 일은 글에 제품 이름·번호가 적힌 그분 메일에서만 고른다(메일에 붙은 프로젝트 표시는 틀린 것이 있다) */
    var SITE9 = /VINA|비나|베트남|Vietnam/i;
    function pawaQ(q) {
        q = String(q || ''); if (q.length > 60 || !/생산/.test(q) || /메일|써\s*줘|작성|초안|답|회신|문제|이슈|[:：]|#G/.test(q)) return false; if (!/누가|누구|사람|분들?(이|은|\s)|동료|담당/.test(q)) return false;
        return /자리\S{0,2}\s*비|비우|비워|출장|휴가|연차|부재|없(어|는|나|을|지|냐)|안\s*계/.test(q) || (/비나|현장|베트남/.test(q) && /(있|가|계)\S{0,3}\s*[?？]?$/.test(q));
    }
    /** 일정표 한 줄의 생산 날짜들 — "1/6~7", "90대 먼저 1/6~7, 180대 이어서 1/14~15". 옛 일정표의 줄(old)은 날짜로 안 본다 */
    function pawaDays(r, now) {
        if (!r || r.old) return []; var O = [], re = /(\d{1,2})\/(\d{1,2})(?:\s*~\s*(?:(\d{1,2})\/)?(\d{1,2}))?/g, m, s = /\d\/\d/.test(r.note || '') && /대\s*(먼저|이어서|잔량)/.test(r.note) ? r.note : r.prod || '', y = new Date(r.t || now).getFullYear(), t0 = new Date(now); t0.setHours(0, 0, 0, 0);
        while ((m = re.exec(s))) { var a = new Date(y, m[1] - 1, +m[2]); if (a - (r.t || now) < -200 * DAY) a.setFullYear(y + 1); var b = m[4] ? new Date(a.getFullYear(), (m[3] || m[1]) - 1, +m[4]) : new Date(a); if (b < a) b.setFullYear(b.getFullYear() + 1); if (+b >= +t0) O.push({ a: +a, b: +b }); }
        return O.sort(function (x, z) { return x.a - z.a; });
    }
    function pawaRg(o) { return md(o.a) + (o.b > o.a ? '~' + (new Date(o.a).getMonth() === new Date(o.b).getMonth() ? new Date(o.b).getDate() : md(o.b)) : ''); }
    /** P=[{no,name,D}] 생산, A=부재 글, 같은 분의 겹치는 글은 나중 것만. 자리를 비우는 분(out)과 현장에 계신 분(site) */
    function pawaCut(P9, A, my) {
        A = (A || []).filter(function (x) { return x.e !== my && !A.some(function (y) { return y !== x && y.e === x.e && y.t > x.t && y.a <= x.b && y.b >= x.a; }); }); var O = [];
        A.forEach(function (x) { var on9 = [], miss = []; P9.forEach(function (p) { p.D.forEach(function (d) { (d.a <= x.b && d.b >= x.a ? on9 : miss).push({ no: p.no, a: d.a, b: d.b }); }); }); if (on9.length) O.push({ e: x.e, nm: x.nm, x: x, hit: on9, late: miss.filter(function (z) { return z.a > x.b; }), site: SITE9.test(x.s || '') && /출장/.test((x.w || '') + (x.s || '')) && !P9.every(function (p) { return p.home; }) }); });
        return O;
    }
    function pawaSay(P9, L, E, lb, un, back, vn) {
        var out = L.filter(function (o) { return !o.site; }), site = L.filter(function (o) { return o.site; }), nn = function (Z) { return Z.map(function (o) { return o.nm + ' 님'; }).join(', '); };
        var one = function (o) {
            var x = o.x; return '- **' + o.nm + ' 님** ' + pawaRg(x) + ' ' + x.w + (o.site ? '' : ' — ' + o.hit.map(function (h) { return h.no + ' ' + pawaRg(h); }).join(', ') + ' 생산과 겹칩니다') + (o.site && o.late.length ? ' — ' + o.late.map(function (h) { return h.no + ' ' + pawaRg(h); }).join(', ') + ' 생산은 돌아오신 뒤입니다' : '')
                + (o.W.length ? o.W.map(function (w) { return '\n   - 이 제품으로 쓴 최근 메일: ' + md(w.t) + ' "' + cut(String(w.sj).replace(/^((re|e|fw|fwd|回复|회신|전달)\s*[:：]\s*)+/i, ''), 80) + '"'; }).join('') : '\n   - 이 제품으로 최근에 쓴 메일은 못 찾았습니다')
                + (o.S || []).slice(0, 1).map(function (s) { return '\n   - 대신 물을 분: ' + s.who + ' 님 — ' + md(s.t) + ' 메일 "' + cut(s.s, 130) + '"'; }).join('') + (o.R ? '\n   - 나에게 맡긴 일이 있습니다("' + o.nm + ' 님 출장 동안 내가 챙길 거")' : '');
        };
        var h1 = '생산과 겹치게 자리를 비우는 분은 ' + (out.length ? out.length + '명입니다: ' + nn(out) : '찾지 못했습니다'), h2 = site.length || vn ? '생산하는 곳에 출장 가 계신 분은 ' + (site.length ? site.length + '명입니다: ' + nn(site) : '찾지 못했습니다') : '';
        return '🏭 **' + lb + ' ' + (vn ? h2.replace(/^/, '생산 때 ') : h1) + '**' + (vn ? '\n' + h1 : h2 ? '\n' + h2 : '') + (back && back.length ? '\n' + back.map(function (z) { return z.nm + ' 님(' + z.job + ' 담당)은 ' + pawaRg(z.x) + ' ' + z.x.w + '이라 ' + z.no + ' 생산(' + md(z.d) + ') ' + z.gap + '일 전에 돌아오십니다'; }).join('\n') : '') + '\n\n**생산**\n' + P9.map(function (p) { return '- ' + p.no + (p.name ? ' ' + p.name : '') + ' ' + (p.D.length ? p.D.map(pawaRg).join(', ') + (p.home ? ' (본사)' : '') : '날짜가 아직 없습니다'); }).join('\n')
            + (out.length ? '\n\n**자리를 비우는 분**\n' + out.map(one).join('\n') : '') + (site.length ? '\n\n**현장에 계신 분** (생산하는 곳으로 출장)\n' + site.map(one).join('\n') : '')
            + (E && E.length ? '\n\n**생산 전에 끝나야 할 결재**\n' + E.map(function (e) { return '- ' + e.no + ' 지금 ' + e.turn.map(function (n) { return n + ' 님'; }).join(', ') + ' 차례' + (e.off.length ? ' — ⚠️ ' + e.off.join(', ') : ' — 자리를 비운다는 글은 못 찾았습니다'); }).join('\n') : '')
            + '\n\n' + (un ? un + '\n' : '') + '메일에 본인이 적은 기간과 생산 일정 메일을 맞댔습니다. 글로 안 알린 휴가와 비나 쪽 분들의 휴가는 앱이 모릅니다.';
    }
    async function pawa(q0) {
        var q = normQ9(q0), now = Date.now(); push('user', q0); var b = push('ai', '🏭 생산일과 부재 기간을 맞대는 중…', { pending: true }), t = '';
        try {
            var got = await Promise.all([gather(function () { }), window._qaPlanTbl9(), window._qaAwayBook9(true)]), G = got[0], R = (got[1] || {}).R || {}, own = myNos(G), ask = (q.match(/(?:^|\D)(5\d{5})(?!\d)/g) || []).map(function (z) { return z.slice(-6); }), wd = (q.match(/[A-Za-z]{4,}/g) || []).map(function (z) { return z.toUpperCase(); }), wk = null, mw = /(\d{1,2})\s*월\s*첫\s*(?:번째\s*)?주/.exec(q);
            var nos = Object.keys(R).filter(function (n) { return ask.length ? ask.indexOf(n) >= 0 : wd.length ? wd.some(function (w) { return ((own[n] || '') + ' ' + (R[n].name || '')).toUpperCase().indexOf(w) >= 0; }) : !!own[n]; });
            if (mw) { var f = new Date(now); f = new Date(f.getFullYear() + (+mw[1] - 1 < f.getMonth() - 6 ? 1 : 0), mw[1] - 1, 1); while (off9(+f)) f.setDate(f.getDate() + 1); var mo = +f - ((f.getDay() + 6) % 7) * DAY; wk = { a: mo, b: mo + 6 * DAY, n: mw[1] + '월 첫 근무 주' }; } else if (/(이번|다음|다다음)\s*주/.test(q)) wk = coverRange(q, now);
            var P9 = nos.map(function (n) { return { no: n, name: R[n].name || '', f: own[n] || '', D: pawaDays(R[n], now), home: /본사/.test(R[n].note || '') }; }), und = P9.filter(function (p) { return !p.D.length; }), un = '';
            if (wk) P9.forEach(function (p) { p.D = p.D.filter(function (d) { return d.a <= wk.b && d.b >= wk.a; }); });
            P9 = P9.filter(function (p) { return p.D.length; }).sort(function (x, y) { return x.D[0].a - y.D[0].a; }); if (und.length && !wk) { var pd9 = und.filter(function (p) { return pawaDays(R[p.no], now - 45 * DAY).length; }), nd9 = und.filter(function (p) { return pd9.indexOf(p) < 0; }), nj = function (L) { return L.map(function (p) { return p.no; }).join(', '); }; un = [pd9.length ? nj(pd9) + ' 은(는) 일정에 적힌 생산 날짜가 지나 뺐습니다.' : '', nd9.length ? nj(nd9) + ' 은(는) 새 일정에 생산 날짜가 없어 뺐습니다.' : ''].filter(Boolean).join(' '); }
            var lb = [ask.length ? ask.join(', ') : wd.length ? wd.join(' ').toLowerCase().replace(/\b[a-z]/g, function (z) { return z.toUpperCase(); }) : '내 제품', wk ? wk.n + '(' + pawaRg(wk) + ')' : ''].filter(Boolean).join(' ');
            if (!P9.length) t = '🏭 ' + lb + ' 의 앞으로 생산 날짜를 일정 메일에서 찾지 못해 부재와 맞대지 못했습니다.' + (un ? ' ' + un : '');
            else {
                var A = (got[2] || []).map(function (x) { return Object.assign({}, x, { nm: bookName(x.e) || x.n }); }), L = pawaCut(P9, A, G.id + '@kortek.co.kr'), lo = P9[0].D[0].a, hi = Math.max.apply(null, [].concat.apply([], P9.map(function (p) { return p.D.map(function (d) { return d.b; }); }))), C = coverOf(G, { a: lo, b: hi }, now), M = [].concat.apply([], Object.keys(G.T).map(function (k) { return G.T[k]; }));
                var W = P9.map(function (p) { return p.no; }); P9.forEach(function (p) { var w = p.f && befWord(p.f).replace(/\d+$/, ''); if (w && w.length > 3 && W.indexOf(w) < 0 && p.f.toLowerCase().split('_')[0].indexOf(w) < 0) W.push(w); }); wd.forEach(function (w) { if (W.indexOf(w.toLowerCase()) < 0) W.push(w.toLowerCase()); });
                L.forEach(function (o) {
                    var K = {}; o.W = M.filter(function (x) { if (x.mine || now - x.t > 45 * DAY || emails(x.se)[0] !== o.e) return false; var z = (x.sj + ' ' + x.b).toLowerCase(); return W.some(function (w) { return z.indexOf(w) >= 0; }); }).sort(function (x, y) { return y.t - x.t; }).filter(function (x) { var k = key(x.sj); return !K[k] && (K[k] = 1); }).slice(0, 2);
                    var c = C.filter(function (z) { return z.e === o.e; })[0]; o.R = !!(c && c.R.length); o.S = (c ? c.S : []).map(function (s) { return { who: s.who, t: s.x.t, s: (String(s.x.b).split(/\n+|(?<=[.!?。])\s+/).filter(function (l) { return l.indexOf(s.who) >= 0; })[0] || '').trim() }; }).filter(function (s) { return s.s; });
                });
                var r = await todo({ max: 80, ms: 60000 }), E = [], sE = {}; ((r && r.items) || []).forEach(function (i) { if (!i.ecos || !P9.some(function (p) { return i.line.indexOf(p.no) >= 0 || i.short.indexOf(p.no) >= 0; })) return; i.ecos.forEach(function (e) { if (sE[e.no]) return; sE[e.no] = 1; E.push({ no: e.no, turn: e.turn || [], off: (e.turn || []).map(function (n) { var z = A.filter(function (x) { return x.nm === n && x.b >= t00() && x.a <= lo; })[0]; return z ? n + ' 님 ' + pawaRg(z) + ' ' + z.w : ''; }).filter(Boolean) }); }); });
                // 겹치지는 않아도 그 제품 담당자가 생산 열흘 안쪽에 돌아오면 준비할 날이 짧다
                var back = [], sb = {}; P9.forEach(function (p) { var s = G.S.filter(function (z) { return String(z.file).replace(/\.json$/, '') === p.f; })[0], m = (s && s.meta) || {}; Object.keys(m).forEach(function (k) { if (!/담당자$/.test(k) || k === '프로젝트담당자') return; String(m[k] || '').split(/\s*[,.]\s*/).forEach(function (n) { var x = n && A.filter(function (z) { return z.nm === n && z.b >= t00() && z.b < p.D[0].a; }).sort(function (y, z) { return z.b - y.b; })[0], g = x && Math.round((p.D[0].a - x.b) / DAY); if (x && g <= 10 && !sb[n] && !L.some(function (o) { return o.nm === n; })) { sb[n] = 1; back.push({ nm: n, job: k.replace(/담당자$/, ''), x: x, no: p.no, d: p.D[0].a, gap: g }); } }); }); });
                t = pawaSay(P9, L, E, lb, un, back, /비나|현장|베트남/.test(q));
            }
        } catch (e) { t = '⚠️ 맞대지 못했습니다 — ' + String(e && e.message || e).slice(0, 120); }
        var i = window._ganttQaHistory.indexOf(b); if (i >= 0) window._ganttQaHistory.splice(i, 1); say(t); return true;
    }
    /* 🧾 "전표 처리해줘" (B-415, 2026-12-30) — 부탁한 분의 일이라고 하거나 할 수 없다고만 했다. 메일·결재 문서함에 이미 있는 것으로 무엇을 누구께 넘기는지까지 적는다(AI 0회).
       앱은 전표를 넣지 않는다. 넣는 화면 이름은 기록에 없으면 모른다고 한다. 카드번호는 어디에도 옮기지 않는다 */
    var VOU9 = /전표\s*처리\s*(를|을)?\s*(요청|부탁|바랍|해\s*주)/;
    function vouQ(q) { q = String(q || ''); return q.length <= 50 && /전표/.test(q) && /처리|넣/.test(q) && (/(줘|주세요|줄래)\s*[?？.!]*\s*$/.test(q) || /해야|할\s*(거|것|일)|어떻게|남은|뭐/.test(q)) && !/언제|며칠|메일|회신|답장|안내|#G|[:：]|\d{6}/.test(q); }
    /** 나에게 온 전표 부탁 — 같은 제목은 가장 늦은 것만. 그 뒤 비용을 모으는 분께 같은 건으로 보낸 내 글이 있으면 sent 에 */
    function vouList(M, me, man, now) {
        var K = {}; M.filter(function (x) { return !x.mine && now - x.t < 75 * DAY && VOU9.test(own(x.b)) && emails(x.to).some(function (e) { return e.split('@')[0] === me; }); }).sort(function (a, b) { return a.t - b.t; }).forEach(function (x) { K[key(x.sj)] = x; });
        return Object.keys(K).map(function (k) { var x = K[k]; return { x: x, sent: M.filter(function (y) { return y.mine && y.t > x.t && (key(y.sj) === k || y.b.indexOf(cut(vouName(x.sj), 20).replace(/…$/, '')) >= 0) && (!man || emails(y.to + ',' + y.cc).indexOf(man) >= 0 || emails(y.to).indexOf(emails(x.se)[0]) >= 0); }).pop() || null }; }).sort(function (a, b) { return a.x.t - b.x.t; });
    }
    function vouName(sj) { return String(sj || '').replace(/^((re|fw|fwd|회신|전달)\s*[:：]\s*)+/i, '').replace(/^\[[^\]]*\]\s*/, '').replace(/\s*(구매\s*)?품의(의|서)?\s*(건|件)\s*$/, '').trim(); }
    /** 품의서 글에서 금액·사는 곳·까닭 — 적힌 대로 */
    function vouDoc(tx) {
        tx = String(tx || '').replace(/\s+/g, ' '); var g = function (re) { return ((re.exec(tx) || [])[1] || '').trim(); }, a = g(/품의\s*금액\s*[:：]\s*([^\n]{2,60}?)(?=\s*(?:-\s|\d\.\s|$))/);
        return { won: a.replace(/^[\\₩￦]\s*/, '').replace(/^([\d,]+)/, '$1원').replace(/원\s*원/, '원'), at: g(/구매\s*(?:사이트|처)\s*[:：-]\s*([^(\d]{2,20}?)(?=\s*(?:\(|\d\.|$))/), why: cut(g(/품의\s*사유\s*[:：]\s*(.{4,90}?)(?=\s*\d\.\s|$)/), 70), pj: g(/프로젝트\s*코드\s*[:：]?\s*(G\d{2}[0-9A-Z]{4,6})/) };
    }
    /** 보내실 글 — [비용을 모으는 분께 지금, 부탁한 분께 처리가 끝난 뒤]. 모르는 칸은 빈칸 */
    function vouMail(z, o, now) {
        var x = z.x, d = z.doc || {}, w = bookName(emails(x.se)[0]) || x.w, nm = vouName(x.sj), man = o.man, mo = new Date(x.t).getMonth() + 1, late = mo !== new Date(now).getMonth() + 1 ? mo + '월 ' : '', end = o.co && o.co + DAY > now ? '회사 마감 ' + md(o.co) + ' 전에 넣을 수 있는지' : '이번 달에 넣을 수 있는지', A = [];
        if (man) A.push('✉️ **' + man + ' 님께 지금 보내실 글** (보내지 않았습니다)\n받는 분: ' + man + ' · 참조: ' + w + '\n제목: [비용 처리] ' + nm + '\n\n안녕하십니까 ' + (o.my || '') + ' 입니다.\n' + hon(man) + ' !\n구매가 끝난 건의 ' + late + '비용 처리 부탁드립니다.\n- 건명: ' + nm + (z.no ? '\n- 품의서: ' + z.no + ' (첨부)' : '') + '\n- 금액: [영수증 금액]\n- 프로젝트 코드: ' + (d.pj || '[직접 채우기]') + '\n- 목적: [직접 채우기]' + (o.dep && o.dep + DAY <= now ? '\n부서 마감(' + md(o.dep) + ')이 지났습니다. ' + end + ' 알려 주시기 바랍니다.' : late ? '\n' + end + ' 알려 주시기 바랍니다.' : '') + '\n수고하십시요.');
        A.push('✉️ **' + w + ' 님께, 처리가 끝난 뒤에 보내실 글** (보내지 않았습니다)\n안녕하십니까 ' + (o.my || '') + ' 입니다.\n' + hon(w) + ' !\n요청하신 ' + nm + ' 건은 [처리된 날]에 처리되었습니다. 확인 부탁드립니다.\n수고하십시요.'); return A;
    }
    // "전표 회신 메일 써줘" — 바로 앞이 전표 답일 때만. 앞 답이 없으면 예전 길(js/109)
    var VOUP9 = null;
    function vouOn(q) { q = String(q || ''); return !!(VOUP9 && VOUP9.L.length && Date.now() - VOUP9.at < 18e5 && (window._ganttQaHistory || []).slice(-1)[0] === VOUP9.msg && q.length <= 45 && /메일|회신|답장|보낼\s*글/.test(q) && /써|작성|만들|보여|줘/.test(q) && !/#G|\d{6}|안\s*(준|한)|온\s*메일/.test(q) && (/전표|비용|회신|답장|보낼\s*글/.test(q) || VOUP9.N.some(function (n) { return q.indexOf(n) >= 0; }))); }
    function vouGo(q) {
        var P0 = VOUP9, now = Date.now(), man = P0.o.man, W = P0.L.map(function (z) { return bookName(emails(z.x.se)[0]) || z.x.w; }), one = man && (q.indexOf(man) >= 0 || (/비용/.test(q) && !/회신|답장/.test(q))) ? 0 : /회신|답장/.test(q) || W.some(function (n) { return q.indexOf(n) >= 0; }) ? 1 : -1;
        push('user', q); say(P0.L.map(function (z) { var A = vouMail(z, P0.o, now); return one < 0 || A.length < 2 ? A.join('\n\n') : A[one]; }).join('\n\n---\n\n') + (one === 1 && man ? '\n\n아직 처리 전이면 ' + man + ' 님께 먼저 보내세요. "' + man + ' 님께 보낼 메일 보여줘" 라고 하시면 그 글을 보여 드립니다.' : '') + '\n\n메일이 나가지는 않습니다. 복사해서 쓰세요.'); VOUP9 = Object.assign({}, P0, { msg: SAID }); return true;
    }
    function vouSay(L, o, now) {
        var t9 = function (d) { return d ? md(d) + (d + DAY <= now ? ' 지남' : ' 까지') : ''; }, wait = L.filter(function (z) { return !z.sent; }), end = [o.dep ? '부서 비용 마감 ' + t9(o.dep) : '', o.co ? '회사 전체 마감 ' + t9(o.co) : ''].filter(Boolean).join(', '), man = o.man;
        if (!L.length) return '🧾 나에게 온 전표 처리 부탁을 최근 75일 메일에서 찾지 못했습니다' + (o.nm ? ' (' + o.nm + ' 님)' : '') + '. 다른 말로 적었거나 말로 부탁받은 것은 모릅니다.';
        if (!wait.length) return '🧾 **전표 처리 부탁 ' + L.length + '건은 모두 그 뒤에 보내신 글이 있습니다**\n\n' + L.map(function (z) { return '- ' + vouName(z.x.sj) + ' — ' + md(z.sent.t) + ' 에 보내심'; }).join('\n') + '\n\n전표가 실제로 들어갔는지는 앱이 모릅니다.';
        return '🧾 **전표 처리 ' + wait.length + '건 — 넘길 내용과 보내실 글까지 적었습니다' + (end ? ' (' + end + ')' : '') + '**\n앱은 전표를 넣지 않습니다. ' + (man ? '메일 기록으로는 **' + man + ' 님**께 넘기시는 것으로 보입니다' + (o.how ? '(' + o.how + ')' : '') + '. 직접 보내 주세요.' : '넣는 곳이나 넘길 분이 적힌 메일은 찾지 못했습니다.') + wait.map(function (z, i) {
            var x = z.x, d = z.doc || {}, w = bookName(emails(x.se)[0]) || x.w, nm = vouName(x.sj);
            return '\n\n**' + (i + 1) + '. ' + nm + '**\n- 부탁한 분: ' + w + ' 님, ' + md(x.t) + ' 메일' + (man && z.cc ? ' (참조 ' + man + ' 님)' : '') + ' "' + cut(x.sj, 80) + '"' + (z.no ? '\n- 품의서: ' + z.no + (d.won ? ' · 품의 금액 ' + d.won : '') + (d.at ? ' · ' + d.at : '') + ' (결재 ' + z.st + ')' : '\n- 품의서는 결재 문서함에서 찾지 못했습니다') + '\n- 챙기실 것: 품의서, 영수증이나 계산서(실제로 낸 금액 확인), 프로젝트 코드' + (d.pj ? ' ' + d.pj : ' — 품의서에 없습니다')
                + '\n\n' + vouMail(z, o, now).join('\n\n');
        }).join('') + (L.length > wait.length ? '\n\n그 밖에 ' + (L.length - wait.length) + '건은 이미 보내신 글이 있어 뺐습니다.' : '') + '\n\n전표를 넣는 화면 이름은 메일에서 찾지 못해 모릅니다. 이미 넘기셨거나 말로 하신 것은 앱이 모릅니다. 카드번호는 옮기지 않았습니다.';
    }
    async function vou(q) {
        push('user', q); var b = push('ai', '🧾 전표 부탁과 품의서를 찾는 중…', { pending: true }), t = '';
        try {
            var now = Date.now(), G = await gather(function () { }), M = [].concat.apply([], Object.keys(G.T).map(function (k) { return G.T[k]; })), nm = bookOf().filter(function (a) { return a.name !== a.dept && a.name.length > 1 && a.name !== G.my && String(q).indexOf(a.name) >= 0; }).map(function (a) { return a.name; })[0] || '', man = costMan(G, now), mE = man ? mailOf(G, man) : '', co = costCo(G, now), cl = null;
            var L = vouList(M, G.id, mE, now).filter(function (z) { return !nm || (bookName(emails(z.x.se)[0]) || z.x.w) === nm; }), D = []; try { D = await (G.dl || docList()); } catch (e) { D = []; }
            var f9 = L.filter(function (z) { return !z.sent; })[0], e9 = f9 ? new Date(f9.x.t) : null; if (e9) cl = costClose(G, Math.min(now, +new Date(e9.getFullYear(), e9.getMonth() + 1, 0, 23)));   // 달이 바뀌어도 그 비용이 난 달의 부서 마감을 본다
            await Promise.all(L.map(async function (z) {
                z.cc = !!mE && emails(z.x.cc).indexOf(mE) >= 0; var k = vouName(z.x.sj), d = D.filter(function (y) { return vouName(y.title) === k; })[0]; if (!d) return; z.no = d.docNum || ''; z.st = d.status || '';
                try { var j = await (await fetch('http://127.0.0.1:5000/gw/approval/body-html?docId=' + d.id)).json(); if (j && j.ok) { var e = new DOMParser().parseFromString(j.html || '', 'text/html'); e.querySelectorAll('script,style').forEach(function (s) { s.remove(); }); z.doc = vouDoc(e.body.textContent); } } catch (e) { }
            }));
            var old = mE ? M.filter(function (y) { return y.mine && /(계산서|품의서|영수증|비용)\S*\s*처리\s*부탁/.test(own(y.b)) && (own(y.b).indexOf(man) >= 0 || emails(y.to).indexOf(mE) >= 0); }).sort(function (a, c) { return c.t - a.t; })[0] : null;
            var o9 = { my: G.my, man: man, dep: cl ? +cl.d : 0, co: co ? +co.d : 0, nm: nm, how: old ? md(old.t) + ' 에도 이렇게 부탁하셨습니다' : '' }; t = vouSay(L, o9, now); VOUP9 = { at: now, L: L.filter(function (z) { return !z.sent; }), o: o9, N: L.map(function (z) { return bookName(emails(z.x.se)[0]) || z.x.w; }).concat(man || []) };
        } catch (e) { t = '⚠️ 메일과 결재 문서함을 읽지 못했습니다 — ' + String(e && e.message || e).slice(0, 120); }
        var i = window._ganttQaHistory.indexOf(b); if (i >= 0) window._ganttQaHistory.splice(i, 1); say(t); if (VOUP9) VOUP9.msg = SAID; return true;
    }
    function memoQ(q) {
        q = String(q || ''); var cmd = function (s) { if (s.length > 60) return ''; for (var i = 0; i < MEMOC9.length; i++) if (MEMOC9[i][1].test(s) && /줘|주세요|줄래|뽑|정리|써|만들|뭐|알려/.test(s)) return MEMOC9[i][0]; return ''; };
        var L = q.split('\n').map(function (s) { return s.trim(); }).filter(Boolean); if (L.length >= 5) { var e = cmd(L[L.length - 1]), f = e ? '' : cmd(L[0]), B = e ? L.slice(0, -1) : L.slice(1); return (e || f) && ((e || f) === 'me' || /회의|미팅|메모|통화|모임/.test(q)) && !/^\s*(from|sent|to|subject|보낸\s*(사람|날짜)|받는\s*사람|발신|수신|제목)\s*[:：]/im.test(q) && !/#G\d|안녕하(세요|십니까)/.test(q) ? { cmd: e || f, L: B } : null; }
        var z = (window._ganttQaHistory || []).slice(-1)[0]; if (L.length !== 1 || !MEMO9 || z !== MEMO9.msg || Date.now() - MEMO9.at > 18e5 || /답장|결재|JIRA|프로젝트|오늘|어제|지난|이번\s*주/i.test(q)) return null; var c = cmd(q); return c ? { cmd: c } : null;
    }
    function off9(t) { var d = new Date(t).getDay(); return d === 0 || d === 6 || !!(window.isHoliday && window.isHoliday(ymd9(t))); }
    function wd9(t) { return md(t) + '(' + '일월화수목금토'.charAt(new Date(t).getDay()) + ')'; }
    function hol9(t) { var d = new Date(t).getDay(); return d === 0 || d === 6 ? '' : HOLN9[ymd9(t).slice(5)] || '공휴일'; }
    /** 순수 함수 — 메모 한 줄의 날짜 말. base 는 회의한 날. { t, s: '1/1(금)', rel: 상대 말, off, bad } */
    function memoDate(s, base) {
        s = String(s || ''); var b = new Date(base); b.setHours(0, 0, 0, 0); var D = function (n) { return +new Date(b.getFullYear(), b.getMonth(), b.getDate() + n); }, W = '일월화수목금토', dw = b.getDay(), mon = -((dw + 6) % 7), t = 0, rel = 1, bad = '', m;
        if ((m = /(?:^|[^\d.])(\d{1,2})\s*(?:\/|월\s*)(\d{1,2})(?!\d|\s*[%개장봉])(?:일)?\s*\(?([월화수목금토일](?![가-힣]))?/.exec(s)) && +m[1] >= 1 && +m[1] <= 12 && +m[2] <= 31 && +m[2]) { var y = b.getFullYear(), x = new Date(y, m[1] - 1, +m[2]); if (x - b < -120 * DAY) x = new Date(y + 1, m[1] - 1, +m[2]); t = +x; rel = 0; if (m[3] && W.charAt(x.getDay()) !== m[3]) bad = md(t) + ' 은 ' + W.charAt(x.getDay()) + '요일입니다(메모에는 ' + m[3] + ')'; }
        else if ((m = /(?:^|[^\d.~\/월-])\s*(\d{1,2})일(?=\s*(?:까지|에|날|부터|전까지|오전|오후|저녁|아침|[,()]|[월화수목금토일]요일)|\s*$)/.exec(s)) && +m[1] && +m[1] < 32 && (+m[1] > 7 || !/일\s*$/.test(m[0] + s.slice(m.index + m[0].length)))) {   // 달을 안 적은 날 — 지났으면 다음 달. 끝에 홀로 적힌 "3일" 은 걸리는 날수일 수 있어 안 본다
            var nx = /다음\s*달|내달/.test(s) ? 1 : +m[1] < b.getDate() ? 1 : 0, z9 = new Date(b.getFullYear(), b.getMonth() + nx, +m[1]); if (z9.getDate() !== +m[1]) return null; t = +z9; }
        else if ((m = /(다다음|다음|담|이번|차)\s*주\s*(?:의\s*)?([월화수목금토일])요일/.exec(s)) || (m = /()([월화수목금토일])요일/.exec(s))) { var i = (W.indexOf(m[2]) + 6) % 7, k = m[1] === '다다음' ? 14 : /다음|담|차/.test(m[1]) ? 7 : 0; t = D(mon + i + k); if (!m[1] && t <= +b) t = D(mon + i + 7); }
        else if ((m = /(다다음|다음|담|이번|차)\s*주|금주/.exec(s))) { var wk = 1, f0 = m[1] === '다다음' ? 18 : /다음|담|차/.test(m[1] || '') ? 11 : 4; for (var f1 = f0; f1 > f0 - 4 && off9(D(f1 + mon)); ) f1--; t = D(mon + f1); if (f1 < f0) wk = 2; }   // 주 단위 기한은 그 주의 마지막 근무일
        else if (/모레/.test(s)) t = D(2); else if (/내일|명일/.test(s)) t = D(1); else if (/오늘|금일/.test(s)) t = D(0);
        else if (/(이번\s*달|월)\s*말/.test(s)) t = +new Date(b.getFullYear(), b.getMonth() + 1, 0); else if (/다음\s*달\s*말/.test(s)) t = +new Date(b.getFullYear(), b.getMonth() + 2, 0); if (!t) return null;
        var o = { t: t, s: wd9(t), rel: rel, bad: bad, off: off9(t) }; if (wk === 2) o.last = 1; if (wk) o.wk = 1; if (o.off) o.s = o.s.replace(')', (hol9(t) ? ', ' + hol9(t) : '') + ')'); if (o.off) { var p = t; for (var j = 0; j < 15 && off9(p); j++) p = +new Date(new Date(p).getFullYear(), new Date(p).getMonth(), new Date(p).getDate() - 1); o.prev = wd9(p); o.past = p < +b; } return o;
    }
    /** 한 줄에 이어 쓴 일을 사람 앞에서 자른다 — 참석자 이름과 "나" 만 본다("결과는" 같은 말에서 자르지 않게). 나머지는 AI 가 나눈 것을 맞대 본다 */
    function memoNames(L) {
        var N = {}; L.forEach(function (s) { if (/^참석/.test(s)) s.replace(/^참석\S*/, '').split(/[,、·\/\s]+/).forEach(function (w) { w = w.replace(/(님|책임|매니저|선임|팀장)$/, ''); if (/^[가-힣]{2,4}$/.test(w)) N[w] = 1; }); var m = /^([가-힣]{2,4})\s*[-:]\s/.exec(s); if (m) N[m[1]] = 1; }); return Object.keys(N);
    }
    function memoCut(L) {
        var re = new RegExp('(?:([고며])|[,.;])\\s+(?=(?:나는|내가|제가|저는' + memoNames(L).map(function (n) { return '|' + n + '[은는이가]'; }).join('') + ')\\s)', 'g'); return [].concat.apply([], L.map(function (s) { return /^참석/.test(s) ? [s] : s.replace(re, '$1\n').split('\n').map(function (z) { return z.trim(); }).filter(Boolean); }));
    }
    /** AI 가 한 줄을 여럿으로 나눴으면 그 자리에서 자른다. 줄의 글자는 하나도 버리지 않는다. 못 믿으면 null */
    function memoSeg(s, A) {
        var P = [], at = 0; for (var i = 0; i < A.length; i++) { var z = String(A[i].s || '').trim(), k = z.length > 2 ? s.indexOf(z, at) : -1; if (k < 0) return null; P.push(i ? k : 0); at = k + z.length; }
        var R = P.map(function (k, j) { return s.slice(k, P[j + 1]).replace(/^[\s,.;]+|[\s,;]+$/g, ''); }); return R.every(function (z) { return z.length > 3; }) ? R : null;
    }
    /** AI 없이 낱말로 가르기 — AI 를 못 부를 때 */
    function memoGuess(L) { return L.map(function (s, i) { var k = i === 0 && s.length < 30 && !/까지|하기/.test(s) ? 'X' : /^참석/.test(s) ? 'P' : /보류|아직|안\s*정|미정|확정은?\s*아|둘\s*중|중\s*하나|누가\s*(하지|해)?\s*\?/.test(s) ? 'O' : /다음\s*회의|휴가|출장/.test(s) ? 'S' : /까지|하기$|기로$|보내|나는|내가|제가/.test(s) && !/기로\s*함|확인했/.test(s) ? 'T' : /기로\s*(함|했)|으로\s*(함|감)|확인했/.test(s) ? 'D' : 'R'; return { n: i + 1, k: k, who: [] }; }); }
    var MEMOSYS9 = '회의 메모의 줄을 가른다. 줄마다 번호가 있다. JSON 배열만 답한다: [{"n":줄번호,"k":"갈래","who":["이름"],"t":"할 일"}]\n갈래: X 회의 이름·날짜, P 참석자, D 정한 것, T 누가 할 일, O 정하지 못했거나 보류한 것, S 다음 회의·점검·휴가 같은 일정, R 그 밖의 이야기.\n모든 줄을 한 번씩 넣는다. 맡은 사람이 안 적힌 일도 T 로 하고 who 는 빈 배열. 누가 할지 묻고 끝났거나 보류한 것은 O.\nwho 는 T 에만: 그 일을 할 사람. 메모를 쓴 사람(나는, 내가)은 "나". 넘겨받을 사람이나 부탁한 사람은 넣지 않는다.\nt 도 T 에만: 그 줄에 있는 낱말만 써서 끊긴 말을 잇는다. 사람 이름과 날짜 말은 뺀다. 줄에 없는 까닭, 결과, 사물을 더하지 않는다.\n한 줄에 다른 일이 둘 이상이면(사람이 다르거나, 날짜가 다르거나, 하나는 할 일이고 하나는 못 정한 것이면) 같은 n 으로 여러 개 적는다. 그때만 "s" 를 더해 그 일이 적힌 부분을 줄에서 글자 그대로 옮긴다.';
    /** 순수 함수 — AI 의 답을 메모와 맞댄다. 줄에 없는 말이 있으면 메모 줄을 그대로 쓴다 */
    function memoFix(L, A, my) {
        var by = {}, gv = String(my || '').slice(1), ME = new RegExp('(^|\\s)(나는|내가|제가|저는|나|저)(?=\\s|$|[:,.-])' + (gv.length > 1 ? '|' + gv : '')); (Array.isArray(A) ? A : []).forEach(function (o) { if (o && L[o.n - 1] !== undefined) (by[o.n] = by[o.n] || []).push(o); }); var G9 = memoGuess(L), N9 = memoNames(L);
        return [].concat.apply([], L.map(function (s, i) {
            var Z = by[i + 1] || [], sg = Z.length > 1 ? memoSeg(s, Z) : null; if (!sg) return [one(s, i, Z[0], s)]; var K = sg.map(function (z, j) { return one(z, i, Z[j], s); });
            var dn = K.filter(function (o) { return memoDate(o.s, Date.now()); }).length; return dn && dn < K.length && K.every(function (o) { return o.k === 'T' && o.who.join() === K[0].who.join(); }) ? [one(s, i, { k: 'T', who: Z[0].who }, s)] : K;   // 한 분의 일 여럿에 날짜가 하나면 어느 것의 날짜인지 모른다 → 안 나눈다
        }));
        function one(s, i, a, all) {
            var o = a || (Array.isArray(A) && A.length ? { k: 'R' } : G9[i]), k = /^[XPDTOSR]$/.test(o.k) ? o.k : 'R', who = (o.who || []).map(String).filter(function (w) { return w === '나' ? ME.test(s) || (s !== all && ME.test(all)) : w.length > 1 && (s.indexOf(w) >= 0 || all.indexOf(w) >= 0); }).map(function (w) { return gv.length > 1 && w.indexOf(gv) >= 0 ? '나' : w; }).filter(function (w, j, a) { return a.indexOf(w) === j; });
            if (k === 'T' && !who.length && ME.test(s)) who = ['나']; if (k === 'T' && !who.length) { var h = /^([가-힣]{2,4})\s*(?:[-:]|[은는이가]\s)/.exec(s); if (h && (/^[가-힣]{2,4}\s*[-:]/.test(s) || N9.indexOf(h[1].replace(/[은는이가]$/, '')) >= 0)) who = [h[1].replace(/[은는이가]$/, '')]; }
            var raw = s.replace(/^[-*•·\s]+/, '').replace(/([했됐])고$/, '$1음'), t = String(o.t || '').trim(), low = raw.replace(/\s+/g, ''), okT = t && t.length <= raw.length + 12 && (raw.match(/\d+\s*일\s*(?:걸|동안|간|치|째)/g) || []).every(function (w) { return t.replace(/\s+/g, '').indexOf(w.replace(/\s+/g, '')) >= 0; }) && (t.match(/[가-힣A-Za-z]{2,}|\d+/g) || []).every(function (w) { return low.indexOf(/^\d/.test(w) ? w : w.slice(0, 2)) >= 0 || /^(하기|하기로|한다|함|진행|결정|미정|보류|필요|있음|없음|것|건)/.test(w); }) && (raw.match(/\d+/g) || []).every(function (w) { return t.indexOf(w) >= 0 || /\d\s*[\/월일:시]|[\/]\s*\d/.test(raw); }) && !/안\s|못|아니|아님/.test(raw.replace(t, '')) && (raw.match(/[가-힣]{2,4}(?=한테|에게|께)/g) || []).every(function (w) { return t.indexOf(w) >= 0; });
            return { n: i + 1, k: k, who: who, s: raw, t: k === 'T' ? memoTrim(okT ? t : raw, who, my) : raw };   // 할 일만 다듬는다 — 다른 갈래는 날짜와 이름이 빠지면 뜻이 달라진다
        }
    }
    /** 할 일 줄에서 앞의 이름과 날짜 말을 뺀다(표에 따로 적으니까). 남는 것이 없으면 그대로 */
    function memoTrim(s, who, my) {
        var t = s.replace(/^(나는|내가|제가|저는|나|저)(?=\s|[:,-])\s*[-:,]?\s*/, ''); who.forEach(function (w) { if (w !== '나') t = t.replace(new RegExp('^' + w + '\\s*([-:,]|[은는이가](?=\\s))?\\s*'), ''); });
        t = t.replace(/\(?\s*(((이번|다음|다다음|담|차)\s*주|금주|이번\s*달|다음\s*달)\s*)?([월화수목금토일]요일|말|오늘|내일|모레|\d{1,2}\s*[\/월]\s*\d{1,2}일?|\d{1,2}일)?\s*(까지|안에|안으로|전까지)\s*\)?/g, function (z) { return /주|달|요일|말|오늘|내일|모레|\d/.test(z) ? ' ' : z; }).replace(/\s+/g, ' ').replace(/^[\s,.-]+|[\s,-]+$/g, '').replace(/\s+하고$/, '').replace(/([가-힣])고$/, function (z, w) { return /[창경신보광권사재참최원]/.test(w) ? z : w + '기'; }); return t.length >= 4 ? t : s;
    }
    function memoWhen(o, base) { var d = memoDate(o.s, base); if (!d) return ''; return d.s + (d.last ? ' 그 주 마지막 근무일' : '') + (d.off && o.k === 'T' ? ' 쉬는 날' + (d.past ? '' : ' (앞 근무일 ' + d.prev + ')') : '') + (d.bad ? ' ⚠️ ' + d.bad : ''); }
    function memoSay(M, cmd, my, now) {
        var I = M.I, by = function (k) { return I.filter(function (o) { return o.k === k; }); }, D = by('D'), T = by('T'), O = by('O'), S = by('S'), R = by('R'), X = by('X'), P = by('P'), c = function (s) { return String(s).replace(/\|/g, '/'); }, ap = function (o) { var w = memoWhen(o, M.base), d = memoDate(o.s, M.base); return o.t + (w && d && (d.rel || d.bad || d.off) && !(d.wk && !/까지|안에|안으로/.test(o.s)) ? ' [' + w + ']' : ''); }, bl = function (h, L) { return L.length ? '\n\n**' + h + '**\n' + L.map(function (o) { return '- ' + ap(o); }).join('\n') : ''; };
        var hol = I.filter(function (o) { if (cmd === 'me' && o.who.indexOf('나') < 0) return false; var d = o.k === 'T' && memoDate(o.s, M.base); return d && d.off; }), ti = X.length ? cut(X[0].s, 50) : '회의', nob = T.filter(function (o) { return !o.who.length; }), foot = '\n\n날짜는 ' + wd9(M.base) + (M.based ? '(메모에 적힌 회의 날)' : '(오늘)') + ' 을 기준으로 셌습니다.' + (hol.length ? ' ⚠️ 쉬는 날로 잡힌 기한이 ' + hol.length + '건 있으니 날짜를 다시 정하세요.' : '');
        if (cmd === 'me') { var L = T.filter(function (o) { return o.who.indexOf('나') >= 0; }); return '📝 **내가 할 일 ' + L.length + '건** — ' + ti + (L.length ? '\n\n' + L.map(function (o, i) { return (i + 1) + '. ' + o.t + ' — **' + (memoWhen(o, M.base) || '기한 없음') + '**' + (o.who.length > 1 ? ' (' + o.who.filter(function (w) { return w !== '나'; }).join(', ') + ' 님과 같이)' : '') + (o.t !== o.s ? '\n   - 메모: "' + o.s + '"' : ''); }).join('\n') : '\n\n메모에서 "나", "내가" 나 내 이름이 적힌 할 일을 찾지 못했습니다.') + (nob.length ? '\n\n맡은 사람이 안 적힌 일: ' + nob.map(function (o) { return '"' + o.s + '"'; }).join(', ') : '') + foot; }
        if (cmd === 'mail') {
            var pv = I.filter(function (o) { return MEMOP9.test(o.s) || !!(window._isPrivMail && window._isPrivMail(o.s, o.s)); }), np = function (o) { return pv.indexOf(o) < 0; }; D = D.filter(np); T = T.filter(np); O = O.filter(np); S = S.filter(np); R = R.filter(np); hol = hol.filter(np);
            var nm = function (w) { return w === '나' ? my || '나' : w; }, to = []; P.forEach(function (o) { (/안\s*(옴|왔|오)|불참|못\s*(옴|왔|오)/.test(o.s) ? '' : o.s).replace(/^[^:：]{0,12}[:：]|^참석\S*/, '').split(/[,、·\/\s]+/).forEach(function (w) { w = w.replace(/(님|책임|매니저|선임|팀장)$/, ''); if (/^[가-힣]{2,4}$/.test(w) && w !== my && (my || '').slice(1) !== w && to.indexOf(w) < 0) to.push(w); }); }); T.forEach(function (o) { o.who.forEach(function (w) { if (w !== '나' && to.indexOf(w) < 0) to.push(w); }); });
            var bm = function (h, L9) { return L9.length ? '\n\n[' + h + ']\n' + L9.join('\n') : ''; }, pl = function (o) { return '- ' + ap(o).replace(/ ⚠️[^\]]*/g, ''); };
            return '✉️ **참석자에게 보낼 글** — 보내지 않았습니다. 복사해서 쓰세요\n\n받는 분: ' + (to.join(', ') || '(메모에 이름이 없습니다)') + '\n제목: [공유] ' + ti + ' 내용 정리\n\n안녕하십니까 ' + (my || '') + ' 입니다.\n' + ti + '에서 나온 내용을 정리해 공유드립니다. 빠지거나 다른 것이 있으면 회신 부탁드립니다.' + bm('정한 것', D.map(pl)) + bm('할 일', T.map(function (o) { return '- ' + (o.who.map(nm).join(', ') || '담당 미정') + ': ' + o.t + ' (' + (memoWhen(o, M.base).replace(/ ⚠️.*$/, '') || '기한 없음') + ')'; })) + bm('정하지 못한 것', O.map(pl)) + bm('일정', S.map(pl)) + '\n\n감사합니다.'
                + '\n\n---\n보내시기 전에: ' + (pv.length ? '개인 이야기로 보이는 ' + pv.length + '줄은 뺐습니다. ' : '') + (R.length ? '이야기만 나온 것 ' + R.length + '줄은 뺐습니다(' + R.slice(0, 3).map(function (o) { return '"' + cut(o.s, 30) + '"'; }).join(', ') + '). ' : '') + (hol.length ? '쉬는 날로 잡힌 기한 ' + hol.length + '건을 먼저 정하세요. ' : '') + D.concat(T, O, S).map(function (o) { return (memoDate(o.s, M.base) || {}).bad; }).filter(Boolean).map(function (z) { return z + '. '; }).join('') + '받는 분 주소는 찾지 않았습니다.';
        }
        return '📝 **' + ti + '** — 정한 것 ' + D.length + ', 할 일 ' + T.length + ', 정하지 못한 것 ' + O.length + (P.length ? '\n\n' + P.map(function (o) { return o.s; }).join(' ') : '') + bl('정한 것', D) + (T.length ? '\n\n**할 일**\n| 누가 | 할 일 | 언제까지 |\n|---|---|---|\n' + T.map(function (o) { return '| ' + c(o.who.join(', ') || '담당 미정') + ' | ' + c(o.t) + ' | ' + c(memoWhen(o, M.base) || '안 적힘') + ' |'; }).join('\n') : '') + bl('정하지 못한 것', O) + bl('일정', S) + bl('참고', R) + (M.raw ? '\n\nAI 를 부르지 못해 낱말로만 갈랐습니다. 갈래를 확인해 주세요.' : '') + foot + '\n\n이어서 "내가 할 일만 뽑아줘", "참석자에게 보낼 메일로 써줘" 라고 하시면 됩니다. 보내거나 저장하지 않으며, 화면을 새로 고치면 메모도 사라집니다.';
    }
    async function memo(q, m) {
        var now = Date.now(), my = (window.getActiveUserName && window.getActiveUserName()) || ''; push('user', q, NOKEEP9);
        if (m.L) {
            var b = push('ai', '📝 메모를 가르는 중…', { pending: true }), A = null, L0 = memoCut(m.L), L = L0.slice(0, 80), hd = null; try { var r = await window._qaPlainAi9(MEMOSYS9, L.map(function (s, i) { return (i + 1) + '. ' + s; }).join('\n'), 5000), j = /\[[\s\S]*\]/.exec(String(r || '')); A = j ? JSON.parse(j[0]) : null; } catch (e) { A = null; }
            var i = window._ganttQaHistory.indexOf(b); if (i >= 0) window._ganttQaHistory.splice(i, 1); var I = memoFix(L, A, my); I.some(function (o) { if (o.k !== 'X' && !(o.n === 1)) return false; hd = memoDate(o.s, now); return !!(hd && !hd.rel); }); MEMO9 = { I: I, base: hd && !hd.rel ? hd.t : now, based: !!(hd && !hd.rel), raw: !A, cutN: L0.length - L.length };
        }
        say(memoSay(MEMO9, m.cmd, my, now) + (m.L && MEMO9.cutN > 0 ? '\n⚠️ 메모가 길어 뒤쪽 ' + MEMO9.cutN + '줄은 못 봤습니다.' : ''), NOKEEP9); MEMO9.at = now; MEMO9.msg = SAID;
    }
    /* 📑 "○○ 명단에서 내 거 뭐야" — 여러 사람 것이 섞인 메일을 AI 가 앞부분만 보고 "못 찾았다"·다른 일을 댔다(2026-12-30, 네 물음 가운데 네 번).
       제목으로 메일을 고르고 전문에서 내 이름·내 제품 번호가 적힌 줄만 옮긴다. 내가 이미 답했으면 그것부터 말한다 */
    var TBLW = /^(에서|중에서?|가운데|내|제|나의|내가|거|것|게|꺼|건|뭐|뭐야|뭐가|무엇|있어|있나|어느|제품|모델|자재|줄|몫|담당|이름|해야|할|하는|볼|보내야|답할|얼마나|필요해|몇|메일|명단|목록|리스트|표|현황|정리|알려줘|찾아줘|보여줘|요청|제출용|관련|남\S{0,3}|안\S{0,3}|아직|우리|좀)$/;
    function tblQ(q) { q = String(q || ''); return q.length < 60 && /(^|\s)(내|제|나의|내가)\s*(담당|맡은|할|볼|보내야|답할)?\s*(하는|할)?\s*(거|것|게|꺼|건|제품|모델|자재|줄|몫|이름)/.test(q) && /에서|중에|가운데|에\s*있는|에\s*적힌/.test(q) && !/써\s*줘|초안|#G|결재함|문서함|편지함|메일함|간트|일정|오늘|내일|이번\s*주|다음\s*주/.test(q) && tblWords(q).length > 0; }
    function tblWords(q) { return (String(q).match(/[A-Za-z][A-Za-z0-9.-]*|\d{6}|[가-힣]{2,}/g) || []).map(function (z) { return z.replace(/(에서|에|은|는|을|를|의|중에서?)$/, ''); }).filter(function (z, i, a) { return z.length > 1 && !TBLW.test(z) && a.indexOf(z) === i; }); }
    /** 물은 낱말이 제목에 가장 많이 든 메일들(새것부터). 셋 가운데 둘은 맞아야 한다 */
    function tblPick(T, W, now) {
        var A = [], mx = 0; Object.keys(T).forEach(function (k) { T[k].forEach(function (x) { if (now - x.t > 60 * DAY) return; var s = x.sj.toLowerCase(), n = W.filter(function (z) { return s.indexOf(z.toLowerCase()) >= 0; }).length; if (n) { A.push({ x: x, n: n }); mx = Math.max(mx, n); } }); });
        return mx / W.length < 0.66 || (W.length > 1 && mx < 2) ? [] : A.filter(function (o) { return o.n === mx; }).map(function (o) { return o.x; }).sort(function (a, b) { return b.t - a.t; });
    }
    /** 내가 PM 인 프로젝트의 제품 번호 — { 번호: 프로젝트 } */
    function myNos(G, nm) { nm = nm || G.my; var O = {}; (G.S || []).forEach(function (s) { var m = s.meta || {}, z = ''; if (!nm || String(m['프로젝트담당자'] || '').split(/[,\/]/).map(function (n) { return n.trim(); }).indexOf(nm) < 0) return; try { z = JSON.stringify([m.KTKPN, m.models]) || ''; } catch (e) { z = ''; } (z.match(/(^|[^\d])5\d{5}(?!\d)/g) || []).forEach(function (c) { O[c.slice(-6)] = String(s.file).replace(/\.json$/, ''); }); }); return O; }
    /** 순수 함수 — 전문 하나에서 { name: 내 이름이 적힌 줄, code: 내 제품 번호가 적힌 줄, nos: 적힌 번호 수, head } */
    function tblRead(b, my, own9) {
        b = String(b || '').split(/-{2,}\s*Original Message|\n\s*From\s*:|\n\s*보낸\s*사람\s*:/i)[0]; var L = b.split('\n').map(function (l) { return l.replace(/\s+/g, ' ').trim(); }), nos = {}, nr = my ? new RegExp('^(\\S{1,8} )?' + my + '( ?(책임|매니저|팀장|선임|수석|님)\\S*)?$') : /(?!)/, o = { name: [], code: [], nos: 0, rows: 0, head: null };
        L.forEach(function (l) {
            var c = l.split('│').map(function (z) { return z.trim(); }), K = l.match(/(^|[^\d])[1-5]\d{5}(?![\d-])/g) || []; if (c.length > 3) { o.rows++; if (!o.head && c.some(function (z) { return /담당자?|코드|품명|제품/.test(z); }) && !/\d{6}/.test(l)) o.head = c; } K = K.map(function (z) { return z.slice(-6); }); K.forEach(function (z) { nos[z] = 1; });
            if (c.length > 3 && c.some(function (z) { return nr.test(z); })) o.name.push({ c: c, no: K[0] || '' }); else { var h = K.filter(function (z) { return own9[z]; }); if (h.length) o.code.push({ l: l, no: h, p: own9[h[0]] }); }
        });
        o.nos = Object.keys(nos).length; return o;
    }
    function tblSay(o, now) {
        var x = o.x, R = o.R, q9 = function (y) { return md(y.t) + ' "' + cut(y.sj, 70) + '"'; }, due = (/(\d{1,2})\s*[\/월]\s*(\d{1,2})\s*일?\s*(?:\([^)]*\)\s*)?까지/.exec(x.sj) || []).slice(1), dt = due.length ? +new Date(new Date(x.t).getFullYear(), due[0] - 1, +due[1]) : 0, n = dt ? Math.round((dt - t00()) / DAY) : 0;
        var no9 = R.name.filter(function (r) { return !r.doc; }).length, h = R.name.length ? '내 이름으로 적힌 줄은 ' + R.name.length + '개' + (o.mine ? '입니다' : !o.apv ? '이고, 끝났는지는 모릅니다' : !no9 ? '이고, 모두 결재를 올리셨습니다' : '이고, ' + (no9 < R.name.length ? no9 + '개는 ' : '') + '올린 결재나 회신을 찾지 못했습니다') : R.code.length ? '내 제품이 적힌 줄은 ' + R.code.length + '개입니다' : R.nos > 2 || R.rows > 2 ? '이 목록에는 내 이름도 내 제품 번호도 없습니다' : o.solo ? '나에게만 온 글입니다' : '사람이나 제품 번호로 나눈 목록이 없는 글입니다';
        if (o.mine) h += ' — 이미 회신하셨습니다';
        var s = '🔖 📑 **' + h + '**\n\n- 근거: ' + x.w + ' ' + q9(x) + (dt ? '\n- 기한: ' + md(dt) + (n < 0 ? ' — ' + -n + '일 지났습니다' : n ? ' — ' + n + '일 남았습니다' : ' — 오늘입니다') : '');
        if (R.name.length) s += '\n\n' + R.name.slice(0, 15).map(function (r) { var k = r.c.filter(function (z) { return z && z !== r.no; }).sort(function (a, b) { return b.length - a.length; })[0] || ''; return '- ' + (r.no ? '**' + r.no + '** ' : '') + cut(k, 80) + (r.doc ? ' — ' + md(+new Date(r.doc.draftedAt)) + ' 에 "' + cut(r.doc.title, 50) + '" 올리심' : ''); }).join('\n') + (o.apv ? '' : '\n\n⚠️ 결재 문서함을 읽지 못해 이미 올리셨는지는 모릅니다.');
        else if (R.code.length) s += '\n\n' + R.code.slice(0, 12).map(function (r) { return '- **' + r.no.join(', ') + '** (' + r.p + ') ' + cut(r.l.replace(/^[-·*]\s*/, ''), 200); }).join('\n');
        else if (o.solo || !(R.nos > 2 || R.rows > 2)) s += '\n\n**메일 글**\n> ' + cut(own(o.b), 500);
        if (o.ask.length) s += '\n\n**메일에 적힌 부탁·조건**\n' + o.ask.map(function (l) { return '> ' + cut(l, 160); }).join('\n');
        if (o.mine) s += '\n\n**내가 보낸 회신** ' + md(o.mine.t) + '\n> ' + cut(own(o.mb), 300) + (o.after ? '\n\n**그 뒤 온 글** ' + md(o.after.t) + ' ' + o.after.w + '\n> ' + cut(own(o.ab), 130) : ''); else s += '\n\n내가 보낸 회신은 찾지 못했습니다. 다른 제목으로 보내셨으면 모릅니다.';
        if (!R.name.length && (R.nos > 2 || R.rows > 2)) s += '\n\nℹ️ 내가 PM 인 프로젝트의 제품 번호 ' + o.k + '개와 맞췄습니다. 번호 없이 이름만 적힌 줄과 첨부 파일은 보지 못합니다.';
        return s;
    }
    /** 문답 답(js/109 가 부른다) — 맞는 메일이 없으면 null 이라 하던 길로 간다 */
    async function tblAns(q) {
        var W = tblWords(q); if (!W.length) return null; var G = await gather(function () { }), H = tblPick(G.T, W, Date.now()).filter(function (x) { return !privSe(x.se) && !/평가|급여|연봉|성과급|법인\s*카드/.test(x.sj); }); if (!H.length) return null;
        if (/가승인원/.test(H[0].sj)) { var D0 = null; try { D0 = await (G.dl || docList()); } catch (e) { D0 = null; } var pv = await provGet(G, D0); if (pv) return '🔖 ' + provSay(pv.x, pv.T, !!D0); }
        var full = async function (x) { if (!x.m) return x.b || ''; try { var f = window._mbFullBody ? await window._mbFullBody(x.m) : null; return String((f && f.body) || x.m.body2000 || ''); } catch (e) { return String(x.m.body2000 || ''); } };
        var own9 = myNos(G), O9 = H.filter(function (x) { return !x.mine; }), O = O9.length > 8 ? O9.slice(0, 7).concat(O9.slice(-1)) : O9, B = await Promise.all(O.map(full)), R = B.map(function (b) { return tblRead(b, G.my, own9); }); if (!O.length) return null;
        var i = R.findIndex(function (r) { return r.name.length; }); if (i < 0) i = R.findIndex(function (r) { return r.code.length; }); var z0 = O[O.length - 1]; /* 남이 답으로 붙인 표는 그 명단이 아니다 — 처음 보낸 분 것만 */ if (i < 0) { var W9 = R.map(function (r, n) { return r.nos > 2 || r.rows > 2 ? (emails(O[n].se)[0] === emails(z0.se)[0] ? 1e3 : 0) * (H.some(function (y) { return y.mine; }) ? 1 : 0) + r.nos * 2 + r.rows : 0; }), m9 = Math.max.apply(null, W9); i = m9 ? W9.indexOf(m9) : -1; } if (i < 0) i = O.length - 1;
        var x = O[i], mine = H.filter(function (y) { return y.mine && y.t > z0.t; })[0] || null, solo = emails(x.to).length === 1 && !emails(x.cc).length, after = mine ? O.filter(function (y) { return y.t > mine.t; }).pop() || null : null, D = null; if (R[i].name.length) try { D = await (G.dl || docList()); } catch (e) { D = null; }
        if (!R[i].name.length && !R[i].code.length && R[i].nos < 3 && R[i].rows < 3 && !solo && !mine) return null;   // 나눌 목록이 없는 글은 하던 길이 낫다
        R[i].name.forEach(function (r) { r.doc = r.no && (D || []).filter(function (d) { return String(d.title).indexOf(r.no) >= 0 && +new Date(d.draftedAt) >= x.t && !/반려|취소|회수|임시/.test((d.status || '') + (d.apprStatus || '')); })[0] || null; });
        return tblSay({ x: x, R: R[i], b: B[i], ask: R[i].name.length && window._pmListIn ? window._pmListIn.askOf(B[i]) : [], solo: solo, mine: mine, mb: mine ? await full(mine) : '', after: after, ab: after ? await full(after) : '', apv: !!D, k: Object.keys(own9).length });
    }
    window._pmTblQ9 = function (q) { return !!on() && tblQ(q); }; window._pmTblAns9 = tblAns;
    var LISTF9 = null;
    function formNum(q) {
        if (!(LISTF9 && Date.now() - LISTF9.at < 18e5 && (window._ganttQaHistory || []).slice(-1)[0] === LISTF9.msg)) return 0;
        var m = /^\s*(?:그럼|이제)?\s*(\d{1,2})\s*번(?:째)?\s*(?:은|는|이|건은|거는|건|거|것)?\s*(?:기안서?|품의서?)?\s*(?:초안)?\s*(?:을|를)?\s*(?:준비|써|작성|만들|정리|뭐|뭘|어떻게|적을|해)[^:]{0,14}$/.exec(String(q || '')); return m && !/메일/.test(q) && LISTF9.R[+m[1] - 1] ? +m[1] : 0;
    }
    async function formOne(q) {
        var n = formNum(q); if (!n) return false; var o = LISTF9.R[n - 1]; if (o.ren) return await renew(q, o.ren); if (o.me && prepItem(o.s)) return await prep(prepName(o.s) + ' 기안 준비해줘', q);
        push('user', q); say('**' + n + '번은 앱이 적을 칸까지 정리하지 못합니다**\n\n- 부탁한 글: ' + cut(o.x.w, 24) + ' ' + md(o.x.t) + ' "' + cut(o.s, 200) + '"' + (o.mine9 ? '\n- ' + o.mine9 : '') + (o.rep ? '\n- ' + md(o.rep) + ' 에 회신하셨습니다' : '') + (o.after ? '\n- 그 뒤 ' + md(o.after.at) + ' 에 "' + cut(o.after.title, 80) + '" 을 올리셨습니다. 이것으로 끝났는지 먼저 보세요' : '') + '\n- ' + (o.me ? '무엇의 기안인지 글에서 정하지 못했습니다' : '여러 분께 돌린 안내라, 내 제품이 해당하는지부터 정하셔야 합니다') + '\n\n올릴 것을 정하시면 "' + (/EC[OR]|설계\s*변경/i.test(o.s) ? '설계변경' : /승인원/.test(o.s) ? '원자재 승인' : '양식 이름') + ' 기안 작성해줘" 라고 말해 주세요.'); LISTF9 = Object.assign({}, LISTF9, { at: Date.now(), msg: SAID }); return true;
    }
    async function forms(q) {
        push('user', q); var b = push('ai', '📄 기안을 부탁한 메일을 찾는 중…', { pending: true }), G = null, D = null, L; var S9 = []; try { try { await todo({ max: 80, ms: 60000 }); var d9 = await TODO9.p; G = d9.G; S9 = formRen(d9.sys, t00()); } catch (e) { G = null; } G = G || await gather(function () { }); try { D = await (G.dl || docList()); } catch (e) { D = null; } } catch (e) { G = null; } var i = window._ganttQaHistory.indexOf(b); if (i >= 0) window._ganttQaHistory.splice(i, 1);
        if (!G) { say('⚠️ 메일을 읽지 못해 올려야 할 기안을 찾지 못했습니다. 없는 것이 아니라 모르는 것입니다.'); return; }
        L = formAsks([].concat.apply([], Object.keys(G.T).map(function (k) { return G.T[k]; })), D, G.my, Date.now(), String(G.id || '').toLowerCase().split('@')[0]);
        var pv9 = L.filter(function (o) { return /가승인원/.test(o.x.sj) && /알림/.test(o.x.sj); })[0]; if (pv9) try { var pg9 = await provGet(G, D); if (pg9 && D && pg9.x === pv9.x) { var pl9 = pg9.T.L, dn9 = pl9.filter(function (o) { return o.doc; }).length; pv9.mine9 = '표에서 담당자가 나인 것은 ' + pl9.length + '건' + (pl9.length ? ', 그 가운데 ' + dn9 + '건은 이미 올리셨습니다' + (dn9 < pl9.length ? '. 남은 것: ' + pl9.filter(function (o) { return !o.doc; }).map(function (o) { return o.code; }).slice(0, 8).join(', ') : ' — 하실 것 없음') : ' — 하실 것 없음'); pv9.done9 = dn9 === pl9.length; } } catch (e) { /* 표를 못 읽으면 예전처럼 */ }
        say(formSay(L, D, (G.turn || {}).L, t00(), S9)); LISTF9 = { at: Date.now(), msg: SAID, R: formRows(L, S9, t00()) };
    }
    // 지난 문서의 본문이 '명단과 같은 열의 표' 면 내 줄로 다시 채운다. 기존 기안 창(js/47)은 라벨–값 표만 알아 이런 표는 한 칸도 못 고치고 옛 줄을 그대로 저장한다(2026-12-28 실측)
    function colMap(past, now) {
        var z = function (s) { return String(s).replace(/[\s()]/g, '').toLowerCase(); }, used = {}, hit = 0, M = past.map(function (p) {
            var a = z(p), k = -1, t = function (fn) { if (k < 0) now.forEach(function (n, i) { if (k < 0 && !used[i] && fn(z(n))) k = i; }); };
            t(function (n) { return n === a; }); t(function (n) { return a.length >= 3 && n.slice(-a.length) === a; }); t(function (n) { return P.apvCols.some(function (r) { return r.test(p.trim()) && r.test(n); }); }); if (k >= 0) { used[k] = 1; hit++; } return k;
        }); return past.length >= 4 && hit >= past.length * 0.7 ? M : null;
    }
    // 명단 메일에서 내 줄 바로 위의 머리글(칸 수가 같은 줄)
    function headFor(body, cells) {
        var R = String(body || '').split('\n').filter(function (l) { return l.indexOf('│') >= 0; }).map(function (l) { return l.split('│').map(function (c) { return c.trim(); }); }), i = R.findIndex(function (r) { return r.length === cells.length && r.join('|').replace(/\s+/g, '') === cells.join('|').replace(/\s+/g, ''); });
        for (i = i < 0 ? -1 : i - 1; i >= 0; i--) if (R[i].length === cells.length && !R[i].some(function (c) { return /^[\d,.₩\s]{4,}$/.test(c); }) && R[i].filter(function (c) { return /[가-힣A-Za-z]/.test(c); }).length >= cells.length * 0.8) return R[i]; return null;
    }
    // 반환 { html, rows:[{code, past, now}] } — 표가 안 맞으면 null(그때는 기존 기안 창)
    function fillPast(html, title, c, body) {
        var d = document.implementation.createHTMLDocument(''); d.body.innerHTML = String(html || '').replace(/<script[\s\S]*?<\/script>/gi, ''); d.querySelectorAll('script,style,link,iframe,object,embed').forEach(function (x) { x.remove(); });
        var root = d.querySelector('.editor_span[data-id^="editorForm_"]'); if (!root) return null; var tx = function (x) { return x.textContent.replace(/\s+/g, ' ').trim(); }, raw = c.rows[0].cells, head = headFor(body, raw); if (!head) return null;
        var T = [].slice.call(root.querySelectorAll('table')).filter(function (t) { return !t.querySelector('table') && t.rows.length >= 2; }).map(function (t) { return { t: t, m: colMap([].slice.call(t.rows[0].cells).map(tx), head) }; }).filter(function (x) { return x.m; })[0]; if (!T) return null;
        var H = [].slice.call(T.t.rows[0].cells).map(tx), old = [].slice.call(T.t.rows, 1), ci = H.findIndex(function (h) { return /코드$/.test(h.replace(/\s/g, '')); }), si = H.findIndex(function (h) { return /합계|총액/.test(h); }), num = function (s) { return +String(s).replace(/[^\d.\-]/g, '') || 0; }, cmp = [], tpl = old[0].cloneNode(true);
        c.rows.forEach(function (o) {
            var tr = tpl.cloneNode(true), V = T.m.map(function (k) { return k < 0 ? '[확인 필요]' : o.cells[k] || ''; });
            [].slice.call(tr.cells).forEach(function (td, i) { var p = td.querySelector('p') || td; p.textContent = V[i] == null ? '' : V[i]; if (td !== p) [].slice.call(td.children).forEach(function (x) { if (x !== p) x.remove(); }); });
            old[old.length - 1].parentNode.appendChild(tr); var was = ci >= 0 ? old.filter(function (x) { return x.cells[ci] && tx(x.cells[ci]) === V[ci]; })[0] : null; if (si >= 0) cmp.push({ code: V[ci] || o.code, past: was && was.cells[si] ? num(tx(was.cells[si])) : null, now: num(V[si]) });
        });
        old.forEach(function (x) { x.remove(); });
        // 지난 제목에만 있던 말(대상 제품·개수)은 이번 것이 아니다 → 비운다
        var rest = String(title || '').replace(/^\s*\[[^\]]*\]\s*/, '').trim(), pre = (/^\s*\[[^\]]*\]/.exec(title || '') || [''])[0].trim(), mk = '[확인 필요: 대상 제품]';
        if (rest.length >= 4) { var w = d.createTreeWalker(root, 4), N = []; while (w.nextNode()) N.push(w.currentNode); N.forEach(function (n) { if (!n.parentNode.closest('table') || n.parentNode.closest('table').contains(root)) n.nodeValue = n.nodeValue.replace(new RegExp('[A-Za-z]*' + rest.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+'), 'g'), mk); }); }
        root.querySelectorAll('*').forEach(function (e) { [].slice.call(e.attributes).forEach(function (a) { if (/^on/i.test(a.name) || (/^(href|src)$/i.test(a.name) && !/^data:image\//i.test(a.value))) e.removeAttribute(a.name); }); });
        return { html: root.innerHTML, title: (pre + ' ' + mk).trim(), rows: cmp };
    }
    async function loadPast(c, body) {
        if (!c.past || !/^\d+$/.test(c.past.id)) return; var j = await (await fetch('http://127.0.0.1:5000/gw/approval/body-html?docId=' + c.past.id)).json(); if (!j || !j.ok || !j.html) throw new Error((j && j.message) || '본문 없음'); c.fill = fillPast(j.html, c.past.title, c, body); c.cells = /data-id="editorForm_\d/.test(j.html);
    }
    function won(n) { return Number(n || 0).toLocaleString('ko-KR'); }
    function cmpText(c) { return ((c.fill || {}).rows || []).map(function (o) { return o.past == null ? o.code + ': ' + md(c.past.at) + ' 기안에 없던 제품' : o.code + ': 합계 ' + won(o.past) + ' → ' + won(o.now) + (o.past === o.now ? ' (' + md(c.past.at) + ' 기안과 같음)' : o.past ? ' (' + (o.now > o.past ? '+' : '') + Math.round((o.now - o.past) / o.past * 1000) / 10 + '%)' : ''); }).join(' · '); }
    // 📄 기안 본문 창 — 보고 고치고 복사까지만. 저장·결재요청은 그룹웨어에서 사람이 한다
    function openBody(c) {
        var ov = document.getElementById('pmdoc-overlay'); if (!ov) {
            ov = document.createElement('div'); ov.id = 'pmdoc-overlay'; ov.style.cssText = 'display:none;position:fixed;inset:0;z-index:9400;pointer-events:none;background:none;';
            ov.innerHTML = '<div id="pmdoc-box" style="pointer-events:all;position:fixed;left:50%;top:6%;transform:translateX(-50%);width:min(1040px,94vw);height:82vh;display:flex;flex-direction:column;background:#fff;border:1px solid #ccc;border-radius:10px;overflow:hidden;min-width:520px;min-height:340px;"><div id="pmdoc-drag" style="flex-shrink:0;display:flex;align-items:center;justify-content:space-between;gap:8px;padding:13px 18px;font-weight:bold;cursor:grab;user-select:none;"><span>📄 기안 본문 초안</span><button type="button" onclick="window._pmDocClose()" style="width:28px;height:28px;font-size:16px;cursor:pointer;background:var(--modal-icon-bg);border:1px solid var(--modal-icon-border);color:var(--modal-icon-text);border-radius:6px;">✕</button></div>'
                + '<div id="pmdoc-info" style="flex-shrink:0;padding:8px 14px;font-size:12px;line-height:1.6;color:#333;"></div><div style="flex-shrink:0;display:flex;gap:6px;padding:0 14px 8px;align-items:center;font-size:12px;">제목 <input id="pmdoc-title" style="flex:1;min-width:0;box-sizing:border-box;height:28px;padding:0 8px;border:1px solid var(--ui-cell-line,#cfd8e3);border-radius:6px;font-family:inherit;font-size:12.5px;"></div><iframe id="pmdoc-frame" sandbox="allow-same-origin" style="flex:1;min-height:0;width:100%;border:0;border-top:1px solid var(--ui-cell-line,#cfd8e3);border-bottom:1px solid var(--ui-cell-line,#cfd8e3);"></iframe>'
                + '<div style="flex-shrink:0;display:flex;gap:6px;justify-content:flex-end;padding:9px 14px;"><button type="button" onclick="window._pmDocCopy(0)" style="' + BT + 'border:1px solid var(--ui-cell-line,#cfd8e3);background:#fff;color:#333;">제목 복사</button><button type="button" onclick="window._pmDocCopy(1)" style="' + BT + 'border:1px solid var(--ui-accent,#00707d);background:var(--ui-accent,#00707d);color:#fff;">본문 복사</button></div></div>';
            document.body.appendChild(ov); if (window._makeDraggable) window._makeDraggable('pmdoc-box', 'pmdoc-drag'); if (window._bindClickToFront) window._bindClickToFront('pmdoc-overlay');
        }
        ov.style.display = 'flex'; document.getElementById('pmdoc-title').value = c.fill.title;
        document.getElementById('pmdoc-info').innerHTML = md(c.past.at) + '에 올린 "' + esc(cut(c.past.title, 70)) + '" 의 글에, 표는 이번 명단의 내 줄 ' + c.rows.length + '개로 바꿨습니다. 표 밖의 글은 지난 문서의 것이니 이번에 맞는지 봐 주세요(여기서 바로 고칠 수 있습니다).' + (c.cond ? ' <b style="color:#b45309;">조건에 해당할 때만 올리는 건입니다.</b>' : '') + '<br>' + esc(cmpText(c)) + '<br><span style="color:#888;">그룹웨어에서 새 ' + esc(c.past.form || '기안서') + '를 열고 제목과 본문을 붙여 넣어 주세요. 앱은 저장하거나 올리지 않습니다.</span>';
        var f = document.getElementById('pmdoc-frame'); f.onload = function () { try { f.contentDocument.body.contentEditable = 'true'; } catch (e) { /* 보기만 */ } }; f.srcdoc = '<!DOCTYPE html><meta charset="utf-8"><style>body{font-family:"맑은 고딕",sans-serif;font-size:13px;margin:14px;color:#222}table{border-collapse:collapse}</style><body>' + c.fill.html + '</body>'; if (window.bringModalToFront) window.bringModalToFront('pmdoc-overlay');
    }
    window._pmDocClose = function () { var o = document.getElementById('pmdoc-overlay'); if (o) o.style.display = 'none'; };
    window._pmDocCopy = async function (body) {
        var T9 = function (m, k) { if (window.showToast) window.showToast(m, k || 'success'); }, t = document.getElementById('pmdoc-title').value, d = document.getElementById('pmdoc-frame').contentDocument;
        try {
            if (!body) await navigator.clipboard.writeText(t); else await navigator.clipboard.write([new ClipboardItem({ 'text/html': new Blob([d.body.innerHTML], { type: 'text/html' }), 'text/plain': new Blob([d.body.innerText], { type: 'text/plain' }) })]);
            var n = blanks(body ? d.body.innerText : t).length + (body ? (d.body.innerText.match(/\[확인 필요\]/g) || []).length : 0); T9((body ? '본문을' : '제목을') + ' 복사했습니다.' + (n ? ' 채울 곳 [확인 필요] 가 남아 있습니다.' : ''), n ? 'warning' : 'success');
        } catch (e) { T9('복사하지 못했습니다 — 글을 끌어 선택한 뒤 Ctrl+C 로 복사해 주세요.', 'error'); }
    };
    async function myDocs() { return docList(); }
    // 🖊 지금 내 차례인 결재 — "오늘 할 일" 은 내가 올린 것만 보고 내가 해 줘야 하는 것은 빠져 있었다. 읽기만 하고 결재는 그룹웨어에서 사람이 한다
    async function turnList() {
        try { var j = await (await fetch('http://127.0.0.1:5000/gw/approval/doclist?duration=12&limit=50&box=todo')).json(); if (!j || j.ok === false) return { err: 1, L: [] }; return { L: (j.docs || j.items || []).map(function (d) { return { id: d.id, t: +new Date(d.draftedAt) || 0, sj: String(d.title || ''), w: String(d.drafterName || d.drafter || '') }; }).sort(function (a, b) { return a.t - b.t; }) }; } catch (e) { return { err: 1, L: [] }; }
    }
    function turnSay(d) { return cut(d.sj, 70) + ' — ' + (d.w ? d.w + ' 님이 ' : '') + md(d.t) + ' 올림' + (wdays(d.t, Date.now()) > 1 ? ', 근무일 ' + wdays(d.t, Date.now()) + '일째' : ''); }
    async function docList() { var j = await (await fetch('http://127.0.0.1:5000/gw/approval/doclist?duration=12&limit=100&box=draft')).json(); if (!j || j.ok === false) throw new Error((j && j.message) || '문서함 응답 없음'); return j.docs || j.items || []; }
    // [기안 초안 열기] — 기존 기안 창(js/47·105)을 원본 그대로 연다. 열린 프로젝트 값은 섞지 않는다(명단의 제품이 다른 프로젝트일 수 있다). 임시저장은 사람이
    async function openApv(c) {
        if (!c.past || !window.apvComposeFrom) return; await window.apvComposeFrom(c.past.num, { asIs: true, docId: c.past.id });
        var p = window._apvPending; if (!p) { say('⚠️ 지난 문서를 열지 못했습니다. 그룹웨어 로그인과 백엔드를 확인해 주세요.'); return; }
        var old = function () { [].slice.call(document.querySelectorAll('.pm-apv-rows')).forEach(function (x) { x.remove(); }); }; old();
        ['apv-body', 'apvdoc-note'].forEach(function (id) {
            var at = document.getElementById(id); if (!at || !at.parentNode) return; var s = document.createElement('div'); s.className = 'pm-apv-rows'; s.style.cssText = 'flex-shrink:0;max-height:140px;overflow:auto;margin:6px 10px;padding:7px 10px;border:1px solid var(--ui-cell-line,#cfd8e3);border-radius:6px;background:var(--ui-zebra,#f6f8fa);font-size:12px;line-height:1.5;color:#333;user-select:text;';
            s.innerHTML = '<b>📑 ' + esc(cut(c.sj, 90)) + '</b><br><span style="color:#b45309;">' + md(c.past.at) + '에 올린 지난 문서의 값이 그대로 들어 있습니다. 이번 값으로 모두 고친 뒤 저장해 주세요.' + (c.cond ? ' 조건에 해당할 때만 올리는 건입니다.' : '') + '</span>' + c.rows.map(function (o) { return '<br>· <b>' + esc(o.code) + '</b> ' + esc(o.t); }).join('') + (c.ask.length ? '<details><summary style="cursor:pointer;color:#555;">메일에 적힌 부탁·조건</summary>' + c.ask.slice(0, 8).map(function (l) { return '“' + esc(cut(l, 160)) + '”'; }).join('<br>') + '</details>' : '');
            at.parentNode.insertBefore(s, at);
        });
        var iv = setInterval(function () { if (window._apvPending !== p) { clearInterval(iv); old(); } }, 700);   // 다른 기안으로 바뀌거나 닫히면 뗀다
    }
    function apvHtml(c, i) {
        if (!c.past) return c.need ? '<div style="font-size:11.5px;color:#888;margin-top:5px;">' + (c.pastErr ? '지난 결재 문서함을 읽지 못해 틀로 쓸 문서를 찾지 못했습니다.' : '같은 종류로 전에 올린 문서를 찾지 못해 기안 초안은 만들지 않았습니다.') + '</div>' : '';
        if (c.fill) return '<div style="margin-top:7px;font-size:11.5px;color:#555;">' + btn(i, 'body', '📄 기안 본문 초안') + ' ' + (c.cond ? '<b style="color:#b45309;">조건에 해당할 때만</b> · ' : '') + '전에 올린 "' + esc(cut(c.past.title, 60)) + '"(' + md(c.past.at) + ')의 글에 이번 내 줄로 표를 채웠습니다. 복사해서 그룹웨어에 붙여 넣습니다.<br>' + esc(cmpText(c)) + '</div>';
        if (c.fillErr || !c.cells) return '<div style="font-size:11.5px;color:#888;margin-top:5px;">전에 올린 "' + esc(cut(c.past.title, 60)) + '"(' + md(c.past.at) + ')와 같은 종류입니다. ' + (c.fillErr ? '그 문서의 본문을 읽지 못해' : '본문 모양이 명단과 달라') + ' 초안은 만들지 않았습니다.</div>';
        return '<div style="margin-top:7px;font-size:11.5px;color:#555;">' + btn(i, 'apv', '📄 기안 초안 열기') + ' ' + (c.cond ? '<b style="color:#b45309;">조건에 해당할 때만</b> · ' : '') + '전에 올린 "' + esc(cut(c.past.title, 60)) + '"(' + md(c.past.at) + ')를 틀로 엽니다. 지난 값이 그대로 들어 있어 고쳐야 하고, 저장은 직접 누르셔야 합니다. 그룹웨어 창이 그 문서로 옮겨 갑니다.</div>';
    }

    // 📑 표에 내 이름이 적혀 온 명단(js/149 가 찾는다). 해야 한다고 단정하지 않는다 — 조건이 적힌 명단이 많다
    var CK = '[확인 필요: 해당 없음이 맞는지]';
    function listCands(G, r, t0, drop, M) {
        if (!r) return []; if (r.err) { drop.list = '명단 메일을 읽지 못했습니다'; return []; }
        return (r.items || []).filter(function (x) { return x.open && x.open.length && !x.answered; }).map(function (x) {
            var key9 = 'l|' + x.key + '|' + Math.round(x.t / 6e4), s = M.seen[key9]; if (hid(s, Date.now())) { drop.done++; return null; }
            var raw = (x.m && x.m.raw) || {}, L = x.open.map(function (o) { return { cells: o.cells || [], code: o.code || '', t: (o.cells || []).filter(function (c) { return c && c !== o.code; }).join(' · '), nm: (o.cells || []).filter(function (c) { return c !== o.code && /[A-Za-z가-힣]{2}/.test(c) && !/^\d?팀$/.test(c) && c !== G.my; }).sort(function (a, b) { return b.length - a.length; })[0] || '' }; });
            var d = x.due ? Math.round((x.due - t0) / DAY) : null, age = Math.max(0, Math.ceil((t0 - x.t) / DAY)), w = workOf(x.sj), auto = /service|system|시스템|알림|no-?reply/i.test(String(x.from) + ' ' + x.sj), ask = x.ask || [], who = bookName(emails(raw.sender)[0]) || x.from;
            var cond = ask.concat(String((x.m && x.m.body) || '').split('\n')).some(function (l) { return /(모두|둘\s*다)\s*(충족|해당)|해당\s*(사항|되는|하는|시)|경우(만|에만)?/.test(l); });
            return { kind: 'list', key: key9, x: null, k: '', sj: x.sj, txt: x.sj, f: '내 이름이 적힌 줄 ' + L.length + '개', nof: 1, who: who, to: auto ? '' : emails(raw.sender)[0] || '', t: x.t, age: age, work: ['명단', 0, w ? w[2] : 20], st: null, due: x.due || 0, dleft: d, rows: L, ask: ask, cond: cond, auto: auto, mb: (x.m && x.m.body) || '', need: P.apvNeed.test(x.sj + ' ' + ask.join(' ') + ' ' + ((x.m && x.m.body) || '').slice(0, 3000)), past: G.docs ? pastDoc(x.sj, ask.join(' ') + ' ' + ((x.m && x.m.body) || '').slice(0, 3000), G.docs, G.my) : null, pastErr: !G.docs, apvOk: r.apvOk !== false,
                score: cond && d != null && d < 0 && emails(raw.to).length >= P.bigTo ? 41 : d != null && d < 0 ? 901 + d : d != null && d <= 3 ? 1000 - d : (w ? w[2] : 20) + (age <= 14 ? age : Math.max(0, 28 - age)) + 12, why: (cond ? '조건이 적힌 명단입니다 — 내 줄이 해당하는지 확인' : '명단에 내 이름이 적힌 줄이 있습니다 — 처리했는지 확인'), subject: 'RE: ' + cut(x.sj, 120),
                body: auto ? '' : '안녕하십니까 ' + G.my + ' 입니다. ' + hon(who) + ' !\n보내 주신 명단에서 제 이름으로 적힌 ' + L.length + '건 회신드립니다.\n\n' + L.map(function (o) { return '- ' + [o.code, o.nm].filter(Boolean).join(' ') + ': ' + CK; }).join('\n') + '\n\n수고하십시요.' };
        }).filter(Boolean);
    }

    // ── 초안 쓰기(AI 는 여기서만) ───────────────────────────────────
    var SYS = '너는 디스플레이 개발 프로젝트 PM 의 비서다. 아래 자료로 PM 이 바로 보낼 수 있는 메일 초안을 쓴다. 아래 모양으로만 답한다(다른 말 금지):\n<do>yes 또는 no</do>\n<why></why>\n<impact></impact>\n<quote></quote>\n<asked></asked>\n<body></body>\n<opts></opts>\n'
        + '- 제품명·인치 기호는 자료에 적힌 그대로.\n'
        + '- do: 이 메일을 지금 보낼 까닭이 없으면(결재 문의는 늘 yes. 나머지는 뒤 메일에서 이미 풀렸거나 답을 받았거나, 상대가 부탁한 것이 없으면) no 로 하고 why 에 까닭을 적는다.\n'
        + '- why: 이 일이 무엇인지 한 문장(60자 이내). impact: 안 하면 무엇이 늦어지는지 한 문장 — [자료] 에 그렇게 적힌 말이 있을 때만 쓰고, 그 말을 quote 에 **글자 그대로** 옮긴다. 없으면 둘 다 빈칸. 단계 일정과 이어 붙여 짐작하지 마라.\n'
        + '- asked: 답장·회신 요청이면 이 메일에서 부탁하거나 물은 말을 한 문장씩 **글자 그대로** 옮긴다 — 한 줄에 한 문장(최대 3줄, 이어 붙이거나 다듬지 마라)(회신 요청이면 내가 부탁한 말, 답장이면 상대가 부탁한 말). 그런 말이 없으면 비우고 do 는 no 다.\n'
        + '- 답장이면 상대가 물은 것마다 빠짐없이 답한다. 품목·모델을 여럿 적어 놓고 각각을 물었으면 품목마다 한 줄씩 "- 품목: [확인 필요: 품목]" 으로 나눈다(같은 품목이 되풀이되면 한 줄로). 내가 정하거나 알아봐야 답할 수 있는 것은 [확인 필요: 상대가 물은 것] 으로 그 자리에 남긴다 — 물은 것을 빼고 "잘 받았습니다" 로 끝내지 마라.\n'
        + '- 회신 요청·답장에는 asked 에 적힌 부탁만 다룬다. 부탁하지 않은 것을 부탁했다고 쓰지 마라. "있으면 알려 달라" 는 부탁이 아니다.\n'
        + '- body: [내 말투] 의 인사·호칭·맺음을 따르고 짧게(본문 2~6줄). 상대가 영어로 썼으면 영어로. 서명·연락처는 넣지 않는다.\n'
        + '- 자료에 없는 날짜·수량·결과·결정·약속은 절대 지어내지 않는다. 내가 정하거나 알려 줘야 하는 것은 그 자리에 [확인 필요: 무엇] 이라고 쓴다. "언제까지 하겠다" 는 약속도 자료에 없으면 쓰지 않는다.\n'
        + '- [확인 필요: 무엇] 은 앞뒤에 조사나 "입니다" 를 붙이지 말고 한 문장 자리에 홀로 둔다.\n'
        + '- opts: body 의 [확인 필요] 마다 한 줄씩 "빈칸에 쓴 말 | 답 | 답 | 답". 답은 PM 이 하나를 골라 그 자리에 그대로 넣을 짧은 문장(존댓말, 마침표까지) 2~3개이고 서로 다른 결정이어야 한다(예: 문제 없습니다. / 어렵습니다.). 상대가 갈래를 적어 물었으면 그 갈래마다 하나씩. 수량·금액처럼 값을 적어야 하는 빈칸은 "없습니다." 같은 답만 적는다. 자료에 없는 숫자·날짜·까닭·사람 이름은 넣지 마라. 빈칸이 없으면 비운다.\n'
        + '- 앞 메일에서 누가 한 일인지 바꾸지 마라. 내가 한 일이라고 쓰려면 그 줄의 보낸 사람이 "나" 여야 한다. 확인해 보지 않은 것을 "확인 결과" 라고 쓰지 마라.\n'
        + '- 회신 기한을 새로 정하지 마라(빈칸으로 넣지도 마라). [확인 필요] 는 상대가 물은 것에 내가 답을 채워야 할 때만 쓴다. 앞부분만 읽은 메일이면 "잘 확인했습니다" 처럼 다 읽은 듯이 쓰지 마라. 호칭은 [받는 사람] 에 적힌 직함만 쓰고 없으면 "님" 으로.\n'
        + '- 회신 요청은 언제 무엇을 부탁했는지와 지금 필요한 것 하나를 분명히 적고, 탓하지 않는다. "재촉"·"독촉"·"아직 확인되지 않아"·"멈춰 있어" 같은 말은 쓰지 말고 "다시 여쭙습니다"·"진행 상황 공유 부탁드립니다" 처럼 부드럽게. 자료에 부탁이 여러 가지면 모두 적는다. 상대가 할 일과 내가 할 일을 바꾸지 마라.\n'
        + '- 결재 문의에 "바로 반영하겠습니다" 같은 약속은 쓰지 않는다. 결재 문의는 검토에 막힌 것이나 보완할 것이 있는지 묻는다.';
    // 보관된 원본이 다른 메일의 글로 바뀌어 오는 일이 있다(2026-12-28 실측 200통 중 19통) — 앞부분이 같을 때만 전문으로 믿는다
    function sameMail(full, head) { var z = function (s) { return String(s || '').replace(/[^0-9A-Za-z가-힣]+/g, ''); }, h = z(head).slice(0, 40); return h.length < 12 || z(full).indexOf(h) >= 0; }
    // 물어본 모델이 제품 목록(Project list)에 있으면 어느 고객·캐비닛 것인지 함께 준다 — 앱이 아는데 [확인 필요] 로 비워 두었다(2026-12-29)
    function prodOf(t, rows) {
        var K = (String(t).match(/[A-Za-z0-9]{6,}/g) || []).filter(function (s, i, a) { return /\d/.test(s) && (/[A-Z]/.test(s) && s.length >= 8 || /^\d{6}$/.test(s)) && a.indexOf(s) === i; }), out = [];
        K.forEach(function (k) {
            var h = {}, w = new RegExp('(^|[^A-Za-z0-9])' + k + '(?![A-Za-z0-9])');
            (rows || []).forEach(function (r) { if (r && r.cabinet && (String(r.ktkPn) === k || w.test(r.desc || ''))) h[(r.customer || '-') + ' · 캐비닛 ' + String(r.cabinet).replace(/\s+/g, ' ').trim()] = 1; });
            h = Object.keys(h); if (h.length && h.length <= 3) out.push('- ' + k + ': ' + h.join(' / '));
        });
        return out.slice(0, 8);
    }
    async function source(G, c) {
        var L = [], full = '', x = c.x, raw = null;
        if (x && x.m && window._mbFullBody) { try { raw = await window._mbFullBody(x.m); full = own(raw.body); if (!sameMail(full, x.b)) { full = ''; raw = null; } } catch (e) { full = ''; } }
        if (x) L.push((c.kind === 'nudge' ? '[내가 부탁한 메일] ' : '[내가 답할 메일] ') + md(x.t) + ' ' + x.w + ' → ' + cut(nmOf(x.to), 40) + '\n제목: ' + x.sj + '\n' + ((full.length > (x.b || '').length ? full : x.b) || c.txt).slice(0, P.bodyMax) + (c.part ? '\n(받은 편지함에 보이는 앞부분뿐이다. 뒤에 무엇이 있는지 모른다 — 모르는 내용을 아는 것처럼 쓰지 마라)' : ''));
        if (c.kind === 'reply' && x) { c.att = attOf(raw ? raw.body : (x.m && x.m.body2000) || x.b, raw && raw.nas && raw.nas.attachments); if (c.att) L.push('[첨부] ' + (c.att.n.join(', ') || '이름 모름') + '\n(첨부 안은 읽지 못했다 — 안에 무엇이 있는지, 보았다거나 확인했다고 쓰지 마라)'); }
        if (c.doc) L.push('[멈춘 결재] ' + c.doc.title + ' · 양식 ' + (c.doc.formName || '-') + ' · ' + md(c.t) + ' 올림(' + c.age + '일째) · 지금 ' + c.who + ' 차례');
        var B = rel(G, c.k).filter(function (y) { return x && y.t < x.t - 6e4; }).slice(-4); if (B.length) L.push('[같은 줄기의 앞 메일 — 오래된 것부터]\n' + B.map(function (y) { return '- ' + md(y.t) + ' ' + (y.mine ? '나' : y.w) + ' → ' + cut(nmOf(y.to), 30) + ': ' + cut(y.b, 420); }).join('\n'));
        // 제목을 바꿔 이미 풀렸을 수 있다 → 같은 프로젝트·같은 일(품번이나 드문 낱말이 겹침)의 뒤 메일을 함께 준다
        var N = later(G, c).slice(0, 6).map(function (a) { return a.y; }); N.sort(function (a, b) { return a.t - b.t; }); if (N.length) L.push('[다른 제목의 뒤 메일 — 이 일이 이미 풀렸는지 볼 것]\n' + N.map(function (y) { return '- ' + md(y.t) + ' ' + y.w + ' → ' + cut(nmOf(y.to), 20) + ' "' + cut(y.sj, 60) + '": ' + cut(y.b, 360); }).join('\n'));
        var W2 = c.kind === 'nudge' && x && !c.poke ? String(c.who).split(', ').filter(function (n) { return n; }) : [], SG = W2.length > 1 ? W2.map(function (n) { return [n, segFor(x.b, n)]; }).filter(function (a) { return a[1]; }) : [];
        if (SG.length > 1) L.push('[분마다 부탁한 부분 — 분마다 한 줄씩, 그분 몫만 다시 여쭙는다. 한 분도 빠뜨리지 않는다]\n' + SG.map(function (a) { return '- ' + a[0] + ': ' + cut(a[1], 400); }).join('\n'));
        if (c.poke) L.push('[이 메일에서 ' + c.who + ' 님께 부탁한 부분 — 이것만 다시 여쭙는다]\n' + cut(c.poke, 700));
        var PD = c.kind === 'reply' && x ? prodOf(c.txt, window._plData && window._plData.rows) : []; if (PD.length) L.push('[앱 제품 목록에서 — 이 모델이 쓰이는 고객과 캐비닛]\n' + PD.join('\n'));
        L.push('[프로젝트] ' + (c.f || '모름') + (c.st ? ' · ' + stageLine(c.st) : '')); return L.join('\n\n');
    }
    function tone(G, c) {
        var A = []; Object.keys(G.T).forEach(function (k) { G.T[k].forEach(function (y) { if (y.mine && y.m && y.b.length > 40) A.push(y); }); });
        var w = String(c.who).split(',')[0]; A.sort(function (a, b) { return (b.to.indexOf(w) >= 0) - (a.to.indexOf(w) >= 0) || b.t - a.t; });
        return A.slice(0, 3).map(function (y) { return '- ' + cut(y.b.replace(/\(주\)코텍[\s\S]*$/, ''), 260); }).join('\n');
    }
    // 자료에 없는 숫자(날짜·수량)는 비운다
    function ground(body, src) {
        var z = String(src).replace(/[,\s]/g, ''), n = 0, num = {}, dz = String(src).replace(/(\d)\s*([\/.월])\s*(?=\d)/g, '$1$2'), d = new Date(), today = [d.getMonth() + 1 + '/' + d.getDate()];
        // 짧은 수는 통째로 같을 때만 — 품번 가운데 두 자리와 우연히 맞는 것을 근거로 보지 않는다
        (String(src).match(/\d[\d,.]*/g) || []).forEach(function (h) { h = h.replace(/,/g, '').replace(/\.+$/, ''); num[h] = 1; h.split('.').forEach(function (p) { num[p] = 1; }); num[String(+h)] = 1; });
        var has = function (a, b) { return new RegExp('(^|\\D)0?' + a + '[\\/.월\\-]0?' + b + '(\\D|$)').test(dz); };
        var out = String(body).replace(/(\d{1,2})\s*(?:\/|월\s*)\s*(\d{1,2})(\s*일)?/g, function (h, a, b) { a = +a; b = +b; if (a > 12 || b > 31 || today.indexOf(a + '/' + b) >= 0 || has(a, b)) return h.replace(/\d+/g, function (y) { return y + '\u0001'; }); n++; return '[확인 필요: 날짜]'; });
        out = out.replace(/\d[\d,.]*(?!\u0001)/g, function (h, i, all) { if (all.charAt(i + h.length) === '\u0001' || h.replace(/\D/g, '').length < 2 || num[h.replace(/,/g, '').replace(/\.$/, '')] || num[String(+h.replace(/,/g, ''))] || (h.replace(/\D/g, '').length >= 5 && z.indexOf(h.replace(/,/g, '').replace(/\.$/, '')) >= 0)) return h; n++; return '[확인 필요: 숫자]'; });
        return { t: out.replace(/\u0001/g, ''), n: n };
    }
    // 자료에 없는 약속("바로 반영하겠습니다")은 문장째 뺀다 — 같은 일을 하겠다고 내가 적은 적이 있으면 둔다
    function unpromise(body, src) {
        var z = String(src).replace(/\s+/g, '');
        return String(body).split('\n').map(function (l) { return l.split(/(?<=[.!?])\s+/).filter(function (s) { var m = /([가-힣]{2,})\s*(?:해\s*)?(?:하도록\s*)?(?:하|드리)겠습니다/.exec(s); if (!m || /감사|부탁|말씀|연락|기다리/.test(m[1])) return true; var v = m[1].slice(-2); return new RegExp(v + '(을|를)?(하도록)?(하|드리)(겠|도록)').test(z); }).join(' '); }).join('\n').replace(/\n{3,}/g, '\n\n').trim();
    }
    // 상대가 물은 말 — AI 가 "잘 받았습니다" 로 넘기지 못하게 코드가 뽑아, 답이 없으면 빈칸으로 남긴다
    // 첫 줄은 내가 늘 쓰는 모양으로 — "안녕하십니까 ○○○ 입니다. △△△ 책임님 !" (실제 229통 중 196통)
    function greet(body, my) {
        if (!my) return body; var ti = '(?:\\s*(?:책임매니저|책임|매니저|팀장|부장|차장|과장|이사|선임|수석|대표|연구소장|소장|조장))?', nm = '[가-힣]{2,4}' + ti + '\\s*님', ns = nm + '(?:\\s*,\\s*' + nm + ')*';
        var m = new RegExp('^\\s*(?:(' + ns + ')\\s*[!,.]?\\s*)?안녕하(?:십니까|세요)\\s*[.,!]?\\s*' + my + '(?:\\s*(?:책임매니저|책임|매니저))?\\s*입니다\\s*[.!]?\\s*(?:(' + ns + ')\\s*[!,.]\\s*)?').exec(String(body || '')); if (!m) { m = new RegExp('^\\s*(' + ns + ')\\s*[!,.]\\s*').exec(String(body || '')); return m ? '안녕하십니까 ' + my + ' 입니다. ' + m[1].replace(/\s+님/g, '님') + ' !\n' + body.slice(m[0].length) : body; }
        var who = (m[1] || m[2] || '').replace(/\s+님/g, '님'); return '안녕하십니까 ' + my + ' 입니다.' + (who ? ' ' + who + ' !' : '') + '\n' + body.slice(m[0].length);
    }
    // 영어 글에서 근거 없는 "확인하고 있으며 알려 드리겠다" 를 뺀다
    function enNo(b) { return /[가-힣]/.test(String(b).replace(/\[확인 필요[^\]]*\]/g, '')) ? b : String(b).replace(/(^|[.!?\]]\s+|\n)We (?:are|will be) (?:still |currently |also )?(?:checking|reviewing|working on)\b[^.\n]*\.?/g, '$1').replace(/(^|[.!?\]]\s+|\n)We (?:will|'ll) (?:update|inform|get back to|let) you\b[^.\n]*\.?/g, '$1').replace(/\n{3,}/g, '\n\n'); }
    // 🔴 회사 밖으로 나가는 글에 사내 말이 섞였나 — 원가·결재 사정, 상대가 말한 적 없는 다른 업체 이름. 실제로 밖에 보낸 48통에는 한 번도 없던 말들
    function outOf(s) { return emails(s).filter(function (e) { return !/@kortek\.(co\.kr|vn|com)$/.test(e); }); }
    function leak(G, c) {
        if (!G || c.kind === 'apv') return []; var o = outOf(c.to + ',' + (c.cc == null ? fitCc(ccOf(G, c)).join(',') : c.cc)); if (!o.length) return [];
        var x = c.x || {}, src = (x.se && outOf(x.se).length) || (x.mine && outOf(x.to).some(function (e) { return o.indexOf(e) >= 0; })) ? x.sj + ' ' + String((x.m && x.m.body2000) || x.b) : '', t = c.subject + '\n' + c.body + (src || x.mine ? '' : '\n' + quote(c)), h = {}, dm = o.join(' ');
        return (t.match(P.inside) || []).concat(firms(t).filter(function (w) { return /[가-힣]/.test(w); }), others(G, t, dm)).map(function (w) { return w.trim(); }).filter(function (w) { return w && !h[w] && (h[w] = 1) && src.toLowerCase().indexOf(w.toLowerCase()) < 0 && dm.indexOf(w.toLowerCase()) < 0; }).slice(0, 8);
    }
    // 내 메일에 나오는 다른 회사(메일 주소의 회사 이름)가 글에 적혔나 — 목록을 적어 두지 않고 주소에서 읽는다
    function others(G, t, dm) {
        if (!G.DM) { var h = {}; Object.keys(G.AD || {}).forEach(function (n) { Object.keys(G.AD[n]).forEach(function (e) { var d = (e.split('@')[1] || '').split('.')[0]; if (d.length >= 4 && !/^(kortek|korvina|gmail|naver|daum|hanmail|nate|kakao|hotmail|outlook|yahoo|mail|email|info|element$|unde$)/.test(d)) h[d] = 1; }); }); G.DM = Object.keys(h); }
        var z = String(t).replace(/[\w.+\-]+@[\w.\-]+|https?:\S+/g, ' ').toLowerCase(); return G.DM.filter(function (d) { return dm.indexOf(d) < 0 && new RegExp('(^|[^a-z0-9])' + d + '(?![a-z0-9])').test(z); });
    }
    function leakHtml(c) { var L = leak(RUN.G, c); return L.length ? '<div style="margin-top:4px;padding:4px 8px;border:1px solid #d32f2f;border-radius:6px;color:#d32f2f;font-size:11.5px;">🔴 회사 밖으로 나가는 글에 사내 말이 있습니다: <b>' + esc(L.join(' · ')) + '</b> — 빼거나 고친 뒤 보내세요.</div>' : ''; }
    // 보내 준 자료를 내가 봤는지는 모른다 — "파일을 확인했습니다" 는 "잘 받았습니다" 로
    function gotIt(b) { return String(b).replace(/(파일|자료|결과\S{0,2}|첨부\S{0,2}|사양서|도면|내용|단가|메일)\s*(을|를|은|는|도)?\s*(모두\s*|잘\s*)?확인(하였|했)(습니다\.?|으며\s*,?|고\s*,)/g, function (m, n, j) { return n + (j === '은' || j === '는' || j === '도' ? j : '') + ' 잘 받았습니다.'; }); }
    function reSubj(s) { return 'RE: ' + cut(String(s || '').replace(/^\s*((re|fw|fwd|답장|회신|전달)\s*[:：]\s*)+/i, '').trim(), 120); }
    // 주소록에 없는 분(업체)은 내가 전에 부른 직함으로 — "장○○ 부장님 !"
    function honBy(n, L) {
        var h = hon(n); if (h !== n + '님') return h; var re = new RegExp(String(n).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*(책임매니저|책임|매니저|팀장|부장|차장|과장|대리|이사|상무|전무|대표|실장|소장|사장)\\s*님'), t = '';
        (L || []).forEach(function (y) { var m = y.mine && re.exec(y.b); if (m) t = m[1]; }); return t ? n + ' ' + t + '님' : h;
    }
    function hon(n) { var a = window._addrFindByName && window._addrFindByName(n); return n + (a && a.title ? ' ' + a.title.replace('책임매니저', '책임') : '') + '님'; }
    function questions(t) { return String(t).split(/(?<=[.!?…])\s*|\s{2,}|\n+/).map(function (s) { return s.trim(); }).filter(function (s) { return s.length >= 6 && s.length <= 140 && /할지\s*[….?]*$|(할까|될까|인가|나요|까요|을지|는지\s*요?)\s*[….]*[?？]|[A-Za-z][^?]{8,}\?$/.test(s) && !/진행하고\s*있는지$/.test(s); }).slice(0, 3); }
    function holdQ(body, qs) {
        if (!qs.length || /\[확인 필요/.test(body)) return body; var h = qs.map(function (s) { return (s.length > 45 && !/[?？]|할지|까요/.test(s) ? '[확인 필요: 부탁하신 내용에 대한 답]' : '[확인 필요: "' + cut(s.replace(/["\[\]]/g, ''), 60) + '" 에 대한 답]'); }).join('\n'), L = String(body).split('\n'), i = L.length;
        while (i > 1 && (!L[i - 1].trim() || /^(수고|감사|고맙|best regards|regards|thank|sincerely)|(드림|올림)\s*$/i.test(L[i - 1].trim()) || L[i - 1].trim().length < 6)) i--; L.splice(i, 0, h); return L.join('\n');
    }
    // 부탁받은 일에 "확인했습니다" 로만 끝난 글은 답이 아니다 → 부탁한 말을 빈칸으로 되살린다
    function holdAck(body, asked) {
        if (!asked.length || /\[확인 필요/.test(body)) return body; var L = String(body).split('\n').map(function (s) { return s.trim(); }).filter(function (s) { return s && !/^(안녕|수고|감사합니다|고맙|hi\b|hello|dear|best|regards|thank)|입니다\.?$|님\s*[!,.]?$/i.test(s); });
        return L.length && !L.every(function (s) { return /(확인|검토|접수|인지)\s*(했|하였|해\s*보)|잘\s*받았|문의.{0,12}(감사|받았)|(감사(합|드립)니다|고맙습니다)\s*[.!]*$/.test(s) && s.length < 90; }) ? body : /(확인|검토)\s*(을|를)?\s*부탁/.test(asked[0]) && !/[?？]|할지|까요/.test(asked[0]) ? holdQ(body, [asked[0]]).replace(/\[확인 필요: "[^\]]*\]/, CK9) : holdQ(body, [asked[0]]);
    }
    // 주소록에 직함이 없으면 그 메일의 서명에서 — "부장 홍길동" · "홍길동 부장"
    function selfTitle(b) { var m = /(연구소장|본부장|대표이사|부사장|사장|전무|상무)\s*입니다/.exec(String(b || '').slice(0, 90)); return m ? m[1] : ''; }
    function sigTitle(n, b) { if (!/^[가-힣]{2,4}$/.test(n)) return ''; var T = '(대표이사|대표|사장|이사|부장|차장|과장|팀장|책임|선임|수석|매니저|대리)', m = new RegExp(T + '\\s*' + n + '|' + n + '\\s*' + T).exec(b); return m ? m[1] || m[2] : ''; }
    // 빈칸마다 고를 답 — 자료에 없는 숫자가 든 답은 버린다
    // 앱이 모르는 사실(사용처·원인·번호…)을 묻는 빈칸에는 고를 답을 두지 않는다 — "없습니다" 를 눌러 보내면 틀린 답이 된다
    function fact(b) { var s = String(b).replace(/^\[확인 필요:?\s*|\]$/g, '').trim(); return !/여부|가능|상태|진행|의견|결과|선행/.test(s) && (/(사용처|원인|번호|날짜|버전|사양|주소)$/.test(s) || /^[A-Z0-9][A-Z0-9_>.,@\-\/ ]*$/.test(s)); }
    var CK9 = '[확인 필요: 확인한 결과]';
    function options(t, body, src) {
        var B = blanks(body), z = function (s) { return String(s).replace(/^\[?확인 필요:?/, '').replace(/[^0-9A-Za-z가-힣]+/g, ''); }, L = String(t || '').split('\n').map(function (l) { return l.replace(/^\s*[-·*\d.)]+\s+/, '').split('|').map(function (s) { return s.trim(); }); }).filter(function (p) { return p.length > 1; });
        return B.map(function (b, i) {
            var p = L.filter(function (x) { var k = z(x[0]); return k && (z(b).indexOf(k) >= 0 || k.indexOf(z(b)) >= 0); })[0] || (L.length === B.length ? L[i] : null), h = {};
            if (b === CK9) return { b: b, a: ['확인했습니다. 특이 사항 없습니다.', '검토 후 따로 회신드리겠습니다.'] };
            return { b: b, a: (p ? p.slice(1) : []).filter(function (s) { if (!/[가-힣]/.test(String(body).replace(/\[확인 필요[^\]]*\]/g, '')) && /[가-힣]/.test(s)) return false;   // 영어 글에 한국어 답을 넣지 않는다
                return s.length >= 3 && s.length <= 90 && !/[\[\]]/.test(s) && !/(아래|하기|다음)(와|과)\s*같/.test(s) && !h[s] && (h[s] = 1) && ground(s, src).n === 0; }).slice(0, 3) };
        }).filter(function (o) { return o.a.length > 1 && !fact(o.b); });   // 하나뿐이면 고를 것이 아니다
    }
    function fillBlank(body, b, a) { var i = String(body).indexOf(b); if (i < 0) return body; var rest = body.slice(i + b.length); if (/[.!?]$/.test(a)) rest = rest.replace(/^\s*(입니다|임)?\s*\./, '').replace(/^\s*입니다(?=\s|$)/, ''); if (/[A-Za-z][A-Za-z ,\d]*,\s*$/.test(body.slice(0, i))) a = a.replace(/^(We|The|It|This|Our|These|There)\b/, function (w) { return w.toLowerCase(); }); return body.slice(0, i) + a + rest; }
    // ➡️ 내 일이 아닌 것을 다른 분께 — 글은 코드가 쓴다(부탁한 말과 받은 글을 그대로). 누구에게 넘길지는 사람이 정한다
    function forward(G, c, names) {
        var N = names.split(/[,、·\s]+(?:님|책임|매니저|팀장|부장|이사)?/).map(function (n) { return n.replace(/(님|책임님?|매니저님?|팀장님?|부장님?|이사님?|께|에게|한테)+$/, '').trim(); }).filter(Boolean).slice(0, 4), no = N.filter(function (n) { return !mailOf(G, n); }); if (!N.length || no.length) return { no: no }; var me8 = N.filter(function (n) { return mailOf(G, n) === ((c.x && emails(c.x.se)[0]) || ''); }); if (me8.length) return { self: me8[0] };
        var ti = function (n) { var a = window._addrFindByName && window._addrFindByName(n); return n + ' ' + (a && a.title ? a.title.replace('책임매니저', '책임') : '') + '님'; }, x = c.x || {};
        return { to: N.map(function (n) { return mailOf(G, n); }).join(', '), who: N.join(', '), why: '받은 요청을 ' + N.join(', ') + ' 님께 넘기기 — ' + cut(c.why || c.sj, 50), subject: 'FW: ' + cut(c.sj.replace(/^((re|fw|fwd|회신|전달)\s*[:：]\s*)+/i, ''), 120), body: '안녕하십니까 ' + (G.my || '') + ' 입니다.\n' + N.map(ti).join(', ').replace(/ 님/g, '님') + ' !\n하기와 같은 요청을 받았습니다. 검토 후 회신 부탁드립니다.\n수고하십시요.\n\n----- 받은 메일 -----\n' + c.who + ' · ' + md(c.t) + ' · ' + c.sj + '\n' + hideCard(x.b || c.txt).slice(0, P.bodyMax) };
    }
    // 📬 답장할 것은 없지만 내가 부탁한 일에 온 답 — 실제로는 절반쯤 다른 분께 다음 일을 넘겼다. 묻어 두지 않고 꺼낸다
    function askedOf(G, c) { var x = c.x; if (!x || c.kind !== 'reply') return null; var ae = mailsOf(G, x)[0] || emails(x.se)[0]; return rel(G, c.k).filter(function (y) { return y.mine && y.t < x.t && x.t - y.t < P.gotDays * DAY && ae && emails(y.to + ',' + y.cc).indexOf(ae) >= 0 && /(부탁|요청|주세요|주시|까요|\?)/.test(y.b); }).sort(function (a, z) { return z.t - a.t; })[0] || null; }
    // 같은 줄기에서 자주 나온 분 셋(내가 이름을 부른 분 먼저) — 단추일 뿐, 고르는 것은 사람
    function nextWho(G, c) {
        var x = c.x, ae = mailsOf(G, x)[0] || emails(x.se)[0], S = {}, self = bookName(ae) || nmOf(x.w), book = bookOf(), add = function (e, w) { if (!e || e === ae || e.split('@')[0] === G.id) return; var n = bookName(e); if (n && n !== self && !/팀/.test(n) && mailOf(G, n)) S[n] = (S[n] || 0) + w; };
        rel(G, c.k).filter(function (y) { return y.t <= x.t; }).forEach(function (y) { add(emails(y.se)[0], 1); emails(y.to).forEach(function (e) { add(e, 1); }); emails(y.cc).forEach(function (e) { add(e, .3); }); if (y.mine) book.forEach(function (a) { if (a.name !== a.dept && a.name.length >= 3 && String(y.b).slice(0, 90).indexOf(a.name) >= 0) add(String(a.email).toLowerCase(), 6); }); });
        return Object.keys(S).sort(function (a, z) { return S[z] - S[a]; }).slice(0, 3);
    }
    // 🏖 답장이 아닌 건(기다리는 답·멈춘 결재·기한 요청)을 자리 비우는 동안 맡기는 글 — 코드가 쓴다. 기간은 앱이 모르므로 비워 둔다
    var AWAY9 = '[확인 필요: 자리 비우는 기간]';
    function ecoTurn(d) { var w = String(d.currentUsers || '').trim().split(/[\s,]+/).filter(Boolean).join(', '); return cut(String(d.title).split(/\s\/\s/)[0].replace(/^\[[^\]]*\]\s*/, '').trim(), 50) + '(' + (isEco9(d) ? '설계변경' : '원자재 승인') + ', 지금 ' + w + ' 님 차례)'; }
    /* 🏖 "내일부터 연차인데 인계 메일 써줘"(2026-12-30) — 메일 한 통을 달라는데 넘길 일 열아홉 건이 두 번 나왔고, 자리를 비우는 동안 닥치는 생산이 빠졌다.
       코드가 한 통으로 쓴다. 받는 분과 돌아오는 날은 앱이 모르므로 비워 둔다 */
    function absMailQ(q) { q = String(q || ''); return q.length <= 60 && /연차|휴가|출장|부재|자리\S{0,2}\s*비|없는\s*동안/.test(q) && /인계|넘길|넘기는|맡길|맡기는|부탁/.test(q) && /(메일|글)\S{0,2}\s*(한\s*통\s*|좀\s*|초안\s*)?(써|작성|만들)/.test(q) && !/(연차|휴가|출장)\s*(신청|결재|보고)/.test(q) && !/[가-힣]\s*님|\d+\s*번|프로젝트|신청/.test(q); }
    function absWhen(q, now) {
        var d = new Date(now); d.setHours(0, 0, 0, 0); var y = d.getFullYear(), day = function (a, b) { var x = +new Date(y, a - 1, +b); return x < +d - 60 * DAY ? +new Date(y + 1, a - 1, +b) : x; }, D = [], m, re = /(\d{1,2})\s*[\/월]\s*(\d{1,2})/g; while ((m = re.exec(q))) D.push({ d: day(m[1], m[2]), end: /^\s*일?\s*까지/.test(q.slice(re.lastIndex)) });
        var a = /모레/.test(q) ? +d + 2 * DAY : /내일/.test(q) ? +d + DAY : /오늘/.test(q) ? +d : 0, s = D.filter(function (x) { return !x.end; }), e = D.filter(function (x) { return x.end; })[0]; if (!a && s[0]) { a = s[0].d; if (!e && s[1]) e = s[1]; }
        return { a: a, b: e && e.d >= (a || +d) ? e.d : 0, w: (/연차|휴가|출장/.exec(q) || [''])[0] };
    }
    function absMail(d, W, now) {
        var G = d.G, t = new Date(now); t.setHours(0, 0, 0, 0); t = +t; var z = (W.b || t + 10 * DAY) + 2 * DAY, C = d.C.filter(function (c) { return !hid((mem().seen || {})[c.key], now); }).sort(function (a, b) { return b.score - a.score; }), sb = function (c) { return cut(String(c.sj).replace(/^((re|fw|fwd|회신|전달)\s*[:：]\s*)+/i, ''), 60); }, n = 0, out = [], sec = function (h, L) { if (L.length) out.push('[' + h + ']\n' + L.map(function (s) { return ++n + '. ' + s; }).join('\n')); };
        var P9 = (d.plan || []).filter(function (p) { return !p.say && p.due >= t && p.due <= z; }).sort(function (a, b) { return a.due - b.due; }), stop = C.filter(function (c) { return (c.eco9 && c.eco9 <= z) || (c.vw9 && c.vw9 <= z) || (c.apw && c.apw <= z); });
        sec('그동안 닥치는 생산', P9.map(function (p) { return md(p.due) + ' ' + p.no.join(', ') + ' 생산 예정' + (p.prep ? ' (사전 조립·검토 ' + md(p.prep) + ')' : '') + ' — ' + md(p.t) + ' 일정 메일 기준' + (p.nw ? ', ' + md(p.nw.t) + ' 에 새 일정 메일이 왔으니 날짜를 확인해 주세요' : ''); }).concat(stop.map(function (c) { var s = handSay(c); return s[0] + '\n   → ' + s[1]; })));
        var rep = C.filter(function (c) { return c.kind === 'reply'; }), cost = rep.filter(function (c) { return /^전표 처리/.test(shortOf('reply', c)); });
        rep = rep.filter(function (c) { return cost.indexOf(c) < 0 && !(/참조로 받음/.test(todoLine(G, c)) && now - c.t > 14 * DAY); }).sort(function (a, b) { return (b.soon ? 1 : 0) - (a.soon ? 1 : 0) || (b.t > now - 7 * DAY ? 1 : 0) - (a.t > now - 7 * DAY ? 1 : 0) || b.score - a.score; });
        var wait = C.filter(function (c) { return stop.indexOf(c) < 0 && !c.shipc && !c.eco9 && !c.vw9 && !c.apw && (c.kind === 'nudge' || c.kind === 'apv'); });
        sec('답이 오면 확인해 주실 것', wait.slice(0, 4).map(function (c) { return sb(c) + '\n   → ' + handSay(c)[0]; })); sec('저 대신 답해 주실 것', rep.slice(0, 4).map(function (c) { return sb(c) + '\n   → ' + md(c.t) + ' ' + cut(c.who, 30) + (/[가-힣]$/.test(c.who) ? ' 님' : '') + ' 메일' + (c.soon ? ', ' + md(c.soon) + ' 조립 전에 필요합니다' : ''); }));
        var per = (W.a ? md(W.a) + '부터 ' : '[확인 필요: 시작일]부터 ') + (W.b ? md(W.b) : '[확인 필요: 마지막 날]') + '까지', more = Math.max(0, wait.length - 4) + Math.max(0, rep.length - 4);
        var mail = '제목: [업무 부탁] ' + (G.my || '') + ' 부재 중 챙겨 주실 일\n\n안녕하십니까 ' + (G.my || '') + ' 입니다.\n[확인 필요: 받는 분] 님 !\n' + per + ' 자리를 비웁니다. 그동안 아래를 챙겨 주시기 바랍니다.\n\n' + (out.join('\n\n') || '챙겨 주실 일은 따로 없습니다.') + '\n\n급한 일은 전화 주시기 바랍니다.\n수고하십시요.';
        var self = ((d.turn || {}).L || []).map(function (x) { return '결재: ' + cut(x.sj, 60); }).concat((d.sys || []).filter(function (x) { return x.due && x.due <= z; }).map(function (x) { return '시스템 입력: ' + cut(x.sj, 50) + ' (' + md(x.due) + ' 까지)'; }), cost.map(function (c) { return shortOf('reply', c); }), C.filter(function (c) { return c.shipc; }).map(function (c) { return cut(c.who, 20) + ' 님께 출하일 확인: ' + sb(c); }), (d.boss || []).length ? ['팀장님이 맡기신 일 ' + d.boss.length + '건을 어떻게 할지'] : []);
        var off = []; try { off = coverOf(G, { a: W.a || t, b: z }, now).map(function (o) { return o.nm + '(' + coverWhen(o) + ')'; }); } catch (e) { off = []; }
        return '🏖 **인계 메일 초안입니다**(보내지 않았습니다)\n\n' + mail + '\n\n---\n' + (self.length ? '**떠나기 전에 직접 하실 것**(메일에 넣지 않았습니다)\n' + self.map(function (s) { return '- ' + s; }).join('\n') + '\n\n' : '') + (off.length ? '**맡길 분을 정하실 때** 이분들도 자리를 비웁니다: ' + off.join(', ') + '\n\n' : '') + (more ? '덜 급한 ' + more + '건은 뺐습니다. "자리 비울 때 넘길 일 정리해줘" 라고 하시면 모두 봅니다. ' : '') + '받는 분' + (W.a && W.b ? '은' : '과 날짜는') + ' 앱이 정하지 않으니 채워 주세요.';
    }
    function handSay(c) {
        var w = cut(c.who, 40);
        // 여쭤볼 분(올린 분)과 지금 차례인 분은 다르다. 상대가 쓴 메일을 '내가 부탁했다' 로 적지 않는다(2026-12-30)
        if (c.eco9 && c.ecoO) return [c.ecoO.D.map(ecoTurn).join(', ') + ' — 아직 결재 중입니다.', md(c.eco9) + ' 생산 전에 결재가 끝나는지 봐 주시고, 안 끝나면 차례인 분께 전화로 확인해 주시기 바랍니다.'];
        if (c.arr9) return [md(c.arr9.d) + ' 에 들어오기로 한 부품(' + c.arr9.parts + ', ' + md(c.vw9) + ' 생산)이 왔다는 글을 찾지 못했습니다.', '들어왔는지, 아직이면 언제 오는지 ' + w + ' 님께 확인해 주시기 바랍니다.'];
        if (c.vw9) return [md(c.t) + ' 메일에 ' + w + ' 님이 설계변경(' + cut(String(c.sj).replace(/^올리기로 한 설계변경 — /, ''), 45) + ', ' + md(c.vw9) + ' 생산)을 올리겠다고 하셨는데, 결재 문서함에서 찾지 못했습니다.', '올리셨는지 ' + w + ' 님께 확인해 주시기 바랍니다.'];
        if (c.voc9) return [md(c.t) + ' 메일에 ' + w + ' 님이 설계변경을 올리겠다고 하셨는데 결재 문서함에서 찾지 못했습니다. 생산에 쓰는 것은 다른 결재 문서에 있다고 하셨습니다.', '올리셨는지 ' + w + ' 님께 확인해 주시기 바랍니다.'];
        if (c.apw) return [md(c.t) + ' 메일 뒤로 고객이 승인했다는 글을 찾지 못했습니다.', md(c.apw) + ' 생산 전에 ' + w + ' 님께 승인 여부를 확인해 주시기 바랍니다.'];
        if (c.shipc) return ['고객에게 말한 출하일이 생산일보다 빠릅니다. 아직 여쭙지 않았습니다.', w + ' 님께 출하일을 다시 알릴지 확인해 주시기 바랍니다.'];
        if (heWrote(c) && !c.prom) return [md(c.t) + ' 에 ' + w + ' 님이 쓴 메일 뒤로 소식을 찾지 못했습니다.', w + ' 님께 확인해 주시기 바랍니다.'];
        if (c.kind === 'apv') return [md(c.t) + ' 에 올린 결재가 지금 ' + w + ' 님 차례에 있습니다.', '결재가 끝나거나 되돌아오면 확인해 주시기 바랍니다.'];
        var late9 = c.due && c.due < t00();   // 지난 기한을 '까지 회신해야 합니다' 로 적지 않는다
        if (c.kind === 'due' || c.kind === 'list') return [(late9 ? '기한(' + md(c.due) + ')이 지났고, 회신한 기록을 찾지 못했습니다.' : c.due ? md(c.due) + ' 까지 회신해야 합니다.' : '회신할 날은 적혀 있지 않습니다.') + (c.deleg ? ' 팀에 자료를 부탁해 두었고 아직 다 모이지 않았습니다.' : ''), c.deleg ? (late9 ? '모인 답을 취합해 회신해 주시기 바랍니다.' : '모인 답을 취합해 기한 안에 회신해 주시기 바랍니다.') : late9 ? '회신이 필요한지 확인하고 답해 주시기 바랍니다.' : '기한 안에 회신해 주시기 바랍니다.'];
        if (c.kind === 'nudge') return [c.prom ? md(c.prom.d) + ' 까지 하시겠다는 ' + w + ' 님의 답을 받았고, 그 뒤 소식을 찾지 못했습니다.' : md(c.t) + ' 에 ' + w + ' 님께 부탁드렸고, 아직 답을 찾지 못했습니다.', '답이 오면 확인해 주시고, 급하면 ' + w + ' 님께 다시 여쭤 주시기 바랍니다.'];
        return [md(c.t) + ' 에 ' + w + ' 님께 받은 메일이고, 아직 답하지 않았습니다.', '내용을 보시고 회신해 주시기 바랍니다.'];
    }
    function handNote(G, c, names) {
        var f = forward(G, Object.assign({}, c, { x: null }), names); if (!f.to) return f; var s = handSay(c), ti = f.body.split('\n')[1];
        return { to: f.to, who: f.who, why: f.who + ' 님께 맡기기 — ' + cut(c.why || c.sj, 50), subject: '[업무 인계] ' + cut(c.sj.replace(/^((re|fw|fwd|회신|전달)\s*[:：]\s*)+/i, ''), 110), body: '안녕하십니까 ' + (G.my || '') + ' 입니다.\n' + ti + '\n' + AWAY9 + ' 자리를 비웁니다. 그동안 아래 건을 챙겨 주시기 바랍니다.\n\n- 건: ' + cut(c.sj, 110) + '\n- 지금: ' + s[0] + '\n- 부탁드릴 일: ' + s[1] + '\n\n수고하십시요.' };
    }
    // "5번 말고 ○○ 님한테 물어보는 걸로" — AI 에 맡겼더니 묻는 글이 아니라 엉뚱한 인사를 썼고, 원래 메일의 카드번호가 새 분께 딸려 갔다(2026-12-29) → 코드가 쓰고 원래 메일은 안 붙인다
    function askNote(G, c, name, to) {
        var a = window._addrFindByName && window._addrFindByName(name), as = [].concat(c.asked || []).filter(Boolean)[0], sj = cut(String(c.sj).replace(/^((re|fw|fwd|회신|전달)\s*[:：]\s*)+/i, ''), 110), cost = c.co9 && (c.over9 || c.lateCost);
        return { who: name, to: to, cc: '', fwd: 1, opts: [], state: '', open: true, why: name + ' 님께 먼저 여쭙기 — ' + cut(c.sj, 50), subject: (cost ? '[비용 처리 문의] ' : '[문의] ') + sj, body: '안녕하십니까 ' + (G.my || '') + ' 입니다.\n' + name + (a && a.title ? ' ' + a.title.replace('책임매니저', '책임') : '') + '님 !\n아래 건으로 여쭙습니다.\n- 건: ' + sj + '\n- 받은 글: ' + md(c.t) + ' ' + String(c.was ? c.was.who : c.who).split(',')[0] + ' 님' + (as ? ' "' + cut(hideCard(as), 140) + '"' : '') + '\n' + (cost ? '부서의 비용 마감이 지났는데, 회사 전체 마감(' + md(c.co9) + ') 전에 아직 넣을 수 있는지 알려 주시기 바랍니다. 넣을 수 있으면 제가 준비할 것도 함께 부탁드립니다.' : '이 건을 어떻게 진행하면 될지 알려 주시기 바랍니다.') + '\n수고하십시요.' };
    }
    // 이 일을 아는 분 — 같은 메일을 주고받은 분일 뿐, 맡을 분을 앱이 정하지 않는다
    function knows(G, c) { try { return c.x ? nextWho(G, c).filter(function (n) { return String(c.who).indexOf(n) < 0; }).slice(0, 2) : []; } catch (e) { return []; } }
    // 명단 메일은 원문을 여든 통 넘게 읽어 20초쯤 걸린다(2026-12-30 실측) → 넘길 일부터 내고, 명단에서 나온 것은 뒤에 한 번 더 알린다
    function handOut(R) {
        var lastU = function () { return (window._ganttQaHistory || []).filter(function (m) { return m.role === 'user'; }).slice(-1)[0]; }, u9 = lastU(), n = R.L.length; say(handText() + (R.wl ? '\n\n⏳ 회신 명단이 붙은 메일은 아직 찾는 중입니다. 넘길 것이 있으면 이어서 알려 드립니다.' : '')); if (!R.wl) return;
        (async function () { for (var a = Date.now(); R.wait && Date.now() - a < 6e4;) await new Promise(function (z) { setTimeout(z, 300); }); if (RUN !== R || lastU() !== u9) return; var A = R.L.slice(n).filter(function (c) { return c.state !== 'skip'; }); if (A.length) say('📑 회신 명단이 붙은 메일에서 ' + A.length + '건이 더 나왔습니다.\n' + A.map(function (c) { var s = handSay(c); return '- ' + (R.L.indexOf(c) + 1) + '번 ' + cut(c.sj, 80) + '\n   - 지금: ' + s[0] + '\n   - 맡길 말: ' + s[1]; }).join('\n')); })();
    }
    function handText() {
        var A = RUN.L.filter(function (c) { return c.state !== 'skip' && c.state !== 'sent'; }), li = function (c, n) { var s = handSay(c), k = knows(RUN.G, c); return n + ' **' + cut(c.why || c.sj, 74) + '**\n   - 지금: ' + s[0] + '\n   - 맡길 말: ' + s[1] + (k.length ? '\n   - 이 일을 아는 분: ' + k.join(', ') : ''); };
        var sy = RUN.drop.sys || [], tn = RUN.G.turn || { L: [] };
        return '🏖 **자리 비우실 때 넘길 일 ' + A.length + '건**' + (RUN.rest.length ? ' · 덜 급한 것 ' + RUN.rest.length + '건' : '') + '\n\n' + A.map(function (c) { return li(c, (RUN.L.indexOf(c) + 1) + '.'); }).join('\n') + (RUN.rest.length ? '\n\n**덜 급한 것**\n' + RUN.rest.map(function (c) { return '- ' + cut(String(c.sj).replace(/^((re|fw|fwd|회신|전달)\s*[:：]\s*)+/i, ''), 70) + ' — ' + handSay(c)[0]; }).join('\n') : '')
            + (tn.L.length ? '\n\n**떠나기 전에 결재하실 것** ' + tn.L.length + '건\n' + tn.L.slice(0, 8).map(function (d) { return '- ' + turnSay(d); }).join('\n') : tn.err ? '\n\n내 차례인 결재는 그룹웨어를 읽지 못해 확인하지 못했습니다.' : '\n\n지금 내 차례인 결재는 없습니다.')
            + ((RUN.drop.boss || []).length ? '\n\n**팀장님이 맡기신 일** — 떠나기 전에 어떻게 할지 정해 주세요\n' + RUN.drop.boss.map(function (o) { return '- ' + bossLine(o); }).join('\n') : '')
            + (sy.length ? '\n\n**떠나기 전에 직접 하실 것**(시스템에 적는 일이라 넘길 수 없습니다)\n' + sy.map(function (x) { return '- ' + md(x.t) + ' ' + cut(x.sj, 60) + nthSay(x); }).join('\n') : '')
            + '\n\n맡을 분과 비우시는 기간은 앱이 정하지 않습니다. "이 일을 아는 분" 은 같은 메일을 주고받은 분입니다.\n맡기는 글은 "' + (A.length ? RUN.L.indexOf(A[0]) + 1 : 1) + '번 넘겨줘: 이름" 이라고 하시면 씁니다. 보내지는 않습니다.';
    }
    function pass(G, c, name) {
        var a = window._addrFindByName && window._addrFindByName(name), q = '[확인 필요: 부탁할 일]', from = bookName(mailsOf(G, c.x)[0]) || nmOf(c.x.w);
        c.no0 = c.no; delete c.no; c.got = from; c.who = name; c.to = mailOf(G, name); c.why = from + ' 님의 답을 ' + name + ' 님께 전하기'; c.quote = c.asked = c.impact = ''; c.state = ''; c.opts = [{ b: q, a: ['업무 참고 부탁드립니다.', '검토 후 회신 부탁드립니다.', '일정 확인 후 회신 부탁드립니다.'] }];
        c.body = c.body0 = '안녕하십니까 ' + (G.my || '') + ' 입니다. ' + name + (a && a.title ? ' ' + a.title.replace('책임매니저', '책임') : '') + '님 !\n하기와 같이 ' + from + '님께서 회신 주셨습니다.\n' + q + '\n수고하십시요.'; c.cc = null; return c;
    }
    // 이미 지난 모임의 발표·참석 준비를 부탁한 것 — AI 가 어떤 때는 빼고 어떤 때는 초안을 써서 목록이 매번 달랐다(세 번에 두 번, 2026-12-29)
    function meetPast(asked, src, now) {
        var A = (asked || []).filter(function (s) { return s; }); if (!A.length || !A.every(function (s) { return /발표|참석|참가/.test(s) && !/자료|공유|회의록|송부|회신|보내/.test(s); })) return '';
        var re = /(\d{1,2})\s*[\/월]\s*(\d{1,2})\s*일?\s*(?:\([월화수목금토일]\))?\s*(?:오전|오후)?\s*\d{1,2}\s*(?::\s*\d{2}|시)/g, m, d9 = 0, n = new Date(now); while ((m = re.exec(String(src || '')))) { var near = String(src).slice(Math.max(0, m.index - 80), m.index + 80); if (!/모임|회의|세미나|설명회|발표회|행사/.test(near)) continue; var d = new Date(n.getFullYear(), m[1] - 1, +m[2]); if (d - n > 200 * DAY) d.setFullYear(d.getFullYear() - 1); if (n - d > 200 * DAY) d.setFullYear(d.getFullYear() + 1); d9 = Math.max(d9, +d); }
        return d9 && d9 + DAY <= now ? (new Date(d9).getMonth() + 1) + '/' + new Date(d9).getDate() + ' 모임이 이미 지났습니다' : '';
    }
    /* 🏭 곧 생산할 제품의 문제를 다시 여쭐 때는 언제까지 답이 필요한지가 빠지면 안 된다(2026-12-30) — 제목·글의 제품 번호나 모델 이름, 제목 괄호 안 품번이 그 제품 부품표에 있을 때만 */
    function makeBy(G, c, plan, now) {
        if (c.kind !== 'nudge' || !c.x || !c.f || !/빛샘|불량|문제|이슈|시험|승인|변경|간섭|파손|탄화|황변|얼룩|issue|fail/i.test(c.sj + ' ' + (c.x.b || ''))) return null; var f = String(c.f).replace(/\.json$/, ''), U = befUnits(G, f), pn = (String(c.sj).match(/\(([A-Z0-9][A-Z0-9-]{6,})\)/) || [])[1] || '';
        return (plan || []).filter(function (p) { return !p.say && String(p.f).replace(/\.json$/, '') === f && p.due >= now - DAY && p.due <= now + 21 * DAY; }).sort(function (a, b) { return a.due - b.due; }).filter(function (p) {
            var z = befFit(c.sj + ' ' + own(c.x.b || ''), p.no, U, {}); return z > 0 || (z === 0 && pn && (G.S || []).some(function (s) { if (String(s.file).replace(/\.json$/, '') !== f) return false; var td = s.open ? window.tabData : s.td, B = (td && td.bomByUnit) || {}; return Object.keys(B).some(function (u) { return p.no.indexOf(String((B[u] || {}).material || '')) >= 0 && JSON.stringify(B[u]).indexOf(pn) >= 0; }); }));
        })[0] || null;
    }
    function makeLine(p) { return '이 제품(' + p.no.join(', ') + ')은 ' + (p.prep ? md(p.prep) + ' 사전 조립, ' : '') + md(p.due) + ' 생산 예정이라, 이대로 생산해도 되는지 ' + (p.prep ? md(p.prep) : md(p.due)) + ' 전에 확인이 필요합니다.'; }
    function makeTag(G, c) { try { var p = makeBy(G, c, G.PL9, t00()); return p ? '|' + p.no.join() + p.due : ''; } catch (e) { return ''; } }   // 전에 써 둔 초안에 생산일이 없으면 다시 쓴다
    /** 줄이거나 다듬으면서 답이 필요한 날이 사라졌으면 짧게 되돌려 넣는다(우리말 글만). old = 고치기 전 글 */
    // 줄이다가 문서 번호가 빠지면 받는 분이 어느 문서인지 모른다
    function keepNo9(b, old) { var N = (String(old || '').match(/\bEC[ON]\d{4}[A-Z]{2}\d{2}\b/g) || []).filter(function (n, i, A) { return A.indexOf(n) === i && String(b).indexOf(n) < 0; }); return N.length ? putLine(b, '- 문서: ' + N.join(', ')) : b; }
    function keepDue(b, old, p) {
        if (!p || !/[가-힣]/.test(b)) return b; var d = md(p.prep || p.due), has = function (s) { return new RegExp('(^|\\D)' + d.replace('/', '\\s*[/월]\\s*') + '(?!\\d)').test(s); };
        return has(old || '') && !has(b) ? putLine(b, '이 제품(' + p.no.join(', ') + ')은 ' + d + (p.prep ? ' 사전 조립' : ' 생산') + ' 전에 답이 필요합니다.') : b;
    }
    /** 영어 글의 내 이름 — 철자를 지어 적지 않고 메일 계정에서(abkim → AB Kim) */
    function enMe(b, id) {
        var m = /^([a-z]{1,2})(park|kim|lee|choi|jung|jeong|kang|cho|yoon|jang|lim|han|oh|seo|shin|kwon|hwang|ahn|song|hong)\d*$/.exec(String(id || '').toLowerCase()); if (!m || /[가-힣]{8,}/.test(b)) return b; var sn = m[2].charAt(0).toUpperCase() + m[2].slice(1);
        return String(b).replace(new RegExp('((?:this is|i am|i\'m|my name is|regards,|sincerely,|thank you[.,]?|thanks[.,]?)\\s+)(?:[A-Z][A-Za-z-]*\\s+){1,2}' + sn + '\\b', 'gi'), '$1' + m[1].toUpperCase() + ' ' + sn);
    }
    function putLine(b, l) { var A = String(b).replace(/\s+$/, '').split('\n'), i = A.length - 1; if (A.length > 1 && /^\s*(수고|감사|고맙)[^\n]{0,20}$/.test(A[i])) A.splice(i, 0, l); else A.push(l); return A.join('\n'); }
    async function draft(G, c, more) {
        c.src = c.src || await source(G, c); var d = mem(), n = new Date();
        var r = await window._qaPlainAi9(SYS, '[오늘] ' + n.getFullYear() + '-' + (n.getMonth() + 1) + '-' + n.getDate() + ' · 보내는 사람: ' + (G.my || '나') + '\n[할 일] ' + kindOf(c) + '\n[받는 사람] ' + String(c.who).split(', ').map(function (n) { var a = window._addrFindByName && window._addrFindByName(n); var ti = (String(c.who).indexOf(',') < 0 && c.kind === 'reply' && selfTitle(c.x && c.x.b)) || (a && a.title) || sigTitle(n, (c.x && c.x.b) || ''); return n + (ti ? ' ' + ti.replace('책임매니저', '책임') : ''); }).join(', ') + '\n\n[자료]\n' + c.src + '\n\n[내 말투 — 최근에 보낸 글]\n' + (tone(G, c) || '-') + (d.style.length ? '\n\n[내가 배우라고 한 것]\n' + d.style.map(function (s) { return '- ' + s.t; }).join('\n') : '') + (more ? '\n\n[지금 초안]\n' + c.body + '\n\n[고쳐 달라는 말 — 이 말에 적힌 사실은 써도 된다]\n' + more + (/짧|간단|간결|줄여/.test(more) ? '\n(첫 인사와 맺음말을 뺀 본문을 한두 문장으로 줄인다. 고마움·배경 설명·되풀이는 빼고, 부탁한 것과 [확인 필요] 는 남긴다. 지금 초안보다 짧아야 한다)' : '') : ''), 5000);
        var tg = function (k) { var z = new RegExp('<' + k + '>([\\s\\S]*?)(?:</' + k + '>|$)').exec(String(r || '')); return z ? z[1].trim() : ''; }, j = { no: /^no/i.test(tg('do')), why: tg('why'), impact: tg('impact'), quote: tg('quote'), asked: tg('asked').split(/\n+/), body: tg('body'), opts: tg('opts') }; if (!/<do>/.test(String(r || ''))) return { fail: 'AI 답을 읽지 못했습니다' };
        if (!more && j.no) return { no: cut(j.why, 90) || '지금 보낼 까닭이 없음' }; if (!String(j.body || '').trim()) return { fail: '초안이 비었습니다' };
        var old9 = more ? ' ' + (c.body || '') : '', g = ground(unpromise(j.body, c.src + ' ' + (more || '') + old9), c.src + ' ' + (more || '') + ' ' + c.sj + old9), q = String(j.quote || '').trim(), nz = function (s) { return String(s).replace(/[^0-9A-Za-z가-힣]+/g, ''); }, ok = q.length >= 6 && nz(c.src).indexOf(nz(q)) >= 0;
        g.t = g.t.replace(/재촉\s*드립니다|독촉\s*드립니다/g, '다시 여쭙습니다').replace(/재촉|독촉/g, '회신 요청'); if (window._qaFixDow9) g.t = window._qaFixDow9(g.t); g.t = enNo(g.t); if (c.kind === 'reply' && !more) g.t = gotIt(g.t); if (c.kind === 'reply' && !more) g.t = holdQ(g.t, questions((c.x && c.x.b) || c.txt));
        var ak = [].concat(j.asked || []).map(function (s) { return String(s || '').replace(/^\s*[-·*\d.)]*\s*/, '').trim(); }).filter(function (s) { return nz(s).length >= 6 && nz(c.src).indexOf(nz(s)) >= 0; }).slice(0, 3); if (!more && c.kind !== 'apv' && !ak.length) return { no: '원문에서 부탁한 말을 찾지 못함' }; var mp9 = !more && c.kind === 'reply' ? meetPast(ak, c.src, Date.now()) : ''; if (mp9) return { no: mp9 };
        return { asked: more ? c.asked : ak.map(function (s) { return cut(s, 110); }).join(' / '), why: cut(j.why, 90), impact: ok ? cut(j.impact, 110) : '', quote: ok ? cut(q, 110) : '', body: (function (b9) { var p9 = null; try { p9 = makeBy(G, c, G.PL9, t00()); } catch (e) { p9 = null; } if (more) return enMe(keepNo9(keepDue(b9, c.body, p9), c.body), G.id); return enMe(p9 ? putLine(b9, makeLine(p9)) : b9, G.id); })(greet(c.kind === 'reply' && !more ? holdAck(g.t, ak) : g.t, G.my)), opts: options(j.opts, g.t, c.src + ' ' + (more || '')) };
    }

    // ── 화면 ──────────────────────────────────────────────────
    var BT = 'font-family:inherit;font-size:12px;height:26px;padding:0 10px;border-radius:13px;cursor:pointer;';
    function btn(i, a, l, main) { return '<button type="button" onclick="window._pmAgentDo(\'' + RUN.id + '\',' + i + ',\'' + a + '\')" style="' + BT + (main ? 'border:1px solid var(--ui-accent,#00707d);background:var(--ui-accent,#00707d);color:#fff;' : 'border:1px solid var(--ui-cell-line,#cfd8e3);background:#fff;color:#333;') + '">' + l + '</button>'; }
    function blanks(s) { return (String(s).match(/\[확인 필요[^\]]*\]/g) || []); }
    function vowWhen(c) { return '생산 ' + md(c.vw9) + ' 까지 ' + Math.max(0, Math.round((c.vw9 - t00()) / DAY)) + '일, ' + (c.arr9 ? '들어왔다는 글을 찾지 못함' : '올렸다는 문서를 찾지 못함'); }
    function mateWhen(c) { return '생산 ' + md(c.matec) + ' 까지 ' + Math.max(0, Math.round((c.matec - t00()) / DAY)) + '일, 그분 답을 못 봄'; }
    function whyLine(c) { if (c.plq) return when(c); if (c.matec) return mateWhen(c); if (c.eco9) return ecoWhen(c); if (c.vw9) return vowWhen(c); if (c.voc9) return '올렸다는 문서를 찾지 못함 · 급하지 않은 문서 정리'; if (c.apw) return apwWhen(c); if (c.shipc) return shipWhen(c); if (c.kind === 'due') return when(c) + ' · ' + c.from9 + ' 님 요청'; if (c.kind === 'list') return (c.due ? '기한 ' + md(c.due) + (c.dleft < 0 ? ' — ' + -c.dleft + '일 지남' : c.dleft ? ' — ' + c.dleft + '일 남음' : ' — 오늘') : '적힌 기한 없음') + (c.apvOk ? ' · 그 뒤 올라간 결재에서 이 코드를 찾지 못했습니다' : ' · 이미 올렸는지 확인 못 함(결재 문서함을 읽지 못했습니다)'); var s = (c.cost ? costSay(c) : '') || stageLine(c.st), w9 = c.wait || (c.kind === 'nudge' ? '보낸 지 근무일 ' + wdays(c.t, Date.now()) + '일, 답 없음' : ''); return (w9 ? w9 + ' · ' : '') + (c.impact ? c.impact + ' — "' + c.quote + '"' : '') + (s ? (c.impact ? ' · ' : '프로젝트 일정: ') + s : ''); }
    // 근거로 든 메일을 누가 썼는지 — 여쭙는 카드라도 상대가 "올리겠다" 고 쓴 글이 근거일 때가 있다(2026-12-30: 방향이 거꾸로 적혔다)
    function heWrote(c) { return !!(c && c.kind === 'nudge' && (c.prom || (c.x && c.x.sj && c.x.mine === false && c.x.t === c.t))); }
    function baseOf(c) {
        if (c.arr9) return c.arr9.by + ' 님이 쓴 메일(' + md(c.arr9.d) + ' 납품으로 적힘)';
        var m = function (w, sj) { return w + ' 메일 "' + cut(sj, 80) + '"'; }; if (c.apw || c.matec || c.plq) return m(c.from9 + ' 님이 쓴', c.x.sj);
        if (c.eco9 && c.ecoO) return '결재 문서함 — ' + c.ecoO.D.map(ecoTurn).join(', '); if (c.kind === 'apv') return '결재 "' + cut(c.sj, 80) + '" — 지금 ' + c.who + ' 차례'; if (c.kind === 'due') return m(cut(c.from9, 30) + ' 님이 보낸', c.sj);
        if (c.kind === 'nudge' && !c.prom) return heWrote(c) ? m(cut(c.x.w || c.who, 30) + ' 님이 쓴', c.x.sj) : m('내가 ' + cut(c.who, 30) + ' 님께 보낸', c.sj);
        return m(cut(c.who, 30) + ' 님이 보낸', c.sj);
    }
    function card(c, i) {
        var F = 'width:100%;box-sizing:border-box;font-family:inherit;font-size:12.5px;border:1px solid var(--ui-cell-line,#cfd8e3);border-radius:6px;padding:6px 8px;color:#333;', done = c.state && c.state !== 'edit', b = blanks(c.body);
        var h = '<div style="border:1px solid var(--ui-cell-line,#cfd8e3);border-radius:8px;padding:9px 11px;margin-top:8px;background:#fff;' + (c.state === 'skip' ? 'opacity:.55;' : '') + '">'
            + '<div style="font-weight:600;color:var(--ui-accent,#00707d);">' + (i + 1) + '. ' + kindOf(c) + ' · ' + esc(c.f || '프로젝트 미확인') + ' <span style="font-weight:400;color:#888;font-size:11px;">' + esc(c.work[0]) + ' · ' + (c.age > 0 ? c.age + '일째' : '오늘') + '</span></div>'
            + '<div style="margin-top:3px;">' + esc(c.why || c.sj) + '</div><div style="font-size:11.5px;color:#555;margin-top:2px;">⏳ ' + esc(hs9(whyLine(c))) + '</div>'
            + '<div style="font-size:11.5px;color:#888;margin-top:2px;">근거: ' + (c.eco9 ? '그룹웨어 결재 문서함과 우리 생산 일정' : c.shipc ? esc('고객 회의록(' + md(c.t) + ' 메일)과 우리 생산 일정') : md(c.t) + ' ' + esc(baseOf(c))) + (c.part ? ' (편지함에 보이는 앞부분만 읽었습니다)' : '') + (c.kind === 'list' ? '<div style="margin-top:4px;color:#333;">' + c.ask.slice(0, 8).map(function (l) { return '“' + esc(hs9(cut(l, 160))) + '”'; }).join('<br>') + c.rows.slice(0, 10).map(function (o) { return '<br>· <b>' + esc(o.code) + '</b> ' + esc(hs9(cut(o.t, 140))); }).join('') + (c.rows.length > 10 ? '<br>· 외 ' + (c.rows.length - 10) + '줄' : '') + '</div>' : '') + (c.deleg ? '<div style="margin-top:4px;color:#333;">' + md(c.deleg.t) + ' 에 팀에 부탁하셨습니다.' + c.deleg.ans.map(function (p) { return '<br>· 답함 ' + esc(p.n) + ' (' + md(p.t) + '): ' + esc(p.b); }).join('') + (c.deleg.miss.length ? '<br>· 아직: ' + esc(c.deleg.miss.join(', ')) : '') + '</div>' : '') + (c.asked ? '<br>원문: “' + esc(hs9(c.asked)) + '”' : '') + '</div>' + (c.diff ? '<div style="margin-top:5px;font-size:12px;color:#333;">' + c.diff.map(function (l) { return '· ' + esc(l); }).join('<br>') + '</div>' : '');
        if (c.state === 'skip') return h + '<div style="margin-top:5px;color:#888;">' + (c.late ? md(c.late) + ' 에 다시 나옵니다. ' : '건너뛰었습니다. ') + btn(i, 'undo', '↺ 되돌리기') + '</div></div>';
        if (c.state === 'sent') return h + '<div style="margin-top:5px;">✅ 보냈습니다.</div></div>';
        if (c.auto) return h + '<div style="margin-top:5px;font-size:11.5px;color:#555;">자동으로 보낸 메일이라 회신 초안은 만들지 않았습니다.</div>' + apvHtml(c, i) + '<div style="margin-top:7px;">' + btn(i, 'skip', '건너뛰기') + '</div></div>';
        if (c.state === 'edit') h += '<div style="margin-top:6px;font-size:11.5px;color:#555;">받는 사람</div><input oninput="window._pmAgentIn(\'' + RUN.id + '\',' + i + ',\'to\',this.value)" value="' + esc(c.to) + '" style="' + F + '"><div style="margin-top:4px;font-size:11.5px;color:#555;">내용</div><textarea rows="8" oninput="window._pmAgentIn(\'' + RUN.id + '\',' + i + ',\'body\',this.value)" style="' + F + 'resize:vertical;">' + esc(c.body) + '</textarea>';
        else h += '<div style="margin-top:6px;padding:7px 9px;background:var(--ui-zebra,#f6f8fa);border-radius:6px;white-space:pre-wrap;"><span style="color:#888;font-size:11.5px;">받는 사람: ' + esc(c.to || '주소를 몰라 비워 두었습니다 — [고치기]로 적어 주세요') + (function (L) { return L.length ? '\n참조: ' + esc(L.slice(0, 6).join(', ')) + (L.length > 6 ? ' 외 ' + (L.length - 6) + '명' + (fitCc(L).length ? '' : ' — 너무 많아 보낼 때는 비웁니다') : '') : c.x && !c.x.m && !c.fwd ? '\n참조: 앞부분만 본 메일이라 알 수 없습니다' : ''; })(c.cc == null ? ccOf(RUN.G, c) : emails(c.cc)) + '\n제목: ' + esc(c.subject) + '</span>\n\n' + esc(c.body).replace(/\[확인 필요[^\]]*\]/g, '<mark>$&</mark>') + '</div>';
        if (b.length) h += '<div style="font-size:11.5px;color:#b45309;margin-top:4px;">채워야 할 곳 ' + b.length + '군데 — 자료에 없어 비워 두었습니다.</div>';
        h += (c.opts || []).map(function (o, k) { return b.indexOf(o.b) < 0 ? '' : '<div style="display:flex;gap:5px;flex-wrap:wrap;align-items:center;margin-top:5px;font-size:11.5px;color:#555;"><span>' + esc(cut(o.b.replace(/^\[확인 필요:?\s*|\]$/g, ''), 60)) + '</span>' + o.a.map(function (a, n) { return btn(i, 'opt:' + k + ':' + n, esc(a)); }).join('') + '</div>'; }).join('');
        return h + '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:7px;">' + (c.state === 'ready' ? '<span style="color:#555;font-size:12px;align-self:center;">아래 확인 카드에서 [실행]을 누르면 나갑니다.</span>' : '') + btn(i, 'go', c.state === 'edit' ? '이 내용으로 준비' : '이대로 보낼 준비', !b.length) + (c.state === 'edit' ? btn(i, 'close', '접기') : btn(i, 'edit', '고치기')) + (c.kind === 'list' && c.body.indexOf(CK) >= 0 ? btn(i, 'none', '모두 해당 없음 확인') : '') + (c.kind === 'reply' && !c.fwd ? btn(i, 'fwd', '다른 분께 넘기기') : '') + btn(i, 'skip', '건너뛰기') + '</div>' + (c.fwd || c.got ? '<div style="font-size:11.5px;color:#888;margin-top:4px;">첨부 파일은 함께 가지 않습니다.' + (c.got && c.part ? ' 받은 글도 앞부분만 붙습니다 — 글이 길면 그룹웨어에서 원문을 전달하는 편이 낫습니다.' : '') + '</div>' : '') + (c.kind === 'list' ? apvHtml(c, i) : '') + '</div>';
    }
    function tail() { return [['못 넣은 것', RUN.rest.length], ['온 답', RUN.got.length + RUN.read.length], ['시스템 요청', (RUN.drop.sys || []).length], ['반송 알림', (RUN.drop.back || []).length], ['이미 회신·뺀 것', RUN.no.length], ['오래된 결재', RUN.drop.old ? 1 : 0], ['아직 안 읽은 후보', RUN.drop.more || 0]].filter(function (x) { return x[1]; }).map(function (x) { return x[0] + ' ' + x[1]; }).join(' · '); }
    // 팀장님이 맡기신 일·내 차례 결재는 접지 않는다 — 개수만 보이면 모르고 지나간다
    function soonHead(L) { var n = L.filter(function (x) { return x.due < t00(); }).length; return n === L.length ? '기한이 지난 것' : n ? '기한이 지났거나 다가온 것' : '기한이 다가온 것'; }
    // 사흘 안에 생산하는 것은 "참고" 안에 접지 않는다
    function planSoon(L) { return (L || []).filter(function (o) { return !o.say && o.due - t00() <= 3 * DAY; }).map(function (o) { return md(o.due) + ' ' + o.no.join(', '); }).join(' · '); }
    function sysSoon(x) { return !!x.due && x.due - t00() <= 7 * DAY; }   // 기한이 코앞인 것이 개수 안에 접혀 있었다
    // 📬 내가 부탁한 것에 온 답 — 숫자("온 답 2")로만 보여 이틀 전에 온 답을 놓쳤다(2026-12-29 실측). 할 일이 아니어도 누가 무엇에 답했는지는 보인다
    function cameOf(R) { return (R.got || []).concat((R.read || []).filter(function (c) { return c.kind === 'reply'; })).filter(function (c) { return !c.gone && (c.age || 0) <= 14; }).sort(function (a, b) { return (b.soon ? 1 : 0) - (a.soon ? 1 : 0) || b.t - a.t; }).slice(0, 5); }
    // 편지함 답에는 이름만 있고 주소가 없다 — 같은 제목으로 내가 보낸 메일의 받는 주소에서 회사를 찾는다(바깥 주소가 하나뿐일 때만)
    function firmOf(c) { var d = (/@([\w.-]+)/.exec((c.x && c.x.se) || '') || [])[1]; if (d) return d; var T = RUN && RUN.G && RUN.G.T && RUN.G.T[c.k] || c.T9 || [], h = {}; T.forEach(function (x) { if (x.mine) emails(x.to).forEach(function (e) { var q = e.split('@')[1]; if (!/kortek/i.test(q)) h[q] = 1; }); }); var K = Object.keys(h); return K.length === 1 ? K[0] : ''; }
    function cameLine(c) { var b = hs9(c.txt || '').replace(/\s+/g, ' ').replace(/^안녕하\S*\s*/, '').trim(); return (c.soon ? '⚠️ ' + md(c.soon) + ' 조립·생산을 앞둔 제품' + (/요청/.test(c.sj) ? '의 요청입니다. 답이 필요한지 먼저 보세요' : ' 이야기입니다') + ' · ' : '') + md(c.t) + ' ' + c.who + (/[가-힣]$/.test(c.who || '') ? ' 님' : '') + (function (d) { return d && !/kortek/i.test(d) ? '(' + d + ')' : ''; })(firmOf(c)) + ' — ' + cut(String(c.sj || '').replace(/^((re|fw|fwd)\s*:\s*)+/i, ''), 60) + (c.part ? ' · 앞부분만 보입니다. 원문을 열어 보세요' : b ? ': "' + cut(b, 80) + '"' : ''); }
    function mineText() { if (RUN.how && RUN.how !== 'close') return ''; var b = RUN.drop.boss || [], t = (RUN.G.turn || {}).L || [], sn = (RUN.drop.sys || []).filter(sysSoon); return (sn.length ? '\n\n⏳ ' + soonHead(sn) + '(직접 하실 것)\n' + sn.map(function (x) { return '- ' + md(x.t) + ' ' + cut(x.sj, 60) + nthSay(x); }).join('\n') : '') + ((RUN.drop.plan || []).length ? '\n\n🏭 내 제품 생산 예정\n' + RUN.drop.plan.map(function (o) { return '- ' + planLine(o); }).join('\n') : '') + ((RUN.drop.ship || []).length ? '\n\n🚢 고객에게 말한 출하일\n' + RUN.drop.ship.map(function (o) { return '- ' + shipLine(o); }).join('\n') : '') + ((RUN.drop.mate || []).length ? '\n\n🤝 곧 생산할 내 제품인데 동료가 답할 것\n' + RUN.drop.mate.map(function (o) { return '- ' + mateLine(o); }).join('\n') : '') + ((RUN.drop.cov || []).length ? '\n\n🧳 자리 비우는 동료가 맡긴 일\n' + RUN.drop.cov.map(function (o) { return '- ' + covLine(o); }).join('\n') : '') + (b.length ? '\n\n👤 팀장님이 맡기신 일\n' + b.map(function (o) { return '- ' + bossLine(o); }).join('\n') : '') + (cameOf(RUN).length ? '\n\n📬 부탁하신 것에 온 답\n' + cameOf(RUN).map(function (c) { return '- ' + cameLine(c); }).join('\n') : '') + (t.length ? '\n\n🖊 내 차례인 결재\n' + t.slice(0, 5).map(function (d) { return '- ' + turnSay(d); }).join('\n') : ''); }
    function dayLeft() { return dayList(dayRest(RUN.G, RUN.L.concat(RUN.rest), RUN.no.concat(RUN.got.concat(RUN.read).map(function (c) { return { sj: c.sj, no: c.no }; })), RUN.drop), 12); }
    function hm(t) { var d = new Date(t); return md(t) + ' ' + d.getHours() + ':' + ('0' + d.getMinutes()).slice(-2); }
    function foot() {
        var dn = RUN.no.filter(function (x) { return x.due >= t00(); }), sy8 = RUN.drop.sys || [], soon8 = !RUN.how || RUN.how === 'close' || RUN.how === 'hand' ? sy8.filter(sysSoon) : [], sys = sy8.filter(function (x) { return soon8.indexOf(x) < 0; });
        var d = RUN.drop, z = [d.noise ? '개발 일이 아닌 것 ' + d.noise : '', d.low ? '급하지 않은 것 ' + d.low : '', d.noproj ? '어느 프로젝트인지 모르는 것 ' + d.noproj : '', d.nowork ? '시험·승인·샘플·부품·불량·도면 이야기가 아닌 것 ' + d.nowork : '', d.done ? '이미 처리했거나 건너뛴 것 ' + d.done : ''].filter(Boolean).join(' · ');
        var tn = RUN.G.turn || { L: [] }, own9 = !RUN.how || RUN.how === 'close' || RUN.how === 'hand';
        var bo = own9 ? RUN.drop.boss || [] : [], cv9 = own9 ? RUN.drop.cov || [] : [], pl9 = own9 ? RUN.drop.plan || [] : [], cm9 = own9 ? cameOf(RUN) : [], came8 = (cm9.length ? '<div style="margin-top:8px;font-size:12px;color:#333;">📬 <b>부탁하신 것에 온 답 ' + cm9.length + '건</b>' + cm9.map(function (c) { return '<br>· ' + esc(cameLine(c)); }).join('') + '</div>' : ''), info8 = (pl9.length ? '<div style="margin-top:8px;font-size:12px;color:#333;">🏭 <b>내 제품 생산 예정</b>' + pl9.map(function (o) { return '<br>· ' + esc(planLine(o)).replace(/\*\*/g, ''); }).join('') + '</div>' : '') + (own9 && (RUN.drop.ship || []).length ? '<div style="margin-top:8px;font-size:12px;color:#333;">🚢 <b>고객에게 말한 출하일</b>' + RUN.drop.ship.map(function (o) { return '<br>· ' + esc(shipLine(o)).replace(/\*\*/g, ''); }).join('') + '</div>' : '') , inN = [['생산 예정', pl9.length], ['고객에게 말한 출하일', own9 ? (RUN.drop.ship || []).length : 0]].filter(function (x) { return x[1]; }), inOn = !!RUN.info, own8 = (planSoon(pl9) ? '<div style="margin-top:8px;font-size:12px;color:#b45309;">🏭 <b>곧 생산</b> ' + esc(planSoon(pl9)) + '</div>' : '') + came8 + (inN.length ? '<div onclick="window._pmAgentDo(\'' + RUN.id + '\',0,\'info\')" style="margin-top:10px;font-size:12px;color:#555;cursor:pointer;">' + (inOn ? '▾' : '▸') + ' 참고 — ' + inN.map(function (x) { return x[0] + ' ' + x[1]; }).join(' · ') + '</div>' + (inOn ? info8 : '') : '') + (own9 && (RUN.drop.mate || []).length ? '<div style="margin-top:8px;font-size:12px;color:#333;">🤝 <b>곧 생산할 내 제품인데 동료가 답할 것 ' + RUN.drop.mate.length + '건</b>' + RUN.drop.mate.map(function (o, i) { return '<br>· ' + esc(mateLine(o)) + ' ' + btn(i, 'mateok', '확인함'); }).join('') + '</div>' : '') + (cv9.length ? '<div style="margin-top:8px;font-size:12px;color:#333;">🧳 <b>자리 비우는 동료가 맡긴 일 ' + cv9.length + '건</b>' + cv9.map(function (o, i) { return '<br>· ' + esc(covLine(o)) + ' ' + btn(i, 'covok', '확인함'); }).join('') + '</div>' : '') + (bo.length ? '<div style="margin-top:8px;font-size:12px;color:#333;">👤 <b>팀장님이 이름을 불러 맡기신 일 ' + bo.length + '건</b> — 끝난 것은 [확인함] 을 눌러 주세요.' + bo.map(function (o, i) { return '<br>· ' + esc(bossLine(o)) + ' ' + btn(i, 'bossok', '확인함'); }).join('') + '</div>' : '') + (own9 && tn.L.length ? '<div style="margin-top:8px;font-size:12px;color:#333;">🖊 <b>지금 내 차례인 결재 ' + tn.L.length + '건</b> — 그룹웨어에서 직접 하셔야 합니다.' + tn.L.slice(0, 5).map(function (d) { return '<br>· ' + esc(turnSay(d)); }).join('') + (tn.L.length > 5 ? '<br>· 그 밖에 ' + (tn.L.length - 5) + '건' : '') + '</div>' : own9 && tn.err ? '<div style="margin-top:8px;font-size:12px;color:#b45309;">🖊 내 차례인 결재는 그룹웨어를 읽지 못해 확인하지 못했습니다.</div>' : '') + (soon8.length ? '<div style="margin-top:8px;font-size:12px;color:#b45309;">⏳ <b>' + soonHead(soon8) + '</b> — 시스템에서 직접 하셔야 합니다.' + soon8.map(function (x) { return '<br>· ' + md(x.t) + ' ' + esc(cut(x.sj, 60)) + nthSay(x).replace(/\*\*/g, '') + ' ' + btn(sy8.indexOf(x), 'sysok', '확인함'); }).join('') + '</div>' : ''), all = (sys.length ? '<div style="margin-top:8px;font-size:12px;color:#333;">🖥 <b>시스템에 직접 적어야 하는 요청</b> — 메일로 답하는 것이 아닙니다.' + sys.map(function (x) { return '<br>· ' + md(x.t) + ' ' + esc(cut(x.sj, 60)) + nthSay(x).replace(/\*\*/g, '') + ' ' + btn(RUN.drop.sys.indexOf(x), 'sysok', '확인함'); }).join('') + '</div>' : '') + ((d.back || []).length ? '<div style="margin-top:8px;font-size:12px;color:#333;">📮 <b>보내신 메일의 반송 알림</b> — 누구에게 안 갔는지는 편지함의 "Delivery failure" 를 열어 보셔야 합니다.' + d.back.map(function (o, i) { return '<br>· ' + hm(o.t) + ' ' + (o.Y.length ? '그때 보내신 메일: ' + o.Y.map(function (y) { return '"' + esc(cut(y.sj, 60)) + '"'; }).join(' 또는 ') : '어느 메일인지 찾지 못했습니다') + (o.dead ? ' — ' + esc(o.dead) : '') + ' ' + btn(i, 'backok', '확인함'); }).join('') + '</div>' : '') + (dn.length ? '<div style="margin-top:8px;font-size:12px;color:#333;">✅ <b>기한이 남았지만 이미 회신한 것</b>' + dn.map(function (x) { return '<br>· ' + esc(cut(x.sj, 60)) + ' — ' + esc(x.no); }).join('') + '</div>' : '') + (RUN.rest.length ? '<div style="margin-top:8px;font-size:12px;color:#333;">⏭ <b>이번에 못 넣은 것</b> ' + RUN.rest.map(function (c) { return kindOf(c) + ' ' + esc(cut(c.who, 20)) + ' — ' + esc(cut(c.why || c.sj, 70)); }).join(' · ') + '<br><span style="color:#888;font-size:11.5px;">한 번에 ' + P.max + '건까지 보여 드립니다. 위에서 처리하거나 건너뛰면 하나씩 올라옵니다.' + (d.more ? ' 아직 읽지 않은 후보가 ' + d.more + '건 더 있습니다.' : '') + '</span></div>' : '') + (RUN.read.length ? '<div style="margin-top:8px;font-size:12px;color:#333;">📬 <b>읽어 보실 답</b> — 편지함에 새로 왔지만 앞부분만 보여 초안을 쓰지 않았습니다.' + RUN.read.map(function (c) { return '<br>· ' + md(c.t) + ' ' + esc(cut(c.who, 20)) + ' [' + esc(c.f) + '] ' + esc(cut(c.sj, 60)) + ': ' + esc(cut(c.x.b, 110)); }).join('') + '</div>' : '') + (RUN.got.length ? '<div style="margin-top:8px;font-size:12px;color:#333;">📬 <b>부탁하신 일에 온 답</b> — 답장할 것은 없습니다. 다음 분께 전할 일이면 이름을 누르세요.' + RUN.got.map(function (c, j) { return '<div style="margin-top:3px;">· ' + md(c.t) + ' ' + esc(cut(c.who, 20)) + ' — ' + esc(cut(c.sj.replace(/^((re|fw|fwd|회신|전달)\s*[:：]\s*)+/i, ''), 50)) + ': ' + esc(cut(String(c.x.b).replace(/^\s*안녕하\S*\s*/, ''), 110)) + '<div style="display:flex;gap:5px;flex-wrap:wrap;margin-top:2px;padding-left:10px;">' + c.next.map(function (n, k) { return btn(j, 'pass:' + k, esc(n) + ' 님께'); }).join('') + btn(j, 'pass:x', '다른 분께') + btn(j, 'gotok', '확인함') + '</div></div>'; }).join('') + '</div>' : '') + (RUN.no.length ? '<div style="margin-top:4px;font-size:11.5px;color:#555;">살펴보고 뺀 것: ' + RUN.no.map(function (x) { return '<br>· ' + esc(cut(x.sj, 60)) + ' — ' + esc(x.no); }).join('') + '</div>' : '') + (z ? '<div style="margin-top:4px;font-size:11.5px;color:#888;">후보에서 뺀 메일: ' + z + '건</div>' : '')
            + (RUN.how === 'day' ? (function (A) { return A.length ? '<div style="margin-top:8px;font-size:12px;color:#333;">📬 <b>답장을 쓰지 않은 ' + esc(RUN.G.day.n) + ' 온 메일</b>' + A.map(function (l) { return '<br>· ' + esc(l); }).join('') + '</div>' : ''; })(dayLeft()) : '')
            + (d.old ? '<div style="margin-top:6px;font-size:12px;color:#333;">' + esc(d.old) + '</div>' : '')
            + '<div style="margin-top:4px;font-size:11.5px;color:#888;">' + (RUN.L.some(function (c) { return c.cool; }) ? '자주 건너뛰신 종류는 뒤로 보냈습니다. ' : '') + (RUN.box ? (RUN.boxFrom ? '받은 편지함은 ' + md(RUN.boxFrom) + '부터 봤습니다. ' : '') : '') + (d.apv ? d.apv + '. ' : '') + (d.apvSoon ? '결재 ' + d.apvSoon + '건은 그 양식이 보통 걸리는 날수 안이라 뺐습니다. ' : '') + (d.list ? d.list + '. ' : '') + '전화나 메신저로 끝난 일은 알 수 없습니다. 말로도 됩니다: "2번 준비해줘" · "1번 건너뛰어" · "3번 고쳐줘: 더 짧게" · "1번 넘겨줘: 이름"</div>';

        // 읽지 못한 것은 접지 않는다 — 나머지는 한 줄로 접는다
        var warn = (RUN.wait ? '나머지 ' + RUN.wait + '건은 아직 살펴보는 중입니다. ' : '') + (RUN.box ? '' : '받은 편지함을 읽지 못해 최근 답이 빠졌을 수 있습니다. ') + (d.err ? esc(d.err) + '. ' : ''), t9 = tail();
        var old9 = RUN.rest.filter(function (c) { return c.many; }), again = old9.length ? '<div style="margin-top:8px;font-size:12px;color:#333;">⏸ <b>여러 번 나왔는데 그대로인 것 ' + old9.length + '건</b> — 뒤로 보냈습니다. 계속 볼까요?' + old9.slice(0, 5).map(function (c) { var j = RUN.rest.indexOf(c); return '<div style="display:flex;gap:5px;flex-wrap:wrap;align-items:center;margin-top:3px;"><span>· ' + kindOf(c) + ' ' + esc(cut(c.who, 16)) + ' — ' + esc(cut(c.why || c.sj, 46)) + '</span>' + btn(j, 'rkeep', '계속 보기') + btn(j, 'rstop', '그만 보기') + '</div>'; }).join('') + '</div>' : '';
        return own8 + again + (warn ? '<div style="margin-top:6px;font-size:11.5px;color:#b45309;">⚠️ ' + warn + '</div>' : '') + '<div onclick="window._pmAgentDo(\'' + RUN.id + '\',0,\'more\')" style="margin-top:8px;font-size:12px;color:#555;cursor:pointer;">' + (RUN.more ? '▾ 접기' : '▸ 더 보기') + (t9 ? ' — ' + t9 : '') + '</div>' + (RUN.more ? all : '');    }
    // 첫 줄은 상황 설명이 아니라 할 일 — "누구께 무엇을" 이 먼저, 무슨 건인지는 뒤에 짧게(사용자는 글이 많은 것을 싫어한다)
    function costSay(c) { return c.over9 ? '부서 비용 마감 ' + md(c.cost) + ' 지남' + (c.co9 ? ', 회사 마감 ' + md(c.co9) : '') : (c.close9 ? '비용 마감 ' : '월말 ') + md(c.cost) + ' 전에'; }
    function what(c) {
        var W = String(c.who || '').split(/\s*,\s*/).filter(Boolean), one = W[0] || '받는 분', ko = /[가-힣]$/.test(one), to = W.length > 1 ? (c.deleg ? '팀원 ' + W.length + '명에게' : one + ' 님 외 ' + (W.length - 1) + '명께') : one + (ko ? ' 님께' : ' 에');
        var sj = String(c.sj || '').replace(/^\s*((re|fw|fwd|답장|전달|회신)\s*\d*\s*[:：]\s*)+/i, '').replace(/\s+/g, ' ').trim(), z = c.kind === 'apv' ? sj : sj.replace(/^((\[[^\]]{1,40}\]|\([A-Z]{3,}-\d+\))\s*)+/, ''); if (z.length < 6) z = sj;
        if (c.eco9) to = to.replace(/께$/, '(올린 분)께'); if (c.eco9 && /원자재 승인/.test(z)) return to + ' 결재 확인 — ' + z + ' 생산 전'; if (c.eco9) return to + ' 설계변경 결재 확인 — ' + z.replace(/^설계변경 (\d+건)(\([^)]*\))? — /, '$1$2, ') + ' 생산 전'; if (c.matec || c.plq) return to + ' ' + cut(z, 60); if (c.arr9) return to + ' 부품이 들어왔는지 확인 — ' + c.arr9.parts + ' (' + md(c.arr9.d) + ' 예정)'; if (c.vw9) return to + ' 설계변경을 올리셨는지 확인 — ' + cut(z.replace(/^올리기로 한 설계변경 — /, ''), 44); if (c.shipc) return to + ' 출하일 확인 부탁 — ' + cut(z.replace(/\s*출하일이 생산일보다 빠름$/, ''), 40); if (c.apw) return to + ' 고객 승인 여쭙기 — ' + cut(z.replace(/\s*고객 승인 확인$/, ''), 40); if (c.cover) return to + ' 자리 비우시기 전에 확인 — ' + cut(z, 36);
        if (c.kind === 'list') return '명단에서 내 줄 확인 — ' + cut(z, 40); if (c.kind === 'due') return to + (c.deleg ? c.deleg.late ? ' 지난 날짜만 확인 — ' : ' 자료 다시 부탁 — ' : ' 회신 — ') + cut(z, 40); if (c.kind === 'apv') return to + ' 결재 부탁 — ' + cut(z, 44);
        return to + (c.kind === 'nudge' ? ' 답 부탁 — ' : c.cost || c.lateCost ? ' 비용 처리 답장 — ' : ' 답장 — ') + cut(z, 40);
    }
    // 0 오늘 · 1 이번 주 · 2 다음 주에 해도 되는 것. 받는 분이 곧 자리를 비우면 그 전에 — 날짜가 있는 것만 앞으로 온다
    var BK = ['🔴 오늘', '🟠 이번 주', '⚪ 다음 주에 해도 됩니다'];
    function bucket(c, G, now) {
        var d = function (t) { return (t - now) / DAY; }, dl = c.dleft; if (c.shipc || c.eco9 || c.vw9 || (c.apw && d(c.apw) <= 21)) return 0; if ((c.kind === 'due' || c.kind === 'list') && dl != null && c.due) { if (dl <= 2 || (c.deleg && dl <= 14)) return 0; if (dl <= 7) return 1; }
        if (c.over9 || (c.kind === 'nudge' && c.soon && d(c.soon) <= 7)) return 0; if (c.mate) return 2; if (c.lateCost) return c.co9 && d(c.co9) <= 3 ? 0 : 1; if (c.cost || c.cover || c.apw || (c.soon && d(c.soon) <= 21)) return 1; if (!G || !c.to) return 2; if (!G.away) awayText(c, G, now);
        return emails(c.to).some(function (e) { return (G.away[e] || []).some(function (o) { return o.a > now && d(o.a) <= 7; }); }) ? 1 : 2;
    }
    function rank(c, G) { if (c.bk == null) { c.bk = bucket(c, G, Date.now()); c.score += (2 - c.bk) * 2000; } return c; }
    function when(c) { if (c.plq) return '일정 메일 ' + md(c.t); if (c.matec) return mateWhen(c); if (c.eco9) return ecoWhen(c); if (c.vw9) return vowWhen(c); if (c.voc9) return '올렸다는 문서를 찾지 못함 · 급하지 않은 문서 정리'; if (c.apw) return apwWhen(c); if (c.shipc) return shipWhen(c); if (c.cover) return c.cover; if (c.kind === 'reply' && c.lateCost) return '지난달 비용 부탁, ' + (c.co9 ? '회사 마감 ' + md(c.co9) + ' 까지' : '받은 지 ' + c.age + '일'); if (c.kind === 'reply' && c.cost) return costSay(c); if (c.kind === 'reply' && c.soon) return md(c.soon) + ' 조립 전에'; var w = wdays(c.t, Date.now()); if (c.kind === 'nudge' && c.soon) return md(c.soon) + ' 조립 전에, 근무일 ' + w + '일째 답 없음'; return c.kind === 'list' || c.kind === 'due' ? (c.due ? '기한 ' + md(c.due) + (c.dleft < 0 ? ', ' + -c.dleft + '일 지남' : c.dleft ? ', ' + c.dleft + '일 남음' : ', 오늘') : '기한 안 적힘') : c.prom ? '약속한 ' + md(c.prom.d) + ' 지남' : c.kind === 'nudge' ? '근무일 ' + w + '일째 답 없음' : c.kind === 'apv' ? '근무일 ' + w + '일째' + (c.wait && /끝났/.test(c.wait) ? ' — 보통보다 늦음' : '') : (c.age ? '받은 지 ' + c.age + '일' : '오늘 받음') + (c.late9 ? ' · 미루셨던 것' : ''); }
    // 한 건 = 두 줄(무엇 / 누구에게·왜 지금) + 할 단추. 줄을 누르면 근거와 초안이 펼쳐진다
    function row(c, i) {
        var b = blanks(c.body), o = (c.opts || []).filter(function (x) { return b.indexOf(x.b) >= 0; })[0], k = (c.opts || []).indexOf(o), st = c.state, main = '';
        if (st === 'skip') main = '<span style="color:#888;">' + (c.late ? md(c.late) + ' 로 미룸' : '건너뜀') + '</span> ' + btn(i, 'undo', '↺ 되돌리기'); else if (st === 'sent') main = '✅ 보냈습니다';
        else if (st === 'ready') main = '<span style="color:#555;">아래에서 [✅ 발송]을 누르면 나갑니다</span>';
        else if (c.auto) main = btn(i, 'skip', '건너뛰기');
        else if (!b.length) main = btn(i, 'go', '이대로 보낼 준비', 1); else if (o) main = '<span>' + esc(cut(o.b.replace(/^\[확인 필요:?\s*|\]$/g, ''), 34)) + '</span>' + o.a.map(function (a, n) { return btn(i, 'opt:' + k + ':' + n, esc(a)); }).join('');
        else if (c.kind === 'list' && c.body.indexOf(CK) >= 0) main = btn(i, 'none', '모두 해당 없음 확인') + (c.fill ? btn(i, 'body', '📄 기안 본문 초안') : ''); else main = btn(i, 'edit', '채우기 — ' + b.length + '군데');
        return '<div style="border:1px solid var(--ui-cell-line,#cfd8e3);border-radius:8px;margin-top:6px;background:#fff;' + (st === 'skip' ? 'opacity:.55;' : '') + '"><div onclick="window._pmAgentDo(\'' + RUN.id + '\',' + i + ',\'open\')" title="누르면 근거와 초안을 펼칩니다" style="cursor:pointer;padding:7px 10px 3px;"><div><span style="color:#888;">' + (c.open ? '▾' : '▸') + '</span> <b style="color:var(--ui-accent,#00707d);">' + (i + 1) + '. ' + kindOf(c).split(' ')[0] + ' ' + esc(what(c).split(' — ')[0]) + '</b> <span>— ' + esc(what(c).split(' — ').slice(1).join(' — ')) + '</span></div><div style="font-size:11.5px;color:#555;padding-left:14px;">' + (String(c.who || '').indexOf(',') > 0 || c.kind === 'list' ? '→ ' + esc(cut(c.who, 36)) + ' · ' : '') + '<b>' + esc(when(c)) + '</b>' + (c.f && !/^내 이름/.test(c.f) ? ' · ' + esc(cut(c.f, 26)) : '') + '</div></div><div style="display:flex;gap:5px;flex-wrap:wrap;align-items:center;padding:2px 10px 7px 24px;font-size:11.5px;color:#555;">' + main + '</div>' + (c.att && !st ? '<div style="padding:0 10px 6px 24px;font-size:11.5px;color:#b45309;">📎 ' + esc(attLine(c)) + '</div>' : '') + (c.pre && !st ? '<div style="padding:0 10px 6px 24px;font-size:11.5px;color:#b45309;">👀 ' + esc(c.pre) + '</div>' : '') + (c.back && !st ? '<div style="padding:0 10px 6px 24px;font-size:11.5px;color:#b45309;">📮 이 메일을 보내신 때에 반송 알림이 왔습니다. 받는 분에게 갔는지 먼저 봐 주세요</div>' : '') + (awayText(c, RUN.G, Date.now()) && st !== 'skip' && st !== 'sent' ? '<div style="padding:0 10px 6px 24px;font-size:11.5px;color:#b45309;" title="본인이 메일에 적은 기간입니다">✈️ 받는 분 가운데 자리를 비우는 분: ' + esc(awayText(c, RUN.G, Date.now())) + '</div>' : '') + (st === 'skip' || st === 'sent' ? '' : '<div style="padding:0 10px 6px;">' + leakHtml(c) + (c.many ? '<div style="font-size:11.5px;color:#b45309;margin-top:3px;display:flex;gap:5px;flex-wrap:wrap;align-items:center;">' + c.many + '번 나왔는데 그대로여서 뒤로 보냈습니다. 계속 볼까요? ' + btn(i, 'keep', '계속 보기') + btn(i, 'stop', '그만 보기') + '</div>' : '') + '</div>') + (c.open ? '<div style="padding:0 8px 8px;">' + card(c, i) + '</div>' : '') + '</div>';
    }
    // 번호는 그대로 두고(말로 "2번" 이라고 부른다) 묶음 제목만 넣는다. 한 묶음뿐이면 제목이 없다
    function groups(f, h) { var on = !RUN.how || RUN.how === 'hand', B = {}; RUN.L.forEach(function (c, i) { var b = on && c.bk != null ? c.bk : 2; (B[b] = B[b] || []).push(f(c, i)); }); var K = Object.keys(B).sort(); return [].concat.apply([], K.map(function (k) { return (on && K.length > 1 ? [h(+k)] : []).concat(B[k]); })); }
    function html() { return '<div class="pm-agent"><b>🧑‍💼 ' + RUN.nm + ' ' + RUN.L.length + '건을 준비했습니다</b> <span style="color:#888;font-size:11.5px;">보낸 것은 없습니다. 줄을 누르면 초안이 나옵니다</span>' + groups(row, function (n) { return '<div style="margin-top:10px;font-weight:600;color:#333;">' + BK[n] + '</div>'; }).join('') + foot() + '</div>'; }
    // 음성·텔레그램 — 5건과 개수만. 글은 "N번 보여줘" 로
    function text() { var t9 = tail(); return '🧑‍💼 ' + RUN.nm + ' ' + RUN.L.length + '건을 준비했습니다(보내지 않았습니다)\n\n' + groups(function (c, i) { return (i + 1) + '. ' + kindOf(c).split(' ')[0] + ' ' + what(c) + '\n   ' + when(c) + (c.pre ? '\n   👀 ' + c.pre : '') + (c.att ? '\n   📎 ' + attLine(c) : '') + (c.back ? '\n   📮 보내신 때에 반송 알림이 왔습니다' : c.backcc ? '\n   📮 참조의 ' + c.backcc : ''); }, function (n) { return '\n' + BK[n]; }).join('\n') + mineText() + (t9 ? '\n\n그 밖: ' + t9 : '') + (RUN.how === 'day' ? dayLeft().map(function (l, i) { return (i ? '\n' : '\n\n답장을 쓰지 않은 메일\n') + '- ' + l; }).join('') : '') + '\n글을 보려면 "1번 보여줘"'; }
    function push(role, t, ex) { (window._ganttQaHistory = window._ganttQaHistory || []).push(Object.assign({ role: role, text: t }, ex || {})); if (window._renderGanttQaMessages) window._renderGanttQaMessages(); var m9 = window._ganttQaHistory[window._ganttQaHistory.length - 1]; if (ex && ex.pending) tick9(m9, Date.now()); return m9; }
    // 멈춘 것처럼 보이지 않게 — 4초가 넘으면 몇 초째 모으는지 적는다. 말풍선이 사라지면 그친다
    function tick9(m, at) { setTimeout(function () { var n = Math.round((Date.now() - at) / 1000); if (n > 180 || (window._ganttQaHistory || []).indexOf(m) < 0 || !m.pending) return; m.text = String(m.text).replace(/ \(\d+초째\)$/, '') + ' (' + n + '초째)'; if (window._renderGanttQaMessages) window._renderGanttQaMessages(); tick9(m, at); }, Date.now() - at < 1000 ? 4000 : 2000); }
    // 같은 날 다시 부르면 자료가 그대로인 건은 써 둔 초안(고친 것까지)을 그대로 — 이 PC 에만 하루
    var LD = 'gantt_pm_drafts_v1';
    function hash(s) { var h = 5381, i = s.length; while (i) h = (h * 33 ^ s.charCodeAt(--i)) >>> 0; return h.toString(36) + s.length; }
    function kept() { try { var a = JSON.parse(localStorage.getItem(LD) || '{}'); return a.day === t00() && a.me === me() ? a.D || {} : {}; } catch (e) { return {}; } }
    function keepDrafts(L) { try { var D = kept(); L.forEach(function (c) { if (!c.h9 || c.fail || c.state === 'sent') return; var r = {}; ['body', 'body0', 'opts', 'why', 'impact', 'quote', 'asked', 'no', 'to', 'cc', 'who', 'subject', 'fwd'].forEach(function (k) { if (c[k] !== undefined) r[k] = c[k]; }); D[c.key] = { h: c.h9, r: r, sj: cut(c.sj, 80), kind: c.kind }; }); localStorage.setItem(LD, JSON.stringify({ day: t00(), me: me(), D: D })); } catch (e) { /* 저장 공간이 없으면 다시 쓴다 */ } }
    function paint() { if (!RUN || !RUN.msg || (RUN.how === 'day' && !RUN.L.length)) return; keepDrafts(RUN.L); RUN.msg.text = html(); RUN.msg.tgText = text(); if (window._renderGanttQaMessages) window._renderGanttQaMessages(); }
    var SAID = null, OURS = [];
    function say(t, ex) { SAID = push('ai', t, ex); OURS = OURS.concat([SAID]).slice(-40); }

    var LC9 = null;   // 명단 찾기 결과 — 새 메일이 없으면 30분은 그대로(원문 80통을 다시 읽지 않는다)
    /** 순서대로 앞에서부터 다 된 것까지. 지난 첨부를 읽어 늦는 팀 자료 줄은 뒤를 막지 않게 건너뛰고, 다 되면 끝에 붙인다 */
    function frontOf(T) { var S = T.slice().sort(function (a, z) { return z.score - a.score; }).filter(function (c) { return c.done9 || !(c.kind === 'due' && c.deleg); }), i = 0; while (i < S.length && S[i].done9) i++; return S.slice(0, i); }
    async function run(q, how, G0) {
        var nm9 = { apv: '안 끝난 내 결재', team: '팀에 부탁한 자료', mail: '답할 메일', hand: '자리 비우실 때 넘길 일', day: dayRange(q).n + ' 온 메일의 답장', poke: G0 && G0.poke ? G0.poke.ti || G0.poke.nm + ' 님께 다시 여쭐 메일' : '' }[how] || '오늘 할 일';
        if (how !== 'close') push('user', q); var b = push('ai', '🧑‍💼 개발 프로젝트의 메일을 읽는 중…', { pending: true }), step = function (t) { b.text = '🧑‍💼 ' + t; if (window._renderGanttQaMessages) window._renderGanttQaMessages(); }, end = function () { var i = window._ganttQaHistory.indexOf(b); if (i >= 0) window._ganttQaHistory.splice(i, 1); };
        try {
            if (!window._qaPlainAi9 || !window._qaSourcesFor || !window._qaSubjBase) throw new Error('문답 기능이 아직 다 열리지 않았습니다. 잠시 뒤 다시 말해 주세요');
            await pull(); STG = {}; var G = G0 || await gather(step); G.apvAll = how === 'apv'; G.day = how === 'day' ? dayRange(q) : null; var R = await candidates(G, step); if (G.srcErr) R.drop.err = [G.srcErr, R.drop.err].filter(Boolean).join(' · '); else if (!G0 && !/apv|day|poke/.test(how || '')) { var dk9 = null; try { dk9 = await G.dl; } catch (e) { dk9 = null; } TODO9 = { at: Date.now(), p: Promise.resolve(todoPack(G, R, dk9)) }; } var mx9 = how === 'day' ? 9 : P.max;
            if (how === 'day') { R.C = R.C.filter(function (c) { return (c.kind === 'reply' || c.kind === 'due' || c.kind === 'list') && inDay(G, c.x ? c.x.t : c.t); }); var sj9 = {}; Object.keys(G.T).forEach(function (k9) { G.T[k9].forEach(function (x9) { if (!x9.mine && inDay(G, x9.t)) { sj9[x9.sj] = 1; if (x9.m) sj9['\u0000'] = 1; } }); }); R.fin = R.fin.filter(function (o) { return sj9[o.sj]; }); R.drop = { sys: (R.drop.sys || []).filter(function (o) { return inDay(G, o.t); }), back: (R.drop.back || []).filter(function (o) { return inDay(G, o.t); }), err: R.drop.err }; } if (how === 'poke') { R.C = G.poke.L; R.fin = []; Object.keys(R.drop).forEach(function (k9) { delete R.drop[k9]; }); R.drop.sys = []; R.drop.back = []; } if (how === 'apv') R.C = R.C.filter(function (c) { return c.kind === 'apv'; }); if (how === 'team') R.C = R.C.filter(function (c) { return c.deleg; }); if (how === 'mail') R.C = R.C.filter(function (c) { return c.kind === 'reply' || c.kind === 'list' || (c.kind === 'due' && !c.deleg); }); var n9 = 0, T = R.C.filter(function (c) { return c.nof || ++n9 <= P.tryMax; }), more9 = R.C.length - T.length, LQ = window._pmListItems && how !== 'apv' && how !== 'team' && how !== 'poke' && (how !== 'day' || sj9['\u0000']) ? (LC9 && LC9.lm === G.lm && Date.now() - LC9.at < 18e5 ? Promise.resolve(LC9.r) : Promise.resolve().then(function () { return window._pmListItems(); }).then(function (l) { if (l && !l.err) LC9 = { r: l, lm: G.lm, at: Date.now() }; return l; }).catch(function () { return { err: 1 }; })) : null, wl = !!LQ; var left = T.length, outline = function () { b.rawHtml = true; b.text = '<b>🧑‍💼 볼 일 ' + T.length + '건을 골랐습니다</b> <span style="color:#888;font-size:11.5px;">초안을 쓰는 중 — ' + (T.length - left) + '/' + T.length + '. 이미 풀린 일은 이때 빠집니다</span>' + T.map(function (c) { return '<div style="margin-top:3px;font-size:12px;color:' + (c.done9 ? '#333' : '#888') + ';">' + (c.done9 ? '✓ ' : '… ') + kindOf(c) + ' · ' + esc(cut(c.who, 24)) + ' — ' + esc(cut(c.sj.replace(/^((re|fw|fwd|회신|전달)\s*[:：]\s*)+/i, ''), 60)) + '</div>'; }).join('') + (wl ? '<div style="margin-top:3px;font-size:12px;color:#888;">… 📑 표 명단에 내 이름이 있는지 보는 중</div>' : ''); if (window._renderGanttQaMessages) window._renderGanttQaMessages(); }; if (T.length || wl) outline();
            var each9 = function (c) { return one9(c).catch(function () { }).then(function () { c.done9 = 1; left--; if (my) more(); else if (!early()) outline(); }); }, my = null;
            // 명단은 보관된 원문을 많이 읽어 11초쯤 걸린다 → 옆에서 따로, 나머지 초안은 기다리지 않는다
            var all9 = Promise.all([Promise.resolve(LQ).then(async function (l) {
                G.list = l; if (l && (l.items || []).length) { try { G.docs = await myDocs(); } catch (e) { G.docs = null; } }
                var X = listCands(G, l, t00(), R.drop, mem()).map(function (c) { return rank(stale(c, mem()), G); }), sk = function (s) { return key(s); }, LS9 = ((l && l.items) || []).map(function (x) { return sk(x.sj); }); T = T.filter(function (c) { if (c.kind === 'due' && LS9.indexOf(sk(c.sj)) >= 0) { if (!c.done9) left--; return false; } return true; }); wl = false; left += X.length; T = X.concat(T); if (!my) outline(); await Promise.all(X.map(each9)); return X;
            }).catch(function () { wl = false; return []; })].concat(T.map(each9)));
            async function one9(c) { if (c.kind === 'due' && c.deleg && c.deleg.miss.length > 1 && how !== 'poke') await deckNarrow(c); if (c.nof) { if (c.kind === 'due' && !c.deleg && c.x) { try { var w9 = c.x.m && window._mbFullBody ? await window._mbFullBody(c.x.m) : null; if (w9 && !sameMail(own(w9.body), c.x.b)) w9 = null; c.att = attOf(w9 ? w9.body : c.x.b, w9 && w9.nas && w9.nas.attachments); } catch (e) { /* 이름을 못 읽으면 표시 없이 */ } } if (c.past) { try { await loadPast(c, c.mb); } catch (e) { c.fillErr = 1; } } c.body0 = c.body; c.src = String(c.body || '') + '\n' + c.sj + '\n' + c.ask.join('\n') + '\n' + c.rows.map(function (o) { return o.code + ' ' + o.t; }).join('\n'); return; } if (how === 'hand') { var k8 = kept()[c.key]; if (k8 && k8.r) { Object.assign(c, k8.r); c.kept = 1; c.h9 = k8.h; } else { c.lazy9 = 1; c.body = c.body0 = ''; if (c.kind === 'reply' && c.x) c.no = meetPast(askS(c.x.b), rel(G, c.k).filter(function (y) { return y.t <= c.x.t; }).map(function (y) { return y.b; }).join('\n'), Date.now()) || undefined; } if (!c.subject) c.subject = reSubj(c.sj); return; } try { c.src = await source(G, c); var h9 = hash(c.src + '|' + mem().style.length + makeTag(G, c)), o9 = kept()[c.key]; if (o9 && o9.h === h9) { Object.assign(c, o9.r); c.kept = 1; } else { var d9; try { d9 = await draft(G, c); } catch (e1) { d9 = { fail: 1 }; } if (d9.fail) d9 = await draft(G, c); Object.assign(c, d9); }   // 27번 중 2번은 답을 못 받았다 — 한 번만 더
                c.h9 = h9; } catch (e) { c.fail = String(e && e.message || e).slice(0, 80); } if (!c.subject) c.subject = c.kind === 'apv' ? '[결재 문의] ' + cut(c.sj, 90) : 'RE: ' + cut(c.sj.replace(/^((re|fw|fwd|회신|전달)\s*[:：]\s*)+/i, ''), 120); if (!c.kept) c.body0 = c.body; }
            function good(c) { return (c.body || c.nof || c.lazy9) && !c.no; }
            function due9(c) { return keepAll(c); }   // 명단은 옆에서 늦게 끝나, 끝난 순서에 따라 목록에 들었다 빠졌다 했다   // 기한이 남은 요청은 5건 제한으로 자르지 않는다
            function top9(A) { var n = {}; return A.filter(good).filter(function (c) { if (c.pick) return true; if (c.news) return false; if (c.nof || !c.f || c.call || c.poke || how === 'day') return true; n[c.f] = (n[c.f] || 0) + 1; return n[c.f] <= P.perProject; }); }
            // 순서는 초안을 쓰기 전에 정해져 있다 → 앞에서부터 두 건이 되면 먼저 보여 주고, 나머지는 순서대로 아래에 붙인다(번호가 바뀌지 않는다)
            function ready() { return frontOf(T); }
            function early() {   // 텔레그램·명령줄은 답이 한 번뿐이라 다 될 때까지 기다린다
                /* 다 됐는데 명단 하나를 기다리느라 10초 넘게, 맨 위의 결재·출하 확인(news)은 세지 않아 그 앞 8초를 더 기다렸다(2026-12-30 실측) */
                var A = ready(), t = top9(A), nA = A.filter(function (c) { return good(c) && (t.indexOf(c) >= 0 || due9(c)); }).length; if (window._tgqaRemote || (left <= 0 && !wl) || !nA || (left > 0 && nA < P.firstShow)) return false; show(A); return true;
            }
            function show(A) {
                var t = top9(A).slice(0, mx9), L = A.filter(function (c) { return good(c) && (t.indexOf(c) >= 0 || due9(c)); });
                my = RUN = { how: how || '', nm: nm9, rest: [], id: 'pm' + Date.now().toString(36), at: Date.now(), L: L, got: [], read: [], no: [], drop: R.drop, box: G.box, boxFrom: G.boxFrom, G: G, msg: null }; side(); end();
                my.msg = push('ai', html(), { rawHtml: true, tgText: text() }); keepDrafts(T.filter(function (c) { return c.done9; }));
            }
            // 다섯 건 밖의 것 — 다 된 것부터 채운다. 이미 처리한 것(L 에 든 것)은 건드리지 않는다
            function side() {
                var D = T.filter(function (c) { return c.done9 && my.L.indexOf(c) < 0 && !c.gone && c.state !== 'skip'; }).sort(function (a, z) { return z.score - a.score; }); top9(ready().filter(function (c) { return !c.gone; })).forEach(function (c) { if (my.L.indexOf(c) < 0 && !my.shut && my.L.filter(function (z) { return !z.news; }).length < mx9) my.L.push(c); }); if (left <= 0) my.shut = 1; var Y9 = left > 0 ? ready() : D; D.filter(function (c) { return Y9.indexOf(c) >= 0 && good(c) && due9(c) && my.L.indexOf(c) < 0; }).forEach(function (c) { my.L.push(c); });   /* 다 될 때까지는 정해 둔 순서대로만 붙인다 */
                my.rest = D.filter(function (c) { return good(c) && my.L.indexOf(c) < 0; }); my.got = D.filter(function (c) { return c.no && askedOf(G, c); }); my.got.forEach(function (c) { c.next = c.next || nextWho(G, c); });
                my.read = D.filter(function (c) { return c.part && c.no && my.got.indexOf(c) < 0; }); my.no = D.filter(function (c) { return !good(c) && !(c.part && c.no) && my.got.indexOf(c) < 0; }).map(function (c) { return { sj: c.sj, no: c.no || '초안을 쓰지 못함: ' + c.fail }; }).concat(R.fin); my.wait = left + (wl ? 1 : 0); my.wl = wl ? 1 : 0; R.drop.more = more9;
            }
            function more() { if (RUN !== my) return; side(); var a = document.activeElement; if (a && a.closest && a.closest('.pm-agent') && /TEXTAREA|INPUT/.test(a.tagName)) { if (!my.late) my.late = setInterval(function () { var z = document.activeElement; if (z && z.closest && z.closest('.pm-agent') && /TEXTAREA|INPUT/.test(z.tagName)) return; clearInterval(my.late); my.late = 0; if (RUN === my) paint(); }, 700); return; } paint(); }   // 적고 있는 칸은 다시 그리지 않는다
            var rest9 = all9.then(function () { left = 0; if (my) { keepDrafts(T); more(); } });
            await Promise.race([rest9, new Promise(function (ok) { var iv = setInterval(function () { if (my) { clearInterval(iv); ok(); } }, 100); rest9.then(function () { clearInterval(iv); }); })]);
            if (!my) {
                T.sort(function (a, z) { return z.score - a.score; }); var fl = T.filter(function (c) { return c.fail; });
                if (how === 'day' && !T.some(good)) {
                    end(); var DR = dayRest(G, [], R.fin.concat(T.map(function (c) { return { sj: c.sj, no: c.no || '초안을 쓰지 못했습니다(' + (c.fail || '답 없음') + ')' }; })), R.drop); RUN = { how: 'day', nm: nm9, rest: [], id: 'pm' + Date.now().toString(36), at: Date.now(), L: [], got: [], read: [], no: [], drop: R.drop, box: G.box, boxFrom: G.boxFrom, G: G, msg: null };
                    say('📬 **' + G.day.n + ' 온 메일 가운데 답장을 쓸 것이 없습니다.** 초안은 쓰지 않았습니다.' + (DR.length ? '\n\n' + dayList(DR, 12).map(function (l) { return '- ' + l; }).join('\n') : '\n\n사람이 보낸 새 메일을 찾지 못했습니다.') + (G.box ? '\n\n발신 전용 주소에서 온 메일은 세지 않았습니다.' : '\n\n⚠️ 받은 편지함을 읽지 못해 앱에 들어온 메일만 봤습니다. 새 메일이 더 있을 수 있습니다.') + ' 전에 받아 아직 답하지 않은 메일은 "답할 메일 처리해줘" 라고 하시면 초안을 씁니다.'); RUN.msg = SAID; return;
                }
                if (!T.some(good) && !T.some(function (c) { return c.no && askedOf(G, c); })) { end(); say(how === 'apv' ? '📋 올린 결재 가운데 안 끝난 것이 없습니다(최근 문서 100건).' + (R.drop.apv ? ' ⚠️ ' + R.drop.apv + ' — 없는 것이 아니라 모르는 것입니다.' : '') : how === 'team' ? '📌 팀에 부탁하고 아직 다 못 받은 자료를 찾지 못했습니다. 기한이 적힌 요청을 받아 팀에 넘기신 것만 셉니다.' : '🧑‍💼 오늘 준비할 일을 찾지 못했습니다.' + (fl.length ? ' 후보 ' + fl.length + '건은 초안을 쓰지 못했습니다(' + fl[0].fail + ').' : ' 개발 프로젝트에 걸린 답장·회신 요청·멈춘 결재가 없습니다.') + (R.drop.err ? ' ' + R.drop.err : '')); return; }
                show(T);
            }
            edit(count(my.L));
        } catch (e) { end(); say('⚠️ 오늘 할 일을 준비하지 못했습니다 — ' + String(e && e.message || e).slice(0, 200)); }
    }

    // 넘길 일 목록은 초안 없이 바로 낸다(초안 열 통을 쓰느라 30초 — 넘길 일에는 거의 안 쓰였다). 그 줄의 글이 필요할 때 한 통만 쓴다
    function woke9(c, d) { Object.assign(c, d); delete c.lazy9; c.body0 = c.body; }
    async function wake9(c) {
        if (!c || !c.lazy9) return true; var b = push('ai', '✏️ 초안을 쓰는 중…', { pending: true }), d; try { c.src = await source(RUN.G, c); d = await draft(RUN.G, c); } catch (e) { d = { fail: String(e && e.message || e).slice(0, 80) }; }
        var i = window._ganttQaHistory.indexOf(b); if (i >= 0) window._ganttQaHistory.splice(i, 1); if (d && d.body) { woke9(c, d); c.h9 = hash(c.src + '|' + mem().style.length + makeTag(RUN.G, c)); paint(); return true; }
        say(d && d.no ? '이 메일은 답할 것이 없어 보입니다' + (d.why ? ' — ' + d.why : '') + '. 초안은 쓰지 않았습니다.' : '⚠️ 초안을 쓰지 못했습니다 — ' + ((d && d.fail) || '답 없음')); return false;
    }
    function go(c) {
        if (c.lazy9) { wake9(c).then(function (o) { if (o) go(c); }); return; }
        if (c.auto) { say('자동으로 보낸 메일이라 회신할 곳이 없습니다.'); return; }
        if (blanks(c.body).length) { c.state = 'edit'; c.open = true; paint(); say('✋ ' + (RUN.L.indexOf(c) + 1) + '번에는 채워야 할 곳이 남아 있습니다: ' + blanks(c.body).join(' · ') + '\n위 카드에서 채우거나 "' + (RUN.L.indexOf(c) + 1) + '번 고쳐줘: …" 로 알려 주세요.'); return; }
        if (!emails(c.to).length) { c.state = 'edit'; c.open = true; paint(); say('✋ 받는 사람 주소를 모릅니다. 위 카드의 받는 사람 칸에 적어 주세요.'); return; }
        // 받는 사람은 그 메일의 머리글·주소록에서 코드가 정했거나 사람이 직접 적은 것뿐이다
        if (!String(c.subject || '').trim()) c.subject = reSubj(c.sj);   // 제목이 비면 보낼 준비에서 막힌다
        var ca = c.cc == null ? ccOf(RUN.G, c) : emails(c.cc), cc = fitCc(ca), cut9 = ca.length - cc.length;
        var d = window._qaMakeWriteDraft('gw_mail_send', { to: emails(c.to).join(', '), cc: cc.join(', '), subject: c.subject, body: c.body + quote(c) }, { steps: [{ rows: emails(c.to).concat(cc).map(function (e) { return { email: e }; }) }], question: cc.length ? '메일 초안 — 전체 답장' : '메일 초안' });
        if (!d || !d.ok) { say(window._qaWriteDraftText ? window._qaWriteDraftText(d) : '⚠️ 초안을 넘기지 못했습니다.'); return; }
        RUN.L.forEach(function (o) { if (o !== c && o.state === 'ready') { unready(o); o.state = ''; } });   // 확인은 한 번에 한 건
        c.state = 'ready'; SENT[d.nonce] = c; paint();
        var lk = leak(RUN.G, c); window._ganttQaShowConfirmButtons((lk.length ? '🔴 **회사 밖으로 나가는 글에 사내 말이 있습니다: ' + lk.join(' · ') + '** — 확인하고 보내세요.\n\n' : '') + '✉️ **' + (RUN.L.indexOf(c) + 1) + '번 메일을 보낼 준비가 됐습니다.** 아래 [✅ 발송]을 누르거나 `발송` 을 입력해야 나갑니다.\n\n받는 사람: ' + d.args.to + (d.args.cc ? '\n참조: ' + d.args.cc : '') + (function (A) { return A.length ? '\n(전에 반송된 주소라 뺐습니다: ' + A.join(', ') + ')' : ''; })(cc.filter(function (e) { return String(d.args.cc || '').toLowerCase().indexOf(e.toLowerCase()) < 0; })) + (cut9 ? '\n⚠️ 원래 받은 분이 ' + cut9 + '명이라 참조는 비웠습니다 — 위 받는 사람에게만 갑니다' : '') + '\n제목: ' + d.args.subject + '\n\n' + c.body + (d.args.body.length > c.body.length ? '\n\n(이 아래에 원래 메일 ' + (d.args.body.length - c.body.length) + '자가 붙습니다)' : '') + '\n\n⚠️ 보내면 되돌릴 수 없습니다.', [{ label: '✅ 발송', value: '발송', style: 'confirm' }, { label: '취소', value: '쓰기취소', style: 'cancel' }]); SAID = window._ganttQaHistory[window._ganttQaHistory.length - 1];
        OURS.push((window._ganttQaHistory || []).slice(-1)[0]);   // 발송 확인 글에 목록이 있어도 우리 글이다
        if (window._renderGanttQaMessages) window._renderGanttQaMessages();
    }
    // 글이 바뀌면 앞서 띄운 [발송] 확인은 옛 글이다 → 못 나가게 거둔다
    function unready(c) { Object.keys(SENT).forEach(function (n) { if (SENT[n] !== c) return; delete SENT[n]; if (window._qaPendingWrite && window._qaPendingWrite.nonce === n) window._qaPendingWrite = null; window._ganttQaPendingConfirmButtons = null; }); }
    var VERB = /^\s*(\d)\s*번\s*(?:은|는|을|를|건은|건|거|메일)?\s*(?:그\s*(?:사람|분)\s*(?:한테|에게|께)\s*)?(?:좀\s*)?(이대로\s*)?(답장|회신|초안|문의|빼|제외|준비|보내|발송|건너|넘어가|되돌|취소|보여|펼쳐|열어|넘겨|전달|고쳐|수정|바꿔)([^:：]{0,14}?)(?:[:：]\s*([\s\S]+))?$/;
    // 번호 뒤에 온 말의 뜻 — VERB 에 없는 말투. 예전엔 "8번 다시 살려줘"·"2번은 왜 해야 돼?" 에 "목록을 보여드린 적이 없습니다" 라고 했다(2026-12-29 실측: 여섯 마디 모두)
    var NAME9 = '([가-힣]{2,4}(?:\\s*(?:책임매니저|책임|선임|매니저|수석|팀장|과장|부장|차장|대리|이사|소장))?(?:\\s*님)?)';
    function talk9(q) {
        var m = /^\s*(\d)\s*번\s*(?:(?:은|는|을|를|건은|건|거|메일|카드)(?=\s))?\s*([\s\S]{1,120}?)\s*[.!?？]*\s*$/.exec(String(q || '')); if (!m) return null; var n = +m[1], t = m[2], w, o = function (k, a) { return { n: n, k: k, a: a || '' }; };
        if (/(고치|수정하?|바꾸)기\s*전|원래\s*(대로|글|초안)|처음\s*(초안|글|거|것)|이전\s*(초안|글)/.test(t)) return o('was');
        if (/살려|복구|다시\s*(넣|올려|꺼내)|(건너|미루|미룬|뺀)\S*\s*(거|것)?\s*(취소|되돌)/.test(t)) return o('undo');
        if (/^(이건|이거)?\s*(왜|어째서|무슨\s*(이유|까닭))|(이유|까닭|근거)(가|는|를|은)?\s*(뭐|무엇|알려|말해|$)/.test(t)) return o('why');
        if (/(원문|원본|받은\s*(글|메일)|온\s*메일)/.test(t) && /보여|열어|읽어|펼쳐|뭐|$/.test(t) && !/빼|넣|붙/.test(t)) return o('raw');
        if ((w = /^제목\s*(?:을|은|를)?\s*["“'‘]?([\s\S]{2,150}?)["”'’]?\s*(?:으로|로)\s*(?:바꿔|고쳐|수정|변경|해)/.exec(t))) return o('subj', w[1].trim());
        if (/참조/.test(t)) { w = t.replace(/^.*?참조\s*(?:에서|에|로|는|를)?\s*/, ''); if (!/[가-힣]{2,}/.test(w.replace(/(넣|빼|추가|제외|해|줘|주세요)\S*/g, ''))) w = t.replace(/참조.*$/, ''); return o(/빼|제외|지워/.test(t) ? 'ccout' : 'ccin', w.replace(/(도|를|을|은|는|이랑|랑)?\s*(같이\s*)?(넣|추가|빼|제외|지워|걸어|해\s*줘|해\s*주세요)[\s\S]*$/, '').replace(/(를|을|도|으로|로)\s*$/, '').trim()); }
        if ((w = new RegExp('^(?:에?\\s*말고\\s*|대신\\s*|받는\\s*(?:사람|분)\\s*(?:을|를|은)?\\s*)' + NAME9 + '\\s*(?:한테|에게|께|으로|로)').exec(t))) return o('to', w[1]);
        if (/(넣|적어|써|줄여|바꿔|바꾸|추가|지워|빼|말해|물어|여쭤|다듬|맞춰)\S*\s*(줘|주세요|줄래|달라)?$/.test(t) && !/찾아|누구|언제/.test(t)) return o('fix', t);
        return o('menu');
    }
    function srcOf(c) { var x = c.x || {}, t = hs9(hideCard(String(x.b || c.txt || ''))).trim(); return t ? '받은 글 — ' + (x.w || c.who) + ' · ' + md(c.t) + ' · ' + cut(c.sj, 90) + '\n\n' + (t.length > 1500 ? t.slice(0, 1500) + '…\n\n(앞부분만 옮겼습니다)' : t) + (x.part || c.part ? '\n\n(메일함에서 앞부분만 받은 글입니다. 나머지는 메일을 직접 열어 보세요)' : '') : ''; }
    function whyOf(c) { return '**' + cut(what(c), 120) + '**\n- 까닭: ' + (c.why || '-') + (c.impact ? '\n- 미루면: ' + c.impact : '') + ([].concat(c.asked || []).filter(Boolean).length ? '\n- 원문의 말: "' + hs9(cut([].concat(c.asked)[0], 160)) + '"' : '') + '\n- 근거: ' + (c.eco9 ? '결재 문서함과 생산 일정표' : md(c.t) + ' 메일 "' + cut(c.sj, 80) + '"') + (c.pre ? '\n- 먼저 볼 것: ' + c.pre : ''); }
    async function talkDo(c, k) {
        var no = k.n + '번'; if (k.k === 'menu') return no + '으로는 이렇게 하실 수 있습니다: "보여줘" · "왜 해야 돼?" · "원문 보여줘" · "더 짧게 고쳐줘" · "참조에 ○○ 넣어줘" · "나중에 할게" · "건너뛰어" · "보내줘"(보내기 전에 한 번 더 여쭙니다)';
        if (k.k === 'why') return whyOf(c); if (k.k === 'raw') return srcOf(c) || no + '은 메일이 아니라 ' + (c.eco9 ? '결재 문서와 생산 일정표' : '모아 둔 자료') + '에서 찾은 것이라 열어 볼 원문이 없습니다. 까닭은 "' + no + ' 왜 해야 돼?" 로 보실 수 있습니다.';
        if (k.k === 'undo') { if (c.state !== 'skip') return no + '은 목록에 그대로 있습니다.'; undo(c); return no + '을 다시 올렸습니다.'; }
        if (k.k === 'was') { if (!c.was) return no + '은 고친 적이 없습니다.'; unready(c); Object.assign(c, c.was); c.was = null; c.state = ''; paint(); return '↩ ' + no + '을 고치기 전 글로 되돌렸습니다.\n\n' + c.body; }
        var rd9 = c.state === 'ready' ? '\n앞서 한 보낼 준비는 거뒀습니다. 보내시려면 다시 준비하세요.' : '';
        if (k.k === 'subj') { keepWas(c); unready(c); c.subject = k.a; c.state = ''; paint(); return '✏️ ' + no + ' 제목을 바꿨습니다. 본문·받는 사람·참조는 그대로입니다.\n제목: ' + c.subject + rd9; }
        var N = String(k.a).split(/\s*(?:,|·|\s그리고\s|하고|이랑)\s*/).map(function (x) { return x.replace(/\s*(책임매니저|책임|선임|매니저|수석|팀장|과장|부장|차장|대리|이사|소장)?\s*님?$/, '').trim(); }).filter(Boolean); if (!N.length) return '누구인지 이름으로 말해 주세요. 예: "' + no + ' 참조에 ○○ 넣어줘"';
        var bad = N.filter(function (x) { return !mailOf(RUN.G, x); }); if (bad.length) return '✋ ' + bad.join(', ') + ' 님의 메일 주소를 하나로 정하지 못했습니다. ' + no + ' 카드의 [고치기]에서 주소를 적어 주세요.';
        var E = N.map(function (x) { return mailOf(RUN.G, x); }), cc = (c.cc == null ? ccOf(RUN.G, c) : emails(c.cc)).slice(); keepWas(c);
        if (k.k === 'ccin') { var ad = E.filter(function (e) { return cc.indexOf(e) < 0 && emails(c.to).indexOf(e) < 0; }); if (!ad.length) return N.join(', ') + ' 님은 이미 들어 있습니다.'; unready(c); c.cc = cc.concat(ad).join(', '); c.state = ''; paint(); return no + ' 참조에 ' + N.join(', ') + ' 님을 넣었습니다. 본문과 제목은 그대로입니다.\n받는 사람: ' + c.to + '\n참조: ' + c.cc + (fitCc(emails(c.cc)).length ? '' : '\n⚠️ 참조가 ' + emails(c.cc).length + '명이라 발송 도구에 다 들어가지 않습니다. 이대로 준비하면 참조가 모두 비워집니다. "참조에서 ○○ 빼줘" 로 줄이거나, 그룹웨어에서 전체 답장으로 보내세요.') + rd9; }
        if (k.k === 'ccout') { var lf = cc.filter(function (e) { return E.indexOf(e) < 0; }); if (lf.length === cc.length) return N.join(', ') + ' 님은 참조에 없습니다.'; unready(c); c.cc = lf.join(', '); c.state = ''; paint(); return no + ' 참조에서 ' + N.join(', ') + ' 님을 뺐습니다. 본문과 제목은 그대로입니다.\n참조: ' + (c.cc || '없음') + rd9; }
        return '';
    }
    function keepWas(c) { c.was = { body: c.body, opts: c.opts, to: c.to, cc: c.cc, who: c.who, subject: c.subject, fwd: c.fwd, body0: c.body0, why: c.why, open: c.open }; }
    /** 다른 길(js/109)이 먼저 물어보는 곳 — "이 말은 지금 할 일 목록의 번호를 가리키나". 참이면 그대로 이 파일로 넘겨야 한다 */
    /* "오늘 내가 처리할 업무 처리해줘" 처럼 대상이 '내 할 일' 뿐인 말 — 모양을 하나씩 늘리면 13가지 가운데 1가지만 알아들었다(2026-12-29 실측).
       때·나·할 일·부탁하는 말을 모두 지우고 남는 낱말이 없을 때만 받는다. 남으면(제품·결재·완료·현황…) 다른 일이다 */
    var AW = [/^(오늘|내일|지금|당장|이번|주|주말|연휴|휴가|퇴근|하루)$/, /^(오늘|내일|연휴|휴가|주말|퇴근)?(전|안|중|사이)(에|까지)?$/, /^(까지|오늘까지|내일까지)$/, /^(내|내가|제|제가|나|나의|저)$/, /^(할|해야|하는|할일|처리할|처리해야|밀린|급한|쌓인|중요한|남아있는)(할)?$/, /^(할\s*)?(일|업무|거|것|건|할일)(들)?(을|를|은|는|이|도|좀|부터)?$/, /^(좀|다|전부|모두|빨리|알아서|대신|먼저|미리|같이|한번|부터)$/, /^(찾아서?|골라서?|모아서?|정리해서?|챙겨서?|보고)$/, /^(대신)?(처리|준비|해결|시작)?(좀)?(해|하)?(줘|주세요|줄래|주라|둬|놔|봐|봐줘|자|부탁해|부탁|부탁해요|줘요)?(요)?$/];
    function askWide(q) {
        var W = String(q || '').replace(/[.!~…,]/g, ' ').trim().split(/\s+/); if (!W[0] || W.length > 9 || /[?？\d#]/.test(q)) return false;
        if (!W.every(function (w) { return AW.some(function (r) { return r.test(w); }); })) return false;
        var s = W.join(' '), obj = /(^|\s)(할일|일|업무|거|것|건)(들)?(을|를|은|는|이|도|좀|부터)?(\s|$)/.test(s), mod = /(^|\s)(할|해야|처리할|처리해야|밀린|급한|쌓인|남아있는|할일\S?)(\s|$)/.test(s);
        return obj && /(해|줘|주세요|줄래|부탁|둬|놔)\S*$/.test(s) && (/(^|\s)(대신|처리|준비)/.test(s.replace(/처리(할|해야)/g, '')) || mod) && (mod || /(^|\s)(업무|할일)|(내|제)\s+일|대신/.test(s));
    }
    /* ☎️ "○○ 님한테 물어볼 거" · "○○ 님이랑 통화하는데 걸린 거" 는 js/149 가 줄 것까지 모아 답한다 — 여기서 재촉 메일로 받아 가로채고 있었다(2026-12-30 실측) */
    function talkQ(q) { try { return !!(window._qaCallAsk9 && window._qaCallAsk9(String(q || ''))); } catch (e) { return false; } }
    P.poke = { re: P.poke, test: function (q) { return this.re.test(q) && !talkQ(q); }, exec: function (q) { return this.re.exec(q); } };
    P.ask = { re: P.ask, test: function (q) { return this.re.test(q) || askWide(q); } };
    function owns(q0) {
        if (editOut9(Date.now())) return false;
        if (on() && (!!eolQ(q0) || memoQ(q0) || pawaQ(q0) || vouQ(q0) || vouOn(q0) || cloQ(q0) || keepOn9(q0) || ecfQ(q0) || qbrQ(q0) || deqQ(q0) || pdyQ(q0) || hndQ(q0) || latQ(q0) || qteQ(q0) || mtgQ(q0) || !!fstQ(q0) || !!lvQ(q0) || !!calQ(q0) || !!fldQ(q0) || !!sopQ(q0) || !!ndvQ(q0) || decQ(q0) || tickQ(q0) || brfQ(q0) || nyQ(q0) || nyOn(q0) || mtodoQ(q0, Date.now()))) return true;
        if (on() && (meetQ(q0) || absMailQ(q0) || oweQ(q0) || dutyQ(q0, Date.now()) || monthQ(q0, Date.now()) || waitQ(q0) || recentQ(q0) || listAct(q0).length || upAsk(q0) || planAsk(q0) || shipAsk(q0) || prepQ(q0) || withName(q0) || toldQ(q0) || deckMailQ(q0) || formNum(q0) || dmsQ(q0) || regQ(q0) || !!didQ(q0, Date.now()) || didNext(q0) || provQ(q0) || befNum(q0) || befQ(q0) || helpQ(q0) || restOn(q0))) return true;
        if (on() && ['ask', 'stat', 'close', 'mail', 'day', 'apv', 'team', 'form', 'poke', 'cover', 'hand'].some(function (k) { return k === 'cover' ? covQ(String(q0 || '')) : P[k].test(String(q0 || '')); })) return true; if (on() && coverOn(String(q0 || ''))) return true;   // 목록을 새로 만드는 말 — 다른 길이 먼저 받으면 나를 이름으로 부른 메일이 빠진 답이 나왔다
        if (!on() || !near9(q0)) return false; var q = norm9(q0);
        return VERB.test(q) || P.left.test(q) || (/^\s*\d\s*번/.test(q) && !!talk9(q)) || (RUN.how === 'hand' && P.handOne.test(q)) || /^\?번 [?!]/.test(q) || P.next.test(q) || manySkip(q).length > 0 || manyLater(q).length > 0 || ((P.again.test(q) || P.sheet.test(q)) && RUN.L.some(function (c) { return c.deleg; }));
    }
    // 사이에 다른 답이 끼어도 목록에 있는 분을 이름으로 부르면(30분 안) 내 목록의 그 카드다 — 그 밖의 말은 가장 최근 답이 내 목록일 때만
    function near9(q0) {
        if (!RUN || (!RUN.L.length && RUN.how !== 'day') || Date.now() - RUN.at > 6 * 36e5) return false; if (((window._qaSaidList || {}).at || 0) <= RUN.at && mine9()) return true;
        if (backTo(q0) && ((window._qaSaidList || {}).at || 0) <= RUN.at && Date.now() - RUN.at <= 18e5 && mine9(true)) return true;
        if (!RUN.msg || (window._ganttQaHistory || []).indexOf(RUN.msg) < 0 || Date.now() - RUN.at > 18e5) return false; var r = callRef(RUN, q0); return !!(r && (r.who || (r.undo && r.undo.length)));
    }
    // 번호는 가장 최근에 보여 준 목록의 것이다 — 할 일 목록 뒤에 다른 답이 목록이나 표를 냈으면 "1번" 은 그 답의 1번이다(전엔 엉뚱한 메일이 펼쳐졌다)
    // 다른 것을 묻고 돌아온 말 — 숫자 번호나 '뭐 남았어' 는, 사이의 답이 번호 목록·표가 아니면(점 찍은 줄뿐이면) 할 일 목록으로 본다. "첫 번째"·"다음 거" 는 그 답의 줄일 수 있어 넣지 않는다(2026-12-29)
    function backTo(q) { return /^\s*(?:(?:그럼|그러면|이제|자|좋아|아까)[,.]?\s+)?\d\s*번(?!째)/.test(String(q || '')) || P.left.test(String(q || '')); }
    function mine9(loose) {
        var h = window._ganttQaHistory || []; if (!RUN || !RUN.msg || h.indexOf(RUN.msg) < 0) return false;
        for (var i = h.length - 1; i > h.indexOf(RUN.msg); i--) { var m = h[i]; if (RUN.last && m === RUN.last) return true; if (m.role === 'user' || m === SAID || OURS.indexOf(m) >= 0) continue; if (/<table|^\s*\|/m.test(m.text) || (String(m.text).match(loose ? /^\s*\**\d{1,2}[.)]\s/gm : /^\s*(?:\**\d{1,2}[.)]|[-•·*]\s)/gm) || []).length >= 2) return false; }
        return true;
    }
    async function later9(L, q, at9) {
        var wk = /다음\s*주/.test(q), d = new Date(t00()), u = at9 ? at9 : wk ? +d + ((8 - d.getDay()) % 7 || 7) * DAY : t00() + DAY; L.forEach(function (c) { unready(c); c.state = 'skip'; c.late = u; up(); }); paint();
        await edit(function (m) { L.forEach(function (c) { m.seen[c.key] = { at: Date.now(), how: 'later', until: u, kind: c.kind, sj: cut(c.sj, 80), who: cut(c.who, 30) }; }); }); return md(u);
    }
    function manyLater(q) { var m = /^\s*((?:\d\s*번?\s*(?:,|·|과|와|이랑|랑|하고|그리고)?\s*)+)(?:은|는|을|를)?\s*(?:모두|다|전부)?\s*(?:내일|나중에?|다음\s*주)(?:에|로)?\s*(?:할게|하자|해\s*줘|할래|볼게|보자|미뤄|미루|처리)?\S{0,4}\s*[.!]*\s*$/.exec(q); return m ? (m[1].match(/\d/g) || []).map(Number) : []; }
    // 📌 팀에 부탁한 자료 — 답한 분과 안 낸 분, 온 답은 원문 앞부분 그대로
    function teamText(full) {
        return RUN.L.filter(function (c) { return c.deleg; }).map(function (c, i) { var D = c.deleg; return (i + 1) + '. **' + cut(c.sj, 90) + '** (' + when(c) + ')\n   - 낸 분 ' + D.ans.length + ': ' + (D.ans.map(function (p) { return p.n + ' (' + md(p.t) + ')' + (full ? ' — ' + p.b : ''); }).join(full ? '\n     ' : ', ') || '없음') + '\n   - 안 낸 분 ' + D.miss.length + ': ' + (D.miss.join(', ') || '없음'); }).join('\n');
    }
    // 하나를 처리하면 못 넣은 것 하나가 맨 아래로 올라온다(번호는 안 바뀐다)
    function up() { if (RUN && RUN.rest.length && RUN.L.filter(function (c) { return c.state !== 'skip' && c.state !== 'sent'; }).length < P.max) RUN.L.push(RUN.rest.shift()); }
    function keepOn(c) { c.many = 0; paint(); edit(function (d) { d.shown = d.shown || {}; var k = sid(c.key); d.shown[k] = Object.assign(d.shown[k] || { n: 1, day: t00() }, { keep: 1 }); }); }
    function stop(c) { return edit(function (d) { d.seen[c.key] = { at: Date.now(), how: 'stop', kind: c.kind, sj: cut(c.sj, 80), who: cut(c.who, 30) }; tally(c.kind, 'skip')(d); }); }
    function undo(c) { var lt = c.late; c.late = 0; c.state = ''; paint(); edit(function (d) { delete d.seen[c.key]; var t = d.cnt[c.kind]; if (!lt && t && t.skip) t.skip--; }); }
    function openSay(c) { c.open = true; paint(); var n = RUN.L.indexOf(c) + 1; say(n + '번을 펼쳤습니다.\n\n받는 사람: ' + (c.to || '모름') + '\n제목: ' + c.subject + '\n\n' + c.body + (awayText(c, RUN.G, Date.now()) ? '\n\n✈️ 받는 분 가운데 자리를 비우는 분: ' + awayText(c, RUN.G, Date.now()) + ' (본인이 메일에 적은 기간)' : '')); }
    // 다음 것 — "다음 거" 는 방금 다룬 카드의 다음 카드, "나머지·더" 는 못 넣은 것을 이어서 번호를 붙여 올린다
    function nextPlan(R, q) {
        var todo = R.L.filter(function (c) { return c.state !== 'sent' && c.state !== 'skip'; }), i = R.L.indexOf(R.cur), nx = /다음/.test(q) && i >= 0 ? todo.filter(function (c) { return R.L.indexOf(c) > i; })[0] : null;
        return nx ? { open: nx } : R.rest.length ? { add: R.rest.slice(0, P.max) } : { left: todo };
    }
    async function next(q) {
        var p = nextPlan(RUN, q); if (p.open) { RUN.cur = p.open; openSay(p.open); return; }
        if (p.add) { var n = RUN.L.length; p.add.forEach(function (c) { RUN.L.push(c); }); RUN.rest = RUN.rest.filter(function (c) { return p.add.indexOf(c) < 0; }); paint(); say('목록에 ' + p.add.length + '건을 더 올렸습니다.\n\n' + p.add.map(function (c, k) { return (n + k + 1) + '. ' + cut(c.who, 20) + ' — ' + cut(c.why || c.sj, 70); }).join('\n') + '\n\n"' + (n + 1) + '번 보여줘" 라고 하시면 초안을 펼칩니다.' + (RUN.rest.length ? ' 아직 ' + RUN.rest.length + '건이 더 있습니다.' : '')); await edit(count(p.add)); return; }
        say((RUN.wait ? '나머지 ' + RUN.wait + '건은 아직 살펴보는 중입니다. 잠시 뒤 다시 말해 주세요.' : '더 준비한 것은 없습니다.') + (p.left.length ? ' 위 목록에서 아직 안 하신 것은 ' + p.left.map(function (c) { return RUN.L.indexOf(c) + 1; }).join('·') + '번입니다.' : ' 위 목록은 모두 처리하셨습니다.') + (RUN.no.length ? ' 이미 회신했거나 답할 것이 없어 뺀 ' + RUN.no.length + '건은 목록 아래 "더 보기" 에 있습니다.' : ''));
    }
    async function skip(c) { unready(c); c.state = 'skip'; up(); paint(); await edit(function (d) { d.seen[c.key] = { at: Date.now(), how: 'skip', kind: c.kind, sj: cut(c.sj, 80), who: cut(c.who, 30) }; tally(c.kind, 'skip')(d); }); }
    window._pmAgentIn = function (id, i, k, v) { if (RUN && RUN.id === id && RUN.L[i]) RUN.L[i][k] = v; };
    window._pmAgentDo = async function (id, i, a) {
        if (RUN && RUN.id === id && a === 'gotok' && RUN.got[i]) { var g0 = RUN.got.splice(i, 1)[0]; g0.gone = 1; paint(); edit(function (d) { d.seen[g0.key] = { at: Date.now(), how: 'read', kind: g0.kind, sj: cut(g0.sj, 80), who: cut(g0.who, 30) }; }); return; }
        if (RUN && RUN.id === id && a === 'backok' && (RUN.drop.back || [])[i]) { var b0 = RUN.drop.back.splice(i, 1)[0]; paint(); edit(function (d) { d.seen['b|' + Math.round(b0.t / 6e4)] = { at: Date.now(), how: 'read', kind: 'back' }; }); return; }
        if (RUN && RUN.id === id && a === 'mateok' && (RUN.drop.mate || [])[i]) { var m0 = RUN.drop.mate.splice(i, 1)[0]; paint(); edit(function (d) { d.seen[m0.id] = { at: Date.now(), how: 'read', kind: 'mate', sj: cut(m0.sj, 80) }; }); return; }
        if (RUN && RUN.id === id && a === 'covok' && (RUN.drop.cov || [])[i]) { var v0 = RUN.drop.cov.splice(i, 1)[0]; paint(); edit(function (d) { d.seen['w|' + Math.round(v0.t / 6e4)] = { at: Date.now(), how: 'read', kind: 'cover', sj: cut(v0.sj, 80) }; }); return; }
        if (RUN && RUN.id === id && a === 'bossok' && (RUN.drop.boss || [])[i]) { var z0 = RUN.drop.boss.splice(i, 1)[0]; paint(); edit(function (d) { d.seen['m|' + Math.round(z0.t / 6e4)] = { at: Date.now(), how: 'read', kind: 'boss', sj: cut(z0.sj, 80) }; }); return; }
        if (RUN && RUN.id === id && a === 'sysok' && (RUN.drop.sys || [])[i]) { var y0 = RUN.drop.sys.splice(i, 1)[0]; paint(); edit(function (d) { d.seen[sysKey9(y0.sj)] = { at: Date.now(), how: 'read', kind: 'sys', sj: cut(y0.sj, 80) }; }); return; }
        if (RUN && RUN.id === id && /^r(keep|stop)$/.test(a) && RUN.rest[i]) { var r0 = RUN.rest.splice(i, 1)[0]; if (a === 'rkeep') { r0.open = false; RUN.L.push(r0); keepOn(r0); } else { r0.gone = 1; paint(); stop(r0); } return; }
        if (RUN && RUN.id === id && a === 'info') { RUN.info = !RUN.info; paint(); return; }
        if (RUN && RUN.id === id && a === 'more') { RUN.more = !RUN.more; paint(); return; }
        if (RUN && RUN.id === id && /^pass:/.test(a) && RUN.got[i]) {
            var g = RUN.got[i], nm = g.next[a.slice(5)] || ''; if (!nm) { nm = (window.prompt('어느 분께 전할까요? (주소록의 이름)', '') || '').trim(); if (!nm) return; }
            if (!mailOf(RUN.G, nm)) { say('✋ ' + nm + ' 님의 메일 주소를 하나로 정하지 못했습니다. 이름을 다시 확인해 주세요.'); return; }
            if (mailOf(RUN.G, nm) === emails(g.x.se)[0]) { say('✋ ' + nm + ' 님은 이 답을 보낸 분입니다. 다른 분을 골라 주세요.'); return; }
            pass(RUN.G, g, nm); g.open = true; RUN.got.splice(i, 1); RUN.L.push(g); paint(); return;
        }
        if (!RUN || RUN.id !== id || !RUN.L[i]) { if (window.showToast) window.showToast('지난 목록입니다. "오늘 할 일 준비해줘" 로 다시 불러 주세요.', 'info'); return; }
        var c = RUN.L[i]; RUN.cur = c; if (c.lazy9 && /^(open|edit)$/.test(a)) { if (a === 'open' && c.open) { c.open = false; paint(); return; } if (await wake9(c)) { c.open = true; if (a === 'edit') c.state = 'edit'; paint(); } return; } if (a === 'go') go(c); else if (a === 'edit') { unready(c); c.open = true; c.state = 'edit'; paint(); } else if (a === 'close') { c.state = ''; paint(); } else if (a === 'skip') skip(c); else if (/^opt:/.test(a)) { var oz = a.split(':'), op = (c.opts || [])[+oz[1]], v = op && op.a[+oz[2]]; if (v) { c.body00 = c.body00 || c.body0; c.body0 = fillBlank(c.body0, op.b, v); c.body = fillBlank(c.body, op.b, v); paint(); } } else if (a === 'open') { c.open = !c.open; paint(); } else if (a === 'fwd') { var ip = document.getElementById('gantt-qa-input'); if (ip) { ip.value = (i + 1) + '번 넘겨줘: '; ip.focus(); } } else if (a === 'apv') openApv(c); else if (a === 'body') openBody(c); else if (a === 'none') { c.body = c.body.split(CK).join('해당 없음'); paint(); }
        else if (a === 'undo') undo(c); else if (a === 'keep') keepOn(c); else if (a === 'stop') { unready(c); c.state = 'skip'; c.many = 0; up(); paint(); stop(c); }
    };

    // 보낸 것이 확인되면 센다(누른 것이 아니라 실제로 나간 것). 고쳐 보냈으면 무엇을 고쳤는지 배울지 묻는다
    async function sent(c) {
        var hs = howSent(c.body00 || c.body0, c.body), ed = hs.how === 'edited'; c.state = 'sent'; up(); paint(); await edit(function (d) { d.seen[c.key] = { at: Date.now(), how: hs.how, kind: c.kind, sj: cut(c.sj, 80), who: cut(c.who, 30) }; tally(c.kind, hs.how, hs.pct)(d); }); if (!ed) return;
        try {
            var r = await window._qaPlainAi9('메일 초안을 사람이 고쳤다. 다음 초안에도 쓸 말투·형식 규칙이 드러나면 한국어 한 문장(80자 이내)으로 적어라. 이번 건에만 해당하는 사실(날짜·품번·이름·수량)은 적지 마라. 규칙이 없으면 "없음" 만 적어라.', '[초안]\n' + c.body0 + '\n\n[사람이 고친 글]\n' + c.body, 300), t = cut(r, 100);
            if (!t || /^["']?없음/.test(t) || /\d{3,}/.test(t)) return; PENDSTYLE = t;
            window._ganttQaShowConfirmButtons('📘 **초안을 이렇게 고치셨습니다. 다음부터 이렇게 쓸까요?**\n\n> ' + t + '\n\n내 초안에만 씁니다.', [{ label: '📘 그렇게 쓰기', value: '이 말투 배워', style: 'confirm' }, { label: '이번만', value: '말투 안 배움', style: 'cancel' }]); if (window._renderGanttQaMessages) window._renderGanttQaMessages();
        } catch (e) { /* 배우기는 덤 */ }
    }
    function wrapExec() {
        var f = window._qaExecWriteDraft; if (typeof f !== 'function' || f._pmA) return;
        var w = async function (nonce) { var r = await f.apply(this, arguments), c = SENT[nonce]; if (c) { delete SENT[nonce]; if (r && r.ok) setTimeout(function () { sent(c); }, 300); else { c.state = ''; paint(); } } return r; }; w._pmA = 1; window._qaExecWriteDraft = w;
    }

    function doneToday() {
        var S = mem().seen, t0 = t00(), K = Object.keys(S).filter(function (k) { return S[k].at >= t0; }).sort(function (a, b) { return S[a].at - S[b].at; }), ln = function (s) { var d = new Date(s.at); return '- ' + ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2) + ' ' + (KIND[s.kind] || '') + (s.who ? ' → ' + s.who : '') + (s.sj ? ' "' + s.sj + '"' : '') + (s.how === 'edited' ? ' (고쳐서)' : ''); };
        K = K.filter(function (k) { return !/read|later/.test(S[k].how); }); var A = K.filter(function (k) { return !/skip|stop/.test(S[k].how); }), B = K.filter(function (k) { return /skip|stop/.test(S[k].how); }), L = RUN && RUN.at >= t0 ? RUN.L.filter(function (c) { return !S[c.key]; }).map(function (c) { return '- ' + kindOf(c) + ' → ' + cut(c.who, 30) + ' "' + cut(c.sj, 80) + '" (' + when(c) + ')'; }) : [];
        return { n: K.length, t: '🧑‍💼 **오늘 업무 에이전트로 한 일** — 보냄 ' + A.length + ' · 건너뜀 ' + B.length + ' · 남음 ' + L.length + (A.length ? '\n\n**보냄**\n' + A.map(function (k) { return ln(S[k]); }).join('\n') : '') + (B.length ? '\n\n**건너뜀**\n' + B.map(function (k) { return ln(S[k]); }).join('\n') : '') + (L.length ? '\n\n**남음**\n' + L.join('\n') : '') + (K.length || L.length ? '' : '\n\n아직 처리한 것이 없습니다. "오늘 할 일 준비해줘" 로 시작해 주세요.') };
    }
    /* 🌙 "퇴근 전 정리해줘" 바로 뒤에 하는 말 — 일일 노트·한 일만·넘기기·팀장님 보고(2026-12-30). AI 가 보내지 않은 메일을 '한 일' 로 적고,
       보고 글에 근태·사내 시스템 일까지 넣었다. 한 일은 내가 보낸 메일과 올린 결재에서만, 개인·행정 일은 노트와 보고에 넣지 않는다 */
    var CLO9 = null, PERS9 = /휴가|연차|반차|근태|근무\s*(계획|변동)|의료비|경조|출산|육아|복지|급여|평가|연장\s*근무|시간\s*외|교통비|법인\s*카드|전표|경비|건강\s*검진|자산관리|연봉|연말\s*정산|복리\s*후생|동호회|부고|축의|병원|(항공|항공권|숙소|호텔|여행|비행기|좌석)\S*\s*(예약|결제|취소|확인)/, MIX9 = '제목만 적은 회신은 상대 물음 아래에 답을 적으신 메일입니다. 무엇을 답하셨는지는 직접 더해 주세요.';
    function cloMark(o) { CLO9 = Object.assign({ at: Date.now(), msg: SAID, I: CLO9 && Date.now() - CLO9.at < 18e5 ? CLO9.I : null, du: CLO9 ? CLO9.du : null }, o || {}); }   // I = 넘기기 전의 할 일(넘긴 것도 보고에는 남는다)
    function cloQ(q) {
        q = String(q || '').trim(); if (!CLO9 || Date.now() - CLO9.at > 18e5 || q.length > 45 || /[?？]\s*$|#G/.test(q) || (window._ganttQaHistory || []).slice(-1)[0] !== CLO9.msg) return '';
        if (/(노트|일지|일일\s*보고)/.test(q) && /(쓸|넣을|적을|올릴|붙일)\s*(글|내용|거|것|말)|글로|문장으로/.test(q)) return 'text';
        if (/행정|뺀\s*(거|것|일)/.test(q) && /붙여|더해|추가|넣어|포함/.test(q)) return 'adm';
        if (/(내일|다음\s*날|이어서)\s*(할|해야)/.test(q) && /붙여|더해|추가|넣어|같이\s*(적|써)/.test(q) && !/간트|메일/.test(q)) return 'next';
        if (/한\s*줄|한\s*마디|한\s*문장/.test(q) && /팀장|보고/.test(q) && !/메일/.test(q)) return 'one';
        if (/아침|출근/.test(q) && /볼\s*수|보이게|나오게|띄워|떠\s*있|알려\s*(줘|주)|챙겨/.test(q) && !/뭐|할\s*일/.test(q)) return 'morn';
        if (/(노트|일지|일일\s*보고)/.test(q) && /(적어|써|넣어|옮겨|올려|남겨|기록|저장|작성)/.test(q) && !/열어|보여/.test(q)) return 'note';
        if (/팀장/.test(q) && /(보고|메일)/.test(q) && !/답|회신|온\s|왔/.test(q)) return 'boss';
        if (/(내일|남은|나머지|못\s*한|이거|전부|다)\S*/.test(q) && cloDay(q, Date.now()) && /(넘겨|넘기|미뤄|미루|옮겨|이월)/.test(q)) return 'move'; return '';
    }
    function cloDay(q, now) { var m = /(\d{1,2})\s*(?:\/|월\s*)(\d{1,2})/.exec(q), d = new Date(now); d.setHours(0, 0, 0, 0); if (m) { var a = new Date(d.getFullYear(), m[1] - 1, +m[2]); if (a.getMonth() !== m[1] - 1) return 0; if (+a < +d - 60 * DAY) a.setFullYear(a.getFullYear() + 1); return +a > +d ? +a : 0; } return /다음\s*(근무일|출근)|(연휴|휴일|주말)\s*(뒤|지나|끝나)/.test(q) ? nextWork(+d) : 0; }
    /** 순수 함수 — 노트와 보고에 넣을 { did: [{ p, name, s }], next: [{ p, name, s }], ask: [글], make: 글 } */
    function cloPick(rows, docs, I, o) {
        var t = o.now, B = (o.boss || []).map(function (b) { return b.name; }), one = function (s) { return String(s || '').replace(/\s*\((?:지금|올린)[^)]*\)/g, '').replace(/ \(\d+\/\d+ 새 일정 메일 확인\)/, '').trim(); }, nm = function (s) { return cut(String(s).replace(/^\s*((re|fw|fwd)\s*:\s*)+/i, '').trim(), 60); };
        var did = (rows || []).filter(function (r) { return !PERS9.test(r.sj + ' ' + r.s); }).map(function (r) { return { p: r.p || '', name: nm(r.sj), s: didLine(r, 150), by: (/ \(([^()]*에게 \S+)\)$/.exec(didLine(r, 150)) || [])[1] || '' }; }).concat((docs || []).filter(function (d) { return !PERS9.test(d.title + ' ' + (d.formName || '')); }).map(function (d) { return { p: o.pj ? o.pj({ sj: d.title, b: '', ps: [] }) || '' : '', name: nm(d.title), s: '결재 올림: ' + cut(d.title, 90) }; }));
        var at = function (x) { var p = { x: x }, A = [dutyDue(x, t), asm9(p, t), x.bye && x.bye.a, x.at].filter(function (d) { return d && d >= t - DAY; }); return A.length ? Math.min.apply(null, A) : 0; };
        var next = (I || []).filter(function (x) { return /^(reply|nudge|apv)$/.test(x.kind) && !PERS9.test(x.short + ' ' + x.sj) && B.indexOf(x.who) < 0 && at(x) && at(x) < t + 14 * DAY; }).sort(function (a, b) { return at(a) - at(b); }).slice(0, 5).map(function (x) { return { p: String(x.f || '').replace(/\.json$/, ''), name: nm(x.sj || x.short), s: one(x.short) + (/^\d+\/\d+ 생산 전/.test(x.short) ? '' : ' (' + md(at(x)) + ' 전)') }; });
        var E = o.said || { did: [], dec: [], me: [] }, tell = (I || []).filter(function (x) { return x.kind === 'ship' && x.warn && x.pd && (decShip(x.nm) || {}).sure; }).map(function (x) { return { p: '', name: nm('출하일 알리기 ' + x.nm), s: '출하 ' + md(decShip(x.nm).ship) + ' 로 정한 것을 고객께 알리기: ' + x.nm + (x.due && x.due !== decShip(x.nm).ship ? ' (고객 회의록에는 ' + md(x.due) + ')' : '') }; }), my9 = E.me.filter(function (r) { return !PERS9.test(r.s); }).slice(0, 5).map(function (r) { var s = r.due ? r.s.replace(/^(오늘|내일|모레)\s+/, '') : r.s; return { p: '', name: nm(s), s: s + (r.ctx ? ' (' + r.ctx + ')' : '') + (r.due ? ' — ' + wd9(r.due) + ' 까지' : '') }; });
        did = did.concat(E.did.filter(function (z) { return !z.adm; })); next = my9.concat(tell, next);
        return { did: did, dec: E.dec, admL: E.did.filter(function (z) { return z.adm; }), adm: E.did.filter(function (z) { return z.adm; }).map(function (z) { return z.name; }), next: next, ask: (I || []).filter(function (x) { return x.kind === 'ship' && x.warn && x.pd && !(decShip(x.nm) || {}).sure; }).map(function (x) { return shipWarn9(x).replace(/^정할 것: /, ''); }).slice(0, 2), make: (I || []).filter(function (x) { return x.kind === 'plan' && x.due >= t - DAY && x.due < t + 14 * DAY; }).map(function (x) { return String(x.sj || '').replace(/ 생산$/, '') + ' ' + md(x.due); }).slice(0, 4).join(', ') };
    }
    // 제품 이름을 앞에 적으므로 메일 제목 앞의 같은 이름("고객>제품>")은 뗀다
    function cloCut9(s, p) {
        var W = {}; String(p || '').toUpperCase().split(/[^A-Z0-9가-힣]+/).forEach(function (w) { if (w) W[w] = 1; }); if (!p) return s;
        return String(s).replace(/(^|: |\] ?)((?:[^>:\]\n]{1,24}>\s*)+)/, function (z, a, seg) { var L = seg.split('>').slice(0, -1); while (L.length && L[0].toUpperCase().split(/[^A-Z0-9가-힣]+/).filter(Boolean).every(function (w) { return W[w]; })) L.shift(); return a + L.map(function (x) { return x.trim() + '>'; }).join(''); });
    }
    function cloMail(P0, my, boss, now) {
        var pj = function (z) { return z.p ? didPj(z.p) + ': ' : ''; }, n = 0, sec = function (h, L) { return L.length ? '\n\n' + ++n + '. ' + h + '\n' + L.map(function (s) { return '- ' + s; }).join('\n') : ''; };
        return '안녕하십니까 ' + my + ' 입니다.\n' + hon(boss) + ' !\n' + md(now) + ' 업무 보고드립니다.' + sec('한 일', P0.did.map(function (z) { return pj(z) + cloCut9(z.s, z.p); })) + sec('정한 것', P0.dec || []) + sec('이어서 할 일', P0.next.map(function (z) { return pj(z) + cloCut9(z.s, z.p); })) + sec('정해야 할 것', P0.ask) + (P0.make ? '\n\n생산 예정: ' + P0.make : '') + '\n\n수고하십시요.';
    }
    /** 순수 함수 — 한 줄 보고. 넘치면 건수로 줄인다 */
    function eodOne(P0, now) {
        var j = function (A, n) { return A.slice(0, n).join(', ') + (A.length > n ? ' (그 밖에 ' + (A.length - n) + '건)' : ''); }, rk = function (z) { return (/요청$/.test(z.by) ? 0 : 2) + (z.p || !z.by ? 0 : 1); }, dd = P0.did.slice().sort(function (a, b) { return rk(a) - rk(b); }), nx = P0.next.slice().sort(function (a, b) { return /생산 전/.test(b.s) - /생산 전/.test(a.s); }), L = [P0.did.length ? '한 일: ' + j(dd.map(function (z) { return z.by ? z.by + ': ' + cut(z.name, 40) : cut(z.name, 45); }), 2) : '', P0.dec.length ? '정한 것: ' + j(P0.dec, 2) : '', P0.next.length ? '이어서: ' + j(nx.map(function (z) { return cut(z.s, 80); }), 1) : ''].filter(Boolean);
        return L.length ? md(now) + ' ' + L.join(' / ') : md(now) + ' 앱에 적힌 것이 없어 만들지 못했습니다.';
    }
    async function clo(q0, k) {
        push('user', q0); var b = push('ai', k === 'move' ? '🌙 넘길 일을 고르는 중…' : '🌙 오늘 한 일과 이어서 할 일을 모으는 중…', { pending: true }), t = '', d9 = null, now = Date.now(), off = function () { var i = window._ganttQaHistory.indexOf(b); if (i >= 0) window._ganttQaHistory.splice(i, 1); };
        try {
            if (k === 'move') {
                var u = cloDay(q0, now), L = RUN && RUN.how === 'close' ? RUN.L.concat(RUN.rest).filter(function (c) { return c.state !== 'sent' && c.state !== 'skip'; }) : [], T9 = await todo({ max: 80, ms: 60000 }), F = (T9.items || []).filter(function (x) { return /^(sys|turn|due|list|boss)$/.test(x.kind) && dutyDue(x, now) && (dutyDue(x, now) < u || dutyDue(x, now) === u && /사전\s*등록/.test(x.short)); }), late = L.filter(function (c) { var g = c.eco9 || c.soon || 0; return g && wdays(u - DAY, g - DAY) <= 2; });
                if (L.length) await later9(L, q0, u); off();
                say('🌙 ' + (L.length ? '**정리 목록의 ' + L.length + '건을 ' + md(u) + ' 로 넘겼습니다.** 그날 "오늘 할 일 준비해줘" 라고 하시면 다시 나옵니다.' : '넘길 초안이 없습니다.') + (F.length ? '\n\n**넘길 수 없는 것** (' + md(u) + ' 전에 기한이 끝납니다)\n' + F.map(function (x) { return '- ' + String(x.short).replace(/까지\s*\d+일\s*남\S*/, ''); }).join('\n') : '') + (late.length ? '\n\n**' + md(u) + ' 에 물으시면 늦을 수 있는 것**\n' + late.map(function (c) { return '- ' + what(c) + ' (' + when(c) + ')'; }).join('\n') : '') + '\n\n간트의 날짜는 바꾸지 않았습니다.'); cloMark({ I: T9.items }); return true;
            }
            var du = CLO9 && CLO9.du || { a: t00(), z: t00() + DAY, today: true }, at9 = du.today ? now : du.a, G = await gather(function () { }), D = null; try { D = await (G.dl || docList()); } catch (e) { D = null; }
            var M = myNos(G), id = String(G.id || '').toLowerCase().split('@')[0], all = [].concat.apply([], Object.keys(G.T).map(function (x) { return G.T[x]; })), pj = function (x) { return no9(x.sj + ' ' + x.b).map(function (n) { return M[n]; }).filter(Boolean)[0] || (x.ps || [])[0] || TP[key(x.sj)] || projOf(G, x.sj); }, TP = {}, In = function (x) { x = +new Date(x); return x >= du.a && x < du.z; }, NM = {}; Object.keys(G.AD || {}).forEach(function (n) { Object.keys(G.AD[n]).forEach(function (e) { if (!NM[e] || /^[가-힣]{2,4}$/.test(n)) NM[e] = n; }); });
            all.forEach(function (x) { if (x.ps && x.ps[0] && !TP[x.k]) TP[x.k] = x.ps[0]; if (x.mine) x.re = (G.T[x.k] || []).some(function (y) { return !y.mine && y.t < x.t; }); });
            var DD = (D || []).filter(function (d) { return d.drafterName === G.my && In(d.draftedAt) && !/임시|반려|취소|회수/.test(d.status || ''); }), R = didRows(all.filter(function (x) { return x.mine && In(x.t); }), DD, G.my, id, pj, NM).R, I9 = CLO9 && CLO9.I ? { items: CLO9.I } : await todo({ max: 80, ms: 60000 }), B = bossOf(G), P0 = cloPick(R, DD, I9.items || [], { now: t00(), boss: B, pj: pj, said: eodSaid(mem(), du.a, R, du.z) }), foot = '\n\n' + (R.some(function (r) { return r.mix; }) ? MIX9 + ' ' : '') + '한 일은 보내신 메일, 올리신 결재, "했어" 라고 하신 것뿐입니다. 전화나 현장 일은 직접 더해 주세요.' + (P0.adm.length ? ' 행정 일은 뺐습니다: ' + P0.adm.join(', ') + '. 넣으시려면 "행정 일도 넣어줘".' : ' 근태나 비용 같은 행정 일은 뺐습니다.') + (G.box ? '' : '\n⚠️ 편지함을 읽지 못해 빠진 메일이 있을 수 있습니다.') + (D ? '' : '\n⚠️ 결재 문서함을 읽지 못했습니다.'); off();
            if (k === 'boss') {
                if (B.length !== 1) { say('✋ 팀장님을 주소록에서 한 분으로 정하지 못했습니다. 누구께 보낼지 이름으로 말해 주세요.'); cloMark(); return true; }
                if (!P0.did.length && !P0.next.length) { say('오늘 보내신 메일과 올리신 결재를 못 찾아 보고할 글을 만들지 않았습니다.'); cloMark(); return true; }
                var body = cloMail(P0, G.my, B[0].name, at9), sj = '[업무 보고] ' + md(at9) + ' ' + G.my; d9 = window._tgqaRemote || !window._qaMakeWriteDraft ? null : window._qaMakeWriteDraft('gw_mail_send', { to: B[0].email, subject: sj, body: body }, { steps: [{ rows: [{ email: B[0].email }] }], question: '메일 초안' });
                t = '✉️ **' + hon(B[0].name) + '께 보내실 보고 메일** (아직 보내지 않았습니다)\n\n받는 사람: ' + B[0].email + '\n제목: ' + sj + '\n\n' + body + foot;
                if (d9 && d9.ok && window._ganttQaShowConfirmButtons) { window._ganttQaShowConfirmButtons(t + '\n\n아래 [✅ 발송]을 누르셔야 나갑니다. 보내면 되돌릴 수 없습니다.', [{ label: '✅ 발송', value: '발송', style: 'confirm' }, { label: '취소', value: '쓰기취소', style: 'cancel' }]); SAID = window._ganttQaHistory[window._ganttQaHistory.length - 1]; OURS.push(SAID); if (window._renderGanttQaMessages) window._renderGanttQaMessages(); } else say(t); cloMark(); return true;
            }
            if (k === 'one') { say('📨 **팀장님께 보내실 한 줄** (보내지 않았습니다)\n\n' + eodOne(P0, at9) + '\n\n메일로 보내시려면 "팀장님께 보고 메일 써줘" 라고 하세요.'); cloMark({ I: I9.items }); return true; }
            if (k === 'morn') { var w9 = nextWork(t00()); say('🌅 **' + wd9(w9) + ' 아침에 "오늘 뭐부터" 라고 하시면 나옵니다.** 알림이 저절로 뜨지는 않습니다.' + (P0.next.length ? '\n\n**그때 이어서 하실 것**\n' + P0.next.slice(0, 6).map(function (z) { return '- ' + z.s; }).join('\n') : '') + '\n\n할 일은 앱이 그날 다시 모읍니다. 위에서 만든 글은 어디에도 저장하지 않았으니, 남기시려면 "노트에 넣어줘" 라고 하신 뒤 창에서 저장해 주세요.'); cloMark({ I: I9.items }); return true; }
            var li = function (A) { return A.map(function (z) { return '- ' + (z.p ? '[' + didPj(z.p) + '] ' : '') + z.s; }).join('\n'); }, dc9 = P0.dec.length ? '\n\n**정한 것**\n' + P0.dec.map(function (s) { return '- ' + s; }).join('\n') : '';
            var nx8 = k === 'next' || k === 'adm' && CLO9 && CLO9.nx; if (k === 'adm') { P0.did = P0.did.concat(P0.admL); foot = foot.replace(/ 행정 일은 뺐습니다: [\s\S]*?넣어줘"\./, ' 행정 일도 넣었습니다.'); }
            if (k === 'text' || k === 'next' || k === 'adm') { say('📔 **' + (nx8 ? '할 일까지 붙인 글입니다' : '노트에 옮기실 글입니다') + '. 저장하지는 않았습니다.**\n\n**한 일**' + (P0.did.length ? '\n' + li(P0.did) : ' 적힌 것이 없습니다.') + dc9 + (nx8 ? '\n\n**이어서 할 일**' + (P0.next.length ? '\n' + li(P0.next) : ' 찾은 것이 없습니다.') : '') + foot + (k === 'text' ? '\n이어서 "내일 할 일도 붙여줘", 노트 창에 넣으시려면 "노트에 넣어줘".' : '')); cloMark({ I: I9.items, nx: nx8 ? 1 : 0 }); return true; }
            var put = window._tgqaRemote ? -1 : await cloNote(P0, at9);
            if (typeof put === 'string') { say('📔 **노트 창을 열지 않았습니다.** ' + md(+new Date(put + 'T00:00:00')) + ' 노트에 저장하지 않은 글이 있어, 다른 날을 열면 그 글이 지워집니다. 일일 노트에서 그 글을 먼저 저장하신 뒤 다시 "노트에 넣어줘" 라고 하세요.'); cloMark({ I: I9.items }); return true; }
            say('📔 ' + (put > 0 ? '**' + (du.today ? '오늘' : md(at9)) + ' 일일 노트 쓰기 창에 ' + put + '건을 넣었습니다. 아직 저장하지 않았습니다.** 보시고 고친 뒤 창의 [저장]을 눌러 주세요.' : put === 0 ? '**노트에 이미 다 들어 있습니다.**' : '**노트에 옮기실 글입니다. 저장하지는 않았습니다.**') + (P0.did.length ? '\n\n**한 일**\n' + li(P0.did) : '\n\n**한 일** 적힌 것을 못 찾았습니다.') + dc9 + (P0.next.length ? '\n\n**할 일**\n' + li(P0.next) : '') + foot); cloMark(); return true;
        } catch (e) { off(); say('⚠️ 정리하지 못했습니다 — ' + String(e && e.message || e).slice(0, 80)); return true; }
    }
    /** 다른 날 노트에 저장 안 한 글이 있으면 그 날짜 — 초안은 한 벌뿐이라 창을 다른 날로 열면 덮인다 */
    async function draftOther(day) {
        try {
            var d = (JSON.parse(localStorage.getItem((window.DAILY_POLICY || {}).draftKey) || 'null') || {}).doc; if (!d || !d.date || d.date === day) return ''; var T = [].concat.apply([], (d.items || []).map(function (i) { return [i.note, i.next, i.issue]; })).map(function (s) { return String(s || '').trim(); }).filter(Boolean); if (!T.length) return '';
            var N = window._qaDailyMine ? await window._qaDailyMine({ from: d.date, to: d.date }) : null, f = function (s) { return String(s).replace(/\\n/g, '').replace(/\s+/g, ''); }, J = f(JSON.stringify((N || {}).days || [])); return T.every(function (s) { return J.indexOf(f(JSON.stringify(s).slice(1, -1))) >= 0; }) ? '' : d.date;
        } catch (e) { return ''; }
    }
    /** 쓰기 창을 열어 저장하지 않은 채로 넣는다 — 같은 이름은 빈 칸만 채운다. 못 열면 -1 */
    async function cloNote(P0, at9) {
        try {
            if (!window.dailyOpenModal || !window._dailyDebugDoc || !window._dailySetType) return -1; var o9 = await draftOther(ymd9(at9)); if (o9) return o9; await window.dailyOpenModal(ymd9(at9)); var m = document.getElementById('daily-modal'), d = window._dailyDebugDoc(); if (!m || getComputedStyle(m).display === 'none' || !d || d.date !== ymd9(at9)) return -1;
            var n = 0; d.items = d.items || []; [['note', P0.did.concat((P0.dec || []).map(function (s) { return { p: '', name: cut(s, 60), s: (/정함$|기로\s*함$/.test(s) ? '' : '정함: ') + s }; }))], ['next', P0.next]].forEach(function (g) { g[1].reduce(function (A, z) { var o = A.filter(function (y) { return y.name === z.name; })[0]; if (o) o.s += '\n' + z.s; else A.push(Object.assign({}, z)); return A; }, []).forEach(function (z) { var it = d.items.filter(function (y) { return y.name === z.name; })[0]; if (!it) { it = { name: z.name, project: z.p, cat: '', note: '', manual: true, status: '진행' }; d.items.push(it); } if (!String(it[g[0]] || '').trim()) { it[g[0]] = z.s; n++; } }); }); window._dailySetType(d.dayType || 'work'); return n;
        } catch (e) { return -1; }
    }
    // 🌙 퇴근 전 — 오늘 내가 보낸 메일(앱에 들어온 것 + 보낸 편지함)과 올린 결재를 그대로 적고, 이어서 남은 일을 준비한다. 노트·간트는 여기서 다시 세지 않는다
    // 보낸 편지함만 보면 다른 메일 프로그램으로 보낸 것이 통째로 빠진다(실측: 한 달에 10통만 있고 마지막 열하루는 0통, 앱에는 하루 9통) → 앱에 들어온 내 메일을 같이 본다
    function sentList(M, docs, t0, nobox) {
        var U = {}, A = (M || []).filter(function (y) { var k = key(y.sj) + Math.round(y.t / 12e4); return y.mine && y.t >= t0 && !U[k] && (U[k] = 1); }).sort(function (a, b) { return a.t - b.t; }), D = (docs || []).filter(function (d) { return +new Date(d.draftedAt) >= t0; }), hm = function (t) { var d = new Date(t); return ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2); };
        return '🌙 **오늘 처리한 것** — 보낸 메일 ' + (nobox ? (A.length ? A.length + '통까지 확인' : '확인 못 함') : A.length) + ' · 올린 결재 ' + (docs ? D.length : '확인 못 함') + A.slice(0, 15).map(function (y) { return '\n- ' + hm(y.t) + ' → ' + (cut(bookName(emails(y.to)[0]) || nmOf(y.to), 24) || '받는 분 모름') + ' "' + cut(y.sj, 80) + '"'; }).join('') + (A.length > 15 ? '\n- 외 ' + (A.length - 15) + '통' : '') + D.slice(0, 8).map(function (d) { return '\n- 결재 "' + cut(d.title, 80) + '"'; }).join('');
    }
    async function close(q) {
        push('user', q); var b = push('ai', '🌙 오늘 보낸 메일과 올린 결재를 보는 중…', { pending: true }), G = null, r; try { G = await gather(function () { }); r = await (G.dl || docList()); } catch (e) { r = null; } var i = window._ganttQaHistory.indexOf(b); if (i >= 0) window._ganttQaHistory.splice(i, 1);
        say(sentList(G ? [].concat.apply([], Object.keys(G.T).map(function (k) { return G.T[k]; })) : [], r, t00(), !(G && G.box)) + (G && G.box ? '' : '\n\n⚠️ 그룹웨어 편지함을 읽지 못했습니다. 오늘 보내신 메일이 더 있을 수 있습니다.') + '\n\n앱에 들어왔거나 보낸 편지함에 있는 메일만 셉니다. 나를 참조에 넣지 않고 다른 프로그램으로 보낸 메일, 전화·회의로 한 일은 여기에 없습니다. 이어서 남은 일을 준비합니다.'); var was = RUN; await run(q, 'close', G); if (RUN && RUN !== was && RUN.L.length) say(firstOf()); cloMark({ du: null });
    }
    function firstOf() { var c = RUN.L.filter(function (x) { return x.state !== 'skip' && x.state !== 'sent'; })[0]; return !c ? '남은 일이 없습니다.' : '🌅 ' + (off9(t00() + DAY) ? md(nextWork(t00())) + ' 출근하시면' : '내일') + ' 첫 일로는 **' + (RUN.L.indexOf(c) + 1) + '번**을 권합니다 — ' + kindOf(c) + ', ' + what(c) + ' (' + when(c) + ')' + (off9(t00() + DAY) ? '' : '\n간트에 내일 마감으로 적힌 일은 "내일 마감 업무 뭐야" 로 물어보세요.'); }
    // "2번 3번 건너뛰어" · "2, 3번은 건너뛰어줘"
    function manySkip(q) { var m = /^\s*((?:\d\s*번?\s*(?:,|·|과|와|이랑|랑|하고|그리고)?\s*)+)(?:은|는|을|를)?\s*(?:모두|다|전부)?\s*(?:건너|넘어가)/.exec(q); return m ? (m[1].match(/\d/g) || []).map(Number) : []; }
    // "첫 번째 보내기 전에 고쳐줘" → "1번 고쳐줘". 번호 없는 "더 짧게" 는 방금 다룬 건(또는 하나뿐인 건)으로
    // 번호 없이 부르는 말 — "○○ 님 거 보여줘"·"마지막 거"·"아까 그거"·"다 건너뛰어" 를 번호로 바꾼다. 목록에서 하나로 정해질 때만
    function callRef(R, q) {
        var s = String(q || '').trim(); if (!R || !R.L.length || s.length > 60 || /^\d\s*번|^\?/.test(s)) return null;
        var open = R.L.filter(function (c) { return c.state !== 'sent' && c.state !== 'skip'; }), no = function (c) { return R.L.indexOf(c) + 1; }, m;
        if ((m = /^(?:(\d)\s*번\s*(?:만\s*)?(?:하고|빼고|말고)\s*)?(나머지(?:는|도)?\s*(?:다|전부|모두)?|다|전부|모두)\s*(?:다\s*)?(건너\s*뛰|넘어가|되돌)\S*\s*(?:줘|주세요)?\s*[.!]*$/.exec(s))) {
            if (/되돌/.test(m[3])) return { undo: R.L.filter(function (c) { return c.state === 'skip'; }).map(no) };
            return { skip: open.filter(function (c) { return !(/^나머지/.test(m[2]) && c === R.cur); }).map(no) };
        }
        if ((m = /^(?:나머지(?:는|도|건|것)?\s*(?:다|전부|모두)?|남은\s*(?:거|것|건)\S?|다|전부|모두)\s*(?:다\s*)?(내일|나중에?|다음\s*주)(?:에|로)?\s*(?:할게|할께|하자|할래|하지|볼게|보자|미뤄|미루|처리)\S{0,6}\s*[.!]*$/.exec(s))) return { late: /주/.test(m[1]) ? '다음 주' : '내일' };
        m = /^(.{1,24}?)\s*(?:거|것|건|메일|답장|초안|카드)\s*(?:은|는|을|를|도|만)?\s*(?:답장\s*|초안\s*|메일\s*)?(?:좀\s*|다시\s*|먼저\s*)*((?:보여|펼쳐|열어|고쳐|수정|바꿔|건너|넘어가|빼|제외|준비|보내|되돌|취소|넘겨)[^:：]{0,8}(?:[:：][\s\S]+)?|)\s*[.?!]*$/.exec(s) || /^((?:아까|방금|지금)?\s*(?:그|이)\s*거|아까\s*거|방금\s*거|마지막)\s*(?:은|는|을|를|도|만)?\s*(?:좀\s*|다시\s*)*((?:보여|펼쳐|열어|고쳐|수정|바꿔|건너|넘어가|빼|제외|준비|보내|되돌|취소|넘겨)[^:：]{0,8}(?:[:：][\s\S]+)?|)\s*[.?!]*$/.exec(s);
        if (!m) return null; var w = m[1].trim(), v = m[2] || '보여줘', hit;
        if (/^((아까|방금|지금)\s*)?(그|이)$|^(아까|방금)(\s*(그|이))?$|^((아까|방금|지금)\s*)?(그|이)\s*거$|^(아까|방금)\s*거$|^(아까|방금)\s*(본|보던|펼친)$/.test(w)) hit = R.cur ? [R.cur] : open.length === 1 ? open : [];
        else if (/^(맨\s*)?(마지막|끝|아래|밑)(에)?$/.test(w)) hit = [R.L[R.L.length - 1]];
        else if (/^(맨|제일|가장)\s*(위|앞|처음)(에)?$/.test(w)) hit = [R.L[0]];
        else {
            var t = w.replace(/\s*(한테서?|에게서?|께서?)?\s*(온|보낼|보내는|받은|보낸)?\s*$/, '').replace(/\s*(책임매니저|책임|선임|매니저|수석|팀장|과장|부장|차장|대리|이사|대표|프로)?\s*님?\s*(이|가|의)?$/, '').trim(); if (t.length < 2 || /^(다른|새|내|우리|모든|전체|오늘|내일|어제|이번|지난|답할|답|회의|업무|간트|그룹웨어|결재|고객|안\s*읽은|읽은|받은|보낸)/.test(t)) return null;
            var k = t.replace(/\s+/g, '').toLowerCase(), by = function (f) { return R.L.filter(function (c) { return String(f(c) || '').replace(/\s+/g, '').toLowerCase().indexOf(k) >= 0; }); }; hit = by(function (c) { return c.who; }); var who = hit.length > 0; if (!hit.length) hit = by(function (c) { return c.sj; }); if (!hit.length) return null;
        }
        return hit.length === 1 ? { n: no(hit[0]), v: v, who: who } : hit.length ? { many: hit.map(no), who: who } : null;
    }
    /* 번호 없이 하는 말 — 바로 앞이 내 초안일 때만 쓴다. 받지 않으면 다른 길이 새 초안을 만들며 원래 참조를 잃었다(2026-12-30) */
    function bare9(q) {
        q = String(q || '').replace(/^\s*(?:그럼|그러면|음|아|아니|잠깐|거기|그거|이거)[,.]?\s+/, '').trim(); if (!q || q.length > 60 || /[?？]\s*$|#G/.test(q)) return null;
        if (/^(?:이\s*)?(?:초안|메일|글|내용|본문)?(?:을|를|은|는)?\s*(?:(?:좀|더|조금|너무|아주|훨씬)\s*)*(?:짧게|간단히|간단하게|길게|자세히|자세하게|부드럽게|정중하게|정중히|공손하게|친절하게|영어로|영문으로|한국어로|한글로)\s*(?:(?:좀|다시)\s*)?(?:해|써|고쳐|바꿔|번역해|줄여|수정해|작성해)?\s*(?:줘|주세요|줄래|달라)?\s*[.!]*$/.test(q)) return { k: 'fix' };
        if (/참조/.test(q) && /(넣|추가|빼|제외|지워|걸어)\S*\s*(줘|주세요|줄래)?\s*[.!]*$/.test(q) && !/메일\s*(써|작성)/.test(q)) return { k: 'cc', t: q.replace(/[.!]+$/, '') };
        if (/^제목/.test(q) && /(으로|로)\s*(바꿔|고쳐|수정|변경|해)/.test(q)) return { k: 'subj', t: q };
        if (/^(?:메일|초안|발송|보내는\s*거)?\s*(?:은|는|을|를)?\s*(?:취소(?:해|할래|할게|하자)?|보내지\s*마)\s*(?:줘|주세요|요)?\s*[.!]*$/.test(q)) return { k: 'stop' };
        if (/^(?:다시\s*)?(?:원래대로|되돌려|고치기\s*전으로|전\s*글로)\s*(?:해|돌려)?\s*(?:줘|주세요|놔\s*줘)?\s*[.!]*$/.test(q)) return { k: 'was' }; return null;
    }
    function norm9(q) {
        var N = { 첫: 1, 두: 2, 둘: 2, 세: 3, 셋: 3, 네: 4, 넷: 4, 다섯: 5, 여섯: 6, 일곱: 7 };
        q = String(q).replace(/(첫|두|둘|세|셋|네|넷|다섯|여섯|일곱)\s*(?:번째|째)(?:\s*(?:거|것|건|메일)(?=\s|[은는을를만]|$))?/g, function (m, w) { return N[w] + '번'; }); q = q.replace(/^\s*(?:그럼|그러면|이제|자|좋아|네|응|오케이)[,.]?\s+(?=\d\s*번)/, ''); if (/^\s*\d\s*번/.test(q)) q = q.replace(/(?:보내|발송하)기\s*전에\s*/, '').replace(/^(\s*\d\s*번)\s*(?:은|는|을|를|건은|건)?\s*(?:메일\s*)?(?:(?:(?:좀|다시|한\s*번|자세히|자세하게|내용|글)(?:을|를|좀)?\s*)+(?:(?:보여|펼쳐|열어|알려)\S*)?|(?:어떤|무슨)\s*(?:내용|메일|건|일)\S{0,4}|(?:내용이\s*)?뭐(?:야|지|였지|예요))\s*[.!?？]*\s*$/, '$1 보여줘');   // '1번 자세히 보여줘' 를 못 알아들어 '목록을 보여드린 적이 없다' 고 했다(2026-12-28 실측)
        var tn9 = /^\s*(\d)\s*번\s*(?:은|는|을|를)?\s*(?:메일|초안|답장|글)?\s*(?:은|는|을|를)?\s*((?:(?:좀|더|조금|너무|아주|훨씬)\s*)*(?:짧게|간단히|간단하게|길게|자세하게|부드럽게|정중하게|정중히|공손하게|친절하게|영어로|한국어로)[^:：]{0,16})$/.exec(q); if (tn9) return tn9[1] + '번 고쳐줘: ' + tn9[2].trim();
        if (RUN && RUN.how === 'day' && !RUN.L.length && near9(q) && /^\s*(나머지|남은|다|전부|모두)\S*\s.*(내일|나중|다음\s*주)/.test(q) && q.length < 30) return '?번 !미룸 내일';
        if (!P.next.test(q) && near9(q)) { var r9 = callRef(RUN, q); if (r9 && r9.late) return '?번 !미룸 ' + r9.late; if (r9 && r9.n) return r9.n + '번 ' + r9.v; if (r9 && r9.many) return '?번 ?' + r9.many.join('·'); if (r9 && r9.skip) return r9.skip.length ? r9.skip.join('·') + '번 건너뛰어' : q; if (r9 && r9.undo && r9.undo.length) return '?번 !되돌'; }
        var h = window._ganttQaHistory || [], last = h[h.length - 1]; if (!RUN || !last || (last !== SAID && last !== RUN.msg)) return q;
        var b9 = bare9(q); if (b9) { var i = RUN.L.indexOf(RUN.cur); if (i < 0 && RUN.L.length === 1) i = 0; if (i < 0) return b9.k === 'fix' ? '?번 ' + q.trim() : q; return b9.k === 'fix' ? (i + 1) + '번 고쳐줘: ' + q.trim() : b9.k === 'stop' ? (RUN.L[i].state === 'ready' ? (i + 1) + '번 취소' : '?번 !취소') : b9.k === 'was' ? (i + 1) + '번 고치기 전으로' : (i + 1) + '번 ' + b9.t; }
        return q;
    }
    var LIVE9 = false;
    async function handle(q0) {
        var eo0 = eolQ(q0); if (eo0) return await eol(q0, eo0);
        var mm0 = memoQ(q0); if (mm0) { await memo(q0, mm0); return true; } if (keepOn9(q0)) { push('user', q0); say(keepSay9(mem(), Date.now(), NASOK9, keepQ9(q0)).t); return true; } if (/다고\s*(적어|기록|표시|체크)|완료(로|으로)\s/.test(q0)) { var tk9 = tickQ(q0); if (tk9) return await tick(q0, tk9); } if (pawaQ(q0)) return await pawa(q0); if (vouQ(q0)) return await vou(q0); if (vouOn(q0)) return vouGo(q0); var dk0 = decQ(q0); if (dk0) return await dec(q0, dk0); var tk0 = tickQ(q0); if (tk0) return await tick(q0, tk0); var bk0 = brfQ(q0); if (bk0) return await brf(q0, bk0); if (nyQ(q0) || nyOn(q0)) { push('user', q0); var qn = nyQ(q0) ? q0 : /영어|영문/.test(q0) ? '영문 ' + (/짧|간단/.test(NYL9) ? '짧게' : '') : /한국어|한글/.test(q0) ? '한글 ' + (/짧|간단/.test(NYL9) ? '짧게' : '') : NYL9 + ' 짧게'; NYL9 = qn; var b0 = bookOf().filter(function (a) { return a.name !== a.dept && a.name.length > 1 && String(q0).indexOf(a.name) >= 0; })[0]; say(nySay(qn, (window.getActiveUserName && window.getActiveUserName()) || '[이름]', String((window._qaMailId9 && window._qaMailId9(me())) || me()).toLowerCase(), Date.now(), b0 ? hon(b0.name) : '')); return true; }
        var mt0 = mtodoQ(q0, Date.now()); if (mt0) { push('user', q0); var bt = push('ai', '📅 할 일을 모으는 중…', { pending: true }), rt; try { rt = await todo({ max: 80, ms: 60000 }); } catch (e) { rt = { ok: false, why: String(e && e.message || e).slice(0, 80) }; } var it = window._ganttQaHistory.indexOf(bt); if (it >= 0) window._ganttQaHistory.splice(it, 1); say(rt.ok ? mtodoSay(await mtodoFar(rt.items.concat(await missShips()), mt0).catch(function () { return rt.items; }), mt0, Date.now()) + (rt.why ? '\n⚠️ ' + rt.why : '') : '⚠️ 할 일을 모으지 못했습니다 — ' + rt.why); return true; }
        var qk0 = qbrQ(q0); if (qk0) return await qbr(q0, qk0);
        var dk0 = deqQ(q0); if (dk0) return await deq(q0, dk0);
        var nv0 = ndvQ(q0); if (nv0) return await ndv(q0, nv0); var ok0 = sopQ(q0); if (ok0) return await sop(q0, ok0);
        var bk0 = fldQ(q0); if (bk0) return await fld(q0, bk0);
        var jk0 = calQ(q0); if (jk0) return await cal(q0, jk0);
        var vk0 = lvQ(q0); if (vk0) return await lv(q0, vk0);
        var fk0 = fstQ(q0); if (fk0) return await fst(q0, fk0);
        var gk0 = mtgQ(q0); if (gk0) return await mtg(q0, gk0);
        var qk0 = qteQ(q0); if (qk0) return await qte(q0, qk0);
        var lk0 = latQ(q0); if (lk0) return await lat(q0, lk0);
        var hk0 = hndQ(q0); if (hk0) return await hnd(q0, hk0);
        var yk0 = pdyQ(q0); if (yk0) return await pdy(q0, yk0);
        var ek0 = ecfQ(q0); if (ek0) return await ecf(q0, ek0);
        var ck0 = cloQ(q0); if (ck0) return await clo(q0, ck0);
        if (await listQ(q0, q0)) return true; LIVE9 = near9(q0); var q = norm9(q0); if (LIVE9) RUN.at = Date.now(); if (/^\?번 \?/.test(q)) { push('user', q0); say('목록에 ' + q.slice(4) + '번이 해당합니다. 번호로 말해 주세요. 예: "' + q.slice(4).split('·')[0] + '번 보여줘"'); return true; }
        if (LIVE9 && RUN.how === 'day' && !RUN.L.length && (/^\s*(\d|\?)\s*번/.test(q) || P.next.test(q) || /^\s*(나머지|남은|다|전부|모두)\S*\s.*(내일|나중|다음\s*주)/.test(q))) {
            if (P.next.test(q)) { await run(q0, 'mail'); return true; } push('user', q0); var sy9 = (RUN.drop.sys || []).length;
            say(/내일|나중|다음\s*주|미룸/.test(q) ? '미룰 초안은 없습니다. ' + (sy9 ? '시스템에 직접 하실 것 ' + sy9 + '건은 "확인함" 을 누르실 때까지 "오늘 할 일" 에 계속 나옵니다.' : '전에 받아 답하지 않은 메일은 "오늘 할 일" 에 계속 나옵니다.') : '쓴 초안이 없습니다(0통). 전에 받은 메일의 답장은 "답할 메일 처리해줘" 라고 하시면 씁니다.'); return true;
        }
        if (/^\?번 !미룸/.test(q)) {
            push('user', q0); var ex9 = /^\s*나머지/.test(q0) ? RUN.cur : null, op9 = function (c) { return c !== ex9 && c.state !== 'sent' && c.state !== 'skip'; }, in9 = RUN.L.filter(op9), out9 = RUN.rest.filter(op9), sn9 = (RUN.drop.sys || []).length; if (!in9.length && !out9.length) { say('미룰 것이 남아 있지 않습니다.'); return true; }
            RUN.rest = []; var dd9 = await later9(in9.concat(out9), q); say(in9.concat(out9).length + '건을 미뤘습니다' + (in9.length ? ' — ' + in9.map(function (c) { return RUN.L.indexOf(c) + 1; }).join('·') + '번' : '') + (out9.length ? (in9.length ? '과 ' : ' — ') + '목록 밖의 ' + out9.length + '건' : '') + '. ' + dd9 + ' 에 "오늘 할 일 준비해줘" 라고 하시면 다시 나옵니다.' + (ex9 && ex9.state !== 'sent' && ex9.state !== 'skip' ? ' ' + (RUN.L.indexOf(ex9) + 1) + '번은 방금 보시던 것이라 그대로 뒀습니다.' : '') + (sn9 ? ' 시스템에 직접 하실 것 ' + sn9 + '건은 "확인함" 을 누르실 때까지 계속 나옵니다.' : '')); return true;
        }
        if (/^\?번 !취소/.test(q)) { push('user', q0); say('보낼 준비를 해 둔 메일이 없습니다. 위 카드의 초안은 그대로 있고, 나가지 않습니다.\n고치기 전 글로 돌리시려면 "되돌려줘", 목록에서 빼시려면 "' + (Math.max(0, RUN.L.indexOf(RUN.cur)) + 1) + '번 건너뛰어" 라고 하세요.'); return true; }
        if (/^\?번 !되돌/.test(q)) { push('user', q0); var U9 = RUN.L.filter(function (c) { return c.state === 'skip'; }); U9.forEach(undo); say(U9.length + '건을 되돌렸습니다.'); return true; }
        if (/^\?번 /.test(q)) { push('user', q0); say('몇 번을 고칠까요? "2번 고쳐줘: ' + q.slice(3) + '" 처럼 적어 주세요.'); return true; }
        if (PENDSTYLE && /^\s*(이\s*말투\s*배워|배워)\s*$/.test(q)) { var s = PENDSTYLE; PENDSTYLE = null; push('user', q); await edit(function (d) { d.style = d.style.concat([{ t: s, at: Date.now() }]).slice(-P.styleMax); }); say('📘 다음 초안부터 그렇게 쓰겠습니다.'); return true; }
        if (PENDSTYLE && /^\s*말투\s*안\s*배움\s*$/.test(q)) { PENDSTYLE = null; push('user', q); say('이번만 그렇게 두겠습니다.'); return true; }
        if (P.stat.test(q)) {
            push('user', q); await pull(); var d = mem(), K = Object.keys(KIND).filter(function (k) { return d.cnt[k]; });
            say(K.length ? '🧑‍💼 **준비한 초안을 어떻게 쓰셨는지**\n\n' + score(d.cnt) + (d.style.length ? '\n\n**배운 말투**\n' + d.style.map(function (x) { return '- ' + x.t; }).join('\n') : '') : '아직 기록이 없습니다. "오늘 할 일 준비해줘" 로 시작해 주세요.'); return true;
        }
        if (P.done.test(q) && !didQ(q, Date.now())) {
            await pull(); var t9 = doneToday(), ex = /에이전트/.test(q); if (!t9.n && !ex) return false;   // 에이전트로 한 것이 없으면 원래 답(노트·간트)으로
            push('user', q); say(t9.t + '\n\n일일 노트에 적은 일은 "' + (window.getActiveUserName ? window.getActiveUserName() : '내') + ' 오늘 한 일" 로 물어보세요.'); return true;
        }
        if (formNum(q)) return await formOne(q); if (provQ(q)) { await prov(q); return true; } if (dmsQ(q)) { await dms(q); return true; } if (regQ(q)) return await reg(q); if (didNext(q)) { push('user', q); var dl9 = didLeft(DIDP9.du, DIDP9.R, DIDP9.T, DIDP9.D, DIDP9.NM), tm9 = ''; if (DIDP9.du.today) { var b9 = push('ai', '↪️ 다음 근무일에 걸린 일을 보는 중…', { pending: true }); try { var i9 = await todo({ max: 80, ms: 60000 }); tm9 = i9.ok ? didTmr(i9.items || [], Date.now()) : ''; } catch (e) { tm9 = ''; } var j9 = window._ganttQaHistory.indexOf(b9); if (j9 >= 0) window._ganttQaHistory.splice(j9, 1); } say(dl9 + tm9); if (!DIDP9.du.wk) cloMark({ du: DIDP9.du.today ? null : DIDP9.du }); return true; } if (didQ(q, Date.now())) { await did(q); return true; } if (P.ask.test(q)) { await run(q); return true; } if (P.close.test(q)) { await close(q); return true; } if (P.mail.test(q)) { await run(q, 'mail'); return true; } if (P.day.test(q)) { await run(q, 'day'); return true; } if (P.apv.test(q)) { await run(q, 'apv'); return true; } if (P.form.test(q)) { await forms(q); return true; } if (prepQ(q) && await prep(q)) return true; if (P.poke.test(q)) return await poke(q);
        if (restOn(q)) return restOpen(q); if (withName(q)) return await withOne(q); if (covQ(q)) return await cover(q); if (coverOn(q)) return await coverWrite(q);
        if (P.hand.test(q)) { var h0 = RUN; await run(q, 'hand'); if (RUN !== h0 && RUN.how === 'hand') { for (var w9 = Date.now(); RUN.wait > (window._tgqaRemote ? 0 : RUN.wl || 0) && Date.now() - w9 < 6e4;) await new Promise(function (z) { setTimeout(z, 200); }); handOut(RUN); } return true; }
        if (P.handOne.test(q)) { if (!LIVE9 || RUN.how !== 'hand') return false; push('user', q0); var c0 = RUN.L.filter(function (x) { return x.state !== 'skip' && x.state !== 'sent'; })[0]; if (!c0) { say('넘길 일이 남아 있지 않습니다.'); return true; } var k0 = knows(RUN.G, c0), i0 = RUN.L.indexOf(c0) + 1; RUN.cur = c0; say('가장 먼저 넘길 것은 **' + i0 + '번**입니다 — ' + what(c0) + '\n누구에게 맡길까요? "' + i0 + '번 넘겨줘: 이름" 으로 적어 주시면 글을 씁니다.' + (k0.length ? ' 이 일을 아는 분은 ' + k0.join(', ') + ' 님입니다.' : '')); return true; }
        if (P.team.test(q)) { var r0 = RUN; await run(q, 'team'); if (RUN !== r0 && RUN.how === 'team') say(teamText() + '\n\n이어서 "안 낸 사람한테 다시 물어봐줘" · "모인 답 한 장으로 정리해줘" 라고 하시면 됩니다.'); return true; }
        var live = LIVE9;
        if (P.again.test(q) || P.sheet.test(q)) { if (!live || !RUN.L.some(function (c) { return c.deleg; })) return false; push('user', q); if (P.sheet.test(q)) { say('📌 **모인 답** — 온 글의 앞부분을 그대로 옮겼습니다\n' + teamText(1)); return true; } var g9 = RUN.L.filter(function (c) { return c.deleg && c.state !== 'sent' && c.deleg.miss.length; }); if (!g9.length) say('다시 여쭐 분이 없습니다.'); else if (g9.length > 1) say('어느 자료인지 번호로 말해 주세요. 예: "' + (RUN.L.indexOf(g9[0]) + 1) + '번 보내줘"'); else { RUN.cur = g9[0]; go(g9[0]); } return true; }
        var lt9 = manyLater(q); if (live && lt9.length) { push('user', q); var A9 = lt9.map(function (n) { return RUN.L[n - 1]; }).filter(function (x) { return x && x.state !== 'sent' && x.state !== 'skip'; }); if (!A9.length) { say('미룰 것이 없습니다. 번호를 다시 말해 주세요.'); return true; } var d9 = await later9(A9, q); say(A9.map(function (x) { return RUN.L.indexOf(x) + 1; }).join('·') + '번을 미뤘습니다. ' + d9 + ' 에 다시 나옵니다.'); return true; }
        if (P.next.test(q)) { if (!live) return false; push('user', q0); await next(q); return true; }
        if (P.left.test(q)) { if (!live) return false; push('user', q0); var lf9 = RUN.L.filter(function (c) { return c.state !== 'sent' && c.state !== 'skip'; }); say(lf9.length ? '목록에서 ' + lf9.length + '건이 남았습니다.\n' + lf9.map(function (c) { return '- ' + (RUN.L.indexOf(c) + 1) + '번 ' + cut(what(c), 80); }).join('\n') + (RUN.rest.length ? '\n\n목록 밖에 ' + RUN.rest.length + '건이 더 있습니다. "더 보여줘" 라고 하시면 올립니다.' : '') : '위 목록은 모두 처리하셨습니다.' + (RUN.rest.length ? ' 목록 밖에 ' + RUN.rest.length + '건이 더 있습니다. "더 보여줘" 라고 하시면 올립니다.' : '')); return true; }
         if (P.first.test(q)) { if (!live) return false; push('user', q); say(firstOf()); return true; } var mm = manySkip(q);
        if (live && mm.length > 1) { push('user', q); var A = mm.map(function (n) { return RUN.L[n - 1]; }).filter(function (x) { return x && x.state !== 'sent' && x.state !== 'skip'; }); for (var z = 0; z < A.length; z++) await skip(A[z]); say(mm.join('·') + '번 가운데 ' + A.length + '건을 건너뛰었습니다. ' + P.hideDays + '일 동안 다시 내지 않습니다.'); return true; }
        var m = VERB.exec(q), k9 = !m && live ? talk9(q) : null;
        if (k9) { var c9 = RUN.L[k9.n - 1], st9 = c9 && c9.state === 'sent'; if (!c9 || (st9 && !/^(why|raw)$/.test(k9.k))) { push('user', q0); say(c9 ? '이미 보낸 건입니다.' : '위 목록은 ' + RUN.L.length + '번까지입니다. 번호를 다시 말해 주세요.'); return true; }
            if (k9.k === 'fix') m = [q, String(k9.n), '', '고쳐', '', k9.a];
            else if (k9.k === 'to') { var nm9 = k9.a.replace(/\s*(책임매니저|책임|선임|매니저|수석|팀장|과장|부장|차장|대리|이사|소장)?\s*님?$/, '').trim(), ad9 = mailOf(RUN.G, nm9); if (!ad9) { push('user', q0); RUN.cur = c9; say('✋ ' + nm9 + ' 님의 메일 주소를 하나로 정하지 못했습니다. ' + k9.n + '번 카드의 [고치기]에서 주소를 적어 주세요.'); return true; } var an9 = askNote(RUN.G, c9, nm9, ad9); push('user', q0); RUN.cur = c9; keepWas(c9); unready(c9); delete c9.lazy9; Object.assign(c9, an9); paint(); say('✏️ ' + k9.n + '번을 ' + nm9 + ' 님께 여쭙는 글로 바꿨습니다. 원래 메일은 함께 가지 않습니다.' + '\n받는 사람: ' + nm9 + ' (' + ad9 + ')\n제목: ' + c9.subject + '\n\n' + c9.body); return true; }
            else { push('user', q0); RUN.cur = c9; say(await talkDo(c9, k9)); return true; } }
        if (!m || !live) return false;
        push('user', q); var c = RUN.L[+m[1] - 1]; if (!c) { say('위 목록은 ' + RUN.L.length + '번까지입니다. 번호를 다시 말해 주세요.'); return true; } if (c.state === 'sent') { say('이미 보낸 건입니다.'); return true; } RUN.cur = c;
        if (c.lazy9 && !/건너|넘어가|빼|제외|되돌|취소|넘겨|전달/.test(m[3]) && !(await wake9(c))) return true;
        if (/준비|보내|발송/.test(m[3])) go(c); else if (/되돌|취소/.test(m[3])) { if (c.state === 'skip') { undo(c); say((+m[1]) + '번을 되돌렸습니다.'); } else if (c.state === 'ready') { unready(c); c.state = ''; paint(); say((+m[1]) + '번 발송 준비를 거뒀습니다. 보내지 않았습니다.'); } else if (c.was) say(await talkDo(c, { n: +m[1], k: 'was' })); else say((+m[1]) + '번은 되돌릴 것이 없습니다.'); } else if (/보여|펼쳐|열어|답장|회신|초안|문의/.test(m[3]) && !m[5]) openSay(c); else if (/건너|넘어가|빼|제외/.test(m[3])) { await skip(c); say((+m[1]) + '번은 건너뛰었습니다. ' + P.hideDays + '일 동안 다시 내지 않습니다.'); }
        else if (/넘겨|전달/.test(m[3])) {
            if (!m[5]) { say('누구에게 넘길까요? "' + m[1] + '번 넘겨줘: 이름" 으로 적어 주세요.'); return true; }
            var fw = c.kind === 'reply' && RUN.how !== 'hand' ? forward(RUN.G, c, m[5]) : handNote(RUN.G, c, m[5]); if (fw.self) { say('✋ ' + fw.self + ' 님은 이 메일을 보낸 분입니다. 답장으로 두시거나 다른 분을 적어 주세요.'); return true; } if (!fw.to) { say('✋ ' + (fw.no && fw.no.length ? fw.no.join(', ') + ' 님의 메일 주소를 하나로 정하지 못했습니다. 이름을 다시 적거나, 카드의 [고치기]에서 주소를 직접 적어 주세요.' : '이름을 읽지 못했습니다.')); return true; }
            unready(c); delete c.lazy9; Object.assign(c, fw, { fwd: 1, opts: [], state: '', body0: fw.body }); paint(); say('➡️ ' + m[1] + '번을 ' + fw.who + ' 님께 넘기는 글로 바꿨습니다. 위 카드에서 확인해 주세요. 첨부 파일은 함께 가지 않습니다.');
        }
        else if (m[5]) { var b = push('ai', '✏️ ' + m[1] + '번 초안을 고치는 중…', { pending: true }), r; try { r = await draft(RUN.G, c, m[5]); } catch (e) { r = { fail: String(e && e.message || e).slice(0, 80) }; } var i = window._ganttQaHistory.indexOf(b); if (i >= 0) window._ganttQaHistory.splice(i, 1); if (r.body) { var rd8 = c.state === 'ready'; unready(c); keepWas(c); c.body = r.body; c.opts = r.opts; c.state = ''; paint(); say('✏️ ' + m[1] + '번 본문을 고쳤습니다. 받는 사람·참조·제목은 그대로입니다.' + (rd8 ? ' 앞서 한 보낼 준비는 거뒀습니다.' : '') + '\n\n' + c.body); } else say('⚠️ 고치지 못했습니다 — ' + (r.fail || r.no)); }
        else { c.state = 'edit'; paint(); say('위 ' + m[1] + '번 카드에서 바로 고치실 수 있습니다. "' + m[1] + '번 고쳐줘: 더 짧게" 처럼 말로 하셔도 됩니다.'); }
        return true;
    }
    // 📋 다른 답(이번 주 챙길 것·오늘 뭐부터)에 넣을 "지금 내가 할 일" — 초안을 쓰지 않으므로 AI 0회. 못 모으면 빈 글이 아니라 못 모았다고 돌려준다
    var TODO9 = null;
    // 글에서 부탁하는 문장만 — 첫 문장(인사·배경)을 옮기면 무엇을 하라는지 안 보였다
    function askS(b) { return (String(b || '').replace(/\s+/g, ' ').match(/[^.!?]+(?:[.!?](?!\s|$)[^.!?]*)*[.!?]?/g) || []).map(function (s) { return s.trim(); }).filter(function (s) { return /(부탁|요청)\s*(드|합|바)|바랍|바라며|주세요|주시기|주십시|[까요나]\s*\?|please|could you/i.test(s.replace(/안녕하\S*\s*\?/g, '').replace(/please\s+(accept|be advised|note|see|find)/ig, '').replace(/(참고|참조)\s*(부탁\S*|바랍\S*)/g, '')); }); }
    // 상대가 곧 자리를 비우면 떠나기 전에 — 묶음 순서에는 들어 있었는데 줄에는 안 보였다(2026-12-30 실측)
    function todoLine(G, c) { var l = todoLn(G, c), a = c.cover ? '' : awayText(c, G, Date.now()); return l + (a ? ' · ✈️ ' + a : ''); }
    function todoLn(G, c) { if (c.prom) { var fm9 = firmName(G, c); return '- [' + kindOf(c) + '] ' + (fm9 ? fm9 + ' ' : '') + c.who + (/[가-힣]$/.test(c.who) ? ' 님' : '') + ' — "' + cut(c.prom.s, 90) + '" · 받은 날 ' + md(c.t) + ' · ' + when(c); } if (c.apw || c.eco9) return '- [' + kindOf(c) + '] ' + cut(c.why, 80) + ' · 여쭤볼 분' + (c.eco9 ? '(올린 분) ' : ' ') + c.who + ' · ' + when(c);
        var a = c.kind === 'reply' && c.x && window._qaMailAskText ? cut((askS(c.x.b)[0] || String(window._qaMailAskText(c.x.b) || '')).replace(/^\s*이메일\s*서명\s*/, '').replace(/^\s*안녕\S*[^.!]{0,30}[.!]\s*/, ''), 90) : '';
        return '- [' + kindOf(c) + (c.soon ? ' · ' + md(c.soon) + ' 조립·생산 앞둔 제품' : '') + (c.cost ? ' · ' + costSay(c) : '') + '] ' + cut(c.why && c.kind !== 'reply' ? c.why : c.sj, 80) + (a ? ' — "' + a + '"' : '') + ' · ' + ({ reply: '부탁한 분 ', nudge: c.vw9 || c.voc9 ? '여쭤볼 분 ' : '답을 기다리는 분 ', apv: '지금 차례 ' }[c.kind] || '관련된 분 ') + cut(c.who, 40) + ' · ' + (c.kind === 'reply' && c.x && G.id && emails(c.x.to).length && !emails(c.x.to).some(function (e) { return e.split('@')[0] === G.id; }) ? '참조로 받음 · ' : '') + (c.kind === 'reply' ? '받은 날 ' : c.kind === 'nudge' ? (heWrote(c) ? '그분이 메일 쓴 날 ' : '부탁한 날 ') : '') + md(c.t) + ' · ' + when(c);
    }
    // 보고서에 넣는 짧은 줄(60자 안쪽) — 할 일·기한·상대 이름만. AI 가 골라 쓰면 빠졌다 나왔다 해서 코드가 정한다
    function shortOf(k, x) {
        var h = function (w) { w = String(w || '').replace(/^([A-Z][a-z]+),\s([A-Z][a-z]+)$/, '$2 $1').split(/\s*,\s*/).filter(Boolean); return w.length ? w[0] + (/[가-힣]$/.test(w[0]) ? ' 님' : '') + (w.length > 1 ? ' 외 ' + (w.length - 1) + '명' : '') : ''; }, sj = String(x.sj || '').replace(/^\s*((re|fw|fwd|답장|전달|회신)\s*[:：]\s*)+/i, '').replace(/\s+/g, ' ').trim(), fit = function (a, z) { return a + cut(sj, Math.max(12, 58 - a.length - z.length)) + z; };
        if (x.voc9) return fit(h(x.who) + '께 확인: ', ' (문서 정리)'); if (x.vw9) return fit(md(x.vw9) + ' 생산 전 확인: ', ' (' + h(x.who) + '께)'); if (x.eco9) return md(x.eco9) + ' 생산 전 확인: ' + cut(sj, 60) + ' 결재 중' + (x.ecoO ? ' (지금 ' + h(ecoNow(x.ecoO).join(', ')) + ' 차례, 올린 분께 문의)' : x.who ? ' (' + h(x.who) + '께)' : ''); if (x.apw) return fit(md(x.apw) + ' 생산 전 확인: ', x.who ? ' (' + h(x.who) + '께)' : '');
        if (k === 'plan') return (x.say ? cut(x.say, 18) : md(x.due)) + ' 생산 대응: ' + cut((x.no || []).join(', '), 24) + (x.nw ? ' (' + md(x.nw.t) + ' 새 일정 메일 확인)' : ' (예상일)');
        if (k === 'ship') return md(x.due) + ' 출하 약속: ' + cut(x.name, 22) + ' ' + x.n + '대' + (x.plan || x.late ? ' (생산 일정과 안 맞음, 확인)' : '');
        if (k === 'turn') return fit('결재: ', x.w ? ' (' + h(x.w) + ')' : ''); if (k === 'cover') return cut(h(x.w) + ' 부재(' + x.when + ') 중 맡은 일 챙기기', 60);
        if (k === 'mate') return fit(md(x.due) + ' 생산 전 동료 답: ' + h(x.who) + ' ', ''); if (k === 'boss') return fit('팀장님 지시: ', ''); if (k === 'sys') return fit('시스템 입력: ', x.due ? ' (기한 ' + md(x.due) + ')' : '');
        if (k === 'due') return fit(x.deleg ? '팀 자료 취합: ' : '회신: ', x.due ? ' (기한 ' + md(x.due) + ')' : ''); if (k === 'list') return fit('명단 회신: ', x.due ? ' (기한 ' + md(x.due) + ')' : '');
        if (k === 'reply' && /전표\s*처리\s*(를\s*)?(부탁|요청|바랍|해\s*주)/.test(own(x.txt || ''))) return fit('전표 처리: ', ' (' + h(x.who) + ' 요청)');
        if (k === 'apv') return fit(h(x.who) + ' 결재 확인: ', ''); return fit(h(x.who) + (k === 'nudge' ? ' 답 확인: ' : '께 답: '), '');
    }
    // 다음 달 할 일 — { ok, lines: ['…'], items: [{ kind, due, who, text }], why }. 답을 기다리는 것(nudge)은 '막힌 일' 과 겹쳐 빼고, 근태·대여처럼 업무 보고가 아닌 것과 오래된 참조 메일도 뺀다
    async function monthLines(o) {
        o = o || {}; var r = await todo({ max: 30, ms: o.ms || 15000 }); r.items = (r.items || []).filter(function (x) { return x.kind !== 'mate'; }); if (!r.ok) return { ok: false, lines: [], items: [], why: r.why };
        var I = monthPick(r.items, Date.now(), o); return { ok: true, lines: I.map(function (x) { return x.text; }), items: I, why: r.why };
    }
    function monthPick(L, now, o) {
        var A = L.filter(function (x) { if (x.kind === 'nudge' && !o.nudge) return false; if (x.kind === 'sys' && /근무|근태|연차|렌트|대여|자산|반납/.test(x.sj)) return false; if (x.kind === 'reply' && (/참조로 받음/.test(x.line) || now - x.t > 21 * DAY)) return false; return !(x.due && x.due < now - DAY && x.kind !== 'cover'); }), m = o.max || 8, at = function (x) { return x.due || (x.bye ? x.bye.a : 0) || x.at || 0; }, by = function (a, b) { return (at(a) || 9e15) - (at(b) || 9e15); };
        // 날짜 없는 것은 줄 수에 밀려 모두 빠졌다 → 떠나기 전·조립 전처럼 날짜가 정해지는 것은 그 날짜로 세우고, 윗분이 시키신 일은 두 줄까지 자리를 남긴다(2026-12-30 실측)
        var B = A.filter(function (x) { return x.kind === 'boss'; }), D = A.filter(function (x) { return x.kind !== 'boss' && at(x); }).sort(by), R = A.filter(function (x) { return x.kind !== 'boss' && !at(x); }), kb = Math.min(B.length, 2, m); B.sort(function (a, b) { return (b.form ? 1 : 0) - (a.form ? 1 : 0); });
        // 같은 프로젝트에서 이틀 안에 이어지는 생산은 한 줄로, 그래도 넘치면 날짜가 맞는 출하 약속부터 뺀다(어긋난 것은 남긴다)
        D = D.reduce(function (L9, x) { var a = x.kind === 'plan' && !x.say && L9.filter(function (y) { return y.kind === 'plan' && !y.say && String(y.f) === String(x.f) && Math.abs(at(x) - at(y)) <= 2 * DAY; })[0], re = /^(\S+) 생산 대응: ([^(]+?)\s*(\(.*\))?$/, A9 = a && re.exec(a.short), B9 = a && re.exec(x.short); if (!A9 || !B9) return L9.concat([x]); var i = L9.indexOf(a), M9 = L9.slice(); M9[i] = Object.assign({}, a, { short: A9[1].split('~')[0] + (A9[1] === B9[1] ? '' : '~' + B9[1]) + ' 생산 대응: ' + A9[2] + ', ' + B9[2] + (A9[3] ? ' ' + A9[3] : '') }); return M9; }, []);
        for (var over = D.length - (m - kb), i9 = D.length - 1; over > 0 && i9 >= 0; i9--) if (D[i9].kind === 'ship' && !D[i9].warn) { D.splice(i9, 1); over--; }
        D = D.slice(0, m - kb); return D.concat(B, R).slice(0, m).map(function (x) { return { kind: x.kind, due: x.due || 0, who: x.who || '', text: monthText(x) }; });
    }
    function monthText(x) {
        var sj = String(x.sj || '').replace(/^\s*((re|fw|fwd|답장|전달|회신)\s*[:：]\s*)+/i, '').trim(), nm = x.who + (/[가-힣]$/.test(x.who || '') ? ' 님' : '');
        if (x.kind !== 'reply') return x.short;
        return x.bye ? md(x.bye.a) + ' 전에 ' + nm + '(' + md(x.bye.a) + '~' + md(x.bye.b) + ' ' + x.bye.w + ')께 답: ' + cut(sj, 36) : x.at ? md(x.at) + ' 조립 전에 ' + nm + '께 답: ' + cut(sj, 40) : x.short;
    }
    /** 답할 분이 열흘 안에 떠나고, 그 전에 근무일이 있을 때만 { a, b, w } */
    /** 그날 떠나시는 분은 아침에만 앞에 둔다 — 낮이 지나면 이미 가신 것으로 본다 */
    function byeTx9(b) { return !b ? '' : b.now ? ' · **오늘부터 ' + b.w + '**, 떠나시기 전 아침에' : ' · ' + md(b.a) + ' ' + b.w + ' 가시기 전에'; }
    function byeOf(G, c, now) {
        if (!awayText(c, G, now)) return null; var d0 = new Date(now); d0.setHours(0, 0, 0, 0); var L = [].concat.apply([], emails(c.to).map(function (e) { return G.away[e] || []; })); var am = new Date(now).getHours() < 12, td = am && L.filter(function (o) { return o.a === +d0; })[0]; if (td) return L.some(function (o) { return o.a < +d0 && o.b >= +d0 - DAY; }) ? null : Object.assign({ now: 1 }, td); if (L.some(function (o) { return o.a <= +d0 && o.b >= +d0; })) return null;
        return L.filter(function (o) { return o.a > +d0 && o.a <= now + P.awayAhead * DAY; }).sort(function (a, b) { return a.a - b.a; })[0] || null;
    }
    /** 팀장님 지시가 기안을 올리라는 것이고 그 뒤 올린 것이 없으면 무엇의 기안인지 */
    function bossForm(G, x, docs) { var it = prepItem(x.s); if (!it || !docs) return ''; return docs.some(function (d) { return +new Date(d.draftedAt) >= x.t && d.drafterName === G.my && String(d.title).toLowerCase().indexOf(it.toLowerCase()) >= 0; }) ? '' : prepName(x.s); }
    // 한 번 모은 것을 뒤의 물음도 쓰게 담는다 — 초안을 쓰며 카드가 바뀌므로 베껴 둔다
    function todoPack(G, R, docs) { return { G: G, docs: docs, C: R.C.map(function (c) { return Object.assign({}, c); }), young: R.drop.young || [], sys: (R.drop.sys || []).slice(), boss: R.drop.boss || [], cov: R.drop.cov || [], mate: R.drop.mate || [], plan: R.drop.plan || [], ship: R.drop.ship || [], turn: G.turn || { L: [] }, err: [G.srcErr, R.drop.err, R.drop.apv, (G.turn || {}).err ? '내 차례인 결재는 읽지 못함' : ''].filter(Boolean).join(' · ') }; }
    async function todo(o) {
        o = o || {}; var max = o.max || 8, now = Date.now();
        if (!TODO9 || now - TODO9.at > 3 * 6e4) {
            var J = { at: now }; TODO9 = J; J.p = (async function () { await pull(); var no = function () { }, G = await gather(no), R = await candidates(G, no); if (G.srcErr) J.at = 0; var dc9 = null; try { dc9 = await G.dl; } catch (e) { dc9 = null; } return todoPack(G, R, dc9); })(); J.p.catch(function () { if (TODO9 === J) TODO9 = null; });
        }
        var d = await Promise.race([TODO9.p, new Promise(function (z) { setTimeout(z, o.ms || 15000, null); })]); if (!d) return { ok: false, n: 0, items: [], text: '', why: '시간 안에 다 모으지 못했습니다' };
        var M = mem(), K = kept(), L = d.C.filter(function (c) { var k = K[c.key]; if (c.shipc || hid(M.seen[c.key], now) && !(o.later && M.seen[c.key].how === 'later') || (k && k.r && k.r.no)) return false; if (c.kind !== 'reply' || !c.x) return true; return !meetPast(askS(c.x.b), rel(d.G, c.k).filter(function (y) { return y.t <= c.x.t; }).map(function (y) { return y.b; }).join('\n'), now); }).sort(function (a, z) { return z.score - a.score; });   // 오늘 이미 읽고 '답할 것 없음' 으로 본 것은 뺀다
        L = L.filter(function (c, i) { return c.kind !== 'reply' || !L.slice(0, i).some(function (z) { return z.kind === 'reply' && z.who === c.who && Math.abs(z.t - c.t) < 6e5 && key(z.sj) === key(c.sj); }); });   // 앱에 든 것과 편지함의 것은 시각이 1분쯤 달라 같은 메일이 둘로 잡힌다
        if (o.mine) L = L.filter(function (c) { return c.kind !== 'nudge' && c.kind !== 'apv'; });
        var S = d.sys.slice().sort(function (a, z) { return (a.due || 9e15) - (z.due || 9e15); }).filter(function (x) { var s = sysSeen9(M, x); return !(s && now - s.at < P.hideDays * DAY); }).map(function (x) { return { kind: 'sys', short: shortOf('sys', x), sj: x.sj, t: x.t, due: x.due || 0, ren: renewTip(x), line: '- [시스템에 직접] ' + cut(x.sj, 80) + ' · 받은 날 ' + md(x.t) + nthSay(x) + renewTip(x) }; });
        S = decItems().concat(planShip9(d.plan, d.ship).map(function (x) { return shipDone9(x, M, t00()); }).filter(Boolean)).concat(d.turn.L.map(function (x) { return { kind: 'turn', short: shortOf('turn', x), sj: x.sj, who: x.w, t: x.t, line: '- [내 차례 결재] ' + turnSay(x) }; }).slice(0, 5)).concat((d.cov || []).filter(function (x) { return !hid(M.seen['w|' + Math.round(x.t / 6e4)], now); }).map(function (x) { return { kind: 'cover', short: shortOf('cover', x), sj: x.sj, who: x.w, t: x.t, due: x.due || 0, line: '- [자리 비우는 동료가 맡긴 일] ' + covLine(x) }; }), (d.boss || []).filter(function (x) { return !hid(M.seen['m|' + Math.round(x.t / 6e4)], now); }).slice(0, 4).map(function (x) { var fm8 = bossForm(d.G, x, d.docs); return { kind: 'boss', short: fm8 ? fm8 + ' 기안 올리기 (' + md(x.t) + ' 팀장님 지시)' : shortOf('boss', x), form: fm8, sj: x.sj, who: x.w, t: x.t, line: '- [팀장님이 맡기신 일] ' + bossLine(x) }; }), S.slice(0, 5));
        var I = S.concat(L.slice(0, Math.max(1, max - S.length)).map(function (c) { return { kind: c.kind, short: shortOf(c.kind, c), sj: c.sj, who: c.who, t: c.t, due: c.due || 0, f: c.f || '', firm: c.prom ? firmName(d.G, c) : '', at: c.eco9 || c.vw9 || c.apw || (c.kind === 'nudge' && c.plan9 ? c.plan9.due : c.soon) || 0, bye: c.kind === 'reply' ? byeOf(d.G, c, now) : null, line: todoLine(d.G, c), ecos: c.ecoO ? ecoRows(c.ecoO.D) : undefined }; }));
        L.slice(0, Math.max(1, max - S.length)).forEach(function (c, i) { CARD9.set(I[S.length + i], c); });   // 줄 ↔ 카드
        // 내 제품인데 동료가 답할 것 — 내 할 일 수(n)에는 넣지 않고, '내가 할 것' 만 달라고 하면(mine) 뺀다
        if (!o.mine) I = I.concat((d.mate || []).filter(function (x) { return !M.seen[x.id]; }).map(function (x) { return { kind: 'mate', short: shortOf('mate', x), sj: x.sj, who: x.who, t: x.t, due: x.due, no: x.no, line: '- [내 제품인데 동료가 답할 것 — 내 할 일 아님] ' + mateLine(x) }; }));
        return { ok: true, n: S.length + L.length, items: I, text: I.map(function (x) { return x.line; }).join('\n'), why: d.err || '' };
    }
    function mineN(I) { return I.filter(function (x) { return x.kind !== 'mate'; }).length; }
    async function todoText(o) { try { var r = await todo(o); return !r.ok ? '(내 할 일 목록: ' + r.why + ')' : r.text + (r.n > mineN(r.items) ? '\n- 그 밖에 ' + (r.n - mineN(r.items)) + '건' : '') + (r.why ? '\n(' + r.why + ')' : ''); } catch (e) { return '(내 할 일 목록을 모으지 못했습니다: ' + String(e && e.message || e).slice(0, 80) + ')'; } }
    /* 📐 새 프로젝트 틀로 채운 뒤 손대지 않은 단계 날짜인가(2026-12-29) — 이웃 단계 시작 사이의 평일 수를 틀과 맞춘다.
       fit = tol 일 안으로 같은 것 / n = 틀에 있는 이웃 쌍. 완료한 단계가 하나라도 있으면 관리한 일정으로 본다. hasDone=false 면 완료 여부를 몰라 간격만 본 것이다. */
    var TMPL_GAPS = window.PM_TMPL_GAPS = { tol: 3, minN: 10, rate: 0.6, gap: { 'RFQ(KICK OFF)>DESIGN 1ST': 35, 'DESIGN 1ST>PROTO A': 59, 'PROTO A>PROTO DR': 48, 'PROTO DR>IMPROVEMENT 1ST': 5, 'IMPROVEMENT 1ST>DESIGN 2ND': 18, 'DESIGN 2ND>PROTO SPL B': 14, 'PROTO SPL B>RELIABILITY TEST 1ST': 64, 'RELIABILITY TEST 1ST>IMPROVEMENT 2ND': 45, 'IMPROVEMENT 2ND>DESIGN 3RD': 27, 'DESIGN 3RD>TOOLING 1ST': 15, 'TOOLING 1ST>PROTO SPL C(TOOLED)': 52, 'PROTO SPL C(TOOLED)>RELIABILITY': 64, 'RELIABILITY>CERTIFICATION': 0, 'CERTIFICATION>TOOLING 2ND': 49, 'TOOLING 2ND>ES(E3)': 5, 'ES(E3)>DVR(P0)': 60, 'DVR(P0)>PRA(P1)': 5, 'PRA(P1)>MP': 5 } };
    function tmplDates(ms, doneN) {   /* doneN = 완료한 단계 수(목록에 done 이 없을 때) */
        var wd = function (a, b) { var n = 0; for (var t = a; t < b; t += DAY) { var d = new Date(t).getDay(); if (d && d < 6) n++; } return n; };
        var Z = (ms || []).map(function (x) { return { n: String(x.name || '').replace(/\*/g, '').trim().toUpperCase(), t: +new Date(x.at), done: x.done }; }).filter(function (z) { return z.n && z.t; }), fit = 0, n = 0;
        for (var i = 1; i < Z.length; i++) { var g = TMPL_GAPS.gap[Z[i - 1].n + '>' + Z[i].n]; if (g === undefined) continue; n++; if (Z[i].t >= Z[i - 1].t && Math.abs(wd(Z[i - 1].t, Z[i].t) - g) <= TMPL_GAPS.tol) fit++; }
        var dn = Z.filter(function (z) { return z.done === true; }).length || +doneN || 0, rate = n ? fit / n : 0;
        return { tmpl: !dn && n >= TMPL_GAPS.minN && rate >= TMPL_GAPS.rate, rate: Math.round(rate * 100) / 100, fit: fit, n: n, done: dn, hasDone: doneN != null || Z.some(function (z) { return z.done !== undefined; }) };
    }
    window._pmAgent = { pastShips: pastShips, backList: backList, ownDone: ownDone, ecoHas: ecoHas, deadAddrs: deadAddrs, awayFor: awayFor, tmplDates: tmplDates, todo: todo, monthLines: monthLines, todoText: todoText, run: run, owns: owns, mails: mails, ground: ground, unpromise: unpromise, questions: questions, holdQ: holdQ, get: function () { return RUN; }, _in: { eolPoQty: eolPoQty, eolAsk: eolAsk, eolPer: eolPer, eolProc: eolProc, eolTok: eolTok, eolNear: eolNear, eolCust: eolCust, eolSay: eolSay, eolLet: eolLet, ndvTin: ndvTin, ndvAbbr: ndvAbbr, hndEnd: hndEnd, ndvAsk: ndvAsk, ndvPanel: ndvPanel, ndvReq: ndvReq, ndvPick: ndvPick, ndvName: ndvName, ndvPast: ndvPast, ndvMiss: ndvMiss, ndvGap: ndvGap, ndvSim: ndvSim, decFix: decFix, ecfRows: ecfRows, didTmr: didTmr, sopAsk: sopAsk, sopQs: sopQs, sopSay: sopSay, decTell: decTell, deqShort: deqShort, deqApr: deqApr, deqTab: deqTab, deqTabHit: deqTabHit, deqDocHit: deqDocHit, deqDoc: deqDoc, deqAtd: deqAtd, deqSub: deqSub, deqSet: deqSet, deqDraft: deqDraft, deqRep: deqRep, deqFresh: deqFresh, fldQs: fldQs, fldFoot: fldFoot, deqNews: deqNews, deqMail: deqMail, deqMore: deqMore, deqTk: deqTk, fldAsk: fldAsk, fldHeard: fldHeard, fldKind: fldKind, fldPast: fldPast, fldSay: fldSay, kwMore: kwMore, calHear: calHear, calNow: calNow, calHrSay: calHrSay, calAsk: calAsk, calLine: calLine, calSay: calSay, lvAsk: lvAsk, lvSpan: lvSpan, lvPick: lvPick, lvWho: lvWho, lvSay: lvSay, lvAway: lvAway, mtgFill: mtgFill, mtgSpc: mtgSpc, mtgTopic: mtgTopic, mtgNm: mtgNm, fstSay: fstSay, fstAsk: fstAsk, fstDay: fstDay, mtgAsk: mtgAsk, mtgWhen: mtgWhen, mtgCut: mtgCut, mtgTx: mtgTx, mtgSay: mtgSay, qteAsk: qteAsk, qteGot: qteGot, qteMoney: qteMoney, qteTable: qteTable, qteLines: qteLines, qteCmp: qteCmp, qteCode: qteCode, latAsk: latAsk, latPart: latPart, latRows: latRows, latFit: latFit, latSay: latSay, hndAsk: hndAsk, hndTok: hndTok, hndWho: hndWho, hndOrder: hndOrder, hndPick: hndPick, pdyAsk: pdyAsk, pdyPick: pdyPick, pdySay: pdySay, deckLate: deckLate, deqAsk: deqAsk, deqRead: deqRead, deqGap: deqGap, deqPm: deqPm, deqSay: deqSay, qbrAsk: qbrAsk, noteSegs: noteSegs, qbrWhen: qbrWhen, custAsks: custAsks, qbrTopics: qbrTopics, qbrSay: qbrSay, ecfAsk: ecfAsk, ecfSay: ecfSay, ecfCall: ecfCall, ecfMail: ecfMail, eodSaid: eodSaid, eodTxt: eodTxt, eodOne: eodOne, keepQ9: keepQ9, keepSay9: keepSay9, tickNorm9: tickNorm9, decShipQ: decShipQ, decShipPick: decShipPick, salesQ9: salesQ9, tickMark9: tickMark9, sysKey9: sysKey9, sysSeen9: sysSeen9, dutyLink: dutyLink, byeOf: byeOf, missCut: missCut, keepNo9: keepNo9, tickPick: tickPick, decItems: decItems, decPast: decPast, decQ: decQ, decCut: decCut, decSay: decSay, decCust: decCust, decSales: decSales, decHit: decHit, merge: merge, covNow9: covNow9, asmWhen9: asmWhen9, brfQ: brfQ, brfTopics: brfTopics, brfSay: brfSay, cloCut9: cloCut9, costNote9: costNote9, editOut9: editOut9, SENT: SENT, mtodoQ: mtodoQ, mtodoSay: mtodoSay, nyQ: nyQ, nySay: nySay, cloPick: cloPick, cloMail: cloMail, cloDay: cloDay, keepDue: keepDue, enMe: enMe, bare9: bare9, talk9: talk9, breakNote: breakNote, dutyDue: dutyDue, hs9: hs9, byeQ: byeQ, byeSay: byeSay, vouMail: vouMail, vouQ: vouQ, vouList: vouList, vouDoc: vouDoc, vouName: vouName, vouSay: vouSay, covHelp9: covHelp9, prep9: prep9, pastDue9: pastDue9, memoCut: memoCut, memoSeg: memoSeg, pawaQ: pawaQ, pawaDays: pawaDays, pawaCut: pawaCut, pawaSay: pawaSay, memoQ: memoQ, memoDate: memoDate, memoFix: memoFix, memoSay: memoSay, memoGuess: memoGuess, didQ: didQ, didTxt: didTxt, didDay: didDay, didSay: didSay, didWeek: didWeek, didLeft: didLeft, didRows: didRows, regQ: regQ, regTbl: regTbl, regSay: regSay, dmsQ: dmsQ, dmsForm: dmsForm, dmsTie: dmsTie, dmsSay: dmsSay, askBit9: askBit9, renewDraft9: renewDraft9, shipWarn9: shipWarn9, shipQuote9: shipQuote9, shipAskSay9: shipAskSay9, shipAsk9: shipAsk9, befShort: befShort, moreQ9: moreQ9, rowMis: rowMis, docLine9: docLine9, befDate: befDate, misBox: misBox, sendQ: sendQ, misRead: misRead, misWho: misWho, misSay: misSay, tellRead9: tellRead9, tellSay9: tellSay9, prdMade: prdMade, prdOld: prdOld, prdQ: prdQ, prdPast: prdPast, prdSay: prdSay, prdGo: prdGo, resQ: resQ, resRead: resRead, resSay: resSay, resJira: resJira, resAsk: resAsk, asmQ: asmQ, asmNext: asmNext, asmSay: asmSay, asmTrb: asmTrb, tblQ: tblQ, tblWords: tblWords, tblPick: tblPick, tblRead: tblRead, tblSay: tblSay, helpShort: helpShort, frontOf: frontOf, ecoRows: ecoRows, dutyTm: dutyTm, provQ: provQ, tblMine: tblMine, provTie: provTie, provSay: provSay, apvOpen: apvOpen, signDates: signDates, formRen: formRen, formRows: formRows, kindSay: kindSay, helpTie: helpTie, helpList: helpList, befRdy: befRdy, befMore: befMore, befNum: befNum, befCard: befCard, setL9: function (o) { LIST9 = o; }, helpItems: helpItems, helpQ: helpQ, helpSay: helpSay, planTable: planTable, makeBy: makeBy, makeLine: makeLine, putLine: putLine, schedRows: schedRows, schedNew: schedNew, befQ: befQ, befAny: befAny, befNext: befNext, befFiles: befFiles, befKeys: befKeys, befWord: befWord, befRel: befRel, befSay: befSay, befAns: befAns, befMates: befMates, befFit: befFit, appliedIn: appliedIn, assetNo: assetNo, renewTip: renewTip, renewSay: renewSay, renewQ: renewQ, renew: renew, deckMailQ: deckMailQ, deckWho: deckWho, deckCut: deckCut, deckNarrow: deckNarrow, deckTip: deckTip, deckWrite: deckWrite, offBy: offBy, restQ: restQ, restSay: restSay, prepName: prepName, toldQ: toldQ, toldPick: toldPick, toldWrite: toldWrite, withName: withName, withSay: withSay, withCards: withCards, forOne: forOne, monthText: monthText, byeOf: byeOf, bossForm: bossForm, regOf: regOf, prep: prep, prepItem: prepItem, prepQ: prepQ, formCells: formCells, prepSay: prepSay, prepOwn: prepOwn, formSay: formSay, formDue: formDue, shipAsk: shipAsk, shipPick: shipPick, chgRows: chgRows, chgSay: chgSay, vowOf: vowOf, planTell: planTell, partMap: partMap, partKnow: partKnow, usedIn: usedIn, matFor: matFor, arrDays: arrDays, arrCards: arrCards, srcBad: srcBad, srcAll: srcAll, warmBox: warmBox, TMPL_GAPS: TMPL_GAPS, whatOf: what, bucket: bucket, quoteOf: quote, techDiff: techDiff, costUp: costUp, costClose: costClose, apvWait: apvWait, callsOther: callsOther, techReply: techReply, whenOf: when, kindOf: kindOf, ecoCards: ecoCards, ecoVow: ecoVow, vowEco: vowEco, mateOf: mateOf, mateAsks: mateAsks, mateLine: mateLine, costOld: costOld, costMan: costMan, costCo: costCo, nthSay: nthSay, soonHead: soonHead, planSoon: planSoon, addrs: addrs, firmName: firmName, shipCards: shipCards, askWide: askWide, soonUp: soonUp, planTable: planTable, shipsIn: shipsIn, shipWords: shipWords, shipJobs: shipJobs, shipLine: shipLine, covQ: covQ, covLeft: covLeft, cameOf: cameOf, cameLine: cameLine, ansSay: ansSay, VERB: VERB, talk9: talk9, askNote: askNote, backTo: backTo, monthQ: monthQ, dutyQ: dutyQ, dutyAt: dutyAt, dutySay: dutySay, dlDue: dlDue, baseOf: baseOf, heWrote: heWrote, offNext: offNext, lineStop: lineStop, woke9: woke9, backSay: backSay, absMailQ: absMailQ, absWhen: absWhen, absMail: absMail, bidSay9: bidSay9, dlOf: dlOf, dlSay: dlSay, boxAll: boxAll, dutyAns: dutyAns, oweQ: oweQ, oweSay: oweSay, meetQ: meetQ, meetSay: meetSay, tripOf: tripOf, waitQ: waitQ, listPick: listPick, mateCard: mateCard, planAsk: planAsk, planCard: planCard, awayCards: awayCards, deadKeep: deadKeep, ecoOnly: ecoOnly, ecoNos: ecoNos, ecoIn: ecoIn, ecoOf: ecoOf, upAsk: upAsk, upCards: upCards, waitCut: waitCut, deadAddr: deadAddr, monthSay: monthSay, nwOnce: nwOnce, waitSay: waitSay, awayName: awayName, honBy: honBy, reSubj: reSubj, awaySay: awaySay, talkDo: talkDo, whyOf: whyOf, askedMe: askedMe, dayWhy: dayWhy, sysSoon: sysSoon, noticeDue: noticeDue, notices: notices, bossSay: bossSay, relayed: relayed, dayRange: dayRange, dayList: dayList, turnSay: turnSay, leftOf: leftOf, closedBy: closedBy, nth: nth, todoLine: todoLine, askS: askS, handNote: handNote, handSay: handSay, filed: filed, sysNote: sysNote, bounces: bounces, theirs: theirs, askAgain: askAgain, meetPast: meetPast, callRef: callRef, nextPlan: nextPlan, privSe: privSe, pokeSeg: pokeSeg, segFor: segFor, nudgeTo: nudgeTo, pokeOf: pokeOf, mailsIn: mailsIn, awayOf: awayOf, coverRange: coverRange, coverOf: coverOf, coverSay: coverSay, coverCards: coverCards, covJobs: covJobs, plansIn: plansIn, planJobs: planJobs, newPlan: newPlan, boxAsk: boxAsk, hideCard: hideCard, keepAll: keepAll, shortOf: shortOf, monthPick: monthPick, planLine: planLine, covLine: covLine, newSubj: newSubj, bossTie: bossTie, bossLine: bossLine, awayText: awayText, formAsks: formAsks, hid: hid, manyLater: manyLater, sentList: sentList, attSay: attSay, attFiles: attFiles, vowed: vowed, gather: gather, candidates: candidates, projOf: projOf, listCands: listCands, cool: cool, urge: urge, stale: stale, count: count, fact: fact, askedOf: askedOf, nextWho: nextWho, pass: pass, calledMe: calledMe, sysAsk: sysAsk, norm9: norm9, howSent: howSent, score: score, leak: leak, enNo: enNo, manySkip: manySkip, greet: greet, gotIt: gotIt, dueCols: dueCols, known: known, dueAsk: dueAsk, dueItems: dueItems, dues: dues, ccOf: ccOf, fitCc: fitCc, quote: quote, wdays: wdays, usual: usual, sameForm: sameForm, merge: merge, sameMail: sameMail, holdAck: holdAck, prodOf: prodOf, myAsk: myAsk, sigTitle: sigTitle, options: options, fillBlank: fillBlank, forward: forward, pastDoc: pastDoc, colMap: colMap, headFor: headFor, fillPast: fillPast, openApv: openApv } };

    // 발송을 기다리는 메일을 고치는 말(js/149 가 표시를 켠다)은 그 메일이 업무 카드에서 나왔을 때만 여기서 받는다
    function editOut9(now) { var a = window._qaMailEdit9, p = window._qaPendingWrite; return !!(a && now - a < 3000 && !(p && SENT[p.nonce])); }
    var WEX9 = 0, IN9 = '';
    (function install() {
        // [2026-12-29 실측] 앱을 켤 때 다른 파일이 늦게 붙으면 앞 파일의 표시(_deepQ)가 지워져 영영 못 붙었다 → 9초만 기다리고 붙고, 떨어지면 다시 붙는다
        var f = window.sendGanttQaMessage; if (++INST < 60) setTimeout(install, INST < 12 ? 1500 : 5000);
        if (typeof f !== 'function' || !window._ganttQaShowConfirmButtons || (!f._deepQ && INST < 7)) return; if (f._pmAgent) return; if (!WEX9) { WEX9 = 1; wrapExec(); }
        var w = async function () {
            var inp = document.getElementById('gantt-qa-input'), q = inp ? inp.value.trim() : ''; if (!q || window._ganttQaSending || IN9 === q || !on() || editOut9(Date.now())) return f.apply(this, arguments);
            var hit = !!eolQ(q) || !!memoQ(q) || pawaQ(q) || vouQ(q) || vouOn(q) || !!cloQ(q) || keepOn9(q) || !!ecfQ(q) || !!qbrQ(q) || !!deqQ(q) || !!pdyQ(q) || !!hndQ(q) || !!latQ(q) || !!qteQ(q) || !!mtgQ(q) || !!fstQ(q) || !!lvQ(q) || !!calQ(q) || !!fldQ(q) || !!sopQ(q) || !!ndvQ(q) || !!decQ(q) || !!tickQ(q) || !!brfQ(q) || nyQ(q) || nyOn(q) || !!mtodoQ(q, Date.now()) || meetQ(q) || absMailQ(q) || oweQ(q) || !!dutyQ(q, Date.now()) || !!monthQ(q, Date.now()) || !!waitQ(q) || !!recentQ(q) || listAct(q).length > 0 || !!upAsk(q) || !!planAsk(q) || shipAsk(q) || prepQ(q) || !!withName(q) || !!toldQ(q) || !!deckMailQ(q) || !!formNum(q) || dmsQ(q) || regQ(q) || !!didQ(q, Date.now()) || didNext(q) || provQ(q) || !!befNum(q) || !!befQ(q) || !!helpQ(q) || restOn(q) || P.ask.test(q) || P.stat.test(q) || P.done.test(q) || P.close.test(q) || P.mail.test(q) || P.day.test(q) || P.first.test(q) || P.apv.test(q) || P.form.test(q) || P.team.test(q) || P.poke.test(q) || covQ(q) || coverOn(q) || P.hand.test(q) || (RUN && RUN.how === 'hand' && P.handOne.test(q)) || P.again.test(q) || P.sheet.test(q) || (RUN && (P.next.test(q) || P.left.test(q))) || (RUN && manyLater(norm9(q)).length) || (RUN && manySkip(norm9(q)).length > 0) || (PENDSTYLE && /말투|배워/.test(q)) || (RUN && /^\s*(\d|\?)\s*번/.test(norm9(q))); if (!hit) return f.apply(this, arguments);
            inp.value = ''; window._ganttQaSending = true; var ok = false; try { ok = await handle(q); } finally { window._ganttQaSending = false; } if (ok) { if (LIVE9 && RUN) RUN.last = (window._ganttQaHistory || []).slice(-1)[0]; return; } inp.value = q; IN9 = q; try { return await f.apply(this, arguments); } finally { IN9 = ''; }   // 두 겹으로 붙었을 때 같은 말을 두 번 보지 않는다
        };
        Object.keys(f).forEach(function (k) { w[k] = f[k]; }); w._pmAgent = 1; window.sendGanttQaMessage = w;
    })();
})();
