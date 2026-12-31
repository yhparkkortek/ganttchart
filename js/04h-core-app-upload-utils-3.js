// [분리됨] 원본: js/04-core-app.js 의 7095~8433행 (리팩터링: 파일당 토큰 절약 · 협업용 분리)
// 섹션: 파일 업로드 및 유틸리티 로직 3/5
    window._aiSetAlarmFromRef = function(rowIndex, ev) {
        if (ev) ev.stopPropagation();
        const _en = window._currentLang === 'en';
        const row = globalData && globalData[rowIndex];
        if (!row || row._level === undefined) {
            if (window.showToast) window.showToast(_en
                ? '⚠️ Could not find task #' + rowIndex + ', so the alarm was not changed.'
                : '⚠️ #' + rowIndex + ' 업무를 찾지 못해 알람을 변경하지 못했습니다.', 'warning');
            return;
        }
        const label = (row._level === 0 ? row._origDev : row._level === 1 ? row._origT1
            : row._level === 2 ? row._origT2 : row._level === 3 ? row._origT3 : row._origT4) || (_en ? '(Untitled)' : '(제목없음)');
        // 💡 ev를 그대로 넘기면 wrToggleAlarm의 Ctrl/Shift 다중선택 분기를 탈 수 있는데, 이 모달엔 그런
        //    다중선택 개념이 없으므로 null을 넘겨 항상 "이 한 업무만" 토글되게 한다.
        window.wrToggleAlarm(rowIndex, null);
        if (window.showToast) {
            window.showToast(row._알림
                ? (_en ? '✅ Alarm set for "' + label + '".' : '✅ "' + label + '" 업무에 알람을 설정했습니다.')
                : (_en ? '📌 Alarm cleared for "' + label + '".' : '📌 "' + label + '" 업무의 알람을 해제했습니다.'), 'success');
        }
    };

    // 💡 [2026-08-28 신규] "원문 메일도 봐달라"는 질문에 AI가 답을 못 하던 문제 수정 — 업무 목록엔
    //    [원문有] 표시만 있고 실제 메일 본문(row._mailRaw)은 안 넣어주고 있었다. AI가 [[ACTION:VIEW_MAIL:
    //    번호]] 태그로 "이 업무 원문을 보여달라"고 요청하면, 그 행의 _mailRaw(제목/발신/날짜/본문)를 찾아
    //    후속 프롬프트에 끼워 넣어 다시 답하게 한다(sendGanttQaMessage 참고). rowIndex가 없거나 그 업무에
    //    원문이 없으면 null 반환.
    window._aiAssistGetMailRaw = function(rowIndex) {
        const row = globalData && globalData[rowIndex];
        if (!row || !row._mailRaw) return null;
        const label = (row._level === 0 ? row._origDev : row._level === 1 ? row._origT1
            : row._level === 2 ? row._origT2 : row._level === 3 ? row._origT3 : row._origT4) || '(제목없음)';
        const mr = row._mailRaw;
        // 💡 업무 상세내용/답변(getAiContentMaxLen, 기본 500자)보다 원문 메일은 훨씬 길 수 있어(협의
        // 내용·수치가 본문 뒷부분에 있는 경우가 흔함) 별도로 더 넉넉한 하한(2000자)을 보장한다.
        const maxLen = Math.max(window.getAiContentMaxLen ? window.getAiContentMaxLen() : 500, 2000);
        const body = (mr.body2000 || '').toString().trim().slice(0, maxLen);
        return `#${rowIndex} "${label}"의 원본 메일\n제목: ${mr.subject || '-'}\n발신: ${mr.sender || '-'}\n날짜: ${mr.date || '-'}\n본문:\n${body || '(본문 없음)'}`;
    };

    // ── 💡 [2026-09-01 신규] "🌐 다른 프로젝트 조회" — 위 프롬프트의 [[ACTION:LOAD_PROJECT:번호]]
    //    규칙 참고. VIEW_MAIL과 동일한 2단계 조회 패턴: AI가 번호로 요청 → 여기서 그 프로젝트의
    //    Drive 파일을 직접 읽어(현재 열려있는 프로젝트의 globalData/tabData는 절대 건드리지 않음 —
    //    화면엔 아무 변화 없이 순수 조회만) 가벼운 텍스트 컨텍스트로 만들어 후속 프롬프트에 끼워 넣는다.
    window._aiFetchOtherProjectContext = async function(no) {
        const entry = window._aiOtherProjectRefMap && window._aiOtherProjectRefMap[no];
        if (!entry || !entry.drive_file_id) return null;
        try {
            const tokenObj = (typeof gapi !== 'undefined' && gapi.client) ? gapi.client.getToken() : null;
            const token = (tokenObj ? tokenObj.access_token : null) || window.googleAccessToken;
            if (!token) return null;
            const res = await fetch(`https://www.googleapis.com/drive/v3/files/${entry.drive_file_id}?alt=media&supportsAllDrives=true`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            const pd = await res.json();
            // 💡 [2026-09-01 버그 수정] "다른 프로젝트 얘기하다가 그 프로젝트 사람에게 메일 보내달라"고
            //    하면 발송은 "성공"이라고 뜨는데 실제로는 안 오는 문제 — 원인은 _aiResolveNameToEmail이
            //    항상 "지금 화면에 열려있는(현재) 프로젝트"의 주소록/담당자만 보고 이메일을 찾았기
            //    때문(다른 프로젝트 데이터는 AI에게 보여줄 요약 텍스트로만 쓰이고, 실제 이메일 조회에는
            //    전혀 연결돼 있지 않았음 — 그래서 이름이 우연히 현재 프로젝트에도 있으면 엉뚱한/오래된
            //    이메일로 "성공적으로" 보내지고, 없으면 조용히 실패했었다). 조회한 원본 데이터(pd)를
            //    캐시해두고, 아래 _aiResolveNameToEmail이 여기도 함께 뒤지도록 확장한다.
            window._aiOtherProjectDataCache = window._aiOtherProjectDataCache || {};
            window._aiOtherProjectDataCache[no] = pd;
            return await window._buildOtherProjectQaContext(pd, entry);
        } catch (e) { console.warn('다른 프로젝트(#P' + no + ') 조회 실패:', e.message); return null; }
    };

    // ── 💡 [2026-09-07 신규] "AI 문답에서 프로젝트를 직접 골라서 물어보기" ──────────────────────────
    //    위 _aiFetchOtherProjectContext(AI가 스스로 [[ACTION:LOAD_PROJECT:번호]]로 요청하는 자동 경로)와
    //    달리, 사람이 채팅창 상단 드롭다운으로 미리 프로젝트를 지정해두면 AI의 번호 매칭 판단을 거치지
    //    않고 그 프로젝트 데이터를 곧바로 첫 프롬프트에 실어 보낸다 — 왕복이 1번으로 줄어(자동경로는
    //    "번호만 응답" 1번 + "실제 답변" 1번, 총 2번 AI 호출) 지연시간·실패 지점이 절반이 된다.
    //    같은 프로젝트를 다시 물으면 이번 대화 세션 안에서는(_aiOtherProjectDataCache 재사용) 다시
    //    Drive에서 읽지 않는다 — 자동 경로(_aiFetchOtherProjectContext)는 매번 새로 읽으므로 여기서만
    //    캐시를 추가로 검사한다(둘 다 같은 캐시 객체를 쓰지만 키가 문자열 drive_file_id라 서로 충돌하지 않음).
    window._aiFetchManualTargetContext = async function(entry) {
        if (!entry || !entry.drive_file_id) return null;
        window._aiOtherProjectDataCache = window._aiOtherProjectDataCache || {};
        const cached = window._aiOtherProjectDataCache[entry.drive_file_id];
        if (cached) return await window._buildOtherProjectQaContext(cached, entry);
        try {
            const tokenObj = (typeof gapi !== 'undefined' && gapi.client) ? gapi.client.getToken() : null;
            const token = (tokenObj ? tokenObj.access_token : null) || window.googleAccessToken;
            if (!token) return null;
            const res = await fetch(`https://www.googleapis.com/drive/v3/files/${entry.drive_file_id}?alt=media&supportsAllDrives=true`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            const pd = await res.json();
            window._aiOtherProjectDataCache[entry.drive_file_id] = pd;
            return await window._buildOtherProjectQaContext(pd, entry);
        } catch (e) { console.warn('[AI 문답] 선택한 프로젝트(' + (entry.file_name || entry.label || '') + ') 조회 실패:', e.message); return null; }
    };

    // ── 💡 [2026-09-14 신규] "AI 문답에서 SAP 언급 시 자동으로 현재 SAP 화면 조회" ──────────────────
    //    로컬 백엔드(kortek_backend.py, 127.0.0.1:5000)의 /sap-fetch가 실제 SAP GUI Scripting을
    //    수행한다 — 이 함수는 그 결과를 가져와 문자열로 반환할 뿐, 브라우저에서 SAP에 직접 접속하지
    //    않는다(브라우저 JS는 애초에 Windows COM에 접근할 수 없음). 비밀번호를 전혀 주고받지 않는다:
    //    사용자가 평소처럼 SAP GUI에 로그인해서 원하는 화면을 열어둔 상태에서만 동작한다.
    //    실패해도(백엔드 꺼짐/SAP GUI 안 열림 등) null을 반환해 AI 문답 자체는 계속 진행되고,
    //    프롬프트의 "🏭 SAP 조회 규칙"이 그 경우 AI가 "가져오지 못했다"고 솔직히 답하게 지시한다.
    // 💡 [2026-09-15 신규, 같은 날 복수 자재 지원 + 사용처(역전개) 지원 추가] question 인자를
    //    받아 "BOM"과 자재번호(5~8자리 숫자)가 같이 언급되면 그냥 "지금 SAP GUI 화면"을 읽는
    //    대신 그 자재의 BOM 화면(ZPP038)으로 직접 찾아가서 읽어온다(sap_bridge_32.py의
    //    _navigate_to_bom_screen — 실사용 SAP GUI "기록 및 재생" 매크로로 확보한 정확한
    //    컨트롤) — 사람이 미리 그 화면을 열어둘 필요가 없어진다(MM03 문서 열기의 자재번호
    //    직접조회와 같은 설계). 자재번호가 2개 이상 언급되면("SAP에서 502572,502573,502574
    //    BOM 보여줘") 전부 모아서 같이 보내 ZPP038의 "복수 선택" 팝업으로 한 번에 조회한다
    //    ("BOM 복수 열람.vbs" 매크로로 확보). "역전개"/"사용처"가 언급되면(정방향 BOM 전개의
    //    반대 — 이 자재가 "어디에 쓰이는지" 조회) CS15("단일레벨 사용처리스트")로 이동한다
    //    ("BOM 역전개(사용처리스트).vbs" 매크로로 확보 — 단, 이 매크로엔 자재번호 입력 단계가
    //    안 보여서 필드 ID는 추측이다, `_navigate_to_where_used_screen`의 주석 참고). 두
    //    트리거가 동시에 매치되면 "역전개/사용처"를 우선한다(더 구체적인 요청으로 간주).
    //    아무 키워드도 없거나 자재번호를 못 찾으면 기존처럼 "지금 화면"을 그대로 읽는다
    //    (하위호환 — question을 안 넘기고 호출해도 동일).
    // 💡 [2026-09-15 버그수정] "104446 사용처 조회해줘"처럼 "SAP"란 단어 없이 사용처/역전개/BOM +
    //    자재번호만 말하면, 아래 메인 AI 호출 경로(`sendGanttQaMessage`)의 게이트가
    //    `/sap/i.test(question)`만 보고 있어서 이 함수(`_aiFetchSapContext`) 자체가 아예 호출되지
    //    않았다 — 그 결과 안의 사용처/BOM 감지 로직까지 도달을 못 해, AI가 SAP를 전혀 조회하지
    //    않고 간트 데이터에서만 자재번호를 찾다가 "데이터에서 확인되지 않습니다"라고 답하는 실사용
    //    버그가 있었다(위 "💬 AI 문답" 절의 "당연히 될 줄 알았는데 안 된다" 패턴과 동일 — 사용자는
    //    "SAP"를 붙일 필요가 있는 줄 몰랐음). 이 함수 내부(바로 아래)의 사용처/BOM 감지 조건과
    //    동일한 조건을 게이트에도 적용해, "SAP"를 굳이 말하지 않아도 인식되게 한다.
    // 🔁 [2026-12-07 실측] "502382 어디에 쓰이는지 알려줘" — 카탈로그(js/32 whereused.kw)엔 '어디에 쓰' 가 있는데
    //    이 파일 네 곳이 /(역전개|사용처)/ 를 박아 두어 사용처 조회가 안 돌고 자재 정보로 답했다. 판정은 여기 한 곳.
    window._qaIsWhereUsed = function(q) {
        if (!q) return false;
        if (/(역전개|사용처)/.test(q)) return true;
        return !!(window._sapCapKwHit && window._sapCapKwHit(q, 'whereused'));
    };
    window._questionMentionsSapIntent = function(question) {
        if (!question) return false;
        if (/sap/i.test(question)) return true;
        if (window._qaIsWhereUsed(question) && /\b\d{5,8}\b/.test(question)) return true;
        if (/bom/i.test(question) && /\b\d{5,8}\b/.test(question)) return true;
        return false;
    };

    // 📐 [2026-09-15 신규] "BOM 조회 전에 옵션(Explosion type/Show price/Location Information)을
    //    먼저 물어보고, 복수(ZPP038)/단일(ZPP033) 트랜잭션도 워딩으로 판정해달라"는 사용자 요청 —
    //    실제 ZPP038 초기화면 캡처(빨간 박스로 두 섹션을 표시)를 보여주며 요청함. 사용처(역전개)의
    //    "다중/일괄/복수" 워딩 라우팅(wantsBatchWhereUsed)과 같은 패턴을 재사용하되, BOM은 "애매하면
    //    조회 전에 한번 물어봐줘"까지 요구돼서(사용처는 절대 안 물어봄) 여러 턴에 걸친 draft
    //    상태머신(_ganttQaApprovalDraft/_ganttQaSapDocClarify와 동일한 설계)이 하나 더 필요하다.
    //    아래 sendGanttQaMessage의 BOM draft 블록이 이 값들을 채운 뒤, 정확히 그 자재 조합에 대해
    //    딱 한 번만 소비되는 "예약된 옵션"(_ganttQaBomResolvedOptions)을 여기 남겨두면, 이 함수의
    //    bomMatch 분기가 그 값을 읽어 /sap-bom에 실어 보내고 즉시 비운다(1회성 — 재사용 금지, 다음
    //    BOM 질문은 다시 옵션을 물어봐야 하므로).
    window._ganttQaBomDraft = null; // {materials, originalQuestion, useSingleTcode, explosion, showPrice, showLocation, stage:'tcode'|'options'}
    window._ganttQaBomResolvedOptions = null; // {materialsKey, useSingleTcode, explosion, showPrice, showLocation} — 1회성

    window._ganttQaExtractBomTrigger = function(question) {
        if (!question) return null;
        if (window._qaIsWhereUsed(question)) return null; // 사용처 조회가 더 구체적인 요청이면 그쪽에 양보(기존 bomMatch와 동일 우선순위)
        if (!/bom/i.test(question)) return null;
        const nums = question.match(/\b\d{5,8}\b/g) || [];
        if (!nums.length) return null;
        return { materials: nums };
    };

    // "단일 레벨, 가격 표시, 위치 정보 안 함"류 자유 답변을 느슨하게 파싱 — 언급 안 된 항목은
    // undefined로 남겨 "아직 모름"과 "아니오"를 구분한다(호출부가 필요에 따라 기본값을 채움).
    window._ganttQaParseBomOptionReply = function(text) {
        const out = {};
        if (!text) return out;
        if (/(다중|multi)/i.test(text)) out.explosion = 'multi';
        else if (/(단일|single)/i.test(text)) out.explosion = 'single';
        const priceSeg = (text.match(/가격[^,，\n]*/) || text.match(/price[^,，\n]*/i) || [])[0];
        if (priceSeg) out.showPrice = !/(x|아니오|제외|안\s*함|no\b|미표시|없음)/i.test(priceSeg);
        const locSeg = (text.match(/(로케이션|위치|location)[^,，\n]*/i) || [])[0];
        if (locSeg) out.showLocation = !/(x|아니오|제외|안\s*함|no\b|미표시|없음)/i.test(locSeg);
        // 🆕 [2026-09-17 신규] 레이아웃 코드는 "/CHKIM STD"처럼 공백이 들어간 값도 있어서
        // 쉼표/공백 경계로 자르면 안 됨 — 드롭다운이 항상 따옴표로 감싸 합성하므로 그 패턴을
        // 그대로 찾는다(자유 텍스트로 직접 타이핑하는 경우도 같은 형식을 요구 — 이 값은
        // 드롭다운이 주 사용처라 자유 텍스트 지원은 부차적).
        const layoutSeg = text.match(/레이아웃\s*[:：]?\s*"([^"]+)"/) || text.match(/layout\s*[:：]?\s*"([^"]+)"/i);
        if (layoutSeg) out.layout = layoutSeg[1];
        // 🆕 [2026-09-29] 기준환율(USD 단가 열 계산용) 파싱
        const rateSeg = text.match(/기준환율\s*[:：]?\s*([\d,.]+)/);
        if (rateSeg) {
            const rateVal = parseFloat(rateSeg[1].replace(/,/g, ''));
            if (!isNaN(rateVal) && rateVal > 0) out.exchangeRate = rateVal;
        }
        return out;
    };

    // 🔽 [2026-09-16 변경, 사용자 요청 "이미 하드코딩된 객관식 문의는 전부 드롭다운으로"]
    // 원래는 자유 텍스트로 "단일 레벨, 가격 표시, 위치 정보 안 함"처럼 타이핑해서 답해야
    // 했는데, 이것도 정해진 선택지(전개 방식 2개/Show price 예·아니오/Location 예·아니오)뿐인
    // 객관식 질문이라 드롭다운 대상이다 — 다만 3개 질문의 선택지가 서로 달라서(전개 방식은
    // 단일/다중, 나머지 둘은 예/아니오) 기존 "모든 항목이 같은 options를 공유하는" 다중
    // 드롭다운으로는 못 담았다 — 그래서 각 항목이 자기만의 options를 가질 수 있도록
    // _ganttQaRenderChoiceDropdownHtml을 확장한 뒤 이 함수에서 그 형태로 사용한다.
    // buildAnswerText가 합성하는 문자열("단일 레벨, 가격 표시, 위치 정보 안 함")은 기존
    // _ganttQaParseBomOptionReply가 파싱하는 정확히 그 문구 패턴 그대로라, 파서 쪽은 전혀
    // 안 건드려도 된다(드롭다운은 입력 방식만 바꾸고 처리 로직은 그대로 재사용한다는 원칙).
    // 🆕 [2026-09-17 신규, 사용자 요청] "ALV 레이아웃을 /STD_MC로 하드코딩하지 말고 매번
    // 물어봐달라" — 사용자가 실제 SAP "레이아웃 선택" 팝업에 있는 전체 목록(팀이 실제로
    // 쓰는 개인/공용 레이아웃 60여 개)을 그대로 줘서, 그 목록을 드롭다운 선택지로 그대로
    // 옮김(추측 아님 — 코드/설명 둘 다 사용자가 붙여넣은 원문 그대로). 값이 비어있으면
    // (=드롭다운에서 아무것도 안 고르면) 기존 기본값 "/STD_MC"로 자동 폴백하므로, 굳이
    // 고르지 않아도 예전과 동일하게 동작한다 — 이 목록에 없는 레이아웃이 나중에 더 생기면
    // 이 배열에 `{value, label}` 형태로 추가하면 됨.
    window._SAP_BOM_LAYOUT_OPTIONS = [
        // 🆕 [2026-10-27] 전자부품 BOM(js/38 _ELEC_BOM_LAYOUT)이 설치지점(EBORT) 전용으로 쓰는
        // 레이아웃을 메인 BOM 탭 드롭다운에도 추가 + 기본 선택으로 — 예전 기본값 /STD_MC엔
        // EBORT 열이 없어 메인 BOM 탭만 Location을 못 가져오는 격차가 있었다(docs/sap-lookup.md
        // "/KTK_LOC 레이아웃 신설" 절). 이미 레이아웃을 골라본 조회는 그 선택(st.layout)이
        // 그대로 우선되므로, 이 기본값 변경은 처음 조회하는 경우에만 영향을 준다.
        { value: '/KTK_LOC', label: '/KTK_LOC — 설치지점(EBORT) 포함 [기본값]' },
        { value: '/CDH', label: '/CDH — BOM전개 MC가' },
        { value: '/CH_1', label: '/CH_1 — BOM 전개-재고' },
        { value: '/CHKIM STD', label: '/CHKIM STD — BOM전개' },
        { value: '/CJJ', label: '/CJJ — BOM전개 표준화율산출' },
        { value: '/CWJ1', label: '/CWJ1 — BOM전개' },
        { value: '/CWJ2', label: '/CWJ2 — BOM전개/표준화율' },
        { value: '/DHEVAN', label: '/DHEVAN — MC Table' },
        { value: '/DY', label: '/DY — BOM전개단가' },
        { value: '/HAN', label: '/HAN — BOM전개' },
        { value: '/HC', label: '/HC — BOM전개단가' },
        { value: '/HHJ', label: '/HHJ — BOM전개' },
        { value: '/HU', label: '/HU — BOM전개' },
        { value: '/HY', label: '/HY — BOM전개' },
        { value: '/HY2', label: '/HY2 — BOM전개' },
        { value: '/HY3', label: '/HY3 — BOM전개단가' },
        { value: '/HY4', label: '/HY4 — BOM전개단가-MC산출용전개편' },
        { value: '/JH', label: '/JH — BOM전개' },
        { value: '/JH2', label: '/JH2 — BOM전개단가' },
        { value: '/JHM', label: '/JHM — BOM전개 소요량' },
        { value: '/JKB1', label: '/JKB1 — BOM전개' },
        { value: '/JMS', label: '/JMS — BOM전개' },
        { value: '/JMS 2', label: '/JMS 2 — BOM전개 Board' },
        { value: '/JYP_MC', label: '/JYP_MC — 표준MC' },
        { value: '/KDK_BOM', label: '/KDK_BOM — BOM전개' },
        { value: '/KDY', label: '/KDY — BOM전개' },
        { value: '/KH', label: '/KH — BOM 전개 순서변경' },
        { value: '/KH2', label: '/KH2 — BOM전개' },
        { value: '/KH3', label: '/KH3 — BOM 전개-재고' },
        { value: '/KMS-LT', label: '/KMS-LT — BOM전개' },
        { value: '/KPI_BOM', label: '/KPI_BOM — BOM전개' },
        { value: '/L', label: '/L — BOM전개' },
        { value: '/LEE_MC', label: '/LEE_MC — MC' },
        { value: '/LJH_TEST', label: '/LJH_TEST — BOM전개' },
        { value: '/LKY', label: '/LKY — BOM전개' },
        { value: '/LOC', label: '/LOC — LOC' },
        { value: '/LSH', label: '/LSH — BOM전개-간' },
        { value: '/LSH MC', label: '/LSH MC — MC' },
        { value: '/MJ', label: '/MJ — BOM MC' },
        { value: '/PJKR', label: '/PJKR — 표준품사' },
        { value: '/PP', label: '/PP — BOM전개' },
        { value: '/PP4', label: '/PP4 — BOM전개' },
        { value: '/PSW', label: '/PSW — 박석원' },
        { value: '/S1', label: '/S1 — BOM전개-간' },
        { value: '/SEOK_BOM1', label: '/SEOK_BOM1 — BOM전개' },
        { value: '/SEOK_설치지점_재', label: '/SEOK_설치지점_재 — BOM전개' },
        { value: '/SGKIM', label: '/SGKIM — BOM전개' },
        { value: '/SH', label: '/SH — BOM전개' },
        { value: '/SHIN', label: '/SHIN — BOM전개' },
        { value: '/SHKIM', label: '/SHKIM — BOM전개' },
        { value: '/SJ', label: '/SJ — BOM전개' },
        { value: '/SSS1', label: '/SSS1 — BOM/편집' },
        { value: '/ST', label: '/ST — BOM 전개-재고' },
        { value: '/STD_MC', label: '/STD_MC — 임시 저장' },
        { value: '/YJM', label: '/YJM — BOM전개_단가' },
        { value: '/백준기', label: '/백준기 — BOM전개단가-GANTT' },
        { value: '/장정범', label: '/장정범 — 장정범' }
    ];

    // 🆕 [2026-10-12 실사용 버그수정] 자재가 2개 이상이면 BOM이 ZPP033이 아니라 **ZPP038**로 조회되는데,
    //    ZPP038은 레이아웃 카탈로그가 완전히 별개다(위 56건 중 하나도 없음) — 그래서 드롭다운에서 뭘
    //    골라도 SAP이 "그런 레이아웃 없음"으로 거절하고 화면 기본값으로 열렸다("레이아웃을 물어보지만
    //    기본값으로 열린다"는 제보의 진짜 원인). 라이브로 ZPP038 레이아웃 팝업(&MB_VARIANT)을 읽어 확정한
    //    23건(2026-10-12) — 이름은 SAP 원본 그대로(끝 공백은 비교 시 strip되므로 제거).
    //    화면 기본값("기본 세팅" 체크)은 `/표준품BOM`.
    window._SAP_BOM_LAYOUT_OPTIONS_MULTI = [
        { value: '/BOM등록', label: '/BOM등록 — kkr027' },
        { value: '/CJBOM', label: '/CJBOM — BOM MC산출' },
        { value: '/CJW BOM', label: '/CJW BOM — MC' },
        { value: '/E3 BOM', label: '/E3 BOM — E3 BOM LIST LAYOUT' },
        { value: '/GG', label: '/GG — GG' },
        { value: '/HC', label: '/HC — HC' },
        { value: '/JKB BOM', label: '/JKB BOM — BOM LIST LAYOUT' },
        { value: '/JO BOM', label: '/JO BOM — BOM LIST LAYOUT(구매)' },
        { value: '/LSH BOM', label: '/LSH BOM — LT 제조사' },
        { value: '/MC(\\)', label: '/MC(\\) — MC(\\)' },
        { value: '/PP', label: '/PP — BOM 단독자재' },
        { value: '/PP-EOL', label: '/PP-EOL — PP EOL LAY OUT' },
        { value: '/PP-재료비', label: '/PP-재료비 — PP 재료비' },
        { value: '/SEO', label: '/SEO — seo' },
        { value: '/SEOK_BOM', label: '/SEOK_BOM — kkr027' },
        { value: '/SJ', label: '/SJ — SJ' },
        { value: '/SKI', label: '/SKI — SKI' },
        { value: '/생산기술01', label: '/생산기술01 — 생산기술_Vincent BOM' },
        { value: '/자재', label: '/자재 — BOM LIST LAYOUT(JHM)' },
        { value: '/자재-1', label: '/자재-1 — BOM LIST LAYOUT(JHM)' },
        { value: '/장정범', label: '/장정범 — 장정범' },
        { value: '/표준MC', label: '/표준MC — 재료비 MC' },
        { value: '/표준품BOM', label: '/표준품BOM — 임의로 레이아웃변경 금지 (기본값)' }
    ];

    // 💾 [2026-10-15, 사용자 요청 "기본값 넣어줘 매번 누르려니까 귀찮네"] 마지막에 고른 BOM 옵션을
    //    기억해 다음 조회 때 미리 선택해둔다. 레이아웃 목록은 단일(ZPP033)/복수(ZPP038)가 서로
    //    달라서 따로 기억한다 — 안 맞는 레이아웃을 넣으면 선택이 조용히 무시된다.
    window._BOM_OPTS_KEY = 'gantt_bom_opts_v1';
    window._bomOptsLoad = function() {
        try { return JSON.parse(localStorage.getItem(window._BOM_OPTS_KEY) || '{}') || {}; }
        catch (e) { return {}; }
    };
    window._bomOptsSave = function(sel, isSingle) {
        try {
            var prev = window._bomOptsLoad();
            var layout = prev.layout || {};
            if (sel.layout) layout[isSingle ? 'single' : 'multi'] = sel.layout;
            localStorage.setItem(window._BOM_OPTS_KEY, JSON.stringify({
                expl: sel.explosion || prev.expl || '',
                price: sel.showPrice || prev.price || '',
                loc: sel.showLocation || prev.loc || '',
                rate: sel.exchangeRate || prev.rate || '',
                layout: layout
            }));
        } catch (e) { /* 저장 실패는 기능에 영향 없음 — 기본값만 비워진다 */ }
    };

    // 🆕 [2026-09-29 UI 업그레이드] 품목마다 행 나열식 — 열: 전개방식|단가표시|부품위치|레이아웃|기준환율
    //    1행 입력 시 나머지 자동완성, 기준환율은 엑셀 USD 단가 열 계산에 사용됨
    window._ganttQaShowBomOptionsDropdown = function(materials, useSingleTcode) {
        const _en = window._currentLang === 'en';
        const matLabel = materials.join(', ');
        const id = 'bom-options-' + Date.now();
        // 🆕 [2026-10-12] 조회에 쓰일 트랜잭션에 맞는 레이아웃 목록만 보여준다 — 단일=ZPP033(56건),
        //    복수=ZPP038(23건, 카탈로그가 별개). 안 맞는 목록을 보여주면 선택이 조용히 무시된다.
        const isSingle = useSingleTcode === undefined ? materials.length <= 1 : useSingleTcode === true;
        const layoutOptions = isSingle ? window._SAP_BOM_LAYOUT_OPTIONS : window._SAP_BOM_LAYOUT_OPTIONS_MULTI;
        const tcodeName = isSingle ? 'ZPP033' : 'ZPP038';
        const defaultName = isSingle ? '/STD_MC' : '/표준품BOM';
        window._ganttQaPendingChoiceDropdown = {
            id: id, perMaterial: true, materials: materials,
            layoutOptions: layoutOptions, isSingle: isSingle,
            title: _en ? `📐 BOM options — ${matLabel}` : `📐 BOM 조회 옵션 — ${matLabel}`,
            buildAnswerText: function(perMatSels) {
                // perMatSels: [{explosion, showPrice, showLocation, layout, exchangeRate}, ...]
                // 파서(_ganttQaParseBomOptionReply)가 인식하는 문구로 합성 — 1행 기준
                const s = perMatSels[0] || {};
                const parts = [];
                if (s.explosion) parts.push(s.explosion === 'multi' ? '다중 레벨' : '단일 레벨');
                if (s.showPrice) parts.push('가격 ' + (s.showPrice === 'yes' ? '표시' : '표시 안 함'));
                if (s.showLocation) parts.push('위치 정보 ' + (s.showLocation === 'yes' ? '표시' : '안 함'));
                if (s.layout) parts.push('레이아웃: "' + s.layout + '"');
                const rate = parseFloat(s.exchangeRate);
                if (!isNaN(rate) && rate > 0) parts.push('기준환율: ' + rate);
                return parts.join(', ');
            }
        };
        window._ganttQaHistory.push({ role: 'ai', choiceDropdownId: id, text: window._t(
            `📐 자재 "${matLabel}"의 BOM을 조회하기 전에 아래에서 옵션을 선택해주세요(${tcodeName} 기준 레이아웃 목록 — 고르지 않으면 기본값 "${defaultName}"가 적용됩니다).`,
            `📐 Before looking up the BOM for material(s) "${matLabel}", please choose the options below (layout list for ${tcodeName} — if you skip the layout, the default "${defaultName}" is used).`
        )});
    };

    // 🔽 [2026-09-16 변경, 위와 동일한 이유] "단일 조회를 말씀하셨는데 자재가 여러 개라 단일/복수
    // 트랜잭션 중 뭘 쓸지" 되묻는 질문도 단일/복수 둘 중 하나뿐인 객관식이라 드롭다운으로 바꿈.
    window._ganttQaShowBomTcodeDropdown = function(materialsCount) {
        const _en = window._currentLang === 'en';
        const id = 'bom-tcode-' + Date.now();
        window._ganttQaPendingChoiceDropdown = {
            id: id, multi: false,
            options: [
                { value: 'single', label: _en ? 'One at a time (ZPP033)' : '자재별 개별 조회 (ZPP033)' },
                { value: 'multi', label: _en ? 'All at once (ZPP038)' : '한 번에 복수 조회 (ZPP038)' }
            ],
            buildAnswerText: function(sel) { return sel[0] === 'multi' ? '복수' : '단일'; }
        };
        window._ganttQaHistory.push({ role: 'ai', choiceDropdownId: id, text: window._t(
            `자재가 ${materialsCount}개인데 "단일" 조회를 말씀하셨어요 — 아래에서 골라주세요.`,
            `You mentioned a "single" lookup but there are ${materialsCount} materials — please choose below.`
        )});
    };

    // 💰 [2026-09-22 신규, 사용자 요청] "팀운영비/팀비/복리후생비 확인해줘" — 어느 팀인지 특정
    //    안 됐을 때 AI에게 되묻지 않고 드롭다운으로 고르게 한다(정해진 목록 중 고르는 질문 =
    //    드롭다운, docs/ai-qa.md). 답변 합성은 "사람이 타이핑했을 법한 문자열"을 그대로
    //    입력창에 채워 sendGanttQaMessage()를 재호출하는 기존 패턴(_ganttQaShowBomTcodeDropdown
    //    등과 동일) — 새 파싱 로직을 따로 만들지 않는다.
    //    ⚠️ 팀 목록은 2026-09-22 실사용 스크린샷(ZCO021 코스트 센터 트리)으로 확인된 4개를
    //    하드코딩했다 — 이 목록을 관리하는 별도 원장이 아직 없어서다(나중에 팀이 추가되면
    //    이 배열만 갱신하면 됨). 목록에 없는 팀이어도 백엔드는 팀 이름을 그대로 받아 SAP
    //    코스트센터 트리에서 동적으로 찾으므로, 드롭다운 없이 "개발4팀 팀운영비 확인해줘"처럼
    //    직접 타이핑하면 목록 갱신 없이도 동작한다.
    window._TEAM_BUDGET_TEAMS = ['개발1팀', '개발2팀', '개발3팀', '시제품팀'];
    // periodPhrase: 원래 질문에 "1~6월까지" 같은 기간 표현이 있었으면 그대로 넘겨받아 합성
    //    답변 문자열에 다시 실어준다(팀만 다시 물어보면서 기간 정보를 잃어버리지 않게).
    window._ganttQaShowTeamBudgetDropdown = function(periodPhrase) {
        const _en = window._currentLang === 'en';
        const id = 'team-budget-' + Date.now();
        window._ganttQaPendingChoiceDropdown = {
            id: id, multi: false,
            options: window._TEAM_BUDGET_TEAMS.map(function(t) { return { value: t, label: t }; }),
            buildAnswerText: function(sel) { return sel[0] ? (sel[0] + ' 팀운영비' + (periodPhrase ? ' ' + periodPhrase : '') + ' 확인해줘') : ''; }
        };
        window._ganttQaHistory.push({ role: 'ai', choiceDropdownId: id, text: window._t(
            '💰 어느 팀의 팀운영비를 조회할까요?',
            '💰 Which team\'s budget would you like to look up?'
        )});
    };

    // 📦 [2026-09-22 신규, 사용자 요청] "자재 입고 처리" — ZMM062로 실제 SAP 전기(POSTING)를
    //    한다(조회 아님). window._ganttQaLastGrCandidates(직전 발주 배치의 성공 오더번호)가
    //    여러 개면 드롭다운으로 고르게 하고, 하나면 바로 쓰고(호출부에서 처리), 없으면 번호를
    //    직접 물어본다(window._ganttQaPendingGrEbelnAsk).
    //  [2026-10-30 확장] candidates는 **문자열(오더번호)** 또는 **객체**를 받는다.
    //  수령인으로 찾은 목록은 번호만 보여주면 고를 수가 없다 — 업체·자재·등록일을 같이 보여준다.
    //  (실측 2026-10-30: 한 사람의 미완료 10건이 2021~2024년 오더였다. 번호만 보면 어느 게
    //   지금 입고할 건지 구분이 안 된다.) 고른 값(value)은 그대로 오더번호다.
    window._ganttQaShowGrEbelnDropdown = function(candidates, opts) {
        opts = opts || {};
        const id = 'gr-ebeln-' + Date.now();
        window._ganttQaPendingChoiceDropdown = {
            id: id, multi: false,
            options: (candidates || []).map(function(c) {
                if (typeof c === 'string') return { value: c, label: c };
                const bits = [c.ebeln];
                if (c.name1) bits.push(c.name1);
                if (c.maktx) bits.push(String(c.maktx).slice(0, 30));
                if (c.aedat) bits.push(c.aedat);
                if (c.items) bits.push(window._t('품목 ' + c.items, c.items + ' items')
                    + (c.doneItems ? window._t('/완료 ' + c.doneItems, '/' + c.doneItems + ' done') : ''));
                return { value: c.ebeln, label: bits.join(' · ') };
            }),
            buildAnswerText: function(sel) { return sel[0] ? (sel[0] + ' 입고 처리해줘') : ''; }
        };
        window._ganttQaHistory.push({ role: 'ai', choiceDropdownId: id, text: opts.title || window._t(
            '📦 어느 구매오더의 자재 입고 처리를 할까요?',
            '📦 Which purchase order should I process goods receipt for?'
        )});
    };

    // 📦🔍 [2026-10-30 신규, 사용자 요청] 전기 **전에** 오더번호가 쓸 만한지 읽기 전용으로 확인.
    //    사용자 요청이 "구매오더 번호 또는 필요한 정보가 정확하지 않은경우 수령인으로 조회"인데,
    //    "정확하지 않은지"를 알려면 먼저 확인해야 한다. 정확도가 1순위라 왕복 한 번(≈2초)을 쓴다.
    //    반환: 'post'(미완료 품목 있음 → 전기) | 'done'(전부 완료) | 'unknown'(ZMM062에서 못 찾음)
    //          | 'error'(조회 자체 실패)
    window._ganttQaGrPrecheck = async function(ebeln) {
        try {
            const res = await fetch('http://127.0.0.1:5000/po-goods-receipt-status', {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ ebeln: ebeln, mode: '전체' })
            });
            const d = await res.json();
            if (!d.ok) return { verdict: 'error', error: d.error || '' };
            if (!d.rowCount) return { verdict: 'unknown' };
            if (d.doneCount >= d.rowCount) return { verdict: 'done', rowCount: d.rowCount };
            return { verdict: 'post', rowCount: d.rowCount, doneCount: d.doneCount };
        } catch (e) {
            return { verdict: 'error', error: (e && e.message) ? e.message : String(e) };
        }
    };

    // 📦🔍 [2026-10-30 신규, 사용자 요청] 수령인(현재 접속자 이름)으로 입고 대상 오더를 찾는다.
    //    ⚠️ 찾아도 **자동으로 입고처리하지 않는다** — 1건이어도 사람이 고르게 한다. 미완료
    //       목록에 수년 전 오더가 섞여 나오므로, 1건이라고 그게 지금 입고할 오더라는 보장이 없다.
    //    못 찾으면 "구매오더 정보를 확인해 주세요"로 끝내고 **대기 상태로 돌아간다**(사용자 요청) —
    //    pending 플래그를 켜지 않으므로 다음 메시지를 입고처리로 가로채지 않는다.
    //    반환: true(목록을 보여줬다) | false(안내만 하고 끝냈다)
    window._ganttQaGrLookupByRecipient = async function(mode) {
        const _name = (window.getActiveUserName ? window.getActiveUserName() : (window.currentUserName || '')) || '';
        const _bad = !_name || _name === '비로그인 (로컬)' || _name === '익명 사용자' || _name === '로컬 사용자';
        if (_bad) {
            window._ganttQaHistory.push({ role: 'ai', text: '⚠️ ' + window._t(
                '구매오더 정보를 확인해 주세요. (수령인으로 조회하려면 Google 로그인이 필요합니다 — 지금은 접속자 이름을 알 수 없습니다.)',
                'Please check the purchase order information. (Recipient lookup needs Google sign-in — the current user name is unknown.)'
            )});
            return false;
        }
        window._ganttQaHistory.push({ role: 'ai', text: '⏳ ' + window._t(
            '구매오더 번호가 확실하지 않아 수령인 "' + _name + '"으로 입고 대상을 조회하는 중...',
            'Purchase order number unclear — looking up goods receipt targets for recipient "' + _name + '"...'
        ), pending: true });
        window._renderGanttQaMessages();
        let data = null, err = null;
        try {
            const res = await window._withTimeout(
                fetch('http://127.0.0.1:5000/po-goods-receipt-by-recipient?recipient='
                    + encodeURIComponent(_name) + '&mode=' + encodeURIComponent(mode || '미완료')),
                120000, window._t('수령인 조회 시간 초과', 'Recipient lookup timed out'));
            data = await res.json();
        } catch (e) {
            err = (e && e.message) ? e.message : String(e);
        }
        window._ganttQaHistory.pop();
        const orders = (data && data.ok && data.orders) ? data.orders : [];
        if (!orders.length) {
            // ⚠️ 실패 사유를 삼키지 않는다(CLAUDE.md "신호") — 안내 문구는 사용자가 정한 그대로.
            const why = err ? ('(' + err + ')')
                : (data && !data.ok ? ('(' + (data.error || '') + ')')
                : (data && data.message ? ('(' + data.message + ')') : ''));
            window._ganttQaHistory.push({ role: 'ai', text: '⚠️ ' + window._t(
                '구매오더 정보를 확인해 주세요. ' + why,
                'Please check the purchase order information. ' + why
            )});
            return false;
        }
        // 📊 [2026-10-30, 사용자 지적] 번호만 나열하는 드롭다운이 아니라 **표 + 행 클릭 칩**으로
        //    보여준다 — 여러 건이 나오면 번호만으로는 고를 수가 없다. 표/칩은 전자결재·게시판이
        //    쓰는 공용 경로를 그대로 쓴다(`_qaBuildRowChipTable` + `QA_ROW_CHIP_KINDS.goodsreceipt`,
        //    js/40 데이터) — 새 UI 패턴을 만들지 않는다.
        window._ganttQaHistory.push({ role: 'ai', text: window._t(
            '📦 수령인 "' + _name + '" 기준 입고 대상 ' + orders.length + '건입니다'
                + (data.truncated ? ' (최근 건만 표시)' : '') + '.',
            '📦 ' + orders.length + ' goods receipt target(s) for recipient "' + _name + '"'
                + (data.truncated ? ' (most recent only)' : '') + '.'
        )});
        var _grTable = window._qaBuildRowChipTable ? window._qaBuildRowChipTable('goodsreceipt', orders) : '';
        if (_grTable) {
            window._ganttQaHistory.push({ role: 'ai', rawHtml: true, text: _grTable });
        } else {
            // 표를 못 그리는 구버전이면 기존 드롭다운으로 폴백(고를 수는 있어야 한다)
            window._ganttQaShowGrEbelnDropdown(orders);
        }
        return true;
    };

    // 📂 [2026-10-02 신규, 사용자 요청] 🔍 문서 조회 결과 표의 행별 "열기" 버튼 핸들러.
    //    문서 조회(/sap-dms-lookup)는 문서번호만 보여주고 끝났는데, 사용자가 원한 건
    //    "찾아서 열어주는" 것이었다 — 열기 자체는 /sap-open-document에 이미 있었고
    //    조회 결과와 연결만 안 돼 있었다. 📥 문서 저장(다운로드)과는 명확히 다른 동작:
    //    저장 = C:\SAP_DMS\로 파일 내려받기 / 열기 = SAP에서 원본을 연결 프로그램으로 바로 열기.
    window._sapOpenDocFromLookup = async function(matnr, docType, ev) {
        if (ev && ev.stopPropagation) ev.stopPropagation();   // 행 클릭(입력창 채우기)과 분리
        const _en = window._currentLang === 'en';
        window._ganttQaHistory.push({ role: 'user', text: matnr + ' ' + docType + (_en ? ' open document' : ' 문서 열어줘') });
        window._ganttQaHistory.push({ role: 'ai', pending: true, text: '⏳ ' + window._t(
            'SAP에서 자재 ' + matnr + '의 "' + docType + '" 문서를 여는 중...',
            'Opening "' + docType + '" document of material ' + matnr + ' in SAP...') });
        window._renderGanttQaMessages();
        let reply, rawHtml = false;
        try {
            const url = 'http://127.0.0.1:5000/sap-open-document?type=' + encodeURIComponent(docType)
                      + '&material=' + encodeURIComponent(matnr);
            const res = await window._withTimeout(fetch(url), 70000,
                window._t('SAP 문서 열기 시간 초과', 'SAP document open timed out'));
            const data = await res.json();
            if (data.ok) {
                reply = '📂 ' + (data.message || window._t(
                    '자재 ' + matnr + '의 "' + docType + '" 문서를 열었습니다.',
                    'Opened "' + docType + '" document of material ' + matnr + '.'));
                // 📂 [2026-10-26 신규] "다운로드/열람 안내엔 폴더로 바로 가는 버튼" 관례인데, 이 경로만
                //    빠져 있었다 — /sap-open-document(=sap_bridge_32.open_document())는 SAP가 자체적으로
                //    임시폴더(C:\temp)에 내려받은 뒤 연결 프로그램으로 여는 방식이라 정확한 파일명은
                //    돌려주지 않는다(코드 주석 확인). 그래도 **드롭 위치 자체는 고정**이므로, 정확한
                //    파일을 못 짚어 줘도 그 폴더로 바로 가는 버튼은 달아준다 — C:\SAP_DMS가 아니라
                //    열기 전용 /open-folder(경로 제한 없음)를 쓴다(저장과 달리 이건 AI가 지어낸 경로가
                //    아니라 우리 코드가 하드코딩한 값이라 자동감지기의 SAP_DMS 제한을 거칠 필요 없음).
                const _btnStyle = 'display:inline-block;margin-top:6px;padding:3px 10px;border:1px solid #888;border-radius:4px;cursor:pointer;font-size:12px;background:#f5f5f5;';
                reply += '\n\n<button style="' + _btnStyle + '" onclick="window._ganttQaOpenFolder(\'C:\\\\temp\')">📂 '
                    + window._t('다운로드 폴더 열기', 'Open download folder') + ' (C:\\temp)</button>';
                rawHtml = true;
            } else {
                reply = '⚠️ ' + window._t('문서 열기 실패: ', 'Failed to open document: ')
                    + (data.error || window._t('알 수 없는 오류', 'unknown error'));
            }
        } catch (e) {
            reply = '⚠️ ' + window._t('문서 열기 실패: ', 'Failed to open document: ') + (e && e.message ? e.message : e);
        }
        window._ganttQaHistory.pop();
        window._ganttQaHistory.push({ role: 'ai', text: reply, rawHtml: rawHtml });
        window._renderGanttQaMessages();
    };

    // 📋 [2026-09-29 신규] "112294 다운로드 해줘"처럼 문서 타입 코드 없이 다운로드 요청 시
    //    SAP_DOC_TYPES(사용 중인 항목만) 목록에서 종류를 고르는 드롭다운을 보여준다.
    //    buildAnswerText 가 "{자재번호} {코드} 문서 {동사}" 형식 문자열을 합성해서 sendGanttQaMessage로 재전송.
    window._ganttQaShowDocTypeDropdown = function(matNums, actionVerb) {
        const _en = window._currentLang === 'en';
        const id = 'sap-doc-type-' + Date.now();
        const activeTypes = (window.SAP_DOC_TYPES || []).filter(function(d) { return !d.inactive; });
        const mats = matNums.join(',');
        const verb = actionVerb || '다운로드 해줘';
        const isSave = /저장/.test(verb);
        window._ganttQaPendingChoiceDropdown = {
            id: id,
            checkboxMulti: true,
            options: activeTypes.map(function(d) {
                return { value: d.code, label: d.code + ' — ' + d.label };
            }),
            buildAnswerText: function(sel) {
                if (!sel || !sel.length) return '';
                if (sel.length === 1) {
                    // 단일: 기존 경로 그대로
                    return mats + ' ' + sel[0] + ' 문서 ' + verb;
                }
                // 다중: 내부 특수 포맷 → sendGanttQaMessage의 배치 핸들러가 처리
                const prefix = isSave ? '__MULTIDOC_SAVE__' : '__MULTIDOC_LOOKUP__';
                return prefix + mats + '__' + sel.join(',');
            }
        };
        window._ganttQaHistory.push({
            role: 'ai', choiceDropdownId: id,
            text: _en
                ? '📜 Which document type for material "' + mats + '"? (multi-select available)'
                : '📜 자재 "' + mats + '"의 문서 종류를 선택해주세요 (여러 개 선택 가능)'
        });
    };

    // 🧪 [2026-09-30 신규] "입고일자(INDAT) 복사 시뮬레이션" — ZMM062 그리드가 열려 있고
    //    행 0 INDAT가 이미 F4로 채워진 상태에서, 행 1+에 modifyCell이 동작하는지 검증.
    window._ganttQaRunGrIndatCopySimulate = async function(rowCount) {
        rowCount = rowCount || 3;
        window._ganttQaHistory.push({ role: 'ai', text: '⏳ ' + window._t(
            `ZMM062 그리드에서 입고일자(INDAT) 복사 가능 여부 시뮬레이션 중 (행 0→1~${rowCount-1})...`,
            `Simulating INDAT copy on ZMM062 grid (row 0→1~${rowCount-1})...`
        ), pending: true });
        window._renderGanttQaMessages();
        let reply;
        try {
            const res = await fetch('http://127.0.0.1:5000/po-sap-simulate-indat', {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ rowCount: rowCount })
            });
            const data = await res.json();
            if (data.ok) {
                reply = window._t(
                    `✅ INDAT modifyCell 시뮬레이션 성공!\n\n${data.text || ''}\n\n→ 행 0 F4 캘린더 후 나머지 행은 modifyCell로 직접 쓰는 방식이 정상 동작합니다.`,
                    `✅ INDAT modifyCell simulation succeeded!\n\n${data.text || ''}`
                );
            } else {
                reply = window._t(
                    `⚠️ 시뮬레이션 결과:\n${data.text || data.error || '알 수 없는 오류'}\n\n→ modifyCell이 막히면 F4 폴백으로 처리됩니다.`,
                    `⚠️ Simulation result:\n${data.text || data.error || 'unknown error'}`
                );
            }
        } catch (e) {
            reply = window._t(
                `❌ 시뮬레이션 실패: ${e.message} — 백엔드가 실행 중이고 ZMM062에서 구매오더를 열어 행 0 INDAT까지 F4로 채운 상태인지 확인해주세요.`,
                `❌ Simulation failed: ${e.message}`
            );
        }
        window._ganttQaHistory.splice(-1, 1);
        window._ganttQaHistory.push({ role: 'ai', text: reply });
        window._renderGanttQaMessages();
    };

    // 🧪 [2026-09-30 신규] "발주서 협력사 복사 시뮬레이션" — ZMMR060 그리드가 이미 열려있는
    //    상태에서 행 0의 LIFNR을 modifyCell로 나머지 행에 복사할 수 있는지 검증(저장 안 함).
    //    "왜 Ctrl+C/V가 안 되나?" 질문에 대한 직접 시뮬레이션 응답.
    window._ganttQaRunPoVendorCopySimulate = async function(rowCount) {
        rowCount = rowCount || 3;
        window._ganttQaHistory.push({ role: 'ai', text: '⏳ ' + window._t(
            `ZMMR060 그리드에서 협력사(LIFNR) 복사 가능 여부 시뮬레이션 중 (행 0→1~${rowCount-1})...`,
            `Simulating vendor (LIFNR) copy on ZMMR060 grid (row 0→1~${rowCount-1})...`
        ), pending: true });
        window._renderGanttQaMessages();
        let reply;
        try {
            const res = await fetch('http://127.0.0.1:5000/po-sap-simulate-copy', {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ rowCount: rowCount })
            });
            const data = await res.json();
            if (data.ok) {
                reply = window._t(
                    `✅ Ctrl+V 방식(modifyCell) 시뮬레이션 성공!\n\n${data.text || ''}\n\n→ 행 0 F4 선택 후 나머지 행은 modifyCell로 직접 쓰는 방식이 정상 동작합니다.`,
                    `✅ Ctrl+V simulation (modifyCell) succeeded!\n\n${data.text || ''}`
                );
            } else {
                reply = window._t(
                    `⚠️ 시뮬레이션 결과:\n${data.text || data.error || '알 수 없는 오류'}\n\n→ modifyCell이 막히면 F4 폴백으로 처리됩니다.`,
                    `⚠️ Simulation result:\n${data.text || data.error || 'unknown error'}`
                );
            }
        } catch (e) {
            reply = window._t(
                `❌ 시뮬레이션 실패: ${e.message} — 백엔드(kortek_backend.py)가 실행 중이고 SAP GUI에서 ZMMR060 엑셀 업로드가 완료된 상태인지 확인해주세요.`,
                `❌ Simulation failed: ${e.message}`
            );
        }
        window._ganttQaHistory.splice(-1, 1);
        window._ganttQaHistory.push({ role: 'ai', text: reply });
        window._renderGanttQaMessages();
    };

    window._ganttQaRunGoodsReceipt = async function(ebeln) {
        window._ganttQaHistory.push({ role: 'ai', text: '⏳ ' + window._t(
            `구매오더 "${ebeln}" 자재 입고 처리 중... (SAP 저장까지 진행되며 시간이 걸릴 수 있습니다)`,
            `Processing goods receipt for PO "${ebeln}"... (includes SAP save, may take a while)`
        ), pending: true });
        window._renderGanttQaMessages();
        let reply;
        try {
            const res = await fetch('http://127.0.0.1:5000/po-goods-receipt', {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ ebeln: ebeln })
            });
            const data = await res.json();
            reply = data.ok
                ? '📦 ' + (data.message || window._t('입고 처리 완료', 'Goods receipt completed'))
                : '⚠️ ' + (data.error || window._t('입고 처리 실패', 'Goods receipt failed'));
        } catch (e) {
            reply = '⚠️ ' + window._t('입고 처리 실패: ', 'Goods receipt failed: ') + (e && e.message ? e.message : e);
        }
        window._ganttQaHistory.pop();
        window._ganttQaHistory.push({ role: 'ai', text: reply });
        window._renderGanttQaMessages();
    };

    // 🔍 [2026-10-28 신규, 사용자 요청] "입고 처리 확인/조회" — 전기 없는 읽기 전용.
    //    사용자가 "선택 사항에서 미완료를 선택해서 안 보인거고 완료를 선택하면 보인다"고 직접
    //    확인해줘서 발견한 패턴: post_goods_receipt가 쓰는 ZMM062 화면은 "선택 사항" 기본값이
    //    미완료라, 이미 처리된 오더를 조회하면 그리드 자체가 안 뜬다. 완료/전체를 선택해 조회하는
    //    경로를 분리해 추가 — check_goods_receipt_status(sap_bridge_32.py), /po-goods-receipt-status.
    window._ganttQaCheckGoodsReceiptStatus = async function(ebeln, mode) {
        mode = mode || '전체';
        window._ganttQaHistory.push({ role: 'ai', text: '⏳ ' + window._t(
            `구매오더 "${ebeln}" 입고 상태 조회 중... (${mode})`,
            `Checking goods receipt status for PO "${ebeln}"... (${mode})`
        ), pending: true });
        window._renderGanttQaMessages();
        let reply;
        try {
            const res = await fetch('http://127.0.0.1:5000/po-goods-receipt-status', {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ ebeln: ebeln, mode: mode })
            });
            const data = await res.json();
            if (!data.ok) {
                reply = '⚠️ ' + (data.error || window._t('입고 상태 조회 실패', 'Status check failed'));
            } else if (!data.rowCount) {
                reply = 'ℹ️ ' + (data.message || window._t(`"${mode}" 조건에 해당하는 품목이 없습니다.`, `No items match "${mode}".`));
            } else {
                const lines = (data.rows || []).map(function (r) {
                    const done = (r.STATUS || '').indexOf('5B') >= 0;
                    const mark = done ? '✅' : '⏳';
                    return `${mark} ${window._t('품목 ', 'Item ')}${r.EBELP || '?'} ${r.MATNR || ''} ${r.MAKTX || ''} (${r.MENGE || '?'}${r.MEINS || ''})`;
                });
                reply = window._t(
                    `📦 구매오더 "${ebeln}" 입고 상태 (${mode}, ${data.rowCount}건 중 완료 ${data.doneCount}건)\n`,
                    `📦 PO "${ebeln}" goods receipt status (${mode}, ${data.doneCount}/${data.rowCount} done)\n`
                ) + lines.join('\n');
            }
        } catch (e) {
            reply = '⚠️ ' + window._t('입고 상태 조회 실패: ', 'Status check failed: ') + (e && e.message ? e.message : e);
        }
        window._ganttQaHistory.pop();
        window._ganttQaHistory.push({ role: 'ai', text: reply });
        window._renderGanttQaMessages();
    };

    // 🛒 [2026-09-15 신규] "구매오더 요청" — AI 문답 창에 전자세금계산서/견적서 PDF를 첨부하면
    //    항목을 추출해 "연구소 구매오더,기타출고 제안 BDC Upload양식"(사용자 제공
    //    Z38MMR060.xls) 엑셀을 만들고, ZMMR060에 업로드→F8→협력사/세금코드/단가 입력까지
    //    자동화한 뒤 **저장 직전에 멈춰 사람 확인을 받는다**(사용자와 명시적으로 합의한
    //    설계 — 실제 SAP 저장은 되돌리기 번거로운 재무적 커밋이라 확인 없이 자동 실행하지
    //    않음). CLAUDE.md "🛒 구매오더 요청" 절 참고.
    // 임시코드 표(920101~900501) — 사용자가 제공한 표 그대로. AI가 품목 설명을 보고 가장
    // 가까운 코드를 제안하는 데 쓰인다(애매하면 사람이 확인/정정).
    window._PO_TEMP_CODE_TABLE = [
        { code: '900101', desc: '개발용 Panel(Open Cell, LCM)' },
        { code: '900102', desc: '개발용 Panel Mock Up(BLU 등)' },
        { code: '900103', desc: '개발용 Panel 기타부품(Pol, Sheet, 기타)' },
        { code: '900201', desc: '개발용 A/W' },
        { code: '900202', desc: '개발용 PCB' },
        { code: '900203', desc: '개발용 PBM 및 회로부품' },
        { code: '900301', desc: '개발용 TSP' },
        { code: '900302', desc: '개발용 전장부품' },
        { code: '900401', desc: '개발용 Glass' },
        { code: '900402', desc: '개발용 Frame(Sheet metal, Cover, Back, BKT)' },
        { code: '900403', desc: '개발용 기구 Mock Up(Mold 물)' },
        { code: '900404', desc: '개발용 기구 기타부품(Foam tape, Screw, 기타)' },
        { code: '900501', desc: '개발용 포장부품' },
    ];
    // 목적 표(P01~P05) — 사용자가 제공한 표 그대로.
    window._PO_PURPOSE_TABLE = [
        { code: 'P01', desc: '유상샘플' },
        { code: 'P02', desc: '무상샘플' },
        { code: 'P03', desc: 'E3 자재' },
        { code: 'P04', desc: '내부검토용' },
        { code: 'P05', desc: '기타' },
    ];

    // 첨부(PDF)는 지금은 "구매오더 요청" 용도가 유일하다 — 첨부가 있는 채로 메시지를
    // 보내면 항상 이 흐름을 탄다. 다른 첨부 용도가 추가되면 이 가정을 재검토할 것.
    window._ganttQaPendingAttachments = []; // [{name, text}]

    // 파일 선택(📎 버튼)과 드래그앤드롭 둘 다 공유하는 실제 처리 로직 — PDF만 받아
    // 텍스트를 추출해 대기 목록에 쌓는다.
    window._ganttQaProcessAttachedFiles = async function(fileList) {
        const files = Array.from(fileList || []);
        if (!files.length) return;
        // ⚠️ [2026-10-30] 이 확인은 **PDF 일 때만** 해야 한다 — 예전엔 맨 위에서 걸러서,
        //    pdf.js 가 아직 안 올라왔으면 .txt·.xlsx 첨부까지 전부 막혔다.
        if (typeof window._pcExtractPdfText !== 'function' && files.some(function (f) { return /\.pdf$/i.test(f.name); })) {
            if (window.showToast) window.showToast(window._t('⚠️ PDF 읽기 기능을 아직 불러오지 못했습니다 — 잠시 후 다시 시도해주세요.', '⚠️ The PDF reader hasn\'t loaded yet — please try again in a moment.'), 'warning');
            return;
        }
        for (const file of files) {
            // 📎 [2026-10-19] 승인원 표지(.docx)도 받는다 — 협력사가 빈칸을 채워 보내주는 문서라
            //    SAP에 없는 공급업체 상호/주소/전화가 여기 들어 있다. 브라우저에서 docx를 풀지 않고
            //    base64로 백엔드(/gw/approval/parse-cover, python-docx)에 넘겨 파싱한다.
            if (/\.docx$/i.test(file.name)) {
                try {
                    const buf = await file.arrayBuffer();
                    let bin = ''; const bytes = new Uint8Array(buf);
                    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
                    window._ganttQaPendingAttachments.push({ name: file.name, docxBase64: btoa(bin) });
                    if (window.showToast) window.showToast(window._t(`📎 "${file.name}" 첨부됨 — 승인원 표지로 읽습니다.`, `📎 "${file.name}" attached.`));
                } catch (e) {
                    if (window.showToast) window.showToast(window._t(`⚠️ "${file.name}" 읽기 실패: `, `⚠️ Failed to read "${file.name}": `) + (e && e.message ? e.message : e), 'error');
                }
                continue;
            }
            // 📂 [2026-10-30 사용자 요청] PDF·DOCX 말고도 **글자를 뽑을 수 있는 파일은 전부** 받는다.
            //    엑셀은 시트를 글자로 펴고, HTML·TXT·그 밖의 글자 파일은 그대로 읽는다.
            //    못 읽는 종류(이미지·압축·CAD·영상…)는 조용히 건너뛰지 않고 **왜 안 되는지** 말해 준다.
            if (!/\.pdf$/i.test(file.name)) {
                const _hint = window._docReadHint ? window._docReadHint(file.name) : '';
                if (_hint) { if (window.showToast) window.showToast(_hint, 'warning', 9000); continue; }
                try {
                    let _wb = null;
                    if (window._docIsWorkbook && window._docIsWorkbook(file.name) && window.XLSX) {
                        _wb = window.XLSX.read(await file.arrayBuffer(), { type: 'array' });
                    }
                    const _txt = await window._pxExtractText(file, _wb);
                    if (!String(_txt || '').trim()) {
                        if (window.showToast) window.showToast(window._t(`⚠️ "${file.name}"에서 읽을 글자가 없습니다.`, `⚠️ No text found in "${file.name}".`), 'warning');
                        continue;
                    }
                    window._ganttQaPendingAttachments.push({ name: file.name, text: _txt });
                    if (window.showToast) window.showToast(window._t(`📎 "${file.name}" 첨부됨 — ${_txt.length.toLocaleString()}자를 읽었습니다.`,
                                                                    `📎 "${file.name}" attached — ${_txt.length.toLocaleString()} characters read.`));
                } catch (e) {
                    if (window.showToast) window.showToast('⚠️ ' + (e && e.message ? e.message : e), 'error', 9000);
                }
                continue;
            }
            try {
                const text = await window._pcExtractPdfText(file);
                // 의미 있는 문자(공백·제어문자·대체문자 제외)가 20자 미만이면 추출 실패로 판단
                const meaningfulLen = (text || '').replace(/[\s\u0000-\u001f�￾￿?]/g, '').length;
                if (meaningfulLen < 20) {
                    // 텍스트 레이어 없는 PDF → 캔버스 렌더링 → AI 비전 분석 폴백
                    let _imgParts = null;
                    if (typeof window._pcRenderPdfAsImages === 'function') {
                        try { _imgParts = await window._pcRenderPdfAsImages(file, { maxPages: 3, scale: 1.5 }); } catch (_re) { console.warn('[PDF 이미지 렌더링 실패]', _re); }
                    }
                    if (_imgParts && _imgParts.length) {
                        window._ganttQaPendingAttachments.push({ name: file.name, imageParts: _imgParts });
                        if (window.showToast) window.showToast(window._t(
                            `📷 "${file.name}" — 텍스트 레이어가 없어 이미지로 AI 분석합니다.`,
                            `📷 "${file.name}" — no text layer; using AI visual analysis.`
                        ));
                    } else {
                        const _en = window._currentLang === 'en';
                        const _pdfErrMsg = _en
                            ? `⚠️ **"${file.name}"** — Could not extract text from this PDF, and image rendering also failed.\n\n**Fix — re-save as "Print to PDF":**\n1. Open the original PDF in any viewer\n2. Choose **Print** → Printer: **Microsoft Print to PDF**\n3. Click **Print** and save the new file\n4. Attach the new PDF here and try again.`
                            : `⚠️ **"${file.name}"** — PDF에서 텍스트도, 이미지 렌더링도 실패했습니다.\n\n**해결 방법 — Print to PDF로 재저장:**\n1. 원본 PDF를 뷰어(또는 원본 프로그램)에서 연다\n2. **[인쇄]** → 프린터: **Microsoft Print to PDF** 선택\n3. **[인쇄]** 클릭 → 저장 위치 지정\n4. 저장된 새 PDF를 다시 첨부해주세요.`;
                        if (window._ganttQaHistory) {
                            window._ganttQaHistory.push({ role: 'ai', text: _pdfErrMsg });
                            if (window._renderGanttQaMessages) window._renderGanttQaMessages();
                        } else if (window.showToast) {
                            window.showToast(window._t(
                                `⚠️ "${file.name}" — PDF 읽기 실패. Print to PDF로 재저장 후 다시 첨부해주세요.`,
                                `⚠️ "${file.name}" — PDF read failed. Re-save via Print → Microsoft Print to PDF.`
                            ), 'warning');
                        }
                    }
                } else {
                    // 🆕 [2026-11-12] 원본 File도 같이 들고 있는다 — 텍스트엔 품목/날짜는 있는데
                    // 사업자등록번호 칸만 비는 문서(박스형 서브셋 폰트로 그 칸만 이미지/비텍스트인
                    // 경우, 예: 더존비즈온 전자세금계산서)가 있어서, 나중에 그 번호만 비전으로
                    // 다시 확인할 때 파일을 재첨부받지 않고 바로 렌더링할 수 있게 하기 위함.
                    window._ganttQaPendingAttachments.push({ name: file.name, text: text, file: file });
                }
            } catch (e) {
                if (window.showToast) window.showToast(window._t(`⚠️ "${file.name}" 읽기 실패: `, `⚠️ Failed to read "${file.name}": `) + (e && e.message ? e.message : e), 'warning');
            }
        }
        window._ganttQaRenderAttachmentStrip();
    };

    window._ganttQaHandleFileSelect = async function(inputEl) {
        const files = inputEl.files;
        await window._ganttQaProcessAttachedFiles(files);
        inputEl.value = ''; // 같은 파일을 다시 골라도 change 이벤트가 발생하도록 초기화
    };

    // 📎 [2026-09-16 신규, 사용자 요청] 드래그앤드롭 — 모달 어디에 놓아도(메시지 영역/입력창
    // 등) 받도록 모달 박스 전체에 걸어둔다. 드래그 중엔 점선 테두리로 시각적 표시.
    // 🐛 [2026-09-16 실사용 버그수정] `stopPropagation()`이 빠져있어서, 드롭 이벤트가 이
    // 모달을 지나 `js/04f-core-app-upload-utils-1.js`의 **페이지 전체를 덮는 전역
    // "drop" 리스너**(엑셀 파일을 드래그하면 그걸 "프로젝트 로드"로 처리하는 기존 기능,
    // "페이지 어디에 드롭해도 엑셀 로드가 동작하도록" 의도적으로 window 레벨에 걸려있음)
    // 까지 올라가버려서, PDF를 놓아도 "프로젝트를 새로 불러오려는 것"으로 오인해 그
    // 기능의 안내 팝업("팀 비밀번호가 아직 동기화되지 않았습니다")이 뜨는 사고가 있었다 —
    // `22d`/`22e`(Panel 데이터시트/Elec Parts 드롭존)가 이미 같은 이유로 `stopPropagation()`
    // 을 쓰고 있던 것과 동일한 함정. 세 핸들러 모두에 추가해서 이 모달의 드롭존이 전역
    // 리스너로 새지 않게 막는다.
    window._ganttQaHandleDragOver = function(ev) {
        ev.preventDefault();
        ev.stopPropagation();
        const box = document.getElementById('gantt-qa-box');
        if (box) box.style.outline = '3px dashed #7cc494';
    };
    window._ganttQaHandleDragLeave = function(ev) {
        ev.preventDefault();
        ev.stopPropagation();
        const box = document.getElementById('gantt-qa-box');
        if (box) box.style.outline = 'none';
    };
    window._ganttQaHandleDrop = async function(ev) {
        ev.preventDefault();
        ev.stopPropagation();
        const box = document.getElementById('gantt-qa-box');
        if (box) box.style.outline = 'none';
        const files = ev.dataTransfer && ev.dataTransfer.files;
        await window._ganttQaProcessAttachedFiles(files);
    };

    // 📋 [2026-11-17 사용자 요청] 모달 어디서든 붙여넣기(Ctrl+V)로도 스크린샷을 바로 첨부할
    // 수 있다 — 드래그앤드롭(위)과 같은 처리기(`_ganttQaProcessAttachedFiles`)를 공유한다.
    // ⚠️ 이 모달은 한 번만 만들어지고 계속 재사용되므로(열 때마다 다시 그리지 않는다) 리스너도
    // 한 번만 건다(js/70 JIRA 상세 모달과 달리 여기는 본문을 통째로 다시 그리지 않아 안전).
    (function bindGanttQaPasteOnce() {
        document.addEventListener('paste', async function(ev) {
            const modal = document.getElementById('gantt-qa-modal');
            if (!modal || modal.style.display === 'none') return;
            const files = window._dzFilesFromClipboard ? window._dzFilesFromClipboard(ev, 'qa') : [];
            if (!files.length) return;   // 글자 붙여넣기는 그대로 입력창으로
            ev.preventDefault();
            ev.stopPropagation();
            await window._ganttQaProcessAttachedFiles(files);
        });
    })();

    window._ganttQaRemoveAttachment = function(idx) {
        window._ganttQaPendingAttachments.splice(idx, 1);
        window._ganttQaRenderAttachmentStrip();
    };

    window._ganttQaRenderAttachmentStrip = function() {
        const strip = document.getElementById('gantt-qa-attach-strip');
        if (!strip) return;
        const list = window._ganttQaPendingAttachments || [];
        if (!list.length) { strip.style.display = 'none'; strip.innerHTML = ''; return; }
        strip.style.display = 'flex';
        strip.innerHTML = list.map(function(a, i) {
            return `<span style="display:inline-flex; align-items:center; gap:5px; background:#fff8e6; border:1px solid #ffe08a; color:#7a5210; border-radius:5px; padding:3px 8px; font-size:11px;">
                📎 ${escapeHtml(a.name)}
                <span onclick="window._ganttQaRemoveAttachment(${i})" style="cursor:pointer; font-weight:bold; color:#b03a3a;">✕</span>
            </span>`;
        }).join('');
    };

    // 여러 턴에 걸치는 "여러 턴 draft" 패턴(승인원 표지/BOM 옵션과 동일한 설계) —
    // {stage, materialsSourceNames, bizRegNo, invoiceDate, vendorName, items:[{desc,qty,unitPrice,tempCode}],
    //  projectCode, buyerEmpId, reason, purpose, excelPath, receiver}
    window._ganttQaPoDraft = null;
    window._ganttQaPoRetryDraft = null; // [2026-09-28] 실패 문서 재처리용 임시 draft

    // 🆕 [2026-11-13, 사용자 요청] "SAP 동작을 중간에 멈추는 기능" — 자동 처리 중 사람이 눈치채고
    // 바로 세워야 할 때를 위한 비상정지. ⚠️ 이미 시작된 SAP COM 호출(한 번에 수십 초 걸릴 수
    // 있는 동기 호출) 자체를 중간에 끊지는 못한다 — 다음 "안전한 틈"(엑셀 생성 후, SAP 입력
    // 완료 후·저장 전, 다음 문서로 넘어가기 전)에서 멈춘다. 가장 중요한 틈은 **저장 직전**
    // (`po-sap-confirm-save` 호출 전) — 거기서 멈추면 SAP 화면엔 입력까지 돼 있고 재무적으로
    // 커밋되는 저장은 아직 안 일어난 상태라 안전하게 사람이 이어받을 수 있다.
    window._ganttQaPoAbortRequested = false;
    window._ganttQaPoRequestStop = function () {
        window._ganttQaPoAbortRequested = true;
        const btn = document.getElementById('po-stop-btn');
        if (btn) {
            btn.disabled = true;
            btn.style.opacity = '0.6'; btn.style.cursor = 'default';
            btn.textContent = window._t('⏳ 다음 안전한 지점에서 멈춥니다...', '⏳ Stopping at the next safe point...');
        }
        if (typeof window._ganttQaPoSendBtnSetBusy === 'function') window._ganttQaPoSendBtnSetBusy('stopping');
    };
    window._ganttQaPoStopButtonHtml = function () {
        return '<div style="margin-top:4px;">' +
            '<button id="po-stop-btn" onclick="window._ganttQaPoRequestStop()" style="font-size:11px; padding:5px 12px; border:1px solid #e3a8a8; background:#fdeaea; color:#a83232; border-radius:6px; font-weight:bold; cursor:pointer;">' +
                window._t('🛑 여기서 중지', '🛑 Stop here') +
            '</button> <span style="font-size:10.5px; color:#888;">' +
                window._t('— 저장(SAVE) 직전까지는 안전하게 멈춥니다. 이미 시작된 SAP 동작 1건은 끝까지 진행된 뒤 멈춥니다.', '— safely stops any time before SAVE. One SAP step already in progress will finish first.') +
            '</span></div>';
    };
    // 🆕 [2026-11-13, 사용자 재요청] "전송 버튼이 모래시계로 돌고, 필요하면 그걸로 취소"
    // — 채팅 속 🛑 버튼(위)과 별개로, 입력창 옆 "전송" 버튼 자체도 자동 처리 중엔 모래시계
    // 커서로 바뀌고 눌렀을 때 중지되도록 한다. 두 버튼 다 같은 `_ganttQaPoRequestStop`을
    // 부르므로 어느 쪽을 눌러도 동일하게 멈춘다. `document`가 없는 환경(Node 테스트 하네스)
    // 에서도 안전하도록 버튼을 못 찾으면 조용히 아무것도 안 한다.
    window._ganttQaPoSendBtnSetBusy = function (mode) {
        var btn;
        try { btn = document.getElementById('gantt-qa-send-btn'); } catch (e) { return; }
        if (!btn) return;
        if (mode === 'busy') {
            btn.style.cursor = 'wait';
            btn.style.background = '#fdeaea';
            btn.style.borderColor = '#e3a8a8';
            btn.style.color = '#a83232';
            btn.textContent = window._t('⏳ 중지', '⏳ Stop');
            btn.title = window._t('누르면 다음 안전한 지점에서 멈춥니다', 'Click to stop at the next safe point');
            btn.onclick = function () { window._ganttQaPoRequestStop(); };
        } else if (mode === 'stopping') {
            btn.style.cursor = 'default';
            btn.textContent = window._t('⏳ 멈추는 중...', '⏳ Stopping...');
            btn.title = '';
            btn.onclick = null;
        } else {
            btn.style.cursor = 'pointer';
            btn.style.background = '#e8f4fd';
            btn.style.borderColor = '#a5c8f0';
            btn.style.color = '#1a4f7a';
            btn.textContent = window._t('전송', 'Send');
            btn.title = '';
            btn.onclick = function () { window.sendGanttQaMessage(); };
        }
    };
    // `e._poAborted`가 있는 예외만 "사람이 중지함"으로 구분 — 일반 SAP 오류와 섞이면 안 됨
    // (일반 오류는 재처리 제안으로, 중지는 전체를 멈추고 조용히 끝내야 하므로).
    // `stage`는 "어디까지 진행된 상태에서 멈췄는지"를 안내 문구에 싣기 위함.
    window._ganttQaPoCheckAbort = function (stage) {
        if (window._ganttQaPoAbortRequested) {
            const e = new Error(window._t('사용자가 중지를 요청했습니다.', 'User requested a stop.'));
            e._poAborted = true;
            e._poAbortedStage = stage || '';
            throw e;
        }
    };

    window._ganttQaPoOptionsTableText = function() {
        const tempLines = window._PO_TEMP_CODE_TABLE.map(function(r) { return `${r.code} ${r.desc}`; }).join('\n');
        const purposeLines = window._PO_PURPOSE_TABLE.map(function(r) { return `${r.code} ${r.desc}`; }).join('\n');
        return { tempLines, purposeLines };
    };

    // 🔽 [2026-09-16 신규, 사용자 요청] AI 문답이 정해진 목록(객관식) 중에서 고르게 하는 질문은
    // 자유 텍스트 입력 대신 드롭다운으로 물어본다 — 표를 채팅에 길게 나열하고 코드/문구를
    // 정확히 타이핑해야 했던 기존 방식은 오타·형식 실수(예: "P1"을 "P01"로 인식 못함) 위험이
    // 있었다. "구매오더 요청"의 목적(P01~P05)/임시코드(900101~900501) 선택부터 적용 —
    // 앞으로 새 객관식 질문을 추가할 때도 이 헬퍼를 재사용할 것(CLAUDE.md "🔽 AI 문답
    // 객관식 질문" 절 참고). **선택값을 처리하는 새 로직을 따로 만들지 않는다** — 드롭다운은
    // 순전히 입력 방식만 바꾸는 것이고, 선택하면 사람이 타이핑했을 법한 문자열을 합성해
    // 입력창에 넣고 기존 sendGanttQaMessage()를 그대로 호출한다 — 그러면 그 문자열을 해석
    // 하는 기존 단계별 파서(코드 정규화/유효성 검사 등)가 아무 수정 없이 그대로 처리한다.
    window._ganttQaPendingChoiceDropdown = null; // {id, multi, options:[{value,label}], items?:[{label}], buildAnswerText(selections)}

    window._ganttQaRenderChoiceDropdownHtml = function(draft) {
        const _en = window._currentLang === 'en';
        const opts = (draft.options || []).map(function(o) { return `<option value="${escapeHtml(o.value)}">${escapeHtml(o.label)}</option>`; }).join('');

        // 🆕 [2026-09-29] 품목별 행 레이아웃: 행=자재, 열=전개방식|단가표시|부품위치|레이아웃|기준환율
        if (draft.perMaterial) {
            const mats = draft.materials || [];
            const tdSt2 = 'font-size:11px; padding:5px 6px; border:1px solid #dee2e6; vertical-align:middle;';
            const thSt = tdSt2 + ' font-weight:600; color:#555; background:#e9ecef; text-align:center; white-space:nowrap;';
            // 💾 마지막에 쓴 옵션을 미리 선택 — 매번 다시 고르지 않아도 "선택 완료"만 누르면 된다.
            const _prev = window._bomOptsLoad ? window._bomOptsLoad() : {};
            const _prevLayout = (_prev.layout || {})[draft.isSingle ? 'single' : 'multi'] || '';
            const _sel = function(v, cur) { return v === cur ? ' selected' : ''; };
            const layoutOptHtml = '<option value="">' + (_en ? '(default)' : '(기본값)') + '</option>'
                + (draft.layoutOptions || []).map(function(o) { return '<option value="' + escapeHtml(o.value) + '"' + _sel(o.value, _prevLayout) + '>' + escapeHtml(o.label) + '</option>'; }).join('');
            const explOpts = '<option value="">' + (_en ? '(choose)' : '(선택)') + '</option>'
                + '<option value="single"' + _sel('single', _prev.expl) + '>' + (_en ? 'Single' : '단일 레벨') + '</option>'
                + '<option value="multi"' + _sel('multi', _prev.expl) + '>' + (_en ? 'Multi' : '다중 레벨') + '</option>';
            const ynOptsFor = function(cur) {
                return '<option value="">' + (_en ? '(choose)' : '(선택)') + '</option>'
                    + '<option value="yes"' + _sel('yes', cur) + '>' + (_en ? 'Yes' : '예') + '</option>'
                    + '<option value="no"' + _sel('no', cur) + '>' + (_en ? 'No' : '아니오') + '</option>';
            };
            const priceOpts = ynOptsFor(_prev.price);
            const locOpts = ynOptsFor(_prev.loc);
            const rateVal = escapeHtml(String(_prev.rate || (window._fxRate ? Math.round(window._fxRate()) : '1360')));
            const did = escapeHtml(draft.id);
            // 자동완성 헬퍼: 1행 변경 시 나머지 행에 복사
            window['_bomFill_' + draft.id] = function(field) {
                var src = document.getElementById('qabc-' + field + '-' + draft.id + '-0');
                if (!src) return;
                for (var k = 1; k < mats.length; k++) {
                    var dst = document.getElementById('qabc-' + field + '-' + draft.id + '-' + k);
                    if (dst) dst.value = src.value;
                }
            };
            const rows = mats.map(function(mat, i) {
                const bg = i % 2 === 0 ? '#fff' : '#f9fafb';
                const i0 = i === 0;
                const autoFill = i0 ? ' onchange="window[\'_bomFill_' + did + '\'](this.dataset.f)"' : '';
                return `<tr style="background:${bg};">
                    <td style="${tdSt2} color:#444; font-weight:bold; white-space:nowrap;">${escapeHtml(mat)}</td>
                    <td style="${tdSt2}"><select id="qabc-expl-${did}-${i}" data-f="expl"${autoFill} style="width:100%;font-size:11px;padding:2px 4px;border:1px solid #ccc;border-radius:3px;">${explOpts}</select></td>
                    <td style="${tdSt2}"><select id="qabc-price-${did}-${i}" data-f="price"${autoFill} style="width:100%;font-size:11px;padding:2px 4px;border:1px solid #ccc;border-radius:3px;">${priceOpts}</select></td>
                    <td style="${tdSt2}"><select id="qabc-loc-${did}-${i}" data-f="loc"${autoFill} style="width:100%;font-size:11px;padding:2px 4px;border:1px solid #ccc;border-radius:3px;">${locOpts}</select></td>
                    <td style="${tdSt2}"><select id="qabc-layout-${did}-${i}" data-f="layout"${autoFill} style="width:100%;font-size:11px;padding:2px 4px;border:1px solid #ccc;border-radius:3px;">${layoutOptHtml}</select></td>
                    <td style="${tdSt2}"><input type="number" id="qabc-rate-${did}-${i}" value="${rateVal}" min="1" step="1"${i0 ? ' onchange="window[\'_bomFill_' + did + '\'](this.dataset.f)"' : ''} data-f="rate" style="width:72px;font-size:11px;padding:2px 4px;border:1px solid #ccc;border-radius:3px;"></td>
                </tr>`;
            }).join('');
            const titleHtml = draft.title ? `<div style="font-size:12px; font-weight:bold; color:#333; margin-bottom:8px;">${escapeHtml(draft.title)}</div>` : '';
            const hint = mats.length > 1 ? `<div style="font-size:10.5px;color:#888;margin-bottom:6px;">${_en ? '✏️ Editing row 1 auto-fills the rest' : '✏️ 1행 입력 시 나머지 자동완성'}</div>` : '';
            return `<div style="background:#f8f9fa; border:1px solid #dee2e6; border-radius:8px; padding:12px; margin-top:6px;">
                ${titleHtml}${hint}
                <div style="overflow-x:auto;">
                    <table style="width:100%; border-collapse:collapse; table-layout:auto;">
                        <thead><tr style="background:#e9ecef;">
                            <th style="${thSt}">${_en ? 'Material' : '자재번호'}</th>
                            <th style="${thSt}">${_en ? 'Explosion' : '전개방식'}</th>
                            <th style="${thSt}">${_en ? 'Price' : '단가표시'}</th>
                            <th style="${thSt}">${_en ? 'Location' : '부품위치'}</th>
                            <th style="${thSt}">${_en ? 'Layout' : '레이아웃'}</th>
                            <th style="${thSt}">${_en ? 'Rate(KRW/USD)' : '기준환율'}</th>
                        </tr></thead>
                        <tbody>${rows}</tbody>
                    </table>
                </div>
                <div style="display:flex; justify-content:flex-end; margin-top:8px;">
                    <button onclick="window._ganttQaSubmitChoiceDropdown('${did}')" style="font-size:11.5px; padding:5px 14px; border:1px solid #a8dab8; background:#e6f6ea; color:#1f7a3d; border-radius:6px; font-weight:bold; cursor:pointer;">${_en ? '✅ Confirm' : '✅ 선택 완료'}</button>
                </div>
            </div>`;
        }

        if (draft.multi) {
            // 💡 [2026-09-16 확장] 항목마다 선택지가 다른 경우(예: BOM 옵션)를 지원.
            // [2026-09-29 UI 업그레이드] 카드+테이블 레이아웃으로 변경 — 승인원/발주서 폼과 동일한 스타일.
            const tdSt = 'font-size:11.5px; padding:6px 8px; border:1px solid #dee2e6; vertical-align:middle;';
            const rows = draft.items.map(function(it, i) {
                const rowOpts = (it.options ? it.options.map(function(o) { return `<option value="${escapeHtml(o.value)}">${escapeHtml(o.label)}</option>`; }).join('') : opts);
                const bg = i % 2 === 0 ? '#fff' : '#f9fafb';
                return `<tr style="background:${bg};">
                    <td style="${tdSt} color:#444;">${escapeHtml(it.label)}</td>
                    <td style="${tdSt}">
                        <select id="qa-choice-${draft.id}-${i}" style="width:100%; font-size:11.5px; padding:3px 6px; border:1px solid #ccc; border-radius:4px; box-sizing:border-box; background:#fff;">
                            <option value="">${_en ? '(choose)' : '(선택)'}</option>
                            ${rowOpts}
                        </select>
                    </td>
                </tr>`;
            }).join('');
            const titleHtml = draft.title ? `<div style="font-size:12px; font-weight:bold; color:#333; margin-bottom:8px;">${escapeHtml(draft.title)}</div>` : '';
            return `<div style="background:#f8f9fa; border:1px solid #dee2e6; border-radius:8px; padding:12px; margin-top:6px;">
                ${titleHtml}
                <div style="overflow-x:auto;">
                    <table style="width:100%; border-collapse:collapse; table-layout:fixed;">
                        <colgroup><col style="width:55%"><col style="width:45%"></colgroup>
                        <thead><tr style="background:#e9ecef;">
                            <th style="${tdSt} font-weight:600; color:#555; text-align:center;">${_en ? 'Option' : '항목'}</th>
                            <th style="${tdSt} font-weight:600; color:#555; text-align:center;">${_en ? 'Value' : '선택'}</th>
                        </tr></thead>
                        <tbody>${rows}</tbody>
                    </table>
                </div>
                <div style="display:flex; justify-content:flex-end; margin-top:8px;">
                    <button onclick="window._ganttQaSubmitChoiceDropdown('${draft.id}')" style="font-size:11.5px; padding:5px 14px; border:1px solid #a8dab8; background:#e6f6ea; color:#1f7a3d; border-radius:6px; font-weight:bold; cursor:pointer;">${_en ? '✅ Confirm' : '✅ 선택 완료'}</button>
                </div>
            </div>`;
        }
        // 📋 [2026-10-02] 체크박스 다중선택 모드 (문서 종류 선택 등)
        if (draft.checkboxMulti) {
            const did = escapeHtml(draft.id);
            const cbxClass = 'qa-cbx-' + did;
            const allId = 'qa-checkall-' + did;
            const checkAllJs = "document.querySelectorAll('." + cbxClass + "').forEach(function(c){c.checked=this.checked;})";
            const cbItems = (draft.options || []).map(function(o) {
                return '<label style="display:flex;align-items:center;gap:6px;padding:4px 6px;cursor:pointer;border-radius:4px;" onmouseover="this.style.background=\'#f0f0f0\'" onmouseout="this.style.background=\'\'">'
                    + '<input type="checkbox" class="' + cbxClass + '" value="' + escapeHtml(o.value) + '" style="cursor:pointer;width:14px;height:14px;">'
                    + '<span style="font-size:12px;">' + escapeHtml(o.label) + '</span>'
                    + '</label>';
            }).join('');
            return '<div style="background:#f8f9fa;border:1px solid #dee2e6;border-radius:8px;padding:10px;margin-top:6px;min-width:180px;">'
                + '<label style="display:flex;align-items:center;gap:6px;padding:4px 6px;border-bottom:1px solid #dee2e6;margin-bottom:4px;cursor:pointer;font-weight:600;font-size:12px;">'
                +   '<input type="checkbox" id="' + allId + '" onchange="' + checkAllJs + '" style="cursor:pointer;width:14px;height:14px;">'
                +   (_en ? '✔ Select all' : '✔ 전체 선택')
                + '</label>'
                + cbItems
                + '<div style="display:flex;justify-content:flex-end;margin-top:8px;">'
                +   '<button onclick="window._ganttQaSubmitChoiceDropdown(\'' + did + '\')" style="font-size:11.5px;padding:5px 14px;border:1px solid #a8dab8;background:#e6f6ea;color:#1f7a3d;border-radius:6px;font-weight:bold;cursor:pointer;">'
                +   (_en ? '✅ Confirm' : '✅ 선택 완료')
                +   '</button>'
                + '</div>'
                + '</div>';
        }
        return `<div style="margin-top:6px;">
            <select id="qa-choice-${draft.id}-0" onchange="window._ganttQaSubmitChoiceDropdown('${draft.id}')" style="font-size:11.5px; padding:5px 8px; border:1px solid #ccc; border-radius:6px; width:100%;">
                <option value="">${_en ? '(choose one)' : '(선택해주세요)'}</option>
                ${opts}
            </select>
        </div>`;
    };

    window._ganttQaSubmitChoiceDropdown = function(id) {
        const draft = window._ganttQaPendingChoiceDropdown;
        if (!draft || draft.id !== id) return;
        // 🆕 [2026-09-29] 품목별 행 모드
        if (draft.perMaterial) {
            const mats = draft.materials || [];
            const perMatSels = mats.map(function(mat, i) {
                const g = function(field) { const el = document.getElementById('qabc-' + field + '-' + id + '-' + i); return el ? el.value : ''; };
                return { explosion: g('expl'), showPrice: g('price'), showLocation: g('loc'), layout: g('layout'), exchangeRate: g('rate') };
            });
            if (!perMatSels[0] || (!perMatSels[0].explosion && !perMatSels[0].showPrice)) return;
            const answerText = draft.buildAnswerText(perMatSels);
            if (!answerText) return;
            if (window._bomOptsSave) window._bomOptsSave(perMatSels[0], draft.isSingle);
            window._ganttQaPendingChoiceDropdown = null;
            const input = document.getElementById('gantt-qa-input');
            if (!input) return;
            input.value = answerText;
            window.sendGanttQaMessage();
            return;
        }
        // 📋 [2026-10-02] 체크박스 다중선택 수집
        if (draft.checkboxMulti) {
            const checked = Array.prototype.slice.call(document.querySelectorAll('.qa-cbx-' + id + ':checked')).map(function(c) { return c.value; });
            if (!checked.length) return;
            const answerText = draft.buildAnswerText(checked);
            if (!answerText) return;
            window._ganttQaPendingChoiceDropdown = null;
            const input2 = document.getElementById('gantt-qa-input');
            if (!input2) return;
            input2.value = answerText;
            window.sendGanttQaMessage();
            return;
        }
        const count = draft.multi ? draft.items.length : 1;
        const selections = [];
        for (let i = 0; i < count; i++) {
            const sel = document.getElementById(`qa-choice-${id}-${i}`);
            selections.push(sel ? sel.value : '');
        }
        if (selections.every(function(v) { return !v; })) return; // 아무 것도 안 고르면 무시
        const answerText = draft.buildAnswerText(selections);
        if (!answerText) return;
        window._ganttQaPendingChoiceDropdown = null;
        const input = document.getElementById('gantt-qa-input');
        if (!input) return;
        input.value = answerText;
        window.sendGanttQaMessage();
    };

    // ✅ [2026-09-16 신규, 사용자 요청] "확인/저장해줘/보내줘/취소"처럼 정해진 표가 아니라 그때
    // 그때 다른 짧은 확인성 답변(1~3개)을 기대하는 질문은 드롭다운(위 선택지 헬퍼, 표가 있는
    // 객관식용)이 아니라 **메일/공지/알람 초안이 이미 쓰고 있던 "이대로 보내기/취소" 버튼과
    // 완전히 같은 스타일**의 클릭 버튼으로 답할 수 있게 한다 — 사용자가 "확인, 저장해줘,
    // 보내줘, 기타... 클릭해서 대답하는 방식으로 해달라"고 요청, PO 품목 확인 단계("확인"
    // 이라고 답해주세요)를 구체적 예시로 듦. 메일 초안 등은 이미 이 버튼 패턴이 있었지만
    // SAP/구매오더 쪽의 "짧은 문구로 답해달라"는 질문들엔 아직 없었다(CLAUDE.md "⚡ AI 문답
    // 확인성 질문" 절 참고). **선택값을 처리하는 새 로직을 따로 만들지 않는다** — 버튼을
    // 누르면 그 버튼의 문구를 그대로 입력창에 채우고 기존 sendGanttQaMessage()를 호출할
    // 뿐이라, 타이핑으로 같은 문구를 직접 쳐서 보내는 것과 100% 동일하게 처리된다(기존
    // 단계별 파서/AI 판단 로직 무수정). 자유 텍스트 입력은 버튼과 무관하게 항상 그대로
    // 가능(정정 등 표에 없는 답이 필요한 경우를 위해).
    window._ganttQaPendingConfirmButtons = null; // {id, buttons:[{label, value, style:'confirm'|'cancel'|'neutral'}]}

    window._ganttQaRenderConfirmButtonsHtml = function(draft) {
        const btns = draft.buttons.map(function(b) {
            const isConfirm = b.style === 'confirm';
            const isCancel = b.style === 'cancel';
            const isSap = b.style === 'sap'; // SAP 관련 — SAP 말풍선과 같은 핑크 계열
            const bg = isConfirm ? '#e6f6ea' : (isCancel ? '#f8f9fa' : (isSap ? '#fff1f0' : '#e7f3ff'));
            const border = isConfirm ? '#a8dab8' : (isCancel ? '#ccc' : (isSap ? '#eea59f' : '#a5c8f0'));
            const color = isConfirm ? '#1f7a3d' : (isCancel ? '#555' : (isSap ? '#a8322a' : '#1971c2'));
            const hoverBg = isConfirm ? '#c9ecd3' : (isCancel ? '#e9ecef' : (isSap ? '#fde3e1' : '#d3e8fd'));
            const hoverBorder = isConfirm ? '#7cc494' : (isCancel ? '#ccc' : (isSap ? '#e08880' : '#7cb3ea'));
            return `<button onclick="window._ganttQaSubmitConfirmButton('${draft.id}', '${escapeHtml(b.value).replace(/'/g, "\\'")}')" onmouseover="this.style.background='${hoverBg}'; this.style.borderColor='${hoverBorder}';" onmouseout="this.style.background='${bg}'; this.style.borderColor='${border}';" style="font-size:11.5px; padding:5px 12px; border:1px solid ${border}; background:${bg}; color:${color}; border-radius:6px; font-weight:${isConfirm ? 'bold' : 'normal'}; cursor:pointer; transition:background .15s, border-color .15s;">${escapeHtml(b.label)}</button>`;
        }).join('');
        // 💡 [2026-10-15] 버튼이 많으면(자재 선택 칩처럼 10개 이상) 오른쪽 정렬은 줄마다 시작점이
        //    들쭉날쭉해 읽기 나쁘다 — 4개 이상이면 왼쪽 맞춤으로 흘려서 2줄 이상으로 보이게 한다.
        //    "확인/취소"처럼 2~3개짜리 확인창은 기존대로 오른쪽 정렬(대화상자 관례)을 유지.
        const _justify = draft.buttons.length >= 4 ? 'flex-start' : 'flex-end';
        return `<div style="display:flex; justify-content:${_justify}; gap:6px; margin-top:6px; flex-wrap:wrap;">${btns}</div>`;
    };

    window._ganttQaSubmitConfirmButton = function(id, value) {
        const draft = window._ganttQaPendingConfirmButtons;
        if (!draft || draft.id !== id) return;
        // persistent 버튼은 클릭 후에도 사라지지 않음 — 마음이 바뀌어 다른 선택 가능
        if (!draft.persistent) window._ganttQaPendingConfirmButtons = null;
        const input = document.getElementById('gantt-qa-input');
        if (!input) return;
        input.value = value;
        window.sendGanttQaMessage();
    };

    // 호출부 공용 헬퍼 — text와 buttons를 넘기면 draft 등록 + choiceDropdown과 동일한 패턴으로
    // 히스토리에 confirmButtonsId를 실어 푸시까지 한 번에 처리(호출부가 매번 id를 직접 만들
    // 필요 없게).
    // opts.persistent: true 이면 클릭 후에도 버튼이 사라지지 않음(BOM 보기 전환 등 재사용 가능 선택지)
    window._ganttQaShowConfirmButtons = function(text, buttons, opts) {
        const id = 'qa-confirm-' + Date.now();
        window._ganttQaPendingConfirmButtons = { id: id, buttons: buttons, persistent: !!(opts && opts.persistent) };
        window._ganttQaHistory.push({ role: 'ai', confirmButtonsId: id, text: text });
    };

    // ── 🔗 [2026-10-28] 목록형 도구 결과 → 행 클릭 표 (SAP 자재 조회 표와 같은 패턴) ──────
    //  모양은 js/33 `renderMatRows`를 참고했고, "어떤 도구가 이 표를 쓰는지/행마다 뭘 보여줄지"
    //  는 js/40 `QA_ROW_CHIP_KINDS`/`QA_ROW_CHIPS`(데이터) — 여기는 그 데이터를 그대로
    //  그린다. 행 클릭 → `_ganttQaShowConfirmButtons`로 그 행 전용 칩 메뉴를 띄우는 것까지
    //  기존 공용 경로를 그대로 쓴다(새 UI 패턴을 만들지 않는다).
    window._qaRowChipStore = {};
    window._qaBuildRowChipTable = function (kind, rows) {
        const cfg = (window.QA_ROW_CHIP_KINDS || {})[kind];
        if (!cfg || !rows || !rows.length) return '';
        const esc = function (v) { return (v == null ? '' : String(v)).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); };
        const tableId = 'qarows_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6);
        window._qaRowChipStore[tableId] = rows;
        const thS = 'box-sizing:border-box; padding:4px 7px; text-align:center; border-bottom:1px solid #cdd7e3; white-space:nowrap; position:sticky; top:0; background:#eef3fa;';
        // ⚠️ 너비를 주려면 `table-layout:fixed` 가 **반드시** 같이 있어야 한다 —
        //    없으면 브라우저가 내용에 맞춰 열을 다시 벌려 nowrap 글자가 옆 칸을 덮는다
        //    (알람 도표에서 먼저 겪은 것과 같은 함정, docs/handoff-zmm009-table-alarm-ui.md).
        //    너비는 js/40 `QA_ROW_CHIP_KINDS[].cols[].w`(데이터) — 안 적은 열이 남는 폭을 먹는다.
        const tdS = 'box-sizing:border-box; padding:4px 7px; border-bottom:1px solid #eef0f3; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;';
        const hasW = cfg.cols.some(function (c) { return c.w; });
        // 🔢 [2026-11-18 사용자 요청 "정보를 보여줄 때 NO 링을 꼭 해주면"] 모든 칩 표가 **공통으로**
        //    NO. 열을 맨 앞에 받는다 — 각 kind 의 `cols` 데이터에 매번 추가하지 않고 여기 한 곳에서
        //    붙인다(새 kind 를 추가해도 자동으로 번호가 붙는다). 이 번호(1부터)는 `_qaRowChipStore`
        //    배열의 인덱스+1과 같아서, 사람이 "5번"이라고 말했을 때 가리키는 것과 화면 숫자가
        //    항상 일치한다(아래 `_ganttQaResolveTurnRowRef` 가 바로 이 인덱스를 쓴다).
        const noColW = '30px';
        let html = '<div style="font-size:11px;color:#5577aa;margin-bottom:4px;">💡 '
            + window._t('행을 클릭하면 할 수 있는 작업이 나옵니다 · 번호로도 가리킬 수 있습니다(예: "5번 ~해줘")',
                         'Click a row to see what you can do · you can also refer to it by number (e.g. "do #5")') + '</div>'
            + '<div class="qa-chip-table" data-qa-table-id="' + esc(tableId) + '" data-qa-kind="' + esc(kind) + '" style="max-height:260px; overflow:auto; border:1px solid #dde4ec; border-radius:5px;">'
            + '<table style="border-collapse:collapse; font-size:12px; width:100%; table-layout:fixed;">'
            + '<colgroup><col style="width:' + noColW + ';">' + cfg.cols.map(function (c) {
                return '<col' + (c.w ? ' style="width:' + esc(c.w) + ';"' : '') + '>';
            }).join('') + '</colgroup>'
            + '<thead><tr>'
            + '<th style="' + thS + ' text-align:center;">' + esc(window._t('NO', 'NO')) + '</th>'
            //  🌐 머리글은 **함수도 받는다** — 카탈로그는 로드 때 한 번 만들어지므로 거기서
            //     `_t(...)`를 부르면 그때 언어로 **굳는다**. 함수로 적으면 그릴 때마다 정해진다.
            + cfg.cols.map(function (c) {
                return '<th style="' + thS + '">' + esc(typeof c.label === 'function' ? c.label() : c.label) + '</th>';
            }).join('')
            + '</tr></thead><tbody>';
        rows.forEach(function (r, i) {
            const bg = i % 2 === 0 ? '#fff' : '#f7f9fc';
            html += '<tr style="background:' + bg + '; cursor:pointer;" '
                + 'onclick="window._qaRowChipClick(\'' + kind + '\',\'' + tableId + '\',' + i + ')" '
                + 'onmouseover="this.style.background=\'#d4eaf8\'" onmouseout="this.style.background=\'' + bg + '\'">'
                + '<td style="' + tdS + ' text-align:center; color:#8aa; font-weight:bold;">' + (i + 1) + '</td>'
                + cfg.cols.map(function (c) {
                    const v = c.get(r) || '';
                    const tip = c.title ? (c.title(r) || v) : v;
                    return '<td style="' + tdS + '" title="' + esc(tip) + '">' + esc(v) + '</td>';
                }).join('')
                + '</tr>';
        });
        html += '</tbody></table></div>';
        return window._maskCardNo(html);   // 💳 목록 표의 미리보기 글에 카드번호가 그대로 나왔다(2026-12-31)
    };

    /**
     * 🔢 [2026-11-18 사용자 요청] "A8 대화 5번 문서로 ~해줘" 같은 턴+행 참조를 실제 내용으로
     * 풀어서 문장 앞에 붙인다 — 지어내지 않고, 못 찾으면 되묻는다(아래 정책).
     *
     * 턴 참조: `A8`/`Q8`/`8번 답변`/`8번 질문`/`8번 대화` → 그 정확한 `_aIdx`/`_qIdx` 말풍선
     *          하나(`_renderGanttQaMessages`가 매 렌더마다 매기는 번호, `window._ganttQaMsgKeyIndexMap`).
     * 행 참조:  `5번`/`5번째` → 번호 매긴 칩 표(`_qaBuildRowChipTable`)의 그 줄(1부터).
     *
     * 정책(모호하면 되묻는다 — 추측하지 않는다):
     *  - 턴 참조가 가리키는 말풍선 자체에 번호 매긴 표가 없으면, 사용자 메시지가 나오기 전까지
     *    **바로 다음 AI 말풍선들**(최대 5개)에서 처음 찾은 표를 쓴다 — 도구 결과 표는 설명
     *    말풍선 바로 뒤에 **별도** 말풍선으로 붙는 경우가 많기 때문이다(`_qaAttachRowChips`).
     *  - 턴 참조 없이 행 번호만 있으면 지금까지 보여준 표 중 **가장 최근 것**을 쓴다.
     *  - 행 번호가 그 표의 행 수를 벗어나거나, 표를 끝내 못 찾으면 되묻는다.
     *  - 턴 참조만 있고 행 번호가 없으면(예: "A8 내용 다시 보여줘") 참조를 안 건드리고 그대로
     *    돌려보낸다(null) — 이 함수는 "행을 구체적인 글로 바꾸는" 것만 한다.
     */
    window._ganttQaResolveTurnRowRef = function (question) {
        const text = String(question || '');
        // [2026-12-28 실측] 메일 제목의 "Q3/Q4"(분기)를 앞 대화 번호로 읽어 답장 초안이 "Q3 대화를 찾지 못했습니다" 로 끝났다
        if (/\bQ[1-4]\s*(\/|~|-|,|&|분기|QBR|실적|매출)/i.test(text) || /["“][^"”\n]*\b[AQ]\s?\d{1,3}\b[^"”\n]*["”]/i.test(text)) return null;
        const turnM = text.match(/\b([AQ])\s?(\d{1,3})\b(?:\s*번)?(?:\s*(?:대화|답변|질문))?/i)
                   || text.match(/(\d{1,3})\s*번(?:째)?\s*(답변|대화|질문)/);
        let turnKey = null, turnSpan = null;
        if (turnM) {
            if (/^[AQ]$/i.test(turnM[1])) { turnKey = turnM[1].toUpperCase() + (+turnM[2]); }
            else { turnKey = (turnM[2] === '질문' ? 'Q' : 'A') + (+turnM[1]); }
            turnSpan = turnM[0];
        }
        const rest = turnSpan ? text.replace(turnSpan, ' ') : text;
        const rowM = rest.match(/(\d{1,3})\s*번(?:째)?/);
        if (!turnSpan && !rowM) return null;   // 참조 패턴 자체가 없음 — 평소대로 흘려보낸다

        const map = window._ganttQaMsgKeyIndexMap || {};
        const hist = window._ganttQaHistory || [];
        function tableIdIn(msg) {
            if (!msg || !msg.rawHtml || !msg.text) return null;
            const m = msg.text.match(/data-qa-table-id="([^"]+)"/);
            return m ? m[1] : null;
        }

        let startIdx = null;
        if (turnKey) {
            if (!(turnKey in map)) {
                return { found: false, message: '⚠️ ' + window._t(turnKey + ' 대화를 찾지 못했습니다 — 지금 대화에 그 번호가 없습니다.',
                                                                    'Could not find ' + turnKey + ' — no such turn in this conversation.') };
            }
            startIdx = map[turnKey];
        }

        if (!rowM) return null;   // 턴 참조만 있고 행 번호가 없으면 건드리지 않는다
        const rowNo = +rowM[1];

        let tableId = null;
        if (startIdx != null) {
            tableId = tableIdIn(hist[startIdx]);
            for (let i = startIdx + 1; !tableId && i < hist.length && i <= startIdx + 5; i++) {
                if (hist[i].role === 'user') break;
                tableId = tableIdIn(hist[i]);
            }
            if (!tableId) {
                return { found: false, message: '⚠️ ' + window._t(turnKey + ' 답변에는 번호 매긴 목록이 없습니다.',
                                                                    'No numbered list found in ' + turnKey + '.') };
            }
        } else {
            for (let j = hist.length - 1; j >= 0 && !tableId; j--) tableId = tableIdIn(hist[j]);
            // 표가 아니라 글 목록(번호·점)으로 답한 뒤면 AI 가 앞 답을 보고 알아듣는다 — "목록이 없다" 고 막지 않는다(2026-12-28 실측)
            if (!tableId && hist.filter(function (m) { return m && m.role !== 'user' && !m.pending && !m.error; }).slice(-3).some(function (m) { return /\|\s*번호\s*\|/.test(String(m.text || '')) /* 번호 칸이 있는 글 표 */ || (String(m.text || '').match(/^\s{0,1}(\d{1,2}[.)]|[-*•])\s+\S/gm) || []).length >= 2; })) return null;
            if (!tableId) {
                return { found: false, message: '⚠️ ' + window._t('아직 번호 매긴 목록을 보여드린 적이 없습니다.',
                                                                    'No numbered list has been shown yet.') };
            }
        }

        const rows = (window._qaRowChipStore || {})[tableId];
        if (!rows || !rows.length) {
            return { found: false, message: '⚠️ ' + window._t('그 목록을 더 이상 찾을 수 없습니다 — 다시 조회해 주세요.',
                                                                'That list is no longer available — please look it up again.') };
        }
        if (rowNo < 1 || rowNo > rows.length) {
            return { found: false, message: '⚠️ ' + window._t(rowNo + '번은 그 목록(' + rows.length + '건)에 없습니다.',
                                                                '#' + rowNo + ' is out of range for that list (' + rows.length + ' item(s)).') };
        }
        const row = rows[rowNo - 1];

        let kind = null;
        for (let k = 0; k < hist.length && !kind; k++) {
            const h = hist[k];
            if (h && h.rawHtml && h.text && h.text.indexOf('data-qa-table-id="' + tableId + '"') !== -1) {
                const km = h.text.match(/data-qa-kind="([^"]+)"/);
                if (km) kind = km[1];
            }
        }
        const cfg = kind ? (window.QA_ROW_CHIP_KINDS || {})[kind] : null;
        const desc = (cfg && cfg.describe) ? cfg.describe(row)
            : (cfg && cfg.header) ? String(cfg.header(row)).replace(/\s*[—–-]\s*(무엇을 할까요\?|What would you like to do\?)\s*$/, '')
            : rowNo + '번 행';

        let stripped = text.replace(rowM[0], ' ');
        if (turnSpan) stripped = stripped.replace(turnSpan, ' ');
        stripped = stripped.replace(/\s+/g, ' ').trim();
        return { found: true, rewritten: ('[참조: ' + desc + '] ' + stripped).trim(), row: row, kind: kind };
    };
    // 도구 루프 결과(calls)에서 "표로 보여줄 것"만 골라 말풍선으로 덧붙인다.
    // ⚠️ [2026-10-29] `calls` 에 `rows` 가 실려 있어야 한다 — js/40 이 표를 쓰는 도구일 때만
    //    같이 실어 보낸다. 예전엔 요약만 담겨 있어 이 표가 **한 번도 안 그려졌다**(실사용 제보).
    window._qaAttachRowChips = function (calls) {
        var out = 0;
        (calls || []).forEach(function (c) {
            if (!c || !c.ok || !Array.isArray(c.rows) || !c.rows.length) return;
            var cfg = (window.QA_ROW_CHIPS || {})[c.id];
            if (!cfg || !window._qaBuildRowChipTable) return;
            // [2026-12-28 실측] 그룹웨어가 쪽마다 같은 메일을 돌려줘 4통이 40줄로 나왔다 — 똑같은 줄은 하나만
            var seenR = {}; c.rows = c.rows.filter(function (r) { var k; try { k = cfg.kind === 'gwmail' ? [r.at, r.from, r.subject].join('|') : JSON.stringify(r); } catch (eK) { return true; } if (seenR[k]) return false; seenR[k] = 1; return true; });
            var html = window._qaBuildRowChipTable(cfg.kind, c.rows);
            if (!html) return;
            // [2026-12-30] 답은 여섯 줄인데 아래 표가 마흔 줄이라 답을 찾아 올라가야 했다 — 긴 표는 접어 둔다(번호로 가리키기는 그대로)
            if (c.rows.length > 8) html = '<details style="margin-top:4px;"><summary style="cursor:pointer; color:var(--ui-accent, #00707d); font-size:12px;">📋 ' + window._t('찾아본 ' + c.rows.length + '건 표 펼치기', 'Show the ' + c.rows.length + ' rows I looked at') + '</summary>' + html + '</details>';
            window._ganttQaHistory.push({ role: 'ai', rawHtml: true, text: html });
            out++;
        });
        return out;
    };

    // 📧 [2026-11-02] 메일 목록을 **행 클릭 칩 표**로 말풍선에 넣는다 — 결정론 블록(아래 메일
    //    조회)과 칩의 "이 보낸이 메일" 두 경로가 **같은 함수**를 쓴다(표를 두 번 만들지 않는다).
    //  ⚠️ 칩 표는 rawHtml 이라 그대로는 텔레그램으로 못 보낸다 — 같은 내용을 마크다운으로도
    //     담아 `tgText` 에 둔다("텔레그램으로 보내줘"가 이걸 집어 간다). 안 두면 사람이 보는
    //     것과 보내지는 것이 달라진다(HTML 태그가 글자로 나간다).
    window._qaMailMarkdownTable = function (mails) {
        var rows = (mails || []).map(function (m) {
            return '| ' + String(m.at || '').slice(5, 16).replace('T', ' ')
                 + ' | ' + String(m.from || '').split('|').join('/').slice(0, 24)
                 + ' | ' + String(m.subject || '').split('|').join('/')
                 + ' | ' + (m.seen ? '' : '●') + ' |';
        }).join('\n');
        return '| ' + window._t('시각', 'When') + ' | ' + window._t('보낸이', 'From')
             + ' | ' + window._t('제목', 'Subject') + ' | ' + window._t('안읽음', 'New') + ' |\n'
             + '|---|---|---|---|\n' + rows;
    };
    // 📨 [2026-12-23 사용자 지적 "나열식 도표만 — 사람이 많은 양의 정보를 봐야 한다면 AI 사용이 의미 없다"]
    //    ① 같은 메일(시각·보낸이·제목)이 여러 줄로 나오던 것(실측 5줄 모두 같은 메일)을 한 줄로
    //    ② 메일이 많으면(QA_MAIL_LIST.foldOver 통 넘게) 제목(Re:·Fw: 뗀 것)으로 묶어 '무슨 이야기가 몇 통 오갔고 마지막이 누구·언제' 를 위에 먼저 적고,
    //       긴 표는 접어 둔다(펼쳐서 볼 수 있음, 번호로 가리키기도 그대로). AI 0회.
    window.QA_MAIL_LIST = window.QA_MAIL_LIST || { foldOver: 12, topThreads: 6 };
    window._qaMailSubjKey = function (sj) { var t = String(sj || ''), p; do { p = t; t = t.replace(/^\s*(re|fw|fwd|e|회신|답장|전달|回复|转发)\s*[:：]\s*/i, '').replace(/^\s*\[(내부|외부)\]\s*/, ''); } while (t !== p); return t.replace(/\s+/g, ' ').trim(); };
    window._qaMailPushTable = function (headerMd, mails) {
        var seen9 = {}; mails = (mails || []).filter(function (m) { var k = String(m.at || '').slice(0, 16) + '|' + String(m.from || '') + '|' + String(m.subject || ''); if (seen9[k]) return false; seen9[k] = 1; return true; });
        var P9 = window.QA_MAIL_LIST, fold9 = mails.length > P9.foldOver;
        if (fold9) {
            var G9 = {}, order9 = [];
            mails.forEach(function (m) { var k = window._qaMailSubjKey(m.subject); if (!G9[k]) { G9[k] = { k: k, n: 0, last: m, who: {} }; order9.push(k); } var g = G9[k]; g.n++; if (String(m.at || '') > String(g.last.at || '')) g.last = m; g.who[String(m.from || '').replace(/\s*[(<].*$/, '').trim()] = 1; });
            var TG = order9.map(function (k) { return G9[k]; }).sort(function (x, y) { return y.n - x.n || String(y.last.at).localeCompare(String(x.last.at)); });
            headerMd += '\n\n**' + window._t('한눈에 — 메일 ' + mails.length + '통 · 이야기 ' + TG.length + '개', 'At a glance — ' + mails.length + ' mails · ' + TG.length + ' threads') + '**\n'
                + TG.slice(0, P9.topThreads).map(function (g) { var w = Object.keys(g.who).filter(Boolean); return '- **' + g.k.slice(0, 70) + '** — ' + g.n + window._t('통', ' mails') + ' · ' + window._t('마지막 ', 'last ') + String(g.last.at || '').slice(5, 16).replace('T', ' ') + ' ' + String(g.last.from || '').replace(/\s*[(<].*$/, '').slice(0, 16) + (w.length > 1 ? ' · ' + w.slice(0, 3).join(', ') + (w.length > 3 ? window._t(' 외', ' +') : '') : ''); }).join('\n')
                + (TG.length > P9.topThreads ? '\n- ' + window._t('그 밖 ' + (TG.length - P9.topThreads) + '개 이야기', (TG.length - P9.topThreads) + ' more') : '')
                + '\n\n' + window._t('궁금한 이야기를 말해 주세요 — 예: "라벨 생산 적용 건 지금 어디까지 왔어", "3번 자세히"', 'Ask about a thread, e.g. "3번 자세히"');
        }
        var md = window._maskCardNo(window._qaMailMarkdownTable(mails));
        var html = window._qaBuildRowChipTable ? window._qaBuildRowChipTable('gwmail', mails) : '';
        if (html && fold9) html = '<details style="margin-top:4px;"><summary style="cursor:pointer; color:var(--ui-accent, #00707d); font-size:12px;">📋 ' + window._t('메일 ' + mails.length + '통 전체 표 펼치기', 'Show all ' + mails.length + ' mails') + '</summary>' + html + '</details>';
        if (!html) {                       // 칩 표를 못 만들면 마크다운 표로 — 렌더러가 표로 그린다
            window._ganttQaHistory.push({ role: 'ai', text: headerMd + '\n\n' + md });
            return false;
        }
        window._ganttQaHistory.push({ role: 'ai', rawHtml: true,
            text: window._mdToHtml(headerMd) + html, tgText: headerMd + '\n\n' + md });
        return true;
    };

    window._qaRowChipClick = function (kind, tableId, idx) {
        const rows = window._qaRowChipStore[tableId];
        const row = rows && rows[idx];
        const cfg = (window.QA_ROW_CHIP_KINDS || {})[kind];
        if (!row || !cfg || !cfg.menu) return;
        window._ganttQaShowConfirmButtons(cfg.header(row), cfg.menu(row), { persistent: true });
        window._renderGanttQaMessages();
    };

    // 🆕 [2026-09-28 신규, 사용자 요청] 구매오더 필수 입력 통합 폼 — 사번/프로젝트코드/요청사유/목적을
    // 여러 턴에 나눠 물어보는 대신, 한 번에 모두 입력할 수 있는 통합 폼을 보여준다.
    // ask_buyer → ask_fields 순차 질문 흐름을 이 하나의 폼으로 대체.
    window._ganttQaPoFieldsForm = null; // {id, pd}

    window._ganttQaShowPoFieldsForm = function(pd) {
        const id = 'po-flds-' + Date.now();
        window._ganttQaPoFieldsForm = { id: id, pd: pd };
        const introText = window._t(
            '✅ 문서 ' + pd.docs.length + '건 품목 확인 완료.\n\n이후 과정(엑셀 생성 ~ SAP 업로드 ~ 저장 ~ 발주서 출력)은 모두 자동으로 진행됩니다 — 아래 표에서 PDF 추출정보(사업자등록번호·공급자·작성일자·통화·수량·단가 포함)를 확인/수정하고 나머지 항목도 한 번에 입력해주세요:',
            '✅ Item confirmation done for all ' + pd.docs.length + ' document(s).\n\nEverything after this (Excel → SAP upload → save → PO printing) runs automatically — review/edit the extracted info (biz. reg. no., vendor, date, currency, qty, unit price) and fill in the rest below, all in one place:'
        );
        window._ganttQaHistory.push({ role: 'ai', poFieldsFormId: id, text: introText });
    };

    window._ganttQaRenderPoFieldsFormHtml = function(form) {
        const id = form.id;
        const pd = form.pd;
        const _en = window._currentLang === 'en';

        // 사번 사전 입력 (localStorage에 저장된 최근 값)
        let savedEmpId = '';
        try { savedEmpId = localStorage.getItem('gantt_po_last_buyer_emp_id') || ''; } catch(e) {}
        const savedYr = savedEmpId.length === 10 ? savedEmpId.slice(0, 4) : '';
        const savedMo = savedEmpId.length === 10 ? savedEmpId.slice(4, 6) : '';
        const savedDy = savedEmpId.length === 10 ? savedEmpId.slice(6, 8) : '';
        const savedSr = savedEmpId.length === 10 ? savedEmpId.slice(8, 10) : '';

        const curYear = new Date().getFullYear();
        let yrOpts = '<option value="">' + (_en ? '(yr)' : '(년)') + '</option>';
        for (let y = curYear + 2; y >= 1990; y--) {
            yrOpts += '<option value="' + y + '"' + (String(y) === savedYr ? ' selected' : '') + '>' + y + '</option>';
        }
        let moOpts = '<option value="">' + (_en ? '(mo)' : '(월)') + '</option>';
        for (let m = 1; m <= 12; m++) {
            const mv = String(m).padStart(2, '0');
            moOpts += '<option value="' + mv + '"' + (mv === savedMo ? ' selected' : '') + '>' + mv + '</option>';
        }
        let dyOpts = '<option value="">' + (_en ? '(day)' : '(일)') + '</option>';
        for (let d = 1; d <= 31; d++) {
            const dv = String(d).padStart(2, '0');
            dyOpts += '<option value="' + dv + '"' + (dv === savedDy ? ' selected' : '') + '>' + dv + '</option>';
        }
        let srOpts = '<option value="">' + (_en ? '(no.)' : '(번호)') + '</option>';
        for (let s = 0; s <= 99; s++) {
            const sv = String(s).padStart(2, '0');
            srOpts += '<option value="' + sv + '"' + (sv === savedSr ? ' selected' : '') + '>' + sv + '</option>';
        }

        const selSt = 'font-size:11.5px; padding:3px 5px; border:1px solid #ccc; border-radius:4px; background:#fff;';

        const purposeOpts = (window._PO_PURPOSE_TABLE || []).map(function(r) {
            return '<option value="' + r.code + '">' + r.code + ' ' + escapeHtml(r.desc) + '</option>';
        }).join('');

        const inpSt = 'width:100%; font-size:11.5px; padding:4px 6px; border:1px solid #ccc; border-radius:4px; box-sizing:border-box;';
        const totalDocs = pd.docs.length;
        const docSections = pd.docs.map(function(doc, i) {
            const label = doc.vendorName ? escapeHtml(doc.vendorName) : (doc.bizRegNo ? escapeHtml(doc.bizRegNo) : (_en ? 'Document ' + (i+1) : '문서 ' + (i+1)));
            const totalItems = (doc.items || []).length;
            // 🆕 [2026-11-13, 사용자 요청] "분석한 내용 따로 사용자 입력정보 따로"를 하나의
            // 표로 통합 — PDF에서 뽑은 사업자등록번호/공급자/작성일자/통화도 이 표 안에서
            // 바로 고칠 수 있게 한다(예전엔 채팅에 자연어로 "정정"을 입력해야 했음).
            const extractNote = doc.note ? '<div style="font-size:9.5px; color:#8a6d3b; background:#fff8e6; border:1px solid #ffe08a; border-radius:4px; padding:3px 6px; margin-top:4px;">ℹ️ ' + escapeHtml(doc.note) + '</div>' : '';
            const extractRow = '<div style="margin-bottom:6px; padding:6px; background:#eef2fb; border-radius:5px;">' +
                '<div style="font-size:9.5px; color:#555; margin-bottom:3px;">' + (_en ? '📜 Extracted from PDF (editable)' : '📜 PDF에서 추출한 정보 (수정 가능)') + '</div>' +
                '<div style="display:flex; gap:5px; flex-wrap:wrap; align-items:center;">' +
                    '<span style="font-size:10px;color:#666;">' + (_en ? 'Biz. reg. no.' : '사업자등록번호') + '</span>' +
                    '<input id="pof-' + id + '-biz-' + i + '" value="' + escapeHtml(doc.bizRegNo || '') + '" placeholder="' + (_en ? '10 digits' : '숫자 10자리') + '" style="width:110px; ' + inpSt.replace('width:100%;', '') + '"/>' +
                    '<span style="font-size:10px;color:#666;">' + (_en ? 'Vendor' : '공급자') + '</span>' +
                    '<input id="pof-' + id + '-vendor-' + i + '" value="' + escapeHtml(doc.vendorName || '') + '" style="width:140px; ' + inpSt.replace('width:100%;', '') + '"/>' +
                    '<span style="font-size:10px;color:#666;">' + (_en ? 'Date' : '작성일자') + '</span>' +
                    '<input id="pof-' + id + '-date-' + i + '" value="' + escapeHtml(doc.invoiceDate || '') + '" placeholder="YYYYMMDD" style="width:85px; ' + inpSt.replace('width:100%;', '') + '"/>' +
                    '<span style="font-size:10px;color:#666;">' + (_en ? 'Currency' : '통화') + '</span>' +
                    '<select id="pof-' + id + '-currency-' + i + '" style="' + selSt + '">' +
                        ['KRW', 'USD'].map(function(c) { return '<option value="' + c + '"' + (c === (doc.currency || 'KRW') ? ' selected' : '') + '>' + c + '</option>'; }).join('') +
                    '</select>' +
                '</div>' + extractNote +
            '</div>';
            // 사원번호 자동전파 (첫 번째 문서 → 이후 문서)
            const propagateYr = i === 0 && totalDocs > 1 ? ' onchange="(function(v){for(var j=1;j<' + totalDocs + ';j++){var el=document.getElementById(\'pof-' + id + '-yr-\'+j);if(el)el.value=v;}})(this.value)"' : '';
            const propagateMo = i === 0 && totalDocs > 1 ? ' onchange="(function(v){for(var j=1;j<' + totalDocs + ';j++){var el=document.getElementById(\'pof-' + id + '-mo-\'+j);if(el)el.value=v;}})(this.value)"' : '';
            const propagateDy = i === 0 && totalDocs > 1 ? ' onchange="(function(v){for(var j=1;j<' + totalDocs + ';j++){var el=document.getElementById(\'pof-' + id + '-dy-\'+j);if(el)el.value=v;}})(this.value)"' : '';
            const propagateSr = i === 0 && totalDocs > 1 ? ' onchange="(function(v){for(var j=1;j<' + totalDocs + ';j++){var el=document.getElementById(\'pof-' + id + '-sr-\'+j);if(el)el.value=v;}})(this.value)"' : '';
            const empRow = '<div style="margin-bottom:6px;">' +
                '<div style="font-size:10.5px; color:#555; margin-bottom:2px;">' + (_en ? '🧑 Buyer Employee ID' : '🧑 구매담당자 사원번호') + (i === 0 && totalDocs > 1 ? (' <span style="font-size:10px;color:#888;">(' + (_en ? 'auto-fills others' : '입력 시 나머지 자동 적용') + ')</span>') : '') + '</div>' +
                '<div style="display:flex; align-items:center; gap:4px; flex-wrap:wrap;">' +
                '<select id="pof-' + id + '-yr-' + i + '" style="' + selSt + '"' + propagateYr + '>' + yrOpts + '</select>' +
                '<span style="font-size:10.5px;color:#666;">년</span>' +
                '<select id="pof-' + id + '-mo-' + i + '" style="' + selSt + '"' + propagateMo + '>' + moOpts + '</select>' +
                '<span style="font-size:10.5px;color:#666;">월</span>' +
                '<select id="pof-' + id + '-dy-' + i + '" style="' + selSt + '"' + propagateDy + '>' + dyOpts + '</select>' +
                '<span style="font-size:10.5px;color:#666;">일</span>' +
                '<select id="pof-' + id + '-sr-' + i + '" style="' + selSt + '"' + propagateSr + '>' + srOpts + '</select>' +
                '<span style="font-size:10.5px;color:#666;">입사순번</span>' +
                '</div></div>';
            // SAP 프로젝트코드 조회 — 결과가 이 문서 전체 행의 datalist를 채움
            const sapSearchRow = '<div style="margin-bottom:5px; display:flex; gap:4px; align-items:center; flex-wrap:wrap;">' +
                '<span style="font-size:10px; color:#555; white-space:nowrap;">' + (_en ? '🔍 Project SAP:' : '🔍 프로젝트 SAP 조회:') + '</span>' +
                '<input id="pof-' + id + '-projsearch-' + i + '" list="pof-' + id + '-projlist-' + i + '" placeholder="' + (_en ? 'e.g. *G26* or G2610OB' : '예: *G26* 또는 G2610OB') + '" style="flex:1; min-width:80px; font-size:11px; padding:3px 5px; border:1px solid #ccc; border-radius:4px;"/>' +
                '<datalist id="pof-' + id + '-projlist-' + i + '"></datalist>' +
                '<button onclick="window._ganttQaPoSearchProjectCodesForForm(\'' + id + '\',' + i + ')" style="font-size:10px; padding:3px 6px; border:1px solid #a5c8f0; background:#e7f3ff; color:#1971c2; border-radius:4px; cursor:pointer; white-space:nowrap;">&#128269; SAP</button>' +
                '<span id="pof-' + id + '-projmsg-' + i + '" style="font-size:10px; color:#888;"></span>' +
                '</div>';
            // 품목 테이블: 임시코드·프로젝트코드·목적·요청사유 모두 품목별 — 1행 변경 시 이후 행 자동 전파
            const thSt = 'padding:3px 4px; border:1px solid #c5cef5; background:#dde3f8; color:#2c5fa8; font-size:10px; font-weight:bold; text-align:center; white-space:nowrap;';
            const tdSt = 'padding:2px 3px; border:1px solid #d5daf0; vertical-align:middle;';
            const selRSt = 'width:100%; font-size:10.5px; padding:2px 3px; border:1px solid #ccc; border-radius:3px; background:#fff;';
            const inpRSt = 'width:100%; font-size:10.5px; padding:2px 4px; border:1px solid #ccc; border-radius:3px; box-sizing:border-box;';
            const firstNote = totalItems > 1 ? '<br><span style="font-size:8.5px;color:#888;font-weight:normal;">(' + (_en ? '1st→all' : '1행→전체') + ')</span>' : '';
            const itemRows = (doc.items || []).map(function(it, ii) {
                const isFirst = ii === 0 && totalItems > 1;
                const makeP = function(field) {
                    return isFirst ? ' onchange="(function(v){for(var k=1;k<' + totalItems + ';k++){var e=document.getElementById(\'pof-' + id + '-' + field + '-' + i + '-\'+k);if(e)e.value=v;}})(this.value)"' : '';
                };
                const currentTc = it.tempCode || '';
                const tcOpts = '<option value="">' + (_en ? '(choose)' : '(선택)') + '</option>' +
                    (window._PO_TEMP_CODE_TABLE || []).map(function(r) {
                        return '<option value="' + r.code + '"' + (r.code === currentTc ? ' selected' : '') + '>' + r.code + ' ' + escapeHtml(r.desc) + '</option>';
                    }).join('');
                const curProj = escapeHtml(it.projectCode || '');
                const curPurpose = it.purpose || '';
                const curReason = escapeHtml(it.reason || '');
                const shortName = escapeHtml((it.desc || (_en ? 'Item '+(ii+1) : '품목 '+(ii+1))).substring(0, 26));
                const purposeOptsWithSel = '<option value="">' + (_en ? '(choose)' : '(선택)') + '</option>' +
                    (window._PO_PURPOSE_TABLE || []).map(function(r) {
                        return '<option value="' + r.code + '"' + (r.code === curPurpose ? ' selected' : '') + '>' + r.code + ' ' + escapeHtml(r.desc) + '</option>';
                    }).join('');
                // 🆕 [2026-11-13] 수량/단가도 이 표 안에서 바로 고칠 수 있게(PDF 추출값의
                // 숫자 오류를 자연어 재추출 없이 직접 정정).
                const curQty = (it.qty === 0 || it.qty) ? it.qty : '';
                const curPrice = (it.unitPrice === 0 || it.unitPrice) ? it.unitPrice : '';
                return '<tr>' +
                    '<td style="' + tdSt + '">' +
                        '<span style="font-size:10px;color:#333;" title="' + escapeHtml(it.desc || '') + '">' + (ii+1) + '. ' + shortName + '</span>' +
                    '</td>' +
                    '<td style="' + tdSt + '"><input id="pof-' + id + '-qty-' + i + '-' + ii + '" type="number" value="' + curQty + '" style="' + inpRSt + ' text-align:right;"/></td>' +
                    '<td style="' + tdSt + '"><input id="pof-' + id + '-price-' + i + '-' + ii + '" type="number" step="0.01" value="' + curPrice + '" style="' + inpRSt + ' text-align:right;"/></td>' +
                    '<td style="' + tdSt + '"><select id="pof-' + id + '-temp-' + i + '-' + ii + '" style="' + selRSt + '"' + makeP('temp') + '>' + tcOpts + '</select></td>' +
                    '<td style="' + tdSt + '"><input id="pof-' + id + '-proj-' + i + '-' + ii + '" list="pof-' + id + '-projlist-' + i + '" value="' + curProj + '" placeholder="' + (_en ? 'code' : '코드') + '" style="' + inpRSt + '"' + makeP('proj') + '/></td>' +
                    '<td style="' + tdSt + '"><select id="pof-' + id + '-purpose-' + i + '-' + ii + '" style="' + selRSt + '"' + makeP('purpose') + '>' + purposeOptsWithSel + '</select></td>' +
                    '<td style="' + tdSt + '"><input id="pof-' + id + '-reason-' + i + '-' + ii + '" value="' + curReason + '" placeholder="' + (_en ? 'reason (→ fill ex.)' : '이유 (→ 예시입력)') + '" style="' + inpRSt + '"' + makeP('reason') + ' onkeydown="if(event.key===\'ArrowRight\' && !this.value){event.preventDefault();this.value=\'PS10/RD02/LNW 프로젝트명>요청사유\';this.select();}"/></td>' +
                    '</tr>';
            }).join('');
            const itemTable = '<table style="width:100%; border-collapse:collapse; margin-bottom:4px; font-size:10.5px; table-layout:auto;">' +
                '<thead><tr>' +
                    '<th style="' + thSt + 'width:18%;">' + (_en ? 'Item' : '품목') + '</th>' +
                    '<th style="' + thSt + 'width:7%;">' + (_en ? 'Qty' : '수량') + '</th>' +
                    '<th style="' + thSt + 'width:12%;">' + (_en ? 'Unit price' : '단가') + '</th>' +
                    '<th style="' + thSt + 'width:16%;">' + (_en ? 'Temp Code' : '임시코드') + firstNote + '</th>' +
                    '<th style="' + thSt + 'width:16%;">' + (_en ? 'Project Code' : '프로젝트코드') + '</th>' +
                    '<th style="' + thSt + 'width:12%;">' + (_en ? 'Purpose' : '목적') + '</th>' +
                    '<th style="' + thSt + 'width:19%;">' + (_en ? 'Reason (→ fill ex.)' : '요청사유 (→ 예시)') + '</th>' +
                '</tr></thead>' +
                '<tbody>' + itemRows + '</tbody>' +
                '</table>';
            return '<div style="padding:8px; background:#f5f7ff; border-radius:6px; border-left:3px solid #7aaedc; margin-bottom:8px;">' +
                '<div style="font-size:11px; font-weight:bold; color:#2c5fa8; margin-bottom:6px;">' + (i+1) + '. ' + label + '</div>' +
                extractRow + empRow + sapSearchRow + itemTable +
            '</div>';
        }).join('');

        return '<div style="margin-top:6px; padding:10px 10px 8px; background:#fff; border:1px solid #dee2e6; border-radius:8px;">' +
            docSections +
            '<div id="pof-' + id + '-error" style="font-size:10.5px; color:#c0392b; margin-bottom:5px;"></div>' +
            '<div style="display:flex; justify-content:flex-end;">' +
                '<button onclick="window._ganttQaSubmitPoFieldsForm(\'' + id + '\')" style="font-size:11.5px; padding:6px 14px; border:1px solid #a8dab8; background:#e6f6ea; color:#1f7a3d; border-radius:6px; font-weight:bold; cursor:pointer;">' +
                    (_en ? '✅ Confirm — Start Auto-Processing' : '✅ 입력 완료 — 자동 처리 시작') +
                '</button>' +
            '</div>' +
        '</div>';
    };

    window._ganttQaPoSearchProjectCodesForForm = async function(formId, docIdx) {
        const projInput = document.getElementById('pof-' + formId + '-projsearch-' + docIdx);
        const msgEl = document.getElementById('pof-' + formId + '-projmsg-' + docIdx);
        const listEl = document.getElementById('pof-' + formId + '-projlist-' + docIdx);
        if (!projInput || !msgEl) return;
        const raw = projInput.value.trim();
        const pattern = raw ? (raw.includes('*') ? raw : '*' + raw + '*') : '*';
        msgEl.textContent = window._t('SAP 조회 중...', 'Searching SAP...'); msgEl.style.color = '#888';
        try {
            const res = await window._withTimeout(
                fetch('http://127.0.0.1:5000/sap-project-codes?by=order&pattern=' + encodeURIComponent(pattern)),
                60000, window._t('SAP 조회 시간 초과', 'SAP lookup timed out')
            );
            const data = await res.json();
            if (data.ok) {
                const items = data.items || (data.codes || []).map(function(c) { return { code: c, desc: '' }; });
                if (listEl) {
                    // [2026-09-28] value=텍스트로 통일 — value≠text일 때 Chrome이 둘 다 표시하는 문제 방지
                    listEl.innerHTML = items.map(function(it) {
                        const txt = escapeHtml(it.code) + (it.desc ? ' — ' + escapeHtml(it.desc) : '');
                        return '<option>' + txt + '</option>';
                    }).join('');
                }
                msgEl.textContent = window._t(items.length + '건 조회됨 — 입력창에서 선택하거나 직접 입력', items.length + ' result(s) — select from list or type manually');
                msgEl.style.color = items.length ? '#1f7a3d' : '#c0392b';
            } else {
                msgEl.textContent = window._t('조회 실패 — 직접 입력해주세요', 'Lookup failed — please type manually'); msgEl.style.color = '#c0392b';
            }
        } catch(e) {
            msgEl.textContent = window._t('SAP 조회 실패 — 직접 입력해주세요', 'SAP lookup failed — please type manually'); msgEl.style.color = '#c0392b';
        }
    };

    window._ganttQaSubmitPoFieldsForm = async function(id) {
        const form = window._ganttQaPoFieldsForm;
        if (!form || form.id !== id) return;
        const pd = form.pd;
        const getV = function(elId) { const el = document.getElementById(elId); return el ? el.value : ''; };
        const errEl = document.getElementById('pof-' + id + '-error');
        // [2026-09-28] 사원번호: 문서별 독립 입력 (첫 문서 변경 시 폼 onchange로 이미 나머지에 전파됨)
        const missingEmp = [];
        pd.docs.forEach(function(doc, i) {
            const yr = getV('pof-' + id + '-yr-' + i);
            const mo = getV('pof-' + id + '-mo-' + i);
            const dy = getV('pof-' + id + '-dy-' + i);
            const sr = getV('pof-' + id + '-sr-' + i);
            if (!yr || !mo || !dy || !sr) { missingEmp.push(i + 1); return; }
            doc.buyerEmpId = yr + mo + dy + sr;
        });
        if (missingEmp.length) {
            if (errEl) errEl.textContent = window._t(missingEmp.join(', ') + '번 문서의 사원번호를 선택해주세요.', 'Please select employee ID for document(s): ' + missingEmp.join(', '));
            return;
        }
        pd.buyerEmpId = pd.docs[0].buyerEmpId;
        try { localStorage.setItem('gantt_po_last_buyer_emp_id', pd.buyerEmpId); } catch(e) {}
        // 🆕 [2026-11-13, 사용자 요청] PDF 추출정보(사업자등록번호/공급자/작성일자/통화)도
        // 이 표에서 직접 고쳐 반영 — 채팅에 자연어 정정을 치지 않아도 되게 한다.
        const missingBiz = [];
        pd.docs.forEach(function(doc, i) {
            const bizV = (getV('pof-' + id + '-biz-' + i) || '').replace(/\D/g, '');
            if (!bizV || bizV.length !== 10) { missingBiz.push(i + 1); return; }
            doc.bizRegNo = bizV;
            const vendV = (getV('pof-' + id + '-vendor-' + i) || '').trim();
            if (vendV) doc.vendorName = vendV;
            const dateV = (getV('pof-' + id + '-date-' + i) || '').trim();
            if (dateV) doc.invoiceDate = dateV;
            const curV = getV('pof-' + id + '-currency-' + i);
            if (curV) doc.currency = curV;
        });
        if (missingBiz.length) {
            if (errEl) errEl.textContent = window._t(missingBiz.join(', ') + '번 문서의 사업자등록번호를 10자리 숫자로 입력해주세요.', 'Please enter a 10-digit business registration number for document(s): ' + missingBiz.join(', '));
            return;
        }
        // [2026-09-28] 임시코드 수집 — 전 품목 표시로 변경돼 모든 품목에서 수집
        // 🆕 [2026-11-13] 수량/단가도 같이 수집(이 표에서 직접 고친 값을 그대로 반영).
        const missingQtyPrice = [];
        pd.docs.forEach(function(doc, i) {
            (doc.items || []).forEach(function(it, ii) {
                const tval = getV('pof-' + id + '-temp-' + i + '-' + ii);
                if (tval) it.tempCode = tval;
                const qtyV = getV('pof-' + id + '-qty-' + i + '-' + ii);
                const priceV = getV('pof-' + id + '-price-' + i + '-' + ii);
                const qtyNum = Number(qtyV);
                const priceNum = Number(priceV);
                if (qtyV === '' || isNaN(qtyNum) || qtyNum <= 0 || priceV === '' || isNaN(priceNum) || priceNum < 0) {
                    missingQtyPrice.push(window._t((i + 1) + '번 문서 ' + (ii + 1) + '번 품목', 'doc ' + (i + 1) + ' item ' + (ii + 1)));
                    return;
                }
                it.qty = qtyNum;
                it.unitPrice = priceNum;
            });
        });
        if (missingQtyPrice.length) {
            if (errEl) errEl.textContent = window._t('수량/단가를 올바르게 입력해주세요: ' + missingQtyPrice.join(', '), 'Please enter a valid quantity/unit price for: ' + missingQtyPrice.join(', '));
            return;
        }
        // 임시코드 검증 — 아직 없는 게 있으면 에러
        const missingTc = [];
        pd.docs.forEach(function(doc, i) {
            (doc.items || []).forEach(function(it, ii) {
                if (!it.tempCode || !(window._PO_TEMP_CODE_TABLE || []).some(function(r) { return r.code === it.tempCode; })) {
                    missingTc.push(window._t((i + 1) + '번 문서 ' + (ii + 1) + '번 품목', 'doc ' + (i + 1) + ' item ' + (ii + 1)));
                }
            });
        });
        if (missingTc.length) {
            if (errEl) errEl.textContent = window._t('임시코드를 선택해주세요: ' + missingTc.join(', '), 'Please select a temp code for: ' + missingTc.join(', '));
            return;
        }
        // [2026-09-28] per-item: 프로젝트코드·요청사유·목적을 품목마다 개별 수집
        const missing = [];
        pd.docs.forEach(function(doc, i) {
            (doc.items || []).forEach(function(it, ii) {
                const projRaw = (getV('pof-' + id + '-proj-' + i + '-' + ii) || '').trim();
                const proj = projRaw.split(/\s+/)[0].trim(); // "CODE — DESC" 에서 코드만
                const reason = (getV('pof-' + id + '-reason-' + i + '-' + ii) || '').trim();
                const purpose = getV('pof-' + id + '-purpose-' + i + '-' + ii);
                if (!proj || !reason || !purpose) { missing.push((i+1) + '번 문서 ' + (ii+1) + '번 품목'); return; }
                it.projectCode = proj;
                it.reason = reason;
                it.purpose = purpose;
            });
        });
        if (missing.length) {
            if (errEl) errEl.textContent = window._t('프로젝트코드/요청사유/목적을 입력해주세요: ' + missing.join(', '), 'Please complete project/reason/purpose for: ' + missing.join(', '));
            return;
        }
        window._ganttQaPoFieldsForm = null;
        pd.stage = 'running';
        window._ganttQaHistory.push({ role: 'user', text: window._t('[발주 정보 입력 완료]', '[Purchase order info submitted]') });
        window._ganttQaHistory.push({ role: 'ai', text: window._t(
            '✅ 확인했습니다. 총 ' + pd.docs.length + '건의 구매오더를 자동으로 순차 처리합니다 — 완료될 때까지 기다려주시거나 나중에 다시 확인해주세요.',
            '✅ Got it. Automatically processing ' + pd.docs.length + ' purchase order(s) in sequence — this may take a while, feel free to check back later.'
        )});
        window._renderGanttQaMessages();
        await window._ganttQaRunPoBatchAutomatically(pd);
        window._renderGanttQaMessages();
        const input = document.getElementById('gantt-qa-input');
        if (input) input.focus();
    };

    // 🔄 [2026-09-29 개선 v3] 승인원 표지 품목별 행 테이블 폼
    // — 1행당 1품목, 8열(담당자·팀장·Rev·Remark·출력형식·가승인원·협력사명), 1행 입력 시 나머지 자동완성.
    // — 출력형식·가승인원 여부도 품목별 개별 설정.
    // — 협력사명 → 템플릿 Provider Info Name 자동 채움(백엔드).
    window._ganttQaApprovalAllFieldsForm = null;
    // {id, materials:[], perMaterial:{code:{writer,leader,rev,remark,format,isPre,vendor}}, fetched}
    window._ganttQaOperationInFlight = false; // SAP fetch/generate 진행 중 여부
    window._ganttQaOpToken = 0;              // 중단 감지용 단조 증가 토큰
    window._ganttQaLastInterruptedApproval = null; // 중단 시 복원용 저장

    // 협력사명 입력칸에서 사업자번호(10자리 숫자) 감지 → ZMM005 SAP 조회 → 업체명으로 교체
    window._ganttQaApprovalVendorLookup = async function(formId, code, inputEl) {
        var raw = inputEl ? inputEl.value.trim().replace(/-/g, '') : '';
        if (!/^\d{10}$/.test(raw)) return; // 10자리 숫자가 아니면 무시
        inputEl.disabled = true;
        inputEl.placeholder = '🔍 조회 중...';
        try {
            var res = await fetch('http://127.0.0.1:5000/sap-vendor-lookup?stcd2=' + encodeURIComponent(raw));
            var data = await res.json();
            if (data.ok && data.vendors && data.vendors.length > 0) {
                var v = data.vendors[0];
                if (v.name) {
                    inputEl.value = v.name;
                    if (window.showToast) window.showToast('🏭 ' + v.name + (v.lifnr ? ' (' + v.lifnr + ')' : '') + window._t(' 자동 입력됨', ' filled in automatically'));
                } else {
                    if (window.showToast) window.showToast(window._t('⚠️ 업체명(NAME1) 컬럼을 찾지 못했습니다. 컬럼: ', '⚠️ Vendor name (NAME1) column not found. Columns: ') + (data.cols || []).slice(0,8).join(', '));
                }
            } else if (data.ok) {
                if (window.showToast) window.showToast(window._t('⚠️ 사업자번호 ' + raw + ' 조회 결과 없음', '⚠️ No result for business no. ' + raw));
            } else {
                if (window.showToast) window.showToast(window._t('⚠️ SAP 조회 실패: ', '⚠️ SAP lookup failed: ') + (data.error || window._t('알 수 없는 오류', 'unknown error')));
            }
        } catch (e) {
            if (window.showToast) window.showToast(window._t('⚠️ 백엔드 연결 실패: ', '⚠️ Backend connection failed: ') + (e && e.message ? e.message : String(e)));
        } finally {
            inputEl.disabled = false;
            inputEl.placeholder = '(선택)';
        }
    };

    // 1행(첫 품목) 변경 시 빈 나머지 행에 자동 채움
    window._ganttQaApprovalAutoFill = function(formId, fromCode) {
        var form = window._ganttQaApprovalAllFieldsForm;
        if (!form || form.id !== formId) return;
        var materials = form.materials || [];
        if (!materials.length || materials[0] !== fromCode) return;
        var fields = ['writer','leader','rev','rmk','fmt','ispre'];
        for (var fi = 0; fi < fields.length; fi++) {
            var f = fields[fi];
            var srcEl = document.getElementById('apfall-' + f + '-' + formId + '-' + fromCode);
            if (!srcEl) continue;
            var srcVal = srcEl.value;
            for (var mi = 1; mi < materials.length; mi++) {
                var tgtEl = document.getElementById('apfall-' + f + '-' + formId + '-' + materials[mi]);
                if (tgtEl) tgtEl.value = srcVal;
            }
        }
    };

    window._ganttQaRenderApprovalAllFieldsFormHtml = function(form) {
        var id = form.id;
        var materials = form.materials || [];
        var _en = window._currentLang === 'en';
        var thSt = 'font-size:11px; color:#555; background:#f1f3f5; padding:5px 6px; border:1px solid #dee2e6; white-space:nowrap; text-align:center;';
        var tdSt = 'padding:4px; border:1px solid #dee2e6; vertical-align:middle;';
        var inpSt = 'width:100%; font-size:12px; padding:3px 5px; border:1px solid #ccc; border-radius:4px; box-sizing:border-box; min-width:0;';
        var selSt = 'width:100%; font-size:11px; padding:3px 4px; border:1px solid #ccc; border-radius:4px; box-sizing:border-box; background:#fff;';

        // 주소록 이름 + 이전 기록(localStorage) 병합 — 이전 기록이 먼저 노출되도록 앞에 배치
        var abNames = ((window.tabData && window.tabData.addressBook) || []).map(function(p) { return p.name || ''; }).filter(Boolean);
        var histNames = [];
        try { histNames = JSON.parse(localStorage.getItem('gantt_approval_name_hist') || '[]'); } catch(e) {}
        var allNameSet = {};
        var allNames = [];
        histNames.concat(abNames).forEach(function(n) { if (n && !allNameSet[n]) { allNameSet[n] = true; allNames.push(n); } });
        var nameListId = 'apfall-names-' + id;
        var revListId  = 'apfall-rev-'   + id;
        var rmkListId  = 'apfall-rmk-'   + id;
        var revOpts = '';
        for (var ri = 0; ri <= 10; ri++) { revOpts += '<option value="' + (ri < 10 ? '0' + ri : '10') + '">'; }

        var html = '<div style="background:#f8f9fa; border:1px solid #dee2e6; border-radius:8px; padding:12px; margin-top:6px;">';
        html += '<div style="font-size:12px; font-weight:bold; color:#333; margin-bottom:8px;">📋 ';
        html += (_en ? '1st row auto-fills others · click Confirm when done' : '1행 입력 시 나머지 자동완성 · "선택 완료"');
        html += '</div>';
        html += '<datalist id="' + nameListId + '">' + allNames.map(function(n){ return '<option value="' + escapeHtml(n) + '">'; }).join('') + '</datalist>';
        html += '<datalist id="' + revListId  + '">' + revOpts + '</datalist>';
        html += '<datalist id="' + rmkListId  + '"><option value="."><option value="' + (_en ? 'Preliminary approval required' : '가승인원 검토 필요') + '"></datalist>';

        html += '<div style="overflow-x:auto;">';
        html += '<table style="width:100%; border-collapse:collapse; table-layout:auto;">';
        html += '<colgroup><col style="width:78px"><col style="width:90px"><col style="width:90px"><col style="width:54px"><col style="width:90px"><col style="width:62px"><col style="width:62px"></colgroup>';
        html += '<thead><tr>';
        var headers = [
            (_en ? '📦 Material' : '📦 자재번호'),
            (_en ? '🧑 Checked by' : '🧑 담당자'),
            (_en ? '👔 Approved by' : '👔 팀장'),
            'Rev', 'Remark',
            (_en ? '📜 Format' : '📜 출력'),
            (_en ? '📋 Type' : '📋 가승인')
        ];
        for (var hi = 0; hi < headers.length; hi++) {
            html += '<th style="' + thSt + '">' + headers[hi] + '</th>';
        }
        html += '</tr></thead><tbody>';

        for (var mi = 0; mi < materials.length; mi++) {
            var code = materials[mi];
            var isFirst = (mi === 0);
            var afAttr = isFirst ? ' onchange="window._ganttQaApprovalAutoFill(\'' + id + '\',\'' + escapeHtml(code) + '\')"' : '';
            html += '<tr style="background:' + (mi % 2 === 0 ? '#fff' : '#f9fafb') + ';">';
            html += '<td style="' + tdSt + 'font-weight:bold; color:#1c7ed6; font-size:12px; text-align:center;">' + escapeHtml(code) + '</td>';
            html += '<td style="' + tdSt + '"><input id="apfall-writer-' + id + '-' + escapeHtml(code) + '" type="text" list="' + nameListId + '" placeholder="' + (_en ? 'name' : '이름') + '" value="" style="' + inpSt + '"' + afAttr + ' /></td>';
            html += '<td style="' + tdSt + '"><input id="apfall-leader-' + id + '-' + escapeHtml(code) + '" type="text" list="' + nameListId + '" placeholder="' + (_en ? 'name' : '이름') + '" value="" style="' + inpSt + '"' + afAttr + ' /></td>';
            html += '<td style="' + tdSt + '"><input id="apfall-rev-' + id + '-' + escapeHtml(code) + '" type="text" list="' + revListId + '" value="00" style="' + inpSt + '"' + afAttr + ' /></td>';
            html += '<td style="' + tdSt + '"><input id="apfall-rmk-' + id + '-' + escapeHtml(code) + '" type="text" list="' + rmkListId + '" placeholder="' + (_en ? '(opt)' : '생략가능') + '" value="" style="' + inpSt + '"' + afAttr + ' /></td>';
            html += '<td style="' + tdSt + '"><select id="apfall-fmt-' + id + '-' + escapeHtml(code) + '" style="' + selSt + '"' + afAttr + '>';
            html += '<option value="docx">' + (_en ? 'Word' : '워드') + '</option>';
            html += '<option value="xlsx">' + (_en ? 'Excel' : '엑셀') + '</option>';
            html += '<option value="both">' + (_en ? 'Both' : '둘다') + '</option>';
            html += '</select></td>';
            html += '<td style="' + tdSt + '"><select id="apfall-ispre-' + id + '-' + escapeHtml(code) + '" style="' + selSt + '"' + afAttr + '>';
            html += '<option value="formal">' + (_en ? 'Formal' : '정식') + '</option>';
            html += '<option value="provisional">' + (_en ? 'Pre' : '가승인') + '</option>';
            html += '</select></td>';
            html += '</tr>';
        }

        html += '</tbody></table></div>';
        html += '<div style="text-align:right; margin-top:8px;">';
        html += '<button onclick="window._ganttQaSubmitApprovalAllFieldsForm(\'' + id + '\')" style="font-size:13px; padding:7px 22px; background:#1971c2; color:#fff; border:none; border-radius:6px; cursor:pointer; font-weight:600;">&#10003; ' + (_en ? 'Confirm' : '선택 완료') + '</button>';
        html += '</div></div>';
        return html;
    };

    // 복원 핸들러 — 인터럽트로 중단된 승인원 표지 작업 재개
    window._ganttQaRestoreInterruptedApproval = function() {
        var saved = window._ganttQaLastInterruptedApproval;
        if (!saved || !saved.materials || !saved.materials.length) return;
        window._ganttQaLastInterruptedApproval = null;
        var perMaterial = {};
        for (var ci = 0; ci < saved.materials.length; ci++) {
            perMaterial[saved.materials[ci]] = { writer: '', leader: '', rev: '00', remark: '', format: 'docx', isPre: false, vendor: '' };
        }
        var restoreFormId = 'apfall-' + Date.now();
        window._ganttQaApprovalAllFieldsForm = {
            id: restoreFormId, materials: saved.materials,
            perMaterial: perMaterial, fetched: saved.fetched || null
        };
        window._ganttQaHistory.push({ role: 'ai', approvalAllFieldsFormId: restoreFormId,
            text: window._t('📋 이전 작업이 복원되었습니다. 아래에서 계속해주세요.', '📋 Previous task restored. Please continue below.') });
        window._renderGanttQaMessages();
        var inputEl = document.getElementById('gantt-qa-input');
        if (inputEl) inputEl.focus();
    };

    window._ganttQaSubmitApprovalAllFieldsForm = async function(formId) {
        var form = window._ganttQaApprovalAllFieldsForm;
        if (!form || form.id !== formId) return;
        // 🐛 [2026-09-30] 이미 SAP 작업 진행 중이면 중복 실행 방지 (더블클릭 / in-flight 중 사이드쿼리 충돌 대비)
        if (window._ganttQaOperationInFlight) { if (window.showToast) window.showToast(window._t('처리 중입니다. 잠시 후 시도해주세요.', 'Processing — please wait.')); return; }
        var _en = window._currentLang === 'en';
        var materials = form.materials || [];

        // 품목별 값 수집 + 유효성 검사
        var perMaterial = {};
        for (var vi = 0; vi < materials.length; vi++) {
            var vcode = materials[vi];
            function _gid(field, c) { return document.getElementById('apfall-' + field + '-' + formId + '-' + c); }
            var wEl = _gid('writer', vcode), lEl = _gid('leader', vcode);
            var rEl = _gid('rev', vcode),    mEl = _gid('rmk', vcode);
            var fEl = _gid('fmt', vcode),    iEl = _gid('ispre', vcode);
            var vEl = _gid('vendor', vcode);
            var vw = wEl ? wEl.value.trim() : '';
            var vl = lEl ? lEl.value.trim() : '';
            if (!vw) { if (window.showToast) window.showToast(vcode + (_en ? ': Please enter Checked by.' : ': 담당자를 입력해주세요.')); return; }
            if (!vl) { if (window.showToast) window.showToast(vcode + (_en ? ': Please enter Approved by.' : ': 팀장을 입력해주세요.')); return; }
            perMaterial[vcode] = {
                writer: vw, leader: vl,
                rev:    (rEl ? rEl.value.trim() : '') || '00',
                remark: mEl ? mEl.value.trim() : '',
                format: fEl ? fEl.value : 'docx',
                isPre:  iEl ? (iEl.value === 'provisional') : false,
                vendor: vEl ? vEl.value.trim() : ''
            };
        }

        // 입력된 담당자/팀장 이름을 이전 기록에 저장 (localStorage, 최대 20개 유지)
        try {
            var savedHist = JSON.parse(localStorage.getItem('gantt_approval_name_hist') || '[]');
            var newNames = [];
            materials.forEach(function(c) { var pm = perMaterial[c]; if (pm.writer) newNames.push(pm.writer); if (pm.leader) newNames.push(pm.leader); });
            var merged = [];
            var seen = {};
            newNames.concat(savedHist).forEach(function(n) { if (n && !seen[n]) { seen[n] = true; merged.push(n); } });
            localStorage.setItem('gantt_approval_name_hist', JSON.stringify(merged.slice(0, 20)));
        } catch(e) {}

        // 폼 닫기
        window._ganttQaApprovalAllFieldsForm = null;
        window._ganttQaApprovalDraft = null;

        // 사용자 메시지 요약
        var summaryParts = materials.map(function(c) {
            var pm = perMaterial[c];
            var extra = pm.vendor ? ' / ' + pm.vendor : '';
            return c + '(담당:' + pm.writer + ' 팀장:' + pm.leader + ' Rev' + pm.rev + extra + ')';
        });
        window._ganttQaHistory.push({ role: 'user', text: summaryParts.join(' | ') });
        window._renderGanttQaMessages();

        var myToken = ++window._ganttQaOpToken;
        window._ganttQaOperationInFlight = true;
        window._ganttQaHistory.push({ role: 'ai', text: '⏳ ' + (_en ? 'Looking up material info in SAP...' : 'SAP에서 자재정보를 조회하는 중...'), pending: true });
        window._renderGanttQaMessages();

        var finalReply;
        try {
            var fetched = form.fetched;
            if (!fetched) {
                var fres = await window._withTimeout(
                    fetch('http://127.0.0.1:5000/sap-approval-fetch?materials=' + encodeURIComponent(materials.join(','))),
                    Math.min(180000, 20000 + 8000 * materials.length),
                    _en ? 'SAP lookup timed out' : 'SAP 승인원 정보 조회 시간 초과'
                );
                fetched = await fres.json();
            }
            if (window._ganttQaOpToken !== myToken) { window._ganttQaHistory.pop(); window._ganttQaOperationInFlight = false; window._renderGanttQaMessages(); return; }
            if (!fetched.ok) {
                finalReply = '⚠️ ' + (_en ? 'SAP lookup failed: ' : 'SAP 조회 실패: ') + (fetched.error || (_en ? 'unknown error' : '알 수 없는 오류'));
            } else {
                var failItems = (fetched.results || []).filter(function(r) { return !r.ok; });
                var pendingIdx = window._ganttQaHistory.length - 1;
                if (window._ganttQaHistory[pendingIdx]) {
                    window._ganttQaHistory[pendingIdx].text = '⏳ ' + (_en ? 'Generating cover files...' : '표지 파일을 생성하는 중...');
                    window._renderGanttQaMessages();
                }
                var gres = await window._withTimeout(
                    fetch('http://127.0.0.1:5000/sap-approval-generate', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ results: fetched.results, per_material: perMaterial })
                    }),
                    60000, _en ? 'Generation timed out' : '승인원 표지 생성 시간 초과'
                );
                if (window._ganttQaOpToken !== myToken) { window._ganttQaHistory.pop(); window._ganttQaOperationInFlight = false; window._renderGanttQaMessages(); return; }
                var gdata = await gres.json();
                if (gdata.ok) {
                    finalReply = '📜 ' + (gdata.message || (_en ? 'Approval cover generated.' : '승인원 표지가 생성되었습니다.'));
                    if (failItems.length) {
                        finalReply += '\n\n' + (_en ? '⚠️ Excluded (lookup failed): ' : '⚠️ 조회 실패 제외: ')
                            + failItems.map(function(f) { return f.code + (f.err ? '(' + f.err + ')' : ''); }).join(', ');
                    }
                } else {
                    finalReply = '⚠️ ' + (_en ? 'Failed to generate: ' : '표지 생성 실패: ') + (gdata.error || (_en ? 'unknown error' : '알 수 없는 오류'));
                }
            }
        } catch (e) {
            finalReply = '⚠️ ' + (_en ? 'Error: ' : '승인원 표지 생성 중 오류: ') + (e && e.message ? e.message : String(e));
        }
        window._ganttQaOperationInFlight = false;
        window._ganttQaHistory.pop();
        window._ganttQaHistory.push({ role: 'ai', text: finalReply });
        window._renderGanttQaMessages();
        var inputEl = document.getElementById('gantt-qa-input');
        if (inputEl) inputEl.focus();
    };

    // 🆕 [2026-09-29 신규, 사용자 요청] 입고 처리 PO 번호 입력 폼 — 후보 오더가 없을 때
    // 기존 _ganttQaPendingGrEbelnAsk 텍스트 대기 대신 인라인 폼으로 대체.
    window._ganttQaGrEbelnForm = null; // {id}

    window._ganttQaRenderGrEbelnFormHtml = function(form) {
        const id = form.id;
        const _en = window._currentLang === 'en';
        const inpSt = 'flex:1; min-width:140px; font-size:12px; padding:5px 8px; border:1px solid #ccc; border-radius:5px; box-sizing:border-box;';
        let html = '<div style="background:#f8f9fa; border:1px solid #dee2e6; border-radius:8px; padding:12px; margin-top:6px;">';
        html += '<div style="font-size:11px; color:#555; margin-bottom:8px;">' + (_en ? '📦 Enter the purchase order number:' : '📦 입고 처리할 구매오더 번호를 입력하세요:') + '</div>';
        html += '<div style="display:flex; gap:6px; align-items:center; flex-wrap:wrap;">';
        html += '<input id="grf-ebeln-' + id + '" type="text" placeholder="' + (_en ? 'e.g. 9100019568' : '예: 9100019568') + '" style="' + inpSt + '" onkeydown="if(event.key===\'Enter\'){window._ganttQaSubmitGrEbelnForm(\'' + id + '\');}" />';
        html += '<button onclick="window._ganttQaSubmitGrEbelnForm(\'' + id + '\')" style="font-size:12px; padding:5px 14px; background:#1971c2; color:#fff; border:none; border-radius:6px; cursor:pointer; white-space:nowrap;">&#128230; ' + (_en ? 'Process' : '입고 처리') + '</button>';
        html += '</div></div>';
        return html;
    };

    window._ganttQaSubmitGrEbelnForm = async function(formId) {
        if (!window._ganttQaGrEbelnForm || window._ganttQaGrEbelnForm.id !== formId) return;
        const el = document.getElementById('grf-ebeln-' + formId);
        const v = el ? el.value.trim().replace(/\s/g, '') : '';
        if (!v) { if (window.showToast) window.showToast(window._t('오더번호를 입력해주세요.', 'Please enter the PO number.')); return; }
        window._ganttQaGrEbelnForm = null;
        window._ganttQaPendingGrEbelnAsk = false;
        window._ganttQaHistory.push({ role: 'user', text: v + window._t(' 입고 처리해줘', ' goods receipt') });
        window._renderGanttQaMessages();
        await window._ganttQaRunGoodsReceipt(v);
        const input = document.getElementById('gantt-qa-input');
        if (input) input.focus();
    };

    // 📋 [2026-09-16 신규, 사용자 요청] "이전 내용(복사 붙여넣기) 이어서" — PDF를 다시 첨부하지
    // 않고, 이전 AI 답변(예: 품목 확인 요약)이나 원본 문서 텍스트를 그대로 복사해 붙여넣기만
    // 해도 구매오더 추출을 이어갈 수 있게 한다. 이미 PO draft가 진행 중이거나(그 흐름이
    // 우선) 파일이 첨부돼 있으면(첨부가 항상 우선 — 위 "새 첨부 우선" 규칙과 동일한 이유)
    // 이 경로는 관여하지 않는다 — 순수하게 "아무 draft도 없는 상태에서 PO스러운 텍스트를
    // 붙여넣었을 때" 새 추출을 시작하는 진입점 하나만 추가하는 것. 짧은 일반 질문까지 오인하지
    // 않도록 최소 길이(40자)와 PO 문서 특유의 키워드+숫자 동시 존재를 요구함.
    window._ganttQaExtractPastedPoContext = function(text) {
        if (!text) return false;
        const trimmed = text.trim();
        if (trimmed.length < 40) return false;
        if (window._ganttQaPoDraft) return false;
        if (window._ganttQaPendingAttachments && window._ganttQaPendingAttachments.length) return false;
        // 🐛🐛 [2026-09-17 실사용 버그수정] "133025,133026 자재내역 확인해줘"로 받은 품목 내역
        // 조회 결과(📦 자재번호 / 품목: .../ 품목2: ...)를 사용자가 그대로 복사해서 다른 질문에
        // 붙여넣었더니("앞에서 확인한 품번\n📦 133025\n품목: ...") 이 함수가 그걸 세금계산서/
        // 거래명세서로 오인해 조용히 구매오더(PO) draft를 시작해버린 사고 — 원인은 마커 정규식에
        // 있던 "품목" 단어가 너무 느슨했다는 것: 실제 세금계산서/거래명세서뿐 아니라 이 앱 자신의
        // "품목 내역 조회" 기능이 매번 쓰는 "품목:"/"품목2:" 라벨과도 겹쳐서, 이 앱이 방금 자기가
        // 출력한 답을 사용자가 그대로 복사해 붙여넣기만 해도 오발동했다("붙여넣기 이어하기"는
        // 원래 PO 흐름 전용 기능인데 무관한 기능의 출력까지 삼켜버린 것). **수정**: ① 마커에서
        // "품목" 단독 단어를 빼고 실제 세금계산서류 문서에서만 나오는 더 구체적인 단어들만 남김
        // (사업자등록번호는 거의 모든 한국 세금계산서/거래명세서에 있으므로 이것만으로도 커버율은
        // 충분함). ② 방어를 한 겹 더 — 이 앱이 자기 응답에 "📦"로 시작하는 형식을 쓰는 곳은
        // 품목 내역 조회 기능이 유일하므로, 붙여넣은 텍스트가 "📦"로 시작하면(=이 앱 자신의
        // 출력을 그대로 되붙여넣은 경우) 다른 마커와 무관하게 무조건 PO 붙여넣기로 보지 않는다.
        if (/^📦/.test(trimmed)) return false;
        const markerRe = /(사업자등록번호|공급자|공급받는자|세금계산서|거래명세서|견적서|Invoice|Vendor)/i;
        if (!markerRe.test(trimmed)) return false;
        return /\d{2,}/.test(trimmed);
    };

    // PDF 텍스트(들)에서 품목 정보를 AI로 추출 — 다중 항목 전부 추출, 임시코드는 AI가 표를
    // 보고 가장 가까운 것을 제안(애매하면 사람이 확인). correctionNote가 있으면 이전 추출
    // 결과에 대한 사람의 정정 지시를 같이 실어 재추출한다(별도 파싱 로직 없이 AI에게 다시
    // 맡기는 방식 — 승인원 표지의 "재질문" 패턴과 달리 여기선 자유서술 정정이 더 유용해서
    // AI 재호출로 단순화).
    // 🐛 [2026-09-15 버그수정] 거래명세서(전자세금계산서보다 컬럼이 많은 표 — 날짜/품목/규격/
    // 수량/단가/공급가액/세액/합계)를 첨부했을 때 두 가지 위험을 실사용으로 확인해서 프롬프트에
    // 명시적 지시를 추가함: ① 공급자(우리에게 파는 쪽)와 공급받는자(우리 회사 자신, 항상
    // "주식회사 코텍"류)의 사업자등록번호가 문서에 나란히 나와서, AI가 잘못하면 우리 회사
    // 번호를 뽑아버릴 위험 — 반드시 "공급자" 쪽 번호를 쓰라고 명시. ② "단가"(품목 1개당
    // 가격)와 "공급가액"(단가×수량, 그 줄의 합계)이 따로 있는 문서에서 공급가액을 단가로
    // 착각하면 SAP에 수량만큼 부풀려진 단가가 들어갈 뻔한 위험 — 반드시 "단가"(1개당 가격)를
    // 쓰라고 명시하고, 검산 힌트(단가×수량≈공급가액)를 덧붙여 self-check를 유도함.
    window._ganttQaExtractPoItemsViaAi = async function(apiKey, attachments, correctionNote) {
        const { tempLines, purposeLines } = window._ganttQaPoOptionsTableText();
        // 이미지 기반 PDF(텍스트 레이어 없음)인지 확인 — imageParts가 있으면 AI 비전으로 분기
        const _imgAtt = attachments.find(function(a) { return a.imageParts && a.imageParts.length; });
        const _allImageParts = _imgAtt ? _imgAtt.imageParts : null;
        const _textAtts = attachments.filter(function(a) { return !a.imageParts; });
        const attachText = _textAtts.map(function(a) { return '[첨부파일: ' + a.name + ']\n' + a.text; }).join('\n\n---\n\n');
        const correctionBlock = correctionNote ? '\n\n[사람의 정정 지시 — 이전 추출 결과 대신 이 지시를 반영해서 다시 추출할 것]\n' + correctionNote : '';
        // 이미지 PDF: 텍스트 대신 "첨부 이미지를 분석하라"는 안내로 대체
        const _sourceSection = _allImageParts
            ? '\n[분석 대상]\n첨부된 이미지(PDF 페이지)를 직접 보고 위 정보를 추출하세요.'
            : '\n[PDF 원문]\n' + attachText;
        const prompt = (_allImageParts
            ? '다음 이미지(들)는 전자세금계산서/거래명세서/견적서 PDF의 페이지입니다. 이미지를 직접 분석해 아래 정보를 JSON 객체 하나로만 정확히 응답하세요(설명 문구·코드블록 표시 없이 JSON만):'
            : '다음은 전자세금계산서/거래명세서/견적서 등 PDF에서 추출한 원문 텍스트입니다. 아래 정보를 JSON 객체 하나로만 정확히 응답하세요(설명 문구·코드블록 표시 없이 JSON만):'
        ) + `
{
  "bizRegNo": "공급자 사업자등록번호(숫자만, 하이픈 제거) — 반드시 10자리, 형식 NNN-NN-NNNNN",
  "invoiceDate": "작성일자(YYYYMMDD 8자리 숫자)",
  "vendorName": "공급자(협력사) 상호",
  "currency": "청구 통화 코드 — 문서 하단 합계/공급가액이 원화(₩ 또는 원)로 표기되면 KRW, 달러($)로 표기되면 USD. 단가가 달러이더라도 합계가 원화이면 KRW. 불명확하면 KRW.",
  "items": [
    {"desc": "품목명(원문 그대로)", "qty": 숫자, "unitPrice": 숫자(통화 단위 그대로, 콤마 제거), "supplyAmount": 숫자(그 줄의 공급가액/합계 금액 — 반드시 원화KRW로, USD 단가라면 환율 적용 후 원화값, 없으면 0), "tempCode": "아래 임시코드 표에서 이 품목과 가장 가까운 코드 하나"}
  ],
  "exchangeRate": 문서에 적힌 적용환율 숫자(KRW/달러, 예: 1358.4. 없으면 0),
  "totalSupplyAmount": 문서 하단의 공급가액 합계 숫자(KRW, 없으면 0),
  "totalVat": 문서 하단의 부가세 합계 숫자(없으면 0),
  "totalAmount": 문서 하단의 최종 합계 금액 숫자(공급가액+부가세, 없으면 0),
  "note": "페이지를 일부만 사용했거나 애매해서 넘어간 부분이 있으면 한 문장으로, 없으면 빈 문자열"
}
⚠️ 중요 — 반드시 지킬 것:
1. 문서에 회사 정보가 두 개(우리 회사와 상대 회사) 나란히 있으면, bizRegNo/vendorName은
   반드시 우리 회사가 아닌 **상대 회사(물건을 파는 쪽, 공급자)** 정보로만 채우세요.
   ⚠️⚠️ **가장 확실한 판별 방법**: 우리 회사는 거의 항상 상호가 "(주)코텍"/"주식회사 코텍"
   입니다 — 이 이름이 보이면 그건 100% 우리 회사(공급받는자)이니 bizRegNo/vendorName에
   **절대 이 정보를 쓰지 말고, 반대쪽(공급자) 회사 정보**를 쓰세요. "공급자"/"공급받는자"
   라벨이 PDF 추출 중 깨졌다면 상호 "코텍" 여부로 판단하세요.
   ⚠️ 박스형 칸에 한 칸씩 들어간 숫자는 인접한 다른 숫자와 절대 혼동하지 마세요 — PDF에서
   실제로 읽히는 숫자를 자리 하나도 틀리지 않고 정확히 그대로 추출하세요(코드에서 별도
   검증합니다).
   ⚠️ bizRegNo 추출 시 "등록번호", "공급자"/"공급자 등록번호" 라벨 옆/아래에 있는 숫자를 찾으세요.
   ⚠️⚠️ **날짜(YYYYMMDD, 예: 20260917)와 사업자등록번호(NNN-NN-NNNNN, 예: 113-81-76523)를
   절대 혼동하지 마세요** — 사업자등록번호는 10자리이고 절대 연도(2026, 2025 등)로 시작하지
   않습니다. 작성일자(년/월/일)가 보이면 그건 invoiceDate에만 넣고 bizRegNo에 쓰지 마세요.
2. "단가"(품목 1개당 가격)와 "공급가액"/"합계"(단가에 수량을 곱한 그 줄의 합계 금액)가
   문서에 따로 있으면, unitPrice에는 반드시 "단가"(1개당 가격)만 넣으세요 — "공급가액"이나
   "합계"를 넣으면 안 됩니다. 헷갈리면 unitPrice × qty 가 그 줄의 "공급가액"과 거의 같아야
   한다는 걸로 검산해서 맞는 값을 고르세요(수량이 1이면 단가와 공급가액이 같으므로 문제
   없음).
   ⚠️ 단가 칸이 비어 있거나 0인데 공급가액과 수량이 있으면:
   - unitPrice = 공급가액 ÷ 수량 으로 직접 계산해서 넣으세요(소수점 둘째 자리까지 그대로 — 반올림하지 마세요. 예: 643882÷2000=321.941 → 321.94).
   - 수량을 임의로 1로 바꾸면 절대 안 됩니다(qty는 문서에 있는 실제 수량 그대로).
   - 공급가액을 그대로 unitPrice에 넣으면 절대 안 됩니다(수량이 1보다 크면 단가가 아님).
   - 소수점을 정수로 반올림하면 SAP 금액 불일치가 생겨 처리가 안 됩니다(반드시 소수점 유지).
3. tempCode는 품목명에 임시코드 표의 분류를 짐작할 수 있는 명확한 단서(예: "Panel"/
   "LCM"/"PCB"/"TSP"/"Glass"/"Frame"/"포장" 등)가 있을 때만 채우세요. 품번(part number)만
   있거나 "CABLE ASSY" 같은 일반 부품명이라 표의 13개 분류 중 어디에 해당하는지 확신할
   수 없으면 **절대 추측해서 채우지 말고 빈 문자열("")로 남겨두세요** — 사람이 직접
   확인해야 합니다.
4. 문서에 페이지/표가 여러 개일 수 있습니다. **최대 3페이지까지 품목 표를 이어서 추출하세요.**
   - 같은 문서의 연속된 품목 표라면(예: 1페이지 품목 1~9, 2페이지 품목 10~18) 페이지를 이어붙여 전부 items에 넣으세요.
   - 다른 페이지가 같은 품목을 다른 표 형식으로 **반복**한 것이면 그냥 무시하세요(중복으로 두 번 세지 말 것).
   - 4페이지 이상이면 앞 3페이지까지만 추출하고, note에 "총 N페이지 중 3페이지까지 추출"이라고 적으세요.
   - 페이지를 건너뛰거나 일부만 쓴 경우 note에 이유를 한 문장으로 적으세요.
5. 문서 대부분은 KRW(원)이지만, "USD"/"US$"/"$" 같은 표시가 명확히 있으면 그 통화로
   판단하세요(단가/합계 옆에 붙은 통화 기호·코드를 확인). 통화 표시가 전혀 없거나
   애매하면 기본값인 "KRW"로 두세요 — 추측해서 USD로 단정하지 마세요.
품목이 여러 개면 items 배열에 전부 넣으세요(하나도 빠뜨리지 말 것).

[임시코드 표]
${tempLines}
${correctionBlock}
${_sourceSection}`;
        // 503 "high demand" 자동 재시도 (최대 2회 추가, 5s·10s 대기)
        let result;
        for (let _attempt = 0; _attempt <= 2; _attempt++) {
            result = await window.callAiBackend(apiKey, prompt, _allImageParts ? { imageParts: _allImageParts } : {});
            if (result.ok) break;
            const _em = (result.error && result.error.message) ? result.error.message : String(result.error || '');
            if (_attempt < 2 && (_em.includes('503') || /overload|high demand/i.test(_em))) {
                const _wait = 5000 * (_attempt + 1);
                if (window._ganttQaHistory) {
                    const _last = window._ganttQaHistory[window._ganttQaHistory.length - 1];
                    if (_last && _last.pending) { _last.text = '⏳ ' + window._t('AI 서버 과부하(503) — ' + (_wait / 1000) + '초 후 재시도 중...', 'AI server busy (503) — retrying in ' + (_wait / 1000) + 's...'); if (window._renderGanttQaMessages) window._renderGanttQaMessages(); }
                }
                await new Promise(function(r) { setTimeout(r, _wait); });
                continue;
            }
            break;
        }
        if (!result.ok) throw result.error || new Error('AI 추출 실패');
        const text = window._extractGanttQaAiText(result);
        const m = text.match(/\{[\s\S]*\}/);
        if (!m) throw new Error(window._t('AI 응답에서 JSON을 찾지 못했습니다.', 'Could not find JSON in the AI response.'));
        let parsed;
        try { parsed = JSON.parse(m[0]); } catch (e) { throw new Error(window._t('AI 응답 JSON 파싱에 실패했습니다: ', 'Failed to parse the AI response JSON: ') + e.message); }
        if (!parsed.items || !parsed.items.length) throw new Error(window._t('PDF에서 품목을 추출하지 못했습니다.', 'Could not extract any line items from the PDF.'));

        // bizRegNo 정규화: AI가 하이픈을 남기거나 공백을 포함하면 10자리 검증이 실패하므로 숫자만 추출
        if (parsed.bizRegNo) parsed.bizRegNo = String(parsed.bizRegNo).replace(/\D/g, '');

        // 💡 [2026-09-16 신규] 통화 코드 정규화 — AI가 "원"/"₩"/소문자 등으로 답하거나
        // 아예 빠뜨릴 수 있어, KRW/USD 두 가지로만 정리하고 그 외/누락은 KRW로 기본값 처리.
        const rawCurrency = (parsed.currency || '').toString().trim().toUpperCase();
        parsed.currency = (rawCurrency === 'USD' || rawCurrency === 'US$' || rawCurrency === '$') ? 'USD' : 'KRW';

        // 🐛🐛 [2026-09-16 실사용 버그수정] 프롬프트의 "코텍이면 절대 협력사로 쓰지 말 것"
        // 지시를 AI가 실제로 무시하고 우리 회사(코텍) 번호를 그대로 협력사로 뽑는 사고가
        // 실사용에서 확인됨(세로쓰기 라벨이 깨져서 AI가 어느 쪽이 "공급자"인지 헷갈린 것으로
        // 추정) — 프롬프트 지시만으로는 못 믿으므로, 코드 레벨에서 한 번 더 검증한다.
        // bizRegNo가 코텍 자기 번호(1308144628)와 같으면, 첨부 원문에서 정규식으로 다른
        // 사업자등록번호(NNN-NN-NNNNN 패턴)를 직접 찾아 대체한다 — 라벨 텍스트는 세로쓰기로
        // 깨져도 번호 자체(숫자+하이픈)는 보통 가로쓰기라 훼손되지 않고 그대로 남아있어
        // 이 방식이 AI의 판단보다 신뢰도가 높다.
        const KORTEK_BIZ_NO = '1308144628'; // (주)코텍 자기 회사 사업자등록번호(130-81-44628) — 절대 협력사로 쓰면 안 됨
        // 🐛 [2026-11-13 실사용 버그수정] 코텍 번호만 걸러서는 부족했다 — 전자세금계산서엔
        // 발급업무를 대행하는 중개 플랫폼(더존비즈온 등)의 사업자번호도 "[134-81-08473]"처럼
        // 공급자/공급받는자 둘 다 아닌 독립된 토큰으로 찍혀 있어서, 구조적 정규식이 이걸
        // "공급자 번호"로 오인했다(실측: 정림전자 전자세금계산서, 실제 공급자 번호는 텍스트에
        // 아예 없는데 더존비즈온 번호가 구조적으로 멀쩡해 보여 먼저 집혔다). 이런 "공급자가
        // 절대 될 수 없는" 번호는 CLAUDE.md가 허용한 가드레일(사업자번호 제외)이라 하드코딩.
        const DOUZONE_BIZ_NO = '1348108473'; // (주)더존비즈온 — 전자세금계산서 발급대행사, 공급자 아님
        const _NON_SUPPLIER_BIZ_NOS = [KORTEK_BIZ_NO, DOUZONE_BIZ_NO];
        const normalizedBizNo = (parsed.bizRegNo || '').replace(/\D/g, '');
        if (normalizedBizNo === KORTEK_BIZ_NO) {
            const combinedText = attachments.map(function(a) { return a.text || ''; }).join('\n');
            // 🐛 [2026-11-13 실사용 버그수정] 앞뒤 경계(숫자·하이픈이 아닌 자리) 없이 그냥
            // `/\d{3}-?\d{2}-?\d{5}/`만 쓰면, 하이픈이 **optional**이라 "승인번호:
            // 20261111-41000096-60847705" 같은 더 긴 숫자+하이픈 토큰 한가운데서도
            // 10자리를 슬쩍 집어 올 수 있다(하이픈이 3번째·5번째 자리가 아니어도 그냥 건너뛰고
            // 매칭됨) — 실제로 전혀 무관한 승인번호 조각을 사업자등록번호로 오인한 사고.
            // `(?<![\d-])...(?![\d-])`로 "숫자·하이픈이 아닌 경계"를 양쪽에 강제해 독립된
            // 토큰만 받는다(긴 숫자+하이픈 뭉치 안쪽은 아예 후보에서 빠짐).
            const allBizNos = (combinedText.match(/(?<![\d-])\d{3}-?\d{2}-?\d{5}(?![\d-])/g) || [])
                .map(function(s) { return s.replace(/-/g, ''); })
                .filter(function(n) { return n.length === 10 && _NON_SUPPLIER_BIZ_NOS.indexOf(n) === -1; });
            const candidate = allBizNos[0];
            const warnNote = candidate
                ? window._t(`⚠️ AI가 처음엔 우리 회사(코텍) 사업자등록번호를 협력사로 잘못 추출해서, 문서에서 찾은 다른 사업자등록번호(${candidate})로 자동 정정했습니다 — 협력사명도 다시 확인해주세요.`, `⚠️ The AI initially extracted our own (KORTEK's) business registration number as the vendor — auto-corrected to another number found in the document (${candidate}). Please double-check the vendor name too.`)
                : window._t('⚠️ 공급자 사업자등록번호를 우리 회사(코텍) 번호로 잘못 추출한 것 같은데, 문서에서 다른 번호를 찾지 못했습니다 — 직접 확인해서 알려주세요.', "⚠️ The extracted supplier's business registration number looks like our own (KORTEK's), but no other number was found in the document — please verify and provide the correct one.");
            if (candidate) {
                parsed.bizRegNo = candidate;
                if (parsed.vendorName && parsed.vendorName.indexOf('코텍') !== -1) parsed.vendorName = ''; // 확실치 않으니 비워서 사람이 채우게
            } else {
                parsed.bizRegNo = '';
                parsed.vendorName = '';
            }
            parsed.note = parsed.note ? parsed.note + ' ' + warnNote : warnNote;
        }

        // [2026-09-28] 추가 검증: AI가 환각한 번호(원문에 없는 번호)를 원문 digit-stream에서
        // 직접 재탐색해 자동 정정한다.
        // 실사례: 공급자 113-81-76523 → 프롬프트에 박힌 "130-81-44628" 패턴에 끌려 AI가
        //   1308176523으로 오독 → KORTEK 정확 일치 체크(===)를 통과해 버림.
        var _ct2 = attachments.map(function(a) { return a.text || ''; }).join('\n');
        var _td2 = _ct2.replace(/\D/g, ''); // digit-only 스트림
        var _norm2 = (parsed.bizRegNo || '').replace(/\D/g, '');
        // 연도처럼 보이는 번호는 날짜(invoiceDate)를 오인한 것으로 판정
        // 한국 사업자등록번호 앞 3자리는 세무서 코드(100~799 범위)라 1900~2099(연도)로 시작하지 않는다
        var _looksLikeYear = /^(?:19|20)\d{2}/.test(_norm2);
        // 이미지 기반 PDF(_td2 = '')는 원문 텍스트가 없어 digit-stream으로 검증 불가 → 환각 체크 건너뜀
        if (_td2 && _norm2 && _norm2 !== KORTEK_BIZ_NO && (!_td2.includes(_norm2) || _looksLikeYear)) {
            // AI 번호가 원문 digit-stream에 없음 → 환각으로 판정, 원문에서 구조적으로(하이픈
            // 위치가 그대로 보존된) 패턴만 재탐색한다. 🐛🐛 [2026-11-13 실사용 버그수정] 여기서
            // 바로 "하이픈 없이 전체 digit-stream 슬라이딩"까지 하던 걸 뺐다 — 실제 사고(정림전자
            // 전자세금계산서): 등록번호 자체가 원문에 아예 없는데, 이 슬라이딩이 "승인번호:
            // 20261111-41000096-60847705"의 digit-stream 한가운데서 "6111141000"을 멋대로
            // 집어 "자동 정정됐다"고 확신에 찬 오답을 냈다(문서 전체 숫자를 이어붙여 슬라이딩하니
            // 사업자번호와 무관한 아무 10자리나 걸릴 수 있음). 이 와일드 슬라이딩은 신뢰도가
            // 가장 낮으므로 **아래 비전 재확인이 다 실패했을 때만 쓰는 최후 수단**으로 내린다.
            // (?<![\d-])...(?![\d-]) — 위 코텍 번호 복구 블록과 같은 이유로 경계를 강제한다.
            var _cands2 = (_ct2.match(/(?<![\d-])\d{3}-?\d{2}-?\d{5}(?![\d-])/g) || [])
                .map(function(s) { return s.replace(/-/g, ''); })
                .filter(function(n) { return n.length === 10 && _NON_SUPPLIER_BIZ_NOS.indexOf(n) === -1; });
            parsed.bizRegNo = _cands2[0] || '';
            if (parsed.bizRegNo) {
                var _warnH = window._t(
                    '⚠️ AI가 추출한 사업자등록번호(' + _norm2 + ')가 문서 원문에 없어 자동 정정했습니다(' + parsed.bizRegNo + ') — 협력사명도 다시 확인해주세요.',
                    '⚠️ The biz reg no from AI (' + _norm2 + ') was not in the raw document; auto-corrected to (' + parsed.bizRegNo + '). Please verify the vendor name.'
                );
                parsed.note = parsed.note ? parsed.note + ' ' + _warnH : _warnH;
            }
        }

        // 🆕🆕 [2026-11-12, 사용자 제보] 텍스트에 사업자등록번호 숫자가 "아예" 없는 PDF —
        // 실사례: 더존비즈온 전자세금계산서 중 등록번호 칸이 박스형 서브셋 폰트/이미지로
        // 찍혀 pdf.js 텍스트 레이어에 아예 안 잡히는 경우(공급자·공급받는자 둘 다 숫자가
        // 통째로 빔, 다른 항목은 텍스트로 멀쩡히 뽑힘). 위 "환각 복구"(구조적 정규식 재탐색)도
        // 원문에 숫자 자체가 없으니(또는 AI가 처음부터 솔직하게 빈 문자열로 답해서) 못 찾는다
        // — 그래서 **텍스트가 아니라 이미지로 한 번 더 같은 페이지를 보여주고 그 번호만**
        // 다시 묻는다(품목/날짜는 이미 텍스트로 뽑혔으니 재추출 안 함, AI 호출 1회 추가뿐).
        // 실패해도 조용히 넘어가 아래 "최후 수단"(전체 digit-stream 슬라이딩) → 그마저 없으면
        // 기존 "미확인 → 사람에게 안내" 경로(_ganttQaPoFindMissingBizNoDocs)로 떨어진다.
        if (!parsed.bizRegNo && !_allImageParts) {
            var _srcFile = attachments[0] && attachments[0].file;
            if (_srcFile && typeof window._pcRenderPdfAsImages === 'function') {
                try {
                    var _visionImgs = await window._pcRenderPdfAsImages(_srcFile, { maxPages: 1, scale: 2 });
                    if (_visionImgs && _visionImgs.length) {
                        var _visionPrompt = '아래 이미지는 전자세금계산서/거래명세서/견적서 PDF 페이지입니다. "공급자"(물건을 파는 쪽 — 우리 회사 "(주)코텍"/"주식회사 코텍"이 아닌 반대쪽)의 사업자등록번호만 찾아 JSON 하나로만 답하세요(설명 문구·코드블록 표시 없이 JSON만):\n{"bizRegNo":"숫자만 10자리(하이픈 제거), 못 찾으면 빈 문자열","vendorName":"공급자 상호, 못 찾으면 빈 문자열"}\n⚠️ "(주)코텍"/"주식회사 코텍" 쪽 번호는 절대 쓰지 마세요 — 그건 우리 회사(공급받는자)입니다. 반드시 반대쪽(공급자) 번호만 답하세요.';
                        var _vres = await window.callAiBackend(apiKey, _visionPrompt, { imageParts: _visionImgs });
                        if (_vres.ok) {
                            var _vtext = window._extractGanttQaAiText(_vres);
                            var _vm = _vtext.match(/\{[\s\S]*\}/);
                            if (_vm) {
                                var _vparsed = JSON.parse(_vm[0]);
                                var _vnum = String(_vparsed.bizRegNo || '').replace(/\D/g, '');
                                if (_vnum.length === 10 && _NON_SUPPLIER_BIZ_NOS.indexOf(_vnum) === -1) {
                                    parsed.bizRegNo = _vnum;
                                    if (!parsed.vendorName && _vparsed.vendorName) parsed.vendorName = _vparsed.vendorName;
                                    var _visionNote = window._t(
                                        '📷 사업자등록번호가 텍스트로 안 뽑혀 이미지로 다시 확인했습니다(' + _vnum + ') — 꼭 맞는지 확인해주세요.',
                                        '📷 Biz. reg. no. wasn\'t extractable as text; recovered it by re-analyzing the page image (' + _vnum + ') — please double-check.'
                                    );
                                    parsed.note = parsed.note ? parsed.note + ' ' + _visionNote : _visionNote;
                                }
                            }
                        }
                    }
                } catch (_vErr) {
                    console.warn('[사업자등록번호 비전 재확인 실패]', _vErr);
                }
            }
        }

        // 🐛 [2026-11-13] 최후 수단 — 하이픈 없이 전체 digit-stream을 슬라이딩해 10자리를
        // 찾는다(박스형 PDF에서 하이픈이 통째로 날아간, 그래도 숫자 자체는 텍스트에 있는 옛
        // 실사례 대응). ⚠️ 신뢰도가 가장 낮다(문서 전체 숫자를 이어붙여 보는 것이라 사업자번호와
        // 무관한 10자리가 걸릴 수 있음, 2026-11-13 오탐 실사례) — 그래서 구조적 재탐색과 비전
        // 재확인이 **둘 다** 실패했을 때만 쓴다.
        if (!parsed.bizRegNo && _td2) {
            for (var _ki = 0; _ki <= _td2.length - 10; _ki++) {
                var _s = _td2.substring(_ki, _ki + 10);
                if (_s[0] !== '0' && _NON_SUPPLIER_BIZ_NOS.indexOf(_s) === -1) {
                    parsed.bizRegNo = _s;
                    var _warnLast = window._t(
                        '⚠️ 사업자등록번호를 문서 숫자 나열에서 추정했습니다(' + _s + ') — 신뢰도가 낮으니 꼭 직접 확인해주세요.',
                        '⚠️ The biz reg no was guessed from the raw digit stream (' + _s + ') — low confidence, please verify manually.'
                    );
                    parsed.note = parsed.note ? parsed.note + ' ' + _warnLast : _warnLast;
                    break;
                }
            }
        }

        // [2026-09-29] 단가 검산: AI가 단가 공란인 품목의 unitPrice를 공급가액으로 잘못 넣거나
        // 수량을 임의로 1로 세팅했을 수 있으므로, supplyAmount vs unitPrice×qty 불일치 시 자동 보정.
        // 보정 전에 원래 AI 추출 단가(USD 등 외화일 수 있음)를 저장 — 환율 검산에서 재사용
        parsed.items.forEach(function(item) { item._origUnitPrice = item.unitPrice; });
        var _unitPriceFixNotes = [];
        parsed.items.forEach(function(item) {
            var sa = Number(item.supplyAmount) || 0;
            var qty = Number(item.qty) || 0;
            var up = Number(item.unitPrice) || 0;
            if (sa <= 0 || qty <= 0) return; // 검산 불가
            // [2026-09-30 버그수정] 소수점 단가(예: 321.94)를 반올림하면 SAP 금액 불일치 →
            //   computed는 소수점 그대로 비교, 허용오차는 환율 반올림 등 ₩2~₩5 허용(기존 1%)
            var computed = Math.round(up * qty * 100) / 100; // 소수점 2자리 유지
            var diff = Math.abs(computed - sa);
            var tolerance = Math.max(5, Math.round(sa * 0.001)); // 0.1% 또는 최소 ₩5 (환율 반올림 허용)
            if (diff > tolerance) {
                // unitPrice×qty ≠ supplyAmount → 단가 역산으로 보정(소수점 2자리 유지)
                var corrected = Math.round((sa / qty) * 100) / 100;
                _unitPriceFixNotes.push(window._t(
                    '⚠️ [단가 자동 보정] "' + item.desc.substring(0, 20) + '": AI 추출 단가(' + up + ') × 수량(' + qty + ') ≠ 공급가액(' + sa.toLocaleString() + ') → 단가를 ' + corrected + '으로 자동 정정했습니다.',
                    '⚠️ [Auto unit-price fix] "' + item.desc.substring(0, 20) + '": AI unit price(' + up + ') × qty(' + qty + ') ≠ supply amount(' + sa.toLocaleString() + ') → auto-corrected unit price to ' + corrected + '.'
                ));
                item.unitPrice = corrected;
            }
        });
        if (_unitPriceFixNotes.length > 0) {
            parsed.note = (_unitPriceFixNotes.join(' ') + (parsed.note ? ' ' + parsed.note : ''));
        }

        // [2026-09-30] 환율이 있는 문서 = 합계/단가가 원화로 청구 → SAP 발주서 통화를 KRW로 강제
        // (AI가 단가의 $기호를 보고 USD로 잘못 판정해도, 환율로 이미 원화로 환산됐으므로 KRW가 맞음)
        if ((Number(parsed.exchangeRate) || 0) > 0) {
            parsed.currency = 'KRW';
        }

        // [2026-09-30 신규] 검산: 공급가액/부가세/합계 교차 검증 + USD 환율 검산
        // → 사람이 "확인" 전에 금액 일관성을 한눈에 확인할 수 있도록 _ganttQaPoSummaryText에 표시됨.
        var _csDocSupply = Number(parsed.totalSupplyAmount) || 0;
        var _csDocVat    = Number(parsed.totalVat) || 0;
        var _csDocTotal  = Number(parsed.totalAmount) || 0;
        var _csRate      = Number(parsed.exchangeRate) || 0;
        var _csComputedSupply = parsed.items.reduce(function(s, it) {
            return s + (Number(it.supplyAmount) || 0);
        }, 0);
        var _csChecks = [];
        var _csAllOk = true;

        // ① 공급가액 검산
        if (_csDocSupply > 0) {
            var _csTolS = Math.max(10, Math.round(_csDocSupply * 0.005)); // 0.5% 또는 최소 ₩10
            var _csDiffS = Math.abs(Math.round(_csComputedSupply) - _csDocSupply);
            var _csOkS = _csDiffS <= _csTolS;
            if (!_csOkS) _csAllOk = false;
            _csChecks.push({ type: 'supply', ok: _csOkS, docVal: _csDocSupply, computedVal: Math.round(_csComputedSupply), diff: _csDiffS });
        }

        // ② 부가세 검산 (10% 여부)
        var _csBaseForVat = _csDocSupply || Math.round(_csComputedSupply);
        if (_csDocVat > 0 && _csBaseForVat > 0) {
            var _csComputedVat = Math.round(_csBaseForVat * 0.1);
            var _csDiffV = Math.abs(_csComputedVat - _csDocVat);
            var _csOkV = _csDiffV <= 2;
            if (!_csOkV) _csAllOk = false;
            _csChecks.push({ type: 'vat', ok: _csOkV, docVal: _csDocVat, computedVal: _csComputedVat, diff: _csDiffV });
        }

        // ③ 합계 검산 (공급가액 + 부가세)
        if (_csDocTotal > 0 && _csBaseForVat > 0) {
            var _csUsedVat = _csDocVat || Math.round(_csBaseForVat * 0.1);
            var _csComputedTotal = Math.round(_csBaseForVat) + Math.round(_csUsedVat);
            var _csDiffT = Math.abs(_csComputedTotal - _csDocTotal);
            var _csOkT = _csDiffT <= 2;
            if (!_csOkT) _csAllOk = false;
            _csChecks.push({ type: 'total', ok: _csOkT, docVal: _csDocTotal, computedVal: _csComputedTotal, diff: _csDiffT });
        }

        // ④ USD 환율 검산: AI가 추출한 원래 외화단가 × 환율 ≈ 문서 원화단가
        // (currency는 이미 KRW로 보정됐을 수 있으므로 exchangeRate 유무로 판단, _origUnitPrice 사용)
        if (_csRate > 0) {
            parsed.items.forEach(function(item) {
                var usdP = Number(item._origUnitPrice) || 0;
                var qty  = Number(item.qty) || 0;
                var sa   = Number(item.supplyAmount) || 0;
                if (usdP <= 0 || qty <= 0 || sa <= 0) return;
                var krwFromExch = Math.round(usdP * _csRate * 100) / 100;
                var krwFromDoc  = Math.round((sa / qty) * 100) / 100;
                var eTol = Math.max(1, Math.round(krwFromDoc * 0.005)); // 0.5% 또는 ₩1
                var eDiff = Math.abs(krwFromExch - krwFromDoc);
                var eOk = eDiff <= eTol;
                if (!eOk) _csAllOk = false;
                _csChecks.push({ type: 'exchange', ok: eOk, desc: (item.desc || '').substring(0, 20), usdPrice: usdP, rate: _csRate, krwComputed: krwFromExch, krwDoc: krwFromDoc, diff: eDiff });
            });
        }

        parsed.checksumResult = { ok: _csAllOk, checks: _csChecks, exchangeRate: _csRate };

        return parsed;
    };

    // 💡 [2026-09-17 신규, 사용자 요청] 세금계산서/거래명세서 "복수 처리" 지원 — opts.noInstructions
    // 를 추가해 배치 요약(_ganttQaPoBatchSummaryText)이 문서마다 이 함수를 재사용하면서 "확인/정정"
    // 안내 문구는 배치 전체에서 딱 한 번만 붙이게 한다(기본값 false — 기존 단일 문서 호출부는
    // 이 인자를 안 넘기므로 100% 하위호환).
    window._ganttQaPoSummaryText = function(draft, opts) {
        const _en = window._currentLang === 'en';
        const noInstructions = !!(opts && opts.noInstructions);
        const itemLines = draft.items.map(function(it, i) {
            const codeInfo = window._PO_TEMP_CODE_TABLE.find(function(r) { return r.code === it.tempCode; });
            // 🐛 [2026-09-15 버그수정] `it.tempCode || _en ? A : B` 는 연산자 우선순위 때문에
            // `(it.tempCode || _en) ? A : B`로 해석되어, _en이 true면 tempCode가 있어도
            // 항상 "(unmatched)"가 나오는 등 의도와 다르게 동작하던 버그 — 괄호로 명확히 고침.
            const codeLabel = codeInfo ? `${it.tempCode}(${codeInfo.desc})` : (_en ? '(unmatched)' : '(매칭 안 됨)');
            return `${i + 1}. ${it.desc} | ${_en ? 'qty' : '수량'}:${it.qty} | ${_en ? 'unit price' : '단가'}:${(it.unitPrice || 0).toLocaleString()} ${draft.currency || 'KRW'} | ${_en ? 'temp code' : '임시코드'}:${codeLabel}`;
        }).join('\n');
        // 💡 [2026-09-15 신규] 여러 페이지/표 중 일부만 기준으로 썼거나 건너뛴 부분이 있으면
        // AI가 남긴 note를 같이 보여준다("2페이지는 서로 다른 정보면 1페이지만 분석하고
        // 안내해달라"는 사용자 요청 반영).
        const noteLine = draft.note ? `\n\nℹ️ ${draft.note}` : '';
        // 💡 [2026-09-16 신규] 통화가 KRW가 아니면(USD 등) 확인 화면에서 눈에 띄게 별도로
        // 표시 — 품목별 단가 옆에도 이미 붙지만, "이 문서는 통화가 다르다"는 걸 놓치기 쉬워
        // 한 번 더 요약 상단에 강조한다.
        const currencyLine = (draft.currency && draft.currency !== 'KRW')
            ? window._t(`\n⚠️ 통화: ${draft.currency} (KRW가 아닙니다 — 맞는지 확인해주세요)`, `\n⚠️ Currency: ${draft.currency} (not KRW — please confirm this is correct)`)
            : '';
        // [2026-09-30 신규] 검산 결과 표시
        var checksumSection = '';
        var _csData = draft.checksumResult;
        if (_csData && _csData.checks && _csData.checks.length > 0) {
            var _csLines = _csData.checks.map(function(c) {
                if (c.type === 'supply') {
                    var _icon = c.ok ? '✅' : '❌';
                    return _icon + ' ' + window._t(
                        '공급가액: 문서 ' + c.docVal.toLocaleString() + '원 | 품목합산 ' + c.computedVal.toLocaleString() + '원' + (c.ok ? ' (일치)' : ' ← ⚠️ 차이 ' + c.diff.toLocaleString() + '원 — 단가/수량 확인 필요'),
                        'Supply: doc ₩' + c.docVal.toLocaleString() + ' | items sum ₩' + c.computedVal.toLocaleString() + (c.ok ? ' (match)' : ' ← ⚠️ diff ₩' + c.diff.toLocaleString() + ' — check unit prices/qty'));
                }
                if (c.type === 'vat') {
                    var _icon2 = c.ok ? '✅' : '⚠️';
                    return _icon2 + ' ' + window._t(
                        '부가세(10%): 문서 ' + c.docVal.toLocaleString() + '원 | 계산값 ' + c.computedVal.toLocaleString() + '원' + (c.ok ? ' (일치)' : ' ← 세율이 10%가 아닐 수 있음'),
                        'VAT(10%): doc ₩' + c.docVal.toLocaleString() + ' | computed ₩' + c.computedVal.toLocaleString() + (c.ok ? ' (match)' : ' ← tax rate may not be 10%'));
                }
                if (c.type === 'total') {
                    var _icon3 = c.ok ? '✅' : '❌';
                    return _icon3 + ' ' + window._t(
                        '합계: 문서 ' + c.docVal.toLocaleString() + '원 | 공급가액+부가세 ' + c.computedVal.toLocaleString() + '원' + (c.ok ? ' (일치)' : ' ← ⚠️ 불일치'),
                        'Total: doc ₩' + c.docVal.toLocaleString() + ' | supply+VAT ₩' + c.computedVal.toLocaleString() + (c.ok ? ' (match)' : ' ← ⚠️ mismatch'));
                }
                if (c.type === 'exchange') {
                    var _icon4 = c.ok ? '✅' : '⚠️';
                    return _icon4 + ' ' + window._t(
                        '환율검산[' + c.desc + ']: $' + c.usdPrice + ' × ' + c.rate + ' = ' + c.krwComputed + '원 | 문서 원화단가 ' + c.krwDoc + '원' + (c.ok ? ' (허용범위 내)' : ' ← 차이 ' + c.diff + '원'),
                        'Rate check[' + c.desc + ']: $' + c.usdPrice + ' × ' + c.rate + ' = ₩' + c.krwComputed + ' | doc KRW/unit ₩' + c.krwDoc + (c.ok ? ' (OK)' : ' ← diff ₩' + c.diff));
                }
                return '';
            }).filter(Boolean);
            if (_csLines.length > 0) {
                var _csHeader = _csData.ok
                    ? window._t('📊 검산: 전체 통과 ✅', '📊 Verification: all passed ✅')
                    : window._t('📊 검산: ⚠️ 불일치 항목 있음 — 확인 후 "확인" 또는 수정 지시를 주세요', '📊 Verification: ⚠️ mismatch found — review and reply "confirm" or provide corrections');
                checksumSection = '\n\n' + _csHeader + '\n' + _csLines.map(function(l) { return '  ' + l; }).join('\n');
            }
        }
        const header = window._t(
            `📜 PDF에서 추출한 내용입니다 — 확인해주세요:\n\n사업자등록번호: ${draft.bizRegNo || '(미확인)'}\n공급자: ${draft.vendorName || '(미확인)'}\n작성일자: ${draft.invoiceDate || '(미확인)'}${currencyLine}\n\n[품목 ${draft.items.length}건]\n${itemLines}${noteLine}${checksumSection}`,
            `📜 Extracted from the PDF — please review:\n\nBiz. reg. no.: ${draft.bizRegNo || '(not found)'}\nVendor: ${draft.vendorName || '(not found)'}\nInvoice date: ${draft.invoiceDate || '(not found)'}${currencyLine}\n\n[${draft.items.length} item(s)]\n${itemLines}${noteLine}${checksumSection}`
        );
        if (noInstructions) return header;
        return header + window._t(
            '\n\n내용이 맞으면 "확인"이라고 답해주세요. 틀린 부분이 있으면 어떻게 고쳐야 하는지 말씀해주세요(예: "2번 임시코드는 900201로 변경", "통화는 USD로 변경").',
            '\n\nReply "confirm" if this looks right, or tell me what to fix (e.g. "item 2\'s temp code should be 900201", "currency should be USD").'
        );
    };

    // 🆕 [2026-09-17 신규, 사용자 요청] 여러 건의 세금계산서/거래명세서를 "한 번에" 처리 —
    // 첨부된 파일마다 별도 문서(공급자/품목이 서로 다를 수 있음)로 보고 각각 추출한다.
    // 파일이 1개면 문서도 1개라 기존 단일 문서 동작과 100% 동일 — 아래 함수들은 전부
    // "문서가 여러 건일 수 있다"는 것만 다르고, 그 외 설계 원칙(드롭다운/버튼은 입력 방식만
    // 바꾸고 처리 로직은 자유서술 AI 재추출 경로를 그대로 재사용)은 기존 PO 흐름과 동일하다.
    window._ganttQaExtractPoDocumentsViaAi = async function(apiKey, attachments) {
        // [2026-09-28] 동시(Promise.allSettled) → 순차 처리 + 파일 간 4s 딜레이
        // 무료 API는 동시 호출이 몰리면 503 "high demand"를 즉시 반환 — 순차 처리로 스파이크를 방지.
        var docs = [];
        var errors = [];
        for (var i = 0; i < attachments.length; i++) {
            // 진행 상황을 pending 메시지에 실시간 반영
            if (attachments.length > 1 && window._ganttQaHistory) {
                var _hist = window._ganttQaHistory;
                var _last = _hist.length ? _hist[_hist.length - 1] : null;
                if (_last && _last.pending) {
                    _last.text = '⏳ ' + window._t(
                        '(' + (i + 1) + '/' + attachments.length + ') ' + attachments[i].name + ' 추출 중...',
                        '(' + (i + 1) + '/' + attachments.length + ') Extracting ' + attachments[i].name + '...');
                    if (window._renderGanttQaMessages) window._renderGanttQaMessages();
                }
            }
            if (i > 0) await new Promise(function(r) { setTimeout(r, 4000); }); // 파일 간 딜레이
            try {
                var doc = await window._ganttQaExtractPoItemsViaAi(apiKey, [attachments[i]], null);
                docs.push(doc);
            } catch (e) {
                errors.push(attachments[i].name + ': ' + ((e && e.message) ? e.message : String(e)));
            }
        }
        if (!docs.length) throw new Error(errors.join('; ') || window._t('품목 추출에 실패했습니다.', 'Failed to extract line items.'));
        return { docs: docs, errors: errors };
    };

    // 자유서술 정정 지시를 배치 전체(여러 문서)에 대해 한 번에 반영 — 기존 단일 문서
    // correctionNote 재추출과 같은 설계(별도 파서 없이 AI에게 이전 결과 + 지시를 다시 맡김)를
    // 문서 배열 단위로 확장한 것. "문서 N"이라는 표현을 1부터 시작하는 인덱스로 해석하도록
    // 프롬프트에 명시해 임시코드 드롭다운의 배치 합성 문구("문서 2의 1번 품목은 ...")와
    // 어휘를 맞췄다.
    window._ganttQaExtractPoDocumentsCorrectionViaAi = async function(apiKey, docs, correctionNote) {
        const { tempLines } = window._ganttQaPoOptionsTableText();
        const docsJson = JSON.stringify(docs.map(function(d) {
            return { bizRegNo: d.bizRegNo, invoiceDate: d.invoiceDate, vendorName: d.vendorName, currency: d.currency, items: d.items };
        }), null, 2);
        const prompt = `아래는 여러 건의 구매요청 문서에서 이미 추출된 결과(JSON 배열)입니다. 사람이 정정 지시를 줬습니다 — 그 지시를 반영해서 같은 구조의 JSON을 다시 만들어 응답하세요(설명 문구·코드블록 표시 없이 JSON만):
{"documents": [ {"bizRegNo":"공급자 사업자등록번호(숫자만)", "invoiceDate":"YYYYMMDD", "vendorName":"공급자 상호", "currency":"KRW 또는 USD", "items":[{"desc":"품목명","qty":숫자,"unitPrice":숫자,"tempCode":"임시코드 또는 빈 문자열"}]} ]}
⚠️ 문서 개수와 순서는 지시에서 명시적으로 추가/삭제/병합하라고 하지 않는 한 그대로 유지하세요. 지시에 나오는 "문서 N"/"N번 문서"는 1부터 시작하는 인덱스이니, 그 문서의 items 배열만 고치고 나머지 문서는 그대로 두세요.

[임시코드 표]
${tempLines}

[정정 지시]
${correctionNote}

[기존 추출 결과 — 문서 배열]
${docsJson}`;
        const result = await window.callAiBackend(apiKey, prompt, {});
        if (!result.ok) throw result.error || new Error(window._t('AI 재추출 실패', 'AI re-extraction failed'));
        const text = window._extractGanttQaAiText(result);
        const m = text.match(/\{[\s\S]*\}/);
        if (!m) throw new Error(window._t('AI 응답에서 JSON을 찾지 못했습니다.', 'Could not find JSON in the AI response.'));
        let parsed;
        try { parsed = JSON.parse(m[0]); } catch (e) { throw new Error(window._t('AI 응답 JSON 파싱에 실패했습니다: ', 'Failed to parse the AI response JSON: ') + e.message); }
        if (!parsed.documents || !parsed.documents.length) throw new Error(window._t('정정 결과에서 문서를 찾지 못했습니다.', 'No documents found in the correction result.'));
        parsed.documents.forEach(function(d, idx) {
            const rawCurrency = (d.currency || '').toString().trim().toUpperCase();
            d.currency = (rawCurrency === 'USD' || rawCurrency === 'US$' || rawCurrency === '$') ? 'USD' : 'KRW';
            // 원본 문서에 환율이 있으면 청구 통화는 KRW
            const origDoc = docs[idx];
            if (origDoc && (Number(origDoc.exchangeRate) || 0) > 0) {
                d.currency = 'KRW';
            }
        });
        return parsed.documents;
    };

    window._ganttQaPoBatchSummaryText = function(docs, opts) {
        opts = opts || {};
        const multi = docs.length > 1;
        const body = docs.map(function(doc, i) {
            const docHeader = multi ? window._t(`\n━━━ 문서 ${i + 1}/${docs.length} ━━━\n`, `\n━━━ Document ${i + 1}/${docs.length} ━━━\n`) : '';
            return docHeader + window._ganttQaPoSummaryText(doc, { noInstructions: true });
        }).join('');
        if (opts.noInstructions) return body;
        const instructions = window._t(
            '\n\n내용이 모두 맞으면 "확인"이라고 답해주세요. 틀린 부분이 있으면 어떻게 고쳐야 하는지 말씀해주세요(예: "문서 2의 1번 임시코드는 900201로 변경").',
            '\n\nReply "confirm" if everything looks right, or tell me what to fix (e.g. "document 2 item 1\'s temp code should be 900201").'
        );
        return body + instructions;
    };

    window._ganttQaPoFindMissingBizNoDocs = function(docs) {
        return docs.map(function(d, i) { return { idx: i, doc: d }; })
            .filter(function(x) { return !x.doc.bizRegNo || !/^\d{10}$/.test(x.doc.bizRegNo); });
    };

    window._ganttQaPoFindMissingTempCodeItems = function(docs) {
        const out = [];
        docs.forEach(function(doc, di) {
            doc.items.forEach(function(it, ii) {
                if (!it.tempCode || !window._PO_TEMP_CODE_TABLE.some(function(r) { return r.code === it.tempCode; })) {
                    out.push({ docIdx: di, itemIdx: ii, it: it });
                }
            });
        });
        return out;
    };

    // 문서·품목 인덱스가 섞인 배치용 임시코드 드롭다운 — 기존 단일 문서 드롭다운과 동일한
    // "선택 → buildAnswerText가 사람이 타이핑했을 법한 문장을 합성 → 기존 자유서술 정정
    // 경로(_ganttQaExtractPoDocumentsCorrectionViaAi)로 그대로 흘려보냄" 패턴을 그대로 쓴다.
    window._ganttQaPoShowTempCodeDropdown = function(missing) {
        const tempDropdownId = 'po-tempcode-batch-' + Date.now();
        const tempCodeOptions = window._PO_TEMP_CODE_TABLE.map(function(r) { return { value: r.code, label: `${r.code} ${r.desc}` }; });
        const applyAllItem = {
            label: window._t('🔁 전체 문서·품목에 동일 코드 적용', '🔁 Apply the same code to ALL items in ALL documents'),
            options: tempCodeOptions
        };
        const perItemItems = missing.map(function(x) {
            return { label: `${x.docIdx + 1}-${x.itemIdx + 1}. ${x.it.desc}` };
        });
        window._ganttQaPendingChoiceDropdown = {
            id: tempDropdownId, multi: true,
            items: missing.length >= 2 ? [applyAllItem].concat(perItemItems) : perItemItems,
            options: tempCodeOptions,
            buildAnswerText: function(selections) {
                if (missing.length >= 2 && selections[0]) {
                    return window._t(`임시코드는 모든 문서의 모든 품목에 ${selections[0]}로 적용해줘`, `Apply temp code ${selections[0]} to every item in every document`);
                }
                const itemSelections = missing.length >= 2 ? selections.slice(1) : selections;
                const parts = [];
                itemSelections.forEach(function(code, idx) {
                    if (code) parts.push(window._t(`문서 ${missing[idx].docIdx + 1}의 ${missing[idx].itemIdx + 1}번 품목은 ${code}`, `document ${missing[idx].docIdx + 1} item ${missing[idx].itemIdx + 1} should be ${code}`));
                });
                return parts.join(', ');
            }
        };
        window._ganttQaHistory.push({ role: 'ai', choiceDropdownId: tempDropdownId, text: window._t(
            '⚠️ 아래 품목은 임시코드를 자동으로 판단하기 어려웠습니다 — 아래에서 직접 선택해주세요:',
            "⚠️ Couldn't confidently determine the temp code for these item(s) — please choose below:"
        )});
    };

    // 🔽 [2026-09-18 설계 변경, 사용자 요청] 프로젝트코드/요청사유/목적 3항목은 "복수 발주서면
    // 문서마다 다를 것"을 기본으로 가정해 문서(doc)별로 따로 받고, 실제로 값이 같은 드문
    // 경우를 위해 "전체 동일: ..." 한 줄 답변 지름길만 남긴다. **사번(구매담당자)만은
    // 예외** — 사용자가 "사번은 작성자가 같은 경우가 많다"고 정정해줘서, 문서 개수와
    // 무관하게 항상 배치 전체 공통(`pd.buyerEmpId`)으로 딱 한 번만 물어본다(아래
    // `ask_buyer` 단계, `_ganttQaPoAdvanceAfterItemsConfirmed`가 `ask_fields`보다 먼저
    // 체크). 그래서 이 함수(`_ganttQaParsePoFieldsInto`)와 `_ganttQaPoDocIsIncomplete`는
    // 이제 사번을 전혀 다루지 않는다 — 문서가 1건뿐이면 나머지 3항목도 굳이 번호를 붙일
    // 필요가 없으므로 예전과 100% 동일하게 동작한다(아래 isMulti 분기 참고).
    //
    // 목적(P01~P05)은 고정 5개 선택지라 위 "🔽 AI 문답 객관식 질문 — 드롭다운" 원칙(정해진
    // 목록은 항상 드롭다운)을 그대로 적용 — 문서가 여러 건이면 PO 임시코드 배치 드롭다운
    // (`_ganttQaPoShowTempCodeDropdown`)과 완전히 동일한 패턴(마스터 "전체 동일 적용" 행 +
    // 문서별 행)을 재사용한다. **선택값을 처리하는 새 로직은 만들지 않는다** —
    // buildAnswerText가 "N번: 목적 P0X" 또는 "전체 동일: 목적 P0X" 문자열을 그대로 합성해
    // 입력창에 넣고 sendGanttQaMessage()를 호출하면, 아래 _ganttQaParsePoFieldsInto/
    // ask_fields 파서가 그대로 처리한다.
    window._ganttQaParsePoFieldsInto = function(doc, replyText) {
        const missingBefore = ['projectCode', 'reason', 'purpose'].filter(function(k) { return !doc[k]; });
        const projMatch = replyText.match(/프로젝트\s*코드(?:는|은|가|이)?\s*[:：]?\s*([^\s,]+)/);
        if (projMatch) doc.projectCode = projMatch[1];
        const reasonMatch = replyText.match(/요청\s*사유(?:는|은|가|이)?\s*[:：]?\s*([\s\S]+?)(?=,|목적|프로젝트\s*코드|$)/);
        if (reasonMatch && reasonMatch[1].trim()) doc.reason = reasonMatch[1].trim();
        let purposeCode = (replyText.match(/\bP0[1-5]\b/i) || [])[0];
        if (purposeCode) purposeCode = purposeCode.toUpperCase();
        const mentionsPurposeLabel = /목적/.test(replyText);
        if (!purposeCode && mentionsPurposeLabel) {
            const purposeLabelMatch = replyText.match(/목적(?:은|는|가|이)?\s*[:：]?\s*([\s\S]+?)(?=,|프로젝트\s*코드|$)/);
            if (purposeLabelMatch) {
                const hit = window._PO_PURPOSE_TABLE.find(function(r) { return purposeLabelMatch[1].indexOf(r.desc) !== -1; });
                if (hit) purposeCode = hit.code;
            }
        }
        if (purposeCode) doc.purpose = purposeCode;

        const usedLabel = !!(projMatch || reasonMatch || mentionsPurposeLabel);
        if (!usedLabel) {
            const order = ['projectCode', 'reason', 'purpose'];
            const parts = replyText.split(/\n|,/).map(function(s) { return s.trim(); }).filter(Boolean);
            const assign = function(key, v) {
                if (doc[key]) return; // 이미 채워진 필드는 덮어쓰지 않음
                if (key === 'purpose') {
                    const pc = (v.match(/\bP0[1-5]\b/i) || [])[0];
                    if (pc) doc.purpose = pc.toUpperCase();
                } else {
                    doc[key] = v;
                }
            };
            if (parts.length === order.length) {
                order.forEach(function(key, i) { assign(key, parts[i]); });
            } else if (parts.length && parts.length === missingBefore.length) {
                missingBefore.forEach(function(key, i) { assign(key, parts[i]); });
            }
        }
    };

    window._ganttQaPoDocIsIncomplete = function(doc) {
        return !doc.projectCode || !doc.reason || !doc.purpose;
    };

    window._ganttQaPoAskFieldsPrompt = function(pd, introText) {
        const isMulti = pd.docs.length > 1;
        if (!isMulti) {
            // 문서가 1건이면 번호를 붙일 필요가 없으므로 기존 단일 문서 동작과 100% 동일 —
            // docs[0]을 기준으로 자유 텍스트 2항목(프로젝트코드/요청사유) + 목적 드롭다운.
            // 사번은 이 단계 전에 ask_buyer에서 이미 pd.buyerEmpId로 확보돼 있다.
            const doc = pd.docs[0];
            const textMissing = [];
            if (!doc.projectCode) textMissing.push(window._t('프로젝트코드', 'project code'));
            if (!doc.reason) textMissing.push(window._t('요청사유', 'reason'));
            const textLine = textMissing.length
                ? window._t(`아래 항목을 알려주세요: ${textMissing.join(', ')}`, `Please provide: ${textMissing.join(', ')}`)
                : '';
            const reply = introText + (textLine ? '\n\n' + textLine : '');
            if (!doc.purpose) {
                const dropdownId = 'po-purpose-' + Date.now();
                const purposeOptions = window._PO_PURPOSE_TABLE.map(function(r) { return { value: r.code, label: `${r.code} ${r.desc}` }; });
                window._ganttQaPendingChoiceDropdown = {
                    id: dropdownId, multi: true,
                    items: [{ label: window._t('목적(P01~P05)', 'Purpose (P01–P05)'), options: purposeOptions }],
                    buildAnswerText: function(selections) { return selections.filter(function(v) { return !!v; }).join(', '); }
                };
                window._ganttQaHistory.push({ role: 'ai', choiceDropdownId: dropdownId, text: reply });
            } else {
                window._ganttQaHistory.push({ role: 'ai', text: reply });
            }
            return;
        }

        // 문서가 2건 이상 — 프로젝트코드/요청사유/목적은 "문서마다 다르다"고 가정, 문서별로
        // 뭐가 빠졌는지 나열(사번은 ask_buyer에서 이미 공통으로 확보됨 — 여기 관여 안 함).
        const incomplete = pd.docs.map(function(d, i) { return { idx: i, doc: d }; })
            .filter(function(x) { return window._ganttQaPoDocIsIncomplete(x.doc); });
        const docLabel = function(x) { return x.doc.vendorName || (window._currentLang === 'en' ? `Doc ${x.idx + 1}` : `${x.idx + 1}번`); };
        const lines = incomplete.map(function(x) {
            const need = [];
            if (!x.doc.projectCode) need.push(window._t('프로젝트코드', 'project code'));
            if (!x.doc.reason) need.push(window._t('요청사유', 'reason'));
            if (!x.doc.purpose) need.push(window._t('목적', 'purpose'));
            return `${x.idx + 1}번(${docLabel(x)}): ${need.join(', ')}`;
        }).join('\n');
        const guide = window._t(
            `문서 번호를 붙여서 알려주세요(예: "1번: G2610OB, 샘플제작, P01"). 여러 문서가 전부 같은 값이면 드문 경우겠지만 "전체 동일: G2610OB, 샘플제작, P01"처럼 한 번만 답해도 됩니다.`,
            `Please answer per document, with its number (e.g. "1: G2610OB, sample production, P01"). If — less commonly — all documents truly share the same values, you can answer once with "same for all: G2610OB, sample production, P01".`
        );
        const reply = introText + '\n\n' + lines + '\n\n' + guide;

        const purposeMissing = incomplete.filter(function(x) { return !x.doc.purpose; });
        if (purposeMissing.length) {
            const dropdownId = 'po-purpose-batch-' + Date.now();
            const purposeOptions = window._PO_PURPOSE_TABLE.map(function(r) { return { value: r.code, label: `${r.code} ${r.desc}` }; });
            const applyAllItem = {
                label: window._t('🔁 전체 문서에 동일 목적 적용', '🔁 Apply the same purpose to ALL documents'),
                options: purposeOptions
            };
            const perDocItems = purposeMissing.map(function(x) { return { label: docLabel(x), options: purposeOptions }; });
            window._ganttQaPendingChoiceDropdown = {
                id: dropdownId, multi: true,
                items: purposeMissing.length >= 2 ? [applyAllItem].concat(perDocItems) : perDocItems,
                buildAnswerText: function(selections) {
                    if (purposeMissing.length >= 2 && selections[0]) {
                        return window._t(`전체 동일: 목적 ${selections[0]}`, `same for all: purpose ${selections[0]}`);
                    }
                    const docSelections = purposeMissing.length >= 2 ? selections.slice(1) : selections;
                    const parts = [];
                    docSelections.forEach(function(code, i) {
                        if (code) parts.push(window._t(`${purposeMissing[i].idx + 1}번: 목적 ${code}`, `${purposeMissing[i].idx + 1}: purpose ${code}`));
                    });
                    return parts.join('\n');
                }
            };
            window._ganttQaHistory.push({ role: 'ai', choiceDropdownId: dropdownId, text: reply });
        } else {
            window._ganttQaHistory.push({ role: 'ai', text: reply });
        }
    };

    // 🆕 [2026-09-17 신규] "품목 확인" 이후 다음에 뭘 해야 하는지 판단하는 중앙 디스패처 —
    // "확인" 응답 직후, 사업자등록번호를 고친 직후, 임시코드 드롭다운/정정을 마친 직후 등
    // 여러 지점에서 재사용된다. 사업자등록번호 → 임시코드 → 문서별 4항목(프로젝트코드/사번/
    // 요청사유/목적) 순으로 부족한 것부터 확인하고, 전부 채워지면 4항목을 묻는 단계
    // (ask_fields, 2026-09-18 이전 이름은 ask_shared)로 넘어간다.
    // [2026-09-28] 사번/프로젝트코드/요청사유/목적/임시코드를 한 번에 입력받는 통합 폼으로 변경.
    // 사업자등록번호 오류 문서는 skip하고 나머지를 먼저 처리한 뒤 재시도 안내(사용자 요청).
    // 임시코드 미확인 품목은 별도 드롭다운 단계 없이 통합 폼에서 같이 선택(사용자 요청).
    window._ganttQaPoAdvanceAfterItemsConfirmed = function(pd) {
        const missingBiz = window._ganttQaPoFindMissingBizNoDocs(pd.docs);
        if (missingBiz.length) {
            if (!pd.errorDocs) pd.errorDocs = [];
            const skipIndices = new Set(missingBiz.map(function(x) { return x.idx; }));
            missingBiz.forEach(function(x) {
                pd.errorDocs.push({ doc: x.doc, docIdx: x.idx, skipReason: 'missing_biz_no' });
            });
            pd.docs = pd.docs.filter(function(_, i) { return !skipIndices.has(i); });
            const skippedLabels = missingBiz.map(function(x) {
                return (x.idx + 1) + '번(' + (x.doc.vendorName || (window._currentLang === 'en' ? 'unknown' : '미확인')) + ')';
            }).join(', ');
            window._ganttQaHistory.push({ role: 'ai', text: window._t(
                '⚠️ 사업자등록번호 미확인 문서를 건너뜁니다: ' + skippedLabels + '\n나머지 문서를 먼저 처리한 뒤 이 문서들을 다시 안내합니다.',
                '⚠️ Skipping document(s) with unconfirmed business registration number: ' + skippedLabels + '\nWill process remaining documents first, then re-advise on these.'
            )});
            if (!pd.docs.length) {
                window._ganttQaHistory.push({ role: 'ai', text: window._t(
                    '처리할 수 있는 문서가 없습니다. 협력사 사업자등록번호를 확인한 뒤 파일을 다시 첨부해주세요.',
                    'No documents can be processed. Please verify the vendor business registration number(s) and re-attach the file(s).'
                )});
                window._ganttQaPoDraft = null;
                window._renderGanttQaMessages();
                return;
            }
        }
        // 임시코드 미확인 품목은 통합 폼에서 처리 — 별도 드롭다운 단계 없음
        pd.stage = 'po_fields_form';
        window._ganttQaShowPoFieldsForm(pd);
    };

    // 🆕 [2026-09-17 신규, 사용자 요청] 문서 하나를 엑셀 생성 → SAP 업로드/입력 → **바로 이어서
    // 저장까지** 처리한다 — 예전엔 여기서 멈춰 사람이 "저장해줘"라고 답할 때까지 기다렸지만
    // (구매오더 저장은 SAP 재무적 커밋이라 사람 확인 후 정지로 설계했었음, CLAUDE.md 참고),
    // 사용자가 "SAP 입력 시간이 기니까 처음 한 번만 확인하고 이후는 전부 자동으로, 자리를
    // 비웠다 와도 다 되어있도록 해달라"고 명시적으로 요청해서 이 함수부터는 더 이상 멈추지
    // 않는다 — 설계를 명시적으로 뒤집은 것이니 앞으로 이 코드를 다시 손볼 때 참고할 것.
    // `confirm_save_po`(백엔드/SAP 브릿지)는 `prepare_po_from_excel`이 남긴 화면 그대로일
    // 것을 전제하므로, 두 호출 사이에 절대 다른 요청이 끼어들지 않도록 이 함수 안에서
    // 곧바로 이어서 호출한다.
    window._ganttQaPrepareAndSaveOneDoc = async function(pd, doc) {
        window._ganttQaPoCheckAbort('before_start');
        const receiver = window.getActiveUserName ? window.getActiveUserName() : '';
        const rows = doc.items.map(function(it) {
            return {
                '자재코드': it.tempCode, '자재명': it.desc, '요청수량': it.qty,
                '필요일자': doc.invoiceDate, '구매그룹': '908', '프로젝트코드': it.projectCode || doc.projectCode,
                '수령인': receiver, '구매담당자 사번': doc.buyerEmpId || pd.buyerEmpId, '요청사유': it.reason || doc.reason,
                'VINA PO': '', '목적': it.purpose || doc.purpose, '비고': '',
            };
        });
        const exRes = await window._withTimeout(
            fetch('http://127.0.0.1:5000/po-build-excel', {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ rows: rows })
            }), 30000, window._t('엑셀 생성 시간 초과', 'Excel generation timed out')
        );
        const exData = await window._ganttQaParsePoApiResponse(exRes, '엑셀 생성', 'excel generation');
        if (!exData.ok) throw new Error(exData.error || window._t('알 수 없는 오류', 'unknown error'));
        window._ganttQaPoCheckAbort('after_excel');

        const prepRes = await window._withTimeout(
            fetch('http://127.0.0.1:5000/po-sap-prepare', {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    excelPath: exData.path, bizRegNo: doc.bizRegNo,
                    // 🆕 [2026-11-13, 사용자 제보] 사업자등록번호로 협력사를 못 찾으면
                    // SAP 쪽에서 이 상호명으로 재시도한다(docs/purchase-order.md).
                    vendorName: doc.vendorName || '',
                    items: doc.items.map(function(it) { return { unitPrice: it.unitPrice }; }),
                    plant: '1000', currency: doc.currency || 'KRW'
                })
            }), Math.min(300000, 40000 + 10000 * doc.items.length),
            window._t('SAP 구매오더 준비 시간 초과', 'SAP purchase order preparation timed out')
        );
        const prepData = await window._ganttQaParsePoApiResponse(prepRes, 'SAP 구매오더 준비', 'SAP purchase order preparation');
        if (!prepData.ok) throw new Error(prepData.error || window._t('알 수 없는 오류', 'unknown error'));
        // 🆕 [2026-11-13] 가장 중요한 중지 지점 — SAP 화면엔 이미 입력됐지만 아직 저장(재무
        // 커밋)은 안 된 시점. 여기서 멈추면 사람이 SAP 창을 직접 보고 이어서 저장하거나
        // 취소할 수 있다(아래 catch에서 `_poAborted`를 보고 "SAP 화면 그대로 두었다"고 안내).
        window._ganttQaPoCheckAbort('before_save');

        const saveRes = await window._withTimeout(
            fetch('http://127.0.0.1:5000/po-sap-confirm-save', {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ purchasingOrg: '9000', plant: '1000', currency: doc.currency || 'KRW' })
            }), (doc.currency || 'KRW') !== 'KRW' ? 90000 : 60000,
            window._t('SAP 구매오더 저장 시간 초과', 'SAP purchase order save timed out')
        );
        const saveData = await window._ganttQaParsePoApiResponse(saveRes, 'SAP 구매오더 저장', 'SAP purchase order save');
        if (!saveData.ok) throw new Error(saveData.error || window._t('알 수 없는 오류', 'unknown error'));
        return { poNumber: saveData.poNumber, autoSaved: saveData.autoSaved, pdfPath: saveData.pdfPath || null, xlsPath: exData.path || null, message: saveData.message };
    };

    // 🆕 [2026-09-17 신규] 배치 안의 모든 문서를 순차로(SAP GUI는 세션 1개라 병렬 불가) 자동
    // 처리 — 한 문서가 실패해도 나머지는 계속 진행하고(자리를 비웠다 와도 "전부 다 됨"이
    // 아니라 "각자 결과가 남아있음"을 보장하기 위함), 끝나면 문서별 성공/실패를 한 메시지로
    // 요약한다. 실패한 문서는 이 배치 안에서 자동 재시도하지 않음 — 사람이 결과를 보고
    // 필요하면 해당 문서만 다시 첨부/설명해서 새로 시작해야 한다.
    window._ganttQaRunPoBatchAutomatically = async function(pd) {
        const results = [];
        // 🆕 [2026-11-13] 비상정지 버튼 — 배치 시작 직후 한 번 띄우고 끝나면 치운다.
        window._ganttQaPoAbortRequested = false;
        window._ganttQaHistory.push({ role: 'ai', rawHtml: true, text: window._ganttQaPoStopButtonHtml() });
        const _stopBtnIdx = window._ganttQaHistory.length - 1;
        window._renderGanttQaMessages();
        if (typeof window._ganttQaPoSendBtnSetBusy === 'function') window._ganttQaPoSendBtnSetBusy('busy');
        var _wasAborted = false;

        function _stageNote(stage) {
            if (stage === 'before_save') {
                return window._t(' — SAP 화면엔 입력까지 됐고 저장은 하지 않았습니다. SAP 창을 직접 확인해주세요.', ' — SAP screen is filled in but not saved yet. Please check the SAP window directly.');
            }
            if (stage === 'after_excel') {
                return window._t(' — SAP에 아직 손대지 않은 상태에서 멈췄습니다.', ' — stopped before touching SAP.');
            }
            return window._t(' — 아직 아무것도 시작하지 않은 상태에서 멈췄습니다.', ' — stopped before starting anything.');
        }

        for (let i = 0; i < pd.docs.length; i++) {
            const doc = pd.docs[i];
            const label = doc.vendorName || doc.bizRegNo || (i + 1);
            // 🆕 [2026-11-13] 다음 문서로 넘어가기 전에도 확인 — 이미 멈췄으면 남은 문서는 전부 건너뜀
            if (window._ganttQaPoAbortRequested) {
                _wasAborted = true;
                for (let j = i; j < pd.docs.length; j++) {
                    const dj = pd.docs[j];
                    const lj = dj.vendorName || dj.bizRegNo || (j + 1);
                    results.push({ label: lj, ok: false, error: window._t('🛑 사용자 중지 — 시작 전에 건너뜀', '🛑 Stopped by user — skipped before starting'), _doc: dj, _aborted: true });
                }
                break;
            }
            // [2026-09-28] 요청 5: 코텍 자기 번호(130-81-44628)가 협력사로 남아있으면 즉시 실패 — 절대 협력사가 될 수 없음
            if (doc.bizRegNo && doc.bizRegNo.replace(/[^0-9]/g, '') === '1308144628') {
                results.push({ label: label, ok: false, error: window._t('협력사 사업자등록번호가 코텍 자기 번호(130-81-44628)입니다 — 올바른 협력사 번호를 확인해주세요.', 'Vendor registration number matches Kortek\'s own (130-81-44628) — please verify the correct vendor number.'), _doc: doc });
                continue;
            }
            window._ganttQaHistory.push({ role: 'ai', text: '⏳ ' + window._t('(' + (i + 1) + '/' + pd.docs.length + ') "' + label + '" 구매오더 처리 중... (SAP 입력에 시간이 걸릴 수 있습니다)', '(' + (i + 1) + '/' + pd.docs.length + ') Processing purchase order for "' + label + '"... (SAP entry may take a while)'), pending: true });
            window._renderGanttQaMessages();
            try {
                const r = await window._ganttQaPrepareAndSaveOneDoc(pd, doc);
                results.push({ label: label, ok: true, poNumber: r.poNumber, autoSaved: r.autoSaved, pdfPath: r.pdfPath || null, xlsPath: r.xlsPath || null });
            } catch (e) {
                // 🆕 [2026-11-13] 사람이 중지 버튼을 눌러 던져진 예외 — 통화 자동재시도 등 어떤
                // 추가 시도도 하지 않고 즉시 배치 전체를 멈춘다(일반 SAP 오류와 다른 대우).
                if (e && e._poAborted) {
                    results.push({ label: label, ok: false, error: window._t('🛑 사용자가 중지했습니다', '🛑 Stopped by user') + _stageNote(e._poAbortedStage), _doc: doc, _aborted: true });
                    window._ganttQaHistory.pop();
                    _wasAborted = true;
                    for (let j = i + 1; j < pd.docs.length; j++) {
                        const dj = pd.docs[j];
                        const lj = dj.vendorName || dj.bizRegNo || (j + 1);
                        results.push({ label: lj, ok: false, error: window._t('🛑 사용자 중지 — 시작 전에 건너뜀', '🛑 Stopped by user — skipped before starting'), _doc: dj, _aborted: true });
                    }
                    break;
                }
                // [2026-10-01] 기본 KRW로 실패하면 USD로 1회 자동 재시도
                var _origCurrency = doc.currency || 'KRW';
                if (_origCurrency !== 'USD') {
                    window._ganttQaHistory.pop();
                    window._ganttQaHistory.push({ role: 'ai', text: '🔄 ' + window._t(
                        '"' + label + '" KRW 처리 중 오류 — USD로 자동 재시도합니다...',
                        '"' + label + '" KRW attempt failed — auto-retrying with USD...'
                    ), pending: true });
                    window._renderGanttQaMessages();
                    try {
                        doc.currency = 'USD';
                        const r2 = await window._ganttQaPrepareAndSaveOneDoc(pd, doc);
                        results.push({ label: label, ok: true, poNumber: r2.poNumber, autoSaved: r2.autoSaved, pdfPath: r2.pdfPath || null, xlsPath: r2.xlsPath || null, currencyRetried: true });
                    } catch (e2) {
                        if (e2 && e2._poAborted) {
                            results.push({ label: label, ok: false, error: window._t('🛑 사용자가 중지했습니다', '🛑 Stopped by user') + _stageNote(e2._poAbortedStage), _doc: doc, _aborted: true });
                            window._ganttQaHistory.pop();
                            _wasAborted = true;
                            for (let j = i + 1; j < pd.docs.length; j++) {
                                const dj = pd.docs[j];
                                const lj = dj.vendorName || dj.bizRegNo || (j + 1);
                                results.push({ label: lj, ok: false, error: window._t('🛑 사용자 중지 — 시작 전에 건너뜀', '🛑 Stopped by user — skipped before starting'), _doc: dj, _aborted: true });
                            }
                            break;
                        }
                        results.push({ label: label, ok: false, error: (e2 && e2.message) ? e2.message : String(e2), _doc: doc });
                    }
                } else {
                    results.push({ label: label, ok: false, error: (e && e.message) ? e.message : String(e), _doc: doc });
                }
            }
            window._ganttQaHistory.pop();
        }
        // 비상정지 버튼은 끝났으니 치운다 — 전송 버튼의 모래시계도 같이 원상복구
        if (_stopBtnIdx >= 0 && _stopBtnIdx < window._ganttQaHistory.length) window._ganttQaHistory.splice(_stopBtnIdx, 1);
        if (typeof window._ganttQaPoSendBtnSetBusy === 'function') window._ganttQaPoSendBtnSetBusy(false);
        window._ganttQaPoAbortRequested = false;
        const lines = results.map(function(r, i) {
            if (r.ok) {
                var _currencyNote = r.currencyRetried ? window._t(' [KRW→USD 자동변경]', ' [KRW→USD auto]') : '';
                var _savedLabel = r.autoSaved
                    ? window._t(' → 📁 발주서 PDF 자동저장 완료', ' → 📁 PO PDF auto-saved')
                    : window._t(' → ⚠️ PDF 자동저장 3회 실패 — ZMM018에서 오더번호 ' + r.poNumber + '로 직접 발주서를 출력해주세요', ' → ⚠️ PDF auto-save failed (3 tries) — please print the PO manually via ZMM018 using order ' + r.poNumber);
                return '✅ ' + (i + 1) + '. ' + r.label + _currencyNote + ' → ' + window._t('오더번호', 'PO') + ' ' + r.poNumber + _savedLabel;
            }
            return '⚠️ ' + (i + 1) + '. ' + r.label + ' → ' + window._t('실패', 'failed') + ': ' + r.error;
        }).join('\n');
        const successCount = results.filter(function(r) { return r.ok; }).length;
        const _xlsPaths = results.filter(function(r) { return r.ok && r.xlsPath; }).map(function(r) { return r.xlsPath; });
        const _pdfPaths = results.filter(function(r) { return r.ok && r.pdfPath; }).map(function(r) { return r.pdfPath; });
        const _savePaths = (_xlsPaths.length || _pdfPaths.length) ? { xlsPaths: _xlsPaths, pdfPaths: _pdfPaths } : null;
        const _headerIcon = _wasAborted ? '🛑' : '🏁';
        const _headerText = _wasAborted
            ? window._t('구매오더 자동 처리를 사용자 중지로 멈췄습니다', 'Purchase order processing was stopped by the user')
            : window._t('구매오더 자동 처리를 마쳤습니다', 'Finished automatic purchase order processing');
        window._ganttQaHistory.push({ role: 'ai', text: window._t(
            _headerIcon + ' ' + _headerText + '(' + successCount + '/' + results.length + '건 성공):\n' + lines,
            _headerIcon + ' ' + _headerText + ' (' + successCount + '/' + results.length + ' succeeded):\n' + lines
        ), savePaths: _savePaths });
        window._ganttQaPoDraft = null;
        // [2026-09-28] 요청 4: 건너뛴 문서(사업자등록번호 오류) 안내
        if (pd.errorDocs && pd.errorDocs.length) {
            const errLabels = pd.errorDocs.map(function(e) {
                return (e.docIdx + 1) + '번(' + (e.doc.vendorName || e.doc.bizRegNo || (window._currentLang === 'en' ? 'unknown' : '미확인')) + ')';
            }).join(', ');
            window._ganttQaHistory.push({ role: 'ai', text: window._t(
                '⚠️ 사업자등록번호 오류로 건너뛴 문서: ' + errLabels + '\n해당 문서는 정확한 협력사 사업자등록번호를 확인한 뒤 파일을 다시 첨부해 새로 시작해주세요.',
                '⚠️ Skipped (business registration number error): ' + errLabels + '\nPlease verify the correct vendor registration number and re-attach those files to start fresh.'
            )});
        }
        // [2026-09-28] 요청 4: SAP 처리 실패 문서 재처리 제안
        // 🆕 [2026-11-13] 사용자가 직접 중지한 문서(`_aborted`)는 이 제안에서 뺀다 — 방금
        // "멈춰달라"고 한 사람에게 곧바로 "다시 할까요?"를 묻는 건 어색하다. 다시 하려면
        // 첨부를 새로 올려 처음부터 시작하면 된다(기존 경로 그대로).
        const failedDocs = results.filter(function(r) { return !r.ok && r._doc && !r._aborted; }).map(function(r) { return r._doc; });
        if (failedDocs.length) {
            window._ganttQaPoRetryDraft = { stage: 'po_fields_form', docs: failedDocs, buyerEmpId: pd.buyerEmpId, errorDocs: [] };
            window._ganttQaShowConfirmButtons(
                window._t(
                    '⚠️ SAP 처리에 실패한 문서 ' + failedDocs.length + '건이 있습니다. 정보를 다시 확인하고 재처리할까요?',
                    '⚠️ ' + failedDocs.length + ' document(s) failed SAP processing. Would you like to review and retry?'
                ),
                [
                    { label: window._t('🔄 재처리', '🔄 Retry'), value: '[retry_po_failed]', style: 'confirm' },
                    { label: window._t('건너뜀', 'Skip'), value: window._t('건너뜀', 'Skip'), style: 'cancel' }
                ]
            );
        }

        // 📦 [2026-09-22 신규 → 2026-09-28 변경] 발주서 저장 완료 후 입고 처리.
        //    원래는 "진행할까요?" 확인 버튼을 보여줬으나(2026-09-22),
        //    사용자 요청으로 자동 순차 실행으로 변경(2026-09-28 — "입고 처리도 묻지 말고 자동으로").
        //    _ganttQaLastGrCandidates에는 여전히 담아둬 나중에 "입고 처리해줘" 명령어로도 재실행 가능.
        const successPos = results.filter(function(r) { return r.ok; }).map(function(r) { return r.poNumber; });
        if (successPos.length) {
            window._ganttQaLastGrCandidates = successPos;
            window._ganttQaHistory.push({ role: 'ai', text: window._t(
                '📦 발주서 저장 완료 — 이어서 ' + successPos.length + '건 자재 입고 처리를 자동으로 시작합니다...',
                '📦 PO saved — auto-starting goods receipt for ' + successPos.length + ' order(s)...'
            )});
            window._renderGanttQaMessages();
            for (var _grIdx = 0; _grIdx < successPos.length; _grIdx++) {
                await window._ganttQaRunGoodsReceipt(successPos[_grIdx]);
            }
        }
    };

    // 🐛🐛 [2026-09-16 실사용 버그수정] 백엔드가 오래된 버전이거나 꺼져 있으면 `/po-build-excel`/
    // `/po-sap-prepare`가 JSON 대신 HTML(404/에러 페이지)을 돌려주는데, 그걸 그냥 `.json()`으로
    // 파싱하면 "Unexpected token '<', "<!doctype "... is not valid JSON"이라는 정체불명의 오류가
    // 나서 사람이 "사업자등록번호가 잘못됐나?"로 오해하고 애먼 값을 계속 고쳐보게 만든다(실사용
    // 제보 — 자동 시작 프로그램으로 켜둔 채 재다운로드/재시작을 한 번도 안 한 다른 PC에서 재현됨,
    // 자동 업데이트는 파일만 갱신하고 실행 중인 프로세스는 재시작하지 않는다는 기존 설계 때문에
    // 이런 PC가 계속 구버전으로 남을 수 있음). 응답을 먼저 텍스트로 받아 직접 JSON.parse해서
    // 실패 시 이 상황임을 명확히 구분해 안내한다.
    window._ganttQaParsePoApiResponse = async function(res, stepKo, stepEn) {
        const raw = await res.text();
        try {
            return JSON.parse(raw);
        } catch (e) {
            const err = new Error(window._t(
                `${stepKo} 응답을 해석할 수 없습니다(HTTP ${res.status}) — 이 PC의 로컬 백엔드(kortek_backend.py)가 꺼져 있거나 오래된 버전이라 이 기능이 없을 수 있습니다. 백엔드 콘솔을 닫고 kortek_backend.bat을 다시 실행해보세요(자동 업데이트 배너는 파일만 갱신할 뿐 실행 중인 프로세스를 재시작하지 않습니다 — 재시작해야 반영됩니다).`,
                `Could not parse the ${stepEn} response (HTTP ${res.status}) — the local backend (kortek_backend.py) on this PC may be off or running an old version missing this feature. Try closing the backend console and re-running kortek_backend.bat (the auto-update banner only refreshes files; it doesn't restart the running process — a restart is required).`
            ));
            err.isBackendStale = true;
            throw err;
        }
    };

    window._aiFetchSapContext = async function(question) {
        try {
            // 💡 [2026-09-15 다중 자재 지원] 원래 첫 번째 자재번호만 뽑았는데(non-global 정규식),
            //    "104438\n104481\n104477\n117451\n다중 사용처 조회해줘"처럼 여러 자재를 나열하면
            //    나머지가 통째로 무시되던 버그 — bomNums와 동일하게 global 매치로 전부 모은다.
            //    기본값은 백엔드(sap_bridge_32.py의 fetch_where_used)가 자재마다 CS15를 따로
            //    실행해 이어붙이는 방식(느리지만 안전 — ZPP046 배치 리포트는 500행 캡을 여러
            //    자재가 공유해서 사용처 많은 자재 하나가 나머지를 다 밀어내는 문제가 있어 기본
            //    경로로는 채택 안 함, 자세한 진단은 CLAUDE.md/fetch_where_used docstring 참고).
            // 💡 [2026-09-15 신규, 사용자 요청] 다만 "역전개"/"사용처"를 **다중/일괄/복수**의
            //    의미로 명시하면(예: "다중 사용처 조회해줘"/"일괄 역전개"/"사용처 복수 조회") —
            //    사용자가 그 트레이드오프(빠르지만 잘릴 수 있음)를 알고 원하는 것으로 보고
            //    ZPP046 배치 경로(`/sap-where-used-batch`)로 라우팅한다. 단수 표현("104446
            //    사용처 조회해줘")은 자재가 몇 개든 그대로 기본(CS15 순차) 경로를 탄다 —
            //    말씀하신 대로 "단수/다중 워딩"이 기준이지 자재 개수가 기준이 아니다.
            const whereUsedNums = (question && window._qaIsWhereUsed(question)) ? (question.match(/\b\d{5,8}\b/g) || []) : [];
            const whereUsedMatch = whereUsedNums.length > 0;
            const wantsBatchWhereUsed = whereUsedMatch && /(다중|일괄|복수)/.test(question);
            const bomNums = (!whereUsedMatch && question && /bom/i.test(question)) ? (question.match(/\b\d{5,8}\b/g) || []) : [];
            const bomMatch = bomNums.length > 0;
            // 🆕 [2026-09-17 신규, 사용자 요청] "133025,133026 엑셀 출력해줘"처럼 BOM/사용처/
            // 역전개 키워드 없이 자재번호만 있는 요청의 기본 조회 경로를 ZMM009로 바꿔달라는
            // 요청 — 사용자가 직접 준 SAP GUI "기록 및 재생" 매크로로 정확한 필드 ID를 확보해
            // `sap_bridge_32.py`의 fetch_zmm009_material_list()로 구현함(추측 아님). 예전엔
            // 이 경우 전부 맨 아래 else(범용 `/sap-fetch` — "지금 SAP GUI 화면에 뭐가 떠
            // 있든 그걸 그대로 읽기")로 빠져서, 자재번호나 트랜잭션 이름을 뭐라고 말하든
            // 결과가 항상 똑같았다(화면이 안 바뀌면 내용도 안 바뀌므로) — 이제 자재번호가
            // 있으면 실제로 ZMM009로 이동해서 그 자재들을 조회한다.
            const zmm009Nums = (!whereUsedMatch && !bomMatch && question) ? (question.match(/\b\d{5,8}\b/g) || []) : [];
            const zmm009Match = zmm009Nums.length > 0;

            let url, timeoutMs, timeoutMsgKo, timeoutMsgEn;
            if (whereUsedMatch && wantsBatchWhereUsed) {
                url = 'http://127.0.0.1:5000/sap-where-used-batch?material=' + encodeURIComponent(whereUsedNums.join(','));
                timeoutMs = 60000;
                timeoutMsgKo = 'SAP 사용처 일괄조회 시간 초과'; timeoutMsgEn = 'SAP batch where-used lookup timed out';
            } else if (whereUsedMatch) {
                url = 'http://127.0.0.1:5000/sap-where-used?material=' + encodeURIComponent(whereUsedNums.join(','));
                timeoutMs = whereUsedNums.length <= 1 ? 30000 : Math.min(150000, 30000 + 20000 * whereUsedNums.length);
                timeoutMsgKo = 'SAP 사용처 조회 시간 초과'; timeoutMsgEn = 'SAP where-used lookup timed out';
            } else if (bomMatch) {
                // 💡 [2026-09-15 신규] sendGanttQaMessage의 BOM 옵션 draft가 이미 이 자재 조합에
                //    대해 물어보고 답을 받아뒀으면(_ganttQaBomResolvedOptions) 그 값을 그대로 써서
                //    또 묻지 않는다 — 1회성이라 쓰고 나면 즉시 비운다(다음 BOM 질문은 새로 물어봄).
                let tcodeParam = 'auto', explosionParam = 'single', priceParam = '0', locParam = '0';
                const bomKey = bomNums.slice().sort().join(',');
                const resolvedOpts = window._ganttQaBomResolvedOptions;
                let layoutParam = ''; // 🆕 비어있으면 백엔드가 팀 표준 기본값(/KTK_LOC)을 그대로 씀(2026-11-02 — sap_bridge_32.py _BOM_LAYOUT_VARIANT)
                if (resolvedOpts && resolvedOpts.materialsKey === bomKey) {
                    tcodeParam = resolvedOpts.useSingleTcode === true ? 'single' : (resolvedOpts.useSingleTcode === false ? 'multi' : 'auto');
                    explosionParam = resolvedOpts.explosion || 'single';
                    priceParam = resolvedOpts.showPrice ? '1' : '0';
                    locParam = resolvedOpts.showLocation ? '1' : '0';
                    layoutParam = resolvedOpts.layout || '';
                    // 🆕 [2026-09-29] 엑셀 USD 열 계산을 위해 exchangeRate·showPrice를 전달
                    window._pendingBomMeta = { exchangeRate: resolvedOpts.exchangeRate || 0, showPrice: !!resolvedOpts.showPrice };
                    window._ganttQaBomResolvedOptions = null;
                } else {
                    window._pendingBomMeta = null;
                }
                url = 'http://127.0.0.1:5000/sap-bom?material=' + encodeURIComponent(bomNums.join(','))
                    + '&tcode=' + tcodeParam + '&explosion=' + explosionParam
                    + '&show_price=' + priceParam + '&show_location=' + locParam
                    + '&layout=' + encodeURIComponent(layoutParam);
                timeoutMs = Math.min(90000, 30000 + 10000 * bomNums.length);
                timeoutMsgKo = 'SAP BOM 조회 시간 초과'; timeoutMsgEn = 'SAP BOM lookup timed out';
                // [2026-10-01] 재시도를 위해 BOM 최종 URL 저장 (타임아웃/실패 후 "다시" 명령 지원)
                window._ganttQaLastBomUrl = { url: url, timeoutMs: timeoutMs, timeoutMsgKo: timeoutMsgKo, timeoutMsgEn: timeoutMsgEn };
            } else if (zmm009Match) {
                url = 'http://127.0.0.1:5000/sap-zmm009?material=' + encodeURIComponent(zmm009Nums.join(','));
                timeoutMs = Math.min(150000, 30000 + 15000 * zmm009Nums.length);
                timeoutMsgKo = 'SAP ZMM009 자재 조회 시간 초과'; timeoutMsgEn = 'SAP ZMM009 material lookup timed out';
            } else {
                url = 'http://127.0.0.1:5000/sap-fetch';
                timeoutMs = 15000;
                timeoutMsgKo = 'SAP 조회 15초 시간 초과'; timeoutMsgEn = 'SAP lookup timed out after 15s';
            }

            const res = await window._withTimeout(
                fetch(url), timeoutMs,
                window._t(timeoutMsgKo, timeoutMsgEn)
            );
            const data = await res.json();
            if (!data.ok) {
                var _ferr = data.error || window._t('알 수 없는 오류', 'unknown error');
                return '(' + window._t('SAP 조회 실패', 'SAP lookup failed') + ': ' + _ferr + ')';
            }
            // 🆕 [2026-11-12, 사용자 요청] BOM 조회는 BOM 탭(js/38)과 같은 레벨 블록 폴백을
            //    거친다 — 계층이 깨지면(기본 레이아웃 자동 보정 뒤에도 드물게 남을 수 있음)
            //    AI에게 뒤섞인 원본 대신 레벨별로 다시 묶은 표를 넘긴다. 정상이면 원본 그대로
            //    (불필요한 변형 금지). BOM 아닌 조회(사용처/ZMM009/범용)는 손대지 않는다.
            var _finalText = data.text;
            if (bomMatch && _finalText && window._bomReorderTextForHierarchy) {
                _finalText = window._bomReorderTextForHierarchy(_finalText);
            }
            // 💡 [2026-09-14 신규] "엑셀로 내보내줘" 로컬 명령(sendGanttQaMessage의
            //    _ganttQaExtractSapExportRequest 처리 블록)이 AI를 다시 거치지 않고 바로 쓸 수
            //    있도록, 성공한 조회 결과를 매번 최신 것으로 캐싱해둔다.
            window._lastSapFetchResult = { source: data.source, text: _finalText, fetchedAt: Date.now(), bomMeta: window._pendingBomMeta || null };
            window._pendingBomMeta = null;
            return _finalText || null;
        } catch (e) {
            console.warn('[AI 문답] SAP 조회 실패:', e && e.message);
            return '(' + window._t('SAP 조회 실패', 'SAP lookup failed') + ': ' + window._t('로컬 백엔드(kortek_backend.py)가 켜져 있는지 확인하세요.', 'Please check that the local backend (kortek_backend.py) is running.') + ')';
        }
    };

    // 📐 [2026-09-22 신규, 사용자 요청] _aiFetchSapContext가 돌려주는 원본 텍스트("[메타 헤더줄]\n\n
    //    탭구분 그리드")를 AI를 거치지 않고 그대로 보여줄 답변 문자열로 만든다 — 아래 "엑셀로
    //    내보내줘" 로컬 명령(_exportSapDataToExcel 주변)이 하는 "\n\n으로 헤더/본문 분리 → 본문을
    //    \n으로 행 분리 → 각 행을 \t으로 셀 분리" 파싱과 완전히 동일한 규칙을 재사용(새 파싱 로직
    //    없음). 헤더 행(첫 줄)만 window._SAP_FIELD_LABEL_MAP으로 한글 라벨 치환 — SAP GUI
    //    Scripting이 실제 컬럼 제목을 못 읽어와 원시 필드 코드로 나올 때가 많아서(js/04h 위쪽
    //    _SAP_FIELD_LABEL_MAP 선언부 주석 참고). 채팅 렌더러(_mdToHtml)가 탭 포함 줄은
    //    white-space:pre-wrap으로 그대로 보존해서, 자재내역 패턴조회(runPatternLookup)와 같은
    //    방식으로 표처럼 정렬돼 보인다 — 새 렌더링 로직 없음.

    // ✍️ [2026-10-19] 쓰기 초안 실행 — 확인 버튼이 부른다. nonce가 맞아야만 돈다.
    //    AI도, 도구 루프도 이 함수를 부르지 않는다(사람 클릭 전용).
    window._qaConfirmWriteDraft = async function (nonce, confirmText) {
        var histIdx = window._ganttQaHistory.length;
        window._ganttQaHistory.push({ role: 'ai', pending: true,
            text: '⏳ ' + window._t('실행하는 중...', 'Executing...') });
        window._renderGanttQaMessages();
        var r;
        try {
            r = await window._qaExecWriteDraft(nonce, confirmText);
        } catch (e) {
            r = { ok: false, message: (e && e.message) ? e.message : String(e) };
        }
        var txt;
        if (r && r.ok) {
            var d = r.data || {};
            // 🐛 [2026-10-27 실사용 제보] 인사관리 칸 채우기(insa_fill_workplan/overtime)처럼
            //    백엔드가 message/steps/dialogs 를 돌려주는 도구는 이 whitelist(reservationId 등
            //    예약 전용 키)에 하나도 안 걸려서 **그냥 "완료했습니다."만 뜨고 끝났다** — 시작
            //    시간이 사이트 검증에 걸려 안 채워졌는데도, 사람이 보기엔 전부 성공한 것처럼
            //    보였다("조용히 틀린 답"). d.message(백엔드가 이미 만들어 둔 설명 — dialogs
            //    포함)를 **우선** 쓰고, steps 가 있으면 그대로 덧붙인다.
            txt = (typeof d.message === 'string' && d.message.trim())
                ? '✅ ' + d.message
                : '✅ ' + window._t('완료했습니다.', 'Done.');
            if (d.steps && d.steps.length) {
                txt += '\n\n' + window._t('진행 단계:', 'Steps:') + '\n'
                     + d.steps.map(function (s) { return '- ' + s; }).join('\n');
            }
            var shown = { ok: 1, message: 1, steps: 1, dialogs: 1, before: 1, after: 1, openedWindow: 1, args: 1, data: 1 };
            var bits = [];
            ['reservationId', 'item', 'date', 'start', 'end', 'purpose', 'attendee',
             'eventId', 'calendarId', 'postId', 'boardId', 'docno'].forEach(function (k) {
                if (d[k] !== undefined && d[k] !== null && d[k] !== '') { bits.push(k + ': ' + d[k]); shown[k] = 1; }
            });
            // 🐛 [2026-10-27 실사용 제보] 캘린더 등록 성공 응답엔 eventId/calendarId 가 실제로 왔는데
            //    위 whitelist에 그 키가 없어서(그때는 예약 전용 키만 있었다) 안 보였다 — 등록은
            //    됐는데 **나중에 "그 일정 지워줘" 할 때 쓸 eventId 를 사람도 AI도 알 수 없는 상태**
            //    였다. id가 "제목"만 보여주는 식으로 끝없이 특정 키를 추가하는 대신, 읽기 쪽
            //    rowsToText와 같은 원칙으로 **남은 원시 키를 전부** 보여준다(새 쓰기 도구가 생겨도
            //    따로 안 고쳐도 되게).
            Object.keys(d).forEach(function (k) {
                if (shown[k] || d[k] === undefined || d[k] === null || d[k] === '') return;
                var v = d[k];
                if (typeof v === 'object') return;      // 배열/객체는 노이즈라 건너뛴다
                bits.push(k + ': ' + v);
            });
            if (bits.length) txt += '\n\n' + bits.map(function (b) { return '- ' + b; }).join('\n');
            if (d.reservationId) {
                txt += '\n\n' + window._t('되돌리려면: ', 'To undo: ')
                     + '`예약 ' + d.reservationId + ' 취소해줘`';
            }
        } else {
            txt = '⚠️ ' + ((r && r.message) || window._t('실행하지 못했습니다.', 'Execution failed.'));
        }
        window._ganttQaHistory.splice(histIdx, 1);
        window._ganttQaHistory.push({ role: 'ai', text: txt });
        window._renderGanttQaMessages();
    };

    window._ganttQaFormatSapGridReply = function(sapText) {
        if (!sapText) return window._t('(조회 결과가 없습니다.)', '(No data returned.)');
        const bodyStart = sapText.indexOf('\n\n');
        const metaText = bodyStart !== -1 ? sapText.slice(0, bodyStart).trim() : '';
        const body = bodyStart !== -1 ? sapText.slice(bodyStart + 2) : sapText;
        const lines = body.split('\n').filter(function(l) { return l.length > 0; });
        if (!lines.length) return (metaText ? metaText + '\n' : '') + window._t('표시할 데이터가 없습니다.', 'No data to show.');
        let footNote = '';
        if (/^\.\.\.\s*\(/.test(lines[lines.length - 1])) footNote = lines.pop();
        let bodyOut;
        if (lines[0] && lines[0].indexOf('\t') !== -1) {
            const headerCells = lines[0].split('\t').map(function(code) {
                const key = (code || '').trim();
                return (window._SAP_FIELD_LABEL_MAP && window._SAP_FIELD_LABEL_MAP[key]) || code;
            });
            bodyOut = [headerCells.join('\t')].concat(lines.slice(1)).join('\n');
        } else {
            bodyOut = lines.join('\n'); // 그리드가 아닌 필드 덤프(선택화면 등) — 그대로
        }
        return (metaText ? metaText + '\n\n' : '') + bodyOut + (footNote ? '\n' + footNote : '');
    };

    // 📐 [2026-10-02 신규, 사용자 요청] SAP 조회 결과 렌더러 (A안)
    //    제보: "구매정보 레코드·변경이력처럼 출력이 사용자가 볼 수 없는 형태로 나와 뭐가 뭔지 모르겠다."
    //    구매정보는 **36컬럼 × 1행**이라 가로로 눕히면 어떻게 꾸며도 안 읽힌다 — 표를 다듬을 게 아니라
    //    형태를 바꿔야 한다. 규칙 하나로 자동 전환한다:
    //      · 행 1건 && 컬럼 CARD_MIN_COLS 초과  → **세로 카드**(항목/값 2열, 화면 폭과 무관)
    //      · 그 외                              → **가로 표**(자재내역 패턴조회와 같은 모양 유지)
    //    컬럼 순서·제목은 window.SAP_RESULT_LAYOUT(js/32, 데이터), 라벨은 _SAP_FIELD_LABEL_MAP.
    //    둘 다 데이터라 새 SAP 조회가 생겨도 이 함수는 손대지 않는다(CLAUDE.md "규칙은 데이터로").
    //    표가 아니거나 해석 불가면 null을 돌려주고, 호출부는 기존 텍스트 방식으로 폴백한다.
    window._ganttQaFormatSapRecord = function(kind, titleText, sapTable) {
        try {
            var LAY  = window.SAP_RESULT_LAYOUT || {};
            var conf = LAY[kind] || {};
            var minCols = LAY.CARD_MIN_COLS || 8;
            var en = window._currentLang === 'en';
            function lbl(code) {
                var k = String(code || '').trim();
                return (window._SAP_FIELD_LABEL_MAP && window._SAP_FIELD_LABEL_MAP[k]) || k;
            }
            function esc(v) {
                return String(v == null ? '' : v).replace(/[&<>"]/g, function (c) {
                    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
                });
            }

            var text = String(sapTable || '').replace(/\r/g, '').trim();
            if (!text) return null;
            // 메타 헤더(탭 없는 첫 덩어리)가 있으면 떼어낸다
            var meta = '', body = text, sp = text.indexOf('\n\n');
            if (sp !== -1 && text.slice(0, sp).indexOf('\t') === -1) {
                meta = text.slice(0, sp).trim();
                body = text.slice(sp + 2);
            }
            var lines = body.split('\n').filter(function (l) { return l.trim().length > 0; });
            if (lines.length < 2 || lines[0].indexOf('\t') === -1) return null;   // 표가 아님 → 폴백

            var cols = lines[0].split('\t').map(function (c) { return c.trim(); });
            var rows = lines.slice(1).map(function (l) { return l.split('\t'); });

            // primary에 있는 컬럼을 그 순서대로 앞세우고, 나머지는 원래 순서로 뒤에 붙인다
            var primary = conf.primary || [];
            var head = [], tail = [];
            primary.forEach(function (c) { if (cols.indexOf(c) !== -1) head.push(c); });
            cols.forEach(function (c) { if (head.indexOf(c) === -1) tail.push(c); });
            var ordered = head.concat(tail);
            function cellOf(row, code) { return (row[cols.indexOf(code)] || '').trim(); }

            var uid = 'saprec-' + Date.now() + '-' + Math.floor(Math.random() * 1e6);
            var titleHtml = '<div style="font-size:12.5px; margin-bottom:5px;"><b>'
                + esc(titleText || conf.title || 'SAP') + '</b>'
                + (rows.length > 1 ? ' <span style="color:#666;">(' + rows.length + (en ? ' rows)' : '건)') + '</span>' : '')
                + '</div>';
            var metaHtml = meta ? '<div style="font-size:11.5px; color:#666; margin-bottom:5px;">' + esc(meta) + '</div>' : '';
            function moreBtn(n, innerHtml) {
                return '<div id="' + uid + '" style="display:none; margin-top:6px;">' + innerHtml + '</div>'
                    + '<div style="margin-top:5px; text-align:right;">'
                    + '<button onclick="(function(){var d=document.getElementById(\'' + uid + '\');'
                    + 'if(!d)return;var on=d.style.display===\'none\';d.style.display=on?\'block\':\'none\';'
                    + 'this.textContent=on?' + JSON.stringify(en ? 'Hide details' : '접기')
                    + ':' + JSON.stringify(en ? 'Show all ' + n + ' fields' : '전체 ' + n + '개 항목 보기') + ';}).call(this)" '
                    + 'style="font-size:11px; padding:2px 9px; border:1px solid #bbb; border-radius:4px; background:#f5f7fa; cursor:pointer;">'
                    + esc(en ? 'Show all ' + n + ' fields' : '전체 ' + n + '개 항목 보기') + '</button></div>';
            }

            // ── 세로 카드 (1건 × 다컬럼) ──────────────────────────────────
            if (rows.length === 1 && cols.length > minCols) {
                var r = rows[0];
                var subtitle = cellOf(r, 'MAKTX');
                var skip = { MATNR: 1, MAKTX: 1 };
                function kvRows(codes) {
                    var out = '';
                    codes.forEach(function (c) {
                        if (skip[c]) return;
                        var v = cellOf(r, c);
                        if (!v) return;                       // 빈 값은 숨긴다(36개 중 절반이 빈 칸)
                        out += '<tr>'
                            + '<td style="padding:3px 10px 3px 0; color:#555; white-space:nowrap; vertical-align:top; border-bottom:1px solid #f0f2f5;">' + esc(lbl(c)) + '</td>'
                            + '<td style="padding:3px 0; border-bottom:1px solid #f0f2f5;">' + esc(v) + '</td>'
                            + '</tr>';
                    });
                    return out;
                }
                var mainRows = kvRows(head.length ? head : ordered);
                var restCodes = head.length ? tail : [];
                var restRows = kvRows(restCodes);
                var html = titleHtml
                    + (subtitle ? '<div style="font-size:12px; color:#444; margin:-2px 0 7px 0;">' + esc(subtitle) + '</div>' : '')
                    + metaHtml
                    + '<table style="width:100%; border-collapse:collapse; font-size:12px;"><tbody>' + mainRows + '</tbody></table>';
                if (restRows) {
                    html += moreBtn(cols.length,
                        '<table style="width:100%; border-collapse:collapse; font-size:12px;"><tbody>' + restRows + '</tbody></table>');
                }
                return html;
            }

            // ── 가로 표 (여러 건 또는 컬럼이 적을 때) ─────────────────────
            function tableOf(codes) {
                var t = '<div style="max-height:300px; overflow:auto; border:1px solid #ddd; border-radius:4px;">'
                    + '<table style="width:100%; border-collapse:collapse; font-size:12px;"><thead><tr style="background:#eef3fa;">';
                codes.forEach(function (c) {
                    t += '<th style="padding:5px 8px; text-align:center; border-bottom:1px solid #cdd7e3; white-space:nowrap; position:sticky; top:0; background:#eef3fa;">'
                        + esc(lbl(c)) + '</th>';
                });
                t += '</tr></thead><tbody>';
                rows.forEach(function (row, i) {
                    t += '<tr style="background:' + (i % 2 === 0 ? '#fff' : '#f7f9fc') + ';">';
                    codes.forEach(function (c) {
                        t += '<td style="padding:4px 8px; border-bottom:1px solid #eef0f3;">' + esc(cellOf(row, c)) + '</td>';
                    });
                    t += '</tr>';
                });
                return t + '</tbody></table></div>';
            }
            var shown = head.length ? head : ordered;
            var out = titleHtml + metaHtml + tableOf(shown);
            if (shown.length < cols.length) out += moreBtn(cols.length, tableOf(ordered));
            return out;
        } catch (e) {
            console.warn('[SAP 결과 렌더링] 실패 — 기존 텍스트 방식으로 폴백:', e && e.message);
            return null;
        }
    };

    // 📐🚫🤖 [2026-09-22 신규] "이 요청이 순수 SAP 조회일 뿐인가, 아니면 그 데이터를 근거로 뭔가
    //    더 판단해달라는 것까지 포함하는가"를 가르는 보수적 판정. 자재번호/흔한 트리거 단어/흔한
    //    동사를 전부 떼어내고도 글자가 남으면 "조회 이상의 뭔가"로 보고 false를 반환해 기존 AI
    //    경로로 흘려보낸다 — 오탐(진짜 조회인데 AI로 새는 것)은 그냥 느릴 뿐이지만, 반대로
    //    "관련 업무 있는지 확인해줘" 같은 요청을 조회로만 오인해 가로채면 그 기능 자체를 잃으므로
    //    항상 "애매하면 안전한 쪽(AI 경로 유지)"으로 판정한다.
    window._ganttQaIsPureSapLookupQuestion = function(question) {
        let s = String(question || '');
        s = s.replace(/\b\d{5,8}\b/g, ' ');
        const stripWords = ['sap', '에서', '역전개', '사용처', '다중', '일괄', '복수', 'bom', 'zmm009',
            '조회', '확인', '보여줘', '보여주세요', '알려줘', '알려주세요', '해줘', '해주세요', '좀', '줘',
            '품번', '품목', '자재', '코드', '해서',
            // [2026-12-07] "어디에 쓰이는지" 류 사용처 말투(js/32 whereused.kw 와 짝)
            '어디에', '어디', '쓰이는지', '쓰이는', '쓰였는지', '쓰여', '사용되는지', '사용되는', '사용됐는지', '쓰이나', '쓰이니'];
        stripWords.forEach(function(w) { s = s.replace(new RegExp(w, 'gi'), ' '); });
        s = s.replace(/[\s,，.!?~]+/g, '');
        return s.length === 0;
    };

    // 💡 [2026-09-07 확장] 다른 프로젝트의 저장 파일(globalData/colIdx/projectMeta/tabData)을 가볍게
    //    요약 텍스트로 변환. 현재 프로젝트용 _buildGanttQaContext처럼 DOM(rendered table)에서 읽지
    //    않고 저장된 JSON 값만 사용한다(다른 프로젝트를 화면에 렌더링하지 않고 조회만 하기 위함) —
    //    그런데 Customer SPEC/M.C Table/주소록은 사실 DOM이 아니라 tabData(briefSpec/mcRevisions/
    //    addressBook)에 이미 저장돼 있어(collectTabData 참고) DOM 없이도 그대로 읽을 수 있고,
    //    Elec Parts/PANEL도 tabData(elecCompare/panelCompare)의 "선택된 모델명"만 있으면 현재
    //    프로젝트와 동일하게 팀 공용 라이브러리(_epLibCache)에서 스펙을 다시 조회할 수 있다 —
    //    "질문 대상 프로젝트를 고르는 것도 결국 그 파일을 열어보는 것과 같다"는 점에서, 이 탭들을
    //    굳이 생략할 이유가 없어 전부 포함한다. 다만 #CS/#MC/#EP/#MT처럼 클릭하면 그 프로젝트
    //    화면으로 이동하는 인용 번호는 다른 프로젝트엔 붙이지 않는다(그 프로젝트가 실제로 렌더링돼
    //    있지 않아 클릭 이동이 불가능하므로) — 업무 목록의 "#G숫자" 인용 금지 규칙과 같은 이유.
    window._buildOtherProjectQaContext = async function(pd, indexEntry) {
        const gd = (pd && pd.globalData) || [];
        const ci = (pd && pd.colIdx) || {};
        const pm = (pd && pd.projectMeta) || {};
        const td = (pd && pd.tabData) || {};
        const label = (indexEntry && (indexEntry.model || indexEntry.customer || indexEntry.file_name)) || pm.고객모델명 || '(이름 없음)';
        const fld = function(key) { return (typeof ci[key] === 'number' && ci[key] !== -1) ? ci[key] : -1; };
        const cStatus = fld('status'), cPlan = fld('plan'), cStart = fld('start'), cAssignee = fld('assignee'), cContent = fld('content');
        const koMap = (typeof LANG !== 'undefined' && LANG.ko && LANG.ko.statusMap) ? LANG.ko.statusMap : {};
        const normStatus = function(raw) {
            const s = (raw || '').toString().trim(); if (!s) return '(미지정)';
            const key = Object.keys(koMap).find(function(k) { return k.toLowerCase() === s.toLowerCase(); });
            return key ? koMap[key] : s;
        };
        const taskLabel = function(row) {
            if (row._level === 0) return row._origDev || '';
            if (row._level === 1) return row._origT1 || '';
            if (row._level === 2) return row._origT2 || '';
            if (row._level === 3) return row._origT3 || '';
            return row._origT4 || '';
        };
        const rows = gd.map(function(r, i) { return { row: r, idx: i }; }).slice(1).filter(function(x) { return x.row && x.row._level !== undefined; });
        // 💡 [2026-09-07] 하드코딩 200 → 사용자 설정(⚙️ AI 분석 설정 → 📉 요청 크기 제한)으로 뺌(위
        //    MAX_TASKS와 동일한 이유). 다른 프로젝트 조회는 참고용이라 지금 프로젝트보다 낮은
        //    상한이 기본값이지만, Groq 등에서 여전히 크면 이 값도 같이 줄일 수 있게 함.
        const MAX_OTHER_TASKS = window.getAiQaMaxOtherTasks ? window.getAiQaMaxOtherTasks() : 200; // 💡 다른 프로젝트 조회는 참고용이라 지금 프로젝트(300건)보다 낮은 상한으로 용량 보호
        const maxLen = window.getAiContentMaxLen ? window.getAiContentMaxLen() : 500;
        const lines = [];
        rows.slice(0, MAX_OTHER_TASKS).forEach(function(x) {
            const row = x.row;
            const taskName = taskLabel(row) || '(제목없음)';
            const status = normStatus(cStatus !== -1 ? row[cStatus] : '');
            const assignee = (cAssignee !== -1 && row[cAssignee]) ? row[cAssignee] : '미지정';
            const start = (cStart !== -1 && row[cStart]) ? row[cStart] : '';
            const plan = (cPlan !== -1 && row[cPlan]) ? row[cPlan] : '';
            const content = (cContent !== -1 && row[cContent]) ? String(row[cContent]).replace(/\s+/g, ' ').trim().slice(0, maxLen) : '';
            const dateRange = (window._fmtDateRangeShort ? window._fmtDateRangeShort(start, plan) : (plan || start)) || '-';
            let line = `- "${taskName}" | 담당:${assignee} | 상태:${status} | 기간:${dateRange}`;
            if (content) line += ` | 내용:${content}`;
            lines.push(line);
        });
        const omitted = rows.length > MAX_OTHER_TASKS ? `\n...(그 외 ${rows.length - MAX_OTHER_TASKS}건은 용량 제한으로 생략됨 — "#G숫자" 인용은 이 프로젝트에서는 쓸 수 없습니다)` : '';

        const sd = td.summary || {};
        const overview = [];
        if (sd.purpose) overview.push(`적용 목적: ${sd.purpose}`);
        if (sd.volume) overview.push(`연간 수요량: ${sd.volume}`);
        if (sd.mpDate) overview.push(`목표 양산 일정: ${sd.mpDate}`);
        if (pm.프로젝트코드) overview.push(`프로젝트 코드: ${pm.프로젝트코드}`);

        const memberFieldDefs = [['프로젝트담당자', 'PM'], ['기구담당자', '기구'], ['HW담당자', 'HW'], ['FW담당자', 'FW'],
            ['TSP담당자', 'TSP'], ['LCM담당자', 'LCM'], ['Slimming담당자', 'Slimming'], ['Cutting담당자', 'Cutting'],
            ['Module담당자', 'Module'], ['Tooling담당자', 'Tooling']];
        const memberLines = memberFieldDefs.filter(function(f) { return pm[f[0]]; }).map(function(f) { return `${f[1]}: ${pm[f[0]]}`; });

        const materialLines = ((td.projectMaterials || [])
            .filter(function(m) { return m && (m.category || m.ktkPn || m.description); })
            .map(function(m) { return `- ${m.category || '(구분없음)'} | PN:${m.ktkPn || '-'} | ${m.description || '-'}`; }));

        // [Customer SPEC] — tabData.briefSpec에 이미 저장된 값(collectTabData 참고), DOM 불필요.
        const MAX_OTHER_TABLE_ROWS = 100;
        const csRows = (td.briefSpec || []).filter(function(r) { return r && (r.modelA || r.type); });
        const csLines = csRows.slice(0, MAX_OTHER_TABLE_ROWS).map(function(r) {
            return `- [${r.type || '-'}${r.sub ? '/' + r.sub : ''}] ${(window.bsActiveUnit && window.bsActiveUnit()) || '값'}:${r.modelA || '-'}` + (r.note ? ` | 비고:${r.note}` : '');
        });
        const csOmitted = csRows.length > MAX_OTHER_TABLE_ROWS ? `\n...(그 외 ${csRows.length - MAX_OTHER_TABLE_ROWS}건 생략됨)` : '';

        // [M.C Table] — 현재 활성 리비전(mcActiveRevision) 기준, 없으면 R1/구버전 mcTable로 폴백.
        const mcRev = td.mcActiveRevision || 'R1';
        const mcRowsRaw = (td.mcRevisions && td.mcRevisions[mcRev]) || td.mcTable || [];
        const mcRows = mcRowsRaw.filter(function(r) { return r && (r.item || r.pn || r.type); });
        const mcLinesOther = mcRows.slice(0, MAX_OTHER_TABLE_ROWS).map(function(r) {
            return `- [${r.type || '-'}] ${r.item || '-'} (${r.group || '-'}) PN:${r.pn || '-'} SPEC:${r.spec || '-'}`
                + ` | Proto:${r.protoCost || '-'}/${r.protoNre || '-'} ProtoB:${r.protoBCost || '-'}/${r.protoBNre || '-'} MP:${r.mpCost || '-'}/${r.mpNre || '-'}`
                + (r.note ? ` | 비고:${r.note}` : '');
        });
        const mcOmittedOther = mcRows.length > MAX_OTHER_TABLE_ROWS ? `\n...(그 외 ${mcRows.length - MAX_OTHER_TABLE_ROWS}건 생략됨, 리비전:${mcRev})` : '';

        // [주소록] — 그 프로젝트가 마지막으로 저장될 당시의 스냅샷(tabData.addressBook). 개인정보
        // 최소 수집 원칙에 따라 이름/부서/직함까지만(연락처 제외) — 현재 프로젝트 컨텍스트와 동일 기준.
        const addrRows = (td.addressBook || []).filter(function(p) { return p && (p.name || p.nameEn); });
        const addrLinesOther = addrRows.slice(0, MAX_OTHER_TABLE_ROWS).map(function(p) {
            const nm = (p.name && p.nameEn) ? `${p.name} (${p.nameEn})` : (p.name || p.nameEn || '');
            return `- ${nm}${p.dept ? ' / ' + p.dept : ''}${p.title ? ' / ' + p.title : ''}`;
        });
        const addrOmittedOther = addrRows.length > MAX_OTHER_TABLE_ROWS ? `\n...(그 외 ${addrRows.length - MAX_OTHER_TABLE_ROWS}명 생략됨)` : '';

        // [Elec Parts / PANEL] — tabData.elecCompare/panelCompare엔 "선택된 모델명"만 있고 실제 스펙은
        // 팀 공용 라이브러리에 있음(현재 프로젝트와 같은 소스) — 그 라이브러리는 프로젝트 무관 공용
        // 자원이라 그대로 재조회 가능. 현재 프로젝트 컨텍스트 빌더와 동일한 캐시(_epLibCache) 공유.
        const otherElecLines = [];
        const elecCompareOther = td.elecCompare || {};
        const elecTypeLabelsOther = { convbd: 'CONVERTER', adbd: 'AD BOARD', touchctrl: 'TOUCH CTRL' };
        for (const type of Object.keys(elecTypeLabelsOther)) {
            const ec = elecCompareOther[type];
            if (!ec || !ec.selectedModels || !ec.selectedModels.length) continue;
            let lib = window._epLibCache && window._epLibCache[type];
            if (!lib && window.loadElecPartLibrary) {
                try { lib = await window._withTimeout(window.loadElecPartLibrary(type), 8000, '전기부품 라이브러리 조회 시간 초과'); } catch (e) { lib = null; }
            }
            const items = (lib && lib.items) || [];
            const notes = ec.notes || {};
            ec.selectedModels.forEach(function(m) {
                const entry = items.find(function(it) { return it.model === m; });
                const specs = entry && entry.specs;
                const partName = (window._epPartNameOf && specs) ? (window._epPartNameOf(specs) || m) : m;
                let specLine = '(라이브러리에서 상세 스펙을 찾지 못함 — 모델명만 있음)';
                if (specs) {
                    const fields = window._epFlatFields ? window._epFlatFields(type) : [];
                    const kv = fields.map(function(f) { const v = specs[f[0]]; return (v && v !== '-') ? `${f[0]}:${v}` : null; }).filter(Boolean);
                    specLine = kv.length ? kv.join(' | ') : '(등록된 상세 스펙 없음)';
                }
                otherElecLines.push(`- [${elecTypeLabelsOther[type]}] ${partName} (모델:${m})\n  ${specLine}` + (notes[m] ? ` | 메모:${notes[m]}` : ''));
            });
        }
        const panelCompareOther = td.panelCompare || {};
        if (panelCompareOther.selectedModels && panelCompareOther.selectedModels.length && window.loadPanelLibrary && window.findPanelInLibrary) {
            let panelLib = window._epLibCache && window._epLibCache.panel;
            if (!panelLib) {
                try { panelLib = await window._withTimeout(window.loadPanelLibrary(), 8000, '패널 라이브러리 조회 시간 초과'); } catch (e) { panelLib = null; }
            }
            const panelFields = [];
            (window.PANEL_SPEC_SCHEMA || []).forEach(function(sec) { sec.fields.forEach(function(f) { panelFields.push(f); }); });
            const notes = panelCompareOther.notes || {};
            panelCompareOther.selectedModels.forEach(function(m) {
                const entry = panelLib ? window.findPanelInLibrary(panelLib, m) : null;
                const specs = entry && entry.specs;
                const partName = (window._epPartNameOf && specs) ? (window._epPartNameOf(specs) || m) : m;
                let specLine = '(라이브러리에서 상세 스펙을 찾지 못함 — 모델명만 있음)';
                if (specs) {
                    const kv = panelFields.map(function(f) { const v = specs[f[0]]; return (v && v !== '-') ? `${f[0]}:${v}` : null; }).filter(Boolean);
                    specLine = kv.length ? kv.join(' | ') : '(등록된 상세 스펙 없음)';
                }
                otherElecLines.push(`- [PANEL] ${partName} (모델:${m})\n  ${specLine}` + (notes[m] ? ` | 메모:${notes[m]}` : ''));
            });
        }

        return `[다른 프로젝트: ${label}]\n` +
            `고객사:${pm.고객사 || '-'} / 모델:${pm.고객모델명 || '-'} / PM:${pm.프로젝트담당자 || '-'}\n` +
            `[개요]\n${overview.length ? overview.join('\n') : '(없음)'}\n` +
            `[담당자]\n${memberLines.length ? memberLines.join('\n') : '(없음)'}\n` +
            `[주요 자재]\n${materialLines.length ? materialLines.join('\n') : '(없음)'}\n` +
            `[Customer SPEC]\n${csLines.length ? csLines.join('\n') : '(없음)'}${csOmitted}\n` +
            `[M.C Table] (리비전:${mcRev})\n${mcLinesOther.length ? mcLinesOther.join('\n') : '(없음)'}${mcOmittedOther}\n` +
            `[Elec Parts / PANEL SPEC]\n${otherElecLines.length ? otherElecLines.join('\n') : '(없음)'}\n` +
            `[주소록]\n${addrLinesOther.length ? addrLinesOther.join('\n') : '(없음)'}${addrOmittedOther}\n` +
            `[업무 목록] (총 ${rows.length}건)\n${lines.length ? lines.join('\n') : '(등록된 업무 없음)'}${omitted}\n` +
            `※ 이 프로젝트의 업무/표 항목에는 "#G"/"#CS"/"#MC"/"#EP"/"#MT" 같은 클릭 인용 번호를 절대 붙이지 마세요(그 프로젝트가 화면에 열려있지 않아 클릭 이동이 불가능합니다) — 항목 이름으로만 설명하세요.`;
    };

    // ── 💡 [2026-09-01 신규] "📤 메일 작성/발송" — 위 프롬프트의 [[MAIL_DRAFT]] 규칙 참고 ──────────
    // AI가 만든 [[MAIL_DRAFT]] 블록(수신인:/참조인:/제목:/본문:)을 구조로 쪼갠다. 형식이 살짝
    // 어긋나도(예: 참조인 줄이 아예 없음) 최대한 관대하게 파싱하고, 못 알아본 줄은 무시한다.
    window._parseMailDraftBlock = function(blockText) {
        const lines = String(blockText || '').split('\n');
        let toLine = '', ccLine = '', subject = '';
        const bodyLines = [];
        let inBody = false;
        lines.forEach(function(line) {
            const mTo = !inBody && line.match(/^\s*수신인\s*:\s*(.*)$/);
            const mCc = !inBody && line.match(/^\s*참조인\s*:\s*(.*)$/);
            const mSubj = !inBody && line.match(/^\s*제목\s*:\s*(.*)$/);
            const mBody = !inBody && line.match(/^\s*본문\s*:\s*(.*)$/);
            if (mTo) { toLine = mTo[1].trim(); return; }
            if (mCc) { ccLine = mCc[1].trim(); return; }
            if (mSubj) { subject = mSubj[1].trim(); return; }
            if (mBody) { inBody = true; if (mBody[1].trim()) bodyLines.push(mBody[1]); return; }
            if (inBody) bodyLines.push(line);
        });
        const splitNames = function(s) { return String(s || '').split(/[,，、]/).map(function(x) { return x.trim(); }).filter(Boolean); };
        return { toNames: splitNames(toLine), ccNames: splitNames(ccLine), subject: subject, body: bodyLines.join('\n').trim() };
    };

    // 💡 이름(또는 "#AD숫자"/"AD숫자") → 실제 이메일 주소. AI는 이메일을 모르는 채로 이름만 적으므로,
    //    여기서 [주소록] → [프로젝트 고정 담당자 필드] → [프로젝트 멤버-3(자유추가)] 순서로 로컬
    //    데이터에서만 찾는다(외부로 나가는 게 아니라 이미 이 프로젝트 파일 안에 있는 정보이므로 안전).
    //    못 찾으면 email:null로 반환 — 발송 전 미리보기에서 "이메일 없음"으로 표시되어 사람이 알아챈다.
    window._aiResolveNameToEmail = function(rawName) {
        const name = String(rawName || '').trim();
        if (!name) return { name: name, email: null };
        const norm = function(s) { return String(s || '').trim().toLowerCase(); };

        const adMatch = name.match(/^#?\s*AD\s*(\d+)$/i);
        if (adMatch) {
            const no = parseInt(adMatch[1], 10);
            let hit = null;
            document.querySelectorAll('#address-table-body tr').forEach(function(tr) {
                if (hit) return;
                const noEl = tr.querySelector('.bm-no');
                if (noEl && parseInt(noEl.textContent, 10) === no) hit = tr;
            });
            if (hit) {
                const g = function(f) { const el = hit.querySelector('input[data-field="' + f + '"]'); return el ? el.value.trim() : ''; };
                const email = g('email');
                if (email) return { name: g('name') || g('nameEn') || name, email: email };
            }
            return { name: name, email: null };
        }

        let found = null;
        document.querySelectorAll('#address-table-body tr').forEach(function(tr) {
            if (found) return;
            const g = function(f) { const el = tr.querySelector('input[data-field="' + f + '"]'); return el ? el.value.trim() : ''; };
            const nm = g('name'), nmEn = g('nameEn'), email = g('email');
            if (!email) return;
            if (norm(nm) === norm(name) || norm(nmEn) === norm(name)) found = { name: nm || nmEn, email: email };
        });
        if (found) return found;

        const pm = window.projectMeta || {};
        const fixedFields = ['프로젝트담당자', '기구담당자', 'HW담당자', 'FW담당자', 'TSP담당자', 'LCM담당자',
            'Slimming담당자', 'Cutting담당자', 'Module담당자', 'Tooling담당자'];
        for (let i = 0; i < fixedFields.length; i++) {
            const f = fixedFields[i];
            if (pm[f] && norm(pm[f]) === norm(name)) {
                const email = (pm[f + '이메일'] || '').trim();
                if (email) return { name: pm[f], email: email };
            }
        }

        const members3 = (window.tabData && window.tabData.projectMembers3) || [];
        const m3 = members3.find(function(m) { return m && norm(m.name) === norm(name) && (m.email || '').trim(); });
        if (m3) return { name: m3.name, email: m3.email.trim() };

        // 💡 [2026-09-01 신규 — 버그 수정] "다른 프로젝트 얘기하다가 메일 보내줘" 대응
        const otherCache = window._aiOtherProjectDataCache || {};
        for (const no in otherCache) {
            const pd = otherCache[no];
            if (!pd) continue;
            const otherAddr = (pd.tabData && pd.tabData.addressBook) || [];
            const addrHit = otherAddr.find(function(p) { return p && (p.email || '').trim()
                && (norm(p.name) === norm(name) || norm(p.nameEn) === norm(name)); });
            if (addrHit) return { name: addrHit.name || addrHit.nameEn || name, email: addrHit.email.trim() };

            const otherPm = pd.projectMeta || {};
            const otherFixedHit = fixedFields.find(function(f) { return otherPm[f] && norm(otherPm[f]) === norm(name) && (otherPm[f + '이메일'] || '').trim(); });
            if (otherFixedHit) return { name: otherPm[otherFixedHit], email: otherPm[otherFixedHit + '이메일'].trim() };

            const otherMembers3 = (pd.tabData && pd.tabData.projectMembers3) || [];
            const otherM3 = otherMembers3.find(function(m) { return m && norm(m.name) === norm(name) && (m.email || '').trim(); });
            if (otherM3) return { name: otherM3.name, email: otherM3.email.trim() };
        }

        // (2026-09-29) 개인 이름으로 못 찾은 경우 → 부서명(dept)으로 재조회해서 팀원 전체 이메일 반환.
        // "개발3팀" 같은 팀명을 수신인/참조인으로 지정하면 그 팀 소속 전원의 이메일로 확장된다.
        // 배열로 반환하면 _aiBuildMailDraftFromParsed의 flatMap이 풀어서 처리한다.
        const deptMatches = [];
        document.querySelectorAll('#address-table-body tr').forEach(function(tr) {
            const g = function(f) { const el = tr.querySelector('input[data-field="' + f + '"]'); return el ? el.value.trim() : ''; };
            const dept = g('dept'), email = g('email');
            if (!email) return;
            // 부서명 정규화: "개발3팀 (Dev3)" → "개발3팀" 앞부분도 매칭
            const deptNorm = norm(dept).replace(/\s*\(.*\)$/, '').trim();
            const nameNorm = norm(name).replace(/\s*\(.*\)$/, '').trim();
            if (deptNorm === nameNorm || norm(dept) === norm(name)) {
                deptMatches.push({ name: g('name') || g('nameEn') || name, email: email });
            }
        });
        if (deptMatches.length > 0) return deptMatches;

        return { name: name, email: null };
    };

    // 💡 파싱된 이름 목록을 실제 이메일까지 resolve해서 하나의 "발송 가능한 초안" 객체로 만든다.
    //    id는 채팅 메시지(m.mailDraftId)와 짝지어, 옛날 메시지의 [📤 보내기] 버튼이 그 사이 새로
    //    생긴 다른 초안을 잘못 보내는 걸 막는 용도.
    window._aiBuildMailDraftFromParsed = function(parsed) {
        // _aiResolveNameToEmail이 팀(부서)명을 받으면 팀원 배열을 반환하므로 flatMap으로 펼침
        const resolveAll = function(names) {
            return (names || []).reduce(function(acc, n) {
                const r = window._aiResolveNameToEmail(n);
                return acc.concat(Array.isArray(r) ? r : [r]);
            }, []);
        };
        return {
            id: 'maildraft_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
            to: resolveAll(parsed.toNames),
            cc: resolveAll(parsed.ccNames),
            subject: parsed.subject || '',
            body: parsed.body || ''
        };
    };

    // 💡 초안을 채팅 말풍선에 보여줄 마크다운으로 변환 — _mdToHtml이 raw HTML은 이스케이프하므로
    //    반드시 이미 지원되는 마크다운 문법(**굵게**, 줄바꿈)만 사용한다.
    window._aiMailDraftPreviewMd = function(draft) {
        const fmtPerson = function(p) { return p.email ? `${p.name} (${p.email})` : `${p.name} ⚠️(이메일 없음)`; };
        const toStr = draft.to.length ? draft.to.map(fmtPerson).join(', ') : '(없음)';
        let md = `📧 **메일 초안**\n- **수신인:** ${toStr}`;
        if (draft.cc.length) md += `\n- **참조인:** ${draft.cc.map(fmtPerson).join(', ')}`;
        md += `\n- **제목:** ${draft.subject || '(제목 없음)'}\n\n**본문**\n${draft.body || '(내용 없음)'}`;
        md += draft.to.some(function(p) { return !p.email; })
            ? `\n\n⚠️ 수신인 중 이메일을 찾지 못한 사람이 있습니다 — 주소록에 등록한 뒤 다시 요청해주세요.`
            : `\n\n💬 이대로 보내려면 "보내줘"라고 말씀해주시거나, 아래 [📤 이대로 보내기] 버튼을 눌러주세요.`;
        return md;
    };

    // 💡 [2026-09-01 신규] "제목/소제목은 Bold로 해줘" 같은 서식 주문을 실제 발송 메일에도 반영하기
    //    위한 변환기 — 채팅 미리보기(_aiMailDraftPreviewMd → _mdToHtml)와 같은 마크다운 문법(**굵게**,
    //    #/##소제목, - 글머리)을 그대로 지원한다. AI는 사용자가 서식을 요청하면 본문에 이 문법을 써서
    //    작성하고(위 프롬프트의 [[MAIL_DRAFT]] 규칙 참고), 여기서 실제 메일 클라이언트에서도 보이도록
    //    인라인 스타일 HTML로 바꾼다(이메일은 외부 CSS/class를 못 쓰므로 항상 style="" 인라인만 사용).
    // (2026-09-29) AI 채팅창(_mdToHtml) 스타일에 맞게 통일:
    //   제목은 font-size 변경 없이 굵기만, 하위 글머리는 '◦', hanging-indent 적용.
    //   email-safe(인라인 스타일만, JS 없음)이면서 채팅창과 동일하게 보이도록 글꼴·크기·색도 명시.
    window._aiMdToMailHtml = function(text) {
        const wrapStyle = "font-family:'Malgun Gothic','Apple SD Gothic Neo',Arial,sans-serif; font-size:13px; color:#222; line-height:1.6;";
        let escaped = escapeHtml(text || '');
        escaped = escaped.replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
        const lines = escaped.split('\n');
        const body = lines.map(function(line) {
            const heading = line.match(/^(#{1,4})\s+(.*)$/);
            if (heading) {
                return '<div style="font-weight:bold; margin:8px 0 3px;">' + heading[2] + '</div>';
            }
            const bullet = line.match(/^(\s*)[-*]\s+(.*)$/);
            if (bullet) {
                const depth = Math.floor(bullet[1].length / 2);
                const mark = depth > 0 ? '&#9702;' : '&#8226;'; // ◦ / •
                const pad = 14 + depth * 16;
                return '<div style="padding-left:' + pad + 'px; text-indent:-14px; margin-bottom:2px;">' + mark + '&nbsp;' + bullet[2] + '</div>';
            }
            if (line.trim() === '') return '<div style="height:6px;"></div>';
            return '<div style="margin-bottom:2px;">' + line + '</div>';
        }).join('');
        return '<div style="' + wrapStyle + '">' + body + '</div>';
    };

    // 💡 실제 발송 — kortek_backend.py의 기존 /send-mail(SMTP)을 그대로 재사용(알람 메일 발송과 동일
    //    엔드포인트). 위 _aiMdToMailHtml로 **굵게**/소제목 등 서식을 실제 HTML로 바꿔서 보낸다
    //    (백엔드가 MIMEText 'html' 고정이라 이미 HTML 메일 — 이스케이프+태그 변환만 여기서 처리).
    window._aiSendMailFromDraft = async function(draft) {
        const toEmails = (draft.to || []).filter(function(p) { return p.email; }).map(function(p) { return p.email; });
        if (!toEmails.length) return { ok: false, error: '수신인 이메일을 찾지 못했습니다. 주소록에 등록한 뒤 다시 시도해주세요.' };
        const ccEmails = (draft.cc || []).filter(function(p) { return p.email; }).map(function(p) { return p.email; });
        const bodyHtml = window._aiMdToMailHtml(draft.body || '');
        try {
            const res = await fetch('http://127.0.0.1:5000/send-mail', {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ to: toEmails.join(','), cc: ccEmails.join(','), subject: draft.subject || '(제목 없음)', body: bodyHtml })
            });
            const data = await res.json();
            return data.ok ? { ok: true } : { ok: false, error: data.error || '알 수 없는 오류' };
        } catch (e) {
            return { ok: false, error: '메일 서버에 연결할 수 없습니다(kortek_backend.bat 실행 여부를 확인해주세요). ' + e.message };
        }
    };

    // 💡 채팅의 [📤 이대로 보내기]/[❌ 취소] 버튼 클릭 핸들러 — draftId가 지금 pending 중인 초안과
    //    같을 때만 동작(그 사이 새 초안/발송으로 이미 소진됐으면 안전하게 무시하고 안내).
    window._aiSendPendingMailDraft = async function(draftId, btn) {
        const pending = window._ganttQaPendingMailDraft;
        if (!pending || pending.id !== draftId) {
            if (window.showToast) window.showToast(window._t('⚠️ 이 초안은 이미 처리되었거나 새 초안으로 대체되었습니다.', '⚠️ This draft has already been handled or replaced by a newer draft.'), 'warning');
            window._renderGanttQaMessages();
            return;
        }
        if (btn) { btn.disabled = true; btn.textContent = '⏳ 발송 중...'; }
        const sendRes = await window._aiSendMailFromDraft(pending);
        window._ganttQaPendingMailDraft = null;
        window._ganttQaHistory.push({
            role: 'ai',
            text: sendRes.ok
                ? `✅ 메일을 발송했습니다. (수신: ${pending.to.filter(function(p){return p.email;}).map(function(p){return p.name;}).join(', ')})`
                : `⚠️ 메일 발송 실패: ${sendRes.error}`,
            uid: 'qamsg_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6)
        });
        window._renderGanttQaMessages();
    };
    window._aiCancelPendingMailDraft = function(draftId) {
        if (window._ganttQaPendingMailDraft && window._ganttQaPendingMailDraft.id === draftId) window._ganttQaPendingMailDraft = null;
        window._ganttQaHistory.push({ role: 'ai', text: '📌 메일 발송을 취소했습니다.', uid: 'qamsg_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6) });
        window._renderGanttQaMessages();
    };

    // ── 💡 [2026-09-01 신규] "📢 공지 등록" — 위 프롬프트의 [[NOTICE_DRAFT]] 규칙 참고 ──────────
    // Gantt 업무와 무관하게 독립적으로 동작(공지 탭 window._noticeItems에 바로 push)하므로 메일 초안보다
    // 단순함. [[MAIL_DRAFT]] 파서와 동일한 관대한 파싱 방식을 그대로 따른다.
    window._parseNoticeDraftBlock = function(blockText) {
        const lines = String(blockText || '').split('\n');
        let title = '', deadlineLine = '', ddayLine, recipLine, correctLine;
        const contentLines = [];
        let inContent = false;
        lines.forEach(function(line) {
            const mTitle    = !inContent && line.match(/^\s*제목\s*:\s*(.*)$/);
            const mDeadline = !inContent && line.match(/^\s*기준일\s*:\s*(.*)$/);
            const mDday     = !inContent && line.match(/^\s*D-day\s*:\s*(.*)$/i);
            const mRecip    = !inContent && line.match(/^\s*수신인\s*:\s*(.*)$/);
            const mCorrect  = !inContent && line.match(/^\s*정정\s*:\s*(.*)$/);
            const mContent  = !inContent && line.match(/^\s*내용\s*:\s*(.*)$/);
            if (mTitle)    { title = mTitle[1].trim(); return; }
            if (mDeadline) { deadlineLine = mDeadline[1].trim(); return; }
            if (mDday)     { ddayLine = mDday[1].trim(); return; }
            if (mRecip)    { recipLine = mRecip[1].trim(); return; }
            if (mCorrect)  { correctLine = mCorrect[1].trim(); return; }
            if (mContent)  { inContent = true; if (mContent[1].trim()) contentLines.push(mContent[1]); return; }
            if (inContent) contentLines.push(line);
        });
        const splitNames = function(s) { return String(s || '').split(/[,，、]/).map(function(x) { return x.trim(); }).filter(Boolean); };
        const parseDays  = function(s) { return String(s || '').split(/[,，、]/).map(function(x) { return parseInt(x.trim(), 10); }).filter(function(n) { return !isNaN(n); }); };
        // 💡 기준일은 쉼표로 구분된 여러 날짜를 허용 — 날짜마다 별도 공지가 등록됨
        const deadlines = deadlineLine ? deadlineLine.split(/[,，、]/).map(function(d) { return d.trim(); }).filter(Boolean) : [];
        // 💡 [2026-09-13 신규] "정정: true" — AI가 "정정해줘/이전 것 삭제 후 다시 등록" 요청을 받을 때
        //    이 필드를 삽입. 등록 시 같은 제목의 기존 공지를 모두 삭제 후 새 공지를 등록한다.
        const correctMode = correctLine ? /^(true|yes|1|예|맞|네)$/i.test(correctLine) : false;
        return {
            title: title,
            deadline: deadlines[0] || '',    // 하위호환 — 단일 날짜 경로도 유지
            deadlines: deadlines,            // 다중 날짜 배열 (0개면 빈 배열)
            alarmDays: ddayLine ? parseDays(ddayLine) : [0],
            recipientNames: recipLine !== undefined ? splitNames(recipLine) : [],
            body: contentLines.join('\n').trim(),
            correctMode: correctMode         // 정정 모드: true면 같은 제목 기존 공지 삭제 후 등록
        };
    };

    // 💡 수신인 이름 목록 → _nmCollectRecipients()와 동일한 모양의 행 배열(이메일까지 resolve됨).
    //    메일 초안과 동일하게 window._aiResolveNameToEmail(로컬 데이터만 조회, AI에겐 이메일을 안 알려줌)을 재사용.
    window._aiResolveNamesToRecipients = function(names) {
        return (names || []).map(function(n) {
            const r = window._aiResolveNameToEmail(n);
            return { name: r.name, email: r.email || '', telegramId: '', emailOn: !!r.email, tgOn: false };
        });
    };

    window._aiBuildNoticeDraftFromParsed = function(parsed) {
        const deadlines = (parsed.deadlines && parsed.deadlines.length) ? parsed.deadlines : (parsed.deadline ? [parsed.deadline] : []);
        return {
            id: 'noticedraft_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
            title: parsed.title || '',
            deadline: deadlines[0] || '',    // 하위호환
            deadlines: deadlines,            // 다중 날짜 배열
            alarmDays: (parsed.alarmDays && parsed.alarmDays.length ? parsed.alarmDays : [0]).slice().sort(function(a, b) { return b - a; }),
            recipients: window._aiResolveNamesToRecipients(parsed.recipientNames),
            body: parsed.body || '',
            correctMode: !!parsed.correctMode  // 정정 모드 전달
        };
    };

    window._aiNoticeDraftPreviewMd = function(draft) {
        const fmtPerson = function(p) { return p.email ? `${p.name} (${p.email})` : `${p.name} ⚠️(이메일 없음)`; };
        const recipStr = draft.recipients.length ? draft.recipients.map(fmtPerson).join(', ') : '(등록 후 직접 선택 필요)';
        const dls = (draft.deadlines && draft.deadlines.length) ? draft.deadlines : (draft.deadline ? [draft.deadline] : []);
        const dlStr = dls.length > 1 ? `${dls.join(', ')} (${dls.length}개 날짜 → 공지 ${dls.length}건 등록)` : (dls[0] || '⚠️(기준일 없음)');
        // 💡 [2026-09-13 신규] 정정 모드 안내 — 같은 제목의 기존 공지가 삭제된다는 것을 미리 알려줌
        const correctHint = draft.correctMode
            ? `\n\n🔄 **정정 모드**: 제목이 "${draft.title || ''}"인 기존 공지를 모두 삭제하고 새로 등록합니다.`
            : '';
        let md = `📢 **공지 초안**\n- **제목:** ${draft.title || '(제목 없음)'}\n- **기준일:** ${dlStr}\n- **알림 시점:** ${draft.alarmDays.map(function(d) { return 'D-' + d; }).join(', ')}\n- **수신 대상:** ${recipStr}`;
        md += `\n\n**내용**\n${draft.body || '(내용 없음)'}`;
        md += correctHint;
        if (!dls.length) md += `\n\n⚠️ 기준일이 없어 등록할 수 없습니다 — 기준일을 알려주세요.`;
        else if (!draft.title) md += `\n\n⚠️ 제목이 없어 등록할 수 없습니다 — 제목을 알려주세요.`;
        else if (draft.recipients.some(function(p) { return !p.email; })) md += `\n\n⚠️ 수신 대상 중 이메일을 찾지 못한 사람이 있습니다.`;
        md += `\n\n💬 이대로 등록하려면 "등록해줘"라고 말씀해주시거나, 아래 [📢 이대로 등록] 버튼을 눌러주세요.`;
        return md;
    };

    // 💡 실제 등록 — window.saveNoticeItem()의 "신규 등록" 분기와 동일한 데이터 모양으로 push.
    //    recipientMode는 항상 'custom'으로 고정(AI가 만든 명단이 전역 공용 기본수신 명단을
    //    조용히 덮어쓰지 않도록 — window._nmPersistRecipientMode의 'default' 분기 참고).
    window._aiRegisterNoticeFromDraft = function(draft) {
        const dls = (draft.deadlines && draft.deadlines.length) ? draft.deadlines : (draft.deadline ? [draft.deadline] : []);
        if (!draft.title || !dls.length) return { ok: false, error: '제목 또는 기준일이 없습니다.' };
        // 💡 [2026-09-13 신규] 정정 모드: 같은 제목의 기존 공지를 모두 삭제 후 새로 등록
        //    "정정해줘"/"이전 것 지우고 다시 등록" 요청에서 AI가 draft.correctMode=true를 세팅함.
        let deletedCount = 0;
        if (draft.correctMode && draft.title) {
            const titleToDelete = draft.title.trim();
            const before = window._noticeItems.length;
            window._noticeItems = window._noticeItems.filter(function(n) {
                if ((n.title || '').trim() === titleToDelete) {
                    // 기존 알람 localStorage 키도 정리
                    [7, 3, 1, 0].forEach(function(d) {
                        try { localStorage.removeItem('notice_alarm_' + n.id + '_d' + d); } catch(e) {}
                    });
                    return false;
                }
                return true;
            });
            deletedCount = before - window._noticeItems.length;
        }
        // 💡 날짜마다 별도 공지 1건씩 등록 — 여러 날짜를 한 번에 처리
        dls.forEach(function(dl, i) {
            window._noticeItems.push({
                id: 'notice_' + Date.now() + '_' + i, title: draft.title, body: draft.body, deadline: dl,
                alarmDays: draft.alarmDays, recipients: draft.recipients, recipientMode: 'custom',
                status: 'active', sentLog: [], createdAt: new Date().toISOString().slice(0, 10)
            });
        });
        window._noticeSave();
        if (window.renderNoticeTab) window.renderNoticeTab();
        return { ok: true, count: dls.length, deletedCount: deletedCount };
    };

    window._aiRegisterPendingNoticeDraft = async function(draftId, btn) {
        const pending = window._ganttQaPendingNoticeDraft;
        if (!pending || pending.id !== draftId) {
            if (window.showToast) window.showToast(window._t('⚠️ 이 초안은 이미 처리되었거나 새 초안으로 대체되었습니다.', '⚠️ This draft has already been handled or replaced by a newer draft.'), 'warning');
            window._renderGanttQaMessages();
            return;
        }
        if (btn) { btn.disabled = true; btn.textContent = '⏳ 등록 중...'; }
        const res = window._aiRegisterNoticeFromDraft(pending);
        window._ganttQaPendingNoticeDraft = null;
        let resText = '';
        if (res.ok) {
            const cntStr = res.count > 1 ? ` (${res.count}개 날짜 → ${res.count}건 등록)` : '';
            const delStr = res.deletedCount > 0 ? ` 기존 공지 ${res.deletedCount}건을 삭제하고 정정 등록했습니다.` : '';
            resText = delStr
                ? `✅ "${pending.title}" 공지를 정정했습니다.${cntStr}${delStr}`
                : `✅ "${pending.title}" 공지를 등록했습니다.${cntStr}`;
        } else {
            resText = `⚠️ 공지 등록 실패: ${res.error}`;
        }
        window._ganttQaHistory.push({
            role: 'ai',
            text: resText,
            uid: 'qamsg_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6)
        });
        window._renderGanttQaMessages();
    };
    window._aiCancelPendingNoticeDraft = function(draftId) {
        if (window._ganttQaPendingNoticeDraft && window._ganttQaPendingNoticeDraft.id === draftId) window._ganttQaPendingNoticeDraft = null;
        window._ganttQaHistory.push({ role: 'ai', text: '📌 공지 등록을 취소했습니다.', uid: 'qamsg_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6) });
        window._renderGanttQaMessages();
    };

    // ── 💡 [2026-09-01 신규] "📌 알람 세부 설정" — 위 프롬프트의 [[ALARM_DRAFT:번호]] 규칙 참고 ──────────
    // 기존 window._aiAssistSetAlarm(단순 켜기/끄기, 확인 없이 즉시 실행)과 달리, D-day/수신 대상/제목·내용
    // 오버라이드까지 바꾸는 경우엔 실제 발송 대상이 달라질 수 있어 메일 발송과 동일하게 미리보기 확인을 거친다.
    // 언급되지 않은 필드는 undefined로 남겨 "기존 설정 유지"를 표현한다(빈 배열/빈 문자열과 구분).
    window._parseAlarmDraftBlock = function(blockText) {
        const lines = String(blockText || '').split('\n');
        let ddayLine, recipLine, titleLine, contentLine;
        const contentLines = [];
        let inContent = false;
        lines.forEach(function(line) {
            const mDday    = !inContent && line.match(/^\s*D-day\s*:\s*(.*)$/i);
            const mRecip   = !inContent && line.match(/^\s*수신인\s*:\s*(.*)$/);
            const mTitle   = !inContent && line.match(/^\s*제목\s*:\s*(.*)$/);
            const mContent = !inContent && line.match(/^\s*내용\s*:\s*(.*)$/);
            if (mDday)    { ddayLine = mDday[1].trim(); return; }
            if (mRecip)   { recipLine = mRecip[1].trim(); return; }
            if (mTitle)   { titleLine = mTitle[1].trim(); return; }
            if (mContent) { inContent = true; contentLine = ''; if (mContent[1].trim()) contentLines.push(mContent[1]); return; }
            if (inContent) contentLines.push(line);
        });
        const splitNames = function(s) { return String(s || '').split(/[,，、]/).map(function(x) { return x.trim(); }).filter(Boolean); };
        const parseDays  = function(s) { return String(s || '').split(/[,，、]/).map(function(x) { return parseInt(x.trim(), 10); }).filter(function(n) { return !isNaN(n); }); };
        return {
            alarmDays: ddayLine !== undefined ? parseDays(ddayLine) : undefined,
            recipientNames: recipLine !== undefined ? splitNames(recipLine) : undefined,
            titleOverride: titleLine !== undefined ? titleLine : undefined,
            contentOverride: contentLine !== undefined ? contentLines.join('\n').trim() : undefined
        };
    };

    // 💡 rowIndex가 실제로 "알람을 걸 수 있는" 업무인지(존재하는지 + 완료 예정일이 있는지) 확인.
    //    ⚠️ window.collectAlarmItems()는 "이미 _알림이 켜진" 행만 돌려주므로(아직 한 번도 알람을 켠 적
    //    없는 업무는 제외됨) 그 결과를 그대로 재사용하면 안 된다 — 여기서는 collectAlarmItems() 안의
    //    완료예정일/업무명 추출 로직만 그대로 가져와 _알림 상태와 무관하게 직접 계산한다.
    window._aiGetAlarmEligibleRowInfo = function(rowIndex) {
        const row = (typeof globalData !== 'undefined' && globalData) ? globalData[rowIndex] : null;
        if (!row || row._level === undefined) return null;
        const ci = window.colIdx || {};
        let dueRaw = String(row[ci.plan] || '').trim();
        if ((!dueRaw || dueRaw === '-') && row._calcPlanTs && window.formatTsToYMD) dueRaw = window.formatTsToYMD(row._calcPlanTs);
        if (!dueRaw || dueRaw === '-') return null;
        const dueDate = new Date(dueRaw);
        if (isNaN(dueDate)) return null;
        const origByLevel = row._level === 0 ? row._origDev : (row._level === 1 ? row._origT1 : (row._level === 2 ? row._origT2 : (row._level === 3 ? row._origT3 : row._origT4)));
        let wbsColIdx = (row._level === 0) ? ci.devStage : (row._level === 1 ? ci.taskType1 : (row._level === 2 ? ci.taskType2 : (row._level === 3 ? ci.taskType3 : ci.taskType4)));
        if ((wbsColIdx === undefined || wbsColIdx === -1) && ci.wbs !== -1) wbsColIdx = ci.wbs;
        let taskName = (origByLevel || '') || (wbsColIdx !== undefined && wbsColIdx > -1 ? row[wbsColIdx] : '') || '';
        taskName = taskName.toString().trim().replace(/^🌐\s*/, '') || '-';
        return { taskName: row._알림제목오버라이드 || taskName };
    };

    // 💡 위 정보로 대상 업무를 검증 — 여기서 걸러지면 채팅에 초안(pending state)을 아예 만들지 않고
    //    바로 오류 안내만 붙인다.
    window._aiBuildAlarmDraftFromParsed = function(rowIndex, parsed) {
        const info = window._aiGetAlarmEligibleRowInfo(rowIndex);
        if (!info) {
            const row = (typeof globalData !== 'undefined' && globalData) ? globalData[rowIndex] : null;
            return { ok: false, reason: (!row || row._level === undefined) ? 'not-found' : 'no-due-date' };
        }
        return {
            ok: true,
            id: 'alarmdraft_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
            rowIdx: rowIndex,
            taskName: info.taskName,
            alarmDays: parsed.alarmDays,       // undefined = 기존 설정 유지
            recipients: parsed.recipientNames !== undefined ? window._aiResolveNamesToRecipients(parsed.recipientNames) : undefined,
            titleOverride: parsed.titleOverride,
            contentOverride: parsed.contentOverride
        };
    };

    window._aiAlarmDraftPreviewMd = function(draft) {
        const fmtPerson = function(p) { return p.email ? `${p.name} (${p.email})` : `${p.name} ⚠️(이메일 없음)`; };
        let md = `📌 **알람 설정 초안 — "${draft.taskName}"**`;
        md += draft.alarmDays !== undefined
            ? `\n- **알림 시점:** ${draft.alarmDays.length ? draft.alarmDays.slice().sort(function(a, b) { return b - a; }).map(function(d) { return 'D-' + d; }).join(', ') : '(없음)'}`
            : `\n- **알림 시점:** (기존 설정 유지)`;
        md += draft.recipients !== undefined
            ? `\n- **수신 대상:** ${draft.recipients.length ? draft.recipients.map(fmtPerson).join(', ') : '(없음)'}`
            : `\n- **수신 대상:** (기존 설정 유지)`;
        if (draft.titleOverride !== undefined) md += `\n- **제목 변경:** ${draft.titleOverride || '(원래 업무명으로 되돌림)'}`;
        if (draft.contentOverride !== undefined) md += `\n- **내용 변경:** ${draft.contentOverride || '(원래 업무 내용으로 되돌림)'}`;
        if (draft.recipients && draft.recipients.some(function(p) { return !p.email; })) md += `\n\n⚠️ 수신 대상 중 이메일을 찾지 못한 사람이 있습니다.`;
        md += `\n\n💬 이대로 적용하려면 "적용해줘"라고 말씀해주시거나, 아래 [📌 이대로 적용] 버튼을 눌러주세요.`;
        return md;
    };

    // 💡 실제 적용 — window._asPersistTitleContentOverride/saveAlarmSchedule과 동일한 row 속성들을
    //    직접 채운다(알람 일정 모달을 거치지 않고도 결과는 완전히 동일). 언급 안 된 필드는 건드리지 않음.
    window._aiApplyAlarmDraft = function(draft) {
        const row = (typeof globalData !== 'undefined' && globalData) ? globalData[draft.rowIdx] : null;
        if (!row) return { ok: false, error: '해당 업무를 더 이상 찾을 수 없습니다.' };
        row._알림 = true;
        if (draft.alarmDays !== undefined) row._알림일정 = draft.alarmDays.slice();
        if (draft.recipients !== undefined) {
            row._알림수신자모드 = 'custom';
            row._알림수신자 = draft.recipients;
        }
        if (draft.titleOverride !== undefined) {
            if (draft.titleOverride) row._알림제목오버라이드 = draft.titleOverride; else delete row._알림제목오버라이드;
        }
        if (draft.contentOverride !== undefined) {
            if (draft.contentOverride) row._알림내용오버라이드 = draft.contentOverride; else delete row._알림내용오버라이드;
        }
        logChange(draft.rowIdx, -1, '알림 설정', '알람 세부 설정 적용', 'AI 문답으로 설정');
        renderTable(globalData);
        applyFilters();
        if (window.paintRowSelection) window.paintRowSelection();
        const alarmPanel = document.getElementById('tab-alarm');
        if (alarmPanel && alarmPanel.classList.contains('active') && window.renderAlarmTab) window.renderAlarmTab();
        return { ok: true };
    };

    window._aiApplyPendingAlarmDraft = async function(draftId, btn) {
        const pending = window._ganttQaPendingAlarmDraft;
        if (!pending || pending.id !== draftId) {
            if (window.showToast) window.showToast(window._t('⚠️ 이 초안은 이미 처리되었거나 새 초안으로 대체되었습니다.', '⚠️ This draft has already been handled or replaced by a newer draft.'), 'warning');
            window._renderGanttQaMessages();
            return;
        }
        if (btn) { btn.disabled = true; btn.textContent = '⏳ 적용 중...'; }
        const res = window._aiApplyAlarmDraft(pending);
        window._ganttQaPendingAlarmDraft = null;
        window._ganttQaHistory.push({
            role: 'ai',
            text: res.ok ? `✅ "${pending.taskName}" 업무의 알람 설정을 적용했습니다.` : `⚠️ 알람 설정 적용 실패: ${res.error}`,
            uid: 'qamsg_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6)
        });
        window._renderGanttQaMessages();
    };
    window._aiCancelPendingAlarmDraft = function(draftId) {
        if (window._ganttQaPendingAlarmDraft && window._ganttQaPendingAlarmDraft.id === draftId) window._ganttQaPendingAlarmDraft = null;
        window._ganttQaHistory.push({ role: 'ai', text: '📌 알람 설정을 취소했습니다.', uid: 'qamsg_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6) });
        window._renderGanttQaMessages();
    };

    // ── 💡 [2026-09-03 신규] Gantt 수정 초안(GANTT_EDIT_DRAFT) / 새 행 추가 초안(GANTT_ADD_DRAFT) ──────────
    //    알람 세부 설정(ALARM_DRAFT)·메일 초안(MAIL_DRAFT)과 동일한 "초안→확인→적용" 2단계 왕복 패턴.

    window._ganttQaPendingEditDraft = null; // 현재 pending 중인 수정 초안 (1건만 유지)
    window._ganttQaPendingAddDraft  = null; // 현재 pending 중인 추가 초안 (1건만 유지)

    // ── GANTT_EDIT_DRAFT 파서 ──
    window._parseGanttEditDraftBlock = function(blockText) {
        const lines = String(blockText || '').split('\n');
        let taskName, assignee, startDate, endDate, status;
        const contentLines = []; let inContent = false;
        lines.forEach(function(line) {
            if (inContent) { contentLines.push(line); return; }
            const m = line.match(/^\s*(업무명|담당|시작일|완료일|상태|내용)\s*:\s*(.*)$/);
            if (!m) return;
            const key = m[1].trim(); const val = m[2].trim();
            if (key === '업무명') taskName = val;
            else if (key === '담당') assignee = val;
            else if (key === '시작일') startDate = val;
            else if (key === '완료일') endDate = val;
            else if (key === '상태') status = val;
            else if (key === '내용') { inContent = true; if (val) contentLines.push(val); }
        });
        return { taskName, assignee, startDate, endDate, status, content: inContent ? contentLines.join('\n').trim() : undefined };
    };

    window._aiBuildGanttEditDraft = function(rowIndex, parsed) {
        const row = (typeof globalData !== 'undefined' && globalData) ? globalData[rowIndex] : null;
        if (!row || row._level === undefined) return { ok: false };
        const lv = row._level;
        const currentLabel = (lv === 0 ? row._origDev : lv === 1 ? row._origT1 : lv === 2 ? row._origT2 : lv === 3 ? row._origT3 : row._origT4) || '(제목없음)';
        return { ok: true, id: 'ganttEdit_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6), rowIdx: rowIndex, currentLabel, taskName: parsed.taskName, assignee: parsed.assignee, startDate: parsed.startDate, endDate: parsed.endDate, status: parsed.status, content: parsed.content };
    };

    window._aiGanttEditDraftPreviewMd = function(draft) {
        let md = `✏️ **Gantt 수정 초안 — "${draft.currentLabel}"**`;
        if (draft.taskName !== undefined) md += `\n- **업무명:** ${draft.taskName}`;
        if (draft.assignee !== undefined) md += `\n- **담당자:** ${draft.assignee}`;
        if (draft.startDate !== undefined) md += `\n- **시작일:** ${draft.startDate}`;
        if (draft.endDate !== undefined) md += `\n- **완료일:** ${draft.endDate}`;
        if (draft.status !== undefined) md += `\n- **상태:** ${draft.status}`;
        if (draft.content !== undefined) md += `\n- **내용:** ${String(draft.content).slice(0, 80)}${String(draft.content).length > 80 ? '...' : ''}`;
        md += `\n\n💬 이대로 반영하려면 "적용해줘"라고 말씀해주시거나, 아래 [✏️ 이대로 적용] 버튼을 눌러주세요.`;
        return md;
    };

    window._aiApplyGanttEditDraft = function(draft) {
        if (window._qaRowUnpin9) { const up = window._qaRowUnpin9(draft._pin); if (!up.ok) return { ok: false, error: up.message }; draft.rowIdx = up.idx[0]; }   // 번호가 아니라 초안을 만들 때의 그 줄
        const row = (typeof globalData !== 'undefined' && globalData) ? globalData[draft.rowIdx] : null;
        if (!row || row._level === undefined) return { ok: false, error: '해당 업무를 더 이상 찾을 수 없습니다.' };
        const ci = window.colIdx || {};
        if (draft.taskName !== undefined && draft.taskName) {
            const lv = row._level;
            row._origDev = ''; row._origT1 = ''; row._origT2 = ''; row._origT3 = ''; row._origT4 = '';
            if (lv === 0) row._origDev = draft.taskName; else if (lv === 1) row._origT1 = draft.taskName; else if (lv === 2) row._origT2 = draft.taskName; else if (lv === 3) row._origT3 = draft.taskName; else row._origT4 = draft.taskName;
        }
        if (draft.assignee !== undefined && ci.assignee !== undefined && ci.assignee !== -1) row[ci.assignee] = draft.assignee;
        if (draft.startDate !== undefined && ci.start !== undefined && ci.start !== -1) { row[ci.start] = draft.startDate; row._explicitStartTs = draft.startDate ? new Date(draft.startDate).getTime() : null; row._startForced = !!draft.startDate; }
        if (draft.endDate !== undefined && ci.plan !== undefined && ci.plan !== -1) { row[ci.plan] = draft.endDate; row._explicitPlanTs = draft.endDate ? new Date(draft.endDate).getTime() : null; row._planForced = !!draft.endDate; }
        if (draft.status !== undefined && ci.status !== undefined && ci.status !== -1) row[ci.status] = (window._ganttStatusStore && window._ganttStatusStore(draft.status)) || draft.status; // 🏷 할 일/한 일/막힌 일·옛 값 → 진행/완료/지연
        if (draft.content !== undefined && ci.content !== undefined && ci.content !== -1) row[ci.content] = draft.content;
        logChange(draft.rowIdx, -1, '업무 수정', `"${draft.currentLabel}" AI 문답으로 수정`, 'AI 문답');
        window.recalculateSchedules();
        return { ok: true };
    };

    window._aiApplyPendingGanttEditDraft = function(draftId, btn) {
        const pending = window._ganttQaPendingEditDraft;
        if (!pending || pending.id !== draftId) { if (window.showToast) window.showToast(window._t('⚠️ 이 초안은 이미 처리되었거나 새 초안으로 대체되었습니다.', '⚠️ This draft has already been handled or replaced by a newer draft.'), 'warning'); window._renderGanttQaMessages(); return; }
        if (btn) { btn.disabled = true; btn.textContent = '⏳ 적용 중...'; }
        const res = window._aiApplyGanttEditDraft(pending);
        window._ganttQaPendingEditDraft = null;
        window._ganttQaHistory.push({ role: 'ai', text: res.ok ? `✅ "${pending.currentLabel}" 업무 수정을 적용했습니다.` : `⚠️ 수정 실패: ${res.error}`, uid: 'qamsg_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6) });
        window._renderGanttQaMessages();
    };
    window._aiCancelPendingGanttEditDraft = function(draftId) {
        if (window._ganttQaPendingEditDraft && window._ganttQaPendingEditDraft.id === draftId) window._ganttQaPendingEditDraft = null;
        window._ganttQaHistory.push({ role: 'ai', text: '✏️ 수정을 취소했습니다.', uid: 'qamsg_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6) });
        window._renderGanttQaMessages();
    };

    // ── 💡 [2026-09-07 신규] "다른 프로젝트에 대한 실행 요청" 확인/취소 ─────────────────────────
    window._aiCancelPendingOpenExecDraft = function(draftId) {
        if (window._ganttQaPendingOpenExecDraft && window._ganttQaPendingOpenExecDraft.id === draftId) window._ganttQaPendingOpenExecDraft = null;
        window._ganttQaHistory.push({ role: 'ai', text: window._currentLang === 'en' ? '🔓 Canceled opening the project.' : '🔓 프로젝트 열기를 취소했습니다.', uid: 'qamsg_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6) });
        window._renderGanttQaMessages();
    };
    // 💡 확인 버튼을 누르면: ① 그 프로젝트를 새 탭으로 실제로 열어(executeLoadFile — 프로젝트 열기와
    //    100% 동일한 코드경로라 autosave/실행취소/변경이력/저장충돌감지가 전부 그대로 적용됨) 진짜
    //    "현재 프로젝트"로 만든 다음 ② 같은 질문을 다시 물어서(이번엔 다른 프로젝트 컨텍스트 없이,
    //    평소와 동일한 프롬프트로) #G번호 기반 태그가 정상적으로 나오게 하고, sendGanttQaMessage와
    //    완전히 같은 후속 처리(window._aiProcessGanttQaTurn)를 거친다 — 그래서 "질문 대상으로 다른
    //    프로젝트를 고르는 것도 결국 그 프로젝트를 연 것과 동일한 조건"이라는 목표대로, 열고 난 뒤에는
    //    VIEW_MAIL(원문보기)·Gantt 이동·메일/공지/알람/행추가·수정 초안까지 전부 평소와 똑같이 동작한다.
    window._aiOpenProjectAndReask = async function(draftId, btn) {
        const _oEn = window._currentLang === 'en';
        const pending = window._ganttQaPendingOpenExecDraft;
        if (!pending || pending.id !== draftId) {
            if (window.showToast) window.showToast(_oEn ? '⚠️ This request was already handled or replaced by a newer one.' : '⚠️ 이 요청은 이미 처리되었거나 새 요청으로 대체되었습니다.', 'warning');
            window._renderGanttQaMessages();
            return;
        }
        if (btn) { btn.disabled = true; btn.textContent = _oEn ? '⏳ Opening...' : '⏳ 여는 중...'; }
        window._ganttQaPendingOpenExecDraft = null;
        const entry = pending.entry;

        try {
            if (!window.executeLoadFile) throw new Error(_oEn ? 'Could not find the project-open function.' : '프로젝트 열기 기능을 찾을 수 없습니다.');
            await window.executeLoadFile(entry.drive_file_id, entry.file_name, true); // silent=true — 안내는 아래서 직접 표시

            // 이제 그 프로젝트가 "현재 프로젝트"가 됐으므로 질문 대상 드롭다운도 되돌린다.
            window._ganttQaTargetProject = null;
            const sel = document.getElementById('gantt-qa-target-project');
            if (sel) sel.value = '';
            const input = document.getElementById('gantt-qa-input');
            if (input) input.placeholder = _oEn ? 'Ask about this project... (Enter=Send, Shift+Enter=New line)' : '이 프로젝트에 대해 질문해보세요... (Enter=전송, Shift+Enter=줄바꿈)';

            window._ganttQaHistory.push({ role: 'ai', text: _oEn ? `🔓 Opened **[${entry.label}]** in a new tab. Continuing with your request...` : `🔓 **[${entry.label}]** 프로젝트를 새 탭으로 열었습니다. 이어서 요청하신 작업을 처리합니다...`, uid: 'qamsg_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6) });
            window._renderGanttQaMessages();

            const apiKey = window.getActiveAiKey ? window.getActiveAiKey() : null;
            if (!apiKey) throw new Error(_oEn ? 'No AI API key is configured.' : 'AI API 키가 설정되어 있지 않습니다.');
            const priorHistory = window._ganttQaHistory.slice();
            // 💡 이제 진짜 현재 프로젝트이므로 다른 프로젝트 컨텍스트(manualOtherProjectTexts) 없이 평소와 동일하게 질문
            const prompt = await window._buildGanttQaPrompt(pending.question, priorHistory);
            const result = await window._withTimeout(window.callAiBackend(apiKey, prompt, {}), 60000, _oEn ? '⏱️ No AI response within 60 seconds. Check your network and try again.' : '⏱️ AI 응답이 60초 안에 오지 않았습니다. 네트워크 상태를 확인하고 다시 시도해주세요.');
            if (!result.ok) throw result.error || new Error(_oEn ? 'Unknown error' : '알 수 없는 오류');
            const text = window._extractGanttQaAiText(result);

            const processed = await window._aiProcessGanttQaTurn(text, pending.question, pending.question, priorHistory, apiKey, null);
            window._ganttQaHistory.push({ role: 'ai', text: processed.text, uid: 'qamsg_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6), question: pending.question, mailDraftId: processed.mailDraftId, noticeDraftId: processed.noticeDraftId, alarmDraftId: processed.alarmDraftId, ganttEditDraftId: processed.ganttEditDraftId, ganttAddDraftId: processed.ganttAddDraftId, openExecDraftId: processed.openExecDraftId });
        } catch (e) {
            window._ganttQaHistory.push({ role: 'ai', text: (_oEn ? '⚠️ Error: ' : '⚠️ 오류: ') + (e && e.message ? e.message : e), error: true });
        } finally {
            window._renderGanttQaMessages();
        }
    };

    // ── GANTT_ADD_DRAFT 파서 ──
    window._parseGanttAddDraftBlock = function(blockText) {
        const lines = String(blockText || '').split('\n');
        let position, taskName, level, assignee, startDate, endDate, status;
        const contentLines = []; let inContent = false;
        lines.forEach(function(line) {
            if (inContent) { contentLines.push(line); return; }
            const m = line.match(/^\s*(위치|업무명|레벨|담당|시작일|완료일|상태|내용)\s*:\s*(.*)$/);
            if (!m) return;
            const key = m[1].trim(); const val = m[2].trim();
            if (key === '위치') position = parseInt(val, 10);
            else if (key === '업무명') taskName = val;
            else if (key === '레벨') level = parseInt(val, 10);
            else if (key === '담당') assignee = val;
            else if (key === '시작일') startDate = val;
            else if (key === '완료일') endDate = val;
            else if (key === '상태') status = val;
            else if (key === '내용') { inContent = true; if (val) contentLines.push(val); }
        });
        return { position: isNaN(position) ? null : position, taskName: taskName || '새로운 업무', level: isNaN(level) ? 1 : Math.max(0, Math.min(4, level)), assignee: assignee || '', startDate: startDate || '', endDate: endDate || '', status: status || '진행', content: contentLines.join('\n').trim() };
    };

    window._aiGanttAddDraftPreviewMd = function(draft) {
        const lvNames = ['대분류(Lv0)', '소요1(Lv1)', '소요2(Lv2)', '소요3(Lv3)', '소요4(Lv4)'];
        let md = `➕ **새 행 추가 초안**\n- **업무명:** ${draft.taskName}\n- **레벨:** ${lvNames[draft.level] || draft.level}`;
        if (draft.assignee) md += `\n- **담당자:** ${draft.assignee}`;
        if (draft.startDate) md += `\n- **시작일:** ${draft.startDate}`;
        if (draft.endDate) md += `\n- **완료일:** ${draft.endDate}`;
        if (draft.status) md += `\n- **상태:** ${draft.status}`;
        if (draft.content) md += `\n- **내용:** ${String(draft.content).slice(0, 80)}${String(draft.content).length > 80 ? '...' : ''}`;
        md += `\n- **삽입 위치:** ${draft.position !== null ? '#G' + draft.position + ' 아래' : '마지막'}`;
        md += `\n\n💬 이대로 추가하려면 "추가해줘"라고 말씀해주시거나, 아래 [➕ 이대로 추가] 버튼을 눌러주세요.`;
        return md;
    };

    window._aiApplyGanttAddDraft = function(draft) {
        const gd = typeof globalData !== 'undefined' ? globalData : null;
        if (!gd || gd.length < 1) return { ok: false, error: '데이터 없음' };
        if (window._qaRowUnpin9) { const up = window._qaRowUnpin9(draft._pin); if (!up.ok) return { ok: false, error: up.message }; if (up.idx.length) draft.position = up.idx[0]; }
        const ci = window.colIdx || {};
        const insertAfterIdx = (draft.position !== null && draft.position >= 1 && draft.position < gd.length) ? draft.position : gd.length - 1;
        const refRow = gd[insertAfterIdx] || gd[1];
        const newRow = new Array((gd[0] || []).length).fill('');
        if (refRow) {
            const skipCols = [ci.no, ci.bogo, ci.start, ci.plan, ci.period, ci.dur1, ci.dur2, ci.dur3, ci.dur4, ci.chart, ci.content, ci.answer, ci.devStage, ci.taskType1, ci.taskType2, ci.taskType3, ci.taskType4];
            for (let i = 0; i < newRow.length; i++) { if (skipCols.includes(i)) continue; newRow[i] = refRow[i] || ''; }
        }
        const lv = draft.level;
        newRow._level = lv; newRow._origDev = ''; newRow._origT1 = ''; newRow._origT2 = ''; newRow._origT3 = ''; newRow._origT4 = '';
        if (lv === 0) newRow._origDev = draft.taskName; else if (lv === 1) newRow._origT1 = draft.taskName; else if (lv === 2) newRow._origT2 = draft.taskName; else if (lv === 3) newRow._origT3 = draft.taskName; else newRow._origT4 = draft.taskName;
        if (ci.assignee !== undefined && ci.assignee !== -1 && draft.assignee) newRow[ci.assignee] = draft.assignee;
        if (ci.status !== undefined && ci.status !== -1) newRow[ci.status] = (window._ganttStatusStore && window._ganttStatusStore(draft.status)) || draft.status || '진행';
        if (ci.content !== undefined && ci.content !== -1 && draft.content) newRow[ci.content] = draft.content;
        newRow._explicitStartTs = null; newRow._explicitPlanTs = null; newRow._startForced = false; newRow._planForced = false; newRow._finalDuration = 1;
        if (draft.startDate && ci.start !== undefined && ci.start !== -1) { newRow[ci.start] = draft.startDate; newRow._explicitStartTs = new Date(draft.startDate).getTime() || null; newRow._startForced = true; }
        if (draft.endDate && ci.plan !== undefined && ci.plan !== -1) { newRow[ci.plan] = draft.endDate; newRow._explicitPlanTs = new Date(draft.endDate).getTime() || null; newRow._planForced = true; }
        if (ci.period !== undefined && ci.period !== -1) newRow[ci.period] = '1';
        if (lv === 1 && ci.dur1 !== undefined && ci.dur1 !== -1) newRow[ci.dur1] = '1';
        if (lv === 2 && ci.dur2 !== undefined && ci.dur2 !== -1) newRow[ci.dur2] = '1';
        if (lv === 3 && ci.dur3 !== undefined && ci.dur3 !== -1) newRow[ci.dur3] = '1';
        if (lv === 4 && ci.dur4 !== undefined && ci.dur4 !== -1) newRow[ci.dur4] = '1';
        gd.splice(insertAfterIdx + 1, 0, newRow);
        logChange(insertAfterIdx + 1, -1, '없음', '행 추가됨 (AI 문답으로 추가)');
        window.recalculateSchedules();
        return { ok: true };
    };

    window._aiApplyPendingGanttAddDraft = function(draftId, btn) {
        const pending = window._ganttQaPendingAddDraft;
        if (!pending || pending.id !== draftId) { if (window.showToast) window.showToast(window._t('⚠️ 이 초안은 이미 처리되었거나 새 초안으로 대체되었습니다.', '⚠️ This draft has already been handled or replaced by a newer draft.'), 'warning'); window._renderGanttQaMessages(); return; }
        if (btn) { btn.disabled = true; btn.textContent = '⏳ 추가 중...'; }
        const res = window._aiApplyGanttAddDraft(pending);
        window._ganttQaPendingAddDraft = null;
        window._ganttQaHistory.push({ role: 'ai', text: res.ok ? `✅ "${pending.taskName}" 업무를 새로 추가했습니다.` : `⚠️ 추가 실패: ${res.error}`, uid: 'qamsg_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6) });
        window._renderGanttQaMessages();
    };
    window._aiCancelPendingGanttAddDraft = function(draftId) {
        if (window._ganttQaPendingAddDraft && window._ganttQaPendingAddDraft.id === draftId) window._ganttQaPendingAddDraft = null;
        window._ganttQaHistory.push({ role: 'ai', text: '➕ 행 추가를 취소했습니다.', uid: 'qamsg_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6) });
        window._renderGanttQaMessages();
    };

    // 💡 [2026-09-03 확장] 기존 SET_ALARM/CLEAR_ALARM 처리에 Gantt 직접 조작 태그 6종을 추가.
    //    한 답변에 여러 태그가 올 수 있도록 replace+루프 방식으로 전환 — 처리 결과는 텍스트 끝에 모아 붙임.
    window._applyGanttQaActions = function(text) {
        const results = [];

        // SET_ALARM (한 답변에 여러 행 가능)
        text = text.replace(/\[\[ACTION:SET_ALARM:(\d+)\]\]/g, function(_, n) {
            const res = window._aiAssistSetAlarm(parseInt(n, 10));
            if (!res.ok) { results.push('⚠️ 알람을 설정하지 못했습니다 (#G' + n + ').'); return ''; }
            results.push(res.alreadyOn ? `📌 "${res.taskName}" 업무는 이미 알람이 켜져 있었습니다.` : `✅ "${res.taskName}" 업무에 알람을 설정했습니다.`);
            return '';
        });

        // CLEAR_ALARM
        text = text.replace(/\[\[ACTION:CLEAR_ALARM:(\d+)\]\]/g, function(_, n) {
            const res = window._aiAssistClearAlarm(parseInt(n, 10));
            if (!res.ok) { results.push('⚠️ 알람을 해제하지 못했습니다 (#G' + n + ').'); return ''; }
            results.push(res.alreadyOff ? `📌 "${res.taskName}" 업무는 이미 알람이 꺼져 있었습니다.` : `✅ "${res.taskName}" 업무의 알람을 해제했습니다.`);
            return '';
        });

        // DELETE_ROW — 즉시 실행 (Undo로 복구 가능)
        text = text.replace(/\[\[ACTION:DELETE_ROW:(\d+)\]\]/g, function(_, n) {
            const res = window._aiAssistDeleteRow(parseInt(n, 10));
            if (!res.ok) { results.push('⚠️ 행을 삭제하지 못했습니다 (#G' + n + ').'); return ''; }
            results.push(`🗑️ "${res.taskName}" 업무 (#G${n})를 삭제했습니다. (되돌리려면 Ctrl+Z)`);
            return '';
        });

        // SET_STATUS — 상태 변경
        text = text.replace(/\[\[ACTION:SET_STATUS:(\d+):([^\]]+)\]\]/g, function(_, n, status) {
            const res = window._aiAssistSetStatus(parseInt(n, 10), status.trim());
            if (!res.ok) { results.push('⚠️ 상태를 변경하지 못했습니다 (#G' + n + ').'); return ''; }
            results.push(`✅ "${res.taskName}" 상태: **${res.from || '(없음)'} → ${res.to}**`);
            return '';
        });

        // TOGGLE_KEY — 일정 잠금 토글
        text = text.replace(/\[\[ACTION:TOGGLE_KEY:(\d+)\]\]/g, function(_, n) {
            const res = window._aiAssistToggleKey(parseInt(n, 10));
            if (!res.ok) { results.push('⚠️ 잠금 상태를 변경하지 못했습니다 (#G' + n + ').'); return ''; }
            results.push(`✅ "${res.taskName}" 일정: ${res.locked ? '🔒 고정으로 설정' : '🔓 자동으로 해제'}`);
            return '';
        });

        // SET_LEVEL — WBS 레벨 변경
        text = text.replace(/\[\[ACTION:SET_LEVEL:(\d+):(\d+)\]\]/g, function(_, n, lv) {
            const res = window._aiAssistSetLevel(parseInt(n, 10), parseInt(lv, 10));
            if (!res.ok) { results.push('⚠️ 레벨을 변경하지 못했습니다 (#G' + n + ').'); return ''; }
            if (res.sameLevel) results.push(`📌 "${res.taskName}" 업무는 이미 레벨 ${lv}입니다.`);
            else results.push(`✅ "${res.taskName}" 레벨: **Lv${res.from} → Lv${res.to}**`);
            return '';
        });

        // MOVE_ROW — N칸 이동
        text = text.replace(/\[\[ACTION:MOVE_ROW:(\d+):(UP|DOWN)(?::(\d+))?\]\]/gi, function(_, n, dir, steps) {
            const res = window._aiAssistMoveRow(parseInt(n, 10), dir.toUpperCase(), steps ? parseInt(steps, 10) : 1);
            if (!res.ok) { results.push('⚠️ 행을 이동하지 못했습니다 (#G' + n + ').'); return ''; }
            results.push(`✅ "${res.taskName}" 업무를 ${dir.toUpperCase() === 'UP' ? '위' : '아래'}로 ${steps || 1}칸 이동했습니다.`);
            return '';
        });

        // MOVE_ROW_BEFORE — 특정 행 앞에 배치
        text = text.replace(/\[\[ACTION:MOVE_ROW_BEFORE:(\d+):(\d+)\]\]/g, function(_, src, tgt) {
            const res = window._aiAssistMoveRowBefore(parseInt(src, 10), parseInt(tgt, 10));
            if (!res.ok) { results.push('⚠️ 행 순서를 변경하지 못했습니다 (#G' + src + ' → #G' + tgt + ').'); return ''; }
            results.push(`✅ "${res.srcName}" 업무를 "${res.tgtName}" 업무 앞으로 이동했습니다.`);
            return '';
        });

        // 🎯 [2026-09-08 신규] GOTO_ROW — 데이터 변경 없이 화면에서 그 업무로 스크롤+하이라이트만
        //    (#G{n} 인용 클릭과 동일한 window._aiJumpToRow 재사용, window._aiAssistGotoRow 참고)
        text = text.replace(/\[\[ACTION:GOTO_ROW:(\d+)\]\]/g, function(_, n) {
            const res = window._aiAssistGotoRow(parseInt(n, 10));
            if (!res.ok) { results.push('⚠️ 해당 업무를 찾지 못해 이동하지 못했습니다 (#G' + n + ').'); return ''; }
            results.push(`📍 "${res.taskName}" 업무(#G${n})로 이동했습니다.`);
            return '';
        });

        // 💡 [2026-09-13 신규] DELETE_NOTICES — 공지 1건 이상을 즉시 삭제 (#NI 번호로 지정)
        //    되돌리기 불가 — AI가 답변 텍스트에 "다음 공지를 삭제합니다" 먼저 써주고 태그를 뒤에 붙임
        text = text.replace(/\[\[ACTION:DELETE_NOTICES:([^\]]+)\]\]/gi, function(_, refStr) {
            if (!window._aiNoticeRefMap) return '';
            const refs = refStr.split(',').map(function(r) { return r.trim().toUpperCase(); });
            let deleted = 0;
            const deletedTitles = [];
            refs.forEach(function(ref) {
                const m = ref.match(/^#?NI(\d+)$/i);
                if (!m) return;
                const id = window._aiNoticeRefMap[parseInt(m[1], 10)];
                if (!id) return;
                const item = window._noticeItems.find(function(n) { return n.id === id; });
                if (!item) return;
                deletedTitles.push('"' + (item.title || '(제목없음)') + '"');
                window._noticeItems = window._noticeItems.filter(function(n) { return n.id !== id; });
                [7, 3, 1, 0].forEach(function(d) { try { localStorage.removeItem('gantt_notice_' + id + '_d' + d); } catch(e) {} });
                deleted++;
            });
            if (deleted > 0) {
                window._noticeSave();
                if (window.renderNoticeTab) window.renderNoticeTab();
                results.push(`🗑️ 공지 ${deleted}건을 삭제했습니다: ${deletedTitles.join(', ')}`);
            } else {
                results.push('⚠️ 삭제할 공지를 찾지 못했습니다.');
            }
            return '';
        });

        // 🗂️ [2026-09-08 신규] SWITCH_TAB — Gantt 업무와 무관하게 다른 탭 자체를 열어달라는 요청
        //    (사이드바 탭 버튼 클릭과 동일한 window.switchTab 재사용, window._aiAssistSwitchTab 참고)
        text = text.replace(/\[\[ACTION:SWITCH_TAB:([a-z]+)\]\]/gi, function(_, tabName) {
            const TAB_LABELS = { summary: 'Summary', briefspec: 'Customer SPEC', mctable: 'M.C Table', elecparts: 'Elec Parts', gantt: 'Gantt chart', calendar: 'Calendar', weekly: 'Weekly Report', alarm: 'Alarm/Notice', address: 'Address' };
            const res = window._aiAssistSwitchTab(tabName);
            if (!res.ok) { results.push('⚠️ 해당 탭을 찾지 못해 이동하지 못했습니다.'); return ''; }
            results.push(`🗂️ ${TAB_LABELS[res.tabName] || res.tabName} 탭으로 이동했습니다.`);
            return '';
        });

        text = text.trim();
        if (results.length) text += '\n\n' + results.join('\n');
        return text;
    };

    // 💡 callAiBackend 응답에서 실제 답변 텍스트만 꺼내는 공통 로직 — 원문 메일 후속 조회(위 VIEW_MAIL
    //    처리) 때 두 번째 호출에도 그대로 재사용하기 위해 별도 함수로 뺐다(기존엔 sendGanttQaMessage
    //    안에 한 번만 인라인으로 있었음).
    window._extractGanttQaAiText = function(result) {
        return (result.data.result && result.data.result.candidates && result.data.result.candidates[0]
            && result.data.result.candidates[0].content && result.data.result.candidates[0].content.parts
            && result.data.result.candidates[0].content.parts[0] && result.data.result.candidates[0].content.parts[0].text) || '(빈 응답)';
    };

    // 💡 [2026-09-07 리팩터링] AI 응답 1건에 대한 후속 처리(VIEW_MAIL/LOAD_PROJECT 왕복, 실행 태그,
    //    메일/공지/알람/Gantt수정/Gantt추가 초안 파싱)를 sendGanttQaMessage에서 분리 — "다른 프로젝트를
    //    실제로 열어서 재질문"하는 _aiOpenProjectAndReask도 완전히 같은 처리를 거쳐야 "질문 대상으로
    //    다른 프로젝트를 고르는 것도 결국 그 프로젝트를 연 것과 동일한 조건"이 되기 때문이다(원문보기·
    //    Gantt 이동·초안 확인 등 모든 기능이 프로젝트를 연 뒤에는 동일하게 동작해야 함). 이 함수 하나만
    //    고치면 두 진입점 모두에 반영된다.
    //    promptQuestion: 후속 프롬프트 재구성에 쓰는 질문(다른 프로젝트 접두사가 붙어있을 수 있음).
    //    plainQuestion: 사람이 실제로 입력한 원래 질문(히스토리 저장·초안의 재질문 용도).
    window._aiProcessGanttQaTurn = async function(text, promptQuestion, plainQuestion, priorHistory, apiKey, manualOtherProjectTexts) {
        // 💡 [2026-08-28 신규] "원문 메일도 봐줘" 대응 — AI가 [[ACTION:VIEW_MAIL:번호]] 태그로
        //    특정 업무의 원문을 요청하면(위 프롬프트의 "📧 원문 메일" 규칙), 그 태그를 사용자에게
        //    그대로 보여주는 대신 원문을 조회해 후속 프롬프트에 끼워 넣고 한 번 더 물어봐서, 사용자
        //    눈에는 "바로 원문 내용을 근거로 답한 것"처럼 보이게 한다(SET_ALARM처럼 즉시 실행되는
        //    액션이 아니라, 답을 만들기 위한 추가 조회이므로 왕복이 한 번 더 필요함).
        // 🐛 [2026-09-08 버그수정] AI가 태그 안에 공백을 넣는 등(예: "[[ ACTION : VIEW_MAIL : 199 ]]")
        //    미묘하게 다르게 써서 기존의 딱 맞아떨어지는 정규식이 매칭 못 하고, 그 결과 태그가 아무
        //    처리도 안 된 채 사용자에게 그대로 노출되던 문제 — 콜론/공백 변형을 허용하도록 완화.
        const VIEW_MAIL_RE = /\[\[\s*ACTION\s*:\s*VIEW_MAIL\s*:\s*(\d+)\s*\]\]/g;
        const mailRowIdxs = Array.from(text.matchAll(VIEW_MAIL_RE)).map(function(m) { return parseInt(m[1], 10); });
        if (mailRowIdxs.length) {
            const mailTexts = mailRowIdxs.map(window._aiAssistGetMailRaw).filter(Boolean);
            if (mailTexts.length) {
                const followupPrompt = await window._buildGanttQaPrompt(promptQuestion, priorHistory, mailTexts, manualOtherProjectTexts);
                const result2 = await window._withTimeout(window.callAiBackend(apiKey, followupPrompt, {}), 60000, '⏱️ AI 응답이 60초 안에 오지 않았습니다. 네트워크 상태를 확인하고 다시 시도해주세요.');
                if (result2.ok) text = window._extractGanttQaAiText(result2);
                else text = text.replace(VIEW_MAIL_RE, '').trim() + '\n\n⚠️ 원문 메일을 불러오는 중 오류가 발생했습니다.';
            } else {
                text = text.replace(VIEW_MAIL_RE, '').trim() + '\n\n⚠️ 해당 업무의 원문 메일을 찾지 못했습니다.';
            }
        }

        // 💡 [2026-09-01 신규] "🌐 다른 프로젝트 조회" 대응 — VIEW_MAIL과 동일한 2단계 왕복 패턴.
        //    AI가 [[ACTION:LOAD_PROJECT:번호]]로 지금 안 열려있는 다른 프로젝트 데이터를 요청하면,
        //    그 프로젝트 파일을 Drive에서 직접 읽어(화면엔 아무 변화 없음 — 순수 조회) 후속
        //    프롬프트에 끼워 넣고 한 번 더 물어봐서, 사용자 눈에는 곧바로 그 데이터를 근거로
        //    답한 것처럼 보이게 한다. 여러 프로젝트를 한 번에 요청했으면 전부 병렬로 가져온다.
        const otherProjectNos = Array.from(text.matchAll(/\[\[ACTION:LOAD_PROJECT:(\d+)\]\]/g)).map(function(m) { return parseInt(m[1], 10); });
        if (otherProjectNos.length) {
            const otherProjectTexts = (await Promise.all(otherProjectNos.map(window._aiFetchOtherProjectContext))).filter(Boolean);
            if (otherProjectTexts.length) {
                // 💡 수동으로 골라둔 프로젝트 데이터가 이미 있으면(manualOtherProjectTexts) 같이 실어 보낸다 —
                //    "선택한 프로젝트" 얘기 중에 AI가 세 번째 프로젝트까지 추가로 참조를 요청한 드문 경우 대비.
                const combinedOtherProjectTexts = (manualOtherProjectTexts || []).concat(otherProjectTexts);
                const followupPrompt2 = await window._buildGanttQaPrompt(promptQuestion, priorHistory, null, combinedOtherProjectTexts);
                const result3 = await window._withTimeout(window.callAiBackend(apiKey, followupPrompt2, {}), 60000, '⏱️ AI 응답이 60초 안에 오지 않았습니다. 네트워크 상태를 확인하고 다시 시도해주세요.');
                if (result3.ok) text = window._extractGanttQaAiText(result3);
                else text = text.replace(/\[\[ACTION:LOAD_PROJECT:\d+\]\]/g, '').trim() + '\n\n⚠️ 다른 프로젝트 데이터를 불러오는 중 오류가 발생했습니다.';
            } else {
                text = text.replace(/\[\[ACTION:LOAD_PROJECT:\d+\]\]/g, '').trim() + '\n\n⚠️ 해당 프로젝트를 찾지 못했습니다(삭제되었거나 접근 권한이 없을 수 있습니다).';
            }
        }

        // 💡 [2026-09-07 신규] "다른 프로젝트에 대한 원문보기/Gantt이동/실행 요청" — 위 프롬프트 규칙
        //    4번 참고. #G번호가 없는 다른 프로젝트라 즉시실행·원문보기 태그를 못 쓰므로 이 태그가
        //    나온다. 곧바로 처리하지 않고 채팅에 확인 카드만 띄우고, 실제 처리는 사람이 버튼을 눌러야
        //    window._aiOpenProjectAndReask가 그 프로젝트를 실제로 연 뒤 이 함수를 다시 거쳐 처리한다.
        const openExecMatch = text.match(/\[\[ACTION:OPEN_PROJECT_TO_EDIT:(\d+)\]\]/);
        let openExecDraftIdThisTurn = null;
        if (openExecMatch) {
            const entry = window._aiOtherProjectRefMap && window._aiOtherProjectRefMap[parseInt(openExecMatch[1], 10)];
            text = text.replace(openExecMatch[0], '').trim();
            if (entry && entry.drive_file_id) {
                const draftId = 'openexec_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6);
                window._ganttQaPendingOpenExecDraft = {
                    id: draftId,
                    entry: { drive_file_id: entry.drive_file_id, file_name: entry.file_name, label: entry.model || entry.customer || entry.file_name || (window._currentLang === 'en' ? '(untitled)' : '(이름없음)') },
                    question: plainQuestion
                };
                openExecDraftIdThisTurn = draftId;
            } else {
                text += window._currentLang === 'en'
                    ? '\n\n⚠️ Could not find the target project (it may have been deleted, or you may not have access).'
                    : '\n\n⚠️ 대상 프로젝트를 찾지 못했습니다(삭제되었거나 접근 권한이 없을 수 있습니다).';
            }
        }

        text = window._applyGanttQaActions(text.trim());

        // 💡 [2026-09-01 신규] "📤 메일 작성/발송" — 위 프롬프트 규칙 참고. 이번 턴에 새 초안이
        //    생겼는지(mailDraftIdThisTurn), 확정 발송을 시도했는지(sendResultNote)를 모두 여기서
        //    처리하고 결과만 답변 텍스트에 반영한다(실제 발송은 window._ganttQaPendingMailDraft에
        //    저장해둔 "코드가 이미 이메일까지 resolve해둔" 구조화 데이터로만 하고, AI가 CONFIRM
        //    턴에 다시 적어 보낸 텍스트는 절대 신뢰하지 않음 — 사람이 본 초안과 실제 발송 내용이
        //    100% 같아야 하므로).
        let mailDraftIdThisTurn = null;
        const mDraft = text.match(/\[\[MAIL_DRAFT\]\]([\s\S]*?)\[\[\/MAIL_DRAFT\]\]/);
        if (mDraft) {
            const parsed = window._parseMailDraftBlock(mDraft[1]);
            const draft = window._aiBuildMailDraftFromParsed(parsed);
            window._ganttQaPendingMailDraft = draft;
            mailDraftIdThisTurn = draft.id;
            text = text.replace(mDraft[0], window._aiMailDraftPreviewMd(draft)).trim();
        }
        const mSendConfirm = text.match(/\[\[ACTION:SEND_MAIL:CONFIRM\]\]/);
        if (mSendConfirm) {
            text = text.replace(mSendConfirm[0], '').trim();
            if (mailDraftIdThisTurn) {
                // ⚠️ 같은 응답에서 [[MAIL_DRAFT]]와 [[ACTION:SEND_MAIL:CONFIRM]]이 함께 온 경우:
                // AI가 수정 요청("참조인 제외" 등) 처리 중 실수로 CONFIRM 태그를 붙인 것으로 판단.
                // 절대 발송하지 않고 초안 대기 상태 유지 — 사용자가 직접 확정해야 함.
                // (2026-09-29: "참조인 제외" 후 확인 없이 바로 발송되던 버그 방어)
            } else if (!window._ganttQaPendingMailDraft) {
                text += '\n\n⚠️ 아직 확정할 메일 초안이 없습니다. 먼저 메일 작성을 요청해주세요.';
            } else if (window._qaDraftShown9 && !window._qaDraftShown9('mailDraftId', window._ganttQaPendingMailDraft.id)) {
                // 🛑 [2026-12-29] 다른 이야기를 한 뒤 "응 보내줘" 하면 화면에 없는 앞 메일이 나갔다 — 보내지 않고 다시 보여 준다
                mailDraftIdThisTurn = window._ganttQaPendingMailDraft.id;
                text = '🛑 **아직 보내지 않았습니다.** 이 초안 뒤에 다른 이야기를 하셔서 남아 있던 글을 다시 보여 드립니다. 맞으면 보내 달라고 한 번 더 말씀해 주세요.\n\n' + window._aiMailDraftPreviewMd(window._ganttQaPendingMailDraft);
            } else {
                const pending = window._ganttQaPendingMailDraft;
                const sendRes = await window._aiSendMailFromDraft(pending);
                text += sendRes.ok
                    ? `\n\n✅ 메일을 발송했습니다. (수신: ${pending.to.filter(function(p){return p.email;}).map(function(p){return p.name;}).join(', ')})`
                    : `\n\n⚠️ 메일 발송 실패: ${sendRes.error}`;
                window._ganttQaPendingMailDraft = null; // 성공/실패 모두 소진 — 같은 초안이 중복 발송되지 않게
            }
        }

        // 💡 [2026-09-01 신규] "📢 공지 등록" — 위 프롬프트의 [[NOTICE_DRAFT]] 규칙 참고. 메일과
        //    동일한 초안→확인 왕복 패턴(Gantt 업무와 무관하게 항상 만들 수 있음).
        let noticeDraftIdThisTurn = null;
        const mNotice = text.match(/\[\[NOTICE_DRAFT\]\]([\s\S]*?)\[\[\/NOTICE_DRAFT\]\]/);
        if (mNotice) {
            const parsedNotice = window._parseNoticeDraftBlock(mNotice[1]);
            const noticeDraft = window._aiBuildNoticeDraftFromParsed(parsedNotice);
            window._ganttQaPendingNoticeDraft = noticeDraft;
            noticeDraftIdThisTurn = noticeDraft.id;
            text = text.replace(mNotice[0], window._aiNoticeDraftPreviewMd(noticeDraft)).trim();
        }
        const mRegisterConfirm = text.match(/\[\[ACTION:REGISTER_NOTICE:CONFIRM\]\]/);
        if (mRegisterConfirm) {
            text = text.replace(mRegisterConfirm[0], '').trim();
            if (!window._ganttQaPendingNoticeDraft) {
                text += '\n\n⚠️ 아직 확정할 공지 초안이 없습니다. 먼저 공지 등록을 요청해주세요.';
            } else {
                const pendingNotice = window._ganttQaPendingNoticeDraft;
                const regRes = window._aiRegisterNoticeFromDraft(pendingNotice);
                text += regRes.ok
                    ? `\n\n✅ "${pendingNotice.title}" 공지를 등록했습니다.${regRes.count > 1 ? ` (${regRes.count}개 날짜 → ${regRes.count}건 등록)` : ''}`
                    : `\n\n⚠️ 공지 등록 실패: ${regRes.error}`;
                window._ganttQaPendingNoticeDraft = null;
            }
        }

        // 💡 [2026-09-01 신규] "📌 알람 세부 설정" — 위 프롬프트의 [[ALARM_DRAFT:번호]] 규칙 참고.
        //    대상 업무가 애초에 알람을 걸 수 없는 상태(존재하지 않거나 완료 예정일이 없음)면 초안
        //    자체를 만들지 않고(pending state 없음) 바로 오류 안내만 붙인다.
        let alarmDraftIdThisTurn = null;
        const mAlarmDraft = text.match(/\[\[ALARM_DRAFT:(\d+)\]\]([\s\S]*?)\[\[\/ALARM_DRAFT\]\]/);
        if (mAlarmDraft) {
            const parsedAlarm = window._parseAlarmDraftBlock(mAlarmDraft[2]);
            const alarmDraft = window._aiBuildAlarmDraftFromParsed(parseInt(mAlarmDraft[1], 10), parsedAlarm);
            if (!alarmDraft.ok) {
                text = text.replace(mAlarmDraft[0], alarmDraft.reason === 'no-due-date'
                    ? '⚠️ 이 업무는 완료 예정일이 없어 알람을 설정할 수 없습니다.'
                    : '⚠️ 지정한 업무를 찾지 못해 알람을 설정하지 못했습니다.').trim();
            } else {
                window._ganttQaPendingAlarmDraft = alarmDraft;
                alarmDraftIdThisTurn = alarmDraft.id;
                text = text.replace(mAlarmDraft[0], window._aiAlarmDraftPreviewMd(alarmDraft)).trim();
            }
        }
        const mApplyConfirm = text.match(/\[\[ACTION:APPLY_ALARM:CONFIRM\]\]/);
        if (mApplyConfirm) {
            text = text.replace(mApplyConfirm[0], '').trim();
            if (!window._ganttQaPendingAlarmDraft) {
                text += '\n\n⚠️ 아직 확정할 알람 설정 초안이 없습니다. 먼저 알람 설정을 요청해주세요.';
            } else {
                const pendingAlarm = window._ganttQaPendingAlarmDraft;
                const applyRes = window._aiApplyAlarmDraft(pendingAlarm);
                text += applyRes.ok
                    ? `\n\n✅ "${pendingAlarm.taskName}" 업무의 알람 설정을 적용했습니다.`
                    : `\n\n⚠️ 알람 설정 적용 실패: ${applyRes.error}`;
                window._ganttQaPendingAlarmDraft = null;
            }
        }

        // 💡 [2026-09-03 신규] "✏️ Gantt 수정 초안" — [[GANTT_EDIT_DRAFT:번호]] 파싱 → pending 저장 → 미리보기
        let ganttEditDraftIdThisTurn = null;
        const mGanttEdit = text.match(/\[\[GANTT_EDIT_DRAFT:(\d+)\]\]([\s\S]*?)\[\[\/GANTT_EDIT_DRAFT\]\]/);
        if (mGanttEdit) {
            const parsedGEdit = window._parseGanttEditDraftBlock(mGanttEdit[2]);
            const gEditDraft = window._aiBuildGanttEditDraft(parseInt(mGanttEdit[1], 10), parsedGEdit);
            if (!gEditDraft.ok) {
                text = text.replace(mGanttEdit[0], '⚠️ 해당 업무 행을 찾지 못해 수정 초안을 만들 수 없습니다.').trim();
            } else {
                if (window._qaRowPin9) gEditDraft._pin = window._qaRowPin9([gEditDraft.rowIdx]);
                window._ganttQaPendingEditDraft = gEditDraft;
                ganttEditDraftIdThisTurn = gEditDraft.id;
                text = text.replace(mGanttEdit[0], window._aiGanttEditDraftPreviewMd(gEditDraft)).trim();
            }
        }
        const mApplyEditConfirm = text.match(/\[\[ACTION:APPLY_GANTT_EDIT:CONFIRM\]\]/);
        if (mApplyEditConfirm) {
            text = text.replace(mApplyEditConfirm[0], '').trim();
            if (!window._ganttQaPendingEditDraft) {
                text += '\n\n⚠️ 아직 확정할 Gantt 수정 초안이 없습니다. 먼저 수정 내용을 말씀해주세요.';
            } else {
                const pendingGEdit = window._ganttQaPendingEditDraft;
                const applyGEditRes = window._aiApplyGanttEditDraft(pendingGEdit);
                text += applyGEditRes.ok
                    ? `\n\n✅ "${pendingGEdit.currentLabel}" 업무 수정을 적용했습니다.`
                    : `\n\n⚠️ 수정 실패: ${applyGEditRes.error}`;
                window._ganttQaPendingEditDraft = null;
            }
        }

        // 💡 [2026-09-03 신규] "➕ 새 행 추가 초안" — [[GANTT_ADD_DRAFT]] 파싱 → pending 저장 → 미리보기
        let ganttAddDraftIdThisTurn = null;
        const mGanttAdd = text.match(/\[\[GANTT_ADD_DRAFT\]\]([\s\S]*?)\[\[\/GANTT_ADD_DRAFT\]\]/);
        if (mGanttAdd) {
            const parsedGAdd = window._parseGanttAddDraftBlock(mGanttAdd[1]);
            const gAddDraft = { ok: true, id: 'ganttAdd_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6), ...parsedGAdd };
            if (window._qaRowPin9) gAddDraft._pin = window._qaRowPin9(gAddDraft.position !== null && gAddDraft.position >= 1 && globalData[gAddDraft.position] ? [gAddDraft.position] : []);
            window._ganttQaPendingAddDraft = gAddDraft;
            ganttAddDraftIdThisTurn = gAddDraft.id;
            text = text.replace(mGanttAdd[0], window._aiGanttAddDraftPreviewMd(gAddDraft)).trim();
        }
        const mApplyAddConfirm = text.match(/\[\[ACTION:APPLY_GANTT_ADD:CONFIRM\]\]/);
        if (mApplyAddConfirm) {
            text = text.replace(mApplyAddConfirm[0], '').trim();
            if (!window._ganttQaPendingAddDraft) {
                text += '\n\n⚠️ 아직 확정할 새 행 추가 초안이 없습니다. 먼저 추가 내용을 말씀해주세요.';
            } else {
                const pendingGAdd = window._ganttQaPendingAddDraft;
                const applyGAddRes = window._aiApplyGanttAddDraft(pendingGAdd);
                text += applyGAddRes.ok
                    ? `\n\n✅ "${pendingGAdd.taskName}" 업무를 새로 추가했습니다.`
                    : `\n\n⚠️ 추가 실패: ${applyGAddRes.error}`;
                window._ganttQaPendingAddDraft = null;
            }
        }

        // 🛡️ [2026-09-08 신규] 최종 방어선 — 위 규칙들이 어떤 이유로든(형식이 살짝 다르거나 새로운
        //    태그를 AI가 즉흥적으로 만들어내는 등) 걸러내지 못한 내부 태그가 남아있으면, 사용자에게
        //    "[[ACTION:...]]" 같은 개발자용 문법을 그대로 노출하는 대신 조용히 지우고 안내 문구로
        //    대체한다("G199 메일 보여줘"에 AI가 태그를 냈는데 형식이 안 맞아 그대로 노출됐던 문제 대응).
        const LEFTOVER_TAG_RE = /\[\[\/?\s*(?:ACTION|MAIL_DRAFT|NOTICE_DRAFT|ALARM_DRAFT|GANTT_EDIT_DRAFT|GANTT_ADD_DRAFT)\b[^\]]*\]\]/gi;
        if (LEFTOVER_TAG_RE.test(text)) {
            console.warn('[AI 문답] 처리되지 못한 내부 태그가 남아있어 제거합니다:', text);
            text = text.replace(LEFTOVER_TAG_RE, '').trim();
            if (!text) {
                text = window._currentLang === 'en'
                    ? '⚠️ Something went wrong while handling this request. Could you try asking again (maybe with slightly different wording)?'
                    : '⚠️ 요청을 처리하는 중 문제가 발생했습니다. 표현을 조금 바꿔서 다시 한 번 질문해주시겠어요?';
            }
        }

        return {
            text: text.trim(),
            mailDraftId: mailDraftIdThisTurn,
            noticeDraftId: noticeDraftIdThisTurn,
            alarmDraftId: alarmDraftIdThisTurn,
            ganttEditDraftId: ganttEditDraftIdThisTurn,
            ganttAddDraftId: ganttAddDraftIdThisTurn,
            openExecDraftId: openExecDraftIdThisTurn
        };
    };

    // ⏳ [2026-09-08 신규] AI 응답을 기다리는 동안 "⏳ 답변 생성 중..."이 아무 변화 없이 계속 떠
    //    있으면 사용자는 멈춘 건지 진행 중인 건지 알 수 없어 불안해한다 — 특히 무료 API 등급처럼
    //    응답이 몇십 초씩 걸릴 수 있는 환경에서는 더더욱. 아직 요청이 살아있는 동안(취소된 게
    //    아니라 실제로 응답을 기다리는 중) 시간이 지날수록 "문제가 생겼다"가 아니라 "그냥 시간이
    //    좀 걸리고 있다"는 톤으로 안내 문구를 단계적으로 바꿔서 안심시킨다. 응답이 오거나(성공)
    //    실패하는 즉시(호출부 finally에서) stop()으로 남은 타이머를 정리한다.
    window._ganttQaStartWaitingHints = function() {
        const _wEn = window._currentLang === 'en';
        const steps = _wEn ? [
            { at: 7000, text: '⏳ Still working on your answer...' },
            { at: 18000, text: "⏳ Taking a little longer than usual — I'm still on it, hang tight..." },
            { at: 32000, text: '⏳ Still waiting on a response (this can happen with bigger questions or a busy AI service). Thanks for your patience...' },
            { at: 48000, text: "⏳ Almost there, or the connection may be a bit slow right now — just a bit longer..." }
        ] : [
            { at: 7000, text: '⏳ 답변을 준비하고 있어요...' },
            { at: 18000, text: '⏳ 평소보다 조금 걸리고 있어요. 계속 진행 중이니 잠시만 더 기다려주세요...' },
            { at: 32000, text: '⏳ 아직 응답을 기다리는 중이에요(질문이 크거나 AI 서버가 붐빌 때 이럴 수 있어요). 조금만 더요...' },
            { at: 48000, text: '⏳ 거의 다 됐거나 연결이 살짝 느린 상황일 수 있어요 — 곧 끝날 거예요...' }
        ];
        const timers = steps.map(function(step) {
            return setTimeout(function() {
                const hist = window._ganttQaHistory || [];
                const last = hist[hist.length - 1];
                if (last && last.pending) {
                    last.text = step.text;
                    window._renderGanttQaMessages();
                }
            }, step.at);
        });
        return function stop() { timers.forEach(clearTimeout); };
    };

    // ⬆️⬇️ [2026-09-15 신규] 입력창 질문 히스토리 — 터미널/셸처럼 위/아래 화살표로 예전에 보낸
    //    질문을 다시 불러올 수 있게 한다. localStorage에 저장해 페이지를 새로고침하거나 모달을
    //    닫았다 다시 열어도 유지된다(대화 내용 자체(window._ganttQaHistory)는 모달을 닫으면
    //    비워지지만, 이 "질문 문구만" 담은 히스토리는 "자주 쓰는 질문" 빈도 기록
    //    (gantt_qa_question_freq_v2)처럼 별도로 계속 쌓인다).
    const _QA_INPUT_HIST_KEY = 'gantt_qa_input_history_v1';
    const _QA_INPUT_HIST_MAX = 100;
    window._ganttQaInputHistory = (function() {
        try {
            const raw = localStorage.getItem(_QA_INPUT_HIST_KEY);
            const arr = raw ? JSON.parse(raw) : [];
            return Array.isArray(arr) ? arr : [];
        } catch (e) { return []; }
    })();
    window._ganttQaInputHistoryPos = -1; // -1 = 히스토리 탐색 중이 아님(지금 타이핑 중인 초안 상태)
    window._ganttQaInputDraft = ''; // 위 화살표를 처음 누르기 직전까지 입력창에 있던 내용(임시 보관)

    // sendGanttQaMessage의 모든 분기(로컬 명령이든 AI 호출이든)가 공유하는 맨 앞부분에서 딱 한 번
    // 호출된다 — 예전에 mailRaw를 여러 경유지 코드에 각각 넣어야 해서 하나씩 빠뜨리던 버그
    // 패턴(CLAUDE.md 참고)을 반복하지 않기 위해, 분기마다 따로 기록하지 않고 공용 진입점 한 곳
    // 에서만 기록한다.
    window._ganttQaRecordInputHistory = function(text) {
        if (!text) return;
        const hist = window._ganttQaInputHistory;
        if (hist.length && hist[hist.length - 1] === text) return; // 같은 질문 연속 전송은 중복 저장 안 함
        hist.push(text);
        if (hist.length > _QA_INPUT_HIST_MAX) hist.shift();
        window._ganttQaInputHistoryPos = -1; // 새 질문이 쌓이면 탐색 위치는 항상 초기화
        window._ganttQaInputShown = null;
        try { localStorage.setItem(_QA_INPUT_HIST_KEY, JSON.stringify(hist)); } catch (e) { /* 저장 실패는 무시(용량 초과 등) */ }
    };

    // 입력창(textarea)의 onkeydown이 호출하는 공용 핸들러 — Enter 전송 + 위/아래 히스토리 탐색을
    // 한 곳에서 처리한다. 여러 줄 입력(Shift+Enter로 줄바꿈) 중 커서를 위/아래로 옮기는 평소
    // 동작을 방해하지 않도록, "아직 히스토리 탐색을 시작하지 않은" 상태에서 위 화살표를 누를 때만
    // 커서가 맨 앞에 있는지 확인한다 — 일단 탐색을 시작한 뒤에는(한 번이라도 이전 질문을 불러온
    // 뒤에는) 커서 위치와 무관하게 계속 화살표로 더 훑어볼 수 있어야 자연스럽다(재귀 호출 시마다
    // 매번 "커서가 맨 앞/맨 끝"인지 다시 검사하면, 히스토리를 불러온 직후 커서가 텍스트 끝으로
    // 옮겨져 있어서 두 번째 위 화살표부터 먹통이 되는 버그가 실제로 있었음 — 브라우저 테스트로
    // 확인 후 수정, 2026-09-15).
    window._ganttQaHandleInputKeydown = function(event) {
        if (event.key === 'Enter' && !event.shiftKey) {
            event.preventDefault();
            window.sendGanttQaMessage();
            return;
        }
        const textarea = event.target;
        // 🐛 [2026-09-21 버그수정, 사용자 제보] 글을 쓰던 중 위쪽 줄을 고치려고 ↑를 누르면(커서가 맨 앞에 닿는 순간) 예전 질문이 통째로
        //    덮어써서 쓰던 글이 사라졌다. 규칙: ① 입력창이 **비어 있을 때만** 히스토리 탐색을 시작한다(글을 쓰는 중엔 ↑↓가 평소처럼
        //    커서 이동만 한다) ② 탐색을 시작한 뒤에도 입력창 내용이 "불러온 그대로"일 때만 계속 훑는다 — 한 글자라도 고치면 탐색을
        //    끝내고 평소 동작으로 돌아간다(고친 글이 다시 덮어써지지 않게).
        if (window._ganttQaInputHistoryPos !== -1 && textarea.value !== window._ganttQaInputShown) {
            window._ganttQaInputHistoryPos = -1; window._ganttQaInputShown = null;
        }
        const navigating = window._ganttQaInputHistoryPos !== -1;
        if (event.key === 'ArrowUp') {
            if (!navigating && textarea.value.trim() !== '') return; // 글을 쓰는 중 — 이전 글 불러오기 금지
            const hist = window._ganttQaInputHistory || [];
            if (!hist.length) return;
            event.preventDefault();
            if (!navigating) {
                window._ganttQaInputDraft = textarea.value;
                window._ganttQaInputHistoryPos = hist.length;
            }
            if (window._ganttQaInputHistoryPos > 0) {
                window._ganttQaInputHistoryPos--;
                textarea.value = hist[window._ganttQaInputHistoryPos];
                window._ganttQaInputShown = textarea.value;
                const len = textarea.value.length;
                textarea.setSelectionRange(len, len);
            }
        } else if (event.key === 'ArrowDown') {
            if (!navigating) return; // 히스토리 탐색 중이 아니면 평소처럼 동작(다른 줄로 이동 등)
            event.preventDefault();
            const hist2 = window._ganttQaInputHistory || [];
            window._ganttQaInputHistoryPos++;
            if (window._ganttQaInputHistoryPos >= hist2.length) {
                window._ganttQaInputHistoryPos = -1;
                textarea.value = window._ganttQaInputDraft || '';
                window._ganttQaInputShown = null;
            } else {
                textarea.value = hist2[window._ganttQaInputHistoryPos];
                window._ganttQaInputShown = textarea.value;
            }
            const newLen = textarea.value.length;
            textarea.setSelectionRange(newLen, newLen);
        }
    };

    // 🔀 [2026-09-22 신규] draft(PO/BOM/승인원/SAP 문서 모호성/드롭다운/확인버튼) 6종을 전부 잠깐
    //    비우고 sendGanttQaMessage()를 그대로 다시 호출 — 그러면 이 함수 안의 모든 draft 게이트가
    //    "draft 없음"으로 보고 통과되어, 기존 SAP 로컬 명령/라우터/AI 호출 로직이 새 코드 없이
    //    그대로 재사용된다(입력창 값은 손대지 않았으므로 재호출도 같은 질문을 그대로 읽음).
    //    끝나면 draft를 원래대로 복원 + 마지막으로 물어보던 질문을 다시 보여준다. 단, 그 곁다리
    //    조회 자체가 새 draft를 시작시켰다면(예: 조회 도중 "승인원도 만들어줘"로 번짐) 그 새
    //    draft를 되살리지 않고 우선한다 — 옛 draft로 덮어쓰면 방금 시작된 걸 잃어버리므로, 해당
    //    슬롯이 여전히 비어있을 때만(=이번 호출에서 새로 채워지지 않았을 때만) 복원한다.
    window._ganttQaRunSideQueryDuringDraft = async function(question) {
        const h = window._ganttQaHistory || [];
        const lastPending = h.length ? h[h.length - 1] : null; // draft가 방금 물어보던 질문 — 복귀 시 다시 보여줄 대상
        const saved = {
            po: window._ganttQaPoDraft, bom: window._ganttQaBomDraft, approval: window._ganttQaApprovalDraft,
            sapClarify: window._ganttQaSapDocClarify, dropdown: window._ganttQaPendingChoiceDropdown, confirmBtns: window._ganttQaPendingConfirmButtons,
            // 🐛 [2026-09-30 버그수정] _ganttQaApprovalAllFieldsForm/_ganttQaGrEbelnForm 누락 → 폼이 보이는 상태에서
            //    SAP 사이드 쿼리를 보내면 hasAnyActiveQaDraft가 true로 남아 무한 재귀 발생.
            approvalAllFieldsForm: window._ganttQaApprovalAllFieldsForm,
            grEbelnForm: window._ganttQaGrEbelnForm
        };
        window._ganttQaPoDraft = null; window._ganttQaBomDraft = null; window._ganttQaApprovalDraft = null;
        window._ganttQaSapDocClarify = null; window._ganttQaPendingChoiceDropdown = null; window._ganttQaPendingConfirmButtons = null;
        window._ganttQaApprovalAllFieldsForm = null; window._ganttQaGrEbelnForm = null;
        let restoredAny = false;
        try {
            await window.sendGanttQaMessage();
        } finally {
            if (window._ganttQaPoDraft === null && saved.po) { window._ganttQaPoDraft = saved.po; restoredAny = true; }
            if (window._ganttQaBomDraft === null && saved.bom) { window._ganttQaBomDraft = saved.bom; restoredAny = true; }
            if (window._ganttQaApprovalDraft === null && saved.approval) { window._ganttQaApprovalDraft = saved.approval; restoredAny = true; }
            if (window._ganttQaSapDocClarify === null && saved.sapClarify) { window._ganttQaSapDocClarify = saved.sapClarify; restoredAny = true; }
            if (window._ganttQaPendingChoiceDropdown === null && saved.dropdown) { window._ganttQaPendingChoiceDropdown = saved.dropdown; restoredAny = true; }
            if (window._ganttQaPendingConfirmButtons === null && saved.confirmBtns) { window._ganttQaPendingConfirmButtons = saved.confirmBtns; restoredAny = true; }
            if (window._ganttQaApprovalAllFieldsForm === null && saved.approvalAllFieldsForm) { window._ganttQaApprovalAllFieldsForm = saved.approvalAllFieldsForm; restoredAny = true; }
            if (window._ganttQaGrEbelnForm === null && saved.grEbelnForm) { window._ganttQaGrEbelnForm = saved.grEbelnForm; restoredAny = true; }
        }
        // lastPending이 칩 버튼 메시지(confirmButtonsId)이거나 이미 "📌" 재표시 메시지면
        // 다시 보여주지 않음 — persistent 버튼은 "대기 중 질문"이 아니고, 📌가 이미 있으면 연쇄 방지.
        const _lastIsChip = lastPending && !!lastPending.confirmButtonsId;
        const _lastIs14 = lastPending && lastPending.text && lastPending.text.startsWith('📌');
        if (restoredAny && lastPending && lastPending.role === 'ai' && lastPending.text && !_lastIsChip && !_lastIs14) {
            window._ganttQaHistory.push({ role: 'ai', text: '📌 ' + window._t(
                '진행 중이던 작업을 이어서 계속합니다 — 아까 물어보던 질문입니다:',
                "Resuming the task you were in the middle of — here's the question again:"
            ) + '\n\n' + lastPending.text });
            window._renderGanttQaMessages();
        }
    };

    // 🎙️ [2026-11-04 신규, 사용자 요청 "음성으로 *를 부르기 어렵다"] SAP 와일드카드 패턴
    //    ("*KT*55*LNW*")은 js/32의 projectcode/descpattern 등 여러 로컬 명령이 이미 "*" 포함
    //    여부로 판정한다 — 그런데 음성으로 "별표"를 매번 말하긴 번거롭다. 여기서 **그 로컬
    //    명령 판정들보다 먼저** 문장을 정규화해서, 이후 코드는 손댈 필요 없이 그대로 "*"를
    //    받아본다(단일 지점 치환 — 각 capability 블록에 따로 손대지 않음).
    //    1) "KT 별표 55 별표 LNW 별표"처럼 구분자(SAP_WILDCARD_SEPARATORS, js/32 데이터)가 "매
    //       토큰 뒤에" 2번 이상 반복되면 → "*KT*55*LNW*"로 그 부분만 치환. ⚠️ 단어 단위로만
    //       본다(공백 기준 split) — 정규식으로 통째로 긁으면 "...LNW 별표 조회해줘"에서 "조회해줘"
    //       까지 패턴에 딸려 들어가는 사고가 났다(2026-11-04 실측: 와일드카드 뒤 Korean 문자
    //       클래스가 다음 단어와 경계 없이 이어 매치됨) — 그래서 "토큰 바로 뒤에 구분자가 있는
    //       경우만" 확정으로 편입한다(구분자 없이 끝나는 마지막 토큰은 모호하므로 포함 안 함 —
    //       차라리 일부만 와일드카드되는 쪽이 동사를 통째로 삼키는 것보다 안전).
    //    2) 이미 "*"가 있으면(직접 타이핑했거나 위에서 처리됐으면) 더 손대지 않음.
    //    3) 이미 "*"가 하나도 없고 "SAP" 언급 + 조회류 동사가 있는 문장에 **대문자 3자 이상
    //       영문 토큰이 정확히 1개**뿐이면 → 그 토큰만 "*토큰*"으로 감싼다(프로젝트 코드 블록의
    //       기존 단일토큰 자동감싸기와 같은 기준 — "프로젝트"란 말이 없어도 작동하도록 더 이르게
    //       적용). ⚠️ 트랜잭션코드처럼 보이는 토큰(MM03·MB21 같은 영문2~4+숫자2~3 모양)은
    //       조회 화면 코드지 검색 패턴이 아니므로 제외.
    window._ganttQaNormalizeSapWildcard = function(text) {
        var s = String(text || '');
        if (!/sap/i.test(s)) return s;
        var sepList = window.SAP_WILDCARD_SEPARATORS || ['별표', '엔드'];
        var isSep = function(w) { return sepList.indexOf(w) !== -1; };
        var words = s.split(/\s+/).filter(Boolean);
        var bestStart = -1, bestEnd = -1, bestToks = null;
        for (var i = 0; i < words.length; i++) {
            if (isSep(words[i])) continue;
            var toks = [];
            var p = i;
            // 🔒 "내용어 바로 뒤에 구분자"인 쌍만 확정으로 편입 — 투기적으로 먼저 넣고 나중에
            //    취소하지 않는다(그게 바로 위 사고 원인). 구분자 없이 끝나는 토큰은 절대 안 넣음.
            while (p < words.length && !isSep(words[p]) && (p + 1) < words.length && isSep(words[p + 1])) {
                toks.push(words[p]);
                p += 2;
            }
            var end = p - 1; // 마지막으로 확정 편입한 구분자의 단어 인덱스
            if (toks.length >= 2 && end > bestEnd) { bestStart = i; bestEnd = end; bestToks = toks; }
        }
        if (bestToks) {
            var before = words.slice(0, bestStart);
            var after = words.slice(bestEnd + 1);
            return before.concat(['*' + bestToks.join('*') + '*']).concat(after).join(' ');
        }
        if (s.indexOf('*') !== -1) return s;
        if (!/(조회|찾아|검색|확인)/.test(s)) return s;
        var isTcodeLike = /^[A-Z]{2,4}\d{2,3}$/;
        var exclude = /^(SAP|PROJECT|CODE|FIND|SEARCH|LOOKUP|THE|AND|OR|FOR|OF|IN|BY|TO)$/i;
        var toks2 = (s.match(/\b[A-Z][A-Za-z0-9]{2,}\b/g) || []).filter(function(t) {
            return !exclude.test(t) && !isTcodeLike.test(t);
        });
        if (toks2.length === 1) {
            var tok = toks2[0];
            var tokRe = new RegExp('\\b' + tok.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b');
            return s.replace(tokRe, '*' + tok + '*');
        }
        return s;
    };

    window.sendGanttQaMessage = async function() {
        const input = document.getElementById('gantt-qa-input');
        if (!input) return;
        let question = input.value.trim();
        if (!question) return;
        if (question.indexOf('__') !== 0 && window._ganttQaNormalizeSapWildcard) {
            question = window._ganttQaNormalizeSapWildcard(question);
        }

        // 🐛🐛 [2026-10-22 구조 수정, 사용자 제보 "자주 쓰는 질문이 저장이 안 된다"]
        //    빈도 기록은 그동안 **블록마다 직접** 불러야 했다(아래 AI-free 로컬 명령이 수십 개다).
        //    새 블록을 넣을 때마다 빠뜨렸고, 그때마다 "예전부터 안 되는 기능"처럼 보였다
        //    (2026-09-23·2026-10-02에 각각 한 번씩 같은 버그를 고친 이력이 주석에 남아 있다).
        //    → **여기 한 곳에서 먼저 기록한다.** 질문이 무엇이든, 어디서 return 하든 반드시 남는다.
        //    흩어져 있는 기존 호출들은 아래 `_qaFreqMark` 의 1회 가드가 걸러 중복으로 세지 않는다.
        //    ⚠️ 내부 명령(`__cartAdd__` 등 앞에 `__` 가 붙은 것)은 사람이 친 질문이 아니라
        //       버튼이 넣은 것이라 기록하지 않는다.
        if (question.indexOf('__') !== 0 && window._ganttQaRecordQuestionFreq) {
            window._ganttQaRecordQuestionFreq(question);
        }

        // 🧺 [2026-10-02] 자재 선택 팝업의 "담기" — SAP 조회가 아니라 로컬 장바구니 적재라
        //    AI/백엔드를 거치지 않고 여기서 바로 처리하고 끝낸다. 수량은 1로 담고
        //    보관함 모달에서 고친다(장바구니 통상 동작). 자재내역은 패턴조회가 캐시해 둔 게 있으면 쓴다.
        if (question.indexOf('__cartAdd__') === 0) {
            const _cartMat = question.replace(/^__cartAdd__/, '').trim();
            input.value = '';
            if (window._mcAdd) {
                let _desc = '';
                try { _desc = (window._sapLastPatternDesc && window._sapLastPatternDesc[_cartMat]) || ''; } catch (e) { /* 내역 없으면 빈 값 */ }
                window._mcAdd(_cartMat, _desc, { qty: 1 });
            } else if (window.showToast) {
                window.showToast(window._t('자재 보관함이 아직 로드되지 않았습니다. 새로고침 후 다시 시도해주세요.',
                    'Material cart is not loaded yet — please refresh and retry.'), 'error');
            }
            input.focus();
            return;
        }

        // 📧 [2026-11-02 신규, 사용자 요청] 메일 표 행 클릭 칩 — 한 줄에서 다른 기능으로 잇는다.
        //    전자결재 표(`__gwApprovalRead__` 등)와 **같은 패턴**이고, 칩 목록은 js/40
        //    `QA_ROW_CHIP_KINDS.gwmail`(데이터)에 있다. 여기는 그 값을 받아 실행만 한다.
        //  ⚠️ 메일을 **열지 않는다**(상세 조회는 읽음 처리를 한다) — 쓰는 건 목록의 발췌뿐이다.
        //  ⚠️ 본문을 버튼 value 에 실을 수 없어(메일 한 통이 수백 자) 행은 `_qaMailRowStore`에
        //     두고 id 만 넘긴다. 새로고침하면 비므로 "다시 조회해달라"고 정직하게 답한다.
        if (question.indexOf('__gwMail') === 0) {
            const _gmM = question.match(/^__gwMail([A-Za-z]+)__(.+)$/);
            const _gmAct = _gmM ? _gmM[1] : '';
            const _gmRow = _gmM ? ((window._qaMailRowStore || {})[_gmM[2]]) : null;
            input.value = '';
            if (!_gmRow) {
                window._ganttQaHistory.push({ role: 'ai', error: true,
                    text: '⚠️ ' + window._t('그 메일 정보를 찾지 못했습니다 — 메일 목록을 다시 조회해 주세요.',
                                             'Could not find that mail — please look up the mail list again.') });
                window._renderGanttQaMessages(); input.focus(); return;
            }
            const _gmWhen = String(_gmRow.at || '').replace('T', ' ').slice(0, 16);
            const _gmHead = '📧 **' + (_gmRow.subject || '') + '**\n'
                          + (_gmRow.from || '') + (_gmRow.to ? ' → ' + _gmRow.to : '') + ' · ' + _gmWhen;
            //  AI/쓰기 경로로 넘길 땐 **기존 자연어 명령 그대로** 다시 태운다 — 새 경로를 만들지
            //  않는다(초안→확인 가드가 그 경로 안에 있다).
            const _gmSend = function (q) { input.value = q; return window.sendGanttQaMessage(); };
            if (_gmAct === 'Body') {
                window._ganttQaHistory.push({ role: 'ai',
                    text: _gmHead + '\n\n' + (_gmRow.preview || window._t('(발췌가 비어 있습니다)', '(no excerpt)'))
                        + '\n\n' + window._t('※ 목록의 본문 발췌입니다 — 메일을 열지 않았습니다(읽음 처리 방지).',
                                             '※ Excerpt from the list — the mail was not opened.') });
                window._renderGanttQaMessages(); input.focus(); return;
            }
            if (_gmAct === 'Tg') {
                await window._qaTelegramDeliver(
                    _gmHead + '\n\n' + (_gmRow.preview || ''),
                    { label: window._t('내 텔레그램', 'my Telegram') });
                input.focus(); return;
            }
            if (_gmAct === 'Ask') {
                //  ⚠️ [2026-11-02 실측 버그] 처음엔 "아래 메일을 요약해줘 …"를 입력창에 넣어
                //     **다시 보냈는데**, 그 문장에 '메일'이 들어 있어 위 메일 **목록** 블록
                //     (`gw_mail_recent`)이 가로챘다 — 한 통을 요약해 달라고 눌렀는데 오늘 메일
                //     17건을 다시 조회해 전부 요약했다. 그래서 되돌려 보내지 않고 **여기서 직접**
                //     AI를 부른다(프롬프트에 그 메일 한 통만 넣는다).
                const _gmKey = window.getActiveAiKey ? window.getActiveAiKey() : null;
                if (!_gmKey) {
                    window._ganttQaHistory.push({ role: 'ai', error: true,
                        text: '⚠️ ' + window._t('AI 키가 없어 요약할 수 없습니다 — 설정에서 키를 등록해 주세요.',
                                                 'No AI key — please register one in settings.') });
                    window._renderGanttQaMessages(); input.focus(); return;
                }
                window._ganttQaHistory.push({ role: 'user', text: '🤖 ' + window._t('이 메일 요약·조치 제안', 'Summarize this mail') + ': ' + (_gmRow.subject || '') });
                window._ganttQaHistory.push({ role: 'ai', pending: true,
                    text: '⏳ ' + window._t('메일을 읽고 요약하는 중...', 'Summarizing the mail...') });
                window._renderGanttQaMessages();
                let _gmAns;
                try {
                    const _gmP = '아래는 사내 그룹웨어 메일 **한 통**이다(목록의 본문 발췌).\n\n'
                        + '[제목] ' + (_gmRow.subject || '') + '\n'
                        + '[보낸이] ' + (_gmRow.from || '') + '\n'
                        + '[받는이] ' + (_gmRow.to || '') + '\n'
                        + '[시각] ' + _gmWhen + '\n'
                        + '[본문 발췌] ' + (_gmRow.preview || '(없음)') + '\n\n'
                        + '요청: 한국어로 ① 무슨 내용인지 2~3줄로 요약하고 ② 내가 해야 할 조치가 있으면 '
                        + '글머리표로 적어라(기한이 보이면 함께). 발췌에 없는 내용을 지어내지 말고, '
                        + '발췌가 잘려 판단이 어려우면 그렇다고 밝혀라. 표는 만들지 마라.';
                    const _gmR = await window._withTimeout(window.callAiBackend(_gmKey, _gmP, {}), 60000,
                        window._t('AI 요약 시간 초과', 'AI summary timed out'));
                    const _gmT = (_gmR && _gmR.ok) ? window._extractGanttQaAiText(_gmR) : '';
                    _gmAns = (_gmT && _gmT.trim())
                        ? (_gmHead + '\n\n---\n\n' + _gmT.trim())
                        : ('⚠️ ' + window._t('AI 요약에 실패했습니다(본문 발췌는 📄 버튼으로 볼 수 있습니다).',
                                              'AI summary failed (the excerpt is still available via 📄).'));
                } catch (e) { _gmAns = '⚠️ ' + (e && e.message ? e.message : e); }
                window._ganttQaHistory.pop();
                window._ganttQaHistory.push({ role: 'ai', text: _gmAns });
                window._renderGanttQaMessages(); input.focus(); return;
            }
            if (_gmAct === 'Task') {
                return _gmSend(window._t('간트에 업무 추가해줘', 'Add a Gantt task')
                    + ': ' + (_gmRow.subject || '')
                    + ' (' + window._t('메일', 'mail') + ' ' + (_gmRow.from || '') + ', ' + _gmWhen + ')');
            }
            if (_gmAct === 'Cal') {
                return _gmSend((_gmRow.date || '') + ' ' + window._t('일정 등록해줘', 'add a calendar event')
                    + ': ' + (_gmRow.subject || ''));
            }
            if (_gmAct === 'Reply') {
                return _gmSend(window._t('그룹웨어 메일 보내줘', 'Send a groupware mail')
                    + ' — ' + window._t('받는사람', 'to') + ' ' + (_gmRow.from || '')
                    + ', ' + window._t('제목', 'subject') + ' "RE: ' + (_gmRow.subject || '') + '"'
                    + ', ' + window._t('본문은 아래 메일에 대한 짧은 회신으로 써줘.',
                                       'write a short reply to the mail below.')
                    + '\n\n[' + window._t('원문 발췌', 'original excerpt') + '] ' + (_gmRow.preview || ''));
            }
            if (_gmAct === 'Sap') {
                const _gmNums = window._qaMailSapNums ? window._qaMailSapNums(_gmRow) : [];
                if (!_gmNums.length) {
                    window._ganttQaHistory.push({ role: 'ai',
                        text: 'ℹ️ ' + window._t('이 메일에서 자재번호·구매오더로 보이는 번호를 찾지 못했습니다.',
                                                 'No material/PO number found in this mail.') });
                    window._renderGanttQaMessages(); input.focus(); return;
                }
                //  자재 하나면 바로 SAP 자재 메뉴(기존 공용 경로)를 띄운다 — 메뉴를 새로 만들지 않는다.
                if (_gmNums.length === 1 && _gmNums[0].kind === 'material' && window._sapSelectMaterial) {
                    window._sapSelectMaterial(_gmNums[0].num);
                    input.focus(); return;
                }
                window._ganttQaShowConfirmButtons(
                    '🏭 ' + window._t('메일에서 찾은 번호 — 어느 것을 조회할까요?',
                                      'Numbers found in this mail — which one?'),
                    _gmNums.map(function (n) {
                        return { label: (n.kind === 'order' ? '🛒 ' : '🔧 ') + n.label + ' ' + n.num,
                                 value: n.kind === 'order' ? (n.num + ' 입고 확인해줘') : ('__sapPickMat__' + n.num),
                                 style: 'sap' };
                    }), { persistent: true });
                window._renderGanttQaMessages(); input.focus(); return;
            }
            if (_gmAct === 'From') {
                const _gmWho = _gmRow.from || '';
                window._ganttQaHistory.push({ role: 'ai', pending: true,
                    text: '⏳ ' + window._t(_gmWho + ' 이(가) 보낸 메일을 찾는 중...', 'Searching mail from ' + _gmWho + '...') });
                window._renderGanttQaMessages();
                let _gmReply = '', _gmRows = null;
                try {
                    //  keyword 검색은 서버가 **전체 폴더**를 본다(gw_bridge.mail_recent) — 기간을
                    //  넉넉히 열어야 "최근 하루"로 잘려 0건이 되지 않는다.
                    const _gmFrom = new Date(Date.now() - 180 * 86400000).toISOString().slice(0, 10);
                    const _gmRes = await window._withTimeout(
                        fetch('http://127.0.0.1:5000/gw/mail/recent?limit=40&from=' + _gmFrom
                              + '&keyword=' + encodeURIComponent(_gmWho)),
                        120000, window._t('메일 조회 시간 초과', 'Mail lookup timed out'));
                    const _gmD = await _gmRes.json();
                    if (!_gmD.ok) throw new Error(_gmD.message || window._t('메일 조회 실패', 'Mail lookup failed'));
                    _gmRows = _gmD.mails || [];
                    _gmReply = '🔍 **' + _gmWho + '** ' + window._t('관련 메일 ', 'related mail ')
                             + _gmRows.length + window._t('건', '') + ' (' + _gmD.from + ' ~ ' + window._t('오늘', 'today') + ')';
                    if (!_gmRows.length) _gmReply += '\n\n' + window._t('검색 결과가 없습니다.', 'No results.');
                } catch (e) { _gmReply = '⚠️ ' + (e && e.message ? e.message : e); }
                window._ganttQaHistory.pop();
                if (_gmRows && _gmRows.length && window._qaMailPushTable) {
                    window._qaMailPushTable(_gmReply, _gmRows);
                } else {
                    window._ganttQaHistory.push({ role: 'ai', text: _gmReply });
                }
                window._renderGanttQaMessages(); input.focus(); return;
            }
            window._ganttQaHistory.push({ role: 'ai', error: true,
                text: '⚠️ ' + window._t('모르는 메일 동작입니다: ', 'Unknown mail action: ') + _gmAct });
            window._renderGanttQaMessages(); input.focus(); return;
        }

        // 🪐 [2026-11-18 사용자 요청] JIRA 표 행 클릭 칩 — 메일(`__gwMail`)과 **같은 패턴**.
        //    칩 목록은 js/40 `QA_ROW_CHIP_KINDS.jira`(데이터) — 여기는 그 값을 받아 실행만 한다.
        //  ⚠️ 행은 `_qaJiraRowStore`에 키로 두고 key 만 넘긴다(새로고침하면 비므로 "다시 조회해
        //     달라"고 정직하게 답한다) — 메일·BOM부품과 같은 이유.
        if (question.indexOf('__jira') === 0) {
            const _jiM = question.match(/^__jira([A-Za-z]+)__(.+)$/);
            const _jiAct = _jiM ? _jiM[1] : '';
            const _jiRow = _jiM ? ((window._qaJiraRowStore || {})[_jiM[2]]) : null;
            input.value = '';
            if (!_jiRow) {
                window._ganttQaHistory.push({ role: 'ai', error: true,
                    text: '⚠️ ' + window._t('그 JIRA 이슈 정보를 찾지 못했습니다 — 목록을 다시 조회해 주세요.',
                                             'Could not find that JIRA issue — please look up the list again.') });
                window._renderGanttQaMessages(); input.focus(); return;
            }
            const _jiCfg = (window.QA_ROW_CHIP_KINDS || {}).jira;
            const _jiDesc = (_jiCfg && _jiCfg.describe) ? _jiCfg.describe(_jiRow) : ('JIRA ' + (_jiRow.key || ''));
            const _jiSend = function (q) { input.value = q; return window.sendGanttQaMessage(); };
            if (_jiAct === 'Open') {
                if (_jiRow.url) window.open(_jiRow.url, '_blank');
                input.focus(); return;
            }
            if (_jiAct === 'Detail') {
                if (window._jiraOpenIssueModal) { window._jiraOpenIssueModal(_jiRow.key); input.focus(); return; }
                window._ganttQaHistory.push({ role: 'ai', text: _jiDesc + (_jiRow.description ? '\n\n' + _jiRow.description : '') });
                window._renderGanttQaMessages(); input.focus(); return;
            }
            if (_jiAct === 'Task') {
                //  ⚠️ 쓰기(간트 행 추가)는 **결정론으로 바로** 실행한다 — 이미 js/70 자체 버튼이
                //     "사람이 눌러야만" 이라는 조건을 만족시키므로(칩 클릭 자체가 그 "누름"이다),
                //     여기서 또 자연어로 되돌려 AI에게 묻지 않는다(엉뚱한 재해석 위험을 없앤다).
                if (!window._jiraRegisterAsTask) {
                    window._ganttQaHistory.push({ role: 'ai', error: true,
                        text: '⚠️ ' + window._t('JIRA 탭 스크립트가 로드되지 않았습니다.', 'JIRA tab script is not loaded.') });
                    window._renderGanttQaMessages(); input.focus(); return;
                }
                window._ganttQaHistory.push({ role: 'user',
                    text: window._t('이 JIRA 이슈 간트 업무로 등록해줘: ', 'Register this JIRA issue as a gantt task: ') + _jiDesc });
                window._renderGanttQaMessages();
                await window._jiraRegisterAsTask(_jiRow.key);
                input.focus(); return;
            }
            if (_jiAct === 'Mail') {
                return _jiSend(window._t('그룹웨어 메일 보내줘', 'Send a groupware mail')
                    + ' — ' + window._t('받는사람', 'to') + ' ' + (_jiRow.assignee || '')
                    + ', ' + window._t('제목', 'subject') + ' "[' + (_jiRow.key || '') + '] ' + (_jiRow.summary || '') + '"'
                    + ', ' + window._t('본문은 이 JIRA 이슈에 대한 안내로 짧게 써줘.',
                                       'write a short notice about this JIRA issue.')
                    + '\n\n[JIRA] ' + _jiDesc + (_jiRow.url ? ' (' + _jiRow.url + ')' : ''));
            }
            if (_jiAct === 'Cal') {
                return _jiSend(window._t('일정 등록해줘', 'add a calendar event') + ': ' + _jiDesc);
            }
            if (_jiAct === 'Tg') {
                if (window._qaTelegramDeliver) {
                    await window._qaTelegramDeliver(_jiDesc + (_jiRow.url ? '\n' + _jiRow.url : ''),
                        { label: window._t('내 텔레그램', 'my Telegram') });
                }
                input.focus(); return;
            }
            if (_jiAct === 'Ask') {
                const _jiKey2 = window.getActiveAiKey ? window.getActiveAiKey() : null;
                if (!_jiKey2) {
                    window._ganttQaHistory.push({ role: 'ai', error: true,
                        text: '⚠️ ' + window._t('AI 키가 없어 요약할 수 없습니다 — 설정에서 키를 등록해 주세요.',
                                                 'No AI key — please register one in settings.') });
                    window._renderGanttQaMessages(); input.focus(); return;
                }
                window._ganttQaHistory.push({ role: 'user', text: '🤖 ' + window._t('이 JIRA 이슈 요약·조치 제안', 'Summarize this JIRA issue') + ': ' + (_jiRow.key || '') });
                window._ganttQaHistory.push({ role: 'ai', pending: true,
                    text: '⏳ ' + window._t('이슈를 읽고 요약하는 중...', 'Summarizing the issue...') });
                window._renderGanttQaMessages();
                let _jiAns;
                try {
                    const _jiP = '아래는 사내 JIRA 이슈 **한 건**이다.\n\n[' + _jiDesc + ']\n\n'
                        + '요청: 한국어로 ① 무슨 내용인지 1~2줄로 요약하고 ② 내가 해야 할 조치가 있으면 '
                        + '글머리표로 적어라. 주어진 내용에 없는 걸 지어내지 마라. 표는 만들지 마라.';
                    const _jiR = await window._withTimeout(window.callAiBackend(_jiKey2, _jiP, {}), 60000,
                        window._t('AI 요약 시간 초과', 'AI summary timed out'));
                    const _jiT = (_jiR && _jiR.ok) ? window._extractGanttQaAiText(_jiR) : '';
                    _jiAns = (_jiT && _jiT.trim()) ? _jiT.trim()
                        : ('⚠️ ' + window._t('AI 요약에 실패했습니다.', 'AI summary failed.'));
                } catch (e) { _jiAns = '⚠️ ' + (e && e.message ? e.message : e); }
                window._ganttQaHistory.pop();
                window._ganttQaHistory.push({ role: 'ai', text: _jiAns });
                window._renderGanttQaMessages(); input.focus(); return;
            }
            window._ganttQaHistory.push({ role: 'ai', error: true,
                text: '⚠️ ' + window._t('모르는 JIRA 동작입니다: ', 'Unknown JIRA action: ') + _jiAct });
            window._renderGanttQaMessages(); input.focus(); return;
        }

        // 🔍 [2026-11-02 신규, 사용자 요청] BOM 에서 찾은 부품 표 행 클릭 칩.
        //    칩 목록은 js/40 `QA_ROW_CHIP_KINDS.bompart`(데이터), 동작은 js/56 — 여기는 그 값을
        //    받아 실행만 한다. SAP 조회 칩은 평문이라 이 블록에 안 오고 기존 조회 경로로 간다
        //    (`사용처`·`가격`은 bom_part 의 notKw 라 이 기능이 자기 질문으로 다시 집지 않는다).
        //  ⚠️ 내역·종류를 버튼 value 에 실을 수 없어 행은 `_qaBomPartStore`에 두고 자재코드만
        //     넘긴다. 새로고침하면 비므로 "다시 조회해달라"고 정직하게 답한다.
        if (question.indexOf('__bomPart') === 0) {
            const _bpcM = question.match(/^__bomPart([A-Za-z]+)__(.+)$/);
            const _bpcAct = _bpcM ? _bpcM[1] : '';
            const _bpcRow = _bpcM ? ((window._qaBomPartStore || {})[_bpcM[2]]) : null;
            input.value = '';
            if (!_bpcRow) {
                window._ganttQaHistory.push({ role: 'ai', error: true,
                    text: '⚠️ ' + window._t('그 부품 정보를 찾지 못했습니다 — 부품을 다시 조회해 주세요.',
                                             'Could not find that part — please run the part lookup again.') });
                window._renderGanttQaMessages(); input.focus(); return;
            }
            const _bpcName = _bpcRow.name || '';
            if (_bpcAct === 'Copy') {
                let _bpcOk = false;
                try { await navigator.clipboard.writeText(_bpcName); _bpcOk = true; } catch (e) { _bpcOk = false; }
                if (!_bpcOk) input.value = _bpcName;        // 클립보드가 막히면 입력창에 — 사람이 집어 쓴다
                if (window.showToast) {
                    window.showToast(_bpcOk ? ('📋 ' + window._t('복사: ', 'Copied: ') + _bpcName)
                                            : window._t('클립보드가 막혀 입력창에 넣었습니다.', 'Clipboard blocked — put it in the input box.'),
                                     _bpcOk ? 'success' : 'error');
                }
                input.focus(); return;
            }
            if (_bpcAct === 'Pl') {
                const _bpcHit = window._bomPartFindInProjectList ? window._bomPartFindInProjectList(_bpcName) : false;
                if (window.showToast) {
                    window.showToast(_bpcHit
                        ? ('📒 ' + window._t('Project list 에서 "' + _bpcName + '" 검색 — 이 창을 닫고 보세요.',
                                             'Searching Project list for "' + _bpcName + '" — close this window to see it.'))
                        : window._t('Project list 탭을 먼저 열어 주세요.', 'Please open the Project list tab first.'),
                        _bpcHit ? 'success' : 'error');
                }
                input.focus(); return;
            }
            if (_bpcAct === 'Spec') {
                window._ganttQaHistory.push({ role: 'ai', pending: true,
                    text: '⏳ ' + window._t('NAS 에서 "' + _bpcName + '" 사양서를 찾는 중...',
                                            'Searching NAS for the "' + _bpcName + '" spec sheet...') });
                window._renderGanttQaMessages();
                let _bpcMsg = '';
                try {
                    const _bpcR = await window._bomPartOpenSpec(_bpcRow);
                    if (_bpcR.opened) {
                        //  어디로 열렸는지 그대로 쓴다 — 팝업이 막히면 연결 프로그램으로 넘어간다.
                        const _bpcWhere = _bpcR.hits.length !== 1 ? ''
                            : (_bpcR.viaNative ? window._t('을 연결 프로그램으로 열었습니다(팝업이 차단돼 있습니다).',
                                                           ' opened with the local app (popups are blocked).')
                                               : window._t('을 새 창에서 열었습니다.', ' opened in a new tab.'));
                        _bpcMsg = '📄 ' + window._t(_bpcName + ' — NAS 파일 ' + _bpcR.hits.length + '건'
                                                    + (_bpcR.hits.length === 1 ? _bpcWhere : ' 중에서 고르세요.'),
                                                    _bpcName + ' — ' + _bpcR.hits.length + ' file(s) on NAS'
                                                    + (_bpcR.hits.length === 1 ? _bpcWhere : ' — pick one.'));
                    } else {
                        // 조용히 0건으로 끝내지 않는다 — **어느 폴더를 뒤졌는지** 밝힌다.
                        _bpcMsg = 'ℹ️ ' + window._t('"' + _bpcName + '" 이(가) 들어간 파일을 NAS 에서 찾지 못했습니다.',
                                                     'No NAS file matching "' + _bpcName + '".')
                                + '\n\n' + window._t('뒤진 폴더: ', 'Searched: ') + (_bpcR.searched.join(' · ') || '—')
                                + '\n' + window._t('※ 하위 폴더는 보지 않습니다 — PARTS 탭의 📁 NAS 에서 직접 찾아보세요.',
                                                   '※ Subfolders are not searched — use 📁 NAS in the PARTS tab.');
                    }
                } catch (e) { _bpcMsg = '⚠️ ' + (e && e.message ? e.message : e); }
                window._ganttQaHistory.pop();
                window._ganttQaHistory.push({ role: 'ai', text: _bpcMsg });
                window._renderGanttQaMessages(); input.focus(); return;
            }
            window._ganttQaHistory.push({ role: 'ai', error: true,
                text: '⚠️ ' + window._t('모르는 부품 동작입니다: ', 'Unknown part action: ') + _bpcAct });
            window._renderGanttQaMessages(); input.focus(); return;
        }

        // 🔧 [2026-11-02] 메일에서 찾은 자재번호 칩 — SAP 자재 메뉴(기존 공용 경로)로 넘긴다.
        if (question.indexOf('__sapPickMat__') === 0) {
            const _spMat = question.replace(/^__sapPickMat__/, '').trim();
            input.value = '';
            if (window._sapSelectMaterial) window._sapSelectMaterial(_spMat);
            else { input.value = _spMat + ' 자재 조회해줘'; return window.sendGanttQaMessage(); }
            window._renderGanttQaMessages(); input.focus(); return;
        }

        // 💬 [2026-11-02] "텔레그램으로 보내기" 확인 버튼 — 보낼 내용은 `_qaTgPending`에 있다.
        //    (내용을 버튼 value에 실을 수 없다 — 메일 표 하나가 수천 자다)
        if (question.indexOf('__tgSendConfirm__') === 0 || question.indexOf('__tgSendCancel__') === 0) {
            const _tgGo = question.indexOf('__tgSendConfirm__') === 0;
            input.value = '';
            const _tgP = window._qaTgPending;
            window._qaTgPending = null;              // 재전송 방지 — 먼저 비운다
            if (!_tgGo) {
                window._ganttQaHistory.push({ role: 'ai', tgResult: true,
                    text: window._t('취소했습니다 — 보내지 않았습니다.', 'Cancelled — nothing was sent.') });
                window._renderGanttQaMessages();
            } else if (!_tgP || !_tgP.text) {
                window._ganttQaHistory.push({ role: 'ai', error: true, tgResult: true,
                    text: '⚠️ ' + window._t('보낼 내용을 찾지 못했습니다(이미 보냈거나 만료됨).',
                                             'Could not find the content to send (already sent or expired).') });
                window._renderGanttQaMessages();
            } else {
                await window._qaTelegramDeliver(_tgP.text, { chatId: _tgP.chatId, label: _tgP.label });
            }
            input.focus();
            return;
        }

        // 🔍📥 [2026-10-01] 자재 선택 팝업의 "문서 조회"/"문서 저장" — 문서 종류 드롭다운을 띄우고 종료
        if (question.indexOf('__docLookup__') === 0 || question.indexOf('__docSave__') === 0) {
            const _isLookup = question.indexOf('__docLookup__') === 0;
            const _docMat = question.replace(/^__(docLookup|docSave)__/, '');
            input.value = '';
            if (window._ganttQaShowDocTypeDropdown) {
                window._ganttQaShowDocTypeDropdown([_docMat], _isLookup ? '문서번호 확인해줘' : '문서 저장해줘');
            } else {
                // 폴백: 드롭다운 함수가 아직 로드 안 됐으면 문서 종류 없이 보냄
                input.value = _docMat + (_isLookup ? ' 문서 조회해줘' : ' 문서 저장해줘');
                window.sendGanttQaMessage();
            }
            window._renderGanttQaMessages();
            input.focus();
            return;
        }

        // 📜✍️📝 [2026-10-28] 그룹웨어 행 클릭 칩 — 전자결재 목록 표에서 행을 클릭해 고른 것.
        //    ref 는 'n:M3T-2609-016'(docNum 있음) 또는 'i:220640'(docNum 없음, docId로).
        //    AI 텍스트 해석을 거치지 않고 정확한 식별자로 바로 부른다 — "8번 문서 복사해줘"
        //    같은 말을 다시 숫자로 옮기다 id/docNum을 혼동하거나 SAP 쪽으로 오라우팅되는
        //    사고(docs/groupware.md 2026-10-28 기록)를 구조적으로 막는다.
        if (question.indexOf('__gwApprovalRead__') === 0) {
            const _ref = question.replace(/^__gwApprovalRead__/, '');
            input.value = '';
            window._ganttQaHistory.push({ role: 'ai', pending: true,
                text: '⏳ ' + window._t('문서 내용을 읽는 중...', 'Reading the document...') });
            window._renderGanttQaMessages();
            let _arRes;
            try {
                const _arQ = _ref.indexOf('n:') === 0 ? ('docNum=' + encodeURIComponent(_ref.slice(2)))
                                                       : ('docId=' + encodeURIComponent(_ref.slice(2)));
                _arRes = await fetch('http://127.0.0.1:5000/gw/approval/read?' + _arQ).then(function (r) { return r.json(); });
            } catch (e) { _arRes = { ok: false, message: String(e && e.message || e) }; }
            window._ganttQaHistory.pop();
            if (!_arRes || !_arRes.ok) {
                window._ganttQaHistory.push({ role: 'ai', error: true,
                    text: '⚠️ ' + window._t('문서를 읽지 못했습니다: ', 'Could not read the document: ') + ((_arRes && _arRes.message) || '') });
            } else {
                const _arLines = Object.keys(_arRes.fields || {})
                    .filter(function (k) { return String(_arRes.fields[k] || '').trim(); })
                    .map(function (k) { return '- ' + k + ': ' + _arRes.fields[k]; });
                const _arChecks = (_arRes.checks || []).length
                    ? ('\n' + window._t('체크된 항목: ', 'Checked: ') + _arRes.checks.join(', ')) : '';
                // 📋 [2026-10-29] 본문 — 양식에 따라 입력칸이 아니라 **본문 표**에 내용이 다 있다.
                //    예전엔 이 부분을 아예 안 읽어서 머리 정보(제목·작성자)만 보였다.
                const _arBody = String(_arRes.body || '').trim();
                const _arBodyTxt = _arBody
                    ? ('\n\n📋 ' + window._t('본문', 'Body') + '\n'
                       + (_arBody.length > 3000 ? _arBody.slice(0, 3000) + '\n…' : _arBody))
                    : '';
                const _arAtt = (_arRes.attachments || []).length
                    ? ('\n\n📎 ' + window._t('첨부 ', 'Attachments ') + _arRes.attachments.length
                       + window._t('건: ', ': ') + _arRes.attachments.join(', ')) : '';
                window._ganttQaHistory.push({ role: 'ai',
                    text: '📜 ' + (_arRes.subject || '') + '\n\n' + _arLines.join('\n') + _arChecks + _arBodyTxt + _arAtt });
            }
            window._renderGanttQaMessages();
            input.focus();
            return;
        }
        if (question.indexOf('__gwApprovalCopy__') === 0 || question.indexOf('__gwApprovalCompose__') === 0) {
            const _isAsIs = question.indexOf('__gwApprovalCopy__') === 0;
            const _acRef = question.replace(/^__gwApproval(Copy|Compose)__/, '');
            input.value = '';
            const _acOpts = _isAsIs ? { asIs: true } : {};
            if (_acRef.indexOf('n:') === 0) {
                if (window.apvComposeFrom) window.apvComposeFrom(_acRef.slice(2), _acOpts);
            } else {
                _acOpts.docId = _acRef.slice(2);
                if (window.apvComposeFrom) window.apvComposeFrom('', _acOpts);
            }
            input.focus();
            return;
        }
        if (question.indexOf('__gwBoardRead__') === 0) {
            const _brParts = question.replace(/^__gwBoardRead__/, '').split(':');
            input.value = '';
            window._ganttQaHistory.push({ role: 'ai', pending: true,
                text: '⏳ ' + window._t('게시물 본문을 읽는 중...', 'Reading the post...') });
            window._renderGanttQaMessages();
            let _brRes;
            try {
                _brRes = await fetch('http://127.0.0.1:5000/gw/board/post?boardId=' + encodeURIComponent(_brParts[0])
                    + '&postId=' + encodeURIComponent(_brParts[1])).then(function (r) { return r.json(); });
            } catch (e) { _brRes = { ok: false, message: String(e && e.message || e) }; }
            window._ganttQaHistory.pop();
            if (!_brRes || !_brRes.ok) {
                window._ganttQaHistory.push({ role: 'ai', error: true,
                    text: '⚠️ ' + window._t('게시물을 읽지 못했습니다: ', 'Could not read the post: ') + ((_brRes && _brRes.message) || '') });
            } else {
                const _brNote = _brRes.bodyNote ? ('\n\n(' + _brRes.bodyNote + ')') : '';
                window._ganttQaHistory.push({ role: 'ai', text: '📰 ' + (_brRes.title || '') + '\n\n' + (_brRes.body || '') + _brNote });
            }
            window._renderGanttQaMessages();
            input.focus();
            return;
        }

        // 📥🔍🚫🤖 [2026-10-02] 다중 문서 타입 배치 처리 (__MULTIDOC_SAVE__ / __MULTIDOC_LOOKUP__)
        //    체크박스로 여러 문서 타입을 고른 경우 각 타입별로 순차 실행 후 결과 합산 표시.
        if (question.indexOf('__MULTIDOC_SAVE__') === 0 || question.indexOf('__MULTIDOC_LOOKUP__') === 0) {
            const _isSave = question.indexOf('__MULTIDOC_SAVE__') === 0;
            const _mdBody = question.replace(/^__MULTIDOC_(SAVE|LOOKUP)__/, '');
            const _mdParts = _mdBody.split('__');
            const _mdMats = (_mdParts[0] || '').split(',').filter(Boolean);
            const _mdTypes = (_mdParts[1] || '').split(',').filter(Boolean);
            if (!_mdMats.length || !_mdTypes.length) return;
            input.value = '';
            const _mdLabel = _isSave
                ? window._t('문서 저장', 'Document save')
                : window._t('문서 조회', 'Document lookup');
            window._ganttQaHistory.push({ role: 'user', text: _mdMats.join(', ') + ' ' + _mdTypes.join('+') + ' ' + _mdLabel });
            window._ganttQaHistory.push({ role: 'ai', text: '⏳ ' + window._t(
                _mdMats.length + '개 자재 × ' + _mdTypes.length + '개 타입 ' + _mdLabel + ' 진행 중...',
                'Processing ' + _mdLabel + ' for ' + _mdMats.length + ' material(s) × ' + _mdTypes.length + ' type(s)...'
            ), pending: true });
            window._renderGanttQaMessages();
            const _mdResults = [];
            for (let _ti = 0; _ti < _mdTypes.length; _ti++) {
                const _tp = _mdTypes[_ti];
                try {
                    let _mdUrl, _mdRes, _mdData;
                    if (_isSave) {
                        _mdUrl = 'http://127.0.0.1:5000/sap-download-documents-batch?materials=' + encodeURIComponent(_mdMats.join(',')) + '&type=' + encodeURIComponent(_tp);
                        _mdRes = await window._withTimeout(fetch(_mdUrl), 120000, window._t('다운로드 시간 초과', 'Download timed out'));
                        _mdData = await _mdRes.json();
                        if (_mdData.ok) {
                            const _rn = _mdData.renamedFolders || {};
                            const _fileList = Object.values(_rn).filter(Boolean);
                            _mdResults.push('✅ **' + _tp + '**: ' + (_fileList.length ? _fileList.join(', ') : (_mdData.message || window._t('저장 완료', 'Saved'))));
                        } else {
                            _mdResults.push('⚠️ **' + _tp + '**: ' + (_mdData.error || window._t('실패', 'Failed')));
                        }
                    } else {
                        _mdUrl = 'http://127.0.0.1:5000/sap-dms-lookup?materials=' + encodeURIComponent(_mdMats.join(',')) + '&type=' + encodeURIComponent(_tp);
                        _mdRes = await window._withTimeout(fetch(_mdUrl), 60000, window._t('조회 시간 초과', 'Lookup timed out'));
                        _mdData = await _mdRes.json();
                        _mdResults.push('**' + _tp + '**\n' + (_mdData.ok ? (_mdData.table || window._t('결과 없음', 'No results')) : ('⚠️ ' + (_mdData.error || window._t('조회 실패', 'Lookup failed')))));
                    }
                } catch(e) {
                    _mdResults.push('⚠️ **' + _tp + '**: ' + (e && e.message ? e.message : String(e)));
                }
            }
            window._ganttQaHistory.pop();
            let _mdFinalText = _mdResults.join('\n\n---\n\n');
            let _mdRawHtml = false;
            if (_isSave) {
                const _savedFolder = 'C:\\SAP_DMS';
                const _btnStyle = 'display:inline-block;margin-top:6px;padding:3px 10px;border:1px solid #888;border-radius:4px;cursor:pointer;font-size:12px;background:#f5f5f5;';
                _mdFinalText += '\n\n<button style="' + _btnStyle + '" onclick="fetch(\'http://127.0.0.1:5000/sap-open-folder?path=' + encodeURIComponent(_savedFolder) + '\').catch(function(){});">📁 ' + window._t('폴더 열기', 'Open folder') + ' (C:\\SAP_DMS)</button>';
                _mdRawHtml = true;
            }
            window._ganttQaHistory.push({ role: 'ai', text: _mdFinalText, rawHtml: _mdRawHtml });
            window._renderGanttQaMessages();
            input.focus();
            return;
        }

        // 🛑 [2026-09-23 신규, 실사용 제보 "22개 자재를 MM03로 순회하느라 너무 오래 걸리는데
        //    중단 명령이 없다"] "그만"/"중단"/"멈춰"/"실행 중단해줘" — 진행 중인 SAP 조회를
        //    강제로 멈춘다. 아래 `_ganttQaSending` 재진입 가드보다 **먼저** 체크해야 한다 —
        //    지금 진행 중인 SAP 로컬 명령들(품목내역/BOM/화면덤프 등)은 그 가드를 안 쓰므로
        //    실제로는 안 걸리지만, 혹시 걸리는 경로가 있어도 "중단해줘" 자체는 항상 먹혀야
        //    의미가 있다. kortek_backend.py의 POST /sap-cancel이 지금 돌고 있는
        //    32비트 서브프로세스(sap_bridge_32.py)를 강제종료 — 그러면 그 요청을 보낸 원래
        //    로컬 명령의 fetch()도 곧 "⏹ 사용자 요청으로 중단되었습니다" 응답을 받고 알아서
        //    끝난다(별도 AbortController 불필요).
        //    ⚠️ 진행 중인 요청이 있으면(=마지막 히스토리가 pending 말풍선) **새 메시지를 push하지
        //    않고 그 말풍선 자체를 바로 갱신**한다 — 새로 push하면, 잠시 뒤 원래 요청이 응답을
        //    받고 실행하는 `history.pop()`(배열의 "마지막" 항목을 지우는 기존 관례)이 방금 push한
        //    이 메시지를 엉뚱하게 지워버려 원래 pending 말풍선이 "⏳"인 채로 영원히 남는다.
        // SAP 취소 — 2단계 범위:
        //   넓은(SAP 실행 중일 때만): 패스/완료/다음처럼 평소에 다른 뜻으로도 쓰이는 단어 포함
        //   좁은(SAP 미실행 시에도): 중단/그만/멈춰처럼 맥락 없이도 명확한 취소 단어만
        // [2026-09-28] 사용자 요청: "패스", "완료", "다음" 등 유사 취소 표현도 인식
        const _suf = '(?:해\\s*줘|해줘|해주세요|줄래|줘|주세요|해)?';
        const _sapCancelBroadRe = new RegExp(
            '^\\s*(?:작업\\s*|실행\\s*|조회\\s*)?' +
            '(?:중단|취소|그만|멈춰|스톱|패스|완료|다음|됐어|나가|포기|그냥\\s*(?:둬|놔둬?)|skip|pass|done|next|stop|cancel)' +
            _suf + '\\s*[.!?~]*\\s*$', 'i');
        const _sapCancelNarrowRe = new RegExp(
            '^\\s*(?:작업\\s*|실행\\s*|조회\\s*)?' +
            '(?:중단|취소|그만|멈춰|스톱|됐어|포기|stop|cancel)' +
            _suf + '\\s*[.!?~]*\\s*$', 'i');
        // 진행 중인 pending SAP 요청 여부를 먼저 확인
        let _pendingMsg = null;
        for (let i = window._ganttQaHistory.length - 1; i >= 0; i--) {
            const m = window._ganttQaHistory[i];
            if (m && m.role === 'ai' && m.pending) { _pendingMsg = m; break; }
        }
        const _isCancelCmd = _pendingMsg ? _sapCancelBroadRe.test(question) : _sapCancelNarrowRe.test(question);
        if (_isCancelCmd) {
            input.value = '';
            if (_pendingMsg) {
                _pendingMsg.text = '⏹ ' + window._t('중단 요청을 보냈습니다 — SAP 작업을 종료하는 중...', 'Stop requested — terminating the SAP operation...');
                window._renderGanttQaMessages();
                try { await fetch('http://127.0.0.1:5000/sap-cancel', { method: 'POST' }); } catch (e) { /* 원래 요청이 어차피 자체적으로 실패 응답을 받고 끝남 */ }
                input.focus();
                return;
            }
            window._ganttQaHistory.push({ role: 'user', text: question });
            let _cancelReply;
            try {
                const res = await fetch('http://127.0.0.1:5000/sap-cancel', { method: 'POST' });
                const data = await res.json();
                _cancelReply = data.cancelled
                    ? window._t('⏹ 진행 중이던 SAP 작업을 중단했습니다.', '⏹ Stopped the ongoing SAP operation.')
                    : window._t('중단할 작업이 없습니다.', 'Nothing is currently running to stop.');
            } catch (e) {
                _cancelReply = '⚠️ ' + window._t('중단 요청 실패: ', 'Failed to send stop request: ') + (e && e.message ? e.message : e);
            }
            window._ganttQaHistory.push({ role: 'ai', text: _cancelReply });
            window._renderGanttQaMessages();
            input.focus();
            return;
        }

        // 🏷 [Phase 11] 접두어(#sap / #프로젝트 / #추론)로 분류를 직접 지정한 경우 — 접두어를 떼고 그 턴에만 적용
        try { const _qpf = window._qaParsePrefix && window._qaParsePrefix(question); if (_qpf) { question = _qpf.question; window._qaTurnForced = _qpf.cls; if (!question) return; } else { window._qaTurnForced = null; } } catch (e) { /* 라우터 실패는 무시 */ }
        // 💡 [2026-09-15 신규] BOM 옵션 draft가 완료되면 "원래 질문"으로 되돌려(question 재대입)
        //    정상 AI 흐름을 재개한다(아래 BOM draft 블록 참고) — 그 경우 원래 질문은 이미 draft
        //    시작 시점에 한 번 히스토리에 들어가 있으므로, 아래(1965행 부근)에서 또 넣지 않도록
        //    이 플래그로 건너뛴다.
        let _skipUserHistoryPush = false;

        // ⬆️⬇️ [2026-09-15 신규] 입력창 히스토리에 기록 — 아래 모든 분기(로컬 명령/AI 호출)가
        //    공유하는 진입점이라 여기 한 곳에만 있으면 된다(위 히스토리 도우미 선언부 참고).
        window._ganttQaRecordInputHistory(question);

        // 🐛 [2026-09-08 버그수정] 음성문답 모드가 자동으로 전송하는 시점과 사람이 직접 전송 버튼을
        //    누르는 시점이 겹치면(예: 답변을 기다리는 동안 마이크가 계속 켜져있어 다른 말이 섞여 들어간
        //    경우) 같은 대화 배열(window._ganttQaHistory)을 두 호출이 동시에 건드려 메시지 순서가
        //    꼬이거나 화면이 멈춘 것처럼 보일 수 있다 — 이미 처리 중이면 새 호출은 조용히 무시한다.
        if (window._ganttQaSending) return;

        // 🔢 [2026-11-18 사용자 요청] "A8 대화 5번 문서 ~해줘" 같은 턴+행 참조 — 모든 `__xxx__`
        //    내부 명령 분기(위)를 다 지난, **사람이 친 진짜 질문**에만 건다. 찾으면 그 행을
        //    구체적인 글로 바꿔 문장 앞에 붙이고 **그대로 아래 기존 파이프라인**(일반 AI → 도구
        //    루프 → 쓰기 초안/확인)에 흘려보낸다 — 새 안전장치가 필요 없다(초안→"발송" 확인
        //    가드는 그 흐름 안에 이미 있다). 못 찾으면 지어내지 않고 되묻는다.
        if (question.indexOf('__') !== 0 && window._ganttQaResolveTurnRowRef) {
            const _refR = window._ganttQaResolveTurnRowRef(question);
            if (_refR) {
                if (!_refR.found) {
                    window._ganttQaHistory.push({ role: 'user', text: question });
                    window._ganttQaHistory.push({ role: 'ai', error: true, text: _refR.message });
                    input.value = '';
                    window._renderGanttQaMessages();
                    input.focus();
                    return;
                }
                question = _refR.rewritten;
            }
        }

        // 🎙️ [2026-09-08 신규] "음성기능 꺼줘"/"음성 답변 켜줘" 같은 음성 제어 명령은 AI에게 물어보지
        //    않고 여기서 바로 처리하고 끝낸다(API 키 없어도 동작, AI가 깜빡할 위험도 없음).
        const voiceCmdReply = window._ganttQaTryHandleVoiceCommand ? window._ganttQaTryHandleVoiceCommand(question) : null;
        if (voiceCmdReply) {
            window._ganttQaHistory.push({ role: 'user', text: question });
            window._ganttQaHistory.push({ role: 'ai', text: voiceCmdReply });
            input.value = '';
            window._renderGanttQaMessages();
            input.focus();
            return;
        }

        // ↩️↪️ [2026-09-08 신규] "이전으로/앞으로 되돌려줘"(Ctrl+Z/Ctrl+Y) — 위 음성 명령과 동일한
        //    이유로 AI에게 묻지 않고 여기서 바로 처리한다(window._ganttQaTryHandleUndoRedoCommand 참고).
        const undoRedoReply = window._ganttQaTryHandleUndoRedoCommand ? window._ganttQaTryHandleUndoRedoCommand(question) : null;
        if (undoRedoReply) {
            window._ganttQaHistory.push({ role: 'user', text: question });
            window._ganttQaHistory.push({ role: 'ai', text: undoRedoReply });
            input.value = '';
            window._renderGanttQaMessages();
            input.focus();
            return;
        }

        // ↩️ [2026-09-30] "A45번 대화로 돌아가서 H1 자재 확인해줘" — 그 메시지까지로 히스토리 트리밍
        const _qaNavM = question.match(/([AaQq])(\d+)\s*번?\s*(?:대화(?:로\s*돌아가서?|부터\s*다시?)|부터\s*다시?|까지만\s*남기)/);
        if (_qaNavM) {
            const _navRole = /^[Aa]$/.test(_qaNavM[1]) ? 'ai' : 'user';
            const _navN = parseInt(_qaNavM[2], 10);
            let _cnt = 0, _cutIdx = -1;
            for (let i = 0; i < window._ganttQaHistory.length; i++) {
                const _hm = window._ganttQaHistory[i];
                if (_hm.role === _navRole && !_hm.pending) { _cnt++; if (_cnt === _navN) { _cutIdx = i; break; } }
            }
            if (_cutIdx !== -1) {
                window._ganttQaHistory = window._ganttQaHistory.slice(0, _cutIdx + 1);
                const _restQ = question.replace(_qaNavM[0], '').replace(/^\s*[—\-]?\s*/, '').trim();
                input.value = _restQ;
                window._renderGanttQaMessages();
                if (_restQ) {
                    window.sendGanttQaMessage();
                } else {
                    const _navType = _navRole === 'ai' ? 'A' : 'Q';
                    window._ganttQaHistory.push({ role: 'ai', text: window._t(
                        _navType + _navN + '번 이후 대화를 지웠습니다. 이어서 질문해 주세요.',
                        'Cleared conversation after ' + _navType + _navN + '. Please continue.'
                    ) });
                    window._renderGanttQaMessages();
                    input.focus();
                }
                return;
            }
        }

        // 📌 [2026-09-30] Q/A 번호 참조 처리 — "Q1 내용 메일로 보내줘", "Q1에서 H1 상태 자재 조회해줘"
        //    등 클릭으로 삽입된 Q/A 번호 참조를 해석해 해당 메시지 컨텍스트(자재번호·내용)를 주입한다.
        //    _qaNavM 위의 "A45번 대화로 돌아가서" 패턴은 이미 위에서 처리했으므로 여기서는
        //    그 이외의 참조 명령("Q1 내용 메일로", "Q1에서 H1 조회" 등)만 다룬다.
        //    💬 [2026-11-02] 텔레그램 전송은 **발췌가 아니라 전문**을 보내야 하므로 question에
        //       끼워 넣지 않고 이 변수로 아래 텔레그램 블록에 그대로 넘긴다.
        let _tgRefText = '';
        const _qaRefM = question.match(/^([AaQq])(\d+)\s*번?\s*(?:에서|의|내용|아이템|자재|항목)?\s*/);
        if (_qaRefM) {
            const _qaRefRole = /^[Aa]$/.test(_qaRefM[1]) ? 'ai' : 'user';
            const _qaRefN = parseInt(_qaRefM[2], 10);
            let _cntRef2 = 0, _refMsg2 = null, _refIdx2 = -1;
            for (let i = 0; i < window._ganttQaHistory.length; i++) {
                const _rm2 = window._ganttQaHistory[i];
                if (_rm2.role === _qaRefRole && !_rm2.pending) {
                    _cntRef2++;
                    if (_cntRef2 === _qaRefN) { _refMsg2 = _rm2; _refIdx2 = i; break; }
                }
            }
            if (_refMsg2) {
                const _restCmd2 = question.slice(_qaRefM[0].length).trim();
                if (_restCmd2) { // 참조만 있고 명령이 없으면 패스 (다른 블록 처리)
                    // 참조 메시지 + 대응 페어에서 자재번호 추출
                    let _pairMsg2 = null;
                    if (_qaRefRole === 'user' && _refIdx2 + 1 < window._ganttQaHistory.length) {
                        _pairMsg2 = window._ganttQaHistory[_refIdx2 + 1];
                    } else if (_qaRefRole === 'ai' && _refIdx2 > 0) {
                        _pairMsg2 = window._ganttQaHistory[_refIdx2 - 1];
                    }
                    const _refCombined = _refMsg2.text + (_pairMsg2 ? ' ' + _pairMsg2.text : '');
                    const _refNums2 = (_refCombined.match(/\b\d{5,8}\b/g) || []).filter(function(n, i, a) { return a.indexOf(n) === i; });
                    // 원래 질문을 히스토리에 기록(참조 표기 그대로), 처리할 question만 교체
                    window._ganttQaHistory.push({ role: 'user', text: question });
                    input.value = '';
                    if (window._ganttQaRecordQuestionFreq) window._ganttQaRecordQuestionFreq(question);
                    _skipUserHistoryPush = true;
                    if (_refNums2.length > 0 && !(_restCmd2.match(/\b\d{5,8}\b/g) || []).length) {
                        // 명령에 자재번호 없음 → 참조에서 추출한 번호를 앞에 주입
                        question = _refNums2.join(' ') + ' ' + _restCmd2;
                    } else if (window._qaTelegramCmdHit && window._qaTelegramCmdHit(_restCmd2)) {
                        // "A1 텔레그램으로 보내줘" — 그 답변 **전문**을 보낸다(아래 텔레그램 블록)
                        _tgRefText = ((_qaRefRole === 'ai') ? _refMsg2 : (_pairMsg2 || _refMsg2)).text || '';
                        question = _restCmd2;
                    } else if (/메일|mail/i.test(_restCmd2)) {
                        // "내용 메일로 보내줘" → 참조 답변 내용을 컨텍스트로 AI에게 전달
                        const _refSnip = (_pairMsg2 || _refMsg2).text.substring(0, 500);
                        question = _restCmd2 + '\n\n[' + (_qaRefRole === 'user' ? 'Q' : 'A') + _qaRefN + ' 참조 내용: ' + _refSnip + ']';
                    } else {
                        question = _restCmd2; // 자재번호 이미 있거나 순수 텍스트 명령
                    }
                    // question 교체 완료 → 아래 기존 처리 흐름으로 계속 (return 없음)
                }
            }
        }

        // 💬 [2026-11-02 신규, 사용자 제보 "텔레그램으로 요약본 보내줘가 실행 안 된다"]
        //    직전 답변(표·요약 포함)을 텔레그램으로 보낸다.
        //  ⚠️ 도구 루프(js/40)에 맡기면 안 된다 — 루프 프롬프트의 최근 대화는 **250자로 잘려**
        //     있어(_qaToolStepPrompt) 메일 10건 표를 복원할 수 없고, 실측에선 루프가
        //     gw_mail_send(메일 발송)를 집었다가 "조회 태그로는 못 부른다"며 포기했다.
        //     보낼 내용은 AI가 다시 만들 것이 아니라 **히스토리에 이미 있는 전문**이다.
        //  어휘·filler·notKw는 QA_TELEGRAM_SEND(js/32, 데이터) — 여기 정규식 박지 말 것.
        const _tgAddrBook = ((window.tabData || {}).addressBook || []);
        const _tgCmd = window._qaTelegramCmdHit
            ? window._qaTelegramCmdHit(question, _tgAddrBook.map(function (p) { return (p && p.name) || ''; }))
            : null;
        if (_tgCmd) {
            if (!_skipUserHistoryPush) { window._ganttQaHistory.push({ role: 'user', text: question }); input.value = ''; }
            // ① 수신자 — 주소록 이름이 질문에 나오면 그 사람, 없으면 나.
            //    (이름 목록도 주소록이 원장이다 — 코드에 사람 이름을 박지 않는다)
            const _tgMyName = String(window.currentUserName || '').trim();
            const _tgQFlat = question.replace(/\s+/g, '');
            let _tgTo = null;
            _tgAddrBook.forEach(function (p) {
                if (_tgTo || !p || !p.name) return;
                const n = String(p.name).trim();
                if (n.length < 2 || n === _tgMyName) return;
                if (_tgQFlat.indexOf(n) >= 0) _tgTo = p;
            });
            const _tgMe = (!_tgTo && _tgMyName && window._addrFindByName) ? window._addrFindByName(_tgMyName) : null;
            //    내 ID가 주소록에 없으면 chatId를 비워 보낸다 — 백엔드가 알람 설정의 기본 Chat ID로 보낸다.
            const _tgChatId = _tgTo ? String(_tgTo.telegramId || '') : (_tgMe ? String(_tgMe.telegramId || '') : '');
            const _tgLabel = _tgTo ? String(_tgTo.name) : window._t('내 텔레그램', 'my Telegram');
            if (_tgTo && !_tgChatId) {
                window._ganttQaHistory.push({ role: 'ai', error: true, tgResult: true,
                    text: '⚠️ ' + window._t('주소록에 ' + _tgLabel + '의 텔레그램 ID가 없습니다 — 주소록 탭에서 등록해 주세요.',
                                             'No Telegram ID for ' + _tgLabel + ' in the Address Book — please add it there.') });
                window._renderGanttQaMessages(); input.focus(); return;
            }
            // ② 보낼 내용 — A#/Q# 로 가리킨 답변이 있으면 그것, 없으면 **직전 AI 답변 전문**.
            //    발송 결과 메시지(tgResult)·확인 카드는 건너뛴다 — 안 그러면 두 번째 요청이
            //    "✅ 텔레그램으로 보냈습니다"를 다시 보낸다.
            let _tgSrc = _tgRefText || '';
            if (!_tgSrc) {
                for (let i = window._ganttQaHistory.length - 1; i >= 0; i--) {
                    const m = window._ganttQaHistory[i];
                    if (!m || m.role !== 'ai' || m.pending || m.error || m.tgResult || m.confirmButtonsId) continue;
                    // 📧 [2026-11-02] 칩 표 말풍선은 rawHtml 이다 — 그대로 보내면 태그가 글자로
                    //    나간다. 같은 내용의 마크다운(`tgText`)을 같이 실어 두므로 그걸 보낸다.
                    //    tgText 가 없는 rawHtml(버튼·폼 등)은 보낼 것이 아니므로 건너뛴다.
                    if (m.rawHtml) {
                        if (String(m.tgText || '').trim()) { _tgSrc = m.tgText; break; }
                        continue;
                    }
                    if (String(m.text || '').trim()) { _tgSrc = m.text; break; }
                }
            }
            if (!_tgSrc) {
                window._ganttQaHistory.push({ role: 'ai', tgResult: true,
                    text: 'ℹ️ ' + window._t('텔레그램으로는 **직전 답변**을 보냅니다 — 먼저 조회나 질문을 하신 뒤 "텔레그램으로 보내줘"라고 해주세요.',
                                             'Telegram sends **the previous answer** — ask or look something up first, then say "send it on Telegram".') });
                window._renderGanttQaMessages(); input.focus(); return;
            }
            // ③ "요약본만" → 답변의 🤖 요약 절부터 끝까지(표는 빼고). 요약 절이 없으면 전문 그대로.
            if (_tgCmd.summaryOnly) {
                const _tgSumAt = _tgSrc.indexOf('🤖');
                if (_tgSumAt > 0) _tgSrc = _tgSrc.slice(_tgSumAt);
            }
            // ④ 내용이 뻔하면(그냥 "텔레그램으로 보내줘") 바로 보낸다. 다른 말이 섞여 있거나
            //    남에게 보내는 것이면 **확인 1회** — 엉뚱한 답변이 남에게 나가는 게 제일 위험하다.
            if (_tgCmd.bare && !_tgTo) {
                await window._qaTelegramDeliver(_tgSrc, { chatId: _tgChatId, label: _tgLabel });
                input.focus(); return;
            }
            window._qaTgPending = { text: _tgSrc, chatId: _tgChatId, label: _tgLabel };
            const _tgPrev = _tgSrc.replace(/\s+/g, ' ').trim().slice(0, 140);
            window._ganttQaShowConfirmButtons(
                '💬 **' + _tgLabel + '** ' + window._t('(으)로 보낼 내용', '— content to send')
                + ' (' + _tgSrc.length + window._t('자', ' chars') + ')\n\n> ' + _tgPrev
                + (_tgSrc.length > 140 ? ' …' : '')
                + '\n\n' + window._t('텔레그램으로는 **직전 답변**을 보냅니다. 다른 내용을 보내려면 그 내용을 먼저 조회·질문해 주세요.',
                                     'Telegram sends **the previous answer**. To send something else, look it up or ask for it first.'),
                [{ label: '💬 ' + window._t('텔레그램으로 보내기', 'Send on Telegram'), value: '__tgSendConfirm__', style: 'confirm' },
                 { label: window._t('취소', 'Cancel'), value: '__tgSendCancel__', style: 'cancel' }]);
            window._renderGanttQaMessages(); input.focus(); return;
        }

        // 🌏❌ [2026-09-23 신규, 2026-11-16 추론 모드 예외 추가] 앱 범위 밖 질문(날씨·환율·뉴스) — AI 호출 없이 즉답.
        //    근거: Phase 10 학습 자료(digest_20260923)에서 "오늘 날씨 확인해줘" 재질문 4회 —
        //    AI가 매번 "인터넷 검색을 이용하세요"라고 답했지만 사람은 답이 아니라 계속 다시 물었고,
        //    그때마다 하루 할당량만 소모됐다. 목록은 window.QA_OUT_OF_SCOPE(js/32, 데이터).
        //    ⚠️ [2026-11-16 사용자 요청: "개인의 선택으로 자유도를 부여해달라"] 사람이 분류 선택 상자
        //    (🏷 분류)에서 "💡 추론"을 직접 골랐거나 "#추론 " 접두어를 썼으면 — 이 즉답을 건너뛰고
        //    원래 흐름(아래 `_qaRouteAndMaybeHandle` → cls==='general' → `_qaBuildGeneralPrompt`)으로
        //    보내 AI가 실제로 답하게 한다. 본인이 "일반 지식 질문"이라고 명시했으니 막을 이유가 없다.
        const _qaOosForced = window._qaTurnForced || window._qaForceClass || '';
        // 🐛 [2026-12-15 신고 ev_1a272f550ac_955f] BOM 옵션을 기다리는 중의 답("단일 레벨, 기준환율: 1360")이
        //    '환율' 때문에 여기서 즉답으로 막혀 BOM 이 영영 안 돌았다 — 아래 BOM 대기 처리가 먼저 받아야 한다.
        const _qaOosBomWait = !!(window._ganttQaBomDraft && window._ganttQaBomDraft.stage);
        let oosReply = (window._qaOutOfScopeAnswer && _qaOosForced !== 'general' && !_qaOosBomWait) ? window._qaOutOfScopeAnswer(question) : null;
        // 📄 [2026-12-31] 제품 이름이나 문서 이름이 든 물음의 '환율' 은 바깥 환율이 아니라 우리 자료다 — 웹으로 보내지 않는다
        if (oosReply && ((window._qaAlias9 && window._qaAlias9(question) !== String(question)) || (window._qaIsProjWord && window._qaIsProjWord(window._qaNorm ? window._qaNorm(question) : question)) || /발의서|명세서|사양서|기준서|재료비|원가|판가|견적/.test(question))) oosReply = null;
        // 🔍 [2026-12-15 사용자 요청 "tavily api 도 저장했음 일반 외부추론도"] 웹검색(Tavily) 키가 있으면 날씨·환율·뉴스는 막지 않고
        //    이 턴을 '💡 추론' 으로 보내 실시간 검색으로 답한다(키가 없을 때만 예전처럼 즉답 — 그땐 답할 길이 없다)
        if (oosReply && localStorage.getItem('tavily_api_key') && window._aiTavilySearch) { window._qaTurnForced = 'general'; oosReply = null; }
        if (oosReply) {
            window._ganttQaHistory.push({ role: 'user', text: question });
            window._ganttQaHistory.push({ role: 'ai', text: oosReply });
            input.value = '';
            window._renderGanttQaMessages();
            input.focus();
            return;
        }

        // 🔔 [2026-09-12 신규] "알람" / "alarm" 알람 필터 로컬 명령 — API 키 없어도 동작.
        const alarmFilterReply = window._ganttQaTryHandleAlarmFilterCommand ? window._ganttQaTryHandleAlarmFilterCommand(question) : null;
        if (alarmFilterReply) {
            window._ganttQaHistory.push({ role: 'user', text: question });
            window._ganttQaHistory.push({ role: 'ai', text: alarmFilterReply });
            input.value = '';
            window._renderGanttQaMessages();
            input.focus();
            return;
        }

        // 🔔🎯 [2026-09-22 신규, 사용자 요청] "g210 핀셋 걸어줘"처럼 #G번호로 업무 하나를 콕 집어
        //    알람을 켜거나 끄는 요청 — "어느 업무인지 찾기" 자체가 필요 없다(번호가 이미 정확한
        //    globalData 인덱스). 그런데도 지금까지는 이런 요청조차 일반 AI 문답으로 새서, "업무
        //    하나만 토글"하는 데 전체 프로젝트 업무 목록(최대 300건)을 프롬프트에 다 실어 보내고
        //    있었다("g210 핀셋 걸어줘" 한 번에 quota가 바로 소진되던 실제 원인). #G번호가 명시된
        //    경우만 좁게 매칭(애매하면 안 건드리고 기존 AI 경로 유지) — 업무명으로 지칭하는
        //    "OOO 업무 알람 켜줘"류는 여전히 AI가 어느 업무인지 찾아야 하므로 대상 아님.
        const alarmSingleGReply = window._ganttQaTryHandleAlarmSingleGCommand ? window._ganttQaTryHandleAlarmSingleGCommand(question) : null;
        if (alarmSingleGReply) {
            window._ganttQaHistory.push({ role: 'user', text: question });
            window._ganttQaHistory.push({ role: 'ai', text: alarmSingleGReply });
            input.value = '';
            window._renderGanttQaMessages();
            input.focus();
            return;
        }

        // 🔔🔁 [2026-09-22 신규, 사용자 요청] "핀셋/알람 모두 해제·켜기" — 조건 없는 순수 일괄
        //    토글은 AI 호출 없이 즉시 처리(위 필터 명령과 달리 실제 _알림 값을 바꿈). 대량
        //    프로젝트에서 이게 AI 문답으로 새면 전체 업무 목록(최대 300건)을 통째로 프롬프트에
        //    넣어야 해서 Groq 등 무료 등급 요청크기 한도를 넘기고, 301번째 이후 업무는 검토도
        //    안 되는 문제가 있었다(실사용 제보) — 자세한 배경은 docs/ai-qa.md 참고.
        const alarmBulkReply = window._ganttQaTryHandleAlarmBulkCommand ? window._ganttQaTryHandleAlarmBulkCommand(question) : null;
        if (alarmBulkReply) {
            window._ganttQaHistory.push({ role: 'user', text: question });
            window._ganttQaHistory.push({ role: 'ai', text: alarmBulkReply });
            input.value = '';
            window._renderGanttQaMessages();
            input.focus();
            return;
        }
        // 🔔🤖 [2026-09-22 신규, 사용자 요청] "이번주 지난 알람 모두 해제해줘"처럼 수량어(모두/전체/
        //    다/전부)는 있지만 조건(날짜·담당자 등)까지 붙어서 위 무조건부 명령엔 안 걸리는 경우 —
        //    AI 판단 자체는 필요하지만, 전체 프로젝트 대신 **지금 알람 켜진 업무만**(보통 훨씬
        //    적음, 알람 탭과 같은 `collectAlarmItems()`)을 프롬프트에 넣어 판단시킨다("AI가
        //    조건부 선별까지 판단하되, 알람 탭의 이미 작은 목록만 보여줘서 무겁지 않게" — 사용자 지시).
        const alarmCondBulk = window._ganttQaDetectAlarmConditionalBulk ? window._ganttQaDetectAlarmConditionalBulk(question) : null;
        if (alarmCondBulk) {
            await window._ganttQaRunAlarmConditionalBulk(question);
            input.focus();
            return;
        }

        // 🔄 [2026-10-01 신규, 사용자 요청] BOM 재시도 — 타임아웃/실패 후 "다시"/"다시확인"/"retry"로
        //    바로 이전 BOM URL을 재실행. AI를 거치지 않아 quota 소비 없음.
        //    _ganttQaLastBomUrl은 BOM fetch 직전에 저장되며, 성공 시엔 유지(다시 볼 수 있도록).
        const _BOM_RETRY_RE = /^\s*(다시\s*(?:확인|시도|해줘?)?|재시도|retry)\s*[.!?~]*\s*$/i;
        if (_BOM_RETRY_RE.test(question) && window._ganttQaLastBomUrl) {
            const _retryInfo = window._ganttQaLastBomUrl;
            window._ganttQaHistory.push({ role: 'user', text: question });
            window._ganttQaHistory.push({ role: 'ai', text: '⏳ ' + window._t('이전 BOM 조회를 다시 시도합니다...', 'Retrying previous BOM lookup...') });
            input.value = '';
            window._renderGanttQaMessages();
            input.focus();
            (async function() {
                const _lastIdx = window._ganttQaHistory.length - 1;
                try {
                    const _retryRes = await window._withTimeout(fetch(_retryInfo.url), _retryInfo.timeoutMs, window._t(_retryInfo.timeoutMsgKo, _retryInfo.timeoutMsgEn));
                    const _retryData = await _retryRes.json();
                    if (_retryData.ok && _retryData.text) {
                        window._lastSapFetchResult = { source: _retryData.source, text: _retryData.text, fetchedAt: Date.now(), bomMeta: null };
                        window._ganttQaHistory[_lastIdx] = { role: 'ai', text: window._ganttQaFormatSapGridReply ? window._ganttQaFormatSapGridReply(_retryData.text) : _retryData.text };
                    } else {
                        window._ganttQaHistory[_lastIdx] = { role: 'ai', text: '(' + window._t('BOM 재시도 실패', 'BOM retry failed') + ': ' + (_retryData.error || '?') + ')' };
                    }
                } catch (_retryE) {
                    window._ganttQaHistory[_lastIdx] = { role: 'ai', text: '(' + window._t('BOM 재시도 시간 초과', 'BOM retry timed out') + ')' };
                }
                window._renderGanttQaMessages();
            })();
            return;
        }

        // 🔄 [2026-10-01 신규, 사용자 요청] 드롭다운/확인버튼 대기 중 새 맥락 자동 전환 ─────────
        //    "취소"/"중단" 같은 명시적 인터럽트 없이도, 드롭다운(예: BOM 레이아웃 옵션, GR EBELN 선택,
        //    팀운영비 팀 선택 등) 또는 확인버튼이 떠있을 때 라우터가 완전히 새로운 질문으로 판단하면
        //    드롭다운을 조용히 닫고 새 질문을 처리한다.
        //    "새 질문"이냐는 window._qaClassify(question).confident 로만 판단 — 새 판별 로직 없음.
        //    대상: _ganttQaPendingChoiceDropdown(단순 선택 대기) + _ganttQaBomDraft(드롭다운 짝 draft).
        //    대상 아님: _ganttQaPoDraft / _ganttQaApprovalDraft — 복잡한 다단계 워크플로우는 여기서
        //    건드리지 않는다(필요하면 아래 INTERRUPT_RE로 명시적 취소).
        if ((window._ganttQaPendingChoiceDropdown || window._ganttQaPendingConfirmButtons) && window._qaClassify) {
            const _autoCtxRoute = window._qaClassify(question);
            if (_autoCtxRoute && _autoCtxRoute.confident) {
                window._ganttQaBomDraft = null;
                window._ganttQaBomResolvedOptions = null;
                window._ganttQaPendingChoiceDropdown = null;
                // persistent 버튼(자재 선택 팝업 등)은 새 맥락 자동 전환 대상에서 제외 — 실행 중에도 유지
                if (!(window._ganttQaPendingConfirmButtons && window._ganttQaPendingConfirmButtons.persistent)) {
                    window._ganttQaPendingConfirmButtons = null;
                }
                // fall through — 아래 hasAnyActiveQaDraft 재계산 → 정상 흐름 진행
            }
        }

        // 🛑 [2026-09-16 신규, 실사용 버그수정] "처음부터 다시"/"취소"/"그만" — 여러 턴 draft
        //    (PO/BOM/승인원 표지/SAP 문서 모호성/드롭다운/확인버튼) 진행 중일 때, 사람이 중단·
        //    재시작을 요청하면 그 draft가 정확히 뭘 기대하고 있었든 상관없이 무조건 정리하고
        //    새 화제로 넘어갈 수 있게 한다. **반드시 아래 모든 draft별 단계 핸들러보다 먼저
        //    체크해야 함** — 실사용에서 PO "목적" 질문 단계(ask_purpose)가 "P0X 형식으로
        //    답해주세요"만 무한 반복하고 "처음부터 다시"/"취소"/"다시"류 어떤 말에도 반응하지
        //    않아, 사용자가 "잉"/"아오"까지 시도하다 결국 포기한 사고로 발견됨 — 원인은 개별
        //    단계 핸들러마다 각자 취소 키워드를 챙기는 기존 방식(`sap_prep_failed` 단계만
        //    "취소"를 인식했고, `ask_project`/`ask_buyer`/`ask_reason`/`ask_purpose` 등
        //    나머지 단계는 탈출구 자체가 없었음)이라, 새 단계를 추가할 때마다 깜빡하기 쉬웠다
        //    — 그래서 모든 draft 상태를 한 곳에서 감시하는 전역 가드로 통합했다. draft가 아예
        //    하나도 없으면(=평범한 대화 중) 이 정규식은 관여하지 않고 그냥 일반 AI 대화로
        //    흘려보낸다(안 그러면 "이 프로젝트 취소됐어?"류 정상적인 질문까지 잘못 가로챌
        //    위험이 있음) — 전체 메시지가 정확히 이 짧은 문구와 일치할 때만 매치되도록
        //    좁혀서(`sap_prep_failed`의 기존 "다시 시도" 정규식과 같은 안전장치) "취소 관련
        //    업무를 물어보는" 같은 긴 문장을 오인하지 않는다.
        const INTERRUPT_RE = /^\s*(처음부터\s*(다시)?|취소|그만|중단|초기화|리셋|종료|멈춰|됐어|그만둬|그냥\s*(?:둬|놔둬?)|나가|포기|안\s*할|cancel|reset|restart|start\s*over|stop|quit|abort)(해|해줘|해주세요|할게|할게요|줘|주세요)?\s*[.!?~]*\s*$/i;
        // ⚠️ persistent confirmBtns(자재 선택 팝업 등)은 "대기 중 draft"가 아님 — 항상 표시되는
        //    빠른접근 도구이므로, SAP 사이드쿼리/INTERRUPT 판정에서 draft 취급하지 않는다.
        //    포함하면 자재 팝업이 떠있는 동안 모든 SAP 조회가 _ganttQaRunSideQueryDuringDraft를
        //    거쳐 "📌 진행 중이던 작업" 메시지가 반복 생성되는 문제 발생.
        const hasAnyActiveQaDraft = !!(window._ganttQaPoDraft || window._ganttQaBomDraft ||
            window._ganttQaApprovalDraft || window._ganttQaSapDocClarify ||
            window._ganttQaPendingChoiceDropdown ||
            (window._ganttQaPendingConfirmButtons && !window._ganttQaPendingConfirmButtons.persistent) ||
            window._ganttQaPendingGrEbelnAsk || window._ganttQaPendingGrStatusAsk || window._ganttQaApprovalAllFieldsForm ||
            window._ganttQaGrEbelnForm || window._ganttQaOperationInFlight);
        if (hasAnyActiveQaDraft && INTERRUPT_RE.test(question)) {
            try { window._issueLogInterrupt && window._issueLogInterrupt(); } catch (e) { /* Phase 10 수집 — 실패해도 무시 */ }
            // 승인원 표지 중단 시 복원 가능하도록 저장
            const savedForRestore = window._ganttQaApprovalDraft && (window._ganttQaApprovalDraft.materials || []).length
                ? { materials: window._ganttQaApprovalDraft.materials.slice(),
                    format: window._ganttQaApprovalDraft.format,
                    isPre: window._ganttQaApprovalDraft.isPre,
                    fetched: window._ganttQaApprovalDraft.fetched || null }
                : null;
            window._ganttQaLastInterruptedApproval = savedForRestore;
            // in-flight 작업 무효화 (토큰 증가 → 진행 중 fetch 콜백이 토큰 불일치로 스킵됨)
            ++window._ganttQaOpToken;
            window._ganttQaOperationInFlight = false;
            window._ganttQaPoDraft = null;
            window._ganttQaPoRetryDraft = null; // [2026-09-28] 재처리 draft도 같이 초기화
            window._ganttQaBomDraft = null;
            window._ganttQaBomResolvedOptions = null;
            window._ganttQaApprovalDraft = null;
            window._ganttQaSapDocClarify = null;
            window._ganttQaPendingChoiceDropdown = null;
            window._ganttQaPendingConfirmButtons = null;
            window._ganttQaPendingGrEbelnAsk = false;
            window._ganttQaPendingGrStatusAsk = false;
            window._ganttQaApprovalAllFieldsForm = null;
            window._ganttQaGrEbelnForm = null;
            window._ganttQaHistory.push({ role: 'user', text: question });
            const restoreBtn = savedForRestore
                ? ' <button onclick="window._ganttQaRestoreInterruptedApproval()" style="font-size:12px;padding:3px 10px;background:#e7f3ff;color:#1971c2;border:1px solid #1971c2;border-radius:4px;cursor:pointer;margin-left:8px;">&#8635; ' + window._t('이전 작업 복원', 'Restore last task') + '</button>'
                : '';
            window._ganttQaHistory.push({ role: 'ai', text: window._t(
                '🛑 진행 중이던 작업을 중단했습니다. 새로운 질문이나 요청을 말씀해주세요.',
                '🛑 Stopped the in-progress task. Feel free to ask something new.'
            ) + restoreBtn });
            input.value = '';
            window._renderGanttQaMessages();
            input.focus();
            return;
        }

        // 🔀 [2026-09-22 신규, 사용자 요청] draft 진행 중 "곁다리 SAP 조회" 가로채기 — PO/BOM/승인원/
        //    SAP 문서 모호성 해소 등 여러 턴 draft가 진행 중일 때 지금까지는 모든 메시지를 무조건
        //    "지금 단계에 대한 답"으로만 해석했다(위 INTERRUPT_RE로 전체 취소하는 것 말고는 탈출구
        //    없음). 실사용 사례: 발주서 작성 중 프로젝트 코드를 몰라 SAP에서 조회해야 하는데,
        //    조회 후 발주서 작업으로 돌아올 방법이 없었음. 메시지가 지금 단계 답변 모양이 아니라
        //    명확히 SAP 조회로 보일 때만(라우터 confident 판정 재사용 — 새 판별 로직을 따로 만들지
        //    않음) draft를 건드리지 않고 그 조회만 먼저 처리한 뒤 draft의 마지막 질문을 다시 보여준다.
        //    애매하면(사번처럼 숫자만 있는 답 등) confident=false라 기존처럼 draft 답변으로 처리됨
        //    — 라우터 문서의 "확실할 때만 동작을 바꾸고 애매하면 기존 경로" 원칙과 동일.
        if (hasAnyActiveQaDraft) {
            const _sideRoute = window._qaClassify ? window._qaClassify(question) : null;
            if (_sideRoute && _sideRoute.cls === 'sap' && _sideRoute.confident) {
                await window._ganttQaRunSideQueryDuringDraft(question);
                return;
            }
        }

        // 🛒 [2026-09-15 신규] "구매오더 요청" — PDF 첨부(📎) + 전송 → AI로 품목 추출 →
        //    확인/정정 → 프로젝트코드/구매담당자 사번/요청사유/목적 순차질문 → 엑셀 생성 →
        //    ZMMR060 업로드+협력사/세금코드/단가 입력 → **저장 직전 확인** → (사람이 승낙하면)
        //    저장+ZMM018 발주서 출력. 승인원 표지와 같은 "여러 턴 draft" 패턴
        //    (window._ganttQaPoDraft). 실제 SAP 저장은 되돌리기 번거로운 동작이라 사람 확인
        //    없이 자동 실행하지 않기로 사용자와 명시적으로 합의함(CLAUDE.md 참고) — 반드시
        //    다른 모든 로컬 명령보다 먼저 체크해야 함(트리거 단어 없는 후속 답변이 엉뚱하게
        //    다른 로컬 명령/일반 AI 질문으로 새면 안 되므로, 첨부 자체가 유일한 용도인 지금은
        //    최우선 순위로 둠).
        // [2026-09-28] 실패 문서 재처리 트리거 — confirm 버튼에서 '[retry_po_failed]' 값으로 트리거됨
        if (window._ganttQaPoRetryDraft && question.trim() === '[retry_po_failed]') {
            const retryPd = window._ganttQaPoRetryDraft;
            window._ganttQaPoRetryDraft = null;
            window._ganttQaPendingConfirmButtons = null;
            window._ganttQaHistory.push({ role: 'user', text: window._t('[실패 문서 재처리]', '[Retry failed docs]') });
            input.value = '';
            window._ganttQaPoDraft = retryPd;
            window._ganttQaShowPoFieldsForm(retryPd);
            window._renderGanttQaMessages();
            input.focus();
            return;
        }
        const pastedPoContext = window._ganttQaExtractPastedPoContext(question);
        // 📎 [2026-10-19] 첨부가 있으면 무조건 구매오더로 보내던 분기 — 그룹웨어 기안에 쓰는
        //    **승인원 표지(.docx)** 까지 여기로 끌려가서 기안 명령이 아예 실행되지 않았다
        //    (PO 경로는 PDF 전용이라 조용히 멈춤). 기안 요청 + docx 첨부면 이 분기는 양보한다.
        const _gwCoverFlow = !!(window._gwCapKwHit && window._gwCapKwHit(question, 'gw_approval_draft'))
            && (window._ganttQaPendingAttachments || []).some(function (a) { return a.docxBase64; });
        if (!_gwCoverFlow && (window._ganttQaPoDraft || (window._ganttQaPendingAttachments && window._ganttQaPendingAttachments.length) || pastedPoContext)) {
            const apiKeyForPo = window.getActiveAiKey ? window.getActiveAiKey() : null;
            if (!apiKeyForPo && !window._ganttQaPoDraft) {
                alert(window._t('먼저 [🤖 AI 도구 → ⚙️ 설정 → AI 분석 설정]에서 AI API 키를 입력하고 저장해주세요.', 'Please enter and save your AI API key in [🤖 AI Tools → ⚙️ Settings → AI Analysis Settings] first.'));
                return;
            }
            const replyText = question.trim();

            // 🐛 [2026-09-15 실사용 버그수정] 새 첨부(📎)가 있으면 이미 진행 중이던 draft가
            // 있어도(이전 문서에 대한 확인/정정을 마치지 않고 새 파일을 첨부한 경우) 항상
            // 새 파일로 다시 시작한다 — 원래는 `!window._ganttQaPoDraft`일 때만 새로
            // 추출해서, draft가 남아있는 상태에서 다른 문서를 새로 첨부하면 그 새 파일은
            // 조용히 무시되고 계속 "이전 정보만 출력"되던 버그가 실사용에서 확인됨(첨부
            // 자체가 "이 문서로 다시 하겠다"는 의사표시이므로, 새 첨부가 항상 우선).
            // 📋 [2026-09-16 신규] 붙여넣은 PO 텍스트(pastedPoContext)도 같은 분기로 합류—
            // "가짜 첨부" `[{name:'(붙여넣은 텍스트)', text: question}]`로 감싸서 기존 추출
            // 경로를 그대로 재사용한다(새 fetch/파싱 로직 없음, 이 세션 전체의 설계 원칙과
            // 동일). pastedPoContext는 위 헬퍼가 이미 "draft 없음 + 첨부 없음"만 통과시키므로
            // 여기서 다시 그 조건을 검사할 필요 없음.
            if ((window._ganttQaPendingAttachments && window._ganttQaPendingAttachments.length) || pastedPoContext) {
                window._ganttQaPoDraft = null;
                window._ganttQaHistory.push({ role: 'user', text: question });
                input.value = '';
                const attachments = pastedPoContext
                    ? [{ name: window._t('(붙여넣은 텍스트)', '(pasted text)'), text: question }]
                    : window._ganttQaPendingAttachments.slice();
                window._ganttQaPendingAttachments = [];
                window._ganttQaRenderAttachmentStrip();
                // 💡 [2026-09-17 신규, 사용자 요청] "세금계산서/거래명세서 복수 처리" — 첨부된
                // 파일이 여러 개면 파일마다 별도 문서로 보고 각각 추출한다(파일 1개=문서 1개는
                // 기존과 100% 동일한 동작). 아래 `docs` 배열이 이번 요청의 핵심 자료구조.
                window._ganttQaHistory.push({ role: 'ai', text: '⏳ ' + window._t(
                    '첨부 파일 ' + attachments.length + '건에서 품목 정보를 추출하는 중' + (attachments.length > 1 ? ' (순차 처리, 잠시 기다려주세요)' : '') + '...',
                    'Extracting line items from ' + attachments.length + ' file(s)' + (attachments.length > 1 ? ' (processing one by one, please wait)' : '') + '...'
                ), pending: true });
                window._renderGanttQaMessages();
                try {
                    const { docs, errors } = await window._ganttQaExtractPoDocumentsViaAi(apiKeyForPo, attachments);
                    // 🔽 [2026-09-18 설계 변경, 사용자 요청] 프로젝트코드/사번/요청사유/목적은
                    // 더 이상 pd(배치 전체) 레벨의 "모든 문서 공통" 값이 아니라 문서(doc)별로
                    // 따로 받는다 — "복수 발주서라면 필수 입력값이 전부 다를 것으로 판단하는 게
                    // 기본값이어야 한다. 값이 겹치는 건 오히려 드문 경우"라는 사용자 판단을 반영.
                    // 아래 _ganttQaPoAskFieldsPrompt/_ganttQaParsePoFieldsInto 참고.
                    window._ganttQaPoDraft = { stage: 'confirm_items', docs: docs };
                    window._ganttQaHistory.pop();
                    // [2026-09-28 변경] "확인" 버튼 단계 건너뜀 — 추출 내용을 보여주고 바로 필수 입력 폼으로 이동
                    let summaryText = window._ganttQaPoBatchSummaryText(docs, { noInstructions: true });
                    if (errors.length) {
                        var _is503 = errors.some(function(e) { return /503|high demand|temporarily unavailable|service unavailable/i.test(e); });
                        var _hint503 = _is503 ? window._t(
                            '\n\n💡 무료 AI 모델은 요청이 한꺼번에 몰리면 일시적으로 거부할 수 있습니다(HTTP 503).\n→ PDF를 1~2개씩 나눠서 다시 시도해보세요.\n→ 잠시 후(수분) 재시도하면 보통 해소됩니다.',
                            '\n\n💡 Free AI models may temporarily reject requests when demand spikes (HTTP 503).\n→ Try uploading 1–2 PDFs at a time.\n→ Retrying after a few minutes usually resolves it.'
                        ) : '';
                        summaryText = window._t('⚠️ 일부 파일은 추출에 실패해 건너뛰었습니다(' + errors.length + '건): ' + errors.join('; '),
                            '⚠️ Skipped ' + errors.length + ' file(s) that failed to extract: ' + errors.join('; ')) + _hint503 + '\n\n' + summaryText;
                    }
                    window._ganttQaHistory.push({ role: 'ai', text: summaryText });
                    window._ganttQaPoAdvanceAfterItemsConfirmed(window._ganttQaPoDraft);
                } catch (e) {
                    window._ganttQaHistory.pop();
                    window._ganttQaHistory.push({ role: 'ai', text: '⚠️ ' + window._t('품목 추출 실패: ', 'Failed to extract line items: ') + (e && e.message ? e.message : e) });
                }
                window._renderGanttQaMessages();
                input.focus();
                return;
            }

            // ── 기존 draft 이어서 처리(새 첨부가 없을 때만 여기 도달) ──
            const pd = window._ganttQaPoDraft;
            window._ganttQaHistory.push({ role: 'user', text: question });
            input.value = '';

            if (pd.stage === 'confirm_items') {
                if (/^(확인|네|맞아|맞습니다|ok|okay|confirm|yes)\b/i.test(replyText) || /^(확인|네)$/.test(replyText)) {
                    window._ganttQaPoAdvanceAfterItemsConfirmed(pd);
                } else {
                    // 확인이 아니면 정정 지시로 간주 — AI에게 배치 전체를 다시 추출하게 맡긴다
                    // (별도 파싱 없음 — 이 세션의 "드롭다운/버튼은 입력 방식만 바꾼다" 원칙을
                    // 문서 여러 건짜리 배치로 확장한 것).
                    window._ganttQaHistory.push({ role: 'ai', text: '⏳ ' + window._t('정정 사항을 반영해서 다시 추출하는 중...', 'Re-extracting with your correction...'), pending: true });
                    window._renderGanttQaMessages();
                    try {
                        const newDocs = await window._ganttQaExtractPoDocumentsCorrectionViaAi(apiKeyForPo, pd.docs, replyText);
                        pd.docs = newDocs;
                        window._ganttQaHistory.pop();
                        window._ganttQaShowConfirmButtons(window._ganttQaPoBatchSummaryText(pd.docs),
                            [{ label: window._t('✅ 확인', '✅ Confirm'), value: window._t('확인', 'confirm'), style: 'confirm' }]);
                    } catch (e) {
                        window._ganttQaHistory.pop();
                        window._ganttQaHistory.push({ role: 'ai', text: '⚠️ ' + window._t('재추출 실패: ', 'Re-extraction failed: ') + (e && e.message ? e.message : e) });
                    }
                }
                window._renderGanttQaMessages();
                input.focus();
                return;
            }

            // 💡 [2026-09-17 신규] 협력사 사업자등록번호가 확인 안 된 문서가 있으면 여기서
            // 잡는다 — 문서 번호를 붙여("1번: 2168144558") 여러 건을 한 메시지에 같이 고칠 수
            // 있고, 문서가 1건뿐이면 번호만 말해도 된다(기존 단일 문서 동작과 동일).
            if (pd.stage === 'fix_biznos') {
                const pairs = Array.from(replyText.matchAll(/(\d+)\s*번\s*[:：]?\s*(\d{3}-?\d{2}-?\d{5}|\d{10})/g));
                let applied = 0;
                if (pairs.length) {
                    pairs.forEach(function(m) {
                        const idx = parseInt(m[1], 10) - 1;
                        if (pd.docs[idx]) { pd.docs[idx].bizRegNo = m[2].replace(/-/g, ''); applied++; }
                    });
                } else {
                    const stillMissing = window._ganttQaPoFindMissingBizNoDocs(pd.docs);
                    const bare = replyText.match(/\d{3}-?\d{2}-?\d{5}|\b\d{10}\b/);
                    if (bare && stillMissing.length === 1) {
                        pd.docs[stillMissing[0].idx].bizRegNo = bare[0].replace(/-/g, '');
                        applied++;
                    }
                }
                if (!applied) {
                    window._ganttQaHistory.push({ role: 'ai', text: window._t('사업자등록번호를 인식하지 못했습니다 — "1번: 2168144558"처럼 문서 번호와 함께 알려주세요.', 'Could not recognize a business registration number — please include the document number, e.g. "1: 2168144558".') });
                } else {
                    window._ganttQaPoAdvanceAfterItemsConfirmed(pd);
                }
                window._renderGanttQaMessages();
                input.focus();
                return;
            }

            // 🔽 [2026-09-18 설계 변경, 사용자 요청] 프로젝트코드/사번/요청사유/목적은 이제
            // 문서(doc)별로 따로 받는 게 기본값이다 — "복수 발주서면 필수 입력값이 전부 다를
            // 것으로 가정하는 게 맞고, 값이 겹치는 건 오히려 드문 경우"라는 사용자 판단 반영.
            // 문서가 1건뿐이면 번호 없이 그대로(기존 동작 그대로), 2건 이상이면 "N번: ..."
            // 형식(문서별) 또는 드문 경우를 위한 "전체 동일: ..." 지름길 중 하나로 받는다.
            // 사번(배치 전체 공통, 한 번만) — 라벨("사번: X")이 있으면 그 값을, 없으면 이 단계가
            // 사번만 묻고 있으므로 4~12자리 숫자 하나를 그대로 사번으로 받는다.
            if (pd.stage === 'ask_buyer') {
                const labeled = replyText.match(/(?:구매담당자\s*)?사번(?:은|는|가|이)?\s*[:：]?\s*(\d{4,12})/);
                const bare = labeled ? null : replyText.match(/\b\d{4,12}\b/);
                const emp = labeled ? labeled[1] : (bare ? bare[0] : '');
                if (emp) {
                    pd.buyerEmpId = emp;
                    window._ganttQaPoAdvanceAfterItemsConfirmed(pd);
                } else {
                    window._ganttQaHistory.push({ role: 'ai', text: window._t(
                        '사번을 인식하지 못했습니다 — 숫자로만 알려주세요(예: 2004051002).',
                        "Couldn't recognize the employee ID — please give digits only (e.g. 2004051002)."
                    )});
                }
                window._renderGanttQaMessages();
                input.focus();
                return;
            }

            if (pd.stage === 'ask_fields') {
                // 사번을 이 단계에서 "사번은 X"로 고쳐 말해도 반영(공통값이라 문서 번호 불필요)
                const empFix = replyText.match(/(?:구매담당자\s*)?사번(?:은|는|가|이)?\s*[:：]?\s*(\d{4,12})/);
                if (empFix) pd.buyerEmpId = empFix[1];
                const isMulti = pd.docs.length > 1;
                if (!isMulti) {
                    window._ganttQaParsePoFieldsInto(pd.docs[0], replyText);
                } else {
                    // ① "전체 동일: ..." — 드문 경우를 위한 지름길, 모든 문서에 같은 텍스트를 적용
                    const allSameMatch = replyText.match(/^\s*(?:전체\s*동일|모두\s*동일|전부\s*동일|공통|same\s*for\s*all|all\s*same)\s*[:：]?\s*([\s\S]+)$/i);
                    if (allSameMatch) {
                        pd.docs.forEach(function(doc) { window._ganttQaParsePoFieldsInto(doc, allSameMatch[1]); });
                    } else {
                        // ② "N번: ..." (또는 "N: ...") — 문서별 답변. "번"은 선택(영문 입력 대응).
                        const perDocLines = Array.from(replyText.matchAll(/(\d+)\s*번?\s*[:：]\s*([^\n]+)/g));
                        if (perDocLines.length) {
                            perDocLines.forEach(function(m) {
                                const idx = parseInt(m[1], 10) - 1;
                                if (pd.docs[idx]) window._ganttQaParsePoFieldsInto(pd.docs[idx], m[2]);
                            });
                        } else {
                            // ③ 문서 번호를 안 붙였어도, 아직 미완성인 문서가 정확히 1건이면
                            //    단일 문서 UX와 동일하게 그 문서에 그대로 적용(편의상 폴백).
                            const incompleteNow = pd.docs.filter(window._ganttQaPoDocIsIncomplete);
                            if (incompleteNow.length === 1) {
                                window._ganttQaParsePoFieldsInto(incompleteNow[0], replyText);
                            }
                            // 그 외(2건 이상 미완성인데 번호도 없음)는 아무 것도 채우지 않고
                            // 아래 재질문에서 "문서 번호를 붙여달라"는 안내를 다시 보여준다.
                        }
                    }
                }

                const stillIncomplete = pd.docs.some(window._ganttQaPoDocIsIncomplete);
                if (stillIncomplete) {
                    window._ganttQaPoAskFieldsPrompt(pd, window._t('아직 필요한 정보가 있습니다.', 'A bit more info is still needed.'));
                    window._renderGanttQaMessages();
                    input.focus();
                    return;
                }

                // ✅ [2026-09-17 신규, 사용자 요청] 여기서부터는 더 이상 사람에게 묻지 않고
                // 문서마다 엑셀 생성 ~ SAP 저장 ~ 발주서 출력까지 전부 자동으로 진행한다 —
                // "SAP 입력하는 시간이 기니까 처음 한 번만 확인하고 후단은 전부 자동으로,
                // 자리를 비웠다 와도 다 되어있도록" 요청 반영. 기존엔 저장 직전에 반드시
                // 멈춰 사람 확인을 받도록 설계했었는데(CLAUDE.md 참고), 이번에 명시적으로
                // 뒤집힌 결정이다.
                window._ganttQaHistory.push({ role: 'ai', text: window._t(
                    `✅ 확인했습니다. 총 ${pd.docs.length}건의 구매오더를 자동으로 순차 처리합니다 — 완료될 때까지 기다려주시거나 나중에 다시 확인해주세요.`,
                    `✅ Got it. Automatically processing ${pd.docs.length} purchase order(s) in sequence — this may take a while, feel free to check back later.`
                )});
                window._renderGanttQaMessages();
                await window._ganttQaRunPoBatchAutomatically(pd);
                window._renderGanttQaMessages();
                input.focus();
                return;
            }
        }

        // 📋 [2026-09-15 신규] "SAP에서 104477 승인원 표지 생성해줘" — 사내 별도 데스크톱 앱
        //    ("연구소 가이드 시스템")의 exe를 분석해서 그대로 재현한 기능(자세한 재현 과정은
        //    CLAUDE.md 참고). 출력형식/담당자/팀장/가승인원 여부처럼 한 메시지에 다 안 들어올
        //    수 있는 항목이 많아, 다른 SAP 로컬 명령과 달리 대화가 여러 턴에 걸쳐 이어질 수
        //    있는 유일한 경우 — window._ganttQaApprovalDraft에 지금까지 파악된 값을 계속
        //    누적하다가 필수 항목이 다 모이면 그때 실제로 SAP 조회 + 파일 생성을 진행한다.
        //    반드시 아래 배치 다운로드/단일 문서 열기 판정보다 먼저 체크해야 함 — "승인원"이라는
        //    단어 자체는 저 판정들과 겹치지 않지만, 답변 대기 중(예: "담당자는 홍길동, 팀장은
        //    김철수요"처럼 트리거 단어 없이 값만 채우는 후속 메시지)에는 이 블록이 먼저
        //    가로채지 않으면 그 메시지가 엉뚱하게 일반 AI 질문으로 새어나간다.
        // 🏢🚫🤖 [2026-10-16 신규] 그룹웨어 전자결재 기안 — "102202 원자재 승인원 기안 작성해줘"
        //   SAP에서 자재 정보를 가져와 그룹웨어 양식을 채우고 **임시저장**까지만 한다.
        //   ⚠️ 결재요청(상신)은 하지 않는다 — 누르는 순간 팀장·합의자들에게 실제로 올라간다.
        //      상신은 사람이 그룹웨어에서 내용을 확인하고 직접 누른다.
        //   트리거 어휘는 GW_CAPABILITIES(js/32) 데이터 — 여기에 정규식으로 박지 않는다.
        // 🧭 [2026-10-16] "승인원"은 두 기능이 공유한다 — SAP **승인원 표지**(붙일 파일)와
        //    그룹웨어 **전자결재 기안**(업무 흐름 문서). 구분 신호가 없는 표현
        //    ("102202 승인원 작성해줘")까지 한쪽으로 추측해 보내면 엉뚱한 기능이 돌아간다
        //    (실사용에서 그룹웨어 요청이 SAP 표지로 샜다). 모호하면 **되묻는다.**
        // 📥 [2026-11-09 실사용 제보] "승인원 다운로드 해줘" 가 이 되묻기로 빠졌다 —
        //    `해줘` 하나로 "작성 요청"으로 본 탓이다. **문서 다운로드**는 세 번째 기능이고
        //    모호하지 않다(SAP 표지를 "다운로드" 라고 하지 않는다). 판정 어휘는 정규식이 아니라
        //    `SAP_CAPABILITIES`(js/32) 의 `docbatch.kw` 카탈로그 — 이 저장소의 못 박힌 규칙.
        //    ⚠️ 기존 판정은 그대로 둔다: `기안/결재/상신`이면 그룹웨어, `표지`면 SAP 표지,
        //       둘 다 없고 다운로드도 아니면 여전히 되묻는다.
        const _apprAmbig = /승인원/.test(question) && /(작성|만들|생성|해줘)/.test(question)
            && !/표지/.test(question)
            && !(window._sapCapKwHit && window._sapCapKwHit(question, 'docbatch'))
            && !(window._gwCapKwHit && window._gwCapKwHit(question, 'gw_approval_draft'));
        const _apprAmbigMat = _apprAmbig && (question.match(/\b\d{5,8}\b/) || [])[0];
        if (_apprAmbigMat) {
            if (!_skipUserHistoryPush) { window._ganttQaHistory.push({ role: 'user', text: question }); input.value = ''; if (window._ganttQaRecordQuestionFreq) window._ganttQaRecordQuestionFreq(question); }
            window._ganttQaShowConfirmButtons(
                '❓ ' + window._t('"승인원"은 두 가지가 있어서 어느 쪽인지 확인이 필요합니다 — 자재 ', 'Two features match "승인원" — material ')
                + _apprAmbigMat + '\n\n'
                + window._t('- 🏢 **그룹웨어 전자결재 기안**: 결재선을 타는 문서(원자재 승인 결과서)를 임시저장합니다.\n'
                            + '- 📋 **SAP 승인원 표지**: 문서에 붙이는 표지 파일을 만듭니다.',
                            '- 🏢 **Groupware approval draft**: saves a draft document that goes through approval.\n'
                            + '- 📋 **SAP cover sheet**: generates a cover-sheet file.'),
                [
                    { label: '🏢 ' + window._t('그룹웨어 기안', 'Groupware draft'), value: _apprAmbigMat + ' 원자재 승인원 기안 작성해줘' },
                    { label: '📋 ' + window._t('SAP 승인원 표지', 'SAP cover sheet'), value: _apprAmbigMat + ' 승인원 표지 만들어줘' }
                ]);
            window._renderGanttQaMessages(); input.focus(); return;
        }

        // ✍️ [2026-10-19] 쓰기 초안 확정/취소 — **가장 먼저** 가로챈다.
        //    확인 버튼이 보낸 고정 형식이라 AI를 거칠 이유가 없다.
        // 🐛 [2026-10-26 제보] confirmPhrase 를 요구하는 도구(gw_mail_send 등 — "되돌릴 수 없으니
        //    `발송`이라고 입력해주세요")가 **실제로는 한 번도 통과할 수 없었다.** "쓰기확정 nonce"
        //    버튼 값엔 문구가 안 실리고, _qaExecWriteDraft엔 항상 빈 문자열(''))만 넘어갔다
        //    (js/41의 검사: confirmPhrase && confirmText !== confirmPhrase → 매번 불일치).
        //    그래서 ① 그 문구를 직접 타이핑하면 그대로 confirmText 로 넘기고,
        //    ② confirmPhrase 가 있는 도구는 "실행" 버튼 자체를 안 보여준다(아래 7792행 근처).
        var _pendingPhrase = window._qaPendingWrite && window._qaPendingWrite.tool
                              && window._qaPendingWrite.tool.confirmPhrase;
        if (/^쓰기확정\s+w\d+_/.test(question.trim()) || question.trim() === '쓰기취소'
                || (_pendingPhrase && question.trim() === _pendingPhrase)) {
            if (!_skipUserHistoryPush) { window._ganttQaHistory.push({ role: 'user', text: question }); input.value = ''; }
            if (question.trim() === '쓰기취소') {
                window._qaPendingWrite = null;
                window._ganttQaHistory.push({ role: 'ai',
                    text: '취소했습니다 — ' + window._t('아무것도 실행하지 않았습니다.', 'nothing was executed.') });
                window._renderGanttQaMessages(); input.focus(); return;
            }
            // 🛑 [2026-12-29] 초안 뒤에 다른 이야기를 하고 "발송" 을 치면 화면에 안 보이는 앞 메일이 나갔다 — 바로 앞 답에 그 초안이 없으면 보내지 않고 다시 보여 준다
            if (_pendingPhrase && question.trim() === _pendingPhrase && window._qaPhraseStale9 && window._qaPhraseStale9(_pendingPhrase)) {
                window._ganttQaHistory.push({ role: 'ai', text: '🛑 **아직 실행하지 않았습니다.** 이 초안 뒤에 다른 이야기를 하셔서 남아 있던 글을 다시 보여 드립니다. 이것이 맞으면 `' + _pendingPhrase + '`, 아니면 `쓰기취소` 를 입력해 주세요.\n\n' + window._qaWriteDraftText(window._qaPendingWrite) });
                window._renderGanttQaMessages(); input.focus(); return;
            }
            if (_pendingPhrase && question.trim() === _pendingPhrase) {
                await window._qaConfirmWriteDraft(window._qaPendingWrite.nonce, _pendingPhrase);
            } else {
                await window._qaConfirmWriteDraft(question.trim().replace(/^쓰기확정\s+/, ''), '');
            }
            input.focus(); return;
        }

        // ✍️ [2026-10-19 신규] 쓰기 의도(예약·일정등록·발송·글등록) — `js/41-qa-write-tools.js`
        //    ⚠️ **AI가 스스로 실행하지 않는다.** 초안을 보여주고 사람이 1회 확인한 뒤 실행한다.
        //       지금은 기안 임시저장만 'live'이고 나머지는 요청 본문 미확정이라 막혀 있다 —
        //       그 사실을 숨기지 않고, 대신 **지금 할 수 있는 것**(현황 조회)으로 도움을 준다.
        if (window.GW_WRITE_INTENTS && window._qaMakeWriteDraft) {
            var _wHit = null;
            for (var _wi = 0; _wi < window.GW_WRITE_INTENTS.length; _wi++) {
                var _wc = window.GW_WRITE_INTENTS[_wi];
                if ((_wc.kw || []).some(function (k) { return question.indexOf(k) >= 0; })) { _wHit = _wc; break; }
            }
            // ⚠️ live 도구는 여기서 처리하지 않고 **추론 루프에 넘긴다** —
            //    루프가 현황을 조회하고 빈 시간을 판단해 초안을 만든다(그게 매크로와의 차이).
            //    여기서 가로채면 "값 받아 그대로 실행"하는 매크로로 되돌아간다.
            if (_wHit) {
                var _wTool = window._qaWriteToolById(_wHit.tool);
                if (_wTool && _wTool.verified === 'live') _wHit = null;
            }
            if (_wHit) {
                if (!_skipUserHistoryPush) { window._ganttQaHistory.push({ role: 'user', text: question }); input.value = ''; if (window._ganttQaRecordQuestionFreq) window._ganttQaRecordQuestionFreq(question); }
                window._ganttQaHistory.push({ role: 'ai', pending: true,
                    text: '⏳ ' + window._t('확인 중...', 'Checking...') });
                window._renderGanttQaMessages();
                var _wReply;
                try {
                    var _tool = window._qaWriteToolById(_wHit.tool);
                    if (!_tool) throw new Error('쓰기 도구를 찾지 못했습니다: ' + _wHit.tool);
                    _wReply = '✍️ **' + _tool.title + '**\n\n';
                    if (_tool.verified !== 'live') {
                        _wReply += '🚧 ' + window._t('아직 실행할 수 없습니다.', 'Not executable yet.') + '\n'
                                 + '> ' + (_tool.pendingWhy || '') + '\n\n';
                    }
                    // 📅 예약이면 **그날 현황을 실제로 조회해** 빈 시간을 알려준다(지금 되는 일)
                    if (_wHit.tool === 'gw_asset_reserve') {
                        var _per = window._gwPeriodRange ? window._gwPeriodRange(question, 1) : null;
                        var _day = (_per && _per.from) || '';
                        var _r = await window._qaRunTool('gw_asset_reservations', _day ? { date: _day } : {});
                        if (_r.ok) {
                            var _byItem = {};
                            (_r.rows || []).forEach(function (x) {
                                (_byItem[x.item || x.asset] = _byItem[x.item || x.asset] || [])
                                    .push(String(x.start || '').slice(11, 16) + '~' + String(x.end || '').slice(11, 16));
                            });
                            var _names = Object.keys(_byItem);
                            _wReply += '📅 **' + ((_r.data && _r.data.date) || _day) + ' '
                                     + window._t('예약 현황', 'reservations') + '** ('
                                     + (_r.count || 0) + window._t('건', '') + ')\n\n';
                            if (!_names.length) {
                                _wReply += window._t('그날 예약이 하나도 없습니다 — 아무 시간이나 비어 있습니다.',
                                                     'No reservations that day.') + '\n';
                            } else {
                                _names.slice(0, 14).forEach(function (n) {
                                    _wReply += '- **' + n + '**: ' + _byItem[n].join(', ') + '\n';
                                });
                            }
                            _wReply += '\n' + window._t('빈 시간을 골라 그룹웨어 예약 화면에서 등록해주세요.',
                                                          'Pick a free slot and book it in groupware.') + '\n';
                        } else {
                            _wReply += '⚠️ ' + window._t('예약 현황 조회 실패: ', 'Lookup failed: ') + _r.message + '\n';
                        }
                    }
                    _wReply += '\n' + window._t('무엇이 필요한지: 그룹웨어에서 이 작업을 **한 번만 직접** 수행해 주시면 '
                                                  + '요청 형식을 캡처해 바로 자동화할 수 있습니다.',
                                                  'One manual run lets me capture the request format and automate it.');
                } catch (e) { _wReply = '⚠️ ' + (e && e.message ? e.message : e); }
                window._ganttQaHistory.pop();
                window._ganttQaHistory.push({ role: 'ai', text: _wReply });
                window._renderGanttQaMessages(); input.focus(); return;
            }
        }

        // 📧 [2026-10-19 신규] 그룹웨어 웹메일 조회/요약.
        //    ⚠️ **메일을 열지 않는다** — 상세 조회는 서버에서 읽음 처리를 해 안읽음 배지를 줄인다.
        //       목록의 preview(본문 발췌)만으로 요약한다.
        //    ⚠️ 발송(APP_CAPABILITIES의 mail_draft)과 '메일'을 공유한다 — 여기 kw엔 '보내'가 없어
        //       충돌하지 않지만, 어휘가 늘면 샐 수 있다. 판정은 양쪽 다 카탈로그 데이터로만.
        if (window._gwCapKwHit && window._gwCapKwHit(question, 'gw_mail_recent')) {
            if (!_skipUserHistoryPush) { window._ganttQaHistory.push({ role: 'user', text: question }); input.value = ''; if (window._ganttQaRecordQuestionFreq) window._ganttQaRecordQuestionFreq(question); }
            let _mPer = window._gwPeriodRange ? window._gwPeriodRange(question, 1)
                                                : { from: '', to: '', label: window._t('오늘', 'today') };
            // 👤 [2026-12-30 실측] "○○ 메일 목록 보여줘" 가 이름을 무시하고 오늘 메일 전부를 냈다 → 그 분이 보낸 것만, 기간을 안 적었으면 최근 2주
            const _mWho = window._gwMailFrom9 ? window._gwMailFrom9(question) : '';
            if (_mWho && window._gwPeriodRange && !/오늘|금일|today/i.test(question) && _mPer.from === window._gwPeriodRange('오늘', 1).from) _mPer = window._gwPeriodRange('최근 14일', 14);
            // 폴더·안읽음 여부도 **데이터**로 판정(GW_MAIL_SCOPES, js/32)
            const _scopes = window.GW_MAIL_SCOPES || [];
            let _folder = 'Inbox', _unread = false, _scopeLabel = '';
            for (let i = 0; i < _scopes.length; i++) {
                const hit = (_scopes[i].kw || []).some(function (k) { return question.indexOf(k) >= 0; });
                if (!hit) continue;
                if (_scopes[i].notIf && new RegExp(_scopes[i].notIf, 'i').test(question)) continue;
                if (_scopes[i].folder) _folder = _scopes[i].folder;
                if (_scopes[i].unread) _unread = true;
                _scopeLabel = _scopes[i].label || '';
                break;
            }
            if (_mWho) { _folder = 'Inbox'; _scopeLabel = _mWho + window._t(' 님이 보낸', ' (sender)'); }
            window._ganttQaHistory.push({ role: 'ai', pending: true,
                text: '⏳ ' + window._t('그룹웨어 메일함에서 ' + _mPer.label + ' 메일을 가져오는 중...',
                                        'Fetching mail (' + _mPer.label + ')...') });
            window._renderGanttQaMessages();
            let _mReply = '', _mHeader = '', _mTableRows = null;
            try {
                // [2026-10-20] 끊겨 있으면 저장된 계정으로 **1회만** 자동 로그인한다.
                //   재시도 금지 가드는 _gwEnsureLogin(js/36) 안 — 실패를 반복하면 CAPTCHA가
                //   뜨고 사내 계정이 잠긴다. 로그인은 수 초 걸리므로 진행 문구를 갱신한다
                //   (안 그러면 "메일 가져오는 중"에서 멈춘 것처럼 보인다).
                const _gwStepM = function (m) { const h = window._ganttQaHistory, l = h[h.length - 1]; if (l && l.pending) { l.text = m; window._renderGanttQaMessages(); } };
                //   게이트가 없으면(js/36 미로드) 통과시킨다 — 어차피 아래 호출이 실패하며
                //   백엔드가 제 사유를 돌려주므로, 여기서 조용히 막는 것보다 낫다.
                const _gwM = window._gwEnsureLogin ? await window._gwEnsureLogin(_gwStepM) : { ok: true };
                if (!_gwM.ok) throw new Error(_gwM.message);
                // 📏 [2026-12-18] 한 달처럼 긴 기간은 80통 상한에 걸려 '80건' 이라고 잘못 셌다 — 7일 넘으면 200통, 상한에 닿으면 그렇다고 적는다
                const _mLim = _mWho ? 1200 : (_mPer.from && (Date.parse(_mPer.to || new Date().toISOString().slice(0, 10)) - Date.parse(_mPer.from)) > 7 * 864e5) ? 200 : 80;
                const res = await window._withTimeout(
                    fetch('http://127.0.0.1:5000/gw/mail/recent?limit=' + _mLim + '&folder=' + _folder
                          + (_unread ? '&unread=1' : '')
                          + (_mPer.from ? '&from=' + _mPer.from : '')
                          + (_mPer.to ? '&to=' + _mPer.to : '')),
                    120000, window._t('메일 조회 시간 초과', 'Mail lookup timed out'));
                const d = await res.json();
                if (!d.ok) throw new Error(d.message || window._t('메일 조회 실패', 'Mail lookup failed'));
                let mails = d.mails || [];
                // 🔎 [2026-12-07 실측] "오늘 받은 메일 중 STELLAR 관련 메일만" 에 표는 36건 전부를 그렸다(요약만 걸렀다).
                //    "X 관련 / X 메일만 / X 에 대한" 의 X 로 제목·보낸이·발췌를 거른다. 일반어는 거르는 말로 안 본다(데이터).
                const _mStop = window.GW_MAIL_FILTER_STOP || ['오늘', '어제', '받은', '보낸', '메일', '안읽은', '읽지', '최근', '이번', '지난', '중', '것', '내', '나'];
                const _mKw = (Array.from(question.matchAll(/([A-Za-z0-9가-힣._\-]{2,})\s*(?:관련|에\s*대한|건만|메일만|들어간|포함)/g))
                    .map(function (m) { return m[1]; }).filter(function (w) { return _mStop.indexOf(w) < 0; })[0]) || '';
                let _mAll = mails.length;
                if (_mWho) mails = mails.filter(function (m) { return String(m.from || '').replace(/\s/g, '').indexOf(_mWho) >= 0; });
                if (_mKw) {
                    const _kl = _mKw.toLowerCase();
                    mails = mails.filter(function (m) { return [m.subject, m.from, m.preview].join(' ').toLowerCase().indexOf(_kl) >= 0; });
                }
                const _scopeTxt = (_scopeLabel ? _scopeLabel + ' ' : '') + (_mKw ? '"' + _mKw + '" ' + window._t('포함 ', 'matching ') : '');
                if (!mails.length) {
                    _mReply = 'ℹ️ ' + _mPer.label + ' ' + _scopeTxt
                            + window._t('메일이 없습니다.', 'no mail.')
                            + ' (' + d.from + (d.to ? ' ~ ' + d.to : '') + ')';
                } else {
                    // ① 결정론 먼저 — 목록은 AI 없이 그대로 보여준다(AI가 죽어도 쓸 수 있어야 한다)
                    //    [2026-11-02] 마크다운 표 → **행 클릭 칩 표**(전자결재 표와 같은 패턴).
                    //    행을 누르면 본문 발췌·요약·텔레그램·업무 등록·일정·답장·SAP 조회로 이어진다
                    //    (칩 목록은 js/40 QA_ROW_CHIP_KINDS.gwmail, 데이터).
                    _mTableRows = mails;
                    _mHeader = '📧 **' + _mPer.label + ' ' + _scopeTxt + window._t('메일', 'mail') + ' '
                            + mails.length + window._t('건**', '') + ((d.mails || []).length >= _mLim ? window._t(' (목록 상한 ' + _mLim + '통까지 읽음 — 실제로는 더 있을 수 있습니다)', ' (list cap ' + _mLim + ' reached)') : '')
                            + (_mKw ? window._t(' / 전체 ', ' of ') + _mAll + window._t('건 중', '') : '')
                            + ' (' + d.from + (d.to ? ' ~ ' + d.to : '') + ')'
                            + (d.unreadTotal ? '  ·  ' + window._t('메일함 안읽음 총 ', 'unread in folder: ') + d.unreadTotal + window._t('건', '') : '');

                    // ② AI 요약 — 목록만 근거로. 실패해도 목록은 남고 사유를 붙인다.
                    const apiKey = window.getActiveAiKey ? window.getActiveAiKey() : null;
                    if (apiKey) {
                        const _ctx = mails.map(function (m, i) {
                            return (i + 1) + '. [' + String(m.at || '').slice(0, 16).replace('T', ' ') + '] '
                                 + (m.from || '') + ' / ' + (m.subject || '')
                                 + (m.preview ? '\n   ' + m.preview : '');
                        }).join('\n');
                        const _p = '아래는 사내 그룹웨어 메일함에서 조회한 ' + _mPer.label
                            + '(' + d.from + (d.to ? ' ~ ' + d.to : '') + ') 메일 목록이다.\n'
                            + '사용자 질문: ' + question + '\n\n'
                            + '[메일 ' + mails.length + '건]\n' + _ctx + '\n\n'
                            + '요청: 위 목록만 근거로 한국어로 간결하게 요약하라. '
                            + '보낸이별로 묶지 말고 **업무 주제별로** 묶고, 내 답장이나 조치가 필요해 보이는 것'
                            + '(요청/마감/견적/승인/송부 요청 등)을 맨 앞에 둔다. '
                            + '각 항목은 한 줄로 쓰고 보낸이를 괄호로 붙인다. '
                            + '광고·스팸리포트·자동알림은 맨 끝에 한 줄로 묶어라. '
                            + '목록에 없는 내용을 추측해 보태지 말고, 표는 다시 만들지 말고 글머리표로만 답하라.';
                        try {
                            const _r = await window._withTimeout(window.callAiBackend(apiKey, _p, {}), 60000,
                                window._t('AI 요약 시간 초과', 'AI summary timed out'));
                            if (_r && _r.ok) {
                                const _t3 = window._extractGanttQaAiText(_r);
                                if (_t3 && _t3.trim()) _mReply += '\n\n---\n\n🤖 **' + window._t('요약', 'Summary') + '**\n\n' + _t3.trim();
                            } else {
                                _mReply += '\n\n⚠️ ' + window._t('AI 요약은 실패했습니다(목록은 위에 그대로 있습니다).',
                                                                     'AI summary failed (the list above is still valid).');
                            }
                        } catch (e) {
                            _mReply += '\n\n⚠️ ' + window._t('AI 요약 실패: ', 'AI summary failed: ') + (e && e.message ? e.message : e);
                        }
                    }
                    _mReply += '\n\n' + window._t('※ 메일을 열지 않았습니다(읽음 처리 방지) — 본문 발췌만으로 요약했습니다.',
                                                      'Mail was not opened (to avoid marking it read) — summarized from previews only.');
                }
            } catch (e) { _mReply = '⚠️ ' + (e && e.message ? e.message : e); _mTableRows = null; }
            window._ganttQaHistory.pop();
            if (_mTableRows && _mTableRows.length) {
                // 표(헤더 + 행 클릭 칩 표)가 먼저, AI 요약은 그 아래 **별도 말풍선**이다 —
                // 칩 표는 rawHtml 이라 마크다운 요약과 한 덩어리로 묶을 수 없다.
                window._qaMailPushTable(_mHeader, _mTableRows);
                if (_mReply.trim()) window._ganttQaHistory.push({ role: 'ai', text: _mReply.trim() });
            } else {
                window._ganttQaHistory.push({ role: 'ai', text: _mReply || _mHeader });
            }
            window._renderGanttQaMessages(); input.focus(); return;
        }

        // 📰 [2026-10-19 신규] 그룹웨어 게시판 조회/요약 — AI 문답에서 바로.
        //    ⚠️ 트리거 어휘와 기간 어휘는 GW_CAPABILITIES / GW_PERIOD_WORDS(js/32) **데이터**다.
        //    ⚠️ 기안(gw_approval_draft)보다 **위**에 둔다 — "게시판"과 "기안/결재"는 겹치지 않지만,
        //       두 블록 순서가 바뀌면 나중에 어휘가 늘었을 때 조용히 샌다(승인원 표지 사고와 같은 패턴).
        //    읽기 전용이다. 글 작성·댓글은 백엔드에 라우트가 없다.
        if (window._gwCapKwHit && window._gwCapKwHit(question, 'gw_board_recent')) {
            if (!_skipUserHistoryPush) { window._ganttQaHistory.push({ role: 'user', text: question }); input.value = ''; if (window._ganttQaRecordQuestionFreq) window._ganttQaRecordQuestionFreq(question); }
            const _per = window._gwPeriodRange ? window._gwPeriodRange(question, 7)
                                               : { from: '', to: '', label: window._t('최근 7일', 'last 7 days') };
            window._ganttQaHistory.push({ role: 'ai', pending: true,
                text: '⏳ ' + window._t('그룹웨어 게시판에서 ' + _per.label + ' 게시물을 가져오는 중...',
                                        'Fetching board posts (' + _per.label + ')...') });
            window._renderGanttQaMessages();
            let _bReply;
            try {
                // ① 로그인 먼저. [2026-10-20] 끊겨 있으면 저장된 계정으로 **1회만** 자동
                //    로그인한다(그전까진 여기서 바로 포기했다). 재시도 금지 가드는
                //    _gwEnsureLogin(js/36) 안 — 실패 반복 시 CAPTCHA·사내 계정 잠금.
                const _gwStepB = function (m) { const h = window._ganttQaHistory, l = h[h.length - 1]; if (l && l.pending) { l.text = m; window._renderGanttQaMessages(); } };
                const _gwB = window._gwEnsureLogin ? await window._gwEnsureLogin(_gwStepB) : { ok: true };
                if (!_gwB.ok) throw new Error(_gwB.message);
                const res = await window._withTimeout(
                    fetch('http://127.0.0.1:5000/gw/board/recent?limit=80'
                          + (_per.from ? '&from=' + _per.from : '')
                          + (_per.to ? '&to=' + _per.to : '')),
                    90000, window._t('게시판 조회 시간 초과', 'Board lookup timed out'));
                const d = await res.json();
                if (!d.ok) throw new Error(d.message || window._t('게시판 조회 실패', 'Board lookup failed'));
                const posts = d.posts || [];
                if (!posts.length) {
                    _bReply = 'ℹ️ ' + window._t(_per.label + ' 새 게시물이 없습니다.', 'No posts in ' + _per.label + '.');
                } else {
                    // ② 결정론 먼저 — 목록은 AI 없이 그대로 보여준다(AI가 죽어도 쓸 수 있어야 한다)
                    const _lines = posts.map(function (p) {
                        return '| ' + (p.createdAt || '').slice(0, 10) + ' | ' + (p.boardName || '')
                             + ' | ' + (p.title || '').replace(/\|/g, '/')
                             + ' | ' + (p.writer || '') + ' |';
                    }).join('\n');
                    const _table = '| ' + window._t('날짜', 'Date') + ' | ' + window._t('게시판', 'Board')
                        + ' | ' + window._t('제목', 'Title') + ' | ' + window._t('작성자', 'Writer') + ' |\n'
                        + '|---|---|---|---|\n' + _lines;
                    _bReply = '📰 **' + _per.label + ' ' + window._t('게시물', 'posts') + ' ' + posts.length
                            + window._t('건**', '') + ' (' + d.from + (d.to ? ' ~ ' + d.to : '') + ')\n\n' + _table;

                    // ③ AI 요약 — 데이터는 위에서 이미 확보했으니, AI는 "요약"만 맡는다.
                    //    키가 없거나 AI가 실패해도 목록은 그대로 남는다(조용히 삼키지 않고 사유를 적는다).
                    const apiKey = window.getActiveAiKey ? window.getActiveAiKey() : null;
                    if (apiKey && !/제목만|목록만|리스트만/.test(question)) {   // "제목만" 이면 표로 끝 — 같은 목록을 AI 가 또 적었다(2026-12-15 실측)
                        const _ctx = posts.map(function (p, i) {
                            return (i + 1) + '. [' + (p.createdAt || '').slice(0, 10) + '] (' + (p.boardName || '') + ') '
                                 + (p.title || '') + ' — ' + (p.writer || '') + (p.position ? ' ' + p.position : '')
                                 + (p.summary ? '\n   ' + p.summary : '');
                        }).join('\n');
                        const _p = '아래는 사내 그룹웨어 게시판에서 조회한 ' + _per.label
                            + '(' + d.from + (d.to ? ' ~ ' + d.to : '') + ') 게시물 목록이다.\n'
                            + '사용자 질문: ' + question + '\n\n'
                            + '[게시물 ' + posts.length + '건]\n' + _ctx + '\n\n'
                            + '요청: 위 목록만 근거로 한국어로 간결하게 요약하라. 게시판별로 묶고, 중요도가 높아 보이는 '
                            + '공지(필독/마감일/제출 요청 등)를 앞에 두고, 각 항목은 한 줄로 쓴다. '
                            + '목록에 없는 내용을 추측해 보태지 말고, 본문 요약이 비어 있는 항목은 제목만으로 쓴다. '
                            + '표는 다시 만들지 말고 글머리표로만 답하라.';
                        try {
                            const _r = await window._withTimeout(window.callAiBackend(apiKey, _p, {}), 60000,
                                window._t('AI 요약 시간 초과', 'AI summary timed out'));
                            if (_r && _r.ok) {
                                const _t2 = window._extractGanttQaAiText(_r);
                                if (_t2 && _t2.trim()) _bReply += '\n\n---\n\n🤖 **' + window._t('요약', 'Summary') + '**\n\n' + _t2.trim();
                            } else {
                                _bReply += '\n\n⚠️ ' + window._t('AI 요약은 실패했습니다(목록은 위에 그대로 있습니다).',
                                                                 'AI summary failed (the list above is still valid).');
                            }
                        } catch (e) {
                            _bReply += '\n\n⚠️ ' + window._t('AI 요약 실패: ', 'AI summary failed: ') + (e && e.message ? e.message : e);
                        }
                    }
                    // ④ 원문으로 가는 링크 — 조회만으로 끝나지 않게(최종 결과물로 가는 길을 붙인다)
                    _bReply += '\n\n' + window._t('원문: ', 'Source: ')
                            + posts.slice(0, 5).map(function (p) { return '[' + (p.title || '').slice(0, 18) + '](' + p.url + ')'; }).join(' · ');
                }
            } catch (e) { _bReply = '⚠️ ' + (e && e.message ? e.message : e); }
            window._ganttQaHistory.pop();
            window._ganttQaHistory.push({ role: 'ai', text: _bReply });
            window._renderGanttQaMessages(); input.focus(); return;
        }

        // 🔑 [2026-10-28 버그 수정, 실사용 제보 "그룹웨어 로그인해줘 해도 안 됨"] 메일/게시판
        //    조회처럼 다른 목적이 딸린 그룹웨어 명령은 전부 _gwEnsureLogin을 직접 불러 로그인까지
        //    하는데, "로그인"만 딱 떼어 요청하면 걸리는 로컬 명령이 하나도 없어서 결국 읽기 전용
        //    gw_status 도구(js/40)로 샜다 — 그 도구는 /gw/status만 조회할 뿐 로그인은 시도하지
        //    않아서, "브라우저가 꺼져 있습니다"만 반복해서 답하고 끝났다(APP_CAPABILITIES의
        //    gw_login 항목은 지금까지 AI 프롬프트용 설명 문구일 뿐 실행 코드가 없었다). 여기서
        //    _qaMatchAppCapabilities로 "로그인 자체가 요청의 핵심"인지 판정해 직접 실행한다 —
        //    _gwEnsureLogin → 백엔드 login_once()가 그룹웨어 전용 크롬이 꺼져 있으면 띄우는 것까지
        //    포함해서 하므로(gw_bridge.py), 여기서 그 결과를 그대로 보여주기만 하면 된다.
        const _gwLoginCaps = window._qaMatchAppCapabilities ? window._qaMatchAppCapabilities(question) : [];
        if (_gwLoginCaps[0] && _gwLoginCaps[0].id === 'gw_login' && _gwLoginCaps[0].score >= 0.5) {
            if (!_skipUserHistoryPush) { window._ganttQaHistory.push({ role: 'user', text: question }); input.value = ''; if (window._ganttQaRecordQuestionFreq) window._ganttQaRecordQuestionFreq(question); }
            window._ganttQaHistory.push({ role: 'ai', pending: true,
                text: '⏳ ' + window._t('그룹웨어 로그인 상태 확인 중...', 'Checking groupware session...') });
            window._renderGanttQaMessages();
            let _loginReply;
            try {
                const _gwStepL = function (m) { const h = window._ganttQaHistory, l = h[h.length - 1]; if (l && l.pending) { l.text = m; window._renderGanttQaMessages(); } };
                const _gwL = window._gwEnsureLogin ? await window._gwEnsureLogin(_gwStepL)
                    : { ok: false, message: window._t('로그인 게이트를 불러오지 못했습니다(페이지를 새로고침해주세요).', 'Login gate not loaded (please refresh the page).') };
                // 💡 실패 메시지(_gwL.message)는 _gwEnsureLogin(js/36)이 이미 상황에 맞는 이모지를
                //    붙여서 돌려준다(🔑 미등록/🔒 로그인 실패/⚠️ 백엔드 연결 불가) — 여기서 또
                //    붙이면 이모지가 두 번 겹친다(기존 메일/게시판/기안 블록과 동일하게 그대로 씀).
                _loginReply = _gwL.ok
                    ? '✅ ' + window._t('그룹웨어 로그인 확인됨', 'Groupware session confirmed')
                        + (_gwL.session && _gwL.session.name ? ' — ' + _gwL.session.name : '')
                    : _gwL.message;
            } catch (e) {
                _loginReply = '⚠️ ' + (e && e.message ? e.message : e);
            }
            window._ganttQaHistory.pop();
            window._ganttQaHistory.push({ role: 'ai', text: _loginReply });
            window._renderGanttQaMessages(); input.focus(); return;
        }

        // 🐛 [2026-10-26 제보] "프로젝트코드 등록 신청서(RD3-2609-077) 작성해줘"가 '기안'/'전자결재'
        //    낱말이 없다는 이유로 이 게이트를 통과하지 못해 뒤쪽 SAP 프로젝트 코드 블록(*RD3*
        //    패턴 조회)으로 새 나갔다. 결재양식은 전부 '~신청서/~요청서'라 불리는데 이 kw 목록엔
        //    '기안'/'전자결재' 계열 낱말만 있었다. js/52 APPROVAL_DOC_TYPES 는 양식 이름 자체로
        //    판정하므로(이미 좁고 구체적인 어휘) 여기서 먼저 걸리면 **그 자체로 강한 신호** —
        //    gw_approval_draft kw 가 비어 있어도 이쪽이 맞으면 들여보낸다.
        const _gwDraftFormHit = !!(window._apvDocTypeHit && window._apvDocTypeHit(question));
        // 🛑 [2026-12-12 실측] "지난주 내가 받은 결재 요청 몇 건" 이 기안 양식 고르기로 샜다 — 묻는 말(몇 건·받은·있어·목록…)이고 쓰라는 말(작성·써·올려·초안·만들·상신)이 없으면 기안이 아니다
        const _gwAskOnly = /몇\s*건|몇\s*개|받은|들어온|있어|있나|목록|현황|보여|알려|뭐야|어디|언제|일정|날짜|진행|내용|요약|정리|확인|상태|비교|대비|차이|적힌|적혀|얼마|\?\s*$/.test(question) && !/작성|써\s*줘|써줘|올려|초안|만들|상신|임시\s*저장|틀로/.test(question);
        // 🛑 [2026-12-14 실측] "STELLAR 개발 의뢰서에 적힌 목표 판가랑 지금 M.C 비교" 가 개발 의뢰서 기안 작성 화면을 열었다 — 양식 이름만 맞고 쓰라는 말이 없으면 기안이 아니다
        const _gwDraftHit = !_gwAskOnly && !(window._qaIsReplyAsk && window._qaIsReplyAsk(question)) && ((window._gwCapKwHit ? window._gwCapKwHit(question, 'gw_approval_draft') : false)
                             || (_gwDraftFormHit && /작성|써\s*줘|써줘|쓸게|올려|초안|만들|상신|기안|복사|새로/.test(question)));
        const _gwDraftMat = _gwDraftHit && (question.match(/\b\d{5,8}\b/) || [])[0];
        // 확인 버튼이 돌려보내는 확정 명령
        const _gwDraftGo = /^그룹웨어 기안 임시저장 확정/.test(question.trim());

        if (_gwDraftGo && window._gwPendingDraft) {
            if (!_skipUserHistoryPush) { window._ganttQaHistory.push({ role: 'user', text: question }); input.value = ''; if (window._ganttQaRecordQuestionFreq) window._ganttQaRecordQuestionFreq(question); }
            const pd = window._gwPendingDraft;
            window._gwPendingDraft = null;
            window._ganttQaHistory.push({ role: 'ai', text: '⏳ ' + window._t('그룹웨어에 기안을 작성하고 임시저장하는 중...', 'Drafting in groupware and saving...'), pending: true });
            window._renderGanttQaMessages();
            let _gwReply;
            try {
                const res = await window._withTimeout(fetch('http://127.0.0.1:5000/gw/approval/draft', {
                    method: 'POST', headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ formId: pd.formId, deptId: pd.deptId, subject: pd.subject,
                                           fields: pd.fields, checks: pd.checks || [] })
                }), 150000, window._t('기안 작성 시간 초과', 'Draft timed out'));
                const d = await res.json();
                if (d.ok && d.docId) {
                    const _rows = (d.log || []).filter(function(x) { return x.ok; })
                        .map(function(x) { return '- ' + x.field + ': ' + (x.val || ''); }).join('\n');
                    _gwReply = '✅ ' + window._t('임시저장했습니다', 'Saved as draft') + ' (문서 ' + d.docId + ')\n\n'
                        + _rows + '\n\n'
                        + window._t('⚠️ 아직 **상신하지 않았습니다**. 승인원 분류·상태전환·날짜 등 판단이 필요한 칸은 비워뒀습니다 — '
                                    + '그룹웨어에서 내용을 확인하고 직접 [결재요청]을 눌러주세요.',
                                    'Not submitted yet. Review in groupware and press [결재요청] yourself.')
                        + '\n\n' + (d.docUrl || '');
                } else {
                    _gwReply = '⚠️ ' + (d.message || d.why || window._t('기안 작성 실패', 'Draft failed'));
                }
            } catch (e) { _gwReply = '⚠️ ' + (e && e.message ? e.message : e); }
            window._ganttQaHistory.pop();
            window._ganttQaHistory.push({ role: 'ai', text: _gwReply });
            window._renderGanttQaMessages(); input.focus(); return;
        }

        // 🧭 [2026-10-22] kw 가 걸렸다고 바로 실행하지 않는다. kw 에 '기안 작성'·'전자결재' 같은
        //    **일반적인 말**이 들어 있어서, 어떤 기안 요청이든 이 양식(원자재 승인 결과서)으로 샜다
        //    — "502573 제품코드 등록기안 작성해줘"가 승인원으로 만들어진 사고(문서 220176).
        //    이 양식을 **특정하는 말**(strongKw: 승인원·원자재·승인 결과서)이 있을 때만 결정론으로 간다.
        //    ⚠️ 어휘는 데이터(js/32)에 있다 — 여기에 정규식으로 박지 말 것.
        const _gwDraftStrong = window._gwCapStrongHit
            ? window._gwCapStrongHit(question, 'gw_approval_draft') : _gwDraftHit;

        // 📝 기존 기안을 **틀로** 삼아 지금 프로젝트 값으로 작성 — js/47 이 칸마다 출처를 보여주고
        //    사람이 승인해야 임시저장한다. 확인 버튼이 보내는 고정 형식이라 AI를 거칠 이유가 없다.
        //    ⚠️ 이 블록은 아래 되묻기보다 **위**에 있어야 한다 — 아래로 가면 버튼이 되묻기를 다시
        //       띄워 무한 반복된다(실제로 그럴 뻔했다).
        const _tplM = question.trim().match(/^(기안틀작성|기안그대로복사)\s+(\S+)(?:\s+(\d{5,8}))?/);
        if (_tplM) {
            if (!_skipUserHistoryPush) { window._ganttQaHistory.push({ role: 'user', text: question }); input.value = ''; if (window._ganttQaRecordQuestionFreq) window._ganttQaRecordQuestionFreq(question); }
            const _asIs = _tplM[1] === '기안그대로복사';
            const _tplNo = _tplM[2];
            if (!window.apvComposeFrom) {
                window._ganttQaHistory.push({ role: 'ai', text: '⚠️ ' + window._t('기안 작성 기능을 불러오지 못했습니다(js/47).', 'Compose feature not loaded (js/47).') });
            } else {
                window._ganttQaHistory.push({ role: 'ai',
                    text: (_asIs ? '📜 ' : '📝 ')
                        + window._t(_tplNo + (_asIs ? ' 의 값을 그대로 옮겨' : ' 을 틀로 삼아')
                                    + ' 확인 화면을 엽니다 — 칸마다 값이 어디서 왔는지 보고 [이대로 임시저장]을 눌러주세요.',
                                    'Opening the review screen for ' + _tplNo + '.') });
                try { window.apvComposeFrom(_tplNo, { asIs: _asIs, material: _tplM[3] || '' }); } catch (e) { /* 실패는 그 함수가 토스트로 알린다 */ }
            }
            window._renderGanttQaMessages(); input.focus(); return;
        }

        // 기안 요청인데 **어느 양식인지 말이 없다** → 단정하지 말고 되묻는다.
        // ⚠️ 그냥 흘려보내면 아래 도구 루프는 쓰기를 거부하므로 **아무 일도 안 일어난 채** 끝난다
        //    — 사용자 눈엔 무시당한 것으로 보인다. 그래서 할 수 있는 선택지를 보여준다.
        if (_gwDraftHit && !_gwDraftStrong && !_gwDraftGo) {
            if (!_skipUserHistoryPush) { window._ganttQaHistory.push({ role: 'user', text: question }); input.value = ''; if (window._ganttQaRecordQuestionFreq) window._ganttQaRecordQuestionFreq(question); }
            // 문서번호(RD3-2610-050 꼴)가 이미 있으면 그걸 틀로 쓰면 된다 — 바로 제안한다.
            const _docNo = (question.match(/\b[A-Z]{2,4}\d?-\d{4}-\d{3,4}\b/i) || [])[0];

            // 🧭 [2026-10-22] 되묻기 **전에** 말에서 양식을 판정해 본다. 양식을 알면 틀로 쓸
            //    문서는 결재함에서 찾을 수 있으므로, 사람이 매번 문서번호를 집어줄 필요가 없다
            //    (실사용: "RD3-2610-046 문서 참고하고…", "RD3-2610-036 해봅시다" — 매번 수동).
            //    ⚠️ 어휘·양식 목록은 **데이터**(js/52 APPROVAL_DOC_TYPES) — 여기 정규식으로 박지 말 것.
            //    바로 작성에 들어가도 되는 이유: js/47 이 칸마다 출처를 보여주고 사람이
            //    [이대로 임시저장]을 눌러야 저장되므로, 틀을 잘못 골라도 사람이 막을 수 있다.
            const _apvType = (!_docNo && window._apvDocTypeHit) ? window._apvDocTypeHit(question) : null;
            // ⚠️⚠️ [2026-11-09] **양식 열쇠**를 넘긴다 — `_apvType.form` 만 넘기면 제목 접두어가
            //    날아간다('기안서' 는 양식이 아니라 봉투다, js/52). 그러면 `_apvLatestDocOf` 가
            //    "아무 기안서나" 최근 것을 집어 **표준원가 문서를 틀로 쓴다** — 사고 문서 220176 과
            //    같은 모양이다(실측으로 걸렸다: 한 프로젝트의 '기안서' 7건이 서로 다른 세 문서).
            const _apvKey = (_apvType && window._apvTypeKey) ? window._apvTypeKey(_apvType)
                                                             : (_apvType && _apvType.form);
            // 🛑 [2026-12-14 실측 시뮬레이션] "KASCADA27 환경 대응 의뢰서 기안 작성해줘" — 미리보기가 '프로젝트 LNW>S32>LOWER'(열린 STELLAR) 값으로 채워졌다.
            //    기안 값은 **열린 프로젝트**에서만 채운다 — 질문이 다른 프로젝트 하나를 가리키면 섞지 않고 그 프로젝트를 열라고 말한다(틀 문서는 어느 프로젝트 것이든 괜찮다)
            if (_apvType && window.apvComposeByForm && window._qaProjMentioned) {
                let _apvOther = null;
                try {
                    const _mn = await window._qaProjMentioned(question);
                    const _openFn = String(window.currentDriveFileName || '');
                    if (_mn && _mn.entries && _mn.entries.length === 1 && _mn.entries[0].file_name !== _openFn) _apvOther = _mn.entries[0];
                } catch (e) { _apvOther = null; }
                if (_apvOther) {
                    const _pmO = window.projectMeta || {};
                    window._ganttQaHistory.push({ role: 'ai', text: '🔒 ' + window._t(
                        '**' + String(_apvOther.file_name).replace(/\.json$/i, '') + '** 는 지금 열린 프로젝트가 아닙니다. 기안 칸(모델·KTK PN·고객 사양…)은 **열린 프로젝트**(' + (_pmO.프로젝트명 || _openFn || '-') + ')에서 채워지므로, 그대로 만들면 다른 프로젝트 값이 섞입니다.' + String.fromCharCode(10) + String.fromCharCode(10)
                        + '→ 상단 [프로젝트]에서 ' + String(_apvOther.file_name).replace(/\.json$/i, '') + ' 를 연 뒤 "' + _apvKey + ' 기안 작성해줘" 라고 다시 말해 주세요. (틀은 그 프로젝트에 이 양식 문서가 없으면 다른 프로젝트의 최근 문서를 씁니다.)',
                        'That project is not open — open it first, then ask again.') });
                    window._renderGanttQaMessages(); input.focus(); return;
                }
            }
            if (_apvType && window.apvComposeByForm) {
                window._ganttQaHistory.push({ role: 'ai', pending: true,
                    text: '📝 ' + window._t('"' + _apvKey + '" 으로 보입니다 — 틀로 쓸 최근 문서를 찾는 중입니다…',
                                            'Looks like "' + _apvKey + '" — looking for a recent document to use as a template…') });
                window._renderGanttQaMessages();
                const _apvStep = function (m) { const h = window._ganttQaHistory, l = h[h.length - 1]; if (l && l.pending) { l.text = m; window._renderGanttQaMessages(); } };
                const _apvR = await window.apvComposeByForm(_apvKey, { material: _gwDraftMat || '', onStep: _apvStep });
                window._ganttQaHistory.pop();
                const _nl2 = String.fromCharCode(10);
                if (_apvR && _apvR.ok) {
                    window._ganttQaHistory.push({ role: 'ai',
                        text: '📝 **' + _apvR.form + '**' + _nl2
                            + window._t('틀: ' + _apvR.docNum + (_apvR.subject ? ' (' + _apvR.subject + ')' : ''),
                                        'Template: ' + _apvR.docNum)
                            + (_apvR.sameProject === false && !_apvR.fromProject ? _nl2 + window._t('ℹ️ 이 프로젝트로 쓴 같은 양식 문서가 최근 결재 100건에 없어 **다른 프로젝트 문서**를 틀로 썼습니다 — 칸 값은 열린 프로젝트(' + ((window.projectMeta || {}).프로젝트명 || '') + ')에서 채우고, 틀에서 온 값(체크·본문)은 미리보기에서 꼭 확인하세요.', 'Template is from another project — check carried-over values.')
                               : (_apvR.sameProject || _apvR.fromProject) ? _nl2 + window._t('ℹ️ 이 프로젝트로 쓴 같은 양식 문서를 틀로 썼습니다.', 'Template is from this project.') : '')
                            + (_apvR.note ? _nl2 + _nl2 + _apvR.note : '')
                            + _nl2 + (_apvR.mapped
                                ? window._t('확인 화면을 열었습니다 — 칸마다 값이 어디서 왔는지 보고 [이대로 임시저장]을 눌러주세요.',
                                            'Review screen opened — check each field and press [이대로 임시저장].')
                                : window._t('⚠️ 이 양식은 칸 매핑이 아직 없어 **원본 값이 그대로** 들어갑니다 — 미리보기에서 고쳐주세요.',
                                            'No field mapping for this form yet — source values are carried over.')) });
                } else {
                    // 실패를 삼키지 않는다. 왜 못 했는지 말하고, 사람이 줄 수 있는 것을 묻는다.
                    window._ganttQaHistory.push({ role: 'ai',
                        text: '⚠️ ' + ((_apvR && _apvR.message) || window._t('틀을 찾지 못했습니다.', 'Could not find a template.')) });
                }
                window._renderGanttQaMessages(); input.focus(); return;
            }

            const _opts = [];
            if (_docNo) {
                // ⚠️ 자재번호도 같이 실어 보낸다 — 버튼을 누르는 시점엔 **원래 질문이 사라져** 있어서
                //    "SAP 에서 132933 검색해서"를 다시 읽을 방법이 없다(실사용에서 그 부분이 무시됐다).
                const _matSuffix = _gwDraftMat ? (' ' + _gwDraftMat) : '';
                // ⚠️ 두 버튼의 **차이를 라벨에서** 드러낸다. "그대로 복사"는 매핑을 통째로
                //    건너뛰어 SAP·프로젝트를 **안 본다** — 라벨이 '그대로 복사'뿐이라
                //    "SAP에서 132933 검색해서"라고 말한 사람이 이걸 눌렀다(실사용 제보).
                _opts.push({ label: '📝 ' + (_gwDraftMat
                                ? window._t('틀로 작성 — 프로젝트+SAP ' + _gwDraftMat, 'Compose — project + SAP ' + _gwDraftMat)
                                : window._t('틀로 작성 — 현재 프로젝트 값', 'Compose — current project')),
                             value: '기안틀작성 ' + _docNo + _matSuffix });
                _opts.push({ label: '📜 ' + window._t('그대로 복사 — 원본 값만', 'Copy as-is — source only'),
                             value: '기안그대로복사 ' + _docNo });
            }
            if (_gwDraftMat) {
                _opts.push({ label: '🏢 ' + window._t('원자재 승인원 기안', 'Material approval draft'),
                             value: _gwDraftMat + ' 원자재 승인원 기안 작성해줘' });
            }
            const _nl = String.fromCharCode(10);
            window._ganttQaShowConfirmButtons(
                '❓ ' + window._t('어떤 기안인지 알려주세요.', 'Which draft do you mean?') + _nl + _nl
                + (_docNo
                    ? window._t('문서 ' + _docNo + ' 을 찾았습니다 — 그걸 틀로 쓸까요?' + _nl
                                + '- 📝 **틀로 작성**: 양식만 가져오고 값은 '
                                + (_gwDraftMat ? '**지금 열린 프로젝트와 SAP(' + _gwDraftMat + ')**' : '**지금 열린 프로젝트**')
                                + '에서 채웁니다.' + _nl
                                + '- 📜 **그대로 복사**: 원본 값을 그대로 옮깁니다. '
                                + (_gwDraftMat ? '⚠️ 이쪽은 **SAP ' + _gwDraftMat + ' 도, 프로젝트 값도 쓰지 않습니다.**'
                                               : '⚠️ 이쪽은 **프로젝트 값을 쓰지 않습니다.**'),
                                'Found ' + _docNo + ' — use it as the template?')
                    // 🧭 [2026-10-22] 양식 목록을 **보여준다** — 그냥 "알려주세요"라고만 하면
                    //    사람이 사내 양식 이름을 기억해내야 한다. 목록은 데이터(js/52)에서 뽑는다.
                    : window._t('기안은 양식마다 내용이 완전히 다릅니다. **양식 이름**을 말해주시면 그 양식의 '
                                + '최근 문서를 찾아 틀로 씁니다 —' + _nl
                                + ((window.APPROVAL_DOC_TYPES || []).map(function (t) {
                                      return '- ' + t.form + (t.needs && t.needs !== '-' ? '  _(' + t.needs + ')_' : '');
                                   }).join(_nl) || '- (양식 목록을 불러오지 못했습니다)') + _nl + _nl
                                + '목록에 없는 양식이면 **틀로 쓸 기존 문서번호**(예: RD3-2610-050)를 알려주세요.',
                                'Tell me the form name and I will find a recent document of that form to use as a template, '
                                + 'or give a source document number (e.g. RD3-2610-050).')),
                _opts);
            window._renderGanttQaMessages(); input.focus(); return;
        }

        if (_gwDraftHit && _gwDraftMat && _gwDraftStrong) {
            if (!_skipUserHistoryPush) { window._ganttQaHistory.push({ role: 'user', text: question }); input.value = ''; if (window._ganttQaRecordQuestionFreq) window._ganttQaRecordQuestionFreq(question); }
            window._ganttQaHistory.push({ role: 'ai', text: '⏳ ' + window._t('SAP에서 자재 정보를 가져오는 중...', 'Fetching material info from SAP...'), pending: true });
            window._renderGanttQaMessages();
            try {
                // ① 그룹웨어 로그인. [2026-10-20] 끊겨 있으면 저장된 계정으로 **1회만**
                //    자동 로그인한다(그전까진 여기서 바로 멈추고 안내만 했다).
                //    재시도 금지 가드는 _gwEnsureLogin(js/36) 안 — 실패 반복 시 계정 잠금.
                const _gwStepD = function (m) { const h = window._ganttQaHistory, l = h[h.length - 1]; if (l && l.pending) { l.text = m; window._renderGanttQaMessages(); } };
                const _gwD = window._gwEnsureLogin ? await window._gwEnsureLogin(_gwStepD) : { ok: true };
                if (!_gwD.ok) {
                    window._ganttQaHistory.pop();
                    window._ganttQaHistory.push({ role: 'ai', text: _gwD.message });
                    window._renderGanttQaMessages(); input.focus(); return;
                }
                // ② 양식 찾기(이름으로 — formId 하드코딩 안 함)
                const fr = await (await fetch('http://127.0.0.1:5000/gw/approval/forms')).json();
                const cap = (window.GW_CAPABILITIES || []).find(function (c) { return c.id === 'gw_approval_draft'; });
                const form = (fr.forms || []).find(function (f) { return f.name && f.name.indexOf(cap.form) >= 0; });
                if (!form) throw new Error(window._t('결재 양식 "', 'Approval form "') + cap.form + window._t('"을 찾지 못했습니다.', '" not found.'));
                // ③ SAP 자재 정보
                const mr = await window._withTimeout(fetch('http://127.0.0.1:5000/sap-material-rows?materials=' + encodeURIComponent(_gwDraftMat)), 150000, window._t('SAP 조회 시간 초과', 'SAP lookup timed out'));
                const md = await mr.json();
                const m = (md.materials || [])[0];
                if (!m) throw new Error(_gwDraftMat + window._t(' 자재 정보를 SAP에서 찾지 못했습니다.', ' not found in SAP.'));

                // 📜 제목은 사내 관례를 따른다 — 기존 문서 실측(219538): `Customer Approval Sheet[133015]_V01`
                // 표지에 Revision이 적혀 있으면 아래에서 그 값으로 바꾼다 → let
                let subject = 'Customer Approval Sheet[' + _gwDraftMat + ']_V01';
                const fields = { 'Item Code': _gwDraftMat, 'Model': m.MAKTX || '' };
                if (m.MATKL) fields['Item Group No'] = m.MATKL;   // 자재그룹 **코드**(WGBEZ60은 이름이라 다름)
                if (m.ZTEXT) fields['Sub Description'] = m.ZTEXT;
                // ⚠️ Provider Info의 Name은 **공급업체**지 제조사가 아니다. MFRPN(제조사, 예: AUO)과
                //    실제 문서의 공급업체(예: 정림전자㈜)는 전혀 다른 값이라 자동으로 채우면 틀린 문서가 된다.
                //    SAP ZMM006도 MARA-ZLIFNR이 비어 있으면 못 가져온다(실측 133015) →
                //    **협력사가 채워 보낸 승인원 표지(.docx)** 에서 가져온다.
                //  ① SAP 공급업체 조회를 **먼저** 시도한다(ZMM006 → LIFNR → ZMM005).
                //     MM03의 MARA-ZLIFNR이 비어 있어도 ZMM006에 거래 정보가 있으면 찾아진다.
                try {
                    const vr = await window._withTimeout(
                        fetch('http://127.0.0.1:5000/sap-vendor-info?material=' + encodeURIComponent(_gwDraftMat)),
                        90000, window._t('공급업체 조회 시간 초과', 'Vendor lookup timed out'));
                    const vd = await vr.json();
                    const vv = (vd && vd.vendor) || null;
                    if (vv) {
                        if (vv.name) fields['Name'] = vv.name;
                        if (vv.address) fields['Address'] = vv.address;
                        if (vv.tel) fields['Tel'] = vv.tel;
                    }
                } catch (e) { /* 공급업체 조회 실패해도 아래 표지 경로로 이어간다 */ }

                //  ② SAP에 없으면 협력사가 채워 보낸 승인원 표지에서 가져온다
                let coverInfo = null;
                const _coverAtt = (window._ganttQaPendingAttachments || []).find(function (a) { return a.docxBase64; });
                if (_coverAtt) {
                    try {
                        const cr = await (await fetch('http://127.0.0.1:5000/gw/approval/parse-cover', {
                            method: 'POST', headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ dataBase64: _coverAtt.docxBase64 })
                        })).json();
                        if (cr.ok) {
                            coverInfo = cr.fields || {};
                            // 다 썼으면 첨부 목록에서 뺀다 — 안 그러면 다음 질문(예: 구매오더)에
                            // 이 표지가 딸려 들어가 엉뚱한 경로를 탄다.
                            window._ganttQaPendingAttachments = (window._ganttQaPendingAttachments || [])
                                .filter(function (a) { return a !== _coverAtt; });
                            if (window._ganttQaRenderAttachmentStrip) window._ganttQaRenderAttachmentStrip();
                        }
                    } catch (e) { /* 표지 파싱 실패해도 기안 자체는 막지 않는다 */ }
                }

                // 표지 값으로 빈 칸을 채우고, 겹치는 칸은 **교차검증**한다(둘 중 하나가 틀리면 드러남)
                const mismatches = [];
                if (coverInfo) {
                    Object.keys(coverInfo).forEach(function (k) {
                        if (k.charAt(0) === '_') return;
                        const v = String(coverInfo[k] || '').trim();
                        if (!v) return;
                        if (fields[k] === undefined || fields[k] === '') fields[k] = v;
                        else if (String(fields[k]).trim() !== v) mismatches.push(k + ': SAP "' + fields[k] + '" vs 표지 "' + v + '"');
                    });
                    if (coverInfo._rev) subject = 'Customer Approval Sheet[' + _gwDraftMat + ']_V' + coverInfo._rev;
                }

                // ■ Revision History — 같은 자재코드로 올라간 승인원이 이미 있는지 먼저 본다.
                //   없으면 "최초등록"으로 기본값을 채우고, 있으면 **추측하지 않고 사람에게 묻는다**
                //   (개정 차수·변경 요약은 사람만 아는 내용이라 AI가 지어내면 안 된다).
                let priorDocs = [];
                try {
                    const sr = await (await fetch('http://127.0.0.1:5000/gw/approval/search?keyword=' + encodeURIComponent(_gwDraftMat))).json();
                    if (sr.ok) priorDocs = sr.items || [];
                } catch (e) { /* 검색 실패는 기안을 막지 않는다 — 아래에서 이전 문서 없음으로 간주 */ }

                // 날짜 기본값: 표지가 있으면 그 문서 날짜, 없으면 오늘(기안 작성일)
                const _today = new Date();
                const _pad = function (n) { return String(n).padStart(2, '0'); };
                const docDate = (coverInfo && coverInfo._date)
                    || (_today.getFullYear() + '-' + _pad(_today.getMonth() + 1) + '-' + _pad(_today.getDate()));
                if (!priorDocs.length) {
                    fields['Date'] = docDate;
                    fields['Rev.No'] = (coverInfo && coverInfo._rev) || '00';
                    fields['Page'] = 'ALL';
                    fields['Summary'] = '최초등록';
                }

                // 기본 체크 — 승인원 분류는 정식승인, 상태전환은 SAP 자재상태(MMSTA), DMS는 New.
                // 임시저장이라 사람이 검토하며 바꾸면 되므로 기본값을 넣어 둔다(사용자 요청).
                const checks = ['정식승인'];
                if (m.MMSTA === 'H2' || m.MMSTA === 'P1') checks.push(m.MMSTA);
                checks.push(priorDocs.length ? 'Update' : 'New');

                // SAP으로도 표지로도 못 채운 칸 — 있으면 표지를 요청한다
                const NEED = ['Name', 'Address', 'Tel'];
                const missing = NEED.filter(function (k) { return !fields[k]; });

                window._gwPendingDraft = { formId: form.formId, deptId: form.deptId,
                                           subject: subject, fields: fields, checks: checks };
                window._ganttQaHistory.pop();

                if (missing.length && !_coverAtt) {
                    window._ganttQaShowConfirmButtons(
                        '📎 ' + window._t('공급업체 정보가 SAP에 없습니다 — ', 'Supplier info is not in SAP — ')
                        + missing.join(', ') + '\n\n'
                        + window._t('협력사가 채워 보낸 **승인원 표지(.docx)** 가 있으면 아래 [📎 첨부파일]로 붙이고 '
                                    + '같은 질문을 다시 보내주세요. 표지에서 상호·주소·전화를 읽어 채웁니다.',
                                    'If you have the supplier-filled approval cover sheet (.docx), attach it and resend the same question.')
                        + '\n\n' + window._t('표지 없이 그대로 진행하면 그 칸은 비워둡니다.',
                                             'Without it, those fields stay blank.'),
                        [
                            { label: window._t('표지 없이 진행', 'Continue without it'), value: '그룹웨어 기안 임시저장 확정' },
                            { label: window._t('취소', 'Cancel'), value: '그룹웨어 기안 취소' }
                        ]);
                    window._renderGanttQaMessages(); input.focus(); return;
                }

                const preview = '📝 **' + form.name + '** ' + window._t('기안을 아래 내용으로 작성합니다.', 'will be drafted with:') + '\n\n'
                    + '- ' + window._t('제목', 'Subject') + ': ' + subject + '\n'
                    + Object.keys(fields).map(function (k) { return '- ' + k + ': ' + fields[k]; }).join('\n')
                    + (_coverAtt ? '\n\n📎 ' + window._t('표지에서 읽음: ', 'From cover sheet: ') + _coverAtt.name : '')
                    + (mismatches.length ? '\n\n⚠️ ' + window._t('SAP과 표지 값이 다릅니다 — 확인해주세요:\n', 'SAP and cover differ:\n')
                        + mismatches.map(function (x) { return '- ' + x; }).join('\n') : '')
                    + '\n\n☑ ' + window._t('기본 체크: ', 'Default checks: ') + checks.join(' / ')
                    + (priorDocs.length
                        ? '\n\n📑 ' + window._t('같은 코드로 올라간 승인원이 ', 'Found ') + priorDocs.length
                            + window._t('건 있습니다 — **Revision History는 비워뒀습니다.** 개정 차수와 변경 내용은 직접 적어주세요:\n', ' prior approval doc(s) — Revision History left blank; please fill it in:\n')
                            + priorDocs.slice(0, 5).map(function (d) { return '- ' + d.title + (d.at ? ' (' + d.at + ')' : ''); }).join('\n')
                        : '\n\n📑 ' + window._t('이전 승인원이 없어 Revision History를 최초등록으로 채웠습니다 (Rev.No 00 / Page ALL).',
                                                 'No prior approval doc — Revision History set to first registration.'))
                    + '\n\n' + window._t('**임시저장만** 합니다 — 검토 후 직접 [결재요청]을 눌러주세요.',
                                          'Saved as a draft only — review and press [결재요청] yourself.');
                window._ganttQaShowConfirmButtons(preview, [
                    { label: '✅ ' + window._t('임시저장', 'Save draft'), value: '그룹웨어 기안 임시저장 확정' },
                    { label: window._t('취소', 'Cancel'), value: '그룹웨어 기안 취소' }
                ]);
            } catch (e) {
                window._ganttQaHistory.pop();
                window._ganttQaHistory.push({ role: 'ai', text: '⚠️ ' + (e && e.message ? e.message : e) });
            }
            window._renderGanttQaMessages(); input.focus(); return;
        }
        if (/^그룹웨어 기안 취소/.test(question.trim())) {
            window._gwPendingDraft = null;
            if (!_skipUserHistoryPush) { window._ganttQaHistory.push({ role: 'user', text: question }); input.value = ''; }
            window._ganttQaHistory.push({ role: 'ai', text: window._t('기안 작성을 취소했습니다.', 'Draft cancelled.') });
            window._renderGanttQaMessages(); input.focus(); return;
        }

        const approvalDraft = window._ganttQaExtractApprovalUpdate ? window._ganttQaExtractApprovalUpdate(question) : null;
        if (approvalDraft) {
            window._ganttQaHistory.push({ role: 'user', text: question });
            input.value = '';

            const missing = [];
            if (!approvalDraft.format) missing.push('format');
            if (!approvalDraft.writer) missing.push('writer');
            if (!approvalDraft.leader) missing.push('leader');
            if (approvalDraft.isPre === undefined) missing.push('isPre');

            if (missing.length) {
                // 🔄 [2026-09-29 개선 v3] 품목별 행 테이블 폼으로 수집. 제출 시 직접 API 호출.
                const matLabel = approvalDraft.materials.join(', ');
                const allFieldsFormId = 'apfall-' + Date.now();
                const perMaterialInit = {};
                (approvalDraft.materials || []).forEach(function(c) {
                    perMaterialInit[c] = { writer: '', leader: '', rev: '00', remark: '', format: 'docx', isPre: false, vendor: '' };
                });
                window._ganttQaApprovalAllFieldsForm = {
                    id: allFieldsFormId,
                    materials: approvalDraft.materials || [],
                    perMaterial: perMaterialInit,
                    fetched: null
                };
                const reply = window._t(
                    '📋 자재 "' + matLabel + '"의 승인원 표지를 만들 준비가 됐습니다. 아래 항목을 확인 후 "선택 완료"를 눌러주세요.',
                    '📋 Ready to generate the approval cover for "' + matLabel + '". Please fill in the fields below and click Confirm.'
                );
                window._ganttQaHistory.push({ role: 'ai', approvalAllFieldsFormId: allFieldsFormId, text: reply });
                window._renderGanttQaMessages();
                input.focus();
                return;
            }

            const _txMyToken = ++window._ganttQaOpToken;
            window._ganttQaOperationInFlight = true;
            window._ganttQaHistory.push({ role: 'ai', text: '⏳ ' + window._t('SAP에서 자재정보를 조회하는 중...', 'Looking up material info in SAP...'), pending: true });
            window._renderGanttQaMessages();
            let finalReply;
            try {
                let fetched = approvalDraft.fetched;
                if (!fetched) {
                    const fres = await window._withTimeout(
                        fetch('http://127.0.0.1:5000/sap-approval-fetch?materials=' + encodeURIComponent(approvalDraft.materials.join(','))),
                        Math.min(180000, 20000 + 8000 * approvalDraft.materials.length),
                        window._t('SAP 승인원 정보 조회 시간 초과', 'SAP approval info lookup timed out')
                    );
                    fetched = await fres.json();
                    approvalDraft.fetched = fetched;
                }
                if (window._ganttQaOpToken !== _txMyToken) { window._ganttQaHistory.pop(); window._ganttQaOperationInFlight = false; window._renderGanttQaMessages(); return; }
                if (!fetched.ok) {
                    finalReply = '⚠️ ' + window._t('SAP 조회 실패: ', 'SAP lookup failed: ') + (fetched.error || window._t('알 수 없는 오류', 'unknown error'));
                } else {
                    const failItems = (fetched.results || []).filter(function(r) { return !r.ok; });
                    const pendingIdx = window._ganttQaHistory.length - 1;
                    if (window._ganttQaHistory[pendingIdx]) {
                        window._ganttQaHistory[pendingIdx].text = '⏳ ' + window._t('표지 파일을 생성하는 중...', 'Generating cover files...');
                        window._renderGanttQaMessages();
                    }
                    const gres = await window._withTimeout(
                        fetch('http://127.0.0.1:5000/sap-approval-generate', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({
                                results: fetched.results, format: approvalDraft.format,
                                writer: approvalDraft.writer, leader: approvalDraft.leader,
                                is_pre: approvalDraft.isPre, rev: approvalDraft.rev || '00',
                                remark: approvalDraft.remark || ''
                            })
                        }),
                        60000, window._t('승인원 표지 생성 시간 초과', 'Approval cover generation timed out')
                    );
                    if (window._ganttQaOpToken !== _txMyToken) { window._ganttQaHistory.pop(); window._ganttQaOperationInFlight = false; window._renderGanttQaMessages(); return; }
                    const gdata = await gres.json();
                    if (gdata.ok) {
                        finalReply = '📜 ' + (gdata.message || window._t('승인원 표지가 생성되었습니다.', 'Approval cover generated.'));
                        if (failItems.length) {
                            finalReply += '\n\n' + window._t('⚠️ 조회 실패해서 제외된 자재: ', '⚠️ Materials excluded due to lookup failure: ')
                                + failItems.map(function(f) { return f.code + (f.err ? '(' + f.err + ')' : ''); }).join(', ');
                        }
                    } else {
                        finalReply = '⚠️ ' + window._t('표지 생성 실패: ', 'Failed to generate cover: ') + (gdata.error || window._t('알 수 없는 오류', 'unknown error'));
                    }
                }
            } catch (e) {
                finalReply = '⚠️ ' + window._t('승인원 표지 생성 중 오류: ', 'Error while generating the approval cover: ') + (e && e.message ? e.message : String(e));
            }
            window._ganttQaOperationInFlight = false;
            window._ganttQaHistory.pop();
            window._ganttQaHistory.push({ role: 'ai', text: finalReply });
            window._ganttQaApprovalDraft = null; // 성공/실패 무관하게 완료 후 초기화 — 다음 요청은 새로 시작
            window._renderGanttQaMessages();
            input.focus();
            return;
        }

        // 🤔 [2026-09-15 신규, 사용자 요청] SAP 문서 "출력" 모호성 해소 — 아래 배치 다운로드/단일
        //    열기/문서 목록 판정들보다 먼저 체크해야 함(승인원 표지와 같은 이유: 트리거 단어 없는
        //    후속 답변이 엉뚱하게 일반 AI 질문으로 새어나가면 안 됨). sapDocQuestion은 실제로
        //    아래 세 판정 함수에 넘길 "유효 질문" — 애매해서 되묻는 중이면 사람의 짧은 답("저장
        //    해줘"/"목록만 보여줘"/"P01")만으로는 저 판정 함수들이 인식 못 하므로, 기억해둔
        //    자재번호를 다시 붙여서 합성한다(각 판정 함수가 요구하는 "열어/저장/문서" 등 동사가
        //    포함되도록 합성 문구를 고름 — 예: 단일 자재 저장 의도는 실제로는 open_document가
        //    다운로드+열기를 같이 하므로 "열어줘"로 합성).
        let sapDocQuestion = question;
        // [2026-12-14 실측] "전자결재 문서(…docId 224314) 결재선" 이 SAP 자재 224314 문서 목록 조회로 샜다 — 결재·기안·그룹웨어 문서 질문은 SAP 문서 처리기 전부 건너뛴다
        if (/전자결재|결재선|결재\s*문서|기안|그룹웨어|상신|docId/i.test(question)) sapDocQuestion = '';
        if (window._ganttQaSapDocClarify) {
            const clarify = window._ganttQaSapDocClarify;
            const replyText = question.trim();
            if (clarify.stage === 'action') {
                // 💡 [2026-09-16] 클릭형 확인 버튼(위 window._ganttQaShowConfirmButtons)이 영문
                // 모드에서는 "save"/"show list"처럼 영문 문구를 그대로 사용자 메시지로 보내므로,
                // 원래 한국어 키워드만 인식하던 이 정규식이 영문 버튼 클릭에도 반응하도록 확장함
                // (기존엔 영문 사용자가 자유 텍스트로 "save"라고 타이핑해도 애초에 인식이 안 되던
                // 잠재 버그였는데, 버튼이 생기면서 이 경로를 훨씬 더 자주 타게 돼 같이 고침).
                const wantsSave = /(저장|다운로드|save|download)/i.test(replyText);
                const wantsList = /(목록|보여|출력|list|show)/i.test(replyText);
                if (wantsSave && !wantsList) {
                    if (clarify.materials.length >= 2) {
                        sapDocQuestion = clarify.materials.join(',') + ' 문서 저장해줘';
                        window._ganttQaSapDocClarify = null;
                    } else {
                        window._ganttQaHistory.push({ role: 'user', text: question });
                        input.value = '';
                        clarify.stage = 'docType';
                        window._ganttQaHistory.push({ role: 'ai', text: window._t(
                            `📜 어떤 문서 타입을 저장할까요? (예: P01) — 어떤 문서가 있는지 먼저 보고 싶으시면 "목록"이라고 말씀해주세요.`,
                            `📜 Which document type would you like to save? (e.g. P01) — If you'd like to see what's available first, just say "list".`
                        )});
                        window._renderGanttQaMessages();
                        input.focus();
                        return;
                    }
                } else if (wantsList) {
                    sapDocQuestion = clarify.materials[0] + ' 문서 목록 보여줘';
                    window._ganttQaSapDocClarify = null;
                } else {
                    // 답을 못 알아들었거나 완전히 다른 얘기로 넘어감 — 조용히 해제하고 평소처럼 처리
                    // (원본 question 그대로, sapDocQuestion도 원본 유지).
                    window._ganttQaSapDocClarify = null;
                }
            } else if (clarify.stage === 'docType') {
                const wantsList2 = /(목록|보여)/.test(replyText);
                if (wantsList2) {
                    sapDocQuestion = clarify.materials[0] + ' 문서 목록 보여줘';
                    window._ganttQaSapDocClarify = null;
                } else {
                    const dt = window._ganttQaExtractSapDocTypeCode(replyText);
                    if (dt) {
                        sapDocQuestion = clarify.materials[0] + ' ' + dt + ' 문서 열어줘';
                        window._ganttQaSapDocClarify = null;
                    } else {
                        window._ganttQaHistory.push({ role: 'user', text: question });
                        input.value = '';
                        window._ganttQaHistory.push({ role: 'ai', text: window._t(
                            `📜 문서 타입을 못 알아들었어요 — "P01"처럼 알파벳+숫자 형식으로 다시 말씀해주시거나 "목록"이라고 해주세요.`,
                            `📜 I couldn't recognize that document type — please reply with a format like "P01", or say "list".`
                        )});
                        window._renderGanttQaMessages();
                        input.focus();
                        return;
                    }
                }
            }
        } else {
            const ambiguousMats = window._ganttQaExtractSapDocAmbiguous ? window._ganttQaExtractSapDocAmbiguous(question) : null;
            if (ambiguousMats) {
                window._ganttQaHistory.push({ role: 'user', text: question });
                input.value = '';
                window._ganttQaSapDocClarify = { materials: ambiguousMats, stage: 'action' };
                const matLabel = ambiguousMats.join(', ');
                window._ganttQaShowConfirmButtons(
                    window._t(`📜 자재 "${matLabel}"의 문서, 어떻게 도와드릴까요?`, `📜 What would you like me to do with the document(s) for material "${matLabel}"?`),
                    [
                        { label: window._t('💾 저장(다운로드)', '💾 Save (download)'), value: window._t('저장해줘', 'save'), style: 'confirm' },
                        { label: window._t('📋 목록만 보기', '📋 Show list only'), value: window._t('목록 보여줘', 'show list'), style: 'neutral' }
                    ]
                );
                window._renderGanttQaMessages();
                input.focus();
                return;
            }
        }

        // 📐 [2026-09-15 신규, 사용자 요청] "SAP에서 502572 BOM 열어줘" — 조회 전에 Explosion
        //    type/Show price/Location Information 옵션을 반드시 먼저 물어보고, 복수(ZPP038)/
        //    단일(ZPP033) 트랜잭션도 "복수/다중" vs "단일/단수" 워딩으로 판정(애매하면 되물음)한
        //    뒤에만 실제 조회를 실행한다 — 실제 ZPP038 초기화면 캡처(Explosion type/Option을
        //    빨간 박스로 표시)를 보여주며 요청. 반드시 사용처(역전개)/배치 다운로드/문서 열기
        //    판정보다 먼저 체크해야 함(트리거 단어 없는 옵션 답변이 다른 로컬 명령으로 새면 안
        //    되고, 무엇보다 "옵션을 안 물어보고 그냥 조회부터 실행"하는 사고를 막아야 하므로 —
        //    아래 2000행대의 _questionMentionsSapIntent 게이트/_aiFetchSapContext의 bomMatch
        //    분기가 실행되기 전에 여기서 먼저 가로채야 한다). 옵션이 다 모이면(같은 메시지에
        //    이미 다 있으면 즉시, 아니면 되물어서) window._ganttQaBomResolvedOptions에 1회성으로
        //    남겨두고 question을 원래 질문으로 되돌려 아래 정상 흐름(로컬명령/AI 호출)이 그대로
        //    이어지게 한다("승인원 표지"처럼 완전히 새 fetch/응답 로직을 만들지 않고, 이미 있는
        //    BOM 자동조회+AI 응답 경로를 재사용하기 위함).
        // 🐛 [2026-09-22 신규, 사용자 요청 "BOM 조회도 AI 없이 처리되게"] BOM 옵션이 이번 턴에
        //    막 해결됐는지(=아래 두 분기 중 하나에서 window._ganttQaBomResolvedOptions가 채워졌는지)
        //    표시해두는 플래그 — 엑셀 내보내기 로컬 명령(아래) 바로 다음, API 키가 필요한 일반
        //    AI 흐름이 시작되기 전에 이 플래그를 보고 AI 호출 없이 바로 표로 보여준다.
        let _bomLookupReady = false;
        if (window._ganttQaBomDraft) {
            const bd = window._ganttQaBomDraft;
            const replyText = question.trim();
            if (bd.stage === 'tcode') {
                if (/(복수|다중|multi)/i.test(replyText)) bd.useSingleTcode = false;
                else if (/(단일|single)/i.test(replyText)) bd.useSingleTcode = true;
                else {
                    window._ganttQaHistory.push({ role: 'user', text: question });
                    input.value = '';
                    window._ganttQaHistory.push({ role: 'ai', text: window._t(
                        '"단일" 또는 "복수"로 답해주세요.', 'Please reply "single" or "multiple".'
                    )});
                    window._renderGanttQaMessages();
                    input.focus();
                    return;
                }
                bd.stage = 'options';
                window._ganttQaHistory.push({ role: 'user', text: question });
                input.value = '';
                window._ganttQaShowBomOptionsDropdown(bd.materials, bd.useSingleTcode);
                window._renderGanttQaMessages();
                input.focus();
                return;
            }
            if (bd.stage === 'options') {
                const parsed = window._ganttQaParseBomOptionReply(replyText);
                if (parsed.explosion !== undefined) bd.explosion = parsed.explosion;
                if (parsed.showPrice !== undefined) bd.showPrice = parsed.showPrice;
                if (parsed.showLocation !== undefined) bd.showLocation = parsed.showLocation;
                if (parsed.layout !== undefined) bd.layout = parsed.layout;
                if (parsed.exchangeRate !== undefined) bd.exchangeRate = parsed.exchangeRate;
                if (bd.explosion === undefined) bd.explosion = 'single';
                if (bd.showPrice === undefined) bd.showPrice = false;
                if (bd.showLocation === undefined) bd.showLocation = false;
                // 🆕 레이아웃을 안 고르면 기본값 유지 — ZPP033(단일)은 '/STD_MC', ZPP038(복수)은 그 카탈로그에
                // /STD_MC가 없으므로 빈 값(=적용 시도 안 함, SAP 화면 기본값 /표준품BOM 그대로)
                if (bd.layout === undefined) bd.layout = (bd.useSingleTcode === false) ? '' : '/STD_MC';

                window._ganttQaHistory.push({ role: 'user', text: question });
                input.value = '';
                window._ganttQaBomResolvedOptions = {
                    materialsKey: bd.materials.slice().sort().join(','),
                    useSingleTcode: bd.useSingleTcode, explosion: bd.explosion,
                    showPrice: bd.showPrice, showLocation: bd.showLocation, layout: bd.layout,
                    exchangeRate: bd.exchangeRate || 0
                };
                window._lastBomOptions = Object.assign({}, window._ganttQaBomResolvedOptions); // "다시 열어줘" 재조회용
                question = bd.originalQuestion; // 원래 질문으로 되돌려 정상 흐름 재개
                sapDocQuestion = question;
                _skipUserHistoryPush = true; // 원래 질문은 draft 시작 시점에 이미 한 번 히스토리에 들어갔음
                window._ganttQaBomDraft = null;
                _bomLookupReady = true;
                // return하지 않고 아래로 계속 진행(정상 로컬명령/AI 흐름 재개)
            }
        } else {
            // 📐🚫🤖 [2026-09-29] _lastBomData가 있고 질문의 자재번호가 전부 캐시에 들어있으면
            //    SAP 재조회 없이 아래 BOM 메모리 로컬 명령이 처리한다 — 이 guard 없으면
            //    "303409 BOM만 정리해줘"처럼 캐시된 데이터를 재사용하려는 요청도 새 SAP 조회
            //    옵션 드롭다운이 먼저 가로채는 문제가 발생한다("AI와 하드코딩 경계" 이슈).
            const _hasDasi = /다시|새로|재조회/.test(question);
            const _bTrigNums = /bom/i.test(question) ? (question.match(/\b\d{5,8}\b/g) || []) : [];
            const _bCacheNums = window._lastBomData && window._lastBomData.matNums;
            const _bAllCached = !_hasDasi && _bTrigNums.length > 0 && _bCacheNums && _bCacheNums.length > 0 &&
                _bTrigNums.every(function(n) { return _bCacheNums.indexOf(n) !== -1; });
            // "다시" 재조회: 이전 옵션이 있으면 드롭다운 없이 바로 진행
            if (_hasDasi && window._lastBomOptions && _bTrigNums.length > 0) {
                window._ganttQaBomResolvedOptions = Object.assign({}, window._lastBomOptions);
            }
            // 🧩 [2026-12-12 실측] "502541 BOM 에서 커넥터 몇 종류" 가 SAP BOM 조회 옵션 고르기로 갔다 — 부품 종류를 묻고 '다시/새로/SAP' 이 없으면 저장된 BOM 찾기(도구 루프)로 넘긴다
            const _bomPartAsk = !_hasDasi && !/sap|전개|조회해/i.test(question) && Object.keys(window.QA_BOM_WORD_ALIASES || {}).some(function (k) { return question.indexOf(k) >= 0; }) && /몇|종류|뭐|어떤|찾아|있어|제조사|단가|목록/.test(question);
            const bomTrig = _bomPartAsk ? null : window._ganttQaExtractBomTrigger(question); // [2026-10-02] _bAllCached 조건 제거 — 같은 자재 재조회 허용
            if (bomTrig) {
                let useSingleTcode; // undefined = 자재 개수로 자동 결정
                if (/(복수|다중)/.test(question)) useSingleTcode = false;
                else if (/(단일|단수)/.test(question)) useSingleTcode = true;

                if (useSingleTcode === true && bomTrig.materials.length >= 2) {
                    window._ganttQaHistory.push({ role: 'user', text: question });
                    input.value = '';
                    window._ganttQaBomDraft = { materials: bomTrig.materials, originalQuestion: question, stage: 'tcode' };
                    window._ganttQaShowBomTcodeDropdown(bomTrig.materials.length);
                    window._renderGanttQaMessages();
                    input.focus();
                    return;
                }
                if (useSingleTcode === undefined) useSingleTcode = bomTrig.materials.length <= 1;

                const inlineOpts = window._ganttQaParseBomOptionReply(question);
                const _bomMKey0 = bomTrig.materials.slice().sort().join(',');
                const _reuseOpts = window._ganttQaBomResolvedOptions && window._ganttQaBomResolvedOptions.materialsKey === _bomMKey0;
                if (!_reuseOpts && (inlineOpts.explosion === undefined || inlineOpts.showPrice === undefined || inlineOpts.showLocation === undefined)) {
                    window._ganttQaHistory.push({ role: 'user', text: question });
                    input.value = '';
                    window._ganttQaBomDraft = {
                        materials: bomTrig.materials, originalQuestion: question, useSingleTcode: useSingleTcode,
                        explosion: inlineOpts.explosion, showPrice: inlineOpts.showPrice, showLocation: inlineOpts.showLocation,
                        stage: 'options'
                    };
                    window._ganttQaShowBomOptionsDropdown(bomTrig.materials, useSingleTcode);
                    window._renderGanttQaMessages();
                    input.focus();
                    return;
                }
                if (!_reuseOpts) {
                    // 옵션이 한 메시지에 전부 이미 있음 — 되묻지 않고 바로 진행. 레이아웃은
                    // 이 판정에서 제외된 선택 항목이라 안 왔으면 조용히 기본값.
                    window._ganttQaBomResolvedOptions = {
                        materialsKey: _bomMKey0,
                        useSingleTcode: useSingleTcode, explosion: inlineOpts.explosion,
                        showPrice: inlineOpts.showPrice, showLocation: inlineOpts.showLocation,
                        layout: inlineOpts.layout || (useSingleTcode === false ? '' : '/STD_MC'), exchangeRate: inlineOpts.exchangeRate || 0
                    };
                    window._lastBomOptions = Object.assign({}, window._ganttQaBomResolvedOptions); // "다시" 재조회용
                }
                _bomLookupReady = true;
                // question은 그대로 두고 아래 정상 흐름(로컬명령/AI 호출)으로 계속 진행 — return 없음
            }
        }

        // 🔍 [2026-09-16 신규] "*01+01*500*로 조회된 아이템 승인원 다운로드해줘" — 와일드카드
        //    패턴(*가 포함된 토큰)이 있으면 자재번호를 직접 나열하는 아래 배치 다운로드 판정보다
        //    먼저 체크한다(패턴 자체가 이미 자재번호 목록과는 성격이 다른, 훨씬 더 구체적인
        //    신호라 순서 문제로 다른 핸들러와 충돌할 일은 적지만, 이 프로젝트의 기존 관례대로
        //    "더 구체적인 요청을 먼저 확인"하는 순서를 지킨다).
        const sapPatternReq = window._ganttQaExtractSapPatternDownloadRequest ? window._ganttQaExtractSapPatternDownloadRequest(sapDocQuestion) : null;
        if (sapPatternReq) {
            window._ganttQaHistory.push({ role: 'user', text: question });
            window._ganttQaHistory.push({
                role: 'ai',
                text: '⏳ ' + window._t(
                    `SAP에서 "${sapPatternReq.pattern}" 패턴으로 자재를 조회한 뒤 "${sapPatternReq.docType}" 문서를 일괄 다운로드하는 중... (시간이 걸릴 수 있습니다)`,
                    `Searching SAP for materials matching "${sapPatternReq.pattern}" and batch-downloading "${sapPatternReq.docType}" documents... (this may take a while)`
                ),
                pending: true
            });
            input.value = '';
            window._renderGanttQaMessages();
            let sapPatternReply, sapPatternRaw = false;
            // ⏳ [2026-11-09] 패턴 경로도 매치 건수를 모른 채 고정 240초였다 — 많이 맞으면
            //    중간에 죽고 아무것도 못 돌려줬다. 백엔드가 "조회 1회 + 청크 다운로드"로
            //    바뀌었으니 진행 폴링·건수 비례 상한·부분 결과 렌더를 배치와 똑같이 쓴다.
            const _patPendingIdx = window._ganttQaHistory.length - 1;
            const _stopPatWatch = window._sapDocBatchWatch(function (pg) {
                const h = window._ganttQaHistory[_patPendingIdx];
                if (!h || !h.pending || !pg || !pg.total) return;
                h.text = '⏳ ' + window._sapDocBatchPendingText(pg.total, sapPatternReq.docType, pg);
                window._renderGanttQaMessages();
            });
            try {
                const url = 'http://127.0.0.1:5000/sap-download-documents-by-pattern?pattern='
                    + encodeURIComponent(sapPatternReq.pattern)
                    + '&type=' + encodeURIComponent(sapPatternReq.docType);
                const res = await window._withTimeout(
                    fetch(url), window._sapDocBatchTimeoutMs(200),
                    window._t('SAP 패턴 검색 + 문서 일괄 다운로드 시간 초과', 'SAP pattern search + batch document download timed out')
                );
                const data = await res.json();
                if (data.ok && (data.placed || data.done)) {
                    sapPatternReply = window._sapDocBatchReplyHtml(data);
                    sapPatternRaw = true;
                } else if (data.ok) {
                    sapPatternReply = '📥 ' + (data.message || window._t('패턴 검색 + 일괄 다운로드가 완료됐습니다.', 'Pattern search + batch download completed.'));
                } else {
                    sapPatternReply = '⚠️ ' + window._t('SAP 패턴 검색/다운로드 실패: ', 'Failed to search/download by pattern in SAP: ') + (data.error || window._t('알 수 없는 오류', 'unknown error'));
                }
            } catch (e) {
                sapPatternReply = '⚠️ ' + window._t('SAP 패턴 검색/다운로드 실패: ', 'Failed to search/download by pattern in SAP: ') + (e && e.message ? e.message : e);
            } finally {
                _stopPatWatch();
            }
            window._ganttQaHistory.pop();
            window._ganttQaHistory.push({ role: 'ai', text: sapPatternReply, rawHtml: sapPatternRaw });
            window._renderGanttQaMessages();
            input.focus();
            return;
        }

        // 💡 [2026-09-16 신규, 사용자 요청] 와일드카드 "*"를 빼먹고 패턴 검색을 시도한 것으로
        //    보이면(위 _ganttQaExtractSapPatternDownloadHint) 조용히 다른 로컬 명령/일반
        //    AI 대화로 새어나가게 두지 않고, "*"를 넣어 다시 물어달라는 사용법 안내를 예시와
        //    함께 즉시 보여준다 — AI 호출 없는 순수 로컬 명령이라 지연이 없다.
        if (window._ganttQaExtractSapPatternDownloadHint && window._ganttQaExtractSapPatternDownloadHint(sapDocQuestion)) {
            window._ganttQaHistory.push({ role: 'user', text: question });
            window._ganttQaHistory.push({
                role: 'ai',
                text: window._t(
                    '자재내역 패턴으로 조회하려면 와일드카드 "*"를 포함해서 말씀해주세요.\n예: "*01+01*150*로 조회된 아이템 승인원 다운로드해줘"',
                    'To search by a description pattern, please include the wildcard "*".\nExample: "download the approval doc for items matching *01+01*150*"'
                )
            });
            input.value = '';
            window._renderGanttQaMessages();
            input.focus();
            return;
        }

        // 📦 [2026-09-16 신규, 사용자 요청] "123456 품목 내역 보여줘"류 — 자재번호(들)의
        //    품목(자재내역, ≤40자)/품목2(40자 초과 연속분) 둘 다 항상 같이 보여준다("품목 내역
        //    조회하면 기본적으로 2개 품목 모두 출력해줘"). "문서"/"파일" 키워드를 요구하는
        //    문서열기/목록/배치다운로드 판정들과 겹칠 일이 없어 그 판정들보다 먼저 체크해도
        //    안전 — 자재번호 앵커 + "품목/자재"+"내역/정보/설명" 조합이라 오탐 위험도 낮음.
        const sapMaterialInfoReq = window._ganttQaExtractMaterialInfoRequest ? window._ganttQaExtractMaterialInfoRequest(sapDocQuestion) : null;
        if (sapMaterialInfoReq) {
            // 🐛 [2026-09-23 실사용 버그수정, 사용자 지적 "MM03=단수, ZMM009=복수 사용하면 되는데
            // (기본으로 ZMM009 써도 됨), 자재 22개를 MM03로 순회하느라 너무 오래 걸림"] 항상
            // 빠른 ZMM009부터 먼저 조회한다. 품목2를 요청 안 했으면 그걸로 끝 — 품목2를
            // 요청했는데 이번 응답에 ZTEXT(자재내역2) 컬럼이 실제로 있으면(그 SAP 계정의
            // ZMM009 레이아웃에 이미 추가돼 있으면) 그걸로 끝, **없을 때만** 느린
            // fetch_approval_info(자재마다 MM03 진입 → "추가 데이터"→tabpZU05 장문 텍스트
            // 읽기)로 폴백한다 — 위 _ganttQaParseZmm009DescriptionMap 선언부 주석 참고
            // (ZTEXT는 컬럼 자체가 없는 게 아니라 기본 레이아웃엔 숨겨진 컬럼이었을 뿐이라,
            // 그 계정이 레이아웃에 "자재내역2(KO)"를 추가+저장해두면 이후 조회는 항상 빠른
            // 경로로 끝난다). 느린 경로는 "그만"/"중단해줘"로 도중에 멈출 수 있다(위 🛑 SAP
            // 중단 로컬 명령 참고).
            const _matInfoMaterials = sapMaterialInfoReq.materials;
            // [2026-10-13, 사용자 정정] 내역2가 없는 곳에서 일부러 MM03을 더 돌려 가져오지는 않는다 — "품목2/내역2"를 말했을 때만 느린 MM03 폴백.
            // 대신 ZMM009 결과에 ZTEXT(자재내역2)가 **이미 있으면** 요청 여부와 무관하게 같이 보여준다(아래 hasZtext 분기).
            const _matInfoWantsSub = sapMaterialInfoReq.wantsSub;
            window._ganttQaHistory.push({ role: 'user', text: question });
            if (window._ganttQaRecordQuestionFreq) window._ganttQaRecordQuestionFreq(question); // "자주 쓰는 질문" 저장 버그(2026-09-23) — 이 블록도 누락돼 있었음
            const _matInfoPendingMsg = {
                role: 'ai',
                text: '⏳ ' + window._t(`SAP에서 자재 ${_matInfoMaterials.length}개의 품목 내역을 조회하는 중...`, `Looking up item description(s) for ${_matInfoMaterials.length} material(s) in SAP...`),
                pending: true
            };
            window._ganttQaHistory.push(_matInfoPendingMsg);
            input.value = '';
            window._renderGanttQaMessages();
            let materialInfoReply;
            try {
                const zUrl = 'http://127.0.0.1:5000/sap-zmm009?material=' + encodeURIComponent(_matInfoMaterials.join(','));
                const zTimeoutMs = Math.min(150000, 30000 + 15000 * _matInfoMaterials.length);
                const zRes = await window._withTimeout(fetch(zUrl), zTimeoutMs, window._t('SAP 품목 내역 조회 시간 초과', 'Looking up SAP item description(s) timed out'));
                const zData = await zRes.json();
                if (!zData.ok) {
                    materialInfoReply = '⚠️ ' + window._t('품목 내역 조회 실패: ', 'Failed to look up item description(s): ') + (zData.error || window._t('알 수 없는 오류', 'unknown error'));
                } else {
                    const parsed = _ganttQaParseZmm009DescriptionMap(zData.text);
                    if (!_matInfoWantsSub || parsed.hasZtext) {
                        // 빠른 경로로 끝 — 품목2 요청이 없었거나, 있었는데 마침 이 계정 레이아웃에 ZTEXT가 있었음.
                        const lines = _matInfoMaterials.map(function(code) {
                            const row = parsed.map[code];
                            if (!row) return `📦 ${code}\n⚠️ ` + window._t('조회 결과에서 못 찾음(자재번호를 확인해주세요)', 'Not found in the result (check the material number)');
                            const desc = row.maktx || window._t('(없음)', '(none)');
                            if (!_matInfoWantsSub && !parsed.hasZtext) return `📦 ${code}\t${desc}\n` + window._t('품목: ', 'Item: ') + desc;
                            const sub = row.ztext || window._t('(없음)', '(none)');
                            const combinedDesc = row.ztext ? (desc.replace(/=$/, '') + row.ztext) : desc;
                            return `📦 ${code}\t${combinedDesc}\n` + window._t('품목: ', 'Item: ') + desc + '\n' + window._t('품목2: ', 'Item2: ') + sub;
                        });
                        materialInfoReply = lines.join('\n\n');
                        // 🧾 [2026-12-07 실측] "502382 자재 정보 알려줘" 가 내역 한 줄만 답했다 — 같은 ZMM009 행에
                        //    자재그룹·상태·표준가·담당 등이 이미 있다(추가 조회 0). '정보' 라고 물었고 내역만 묻는 말이
                        //    아니면 주요 칸을 덧붙인다. 칸 목록은 데이터(SAP_MATINFO_KEYS, js/32).
                        if (/정보/.test(question) && !/(내역|설명|품목\s*2)/.test(question) && _matInfoMaterials.length <= 5) {
                            const _mi = window._ganttQaZmm009Rows ? window._ganttQaZmm009Rows(zData.text) : {};
                            const _keys = window.SAP_MATINFO_KEYS || [];
                            materialInfoReply = _matInfoMaterials.map(function (code, i) {
                                const r = _mi[code];
                                if (!r) return lines[i];
                                const extra = _keys.map(function (kv) {
                                    const k = kv[0];
                                    if (k === 'STPRS1') {
                                        if (!r.STPRS1) return '';
                                        const pe = parseFloat(String(r.PEINH1 || '1').replace(/,/g, '')) || 1;
                                        return window._t('표준가: ', 'Standard price: ') + r.STPRS1 + ' KRW / ' + pe + ' ' + (r.MEINS || '');
                                    }
                                    return r[k] ? kv[1] + ': ' + r[k] : '';
                                }).filter(Boolean);
                                return lines[i] + (extra.length ? '\n' + extra.join('\n') : '');
                            }).join('\n\n');
                        }
                    } else {
                        // 품목2를 물어봤는데 이 계정 ZMM009 레이아웃엔 "자재내역2(KO)" 컬럼이 없음 — 느린 MM03 경로로 폴백.
                        _matInfoPendingMsg.text = '⏳ ' + window._t(
                            'SAP ZMM009 화면에 "자재내역2(KO)" 열이 아직 없어서, 자재마다 MM03을 순회합니다 — 오래 걸리면 "그만"이라고 말씀하시면 중단됩니다...',
                            'The ZMM009 layout doesn\'t have the "Item2" column yet, so visiting MM03 per material — say "stop" if this takes too long...'
                        );
                        window._renderGanttQaMessages();
                        const url = 'http://127.0.0.1:5000/sap-approval-fetch?materials=' + encodeURIComponent(_matInfoMaterials.join(','));
                        const timeoutMs = Math.min(200000, 30000 + 10000 * _matInfoMaterials.length);
                        const res = await window._withTimeout(fetch(url), timeoutMs, window._t('SAP 품목 내역 조회 시간 초과', 'Looking up SAP item description(s) timed out'));
                        const data = await res.json();
                        if (data.ok && Array.isArray(data.results)) {
                            const lines = data.results.map(function(r) {
                                if (!r.ok) {
                                    return `📦 ${r.code}\n⚠️ ` + window._t('조회 실패: ', 'Lookup failed: ') + (r.err || window._t('알 수 없는 오류', 'unknown error'));
                                }
                                const desc = r.desc || window._t('(없음)', '(none)');
                                const subRaw = (r.sub || '').trim();
                                const sub = subRaw || window._t('(없음)', '(none)');
                                // 🆕 [2026-09-17 신규, 사용자 요청] 품목+품목2를 합친 전체 내역도 같이
                                // 보여주되, 자재번호와 그 내역 사이를 탭(TAB) 문자로 구분한다("6자리 숫자와
                                // 내역 사이에 tab key 넣어서 합친 것도 보여줘") — 엑셀에 그대로 붙여넣으면
                                // 자재번호/내역이 자동으로 별도 열에 들어가게 하려는 용도. desc는 SAP 원본이
                                // 40자에서 끊길 때 끝을 "="로 표시하는 관례가 있는데(예: "...USB="), 이건
                                // 실제 내용이 아니라 SAP 자체의 연속 표시 문자이므로 품목2가 실제로 있을
                                // 때만(=진짜로 이어지는 내용이 있을 때만) 그 끝 "="를 떼고 이어붙인다 —
                                // 사용자가 직접 준 예시 2건(133025/133026, 둘 다 desc가 "="로 끝나는 경우)
                                // 으로 정확히 검증함.
                                const combinedDesc = subRaw ? (desc.replace(/=$/, '') + subRaw) : desc;
                                return `📦 ${r.code}\t${combinedDesc}\n` + window._t('품목: ', 'Item: ') + desc + '\n' + window._t('품목2: ', 'Item2: ') + sub;
                            });
                            materialInfoReply = lines.join('\n\n') + '\n\n💡 ' + window._t(
                                'SAP ZMM009 화면에서 "자재내역2(KO)" 열을 레이아웃에 추가하고 저장해두면, 다음부터는 이 조회도 훨씬 빨라집니다.',
                                'Adding the "Item2" column to your ZMM009 layout in SAP (and saving it) will make this lookup much faster next time.'
                            );
                        } else {
                            materialInfoReply = '⚠️ ' + window._t('품목 내역 조회 실패: ', 'Failed to look up item description(s): ') + (data.error || window._t('알 수 없는 오류', 'unknown error'));
                        }
                    }
                }
            } catch (e) {
                materialInfoReply = '⚠️ ' + window._t('품목 내역 조회 실패: ', 'Failed to look up item description(s): ') + (e && e.message ? e.message : e);
            }
            window._ganttQaHistory.pop();
            window._ganttQaHistory.push({ role: 'ai', text: materialInfoReply });
            window._renderGanttQaMessages();
            input.focus();
            return;
        }

        // 📋 [2026-10-01 신규] "501362 P02 문서번호 확인해줘" / "P02 문서 없는 코드 알려줘"
        //    ZDMSR004를 실행해 결과 그리드를 읽되 다운로드 버튼은 누르지 않는다.
        //    batch download 핸들러보다 먼저 체크: "확인/조회" 의도는 다운로드 의도가 아님.
        const sapDmsLookupReq = window._ganttQaExtractSapDmsLookupRequest ? window._ganttQaExtractSapDmsLookupRequest(sapDocQuestion) : null;
        if (sapDmsLookupReq) {
            window._ganttQaHistory.push({ role: 'user', text: question });
            window._ganttQaHistory.push({
                role: 'ai',
                text: '⏳ ' + window._t(
                    `SAP에서 자재 ${sapDmsLookupReq.materials.length}개의 "${sapDmsLookupReq.docType}" 문서번호를 조회하는 중...`,
                    `Looking up "${sapDmsLookupReq.docType}" document numbers for ${sapDmsLookupReq.materials.length} materials in SAP...`
                ),
                pending: true
            });
            input.value = '';
            window._renderGanttQaMessages();
            let sapDmsLookupReply;
            try {
                const url = 'http://127.0.0.1:5000/sap-dms-lookup?materials='
                    + encodeURIComponent(sapDmsLookupReq.materials.join(','))
                    + '&type=' + encodeURIComponent(sapDmsLookupReq.docType);
                const timeoutMs = Math.min(300000, 60000 + 8000 * sapDmsLookupReq.materials.length);
                const res = await window._withTimeout(
                    fetch(url), timeoutMs,
                    window._t('SAP 문서 조회 시간 초과', 'SAP document lookup timed out')
                );
                const data = await res.json();
                if (data.ok) {
                    const hasCount = Object.keys(data.has_doc || {}).length;
                    const noCount = (data.no_doc || []).length;
                    // 결과를 인터랙티브 표로 변환
                    let rows = [];
                    Object.entries(data.has_doc || {}).forEach(function([mat, docs]) {
                        rows.push({ matnr: mat, has: true, doknr: docs.join(', ') });
                    });
                    (data.no_doc || []).forEach(function(mat) {
                        rows.push({ matnr: mat, has: false, doknr: '-' });
                    });
                    rows.sort(function(a, b) {
                        if (a.has !== b.has) return a.has ? -1 : 1;
                        return a.matnr < b.matnr ? -1 : 1;
                    });
                    const _dmsDocType = String(data.doc_type || sapDmsLookupReq.docType || '').replace(/['\\]/g, '');
                    let tbl = '<div style="font-size:12.5px; margin-bottom:4px;">'
                        + '📋 <b>' + data.doc_type + ' ' + window._t('문서 조회 결과', 'Document lookup result') + '</b>'
                        + ' — ' + window._t(`문서 있음: ${hasCount}건 / 없음: ${noCount}건`, `With doc: ${hasCount} / Without: ${noCount}`)
                        + '</div>';
                    tbl += '<div style="max-height:280px; overflow-y:auto; border:1px solid #ddd; border-radius:4px;">'
                        + '<table style="width:100%; border-collapse:collapse; font-size:12px;">'
                        + '<thead><tr style="background:#f0f4ff; position:sticky; top:0;">'
                        + '<th style="padding:4px 8px; border-bottom:1px solid #ccc; text-align:center;">' + window._t('자재번호', 'Material') + '</th>'
                        + '<th style="padding:4px 8px; border-bottom:1px solid #ccc; text-align:center;">' + window._t('문서', 'Doc') + '</th>'
                        + '<th style="padding:4px 8px; border-bottom:1px solid #ccc; text-align:center;">' + window._t('문서번호', 'Doc No.') + '</th>'
                        + '<th style="padding:4px 8px; border-bottom:1px solid #ccc; text-align:center; width:62px;">' + window._t('열기', 'Open') + '</th>'
                        + '</tr></thead><tbody>';
                    rows.forEach(function(r) {
                        const bg = r.has ? '' : 'background:#fff8f0;';
                        // 🐛 [2026-10-02] style 속성이 두 번 적혀 cursor:pointer가 적용되지 않던 것 — 하나로 합침
                        tbl += '<tr style="cursor:pointer; ' + bg + '" onclick="(function(){var el=document.getElementById(\'gantt-qa-input\');if(!el)return;el.value=\'' + r.matnr + ' \';el.focus();})()">'
                            + '<td style="padding:3px 8px; border-bottom:1px solid #eee; font-family:monospace;">' + r.matnr + '</td>'
                            + '<td style="padding:3px 8px; border-bottom:1px solid #eee; text-align:center;">' + (r.has ? '✅' : '❌') + '</td>'
                            + '<td style="padding:3px 8px; border-bottom:1px solid #eee; color:#555;">' + r.doknr + '</td>'
                            // 📂 [2026-10-02] 문서가 있는 행만 열기 버튼 — 없는 행은 열 게 없으므로 공백
                            + '<td style="padding:3px 4px; border-bottom:1px solid #eee; text-align:center;">'
                            + (r.has
                                ? '<button onclick="window._sapOpenDocFromLookup(\'' + r.matnr + '\',\'' + _dmsDocType + '\',event)" '
                                  + 'title="' + window._t('SAP에서 원본 파일 열기', 'Open original file in SAP') + '" '
                                  + 'style="font-size:11px; padding:2px 7px; border:1px solid #bbb; border-radius:4px; background:#f5f7fa; cursor:pointer;">📂</button>'
                                : '')
                            + '</td>'
                            + '</tr>';
                    });
                    tbl += '</tbody></table></div>';
                    sapDmsLookupReply = tbl;
                    window._ganttQaHistory.pop();
                    window._ganttQaHistory.push({ role: 'ai', text: sapDmsLookupReply, rawHtml: true });
                } else {
                    sapDmsLookupReply = '⚠️ ' + window._t('SAP 문서 조회 실패: ', 'SAP document lookup failed: ') + (data.error || window._t('알 수 없는 오류', 'unknown error'));
                    window._ganttQaHistory.pop();
                    window._ganttQaHistory.push({ role: 'ai', text: sapDmsLookupReply });
                }
            } catch (e) {
                sapDmsLookupReply = '⚠️ ' + window._t('SAP 문서 조회 실패: ', 'SAP document lookup failed: ') + (e && e.message ? e.message : e);
                window._ganttQaHistory.pop();
                window._ganttQaHistory.push({ role: 'ai', text: sapDmsLookupReply });
            }
            window._renderGanttQaMessages();
            input.focus();
            window._ganttQaRecordQuestionFreq(question);
            return;
        }

        // 📥 [2026-09-15 신규] "SAP에서 133012, 133010, 101831 문서 다운로드해줘"처럼 자재번호
        //    2개 이상 + 다운로드/저장 요청 — 아래 단일 문서 열기 판정 및 "엑셀로 내보내줘" 판정
        //    보다 먼저 체크해야 함(셋 다 "다운로드"/"엑셀" 같은 단어를 부분적으로 공유해서, 순서가
        //    바뀌면 자재번호가 여러 개 딸린 요청이 엉뚱한 핸들러(첫 번째 자재만 처리하는 단일 열기,
        //    또는 아직 조회한 게 없다는 엑셀 내보내기 실패 메시지)로 잘못 판정된다 — 실사용에서
        //    "128808,115518 품목 조회해서 엑셀 출력해주고 P1 문서 열어줘"가 엑셀 내보내기로
        //    잘못 가로채져 "아직 내보낼 SAP 데이터가 없습니다"만 뜨던 버그로 확인됨(2026-09-15).
        //    ZDMSR004("DMS 첨부파일 일괄 다운로드 프로그램")를 실행해 한 번에 C:\SAP_DMS\로
        //    다운로드한다.
        const sapBatchReq = window._ganttQaExtractSapBatchDownloadRequest ? window._ganttQaExtractSapBatchDownloadRequest(sapDocQuestion) : null;
        if (sapBatchReq) {
            window._ganttQaHistory.push({ role: 'user', text: question });
            // ⏳ [2026-11-09] 대기 말풍선을 진행 숫자로 갱신한다 — 200건이면 몇 분이 걸리고,
            //    그동안 아무 변화가 없으면 사람은 "멈췄다"고 본다(반복된 불만).
            const _batchCount = sapBatchReq.materials.length;
            window._ganttQaHistory.push({
                role: 'ai',
                text: '⏳ ' + window._sapDocBatchPendingText(_batchCount, sapBatchReq.docType, null),
                pending: true
            });
            const _batchPendingIdx = window._ganttQaHistory.length - 1;
            input.value = '';
            window._renderGanttQaMessages();
            let sapBatchReply;
            const _stopWatch = window._sapDocBatchWatch(function (pg) {
                const h = window._ganttQaHistory[_batchPendingIdx];
                if (!h || !h.pending) return;
                h.text = '⏳ ' + window._sapDocBatchPendingText(_batchCount, sapBatchReq.docType, pg);
                window._renderGanttQaMessages();
            });
            try {
                const url = 'http://127.0.0.1:5000/sap-download-documents-batch?materials='
                    + encodeURIComponent(sapBatchReq.materials.join(','))
                    + '&type=' + encodeURIComponent(sapBatchReq.docType);
                // ⏱ 건수에 비례한 상한(js/32 데이터) — 고정 300초가 200건을 늘 중간에 끊었다.
                const timeoutMs = window._sapDocBatchTimeoutMs(_batchCount);
                const res = await window._withTimeout(
                    fetch(url), timeoutMs,
                    window._t('SAP 문서 일괄 다운로드 시간 초과', 'Batch document download timed out')
                );
                const data = await res.json();
                if (data.ok) {
                    // 저장된 폴더/파일 정보 + 폴더 열기 버튼을 rawHtml로 표시
                    // 📂 [2026-11-09] 결과 렌더는 공용 헬퍼 하나로 — 부분 결과(`partial`)도
                    //    여기서 경고로 드러난다(패턴 경로가 같은 함수를 쓴다).
                    sapBatchReply = window._sapDocBatchReplyHtml(data);
                    window._ganttQaHistory.pop();
                    window._ganttQaHistory.push({ role: 'ai', text: sapBatchReply, rawHtml: true });
                } else {
                    sapBatchReply = '⚠️ ' + window._t('SAP 문서 일괄 다운로드 실패: ', 'Failed to batch-download SAP documents: ') + (data.error || window._t('알 수 없는 오류', 'unknown error'));
                    window._ganttQaHistory.pop();
                    window._ganttQaHistory.push({ role: 'ai', text: sapBatchReply });
                }
            } catch (e) {
                // ⚠️ 프런트가 먼저 끊긴 경우 — 백엔드는 계속 받고 있을 수 있다. 추측으로
                //    "다 실패"라고 단정하지 말고 어디를 보면 되는지 알려준다.
                sapBatchReply = '⚠️ ' + window._t('SAP 문서 일괄 다운로드 실패: ', 'Failed to batch-download SAP documents: ')
                    + (e && e.message ? e.message : e) + '\n'
                    + window._t('(백엔드가 아직 받고 있을 수 있습니다 — 잠시 뒤 저장 폴더를 열어 확인해주세요.)',
                                '(the backend may still be downloading — open the save folder in a moment to check.)');
                window._ganttQaHistory.pop();
                window._ganttQaHistory.push({ role: 'ai', text: sapBatchReply });
            } finally {
                _stopWatch();
            }
            window._renderGanttQaMessages();
            input.focus();
            return;
        }

        // 📜 [2026-09-14 신규, 2026-09-15 자재번호 직접조회 지원] "SAP에서 P01 문서 열어줘" 로컬
        //    명령 — AI 호출 없이, MM03에서 이미 열어둔 자재의 "문서 데이터" 탭에서 해당 문서 타입을
        //    찾아 열고 원본 파일을 다운로드+실행한다. 질문에 자재번호(예: "106188")가 같이 있으면
        //    사람이 화면을 미리 열어둘 필요 없이 백엔드가 직접 MM03으로 이동해 조회한다. 비동기
        //    (백엔드 왕복)라 다른 로컬 명령들과 달리 별도 블록으로 처리.
        const sapOpenDocReq = window._ganttQaExtractSapOpenDocRequest ? window._ganttQaExtractSapOpenDocRequest(sapDocQuestion) : null;
        if (sapOpenDocReq) {
            const sapOpenDocType = sapOpenDocReq.docType;
            const sapOpenDocMaterial = sapOpenDocReq.material;
            const sapOpenDocIsSave = !!sapOpenDocReq.save;
            window._ganttQaHistory.push({ role: 'user', text: question });
            // 💡 [2026-09-30] 맥락 추론: 저장/다운로드 의도 → ZDMSR004(C:\SAP_DMS 저장), 열람/열기 의도 → SAP 뷰어 열기
            let pendingText, sapDocReply, sapDocReplyRawHtml = false;
            if (sapOpenDocIsSave && sapOpenDocMaterial) {
                pendingText = window._t(
                    `ZDMSR004로 자재 "${sapOpenDocMaterial}"의 "${sapOpenDocType}" 문서를 C:\\SAP_DMS\\에 저장하는 중...`,
                    `Downloading material "${sapOpenDocMaterial}" document "${sapOpenDocType}" via ZDMSR004 to C:\\SAP_DMS\\...`
                );
                window._ganttQaHistory.push({ role: 'ai', text: '⏳ ' + pendingText, pending: true });
                input.value = '';
                window._renderGanttQaMessages();
                try {
                    const url = 'http://127.0.0.1:5000/sap-download-documents-batch?materials='
                        + encodeURIComponent(sapOpenDocMaterial) + '&type=' + encodeURIComponent(sapOpenDocType);
                    const res = await window._withTimeout(
                        fetch(url), 90000,
                        window._t('ZDMSR004 문서 저장 90초 시간 초과', 'ZDMSR004 document save timed out after 90s')
                    );
                    const data = await res.json();
                    sapDocReply = data.ok
                        ? '💾 ' + (data.message || window._t(`"${sapOpenDocType}" 문서를 C:\\SAP_DMS\\에 저장했습니다.`, `Saved document "${sapOpenDocType}" to C:\\SAP_DMS\\.`))
                        : '⚠️ ' + window._t('SAP 문서 저장 실패: ', 'Failed to save SAP document: ') + (data.error || window._t('알 수 없는 오류', 'unknown error'));
                } catch (e) {
                    sapDocReply = '⚠️ ' + window._t('SAP 문서 저장 실패: ', 'Failed to save SAP document: ') + (e && e.message ? e.message : e);
                }
            } else {
                // 열람(view) 의도 또는 자재번호 없이 저장 요청 → SAP 뷰어 열기
                pendingText = sapOpenDocMaterial
                    ? window._t(`SAP에서 자재 "${sapOpenDocMaterial}"의 "${sapOpenDocType}" 문서를 조회해서 여는 중...`, `Looking up material "${sapOpenDocMaterial}" in SAP and opening document "${sapOpenDocType}"...`)
                    : window._t(`SAP에서 "${sapOpenDocType}" 문서를 찾아 여는 중...`, `Looking up and opening SAP document "${sapOpenDocType}"...`);
                window._ganttQaHistory.push({ role: 'ai', text: '⏳ ' + pendingText, pending: true });
                input.value = '';
                window._renderGanttQaMessages();
                try {
                    let url = 'http://127.0.0.1:5000/sap-open-document?type=' + encodeURIComponent(sapOpenDocType);
                    if (sapOpenDocMaterial) url += '&material=' + encodeURIComponent(sapOpenDocMaterial);
                    const res = await window._withTimeout(
                        fetch(url),
                        sapOpenDocMaterial ? 60000 : 50000,
                        sapOpenDocMaterial
                            ? window._t('SAP 문서 열기 60초 시간 초과', 'Opening the SAP document timed out after 60s')
                            : window._t('SAP 문서 열기 50초 시간 초과', 'Opening the SAP document timed out after 50s')
                    );
                    const data = await res.json();
                    if (data.ok) {
                        sapDocReply = '📜 ' + (data.message || window._t(`"${sapOpenDocType}" 문서를 열었습니다.`, `Opened document "${sapOpenDocType}".`));
                        // 📂 [2026-10-26 신규] 열람(view) 의도도 위 "📂 문서 조회 결과 열기 버튼"
                        //    (_sapOpenDocFromLookup)과 같은 /sap-open-document를 타므로 같은 이유로
                        //    같은 자리(C:\temp)에 떨어진다 — 똑같이 폴더 바로가기 버튼을 단다.
                        const _btnStyle = 'display:inline-block;margin-top:6px;padding:3px 10px;border:1px solid #888;border-radius:4px;cursor:pointer;font-size:12px;background:#f5f5f5;';
                        sapDocReply += '\n\n<button style="' + _btnStyle + '" onclick="window._ganttQaOpenFolder(\'C:\\\\temp\')">📂 '
                            + window._t('다운로드 폴더 열기', 'Open download folder') + ' (C:\\temp)</button>';
                        sapDocReplyRawHtml = true;
                    } else {
                        sapDocReply = '⚠️ ' + window._t('SAP 문서 열기 실패: ', 'Failed to open SAP document: ') + (data.error || window._t('알 수 없는 오류', 'unknown error'));
                    }
                } catch (e) {
                    sapDocReply = '⚠️ ' + window._t('SAP 문서 열기 실패: ', 'Failed to open SAP document: ') + (e && e.message ? e.message : e);
                }
            }
            window._ganttQaHistory.pop();
            window._ganttQaHistory.push({ role: 'ai', text: sapDocReply, rawHtml: sapDocReplyRawHtml });
            window._renderGanttQaMessages();
            input.focus();
            return;
        }

        // 📜 [2026-09-15 신규] 자재번호는 있지만 문서 타입 코드(P01 등)를 모른 채 말한 경우 —
        //    위 sapOpenDocReq가 null이었을 때만 여기로 온다(순서 중요). 특정 문서를 열지 않고
        //    먼저 그 자재의 "문서 데이터" 화면을 그대로 읽어와 보여준 뒤, 원하는 타입을 골라
        //    다시 물어보라고 안내한다.
        const sapListDocsMaterial = window._ganttQaExtractSapListDocsRequest ? window._ganttQaExtractSapListDocsRequest(sapDocQuestion) : null;
        if (sapListDocsMaterial) {
            window._ganttQaHistory.push({ role: 'user', text: question });
            window._ganttQaHistory.push({ role: 'ai', text: '⏳ ' + window._t(`SAP에서 자재 "${sapListDocsMaterial}"의 문서 목록을 조회하는 중...`, `Looking up the document list for material "${sapListDocsMaterial}" in SAP...`), pending: true });
            input.value = '';
            window._renderGanttQaMessages();
            let sapListReply;
            try {
                const res = await window._withTimeout(
                    fetch('http://127.0.0.1:5000/sap-material-documents?material=' + encodeURIComponent(sapListDocsMaterial)),
                    40000, window._t('SAP 문서 목록 조회 40초 시간 초과', 'Looking up the SAP document list timed out after 40s')
                );
                const data = await res.json();
                if (data.ok) {
                    const bodyStart = (data.text || '').indexOf('\n\n');
                    const body = bodyStart !== -1 ? data.text.slice(bodyStart + 2) : (data.text || '');
                    sapListReply = window._t(
                        `📋 자재 "${sapListDocsMaterial}"의 "문서 데이터" 화면입니다:\n\n${body}\n\n특정 문서를 열려면 "SAP에서 ${sapListDocsMaterial} (문서타입) 문서 열어줘"처럼 문서 타입까지 같이 말씀해주세요.`,
                        `📋 Here is the "Document data" screen for material "${sapListDocsMaterial}":\n\n${body}\n\nTo open a specific document, say "Open the (doc type) document for ${sapListDocsMaterial} in SAP" including the document type.`
                    );
                } else {
                    sapListReply = '⚠️ ' + window._t('SAP 문서 목록 조회 실패: ', 'Failed to look up the SAP document list: ') + (data.error || window._t('알 수 없는 오류', 'unknown error'));
                }
            } catch (e) {
                sapListReply = '⚠️ ' + window._t('SAP 문서 목록 조회 실패: ', 'Failed to look up the SAP document list: ') + (e && e.message ? e.message : e);
            }
            window._ganttQaHistory.pop();
            window._ganttQaHistory.push({ role: 'ai', text: sapListReply });
            window._renderGanttQaMessages();
            input.focus();
            return;
        }

        // 📋 [2026-09-29 신규] "112294 다운로드 해줘"처럼 자재번호+다운로드 동사가 있지만
        //    문서 키워드("문서"/"파일"/"승인원")도 코드(P01 등)도 없는 경우 — 위 sapOpenDocReq/
        //    sapBatchDocReq/sapListDocsMaterial 핸들러가 모두 null이 되어 흘러오면 여기서 잡아
        //    문서 종류 드롭다운을 보여준다. AI는 호출하지 않는다(🚫🤖).
        const sapDocNoTypeReq = window._ganttQaExtractSapDocNoTypeRequest ? window._ganttQaExtractSapDocNoTypeRequest(sapDocQuestion) : null;
        if (sapDocNoTypeReq) {
            window._ganttQaHistory.push({ role: 'user', text: question });
            input.value = '';
            if (window._ganttQaRecordQuestionFreq) window._ganttQaRecordQuestionFreq(question);
            // 💡 [2026-09-30] 맥락 추론: 저장/다운로드/받아 → 저장 경로(ZDMSR004), 열어/열기 → 열람 경로
            const _downloadVerb = /(열어|열기|열람|open)/i.test(sapDocQuestion) ? '열어줘'
                : /(저장|다운로드|받아|내려받아|save|download)/i.test(sapDocQuestion) ? '저장해줘' : '다운로드 해줘';
            window._ganttQaShowDocTypeDropdown(sapDocNoTypeReq, _downloadVerb);
            window._renderGanttQaMessages();
            input.focus();
            return;
        }

        // 📊 [2026-09-14 신규, 2026-09-15 순서 조정] "엑셀로 내보내줘" 로컬 명령 — API 키 없어도
        //    동작, AI를 거치지 않고 방금 조회된 SAP 원본 데이터를 바로 파일로 저장한다. 위 배치
        //    다운로드/단일 문서 열기/문서 목록 판정들보다 반드시 나중에 체크해야 함 — 자재번호가
        //    같이 언급된 요청은 저 판정들이 먼저 처리하는 게 맞고, 이 명령은 "그것도 아닐 때"의
        //    catch-all(순수하게 "지금 화면/방금 조회한 SAP 데이터를 엑셀로 달라"는 요청)이다.
        //    💡 [2026-09-15] 캐시된 SAP 데이터가 아직 없으면(예: "SAP에서 502572 BOM 열어서
        //    엑셀로 출력해줘"처럼 조회와 내보내기를 한 메시지에 같이 요청한 경우) 곧바로 실패
        //    시키지 않고, 그 자리에서 _aiFetchSapContext()로 한 번 더 조회한 뒤 그 결과를 바로
        //    내보낸다 — 단, 이건 "지금 SAP GUI 화면에 보이는 것"을 그대로 읽어오는 것이라(특정
        //    트랜잭션으로 자동 이동하지 않음), 사람이 미리 SAP GUI에서 원하는 화면(BOM 등)을
        //    열어둔 상태여야 한다(기존 "SAP 조회" 설계 원칙과 동일).
        if (window._ganttQaExtractSapExportRequest && window._ganttQaExtractSapExportRequest(question)) {
            window._ganttQaHistory.push({ role: 'user', text: question });
            input.value = '';
            let cached = window._lastSapFetchResult;
            // 💡 [2026-09-15 버그수정] 질문 자체가 새 SAP 조회 대상을 명시하면(자재번호+BOM/
            //    사용처 등) 캐시가 있어도 무조건 재사용하지 않고 새로 조회한다 — 안 그러면
            //    "104438 사용처 엑셀로 출력해줘" 다음에 "502572 표준가격 표시된 BOM 엑셀로
            //    출력해줘"라고 물어도 무관한 이전 104438 캐시를 그대로 다시 내보내는 버그가
            //    실사용에서 확인됨(둘 다 "엑셀"+"출력" 키워드만으로 이 블록에 걸리는데, 캐시가
            //    "있기만 하면" 내용 일치 여부를 안 보고 그냥 썼던 게 원인). 자재번호가 없는
            //    순수 "엑셀로 저장해줘"류 후속 메시지는 여전히 기존처럼 캐시를 그대로 재사용.
            // 🐛🐛 [2026-09-17 실사용 버그수정] "133025,133026 엑셀 출력해줘"/"ZMM009로 조회해서
            // 133025,133026 엑셀 출력해줘"처럼 자재번호는 있지만 "sap"/"bom"/"역전개"/"사용처"
            // 단어가 전혀 없는 요청은 `_questionMentionsSapIntent`가 false를 반환해서(그 함수는
            // 이 네 신호만 봄), 매번 이미 있던 옛날 캐시(`_lastSapFetchResult`)를 그대로
            // 재사용했다 — 사용자가 뭐라고 다시 말해도(다른 자재번호, 다른 트랜잭션 이름을
            // 명시해도) 항상 똑같은 예전 결과("SAP_MM03_...xlsx")만 나오던 사고. 이 export
            // 요청 블록 안에서만(다른 곳의 `_questionMentionsSapIntent` 용도엔 영향 없도록
            // 국소적으로) 자재번호(5~8자리)가 질문에 있으면 그것만으로도 "새 조회"로 취급한다.
            const looksLikeFreshSapRequest = (window._questionMentionsSapIntent && window._questionMentionsSapIntent(question)) || /\b\d{5,8}\b/.test(question);
            if (!cached || !cached.text || looksLikeFreshSapRequest) {
                window._ganttQaHistory.push({ role: 'ai', text: '⏳ ' + window._t('SAP 데이터를 조회하는 중...', 'Looking up SAP data...'), pending: true });
                window._renderGanttQaMessages();
                const sapText = await window._aiFetchSapContext(question);
                window._ganttQaHistory.pop();
                const fetchFailed = !sapText || /^\(/.test(sapText); // _aiFetchSapContext는 실패 시 "(SAP 조회 실패: ...)" 형태 문자열을 반환
                if (fetchFailed) {
                    window._ganttQaHistory.push({ role: 'ai', text: '⚠️ ' + window._t('SAP 데이터를 조회하지 못해 내보낼 수 없습니다: ', 'Could not look up SAP data to export: ') + (sapText || window._t('알 수 없는 오류', 'unknown error')) });
                    window._renderGanttQaMessages();
                    input.focus();
                    return;
                }
                cached = window._lastSapFetchResult;
            }
            let sapExportReply;
            // 💡 [2026-09-16 변경, 사용자 요청 "SAP 관련 저장 경로는 C:\SAP_DMS로 통일해줘"] 예전엔
            // 브라우저 다운로드 후 "해당 폴더로 이동하시겠습니까?"라고 되물어야 했다(서버가 실제
            // 저장 경로를 몰랐으므로) — 이제 백엔드(/sap-save-export)가 직접 C:\SAP_DMS\SAP조회\
            // 에 저장하고 자동으로 폴더를 열어주므로, 다른 SAP 기능들(승인원 표지/구매오더/
            // ZDMSR004 배치 다운로드)과 동일하게 되묻지 않고 바로 완료 메시지만 보여준다.
            try {
                const exported = window._exportSapDataToExcel(cached);
                const res = await window._withTimeout(
                    fetch('http://127.0.0.1:5000/sap-save-export', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ fileName: exported.fileName, dataBase64: exported.base64 })
                    }), 20000, window._t('SAP 엑셀 저장 시간 초과', 'Saving the SAP Excel file timed out')
                );
                const data = await res.json();
                sapExportReply = data.ok
                    ? '📊 ' + (data.message || window._t('SAP 원본 데이터를 저장했습니다.', 'Saved the raw SAP data.'))
                    : '⚠️ ' + window._t('엑셀 저장에 실패했습니다: ', 'Failed to save the Excel file: ') + (data.error || window._t('알 수 없는 오류', 'unknown error'));
            } catch (e) {
                console.warn('[AI 문답] SAP 엑셀 내보내기 실패:', e);
                sapExportReply = '⚠️ ' + window._t('엑셀 내보내기에 실패했습니다: ', 'Failed to export to Excel: ') + (e && e.message ? e.message : e);
            }
            window._ganttQaHistory.push({ role: 'ai', text: sapExportReply });
            window._renderGanttQaMessages();
            input.focus();
            return;
        }

        // 📐🚫🤖 [2026-09-22 신규, 사용자 요청 "BOM 조회도 AI 없이 처리되게"] BOM 옵션이 방금
        //    막 해결됐으면(_bomLookupReady) — 다른 더 구체적인 로컬 명령(배치다운로드/단일열기/
        //    문서목록/엑셀내보내기, 전부 위에서 먼저 체크됨 — 예: "BOM 열어서 엑셀로 내보내줘"는
        //    위 엑셀내보내기 블록이 먼저 잡아서 여기 도달하지 않음)이 하나도 안 걸렸다는 뜻이므로,
        //    AI에게 "자연어로 정리해달라"고 맡기지 않고 SAP가 준 원본 표를 그대로 보여준다 —
        //    "문서 데이터" 목록 조회(위 sapListReply)와 완전히 같은 패턴(원본 body를 그대로
        //    답변에 싣기), 다만 헤더 행만 window._SAP_FIELD_LABEL_MAP으로 한글 치환해서 더
        //    읽기 좋게 만든다. BOM은 부모-자식 계층 구조를 "이해"할 필요가 없는 단순 표 데이터라,
        //    AI가 굳이 문장으로 재작성할 필요가 없었다(오히려 프롬프트 크기·quota만 소모).
        if (_bomLookupReady) {
            // 💡 draft로 되물어 답을 받은 경우(_skipUserHistoryPush=true)엔 그 답변이 이미 히스토리에
            //    들어가 있음(이때 question은 원래 질문으로 되돌려진 상태라 여기서 또 넣으면 중복됨).
            //    한 메시지에 옵션까지 다 왔던 경우(inline)엔 아직 안 들어가 있으므로 여기서 넣는다.
            // 🐛 [2026-09-23 실사용 버그수정] "자주 쓰는 질문"이 저장 안 된다는 제보 — 이 아래 AI-free
            //    SAP 로컬 명령들(BOM/사용처/ZMM009/팀운영비/화면덤프/입고처리, 전부 🚫🤖 표시)은
            //    AI 호출 없이 여기서 바로 return하는데, 빈도 기록(_ganttQaRecordQuestionFreq)은
            //    원래 AI 호출 직전(아래 라우터 이후)에서만 불렸다 — 그래서 실사용자가 가장 자주
            //    쓰는 바로 이런 SAP 조회들이 정작 "자주 쓰는 질문"에 하나도 안 쌓이고 있었다(2026-09-22
            //    AI-free 전환 이후 계속). 각 로컬 명령이 "새로 들어온 질문"을 확정하는 시점(=
            //    _skipUserHistoryPush가 아닐 때만, 즉 draft 답변 재진입이 아닐 때만)에 직접 기록.
            if (!_skipUserHistoryPush) {
                window._ganttQaHistory.push({ role: 'user', text: question }); input.value = '';
                if (window._ganttQaRecordQuestionFreq) window._ganttQaRecordQuestionFreq(question);
            }
            window._ganttQaHistory.push({ role: 'ai', text: '⏳ ' + window._t('SAP에서 BOM을 조회하는 중...', 'Looking up the BOM in SAP...'), pending: true });
            window._renderGanttQaMessages();
            // 📐🚫🤖 [2026-09-29 신규] 복잡도 판정 — 행수>30 또는 자재 2건 이상이면 채팅 대신
            //    엑셀 버튼 + 메모리 저장으로 처리한다. 소량이면 기존처럼 전체 텍스트 표시.
            let _bomFetchedText = null;
            let _bomIsComplex = false;
            let _bomUseInteractive = false;
            let _bomLayoutWarn = '';
            let bomReply;
            try {
                _bomFetchedText = await window._aiFetchSapContext(question);
                const fetchFailed = !_bomFetchedText || /^\(/.test(_bomFetchedText);
                if (fetchFailed) {
                    bomReply = '⚠️ ' + (_bomFetchedText || window._t('SAP 조회 실패', 'SAP lookup failed'));
                } else {
                    // 🆕 [2026-10-12] 고른 레이아웃이 안 먹었으면(SAP 화면 카탈로그에 없음 등) 결과 헤더의
                    //    `[레이아웃: "X" 적용 실패(사유) — 화면 기본값 사용]` 줄이 표 렌더링에서 가려져서
                    //    사용자는 "선택을 무시하고 기본값으로 열렸다"고만 느꼈다 — 채팅에 경고로 드러낸다.
                    const _lw = _bomFetchedText.match(/\[레이아웃: "([^"]*)" 적용 실패\(([^\n\]]*)\)/);
                    if (_lw) {
                        const _catIdx = _lw[2].indexOf('not_in_catalog:');
                        _bomLayoutWarn = _catIdx === 0
                            ? window._t('⚠️ 선택하신 레이아웃 "' + _lw[1] + '"이(가) 이 BOM 화면의 레이아웃 목록에 없어 SAP 화면 기본값으로 열었습니다. (이 화면에 있는 레이아웃: ' + _lw[2].slice(15) + ' …)',
                                '⚠️ The layout "' + _lw[1] + '" is not in this BOM screen\'s layout list, so the SAP default was used. (Available: ' + _lw[2].slice(15) + ' …)')
                            : window._t('⚠️ 레이아웃 "' + _lw[1] + '" 적용에 실패해 SAP 화면 기본값으로 열었습니다 — 사유: ' + _lw[2],
                                '⚠️ Applying layout "' + _lw[1] + '" failed, so the SAP default was used — reason: ' + _lw[2]);
                    }
                    const _bBodyStart = _bomFetchedText.indexOf('\n\n');
                    const _bBody = _bBodyStart !== -1 ? _bomFetchedText.slice(_bBodyStart + 2) : _bomFetchedText;
                    const _bLines = _bBody.split('\n').filter(function(l) { return l.length > 0 && !/^\.\.\.\s*\(/.test(l); });
                    const _bDataRows = Math.max(0, _bLines.length - 1);
                    const _bMatNums = (question.match(/\b\d{5,8}\b/g) || []).filter(function(m, i, a) { return a.indexOf(m) === i; });
                    // 행수 제한 없음 — 자재 2건 이상일 때만 complex(confirm 버튼 경로)
                    _bomIsComplex = _bMatNums.length >= 2;
                    // _lastBomData는 단일 자재 대량 BOM도 포함해 항상 저장 — "BOM 엑셀로 열기" 공통 사용
                    window._lastBomData = { sapText: _bomFetchedText, queriedAt: Date.now(), matNums: _bMatNums, dataRows: _bDataRows,
                        bomMeta: (window._lastSapFetchResult && window._lastSapFetchResult.bomMeta) || null };
                    window._lastBomFilteredData = null;
                    if (_bomIsComplex) {
                        bomReply = null; // 아래에서 confirm 버튼으로 표시
                    } else {
                        _bomUseInteractive = true; // rawHtml 인터랙티브 표로 표시
                        bomReply = null;
                    }
                }
            } catch (e) {
                bomReply = '⚠️ ' + window._t('BOM 조회 실패: ', 'BOM lookup failed: ') + (e && e.message ? e.message : e);
            }
            window._ganttQaHistory.pop();
            if (_bomUseInteractive && window._renderBomAsInteractiveHtml) {
                const _bomHtml = window._renderBomAsInteractiveHtml(_bomFetchedText);
                window._ganttQaHistory.push(_bomHtml
                    ? { role: 'ai', text: _bomHtml, rawHtml: true }
                    : { role: 'ai', text: window._ganttQaFormatSapGridReply(_bomFetchedText) });
            } else if (bomReply !== null && bomReply !== undefined) {
                window._ganttQaHistory.push({ role: 'ai', text: bomReply });
            } else if (_bomIsComplex && window._lastBomData) {
                const _bmd = window._lastBomData;
                const _bEn = window._currentLang === 'en';
                const _bSummary = _bEn
                    ? '📊 **BOM lookup complete** — ' + _bmd.dataRows + ' rows (' + _bmd.matNums.length + ' material(s))\n\nToo many rows to display in chat. Press the button below or type **"BOM 엑셀로 열기"**.\n\n💡 **Cached** — follow-up filter queries (H1 / X3 / P1 ...) answered without re-querying SAP.'
                    : '📊 **BOM 조회 완료** — 총 **' + _bmd.dataRows + '행** (자재 ' + _bmd.matNums.length + '건)\n\n데이터가 많아 채팅창 대신 엑셀을 권장합니다.\n\n💡 **메모리에 저장됨** — "H1 상태 자재 확인해줘", "X3 자재 목록" 같은 후속 질문에 SAP 재조회 없이 바로 답변합니다.';
                window._ganttQaShowConfirmButtons(_bSummary, [
                    { label: '📊 엑셀로 열기', value: 'BOM 엑셀로 열기', style: 'confirm' },
                    { label: '💬 채팅창에 전체 보기', value: 'BOM 전체 내용 채팅창에 보여줘', style: 'neutral' }
                ], { persistent: true });
            }
            if (_bomLayoutWarn) window._ganttQaHistory.push({ role: 'ai', text: _bomLayoutWarn });
            window._renderGanttQaMessages();
            input.focus();
            return;
        }

        // 📐🚫🤖 [2026-09-29 신규] BOM 메모리 로컬 명령 — window._lastBomData에 BOM 데이터가
        //    캐시돼 있을 때 SAP 재조회 없이 바로 답변하는 세 가지 명령.
        //    ① "BOM 엑셀로 열기" — confirm 버튼 또는 직접 타이핑으로 오는 엑셀 저장 요청.
        //    ② "BOM 전체 내용 채팅창에 보여줘" — 확인 버튼 "채팅창에 전체 보기".
        //    ③ 상태코드 필터 (H1/X3/P1 등) — "H1 상태 자재 확인해줘" 류의 후속 질문.
        if (window._lastBomData) {
            // ①' 필터 결과 엑셀 출력 — H1/X3 상태 필터 직후 "엑셀로 출력해줘" 등 (전체 BOM이 아닌 경우)
            if (window._lastBomFilteredData && /엑셀.*(출력|열어?|내보|저장)/i.test(question) && !/전체|전부/.test(question)) {
                if (!_skipUserHistoryPush) {
                    window._ganttQaHistory.push({ role: 'user', text: question }); input.value = '';
                    if (window._ganttQaRecordQuestionFreq) window._ganttQaRecordQuestionFreq(question);
                }
                let _bfXlsReply;
                try {
                    const _bfExported = window._exportSapDataToExcel({ text: window._lastBomFilteredData.sapText, source: 'grid', bomMeta: window._lastBomFilteredData.bomMeta || null });
                    const _bfRes = await window._withTimeout(
                        fetch('http://127.0.0.1:5000/sap-save-export', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ fileName: _bfExported.fileName, dataBase64: _bfExported.base64 })
                        }), 20000, window._t('SAP 엑셀 저장 시간 초과', 'Saving the SAP Excel file timed out')
                    );
                    const _bfData = await _bfRes.json();
                    _bfXlsReply = _bfData.ok
                        ? '📊 ' + (_bfData.message || window._t('엑셀 파일을 저장했습니다.', 'Excel file saved.'))
                            + window._t(' (' + window._lastBomFilteredData.code + ' 상태 ' + window._lastBomFilteredData.rowCount + '건)',
                               ' (status ' + window._lastBomFilteredData.code + ', ' + window._lastBomFilteredData.rowCount + ' rows)')
                        : '⚠️ ' + window._t('엑셀 저장에 실패했습니다: ', 'Failed to save the Excel file: ') + (_bfData.error || window._t('알 수 없는 오류', 'unknown error'));
                } catch (e) {
                    _bfXlsReply = '⚠️ ' + window._t('BOM 필터 엑셀 저장 실패: ', 'Filtered BOM Excel save failed: ') + (e && e.message ? e.message : e);
                }
                window._ganttQaHistory.push({ role: 'ai', text: _bfXlsReply });
                window._renderGanttQaMessages();
                input.focus();
                return;
            }
            // ① BOM 엑셀로 열기
            if (/^BOM\s*엑셀로?\s*열기$/.test(question.trim()) || /BOM.*엑셀.*(저장|열기)|엑셀.*BOM.*(저장|열기)/i.test(question)) {
                if (!_skipUserHistoryPush) {
                    window._ganttQaHistory.push({ role: 'user', text: question }); input.value = '';
                    if (window._ganttQaRecordQuestionFreq) window._ganttQaRecordQuestionFreq(question);
                }
                let _bomXlsReply;
                try {
                    const _bExported = window._exportSapDataToExcel({ text: window._lastBomData.sapText, source: 'grid', bomMeta: window._lastBomData.bomMeta || null });
                    const _bRes = await window._withTimeout(
                        fetch('http://127.0.0.1:5000/sap-save-export', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ fileName: _bExported.fileName, dataBase64: _bExported.base64 })
                        }), 20000, window._t('SAP 엑셀 저장 시간 초과', 'Saving the SAP Excel file timed out')
                    );
                    const _bData = await _bRes.json();
                    _bomXlsReply = _bData.ok
                        ? '📊 ' + (_bData.message || window._t('BOM 엑셀 파일을 저장했습니다.', 'BOM Excel file saved.'))
                        : '⚠️ ' + window._t('엑셀 저장에 실패했습니다: ', 'Failed to save the Excel file: ') + (_bData.error || window._t('알 수 없는 오류', 'unknown error'));
                } catch (e) {
                    _bomXlsReply = '⚠️ ' + window._t('BOM 엑셀 저장 실패: ', 'BOM Excel save failed: ') + (e && e.message ? e.message : e);
                }
                window._ganttQaHistory.push({ role: 'ai', text: _bomXlsReply });
                window._renderGanttQaMessages();
                input.focus();
                return;
            }
            // ② 채팅창에 전체 보기
            if (/^BOM\s*전체\s*내용\s*채팅창에\s*보여줘$/.test(question.trim()) || /BOM.*(전체|전부|모두).*(채팅|보여|표시)/i.test(question)) {
                if (!_skipUserHistoryPush) {
                    window._ganttQaHistory.push({ role: 'user', text: question }); input.value = '';
                    if (window._ganttQaRecordQuestionFreq) window._ganttQaRecordQuestionFreq(question);
                }
                const _bFullHtml = window._renderBomAsInteractiveHtml && window._renderBomAsInteractiveHtml(window._lastBomData.sapText);
                window._ganttQaHistory.push(_bFullHtml
                    ? { role: 'ai', text: _bFullHtml, rawHtml: true }
                    : { role: 'ai', text: window._ganttQaFormatSapGridReply(window._lastBomData.sapText) });
                window._renderGanttQaMessages();
                input.focus();
                return;
            }
            // ③ 자재번호 섹션 필터 — "303409 BOM만 정리해줘", "303409 보여줘" 류
            //    캐시된 BOM 텍스트에서 특정 최상위코드(루트 자재)에 속하는 행만 추출해 답변.
            //    루트 자재 헤더 행은 col[0]=empty, col[1]=empty, col[2]=ROOT_NUM 구조로 구분.
            const _bmSecNums = (question.match(/\b(\d{5,8})\b/g) || []).filter(function(n) {
                return window._lastBomData.matNums.indexOf(n) !== -1;
            });
            if (_bmSecNums.length > 0 && /(bom|정리|보여|확인|만|분리|추출|별도)/i.test(question)) {
                if (!_skipUserHistoryPush) {
                    window._ganttQaHistory.push({ role: 'user', text: question }); input.value = '';
                    if (window._ganttQaRecordQuestionFreq) window._ganttQaRecordQuestionFreq(question);
                }
                const _bAllRoots = window._lastBomData.matNums;
                const _bAllRootsSet = {};
                _bAllRoots.forEach(function(m) { _bAllRootsSet[m] = true; });
                const _bsText = window._lastBomData.sapText || '';
                const _bsBodyStart = _bsText.indexOf('\n\n');
                const _bsBody = _bsBodyStart !== -1 ? _bsText.slice(_bsBodyStart + 2) : _bsText;
                const _bsAllLines = _bsBody.split('\n').filter(function(l) { return l.length > 0; });
                const _bsHdr = _bsAllLines[0] || '';
                const _bsData = _bsAllLines.slice(1);
                const _bsHdrCells = _bsHdr.split('\t').map(function(code) {
                    var k = (code || '').trim();
                    return (window._SAP_FIELD_LABEL_MAP && window._SAP_FIELD_LABEL_MAP[k]) || code;
                });
                // 각 요청 자재번호에 대해 섹션 행 추출
                const _bsResultParts = [];
                _bmSecNums.forEach(function(rootMat) {
                    const _bsFiltered = [];
                    let _bsCapturing = false;
                    for (let _bsi = 0; _bsi < _bsData.length; _bsi++) {
                        const _bsLine = _bsData[_bsi];
                        const _bsCells = _bsLine.split('\t');
                        const _bsC0 = (_bsCells[0] || '').trim();
                        const _bsC1 = (_bsCells[1] || '').trim();
                        const _bsC2 = (_bsCells[2] || '').trim();
                        // 루트 자재 헤더 행: col[0] 비어있음, col[1] 비어있음, col[2]가 루트 자재 중 하나
                        if (!_bsC0 && !_bsC1 && _bsAllRootsSet[_bsC2]) {
                            _bsCapturing = (_bsC2 === rootMat);
                        }
                        if (_bsCapturing) _bsFiltered.push(_bsLine);
                    }
                    if (_bsFiltered.length) {
                        _bsResultParts.push(_bsHdrCells.join('\t') + '\n' + _bsFiltered.join('\n'));
                    }
                });
                let _bsReply;
                if (!_bsResultParts.length) {
                    _bsReply = window._t('메모리된 BOM 데이터에서 해당 자재(' + _bmSecNums.join(', ') + ') 섹션을 찾지 못했습니다.', 'Could not find section for material(s) ' + _bmSecNums.join(', ') + ' in cached BOM.');
                } else {
                    _bsReply = window._t('메모리된 BOM에서 **' + _bmSecNums.join(', ') + '** 섹션:', 'Cached BOM section(s) for **' + _bmSecNums.join(', ') + '**:') + '\n\n' + _bsResultParts.join('\n\n');
                }
                window._ganttQaHistory.push({ role: 'ai', text: _bsReply });
                window._renderGanttQaMessages();
                input.focus();
                return;
            }
            // ④ 상태코드 필터 — "H1 상태 자재 확인해줘", "X3 자재 목록 보여줘" 류
            const _bmStatusM = question.match(/\b([A-Z]\d)\b/);
            if (_bmStatusM && /(상태|자재|목록|확인|보여|리스트|filter)/i.test(question)) {
                if (!_skipUserHistoryPush) {
                    window._ganttQaHistory.push({ role: 'user', text: question }); input.value = '';
                    if (window._ganttQaRecordQuestionFreq) window._ganttQaRecordQuestionFreq(question);
                }
                const _bCode = _bmStatusM[1];
                const _bsText = window._lastBomData.sapText || '';
                const _bsBodyStart = _bsText.indexOf('\n\n');
                const _bsBody = _bsBodyStart !== -1 ? _bsText.slice(_bsBodyStart + 2) : _bsText;
                const _bsLines = _bsBody.split('\n').filter(function(l) { return l.length > 0; });
                const _bsHeader = _bsLines[0] || '';
                const _bsDataLines = _bsLines.slice(1);
                const _bsHeaderCells = _bsHeader.split('\t').map(function(code) {
                    var k = (code || '').trim();
                    return (window._SAP_FIELD_LABEL_MAP && window._SAP_FIELD_LABEL_MAP[k]) || code;
                });
                const _bsFiltered = _bsDataLines.filter(function(line) {
                    return line.split('\t').some(function(cell) { return cell.trim() === _bCode; });
                });
                let _bsReply;
                if (!_bsFiltered.length) {
                    window._lastBomFilteredData = null;
                    _bsReply = window._t('메모리된 BOM 데이터에서 **' + _bCode + '** 상태 자재를 찾지 못했습니다.', 'No parts with status **' + _bCode + '** found in the cached BOM data.');
                } else {
                    // 필터 결과 보관 — "엑셀로 출력해줘" 후속 요청용
                    const _bsPfx = _bsBodyStart !== -1 ? _bsText.slice(0, _bsBodyStart) : '';
                    window._lastBomFilteredData = {
                        sapText: (_bsPfx ? _bsPfx + '\n\n' : '') + _bsHeader + '\n' + _bsFiltered.join('\n'),
                        bomMeta: window._lastBomData.bomMeta || null,
                        code: _bCode, rowCount: _bsFiltered.length
                    };
                    _bsReply = window._t('메모리된 BOM 데이터에서 **' + _bCode + '** 상태 자재 **' + _bsFiltered.length + '건**:',
                        'Parts with status **' + _bCode + '** in cached BOM (' + _bsFiltered.length + ' rows):')
                        + '\n\n' + _bsHeaderCells.join('\t') + '\n' + _bsFiltered.join('\n')
                        + window._t('\n\n*"엑셀로 출력해줘"라고 하면 이 필터 결과를 엑셀로 저장합니다.*',
                            '\n\n*Say "엑셀로 출력해줘" to save this filtered result as Excel.*');
                }
                window._ganttQaHistory.push({ role: 'ai', text: _bsReply });
                window._renderGanttQaMessages();
                input.focus();
                return;
            }
            // ⑤ 캐시된 BOM 재확인 — "502574 BOM 열어줘" 등 위 명령에 걸리지 않은 BOM 질문
            //    → SAP 재조회 없이 confirm 버튼 다시 표시 (캐시 안내 포함)
            if (/bom/i.test(question)) {
                if (!_skipUserHistoryPush) {
                    window._ganttQaHistory.push({ role: 'user', text: question }); input.value = '';
                    if (window._ganttQaRecordQuestionFreq) window._ganttQaRecordQuestionFreq(question);
                }
                const _bmd2 = window._lastBomData;
                const _bEn2 = window._currentLang === 'en';
                const _bRe = _bEn2
                    ? '📊 **BOM data already cached** — ' + _bmd2.dataRows + ' rows (' + _bmd2.matNums.join(', ') + '). Use the buttons below, or type "다시 열어줘" to re-query SAP.'
                    : '📊 **이미 메모리에 있습니다** — 총 **' + _bmd2.dataRows + '행** (' + _bmd2.matNums.join(', ') + ')\n\n아래 버튼을 누르거나 후속 명령("H1 상태 자재 확인해줘" 등)을 입력하세요.\n_SAP 재조회가 필요하면 "다시 열어줘"라고 하세요._';
                window._ganttQaShowConfirmButtons(_bRe, [
                    { label: '📊 엑셀로 열기', value: 'BOM 엑셀로 열기', style: 'confirm' },
                    { label: '💬 채팅창에 전체 보기', value: 'BOM 전체 내용 채팅창에 보여줘', style: 'neutral' }
                ]);
                window._renderGanttQaMessages();
                input.focus();
                return;
            }
        }

        // 📐🚫🤖 [2026-09-22 신규, 사용자 요청 "토큰 많이 쓰는 SAP 기능 전부 AI 없이"] 사용처(역전개)/
        //    ZMM009도 BOM과 같은 이유(순수 조회일 뿐 AI 판단이 필요 없음)로 원본 표를 바로 보여준다.
        //    `_aiFetchSapContext`가 내부에서 쓰는 판정(사용처 > BOM > ZMM009 우선순위, 위
        //    "BOM" 분기와 동일 로직)을 여기서도 그대로 반복 — BOM은 이미 위에서 가로채졌으므로
        //    실제로 여기 도달하는 bomMatch2는 항상 false여야 정상이지만, 우선순위를 동일하게
        //    유지해 혹시 모를 순서 꼬임을 방지한다.
        //    ⚠️ **순수 조회일 때만** 가로챈다 — "사용처 조회해서 관련 업무 있는지 확인해줘"처럼
        //    SAP 데이터를 근거로 **프로젝트 데이터와 엮어 판단**해달라는 요청까지 가로채면 그
        //    기능을 잃으므로, 자재번호/트리거단어/흔한 동사를 다 떼어내고도 실질적인 말이
        //    남으면(=조회 이상의 뭔가를 더 원하는 것으로 보이면) 가로채지 않고 기존 AI 경로로
        //    그대로 흘려보낸다(라우터의 "확실할 때만 동작을 바꾼다" 원칙과 동일).
        // ⚠️ _questionMentionsSapIntent(위 126번째 줄 근처)는 "역전개/사용처+숫자" 또는 "bom+숫자"
        //    또는 "sap" 언급 중 하나가 있어야만 true다 — 순수 숫자만으론 SAP 조회 자체가 트리거되지
        //    않는다(안 그러면 "133025 업무 상태 어때?"처럼 SAP와 무관한 질문까지 잘못 가로챔).
        //    ZMM009는 그 안에서 "sap는 있는데 bom/사용처/역전개는 없고 숫자만 있는" 경우의
        //    catch-all이므로, 여기서도 반드시 "sap" 언급을 그대로 요구해야 원래 트리거 조건과 같다.
        const _sapLookupNums = question.match(/\b\d{5,8}\b/g) || [];
        const _wuMatch = _sapLookupNums.length > 0 && window._qaIsWhereUsed(question);
        const _bomMatch2 = !_wuMatch && _sapLookupNums.length > 0 && /bom/i.test(question);
        const _zmmMatch = !_wuMatch && !_bomMatch2 && _sapLookupNums.length > 0 && /sap/i.test(question);
        if ((_wuMatch || _zmmMatch) && window._ganttQaIsPureSapLookupQuestion(question)) {
            if (!_skipUserHistoryPush) {
                window._ganttQaHistory.push({ role: 'user', text: question }); input.value = '';
                if (window._ganttQaRecordQuestionFreq) window._ganttQaRecordQuestionFreq(question); // 위 BOM 블록과 같은 이유(2026-09-23)
            }
            window._ganttQaHistory.push({ role: 'ai', text: '⏳ ' + window._t('SAP에서 조회하는 중...', 'Looking up SAP data...'), pending: true });
            window._renderGanttQaMessages();
            let sapLookupReply, sapLookupRawHtml = false;
            try {
                const sapText = await window._aiFetchSapContext(question);
                const fetchFailed = !sapText || /^\(/.test(sapText);
                if (fetchFailed) {
                    sapLookupReply = '⚠️ ' + (sapText || window._t('SAP 조회 실패', 'SAP lookup failed'));
                } else {
                    const _tblHtml = window._renderSapGridAsTable && window._renderSapGridAsTable(sapText);
                    if (_tblHtml) { sapLookupReply = _tblHtml; sapLookupRawHtml = true; }
                    else { sapLookupReply = window._ganttQaFormatSapGridReply(sapText); }
                }
            } catch (e) {
                sapLookupReply = '⚠️ ' + window._t('SAP 조회 실패: ', 'SAP lookup failed: ') + (e && e.message ? e.message : e);
            }
            window._ganttQaHistory.pop();
            window._ganttQaHistory.push(sapLookupRawHtml ? { role: 'ai', text: sapLookupReply, rawHtml: true } : { role: 'ai', text: sapLookupReply });
            window._renderGanttQaMessages();
            input.focus();
            return;
        }

        // 🗂🚫🤖 [2026-09-28 신규, 사용자 요청] "*G26* 26년도 프로젝트 코드 조회해줘" — MB21
        //    (사내 정식 명칭 "계정대체청구서 발행") 화면의 내부오더 검색도움말로 프로젝트 코드를
        //    패턴 조회한다(읽기 전용, 저장 없음). 사용자가 준 매크로 "프로젝트 코드확인.vbs" 기반.
        //    구매오더 요청에 넣을 프로젝트코드가 SAP에 실제로 있는지 확인할 때도 쓴다.
        //    자재번호와 헷갈리지 않도록 "프로젝트"+"코드" 조합이 있을 때만 트리거한다.
        //    🆕 [2026-09-28] "내역"(프로젝트명)으로도 찾는다 — "*STELLAR* 프로젝트명으로 찾아줘".
        //    SAP 검색은 대소문자를 구분하므로 결과/실패 안내에 그 사실을 함께 알려준다.
        // 🗣 [2026-10-12] 트리거 어휘는 카탈로그(js/32, 데이터)에서만 읽는다 —
        //    CLAUDE.md "SAP 로컬 명령 트리거 어휘는 SAP_CAPABILITIES[].kw + _sapCapKwHit, 코드 정규식 금지".
        //    여기만 그 규칙 이전에 만들어져 정규식이 남아 있었고, 그래서 "프로젝트 조회해줘"처럼
        //    목록에 없는 표현이 통째로 샜다(2026-09-28 "SAP 덤프해줘"와 똑같은 함정).
        //    ⚠️ 카탈로그가 아직 로드 안 된 경우만 예전 정규식으로 폴백.
        const _projCodeRe = /프로젝트\s*(코드|번호|명|이름|조회|검색|확인)|프로젝트.*(내역|설명)/;
        const _projCodeHit = window._sapCapKwHit
            ? window._sapCapKwHit(question, 'projectcode')
            : _projCodeRe.test(question);
        if (_projCodeHit) {
            // 패턴 추출: "*G26*"처럼 별표가 있으면 그대로, 없으면 토큰을 찾아 자동으로 감싼다.
            // MCP 연결 후 사용자가 * 없이 말해도 되도록 — SAP DB 자체의 부분매칭 구문(*)은
            // 코드가 대신 붙여준다.
            let _pcPattern = (question.match(/[A-Za-z0-9_\-/.]*\*[A-Za-z0-9_\-/.*]*/) || [])[0] || '';
            if (!_pcPattern) {
                // 숫자 포함 코드: G26, G2610OB 등
                const _tok = question.match(/\b([A-Za-z]{1,3}\d{2,}[A-Za-z0-9]*)\b/);
                if (_tok) _pcPattern = '*' + _tok[1] + '*';
            }
            if (!_pcPattern) {
                // "26년도" → *G26*
                const _yr = question.match(/(\d{2})\s*년도?/);
                if (_yr) _pcPattern = '*G' + _yr[1] + '*';
            }
            if (!_pcPattern) {
                // 순수 영문 코드(STELLAR, LNW, KORTEK 등) — 3자 이상 영문 토큰을 자동으로 감싼다.
                // 조회 동사/일반 영어는 제외.
                const _pcExclude = /^(project|code|sap|find|search|lookup|the|and|or|for|of|in|by|to)$/i;
                const _engToks = (question.match(/\b([A-Z][A-Za-z0-9]{2,})\b/g) || [])
                    .filter(function(t) { return !_pcExclude.test(t); });
                if (_engToks.length > 0) _pcPattern = '*' + _engToks[0] + '*';
            }
            if (_pcPattern) {
                // 🆕 [2026-09-28 사용자 지적] 코드(오더)로 찾을지 프로젝트명(내역)으로 찾을지는
                //    **말투가 아니라 패턴 모양**으로 정한다 — "*STELLAR* 프로젝트 코드 조회해줘"처럼
                //    "코드"라고 말해도 STELLAR는 오더 칸에선 절대 안 나온다(오더는 G2610OB 같은 값).
                //    규칙: 패턴에 **숫자가 있으면 코드(오더)**, 문자만이면 **프로젝트명(내역)**.
                //    (*G26*/*G26LWTN*/301432 → 코드 / *STELLAR*/*LNW* → 내역)
                //    "프로젝트명/이름/내역"이라고 명시하면 그게 우선. 그래도 0건이면 백엔드가
                //    자동으로 반대쪽도 한 번 더 찾아보므로 잘못 골라도 구제된다.
                const _pcCore = _pcPattern.replace(/\*/g, '');
                // 🐛 [2026-10-12 제보] 예전엔 "내역"이라는 **말**이 패턴 모양을 이겼다. 그래서
                //    "*G26LWTN* 프로젝트 내역 조회해줘"가 코드를 **이름 칸**에서 찾아 0건이 되고,
                //    백엔드 자동 재검색으로 SAP을 두 번 뒤졌다(느리고 90초 타임아웃 위험).
                //    바로 위 주석의 원래 의도대로 **패턴 모양이 우선**: 숫자가 있으면 코드(오더).
                //    G26LWTN은 "내역"이라고 말해도 오더 칸에만 있다. 문자만이면 이름(내역).
                //    잘못 골라도 0건이면 백엔드가 반대쪽을 자동으로 한 번 더 찾아 구제한다.
                const _pcBy = /\d/.test(_pcCore) ? 'code' : 'desc';
                const _pcWhatKo = _pcBy === 'desc' ? '프로젝트명(내역)' : '프로젝트 코드(오더)';
                if (!_skipUserHistoryPush) {
                    window._ganttQaHistory.push({ role: 'user', text: question }); input.value = '';
                    if (window._ganttQaRecordQuestionFreq) window._ganttQaRecordQuestionFreq(question);
                }
                window._ganttQaHistory.push({ role: 'ai', text: '⏳ ' + window._t(
                    `SAP에서 ${_pcWhatKo} "${_pcPattern}"를 조회하는 중... (오래 걸리면 "그만"이라고 하시면 중단됩니다)`,
                    `Looking up ${_pcBy === 'desc' ? 'project names' : 'project codes'} matching "${_pcPattern}" in SAP...`), pending: true });
                window._renderGanttQaMessages();
                let _pcReply;
                // 🐛 [2026-10-13] 예전엔 `let _pcRawHtml`이 try 블록 **안**에 선언돼 있었는데 아래 push에서
                //    블록 **밖**에서 읽어 ReferenceError가 났다 — SAP 조회는 성공하는데 결과가 채팅에 안 뜨고
                //    pending 메시지만 사라지던 증상("조회만 하고 도표를 못 가져옴")의 원인.
                let _pcRawHtml = false;
                let _pcTg = '';     // 📱 [2026-12-07] 표(rawHtml)만 두면 텔레그램·CLI 회신이 빈 채 '확인 필요'만 갔다 — 글 사본
                try {
                    const res = await window._withTimeout(
                        fetch('http://127.0.0.1:5000/sap-project-codes?by=' + _pcBy + '&pattern=' + encodeURIComponent(_pcPattern)), 120000,
                        window._t('SAP 프로젝트 코드 조회 시간 초과', 'SAP project code lookup timed out')
                    );
                    const data = await res.json();
                    if (data.ok) {
                        const items = data.items || (data.codes || []).map(function(c) { return { code: c, desc: '' }; });
                        const _usedKo = (data.by === 'desc') ? '프로젝트명(내역)' : '프로젝트 코드(오더)';
                        const _pcHint = window._t('SAP 검색은 대소문자를 구분합니다 — 영문은 대문자로 넣으세요.',
                                                   'SAP search is case-sensitive — use uppercase.');
                        if (items.length > 0 && window._renderSapGridAsTable) {
                            // 테이블 포맷: "🗂 ...(헤더)\n\n코드\t내역\n..."
                            const _en = window._currentLang === 'en';
                            const _pcTabText = '🗂 ' + _usedKo + ' "' + data.pattern + '" — ' + items.length + window._t('건', ' results') + '\n\n'
                                + (_en ? 'Code\tDescription' : '코드\t내역') + '\n'
                                + items.map(function(it) { return it.code + (it.desc ? '\t' + it.desc : ''); }).join('\n');
                            const _pcTblHtml = window._renderSapGridAsTable(_pcTabText, { hint: false });
                            if (_pcTblHtml) {
                                _pcTg = '🗂 ' + _usedKo + ' "' + data.pattern + '" — ' + items.length + window._t('건', ' results') + '\n'
                                    + items.slice(0, 40).map(function(it) { return '- ' + it.code + (it.desc ? ' — ' + it.desc : ''); }).join('\n')
                                    + (items.length > 40 ? '\n…' : '');
                                _pcReply = _pcTblHtml + '<div style="font-size:10.5px;color:#777;margin-top:5px;">💡 ' + _pcHint + '</div>';
                                _pcRawHtml = true;
                            }
                        }
                        if (!_pcRawHtml) {
                            const lines = items.map(function(it) { return it.desc ? it.code + '\t' + it.desc : it.code; });
                            _pcReply = '🗂 ' + _usedKo + ' "' + data.pattern + '" — ' + items.length + window._t('건', '') + '\n' + lines.join('\n') + '\n\n💡 ' + _pcHint;
                        }
                    } else {
                        _pcReply = '⚠️ ' + (data.error || window._t('프로젝트 코드 조회 실패', 'Project code lookup failed'));
                    }
                } catch (e) {
                    _pcReply = '⚠️ ' + window._t('프로젝트 코드 조회 실패: ', 'Project code lookup failed: ') + (e && e.message ? e.message : e);
                }
                window._ganttQaHistory.pop();
                window._ganttQaHistory.push((_pcRawHtml || false) ? { role: 'ai', text: _pcReply, rawHtml: true, tgText: _pcTg } : { role: 'ai', text: _pcReply });
                window._renderGanttQaMessages();
                input.focus();
                return;
            }
        }

        // 📦🚫🤖 [2026-10-01] MM03 회계1 LBKUM(일반평가데이타)로 전체 플랜트 재고 반환.
        //    SE16N 권한 불필요, MB52 T133E 오류와 무관. 복수 자재번호 일괄조회 지원.
        //    자재번호 + 재고 키워드 조합에서만 트리거(재고 단독으론 업무 문맥과 겹침).
        const _stockHit = window._sapCapKwHit
            ? window._sapCapKwHit(question, 'mardstock')
            : /(재고\s*수량|재고\s*확인|재고\s*조회|가용\s*재고)/.test(question);
        const _stockMatch = _sapLookupNums.length > 0 && _stockHit && !_wuMatch && !_bomMatch2;
        if (_stockMatch) {
            if (!_skipUserHistoryPush) {
                window._ganttQaHistory.push({ role: 'user', text: question }); input.value = '';
                if (window._ganttQaRecordQuestionFreq) window._ganttQaRecordQuestionFreq(question);
            }
            const _stockMatNums = _sapLookupNums.join(',');
            const _stockLabel = _sapLookupNums.length > 1
                ? window._t(`SAP에서 자재 ${_sapLookupNums.length}건 재고 조회 중...`, `Looking up stock for ${_sapLookupNums.length} materials...`)
                : window._t('SAP MB52 + MM03 두 곳에서 재고 조회 중... (약 30초)', 'Looking up stock via both MB52 and MM03... (~30s)');
            window._ganttQaHistory.push({ role: 'ai', text: '⏳ ' + _stockLabel, pending: true });
            window._renderGanttQaMessages();
            // [2026-10-02] 단일 조회는 MB52+MM03 두 번 돌므로 넉넉히(백엔드 75초 > 이 값이면
            //   클라이언트가 먼저 끊어 백엔드 오류 메시지를 못 보므로 반드시 백엔드보다 길게 둔다)
            const _stockTimeout = _sapLookupNums.length === 1
                ? 80000
                : 45000 + (_sapLookupNums.length - 1) * 20000;
            let stockReply;
            try {
                const res = await window._withTimeout(
                    fetch('http://127.0.0.1:5000/sap-mard-stock?material=' + encodeURIComponent(_stockMatNums)),
                    _stockTimeout, window._t('SAP 재고 조회 시간 초과', 'SAP stock lookup timed out')
                );
                const data = await res.json();
                stockReply = data.ok ? data.text : ('⚠️ ' + (/com_error|Traceback|-2147|SAPGUI|GetObject|scripting/i.test(String(data.error || '')) ? window._t('SAP 에 접속하지 못해 재고를 읽지 못했습니다. SAP GUI 에 로그인한 뒤 다시 물어 주세요.', 'SAP is not connected. Log in to SAP GUI and ask again.') : (data.error || window._t('재고 조회 실패', 'Stock lookup failed'))));
            } catch (e) {
                stockReply = '⚠️ ' + window._t('재고 조회 실패: ', 'Stock lookup failed: ') + (e && e.message ? e.message : e);
            }
            window._ganttQaHistory.pop();
            window._ganttQaHistory.push({ role: 'ai', text: stockReply });
            window._renderGanttQaMessages();
            input.focus();
            return;
        }

        // 💵🚫🤖 [2026-09-23 신규, 실사용 제보 "표준가격 기간별 단가 확인해줘"] MM03 "회계 1"
        //    탭의 표준가격(STPRS)/기간별단가(PVPRS)를 가격단위(PEINH)로 나눈 실제 단가까지
        //    계산해서 보여준다(사용자 지적: "가격 단위 수량이 있어, 나누기 해서 알려줘야해").
        //    실제 컨트롤 조작은 sap_bridge_32.py의 fetch_material_price() — 사용자가 직접
        //    "SAP 화면 덤프해줘"로 MM03 회계1 탭을 떠서 얻은 정확한 필드 ID로 구현(추측 없음).
        //    자재번호 + 가격 키워드가 같이 있을 때 트리거. 자재번호가 없어도 최근 BOM 조회
        //    결과(_lastBomData)에서 이름 검색으로 자재번호를 찾아 처리한다.
        //    [2026-10-01] kw를 SAP_CAPABILITIES.materialprice.kw로 통일; 복수 자재 지원.
        const _priceKw = window._sapCapKwHit ? window._sapCapKwHit(question, 'materialprice')
            : /(표준\s*가격|기간별\s*단가|기간별\s*간가|단가|현재\s*가격|이동\s*평균가|가격\s*확인|가격\s*조회|단가\s*확인)/.test(question);
        let _priceMatNums = _sapLookupNums.slice();
        if (_priceKw && _priceMatNums.length === 0 && window._lastBomData && window._lastBomData.sapText) {
            // 자재번호 없을 때: 최근 BOM 텍스트에서 질문 키워드로 자재번호 추출
            const _priceSearchTerm = question
                .replace(/(표준가격|기간별단가|기간별간가|단가|현재가격|이동평균가|가격확인|가격조회|단가확인|단가조회|가격알려|단가알려|가격|단가|해줘|확인|조회|알려|줘|주세요)/gi, ' ')
                .replace(/[은는이가을를]/g, ' ')
                .replace(/\s+/g, ' ').trim();
            if (_priceSearchTerm.length >= 2) {
                const _bomLines = window._lastBomData.sapText.split('\n');
                for (let _bpi = 0; _bpi < _bomLines.length; _bpi++) {
                    if (_bomLines[_bpi].toLowerCase().indexOf(_priceSearchTerm.toLowerCase()) !== -1) {
                        (_bomLines[_bpi].match(/\b\d{5,8}\b/g) || []).forEach(function(n) {
                            if (_priceMatNums.indexOf(n) === -1) _priceMatNums.push(n);
                        });
                    }
                }
            }
        }
        const _priceMatch = _priceKw && _priceMatNums.length > 0;
        if (_priceMatch) {
            if (!_skipUserHistoryPush) {
                window._ganttQaHistory.push({ role: 'user', text: question }); input.value = '';
                if (window._ganttQaRecordQuestionFreq) window._ganttQaRecordQuestionFreq(question);
            }
            const _priceMats = _priceMatNums.slice(0, 3); // 최대 3건
            window._ganttQaHistory.push({ role: 'ai', text: '⏳ ' + (_priceMats.length > 1
                ? window._t('SAP에서 자재 ' + _priceMats.length + '건 가격 조회 중...', 'Looking up price for ' + _priceMats.length + ' materials in SAP...')
                : window._t('SAP MM03에서 가격을 조회하는 중...', 'Looking up price in SAP MM03...')), pending: true });
            window._renderGanttQaMessages();
            let priceReply;
            try {
                const _priceResults = [];
                for (let _pi = 0; _pi < _priceMats.length; _pi++) {
                    const res = await window._withTimeout(
                        fetch('http://127.0.0.1:5000/sap-material-price?material=' + encodeURIComponent(_priceMats[_pi])), 50000,
                        window._t('SAP 가격 조회 시간 초과', 'SAP price lookup timed out')
                    );
                    const data = await res.json();
                    _priceResults.push(data.ok ? (window._fxAnnotateKrwText || String)(String(data.text || '').replace(/^ {3}/gm, '• ')) : ('⚠️ ' + _priceMats[_pi] + ': ' + (data.error || window._t('가격 조회 실패', 'Price lookup failed'))));
                }
                priceReply = _priceResults.join('\n\n---\n\n');
                if (_priceMatNums.length > 3) {
                    priceReply += '\n\n💡 ' + window._t('자재 ' + (_priceMatNums.length - 3) + '건은 조회 개수 제한(3건)으로 생략되었습니다.', (_priceMatNums.length - 3) + ' more material(s) not shown (limit: 3).');
                }
            } catch (e) {
                priceReply = '⚠️ ' + window._t('가격 조회 실패: ', 'Price lookup failed: ') + (e && e.message ? e.message : e);
            }
            window._ganttQaHistory.pop();
            window._ganttQaHistory.push({ role: 'ai', text: priceReply });
            window._renderGanttQaMessages();
            input.focus();
            return;
        }

        // 💰🚫🤖 [2026-09-22 신규, 사용자 요청] "팀운영비/팀비/복리후생비" 확인 — SAP ZCO021
        //    ("코텍 예실레포트")에서 팀별 "550203 복리후생비-팀운영비" 행을 그대로 읽어온다.
        //    위 BOM/사용처/ZMM009 블록과 달리 자재번호가 아니라 팀 이름으로 트리거되므로
        //    별도 정규식을 쓴다. 팀을 특정 못 하면(예: "팀운영비 확인해줘"만) AI에게 맡기지
        //    않고 드롭다운으로 되묻는다(window._ganttQaShowTeamBudgetDropdown, 위 320번째 줄
        //    근처). ⚠️ sap_bridge_32.py의 fetch_team_budget()은 사용자가 준 SAP GUI "기록 및
        //    재생" 매크로 + 스크린샷 기반으로 구현했지만 실환경 미검증(unverified) — 실패
        //    사유를 그대로 보여주므로(방어 설계) 실패하면 그 메시지로 원인을 좁힐 수 있다.
        const _teamBudgetRe = /(팀\s*운영비|팀비|복리후생비)/;
        if (_teamBudgetRe.test(question)) {
            let _teamBudgetTeam = '';
            const _teamNumMatch = question.match(/개발\s*([1-9])\s*팀/);
            if (_teamNumMatch) {
                _teamBudgetTeam = '개발' + _teamNumMatch[1] + '팀';
            } else if (/시제품/.test(question)) {
                _teamBudgetTeam = '시제품팀';
            } else {
                const _foundTeam = (window._TEAM_BUDGET_TEAMS || []).find(function(t) { return question.indexOf(t) !== -1; });
                if (_foundTeam) _teamBudgetTeam = _foundTeam;
            }

            // 💡 [2026-09-22 신규, 사용자 요청 "1~6월까지"] 기간 범위 — "1~6월"/"1월~6월"/"1-6월"
            //    같은 표현이 있으면 시작/종료 월을 뽑는다(없으면 백엔드 기본값인 1~12월 그대로).
            let _teamBudgetFrom = '', _teamBudgetTo = '';
            const _periodMatch = question.match(/(\d{1,2})\s*월?\s*[~\-]\s*(\d{1,2})\s*월/);
            if (_periodMatch) {
                const f = parseInt(_periodMatch[1], 10), t = parseInt(_periodMatch[2], 10);
                if (f >= 1 && f <= 12) _teamBudgetFrom = String(f);
                if (t >= 1 && t <= 12) _teamBudgetTo = String(t);
            }

            if (!_teamBudgetTeam) {
                if (!_skipUserHistoryPush) { window._ganttQaHistory.push({ role: 'user', text: question }); input.value = ''; }
                window._ganttQaShowTeamBudgetDropdown(_periodMatch ? _periodMatch[0] + '까지' : '');
                window._renderGanttQaMessages();
                input.focus();
                return;
            }

            if (!_skipUserHistoryPush) {
                window._ganttQaHistory.push({ role: 'user', text: question }); input.value = '';
                if (window._ganttQaRecordQuestionFreq) window._ganttQaRecordQuestionFreq(question); // 위 BOM 블록과 같은 이유(2026-09-23)
            }
            const _periodLabel = (_teamBudgetFrom && _teamBudgetTo) ? `${_teamBudgetFrom}~${_teamBudgetTo}월 ` : '';
            window._ganttQaHistory.push({ role: 'ai', text: '⏳ ' + window._t(`SAP에서 "${_teamBudgetTeam}" ${_periodLabel}팀운영비를 조회하는 중...`, `Looking up "${_teamBudgetTeam}" ${_periodLabel}team budget in SAP...`), pending: true });
            window._renderGanttQaMessages();
            let teamBudgetReply;
            try {
                let url = 'http://127.0.0.1:5000/sap-team-budget?team=' + encodeURIComponent(_teamBudgetTeam);
                if (_teamBudgetFrom) url += '&from=' + encodeURIComponent(_teamBudgetFrom);
                if (_teamBudgetTo) url += '&to=' + encodeURIComponent(_teamBudgetTo);
                const res = await fetch(url);
                const data = await res.json();
                if (data.ok) {
                    const lines = (data.values || []).map(function(v) { return `${v.label}: ${v.value}`; });
                    teamBudgetReply = `💰 **${data.team}** (${data.periodFrom}~${data.periodTo}월) — ${data.account}\n` + lines.join('\n');
                } else {
                    teamBudgetReply = '⚠️ ' + (data.error || window._t('팀운영비 조회 실패', 'Team budget lookup failed'));
                }
            } catch (e) {
                teamBudgetReply = '⚠️ ' + window._t('팀운영비 조회 실패: ', 'Team budget lookup failed: ') + (e && e.message ? e.message : e);
            }
            window._ganttQaHistory.pop();
            window._ganttQaHistory.push({ role: 'ai', text: teamBudgetReply });
            window._renderGanttQaMessages();
            input.focus();
            return;
        }

        // 📋🚫🤖 [2026-10-01 신규] 예약 조회 (MB23) — "예약번호 12345 조회"
        const _reservationHit = window._sapCapKwHit ? window._sapCapKwHit(question, 'mb23') : false;
        const _reservationNumMatch = _reservationHit && (question.match(/\b\d{7,10}\b/) || [])[0];
        if (_reservationHit && _reservationNumMatch) {
            if (!_skipUserHistoryPush) { window._ganttQaHistory.push({ role: 'user', text: question }); input.value = ''; if (window._ganttQaRecordQuestionFreq) window._ganttQaRecordQuestionFreq(question); }
            window._ganttQaHistory.push({ role: 'ai', text: '⏳ ' + window._t('MB23 예약 조회 중...', 'Looking up reservation in MB23...'), pending: true });
            window._renderGanttQaMessages();
            let resvReply;
            try {
                const res = await window._withTimeout(fetch('http://127.0.0.1:5000/sap-reservation?rsnum=' + encodeURIComponent(_reservationNumMatch)), 35000, window._t('예약 조회 시간 초과', 'Reservation lookup timed out'));
                const data = await res.json();
                resvReply = data.ok ? (data.title ? '**' + data.title + '**\n\n' : '') + (data.table || window._t('결과 없음', 'No results')) : '⚠️ ' + (data.error || window._t('예약 조회 실패', 'Reservation lookup failed'));
            } catch(e) { resvReply = '⚠️ ' + (e && e.message ? e.message : e); }
            window._ganttQaHistory.pop();
            window._ganttQaHistory.push({ role: 'ai', text: resvReply });
            window._renderGanttQaMessages(); input.focus(); return;
        }

        // 🔀🚫🤖 [2026-10-01 신규] BOM 비교 (CS14) — "자재1 자재2 BOM 비교"
        // 🔍🚫🤖 [2026-11-02 신규, 사용자 요청] "999001 제품에 사용된 패널명 확인해줘"
        //    BOM 을 **다단계로** 전개해 그 종류의 부품만 집어 준다(AI 안 씀 — 자재그룹으로 가른다).
        //    ⚠️ BOM 전개 블록(_aiFetchSapContext 의 bomMatch)보다 **먼저** 와야 한다. 안 그러면
        //       494행짜리 BOM 전체가 AI 에게 넘어가고, 사람이 물은 한 줄은 그 안에 묻힌다.
        let _bpKind = window._bomPartKindHit ? window._bomPartKindHit(question) : null;
        //  🔤 [2026-11-02] 종류 어휘에 없으면 **내역 구분자 이름**으로도 받는다 — 사람이 실제로
        //     쓰는 말이 그쪽이다("HN VBY1 명 확인해줘"). 어휘를 박지 않고 기존 카탈로그
        //     `MATGROUP_NAME_POS`(구분자 860개)를 그대로 쓴다.
        if (!_bpKind && window._bomSepHit) {
            const _bpSep = window._bomSepHit(question);
            if (_bpSep) _bpKind = window._bomSepKind(_bpSep);
        }
        const _bpIntent = window._sapCapKwHit ? window._sapCapKwHit(question, 'bom_part') : false;
        const _bpMat = (_bpKind && _bpIntent) ? ((question.match(/\b\d{5,8}\b/) || [])[0] || '') : '';
        if (_bpKind && _bpIntent && _bpMat) {
            if (!_skipUserHistoryPush) { window._ganttQaHistory.push({ role: 'user', text: question }); input.value = ''; if (window._ganttQaRecordQuestionFreq) window._ganttQaRecordQuestionFreq(question); }
            const _bpName = (window._currentLang === 'en') ? _bpKind.en : _bpKind.ko;
            window._ganttQaHistory.push({ role: 'ai', pending: true,
                text: '⏳ ' + window._t(_bpMat + ' BOM 다단계 전개 중… (30~90초) — ' + _bpName + '을(를) 찾습니다',
                                        'Exploding the BOM of ' + _bpMat + ' (multi-level, 30–90s) — looking for the ' + _bpName) });
            window._renderGanttQaMessages();
            let _bpReply = '', _bpFound = null;
            try {
                const _bpRes = await window.sapBomPartLookup(_bpMat, _bpKind, function (m) {
                    const last = window._ganttQaHistory[window._ganttQaHistory.length - 1];
                    if (last && last.pending) { last.text = '⏳ ' + m; window._renderGanttQaMessages(); }
                });
                //  찾았으면 **행 클릭 칩 표**로(사용자 요청 2026-11-02) — 0건·오류는 글 그대로.
                if (_bpRes && _bpRes.hits && _bpRes.hits.length) _bpFound = _bpRes;
                else _bpReply = window.bomPartLookupText(_bpRes);
            } catch (e) {
                _bpReply = '⚠️ ' + (e && e.message ? e.message : e);
                if (window._issueLog) window._issueLog('sap-bom-part', { material: _bpMat, kind: _bpKind.id, error: String(e && e.message || e) });
            }
            window._ganttQaHistory.pop();
            if (_bpFound && window._bomPartPushTable) window._bomPartPushTable(_bpFound);
            else window._ganttQaHistory.push({ role: 'ai', text: _bpReply || window.bomPartLookupText(_bpFound) });
            window._renderGanttQaMessages(); input.focus(); return;
        }

        const _bomCompareHit = window._sapCapKwHit ? window._sapCapKwHit(question, 'bom_compare') : false;
        const _bomCompareMats = _bomCompareHit ? (question.match(/\b(?=[A-Z0-9]*\d)[A-Z0-9]{5,18}\b/g) || []).filter(function(m) { return !/^\d+$/.test(m) || m.length >= 7; }) : [];
        if (_bomCompareHit && _bomCompareMats.length >= 2) {
            if (!_skipUserHistoryPush) { window._ganttQaHistory.push({ role: 'user', text: question }); input.value = ''; if (window._ganttQaRecordQuestionFreq) window._ganttQaRecordQuestionFreq(question); }
            window._ganttQaHistory.push({ role: 'ai', text: '⏳ ' + window._t('CS14 BOM 비교 중...', 'Comparing BOMs in CS14...'), pending: true });
            window._renderGanttQaMessages();
            const mode = /요약/.test(question) ? 'summary' : 'diff';
            let bomCmpReply;
            try {
                const res = await window._withTimeout(fetch('http://127.0.0.1:5000/sap-compare-bom?mat1=' + encodeURIComponent(_bomCompareMats[0]) + '&mat2=' + encodeURIComponent(_bomCompareMats[1]) + '&mode=' + mode), 45000, window._t('BOM 비교 시간 초과', 'BOM comparison timed out'));
                const data = await res.json();
                bomCmpReply = data.ok ? ('**BOM 비교: ' + data.mat1 + ' vs ' + data.mat2 + ' (' + (data.mode || '') + ')**\n\n' + (data.table || window._t('결과 없음', 'No results'))) : '⚠️ ' + (data.error || window._t('BOM 비교 실패', 'BOM comparison failed'));
            } catch(e) { bomCmpReply = '⚠️ ' + (e && e.message ? e.message : e); }
            window._ganttQaHistory.pop();
            window._ganttQaHistory.push({ role: 'ai', text: bomCmpReply });
            window._renderGanttQaMessages(); input.focus(); return;
        }

        // 📜🚫🤖 [2026-10-01 신규] 자재마스터 변경이력 (ZCO037) — "자재번호 변경이력"
        const _chgHistHit = window._sapCapKwHit ? window._sapCapKwHit(question, 'zco037') : false;
        const _chgHistMat = _chgHistHit && (question.match(/\b(?=[A-Z0-9]*\d)[A-Z0-9]{5,18}\b/) || [])[0];
        if (_chgHistHit && _chgHistMat) {
            if (!_skipUserHistoryPush) { window._ganttQaHistory.push({ role: 'user', text: question }); input.value = ''; if (window._ganttQaRecordQuestionFreq) window._ganttQaRecordQuestionFreq(question); }
            window._ganttQaHistory.push({ role: 'ai', text: '⏳ ' + window._t('ZCO037 변경이력 조회 중...', 'Looking up change history in ZCO037...'), pending: true });
            window._renderGanttQaMessages();
            let chgReply, _chgRawHtml = null;   // [2026-10-02] 카드/표 HTML 경로
            try {
                const res = await window._withTimeout(fetch('http://127.0.0.1:5000/sap-material-change-history?material=' + encodeURIComponent(_chgHistMat)), 35000, window._t('변경이력 조회 시간 초과', 'Change history lookup timed out'));
                const data = await res.json();
                if (data.ok) {
                    // [2026-10-02] rowCount·조회기준을 같이 보여준다 — "1건뿐"인지 "더 있는데 안 보이는"지 판별용
                    var _chgTitle = '🔧 ' + window._t('상태변경이력', 'Status change history') + ' — ' + _chgHistMat;
                    var _chgMeta  = (data.basis ? data.basis : '') + (data.rowCount != null ? ' · ' + data.rowCount + window._t('건', ' rows') : '');
                    var _chgHtml  = window._ganttQaFormatSapRecord
                        ? window._ganttQaFormatSapRecord('chghist', _chgTitle + (_chgMeta ? '  (' + _chgMeta.trim() + ')' : ''), data.table)
                        : null;
                    if (_chgHtml) { _chgRawHtml = _chgHtml; chgReply = null; }
                    else chgReply = '**' + _chgHistMat + ' 변경이력**\n\n' + (data.table || window._t('결과 없음', 'No results'));
                } else {
                    chgReply = '⚠️ ' + (data.error || window._t('변경이력 조회 실패', 'Change history lookup failed'));
                }
            } catch(e) { chgReply = '⚠️ ' + (e && e.message ? e.message : e); }
            window._ganttQaHistory.pop();
            window._ganttQaHistory.push(_chgRawHtml
                ? { role: 'ai', text: _chgRawHtml, rawHtml: true }
                : { role: 'ai', text: chgReply });
            window._renderGanttQaMessages(); input.focus(); return;
        }

        // 🚚🚫🤖 [2026-10-01 신규] 납품 내역 (ZSD027) — "자재번호 납품 내역"
        // [2026-12-10] 자재번호 자리는 숫자가 하나는 있어야 한다 — 'STELLAR 샘플 출하 수량' 의 STELLAR 를 자재로 집어 ZSD027 화면 덤프만 냈다(같은 꼴 5곳 같이)
        const _delivHit = window._sapCapKwHit ? window._sapCapKwHit(question, 'zsd027') : false;
        const _delivMat = _delivHit && (question.match(/\b(?=[A-Z0-9]*\d)[A-Z0-9]{5,18}\b/) || [])[0];
        if (_delivHit && _delivMat) {
            if (!_skipUserHistoryPush) { window._ganttQaHistory.push({ role: 'user', text: question }); input.value = ''; if (window._ganttQaRecordQuestionFreq) window._ganttQaRecordQuestionFreq(question); }
            window._ganttQaHistory.push({ role: 'ai', text: '⏳ ' + window._t('ZSD027 납품 내역 조회 중...', 'Looking up delivery history in ZSD027...'), pending: true });
            window._renderGanttQaMessages();
            let delivReply;
            try {
                const res = await window._withTimeout(fetch('http://127.0.0.1:5000/sap-delivery-history?material=' + encodeURIComponent(_delivMat)), 35000, window._t('납품 내역 조회 시간 초과', 'Delivery history lookup timed out'));
                const data = await res.json();
                delivReply = data.ok ? ('**' + _delivMat + ' 납품 내역**\n\n' + (data.table || window._t('결과 없음', 'No results'))) : '⚠️ ' + (data.error || window._t('납품 내역 조회 실패', 'Delivery history lookup failed'));
            } catch(e) { delivReply = '⚠️ ' + (e && e.message ? e.message : e); }
            window._ganttQaHistory.pop();
            window._ganttQaHistory.push({ role: 'ai', text: delivReply });
            window._renderGanttQaMessages(); input.focus(); return;
        }

        // 🛒🚫🤖 [2026-10-01 신규] 구매 정보 레코드 (ZMM006) — "자재번호 구매정보"
        const _purchInfoHit = window._sapCapKwHit ? window._sapCapKwHit(question, 'zmm006') : false;
        const _purchInfoMat = _purchInfoHit && (question.match(/\b(?=[A-Z0-9]*\d)[A-Z0-9]{5,18}\b/) || [])[0];
        if (_purchInfoHit && _purchInfoMat) {
            if (!_skipUserHistoryPush) { window._ganttQaHistory.push({ role: 'user', text: question }); input.value = ''; if (window._ganttQaRecordQuestionFreq) window._ganttQaRecordQuestionFreq(question); }
            window._ganttQaHistory.push({ role: 'ai', text: '⏳ ' + window._t('ZMM006 구매정보 조회 중...', 'Looking up purchase info records in ZMM006...'), pending: true });
            window._renderGanttQaMessages();
            let purchReply, _purRawHtml = null;   // [2026-10-02] 카드/표 HTML 경로
            try {
                const res = await window._withTimeout(fetch('http://127.0.0.1:5000/sap-purchase-info?material=' + encodeURIComponent(_purchInfoMat)), 35000, window._t('구매정보 조회 시간 초과', 'Purchase info lookup timed out'));
                const data = await res.json();
                if (data.ok) {
                    var _purTitle = '🛒 ' + window._t('구매정보 레코드', 'Purchase info record') + ' — ' + _purchInfoMat;
                    var _purHtml  = window._ganttQaFormatSapRecord
                        ? window._ganttQaFormatSapRecord('purchaseinfo', _purTitle, data.table)
                        : null;
                    if (_purHtml) { _purRawHtml = _purHtml; purchReply = null; }
                    else purchReply = '**' + _purchInfoMat + ' 구매정보레코드**\n\n' + (data.table || window._t('결과 없음', 'No results'));
                } else {
                    purchReply = '⚠️ ' + (data.error || window._t('구매정보 조회 실패', 'Purchase info lookup failed'));
                }
            } catch(e) { purchReply = '⚠️ ' + (e && e.message ? e.message : e); }
            window._ganttQaHistory.pop();
            window._ganttQaHistory.push(_purRawHtml
                ? { role: 'ai', text: _purRawHtml, rawHtml: true }
                : { role: 'ai', text: purchReply });
            window._renderGanttQaMessages(); input.focus(); return;
        }

        // 🏭🚫🤖 [2026-10-01 신규] 공급업체 상세 조회 (ZMM005) — "자재번호 공급업체 조회해줘"
        //    MM03 구매탭 → LIFNR 추출 → ZMM005 협력사 정보 조회.
        //    표시: 업체명/번호/주소/전화/담당자/사업자번호/이메일 전체.
        const _vendorHit = window._sapCapKwHit ? window._sapCapKwHit(question, 'zmm005') : /공급업체|공급 업체|협력사|벤더/.test(question);
        const _vendorMat = _vendorHit && (question.match(/\b(?=[A-Z0-9]*\d)[A-Z0-9]{5,18}\b/) || [])[0];
        if (_vendorHit && _vendorMat) {
            if (!_skipUserHistoryPush) { window._ganttQaHistory.push({ role: 'user', text: question }); input.value = ''; if (window._ganttQaRecordQuestionFreq) window._ganttQaRecordQuestionFreq(question); }
            window._ganttQaHistory.push({ role: 'ai', text: '⏳ ' + window._t('MM03→ZMM005 공급업체 정보 조회 중...', 'Looking up vendor info via MM03→ZMM005...'), pending: true });
            window._renderGanttQaMessages();
            let vendorReply;
            try {
                const res = await window._withTimeout(fetch('http://127.0.0.1:5000/sap-vendor-info?material=' + encodeURIComponent(_vendorMat)), 65000, window._t('공급업체 조회 시간 초과', 'Vendor lookup timed out'));
                const data = await res.json();
                if (data.ok && data.vendor) {
                    const v = data.vendor;
                    const _en = window._currentLang === 'en';
                    const _rows = [
                        [_en ? 'Vendor No.' : '업체번호(LIFNR)', v.lifnr],
                        [_en ? 'Name' : '업체명', v.name],
                        [_en ? 'Address' : '주소', v.address],
                        [_en ? 'Tel' : '전화', v.tel],
                        [_en ? 'Manager' : '담당자', v.representative],
                        [_en ? 'Business Reg.' : '사업자번호', v.stcd2],
                        [_en ? 'Email' : '이메일', v.email],
                    ].filter(function(r) { return r[1]; });
                    const _table = _rows.map(function(r) { return r[0] + ': ' + r[1]; }).join('\n');
                    vendorReply = '**' + window._t('공급업체 정보', 'Vendor Info') + ' (' + _vendorMat + ')**\n\n' + _table;
                    // [2026-10-13] 스캔 결과(scanText/fullScanText)는 사용자 요청으로 표시하지 않음 — 대부분 불필요한 값
                } else if (data.ok) {
                    // 🆕 [2026-10-13, 사용자 요청] 공급사코드가 비어 있어도 "못 찾았다"로 끝내지 않는다 — 있는 정보(제조자
                    //    부품 번호 등)와 스캔 전체를 보여준다. 예: 자재 106188은 공급사코드/공급사가 비고 제조자 부품 번호에 업체명이 있음.
                    const _facts = [];
                    if (data.mfrPartNo) _facts.push((window._currentLang === 'en' ? 'Mfr part no. (maybe vendor name): ' : '제조자 부품 번호(업체명일 수 있음): ') + data.mfrPartNo);
                    if (data.mfr) _facts.push((window._currentLang === 'en' ? 'Manufacturer: ' : '제조자: ') + data.mfr);
                    vendorReply = '⚠️ ' + window._t('자재 ' + _vendorMat + '의 공급업체(공급사코드)를 확정하지 못했습니다', 'Could not determine the vendor for ' + _vendorMat)
                        + ' — ' + (data.problems || []).join(' / ')
                        + (/^50\d{4}$/.test(_vendorMat) ? window._t('\n\n50으로 시작하는 코드는 완제품이라 사 오는 업체가 없는 것이 보통입니다. 부품의 공급업체를 보려면 부품 코드로 물어 주세요.', '\n\n50xxxx is a finished product, so a vendor is usually not set.') : '')
                        + (_facts.length ? '\n\n' + _facts.join('\n') : '');
                } else {
                    vendorReply = '⚠️ ' + (data.error || window._t('공급업체 조회 실패', 'Vendor lookup failed'));
                }
            } catch(e) { vendorReply = '⚠️ ' + (e && e.message ? e.message : e); }
            // 💲 [2026-12-11 실측] "302143 자재 단가랑 공급업체 알려줘" — 공급업체만 답하고 단가는 빠졌다. 단가·가격도 물으면 가격 조회를 이어서 붙인다
            if (/단가|가격|얼마|price|cost/i.test(question)) {
                try {
                    const resP = await window._withTimeout(fetch('http://127.0.0.1:5000/sap-material-price?material=' + encodeURIComponent(_vendorMat)), 50000, window._t('SAP 가격 조회 시간 초과', 'SAP price lookup timed out'));
                    const dP = await resP.json();
                    vendorReply += '\n\n---\n\n' + (dP.ok ? (window._fxAnnotateKrwText || String)(String(dP.text || '').replace(/^ {3}/gm, '• ')) : '⚠️ ' + window._t('가격 조회 실패: ', 'Price lookup failed: ') + (dP.error || ''));
                } catch (eP) { vendorReply += '\n\n⚠️ ' + window._t('가격 조회 실패: ', 'Price lookup failed: ') + (eP && eP.message ? eP.message : eP); }
            }
            window._ganttQaHistory.pop();
            window._ganttQaHistory.push({ role: 'ai', text: vendorReply });
            window._renderGanttQaMessages(); input.focus(); return;
        }

        // 🏭🚫🤖 [2026-10-01 신규] 생산 오더 조회 (CO03) — "오더번호 생산오더 조회"
        const _prodOrdHit = window._sapCapKwHit ? window._sapCapKwHit(question, 'co03') : false;
        const _prodOrdNum = _prodOrdHit && (question.match(/\b\d{6,12}\b/) || [])[0];
        if (_prodOrdHit && _prodOrdNum) {
            if (!_skipUserHistoryPush) { window._ganttQaHistory.push({ role: 'user', text: question }); input.value = ''; if (window._ganttQaRecordQuestionFreq) window._ganttQaRecordQuestionFreq(question); }
            window._ganttQaHistory.push({ role: 'ai', text: '⏳ ' + window._t('CO03 생산오더 조회 중...', 'Looking up production order in CO03...'), pending: true });
            window._renderGanttQaMessages();
            let prodOrdReply;
            try {
                const res = await window._withTimeout(fetch('http://127.0.0.1:5000/sap-production-order?aufnr=' + encodeURIComponent(_prodOrdNum)), 35000, window._t('생산오더 조회 시간 초과', 'Production order lookup timed out'));
                const data = await res.json();
                prodOrdReply = data.ok ? ((data.title ? '**' + data.title + '**\n\n' : '') + (data.table || window._t('결과 없음', 'No results'))) : '⚠️ ' + (data.error || window._t('생산오더 조회 실패', 'Production order lookup failed'));
            } catch(e) { prodOrdReply = '⚠️ ' + (e && e.message ? e.message : e); }
            window._ganttQaHistory.pop();
            window._ganttQaHistory.push({ role: 'ai', text: prodOrdReply });
            window._renderGanttQaMessages(); input.focus(); return;
        }

        // 📊🚫🤖 [2026-10-01 신규] 생산오더 목록 (COOIS) — "자재번호 생산오더 목록"
        const _cooisHit = window._sapCapKwHit ? window._sapCapKwHit(question, 'coois') : false;
        const _cooisMat = _cooisHit && !_prodOrdHit && (question.match(/\b(?=[A-Z0-9]*\d)[A-Z0-9]{5,18}\b/) || [])[0];
        if (_cooisHit && _cooisMat) {
            if (!_skipUserHistoryPush) { window._ganttQaHistory.push({ role: 'user', text: question }); input.value = ''; if (window._ganttQaRecordQuestionFreq) window._ganttQaRecordQuestionFreq(question); }
            window._ganttQaHistory.push({ role: 'ai', text: '⏳ ' + window._t('COOIS 생산오더 목록 조회 중...', 'Looking up production orders in COOIS...'), pending: true });
            window._renderGanttQaMessages();
            let cooisReply;
            try {
                const res = await window._withTimeout(fetch('http://127.0.0.1:5000/sap-production-orders?material=' + encodeURIComponent(_cooisMat)), 45000, window._t('COOIS 조회 시간 초과', 'COOIS lookup timed out'));
                const data = await res.json();
                cooisReply = data.ok ? ('**' + _cooisMat + ' 생산오더 목록**\n\n' + (data.table || window._t('결과 없음', 'No results'))) : '⚠️ ' + (data.error || window._t('COOIS 조회 실패', 'COOIS lookup failed'));
            } catch(e) { cooisReply = '⚠️ ' + (e && e.message ? e.message : e); }
            window._ganttQaHistory.pop();
            window._ganttQaHistory.push({ role: 'ai', text: cooisReply });
            window._renderGanttQaMessages(); input.focus(); return;
        }

        // 🪟🚫🤖 [2026-10-02 신규, 사용자 요청 "윈도우 화면 덤프해줘도 자주쓰는 질문에 넣어줘"]
        //    바로 아래 "SAP 화면 덤프"의 **Windows 판**. ZMM019 청구서출력이 띄우는 인쇄/저장 창은
        //    SAP 창이 아니라 Win32 대화상자(#32770)라서 SAP 트리 덤프에는 아예 안 나온다 —
        //    저장 창이 떠 있는 상태로 뜬 SAP 덤프에 "팝업 없음"으로 찍힌 걸로 확인됐다(실측).
        //    ⚠️ 반드시 screendump 블록보다 **먼저** 와야 한다: screendump의 kw에 '덤프'가 있어
        //    "윈도우 화면 덤프해줘"가 그쪽으로 먼저 걸려버린다. 어휘는 js/32 카탈로그(데이터)에
        //    두되, 구체적인 쪽을 먼저 보는 **우선순위는 이 호출 순서로** 준다.
        //    ⚠️ 백엔드가 SAP 세션을 안 쓰므로, 네이티브 모달이 SAP COM을 막고 있는 그 순간에도 된다.
        const _winDumpHit = window._sapCapKwHit
            ? window._sapCapKwHit(question, 'windump')
            : /(윈도우|windows|win)\s*(화면\s*)?덤프|대화상자\s*덤프|창\s*덤프|팝업\s*덤프/i.test(question);
        if (_winDumpHit) {
            if (!_skipUserHistoryPush) {
                window._ganttQaHistory.push({ role: 'user', text: question }); input.value = '';
                // AI를 안 거치는 로컬 명령은 여기서 직접 기록해야 "자주 쓰는 질문"에 쌓인다
                // (docs/ai-qa.md — 빈도 기록은 AI 호출 직전 한 곳에서만 일어난다)
                if (window._ganttQaRecordQuestionFreq) window._ganttQaRecordQuestionFreq(question);
            }
            window._ganttQaHistory.push({ role: 'ai', pending: true, text: '⏳ ' + window._t('지금 떠 있는 Windows 대화상자를 덤프하는 중...', 'Dumping the open Windows dialogs...') });
            window._renderGanttQaMessages();
            let _winDumpReply;
            try {
                const _wdRes = await window._withTimeout(
                    fetch('http://127.0.0.1:5000/sap-dump-windows'), 35000,
                    window._t('Windows 대화상자 덤프 시간 초과', 'Windows dialog dump timed out')
                );
                const _wdData = await _wdRes.json();
                if (_wdData.ok) {
                    let _wdSavedHtml = '';
                    if (_wdData.savedPath) {
                        const _wdFolder = _wdData.savedPath.replace(/[/\\][^/\\]+$/, '') || _wdData.savedPath;
                        const _wdBtn = 'display:inline-block;margin-top:4px;padding:2px 8px;border:1px solid #888;border-radius:4px;cursor:pointer;font-size:12px;background:#f5f5f5;';
                        _wdSavedHtml = '<br><br>📁 ' + window._t('파일로도 저장됨', 'Also saved to file') + ': '
                            + '<span style="font-family:monospace;font-size:11px;">' + _wdData.savedPath + '</span> '
                            + '<button style="' + _wdBtn + '" onclick="fetch(\'http://127.0.0.1:5000/sap-open-folder?path=' + encodeURIComponent(_wdFolder) + '\').catch(function(){});">'
                            + '📂 ' + window._t('폴더 열기', 'Open folder') + '</button>';
                    }
                    const _wdText = (_wdData.text || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
                    window._ganttQaHistory.pop();
                    window._ganttQaHistory.push({ role: 'ai', rawHtml: true,
                        text: '<pre style="white-space:pre-wrap;word-break:break-all;font-size:11px;margin:0;">' + _wdText + '</pre>' + _wdSavedHtml });
                    window._renderGanttQaMessages(); input.focus(); return;
                }
                _winDumpReply = '⚠️ ' + (_wdData.error || window._t('Windows 대화상자 덤프 실패', 'Windows dialog dump failed'));
            } catch (e) {
                _winDumpReply = '⚠️ ' + window._t('Windows 대화상자 덤프 실패: ', 'Windows dialog dump failed: ') + (e && e.message ? e.message : e);
            }
            window._ganttQaHistory.pop();
            window._ganttQaHistory.push({ role: 'ai', text: _winDumpReply });
            window._renderGanttQaMessages(); input.focus(); return;
        }

        // 🔧🚫🤖 [2026-09-23 신규, "SAP 마스터" 사용자 요청] "SAP 화면 덤프해줘"/"화면 구조 확인해줘"
        //    — 새 SAP 기능을 붙일 때마다 사용자가 준 매크로(.vbs)를 사람이 해석해서 필드 ID를
        //    추측해오던 방식(팀운영비 기간지정 버그가 그 부작용) 대신, 지금 열려 있는 SAP 화면의
        //    GuiComponent 트리 전체(Id/Type/Text)를 그대로 읽어와 채팅에 보여주는 진단 전용
        //    로컬 명령. AI를 거치지 않고(추측 없음) sap_bridge_32.py의 dump_screen_tree()를
        //    그대로 호출 — docs/sap-lookup.md "화면 트리 덤프" 절 참고.
        // 🗣 [2026-09-28 사용자 지적 "SAP 덤프해줘는 왜 못 알아듣나 — 하드코딩인가?"] 맞다. 트리거가
        //    이 자리에 정규식으로 박혀 있어서 목록에 없는 표현은 전부 못 알아들었다. 이제 어휘는
        //    카탈로그(js/32의 SAP_CAPABILITIES[].kw, 데이터)에 두고 여기선 그걸 읽기만 한다 —
        //    새 표현은 카탈로그에 한 줄 추가하면 되고 코드는 안 건드린다(CLAUDE.md 하드코딩 지양).
        //    ⚠️ 카탈로그가 아직 로드 안 된 상황을 대비해 예전 정규식을 폴백으로 남겨둔다.
        const _screenDumpRe = /(화면\s*덤프|트리\s*덤프|화면\s*구조|필드\s*id|필드\s*아이디)/i;
        const _screenDumpHit = window._sapCapKwHit
            ? window._sapCapKwHit(question, 'screendump')
            : _screenDumpRe.test(question);
        if (_screenDumpHit) {
            if (!_skipUserHistoryPush) {
                window._ganttQaHistory.push({ role: 'user', text: question }); input.value = '';
                if (window._ganttQaRecordQuestionFreq) window._ganttQaRecordQuestionFreq(question); // 위 BOM 블록과 같은 이유(2026-09-23)
            }
            window._ganttQaHistory.push({ role: 'ai', text: '⏳ ' + window._t('지금 SAP 화면의 구조를 덤프하는 중...', 'Dumping the current SAP screen structure...'), pending: true });
            window._renderGanttQaMessages();
            let dumpReply;
            try {
                const res = await window._withTimeout(
                    fetch('http://127.0.0.1:5000/sap-dump-screen'), 30000,
                    window._t('SAP 화면 덤프 시간 초과', 'SAP screen dump timed out')
                );
                const data = await res.json();
                if (data.ok) {
                    let _dumpSavedHtml = '';
                    if (data.savedPath) {
                        // 파일이 있는 폴더 경로 추출 (마지막 \ 또는 / 앞까지)
                        const _sp = data.savedPath;
                        const _folderPath = _sp.replace(/[/\\][^/\\]+$/, '') || _sp;
                        const _btnStyle = 'display:inline-block;margin-top:4px;padding:2px 8px;border:1px solid #888;border-radius:4px;cursor:pointer;font-size:12px;background:#f5f5f5;';
                        _dumpSavedHtml = '<br><br>📁 '
                            + window._t('파일로도 저장됨', 'Also saved to file') + ': '
                            + '<span style="font-family:monospace;font-size:11px;">' + _sp + '</span> '
                            + '<button style="' + _btnStyle + '" onclick="fetch(\'http://127.0.0.1:5000/sap-open-folder?path=' + encodeURIComponent(_folderPath) + '\').catch(function(){});">'
                            + '📂 ' + window._t('폴더 열기', 'Open folder') + '</button>';
                    }
                    const _dumpText = (data.text || '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
                    window._ganttQaHistory.pop();
                    window._ganttQaHistory.push({ role: 'ai', text: '<pre style="white-space:pre-wrap;word-break:break-all;font-size:11px;margin:0;">' + _dumpText + '</pre>' + _dumpSavedHtml, rawHtml: true });
                    window._renderGanttQaMessages();
                    input.focus();
                    return;
                } else {
                    dumpReply = '⚠️ ' + (data.error || window._t('화면 덤프 실패', 'Screen dump failed'));
                }
            } catch (e) {
                dumpReply = '⚠️ ' + window._t('화면 덤프 실패: ', 'Screen dump failed: ') + (e && e.message ? e.message : e);
            }
            window._ganttQaHistory.pop();
            window._ganttQaHistory.push({ role: 'ai', text: dumpReply });
            window._renderGanttQaMessages();
            input.focus();
            return;
        }

        // 📦🚫🤖 [2026-09-22 신규, 사용자 요청] "발주서 출력하고 나면 자재 입고 처리를 연속으로
        //    해야하는데" — ZMM062 자재 입고 처리(post_goods_receipt, sap_bridge_32.py). 위
        //    _ganttQaRunPoBatchAutomatically가 발주 완료 직후 확인 버튼으로 먼저 물어보는 게
        //    주 경로지만, "나중에 하게 되면 구매오더 번호를 물어봐야" 한다는 사용자 지적대로
        //    독립적으로도 트리거된다 — 메시지에 오더번호(8~12자리 숫자)가 있으면 바로 쓰고,
        //    없으면 최근 발주 목록(window._ganttQaLastGrCandidates)에서 고르거나, 그것도 없으면
        //    번호를 직접 물어본다(다음 메시지가 순수 숫자면 그 답으로 간주).
        // ⚠️ 이건 조회가 아니라 실제 SAP 전기(POSTING)다 — 실패해도 원인 메시지를 그대로 보여줌.
        if (window._ganttQaPendingGrEbelnAsk) {
            const _ebelnAnswer = (question.match(/\b\d{8,12}\b/) || [])[0];
            window._ganttQaPendingGrEbelnAsk = false;
            if (_ebelnAnswer) {
                if (!_skipUserHistoryPush) { window._ganttQaHistory.push({ role: 'user', text: question }); input.value = ''; }
                await window._ganttQaRunGoodsReceipt(_ebelnAnswer);
                input.focus();
                return;
            }
            // 숫자가 아니면 답이 아니라 다른 질문일 수 있으므로 pending만 풀고 계속 진행.
        }
        // 🔍🚫🤖 [2026-10-28 신규] "입고 확인/조회/됐어" — 전기 없는 읽기 전용 상태 조회.
        //    "입고 처리" 쓰기 트리거(바로 아래)보다 먼저 검사해야 "입고 처리 됐는지 확인해줘"
        //    같은 문장이 실수로 전기 트리거로 안 빠진다. 선택사항(미완료/완료/전체)은 문장에
        //    있으면 그대로 쓰고, 없으면 기본 전체로 미완료/완료 품목을 한 화면에 같이 보여준다.
        if (/입고\s*(처리)?\s*(확인|조회|상태|됐|되었|보여)/.test(question) && !/입고\s*처리\s*(해|할|하|해줘|해줄)/.test(question)) {
            if (!_skipUserHistoryPush && window._ganttQaRecordQuestionFreq) window._ganttQaRecordQuestionFreq(question);
            const _grStatusEbeln = (question.match(/\b\d{8,12}\b/) || [])[0] ||
                (window._ganttQaLastGrCandidates && window._ganttQaLastGrCandidates.length === 1 ? window._ganttQaLastGrCandidates[0] : null);
            if (_grStatusEbeln) {
                const _grMode = /완료(?!.*미완료)/.test(question) ? '완료' : (/미완료/.test(question) ? '미완료' : '전체');
                if (!_skipUserHistoryPush) { window._ganttQaHistory.push({ role: 'user', text: question }); input.value = ''; }
                await window._ganttQaCheckGoodsReceiptStatus(_grStatusEbeln, _grMode);
                input.focus();
                return;
            }
            if (!_skipUserHistoryPush) { window._ganttQaHistory.push({ role: 'user', text: question }); input.value = ''; }
            window._ganttQaHistory.push({ role: 'ai', text: window._t(
                '🔍 어느 구매오더 번호의 입고 상태를 확인할까요? (번호를 알려주세요)',
                '🔍 Which purchase order number should I check goods receipt status for?'
            )});
            window._ganttQaPendingGrStatusAsk = true; // ⚠️ _ganttQaPendingGrEbelnAsk(쓰기용)는 켜지 않는다 —
                // 그걸 켜면 위쪽(이미 지나간) pendingGrEbelnAsk 분기가 다음 메시지를 "입고 처리"로
                // 가로채 버린다. 숫자 답은 아래 pendingGrStatusAsk 블록이 받는다.
            window._renderGanttQaMessages();
            input.focus();
            return;
        }
        if (window._ganttQaPendingGrStatusAsk) {
            const _ebelnAnswer2 = (question.match(/\b\d{8,12}\b/) || [])[0];
            window._ganttQaPendingGrStatusAsk = false;
            if (_ebelnAnswer2) {
                if (!_skipUserHistoryPush) { window._ganttQaHistory.push({ role: 'user', text: question }); input.value = ''; }
                await window._ganttQaCheckGoodsReceiptStatus(_ebelnAnswer2, '전체');
                input.focus();
                return;
            }
        }
        // 📦🚫🤖 [2026-10-30 재작성, 사용자 요청] **발주와 입고를 따로** 할 때의 단독 명령.
        //    사용자 요청 그대로의 3단 사슬:
        //      ① 구매오더 번호가 정확하면 → 입고 처리한다.
        //      ② 번호가 없거나 정확하지 않으면 → **수령인(현재 접속자 이름)으로 조회**해 고르게 한다.
        //      ③ 그래도 못 찾으면 → "구매오더 정보를 확인해 주세요" 하고 **대기 상태로 돌아간다**.
        //    ⚠️ 트리거 어휘는 `SAP_CAPABILITIES[].kw`(js/32, 데이터) — 코드에 정규식을 박지 않는다
        //       (CLAUDE.md). `_sapCapKwHit`이 없는 구버전 대비 폴백만 정규식으로 남긴다.
        //    ⚠️ ②에서 1건이 나와도 **자동 전기하지 않는다** — 미완료 목록에는 수년 전 오더가 섞여
        //       나오므로(실측 2026-10-30: 한 사람의 미완료 10건이 2021~2024년) 1건이라고 그게 지금
        //       입고할 오더라는 보장이 없다. 직전 발주 배치 후보(_ganttQaLastGrCandidates)는 방금
        //       만든 오더라 기존대로 1건이면 바로 쓴다 — 출처가 다르다.
        const _grHit = window._sapCapKwHit ? window._sapCapKwHit(question, 'goodsreceipt')
            : /입고\s*처리|입고처리/.test(question);
        if (_grHit) {
            if (!_skipUserHistoryPush && window._ganttQaRecordQuestionFreq) window._ganttQaRecordQuestionFreq(question); // 위 BOM 블록과 같은 이유(2026-09-23) — 순수 숫자 답변(위 pendingGrEbelnAsk 분기)은 기록 안 함
            if (!_skipUserHistoryPush) { window._ganttQaHistory.push({ role: 'user', text: question }); input.value = ''; }
            const _ebelnMatch = (question.match(/\b\d{8,12}\b/) || [])[0];
            if (_ebelnMatch) {
                // ① 번호가 있으면 전기 **전에** 읽기 전용으로 확인한다(정확도 우선).
                window._ganttQaHistory.push({ role: 'ai', text: '⏳ ' + window._t(
                    '구매오더 "' + _ebelnMatch + '" 확인 중...',
                    'Verifying purchase order "' + _ebelnMatch + '"...'
                ), pending: true });
                window._renderGanttQaMessages();
                const _pre = await window._ganttQaGrPrecheck(_ebelnMatch);
                window._ganttQaHistory.pop();
                if (_pre.verdict === 'post') {
                    await window._ganttQaRunGoodsReceipt(_ebelnMatch);
                    input.focus();
                    return;
                }
                if (_pre.verdict === 'done') {
                    // 이미 끝난 오더를 또 전기하면 안 된다 — 안내만 하고 대기로 돌아간다.
                    window._ganttQaHistory.push({ role: 'ai', text: 'ℹ️ ' + window._t(
                        '구매오더 "' + _ebelnMatch + '"는 이미 입고 처리가 완료된 상태입니다(' + _pre.rowCount + '건 전부 완료). 입고 처리를 실행하지 않았습니다.',
                        'PO "' + _ebelnMatch + '" is already fully received (' + _pre.rowCount + ' items done). No goods receipt was posted.'
                    )});
                    window._renderGanttQaMessages();
                    input.focus();
                    return;
                }
                // 'unknown'(ZMM062에서 못 찾음) / 'error'(조회 실패) → ② 수령인 폴백
                window._ganttQaHistory.push({ role: 'ai', text: 'ℹ️ ' + window._t(
                    '구매오더 "' + _ebelnMatch + '"를 ZMM062 입고 대상에서 찾지 못했습니다'
                        + (_pre.error ? ' (' + _pre.error + ')' : '') + '.',
                    'Could not find PO "' + _ebelnMatch + '" among ZMM062 goods receipt targets'
                        + (_pre.error ? ' (' + _pre.error + ')' : '') + '.'
                )});
                await window._ganttQaGrLookupByRecipient('미완료');
                window._renderGanttQaMessages();
                input.focus();
                return;
            }
            // 번호가 없을 때: 직전 발주 배치에서 막 만든 오더가 있으면 그걸 쓴다(기존 동작).
            const _grCandidates = window._ganttQaLastGrCandidates || [];
            if (_grCandidates.length === 1) {
                await window._ganttQaRunGoodsReceipt(_grCandidates[0]);
                input.focus();
                return;
            }
            if (_grCandidates.length > 1) {
                window._ganttQaShowGrEbelnDropdown(_grCandidates);
                window._renderGanttQaMessages();
                input.focus();
                return;
            }
            // ② 직전 후보도 없으면 수령인으로 조회 → ③ 그래도 없으면 안내만 하고 대기.
            await window._ganttQaGrLookupByRecipient('미완료');
            window._renderGanttQaMessages();
            input.focus();
            return;
        }

        // 📦 [2026-10-01 신규] 반납 입고 (MB21 907 + F00151 전기) 로컬 명령 (🚫🤖) ─────────────
        if (/반납\s*입고|자재\s*반납/.test(question)) {
            if (!_skipUserHistoryPush && window._ganttQaRecordQuestionFreq) window._ganttQaRecordQuestionFreq(question);
            if (!_skipUserHistoryPush) { window._ganttQaHistory.push({ role: 'user', text: question }); input.value = ''; }
            // 자재번호 파싱: 쉼표/공백 구분, 5~8자리 숫자
            const _rrMatches = question.match(/\b\d{5,8}\b/g) || [];
            // 수량: 숫자+EA 패턴
            const _rrQtyMatches = question.match(/(\d+(?:\.\d+)?)\s*EA/gi) || [];
            // 오더번호: 영문+숫자 혼합 or 10자리 숫자
            const _rrOrderMatch = (question.match(/오더[\s:]*([A-Za-z0-9]{5,12})|order[\s:]*([A-Za-z0-9]{5,12})/i) || [])[1]
                || (question.match(/\b[A-Za-z][A-Za-z0-9]{4,11}\b/) || [])[0];
            // 저장위치: 4자리
            const _rrLgortMatch = (question.match(/저장\s*위치[\s:]*(\d{4})|저장소[\s:]*(\d{4})|lgort[\s:]*(\d{4})/i) || []).slice(1).find(Boolean)
                || (question.match(/\b\d{4}\b(?!\s*EA)/i) || [])[0];
            // 텍스트
            const _rrTextMatch = (question.match(/텍스트[\s:]*["']?(.+?)["']?(?:$|[,\n])/i) || [])[1]
                || (question.match(/LNW>[^\s,]+/i) || [])[0];
            const _rrItems = _rrMatches.map(function(m, i) {
                var qty = (_rrQtyMatches[i] || '').replace(/EA/i, '').trim() || '1';
                return { matnr: m, qty: qty, unit: 'EA', lgort: _rrLgortMatch || '5000' };
            });
            if (!_rrItems.length || !_rrOrderMatch) {
                window._ganttQaHistory.push({ role: 'ai', text:
                    '📦 반납 입고를 위해 다음 정보가 필요합니다:\n\n' +
                    (!_rrItems.length ? '- **자재번호** (5~8자리 숫자, 쉼표 구분)\n' : '') +
                    (!_rrOrderMatch ? '- **내부오더번호** (예: G2610OB, 오더 G2610OB)\n' : '') +
                    '\n예: `502573, 502574 각 2EA 반납 입고 — 오더 G2610OB, 저장위치 5000`'
                });
                window._renderGanttQaMessages();
                input.focus();
                return;
            }
            const _rrSummaryLines = _rrItems.map(function(it) {
                return '  • ' + it.matnr + '  ' + it.qty + ' ' + it.unit + '  (저장위치 ' + (it.lgort || '5000') + ')';
            });
            window._ganttQaHistory.push({ role: 'ai', text:
                '📦 **반납 입고** (이동유형 907 → 실전기)\n\n' +
                _rrSummaryLines.join('\n') + '\n\n' +
                '오더: **' + _rrOrderMatch + '**' +
                (_rrTextMatch ? '\n텍스트: ' + _rrTextMatch : '') +
                '\n\n진행하시려면 **"반납 입고 확인"** 이라고 입력해주세요.'
            });
            // 확인 대기 상태 저장
            window._ganttQaPendingReturnReceipt = {
                items: _rrItems, order_number: _rrOrderMatch,
                lgort_default: _rrLgortMatch || '5000',
                text: _rrTextMatch || null
            };
            window._renderGanttQaMessages();
            input.focus();
            return;
        }
        // 반납 입고 확인 → 실행
        if (/반납\s*입고\s*확인/.test(question) && window._ganttQaPendingReturnReceipt) {
            if (!_skipUserHistoryPush) { window._ganttQaHistory.push({ role: 'user', text: question }); input.value = ''; }
            const _rrPending = window._ganttQaPendingReturnReceipt;
            window._ganttQaPendingReturnReceipt = null;
            window._ganttQaHistory.push({ role: 'ai', text: '⏳ 반납 입고 처리 중... (MB21 예약 생성 → F00151 전기, 1~2분 소요)' });
            window._renderGanttQaMessages();
            try {
                const _rrRes = await fetch('/sap-return-receipt', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(_rrPending)
                });
                const _rrData = await _rrRes.json();
                if (_rrData.ok) {
                    window._ganttQaHistory.push({ role: 'ai', text:
                        '✅ 반납 입고 완료!\n\n' +
                        '예약번호: **' + (_rrData.rsnum || '-') + '**\n' +
                        (_rrData.material_document ? '자재 문서번호: **' + _rrData.material_document + '**\n' : '') +
                        (_rrData.text || '')
                    });
                } else {
                    window._ganttQaHistory.push({ role: 'ai', text: '❌ 반납 입고 실패: ' + (_rrData.error || JSON.stringify(_rrData)) });
                }
            } catch(e) {
                window._ganttQaHistory.push({ role: 'ai', text: '❌ 백엔드 오류: ' + e.message });
            }
            window._renderGanttQaMessages();
            input.focus();
            return;
        }

        // 🧪 [2026-09-30 신규] "입고일자 복사 시뮬" 로컬 명령(🚫🤖) —
        //    ZMM062 그리드에서 행 0 INDAT를 modifyCell로 복사 가능한지 검증.
        if (/입고.{0,6}날짜.*시뮬|indat.*시뮬|입고일자.*시뮬|zmm062.*indat.*시뮬|입고일자.*복사.*시뮬|gr.*indat.*sim/i.test(question)) {
            if (!_skipUserHistoryPush) { window._ganttQaHistory.push({ role: 'user', text: question }); input.value = ''; }
            if (window._ganttQaRecordQuestionFreq) window._ganttQaRecordQuestionFreq(question);
            const _simRowCount = parseInt((question.match(/(\d+)\s*행/) || [])[1]) || 3;
            await window._ganttQaRunGrIndatCopySimulate(_simRowCount);
            input.focus();
            return;
        }

        // 🧪 [2026-09-30 신규] "발주서 협력사 복사 시뮬" 로컬 명령(🚫🤖) —
        //    ZMMR060 그리드가 열려있는 상태에서 행 0 LIFNR을 modifyCell로 복사 가능한지 검증.
        if (/협력사.*복사.*시뮬|발주서.*복사.*시뮬|vendor.*copy.*sim|po.*vendor.*sim|공급업체.*복사.*테스트/i.test(question)) {
            if (!_skipUserHistoryPush) { window._ganttQaHistory.push({ role: 'user', text: question }); input.value = ''; }
            if (window._ganttQaRecordQuestionFreq) window._ganttQaRecordQuestionFreq(question);
            const _simRowCount = parseInt((question.match(/(\d+)\s*행/) || [])[1]) || 3;
            await window._ganttQaRunPoVendorCopySimulate(_simRowCount);
            input.focus();
            return;
        }

        // 🗂 [2026-09-30 신규, 2026-09-30 확장] SAP 저장 경로 폴더 열기 로컬 명령(🚫🤖) ──────
        //    ① 명시적 경로 키워드: "승인원 저장경로 열어줘", "발주서 폴더", "BOM 저장위치" 등
        //    ② 문서 타입 코드(P01/Q11 등) + 약한 위치 동사("확인", "보여줘", "어디", "있어" 등)
        //       + 자재번호 없음 → "P01 파일 어디 있어", "Q11 저장된 거 확인해줘" 등 처리
        //    컨텍스트가 없으면 전체 경로 목록을 안내한다.
        const _folderExplicitKw = /(저장\s*경로|저장\s*위치|저장\s*폴더|저장된\s*폴더|어디.*저장|폴더.*열어|경로.*열어|열어.*폴더|폴더.*위치|위치.*폴더|\bfolder\b|\bpath\b|\bdirectory\b)/i.test(question);
        // 문서 타입 코드(P01 등)가 있고, "확인/보여/어디/있어/저장" 중 하나가 있고, 자재번호(5~8자리)는 없는 경우
        const _folderDocCode = window._sapHasDocCode ? window._sapHasDocCode(question) : null;
        const _folderWeakVerb = /(확인|보여|어디|있어|있나|저장됐|파일|찾아|알려|열어)/i.test(question);
        const _folderHasMat   = /\b\d{5,8}\b/.test(question);
        const _isFolderOpenReq = _folderExplicitKw || (_folderDocCode && _folderWeakVerb && !_folderHasMat);
        if (_isFolderOpenReq) {
            if (!_skipUserHistoryPush) { window._ganttQaHistory.push({ role: 'user', text: question }); input.value = ''; }
            if (window._ganttQaRecordQuestionFreq) window._ganttQaRecordQuestionFreq(question);
            // 컨텍스트 키워드 → 폴더 키 매핑 (우선순위 위에서 아래)
            const _folderKeyMap = [
                // 📥 [2026-11-09] "승인원 **문서**/다운로드" 는 표지가 아니라 ZDMSR004 문서
                //    폴더다 — 더 구체적인 쪽을 먼저 본다(아래 /승인원/ 보다 위여야 한다).
                { kw: /승인원.*(문서|다운로드)|(문서|다운로드).*승인원/, key: 'docs_P01' },
                { kw: /승인원/,                            key: 'approval' },
                { kw: /발주서|구매오더|\bpo\b|발주/i,       key: 'po'       },
                { kw: /bom|부품포|역전개|사용처/i,          key: 'doc'      },
                { kw: /문서|첨부|다운로드|zdmsr/i,         key: 'doc'      },
                { kw: /엑셀|조회|내보내기|sap조회/i,        key: 'export'   },
                { kw: /이슈|오류리포트|학습리포트/,          key: 'issue'    },
                { kw: /덤프|화면덤프|트리덤프/,             key: 'dump'     },
            ];
            let _folderKey = null;
            for (const m of _folderKeyMap) {
                if (m.kw.test(question)) { _folderKey = m.key; break; }
            }
            // 문서 타입 코드(P01/Q11 등)로 감지된 경우 → 문서 다운로드 루트 폴더
            if (!_folderKey && _folderDocCode) { _folderKey = 'doc'; }
            // 백엔드 호출
            try {
                const _res = await fetch('http://127.0.0.1:5000/open-sap-folder', {
                    method: 'POST', headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(_folderKey ? { key: _folderKey } : {})
                });
                const _fd = await _res.json();
                let _reply;
                if (_fd.listOnly) {
                    // 전체 목록 안내
                    const _rows = (_fd.folders || []).map(function(f) {
                        return `• **${f.label}**\n  \`${f.path}\``;
                    }).join('\n');
                    _reply = window._t(
                        `🗂 SAP 관련 저장 경로 목록입니다. 특정 폴더를 열려면 "승인원 저장경로 열어줘"처럼 말씀해주세요.\n\n${_rows}`,
                        `🗂 SAP save folder list. Say e.g. "Open the approval folder" to open a specific one.\n\n${_rows}`
                    );
                } else if (_fd.ok) {
                    window._ganttQaLastOpenedFolderPath = _fd.path; // 닫기 명령에서 재사용
                    // doc 폴더 + 문서 타입 코드가 감지된 경우: 하위 폴더 구조 안내 추가
                    // 📂 [2026-11-09] 폴더 구조가 바뀌었다 — `<자재번호>_<문서번호>` 폴더 +
                    //    파일 이름 앞에도 자재번호(옛 안내는 문서번호만이라 틀린 안내였다).
                    const _docCodeNote = ((_folderKey === 'doc' || _folderKey === 'docs' || _folderKey === 'docs_P01') && _folderDocCode)
                        ? window._t(
                            `\n\n📂 **${_folderDocCode.code}** 문서는 \`${_fd.path}\\<자재번호>_${_folderDocCode.code}XXXXXXXXX\\<자재번호>_<원본파일명>\` 으로 저장됩니다.`,
                            `\n\n📂 **${_folderDocCode.code}** documents are saved as \`${_fd.path}\\<material>_${_folderDocCode.code}XXXXXXXXX\\<material>_<filename>\`.`
                          )
                        : '';
                    _reply = window._t(
                        `🗂 **${_fd.label}** 폴더를 탐색기로 열었습니다.\n\`${_fd.path}\`` + _docCodeNote,
                        `🗂 Opened **${_fd.label}** folder in Explorer.\n\`${_fd.path}\`` + _docCodeNote
                    );
                } else {
                    _reply = '⚠️ ' + (_fd.error || window._t('폴더를 열지 못했습니다.', 'Could not open folder.'));
                }
                window._ganttQaHistory.push({ role: 'ai', text: _reply });
            } catch (_e) {
                window._ganttQaHistory.push({ role: 'ai', text: window._t(
                    '❌ 폴더 열기 실패: ' + (_e && _e.message ? _e.message : _e) + ' — 백엔드(kortek_backend.py)가 실행 중인지 확인해주세요.',
                    '❌ Failed to open folder: ' + (_e && _e.message ? _e.message : _e)
                )});
            }
            window._renderGanttQaMessages();
            input.focus();
            return;
        }

        // 🗂 [2026-09-30 신규] SAP 저장 경로 폴더 닫기 로컬 명령(🚫🤖) ──────────────────────────────
        //    "폴더 닫아줘", "탐색기 닫아줘", "창 닫아줘" 등. 직전에 열었던 경로가 없으면 안내.
        const _folderClosePatRe = /(?:폴더|탐색기|창)\s*(?:를|을)?\s*닫|^\s*닫\s*아\s*(?:줘|주세요)?\s*(?:폴더|탐색기|창)\s*$/;   // [2026-12-16] '양산 전에 꼭 닫아야 할 이슈' 가 폴더 닫기로 샜다
        const _folderCloseShortRe = /^닫아줘?$|^창\s*닫아줘?$/;
        const _isFolderCloseReq = _folderClosePatRe.test(question) ||
            (!!window._ganttQaLastOpenedFolderPath && _folderCloseShortRe.test(question.trim()));
        if (_isFolderCloseReq) {
            if (!_skipUserHistoryPush) { window._ganttQaHistory.push({ role: 'user', text: question }); input.value = ''; }
            if (window._ganttQaRecordQuestionFreq) window._ganttQaRecordQuestionFreq(question);
            const _closePath = window._ganttQaLastOpenedFolderPath;
            if (!_closePath) {
                window._ganttQaHistory.push({ role: 'ai', text: window._t(
                    '열려있는 폴더가 없습니다. 먼저 "승인원 폴더 열어줘" 등으로 폴더를 열어주세요.',
                    'No folder is currently open. Try "open the approval folder" first.'
                )});
            } else {
                try {
                    const _cr = await fetch('http://127.0.0.1:5000/close-sap-folder', {
                        method: 'POST', headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ path: _closePath })
                    });
                    const _cd = await _cr.json();
                    if (_cd.ok && _cd.closed > 0) {
                        window._ganttQaLastOpenedFolderPath = null;
                        window._ganttQaHistory.push({ role: 'ai', text: window._t(
                            '🗂 폴더 창을 닫았습니다.\n`' + _closePath + '`',
                            '🗂 Closed the folder window.\n`' + _closePath + '`'
                        )});
                    } else {
                        window._ganttQaHistory.push({ role: 'ai', text: window._t(
                            '🗂 열려있는 창을 찾지 못했습니다 (이미 닫혀있을 수 있습니다).\n`' + _closePath + '`',
                            '🗂 Could not find an open window (it may already be closed).\n`' + _closePath + '`'
                        )});
                    }
                } catch (_e) {
                    window._ganttQaHistory.push({ role: 'ai', text: '❌ ' + window._t('폴더 닫기 실패: ', 'Failed to close folder: ') + (_e && _e.message ? _e.message : _e) });
                }
            }
            window._renderGanttQaMessages();
            input.focus();
            return;
        }

        // 📒 [2026-11-17 신규] "이 프로젝트 이름이 뭐야" 로컬 명령(🚫🤖) ──────────────────────────────
        //    가장 단순한 질문인데도 이 블록이 없으면 바로 아래 AI 호출 경로로 떨어져, AI 키가 없는
        //    PC/계정에서는 user 말풍선조차 못 넣고 alert() 만 뜨고 끝났다(tests/telegram-qa-bridge
        //    .browser.js·tests/qa-routing.browser.js 둘 다 이 질문을 "AI-free 로컬 명령"으로
        //    가정하고 있었는데 실제로는 없었다 — 2026-11-17 실측으로 확인한 실제 버그).
        //    답은 상단바 파일명과 같은 식(window.currentDriveFileName 우선, js/04g 컨텍스트 빌더와
        //    동일한 우선순위)으로 구한다. SAP 프로젝트코드 조회(js/32 projectcode, kw 에 "프로젝트
        //    이름"도 있음)·이름 바꾸기 요청과 겹치지 않도록 숫자가 있거나 수정 동사가 있으면 양보한다.
        const _projNameAskRe = /(?:이|현재|지금)?\s*프로젝트\s*(?:이름|명)\s*(?:이|가)?\s*(?:뭐|무엇|뭔지|알려줘|말해줘|궁금)|\bwhat(?:'s| is)\s+(?:this|the current|the)\s+project(?:'s)?\s+name\b/i;
        const _projNameModifyRe = /바꿔|바꾸|변경|수정|rename|change/i;
        const _isProjNameQ = _projNameAskRe.test(question) && !_projNameModifyRe.test(question) && !/\d/.test(question);
        if (_isProjNameQ) {
            if (!_skipUserHistoryPush) { window._ganttQaHistory.push({ role: 'user', text: question }); input.value = ''; }
            if (window._ganttQaRecordQuestionFreq) window._ganttQaRecordQuestionFreq(question);
            const _pnPm = window.projectMeta || {};
            const _pnCurName = window.currentDriveFileName || _pnPm.프로젝트명 || _pnPm.고객모델명 || window._t('(파일명 미지정)', '(unnamed)');
            window._ganttQaHistory.push({ role: 'ai', text: window._t(
                `📒 지금 열려있는 프로젝트는 **${_pnCurName}** 입니다.`,
                `📒 The project currently open is **${_pnCurName}**.`
            )});
            window._renderGanttQaMessages();
            input.focus();
            return;
        }

        // 🏷 [Phase 11] 질문 라우터 — 확실할 때만 동작을 바꾼다(SAP 패턴 조회/미지원 SAP 안내/일반 추론). 애매하면 기존 경로 그대로.
        let _qaRoute = null;
        try {
            if (window._qaRouteAndMaybeHandle) {
                const _rr = await window._qaRouteAndMaybeHandle(question, input);
                if (_rr && _rr.handled) return;
                _qaRoute = _rr && _rr.route;
            }
        } catch (e) { console.warn('[QA 라우터] 무시하고 기존 경로로 진행:', e); }
        const apiKey = window.getActiveAiKey ? window.getActiveAiKey() : null;
        if (!apiKey) { alert(window._t('먼저 [🤖 AI 도구 → ⚙️ 설정 → AI 분석 설정]에서 AI API 키를 입력하고 저장해주세요.', 'Please enter and save your AI API key in [🤖 AI Tools → ⚙️ Settings → AI Analysis Settings] first.')); return; }

        // 💡 [2026-09-08 신규] AI 호출 없이 로컬에서만 처리 — 재질문 패턴 감지(위 규칙 참고)는 이번
        //    질문을 히스토리에 넣기 "전"에 검사해야 자기 자신과 비교되지 않는다.
        // 💡 [2026-09-23 정정] 아래 기록은 "AI에게 실제로 보내는 질문" 경로의 기본 기록 지점이다 —
        //    음성/실행취소/알람처럼 순수 UI 제어 명령은 여기 도달하지 않아 원래도 기록 안 됨(의도한
        //    동작). 다만 BOM/사용처/ZMM009/팀운영비/화면덤프/입고처리/자재내역패턴 같은 AI-free SAP
        //    로컬 명령(🚫🤖 표시)은 여기 도달하기 "전"에 각자 return하므로, 그 블록들 안에 이 호출을
        //    각각 복제해뒀다(실사용 "자주 쓰는 질문 저장 안 됨" 버그 원인 — 새 AI-free 로컬 명령을
        //    추가할 때도 그 블록 안에서 이 함수를 직접 호출해야 한다는 뜻).
        const reaskTarget = window._ganttQaCheckReaskPattern ? window._ganttQaCheckReaskPattern(question) : null;
        if (reaskTarget && !reaskTarget.possibleDissatisfaction && !window._qaFeedbackFor(reaskTarget.uid)) {
            reaskTarget.possibleDissatisfaction = true;
        }
        if (window._ganttQaRecordQuestionFreq) window._ganttQaRecordQuestionFreq(question);
        // 🐛 [2026-09-14 버그수정] 위 기록만 하고 드롭다운(#gantt-qa-freq-select)은 모달을 처음 열 때만
        //    채워지고 있어서, 모달을 열어둔 채로 같은 질문을 두 번째 물어 방금 "2회 이상"(자주 쓰는
        //    질문 자격)이 되어도 화면엔 반영되지 않았다(모달을 닫았다 다시 열어야만 보임) — "중복 자주
        //    하는 질문이 드롭다운에 추가되어야 하는데 안 된다"는 실사용 제보의 원인. 기록 직후 바로
        //    다시 채워서 같은 세션 안에서도 즉시 보이게 한다.
        if (window._ganttQaPopulateFreqSelect) window._ganttQaPopulateFreqSelect();

        window._ganttQaSending = true;
        window._ganttQaOpToken = (window._ganttQaOpToken || 0);
        const _sendOpToken = window._ganttQaOpToken; // 취소 감지: 이 값이 바뀌면 콜백을 무효화
        const priorHistory = window._ganttQaHistory.slice(); // 이번 질문/답변을 넣기 전 시점의 대화만 컨텍스트로 사용
        if (!_skipUserHistoryPush) window._ganttQaHistory.push({ role: 'user', text: question, route: _qaRoute }); // route: 말풍선 색(분류별) 결정용
        input.value = '';
        input.disabled = true;
        const sendBtn = document.getElementById('gantt-qa-send-btn');
        if (sendBtn) {
            sendBtn.disabled = false; // 클릭 가능하게 유지(취소 버튼 역할)
            sendBtn.textContent = '⏳ 취소';
            // 색상만 개별 설정 — cssText 덮어쓰기 금지(flex/padding/border-radius 등 원본 스타일이 날아감)
            sendBtn.style.background = '#fde8e8';
            sendBtn.style.color = '#c0392b';
            sendBtn.style.borderColor = '#f5b7b1';
            sendBtn.onmouseover = null; sendBtn.onmouseout = null; // hover 효과 일시 비활성
            sendBtn.onclick = async function() {
                ++window._ganttQaOpToken; // 진행 중 콜백 무효화
                for (var _pi = window._ganttQaHistory.length - 1; _pi >= 0; _pi--) {
                    var _pm = window._ganttQaHistory[_pi];
                    if (_pm && _pm.pending) { _pm.text = '⏹ ' + window._t('취소됐습니다.', 'Cancelled.'); _pm.pending = false; break; }
                }
                window._ganttQaSending = false;
                input.disabled = false; input.focus();
                sendBtn.disabled = false; sendBtn.textContent = window._currentLang === 'en' ? 'Send' : '전송';
                sendBtn.style.background = '#e8f4fd'; sendBtn.style.color = '#1a4f7a'; sendBtn.style.borderColor = '#a5c8f0';
                sendBtn.onmouseover = function() { this.style.background='#cfe6fa'; this.style.borderColor='#7fb0dd'; };
                sendBtn.onmouseout  = function() { this.style.background='#e8f4fd'; this.style.borderColor='#a5c8f0'; };
                sendBtn.onclick = function() { window.sendGanttQaMessage(); };
                window._renderGanttQaMessages();
                try { await fetch('http://127.0.0.1:5000/sap-cancel', { method: 'POST' }); } catch (_e) {}
            };
        }
        window._ganttQaHistory.push({ role: 'ai', text: '⏳ 답변 생성 중...', pending: true });
        window._renderGanttQaMessages();

        // 💡 [2026-09-07 신규] 채팅창 상단 드롭다운으로 다른 프로젝트를 미리 골라둔 상태면, AI가
        //    스스로 [[ACTION:LOAD_PROJECT:번호]]를 요청하고 되돌아올 때까지 기다리지 않고 그 프로젝트
        //    데이터를 먼저 가져와 첫 프롬프트에 바로 실어 보낸다(왕복 1번으로 단축).
        const qaTarget = window._ganttQaTargetProject;
        let manualOtherProjectTexts = null;
        let qaQuestionForPrompt = question;
        if (qaTarget) {
            const pendingIdx = window._ganttQaHistory.length - 1;
            if (window._ganttQaHistory[pendingIdx]) {
                window._ganttQaHistory[pendingIdx].text = `⏳ [${qaTarget.label}] 프로젝트 데이터를 불러오는 중...`;
                window._renderGanttQaMessages();
            }
            const otherCtx = await window._aiFetchManualTargetContext(qaTarget);
            if (otherCtx) {
                manualOtherProjectTexts = [otherCtx];
                qaQuestionForPrompt = `[질문 대상: 다른 프로젝트 "${qaTarget.label}"] ${question}`;
            } else if (window.showToast) {
                window.showToast(window._t(`⚠️ [${qaTarget.label}] 데이터를 불러오지 못해 현재 프로젝트 기준으로 답합니다.`, `⚠️ Couldn't load data for [${qaTarget.label}] — answering based on the current project instead.`), 'warning');
            }
            if (window._ganttQaHistory[pendingIdx]) {
                window._ganttQaHistory[pendingIdx].text = '⏳ 답변 생성 중...';
                window._renderGanttQaMessages();
            }
        }

        // 🏭 [2026-09-14 신규, 2026-09-15 게이트 확장] 질문에 "SAP"가 언급되거나(기존) "사용처/
        //    역전개/BOM"+자재번호만 언급돼도(신규, 위 _questionMentionsSapIntent 주석 참고) AI가
        //    판단할 필요 없이 여기서 바로 로컬 백엔드에 "지금 SAP GUI 화면"을 물어봐서 프롬프트에
        //    실어 보낸다(질문마다 항상 조회하면 느려지고 불필요하므로, 언급이 있을 때만 — CLAUDE.md
        //    "SAP/TIPR" 결정 사항 참고).
        // 🛠 [2026-10-19 신규] 도구 자율 호출 (function-calling) — `js/40-qa-tool-router.js`
        //    여기까지 왔다는 건 위의 **결정론 블록이 전부 빗나갔다**는 뜻이다(결정론 먼저).
        //    이제 AI에게 "어떤 조회 도구를 어떤 인자로 부를지" 고르게 하고, 코드가 실행한다.
        //    · 읽기 도구만 호출된다(쓰기는 `_qaRunTool`이 거부 — 사람 확인 경로를 그대로 쓴다).
        //    · AI는 **도구 id만** 고른다. 엔드포인트·인자는 레지스트리 스키마로 검증·보정한다.
        //    · 도구가 필요 없다고 판단하면(`[[NO_TOOL]]`) null이 와서 아래 기존 경로로 넘어간다.
        //    ⚠️ SAP 의도는 아래 `_aiFetchSapContext`가 전담하므로 여기서 가로채지 않는다.
        //    💸 [2026-11-09 실측] **확신 있는 일반 질문은 루프를 건너뛴다.** 라우팅 하네스로 재 보니
        //       "리튬이온 배터리 원리 설명해줘" 같은 순수 자유추론도 AI 를 **2회** 썼다 — 첫 호출은
        //       "도구가 필요한가"만 물어 `[[NO_TOOL]]` 를 받는 데 쓰인다(무료 키는 하루 20회).
        //       `_qaClassify`(js/33)의 `general` 은 **일부러 보수적**이다 — 프로젝트·SAP 신호가
        //       조금이라도 있으면 확신을 안 주고, 그때 `route.cls` 는 `'general'` 이 아니라
        //       **`'auto'`** 가 된다(js/33: `cls = forced || (res.confident ? res.cls : 'auto')`).
        //       ⚠️⚠️ 그래서 `cls === 'general'` 자체가 이미 "확신했다"는 뜻이다. 확신 여부를
        //          따로 보려고 `_qaRoute.confident` 를 쓰면 **그 필드는 없다**(이름이 `conf`) —
        //          처음에 그렇게 적었더니 조건이 늘 false 여서 **아무 일도 안 하는** 변경이었다.
        //       ⚠️ `project`·`action` 은 건너뛰지 않는다 — 그쪽은 실제로 쓸 도구가 있다
        //          (`project_fact_scan`·`project_list_search`).
        if (window._qaToolLoop && !window._questionMentionsSapIntent(question)
                && !(_qaRoute && _qaRoute.cls === 'sap')
                // [2026-12-27 실측] "작년이랑 비교해서 올해 뭐가 달라졌어" 가 '일반' 으로 갈려 앱을 안 보고 인터넷 순위를 답했다 → Claude 를 고른 사람은 에이전트가 앱·웹을 골라 본다(사람이 '추론' 을 고른 것은 그대로)
                && !(_qaRoute && _qaRoute.cls === 'general' && !(window._qaClaudeAgentOn && window._qaClaudeAgentOn() === 'claude' && !_qaRoute.forced))) {
            const _pendIdx = window._ganttQaHistory.length - 1;
            const _setStep = function (txt) {
                if (window._ganttQaOpToken !== _sendOpToken) return;   // 취소됐으면 건드리지 않는다
                if (window._ganttQaHistory[_pendIdx]) {
                    window._ganttQaHistory[_pendIdx].text = txt;
                    window._renderGanttQaMessages();
                }
            };
            let _toolRes = null;
            try {
                _toolRes = await window._qaToolLoop(question, {
                    priorHistory: priorHistory, onStep: _setStep
                });
            } catch (e) {
                console.warn('[AI 도구] 루프 실패 — 일반 경로로 넘깁니다:', e && e.message);
            }
            if (window._ganttQaOpToken !== _sendOpToken) return;        // 진행 중 취소
            // ✍️ 쓰기 초안이면 **실행하지 않고** 확인 버튼을 띄운다
            //    (앱 공용 패턴: _ganttQaShowConfirmButtons → 버튼 value가 다시 질문으로 들어온다)
            if (_toolRes && _toolRes.draft && _toolRes.draft.ok && !_toolRes.draft.blocked) {
                window._ganttQaHistory.pop();
                // ⚠️ confirmPhrase 가 있는 도구(발송처럼 되돌릴 수 없는 것)는 "실행" 버튼을 안 보여준다
                //    — 버튼 클릭은 문구를 안 실어 보내 항상 "문구 불일치"로 막혔다(위 04993행 주석).
                //    대신 안내문대로 사람이 그 문구를 직접 타이핑해야 통과한다(의도된 추가 마찰).
                var _cPhrase = _toolRes.draft.tool && _toolRes.draft.tool.confirmPhrase;
                var _confirmBtns = _cPhrase
                    ? [{ label: window._t('취소', 'Cancel'), value: '쓰기취소', style: 'cancel' }]
                    : [{ label: '✅ ' + window._t('실행', 'Run'), value: '쓰기확정 ' + _toolRes.draft.nonce, style: 'confirm' },
                       { label: window._t('취소', 'Cancel'), value: '쓰기취소', style: 'cancel' }];
                window._ganttQaShowConfirmButtons(
                    _toolRes.reply + (window._qaToolCallsFooter ? window._qaToolCallsFooter(_toolRes.calls) : ''),
                    _confirmBtns);
                window._ganttQaSending = false;
                input.disabled = false;
                if (sendBtn) {
                    sendBtn.disabled = false;
                    sendBtn.textContent = window._currentLang === 'en' ? 'Send' : '전송';
                    sendBtn.style.background = '#e8f4fd'; sendBtn.style.color = '#1a4f7a';
                    sendBtn.style.borderColor = '#a5c8f0';
                    sendBtn.onmouseover = function () { this.style.background = '#cfe6fa'; this.style.borderColor = '#7fb0dd'; };
                    sendBtn.onmouseout = function () { this.style.background = '#e8f4fd'; this.style.borderColor = '#a5c8f0'; };
                    sendBtn.onclick = function () { window.sendGanttQaMessage(); };
                }
                window._renderGanttQaMessages();
                input.focus();
                return;
            }
            if (_toolRes && _toolRes.reply) {
                window._ganttQaHistory.pop();
                window._ganttQaHistory.push({ role: 'ai', route: _qaRoute,
                    text: _toolRes.reply + (window._qaToolCallsFooter
                        ? window._qaToolCallsFooter(_toolRes.calls) : '') });
                // 🔗 [2026-10-28] 목록형 도구 결과는 행 클릭 칩 표를 별도 말풍선으로 덧붙인다 —
                //    AI의 번호 매긴 설명과, 사람이 정확한 식별자로 바로 이어갈 수 있는 표를 같이 둔다.
                // ✉️ [2026-12-28 실측] 영문 메일 초안 바로 뒤에 조회한 메일 표가 붙어 초안이 묻혔다 — 글을 써 달라는 말이면 조회 표는 안 붙인다(조회 기록 줄은 그대로)
                if (!(window._qaIsReplyAsk && window._qaIsReplyAsk(((window._qaUserAsked || {}).q || '') || question))) window._qaAttachRowChips(_toolRes.calls);
                window._ganttQaSending = false;
                input.disabled = false;
                if (sendBtn) {
                    sendBtn.disabled = false;
                    sendBtn.textContent = window._currentLang === 'en' ? 'Send' : '전송';
                    sendBtn.style.background = '#e8f4fd'; sendBtn.style.color = '#1a4f7a';
                    sendBtn.style.borderColor = '#a5c8f0';
                    sendBtn.onmouseover = function () { this.style.background = '#cfe6fa'; this.style.borderColor = '#7fb0dd'; };
                    sendBtn.onmouseout = function () { this.style.background = '#e8f4fd'; this.style.borderColor = '#a5c8f0'; };
                    sendBtn.onclick = function () { window.sendGanttQaMessage(); };
                }
                window._renderGanttQaMessages();
                input.focus();
                return;
            }
            _setStep('⏳ 답변 생성 중...');     // 도구가 필요 없었다 — 원래 문구로 돌려놓는다
        }

        let sapText = null;
        // 🏷 사람이 직접 프로젝트/추론으로 지정했으면 "SAP" 단어가 있어도 지금 SAP 화면을 읽어 오지 않는다(지정을 존중 — 옛 화면이 답에 섞이던 문제)
        const _qaSapSuppressed = !!(_qaRoute && _qaRoute.forced && _qaRoute.cls !== 'sap');
        if ((!_qaSapSuppressed && window._questionMentionsSapIntent(question)) || (_qaRoute && _qaRoute.useSapContext)) {
            const pendingIdx2 = window._ganttQaHistory.length - 1;
            if (window._ganttQaHistory[pendingIdx2]) {
                window._ganttQaHistory[pendingIdx2].text = '⏳ ' + window._t('SAP 화면 조회 중...', 'Reading SAP screen...');
                window._renderGanttQaMessages();
            }
            sapText = await window._aiFetchSapContext(question);
            // 💡 [2026-09-14] 실패 진단용 — "SAP 조회를 눌렀는데 AI가 전혀 모르는 척한다"는 제보가
            //    있어, 최소한 콘솔에서라도 실제로 조회가 됐는지/뭐가 왔는지 바로 확인할 수 있게 남긴다.
            console.info('[AI 문답] SAP 조회 결과:', sapText ? sapText.slice(0, 300) : '(null — 조회 자체가 실행 안 됨)');
            if (window._ganttQaHistory[pendingIdx2]) {
                window._ganttQaHistory[pendingIdx2].text = '⏳ 답변 생성 중...';
                window._renderGanttQaMessages();
            }
        }

        // 🔍 [2026-11-17 사용자 요청] "추론" 모드 + Tavily 키가 저장돼 있으면 AI를 부르기 전에
        //    먼저 직접 검색한다(월 1,000회 무료 — LLM 자체 그라운딩은 전부 유료 확인됐다,
        //    docs/ai-qa.md). 결과는 프롬프트에 텍스트로 붙여 기존 무료 LLM한테 넘긴다(RAG).
        //    키가 없거나 검색이 실패하면 조용히 넘어가고(기존처럼 Gemini 자체 그라운딩 시도로
        //    폴백) — 이 기능이 없어도 예전과 동일하게 동작해야 한다.
        let tavilySearchResults = null;
        if (_qaRoute && _qaRoute.cls === 'general' && window._aiTavilySearch && localStorage.getItem('tavily_api_key')) {
            const pendingIdxT = window._ganttQaHistory.length - 1;
            if (window._ganttQaHistory[pendingIdxT]) {
                window._ganttQaHistory[pendingIdxT].text = '⏳ ' + window._t('실시간 웹검색 중...', 'Searching the web...');
                window._renderGanttQaMessages();
            }
            // 📅 [2026-12-15] "오늘·지금·현재" 질문은 검색어에 오늘 날짜를 붙여 최신 자료가 먼저 오게
            const _tvNow = /오늘|지금|현재|요즘|최근|이번\s*주|today|now|current|latest/i.test(qaQuestionForPrompt) ? ' ' + new Date().toISOString().slice(0, 10) : '';
            const tavilyRes = await window._aiTavilySearch(qaQuestionForPrompt + _tvNow);
            console.info('[AI 문답] Tavily 검색:', tavilyRes.ok ? `${tavilyRes.results.length}건` : `실패(${tavilyRes.error})`);
            if (tavilyRes.ok && tavilyRes.results && tavilyRes.results.length) tavilySearchResults = tavilyRes.results;
            if (window._ganttQaHistory[pendingIdxT]) {
                window._ganttQaHistory[pendingIdxT].text = '⏳ 답변 생성 중...';
                window._renderGanttQaMessages();
            }
        }

        try {
            // 💡 [2026-09-08 신규] "느리다"는 신고가 반복돼서, 어디가 느린지(코드가 컨텍스트를
            //    조립하는 단계 vs AI가 실제로 답을 생성하는 단계) 바로 구분할 수 있게 계측 로그를
            //    남긴다(executeLoadFile의 "[프로젝트 열기 계측]"과 동일한 패턴). 다음에 또 느리면
            //    브라우저 개발자도구 콘솔에서 "[AI 문답 계측]"으로 검색 — 프롬프트 조립이 오래
            //    걸렸으면 코드/Drive 조회 문제, AI 응답 생성이 오래 걸렸으면 AI 백엔드(무료 등급
            //    등)가 느린 것이라 코드로는 더 손댈 부분이 없다는 뜻.
            const _tQa0 = performance.now();
            const prompt = (_qaRoute && _qaRoute.cls === 'general' && window._qaBuildGeneralPrompt)
                ? window._qaBuildGeneralPrompt(qaQuestionForPrompt, priorHistory, tavilySearchResults)   // 🏷 일반 추론 — 프로젝트 JSON 미포함(빠르고 싸며 데이터 없다는 오답 방지), Tavily 검색 결과는 있으면 포함
                : await window._buildGanttQaPrompt(qaQuestionForPrompt, priorHistory, null, manualOtherProjectTexts, sapText);
            const _tQa1 = performance.now();
            const _ctxMs = Math.round(_tQa1 - _tQa0);
            console.info(`[AI 문답 계측] 컨텍스트/프롬프트 조립: ${_ctxMs}ms (프롬프트 길이: ${prompt.length.toLocaleString()}자)`);
            if (_ctxMs > 5000) console.warn(`[AI 문답 계측] ⚠️ 컨텍스트 조립이 ${_ctxMs}ms나 걸림 — Drive 조회(전기부품 라이브러리·다른 프로젝트 목록 등)가 느린 것으로 의심됨`);
            // 💡 위 window._withTimeout 참고 — GAS 호출(callAiBackend)이 네트워크 문제 등으로 응답도
            //    오류도 없이 멈춰버리면 "⏳ 답변 생성 중..."이 영원히 안 바뀌어 "응답 없음"으로 보인다.
            //    60초 안에 안 끝나면 오류로 처리해서 사용자가 재시도할 수 있게 한다.
            // 🐛 [2026-09-08 버그수정] 위 계측 로그가 타임아웃(reject)일 땐 안 찍히던 문제 — await가
            //    던진 예외가 바로 아래 catch로 튀어서 그 사이의 console.info를 건너뛰었다. 정작 "왜
            //    느린지" 가장 궁금한 순간(타임아웃으로 실패한 순간)에 로그가 안 남는 건 계측 자체의
            //    의미가 없으므로, try/finally로 감싸 성공/실패 어느 쪽이든 걸린 시간이 항상 찍히게 한다.
            // 💡 [2026-09-08 신규] "계속 진행 중인데 실패한 것처럼 보인다"는 지적 — AI 응답이 늦어질
            //    때 "⏳ 답변 생성 중..."이 계속 그대로 떠 있으면 사용자는 "멈췄나?" 걱정하게 된다.
            //    실제로 아직 요청이 살아있는(취소된 게 아닌) 동안엔 시간이 지날수록 안심시키는 문구로
            //    바꿔가며 "아직 진행 중"임을 알려준다 — 마지막 60초 시점의 실패 메시지도 덜 놀라도록
            //    "문제"보다는 "시간이 좀 걸린다"는 톤으로 통일.
            const stopWaitingHints = window._ganttQaStartWaitingHints ? window._ganttQaStartWaitingHints() : function() {};
            let result;
            try {
                // 🔍 [2026-11-17 사용자 요청] "추론" 모드(범위 밖 즉답을 우회해 들어온 질문)에서는
                //    구글 웹 Gemini처럼 실시간 웹 검색(Grounding with Google Search)을 쓸 수 있게
                //    opts.webSearch를 켠다 — Gemini 제공사일 때만 gas/Code.gs가 tools를 붙인다.
                //    프로젝트/SAP 질문까지 켜면 매 호출마다 검색이 붙어 무료 한도를 더 빨리 태우므로
                //    "추론 모드로 직접 선택했을 때만"으로 좁혀 둔다.
                //    ⚠️ Tavily 검색이 이미 성공했으면(tavilySearchResults) 끌 것 — 어차피 무료
                //    등급엔 할당량 0이라 매번 실패+폴백만 하고(불필요한 왕복 1회), 폴백 성공 시
                //    붙는 "그라운딩 막혀서 일반 지식으로만 답함" 안내도 Tavily로 실제 검색한
                //    상황에는 맞지 않는 말이 된다.
                const _qaWebSearch = !!(_qaRoute && _qaRoute.cls === 'general') && !tavilySearchResults;
                result = await window._withTimeout(window.callAiBackend(apiKey, prompt, { webSearch: _qaWebSearch, question: qaQuestionForPrompt }), 60000, window._currentLang === 'en'
                    ? '⏱️ Still no response after 60 seconds. Please check your connection and try again.'
                    : '⏱️ 60초가 지나도 응답이 오지 않고 있어요. 네트워크 상태를 확인하고 다시 시도해주세요.');
            } finally {
                stopWaitingHints();
                console.info(`[AI 문답 계측] AI 응답 생성(네트워크 왕복 포함): ${Math.round(performance.now() - _tQa1)}ms`);
            }
            if (!result.ok) throw result.error || new Error('알 수 없는 오류');
            const text = window._extractGanttQaAiText(result);

            const processed = await window._aiProcessGanttQaTurn(text, qaQuestionForPrompt, question, priorHistory, apiKey, manualOtherProjectTexts);

            if (window._ganttQaOpToken === _sendOpToken) {
                window._ganttQaHistory.pop(); // "⏳ 답변 생성 중..." placeholder 제거
                // 💡 uid/question을 함께 저장 — 아래 👍/👎 피드백(window.saveGanttQaFeedback)이 이 답변을
                //    질문과 묶어서 기록하고, 나중에 [🤖 일괄개선]이 "무슨 질문에 어떻게 잘못 답했는지"를
                //    AI에게 다시 보여줄 수 있게 한다.
                window._ganttQaHistory.push({ role: 'ai', text: processed.text, uid: 'qamsg_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6), question: question, mailDraftId: processed.mailDraftId, noticeDraftId: processed.noticeDraftId, alarmDraftId: processed.alarmDraftId, ganttEditDraftId: processed.ganttEditDraftId, ganttAddDraftId: processed.ganttAddDraftId, openExecDraftId: processed.openExecDraftId });
                if (_qaRoute) { try { window._ganttQaHistory[window._ganttQaHistory.length - 1].route = _qaRoute; } catch (e) { /* ignore */ } }
            }
        } catch (e) {
            if (window._ganttQaOpToken === _sendOpToken) {
                window._ganttQaHistory.pop();
                window._ganttQaHistory.push({ role: 'ai', text: '⚠️ 오류: ' + (e && e.message ? e.message : e), error: true });
            }
        } finally {
            window._ganttQaSending = false;
            if (window._ganttQaOpToken === _sendOpToken) {
                // 취소 안 됨 — 정상 복원
                window._renderGanttQaMessages();
                input.disabled = false;
                input.focus();
                if (sendBtn) {
                    sendBtn.disabled = false; sendBtn.textContent = window._currentLang === 'en' ? 'Send' : '전송';
                    sendBtn.style.background = '#e8f4fd'; sendBtn.style.color = '#1a4f7a'; sendBtn.style.borderColor = '#a5c8f0';
                    sendBtn.onmouseover = function() { this.style.background='#cfe6fa'; this.style.borderColor='#7fb0dd'; };
                    sendBtn.onmouseout  = function() { this.style.background='#e8f4fd'; this.style.borderColor='#a5c8f0'; };
                    sendBtn.onclick = function() { window.sendGanttQaMessage(); };
                }
            }
            // 취소된 경우엔 cancel handler가 이미 UI를 복원했으므로 여기서 건드리지 않음
        }
    };

    // ── 💡 [2026-08-31 신규] AI 문답 피드백(👍/👎) + AI 프롬프트 자동개선 요청 ─────────────
    //    AI 프로젝트 요약의 피드백/개선 시스템(saveProjectSummaryFeedback / triggerProjectSummaryPromptImprove /
    //    showPsImprovePreviewModal / applyImprovedPsPrompt)과 완전히 동일한 설계를 그대로 재사용하되,
    //    요약은 "리포트 1건"을 평가하는 반면 문답은 "채팅 메시지 하나하나"를 평가한다는 차이만 있다.
    //    diff 유틸(_simpleLineDiff/renderPromptDiffHtml)·관리자 비밀번호(verifyAdminPassword)는
    //    이미 있는 범용 함수를 그대로 재사용한다.
    const _QAF_KEY = 'gantt_qa_feedback';
    window._lastQaFeedbackUid = null; // 방금 저장한 피드백의 대상 메시지 uid (개선 요청 시 코멘트를 채워넣을 대상)

    window._qaFeedbackFor = function(uid) {
        if (!uid) return null;
        const log = JSON.parse(localStorage.getItem(_QAF_KEY) || '[]');
        return log.find(function(x) { return x.uid === uid; }) || null;
    };

    window.saveGanttQaFeedback = function(uid, rating) {
        const msg = (window._ganttQaHistory || []).find(function(m) { return m.uid === uid; });
        if (!msg) return;
        let log = JSON.parse(localStorage.getItem(_QAF_KEY) || '[]');
        let entry = log.find(function(x) { return x.uid === uid; });
        if (!entry) {
            entry = { uid: uid, date: new Date().toISOString(), promptVersion: window._ganttQaPromptVersion || 1, question: msg.question || '', answer: msg.text || '', userComment: '', rating: rating, improved: false };
            log.unshift(entry);
            if (log.length > 200) log = log.slice(0, 200);
        } else {
            entry.rating = rating; // 재평가(마음이 바뀐 경우) — 기존 코멘트/기록은 유지
        }
        localStorage.setItem(_QAF_KEY, JSON.stringify(log));

        if (rating === 'good') window._lastQaFeedbackUid = null;
        else window._lastQaFeedbackUid = uid;

        if (window.showToast && rating === 'good') window.showToast(window._t('👍 피드백이 저장되었습니다.', '👍 Feedback saved.'), 'info');
        window._renderGanttQaMessages(); // 버튼 활성 표시 + "💡 의견" 링크 노출 갱신
    };

    // ── 💡 개선 요청 코멘트 입력 모달 (AI 요약의 ps-improve-comment-modal과 별도 — id 충돌 방지) ──
    window.openQaImproveCommentModal = function(uid) {
        window._lastQaFeedbackUid = uid;
        let modal = document.getElementById('gantt-qa-improve-comment-modal');
        if (!modal) {
            modal = document.createElement('div');
            modal.id = 'gantt-qa-improve-comment-modal';
            modal.style.cssText = 'display:none; position:fixed; inset:0; z-index:9250; background:rgba(255,218,185,0.22);';
            modal.innerHTML = `
            <div id="gantt-qa-improve-comment-box" onclick="event.stopPropagation()" style="position:fixed; background:#fff; border-radius:10px; width:var(--modal-w-md); max-width:92vw; box-shadow:0 8px 32px rgba(0,0,0,0.22); top:50%; left:50%; transform:translate(-50%,-50%); resize:both; overflow:hidden; min-width:340px; min-height:200px;">
                <div id="gantt-qa-improve-comment-drag" style="padding:13px 18px; border-bottom:1px solid #a5c8f0; font-weight:bold; font-size:14px; background:#e7f3ff; border-radius:10px 10px 0 0; display:flex; justify-content:space-between; align-items:center; cursor:grab; color:#1971c2;">
                    <span>✏️ <span id="gantt-qa-improve-comment-title">${window._currentLang === 'en' ? 'What was the problem?' : '어떤 부분이 문제였나요?'}</span></span>
                    <button onclick="event.stopPropagation(); document.getElementById('gantt-qa-improve-comment-modal').style.display='none'" title="${window._currentLang === 'en' ? 'Close' : '닫기'}" style="background:var(--modal-icon-bg); border:1px solid var(--modal-icon-border); border-radius:6px; color:var(--modal-icon-text); font-size:16px; cursor:pointer; width:28px; height:28px; padding:0; line-height:1; flex-shrink:0; display:flex; align-items:center; justify-content:center; transition:0.15s;" onmouseover="this.style.background='var(--modal-icon-hover-bg)'; this.style.borderColor='#adb5bd';" onmouseout="this.style.background='var(--modal-icon-bg)'; this.style.borderColor='var(--modal-icon-border)';">✕</button>
                </div>
                <div style="padding:18px;">
                    <textarea id="gantt-qa-improve-comment-input" placeholder="${window._currentLang === 'en' ? "e.g. Said 'not found in the data' even though the value exists (optional)" : "예: 데이터에 있는 값인데도 '데이터에서 확인되지 않습니다'라고 답함 (선택 입력)"}"
                        style="width:100%; min-height:80px; font-size:13px; border:1px solid #ced4da; border-radius:6px; padding:8px; box-sizing:border-box; resize:vertical;"></textarea>
                    <div style="display:flex; gap:8px; margin-top:12px;">
                        <button onclick="window.submitQaImproveComment()" onmouseover="this.style.background='#c9ecd3'; this.style.borderColor='#7cc494';" onmouseout="this.style.background='#e6f6ea'; this.style.borderColor='#a8dab8';" style="flex:1; padding:9px; background:#e6f6ea; color:#1f7a3d; border:1px solid #a8dab8; border-radius:6px; font-size:13px; font-weight:bold; cursor:pointer; transition:background .15s, border-color .15s;">${window._bi('🤖 요청', '🤖 Request')}</button>
                        <button onclick="document.getElementById('gantt-qa-improve-comment-modal').style.display='none'" onmouseover="this.style.background='#e9ecef'; this.style.borderColor='#adb5bd';" onmouseout="this.style.background='#f8f9fa'; this.style.borderColor='#ccc';" style="flex:1; padding:9px; background:#f8f9fa; color:#555; border:1px solid #ccc; border-radius:6px; font-size:13px; cursor:pointer; transition:background .15s, border-color .15s;">${window._bi('✖ 취소', '✖ Cancel')}</button>
                    </div>
                </div>
            </div>`;
            document.body.appendChild(modal);
            window._makeDraggable('gantt-qa-improve-comment-box', 'gantt-qa-improve-comment-drag');
            window._bindClickToFront('gantt-qa-improve-comment-modal');
        }
        document.getElementById('gantt-qa-improve-comment-input').value = '';
        modal.style.display = 'block';
        if (window.bringModalToFront) window.bringModalToFront('gantt-qa-improve-comment-modal');
    };

    window.submitQaImproveComment = function() {
        const comment = document.getElementById('gantt-qa-improve-comment-input').value.trim();
        document.getElementById('gantt-qa-improve-comment-modal').style.display = 'none';

        if (window._lastQaFeedbackUid) {
            const log = JSON.parse(localStorage.getItem(_QAF_KEY) || '[]');
            const it = log.find(function(x) { return x.uid === window._lastQaFeedbackUid; });
            if (it) { it.userComment = comment; localStorage.setItem(_QAF_KEY, JSON.stringify(log)); }
        }
        window.triggerGanttQaPromptImprove('instant', comment);
    };

    // 💡 다운스트림 코드가 의존하는 데이터 삽입 자리(${...})가 개선된 프롬프트에도 살아있는지 검사
    //    (AI 요약의 validateProjectSummaryPromptStructure와 동일한 목적)
    window.validateGanttQaPromptStructure = function(promptText) {
        const requiredPlaceholders = ['${todayStr}', '${projectLine}', '${overviewText}', '${memberText}', '${materialText}',
            '${customerSpecText}', '${mcTableText}', '${elecPartsText}', '${addressText}', '${totalTasks}', '${taskListText}',
            '${mailSection}', '${recentLogsText}', '${historyText}', '${question}'];
        const missing = [];
        requiredPlaceholders.forEach(function(p) {
            if (promptText.indexOf(p) === -1) missing.push('플레이스홀더: ' + p);
        });
        return missing; // 빈 배열이면 이상 없음
    };

    window.triggerGanttQaPromptImprove = async function(mode, instantComment) {
        const currentPrompt = localStorage.getItem('gantt_qa_prompt') || window._defaultGanttQaPromptTemplate || '';
        const apiKey = window.getActiveAiKey();
        let casesText = '';
        let targetUids = [];

        if (mode === 'instant') {
            const log = JSON.parse(localStorage.getItem(_QAF_KEY) || '[]');
            const fb = window._lastQaFeedbackUid ? log.find(function(x) { return x.uid === window._lastQaFeedbackUid; }) : null;
            targetUids = fb ? [fb.uid] : [];
            casesText = `[케이스 1]\n질문: ${(fb && fb.question) || ''}\nAI 답변: ${(fb && fb.answer) || ''}\n\n사용자 코멘트: ${instantComment || '(없음)'}`;
        } else {
            // 💡 배치 모드 — 지금까지 쌓인 👎 피드백(improved:false) 케이스를 모아 한 번에 개선 요청
            const log = JSON.parse(localStorage.getItem(_QAF_KEY) || '[]');
            const pending = log.filter(function(x) { return x.rating === 'bad' && !x.improved; }).slice(0, 10);
            targetUids = pending.map(function(x) { return x.uid; });
            if (!pending.length) {
                alert(window._t('⚠️ 개선할 피드백 케이스가 없습니다.\n먼저 AI 답변 아래 👎 버튼을 눌러 케이스를 쌓아주세요.', '⚠️ No feedback cases to improve from.\nPlease click 👎 under an AI answer first to collect some cases.'));
                return;
            }
            casesText = pending.map(function(fb, i) {
                return `[케이스 ${i + 1}] (${fb.date ? fb.date.slice(0, 10) : ''})\n질문: ${fb.question || ''}\nAI 답변: ${fb.answer || ''}\n사용자 코멘트: ${fb.userComment || '(없음)'}`;
            }).join('\n\n---\n\n');
        }

        const PROTECTED_STRUCTURE_RULE = `\n\n🔒 절대 변경 금지 규칙 (반드시 준수):\n프롬프트 내용을 개선하되, 아래 구조적 요소는 절대 이름/형식을 바꾸지 마세요. 이 값들은 다른 프로그램 코드가 그대로 파싱/치환하고 있어서, 조금이라도 바뀌면 시스템이 깨집니다.\n1. 아래 플레이스홀더는 정확히 이 이름 그대로 유지해야 합니다(삭제/이름변경/오타 금지, 정확히 한 번 이상씩): \${todayStr} \${projectLine} \${overviewText} \${memberText} \${materialText} \${customerSpecText} \${mcTableText} \${elecPartsText} \${addressText} \${totalTasks} \${taskListText} \${mailSection} \${recentLogsText} \${historyText} \${question}\n2. [[ACTION:SET_ALARM:번호]] / [[ACTION:CLEAR_ALARM:번호]] / [[ACTION:VIEW_MAIL:번호]] 태그 형식과 그 사용 규칙 설명은 그대로 유지하세요(이 정확한 문자열 패턴을 다른 코드가 정규식으로 찾아서 실제 알람 설정/원문 조회 기능을 실행합니다).\n표현/지시문/설명 등 나머지는 자유롭게 개선해도 됩니다.`;

        const improvePrompt = `당신은 AI 프롬프트 개선 전문가입니다.\n아래는 현재 사용 중인 "AI 문답(Gantt 프로젝트에 대해 자유 질문에 답하는 챗봇)" 프롬프트와, 이 프롬프트로 답변했을 때 사용자가 "나쁨"으로 평가한 사례입니다.\n\n=== 현재 프롬프트 ===\n${currentPrompt}\n\n=== 실패 케이스 ===\n${casesText}${PROTECTED_STRUCTURE_RULE}\n\n위 케이스에서 프롬프트의 어떤 부분이 문제인지 분석하고, 개선된 프롬프트 전문을 제안해주세요.\n\n반드시 아래 형식 그대로만 응답하세요. JSON이나 코드블록(\`\`\`)은 절대 사용하지 마세요.\n\n===ANALYSIS===\n(여기에 문제점 분석을 3줄 이내로 작성)\n===PROMPT===\n(여기에 개선된 프롬프트 전문을 기존과 동일한 형식으로 작성)\n===END===`;

        if (window.showToast) window.showToast(window._t('🤖 AI 개선 요청 중...', '🤖 Requesting AI improvement...'), 'info');
        try {
            const callResult = await window.callAiBackend(apiKey, improvePrompt);
            if (!callResult.ok) throw callResult.error;
            const data = callResult.data;
            const text = data.result?.candidates?.[0]?.content?.parts?.[0]?.text || '';

            const cleaned = text.replace(/```[a-z]*|```/gi, '').trim();
            const analysisMatch = cleaned.match(/===ANALYSIS===([\s\S]*?)===PROMPT===/);
            const promptMatch   = cleaned.match(/===PROMPT===([\s\S]*?)(===END===|$)/);
            const analysis = analysisMatch ? analysisMatch[1].trim() : '';
            const improvedPrompt = promptMatch ? promptMatch[1].trim() : '';
            const isTruncated = !/===END===/.test(cleaned);

            if (!improvedPrompt) throw new Error(window._t('AI 응답 형식을 해석하지 못했습니다.', 'Could not parse the AI response format.'));
            const structIssues = window.validateGanttQaPromptStructure(improvedPrompt);
            window.showQaImprovePreviewModal(analysis, improvedPrompt, targetUids, currentPrompt, isTruncated, structIssues);
        } catch (e) {
            alert(window._t('❌ AI 개선 요청 실패: ', '❌ AI improvement request failed: ') + (e && e.message ? e.message : e));
        }
    };

    // ── 💡 개선 결과 미리보기 모달 (diff 유틸은 AI 요약과 공유, 모달 자체는 별도) ──────────
    window.showQaImprovePreviewModal = function(analysis, improvedPrompt, targetUids, originalPrompt, isTruncated, structIssues) {
        let modal = document.getElementById('gantt-qa-improve-modal');
        if (!modal) {
            modal = document.createElement('div');
            modal.id = 'gantt-qa-improve-modal';
            modal.style.cssText = 'display:none; position:fixed; inset:0; z-index:9300; pointer-events:none; background:none;';
            modal.innerHTML = `
            <div id="gantt-qa-improve-box" onclick="event.stopPropagation()" style="pointer-events:all; position:fixed; background:#fff; border-radius:10px; width:var(--modal-w-md); max-width:92vw; max-height:88vh; display:flex; flex-direction:column; box-shadow:0 8px 32px rgba(0,0,0,0.22); top:50%; left:50%; transform:translate(-50%,-50%); resize:both; overflow:hidden; min-width:400px; min-height:300px;">
                <div id="gantt-qa-improve-drag" style="padding:13px 18px; border-bottom:1px solid #a5c8f0; font-weight:bold; font-size:14px; background:#e7f3ff; border-radius:10px 10px 0 0; display:flex; justify-content:space-between; align-items:center; cursor:grab; color:#1971c2;">
                    <span>🤖 <span id="gantt-qa-improve-title">${window._currentLang === 'en' ? 'AI Prompt Improvement Suggestion (AI Q&A)' : 'AI 프롬프트 개선 제안 (AI 문답)'}</span></span>
                    <button onclick="document.getElementById('gantt-qa-improve-modal').style.display='none'" title="${window._currentLang === 'en' ? 'Close' : '닫기'}" style="background:var(--modal-icon-bg); border:1px solid var(--modal-icon-border); border-radius:6px; color:var(--modal-icon-text); font-size:16px; cursor:pointer; width:28px; height:28px; padding:0; line-height:1; flex-shrink:0; display:flex; align-items:center; justify-content:center; transition:0.15s;" onmouseover="this.style.background='var(--modal-icon-hover-bg)'; this.style.borderColor='#adb5bd';" onmouseout="this.style.background='var(--modal-icon-bg)'; this.style.borderColor='var(--modal-icon-border)';">✕</button>
                </div>
                <div id="gantt-qa-improve-truncate-warning" style="display:none; margin:10px 16px 0; padding:8px 12px; background:#fff3cd; border:1px solid #ffc107; border-radius:6px; font-size:12px; color:#856404;"></div>
                <div id="gantt-qa-improve-struct-warning" style="display:none; margin:10px 16px 0; padding:8px 12px; background:#ffe3e3; border:1px solid #e03131; border-radius:6px; font-size:12px; color:#c92a2a;"></div>
                <div style="padding:12px 16px; flex:1; overflow-y:auto; display:flex; flex-direction:column; gap:10px;">
                    <div>
                        <div style="font-size:12px; font-weight:bold; color:#495057; margin-bottom:4px;">🔍 문제점 분석</div>
                        <div id="gantt-qa-improve-analysis-text" style="font-size:12px; color:#333; background:#f8f9fb; border:1px solid #e6e9ef; border-radius:6px; padding:10px; white-space:pre-wrap; line-height:1.6;"></div>
                    </div>
                    <div>
                        <div style="font-size:12px; font-weight:bold; color:#495057; margin-bottom:4px;">🔀 변경사항 (원본 대비)
                            <span style="font-weight:normal; color:#999;">(빨강=삭제, 초록=추가)</span>
                        </div>
                        <div id="gantt-qa-improve-diff-view" style="max-height:220px; overflow-y:auto; font-size:11.5px; font-family:'Malgun Gothic',monospace; border:1px solid #e6e9ef; border-radius:6px; line-height:1.5; background:#fff;"></div>
                    </div>
                    <div style="flex:1; display:flex; flex-direction:column;">
                        <div style="font-size:12px; font-weight:bold; color:#495057; margin-bottom:4px;">✏️ 개선된 프롬프트 (수정 가능)</div>
                        <textarea id="gantt-qa-improve-prompt-textarea" style="flex:1; min-height:200px; font-size:12px; font-family:'Malgun Gothic',monospace; border:1px solid #ced4da; border-radius:6px; padding:10px; resize:vertical; line-height:1.6;"></textarea>
                    </div>
                </div>
                <div style="padding:12px 16px; display:flex; gap:8px; border-top:1px solid #eee;">
                    <button onclick="window.applyImprovedQaPrompt()" onmouseover="this.style.background='#c9ecd3'; this.style.borderColor='#7cc494';" onmouseout="this.style.background='#e6f6ea'; this.style.borderColor='#a8dab8';" style="flex:1; padding:10px; background:#e6f6ea; color:#1f7a3d; border:1px solid #a8dab8; border-radius:6px; font-size:13px; font-weight:bold; cursor:pointer; transition:background .15s, border-color .15s;">✅ 채택</button>
                    <button onclick="document.getElementById('gantt-qa-improve-modal').style.display='none'" onmouseover="this.style.background='#e9ecef'; this.style.borderColor='#adb5bd';" onmouseout="this.style.background='#f8f9fa'; this.style.borderColor='#ccc';" style="flex:1; padding:10px; background:#f8f9fa; color:#555; border:1px solid #ccc; border-radius:6px; font-size:13px; cursor:pointer; transition:background .15s, border-color .15s;">❌ 무시</button>
                </div>
            </div>`;
            document.body.appendChild(modal);
            window._makeDraggable('gantt-qa-improve-box', 'gantt-qa-improve-drag');
            window._bindClickToFront('gantt-qa-improve-modal');
        }

        const warnBar = document.getElementById('gantt-qa-improve-truncate-warning');
        warnBar.textContent = '⚠️ AI 응답이 중간에 잘렸을 수 있습니다 (종료 마커 없음). 채택 전 아래 프롬프트 끝부분을 꼭 확인하세요.';
        warnBar.style.display = isTruncated ? 'block' : 'none';

        const structBar = document.getElementById('gantt-qa-improve-struct-warning');
        if (structIssues && structIssues.length) {
            structBar.innerHTML = '🚨 다른 코드가 의존하는 필수 요소가 빠진 것 같습니다: <b>' + structIssues.join(', ') + '</b>';
            structBar.style.display = 'block';
        } else {
            structBar.style.display = 'none';
        }

        document.getElementById('gantt-qa-improve-diff-view').innerHTML = window.renderPromptDiffHtml(originalPrompt || '', improvedPrompt);
        document.getElementById('gantt-qa-improve-analysis-text').textContent = analysis;
        document.getElementById('gantt-qa-improve-prompt-textarea').value = improvedPrompt;
        modal._targetUids = targetUids || [];
        modal.style.display = 'block';
        window.bringModalToFront('gantt-qa-improve-modal');
    };

    // ── 💡 개선 프롬프트 채택 ───────────────────────────────────────────────
    window.applyImprovedQaPrompt = async function() {
        const text = document.getElementById('gantt-qa-improve-prompt-textarea').value.trim();
        if (!text) { alert(window._t('프롬프트가 비어있습니다.', 'The prompt is empty.')); return; }

        if (!window.verifyAdminPassword(window._t('🔒 개선된 프롬프트를 채택하려면 관리자 비밀번호를 입력하세요.\n(대/소문자 구분 없음)', '🔒 Enter the admin password to adopt the improved prompt.\n(case-insensitive)'))) {
            alert(window._t('❌ 비밀번호 인증 실패. 채택이 취소되었습니다.', '❌ Authentication failed. Adoption cancelled.'));
            return;
        }

        const oldPrompt = localStorage.getItem('gantt_qa_prompt') || window._defaultGanttQaPromptTemplate || '';
        window._ganttQaPromptVersion = (window._ganttQaPromptVersion || 1) + 1;
        localStorage.setItem('gantt_qa_prompt_version', String(window._ganttQaPromptVersion));
        localStorage.setItem('gantt_qa_prompt', text);

        // ✅ 변경 이력 저장 — 이력 테이블(showQaPromptLogs)은 gantt_qa_prompt_logs를 읽으므로, 버전
        //    스냅샷(versions)만 남기고 이 로그를 빼먹으면 AI 개선으로 채택한 버전이 이력 화면에 안 보인다.
        let qaLogs = JSON.parse(localStorage.getItem('gantt_qa_prompt_logs') || '[]');
        qaLogs.push({
            time: new Date().toLocaleString('ko-KR'),
            userName: (window.currentUserName || localStorage.getItem('gantt_local_user') || '알 수 없음') + ' (AI개선 채택 v' + window._ganttQaPromptVersion + ')',
            oldPrompt: oldPrompt.substring(0, 200) + (oldPrompt.length > 200 ? '...' : ''),
            newPrompt: text.substring(0, 200) + (text.length > 200 ? '...' : '')
        });
        if (qaLogs.length > 20) qaLogs = qaLogs.slice(-20);
        localStorage.setItem('gantt_qa_prompt_logs', JSON.stringify(qaLogs));
        window.saveQaPromptVersionSnapshot(text, 'AI개선 채택 v' + window._ganttQaPromptVersion);

        const modal = document.getElementById('gantt-qa-improve-modal');
        const uids = (modal && modal._targetUids) || [];
        if (uids.length) {
            const log = JSON.parse(localStorage.getItem(_QAF_KEY) || '[]');
            uids.forEach(function(uid) {
                const it = log.find(function(x) { return x.uid === uid; });
                if (it) it.improved = true;
            });
            localStorage.setItem(_QAF_KEY, JSON.stringify(log));
        }

        if (window.isDriveConnected && window.saveGanttQaPromptToDrive) {
            const ok = await window.saveGanttQaPromptToDrive(text);
            if (ok) {
                localStorage.removeItem('gantt_qa_prompt_pending_push');
                window.showToast(window._t('✅ 개선된 프롬프트가 채택되어 드라이브에 저장되었습니다. (v', '✅ Improved prompt adopted and saved to Drive. (v') + window._ganttQaPromptVersion + ')', 'success', 4000);
            } else {
                localStorage.setItem('gantt_qa_prompt_pending_push', '1');
                alert(window._t('⚠️ 로컬에는 저장됐지만 드라이브 업로드에 실패했습니다. 다음 드라이브 연결 시 자동으로 다시 시도합니다.', '⚠️ Saved locally, but uploading to Drive failed. It will retry automatically on the next Drive connection.'));
            }
        } else {
            localStorage.setItem('gantt_qa_prompt_pending_push', '1');
            window.showToast(window._t('✅ 개선된 프롬프트가 채택되었습니다. (v', '✅ Improved prompt adopted. (v') + window._ganttQaPromptVersion + window._t(')\n(현재 드라이브 미연동 — 다음 연결 시 팀 공용으로 자동 반영됩니다)', ')\n(Drive not connected — will sync to the shared team copy on next connection)'), 'success', 6000);
        }
        modal.style.display = 'none';
        if (document.getElementById('gantt-qa-prompt-textarea')) document.getElementById('gantt-qa-prompt-textarea').value = text;
    };

    window.clearGanttQaChat = function() {
        if (window._ganttQaHistory.length && !confirm(window._t('대화 내용을 모두 지울까요?', 'Clear the entire conversation?'))) return;
        // 응답 대기 중에 대화삭제하면 진행 중 콜백을 무효화하고 입력 상태를 복원
        ++window._ganttQaOpToken;
        window._ganttQaSending = false;
        const _clrInput = document.getElementById('gantt-qa-input');
        if (_clrInput) { _clrInput.disabled = false; _clrInput.focus(); }
        const _clrBtn = document.getElementById('gantt-qa-send-btn');
        if (_clrBtn) {
            _clrBtn.disabled = false;
            _clrBtn.textContent = window._currentLang === 'en' ? 'Send' : '전송';
            _clrBtn.style.background = '#e8f4fd'; _clrBtn.style.color = '#1a4f7a'; _clrBtn.style.borderColor = '#a5c8f0';
            _clrBtn.onmouseover = function() { this.style.background='#cfe6fa'; this.style.borderColor='#7fb0dd'; };
            _clrBtn.onmouseout  = function() { this.style.background='#e8f4fd'; this.style.borderColor='#a5c8f0'; };
            _clrBtn.onclick = function() { window.sendGanttQaMessage(); };
        }
        window._ganttQaHistory = [];
        window._qaPendingWrite = null; window._ganttQaPendingEditDraft = null; window._ganttQaPendingAddDraft = null; window._ganttQaPendingConfirmButtons = null;
        window._ganttQaPendingMailDraft = null; // 💡 대화를 지우면 남아있던 메일 초안도 함께 무효화
        window._ganttQaPendingNoticeDraft = null; // 💡 공지 초안도 함께 무효화
        window._ganttQaPendingAlarmDraft = null; // 💡 알람 세부 설정 초안도 함께 무효화
        window._aiOtherProjectDataCache = {}; // 💡 이전 대화에서 조회했던 다른 프로젝트 데이터도 함께 비움
        window._ganttQaLastSpokenUid = null; // 🎙️ 대화를 지우면 "이미 읽어준 답변" 기록도 초기화
        if (window.speechSynthesis) window.speechSynthesis.cancel();
        window._renderGanttQaMessages();
    };

    // ═══════════════════════════════════════════════════════════
    // 🎙️ [2026-09-08 신규] AI 문답 음성 챗 — 브라우저 내장 Web Speech API만 사용(백엔드/추가
    //    라이브러리 없음). 서버 API 키가 필요 없는 두 축:
    //      1) 🎤 음성 입력(STT) — webkitSpeechRecognition으로 말한 내용을 받아쓰기 → 자동 전송
    //      2) 🔊 음성 출력(TTS) — speechSynthesis로 AI 답변을 소리 내어 읽어줌(토글, localStorage 기억)
    //    Chrome/Edge 계열에서만 완전히 동작(Safari는 SpeechRecognition 미지원 브라우저가 많음) —
    //    미지원 브라우저에선 마이크 버튼 클릭 시 안내만 하고 조용히 실패.
    // ═══════════════════════════════════════════════════════════
    window._ganttQaVoiceOutputEnabled = localStorage.getItem('gantt_qa_voice_output') === '1';
    window._ganttQaLastSpokenUid = null;
    window._ganttQaRecognition = null;

    // 마크다운 기호·내부 액션 태그를 읽었을 때 "별표", "샵" 같은 잡음 없이 자연스럽게 들리도록 정리
    window._ganttQaStripForSpeech = function(text) {
        return (text || '')
            .replace(/\[\[ACTION:[^\]]*\]\]/g, '')
            .replace(/```[\s\S]*?```/g, ' ')
            .replace(/`([^`]+)`/g, '$1')
            .replace(/\*\*([^*]+)\*\*/g, '$1')
            .replace(/\*([^*]+)\*/g, '$1')
            .replace(/^#{1,6}\s+/gm, '')
            .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
            .replace(/^[-*]\s+/gm, '')
            .replace(/\n{2,}/g, '. ')
            .replace(/\n/g, ' ')
            .trim();
    };

    // 🐛 [2026-09-08 버그수정] "음성문답" 지속 모드에서, AI 답변이 화면에 그려지는 시점(sendGanttQaMessage
    //    반환 시점)과 실제로 스피커에서 다 읽어주는 시점은 다르다(speechSynthesis.speak는 비동기로 큐에
    //    넣고 바로 반환됨) — 그런데 마이크 재시작 로직(_ganttQaStartListening의 rec.onend)이 "답변까지
    //    받았으면" 바로 재시도했기 때문에, AI가 아직 답을 소리 내어 읽는 도중에 마이크가 다시 켜져서
    //    스피커 소리(AI 자신의 목소리)를 마이크가 되받아 인식 → 새 질문으로 자동전송 → 그 답을 또 읽고
    //    또 되받는 식으로 "혼자 계속 대화"하며 응답이 밀리고 화면이 안 먹히는 것처럼 보이는 문제가 있었다.
    //    이제 utterance가 실제로 끝날 때 resolve되는 Promise를 남겨두고, 듣기 재시작 전에 그걸 기다린다.
    window._ganttQaSpeakPromise = null;

    window._ganttQaSpeak = function(text) {
        if (!window._ganttQaVoiceOutputEnabled || !window.speechSynthesis) return;
        const clean = window._ganttQaStripForSpeech(text);
        if (!clean) return;
        window.speechSynthesis.cancel(); // 이전에 읽던 문장이 남아있으면 끊고 새로 읽음
        const utter = new SpeechSynthesisUtterance(clean);
        utter.lang = window._currentLang === 'en' ? 'en-US' : 'ko-KR';
        utter.rate = 1.0;
        window._ganttQaSpeakPromise = new Promise(function(resolve) {
            utter.onend = resolve;
            utter.onerror = resolve; // 읽다가 오류가 나도 영원히 안 풀리는 대기가 되지 않게
        });
        window.speechSynthesis.speak(utter);
    };

    // 음성문답 모드가 다시 듣기를 시작하기 전에 호출 — 방금 큐에 넣은 읽어주기가 끝날 때까지 기다린다
    //    (읽어줄 게 없었으면 즉시 통과). 에코 캔슬링이 없는 일반 스피커+마이크 환경을 감안해 다 읽은
    //    뒤에도 짧은 여유 시간을 살짝 더 둔다.
    window._ganttQaWaitForSpeechEnd = async function() {
        if (window._ganttQaSpeakPromise) {
            try { await window._ganttQaSpeakPromise; } catch (e) {}
        }
        await new Promise(function(r) { setTimeout(r, 300); });
    };

    // _renderGanttQaMessages()가 매번 다시 그릴 때 호출 — 아직 안 읽어준 최신 AI 답변(uid 있는 것 =
    //    실제 질문에 대한 답변만, "새 대화 시작" 같은 시스템 메시지는 uid가 없어 자동으로 제외됨)을 찾아 읽는다.
    window._ganttQaMaybeSpeakLatest = function() {
        if (!window._ganttQaVoiceOutputEnabled) return;
        const hist = window._ganttQaHistory || [];
        const last = hist[hist.length - 1];
        if (!last || last.role !== 'ai' || last.pending || last.error || !last.uid) return;
        if (last.uid === window._ganttQaLastSpokenUid) return;
        window._ganttQaLastSpokenUid = last.uid;
        window._ganttQaSpeak(last.text);
    };

    // 🔊/🔇 헤더 버튼 — [2026-09-08 수정] 옆 "📝 프롬프트" 버튼과 동일한 배경/호버 스타일(#e8f4fd →
    //    호버 시 #cfe6fa)로 통일 — 이전엔 항상 녹색 고정이었는데, 다른 헤더 버튼들과 안 어울린다는
    //    피드백으로 변경. 배경은 켜짐/꺼짐 상태와 무관하게 고정이고, 토글 시 아이콘(🔊↔🔇)만 바뀐다.
    window._ganttQaUpdateVoiceBtn = function() {
        const btn = document.getElementById('gantt-qa-voice-toggle-btn');
        if (!btn) return;
        const on = window._ganttQaVoiceOutputEnabled;
        const _vEn = window._currentLang === 'en';
        btn.textContent = on ? '🔊' : '🔇';
        btn.title = on
            ? (_vEn ? 'Voice replies: ON (click to mute)' : '음성 답변: 켜짐 (클릭하면 끄기)')
            : (_vEn ? 'Voice replies: OFF (click to read answers aloud)' : '음성 답변: 꺼짐 (클릭하면 AI 답변을 소리내어 읽어줌)');
    };

    window._ganttQaToggleVoiceOutput = function() {
        window._ganttQaVoiceOutputEnabled = !window._ganttQaVoiceOutputEnabled;
        localStorage.setItem('gantt_qa_voice_output', window._ganttQaVoiceOutputEnabled ? '1' : '0');
        window._ganttQaUpdateVoiceBtn();
        if (!window._ganttQaVoiceOutputEnabled && window.speechSynthesis) window.speechSynthesis.cancel();
        if (window._ganttQaVoiceOutputEnabled && window.showToast) {
            window.showToast(window._currentLang === 'en' ? '🔊 AI answers will now be read aloud.' : '🔊 이제부터 AI 답변을 음성으로 읽어줍니다.', 'info');
        }
    };

    // 🎙️ [2026-09-08 신규] "음성기능 꺼줘"/"음성 답변 켜줘/꺼줘"처럼 채팅창에 직접 타이핑(또는 말)한
    //    명령으로도 음성 관련 기능을 켜고 끌 수 있게 함 — AI에게 물어봐서 태그로 처리하게 하면 AI가
    //    깜빡하거나 다른 식으로 답할 위험이 있으므로, AI 호출 없이 여기서 바로 100% 확실하게 처리한다
    //    (sendGanttQaMessage 맨 앞에서 호출 — 매치되면 그 자리에서 끝내고 AI 호출 자체를 생략함).
    //    "음성문답/음성입력/마이크"가 함께 언급되면 🎤 듣기 모드(_ganttQaVoiceMode)를, 그 외엔
    //    기본적으로 🔊 답변 읽어주기(_ganttQaVoiceOutputEnabled)를 대상으로 한다.
    //    매치 안 되면 null을 반환해서 평소처럼 AI에게 물어보는 흐름으로 그대로 진행된다.
    window._ganttQaTryHandleVoiceCommand = function(question) {
        const text = (question || '').trim();
        if (!/음성/.test(text)) return null;
        const _vcEn = window._currentLang === 'en';
        const voiceIdx = text.indexOf('음성');
        const offMatch = text.match(/(꺼|끄|중지|정지|멈춰)/);
        const onMatch = text.match(/(켜|시작)/);
        // "음성"이라는 단어와 켜기/끄기 동사가 가까이 붙어있을 때만 명령으로 인식 — 멀리 떨어져 있으면
        // (예: 완전히 다른 얘기하다 우연히 "음성"과 "켜다"가 각각 등장) 오작동 방지 차원에서 무시
        // 🐛 [2026-09-08 버그수정] `m && ...`는 m이 null이면 boolean false가 아니라 null을 그대로
        //    반환한다(단락평가) — 그 null이 아래 turnOn·_ganttQaVoiceOutputEnabled까지 흘러들어가
        //    "꺼짐" 상태가 실제로는 false가 아닌 null로 저장되던 문제가 있어 !!로 boolean화한다.
        const near = function(m) { return !!(m && Math.abs(m.index - voiceIdx) <= 14); };
        const isOff = near(offMatch);
        const isOn = near(onMatch);
        if (!isOff && !isOn) return null;
        const turnOn = !!(isOn && (!isOff || onMatch.index < offMatch.index));
        const isMicMode = /문답|입력|마이크/.test(text);

        if (isMicMode) {
            if (turnOn === window._ganttQaVoiceMode) {
                return turnOn
                    ? (_vcEn ? '🎙️ Voice Q&A mode is already on.' : '🎙️ 이미 음성문답 모드가 켜져 있어요.')
                    : (_vcEn ? '⌨️ Voice Q&A mode is already off.' : '⌨️ 이미 글자문답 모드예요.');
            }
            window._ganttQaToggleMic(); // 내부적으로 현재 상태의 반대로 전환 + 필요시 듣기 시작/중지
            return turnOn
                ? (_vcEn ? '🎙️ Voice Q&A mode is now ON — go ahead and speak.' : '🎙️ 음성문답 모드를 켰습니다 — 말씀해주세요.')
                : (_vcEn ? '⌨️ Switched back to Text Q&A mode.' : '⌨️ 글자문답 모드로 돌아왔습니다.');
        }

        if (window._ganttQaVoiceOutputEnabled === turnOn) {
            return turnOn
                ? (_vcEn ? '🔊 Voice replies are already on.' : '🔊 이미 음성 답변이 켜져 있어요.')
                : (_vcEn ? '🔇 Voice replies are already off.' : '🔇 이미 음성 답변이 꺼져 있어요.');
        }
        window._ganttQaVoiceOutputEnabled = turnOn;
        localStorage.setItem('gantt_qa_voice_output', turnOn ? '1' : '0');
        window._ganttQaUpdateVoiceBtn();
        if (!turnOn && window.speechSynthesis) window.speechSynthesis.cancel();
        return turnOn
            ? (_vcEn ? '🔊 Voice replies are now ON — I will read answers aloud.' : '🔊 이제부터 AI 답변을 음성으로 읽어드릴게요.')
            : (_vcEn ? '🔇 Voice replies are now OFF.' : '🔇 음성 답변 기능을 껐습니다.');
    };

    // ↩️↪️ [2026-09-08 신규] "이전으로/앞으로 되돌려줘"(Ctrl+Z/Ctrl+Y와 동일) — AI에게 물어서 판단하게
    //    하면 이미 정의된 태그 체계와 안 맞아 애매하게 추론하다 실패하거나 응답이 느려지므로, 음성 제어
    //    명령과 똑같이 AI 호출 자체를 생략하고 여기서 window.undoLastAction/redoLastAction을 바로
    //    호출한다(sendGanttQaMessage 맨 앞에서 호출). 되돌리기/다시실행과 무관한 문장에서 오작동하지
    //    않도록, "취소"/"복원"처럼 이 앱의 다른 기능(메일/공지/알람 초안 취소, 프롬프트 버전 복원 등)에서
    //    이미 쓰이는 단어는 트리거로 넣지 않고, "이전으로 되돌려/실행취소/undo/ctrl+z"처럼 뜻이 분명한
    //    표현만 인식한다. 매치 안 되면 null을 반환해 평소처럼 AI에게 물어보는 흐름으로 진행된다.
    window._ganttQaTryHandleUndoRedoCommand = function(question) {
        const text = (question || '').trim();
        if (!text) return null;
        const _urEn = window._currentLang === 'en';
        const redoPattern = /다시\s*실행|앞으로\s*되돌려|리두|\bredo\b|ctrl\s*\+?\s*y\b|ctrl\s*\+?\s*shift\s*\+?\s*z\b/i;
        const undoPattern = /이전(으로|\s*상태로)?\s*되돌려|뒤로\s*되돌려|실행\s*취소|되돌리기\s*해줘|언두|\bundo\b|ctrl\s*\+?\s*z\b/i;
        const isRedo = redoPattern.test(text);
        const isUndo = !isRedo && undoPattern.test(text); // "ctrl+shift+z"가 undo의 "ctrl+z"와도 겹쳐 보일 수 있어 redo를 먼저 판정
        if (!isUndo && !isRedo) return null;

        if (isRedo) {
            if (!window._redoStack || window._redoStack.length === 0) {
                return _urEn ? '↪️ Nothing to redo.' : '↪️ 다시 실행할 작업이 없습니다.';
            }
            window.redoLastAction();
            return _urEn ? '↪️ Redone (same as Ctrl+Y).' : '↪️ 다시 실행했습니다. (Ctrl+Y와 동일)';
        }
        if (!window._undoStack || window._undoStack.length < 2) {
            return _urEn ? '↩️ Nothing to undo.' : '↩️ 더 이상 실행 취소할 작업이 없습니다.';
        }
        window.undoLastAction();
        return _urEn ? '↩️ Undone (same as Ctrl+Z).' : '↩️ 실행 취소했습니다. (Ctrl+Z와 동일)';
    };

    // 🔔 [2026-09-12 신규] "알람" / "alarm" 로컬 명령 — AI 호출 없이 Gantt 알람 필터를 즉시 ON/OFF.
    //    ON: _알림=true인 업무만 표시(window._toggleAlarmFilter(true), 배지 표시).
    //    OFF: "알람 해제" / "알림 끄기" / "핀셋 해제" / "alarm off" / "전체" 입력 시.
    //    매치 안 되면 null 반환 → 평소처럼 AI 에게 물어보는 흐름으로 진행.
    //
    //    🔑 동의어 목록 (alarmSynonyms) — 사용자마다 다른 단어를 쓰므로 모두 인식:
    //    · 한국어: 알람, 알림, 핀셋, 핀셋알람, 핀셋알림, 마감알람, 마감알림
    //    · 영문:   alarm, reminder, notification
    //
    //    ⚠️ false positive 방어: 패턴이 ^...$로 전체 일치만 허용하므로
    //    "알람 설정해줘", "알림 관련 처리", "알람이라는 업무 찾아줘" 등은 매칭되지 않아
    //    자동으로 AI로 넘어감 — 업무명 안에 '알람' 글자가 포함된 행을 텍스트 검색으로
    //    찾으려면 "알람이라는 단어 포함된 업무 찾아줘"처럼 입력하면 된다.
    window._ganttQaTryHandleAlarmFilterCommand = function(question) {
        var text = (question || '').trim();
        if (!text) return null;
        var _en = window._currentLang === 'en';

        // 알람 관련 동의어 (OR 패턴) — 여기 추가하면 ON/OFF 양쪽 모두에 자동 적용됨
        var _aw = '알람|알림|핀셋알람|핀셋알림|핀셋|마감알람|마감알림|alarm|reminder|notification';

        // OFF 패턴: "알람 해제", "알림 끄기", "핀셋 해제", "alarm off", "전체 보기/표시" 등
        // 🐛 [2026-09-22 실사용 버그수정] 이 패턴에 ^...$ 전체일치 앵커가 빠져 있어서(위 주석은
        //    "전체 일치만 허용"이라고 돼 있었지만 실제로는 부분일치였음), "g310 핀셋 해제해줘"처럼
        //    특정 업무 하나의 알람을 끄려는 요청까지 "핀셋 해제"라는 부분 문자열만 보고 이 필터
        //    토글 명령으로 잘못 가로채 "✅ 알람 필터는 이미 꺼져 있습니다"만 답하고 정작 그 업무의
        //    알람은 전혀 안 건드리는 사고가 있었다(실사용 제보). \S*+뒤에 붙는 "해줘/주세요" 같은
        //    흔한 꼬리말은 여전히 허용하되, 전체 메시지가 "알람 끄기류 문구 하나"일 때만 매칭하도록
        //    ^...$로 좁힘 — "g310"처럼 앞에 다른 내용이 붙으면 이제 매칭 안 되고 일반 AI 경로로 감.
        var _offTail = '(?:해\\s*줘|해\\s*주세요|주세요|줘|부탁\\S*)?\\s*[.!?~]*';
        var offPattern = new RegExp(
            '^\\s*(?:' + _aw + ')\\s*(?:해제|끄기|끄|off\\b)\\S*' + _offTail + '\\s*$' +
            '|^\\s*alarm\\s*(?:filter\\s*)?(?:off|해제|끄기)\\S*' + _offTail + '\\s*$' +
            '|^\\s*전체\\s*(?:보기|표시|보여줘)\\s*$'
        , 'i');
        if (offPattern.test(text)) {
            if (!window._ganttAlarmFilterActive) {
                return _en ? '✅ Alarm filter is already off.' : '✅ 알람 필터는 이미 꺼져 있습니다.';
            }
            if (window._toggleAlarmFilter) window._toggleAlarmFilter(false);
            return _en ? '✅ Alarm filter OFF — all tasks are now visible.' : '✅ 알람 필터 꺼짐 — 전체 업무가 다시 표시됩니다.';
        }

        // ON 패턴: "알람", "알림", "핀셋", "reminder", "알람 보여줘", "알림 걸린 업무" 등
        // — ^...$로 전체 일치만 허용 → "알람 설정해줘"/"알림 관련 처리" 등은 AI에게 넘어감
        var onPattern = new RegExp('^(🔔\\s*)?(' + _aw + ')([\\s]*(보여|보기|있는|걸린|달린|설정된|업무|filter|on|켜|켜줘|보여줘|검색|찾아|정렬|뭐야|뭐|뭐가|있어|있나|있음|list|show))?$', 'i');
        if (onPattern.test(text)) {
            if (window._ganttAlarmFilterActive) {
                return _en ? '🔔 Alarm filter is already ON.' : '🔔 알람 필터가 이미 켜져 있습니다.';
            }
            var count = 0;
            if (typeof globalData !== 'undefined' && globalData) {
                for (var i = 1; i < globalData.length; i++) {
                    if (globalData[i] && globalData[i]._알림) count++;
                }
            }
            if (window._toggleAlarmFilter) window._toggleAlarmFilter(true);
            // 동의어 안내 — 어떤 단어를 써도 된다는 것을 응답에 포함
            var _synHint = _en
                ? '💡 "alarm" / "reminder" / "notification" all work.'
                : '💡 "알람" / "알림" / "핀셋" 중 어느 단어를 써도 됩니다. "해제"를 붙이면 전체가 다시 표시됩니다.';
            if (count === 0) {
                return _en
                    ? '🔔 Alarm filter ON — but no tasks have alarms set yet.\n' + _synHint
                    : '🔔 알람 필터 켜짐 — 아직 알람이 설정된 업무가 없습니다.\n' + _synHint;
            }
            return _en
                ? `🔔 Alarm filter ON — showing ${count} task(s) with alarms. Type "alarm off" to show all.\n` + _synHint
                : `🔔 알람 필터 켜짐 — 알람이 설정된 업무 ${count}건만 표시합니다.\n` + _synHint;
        }

        return null;
    };

    // 🔔🎯 [2026-09-22 신규, 사용자 요청] "g210 핀셋 걸어줘"/"#G50 알람 꺼줘" — 사람이 이미 정확한
    //    #G번호(globalData 인덱스)를 알려줬으므로 "어느 업무인지 찾기"는 AI가 필요 없는 순수
    //    기계적 작업. 메시지 전체가 "#G번호 + 알람단어 + 켜기/끄기 동사(+흔한 꼬리말)"일 때만
    //    매칭(전체일치 앵커) — "G210이랑 G211 업무 비교해줘"처럼 #G가 다른 목적으로 쓰인 문장은
    //    걸러진다. 매칭 안 되면 null 반환 → 기존 AI 경로(업무명으로 지칭하는 경우 등) 그대로.
    // 💡 [2026-09-22 신규, 사용자 요청 "G 없이 번호만 써도 안되나?"] 화면의 "No." 열은 WBS 접기/
    //    필터에 따라 매번 다시 매겨지는 "표시용" 번호라 실제 globalData 인덱스(#G)와 다를 수
    //    있다(위 _buildGanttQaContext의 visibleNoMap과 완전히 같은 DOM 읽기 방식 — AI 프롬프트가
    //    "G 없이 숫자만 말하면 표시No.로 해석하라"고 지시하는 것과 동일한 규칙을 로컬 명령에도
    //    그대로 적용). #G가 붙어 있으면 그 숫자를 실제 인덱스로 바로 쓰고, 안 붙어 있으면 이
    //    함수로 "지금 화면에 보이는 그 표시No."를 실제 인덱스로 바꿔서 쓴다 — 숫자를 곧바로
    //    인덱스로 오인해 엉뚱한 업무를 건드리는 사고를 막기 위함.
    window._ganttQaResolveDisplayNoToRealIdx = function(displayNo) {
        var tbody = document.getElementById('table-body');
        if (!tbody) return null;
        var trs = tbody.getElementsByTagName('tr');
        for (var i = 0; i < trs.length; i++) {
            var tr = trs[i];
            if (tr.style.display === 'none') continue; // 필터/WBS접힘으로 숨겨진 행은 표시No. 자체가 없음
            // ⚡ [2026-11-05] 화면 밖 행은 칸이 아직 없는 자리표시라 번호 span 이 없다(js/04j) →
            //    applyFilters 가 tr 에 적어 둔 data-vno 를 먼저 본다. 안 그러면 보이는데도 "못 찾음"이 된다.
            var visibleNo = parseInt(tr.dataset.vno, 10);
            if (isNaN(visibleNo)) {
                var span = tr.querySelector('.no-td .row-num-span');
                visibleNo = span && span.textContent ? parseInt(span.textContent, 10) : NaN;
            }
            if (visibleNo === displayNo) {
                var realIdx = parseInt(tr.dataset.rowIndex, 10);
                return isNaN(realIdx) ? null : realIdx;
            }
        }
        return null;
    };

    window._ganttQaTryHandleAlarmSingleGCommand = function(question) {
        var text = (question || '').trim();
        if (!text) return null;
        var _en = window._currentLang === 'en';
        var _aw = '알람|알림|핀셋알람|핀셋알림|핀셋|마감알람|마감알림|alarm|reminder|notification';
        var _offV = '꺼|끄|해제|취소|풀어|off';
        var _onV = '켜|걸어|설정|on\\b';
        var _tail = '\\s*(?:해\\s*줘|해\\s*주세요|주세요|줘|부탁\\S*)?\\s*[.!?~]*';
        // (#?g)는 이제 선택사항 — 있으면 실제 #G 인덱스, 없으면 화면 표시No.로 해석한다.
        var re = new RegExp('^\\s*(#?g)?\\s*(\\d+)\\s*번?\\s*(?:' + _aw + ')\\s*(' + _offV + '|' + _onV + ')\\S*' + _tail + '\\s*$', 'i');
        var m = re.exec(text);
        if (!m) return null;
        var hasG = !!m[1];
        var num = parseInt(m[2], 10);
        var idx;
        if (hasG) {
            idx = num;
        } else {
            idx = window._ganttQaResolveDisplayNoToRealIdx(num);
            if (idx === null || idx === undefined) {
                return _en ? `⚠️ Couldn't find a task with display No. ${num} on screen.` : `⚠️ 화면에 표시No. ${num}에 해당하는 업무가 없습니다.`;
            }
        }
        var isOff = new RegExp('^(?:' + _offV + ')', 'i').test(m[3]);
        var gd = (typeof globalData !== 'undefined') ? globalData : null;
        var row = gd && gd[idx];
        if (!row || row._level === undefined) {
            return _en ? `⚠️ Task #G${idx} was not found.` : `⚠️ #G${idx} 업무를 찾을 수 없습니다.`;
        }
        var res = isOff ? window._aiAssistClearAlarm(idx) : window._aiAssistSetAlarm(idx);
        if (!res || !res.ok) {
            return _en ? `⚠️ Failed to update the alarm for #G${idx}.` : `⚠️ #G${idx} 업무의 알람 처리에 실패했습니다.`;
        }
        if (isOff) {
            return res.alreadyOff
                ? (_en ? `📌 "${res.taskName}" (#G${idx}) already had its alarm off.` : `📌 "${res.taskName}" (#G${idx}) 업무는 이미 알람이 꺼져 있었습니다.`)
                : (_en ? `✅ Cleared the alarm for "${res.taskName}" (#G${idx}).` : `✅ "${res.taskName}" (#G${idx}) 업무의 알람을 해제했습니다.`);
        }
        return res.alreadyOn
            ? (_en ? `📌 "${res.taskName}" (#G${idx}) already had its alarm on.` : `📌 "${res.taskName}" (#G${idx}) 업무는 이미 알람이 켜져 있었습니다.`)
            : (_en ? `✅ Set the alarm for "${res.taskName}" (#G${idx}).` : `✅ "${res.taskName}" (#G${idx}) 업무에 알람을 설정했습니다.`);
    };

    // 🔔🔁 [2026-09-22 신규, 사용자 요청] "핀셋/알람 모두 해제·켜기" — 위 필터 명령과 달리 실제
    //    업무의 알람 플래그(_알림)를 바꾼다. 각 업무에 이미 켜짐/꺼짐 값이 있으므로 "켜진 것만
    //    찾아서 끈다"는 순수 기계적 작업이라 AI 판단이 전혀 필요 없다 — globalData를 직접 훑어
    //    _aiAssistSetAlarm/_aiAssistClearAlarm(AI 문답 태그 실행과 완전히 같은 함수, 새 토글
    //    로직을 만들지 않음)을 호출한다. "모두/전체/다/전부" 같은 수량어가 명시적으로 있을
    //    때만 매칭해서, "이 업무 알람 꺼줘"처럼 단일 업무를 가리키는 요청을 잘못 가로채지
    //    않는다 — 조건(날짜/담당자 등)까지 붙은 요청은 매칭시키지 않고 null을 반환해 아래
    //    _ganttQaDetectAlarmConditionalBulk로 넘어가게 한다.
    window._ganttQaTryHandleAlarmBulkCommand = function(question) {
        var text = (question || '').trim();
        if (!text) return null;
        var _en = window._currentLang === 'en';
        var _aw = '알람|알림|핀셋알람|핀셋알림|핀셋|마감알람|마감알림|alarm|reminder|notification';
        var _qw = '모두|전체|다|전부|all';
        var _offV = '꺼|끄|해제|취소|풀어|off';
        var _onV = '켜|on\\b';
        var _filler = '(?:지금|바로|좀)?\\s*';
        var _tail = '\\s*(?:해\\s*줘|해\\s*주세요|주세요|줘|부탁\\S*)?\\s*[.!?~]*';
        function bothOrders(verbPart) {
            return '(?:' + _filler + '(?:' + _aw + ')\\s*(?:' + _qw + ')|' + _filler + '(?:' + _qw + ')\\s*(?:' + _aw + '))\\s*(?:' + verbPart + ')\\S*' + _tail;
        }
        var offRe = new RegExp('^\\s*' + bothOrders(_offV) + '$', 'i');
        var onRe  = new RegExp('^\\s*' + bothOrders(_onV) + '$', 'i');
        var isOff = offRe.test(text);
        var isOn  = !isOff && onRe.test(text);
        if (!isOff && !isOn) return null;

        var changed = 0;
        var gd = (typeof globalData !== 'undefined' && globalData) ? globalData : [];
        for (var i = 1; i < gd.length; i++) {
            var row = gd[i];
            if (!row || row._level === undefined) continue;
            if (isOff) {
                if (row._알림) {
                    var r1 = window._aiAssistClearAlarm(i);
                    if (r1 && r1.ok && !r1.alreadyOff) changed++;
                }
            } else {
                if (!row._알림) {
                    var r2 = window._aiAssistSetAlarm(i);
                    if (r2 && r2.ok && !r2.alreadyOn) changed++;
                }
            }
        }
        if (!changed) {
            return isOff
                ? (_en ? '✅ There were no alarms to clear — nothing was on.' : '✅ 해제할 알람이 없습니다 — 이미 전부 꺼져 있습니다.')
                : (_en ? '✅ All tasks already have alarms set.' : '✅ 이미 모든 업무에 알람이 켜져 있습니다.');
        }
        return isOff
            ? (_en ? `🔔 Cleared alarms on ${changed} task(s).` : `🔔 업무 ${changed}건의 알람을 해제했습니다.`)
            : (_en ? `🔔 Set alarms on ${changed} task(s).` : `🔔 업무 ${changed}건에 알람을 설정했습니다.`);
    };

    // 🔔🤖 [2026-09-22 신규, 사용자 요청] "이번주 지난 알람 모두 해제해줘"처럼 수량어(모두/전체/다/
    //    전부)는 있지만 날짜/담당자 같은 조건이 붙어서 위 무조건부 명령엔 안 걸리는 경우 — AI
    //    판단 자체는 필요하지만, 전체 프로젝트(최대 300건) 대신 **지금 알람 켜진 업무만**(알람
    //    탭과 같은 window.collectAlarmItems(), 보통 훨씬 적음)을 프롬프트에 넣어 판단시킨다.
    //    켜기(ON) 조건부는 대상 후보(꺼진 업무 전체)가 오히려 더 커질 수 있어 지원 범위 밖 —
    //    끄기(OFF) 조건부만 지원(실사용 요청도 이 방향이었음).
    window._ganttQaDetectAlarmConditionalBulk = function(question) {
        var text = (question || '').trim();
        if (!text) return null;
        var _aw = '알람|알림|핀셋알람|핀셋알림|핀셋|마감알람|마감알림|alarm|reminder|notification';
        var _qw = '모두|전체|다|전부|all';
        var _offV = '꺼|끄|해제|취소|풀어|off';
        if (!new RegExp(_aw, 'i').test(text)) return null;
        if (!new RegExp(_qw, 'i').test(text)) return null;
        if (!new RegExp(_offV, 'i').test(text)) return null;
        // 이 시점에 도달했다는 건 위 _ganttQaTryHandleAlarmBulkCommand(무조건부 순수 패턴)에
        // 안 걸렸다는 뜻이므로(호출 순서상 이미 먼저 시도됨), 자연히 "조건부"만 남는다.
        return true;
    };

    window._ganttQaRunAlarmConditionalBulk = async function(question) {
        const _en = window._currentLang === 'en';
        window._ganttQaHistory.push({ role: 'user', text: question });
        const inputEl = document.getElementById('gantt-qa-input');
        if (inputEl) inputEl.value = '';
        const apiKey = window.getActiveAiKey ? window.getActiveAiKey() : null;
        if (!apiKey) {
            window._ganttQaHistory.push({ role: 'ai', text: window._t('먼저 [🤖 AI 도구 → ⚙️ 설정 → AI 분석 설정]에서 AI API 키를 입력하고 저장해주세요.', 'Please enter and save your AI API key in [🤖 AI Tools → ⚙️ Settings → AI Analysis Settings] first.') });
            window._renderGanttQaMessages();
            return;
        }
        const items = window.collectAlarmItems ? window.collectAlarmItems() : [];
        if (!items.length) {
            window._ganttQaHistory.push({ role: 'ai', text: window._t('📌 지금 알람이 켜진 업무가 없습니다.', '📌 No tasks currently have an alarm on.') });
            window._renderGanttQaMessages();
            return;
        }
        window._ganttQaHistory.push({ role: 'ai', text: '⏳ ' + window._t('알람 켜진 업무 중 조건에 맞는 것을 찾는 중...', 'Finding alarmed tasks that match your condition...'), pending: true });
        window._renderGanttQaMessages();
        let pendingPopped = false; // catch가 실수로 이미 지워진 자리(성공 메시지 등)를 또 지우지 않도록
        try {
            const listText = items.map(function(it) {
                const dueSign = it.diffDays >= 0 ? 'D-' + it.diffDays : 'D+' + Math.abs(it.diffDays);
                return `#G${it.rowIdx} | ${it.taskName} | ${_en ? 'assignee' : '담당'}:${it.assignee || '-'} | ${_en ? 'due' : '마감'}:${it.dueStr}(${dueSign}) | ${_en ? 'status' : '상태'}:${it.status || '-'}`;
            }).join('\n');
            const prompt = (_en
                ? `Below is the list of tasks that currently have an alarm ON.\n${listText}\n\nUser request: "${question}"\n\nList only the #G numbers of the tasks matching this request's condition, one per line, formatted exactly as "[[G:number]]". If none match, reply with just "none". No other text.`
                : `다음은 지금 알람이 켜져 있는 업무 목록입니다.\n${listText}\n\n사용자 요청: "${question}"\n\n이 요청 조건에 맞는 업무의 #G번호만, 각 줄에 하나씩 정확히 "[[G:번호]]" 형식으로 나열하세요. 조건에 맞는 게 하나도 없으면 "없음"이라고만 답하세요. 다른 설명은 쓰지 마세요.`);
            const result = await window.callAiBackend(apiKey, prompt, {});
            window._ganttQaHistory.pop();
            pendingPopped = true;
            if (!result.ok) {
                window._ganttQaHistory.push({ role: 'ai', text: '⚠️ ' + window._t('오류: ', 'Error: ') + (result.error && result.error.message ? result.error.message : result.error) });
                window._renderGanttQaMessages();
                return;
            }
            const text = (result.data.result && result.data.result.candidates && result.data.result.candidates[0]
                && result.data.result.candidates[0].content && result.data.result.candidates[0].content.parts
                && result.data.result.candidates[0].content.parts[0] && result.data.result.candidates[0].content.parts[0].text) || '';
            const matches = Array.from(text.matchAll(/\[\[G:(\d+)\]\]/g)).map(function(m) { return parseInt(m[1], 10); });
            if (!matches.length) {
                window._ganttQaHistory.push({ role: 'ai', text: window._t('📌 조건에 맞는 알람이 없습니다.', '📌 No alarms match that condition.') });
                window._renderGanttQaMessages();
                return;
            }
            let changed = 0;
            const names = [];
            matches.forEach(function(idx) {
                const r = window._aiAssistClearAlarm(idx);
                if (r && r.ok && !r.alreadyOff) { changed++; names.push(r.taskName); }
            });
            const nameList = names.length ? ':\n- ' + names.slice(0, 10).join('\n- ') + (names.length > 10 ? '\n...' : '') : '';
            window._ganttQaHistory.push({ role: 'ai', text: _en
                ? `🔔 Matched ${matches.length} task(s); cleared alarms on ${changed}${nameList}`
                : `🔔 조건에 맞는 업무 ${matches.length}건 중 ${changed}건의 알람을 해제했습니다${nameList}` });
        } catch (e) {
            if (!pendingPopped) window._ganttQaHistory.pop();
            window._ganttQaHistory.push({ role: 'ai', text: '⚠️ ' + window._t('오류: ', 'Error: ') + (e && e.message ? e.message : e) });
        }
        window._renderGanttQaMessages();
    };

    // 📊 [2026-09-14 신규] "엑셀로 내보내줘" 로컬 명령 — AI 호출 없이, 방금 조회에 성공한 SAP 원본
    //    데이터(_aiFetchSapContext가 캐싱해둔 window._lastSapFetchResult)를 곧바로 엑셀 파일로 저장.
    //    AI가 답변할 때 요약/재작성하면서 값이 미묘하게 바뀔 위험(빈 항목을 ``로 얼버무리는 등, 실사용
    //    제보로 확인된 패턴)을 피하려고, AI 답변 텍스트가 아니라 백엔드가 준 원본 탭 구분 텍스트를 그대로
    //    파싱해서 내보낸다 — "SAP 데이터/자재/BOM ... 엑셀로/출력/다운로드/내보내" 류 문구에 매치.
    // 💡 [2026-09-14 신규, 2026-09-15 분리] "엑셀로 내보내줘" 트리거 판정만 하는 함수 — 실제 처리는
    //    (캐시된 SAP 데이터가 없으면 그 자리에서 한 번 더 조회해야 할 수도 있어) sendGanttQaMessage의
    //    비동기 블록으로 옮겼다(예전엔 이 함수가 동기적으로 "캐시 없으면 바로 실패"만 했는데, 실사용
    //    에서 "SAP에서 502572 BOM 열어서 엑셀로 출력해줘"처럼 조회와 내보내기를 한 메시지에 같이
    //    요청하면 캐시가 아직 없어 곧바로 실패하던 문제가 확인됨, 2026-09-15).
    window._ganttQaExtractSapExportRequest = function(question) {
        var text = (question || '').trim();
        if (!text) return false;
        // 💡 "엑셀 출력도 가능해?"처럼 "지금 해달라"가 아니라 "이런 기능이 있는지" 묻는 질문까지
        //    실행 명령으로 오인하면 안 된다(실사용 제보 사례) — 물음표로 끝나거나 "가능"/"되나"/"될까"
        //    같은 여부를 묻는 표현이 있으면 로컬 명령으로 가로채지 않고 평소처럼 AI에게 넘긴다.
        var looksLikeQuestion = /[?？]\s*$/.test(text) || /(가능|되나|될까|되는지|하나요)/.test(text);
        return !looksLikeQuestion && /(엑셀|excel|xlsx)/i.test(text) && /(출력|내보내|다운로드|저장|export|download)/i.test(text);
    };

    // 📋 [2026-09-15 신규] "승인원 표지 생성" 대화 상태 — window._ganttQaHistory(대화 내용)와
    //    달리 이건 "지금까지 파악된 항목"만 담는 별도 상태다. 값: null(진행 중 요청 없음) 또는
    //    { materials:[...], format, writer, leader, isPre, rev, remark, fetched }.
    //    _ganttQaExtractApprovalUpdate가 매 메시지마다 갱신하고, sendGanttQaMessage가 필수
    //    항목이 다 모였는지 보고 실행 여부를 결정한다. 대화 중간에 모달을 닫아도(브라우저
    //    새로고침 전까지는) 유지된다 — 대화 내용 자체(_ganttQaHistory)는 모달을 닫으면
    //    비워지지만 이 상태는 별개다.
    window._ganttQaApprovalDraft = null;

    // 요청 메시지 하나를 보고 승인원 표지 draft를 새로 시작하거나(트리거 단어+자재번호 포함)
    // 기존 draft를 이어서 채운다(트리거 단어 없이 항목 값만 있는 후속 메시지). 관련 없는
    // 메시지면 null — 이 경우 draft가 있어도 건드리지 않고 그냥 지나간다(예: 딴 얘기를 하다가
    // 다시 돌아와 항목을 채울 수 있게).
    window._ganttQaExtractApprovalUpdate = function(question) {
        var text = (question || '').trim();
        if (!text) return null;
        // 💡 [2026-09-15 버그수정] "104446 승인원 표지 만들어줘"처럼 "SAP"란 단어 없이 물으면
        //    (자재번호가 이미 이 요청을 충분히 구체적으로 만들어주는데도) 예전엔 "sap" 리터럴을
        //    요구해서 트리거가 안 걸렸다 — 위 SAP 조회(_questionMentionsSapIntent)와 같은 날 같은
        //    이유로 실사용에서 제보된 버그. "sap" 요구를 빼고, 바로 아래에서 자재번호가 없으면
        //    어차피 null로 걸러지므로(line 2537 근처) "승인원"+동작 동사만으로도 충분히 안전하다.
        var isNewTrigger = /승인원/.test(text) && /(표지|생성|만들|작성)/i.test(text);
        // 🏢 [2026-10-16 충돌 수정] "102202 원자재 승인원 **기안** 작성해줘"는 그룹웨어 전자결재
        //    기안이지 SAP 승인원 표지가 아니다. 위 조건이 "승인원"+"작성"만 보기 때문에 그룹웨어
        //    요청까지 이쪽이 먼저 가로챘다(실사용 테스트에서 확인). 그룹웨어 기능 카탈로그가
        //    매칭되면 여기서 양보한다 — 판정은 코드 정규식이 아니라 GW_CAPABILITIES 데이터로.
        if (window._gwCapKwHit && window._gwCapKwHit(text, 'gw_approval_draft')) return null;
        var draft = window._ganttQaApprovalDraft;
        if (!isNewTrigger && !draft) return null;

        var looksLikeQuestion = /[?？]\s*$/.test(text) || /(가능|되나|될까|되는지|하나요)/.test(text);
        if (isNewTrigger && looksLikeQuestion) return null; // "승인원 표지도 만들 수 있어?" 류는 AI에게 넘김

        if (isNewTrigger) {
            var mats = (text.match(/\b\d{5,8}\b/g) || []).filter(function(m, i, arr) { return arr.indexOf(m) === i; });
            if (!mats.length) return null; // 자재번호 없이 트리거 단어만 있으면 대상 아님
            draft = { materials: mats.slice(0, 30), fetched: null }; // 원본 앱과 동일하게 최대 30개
            window._ganttQaApprovalDraft = draft;
        }
        if (!draft) return null;

        // 이번 메시지에서 추가로 파악되는 값이 있으면 draft에 병합(이미 있는 값은 덮어씀 —
        // "역시 워드로 바꿔줘" 같은 정정도 자연스럽게 반영되게).
        if (/(둘\s*다|둘다|모두|both)/i.test(text)) {
            draft.format = 'both';
        } else {
            var wantsXlsx = /(엑셀|excel|xlsx)/i.test(text);
            var wantsDocx = /(워드|word|docx)/i.test(text);
            if (wantsXlsx && wantsDocx) draft.format = 'both';
            else if (wantsXlsx) draft.format = 'xlsx';
            else if (wantsDocx) draft.format = 'docx';
        }
        // 💡 "담당자는 박용훈"처럼 명사 뒤에 조사(는/은/가/이)가 바로 붙는 한국어 어순을 감안
        //    해서, "담당자"/"팀장" 뒤에 조사 하나를 건너뛸 수 있게 함(브라우저 테스트로 이
        //    조사 처리가 빠졌던 버그를 발견해 수정, 2026-09-15).
        var wm = text.match(/담당자(?:는|은|가|이)?\s*(?:이름)?\s*[:：]?\s*([가-힣]{2,4})/);
        if (wm) draft.writer = wm[1];
        var lm = text.match(/팀장(?:는|은|가|이)?\s*(?:이름)?\s*[:：]?\s*([가-힣]{2,4})/);
        if (lm) draft.leader = lm[1];
        if (/가승인원/.test(text)) draft.isPre = true;
        else if (/정식\s*승인원?|정식\s*승인/.test(text)) draft.isPre = false;
        var rm = text.match(/rev(?:ision)?\s*(?:번호)?\s*[:：]?\s*(\d{1,3})/i);
        if (rm) draft.rev = rm[1].length === 1 ? ('0' + rm[1]) : rm[1];
        var mk = text.match(/remark\s*[:：]\s*(.+)$/i) || text.match(/비고\s*[:：]\s*(.+)$/);
        if (mk) draft.remark = mk[1].trim();

        // 💡 [2026-09-15 신규, 사용자 요청] 줄단위 순서 매칭 폴백 — "엑셀/박용훈/박성준/
        //    정식승인/해당없음"처럼 "담당자는"/"팀장은" 같은 라벨 없이 순서대로(한 줄씩 또는
        //    쉼표로 나열해서 한 줄로) 답하면 위 라벨 기반 정규식이 하나도 못 건지고 계속
        //    되묻던 문제 — 질문이 항상 "출력형식→담당자→팀장→가승인원여부(→Revision→
        //    Remark)" 고정 순서로 나열되므로, 사용자도 대개 그 순서 그대로 답한다는 점에
        //    착안했다. emptySlots는 위 라벨 기반 파싱이 끝난 *뒤* 상태 기준이라 이미 채워진
        //    항목(예: "엑셀"이 어디 있든 키워드만으로 바로 잡히는 출력형식)은 자동으로 제외됨.
        //    ⚠️ 그런데 "엑셀"/"정식승인" 같은 키워드 매칭은 줄 위치와 무관하게 전체 텍스트에서
        //    바로 잡히므로, 그 줄을 그대로 두면 "줄 개수"에는 남아서 나머지 빈 항목과 순서가
        //    밀려버린다(실제로 처음 이렇게 짰다가 "엑셀/박용훈/박성준/정식승인/해당없음" 5줄
        //    중 담당자/팀장이 안 채워지는 회귀를 발견해 고침) — 그래서 이미 이번 메시지에서
        //    값이 잡힌 필드에 해당하는 키워드/라벨을 포함한 줄은 `consumedPatterns`로 걸러내
        //    "순서 매칭용 줄" 목록에서 아예 뺀다.
        //    ⚠️ 라벨(담당자/팀장/rev/remark)을 조금이라도 썼으면(wm/lm/rm/mk 중 하나라도 매치)
        //    이 폴백 자체를 건너뛴다 — "담당자는 김철수\n박영수"처럼 라벨+위치가 섞이면, 아직
        //    안 채워진 필드가 고정 순서상 여러 개 있을 때 "그 다음 줄이 정확히 어느 빈 항목을
        //    가리키는지" 확신할 수 없다(예: 이 예시에서 "박영수"는 팀장을 뜻한 것이지만,
        //    "출력형식"이 아직 안 정해졌다면 고정 순서상 그게 먼저 걸려 잘못 배정될 위험이
        //    있음 — 실제로 테스트하다 발견). 라벨을 하나도 안 써서 순서 전체를 그대로 믿을 수
        //    있는 경우(엑셀/정식승인처럼 키워드만으로 잡히는 것 제외)에만 폴백을 적용한다.
        var usedAnyLabel = !!(wm || lm || rm || mk);
        var fieldSlots = [
            { key: 'format', empty: !draft.format },
            { key: 'writer', empty: !draft.writer },
            { key: 'leader', empty: !draft.leader },
            { key: 'isPre', empty: draft.isPre === undefined },
            { key: 'rev', empty: !draft.rev },
            { key: 'remark', empty: !draft.remark },
        ];
        var emptySlots = fieldSlots.filter(function(f) { return f.empty; });
        if (!usedAnyLabel && emptySlots.length) {
            var segments = text.split(/\r?\n/).map(function(s) { return s.trim(); }).filter(Boolean);
            if (segments.length <= 1) segments = text.split(/[,，]/).map(function(s) { return s.trim(); }).filter(Boolean);
            var consumedPatterns = [];
            if (draft.format) consumedPatterns.push(/(둘\s*다|둘다|모두|both|엑셀|excel|xlsx|워드|word|docx)/i);
            if (draft.isPre !== undefined) consumedPatterns.push(/(가승인원|정식)/);
            if (wm) consumedPatterns.push(/담당자/);
            if (lm) consumedPatterns.push(/팀장/);
            if (rm) consumedPatterns.push(/rev(?:ision)?/i);
            if (mk) consumedPatterns.push(/remark|비고/i);
            var filteredSegments = segments.filter(function(seg) {
                return !consumedPatterns.some(function(p) { return p.test(seg); });
            });
            var naLike = /^(해당\s*없음|없음|no|none|n\/a|-)$/i;
            if (filteredSegments.length >= 1 && filteredSegments.length <= emptySlots.length) {
                for (var i = 0; i < filteredSegments.length; i++) {
                    var slot = emptySlots[i].key;
                    var seg = filteredSegments[i];
                    if (slot === 'format') {
                        if (/(둘\s*다|둘다|모두|both)/i.test(seg)) draft.format = 'both';
                        else if (/(엑셀|excel|xlsx)/i.test(seg)) draft.format = 'xlsx';
                        else if (/(워드|word|docx)/i.test(seg)) draft.format = 'docx';
                    } else if (slot === 'writer' || slot === 'leader') {
                        var nameM = seg.match(/([가-힣]{2,4})/);
                        if (nameM) draft[slot] = nameM[1];
                    } else if (slot === 'isPre') {
                        if (/가승인원/.test(seg)) draft.isPre = true;
                        else if (/정식/.test(seg)) draft.isPre = false;
                    } else if (slot === 'rev') {
                        var revM = seg.match(/(\d{1,3})/);
                        if (revM) draft.rev = revM[1].length === 1 ? ('0' + revM[1]) : revM[1];
                        // "해당없음"류는 그냥 건너뜀(생략 시 기본값 "00" 적용, 위 안내문과 동일).
                    } else if (slot === 'remark') {
                        if (!naLike.test(seg)) draft.remark = seg;
                    }
                }
            }
        }

        return draft;
    };

    // 📜 [2026-09-14 신규] "SAP에서 P01 문서 열어줘/다운로드해줘" — 질문 문자열만 보고 로컬에서
    //    바로 판정(문서 타입 코드를 추출)한다. 실제 실행은 비동기(백엔드 왕복)라 sendGanttQaMessage
    //    쪽에서 이 반환값을 보고 별도 async 블록으로 처리한다(다른 로컬 명령들처럼 여기서 바로
    //    답변 문자열까지 만들지 않는 이유). 문서 타입 코드는 이 회사 SAP의 실제 문서 타입
    //    패턴(P01/C04/Q11/P07 등 — 대문자 1글자 + 숫자 2자리)에 맞춘 정규식으로 추출.
    // 💡 [2026-09-15 신규] 문서 타입 코드 추출 공용 헬퍼 — 이 회사 SAP 문서 타입은 보통 letter+
    //    숫자 2자리(P01/C04/Q11)지만, 사람이 "P1"처럼 자릿수를 안 채우고 줄여 말하는 경우가
    //    실사용에서 확인됨("128808,115518 ... P1 문서 열어줘") — letter+숫자 1~2자리를 다
    //    받아들이고, 1자리면 앞에 0을 채워 표준형(P1→P01)으로 맞춘다. 문서 타입 판정이 필요한
    //    모든 곳(단일 열기/배치 다운로드)이 이 함수 하나를 공유 — 정규식을 각자 따로 두면 나중에
    //    한쪽만 고치고 다른 쪽을 빠뜨리는 실수가 재발하기 쉬움.
    // 📜 [2026-09-22] "문서/파일" 대신 문서 별칭(승인원 등, js/32 SAP_DOC_ALIASES 데이터)으로 말해도 문서 요청으로 인정
    // 📥 [2026-11-09] 별칭(승인원 등) → 없으면 **문서 종류의 정식 이름**(js/32 SAP_DOC_TYPES
    //    label 을 그대로 재사용, `_sapDocNameAliases`)으로도 찾는다 — "수입검사 기준서
    //    다운로드해줘" 처럼 코드(Q11)를 모른 채 이름으로 말하는 경우. 띄어쓰기는 지우고 본다.
    window._sapDocAliasHit = function(text) {
        var t = String(text || '');
        var list = window.SAP_DOC_ALIASES || [];
        for (var i = 0; i < list.length; i++) { if (list[i] && list[i].word && t.indexOf(list[i].word) !== -1) return list[i]; }
        var flat = t.replace(/\s+/g, '').toLowerCase();
        var named = (window._sapDocNameAliases ? window._sapDocNameAliases() : []);
        for (var j = 0; j < named.length; j++) {
            if (named[j].flat && flat.indexOf(named[j].flat) !== -1) return named[j];
        }
        return null;
    };
    // [2026-09-29] "P01" 처럼 명시적 SAP 문서 코드가 텍스트에 있는지 SAP_DOC_TYPES 목록으로 확인
    window._sapHasDocCode = function(text) {
        var t = (text || '').toUpperCase();
        var types = window.SAP_DOC_TYPES || [];
        for (var i = 0; i < types.length; i++) {
            if (!types[i].code) continue;
            if (new RegExp('\\b' + types[i].code + '\\b').test(t)) return types[i];
        }
        // P1 → P01 한 자리 숫자 정규화
        var m = t.match(/\b([A-Z])([0-9])\b/);
        if (m) {
            var normalized = m[1] + '0' + m[2];
            for (var j = 0; j < types.length; j++) {
                if (types[j].code === normalized) return types[j];
            }
        }
        return null;
    };
    window._sapMentionsDoc = function(text) {
        return /(문서|파일)/.test(text || '') || !!window._sapDocAliasHit(text || '') || !!window._sapHasDocCode(text || '');
    };
    window._ganttQaExtractSapDocTypeCode = function(text) {
        var m = (text || '').match(/\b([A-Za-z])([0-9]{1,2})\b/);
        if (!m) { var al = window._sapDocAliasHit(text || ''); return al ? al.docType : null; }
        var digits = m[2].length === 1 ? ('0' + m[2]) : m[2];
        return (m[1] + digits).toUpperCase();
    };

    // ── 📥 [2026-11-09] 문서 일괄 다운로드 공용 헬퍼 ────────────────────────────
    //  실사용 제보: 자재 ~200개로 "P01 문서 다운로드 해줘" → `시간 초과` 로 중간에 멈추고,
    //  어디까지 받았는지도 알 수 없었고, 그 몇 분 동안 화면은 "멈춘 것처럼" 보였다.
    //  → ① 상한을 **건수에 비례**해 잡고(수치는 js/32 `SAP_DOC_BATCH_CLIENT` 데이터)
    //     ② 2초마다 백엔드 진행(`/sap-doc-batch-progress`)을 읽어 대기 말풍선을 갱신하고
    //     ③ 결과가 `partial` 이면 **몇 건까지 받았는지·남은 자재**를 그대로 보여준다.
    //  배치 경로와 패턴 경로가 같은 함수를 쓴다 — 두 벌로 두면 한쪽만 고치게 된다.
    window._sapDocBatchTimeoutMs = function (count) {
        var c = window.SAP_DOC_BATCH_CLIENT || { baseMs: 180000, eachMs: 28000, capMs: 3900000 };
        return Math.min(c.capMs, c.baseMs + c.eachMs * Math.max(0, count || 0));
    };
    /** 진행 폴링 시작 → 멈추는 함수를 돌려준다. 폴링이 실패해도 본 작업은 건드리지 않는다. */
    window._sapDocBatchWatch = function (onTick) {
        var c = window.SAP_DOC_BATCH_CLIENT || { pollMs: 2000 };
        var stopped = false;
        var timer = setInterval(function () {
            if (stopped) return;
            fetch('http://127.0.0.1:5000/sap-doc-batch-progress')
                .then(function (r) { return r.json(); })
                .then(function (j) { if (!stopped && j && j.ok && j.progress) onTick(j.progress); })
                .catch(function () { /* 진행 표시는 부가 정보다 — 조용히 넘긴다 */ });
        }, Math.max(1000, c.pollMs || 2000));
        return function () { stopped = true; clearInterval(timer); };
    };
    /** 대기 말풍선 텍스트(진행 숫자 포함). */
    window._sapDocBatchPendingText = function (count, docType, pg) {
        var head = window._t(
            'SAP에서 자재 ' + count + '개의 "' + docType + '" 문서를 받는 중',
            'Downloading "' + docType + '" documents for ' + count + ' materials from SAP');
        if (pg && pg.total) {
            head += ' — ' + (pg.done || 0) + '/' + pg.total
                 + ' (' + window._t('묶음', 'batch') + ' ' + (pg.chunkDone || 0) + '/' + (pg.chunkTotal || 0) + ')';
        }
        return head + '... ' + window._t('(시간이 걸릴 수 있습니다)', '(this may take a while)');
    };
    /** 결과 → 말풍선 HTML. `partial` 이면 경고로 시작한다(성공처럼 보이게 하지 않는다). */
    window._sapDocBatchReplyHtml = function (data) {
        var BS = String.fromCharCode(92), Q = String.fromCharCode(39);
        var folder = data.savedFolder || ('C:' + BS + 'SAP_DMS');
        var placed = data.placed || [];
        var esc = function (s) {
            return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
        };
        var list = '';
        if (placed.length) {
            list = '<ul style="margin:4px 0 6px 0; padding-left:16px; font-size:12px; max-height:220px; overflow-y:auto;">'
                 + placed.slice(0, 200).map(function (e) {
                       var name = String(e.folder || '').split(BS).pop();
                       return '<li>' + esc(name)
                            + (e.files && e.files.length ? ' <span style="color:#777;">(' + e.files.length + ')</span>' : '')
                            + '</li>';
                   }).join('')
                 + '</ul>'
                 + (placed.length > 200
                     ? '<div style="font-size:11px;color:#777;">… ' + (placed.length - 200) + window._t('개 더', ' more') + '</div>'
                     : '');
        }
        var btn = 'display:inline-block;margin-top:6px;padding:3px 10px;border:1px solid #888;border-radius:4px;cursor:pointer;font-size:12px;background:#f5f5f5;';
        var head = data.partial
            ? ('⚠️ ' + window._t('일부만 받았습니다', 'Partially downloaded')
               + ' — ' + (data.done || []).length + '/' + (data.materials || []).length)
            : ('📥 ' + window._t('다운로드 완료', 'Download complete'));
        return head
             + '<br><span style="font-size:12px;color:#555;white-space:pre-wrap;">' + esc(data.message || '') + '</span>'
             + (list ? '<br>' + list : '')
             + '<br><button style="' + btn + '" onclick="fetch(' + Q
             + 'http://127.0.0.1:5000/sap-open-folder?path=' + encodeURIComponent(folder) + Q
             + ').catch(function(){});">'
             + '📁 ' + window._t('폴더 열기', 'Open folder') + ' (' + esc(folder) + ')</button>';
    };

    window._ganttQaExtractSapOpenDocRequest = function(question) {
        var text = (question || '').trim();
        if (!text) return null;
        // 💡 [2026-09-15 게이트 확장] "SAP"를 안 붙이고 "104446 P01 문서 열어줘"처럼 자재번호만
        //    있어도 인식하도록 확장 — 사용처 조회/승인원 표지 트리거를 넓힌 것과 같은 이유로
        //    사용자 요청에 따라 검토·적용함("문서/파일"+동사+자재번호 조합은 SAP 문맥 외엔
        //    나올 일이 거의 없다고 판단). "SAP" 언급이 없으면 자재번호(5~8자리)가 있어야만
        //    통과하고, 아래에서 문서 타입 코드까지 확인하므로 오탐 위험은 낮다. 단, 엑셀
        //    내보내기(`_ganttQaExtractSapExportRequest`)는 자재번호 같은 anchor가 없는 순수
        //    catch-all이라 여기 포함 안 함 — "SAP" 요구를 그대로 유지(무관한 엑셀 저장
        //    요청을 잘못 가로챌 위험이 커서 일부러 안 넓혔다).
        var hasMatNum = /\b\d{5,8}\b/.test(text);
        if (!/sap/i.test(text) && !hasMatNum) return null;
        // 💡 [2026-09-15] "문서"뿐 아니라 "파일"이라고만 말하는 경우도 실사용에서 확인됨
        //    (예: "SAP에서 106188 품번 정보 및 파일 열어줘") — 둘 다 트리거하도록 확장.
        if (!window._sapMentionsDoc(text)) return null;
        // 💡 [2026-09-22] "승인원 조회해서 저장해줘"처럼 "저장/받아"도 인정
        // 💡 [2026-09-30] "저장/다운로드/받아" = ZDMSR004 경로(C:\SAP_DMS 저장), "열어/보여/열람" = SAP 뷰어 열기 — 맥락 추론으로 구분
        if (!/(열어|열기|다운로드|출력|보여|저장|받아|열람|open|download|save)/i.test(text)) return null;
        if (/(목록|리스트|list)/i.test(text)) return null; // "승인원 목록 보여줘"는 문서 목록(list-docs) 쪽
        // 💡 "문서 열기 가능해?"류 여부-질문까지 실행으로 오인하지 않도록(엑셀 내보내기 명령과 동일한
        //    가드 패턴 — 위 looksLikeQuestion 참고).
        var looksLikeQuestion = /[?？]\s*$/.test(text) || /(가능|되나|될까|되는지|하나요)/.test(text);
        if (looksLikeQuestion) return null;
        var docType = window._ganttQaExtractSapDocTypeCode(text);
        if (!docType) return null;
        // 💡 [2026-09-15 신규] 자재번호(이 회사 SAP은 5~8자리 순수 숫자)가 같이 언급돼 있으면 같이
        //    추출 — 있으면 "지금 열려 있는 화면"에 의존하지 않고 백엔드가 MM03으로 직접 이동해
        //    조회한다(sap_bridge_32.py의 _navigate_to_material_document_tab). 문서 타입 코드
        //    (P01 등)는 숫자만으로 된 문자열이 아니라 이 정규식과 겹치지 않는다.
        var matM = text.match(/\b(\d{5,8})\b/);
        // 맥락 추론: "저장/다운로드/받아/내려받아/save/download" → ZDMSR004(C:\SAP_DMS 저장), 나머지 → SAP 뷰어 열기
        var isSave = /(저장|다운로드|받아|내려받아|save|download)/i.test(text);
        return { docType: docType, material: matM ? matM[1] : null, save: isSave };
    };

    // 📜 [2026-09-15 신규] "SAP에서 106188 품번 정보 및 파일 열어줘"처럼 자재번호는 있지만
    //    정확한 문서 타입 코드(P01 등)를 모른 채 말했을 때 — 위
    //    _ganttQaExtractSapOpenDocRequest는 문서 타입 코드가 없으면 null을 반환하고 넘어가므로,
    //    그 다음으로 이 함수가 "자재번호만으로 문서 목록을 보여달라"는 요청인지 판정한다.
    //    (sendGanttQaMessage에서 open-doc 판정이 null일 때만 이 함수를 호출 — 순서 중요.)
    window._ganttQaExtractSapListDocsRequest = function(question) {
        var text = (question || '').trim();
        if (!text) return null;
        // 💡 [2026-09-15 게이트 확장] 위 _ganttQaExtractSapOpenDocRequest와 동일한 이유 —
        //    "SAP" 없어도 자재번호(5~8자리)가 있으면 통과. 아래에서 자재번호를 어차피 다시
        //    확인하므로(없으면 null) 이중 체크지만, 게이트를 명확히 하기 위해 유지.
        var hasMatNum = /\b\d{5,8}\b/.test(text);
        if (!/sap/i.test(text) && !hasMatNum) return null;
        if (!window._sapMentionsDoc(text)) return null;
        var looksLikeQuestion = /[?？]\s*$/.test(text) || /(가능|되나|될까|되는지|하나요)/.test(text);
        if (looksLikeQuestion) return null;
        // 문서 타입 코드(P01/P1 등)가 이미 명시돼 있으면 이 함수의 대상이 아님(open 쪽에서 처리).
        // (별칭 "승인원"만 있고 "목록"을 달라는 경우는 여기서 처리 — 코드(P01 등)가 명시된 경우만 open 쪽으로)
        if (/\b[A-Za-z][0-9]{1,2}\b/.test(text)) return null;
        // 💡 [2026-09-30 버그수정] "저장해줘"/"열어줘"처럼 의도가 명확하면 문서 종류 드롭다운을
        //    먼저 물어봐야 하는데, 이 함수가 먼저 잡아서 목록만 보여주는 문제 수정.
        //    저장/열기/다운로드 동사가 있으면 docNoType 핸들러(드롭다운)에 위임.
        if (/(열어|열기|다운로드|저장|받아|open|download)/i.test(text)) return null;
        var matM = text.match(/\b(\d{5,8})\b/);
        if (!matM) return null;
        return matM[1];
    };

    // 🔍 [2026-09-16 신규] "*01+01*500*로 조회된 아이템 승인원 다운로드해줘"처럼 자재번호를
    //    직접 나열하는 대신 자재내역(설명) 와일드카드 패턴으로 매치되는 자재를 전부 찾아
    //    문서를 다운로드하는 요청 — 사용자가 제공한 SAP GUI 매크로("디스크립션 검색.vbs")로
    //    발견한 기능이지만, 실사용 라이브 진단 결과 매크로보다 훨씬 단순하게 구현 가능함을
    //    확인함(MM60의 평범한 자재번호 필드에서 F4만 누르면 같은 검색도움말이 뜨고, 결과를
    //    "라벨 매트릭스"로 전부 읽을 수 있어 매크로처럼 하나씩 더블클릭해 고를 필요가 없음
    //    — sap_bridge_32.py의 resolve_materials_by_description_pattern 주석 참고).
    //    트리거는 "*"가 포함된 공백-구분 토큰 하나(패턴 자체) + "문서/승인원" + "다운로드"류
    //    동사 — 패턴 자체가 이미 충분히 구체적인 신호라 "SAP" 단어 없이도 인식한다(이
    //    프로젝트의 기존 관례 — 자재번호 anchor가 있는 로컬 명령들과 동일한 원칙).
    window._ganttQaExtractSapPatternDownloadRequest = function(question) {
        var text = (question || '').trim();
        if (!text) return null;
        var tokens = text.split(/\s+/);
        var patternToken = tokens.filter(function(t) { return t.indexOf('*') !== -1; })[0];
        if (!patternToken) return null;
        // 🧹 [2026-11-09 실사용 제보] `"*LABEL*로 조회된 아이템 …` — 따옴표·조사가 그대로
        //    SAP 으로 나가 0건이 됐고, 그 0건이 `… "자재" 열을 찾지 못했습니다 — 헤더: []`
        //    로 보고돼 사람이 ALV 레이아웃을 의심하게 됐다. 떼어낼 어휘는 js/32 데이터.
        if (window._sapCleanWildcardPattern) patternToken = window._sapCleanWildcardPattern(patternToken);
        if (!patternToken || patternToken.indexOf('*') === -1) return null;
        if (!/(문서|파일|승인원)/.test(text)) return null;
        if (!/(열어|열기|다운로드|출력|보여|저장|받아|open)/i.test(text)) return null;
        var looksLikeQuestion = /[?？]\s*$/.test(text) || /(가능|되나|될까|되는지|하나요)/.test(text);
        if (looksLikeQuestion) return null;
        var docType = window._ganttQaExtractSapDocTypeCode(text);
        return { pattern: patternToken, docType: docType || 'P01' };
    };

    // 💡 [2026-09-16 신규, 사용자 요청] "01+01*150 승인원 다운로드해줘"처럼 자재내역 패턴
    //    검색을 하려는 게 분명해 보이는데 와일드카드 "*"를 빼먹은 경우 — 위
    //    `_ganttQaExtractSapPatternDownloadRequest`는 `*`가 있는 토큰이 없으면 그냥 null을
    //    반환하고 조용히 넘어가버려서, 사람은 "왜 반응이 없지"라고 헷갈리게 된다(패턴 없이는
    //    AI가 일반 대화로 받아 "그런 자재를 찾을 수 없습니다" 류로 엉뚱하게 답할 위험도 있음).
    //    이 코드베이스가 반복해온 "당연히 될 줄 알았는데 안 된다" 버그 패턴과 같은 종류라,
    //    이번엔 아예 요청을 처리하는 대신 **명확한 사용법 안내로 먼저 되묻는다** — 승인원
    //    표지의 "여러 턴 draft"들과 달리 상태를 남기지 않는 1회성 안내(사람이 "*"를 넣어
    //    다시 물으면 위 함수가 정상적으로 트리거되므로 별도 후속 처리가 필요 없음).
    //    판정 기준: 이미 `*`가 있으면(정상 트리거 대상이므로) 관여 안 함 + "문서/파일/승인원"
    //    +"다운로드"류 동사는 있는데 + `+`로 이어진 코드 조각(이 회사 자재내역 패턴의 특징적
    //    형태, 예: "01+01", "AP01+AP01" — 실사용 라이브 진단으로 확인한 실제 자재내역 표기
    //    관례)이 있고 + 자재번호(5~8자리)가 2개 이상 명시되진 않은(그러면 기존 배치 다운로드
    //    가 정상 처리) 경우만.
    window._ganttQaExtractSapPatternDownloadHint = function(question) {
        var text = (question || '').trim();
        if (!text) return false;
        if (text.indexOf('*') !== -1) return false; // 이미 * 있으면 정상 경로가 처리
        if (!/(문서|파일|승인원)/.test(text)) return false;
        if (!/(열어|열기|다운로드|출력|보여|저장|받아|open)/i.test(text)) return false;
        var looksLikeQuestion = /[?？]\s*$/.test(text) || /(가능|되나|될까|되는지|하나요)/.test(text);
        if (looksLikeQuestion) return false;
        var looksLikePatternFragment = /[0-9A-Za-z]+\+[0-9A-Za-z]+/.test(text);
        if (!looksLikePatternFragment) return false;
        var hasMatNums2 = (text.match(/\b\d{5,8}\b/g) || []).length >= 2;
        if (hasMatNums2) return false; // 이미 자재번호 나열이면 기존 배치 다운로드가 처리
        return true;
    };

    // 📥 [2026-09-15 신규, 같은 날 트리거 단어 확장] "SAP에서 133012, 133010, 101831 문서
    //    다운로드해줘" 또는 "...문서 열어줘"/"...엑셀 출력해주고 문서 열어줘"처럼 자재번호를
    //    2개 이상 말한 경우 — MM03을 자재마다 드릴다운하는 대신 회사 SAP의 전용 배치 리포트
    //    ZDMSR004로 한 번에 C:\SAP_DMS\에 다운로드한다(백엔드 /sap-download-documents-batch).
    //    💡 트리거 단어를 처음엔 "다운로드/저장"만 인정했는데, 실사용에서 "...문서 열어줘"처럼
    //    자재가 2개 이상인데도 "열어줘"만 쓰는 경우가 확인됨(2개 이상 자재는 어차피 한 번에
    //    "여는" 방법이 이 배치 다운로드뿐이라 — 여러 파일을 동시에 인터랙티브하게 열 수는 없음) —
    //    그래서 단일 열기와 동일한 트리거 단어 집합(열어/열기/다운로드/출력/보여/저장/open)을
    //    쓰도록 넓혔다. "열어줘"만 있고 자재가 1개면 이 함수는 materials.length<2 조건에서
    //    걸러지고 기존 _ganttQaExtractSapOpenDocRequest(단일 드릴다운) 쪽에서 처리 —
    //    sendGanttQaMessage에서 이 함수를 그 함수보다 먼저 체크해야 다중 자재 요청이 단일 열기로
    //    잘못 판정되지 않는다.
    window._ganttQaExtractSapBatchDownloadRequest = function(question) {
        var text = (question || '').trim();
        if (!text) return null;
        // 💡 [2026-09-15 게이트 확장] 위 두 함수와 동일한 이유 — "SAP" 없어도 자재번호가
        //    2개 이상 있으면 통과(아래에서 다시 확인). 자재번호가 여러 개 나열된 것 자체가
        //    이미 충분히 구체적인 신호라고 판단.
        var hasMatNums2 = (text.match(/\b\d{5,8}\b/g) || []).length >= 2;
        if (!/sap/i.test(text) && !hasMatNums2) return null;
        if (!/(열어|열기|다운로드|출력|보여|저장|open)/i.test(text)) return null;
        if (!window._sapMentionsDoc(text)) return null;
        var looksLikeQuestion = /[?？]\s*$/.test(text) || /(가능|되나|될까|되는지|하나요)/.test(text);
        if (looksLikeQuestion) return null;
        var materials = text.match(/\b\d{5,8}\b/g) || [];
        materials = materials.filter(function(m, i) { return materials.indexOf(m) === i; }); // 중복 제거
        if (materials.length < 2) return null; // 자재 1개면 기존 단일 경로가 처리
        var docType = window._ganttQaExtractSapDocTypeCode(text);
        return { materials: materials, docType: docType || 'P01' };
    };

    // 📋 [2026-10-01 신규] "501362 P02 문서번호 확인해줘" / "P02 문서 없는 코드 알려줘"처럼
    //    자재 목록에 대해 특정 문서 타입의 문서번호 유무를 조회(확인)하는 요청을 감지한다.
    //    "다운로드/저장/열어/받아" 동사가 없어야 하며(있으면 기존 batch/open 핸들러가 처리),
    //    자재번호가 질문에 없으면 최근 채팅 히스토리에서 2개 이상의 숫자를 꺼낸다.
    window._ganttQaExtractSapDmsLookupRequest = function(question) {
        var text = (question || '').trim();
        if (!text) return null;
        // 조회 의도: "문서번호", "확인", "있는지", "없는", "조회", "알려줘" 등
        var hasLookupIntent = /(문서번호|문서 번호|문서 있는지|문서 없는|문서 없음|문서 있음|문서 유무|번호 확인|번호 조회|dms 조회|cv04)/i.test(text)
            || (/(확인|조회|알려줘|알려주세요)/i.test(text) && window._sapMentionsDoc && window._sapMentionsDoc(text));
        if (!hasLookupIntent) return null;
        // [2026-12-14 실측] '전자결재 문서 id:224340 지금 누구한테' 가 SAP 문서번호 조회로 샜다 — 결재·기안·그룹웨어 문서면 SAP DMS 가 아니다
        if (/결재|기안|그룹웨어|상신|docId|RD\d?-\d{4}-\d{3}/i.test(text)) return null;
        // 다운로드/저장/열기 의도가 있으면 기존 핸들러에게 양보
        if (/(다운로드|저장해줘|저장 해줘|받아줘|열어줘|열기|download|save)/i.test(text)) return null;
        var docType = (window._ganttQaExtractSapDocTypeCode ? window._ganttQaExtractSapDocTypeCode(text) : null) || 'P02';
        // 질문 텍스트에서 자재번호 추출
        var materials = (text.match(/\b\d{5,8}\b/g) || []).filter(function(m, i, a) { return a.indexOf(m) === i; });
        // 없으면 최근 채팅 히스토리에서 찾기 (사용자가 앞 메시지에 목록을 붙여넣은 경우)
        if (!materials.length && window._ganttQaHistory && window._ganttQaHistory.length) {
            var hist = window._ganttQaHistory;
            for (var hi = hist.length - 1; hi >= Math.max(0, hist.length - 10); hi--) {
                var entry = hist[hi];
                if (!entry || entry.role !== 'user') continue;
                var histMats = ((entry.text || '').match(/\b\d{5,8}\b/g) || []).filter(function(m, i, a) { return a.indexOf(m) === i; });
                if (histMats.length >= 2) { materials = histMats; break; }
            }
        }
        if (!materials.length) return null;
        return { materials: materials, docType: docType };
    };

    // 📋 [2026-09-29 신규] "112294 다운로드 해줘"처럼 자재번호 + 다운로드 동사가 있지만
    //    문서 타입 코드(P01 등)도 "문서"/"파일"/"승인원" 키워드도 없는 경우를 감지.
    //    위의 _sapMentionsDoc 기반 핸들러(batch/open/list)가 전부 null인 뒤 이 함수로 걸러
    //    _ganttQaShowDocTypeDropdown을 띄운다.
    window._ganttQaExtractSapDocNoTypeRequest = function(question) {
        var text = (question || '').trim();
        if (!text) return null;
        // 이미 문서 키워드(문서/파일/승인원) 또는 코드(P01 등)가 있으면 기존 핸들러가 처리 — 단,
        // 💡 [2026-09-30] "문서" 언급 있어도 타입코드 없는 저장/열기 의도는 드롭다운을 보여야 함.
        //    _ganttQaExtractSapListDocsRequest의 fix(저장/열기 동사 있으면 null 반환)로
        //    이 함수까지 내려오게 됐으니, 여기서는 타입코드가 이미 있는 경우만 걸러낸다.
        if (window._sapMentionsDoc(text)) {
            if (/\b[A-Za-z][0-9]{1,2}\b/.test(text)) return null; // 타입코드 있으면 openDocRequest가 처리했어야 함
            if (!/(열어|열기|다운로드|저장|받아|open|download)/i.test(text)) return null; // 동사 없으면 기존 경로
        }
        // 명확한 다운로드/저장/열기 동사 필요 (엑셀 내보내기와 구분: "엑셀" 없어야 함)
        if (!/(열어|열기|다운로드|저장|받아|open|download)/i.test(text)) return null;
        // BOM/엑셀/품목내역/패턴(*)류 요청 제외
        if (/bom|엑셀|excel|xlsx|역전개|사용처/i.test(text)) return null;
        if (text.indexOf('*') !== -1) return null; // 와일드카드 패턴은 별도 경로
        var looksLikeQuestion = /[?？]\s*$/.test(text) || /(가능|되나|될까|되는지|하나요)/.test(text);
        if (looksLikeQuestion) return null;
        var materials = (text.match(/\b\d{5,8}\b/g) || []).filter(function(m, i, a) { return a.indexOf(m) === i; });
        if (!materials.length) return null;
        return materials;
    };

    // 📦 [2026-09-16 신규, 사용자 요청] "123456 품목 내역 보여줘"/"123456,654321 품목 내역
    // 알려줘" — 자재번호(들)로 "품목"(자재내역, MAKT-MAKTX, 40자 제한)을 물어보는 요청.
    // ⚠️⚠️ SAP에는 이 설명이 실제로는 2개 필드로 나뉘어 있다는 게 라이브 진단+사용자 제공
    // 스크린샷으로 확인됨: MM03 메인 화면의 자재내역(MAKTX)은 딱 40자까지만 담기고, 이름이
    // 40자를 넘으면 나머지가 "추가 데이터 → 기본 데이터 텍스트"(tabpZU05) 장문 텍스트에
    // 이어서 들어간다(사용자가 자재 132931로 실제 확인: MAKTX="GLASS CHEM>320,-,
    // STELLATPR,727X433.8,3T="(40자로 끊김) + 기본 데이터 텍스트=", BLK,-,ASF,-").
    // ❌✅ [2026-09-23 정정 → 재정정] 처음엔 "ZMM009엔 자재내역2(KO) 컬럼이 아예 없다"고
    // 적었었는데(직접 조회해서 헤더에 없는 걸 확인했었음), **사용자가 직접 "레이아웃 변경"
    // 화면(헤더 오른쪽클릭 → 표시)에서 확인해준 결과 실제로는 있음** — 기술필드명 `ZTEXT`
    // (헤더에서 MAKTX 바로 다음, "자재내역2(KO)"로 표시됨)인데, **기본 레이아웃엔 숨겨진
    // 컬럼**이라 안 보였을 뿐이다(SAP ALV는 컬럼을 사용자별 저장 레이아웃으로 관리 — 그
    // 레이아웃에 아직 추가 안 된 컬럼은 `ColumnOrder`에도 안 잡힘). 그래서 아래 호출부
    // (sendGanttQaMessage)는 항상 먼저 빠른 ZMM009로 조회하고, 응답에 ZTEXT 컬럼이 실제로
    // 있으면(=그 SAP 계정의 레이아웃에 이미 추가돼 있으면) 품목2까지 그걸로 끝내고, ZTEXT가
    // 없으면(레이아웃에 아직 없는 계정) 품목2를 물어봤을 때만 느린 fetch_approval_info
    // (자재마다 MM03 진입 → MAKTX 읽기 → "추가 데이터"→tabpZU05 장문 텍스트 읽기)로 폴백한다.
    // **SAP에서 ZMM009 레이아웃에 "자재내역2(KO)"를 추가하고 저장해두면, 그 계정으로 하는
    // 모든 이후 자동조회(사람이 하든 이 앱이 하든)가 코드 변경 없이 그냥 빨라진다** — 이게
    // 확인되면 실사용자에게 그렇게 안내할 것.
    window._ganttQaExtractMaterialInfoRequest = function(question) {
        var text = (question || '').trim();
        if (!text) return null;
        if (!/(품목|자재)/.test(text)) return null;
        if (!/(내역|정보|설명)/.test(text)) return null;
        var materials = (text.match(/\b\d{5,8}\b/g) || []).filter(function(m, i, a) { return a.indexOf(m) === i; });
        if (!materials.length) return null;
        // 🆕 [2026-09-23 신규, 사용자 요청] "품목2"/"내역2"까지 명시적으로 물어봤는지 —
        // 이게 있어야만 아래 호출부가 MM03(느리지만 품목2까지 되는 유일한 경로)을 쓰고,
        // 없으면 ZMM009(빠르지만 품목2는 없음)로 보낸다. 근거는 아래 호출부 주석 참고.
        var wantsSub = /(품목\s*2|내역\s*2|자재내역2)/.test(text);
        return { materials: materials, wantsSub: wantsSub };
    };

    // 🆕 [2026-09-23 신규, 같은 날 ZTEXT 발견으로 갱신] ZMM009 원본 텍스트(헤더 + 탭구분 행)에서
    // MATNR/MAKTX(+있으면 ZTEXT=자재내역2)를 뽑아 {matnr: {maktx, ztext|null}} 사전으로 반환.
    // ztext는 그 SAP 계정의 ZMM009 레이아웃에 "자재내역2(KO)" 컬럼이 추가돼 있을 때만 존재
    // (없으면 헤더에 ZTEXT 자체가 없음 — 위 함수 선언부 주석 참고). `hasZtext`도 같이 반환해
    // 호출부가 "이번엔 품목2까지 빠른 길로 됐는지" 바로 판단할 수 있게 한다.
    // 🧾 [2026-12-07] ZMM009 원본 텍스트 → {자재번호: {열코드: 값}} (자재 정보 요약용, 위 사전과 같은 모양을 읽는다)
    window._ganttQaZmm009Rows = function (sapText) {
        var out = {};
        if (!sapText) return out;
        var sp = sapText.indexOf('\n\n');
        var lines = (sp !== -1 ? sapText.slice(sp + 2) : sapText).split('\n').filter(function (l) { return l.length > 0; });
        if (!lines.length || lines[0].indexOf('\t') === -1) return out;
        var h = lines[0].split('\t').map(function (c) { return c.trim(); }), mi = h.indexOf('MATNR');
        if (mi === -1) return out;
        for (var i = 1; i < lines.length; i++) {
            var c = lines[i].split('\t'), o = {};
            h.forEach(function (k, j) { var v = (c[j] || '').trim(); if (v) o[k] = v; });
            if (o.MATNR && !out[o.MATNR]) out[o.MATNR] = o;
        }
        return out;
    };

    function _ganttQaParseZmm009DescriptionMap(sapText) {
        var result = { map: {}, hasZtext: false };
        if (!sapText) return result;
        var bodyStart = sapText.indexOf('\n\n');
        var body = bodyStart !== -1 ? sapText.slice(bodyStart + 2) : sapText;
        var lines = body.split('\n').filter(function(l) { return l.length > 0; });
        if (!lines.length || lines[0].indexOf('\t') === -1) return result;
        var header = lines[0].split('\t');
        var matnrIdx = header.indexOf('MATNR'), maktxIdx = header.indexOf('MAKTX'), ztextIdx = header.indexOf('ZTEXT');
        if (matnrIdx === -1 || maktxIdx === -1) return result;
        result.hasZtext = ztextIdx !== -1;
        for (var i = 1; i < lines.length; i++) {
            if (/^\.\.\.\s*\(/.test(lines[i])) continue; // "...(생략)" 꼬리 각주
            var cells = lines[i].split('\t');
            var code = (cells[matnrIdx] || '').trim();
            if (!code) continue;
            result.map[code] = {
                maktx: (cells[maktxIdx] || '').trim(),
                ztext: ztextIdx !== -1 ? (cells[ztextIdx] || '').trim() : null
            };
        }
        return result;
    }

    // 🤔 [2026-09-15 신규, 사용자 요청] "104446 문서 출력해줘"처럼 "출력"이라는 동사 하나만으로는
    //    "화면에 목록을 보여달라"는 건지 "파일을 저장(다운로드)해달라"는 건지 구분이 안 되는데,
    //    예전엔 이걸 그냥 조용히 "문서 목록 보기"로 결정해버렸다(다른 명확한 동사가 없으면
    //    _ganttQaExtractSapListDocsRequest가 기본으로 걸림). 사용자가 "파일을 저장하시길
    //    원하시나요? 출력물을 원하시나요?"처럼 애매하면 먼저 물어보는 방식을 요청해서, "열어/
    //    열기/보여/다운로드/저장/open"처럼 의도가 이미 명확한 동사가 하나도 없이 "출력"만 있는
    //    경우만 애매하다고 판단해 가로챈다(의도가 이미 명확하면 기존 경로가 그대로 처리하므로
    //    이 함수는 관여 안 함 — 새 마찰을 최소화). sendGanttQaMessage의 처리는 아래
    //    window._ganttQaSapDocClarify 상태 + 연속 처리 블록 참고.
    window._ganttQaExtractSapDocAmbiguous = function(question) {
        var text = (question || '').trim();
        if (!text) return null;
        if (!window._sapMentionsDoc(text)) return null;
        if (!/출력/.test(text)) return null;
        if (/(열어|열기|보여|다운로드|저장|open)/i.test(text)) return null;
        var looksLikeQuestion = /[?？]\s*$/.test(text) || /(가능|되나|될까|되는지|하나요)/.test(text);
        if (looksLikeQuestion) return null;
        var materials = (text.match(/\b\d{5,8}\b/g) || []).filter(function(m, i, a) { return a.indexOf(m) === i; });
        if (!materials.length) return null;
        return materials;
    };

    // 🤔 [2026-09-15 신규] 위 _ganttQaExtractSapDocAmbiguous가 애매하다고 판단해 되물은 뒤,
    //    사람의 다음 답("저장해줘"/"목록만 보여줘"/문서 타입 등)을 해석하는 상태 — 승인원 표지의
    //    window._ganttQaApprovalDraft와 같은 패턴(대화 내용과 별개로 "지금까지 파악된 것"만
    //    담음). null(진행 중 없음) 또는 {materials:[...], stage:'action'|'docType'}.
    window._ganttQaSapDocClarify = null;

    // 💡 실제 XLSX 조립 — "엑셀로 내보내줘" 처리(sendGanttQaMessage) 전용으로 분리(다른 곳에서도
    //    "마지막 SAP 조회 결과를 엑셀로" 재사용할 수 있게 window에 노출). 그리드 조회(source:'grid')는
    //    _sap_dump_grid(백엔드)가 만든 "제목행 + 탭구분 데이터행" 텍스트를 그대로 파싱하고,
    //    필드 조회(source:'fields', 그리드가 없는 화면)는 한 줄당 한 행짜리 단일 열로 내보낸다.
    // 💡 [2026-09-15 신규] SAP 그리드 헤더가 "MTART/MATNR/WERKS" 같은 내부 필드 코드로 나오는
    //    문제 — 원래는 코드가 `GetColumnTitle`(존재하지 않는 메서드명, 항상 조용히 실패)을
    //    불러서 폴백으로 코드가 그대로 나왔었다. 정확한 메서드명(`GetDisplayedColumnTitle`)을
    //    실사용 SAP GUI 세션에 직접 접속해 진단으로 확인했지만, **그 메서드가 반환하는 한글
    //    텍스트 자체가 SAP GUI Scripting 내부에서 이미 깨져서 나온다**(U+FFFD 복구불가 손실
    //    문자 확인 — Windows/SAP 세션 코드페이지는 둘 다 정상적으로 한국어(949/4110)였는데도
    //    발생 — SAP GUI Scripting 자체의 한글 처리 버그로 추정, Python/JS 쪽에서 되돌릴 방법
    //    없음). 그래서 API로 실시간으로 가져오는 대신, 자주 보이는 표준 SAP 필드명을 코드에
    //    직접 매핑해두는 방식으로 우회한다 — 사용자와 상의해 "헤더만이라도 우선 고치기"로
    //    결정함(전체 데이터 셀 값의 한글 손상은 별개의 더 큰 문제로, 이 사전으로는 해결 안 됨).
    //    ⚠️ [2026-09-15 갱신] 처음엔 표준 SAP 필드는 일반 지식으로, Z 커스텀 필드는 이전 화면
    //    캡처의 컬럼 순서 대조로 추정해서 신뢰도가 낮았는데, 사용자가 같은 조회의 "필드 코드"
    //    버전과 "정상 라벨" 버전 엑셀을 각각 BOM(ZPP038)·원자재(ZMM009) 두 화면 모두에 대해
    //    쌍으로 제공해줘서(BOM.xlsx↔BOM (2).xlsx, 원자재.xlsx↔원자재(2).xlsx), 두 파일의 헤더 행을
    //    같은 열 위치로 1:1 대조해 전부 실측값으로 교체함 — 이제 아래 표 전체가 추정이 아니라
    //    이 회사 실제 SAP 화면에서 직접 확인된 값이다(그래서 이전의 "표준 필드/커스텀 필드 신뢰도
    //    구분" 주석은 더 이상 의미가 없어 제거함). 일부 필드(MSTAV/MSTDV/GROES 등)는 그 회사 SAP가
    //    한국어 번역을 안 갖고 있어 실제로 영문("X-distr.chain status" 등)으로 표시된다는 것도
    //    이번에 확인됨 — 틀린 게 아니라 SAP 화면 자체가 그렇게 보임. MMSTA는 BOM 조회 화면에선
    //    "자재상태", 원자재(ZMM009) 조회 화면에선 "플랜트 고유 자재상태"로 서로 다르게 표시되는데
    //    (같은 필드, 리포트별 컬럼폭에 따른 축약으로 추정) 사전은 코드 하나에 값 하나만 가능해
    //    더 정확한 쪽(원자재 화면의 전체 표현)을 채택함. 목록에 없는 필드는 이전처럼 코드 그대로
    //    표시된다(틀린 한글보다는 원본 코드가 낫다는 판단) — 새 SAP 리포트에서 또 코드로 나오는
    //    필드를 발견하면, 이번처럼 "필드코드 버전"과 "정상라벨 버전" 엑셀을 나란히 받아 같은
    //    방식(열 위치 대조)으로 추가하는 게 화면 캡처 추정보다 훨씬 빠르고 정확하다.
    window._SAP_FIELD_LABEL_MAP = {
        // [2026-12-14 실측] "131769 사용처" 답의 열 이름이 SAP 그대로(DSTUF·OJTXB…)라 읽을 수 없었다 — 사용처(역전개) 열
        DSTUF: '레벨', STLAN: 'BOM 용도', OBJIC: '구분', DOBJT: '상위 자재', OJTXB: '상위 자재 내역', ICT: '품목범주',
        EMEIH: '단위', DATUV: '유효 시작일', ANDAT: '생성일', ANNAM: '생성자', AEDAT: '변경일', AENAM: '변경자',
        AENNR: 'BOM 변경번호', ALPGR: '대체그룹', ALPRF: '우선순위',
        ALTSL: '선택방법', AWSLS: '원가차이키', BEIKZ: '자재공급지시자',
        BESKZ: '조달 유형', BEZEI1: 'Size Desc', BISMT: '기존자재번호',
        BKLAS: '평가클래스', BRGEW: '총중량', BSTME: '오더 단위',
        BSTMI: '최소 주문 수량', BSTRF: '최소 포장 수량', DISGR: 'MRP 그룹',
        DISLS: '로트크기유형', DISMM: 'MRP 유형', DISPO: 'MRP 관리자',
        DWERK: '납품 플랜트', DZEIT: '내부 생산', EBORT: '설치지점',
        EISBE: '안전 재고', EKALR: 'QS포함원가추정', EKGRP: '구매 그룹',
        EKWSL: '구매값키', EWAHR: '사용율', EXTWG: '외부자재그룹',
        FERTH: '생산/검사 메모', FEVOR: '생산 스케줄러', FHORI: '일정마진키',
        GEWEI: '중량단위', GROES: 'Size/dimensions', HERKL1: '원산국',
        HERKR1: '원산국', HKMAT: '자재원산지', HRKFT: '오리진 그룹',
        IDNRK: '구성부품', KAUSF: '구성부품스크랩 (%)', KORDB: '소스리스트',
        KTGRM: '계정지정그룹', LABOR: 'Laboratory/design office', LABST: '가용재고',
        LADGR: '적하그룹', LGFSB: '외부조달 저장위치', LGORT: '저장위치',
        LGPBE: '저장BIN', LGPRO: '생산저장위치', LOSGR: '원가계산 로트크기',
        MAABC: 'ABC 지시자', MAKTX: '자재내역(KO)', MATKL: '자재그룹',
        MATNR: '자재', MATNR2: '최상위코드', MBRSH: '산업유형',
        MEINH: 'Aun', MEINS: '기본단위', MEINS_B: 'Bun',
        MENGE: '수량', MFRNR: 'Manufacturer', MFRPN: '제조자부품번호',
        MINBE: '재주문점', MISKZ: 'Mixed MRP', MLAST: '가격결정',
        MMEIN: '단위', MMSTA: '플랜트 고유 자재상태', MSTAE: '플랜트간 자재상태',
        MSTAV: 'X-distr.chain status', MSTDV: 'Valid From', MTART: '자재유형',
        MTPOS: '품목범주그룹', MTPOS_MARA: '일반품목범주GR', MTSTB: '상태내역',
        MTVER1: '수출/수입 그룹', MTVFP1: '가용성  점검', MVGR1: 'Size',
        MVGR2: 'Mode', MVGR3: 'Touch Type', MVGR4: 'AD Board',
        MVGR5: 'Buyer', NAME1: '공급업체명', NCOST: '원가계산금지',
        NORMT: '인치 정보', NTGEW: '순중량', OCMPF: '전체프로파일',
        OJTXP: '구성부품내역', PEINH1: '가격단위', PLIFZ: '계획 납품 기간',
        POSNR: 'Item no.', POSTP: 'ICT', PRCTR: '손익 센터',
        RAUBE: '저장조건', RGEKZ: '백플러쉬', SAUFT: '반복제조',
        SBDKZ: '개별/일괄', SCHGT: '벌크자재', SFCPF: '생산일정 프로파일',
        SFEPR: 'REM프로파일', SKTOF: '현금할인', SOBSL: '특별조달유형',
        SPART: '제품군', STAWN1: '상품/수입 코드번호', STPRS1: '표준가',
        STPRS2: '기간별 단가', STRGR: '전략그룹', STUFE: '레벨',
        TAXM1: '세금분류1', TAXM2: '세금분류2', TRAGR: '운송그룹',
        UMREN: 'X', UMREZ: 'Y', USEQU: '쿼터 조정 사용',
        VERSG: '자재통계그룹', VINT1: '역방향소비기간', VINT2: '순방향소비기간',
        VKORG: '판매조직', VPRSV1: '가격지정', VRMOD: '소비모드',
        VTWEG: '유통경로', WEBAZ: '입고소요일수', WERKS: '플랜트',
        WGBEZ: 'Group1', WGBEZ60: 'Group2', XCHPF: '뱃치관리',
        ZDIV: 'Y/X', ZEOLFLG: 'EOL 구분', ZLIST: '대체 그룹 자재',
        ZLIST2: '대체 그룹 자재의 모품목', ZMATNR: '관련 패널품목', ZPLD1: '계획가격일 1',
        ZPLD2: '계획가격일 2', ZPLD3: '계획가격일 3', ZPLP1: '계획가격 1',
        ZPLP2: '계획가격 2', ZPLP3: '계획가격 3',
        // 🆕 [2026-09-29] ZPP033 BOM 전개 화면 덤프에서 확인된 추가 필드
        EKNAM: '구매담당자', NETPR: '현재가격', MC_STATUS: '구매정보레코드번호',
        ZPLPR: '계획가격(Z)', PDATZ: '계획가격일(Z)', PPRDZ: '계획기간(Z)',
        LPLPR: '계획가격(L)', PDATL: '계획가격일(L)', PPRDL: '계획기간(L)',
        VPLPR: '계획가격(V)', PDATV: '계획가격일(V)', PPRDV: '계획기간(V)',
        UPMNG: '상위수량', UPTXT: '상위내역', DOKAR: '문서유형',
        DOKNR: '문서번호', DOKVR: '문서버전', GUBUN1: '구분1',
        QMATV: '검사자재', MENGE_Y: '수량(Y)', MEINS_S: 'S기본단위',
        ZKUMAT: '고객자재번호', SANKA: '공급사부품번호',
        INFNR_INFO: '구매정보레코드No', NETPR_INFO: '구매정보단가',
        REVLV: '개정레벨', AENNR2: '변경번호2', PEINH_INFO: '정보레코드가격단위',
        WAERS_INFO1: '정보레코드통화1', WAERS_INFO2: '정보레코드통화2',
        STPRS: '표준가격', KBETR: '단가', KONWA: '조건통화', WAERS: '통화', SORTF: '정렬기준',
        // 🆕 [2026-10-02] ZMM006 구매정보 레코드 / ZCO037 상태변경이력 실출력에서 확인된 필드.
        //    ⚠️ 뜻이 확실한 것만 넣는다 — 위 주석대로 "틀린 한글보다 원본 코드가 낫다".
        //    (NETPR_G, MEPRF, PSTAT 등은 확신이 없어 일부러 비워 둠 → 코드 그대로 표시됨)
        LIFNR: '공급업체코드', DATAB: '유효시작일', DATBI: '유효종료일',
        NETPR_G: '순가격',   // ⚠️ ZMM006 실출력에서 단가가 실제로 들어오는 칸(0.22 USD). 라벨 확인 요망

        PEINH: '가격단위', BPRME: '주문가격단위', ESOKZ_T: '정보레코드유형',
        NORBM: '표준발주수량', MINBM: '최소발주수량', APLFZ: '계획납품기간(일)',
        MWSKZ: '세금코드', TELF1: '전화번호', VERKF: '영업담당자',
        ERDAT: '생성일', CHDAT: '변경일', INFNR: '구매정보레코드번호',
        LOEKZ: '삭제지시자', LOEKZH: '삭제지시자(헤더)', LTEXT: '텍스트',
        WEBRE: '입고기준송장검증', EKORG: '구매조직',
        OBJECTID: '자재번호', VALUE_NEW: '변경후 값', UDATE: '변경일자',
    };

    window._exportSapDataToExcel = function(cached) {
        if (typeof XLSX === 'undefined') throw new Error(window._t('엑셀 라이브러리를 아직 불러오지 못했습니다. 잠시 후 다시 시도해주세요.', 'The Excel library has not loaded yet — please try again in a moment.'));
        var text = cached.text || '';
        // 헤더 3줄([SAP 화면: ...] / [트랜잭션: ...] / [상태표시줄: ...]?)과 그 뒤 빈 줄을 걷어내고,
        // 트랜잭션 코드는 파일명에 쓰려고 따로 뽑아둔다.
        var txMatch = text.match(/\[트랜잭션:\s*([^\]]*)\]/);
        var transaction = txMatch && txMatch[1].trim();
        if (!transaction) {
            // 💡 [2026-09-15 버그수정] BOM/사용처 헤더는 "[트랜잭션: ...]" 태그가 없어서 항상
            //    기본값 'SAP'로 떨어져 파일명이 "SAP_SAP_20260915.xlsx"처럼 서로 다른 조회여도
            //    매번 똑같아 보였다 — 실제 원인은 위 캐시 재사용 버그였지만, 파일명도 조회
            //    대상에 따라 달라지게 고쳐서 "다른 조회를 냈는데 결과가 똑같아 보이는" 혼란을
            //    줄인다. BOM/사용처 헤더에서 트랜잭션 코드+자재번호를 뽑아 대신 쓴다.
            var bomMatch = text.match(/BOM 전개\(([^)]+)\):\s*자재\s*([^,\]]+)/);
            var whereUsedMatch2 = text.match(/사용처 리스트\(([^)]+)\):\s*자재\s*([^\]]+)/);
            if (bomMatch) transaction = bomMatch[1] + '_' + bomMatch[2].trim().replace(/\s+/g, '');
            else if (whereUsedMatch2) transaction = whereUsedMatch2[1].split(',')[0] + '_' + whereUsedMatch2[2].trim().replace(/[\s,]+/g, '');
            else transaction = 'SAP';
        }
        var bodyStart = text.indexOf('\n\n');
        var body = bodyStart !== -1 ? text.slice(bodyStart + 2) : text;
        var lines = body.split('\n').filter(function(l) { return l.length > 0; });

        var rows;
        if (cached.source === 'grid') {
            rows = lines.map(function(l) { return l.split('\t'); });
            // 헤더 행(rows[0])의 필드 코드를 한글 라벨로 치환(사전에 없으면 코드 그대로 유지).
            if (rows.length) {
                rows[0] = rows[0].map(function(code) {
                    var key = (code || '').trim();
                    return window._SAP_FIELD_LABEL_MAP[key] || code;
                });
            }
            // 🆕 [2026-09-29] BOM + 단가표시 + 기준환율 → 현재가격(USD/1EA) 열 추가
            var bmeta = cached.bomMeta;
            //  💱 [2026-12-22] 기준환율을 안 적었으면 헤더 환율(js/141 `_fxRate`)로 — 앱 전체 한 환율
            var _bRate = bmeta && (bmeta.exchangeRate > 0 ? bmeta.exchangeRate : (window._fxRate ? window._fxRate() : 0));
            if (bmeta && bmeta.showPrice && _bRate > 0 && rows.length > 1) {
                var netprLabel = window._SAP_FIELD_LABEL_MAP['NETPR'] || '현재가격';
                var netprIdx = rows[0].indexOf(netprLabel);
                if (netprIdx >= 0) {
                    var exchRate = _bRate;
                    rows[0].push('현재가격(USD/1EA)');
                    for (var ri = 1; ri < rows.length; ri++) {
                        var rawVal = (rows[ri][netprIdx] || '').toString().replace(/,/g, '');
                        var numVal = parseFloat(rawVal);
                        rows[ri].push(isNaN(numVal) ? '' : Math.round(numVal / exchRate * 100) / 100);
                    }
                }
            }
        } else {
            rows = [[window._t('내용', 'Content')]].concat(lines.map(function(l) { return [l]; }));
        }
        if (!rows.length) throw new Error(window._t('내보낼 데이터가 없습니다.', 'No data to export.'));

        var wb = XLSX.utils.book_new();
        var ws = XLSX.utils.aoa_to_sheet(rows);
        var maxCols = rows.reduce(function(m, r) { return Math.max(m, r.length); }, 1);
        ws['!cols'] = new Array(maxCols).fill({ wch: 18 });
        XLSX.utils.book_append_sheet(wb, ws, 'SAP');
        if (typeof applyExcelStyles === 'function') applyExcelStyles(wb);

        var dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, '');
        var safeTransaction = String(transaction).replace(/[\\/:*?"<>|]/g, '_').slice(0, 30);
        var fileName = `SAP_${safeTransaction}_${dateStr}.xlsx`;
        // 💡 [2026-09-16 변경, 사용자 요청 "SAP 관련 저장 경로는 C:\SAP_DMS로 통일해줘"] 예전엔
        // XLSX.writeFile로 브라우저 다운로드를 직접 트리거해서 파일이 브라우저 기본 다운로드
        // 폴더(대부분 Downloads)에 떨어졌다 — 승인원 표지/구매오더/ZDMSR004 배치 다운로드는
        // 전부 C:\SAP_DMS\ 아래에 쓰는데 이 경로만 어긋나 있었다. 이제 다운로드를 트리거하지
        // 않고 base64로 인코딩해 반환만 한다 — 호출부가 백엔드(/sap-save-export)로 보내
        // C:\SAP_DMS\SAP조회\ 에 저장하고 자동으로 폴더를 열어준다(다른 SAP 기능들과 동일).
        var base64Data = XLSX.write(wb, { bookType: 'xlsx', type: 'base64' });
        return { fileName: fileName, base64: base64Data };
    };

    // ═══════════════════════════════════════════════════════════
    // 💡 [2026-09-08 신규] "대화가 그냥 버려지는 게 아깝다"는 피드백 대응 — 다만 매 턴마다 AI에게
    //    통째로 다시 분석시키면 토큰·속도만 늘어나므로(사용자와 상의해 결정), 여기선 AI 호출이
    //    전혀 없는 두 가지만 한다:
    //      1) 재질문 패턴 감지 — 방금 질문이 최근 대화 속 질문과 거의 같으면 "그 답변에 문제가
    //         있었을 수 있다"는 힌트만 표시(최종 👎 확정은 사람이 버튼으로). 기존 피드백/일괄개선
    //         파이프라인을 그대로 재사용 — 새 AI 호출 없음.
    //      2) 질문 문구 빈도 기록(gantt_qa_question_freq, localStorage) — "자주 묻는 질문"을
    //         AI 문답 빈 화면에 보여줘서 다른 사람이 뭘 물어봤는지 발견하기 쉽게 한다. 저장하는 건
    //         "질문 문구"뿐이고 답변 내용은 저장하지 않는다(모달 설명 문구에도 명시).
    // ═══════════════════════════════════════════════════════════
    window._ganttQaNormalizeQ = function(s) {
        return (s || '').toString().trim().toLowerCase().replace(/\s+/g, ' ').replace(/[?!.,~，。！]+$/g, '');
    };

    // 🆕 [2026-09-23 신규, 실사용 제보 "자재번호 빼고 패턴 단위로 묶어줘"] "자주 쓰는 질문" 빈도를
    // 셀 때 쓰는 **패턴 키** — `_ganttQaNormalizeQ`는 소문자화/공백정리/끝문장부호 제거만 해서,
    // "124512 품목 내역 조회해줘"와 "133025 품목 내역 조회해줘"가 서로 다른 항목으로 각각 1회씩
    // 쌓였다. SAP 조회처럼 자재번호가 매번 바뀌는 질문은 **영원히 count=1**이라 "2회 이상"이라는
    // 자주쓰는질문 자격을 절대 못 넘겼다(실측: 한 프로젝트에 137건이 쌓였는데도 드롭다운이 안 변함).
    // 가변 토큰(자재번호·구매오더번호·날짜)을 자리표시자로 바꿔서 "질문 패턴" 단위로 센다.
    // ⚠️ `_ganttQaNormalizeQ` 자체는 절대 바꾸지 않는다 — 재질문 감지(`_ganttQaQuestionSimilarity`)는
    //    **숫자/이름이 다르면 다른 질문**이라고 판단해야 해서(그쪽 주석 참고) 정반대 요구사항이다.
    window._ganttQaPatternKey = function(s) {
        var t = window._ganttQaNormalizeQ(s);
        if (!t) return '';
        t = t.replace(/\d{4}[-./]\d{1,2}[-./]\d{1,2}/g, '#날짜');   // 2026-09-23 / 2026.09.23
        // 4자리 이상 숫자만 치환 — 2~3자리는 "품목2"/"mrp 2"/"회계 1"처럼 질문의 의미 자체를
        // 가르는 경우가 많아 그대로 둔다(그걸 지우면 "품목 내역"과 "품목 내역2"가 합쳐져 버림).
        t = t.replace(/\d{4,}/g, '#번호');
        // 자재를 몇 개 나열했든 같은 질문 패턴 — "#번호, #번호 #번호"는 하나로 접는다.
        t = t.replace(/#번호(\s*[,、]?\s*#번호)+/g, '#번호들');
        return t.replace(/\s+/g, ' ').trim();
    };

    // 두 질문이 "거의 같은 질문"인지 판단 — 공백 기준 단어 비교는 한국어 조사("수요량이"/"수요량은"/
    // "수요량을")가 단어 끝에 그대로 붙어버려 같은 단어를 다른 단어로 오판하기 쉽다(실측 결과 "얼마야?"
    // vs "얼마입니까?"처럼 흔한 표현 차이에도 유사도가 절반 이하로 뚝 떨어짐). 형태소 분석기 없이도
    // 조사/어미 차이에 덜 민감하도록, 공백을 없앤 뒤 글자 2-그램(bigram) 집합의 자카드 유사도로 판단.
    // 🐛 [실측 검증 중 발견] 순수 bigram만 쓰면 "김철수님 지연 업무 있어?" ↔ "이철수님 지연 업무
    //    있어?"(사람이 다름!)가 0.82로 오히려 "김철수님"↔"김철수님 지연 업무 있나요?"(진짜 같은
    //    질문, 0.54)보다 더 비슷하다고 나옴 — 문장 틀이 같으면 이름 한 글자만 달라도 나머지 글자가
    //    다 겹쳐서 점수가 튀는 bigram의 약점. "OOO님"(이름)·"#G번호/번호"(행 번호)처럼 이 질문이
    //    "누구/무엇을 가리키는지" 결정하는 핵심 단서가 서로 다르면, 문장 형태가 아무리 비슷해도
    //    먼저 완전히 다른 질문으로 판정하고(0 반환), 그런 단서가 없거나 서로 같을 때만 bigram으로 비교.
    window._ganttQaQuestionSimilarity = function(a, b) {
        const na = window._ganttQaNormalizeQ(a);
        const nb = window._ganttQaNormalizeQ(b);
        if (!na || !nb) return 0;
        if (na === nb) return 1;

        const names = function(s) { return (s.match(/[가-힣]{2,4}님/g) || []).sort(); };
        const numbers = function(s) { return (s.match(/#?g?\d+/gi) || []).map(function(x) { return x.replace(/[^\d]/g, ''); }).sort(); };
        const eq = function(x, y) { return JSON.stringify(x) === JSON.stringify(y); };
        const namesA = names(na), namesB = names(nb);
        if (namesA.length && namesB.length && !eq(namesA, namesB)) return 0;
        const numsA = numbers(na), numsB = numbers(nb);
        if (numsA.length && numsB.length && !eq(numsA, numsB)) return 0;

        const flatA = na.replace(/\s+/g, ''), flatB = nb.replace(/\s+/g, '');
        const bigrams = function(s) {
            const set = new Set();
            for (let i = 0; i < s.length - 1; i++) set.add(s.slice(i, i + 2));
            return set;
        };
        const ga = bigrams(flatA), gb = bigrams(flatB);
        if (!ga.size || !gb.size) return 0;
        let inter = 0;
        ga.forEach(function(g) { if (gb.has(g)) inter++; });
        const union = ga.size + gb.size - inter;
        return union ? inter / union : 0;
    };

    // 최근 대화(최대 4턴=8메시지) 안에서 지금 질문과 비슷한 이전 질문 + 그 답변을 찾는다 — 너무
    // 옛날 대화까지 뒤지면 "그냥 관심사가 겹치는 것"까지 오탐할 위험이 있어 최근 것만 본다.
    window._ganttQaCheckReaskPattern = function(question) {
        const hist = window._ganttQaHistory || [];
        const RECENT_WINDOW = 8;
        const start = Math.max(0, hist.length - RECENT_WINDOW);
        for (let i = hist.length - 1; i >= start; i--) {
            const m = hist[i];
            if (m.role !== 'user') continue;
            // 💡 임계값 0.5 — 이 힌트는 잘못 떠도 사람이 클릭 한 번으로 넘기면 그만이라(AI 호출도,
            //    데이터 변경도 없음) 놓치는 것보다 조금 과하게 잡는 쪽이 낫다고 보고 다소 낮게 잡음.
            if (window._ganttQaQuestionSimilarity(question, m.text) >= 0.5) {
                for (let j = i + 1; j < hist.length; j++) {
                    if (hist[j].role === 'ai' && hist[j].uid && !hist[j].pending && !hist[j].error) return hist[j];
                }
            }
        }
        return null;
    };

    // "아니에요" 클릭 — 힌트만 조용히 지움(피드백을 남기지 않음, AI 호출도 없음)
    window._ganttQaDismissReaskHint = function(uid) {
        const m = (window._ganttQaHistory || []).find(function(x) { return x.uid === uid; });
        if (m) m.possibleDissatisfaction = false;
        window._renderGanttQaMessages();
    };

    // 🐛 [2026-09-12 개선] "자주 묻는 질문"이 이 브라우저(localStorage) 안에서만 쌓여서, 팀원이
    //    여러 명이면 한 사람 몫으로 "2번 이상"을 채우기 어렵고, 다른 사람이 뭘 자주 묻는지도 전혀
    //    안 보였다("운영이 안 된다"는 실사용 피드백). AI 학습 데이터(js/25-ai-learning.js)와 동일한
    //    패턴으로 확장 — ①localStorage 저장을 프로젝트(fileId)별로 나누고 ②저장할 때 프로젝트 JSON에
    //    같이 실어 Drive로 올리고(saveData.qaQuestionFreq) ③프로젝트를 열 때 Drive에서 받아온 걸
    //    로컬과 병합해서 팀 전체가 이 프로젝트에서 실제로 자주 묻는 질문을 서로 볼 수 있게 한다.
    //    질문 "문구"만 저장하고 답변 내용은 여전히 저장하지 않음(기존 방침 그대로).
    const _QA_FREQ_KEY = 'gantt_qa_question_freq_v2'; // v2: 구조가 [항목...] → {fileKey:[항목...]}로 바뀌어 키를 새로 씀
    const _QA_FREQ_MAX = 300; // 전역(프로젝트 구분 없음) 풀 상한 — 프로젝트별 150에서 확대

    function _qaFreqStore() {
        try { return JSON.parse(localStorage.getItem(_QA_FREQ_KEY)) || {}; } catch (e) { return {}; }
    }
    function _qaFreqSaveStore(store) {
        // 🐛 [2026-09-23] 예전엔 예외를 통째로 삼켜서, localStorage가 꽉 차면(브라우저 ~5MB를 앱 전체가
        //    공유) "자주 쓰는 질문"이 조용히 하나도 안 쌓였다 — 사용자에겐 "예전부터 안 되는 기능"으로만
        //    보였다. 실패를 더는 숨기지 않고 콘솔 경고 + 저장소 닥터의 자동 정리(캐시류만) 후 1회 재시도한다.
        try {
            localStorage.setItem(_QA_FREQ_KEY, JSON.stringify(store));
            return true;
        } catch (e) {
            console.warn('[자주 쓰는 질문] localStorage 저장 실패 — 저장 공간이 가득 찼을 수 있습니다:', e && e.message);
            try {
                if (window._storageDoctorAuto) window._storageDoctorAuto(); // 저장소 닥터: 다시 만들 수 있는 캐시류만 자동 정리
                localStorage.setItem(_QA_FREQ_KEY, JSON.stringify(store));
                console.info('[자주 쓰는 질문] 캐시 정리 후 저장 성공');
                return true;
            } catch (e2) {
                console.warn('[자주 쓰는 질문] 재시도도 실패 — 🧹 저장소 정리가 필요합니다:', e2 && e2.message);
                return false;
            }
        }
    }
    // [2026-09-28] 프로젝트 구분 없이 전역 단일 풀로 관리 — 어느 프로젝트에서 물어봤든 함께 쌓인다.
    function _qaFreqKey(projectKey) { return '_global'; }
    /** 기록 1건의 패턴 키 — 옛 기록(pat 없음)은 저장된 sample에서 즉석 계산해 자연스럽게 합쳐진다. */
    function _qaFreqPatOf(entry) {
        return (entry && entry.pat) || window._ganttQaPatternKey((entry && entry.sample) || '');
    }
    /** 같은 패턴끼리 합산 — 표시 문구(sample)는 가장 최근에 입력된 것을 쓴다. */
    function _qaFreqMergeByPattern(list) {
        const byPat = {};
        (list || []).forEach(function(e) {
            if (!e || !e.sample) return;
            const pat = _qaFreqPatOf(e);
            if (!pat) return;
            const cur = byPat[pat];
            if (!cur) {
                byPat[pat] = { pat: pat, norm: e.norm || window._ganttQaNormalizeQ(e.sample), sample: e.sample,
                               count: e.count || 1, lastAsked: e.lastAsked || 0 };
            } else {
                cur.count += (e.count || 1);
                if ((e.lastAsked || 0) >= (cur.lastAsked || 0)) {
                    cur.lastAsked = e.lastAsked || 0;
                    cur.sample = e.sample;
                    cur.norm = e.norm || window._ganttQaNormalizeQ(e.sample);
                }
            }
        });
        return Object.keys(byPat).map(function(k) { return byPat[k]; })
            .sort(function(a, b) { return (b.lastAsked || 0) - (a.lastAsked || 0); });
    }
    // 🆕 [2026-09-23] 이미 쌓여 있던 옛 기록(문구 그대로 1건씩 = 자재번호만 다른 같은 질문이 전부
    // 따로 count=1)을 패턴 단위로 한 번 합쳐준다 — 이게 있어야 "고친 다음부터"가 아니라 **지금 당장**
    // 드롭다운에 실제 빈도가 반영된다(실측 사례: 137건 → 패턴 몇십 개, 상당수가 count 2 이상).
    const _QA_FREQ_PAT_FLAG    = 'gantt_qa_freq_pat_merged_v1';
    const _QA_FREQ_GLOBAL_FLAG = 'gantt_qa_global_merged_v1'; // 프로젝트별 → _global 일괄 병합 완료 플래그
    let _qaFreqMigrationDone = false;
    function _qaFreqEnsureMerged() {
        if (_qaFreqMigrationDone) return;
        _qaFreqMigrationDone = true;
        try {
            const store = _qaFreqStore();

            // [마이그레이션 1] 패턴 단위 병합 (2026-09-23 도입)
            if (!localStorage.getItem(_QA_FREQ_PAT_FLAG)) {
                let before = 0, after = 0;
                Object.keys(store).forEach(function(k) {
                    const src = store[k] || [];
                    const merged = _qaFreqMergeByPattern(src);
                    before += src.length; after += merged.length;
                    store[k] = merged;
                });
                localStorage.setItem(_QA_FREQ_PAT_FLAG, '1');
                if (before !== after) console.info(`[자주 쓰는 질문] 패턴 단위로 기록 병합: ${before}건 → ${after}건`);
            }

            // [마이그레이션 2] 프로젝트별 키 → '_global' 단일 풀로 통합 (2026-09-28 도입)
            if (!localStorage.getItem(_QA_FREQ_GLOBAL_FLAG)) {
                const allItems = [];
                Object.keys(store).forEach(function(k) {
                    if (k !== '_global') allItems.push.apply(allItems, store[k] || []);
                });
                if (allItems.length) {
                    const existing = store['_global'] || [];
                    store['_global'] = _qaFreqMergeByPattern(existing.concat(allItems));
                    // 기존 프로젝트별 키는 삭제
                    Object.keys(store).forEach(function(k) { if (k !== '_global') delete store[k]; });
                    console.info(`[자주 쓰는 질문] 프로젝트별 기록 → _global 통합: ${allItems.length}건`);
                }
                localStorage.setItem(_QA_FREQ_GLOBAL_FLAG, '1');
            }

            _qaFreqSaveStore(store);
        } catch (e) {
            console.warn('[자주 쓰는 질문] 병합 실패:', e && e.message);
        }
    }

    // [2026-10-02] A안 전환 — 기존 MCP 탐색 예시(MMBE/ME23N/MIGO 등 미지원 tcode)는 전부
    //   "미지원 안내"로 떨어져 사용자를 헷갈리게 했으므로, SAP_CAPABILITIES[].ex 기준으로
    //   **실제 동작하는** 예시로 교체했다. 플래그를 v2로 올려 기존 사용자도 한 번 재주입한다
    //   (이미 쌓인 실사용 빈도는 existing[pat] 체크로 보존된다).
    // [2026-10-02] v2 → v3: 시드는 플래그가 있으면 통째로 건너뛴다. 목록에 줄을 더할 땐
    //   **플래그도 같이 올릴 것** — 안 그러면 이미 돌린 PC엔 새 항목이 영영 안 들어간다.
    //   기존 항목은 pat 중복 검사로 걸러지니 재주입돼도 늘어나지 않는다.
    // ══════════════════════════════════════════════════════════════════
    // 📚 [2026-10-22 신규, 사용자 요청] 분류별 **레퍼런스 질문** 카탈로그.
    //
    //  왜: "자주 쓰는 질문" 드롭다운은 빈도 상위 12개만 보여줘서, 앱이 **무엇을 할 수 있는지**
    //      알 길이 없었다(안 물어본 기능은 영영 안 뜬다 — 닭과 달걀). 분류해서 미리 쌓아 둔다.
    //  ⚠️ **데이터다.** 질문을 더하고 싶으면 이 표에만 줄을 넣는다(CLAUDE.md 하드코딩 지양).
    //      각 항목은 [한국어, 영어] 두 벌 — 화면 언어를 따라간다.
    //  ⚠️ SAP 는 여기 적지 않는다. `SAP_CAPABILITIES[].ex`(js/32)가 이미 **실제 동작하는**
    //      예시 문구를 들고 있어서 그걸 읽어 쓴다 — 복제하면 기능이 늘 때 한쪽만 낡는다.
    // ══════════════════════════════════════════════════════════════════
    window.QA_REF_QUESTIONS = window.QA_REF_QUESTIONS || [
        { id: 'gantt', label: ['📅 간트·프로젝트', '📅 Gantt & Project'], items: [
            ['지연된 업무가 있어?',                    'Any delayed tasks?'],
            ['이번 주 마감인 업무 알려줘',             'Which tasks are due this week?'],
            ['이 프로젝트 진행률이 어때?',             "What's this project's progress?"],
            ['기구 담당자가 누구야?',                  'Who is in charge of mechanical design?'],
            ['이 프로젝트 연간 수요량이 얼마야?',      "What's this project's annual demand volume?"],
            ['MP 일정이 언제야?',                      'When is the MP date?'],
            ['담당자별 업무 몇 건씩인지 알려줘',       'How many tasks does each owner have?'],
            ['아직 시작 안 한 업무 보여줘',            'Show tasks that have not started'],
            ['다음 마일스톤이 뭐야?',                  "What's the next milestone?"],
            ['이번 달 끝난 업무 정리해줘',             'Summarise the tasks finished this month'],
        ] },
        { id: 'sap', label: ['🏭 SAP 조회', '🏭 SAP lookup'], fromSapCaps: true, items: [
            ['현재 SAP 화면 상태 알려줘',              "What's the current SAP screen?"],
            ['SAP 화면 덤프해줘',                      'Dump the current SAP screen'],
            ['윈도우 화면 덤프해줘',                   'Dump the open Windows dialogs'],
        ] },
        { id: 'gw', label: ['🏢 그룹웨어', '🏢 Groupware'], items: [
            ['그룹웨어 로그인 상태 확인해줘',          'Check the groupware login status'],
            ['안 읽은 메일 보여줘',                    'Show my unread mail'],
            ['오늘 받은 메일 알려줘',                  "Show today's mail"],
            ['이번 주 게시판 새 글 요약해줘',          "Summarise this week's board posts"],
            ['지난주 공지 알려줘',                     "What were last week's notices?"],
            ['내 결재함에 뭐가 있어?',                 "What's in my approval box?"],
            ['오늘 사내 일정 알려줘',                  "What's on the company calendar today?"],
            ['회의실 목록 보여줘',                     'List the meeting rooms'],
            ['내일 회의실 예약 현황 보여줘',           "Show tomorrow's room reservations"],
            ['차량 예약 현황 알려줘',                  'Show the vehicle reservations'],
            ['승인원 결재 문서 찾아줘',                'Find the approval documents'],
        ] },
        { id: 'insa', label: ['🧑‍💼 인사관리', '🧑‍💼 HR'], items: [
            ['인사관리에서 뭘 볼 수 있어?',            'What can I see in the HR system?'],
            ['내 연차 잔여일수 알려줘',                'How much annual leave do I have left?'],
            ['이번 달 근무시간 알려줘',                "What are this month's working hours?"],
            ['연장근무 신청내역 보여줘',               'Show my overtime requests'],
            ['근무계획 수정내역 보여줘',               'Show my work-plan change requests'],
            ['근무계획 수정 신청서 열어줘',            'Open the work-plan change form'],
        ] },
        { id: 'app', label: ['🛠 앱 기능', '🛠 App features'], items: [
            ['조회 결과 엑셀로 저장해줘',              'Save the result to Excel'],
            ['미분류 메일 몇 건이야?',                 'How many unclassified mails are there?'],
            ['다른 프로젝트 열어줘',                   'Open another project'],
            ['주간 업무 보고 만들어줘',                'Create the weekly report'],
            ['업무 보관함 보여줘',                     'Show the task inbox'],
            ['이 앱으로 뭘 할 수 있어?',               'What can this app do?'],
        ] },
    ];

    /** 분류별 레퍼런스 질문 — SAP 는 SAP_CAPABILITIES[].ex 에서 끌어온다(복제 금지). */
    window._qaRefGroups = function() {
        const en = window._currentLang === 'en';
        const pick = function(pair) { return Array.isArray(pair) ? (en ? (pair[1] || pair[0]) : pair[0]) : pair; };
        return (window.QA_REF_QUESTIONS || []).map(function(g) {
            let items = (g.items || []).map(pick);
            if (g.fromSapCaps) {
                // `ex` 는 "A / B" 처럼 여러 문구가 붙어 있는 경우가 있다 — 첫 문구만 쓴다.
                // ⚠️ [알려진 한계] `ex` 는 **한국어뿐**이라 영문 화면에서도 한글로 나온다.
                //    SAP 로컬 명령은 `SAP_CAPABILITIES[].kw` 로 판정하므로 동작에는 문제가 없다.
                //    영문까지 맞추려면 js/32 카탈로그에 `exEn` 을 더하면 된다(그쪽 한 곳만 고치면 됨).
                const caps = window.SAP_CAPABILITIES || [];
                const fromCaps = caps.map(function(c) {
                    const ex = String(c && c.ex || '').split('/')[0].trim();
                    return (ex && ex.indexOf('🧺') !== 0) ? ex : '';
                }).filter(Boolean);
                items = items.concat(fromCaps);
            }
            // 같은 문구 중복 제거 — 순서는 유지
            const seen = {};
            items = items.filter(function(t) { if (!t || seen[t]) return false; seen[t] = 1; return true; });
            return { id: g.id, label: pick(g.label), items: items };
        }).filter(function(g) { return g.items.length; });
    };

    const _QA_SAP_SEED_FLAG = 'gantt_qa_sap_seeds_v3';
    const _QA_SAP_SEED_LIST = [
        '현재 SAP 화면 상태 알려줘',
        'SAP 화면 덤프해줘',
        '윈도우 화면 덤프해줘',
        '502572 BOM 보여줘',
        '104446 사용처 조회해줘',
        '301966 재고수량 확인해줘',
        '302509 가격 확인해줘',
        '302509 품목 내역2 보여줘',
        '133012 P01 문서 저장해줘',
        '104477 승인원 표지 만들어줘',
        '302509 공급업체 조회해줘',
        'SMAJ12A* 조회해줘',
        '지연된 업무가 있어?',
        '이 프로젝트 연간 수요량이 얼마야?',
        '기구 담당자가 누구야?',
    ];
    // _ganttQaPatternKey는 나중에 로드된 스크립트에서 정의될 수 있어서 lazy하게 참조한다.
    function _qaInjectSapSeeds() {
        if (localStorage.getItem(_QA_SAP_SEED_FLAG)) return;
        try {
            const patFn = window._ganttQaPatternKey || function(q) { return q; };
            const store = _qaFreqStore();
            const global = store['_global'] || [];
            const existing = {};
            global.forEach(function(e) { existing[_qaFreqPatOf(e)] = true; });
            let added = 0;
            _QA_SAP_SEED_LIST.forEach(function(q, i) {
                const pat = patFn(q) || q;
                if (existing[pat]) return;
                global.push({ pat: pat, norm: q, sample: q, count: 1, lastAsked: i + 1 });
                added++;
            });
            if (added) { store['_global'] = global; _qaFreqSaveStore(store); }
            localStorage.setItem(_QA_SAP_SEED_FLAG, '1');
            // 플래그를 올리면 예전 키는 쓰레기로 남는다 — 레지스트리에 올릴 만한 크기가
            //   아니니(1바이트) 여기서 바로 치운다.
            try { localStorage.removeItem('gantt_qa_sap_seeds_v2'); } catch (e2) {}
            if (added) console.info('[자주 쓰는 질문] SAP 예시 시드 주입:', added + '건');
        } catch (e) {
            console.warn('[자주 쓰는 질문] SAP 시드 주입 실패:', e && e.message);
        }
    }

    // 🛡️ [2026-10-22] 같은 질문을 **한 번 보낼 때 한 번만** 센다.
    //    진입점(sendGanttQaMessage)에서 먼저 기록하도록 바꾸면서, 블록마다 흩어져 있던
    //    기존 호출들이 전부 중복이 됐다. 그걸 다 지우는 대신(수십 곳 — 지우다 빠뜨리면 또
    //    같은 종류의 버그다) 여기서 거른다. 가드는 "직전에 센 질문과 같고 2초 안"이면 건너뛴다.
    //    2초: 사람이 같은 문장을 다시 쳐서 보낼 수 있는 가장 짧은 간격보다 넉넉히 짧다.
    let _qaFreqLast = '', _qaFreqLastAt = 0;
    window._ganttQaRecordQuestionFreq = function(question, projectKey) {
        const raw = String(question == null ? '' : question);
        const now = Date.now();
        if (raw === _qaFreqLast && (now - _qaFreqLastAt) < 2000) return;
        _qaFreqLast = raw; _qaFreqLastAt = now;
        const norm = window._ganttQaNormalizeQ(question);
        if (!norm || norm.length < 2) return;
        _qaFreqEnsureMerged();
        const pat = window._ganttQaPatternKey(question) || norm;
        const key = _qaFreqKey(projectKey);
        const store = _qaFreqStore();
        let list = store[key] || [];
        // 🐛 [2026-09-23] 예전엔 `x.norm === norm`(문구 완전일치)으로 찾아서 자재번호만 달라도
        //    매번 새 항목이 됐다 — 이제 패턴 키로 찾아 같은 유형의 질문이 제대로 누적된다.
        const entry = list.find(function(x) { return _qaFreqPatOf(x) === pat; });
        if (entry) {
            entry.count = (entry.count || 1) + 1;
            entry.lastAsked = Date.now();
            entry.sample = question; // 화면 표시용 — 가장 최근에 입력된 자연스러운 원문 표기를 씀
            entry.norm = norm;
            entry.pat = pat;
        } else {
            list.push({ pat: pat, norm: norm, sample: question, count: 1, lastAsked: Date.now() });
        }
        if (list.length > _QA_FREQ_MAX) {
            list.sort(function(a, b) { return (b.lastAsked || 0) - (a.lastAsked || 0); });
            list = list.slice(0, _QA_FREQ_MAX);
        }
        store[key] = list;
        _qaFreqSaveStore(store);
    };

    // [2026-09-28] 횟수 제한 없이 1회도 등록, 프로젝트 구분 없는 전역 풀 — 많을수록 유리.
    window._ganttQaGetTopQuestions = function(n, projectKey) {
        _qaFreqEnsureMerged();
        const list = _qaFreqStore()['_global'] || [];
        return list
            .sort(function(a, b) { return (b.count - a.count) || ((b.lastAsked || 0) - (a.lastAsked || 0)); })
            .slice(0, n || 12);
    };

    /** 저장 시 호출 — 전역 풀을 Drive 프로젝트 JSON에 담아 팀 동기화에 활용. */
    window._ganttQaGetFreqForSave = function(projectKey) {
        _qaFreqEnsureMerged();
        return _qaFreqStore()['_global'] || [];
    };

    /**
     * 프로젝트 로드 시 호출 — Drive에서 받아온 질문 빈도를 이 브라우저의 기록과 병합.
     * norm(정규화된 질문 문구) 기준 union — 같은 질문이면 더 큰 count를 채택(정확한 팀 전체 합산은
     * 아니지만, 여러 사람이 각자 다른 브라우저에서 쌓은 기록이 저장될 때마다 한 값으로 수렴하므로
     * "이 질문을 여러 사람이 반복해서 물었다"는 신호로는 충분하다 — 정밀 집계가 필요한 데이터가 아님).
     */
    window._ganttQaMergeFreqFromDrive = function(driveEntries, projectKey) {
        if (!driveEntries || !driveEntries.length) return;
        const key = '_global'; // 프로젝트 무관하게 전역 풀로 병합
        _qaFreqEnsureMerged();
        const store = _qaFreqStore();
        const local = store[key] || [];
        // 🐛 [2026-09-23] 예전엔 norm(문구 완전일치)으로 합쳐서, 팀원끼리 자재번호만 다른 같은
        //    질문이 서로 별개 항목으로 섞였다 — 이제 패턴 키 기준으로 합친다(기록 쪽과 동일 기준).
        const byPat = {};
        local.forEach(function(e) { const p = _qaFreqPatOf(e); if (p) byPat[p] = e; });
        driveEntries.forEach(function(e) {
            if (!e || !(e.sample || e.norm)) return;
            const p = _qaFreqPatOf(e) || window._ganttQaPatternKey(e.norm || '');
            if (!p) return;
            const existing = byPat[p];
            if (!existing || (e.count || 1) > (existing.count || 1)) {
                byPat[p] = { pat: p, norm: e.norm || window._ganttQaNormalizeQ(e.sample || ''), sample: e.sample || e.norm,
                             count: Math.max(e.count || 1, existing ? (existing.count || 1) : 0),
                             lastAsked: Math.max(e.lastAsked || 0, existing ? (existing.lastAsked || 0) : 0) };
            }
        });
        let merged = Object.values(byPat).sort(function(a, b) { return (b.lastAsked || 0) - (a.lastAsked || 0); });
        if (merged.length > _QA_FREQ_MAX) merged = merged.slice(0, _QA_FREQ_MAX);
        store[key] = merged;
        _qaFreqSaveStore(store);
    };

    // 💡 [2026-09-12 신규] "자주 묻는 질문" 원본은 문구가 토씨 하나만 달라도 별개 항목으로 쌓인다
    //    (_ganttQaNormalizeQ가 조사/어미까지는 안 지움) — 그대로 다 보여주면 "지연된 업무 있어?"/
    //    "지연된 업무가 있어?"가 각각 count=1인 채 따로 떠서 정작 "여러 사람이 자주 묻는 질문"이
    //    거의 안 뜬다. AI로 의미상 같은 질문을 묶어서 대표 문구 + 합산 횟수로 보여준다.
    //    비용/속도 때문에 매번 부르지 않고, 원본 구성(문구+횟수)이 실제로 바뀌었을 때만 새로 호출해
    //    캐시하고, 그 전까지는 캐시(또는 원본 그대로)를 즉시 보여준다 — 화면이 AI 응답을 기다리며
    //    멈추는 일은 없음.
    const _QA_CLUSTER_CACHE_KEY = 'gantt_qa_cluster_cache_v1';
    const _QA_CLUSTER_MIN_RAW   = 2; // 2개부터 AI 묶기 시도 — 전역 풀에서는 빨리 채워짐

    function _qaClusterCacheStore() {
        try { return JSON.parse(localStorage.getItem(_QA_CLUSTER_CACHE_KEY)) || {}; } catch (e) { return {}; }
    }
    function _qaClusterCacheSave(store) {
        try { localStorage.setItem(_QA_CLUSTER_CACHE_KEY, JSON.stringify(store)); } catch (e) {}
    }
    // 원본 목록의 "서명"(캐시 무효화 판단용).
    // 🐛🐛 [2026-09-22 실사용 버그수정] 예전엔 "문구+횟수" 전부로 서명을 만들어서, 질문을 하나 할 때마다
    //    (_ganttQaRecordQuestionFreq가 count를 올리므로) 서명이 매번 바뀌었고 → 바로 뒤의
    //    _ganttQaPopulateFreqSelect가 백그라운드 AI 묶기 호출을 매번 쏴서, AI 문답 질문 1개 = AI 호출 2회
    //    (묶기 + 답변)였다. 무료 등급 "하루 20회"를 질문 10개 만에 태우던 원인 중 하나. 이제 서명은
    //    "2회 이상(=자주) 질문이 된 문구 집합" + 원본 10개 단위 증가분만 반영하고, 아래
    //    _QA_CLUSTER_MIN_INTERVAL_MS(하루)에 한 번까지만 새로 묶는다(실패해도 시도 시각을 남김).
    function _qaRawSignature(list) {
        // 모든 항목 포함(횟수 제한 없음) — 최근 추가 여부도 반영해 AI 클러스터 캐시 무효화
        return list.map(function(x) { return x.norm; }).sort().join('|') +
            '#' + Math.floor(list.length / 10);
    }
    const _QA_CLUSTER_MIN_INTERVAL_MS = 24 * 60 * 60 * 1000;

    /**
     * 빈 채팅창에 보여줄 "자주 묻는 질문" 목록 — AI로 묶은 결과가 있으면 그걸, 없으면(원본이 적거나
     * AI 키가 없거나 아직 클러스터링 전이면) 기존 방식("2번 이상"만 필터링한 원본)을 즉시 반환한다.
     * 캐시가 낡았으면 뒤에서 조용히 AI를 불러 캐시를 새로 채우고, 끝나면 onUpdated(clusters)로 알린다
     * (호출부에서 그 시점에도 채팅이 여전히 비어있으면 다시 그려서 자연스럽게 갱신).
     */
    window._ganttQaGetDisplayQuestions = function(n, projectKey, onUpdated) {
        const key = _qaFreqKey(projectKey);
        const raw = (_qaFreqStore()['_global'] || []).slice().sort(function(a, b) { return (b.count || 1) - (a.count || 1); });
        const fallback = function() { return raw.slice(0, n || 12); }; // 횟수 제한 없음, 더 많이 표시
        if (raw.length < _QA_CLUSTER_MIN_RAW) return fallback();

        const apiKey = window.getActiveAiKey && window.getActiveAiKey();
        if (!apiKey) return fallback(); // AI 키 없으면 클러스터링 불가 — 기존 방식 그대로

        const sig = _qaRawSignature(raw);
        const cached = _qaClusterCacheStore()[key];
        const lastTry = cached ? (cached.tryAt || cached.ts || 0) : 0;
        if ((!cached || cached.sig !== sig) && Date.now() - lastTry >= _QA_CLUSTER_MIN_INTERVAL_MS) {
            window._ganttQaRefreshClusterCache(key, raw, sig, onUpdated); // fire-and-forget
        }
        if (!(cached && cached.clusters && cached.clusters.length)) return fallback();

        // 🐛🐛 [2026-09-23 실사용 버그수정] "자주 쓰는 질문이 저장이 안 된다"는 제보의 진짜 원인.
        //    예전엔 여기서 **캐시(AI 묶음)만** 반환했는데, 캐시 갱신은 위 조건대로 하루에 한 번
        //    (_QA_CLUSTER_MIN_INTERVAL_MS)만 시도한다 — 게다가 AI 호출이 할당량 등으로 실패해도
        //    `tryAt`을 남겨서 또 하루를 기다린다. 그래서 새로 "2회 이상" 질문이 생겨도 최대 하루
        //    동안 드롭다운이 전혀 안 변했고, 사용자 눈엔 기록 자체가 안 되는 것처럼 보였다
        //    (실제로는 localStorage엔 정상 적립되고 Drive에도 올라가고 있었음).
        //    이제 캐시를 우선 보여주되, **캐시에 아직 없는 새 빈발 질문을 뒤에 합쳐서** 즉시
        //    보이게 한다 — AI 호출 빈도(하루 1회)는 그대로 유지하면서 표시만 최신화한다.
        const _clusters = cached.clusters.slice();
        const _isCovered = function(item) {
            return _clusters.some(function(c) {
                return window._ganttQaQuestionSimilarity(c.sample, item.sample) >= 0.75;
            });
        };
        // [2026-10-02] count >= 2 조건 제거 — AI 캐시 경로에서만 새 질문이 차단되던 버그 수정.
        //   "무조건 저장" 방식: 1회 사용만 해도 클러스터에 없으면 extras로 즉시 표시.
        const _extras = raw.filter(function(x) { return !_isCovered(x); });
        return _clusters.concat(_extras).slice(0, n || 12);
    };

    window._ganttQaClusterInFlight = null; // 같은 서명으로 중복 호출 방지용
    window._ganttQaRefreshClusterCache = async function(key, raw, sig, onUpdated) {
        if (window._ganttQaClusterInFlight === sig) return;
        window._ganttQaClusterInFlight = sig;
        try {
            // 시도 시각을 먼저 남긴다 — 할당량 초과 등으로 실패해도 하루 동안은 다시 시도하지 않도록
            const _pre = _qaClusterCacheStore();
            _pre[key] = Object.assign({}, _pre[key] || {}, { tryAt: Date.now() });
            _qaClusterCacheSave(_pre);
            const apiKey = window.getActiveAiKey();
            const listText = raw.slice(0, 60).map(function(x, i) { return (i + 1) + '. "' + x.sample + '" (x' + (x.count || 1) + ')'; }).join('\n');
            const prompt = '다음은 어떤 회사 프로젝트 Gantt 챗봇에 실제로 입력된 사용자 질문 목록이다. 괄호 안 숫자는 그 문구가 입력된 횟수다.\n\n' +
                listText +
                '\n\n의미가 사실상 같은 질문(표현·조사·어미만 다름, 예: "지연된 업무 있어?"와 "지연된 업무가 있어?")끼리 묶어서, ' +
                '그룹마다 가장 자연스러운 대표 문구 하나와 그 그룹에 속한 항목들의 횟수 합계를 계산하라. ' +
                '완전히 다른 질문끼리는 절대 묶지 말 것. 합산 횟수 내림차순으로 최대 6개 그룹만, 다른 설명 없이 JSON 배열로만 응답하라:\n' +
                '[{"sample":"대표 질문 문구","count":합산횟수}, ...]';
            const result = await window.callAiBackend(apiKey, prompt, { isCancelled: function() { return false; }, maxRetryPerModel: 1, feature: 'AI 문답 - 자주 묻는 질문 묶기' });
            if (!result || !result.ok) { console.warn('[AI문답 질문 클러스터링] 실패:', result && result.error); return; }
            const text = (result.data && result.data.result && result.data.result.candidates && result.data.result.candidates[0] &&
                result.data.result.candidates[0].content && result.data.result.candidates[0].content.parts &&
                result.data.result.candidates[0].content.parts[0].text) || '';
            const m = text.match(/\[[\s\S]*\]/);
            if (!m) { console.warn('[AI문답 질문 클러스터링] JSON 배열을 찾지 못함:', text.slice(0, 200)); return; }
            let clusters = JSON.parse(m[0]);
            if (!Array.isArray(clusters)) return;
            clusters = clusters.filter(function(c) { return c && c.sample; })
                .map(function(c) { return { sample: String(c.sample).slice(0, 120), count: Number(c.count) || 1 }; })
                .sort(function(a, b) { return b.count - a.count; })
                .slice(0, 6);
            const store = _qaClusterCacheStore();
            store[key] = { sig: sig, clusters: clusters, ts: Date.now(), tryAt: Date.now() };
            _qaClusterCacheSave(store);
            console.info('[AI문답 질문 클러스터링] 갱신 완료:', key, clusters.length + '개 그룹');
            if (onUpdated) onUpdated(clusters);
        } catch (e) {
            console.warn('[AI문답 질문 클러스터링] 오류:', e.message);
        } finally {
            if (window._ganttQaClusterInFlight === sig) window._ganttQaClusterInFlight = null;
        }
    };

    // 🗑️ [2026-09-28 신규] 자주 쓰는 질문 개별 삭제 — 실패/불필요한 항목 제거
    window._ganttQaLastFreqSelected = null;
    window._ganttQaDeleteFreqQuestion = function(sample) {
        if (!sample) return;
        try {
            var store = JSON.parse(localStorage.getItem('gantt_qa_question_freq_v2') || '{}');
            if (store['_global']) {
                var before = store['_global'].length;
                store['_global'] = store['_global'].filter(function(item) { return item.sample !== sample; });
                localStorage.setItem('gantt_qa_question_freq_v2', JSON.stringify(store));
                var after = store['_global'].length;
                if (before !== after) console.info('[자주 쓰는 질문] 삭제:', sample);
            }
        } catch (e) {
            console.warn('[자주 쓰는 질문] 삭제 실패:', e && e.message);
        }
        window._ganttQaLastFreqSelected = null;
        var delBtn = document.getElementById('gantt-qa-freq-del-btn');
        if (delBtn) delBtn.style.display = 'none';
        if (window._ganttQaPopulateFreqSelect) window._ganttQaPopulateFreqSelect();
    };

    // 💡 [2026-09-12 신규] 헤더에 항상 떠 있는 "자주 쓰는 질문" 드롭다운(#gantt-qa-freq-select) 채우기.
    //    대화 중에도(비어있지 않아도) 계속 갱신 가능하도록 _renderGanttQaMessages와 분리했다 —
    //    "한 번 대화하면 안 나오네" 실사용 피드백 반영. 실제 기록이 없으면(신규 프로젝트 등) 예전
    //    "예시 질문"과 같은 문구를 그대로 보여주되, 라벨은 항상 "자주 쓰는 질문"으로 통일한다.
    window._ganttQaPopulateFreqSelect = function(projectKey) {
        _qaInjectSapSeeds(); // 첫 호출 시 1회만 SAP 예시 시드 주입 (이미 했으면 즉시 반환)
        const sel = document.getElementById('gantt-qa-freq-select');
        if (!sel) return;
        // 드롭다운이 갱신되면 삭제 버튼 숨김 (선택 상태가 리셋됐으므로)
        const _delBtn = document.getElementById('gantt-qa-freq-del-btn');
        if (_delBtn) _delBtn.style.display = 'none';
        const _fqEn = window._currentLang === 'en';
        const top = window._ganttQaGetDisplayQuestions
            ? window._ganttQaGetDisplayQuestions(12, projectKey, function() { window._ganttQaPopulateFreqSelect(projectKey); })
            : (window._ganttQaGetTopQuestions ? window._ganttQaGetTopQuestions(12, projectKey) : []);
        const examples = _fqEn
            ? [
                'Any delayed tasks?',
                "What's the current SAP screen status?",
                'Dump the current SAP screen',
                'Dump the open Windows dialogs',
                'Check MMBE for stock of material 100-001',
                'Look up purchase order 4500001234 in ME23N',
                'Query MB51 for material movement history',
                "What's this project's annual demand volume?",
                'Who is in charge of mechanical design?',
              ]
            : [
                '지연된 업무가 있어?',
                '현재 SAP 화면 상태 알려줘',
                'SAP 화면 덤프해줘',
                '윈도우 화면 덤프해줘',
                'MMBE에서 자재 100-001 재고 현황 봐줘',
                'ME23N에서 구매오더 4500001234 상태 확인해줘',
                'MB51로 자재 100-001 입출고 이력 조회해줘',
                'MIGO 화면 열어서 구매오더 입고 처리해줘',
                'ME2M에서 미납 구매오더 목록 조회해줘',
                'CJ03에서 프로젝트 G26-001 공정 현황 봐줘',
                'CS03에서 자재 100-001 BOM 보여줘',
                'MD04로 자재 100-001 MRP 결과 확인해줘',
                '이 프로젝트 연간 수요량이 얼마야?',
                '기구 담당자가 누구야?',
              ];
        // 📚 [2026-10-22 사용자 요청] 분류별 레퍼런스 질문을 **항상** 함께 보여준다.
        //    예전엔 빈도 상위 12개만 떴고, 하나도 없을 때만 하드코딩 예시 목록으로 떨어졌다 —
        //    그래서 "앱이 무엇을 할 수 있는지"를 드롭다운으로는 알 수 없었다(안 물어본 기능은
        //    영영 안 뜬다). 이제 위에 실제 쌓인 질문, 아래에 분류 그룹을 optgroup 으로 깐다.
        const placeholderHtml = `<option value="">${_fqEn ? '(select a question)' : '(질문 선택하기)'}</option>`;
        const opt = function(t) { return `<option value="${escapeHtml(t)}">${escapeHtml(t)}</option>`; };
        const groupHtml = function(label, items) {
            if (!items.length) return '';
            return `<optgroup label="${escapeHtml(label)}">` + items.map(opt).join('') + '</optgroup>';
        };

        let html = placeholderHtml;
        // ① 실제로 쌓인 질문 — 빈도순 상위 8개. 시드(count 1)보다 실제 질문이 먼저 온다
        //    (정렬이 count 내림차순 → lastAsked 내림차순이라 동점이면 최근 것이 이긴다).
        const used = top.slice(0, 8).map(function(t) { return t.sample; }).filter(Boolean);
        html += groupHtml(_fqEn ? '💡 Frequently asked' : '💡 자주 쓰는 질문', used);
        // ② 분류별 레퍼런스 — 무엇을 물을 수 있는지 보여주는 목록
        const usedSet = {}; used.forEach(function(t) { usedSet[t] = 1; });
        (window._qaRefGroups ? window._qaRefGroups() : []).forEach(function(g) {
            html += groupHtml(g.label, g.items.filter(function(t) { return !usedSet[t]; }));
        });
        // 레퍼런스가 통째로 비는 상황(카탈로그 로드 실패)에서만 옛 예시 목록으로 떨어진다
        if (html === placeholderHtml) html += examples.map(opt).join('');
        sel.innerHTML = html;
    };

    // 🎙️ [2026-09-08 수정] "음성문답" 버튼 — 한 번 말하면 풀리던 것을 "모드"로 바꿔 고정시킴.
    //    한 번 켜면(음성문답 모드 ON) 질문 → 자동전송 → 답변 수신까지 끝난 뒤 알아서 다시 듣기를
    //    시작해서, 사용자가 "글자문답"을 눌러 직접 끄기 전까지는 계속 음성으로 주고받을 수 있다.
    //    🐛 [2026-09-09 버그수정] 이 "계속 듣기" 방식이 모바일(특히 안드로이드)에서 문제였다 — rec.
    //    continuous=false라 잠깐이라도 조용하면(사용자가 아직 말을 안 했어도) onend가 발생하고, 그때마다
    //    아래 _ganttQaStartListening의 재시작 루프가 다시 rec.start()를 부른다. 그런데 안드로이드의
    //    SpeechRecognition은 start()/stop() 시점마다 브라우저/OS가 자체적으로 "띵" 알림음을 재생하는데
    //    (우리 코드가 만드는 소리가 아니라 안드로이드 SpeechRecognizer 서비스가 내는 네이티브 소리라
    //    Web Speech API에 볼륨 조절 파라미터 자체가 없음 — 미디어 볼륨을 낮춰도 안 줄어드는 게 바로
    //    이 때문이다), 이 재시작 루프가 사용자가 아무 말도 안 하는 동안에도 무음 타임아웃마다 계속
    //    돌면서 "띵동띵동"이 반복 재생되는 것으로 제보됨. 데스크톱은 이런 시끄러운 알림음이 없어
    //    "계속 듣기"가 원래 의도대로 편리하지만, 모바일에서는 한 번 듣고(말을 하든 못 하든) 자동으로
    //    "글자문답"으로 풀리게 원래 방식으로 되돌린다(_ganttQaStartListening의 onend 참고) — 재시작
    //    루프 자체가 없어지므로 반복 재생 문제가 사라진다(알림음 자체의 존재/음량은 안드로이드
    //    OS·브라우저 영역이라 이 앱에서 조절할 방법이 없음).
    window._ganttQaIsMobile = /android|iphone|ipad|ipod/i.test(navigator.userAgent);
    window._ganttQaVoiceMode = false;

    // 📏 [2026-11-04, 사용자 제보 "잡음/타이밍 맞추기 어려움"] 아래 _mic-btn2_ 버튼은 이제 클릭 토글이
    //    아니라 누르고 있는 동안만 듣는 PTT(Push-To-Talk, _ganttQaPttDown/_ganttQaPttUp 참고) — 이
    //    함수는 그 버튼이 지금 듣고 있는지(_ganttQaPttActive)를 표시한다. 타이핑으로 "음성문답 모드
    //    켜줘"를 친 경우에 쓰는 옛 연속모드(_ganttQaVoiceMode)도 같은 버튼을 같이 쓰므로 둘 다 본다.
    window._ganttQaUpdateMicBtn = function() {
        const _mEn = window._currentLang === 'en';
        const on = window._ganttQaVoiceMode || window._ganttQaPttActive;
        ['gantt-qa-mic-btn2'].forEach(function(id) {
            const btn = document.getElementById(id);
            if (!btn) return;
            const isBottom = id === 'gantt-qa-mic-btn2';
            // 💡 [2026-10-28, 버튼 폭 절반 축소에 맞춤] 라벨을 "음성문답"/"글자문답" → "음성"/"글자"로
            //    줄임(오른쪽에 뮤트 버튼이 나란히 들어와 폭이 절반으로 줄었음, 아이콘으로 문맥 보충).
            // 💡 [2026-11-04, 사용자 제보 "듣는 글자는 지워줘"] PTT로 누르고 있는 동안은 글자 없이
            //    🔴 아이콘만 — 누르는 즉시 배경색(#c9ecd3)도 같이 바뀌어서 글자가 없어도 듣는 중임을
            //    알 수 있다.
            btn.innerHTML = on ? (isBottom ? '🔴' : (_mEn ? '⌨️ Text' : '⌨️ 글자문답'))
                               : (isBottom ? (_mEn ? 'Voice' : '음성') : (_mEn ? '🎙️ Voice' : '🎙️ 음성문답'));
            btn.style.background = on ? 'var(--modal-hdr-line)' : 'var(--modal-hdr-bg)';   // 🎨 2026-11-30 팔레트(전엔 초록 고정)
            btn.style.color = 'var(--modal-hdr-text)';
            btn.title = isBottom
                ? (_mEn ? 'Hold to talk — speak while pressing, release to send' : '누르고 있는 동안 말하고, 손을 떼면 바로 전송됩니다')
                : (on
                    ? (_mEn ? 'Voice Q&A is ON — click to switch back to typing' : '음성문답 모드 켜짐 — 클릭하면 글자로 묻는 방식으로 돌아갑니다')
                    : (_mEn ? 'Turn on voice Q&A — speak your question, hear the answer' : '음성문답 모드 켜기 — 말로 묻고 답도 음성으로 들을 수 있습니다'));
        });
    };

    // 실제로 한 번 듣기를 시작하는 내부 함수 — 음성문답 모드가 켜져있는 동안 질문 하나가 끝날 때마다
    //    (전송 + 답변까지 기다린 뒤) 스스로 다시 호출되어 "계속 듣는" 것처럼 동작한다.
    window._ganttQaStartListening = function() {
        if (!window._ganttQaVoiceMode) return;
        const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
        if (!SR) {
            alert(window._currentLang === 'en'
                ? '⚠️ This browser does not support voice input. Please use Chrome or Edge.'
                : '⚠️ 이 브라우저는 음성 인식을 지원하지 않습니다. Chrome이나 Edge를 사용해주세요.');
            window._ganttQaVoiceMode = false;
            window._ganttQaUpdateMicBtn();
            return;
        }
        const rec = new SR();
        rec.lang = window._currentLang === 'en' ? 'en-US' : 'ko-KR';
        rec.interimResults = true;
        // 🐛 [2026-09-09 버그수정] "몇 초 후 바로 분석이 시작돼서 말을 다 못 끝냈는데 잘림" 제보 —
        //    continuous=false에서는 브라우저 자체 VAD(음성감지)가 짧은 침묵만 감지해도 곧바로 마이크를
        //    끊어버려서(onend 발생), 그 시점 이후엔 뒤에 한 말이 아예 녹음조차 안 된다. continuous=true로
        //    바꿔서 마이크 자체는 끊기지 않고 계속 듣게 하고, "언제를 진짜 끝으로 볼지"는 아래 자체
        //    침묵 타이머(_ganttQaSilenceTimeout)로 직접 통제한다 — 말하는 동안엔(onresult) 계속 타이머를
        //    늘려서 절대 안 끊기고, 실제로 잠깐 멈추면(NO_SPEECH_MS/PAUSE_MS) 그때 rec.stop()을 호출해
        //    마무리한다.
        rec.continuous = true;
        rec.maxAlternatives = 1;
        let finalTranscript = '';
        // 🐛 [2026-09-18 버그수정] "음성으로 명령 내리면 단어를 반복해서 받아쓴다" 제보 — 바로 위
        //    2026-09-09 수정(continuous=true 전환)의 부작용이었다. continuous=false일 때는 발화
        //    1건당 결과가 딱 한 번씩만 오니 e.resultIndex부터 finalTranscript에 그냥 이어붙여도(+=)
        //    안전했는데, continuous=true에서는(특히 모바일 Chrome/Android SpeechRecognition
        //    구현체에서 흔히 보고되는 결함) 이미 isFinal로 확정된 구간을 e.resultIndex가 다시
        //    가리키며 재전송하는 경우가 있다 — 그때마다 이미 붙어있는 문장 뒤에 같은 단어를 또
        //    이어붙이니 "단어 반복" 증상이 된다. 수정: 문자열을 계속 이어붙이는(+=) 방식 대신,
        //    결과 인덱스별로 슬롯을 두고(finalSegments[i]) 매번 "그 자리 값을 덮어쓰는" 방식으로
        //    바꿨다 — 같은 인덱스가 몇 번을 다시 와도 그 자리 텍스트만 갱신될 뿐 누적되지 않는다
        //    (엔진이 resultIndex를 올바르게 매번 새 구간으로만 보내주는 정상 케이스에서도 결과는
        //    동일하므로 회귀 없음).
        let finalSegments = [];
        let _silenceTimer = null;
        const NO_SPEECH_MS = 8000; // 마이크를 켠 뒤 이 시간 안에 말을 시작 안 하면 포기하고 종료
        const PAUSE_MS = 3000;     // 한 번이라도 말한 뒤, 이만큼 조용해지면 "다 말했다"로 보고 종료
        const _armSilenceTimeout = function(ms) {
            if (_silenceTimer) clearTimeout(_silenceTimer);
            _silenceTimer = setTimeout(function() { try { rec.stop(); } catch (e) {} }, ms);
        };
        rec.onstart = function() { _armSilenceTimeout(NO_SPEECH_MS); };

        rec.onresult = function(e) {
            let interim = '';
            // 💡 위 주석 참고 — resultIndex부터가 아니라 매번 e.results 전체를 인덱스 기준으로
            //    다시 훑는다(누적 아님, 매번 최신 상태로 재구성). interim은 이벤트마다 새로 계산되니
            //    원래도 중복 위험이 없었고, final만 슬롯 덮어쓰기로 바꾸면 충분하다.
            for (let i = 0; i < e.results.length; i++) {
                const t = e.results[i][0].transcript;
                if (e.results[i].isFinal) finalSegments[i] = t;
                else interim += t;
            }
            finalTranscript = finalSegments.join('');
            const input = document.getElementById('gantt-qa-input');
            if (input) input.value = finalTranscript + interim;
            _armSilenceTimeout(PAUSE_MS); // 말이 들어올 때마다 타이머 리셋 — 계속 말하는 동안은 절대 안 끊김
        };
        rec.onerror = function(e) {
            // 🔒 마이크 권한 거부/마이크 없음처럼 재시도해도 절대 해결 안 되는 오류는 무한 재시도 루프로
            //    빠지지 않도록 음성문답 모드 자체를 끄고 한 번만 안내한다(그 외 no-speech/aborted 같은
            //    일시적 오류는 조용히 넘어가고 아래 onend에서 계속 듣기를 이어간다).
            if (e.error === 'not-allowed' || e.error === 'service-not-allowed' || e.error === 'audio-capture') {
                window._ganttQaVoiceMode = false;
                window._ganttQaUpdateMicBtn();
                alert(window._currentLang === 'en'
                    ? '⚠️ Microphone access was denied (or no microphone found). Voice Q&A has been turned off.'
                    : '⚠️ 마이크 권한이 거부되었거나 마이크를 찾을 수 없습니다. 음성문답 모드를 껐습니다.');
            } else if (e.error !== 'aborted' && e.error !== 'no-speech' && window.showToast) {
                window.showToast((window._currentLang === 'en' ? '🎤 Voice recognition error: ' : '🎤 음성 인식 오류: ') + e.error, 'error');
            }
        };
        rec.onend = async function() {
            if (_silenceTimer) { clearTimeout(_silenceTimer); _silenceTimer = null; } // 이미 끝났으니 남은 타이머 정리
            const input = document.getElementById('gantt-qa-input');
            if (finalTranscript.trim() && input) {
                input.value = finalTranscript.trim();
                await window.sendGanttQaMessage(); // 텍스트 답변까지 다 받은 뒤 진행
                await window._ganttQaWaitForSpeechEnd(); // 🐛 그 답을 스피커로 다 읽어줄 때까지 기다렸다가 다시 들어야 AI 목소리를 되받아 인식하지 않음
            }
            // 📱 [2026-09-09 버그수정] 모바일에서는 계속 재시작하지 않고(위 _ganttQaIsMobile 선언부 주석
            //    참고) 한 번 듣고(말을 했든 못 했든) 바로 "글자문답"으로 자동 복귀 — 반복 재시작으로
            //    인한 "띵동띵동" 무한 루프 자체를 없앤다.
            if (window._ganttQaIsMobile) {
                if (window._ganttQaVoiceMode) { window._ganttQaVoiceMode = false; window._ganttQaUpdateMicBtn(); }
                return;
            }
            // 그 사이 사용자가 "글자문답"을 눌러 모드를 껐으면 다시 듣지 않고 조용히 종료
            if (window._ganttQaVoiceMode) {
                setTimeout(function() { if (window._ganttQaVoiceMode) window._ganttQaStartListening(); }, 400);
            }
        };

        window._ganttQaRecognition = rec;
        try {
            rec.start();
        } catch (e) {
            // 이미 다른 인식이 돌고 있거나 마이크 오류 — 모드가 계속 켜져있으면 잠시 뒤 재시도
            if (window._ganttQaVoiceMode) setTimeout(function() { if (window._ganttQaVoiceMode) window._ganttQaStartListening(); }, 800);
        }
    };

    // "음성문답"/"글자문답" 버튼 클릭 — 모드 전체를 켜고 끄는 토글(순간 녹음 on/off가 아님)
    window._ganttQaToggleMic = function() {
        if (window._ganttQaVoiceMode) {
            window._ganttQaVoiceMode = false;
            if (window._ganttQaRecognition) {
                try { window._ganttQaRecognition.onend = null; window._ganttQaRecognition.stop(); } catch (e) {}
            }
            window._ganttQaUpdateMicBtn();
        } else {
            const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
            if (!SR) {
                alert(window._currentLang === 'en'
                    ? '⚠️ This browser does not support voice input. Please use Chrome or Edge.'
                    : '⚠️ 이 브라우저는 음성 인식을 지원하지 않습니다. Chrome이나 Edge를 사용해주세요.');
                return;
            }
            window._ganttQaVoiceMode = true;
            window._ganttQaUpdateMicBtn();
            window._ganttQaStartListening();
        }
    };

    // 🎙️ [2026-11-04, 사용자 제보 "음성 버튼 누르면 잡음/타이밍 맞추기 어려움"] 위 토글+연속듣기
    //    방식(_ganttQaToggleMic/_ganttQaStartListening, 침묵 3초로 "다 말했다"를 추측)은 주변 소음이나
    //    "언제 끝났다고 볼지" 타이밍이 어긋나는 문제가 있었다. 음성 버튼(gantt-qa-mic-btn2)은 이제
    //    "누르고 있는 동안만 듣는" PTT(Push-To-Talk)로 바뀐다 — 종료 시점을 침묵 타이머가 아니라
    //    사람이 손을 떼는 순간으로 직접 정하므로, 그 추측 자체가 필요 없어진다. 타이핑으로 "음성문답
    //    모드 켜줘"라고 치는 옛 연속모드 경로(_ganttQaToggleMic)는 그대로 남겨둔다(건드리지 않음).
    //    포인터 이벤트(마우스+터치 통합)로 한 벌만 구현 — setPointerCapture로 버튼 밖에서 손을 떼도
    //    놓치지 않는다.
    window._ganttQaPttRecognition = null;
    window._ganttQaPttActive = false;

    window._ganttQaPttDown = function(e) {
        if (window._ganttQaPttActive || window._ganttQaVoiceMode) return; // 이미 듣는 중이면 무시
        const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
        if (!SR) {
            alert(window._currentLang === 'en'
                ? '⚠️ This browser does not support voice input. Please use Chrome or Edge.'
                : '⚠️ 이 브라우저는 음성 인식을 지원하지 않습니다. Chrome이나 Edge를 사용해주세요.');
            return;
        }
        if (e) {
            e.preventDefault(); // 길게 누를 때 모바일 콘텍스트 메뉴/스크롤 방지
            try { e.target.setPointerCapture(e.pointerId); } catch (_e) {}
        }
        window._ganttQaPttActive = true;
        window._ganttQaUpdateMicBtn();

        const rec = new SR();
        rec.lang = window._currentLang === 'en' ? 'en-US' : 'ko-KR';
        rec.interimResults = true;
        rec.continuous = true; // 손을 떼기 전엔 끊지 않는다 — 종료는 침묵 타이머가 아니라 _ganttQaPttUp이 정함
        rec.maxAlternatives = 1;
        let finalSegments = [];
        rec.onresult = function(ev) {
            let interim = '';
            for (let i = 0; i < ev.results.length; i++) {
                const t = ev.results[i][0].transcript;
                if (ev.results[i].isFinal) finalSegments[i] = t;
                else interim += t;
            }
            const input = document.getElementById('gantt-qa-input');
            if (input) input.value = finalSegments.join('') + interim;
        };
        rec.onerror = function(ev) {
            // 🐛 [2026-11-04] 권한 거부 등 치명적 오류는 브라우저에 따라 onend가 뒤이어 안 올 수도
            //    있다 — active를 여기서도 꺼 두지 않으면 버튼이 "듣는 중"에 영구히 멈춘다(onend에서
            //    또 꺼도 중복 실행은 무해하다, finalTranscript가 비어 있어 전송도 안 됨).
            if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed' || ev.error === 'audio-capture') {
                window._ganttQaPttActive = false;
                window._ganttQaUpdateMicBtn();
                alert(window._currentLang === 'en'
                    ? '⚠️ Microphone access was denied (or no microphone found).'
                    : '⚠️ 마이크 권한이 거부되었거나 마이크를 찾을 수 없습니다.');
            } else if (ev.error !== 'aborted' && ev.error !== 'no-speech' && window.showToast) {
                window.showToast((window._currentLang === 'en' ? '🎤 Voice recognition error: ' : '🎤 음성 인식 오류: ') + ev.error, 'error');
            }
        };
        rec.onend = async function() {
            window._ganttQaPttActive = false;
            window._ganttQaUpdateMicBtn();
            const input = document.getElementById('gantt-qa-input');
            const finalTranscript = finalSegments.join('').trim();
            if (finalTranscript && input) {
                input.value = finalTranscript;
                await window.sendGanttQaMessage();
            }
        };
        window._ganttQaPttRecognition = rec;
        try { rec.start(); } catch (_e) { window._ganttQaPttActive = false; window._ganttQaUpdateMicBtn(); }
    };

    window._ganttQaPttUp = function(e) {
        if (e) { try { e.target.releasePointerCapture(e.pointerId); } catch (_e) {} }
        if (window._ganttQaPttRecognition) {
            try { window._ganttQaPttRecognition.stop(); } catch (_e) {} // 남은 결과 처리 후 onend에서 전송
        }
    };

    // ✕ 닫기 — 모달을 닫을 때 켜져 있던 음성문답 모드/PTT 듣기/읽어주던 음성도 함께 정리
    window._ganttQaCloseModal = function() {
        if (window._ganttQaVoiceMode) {
            window._ganttQaVoiceMode = false;
            if (window._ganttQaRecognition) { try { window._ganttQaRecognition.onend = null; window._ganttQaRecognition.stop(); } catch (e) {} }
        }
        if (window._ganttQaPttActive && window._ganttQaPttRecognition) {
            try { window._ganttQaPttRecognition.onend = null; window._ganttQaPttRecognition.stop(); } catch (e) {}
            window._ganttQaPttActive = false;
        }
        if (window.speechSynthesis) window.speechSynthesis.cancel();
        const modal = document.getElementById('gantt-qa-modal');
        if (modal) modal.style.display = 'none';
    };

    // 📱 [2026-09-08 신규] 모바일(특히 iOS Safari)에서 "질문하고 답을 받을 때 화면이 크게 확대되어
    //    보이고, 직접 손가락으로 다시 줄여야 하는" 불편 대응. 이 앱은 <meta viewport>가 이미
    //    "width=1200, initial-scale=0.35"로 축소돼 있는데(데스크톱 레이아웃을 모바일 화면에 맞춰
    //    통째로 줄여 보여주는 방식), 그 위에서 글자 크기가 작은 입력창(gantt-qa-input, 12.5px)에
    //    포커스하면 브라우저가 "글자를 읽을 수 있는 배율까지" 자동으로 확대한다 — 이미 0.35배로
    //    축소된 상태라 그 보정폭이 매우 커 보이고(예: 1.2배 이상), blur해도 iOS는 배율을 자동으로
    //    되돌려주지 않아 사용자가 직접 핀치줌으로 축소해야 했다.
    //    포커스하는 동안 최대 배율을 "정상(1:1) 배율" 근처로만 제한해서 과도한 확대를 막고, blur 시
    //    원래 배율 지시문을 재적용해 확대 상태가 남지 않게 한다(blur 직전에 이미 최대 배율로 눌려
    //    있던 걸 그대로 복원하는 것이라 다시 튀어오르지 않음). 대부분의 휴대폰(화면 폭 <600px)에서는
    //    아래 계산식이 항상 1.0으로 수렴해 딱 정상 배율까지만 확대되고, 화면이 넓은 태블릿에서는
    //    AI 문답 모달(--modal-w-md: 600px)이 화면을 채우는 정도까지 좀 더 여유 있게 허용한다.
    window._ganttQaGuardMobileZoom = function(el) {
        if (!el || el._zoomGuardAttached) return;
        el._zoomGuardAttached = true;
        const viewportMeta = document.querySelector('meta[name="viewport"]');
        if (!viewportMeta) return;
        const original = viewportMeta.getAttribute('content');
        const screenW = (window.screen && window.screen.width) || window.innerWidth || 400;
        const idealScale = Math.max(1, Math.min(3, screenW / 600)); // 600 = --modal-w-md, 휴대폰에선 사실상 항상 1.0
        el.addEventListener('focus', function() {
            viewportMeta.setAttribute('content', original + ', maximum-scale=' + idealScale.toFixed(2));
        });
        el.addEventListener('blur', function() {
            setTimeout(function() { viewportMeta.setAttribute('content', original); }, 300);
        });
    };

    // 💡 [2026-09-13 신규→버그수정] AI 문답 창 투명도 조절 — 헤더 슬라이더로 실시간 변경, localStorage에 저장.
    //    기본값은 100%(완전 불투명).
    //    🐛 [2026-09-13 버그수정 2] 원래 100% 미만일 때 backdrop-filter:blur(14px)를 같이 걸었는데(frosted
    //    glass 의도), 지난 세션까지는 투명도 슬라이더 자체가 드래그가 안 되는 버그(19-shared-modal-drag.js
    //    쪽 별도 수정 완료) 때문에 실사용자가 100% 미만 값을 낼 방법이 없어 이 blur 경로를 아무도 못 타고
    //    있었다 — 슬라이더 드래그를 고치고 나서야 비로소 "좁은 화면에서 뒤 내용을 살짝 보이게" 켜보면,
    //    ① 일부 환경에서 blur가 있는 상태로 알파 배경을 합성하는 게 아예 깨져 창 전체가 불투명한 흰색
    //    그대로 렌더링되고(맨 위 모듈 주석에 남아있던 "일부 환경에서 모달이 아예 안 보이는 렌더링 버그"와
    //    동일 계열), ② 설령 정상 렌더링되는 환경이어도 14px 블러는 뒤 텍스트를 알아볼 수 없을 만큼
    //    뭉개버려 "뒤에 뭐가 있는지 보려고" 만든 기능의 목적 자체를 무력화했다. blur를 완전히 제거하고
    //    순수 알파(rgba) 반투명만 쓰도록 변경 — 블러 없이 알파만 쓰면 렌더링도 안정적이고, 뒤 텍스트도
    //    (흐릿하지만) 실제로 식별 가능하게 비쳐 보인다.
    window._ganttQaSetBgAlpha = function(val) {  // val: 20~100 정수
        val = Math.max(20, Math.min(100, parseInt(val) || 100));
        const box = document.getElementById('gantt-qa-box');
        const drag = document.getElementById('gantt-qa-drag');
        if (!box) return;
        const a = val / 100;
        box.style.backdropFilter = '';
        box.style.webkitBackdropFilter = '';
        if (val >= 100) {
            box.style.background = '#ffffff';
            if (drag) drag.style.background = '#e7f3ff';
        } else {
            box.style.background = 'rgba(255,255,255,' + a + ')';
            if (drag) drag.style.background = 'rgba(231,243,255,' + Math.min(1, a + 0.1) + ')';
        }
        const lbl = document.getElementById('gantt-qa-opacity-label');
        if (lbl) lbl.textContent = val + '%';
        const sld = document.getElementById('gantt-qa-opacity-slider');
        if (sld && sld.value !== String(val)) sld.value = val;
        try { localStorage.setItem('gantt_qa_bg_alpha', val); } catch(e) {}
    };

    // 🛠 [2026-10-28] "🛠 도구" 드롭다운 토글 — 메인 헤더 window.toggleTopbarMenu(js/04e)와 같은 동작
    //    (클릭해서 열기, 바깥 클릭하면 닫기)이지만, 그 함수가 가진 #app-topbar 전역 z-index 부수효과를
    //    피하려고 이 모달 전용으로 따로 둔 작은 버전이다. 팝업이 하나뿐이라 popupId 매개변수 없이 고정.
    window._ganttQaToggleToolsMenu = function() {
        const popup = document.getElementById('gantt-qa-tools-popup');
        const btn = document.getElementById('gantt-qa-tools-btn');
        if (!popup || !btn) return;
        const willShow = popup.style.display !== 'block';
        popup.style.display = willShow ? 'block' : 'none';
        if (willShow) {
            const closeHandler = function(e) {
                if (!popup.contains(e.target) && e.target !== btn && !btn.contains(e.target)) {
                    popup.style.display = 'none';
                    document.removeEventListener('click', closeHandler, true);
                }
            };
            // 🐛 [2026-10-28] #gantt-qa-box에 onclick="event.stopPropagation()"이 걸려있어(모달 바깥
            //    클릭으로만 닫히게 하려는 기존 장치), 버블 단계로 document에 붙이면 모달 "안"의 다른
            //    곳(메시지 영역·입력창 등)을 클릭해도 document까지 전파가 안 돼 메뉴가 안 닫혔다 —
            //    캡처 단계(3번째 인자 true)는 버블 전에 먼저 실행되므로 이후의 stopPropagation()과
            //    무관하게 항상 먼저 걸린다.
            setTimeout(() => document.addEventListener('click', closeHandler, true), 0);
        }
    };
    window._ganttQaCloseToolsMenu = function() {
        const popup = document.getElementById('gantt-qa-tools-popup');
        if (popup) popup.style.display = 'none';
    };

    window.openGanttQaModal = function() {
        let modal = document.getElementById('gantt-qa-modal');
        if (!modal) {
            modal = document.createElement('div');
            modal.id = 'gantt-qa-modal';
            modal.style.cssText = 'display:none; position:fixed; inset:0; z-index:9150; pointer-events:none; background:none;';
            // 💡 [2026-09-07 신규] "질문 대상" UI는 이 모달이 처음 만들어질 때 딱 한 번만 그려지고, 이후엔
            //    toggleLang()이 id 기반으로 다시 패치해줘야 언어 전환 시에도 즉시 반영된다(04j-core-app-
            //    upload-utils-5.js의 toggleLang() 안 'gantt-qa-target-label'/'gantt-qa-desc' 참고).
            const _qEn = window._currentLang === 'en';
            // 🐛 [2026-09-13 버그수정] 이전 세션에서 backdrop-filter:blur(14px)를 하드코딩했더니
            //    일부 환경에서 모달이 아예 안 보이는 렌더링 버그 발생 → 기본값을 완전 불투명(#fff)으로
            //    복원하고, 투명도는 헤더 슬라이더로 사용자가 직접 조절하는 방식으로 변경.
            modal.innerHTML = `
            <div id="gantt-qa-box" onclick="event.stopPropagation()" ondragover="window._ganttQaHandleDragOver(event)" ondragleave="window._ganttQaHandleDragLeave(event)" ondrop="window._ganttQaHandleDrop(event)" style="pointer-events:all; position:fixed; background:#ffffff; border-radius:10px; width:var(--modal-w-md); max-width:92vw; max-height:80vh; display:flex; flex-direction:column; box-shadow:0 8px 32px rgba(0,0,0,0.22); top:50%; left:50%; transform:translate(-50%,-50%); resize:both; overflow:hidden; min-width:320px; min-height:380px;">
                <!-- 🛠/🪟 [2026-10-28, 사용자 요청 "원래 위치(모달 헤더)로 이동"] 도구 드롭다운과 투명도
                     슬라이더를 전용 둘째 줄로 뺐었는데, 사용자가 제목줄(여기)로 되돌려달라고 함 — 아래
                     "🛠 도구" 드롭다운(메인 헤더 📁 프로젝트/🤖 AI 도구 드롭다운과 같은 상호작용이지만,
                     window.toggleTopbarMenu의 #app-topbar z-index 부수효과를 피하려고 이 모달 전용
                     토글로 구현 — window._ganttQaToggleToolsMenu/_ganttQaCloseToolsMenu, 아래 정의)
                     자체는 그대로 두고 위치만 제목줄로 옮겼다. 🔇(음성 답변 끄기/켜기)는 여기 없음 —
                     성격이 같은 🎙️ 음성 버튼 옆(하단 72px 칸)에 그대로 둔다. -->
                <div id="gantt-qa-drag" style="padding:13px 18px; border-bottom:1px solid #a5c8f0; font-weight:bold; font-size:14px; background:#e7f3ff; border-radius:10px 10px 0 0; display:flex; justify-content:space-between; align-items:center; cursor:grab; color:#1971c2;">
                    <span>💬 <span id="gantt-qa-title">${window._bi('AI 문답', 'AI Q&A')}</span></span>
                    <div style="display:flex; gap:6px; align-items:center;">
                        <div style="position:relative; display:inline-block;">
                            <button id="gantt-qa-tools-btn" onclick="event.stopPropagation(); window._ganttQaToggleToolsMenu()" onmouseover="this.style.background='#cfe6fa';" onmouseout="this.style.background='#e8f4fd';" style="display:inline-flex; align-items:center; gap:3px; background:#e8f4fd; border:none; border-radius:6px; color:#1a4f7a; font-size:12px; font-weight:bold; cursor:pointer; padding:0 10px; height:28px; white-space:nowrap; transition:background .15s;">🛠 ${window._bi('도구', 'Tools')} <span style="font-size:9px;">▾</span></button>
                            <div id="gantt-qa-tools-popup" onclick="event.stopPropagation()" style="display:none; position:absolute; top:calc(100% + 4px); right:0; z-index:50; background:#fff; border:1px solid #ced4da; border-radius:8px; box-shadow:0 4px 12px rgba(0,0,0,0.15); padding:6px; min-width:210px;">
                                <button onclick="window.openSapLoginSettings && window.openSapLoginSettings(); window._ganttQaCloseToolsMenu();" onmouseover="this.style.background='#f1f3f5';" onmouseout="this.style.background='transparent';" style="display:block; width:100%; box-sizing:border-box; text-align:left; padding:7px 10px; margin:0; border-radius:4px; background:transparent; border:none; font-size:12.5px; color:#333; cursor:pointer; white-space:nowrap;">🔑 ${window._bi('로그인·저장소·알람 설정', 'Login, storage & alarm settings')}</button>
                                <button onclick="window.openGanttQaPromptModal(); window._ganttQaCloseToolsMenu();" onmouseover="this.style.background='#f1f3f5';" onmouseout="this.style.background='transparent';" style="display:block; width:100%; box-sizing:border-box; text-align:left; padding:7px 10px; margin:0; border-radius:4px; background:transparent; border:none; font-size:12.5px; color:#333; cursor:pointer; white-space:nowrap;">📝 ${window._bi('AI 문답 프롬프트 편집', 'Edit AI Q&A prompt')}</button>
                                <div style="border-top:1px solid #e9ecef; margin:4px 0;"></div>
                                <button onclick="window._issueOpenReport && window._issueOpenReport(); window._ganttQaCloseToolsMenu();" onmouseover="this.style.background='#f1f3f5';" onmouseout="this.style.background='transparent';" style="display:block; width:100%; box-sizing:border-box; text-align:left; padding:7px 10px; margin:0; border-radius:4px; background:transparent; border:none; font-size:12.5px; color:#333; cursor:pointer; white-space:nowrap;">🐛 ${window._bi('지금 겪는 문제 바로 기록하기', 'Log a bug/problem now')}</button>
                                <button onclick="window.openIssueReportModal && window.openIssueReportModal(); window._ganttQaCloseToolsMenu();" onmouseover="this.style.background='#f1f3f5';" onmouseout="this.style.background='transparent';" style="display:block; width:100%; box-sizing:border-box; text-align:left; padding:7px 10px; margin:0; border-radius:4px; background:transparent; border:none; font-size:12.5px; color:#333; cursor:pointer; white-space:nowrap;">📊 ${window._bi('SAP·AI 이슈 리포트 (관리자 비밀번호)', 'SAP/AI issue report (admin password)')}</button>
                                <button onclick="window._issueQuickExportFromQa && window._issueQuickExportFromQa(); window._ganttQaCloseToolsMenu();" onmouseover="this.style.background='#f1f3f5';" onmouseout="this.style.background='transparent';" style="display:block; width:100%; box-sizing:border-box; text-align:left; padding:7px 10px; margin:0; border-radius:4px; background:transparent; border:none; font-size:12.5px; color:#333; cursor:pointer; white-space:nowrap;">🧾 ${window._bi('쌓인 기록 전체 내보내기 (관리자 비밀번호)', 'Export all logged records (admin password)')}</button>
                            </div>
                        </div>
                        <div onclick="event.stopPropagation()" style="display:flex; align-items:center; gap:3px; background:var(--ui-accent-bg, #e0f5f7); border-radius:6px; padding:0 8px; height:28px; box-sizing:border-box; border:none;" ${window._biT('창 투명도 조절', 'Window opacity')}>
                            <!-- 🎨 [2026-11-26 "표시 기능 통일화"] 고정 파랑(#e8f4fd·#1971c2·#5585a8)·22px 이던 것을 옆 🛠 도구 버튼과 같은 테마색·26px 로 -->
                            <span style="font-size:11px; color:var(--ui-accent, #00707d); user-select:none;">🪟</span>
                            <input type="range" id="gantt-qa-opacity-slider" min="20" max="100" value="100" step="5"
                                   oninput="window._ganttQaSetBgAlpha(this.value)"
                                   style="width:55px; height:14px; cursor:pointer; accent-color:var(--ui-accent, #00707d); vertical-align:middle;">
                            <span id="gantt-qa-opacity-label" style="font-size:10px; color:var(--ui-accent, #00707d); min-width:28px; text-align:right; user-select:none;">100%</span>
                        </div>
                        <button onclick="event.stopPropagation(); window._ganttQaCloseModal()" ${window._biT('닫기', 'Close')} style="background:var(--modal-icon-bg); border:1px solid var(--modal-icon-border); border-radius:6px; color:var(--modal-icon-text); font-size:16px; cursor:pointer; width:28px; height:28px; padding:0; line-height:1; flex-shrink:0; display:flex; align-items:center; justify-content:center; transition:0.15s;" onmouseover="this.style.background='var(--modal-icon-hover-bg)'; this.style.borderColor='#adb5bd';" onmouseout="this.style.background='var(--modal-icon-bg)'; this.style.borderColor='var(--modal-icon-border)';">✕</button>
                    </div>
                </div>
                <div id="gantt-qa-messages" style="overflow-y:auto; flex:1; padding:12px 16px; background:transparent;"></div>
                <!-- 📎 [2026-09-15 신규] "구매오더 요청" 기능용 PDF 첨부 — 지금은 이 용도가
                     유일한 첨부 기능이라, 첨부가 있는 채로 전송하면 항상 구매오더 추출 흐름을
                     탄다(window._ganttQaPendingAttachments 참고). 나중에 다른 첨부 용도가
                     추가되면 이 가정을 반드시 재검토할 것. -->
                <div id="gantt-qa-attach-strip" style="display:none; padding:6px 14px 0; flex-wrap:wrap; gap:6px;"></div>
                <!-- 🧹 [2026-09-21 UI 정리, 사용자 요청] 위쪽 설명 2줄(데이터 근거·답변 지연 안내)은 삭제. 질문 대상 / 자주 쓰는 질문 두 줄은 입력창 바로 위로 옮겼고,
                     오른쪽 열에 [분류 드롭다운(라벨 없이)] 위 · [대화삭제] 아래를 같은 폭으로 정렬했다. 예전의 커다란 [대화 삭제] 버튼은 없앤 만큼 입력창이 넓어졌다.
                     • 질문 대상: "질문 대상"만 고르면 왕복 없이 답하는 가벼운 조회 경로와 별개로, 진짜로 그 프로젝트를 열어서(=현재 프로젝트로 전환) 100% 동일한
                       조건으로 묻고 싶을 때를 위한 [🔓 열기] 지름길 — executeLoadFile 재사용. 다른 프로젝트가 선택된 동안에만 드롭다운 오른쪽 끝에 보임.
                     • 자주 쓰는 질문: 대화 중에도 계속 골라 쓸 수 있게 항상 보이는 드롭다운. 선택하면 입력창에 채워짐(바로 전송 안 됨) — _ganttQaFillQuestion 재사용.
                     • 분류(#gantt-qa-route-col): 질문 라우터(js/33 ensureChips)가 이 칸 안에 선택 상자를 만든다(라벨은 만들지 않음, 설명은 title). -->
                <!-- 🎨 [2026-11-30 "문답 모달 UI 통일"] 아래 영역·입력칸·버튼 색은 팔레트 변수, 줄 높이 28px 한 벌(머리 버튼과 같다) -->
                <div style="border-top:1px solid var(--ui-cell-line, #d0dde8); background:var(--ui-head-tint, #f6f8fa);">
                <div style="padding:8px 14px 0; display:flex; gap:8px; align-items:stretch;">
                    <div style="flex:1; min-width:0; display:flex; flex-direction:column; gap:6px;">
                        <div style="display:flex; align-items:center; gap:6px; min-width:0;">
                            <label id="gantt-qa-target-label" for="gantt-qa-target-project" style="flex:0 0 96px; font-size:10.5px; color:#888; white-space:nowrap;">${window._bi('📂 질문 대상', '📂 Target')}</label>
                            <select id="gantt-qa-target-project" onchange="window._ganttQaOnTargetChange()" style="flex:1; min-width:0; height:28px; box-sizing:border-box; font-size:12px; padding:2px 6px; border:1px solid var(--ui-cell-line, #ccc); border-radius:6px; background:#fff; color:#333;">
                                <option value="">${window._bi('현재 프로젝트', 'Current project')}</option>
                            </select>
                            <button id="gantt-qa-target-open-btn" onclick="window._ganttQaOpenTargetProject(this)" onmouseover="this.style.background='var(--modal-hdr-line)';" onmouseout="this.style.background='var(--modal-hdr-bg)';" ${window._biT('이 프로젝트를 열어서(현재 탭이 이 프로젝트로 전환됨) 실제로 열람 중인 것과 동일한 조건으로 질문합니다', 'Open this project (switch the current tab to it) and ask exactly as if it were already open')} style="display:none; flex-shrink:0; height:28px; box-sizing:border-box; font-size:11px; padding:0 8px; background:var(--modal-hdr-bg); color:var(--modal-hdr-text); border:1px solid var(--modal-hdr-line); border-radius:6px; font-weight:bold; cursor:pointer; white-space:nowrap; transition:background .15s, border-color .15s;">${window._bi('🔓 열기', '🔓 Open')}</button>
                        </div>
                        <div style="display:flex; align-items:center; gap:6px; min-width:0;">
                            <label id="gantt-qa-freq-label" for="gantt-qa-freq-select" style="flex:0 0 96px; font-size:10.5px; color:#888; white-space:nowrap;">${window._bi('💡 자주 쓰는 질문', '💡 Frequently used')}</label>
                            <select id="gantt-qa-freq-select" onchange="if(this.value){ window._ganttQaLastFreqSelected=this.value; window._ganttQaFillQuestion(this.value); var _d=document.getElementById('gantt-qa-freq-del-btn'); if(_d){_d.style.display='inline-flex';_d.title=(window._currentLang==='en'?'Delete: ':'삭제: ')+this.value;} this.selectedIndex=0; }" style="flex:1; min-width:0; height:28px; box-sizing:border-box; font-size:12px; padding:2px 6px; border:1px solid var(--ui-cell-line, #ccc); border-radius:6px; background:#fff; color:#333;">
                                <option value="">${window._bi('(질문 선택하기)', '(select a question)')}</option>
                            </select>
                            <button id="gantt-qa-freq-del-btn" onclick="window._ganttQaDeleteFreqQuestion(window._ganttQaLastFreqSelected)" ${window._biT('이 질문을 목록에서 삭제', 'Delete this question from the list')} style="display:none; flex-shrink:0; align-items:center; justify-content:center; width:28px; height:28px; box-sizing:border-box; background:#fdecec; color:#b03a3a; border:1px solid #f0b8b8; border-radius:6px; font-size:13px; cursor:pointer; transition:background .15s, border-color .15s;" onmouseover="this.style.background='#f8d4d4'; this.style.borderColor='#e59a9a';" onmouseout="this.style.background='#fdecec'; this.style.borderColor='#f0b8b8';">🗑️</button>
                        </div>
                    </div>
                    <div style="flex:0 0 72px; display:flex; flex-direction:column; gap:6px; align-items:stretch;">
                        <!-- 🔇/🔊 [2026-10-28, 사용자 요청 "뮤트 버튼도 이전 높이 음성문답 버튼과 나란히
                             배치"] 처음엔 음성문답 버튼 위에 작게 쌓았는데, 사용자가 원한 건 같은 줄에
                             나란히(음성문답 라벨을 "음성"으로 줄여 폭 절반 + 오른쪽에 뮤트 버튼) 두는
                             것이었다 — 원래 음성문답 버튼 높이(flex:1, 72px 칸의 절반)를 그대로 유지.
                             id·onclick·_ganttQaUpdateVoiceBtn()의 textContent/title 갱신 로직은 그대로
                             두고 위치/크기만 옮겼다(동작 변경 없음).
                             📏 [2026-11-04, 사용자 제보 "스피커 박스가 음성 버튼보다 높이가 다름(음성
                             버튼 크기로 맞춰달라)"] 원인은 패딩이 아니라 styles.css:187의 전역 규칙(버튼
                             inline style에 "height:" 글자가 없으면 min-height:28px 적용) — 🔇 버튼은
                             "height:" 글자를 inline style에 전혀 안 가지고 있어 28px로 커지는데, 음성
                             버튼은 line-height:1.25의 "height:" 부분 문자열에 우연히 걸려 그 규칙을
                             피해가며 25px로 작게 나온다(의도한 동작 아님). 음성 버튼 크기(25px)가 기준이므로
                             🔇 버튼에 명시적 min-height:0을 줘서 전역 규칙을 끄고 25px로 맞췄다(음성
                             버튼은 그대로, 키우지 않음). -->
                        <div style="flex:0 0 28px; display:flex; gap:4px; align-items:stretch; min-height:0;">
                            <!-- 🎙️ [2026-11-04] PTT(누르고 있는 동안만 듣기) — onclick 토글 대신
                                 pointerdown/pointerup. 손을 뗄 때 버튼 밖이어도 놓치지 않도록
                                 pointerdown에서 setPointerCapture(_ganttQaPttDown 안에서 처리). -->
                            <button id="gantt-qa-mic-btn2" onpointerdown="window._ganttQaPttDown(event)" onpointerup="window._ganttQaPttUp(event)" onpointercancel="window._ganttQaPttUp(event)" ${window._biT('누르고 있는 동안 말하고, 손을 떼면 바로 전송됩니다', 'Hold to talk — speak while pressing, release to send')} style="flex:1; min-width:0; box-sizing:border-box; padding:0 2px; background:var(--modal-hdr-bg); color:var(--modal-hdr-text); border:1px solid var(--modal-hdr-line); border-radius:6px; font-size:12.5px; font-weight:bold; cursor:pointer; white-space:normal; line-height:1.25; text-align:center; transition:background .15s, border-color .15s; touch-action:none; user-select:none; -webkit-user-select:none;" onmouseover="if(!window._ganttQaPttActive){ this.style.background='var(--modal-hdr-line)'; }" onmouseout="if(!window._ganttQaPttActive){ this.style.background='var(--modal-hdr-bg)'; }">${window._bi('음성', 'Voice')}</button>
                            <button id="gantt-qa-voice-toggle-btn" onclick="window._ganttQaToggleVoiceOutput()" onmouseover="this.style.background='#cfe6fa';" onmouseout="this.style.background='#e8f4fd';" style="flex:1; min-width:0; box-sizing:border-box; min-height:0; display:flex; align-items:center; justify-content:center; background:#e8f4fd; border:1px solid #a5c8f0; border-radius:6px; color:#1a4f7a; font-size:11px; cursor:pointer; padding:0; transition:background .15s;">🔇</button>
                        </div>
                        <button id="gantt-qa-clear-btn" onclick="window.clearGanttQaChat()" onmouseover="this.style.background='#f8d4d4'; this.style.borderColor='#e59a9a';" onmouseout="this.style.background='#fdecec'; this.style.borderColor='#f0b8b8';" ${window._biT('현재 대화 내용을 모두 지웁니다', 'Clear all messages in the current chat')} style="flex:0 0 28px; min-height:0; width:100%; box-sizing:border-box; padding:0 4px; background:#fdecec; color:#b03a3a; border:1px solid #f0b8b8; border-radius:6px; font-size:12.5px; font-weight:bold; cursor:pointer; white-space:normal; line-height:1.25; text-align:center; transition:background .15s, border-color .15s;">${window._bi('대화삭제', 'Clear Chat')}</button>
                    </div>
                </div>
                <div style="padding:8px 14px 6px; display:flex; gap:8px; align-items:stretch;">
                    <!-- 📎 [2026-09-15 UI 변경] 첨부파일·자동 버튼을 96px 컬럼으로 세로 묶음 → textarea 왼쪽 끝이 자주쓰는질문 select와 정렬됨 -->
                    <div style="flex:0 0 96px; display:flex; flex-direction:column; gap:6px; min-width:0;">
                        <button id="gantt-qa-attach-btn" onclick="document.getElementById('gantt-qa-file-input').click()" ${window._biT('파일 첨부(PDF·엑셀·HTML·텍스트…) — 글자를 읽어 질문과 함께 보냅니다', 'Attach a file (PDF, Excel, HTML, text…) — its text is sent with your question')} style="flex:1; width:100%; box-sizing:border-box; padding:0 4px; background:var(--modal-hdr-bg); color:var(--modal-hdr-text); border:1px solid var(--modal-hdr-line); border-radius:6px; font-size:12.5px; font-weight:bold; cursor:pointer; white-space:normal; line-height:1.25; text-align:center; transition:background .15s, border-color .15s;" onmouseover="this.style.background='var(--modal-hdr-line)';" onmouseout="this.style.background='var(--modal-hdr-bg)';">${window._bi('첨부파일', 'Attach File')}</button>
                        <input type="file" id="gantt-qa-file-input" multiple style="display:none;" onchange="window._ganttQaHandleFileSelect(this)">
                        <div id="gantt-qa-route-col" style="flex:1; min-width:0; min-height:0;"></div>
                    </div>
                    <textarea id="gantt-qa-input" rows="3" ${window._biPh('이 프로젝트에 대해 질문해보세요... (Enter=전송, Shift+Enter=줄바꿈, ↑↓=이전 질문)', 'Ask about this project... (Enter=Send, Shift+Enter=New line, ↑↓=History)')} style="flex:1; min-width:0; resize:none; padding:8px 10px; border:1px solid var(--ui-cell-line, #b4c3d2); border-radius:6px; font-size:12.5px; font-family:inherit; line-height:1.4; background:#fff; color:#333;" onkeydown="window._ganttQaHandleInputKeydown(event)"></textarea>
                    <button id="gantt-qa-send-btn" onclick="window.sendGanttQaMessage()" onmouseover="this.style.background='#cfe6fa'; this.style.borderColor='#7fb0dd';" onmouseout="this.style.background='#e8f4fd'; this.style.borderColor='#a5c8f0';" style="flex:0 0 72px; box-sizing:border-box; padding:0 4px; background:#e8f4fd; color:#1a4f7a; border:1px solid #a5c8f0; border-radius:6px; font-size:12.5px; font-weight:bold; cursor:pointer; white-space:normal; line-height:1.25; text-align:center; transition:background .15s, border-color .15s;">${window._bi('전송', 'Send')}</button>
                </div>
                <!-- 🔗 [2026-11-23, 사용자 요청] 글자 선택→"AI 문답으로" 아이콘으로 여러 곳의
                         글을 "조합"하고 싶을 때를 위한 모드 토글. 기본(매번 새로운 글)은 꺼 두고,
                         이어쓰기(연속 선택을 지우지 않고 계속 붙임)는 켜야만 켜지는 예외 — 체크
                         상태만 window._ganttQaAppendMode에 적고 끝(js/71이 읽음, 저장 안 함 —
                         다음에 열면 항상 기본으로 돌아온다). -->
                    <div style="padding:0 14px 8px; display:flex; align-items:center; gap:6px; min-width:0;">
                        <label style="display:flex; align-items:center; gap:5px; min-width:0; font-size:10.5px; color:#555; cursor:pointer; user-select:none;" ${window._biT('켜두면 다른 곳에서 또 선택해 가져올 때 입력칸 내용을 지우지 않고 아래에 이어 붙입니다', 'When checked, text picked up from another selection is added below what\'s already in the box instead of replacing it')}>
                            <input type="checkbox" id="gantt-qa-append-toggle" onchange="window._ganttQaAppendMode = this.checked;" style="cursor:pointer; margin:0; flex-shrink:0;">
                            <span>🔗 ${window._bi('선택한 글 이어쓰기(지우지 않고 계속 추가)', 'Keep adding selected text (don\'t overwrite)')}</span>
                        </label>
                    </div>
                </div>
            </div>`;
            document.body.appendChild(modal);
            window._makeDraggable('gantt-qa-box', 'gantt-qa-drag');
            window._bindClickToFront('gantt-qa-modal');
            window._ganttQaGuardMobileZoom(document.getElementById('gantt-qa-input')); // 📱 모바일 과도확대 방지
            // 저장된 투명도 복원 (최초 생성 시 1회)
            try {
                const saved = parseInt(localStorage.getItem('gantt_qa_bg_alpha') || '100');
                if (saved < 100) window._ganttQaSetBgAlpha(saved);
            } catch(e) {}
        }
        // 🐛 [2026-09-13 버그수정] 아래 함수들이 정의되기 전에(또는 04g 스크립트 로드 실패 시)
        //    openGanttQaModal이 호출되면 TypeError가 발생해 _openAndMinimize의 try-catch에 잡혀
        //    칩이 생성되지 않고 모달도 열리지 않았다. 모두 방어적 호출로 전환.
        // 💾 [2026-11-13] 복원은 렌더 직전 — 이미 이번 세션에 대화가 있으면 _ganttQaRestoreHistory가
        //    스스로 아무 것도 안 하므로(비어있을 때만 채움) 매번 호출해도 안전하다.
        if (window._ganttQaRestoreHistory)       window._ganttQaRestoreHistory();
        if (window._renderGanttQaMessages)       window._renderGanttQaMessages();
        if (window._ganttQaPopulateProjectSelect) window._ganttQaPopulateProjectSelect(); // 열 때마다 다른 프로젝트 목록 최신화(그 사이 추가/삭제됐을 수 있음)
        if (window._ganttQaPopulateFreqSelect)    window._ganttQaPopulateFreqSelect(); // 열 때마다 "자주 쓰는 질문" 최신화
        if (window._ganttQaUpdateVoiceBtn)        window._ganttQaUpdateVoiceBtn(); // 🔊/🔇 저장된 상태(localStorage) 반영
        if (window._ganttQaUpdateMicBtn)          window._ganttQaUpdateMicBtn();
        modal.style.display = 'block';
        window.bringModalToFront('gantt-qa-modal');
        setTimeout(function() { const inp = document.getElementById('gantt-qa-input'); if (inp) inp.focus(); }, 50);
    };

    // 🐛 [2026-09-07 버그수정] "새로고침 후 로그인+프로젝트 열기 전에 이미 하단 taskbar에 AI 문답이
    //    최소화돼 있고, 그 칩으로 복원하면 질문 대상 드롭다운이 비어있음" — 페이지 로드 시 자동으로
    //    최소화되는 4개 모달(19-shared-modal-drag.js의 DEFAULTS)은 로그인/프로젝트 로드가 끝나기
    //    전(300ms 시점)에 이 모달을 열어 드롭다운을 딱 한 번 채운다 — 그 시점엔 구글 토큰이 없어
    //    _msLoadProjectIndex()가 빈 목록을 반환하므로 "현재 프로젝트"만 있는 채로 굳어버린다.
    //    상단 메뉴로 새로 열면(openGanttQaModal이 매번 _ganttQaPopulateProjectSelect를 다시 부름)
    //    멀쩡했던 이유가 이거였음. 타스크바 칩으로 "복원"만 하는 경로는 openGanttQaModal을 다시
    //    거치지 않으므로, 복원 시 다시 채우도록 공용 훅(window._modalRefreshOnRestore)에 등록해둔다.
    // 🐛 [2026-09-07 버그수정 2] 위 등록의 키를 'gantt-qa-modal'로 썼었는데, 최소화/복원 시스템은
    //    실제로 window._makeDraggable('gantt-qa-box', 'gantt-qa-drag')에 넘긴 첫 인자(박스 id)를
    //    키로 쓴다(19-shared-modal-drag.js의 window._modalMinimized/_modalRefreshOnRestore 조회 모두
    //    이 modalId로 이뤄짐) — 'gantt-qa-modal'은 실제로 표시/숨김 되는 오버레이 id일 뿐, 최소화
    //    시스템이 내부적으로 관리하는 키가 아니었다. 그래서 복원해도 이 훅이 영영 매칭되지 않아
    //    드롭다운이 계속 비어있었다("여전히 미해결" 재현 결과 실측 확인). 실제 키인 'gantt-qa-box'로
    //    수정.
    window._modalRefreshOnRestore = window._modalRefreshOnRestore || {};
    window._modalRefreshOnRestore['gantt-qa-box'] = function() {
        if (window._ganttQaPopulateProjectSelect) window._ganttQaPopulateProjectSelect();
    };

    // 💡 [2026-09-07 신규] "질문 대상" 드롭다운 채우기 — project_index.json의 가벼운 목록만 사용(전체
    //    프로젝트 데이터를 미리 다 불러오지 않음). 현재 열려있는 프로젝트는 어차피 기본값(현재 프로젝트)과
    //    같으므로 목록에서 제외.
    window._ganttQaPopulateProjectSelect = async function() {
        const sel = document.getElementById('gantt-qa-target-project');
        if (!sel) return;
        const _pEn = window._currentLang === 'en';
        try {
            const all = window._msLoadProjectIndex ? await window._msLoadProjectIndex() : [];
            const others = all.filter(function(p) { return p && p.drive_file_id && p.drive_file_id !== window.currentDriveFileId; });
            sel.innerHTML = '<option value="">' + (_pEn ? 'Current project' : '현재 프로젝트') + '</option>' + others.map(function(p) {
                // 💡 [2026-09-07] 모델명만으로는 같은 모델의 다른 인치가 헷갈려서 인치도 같이 표시.
                const label = [p.model ? (p.model + (p.inch ? ' ' + p.inch + '"' : '')) : '', p.customer].filter(Boolean).join(' · ') || p.file_name || (_pEn ? '(untitled)' : '(이름없음)');
                // 🔍 [2026-12-10] 목록 찾기 칸(js/19)이 이름 말고도 파일·팀·PM·멤버·고객사·제품군으로 찾게
                const srch = [p.file_name, p.team, p.assignee, (p.members || []).join(' '), p.customer, p.model, p.inch ? p.inch + '"' : '', (p.units || []).join(' '), (p.keywords || []).slice(0, 20).join(' ')].filter(Boolean).join(' ');
                return `<option value="${escapeHtml(p.drive_file_id)}" data-label="${escapeHtml(label)}" data-filename="${escapeHtml(p.file_name || '')}" data-search="${escapeHtml(srch)}">🌐 ${escapeHtml(label)}${p.completed ? (_pEn ? ' [Done]' : ' [완료]') : ''}</option>`;
            }).join('');
        } catch (e) {
            console.warn('[AI 문답] 질문 대상 프로젝트 목록 로드 실패:', e.message);
        }
        // 이전에 골라둔 프로젝트가 새로 채운 목록에도 있으면 선택 유지, 없으면(삭제됐거나 첫 로드) 현재 프로젝트로
        const target = window._ganttQaTargetProject;
        const stillExists = target && Array.from(sel.options).some(function(o) { return o.value === target.drive_file_id; });
        sel.value = stillExists ? target.drive_file_id : '';
        if (!stillExists && target) window._ganttQaTargetProject = null; // 목록에서 사라진 프로젝트를 조용히 가리키고 있지 않도록
        window._ganttQaUpdateOpenBtnVisibility();
    };

    // 💡 [2026-09-07 신규] "🔓 열기" 버튼 — 다른 프로젝트가 선택된 동안에만 보임(현재 프로젝트 선택 시 숨김)
    window._ganttQaUpdateOpenBtnVisibility = function() {
        const btn = document.getElementById('gantt-qa-target-open-btn');
        if (!btn) return;
        btn.style.display = window._ganttQaTargetProject ? 'block' : 'none';
    };

    // 💡 [2026-09-07 신규] "질문 대상" 드롭다운 변경 — 프로젝트를 바꾸면 이전 대화가 다른 프로젝트
    //    얘기와 섞여 혼란스러우므로 대화를 새로 시작한다(대화는 애초에 저장되지 않는 휘발성이라 손실 없음).
    window._ganttQaOnTargetChange = function() {
        const sel = document.getElementById('gantt-qa-target-project');
        if (!sel) return;
        const _tcEn = window._currentLang === 'en';
        const val = sel.value;
        const prevId = window._ganttQaTargetProject ? window._ganttQaTargetProject.drive_file_id : '';
        if (val === prevId) return; // 실제로 안 바뀜

        let newTarget = null;
        if (val) {
            const opt = sel.selectedOptions[0];
            newTarget = { drive_file_id: val, file_name: (opt && opt.dataset.filename) || '', label: (opt && opt.dataset.label) || val };
        }
        window._ganttQaTargetProject = newTarget;
        window._ganttQaUpdateOpenBtnVisibility();

        window._ganttQaHistory = [];
        window._ganttQaPendingMailDraft = null;
        window._ganttQaPendingNoticeDraft = null;
        window._ganttQaPendingAlarmDraft = null;

        const input = document.getElementById('gantt-qa-input');
        if (input) {
            input.placeholder = newTarget
                ? (_tcEn ? `Ask about [${newTarget.label}]... (Enter=Send, Shift+Enter=New line)` : `[${newTarget.label}] 프로젝트에 대해 질문해보세요... (Enter=전송, Shift+Enter=줄바꿈)`)
                : (_tcEn ? 'Ask about this project... (Enter=Send, Shift+Enter=New line)' : '이 프로젝트에 대해 질문해보세요... (Enter=전송, Shift+Enter=줄바꿈)');
        }
        window._ganttQaHistory.push({
            role: 'ai',
            text: newTarget
                ? (_tcEn ? `🔀 You can now ask about **[${newTarget.label}]**. (New chat started)` : `🔀 이제부터 **[${newTarget.label}]** 프로젝트에 대해 질문할 수 있습니다. (새 대화 시작)`)
                : (_tcEn ? `🔀 Back to asking about the **currently open project**. (New chat started)` : `🔀 다시 **현재 열려있는 프로젝트**에 대해 질문합니다. (새 대화 시작)`)
        });
        window._renderGanttQaMessages();
        // 💡 [2026-09-12 신규] "자주 쓰는 질문"도 질문 대상이 바뀌면 그 프로젝트 기준으로 다시 채움
        window._ganttQaPopulateFreqSelect(newTarget ? newTarget.drive_file_id : null);

        // 💡 [2026-09-07 신규] 선택한 순간 미리 가져와둔다(fire-and-forget) — 사용자가 질문을 타이핑하는
        //    동안 Drive 조회가 끝나 있으면, 실제로 전송을 누를 때는 이미 캐시에 있어 지연이 거의 안 느껴짐.
        //    실패해도 여기선 조용히 넘어가고(에러 UI 없음) sendGanttQaMessage가 그때 다시 시도한다.
        if (newTarget) window._aiFetchManualTargetContext(newTarget).catch(function() {});
    };

    // 💡 [2026-09-07 신규] "🔓 열기" 버튼 — "질문 대상"으로 고른 다른 프로젝트를 실제로 열어(=현재 탭을
    //    그 프로젝트로 전환) executeLoadFile 100% 동일 경로(autosave/실행취소/변경이력/저장충돌감지가
    //    그대로 적용됨)로 진짜 "현재 프로젝트"로 만든다. AI가 실행형 요청에서만 스스로 판단해 띄우던
    //    [[ACTION:OPEN_PROJECT_TO_EDIT]] 확인카드(_aiOpenProjectAndReask)와 완전히 같은 open 경로를
    //    재사용하되, 여기선 "이어서 다시 물어볼 질문"이 아직 없으므로(사람이 먼저 대상만 고른 상태)
    //    재질문 없이 열기만 하고 안내 메시지를 남긴다 — 이후엔 평소 sendGanttQaMessage와 완전히 동일.
    window._ganttQaOpenTargetProject = async function(btn) {
        const target = window._ganttQaTargetProject;
        if (!target) return;
        const _oEn = window._currentLang === 'en';
        const openBtn = btn || document.getElementById('gantt-qa-target-open-btn');
        const prevLabel = openBtn ? openBtn.textContent : '';
        if (openBtn) { openBtn.disabled = true; openBtn.textContent = _oEn ? '⏳ Opening...' : '⏳ 여는 중...'; }
        try {
            if (!window.executeLoadFile) throw new Error(_oEn ? 'Could not find the project-open function.' : '프로젝트 열기 기능을 찾을 수 없습니다.');
            await window.executeLoadFile(target.drive_file_id, target.file_name, true); // silent=true — 안내는 아래서 직접 표시

            // 이제 이 프로젝트가 "현재 프로젝트"가 됐으므로 질문 대상 드롭다운을 되돌리고 버튼도 숨긴다.
            window._ganttQaTargetProject = null;
            const sel = document.getElementById('gantt-qa-target-project');
            if (sel) sel.value = '';
            window._ganttQaUpdateOpenBtnVisibility();
            window._ganttQaHistory = [];
            window._ganttQaPendingMailDraft = null;
            window._ganttQaPendingNoticeDraft = null;
            window._ganttQaPendingAlarmDraft = null;
            const input = document.getElementById('gantt-qa-input');
            if (input) input.placeholder = _oEn ? 'Ask about this project... (Enter=Send, Shift+Enter=New line)' : '이 프로젝트에 대해 질문해보세요... (Enter=전송, Shift+Enter=줄바꿈)';

            window._ganttQaHistory.push({
                role: 'ai',
                text: _oEn
                    ? `🔓 Opened **[${target.label}]** — it is now the current project. Ask about it exactly as you would any open project. (New chat started)`
                    : `🔓 **[${target.label}]** 프로젝트를 열었습니다 — 이제 현재 프로젝트가 되었습니다. 실제로 열람 중인 프로젝트와 동일한 조건으로 자유롭게 질문해주세요. (새 대화 시작)`
            });
        } catch (e) {
            window._ganttQaHistory.push({ role: 'ai', text: (window._currentLang === 'en' ? '⚠️ Error: ' : '⚠️ 오류: ') + (e && e.message ? e.message : e), error: true });
        } finally {
            if (openBtn) { openBtn.disabled = false; openBtn.textContent = prevLabel; }
            window._renderGanttQaMessages();
        }
    };

    // ═══════════════════════════════════════════════════════════
    // 📝 [2026-08-31 신규] AI 문답 프롬프트 편집 모달 — AI 프로젝트 요약 프롬프트 편집 모달과 동일한
    //    잠금(관리자 비밀번호)/저장(팀 공용 Drive)/초기화 개념을 그대로 적용. 이력 뷰어·피드백 기반
    //    "일괄개선"은 AI 문답엔 👍👎 피드백 수집 자체가 없어서 제외했다(필요해지면 나중에 추가).
    // ═══════════════════════════════════════════════════════════
    window._ganttQaPromptVersion = parseInt(localStorage.getItem('gantt_qa_prompt_version') || '1', 10);

    window.openGanttQaPromptModal = async function() {
        let modal = document.getElementById('gantt-qa-prompt-modal');
        if (!modal) {
            const _en = window._currentLang === 'en';
            modal = document.createElement('div');
            modal.id = 'gantt-qa-prompt-modal';
            modal.style.cssText = 'display:none; position:fixed; inset:0; z-index:9200; pointer-events:none; background:none;';
            modal.innerHTML = `
            <div id="gantt-qa-prompt-box" onclick="event.stopPropagation()" style="pointer-events:all; position:fixed; background:#fff; border-radius:10px; width:var(--modal-w-md); max-width:92vw; max-height:85vh; display:flex; flex-direction:column; box-shadow:0 8px 32px rgba(0,0,0,0.22); top:50%; left:50%; transform:translate(-50%,-50%); resize:both; overflow:hidden; min-width:360px; min-height:400px;">
                <div id="gantt-qa-prompt-drag" style="padding:13px 18px; border-bottom:1px solid #a5c8f0; font-weight:bold; font-size:14px; background:#e7f3ff; border-radius:10px 10px 0 0; display:flex; justify-content:space-between; align-items:center; cursor:grab; color:#1971c2;">
                    <span>📝 <span id="gantt-qa-prompt-title">${_en ? 'AI Q&A — Edit Prompt' : 'AI 문답 — 프롬프트 편집'}</span></span>
                    <div style="display:flex; gap:6px; align-items:center;">
                        <!-- 🐛 [2026-09-13 버그수정] 다른 프롬프트 편집창(예: AI 업무 분석 — 프롬프트 편집의
                             🕒 이력 버튼, js/14a-ai-mail-analysis-1.js)과 달리 테두리(border)가 남아있어
                             이질적으로 보였다 — border 제거 + 배경/호버 개념 통일(#e8f4fd → hover #cfe6fa, 테두리 없음). -->
                        <button id="gantt-qa-history-btn" onclick="event.stopPropagation(); window.showQaPromptLogs()" onmouseover="this.style.background='#cfe6fa';" onmouseout="this.style.background='#e8f4fd';" title="지금까지의 변경 이력 보기 · 이전 버전으로 복원" data-en-title="View change history · restore an earlier version" style="background:#e8f4fd; border:none; border-radius:6px; color:#1a4f7a; font-size:11px; font-weight:bold; cursor:pointer; padding:0 10px; height:28px; white-space:nowrap; transition:background .15s;">🕒 ${_en ? 'History' : '이력'}</button>
                        <button onclick="document.getElementById('gantt-qa-prompt-modal').style.display='none'" title="${_en ? 'Close' : '닫기'}" style="background:var(--modal-icon-bg); border:1px solid var(--modal-icon-border); border-radius:6px; color:var(--modal-icon-text); font-size:16px; cursor:pointer; width:28px; height:28px; padding:0; line-height:1; flex-shrink:0; display:flex; align-items:center; justify-content:center; transition:0.15s;" onmouseover="this.style.background='var(--modal-icon-hover-bg)'; this.style.borderColor='#adb5bd';" onmouseout="this.style.background='var(--modal-icon-bg)'; this.style.borderColor='var(--modal-icon-border)';">✕</button>
                    </div>
                </div>
                <div id="gantt-qa-prompt-notice" style="margin:10px 18px 0; padding:8px 12px; font-size:11px; color:#495057; background:#eef3f8; border-radius:6px; line-height:1.5;"></div>
                <div id="gantt-qa-prompt-meta" style="padding:4px 18px 0; font-size:10.5px; color:#aaa;"></div>
                <div style="flex:1; padding:10px 18px; overflow:hidden; display:flex; flex-direction:column;">
                    <textarea id="gantt-qa-prompt-textarea" readonly style="flex:1; width:100%; resize:none; padding:10px; border:1px solid #ccc; border-radius:6px; font-size:12px; font-family:Consolas,'D2Coding','Courier New',monospace,'Malgun Gothic'; line-height:1.5; background:#f8f9fa; color:#555;"></textarea>
                    <input id="gantt-qa-save-memo" type="text" maxlength="40" placeholder="${_en ? '💬 Memo for this save (optional, e.g. Added inference-allowed phrase v1)' : '💬 이번 저장 메모 (선택, 예: 추론 허용 문구 추가 v1)'}"
                        style="display:none; width:100%; margin-top:8px; padding:7px 10px; border:1px solid #ced4da; border-radius:6px; font-size:12px; box-sizing:border-box; flex-shrink:0;">
                </div>
                <div style="padding:10px 16px; border-top:1px solid #eee; display:flex; gap:8px; flex-wrap:wrap;">
                    <button id="gantt-qa-prompt-unlock-btn" onclick="window.unlockGanttQaPrompt()" onmouseover="this.style.background='#cfe6fa'; this.style.borderColor='#7fb0dd';" onmouseout="this.style.background='#e8f4fd'; this.style.borderColor='#a5c8f0';" title="비밀번호 필요" data-en-title="Password required" style="flex:1; min-width:120px; padding:8px; background:#e8f4fd; color:#1a4f7a; border:1px solid #a5c8f0; border-radius:6px; font-size:12px; font-weight:bold; cursor:pointer; white-space:nowrap; transition:background .15s, border-color .15s;">🔒 수정하기</button>
                    <button id="gantt-qa-prompt-save-btn" onclick="window.saveGanttQaPromptFromModal()" onmouseover="this.style.background='#cfe6fa'; this.style.borderColor='#7fb0dd';" onmouseout="this.style.background='#e8f4fd'; this.style.borderColor='#a5c8f0';" style="flex:1; min-width:120px; padding:8px; background:#e8f4fd; color:#1a4f7a; border:1px solid #a5c8f0; border-radius:6px; font-size:12px; font-weight:bold; cursor:pointer; white-space:nowrap; display:none; transition:background .15s, border-color .15s;">저장</button>
                    <button id="gantt-qa-prompt-reset-btn" onclick="window.resetGanttQaPromptInModal()" onmouseover="this.style.background='#c9ecd3'; this.style.borderColor='#7cc494';" onmouseout="this.style.background='#e6f6ea'; this.style.borderColor='#a8dab8';" style="flex:1; min-width:120px; padding:8px 14px; background:#e6f6ea; color:#1f7a3d; border:1px solid #a8dab8; border-radius:6px; font-size:12px; font-weight:bold; cursor:pointer; white-space:nowrap; display:none; transition:background .15s, border-color .15s;">🔄 기본값으로 초기화</button>
                    <button id="gantt-qa-batch-improve-btn" onclick="window.triggerGanttQaPromptImprove('batch')" onmouseover="this.style.background='#f4d9b3'; this.style.borderColor='#dba354';" onmouseout="this.style.background='#fbead9'; this.style.borderColor='#edbf85';" title="쌓인 👎 피드백 케이스를 모아 한 번에 프롬프트 개선" data-en-title="Improve the prompt at once from the collected 👎 feedback cases" style="flex:1; min-width:120px; padding:8px 14px; background:#fbead9; color:#a85d0a; border:1px solid #edbf85; border-radius:6px; font-size:12px; font-weight:bold; cursor:pointer; white-space:nowrap; transition:background .15s, border-color .15s;">🤖 일괄개선</button>
                </div>
            </div>`;
            document.body.appendChild(modal);
            window._makeDraggable('gantt-qa-prompt-box', 'gantt-qa-prompt-drag');
            window._bindClickToFront('gantt-qa-prompt-modal');
        }

        // 💡 열 때마다 팀 공용(Drive) 최신본을 한 번 받아와서 로컬 캐시를 최신 상태로 맞춘 뒤 표시
        if (window.isDriveConnected && window.loadGanttQaPromptFromDrive) {
            await window.loadGanttQaPromptFromDrive();
        }
        const current = localStorage.getItem('gantt_qa_prompt') || window._defaultGanttQaPromptTemplate || '';
        document.getElementById('gantt-qa-prompt-textarea').value = current;
        const meta = window._ganttQaPromptDriveMeta;
        const metaEl = document.getElementById('gantt-qa-prompt-meta');
        if (metaEl) metaEl.textContent = (meta && meta.updatedBy)
            ? (window._t('마지막 수정: ', 'Last edited: ') + `${meta.updatedBy} · ${meta.updatedAt}`)
            : '';

        // 💡 팀 공용 프롬프트를 실수로 건드리지 않도록, 다른 프롬프트 편집창과 동일하게 열 때마다 잠금 상태로 초기화
        document.getElementById('gantt-qa-prompt-textarea').readOnly = true;
        document.getElementById('gantt-qa-prompt-textarea').style.background = '#f8f9fa';
        document.getElementById('gantt-qa-prompt-textarea').style.color = '#555';
        document.getElementById('gantt-qa-prompt-unlock-btn').style.display = 'block';
        document.getElementById('gantt-qa-prompt-save-btn').style.display = 'none';
        document.getElementById('gantt-qa-prompt-reset-btn').style.display = 'none';
        const memoEl0 = document.getElementById('gantt-qa-save-memo');
        if (memoEl0) memoEl0.style.display = 'none';
        const notice = document.getElementById('gantt-qa-prompt-notice');
        notice.style.background = '#eef3f8';
        notice.style.color = '#495057';
        notice.textContent = window.isDriveConnected
            ? window._t('💡 팀 공용(드라이브) 프롬프트입니다. 수정하려면 관리자 비밀번호가 필요합니다.', '💡 This is the shared team prompt (Drive). Admin password required to edit.')
            : window._t('⚠️ 구글 드라이브 미연동 상태 — 이 PC에만 저장되며 팀과 공유되지 않습니다. 수정하려면 관리자 비밀번호가 필요합니다.', '⚠️ Google Drive is not connected — this is stored only on this PC and not shared with the team. Admin password required to edit.');

        modal.style.display = 'block';
        window.bringModalToFront('gantt-qa-prompt-modal');
    };

    window.unlockGanttQaPrompt = function() {
        const success = verifyAdminPassword(window._t('🔒 프롬프트 수정을 위해 관리자 비밀번호를 입력하세요.\n(대/소문자 구분 없음)', '🔒 Enter the admin password to edit the prompt.\n(case-insensitive)'));
        if (!success) { alert(window._t('❌ 비밀번호 인증 실패. 프롬프트 수정이 취소되었습니다.', '❌ Authentication failed. Edit cancelled.')); return; }

        document.getElementById('gantt-qa-prompt-textarea').readOnly = false;
        document.getElementById('gantt-qa-prompt-textarea').style.background = '#fffde7';
        document.getElementById('gantt-qa-prompt-textarea').style.color = '#333';
        document.getElementById('gantt-qa-prompt-unlock-btn').style.display = 'none';
        document.getElementById('gantt-qa-prompt-save-btn').style.display = 'block';
        document.getElementById('gantt-qa-prompt-reset-btn').style.display = 'block';
        const memoEl = document.getElementById('gantt-qa-save-memo');
        if (memoEl) memoEl.style.display = 'block';
        const notice = document.getElementById('gantt-qa-prompt-notice');
        notice.textContent = window._t(
            '✏️ 프롬프트를 자유롭게 수정하세요. "${todayStr}"·"${taskListText}"·"${question}" 처럼 "${...}"로 표시된 자리는 실제 답변 생성 시 데이터로 자동 치환되니 그대로 유지하세요(지우거나 철자를 바꾸면 그 자리엔 데이터 대신 글자 그대로 나갑니다).',
            '✏️ Feel free to edit the prompt. Placeholders like "${todayStr}"·"${taskListText}"·"${question}" — anything written as "${...}" — are automatically replaced with real data when generating an answer, so keep them as-is (deleting or misspelling one makes it appear literally instead of the data).'
        );
        notice.style.color = '#0056b3';
        notice.style.background = '#e7f1ff';
    };

    window.saveGanttQaPromptFromModal = async function() {
        const text = document.getElementById('gantt-qa-prompt-textarea').value.trim();
        if (!text) { alert(window._t('프롬프트 내용이 비어있습니다.', 'The prompt content is empty.')); return; }

        // ✅ 변경 이력 저장 (AI 요약/AI 업무분석 프롬프트 편집과 동일한 이력 기능)
        const oldPrompt = localStorage.getItem('gantt_qa_prompt') || window._defaultGanttQaPromptTemplate || '';
        if (oldPrompt !== text) {
            let logs = JSON.parse(localStorage.getItem('gantt_qa_prompt_logs') || '[]');
            logs.push({
                time: new Date().toLocaleString('ko-KR'),
                userName: window.currentUserName || localStorage.getItem('gantt_local_user') || '알 수 없음',
                oldPrompt: oldPrompt.substring(0, 200) + (oldPrompt.length > 200 ? '...' : ''),
                newPrompt: text.substring(0, 200) + (text.length > 200 ? '...' : '')
            });
            if (logs.length > 20) logs = logs.slice(-20);
            localStorage.setItem('gantt_qa_prompt_logs', JSON.stringify(logs));

            window._ganttQaPromptVersion = (window._ganttQaPromptVersion || 1) + 1;
            localStorage.setItem('gantt_qa_prompt_version', String(window._ganttQaPromptVersion));
            const memoEl = document.getElementById('gantt-qa-save-memo');
            const memo = memoEl && memoEl.value.trim() ? ': ' + memoEl.value.trim() : '';
            window.saveQaPromptVersionSnapshot(text, '수동 저장 v' + window._ganttQaPromptVersion + memo);
            if (memoEl) memoEl.value = '';
        }

        localStorage.setItem('gantt_qa_prompt', text);

        // 💡 드라이브 미연동/업로드 실패 시 "아직 못 올린 로컬 변경"으로 표시 — 나중에 드라이브가 연결됐을
        //    때 loadGanttQaPromptFromDrive()가 옛 버전으로 덮어쓰지 않고 먼저 올리게 함(다른 두 프롬프트와 동일)
        if (window.isDriveConnected && window.saveGanttQaPromptToDrive) {
            const ok = await window.saveGanttQaPromptToDrive(text);
            if (ok) localStorage.removeItem('gantt_qa_prompt_pending_push');
            else localStorage.setItem('gantt_qa_prompt_pending_push', '1');
            if (window.showToast) window.showToast(ok
                ? window._t('✏️ 프롬프트를 팀 공용으로 저장했습니다.', '✏️ Prompt saved to the shared team copy.')
                : window._t('⚠️ 로컬엔 저장됐지만 팀 공용(Drive) 저장은 실패했습니다.', '⚠️ Saved locally, but saving to the shared team copy (Drive) failed.'), ok ? 'info' : 'error');
        } else {
            localStorage.setItem('gantt_qa_prompt_pending_push', '1');
            if (window.showToast) window.showToast(window._t('✏️ 이 PC에만 저장했습니다 (Drive 미연동 — 다음 연결 시 팀 공용으로 자동 반영됩니다).', '✏️ Saved on this PC only (Drive not connected — will sync to the shared team copy on next connection).'), 'info');
        }
    };

    window.resetGanttQaPromptInModal = function() {
        if (!confirm(window._t('편집 중인 내용을 버리고 기본 프롬프트로 되돌릴까요?', 'Discard your edits and reset to the default prompt?'))) return;
        // 💡 리셋도 되돌릴 수 있도록, 리셋 전 현재 프롬프트를 스냅샷으로 남김
        const current = localStorage.getItem('gantt_qa_prompt');
        if (current) window.saveQaPromptVersionSnapshot(current, '기본값 초기화 전 백업');
        document.getElementById('gantt-qa-prompt-textarea').value = window._defaultGanttQaPromptTemplate || '';
    };

    // ── 💡 프롬프트 변경 이력 모달 — AI 요약/AI 업무분석의 표준 패턴(단일 ✕, 드래그 가능,
    //    배경 비차단)을 그대로 따름 ──────────────────────────────────────────────
    window.saveQaPromptVersionSnapshot = function(promptText, note) {
        window._ganttQaPromptVersion = (window._ganttQaPromptVersion || 1);
        let versions = JSON.parse(localStorage.getItem('gantt_qa_prompt_versions') || '[]');
        versions.push({
            version: window._ganttQaPromptVersion,
            time: new Date().toLocaleString('ko-KR'),
            userName: (window.currentUserName || localStorage.getItem('gantt_local_user') || '알 수 없음') + (note ? ' (' + note + ')' : ''),
            prompt: promptText
        });
        if (versions.length > 20) versions = versions.slice(-20);
        localStorage.setItem('gantt_qa_prompt_versions', JSON.stringify(versions));
    };

    window.showQaPromptLogs = function() {
        // 💡 [2026-09-12 i18n] showPsPromptLogs와 동일한 이유로 _en을 함수 최상단으로 끌어올림 —
        // 표(html)는 열 때마다 새로 그려지므로 if(!logModal) 블록 밖에서도 필요함.
        const _en = window._currentLang === 'en';
        let logs = JSON.parse(localStorage.getItem('gantt_qa_prompt_logs') || '[]');
        let versions = JSON.parse(localStorage.getItem('gantt_qa_prompt_versions') || '[]');
        if (logs.length === 0) { alert(window._t('프롬프트 변경 이력이 없습니다.', 'No prompt change history.')); return; }

        let logModal = document.getElementById('gantt-qa-prompt-log-modal');
        if (!logModal) {
            logModal = document.createElement('div');
            logModal.id = 'gantt-qa-prompt-log-modal';
            logModal.style.cssText = 'display:none; position:fixed; inset:0; z-index:9260; pointer-events:none; background:none; align-items:center; justify-content:center;';
            logModal.innerHTML = `
                <div id="gantt-qa-prompt-log-box" onclick="event.stopPropagation()" style="pointer-events:all; position:fixed; top:50%; left:50%; transform:translate(-50%,-50%); background:#fff; border-radius:10px; width:var(--modal-w-md); max-width:92vw; max-height:85vh; display:flex; flex-direction:column; box-shadow:0 8px 32px rgba(0,0,0,0.2); resize:both; overflow:hidden; min-width:400px; min-height:300px;">
                    <div id="gantt-qa-prompt-log-drag" style="padding:13px 18px;border-bottom:1px solid #a5c8f0;font-weight:bold;font-size:14px;background:#e7f3ff;color:#1971c2;border-radius:10px 10px 0 0;display:flex;justify-content:space-between;align-items:center;cursor:grab;">
                        <span>🕒 <span id="gantt-qa-prompt-log-title">${_en ? 'AI Q&A — Prompt History' : 'AI 문답 — 프롬프트 변경 이력'}</span></span>
                        <button onclick="event.stopPropagation(); document.getElementById('gantt-qa-prompt-log-modal').style.display='none'"
                            style="background:var(--modal-icon-bg); border:1px solid var(--modal-icon-border); border-radius:6px;
                                   color:var(--modal-icon-text); font-size:16px; cursor:pointer;
                                   width:28px; height:28px; padding:0; line-height:1; flex-shrink:0;
                                   display:flex; align-items:center; justify-content:center; transition:0.15s;"
                            onmouseover="this.style.background='var(--modal-icon-hover-bg)'; this.style.borderColor='#adb5bd';"
                            onmouseout="this.style.background='var(--modal-icon-bg)'; this.style.borderColor='var(--modal-icon-border)';"
                            title="${_en ? 'Close' : '닫기'}">✕</button>
                    </div>
                    <div id="gantt-qa-prompt-log-content" style="padding:15px;overflow-y:auto;flex:1;"></div>
                    <div style="padding:15px;border-top:1px solid #dee2e6;display:flex;gap:6px;">
                        <button id="gantt-qa-prompt-log-clear-btn" onclick="window.clearQaPromptLogs()" onmouseover="this.style.background='#f5c2bd'; this.style.borderColor='#e08f87';" onmouseout="this.style.background='#fbe4e2'; this.style.borderColor='#eeb0ac';" style="flex:1;padding:10px;background:#fbe4e2;color:#b1432f;border:1px solid #eeb0ac;border-radius:6px;font-size:13px;font-weight:bold;cursor:pointer;transition:background .15s, border-color .15s;">🗑️ ${_en ? 'Delete History' : '이력 삭제'}</button>
                        <button id="gantt-qa-prompt-log-close-btn" onclick="document.getElementById('gantt-qa-prompt-log-modal').style.display='none'" onmouseover="this.style.background='#e9ecef'; this.style.borderColor='#adb5bd';" onmouseout="this.style.background='#f8f9fa'; this.style.borderColor='#ccc';" style="flex:1;padding:10px;background:#f8f9fa;color:#555;border:1px solid #ccc;border-radius:6px;font-size:13px;cursor:pointer;transition:background .15s, border-color .15s;">${_en ? 'Close' : '닫기'}</button>
                    </div>
                </div>`;
            document.body.appendChild(logModal);
            window._makeDraggable('gantt-qa-prompt-log-box', 'gantt-qa-prompt-log-drag');
            window._bindClickToFront('gantt-qa-prompt-log-modal');
        }

        // 💡 [2026-08-31 버그 수정] table-layout이 auto(기본값)이던 상태에서 "변경일시"/"수정자" 칸에
        //    white-space:nowrap을 걸어두니, 칸이 좁아질 때 그 글자가 줄바꿈되는 대신 칸 경계를 넘어
        //    옆 칸(다음 열) 위에 겹쳐 보이는 버그가 있었음("...8:20박용훈"처럼 시각과 이름이 붙어 보임).
        //    table-layout:fixed + colgroup으로 각 열 너비를 고정폭 비율로 미리 확보해서, 브라우저가
        //    내용 길이에 따라 열 너비를 제멋대로 줄이지 못하게 막는다.
        let html = '<table style="width:100%; table-layout:fixed; border-collapse:collapse; font-size:12px;"><colgroup><col style="width:14%;"><col style="width:11%;"><col style="width:33%;"><col style="width:33%;"><col style="width:9%;"></colgroup>';
        html += _en
            ? '<tr style="background:#f8f9fa;"><th style="padding:8px;border:1px solid #dee2e6;">Time</th><th style="padding:8px;border:1px solid #dee2e6;">Editor</th><th style="padding:8px;border:1px solid #dee2e6;">Before (first 200 chars)</th><th style="padding:8px;border:1px solid #dee2e6;">After (first 200 chars)</th><th style="padding:8px;border:1px solid #dee2e6;">Restore</th></tr>'
            : '<tr style="background:#f8f9fa;"><th style="padding:8px;border:1px solid #dee2e6;">변경일시</th><th style="padding:8px;border:1px solid #dee2e6;">수정자</th><th style="padding:8px;border:1px solid #dee2e6;">변경 전 (앞 200자)</th><th style="padding:8px;border:1px solid #dee2e6;">변경 후 (앞 200자)</th><th style="padding:8px;border:1px solid #dee2e6;">복원</th></tr>';
        [...logs].reverse().forEach((log) => {
            const matched = versions.find(v => v.time === log.time);
            const restoreBtn = matched
                ? `<button onclick="window.restoreQaPromptVersion(${matched.version})" onmouseover="this.style.background='#c9ecd3'; this.style.borderColor='#7cc494';" onmouseout="this.style.background='#e6f6ea'; this.style.borderColor='#a8dab8';" style="font-size:11px; padding:4px 8px; background:#e6f6ea; color:#1f7a3d; border:1px solid #a8dab8; border-radius:4px; font-weight:bold; cursor:pointer; white-space:nowrap; transition:background .15s, border-color .15s;">🔄 ${_en ? 'Restore' : '복원'}</button>`
                : `<span style="font-size:10px; color:#ccc;">-</span>`;
            html += `<tr>
                <td style="padding:8px;border:1px solid #dee2e6;color:#6c757d; word-break:break-word;">${log.time}</td>
                <td style="padding:8px;border:1px solid #dee2e6;font-weight:bold;color:#0056b3; word-break:break-word;">${log.userName}</td>
                <td style="padding:8px;border:1px solid #dee2e6;font-size:11px;color:#dc3545;word-break:break-all;">${log.oldPrompt}</td>
                <td style="padding:8px;border:1px solid #dee2e6;font-size:11px;color:#0f5132;word-break:break-all;">${log.newPrompt}</td>
                <td style="padding:8px;border:1px solid #dee2e6;text-align:center;">${restoreBtn}</td>
            </tr>`;
        });
        html += '</table>';

        document.getElementById('gantt-qa-prompt-log-content').innerHTML = html;
        logModal.style.display = 'flex';
        window.bringModalToFront('gantt-qa-prompt-log-modal');
    };

    // 💡 특정 버전으로 복원 — 즉시 저장하지 않고 편집창에 불러와서 검토 후 저장하도록 유도
    window.restoreQaPromptVersion = function(version) {
        const versions = JSON.parse(localStorage.getItem('gantt_qa_prompt_versions') || '[]');
        const target = versions.find(v => v.version === version);
        if (!target) { alert(window._t('해당 버전을 찾을 수 없습니다.', 'That version could not be found.')); return; }

        document.getElementById('gantt-qa-prompt-log-modal').style.display = 'none';
        const textarea = document.getElementById('gantt-qa-prompt-textarea');
        if (textarea) textarea.value = target.prompt;
        alert(window._t('📋 v' + version + ' 버전을 불러왔습니다.\n내용을 확인한 후 [💾 저장] 버튼을 눌러야 최종 반영됩니다.', '📋 Loaded version v' + version + '.\nReview the content, then click [💾 Save] to actually apply it.'));
    };

    window.clearQaPromptLogs = function() {
        if (!confirm(window._t('프롬프트 변경 이력을 전부 삭제할까요? 되돌릴 수 없습니다.', 'Delete all prompt change history? This cannot be undone.'))) return;
        localStorage.removeItem('gantt_qa_prompt_logs');
        localStorage.removeItem('gantt_qa_prompt_versions');
        document.getElementById('gantt-qa-prompt-log-modal').style.display = 'none';
        window.showToast(window._t('✅ 이력이 삭제되었습니다.', '✅ History deleted.'), 'success', 3000);
    };

    // ═══════════════════════════════════════════════════════════
    // ⚙️ [2026-08-27 신규] AI 도구 설정 — "업무 상세내용/답변을 AI에게 보낼 때 최대 몇 자까지
    //    보여줄지"를 사용자가 직접 정하게 함. 원래 250자로 하드코딩돼 있어서 UPS 송장번호·PWM 수치처럼
    //    문장 뒷부분에 있는 세부 내용이 잘려나가 "요약이 부실하다"는 문제로 이어졌었음(AI 문답에서 발견,
    //    AI 요약도 같은 원인으로 부실할 수 있어 둘 다 이 설정 값을 공유해서 씀).
    // ═══════════════════════════════════════════════════════════
    window._AI_CONTENT_MAXLEN_DEFAULT = 500;
    window.getAiContentMaxLen = function() {
        const v = parseInt(localStorage.getItem('gantt_ai_content_maxlen'), 10);
        return (v && v >= 50) ? v : window._AI_CONTENT_MAXLEN_DEFAULT;
    };
    window.setAiContentMaxLen = function(v) {
        localStorage.setItem('gantt_ai_content_maxlen', String(v));
    };

    // 🐛 [2026-09-22 실사용 버그수정, 사용자 제보 "SAP 컨트롤하면서 토큰을 많이 소비하나?"] SAP
    //    조회 결과(_aiFetchSapContext, BOM/ZMM009/사용처 등)는 위 업무 상세내용/문답 건수와 달리
    //    **어디에도 글자수 상한이 없어서**, AI 문답 프롬프트(js/04g `_buildGanttQaPrompt`의
    //    sapSection)에 원본 그대로 통째로 실렸다 — BOM 전개나 ZMM009 다중 조회 결과가 크면
    //    이게 이미 300건 캡이 걸린 업무 목록보다도 더 큰 프롬프트를 만들어, Groq 무료 등급
    //    요청당 토큰 한도(8,000)를 넘기는 실제 원인 중 하나였다(다른 요청보다 SAP 관련 질문에서
    //    유독 빨리 소진된다는 제보와 일치). 다른 크기 설정들과 같은 패턴으로 상한을 둔다.
    window._AI_SAP_MAXLEN_DEFAULT = 6000;
    window.getAiSapMaxLen = function() {
        const v = parseInt(localStorage.getItem('gantt_ai_sap_maxlen'), 10);
        return (v && v >= 500) ? v : window._AI_SAP_MAXLEN_DEFAULT;
    };
    window.setAiSapMaxLen = function(v) {
        localStorage.setItem('gantt_ai_sap_maxlen', String(v));
    };

    // 💡 [2026-08-27 신규] AI 업무분석(메일 분석)이 Gemini에게 보내는 메일 본문 최대 글자 수 — 원래
    //    토큰·응답시간 보호를 위해 2000자로 하드코딩돼 있던 값(analyzeBtn 클릭 시/msCallGemini 자동수집
    //    둘 다 동일)을 위 업무 상세내용 설정과 같은 방식으로 사용자가 직접 조절할 수 있게 함.
    window._AI_MAIL_MAXLEN_DEFAULT = 2000;
    window.getAiMailMaxLen = function() {
        const v = parseInt(localStorage.getItem('gantt_ai_mail_maxlen'), 10);
        return (v && v >= 500) ? v : window._AI_MAIL_MAXLEN_DEFAULT;
    };
