// [분리됨] 원본: js/04-core-app.js 의 1182~2811행 (리팩터링: 파일당 토큰 절약 · 협업용 분리)
// 섹션: project_index.json 메일 자동처리 파이프라인용 경량 프로젝트 인덱스
    // ============================================================
    // 💡 project_index.json — 메일 자동처리 파이프라인용 경량 프로젝트 인덱스
    //    각 프로젝트 저장 시(saveToGoogleDrive 성공 직후) 이 인덱스에 해당 프로젝트
    //    항목만 upsert 한다. Flask 백엔드가 이 파일 하나만 읽어서 메일↔프로젝트를
    //    매칭하므로, 매칭 때마다 전체 프로젝트 파일을 열 필요가 없다.
    //    (사전 협의: ① 저장 시 자동 갱신 A안 채택, Flask 쪽 일 1회 보정 스캔은 백엔드 작업)
    // ============================================================
    const PROJECT_INDEX_FILENAME = 'project_index.json';
    const PRIORITY_CONFIG_FILENAME = 'PriorityScore_Shared.json';

    // 💡 [우선순위 점수] 회사 전체 공유 설정 — 직함별 점수, 긴급키워드 사전, 커트라인
    //    Holidays_Shared.json과 동일한 find/create 패턴
    window._priorityConfigDefault = function() {
        return {
            titleScores: {
                '경영진 (회장·이사·본부장·연구소장)': 10,
                '관리직 (팀장·파트장·섹션리더·감사)': 8,
                '실무직 (매니저·조장·사원)': 5
            },
            externalCustomerScore: 10,   // 발신자 도메인이 kortek.co.kr이 아니면 가산
            urgentKeywords: [
                { word: '긴급', score: 8 },
                { word: '중요', score: 6 },
                { word: '공지', score: 4 },
                { word: '알림', score: 3 }
            ],
            toMeScore: 10,     // 내가 To(직접수신)
            ccMeScore: 3,      // 내가 Cc(참조)
            importanceHighScore: 5,  // 발신자가 Outlook 등에서 '중요! 높음'으로 표시
            cutline: 50        // 💡 이 점수 이상이면 우선순위 높음으로 표시 — PM이 UI에서 직접 조정
        };
    };

    window.findPriorityConfigFile = async function(token) {
        const folderId = await window.getOrCreateConfigFolder(token);
        return window._findOrMigrateFile(token, PRIORITY_CONFIG_FILENAME, folderId);
    };

    window.loadPriorityConfig = async function() {
        try {
            const tokenObj = gapi.client.getToken();
            const token = (tokenObj ? tokenObj.access_token : null) || window.googleAccessToken;
            if (!token) return window._priorityConfigDefault();
            const fileId = await window.findPriorityConfigFile(token);
            if (!fileId) return window._priorityConfigDefault();
            const res = await fetch(`https://www.googleapis.com/drive/v3/files/${fileId}?alt=media&supportsAllDrives=true`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            const data = await res.json();
            // 누락 필드는 기본값으로 보강 (신규 필드 추가돼도 기존 저장 파일과 호환)
            const merged = Object.assign(window._priorityConfigDefault(), data);
            // 💡 1회성 마이그레이션 — localStorage 중요 키워드 → urgentKeywords로 이전
            const legacyKw = localStorage.getItem('mail_global_important_kw');
            if (legacyKw) {
                const legacyList = legacyKw.split(',').map(s => s.trim()).filter(Boolean);
                const existing = (merged.urgentKeywords || []).map(k => k.word.toLowerCase());
                legacyList.forEach(word => {
                    if (!existing.includes(word.toLowerCase())) {
                        merged.urgentKeywords.push({ word, score: 7 });
                    }
                });
                localStorage.removeItem('mail_global_important_kw');
                window.savePriorityConfig(merged); // fire-and-forget
                console.log(`💡 중요 키워드 마이그레이션 완료: ${legacyList.join(', ')}`);
            }
            return merged;
        } catch(e) { console.warn('PriorityScore_Shared.json 로드 실패, 기본값 사용:', e); return window._priorityConfigDefault(); }
    };

    window.savePriorityConfig = async function(config) {
        try {
            const tokenObj = gapi.client.getToken();
            const token = (tokenObj ? tokenObj.access_token : null) || window.googleAccessToken;
            if (!token) return false;
            const fileId = await window.findPriorityConfigFile(token);
            const body = JSON.stringify(config);
            if (fileId) {
                await fetch(`https://www.googleapis.com/upload/drive/v3/files/${fileId}?uploadType=media&supportsAllDrives=true`, {
                    method: 'PATCH',
                    headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
                    body: body
                });
            } else {
                const folderId = await window.getOrCreateConfigFolder(token);
                const boundary = 'priority_config_boundary';
                const metadata = { name: PRIORITY_CONFIG_FILENAME, mimeType: 'application/json', parents: [folderId] };
                const multipartBody = "\r\n--" + boundary + "\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n" + JSON.stringify(metadata)
                    + "\r\n--" + boundary + "\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n" + body
                    + "\r\n--" + boundary + "--";
                await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&supportsAllDrives=true', {
                    method: 'POST',
                    headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': `multipart/related; boundary="${boundary}"` },
                    body: multipartBody
                });
            }
            return true;
        } catch(e) { console.error('PriorityScore_Shared.json 저장 실패:', e); return false; }
    };

    // 💡 [성능 수정] AddressBook._driveFileId/폴더 캐시와 동일한 이유 — 이 파일 ID는 세션 중 바뀌지 않는데,
    //    캐시가 없어서 저장(updateProjectIndexEntry)할 때마다 매번 files.list 조회(최대 2번, 루트 이동
    //    마이그레이션까지 겹치면 3번)를 새로 하고 있었다. "저장 한 번에 API를 몇 번이나 두드리냐"는
    //    질문의 답 중 하나 — 이 조회만 캐싱해도 저장마다 1~2콜이 줄어든다.
    window._projectIndexFileId = null;
    window.findProjectIndexFile = async function(token) {
        if (window._projectIndexFileId) return window._projectIndexFileId;
        const folderId = await window.getOrCreateConfigFolder(token);
        const id = await window._findOrMigrateFile2(token, PROJECT_INDEX_FILENAME, folderId, {
            merge: function(contents) {
                const byId = {}; const order = [];
                contents.forEach(function(data) {
                    ((data && Array.isArray(data.projects)) ? data.projects : []).forEach(function(p) {
                        const key = p && p.drive_file_id;
                        if (key && !byId[key]) { byId[key] = p; order.push(key); }
                    });
                });
                return Object.assign({}, contents[0] || {}, { projects: order.map(function(k) { return byId[k]; }) });
            }
        });
        if (id) window._projectIndexFileId = id;
        return id;
    };

    // 쉼표로 구분된 메일키워드 문자열 → 정제된 배열 (공백 제거, 빈 항목 제거, 중복 제거)
    window._parseMailKeywords = function(raw) {
        if (!raw) return [];
        const seen = new Set();
        raw.split(',').forEach(function(s) {
            const v = s.trim();
            if (v) seen.add(v);
        });
        return Array.from(seen);
    };

    // 💡 [2026-08-29 신규] "발신인 이름만으로 오매칭됐다"는 지적 대응 — 사람이 보내는 메일에는 본인
    //    이름이 서명란에 항상 등장하므로, 그 사람 이름이 어느 프로젝트의 "메일키워드"에 등록돼 있으면
    //    그 사람이 보내는 모든 메일(내용과 무관하게)이 그 프로젝트로 자동 매칭돼버린다. 이미
    //    _msSuggestKeywordsForUnmatched(20195줄 부근)가 "키워드 제안" 단계에서 주소록 이름을 걸러내는
    //    knownNameTokens 로직을 갖고 있었지만, 그건 ①AI가 아직 못 찾은 메일에서 "새 키워드를 제안할 때"만
    //    적용되고 ②영문 패턴(A-Z 정규식)만 훑어서 한글 이름("박용훈")은 애초에 후보로도 안 잡혔다 —
    //    그래서 "메일키워드" 칸에 누군가(예: 담당자 본인)가 직접 한글 이름을 수동으로 입력해두면 이 필터를
    //    완전히 우회해서 그대로 매칭에 쓰였다. 여기서는 실제로 "이 사람이 보낸 메일과 매칭시킬 키워드
    //    목록"을 만드는 지점(buildProjectIndexEntry) 자체에서 주소록에 등록된 이름과 겹치는 키워드를
    //    걸러내서, 어떤 경로로 이름이 끼어들었든(수동 입력·붙여넣기·향후 다른 자동 제안 경로) 매칭에는
    //    절대 안 쓰이게 막는다. Summary 탭의 "메일키워드" 입력값 자체는 지우지 않음 — 매칭에서만 뺀다.
    // ⚡ [2026-11-30] book 을 넘기면 주소록을 다시 읽지 않는다(js/74 판정이 낱말마다 부른다 — 부를 때마다 localStorage JSON 을 풀었다).
    // ⚡ [2026-12-02 측정] 그래도 낱말 하나마다 주소록 415명 × (이름·영문이름) 을 split 하며 훑었다 — 메일 판정 한 번의
    //    식별자 만들기에서 이 함수가 799번 불려 **97ms / 127ms**(판정 시간의 76%, tests/route-judge-timing). 앱에선 배치가
    //    한 건 늘 때마다 다시 만들어 판정 한 번 1~2초(시작 측정기 2026-12-02 09:06 기록: 사전 판정 22번 합 10.3초).
    //    → 주소록 배열마다 "이름 전체 + 띄어쓰기·쉼표로 나눈 낱말" 집합을 **한 번** 만들어 둔다(WeakMap, 배열이 바뀌면 다시).
    //    판정은 예전과 한 글자도 같다: t 가 어떤 이름 전체와 같거나, 그 이름을 [\s,]+ 로 나눈 낱말 중 하나와 같으면 true.
    //    book 을 안 넘긴 호출은 주소록 원문(localStorage 문자열)이 같으면 같은 집합을 쓴다.
    const _msPersonIdx = (typeof WeakMap === 'function') ? new WeakMap() : null;
    let _msPersonRaw = { raw: null, set: null };
    function _msPersonSetOf(book) {
        const set = new Set();
        for (let i = 0; i < book.length; i++) {
            const p = book[i];
            if (!p) continue;
            for (const n of [p.name, p.nameEn]) {
                const full = String(n || '').trim().toLowerCase();
                if (!full) continue;
                set.add(full);
                full.split(/[\s,]+/).forEach(function(w) { if (w) set.add(w); });
            }
        }
        return set;
    }
    window._msIsKnownPersonName = function(token, book) {
        const t = String(token || '').trim().toLowerCase();
        if (!t) return false;
        let set = null;
        if (Array.isArray(book)) {
            set = _msPersonIdx ? _msPersonIdx.get(book) : null;
            if (!set || set.__n !== book.length) { set = _msPersonSetOf(book); set.__n = book.length; if (_msPersonIdx) _msPersonIdx.set(book, set); }
        } else {
            let raw = null;
            try { raw = localStorage.getItem((window.AddressBook && window.AddressBook.KEY) || 'gantt_address_book_shared'); } catch (e) { raw = null; }
            if (raw != null && _msPersonRaw.raw === raw && _msPersonRaw.set) set = _msPersonRaw.set;
            else {
                const bk = (window.AddressBook && window.AddressBook.load) ? window.AddressBook.load() : [];
                set = _msPersonSetOf(Array.isArray(bk) ? bk : []);
                _msPersonRaw = { raw: raw, set: raw != null ? set : null };
            }
        }
        return set.has(t);
    };

    // 현재 열려 있는 프로젝트의 인덱스 항목 생성 (모델/고객사/담당자/인치 4필드 + 커스텀 키워드)
    // 💡 [긴급 버그 수정] pmOverride를 안 넘기면 window.projectMeta(전역, 실시간)를 읽는데, 이 함수의
    //    호출부(updateProjectIndexEntry)에 await가 여러 번 있어서 그 사이 다른 프로젝트로 시트가
    //    전환되면 "옛 프로젝트의 driveFileId"에 "이미 바뀐 새 프로젝트의 projectMeta"가 합쳐져
    //    project_index.json에 저장되는 사고가 실제로 있었음(파일명↔모델명이 서로 안 맞는 항목들로 확인됨).
    //    호출부에서 await 전에 미리 캡처한 스냅샷을 pmOverride로 넘겨서 이 드리프트를 원천 차단한다.
    // 💡 [버그 수정 2026-09-06] 사용자 제보: "SHUFFLER는 4.3"/3.0"로 프로젝트가 2개 분리돼 있는데
    //    토픽 프로파일이 하나의 프로젝트로 얘기한다". 실제 project_index.json을 확인한 결과 두 SHUFFLER
    //    항목 모두 inch 필드가 빈 문자열("")이었음(Summary 탭 "인치"를 안 채워서) — 그러면
    //    _msBuildProjectMatchSection의 후보 목록에 "(4.3인치)"/"(3.0인치)" 표시가 아예 안 붙어서,
    //    모델명이 똑같은 "SHUFFLER" 두 후보를 AI가 구별할 유일한 공식 근거("인치로 구별하세요" 지시)가
    //    무력화된다. 다른 프로젝트도 대부분 inch가 비어있었지만(STELLAR32만 유일하게 채워져 있었음)
    //    모델명이 서로 달라 지금까지는 우연히 문제가 안 드러났을 뿐 — 같은 모델명을 크기만 다르게 쓰는
    //    프로젝트가 또 생기면 언제든 재발할 수 있는 구조적 위험이었음.
    //    → Summary 탭에 인치를 안 채워도, 파일명 규칙("고객사_모델_인치.json")에서 마지막 숫자를
    //    최소한의 안전망으로 추출해 채운다(Summary 탭 값이 있으면 그게 항상 우선).
    function _inchFromFileName(fileName) {
        const m = String(fileName || '').match(/_([0-9]+(?:\.[0-9]+)?)\.json$/i);
        if (!m) return '';
        const n = parseFloat(m[1]);
        return isNaN(n) ? '' : String(n);
    }
    // 💡 [2026-09-06] 15b-mail-server-tab-1.js의 _msLoadProjectIndex()가 "이미 Drive에 저장된 채로
    //    남아있는" 구버전 인덱스 항목(인치를 채우기 전에 저장된 것들 — 이 파일이 다시 저장돼야만
    //    갱신됨)의 inch를 읽기 시점에 즉석으로 보정할 수 있도록 전역에 노출.
    window._inchFromFileName = _inchFromFileName;
    // 🔍 [2026-11-24] 검색용 멤버·제품군 — 색인 만들기(buildProjectIndexEntry)와 "색인 갱신이 필요한가"
    //    감시(saveData 스냅샷) 두 곳이 **같은 함수**를 쓴다(따로 계산하면 감시가 변경을 놓친다).
    //    멤버 = projectMeta 의 '…담당자' 칸 전부 · 제품군 = tabData.mcUnits ∪ 모델 카드 unitId
    //    (⚠️ pm.models 엔 unitId 가 없다 — 실측. 모델 카드는 tabData.projectModels 다.)
    //    tools/backfill-index-meta.py 에 같은 식의 파이썬 사본이 있다 — 바꾸면 같이.
    window._indexMembersOf = function(pm) {
        pm = pm || {};
        return Array.from(new Set(Object.keys(pm).filter(function(k) { return /담당자$/.test(k); })
            .map(function(k) { return String(pm[k] || '').trim(); }).filter(Boolean)));
    };
    window._indexUnitsOf = function(td) {
        td = td || {};
        const u = [].concat(td.mcUnits || [], (td.projectModels || []).map(function(m) { return m && m.unitId; }));
        return Array.from(new Set(u.map(function(x) { return String(x || '').trim(); }).filter(Boolean)));
    };
    // 🔢 [2026-12-15 사용자 신고 "요약 페이지에 PN 이 있는데 새 프로젝트로 제안된다"] 모델 #2·#3 의 KTK PN·모델명·프로젝트 코드가
    //    색인에 없었다(모델#1 만 — 실측 STELLAR32 502573·502572). ids = 매칭 단서(키워드), codes = "이미 아는 번호"(새 프로젝트 제안용, 전 모델).
    //    ⚠️ 매칭 단서는 **그 모델만의 프로젝트 코드가 있는 모델만** — 부품 단종 검토처럼 남의 제품 PN 을 모델 칸에 늘어놓은 프로젝트가 있어
    //    (실측 MediaTek Scaler: K43·K2·HORIZON 의 PN 6개, 모델 7개가 코드 G2601EC 하나를 같이 쓴다) 다 넣으면 그 제품 메일이 헷갈린다. tools/backfill-index-meta.py 에 파이썬 사본이 있다.
    window._indexModelCodesOf = function(pm) {
        pm = pm || {};
        const ms = (pm.models || []).filter(Boolean);
        const ids = [], codes = [];
        const pc = function(m) { return String(m.프로젝트코드 || '').trim(); };
        ms.forEach(function(m) {
            if (pc(m) && ms.filter(function(x) { return pc(x) === pc(m); }).length === 1) {
                [m.프로젝트코드, m.KTKPN, m.KTK모델명, m.PN_모델명].forEach(function(v) { v = String(v || '').trim(); if (v) ids.push(v); });
            }
        });
        ms.concat([pm]).forEach(function(m) {
            (([m.KTKPN, m.PN_모델명, m.KTK모델명].join(' ')).match(/(?<!\d)\d{6}(?!\d)/g) || []).forEach(function(c) { codes.push(c); });
        });
        return { ids: Array.from(new Set(ids)), codes: Array.from(new Set(codes)) };
    };
    window.buildProjectIndexEntry = function(driveFileId, dynamicFileName, pmOverride, materialsOverride, jiraKeywordsOverride, themeColorOverride, unitsOverride) {
        const pm = pmOverride || window.projectMeta || {};
        // 💡 [2026-11-12] 고객사 칸은 2026-10-22부터 "고객사>프로젝트명(>세부모델)"처럼 여러 단을
        //    한 칸에 담는다(파일명 조립이 이 칸 하나로 고정됨 — updatePrintTitle 참고). 그래서 첫
        //    조각(고객사명)만 매칭 키워드에서 뺀다 — 한 고객사가 여러 프로젝트를 가진 경우
        //    (예: LNW의 STELLAR32/OBSIDIAN) 전부 후보로 묶여버려 변별력이 없기 때문. 나머지 조각
        //    (프로젝트명·세부모델)은 이 프로젝트를 구체적으로 특정하는 정보라 키워드에 넣는다.
        //    ⚠️ 예전엔 고객사 칸 전체를 통째로 뺐는데, KTK PN이 아직 없는 draft(RFQ·견적) 단계
        //    프로젝트는 모델명/고객모델명도 비어 있어 매칭 키워드가 하나도 안 남는 사각지대가 있었다
        //    (업무 보관함에 "LNW>K43 EC>DV430QUB-PL0"처럼 고객사 원문 그대로가 매칭 라벨로
        //    새던 것도 같은 원인 — model이 비어 _tiProjectOf가 customer로 폴백).
        const customerSegs = String(pm.고객사 || '').split('>').map(function(s) { return s.trim(); }).filter(Boolean);
        const customerProjectParts = customerSegs.slice(1); // [0]=고객사명(제외), 나머지=프로젝트명/세부모델
        // 🆕 [2026-11-12, 사용자 제보] pm.models(모델이 여러 개인 프로젝트, js/22g)가 있으면 각
        //    모델의 고객모델명·명칭도 키워드에 전부 넣는다 — 위 baseFields는 모델#1(pm.모델명/
        //    고객모델명)만 담아서, 메일이 모델#2·#3 얘기만 하면(예: "Stellar Topper") Stage 1
        //    후보 필터링에서부터 걸러질 수 있었다(실측: LNW>STELLAR32 모델#3 1647180-13P50/TOPPER).
        const hasMultiModel = (pm.models || []).length > 1;
        const multiModelKeywords = hasMultiModel
            ? pm.models.flatMap(function(m) { return [m && m.고객모델명, m && m.프로젝트명칭].filter(Boolean); })
            : [];
        const modelCodes = window._indexModelCodesOf(pm);
        // 🆕 [2026-11-17, 사용자 요청] 프로젝트코드·KTK PN·KTK모델명·PN_모델명도 매칭 키워드에 —
        //    전부 이 프로젝트 하나만 가리키는 구체적인 코드라(공용 부품 PN과 달리) 변별력 있는
        //    정보다. SAP/승인원 등 사내 문서는 모델명보다 이 코드들로 메일 본문을 적는 경우가 많다.
        const baseFields = [pm.모델명, pm.고객모델명, pm.인치, pm.프로젝트명, pm.프로젝트코드, pm.KTKPN, pm.KTK모델명, pm.PN_모델명]
            .concat(customerProjectParts)
            .concat(multiModelKeywords).concat(hasMultiModel ? modelCodes.ids : []).filter(Boolean);
        // 💡 [2026-08-29 버그 수정] "발신인 이름만으로 오매칭됐다"는 지적 — 메일키워드 칸에 사람 이름이
        //    (직접 입력 등으로) 들어가 있으면, 그 사람이 보내는 모든 메일이 서명란 때문에 내용과 무관하게
        //    이 프로젝트로 매칭돼버린다. 주소록에 등록된 이름과 겹치는 항목은 매칭용 키워드에서 제외
        //    (Summary 탭 입력값 자체는 그대로 둠 — window._msIsKnownPersonName 참고).
        const customKeywords = window._parseMailKeywords(pm.메일키워드).filter(function(kw) { return !window._msIsKnownPersonName(kw); });
        // 💡 [2026-08-20] "분석용" 체크된 주요 자재의 PN/설명도 매칭 키워드로 편입 — 공용 부품은
        //    체크 안 하는 게 원칙이므로, 여기 들어오는 건 이 프로젝트를 특정할 만한 것들만 남음.
        const materials = materialsOverride || (window.tabData && window.tabData.projectMaterials) || [];
        const materialKeywords = materials
            .filter(function(m) { return m && m.useForAnalysis; })
            .flatMap(function(m) { return [m.ktkPn, m.description].filter(Boolean); });
        // 🆕 [2026-11-17, 사용자 요청] JIRA 프로젝트 코드도 매칭 키워드에 — JIRA 알림 메일(이슈 키,
        //    예: GABJO-1)은 본문에 모델명 없이 이슈 키만 있는 경우가 많아, 그 프로젝트 코드(GABJO)를
        //    모르면 Stage 1 후보 필터링에서부터 빠져 "애매합니다"로 대기에 쌓인다(실측 사례:
        //    TSP Tail 접촉 Risk 검토 — JIRA 알림인데 매칭 신뢰도 '하'로 대기). 모델(제품구분자)별
        //    연결(tabData.jiraLinksByUnit[unit].projectKey, js/70)을 전부 모아 넣는다.
        const jiraKeywords = jiraKeywordsOverride
            || (window._jiraProjectKeysOf ? window._jiraProjectKeysOf((window.tabData || {}).jiraLinksByUnit) : []);
        // 🚫 [2026-12-02 사용자 요청] 메일 제외 키워드 — 사람이 "이 단어가 든 메일은 이 프로젝트로 받지 않음"으로 적은 단어.
        //    매칭 키워드에 같은 말(글자·대소문자·기호 무시)이 있으면 빼고, 판정기(js/74)가 excludeKeywords 로 후보에서 뺀다.
        const excludeKeywords = window._parseMailKeywords(pm.메일제외키워드);
        const _exNorm = {};
        excludeKeywords.forEach(function(w) { _exNorm[String(w).toLowerCase().replace(/[^0-9a-z가-힣]+/g, '')] = 1; });
        const keywords = Array.from(new Set(baseFields.concat(customKeywords).concat(materialKeywords).concat(jiraKeywords)))
            .filter(function(k) { return !_exNorm[String(k).toLowerCase().replace(/[^0-9a-z가-힣]+/g, '')]; });
        // ✅ [토픽 프로파일] 프로파일은 한 번만 읽어서 아래 네 필드가 같이 쓴다
        //    (예전엔 topicKeywords IIFE 안에서만 읽었음)
        const _topicProf = (window._getTopicProfile && window._getTopicProfile(driveFileId)) || null;
        return {
            drive_file_id: driveFileId,
            file_name: dynamicFileName,
            // 💡 [2026-11-12] draft 단계(모델명/고객모델명 미입력)는 고객사 칸에서 뽑은 프로젝트명/
            //    세부모델로 폴백 — model||customer 폴백 패턴을 쓰는 곳(_tiProjectOf 등 30여 곳)이
            //    전부 고객사 원문 통째("LNW>K43 EC>DV430QUB-PL0") 대신 깔끔한 라벨을 받는다.
            // 🆕 [2026-11-12 2차, 사용자 제보] 모델이 여러 개면 모델#1 번호("1641445-ALT1") 하나로
            //    전체 프로젝트를 대표시키지 않는다 — 업무 보관함 그룹 라벨 등 이 필드를 쓰는 곳이
            //    전부 모델#1만 보여줘서 "대표 모델명 말고 고객사>프로젝트명 기준으로 쓰라고 했는데
            //    아직도 그런다"는 재제보가 있었다. 모델 2개 이상이면 고객사 칸의 프로젝트명
            //    (customerProjectParts, 예: "STELLAR32")을 우선하고, 1개뿐이면 그 모델 번호를
            //    그대로 쓴다(단일모델 프로젝트는 기존 동작 불변).
            // 🆕 [2026-11-19, 사용자 제보 "STELLAR는 고쳤는데 확대 적용이 안 됨"] 위 수정은
            //    모델이 "여러 개"일 때만 번호 대신 이름을 썼다 — LNW_SHUFFLER(모델 1개, 고객모델명
            //    "1640994-ALT1")처럼 **모델이 하나뿐인데 그 하나가 번호**인 경우는 그대로 번호가
            //    업무 보관함 그룹 라벨로 샜다. 같은 원칙을 단일모델에도 넓힌다 — 고객모델명이
            //    "숫자 5자리 이상 + 하이픈/언더스코어"(순수 코드·PN 패턴, 예: "1640994-ALT1")로
            //    보이고 고객사 칸에 프로젝트명(SHUFFLER 등)이 있으면 그 이름을 우선한다.
            //    "KGP-4"·"55J-R1500"처럼 글자로 시작하는 짧은 제품코드는 안 걸린다(숫자로 시작하는
            //    5자리+ 패턴만 코드로 본다) — 실제 모델명들을 전수로 맞춰본 패턴.
            model: (function() {
                var custPart = customerProjectParts.join(' ');
                var repName = pm.모델명 || pm.고객모델명 || '';
                if (hasMultiModel) return custPart || pm.프로젝트명 || repName || '';
                var looksLikeCode = /^\d{5,}[-_]/.test(String(repName).trim());
                if (looksLikeCode && custPart) return custPart;
                return repName || pm.프로젝트명 || custPart || '';
            })(),
            customer: pm.고객사 || '',
            assignee: pm.프로젝트담당자 || '',
            // 🔧 [2026-11-19 사용자 요청] "프로젝트 불러오기" 목록에 M/E(기구) 담당자를 작게
            //    같이 보여주기 위한 칸 — assignee(PM)와 같은 자리에 같이 싣는다(js/57 이 NAS
            //    모드에서 appProperties.me 로 꺼내 쓴다).
            mech: pm.기구담당자 || '',
            // 🔍 [2026-11-24 사용자 요청] "프로젝트 불러오기" 검색용 — 멤버(…담당자 칸 전부)와
            //    제품군(모델 카드 unitId: MVD·TPR …). 역할 목록을 박지 않고 '담당자'로 끝나는 칸을
            //    전부 모은다(역할이 늘어도 따라온다). 매칭 키워드(keywords)엔 안 넣는다 — 사람 이름은
            //    메일 오매칭의 원흉이다(js/26 `_tpStripPersonNames` 참고).
            members: window._indexMembersOf(pm),
            units: Array.isArray(unitsOverride) ? unitsOverride : window._indexUnitsOf(window.tabData),
            inch: pm.인치 || _inchFromFileName(dynamicFileName) || '',
            keywords: keywords,          // Stage 1 AI 매칭에 사용할 전체 키워드 (4필드 + 커스텀)
            modelCodes: modelCodes.codes,       // 🔢 모든 모델의 6자리 KTK PN — 매칭엔 안 쓰고 '이미 아는 번호'로만(js/74 npKnownTokens)
            excludeKeywords: excludeKeywords,   // 🚫 이 단어가 든 메일은 이 프로젝트로 안 받음(js/74)
            completed: pm.완료여부 === '완료', // 💡 [2026-08-29 신규] 완료 프로젝트 메일 자동매칭 제외용 — _msMatchProjects 참고
            // ✅ [폴더 로드맵] team 필드 — 지금은 Drive 폴더를 건드리지 않고 인덱스에만 팀 구분을 심어둠.
            //    물리적 폴더 분리 전에도 팀별 그룹핑·필터링을 UI에서 쓸 수 있게 하고,
            //    나중에 폴더 분리가 확정되면 이 필드 값을 기준으로 일괄 이동(migration)하면 된다.
            //    Summary 탭 "팀" 항목(pm.팀 또는 pm.개발팀)이 있으면 그 값을 사용한다.
            team: pm.팀 || pm.개발팀 || '',
            // 🎨 [2026-11-04 신규] 목록에서 보여주는 프로젝트 테마색.
            //    Drive 는 이 값을 파일 꼬리표(appProperties)에 달아 뒀는데 NAS 엔 그런 자리가 없다.
            //    여기 같이 실어 두면 저장소가 뭐든 같은 자리에서 읽힌다(NAS 는 js/57 이 여기서 읽는다).
            themeColor: (themeColorOverride != null ? themeColorOverride : (window.tabData || {}).themeColor) || '',   // 🆔 [2026-11-23] 저장 당시 값 우선
            updated_at: new Date().toISOString(),
            // ✅ [토픽 프로파일] project_index.json에 키워드 압축 저장 — 메일 분류 시 추가 Drive 조회 없이 활용
            topicKeywords: (_topicProf && _topicProf.keywords && _topicProf.keywords.length)
                ? _topicProf.keywords.slice(0, 10) : [],
            // ✅ [2026-10-21 신규, 사용자 요청] 요약·현재단계·판별단서도 인덱스에 싣는다.
            //    지금까지 프로파일의 이 세 필드는 getSystemPrompt 래퍼(js/26 맨 아래)를 통해
            //    "지금 열려 있는 프로젝트 1개"에만 주입됐다 — 즉 메일에서 업무를 *추출*할 때의
            //    배경지식으로만 쓰이고, "이 메일이 어느 프로젝트인가"를 고르는 *매칭* 판단에는
            //    키워드 8개만 전달되고 있었다. 가장 변별력 있는 정보(지금 무슨 단계인지, 이
            //    프로젝트 메일을 알아보는 단서가 뭔지)가 정작 매칭에 안 가던 셈.
            //    후보는 Drive를 다시 읽지 않고 이 인덱스만 보므로, 여기 실어야 전 후보에 쓰인다.
            //    ⚠️ 길이 제한은 프롬프트 비대화 방지 — 후보 수만큼 곱해져 들어간다.
            topicSummary: (_topicProf && _topicProf.summary) ? String(_topicProf.summary).slice(0, 160) : '',
            topicPhase: (_topicProf && _topicProf.current_phase) ? String(_topicProf.current_phase).slice(0, 60) : '',
            topicDistinguishers: (_topicProf && _topicProf.distinguishers && _topicProf.distinguishers.length)
                ? _topicProf.distinguishers.slice(0, 4).map(function(d) { return String(d).slice(0, 80); }) : [],
            // 💡 [2026-10-21] 프로파일 생성시각 — 매칭 프롬프트에 "(N개월 전 기준)"으로 노출해서
            //    AI가 낡은 current_phase를 할인해서 보게 한다. 프로파일은 메일이 뜸한 프로젝트에서
            //    몇 달씩 갱신 안 될 수 있는데(js/26 _tpShouldRegen 주석), 단계가 안 맞으면 의심하라는
            //    지시가 프롬프트에 있어서 기준일을 안 주면 낡은 값이 맞는 후보를 탈락시킨다.
            topicGeneratedAt: (_topicProf && _topicProf.ts) ? _topicProf.ts : ''
        };
    };

    // 💡 [팀 그룹핑] 모달 열기 시 project_index.json을 가볍게 읽어 팀 정보를 보강.
    //    appProperties.team이 없는 기존 파일도 인덱스에서 팀을 찾아 표시할 수 있게 함.
    //    5분 캐시 — 같은 세션에서 여러 번 모달을 열어도 중복 API 호출 없음.
    window._piModalCache    = null;
    window._piModalCacheTs  = 0;
    window._loadProjectIndexForModal = async function() {
        const TTL = 5 * 60 * 1000;
        if (window._piModalCache && (Date.now() - window._piModalCacheTs < TTL)) return window._piModalCache;
        try {
            const tokenObj = gapi.client.getToken ? gapi.client.getToken() : null;
            const token = (tokenObj && tokenObj.access_token) || window.googleAccessToken;
            if (!token) return [];
            const indexFileId = await window.findProjectIndexFile(token);
            if (!indexFileId) return [];
            const res = await fetch('https://www.googleapis.com/drive/v3/files/' + indexFileId + '?alt=media&supportsAllDrives=true', { headers: { Authorization: 'Bearer ' + token } });
            if (!res.ok) return [];
            const data = await res.json();
            window._piModalCache   = (data && data.projects) || [];
            window._piModalCacheTs = Date.now();
            return window._piModalCache;
        } catch(e) { return []; }
    };
    // project_index.json 저장 성공 시 캐시 무효화 (updateProjectIndexEntry 뒤에서 호출)
    window._invalidatePiModalCache = function() { window._piModalCache = null; window._piModalCacheTs = 0; };

    // project_index.json을 통째로 읽어와서 해당 프로젝트 항목만 upsert 후 다시 통째로 저장
    // (프로젝트 수가 많지 않은 전제 — 수백 개 넘어가면 서버 사이드 부분갱신 방식으로 전환 필요)
    window.updateProjectIndexEntry = async function(driveFileId, dynamicFileName, snap) {
        // 🆔 [2026-11-23 정밀 점검] **저장 당시 값(snap = saveData 에서 뗀 것)을 받는다.** 예전엔 여기서 live
        //    window.projectMeta 를 찍었는데, 이 함수는 업로드가 **끝난 뒤** 불려서 그 사이 다른 프로젝트를 열면
        //    **그 프로젝트의 정보가 이 driveFileId 항목에 들어갔다**(실측: SHUFFLER 3.0 저장 직후 4.3 을 열자
        //    3.0 항목이 4.3 키워드로 덮였다 · 11-17 MediaTek,Realtek 항목도 같은 모양). 변경 감지(_idxSnap)는 이미
        //    saveData 로 하고 있었는데 쓰는 쪽만 live 를 봤다. snap 이 없으면(옛 호출) 예전처럼 live 로.
        snap = snap || {};
        const pmSnapshot = Object.assign({}, snap.pm || window.projectMeta || {});
        const materialsSnapshot = (snap.materials || ((window.tabData && window.tabData.projectMaterials) || [])).slice();
        const jiraKeywordsSnapshot = snap.jiraKeys || (window._jiraProjectKeysOf
            ? window._jiraProjectKeysOf((window.tabData || {}).jiraLinksByUnit) : []);
        try {
            const tokenObj = gapi.client.getToken();
            const token = (tokenObj ? tokenObj.access_token : null) || window.googleAccessToken;
            if (!token || !driveFileId) return false;

            const indexFileId = await window.findProjectIndexFile(token);
            let indexData = { projects: [] };
            if (indexFileId) {
                const res = await fetch(`https://www.googleapis.com/drive/v3/files/${indexFileId}?alt=media&supportsAllDrives=true`, {
                    headers: { 'Authorization': `Bearer ${token}` }
                });
                const loaded = await res.json();
                // 🛡️ [2026-11-04] 못 읽었으면 **쓰지 않는다.** 예전엔 읽기에 실패해도
                //    `{projects: []}` 를 그대로 들고 내려가 **파일 전체를 덮어썼다** —
                //    다른 프로젝트 항목과 군집 기록이 통째로 날아가는 길이었다(실제로
                //    NAS 색인이 projects 0건이 된 사고가 있었다). 읽기는 됐는데 모양이
                //    아니어도 마찬가지다 — 그건 "비었다"가 아니라 "모르겠다"이다.
                if (!loaded || !Array.isArray(loaded.projects)) {
                    console.error('project_index.json 을 읽지 못해 갱신을 건너뜁니다 — '
                                + '빈 색인으로 덮어쓰지 않습니다(저장 자체는 정상 완료).');
                    return false;
                }
                indexData = loaded;
            }

            const entry = window.buildProjectIndexEntry(driveFileId, dynamicFileName, pmSnapshot, materialsSnapshot, jiraKeywordsSnapshot, snap.themeColor != null ? snap.themeColor : null, Array.isArray(snap.units) ? snap.units : null);
            // 🎯 [2026-11-09] 항목을 찾는 열쇠는 id 하나가 아니다 — **경로**도 본다.
            //    왜: NAS 모드에선 한 경로에 옛 Drive id 가 여럿 걸려 있고(이사 때 이름이 겹친 파일),
            //    목록이 내놓는 "승자" id 는 **파일 이름이 바뀌는 순간 뒤바뀐다**(`remapIdPath`).
            //    id 로만 찾으면 그때 항목을 **못 찾아 하나를 더 밀어 넣고**(같은 프로젝트가 색인에 둘),
            //    둘 중 하나는 어느 live 파일과도 안 맞아 "유령"으로 보인다 → 목록에서 담당자·팀·색이
            //    전부 빈 **"미지정"**. 실제로 `고객사>프로젝트명` 을 고쳐 저장할 때마다 재발했다.
            //    → 같은 경로를 가리키는 항목이면 **그 항목을 고쳐 쓴다**(id 도 지금 승자로 자동 교정).
            //    ⚠️ 이름으로는 찾지 않는다 — 팀이 다른 두 프로젝트가 같은 파일 이름일 수 있다.
            const relOfId = window._storageRelOfId || null;      // NAS 모드에만 있다(Drive 는 id 가 안 바뀐다)
            const myRel = relOfId ? relOfId(driveFileId) : '';
            let idx = indexData.projects.findIndex(function(p) { return p.drive_file_id === driveFileId; });
            if (idx === -1 && myRel) {
                idx = indexData.projects.findIndex(function(p) { return relOfId(p.drive_file_id) === myRel; });
                if (idx !== -1) {
                    console.log('project_index: 같은 경로의 항목을 id 대신 경로로 찾아 고쳐 씁니다 — '
                              + indexData.projects[idx].drive_file_id + ' → ' + driveFileId);
                }
            }
            if (idx === -1) indexData.projects.push(entry);
            else indexData.projects[idx] = entry;
            // 🧹 같은 경로를 가리키는 항목이 이미 여럿이면(옛 js 가 돌던 PC 가 만들어 둔 것) 하나로 모은다.
            //    남기는 건 방금 쓴 것 하나 — 경로를 모르는 항목(Drive 모드·지도에 없는 id)은 안 건드린다.
            if (myRel) {
                const before = indexData.projects.length;
                indexData.projects = indexData.projects.filter(function(p) {
                    return p === entry || p.drive_file_id === driveFileId || relOfId(p.drive_file_id) !== myRel;
                });
                if (indexData.projects.length !== before) {
                    console.log('project_index: 같은 경로를 가리키는 중복 항목 '
                              + (before - indexData.projects.length) + '건을 하나로 모았습니다 — ' + myRel);
                }
            }

            const body = JSON.stringify(indexData);
            if (indexFileId) {
                await fetch(`https://www.googleapis.com/upload/drive/v3/files/${indexFileId}?uploadType=media&supportsAllDrives=true`, {
                    method: 'PATCH',
                    headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
                    body: body
                });
            } else {
                const folderId = await window.getOrCreateConfigFolder(token);
                const boundary = 'proj_index_boundary';
                const metadata = { name: PROJECT_INDEX_FILENAME, mimeType: 'application/json', parents: [folderId] };
                const multipartBody = "\r\n--" + boundary + "\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n" + JSON.stringify(metadata)
                    + "\r\n--" + boundary + "\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n" + body
                    + "\r\n--" + boundary + "--";
                const createRes = await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&supportsAllDrives=true&fields=id', {
                    method: 'POST',
                    headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': `multipart/related; boundary="${boundary}"` },
                    body: multipartBody
                });
                const created = await createRes.json();
                if (created && created.id) window._projectIndexFileId = created.id; // 💡 방금 만든 파일 ID를 캐시에 반영
            }
            if (window._invalidatePiModalCache) window._invalidatePiModalCache(); // 팀 그룹핑 캐시 무효화
            // 🆕 [2026-12-03 사용자 제보 "프로젝트를 새로 만든 뒤 재판정을 눌러도 배치 안 됨"] 메일 판정 후보 캐시(5분)도 버린다 —
            //    안 버리면 방금 만든(또는 키워드를 고친) 프로젝트가 5분 동안 후보에 없어서 재판정이 그 프로젝트를 못 본다.
            window._projectIndexCache = { data: null, at: 0 };
            if (window.mailRouteTeamCandsReset) window.mailRouteTeamCandsReset();
            return true;
        } catch (err) { console.error('project_index.json 갱신 실패 (메일 자동처리 매칭에 영향 — 저장 자체는 정상 완료됨):', err); return false; }
    };

    // 💡 화면/데이터를 빈 상태로 초기화 (확인창 없이) — startNewProject과 [멀티시트] 마지막 시트를 닫았을 때 공용으로 사용
    window._resetToBlankNoConfirm = function(skipModal) {
        globalData = []; existingDevStages = []; filterColumns = []; currentFilters = {}; window.projectDistributions = [];
        colIdx = { no: -1, bogo: -1, start: -1, plan: -1, period: -1, dur1: -1, dur2: -1, dur3: -1, dur4: -1, assignee: -1, taskType1: -1, taskType2: -1, taskType3: -1, taskType4: -1, status: -1, customer: -1, model: -1, inch: -1, devStage: -1, content: -1, answer: -1, chart: -1, wbs: -1 };
        window.changeLogs = []; window.lastSavedLogCount = 0;
        window.currentDriveFileId = null; window.currentDriveFileName = null;
        window.projectMeta = {}; window.tabData = {};
        window._compareTargetId = null;
        if (window.loadScheduleBaselines) window.loadScheduleBaselines(); // 💡 [버그 수정] 프로젝트별 계획 분리

        if (typeof renderTable === 'function') renderTable(globalData);
        if (window.clearAllTabFields) window.clearAllTabFields(); // 💡 Summary/Brief SPEC/M.C Table/Address까지 함께 비움
        window.updateCurrentFileLabel();
        window.renderSheetTabsBar();
        if (!skipModal) document.getElementById('new-project-modal-overlay').style.display = 'flex';
    };

    // 💡 새 프로젝트 시작: 현재 화면/데이터를 완전히 초기화 (Gantt + 다른 모든 탭) — [멀티시트] 새 빈 시트로 추가
    //    🔒 [설계 변경] 비밀번호 보호를 "이 버튼을 눌렀을 때"가 아니라, 실제로 새 드라이브 파일이
    //    "생성되는 순간"(_saveToGoogleDriveRaw, !fileId일 때)으로 옮겼다. 예전엔 이 버튼에만 걸려있어서,
    //    버튼을 거치지 않고 그냥 초기/빈 상태(프로젝트 아무것도 없거나 전부 닫은 상태)에서 곧바로
    //    타이핑하거나 엑셀을 드래그해 저장하면 비밀번호 확인 없이 새 프로젝트가 등록되는 구멍이 있었다.
    //    "새 프로젝트 만들기"라는 화면 초기화 자체는 아직 아무것도 만든 게 아니므로(저장 전까지는
    //    로컬 뷰만 비우는 것) 여기서는 더 이상 비밀번호를 묻지 않고, 실제로 등록(첫 저장)될 때 막는다.
    // 💡 [2026-09-03] startNewProject는 28-new-project-wizard.js가 로드된 후 래핑됨.
    //    여기서는 래핑 전 기본 구현만 정의 — 위자드 없이도 동작하도록 폴백으로 유지.
    window.startNewProject = function() {
        if (!confirm(window._t('현재 화면의 내용을 모두 지우고(간트/Summary/Customer SPEC/M.C Table/Address 포함) 새 프로젝트를 시작하시겠습니까?\n(저장하지 않은 변경사항은 사라집니다)', 'Clear all data (Gantt/Summary/Customer SPEC/M.C Table/Address) and start a new project?\n(Unsaved changes will be lost)'))) return;
        window._openAsNewSheet('new_' + Date.now(), null, null);
        window._resetToBlankNoConfirm();
    };

    // ═══════════════════════════════════════════════════════════
    // 🚀 [새 프로젝트 자동 시작] "참조 엑셀 다운로드 → 작성 → 화면에 드래그"를 수동으로 하는 기존 방식은
    //    그대로 두고, 구글 드라이브 연동이 이미 되어 있는 사용자는 참조 엑셀을 바로 가져와 화면에
    //    반영할 수 있게 한다. (다운로드/재업로드 왕복 없이, 이미 화면에 있는 handleFiles() 가져오기
    //    파이프라인을 그대로 재사용 — 드래그로 불러온 것과 완전히 동일하게 처리됨)
    // ═══════════════════════════════════════════════════════════
    window.REFERENCE_SHEET_ID = '1lhg8Usuj-SP9Bsp_gs8Cnz9jnvQF3D7T';   // 드라이브 모드(옛 경로)
    window.REFERENCE_NAS_REL  = 'Reference/Reference.xlsx';            // NAS 모드 — 옮기면 여기만 고친다

    // ═══════════════════════════════════════════════════════════════════════
    // 📗 [2026-11-04] 참조 엑셀 **한 곳에서만** 받아온다 — NAS 우선, 드라이브는 옛 모드용.
    //
    //   · 왜: 참조 엑셀을 쓰는 곳이 둘이다 — 새 프로젝트 "🚀 자동으로 가져오기"(워크북 전체)와
    //     Customer SPEC 표준 서식 채우기(js/43, 시트 하나만). 둘이 **각자 드라이브를 불렀고**,
    //     저장소가 NAS 로 넘어간 뒤 **양쪽 다 조용히 실패**했다(2026-11-04).
    //   · 받는 방법은 모드마다 다르지만 **결과는 같은 xlsx Blob** 이라, 그 차이만 여기서 흡수한다.
    //   · ⚠️ NAS 읽기는 캐시하지 않는다(`no-store` + `_cb` 난수) — 브라우저가 옛 사본을 돌려줘
    //     색인이 통째로 날아간 적이 있다(docs/nas-dsm.md).
    //   · ⚠️ 받은 바이트가 정말 xlsx 인지 **앞 2바이트(PK)로 확인**한다. DSM 은 없는 파일에도
    //     HTML 오류 페이지를 돌려주는 버릇이 있어, 그대로 넘기면 XLSX.read 가 엉뚱한 오류를 낸다.
    //   · 실패는 **사람이 읽을 문장**으로 던진다 — 부르는 쪽이 그대로 보여준다.
    // ═══════════════════════════════════════════════════════════════════════
    window._refExcelBlob = async function() {
        const mode = window._storageMode ? window._storageMode() : 'drive';

        if (mode === 'nas') {
            const url = 'http://127.0.0.1:5000/nas/app/get?rel='
                      + encodeURIComponent(window.REFERENCE_NAS_REL) + '&_cb=' + Math.random().toString(36).slice(2);
            let res;
            try {
                res = await fetch(url, { cache: 'no-store' });
            } catch (e) {
                throw new Error(window._t(
                    '백엔드가 꺼져 있어 참조 엑셀을 받지 못했습니다(kortek_backend 를 실행해주세요).',
                    'The backend is not running, so the reference Excel could not be fetched.'));
            }
            if (!res.ok) {
                let detail = '';
                try { const j = await res.json(); detail = (j && j.message) || ''; } catch (e) { /* ignore */ }
                throw new Error(window._t(
                    'NAS 에서 참조 엑셀을 찾지 못했습니다 (' + window.REFERENCE_NAS_REL + ')' + (detail ? ' — ' + detail : ''),
                    'The reference Excel was not found on the NAS (' + window.REFERENCE_NAS_REL + ')' + (detail ? ' — ' + detail : '')));
            }
            const blob = await res.blob();
            const head = new Uint8Array(await blob.slice(0, 2).arrayBuffer());
            if (head[0] !== 0x50 || head[1] !== 0x4B) {   // 'PK' = xlsx(zip)
                throw new Error(window._t(
                    'NAS 에서 받은 참조 엑셀이 엑셀 파일이 아닙니다 — 경로를 확인해주세요 (' + window.REFERENCE_NAS_REL + ')',
                    'What came back from the NAS is not an Excel file — check the path (' + window.REFERENCE_NAS_REL + ')'));
            }
            return blob;
        }

        // ── 드라이브(또는 미러) 모드 — 옛 경로 그대로 ──────────────────────────
        const tokenObj = (typeof gapi !== 'undefined' && gapi.client) ? gapi.client.getToken() : null;
        const token = (tokenObj ? tokenObj.access_token : null) || window.googleAccessToken;
        if (!token) throw new Error('NO_DRIVE_TOKEN');

        const authHeader = { 'Authorization': `Bearer ${token}` };
        async function describeFailure(resp) {
            let detail = '';
            try { const j = await resp.json(); detail = (j && j.error && j.error.message) || ''; } catch (e) {}
            return 'HTTP ' + resp.status + (detail ? ' - ' + detail : '');
        }
        let blob = null, lastErr = '';
        // 1차: 구글 시트(네이티브 문서)로 보고 xlsx 로 변환(export)해서 받는다.
        try {
            const mimeType = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
            const resp1 = await fetch(`https://www.googleapis.com/drive/v3/files/${window.REFERENCE_SHEET_ID}/export?mimeType=${encodeURIComponent(mimeType)}`, { headers: authHeader });
            if (resp1.ok) blob = await resp1.blob(); else lastErr = await describeFailure(resp1);
        } catch (e) { lastErr = e.message; }
        // 2차: 사실은 올려둔 xlsx 원본이면 export 가 아니라 alt=media 가 맞다.
        if (!blob) {
            try {
                const resp2 = await fetch(`https://www.googleapis.com/drive/v3/files/${window.REFERENCE_SHEET_ID}?alt=media&supportsAllDrives=true`, { headers: authHeader });
                if (resp2.ok) blob = await resp2.blob(); else lastErr += ' / ' + await describeFailure(resp2);
            } catch (e) { lastErr += ' / ' + e.message; }
        }
        if (!blob) throw new Error(lastErr || '알 수 없는 오류');
        return blob;
    };

    // 🔗 [2026-11-04] "📥 참조 엑셀 다운로드" 링크와 버튼 설명을 **지금 저장소에 맞게** 고친다.
    //
    //   · 왜: 그 링크는 docs.google.com 을 가리키고 있었다. 저장소를 NAS 로 옮긴 뒤에는
    //     ① 팀원이 드라이브 접근 권한이 없을 수 있고 ② 드라이브 사본과 NAS 사본이 **갈라진다**
    //     (한쪽만 고치면 사람마다 다른 서식을 받는다). 받는 곳은 한 곳이어야 한다.
    //   · 버튼 title 의 "구글 드라이브에 연동되어 있으면…"도 NAS 모드에선 틀린 안내다.
    //   · ⚠️ 드라이브/미러 모드는 **건드리지 않는다** — 그 모드에선 옛 링크가 여전히 맞다.
    window._syncRefExcelLink = function() {
        if (!window._storageMode || window._storageMode() !== 'nas') return false;
        const a = document.getElementById('ref-excel-download-link');
        if (a) {
            a.href = 'http://127.0.0.1:5000/nas/app/get?rel=' + encodeURIComponent(window.REFERENCE_NAS_REL);
            a.setAttribute('download', '참조_엑셀.xlsx');
            a.removeAttribute('target');          // 다운로드라 새 탭이 필요 없다(빈 탭만 남는다)
            a.title = window._t('사내 NAS 에서 참조 엑셀을 받습니다', 'Downloads the reference Excel from the in-house NAS');
        }
        const btn = document.getElementById('new-project-auto-import-btn');
        if (btn) {
            btn.title = window._t('사내 NAS 의 참조 엑셀을 가져와 바로 화면에 반영합니다',
                                  'Imports the reference Excel from the in-house NAS straight into the page');
            btn.removeAttribute('data-i18n-title');   // i18n 맵이 옛 문구로 다시 덮어쓰지 않게
        }
        return true;
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', window._syncRefExcelLink);
    else window._syncRefExcelLink();

    window.autoImportReferenceExcel = async function(silent) {
        const btn = document.getElementById('new-project-auto-import-btn');

        if (btn) { btn.disabled = true; btn.textContent = window._t('⏳ 가져오는 중...', '⏳ Importing...'); }

        try {
            // 📗 [2026-11-04] 받는 일은 _refExcelBlob() 하나가 한다(NAS 우선, 드라이브는 옛 모드용).
            //    예전엔 이 안에서 직접 드라이브를 불렀고, 저장소가 NAS 로 넘어간 뒤 그대로 실패했다.
            let blob;
            try {
                blob = await window._refExcelBlob();
            } catch (e) {
                // 드라이브 모드인데 아직 연동 전이면, 예전처럼 연동을 제안한다.
                // ⚠️ 단 silent(위자드가 조용히 부른 경우)면 확인창을 띄우지 않는다 —
                //    사람이 요청한 적 없는 일로 창을 띄우면 위자드를 열 때마다 방해가 된다.
                if (String(e && e.message) === 'NO_DRIVE_TOKEN') {
                    if (silent) return;
                    if (confirm(window._t(
                        '자동으로 가져오려면 먼저 구글 드라이브 연동이 필요합니다.\n지금 연동하시겠습니까? (연동 후 이 버튼을 다시 눌러주세요)',
                        'Connecting Google Drive is required to auto-import.\nConnect now? (After connecting, click this button again.)'
                    ))) {
                        if (window.handleAuthClick) window.handleAuthClick();
                    }
                    return;
                }
                throw e;
            }

            const file = new File([blob], '참조_엑셀.xlsx', { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });

            document.getElementById('new-project-modal-overlay').style.display = 'none';
            // 💡 드래그로 불러올 때와 동일한 진입점 — 컬럼 매핑/레벨 판별/초기 잠금 등 기존 로직을 100% 재사용
            handleFiles({ target: { files: [file] } });
            if (window.showToast) window.showToast(window._t(
                '📥 참조 엑셀을 자동으로 불러왔습니다. 내용을 채워서 진행해주세요.',
                '📥 Reference Excel imported automatically. Fill it in to continue.'
            ));
        } catch (err) {
            // ⚠️ 조용히 부른 경우(위자드 진입)는 경고창을 띄우지 않는다 — 사람이 요청한 적이 없다.
            //    대신 콘솔에 남겨서 "왜 서식이 비었나"를 추적할 수 있게 한다.
            if (silent) {
                console.warn('[새 프로젝트] 참조 엑셀 자동 가져오기 실패:', (err && err.message) || err);
                return;
            }
            console.error('참조 엑셀 자동 가져오기 실패:', err);
            alert(window._t(
                '⚠️ 참조 엑셀을 자동으로 가져오지 못했습니다.\n(' + err.message + ')\n\n아래 "참조 엑셀 다운로드" 링크로 수동 진행해주세요.',
                '⚠️ Failed to auto-import the reference Excel.\n(' + err.message + ')\n\nPlease use the "Download Reference Excel" link below instead.'
            ));
        } finally {
            if (btn) { btn.disabled = false; btn.textContent = window._t('🚀 자동으로 가져오기', '🚀 Auto Import'); }
        }
    };

    // 💡 [2026-08-24] 멤버-1,2 담당자 라벨(sum-*-label)의 기본 텍스트 — clearAllTabFields(새 프로젝트
    //    시작)와 populateTabData(시트 전환/프로젝트 로드) 양쪽에서 공유하는 단일 출처. 예전엔 각자
    //    따로 관리돼서, 시트 전환 시 이 기본값을 몰라 빈 값이면 그냥 건너뛰거나(→ 이전 시트의 라벨이
    //    그대로 남는 사고) 무조건 지워버리는(→ 매번 빈칸이 되는 사고) 문제가 있었음.
    window.DEFAULT_MEMBER_LABELS = {
        'sum-pm-label': '프로젝트 담당자',
        'sum-mech-label': 'M/E 담당자',
        'sum-hw-label': 'H/W 담당자',
        'sum-fw-label': 'F/W 담당자',
        'sum-module-label': 'BLU 담당자',
        'sum-tsp-label': 'TSP 담당자',
        'sum-lcm-label': 'LCM 담당자',
        'sum-slimming-label': 'Slimming 담당자',
        'sum-cutting-label': 'Cutting 담당자',
        'sum-tooling-label': 'Tooling 담당자'
    };
    // 💡 [2026-10-27] 프로젝트 멤버-3(자유 추가)의 기본값 — 멤버-1,2(PM/기구/HW...)는 프로젝트마다
    //    사람이 다르지만, 멤버-3에 들어가는 FA/영업/CS는 회사 조직상 프로젝트와 무관하게 거의 항상
    //    같은 담당자라 매번 빈칸에서 새로 입력하게 두지 않고 기본값으로 미리 채워둔다. 레퍼런스가
    //    없던 기존 프로젝트도 populateTabData에서 projectMembers3가 비어있으면 이 기본값으로 채워진다
    //    — DEFAULT_MEMBER_LABELS와 동일한 "저장값 없으면 기본값" 관례.
    //    ⚠️ 이 저장소는 GitHub Pages로 공개돼 있어 실명+이메일을 소스에 커밋할 수 없다 — 로컬 백엔드
    //    (kortek_backend.py /team-defaults, team_defaults.json·.gitignore)에서만 받아오고, 재접속 시
    //    바로 쓸 수 있도록 localStorage에 캐시한다. 백엔드 미실행/파일 미설정이면 빈 배열(기본값 없음).
    window.DEFAULT_MEMBER3_ROWS = (function() {
        try { return JSON.parse(localStorage.getItem('gantt_team_member3_defaults_v1') || '[]'); }
        catch (e) { return []; }
    })();
    fetch('http://127.0.0.1:5000/team-defaults').then(function(r) { return r.json(); }).then(function(data) {
        if (data && data.ok && Array.isArray(data.member3)) {
            window.DEFAULT_MEMBER3_ROWS = data.member3;
            try { localStorage.setItem('gantt_team_member3_defaults_v1', JSON.stringify(data.member3)); } catch (e) {}
        }
    }).catch(function() { /* 백엔드 미실행 — 조용히 무시, 기존 캐시/빈 배열 유지 */ });
    window._cloneDefaultMember3Rows = function() {
        return (window.DEFAULT_MEMBER3_ROWS || []).map(function(r) { return { role: r.role, name: r.name, email: r.email }; });
    };
    // 💡 Summary/Brief SPEC/M.C Table/Address 탭 필드를 전부 비움 (populateTabData는 "채우기"만 하고
    //    비어있는 값은 건너뛰기 때문에, 새 프로젝트 시작 시 기존 값이 그대로 남는 문제를 방지)
    window.clearAllTabFields = function() {
        document.querySelectorAll('#tab-summary input, #tab-summary textarea').forEach(function(el) { el.value = ''; });
        // 💡 프로젝트 멤버-1,2의 담당자 라벨(sum-*-label)은 자유롭게 수정할 수 있지만,
        //    새 프로젝트를 시작할 때는 항상 아래 기본 라벨로 복원되어야 한다.
        Object.keys(window.DEFAULT_MEMBER_LABELS).forEach(function(id) {
            var el = document.getElementById(id);
            if (el) el.value = window.DEFAULT_MEMBER_LABELS[id];
        });
        ['briefspec-body', 'address-table-body', 'mctable-body'].forEach(function(id) {
            const el = document.getElementById(id); if (el) el.innerHTML = '';
        });
        if (window.renderMember3Rows) window.renderMember3Rows(window._cloneDefaultMember3Rows());
        // 💡 Model A/B/C 헤더 커스텀 이름(bsColLabels)은 tbody가 아니라 thead에 있어서 위 innerHTML='' 로는
        //    안 지워짐 — 새 프로젝트 시작 시(이 시점엔 window.tabData가 이미 {}로 초기화됨) 기본값으로 복원.
        if (window.bsApplyColLabels) window.bsApplyColLabels();
    };

    // 💡 저장 성공처럼 "확인" 없이 넘어가도 되는 알림 — 잠깐 떴다가 자동으로 사라짐
    window._toastStack = [];
    window._toastH = 64; // 토스트 1개 높이 — 아래 showToast의 고정 크기(width/max-height)와 일치시켜야 스택이 안 겹침

    // 🍞 [2026-12-16 사용자 요청 "안내 글이 단추를 가리지 않게"] 늘 오른쪽 아래에 떠서 그 자리 단추(회로 3D `이대로 등록` 등)를 덮었고 누름도 안내가 먹었다.
    //    ① 단추·입력칸이 없는 자리로 — 오른쪽 아래부터 위로, 다음은 그 왼쪽 줄 ② 떠 있는 동안 밑에 단추가 새로 생기면 옮긴다
    //    ③ 빈 자리가 없으면 덜 가리는 곳에 두되 누름은 밑으로 지나가고, 밑의 단추에 마우스가 가면 옅어진다.
    window.TOAST_POLICY = {
        w: 320, gap: 8, right: 24, bottom: 24, columns: 2, recheckMs: 400, budgetMs: 25, fade: 0.15, maxBoxH: 60,
        avoid: 'button,a,select,input,textarea,summary,[role="button"],[data-bp-act],div[onclick],span[onclick]'
    };
    window._toastTarget = function(el) { // 그 자리에 있는 누를 것 — 창 상자(누르면 앞으로)·캘린더 날짜 칸도 div[onclick] 이라 큰 상자는 빼야 한다, 안 그러면 빈자리가 없어 엉뚱한 곳으로 간다
        const P = window.TOAST_POLICY, t = (el && el.closest && el.closest(P.avoid)) || null;
        return t && /^(DIV|SPAN)$/.test(t.tagName) && t.offsetHeight > P.maxBoxH ? null : t;
    };
    window._toastPlace = function(toast) { // 자리 정하기 — 밑에 누를 것이 없는 첫 자리
        // ⚠️ elementFromPoint 는 큰 표에서 한 번에 3~6ms 다(실측: 프로젝트 목록에서 안내 하나에 1~3초) — 먼저 칸 크기로만 거르고, 진짜 보이는지는 budgetMs 안에서만 묻는다
        const P = window.TOAST_POLICY, H = window._toastH, vw = window.innerWidth, vh = window.innerHeight, pad = 4, t0 = performance.now();
        const minX = vw - P.right - P.columns * (P.w + P.gap);
        const list = [];
        document.querySelectorAll(P.avoid).forEach(function(el) {
            const r = el.getBoundingClientRect();
            if (r.width && r.height && r.right > minX && r.top < vh && r.bottom > 0 && window._toastTarget(el) === el) list.push({ el: el, r: r });
        });
        const under = function(right, bottom) { // 그 자리와 겹치는 것들(큰 것부터 — 가리는지 빨리 안다)
            const x0 = vw - right - P.w - pad, x1 = vw - right + pad, y0 = vh - bottom - H - pad, y1 = vh - bottom + pad, out = [];
            list.forEach(function(o) {
                const l = Math.max(o.r.left, x0, 0), r = Math.min(o.r.right, x1, vw), t = Math.max(o.r.top, y0, 0), b = Math.min(o.r.bottom, y1, vh);
                if (r - l >= 1 && b - t >= 1) out.push({ el: o.el, x: (l + r) / 2, y: (t + b) / 2, a: (r - l) * (b - t) });
            });
            return out.sort(function(m, n) { return n.a - m.a; });
        };
        const seen = function(o) { // 스크롤에 잘렸거나 다른 창 밑에 깔린 것은 안 보이니 뺀다
            const hit = window._toastTarget(document.elementFromPoint(o.x, o.y));
            return !!hit && (hit === o.el || o.el.contains(hit) || hit.contains(o.el));
        };
        const start = performance.now(), inBudget = function() { return performance.now() - start < P.budgetMs; };
        const done = function(right, bottom, els) {
            toast._pos = { right: right, bottom: bottom };
            toast._under = new Set(els.map(function(o) { return o.el; }));
            toast.style.right = right + 'px';
            toast.style.bottom = bottom + 'px';
            window._toastCost = performance.now() - t0;
        };
        if (toast._pos) { // 떠 있는 동안 — 새로 깔린 것이 있을 때만 다시 찾는다
            const fresh = under(toast._pos.right, toast._pos.bottom).filter(function(o) { return !toast._under.has(o.el); });
            fresh.forEach(function(o) { toast._under.add(o.el); });
            if (!fresh.some(function(o) { return inBudget() && seen(o); })) { window._toastCost = performance.now() - t0; return; }
        }
        const others = window._toastStack.filter(function(t) { return t !== toast; }).map(function(t) { return t._pos; });
        let best = null;
        for (let c = 0; c < P.columns; c++) {
            const right = P.right + c * (P.w + P.gap);
            if (c && vw - right - P.w < P.gap) break;
            for (let bottom = P.bottom; bottom + H + P.gap <= vh; bottom += P.gap) {
                if (!others.every(function(o) { return Math.abs(o.right - right) >= P.w || Math.abs(o.bottom - bottom) >= H + P.gap; })) continue;
                const els = under(right, bottom);
                if (!els.length || (inBudget() && !els.some(seen))) { done(right, bottom, els); return; }
                if (!best || els.length < best.els.length) best = { right: right, bottom: bottom, els: els };
            }
        }
        if (best) done(best.right, best.bottom, best.els);
        else done(P.right, P.bottom + window._toastStack.length * (H + P.gap), []);
    };
    window._toastWatch = function() { // 떠 있는 동안만 돈다. 큰 화면에선 잰 시간만큼 드물게(전체의 3% 안)
        if (window._toastTimer) return;
        window._toastTimer = setTimeout(function() {
            window._toastTimer = null;
            if (!window._toastStack.length) return;
            let cost = 0;
            // 누르는 안내(pointer-events:auto, js/22a)는 자기 자신이 잡혀 밑을 볼 수 없으니 그대로 둔다
            window._toastStack.forEach(function(t) { if (t.style.pointerEvents === 'none' && !t._closing) { window._toastPlace(t); cost += window._toastCost; } });
            window._toastLastCost = cost;
            window._toastWatch();
        }, Math.max(window.TOAST_POLICY.recheckMs, (window._toastLastCost || 0) * 30));
    };
    document.addEventListener('mousemove', function(e) {
        if (!window._toastStack.length) return;
        window._toastStack.forEach(function(t) {
            if (t._closing || t.style.pointerEvents !== 'none') return;
            const r = t.getBoundingClientRect();
            const over = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
            const hit = over && window._toastTarget(e.target);
            t.style.opacity = hit ? String(window.TOAST_POLICY.fade) : '1';
        });
    }, { passive: true, capture: true });

    window.showToast = function(message, type, duration) {
        // 💡 [2026-09-08 버그수정] "연속된 변화(예: 드래그로 여러 업무가 순차 재계산됨)가 생기면
        //    '일정이 업데이트 되었습니다' 토스트가 너무 많이 뜬다" — 원인은 showToast가 매번 무조건
        //    새 토스트를 쌓기만 해서, 똑같은 문구가 화면에 떠 있는 동안(=아직 안 사라졌는데) 같은
        //    문구가 또 오면 그대로 겹쳐 쌓였다. 지금 이미 같은 메시지의 토스트가 떠 있으면 새로
        //    만들지 않고 조용히 건너뛴다 — 어차피 사용자에게 새로 전달할 정보가 없는 반복 알림이므로.
        if (window._toastStack.some(function(el) { return el.dataset.msg === message; })) return;
        type = type || 'success';
        // 🔔 [2026-11-24 "토스트 통일"] 모르는 종류는 조용히 success(파랑)로 떨어진다 — 실측: js/14c 가 'warn' 을 3곳에서 넘겨
        //    경고가 성공색으로 떴다. 흔한 줄임말은 여기서 정식 이름으로 받는다(호출하는 곳마다 고치지 않아도 되게).
        type = ({ warn: 'warning', err: 'error', danger: 'error', ok: 'success', done: 'success' })[type] || type;
        // 💡 [2026-08-29 파스텔 통일] 채도 높은 solid 배경(빨강/주황/진남색)+흰 글자 대신, 다른 곳과 동일한
        //    4색 파스텔 기준(옅은 배경 + 진한 글자 + 옅은 테두리)으로 교체.
        const themeMap = {
            error:   { bg: '#fbe4e2', text: '#b1432f', border: '#eeb0ac' },
            info:    { bg: '#eef1f3', text: '#495057', border: '#ced4da' },
            warning: { bg: '#fbead9', text: '#a85d0a', border: '#edbf85' },
            success: { bg: '#e8f4fd', text: '#1a4f7a', border: '#a5c8f0' },
        };
        const theme = themeMap[type] || themeMap.success;
        const ms = duration || (type === 'error' ? 5000 : type === 'info' ? 2500 : 3000);
        const toast = document.createElement('div');
        toast.textContent = message;
        toast.dataset.msg = message; // 위 중복 방지 체크용
        // 💡 [2026-08-29 크기 통일] min/max-width 범위 + 줄 수 제한 없음이라 메시지 길이에 따라 토스트마다
        //    폭·높이가 들쭉날쭉했다(길게 줄바꿈되면 아래 토스트와 겹치기도 함). width 고정 + 최대 2줄까지만
        //    보이고 넘치면 …로 잘라서, 메시지 길이와 무관하게 항상 같은 크기의 토스트가 뜨도록 통일.
        // 💡 [2026-08-30 수정] 2줄 제한이었는데 메시지가 3줄로 꺾이는 경우가 종종 있어 3번째 줄이 통째로
        //    잘려 안 보이는 문제 — 토스트 바깥 크기(320×64)는 그대로 고정하고, 안쪽 여백을 살짝 줄이고
        //    글자 크기/줄간격을 낮춰서 같은 박스 안에 3줄까지 들어가도록 조정.
        toast.style.cssText = `
            position:fixed; z-index:999999; pointer-events:none;
            background:${theme.bg}; color:${theme.text}; border:1px solid ${theme.border};
            padding:10px 16px; border-radius:8px; font-size:11px; font-weight:bold; line-height:1.3;
            box-shadow:0 4px 14px rgba(0,0,0,0.18); width:320px; height:64px; white-space:pre-line;
            display:-webkit-box; -webkit-line-clamp:3; -webkit-box-orient:vertical; overflow:hidden;
            opacity:0; transform:translateY(8px); box-sizing:border-box;
            transition:opacity 0.25s, transform 0.25s, bottom 0.25s, right 0.25s;
        `;
        window._toastPlace(toast);
        document.body.appendChild(toast);
        window._toastStack.push(toast);
        window._toastWatch();
        requestAnimationFrame(function() {
            toast.style.opacity = '1';
            toast.style.transform = 'translateY(0)';
        });
        setTimeout(function() {
            toast._closing = true;
            toast.style.opacity = '0';
            toast.style.transform = 'translateY(8px)';
            setTimeout(function() {
                toast.remove();
                const idx = window._toastStack.indexOf(toast);
                if (idx !== -1) window._toastStack.splice(idx, 1);
            }, 300);
        }, ms);
        return toast; // 💡 [2026-09-12] checkPasswordSync 등에서 토스트 클릭 핸들러를 붙일 수 있도록 반환
    };

    // 💡 [긴급 버그 수정] 저장 함수 내부에 여러 await 지점(mergeRemoteDistributions, fetch)이 있는데,
    //    그 사이에 "다른 프로젝트 시트로 전환"이 끼어들면 globalData/currentDriveFileId 등 전역 변수가
    //    통째로 바뀐 뒤, 이 저장이 (전환 전에 캡처해둔) 옛 fileId로 완료되면서 "전환된 새 프로젝트의
    //    데이터"를 "원래 프로젝트의 파일"에 덮어쓰는 심각한 사고가 날 수 있었음(fileId는 초반에,
    //    globalData 등 내용은 await 이후에 읽다 보니 서로 다른 시점의 상태가 섞임). 게다가 저장이 끝나며
    //    window.currentDriveFileId/lastSavedLogCount를 다시 덮어써서, 이미 전환된 새 시트의 상태까지
    //    같이 오염시켰음. 저장·시트전환을 전부 하나의 대기열로 직렬화해서 절대 겹치지 않게 한다.
    window._saveQueue = Promise.resolve();
    window._runSerialized = function(fn) {
        const next = window._saveQueue.then(fn, fn);
        window._saveQueue = next.catch(function() {}); // 큐가 끊기지 않도록(실패해도 다음 작업은 진행)
        return next;
    };

    // 💡 [2026-08-25 공용화] "지금 화면에 마지막 저장 이후 실제로 안 저장한 변경사항이 있는가"를 판단하는
    //    단일 기준 — closeSheet/switchToSheetWithSave/selectProject 세 곳에서 각자 똑같은 식을 복붙해
    //    쓰고 있던 걸 한 곳으로 모았다(따로 관리하면 한쪽만 고치고 잊어버리는 드리프트 위험이 있음).
    //    ⚠️ 이름이 비슷한 _hasUnsavedProjectData()와는 다른 개념이다 — 그쪽은 "화면에 저장할 내용이
    //    조금이라도 있는가"(완전히 빈 화면인지 판정용)이고, 이건 "마지막 저장 시점 대비 바뀐 게 있는가"다.
    window._hasUnsavedChangesNow = function() {
        const currentLogs = window.changeLogs ? window.changeLogs.length : 0;
        const savedLogs = window.lastSavedLogCount || 0;
        return currentLogs > savedLogs || !!window._nonGanttDirty || !!window._cpThemeDirty;
    };

    // 💡 [버그 수정] "프로젝트 열기"가 시트 전환 전에 현재 작업을 자동 저장하려다가, 빈/기본 시트에서도
    //    "필수 정보 입력" 검증부터 걸려서 프로젝트 목록 자체를 못 여는 문제가 있었음(아래 selectProject 참고).
    //    저장할 실제 내용이 있는지부터 판단하는 로직을 별도 함수로 빼서 저장 전에 미리 확인할 수 있게 한다.
    window._hasUnsavedProjectData = function() {
        const hasGanttData = globalData && globalData.length > 1;
        if (hasGanttData) return true;
        const td = window.collectTabData ? window.collectTabData() : (window.tabData || {});
        const pm = window.projectMeta || {};
        // 💡 [버그 수정] Brief SPEC / M.C Table은 화면에 "빈 입력 행"이 기본으로 깔려 있는데,
        //    _readRowsFromTbody()가 내용 유무와 무관하게 <tr>이 있으면 무조건 담기 때문에, 아무것도
        //    입력하지 않은 초기 화면에서도 mcTable.length === 1({category:""} 한 줄)이 되어 "저장할
        //    데이터가 있다"로 잘못 판정됐다(실측 확인). 그래서 프로젝트를 하나도 안 연 none 페이지에서
        //    "프로젝트 열기"·"저장"을 누르면 곧바로 필수항목 안내가 떴다.
        //    → 행의 "존재"가 아니라 실제로 채워진 "내용"이 하나라도 있는지로 판단한다.
        const _rowsHaveContent = function(rows) {
            return !!(rows && rows.some(function(r) {
                return r && Object.keys(r).some(function(k) {
                    const v = r[k];
                    return v !== null && v !== undefined && String(v).trim() !== '';
                });
            }));
        };
        // 💡 [빈틈 보완] td.mcTable은 mcRevisions['R1']의 별칭일 뿐이라, R2~R5에서 작업했거나
        //    제품구분자(mcRevisionsByUnit)별로 작업한 내용은 여기에 안 잡혔다. 모든 리비전·모든
        //    제품구분자를 훑어서 하나라도 내용이 있으면 "저장할 데이터 있음"으로 본다.
        const _anyMcContent = function() {
            const buckets = [];
            if (td.mcRevisions) buckets.push(td.mcRevisions);
            const byUnit = td.mcRevisionsByUnit || {};
            Object.keys(byUnit).forEach(function(u) { if (byUnit[u]) buckets.push(byUnit[u]); });
            return buckets.some(function(revMap) {
                return Object.keys(revMap).some(function(rev) { return _rowsHaveContent(revMap[rev]); });
            });
        };
        return !!(
            _rowsHaveContent(td.briefSpec) ||
            _rowsHaveContent(td.mcTable) ||
            _anyMcContent() ||
            // 💡 [버그 수정] pm.memberLabels(담당자 "라벨" 텍스트 — 기본값이라도 항상 채워져 있음, 예:
            //    "프로젝트 담당자")가 객체라서 String(pm[k])가 "[object Object]"로 항상 참(truthy)이 되어,
            //    아무것도 입력한 적 없는 완전히 빈 화면(구글 드라이브 연동 직후, 또는 모든 시트를 닫은
            //    직후)에서도 "저장할 데이터가 있다"로 잘못 판정되고 있었다. 그 결과 "프로젝트 열기"·
            //    "저장" 버튼이 빈 화면인데도 매번 "새 프로젝트 등록" 취급을 하며 필수 항목(PROTO Start 등)을
            //    요구했다. 실제 사용자가 입력한 "문자열" 값만 데이터로 인정하도록 좁힌다.
            Object.keys(pm).some(function(k) { const v = pm[k]; return typeof v === 'string' && v.trim(); }) ||
            (td.summary && Object.keys(td.summary).some(function(k) {
                const v = td.summary[k];
                return k !== 'milestones' && v && String(v).trim();
            }))
        );
    };

    // 💡 opts.suppressAlert: 저장이 막힌 경우(필수정보 미입력/비밀번호 실패) 여기서 직접 alert을 띄우지 않고
    //    사유만 window._lastSaveBlockReason에 담아 돌려준다. "프로젝트 열기" 전 자동저장처럼, 호출한 쪽이
    //    자기 안내와 합쳐서 모달을 "한 번만" 띄우고 싶을 때 사용 (모달이 두 번 겹쳐 뜨던 문제 해결).
    window._saveToGoogleDriveRaw = async function(opts) {
        opts = opts || {};
        window._lastSaveBlockReason = '';
        // 💡 [2026-10-27, 시트 전환/탭 닫기 체감속도 개선] 이 저장을 "시작한" 시트를 기록해 둔다.
        //    opts.onSafeToSwitch를 쓰는 호출부(switchToSheetWithSave/closeSheet)는 이 콜백이 불리는
        //    즉시 다른 시트로 전환해버리므로, 그 뒤(업로드~후처리)에 실행되는 코드가 "지금 활성 시트가
        //    여전히 이 저장을 시작한 시트인가"를 판단할 기준이 필요하다 — 아니면 전역(window.currentDriveFileId
        //    등)을 건드려 지금 보고 있는 "다른" 프로젝트 상태를 오염시킨다.
        const _savingSheetKey = window._activeSheetKey;
        // 💡 [성능 수정] "저장" 버튼엔 3분 자동저장과 달리 변경 여부 확인이 전혀 없어서, 아무것도 안
        //    바꾸고 그냥 다시 눌러도(예: 불안해서 여러 번 누르는 경우) 매번 백업 파일을 통째로 새로
        //    만들고 있었다 — 이 함수가 changeLogs/lastSavedLogCount를 갱신하기 "전"인 지금 시점의
        //    상태를 미리 캡처해서, 성공 후 실제로 바뀐 게 있었는지 판단하는 데 쓴다.
        // 🧷 [2026-12-15 실사고 — K27 파일에 KGP-2 개요가, LANDMARK 파일에 HORIZON 개요가 저장됐다] 이 함수는 행(globalData)을
        //    먼저 담고 → NAS 에 물으며 기다린 뒤 → 개요·BOM·이력을 **그때의 live 전역**에서 읽는다. 프로젝트 열기·새 프로젝트
        //    마법사·정시 알람 점검은 저장 대기열(_runSerialized) 밖에서 탭을 바꾸므로, 그 기다림 사이에 끼면 행은 A 것·개요는 B 것인
        //    파일이 A 에 써졌다(오류 없음). → 기다릴 때마다 탭이 그대로인지 보고, 바뀌었으면 **아무것도 쓰지 않는다**.
        //    그 탭의 '저장 안 한 변경' 표시는 스냅샷에 남아 있어 돌아오면 다시 저장된다.
        const _stillMine = function() { return window._activeSheetKey === _savingSheetKey; };
        let _mtFileId = null, _mtBefore;
        const _abortSwitched = function() {
            // 병합 확인 시각을 되돌린다 — 안 그러면 다음 저장이 '남이 바꾼 것 없음' 으로 보고 덮어쓴다
            if (_mtFileId && window._distMergeModifiedTime) {
                if (_mtBefore === undefined) delete window._distMergeModifiedTime[_mtFileId];
                else window._distMergeModifiedTime[_mtFileId] = _mtBefore;
            }
            const msg = window._t('⚠️ 저장하는 동안 다른 프로젝트로 화면이 바뀌어 저장을 멈췄습니다. 그 프로젝트 탭으로 돌아가 다시 저장해 주세요.',
                '⚠️ Save stopped — another project was opened while saving. Go back to that project tab and save again.');
            window._lastSaveBlockReason = msg;
            console.warn('[저장] 저장 중 탭이 바뀌어 중단:', _savingSheetKey, '→', window._activeSheetKey);
            try { if (window._issueLog) window._issueLog({ domain: 'drive', kind: 'save_sheet_switched', route: 'drive-save', result: { ok: false, errorRaw: 'sheet switched during save' } }); } catch (e) { /* 수집 실패는 무시 */ }
            if (window.showToast) window.showToast(msg, 'warning', 8000);
            return false;
        };
        let _critDone; const _crit = new Promise(function(r) { _critDone = r; });
        window._saveCriticalSections = window._saveCriticalSections || new Set();
        window._saveCriticalSections.add(_crit);
        const _leaveCritical = function() { window._saveCriticalSections.delete(_crit); _critDone(); };
        const _preSaveHadChanges = ((window.changeLogs ? window.changeLogs.length : 0) > (window.lastSavedLogCount || 0)) || !!window._nonGanttDirty || !!window._cpThemeDirty;
        try {
            if (window.collectTabData) window.collectTabData();
            window._ensureRowUids(); // 🔀 이번에 저장될 모든 행이 고유 uid를 갖도록 보장(3-way 병합의 전제조건)

            // 💡 저장할 실제 내용이 없으면(빈 기본 시트) 필수 정보 검증까지 갈 필요도 없이 바로 종료 —
            //    예전엔 이 체크가 필수 정보 검증 "뒤"에 있어서, 빈 시트인데도 "필수 정보를 입력하세요"라는
            //    엉뚱한 알림부터 뜨는 문제가 있었다(순서를 앞으로 당김).
            // 🐛 [2026-09-11 버그 수정] 바로 아래 필수 정보 검증은 opts.suppressAlert를 확인하는데, 이 체크는
            //    그걸 빼먹고 항상 alert()을 띄우고 있었다 — 3분 자동저장·메일 완전자동배치 등 백그라운드
            //    저장 경로가 suppressAlert:true를 넘겨도, 프로젝트가 아직 거의 비어있는 순간(예: Summary
            //    필드를 전부 지웠다가 다시 채우는 중)엔 이 알림이 그대로 튀어나올 수 있었음. 동일하게
            //    suppressAlert를 확인하도록 맞춘다.
            if (!window._hasUnsavedProjectData()) {
                if (!opts.suppressAlert) alert(window._t("저장할 데이터가 존재하지 않습니다.", "There is no data to save."));
                return false;
            }

            // 💡 저장(=프로젝트 등록/파일 생성) 전에 Summary 탭의 필수 정보가 입력되어 있는지 검증한다.
            //    비어 있으면 "All_All_All" 같은 의미 없는 파일명으로 저장되므로 여기서 막는다.
            const requiredInfoError = window.validateRequiredProjectInfo ? window.validateRequiredProjectInfo() : '';
            if (requiredInfoError) {
                window._lastSaveBlockReason = requiredInfoError;
                if (!opts.suppressAlert) {
                    alert(requiredInfoError);
                    if (window.switchTab) window.switchTab('summary');
                }
                return false;
            }
            if (typeof updatePrintTitle === 'function') updatePrintTitle(); 
            const _svEn = window._currentLang === 'en';
            
            let dynamicFileName = (window.driveSaveFilenameStr || window.exportFilenameStr || "GanttChart_Project") + ".json";
            
            // 💡 [수정] 현재 불러와서 작업 중인 고유 파일 ID가 있다면 그것을 끝까지 유지하고, 없을 때만 이름으로 새로 검색합니다.
            if (!window.currentDriveFileId) {
                const _foundId = await window.findSaveFile(dynamicFileName);
                if (!_stillMine()) return _abortSwitched(); // 다른 탭의 currentDriveFileId 를 이 파일로 바꿔 놓지 않는다
                window.currentDriveFileId = _foundId;
            }
            let fileId = window.currentDriveFileId;

            // 🔒 [새 프로젝트 생성 보호] 드라이브에 아직 없는(=fileId가 없는) 프로젝트를 처음 등록(파일 생성)
            //    하는 바로 이 순간에만 관리자 비밀번호를 확인한다. "➕ 새 프로젝트" 버튼을 거쳤든, 그냥 빈
            //    화면에서 곧바로 입력/드래그해서 저장했든 — 실제로 새 파일이 만들어지는 지점 하나만 지키면
            //    진입 경로에 상관없이 항상 막힌다(예전엔 버튼에만 걸려있어서 버튼을 안 거치면 그냥 통과됐음).
            // 🔓 [2026-11-25 사용자 결정] 새 프로젝트 등록에는 비밀번호를 묻지 않는다 — "나중에 자동으로 새 프로젝트를
            //    등록할 때 걸림돌". 스위치는 데이터(NEW_PROJECT_POLICY.requirePassword, 기본 false). 삭제·프롬프트 수정 등
            //    다른 관리자 관문은 그대로다. 다시 켜려면 true 한 줄.
            window.NEW_PROJECT_POLICY = window.NEW_PROJECT_POLICY || { requirePassword: false };
            if (!fileId && window.NEW_PROJECT_POLICY.requirePassword) {
                // 🔒 [2026-10-21] 일괄 생성(js/44 백로그 취합)은 한 배치에서 새 파일을 여러 개 연달아
                //    만든다. 매번 묻으면 사람이 비밀번호를 8번 입력해야 해서 "확인 1회"라는 취지가 깨진다.
                //    ⚠️ 게이트를 없애는 게 아니다 — 배치의 **첫 파일에서 평소대로 묻고**, 통과하면
                //    예고된 남은 건수만큼만 재확인을 생략한다. 토큰은 ①비밀번호가 실제로 통과한 뒤에만
                //    발급되고 ②건수 제한 ③10분 만료 ④1회용이다. 배치를 예고하지 않은 평상시 저장은
                //    _batchPwPending이 없어 토큰이 아예 생기지 않으므로 기존 동작과 완전히 같다.
                const _bt = window._batchPwToken;
                if (_bt && _bt.remaining > 0 && Date.now() < _bt.until) {
                    _bt.remaining -= 1;
                } else {
                    window._batchPwToken = null;
                    if (!verifyAdminPassword(window._t('🔒 새 프로젝트를 등록하려면 관리자 비밀번호를 입력하세요.\n(대/소문자 구분 없음)', '🔒 Enter the admin password to register a new project.\n(case-insensitive)'))) {
                        const _pwFail = window._t('❌ 비밀번호 인증 실패. 새 프로젝트 등록이 취소되었습니다.', '❌ Authentication failed. New project registration cancelled.');
                        window._lastSaveBlockReason = _pwFail;
                        window._batchPwPending = 0;
                        if (!opts.suppressAlert) alert(_pwFail);
                        return false;
                    }
                    const _pending = Number(window._batchPwPending || 0);
                    if (_pending > 1) window._batchPwToken = { remaining: _pending - 1, until: Date.now() + 10 * 60 * 1000 };
                    window._batchPwPending = 0;
                }
            }

            // 📥 [Phase 2.5] 저장 직전, 내가 파일을 연 이후 도착한 배분 업무를 원격 원장에서 찾아 자동 병합
            //    💡 [2026-08-25 신규] 이 호출이 이미 "원격 파일이 마지막 확인 이후 바뀌었는지" 알아내므로,
            //    같은 정보로 "다른 사용자가 먼저 저장한 것 같은데 그래도 덮어쓸까?" 경고를 함께 띄운다
            //    (멀티유저 동시편집 최소 안전장치 — 배분 이력 외 나머지 내용은 병합되지 않고 덮어써지므로).
            // 💡 [2026-09-03 성능] mergeRemoteDistributions 메타체크와 globalData 직렬화를 병렬 실행.
            //    JS는 싱글스레드이므로 진짜 병렬이 아닌 "gapi 네트워크 대기 중 CPU 직렬화" 형태.
            //    1) _mergePromise를 먼저 시작 → 함수 안 첫 await(gapi 메타체크)로 넘어가며 제어 반환
            //    2) 그 사이 _registerNewProjectInitialPlan(신규) + globalData 직렬화(CPU) 실행
            //    3) await _mergePromise로 merge 결과 수령, 충돌 처리
            //    4) merge slow path(원격 변경 있음)에서만 globalData 재직렬화
            //    → fast path(99% 이상 저장)에서 gapi 메타체크 응답 대기 시간(~300ms) 절약
            if (fileId) { _mtFileId = fileId; _mtBefore = (window._distMergeModifiedTime || {})[fileId]; }
            const _mergePromise = fileId
                ? window.mergeRemoteDistributions(fileId, _stillMine)
                : Promise.resolve({ remoteChanged: false, hadBaseline: false });

            // 🆕 [새 프로젝트 최초 등록] merge 대기 중(gapi 네트워크 왕복 전) 실행 — 순서 보장: !fileId 시
            //    _mergePromise는 이미 resolved Promise이지만 await 하기 전까지 then 콜백은 안 실행됨.
            if (!fileId && (!window._scheduleBaselines || window._scheduleBaselines.length === 0) && window._registerNewProjectInitialPlan) {
                window._registerNewProjectInitialPlan();
            }

            // merge가 첫 gapi await로 넘어간 사이 CPU 직렬화 실행 (동기 블로킹 — 네트워크 대기 시간 재활용)
            // 🐛 [2026-10-28 버그 수정, 실사용 제보 "새로 프로젝트 열어도 이전 저장 상태(펼침) 유지됨"]
            //    _wbsCollapsed는 순수 로컬 화면 상태인데 이 "_로 시작하면 전부 저장" 규칙에 걸려 Drive
            //    JSON에 같이 저장되고 있었다 — 그래서 "완전히 닫고 다시 열기" 기본 접힘 가드(js/04e
            //    _ensureDefaultWbsCollapse, undefined인 행만 접음)를 아무리 고쳐도, 다시 열 때 로드되는
            //    값 자체가 이미 true/false로 박혀 있어 효과가 없었다. 앞으로는 아예 저장하지 않는다
            //    (기존에 이미 저장된 파일은 executeLoadFile·37-project-cache.js 쪽에서 로드 시 무시).
            const _serializeGD = function() {
                return globalData.map(function(row) {
                    let obj = { data: Array.from(row) };
                    for (let key in row) { if (key.startsWith('_') && key !== '_wbsCollapsed') obj[key] = row[key]; }
                    return obj;
                });
            };
            let serializedGlobalData = _serializeGD();

            const _mergeResult = await _mergePromise;
            if (!_stillMine()) return _abortSwitched();
            if (_mergeResult && _mergeResult.hadBaseline && _mergeResult.remoteChanged && !opts.skipConflictCheck) {
                // 🔀 [2026-08-27 신규] 통째로 막기 전에, 먼저 필드/셀 단위 3-way 병합을 시도한다.
                //    base(_mergeBaselines — 마지막 저장 성공 시점 스냅샷)가 있어야 시도 가능하고,
                //    없거나(이번 세션 첫 저장) 헤더 구조가 달라졌으면 병합을 포기하고 기존처럼
                //    "그래도 저장/취소" 확인모달로 안전하게 폴백한다.
                const _tokenObjEarly = gapi.client.getToken();
                const _tokenEarly = (_tokenObjEarly ? _tokenObjEarly.access_token : null) || window.googleAccessToken;
                const _merge3 = _tokenEarly ? await window._tryThreeWayMergeOnConflict(fileId, _tokenEarly, _stillMine) : { applied: false };
                if (!_stillMine()) return _abortSwitched();
                if (_merge3.applied) {
                    const _hasTrueConflict = _merge3.merge.cellConflicts.length || _merge3.merge.editVsDeleteConflicts.length;
                    if (_hasTrueConflict) {
                        // 진짜 충돌(같은 칸을 서로 다르게 고침/삭제-수정 충돌)은 놓치면 안 되는 정보라 원래
                        // alert로 확실히 보여줬는데, 3분 자동저장·메일 완전자동배치처럼 사람이 지켜보지 않는
                        // 백그라운드 저장 중에 이 alert이 뜨면 똑같이 편집을 가로막는다. suppressAlert일 땐
                        // 저장 자체는 그대로 진행하되(병합은 이미 적용됨) 토스트로만 알린다 — 자세한 내용은
                        // 원래 안내대로 [🕒 변경 이력 확인]에서 언제든 확인 가능.
                        if (opts.suppressAlert) {
                            window.showToast(_merge3.summaryMsg + window._t(' (🕒 변경 이력 확인에서 상세 확인)', ' (see 🕒 Edit History for details)'), 'warning', 8000);
                        } else {
                            alert(_merge3.summaryMsg + window._t('\n\n(자세한 내용은 하단 [🕒 변경 이력 확인]에서 확인할 수 있습니다)', '\n\n(See [🕒 Change history] below for details)'));
                        }
                    } else {
                        window.showToast(_merge3.summaryMsg, 'info');
                    }
                } else {
                    const _proceed = await window._showSaveConflictModal(dynamicFileName);
                    if (!_stillMine()) return _abortSwitched();
                    if (!_proceed) {
                        const _conflictMsg = window._t(
                            '⚠️ 다른 사용자가 마지막 확인 이후 이 프로젝트를 저장하여, 충돌을 피하기 위해 저장을 취소했습니다.\n(최신 내용을 받으려면 이 프로젝트를 다시 열어주세요)',
                            '⚠️ Save cancelled — another user saved this project since your last check.\n(Reopen the project to pick up the latest content.)'
                        );
                        window._lastSaveBlockReason = _conflictMsg;
                        if (!opts.suppressAlert) alert(_conflictMsg);
                        return false;
                    }
                }
            }
            // merge slow path에서 mergeRemoteDistributions 또는 3-way 병합이 globalData를 수정했을 수 있음 → 재직렬화
            if (_mergeResult && _mergeResult.remoteChanged) {
                serializedGlobalData = _serializeGD();
            }

            // 💡 [2026-09-03 성능] changeLogs 상한 — 무제한 누적 시 파일이 커져 업로드가 느려짐.
            //    저장 페이로드에는 최신 1,000건만 포함 (메모리 내 전체 배열은 그대로 유지 — 이번 세션
            //    내 undo/redo 등엔 계속 쓰임). 복구 목적으로는 최신 1,000건으로 충분하다.
            const _CHANGE_LOG_SAVE_LIMIT = 1000;
            const _changeLogsToSave = window.changeLogs && window.changeLogs.length > _CHANGE_LOG_SAVE_LIMIT
                ? window.changeLogs.slice(-_CHANGE_LOG_SAVE_LIMIT)
                : window.changeLogs;
            if (window.changeLogs && window.changeLogs.length > _CHANGE_LOG_SAVE_LIMIT) {
                console.info(`[저장 계측] changeLogs ${window.changeLogs.length}건 → 최신 ${_CHANGE_LOG_SAVE_LIMIT}건만 저장 (${window.changeLogs.length - _CHANGE_LOG_SAVE_LIMIT}건 트림)`);
            }

            let saveData = { globalData: serializedGlobalData, changeLogs: _changeLogsToSave, colIdx: colIdx, filterColumns: filterColumns, projectMeta: window.projectMeta || {}, tabData: window.collectTabData ? window.collectTabData() : (window.tabData || {}), distributions: window.projectDistributions || [], scheduleBaselines: window._scheduleBaselinesForSave ? window._scheduleBaselinesForSave() : (window._scheduleBaselines || []),
                // ✅ [AI 학습 Phase 3] 학습 데이터를 프로젝트 JSON에 포함 → 저장마다 Drive에 자동 동기화
                // 💡 [버그 수정 2026-09-06] fileId 우선으로 통일 — 25-ai-learning.js 상단 주석 참고.
                //    fileName 우선으로 남아있던 이 호출부가 실제 학습 기록(대부분 fileId 키에 쌓임)을
                //    거의 못 읽어와서, Drive에 저장되는 aiLearning 배열이 사실상 항상 텅 비어있던 원인이었음.
                aiLearning: window._alGetEntriesForSave ? window._alGetEntriesForSave(window.currentDriveFileId || window.currentDriveFileName || '') : [],
                // ✅ [토픽 프로파일] Drive JSON에 포함 — 로드 시 localStorage 캐시로 복원됨
                topicProfile: (window._getTopicProfile && window._getTopicProfile()) || null,
                // ✅ [2026-09-12 신규] AI 문답 "자주 묻는 질문" — 이 프로젝트에서 실제로 물어본 질문
                //    문구(답변 내용 제외)를 Drive JSON에 포함해 팀원끼리 공유되게 함(js/04h 참고).
                qaQuestionFreq: window._ganttQaGetFreqForSave ? window._ganttQaGetFreqForSave(window.currentDriveFileId || window.currentDriveFileName || '') : [] };
            let boundary = 'foo_bar_baz';
            // 💡 [2026-08-29 신규] completed appProperty — "프로젝트 불러오기" 목록이 파일 내용을 통째로
            //    안 받고도(가벼운 메타데이터 조회만으로) 완료된 프로젝트를 구분 표시할 수 있게, pm과 같은
            //    방식으로 완료 여부도 같이 태운다. Drive appProperties 값은 문자열만 허용되므로 '1'/''로 기록.
            // 💡 [2026-08-30 신규] themeColor도 appProperties에 같이 태운다 — "프로젝트 열기/삭제/복원"
            // 목록이 파일 내용을 통째로 안 받아도(가벼운 메타데이터 조회만으로) 그 프로젝트의 저장된
            // 테마 색을 바로 알 수 있게 하기 위함(showDriveFileModal/showBackupFileModal에서 사용).
            // 💡 [이중 방어선 구축] 토큰 추출 실패를 원천 봉쇄합니다. (팀 폴더 생성에도 필요하므로 먼저 추출)
            const tokenObj = gapi.client.getToken();
            const token = (tokenObj ? tokenObj.access_token : null) || window.googleAccessToken;

            if (!token) {
                window.showToast(_svEn ? "🔒 Auth token lost. Please reconnect Google Drive." : "🔒 구글 인증 토큰을 확보하지 못했습니다. 연동 버튼을 다시 클릭해 주세요.", 'error');
                window._lastSaveBlockReason = _svEn ? "Auth token lost." : "구글 인증 토큰을 확보하지 못했습니다.";
                window._handleDriveDisconnected('save-no-token');
                return false;
            }

            let metadata = { name: dynamicFileName, mimeType: 'application/json', appProperties: { pm: (window.projectMeta || {}).프로젝트담당자 || '', completed: (window.projectMeta || {}).완료여부 === '완료' ? '1' : '', themeColor: (window.tabData || {}).themeColor || '', team: (window.projectMeta || {}).팀 || '' } };
            // 💡 [팀 폴더 자동 배치] 신규 파일 → 팀 폴더에 직접 생성 / 기존 파일 → 저장 후 fire-and-forget 이동
            if (!fileId) {
                const _pmTeam = (window.projectMeta || {}).팀 || '';
                let _targetParent = SHARED_FOLDER_ID;
                if (_pmTeam && window._getOrCreateNamedFolder) {
                    try { _targetParent = (await window._getOrCreateNamedFolder(token, _pmTeam)) || SHARED_FOLDER_ID; }
                    catch(e) { console.warn('[팀 폴더] 신규 파일 팀 폴더 생성 실패 — 루트에 저장:', e); }
                }
                if (!_stillMine()) return _abortSwitched(); // 아래에서 live 전역을 한 번 더 읽는다
                metadata.parents = [_targetParent];
            }
            // 🧷 [2026-12-15] 마지막 잠금 — 담은 것 중 하나라도 다른 탭 것이면 쓰지 않는다(js/119 주인표). 위 검사들이 모르는 틈까지 막는다.
            const _mixed = window._ownMismatch ? window._ownMismatch() : '';
            if (_mixed) {
                const msg = window._t('⛔ 다른 프로젝트의 내용이 섞여 있어 저장하지 않았습니다 (' + _mixed + '). 이 탭을 저장하지 말고 닫은 뒤 다시 열어 주세요.',
                    '⛔ Not saved — content from another project is mixed in (' + _mixed + '). Close this tab without saving and reopen it.');
                window._lastSaveBlockReason = msg;
                console.error('[저장] 섞임 차단:', _mixed, _savingSheetKey, dynamicFileName);
                try { if (window._issueLog) window._issueLog({ domain: 'drive', kind: 'save_mixed_blocked', route: 'drive-save', result: { ok: false, errorRaw: _mixed + ' · ' + dynamicFileName } }); } catch (e) { /* 수집 실패는 무시 */ }
                if (opts.suppressAlert) window.showToast(msg, 'error', 10000); else alert(msg);
                return false;
            }

            let multipartRequestBody = "\r\n--" + boundary + "\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n" + JSON.stringify(metadata) + "\r\n--" + boundary + "\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n" + JSON.stringify(saveData) + "\r\n--" + boundary + "--";

            // 💡 [2026-10-27] 지금까지(병합·충돌처리·직렬화)는 전부 "이 저장을 시작한 시트"의 live 전역을
            //    읽어야만 맞는 구간이었다 — 여기가 그 구간의 끝이다. 이 시점의 globalData/changeLogs 길이를
            //    캡처해 두면, 바로 다음에 호출자가 다른 시트로 전환해도(opts.onSafeToSwitch) 업로드~후처리는
            //    여전히 "그 당시 옳았던" 값을 쓸 수 있다(live 전역은 전환 즉시 다른 시트 것으로 바뀌어버림).
            const _gdForBaseline = globalData;
            const _changeLogsCountAtSave = window.changeLogs ? window.changeLogs.length : 0;
            // 💡 지금부터는 네트워크 업로드+후처리뿐이라 더 이상 "이 시트여야만" 하는 작업이 없다 — 이제
            //    호출자(switchToSheetWithSave/closeSheet)가 안전하게 다른 시트로 넘어갈 수 있다는 신호.
            _leaveCritical();
            if (opts.onSafeToSwitch) { try { opts.onSafeToSwitch(); } catch (_cbErr) { console.error('[저장] onSafeToSwitch 콜백 오류:', _cbErr); } }

            // 💡 [성능 수정] fields=id,modifiedTime을 붙여서 저장 응답에 modifiedTime을 함께 받는다 —
            //    mergeRemoteDistributions()가 "마지막으로 내가 저장한 시점" 캐시로 쓰기 위함(별도 호출 불필요).
            let url = 'https://www.googleapis.com/upload/drive/v3/files' + (fileId ? '/' + fileId : '') + '?uploadType=multipart&supportsAllDrives=true&fields=id,modifiedTime';

            // 💡 [진단용 계측] "저장이 느리다"의 원인이 업로드 자체인지(=구글/네트워크), 아니면 그 앞단
            //    처리인지 바로 구분할 수 있게 업로드 구간과 전송 크기를 따로 잰다.
            const _tUp0 = performance.now();
            window._lastSaveUploadKB = Math.round(multipartRequestBody.length / 1024); // catch 블록의 "Failed to fetch" 진단 메시지용
            const _doUpload = function() {
                return fetch(url, {
                    method: fileId ? 'PATCH' : 'POST',
                    headers: {
                        'Authorization': `Bearer ${token}`,
                        'Content-Type': `multipart/related; boundary="${boundary}"`
                    },
                    body: multipartRequestBody
                });
            };
            let response;
            try {
                response = await _doUpload();
            } catch (_upErr) {
                // 🐛 [2026-09-21] "Failed to fetch"(TypeError)는 응답을 받기도 전에 연결이 끊긴 것 — 대개 일시적인
                //    네트워크 흔들림(Wi-Fi 전환·절전 복귀·VPN/프록시)이다. 기존 파일 덮어쓰기(PATCH)는 같은 내용을
                //    다시 보내도 결과가 같으므로(멱등) 한 번만 조용히 재시도한다. 새 파일 생성(POST)은 첫 요청이
                //    실제로 성공했을 수 있어 재시도하면 파일이 중복 생성될 위험이 있으니 재시도하지 않는다.
                if (fileId && _upErr instanceof TypeError) {
                    console.warn('[저장] 업로드 네트워크 오류 — 1.5초 후 1회 재시도:', _upErr.message);
                    await new Promise(function(r) { setTimeout(r, 1500); });
                    response = await _doUpload();
                } else { throw _upErr; }
            }
            const _upMs = Math.round(performance.now() - _tUp0);
            const _upKB = Math.round(multipartRequestBody.length / 1024);
            console.info(`[저장 계측] 업로드: ${_upMs}ms · 전송크기: ${_upKB}KB (${(_upKB / Math.max(_upMs,1) * 1000 / 1024).toFixed(1)}MB/s)`);
            if (_upMs > 3000) console.warn(`[저장 계측] ⚠️ 업로드에만 ${_upMs}ms — 전송크기(${_upKB}KB) 대비 느리면 구글/네트워크 지연입니다.`);

            let file = await response.json();
            // 💡 [2026-10-27] onSafeToSwitch로 호출자가 이미 다른 시트로 넘어갔을 수 있다 — 그 경우
            //    "지금 화면" 전역(currentDriveFileId 등)을 건드리면 지금 보고 있는 다른 프로젝트가
            //    오염된다. 이 저장을 시작한 시트가 여전히 활성 상태일 때만 전역을 갱신한다.
            const _stillOnSameSheet = (window._activeSheetKey === _savingSheetKey);
            // 🗂 [2026-11-11] NAS 하위 폴더(CUSTOMER/SUMMARY/MC/DOCUMENT)도 **지금 파일 이름**으로
            //    갈린다(`_dsCurrentProjectFolderName`, js/48). "고객사>프로젝트명" 등을 고쳐서
            //    파일 이름이 바뀌는 이 저장이 바로 그 분기점이라, 덮어쓰기 **직전**(옛 이름)과
            //    **직후**(새 이름)를 여기서 캡처해 둔다. `fileId`가 있어야(=기존 프로젝트) 옮길
            //    "옛" 폴더가 있을 수 있다 — 신규 프로젝트는 아직 아무 폴더도 없다.
            //    ⚠️ 이 전환 레이스(다른 시트로 넘어간 저장)에선 **건너뛴다** — `currentDriveFileName`
            //       을 여기서 안 건드리므로 "새 이름"을 믿을 수 없고, 억지로 추측해 NAS 폴더를
            //       옮기느니 다음 저장(그 시트가 다시 활성일 때) 때 잡히는 쪽이 안전하다.
            const _oldProjFolder = (_stillOnSameSheet && fileId && window._dsCurrentProjectFolderName)
                ? window._dsCurrentProjectFolderName() : '';
            if (_stillOnSameSheet) {
                window.currentDriveFileName = dynamicFileName;
                window.updateCurrentFileLabel();
            }

            if (response.ok && file && file.id) {
                // ⚠️ 폴더 이름 변경은 **저장이 실제로 성공했을 때만** — 위에서
                //    `currentDriveFileName` 은 응답을 확인하기도 전에 미리 바뀌지만, 저장 자체가
                //    실패했는데 NAS 폴더까지 옮기면 "파일은 옛 이름 그대로인데 폴더만 새 이름"
                //    이라는 더 혼란스러운 상태가 된다.
                if (_oldProjFolder && window._dsCurrentProjectFolderName) {
                    const _newProjFolder = window._dsCurrentProjectFolderName();
                    if (_newProjFolder && _newProjFolder !== _oldProjFolder && window._dsRenameProjectFolders) {
                        window._dsRenameProjectFolders(_oldProjFolder, _newProjFolder).catch(function (e) {
                            console.warn('[저장] NAS 프로젝트 폴더 이름 변경 실패:', e);
                        });
                    }
                }
                // 💡 [2026-08-25 신규] 방금 정상적으로 Drive에 저장됐으니, 이 프로젝트에 대해 남아있을 수
                //    있는 로컬 백업(연결 끊김 등으로 저장 못 했던 시점의 스냅샷)은 이제 낡은 것이므로 정리.
                //    저장 전 fileId(신규 프로젝트면 아직 null → 'new' 버킷)를 기준으로 지워야 정확히 맞는다.
                window._clearLocalBackup(fileId);
                if (_stillOnSameSheet) {
                    window.currentDriveFileId = file.id;
                    window.lastSavedLogCount = _changeLogsCountAtSave;
                    window._nonGanttDirty = false; // 💡 Summary 탭(주요자재 등) 편집도 저장됐으니 함께 리셋
                    // 💡 [2026-08-30] 방금 저장된 테마 색을 "저장된 기준값"으로 갱신 — 팔레트에서 색을
                    // 이리저리 바꿔보다가 결국 이 값으로 되돌아오면 dirty 취급하지 않기 위한 기준점.
                    window._cpSavedThemeHex = (window.tabData && window.tabData.themeColor) || null;
                    window._cpThemeDirty = false; // 방금 저장됐으니 테마 dirty도 같이 리셋
                }
                // 💡 [버그 수정] 새 프로젝트를 처음 저장하면 currentDriveFileId/Name은 바로 갱신되는데,
                //    시트 탭 바가 읽는 window._sheets 배열의 해당 항목(fileId/fileName)은 안 바뀌었다.
                //    ⚠️ [2026-10-27] "지금 활성 시트"가 아니라 "이 저장을 시작한 시트"(_savingSheetKey)를
                //    키로 찾는다 — 전환 후 백그라운드로 끝난 저장이어도 올바른 탭에 fileId가 반영된다.
                //    탭이 이미 닫혔으면(closeSheet) find가 조용히 null을 돌려줘 자연히 아무 일도 안 함.
                const _savedSheetEntry = window._sheets
                    ? window._sheets.find(function(s) { return s.key === _savingSheetKey; })
                    : null;
                if (_savedSheetEntry) {
                    _savedSheetEntry.fileId = file.id;
                    _savedSheetEntry.fileName = dynamicFileName;
                    // 다른 시트로 이미 넘어간 상태라면, 나중에 이 시트로 "돌아올 때" 쓸 스냅샷에도
                    // 저장 결과를 직접 적어 둔다 — 안 하면 _hasUnsavedChangesNow()가 이미 저장된 내용을
                    // "아직 저장 안 함"으로 계속 오판해 beforeunload 경고가 멈추지 않는다.
                    if (!_stillOnSameSheet && _savedSheetEntry.snapshot) {
                        _savedSheetEntry.snapshot.currentDriveFileId = file.id;
                        _savedSheetEntry.snapshot.currentDriveFileName = dynamicFileName;
                        _savedSheetEntry.snapshot.lastSavedLogCount = _changeLogsCountAtSave;
                        // 그 탭의 '저장 안 한 변경' 표시도 지운다 — 안 지우면 그 탭으로 돌아왔을 때 또 "저장할까요?"
                        _savedSheetEntry.snapshot._nonGanttDirty = false;
                        _savedSheetEntry.snapshot._cpThemeDirty = false;
                    }
                    if (window.renderSheetTabsBar) window.renderSheetTabsBar();
                }
                // 💡 [성능 수정] 방금 내가 저장한 시점을 캐시해둬서, 다음 저장 때 mergeRemoteDistributions가
                //    "그 사이 아무도 안 건드렸으면" 무거운 전체 다운로드를 건너뛸 수 있게 한다.
                if (file.modifiedTime) { window._distMergeModifiedTime = window._distMergeModifiedTime || {}; window._distMergeModifiedTime[file.id] = file.modifiedTime; }
                // 🔀 [2026-08-27 신규] 방금 저장한 내용을 다음 저장 때 3-way 병합의 base로 쓰도록 캡처.
                //    [2026-10-27] live globalData 대신 전환 전에 캡처해 둔 _gdForBaseline을 명시로 넘긴다.
                window._captureMergeBaseline(file.id, _gdForBaseline);
                // 💡 [성능 수정] 실제로 바뀐 내용이 있었을 때(또는 방금 처음 만든 새 파일일 때, !fileId)만
                //    백업을 만든다 — 변경 없이 저장 버튼만 다시 누른 경우까지 전체 데이터를 통째로 한 번
                //    더 업로드할 필요는 없다. (Backups 폴더는 실수 복구용이라, 내용이 같은 백업이 계속
                //    쌓이는 건 용량/API 호출만 낭비하고 복구에는 도움이 안 됨)
                if (_preSaveHadChanges || !fileId) {
                    // 💡 [2026-09-03 성능] 주 저장 업로드 직후 즉시 백업을 올리면 같은 대역폭을 두 요청이
                    //    경쟁해 둘 다 느려진다. 5초 뒤로 미뤄서 대역폭을 분산한다.
                    //    ⚡ [2026-10-28] 이제 백업은 방금 저장한 파일(file.id)을 Drive 안에서 복사한다(업로드 없음).
                    //    지연을 길게 두면 그사이 다른 저장이 끼어 다른 내용이 복사될 수 있으니 짧게 둔다.
                    setTimeout(function() { window.backupToDrive(saveData, dynamicFileName, file.id); }, 300); // 💡 드라이브 Backups 폴더에 타임스탬프 백업 (48시간 보관)
                } else {
                    console.info('[저장 계측] 변경사항 없음 — 백업 생략');
                }
                // 💡 [성능 수정] 백업과 동일한 이유 — 바뀐 게 없으면 담당자/주요자재 등 인덱스에 들어가는
                //    내용도 지난 저장 때와 같을 수밖에 없다. 변경 없이 재저장할 때마다 공용 인덱스 파일을
                //    통째로 내려받고 다시 올릴 필요는 없다.
                // 💡 [2026-09-03 성능] 인덱스 관련 필드(모델명·고객사·담당자·키워드·완료여부·팀·
                //    주요자재·토픽)가 실제로 바뀐 경우에만 project_index.json 갱신.
                //    간트 행 편집(가장 흔한 저장 이유)과 무관하므로, 평상시 저장의 ~70%는 인덱스 업로드 생략.
                //    ⚠️ [2026-10-27] live window.projectMeta/tabData 대신 saveData(업로드 전 캡처본)를
                //    쓴다 — 전환 후엔 live 쪽이 "다른" 프로젝트 것으로 바뀌어 있을 수 있어서.
                // 🆕 [2026-11-12, 사용자 제보] 'models'(멀티모델 배열, js/22g)가 이 감시 목록에 없어서,
                //    모델 카드 값 자체는 그대로인데 buildProjectIndexEntry의 계산 로직만 바뀐 경우
                //    (이번 사고가 그랬다) project_index.json이 영영 다시 안 만들어졌다 — 모델 카드를
                //    실제로 추가/수정/삭제할 때도 이 필드가 감시 목록에 없으면 같은 문제가 재발한다.
                const _IDX_WATCH_FIELDS = ['모델명', '고객모델명', '고객사', '프로젝트담당자', '인치', '메일키워드', '메일제외키워드', '완료여부', '팀', '개발팀', 'models', '프로젝트코드', 'KTKPN', 'KTK모델명', 'PN_모델명'];
                const _idxSnap = JSON.stringify({
                    pm: _IDX_WATCH_FIELDS.map(function(f) { return (saveData.projectMeta || {})[f]; }),
                    mat: ((saveData.tabData || {}).projectMaterials || []).filter(function(m) { return m && m.useForAnalysis; }).map(function(m) { return [m.ktkPn, m.description]; }),
                    topic: window._getTopicProfile ? window._getTopicProfile(file.id) : null,
                    // 🔍 [2026-11-24] 검색용 멤버·제품군도 감시 — 안 넣으면 담당자만 바꿔 저장했을 때 색인이 옛 멤버를 든다
                    members: window._indexMembersOf(saveData.projectMeta),
                    units: window._indexUnitsOf(saveData.tabData)
                });
                window._lastIndexedSnap = window._lastIndexedSnap || {};
                const _idxChanged = !fileId || window._lastIndexedSnap[file.id] !== _idxSnap;
                // 🆕 [2026-11-12, 사용자 제보] 예전엔 `_preSaveHadChanges &&`가 앞에 더 있었다 —
                //    간트/Summary 편집이 전혀 없으면(changeLogs 등 안 바뀌면) `_idxChanged`가
                //    true여도 건너뛰었다. 그런데 오늘처럼 "모델 카드 값은 그대로인데 계산 코드만
                //    바뀐" 경우(buildProjectIndexEntry 수정)엔 editLog가 전혀 안 남아 `_idxChanged`
                //    가 true가 돼도 영영 반영이 안 됐다. `_idxChanged` 자체가 이미 "인덱스에 들어갈
                //    값이 지난번과 다른가"를 정확히 보는 신호라 `_preSaveHadChanges`는 군더더기였다.
                if (_idxChanged) {
                    window._lastIndexedSnap[file.id] = _idxSnap;
                    // 🆔 [2026-11-23] 저장 당시 값(saveData)으로 — live window.projectMeta 는 그 사이 다른 프로젝트일 수 있다
                    const _sdTab = saveData.tabData || {};
                    window.updateProjectIndexEntry(file.id, dynamicFileName, {
                        pm: saveData.projectMeta || {},
                        materials: _sdTab.projectMaterials || [],
                        jiraKeys: window._jiraProjectKeysOf ? window._jiraProjectKeysOf(_sdTab.jiraLinksByUnit) : [],
                        themeColor: _sdTab.themeColor || '',
                        units: window._indexUnitsOf(_sdTab)
                    }); // 💡 fire-and-forget
                } else {
                    console.info('[저장 계측] 인덱스 관련 필드 불변 — project_index.json 갱신 생략');
                }
                // [2026-10-02] 보류 큐 flush — 현재 프로젝트 외 다른 프로젝트 학습 데이터를 각 Drive 파일에 PATCH
                //   fire-and-forget: 실패해도 pending에 남아 다음 저장 때 재시도, 저장 결과에 영향 없음
                if (window._alFlushPending) {
                    window._alFlushPending(token).catch(function(e) {
                        console.warn('[AI학습 flush] 예외 (다음 저장 때 재시도):', e.message);
                    });
                }
                // 💡 [팀 폴더] 기존 파일(fileId 있음) 재저장 시 — 팀 폴더로 이동 (fire-and-forget, 저장 결과에 영향 없음)
                //    [2026-10-27] live window.projectMeta 대신 saveData.projectMeta(캡처본) 사용.
                const _existingFileTeam = (saveData.projectMeta || {}).팀 || '';
                if (fileId && _existingFileTeam && window._moveFileToTeamFolder) {
                    window._moveFileToTeamFolder(token, file.id, _existingFileTeam);
                }
                // 💡 [2026-10-27] 전환/닫기로 이미 다른 프로젝트를 보고 있는 상태에서 끝난 백그라운드
                //    저장은, 지금 화면과 무관한 성공임을 파일명으로 분명히 알려준다(혼동 방지).
                window.showToast(_stillOnSameSheet
                    ? (window._currentLang === 'en'
                        ? `🎉 Saved as [${dynamicFileName}] in the shared team folder!`
                        : `🎉 팀 공용 폴더에 [${dynamicFileName}] 파일로 안전하게 저장되었습니다!`)
                    : (window._currentLang === 'en'
                        ? `🎉 Background save complete: [${dynamicFileName}]`
                        : `🎉 [${dynamicFileName}] 백그라운드 저장 완료`));
                return true;
            } else {
                console.error("구글 저장 실패 상세 정보:", file);
                let errorMsg = "공유 폴더의 '편집자' 권한이 없거나 업로드 중 오류가 발생했습니다.";
                
                const status = response.status || (file && file.error ? file.error.code : 0);
                if (status === 401) {
                    // 💡 [2026-09-12] 토큰 자체는 멀쩡한데 구글 계정 차원의 보안 재인증(step-up)을 요구해서
                    //    이 앱 버튼만으론 안 풀리던 실제 사례가 있었음 — 해당 가능성도 같이 안내.
                    errorMsg = "🔒 구글 인증 세션이 만료되었습니다.\n\n상단의 [🔵 구글 드라이브 연동하기] 버튼을 다시 눌러 로그인을 완료한 후 저장해 주세요.\n(그래도 안 되면 drive.google.com에 직접 접속해 구글이 추가 인증을 요구하는지 확인 후 완료하고 다시 시도해 주세요)";
                    const authBtn = document.getElementById('auth_button');
                    if (authBtn) {
                        authBtn.disabled = false;
                        authBtn.innerText = window._currentLang === 'en' ? "🔄 Reconnect required (click)" : "🔄 재연동 필요 (클릭)";
                        authBtn.style.borderColor = '#e67e22';
                        authBtn.style.color = '#e67e22';
                    }
                    // 💡 [2026-08-25 신규] 저장 시도 중 발견된 401도 "연결 끊김"으로 취급 — 상단 표시등/토스트/
                    //    (설정된 경우) 텔레그램 알림까지 한 번에 처리해서, 사람이 401을 눈치채기 전에 먼저 알려준다.
                    window._handleDriveDisconnected('save-401');
                } else if (status === 403) {
                    errorMsg = "🚫 공유 폴더 접근 권한이 거부되었습니다.\n\n공유 폴더('1ldb3Bc7dNNSKKgmNviw43aCgrvxQG9bS')에 본인 계정이 '편집자'로 등록되어 있는지 관리자에게 확인해 주세요.";
                } else if (file && file.error) {
                    errorMsg = `구글 드라이브 에러 (${status}): ${file.error.message}`;
                }
                
                // 🐛 [2026-09-11 버그 수정] 실제 저장 실패(권한/인증만료 등)도 3분 자동저장·메일 완전자동배치
                //    같은 백그라운드 경로에서 일어나면 alert이 편집을 가로막았다. suppressAlert일 땐 조용히
                //    토스트로만 알리고 로컬 백업을 남긴다(다음 저장 시도 때 다시 시도됨) — 단, 401(인증 만료)은
                //    이미 위 _handleDriveDisconnected가 상단 표시등/토스트/텔레그램까지 별도로 처리하므로 중복 방지.
                const _saveFailMsg = _svEn ? `❌ Save failed\n\n${errorMsg}` : `❌ 저장 실패\n\n${errorMsg}`;
                window._lastSaveBlockReason = _saveFailMsg;
                if (opts.suppressAlert) {
                    if (status !== 401 && window.showToast) window.showToast(_saveFailMsg, 'error', 8000);
                    if (window._saveLocalBackup) window._saveLocalBackup('autosave-drive-save-failed');
                } else {
                    alert(_saveFailMsg);
                }
            }
        } catch (err) {
            // 🐛 [2026-09-11 버그 수정] try 블록 안의 const _svEn은 catch 블록에서 안 보인다(별개의 블록
            //    스코프) — 여기서 그대로 참조하면 "_svEn is not defined" ReferenceError가 나면서 원래
            //    보여주려던 "구글 드라이브 전송 시스템 에러" 메시지 자체가 통째로 묻혀버렸다(실제 에러
            //    대신 이 새 에러로 조용히 reject됨). catch 블록에서 다시 계산해서 이 문제를 없앤다.
            const _svEn = window._currentLang === 'en';
            let _sysErrMsg = _svEn ? "Google Drive system error: " + err.message : "구글 드라이브 전송 시스템 에러: " + err.message;
            // 🐛 [2026-09-21] "Failed to fetch"는 구글이 거절한 게 아니라 요청이 서버까지 못 갔거나 응답 전에 끊긴 것 —
            //    원인(네트워크/VPN/광고차단/전송 크기)을 사용자가 바로 구분할 수 있게 안내하고 로컬 백업을 남긴다.
            const _isNetErr = err instanceof TypeError && /failed to fetch|networkerror|load failed|network request failed/i.test(String(err.message || ''));
            if (_isNetErr) {
                const _kb = window._lastSaveUploadKB;
                _sysErrMsg += _svEn
                    ? "\n\nThe request never reached Google (network cut before any response). Check: ① internet/VPN/proxy connection ② ad-blocker or security extension blocking googleapis.com ③ the payload size (" + (_kb || '?') + "KB). Your edits are backed up locally; press Save again once the connection is back."
                    : "\n\n구글이 거절한 것이 아니라 요청이 구글까지 가지 못했거나 응답 전에 끊긴 경우입니다. 확인: ① 인터넷/VPN/프록시 연결 ② 광고차단·보안 확장프로그램이 googleapis.com을 막는지 ③ 전송 크기(" + (_kb || '?') + "KB). 편집 내용은 로컬에 백업했으니 연결이 돌아온 뒤 다시 저장해 주세요.";
                try { if (window._saveLocalBackup) window._saveLocalBackup('drive-save-network-error'); } catch (e) { /* 백업 실패는 무시 */ }
                try { if (window._issueLog) window._issueLog({ domain: 'drive', kind: 'fe_network_fail', rid: '', route: 'drive-save',
                    result: { ok: false, http: 0, durMs: 0, errorRaw: String(err.message || err) + ' · ' + (_kb || '?') + 'KB · online=' + navigator.onLine } }); } catch (e) { /* 수집 실패는 무시 */ }
            }
            window._lastSaveBlockReason = _sysErrMsg;
            if (opts.suppressAlert) {
                if (window.showToast) window.showToast(_sysErrMsg, 'error', 8000);
                if (window._saveLocalBackup) window._saveLocalBackup('autosave-drive-system-error');
            } else {
                alert(_sysErrMsg);
            }
            return false;
        } finally { _leaveCritical(); }
    }

    // 🧷 [2026-12-15] 저장이 '이 탭이어야만 하는 구간'(병합 확인~직렬화)을 지나는 중이면 끝날 때까지 기다린다 — 탭을 바꾸는 쪽
    //    (프로젝트 열기·캐시 열기·정시 알람 점검)이 바꾸기 직전에 부른다. 사람 확인창에 걸려 있을 수 있어 상한을 둔다
    //    (넘으면 바꾸고, 저장 쪽이 스스로 멈춘다).
    window.SAVE_CRITICAL_WAIT_MS = window.SAVE_CRITICAL_WAIT_MS || 8000;
    window._waitSaveCritical = async function() {
        const set = window._saveCriticalSections;
        if (!set || !set.size) return;
        await Promise.race([Promise.all(Array.from(set)), new Promise(function(r) { setTimeout(r, window.SAVE_CRITICAL_WAIT_MS); })]);
    };

    // 💡 공개 진입점 — 실제로는 항상 대기열을 거쳐서, 다른 저장/시트전환 작업과 절대 안 겹치게 함
    //    (3분 자동저장 타이머 등 기존 호출부는 전부 그대로 이 이름을 부르므로 별도 수정 불필요)
    // 💡 [2026-10-28, "탭 이동이 느리다" 신고 대응] 예전엔 대기열 슬롯을 _saveToGoogleDriveRaw의
    //    "완료"(=네트워크 업로드까지 전부 끝남, 실측 9~15초/7~8MB)까지 통째로 쥐고 있었다. 그래서
    //    3분 자동저장이나 30초 편집 디바운스(37-project-cache.js _pcScheduleSave)가 업로드 중인
    //    바로 그 순간 사용자가 다른 프로젝트 시트 탭을 클릭하면, switchToSheetWithSave도 같은
    //    _runSerialized 대기열에 묶여 그 업로드가 끝날 때까지 탭 전환 자체가 멈춘 것처럼 보였다.
    //    switchToSheetWithSave/closeSheet의 "저장하고 전환" 경로는 2026-10-27에 이미
    //    _saveToGoogleDriveRaw의 onSafeToSwitch 콜백(병합·충돌처리·직렬화 — "이 시트여야만 하는"
    //    작업 — 이 끝나는 시점, 업로드 시작 직전)으로 똑같은 문제를 풀어뒀다. 여기서는 그 콜백을
    //    공개 진입점에도 그대로 연결해 대기열을 같은 시점에 풀어주고, 실제 업로드는 대기열 밖에서
    //    계속 진행한다. 호출자가 await로 받는 반환 Promise는 여전히 "진짜 완료"(성공/실패) 시점에만
    //    resolve/reject하므로 기존 호출부(결과를 기다리는 14c/15b/44 등)는 그대로 동작한다.
    window.saveToGoogleDrive = function(opts) {
        opts = opts || {};
        const _callerOnSafe = opts.onSafeToSwitch;
        let _resolveResult, _rejectResult;
        const resultPromise = new Promise(function(res, rej) { _resolveResult = res; _rejectResult = rej; });
        window._runSerialized(function() {
            return new Promise(function(releaseQueue) {
                let _released = false;
                const _release = function() { if (_released) return; _released = true; releaseQueue(); };
                const rawPromise = window._saveToGoogleDriveRaw(Object.assign({}, opts, {
                    onSafeToSwitch: function() {
                        if (_callerOnSafe) { try { _callerOnSafe(); } catch (e) { console.error('[저장] onSafeToSwitch 콜백 오류:', e); } }
                        _release(); // 대기열은 여기서 즉시 풀어줌 — 업로드는 대기열 밖에서 계속 진행
                    }
                }));
                rawPromise.then(function(ok) { _release(); _resolveResult(ok); },
                                 function(err) { _release(); _rejectResult(err); });
            });
        });
        return resultPromise;
    };

    // 💡 [2026-10-27, 체감속도 개선 — "저장이 느리다" 신고] 편집 내용은 이미 메모리(globalData)에만
    //    있다가 "저장" 버튼을 누르는 순간에야 Drive로 올라간다. 지금까지는 그 버튼 클릭이 실제 Drive
    //    업로드(보통 7~8MB · 10~15초, 콘솔 [저장 계측] 실측)가 끝날 때까지 아무 반응 없이 멈춘 것처럼
    //    보였다. ① "시작했다"는 신호만 즉시 보여준 뒤 ② 실제 Drive 업로드는 기다리지 않고 뒤에서
    //    진행한다("로컬 우선 + 저장 이벤트에만 서버 동기화"). 성공/실패/충돌 알림은 saveToGoogleDrive
    //    내부(_saveToGoogleDriveRaw)가 그대로 처리하므로 여기서 중복으로 "완료" 토스트를 띄우지 않는다
    //    — "시작"과 "완료"를 섞으면, 드물게 필수 정보 누락 등으로 검증에서 막히는 경우 "저장됨"→
    //    "입력하세요" 알림이 모순되게 이어진다.
    //    ⚠️ [2026-10-28 버그 수정] 처음엔 여기서 _saveLocalBackup()도 바로 호출해 "즉시 로컬 안전망"을
    //    만들려 했는데, 이게 바로 "오늘 적용한 코드가 앱을 느리게 만들었다"의 실제 원인이었다 —
    //    _saveLocalBackup()은 전체 프로젝트(이 저장소는 메일 원문까지 포함해 보통 7~8MB)를 매번
    //    JSON.stringify + localStorage.setItem 하는, Drive 업로드 못지않게 무거운 동기 작업이다.
    //    그걸 "클릭하는 바로 그 순간"에 동기로 실행해서 클릭 반응 자체를 몇 초씩 막아버렸다(정작 막으려던
    //    문제를 다른 모양으로 재현한 것). 게다가 완전히 불필요한 중복이었다 — _saveToGoogleDriveRaw는
    //    suppressAlert:true(이 함수의 모든 호출부가 항상 넘김)일 때 실패 경로에서 이미
    //    _saveLocalBackup()을 호출한다(아래 catch/실패 분기 참고). 즉 "저장이 실제로 실패했을 때"의
    //    안전망은 이미 있었는데, 그 위에 "클릭할 때마다 무조건" 한 번 더 얹은 셈이라 득 없이 손해만 봤다.
    window._saveToGoogleDriveOptimistic = function(opts) {
        opts = opts || {};
        if (window.showToast) {
            window.showToast(window._t('💾 저장 시작 — Drive 동기화는 뒤에서 진행됩니다', '💾 Save started — syncing to Drive in the background'), 'info', 2500);
        }
        window.saveToGoogleDrive(opts).catch(function(e) {
            console.error('[저장] 백그라운드 Drive 동기화 예외:', e);
            if (window.showToast) window.showToast(window._t('⚠️ Drive 동기화 중 오류 — 잠시 후 다시 저장해주세요', '⚠️ Error syncing to Drive — please try saving again shortly'), 'error', 8000);
        });
    };

    // 💡 Backups 폴더의 백업 목록 조회
    window.loadBackupList = async function() {
        try {
            const tokenObj = gapi.client.getToken();
            const token = (tokenObj ? tokenObj.access_token : null) || window.googleAccessToken;
            if (!token) { alert(window._t("🔒 구글 인증이 필요합니다. 상단의 연동 버튼을 눌러주세요.", "🔒 Google authentication is required. Please click the connect button at the top.")); return; }
            const folderId = await window.getOrCreateBackupFolder(token);
            // 💡 'in ancestors' 미지원 → Backups/ 바로 아래 팀 서브폴더까지 포함해 OR 쿼리 구성
            const backupParentsQ = window._buildParentsQuery
                ? await window._buildParentsQuery(folderId)
                : `'${folderId}' in parents`;
            let response = await gapi.client.drive.files.list({
                q: `mimeType='application/json' and trashed=false and (${backupParentsQ})`,
                fields: 'files(id, name, createdTime, appProperties)', orderBy: 'createdTime desc', corpora: 'allDrives', includeItemsFromAllDrives: true, supportsAllDrives: true
            });
            let files = response.result.files;
            if (!files || files.length === 0) {
                window.showToast(window._currentLang === 'en' ? "No backup files found. Save once to create a backup." : "저장된 백업이 없습니다. 저장을 한 번 하면 백업이 생성됩니다.", 'error');
                return;
            }
            // 💡 [팀 그룹핑] project_index 캐시 로드 (병렬 — 백업 목록 조회와 겹쳐서 지연 없음)
            const indexProjects = window._loadProjectIndexForModal ? await window._loadProjectIndexForModal().catch(function() { return []; }) : [];
            window.showBackupFileModal(files, indexProjects);
            window.showToast(window._currentLang === 'en' ? "🔄 Backup list loaded. Select a point to restore." : "🔄 백업 목록을 불러왔습니다. 복원할 시점을 선택해 주세요.");
        } catch (err) { alert(window._t("백업 목록 조회 실패: ", "Failed to fetch backup list: ") + err.message); }
    };

    // 💡 백업 파일명(백업_<원본이름>_<YYYYMMDD>_<HHMM>.json)에서 원본 프로젝트 파일명을 복원
    window._backupOrigFileName = function(backupFileName) {
        return backupFileName.replace(/^백업_/, '').replace(/_\d{8}_\d{4}\.json$/i, '') + '.json';
    };

    // 💡 [프로젝트 복원] 팀(외부) → 프로젝트(내부) → 백업 시점 행 — showDriveFileModal과 동일한 2단 구조.
    //    indexProjects: project_index entries (팀 정보 조회용, 없으면 빈 배열 전달)
    window.showBackupFileModal = function(files, indexProjects) {
        indexProjects = Array.isArray(indexProjects) ? indexProjects : (window._piModalCache || []);
        const _en = window._currentLang === 'en';
        let listContainer = document.getElementById('drive-file-list');
        if (!listContainer) return;
        listContainer.innerHTML = '';

        // 모달 제목/설명 설정 (showDriveFileModal과 같은 요소 공유)
        const _title = document.getElementById('drive-modal-title');
        if (_title) _title.textContent = _en ? '🔄 Project Restore' : '🔄 프로젝트 복원';
        const _desc = document.getElementById('drive-modal-desc');
        if (_desc) _desc.textContent = _en ? 'Select a backup to restore. Opens as a new sheet — press [Save] to apply.' : '복원할 백업 시점을 선택해 주세요. 새 시트로 열리며, 확인 후 [저장]을 눌러야 드라이브에 반영됩니다.';
        const _actionSlot = document.getElementById('drive-modal-action-slot');
        if (_actionSlot) _actionSlot.innerHTML = ''; // 복원 모달엔 액션 버튼 없음
        // 🔍 [2026-11-30 "주소록 모달 통일"] 프로젝트 불러오기 창의 검색칸은 프로젝트 목록 전용 — 여기서 치면 목록이 프로젝트로 바뀌어 버렸다
        const _sbHide = document.getElementById('drive-modal-search'); if (_sbHide) _sbHide.style.display = 'none';

        // ── 팀 팔레트 (showDriveFileModal과 동일한 상수) ─────────────────────────────────
        const _TEAM_PAL = [
            { h:'#cfe6fa', b:'#a5c8f0', t:'#1a4f7a', hv:'#b8d8f0' },
            { h:'#c9ecd3', b:'#a8dab8', t:'#1a6640', hv:'#b0dfc0' },
            { h:'#ffe3b3', b:'#ffc078', t:'#7a4800', hv:'#ffd090' },
            { h:'#e0d8ff', b:'#b8a9f0', t:'#3a2080', hv:'#cec4ff' },
            { h:'#ffd6d0', b:'#f0a9a5', t:'#7a2020', hv:'#ffc0b8' },
            { h:'#c8f0e8', b:'#80d0c0', t:'#005040', hv:'#b0e8dc' },
            { h:'#fdf0b0', b:'#f0d060', t:'#604800', hv:'#fbe898' },
            { h:'#e8d8f0', b:'#c0a0d8', t:'#501060', hv:'#d8c4e8' },
            { h:'#d8f0d8', b:'#90d090', t:'#205020', hv:'#c4e8c4' },
        ];
        function _pal(teamName) {
            if (!teamName) return { h:'#e9ecef', b:'#ced4da', t:'#495057', hv:'#dee2e6' };
            const m = teamName.match(/(\d+)/);
            if (m) return _TEAM_PAL[(parseInt(m[1], 10) - 1) % _TEAM_PAL.length];
            let hsh = 0;
            for (let i = 0; i < teamName.length; i++) hsh = (hsh * 31 + teamName.charCodeAt(i)) & 0xffff;
            return _TEAM_PAL[hsh % _TEAM_PAL.length];
        }
        const UNASSIGNED_TEAM = _en ? '(No Team)' : '미지정 팀';

        // ── 팀 → { origName → {pm, files[]} } 구조 구성 ────────────────────────────────
        const teamMap = {};
        files.forEach(function(file) {
            const origName = window._backupOrigFileName(file.name);
            // project_index에서 원본 파일명으로 팀 조회
            let team = '', pm = '';
            if (indexProjects.length) {
                const entry = indexProjects.find(function(p) { return p.file_name === origName; });
                if (entry) { team = entry.team || ''; pm = entry.assignee || ''; }
            }
            team = team || UNASSIGNED_TEAM;
            if (!teamMap[team]) teamMap[team] = {};
            if (!teamMap[team][origName]) teamMap[team][origName] = { pm: pm, files: [] };
            teamMap[team][origName].files.push(file);
        });

        // 팀 정렬
        const teamNames = Object.keys(teamMap).sort(function(a, b) {
            if (a === UNASSIGNED_TEAM) return 1;
            if (b === UNASSIGNED_TEAM) return -1;
            const na = parseInt((a.match(/\d+/) || ['0'])[0], 10);
            const nb = parseInt((b.match(/\d+/) || ['0'])[0], 10);
            if (!isNaN(na) && !isNaN(nb) && na !== nb) return na - nb;
            return a.localeCompare(b, 'ko');
        });

        // ── 팀 아코디온 렌더링 ─────────────────────────────────────────────────────────
        teamNames.forEach(function(teamName) {
            const projMap = teamMap[teamName];
            const teamAllFiles = Object.values(projMap).reduce(function(acc, g) { return acc.concat(g.files); }, []);
            const pal = teamName === UNASSIGNED_TEAM ? { h:'#e9ecef', b:'#ced4da', t:'#495057', hv:'#dee2e6' } : _pal(teamName);

            const teamWrap = document.createElement('div');
            teamWrap.style.cssText = 'border:1.5px solid ' + pal.b + '; border-radius:10px; overflow:hidden;';

            const teamHdr = document.createElement('div');
            teamHdr.style.cssText = 'padding:10px 14px; background:' + pal.h + '; cursor:pointer; display:flex; align-items:center; gap:8px; user-select:none;';
            teamHdr.onmouseover = function() { teamHdr.style.background = pal.hv; };
            teamHdr.onmouseout  = function() { teamHdr.style.background = pal.h; };
            const teamArrow = document.createElement('span');
            teamArrow.style.cssText = 'font-size:12px; color:' + pal.t + '; width:14px; display:inline-block;';
            teamArrow.textContent = '▾';
            const teamLbl = document.createElement('span');
            teamLbl.style.cssText = 'font-size:14px; font-weight:bold; color:' + pal.t + '; flex:1;';
            teamLbl.textContent = '🏢 ' + teamName + ' (' + Object.keys(projMap).length + (_en ? ' projects)' : '개 프로젝트)');
            teamHdr.appendChild(teamArrow);
            teamHdr.appendChild(teamLbl);

            const teamBody = document.createElement('div');
            teamBody.style.cssText = 'display:flex; flex-direction:column; gap:6px; padding:8px; background:#fafafa;';

            teamHdr.onclick = function() {
                const c = teamBody.style.display === 'none';
                teamBody.style.display = c ? 'flex' : 'none';
                teamArrow.textContent = c ? '▾' : '▸';
                if (window._mreszRefit) window._mreszRefit('drive-file-modal');
            };

            // ── 프로젝트 서브 아코디온 ────────────────────────────────────────────────────
            const projNames = Object.keys(projMap).sort(function(a, b) { return a.localeCompare(b, 'ko'); });
            projNames.forEach(function(origName) {
                const grp = projMap[origName];
                const projWrap = document.createElement('div');
                projWrap.style.cssText = 'border:1px solid #e0e0e0; border-radius:8px; overflow:hidden;';
                const projHdr = document.createElement('div');
                projHdr.style.cssText = 'padding:8px 12px; background:#f2f4f6; cursor:pointer; display:flex; align-items:center; gap:6px; font-weight:bold; font-size:12.5px; color:#444; user-select:none; transition:background .15s;';
                projHdr.onmouseover = function() { projHdr.style.background = '#e8eaed'; };
                projHdr.onmouseout  = function() { projHdr.style.background = '#f2f4f6'; };
                const projArrow = document.createElement('span');
                projArrow.style.cssText = 'font-size:10px; width:12px; display:inline-block;';
                projArrow.textContent = '▸';
                const projLbl = document.createElement('span');
                // 담당자(PM)가 있으면 괄호 안에 표시
                projLbl.textContent = '📜 ' + origName + ' (' + grp.files.length + ')' + (grp.pm ? ' · 👤 ' + grp.pm : '');
                projHdr.appendChild(projArrow);
                projHdr.appendChild(projLbl);
                const projBody = document.createElement('div');
                projBody.style.cssText = 'display:none; flex-direction:column; gap:8px; padding:8px;';
                projHdr.onclick = function() {
                    const c = projBody.style.display === 'none';
                    projBody.style.display = c ? 'flex' : 'none';
                    projArrow.textContent = c ? '▾' : '▸';
                    if (window._mreszRefit) window._mreszRefit('drive-file-modal');
                };
                grp.files.forEach(function(file) {
                    const d = new Date(file.createdTime);
                    const dateStr = d.toLocaleDateString() + ' ' + d.toLocaleTimeString();
                    const rowC = window._driveRowThemeColors ? window._driveRowThemeColors(file) : { bg:'#e8f4fd', border:'#a5c8f0', hoverBg:'#cfe6fa', hoverBorder:'#7fb0dd' };
                    const fileBtn = document.createElement('div');
                    fileBtn.style.cssText = 'padding:9px 14px; border:1px solid ' + rowC.border + '; border-radius:8px; cursor:pointer; transition:background .15s, border-color .15s; display:flex; justify-content:space-between; align-items:center; background:' + rowC.bg + ';';
                    fileBtn.onmouseover = function() { this.style.background = rowC.hoverBg; this.style.borderColor = rowC.hoverBorder; };
                    fileBtn.onmouseout  = function() { this.style.background = rowC.bg;      this.style.borderColor = rowC.border; };
                    fileBtn.onclick = function() { window.executeRestoreBackup(file.id, file.name); };
                    fileBtn.innerHTML = '<div style="font-weight:bold; color:#333; font-size:14px;">🗄 ' + escapeHtml(file.name) + '</div><div style="font-size:12px; color:#868e96;">' + dateStr + '</div>';
                    projBody.appendChild(fileBtn);
                });
                projWrap.appendChild(projHdr);
                projWrap.appendChild(projBody);
                teamBody.appendChild(projWrap);
            });

            teamWrap.appendChild(teamHdr);
            teamWrap.appendChild(teamBody);
            listContainer.appendChild(teamWrap);
        });

        document.getElementById('drive-file-modal-overlay').style.display = 'flex';
        if (window.bringModalToFront) window.bringModalToFront('drive-file-modal-overlay');   // 이미 열려 다른 창 뒤에 있어도 앞으로
    };

    window.executeRestoreBackup = async function(fileId, fileName) {
        window.closeDriveModal();
        if (!confirm(window._t(`[${fileName}] 백업으로 복원하시겠습니까?\n새 시트로 열리며, 확인 후 [저장]을 눌러야 드라이브에 반영됩니다.`, `Restore from backup [${fileName}]?\nOpens as a new sheet — press [Save] afterward to apply to Drive.`))) return;
        try {
            const tokenObj = gapi.client.getToken();
            const token = (tokenObj ? tokenObj.access_token : null) || window.googleAccessToken;
            let response = await gapi.client.drive.files.get({ fileId: fileId, alt: 'media', supportsAllDrives: true });
            let saveData = response.result;
            if (saveData && saveData.globalData) {
                // 💡 [버그 수정] 예전엔 currentDriveFileId를 그대로 둔 채 지금 화면 위에 복원 데이터만
                //    덮어썼음 — "저장"을 누르면 그 순간 열려있던 "다른" 프로젝트의 Drive 파일에 이
                //    백업 내용이 통째로 덮어써질 위험이 있었다(AMUSNET 사고의 유력한 원인). 이제는:
                //    ① 항상 새 시트로 열어서 지금 보던 화면은 그대로 보존하고,
                //    ② 백업의 원본 파일명으로 "지금 살아있는" 파일을 찾아 있으면 그 파일로, 없으면
                //       (원본이 삭제된 경우 등) 새 파일로 저장되도록 currentDriveFileId를 정확히 맞춘다.
                const origName = window._backupOrigFileName(fileName);
                let existingFileId = null;
                try { existingFileId = token ? await window.findSaveFile(origName) : null; } catch (e) {}

                const sheetKey = 'restore_' + fileId;
                window._openAsNewSheet(sheetKey, existingFileId, origName);

                globalData = saveData.globalData.map(function(obj) {
                    let row = obj.data;
                    // 💡 [2026-10-28] 새 시트로 여는 진짜 "프로젝트 열기"라 WBS 접힘(_wbsCollapsed)은
                    //    옛 저장분에 남아있어도 무시 — 04c _serializeGD 주석 참고.
                    for (let key in obj) { if (key !== 'data' && key !== '_wbsCollapsed') row[key] = obj[key]; }
                    return row;
                });
                window.changeLogs = saveData.changeLogs || [];
                window.lastSavedLogCount = 0; // 복원본은 아직 Drive에 저장 안 된 상태이므로 "변경사항 있음"으로 취급
                window._nonGanttDirty = true;
                colIdx = saveData.colIdx || colIdx;
                filterColumns = saveData.filterColumns || filterColumns;
                window.projectMeta = saveData.projectMeta || {}; // 🧷 직전 프로젝트 것을 물려받지 않는다
                window.tabData = saveData.tabData || {};
                window.projectDistributions = saveData.distributions || [];
                if (window._ownStamp) window._ownStamp(true);
                window.mcNormalizeAfterLoad();
                // ⚡ [2026-10-28] populateTabData()는 mcNormalizeAfterLoad() 끝에서 이미 부른다 — 여기서 또 부르면 Summary·BOM·자재·주소록 탭을 매번 두 번 그렸다(시트 전환 실측 최대 457ms 중 절반).
                window.currentDriveFileId = existingFileId; // 있으면 그 파일로 갱신 저장, 없으면(null) 저장 시 새 파일 생성
                window.currentDriveFileName = origName;
                window.updateCurrentFileLabel();
                window.recalculateSchedules();
                window.renderSheetTabsBar();
                window._compareTargetId = null;
                if (saveData.scheduleBaselines && saveData.scheduleBaselines.length) {
                    window._scheduleBaselines = saveData.scheduleBaselines;
                    if (typeof persistScheduleBaselines === 'function') persistScheduleBaselines();
                } else if (window.loadScheduleBaselines) {
                    window.loadScheduleBaselines();
                }

                const msg = existingFileId
                    ? window._t(`🎉 [${fileName}] 백업으로 복원되었습니다 (원본: ${origName}). 확인 후 [저장]을 누르면 그 프로젝트에 반영됩니다.`, `🎉 Restored from [${fileName}] (original: ${origName}). Press [Save] to apply to that project.`)
                    : window._t(`🎉 [${fileName}] 백업으로 복원되었습니다. 원본 "${origName}"이 지금 존재하지 않아 [저장] 시 새 파일로 생성됩니다.`, `🎉 Restored from [${fileName}]. Original "${origName}" no longer exists — [Save] will create a new file.`);
                window.showToast(msg);
            }
        } catch (err) { alert(window._t("백업 복원 실패: ", "Failed to restore backup: ") + err.message); }
    };

    // ═══════════════════════════════════════════════════════════
    // 📑 [멀티 시트] 여러 프로젝트를 엑셀 워크북 시트처럼 한 탭에서 동시에 열어두기
    //    구조: 실제 편집/렌더링 로직(수천 곳)은 지금처럼 전역 변수(globalData/colIdx/...)를
    //    그대로 쓰고, "시트 전환"은 그 전역 변수 묶음을 통째로 저장했다가 다시 꽂아넣는 방식.
    //    → 기존 코드는 단 한 줄도 안 건드리고, 로드/전환 시점만 감싸서 다중 시트를 흉내냄.
    // ═══════════════════════════════════════════════════════════
    window._sheets = window._sheets || [];       // [{ key, fileId, fileName, snapshot }]
    window._activeSheetKey = window._activeSheetKey || null;

    // 현재 화면에 떠 있는 전역 상태를 통째로 캡처 (참조만 저장 — 시트 전환 중엔 해당 시트가 "비활성"이라 아무도 안 건드림)
    window._snapshotCurrentSheet = function() {
        return {
            globalData, colIdx, filterColumns, currentFilters, existingDevStages,
            projectMeta: window.projectMeta, tabData: window.tabData,
            projectDistributions: window.projectDistributions,
            changeLogs: window.changeLogs, lastSavedLogCount: window.lastSavedLogCount,
            currentDriveFileId: window.currentDriveFileId, currentDriveFileName: window.currentDriveFileName,
            // 🐛 [2026-11-24 실측 — AMUSNET 탭에서 "이동하기 전에 저장할까요?" 가 끝없이] '저장 안 한 변경' 표시 둘(Summary 편집·테마색)은
            //    **전역 하나**였고 탭 스냅샷에 없었다. [저장하고 이동] 은 탭을 먼저 바꾸고 저장을 뒤에서 끝내는데, 그때 이미 다른 탭이라
            //    전역 표시를 못 지우고 → 그 표시가 **다음 탭으로 그대로 넘어가** 매번 다시 묻고, 같은 내용을 또 저장했다
            //    (쓰기 기록: 55C 1,759,922B 를 5:47~6:01 사이 다섯 번). → 탭마다 들고 다닌다.
            _nonGanttDirty: !!window._nonGanttDirty, _cpThemeDirty: !!window._cpThemeDirty,
        };
    };

    // 스냅샷을 전역 변수에 다시 꽂아넣고 화면을 그 시점으로 되돌림 (executeLoadFile 성공 시 하던 일과 동일)
    // 🆕 [2026-10-28] isFreshOpen — switchToSheet/closeSheet처럼 "이미 열려있던 탭끼리 전환"할 때는
    //    false(기본값)로 호출해 보던 그대로(WBS 펼침 상태 포함) 유지한다. 파일 목록에서 "진짜 새로
    //    프로젝트를 열" 때(37-project-cache.js 캐시 히트 경로)만 true로 호출 — 그 스냅샷은 Drive에서
    //    막 받아왔거나(Layer3 pre-fetch) 예전에 이 파일을 닫을 때의 펼침 상태를 그대로 들고 있을 수
    //    있어(Layer1 캐시), "닫았다 다시 열면 0레벨만" 요구사항대로 강제로 접는다.
    window._restoreSheetSnapshot = function(snap, isFreshOpen) {
        globalData = snap.globalData; colIdx = snap.colIdx; filterColumns = snap.filterColumns;
        currentFilters = snap.currentFilters; existingDevStages = snap.existingDevStages;
        window.projectMeta = snap.projectMeta; window.tabData = snap.tabData;
        window.projectDistributions = snap.projectDistributions;
        window.changeLogs = snap.changeLogs; window.lastSavedLogCount = snap.lastSavedLogCount;
        window.currentDriveFileId = snap.currentDriveFileId; window.currentDriveFileName = snap.currentDriveFileName;
        if (window._ownStamp) window._ownStamp(!!isFreshOpen);
        // 탭마다 들고 다니는 '저장 안 한 변경' 표시(위 _snapshotCurrentSheet 주석) — 옛 스냅샷엔 없으니 없으면 '깨끗함'
        window._nonGanttDirty = !!snap._nonGanttDirty; window._cpThemeDirty = !!snap._cpThemeDirty;
        if (isFreshOpen && globalData) {
            for (let i = 1; i < globalData.length; i++) { if (globalData[i]) delete globalData[i]._wbsCollapsed; }
        }
        // 💡 [버그 수정] 계획(Baseline)은 프로젝트별로 분리 저장되므로, 시트를 전환하면 그 시트(프로젝트) 것으로 다시 로드
        //    (예전엔 브라우저 전체에 계획 목록이 하나뿐이라, 시트를 바꿔도 같은 계획이 그대로 보였음)
        window._compareTargetId = null;
        if (window.loadScheduleBaselines) window.loadScheduleBaselines();

        window.mcNormalizeAfterLoad();
        // ⚡ [2026-10-28] populateTabData()는 mcNormalizeAfterLoad() 끝에서 이미 부른다 — 여기서 또 부르면 Summary·BOM·자재·주소록 탭을 매번 두 번 그렸다(시트 전환 실측 최대 457ms 중 절반).
        window.updateCurrentFileLabel();
        window.recalculateSchedules();
        if (typeof renderTable === 'function') renderTable(globalData);
        window.renderSheetTabsBar();
        // 💡 [멀티시트] 알람 탭은 collectAlarmItems()가 매번 새로 훑는 캐시성 뷰라, 시트를 전환해도
        //    자동으로 안 다시 그려서 "이전 시트의 알람 목록이 그대로 남는" 버그가 있었음 — 지금 알람 탭이
        //    열려있으면(Alarm/Notice 어느 쪽이든) 새 시트 기준으로 즉시 다시 그림
        const tabAlarmEl = document.getElementById('tab-alarm');
        if (tabAlarmEl && tabAlarmEl.classList.contains('active')) {
            if (window._alarmView === 'notice' && window.renderNoticeTab) window.renderNoticeTab();
            else if (window.renderAlarmTab) window.renderAlarmTab();
        }
        // 💡 [멀티시트 버그 수정] Calendar/Weekly Report도 알람 탭처럼 매번 새로 훑어 그리는 캐시성 뷰라,
        //    시트를 전환해도 자동으로 안 다시 그려서 "이전 시트의 일정이 그대로 남는" 버그가 있었음
        //    (switchTab()이 탭 진입 시 하는 갱신과 동일 — 지금 그 탭이 열려있으면 새 시트 기준으로 즉시 다시 그림)
        const tabCalEl = document.getElementById('tab-calendar');
        if (tabCalEl && tabCalEl.classList.contains('active') && window.calRender) window.calRender();
        const tabWeeklyEl = document.getElementById('tab-weekly');
        if (tabWeeklyEl && tabWeeklyEl.classList.contains('active') && window.showWeeklyReport) window.showWeeklyReport();
        // 💡 [멀티시트 버그 수정 2026-10-20] BOM도 같은 캐시성 뷰다 — 프로젝트마다 따로
        //    들고 있는데(tabData.bomByUnit / tabData.elecBomByType) 시트를 전환해도 다시 그리지
        //    않아서 "Customer SPEC은 바뀌는데 BOM만 이전 프로젝트 것이 남는" 문제가 있었다(사용자 제보).
        //    탭 진입(switchTab)에는 갱신이 걸려 있었지만, **그 탭에 머문 채 시트만 바꾸면** 안 걸린다.
        const tabBomEl = document.getElementById('tab-bom');
        if (tabBomEl && tabBomEl.classList.contains('active')) {
            if (window.bomFillLayoutOptions) window.bomFillLayoutOptions();
            if (window.bomRender) window.bomRender();
        }
        // Elec Parts 안에 **내장된** BOM 뷰. _elecBomOpen을 다시 부르면 표뿐 아니라 자재번호 칸까지
        // 새 프로젝트 기준으로 다시 고른다(저장값 / 주요자재 부품코드).
        // ⚠️ `_elecBomType`만 보면 안 된다 — _switchElecView(js/23)가 BOM 화면을 숨기면서도 그 값은
        //    지우지 않으므로, PANEL을 보고 있는데 BOM이 튀어나온다. **실제로 보이는지**로 판단할 것.
        const tabElecEl = document.getElementById('tab-elecparts');
        const elecBomView = document.getElementById('elec-view-bom');
        if (tabElecEl && tabElecEl.classList.contains('active') && window._elecBomType &&
            elecBomView && elecBomView.style.display !== 'none' && window._elecBomOpen) {
            window._elecBomOpen(window._elecBomType);
        }
    };

    // fileId 기준으로 이미 열려있는 시트 찾기
    window._findSheetByFileId = function(fileId) {
        return window._sheets.find(function(s) { return s.fileId === fileId; });
    };

    // 지금 활성 시트가 있으면 현재 화면 상태를 그 시트 슬롯에 저장(전환 전 항상 호출)
    window._commitActiveSheet = function() {
        if (!window._activeSheetKey) return;
        if (window._ownStamp) window._ownStamp(); // 떠나기 전에 이 탭 것이라고 적어 둔다(js/119)
        const cur = window._sheets.find(function(s) { return s.key === window._activeSheetKey; });
        if (cur) { cur.snapshot = window._snapshotCurrentSheet(); cur.fileName = window.currentDriveFileName || cur.fileName; }
    };

    // key로 시트 전환 (메모리 스냅샷만 — Drive 저장 없음. 배경 알람체크가 시트를 빠르게
    // 훑고 지나가려고 내부적으로 쓰는 저수준 함수라 여기서 저장까지 하면 안 됨)
    window.switchToSheet = function(key) {
        if (key === window._activeSheetKey) return;
        window._commitActiveSheet();
        const target = window._sheets.find(function(s) { return s.key === key; });
        if (!target) return;
        window._activeSheetKey = key;
        window._restoreSheetSnapshot(target.snapshot);
    };

    // 💡 [사용자 전환] 사람이 직접 다른 프로젝트 시트로 넘어갈 때 쓰는 진입점 — 지금 보던 시트에
    //    "저장 안 한 변경사항"이 있을 때만 Google Drive에 먼저 저장한 뒤 전환한다.
    //    💡 [속도 개선] 예전엔 매번 무조건 저장해서 전환이 느렸음 — 3분 자동저장/창닫기 경고와
    //    똑같은 기준(changeLogs.length가 마지막 저장 시점보다 늘었는지)으로 "진짜 변경됐을 때만" 저장
    // 💡 [긴급 버그 수정] 저장(_saveToGoogleDriveRaw)과 시트전환(switchToSheet)을 한 덩어리로 묶어서
    //    같은 대기열(_runSerialized)에 넣는다 — 이렇게 해야 "저장이 끝나고 전환하기 직전"에 다른
    //    저장(3분 자동저장 등)이 끼어들어 서로 다른 시점의 데이터가 뒤섞이는 사고를 막을 수 있음.
    //    (공개 saveToGoogleDrive()는 안 부르고 raw를 직접 호출 — 같은 대기열에 재진입하면 데드락 남)
    window.switchToSheetWithSave = function(key, silent) {
        return window._runSerialized(async function() {
            if (key === window._activeSheetKey) return;
            const _en = window._currentLang === 'en';
            // 💡 [버그 수정] "저장할 변경사항이 있는지"를 currentDriveFileId 존재 여부로도 같이 걸었었다.
            //    그런데 아직 한 번도 저장한 적 없는 "새 프로젝트"는 fileId가 없어서 이 조건이 항상 거짓이
            //    되어, 다른 시트로 전환할 때 저장 시도 자체를 건너뛰고 조용히 넘어갔다 — 새 프로젝트에
            //    쏟은 작업이 아무 경고도 없이 사라질 수 있는 유실 지점이었다(어제 버전부터 있던 문제,
            //    오늘 손댄 코드는 아니지만 마침 오늘 다룬 영역이라 같이 발견됨). fileId 유무와 무관하게
            //    실제로 바뀐 게 있으면 저장을 시도한다.
            const hasUnsavedChanges = window._hasUnsavedChangesNow();
            if (hasUnsavedChanges) {
                if (silent) {
                    // 💡 [2026-08-25] "전체 프로젝트 한 번에 열기" 같은 배치 흐름에서 호출될 때(silent=true)는
                    //    파일마다 모달이 뜨면 자동화가 끊기므로, 예전처럼 조용히 저장만 시도하고 진행한다.
                    const ok = await window._saveToGoogleDriveRaw({ suppressAlert: true });
                    if (!ok) {
                        const _why = window._lastSaveBlockReason || '';
                        if (!confirm((_why ? _why + '\n\n' : '') + (_en
                            ? 'Save failed. Move to another project anyway?\n(Current screen content is kept in memory)'
                            : '저장에 실패했습니다. 그래도 다른 프로젝트로 이동할까요?\n(지금 화면 내용은 메모리에 임시 보관됩니다)'))) return;
                    }
                } else {
                    // 💡 [2026-08-25 신규] 사람이 직접 탭을 클릭해 이동할 때는 무조건 조용히 저장하지 않고,
                    //    "저장하고 이동 / 저장 안 함 / 취소" 3지선다 모달로 직접 고르게 한다(closeSheet와 동일 패턴).
                    const cur = window._sheets.find(function(s) { return s.key === window._activeSheetKey; });
                    const choice = await window._showSaveChoiceModal(cur && cur.fileName, 'switch');
                    if (choice === 'cancel') return;
                    if (choice === 'save') {
                        // 💡 [2026-10-27, 체감속도 개선] 예전엔 여기서 전체 업로드(보통 9~15초)가 끝날
                        //    때까지 전환 자체가 멈췄다 — 저장 버튼에 적용한 것과 동일한 "로컬 우선 +
                        //    백그라운드 동기화"로 바꾼다. _saveToGoogleDriveRaw의 onSafeToSwitch는 병합/
                        //    충돌처리/직렬화처럼 "지금 이 시트여야만" 안전한 작업이 전부 끝난 뒤(업로드
                        //    시작 직전)에만 불린다 — 그 전에는 절대 전환하지 않으므로 다른 프로젝트
                        //    데이터가 섞이지 않는다. 실패 시 "그래도 이동?" 확인창은 더 못 띄우지만
                        //    (전환이 이미 끝난 뒤라서), 실패 자체는 _saveToGoogleDriveRaw 내부가
                        //    suppressAlert:true 경로에서 이미 토스트 + _saveLocalBackup()으로 알린다.
                        //    ⚠️ [2026-10-28 버그 수정] 여기서도 똑같이 _saveLocalBackup()을 미리 한 번
                        //    더 불렀었는데, 바로 이게 "오늘 코드가 느려졌다"의 원인이었다 — 전체 프로젝트
                        //    (7~8MB)를 매번 동기로 JSON.stringify+localStorage.setItem 해서 클릭(탭 전환)
                        //    자체가 몇 초씩 멈췄다. _saveToGoogleDriveOptimistic과 같은 이유로 제거.
                        if (window.showToast) window.showToast(_en ? '💾 Saving in background...' : '💾 백그라운드로 저장 중...', 'info', 2500);
                        await new Promise(function(resolve) {
                            window._saveToGoogleDriveRaw({ suppressAlert: true, onSafeToSwitch: resolve })
                                .catch(function(e) { console.error('[시트 전환] 백그라운드 저장 예외:', e); });
                        });
                    }
                    // choice === 'discard' → 저장 없이 그대로 이동
                }
            }
            window.switchToSheet(key);
        });
    };

    // 💡 [2026-08-25 신규 → 2026-08-25 범용화] 원래 시트 탭 "✕" 닫기 전용이었는데, "프로젝트 열기"·
    //    "Sheet 이동" 등 저장 여부를 물어야 하는 다른 곳에서도 그대로 재사용하도록 action 파라미터로
    //    문구만 갈아끼울 수 있게 일반화했다. 브라우저 기본 confirm()은 OK/Cancel 2개뿐이라
    //    "저장하고 진행 / 저장 안 하고 진행 / 취소" 3가지를 표현할 수 없어 직접 만듦.
    //    Promise로 감싸서 호출부에서 await로 선택 결과('save'|'discard'|'cancel')를 그대로 받는다.
    window._SAVE_CHOICE_LABELS = {
        close:  { ko: { title: '닫기 전에 변경사항을 저장할까요?', save: '저장하고 닫기' },
                  en: { title: 'Save changes before closing?',   save: 'Save & Close' } },
        switch: { ko: { title: '이동하기 전에 변경사항을 저장할까요?', save: '저장하고 이동' },
                  en: { title: 'Save changes before switching?',      save: 'Save & Switch' } },
        open:   { ko: { title: '프로젝트 목록을 열기 전에 변경사항을 저장할까요?', save: '저장하고 열기' },
                  en: { title: 'Save changes before opening the project list?',    save: 'Save & Open' } },
    };
    window._showSaveChoiceModal = function(fileName, action) {
        action = action || 'close';
        return new Promise(function(resolve) {
            const _en = window._currentLang === 'en';
            const labels = (window._SAVE_CHOICE_LABELS[action] || window._SAVE_CHOICE_LABELS.close)[_en ? 'en' : 'ko'];
            let modal = document.getElementById('sheet-close-choice-modal');
            if (!modal) {
                modal = document.createElement('div');
                modal.id = 'sheet-close-choice-modal';
                // 💡 [2026-09-06] 사용자 확인 후 "배경조작 허용"으로 결정 — 저장 여부를 묻는 동안
                //    배경에서 추가로 변경사항이 생기면 "저장 안 함"이 그 추가분까지 버릴 수 있다는
                //    점은 감수하기로 함(사용자 승인).
                modal.style.cssText = 'display:none; position:fixed; inset:0; z-index:9500; background:none; pointer-events:none; align-items:center; justify-content:center;';
                document.body.appendChild(modal);
            }
            const label = fileName || (_en ? 'this project' : '이 프로젝트');
            modal.innerHTML = `
                <div onclick="event.stopPropagation()" style="pointer-events:all; background:#fff; border-radius:10px; width:min(var(--modal-w-sm), 92vw); box-shadow:0 8px 32px rgba(0,0,0,0.3); padding:22px 24px;">
                    <div style="font-size:15px; font-weight:bold; color:#333; margin-bottom:10px;">💾 ${labels.title}</div>
                    <div style="font-size:13px; color:#666; line-height:1.6; margin-bottom:18px; white-space:pre-wrap;">${_en
                        ? `You have unsaved changes in "${escapeHtml(label)}".`
                        : `"${escapeHtml(label)}"에 저장하지 않은 변경사항이 있습니다.`}</div>
                    <div style="display:flex; gap:8px; justify-content:flex-end; flex-wrap:wrap;">
                        <button id="scc-cancel" onmouseover="this.style.background='#e9ecef';" onmouseout="this.style.background='#f8f9fa';" style="padding:8px 14px; background:#f8f9fa; color:#666; border:1px solid #ccc; border-radius:6px; font-size:12.5px; cursor:pointer; transition:background .15s;">${_en ? 'Cancel' : '취소'}</button>
                        <button id="scc-discard" onmouseover="this.style.background='#f5c2bd'; this.style.borderColor='#e08f87';" onmouseout="this.style.background='#fbe4e2'; this.style.borderColor='#eeb0ac';" style="padding:8px 14px; background:#fbe4e2; color:#b1432f; border:1px solid #eeb0ac; border-radius:6px; font-size:12.5px; font-weight:bold; cursor:pointer; transition:background .15s, border-color .15s;">${_en ? "Don't Save" : '저장 안 함'}</button>
                        <button id="scc-save" onmouseover="this.style.background='#cfe6fa'; this.style.borderColor='#7fb0dd';" onmouseout="this.style.background='#e8f4fd'; this.style.borderColor='#a5c8f0';" style="padding:8px 14px; background:#e8f4fd; color:#1a4f7a; border:1px solid #a5c8f0; border-radius:6px; font-size:12.5px; font-weight:bold; cursor:pointer; transition:background .15s, border-color .15s;">${labels.save}</button>
                    </div>
                </div>`;
            modal.style.display = 'flex';
            function done(v) { modal.style.display = 'none'; resolve(v); }
            document.getElementById('scc-cancel').onclick = function() { done('cancel'); };
            document.getElementById('scc-discard').onclick = function() { done('discard'); };
            document.getElementById('scc-save').onclick = function() { done('save'); };
            modal.onclick = function() { done('cancel'); }; // 배경(바깥) 클릭 = 취소
        });
    };

    // 💡 [2026-08-25 신규] 멀티유저 동시편집 최소 안전장치 — 저장이 그냥 파일을 통째로 덮어쓰는
    // 구조라(버전/락 없음), 내가 마지막으로 확인한 시점 이후 "다른 사람이 이미 저장"했으면 그냥 조용히
    // 덮어쓰지 않고 한 번 물어본다. _saveToGoogleDriveRaw가 mergeRemoteDistributions의 결과로 감지.
    window._showSaveConflictModal = function(fileName) {
        return new Promise(function(resolve) {
            const _en = window._currentLang === 'en';
            let modal = document.getElementById('save-conflict-modal');
            if (!modal) {
                modal = document.createElement('div');
                modal.id = 'save-conflict-modal';
                // 💡 [2026-09-06] 사용자 확인 후 "배경조작 허용"으로 결정(위 sheet-close-choice-modal과 동일 근거).
                modal.style.cssText = 'display:none; position:fixed; inset:0; z-index:9600; background:none; pointer-events:none; align-items:center; justify-content:center;';
                document.body.appendChild(modal);
            }
            const label = fileName || (_en ? 'this project' : '이 프로젝트');
            modal.innerHTML = `
                <div onclick="event.stopPropagation()" style="pointer-events:all; background:#fff; border-radius:10px; width:min(var(--modal-w-sm), 92vw); box-shadow:0 8px 32px rgba(0,0,0,0.3); padding:22px 24px; border-top:5px solid #e67e22;">
                    <div style="font-size:15px; font-weight:bold; color:#b85c00; margin-bottom:10px;">⚠️ ${_en ? 'Someone else saved more recently' : '다른 사용자가 더 최근에 저장했습니다'}</div>
                    <div style="font-size:13px; color:#555; line-height:1.7; margin-bottom:18px; white-space:pre-wrap;">${_en
                        ? `Since you last opened/saved "${escapeHtml(label)}", another user has already saved changes to it.\n\nIf you continue, your save will overwrite their changes (only the task-distribution log is safely merged — everything else is not).`
                        : `"${escapeHtml(label)}"를(을) 마지막으로 열람/저장한 이후, 다른 사용자가 이미 이 프로젝트를 저장했습니다.\n\n지금 그대로 저장하면 그 사람의 변경사항을 덮어쓰게 됩니다(업무 배분 이력만 자동 병합되고, 나머지 내용은 병합되지 않습니다).`}</div>
                    <div style="display:flex; gap:8px; justify-content:flex-end; flex-wrap:wrap;">
                        <button id="scf-cancel" onmouseover="this.style.background='#e9ecef';" onmouseout="this.style.background='#f8f9fa';" style="padding:8px 14px; background:#f8f9fa; color:#666; border:1px solid #ccc; border-radius:6px; font-size:12.5px; cursor:pointer; transition:background .15s;">${_en ? 'Cancel (recommended)' : '취소 (권장)'}</button>
                        <button id="scf-overwrite" onmouseover="this.style.background='#f4d9b3'; this.style.borderColor='#dba354';" onmouseout="this.style.background='#fbead9'; this.style.borderColor='#edbf85';" style="padding:8px 14px; background:#fbead9; color:#a85d0a; border:1px solid #edbf85; border-radius:6px; font-size:12.5px; font-weight:bold; cursor:pointer; transition:background .15s, border-color .15s;">${_en ? 'Save anyway (overwrite)' : '그래도 저장 (덮어쓰기)'}</button>
                    </div>
                </div>`;
            modal.style.display = 'flex';
            function done(v) { modal.style.display = 'none'; resolve(v); }
            document.getElementById('scf-cancel').onclick = function() { done(false); };
            document.getElementById('scf-overwrite').onclick = function() { done(true); };
            modal.onclick = function() { done(false); };
        });
    };

    // 💡 [2026-08-20 → 2026-08-25 재도입] 2026-08-20엔 "닫을지 확인" 창을 없애고 무조건 저장 후
    //    닫도록 바꿨었는데, 이번에 다시 "저장하고 닫기 / 저장 안 하고 닫기 / 취소" 3지선다 모달로 복원한다.
    //    이전 동작 대신, 저장 안 한 변경사항이 있을 때만 사람이 직접 고르게 한다.
    //    비활성 탭은 switchToSheetWithSave에서 전환 시점에 이미 저장됐어야 하므로 별도 확인 불필요.
    //    저장+닫기를 한 대기열(_runSerialized)로 묶어서 다른 저장 작업과 겹치는 사고를 막음
    //    (switchToSheetWithSave와 동일 패턴 — raw 저장 함수를 직접 호출, 공개 saveToGoogleDrive()는
    //    같은 대기열에 재진입하면 데드락 나므로 사용 안 함).
    window.closeSheet = function(key) {
        return window._runSerialized(async function() {
            const idx = window._sheets.findIndex(function(s) { return s.key === key; });
            if (idx === -1) return;
            const wasActive = (key === window._activeSheetKey);
            const _en = window._currentLang === 'en';

            if (wasActive) {
                // 💡 [버그 수정] switchToSheetWithSave와 동일한 문제 — currentDriveFileId 없는(=아직
                //    한 번도 저장 안 한) 새 프로젝트는 이 탭을 "✕"로 닫아도 저장 시도 없이 그대로 사라졌다.
                const hasUnsavedChanges = window._hasUnsavedChangesNow();
                if (hasUnsavedChanges) {
                    const sheetEntry = window._sheets[idx];
                    const choice = await window._showSaveChoiceModal(sheetEntry && sheetEntry.fileName, 'close');
                    if (choice === 'cancel') return;
                    if (choice === 'save') {
                        // 💡 [2026-10-27, 체감속도 개선] switchToSheetWithSave와 동일 패턴 — 전체 업로드를
                        //    기다리지 않고 "업로드 시작 직전(병합·직렬화 등 다 끝난 뒤)"에 닫기를 진행한다.
                        //    탭이 닫히면 _sheets[]에서 그 항목이 사라지므로, 백그라운드 저장이 끝난 뒤
                        //    _saveToGoogleDriveRaw가 그 키를 찾아도 null이라 조용히 건너뛴다(기록할 탭이
                        //    더 없으니 정상) — 실패 시 "그래도 닫을까요?" 확인창은 못 띄우지만, 실패 자체는
                        //    _saveToGoogleDriveRaw 내부가 suppressAlert:true 경로에서 이미 토스트 +
                        //    _saveLocalBackup()으로 알린다.
                        //    ⚠️ [2026-10-28 버그 수정] 여기서도 미리 _saveLocalBackup()을 한 번 더
                        //    불렀었는데, 전체 프로젝트(7~8MB)를 매번 동기로 stringify+저장해서 탭 닫기
                        //    자체가 몇 초씩 멈추는 원인이었다 — 중복(이미 실패 경로가 처리)이라 제거.
                        if (window.showToast) window.showToast(_en ? '💾 Saving in background...' : '💾 백그라운드로 저장 중...', 'info', 2500);
                        await new Promise(function(resolve) {
                            window._saveToGoogleDriveRaw({ suppressAlert: true, onSafeToSwitch: resolve })
                                .catch(function(e) { console.error('[시트 닫기] 백그라운드 저장 예외:', e); });
                        });
                    }
                    // choice === 'discard' → 저장 없이 그대로 닫기 진행
                }
            }

            window._sheets.splice(idx, 1);
            if (wasActive) {
                if (window._sheets.length) {
                    const next = window._sheets[Math.min(idx, window._sheets.length - 1)];
                    window._activeSheetKey = null; // commit 스킵(닫은 시트는 방금 저장했으니 다시 커밋할 필요 없음)
                    window._activeSheetKey = next.key;
                    window._restoreSheetSnapshot(next.snapshot);
                } else {
                    window._activeSheetKey = null;
                    window._resetToBlankNoConfirm(true); // 💡 마지막 시트를 닫음 — 안내 모달 없이 빈 화면으로
                }
            } else {
                window.renderSheetTabsBar();
            }
        });
    };

    // 새 시트를 등록하고 그 시트로 전환 (프로젝트 로드/신규생성 시 호출)
    window._openAsNewSheet = function(key, fileId, fileName) {
        window._commitActiveSheet();
        window._sheets.push({ key, fileId, fileName, snapshot: null });
        window._activeSheetKey = key;
    };

    // 탭 바 렌더링
    // 🖱️ [2026-12-15 사용자 요청] 프로젝트 시트 탭을 마우스로 끌어 순서 바꾸기 — 끌기는 공용 _ddReorder(js/19b), 여기선 순서만 반영한다.
    //    field 로 고른 값(key·fileId)의 목록 순서대로 세운다. 목록에 없는 시트는 뒤에 원래 순서로 남는다(빠뜨리지 않는다).
    //    새로고침 뒤에도 같은 순서: js/106 이 fileId 순서를 기억했다가 이 함수로 되돌린다.
    window._reorderSheets = function(order, field) {
        const pos = function(s) { const i = order.indexOf(s[field]); return i < 0 ? order.length : i; };
        window._sheets.sort(function(a, b) { return pos(a) - pos(b); });
        window.renderSheetTabsBar();
    };
    window.renderSheetTabsBar = function() {
        const bar = document.getElementById('sheet-tabs-bar');
        if (!bar) return;
        if (window._sheetTabDragging) return;   // 끄는 중에 다시 그리면 잡고 있던 탭이 사라진다 — 놓을 때 다시 그린다
        const count = window._sheets.length;
        // 💡 [UI 수정] 예전엔 시트가 2개 이상일 때만(count > 1) 탭 바를 보여줘서, 프로젝트가 딱 하나만
        //    열려 있을 땐 지금 무슨 파일을 열어둔 건지 탭으로 확인할 방법이 없었다. 1개만 열려 있어도
        //    보이도록 기준을 낮춘다(count >= 1) — 0개(아직 아무 것도 안 연 초기 화면)일 때만 숨김.
        const showBar = count >= 1;
        document.body.classList.toggle('has-multi-sheet-bar', showBar); // 💡 간트 표 높이를 그만큼 줄이기 위한 훅
        if (!showBar) { bar.style.display = 'none'; return; }
        bar.style.display = 'flex';

        // 💡 [자동 크기조정] 7개까지는 기존 고정 크기(160px) 그대로. 8개부터는 시트탭 줄(bar)이
        //    실제 쓸 수 있는 폭(#app-main 폭, 사이드바 접힘 상태 반영)을 넘지 않도록 탭 폭을 균등 축소한다.
        //    스크롤바를 일부러 숨겨놔서(위 CSS 주석 참고) 넘치면 뒤 탭이 안 보이는지도 모르는 문제였음.
        //    70px 밑으로는 글자가 안 보일 정도로 뭉개지므로 그 아래론 줄이지 않고(그 다음부턴 가로 스크롤 허용).
        const DEFAULT_TAB_W = 160, MIN_TAB_W = 70, ADD_BTN_W = 28, GAP = 3;
        let tabW = DEFAULT_TAB_W;
        if (count > 7) {
            const available = bar.clientWidth || (bar.parentElement && bar.parentElement.clientWidth) || (DEFAULT_TAB_W * 7);
            const usable = available - ADD_BTN_W - GAP * (count + 1);
            tabW = Math.max(MIN_TAB_W, Math.min(DEFAULT_TAB_W, Math.floor(usable / count)));
        }
        const labelW = Math.max(30, tabW - 40); // 패딩+닫기버튼+gap 몫만큼 라벨 폭에서 뺌(기존 160/120 비율과 동일)

        // 💡 [2026-08-29 파스텔 통일 v3] 선택 안 된 탭=흰 배경, 선택된 탭=제목 상자와 동일한 배경색
        //    (.concept-header-box와 동일한 #e0f5f7/#a3d9e0/#00707d, 청록톤)으로 통일 + 두 상태 모두 호버 추가.
        // 🐛 [버그 수정] 예전엔 이 색들이 하드코딩 hex라 (a) 팔레트로 다른 테마를 골라도 안 바뀌고,
        // (b) onmouseover가 style을 직접 건드리는 순간 브라우저가 style 속성 전체를 rgb(...)로 재직렬화
        // 해버려서 CSS 쪽 [style*="#hex"] 오버라이드도 못 따라가 마우스를 올리면 도로 청록으로 보였다.
        // _cpRoleHex()를 직접 호출해 항상 "지금 테마"의 실제 색을 즉석에서 계산해 넣는다.
        const _cpHex = window._cpRoleHex || function(k) { return { bg: '#e0f5f7', hoverBg: '#a3d9e0', border: '#a3d9e0', hoverBorder: '#52a5af', darkText: '#00707d' }[k]; };
        const _cpHexFor = window._cpRoleHexFor || function(k) { return _cpHex(k); };
        // 💡 [2026-08-30 신규] "테마가 프로젝트마다 저장되니, 시트 탭 색만 보고도 그 프로젝트가 어떤
        // 테마인지 알아보고 싶다"는 요청 — 지금 활성화된(보고 있는) 시트의 테마가 아니라, 각 탭이
        // "자기 자신의" 저장된 테마(활성 시트는 실시간 tabData, 비활성 시트는 전환 시 떠둔 snapshot의
        // tabData)를 각자 따로 읽어서 그 색으로 그린다 — 전환 안 해도 탭 색만으로 구분 가능해짐.
        bar.innerHTML = window._sheets.map(function(s) {
            const active = s.key === window._activeSheetKey;
            const label = s.fileName || '(새 프로젝트)';
            const sheetOwnTabData = active ? window.tabData : (s.snapshot && s.snapshot.tabData);
            // 🎨 [2026-11-30] 테마색이 없는 시트는 화면과 같은 기본색(CP_DEFAULT_HEX) — 전엔 옛 청록이라 화면(파랑)과 탭 색이 달랐다
            const sheetThemeHex = (sheetOwnTabData && sheetOwnTabData.themeColor) || window.CP_DEFAULT_HEX || null;
            const bg = active ? _cpHexFor('bg', sheetThemeHex) : '#fff';
            const border = _cpHexFor('hoverBg', sheetThemeHex);
            const hoverBg = active ? _cpHexFor('zebraB', sheetThemeHex) : _cpHexFor('bg', sheetThemeHex);
            const hoverBorder = _cpHexFor('hoverBorder', sheetThemeHex);
            return `<div data-sheet-key="${s.key}" onclick="window.switchToSheetWithSave('${s.key}')"
                title="${escapeHtml(label)}"
                onmouseover="this.style.background='${hoverBg}'; this.style.borderColor='${hoverBorder}';"
                onmouseout="this.style.background='${bg}'; this.style.borderColor='${border}';"
                style="display:flex; align-items:center; gap:6px; padding:6px 10px; border-radius:8px 8px 0 0; cursor:pointer; font-size:12px; white-space:nowrap; max-width:${tabW}px; transition:background .15s, border-color .15s;
                       background:${bg}; color:${_cpHexFor('darkText', sheetThemeHex)}; font-weight:${active ? 'bold' : 'normal'};
                       border:1px solid ${border}; border-bottom:1px solid ${bg}; margin-bottom:-1px;">
                <span style="overflow:hidden; text-overflow:ellipsis; max-width:${labelW}px;"><i class="ti ti-file-text sheet-tab-ico" aria-hidden="true"></i> ${escapeHtml(label)}</span>
                <span onclick="event.stopPropagation(); window.closeSheet('${s.key}');"
                    onmouseover="event.stopPropagation(); this.style.background='${hoverBg}'; this.style.color='${_cpHexFor('darkText', sheetThemeHex)}';"
                    onmouseout="this.style.background='transparent'; this.style.color='${hoverBorder}';"
                    style="color:${hoverBorder}; background:transparent; border-radius:4px; padding:0 3px; font-size:13px; line-height:1.4; flex-shrink:0; transition:background .15s, color .15s;">✕</span>
            </div>`;
        }).join('') + `<div onclick="window.selectProject()" title="새 시트로 프로젝트 열기"
                onmouseover="this.style.background='${_cpHex('bg')}';"
                onmouseout="this.style.background='transparent';"
                style="display:flex; align-items:center; justify-content:center; width:28px; flex-shrink:0; padding:6px 4px; cursor:pointer; font-size:14px; color:${_cpHex('darkText')}; font-weight:bold; border-radius:6px; transition:background .15s;"><i class="ti ti-plus" aria-hidden="true"></i></div>`;
        if (count > 1 && window._ddReorder) window._ddReorder.init(bar, null, 'data-sheet-key', null, {
            axis: 'x',
            onStart: function() { window._sheetTabDragging = true; },
            onSave: function(order) { window._sheetTabDragging = false; window._reorderSheets(order, 'key'); }
        });
    };

    // 💡 [버그 수정 v2] 탭 폭 자동조정은 지금까지 시트가 새로 열리거나 닫힐 때, 그리고(직전 수정으로)
    //    window resize 이벤트가 발생할 때만 재계산됐음. 그런데 resize 이벤트는 "브라우저 창 자체의
    //    크기"가 바뀔 때만 발동하고, 사이드바 접기/펴기 같은 순수 CSS 레이아웃 변화(margin-left만 바뀜)는
    //    원래 resize를 발생시키지 않는다(toggleSidebar()가 예외적으로 수동 dispatch해줘서 그 경우만
    //    우연히 됐던 것 — 그 외 폭이 바뀌는 다른 모든 경우, 예를 들어 초기 레이아웃이 뒤늦게 자리잡는
    //    경우 등은 여전히 못 잡았음). → window resize 대신, 탭 바 자신의 "실제 렌더링 폭"을
    //    ResizeObserver로 직접 감시해서 원인과 무관하게 폭이 바뀌면 항상 재계산하도록 바꾼다.
    let _sheetTabsResizeTimer = null;
    window._lastSheetTabsBarWidth = null;
    window._scheduleSheetTabsResize = function() {
        if (!window._sheets || window._sheets.length <= 1) return;
        clearTimeout(_sheetTabsResizeTimer);
        _sheetTabsResizeTimer = setTimeout(function() { window.renderSheetTabsBar(); }, 150);
    };
    window.addEventListener('resize', window._scheduleSheetTabsResize); // 창 크기 변경 — 추가 안전망으로 계속 유지
    if (window.ResizeObserver) {
        const _sheetTabsBarEl = document.getElementById('sheet-tabs-bar');
        if (_sheetTabsBarEl) {
            new ResizeObserver(function(entries) {
                const w = Math.round(entries[0].contentRect.width);
                // 💡 폭이 실제로 안 바뀌었으면 무시 — renderSheetTabsBar() 자신이 내용을 다시 그리면서
                //    (높이 등) 아주 미세하게 박스가 흔들려 이 옵저버를 스스로 재호출하는 걸 막기 위함
                if (w === window._lastSheetTabsBarWidth) return;
                window._lastSheetTabsBarWidth = w;
                window._scheduleSheetTabsResize();
            }).observe(_sheetTabsBarEl);
        }
    }

    // ═══════════════════════════════════════════════════════════════════
    // 🩺 [진단] "느린 게 정말 구글 드라이브 문제인가?"를 객관적으로 판별하는 도구.
    //    콘솔에서 diagnoseDriveSpeed() 실행 — 프로젝트를 하나 연 상태에서 호출.
    //    메타 조회(순수 왕복 지연) · 전체 다운로드 반복(속도제한 편차) · 비-구글 대조군(내 인터넷
    //    자체가 느린 건지 구글만 느린 건지)까지 함께 재서 자동으로 판정 문구를 찍어준다.
    window.diagnoseDriveSpeed = async function(rounds) {
        rounds = rounds || 3;
        const fileId = window.currentDriveFileId;
        if (!fileId) { console.log('%c⚠️ 먼저 프로젝트를 하나 열고 실행해주세요.', 'color:#e03131;font-weight:bold'); return; }
        const tokenObj = (typeof gapi !== 'undefined' && gapi.client) ? gapi.client.getToken() : null;
        const token = (tokenObj ? tokenObj.access_token : null) || window.googleAccessToken;
        if (!token) { console.log('%c⚠️ 구글 드라이브 연동 후 실행해주세요.', 'color:#e03131;font-weight:bold'); return; }

        console.log('%c🩺 드라이브 속도 진단 시작 — 잠시만 기다려주세요...', 'color:#2c5f8a;font-weight:bold');

        let fname = '', sizeKB = null;
        try {
            const m = await gapi.client.drive.files.get({ fileId: fileId, fields: 'name,size', supportsAllDrives: true });
            fname = m.result.name || '';
            if (m.result.size) sizeKB = Math.round(Number(m.result.size) / 1024);
        } catch (e) {}

        // ① 메타 조회 = 거의 데이터 없는 요청 → 순수 왕복 지연
        const metaMs = [];
        for (let i = 0; i < rounds; i++) {
            const t = performance.now();
            try { await gapi.client.drive.files.get({ fileId: fileId, fields: 'id', supportsAllDrives: true }); metaMs.push(Math.round(performance.now() - t)); }
            catch (e) { metaMs.push('ERR ' + (e && e.status ? e.status : '')); }
        }

        // ② 파일 전체 다운로드 = 대역폭 + 속도제한 확인
        const contentRuns = [];
        let rateLimited = false;
        for (let i = 0; i < rounds; i++) {
            const t = performance.now();
            try {
                const r = await fetch('https://www.googleapis.com/drive/v3/files/' + fileId + '?alt=media&supportsAllDrives=true', { headers: { 'Authorization': 'Bearer ' + token } });
                if (!r.ok) {
                    if (r.status === 429 || r.status === 403) rateLimited = true;
                    let why = '';
                    try { const j = await r.json(); why = (j && j.error && j.error.message) || ''; } catch (e2) {}
                    contentRuns.push({ ms: Math.round(performance.now() - t), kb: 0, err: 'HTTP ' + r.status + (why ? ' — ' + why : '') });
                    continue;
                }
                const txt = await r.text();
                const ms = Math.round(performance.now() - t);
                const kb = Math.round(txt.length / 1024);
                contentRuns.push({ ms: ms, kb: kb, kbps: Math.round(kb / Math.max(ms, 1) * 1000) });
            } catch (e) { contentRuns.push({ ms: Math.round(performance.now() - t), kb: 0, err: String(e && e.message) }); }
        }

        // ④ 대조군: 구글이 아닌 곳(이 페이지 자체)에서 비슷한 크기 받아보기
        const ctrlRuns = [];
        for (let i = 0; i < 2; i++) {
            const t = performance.now();
            try {
                const r = await fetch(location.pathname + '?nocache=' + Date.now(), { cache: 'no-store' });
                const txt = await r.text();
                const ms = Math.round(performance.now() - t);
                const kb = Math.round(txt.length / 1024);
                ctrlRuns.push({ ms: ms, kb: kb, kbps: Math.round(kb / Math.max(ms, 1) * 1000) });
            } catch (e) { ctrlRuns.push({ err: String(e && e.message) }); }
        }

        const okRuns = contentRuns.filter(function(r) { return !r.err; });
        const avg = function(a) { return a.length ? Math.round(a.reduce(function(s, v) { return s + v; }, 0) / a.length) : 0; };
        const driveKbps = avg(okRuns.map(function(r) { return r.kbps; }));
        const ctrlOk = ctrlRuns.filter(function(r) { return !r.err; });
        const ctrlKbps = avg(ctrlOk.map(function(r) { return r.kbps; }));
        const numericMeta = metaMs.filter(function(v) { return typeof v === 'number'; });
        const metaAvg = avg(numericMeta);
        const msList = okRuns.map(function(r) { return r.ms; });
        const spread = msList.length > 1 ? Math.max.apply(null, msList) - Math.min.apply(null, msList) : 0;

        console.log('%c━━━━━━━━━━ 🩺 드라이브 속도 진단 결과 ━━━━━━━━━━', 'color:#2c5f8a;font-weight:bold');
        console.log('대상 파일       : ' + fname + (sizeKB !== null ? ' (' + sizeKB + 'KB)' : ''));
        console.log('① 메타 조회     : ' + metaMs.join(' / ') + ' ms   ← 데이터 거의 없는 요청');
        console.log('② 전체 다운로드 : ' + contentRuns.map(function(r) { return r.err ? r.err : r.ms + 'ms(' + r.kb + 'KB, ' + r.kbps + 'KB/s)'; }).join(' / '));
        console.log('③ 반복 편차     : ' + spread + 'ms   ← 크면 속도제한 신호');
        console.log('④ 대조군(비구글): ' + ctrlRuns.map(function(r) { return r.err ? r.err : r.ms + 'ms(' + r.kb + 'KB, ' + r.kbps + 'KB/s)'; }).join(' / '));
        console.log('%c─────────────────── 판정 ───────────────────', 'color:#2c5f8a;font-weight:bold');

        const verdict = [];
        if (rateLimited) verdict.push('🚨 구글이 속도제한(HTTP 403/429)을 응답했습니다 → 구글 드라이브 문제 확정');
        if (metaAvg > 2000) verdict.push('🚨 데이터가 거의 없는 메타 요청조차 평균 ' + metaAvg + 'ms → 파일 크기와 무관한 구글/네트워크 응답 지연');
        if (spread > 5000) verdict.push('🚨 같은 파일인데 실행마다 ' + spread + 'ms나 차이 → 크기 문제가 아니라 구글 쪽 변동(속도제한 유력)');
        if (ctrlKbps > 0 && driveKbps > 0 && ctrlKbps > driveKbps * 5) verdict.push('🚨 내 인터넷은 ' + ctrlKbps + 'KB/s인데 드라이브만 ' + driveKbps + 'KB/s → 인터넷이 아니라 구글 드라이브가 느림');
        if (ctrlKbps > 0 && driveKbps > 0 && ctrlKbps < driveKbps * 1.5) verdict.push('ℹ️ 드라이브(' + driveKbps + 'KB/s)와 일반 다운로드(' + ctrlKbps + 'KB/s) 속도가 비슷 → 구글이 아니라 현재 네트워크 전반이 느림');
        if (sizeKB !== null && sizeKB > 1000) verdict.push('⚠️ 파일이 ' + sizeKB + 'KB로 큽니다 → 크기 자체도 지연에 기여(수정이력 누적 등 정리 필요)');
        if (!verdict.length) verdict.push('✅ 지금은 정상 범위입니다. 느릴 때 다시 실행해서 비교해주세요.');
        verdict.forEach(function(v) { console.log(v); });
        console.log('%c━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━', 'color:#2c5f8a;font-weight:bold');

        return { file: fname, sizeKB: sizeKB, metaMs: metaMs, content: contentRuns, control: ctrlRuns, driveKbps: driveKbps, controlKbps: ctrlKbps, rateLimited: rateLimited };
    };


    // 💡 silent=true면 개별 "로드 완료" 토스트를 생략 — 담당자 이름 클릭으로 여러 프로젝트를 한 번에 열 때
    //    파일마다 토스트가 쌓이는 걸 막고, 호출한 쪽에서 요약 토스트 하나만 띄우도록 함
    window.executeLoadFile = async function(fileId, fileName, silent) {
        window.closeDriveModal();
        // 💡 [멀티시트] 이미 열려있는 프로젝트면 다시 안 받아오고 그 시트로 전환만
        // 💡 [버그 수정] 예전 조건은 `already.snapshot`이 있어야만 재다운로드를 건너뛰었다. 그런데 스냅샷은
        //    "그 시트에서 다른 시트로 넘어갈 때" 비로소 채워지므로, 지금 보고 있는(활성) 시트는 항상
        //    snapshot === null 이다. 그래서 같은 프로젝트를 한 번 더 열라고 하면 이 검사를 통과해버려
        //    똑같은 파일을 통째로 다시 받았다("전체 프로젝트 한 번에 열기"에서 모든 파일이 정확히 2번씩
        //    다운로드되던 원인 — 실측 로그로 확인). 이미 열려 있으면 어떤 상태든 다시 받지 않는다.
        const already = window._findSheetByFileId(fileId);
        if (already) {
            if (already.key === window._activeSheetKey) return;                 // 지금 보고 있는 바로 그 프로젝트
            if (already.snapshot) { await window.switchToSheetWithSave(already.key, silent); return; }
        }
        // 💡 [진단용 계측] "프로젝트가 늦게 열린다"는 신고가 반복돼서, 실제 Drive 파일 다운로드 자체가
        //    느린 건지(=구글 쪽 지연) 그 이후 화면 렌더링이 느린 건지 구분할 수 있게 시간을 잰다.
        const _tFetch0 = performance.now();
        let _prevKey = null, _openedKey = null;
        try {
            let response = await gapi.client.drive.files.get({ fileId: fileId, alt: 'media', supportsAllDrives: true });
            const _fetchMs = Math.round(performance.now() - _tFetch0);
            // 💡 fileId도 같이 남긴다 — 같은 이름의 파일이 드라이브에 중복 생성된 경우(서로 다른 id)와
            //    같은 파일을 두 번 받는 경우를 로그만 보고 구분할 수 있게.
            console.info(`[프로젝트 열기 계측] "${fileName}" (id:${String(fileId).slice(-6)}) Drive 다운로드: ${_fetchMs}ms`);
            if (_fetchMs > 3000) console.warn(`[프로젝트 열기 계측] ⚠️ Drive 다운로드가 ${_fetchMs}ms나 걸림 — 파일 크기 또는 구글 쪽 응답 지연 가능성`);
            const _tRender0 = performance.now();
            let saveData = response.result;
            if (saveData && saveData.globalData) {
                await window._waitSaveCritical();
                // 🗂 [2026-12-15 사용자 "같은 프로젝트가 두 번 열려 있다"] 내려받는 사이 다른 길이 이미 열었으면 그 탭으로 — 탭을 또 만들지 않는다
                const _nowOpen = window._findSheetByFileId(fileId);
                if (_nowOpen) { if (_nowOpen.key !== window._activeSheetKey && _nowOpen.snapshot) await window.switchToSheetWithSave(_nowOpen.key, silent); return; }
                _prevKey = window._activeSheetKey; _openedKey = fileId;
                window._openAsNewSheet(fileId, fileId, fileName); // 💡 [멀티시트] 지금 보던 시트를 저장하고 새 시트로 등록
                globalData = saveData.globalData.map(obj => {
                    let row = obj.data;
                    // 💡 [2026-10-28] 새 시트로 여는 진짜 "프로젝트 열기"라 WBS 접힘(_wbsCollapsed)은
                    //    옛 저장분에 남아있어도 무시 — _serializeGD 주석 참고.
                    for (let key in obj) { if (key !== 'data' && key !== '_wbsCollapsed') row[key] = obj[key]; }
                    return row;
                });
                window.changeLogs = saveData.changeLogs || [];
                window.lastSavedLogCount = window.changeLogs.length;
                window._nonGanttDirty = false; // 💡 방금 로드한 프로젝트는 아직 아무것도 안 건드렸으니 깨끗한 상태로 시작
                colIdx = saveData.colIdx || colIdx;
                filterColumns = saveData.filterColumns || filterColumns;
                window.projectMeta = saveData.projectMeta || {}; // 🧷 직전 프로젝트 것을 물려받지 않는다
                window.tabData = saveData.tabData || {};
                window.projectDistributions = saveData.distributions || []; // 📥 [Phase 2.5] 배분 원장 보관 (병합 기준점)
                window.currentDriveFileId = fileId;   // 🧷 화면 채우기보다 먼저 — 채우다 오류가 나도 옛 파일을 가리키지 않게
                window.currentDriveFileName = fileName;
                if (window._ownStamp) window._ownStamp(true);
                window.mcNormalizeAfterLoad();
                // ⚡ [2026-10-28] populateTabData()는 mcNormalizeAfterLoad() 끝에서 이미 부른다 — 여기서 또 부르면 Summary·BOM·자재·주소록 탭을 매번 두 번 그렸다(시트 전환 실측 최대 457ms 중 절반).
                _openedKey = null; // 여기까지 왔으면 온전히 열렸다
                window.updateCurrentFileLabel();
                window.recalculateSchedules();
                // 🐛 [2026-09-09 버그수정] 3-way 병합(_tryThreeWayMergeOnConflict, 14d-distribution-ledger.js)의
                //    비교 기준(base)이 지금까지 "이 세션에서 저장에 성공한 직후"에만 찍혔다(_captureMergeBaseline).
                //    그래서 프로젝트를 열고 나서 이번 세션 첫 저장에서 충돌이 나면 base가 아예 없어 3-way 병합을
                //    시도조차 못 하고, "다른 사용자가 더 최근에 저장했습니다(그래도 저장/취소)" 블런트 경고로만
                //    빠졌다 — 사용자 지적대로 "프로젝트를 새로 받아와서 내 메모리 편집과 합치는" 정상적인
                //    동작이 세션 첫 저장에서는 아예 불가능했던 것. 사실 "방금 이 파일을 받아온 시점"이야말로
                //    3-way 병합의 완벽한 기준점이므로, 여기(로드 직후)에서도 미리 찍어둔다 — 이러면 세션 몇 번째
                //    저장이든 항상 3-way 병합을 시도할 수 있다. _ensureRowUids를 먼저 호출해 옛 프로젝트(이
                //    기능 이전에 저장돼 _rowUid가 없는 행)도 비교 기준에 빠짐없이 포함되게 한다.
                if (window._ensureRowUids) window._ensureRowUids();
                if (window._captureMergeBaseline) window._captureMergeBaseline(fileId);
                window.renderSheetTabsBar(); // 💡 [멀티시트]
                // 💡 [버그 수정] 계획(Baseline)은 프로젝트별로 분리 저장되므로, 프로젝트가 바뀌면 그 프로젝트 것으로 다시 로드
                window._compareTargetId = null;
                // 🆕 계획(Baseline)은 이제 드라이브 JSON에도 함께 저장됨 — 있으면 그걸 그대로 신뢰(팀 공용),
                //    없으면(예: 이 기능 이전에 저장된 옛 파일) 이 브라우저의 localStorage 기록으로 대체
                if (saveData.scheduleBaselines && saveData.scheduleBaselines.length) {
                    window._scheduleBaselines = saveData.scheduleBaselines;
                    if (typeof persistScheduleBaselines === 'function') persistScheduleBaselines();
                } else if (window.loadScheduleBaselines) {
                    window.loadScheduleBaselines();
                }
                // 💡 [성능] 방금 이 파일의 내용을 통째로 받아왔으므로, 우리 메모리 상태 == 그 시점 원격 상태다.
                //    그 시점의 modifiedTime(목록 조회 때 이미 받아둔 값)을 배분 병합 캐시 기준으로 심어두면,
                //    파일을 연 직후 첫 저장에서 불필요한 전체 재다운로드를 건너뛸 수 있다.
                //    (목록 조회 이후 누가 수정했다면 값이 달라 캐시 미스 → 정상적으로 다시 받아오므로 안전)
                const _seedMt = (window._driveListModifiedTimes || {})[fileId];
                if (_seedMt) { window._distMergeModifiedTime = window._distMergeModifiedTime || {}; window._distMergeModifiedTime[fileId] = _seedMt; }
                console.info(`[프로젝트 열기 계측] "${fileName}" 화면 렌더링: ${Math.round(performance.now() - _tRender0)}ms`);
                if (!silent) window.showToast(window._currentLang === 'en' ? `✅ Drive sync complete: ${fileName}` : `✅ 공용 드라이브 동기화 완료: ${fileName}`);
                // ✅ [AI 학습 Phase 3] Drive에서 받아온 학습 데이터를 localStorage와 병합 (팀 공유)
                // 💡 [버그 수정 2026-09-06] fileName → fileId로 변경 — 25-ai-learning.js 상단 주석 참고.
                //    토픽 프로파일(바로 아래 topicProfile 복원)은 이미 fileId를 쓰고 있어 이쪽만 어긋나 있었음.
                if (saveData.aiLearning && saveData.aiLearning.length && window._alMergeFromDrive) {
                    window._alMergeFromDrive(saveData.aiLearning, fileId);
                }
                // ✅ [2026-09-12 신규] AI 문답 "자주 묻는 질문" — Drive에서 받아온 팀 전체 기록을
                //    이 브라우저 기록과 병합(js/04h의 _ganttQaMergeFreqFromDrive 참고).
                if (saveData.qaQuestionFreq && saveData.qaQuestionFreq.length && window._ganttQaMergeFreqFromDrive) {
                    window._ganttQaMergeFreqFromDrive(saveData.qaQuestionFreq, fileId);
                }
                // ✅ [토픽 프로파일] Drive JSON에서 복원 → localStorage 런타임 캐시에 적재
                //    처음 로딩·마지막 저장은 Drive(server), 실제 동작은 캐시 — 추가 Drive 호출 없음
                if (saveData.topicProfile && fileId) {
                    try {
                        // 💡 [2026-10-29] 통째로 덮지 않는다 — 이 PC에 더 최근의 사람 편집(js/26 뷰어)이
                        //    있으면 살리고 dirty로 올려 다음 저장에 Drive로 실리게 한다.
                        if (window._tpAdoptStoredProfile) {
                            if (window._tpAdoptStoredProfile(fileId, saveData.topicProfile)) window._nonGanttDirty = true;
                        } else {
                            var _tpCacheLoad = JSON.parse(localStorage.getItem('gantt_topic_profile_v1')) || {};
                            _tpCacheLoad[fileId] = saveData.topicProfile;
                            localStorage.setItem('gantt_topic_profile_v1', JSON.stringify(_tpCacheLoad));
                        }
                        console.log('[토픽 프로파일] Drive JSON → 캐시 복원:', fileId, '키워드 수:', (saveData.topicProfile.keywords || []).length);
                    } catch(_tpE) { console.warn('[토픽 프로파일] 캐시 복원 실패', _tpE); }
                    if (window._refreshTopicProfileBadge) window._refreshTopicProfileBadge();
                } else {
                    // 프로파일 없는 프로젝트 → 백그라운드 자동 생성 (2.5초 딜레이, UI 블로킹 없음)
                    // 💡 [무료 API 절약] AI 등록 업무가 5개 이상인 프로젝트만 자동 생성
                    //    순수 수동 입력 프로젝트(_aiRegistered 없음)는 생성 불필요 → API 낭비 방지
                    //    사용자가 "토픽 프로파일 자동 생성 끄기"를 체크한 경우에도 스킵
                    setTimeout(function() {
                        var _apiKey = window.getActiveAiKey && window.getActiveAiKey();
                        var _gd = window.globalData;
                        if (!_apiKey || !_gd || !window._generateTopicProfile) return;
                        if (window.getTopicProfileAutoDisabled && window.getTopicProfileAutoDisabled()) {
                            console.log('[토픽 프로파일] 자동 생성 스킵 — 사용자 설정으로 비활성화');
                            return;
                        }
                        var _aiCount = (_gd || []).filter(function(r) { return r && r._aiRegistered; }).length;
                        if (_aiCount < 5) {
                            console.log('[토픽 프로파일] 자동 생성 스킵 — AI 등록 업무 ' + _aiCount + '개 (5개 미만)');
                            return;
                        }
                        console.log('[토픽 프로파일] 자동 생성 시작 (Drive에 프로파일 없음, AI 업무 ' + _aiCount + '개):', fileName);
                        window._generateTopicProfile().then(function(prof) {
                            if (prof && window.currentDriveFileId && window.saveToGoogleDrive) {
                                // 생성 완료 즉시 Drive에 반영 (topicProfile 포함 저장, 알림 없이)
                                console.log('[토픽 프로파일] 자동 생성 완료 → Drive 즉시 반영');
                                window.saveToGoogleDrive({ suppressAlert: true });
                            }
                        }).catch(function(e) { console.warn('[토픽 프로파일] 자동 생성 오류', e); });
                    }, 2500);
                }
                // ✅ [AI 학습 Phase 1] 재배치 대기 알림 (Phase 1에서는 04b에도 있지만 주 로드 경로는 여기)
                if (window._checkReassignQueueOnLoad) window._checkReassignQueueOnLoad();

                // 💡 [2026-08-25 신규] 이 프로젝트에 대해 이 브라우저에 남은(=연결 끊김 등으로 저장 못 했던)
                //    로컬 백업이 있으면 복원 여부를 물어봄 — 방금 받아온 원격 내용이 이미 최신이면 자동 정리됨.
                if (window._checkLocalBackupOnOpen) window._checkLocalBackupOnOpen(fileId, window.changeLogs.length);
            }
        } catch (err) {
            // 💡 [2026-09-12 버그 수정] gapi.client가 던지는 Drive API 오류는 표준 Error가 아니라
            //    {result:{error:{message}}} 형태라 err.message가 undefined로 찍혀 "파일 로드 실패: undefined"
            //    처럼 원인을 알 수 없는 알림만 뜨는 문제가 있었다. 콘솔에 원본 객체를 남기고, 알림에는
            //    gapi 오류 형태까지 포함해 실제 사유(권한 부족/401 등)가 보이게 한다.
            console.error('[프로젝트 열기] 실패:', err);
            // 🧷 [2026-12-15] 여는 도중 오류면 새 탭에 두 프로젝트가 반씩 남는다(화면 칸은 앞 프로젝트 것) → 그 탭을 버리고 보던 탭으로 되돌린다
            if (_openedKey) {
                window._sheets = window._sheets.filter(function(s) { return s.key !== _openedKey; });
                const _prev = window._sheets.find(function(s) { return s.key === _prevKey; });
                window._activeSheetKey = _prev ? _prevKey : null;
                try { if (_prev && _prev.snapshot) window._restoreSheetSnapshot(_prev.snapshot); else window._resetToBlankNoConfirm(true); }
                catch (e2) { console.error('[프로젝트 열기] 되돌리기 실패:', e2); }
            }
            const _loadStatus = err && (err.status || (err.result && err.result.error && err.result.error.code));
            // 🐛 [2026-09-12 버그 수정] saveToGoogleDrive는 401(인증 만료)을 감지하면 _handleDriveDisconnected로
            //    상단 표시등/재연동 안내까지 처리하는데, 프로젝트 "열기" 경로엔 이 처리가 아예 없어서
            //    똑같이 토큰이 만료된 상황에서도 "Request had invalid authentication credentials..." 같은
            //    구글 원문 에러만 그대로 노출되고 있었다. 저장 경로와 동일하게 401을 "연결 끊김"으로 처리.
            if (_loadStatus === 401) {
                if (window._handleDriveDisconnected) window._handleDriveDisconnected('load-401');
                // 💡 [2026-09-12] 실제 사례 확인 — 토큰 자체(스코프/만료시간)는 멀쩡한데 구글이 계정 차원의
                //    보안 재인증(step-up)을 요구하는 상태라, 이 앱의 [연동하기] 버튼만 다시 눌러선 안 풀리고
                //    drive.google.com 등 구글 화면에 직접 들어가 재인증을 완료해야 풀리는 경우가 있었다.
                //    그 가능성도 같이 안내해서 재연동만 반복하다 헤매는 일을 줄인다.
                alert(window._t(
                    "🔒 구글 인증 세션이 만료되었습니다.\n\n상단의 [🔵 구글 드라이브 연동하기] 버튼을 다시 눌러 로그인을 완료한 후 다시 열어주세요.\n(그래도 안 되면 drive.google.com에 직접 접속해 구글이 추가 인증을 요구하는지 확인 후 완료하고 다시 시도해 주세요)",
                    "🔒 The Google auth session expired.\n\nPlease reconnect using the [🔵 Connect Google Drive] button at the top, then try opening it again.\n(If that still doesn't work, visit drive.google.com directly — Google may be asking you to re-verify your account there — then try again)"
                ));
                return;
            }
            const _loadErrMsg = (err && err.result && err.result.error && err.result.error.message)
                || (err && err.message)
                || (typeof err === 'string' ? err : JSON.stringify(err));
            alert(window._t("파일 로드 실패: ", "Failed to load file: ") + _loadErrMsg);
        }
    }

    // 🔍 [2026-11-24 사용자 요청] 프로젝트 불러오기 검색 대상 — 데이터. 칸을 하나 더하려면 여기 한 줄.
    //    get(file, 색인항목, appProperties) → 문자열 배열. 'all' 은 나머지를 전부 합친 것(get 없음).
    const _arr = function(v) { return Array.isArray(v) ? v.map(String) : (v ? [String(v)] : []); };
    window.PROJECT_SEARCH_FIELDS = [
        { key: 'all',      ko: '전체',        en: 'All' },
        { key: 'name',     ko: '프로젝트명',   en: 'Name',     get: function(f, e) { return [f.name, e.file_name, e.model]; } },
        { key: 'keyword',  ko: '연관 검색어',  en: 'Keyword',  get: function(f, e) { return _arr(e.keywords).concat(_arr(e.topicKeywords)); } },
        { key: 'member',   ko: '멤버',        en: 'Member',   get: function(f, e, ap) { return [ap.pm, ap.me, e.assignee, e.mech].concat(_arr(e.members)); } },
        { key: 'inch',     ko: '인치',        en: 'Inch',     get: function(f, e) { return [e.inch]; } },
        { key: 'unit',     ko: '제품군',      en: 'Family',   get: function(f, e) { return _arr(e.units); } },
        { key: 'customer', ko: '고객사',      en: 'Customer', get: function(f, e) { return [e.customer]; } },
        { key: 'team',     ko: '팀',          en: 'Team',     get: function(f, e, ap) { return [ap.team, e.team]; } }
    ];

    // 💡 [팀 그룹핑] showDriveFileModal — 팀(외부 아코디온) → 담당자(내부 아코디온) → 파일 행
    //    3rd param indexProjects: project_index.json entries (team 보강용).
    //    appProperties.team이 없는 기존 파일도 index 기준으로 팀을 표시할 수 있음.
    window.showDriveFileModal = function(files, mode, indexProjects) {
        mode = mode || 'open'; // 'open' | 'delete'
        indexProjects = Array.isArray(indexProjects) ? indexProjects : (window._piModalCache || []);
        let listContainer = document.getElementById('drive-file-list');
        if(!listContainer) return;
        listContainer.innerHTML = '';
        const _dmEn = window._currentLang === 'en';
        const _dmTitle = document.getElementById('drive-modal-title');
        if (_dmTitle) _dmTitle.textContent = mode === 'delete'
            ? (_dmEn ? '🗑️ Delete Project' : '🗑️ 프로젝트 삭제')
            : (_dmEn ? '📂 Open Project' : '📂 프로젝트 불러오기');
        const _dmDesc = document.getElementById('drive-modal-desc');
        if (_dmDesc) _dmDesc.textContent = mode === 'delete'
            ? (_dmEn ? '⚠️ Select a project file to delete. This cannot be undone from within the app.' : '⚠️ 삭제할 프로젝트 파일을 선택해 주세요. 앱 안에서는 되돌릴 수 없습니다.')
            : (_dmEn ? 'Select a project file to open.' : '불러올 프로젝트 파일을 선택해 주세요.');

        // 💡 modifiedTime 캐시 (기존 성능 최적화 유지)
        window._driveListModifiedTimes = window._driveListModifiedTimes || {};
        files.forEach(function(f) { if (f && f.id && f.modifiedTime) window._driveListModifiedTimes[f.id] = f.modifiedTime; });

        // ── 팀 팔레트 (개발N팀 번호 기준, 나머지는 해시) ──────────────────────────────────
        const _TEAM_PAL = [
            { h:'#cfe6fa', b:'#a5c8f0', t:'#1a4f7a', hv:'#b8d8f0' }, // 1 파랑
            { h:'#c9ecd3', b:'#a8dab8', t:'#1a6640', hv:'#b0dfc0' }, // 2 초록
            { h:'#ffe3b3', b:'#ffc078', t:'#7a4800', hv:'#ffd090' }, // 3 주황
            { h:'#e0d8ff', b:'#b8a9f0', t:'#3a2080', hv:'#cec4ff' }, // 4 보라
            { h:'#ffd6d0', b:'#f0a9a5', t:'#7a2020', hv:'#ffc0b8' }, // 5 빨강
            { h:'#c8f0e8', b:'#80d0c0', t:'#005040', hv:'#b0e8dc' }, // 6 청록
            { h:'#fdf0b0', b:'#f0d060', t:'#604800', hv:'#fbe898' }, // 7 노랑
            { h:'#e8d8f0', b:'#c0a0d8', t:'#501060', hv:'#d8c4e8' }, // 8 자주
            { h:'#d8f0d8', b:'#90d090', t:'#205020', hv:'#c4e8c4' }, // 9 연두
        ];
        function _pal(teamName) {
            if (!teamName) return { h:'#e9ecef', b:'#ced4da', t:'#495057', hv:'#dee2e6' };
            const m = teamName.match(/(\d+)/);
            if (m) return _TEAM_PAL[(parseInt(m[1], 10) - 1) % _TEAM_PAL.length];
            let hsh = 0;
            for (let i = 0; i < teamName.length; i++) hsh = (hsh * 31 + teamName.charCodeAt(i)) & 0xffff;
            return _TEAM_PAL[hsh % _TEAM_PAL.length];
        }

        // ── 팀 결정 헬퍼 (appProperties.team → index → 없으면 '') ────────────────────────
        function _fileTeam(file) {
            const t = file.appProperties && file.appProperties.team;
            if (t) return t;
            if (indexProjects.length) {
                const e = indexProjects.find(function(p) { return p.drive_file_id === file.id; });
                if (e && e.team) return e.team;
            }
            return '';
        }

        const UNASSIGNED_TEAM = _dmEn ? '(No Team)' : '미지정 팀';
        const UNASSIGNED_PM   = _dmEn ? 'Unassigned' : '미지정';

        // ── 팀 → { pm → [files] } 2단 맵 구성 ──────────────────────────────────────────
        const teamMap = {};
        files.forEach(function(file) {
            const team = _fileTeam(file) || UNASSIGNED_TEAM;
            const pm   = (file.appProperties && file.appProperties.pm) ? file.appProperties.pm.trim() : UNASSIGNED_PM;
            if (!teamMap[team]) teamMap[team] = {};
            if (!teamMap[team][pm]) teamMap[team][pm] = [];
            teamMap[team][pm].push(file);
        });

        // 팀 정렬: 개발N팀 번호순, 미지정은 맨 뒤
        const teamNames = Object.keys(teamMap).sort(function(a, b) {
            if (a === UNASSIGNED_TEAM) return 1;
            if (b === UNASSIGNED_TEAM) return -1;
            const na = parseInt((a.match(/\d+/) || ['0'])[0], 10);
            const nb = parseInt((b.match(/\d+/) || ['0'])[0], 10);
            if (!isNaN(na) && !isNaN(nb) && na !== nb) return na - nb;
            return a.localeCompare(b, 'ko');
        });

        // ── action-slot 정리: open 모드면 "새 프로젝트 등록" 버튼, delete면 비움 ─────────
        const _actionSlot = document.getElementById('drive-modal-action-slot');
        if (_actionSlot) {
            _actionSlot.innerHTML = '';
            if (mode === 'open') {
                const newProjectBtn = document.createElement('div');
                newProjectBtn.style.cssText = 'padding:6px 14px; border:1px solid #a8dab8; border-radius:8px; cursor:pointer; font-size:12.5px; font-weight:bold; color:#1f7a3d; background:#e6f6ea; transition:background .15s, border-color .15s; white-space:nowrap;';
                newProjectBtn.textContent = _dmEn ? '➕ New Project' : '➕ 새 프로젝트 등록';
                newProjectBtn.onmouseover = function() { this.style.background = '#c9ecd3'; this.style.borderColor = '#7cc494'; };
                newProjectBtn.onmouseout  = function() { this.style.background = '#e6f6ea'; this.style.borderColor = '#a8dab8'; };
                newProjectBtn.onclick = function() { window.closeDriveModal(); window.startNewProject(); };
                _actionSlot.appendChild(newProjectBtn);
            }
        }

        // ── 🔍 [2026-11-24 사용자 요청] 검색 중에는 행 아래에 제품군·멤버를 같이 보여 준다 ─────────
        //    (평소엔 안 보인다 — 목록이 길어진다). 검색어에 걸린 글자는 <mark> 로.
        //    멤버는 '노태헌,김진권' 처럼 한 칸에 여럿이 있어 쉼표·마침표로 쪼개 한 사람씩 보인다.
        function _searchInfoHtml(file) {
            const st = window._driveModalSearchState;
            if (!st || !String(st.q || '').trim()) return '';
            const e = _idxOf(file) || {};
            const ap = file.appProperties || {};
            const people = [];
            [ap.pm, ap.me, e.assignee, e.mech].concat(Array.isArray(e.members) ? e.members : []).forEach(function(v) {
                String(v || '').split(/[,.，、\/]+/).forEach(function(n) { n = n.trim(); if (n && people.indexOf(n) === -1) people.push(n); });
            });
            const units = Array.isArray(e.units) ? e.units : [];
            const toks = window._searchTokens(st.q);
            const hl = function(s) {
                const h = escapeHtml(String(s));
                return window._searchMatchAny(s, toks) ? window._searchMarkHtml(h) : h;
            };
            const parts = [];
            if (units.length) parts.push('<span style="color:#1971c2;">🏷 ' + units.map(hl).join(' · ') + '</span>');
            if (e.inch) parts.push('<span>📐 ' + hl(e.inch) + '"</span>');
            if (people.length) parts.push('<span>👥 ' + people.map(hl).join(', ') + '</span>');
            if (!parts.length) return '';
            return '<div style="font-size:11px; color:#6c757d; margin-top:3px; display:flex; flex-wrap:wrap; gap:4px 12px; font-weight:normal;">' + parts.join('') + '</div>';
        }

        // ── 파일 행(fileBtn) 생성 공통 헬퍼 ────────────────────────────────────────────
        function _makeFileRow(file) {
            const d = new Date(file.modifiedTime);
            const dateStr = d.toLocaleDateString() + ' ' + d.toLocaleTimeString();
            const isCompleted = !!(file.appProperties && file.appProperties.completed === '1');
            // 🔧 [2026-11-19 사용자 요청] 날짜 옆에 M/E(기구) 담당자를 작게 — 기존 29개 프로젝트는
            //    tools/backfill-index-meta.py 로 한 번 채웠고, 그 뒤로는 저장할 때마다 저절로 채워진다
            //    (buildProjectIndexEntry 의 mech 칸 → js/57 attachAppProps 의 appProperties.me).
            //    값이 없으면(아직 배정 안 됐거나 색인이 못 찾은 경우) 조용히 생략한다.
            const meName = (file.appProperties && file.appProperties.me) ? String(file.appProperties.me).trim() : '';
            const doneBadge = isCompleted ? ` <span style="font-size:10.5px; font-weight:bold; color:#2f9e44; background:#e7f6ec; border-radius:9px; padding:1px 8px; vertical-align:middle;">✅ ${_dmEn ? 'Done' : '완료'}</span>` : '';
            const rowC = window._driveRowThemeColors ? window._driveRowThemeColors(file) : { bg: '#e8f4fd', border: '#a5c8f0', hoverBg: '#cfe6fa', hoverBorder: '#7fb0dd' };
            const fileBtn = document.createElement('div');
            fileBtn.dataset.fileId = file.id; // 🆕 삭제 성공 직후 이 행만 즉시 지우기 위한 식별자
            if (mode === 'delete') {
                const delBg = isCompleted ? '#fff' : rowC.bg, delBorder = isCompleted ? '#ced4da' : rowC.border;
                fileBtn.style.cssText = 'padding:9px 14px; border:1px solid ' + delBorder + '; border-radius:8px; display:flex; justify-content:space-between; align-items:center; gap:10px; background:' + delBg + '; transition:background .15s, border-color .15s;';
                const infoWrap = document.createElement('div');
                infoWrap.style.cssText = 'flex:1; min-width:0; display:flex; justify-content:space-between; align-items:center; gap:12px;';
                infoWrap.innerHTML = '<div style="min-width:0;"><div style="font-weight:bold; color:#333; font-size:14px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">📜 ' + escapeHtml(file.name) + doneBadge + '</div>' + _searchInfoHtml(file) + '</div><div style="font-size:12px; color:#868e96; flex-shrink:0;">' + dateStr + '</div>';
                const delBtn = document.createElement('button');
                delBtn.textContent = _dmEn ? '🗑️ Delete' : '🗑️ 삭제';
                delBtn.style.cssText = 'flex-shrink:0; padding:6px 14px; background:#fbe4e2; color:#b1432f; border:1px solid #eeb0ac; border-radius:6px; font-size:12.5px; font-weight:bold; cursor:pointer; transition:background .15s, border-color .15s;';
                delBtn.onmouseover = function() { this.style.background = '#f5c2bd'; this.style.borderColor = '#e08f87'; };
                delBtn.onmouseout  = function() { this.style.background = '#fbe4e2'; this.style.borderColor = '#eeb0ac'; };
                delBtn.onclick = function(e) { e.stopPropagation(); window._confirmDeleteProjectFile(file); };
                fileBtn.appendChild(infoWrap); fileBtn.appendChild(delBtn);
            } else {
                const openBg = isCompleted ? '#f8f9fa' : rowC.bg, openBorder = isCompleted ? '#ced4da' : rowC.border;
                const openHoverBg = isCompleted ? '#e9ecef' : rowC.hoverBg, openHoverBorder = isCompleted ? '#adb5bd' : rowC.hoverBorder;
                fileBtn.style.cssText = 'padding:9px 14px; border:1px solid ' + openBorder + '; border-radius:8px; cursor:pointer; transition:background .15s, border-color .15s; display:flex; justify-content:space-between; align-items:center; background:' + openBg + ';';
                fileBtn.onmouseover = function() { this.style.background = openHoverBg; this.style.borderColor = openHoverBorder; };
                fileBtn.onmouseout  = function() { this.style.background = openBg;      this.style.borderColor = openBorder; };
                fileBtn.onclick = function() { window.executeLoadFile(file.id, file.name); };
                // 🔧 [2026-11-19 2차 요청] M/E 는 "날짜 아래 줄"이 아니라 **날짜 왼쪽, 같은 줄**로.
                const meInline = meName ? '<span style="font-size:10px; color:#adb5bd; white-space:nowrap;">M/E:' + escapeHtml(meName) + '</span>' : '';
                fileBtn.innerHTML = '<div style="min-width:0;"><div style="font-weight:bold; color:' + (isCompleted ? '#868e96' : '#333') + '; font-size:14px;">📜 ' + escapeHtml(file.name) + doneBadge + '</div>' + _searchInfoHtml(file) + '</div>' +
                    '<div style="display:flex; align-items:center; gap:7px; flex-shrink:0;">' + meInline +
                    '<div style="font-size:12px; color:#868e96; white-space:nowrap;">' + dateStr + '</div></div>';
                // ⭐ [2026-12-18] 중점 관리 체크 칸(js/139) — 줄 맨 앞
                if (window._focusCheckEl) {
                    fileBtn.style.justifyContent = 'flex-start';
                    fileBtn.firstChild.style.flex = '1';
                    fileBtn.insertBefore(window._focusCheckEl(file, function () { if (window._focusPmRefresh) window._focusPmRefresh(); }), fileBtn.firstChild);
                }
            }
            return fileBtn;
        }

        // ── 🔍 [2026-11-24 사용자 요청] 검색 — 프로젝트가 쌓이면 팀→담당자 아코디온만으론 못 찾는다.
        //    무엇으로 찾는지는 PROJECT_SEARCH_FIELDS(데이터) 한 곳. 값은 파일 + project_index 항목.
        //    ⚠️ 멤버·제품군은 색인에 2026-11-24 부터 실린다 — 그 전에 마지막 저장한 프로젝트는
        //    한 번 저장해야 걸린다(오류 없이 안 걸리므로 안내 줄에 적는다).
        function _idxOf(file) {
            if (!indexProjects.length) return null;
            return indexProjects.find(function(p) { return p.drive_file_id === file.id; })
                || indexProjects.find(function(p) { return p.file_name && p.file_name === file.name; }) || null;
        }
        const _searchText = {};   // fileId → { fieldKey: 'lowercased text' }
        files.forEach(function(file) {
            const e = _idxOf(file) || {};
            const ap = file.appProperties || {};
            const vals = {};
            window.PROJECT_SEARCH_FIELDS.forEach(function(f) {
                if (f.key === 'all') return;
                vals[f.key] = f.get(file, e, ap).filter(Boolean).join(' \u0001 ').toLowerCase();
            });
            vals.all = Object.keys(vals).map(function(k) { return vals[k]; }).join(' \u0001 ');
            _searchText[file.id] = vals;
        });
        // 낱말 AND·기호 무시 — 규칙은 js/04a `_searchMatchAll` 한 벌(Project list 와 같다)
        function _matches(file, query, fieldKey) {
            return window._searchMatchAll((_searchText[file.id] || {})[fieldKey] || '', window._searchTokens(query));
        }

        let _searchBar = document.getElementById('drive-modal-search');
        if (!_searchBar) {
            _searchBar = document.createElement('div');
            _searchBar.id = 'drive-modal-search';
            _searchBar.style.cssText = 'display:flex; flex-direction:column; gap:6px; margin-bottom:12px;';
            listContainer.parentNode.insertBefore(_searchBar, listContainer);
        }
        _searchBar.style.display = 'flex'; // 복원·주소록 이전 버전 창이 숨겨 둔 것을 되살린다
        const _st = window._driveModalSearchState = window._driveModalSearchState || { q: '', field: 'all' };
        _searchBar.innerHTML =
            '<div style="display:flex; gap:6px; align-items:center;">' +
              '<input id="drive-modal-search-input" type="search" autocomplete="off" placeholder="' +
                (_dmEn ? '🔍 Search projects — name, keyword, member, inch, family, customer…' : '🔍 프로젝트 검색 — 이름·연관 검색어·멤버·인치·제품군·고객사…') + '" ' +
                'style="flex:1; height:31px; box-sizing:border-box; padding:0 12px; border:1px solid #cfd8e3; border-radius:16px; font-size:13px; outline:none;">' +
              (window._searchModeBtnHtml ? window._searchModeBtnHtml('drive-modal-search-input',
                'height:31px; box-sizing:border-box; padding:0 10px; min-width:46px; border:1px solid #cfd8e3; border-radius:16px; background:#fff; color:var(--ui-accent,#00707d); font-size:12px; font-weight:bold; cursor:pointer;') : '') +
              '<span id="drive-modal-search-count" style="font-size:12px; color:#868e96; white-space:nowrap;"></span>' +
            '</div>';
        // ✂️ [2026-11-24 사용자 결정] 검색 범위 칩(전체·프로젝트명·멤버…)은 뺐다 — '전체' 하나로 충분하고,
        //    어디서 걸렸는지는 결과 행의 강조(_searchInfoHtml)가 보여 준다. 범위 좁히기(_st.field)는
        //    안쪽에 그대로 두어(기본 'all') 프로젝트가 많아지면 칩만 다시 그리면 된다.
        const _sInput = document.getElementById('drive-modal-search-input');
        const _sCount = document.getElementById('drive-modal-search-count');
        _sInput.value = _st.q;
        let _sTimer = null;
        _sInput.oninput = function() {
            clearTimeout(_sTimer);
            _sTimer = setTimeout(function() { _st.q = _sInput.value; _renderList(); }, 150);
        };
        _sInput.onkeydown = function(e) {
            if (e.key === 'Escape' && _sInput.value) { e.stopPropagation(); _sInput.value = ''; _st.q = ''; _renderList(); }
            // Enter: 걸린 게 하나뿐이면 바로 연다
            if (e.key === 'Enter' && mode === 'open') {
                const hit = files.filter(function(f) { return _matches(f, _st.q, _st.field); });
                if (_st.q.trim() && hit.length === 1) window.executeLoadFile(hit[0].id, hit[0].name);
            }
        };

        // ── 팀 아코디온 렌더링 ─────────────────────────────────────────────────────────
        // 팀이 1개(또는 모두 미지정)이면 팀 헤더를 열어서 보여줌, 여러 팀이면 기본 열림(▾)
        const expandTeam = true; // 기본 펼침 — 팀 목록 스캔이 더 직관적임
        const _pmFocusPainters = [];
        window._focusPmRefresh = function () { _pmFocusPainters.forEach(function (f) { try { f(); } catch (e) {} }); };
        function _renderList() {
        listContainer.innerHTML = '';
        _pmFocusPainters.length = 0;
        const _searching = !!String(_st.q || '').trim();
        const _visible = {};
        let _nVisible = 0;
        files.forEach(function(f) { if (_matches(f, _st.q, _st.field)) { _visible[f.id] = true; _nVisible++; } });
        _sCount.textContent = _searching ? (_dmEn ? _nVisible + ' / ' + files.length : _nVisible + ' / ' + files.length + '개') : '';
        if (_searching && !_nVisible) {
            const none = document.createElement('div');
            none.style.cssText = 'padding:18px; text-align:center; color:#868e96; font-size:13px; border:1px dashed #ced4da; border-radius:8px;';
            none.textContent = _dmEn ? 'No matching project. (Members/families are indexed when a project is saved.)'
                                     : '찾는 프로젝트가 없습니다. (멤버·제품군은 프로젝트를 한 번 저장한 뒤부터 검색됩니다)';
            listContainer.appendChild(none);
        }
        teamNames.forEach(function(teamName) {
            const pmMap = {};
            Object.keys(teamMap[teamName]).forEach(function(pmKey) {
                const fl = teamMap[teamName][pmKey].filter(function(f) { return _visible[f.id]; });
                if (fl.length) pmMap[pmKey] = fl;
            });
            if (!Object.keys(pmMap).length) return;
            const teamFiles = [].concat.apply([], Object.values(pmMap));
            const pal = teamName === UNASSIGNED_TEAM ? { h:'#e9ecef', b:'#ced4da', t:'#495057', hv:'#dee2e6' } : _pal(teamName);

            // 팀 외부 래퍼
            const teamWrap = document.createElement('div');
            teamWrap.style.cssText = 'border:1.5px solid ' + pal.b + '; border-radius:10px; overflow:hidden;';

            // 팀 헤더
            const teamHdr = document.createElement('div');
            teamHdr.style.cssText = 'padding:10px 14px; background:' + pal.h + '; cursor:pointer; display:flex; align-items:center; gap:8px; user-select:none;';
            teamHdr.onmouseover = function() { teamHdr.style.background = pal.hv; };
            teamHdr.onmouseout  = function() { teamHdr.style.background = pal.h; };
            const teamArrow = document.createElement('span');
            teamArrow.style.cssText = 'font-size:12px; color:' + pal.t + '; width:14px; display:inline-block;';
            teamArrow.textContent = expandTeam ? '▾' : '▸';
            const teamLbl = document.createElement('span');
            teamLbl.style.cssText = 'font-size:14px; font-weight:bold; color:' + pal.t + '; flex:1;';
            teamLbl.textContent = '🏢 ' + teamName + ' (' + teamFiles.length + (_dmEn ? ' projects)' : '개)');
            teamHdr.appendChild(teamArrow);
            teamHdr.appendChild(teamLbl);
            // 팀 전체 열기 버튼 (open 모드, 2개 이상)
            if (mode === 'open' && teamFiles.length > 1) {
                const tBtn = document.createElement('span');
                tBtn.style.cssText = 'font-size:11.5px; color:' + pal.t + '; opacity:0.75; cursor:pointer; padding:2px 8px; border:1px solid ' + pal.b + '; border-radius:9px; transition:opacity .15s; flex-shrink:0;';
                tBtn.textContent = _dmEn ? 'Open all ' + teamFiles.length : '전체 ' + teamFiles.length + '개 열기';
                tBtn.title = _dmEn ? 'Open all ' + teamName + ' projects as separate sheets' : '[' + teamName + '] 전체 ' + teamFiles.length + '개를 한 번에 열기';
                tBtn.onmouseover = function() { this.style.opacity = '1'; };
                tBtn.onmouseout  = function() { this.style.opacity = '0.75'; };
                tBtn.onclick = async function(e) {
                    e.stopPropagation();
                    // ⭐ 중점 관리 프로젝트가 섞여 있으면 전체/중점을 묻는다(js/139)
                    const pick = window._focusPickFiles ? await window._focusPickFiles(teamName, teamFiles)
                        : (confirm(_dmEn ? 'Open all ' + teamFiles.length + ' project(s) in [' + teamName + '] as separate sheets?' : '[' + teamName + '] 전체 프로젝트 ' + teamFiles.length + '개를 모두 새 시트로 여시겠습니까?') ? teamFiles : null);
                    if (!pick) return;
                    window.closeDriveModal();
                    for (const f of pick) { await window.executeLoadFile(f.id, f.name, true); }
                    if (window.showToast) window.showToast(_dmEn ? '✅ Opened ' + pick.length + ' project(s) in ' + teamName : '✅ [' + teamName + '] 프로젝트 ' + pick.length + '개 열기 완료', 'info');
                };
                teamHdr.appendChild(tBtn);
            }

            // 팀 바디 (PM 서브 아코디온 포함)
            const teamBody = document.createElement('div');
            teamBody.style.cssText = 'display:' + (expandTeam ? 'flex' : 'none') + '; flex-direction:column; gap:6px; padding:8px; background:#fafafa;';

            // 팀 헤더 클릭 → 팀 접기/펴기
            teamHdr.onclick = function() {
                const c = teamBody.style.display === 'none';
                teamBody.style.display = c ? 'flex' : 'none';
                teamArrow.textContent = c ? '▾' : '▸';
                if (window._mreszRefit) window._mreszRefit('drive-file-modal');
            };

            // ── PM 서브 아코디온 ────────────────────────────────────────────────────────
            const pmNames = Object.keys(pmMap).sort(function(a, b) {
                if (a === UNASSIGNED_PM) return 1;
                if (b === UNASSIGNED_PM) return -1;
                return a.localeCompare(b, 'ko');
            });

            pmNames.forEach(function(pmName) {
                const pmFiles = pmMap[pmName];
                const pmWrap = document.createElement('div');
                pmWrap.style.cssText = 'border:1px solid #e0e0e0; border-radius:8px; overflow:hidden;';
                const pmHdr = document.createElement('div');
                pmHdr.style.cssText = 'padding:8px 12px; background:#f2f4f6; cursor:pointer; display:flex; align-items:center; gap:6px; font-weight:bold; font-size:12.5px; color:#444; user-select:none; transition:background .15s;';
                pmHdr.onmouseover = function() { pmHdr.style.background = '#e8eaed'; };
                pmHdr.onmouseout  = function() { pmHdr.style.background = '#f2f4f6'; };
                const pmArrow = document.createElement('span');
                pmArrow.style.cssText = 'font-size:10px; width:12px; display:inline-block;';
                pmArrow.textContent = _searching ? '▾' : '▸';
                const pmLbl = document.createElement('span');
                pmLbl.textContent = '👤 ' + pmName + ' (' + pmFiles.length + ')';
                // ⭐ 중점 관리 개수 — 체크를 바꾸면 그 자리에서 다시 센다
                const pmFocus = document.createElement('span');
                pmFocus.style.cssText = 'font-size:11px; font-weight:normal; color:var(--ui-accent,#00707d);';
                const _pmFocusPaint = function () {
                    const n = window._focusHas ? pmFiles.filter(window._focusHas).length : 0;
                    pmFocus.textContent = n ? (_dmEn ? '⭐ ' + n + ' focus' : '⭐ 중점 ' + n) : '';
                };
                _pmFocusPaint();
                _pmFocusPainters.push(_pmFocusPaint);
                // PM 이름 클릭 → PM 전체 열기 (open 모드, 미지정 아닐 때)
                if (pmName !== UNASSIGNED_PM && mode === 'open') {
                    pmLbl.style.cssText = 'text-decoration:underline; text-decoration-style:dotted; text-underline-offset:3px; cursor:pointer;';
                    pmLbl.title = _dmEn ? 'Open all ' + pmFiles.length + ' project(s) for ' + pmName : '[' + pmName + '] 담당 프로젝트 ' + pmFiles.length + '개를 한 번에 엽니다';
                    pmLbl.onclick = async function(e) {
                        e.stopPropagation();
                        // ⭐ [2026-12-18 사용자 요청] 중점 관리 프로젝트가 있으면 "전체 / 중점" 을 묻는다(js/139)
                        const pick = window._focusPickFiles ? await window._focusPickFiles(pmName, pmFiles)
                            : (confirm(_dmEn ? 'Open all ' + pmFiles.length + ' project(s) for [' + pmName + ']?' : '[' + pmName + '] 담당 프로젝트 ' + pmFiles.length + '개를 전부 새 시트로 여시겠습니까?') ? pmFiles : null);
                        if (!pick) return;
                        window.closeDriveModal();
                        for (const f of pick) { await window.executeLoadFile(f.id, f.name, true); }
                        if (window.showToast) window.showToast(_dmEn ? '✅ Opened ' + pick.length + ' project(s) for ' + pmName : '✅ [' + pmName + '] 프로젝트 ' + pick.length + '개 열기 완료', 'info');
                    };
                }
                pmHdr.appendChild(pmArrow); pmHdr.appendChild(pmLbl); pmHdr.appendChild(pmFocus);
                const pmBody = document.createElement('div');
                pmBody.style.cssText = 'display:' + (_searching ? 'flex' : 'none') + '; flex-direction:column; gap:8px; padding:8px;'; // 기본 접힘, 검색 중엔 펼침
                pmHdr.onclick = function() {
                    const c = pmBody.style.display === 'none';
                    pmBody.style.display = c ? 'flex' : 'none';
                    pmArrow.textContent = c ? '▾' : '▸';
                    if (window._mreszRefit) window._mreszRefit('drive-file-modal');
                };
                pmFiles.forEach(function(file) { pmBody.appendChild(_makeFileRow(file)); });
                pmWrap.appendChild(pmHdr); pmWrap.appendChild(pmBody);
                teamBody.appendChild(pmWrap);
            });

            teamWrap.appendChild(teamHdr);
            teamWrap.appendChild(teamBody);
            listContainer.appendChild(teamWrap);
        });
        if (window._mreszRefit) window._mreszRefit('drive-file-modal');
        }
        _renderList();

        document.getElementById('drive-file-modal-overlay').style.display = 'flex';
        if (window.bringModalToFront) window.bringModalToFront('drive-file-modal-overlay');   // 이미 열려 다른 창 뒤에 있어도 앞으로
        setTimeout(function() { try { _sInput.focus(); } catch (_) {} }, 30);
    }

    window.closeDriveModal = function() {
        document.getElementById('drive-file-modal-overlay').style.display = 'none';
        // 다음에 열 때는 빈 검색으로(삭제 모드의 '지우고 다시 그리기'는 닫지 않으므로 검색이 유지된다)
        if (window._driveModalSearchState) window._driveModalSearchState = { q: '', field: 'all' };
    }

